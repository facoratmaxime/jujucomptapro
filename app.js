/* Base de taxation – Fortier Associés
 * Les données (PDF, notes, fiches) restent dans un dossier de TON ordinateur
 * (synchronisé par Google Drive). Rien n'est envoyé sur GitHub ni sur un serveur. */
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
const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

let root = null;      // dossier choisi
let compta = null;    // root/Comptabilité
let current = null;   // section affichée
const cache = {};     // id section -> [{handle,name,fiche}]

/* ---------- petits utilitaires ---------- */
function toast(msg, ms = 2800) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); if (ms) toast.t = setTimeout(() => (t.hidden = true), ms);
}
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('fortier-appli', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kvGet(k) { const db = await idb(); return new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); }
async function kvSet(k, v) { const db = await idb(); return new Promise((res) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; }); }

const sub = (dir, name, create = true) => dir.getDirectoryHandle(name, { create });
async function entries(dir) {
  const out = []; for await (const [, h] of dir.entries()) out.push(h);
  return out.sort((a, b) => collator.compare(a.name, b.name));
}
async function readJSON(dir, name) {
  try { return JSON.parse(await (await (await dir.getFileHandle(name)).getFile()).text()); } catch { return null; }
}
async function writeFile(dir, name, data) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data); await w.close();
}
async function copyInto(dir, file) {
  let name = file.name, i = 2;
  const exists = async (n) => { try { await dir.getFileHandle(n); return true; } catch { return false; } };
  while (await exists(name)) { const p = file.name.lastIndexOf('.'); name = p > 0 ? `${file.name.slice(0, p)} (${i++})${file.name.slice(p)}` : `${file.name} (${i++})`; }
  await writeFile(dir, name, file); return name;
}
function safeName(s) {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110).replace(/[. ]+$/, '') || 'Sans titre';
}
async function openFile(handle) {
  const f = await handle.getFile(); window.open(URL.createObjectURL(f), '_blank');
}

/* ---------- connexion au dossier de données ---------- */
async function boot() {
  if (!('showDirectoryPicker' in window)) {
    $('#main').innerHTML = `<div class="card"><h3>Navigateur non compatible</h3><p>Cette application a besoin de <b>Google Chrome</b> ou <b>Microsoft Edge</b> sur ordinateur pour lire et écrire dans ton dossier Google Drive.</p></div>`;
    return;
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const h = await kvGet('root');
  if (h) {
    if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return init(h);
    $('#main').innerHTML = `<div class="card"><h3>Bienvenue</h3><p>Dossier de données : <b>${esc(h.name)}</b></p>
      <button id="reco">Reconnecter le dossier</button> <button class="sec" id="pick">Choisir un autre dossier</button></div>`;
    $('#reco').onclick = async () => { if ((await h.requestPermission({ mode: 'readwrite' })) === 'granted') init(h); };
    $('#pick').onclick = pickRoot;
    return;
  }
  renderConnect();
}
function renderConnect() {
  $('#nav').innerHTML = '';
  $('#main').innerHTML = `<div class="card"><h3>Première utilisation</h3>
    <p>Choisis le dossier où seront rangées toutes tes données : un dossier de <b>Google Drive pour ordinateur</b> (par ex. <i>Mon Drive › Base de taxation</i>).
    Les PDF, tes notes et les fiches y seront enregistrés et synchronisés par Drive.</p>
    <button id="pick">Choisir le dossier de données</button></div>`;
  $('#pick').onclick = pickRoot;
}
async function pickRoot() {
  try {
    const h = await showDirectoryPicker({ mode: 'readwrite', id: 'fortier-data' });
    await kvSet('root', h); init(h);
  } catch { /* annulé */ }
}
async function init(h) {
  root = h;
  compta = await sub(root, 'Comptabilité');
  await sub(root, 'Ressources humaines');
  for (const s of SECTIONS) await sub(compta, s.nom);
  $('#status').textContent = '📁 ' + root.name;
  renderNav(); show(SECTIONS[0]);
}

/* ---------- navigation ---------- */
function renderNav() {
  $('#nav').innerHTML = `<h2>Comptabilité</h2>` +
    SECTIONS.map((s) => `<button data-id="${s.id}" class="${current?.id === s.id ? 'on' : ''}">${esc(s.nom)}</button>`).join('') +
    `<h2>Ressources humaines</h2><button disabled>Bientôt disponible</button>
     <h2>Données</h2><button id="chg">Changer de dossier</button>`;
  $('#nav').querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { show(SECTIONS.find((s) => s.id === b.dataset.id)); $('#nav').classList.remove('open'); }));
  $('#chg').onclick = pickRoot;
}
$('#menuBtn').onclick = () => $('#nav').classList.toggle('open');

async function show(sec) {
  current = sec; renderNav();
  const dir = await sub(compta, sec.nom);
  if (sec.type === 'multi') return viewMulti(sec, dir);
  if (sec.type === 'flat') return viewFolder(dir, { title: sec.nom, sec, flat: true });
  return viewFiles(sec, dir);
}

/* ---------- section à sous-dossiers (Actes, Formalités, Circulaires) ---------- */
async function loadList(sec, dir) {
  const items = [];
  for (const h of await entries(dir)) {
    if (h.kind !== 'directory') continue;
    items.push({ handle: h, name: h.name, fiche: (await readJSON(h, FICHE_FILE)) || {} });
  }
  cache[sec.id] = items; return items;
}
async function viewMulti(sec, dir) {
  $('#main').innerHTML = `<p class="muted">Chargement…</p>`;
  const items = await loadList(sec, dir);
  const intro = sec.cat ? 'Importe les PDF : le nom de chaque dossier est lu automatiquement dans le titre du PDF.' : 'Importe les PDF : un dossier est créé pour chacun, nommé d’après le fichier.';
  $('#main').innerHTML = `<h2>${esc(sec.nom)} <span class="muted">(${items.length})</span></h2>
    <div class="card"><div class="row">
      <input type="search" id="q" class="grow" placeholder="Rechercher un acte, un mot des notes, un tarif…">
      <label class="btn">Importer des PDF<input type="file" id="imp" accept="application/pdf" multiple hidden></label>
      <button class="sec" id="newf">Nouveau dossier</button></div>
      <p class="muted" style="margin:8px 0 0">${intro}</p></div>
    <div class="list" id="lst"></div>`;
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const f = items.filter((i) => !q || i.name.toLowerCase().includes(q) || JSON.stringify(i.fiche).toLowerCase().includes(q));
    $('#lst').innerHTML = f.map((i, k) => `<button class="item" data-k="${items.indexOf(i)}"><span class="n">${esc(i.fiche.numero ? 'n° ' + i.fiche.numero : '')}</span><span class="t">${esc(i.name)}</span>${i.fiche.commentaires || i.fiche.tarif ? '<span class="tag">● renseigné</span>' : ''}</button>`).join('') || '<p class="muted">Aucun résultat.</p>';
    $('#lst').querySelectorAll('.item').forEach((b) => (b.onclick = () => { const i = items[+b.dataset.k]; viewFolder(i.handle, { title: i.name, sec, back: () => viewMulti(sec, dir) }); }));
  };
  $('#q').oninput = draw; draw();
  $('#imp').onchange = (e) => importPdfs(sec, dir, [...e.target.files]);
  $('#newf').onclick = async () => {
    const n = prompt('Nom du nouveau dossier :'); if (!n) return;
    await sub(dir, safeName(n)); viewMulti(sec, dir);
  };
}

/* ---------- import de PDF avec lecture automatique du titre ---------- */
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
    const f = files[i]; let r = null;
    if (sec.cat) { try { r = extract(await pdfText(f), sec.cat); } catch (e) { console.warn(e); } }
    rows.push({ file: f, nom: safeName(r ? r.titre : f.name.replace(/\.pdf$/i, '')), titre: r?.titre || '', numero: r?.numero || '', ok: !!r || !sec.cat, use: true });
  }
  $('#toast').hidden = true;
  const dlg = $('#dlg');
  const bad = rows.filter((r) => !r.ok).length;
  dlg.innerHTML = `<h3>Vérifier les dossiers à créer (${rows.length})</h3>
    <p class="muted">${bad ? `⚠ ${bad} titre(s) non reconnu(s) (en orange) : le nom du fichier est proposé, corrige-le si besoin. ` : '✓ Tous les titres ont été reconnus. '}Tu peux modifier chaque nom ou décocher un fichier.</p>
    <div class="scroll">${rows.map((r, i) => `<div class="prop ${r.ok ? '' : 'bad'}"><span class="f"><input type="checkbox" data-c="${i}" checked> ${esc(r.file.name)}</span><input type="text" data-n="${i}" value="${esc(r.nom)}"><span>${r.ok ? '✓' : '⚠'}</span></div>`).join('')}</div>
    <div class="row"><button id="go">Créer les dossiers et ranger les PDF</button><button class="sec" id="no">Annuler</button></div>`;
  dlg.showModal();
  $('#no').onclick = () => dlg.close();
  $('#go').onclick = async () => {
    dlg.querySelectorAll('[data-n]').forEach((el) => (rows[+el.dataset.n].nom = safeName(el.value)));
    dlg.querySelectorAll('[data-c]').forEach((el) => (rows[+el.dataset.c].use = el.checked));
    const todo = rows.filter((r) => r.use); dlg.close();
    for (let i = 0; i < todo.length; i++) {
      toast(`Rangement… ${i + 1}/${todo.length}`, 0);
      const r = todo[i], d = await sub(dir, r.nom);
      await copyInto(d, r.file);
      if (!(await readJSON(d, FICHE_FILE))) await writeFile(d, FICHE_FILE, JSON.stringify({ numero: r.numero, titre: r.titre || r.nom }, null, 2));
    }
    toast(`${todo.length} PDF rangé(s) ✓`); viewMulti(sec, dir);
  };
}

/* ---------- fiche d'un dossier (acte, formalité, document de référence) ---------- */
async function viewFolder(dir, { title, sec, back, flat }) {
  const fiche = (await readJSON(dir, FICHE_FILE)) || {};
  const all = await entries(dir);
  const files = all.filter((h) => h.kind === 'file' && h.name !== FICHE_FILE && h.name !== NOTES_FILE);
  let modeles = [];
  try { modeles = (await entries(await sub(dir, MODELES, false))).filter((h) => h.kind === 'file'); } catch { /* pas encore */ }
  const taxe = !flat && sec.cat;
  $('#main').innerHTML = `${back ? '<button class="sec" id="back">← Retour</button>' : ''}
    <h2>${esc(title)}</h2>${fiche.numero ? `<p class="muted">Tableau 5, n° ${esc(fiche.numero)}</p>` : ''}
    <div class="card"><h3>Documents PDF</h3><div id="fl">${files.map((h, i) => `<div class="file"><a data-o="${i}">📄 ${esc(h.name)}</a></div>`).join('') || '<p class="muted">Aucun document.</p>'}</div>
      <p><label class="btn sec">Ajouter un document<input type="file" id="add" multiple hidden></label></p></div>
    ${taxe ? `<div class="card"><h3>Fiche de taxation</h3><div class="grid2">
      <div><label>Tarif à utiliser</label><input type="text" id="f_tarif" value="${esc(fiche.tarif)}"></div>
      <div><label>Base des émoluments</label><input type="text" id="f_base" value="${esc(fiche.base)}"></div>
      <div><label>Émoluments de formalités possibles</label><input type="text" id="f_form" value="${esc(fiche.formalites)}"></div>
      <div><label>Droits de mutation</label><input type="text" id="f_droits" value="${esc(fiche.droits)}"></div></div></div>
      <div class="card"><h3>Modèles de taxe</h3><div>${modeles.map((h, i) => `<div class="file"><a data-m="${i}">📎 ${esc(h.name)}</a></div>`).join('') || '<p class="muted">Aucun modèle pour l’instant.</p>'}</div>
      <p><label class="btn sec">Ajouter un modèle<input type="file" id="addm" multiple hidden></label></p></div>` : ''}
    <div class="card"><h3>Commentaires / observations</h3><textarea id="notes" placeholder="Résumé du PDF, tes notes, cas particuliers…">${esc(fiche.commentaires)}</textarea>
      <p><button id="save">Enregistrer</button> <span class="muted" id="saved"></span></p></div>`;
  if (back) $('#back').onclick = back;
  $('#fl').querySelectorAll('[data-o]').forEach((a) => (a.onclick = () => openFile(files[+a.dataset.o])));
  $('#main').querySelectorAll('[data-m]').forEach((a) => (a.onclick = () => openFile(modeles[+a.dataset.m])));
  const refresh = () => viewFolder(dir, { title, sec, back, flat });
  $('#add').onchange = async (e) => { for (const f of e.target.files) await copyInto(dir, f); toast('Document(s) ajouté(s) ✓'); refresh(); };
  if (taxe) $('#addm').onchange = async (e) => { const d = await sub(dir, MODELES); for (const f of e.target.files) await copyInto(d, f); toast('Modèle(s) ajouté(s) ✓'); refresh(); };
  $('#save').onclick = async () => {
    const data = { ...fiche, commentaires: $('#notes').value };
    if (taxe) Object.assign(data, { tarif: $('#f_tarif').value, base: $('#f_base').value, formalites: $('#f_form').value, droits: $('#f_droits').value });
    await writeFile(dir, FICHE_FILE, JSON.stringify(data, null, 2));
    await writeFile(dir, NOTES_FILE, `# ${title}\n\n${data.commentaires}\n`);
    $('#saved').textContent = 'Enregistré ✓'; if (sec) delete cache[sec.id];
  };
}

/* ---------- sections « fichiers libres » ---------- */
async function viewFiles(sec, dir) {
  const files = (await entries(dir)).filter((h) => h.kind === 'file');
  $('#main').innerHTML = `<h2>${esc(sec.nom)}</h2><div class="card">
    ${files.map((h, i) => `<div class="file"><a data-o="${i}">📄 ${esc(h.name)}</a></div>`).join('') || '<p class="muted">Aucun fichier pour l’instant.</p>'}
    <p><label class="btn sec">Ajouter des fichiers (Excel, Word, PDF…)<input type="file" id="add" multiple hidden></label></p></div>`;
  $('#main').querySelectorAll('[data-o]').forEach((a) => (a.onclick = () => openFile(files[+a.dataset.o])));
  $('#add').onchange = async (e) => { for (const f of e.target.files) await copyInto(dir, f); toast('Fichier(s) ajouté(s) ✓'); viewFiles(sec, dir); };
}

boot();
