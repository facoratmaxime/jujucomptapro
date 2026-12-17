/* Small key/value stores kept as JSON files at the root of the Not'axe folder (synced with Google Drive).
 * Each key carries its own update time: copies edited on two devices are merged key by key. */
'use strict';

const Shared = (() => {
  const cache = new Map(); // name -> { k: { v, u } }
  // the studies' list and settings are shared by every study (Commun); the other stores belong to the active study
  const dirOf = (name) => (name === 'parametres' ? FS.commun() : FS.root());
  const fileRe = (name) => new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: \\(conflit[^)]*\\))?\\.json$');

  async function load(name) {
    const root = await dirOf(name), re = fileRe(name);
    const files = (await FS.list(root)).filter((n) => n.kind === 'file' && re.test(n.name));
    const data = {};
    for (const f of files) {
      let o = {}; try { o = JSON.parse(await FS.text(f)) || {}; } catch { /* unreadable copy */ }
      for (const [k, e] of Object.entries(o)) if (e && typeof e === 'object' && 'u' in e && (!data[k] || e.u > data[k].u)) data[k] = e;
    }
    cache.set(name, data);
    if (files.some((f) => f.name !== name + '.json')) { await save(name); for (const f of files.filter((x) => x.name !== name + '.json')) await FS.remove(f); }
    return data;
  }
  async function save(name) {
    const data = cache.get(name) || {};
    // removed keys are kept 60 days, so an older copy from another device does not bring them back
    for (const [k, e] of Object.entries(data)) if (e.v == null && Date.now() - e.u > 60 * 86400000) delete data[k];
    await FS.write(await dirOf(name), name + '.json', JSON.stringify(data), 'application/json');
  }
  const data = async (name) => cache.get(name) || load(name);
  async function get(name, key) { return (await data(name))[key]?.v ?? null; }
  async function all(name, prefix = '') {
    return Object.entries(await data(name)).filter(([k, e]) => k.startsWith(prefix) && e.v != null).map(([k, e]) => ({ key: k, ...e }));
  }
  async function set(name, key, value) {
    const d = await data(name); d[key] = { v: value, u: Date.now() }; await save(name);
  }
  // several keys at once (one file write)
  async function setMany(name, obj) {
    const d = await data(name), u = Date.now();
    for (const [k, v] of Object.entries(obj)) d[k] = { v, u };
    await save(name);
  }
  const forget = () => cache.clear(); // after a sync brought newer files

  return { load, get, all, set, setMany, forget };
})();
