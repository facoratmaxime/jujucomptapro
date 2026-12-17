/* Google Drive sync.
 * - Sign-in with Google Identity Services (token in memory/session only).
 * - Scope drive.file: the app only sees the files it created itself in Drive.
 * - Everything is first saved on the device (store.js); this module sends the
 *   pending changes to Drive and brings back changes made on other devices.
 * - Conflicts (same file changed on two devices): the device version is kept and
 *   the Drive version is saved next to it as "… (conflit Drive <date>)". Nothing is lost. */
'use strict';

const Drive = (() => {
  const API = 'https://www.googleapis.com/drive/v3';
  const UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER = 'application/vnd.google-apps.folder';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  // the app manages its own "Not'axe" calendar (app.created) and only reads the other calendars
  const CAL_APP = 'https://www.googleapis.com/auth/calendar.app.created';
  const CAL_RO = 'https://www.googleapis.com/auth/calendar.events.readonly';
  const CAL = CAL_APP + ' ' + CAL_RO;
  const wantsCal = () => localStorage.getItem('jcp.agenda') === '1';
  let calGranted = false;
  const FIELDS = 'id,name,mimeType,parents,modifiedTime,md5Checksum,size,appProperties,createdTime';
  const SMALL = 5 * 1024 * 1024;

  class DriveError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

  /* ---------- sign-in ---------- */
  // keep only the "xxxx.apps.googleusercontent.com" part of whatever was typed or pasted
  const cleanId = (v) => (String(v || '').match(/[\w-]+\.apps\.googleusercontent\.com/) || [''])[0];
  const clientId = () => cleanId(localStorage.getItem('jcp.clientId')) || cleanId(window.GOOGLE_CLIENT_ID);
  let token = null, exp = 0;
  try { const s = JSON.parse(localStorage.getItem('jcp.token') || 'null'); if (s && s.exp > Date.now()) ({ token, exp } = s), calGranted = !!s.cal; } catch { /* ignore */ }
  const hasToken = () => !!token && Date.now() < exp;
  const clearToken = () => { token = null; exp = 0; localStorage.removeItem('jcp.token'); };

  let gis = null;
  function loadGis() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (gis) return gis;
    gis = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = res; s.onerror = () => { gis = null; s.remove(); rej(new Error('Impossible de joindre Google (hors ligne ?)')); };
      document.head.appendChild(s);
    });
    return gis;
  }
  async function signIn(prompt = '') {
    const id = clientId();
    if (!id) throw new Error('Identifiant client Google non configuré (voir README).');
    await loadGis();
    await new Promise((res, rej) => {
      const c = google.accounts.oauth2.initTokenClient({
        client_id: id, scope: wantsCal() ? SCOPE + ' ' + CAL : SCOPE, include_granted_scopes: true,
        callback: (r) => {
          if (r.error) return rej(new Error(r.error_description || r.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return rej(new Error('L’accès à Google Drive n’a pas été autorisé.'));
          calGranted = google.accounts.oauth2.hasGrantedAllScopes(r, CAL_APP, CAL_RO);
          token = r.access_token; exp = Date.now() + (Number(r.expires_in || 3600) - 120) * 1000;
          localStorage.setItem('jcp.token', JSON.stringify({ token, exp, cal: calGranted })); res();
        },
        error_callback: (e) => rej(new Error(e?.type === 'popup_closed' ? 'Fenêtre de connexion fermée.' : `Connexion Google impossible (${e?.type || 'erreur'}).`)),
      });
      const hint = localStorage.getItem('jcp.email');
      c.requestAccessToken({ prompt, ...(hint && prompt !== 'select_account' ? { login_hint: hint } : {}) });
    });
  }

  /* ---------- REST helpers ---------- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function api(url, { method = 'GET', json, body, headers = {} } = {}) {
    if (!hasToken()) throw new DriveError('Connexion Google requise', 401);
    if (!url.startsWith('http')) url = API + url;
    const h = { Authorization: 'Bearer ' + token, ...headers };
    if (json !== undefined) { h['Content-Type'] = 'application/json; charset=UTF-8'; body = JSON.stringify(json); }
    for (let attempt = 0; ; attempt++) {
      let r;
      try { r = await fetch(url, { method, headers: h, body }); } catch { throw new DriveError('Réseau indisponible', 0); }
      if (r.ok) return r;
      if (r.status === 401) { clearToken(); throw new DriveError('Session Google expirée', 401); }
      let msg = ''; try { msg = (await r.json()).error?.message || ''; } catch { /* ignore */ }
      const retry = r.status === 429 || r.status >= 500 || (r.status === 403 && /rate ?limit/i.test(msg));
      if (retry && attempt < 4) { await sleep(1000 * 2 ** attempt + Math.random() * 500); continue; }
      throw new DriveError(`Google Drive (${r.status}) : ${msg || r.statusText}`, r.status);
    }
  }
  async function listAll() {
    const out = []; let page = '';
    const q = encodeURIComponent('trashed=false');
    do {
      const r = await (await api(`/files?q=${q}&spaces=drive&pageSize=1000&fields=nextPageToken,files(${FIELDS})${page ? '&pageToken=' + encodeURIComponent(page) : ''}`)).json();
      out.push(...(r.files || [])); page = r.nextPageToken;
    } while (page);
    return out;
  }
  const createFolder = async (name, parent, appProperties) =>
    (await api(`/files?fields=${FIELDS}`, { method: 'POST', json: { name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}), ...(appProperties ? { appProperties } : {}) } })).json();
  const patchMeta = async (id, meta, move = '') =>
    (await api(`/files/${id}?fields=${FIELDS}${move}`, { method: 'PATCH', json: meta })).json();
  async function uploadFile(id, meta, blob, move = '') {
    const type = blob.type || 'application/octet-stream';
    const path = `${UP}/files${id ? '/' + id : ''}`;
    const method = id ? 'PATCH' : 'POST';
    if (blob.size <= SMALL) {
      const b = 'jcp' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`, blob, `\r\n--${b}--\r\n`]);
      return (await api(`${path}?uploadType=multipart&fields=${FIELDS}${move}`, { method, body, headers: { 'Content-Type': `multipart/related; boundary=${b}` } })).json();
    }
    const init = await api(`${path}?uploadType=resumable&fields=${FIELDS}${move}`, { method, json: meta, headers: { 'X-Upload-Content-Type': type } });
    const loc = init.headers.get('Location');
    if (!loc) throw new DriveError('Envoi impossible (pas d’adresse d’envoi)', 0);
    let r;
    try { r = await fetch(loc, { method: 'PUT', body: blob }); } catch { throw new DriveError('Réseau indisponible', 0); }
    if (!r.ok) throw new DriveError(`Google Drive (${r.status}) : envoi interrompu`, r.status);
    return r.json();
  }
  async function download(id) {
    return (await api(`/files/${id}?alt=media`)).blob();
  }
  async function fetchBlob(n) {
    const b = await download(n.driveId);
    await Blobs.put(n.id, b);
    await Nodes.update(n.id, (x) => { x.hasBlob = true; x.size = b.size; });
    return b;
  }
  async function sameBlob(a, b) {
    if (!a || !b || a.size !== b.size) return false;
    const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
    const u = new Uint8Array(x), v = new Uint8Array(y);
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
    return true;
  }
  function conflictName(name) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const tag = ` (conflit Drive ${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}h${p(d.getMinutes())})`;
    const i = name.lastIndexOf('.');
    return i > 0 ? name.slice(0, i) + tag + name.slice(i) : name + tag;
  }

  /* ---------- one full sync pass. Returns true if local data changed. ---------- */
  /* ---------- review of the changes before they are applied ---------- */
  // files merged key by key by the app itself: never asked about
  const AUTO = /^(?:taches|accueil|controles|agenda|tickets|pretaxes|parametres)(?: \(conflit[^)]*\))?\.json$/;
  const reviewMode = () => localStorage.getItem('jcp.review') || 'entrant'; // 'entrant' | 'tout' | 'jamais'
  let deferredUntil = 0;
  class ReviewLater extends Error { constructor() { super('Changements à valider'); this.review = true; } }
  /* compares Drive and the device without changing anything; returns the items to review */
  function planChanges(remote, byId, kids, local) {
    const L = new Map(local.map((n) => [n.id, n]));
    const byDrive = new Map(local.filter((n) => n.driveId).map((n) => [n.driveId, n]));
    const rootNode = L.get(ROOT_ID);
    const lpath = (n) => { const a = []; for (let x = n; x && x.id !== ROOT_ID; x = L.get(x.parent)) a.unshift(x.name); return a.join(' › '); };
    const rpath = (f) => { const a = []; for (let x = f; x && x.id !== rootNode.driveId; x = byId.get(x.parents?.[0])) a.unshift(normName(x.name)); return a.join(' › '); };
    // the shared JSON stores sit at the top of a study folder (Études/<study>), in Commun, or at the root (before studies)
    const storeDir = (id) => { const n = L.get(id), p = n && L.get(n.parent);
      return id === ROOT_ID || (!!n && n.parent === ROOT_ID && n.name === COMMUN_DIR) || (!!p && p.parent === ROOT_ID && p.name === ETUDES_DIR); };
    const auto = (name, inStoreDir) => inStoreDir && AUTO.test(name);
    const items = [], seen = new Set([ROOT_ID]);
    const countIn = (f) => { let c = 0; for (const k of kids.get(f.id) || []) c += 1 + countIn(k); return c; };
    const queue = [[rootNode.driveId, rootNode]];
    while (queue.length) {
      const [pid, P] = queue.shift();
      for (const f of kids.get(pid) || []) {
        const isDir = f.mimeType === FOLDER;
        if (!isDir && f.mimeType.startsWith('application/vnd.google-apps.')) continue;
        const name = normName(f.name), n = byDrive.get(f.id);
        if (!n) {
          if (!P) continue; // inside a new folder: counted with it
          const twin = local.find((x) => x.parent === P.id && !x.driveId && !x.deleted && x.name === name && (x.kind === 'directory') === isDir);
          if (twin) { seen.add(twin.id); if (isDir) queue.push([f.id, twin]); continue; } // same item made on both sides: merged automatically
          if (!auto(name, storeDir(P.id))) items.push({ id: 'in:' + f.id, dir: 'in', type: 'new', kind: isDir ? 'directory' : 'file', path: rpath(f), f, count: isDir ? countIn(f) : 0 });
          if (isDir) queue.push([f.id, null]);
          continue;
        }
        seen.add(n.id);
        if (!n.deleted && n.driveMtime !== f.modifiedTime) {
          const contentChanged = !isDir && n.md5 !== f.md5Checksum;
          const moved = name !== n.name || (P && n.parent !== P.id);
          if (auto(name, !!P && storeDir(P.id))) { /* merged by the app */ }
          else if (n.dirty && contentChanged && n.cdirty) items.push({ id: 'cf:' + n.id, dir: 'conflict', type: 'mod', kind: n.kind, path: lpath(n), n, f });
          else if (!n.dirty && contentChanged) items.push({ id: 'in:' + f.id, dir: 'in', type: 'mod', kind: n.kind, path: lpath(n), n, f, also: moved ? rpath(f) : '' });
          else if (!n.dirty && moved) items.push({ id: 'in:' + f.id, dir: 'in', type: 'ren', kind: n.kind, path: lpath(n), n, f, to: rpath(f) });
        }
        if (isDir && !n.deleted) queue.push([f.id, n]);
      }
    }
    // deleted on Drive (another device): only the top-most item
    const gone = local.filter((n) => n.id !== ROOT_ID && n.driveId && !seen.has(n.id) && !n.deleted);
    const goneIds = new Set(gone.map((n) => n.id));
    for (const n of gone) if (!goneIds.has(n.parent) && !auto(n.name, storeDir(n.parent)))
      items.push({ id: 'in:del:' + n.id, dir: 'in', type: 'del', kind: n.kind, path: lpath(n), n, count: local.filter((x) => { for (let y = x; y; y = L.get(y.parent)) if (y.parent === n.id) return true; return false; }).length });
    // changes made on this device
    const conflictIds = new Set(items.filter((i) => i.dir === 'conflict').map((i) => i.n.id));
    const isNew = (n) => !n.driveId;
    for (const n of local) {
      if (n.id === ROOT_ID || conflictIds.has(n.id) || auto(n.name, storeDir(n.parent)) || !(n.dirty || n.deleted)) continue;
      const P = L.get(n.parent);
      if (n.deleted) { if (!P?.deleted) items.push({ id: 'out:' + n.id, dir: 'out', type: 'del', kind: n.kind, path: lpath(n), n }); continue; }
      if (isNew(n)) { if (P && !isNew(P) || n.parent === ROOT_ID) items.push({ id: 'out:' + n.id, dir: 'out', type: 'new', kind: n.kind, path: lpath(n), n, count: local.filter((x) => { for (let y = x; y; y = L.get(y.parent)) if (y.parent === n.id) return true; return false; }).length }); continue; }
      const f = byId.get(n.driveId);
      const moved = f && (normName(f.name) !== n.name || byDrive.get(f.parents?.[0])?.id !== n.parent);
      if (n.cdirty) items.push({ id: 'out:' + n.id, dir: 'out', type: 'mod', kind: n.kind, path: lpath(n), n, f, also: moved && f ? rpath(f) : '' });
      else if (moved) items.push({ id: 'out:' + n.id, dir: 'out', type: 'ren', kind: n.kind, path: f ? rpath(f) : lpath(n), n, f, to: lpath(n) });
    }
    return items;
  }
  /* applies the user's choices: refusing a change brings both sides back to the other version */
  async function applyChoices(items, choice, kids) {
    const drop = async (n) => { for (const c of await Nodes.children(n.id)) await drop(c); await Nodes.drop(n.id); };
    const reupload = async (n) => {
      for (const c of await Nodes.children(n.id)) await reupload(c);
      await Nodes.update(n.id, (x) => { delete x.driveId; delete x.md5; x.dirty = true; if (x.kind === 'file') x.cdirty = true; });
    };
    for (const it of items) {
      const c = choice.get(it.id) || (it.dir === 'conflict' ? 'both' : 'accept');
      if (c === 'accept' || c === 'both') continue;
      const { n, f } = it;
      if (it.dir === 'conflict') {
        if (c === 'mine') await Nodes.update(n.id, (x) => { x.driveMtime = f.modifiedTime; x.md5 = f.md5Checksum; });
        else await Nodes.update(n.id, (x) => { x.dirty = false; x.cdirty = false; }); // theirs: downloaded below
      } else if (it.dir === 'in') {
        if (it.type === 'new') {
          try { await patchMeta(f.id, { trashed: true }); } catch (e) { if (e.status !== 404) throw e; }
          for (const [k, l] of kids) kids.set(k, l.filter((x) => x.id !== f.id));
        } else if (it.type === 'mod') await Nodes.update(n.id, (x) => { x.dirty = true; x.cdirty = true; x.driveMtime = f.modifiedTime; x.md5 = f.md5Checksum; });
        else if (it.type === 'ren') await Nodes.update(n.id, (x) => { x.dirty = true; x.driveMtime = f.modifiedTime; });
        else if (it.type === 'del') await reupload(n);
      } else { // out: put back the Drive version on this device
        if (it.type === 'new') await drop(n);
        else if (it.type === 'del') {
          const undel = async (x) => { await Nodes.update(x.id, (y) => { y.deleted = false; y.dirty = false; y.cdirty = false; }); for (const k of await Nodes.children(x.id)) await undel(k); };
          await undel(n);
        } else {
          await Nodes.update(n.id, (x) => {
            x.dirty = false;
            if (it.type === 'mod') { x.cdirty = false; x.hasBlob = false; }
            if (f) { x.name = normName(f.name); x.driveMtime = ''; } // the pull below restores name and place
          });
        }
      }
    }
  }

  async function syncOnce() {
    let changed = false;
    emit({ progress: 'Lecture de Google Drive…' });
    const remote = await listAll();
    const byId = new Map(remote.map((f) => [f.id, f]));
    const kids = new Map();
    for (const f of remote) for (const p of f.parents || []) { if (!kids.has(p)) kids.set(p, []); kids.get(p).push(f); }

    /* 1. root folder "Base de taxation" (tagged with an appProperty) */
    await FS.top();
    let local = await Nodes.all();
    const root = local.find((n) => n.id === ROOT_ID);
    const rootF = remote.filter((f) => f.mimeType === FOLDER && f.appProperties?.jujucompta === 'root')
      .sort((a, b) => (a.createdTime < b.createdTime ? -1 : 1))[0];
    if (!rootF || (root.driveId && root.driveId !== rootF.id)) {
      if (root.driveId) {
        // the root folder disappeared from Drive: send everything again rather than wiping the device
        for (const n of local) {
          if (n.id === ROOT_ID) continue;
          if (n.deleted) await Nodes.drop(n.id);
          else await Nodes.update(n.id, (x) => { delete x.driveId; delete x.md5; x.dirty = true; if (x.kind === 'file') x.cdirty = true; });
        }
      }
      const f = rootF || await createFolder(ROOT_NAME, null, { jujucompta: 'root' });
      await Nodes.update(ROOT_ID, (x) => { x.driveId = f.id; x.driveMtime = f.modifiedTime; x.dirty = false; });
    } else if (!root.driveId) {
      await Nodes.update(ROOT_ID, (x) => { x.driveId = rootF.id; x.driveMtime = rootF.modifiedTime; x.dirty = false; });
    }
    if (rootF && rootF.name !== ROOT_NAME) await patchMeta(rootF.id, { name: ROOT_NAME }); // app renamed: rename the Drive folder too

    /* 1b. review (the user accepts or refuses each change, conflicts first) */
    const firstSync = !root.driveId;
    const mode = reviewMode();
    if (!firstSync && mode !== 'jamais' && pub.reviewer) {
      local = await Nodes.all();
      let items = planChanges(remote, byId, kids, local);
      if (mode === 'entrant' && !items.some((i) => i.dir !== 'out')) items = [];
      if (items.length) {
        if (Date.now() < deferredUntil) throw new ReviewLater();
        emit({ status: 'review', progress: '' });
        const choice = await pub.reviewer(items, { download, mode });
        if (!choice) { deferredUntil = Date.now() + 15 * 60 * 1000; throw new ReviewLater(); }
        emit({ status: 'sync' });
        await applyChoices(items, choice, kids);
        changed = true;
      }
    }

    /* 2. pull: walk the Drive tree and update the device */
    local = await Nodes.all();
    const byDrive = new Map(local.filter((n) => n.driveId).map((n) => [n.driveId, n]));
    const seen = new Set([ROOT_ID]);
    const rootNode = local.find((n) => n.id === ROOT_ID);
    const queue = [[rootNode.driveId, rootNode]];
    while (queue.length) {
      const [pid, P] = queue.shift();
      for (const f of kids.get(pid) || []) {
        const isDir = f.mimeType === FOLDER;
        if (!isDir && f.mimeType.startsWith('application/vnd.google-apps.')) continue; // native Google Docs: not handled
        const name = normName(f.name);
        let n = byDrive.get(f.id);
        if (n && seen.has(n.id)) continue;
        if (!n) {
          const twin = local.find((x) => x.parent === P.id && !x.driveId && !x.deleted && x.name === name && (x.kind === 'directory') === isDir);
          if (twin && isDir) {
            // same folder created on two devices: merge them
            await Nodes.update(twin.id, (x) => { x.driveId = f.id; x.driveMtime = f.modifiedTime; x.dirty = false; });
            n = twin; n.driveId = f.id;
          } else if (twin) {
            // same file created on two devices before syncing
            const rb = await download(f.id);
            if (await sameBlob(await Blobs.get(twin.id), rb)) {
              await Nodes.update(twin.id, (x) => { x.driveId = f.id; x.driveMtime = f.modifiedTime; x.md5 = f.md5Checksum; x.dirty = false; x.cdirty = false; });
            } else {
              await Nodes.update(twin.id, (x) => { x.driveId = f.id; x.driveMtime = f.modifiedTime; x.md5 = f.md5Checksum; });
              await FS.write(P, conflictName(name), rb, rb.type); changed = true;
            }
            n = twin; n.driveId = f.id;
          } else {
            n = { id: uid(), parent: P.id, name, kind: isDir ? 'directory' : 'file', driveId: f.id, driveMtime: f.modifiedTime,
              md5: f.md5Checksum, size: +f.size || 0, mime: f.mimeType, dirty: false, rev: 0, hasBlob: false, mtime: Date.parse(f.modifiedTime) || Date.now() };
            await Nodes.put(n); local.push(n); changed = true;
          }
        } else if (!n.deleted && !n.dirty && n.parent !== P.id && n.driveMtime === f.modifiedTime) {
          // moved on another device (Drive keeps the modification time of a moved item)
          await Nodes.update(n.id, (x) => { x.name = name; x.parent = P.id; }); changed = true;
        } else if (!n.deleted && n.driveMtime !== f.modifiedTime) {
          const contentChanged = !isDir && n.md5 !== f.md5Checksum;
          if (!n.dirty) {
            await Nodes.update(n.id, (x) => {
              x.name = name; x.parent = P.id; x.driveMtime = f.modifiedTime;
              if (contentChanged) { x.hasBlob = false; x.md5 = f.md5Checksum; x.size = +f.size || 0; x.mime = f.mimeType; }
            });
            changed = true;
          } else if (contentChanged && n.cdirty) {
            const rb = await download(f.id);
            await FS.write(P, conflictName(name), rb, rb.type);
            await Nodes.update(n.id, (x) => { x.driveMtime = f.modifiedTime; x.md5 = f.md5Checksum; });
            changed = true;
          } else {
            await Nodes.update(n.id, (x) => { x.driveMtime = f.modifiedTime; if (contentChanged) { x.hasBlob = false; x.md5 = f.md5Checksum; } });
            if (contentChanged) changed = true;
          }
        }
        seen.add(n.id);
        if (isDir && !n.deleted) queue.push([f.id, n]);
      }
    }

    /* 3. items that are no longer in the Drive base (deleted on another device) */
    local = await Nodes.all();
    const childrenOf = new Map();
    for (const n of local) { if (!childrenOf.has(n.parent)) childrenOf.set(n.parent, []); childrenOf.get(n.parent).push(n); }
    const hasLocalWork = (n) => (n.dirty && !n.deleted) || (childrenOf.get(n.id) || []).some(hasLocalWork);
    for (const n of local) {
      if (n.id === ROOT_ID || !n.driveId || seen.has(n.id)) continue;
      if (n.deleted) { await Nodes.drop(n.id); continue; }
      if (hasLocalWork(n)) await Nodes.update(n.id, (x) => { delete x.driveId; delete x.md5; x.dirty = true; if (x.kind === 'file') x.cdirty = true; });
      else { await Nodes.drop(n.id); changed = true; }
    }

    /* 4. push: send local changes, parents first */
    local = await Nodes.all();
    const L = new Map(local.map((n) => [n.id, n]));
    const depth = (n) => { let d = 0; for (let x = n; x && x.parent; x = L.get(x.parent)) d++; return d; };
    const todo = local.filter((n) => n.id !== ROOT_ID && (n.dirty || n.deleted)).sort((a, b) => depth(a) - depth(b));
    let k = 0;
    for (const t of todo) {
      emit({ progress: `Envoi vers Drive… ${++k}/${todo.length}` });
      const n = await Nodes.get(t.id);
      if (!n) continue;
      const parent = await Nodes.get(n.parent);
      if (n.deleted) {
        if (parent && !parent.deleted && n.driveId) {
          try { await patchMeta(n.driveId, { trashed: true }); } catch (e) { if (e.status !== 404) throw e; }
        }
        await Nodes.drop(n.id); continue;
      }
      if (!parent || !parent.driveId) continue;
      const rev = n.rev;
      const rp = n.driveId && byId.get(n.driveId)?.parents?.[0];
      let move = rp && rp !== parent.driveId ? `&addParents=${parent.driveId}&removeParents=${rp}` : '';
      let res;
      if (n.kind === 'directory') {
        res = n.driveId ? await patchMeta(n.driveId, { name: n.name }, move) : await createFolder(n.name, parent.driveId);
      } else if (n.cdirty || !n.driveId) {
        const blob = await Blobs.get(n.id);
        if (blob && n.driveId) {
          // last check just before overwriting: another device may have sent a new version meanwhile
          let cur = null;
          try { cur = await (await api(`/files/${n.driveId}?fields=${FIELDS},trashed`)).json(); } catch (e) { if (e.status !== 404) throw e; }
          if (!cur || cur.trashed) { n.driveId = null; move = ""; }
          else if (n.md5 && cur.md5Checksum && cur.md5Checksum !== n.md5) {
            const rb = await download(n.driveId);
            if (!(await sameBlob(blob, rb))) { await FS.write(parent, conflictName(n.name), rb, rb.type); changed = true; }
          }
        }
        if (!blob) { if (!n.driveId) { await Nodes.drop(n.id); continue; } res = await patchMeta(n.driveId, { name: n.name }, move); }
        else res = await uploadFile(n.driveId, n.driveId ? { name: n.name } : { name: n.name, parents: [parent.driveId] }, blob, move);
      } else {
        res = await patchMeta(n.driveId, { name: n.name }, move);
      }
      await Nodes.update(n.id, (x) => {
        x.driveId = res.id; x.driveMtime = res.modifiedTime;
        if (res.md5Checksum) x.md5 = res.md5Checksum;
        if (x.rev === rev) { x.dirty = false; x.cdirty = false; }
      });
      byId.set(res.id, { ...res, parents: [parent.driveId] });
    }

    /* 5. download files that are not on the device yet (for offline use) */
    const need = (await Nodes.all()).filter((n) => n.kind === 'file' && !n.hasBlob && n.driveId && !n.deleted);
    let got = 0;
    const worker = async () => {
      while (need.length) {
        const n = need.shift();
        await fetchBlob(n);
        emit({ progress: `Téléchargement… ${++got}/${got + need.length}` });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return changed || got > 0;
  }

  /* ---------- state, scheduling ---------- */
  const listeners = new Set();
  const state = { connected: false, status: 'idle', pending: 0, last: null, error: '', progress: '' };
  function emit(p) { Object.assign(state, p); listeners.forEach((f) => { try { f(state); } catch (e) { console.error(e); } }); }
  let running = false, again = false, timer = null;
  const remoteListeners = new Set();

  function schedule(ms = 3000) { clearTimeout(timer); timer = setTimeout(sync, ms); }
  async function refreshPending() { emit({ pending: await FS.pendingCount() }); }

  async function sync(manual = false) {
    if (manual === true) deferredUntil = 0;
    clearTimeout(timer);
    if (!state.connected) return refreshPending();
    if (running) { again = true; return; }
    if (!navigator.onLine) { emit({ status: 'offline' }); return refreshPending(); }
    if (!hasToken()) { emit({ status: 'auth' }); return refreshPending(); }
    running = true; let changed = false;
    emit({ status: 'sync', error: '', progress: '' });
    try {
      const job = async () => { do { again = false; if (await syncOnce()) changed = true; } while (again); };
      if (navigator.locks) await navigator.locks.request('jcp-sync', job); else await job();
      const last = Date.now(); await kvSet('lastSync', last);
      emit({ status: 'ok', last, progress: '' });
    } catch (e) {
      if (e.review) { emit({ status: 'review', progress: '' }); return; }
      console.error(e);
      emit({ progress: '', ...(e.status === 401 ? { status: 'auth' } : e.status === 0 ? { status: 'offline' } : { status: 'error', error: e.message }) });
    } finally {
      running = false;
      await refreshPending();
      if (changed) remoteListeners.forEach((f) => f());
    }
  }

  async function init() {
    state.connected = !!(await kvGet('google'));
    state.last = await kvGet('lastSync');
    FS.onchange = () => { refreshPending(); if (state.connected) schedule(); };
    FS.fetchBlob = async (n) => {
      if (!n.driveId || !state.connected || !hasToken() || !navigator.onLine)
        throw new Error('Ce fichier n’est pas encore sur cet appareil : connecte-toi à Internet puis synchronise.');
      return fetchBlob(n);
    };
    addEventListener('online', () => sync());
    document.addEventListener('click', renewOnGesture, true);
    document.addEventListener('keydown', renewOnGesture, true);
    if (state.connected && hasToken() && !localStorage.getItem('jcp.email')) rememberEmail();
    addEventListener('offline', () => emit({ status: 'offline' }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
    setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 5 * 60 * 1000);
    if (state.connected && navigator.onLine) loadGis().catch(() => {});
    await refreshPending();
    if (state.connected) sync(); else emit({ status: 'idle' });
  }
  async function connect(chooseAccount = false) {
    await signIn(chooseAccount ? 'select_account' : '');
    await kvSet('google', { since: Date.now() });
    rememberEmail();
    state.connected = true;
    await sync();
  }
  // the account's address, so a renewed session goes straight to the same (pro) account
  async function rememberEmail() {
    try { const u = (await (await api('/about?fields=user(emailAddress)')).json()).user; if (u?.emailAddress) localStorage.setItem('jcp.email', u.emailAddress); } catch { /* ignore */ }
  }
  /* Google gives browser apps 1-hour sessions. Shortly before the end (or once it has ended), the next tap
     or key in the app renews it silently: a Google window opens and closes by itself, nothing to type. */
  let renewing = false, renewFail = 0;
  function renewOnGesture() {
    if (renewing || !state.connected || !navigator.onLine || !clientId() || !window.google?.accounts?.oauth2) return;
    if (token && exp - Date.now() > 10 * 60 * 1000) return;
    if (Date.now() - renewFail < 2 * 60 * 1000) return;
    renewing = true;
    signIn('').then(() => {
      if (!localStorage.getItem('jcp.email')) rememberEmail();
      if (state.status === 'auth') sync(); else emit({});
    }).catch(() => { renewFail = Date.now(); }).finally(() => { renewing = false; });
  }
  async function disconnect() {
    localStorage.removeItem('jcp.email');
    try { if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {}); } catch { /* ignore */ }
    clearToken(); await kvDel('google');
    emit({ connected: false, status: 'idle' });
  }

  /* ---------- Google Agenda: own "Not'axe" calendar + reading the main calendar ---------- */
  const CALAPI = 'https://www.googleapis.com/calendar/v3/calendars';
  const CAL_NAME = "Not'axe", CAL_FILE = 'agenda.json';
  async function enableAgenda() {
    localStorage.setItem('jcp.agenda', '1');
    await signIn(''); // asks only for the calendar permissions, the Drive one is kept
    if (!calGranted) throw new Error('L’accès à l’agenda n’a pas été autorisé (coche les deux cases proposées par Google).');
  }
  function disableAgenda() { localStorage.removeItem('jcp.agenda'); calGranted = false; kvDel('agenda'); }
  function calReady() {
    if (!wantsCal() || !calGranted) throw new Error('Autorise d’abord l’accès à l’agenda.');
    if (!hasToken()) throw new Error('Session Google expirée : reconnecte-toi.');
    if (!navigator.onLine) throw new Error('Hors ligne : l’agenda ne peut pas être modifié maintenant.');
  }
  async function calCall(url, opts) {
    try { return await api(url, opts); } catch (e) {
      if (e.status === 403 && /insufficient|scope/i.test(e.message)) { calGranted = false; throw new Error('Autorisation insuffisante : clique sur « Autoriser » dans la carte Agenda.'); }
      if (e.status === 403 && /disabled|not been used/i.test(e.message)) throw new Error('L’API Google Calendar n’est pas activée dans le projet Google Cloud.');
      if (e.status === 404 || e.status === 410) { const x = new Error('Introuvable dans Google Agenda.'); x.status = 404; throw x; }
      if (e.status === 403) throw new Error('Google refuse cette modification.');
      throw e;
    }
  }
  /* id of the "Not'axe" calendar: kept on this device and in agenda.json (synced with Drive, so all devices share it);
     created on first use, and again if it was deleted in Google Agenda */
  let calIdP = null;
  function notaxeCal() { return calIdP || (calIdP = findOrCreateCal().finally(() => { calIdP = null; })); }
  async function findOrCreateCal() {
    let id = await kvGet('agendaCal');
    if (!id) { try { id = (await FS.readJSON(await FS.root(), CAL_FILE))?.calendarId; } catch { /* none yet */ } }
    if (id) {
      try { await calCall(CALAPI + '/' + encodeURIComponent(id)); await kvSet('agendaCal', id); return id; }
      catch (e) { if (e.status !== 404) throw e; }
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
    const c = await (await calCall(CALAPI, { method: 'POST', json: { summary: CAL_NAME, description: 'Rendez-vous créés depuis Not’axe', timeZone: tz } })).json();
    await kvSet('agendaCal', c.id);
    await FS.write(await FS.root(), CAL_FILE, JSON.stringify({ calendarId: c.id, nom: CAL_NAME }, null, 1), 'application/json');
    return c.id;
  }
  const evUrl = (cal, id) => CALAPI + '/' + encodeURIComponent(cal) + '/events' + (id ? '/' + encodeURIComponent(id) : '');
  // ev: { id?, titre, lieu, description, journee, date, dateFin, debut 'HH:MM', fin 'HH:MM' }; with id, updates that event
  async function addEvent(ev) {
    calReady();
    const cal = await notaxeCal();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
    const body = { summary: ev.titre, location: ev.lieu || undefined, description: ev.description || undefined };
    if (ev.dossier) body.extendedProperties = { private: { dossier: ev.dossier, sec: ev.dossierSec || '' } }; // link to the Not'axe folder
    if (ev.journee) {
      const end = new Date((ev.dateFin || ev.date) + 'T12:00:00Z'); end.setUTCDate(end.getUTCDate() + 1);
      body.start = { date: ev.date }; body.end = { date: end.toISOString().slice(0, 10) };
    } else {
      body.start = { dateTime: `${ev.date}T${ev.debut}:00`, timeZone: tz };
      body.end = { dateTime: `${ev.dateFin || ev.date}T${ev.fin}:00`, timeZone: tz };
    }
    if (ev.id) { body.location = ev.lieu || ''; body.description = ev.description || ''; }
    try {
      const r = await calCall(evUrl(cal, ev.id), { method: ev.id ? 'PATCH' : 'POST', json: body });
      return r.json();
    } catch (e) { if (e.status === 404) throw new Error('Ce rendez-vous n’existe plus dans Google Agenda.'); throw e; }
  }
  async function deleteEvent(id) {
    calReady();
    try { await calCall(evUrl(await notaxeCal(), id), { method: 'DELETE' }); }
    catch (e) { if (e.status !== 404) throw e; } // already gone
  }
  // upcoming events of the "Not'axe" calendar and of the main calendar; the last result is kept for offline use
  async function events(days = 14) {
    const cached = await kvGet('agenda');
    if (!wantsCal()) return { off: true };
    if (!hasToken() || !calGranted) return { ...(cached || {}), needAuth: !hasToken() ? 'session' : 'scope' };
    const now = new Date(), max = new Date(Date.now() + days * 86400000);
    const q = new URLSearchParams({ timeMin: new Date(now.setHours(0, 0, 0, 0)).toISOString(), timeMax: max.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
    const map = (cal) => (e) => ({
      id: e.id, cal, titre: e.summary || '(sans titre)', lieu: e.location || '', lien: e.htmlLink || '', description: e.description || '',
      recurrent: !!e.recurringEventId, dossier: e.extendedProperties?.private?.dossier || '',
      debut: e.start?.dateTime || e.start?.date, fin: e.end?.dateTime || e.end?.date, journee: !e.start?.dateTime,
    });
    try {
      const nid = await notaxeCal();
      const [a, b] = await Promise.all([calCall(evUrl(nid) + '?' + q), calCall(evUrl('primary') + '?' + q)].map((p) => p.then((r) => r.json())));
      const list = [...(a.items || []).map(map('notaxe')), ...(b.items || []).map(map('principal'))].filter((e) => e.debut)
        .sort((x, y) => new Date(x.journee ? x.debut + 'T00:00:00' : x.debut) - new Date(y.journee ? y.debut + 'T00:00:00' : y.debut));
      const out = { list, date: Date.now() };
      await kvSet('agenda', out); return out;
    } catch (e) {
      if (/Autorisation insuffisante/.test(e.message)) return { ...(cached || {}), needAuth: 'scope' };
      if (/API Google Calendar/.test(e.message)) return { ...(cached || {}), needAuth: 'scope', error: e.message };
      if (e.status === 401) return { ...(cached || {}), needAuth: 'session' };
      return { ...(cached || {}), offline: true };
    }
  }

  const pub = {
    init, connect, disconnect, sync, reviewer: null, state, hasToken, clientId, enableAgenda, disableAgenda, events, addEvent, deleteEvent, agendaOn: wantsCal,
    setClientId: (v) => {
      const id = cleanId(v);
      if (id && id !== cleanId(window.GOOGLE_CLIENT_ID)) localStorage.setItem('jcp.clientId', id); else localStorage.removeItem('jcp.clientId');
      return id;
    },
    on: (f) => { listeners.add(f); f(state); },
    onRemoteChange: (f) => remoteListeners.add(f),
    _test: { syncOnce },
  };
  return pub;
})();
