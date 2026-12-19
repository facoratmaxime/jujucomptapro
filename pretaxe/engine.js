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
    { rub: 'Immobilier', sous: 'Ventes', actes: [['vente-ancien', 'Vente dans l’ancien (bien achevé depuis plus de 5 ans), avec ou sans prêt', true], ['vente-neuf', 'Vente bien achevé depuis moins de 5 ans'], ['vefa', 'Vente en l’état futur d’achèvement'], ['terrain', 'Terrain à bâtir'], ['viager', 'Vente en viager'], ['echange', 'Échange de biens immobiliers']] },
    { rub: 'Immobilier', sous: 'Prêts', actes: [['pret', 'Prêt hypothécaire (particulier ou professionnel)', true], ['pret-nantissement', 'Prêt avec nantissement']] },
    { rub: 'Immobilier', sous: 'Mainlevée', actes: [['mainlevee', 'Mainlevée hypothécaire'], ['mainlevee-greffe', 'Mainlevée au greffe']] },
    { rub: 'Famille', sous: 'Succession', actes: [['attestation', 'Attestation immobilière'], ['declaration-succession', 'Déclaration de succession']] },
    { rub: 'Famille', sous: 'Donation, partage', actes: [['donation-immo', 'Donation immobilière'], ['donation-partage', 'Donation-partage'], ['donation-especes', 'Donation de créances, d’espèces, de parts sociales'], ['partage', 'Partage immobilier ou de biens indivis'], ['divorce', 'Divorce'], ['licitation', 'Licitation']] },
    { rub: 'Droits de mutation', sous: '', actes: [['droits-donation', 'Droits de donation'], ['droits-succession', 'Droits de succession']] },
    { rub: 'Petits actes', sous: '', actes: [['actes-fixes', 'Actes à émolument fixe : donation entre époux, testament, PACS, contrat de mariage…', true], ['procuration', 'Procuration']] },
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
  const MODELE_TERRAIN = F([
    ['181-1', 'Vérification casier judiciaire', 1, 37.73], ['214', 'Copie archivage numérisé des actes (pages)', 300, 0.19],
    ['188', 'Réquisition de publication (publicité foncière)', 1, 18.87], ['194', 'Formalités forfaitaires', 1, 339.58],
    ['206', 'Imposition des plus-values', 1, 56.60], ['187', 'Purge droit de préemption urbain', 1, 37.73],
    ['204', 'Obtention documents relatifs à l’urbanisme', 1, 56.60], ['221F', 'État des risques naturels et technologiques (ERNT)', 1, 15.09],
    ['195', 'Transmission CSN informations mutations immobilières', 1, 15.31], ['219', 'Consultation base de données Géorisques', 1, 11.32],
    ['219', 'Consultation base de données BODACC', 1, 11.32], ['219', 'Consultation gel des avoirs', 2, 11.32],
    ['216', 'Purge loi SRU', 1, 15.09], ['204', 'Obtention tout document — LCB-FT', 2, 56.60],
  ]);
  // part of a loan guaranteed by a conventional mortgage; the rest is the lender's legal mortgage (ex-PPD) by default.
  // Saved before 3.73: "garantie" said hypothèque (all conventional), sans / hlpd (none) or mixte (montantHC)
  const hcOf = (v, m) => (v.montantHC !== '' && v.montantHC != null ? Math.min(Math.max(num(v.montantHC) || 0, 0), m)
    : ['hypotheque', 'hc'].includes(v.garantie) ? m : 0);
  // loan in the same deed (A. 444-143) and its formalities; the copy for enforcement is counted in pages
  const BAREME_PRET = [[0, 6500, 1.290], [6500, 17000, 0.532], [17000, 60000, 0.355], [60000, Infinity, 0.266]];
  // mortgage loan financing a professional activity (A. 444-139)
  const BAREME_PRET_PRO = [[0, 6500, 2.128], [6500, 17000, 0.878], [17000, 60000, 0.585], [60000, Infinity, 0.439]];
  const FORMALITES_PRET = F([
    ['212', 'Copie exécutoire (pages)', 50, 1.13], ['216', 'Notification compagnie d’assurance', 1, 15.09],
    ['191', 'Bordereau d’inscription suite immédiate acte', 1, 7.54],
  ]);
  const DEBOURS_MODELE = [['État sur formalités', 12], ['État hors formalités', 12], ['ADSN – MICEN', 7.14]];
  const DEBOURS_TERRAIN = [['État sur formalités', 12], ['État hors formalités', 12]];

  /* ---------- sale of an old property ---------- */
  const VENTE_DEFAUTS = {
    dept: '75', tauxDept: '', primo: false, quotePrimo: 100, tarif: '2021', regime: '', usage: 'habitation', acquereur: 'aucun', bien: 'copro',
    revente5: false, contratEnMains: false, remiseTotale: false, prix: '', meubles: '', formSource: '', formalitesListe: null, pages: '', pret: '', typePret: '', accessoires: 20, garantie: '', montantHC: '', caution: false, montantCaution: '', pagesPret: '', provision: 400, avant: 'agence', honoraires: '', formalites: 1400, debours: '', remise: 0, ref: '',
  };
  // duties regime (Justine, ticket #7: a drop-down, the usual case first); pré-taxes saved before 3.59 had two separate choices
  const IDF = ['75', '77', '78', '91', '92', '93', '94', '95']; // Île-de-France departments
  const ptRegime = (v) => v.regime || (v.acquereur === 'safer' || v.acquereur === 'public' ? v.acquereur : v.acquereur === 'preneur' ? 'reduit' : v.revente5 ? 'revendre' : 'commun');
  const REGIMES = [['commun', 'Droit commun (taux du département)'], ['reduit', 'Taux réduit 0,715 % : immeuble neuf ou terrain à bâtir avec TVA, preneur en place d’un bien rural (CGI, art. 1594 F quinquies)'],
    ['revendre', 'Engagement de revendre dans les 5 ans : droit fixe 125 € (CGI, art. 1115)'], ['construire', 'Engagement de construire dans les 4 ans : droit fixe 125 € (CGI, art. 1594-0 G A)'],
    ['safer', 'Acquisition par la SAFER : exonération (CGI, art. 1028 ter)'], ['public', 'Acquisition par l’État ou une collectivité : exonération (CGI, art. 1042)']];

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
    if (num(v.remise) > 0 && !v.remiseTotale) { // saved before 3.69 (the office only practises total waivers)
      const taux = Math.min(num(v.remise), 20), part = partAuDela(prix, BAREME_VENTE, 100000), rem = r2(part * taux / 100);
      if (rem > 0) { lines.push({ k: 'remise', cat: 'notaire', lib: `Remise de ${pct(taux)} sur la part au-delà de 100 000 €`, montant: -rem, art: 'A444-174' }); emolTotal = r2(emolTotal - rem); }
      if (num(v.remise) > 20) warn.push('La remise est limitée à 20 % (article A. 444-174) : 20 % appliqués.');
    }
    // 2. formalities: those ticked in the act's sheet (Actes › …), else the office's model, else a lump sum
    //    the number of pages sets the quantity of the digital archiving copy (code 214)
    const pages = num(v.pages) || 0;
    const withPages = (l) => l.map((f) => (pages && String(f.code).trim() === '214' ? { ...f, qte: pages } : f));
    const fromSheet = Array.isArray(v.formalitesListe) && v.formSource && v.formSource !== '__forfait';
    const modele = v.bien === 'maison' ? mod('maison', MODELE_MAISON) : v.bien === 'terrain' ? mod('terrain', MODELE_TERRAIN) : mod('copro', MODELE_COPRO);
    const liste = fromSheet ? withPages(v.formalitesListe) : v.formSource === '__forfait' ? null : withPages(modele);
    let form;
    if (liste) {
      form = r2(liste.reduce((a, f) => a + (num(f.qte) || 0) * (num(f.pu) || 0), 0));
      lines.push({ k: 'formalites', cat: 'notaire', lib: 'Émoluments de formalités', montant: form,
        items: liste.map((f) => ({ code: f.code, libelle: f.libelle, qte: num(f.qte) || 0, pu: num(f.pu), montant: r2((num(f.qte) || 0) * num(f.pu)) })),
        detail: [fromSheet ? `D’après la fiche d’acte « ${v.formSource} » :` : `Modèle de l’étude — vente ${v.bien === 'maison' ? 'd’une maison (bien individuel)' : v.bien === 'terrain' ? 'd’un terrain' : 'de lots de copropriété'} :`,
          ...liste.map((f) => `${f.code ? f.code + ' · ' : ''}${f.libelle} : ${num(f.qte) || 0} × ${num(f.pu) != null ? eur(num(f.pu)) : '? €'}`)] });
      if (liste.some((f) => num(f.pu) == null)) warn.push('Certaines formalités cochées n’ont pas de montant : complète leur base dans la rubrique Formalités.');
    } else {
      form = r2(num(v.formalites));
      lines.push({ k: 'formalites', cat: 'notaire', lib: 'Émoluments de formalités', montant: form, provisoire: true,
        detail: ['Forfait saisi à la main.'] });
    }
    // 3. cap: fees of the deed + formalities cannot exceed 10 % of the value, nor go below 90 € (R. 444-9, A. 444-175)
    const somme = r2(emolTotal + form), plafond = Math.max(r2(prix * 0.10), 90);
    let ecr = 0;
    if (somme > plafond && !v.remiseTotale) { ecr = r2(somme - plafond); lines.push({ k: 'ecretement', cat: 'notaire', lib: 'Écrêtement (10 % de la valeur, minimum 90 €)', montant: -ecr, art: 'A444-175' }); }
    // 3 bis. loan in the same deed: fee, formalities, and (with a mortgage) land registration tax + CSI on loan + accessories
    const pret = num(v.pret); let pretHT = 0, pretEtat = [];
    if (pret > 0 && !['particulier', 'pro'].includes(v.typePret)) return { ok: false, warn: ['Prêt : coche « Prêt particulier » ou « Prêt professionnel ».'], lines: [] };
    if (pret > 0) {
      const pro = v.typePret === 'pro', ep = tranches(pret, pro ? BAREME_PRET_PRO : BAREME_PRET);
      lines.push({ k: 'emolPret', cat: 'notaire', lib: pro ? 'Émoluments du prêt professionnel' : 'Émoluments du prêt', montant: r2(ep.total), base: pret,
        detail: ep.det.map((d) => `${eur(d.a - d.de)} × ${pct(d.taux)} = ${eur(d.montant)}`), art: pro ? 'A444-139' : 'A444-143' });
      const pp = num(v.pagesPret) || 0, lp = mod('pretVente', FORMALITES_PRET).map((f) => (pp && f.code === '212' ? { ...f, qte: pp } : f));
      const fp = r2(lp.reduce((a, f) => a + f.qte * f.pu, 0));
      lines.push({ k: 'formPret', cat: 'notaire', lib: 'Émoluments de formalités du prêt', montant: fp,
        items: lp.map((f) => ({ ...f, montant: r2(f.qte * f.pu) })),
        detail: lp.map((f) => `${f.code} · ${f.libelle} : ${f.qte} × ${eur(f.pu)}`) });
      pretHT = r2(ep.total) + fp;
      // guarantor in the deed (A. 444-127): a quarter of the loan fee computed on the amount guaranteed (whole loan by default, Q24)
      if (v.caution === true) {
        if (num(v.montantCaution) > pret) warn.push('Le montant cautionné ne peut pas dépasser le montant du prêt : ramené au montant du prêt.');
        const mc = Math.min(num(v.montantCaution) || pret, pret), ec = mc === pret ? ep : tranches(mc, pro ? BAREME_PRET_PRO : BAREME_PRET), cau = r2(r2(ec.total) * 0.25);
        lines.push({ k: 'caution', cat: 'notaire', lib: 'Cautionnement', montant: cau, base: r2(ec.total), art: 'A444-127',
          detail: [`Caution d’un tiers dans l’acte : le quart des émoluments du prêt calculés sur le montant cautionné (${eur(mc)}${mc === pret ? ', tout le prêt' : ''})`, `${eur(r2(ec.total))} × 1/4 = ${eur(cau)}`] });
        pretHT = r2(pretHT + cau);
      }
      const acc = num(v.accessoires) || 0, k = 1 + acc / 100, base = r2(pret * k), hc = hcOf(v, pret), ppd = r2(pret - hc);
      const gar = `Prêt ${eur(pret)} : hypothèque conventionnelle ${eur(hc)}, privilège de prêteur de deniers (hypothèque légale) ${eur(ppd)}`;
      if (hc > 0) {
        const tpf = Math.max(Math.round(hc * k * 0.00715), 25);
        pretEtat.push({ k: 'tpfPret', cat: 'etat', lib: 'Taxe de publicité foncière du prêt (0,715 %)', montant: tpf,
          detail: [gar, `Hypothèque conventionnelle : ${eur(hc)} + ${pct(acc)} d’accessoires = ${eur(r2(hc * k))}`, `× 0,715 % = ${eur(tpf)} (arrondi à l’euro, minimum 25 €)`, ...(ppd > 0 ? ['Pas de taxe de publicité foncière sur la part du privilège de prêteur de deniers.'] : [])] });
      }
      // security contribution on registrations: 0.05 % of the whole loan (privilege + conventional mortgage) + accessories
      const csiP = Math.round(base * 0.0005);
      pretEtat.push({ k: 'csiPret', cat: 'etat', lib: 'Contribution de sécurité immobilière du prêt (inscription 0,05 %)', montant: csiP,
        detail: [...(hc > 0 ? [] : [gar, 'Pas d’hypothèque conventionnelle : pas de taxe de publicité foncière.']), `0,05 % × (${eur(pret)} + ${pct(acc)} d’accessoires = ${eur(base)}), arrondi à l’euro`] });
    }
    // 4. private pre-contract drafted by the office: fees excl. VAT
    const hon = v.avant === 'ssp' ? r2(num(v.honoraires)) : 0;
    if (hon) lines.push({ k: 'honoraires', cat: 'notaire', lib: 'Honoraires d’avant-contrat sous seing privé (HT)', montant: hon });
    if (v.avant === 'authentique') warn.push('Avant-contrat authentique : son émolument (acte distinct) n’est pas compris dans cette pré-taxe.');
    let notaireHT = r2(emolTotal + form - ecr + pretHT + hon), tva = r2(notaireHT * 0.20), tvaDet = [`20 % × ${eur(notaireHT)}`];
    // 4 bis. total waiver of fees (the office's only kind of discount, Justine 19/12/2026): no fee of the deed nor of the
    // formalities, but the professional contributions on those fees are still due, each with its VAT (Notafrais: 3 × 4 %)
    if (v.remiseTotale) {
      // the waiver only removes the notary's fees (deed + formalities); fees for the pre-contract, duties and disbursements stay.
      // Contributions: 3 × 4 % (CRPCEN, CSN, Chambre des notaires) of the gross subtotal excl. VAT, the cap not counted,
      // shown as one line, with 20 % VAT on their total (Justine 19/12/2026)
      const emol = r2(emolTotal + form + pretHT), base = r2(emol + hon), cot = r2(base * 0.12);
      lines.push({ k: 'remiseTotale', cat: 'notaire', lib: 'Remise / renonciation aux émoluments', montant: -emol, detail: ['Émoluments d’acte et de formalités : aucun n’est perçu.'] });
      lines.push({ k: 'cotisation', cat: 'notaire', lib: 'Cotisations (3 × 4 %)', montant: cot, detail: [`12 % × ${eur(base)} (sous-total HT brut, sans écrêtement) = ${eur(cot)}`] });
      notaireHT = r2(hon + cot); tva = r2(r2(hon * 0.20) + r2(cot * 0.20));
      tvaDet = [`20 % × ${eur(cot)} de cotisations${hon ? ` + 20 % × ${eur(hon)} d’honoraires` : ''}`];
    }
    // 5. VAT on fees
    lines.push({ k: 'tva', cat: 'etat', lib: v.remiseTotale ? 'TVA (20 %)' : 'TVA sur émoluments (20 %)', montant: tva, detail: tvaDet });
    // 6. property security contribution: 0.10 % of the price of the property, at least 15 €
    const csi = r2(Math.max(immeuble * 0.001, 15));
    lines.push({ k: 'csi', cat: 'etat', lib: 'Contribution de sécurité immobilière', montant: csi, detail: [`0,10 % × ${eur(immeuble)} (minimum 15 €)`] });
    // 7. transfer duties on the property (furniture excluded)
    let droits = 0; const det = [];
    const regime = ptRegime(v);
    if (regime === 'safer' || regime === 'public') {
      det.push(regime === 'safer' ? 'Acquisition par la SAFER : exonération sous conditions (CGI, art. 1028 ter).' : 'Acquisition par l’État ou une collectivité : exonération (CGI, art. 1042).');
      warn.push('Exonération de droits appliquée : vérifie que ses conditions sont remplies.');
    } else if (regime === 'revendre' || regime === 'construire') {
      // the commitment exempts from transfer duties; a fixed duty of 125 € is due instead
      droits = 125;
      det.push(regime === 'revendre' ? 'Engagement de revendre dans les 5 ans (CGI, art. 1115) : exonération des droits de mutation.' : 'Engagement de construire dans les 4 ans (CGI, art. 1594-0 G A) : exonération des droits de mutation.', 'Droit fixe : 125 €.');
      warn.push(`${regime === 'revendre' ? 'Engagement de revendre' : 'Engagement de construire'} : l’acte doit contenir l’engagement ; s’il n’est pas tenu, les droits du régime normal sont dus avec l’intérêt de retard.`);
    } else if (regime === 'reduit') {
      // CGI art. 1594 F quinquies: 0.70 % + assessment fees 2.14 % of it = 0.715 %; no municipal tax (CGI art. 1584)
      const dpt = Math.round(immeuble * 0.007), ass = Math.round(dpt * 0.0214);
      det.push(`Taux réduit (CGI, art. 1594 F quinquies) : ${eur(immeuble)} × 0,70 % = ${eur(dpt)}`, `Frais d’assiette : ${eur(dpt)} × 2,14 % = ${eur(ass)}`, 'Pas de taxe communale. Soit 0,715 % du prix, chaque montant arrondi à l’euro.');
      droits = dpt + ass;
      warn.push('Taux réduit de 0,715 % : vérifie que la vente y ouvre droit (immeuble neuf ou terrain à bâtir vendu avec TVA, preneur en place d’un bien rural…).');
    } else {
      let dpt;
      if (v.primo && tauxDept > 4.5) {
        const q = Math.min(Math.max(num(v.quotePrimo), 0), 100) / 100, tp = dep?.droitCommun || 4.5; // first-time buyers: the department's ordinary rate (CGI 1594 D)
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
      // Île-de-France: additional 0.6 % tax on offices, shops and storage premises (CGI art. 1599 sexies, for the region)
      if (v.usage === 'pro') {
        if (IDF.includes(v.dept)) {
          const idf = Math.round(immeuble * 0.006);
          det.push(`Taxe additionnelle Île-de-France (bureaux, commerces, stockage ; CGI, art. 1599 sexies) : ${eur(immeuble)} × 0,60 % = ${eur(idf)}`);
          droits += idf;
          warn.push('Taxe additionnelle de 0,60 % comptée (local professionnel en Île-de-France) : elle ne s’applique pas aux locaux achevés depuis moins de 5 ans ni aux ventes exonérées.');
        } else det.push('Local professionnel hors Île-de-France : pas de taxe additionnelle régionale.');
      }
    }
    if (meubles) det.push(`Meubles (${eur(meubles)}) exclus de l’assiette des droits.`);
    lines.push({ k: 'droits', cat: 'etat', lib: 'Droits de mutation (taxe de publicité foncière)', montant: droits, detail: det });
    lines.push(...pretEtat);
    // 8. disbursements: provisional lump sum
    const debModele = v.debours === '' || v.debours == null;
    const debListe = v.bien === 'terrain' ? deb('terrain', DEBOURS_TERRAIN) : deb('standard', DEBOURS_MODELE);
    const debM = debModele ? r2(debListe.reduce((a, d) => a + d[1], 0)) : r2(num(v.debours));
    lines.push({ k: 'debours', cat: 'debours', lib: 'Débours', montant: debM,
      items: debModele ? debListe.map(([l, m]) => ({ code: '', libelle: l, qte: 1, pu: m, montant: m })) : null,
      detail: debModele ? ['Modèle de l’étude :', ...debListe.map(([l, m]) => `${l} : ${eur(m)}`)] : ['Montant saisi à la main.'] });
    // provision on disbursements, for every deed so they are not forgotten (400 € by default, Justine, Q21)
    const prov = r2(num(v.provision));
    if (prov) lines.push({ k: 'provision', cat: 'debours', lib: 'Provision sur débours', montant: prov, detail: ['Prévisionnel de l’étude, modifiable (400 € par défaut).'] });
    if (v.contratEnMains) warn.push('Vente « contrat en mains » : mêmes frais, payés par le vendeur (le décompte vendeur / acquéreur viendra plus tard).');
    if (meubles && meubles > prix * 0.15) warn.push('Les meubles dépassent 15 % du prix : vérifie que leur valeur est justifiée.');

    const part = (c) => r2(lines.filter((l) => l.cat === c).reduce((s, l) => s + l.montant, 0));
    const notaire = part('notaire'), etat = part('etat'), debours = part('debours'), total = r2(notaire + etat + debours);
    // the amount asked of the client: the total rounded up to the next hundred euros (Justine, Q21)
    const arrondi = arrondir(total);
    return { ok: true, lines, total, arrondi, repartition: { notaire, etat, debours }, warn, tauxDept, dept: dep };
  }


  /* ---------- mortgage loan on its own (office's pre-tax n° 4990 and Notafrais simulator, December 2026) ---------- */
  const FORMALITES_PRET_SEUL = F([
    ['196', 'Actes d’état civil (demande)', 1, 11.24], ['212', 'Copie exécutoire (pages)', 50, 1.13],
    ['216', 'Notification compagnie d’assurance', 1, 15.09], ['191', 'Bordereau d’inscription suite immédiate acte', 1, 7.54],
    ['193', 'Demande d’état (par réquisition)', 2, 3.77], ['214', 'Copie archivage numérisé des actes (pages)', 50, 0.19],
    ['204', 'Obtention tout document — gel des avoirs', 1, 56.60], ['204', 'Obtention tout document — LCB-FT', 1, 56.60],
    ['219', 'Consultation Infogreffe', 1, 11.32],
  ]);
  const PRET_DEFAUTS = { montant: '', typePret: '', garantie: '', montantHC: '', sansInscription: false, caution: 'aucune', montantCaution: '', accessoires: 20, pagesCopie: '', pages: '', debours: '', provision: 400, ref: '' };
  function pretSeul(input) {
    const v = { ...PRET_DEFAUTS, ...input }, warn = [], lines = [];
    const m = num(v.montant); if (!m) return { ok: false, warn: ['Saisis le montant du prêt.'], lines: [] };
    if (!['particulier', 'pro'].includes(v.typePret)) return { ok: false, warn: ['Coche « Prêt particulier » ou « Prêt professionnel ».'], lines: [] };
    const pro = v.typePret === 'pro', ep = tranches(m, pro ? BAREME_PRET_PRO : BAREME_PRET);
    lines.push({ k: 'emolPret', cat: 'notaire', lib: pro ? 'Émoluments du prêt professionnel' : 'Émoluments du prêt', montant: r2(ep.total), base: m,
      detail: ep.det.map((d) => `${eur(d.a - d.de)} × ${pct(d.taux)} = ${eur(d.montant)}`), art: pro ? 'A444-139' : 'A444-143' });
    // guarantor (A. 444-127): a quarter of the loan fee when given by a third party in the loan deed, half by a separate deed
    // Q24: the guarantee is taxed on the amount guaranteed (by default the whole loan), not per guarantor
    let cau = 0;
    if (v.caution === 'dans' || v.caution === 'separe') {
      if (num(v.montantCaution) > m) warn.push('Le montant cautionné ne peut pas dépasser le montant du prêt : ramené au montant du prêt.');
      const q = v.caution === 'dans' ? 0.25 : 0.5, mc = Math.min(num(v.montantCaution) || m, m), ec = mc === m ? ep : tranches(mc, pro ? BAREME_PRET_PRO : BAREME_PRET);
      cau = r2(r2(ec.total) * q);
      lines.push({ k: 'caution', cat: 'notaire', lib: 'Cautionnement', montant: cau, base: r2(ec.total), art: 'A444-127',
        detail: [`${v.caution === 'dans' ? 'Caution d’un tiers dans l’acte de prêt : le quart' : 'Caution par acte séparé : la moitié'} des émoluments calculés sur le montant cautionné (${eur(mc)}${mc === m ? ', tout le prêt' : ''})`,
          `${eur(r2(ec.total))} × ${v.caution === 'dans' ? '1/4' : '1/2'} = ${eur(cau)}`] });
    }
    const pc = num(v.pagesCopie) || 0, pa = num(v.pages) || 0;
    // Q24: the Infogreffe consultation is for a professional loan only (the borrower is always a company)
    const liste = mod('pretSeul', FORMALITES_PRET_SEUL).filter((f) => pro || !(f.code === '219' && /infogreffe/i.test(f.libelle)))
      .map((f) => (pc && f.code === '212' ? { ...f, qte: pc } : pa && f.code === '214' ? { ...f, qte: pa } : f));
    const form = r2(liste.reduce((a, f) => a + f.qte * f.pu, 0));
    lines.push({ k: 'formalites', cat: 'notaire', lib: 'Émoluments de formalités', montant: form,
      items: liste.map((f) => ({ ...f, montant: r2(f.qte * f.pu) })), detail: ['Modèle de l’étude — prêt :', ...liste.map((f) => `${f.code} · ${f.libelle} : ${f.qte} × ${eur(f.pu)}`)] });
    const ht = r2(r2(ep.total) + cau + form), tva = r2(ht * 0.2);
    lines.push({ k: 'tva', cat: 'etat', lib: 'TVA sur émoluments (20 %)', montant: tva, detail: [`20 % × ${eur(ht)}`] });
    // registration of a loan deed: fixed duty paid on statement
    lines.push({ k: 'enreg', cat: 'etat', lib: 'Enregistrement sur état (droit fixe)', montant: 125, detail: ['Droit fixe de 125 € payé sur état.'] });
    const acc = num(v.accessoires) || 0, k = 1 + acc / 100;
    const sans = v.sansInscription || v.garantie === 'aucune', hc = sans ? 0 : hcOf(v, m);
    const inscrit = sans ? 0 : m;
    if (inscrit) {
      // conventional mortgage: land registration tax 0.715 % on its part + accessories, at least 25 €;
      // none at all without a conventional mortgage (Q24: legal mortgage / privilege only → TPF 0)
      if (hc) {
        const tpf = Math.max(Math.round(hc * k * 0.00715), 25);
        lines.push({ k: 'tpf', cat: 'etat', lib: 'Taxe de publicité foncière (0,715 %)', montant: tpf,
          detail: [`Hypothèque conventionnelle : ${eur(hc)} + ${pct(acc)} = ${eur(r2(hc * k))}`, `× 0,715 % = ${eur(Math.round(hc * k * 0.00715))} (minimum 25 €, arrondi à l’euro)`] });
      }
      // security contribution on registrations: 0.05 % of everything registered (privilege/legal mortgage and conventional mortgage) + accessories
      const csi = Math.round(inscrit * k * 0.0005);
      lines.push({ k: 'csi', cat: 'etat', lib: 'Contribution de sécurité immobilière (inscription 0,05 %)', montant: csi, detail: [`0,05 % × (${eur(inscrit)} + ${pct(acc)} = ${eur(r2(inscrit * k))}), arrondi à l’euro`] });
    } else warn.push('Prêt sans inscription (caution…) : ni taxe de publicité foncière ni CSI.');
    const debModele = v.debours === '' || v.debours == null;
    const dm = deb('standard', DEBOURS_MODELE);
    const debT = debModele ? r2(dm.reduce((a, d) => a + d[1], 0)) : r2(num(v.debours));
    lines.push({ k: 'debours', cat: 'debours', lib: 'Débours', montant: debT,
      items: debModele ? dm.map(([l, mm]) => ({ code: '', libelle: l, qte: 1, pu: mm, montant: mm })) : null,
      detail: debModele ? ['Modèle de l’étude :', ...dm.map(([l, mm]) => `${l} : ${eur(mm)}`)] : ['Montant saisi à la main.'] });
    const prov = r2(num(v.provision));
    if (prov) lines.push({ k: 'provision', cat: 'debours', lib: 'Provision sur débours', montant: prov, detail: ['Prévisionnel de l’étude, modifiable (400 € par défaut).'] });
    const part = (c) => r2(lines.filter((l) => l.cat === c).reduce((a, l) => a + l.montant, 0));
    const notaire = part('notaire'), etat = part('etat'), debours = part('debours'), total = r2(notaire + etat + debours);
    return { ok: true, lines, total, arrondi: arrondir(total), repartition: { notaire, etat, debours }, warn };
  }

  /* ---------- acts with a fixed fee: the office's all-in amounts to ask (Justine's list, September 2026) ---------- */
  const FORFAITS_FIXES = [
    ['dee', 'Donation entre époux', 399], ['testament', 'Testament authentique', 205.73], ['mandat', 'Mandat de protection future', 328.28],
    ['carence', 'PV de carence', 261.30], ['pacs', 'PACS', 343.65], ['contrat-mariage', 'Contrat de mariage sans apport', 274.86],
    ['depot-testament', 'Dépôt de testament', 263.22], ['adoption', 'Adoption simple', 288.61], ['loi-applicable', 'Déclaration de loi applicable', 279.38],
    ['pma', 'PMA : consentement à adoption', 167.04], ['pma-reco', 'PMA : consentement + reconnaissance anticipée de filiation', 329.56],
    ['divorce', 'Dépôt de convention de divorce', 49.44],
    // added from the office's templates of 18/12/2026 (each amount = the template's total)
    ['procuration', 'Procuration', 78.90], ['notoriete', 'Notoriété après décès', 133.24], ['renonciation', 'Renonciation à succession', 178.90],
    ['inventaire', 'Inventaire', 224.28], ['serment', 'Prestation de serment', 224.28], ['recepisse', 'Récépissé du tribunal + constatation (acte complémentaire)', 238.30],
    ['frais-prealables', 'Frais préalables d’une vente (formalités avant l’avant-contrat)', 516.17],
    ['promesse', 'Promesse de vente', 132.14], ['option-conjoint', 'Option du conjoint survivant', 125],
    ['quasi-usufruit', 'Quasi-usufruit : convention et constitution', 125], ['location-gerance', 'Location-gérance', 125],
  ];
  const FIXE_DEFAUTS = { acte: 'dee', ecFrance: '', ecEtranger: '', autres: '', honoraires: '', ref: '' };
  function acteFixe(input) {
    const v = { ...FIXE_DEFAUTS, ...input }, f = forfaits().find((x) => x[0] === v.acte) || forfaits()[0], lines = [];
    lines.push({ k: 'forfait', cat: 'notaire', lib: f[1], montant: f[2], detail: ['Forfait de l’étude : émoluments, TVA, formalités et débours habituels compris.'] });
    const nf = num(v.ecFrance) || 0, ne = num(v.ecEtranger) || 0;
    if (nf) lines.push({ k: 'ecFrance', cat: 'debours', lib: 'Demandes d’état civil en France', montant: r2(nf * 3.84), detail: [`${nf} × 3,84 €`] });
    if (ne) lines.push({ k: 'ecEtranger', cat: 'debours', lib: 'Demandes d’état civil à l’étranger', montant: r2(ne * 0.66), detail: [`${ne} × 0,66 €`] });
    const au = r2(num(v.autres)); if (au) lines.push({ k: 'autres', cat: 'debours', lib: 'Autres frais', montant: au, detail: ['Saisis à la main.'] });
    // fees on top of the amount (pre-contract, management lease…): excl. VAT, with 20 % VAT
    const hon = r2(num(v.honoraires) || 0);
    if (hon) { lines.push({ k: 'honoraires', cat: 'notaire', lib: 'Honoraires (HT)', montant: hon, detail: ['Montant hors taxe saisi.'] });
      lines.push({ k: 'tva', cat: 'etat', lib: 'TVA sur honoraires (20 %)', montant: r2(hon * 0.2), detail: [`20 % × ${eur(hon)}`] }); }
    const part = (c) => r2(lines.filter((l) => l.cat === c).reduce((a, l) => a + l.montant, 0));
    const notaire = part('notaire'), etat = part('etat'), debours = part('debours'), total = r2(notaire + etat + debours);
    return { ok: true, lines, total, arrondi: total, repartition: { notaire, etat, debours }, warn: [] };
  }

  /* ---------- the office's settings (Backoffice › Paramètres de l'étude): they replace the models above ---------- */
  let CFG = {};
  const BASE = {};
  const mod = (k, def) => (Array.isArray(CFG.modeles?.[k]) && CFG.modeles[k].length ? CFG.modeles[k] : def);
  const deb = (k, def) => (Array.isArray(CFG.debours?.[k]) ? CFG.debours[k] : def);
  // an office's own list wins; acts added to Not'axe since it was saved are appended
  const sansMention = (l) => l.map(([id, nom, m]) => [id, String(nom).replace(/\s*\((?:droits seuls|honoraires en plus)[^)]*\)/gi, ''), m]);
  const forfaits = () => {
    if (!Array.isArray(CFG.forfaits) || !CFG.forfaits.length) return FORFAITS_FIXES;
    const ids = new Set(CFG.forfaits.map((f) => f[0]));
    return sansMention([...CFG.forfaits, ...FORFAITS_FIXES.filter((f) => !ids.has(f[0]))]);
  };
  // fixed-fee acts for which the office also takes fees (honoraires) on top of the amount (Justine 19/12/2026)
  const AVEC_HONORAIRES = new Set(['promesse', 'location-gerance']);
  function arrondir(t) {
    const pas = { centaine: 100, dizaine: 10, euro: 1 }[CFG.arrondi || 'centaine'];
    return pas ? Math.ceil(t / pas - 1e-9) * pas : t;
  }
  function configure(c) {
    CFG = c || {};
    if (!('provision' in BASE)) Object.assign(BASE, { provision: VENTE_DEFAUTS.provision, dept: VENTE_DEFAUTS.dept });
    const prov = CFG.provision !== undefined && CFG.provision !== '' ? num(CFG.provision) : BASE.provision;
    VENTE_DEFAUTS.provision = prov; PRET_DEFAUTS.provision = prov;
    VENTE_DEFAUTS.dept = CFG.dept || BASE.dept;
  }

  /* ---------- any act, from its sheet (Actes › fiche › « Faire une pré-taxe »): the fee rule of the sheet's tariff ---------- */
  const FICHE_DEFAUTS = { ficheNom: '', article: '', situations: [], sit: '0', assiette: '', honoraires: '', formalites: '', droits: '', debours: '', provision: 400, remiseTotale: false, ref: '' };
  // fee of one situation of the tariff: fixed amount, brackets "0-6500:3.870;…", percentage or fraction of a base
  function emolSituation(sit, x) {
    const v = String(sit?.valeur ?? '');
    if (!sit) return null;
    if (sit.mode === 'fixe') { const m = num(v); return m == null ? null : { m: r2(m), det: ['Émolument fixe'] }; }
    if (sit.mode === 'pourcentage') { const k = num(v); return k == null || !x ? null : { m: r2(x * k / 100), det: [`${pct(k)} × ${eur(x)}`] }; }
    if (sit.mode === 'fraction') { const f = v.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/), k = f ? +f[1] / +f[2] : num(v); return k == null || !x ? null : { m: r2(x * k), det: [`${v} × ${eur(x)}`] }; }
    if (sit.mode === 'tranches') {
      if (!x) return null; let tot = 0; const det = [];
      for (const tr of v.split(';').map((t) => t.trim()).filter(Boolean)) {
        const m = tr.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)?\s*:\s*(\d+(?:[.,]\d+)?)$/); if (!m) return null;
        const lo = +m[1], hi = m[2] ? +m[2] : Infinity, rate = num(m[3]), part = Math.max(0, Math.min(x, hi) - lo);
        if (part > 0) { tot += part * rate / 100; det.push(`${eur(part)} × ${pct(rate)} = ${eur(r2(part * rate / 100))}`); }
      }
      return { m: r2(tot), det };
    }
    if (sit.mode === 'libre') return x ? { m: r2(x), det: ['Honoraires libres, montant saisi'] } : null;
    return null;
  }
  function acteFiche(input) {
    const v = { ...FICHE_DEFAUTS, ...input }, warn = [], lines = [];
    const sits = Array.isArray(v.situations) ? v.situations : [], sit = sits[+v.sit] || sits[0];
    if (!sit) return { ok: false, warn: ['La fiche n’a pas de tarif lisible : complète « 1. Émoluments d’acte » dans la fiche.'], lines: [] };
    const x = num(v.assiette), e = emolSituation(sit, x);
    if (!e) return { ok: false, warn: [sit.mode === 'fixe' ? 'Le montant fixe de la fiche est illisible.' : sit.mode === 'autre' ? 'Ce tarif se calcule à la main : voir le texte de l’article.' : 'Saisis l’assiette de l’émolument.'], lines: [] };
    const art = Lex0(v.article);
    lines.push({ k: 'emolActe', cat: 'notaire', lib: `Émoluments : ${v.ficheNom || 'acte'}`, montant: e.m, base: x || null, detail: [sit.label, ...e.det], ...(art ? { art } : {}) });
    const form = r2(num(v.formalites) || 0);
    if (form) lines.push({ k: 'formalites', cat: 'notaire', lib: 'Émoluments de formalités', montant: form, detail: ['Montant saisi.'] });
    const hon = r2(num(v.honoraires) || 0);
    if (hon) lines.push({ k: 'honoraires', cat: 'notaire', lib: 'Honoraires (HT)', montant: hon, detail: ['Montant hors taxe saisi.'] });
    let ht = r2(e.m + form + hon), tva = r2(ht * 0.20), tvaDet = [`20 % × ${eur(ht)}`];
    if (v.remiseTotale) {
      // the waiver removes the fees of the tariff only; contributions on the gross subtotal (fees included)
      const emo = r2(e.m + form), cot = r2(ht * 0.12);
      lines.push({ k: 'remiseTotale', cat: 'notaire', lib: 'Remise / renonciation aux émoluments', montant: -emo, detail: ['Aucun émolument n’est perçu.'] });
      lines.push({ k: 'cotisation', cat: 'notaire', lib: 'Cotisations (3 × 4 %)', montant: cot, detail: [`12 % × ${eur(ht)} = ${eur(cot)}`] });
      tva = r2(r2(hon * 0.20) + r2(cot * 0.20)); tvaDet = [`20 % × ${eur(cot)} de cotisations${hon ? ` + 20 % × ${eur(hon)} d’honoraires` : ''}`];
    }
    lines.push({ k: 'tva', cat: 'etat', lib: 'TVA (20 %)', montant: tva, detail: tvaDet });
    const dr = r2(num(v.droits) || 0);
    if (dr) lines.push({ k: 'droitsFixes', cat: 'etat', lib: 'Droits et taxes', montant: dr, detail: ['Montant saisi (enregistrement, publicité foncière, CSI…).'] });
    const debModele = v.debours === '' || v.debours == null, dm = deb('standard', DEBOURS_MODELE);
    const debT = debModele ? r2(dm.reduce((a, d) => a + d[1], 0)) : r2(num(v.debours));
    lines.push({ k: 'debours', cat: 'debours', lib: 'Débours', montant: debT, items: debModele ? dm.map(([l, m]) => ({ code: '', libelle: l, qte: 1, pu: m, montant: m })) : null,
      detail: debModele ? ['Modèle de l’étude :', ...dm.map(([l, m]) => `${l} : ${eur(m)}`)] : ['Montant saisi à la main.'] });
    const prov = r2(num(v.provision)); if (prov) lines.push({ k: 'provision', cat: 'debours', lib: 'Provision sur débours', montant: prov, detail: ['Prévisionnel de l’étude, modifiable (400 € par défaut).'] });
    const part = (c) => r2(lines.filter((l) => l.cat === c).reduce((a, l) => a + l.montant, 0));
    const notaire = part('notaire'), etat = part('etat'), debours = part('debours'), total = r2(notaire + etat + debours);
    return { ok: true, lines, total, arrondi: arrondir(total), repartition: { notaire, etat, debours }, warn };
  }
  const Lex0 = (ref) => { const m = String(ref || '').match(/\b([AR])\s?\.?\s?(\d{3})\s?-\s?(\d+(?:-\d+)?)/); return m ? `${m[1]}${m[2]}-${m[3]}` : null; };

  const ACTES = {
    'vente-ancien': { titre: 'Vente dans l’ancien', compute: venteAncien, defauts: VENTE_DEFAUTS },
    pret: { titre: 'Prêt hypothécaire', compute: pretSeul, defauts: PRET_DEFAUTS, requis: 'le montant du prêt' },
    'actes-fixes': { titre: 'Acte à émolument fixe', compute: acteFixe, defauts: FIXE_DEFAUTS, requis: 'l’acte' },
    fiche: { titre: 'Pré-taxe d’après la fiche de l’acte', compute: acteFiche, defauts: FICHE_DEFAUTS },
  };
  const DEFAUTS_ETUDE = () => ({ modeles: { copro: MODELE_COPRO, maison: MODELE_MAISON, terrain: MODELE_TERRAIN, pretVente: FORMALITES_PRET, pretSeul: FORMALITES_PRET_SEUL },
    debours: { standard: DEBOURS_MODELE, terrain: DEBOURS_TERRAIN }, forfaits: FORFAITS_FIXES, provision: BASE.provision ?? VENTE_DEFAUTS.provision, dept: BASE.dept ?? VENTE_DEFAUTS.dept, arrondi: 'centaine' });
  return { configure, forfaits, ptRegime, REGIMES, arrondir, arrondiMode: () => CFG.arrondi || 'centaine', identite: () => CFG.identite || {}, DEFAUTS_ETUDE, CATALOGUE, ACTES, BAREME_VENTE, BAREME_PRET, BAREME_PRET_PRO, FORFAITS_FIXES, MODELE_TERRAIN, pretSeul, acteFixe, acteFiche, AVEC_HONORAIRES, emolSituation, baremeConforme, tranches, venteAncien, MODELE_COPRO, MODELE_MAISON, FORMALITES_PRET, DEBOURS_MODELE, eur, pct, num, r2 };
})();

if (typeof module !== 'undefined') module.exports = PT;
