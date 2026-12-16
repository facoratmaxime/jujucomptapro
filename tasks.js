/* To-do list, kept in "taches.json" at the root of the Not'axe folder (synced with Google Drive).
 * Each task carries its own update time, so copies made on two devices are merged task by task. */
'use strict';

const Tasks = (() => {
  const FILE = 'taches.json';
  const isTasksFile = (n) => n.kind === 'file' && /^taches(?: \(conflit[^)]*\))?\.json$/.test(n.name);
  let cache = null;

  async function load() {
    const root = await FS.root();
    const files = (await FS.list(root)).filter(isTasksFile);
    const byId = new Map();
    for (const f of files) {
      let arr = [];
      try { arr = JSON.parse(await FS.text(f)).taches || []; } catch { /* unreadable copy */ }
      for (const t of arr) { const o = byId.get(t.id); if (!o || (t.u || 0) > (o.u || 0)) byId.set(t.id, t); }
    }
    cache = [...byId.values()];
    // conflict copies (two devices edited offline): merged above, the copies are removed
    if (files.some((f) => f.name !== FILE)) { await save(cache); for (const f of files.filter((x) => x.name !== FILE)) await FS.remove(f); }
    return cache.filter((t) => !t.deleted);
  }
  async function save(list) {
    cache = list;
    // deleted tasks are kept 60 days as tombstones, so a copy from another device does not bring them back
    const keep = list.filter((t) => !t.deleted || Date.now() - (t.u || 0) < 60 * 86400000);
    await FS.write(await FS.root(), FILE, JSON.stringify({ version: 1, taches: keep }, null, 1), 'application/json');
  }
  async function upsert(task) {
    const all = cache || (await load(), cache);
    const t = { ...task, u: Date.now() };
    const i = all.findIndex((x) => x.id === t.id);
    if (i >= 0) all[i] = { ...all[i], ...t }; else all.push({ id: uid(), cree: Date.now(), done: false, prio: 'normale', ...t });
    await save(all);
  }
  async function remove(id) { await upsert({ id, deleted: true }); }

  const todayStr = () => new Date().toISOString().slice(0, 10);
  function group(list) {
    const d = todayStr(), w = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const open = list.filter((t) => !t.done);
    const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (b.prio === 'haute') - (a.prio === 'haute') || (a.cree || 0) - (b.cree || 0);
    return {
      retard: open.filter((t) => t.due && t.due < d).sort(byDue),
      aujourdhui: open.filter((t) => t.due === d).sort(byDue),
      semaine: open.filter((t) => t.due && t.due > d && t.due <= w).sort(byDue),
      plustard: open.filter((t) => t.due && t.due > w).sort(byDue),
      sansdate: open.filter((t) => !t.due).sort(byDue),
      faites: list.filter((t) => t.done).sort((a, b) => (b.fait || 0) - (a.fait || 0)),
    };
  }
  const counts = (list) => { const g = group(list); return { retard: g.retard.length, aujourdhui: g.aujourdhui.length, ouvertes: list.filter((t) => !t.done).length }; };

  return { load, upsert, remove, group, counts, todayStr, FILE };
})();
