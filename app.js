/* Not'axe
 * Data (PDF, notes, tax sheets) is kept on the device (IndexedDB, works offline)
 * and synced with a "Not'axe" folder in Google Drive (drive.js).
 * Nothing is sent to GitHub. */
'use strict';

const SECTIONS = [
  { id: 'actes', nom: 'Actes', type: 'multi', cat: 'Actes' },
  { id: 'formalites', nom: 'Formalités', type: 'multi', cat: 'Formalités' },
  { id: 'dg', nom: 'Dispositions générales', type: 'flat' },
  { id: 'reglements', nom: 'Règlements', type: 'flat' },
  { id: 'modif2018', nom: 'Modifications règlements 2018', type: 'flat' },
  { id: 'deonto', nom: 'Code de déontologie', type: 'flat' },
  { id: 'circulaires', nom: 'Circulaires', type: 'multi' },
  { id: 'docs', nom: 'Documents créés', type: 'files' },
  { id: 'cloture', nom: 'Clôture annuelle et DAP', type: 'files' },
];
const NOTES_FILE = 'Commentaires-Observations.md';
const FICHE_FILE = 'fiche.json';
const MODELES = 'Modèles de taxe';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let root = null;        // root node ("Not'axe")
let compta = null;      // root/Comptabilité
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
  root = await FS.root();
  compta = await sub(root, 'Comptabilité');
  await sub(root, 'Ressources humaines');
  for (const s of SECTIONS) await sub(compta, s.nom);
  Drive.on(renderStatus);
  Drive.onRemoteChange(() => { setTimeout(Search.indexPdfs, 1500);
    if (rerender && !formDirty) rerender();
    else toast('Nouvelles données reçues de Google Drive (enregistre pour les voir).', 4000);
  });
  $('#status').onclick = statusClick;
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
  Drive.sync();
}
async function connectGoogle(chooseAccount = false) {
  if (!Drive.clientId()) { viewData(); return toast('Renseigne d’abord l’identifiant client Google.', 4000); }
  try { await Drive.connect(chooseAccount === true); toast('Google Drive connecté ✓'); if (rerender) rerender(); }
  catch (e) { toast(e.message, 6000); }
}

/* ---------- navigation ---------- */
function renderNav() {
  $('#nav').innerHTML = `<button id="home" class="${current === 'home' ? 'on' : ''}">🏠 Accueil</button><h2>Comptabilité</h2>` +
    SECTIONS.map((s) => `<button data-id="${s.id}" class="${current?.id === s.id ? 'on' : ''}">${esc(s.nom)}</button>`).join('') +
    `<button id="glos" class="${current === 'glossaire' ? 'on' : ''}">Glossaire des articles</button>` +
    `<h2>Ressources humaines</h2><button id="paie" class="${current === 'paie' ? 'on' : ''}">Simulateur de fiche de paie</button>
     <h2>Données</h2><button id="data" class="${current === 'data' ? 'on' : ''}">Google Drive et import</button>
     <p class="version">${esc(versionText())}</p>`;
  $('#nav').querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { if (leave()) { show(SECTIONS.find((s) => s.id === b.dataset.id)); $('#nav').classList.remove('open'); } }));
  $('#home').onclick = () => { if (leave()) { viewHome(); $('#nav').classList.remove('open'); } };
  $('#glos').onclick = () => { if (leave()) { viewGlossaire(); $('#nav').classList.remove('open'); } };
  $('#data').onclick = () => { if (leave()) { viewData(); $('#nav').classList.remove('open'); } };
  $('#paie').onclick = () => { if (leave()) { current = 'paie'; renderNav(); rerender = null; Paie.view($('#main'), esc); $('#nav').classList.remove('open'); } };
}
$('#menuBtn').onclick = () => $('#nav').classList.toggle('open');
function leave() {
  if (formDirty && !confirm('Tes notes ne sont pas enregistrées. Quitter quand même ?')) return false;
  formDirty = false; return true;
}
addEventListener('beforeunload', (e) => { if (formDirty) { e.preventDefault(); e.returnValue = ''; } });

async function show(sec) {
  current = sec; renderNav();
  const dir = await sub(compta, sec.nom);
  if (sec.type === 'multi') return viewMulti(sec, dir);
  if (sec.type === 'flat') return viewFolder(dir, { title: sec.nom, sec, flat: true });
  return viewFiles(sec, dir);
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
  const items = await loadList(dir);
  const intro = sec.cat ? 'Importe les PDF : le nom de chaque dossier est lu automatiquement dans le titre du PDF.' : 'Importe les PDF : un dossier est créé pour chacun, nommé d’après le fichier.';
  $('#main').innerHTML = `<h2>${esc(sec.nom)} <span class="muted">(${items.length})</span></h2>
    <div class="card"><div class="row">
      <input type="search" id="q" class="grow" placeholder="Rechercher un acte, un mot des notes, un tarif…">
      <label class="btn">Importer des PDF<input type="file" id="imp" accept="application/pdf" multiple hidden></label>
      <button class="sec" id="newf">Nouveau dossier</button></div>
      <p class="muted" style="margin:8px 0 0">${intro}</p></div>
    <div class="list" id="lst"></div>`;
  $('#q').value = q0;
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const f = items.filter((i) => !q || i.name.toLowerCase().includes(q) || JSON.stringify(i.fiche).toLowerCase().includes(q));
    $('#lst').innerHTML = f.map((i) => `<button class="item" data-k="${items.indexOf(i)}"><span class="n">${esc(i.fiche.numero ? 'n° ' + i.fiche.numero : '')}</span><span class="t">${esc(i.name)}</span><span class="art">${esc(i.fiche.article || '')}</span>${i.fiche.commentaires || i.fiche.tarif ? '<span class="tag">● renseigné</span>' : ''}</button>`).join('') || '<p class="muted">Aucun résultat.</p>';
    $('#lst').querySelectorAll('.item').forEach((b) => (b.onclick = () => { const i = items[+b.dataset.k]; viewFolder(i.handle, { title: i.name, sec, back: () => viewMulti(sec, dir) }); }));
  };
  $('#q').oninput = draw; draw();
  $('#imp').onchange = (e) => importPdfs(sec, dir, [...e.target.files]);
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
function extract(texts, cat) {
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
    let article = '';
    if (f) { try { const tx = await pdfText(f); if (sec.cat) r = extract(tx, sec.cat); article = Taxe.articles(tx.join(' ')).principal; } catch (e) { console.warn(e); } }
    rows.push({ file: f || f0, nom: safeName(r ? r.titre : f0.name.replace(/\.pdf$/i, '')), titre: r?.titre || '', numero: r?.numero || '', article, ok: !!r || !sec.cat, err: !f, use: !!f });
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
        if (!old) await writeFile(d, FICHE_FILE, JSON.stringify({ numero: r.numero, titre: r.titre || r.nom, ...(r.article ? { article: r.article, articleAuto: true } : {}) }, null, 2));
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
  const all = await entries(dir);
  const files = all.filter((h) => h.kind === 'file' && h.name !== FICHE_FILE && h.name !== NOTES_FILE);
  let modeles = [];
  try { modeles = (await entries(await sub(dir, MODELES, false))).filter((h) => h.kind === 'file'); } catch { /* none yet */ }
  const taxe = !flat && sec.cat;
  const fileRow = (h, i, attr, icon) => `<div class="file"><a data-${attr}="${i}">${icon} ${esc(h.name)}</a>${h.hasBlob === false ? '<span class="muted" title="Sera téléchargé à la prochaine synchro">☁</span>' : ''}<button class="ghost del" data-d${attr}="${i}" title="Supprimer">🗑</button></div>`;
  $('#main').innerHTML = `${back ? '<div class="row"><button class="sec" id="back">← Retour</button><span class="grow"></span><button class="sec" id="ren">✎ Renommer</button><button class="sec" id="delf">🗑 Supprimer</button></div>' : ''}
    <h2>${esc(title)}</h2>${fiche.numero ? `<p class="muted">Tableau 5, n° ${esc(fiche.numero)}</p>` : ''}
    <div class="card"><h3>Documents PDF</h3><div id="fl">${files.map((h, i) => fileRow(h, i, 'o', '📄')).join('') || '<p class="muted">Aucun document.</p>'}</div>
      <p><label class="btn sec">Ajouter un document<input type="file" id="add" multiple hidden></label></p></div>
    ${!taxe && fiche.article ? `<p class="muted">Article : ${esc(fiche.article)}</p>` : ''}
    ${taxe ? `<div class="card"><h3>Fiche de taxation</h3>
      <div><label>Articles de loi ${fiche.articleAuto && fiche.article ? '<span class="muted">(lus automatiquement dans le PDF, modifiables)</span>' : ''}</label>
        <div id="artList" class="artlist"></div>
        <p style="margin:6px 0 0"><button class="sec small" id="artAdd" type="button">+ Ajouter un article</button>
        <span class="muted" style="font-size:12px">● = article principal (affiché dans la liste des actes)</span></p></div>
      <div class="grid2">
      <div><label>Tarif à utiliser</label><input type="text" id="f_tarif" value="${esc(fiche.tarif)}"></div>
      <div><label>Base des émoluments</label><input type="text" id="f_base" value="${esc(fiche.base)}"></div>
      <div><label>Émoluments de formalités possibles</label><input type="text" id="f_form" value="${esc(fiche.formalites)}"></div>
      <div><label>Droits de mutation</label><input type="text" id="f_droits" value="${esc(fiche.droits)}"></div></div></div>
      <div class="card"><h3>Modèles de taxe</h3><div>${modeles.map((h, i) => {
        const m = fiche.modeles?.[h.name];
        return fileRow(h, i, 'm', '📎') + (m
          ? `<details class="mod"><summary>Détail lu : ${esc(m.libelle || 'projet de taxe')}${m.total != null || m.totaux?.total != null ? ' — total ' + Taxe.eur(m.totaux.total) : ''}</summary>${Taxe.html(m, esc)}
             <p><button class="sec" data-use="${i}">Reprendre dans la fiche de taxation</button></p></details>`
          : /\.pdf$/i.test(h.name) ? `<p class="muted"><button class="sec" data-read="${i}">Lire ce projet de taxe</button></p>` : '');
      }).join('') || '<p class="muted">Aucun modèle pour l’instant. Ajoute un « Projet de taxe » en PDF : il sera lu automatiquement.</p>'}</div>
      <p><label class="btn sec">Ajouter un modèle<input type="file" id="addm" multiple hidden></label></p></div>` : ''}
    <div class="card"><h3>Commentaires / observations</h3><textarea id="notes" placeholder="Résumé du PDF, tes notes, cas particuliers…">${esc(fiche.commentaires)}</textarea>
      <p><button id="save">Enregistrer</button> <span class="muted" id="saved"></span></p></div>`;
  if (back) $('#back').onclick = () => { if (leave()) back(); };
  if (back) {
    $('#ren').onclick = async () => {
      const nn = prompt('Nouveau nom du dossier :', dir.name); if (!nn) return;
      const name = safeName(nn); if (name === dir.name) return;
      const other = await FS.find({ id: dir.parent }, name);
      if (other) return toast(`Un dossier « ${name} » existe déjà.`, 4000);
      await FS.rename(dir, name); dir.name = name; opts.title = name;
      toast('Dossier renommé ✓'); viewFolder(dir, opts);
    };
    $('#delf').onclick = async () => {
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
  const FIELDS = [['tarif', 'f_tarif'], ['base', 'f_base'], ['formalites', 'f_form'], ['droits', 'f_droits']];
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
      });
    }
    if (read) toast(`${read} projet(s) de taxe lu(s) ✓${filled ? ' — fiche de taxation complétée' : ''}`, 4000);
    rerender();
  };
  M.querySelectorAll('[data-read]').forEach((b) => (b.onclick = async () => { const h = modeles[+b.dataset.read]; readModels([{ name: h.name, file: await FS.blob(h) }]); }));
  M.querySelectorAll('[data-use]').forEach((b) => (b.onclick = () => {
    const v = Taxe.toFiche(fiche.modeles[modeles[+b.dataset.use].name]);
    const filled = FIELDS.filter(([k, id]) => $('#' + id).value.trim());
    if (filled.length && !confirm('Remplacer le contenu actuel de la fiche de taxation par les valeurs de ce modèle ?')) return;
    for (const [k, id] of FIELDS) $('#' + id).value = v[k] || '';
    formDirty = true; $('#saved').textContent = 'Non enregistré'; $('#f_tarif').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  const markDirty = () => { formDirty = true; $('#saved').textContent = 'Non enregistré'; };
  M.querySelectorAll('input[type=text], textarea').forEach((el) => (el.oninput = markDirty));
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
  if (taxe) {
    drawArts(artsInit, 0);
    $('#artAdd').onclick = () => { const cur = readArts(); cur.list.push(''); drawArts(cur.list, cur.princ); M.querySelectorAll('.artIn')[cur.list.length - 1].focus(); markDirty(); };
  }
  $('#add').onchange = async (e) => { await addFiles(dir, [...e.target.files]); rerender(); };
  if (taxe) $('#addm').onchange = async (e) => { const added = await addFiles(await sub(dir, MODELES), [...e.target.files]); readModels(added); };
  async function saveForm() {
    const data = { ...((await readJSON(dir, FICHE_FILE)) || fiche), commentaires: $('#notes').value };
    if (taxe) {
      Object.assign(data, { tarif: $('#f_tarif').value, base: $('#f_base').value, formalites: $('#f_form').value, droits: $('#f_droits').value });
      const { list, princ } = readArts();
      const main = list[princ] || '', others = [...new Set(list.filter((a, i) => a && i !== princ && a !== main))];
      const final = main ? { article: main, autres: others } : { article: others[0] || '', autres: others.slice(1) };
      if (final.article !== (data.article || '') || JSON.stringify(final.autres) !== JSON.stringify(data.articlesAutres || [])) {
        data.article = final.article; data.articlesAutres = final.autres; data.articleAuto = false;
      }
    }
    await writeFile(dir, FICHE_FILE, JSON.stringify(data, null, 2));
    await writeFile(dir, NOTES_FILE, `# ${title}\n\n${data.commentaires}\n`);
    formDirty = false; $('#saved').textContent = 'Enregistré ✓';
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
      const sd = await sub(compta, sec.nom);
      for (const d of (await entries(sd)).filter((x) => x.kind === 'directory')) {
        const pdfs = (await entries(d)).filter((x) => x.kind === 'file' && /\.pdf$/i.test(x.name));
        if (!pdfs.length) continue;
        const stampA = pdfs.map((p) => p.id + ':' + (p.md5 || p.rev || 0)).join('|');
        if ((await kvGet('art:' + d.id)) === stampA) continue;
        const f = (await readJSON(d, FICHE_FILE)) || {};
        if (f.article && f.articleAuto === false) { await kvSet('art:' + d.id, stampA); continue; } // typed by hand: keep
        let text = '', missing = false;
        for (const p of pdfs) { const t = await Search.textOf(p); if (t == null) missing = true; else text += ' ' + t; }
        if (missing) continue; // not indexed yet
        const a = Taxe.articles(text);
        if (a.principal && (a.principal !== f.article || JSON.stringify(a.autres) !== JSON.stringify(f.articlesAutres || []))) {
          await writeFile(d, FICHE_FILE, JSON.stringify({ ...f, article: a.principal, articleAuto: true, articlesAutres: a.autres }, null, 2)); n++;
        }
        await kvSet('art:' + d.id, stampA);
      }
    }
  } finally { fillArticles.running = false; }
  if (n) { toast(`Article de loi trouvé pour ${n} dossier(s) ✓`, 3500); if (rerender && !formDirty && current !== 'paie') rerender(); }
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
async function viewHome() {
  current = 'home'; renderNav(); formDirty = false;
  rerender = () => viewHome();
  const N = +(localStorage.getItem('jcp.homeN') || 10);
  const all = (await Nodes.all()).filter((n) => !n.deleted);
  const byId = new Map(all.map((n) => [n.id, n]));
  const secDirs = new Map(all.filter((n) => n.parent === compta.id && n.kind === 'directory').map((n) => [n.id, SECTIONS.find((s) => s.nom === n.name)]));
  // the "card" folder (act, formality…) a node belongs to, and its section
  const memo = new Map();
  const cardOf = (n) => {
    if (memo.has(n.id)) return memo.get(n.id);
    let x = n, res = null;
    while (x && x.parent) { if (secDirs.has(x.parent) && x.kind === 'directory') { res = { card: x, sec: secDirs.get(x.parent) }; break; } x = byId.get(x.parent); }
    memo.set(n.id, res); return res;
  };
  const isCardSec = (s) => s && s.type === 'multi';
  // last added / modified folders
  const last = new Map();
  for (const n of all) {
    const c = cardOf(n); if (!c || !isCardSec(c.sec)) continue;
    const t = n.mtime || 0, e = last.get(c.card.id);
    if (!e || t > e.t) last.set(c.card.id, { ...c, t });
  }
  const modified = [...last.values()].sort((a, b) => b.t - a.t).slice(0, N);
  // recently opened on this device
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('jcp.recent') || '[]'); } catch { /* ignore */ }
  recent = recent.map((r) => ({ card: byId.get(r.id), sec: SECTIONS.find((s) => s.id === r.sec), t: r.t })).filter((r) => r.card && r.sec).slice(0, N);
  // latest legal articles (from the most recently changed tax sheets)
  const fiches = all.filter((n) => n.name === FICHE_FILE && n.kind === 'file').map((n) => ({ n, c: cardOf(n) })).filter((x) => x.c && x.c.card.id === x.n.parent)
    .sort((a, b) => (b.n.mtime || 0) - (a.n.mtime || 0));
  const arts = [], seenA = new Set();
  for (const { n, c } of fiches) {
    if (arts.length >= N) break;
    let f = null; try { f = JSON.parse(await (await FS.blob(n)).text()); } catch { continue; }
    for (const a of [f.article, ...(f.articlesAutres || [])].filter(Boolean)) {
      if (seenA.has(a) || arts.length >= N) continue;
      seenA.add(a); arts.push({ ref: a, ...c, t: n.mtime, main: a === f.article });
    }
  }
  // figures
  const count = (s) => all.filter((n) => n.kind === 'directory' && secDirs.get(n.parent) === s).length;
  const files = all.filter((n) => n.kind === 'file' && n.name !== FICHE_FILE && n.name !== NOTES_FILE && cardOf(n));
  const stats = SECTIONS.filter((s) => s.type === 'multi').map((s) => [s.nom, count(s)]);
  const row = (x, extra = '') => `<button class="item hm" data-c="${x.card.id}" data-s="${x.sec.id}"><span class="t">${esc(x.card.name)}<br><span class="muted sm">${esc(x.sec.nom)}${extra}</span></span><span class="muted sm">${when(x.t)}</span></button>`;
  const ds = Drive.state;
  $('#main').innerHTML = `<div class="hhead"><h2>Accueil</h2>
      <label class="muted sm">Afficher <select id="homeN">${[5, 10, 20].map((v) => `<option ${v === N ? 'selected' : ''}>${v}</option>`).join('')}</select> éléments</label></div>
    <div class="hgrid">
      <div class="card"><h3>Derniers dossiers consultés</h3><div class="list">${recent.map((x) => row(x)).join('') || '<p class="muted">Aucun pour l’instant sur cet appareil.</p>'}</div></div>
      <div class="card"><h3>Derniers ajouts et modifications</h3><div class="list">${modified.map((x) => row(x)).join('') || '<p class="muted">Aucun dossier pour l’instant.</p>'}</div></div>
      <div class="card"><h3>Derniers articles de loi répertoriés</h3><div class="list">${arts.map((a) => {
        const url = legifranceUrl(a.ref);
        return `<div class="item hm art"><span class="t"><b>${esc(a.ref)}</b> ${url ? `<a class="lf" href="${url}" target="_blank" rel="noopener">Légifrance ↗</a>` : ''}<br>
          <button class="chip ${a.main ? 'princ' : ''}" data-c="${a.card.id}" data-s="${a.sec.id}">${esc(a.card.name)}</button></span><span class="muted sm">${when(a.t)}</span></div>`;
      }).join('') || '<p class="muted">Aucun article répertorié pour l’instant.</p>'}</div>
        <p><button class="sec small" id="toGlos">Voir tout le glossaire</button></p></div>
      <div class="card"><h3>En chiffres</h3><table class="stats">${stats.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r"><b>${v}</b></td></tr>`).join('')}
        <tr><td>Documents (PDF, Word, Excel…)</td><td class="r"><b>${files.length}</b></td></tr>
        <tr><td>Google Drive</td><td class="r">${ds.connected ? (ds.last ? 'synchro ' + when(ds.last) : 'connecté') : 'non connecté'}${ds.pending ? ` · ${ds.pending} en attente` : ''}</td></tr></table></div>
    </div>`;
  $('#homeN').onchange = (e) => { localStorage.setItem('jcp.homeN', e.target.value); viewHome(); };
  $('#toGlos').onclick = () => viewGlossaire();
  $('#main').querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => {
    const card = byId.get(b.dataset.c), sec = SECTIONS.find((s) => s.id === b.dataset.s);
    viewFolder(card, { title: card.name, sec, back: () => viewHome() });
  }));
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
    const sd = await sub(compta, sec.nom);
    for (const d of (await entries(sd)).filter((x) => x.kind === 'directory')) {
      const f = await readJSON(d, FICHE_FILE); if (!f) continue;
      const add = (ref, kind) => {
        if (!ref) return;
        const e = arts.get(ref) || { ref, code: (ref.match(/^(.+?),\s*art\./) || [])[1] || '', principal: [], cite: [] };
        e[kind].push({ d, sec }); arts.set(ref, e);
      };
      if (f.article || f.articlesAutres?.length) folders++;
      add(f.article, 'principal'); (f.articlesAutres || []).forEach((r) => add(r, 'cite'));
    }
  }
  const coll = new Intl.Collator('fr', { numeric: true });
  const order = ['C. com.', 'CGI', 'C. civ.'];
  const groups = [...new Set([...arts.values()].map((e) => e.code))].sort((a, b) => ((order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)) || coll.compare(a, b));
  const list = [...arts.values()];
  $('#main').innerHTML = `<h2>Glossaire des articles <span class="muted">(${arts.size})</span></h2>
    <div class="card"><input type="search" id="gq" placeholder="Filtrer : numéro d’article, code, nom d’acte…">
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
        return `<div class="item gl"><div class="gh"><b>${esc(e.ref)}</b>${url ? `<a class="lf" href="${url}" target="_blank" rel="noopener">Légifrance ↗</a>` : ''}<span class="muted">${n} dossier${n > 1 ? 's' : ''}</span></div>
          <div class="chips">${e.principal.map((x) => chip(x, true)).join('')}${e.cite.map((x) => chip(x, false)).join('')}</div></div>`;
      }).join('')}</div>`;
    }).join('') || `<div class="card"><p>${arts.size ? 'Aucun article ne correspond.' : 'Aucun article répertorié pour l’instant.'}</p>${arts.size ? '' : '<p class="muted">Les articles sont lus automatiquement dans les PDF des actes et formalités, après leur indexation (quelques minutes après l’import).</p>'}</div>`;
    $('#glist').querySelectorAll('.chip').forEach((b) => (b.onclick = () => {
      const x = list.flatMap((e) => [...e.principal, ...e.cite]).find((y) => y.d.id === b.dataset.d);
      viewFolder(x.d, { title: x.d.name, sec: x.sec, back: () => viewGlossaire() });
    }));
  };
  $('#gq').oninput = draw; draw();
}

/* ---------- global search ---------- */
async function viewSearch(q) {
  current = 'search'; renderNav(); formDirty = false;
  rerender = () => viewSearch(q);
  $('#nav').classList.remove('open');
  if ($('#gs').value.trim() !== q) $('#gs').value = q;
  const hits = await Search.run(q, { sections: SECTIONS, comptaId: compta.id, ficheFile: FICHE_FILE, notesFile: NOTES_FILE, modelesDir: MODELES });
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
    auth: '🔑 Session Google expirée : clique sur « Reconnecter »', error: '⚠ ' + esc(s.error), idle: '—' }[s.status] || '—';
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
      ${s.connected ? '' : '<p class="muted">Google te proposera de choisir le compte : tu peux en ajouter un autre que celui du navigateur (« Utiliser un autre compte »).</p>'}
      <details style="margin-top:12px"><summary class="muted">Réglage technique : identifiant client Google</summary>
        <p class="muted">Inutile en temps normal : l’application le connaît déjà. Laisse vide pour utiliser celui par défaut.</p>
        <div class="row"><input type="text" id="cid" class="grow" placeholder="xxxxxxxx.apps.googleusercontent.com" value="${esc(localStorage.getItem('jcp.clientId') || '')}"><button class="sec" id="cidSave">Enregistrer</button></div>
      </details></div>
    <div class="card"><h3>Importer un dossier existant</h3>
      <p class="muted">${oldFolder ? '<b>Tu utilisais un dossier sur l’ordinateur avec l’ancienne version.</b> ' : ''}Sélectionne le dossier qui contient
      <i>Comptabilité</i> (et <i>Ressources humaines</i>) : tout son contenu est copié dans l’application, puis envoyé dans Google Drive. Les fichiers déjà présents et identiques sont ignorés.</p>
      <label class="btn sec">Choisir le dossier à importer<input type="file" id="impDir" webkitdirectory multiple hidden></label></div>
    <p class="muted">${usage}</p>`;
  if ($('#conn')) $('#conn').onclick = () => connectGoogle(!Drive.state.connected);
  if ($('#syncNow')) $('#syncNow').onclick = () => Drive.sync();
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

boot().catch((e) => { console.error(e); $('#main').innerHTML = `<div class="card"><h3>Erreur au démarrage</h3><p>${esc(e.message)}</p></div>`; });
