/* Pre-tax ("pré-taxe") engine: shared rules and the calculation of each act.
 * Pure functions (no page access): every act's compute(inputs) returns the lines of the pre-tax,
 * its totals, the split notary / State / disbursements and the warnings. */
'use strict';

const PT = (() => {
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const num = (v) => { const x = parseFloat(String(v ?? '').replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const pct = (x) => (Math.round(x * 1e5) / 1e5).toLocaleString('fr-FR', { maximumFractionDigits: 5 }) + ' %';
  const eur = (x) => (x ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  /* Sale of a property (Code de commerce A. 444-91, n° 54 of table 5), tariff in force since 1 January 2021. */
  const BAREME_VENTE = [[0, 6500, 3.870], [6500, 17000, 1.596], [17000, 60000, 1.064], [60000, Infinity, 0.799]];
  // the scale is checked against the text fetched from Légifrance: a change is flagged
  function baremeConforme(lexText) {
    if (!lexText) return null;
    const t = lexText.replace(/\s+/g, ' ');
    return ['3,870 %', '1,596 %', '1,064 %', '0,799 %', '6 500 €', '17 000 €', '60 000 €'].every((x) => t.includes(x));
  }
  // proportional fee by brackets, with the detail of each bracket
  function tranches(base, bareme) {
    const det = []; let tot = 0;
    for (const [a, b, taux] of bareme) {
      if (base <= a) break;
      const part = Math.min(base, b) - a, v = part * taux / 100;
      det.push({ de: a, a: Math.min(base, b), taux, montant: v }); tot += v;
    }
    return { total: tot, det };
  }
  // A. 444-174 2°: discount of at most 20 % on the part of the fee computed on brackets from 100 000 €
  function partAuDela(base, bareme, seuil) {
    let v = 0;
    for (const [a, b, taux] of bareme) { const lo = Math.max(a, seuil), hi = Math.min(base, b); if (hi > lo) v += (hi - lo) * taux / 100; }
    return v;
  }

  /* ---------- catalogue (as in Notafrais; only the acts marked ok can be computed) ---------- */
  const CATALOGUE = [
    { rub: 'Immobilier', sous: 'Ventes', actes: [['vente-ancien', 'Vente dans l’ancien (bien achevé depuis plus de 5 ans)', true], ['vente-ancien-pret', 'Vente dans l’ancien avec prêt hypothécaire'], ['vente-neuf', 'Vente bien achevé depuis moins de 5 ans'], ['vefa', 'Vente en l’état futur d’achèvement'], ['terrain', 'Terrain à bâtir'], ['viager', 'Vente en viager'], ['echange', 'Échange de biens immobiliers']] },
    { rub: 'Immobilier', sous: 'Prêts', actes: [['pret', 'Prêt hypothécaire (normal ou pro)'], ['pret-nantissement', 'Prêt avec nantissement']] },
    { rub: 'Immobilier', sous: 'Mainlevée', actes: [['mainlevee', 'Mainlevée hypothécaire'], ['mainlevee-greffe', 'Mainlevée au greffe']] },
    { rub: 'Famille', sous: 'Succession', actes: [['attestation', 'Attestation immobilière'], ['declaration-succession', 'Déclaration de succession']] },
    { rub: 'Famille', sous: 'Donation, partage', actes: [['donation-immo', 'Donation immobilière'], ['donation-partage', 'Donation-partage'], ['donation-especes', 'Donation de créances, d’espèces, de parts sociales'], ['partage', 'Partage immobilier ou de biens indivis'], ['divorce', 'Divorce'], ['licitation', 'Licitation']] },
    { rub: 'Droits de mutation', sous: '', actes: [['droits-donation', 'Droits de donation'], ['droits-succession', 'Droits de succession']] },
    { rub: 'Petits actes', sous: '', actes: [['dee', 'Donation entre époux'], ['procuration', 'Procuration'], ['contrat-mariage', 'Contrat de mariage'], ['testament', 'Testament authentique'], ['pacs', 'PACS']] },
    { rub: 'Sociétés et baux', sous: '', actes: [['apport-sci', 'Apport à SCI'], ['cession-parts', 'Cession de parts ou actions'], ['bail-rural', 'Bail rural à long terme']] },
    { rub: 'Divers', sous: '', actes: [['decomptes', 'Décomptes acquéreur et vendeur'], ['prorata', 'Prorata de charges et de taxe foncière'], ['usufruit', 'Usufruit fiscal'], ['plus-values', 'Plus-values immobilières'], ['echeancier', 'Échéancier de prêt']] },
  ];

  /* ---------- the office's standard pre-taxes (Justine's models, Notafrais, December 2026) ---------- */
  const F = (rows) => rows.map(([code, libelle, qte, pu]) => ({ code, libelle, qte, pu }));
  const MODELE_COPRO = F([
    ['187', 'Purge tout droit de préemption', 2, 37.73], ['214', 'Copie archivage numérisé des actes (pages)', 300, 0.19],
    ['181-1', 'Vérification casier judiciaire', 1, 37.73], ['188', 'Réquisition de publication (publicité foncière)', 1, 18.87],
    ['194', 'Formalités forfaitaires', 1, 339.58], ['195', 'Transmission CSN informations mutations immobilières', 1, 15.31],
    ['206', 'Imposition des plus-values', 1, 56.60], ['204', 'Obtention documents relatifs à la copropriété', 1, 56.60],
    ['187', 'Purge droit de préemption urbain', 1, 37.73], ['221B', 'Diagnostic amiante', 1, 15.09],
    ['221C', 'Diagnostic installation intérieure de gaz', 1, 15.09], ['221D', 'Diagnostic installation intérieure d’électricité', 1, 15.09],
    ['221E', 'Diagnostic de performance énergétique (DPE)', 1, 15.09], ['221I', 'Diagnostic exposition au plomb', 2, 15.09],
    ['221J', 'Diagnostic termites', 1, 15.09], ['204', 'Obtention documents relatifs à l’urbanisme', 1, 56.60],
    ['221F', 'État des risques naturels et technologiques (ERNT)', 1, 15.09], ['216', 'Notification syndic postérieure (art. 20)', 1, 15.09],
    ['216', 'Notification syndic postérieure (art. 6)', 1, 15.09], ['216', 'Notification syndic', 1, 15.09],
    ['220', 'Certificat de mesurage (loi Carrez)', 1, 15.09], ['219', 'Consultation base de données Géorisques', 1, 11.32],
    ['219', 'Consultation base de données BODACC', 1, 11.32], ['219', 'Consultation base de données GAFI', 1, 11.32],
    ['204', 'Obtention tout document — gel des avoirs', 2, 56.60], ['204', 'Obtention tout document — LCB-FT', 2, 56.60],
    ['204', 'Obtention documents — protection des parties', 1, 56.60],
  ]);
  const MODELE_MAISON = F([
    ['214', 'Copie archivage numérisé des actes (pages)', 300, 0.19], ['187', 'Purge tout droit de préemption', 2, 37.73],
    ['188', 'Réquisition de publication (publicité foncière)', 1, 18.87], ['194', 'Formalités forfaitaires', 1, 339.58],
    ['181-1', 'Vérification casier judiciaire', 1, 37.73], ['206', 'Imposition des plus-values', 1, 56.60],
    ['187', 'Purge droit de préemption urbain', 1, 37.73], ['221I', 'Diagnostic exposition au plomb', 1, 15.09],
    ['221B', 'Diagnostic amiante', 1, 15.09], ['221J', 'Diagnostic termites', 1, 15.09],
    ['221C', 'Diagnostic installation intérieure de gaz', 1, 15.09], ['221F', 'État des risques naturels et technologiques (ERNT)', 1, 15.09],
    ['221E', 'Diagnostic de performance énergétique (DPE)', 1, 15.09], ['221D', 'Diagnostic installation intérieure d’électricité', 1, 15.09],
    ['221G', 'Diagnostic d’assainissement non collectif', 1, 15.09], ['221H', 'Diagnostic risque de mérule', 1, 15.09],
    ['204', 'Obtention documents relatifs à l’urbanisme', 1, 56.60], ['195', 'Transmission CSN informations mutations immobilières', 1, 15.31],
    ['219', 'Consultation base de données Géorisques', 1, 11.32], ['219', 'Consultation base de données BODACC', 1, 11.32],
    ['204', 'Obtention documents — protection des parties', 1, 56.60], ['204', 'Obtention tout document — gel des avoirs', 2, 56.60],
    ['204', 'Obtention tout document — LCB-FT', 2, 56.60],
  ]);
  // loan in the same deed (A. 444-143) and its formalities; the copy for enforcement is counted in pages
  const BAREME_PRET = [[0, 6500, 1.290], [6500, 17000, 0.532], [17000, 60000, 0.355], [60000, Infinity, 0.266]];
  const FORMALITES_PRET = F([
    ['212', 'Copie exécutoire (pages)', 50, 1.13], ['216', 'Notification compagnie d’assurance', 1, 15.09],
    ['191', 'Bordereau d’inscription suite immédiate acte', 1, 7.54],
  ]);
  const DEBOURS_MODELE = [['État sur formalités', 12], ['État hors formalités', 12], ['ADSN – MICEN', 7.14]];

  /* ---------- sale of an old property ---------- */
  const VENTE_DEFAUTS = {
    dept: '75', tauxDept: '', primo: false, quotePrimo: 100, tauxPrimo: 4.5, tarif: '2021', acquereur: 'aucun', bien: 'copro',
    revente5: false, contratEnMains: false, prix: '', meubles: '', formSource: '', formalitesListe: null, pages: '', pret: '', accessoires: 20, garantie: 'hypotheque', pagesPret: '', provision: 400, avant: 'agence', honoraires: '', formalites: 1400, debours: '', remise: 0, ref: '',
  };
  function venteAncien(input, ctx = {}) {
    const v = { ...VENTE_DEFAUTS, ...input };
    if (input && input.provision === undefined && input.provisionPret !== undefined) v.provision = input.provisionPret; // saved before 3.41
    const prix = num(v.prix), meubles = Math.min(num(v.meubles), prix), immeuble = prix - meubles;
    const warn = [], lines = [];
    if (!prix) return { ok: false, warn: ['Saisis le prix de vente.'], lines: [] };
    const dep = (ctx.dept || (() => null))(v.dept);
    const tauxDept = v.tauxDept !== '' && v.tauxDept != null ? num(v.tauxDept) : dep ? dep.taux : 5;

    // 1. sale fee: brackets on the price (furniture included: point to confirm)
    const em = tranches(prix, BAREME_VENTE);
    lines.push({ k: 'emol', cat: 'notaire', lib: 'Émoluments de vente', montant: r2(em.total), base: prix,
      detail: em.det.map((d) => `${eur(d.a - d.de)} × ${pct(d.taux)} = ${eur(d.montant)}`), art: 'A444-91' });
    let emolTotal = r2(em.total);
    if (num(v.remise) > 0) {
      const taux = Math.min(num(v.remise), 20), part = partAuDela(prix, BAREME_VENTE, 100000), rem = r2(part * taux / 100);
      if (rem > 0) { lines.push({ k: 'remise', cat: 'notaire', lib: `Remise de ${pct(taux)} sur la part au-delà de 100 000 €`, montant: -rem, art: 'A444-174' }); emolTotal = r2(emolTotal - rem); }
      if (num(v.remise) > 20) warn.push('La remise est limitée à 20 % (article A. 444-174) : 20 % appliqués.');
    }
    // 2. formalities: those ticked in the act's sheet (Actes › …), else the office's model, else a lump sum
    //    the number of pages sets the quantity of the digital archiving copy (code 214)
    const pages = num(v.pages) || 0;
    const withPages = (l) => l.map((f) => (pages && String(f.code).trim() === '214' ? { ...f, qte: pages } : f));
    const fromSheet = Array.isArray(v.formalitesListe) && v.formSource && v.formSource !== '__forfait';
    const modele = v.bien === 'maison' ? MODELE_MAISON : MODELE_COPRO;
    const liste = fromSheet ? withPages(v.formalitesListe) : v.formSource === '__forfait' ? null : withPages(modele);
    let form;
    if (liste) {
      form = r2(liste.reduce((a, f) => a + (num(f.qte) || 0) * (num(f.pu) || 0), 0));
      lines.push({ k: 'formalites', cat: 'notaire', lib: 'Émoluments de formalités', montant: form,
        items: liste.map((f) => ({ code: f.code, libelle: f.libelle, qte: num(f.qte) || 0, pu: num(f.pu), montant: r2((num(f.qte) || 0) * num(f.pu)) })),
        detail: [fromSheet ? `D’après la fiche d’acte « ${v.formSource} » :` : `Modèle de l’étude — vente ${v.bien === 'maison' ? 'd’une maison (bien individuel)' : 'de lots de copropriété'} :`,
          ...liste.map((f) => `${f.code ? f.code + ' · ' : ''}${f.libelle} : ${num(f.qte) || 0} × ${num(f.pu) != null ? eur(num(f.pu)) : '? €'}`)] });
      if (liste.some((f) => num(f.pu) == null)) warn.push('Certaines formalités cochées n’ont pas de montant : complète leur base dans la rubrique Formalités.');
      if (!fromSheet && v.bien === 'terrain') warn.push('Pas encore de modèle de formalités pour un terrain : le modèle copropriété est appliqué, adapte-le (fiche d’acte).');
    } else {
      form = r2(num(v.formalites));
      lines.push({ k: 'formalites', cat: 'notaire', lib: 'Émoluments de formalités', montant: form, provisoire: true,
        detail: ['Forfait saisi à la main.'] });
    }
    // 3. cap: fees of the deed + formalities cannot exceed 10 % of the value, nor go below 90 € (R. 444-9, A. 444-175)
    const somme = r2(emolTotal + form), plafond = Math.max(r2(prix * 0.10), 90);
    let ecr = 0;
    if (somme > plafond) { ecr = r2(somme - plafond); lines.push({ k: 'ecretement', cat: 'notaire', lib: 'Écrêtement (10 % de la valeur, minimum 90 €)', montant: -ecr, art: 'A444-175' }); }
    // 3 bis. loan in the same deed: fee, formalities, and (with a mortgage) land registration tax + CSI on loan + accessories
    const pret = num(v.pret); let pretHT = 0, pretEtat = [];
    if (pret > 0) {
      const ep = tranches(pret, BAREME_PRET);
      lines.push({ k: 'emolPret', cat: 'notaire', lib: 'Émoluments du prêt', montant: r2(ep.total), base: pret,
        detail: ep.det.map((d) => `${eur(d.a - d.de)} × ${pct(d.taux)} = ${eur(d.montant)}`), art: 'A444-143' });
      const pp = num(v.pagesPret) || 0, lp = FORMALITES_PRET.map((f) => (pp && f.code === '212' ? { ...f, qte: pp } : f));
      const fp = r2(lp.reduce((a, f) => a + f.qte * f.pu, 0));
      lines.push({ k: 'formPret', cat: 'notaire', lib: 'Émoluments de formalités du prêt', montant: fp,
        items: lp.map((f) => ({ ...f, montant: r2(f.qte * f.pu) })),
        detail: lp.map((f) => `${f.code} · ${f.libelle} : ${f.qte} × ${eur(f.pu)}`) });
      pretHT = r2(ep.total) + fp;
      const acc = num(v.accessoires) || 0, base = r2(pret * (1 + acc / 100));
      if (v.garantie === 'hypotheque') {
        const tpf = Math.round(base * 0.00715), csiP = r2(base * 0.001);
        pretEtat = [{ k: 'tpfPret', cat: 'etat', lib: 'Taxe de publicité foncière du prêt (0,715 %)', montant: tpf,
          detail: [`Hypothèque conventionnelle : ${eur(pret)} + ${pct(acc)} d’accessoires = ${eur(base)}`, `${eur(base)} × 0,715 % = ${eur(tpf)} (arrondi à l’euro)`] },
        { k: 'csiPret', cat: 'etat', lib: 'Contribution de sécurité immobilière du prêt', montant: csiP, detail: [`0,10 % × ${eur(base)}`] }];
      } else {
        // without a conventional mortgage: only the CSI, still on the loan plus accessories (Justine, Q21)
        const csiP = r2(base * 0.001);
        pretEtat = [{ k: 'csiPret', cat: 'etat', lib: 'Contribution de sécurité immobilière du prêt', montant: csiP,
          detail: [`Sans hypothèque conventionnelle : pas de taxe de publicité foncière`, `0,10 % × (${eur(pret)} + ${pct(acc)} d’accessoires = ${eur(base)})`] }];
      }
    }
    // 4. private pre-contract drafted by the office: fees excl. VAT
    const hon = v.avant === 'ssp' ? r2(num(v.honoraires)) : 0;
    if (hon) lines.push({ k: 'honoraires', cat: 'notaire', lib: 'Honoraires d’avant-contrat sous seing privé (HT)', montant: hon });
    if (v.avant === 'authentique') warn.push('Avant-contrat authentique : son émolument (acte distinct) n’est pas compris dans cette pré-taxe.');
    const notaireHT = r2(emolTotal + form - ecr + pretHT + hon);
    // 5. VAT on fees
    const tva = r2(notaireHT * 0.20);
    lines.push({ k: 'tva', cat: 'etat', lib: 'TVA sur émoluments (20 %)', montant: tva, detail: [`20 % × ${eur(notaireHT)}`] });
    // 6. property security contribution: 0.10 % of the price of the property, at least 15 €
    const csi = r2(Math.max(immeuble * 0.001, 15));
    lines.push({ k: 'csi', cat: 'etat', lib: 'Contribution de sécurité immobilière', montant: csi, detail: [`0,10 % × ${eur(immeuble)} (minimum 15 €)`] });
    // 7. transfer duties on the property (furniture excluded)
    let droits = 0; const det = [];
    if (v.acquereur === 'safer' || v.acquereur === 'public') {
      det.push(v.acquereur === 'safer' ? 'Acquisition par la SAFER : exonération sous conditions (CGI, art. 1028 ter).' : 'Acquisition par l’État ou une collectivité : exonération (CGI, art. 1042).');
      warn.push('Exonération de droits appliquée : vérifie que ses conditions sont remplies.');
    } else {
      let dpt;
      if (v.primo && tauxDept > 4.5) {
        const q = Math.min(Math.max(num(v.quotePrimo), 0), 100) / 100, tp = num(v.tauxPrimo) || 4.5;
        const a = immeuble * q * tp / 100, b = immeuble * (1 - q) * tauxDept / 100; dpt = a + b;
        det.push(`Droit départemental : ${eur(immeuble * q)} × ${pct(tp)} (primo-accédant)` + (q < 1 ? ` + ${eur(immeuble * (1 - q))} × ${pct(tauxDept)}` : '') + ` = ${eur(dpt)}`);
      } else {
        dpt = immeuble * tauxDept / 100; det.push(`Droit départemental : ${eur(immeuble)} × ${pct(tauxDept)} = ${eur(dpt)}`);
        if (v.primo) det.push('Primo-accédant : sans effet, le département n’applique pas le taux de 5 %.');
      }
      // each part is rounded to the euro, as on the office's pre-taxes (Notafrais: 18 956 € for 300 000 € in Paris)
      dpt = Math.round(dpt); det[det.length - 1] += ` → ${eur(dpt)}`;
      const com = Math.round(immeuble * 0.012), ass = Math.round(dpt * 0.0237);
      det.push(`Taxe communale : ${eur(immeuble)} × 1,20 % = ${eur(com)}`, `Frais d’assiette : ${eur(dpt)} × 2,37 % = ${eur(ass)}`, 'Chaque montant est arrondi à l’euro.');
      droits = dpt + com + ass;
      if (v.acquereur === 'preneur') warn.push('Preneur en place (CGI, art. 1594 F quinquies) : le taux réduit n’est pas encore calculé, les droits affichés sont ceux du régime normal.');
      if (v.revente5) warn.push('Engagement de revendre dans les 5 ans (CGI, art. 1115) : le régime réduit n’est pas encore calculé, les droits affichés sont ceux du régime normal.');
    }
    if (meubles) det.push(`Meubles (${eur(meubles)}) exclus de l’assiette des droits.`);
    lines.push({ k: 'droits', cat: 'etat', lib: 'Droits de mutation (taxe de publicité foncière)', montant: droits, detail: det });
    lines.push(...pretEtat);
    // 8. disbursements: provisional lump sum
    const debModele = v.debours === '' || v.debours == null;
    const deb = debModele ? r2(DEBOURS_MODELE.reduce((a, d) => a + d[1], 0)) : r2(num(v.debours));
    lines.push({ k: 'debours', cat: 'debours', lib: 'Débours', montant: deb,
      items: debModele ? DEBOURS_MODELE.map(([l, m]) => ({ code: '', libelle: l, qte: 1, pu: m, montant: m })) : null,
      detail: debModele ? ['Modèle de l’étude :', ...DEBOURS_MODELE.map(([l, m]) => `${l} : ${eur(m)}`)] : ['Montant saisi à la main.'] });
    // provision on disbursements, for every deed so they are not forgotten (400 € by default, Justine, Q21)
    const prov = r2(num(v.provision));
    if (prov) lines.push({ k: 'provision', cat: 'debours', lib: 'Provision sur débours', montant: prov, detail: ['Prévisionnel de l’étude, modifiable (400 € par défaut).'] });
    if (v.contratEnMains) warn.push('Vente « contrat en mains » : mêmes frais, payés par le vendeur (le décompte vendeur / acquéreur viendra plus tard).');
    if (meubles && meubles > prix * 0.15) warn.push('Les meubles dépassent 15 % du prix : vérifie que leur valeur est justifiée.');

    const part = (c) => r2(lines.filter((l) => l.cat === c).reduce((s, l) => s + l.montant, 0));
    const notaire = part('notaire'), etat = part('etat'), debours = part('debours'), total = r2(notaire + etat + debours);
    // the amount asked of the client: the total rounded up to the next hundred euros (Justine, Q21)
    const arrondi = Math.ceil(total / 100 - 1e-9) * 100;
    return { ok: true, lines, total, arrondi, repartition: { notaire, etat, debours }, warn, tauxDept, dept: dep };
  }

  const ACTES = { 'vente-ancien': { titre: 'Vente dans l’ancien', compute: venteAncien, defauts: VENTE_DEFAUTS } };
  return { CATALOGUE, ACTES, BAREME_VENTE, BAREME_PRET, baremeConforme, tranches, venteAncien, MODELE_COPRO, MODELE_MAISON, FORMALITES_PRET, DEBOURS_MODELE, eur, pct, num, r2 };
})();

if (typeof module !== 'undefined') module.exports = PT;
