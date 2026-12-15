/* Control of a tax project: internal consistency + comparison with the act's models and tax sheet. */
'use strict';

const Controle = (() => {
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const eur = (v) => Taxe.eur(v);
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  // "216- NOTIFICATION(S) ENFANTS MAJEURS (CRM)" -> "216"
  const codeOf = (d) => (String(d).match(/^\s*(\d{3})\s*[-–]/) || [])[1] || null;
  // label without codes, numbers and punctuation, to compare lines across projects
  const key = (d) => fold(d).replace(/^\s*\d{3}\s*[-–]\s*/, '').replace(/\(.*?\)/g, '').replace(/[\d.,%€*]/g, ' ').replace(/[^A-Z]+/g, ' ').trim();
  const formKey = (l) => (codeOf(l.descriptif) ? codeOf(l.descriptif) + ' ' : '') + key(l.descriptif);

  function check(m, models, fiche) {
    const out = [];
    const add = (level, text) => out.push({ level, text });
    const t = m.totaux, S = m.sommes;

    /* 1. internal consistency */
    if (m.ecarts.length) add('err', `Les lignes lues ne correspondent pas aux sous-totaux imprimés (${m.ecarts.join(', ')}) : une ligne est peut-être mal lue ou manquante.`);
    else add('ok', 'Les sous-totaux par bloc correspondent aux lignes.');
    const ht = r2((S.acte || 0) + (S.formalites || 0) + (S.honoraires || 0));
    if (t.ht != null) {
      if (near(t.ht, ht, 0.02)) add('ok', `Total H.T. cohérent (${eur(t.ht)} = émoluments d’acte + de formalités${S.honoraires ? ' + honoraires' : ''}).`);
      else add('err', `Total H.T. imprimé ${eur(t.ht)} ≠ somme des émoluments ${eur(ht)}.`);
    }
    if (t.tva != null && t.ht != null) {
      const exp = r2(t.ht * 0.2);
      if (near(t.tva, exp, 0.02)) add('ok', `TVA à 20 % correcte (${eur(t.tva)}).`);
      else add('warn', `TVA ${eur(t.tva)} ≠ 20 % du H.T. (${eur(exp)}). Taux réduit, DOM ou erreur ?`);
    }
    if (t.total != null && t.ht != null) {
      const exp = r2(t.ht + (t.tva || 0) + (S.debours || 0) + (S.tresor || 0));
      if (near(t.total, exp, 0.05)) add('ok', `Total général cohérent (${eur(t.total)}).`);
      else add('err', `Total général ${eur(t.total)} ≠ H.T. + TVA + débours + trésor (${eur(exp)}).`);
    }
    for (const l of m.lignes) {
      if (l.base != null && l.unitaire != null && l.montant != null && l.base > 0 && l.base < 10000 && !near(l.base * l.unitaire, l.montant, 0.02 + l.base * 0.005))
        add('warn', `« ${l.descriptif} » : ${l.base} × ${eur(l.unitaire)} ≠ ${eur(l.montant)}.`);
    }

    /* 2. treasury: rate checks */
    const acteBase = (m.lignes.find((l) => l.cat === 'acte' && l.base > 1000) || {}).base;
    for (const l of m.lignes.filter((x) => x.cat === 'tresor' && x.base > 1000)) {
      const rate = (l.descriptif.match(/(\d+[.,]\d+)\s*%/) || [])[1];
      if (rate) {
        const r = parseFloat(rate.replace(',', '.')) / 100;
        let exp = Math.round(l.base * r);
        if (/C\.?S\.?I/i.test(l.descriptif)) exp = Math.max(15, exp);
        if (near(l.montant, exp, 1)) add('ok', `${l.descriptif} : ${eur(l.montant)} = ${rate} % de ${eur(l.base)}.`);
        else add('warn', `${l.descriptif} : ${eur(l.montant)} au lieu de ${eur(exp)} (${rate} % de ${eur(l.base)}${/C\.?S\.?I/i.test(l.descriptif) ? ', minimum 15 €' : ''}).`);
      }
      if (acteBase && !near(l.base, acteBase, 1))
        add('info', `${l.descriptif} calculé sur ${eur(l.base)}, alors que l’émolument d’acte est sur ${eur(acteBase)} (${Math.round((l.base / acteBase) * 100)} %). Normal si seule une partie est taxable (ex. apport pour moitié) : à vérifier.`);
    }

    /* 3. comparison with the act's models */
    const mods = models.filter((x) => x && x.lignes);
    if (!mods.length) {
      add('info', 'Aucun modèle de taxe enregistré pour cet acte : seule la cohérence interne a été vérifiée. Ajoute des modèles à l’acte pour comparer les lignes.');
    } else {
      const n = mods.length, need = Math.max(1, Math.ceil(n / 2));
      const freq = (cat, kf) => {
        const c = new Map();
        for (const md of mods) for (const k of new Set(md.lignes.filter((l) => l.cat === cat).map(kf))) c.set(k, (c.get(k) || 0) + 1);
        return c;
      };
      const label = (cat, kf, k) => { for (const md of mods) { const l = md.lignes.find((x) => x.cat === cat && kf(x) === k); if (l) return l.descriptif; } return k; };
      for (const [cat, name] of [['formalites', 'Formalité'], ['debours', 'Débours'], ['tresor', 'Ligne de trésor']]) {
        const kf = cat === 'formalites' ? formKey : (l) => key(l.descriptif);
        const fr = freq(cat, kf), here = new Set(m.lignes.filter((l) => l.cat === cat).map(kf));
        for (const [k, c] of fr) if (c >= need && !here.has(k)) add('warn', `${name} habituelle absente : « ${label(cat, kf, k)} » (dans ${c} modèle${c > 1 ? 's' : ''} sur ${n}).`);
        for (const l of m.lignes.filter((x) => x.cat === cat)) if (!fr.has(kf(l))) add('info', `${name} inhabituelle pour cet acte : « ${l.descriptif} » (absente des modèles).`);
      }
      const acteKeys = new Set(mods.flatMap((md) => md.lignes.filter((l) => l.cat === 'acte').map((l) => key(l.descriptif))));
      for (const l of m.lignes.filter((x) => x.cat === 'acte'))
        if (acteKeys.has(key(l.descriptif))) add('ok', `Émolument d’acte conforme aux modèles (« ${l.descriptif} »).`);
        else add('warn', `Émolument d’acte « ${l.descriptif} » différent des modèles (${[...new Set(mods.flatMap((md) => md.lignes.filter((x) => x.cat === 'acte').map((x) => x.descriptif)))].join(' ; ')}).`);
      // quantities of formalities (copies…) far from the models
      for (const l of m.lignes.filter((x) => x.cat === 'formalites' && x.base > 1)) {
        const qs = mods.flatMap((md) => md.lignes.filter((x) => x.cat === 'formalites' && formKey(x) === formKey(l)).map((x) => x.base)).filter((x) => x > 0);
        if (qs.length && !qs.some((q) => q === l.base)) add('info', `« ${l.descriptif} » : quantité ${l.base} (modèles : ${[...new Set(qs)].join(', ')}).`);
      }
    }

    /* 4. formalities listed in the tax sheet */
    const codes = (fiche?.formalitesListe || []).length
      ? [...new Set(fiche.formalitesListe.filter((x) => x.cas !== 'selon' && x.code).map((x) => x.code))]
      : [...new Set(String(fiche?.formalites || '').match(/\b\d{3}\b/g) || [])];
    if (codes.length) {
      const here = new Set(m.lignes.filter((l) => l.cat === 'formalites').map((l) => codeOf(l.descriptif)).filter(Boolean));
      const missing = codes.filter((c) => !here.has(c));
      if (missing.length) add('info', `Formalités citées dans la fiche de taxation mais absentes du projet : ${missing.join(', ')} (à vérifier selon le dossier).`);
    }
    return out;
  }
  const r2 = (x) => Math.round(x * 100) / 100;

  /* rank the acts by similarity with the project's wording */
  function suggest(m, cards) {
    const words = (s) => new Set(fold(s).split(/[^A-Z]+/).filter((w) => w.length > 3));
    const target = words([m.libelle, ...m.lignes.filter((l) => l.cat === 'acte').map((l) => l.descriptif)].join(' '));
    const score = (c) => {
      const w = words([c.name, c.fiche.tarif, ...Object.values(c.fiche.modeles || {}).map((x) => x.libelle)].join(' '));
      let s = 0; for (const x of target) if (w.has(x)) s++;
      return s + (Object.keys(c.fiche.modeles || {}).length ? 0.5 : 0);
    };
    return cards.map((c) => ({ ...c, s: score(c) })).sort((a, b) => b.s - a.s);
  }

  return { check, suggest };
})();
