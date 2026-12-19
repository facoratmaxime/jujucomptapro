/* Pre-tax screens: catalogue of acts, form of an act with the pre-tax updated live, saved pre-taxes.
 * Saved pre-taxes live in "pretaxes.json" (merged one by one, synced with Google Drive).
 * Uses the app's helpers ($, esc, toast, when, uid, renderNav, printPage, Shared, Lex) at call time. */
'use strict';

const PT_AIDE = {
  dept: 'Le département où se trouve le bien fixe le taux du droit départemental : 5 % dans la plupart des départements (actes signés du 1er avril 2025 au 31 mars 2028), 4,50 % dans onze départements, 3,80 % dans l’Indre. Tu peux forcer un autre taux si le département a changé le sien.',
  primo: 'Primo-accédant : acquéreur qui n’a pas été propriétaire de sa résidence principale dans les deux années précédant l’achat et qui achète sa résidence principale. Dans les départements à 5 %, il reste au taux de 4,50 % pour sa quote-part du prix.',
  tarif: 'Tarif en vigueur : arrêté du 28 février 2020, avec les taux applicables depuis le 1er janvier 2021 (article A. 444-91). L’ancien tarif (arrêté du 26 février 2016) sera ajouté pour les actes concernés.',
  usage: 'En Île-de-France, la vente de bureaux, de locaux commerciaux ou de stockage supporte en plus une taxe additionnelle de 0,60 % au profit de la région (CGI, art. 1599 sexies), sauf locaux achevés depuis moins de 5 ans et ventes exonérées. Ailleurs, l’usage ne change pas les droits.',
  regime: 'Le droit commun est le cas habituel : taux du département + taxe communale 1,20 % + frais d’assiette. Les autres régimes s’appliquent sous conditions, à vérifier dans l’acte : taux réduit de 0,715 % (immeuble neuf ou terrain à bâtir vendu avec TVA, preneur en place d’un bien rural), engagement de revendre ou de construire (droit fixe de 125 €), exonération (SAFER, État, collectivités).',
  bien: 'Le type de bien choisit le modèle de formalités de l’étude : lots de copropriété (syndic, Carrez, documents de copropriété…) ou maison individuelle (assainissement non collectif, mérule…). Pas encore de modèle pour un terrain.',
  contratEnMains: 'Contrat en mains : les frais sont les mêmes, c’est le vendeur qui les paie (réponse de Justine, Q5).',
  prix: 'Prix de vente, meubles compris. L’émolument de vente est calculé sur ce prix par tranches (article A. 444-91).',
  meubles: 'La valeur des meubles vendus avec le bien est retirée de l’assiette des droits de mutation et de la CSI. Elle doit correspondre à des meubles réels, listés et estimés.',
  avant: 'Un avant-contrat authentique est un acte distinct, avec son propre émolument. Un avant-contrat sous seing privé rédigé par l’étude donne lieu à des honoraires libres, soumis à TVA.',
  remise: 'Quand l’étude fait une remise, elle est toujours totale : le notaire ne perçoit aucun émolument (ni d’acte ni de formalités). La provision comprend les cotisations (3 × 4 % du sous-total HT brut) et la TVA sur ces cotisations ; les droits et les débours restent dus.',
  caution: 'Cautionnement (A. 444-127) : quand un tiers se porte caution dans l’acte de prêt, le quart des émoluments du prêt ; par acte séparé, la moitié. L’émolument se calcule sur le montant cautionné, quel que soit le nombre de cautions (confirmé par Justine, Q24).',
  pretSeul: 'Acte de prêt seul. Émolument : barème du prêt (A. 444-143) ou du prêt professionnel (A. 444-139). Droit fixe d’enregistrement de 125 €. Inscription : CSI de 0,05 % sur tout le prêt inscrit + accessoires ; taxe de publicité foncière de 0,715 % sur la part en hypothèque conventionnelle + accessoires (25 € au minimum).',
  pret: 'Prêt signé dans le même acte que la vente (A. 444-143). Avec une hypothèque conventionnelle : taxe de publicité foncière (0,715 %) et CSI (0,10 %) sur le prêt plus les accessoires ; sans hypothèque conventionnelle : CSI seule, sur la même base. Le taux des accessoires dépend de l’offre de prêt (20 % par défaut).',
  forfaits: 'Par défaut, les formalités et débours du modèle de taxe de l’étude (copropriété ou maison selon le type de bien). Tu peux choisir à la place les formalités cochées dans une fiche d’acte ou un forfait. Le nombre de pages fixe la quantité de la copie d’archivage (code 214, 0,19 € par page). « Débours » vide reprend ceux du modèle (31,14 €). La provision sur débours (400 € par défaut) s’ajoute pour ne pas les oublier ; le total est ensuite arrondi à la centaine supérieure pour la provision à demander.',
};

const ptH = (k) => `<button type="button" class="pth" data-h="${k}" title="Aide">?</button>`;
const ptAide = (k) => `<div class="ptaide" data-a="${k}" hidden>${esc(PT_AIDE[k])}</div>`;
const ptRadio = (name, opts, val) => `<div class="ptr">${opts.map(([v, l, dis]) => `<label class="${dis ? 'dis' : ''}"><input type="radio" name="${name}" value="${v}" ${String(val) === String(v) ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${l}</label>`).join('')}</div>`;
const ptLexUrl = (num) => 'https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=NUM_ARTICLE&query=' + encodeURIComponent(num) + '&typePagination=DEFAULT&pageSize=10&page=1';

// rates of the departments: which DGFiP table, when it was last checked, what changed, a link to the official table
function ptDmtoNote() {
  const f = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—'), age = ptDmtoAge();
  const chg = PT_DMTO.changes.length ? `<div class="ptwarn">Nouveaux taux depuis le ${f(PT_DMTO.date)} : ${PT_DMTO.changes.map((c) => `${esc(c.code)} ${esc(c.nom)} ${PT.pct(c.avant)} → ${PT.pct(c.apres)}`).join(' ; ')}.</div>` : '';
  const vieux = age !== null && age > 7 ? `<div class="ptwarn">La vérification automatique des taux n’a pas tourné depuis ${age} jours : vérifie le tableau officiel avant de conclure.</div>` : '';
  return `${chg}${vieux}<p class="muted sm">Taux du tableau DGFiP au ${f(PT_DMTO.date)}${PT_DMTO.verifie ? `, vérifié automatiquement chaque jour (dernière fois le ${f(PT_DMTO.verifie)})` : ''}. <a href="${PT_DMTO.url}" target="_blank" rel="noopener">Tableau officiel ↗</a> · <a href="${PT_DMTO.page}" target="_blank" rel="noopener">tous les tableaux ↗</a> · <a href="https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=NUM_ARTICLE&query=1594+D" target="_blank" rel="noopener">la règle : CGI, art. 1594 D sur Légifrance ↗</a></p>`;
}
// « Mes pré-taxes » (menu on the left, under Formalités): the saved pre-taxes and the buttons to start one
async function viewPretaxe() {
  await Params.apply();
  current = 'pretaxe'; renderNav(); formDirty = false; rerender = () => viewPretaxe();
  const saved = (await Shared.all('pretaxes', 'p:')).map((e) => e.v).sort((a, b) => b.maj - a.maj);
  $('#main').innerHTML = `<div class="hhead"><h2>🧮 Mes pré-taxes <span class="muted">(${saved.length})</span></h2></div>
    <div class="ptacts famcalc"><span class="muted sm">Nouvelle pré-taxe :</span>${['vente-ancien', 'pret', 'actes-fixes'].map((a) => calcBtn({ acte: a })).join('')}</div>
    <p class="ptv0">Le calcul suit les textes (tarif, CGI) et retombe au centime sur les pré-taxes de Justine déjà testées. Compare avec Notafrais et signale les écarts dans un ticket.</p>
    <div class="list">${saved.map((p) => `<button class="item hm" data-pt="${esc(p.id)}"><span class="t">${esc(p.ref || 'Sans référence')}<br><span class="muted sm">${esc(p.inputs?.ficheNom || PT.ACTES[p.acte]?.titre || p.acte)}${p.inputs?.prix ? ' · prix ' + PT.eur(PT.num(p.inputs.prix)) : ''}</span></span>
      <span class="ptsum"><b>${PT.eur(p.total)}</b><span class="muted sm">${when(p.maj)}</span></span></button>`).join('') || '<p class="muted">Aucune pré-taxe enregistrée.</p>'}</div>`;
  $('#main').querySelectorAll('[data-calc]').forEach((b) => (b.onclick = () => { const c = JSON.parse(b.dataset.calc); viewPretaxeActe.from = 'mes'; viewPretaxeActe(c.acte, undefined, c.preset); }));
  $('#main').querySelectorAll('[data-pt]').forEach((b) => (b.onclick = () => { const p = saved.find((x) => x.id === b.dataset.pt); viewPretaxeActe.from = 'mes'; if (p) viewPretaxeActe(p.acte, p.id); }));
}

// the page a pre-tax was opened from (Actes, Formalités), else « Mes pré-taxes »
const ptFromSec = () => SECTIONS.find((x) => x.id === viewPretaxeActe.from) || null;
const ptBackFav = () => viewPretaxeActe.from === 'favoris';
async function viewPretaxeActe(acteId, savedId, preset) {
  await ptDmtoLoad();
  await Params.apply(); // the office's settings (Backoffice) before the defaults are read
  current = ptFromSec() || 'pretaxe'; renderNav(); formDirty = false; rerender = null;
  const A = PT.ACTES[acteId]; if (!A) return viewPretaxe();
  const saved = savedId ? await Shared.get('pretaxes', 'p:' + savedId) : null;
  const v = { ...A.defauts, ...(saved ? {} : preset || {}), ...(saved?.inputs || {}) };
  const lex = Lex.data?.articles?.['A444-91']?.text;
  // act sheets whose formalities are ticked (Actes › …): their list feeds the pre-tax
  const sources = [];
  try {
    const asec = SECTIONS.find((x) => x.id === 'actes');
    for (const d of (await entries(await secDir(asec))).filter((x) => x.kind === 'directory')) {
      const f = (await readJSON(d, FICHE_FILE)) || {};
      if ((f.formalitesListe || []).length) sources.push({ nom: d.name, liste: f.formalitesListe });
    }
  } catch { /* no sheets yet */ }
  sources.sort((a, b) => (/vente/i.test(b.nom) - /vente/i.test(a.nom)) || a.nom.localeCompare(b.nom, 'fr'));
  const conforme = PT.baremeConforme(lex);
  $('#main').innerHTML = `<div class="ftop"><button class="sec" id="ptBack">← ${ptFromSec() ? esc(ptFromSec().nom) : ptBackFav() ? 'Mes favoris' : 'Mes pré-taxes'}</button>
      <div class="fttl"><h2><span class="kbadge kb-acte">📜 Acte</span>${esc(A.titre)}</h2><div class="fmeta muted sm">${saved ? `Enregistrée ${when(saved.maj)}` : 'Nouvelle pré-taxe'}</div></div>
      <div class="factions">${saved ? '<button class="sec small" id="ptLnk" title="Copier le lien de cette pré-taxe">🔗 Lien</button>' : ''}<button class="sec small" id="ptPrint">🖨️ PDF</button>${saved ? '<button class="sec small" id="ptDup">Dupliquer</button><button class="sec small" id="ptDel">🗑 Supprimer</button>' : ''}<button id="ptSave">Enregistrer</button></div></div>
    ${acteId === 'vente-ancien' ? `<p class="ptv0">Calcul vérifié au centime sur les pré-taxes réelles de l’étude.${conforme === false ? ' <b>Attention : le barème de l’article A. 444-91 sur Légifrance ne correspond plus à celui du calcul.</b>' : conforme ? ' Barème de l’article A. 444-91 conforme à Légifrance.' : ''}</p>` : ''}
    <div class="ptgrid"><form class="ptform" id="ptForm" autocomplete="off">${acteId === 'pret' ? ptFormPret(v) : acteId === 'actes-fixes' ? ptFormFixe(v) : acteId === 'fiche' ? ptFormFiche(v) : `
      <fieldset><legend>Département</legend>
        <label>Département du bien ${ptH('dept')}</label>${ptAide('dept')}
        <select name="dept">${PT_DEPTS.map((d) => `<option value="${d.code}" ${v.dept === d.code ? 'selected' : ''}>${d.code} · ${esc(d.nom)} (${PT.pct(d.taux)})</option>`).join('')}</select>
        ${ptDmtoNote()}
        <label>Taux départemental à appliquer, si différent (%)</label><input type="text" name="tauxDept" inputmode="decimal" value="${esc(v.tauxDept)}" placeholder="automatique">
        <label>Primo-accédant ${ptH('primo')}</label>${ptAide('primo')}${ptRadio('primo', [['false', 'Non'], ['true', 'Oui']], v.primo)}
        <div class="ptsub" data-if="primo"><label>Quote-part du prix pour le primo-accédant (%)</label><input type="text" name="quotePrimo" inputmode="decimal" value="${esc(v.quotePrimo)}"></div>
      </fieldset>
      <fieldset><legend>Données</legend>
        <label>Régime des droits ${ptH('regime')}</label>${ptAide('regime')}<select name="regime">${PT.REGIMES.map(([k, l]) => `<option value="${k}" ${PT.ptRegime(v) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <label>Usage du bien ${ptH('usage')}</label>${ptAide('usage')}${ptRadio('usage', [['habitation', 'Habitation'], ['pro', 'Professionnel : bureaux, commerce, stockage']], v.usage || 'habitation')}
        <label>Type de bien ${ptH('bien')}</label>${ptAide('bien')}${ptRadio('bien', [['copro', 'Appartement, cave, garage… en copropriété'], ['maison', 'Maison individuelle'], ['terrain', 'Terrain (autre que terrain à bâtir)']], v.bien)}
        <label>Vente « contrat en mains » ${ptH('contratEnMains')}</label>${ptAide('contratEnMains')}${ptRadio('contratEnMains', [['false', 'Non'], ['true', 'Oui']], v.contratEnMains)}
        <div class="ptrow"><div><label>Prix de vente, meubles compris (€) ${ptH('prix')}</label>${ptAide('prix')}<input type="text" name="prix" inputmode="decimal" value="${esc(v.prix)}" placeholder="ex. 300 000"></div>
          <div><label>Dont meubles (€) ${ptH('meubles')}</label>${ptAide('meubles')}<input type="text" name="meubles" inputmode="decimal" value="${esc(v.meubles)}" placeholder="0"></div></div>
        <label>Avant-contrat ${ptH('avant')}</label>${ptAide('avant')}${ptRadio('avant', [['agence', 'Compromis d’agence ou pas d’avant-contrat'], ['authentique', 'Authentique'], ['ssp', 'Sous seing privé rédigé par l’étude']], v.avant)}
        <div class="ptsub" data-if="ssp"><label>Honoraires hors taxes (€)</label><input type="text" name="honoraires" inputmode="decimal" value="${esc(v.honoraires)}"></div>
        <label class="ptchk"><input type="checkbox" name="remiseTotale" ${v.remiseTotale ? 'checked' : ''}> Remise des émoluments ${ptH('remise')}</label>${ptAide('remise')}
      </fieldset>
      <fieldset><legend>Prêt dans l’acte ${ptH('pret')}</legend>${ptAide('pret')}
        <div class="ptrow"><div><label>Montant du prêt (€)</label><input type="text" name="pret" inputmode="decimal" value="${esc(v.pret)}" placeholder="vide = pas de prêt"></div>
          <div data-if="pret"><label>Accessoires (%)</label><input type="text" name="accessoires" inputmode="decimal" value="${esc(v.accessoires)}"></div></div>
        <div data-if="pret"><label>Type de prêt <span class="muted sm">(à choisir)</span></label>${ptRadio('typePret', [['particulier', 'Prêt particulier (A. 444-143)'], ['pro', 'Prêt professionnel (A. 444-139)']], v.typePret)}
          ${ptHC(v, 'pret')}
          <label class="ptchk"><input type="checkbox" name="caution" ${v.caution === true ? 'checked' : ''}> Caution <span class="muted sm">(caution d’un tiers dans l’acte : ¼ des émoluments du prêt, A. 444-127)</span></label>
          <div class="ptsub" data-if="cautionV"><label>Montant cautionné (€)</label><input type="text" name="montantCaution" inputmode="decimal" value="${esc(v.montantCaution ?? '')}" placeholder="tout le prêt si vide"><p class="muted sm">Au plus le montant du prêt. Peu importe le nombre de cautions : l’émolument se calcule sur le montant cautionné.</p></div>
</div></fieldset>
      <fieldset><legend>Formalités et débours ${ptH('forfaits')}</legend>${ptAide('forfaits')}
        <label>Émoluments de formalités</label>
        <select name="formSource"><option value="">Modèle de l’étude selon le type de bien (copropriété ou maison)</option>${sources.map((x) => `<option value="${esc(x.nom)}" ${v.formSource === x.nom ? 'selected' : ''}>Formalités cochées dans la fiche « ${esc(x.nom)} » (${x.liste.length})</option>`).join('')}<option value="__forfait" ${v.formSource === '__forfait' ? 'selected' : ''}>Forfait (montant ci-dessous)</option></select>
        ${sources.length ? '' : '<p class="muted sm">Coche les formalités d’un acte dans Actes › fiche de l’acte › « 2. Émoluments de formalités » pour les reprendre ici.</p>'}
        <div class="ptrow"><div><label>Nombre de pages de l’acte</label><input type="text" name="pages" inputmode="numeric" value="${esc(v.pages)}" placeholder="300 (modèle) — copie d’archivage (214)"></div>
          <div data-if="forfait"><label>Forfait de formalités HT (€)</label><input type="text" name="formalites" inputmode="decimal" value="${esc(v.formalites)}"></div>
          <div><label>Débours (€)</label><input type="text" name="debours" inputmode="decimal" value="${esc(v.debours)}" placeholder="31,14 (modèle de l’étude)"></div>
          <div><label>Provision sur débours (€)</label><input type="text" name="provision" inputmode="decimal" value="${esc(v.provision ?? v.provisionPret ?? 400)}"></div></div></fieldset>`}
      <fieldset><legend>Références</legend><input type="text" name="ref" value="${esc(v.ref)}" placeholder="ex. Dossier 2026-148, vente Martin">
        <label>Commentaires</label><textarea name="note" rows="3" placeholder="Notes pour toi : points à vérifier, échanges avec le client… (pas imprimées)">${esc(v.note || '')}</textarea></fieldset>
    </form>
    <div class="ptres card" id="ptRes"></div></div>`;
  const form = $('#ptForm');
  const read = () => {
    const o = {}; for (const el of form.elements) { if (!el.name) continue; if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else if (el.type === 'checkbox') o[el.name] = el.checked; else o[el.name] = el.value; }
    for (const b of ['primo', 'revente5', 'contratEnMains']) if (b in o) o[b] = o[b] === 'true';
    // the list is copied at the time of the pre-tax, so a saved pre-tax does not change when the sheet does
    const src = sources.find((x) => x.nom === o.formSource);
    o.formalitesListe = src ? src.liste : o.formSource && saved?.inputs?.formSource === o.formSource ? saved.inputs.formalitesListe : null;
    if (!o.formalitesListe && o.formSource !== '__forfait') o.formSource = '';
    if (acteId === 'fiche') Object.assign(o, { ficheNom: v.ficheNom, article: v.article, situations: v.situations }); // the sheet's tariff, copied when the pre-tax was started
    return o;
  };
  let last = null; const openK = new Set();
  let lastKey = '';
  const draw = () => {
    const inp = read(), key = JSON.stringify(inp);
    if (key === lastKey) return; // a "change" after the same "input": nothing new (and a redraw would swallow a click)
    lastKey = key;
    const show = (sel, on) => form.querySelectorAll(`[data-if="${sel}"]`).forEach((el) => (el.hidden = !on));
    show('primo', inp.primo); show('pret', PT.num(inp.pret) > 0); show('ssp', inp.avant === 'ssp');
    show('forfait', inp.formSource === '__forfait'); show('inscrit', !inp.sansInscription); show('cautionV', inp.caution === true); show('honoFixe', PT.AVEC_HONORAIRES.has(inp.acte));
    if (acteId === 'fiche') { const st = (inp.situations || [])[+inp.sit] || {}, lab = { fraction: 'Émoluments de l’acte principal (€ HT)', libre: 'Honoraires (€ HT)', pourcentage: 'Assiette de l’émolument (€)', tranches: 'Assiette de l’émolument (€)' }[st.mode];
      show('assiette', !!lab); if (lab && $('#assLab')) $('#assLab').textContent = lab; }
    form.querySelectorAll('[data-ppd]').forEach((p) => { const m = PT.num(inp[p.dataset.ppd]) || 0, hc = Math.min(PT.num(inp.montantHC) || 0, m);
      p.textContent = m ? `Privilège de prêteur de deniers (calculé) : ${PT.eur(m - hc)}${PT.num(inp.montantHC) > m ? ' — l’hypothèque dépasse le prêt : ramenée au montant du prêt' : ''}` : ''; }); show('caution', inp.caution === 'dans' || inp.caution === 'separe');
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
  $('#ptBack').onclick = () => { if (leave()) { if (ptFromSec()) show(ptFromSec()); else if (ptBackFav()) viewFavoris(); else viewPretaxe(); } };
  const save = async (id) => {
    if (!last?.ok) { toast(`Saisis au moins ${A.requis || 'le prix de vente'}.`); return null; }
    const inp = read(), rec = { id, acte: acteId, inputs: inp, total: last.total, ref: inp.ref, maj: Date.now(), cree: saved?.cree || Date.now() };
    await Shared.set('pretaxes', 'p:' + id, rec); formDirty = false; return rec;
  };
  $('#ptSave').onclick = async () => { const rec = await save(saved?.id || uid()); if (rec) { toast('Pré-taxe enregistrée ✓'); viewPretaxeActe(acteId, rec.id); } };
  if ($('#ptDup')) $('#ptDup').onclick = async () => { const rec = await save(uid()); if (rec) { toast('Copie créée ✓'); viewPretaxeActe(acteId, rec.id); } };
  if ($('#ptDel')) $('#ptDel').onclick = async () => { if (!confirm('Supprimer cette pré-taxe ?')) return; await Shared.set('pretaxes', 'p:' + saved.id, null); formDirty = false; toast('Pré-taxe supprimée'); viewPretaxe(); };
  $('#ptPrint').onclick = () => {
    if (!last?.ok) { toast(`Saisis au moins ${A.requis || 'le prix de vente'}.`); return; }
    const inp = read(), fill = printPage(`Pré-taxe ${inp.ref || A.titre}`); if (!fill) return;
    fill(ptPrintHtml(A, inp, last));
  };
  draw();
}

// any act, from its sheet: the situations of its tariff, the base, then formalities, duties and disbursements as amounts
function ptFormFiche(v) {
  const s = v.situations || [];
  return `<fieldset><legend>${esc(v.ficheNom || 'Acte')}</legend>${v.article ? `<p class="muted sm">${esc(v.article)}</p>` : ''}
      ${s.length > 1 ? `<label>Situation</label>${ptRadio('sit', s.map((x, i) => [String(i), `<span>${esc(x.label || 'Situation ' + (i + 1))}<span class="csitm">${esc(typeof Bareme !== 'undefined' ? Bareme.describe(x) : '')}</span></span>`]), String(v.sit ?? 0))}` : `<input type="hidden" name="sit" value="0"><p class="muted sm">${esc(s[0]?.label || '')}${s[0] && typeof Bareme !== 'undefined' ? ' — ' + esc(Bareme.describe(s[0])) : ''}</p>`}
      <div data-if="assiette"><label id="assLab">Assiette de l’émolument (€)</label><input type="text" name="assiette" inputmode="decimal" value="${esc(v.assiette)}"></div>
      <label>Honoraires (€ HT) <span class="muted sm">s’il y en a en plus du tarif ; montant hors taxe, la TVA de 20 % s’ajoute</span></label><input type="text" name="honoraires" inputmode="decimal" value="${esc(v.honoraires ?? '')}" placeholder="0"></fieldset>
    <fieldset><legend>Formalités, droits et débours</legend>
      <div class="ptrow"><div><label>Émoluments de formalités HT (€)</label><input type="text" name="formalites" inputmode="decimal" value="${esc(v.formalites)}" placeholder="0"></div>
        <div><label>Droits et taxes (€)</label><input type="text" name="droits" inputmode="decimal" value="${esc(v.droits)}" placeholder="ex. 125 (enregistrement)"></div></div>
      <div class="ptrow"><div><label>Débours (€)</label><input type="text" name="debours" inputmode="decimal" value="${esc(v.debours)}" placeholder="31,14 (modèle de l’étude)"></div>
        <div><label>Provision sur débours (€)</label><input type="text" name="provision" inputmode="decimal" value="${esc(v.provision ?? 400)}"></div></div>
      <label class="ptchk"><input type="checkbox" name="remiseTotale" ${v.remiseTotale ? 'checked' : ''}> Remise des émoluments ${ptH('remise')}</label>${ptAide('remise')}</fieldset>`;
}

// conventional mortgage amount; the rest of the loan is a lender's privilege (PPD), shown as it is computed
function ptHC(v, loanField) {
  const m = PT.num(v[loanField]) || 0;
  const hc = v.montantHC !== '' && v.montantHC != null ? v.montantHC : ['hypotheque', 'hc'].includes(v.garantie) && m ? String(m) : '';
  return `<label>Montant de l’hypothèque conventionnelle (€)</label><input type="text" name="montantHC" inputmode="decimal" value="${esc(hc)}" placeholder="0 = tout le prêt en privilège de prêteur de deniers">
    <p class="muted sm ppd" data-ppd="${loanField}"></p>`;
}

// standalone mortgage loan (office's pre-tax n° 4990, Notafrais simulator)
function ptFormPret(v) {
  return `<fieldset><legend>Prêt ${ptH('pretSeul')}</legend>${ptAide('pretSeul')}
      <label>Montant du prêt (€)</label><input type="text" name="montant" inputmode="decimal" value="${esc(v.montant)}" placeholder="ex. 300 000">
      <label>Type de prêt <span class="muted sm">(à choisir)</span></label>${ptRadio('typePret', [['particulier', 'Prêt particulier (A. 444-143)'], ['pro', 'Prêt professionnel (A. 444-139) : toujours quand l’emprunteur est une société']], v.typePret)}
      <label class="ptchk"><input type="checkbox" name="sansInscription" ${v.sansInscription || v.garantie === 'aucune' ? 'checked' : ''}> Sans inscription (caution seule…)</label>
      <div data-if="inscrit">${ptHC(v, 'montant')}</div>
      <label>Caution ${ptH('caution')}</label>${ptAide('caution')}${ptRadio('caution', [['aucune', 'Pas de caution'], ['dans', 'Caution d’un tiers dans l’acte de prêt (¼ des émoluments du prêt)'], ['separe', 'Caution par acte séparé (½ des émoluments du prêt)']], v.caution || 'aucune')}
      <div class="ptsub" data-if="caution"><label>Montant cautionné (€)</label><input type="text" name="montantCaution" inputmode="decimal" value="${esc(v.montantCaution ?? '')}" placeholder="tout le prêt si vide"><p class="muted sm">Au plus le montant du prêt. Peu importe le nombre de cautions : l’émolument se calcule sur le montant cautionné.</p></div>
      <label>Accessoires (%)</label><input type="text" name="accessoires" inputmode="decimal" value="${esc(v.accessoires)}"></fieldset>
    <fieldset><legend>Formalités et débours</legend>
      <div class="ptrow">
        <div><label>Pages de l’acte (copie d’archivage)</label><input type="text" name="pages" inputmode="numeric" value="${esc(v.pages)}" placeholder="50 (modèle)"></div></div>
      <div class="ptrow"><div><label>Débours (€)</label><input type="text" name="debours" inputmode="decimal" value="${esc(v.debours)}" placeholder="31,14 (modèle de l’étude)"></div>
        <div><label>Provision sur débours (€)</label><input type="text" name="provision" inputmode="decimal" value="${esc(v.provision)}"></div></div></fieldset>`;
}
// acts with a fixed fee: the office's amounts to ask
function ptFormFixe(v) {
  return `<fieldset><legend>Acte</legend>
      <select name="acte">${PT.forfaits().map(([id, nom, m]) => `<option value="${id}" ${v.acte === id ? 'selected' : ''}>${esc(nom)} — ${PT.eur(m)}</option>`).join('')}</select>
      <div data-if="honoFixe"><label>Honoraires (€ HT) <span class="muted sm">montant hors taxe, la TVA de 20 % s’ajoute</span></label><input type="text" name="honoraires" inputmode="decimal" value="${esc(v.honoraires ?? '')}" placeholder="0"></div>
      <p class="muted sm">Montants à demander de l’étude (réglables dans Backoffice › Paramètres de l’étude) : émoluments, TVA, formalités et débours habituels compris.</p></fieldset>
    <fieldset><legend>Frais en plus</legend>
      <div class="ptrow"><div><label>Demandes d’état civil en France (3,84 € chacune)</label><input type="text" name="ecFrance" inputmode="numeric" value="${esc(v.ecFrance)}" placeholder="0"></div>
        <div><label>Demandes d’état civil à l’étranger (0,66 € chacune)</label><input type="text" name="ecEtranger" inputmode="numeric" value="${esc(v.ecEtranger)}" placeholder="0"></div></div>
      <label>Autres frais éventuels (€)</label><input type="text" name="autres" inputmode="decimal" value="${esc(v.autres)}" placeholder="0"></fieldset>`;
}

// printed pre-tax, laid out like the office's "Projet de taxe": detailed lines, then a summary (fees, VAT, Treasury, disbursements)
function ptPrintHtml(A, inp, r) {
  const E = PT.eur, n = (x) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const L = (k) => r.lines.filter((l) => l.k === k), sum = (ks) => r.lines.filter((l) => ks.includes(l.k)).reduce((a, l) => a + l.montant, 0);
  const row = (lib, base, pu, m, cls = '') => `<tr class="${cls}"><td>${lib}</td><td class="r">${base}</td><td class="r">${pu}</td><td class="r">${m}</td></tr>`;
  const sub = (t) => `<tr class="sub"><td colspan="4">${t}</td></tr>`;
  const items = (l) => (l.items || []).map((f) => row(`${f.code ? esc(f.code) + ' · ' : ''}${esc(f.libelle)}`, n(f.qte), n(f.pu), n(f.montant), 'it')).join('');
  let body = sub('Émoluments du notaire');
  const emP = (l) => row(`<b>${esc(l.lib)}</b> (A. ${l.art.slice(1)})`, n(l.base), '', `<b>${n(l.montant)}</b>`), seul = !L('emol').length;
  if (seul) for (const l of L('emolPret')) body += emP(l); // a loan on its own: its fee first
  for (const l of L('caution')) body += row(`${esc(l.lib)} (A. 444-127)`, n(l.base), '', n(l.montant));
  for (const l of L('emol')) body += row(`<b>Vente</b> (A. 444-91)`, n(l.base), '', `<b>${n(l.montant)}</b>`);
  for (const l of L('emolActe')) body += row(`<b>${esc(l.lib)}</b>`, l.base ? n(l.base) : '', '', `<b>${n(l.montant)}</b>`);
  for (const l of L('remise')) body += row(esc(l.lib), '', '', n(l.montant));
  for (const l of L('formalites')) body += row('<b>Émoluments de formalités</b>', '', '', `<b>${n(l.montant)}</b>`) + items(l);
  for (const l of L('ecretement')) body += row(esc(l.lib), '', '', n(l.montant));
  if (!seul) for (const l of L('emolPret')) body += emP(l);
  for (const l of L('forfait')) body += row(`<b>${esc(l.lib)}</b> — forfait de l’étude`, '', '', `<b>${n(l.montant)}</b>`);
  for (const l of L('formPret')) body += row('<b>Formalités du prêt</b>', '', '', `<b>${n(l.montant)}</b>`) + items(l);
  for (const l of L('honoraires')) body += row(esc(l.lib), '', '', n(l.montant));
  for (const l of L('remiseTotale')) body += row(esc(l.lib), '', '', n(l.montant));
  for (const l of L('cotisation')) body += row(esc(l.lib), '', '', n(l.montant));
  const tresor = r.lines.filter((l) => l.cat === 'etat' && l.k !== 'tva');
  body += sub('Trésor public') + tresor.map((l) => row(esc(l.lib), '', '', n(l.montant))).join('');
  const deb = r.lines.filter((l) => l.cat === 'debours');
  body += sub('Débours') + deb.map((l) => (l.items ? l.items.map((f) => row(esc(f.libelle), '', '', n(f.montant))).join('') : row(esc(l.lib), '', '', n(l.montant)))).join('');
  const emA = sum(['emol', 'emolActe', 'remise', 'emolPret', 'forfait', 'caution']), emF = sum(['formalites', 'formPret']), ecr = sum(['ecretement']), hon = sum(['honoraires']), rem = sum(['remiseTotale']), cot = sum(['cotisation']);
  const ht = emA + emF + ecr + hon + rem + cot, tva = sum(['tva']), tr = tresor.reduce((a, l) => a + l.montant, 0), db = deb.reduce((a, l) => a + l.montant, 0);
  const d = r.dept, meta = A.compute !== PT.ACTES['vente-ancien'].compute ? [['Acte', esc(inp.ficheNom || A.titre)], ['Références', esc(inp.ref || '—')], ...(inp.montant ? [['Prêt', E(PT.num(inp.montant)) + (inp.typePret === 'pro' ? ', professionnel' : '')]] : [])] : [['Acte', esc(A.titre)], ['Références', esc(inp.ref || '—')], ['Prix', E(PT.num(inp.prix)) + (PT.num(inp.meubles) ? ` dont meubles ${E(PT.num(inp.meubles))}` : '')],
    ['Bien', { copro: 'lots de copropriété', maison: 'maison individuelle', terrain: 'terrain' }[inp.bien] || '—'], ['Département', d ? esc(d.code + ' · ' + d.nom) + `, ${PT.pct(r.tauxDept)}${inp.primo ? ' (primo-accédant)' : ''}` : '—'],
    ...(PT.num(inp.pret) ? [['Prêt', E(PT.num(inp.pret)) + (inp.typePret === 'pro' ? ', professionnel' : '') + `, hypothèque conventionnelle ${E(Math.min(PT.num(inp.montantHC) || 0, PT.num(inp.pret)))}, PPD ${E(PT.num(inp.pret) - Math.min(PT.num(inp.montantHC) || 0, PT.num(inp.pret)))} (accessoires ${PT.num(inp.accessoires)} %)`]] : [])];
  const rec = [['Émoluments d’acte', emA], ['Émoluments de formalités', emF], ...(ecr ? [['Écrêtement', ecr]] : []), ...(hon ? [['Honoraires', hon]] : []), ...(rem ? [['Remise / renonciation', rem], ['Cotisations', cot]] : []),
    ['Total HT', ht, 'b'], ['TVA 20 %', tva], ['Trésor public', tr], ['Débours', db], ['Total des frais', r.total, 'b'], ['Provision à demander (arrondie)', r.arrondi, 'tot']];
  return `<style>
    .pt-h{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0ABAB5;padding-bottom:6px;margin-bottom:10px}
    .pt-h h1{margin:0;font-size:22px}.pt-meta{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;font-size:13px;margin:8px 0 14px}
    .pt-meta dt{color:#6b7280}.pt-meta dd{margin:0}
    table.pt{width:100%;border-collapse:collapse;font-size:12.5px}table.pt th{text-align:left;border-bottom:1px solid #999;padding:4px}
    table.pt td{padding:3px 4px;border-bottom:1px solid #eee}table.pt .r{text-align:right;white-space:nowrap}
    table.pt tr.sub td{background:#ebf8f7;color:#124265;font-weight:700;padding-top:8px}table.pt tr.it td:first-child{padding-left:18px;color:#374151}
    .pt-sum{display:flex;justify-content:flex-end;margin-top:14px}.pt-sum table{border-collapse:collapse;min-width:300px;font-size:13px}
    .pt-sum td{padding:3px 8px}.pt-sum .r{text-align:right}.pt-sum tr.b td{border-top:1px solid #999;font-weight:700}
    .pt-sum tr.tot td{border-top:2px solid #111;font-size:16px;font-weight:800}.pt-warn{font-size:12px;color:#92400e;margin-top:10px}
    .pt-note{font-size:11px;color:#6b7280;margin-top:14px}.pt-office{font-size:12.5px;line-height:1.4;margin-bottom:10px;color:#124265}</style>
    ${(() => { const id = PT.identite(); return id.office || id.adresse || id.notaire ? `<div class="pt-office"><b>${esc(id.office || '')}</b>${id.notaire ? '<br>' + esc(id.notaire) : ''}${id.adresse ? '<br>' + esc(id.adresse).replace(/\n/g, '<br>') : ''}${id.contact ? '<br>' + esc(id.contact) : ''}</div>` : ''; })()}
    <div class="pt-h"><h1>Projet de taxe</h1><span>${new Date().toLocaleDateString('fr-FR')}</span></div>
    <dl class="pt-meta">${meta.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    <table class="pt"><tr><th>Désignation</th><th class="r">Base / quantité</th><th class="r">Montant unitaire</th><th class="r">Montant</th></tr>${body}</table>
    <div class="pt-sum"><table>${rec.map(([k, v, c]) => `<tr class="${c || ''}"><td>${k}</td><td class="r">${E(v)}</td></tr>`).join('')}</table></div>
    ${r.warn.length ? `<div class="pt-warn">${r.warn.map((w) => '⚠ ' + esc(w)).join('<br>')}</div>` : ''}
    <p class="pt-note">Pré-taxe indicative établie avec Not’axe : les montants définitifs figurent sur la taxe de l’acte.</p>`;
}

function ptResultHtml(A, inp, r, print = false) {
  if (!r.ok) return `<h3>Pré-taxe</h3><p class="muted">${esc(r.warn.join(' '))}</p>`;
  const d = r.dept, R = r.repartition, share = (x) => (r.total ? (x / r.total * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' %' : '');
  const data = 'montant' in inp ? [`Prêt : ${PT.eur(PT.num(inp.montant))}, ${inp.typePret === 'pro' ? 'professionnel (A. 444-139)' : 'particulier (A. 444-143)'}`,
      (inp.sansInscription || inp.garantie === 'aucune' ? 'Garantie : sans inscription' : `Hypothèque conventionnelle : ${PT.eur(Math.min(PT.num(inp.montantHC) || 0, PT.num(inp.montant)))}, privilège de prêteur de deniers : ${PT.eur(PT.num(inp.montant) - Math.min(PT.num(inp.montantHC) || 0, PT.num(inp.montant)))}, accessoires ${PT.num(inp.accessoires)} %`),
      ...(inp.caution && inp.caution !== 'aucune' ? [`Caution : ${inp.caution === 'dans' ? 'dans l’acte (¼)' : 'acte séparé (½)'}`] : []), 'Tarif : arrêté du 28/02/2020']
    : 'ficheNom' in inp ? [`Acte : ${esc(inp.ficheNom)}`, ...(inp.article ? [`Tarif : ${esc(inp.article)}`] : [])]
    : 'acte' in inp ? [`Acte : ${esc((PT.forfaits().find((x) => x[0] === inp.acte) || [])[1] || '')}`, 'Montants à demander de l’étude (Backoffice › Paramètres)']
    : [`Prix : ${PT.eur(PT.num(inp.prix))}${PT.num(inp.meubles) ? ` dont meubles ${PT.eur(PT.num(inp.meubles))}` : ''}`,
    `Département : ${d ? esc(d.code + ' · ' + d.nom) : '—'}, taux ${PT.pct(r.tauxDept)}${inp.primo ? ', primo-accédant' : ''}`,
    'Tarif : arrêté du 28/02/2020 (taux depuis le 01/01/2021)', `Avant-contrat : ${{ agence: 'compromis d’agence ou aucun', authentique: 'authentique', ssp: 'sous seing privé' }[inp.avant]}`];
  return `<h3>Pré-taxe ${print ? '' : '<span class="muted sm">mise à jour en direct</span>'}</h3>
    <div class="ptdata muted sm">${data.map((x) => `<div>${x}</div>`).join('')}</div>
    <div class="pttotal"><span>Total des frais</span><b>${PT.eur(r.total)}</b></div>
    <div class="ptarr"><span>Provision à demander${{ centaine: ' (arrondie à la centaine supérieure)', dizaine: ' (arrondie à la dizaine supérieure)', euro: ' (arrondie à l’euro supérieur)', aucun: '' }[PT.arrondiMode()]}</span><b>${PT.eur(r.arrondi)}</b></div>
    <div class="ptlines">${r.lines.map((l) => `<div class="ptl ${l.montant < 0 ? 'neg' : ''} ${print ? 'open' : ''}" data-k="${l.k}"><div class="ptlh"><span>${esc(l.lib)}${l.provisoire ? ' <span class="ptprov">provisoire</span>' : ''}${l.art && !print ? ` <a href="${ptLexUrl(l.art)}" target="_blank" rel="noopener" class="lf" onclick="event.stopPropagation()">${l.art.replace(/^A(\d{3})/, 'A. $1')} ↗</a>` : ''}</span><b>${PT.eur(l.montant)}</b></div>
      ${(l.detail || []).length ? `<div class="ptld">${l.detail.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}</div>`).join('')}</div>
    <h4>Répartition</h4><table class="stats"><tr><td>Notaire (émoluments et honoraires HT)</td><td class="r">${PT.eur(R.notaire)}</td><td class="r muted">${share(R.notaire)}</td></tr>
      <tr><td>État (TVA, CSI, droits)</td><td class="r">${PT.eur(R.etat)}</td><td class="r muted">${share(R.etat)}</td></tr>
      <tr><td>Débours</td><td class="r">${PT.eur(R.debours)}</td><td class="r muted">${share(R.debours)}</td></tr></table>
    ${r.warn.length ? `<div class="ptwarn">${r.warn.map((w) => `<div>⚠ ${esc(w)}</div>`).join('')}</div>` : ''}
    ${print ? '<p class="muted">Pré-taxe indicative, version 0 de Not’axe : formalités et débours provisoires.</p>' : '<p class="muted sm">Touche une ligne pour voir son calcul.</p>'}`;
}
