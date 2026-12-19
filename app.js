/* Not'axe
 * Data (PDF, notes, tax sheets) is kept on the device (IndexedDB, works offline)
 * and synced with a "Not'axe" folder in Google Drive (drive.js).
 * Nothing is sent to GitHub. */
'use strict';

const SECTIONS = [
  { id: 'actes', nom: 'Actes', type: 'multi', cat: 'Actes', kind: 'acte', badge: 'Acte', icon: '📜', taches: false },
  { id: 'formalites', nom: 'Formalités', type: 'multi', cat: 'Formalités', kind: 'formalite', badge: 'Formalité', icon: '🧾', droits: false, listeFormalites: false, tarif: false, modeles: false, journal: false, taches: false },
  { id: 'dg', nom: 'Dispositions générales', type: 'flat' },
  { id: 'reglements', nom: 'Règlements', type: 'flat' },
  { id: 'modif2018', nom: 'Modifications règlements 2018', type: 'flat' },
  { id: 'deonto', nom: 'Code de déontologie', type: 'flat' },
  { id: 'circulaires', nom: 'Circulaires', type: 'multi' },
  { id: 'docs', nom: 'Documents créés', type: 'files' },
  { id: 'cloture', nom: 'Clôture annuelle et DAP', type: 'files' },
];
const NOTES_FILE = 'Commentaires-Observations.md';
const STATUTS = [['a_completer', 'À compléter'], ['a_verifier', 'À vérifier'], ['valide', 'Validée']];
const statutOf = (f) => (f && f.statut) || (f && (f.tarif || f.commentaires || (f.journal || []).length) ? 'a_verifier' : 'a_completer');
const statutLabel = (k) => (STATUTS.find((s) => s[0] === k) || STATUTS[0])[1];
const statutBadge = (f) => { const k = statutOf(f); return `<span class="st st-${k}">${statutLabel(k)}</span>`; };
function notesMd(title, f) {
  const j = (f.journal || []).map((e) => `- ${new Date(e.d).toLocaleDateString('fr-FR')} : ${e.t.replace(/\n/g, ' ')}`).join('\n');
  return `# ${title}\n\n${f.commentaires || ''}\n${j ? `\n## Journal des cas particuliers\n\n${j}\n` : ''}`;
}
const FICHE_FILE = 'fiche.json';
const MODELES = 'Modèles de taxe';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let root = null;        // root node ("Not'axe")
let compta = null;      // Études/<study>/Comptabilité
let communCompta = null; // Commun/Comptabilité: reference texts shared by every study
// folder of a section: the reference texts are common to every study, the rest belongs to the active study
const secDir = (sec, create = true) => FS.dir(COMMUN_SECS.includes(sec.id) ? communCompta : compta, sec.nom, create);
let current = null;     // displayed section
let rerender = null;    // redraws the current screen (after a sync brought changes)
let formDirty = false;  // unsaved text in the current screen

/* ---------- small helpers ---------- */
function toast(msg, ms = 2800) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); if (ms) toast.t = setTimeout(() => (t.hidden = true), ms);
}
const sub = (dir, name, create = true) => FS.dir(dir, name, create);
const entries = (dir) => FS.list(dir);
const readJSON = (dir, name) => FS.readJSON(dir, name);
const writeFile = (dir, name, data) => FS.write(dir, name, data);
const copyInto = (dir, file) => FS.copyInto(dir, file);
function safeName(s) {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110).replace(/[. ]+$/, '') || 'Sans titre';
}
async function openFile(node) {
  try {
    const b = await FS.blob(node);
    const url = URL.createObjectURL(b.type ? b : new Blob([b], { type: node.mime || guessMime(node.name) }));
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    // phones without a built-in PDF viewer (and Word/Excel files) are downloaded instead
    if (navigator.pdfViewerEnabled === false || !/pdf|text|image/.test(b.type || node.mime || '')) a.download = node.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { toast(e.message, 5000); }
}
/* Read a picked file fully into memory right away: files from synced folders
 * (Google Drive for desktop, OneDrive…) can become unreadable a few seconds later. */
async function memCopy(file) {
  for (let k = 0; ; k++) {
    try {
      const buf = await file.arrayBuffer();
      return new File([buf], file.name, { type: file.type || guessMime(file.name), lastModified: file.lastModified });
    } catch (e) { if (k >= 2) throw e; await new Promise((r) => setTimeout(r, 400 * (k + 1))); }
  }
}
function reportFailures(fails, what) {
  if (!fails.length) return;
  alert(`${fails.length} ${what} n’ont pas pu être importés :\n\n` + fails.slice(0, 30).join('\n') + (fails.length > 30 ? `\n… et ${fails.length - 30} autres` : '') +
    '\n\nRéessaie avec ces fichiers seuls. S’ils sont dans un dossier Google Drive ou OneDrive, copie-les d’abord sur le bureau.');
}
async function addFiles(dir, files) {
  const fails = [], added = [];
  for (let i = 0; i < files.length; i++) {
    toast(`Ajout… ${i + 1}/${files.length}`, 0);
    try { const f = await memCopy(files[i]); added.push({ name: await copyInto(dir, f), file: f }); } catch (e) { console.warn(e); fails.push(files[i].name); }
  }
  toast(`${added.length} fichier(s) ajouté(s) ✓`); reportFailures(fails, 'fichier(s)'); setTimeout(Search.indexPdfs, 2000);
  return added;
}
addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Erreur : ' + (e.reason?.message || e.reason), 6000); });
const fmtTime = (t) => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' ko');

/* ---------- version ---------- */
function versionText() {
  if (!self.APP_VERSION) return '';
  const d = new Date(self.APP_BUILD);
  const when = isNaN(d) ? '' : ` · mise en prod le ${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  return `Version ${self.APP_VERSION}${when}`;
}

/* ---------- start-up ---------- */
async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  const setHH = () => document.documentElement.style.setProperty('--hh', $('.top').offsetHeight + 'px');
  addEventListener('resize', setHH); setHH();
  try { if (!localStorage.getItem('jcp.etudeDossier')) localStorage.setItem('jcp.etude', 'test'); } catch { /* private mode */ }
  // before 3.51 everything sat at the top of the Not'axe folder: now one folder per study
  if (await Etudes.migrate()) Shared.forget(); // stores read before the move are read again from their new place
  root = await FS.root();
  compta = await sub(root, 'Comptabilité');
  communCompta = await sub(await FS.commun(), 'Comptabilité');
  await sub(root, 'Ressources humaines');
  for (const s of SECTIONS) await secDir(s);
  Drive.reviewer = SyncReview.open; // window to accept or refuse the changes before a sync
  Drive.on(renderStatus);
  Drive.onRemoteChange(() => { Shared.forget(); setTimeout(Search.indexPdfs, 1500);
    if (rerender && !formDirty) rerender();
    else toast('Nouvelles données reçues de Google Drive (enregistre pour les voir).', 4000);
  });
  $('#status').onclick = statusClick;
  await Promise.race([Lex.load(), new Promise((r) => setTimeout(r, 1500))]);
  await Drive.init();
  renderNav();
  toast("Not'axe · " + versionText(), 3500);
  setTimeout(Search.indexPdfs, 4000);
  let gsT = null;
  $('#gs').oninput = () => { clearTimeout(gsT); gsT = setTimeout(() => { const q = $('#gs').value.trim(); if (q.length > 1) { if (leave()) viewSearch(q); } }, 350); };
  $('#gsForm').onsubmit = (e) => { e.preventDefault(); clearTimeout(gsT); const q = $('#gs').value.trim(); if (q && leave()) viewSearch(q); $('#gs').blur(); };
  Search.onIndex((i) => { if (!i.total && !i.running) { clearTimeout(fillArticles.t); fillArticles.t = setTimeout(fillArticles, 800); } });
  Search.onIndex((i) => { const el = $('#idxInfo'); if (el) el.textContent = i.total ? `Indexation du contenu des fichiers : ${i.done}/${i.total}…` : ''; });
  $('.logo').onclick = $('.top h1').onclick = () => { if (leave()) viewHome(); };
  if (!Drive.state.connected && !(await kvGet('welcomeDone'))) viewData();
  else if (location.hash.length > 1) AppHistory.route(location.hash); // direct link, shortcut, pasted address
  else viewHome();
}

/* ---------- sync status in the header ---------- */
function renderStatus(s) {
  const el = $('#status');
  const p = s.pending ? ` · ${s.pending} modif. en attente` : '';
  let txt;
  if (!s.connected) txt = '☁ Connecter Drive';
  else if (s.status === 'sync') txt = '⟳ ' + (s.progress || 'Synchronisation…');
  else if (s.status === 'offline') txt = '⚡ Hors ligne' + p;
  else if (s.status === 'auth') txt = '🔑 Reconnecter Google' + p;
  else if (s.status === 'error') txt = '⚠ Erreur de synchro' + p;
  else if (s.status === 'review') txt = '⚖ Changements à valider';
  else if (s.status === 'ok') txt = (s.pending ? '⟳ ' : '✓ ') + 'Drive ' + fmtTime(s.last) + p;
  else txt = '☁ Drive' + p;
  el.textContent = txt;
  el.title = s.error || '';
  el.className = 'status ' + (s.status === 'error' || s.status === 'auth' || !s.connected ? 'warn' : '');
  const d = $('#syncInfo'); if (d) d.innerHTML = syncInfo(s);
}
async function statusClick() {
  const s = Drive.state;
  if (!s.connected) return viewData();
  if (s.status === 'auth') return connectGoogle();
  if (s.status === 'error') { toast(s.error, 6000); }
  Drive.sync(true);
}
async function connectGoogle(chooseAccount = false) {
  if (!Drive.clientId()) { viewData(); return toast('Renseigne d’abord l’identifiant client Google.', 4000); }
  try { await Drive.connect(chooseAccount === true); toast('Google Drive connecté ✓'); if (rerender) rerender(); }
  catch (e) { toast(e.message, 6000); }
}

/* ---------- navigation ---------- */
function renderNav() {
  const secBtn = (s) => `<button data-id="${s.id}" class="${current?.id === s.id ? 'on' : ''}">${esc(s.nom)}</button>`;
  // one markup: a side menu on a computer (full, or a rail of icons when retracted), a drawer on a phone (style.css)
  const inGroup = (ids) => ids.includes(current) || ids.includes(current?.id);
  const ref = SECTIONS.filter((s) => !s.kind && s.type !== 'files'), docs = SECTIONS.filter((s) => s.type === 'files');
  const group = (title, ids, inner) => `<div class="ng${inGroup(ids) ? ' on' : ''}"><h2 class="ngt" tabindex="0" title="${title.replace(/<[^>]+>/g, '')}">${title}</h2><div class="ngm">${inner}</div></div>`;
  // ni = icon (alone in the collapsed rail), nl = label
  const it = (ico, label) => `<span class="ni" aria-hidden="true">${ico}</span><span class="nl">${label}</span>`;
  $('#nav').innerHTML = `<div class="nbar"><button id="home" title="Accueil" class="${current === 'home' ? 'on' : ''}">${it('🏠', 'Accueil')}</button>
    <button id="todoNav" title="À faire" class="${current === 'taches' ? 'on' : ''}">${it('✅', 'À faire')}<span id="todoCount" class="ncount" hidden></span></button>
    <h2 class="nsec">Tarif</h2><div class="navtarif">${SECTIONS.filter((s) => s.kind).map((s) => `<button data-id="${s.id}" title="${esc(s.nom)}" class="nk nk-${s.kind} ${current?.id === s.id ? 'on' : ''}">${it(s.icon, esc(s.nom))}</button>`).join('')}<button id="ptNav" title="Mes pré-taxes" class="nk nk-pretaxe ${current === 'pretaxe' ? 'on' : ''}">${it('🧮', 'Mes pré-taxes')}</button><button id="favNav" title="Mes favoris" class="nk nk-fav ${current === 'favoris' ? 'on' : ''}">${it('⭐', 'Mes favoris')}</button></div>
    <h2 class="nsec">Suivi</h2><button id="tkNav" title="Tickets" class="${current === 'tickets' ? 'on' : ''}">${it('🎫', 'Tickets')}<span id="tkCount" class="ncount" hidden></span></button>
    ${group(it('📚', 'Textes de référence'), ref.map((s) => s.id), ref.map(secBtn).join(''))}
    ${group(it('📁', 'Documents'), docs.map((s) => s.id), docs.map(secBtn).join(''))}
    ${group(it('🧰', 'Outils'), ['glossaire', 'controle', 'paie'], `<button id="glos" class="${current === 'glossaire' ? 'on' : ''}">Glossaire des articles</button>
      <button id="ctlNav" class="${current === 'controle' ? 'on' : ''}">Contrôler une taxe</button>
      <button id="paie" class="${current === 'paie' ? 'on' : ''}">Simulateur de fiche de paie</button>`)}
    ${group(it('⚙️', 'Backoffice'), ['backoffice', 'parametres', 'data'], `<button id="boNav" class="${current === 'backoffice' ? 'on' : ''}">Accueil du backoffice</button>
      <button id="paramNav" class="${current === 'parametres' ? 'on' : ''}">Paramètres de l’étude</button>
      <button id="data" class="${current === 'data' ? 'on' : ''}">Google Drive et import</button>`)}</div>
     <p class="version">${esc(versionText())}</p>`;
  // in the retracted rail, a group opens beside it on hover (mouse) or on tap / Enter (touch, keyboard); one open at a time
  $('#nav').querySelectorAll('.ngt').forEach((t) => {
    const tog = () => { const g = t.parentElement, o = !g.classList.contains('open'); $('#nav').querySelectorAll('.ng.open').forEach((x) => x.classList.remove('open')); g.classList.toggle('open', o); };
    t.onclick = tog; t.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } };
  });
  $('#ptNav').onclick = () => { if (leave()) { viewPretaxe(); $('#nav').classList.remove('open'); } };
  $('#favNav').onclick = () => { if (leave()) { viewFavoris(); $('#nav').classList.remove('open'); } };
  $('#nav').querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { if (leave()) { if (b.dataset.id === 'actes') viewMulti.drop = ''; show(SECTIONS.find((s) => s.id === b.dataset.id)); $('#nav').classList.remove('open'); } }));
  $('#home').onclick = () => { if (leave()) { viewHome(); $('#nav').classList.remove('open'); } };
  $('#todoNav').onclick = () => { if (leave()) { viewTaches(); $('#nav').classList.remove('open'); } };
  $('#tkNav').onclick = () => { if (leave()) { viewTickets(); $('#nav').classList.remove('open'); } };
  Tickets.count().then((n) => { const el = $('#tkCount'); if (el) { el.hidden = !n; el.textContent = n; } }).catch(() => {});
  todoCount();
  $('#ctlNav').onclick = () => { if (leave()) { viewControle(); $('#nav').classList.remove('open'); } };
  $('#glos').onclick = () => { if (leave()) { viewGlossaire(); $('#nav').classList.remove('open'); } };
  $('#data').onclick = () => { if (leave()) { viewData(); $('#nav').classList.remove('open'); } };
  $('#paie').onclick = () => { if (leave()) { viewPaie(); $('#nav').classList.remove('open'); } };
  $('#boNav').onclick = () => { if (leave()) { viewBackoffice(); $('#nav').classList.remove('open'); } };
  $('#paramNav').onclick = () => { if (leave()) { viewParametres(); $('#nav').classList.remove('open'); } };
}
// light / dark theme: the button switches and remembers; without a choice, the device's setting is followed
const Theme = {
  get: () => document.documentElement.dataset.theme || 'light',
  set(t, save = true) {
    document.documentElement.dataset.theme = t;
    if (save) try { localStorage.setItem('jcp.theme', t); } catch { /* private mode */ }
    const b = $('#themeBtn'); if (b) { b.textContent = t === 'dark' ? '☀️' : '🌙'; b.title = t === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'; }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#18212b' : '#ffffff');
  },
};
Theme.set(Theme.get(), false);
$('#boBtn').onclick = () => { if (leave()) viewBackoffice(); };
setTimeout(() => Params.apply(), 0); // study chip + settings, once the stores can be read
$('#themeBtn').onclick = () => Theme.set(Theme.get() === 'dark' ? 'light' : 'dark');
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => { let saved = null; try { saved = localStorage.getItem('jcp.theme'); } catch {} if (!saved) Theme.set(e.matches ? 'dark' : 'light', false); });
// ☰: on a phone it opens the drawer; on a computer it retracts the side menu to a rail of icons (remembered)
const NavMini = {
  phone: () => matchMedia('(max-width: 800px)').matches,
  set(on) { document.body.classList.toggle('navmini', on); try { localStorage.setItem('jcp.navMini', on ? '1' : ''); } catch {}
    const b = $('#menuBtn'); b.title = NavMini.phone() ? 'Menu' : on ? 'Déplier le menu' : 'Replier le menu'; b.setAttribute('aria-expanded', String(!on)); },
};
try { NavMini.set(localStorage.getItem('jcp.navMini') === '1'); } catch { NavMini.set(false); }
$('#menuBtn').onclick = () => {
  if (!NavMini.phone()) { NavMini.set(!document.body.classList.contains('navmini')); return; }
  const o = $('#nav').classList.toggle('open'); if (o) AppHistory.overlay();
};
addEventListener('click', (e) => { if (!e.target.closest('.ng')) document.querySelectorAll('#nav .ng.open').forEach((x) => x.classList.remove('open')); });
function leave() {
  if (formDirty && !confirm('Tes notes ne sont pas enregistrées. Quitter quand même ?')) return false;
  formDirty = false; return true;
}
addEventListener('beforeunload', (e) => { if (formDirty) { e.preventDefault(); e.returnValue = ''; } });

async function show(sec) {
  current = sec; renderNav();
  const dir = await secDir(sec);
  if (sec.type === 'multi') return viewMulti(sec, dir);
  if (sec.type === 'flat') return viewFolder(dir, { title: sec.nom, sec, flat: true });
  return viewFiles(sec, dir);
}

/* ---------- Actes: families of acts (ticket NOUVELLE ORGANISATION) ----------
 * Each sheet goes in the families whose ranges contain its tableau 5 number (read from the PDF title, or from
 * its article on Légifrance). calc: the pre-taxes that exist for the sub-family (Pré-taxe engine). */
const R = (...l) => l.map((x) => (Array.isArray(x) ? x : [x, x]));
const FX = (id) => ({ acte: 'actes-fixes', preset: { acte: id } });
const FAMILLES = [
  { id: 'immo', nom: 'Immobilier', icon: '🏠', subs: [
    { nom: 'Ventes', nums: R([44, 46], [51, 69], [96, 99], 104, [113, 118], 155, [161, 163], 167), calc: [{ acte: 'vente-ancien' }, FX('promesse')] },
    { nom: 'Prêts et garanties', nums: R([109, 112], [119, 130], [135, 148], 158, [164, 166]), calc: [{ acte: 'pret' }] },
    { nom: 'Mainlevées', nums: R([131, 134]) },
    { nom: 'Baux', nums: R([70, 86]), calc: [FX('location-gerance')] },
    { nom: 'Copropriété, construction, servitudes', nums: R([87, 95], [105, 108], [153, 154]) },
  ] },
  { id: 'famille', nom: 'Droit de la famille', icon: '👪', subs: [
    { nom: 'Successions', nums: R([1, 15], [24, 29], 47, 156, 171), calc: [FX('testament'), FX('depot-testament'), FX('notoriete'), FX('renonciation'), FX('option-conjoint'), FX('inventaire'), FX('carence')] },
    { nom: 'Donations', nums: R([16, 23]), calc: [FX('dee'), FX('quasi-usufruit')] },
    { nom: 'Couple et filiation', nums: R([40, 43], 103), calc: [FX('pacs'), FX('contrat-mariage'), FX('loi-applicable'), FX('adoption'), FX('pma'), FX('pma-reco')] },
    { nom: 'Protection, tutelle, rentes', nums: R([30, 39]), calc: [FX('mandat'), FX('serment'), FX('recepisse')] },
    { nom: 'Partages, indivision', nums: R([48, 50], 89, 101, 102) },
  ] },
  { id: 'divorce', nom: 'Divorce', icon: '⚖️', subs: [
    { nom: 'Liquidation et partage', nums: R(42, [48, 50], [101, 103]), calc: [FX('divorce')] },
  ] },
  { id: 'societe', nom: 'Société', icon: '🏢', subs: [
    { nom: 'Sociétés et entreprise', nums: R(100, [139, 141], [150, 152], [159, 160]) },
  ] },
];
// acts of every field (complementary acts, discharge, deposit, minutes, extension, certificates…): shown in « Autres actes »
const NUMS_COURANTS = R(149, [168, 170], [172, 180]);
// tableau 5 numbers of a sheet: its number, else those of its article on Légifrance
const ficheNums = (f) => { const n = parseInt(f.numero, 10); return n ? [n] : (f.article ? Lex.numerosOf(f.article) : []); };
const inNums = (nums, list) => nums.some((n) => list.some(([a, b]) => n >= a && n <= b));
const famOfNums = (nums) => FAMILLES.flatMap((F) => F.subs.filter((S) => inNums(nums, S.nums)).map((S) => [F, S]));
// sheets without a tableau 5 number: by the words of their name (Justine's tariff PDFs carry the act's name)
const FAM_MOTS = [
  [/divorce/, [['divorce', 'Liquidation et partage']]],
  [/partage|liquidation|licitation|indivis/, [['famille', 'Partages, indivision'], ['divorce', 'Liquidation et partage']]],
  [/donation/, [['famille', 'Donations']]],
  [/succession|notoriete|testament|legs|renonciation|inventaire|deces|attestation/, [['famille', 'Successions']]],
  [/mariage|pacs|regime matrimonial|procreation|pma|adoption|filiation/, [['famille', 'Couple et filiation']]],
  [/tutelle|protection future|mandat posthume|rente|pension/, [['famille', 'Protection, tutelle, rentes']]],
  [/mainlevee/, [['immo', 'Mainlevées']]],
  [/pret|hypothe|caution|nantissement|credit|antichrese|gage/, [['immo', 'Prêts et garanties']]],
  [/bail|location|loyer/, [['immo', 'Baux']]],
  [/copropriete|servitude|construction|lotissement|mitoyennete|division/, [['immo', 'Copropriété, construction, servitudes']]],
  [/vente|cession de gre|vefa|terrain|echange|dation|remere|abandon/, [['immo', 'Ventes']]],
  [/societe|\bsci\b|apport|cession de parts|fusion|statuts/, [['societe', 'Sociétés et entreprise']]],
];
const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const famPair = (fid, snom) => { const F = FAMILLES.find((x) => x.id === fid), S = F && F.subs.find((x) => x.nom === snom); return F && S ? [F, S] : null; };
// where a sheet goes: the category chosen in its sheet, else its tableau 5 number, else the words of its name
function famOfFiche(name, f) {
  if (f.categorie) { const [fid, snom] = String(f.categorie).split('|'); const p = famPair(fid, snom); if (p) return [p]; }
  const nums = ficheNums(f); if (nums.length) { const l = famOfNums(nums); if (l.length) return l; }
  const t = fold(name + ' ' + (f.titre || ''));
  for (const [re, l] of FAM_MOTS) if (re.test(t)) return l.map(([a, b]) => famPair(a, b)).filter(Boolean);
  return [];
}
// the pre-taxes a sheet can start (by its tableau 5 number)
const CALC_PAR_NUM = { 54: { acte: 'vente-ancien' }, 128: { acte: 'pret' }, 137: { acte: 'pret' }, 3: FX('testament'), 5: FX('depot-testament'),
  13: FX('notoriete'), 14: FX('notoriete'), 15: FX('notoriete'), 22: FX('dee'), 23: FX('dee'), 24: FX('option-conjoint'), 26: FX('renonciation'), 27: FX('renonciation'),
  40: FX('pacs'), 41: FX('contrat-mariage'), 43: FX('pma'), 156: FX('inventaire') };
// the tableau 5 number of each pre-tax of the categories, to open its tariff sheet (Justine: a click leads to the tariff)
const NUM_PAR_CALC = { 'vente-ancien': 54, pret: 137, testament: 3, 'depot-testament': 5, notoriete: 13, dee: 22, 'option-conjoint': 24, renonciation: 26,
  pacs: 40, 'contrat-mariage': 41, pma: 43, 'pma-reco': 43, inventaire: 156, serment: 156, carence: 174, recepisse: 168 };
const numOfCalc = (c) => NUM_PAR_CALC[c.preset ? c.preset.acte : c.acte] || null;
const calcLabel = (c) => (c.preset ? (PT.forfaits().find((x) => x[0] === c.preset.acte) || [, c.preset.acte])[1] : PT.ACTES[c.acte]?.titre || c.acte);
const calcBtn = (c) => (PT.ACTES[c.acte] && (!c.preset || PT.forfaits().some((x) => x[0] === c.preset.acte))
  ? `<button class="ptact ok" data-calc="${esc(JSON.stringify(c))}">🧮 ${esc(calcLabel(c))}</button>` : '');

/* « À savoir » of each act (data/a-savoir.json, by tariff article): checked link and tariff, base to use… written with Justine */
const ASavoir = (() => { let d = null; return { async get(art) { if (!d) { try { d = await (await fetch('data/a-savoir.json', { cache: 'no-cache' })).json(); } catch { d = {}; } } const n = Lex.numOf(art); return n ? d[n] || null : null; } }; })();

/* ---------- acts known under another name ("renvois") ----------
 * An act that is taxed with the tariff of a sheet named differently (e.g. "API suite dissolution de SCI").
 * data/renvois.json: the links Claude read in Justine's Notafrais captures (shared by every study);
 * Shared store "renvois": the tariff chosen or changed in the app, and the acts added by hand (per study). */
const Renvois = (() => {
  let seed = null;
  const key = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  async function load() {
    if (!seed) { try { seed = await (await fetch('data/renvois.json', { cache: 'no-cache' })).json(); } catch { seed = []; } }
    const out = new Map(seed.map((r) => [key(r.nom), { ...r, k: key(r.nom), seed: true }]));
    for (const e of await Shared.all('renvois', 'r:')) { const k = e.key.slice(2); out.set(k, { ...(out.get(k) || {}), ...e.v, k }); }
    return [...out.values()].filter((r) => !r.retire).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }
  // the sheet whose principal or cited article is the one Notafrais gives for this act
  const artMatch = (r, fiche) => { const n = Lex.numOf(r.article); return !!n && [fiche.article, ...(fiche.articlesAutres || [])].some((a) => Lex.numOf(a) === n); };
  const target = (r, items) => (r.cible && items.find((i) => i.name === r.cible)) || (!r.cible && items.find((i) => artMatch(r, i.fiche))) || null;
  const save = (r, v) => Shared.set('renvois', 'r:' + (r.k || key(r.nom)), { nom: r.nom, article: r.article || '', ...(r.cat ? { cat: r.cat } : {}), ...v });
  return { load, target, artMatch, save, key };
})();

// choose (or change) the tariff sheet an act is taxed with
async function viewRenvoiPick(r, items, sec, dir) {
  rerender = null;
  $('#main').innerHTML = `<div class="ftop"><button class="sec" id="back">← Retour</button><div class="fttl"><h2>${sec.icon} ${esc(r.nom)}</h2></div></div>
    <div class="card"><p>Choisis le tarif avec lequel cet acte est taxé. Ensuite, un clic sur « ${esc(r.nom)} » dans la liste des actes ouvrira directement ce tarif.</p>
      ${r.article ? `<p class="muted sm">Mode de calcul lu dans Notafrais : <b>${esc(r.article)}</b>${r.cible ? '' : ' (aucune fiche de la liste ne cite cet article)'}.</p>` : ''}
      ${r.cible ? `<p class="muted sm">Tarif actuel : <b>${esc(r.cible)}</b>.</p>` : ''}
      <input type="search" id="rq" class="grow" placeholder="Rechercher un tarif…" style="width:100%"></div>
    <div class="list" id="rl"></div>
    <p>${r.seed && !r.cible ? '' : '<button class="ghost small" id="rdel">Retirer cet acte de la liste</button>'}</p>`;
  $('#back').onclick = () => viewMulti(sec, dir);
  const draw = () => {
    const q = $('#rq').value.trim().toLowerCase();
    const f = items.filter((i) => !q || i.name.toLowerCase().includes(q) || String(i.fiche.article || '').toLowerCase().includes(q) || String(i.fiche.numero || '') === q);
    $('#rl').innerHTML = f.map((i) => `<button class="item" data-k="${items.indexOf(i)}"><span class="n">${esc(i.fiche.numero ? 'n° ' + i.fiche.numero : '')}</span><span class="t">${esc(i.name)}</span><span class="art">${esc(i.fiche.article || '')}</span></button>`).join('') || '<p class="muted">Aucun tarif trouvé.</p>';
    $('#rl').querySelectorAll('.item').forEach((b) => (b.onclick = async () => {
      const i = items[+b.dataset.k]; await Renvois.save(r, { cible: i.name }); toast(`« ${r.nom} » renvoie maintenant à « ${i.name} » ✓`);
      viewFolder(i.handle, { title: i.name, sec, back: () => viewMulti(sec, dir) });
    }));
  };
  $('#rq').oninput = draw; draw();
  const del = $('#rdel'); if (del) del.onclick = async () => {
    if (!confirm(`Retirer « ${r.nom} » de la liste des actes ?`)) return;
    await Renvois.save(r, r.seed ? { cible: '' } : { retire: true }); viewMulti(sec, dir);
  };
}

/* ---------- sections with sub-folders (Actes, Formalités, Circulaires) ---------- */
async function loadList(dir) {
  const items = [];
  for (const h of await entries(dir)) {
    if (h.kind !== 'directory') continue;
    items.push({ handle: h, name: h.name, fiche: (await readJSON(h, FICHE_FILE)) || {} });
  }
  return items;
}
async function viewMulti(sec, dir) {
  const q0 = $('#q')?.value || '';
  rerender = () => viewMulti(sec, dir);
  if (!$('#lst')) $('#main').innerHTML = `<p class="muted">Chargement…</p>`;
  const items = (await loadList(dir)).filter((i) => sec.id !== 'actes' || !/table alphab/i.test(fold(i.name))); // the index of the tariff is not an act
  const renvois = sec.id === 'actes' ? await Renvois.load() : [];
  const intro = sec.cat ? 'Importe les PDF : le nom de chaque dossier est lu automatiquement dans le titre du PDF.' : 'Importe les PDF : un dossier est créé pour chacun, nommé d’après le fichier.';
  $('#main').innerHTML = `<h2 class="${sec.kind ? 'khead kh-' + sec.kind : ''}">${sec.icon ? sec.icon + ' ' : ''}${esc(sec.nom)} <span class="muted">(${items.length})</span></h2>
    <div class="card"><div class="row">
      <input type="search" id="q" class="grow" placeholder="Rechercher un acte, un mot des notes, un tarif…">
      <label class="btn">Importer des PDF<input type="file" id="imp" accept="application/pdf" multiple hidden></label>
      <button class="sec" id="newf">Nouveau dossier</button>${sec.id === 'actes' ? '<button class="sec" id="newr" title="Un acte taxé avec le tarif d’une autre fiche">Acte sous un autre nom</button>' : ''}</div>
      <p class="muted" style="margin:8px 0 0">${intro}</p></div>
    ${sec.id === 'formalites' && calcBtn(FX('frais-prealables')) ? `<div class="ptacts famcalc" id="fcalc"><span class="muted sm">Pré-taxe :</span>${calcBtn(FX('frais-prealables'))}</div>` : ''}
    ${sec.id === 'actes' ? '<div class="fambar" id="fam"></div><div id="famdrop"></div>' : ''}
    <div class="stf" id="stf"></div>
    <div class="list" id="lst"></div>`;
  $('#q').value = q0;
  const actes = sec.id === 'actes';
  if (actes && (!viewMulti.fam || viewMulti.fam === 'mes')) viewMulti.fam = 'tous'; // all the acts by default
  const favPt = new Set(actes ? (await Shared.all('accueil', 'favpt:')).map((e) => e.key.slice(6)) : []); // favourite pre-taxes (☆ next to « Vente dans l’ancien »…)
  const pins = new Set(actes ? [...(await Shared.all('accueil', 'pin:')), ...(await Shared.all('accueil', 'pinrv:'))].map((e) => e.key) : []); // favourite acts of the categories
  const drawFam = () => {
    if (!actes || !$('#fam')) return;
    const cnt = (fid) => items.filter((i) => famOfFiche(i.name, i.fiche).some(([F]) => F.id === fid)).length, nAutres = items.filter((i) => !famOfFiche(i.name, i.fiche).length).length;
    $('#fam').innerHTML = [['tous', `Tous les actes (${items.length})`], ...FAMILLES.map((F) => [F.id, `${F.icon} ${F.nom} (${cnt(F.id)})`]), ['autres', `Autres actes (${nAutres})`]]
      .map(([k, l]) => `<button class="famb ${viewMulti.fam === k ? 'on' : ''}" data-fam="${k}">${esc(l)}</button>`).join('');
    $('#fam').querySelectorAll('[data-fam]').forEach((b) => (b.onclick = () => { viewMulti.fam = b.dataset.fam; $('#q').value = ''; drawFam(); draw(); }));
  };
  const st = viewMulti.st || '';
  const drawStf = () => {
    const n = (k) => items.filter((i) => statutOf(i.fiche) === k).length;
    $('#stf').innerHTML = [['', `Toutes (${items.length})`], ...STATUTS.map(([k, l]) => [k, `${l} (${n(k)})`])]
      .map(([k, l]) => `<button class="chip ${(viewMulti.st || '') === k ? 'princ' : ''}" data-st="${k}">${l}</button>`).join('');
    $('#stf').querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { viewMulti.st = b.dataset.st; drawStf(); draw(); }));
  };
  const itemRow = (i) => `<button class="item" data-k="${items.indexOf(i)}"><span class="n">${esc(i.fiche.numero ? 'n° ' + i.fiche.numero : '')}</span><span class="t">${esc(i.name)}</span><span class="art">${esc(i.fiche.article || '')}</span>${statutBadge(i.fiche)}</button>`;
  const rvRow = (r) => { const t = Renvois.target(r, items);
    return `<button class="item renvoi" data-r="${esc(r.k)}"><span class="n">↪</span><span class="t">${esc(r.nom)}</span><span class="art">${t ? '→ ' + esc(t.name) : '<span class="rvnone">tarif à choisir</span>'}</span><span class="rved" data-re="${esc(r.k)}" title="Changer le tarif">✎</span></button>`; };
  const wire = (root = $('#lst')) => {
    root.querySelectorAll('.item[data-k], .item[data-r]').forEach((b) => (b.onclick = () => {
      if (b.dataset.r != null) { const r = renvois.find((x) => x.k === b.dataset.r), t = Renvois.target(r, items);
        return t ? viewFolder(t.handle, { title: t.name, sec, back: () => viewMulti(sec, dir) }) : viewRenvoiPick(r, items, sec, dir); }
      const i = items[+b.dataset.k]; viewFolder(i.handle, { title: i.name, sec, back: () => viewMulti(sec, dir) }); }));
    root.querySelectorAll('[data-favpt]').forEach((e) => (e.onclick = async (ev) => {
      ev.stopPropagation(); const k = e.dataset.favpt, on = !favPt.has(k), c = JSON.parse(k);
      await Shared.set('accueil', 'favpt:' + k, on ? c : null); on ? favPt.add(k) : favPt.delete(k);
      toast(on ? `« ${calcLabel(c)} » ajoutée à Mes favoris ✓` : `« ${calcLabel(c)} » retirée de Mes favoris`); draw(); }));
    root.querySelectorAll('[data-acc]').forEach((b) => (b.onclick = () => { const o = viewMulti.open; o.has(b.dataset.acc) ? o.delete(b.dataset.acc) : o.add(b.dataset.acc); draw(); }));
    root.querySelectorAll('[data-re]').forEach((e) => (e.onclick = (ev) => { ev.stopPropagation(); viewRenvoiPick(renvois.find((x) => x.k === e.dataset.re), items, sec, dir); }));
    // an act of a category: its tariff sheet (in the general list of acts), else its pre-tax
    root.querySelectorAll('[data-acte]').forEach((b) => (b.onclick = () => { const c = JSON.parse(b.dataset.acte), n = numOfCalc(c);
      const i = n && items.find((x) => ficheNums(x.fiche).includes(n));
      if (i) return viewFolder(i.handle, { title: i.name, sec, back: () => viewMulti(sec, dir) });
      toast(n ? 'La fiche de tarif de cet acte n’est pas encore importée : la pré-taxe s’ouvre.' : 'Pas de fiche de tarif pour cet acte : la pré-taxe s’ouvre.');
      viewPretaxeActe.from = 'actes'; viewPretaxeActe(c.acte, undefined, c.preset); }));
    root.querySelectorAll('[data-calc]').forEach((b) => (b.onclick = () => { const c = JSON.parse(b.dataset.calc); viewPretaxeActe.from = 'actes'; viewPretaxeActe(c.acte, undefined, c.preset); }));
  };
  // a family: its sub-families, each with its pre-taxes and its tariff sheets (and the acts known under another name)
  const drawFamily = () => {
    const fams = new Map(items.map((i) => [i, famOfFiche(i.name, i.fiche)]));
    const inSub = (i, S) => (fams.get(i) || []).some(([, s2]) => s2 === S);
    const rvIn = (r, S) => { const t = Renvois.target(r, items); return t ? inSub(t, S) : false; };
    const alpha = (x, y) => (x.name || x.nom).localeCompare(y.name || y.nom, 'fr', { sensitivity: 'base' });
    if (viewMulti.fam === 'autres') {
      // acts of every field and the sheets not placed in a category, in one alphabetical list
      const l = items.filter((i) => !fams.get(i).length), lr = renvois.filter((r) => { const t = Renvois.target(r, items); return !t || !fams.get(t).length; });
      $('#lst').innerHTML = [...l, ...lr].sort(alpha).map((x) => (x.handle ? itemRow(x) : rvRow(x))).join('') || '<p class="muted">Aucun acte.</p>';
      return wire();
    }
    // a family: its pre-taxes, then all its acts in one alphabetical list (no sub-categories)
    const F = FAMILLES.find((x) => x.id === viewMulti.fam) || FAMILLES[0];
    const inF = (i) => (fams.get(i) || []).some(([F2]) => F2 === F);
    const l = items.filter(inF), lr = renvois.filter((r) => { const t = Renvois.target(r, items); return t && inF(t); });
    const seen = new Set(), calc = F.subs.flatMap((S) => S.calc || []).filter((c) => { const k = JSON.stringify(c); return !seen.has(k) && seen.add(k); }).map(calcBtn).join('');
    $('#lst').innerHTML = (calc ? `<div class="ptacts famcalc"><span class="muted sm">Pré-taxe :</span>${calc}</div>` : '')
      + ([...l, ...lr].sort(alpha).map((x) => (x.handle ? itemRow(x) : rvRow(x))).join('') || '<p class="muted">Aucune fiche de tarif dans cette catégorie pour l’instant.</p>');
    wire();
  };
  // categories on one line at the top; a click opens its acts in a drop-down list (with their ☆); below, all the acts
  // the categories: the general acts (tariff sheets) placed in each one, and the acts added under their own name
  // (« Apport d’un bien propre à la communauté » → tariff of the change of matrimonial regime); a click opens the tariff
  const famSecs = () => {
    const fams = new Map(items.map((i) => [i, famOfFiche(i.name, i.fiche)])), rvT = (r) => Renvois.target(r, items);
    const rvFam = (r) => (r.cat ? [r.cat] : rvT(r) ? fams.get(rvT(r)).map(([F]) => F.id) : []);
    return [...FAMILLES.map((F) => ({ id: F.id, label: `${F.icon} ${F.nom}`, list: [...items.filter((i) => fams.get(i).some(([F2]) => F2 === F)), ...renvois.filter((r) => rvFam(r).includes(F.id))] })),
      { id: 'autres', label: 'Autres actes', list: [...items.filter((i) => !fams.get(i).length), ...renvois.filter((r) => !rvFam(r).length || rvFam(r).includes('autres'))] }];
  };
  const alpha = (x, y) => (x.name || x.nom).localeCompare(y.name || y.nom, 'fr', { sensitivity: 'base' });
  const rows = (l) => l.sort(alpha).map((x) => (x.handle ? itemRow(x) : rvRow(x))).join('');
  // a row of a category, with its star (Mes favoris)
  const starOf = (x) => { const k = x.handle ? 'pin:' + x.handle.id : 'pinrv:' + x.k, on = pins.has(k);
    return `<span role="button" class="pstar ${on ? 'on' : ''}" data-pin="${esc(k)}" title="${on ? 'Retirer de Mes favoris' : 'Ajouter à Mes favoris'}">${on ? '★' : '☆'}</span>`; };
  const famRows = (l) => l.sort(alpha).map((x) => (x.handle ? itemRow(x) : rvRow(x)).replace(/^(<button class="item[^"]*"[^>]*>)/, (m) => m + starOf(x))).join('');
  const drawAcc = () => {
    const secs = famSecs(), open = secs.find((S) => S.id === viewMulti.drop);
    $('#fam').innerHTML = secs.map((S) => `<button class="famb ${open === S ? 'on' : ''}" data-drop="${S.id}">${esc(S.label)} <span class="muted">(${S.list.length})</span> <span class="chev">${open === S ? '▴' : '▾'}</span></button>`).join('');
    $('#famdrop').innerHTML = open ? `<div class="famdrop"><div class="famdh"><b>${esc(open.label)}</b><button class="ghost small" data-drop="${open.id}" title="Fermer">✕</button></div>
      <div class="list">${famRows([...open.list]) || '<p class="muted sm">Aucun acte dans cette catégorie pour l’instant.</p>'}</div>
      <p style="margin:8px 0 0"><button type="button" class="sec small" id="famadd">+ Ajouter un acte dans « ${esc(open.label.replace(/^\S+ /, ''))} »</button> <span class="muted sm">nom de l’acte, puis le tarif à appliquer</span></p></div>` : '';
    $('#lst').innerHTML = `<h3 class="grp">📜 Tous les actes <span class="muted">(${items.length})</span></h3>` + rows([...items]);
    wire($('#famdrop')); wire();
    $('#main').querySelectorAll('[data-drop]').forEach((b) => (b.onclick = () => { viewMulti.drop = viewMulti.drop === b.dataset.drop ? '' : b.dataset.drop; drawAcc(); }));
    if ($('#famadd')) $('#famadd').onclick = () => { const n = (prompt('Nom de l’acte (ex. « Apport d’un bien propre à la communauté ») :') || '').trim(); if (!n) return;
      viewRenvoiPick({ nom: n, k: Renvois.key(n), cat: open.id }, items, sec, dir); };
    $('#famdrop').querySelectorAll('[data-pin]').forEach((e) => (e.onclick = async (ev) => {
      ev.stopPropagation(); const k = e.dataset.pin, on = !pins.has(k), x = k.startsWith('pin:') ? { id: k.slice(4), sec: sec.id } : { rv: k.slice(6) };
      await Shared.set('accueil', k, on ? x : null); on ? pins.add(k) : pins.delete(k); toast(on ? 'Ajouté à Mes favoris ✓' : 'Retiré de Mes favoris'); drawAcc(); }));
  };
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    if (actes) { $('#stf').hidden = !q; $('#fam').hidden = !!q; $('#famdrop').hidden = !!q; }
    if (actes && !q) return drawAcc();
    const f = items.filter((i) => (!viewMulti.st || statutOf(i.fiche) === viewMulti.st) && (!q || i.name.toLowerCase().includes(q) || JSON.stringify(i.fiche).toLowerCase().includes(q)));
    $('#lst').innerHTML = f.map((i) => `<button class="item" data-k="${items.indexOf(i)}"><span class="n">${esc(i.fiche.numero ? 'n° ' + i.fiche.numero : '')}</span><span class="t">${esc(i.name)}</span><span class="art">${esc(i.fiche.article || '')}</span>${statutBadge(i.fiche)}</button>`).join('') || '<p class="muted">Aucun résultat.</p>';
    // acts taxed with another sheet's tariff, shown with the sheets (not under a status filter)
    const rv = viewMulti.st ? [] : renvois.filter((r) => { const t = Renvois.target(r, items); return !q || r.nom.toLowerCase().includes(q) || (t && t.name.toLowerCase().includes(q)) || String(r.article || '').toLowerCase().includes(q); });
    if (rv.length && !f.length) $('#lst').innerHTML = '';
    if (rv.length) $('#lst').insertAdjacentHTML('beforeend', `<h3 class="grp">Actes taxés avec le tarif d’une autre fiche <span class="muted">(${rv.length})</span></h3>` + rv.map((r) => { const t = Renvois.target(r, items);
      return `<button class="item renvoi" data-r="${esc(r.k)}"><span class="n">↪</span><span class="t">${esc(r.nom)}</span><span class="art">${t ? '→ ' + esc(t.name) : '<span class="rvnone">tarif à choisir</span>'}</span><span class="rved" data-re="${esc(r.k)}" title="Changer le tarif">✎</span></button>`; }).join(''));
    wire();
  };
  $('#q').oninput = draw; drawFam(); drawStf(); draw();
  $('#main').querySelectorAll('#fcalc [data-calc]').forEach((b) => (b.onclick = () => { const c = JSON.parse(b.dataset.calc); viewPretaxeActe.from = 'formalites'; viewPretaxeActe(c.acte, undefined, c.preset); }));
  $('#imp').onchange = (e) => importPdfs(sec, dir, [...e.target.files]);
  if ($('#newr')) $('#newr').onclick = () => {
    const n = (prompt('Nom de l’acte (tel qu’on le cherche, ex. « API suite dissolution de SCI ») :') || '').trim(); if (!n) return;
    viewRenvoiPick(renvois.find((r) => r.k === Renvois.key(n)) || { nom: n, k: Renvois.key(n) }, items, sec, dir);
  };
  $('#newf').onclick = async () => {
    const n = prompt('Nom du nouveau dossier :'); if (!n) return;
    await sub(dir, safeName(n)); viewMulti(sec, dir);
  };
}

/* ---------- PDF import, folder name read from the PDF title ---------- */
async function pdfText(file) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  let a = '', b = '';
  for (let i = 1; i <= Math.min(2, pdf.numPages); i++) {
    const c = (await (await pdf.getPage(i)).getTextContent()).items;
    a += ' ' + c.map((x) => x.str + (x.hasEOL ? ' ' : '')).join('');
    b += ' ' + c.map((x) => x.str).join(' ');
  }
  const n = (t) => t.normalize('NFC').replace(/\s+/g, ' ').trim();
  return [n(a), n(b)];
}
// "ABANDON DE BIENS OU DROITS PAR ACTE SÉPARÉ" -> "Abandon de biens ou droits par acte séparé"
const sentenceCase = (t) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
// the references on the right of the act's name in the PDF title:
// "ABANDON DE BIENS OU DROITS PAR ACTE SÉPARÉ. – Tableau 5, n° 98. – C. com., art. A. 444-118"
function titleRefs(text) {
  const m = String(text || '').match(/([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9'’ ,()/-]{2,}?)\s*\.\s*[–—-]\s*Tableau\s*(\d+)\s*,\s*n\s*[°o]\s*(\d+)\s*\.?\s*[–—-]\s*C\.\s*com\.\s*,\s*art\.\s*([AR])\s*\.?\s*(\d{3})\s*-\s*(\d+(?:-\d+)?)/);
  return m ? { titre: sentenceCase(m[1].trim()), tableau: m[2], numero: m[3], article: `C. com., art. ${m[4]}. ${m[5]}-${m[6]}` } : null;
}
function extract(texts, cat) {
  for (const t of texts) { const r = titleRefs(t); if (r) return r; }
  const re = new RegExp('Tableau\\s*5\\s*,\\s*' + cat + '\\s*\\.\\s*[–—-]\\s*(.+?)\\s*\\.?\\s*[–—-]\\s*Tableau\\s*5\\s*,\\s*n\\s*[°o]\\s*(\\d+)', 'i');
  for (const t of texts) { const m = t.match(re); if (m) return { titre: m[1].trim(), numero: m[2] }; }
  return null;
}
async function importPdfs(sec, dir, files) {
  if (!files.length) return;
  const rows = [];
  for (let i = 0; i < files.length; i++) {
    toast(`Lecture des PDF… ${i + 1}/${files.length}`, 0);
    const f0 = files[i]; let f = null, r = null;
    try { f = await memCopy(f0); } catch (e) { console.warn(e); }
    let article = '', perception = '';
    if (f) { try { const tx = await pdfText(f); if (sec.cat) r = extract(tx, sec.cat); article = r?.article || Taxe.articles(tx.join(' ')).principal; if (sec.tarif === false) perception = Taxe.basePerception(tx.join(' ')); } catch (e) { console.warn(e); } }
    rows.push({ file: f || f0, nom: safeName(r ? r.titre : f0.name.replace(/\.pdf$/i, '')), titre: r?.titre || '', numero: r?.numero || '', tableau: r?.tableau && r.tableau !== '5' ? `Tableau ${r.tableau}, n° ${r.numero}` : '', article, perception, ok: !!r || !sec.cat, err: !f, use: !!f });
  }
  $('#toast').hidden = true;
  const dlg = $('#dlg');
  const bad = rows.filter((r) => !r.ok && !r.err).length;
  const unread = rows.filter((r) => r.err).length;
  dlg.innerHTML = `<h3>Vérifier les dossiers à créer (${rows.length})</h3>
    <p class="muted">${bad ? `⚠ ${bad} titre(s) non reconnu(s) (en orange) : le nom du fichier est proposé, corrige-le si besoin. ` : '✓ Tous les titres ont été reconnus. '}${unread ? `<b>⛔ ${unread} fichier(s) illisible(s)</b> (non cochés) : copie-les sur le bureau puis réimporte-les. ` : ''}Tu peux modifier chaque nom ou décocher un fichier.</p>
    <div class="scroll">${rows.map((r, i) => `<div class="prop ${r.ok ? '' : 'bad'}"><span class="f"><input type="checkbox" data-c="${i}" ${r.use ? 'checked' : 'disabled'}> ${esc(r.file.name)}</span><input type="text" data-n="${i}" value="${esc(r.nom)}"><span>${r.err ? '⛔' : r.ok ? '✓' : '⚠'}</span></div>`).join('')}</div>
    <div class="row"><button id="go">Créer les dossiers et ranger les PDF</button><button class="sec" id="no">Annuler</button></div>`;
  dlg.showModal();
  $('#no').onclick = () => dlg.close();
  $('#go').onclick = async () => {
    dlg.querySelectorAll('[data-n]').forEach((el) => (rows[+el.dataset.n].nom = safeName(el.value)));
    dlg.querySelectorAll('[data-c]').forEach((el) => (rows[+el.dataset.c].use = el.checked));
    const todo = rows.filter((r) => r.use); dlg.close();
    const fails = rows.filter((r) => r.err).map((r) => r.file.name); let ok = 0;
    for (let i = 0; i < todo.length; i++) {
      toast(`Rangement… ${i + 1}/${todo.length}`, 0);
      const r = todo[i];
      try {
        const d = await sub(dir, r.nom);
        await copyInto(d, r.file);
        const old = await readJSON(d, FICHE_FILE);
        const per = r.perception ? { base: r.perception, baseAuto: true, basePerception: r.perception } : {};
        if (!old) await writeFile(d, FICHE_FILE, JSON.stringify({ numero: r.numero, titre: r.titre || r.nom, ...(r.tableau ? { tableau: r.tableau, tableauAuto: true } : {}), ...(r.article ? { article: r.article, articleAuto: true } : {}), ...per }, null, 2));
        else if (r.perception && (!old.base || old.baseAuto)) await writeFile(d, FICHE_FILE, JSON.stringify({ ...old, ...per }, null, 2));
        else if (!old.article && r.article) await writeFile(d, FICHE_FILE, JSON.stringify({ ...old, article: r.article, articleAuto: true }, null, 2));
        ok++;
      } catch (e) { console.warn(e); fails.push(r.file.name); }
    }
    toast(`${ok} PDF rangé(s) ✓`); viewMulti(sec, dir); reportFailures(fails, 'PDF'); setTimeout(Search.indexPdfs, 2000);
  };
}

/* ---------- one folder (act, formality, reference document) ---------- */
async function viewFolder(dir, opts) {
  const { title, sec, back, flat } = opts;
  if (back) trackRecent(dir, sec);
  formDirty = false;
  rerender = () => viewFolder(dir, opts);
  if (!(await Nodes.get(dir.id)) || (await Nodes.get(dir.id)).deleted) { toast('Ce dossier a été supprimé sur un autre appareil.'); return back ? back() : show(sec); }
  const fiche = (await readJSON(dir, FICHE_FILE)) || {};
  const dtasks = back && sec.taches !== false ? (await Tasks.load()).filter((t) => t.dossier?.id === dir.id) : [];
  const pinned = back ? !!(await Shared.get('accueil', 'pin:' + dir.id)) : false;
  const all = await entries(dir);
  const files = all.filter((h) => h.kind === 'file' && h.name !== FICHE_FILE && h.name !== NOTES_FILE);
  let modeles = [];
  try { modeles = (await entries(await sub(dir, MODELES, false))).filter((h) => h.kind === 'file'); } catch { /* none yet */ }
  const taxe = !flat && sec.cat;
  // tariff articles changed on Légifrance since they were last checked for this sheet
  const lexAlerts = [fiche.article, ...(fiche.articlesAutres || [])].filter(Boolean).map((a) => Lex.changeOf(a)).filter((c) => c && (fiche.lexVu || {})[c.num] !== c.date);
  // formality: the emolument base comes from the table of the cited article
  const artNum = Lex.numOf(fiche.article);
  const baseArt = taxe && sec.tarif === false ? fiche.basePerception || Bareme.baseText((fiche.bareme?.situations || []).length ? fiche.bareme.situations : Lex.get(fiche.article) ? Bareme.parse(Lex.get(fiche.article).text) : []) : '';
  // the reference is the "Tableau X, n° Y" that follows the act's name in the PDF title (read at import as numero),
  // unless it was typed by hand
  const titleRef = fiche.numero && sec.cat ? `Tableau 5, n° ${fiche.numero}` : '';
  const tabRef = (fiche.tableauAuto === false && fiche.tableau) || titleRef || fiche.tableau || '';
  const fileRow = (h, i, attr, icon) => `<div class="file"><a data-${attr}="${i}">${icon} ${esc(h.name)}</a>${h.hasBlob === false ? '<span class="muted" title="Sera téléchargé à la prochaine synchro">☁</span>' : ''}<button class="ghost del" data-d${attr}="${i}" title="Supprimer">🗑</button></div>`;
  const two = taxe; // act / formality: two columns on wide screens
  const calcF = back && sec.id === 'actes' ? ficheNums(fiche).map((n) => CALC_PAR_NUM[n]).find((c) => c && calcBtn(c)) : null; // a pre-tax exists for this tariff
  const asav = back && sec.id === 'actes' ? await ASavoir.get(fiche.article) : null;
  const rvHere = back && sec.id === 'actes' ? (await Renvois.load()).filter((r) => (r.cible ? r.cible === title : Renvois.artMatch(r, fiche))) : [];
  $('#main').innerHTML = `<div class="ftop">${back ? '<button class="sec" id="back">← Retour</button>' : ''}
      <div class="fttl"><h2>${sec.badge ? `<span class="kbadge kb-${sec.kind}">${sec.icon} ${sec.badge}</span>` : ''}${esc(title)}</h2>
        ${back && sec.id === 'actes' ? (() => { const a = Lex.get(fiche.article), url = a?.id ? 'https://www.legifrance.gouv.fr/codes/article_lc/' + a.id : fiche.article ? legifranceUrl(fiche.article) : null;
          return url ? `<p class="lfref"><a href="${url}" target="_blank" rel="noopener">${esc(fiche.article.replace(/^C\. com\., art\. /, 'Code de commerce, article '))} sur Légifrance ↗</a></p>` : ''; })() : ''}
        ${back ? `<div class="fmeta"><select id="f_statut" class="stsel st-${statutOf(fiche)}" title="Statut de la fiche">${STATUTS.map(([k, l]) => `<option value="${k}" ${statutOf(fiche) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${fiche.statut ? '' : '<span class="muted sm">statut proposé automatiquement</span>'}</div>` : ''}</div>
      <div class="factions">${back && sec.id !== 'actes' ? `<button class="sec small" id="pinf" title="Ajouter à « Mes favoris » (menu de gauche et accueil)">${pinned ? '★ Favori' : '☆ Favori'}</button>` : ''}${taxe && sec.modeles !== false ? '<button class="sec small" id="ctl">🔍 Contrôler une taxe</button>' : ''}${back ? '' + (sec.id === 'actes' ? '' : '<button class="sec small" id="lnk" title="Copier le lien de cette fiche">🔗 Lien</button>') + '<button class="sec small" id="pdf">🖨 PDF</button>' + (sec.id === 'actes' ? '' : '<button class="sec small" id="ren">✎ Renommer</button><button class="sec small" id="delf">🗑 Supprimer</button>') : ''}
        <button id="save">Enregistrer</button><span class="muted sm" id="saved"></span></div></div>
    ${lexAlerts.map((c) => `<div class="lexalert" data-ln="${esc(c.num)}" data-ld="${esc(c.date)}">⚠ L’article <b>${esc(c.num)}</b> a été ${esc(c.type)} sur Légifrance (détecté le ${Lex.fr(c.date)}${c.debut ? `, en vigueur depuis le ${Lex.fr(c.debut)}` : ''}) : vérifie cette fiche.
      <button class="sec small lexok">J’ai vérifié</button></div>`).join('')}
    ${back && sec.id === 'actes' ? `<div class="catrow"><label for="f_cat">Catégorie</label><select id="f_cat"><option value="">Automatique : ${esc([...new Set(famOfFiche(title, { ...fiche, categorie: '' }).map(([F]) => F.nom))].join(' et ') || 'Autres actes')}</option>${FAMILLES.map((F) => `<option value="${esc(F.id + '|' + F.subs[0].nom)}" ${String(fiche.categorie || '').startsWith(F.id + '|') ? 'selected' : ''}>${esc(F.nom)}</option>`).join('')}</select><button type="button" class="sec small catpt" id="liesb">↪ Actes liés (${rvHere.length}) ▾</button><button type="button" class="small catpt" id="mkpt" title="${calcF ? esc(calcLabel(calcF)) : 'Pré-taxe d’après le tarif de cette fiche'}">🧮 Faire une pré-taxe</button></div>` : ''}
    ${asav ? `<div class="card asavoir"><h3>📌 À savoir${asav.verifie ? ` <span class="muted sm">vérifié le ${new Date(asav.verifie).toLocaleDateString('fr-FR')}</span>` : ''}</h3><ul>${asav.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
    ${back && sec.id === 'actes' ? `<div id="liesbox" hidden class="famdrop"><div class="famdh"><b>↪ Actes taxés avec ce tarif</b><button type="button" class="ghost small" id="liesx" title="Fermer">✕</button></div>
      <div class="list">${rvHere.map((r) => `<div class="item ptrowfav" data-lie="${esc(r.k)}"><span class="t">${esc(r.nom)}</span><span class="art">🧮 pré-taxe</span></div>`).join('') || '<p class="muted sm">Aucun acte lié pour l’instant.</p>'}</div>
      <p style="margin:8px 0 0"><button type="button" class="sec small" id="lieadd">+ Ajouter un acte lié</button></p></div>` : ''}
    <div class="fgrid ${two ? 'two' : ''}"><div class="fcol">
    ${!taxe && fiche.article ? `<p class="muted">Article : ${esc(fiche.article)}${legifranceUrl(fiche.article) ? ` <a class="lf" href="${legifranceUrl(fiche.article)}" target="_blank" rel="noopener">Légifrance ↗</a>` : ''}</p>` : ''}
    ${taxe ? `<div class="card" ${sec.id === 'actes' ? 'hidden' : ''}><h3>Références</h3>
      ${sec.id === 'actes' ? (() => { // acts: only the link to the article on Légifrance (the other references stay stored, hidden)
        const a = Lex.get(fiche.article), url = a?.id ? 'https://www.legifrance.gouv.fr/codes/article_lc/' + a.id : fiche.article ? legifranceUrl(fiche.article) : null;
        return url ? `<p class="lfref"><a href="${url}" target="_blank" rel="noopener">${esc(fiche.article.replace(/^C\. com\., art\. /, 'Code de commerce, article '))} sur Légifrance ↗</a></p>` : '<p class="muted">Aucun article trouvé pour cette fiche.</p>'; })() : ''}
      <div ${sec.id === 'actes' ? 'hidden' : ''}>
      <div class="tabrow"><label for="f_tab">Correspondance au tarif <span class="muted">(Tableau X, n° Y du titre du PDF${fiche.tableauAuto === false ? ', saisie manuelle' : ''})</span></label>
        <div class="artrow"><input type="text" id="f_tab" value="${esc(tabRef)}" placeholder="ex. Tableau 5, n° 98">
        ${Taxe.tableauUrl(tabRef) ? `<a class="lf" id="f_tabL" href="${Taxe.tableauUrl(tabRef)}" target="_blank" rel="noopener" title="Article correspondant sur Légifrance">↗</a>` : '<span class="lf"></span>'}</div>
        ${fiche.tableauxAutres?.length ? `<p class="muted sm" style="margin:4px 0 0">Autres références citées : ${fiche.tableauxAutres.map(esc).join(' · ')}</p>` : ''}
        ${(() => { // the tableau 5 number and the tariff article, checked against the text of the article on Légifrance
          if (!fiche.numero || (fiche.tableau && !/Tableau\s*5\b/i.test(fiche.tableau))) return '';
          const good = Lex.articleOfNumero(fiche.numero), cur = Lex.numOf(fiche.article);
          if (!good) return '';
          const lab = (n) => 'A. ' + n.slice(1);
          if (cur === good) return `<p class="lexok2 sm">✓ Vérifié sur Légifrance : l’article ${esc(lab(good))} vise le n° ${esc(fiche.numero)} du tableau 5.</p>`;
          return `<p class="lexwarn sm">⚠ Sur Légifrance, le n° ${esc(fiche.numero)} du tableau 5 relève de l’article <b>${esc(lab(good))}</b>${cur ? ` et non de l’${esc(lab(cur))}` : ''}. <button class="sec small" id="lexFix" data-a="${esc(good)}" type="button">Prendre l’${esc(lab(good))}</button></p>`;
        })()}</div>
      <div><label>Articles de loi <span class="muted">(● article principal, affiché dans la liste)</span></label>
        <div id="artList" class="artlist"></div>
        <p style="margin:6px 0 0"><button class="sec small" id="artAdd" type="button">+ Ajouter un article</button></p>
        ${(() => { const known = [fiche.article, ...(fiche.articlesAutres || [])].filter(Boolean).map((a) => Lex.get(a)).filter(Boolean);
          return known.length ? `<details class="lextxt"><summary>📖 Texte des articles (Légifrance, mis à jour le ${Lex.fr(Lex.data.maj)})</summary>${known.map((a) => `<div class="lexa"><b>${esc(a.num)}</b>${a.debut ? ` <span class="muted sm">en vigueur depuis le ${Lex.fr(a.debut)}</span>` : ''}<div class="lext">${esc(a.text)}</div></div>`).join('')}</details>` : ''; })()}</div></div></div>
      <div class="card"><h3>Fiche de taxation</h3>
      ${sec.tarif === false ? '' : `<h4 class="fpart">1. Émoluments d’acte</h4><div class="bareme"><div id="bm"></div></div>`}
      <div class="grid2">
      ${sec.tarif === false || !fiche.tarif ? '' : `<div class="span2"><label>Libellé du tarif <span class="muted">(repris d’un modèle de taxe)</span></label><input type="text" id="f_tarif" value="${esc(fiche.tarif)}"></div>`}
      ${sec.tarif !== false ? '' : `<div class="span2"><label>Base des émoluments ${baseArt ? `<button type="button" class="linkbtn" id="baseArt" title="${esc(baseArt)}">↺ ${fiche.basePerception ? 'montant du PDF' : 'montant de l’article' + (artNum ? ' ' + esc(artNum) : '')}</button>` : ''}</label>
        <input type="text" id="f_base" value="${esc(fiche.base || baseArt)}">${fiche.baseAncienne && fiche.base === fiche.basePerception
          ? `<p class="baseold sm">↻ Mis à jour depuis le nouveau PDF le ${new Date(fiche.baseAncienne.d).toLocaleDateString('fr-FR')} (avant : <b>${esc(fiche.baseAncienne.v)}</b>). <button type="button" class="linkbtn" id="baseOld">Rétablir</button> <button type="button" class="linkbtn" id="baseOk">OK</button></p>` : ''}${fiche.basePerception && fiche.baseAuto && fiche.base === fiche.basePerception ? '<p class="muted sm" style="margin:4px 0 0">Repris du PDF (« Base de perception » ou « Tarification »).</p>'
          : !fiche.base && baseArt ? `<p class="muted sm" style="margin:4px 0 0">${fiche.basePerception ? 'Repris du PDF (« Base de perception » ou « Tarification »)' : `Repris du tableau de l’article${artNum ? ' ' + esc(artNum) : ''}${Lex.get(fiche.article) && !(fiche.bareme?.situations || []).length ? ' (Légifrance)' : ''}`} : enregistre la fiche pour le garder.</p>` : ''}</div>`}
      </div>
      ${sec.listeFormalites === false ? `<div class="fblock"><label>Actes liés <span class="muted">(actes dont la liste de formalités contient celle-ci)</span></label><div id="actlies"><p class="muted">Recherche…</p></div></div>`
        : sec.id === 'actes' ? '<div hidden><div id="fm"></div></div>'
        : '<h4 class="fpart">2. Émoluments de formalités</h4><div class="fblock"><div id="fm"></div></div>'}
      ${sec.droits === false ? '' : `<div ${sec.id === 'actes' ? 'hidden' : ''}><h4 class="fpart">3. Droits d’enregistrement</h4><div><input type="text" id="f_droits" value="${esc(fiche.droits)}" placeholder="Taux ou montant des droits, notes…"><p class="muted sm" style="margin:4px 0 0">Calcul automatique à venir (avec la pré-taxe).</p></div></div>`}
      ${sec.listeFormalites !== false && sec.tarif !== false ? `<div class="ftotal" id="ftotal" ${sec.id === 'actes' ? 'hidden' : ''}></div>` : ''}</div>
      ${sec.modeles === false ? '' : `<div class="card"><h3>Modèles de taxe</h3><div>${modeles.map((h, i) => {
        const m = fiche.modeles?.[h.name];
        return fileRow(h, i, 'm', '📎') + (m
          ? `<details class="mod"><summary>Détail lu : ${esc(m.libelle || 'projet de taxe')}${m.total != null || m.totaux?.total != null ? ' — total ' + Taxe.eur(m.totaux.total) : ''}</summary>${Taxe.html(m, esc)}
             <p><button class="sec" data-use="${i}">Reprendre dans la fiche de taxation</button></p></details>`
          : /\.pdf$/i.test(h.name) ? `<p class="muted"><button class="sec" data-read="${i}">Lire ce projet de taxe</button></p>` : '');
      }).join('') || '<p class="muted">Aucun modèle pour l’instant. Ajoute un « Projet de taxe » en PDF : il sera lu automatiquement.</p>'}</div>
      <p><label class="btn sec">Ajouter un modèle<input type="file" id="addm" multiple hidden></label></p></div>`}` : ''}
    </div><div class="fcol">
    <div class="card"><h3>Documents</h3><div id="fl">${files.map((h, i) => fileRow(h, i, 'o', '📄')).join('') || '<p class="muted">Aucun document.</p>'}</div>
      <p><label class="btn sec">Ajouter un document<input type="file" id="add" multiple hidden></label></p></div>
    ${back && sec.taches !== false ? `<div class="card tasks" id="ftodo"><h3 class="agh">À faire pour ce dossier${Drive.agendaOn() ? '<button class="sec small" id="fRdv">＋ Rendez-vous</button>' : ''}</h3><div id="fRdvForm"></div>${taskForm().replace('class="tform"', 'class="tform new"')}
      ${dtasks.filter((t) => !t.done).map((t) => taskRow(t, { dossier: true })).join('')}
      ${dtasks.some((t) => t.done) ? `<details><summary class="muted sm">${dtasks.filter((t) => t.done).length} tâche(s) faite(s)</summary>${dtasks.filter((t) => t.done).map((t) => taskRow(t, { dossier: true })).join('')}</details>` : ''}</div>` : ''}
    <div class="card"><h3>Commentaires / observations</h3><textarea id="notes" placeholder="Résumé du PDF, tes notes…">${esc(fiche.commentaires)}</textarea></div>
    ${back && sec.journal !== false ? `<div class="card"><h3>Journal des cas particuliers</h3>
      <div class="jadd"><textarea id="jnew" rows="2" placeholder="Nouveau cas : situation rencontrée, décision prise, référence du dossier…"></textarea><button id="jbtn">Ajouter au journal</button></div>
      <div id="jlist" class="jlist">${(fiche.journal || []).map((e) => `<div class="jent" data-j="${esc(e.id)}"><div class="jd">${new Date(e.d).toLocaleDateString('fr-FR')}${e.m ? ' <span class="muted">(modifié)</span>' : ''}
        <span class="grow"></span><button class="ghost jed" title="Modifier">✎</button><button class="ghost jdel" title="Supprimer">🗑</button></div><div class="jt">${esc(e.t)}</div></div>`).join('') || '<p class="muted">Aucun cas noté pour l’instant.</p>'}</div></div>` : ''}
    </div></div>`;
  if (back) $('#back').onclick = () => { if (leave()) back(); };
  if ($('#lnk')) $('#lnk').onclick = copyLink;
  if ($('#pinf')) $('#pinf').onclick = async () => {
    const now = !(await Shared.get('accueil', 'pin:' + dir.id));
    await Shared.set('accueil', 'pin:' + dir.id, now ? { id: dir.id, sec: sec.id } : null);
    $('#pinf').textContent = now ? '★ Favori' : '☆ Favori'; toast(now ? 'Ajoutée à Mes favoris ✓' : 'Retirée de Mes favoris');
  };
  if (back && $('#fRdv')) $('#fRdv').onclick = () => { $('#fRdv').hidden = true;
    eventForm($('#fRdvForm'), { titre: dir.name, description: `Dossier Not’axe : ${sec.nom} › ${dir.name}`, dossier: dir.id, dossierSec: sec.id }, () => { $('#fRdvForm').innerHTML = ''; $('#fRdv').hidden = false; }); };
  if ($('#ftodo')) bindTasks($('#ftodo'), { dossier: { id: dir.id, nom: dir.name, sec: sec.id }, redraw: async () => {
    const keep = $('#notes').value, dirty = formDirty; await viewFolder(dir, opts); if (dirty) { $('#notes').value = keep; formDirty = true; $('#saved').textContent = 'Non enregistré'; } } });
  if (back) {
    $('#pdf').onclick = () => exportFolderPdf(dir, sec, title);
    if ($('#ctl')) $('#ctl').onclick = () => { if (leave()) viewControle({ card: dir, sec, back: () => viewFolder(dir, opts) }); };
    $('#f_statut').onchange = async (e) => {
      e.target.className = 'stsel st-' + e.target.value;
      const f = (await readJSON(dir, FICHE_FILE)) || {}; f.statut = e.target.value;
      await writeFile(dir, FICHE_FILE, JSON.stringify(f, null, 2)); toast('Statut : ' + statutLabel(f.statut) + ' ✓');
    };
    const saveJournal = async (fn) => {
      const f = (await readJSON(dir, FICHE_FILE)) || {}; f.journal = f.journal || []; fn(f.journal);
      await writeFile(dir, FICHE_FILE, JSON.stringify(f, null, 2)); await writeFile(dir, NOTES_FILE, notesMd(title, f));
      const keep = $('#notes').value, dirty = formDirty; await viewFolder(dir, opts); if (dirty) { $('#notes').value = keep; formDirty = true; $('#saved').textContent = 'Non enregistré'; }
    };
    if ($('#jbtn')) $('#jbtn').onclick = () => { const t = $('#jnew').value.trim(); if (!t) return $('#jnew').focus();
      saveJournal((j) => j.unshift({ id: uid(), d: new Date().toISOString(), t })); };
    if ($('#jlist')) $('#jlist').querySelectorAll('.jent').forEach((el) => {
      const id = el.dataset.j;
      el.querySelector('.jdel').onclick = () => { if (confirm('Supprimer ce cas du journal ?')) saveJournal((j) => { const i = j.findIndex((e) => e.id === id); if (i >= 0) j.splice(i, 1); }); };
      el.querySelector('.jed').onclick = () => {
        const tEl = el.querySelector('.jt'); const old = tEl.textContent;
        tEl.innerHTML = `<textarea rows="3">${esc(old)}</textarea><p><button class="small jok">Enregistrer</button> <button class="sec small jko">Annuler</button></p>`;
        tEl.querySelector('.jko').onclick = () => { tEl.textContent = old; };
        tEl.querySelector('.jok').onclick = () => { const t = tEl.querySelector('textarea').value.trim(); if (!t) return;
          saveJournal((j) => { const e = j.find((x) => x.id === id); if (e) { e.t = t; e.m = new Date().toISOString(); } }); };
      };
    });
    if ($('#ren')) $('#ren').onclick = async () => {
      const nn = prompt('Nouveau nom du dossier :', dir.name); if (!nn) return;
      const name = safeName(nn); if (name === dir.name) return;
      const other = await FS.find({ id: dir.parent }, name);
      if (other) return toast(`Un dossier « ${name} » existe déjà.`, 4000);
      await FS.rename(dir, name); dir.name = name; opts.title = name;
      toast('Dossier renommé ✓'); viewFolder(dir, opts);
    };
    if ($('#delf')) $('#delf').onclick = async () => {
      if (!confirm(`Supprimer le dossier « ${dir.name} » et tout son contenu ?\n(Il ira dans la corbeille de Google Drive à la prochaine synchro.)`)) return;
      formDirty = false; await FS.remove(dir); toast('Dossier supprimé'); back();
    };
  }
  const M = $('#main');
  M.querySelectorAll('[data-o]').forEach((a) => (a.onclick = () => openFile(files[+a.dataset.o])));
  M.querySelectorAll('[data-m]').forEach((a) => (a.onclick = () => openFile(modeles[+a.dataset.m])));
  const del = async (h) => { if (confirm(`Supprimer « ${h.name} » ?\n(Il ira dans la corbeille de Google Drive à la prochaine synchro.)`)) { await FS.remove(h); toast('Supprimé'); rerender(); } };
  M.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => del(files[+b.dataset.do])));
  M.querySelectorAll('[data-dm]').forEach((b) => (b.onclick = async () => {
    const h = modeles[+b.dataset.dm];
    if (!confirm(`Supprimer « ${h.name} » ?\n(Il ira dans la corbeille de Google Drive à la prochaine synchro.)`)) return;
    await FS.remove(h); await updateFiche((f) => { if (f.modeles) delete f.modeles[h.name]; }); toast('Supprimé'); rerender();
  }));
  /* tax projects: read, store the lines, fill the empty fields of the sheet */
  const updateFiche = async (fn) => { const f = (await readJSON(dir, FICHE_FILE)) || {}; fn(f); await writeFile(dir, FICHE_FILE, JSON.stringify(f, null, 2)); return f; };
  const FIELDS = [...(sec.tarif === false ? [] : [['tarif', 'f_tarif']]), ...(sec.tarif === false ? [['base', 'f_base']] : []), ...(sec.droits === false ? [] : [['droits', 'f_droits']])];
  const readModels = async (list) => {
    if (formDirty) await saveForm();
    let read = 0, filled = false;
    for (const { name, file } of list) {
      if (!/\.pdf$/i.test(name)) continue;
      toast(`Lecture du projet de taxe ${name}…`, 0);
      let m = null; try { m = await Taxe.parse(file); } catch (e) { console.warn(e); }
      if (!m) { toast(`« ${name} » n’a pas été reconnu comme un projet de taxe (rangé tel quel).`, 5000); continue; }
      read++;
      await updateFiche((f) => {
        (f.modeles ||= {})[name] = m;
        const v = Taxe.toFiche(m);
        for (const [k] of FIELDS) if (!String(f[k] || '').trim() && v[k]) { f[k] = v[k]; filled = true; }
        if (sec.listeFormalites !== false && !(f.formalitesListe || []).length && !String(f.formalites || '').trim()) {
          f.formalitesListe = Formalites.fromModels([m]).map(({ freq, ...x }) => x); f.formalites = Formalites.text(f.formalitesListe);
          if (f.formalitesListe.length) filled = true;
        }
      });
    }
    if (read) toast(`${read} projet(s) de taxe lu(s) ✓${filled ? ' — fiche de taxation complétée' : ''}`, 4000);
    rerender();
  };
  M.querySelectorAll('[data-read]').forEach((b) => (b.onclick = async () => { const h = modeles[+b.dataset.read]; readModels([{ name: h.name, file: await FS.blob(h) }]); }));
  M.querySelectorAll('[data-use]').forEach((b) => (b.onclick = () => {
    const v = Taxe.toFiche(fiche.modeles[modeles[+b.dataset.use].name]);
    const filled = FIELDS.filter(([k, id]) => $('#' + id).value.trim());
    if ((filled.length || (fm && fm.read().length)) && !confirm('Remplacer le contenu actuel de la fiche de taxation (y compris la liste des formalités) par les valeurs de ce modèle ?')) return;
    for (const [k, id] of FIELDS) $('#' + id).value = v[k] || '';
    if (fm) fm.set(Formalites.fromModels([fiche.modeles[modeles[+b.dataset.use].name]]).map(({ freq, ...x }) => x));
    formDirty = true; $('#saved').textContent = 'Non enregistré'; $('#f_tarif').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  const markDirty = () => { formDirty = true; $('#saved').textContent = 'Non enregistré'; $('#save').classList.add('dirty'); };
  M.querySelectorAll('input[type=text], textarea').forEach((el) => { if (el.id !== 'jnew' && !el.closest('.jt') && !el.closest('.tasks')) el.oninput = markDirty; });
  /* editable list of legal articles: the first checked one is the main article */
  const artsInit = [fiche.article, ...(fiche.articlesAutres || [])].filter(Boolean);
  const drawArts = (arts, princ) => {
    const box = $('#artList'); if (!box) return;
    box.innerHTML = arts.map((a, i) => {
      const url = a ? legifranceUrl(a) : null;
      return `<div class="artrow"><input type="radio" name="artP" value="${i}" ${i === princ ? 'checked' : ''} title="Article principal">
        <input type="text" class="artIn" value="${esc(a)}" placeholder="ex. C. com., art. A. 444-118">
        ${url ? `<a class="lf" href="${url}" target="_blank" rel="noopener" title="Ouvrir sur Légifrance">↗</a>` : '<span class="lf"></span>'}
        <button type="button" class="ghost del" data-ai="${i}" title="Retirer cet article">🗑</button></div>`;
    }).join('') || '<p class="muted" style="margin:0">Aucun article pour l’instant.</p>';
    box.querySelectorAll('.artIn').forEach((el) => (el.oninput = markDirty));
    box.querySelectorAll('input[name=artP]').forEach((el) => (el.onchange = markDirty));
    box.querySelectorAll('[data-ai]').forEach((b) => (b.onclick = () => {
      const cur = readArts(), i = +b.dataset.ai; cur.list.splice(i, 1);
      drawArts(cur.list, cur.princ === i ? 0 : cur.princ > i ? cur.princ - 1 : cur.princ); markDirty();
    }));
  };
  const readArts = () => ({ list: [...M.querySelectorAll('.artIn')].map((el) => el.value.trim()),
    princ: +(M.querySelector('input[name=artP]:checked')?.value || 0) });
  if ($('#baseArt')) $('#baseArt').onclick = () => { $('#f_base').value = baseArt; markDirty(); };
  const dropOld = async (restore) => {
    const f = (await readJSON(dir, FICHE_FILE)) || {};
    if (restore) Object.assign(f, { base: f.baseAncienne?.v || f.base, baseAuto: false });
    delete f.baseAncienne; await writeFile(dir, FICHE_FILE, JSON.stringify(f, null, 2));
    toast(restore ? 'Ancienne base rétablie ✓' : 'Nouvelle base confirmée ✓'); viewFolder(dir, opts);
  };
  if ($('#baseOld')) $('#baseOld').onclick = () => dropOld(true);
  if ($('#baseOk')) $('#baseOk').onclick = () => dropOld(false);
  const totals = { acte: null, form: 0 };
  const drawTotal = () => { const el = $('#ftotal'); if (!el) return; const t = (totals.acte || 0) + totals.form;
    el.innerHTML = `<span>Total émoluments HT (acte${totals.acte == null ? ' : montant à indiquer' : ''} + formalités cochées)</span><b>${Taxe.eur(Math.round(t * 100) / 100)}</b>`; };
  const bm = taxe && sec.tarif !== false ? Bareme.mount($('#bm'), fiche.bareme, esc, markDirty, Lex.get(fiche.article), (m) => { totals.acte = m; drawTotal(); }) : null;
  M.querySelectorAll('.lexalert .lexok').forEach((b) => (b.onclick = async () => {
    const el = b.closest('.lexalert'), f = (await readJSON(dir, FICHE_FILE)) || {};
    (f.lexVu ||= {})[el.dataset.ln] = el.dataset.ld; await writeFile(dir, FICHE_FILE, JSON.stringify(f, null, 2)); el.remove();
  }));
  let fm = null;
  if (taxe && sec.listeFormalites === false) {
    // formality: list the acts that use it (by its code: n° in table 5 or name starting with the code)
    const code = (dir.name.match(/^(\d{3})\b/) || [])[1] || (fiche.numero && /^\d{3}$/.test(fiche.numero) ? fiche.numero : null)
      || ((fiche.tableau || '').match(/n°\s*(\d{3})\b/) || [])[1] || null;
    const asec = SECTIONS.find((s) => s.id === 'actes'), lies = [];
    if (code) for (const d of (await entries(await secDir(asec))).filter((x) => x.kind === 'directory')) {
      const af = (await readJSON(d, FICHE_FILE)) || {};
      const hit = (af.formalitesListe || []).find((x) => x.code === code) || (!af.formalitesListe && new RegExp(`\\b${code}\\b`).test(af.formalites || '') ? { cas: 'toujours' } : null);
      if (hit) lies.push({ d, cas: hit.cas, qte: hit.qte });
    }
    $('#actlies').innerHTML = !code ? '<p class="muted">Code de la formalité inconnu : ajoute la correspondance au tarif (Tableau 5, n° …) ou commence le nom du dossier par le code (ex. « 216 … »).</p>'
      : lies.length ? `<p class="muted sm" style="margin:0 0 6px">Code ${esc(code)} · ${lies.length} acte(s)</p><div class="chips">${lies.map((x, i) => `<button class="chip ${x.cas === 'selon' ? '' : 'princ'}" data-al="${i}" title="${x.cas === 'selon' ? 'Selon le cas' : 'Toujours'}${x.qte && x.qte !== 1 ? ' · quantité ' + x.qte : ''}">${esc(x.d.name)}${x.cas === 'selon' ? ' <span class="muted">(selon le cas)</span>' : ''}</button>`).join('')}</div>`
      : `<p class="muted">Aucun acte ne liste la formalité ${esc(code)} pour l’instant.</p>`;
    $('#actlies').querySelectorAll('[data-al]').forEach((b) => (b.onclick = () => { const x = lies[+b.dataset.al]; if (leave()) viewFolder(x.d, { title: x.d.name, sec: asec, back: () => viewFolder(dir, opts) }); }));
  }
  if (taxe && sec.listeFormalites !== false) {
    // every formality of the section: code (n° in table 5, or a name starting with the code), name, unit amount (its base)
    const fsec = SECTIONS.find((s) => s.id === 'formalites'), all = [];
    for (const d of (await entries(await secDir(fsec))).filter((x) => x.kind === 'directory')) {
      const ff = (await readJSON(d, FICHE_FILE)) || {};
      const tabNum = ((ff.tableau || '').match(/n°\s*(\d{3})/) || [])[1];
      const code = (d.name.match(/^(\d{3})\b/) || [])[1] || (ff.numero && /^\d{3}$/.test(ff.numero) ? ff.numero : null) || tabNum;
      if (!code || all.some((x) => x.code === code)) continue;
      const m = String(ff.base || ff.basePerception || '').match(/^\s*(\d{1,3}(?:[\s\u00a0\u202f.]\d{3})*(?:,\d{1,2})?)\s*€/);
      all.push({ code, nom: d.name, pu: m ? parseFloat(m[1].replace(/[\s\u00a0\u202f.]/g, '').replace(',', '.')) : null, d });
    }
    all.sort((a, b) => +a.code - +b.code || a.nom.localeCompare(b.nom, 'fr'));
    fm = Formalites.checklist($('#fm'), fiche, esc, markDirty, { all, models: Object.values(fiche.modeles || {}),
      open: (x) => { if (leave()) viewFolder(x.d, { title: x.d.name, sec: fsec, back: () => viewFolder(dir, opts) }); },
      onTotal: (t) => { totals.form = t; drawTotal(); } });
  }
  if (taxe) {
    drawArts(artsInit, 0);
    if ($('#f_cat')) $('#f_cat').onchange = async () => { const v = $('#f_cat').value; await updateFiche((f) => { if (v) f.categorie = v; else delete f.categorie; }); toast('Catégorie enregistrée ✓'); };
    // acts taxed with this tariff under another name (e.g. « Apport d’un bien propre à la communauté » → contrat de mariage)
    if ($('#liesb')) { const box = $('#liesbox');
      $('#liesb').onclick = () => { box.hidden = !box.hidden; }; $('#liesx').onclick = () => { box.hidden = true; };
      $('#lieadd').onclick = async () => { const n = (prompt('Nom de l’acte taxé avec ce tarif (ex. « Apport d’un bien propre à la communauté ») :') || '').trim(); if (!n) return;
        await Renvois.save({ nom: n, k: Renvois.key(n) }, { cible: title }); toast(`« ${n} » lié à ce tarif ✓`); viewFolder(dir, opts); };
      box.querySelectorAll('[data-lie]').forEach((el) => (el.onclick = () => { const r = rvHere.find((x) => x.k === el.dataset.lie); viewPretaxeActe.lieNom = r?.nom; $('#mkpt').click(); })); }
    if ($('#mkpt')) $('#mkpt').onclick = () => {
      if (!leave()) return; viewPretaxeActe.from = 'actes';
      if (calcF && !viewPretaxeActe.lieNom) return viewPretaxeActe(calcF.acte, undefined, calcF.preset); // a dedicated pre-tax exists (sale, loan, fixed-fee acts)
      const situations = (bm ? bm.read()?.situations : null) || fiche.bareme?.situations || (Lex.get(fiche.article) ? Bareme.parse(Lex.get(fiche.article).text) : []);
      const nomPt = viewPretaxeActe.lieNom ? `${viewPretaxeActe.lieNom} (tarif : ${title})` : title; viewPretaxeActe.lieNom = '';
      viewPretaxeActe('fiche', undefined, { ficheNom: nomPt, article: fiche.article || '', situations: situations.map(({ label, mode, valeur }) => ({ label, mode, valeur })), sit: $('#bm .c-sit')?.value || '0', assiette: $('#bm .c-in')?.value || '' }); // the situation and base chosen in the sheet
    };
    if ($('#lexFix')) $('#lexFix').onclick = async () => { const a = $('#lexFix').dataset.a;
      await updateFiche((f) => { f.articlesAutres = [f.article, ...(f.articlesAutres || [])].filter((x) => x && Lex.numOf(x) !== a).slice(0, 5); f.article = 'C. com., art. A. ' + a.slice(1); f.articleAuto = false; });
      toast('Article corrigé d’après Légifrance ✓'); viewFolder(dir, opts); };
    $('#artAdd').onclick = () => { const cur = readArts(); cur.list.push(''); drawArts(cur.list, cur.princ); M.querySelectorAll('.artIn')[cur.list.length - 1].focus(); markDirty(); };
  }
  $('#add').onchange = async (e) => { await addFiles(dir, [...e.target.files]); rerender(); };
  if ($('#addm')) $('#addm').onchange = async (e) => { const added = await addFiles(await sub(dir, MODELES), [...e.target.files]); readModels(added); };
  async function saveForm() {
    const data = { ...((await readJSON(dir, FICHE_FILE)) || fiche), commentaires: $('#notes').value };
    if (taxe) {
      if ($('#f_base') && $('#f_base').value !== (data.base || '')) { data.base = $('#f_base').value; data.baseAuto = false; delete data.baseAncienne; }
      if ($('#f_tarif')) data.tarif = $('#f_tarif').value;
      if ($('#f_droits')) data.droits = $('#f_droits').value;
      if (fm) { data.formalitesListe = fm.read(); data.formalites = Formalites.text(data.formalitesListe); }
      if (bm) data.bareme = bm.read();
      const tab = $('#f_tab').value.trim();
      if (tab !== tabRef) { data.tableau = tab; data.tableauAuto = false; }
      const { list, princ } = readArts();
      const main = list[princ] || '', others = [...new Set(list.filter((a, i) => a && i !== princ && a !== main))];
      const final = main ? { article: main, autres: others } : { article: others[0] || '', autres: others.slice(1) };
      if (final.article !== (data.article || '') || JSON.stringify(final.autres) !== JSON.stringify(data.articlesAutres || [])) {
        data.article = final.article; data.articlesAutres = final.autres; data.articleAuto = false;
      }
    }
    await writeFile(dir, FICHE_FILE, JSON.stringify(data, null, 2));
    await writeFile(dir, NOTES_FILE, notesMd(title, data));
    formDirty = false; $('#saved').textContent = 'Enregistré ✓'; $('#save').classList.remove('dirty');
    if (taxe) drawArts([data.article, ...(data.articlesAutres || [])].filter(Boolean), 0);
  }
  $('#save').onclick = saveForm;
}

/* ---------- legal articles read from the PDFs of each folder (background) ---------- */
async function fillArticles() {
  if (fillArticles.running) return;
  fillArticles.running = true;
  let n = 0;
  try {
    for (const sec of SECTIONS.filter((s) => s.type === 'multi')) {
      const sd = await secDir(sec);
      for (const d of (await entries(sd)).filter((x) => x.kind === 'directory')) {
        const pdfs = (await entries(d)).filter((x) => x.kind === 'file' && /\.pdf$/i.test(x.name));
        if (!pdfs.length) continue;
        const stampA = pdfs.map((p) => p.id + ':' + (p.md5 || p.rev || 0)).join('|');
        if ((await kvGet('ref7:' + d.id)) === stampA) continue;
        const f = (await readJSON(d, FICHE_FILE)) || {};
        let text = '', missing = false;
        for (const p of pdfs) { const t = await Search.textOf(p); if (t == null) missing = true; else text += ' ' + t; }
        if (missing) continue; // not indexed yet
        const upd = {}, tr = titleRefs(text);
        if (tr && !f.numero) Object.assign(upd, { numero: tr.numero });
        if (!(f.article && f.articleAuto === false)) { // typed by hand: keep
          const a = Taxe.articles(text);
          if (tr && a.principal !== tr.article) { a.autres = [a.principal, ...a.autres].filter((x) => x && x !== tr.article).slice(0, 5); a.principal = tr.article; } // the title's article is the act's tariff
          if (a.principal && (a.principal !== f.article || JSON.stringify(a.autres) !== JSON.stringify(f.articlesAutres || [])))
            Object.assign(upd, { article: a.principal, articleAuto: true, articlesAutres: a.autres });
        }
        if (!(f.tableau && f.tableauAuto === false)) {
          const tb = Taxe.tableaux(text);
          if (tb.principal && (tb.principal !== f.tableau || JSON.stringify(tb.autres) !== JSON.stringify(f.tableauxAutres || [])))
            Object.assign(upd, { tableau: tb.principal, tableauAuto: true, tableauxAutres: tb.autres });
        }
        if (sec.tarif === false) {
          const per = Taxe.basePerception(text);
          // the base was taken from the PDF (auto, or saved as it was proposed): follow the new reading
          // the PDFs of the folder (name + size: the same on every device); a new or replaced PDF is a new version of the tariff
          const pdfKey = pdfs.map((p) => p.name + ':' + (p.size || 0)).sort().join('|');
          const newPdf = !!f.pdfKey && f.pdfKey !== pdfKey;
          const fromPdf = !f.base || f.baseAuto || (f.basePerception && f.base === f.basePerception);
          if (per !== (f.basePerception || '')) Object.assign(upd, { basePerception: per });
          if (pdfKey !== f.pdfKey) upd.pdfKey = pdfKey;
          if (newPdf && per && f.base !== per) {
            // new version of the PDF: its amount replaces the base, even typed by hand; the old value is kept to restore it
            Object.assign(upd, { base: per, baseAuto: true, ...(f.base ? { baseAncienne: { v: f.base, d: Date.now() } } : {}) });
          } else if (fromPdf && (f.base || '') !== per) Object.assign(upd, { base: per, baseAuto: true });
        }
        if (Object.keys(upd).length) { await writeFile(d, FICHE_FILE, JSON.stringify({ ...f, ...upd }, null, 2)); n++; }
        await kvSet('ref7:' + d.id, stampA);
      }
    }
  } finally { fillArticles.running = false; }
  if (n) { toast(`Références (articles, tableau) trouvées pour ${n} dossier(s) ✓`, 3500); if (rerender && !formDirty && current !== 'paie') rerender(); }
}

/* ---------- PDF export: a clean printable page, saved as PDF with the browser's print dialog ---------- */
const PRINT_CSS = `body{font:12px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2433;margin:24px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 6px;padding-bottom:3px;border-bottom:2px solid #0ABAB5}h3{font-size:13px;margin:12px 0 4px}
.muted{color:#667085}.meta{color:#667085;margin:0 0 10px}table{width:100%;border-collapse:collapse;margin:6px 0}td,th{border-bottom:1px solid #e3e6eb;padding:3px 5px;text-align:left;vertical-align:top}
.r{text-align:right;white-space:nowrap}tr.blk td{background:#ebf8f7;font-weight:600;color:#067F7A}tr.tot td{font-weight:600}tr.big td{border-top:2px solid #0ABAB5}
.kv td:first-child{width:32%;color:#667085}.j{border-left:3px solid #0ABAB5;padding:2px 0 2px 8px;margin:6px 0;white-space:pre-wrap}.chips span{display:inline-block;border:1px solid #d0d5dd;border-radius:999px;padding:0 7px;margin:2px}
.foot{margin-top:24px;color:#98a2b3;font-size:10px}@page{margin:14mm}.warn{color:#b54708}`;
// copies the address of the current screen (useful in the installed app, which has no address bar)
async function copyLink() {
  try { await navigator.clipboard.writeText(location.href); toast('Lien copié ✓ : colle-le dans le navigateur pour revenir ici'); }
  catch { prompt('Copie ce lien :', location.href); }
}
function printPage(title, body) {
  const w = window.open('', '_blank');
  if (!w) { toast('Autorise les fenêtres pop-up pour exporter en PDF.', 5000); return null; }
  w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body><p class="muted">Préparation…</p></body></html>`);
  w.document.close();
  return (html) => {
    w.document.body.innerHTML = html + `<p class="foot">Not'axe · ${esc(versionText())} · exporté le ${new Date().toLocaleString('fr-FR')}</p>`;
    setTimeout(() => { w.focus(); w.print(); }, 300);
  };
}
async function exportFolderPdf(dir, sec, title) {
  const fill = printPage(title); if (!fill) return;
  const f = (await readJSON(dir, FICHE_FILE)) || {};
  const files = (await entries(dir)).filter((h) => h.kind === 'file' && h.name !== FICHE_FILE && h.name !== NOTES_FILE).map((h) => h.name);
  const arts = [f.article, ...(f.articlesAutres || [])].filter(Boolean);
  const kv = (k, v) => (v ? `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>` : '');
  const mods = Object.entries(f.modeles || {});
  fill(`<h1>${esc(title)}</h1><p class="meta">${esc(sec.nom)}${f.numero ? ` · Tableau 5, n° ${esc(f.numero)}` : ''} · Statut : ${statutLabel(statutOf(f))}</p>
    ${f.tableau || f.numero ? `<p class="meta">Correspondance au tarif : ${esc(f.tableau || `Tableau 5, n° ${f.numero}`)}</p>` : ''}
    ${arts.length ? `<h2>Articles de loi</h2><table class="kv">${arts.map((a, i) => `<tr><td>${i ? 'Cité' : 'Principal'}</td><td>${esc(a)}</td></tr>`).join('')}</table>` : ''}
    ${sec.tarif !== false && (f.bareme?.situations || []).length ? `<h2>Tarif selon la situation</h2><table>${f.bareme.situations.map((x) => `<tr><td>${esc(x.label)}</td><td>${esc(Bareme.summary({ situations: [x] }).replace(/^.*? : /, ''))}</td></tr>`).join('')}</table>` : ''}
    ${sec.cat ? `<h2>Fiche de taxation</h2><table class="kv">${sec.tarif === false ? '' : kv('Tarif à utiliser', f.tarif)}${sec.tarif === false ? kv('Base des émoluments', f.base) : ''}${sec.listeFormalites === false || (f.formalitesListe || []).length ? '' : kv('Émoluments de formalités possibles', f.formalites)}${sec.droits === false ? '' : kv('Droits de mutation', f.droits)}</table>` : ''}
    ${sec.listeFormalites !== false && (f.formalitesListe || []).length ? `<h2>Émoluments de formalités possibles (${f.formalitesListe.length})</h2><table><tr><th>Code</th><th>Formalité</th><th class="r">Qté</th><th class="r">Prix unit. HT</th><th>Quand</th></tr>
      ${f.formalitesListe.map((x) => `<tr><td>${esc(x.code)}</td><td>${esc(x.libelle)}</td><td class="r">${x.qte ?? ''}</td><td class="r">${x.pu != null ? Taxe.eur(x.pu) : ''}</td><td>${x.cas === 'selon' ? 'Selon le cas' : 'Toujours'}</td></tr>`).join('')}</table>
      ${Formalites.total(f.formalitesListe, 'toujours') ? `<p>Total habituel : <b>${Taxe.eur(Formalites.total(f.formalitesListe, 'toujours'))}</b> HT</p>` : ''}` : ''}
    ${f.commentaires ? `<h2>Commentaires / observations</h2><div style="white-space:pre-wrap">${esc(f.commentaires)}</div>` : ''}
    ${(f.journal || []).length ? `<h2>Journal des cas particuliers</h2>${f.journal.map((e) => `<div class="j"><b>${new Date(e.d).toLocaleDateString('fr-FR')}</b> — ${esc(e.t)}</div>`).join('')}` : ''}
    ${mods.map(([n, m]) => `<h2>Modèle de taxe : ${esc(m.libelle || n)}</h2>${Taxe.html(m, esc)}`).join('')}
    ${files.length ? `<h2>Documents</h2><div class="chips">${files.map((n) => `<span>${esc(n)}</span>`).join('')}</div>` : ''}`);
}

/* ---------- control of a tax project ---------- */
async function viewControle(opts = {}) {
  current = 'controle'; renderNav(); rerender = null; formDirty = false;
  $('#main').innerHTML = `${opts.back ? '<button class="sec" id="back">← Retour</button>' : ''}<h2>Contrôler un projet de taxe</h2>
    <div class="card"><p class="muted" style="margin-top:0">Dépose un projet de taxe en PDF (export du logiciel de l’étude). Not’axe vérifie les totaux, la TVA, les taux de publicité foncière et de CSI,
      puis le compare aux modèles et à la fiche de l’acte : formalités habituelles manquantes, lignes inhabituelles, quantités différentes.</p>
      <label class="btn">Choisir le projet de taxe (PDF)<input type="file" id="ctlf" accept="application/pdf" hidden></label></div>
    <div id="cres"></div>`;
  if (opts.back) $('#back').onclick = opts.back;
  const run = async (f0, file, m, saved = null) => {
    const recId = saved?.id || uid();
    // candidate acts and formalities with their sheets
    const cards = [];
    for (const sec of SECTIONS.filter((s) => s.cat && s.modeles !== false)) {
      const sd = await secDir(sec);
      for (const d of (await entries(sd)).filter((x) => x.kind === 'directory')) cards.push({ d, sec, name: d.name, fiche: (await readJSON(d, FICHE_FILE)) || {} });
    }
    $('#toast').hidden = true;
    const ranked = Controle.suggest(m, cards);
    let chosen = saved ? (saved.card ? cards.find((c) => c.d.id === saved.card.id) || null : null)
      : opts.card ? ranked.find((c) => c.d.id === opts.card.id) : (ranked[0] && ranked[0].s >= 1 ? ranked[0] : null);
    const draw = () => {
      const models = chosen ? Object.values(chosen.fiche.modeles || {}) : [];
      const res = Controle.check(m, models, chosen?.fiche);
      const n = (lv) => res.filter((r) => r.level === lv).length;
      // history (home page: last controls, frequent anomalies)
      Shared.set('controles', 'c:' + recId, { id: recId, d: saved?.d || Date.now(), libelle: m.libelle || f0.name, total: m.totaux?.total ?? null, fichier: f0.name,
        card: chosen ? { id: chosen.d.id, nom: chosen.name, sec: chosen.sec.id } : null, n: { err: n('err'), warn: n('warn'), info: n('info'), ok: n('ok') },
        msgs: res.filter((r) => r.level === 'err' || r.level === 'warn').map((r) => ({ level: r.level, text: r.text })), m }).catch(() => {});
      const ico = { ok: '✓', warn: '⚠', err: '⛔', info: 'ℹ' };
      const top = ranked.filter((c) => c.s >= 1).slice(0, 6), rest = [...cards].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      $('#cres').innerHTML = `<div class="card"><h3>${esc(m.libelle || f0.name)}${m.totaux.total != null ? ` — total ${Taxe.eur(m.totaux.total)}` : ''}</h3>
        <div class="row"><label for="cact" style="margin:0">Acte de référence</label><select id="cact" class="grow">
          <option value="">— aucun (vérification interne seulement)</option>
          ${top.length ? `<optgroup label="Suggestions">${top.map((c) => `<option value="${c.d.id}" ${chosen && chosen.d.id === c.d.id ? 'selected' : ''}>${esc(c.name)}${Object.keys(c.fiche.modeles || {}).length ? ` (${Object.keys(c.fiche.modeles).length} modèle(s))` : ''}</option>`).join('')}</optgroup>` : ''}
          <optgroup label="Tous les actes">${rest.map((c) => `<option value="${c.d.id}" ${chosen && chosen.d.id === c.d.id && !top.includes(c) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup></select></div>
        <div class="cnt"><span class="c-err">⛔ ${n('err')} erreur(s)</span><span class="c-warn">⚠ ${n('warn')} point(s) à vérifier</span><span class="c-info">ℹ ${n('info')} remarque(s)</span><span class="c-ok">✓ ${n('ok')} contrôle(s) OK</span></div>
        <ul class="ctl">${['err', 'warn', 'info', 'ok'].flatMap((lv) => res.filter((r) => r.level === lv).map((r) => `<li class="l-${lv}"><span>${ico[lv]}</span>${esc(r.text)}</li>`)).join('')}</ul>
        <div class="row"><button class="sec" id="cpdf">🖨 Exporter le rapport en PDF</button>${chosen && file ? `<button class="sec" id="csave">＋ Enregistrer comme modèle de « ${esc(chosen.name)} »</button>` : ''}${chosen ? '<button class="sec" id="copen">Ouvrir l’acte</button>' : ''}</div>
        ${saved ? `<p class="muted sm">Contrôle du ${new Date(saved.d).toLocaleString('fr-FR')} (fichier « ${esc(saved.fichier || '')} »). Pour l’enregistrer comme modèle, dépose à nouveau le PDF.</p>` : ''}</div>
        <div class="card"><details><summary>Détail du projet lu</summary>${Taxe.html(m, esc)}</details></div>`;
      $('#cact').onchange = (ev) => { chosen = cards.find((c) => c.d.id === ev.target.value) || null; draw(); };
      $('#cpdf').onclick = () => {
        const fill = printPage('Contrôle de taxe'); if (!fill) return;
        fill(`<h1>Contrôle d’un projet de taxe</h1><p class="meta">${esc(m.libelle || f0.name)}${m.numero ? ` · projet n° ${esc(m.numero)}` : ''} · acte de référence : ${chosen ? esc(chosen.name) : 'aucun'}</p>
          <p>⛔ ${n('err')} erreur(s) · ⚠ ${n('warn')} à vérifier · ℹ ${n('info')} remarque(s) · ✓ ${n('ok')} OK</p>
          <table>${['err', 'warn', 'info', 'ok'].flatMap((lv) => res.filter((r) => r.level === lv).map((r) => `<tr><td style="width:24px">${ico[lv]}</td><td>${esc(r.text)}</td></tr>`)).join('')}</table>
          <h2>Projet lu</h2>${Taxe.html(m, esc)}`);
      };
      if (chosen) {
        $('#copen').onclick = () => viewFolder(chosen.d, { title: chosen.d.name, sec: chosen.sec, back: () => viewControle(opts) });
        if ($('#csave')) $('#csave').onclick = async () => {
          const md = await sub(chosen.d, MODELES), name = await copyInto(md, file);
          const f = (await readJSON(chosen.d, FICHE_FILE)) || {}; (f.modeles ||= {})[name] = m;
          await writeFile(chosen.d, FICHE_FILE, JSON.stringify(f, null, 2)); chosen.fiche = f;
          toast(`Projet enregistré comme modèle de « ${chosen.name} » ✓`, 4000); draw();
        };
      }
    };
    draw();
  };
  $('#ctlf').onchange = async (e) => {
    const f0 = e.target.files[0]; if (!f0) return;
    toast('Lecture du projet de taxe…', 0);
    let file, m = null;
    try { file = await memCopy(f0); m = await Taxe.parse(file); } catch (err) { console.warn(err); }
    if (!m) { toast('Ce PDF n’a pas été reconnu comme un projet de taxe.', 5000); return; }
    run(f0, file, m);
  };
  if (opts.saved?.m) run({ name: opts.saved.fichier || opts.saved.libelle || 'projet' }, null, opts.saved.m, opts.saved);
}

/* ---------- to-do list ---------- */
const PRIOS = [['haute', 'Urgent'], ['normale', 'Normal'], ['basse', 'Quand possible']];
async function todoCount() {
  try {
    const c = Tasks.counts(await Tasks.load()), el = $('#todoCount'); if (!el) return;
    const n = c.retard + c.aujourdhui; el.hidden = !n; el.textContent = n; el.className = 'ncount' + (c.retard ? ' late' : '');
  } catch { /* ignore */ }
}
function dueText(d) {
  if (!d) return '';
  const t = Tasks.todayStr(), dt = new Date(d + 'T12:00:00');
  const diff = Math.round((dt - new Date(t + 'T12:00:00')) / 86400000);
  const lbl = diff === 0 ? 'aujourd’hui' : diff === 1 ? 'demain' : diff === -1 ? 'hier' : diff < 0 ? `il y a ${-diff} j` : diff < 7 ? dt.toLocaleDateString('fr-FR', { weekday: 'long' }) : dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `<span class="due ${diff < 0 ? 'late' : diff === 0 ? 'today' : ''}">📅 ${lbl}</span>`;
}
// one task row; opts.dossier: hide the folder chip (already inside that folder)
function taskRow(t, opts = {}) {
  return `<div class="task ${t.done ? 'done' : ''} p-${t.prio || 'normale'}" data-t="${esc(t.id)}">
    <input type="checkbox" class="tchk" ${t.done ? 'checked' : ''} title="${t.done ? 'Remettre à faire' : 'Marquer comme fait'}">
    <div class="tbody"><div class="ttxt">${esc(t.texte)}</div>
      <div class="tmeta">${t.prio === 'haute' ? '<span class="tprio">Urgent</span>' : ''}${t.done ? `<span class="muted sm">fait ${when(t.fait)}</span>` : dueText(t.due)}
        ${t.dossier && !opts.dossier ? `<button class="chip tdos" data-c="${esc(t.dossier.id)}" data-s="${esc(t.dossier.sec)}">${esc(t.dossier.nom)}</button>` : ''}
        ${t.note ? `<span class="muted sm tnote">${esc(t.note)}</span>` : ''}</div></div>
    <button class="ghost ted" title="Modifier">✎</button><button class="ghost tdel" title="Supprimer">🗑</button></div>`;
}
function taskForm(t = {}) {
  return `<div class="tform"><input type="text" class="tf-txt" placeholder="Nouvelle tâche… (ex. : relancer le client pour l’état hypothécaire)" value="${esc(t.texte || '')}">
    <input type="date" class="tf-due" value="${esc(t.due || '')}" title="Échéance">
    <select class="tf-prio" title="Priorité">${PRIOS.map(([k, l]) => `<option value="${k}" ${(t.prio || 'normale') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <button class="tf-ok">${t.id ? 'Enregistrer' : 'Ajouter'}</button>${t.id ? '<button class="sec tf-cancel">Annuler</button>' : ''}
    ${t.id ? `<input type="text" class="tf-note" placeholder="Note (facultatif)" value="${esc(t.note || '')}">` : ''}</div>`;
}
// wires the rows and the add form inside box; redraw() is called after every change
function bindTasks(box, { dossier = null, redraw, open } = {}) {
  const read = (f) => ({ texte: f.querySelector('.tf-txt').value.trim(), due: f.querySelector('.tf-due').value, prio: f.querySelector('.tf-prio').value, ...(f.querySelector('.tf-note') ? { note: f.querySelector('.tf-note').value.trim() } : {}) });
  const add = box.querySelector('.tform.new');
  if (add) {
    const go = async () => { const v = read(add); if (!v.texte) return add.querySelector('.tf-txt').focus();
      await Tasks.upsert({ ...v, ...(dossier ? { dossier } : {}) }); toast('Tâche ajoutée ✓'); todoCount(); redraw(); };
    add.querySelector('.tf-ok').onclick = go;
    add.querySelector('.tf-txt').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  }
  box.querySelectorAll('.task').forEach((row) => {
    const id = row.dataset.t;
    row.querySelector('.tchk').onchange = async (e) => { await Tasks.upsert({ id, done: e.target.checked, fait: e.target.checked ? Date.now() : null }); todoCount(); redraw(); };
    row.querySelector('.tdel').onclick = async () => { if (!confirm('Supprimer cette tâche ?')) return; await Tasks.remove(id); todoCount(); redraw(); };
    row.querySelector('.ted').onclick = async () => {
      const t = (await Tasks.load()).find((x) => x.id === id); if (!t) return;
      row.outerHTML = `<div class="task editing" data-t="${esc(id)}">${taskForm(t)}</div>`;
      const f = box.querySelector(`.task.editing[data-t="${CSS.escape(id)}"] .tform`);
      f.querySelector('.tf-txt').focus();
      f.querySelector('.tf-ok').onclick = async () => { const v = read(f); if (!v.texte) return; await Tasks.upsert({ id, ...v }); todoCount(); redraw(); };
      f.querySelector('.tf-cancel').onclick = () => redraw();
    };
    const dos = row.querySelector('.tdos'); if (dos && open) dos.onclick = () => open(dos.dataset.c, dos.dataset.s);
  });
}
async function openDossier(id, secId, back) {
  const card = await Nodes.get(id), sec = SECTIONS.find((s) => s.id === secId);
  if (!card || card.deleted || !sec) return toast('Ce dossier n’existe plus.');
  viewFolder(card, { title: card.name, sec, back });
}
async function viewTaches() {
  current = 'taches'; renderNav(); formDirty = false;
  rerender = () => viewTaches();
  const list = await Tasks.load(), g = Tasks.group(list);
  const showDone = viewTaches.done || false;
  const sect = (k, l) => g[k].length ? `<h3 class="tgh ${k}">${l} <span class="muted">${g[k].length}</span></h3>${g[k].map((t) => taskRow(t)).join('')}` : '';
  $('#main').innerHTML = `<h2>À faire</h2>
    <div class="card tasks">${taskForm().replace('class="tform"', 'class="tform new"')}
      <p class="muted sm">Les tâches sont enregistrées dans Not’axe et synchronisées avec Google Drive (fichier « ${Tasks.FILE} »). Pour une tâche liée à un dossier, ajoute-la depuis la fiche du dossier.</p>
      ${sect('retard', 'En retard')}${sect('aujourdhui', 'Aujourd’hui')}${sect('semaine', '7 prochains jours')}${sect('plustard', 'Plus tard')}${sect('sansdate', 'Sans échéance')}
      ${!list.some((t) => !t.done) ? '<p class="muted">Rien à faire pour l’instant 🎉</p>' : ''}
      ${g.faites.length ? `<p><button class="sec small" id="tdone">${showDone ? 'Masquer' : 'Afficher'} les tâches faites (${g.faites.length})</button></p>
        ${showDone ? g.faites.slice(0, 50).map((t) => taskRow(t)).join('') : ''}` : ''}</div>`;
  bindTasks($('#main .tasks'), { redraw: viewTaches, open: (id, s) => openDossier(id, s, () => viewTaches()) });
  if ($('#tdone')) $('#tdone').onclick = () => { viewTaches.done = !showDone; viewTaches(); };
}

/* ---------- Google Agenda (home page) ---------- */
function eventTime(e) {
  const d = new Date(e.journee ? e.debut + 'T00:00:00' : e.debut);
  const day = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return e.journee ? `${day} · journée` : `${day} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}
async function agendaCard(box, N, pre = null) {
  if (!Drive.agendaOn()) {
    box.innerHTML = `<h3>Agenda</h3><p class="muted">Affiche tes prochains rendez-vous Google Agenda. Ceux que tu ajoutes ici vont dans un agenda « Not’axe » créé pour l’occasion, à côté de ton agenda principal (même compte Google que Drive).</p>
      <p><button id="agOn" ${Drive.state.connected ? '' : 'disabled'}>Autoriser l’accès à l’agenda</button></p>${Drive.state.connected ? '' : '<p class="muted sm">Connecte d’abord Google Drive.</p>'}`;
    const b = box.querySelector('#agOn'); if (b) b.onclick = () => agendaAuth(box, N);
    return;
  }
  box.innerHTML = '<h3>Agenda</h3><p class="muted">Chargement…</p>';
  const r = pre || await Drive.events(14);
  const today = new Date().toDateString();
  const items = (r.list || []).filter((e) => new Date(e.fin || e.debut) >= new Date() || e.journee).slice(0, N);
  box.innerHTML = `<h3 class="agh">Agenda <span class="muted sm">14 prochains jours</span>${r.needAuth ? '' : '<button class="sec small" id="agAdd">＋ Rendez-vous</button>'}</h3><div id="agForm"></div>
    ${r.error ? `<p class="warnbox">${esc(r.error)}</p>` : ''}
    ${r.needAuth ? `<p class="muted sm">${r.needAuth === 'session' ? 'Session Google expirée.' : 'L’accès à l’agenda doit être autorisé.'} <button class="sec small" id="agAuth">${r.needAuth === 'session' ? 'Se reconnecter' : 'Autoriser'}</button></p>` : ''}
    ${r.offline ? '<p class="muted sm">Hors ligne : derniers rendez-vous connus.</p>' : ''}
    <div class="list">${items.map((e) => `<div class="item hm ev ${new Date(e.journee ? e.debut + 'T00:00:00' : e.debut).toDateString() === today ? 'evtoday' : ''}" data-ev="${esc(e.id)}">
      <span class="t">${e.lien ? `<a href="${esc(e.lien)}" target="_blank" rel="noopener" title="Ouvrir dans Google Agenda">${esc(e.titre)}</a>` : esc(e.titre)}${e.recurrent ? ' <span class="muted sm" title="Rendez-vous périodique">↻</span>' : ''}${e.cal === 'notaxe' ? ' <span class="evtag">Not’axe</span>' : ''}${e.lieu ? `<br><span class="muted sm">📍 ${esc(e.lieu)}</span>` : ''}</span>
      <span class="muted sm">${eventTime(e)}</span>${r.needAuth || r.offline || e.cal !== 'notaxe' ? '' : `<span class="evact"><button class="ghost evEd" title="Modifier">✎</button><button class="ghost evDel" title="Supprimer">🗑</button></span>`}</div>`).join('')
      || (r.list ? '<p class="muted">Aucun rendez-vous dans les 14 prochains jours.</p>' : '')}</div>
    ${r.date ? `<p class="muted sm">Mis à jour ${when(r.date)} · <button class="linkbtn" id="agOff">ne plus afficher</button></p>` : ''}`;
  const a = box.querySelector('#agAuth'); if (a) a.onclick = () => agendaAuth(box, N);
  const o = box.querySelector('#agOff'); if (o) o.onclick = () => { Drive.disableAgenda(); agendaCard(box, N); };
  const add = box.querySelector('#agAdd');
  if (add) add.onclick = () => { add.hidden = true; eventForm(box.querySelector('#agForm'), {}, () => agendaCard(box, N)); };
  box.querySelectorAll('[data-ev]').forEach((row) => {
    const e = items.find((x) => x.id === row.dataset.ev); if (!e) return;
    const ed = row.querySelector('.evEd'), del = row.querySelector('.evDel');
    if (ed) ed.onclick = () => {
      const t = (x) => new Date(x).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false });
      const lastDay = e.journee ? new Date(new Date(e.fin + 'T12:00:00Z').getTime() - 86400000).toISOString().slice(0, 10) : '';
      const pre = e.journee ? { date: e.debut, dateFin: lastDay, journee: true }
        : { date: new Date(e.debut).toLocaleDateString('sv-SE'), debut: t(e.debut), fin: t(e.fin) };
      if (add) add.hidden = true;
      const f = box.querySelector('#agForm'); f.scrollIntoView({ block: 'nearest' });
      eventForm(f, { ...e, ...pre }, () => agendaCard(box, N));
    };
    if (del) del.onclick = async () => {
      if (!confirm(`Supprimer « ${e.titre} » (${eventTime(e)}) de Google Agenda ?${e.recurrent ? '\nSeule cette occurrence sera supprimée.' : ''}\nLe rendez-vous ira dans la corbeille de Google Agenda (récupérable 30 jours).`)) return;
      try { await Drive.deleteEvent(e.id); toast('Rendez-vous supprimé ✓'); } catch (err) { toast(err.message, 6000); }
      agendaCard(box, N);
    };
  });
}
// form to add an appointment; prefill: { titre, description }; done(): called after a successful add
function eventForm(box, prefill = {}, done) {
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const h = Math.min(d.getHours() + 1, 22), today = Tasks.todayStr(), id = prefill.id;
  box.innerHTML = `<div class="evform">
    <input type="text" class="ev-t" placeholder="Objet du rendez-vous (ex. : signature vente Martin)" value="${esc(prefill.titre || '')}">
    <div class="evrow"><label>Le <input type="date" class="ev-d" value="${prefill.date || today}"></label>
      <label class="ev-hours" ${prefill.journee ? 'style="display:none"' : ''}>de <input type="time" class="ev-h1" value="${prefill.debut || pad(h) + ':00'}"> à <input type="time" class="ev-h2" value="${prefill.fin || pad(h + 1) + ':00'}"></label>
      <label class="ev-allday"><input type="checkbox" class="ev-j" ${prefill.journee ? 'checked' : ''}> Toute la journée</label></div>
    ${prefill.recurrent ? '<p class="muted sm">Rendez-vous périodique : seule cette occurrence sera modifiée.</p>' : ''}
    <input type="text" class="ev-l" placeholder="Lieu (facultatif)" value="${esc(prefill.lieu || '')}">
    <textarea class="ev-n" rows="2" placeholder="Note (facultatif)">${esc(prefill.description || '')}</textarea>
    <div class="evrow"><button class="ev-ok">${id ? 'Enregistrer' : 'Ajouter à l’agenda Not’axe'}</button><button class="sec ev-cancel">Annuler</button></div></div>`;
  const q = (c) => box.querySelector(c);
  q('.ev-j').onchange = (e) => { q('.ev-hours').style.display = e.target.checked ? 'none' : ''; };
  q('.ev-h1').onchange = () => { // keep the same length when the start time moves
    const [a, b] = q('.ev-h1').value.split(':').map(Number); const e = Math.min(a * 60 + b + 60, 23 * 60 + 59);
    if (q('.ev-h2').value <= q('.ev-h1').value) q('.ev-h2').value = `${pad(Math.floor(e / 60))}:${pad(e % 60)}`;
  };
  q('.ev-cancel').onclick = () => done(false);
  q('.ev-t').focus();
  q('.ev-ok').onclick = async () => {
    const ev = { id, dossier: prefill.dossier, dossierSec: prefill.dossierSec, dateFin: prefill.journee && q('.ev-j').checked && q('.ev-d').value === prefill.date ? prefill.dateFin : '', titre: q('.ev-t').value.trim(), date: q('.ev-d').value, journee: q('.ev-j').checked, debut: q('.ev-h1').value, fin: q('.ev-h2').value, lieu: q('.ev-l').value.trim(), description: q('.ev-n').value.trim() };
    if (!ev.titre) return q('.ev-t').focus();
    if (!ev.date) return q('.ev-d').focus();
    if (!ev.journee && (!ev.debut || !ev.fin || ev.fin <= ev.debut)) { toast('L’heure de fin doit être après l’heure de début.'); return q('.ev-h2').focus(); }
    q('.ev-ok').disabled = true;
    try { await Drive.addEvent(ev); toast(id ? 'Rendez-vous modifié ✓' : 'Rendez-vous ajouté à l’agenda Not’axe ✓'); done(true); }
    catch (e) { toast(e.message, 6000); q('.ev-ok').disabled = false; }
  };
}
async function agendaAuth(box, N) {
  try { await Drive.enableAgenda(); toast('Agenda connecté ✓'); }
  catch (e) { toast(e.message, 6000); }
  agendaCard(box, N);
}

/* ---------- connection badges (home page) ---------- */
function homeBadges() {
  const s = Drive.state, ago = (t) => (t ? when(t) : '');
  let d;
  if (!s.connected) d = ['off', '☁ Google Drive : non connecté', 'Données enregistrées sur cet appareil uniquement'];
  else if (s.status === 'auth') d = ['err', '☁ Google Drive : à reconnecter', 'Session Google expirée : clique pour te reconnecter'];
  else if (s.status === 'error') d = ['err', '☁ Google Drive : erreur', s.error];
  else if (s.status === 'review') d = ['warn', '☁ Google Drive : changements à valider', 'Clique pour ouvrir la fenêtre de validation'];
  else if (s.status === 'offline' || !navigator.onLine) d = ['warn', '☁ Google Drive : hors ligne', `${s.pending} modification(s) en attente`];
  else if (s.status === 'sync') d = ['warn', '☁ Google Drive : synchronisation…', ''];
  else d = [s.pending ? 'warn' : 'ok', `☁ Google Drive : ${s.pending ? s.pending + ' en attente' : 'synchronisé'}${s.last ? ' · ' + ago(s.last) : ''}`, ''];
  const L = Lex.data, e = L?.etat;
  let l;
  if (!L) l = ['off', '⚖ Légifrance (PISTE) : pas encore de données', 'La tâche GitHub quotidienne n’a pas encore enregistré de résultat'];
  else if (e && e.ok === false) l = ['err', '⚖ Légifrance (PISTE) : erreur', e.message || ''];
  else if (e && e.partiel) l = ['warn', `⚖ Légifrance (PISTE) : récupération ${e.verifies}/${e.total}`, e.message || ''];
  else {
    const old = L.maj && (Date.now() - Date.parse(L.maj)) / 86400000 > 3;
    l = [old ? 'warn' : 'ok', `⚖ Légifrance (PISTE) : ${old ? 'vérifié le' : 'à jour'} ${Lex.fr(L.maj)} · ${L.nb} articles`, old ? 'Plus de 3 jours sans vérification : regarder l’onglet Actions de GitHub' : ''];
  }
  return [['drive', ...d], ['lex', ...l]].map(([k, cls, txt, tip]) => `<button class="hb hb-${cls}" data-badge="${k}" title="${esc(tip)}">${esc(txt)}</button>`).join('');
}

/* ---------- home page ---------- */
function trackRecent(dir, sec) {
  try {
    const r = JSON.parse(localStorage.getItem('jcp.recent') || '[]').filter((x) => x.id !== dir.id);
    r.unshift({ id: dir.id, sec: sec.id, t: Date.now() });
    localStorage.setItem('jcp.recent', JSON.stringify(r.slice(0, 40)));
  } catch { /* ignore */ }
}
function when(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date(), hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  return diff === 0 ? `aujourd’hui ${hm}` : diff === 1 ? `hier ${hm}` : diff < 7 ? `il y a ${diff} jours` : d.toLocaleDateString('fr-FR');
}
/* home cards: id, title; order and visibility are chosen per device ("Personnaliser") */
const HOME_CARDS = [
  ['jour', 'Aujourd’hui : rendez-vous et dossiers'], ['todo', 'À faire'], ['echeances', 'Calendrier fiscal de l’étude'], ['agenda', 'Agenda'], ['semaine', 'Tâches des rendez-vous de la semaine'],
  ['calc', 'Calculette express'], ['pins', 'Mes favoris'], ['note', 'Note du moment'],
  ['recent', 'Derniers dossiers consultés'], ['modified', 'Derniers ajouts et modifications'],
  ['controles', 'Derniers contrôles de taxe'], ['incompletes', 'Fiches incomplètes'], ['arevoir', 'Articles modifiés à revoir'], ['anomalies', 'Anomalies fréquentes'],
  ['articles', 'Derniers articles de loi répertoriés'], ['veille', 'Veille Légifrance'], ['valeurs', 'Valeurs à jour'],
  ['avancement', 'Avancement des fiches'], ['activite', 'Activité de la semaine'], ['chiffres', 'En chiffres'], ['nouveautes', 'Nouveautés de la version'],
];
function homeLayout() {
  let l = null; try { l = JSON.parse(localStorage.getItem('jcp.homeLayout') || 'null'); } catch { /* ignore */ }
  const ids = HOME_CARDS.map(([k]) => k);
  if (!Array.isArray(l)) return ids.map((id) => ({ id, on: true }));
  // a card added to Not'axe since the layout was saved takes its place after the card that precedes it in HOME_CARDS
  const out = l.filter((x) => ids.includes(x.id));
  ids.forEach((id, k) => { if (out.some((x) => x.id === id)) return;
    const prev = ids.slice(0, k).reverse().find((p) => out.some((x) => x.id === p)), at = prev ? out.findIndex((x) => x.id === prev) + 1 : 0;
    out.splice(at, 0, { id, on: true }); });
  return out;
}
// the office's tax calendar (Justine, ticket #11); m = months concerned (1-12), all months when absent; j = day of the month
const ECHEANCES = [
  { id: 'tva', lib: 'TVA', j: 11 }, { id: 'dsn', lib: 'DSN', j: 15 }, { id: 'ifu', lib: 'IFU', j: 15 },
  { id: 'ifu-an', lib: 'IFU : déclaration annuelle', j: 1, m: [1], aConfirmer: true, note: 'début janvier : demande la date exacte à Justine' },
  { id: 'etat', lib: 'Enregistrement sur état', j: 19 }, { id: 'crpcen', lib: 'CRPCEN', j: 15, m: [1, 4, 7, 10] },
];
const ECH_DEBUT = new Date(2026, 11, 19); // the calendar started on 19/12/2026
// French public holidays of a year (fixed dates + Easter Monday, Ascension, Whit Monday)
function feries(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1, paques = new Date(y, mo - 1, da);
  const plus = (n) => new Date(paques.getFullYear(), paques.getMonth(), paques.getDate() + n);
  return [new Date(y, 0, 1), plus(1), new Date(y, 4, 1), new Date(y, 4, 8), plus(39), plus(50), new Date(y, 6, 14), new Date(y, 7, 15), new Date(y, 10, 1), new Date(y, 10, 11), new Date(y, 11, 25)]
    .map((x) => x.toDateString());
}
// a deadline on a weekend or a public holiday must be met the working day BEFORE (Justine: otherwise it is late)
function jourOuvreAvant(d) {
  const x = new Date(d);
  while ([0, 6].includes(x.getDay()) || feries(x.getFullYear()).includes(x.toDateString())) x.setDate(x.getDate() - 1);
  return x;
}
// next occurrence of each deadline that is not ticked yet; a missed one stays shown for a week, marked as passed
function prochaines(faits = {}, today = new Date()) {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return ECHEANCES.map((e) => {
    for (let k = -1; k < 14; k++) {
      const prevu = new Date(t0.getFullYear(), t0.getMonth() + k, e.j);
      if (e.m && !e.m.includes(prevu.getMonth() + 1)) continue;
      const cle = `${e.id}:${prevu.getFullYear()}-${String(prevu.getMonth() + 1).padStart(2, '0')}`, d = e.aConfirmer ? prevu : jourOuvreAvant(prevu), dans = Math.round((d - t0) / 864e5);
      if (faits[cle] || dans < (e.aConfirmer ? -31 : -7) || (dans < 0 && d < ECH_DEBUT)) continue; // deadlines before the calendar existed are not reported as missed
      return { ...e, cle, d, prevu, dans, avance: d.getDate() !== prevu.getDate() };
    }
    return null;
  }).filter(Boolean).sort((a, b) => a.d - b.d);
}
// reference values (checked on 16/12/2026); shown with their source
const VALEURS = [
  ['TVA sur les émoluments et honoraires', '20 %', 'CGI, art. 278', 'https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=NUM_ARTICLE&query=278&typePagination=DEFAULT&pageSize=10&page=1'],
  ['Contribution de sécurité immobilière (CSI)', '0,10 % · minimum 15 € (8 € par inscription)', 'CGI, art. 881 K et 881 M', 'https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=NUM_ARTICLE&query=881 K&typePagination=DEFAULT&pageSize=10&page=1'],
  ['Droits de mutation (ancien) — droit départemental', '4,50 % ou 5 % selon le département (5 % possible pour les actes du 1/4/2025 au 31/3/2028) ; 3,80 % dans l’Indre', 'CGI, art. 1594 D ; LF 2025 art. 116', 'https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/fiscalite-locale/fiscalite-indirecte-locale/droits-de-mutation'],
  ['… taxe communale et frais d’assiette', '1,20 % + 2,37 % du droit départemental → total 5,81 % (4,50 %) ou 6,32 % (5 %)', 'CGI, art. 1584 et 1647', 'https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/fiscalite-locale/fiscalite-indirecte-locale/droits-de-mutation'],
  ['Plafond mensuel de la Sécurité sociale 2026', '4 005 €', 'Arrêté du 22/12/2025', 'https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/plafonds-securite-sociale.html'],
  ['Valeur du point (convention du notariat)', '16,06 € depuis le 1er mars 2026', 'Avenant n° 65', ''],
];
const VALEURS_DATE = '16/12/2026';
// rough family of a control message, for "frequent anomalies"
function anomalyKind(t) {
  const x = t.toLowerCase();
  return /tva/.test(x) ? 'TVA' : /csi|sécurité immobilière/.test(x) ? 'CSI' : /publicité foncière|taxe de pf|\bpf\b/.test(x) ? 'Publicité foncière'
    : /sous-total|total|somme|addition/.test(x) ? 'Totaux et sous-totaux' : /quantit/.test(x) ? 'Quantités'
    : /formalit/.test(x) && /manqu|absent|habituel/.test(x) ? 'Formalités manquantes' : /inhabituel/.test(x) ? 'Lignes inhabituelles'
    : /débours|trésor/.test(x) ? 'Débours et trésor' : /base/.test(x) ? 'Base de calcul' : /émolument/.test(x) ? 'Émoluments' : 'Autres';
}
// "card" folders (acts, formalities…) with their tax sheets, for the home page
async function homeData() {
  const all = (await Nodes.all()).filter((n) => !n.deleted);
  const byId = new Map(all.map((n) => [n.id, n]));
  const secDirs = new Map(all.filter((n) => (n.parent === compta.id || n.parent === communCompta.id) && n.kind === 'directory').map((n) => [n.id, SECTIONS.find((s) => s.nom === n.name)]));
  const memo = new Map();
  const cardOf = (n) => {
    if (memo.has(n.id)) return memo.get(n.id);
    let x = n, res = null;
    while (x && x.parent) { if (secDirs.has(x.parent) && x.kind === 'directory') { res = { card: x, sec: secDirs.get(x.parent) }; break; } x = byId.get(x.parent); }
    memo.set(n.id, res); return res;
  };
  const last = new Map();
  for (const n of all) {
    const c = cardOf(n); if (!c || c.sec?.type !== 'multi') continue;
    const t = n.mtime || 0, e = last.get(c.card.id);
    if (!e || t > e.t) last.set(c.card.id, { ...c, t });
  }
  const fiches = new Map(); // card id -> fiche
  for (const c of last.values()) {
    const fn = all.find((n) => n.parent === c.card.id && n.name === FICHE_FILE);
    let f = {}; if (fn) { try { f = JSON.parse(await (await FS.blob(fn)).text()); } catch { /* ignore */ } }
    fiches.set(c.card.id, f); c.fiche = f; c.ficheT = fn?.mtime || 0;
  }
  return { all, byId, secDirs, cardOf, last, fiches };
}
// what is missing in a tax sheet
function missingOf(c) {
  const f = c.fiche || {}, sec = c.sec, out = [];
  if (!sec.cat) return out;
  if (!f.article) out.push('article');
  if (!f.tableau && !(f.numero)) out.push('n° du tarif');
  if (sec.tarif !== false && !(f.bareme?.situations || []).length) out.push('tarif');
  if (sec.tarif === false && !f.base && !f.basePerception) out.push('base');
  if (sec.modeles !== false && !Object.keys(f.modeles || {}).length) out.push('modèle de taxe');
  return out;
}
// the folder an appointment is about: link set when created from a sheet, or folder name in the title
function dossierOfEvent(e, cards) {
  if (e.dossier) { const c = cards.find((x) => x.card.id === e.dossier); if (c) return c; }
  const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const t = ' ' + fold(e.titre) + ' ';
  return cards.filter((c) => fold(c.card.name).length >= 5 && t.includes(' ' + fold(c.card.name) + ' ')).sort((a, b) => b.card.name.length - a.card.name.length)[0] || null;
}

// « Mes favoris » (menu on the left): the sheets marked ☆ Favori (the same list as the home card)
async function viewFavoris() {
  current = 'favoris'; renderNav(); formDirty = false; rerender = () => viewFavoris();
  const pins = [];
  for (const e of await Shared.all('accueil', 'pin:')) { const n = await Nodes.get(e.v.id), sec = SECTIONS.find((x) => x.id === e.v.sec); if (n && !n.deleted && sec) pins.push({ n, sec }); }
  pins.sort((a, b) => a.n.name.localeCompare(b.n.name, 'fr', { sensitivity: 'base' }));
  const rvs = await Renvois.load(), rvPins = (await Shared.all('accueil', 'pinrv:')).map((e) => rvs.find((r) => r.k === e.key.slice(6))).filter(Boolean);
  const favs = (await Shared.all('accueil', 'favpt:')).map((e) => ({ k: e.key.slice(6), c: e.v })).filter((f) => calcBtn(f.c)).sort((a, b) => calcLabel(a.c).localeCompare(calcLabel(b.c), 'fr'));
  $('#main').innerHTML = `<div class="hhead"><h2>⭐ Mes favoris</h2></div>
    ${favs.length ? `<h3 class="grp">🧮 Pré-taxes <span class="muted">(${favs.length})</span></h3>` : ''}
    ${favs.length ? `<div class="list">${favs.map((f) => `<div class="item ptrowfav" data-calc="${esc(f.k)}"><button type="button" class="pstar on" data-unfav="${esc(f.k)}" title="Retirer de Mes favoris">★</button><span class="t">🧮 ${esc(calcLabel(f.c))}</span></div>`).join('')}</div>`
      : ''}
    ${!favs.length && !pins.length && !rvPins.length ? '<p class="muted">Aucun favori : dans Actes, ouvre une catégorie et clique sur l’étoile ☆ à côté d’un acte.</p>' : ''}
    ${pins.length || rvPins.length ? `<h3 class="grp">📜 Actes <span class="muted">(${pins.length + rvPins.length})</span></h3><div class="list">${pins.map((p, i) => `<button class="item" data-i="${i}"><span class="t">${esc(p.n.name)}</span><span class="art">${esc(p.sec.nom)}</span></button>`).join('')}${rvPins.map((r) => `<button class="item" data-rvk="${esc(r.k)}"><span class="t">${esc(r.nom)}</span><span class="art">${r.cible ? '→ ' + esc(r.cible) : ''}</span></button>`).join('')}</div>` : ''}`;
  $('#main').querySelectorAll('[data-rvk]').forEach((b) => (b.onclick = async () => { const r = rvPins.find((x) => x.k === b.dataset.rvk), asec = SECTIONS.find((x) => x.id === 'actes');
    const items = await loadList(await secDir(asec)), t = Renvois.target(r, items); if (t) viewFolder(t.handle, { title: t.name, sec: asec, back: () => viewFavoris() }); else toast('Tarif à choisir : ouvre Actes pour le choisir.'); }));
  $('#main').querySelectorAll('[data-calc]').forEach((b) => (b.onclick = () => { const c = JSON.parse(b.dataset.calc); viewPretaxeActe.from = 'favoris'; viewPretaxeActe(c.acte, undefined, c.preset); }));
  $('#main').querySelectorAll('[data-unfav]').forEach((b) => (b.onclick = async (ev) => { ev.stopPropagation(); await Shared.set('accueil', 'favpt:' + b.dataset.unfav, null); toast('Retirée de Mes favoris'); viewFavoris(); }));
  $('#main').querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { const p = pins[+b.dataset.i]; viewFolder(p.n, { title: p.n.name, sec: p.sec, back: () => viewFavoris() }); }));
}

async function viewHome() {
  current = 'home'; renderNav(); formDirty = false;
  rerender = () => viewHome();
  const N = +(localStorage.getItem('jcp.homeN') || 10);
  const H = await homeData();
  const { byId, last } = H, cards = [...last.values()];
  const modified = [...cards].sort((a, b) => b.t - a.t).slice(0, N);
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('jcp.recent') || '[]'); } catch { /* ignore */ }
  recent = recent.map((r) => ({ card: byId.get(r.id), sec: SECTIONS.find((s) => s.id === r.sec), t: r.t })).filter((r) => r.card && !r.card.deleted && r.sec).slice(0, N);
  // latest legal articles, sheet status, article -> folders
  const arts = [], seenA = new Set(), stc = { a_completer: 0, a_verifier: 0, valide: 0 }, artIndex = new Map();
  for (const c of [...cards].sort((a, b) => b.ficheT - a.ficheT)) {
    const f = c.fiche;
    for (const a of [f.article, ...(f.articlesAutres || [])].filter(Boolean)) {
      if (!seenA.has(a) && arts.length < N) { seenA.add(a); arts.push({ ref: a, ...c, t: c.ficheT, main: a === f.article }); }
      const n = Lex.numOf(a); if (n) { if (!artIndex.has(n)) artIndex.set(n, []); if (!artIndex.get(n).includes(c)) artIndex.get(n).push(c); }
    }
    if (c.sec.cat) stc[statutOf(f)]++;
  }
  const tasks = await Tasks.load(), tg = Tasks.group(tasks);
  const controles = (await Shared.all('controles', 'c:')).map((e) => e.v).sort((a, b) => b.d - a.d);
  const pins = (await Shared.all('accueil', 'pin:')).map((e) => e.v).filter((p) => byId.get(p.id) && !byId.get(p.id).deleted);
  const note = (await Shared.get('accueil', 'note')) || '';
  const echFaits = Object.fromEntries((await Shared.all('accueil', 'ech:')).map((e) => [e.key.slice(4), e.v]));
  const layout = homeLayout().filter((x) => x.on);
  const chip = (c, cls = '') => `<button class="chip ${cls} ${c.sec.kind ? 'k-' + c.sec.kind : ''}" data-c="${c.card.id}" data-s="${c.sec.id}">${esc(c.card.name)}</button>`;
  const row = (x) => `<button class="item hm ${x.sec.kind ? 'k-' + x.sec.kind : ''}" data-c="${x.card.id}" data-s="${x.sec.id}"><span class="t">${esc(x.card.name)}<br><span class="muted sm">${esc(x.sec.nom)}</span></span><span class="muted sm">${when(x.t)}</span></button>`;
  const monday = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); })();
  const ds = Drive.state;

  // to review: changed articles × sheets not yet marked as checked
  const aRevoir = (Lex.data?.changes || []).map((ch) => ({ ch, cs: (artIndex.get(ch.num) || []).filter((c) => (c.fiche.lexVu || {})[ch.num] !== ch.date) })).filter((x) => x.cs.length);
  const incompletes = cards.filter((c) => c.sec.cat).map((c) => ({ c, miss: missingOf(c) })).filter((x) => x.miss.length)
    .sort((a, b) => b.miss.length - a.miss.length || a.c.card.name.localeCompare(b.c.card.name, 'fr'));
  const anomalies = new Map();
  for (const k of controles) for (const m of k.msgs || []) { const t = anomalyKind(m.text); anomalies.set(t, (anomalies.get(t) || 0) + 1); }
  const calcOpts = [];
  for (const c of [...cards].sort((a, b) => a.card.name.localeCompare(b.card.name, 'fr'))) {
    (c.fiche.bareme?.situations || []).forEach((x, i) => { if (['tranches', 'pourcentage', 'fixe', 'fraction'].includes(x.mode) && x.valeur) calcOpts.push({ c, i, x }); });
  }
  const count = (s) => cards.filter((c) => c.sec === s).length;
  const files = H.all.filter((n) => n.kind === 'file' && n.name !== FICHE_FILE && n.name !== NOTES_FILE && H.cardOf(n));
  const seenV = localStorage.getItem('jcp.seenVersion');

  const R = {
    jour: () => `<h3>Aujourd’hui <span class="muted sm">${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></h3><div id="hJour">${Drive.agendaOn() ? '<p class="muted">Chargement de l’agenda…</p>' : '<p class="muted">Connecte l’agenda (carte Agenda) pour voir ici tes rendez-vous du jour et les dossiers concernés.</p>'}</div>
      ${tg.aujourdhui.length || tg.retard.length ? `<p class="muted sm">${tg.retard.length ? `<b class="late">${tg.retard.length} tâche(s) en retard</b> · ` : ''}${tg.aujourdhui.length} tâche(s) pour aujourd’hui</p>` : ''}`,
    todo: () => `<h3>À faire</h3>${taskForm().replace('class="tform"', 'class="tform new"')}${[...tg.retard, ...tg.aujourdhui, ...tg.semaine, ...tg.sansdate.filter((t) => t.prio === 'haute')].slice(0, N).map((t) => taskRow(t)).join('') || '<p class="muted">Rien d’urgent 🎉</p>'}
      <p><button class="sec small" id="toTodo">Toutes les tâches (${tasks.filter((t) => !t.done).length})</button></p>`,
    agenda: () => '',
    echeances: () => `<h3>Calendrier fiscal <span class="muted sm">coche quand c’est fait</span></h3><table class="stats ech">${prochaines(echFaits).map((e) => {
        const quand = e.aConfirmer ? e.d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : e.d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
        return `<tr class="${e.dans < 0 ? 'passee' : e.dans <= 3 ? 'proche' : ''}"><td class="ck"><input type="checkbox" data-ech="${esc(e.cle)}" aria-label="${esc(e.lib)} : fait"></td>
          <td><b>${esc(e.lib)}</b>${e.note ? `<br><span class="muted sm">${esc(e.note)}</span>` : ''}${e.avance ? `<br><span class="muted sm">avancée : le ${e.prevu.getDate()} tombe un week-end ou un jour férié</span>` : ''}</td>
          <td class="r">${quand}<br><span class="sm">${e.aConfirmer ? (e.dans <= 0 ? '<b class="late">à faire ce mois-ci</b>' : '<span class="muted">date à confirmer</span>') : e.dans < 0 ? `<b class="late">dépassée de ${-e.dans} j</b>` : e.dans === 0 ? '<b class="late">aujourd’hui</b>' : e.dans === 1 ? '<b class="late">demain</b>' : `<span class="muted">dans ${e.dans} j</span>`}</span></td></tr>`; }).join('')}</table>`,
    semaine: () => `<h3>Tâches des rendez-vous de la semaine</h3><div id="hSemaine">${Drive.agendaOn() ? '<p class="muted">Chargement…</p>' : '<p class="muted">Nécessite l’agenda.</p>'}</div>`,
    calc: () => `<h3>Calculette express</h3>${calcOpts.length ? `<div class="xcalc"><select id="cxSit">${calcOpts.map((o, k) => `<option value="${k}">${esc(o.c.card.name)}${(o.c.fiche.bareme.situations.length > 1) ? ' — ' + esc(o.x.label.slice(0, 60)) : ''}</option>`).join('')}</select>
        <label class="cxl"><span id="cxLbl">Base</span> <input type="text" id="cxIn" inputmode="decimal" placeholder="ex. 250 000"></label><div id="cxOut" class="cxout"></div></div>`
      : '<p class="muted">Aucune fiche n’a encore de tarif chiffré. Remplis « Tarif à utiliser selon la situation » dans une fiche d’acte pour l’utiliser ici.</p>'}`,
    pins: () => `<h3>⭐ Mes favoris</h3>${pins.length ? `<div class="pins">${pins.map((p) => `<button class="pin" data-c="${esc(p.id)}" data-s="${esc(p.sec)}"><b>${esc(byId.get(p.id).name)}</b><span class="muted sm">${esc(SECTIONS.find((s) => s.id === p.sec)?.nom || '')}</span></button>`).join('')}</div>`
      : '<p class="muted">Ajoute une fiche avec le bouton ☆ Favori en haut de la fiche pour la retrouver ici.</p>'}`,
    note: () => `<h3>Note du moment</h3><textarea id="hNote" rows="5" placeholder="Pense-bête partagé entre tes appareils…">${esc(note)}</textarea><p class="muted sm" id="hNoteSt">Enregistrée automatiquement.</p>`,
    recent: () => `<h3>Derniers dossiers consultés</h3><div class="list">${recent.map(row).join('') || '<p class="muted">Aucun pour l’instant sur cet appareil.</p>'}</div>`,
    modified: () => `<h3>Derniers ajouts et modifications</h3><div class="list">${modified.map(row).join('') || '<p class="muted">Aucun dossier pour l’instant.</p>'}</div>`,
    controles: () => `<h3>Derniers contrôles de taxe</h3><div class="list">${controles.slice(0, N).map((k) => `<button class="item hm" data-ctl="${esc(k.id)}"><span class="t">${esc(k.libelle || 'Projet de taxe')}${k.total != null ? ` <span class="muted sm">${Taxe.eur(k.total)}</span>` : ''}<br>
        <span class="muted sm">${k.card ? esc(k.card.nom) : 'sans acte de référence'} · <span class="c-err">⛔ ${k.n.err}</span> <span class="c-warn">⚠ ${k.n.warn}</span></span></span><span class="muted sm">${when(k.d)}</span></button>`).join('') || '<p class="muted">Aucun contrôle pour l’instant.</p>'}</div>
      <p><button class="sec small" id="toCtl">Contrôler une taxe</button></p>`,
    incompletes: () => `<h3>Fiches incomplètes <span class="muted sm">${incompletes.length}</span></h3><div class="list">${incompletes.slice(0, N).map(({ c, miss }) => `<button class="item hm k-${c.sec.kind}" data-c="${c.card.id}" data-s="${c.sec.id}"><span class="t">${esc(c.card.name)}<br><span class="muted sm">manque : ${esc(miss.join(', '))}</span></span><span class="muted sm">${esc(c.sec.nom)}</span></button>`).join('') || '<p class="muted">Toutes les fiches sont complètes 🎉</p>'}</div>`,
    arevoir: () => `<h3>Articles modifiés à revoir</h3>${aRevoir.length ? aRevoir.slice(0, N).map(({ ch, cs }) => `<div class="lexc"><b>${esc(ch.num)}</b> ${esc(ch.type)} <span class="muted sm">le ${Lex.fr(ch.date)}</span><div>${cs.map((c) => `<span class="rv">${chip(c)}<button class="ghost rvok" data-rc="${c.card.id}" data-rn="${esc(ch.num)}" data-rd="${esc(ch.date)}" title="Marquer comme revu">✓</button></span>`).join('')}</div></div>`).join('')
      : `<p class="muted">${Lex.data?.nb ? 'Aucun article modifié ne touche tes fiches.' : 'La veille Légifrance n’a pas encore de données.'}</p>`}`,
    anomalies: () => `<h3>Anomalies fréquentes <span class="muted sm">sur ${controles.length} contrôle(s)</span></h3>${anomalies.size ? `<table class="stats">${[...anomalies].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r"><b>${v}</b></td></tr>`).join('')}</table>` : '<p class="muted">Pas encore assez de contrôles.</p>'}`,
    articles: () => `<h3>Derniers articles de loi répertoriés</h3><div class="list">${arts.map((a) => { const url = legifranceUrl(a.ref);
        return `<div class="item hm art"><span class="t"><b>${esc(a.ref)}</b> ${url ? `<a class="lf" href="${url}" target="_blank" rel="noopener">Légifrance ↗</a>` : ''}<br>${chip(a, a.main ? 'princ' : '')}</span><span class="muted sm">${when(a.t)}</span></div>`; }).join('') || '<p class="muted">Aucun article répertorié pour l’instant.</p>'}</div>
      <p><button class="sec small" id="toGlos">Voir tout le glossaire</button></p>`,
    veille: () => `<h3>Veille Légifrance</h3>${Lex.data?.nb ? `<p class="muted sm">${Lex.data.nb} articles du tarif (A444) · vérifiés le ${Lex.fr(Lex.data.maj)}</p>
        ${(Lex.data.changes || []).slice(0, N).map((c) => `<div class="lexc"><b>${esc(c.num)}</b> ${esc(c.type)} <span class="muted sm">le ${Lex.fr(c.date)}</span>${(artIndex.get(c.num) || []).map((x) => chip(x)).join('')}</div>`).join('') || '<p class="muted">Aucun changement détecté depuis la mise en place.</p>'}`
      : `<p class="muted">${Lex.data?.etat ? esc(Lex.data.etat.message || 'Récupération en cours.') + ` (${Lex.data.etat.verifies || 0}/${Lex.data.etat.total || '?'} numéros vérifiés)` : 'Pas encore de données.'}</p>`}`,
    valeurs: () => `<h3>Valeurs à jour <span class="muted sm">vérifiées le ${VALEURS_DATE}</span></h3><table class="stats vals">${VALEURS.map(([k, v, src, url]) => `<tr><td>${esc(k)}<br><span class="muted sm">${url ? `<a href="${url}" target="_blank" rel="noopener">${esc(src)} ↗</a>` : esc(src)}</span></td><td class="r"><b>${esc(v)}</b></td></tr>`).join('')}</table>
      <p class="muted sm">Taux de chaque département : tableau officiel de la DGFiP (lien ci-dessus).</p>`,
    avancement: () => `<h3>Avancement des fiches (actes et formalités)</h3><div class="stbar">${STATUTS.map(([k, l]) => `<button class="stb st-${k}" data-stgo="${k}"><b>${stc[k]}</b><span>${l}</span></button>`).join('')}</div>
      <p class="muted sm">Clique sur un statut pour voir les actes concernés.</p>`,
    activite: () => { const wk = (t) => t >= monday;
      const a = [['Dossiers modifiés', cards.filter((c) => wk(c.t)).length], ['Fiches validées', cards.filter((c) => c.fiche.statut === 'valide' && wk(c.ficheT)).length],
        ['Contrôles de taxe', controles.filter((k) => wk(k.d)).length], ['Tâches terminées', tasks.filter((t) => t.done && wk(t.fait || 0)).length], ['Tâches créées', tasks.filter((t) => wk(t.cree || 0)).length]];
      return `<h3>Activité de la semaine <span class="muted sm">depuis lundi</span></h3><div class="acts">${a.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>`; },
    chiffres: () => `<h3>En chiffres</h3><table class="stats">${SECTIONS.filter((s) => s.type === 'multi').map((s) => `<tr><td>${esc(s.nom)}</td><td class="r"><b>${count(s)}</b></td></tr>`).join('')}
      <tr><td>Documents (PDF, Word, Excel…)</td><td class="r"><b>${files.length}</b></td></tr>
      <tr><td>Google Drive</td><td class="r">${ds.connected ? (ds.last ? 'synchro ' + when(ds.last) : 'connecté') : 'non connecté'}${ds.pending ? ` · ${ds.pending} en attente` : ''}</td></tr></table>`,
    nouveautes: () => { const L = self.CHANGELOG || [], cur = L[0];
      return `<h3>Nouveautés ${cur ? `de la version ${esc(cur.v)}` : ''} ${cur && seenV !== cur.v ? '<span class="evtag">nouveau</span>' : ''}</h3>${cur ? `<ul class="news">${cur.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        <details><summary class="muted sm">Versions précédentes</summary>${L.slice(1).map((x) => `<p class="sm"><b>${esc(x.v)}</b> <span class="muted">${new Date(x.d).toLocaleDateString('fr-FR')}</span><br>${x.items.map(esc).join('<br>')}</p>`).join('')}</details>` : ''}`; },
  };

  $('#main').innerHTML = `<div class="hhead"><h2>Accueil</h2><div class="hbadges">${homeBadges()}</div>
      <span class="hctl"><label class="muted sm">Afficher <select id="homeN">${[5, 10, 20].map((v) => `<option ${v === N ? 'selected' : ''}>${v}</option>`).join('')}</select> éléments</label>
      <button class="sec small" id="homeCfg">⚙ Personnaliser</button></span></div>
    <div id="homeCfgBox"></div>
    <div class="hgrid">${layout.map(({ id }) => `<div class="card ${id === 'todo' || id === 'semaine' || id === 'jour' ? 'tasks' : ''}" id="hc-${id}">${R[id]()}</div>`).join('')}</div>`;
  const M = $('#main');
  $('#homeCfg').onclick = () => homeConfig();
  M.querySelectorAll('[data-badge]').forEach((b) => (b.onclick = () => { if (b.dataset.badge === 'drive' && Drive.state.status === 'auth') connectGoogle(); else if (b.dataset.badge === 'drive' && Drive.state.status === 'review') Drive.sync(true); else viewData(); }));
  $('#homeN').onchange = (e) => { localStorage.setItem('jcp.homeN', e.target.value); viewHome(); };
  const on = (sel, f) => { const el = $(sel); if (el) el.onclick = f; };
  on('#toGlos', () => viewGlossaire()); on('#toTodo', () => viewTaches()); on('#toCtl', () => viewControle());
  M.querySelectorAll('[data-stgo]').forEach((b) => (b.onclick = () => { viewMulti.st = b.dataset.stgo; show(SECTIONS[0]); }));
  const bindOpen = (root) => root.querySelectorAll('[data-c]:not(.tdos)').forEach((b) => (b.onclick = () => {
    const card = byId.get(b.dataset.c), sec = SECTIONS.find((s) => s.id === b.dataset.s);
    if (card && sec) viewFolder(card, { title: card.name, sec, back: () => viewHome() });
  }));
  bindOpen(M);
  // tax calendar: ticking a deadline records it (shared between devices) and shows the next one
  M.querySelectorAll('[data-ech]').forEach((c) => (c.onchange = async () => { await Shared.set('accueil', 'ech:' + c.dataset.ech, { fait: Date.now(), par: tkMe() || undefined }); viewHome(); }));
  if ($('#hc-todo')) bindTasks($('#hc-todo'), { redraw: viewHome, open: (id, s) => openDossier(id, s, () => viewHome()) });
  M.querySelectorAll('[data-ctl]').forEach((b) => (b.onclick = () => { const k = controles.find((x) => x.id === b.dataset.ctl); if (k) viewControle({ saved: k, back: () => viewHome() }); }));
  M.querySelectorAll('.rvok').forEach((b) => (b.onclick = async () => {
    const card = byId.get(b.dataset.rc), f = (await readJSON(card, FICHE_FILE)) || {};
    (f.lexVu ||= {})[b.dataset.rn] = b.dataset.rd; await writeFile(card, FICHE_FILE, JSON.stringify(f, null, 2));
    toast(`${card.name} : ${b.dataset.rn} revu ✓`); viewHome();
  }));
  // calculator
  if ($('#cxSit')) {
    const upd = () => {
      const o = calcOpts[+$('#cxSit').value], x = o.x;
      $('#cxLbl').textContent = x.mode === 'fraction' ? 'Émoluments de l’acte principal (€ HT)' : x.mode === 'fixe' ? 'Montant fixe' : 'Base (prix, valeur…) en €';
      $('#cxIn').disabled = x.mode === 'fixe';
      const r = Bareme.compute(x, $('#cxIn').value);
      $('#cxOut').innerHTML = r.ok ? `<div class="cxres"><span>Émolument HT</span><b>${Taxe.eur(r.montant)}</b></div><div class="cxres"><span>TVA 20 %</span><b>${Taxe.eur(Math.round(r.montant * 20) / 100)}</b></div>
        <div class="cxres tot"><span>TTC</span><b>${Taxe.eur(Math.round(r.montant * 120) / 100)}</b></div><p class="muted sm">${esc(r.detail || '')}</p>
        <p><button class="linkbtn" data-c="${o.c.card.id}" data-s="${o.c.sec.id}">Ouvrir la fiche « ${esc(o.c.card.name)} »</button></p>`
        : `<p class="muted sm">${r.err ? esc(r.err) : 'Saisis un montant.'}</p>`;
      bindOpen($('#cxOut'));
    };
    $('#cxSit').onchange = upd; $('#cxIn').oninput = upd; upd();
  }
  // shared note (saved after a short pause)
  if ($('#hNote')) { let tm; $('#hNote').oninput = () => { $('#hNoteSt').textContent = '…'; clearTimeout(tm);
    tm = setTimeout(async () => { await Shared.set('accueil', 'note', $('#hNote').value); $('#hNoteSt').textContent = 'Enregistrée ' + when(Date.now()) + '.'; }, 800); }; }
  if (self.CHANGELOG?.[0] && $('#hc-nouveautes')) localStorage.setItem('jcp.seenVersion', self.CHANGELOG[0].v);
  // agenda-based cards
  const agBox = $('#hc-agenda'), wantJ = $('#hJour') || $('#hSemaine');
  if (!Drive.agendaOn()) { if (agBox) agendaCard(agBox, Math.min(N, 10)); return; }
  if (agBox) agBox.innerHTML = '<h3>Agenda</h3><p class="muted">Chargement…</p>';
  const r = await Drive.events(14);
  if (current !== 'home') return;
  if (agBox) agendaCard(agBox, Math.min(N, 10), r);
  if (!wantJ) return;
  const evs = r.list || [], today = new Date().toDateString(), in7 = Date.now() + 7 * 86400000;
  if (r.needAuth && !r.list) { for (const id of ['#hJour', '#hSemaine']) if ($(id)) $(id).innerHTML = '<p class="muted">Autorise l’accès à l’agenda (carte Agenda) pour afficher ces informations.</p>'; return; }
  const start = (e) => new Date(e.journee ? e.debut + 'T00:00:00' : e.debut);
  if ($('#hJour')) {
    const todays = evs.filter((e) => start(e).toDateString() === today);
    $('#hJour').innerHTML = todays.map((e) => {
      const c = dossierOfEvent(e, cards), open = c ? tasks.filter((t) => !t.done && t.dossier?.id === c.card.id) : [], miss = c ? missingOf(c) : [];
      return `<div class="jev"><div class="jevh"><b>${e.journee ? 'Journée' : start(e).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b> ${esc(e.titre)}${e.lieu ? ` <span class="muted sm">📍 ${esc(e.lieu)}</span>` : ''}</div>
        ${c ? `<div class="jevd">${chip(c)} ${statutBadge(c.fiche)}${miss.length ? ` <span class="muted sm">manque : ${esc(miss.join(', '))}</span>` : ''}${open.length ? ` <span class="due today">${open.length} tâche(s) ouverte(s)</span>` : ''}</div>` : ''}</div>`;
    }).join('') || '<p class="muted">Aucun rendez-vous aujourd’hui.</p>';
    bindOpen($('#hJour'));
  }
  if ($('#hSemaine')) {
    const groups = new Map();
    for (const e of evs.filter((x) => start(x).getTime() <= in7)) {
      const c = dossierOfEvent(e, cards); if (!c) continue;
      if (!groups.has(c.card.id)) groups.set(c.card.id, { c, evs: [] });
      groups.get(c.card.id).evs.push(e);
    }
    const blocks = [...groups.values()].map((g) => ({ ...g, ts: tasks.filter((t) => !t.done && t.dossier?.id === g.c.card.id) }));
    $('#hSemaine').innerHTML = blocks.map((g) => `<div class="wkd"><div class="jevd">${chip(g.c)} <span class="muted sm">${g.evs.map((e) => eventTime(e)).join(' · ')}</span></div>
        ${g.ts.map((t) => taskRow(t, { dossier: true })).join('') || '<p class="muted sm">Aucune tâche pour ce dossier.</p>'}</div>`).join('')
      || '<p class="muted">Aucun rendez-vous de la semaine n’est relié à un dossier. Crée les rendez-vous depuis la fiche du dossier (encadré « À faire »), ou mets le nom du dossier dans l’objet.</p>';
    bindOpen($('#hSemaine'));
    bindTasks($('#hSemaine'), { redraw: viewHome });
  }
}
// choose and order the home cards (saved on this device)
function homeConfig() {
  const box = $('#homeCfgBox');
  if (box.innerHTML) { box.innerHTML = ''; return; }
  let L = homeLayout();
  const draw = () => {
    box.innerHTML = `<div class="card hcfg"><h3>Personnaliser l’accueil <span class="muted sm">(sur cet appareil)</span></h3>
      <div class="hcfgl">${L.map((x, i) => `<div class="hcfgr"><label><input type="checkbox" data-i="${i}" ${x.on ? 'checked' : ''}> ${esc(HOME_CARDS.find(([k]) => k === x.id)[1])}</label>
        <span><button class="ghost" data-up="${i}" ${i ? '' : 'disabled'} title="Monter">↑</button><button class="ghost" data-dn="${i}" ${i < L.length - 1 ? '' : 'disabled'} title="Descendre">↓</button></span></div>`).join('')}</div>
      <div class="row"><button id="hcOk">Appliquer</button><button class="sec" id="hcReset">Ordre par défaut</button><button class="sec" id="hcX">Fermer</button></div></div>`;
    box.querySelectorAll('[data-i]').forEach((c) => (c.onchange = () => { L[+c.dataset.i].on = c.checked; }));
    box.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const i = +b.dataset.up; [L[i - 1], L[i]] = [L[i], L[i - 1]]; draw(); }));
    box.querySelectorAll('[data-dn]').forEach((b) => (b.onclick = () => { const i = +b.dataset.dn; [L[i + 1], L[i]] = [L[i], L[i + 1]]; draw(); }));
    $('#hcOk').onclick = () => { localStorage.setItem('jcp.homeLayout', JSON.stringify(L)); viewHome(); };
    $('#hcReset').onclick = () => { localStorage.removeItem('jcp.homeLayout'); viewHome(); };
    $('#hcX').onclick = () => { box.innerHTML = ''; };
  };
  draw();
}

/* ---------- glossary of legal articles ---------- */
function legifranceUrl(ref) {
  // "C. com., art. A. 444-118" -> A444-118 ; "CGI, art. 683" -> 683
  const m = ref.match(/art\.\s*(.+)$/); if (!m) return null;
  const num = m[1].replace(/^([ALRD])\.\s*/, '$1').replace(/\s*-\s*/g, '-').trim();
  return 'https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=NUM_ARTICLE&query=' + encodeURIComponent(num) + '&typePagination=DEFAULT&pageSize=10&page=1';
}
const CODE_NAMES = { 'C. com.': 'Code de commerce', 'CGI': 'Code général des impôts', 'C. civ.': 'Code civil', 'C. trav.': 'Code du travail', 'CSS': 'Code de la sécurité sociale' };
async function viewGlossaire() {
  current = 'glossaire'; renderNav(); formDirty = false;
  rerender = () => viewGlossaire();
  const q0 = viewGlossaire.q || '';
  if (!$('#glist')) $('#main').innerHTML = '<p class="muted">Chargement…</p>';
  const arts = new Map(); // ref -> { ref, code, principal: [], cite: [] }
  let folders = 0;
  for (const sec of SECTIONS.filter((s) => s.type === 'multi')) {
    const sd = await secDir(sec);
    for (const d of (await entries(sd)).filter((x) => x.kind === 'directory')) {
      const f = await readJSON(d, FICHE_FILE); if (!f) continue;
      const add = (ref, kind) => {
        if (!ref) return;
        const e = arts.get(ref) || { ref, code: (ref.match(/^(.+?),\s*art\./) || [])[1] || '', principal: [], cite: [] };
        e[kind].push({ d, sec }); arts.set(ref, e);
      };
      if (f.article || f.articlesAutres?.length) folders++;
      add(f.article, 'principal'); (f.articlesAutres || []).forEach((r) => add(r, 'cite'));
      if (f.article && (f.tableau || f.numero)) { const e = arts.get(f.article); (e.tab ||= new Set()).add(f.tableau || `Tableau 5, n° ${f.numero}`); }
    }
  }
  const coll = new Intl.Collator('fr', { numeric: true });
  const order = ['C. com.', 'CGI', 'C. civ.'];
  const groups = [...new Set([...arts.values()].map((e) => e.code))].sort((a, b) => ((order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) || coll.compare(a, b));
  const list = [...arts.values()];
  $('#main').innerHTML = `<h2>Glossaire des articles <span class="muted">(${arts.size})</span></h2>
    <div class="card"><div class="row"><input type="search" id="gq" class="grow" placeholder="Filtrer : numéro d’article, code, nom d’acte…"><button class="sec" id="gpdf">🖨 Exporter en PDF</button></div>
      <p class="muted" style="margin:8px 0 0">Articles de loi lus dans les PDF (ou saisis dans les fiches) de ${folders} dossier(s). Pour chaque article : les actes et formalités qui le citent, et un lien vers Légifrance.</p>
      <p class="muted" style="margin:6px 0 0"><span class="chip princ legend">article principal</span> <span class="chip legend">article simplement cité</span></p></div>
    <div id="glist"></div>`;
  $('#gq').value = q0;
  const chip = (x, main) => `<button class="chip ${main ? 'princ' : ''}" data-d="${x.d.id}" title="${esc(x.sec.nom)}${main ? ' — article principal' : ' — article cité'}">${esc(x.d.name)}</button>`;
  const draw = () => {
    viewGlossaire.q = $('#gq').value;
    const q = Search.fold($('#gq').value.trim());
    const ok = (e) => !q || Search.fold(e.ref + ' ' + (CODE_NAMES[e.code] || '') + ' ' + [...e.principal, ...e.cite].map((x) => x.d.name).join(' ')).includes(q);
    $('#glist').innerHTML = groups.map((g) => {
      const items = list.filter((e) => e.code === g && ok(e)).sort((a, b) => coll.compare(a.ref, b.ref));
      if (!items.length) return '';
      return `<h3 class="grp">${esc(CODE_NAMES[g] || g || 'Sans code précisé')} <span class="muted">(${items.length})</span></h3><div class="list">${items.map((e) => {
        const url = legifranceUrl(e.ref), n = e.principal.length + e.cite.length;
        return `<div class="item gl"><div class="gh"><b>${esc(e.ref)}</b>${e.tab ? `<span class="tabref">${[...e.tab].map(esc).join(' · ')}</span>` : ''}${url ? `<a class="lf" href="${url}" target="_blank" rel="noopener">Légifrance ↗</a>` : ''}<span class="muted">${n} dossier${n > 1 ? 's' : ''}</span></div>
          <div class="chips">${e.principal.map((x) => chip(x, true)).join('')}${e.cite.map((x) => chip(x, false)).join('')}</div>
          ${(() => { const a = Lex.get(e.ref), c = Lex.changeOf(e.ref); return (c ? `<p class="lexchg">⚠ ${esc(c.type)} sur Légifrance (détecté le ${Lex.fr(c.date)})</p>` : '') + (a ? `<details class="lextxt"><summary>📖 Texte${a.debut ? ` (en vigueur depuis le ${Lex.fr(a.debut)})` : ''}</summary><div class="lext">${esc(a.text)}</div></details>` : ''); })()}</div>`;
      }).join('')}</div>`;
    }).join('') || `<div class="card"><p>${arts.size ? 'Aucun article ne correspond.' : 'Aucun article répertorié pour l’instant.'}</p>${arts.size ? '' : '<p class="muted">Les articles sont lus automatiquement dans les PDF des actes et formalités, après leur indexation (quelques minutes après l’import).</p>'}</div>`;
    $('#glist').querySelectorAll('.chip').forEach((b) => (b.onclick = () => {
      const x = list.flatMap((e) => [...e.principal, ...e.cite]).find((y) => y.d.id === b.dataset.d);
      viewFolder(x.d, { title: x.d.name, sec: x.sec, back: () => viewGlossaire() });
    }));
  };
  $('#gq').oninput = draw; draw();
  $('#gpdf').onclick = () => {
    const fill = printPage('Glossaire des articles'); if (!fill) return;
    const q = Search.fold($('#gq').value.trim());
    const ok = (e) => !q || Search.fold(e.ref + ' ' + (CODE_NAMES[e.code] || '') + ' ' + [...e.principal, ...e.cite].map((x) => x.d.name).join(' ')).includes(q);
    fill(`<h1>Glossaire des articles</h1><p class="meta">${q ? `Filtre : « ${esc($('#gq').value)} » · ` : ''}${list.filter(ok).length} article(s)</p>` + groups.map((g) => {
      const items = list.filter((e) => e.code === g && ok(e)).sort((a, b) => coll.compare(a.ref, b.ref));
      return items.length ? `<h2>${esc(CODE_NAMES[g] || g || 'Sans code précisé')}</h2><table>${items.map((e) => `<tr><td style="width:34%"><b>${esc(e.ref)}</b></td>
        <td>${e.principal.map((x) => `<b>${esc(x.d.name)}</b>`).concat(e.cite.map((x) => esc(x.d.name))).join(' · ')}</td></tr>`).join('')}</table>` : '';
    }).join('') + '<p class="muted">En gras : actes dont c’est l’article principal.</p>');
  };
}

/* ---------- global search ---------- */
async function viewSearch(q) {
  current = 'search'; renderNav(); formDirty = false;
  rerender = () => viewSearch(q);
  $('#nav').classList.remove('open');
  if ($('#gs').value.trim() !== q) $('#gs').value = q;
  const hits = await Search.run(q, { sections: SECTIONS, comptaId: [compta.id, communCompta.id], ficheFile: FICHE_FILE, notesFile: NOTES_FILE, modelesDir: MODELES });
  if ($('#gs').value.trim() !== q) return; // a newer search is on its way
  const icon = { dossier: '📁', rubrique: '🗂', fichier: '📄' };
  const groups = SECTIONS.map((s) => [s, hits.filter((h) => h.sec === s)]).filter(([, l]) => l.length);
  $('#main').innerHTML = `<h2>Recherche : « ${esc(q)} » <span class="muted">(${hits.length} résultat${hits.length > 1 ? 's' : ''})</span></h2>
    <p class="muted" id="idxInfo">${Search.idx.total ? `Indexation du contenu des fichiers : ${Search.idx.done}/${Search.idx.total}…` : ''}</p>
    ${groups.map(([s, l]) => `<h3 class="grp">${esc(s.nom)} <span class="muted">(${l.length})</span></h3><div class="list">${l.slice(0, 60).map((h) => `
      <button class="item res" data-h="${hits.indexOf(h)}"><span class="n">${icon[h.type]}</span><span class="t"><b>${Search.highlight(h.node.name, q, esc)}</b>
      ${h.type === 'fichier' && h.card ? `<span class="muted"> · ${esc(h.card.name)}</span>` : ''}${h.snip ? `<br><span class="snip">${Search.snippet(h.snip, esc)}</span>` : ''}</span></button>`).join('')}
      ${l.length > 60 ? `<p class="muted">… et ${l.length - 60} autres : précise ta recherche.</p>` : ''}</div>`).join('')
    || '<div class="card"><p>Aucun résultat.</p><p class="muted">La recherche porte sur les noms des dossiers et fichiers, les fiches de taxation, les commentaires, les modèles de taxe et le contenu des fichiers (PDF, Word, Excel).</p></div>'}`;
  $('#main').querySelectorAll('[data-h]').forEach((b) => (b.onclick = async () => {
    const h = hits[+b.dataset.h], back = () => viewSearch(q);
    if (h.type === 'rubrique') return show(h.sec);
    if (h.type === 'dossier') return viewFolder(h.node, { title: h.node.name, sec: h.sec, back });
    if (h.card) { viewFolder(h.card, { title: h.card.name, sec: h.sec, back }); }
    openFile(h.node);
  }));
}

/* ---------- free-file sections ---------- */
async function viewFiles(sec, dir) {
  rerender = () => viewFiles(sec, dir);
  const files = (await entries(dir)).filter((h) => h.kind === 'file');
  $('#main').innerHTML = `<h2>${esc(sec.nom)}</h2><div class="card">
    ${files.map((h, i) => `<div class="file"><a data-o="${i}">📄 ${esc(h.name)}</a>${h.hasBlob === false ? '<span class="muted">☁</span>' : ''}<button class="ghost del" data-d="${i}" title="Supprimer">🗑</button></div>`).join('') || '<p class="muted">Aucun fichier pour l’instant.</p>'}
    <p><label class="btn sec">Ajouter des fichiers (Excel, Word, PDF…)<input type="file" id="add" multiple hidden></label></p></div>`;
  $('#main').querySelectorAll('[data-o]').forEach((a) => (a.onclick = () => openFile(files[+a.dataset.o])));
  $('#main').querySelectorAll('[data-d]').forEach((b) => (b.onclick = async () => {
    const h = files[+b.dataset.d];
    if (confirm(`Supprimer « ${h.name} » ?`)) { await FS.remove(h); viewFiles(sec, dir); }
  }));
  $('#add').onchange = async (e) => { await addFiles(dir, [...e.target.files]); viewFiles(sec, dir); };
}

/* ---------- data: Google Drive connection and import of an existing folder ---------- */
function syncInfo(s) {
  if (!s.connected) return '<p>Non connecté. Tes données sont enregistrées sur cet appareil uniquement.</p>';
  const st = { ok: '✓ À jour', sync: '⟳ ' + (s.progress || 'Synchronisation…'), offline: '⚡ Hors ligne : les modifications partiront au retour du réseau',
    auth: '🔑 Session Google expirée : clique sur « Reconnecter »', error: '⚠ ' + esc(s.error), idle: '—',
    review: '⚖ Des changements attendent ta validation : clique sur « Synchroniser maintenant »' }[s.status] || '—';
  return `<p><b>Connecté</b> au dossier <i>Mon Drive › ${esc(ROOT_NAME)}</i>.</p>
    <p>${st}</p><p class="muted">Dernière synchro : ${s.last ? fmtTime(s.last) : 'jamais'} · Modifications en attente : ${s.pending}</p>`;
}
async function viewData() {
  current = 'data'; renderNav(); rerender = null; formDirty = false;
  await kvSet('welcomeDone', true);
  const s = Drive.state;
  let usage = '';
  try { const e = await navigator.storage.estimate(); usage = `Espace utilisé sur cet appareil : ${fmtSize(e.usage || 0)}`; } catch { /* ignore */ }
  const oldFolder = await kvGet('root');
  $('#main').innerHTML = `<h2>Google Drive et import</h2>
    <div class="card"><h3>Synchronisation Google Drive</h3>
      <p class="muted">L’application fonctionne sans connexion : tout est enregistré sur cet appareil. Dès que tu es en ligne et connectée,
      les modifications sont envoyées dans Google Drive et celles faites sur tes autres appareils (PC du cabinet, ordinateur, téléphone) sont récupérées.</p>
      <div id="syncInfo">${syncInfo(s)}</div>
      <div class="row">${s.connected
        ? `<button id="syncNow">Synchroniser maintenant</button>${s.status === 'auth' ? '<button id="conn">Reconnecter Google</button>' : ''}<button class="sec" id="disc">Déconnecter / changer de compte</button>`
        : `<button id="conn">Se connecter à Google Drive</button>`}</div>
      <div class="rvset"><label for="rvMode">Avant chaque synchronisation, me montrer</label>
        <select id="rvMode">${[['entrant', 'les changements venant des autres appareils et les conflits (recommandé)'], ['tout', 'tous les changements, y compris ceux faits ici'], ['jamais', 'rien : tout synchroniser automatiquement']]
          .map(([v, l]) => `<option value="${v}" ${(localStorage.getItem('jcp.review') || 'entrant') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <p class="muted sm">Une fenêtre liste alors chaque changement (ajout, modification, renommage, suppression) : tu peux l’accepter ou le refuser, comparer les versions, et choisir quoi garder en cas de conflit. La liste des tâches, la note et les épingles de l’accueil sont fusionnées automatiquement.</p></div>
      ${s.connected ? '' : '<p class="muted">Google te proposera de choisir le compte : tu peux en ajouter un autre que celui du navigateur (« Utiliser un autre compte »).</p>'}
      <details style="margin-top:12px"><summary class="muted">Réglage technique : identifiant client Google</summary>
        <p class="muted">Inutile en temps normal : l’application le connaît déjà. Laisse vide pour utiliser celui par défaut.</p>
        <div class="row"><input type="text" id="cid" class="grow" placeholder="xxxxxxxx.apps.googleusercontent.com" value="${esc(localStorage.getItem('jcp.clientId') || '')}"><button class="sec" id="cidSave">Enregistrer</button></div>
      </details></div>
    <div class="card"><h3>Légifrance</h3>${Lex.data?.nb
      ? `<p>✓ ${Lex.data.nb} articles du tarif des notaires (Code de commerce, A444) téléchargés depuis l’API officielle. Dernière vérification : <b>${Lex.fr(Lex.data.maj)}</b>.</p>
         <p class="muted">Une tâche GitHub les vérifie chaque lundi. Quand un article change, la fiche des actes concernés affiche une alerte, et l’accueil le signale.</p>`
      : `<p>Les textes des articles ne sont pas encore disponibles.</p><p class="muted">Ils sont récupérés chaque semaine sur l’API officielle de Légifrance par une tâche GitHub, une fois les identifiants PISTE enregistrés dans les secrets du dépôt (voir README).</p>`}</div>
    <div class="card"><h3>Importer un dossier existant</h3>
      <p class="muted">${oldFolder ? '<b>Tu utilisais un dossier sur l’ordinateur avec l’ancienne version.</b> ' : ''}Sélectionne le dossier qui contient
      <i>Comptabilité</i> (et <i>Ressources humaines</i>) : tout son contenu est copié dans l’application, puis envoyé dans Google Drive. Les fichiers déjà présents et identiques sont ignorés.</p>
      <label class="btn sec">Choisir le dossier à importer<input type="file" id="impDir" webkitdirectory multiple hidden></label></div>
    <p class="muted">${usage}</p>`;
  if ($('#conn')) $('#conn').onclick = () => connectGoogle(!Drive.state.connected);
  if ($('#syncNow')) $('#syncNow').onclick = () => Drive.sync(true);
  if ($('#rvMode')) $('#rvMode').onchange = (e) => { localStorage.setItem('jcp.review', e.target.value); toast('Réglage enregistré ✓'); };
  if ($('#disc')) $('#disc').onclick = async () => { if (confirm('Déconnecter Google Drive ? Tes données restent sur cet appareil.')) { await Drive.disconnect(); viewData(); } };
  $('#cidSave').onclick = () => {
    const raw = $('#cid').value.trim(), id = Drive.setClientId(raw);
    $('#cid').value = localStorage.getItem('jcp.clientId') || '';
    toast(raw && !id ? 'Identifiant non valide : il doit finir par .apps.googleusercontent.com' : id ? 'Identifiant enregistré ✓' : 'Identifiant par défaut de l’application ✓', 4000);
  };
  $('#impDir').onchange = (e) => importTree([...e.target.files]);
}
async function importTree(files) {
  const list = files.filter((f) => f.webkitRelativePath && !/(^|\/)(\.|desktop\.ini$|thumbs\.db$|~\$)/i.test(f.webkitRelativePath));
  if (!list.length) return toast('Aucun fichier trouvé dans ce dossier.');
  const keepTop = (p) => /^(Comptabilité|Ressources humaines)$/i.test(p.normalize('NFC'));
  if (!confirm(`Importer ${list.length} fichier(s) dans l’application ?`)) return;
  let added = 0, skipped = 0; const fails = [];
  for (let i = 0; i < list.length; i++) {
    toast(`Import… ${i + 1}/${list.length}`, 0);
    const f = list[i];
    try {
    const parts = f.webkitRelativePath.split('/');
    if (!keepTop(parts[0])) parts.shift();
    const name = parts.pop();
    let dir = root;
    for (const p of parts) dir = await sub(dir, p);
    const ex = await FS.find(dir, name);
    if (ex && ex.kind === 'file' && ex.size === f.size) { skipped++; continue; }
    await FS.write(dir, name, await memCopy(f), f.type); added++;
    } catch (e) { console.warn(e); fails.push(f.webkitRelativePath); }
  }
  await kvDel('root');
  toast(`${added} fichier(s) importé(s)${skipped ? `, ${skipped} déjà présent(s)` : ''} ✓`, 5000);
  show(SECTIONS[0]); reportFailures(fails, 'fichier(s)'); setTimeout(Search.indexPdfs, 2000);
}

async function viewPaie() { current = 'paie'; renderNav(); rerender = null; formDirty = false; Paie.view($('#main'), esc); }

/* ---------- back gesture / back button: go to the previous screen instead of leaving the app ----------
   Each screen function is wrapped: opening a screen adds a browser history entry; redrawing the same
   screen (after a sync, a save…) replaces it. A screen opened from inside another one (show → list) is
   recorded once. "Back" closes the menu or a panel first, and asks before leaving unsaved changes. */
const AppHistory = (() => {
  const stack = []; let cur = -1, depth = 0, restoring = false;
  const KEYS = {
    viewHome: () => 'home', viewTaches: () => 'taches', viewTickets: () => 'tickets', viewTicket: (id) => 'ticket:' + (id || 'new'),
    viewGlossaire: () => 'glossaire', viewData: () => 'data', viewPaie: () => 'paie', viewSearch: (q) => 'search:' + q,
    viewControle: (o = {}) => 'controle:' + (o.card?.id || o.saved?.id || ''), show: (sec) => 'sec:' + sec.id,
    viewMulti: (sec, dir) => 'multi:' + sec.id + ':' + dir?.id, viewFiles: (sec, dir) => 'files:' + sec.id + ':' + dir?.id,
    viewFolder: (dir) => 'folder:' + dir?.id,
    viewPretaxe: () => 'pretaxe', viewPretaxeActe: (a, id) => 'pretaxe:' + a + ':' + (id || 'new'),
    viewBackoffice: () => 'backoffice', viewParametres: (o) => 'parametres:' + (o || 'general'),
  };
  /* address of a screen, after the # of the URL: copied and pasted, it opens the same place (on any device) */
  const enc = encodeURIComponent;
  async function rel(dir) { // folder names below the section folder, e.g. "/Vente dans l’ancien"
    const names = [];
    for (let n = dir; n && n.parent && n.parent !== compta.id && n.parent !== communCompta.id; n = await Nodes.get(n.parent)) names.unshift(n.name);
    return names.length ? '/' + names.map(enc).join('/') : '';
  }
  async function hashOf(name, args) {
    const [a, b] = args;
    switch (name) {
      case 'viewHome': return 'accueil';
      case 'viewTaches': return 'taches';
      case 'viewTickets': return 'tickets';
      case 'viewTicket': return a ? 'ticket/' + enc(a) : 'tickets';
      case 'viewGlossaire': return 'glossaire';
      case 'viewData': return 'donnees';
      case 'viewPaie': return 'paie';
      case 'viewSearch': return 'recherche/' + enc(a || '');
      case 'viewControle': return 'controle';
      case 'viewPretaxe': return 'pretaxe';
      case 'viewBackoffice': return 'backoffice';
      case 'viewParametres': return 'parametres' + (a && a !== 'general' ? '/' + enc(a) : '');
      case 'viewPretaxeActe': return 'pretaxe/' + enc(a) + (b ? '/' + enc(b) : '');
      case 'show': return a.id;
      case 'viewMulti': case 'viewFiles': return a.id + (b ? await rel(b) : '');
      case 'viewFolder': return b?.sec ? (b.flat ? b.sec.id : 'fiche/' + b.sec.id + await rel(a)) : 'accueil';
      default: return '';
    }
  }
  function setHash(e, idx) {
    hashOf(e.name, e.args).then((h) => { e.hash = h; if (cur === idx && stack[idx] === e && h) { lastHash = h; history.replaceState({ nx: idx }, '', '#' + h); } }).catch(() => {});
  }
  let lastHash = '', fromHash = false;
  function record(name, args) {
    if (restoring) return;
    const key = KEYS[name](...args), e = { name, args, key };
    if (cur >= 0 && stack[cur].key === key) { stack[cur] = e; setHash(e, cur); return; } // same screen redrawn
    if (cur >= 0 && stack[cur].key === 'ticket:new' && key.startsWith('ticket:')) { stack[cur] = e; history.replaceState({ nx: cur }, ''); return; } // new ticket just created
    stack.splice(cur + 1); stack.push(e); cur = stack.length - 1;
    // the browser already added an entry for an address pasted in the tab: take it over instead of adding another
    if (cur === 0 || fromHash) history.replaceState({ nx: cur }, ''); else history.pushState({ nx: cur }, '');
    fromHash = false;
    setHash(e, cur);
  }
  function wrap(name) {
    const fn = window[name];
    window[name] = function (...args) {
      if (depth === 0) record(name, args);
      depth++;
      let r; try { r = fn.apply(this, args); } finally { if (!(r && r.then)) depth--; }
      if (r && r.then) return r.finally(() => { depth--; });
      return r;
    };
  }
  // an open menu or panel takes one "back"
  function overlay() { history.pushState({ nx: cur, overlay: true }, ''); }
  function closeOverlays() {
    let closed = false;
    if ($('#nav').classList.contains('open')) { $('#nav').classList.remove('open'); closed = true; }
    const cfg = $('#homeCfgBox'); if (cfg && cfg.innerHTML) { cfg.innerHTML = ''; closed = true; }
    return closed;
  }
  addEventListener('popstate', async (ev) => {
    if (document.querySelector('.rvmodal')) { history.pushState({ nx: cur }, ''); return; } // sync window: choose first
    const target = ev.state?.nx;
    if (closeOverlays() || target == null || target === cur) return;
    if (formDirty && !confirm('Des modifications ne sont pas enregistrées. Les abandonner ?')) { history.pushState({ nx: cur }, ''); return; }
    formDirty = false;
    const e = stack[target]; if (!e) return;
    cur = target; restoring = true; depth++;
    try { await window[e.name](...e.args); } finally { restoring = false; depth--; }
    if (e.hash) { lastHash = e.hash; history.replaceState({ nx: cur }, '', '#' + e.hash); }
  });
  // an address typed or pasted in the same tab
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== lastHash && leave()) { fromHash = true; route(h); } });

  /* opens the screen of an address "#…" */
  async function route(h) {
    const parts = String(h || '').replace(/^#/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    const [p0, p1, p2] = parts, secOf = (id) => SECTIONS.find((x) => x.id === id);
    const walk = async (sec, names) => { // folder by its names below the section folder
      let d = await secDir(sec);
      for (const n of names.filter(Boolean)) { const x = await FS.find(d, n); if (!x || x.kind !== 'directory') return null; d = x; }
      return d;
    };
    const lost = (where) => { toast('Emplacement introuvable : ' + where, 5000); };
    switch (p0) {
      case '': case 'accueil': return viewHome();
      case 'taches': return viewTaches();
      case 'tickets': return viewTickets();
      case 'ticket': if (p1 && await Tickets.get(p1)) return viewTicket(p1); lost('ticket'); return viewTickets();
      case 'glossaire': return viewGlossaire();
      case 'donnees': return viewData();
      case 'paie': return viewPaie();
      case 'backoffice': return viewBackoffice();
      case 'parametres': return viewParametres(['general', 'modeles', 'debours', 'forfaits'].includes(p1) ? p1 : 'general');
      case 'recherche': return p1 ? viewSearch(p1) : viewHome();
      case 'controle': return viewControle();
      case 'pretaxe':
        if (p1 && PT.ACTES[p1]) { if (p2 && !(await Shared.get('pretaxes', 'p:' + p2))) { lost('pré-taxe'); return viewPretaxeActe(p1); } return viewPretaxeActe(p1, p2 || undefined); }
        return viewPretaxe();
      case 'fiche': {
        const sec = secOf(p1); if (!sec) { lost(h); return viewHome(); }
        const d = await walk(sec, parts.slice(2));
        if (!d || !parts.slice(2).filter(Boolean).length) { lost(parts.slice(2).join(' › ')); return show(sec); }
        const parent = await Nodes.get(d.parent);
        return viewFolder(d, { title: d.name, sec, back: () => (sec.type === 'multi' ? viewMulti(sec, parent) : show(sec)) });
      }
      default: {
        const sec = secOf(p0); if (!sec) { lost(h); return viewHome(); }
        if (parts.length < 2) return show(sec);
        const d = await walk(sec, parts.slice(1)); if (!d) { lost(parts.slice(1).join(' › ')); return show(sec); }
        return sec.type === 'files' ? viewFiles(sec, d) : viewMulti(sec, d);
      }
    }
  }
  return { wrap, overlay, route, init() { Object.keys(KEYS).forEach(wrap); } };
})();
AppHistory.init();

boot().catch((e) => { console.error(e); $('#main').innerHTML = `<div class="card"><h3>Erreur au démarrage</h3><p>${esc(e.message)}</p></div>`; });
