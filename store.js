/* Local storage layer: a small virtual file system kept in IndexedDB.
 * Every folder and file lives on the device, so the app works fully offline.
 * Each change is flagged ("dirty") so drive.js can push it to Google Drive later. */
'use strict';

const DB_NAME = 'fortier-appli';
const DB_VER = 2;
const ROOT_ID = 'root';
const ROOT_NAME = "Not'axe";
const ETUDES_DIR = 'Études';
const COMMUN_DIR = 'Commun';

let _db = null;
function db() {
  if (_db) return _db;
  _db = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('nodes')) {
        const s = d.createObjectStore('nodes', { keyPath: 'id' });
        s.createIndex('parent', 'parent');
      }
      if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { _db = null; rej(r.error); };
  });
  return _db;
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
const store = async (name, mode = 'readonly') => (await db()).transaction(name, mode).objectStore(name);

async function kvGet(k) { try { return await req((await store('kv')).get(k)); } catch { return null; } }
async function kvSet(k, v) { return req((await store('kv', 'readwrite')).put(v, k)); }
async function kvDel(k) { return req((await store('kv', 'readwrite')).delete(k)); }

/* Raw node access (used by app and sync) */
const Nodes = {
  get: async (id) => req((await store('nodes')).get(id)),
  put: async (n) => req((await store('nodes', 'readwrite')).put(n)),
  all: async () => req((await store('nodes')).getAll()),
  children: async (pid) => req((await store('nodes')).index('parent').getAll(pid)),
  async drop(id) {
    const t = (await db()).transaction(['nodes', 'blobs'], 'readwrite');
    t.objectStore('nodes').delete(id); t.objectStore('blobs').delete(id);
    return done(t);
  },
  /* update a node with a function, reading the latest version first */
  async update(id, fn) {
    const t = (await db()).transaction('nodes', 'readwrite');
    const s = t.objectStore('nodes');
    const n = await req(s.get(id));
    if (n) { fn(n); s.put(n); }
    await done(t); return n;
  },
};
const Blobs = {
  get: async (id) => req((await store('blobs')).get(id)),
  put: async (id, b) => req((await store('blobs', 'readwrite')).put(b, id)),
};

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const normName = (s) => String(s).normalize('NFC');
const fsCollator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

const MIME = { pdf: 'application/pdf', json: 'application/json', md: 'text/markdown', txt: 'text/plain',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const guessMime = (name) => MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

const FS = {
  onchange: null,          // called after every local change (sync scheduling)
  fetchBlob: null,         // set by drive.js: downloads a file that is not on the device yet
  touched() { if (FS.onchange) FS.onchange(); },

  /* the Not'axe folder itself (synced with Drive). Inside it:
   *   Études/<study>/  everything the app works on for one client study (the active one: FS.root())
   *   Commun/          what every study shares (reference texts, the studies' settings) */
  async top() {
    let r = await Nodes.get(ROOT_ID);
    if (!r) { r = { id: ROOT_ID, parent: null, name: ROOT_NAME, kind: 'directory', dirty: true, rev: 1, mtime: Date.now() }; await Nodes.put(r); }
    else if (r.name !== ROOT_NAME) { r.name = ROOT_NAME; await Nodes.put(r); }
    return r;
  },
  etudeDossier() { try { return localStorage.getItem('jcp.etudeDossier') || 'TEST'; } catch { return 'TEST'; } },
  async root() { return FS.dir(await FS.dir(await FS.top(), ETUDES_DIR), FS.etudeDossier()); },
  async commun() { return FS.dir(await FS.top(), COMMUN_DIR); },
  async list(dir) {
    return (await Nodes.children(dir.id)).filter((n) => !n.deleted).sort((a, b) => fsCollator.compare(a.name, b.name));
  },
  async find(dir, name) {
    name = normName(name);
    return (await Nodes.children(dir.id)).find((n) => !n.deleted && n.name === name) || null;
  },
  /* get (and by default create) a sub-folder */
  async dir(parent, name, create = true) {
    name = normName(name);
    const n = await FS.find(parent, name);
    if (n) { if (n.kind !== 'directory') throw new Error(`« ${name} » n'est pas un dossier`); return n; }
    if (!create) throw new DOMException(`${name} introuvable`, 'NotFoundError');
    const d = { id: uid(), parent: parent.id, name, kind: 'directory', dirty: true, rev: 1, mtime: Date.now() };
    await Nodes.put(d); FS.touched(); return d;
  },
  async file(parent, name) {
    const n = await FS.find(parent, name);
    if (!n || n.kind !== 'file') throw new DOMException(`${name} introuvable`, 'NotFoundError');
    return n;
  },
  /* create or overwrite a file; data = Blob/File or string */
  async write(parent, name, data, mime) {
    name = normName(name);
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || guessMime(name) });
    let n = await FS.find(parent, name);
    if (n && n.kind !== 'file') throw new Error(`« ${name} » est un dossier`);
    if (!n) n = { id: uid(), parent: parent.id, name, kind: 'file', rev: 0 };
    await Blobs.put(n.id, blob);
    Object.assign(n, { mime: blob.type || mime || guessMime(name), size: blob.size, mtime: Date.now(),
      dirty: true, cdirty: true, hasBlob: true, rev: (n.rev || 0) + 1 });
    await Nodes.put(n); FS.touched(); return n;
  },
  /* copy a file into a folder without overwriting (adds " (2)", " (3)"…) */
  async copyInto(dir, file) {
    const base = normName(file.name);
    let name = base, i = 2;
    while (await FS.find(dir, name)) {
      const p = base.lastIndexOf('.');
      name = p > 0 ? `${base.slice(0, p)} (${i++})${base.slice(p)}` : `${base} (${i++})`;
    }
    await FS.write(dir, name, file, file.type); return name;
  },
  async blob(n) {
    const b = await Blobs.get(n.id);
    if (b) return b;
    if (FS.fetchBlob) return FS.fetchBlob(n);
    throw new Error('Fichier pas encore téléchargé sur cet appareil');
  },
  async text(n) { return (await FS.blob(n)).text(); },
  async readJSON(dir, name) {
    try { return JSON.parse(await FS.text(await FS.file(dir, name))); } catch { return null; }
  },
  async rename(n, name) {
    name = normName(name);
    await Nodes.update(n.id, (x) => { x.name = name; x.dirty = true; x.rev = (x.rev || 0) + 1; x.mtime = Date.now(); });
    FS.touched();
  },
  /* delete a file or folder (recursively). Items already on Drive are kept as
   * "deleted" until the next sync moves them to the Drive trash. */
  async remove(n) {
    const walk = async (x) => {
      if (x.kind === 'directory') for (const c of await Nodes.children(x.id)) await walk(c);
      if (x.driveId) await Nodes.update(x.id, (y) => { y.deleted = true; y.dirty = true; });
      else await Nodes.drop(x.id);
    };
    await walk(n); FS.touched();
  },
  async pendingCount() {
    return (await Nodes.all()).filter((n) => n.dirty || n.deleted).length;
  },
};
