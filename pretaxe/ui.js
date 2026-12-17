/* Pre-tax screens: catalogue of acts, form of an act with the pre-tax updated live, saved pre-taxes.
 * Saved pre-taxes live in "pretaxes.json" (merged one by one, synced with Google Drive).
 * Uses the app's helpers ($, esc, toast, when, uid, renderNav, printPage, Shared, Lex) at call time. */
'use strict';

const PT_AIDE = {
  dept: 'Le département où se trouve le bien fixe le taux du droit départemental : 5 % dans la plupart des départements (actes signés du 1er avril 2025 au 31 mars 2028), 4,50 % dans onze départements, 3,80 % dans l’Indre. Tu peux forcer un autre taux si le département a changé le sien.',
  primo: 'Primo-accédant : acquéreur qui n’a pas été propriétaire de sa résidence principale dans les deux années précédant l’achat et qui achète sa résidence principale. Dans les départements à 5 %, il reste au taux de 4,50 % pour sa quote-part du prix.',
  tarif: 'Tarif en vigueur : arrêté du 28 février 2020, avec les taux applicables depuis le 1er janvier 2021 (article A. 444-91). L’ancien tarif (arrêté du 26 février 2016) sera ajouté pour les actes concernés.',
  acquereur: 'Certains acquéreurs sont exonérés de droits : la SAFER (CGI, art. 1028 ter) et l’État ou les collectivités (CGI, art. 1042). Le preneur en place d’un immeuble rural bénéficie d’un taux réduit (CGI, art. 1594 F quinquies), pas encore calculé ici.',
  bien: 'Le type de bien servira à proposer les formalités habituelles (copropriété : syndic, état daté…). En attendant, les formalités sont un forfait modifiable.',
  revente5: 'L’acquéreur assujetti à la TVA qui s’engage à revendre dans les cinq ans (marchand de biens, CGI, art. 1115) paie des droits réduits ; ce régime n’est pas encore calculé ici.',
  contratEnMains: 'Contrat en mains : les frais sont les mêmes, c’est le vendeur qui les paie (réponse de Justine, Q5).',
  prix: 'Prix de vente, meubles compris. L’émolument de vente est calculé sur ce prix par tranches (article A. 444-91).',
  meubles: 'La valeur des meubles vendus avec le bien est retirée de l’assiette des droits de mutation et de la CSI. Elle doit correspondre à des meubles réels, listés et estimés.',
  avant: 'Un avant-contrat authentique est un acte distinct, avec son propre émolument. Un avant-contrat sous seing privé rédigé par l’étude donne lieu à des honoraires libres, soumis à TVA.',
  remise: 'Rare à l’étude. Le notaire peut consentir une remise de 20 % au plus sur la part de l’émolument calculée sur les tranches à partir de 100 000 € (article A. 444-174).',
  forfaits: 'Par défaut, les formalités et débours du modèle de taxe de l’étude (vente de lots de copropriété). Tu peux choisir à la place les formalités cochées dans une fiche d’acte (Actes › fiche › « 2. Émoluments de formalités ») ou un forfait. Le nombre de pages fixe la quantité de la copie d’archivage numérisé (code 214, 0,19 € par page). Laisse « Débours » vide pour reprendre ceux du modèle (31,14 €).',
};

const ptH = (k) => `<button type="button" class="pth" data-h="${k}" title="Aide">?</button>`;
const ptAide = (k) => `<div class="ptaide" data-a="${k}" hidden>${esc(PT_AIDE[k])}</div>`;
const ptRadio = (name, opts, val) => `<div class="ptr">${opts.map(([v, l, dis]) => `<label class="${dis ? 'dis' : ''}"><input type="radio" name="${name}" value="${v}" ${String(val) === String(v) ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${l}</label>`).join('')}</div>`;
const ptLexUrl = (num) => 'https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=NUM_ARTICLE&query=' + encodeURIComponent(num) + '&typePagination=DEFAULT&pageSize=10&page=1';

async function viewPretaxe() {
  current = 'pretaxe'; renderNav(); formDirty = false; rerender = () => viewPretaxe();
  const saved = (await Shared.all('pretaxes', 'p:')).map((e) => e.v).sort((a, b) => b.maj - a.maj);
  const groups = [];
  for (const g of PT.CATALOGUE) { let G = groups.find((x) => x.rub === g.rub); if (!G) groups.push(G = { rub: g.rub, subs: [] }); G.subs.push(g); }
  $('#main').innerHTML = `<div class="hhead"><h2>🧮 Pré-taxe</h2></div>
    <p class="ptv0">Version 0 : le calcul suit les textes (tarif, CGI) mais n’est pas encore validé sur les pré-taxes de Justine. Compare avec Notafrais et signale les écarts dans un ticket.</p>
    <div class="ptcat">${groups.map((G) => `<div class="card"><h3>${esc(G.rub)}</h3>${G.subs.map((s) => `${s.sous ? `<h4>${esc(s.sous)}</h4>` : ''}
      <div class="ptacts">${s.actes.map(([id, l, ok]) => ok ? `<button class="ptact ok" data-acte="${id}">${esc(l)}</button>` : `<span class="ptact soon" title="Bientôt">${esc(l)}</span>`).join('')}</div>`).join('')}</div>`).join('')}</div>
    <div class="card"><h3>Pré-taxes enregistrées <span class="muted sm">${saved.length || ''}</span></h3><div class="list">${saved.slice(0, 50).map((p) => `<button class="item hm" data-pt="${esc(p.id)}">
      <span class="t">${esc(p.ref || 'Sans référence')}<br><span class="muted sm">${esc(PT.ACTES[p.acte]?.titre || p.acte)} · prix ${PT.eur(PT.num(p.inputs.prix))}</span></span>
      <span class="ptsum"><b>${PT.eur(p.total)}</b><span class="muted sm">${when(p.maj)}</span></span></button>`).join('') || '<p class="muted">Aucune pré-taxe enregistrée.</p>'}</div></div>`;
  $('#main').querySelectorAll('[data-acte]').forEach((b) => (b.onclick = () => viewPretaxeActe(b.dataset.acte)));
  $('#main').querySelectorAll('[data-pt]').forEach((b) => (b.onclick = () => { const p = saved.find((x) => x.id === b.dataset.pt); if (p) viewPretaxeActe(p.acte, p.id); }));
}

async function viewPretaxeActe(acteId, savedId) {
  current = 'pretaxe'; renderNav(); formDirty = false; rerender = null;
  const A = PT.ACTES[acteId]; if (!A) return viewPretaxe();
  const saved = savedId ? await Shared.get('pretaxes', 'p:' + savedId) : null;
  const v = { ...A.defauts, ...(saved?.inputs || {}) };
  const lex = Lex.data?.articles?.['A444-91']?.text;
  // act sheets whose formalities are ticked (Actes › …): their list feeds the pre-tax
  const sources = [];
  try {
    const asec = SECTIONS.find((x) => x.id === 'actes');
    for (const d of (await entries(await sub(compta, asec.nom))).filter((x) => x.kind === 'directory')) {
      const f = (await readJSON(d, FICHE_FILE)) || {};
      if ((f.formalitesListe || []).length) sources.push({ nom: d.name, liste: f.formalitesListe });
    }
  } catch { /* no sheets yet */ }
  sources.sort((a, b) => (/vente/i.test(b.nom) - /vente/i.test(a.nom)) || a.nom.localeCompare(b.nom, 'fr'));
  const conforme = PT.baremeConforme(lex);
  $('#main').innerHTML = `<div class="ftop"><button class="sec" id="ptBack">← Pré-taxe</button>
      <div class="fttl"><h2><span class="kbadge kb-acte">📜 Acte</span>${esc(A.titre)}</h2><div class="fmeta muted sm">${saved ? `Enregistrée ${when(saved.maj)}` : 'Nouvelle pré-taxe'}</div></div>
      <div class="factions">${saved ? '<button class="sec small" id="ptLnk" title="Copier le lien de cette pré-taxe">🔗 Lien</button>' : ''}<button class="sec small" id="ptPrint">🖨️ PDF</button>${saved ? '<button class="sec small" id="ptDup">Dupliquer</button><button class="sec small" id="ptDel">🗑 Supprimer</button>' : ''}<button id="ptSave">Enregistrer</button></div></div>
    <p class="ptv0">Version 0, non validée : formalités et débours sont des forfaits provisoires.${conforme === false ? ' <b>Attention : le barème de l’article A. 444-91 sur Légifrance ne correspond plus à celui du calcul.</b>' : conforme ? ' Barème de l’article A. 444-91 conforme à Légifrance.' : ''}</p>
    <div class="ptgrid"><form class="ptform" id="ptForm" autocomplete="off">
      <fieldset><legend>Département</legend>
        <label>Département du bien ${ptH('dept')}</label>${ptAide('dept')}
        <select name="dept">${PT_DEPTS.map((d) => `<option value="${d.code}" ${v.dept === d.code ? 'selected' : ''}>${d.code} · ${esc(d.nom)} (${PT.pct(d.taux)})</option>`).join('')}</select>
        <p class="muted sm">Taux au ${PT_DEPTS_DATE} (tableau DGFiP). <a href="${PT_DEPTS_SOURCE}" target="_blank" rel="noopener">Source ↗</a></p>
        <label>Taux départemental à appliquer, si différent (%)</label><input type="text" name="tauxDept" inputmode="decimal" value="${esc(v.tauxDept)}" placeholder="automatique">
        <label>Primo-accédant ${ptH('primo')}</label>${ptAide('primo')}${ptRadio('primo', [['false', 'Non'], ['true', 'Oui']], v.primo)}
        <div class="ptsub" data-if="primo"><label>Quote-part du prix pour le primo-accédant (%)</label><input type="text" name="quotePrimo" inputmode="decimal" value="${esc(v.quotePrimo)}">
          <label>Taux voté pour les primo-accédants (%)</label><input type="text" name="tauxPrimo" inputmode="decimal" value="${esc(v.tauxPrimo)}"></div>
      </fieldset>
      <fieldset><legend>Tarif</legend><label>Tarif à appliquer ${ptH('tarif')}</label>${ptAide('tarif')}
        ${ptRadio('tarif', [['2021', 'Tarif en vigueur (arrêté du 28/02/2020, taux depuis le 01/01/2021)'], ['2016', 'Ancien tarif (arrêté du 26/02/2016) · bientôt', true]], v.tarif)}</fieldset>
      <fieldset><legend>Données</legend>
        <label>Acquéreur ${ptH('acquereur')}</label>${ptAide('acquereur')}${ptRadio('acquereur', [['aucun', 'Aucune particularité'], ['safer', 'SAFER (ou substitution par la SAFER)'], ['public', 'État, département, commune…'], ['preneur', 'Preneur en place (immeuble rural)']], v.acquereur)}
        <label>Type de bien ${ptH('bien')}</label>${ptAide('bien')}${ptRadio('bien', [['copro', 'Appartement, cave, garage… en copropriété'], ['maison', 'Maison individuelle'], ['terrain', 'Terrain (autre que terrain à bâtir)']], v.bien)}
        <label>Engagement de revendre dans les 5 ans ${ptH('revente5')}</label>${ptAide('revente5')}${ptRadio('revente5', [['false', 'Non'], ['true', 'Oui']], v.revente5)}
        <label>Vente « contrat en mains » ${ptH('contratEnMains')}</label>${ptAide('contratEnMains')}${ptRadio('contratEnMains', [['false', 'Non'], ['true', 'Oui']], v.contratEnMains)}
        <div class="ptrow"><div><label>Prix de vente, meubles compris (€) ${ptH('prix')}</label>${ptAide('prix')}<input type="text" name="prix" inputmode="decimal" value="${esc(v.prix)}" placeholder="ex. 300 000"></div>
          <div><label>Dont meubles (€) ${ptH('meubles')}</label>${ptAide('meubles')}<input type="text" name="meubles" inputmode="decimal" value="${esc(v.meubles)}" placeholder="0"></div></div>
        <label>Avant-contrat ${ptH('avant')}</label>${ptAide('avant')}${ptRadio('avant', [['agence', 'Compromis d’agence ou pas d’avant-contrat'], ['authentique', 'Authentique'], ['ssp', 'Sous seing privé rédigé par l’étude']], v.avant)}
        <div class="ptsub" data-if="ssp"><label>Honoraires hors taxes (€)</label><input type="text" name="honoraires" inputmode="decimal" value="${esc(v.honoraires)}"></div>
        <label>Remise sur émoluments (%, 20 au plus) ${ptH('remise')}</label>${ptAide('remise')}<input type="text" name="remise" inputmode="decimal" value="${esc(v.remise)}">
      </fieldset>
      <fieldset><legend>Formalités et débours ${ptH('forfaits')}</legend>${ptAide('forfaits')}
        <label>Émoluments de formalités</label>
        <select name="formSource"><option value="">Modèle de l’étude — vente de lots de copropriété (${PT.MODELE_COPRO.length} lignes)</option>${sources.map((x) => `<option value="${esc(x.nom)}" ${v.formSource === x.nom ? 'selected' : ''}>Formalités cochées dans la fiche « ${esc(x.nom)} » (${x.liste.length})</option>`).join('')}<option value="__forfait" ${v.formSource === '__forfait' ? 'selected' : ''}>Forfait (montant ci-dessous)</option></select>
        ${sources.length ? '' : '<p class="muted sm">Coche les formalités d’un acte dans Actes › fiche de l’acte › « 2. Émoluments de formalités » pour les reprendre ici.</p>'}
        <div class="ptrow"><div><label>Nombre de pages de l’acte</label><input type="text" name="pages" inputmode="numeric" value="${esc(v.pages)}" placeholder="quantité de la copie d’archivage (214)"></div>
          <div data-if="forfait"><label>Forfait de formalités HT (€)</label><input type="text" name="formalites" inputmode="decimal" value="${esc(v.formalites)}"></div>
          <div><label>Débours (€)</label><input type="text" name="debours" inputmode="decimal" value="${esc(v.debours)}" placeholder="31,14 (modèle de l’étude)"></div></div></fieldset>
      <fieldset><legend>Références</legend><input type="text" name="ref" value="${esc(v.ref)}" placeholder="ex. Dossier 2026-148, vente Martin"></fieldset>
    </form>
    <div class="ptres card" id="ptRes"></div></div>`;
  const form = $('#ptForm');
  const read = () => {
    const o = {}; for (const el of form.elements) { if (!el.name) continue; if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else o[el.name] = el.value; }
    for (const b of ['primo', 'revente5', 'contratEnMains']) o[b] = o[b] === 'true';
    // the list is copied at the time of the pre-tax, so a saved pre-tax does not change when the sheet does
    const src = sources.find((x) => x.nom === o.formSource);
    o.formalitesListe = src ? src.liste : o.formSource && saved?.inputs?.formSource === o.formSource ? saved.inputs.formalitesListe : null;
    if (!o.formalitesListe && o.formSource !== '__forfait') o.formSource = '';
    return o;
  };
  let last = null; const openK = new Set();
  let lastKey = '';
  const draw = () => {
    const inp = read(), key = JSON.stringify(inp);
    if (key === lastKey) return; // a "change" after the same "input": nothing new (and a redraw would swallow a click)
    lastKey = key;
    form.querySelector('[data-if="primo"]').hidden = !inp.primo;
    form.querySelector('[data-if="ssp"]').hidden = inp.avant !== 'ssp';
    form.querySelector('[data-if="forfait"]').hidden = inp.formSource !== '__forfait';
    const r = last = A.compute(inp, { dept: ptDept });
    $('#ptRes').innerHTML = ptResultHtml(A, inp, r);
    // lines opened by the user stay open when the pre-tax is redrawn
    $('#ptRes').querySelectorAll('.ptl').forEach((row) => {
      if (openK.has(row.dataset.k)) row.classList.add('open');
      row.onclick = () => { row.classList.toggle('open'); openK[row.classList.contains('open') ? 'add' : 'delete'](row.dataset.k); };
    });
  };
  form.addEventListener('input', () => { formDirty = true; $('#ptSave').classList.add('dirty'); draw(); });
  form.addEventListener('change', draw);
  form.onsubmit = (e) => e.preventDefault();
  $('#main').querySelectorAll('.pth').forEach((b) => (b.onclick = () => { const a = $('#main').querySelector(`.ptaide[data-a="${b.dataset.h}"]`); if (a) a.hidden = !a.hidden; }));
  if ($('#ptLnk')) $('#ptLnk').onclick = copyLink;
  $('#ptBack').onclick = () => { if (leave()) viewPretaxe(); };
  const save = async (id) => {
    if (!last?.ok) { toast('Saisis au moins le prix de vente.'); return null; }
    const inp = read(), rec = { id, acte: acteId, inputs: inp, total: last.total, ref: inp.ref, maj: Date.now(), cree: saved?.cree || Date.now() };
    await Shared.set('pretaxes', 'p:' + id, rec); formDirty = false; return rec;
  };
  $('#ptSave').onclick = async () => { const rec = await save(saved?.id || uid()); if (rec) { toast('Pré-taxe enregistrée ✓'); viewPretaxeActe(acteId, rec.id); } };
  if ($('#ptDup')) $('#ptDup').onclick = async () => { const rec = await save(uid()); if (rec) { toast('Copie créée ✓'); viewPretaxeActe(acteId, rec.id); } };
  if ($('#ptDel')) $('#ptDel').onclick = async () => { if (!confirm('Supprimer cette pré-taxe ?')) return; await Shared.set('pretaxes', 'p:' + saved.id, null); formDirty = false; toast('Pré-taxe supprimée'); viewPretaxe(); };
  $('#ptPrint').onclick = () => {
    if (!last?.ok) { toast('Saisis au moins le prix de vente.'); return; }
    const inp = read(), fill = printPage(`Pré-taxe ${inp.ref || A.titre}`); if (!fill) return;
    fill(`<h1>Pré-taxe · ${esc(A.titre)}</h1>${inp.ref ? `<p><b>Références :</b> ${esc(inp.ref)}</p>` : ''}${ptResultHtml(A, inp, last, true)}`);
  };
  draw();
}

function ptResultHtml(A, inp, r, print = false) {
  if (!r.ok) return `<h3>Pré-taxe</h3><p class="muted">${esc(r.warn.join(' '))}</p>`;
  const d = r.dept, R = r.repartition, share = (x) => (r.total ? (x / r.total * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' %' : '');
  const data = [`Prix : ${PT.eur(PT.num(inp.prix))}${PT.num(inp.meubles) ? ` dont meubles ${PT.eur(PT.num(inp.meubles))}` : ''}`,
    `Département : ${d ? esc(d.code + ' · ' + d.nom) : '—'}, taux ${PT.pct(r.tauxDept)}${inp.primo ? ', primo-accédant' : ''}`,
    'Tarif : arrêté du 28/02/2020 (taux depuis le 01/01/2021)', `Avant-contrat : ${{ agence: 'compromis d’agence ou aucun', authentique: 'authentique', ssp: 'sous seing privé' }[inp.avant]}`];
  return `<h3>Pré-taxe ${print ? '' : '<span class="muted sm">mise à jour en direct</span>'}</h3>
    <div class="ptdata muted sm">${data.map((x) => `<div>${x}</div>`).join('')}</div>
    <div class="pttotal"><span>Total des frais</span><b>${PT.eur(r.total)}</b></div>
    <div class="ptlines">${r.lines.map((l) => `<div class="ptl ${l.montant < 0 ? 'neg' : ''} ${print ? 'open' : ''}" data-k="${l.k}"><div class="ptlh"><span>${esc(l.lib)}${l.provisoire ? ' <span class="ptprov">provisoire</span>' : ''}${l.art && !print ? ` <a href="${ptLexUrl(l.art)}" target="_blank" rel="noopener" class="lf" onclick="event.stopPropagation()">${l.art.replace(/^A(\d{3})/, 'A. $1')} ↗</a>` : ''}</span><b>${PT.eur(l.montant)}</b></div>
      ${(l.detail || []).length ? `<div class="ptld">${l.detail.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}</div>`).join('')}</div>
    <h4>Répartition</h4><table class="stats"><tr><td>Notaire (émoluments et honoraires HT)</td><td class="r">${PT.eur(R.notaire)}</td><td class="r muted">${share(R.notaire)}</td></tr>
      <tr><td>État (TVA, CSI, droits)</td><td class="r">${PT.eur(R.etat)}</td><td class="r muted">${share(R.etat)}</td></tr>
      <tr><td>Débours</td><td class="r">${PT.eur(R.debours)}</td><td class="r muted">${share(R.debours)}</td></tr></table>
    ${r.warn.length ? `<div class="ptwarn">${r.warn.map((w) => `<div>⚠ ${esc(w)}</div>`).join('')}</div>` : ''}
    ${print ? '<p class="muted">Pré-taxe indicative, version 0 de Not’axe : formalités et débours provisoires.</p>' : '<p class="muted sm">Touche une ligne pour voir son calcul.</p>'}`;
}
