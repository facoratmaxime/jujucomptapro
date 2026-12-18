/* Feature tickets: requests about the app itself (new feature, improvement, bug), with the part of the app
 * concerned, a description, attached files and a status. Data in "tickets.json" (merged ticket by ticket),
 * files in the "Tickets" folder; both synced with Google Drive. No deadline on purpose. */
'use strict';

const TK_STATUTS = [['nouveau', 'Nouveau'], ['preciser', 'À préciser'], ['encours', 'En cours'], ['plustard', 'Plus tard'], ['termine', 'Terminé'], ['abandonne', 'Abandonné']];
const TK_NATURES = [['fonction', 'Nouvelle fonctionnalité'], ['amelioration', 'Amélioration'], ['bug', 'Bug / erreur'], ['question', 'Question']];
const TK_AUTEURS = ['Justine', 'Maxime', 'Claude'];
const tkMe = () => localStorage.getItem('jcp.auteur') || '';
// who has to act on the ticket next ("destinataire"): stored as t.pour; older tickets get a sensible default
function tkPourDef(t) {
  const base = /^maxime-/.test(t.id || '') ? 'Maxime' : t.nature === 'question' && (t.auteur || 'Claude') === 'Claude' ? 'Justine' : 'Claude';
  // already answered by that person: the ticket is back with whoever asked
  const last = (t.echanges || []).filter((m) => m.a && !tkSysRe.test(m.t || '') && String(m.t || '').trim()).pop()?.a;
  return last && last === base && t.auteur && t.auteur !== last ? t.auteur : base;
}
const tkPour = (t) => t.pour || tkPourDef(t);
const tkSysRe = /^(Statut|Pour) :/; // status and recipient changes: small lines in the discussion, not answers
// after a reply from the person the ticket was for, it goes back to whoever asked
function tkHandOff(t, who) {
  const p = tkPour(t);
  if (p !== who || !t.auteur || t.auteur === who) return false;
  t.pour = t.auteur; (t.echanges ||= []).push({ d: Date.now() + 2, a: who, t: `Pour : ${p} → ${t.auteur}` }); return true;
}
const TK_ZONES = ['Acte', 'Formalité', 'Textes de référence', 'Documents', 'Accueil', 'Recherche', 'Glossaire', 'Contrôle de taxe', 'Fiche de paie (RH)',
  'À faire et agenda', 'Synchronisation Google Drive', 'Légifrance', 'Général'];
const tkLabel = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
// "Plus tard": kept for later (e.g. the hosting work, not needed while Not'axe is not sold), out of the open counts
const tkOpen = (t) => !['termine', 'abandonne', 'plustard'].includes(t.statut);

/* Claude's questions are published in the repository (data/questions.json) and become tickets "Q1, Q2…"
   the first time the list is opened; answers and status then live in tickets.json like any ticket. */
// tickets imported with a date only (shown at 01:00, midnight UTC) get the real time once it is known
function tkFixDate(e, x, add, key) {
  const t0 = e?.v ?? null;
  // recipient given in data/questions.json for a ticket imported before the field existed (set once, then the ticket's own)
  if (t0 && !t0.pour && x.pour && !(t0.echanges || []).length) add[key] = { ...t0, pour: x.pour };
  const t = add[key] || t0, at = Date.parse(x.cree);
  if (!t || !/T/.test(x.cree || '') || !at || t.cree === at || t.cree % 86400000) return;
  add[key] = { ...t, cree: at, ...(t.maj === t.cree ? { maj: at } : {}) };
}
async function tkImportQuestions() {
  if (typeof Params !== 'undefined' && Params.actif() !== 'test') return 0; // Claude's questions and backlog are for the TEST study
  let q = null;
  try { const r = await fetch('data/questions.json', { cache: 'no-cache' }); if (r.ok) { q = await r.json(); await kvSet('questions', q); } } catch { /* offline */ }
  if (!q) q = await kvGet('questions');
  if (!q?.questions) return 0;
  const data = await Shared.load('tickets'), add = {};
  for (const x of q.questions) {
    const key = 't:claude-' + x.id;
    if (key in data) { tkFixDate(data[key], x, add, key); continue; } // already imported (or deleted on purpose)
    add[key] = { id: 'claude-' + x.id, qnum: x.id.replace(/^q/i, ''), titre: x.titre, description: x.description, zone: x.zone || 'Général', nature: 'question',
      statut: 'nouveau', auteur: x.auteur || 'Claude', pour: x.pour || 'Justine', cree: Date.parse(x.cree) || Date.now(), maj: Date.parse(x.cree) || Date.now(), echanges: [] };
  }
  // other tickets written on behalf of someone (data/questions.json › tickets): their own id, numbered after the existing ones
  let n = Math.max(0, ...Object.values(data).map((e) => +(e?.v ?? e)?.num || 0));
  for (const x of q.tickets || []) {
    const key = 't:' + x.id;
    if (key in data) { tkFixDate(data[key], x, add, key); continue; }
    add[key] = { id: x.id, num: ++n, titre: x.titre, description: x.description, zone: x.zone || 'Général', nature: x.nature || 'fonction',
      statut: 'nouveau', auteur: x.auteur || 'Claude', ...(x.pour ? { pour: x.pour } : {}), cree: Date.parse(x.cree) || Date.now(), maj: Date.now(), echanges: [] };
  }
  if (Object.keys(add).length) await Shared.setMany('tickets', add);
  return Object.keys(add).length;
}
const tkMsgs = (t) => (t.echanges || []).filter((m) => !tkSysRe.test(m.t || '') && String(m.t || '').trim());
// shown number: Claude's questions Q1, Q2…; the other tickets are numbered by creation date, so every device shows the
// same numbers once synced (a number stored on one device could repeat one given on another before the sync)
const tkNum = (t) => (t.qnum ? 'Q' + t.qnum : t.rang || t.num);
const tkNumStored = (t) => (t.qnum ? 'Q' + t.qnum : t.num); // used in the files folder name, which must not change
const tkBare = (t) => { const { rang, ...x } = t; return x; };
const tkWho = (a) => (a ? `<span class="tkwho tkw-${String(a).toLowerCase()}">${a === 'Claude' ? '🤖 ' : ''}${esc(a)}</span>` : '');

const Tickets = {
  async list() {
    const all = (await Shared.all('tickets', 't:')).map((e) => ({ ...e.v })), fix = {}, said = []; // copies: the shown number is not stored
    all.filter((t) => !t.qnum && !/^claude-/.test(t.id || '')).sort((a, b) => (a.cree || 0) - (b.cree || 0) || String(a.id).localeCompare(String(b.id)))
      .forEach((t, i) => (t.rang = i + 1));
    for (const t of all) {
      let ch = false;
      // Claude's questions stay questions (an older screen without this nature saved them as "Nouvelle fonctionnalité")
      if ((t.qnum || /^claude-/.test(t.id || '')) && t.nature !== 'question') { t.nature = 'question'; ch = true; }
      // as soon as there is an answer (message, or a file on a question), the ticket is in progress
      if (t.statut === 'nouveau' && (tkMsgs(t).length || (t.nature === 'question' && t.nfiles))) { t.statut = 'encours'; ch = true; }
      // a release that settles the ticket closes it once, with Claude's note (reopening it afterwards is kept)
      for (const e of [...(self.CHANGELOG || [])].reverse()) for (const r of e.resout || []) { // oldest release first
        // by unique id (or its first 8+ characters); Claude's questions also by Q number, which is unique
        // r.ouvert: a reply from Claude that leaves the ticket open (r.pour: and hands it to someone); r.num + r.titre: a ticket whose id is not known yet
        const ref = String(r.t || r).replace(/^#/, ''), note = r.m || '';
        const hit = r.num ? +(t.rang || t.num) === +r.num && !t.qnum && (t.titre || '').trim() === r.titre
          : ref === t.id || (ref.length >= 8 && t.id.startsWith(ref)) || (t.qnum && ref === 'Q' + t.qnum);
        if (!hit || (t.resolu || {})[e.v]) continue;
        t.resolu = { ...(t.resolu || {}), [e.v]: true }; ch = true;
        // r.pour: the release also says who the ticket now waits on (Justine, Claude, Maxime)
        if (r.ouvert) {
          if (note) (t.echanges ||= []).push({ d: Date.now(), a: 'Claude', t: note });
          if (r.pour && r.pour !== tkPour(t)) { (t.echanges ||= []).push({ d: Date.now() + 1, a: 'Claude', t: `Pour : ${tkPour(t)} → ${r.pour}` }); t.pour = r.pour; }
          if (r.statut && r.statut !== t.statut) { (t.echanges ||= []).push({ d: Date.now() + 2, a: 'Claude', t: `Statut : ${tkLabel(TK_STATUTS, t.statut)} → ${tkLabel(TK_STATUTS, r.statut)}` }); t.statut = r.statut; }
          else if (note) tkHandOff(t, 'Claude');
          said.push([t, note || `Pour ${tkPour(t)}`]); if (t.statut === 'nouveau' && !r.statut) t.statut = 'encours'; t.maj = Date.now(); continue;
        }
        if (['termine', 'abandonne'].includes(t.statut)) continue;
        (t.echanges ||= []).push({ d: Date.now(), a: 'Claude', t: `Résolu dans la version ${e.v}.${note ? ' ' + note : ''}` },
          { d: Date.now() + 1, a: 'Claude', t: `Statut : ${tkLabel(TK_STATUTS, t.statut)} → Terminé` });
        t.statut = 'termine'; t.maj = Date.now(); said.push([t, `Terminé (version ${e.v}). ${note}`]);
      }
      if (ch) fix['t:' + t.id] = tkBare(t);
    }
    if (Object.keys(fix).length) await Shared.setMany('tickets', fix).catch(() => {});
    for (const [t, m] of said) tkNotify(t, m, 'Claude');
    return all.sort((a, b) => (b.maj || 0) - (a.maj || 0));
  },
  async get(id) { return (await Tickets.list()).find((t) => t.id === id) || null; },
  async save(t) { t.maj = Date.now(); await Shared.set('tickets', 't:' + t.id, tkBare(t)); },
  async remove(t) {
    await Shared.set('tickets', 't:' + t.id, null);
    const d = await Tickets.dir(t, false); if (d) await FS.remove(d);
  },
  // folder of the ticket's files: Tickets/<number> <id>. Older versions used other names ("#undefined claude-q",
  // "#Q2 claude-q"), all looked up here so files attached with them stay visible.
  names(t) {
    const short = t.id.slice(0, 8), own = `#${tkNumStored(t)} ${/^claude-/.test(t.id) ? t.id : short}`;
    const legacy = [...new Set([`#${tkNumStored(t)} ${short}`, `#${t.num} ${short}`])].filter((n) => n !== own);
    // "#undefined claude-q" was shared by all of Claude's questions: read from, never written to
    return { own, legacy: legacy.filter((n) => !n.startsWith('#undefined')), shared: legacy.filter((n) => n.startsWith('#undefined')) };
  },
  async dir(t, create = true) {
    try {
      const td = await FS.dir(await FS.root(), 'Tickets', create);
      const { own, legacy } = Tickets.names(t);
      for (const n of [own, ...legacy]) { const d = await FS.find(td, n); if (d && d.kind === 'directory') return d; }
      return create ? await FS.dir(td, own, true) : null;
    } catch (e) { if (!create && e.name === 'NotFoundError') return null; throw e; }
  },
  async files(t) {
    const out = [], d = await Tickets.dir(t, false);
    if (d) out.push(...(await FS.list(d)));
    try {
      const td = await FS.dir(await FS.root(), 'Tickets', false);
      for (const n of Tickets.names(t).shared) { const x = await FS.find(td, n); if (x && x.kind === 'directory') out.push(...(await FS.list(x))); }
    } catch { /* no Tickets folder yet */ }
    return out.filter((n) => n.kind === 'file');
  },
  async count() { if (!Tickets.imp) { Tickets.imp = true; await tkImportQuestions().catch(() => 0); } return (await Tickets.list()).filter(tkOpen).length; },
};

function tkBadge(k) { return `<span class="tkst tk-${k}">${esc(tkLabel(TK_STATUTS, k))}</span>`; }
function tkZone(z) { const k = z === 'Acte' ? 'acte' : z === 'Formalité' ? 'formalite' : ''; return `<span class="tkz ${k ? 'kb-' + k : ''}">${esc(z)}</span>`; }

/* ---------- notifications through ntfy (https://ntfy.sh): Justine subscribes to the topic in the ntfy app ----------
   The settings live in the shared "tickets" store, so every device of the office publishes to the same topic.
   Changes made by Justine herself are not announced to her. */
// with a GitHub token: ask GitHub to run .github/workflows/notify.yml, which sends the message from its servers
// (ntfy.sh refuses messages sent straight from a web page); without one: direct to the ntfy server
const TK_REPO = 'facoratmaxime/jujucomptapro';
function tkNtfyPost(c, title, message, tags, click) {
  if (c.token) {
    return fetch(`https://api.github.com/repos/${TK_REPO}/actions/workflows/notify.yml/dispatches`, { method: 'POST',
      headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'main', inputs: { topic: c.topic, title, message, click: click || '', tags: tags.join(',') } }) });
  }
  const q = new URLSearchParams({ title, tags: tags.join(',') }); if (click) q.set('click', click);
  return fetch(`${c.server.replace(/\/+$/, '')}/${encodeURIComponent(c.topic)}?${q}`, { method: 'POST', body: message });
}
async function tkNtfyCfg() { return (await Shared.get('tickets', 'cfg:ntfy')) || { server: 'https://ntfy.sh', topic: '', on: false, token: '' }; }
async function tkNotify(t, what, who) {
  try {
    const c = await tkNtfyCfg();
    if (!c.on || !c.topic || who === 'Justine') return;
    const click = location.origin + location.pathname + '#ticket/' + encodeURIComponent(t.id);
    await tkNtfyPost(c, `Not’axe · pour ${tkPour(t)} · #${tkNum(t)} ${t.titre}`.slice(0, 120), String(what).slice(0, 400), [who === 'Claude' ? 'robot' : 'ticket'], click);
  } catch { /* offline or blocked: the change is still in the ticket */ }
}

async function viewTickets() {
  current = 'tickets'; renderNav(); rerender = () => viewTickets(); formDirty = false;
  const added = await tkImportQuestions().catch(() => 0);
  if (added) toast(`${added} nouvelle(s) question(s) de Claude dans les tickets`, 4000);
  const all = await Tickets.list();
  const f = viewTickets.f || { st: 'ouverts', z: '', q: '', n: '', a: '', p: '' };
  const shown = all.filter((t) => (f.st === 'ouverts' ? tkOpen(t) : f.st === 'tous' ? true : t.statut === f.st)
    && (!f.z || t.zone === f.z) && (!f.n || t.nature === f.n) && (!f.a || t.auteur === f.a) && (!f.p || tkPour(t) === f.p) && (!f.q || (t.titre + ' ' + t.description).toLowerCase().includes(f.q.toLowerCase())));
  const cnt = (k) => all.filter((t) => t.statut === k).length;
  $('#main').innerHTML = `<div class="hhead"><h2>🎫 Tickets <span class="muted">(${all.filter(tkOpen).length} ouvert(s))</span></h2><span class="row"><button class="sec" id="tkCopy" title="Télécharge un ZIP avec les réponses et les fichiers joints (et copie le texte), à joindre à la conversation avec Claude">📋 Réponses pour Claude</button><button class="sec" id="tkBell" title="Notifications des changements de tickets (application ntfy)">🔔</button><button id="tkNew">＋ Nouveau ticket</button></span></div>
    <div id="tkNtfy"></div>
    <div class="tkpour">${TK_AUTEURS.map((a) => { const n = all.filter((t) => tkOpen(t) && tkPour(t) === a).length;
      return `<button class="chip ${f.p === a ? 'princ' : ''}" data-po="${a}" title="Tickets ouverts qui attendent ${a}">À traiter par ${a} <b>${n}</b></button>`; }).join('')}</div>
    <p class="muted">Idées, améliorations et erreurs à corriger dans Not’axe. Chaque ticket précise la partie concernée, une description, des fichiers (captures d’écran, PDF d’exemple…) et son statut.</p>
    <div class="card"><div class="tkfil">
      ${[['ouverts', `Ouverts (${all.filter(tkOpen).length})`], ...TK_STATUTS.map(([k, l]) => [k, `${l} (${cnt(k)})`]), ['tous', `Tous (${all.length})`]]
        .map(([k, l]) => `<button class="chip ${f.st === k ? 'princ' : ''}" data-st="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="row"><select id="tkZ"><option value="">Toutes les parties</option>${TK_ZONES.map((z) => `<option ${f.z === z ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>
        <select id="tkNa"><option value="">Toutes natures</option>${TK_NATURES.map(([k, l]) => `<option value="${k}" ${f.n === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="tkAu"><option value="">Tous les auteurs</option>${TK_AUTEURS.map((a) => `<option ${f.a === a ? 'selected' : ''}>${a}</option>`).join('')}</select>
        <select id="tkPo"><option value="">Tous les destinataires</option>${TK_AUTEURS.map((a) => `<option value="${a}" ${f.p === a ? 'selected' : ''}>Pour ${a}</option>`).join('')}</select>
        <input type="search" id="tkQ" class="grow" placeholder="Rechercher dans les tickets…" value="${esc(f.q)}"></div>
      <div class="list">${shown.map((t) => `<button class="item tkrow" data-t="${esc(t.id)}"><span class="t"><b>#${tkNum(t)}</b> ${esc(t.titre)}
          <br><span class="tkmeta">${tkWho(t.auteur)}<span class="tkto">→</span>${tkWho(tkPour(t))} ${tkZone(t.zone)} <span class="muted sm">${esc(tkLabel(TK_NATURES, t.nature))}${t.nfiles ? ` · 📎 ${t.nfiles}` : ''}${(t.echanges || []).length ? ` · 💬 ${t.echanges.length}` : ''}</span></span></span>
          <span class="tkr">${tkBadge(t.statut)}<span class="muted sm">${when(t.maj)}</span></span></button>`).join('')
        || `<p class="muted">${all.length ? 'Aucun ticket avec ces filtres.' : 'Aucun ticket pour l’instant. Crée le premier avec « Nouveau ticket ».'}</p>`}</div></div>`;
  $('#tkNew').onclick = () => viewTicket(null);
  $('#tkBell').onclick = async () => {
    const box = $('#tkNtfy'); if (box.innerHTML) { box.innerHTML = ''; return; }
    const c = await tkNtfyCfg();
    if (!c.topic) c.topic = 'notaxe-' + Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
    box.innerHTML = `<div class="card"><h3>🔔 Notifications des tickets</h3>
      <p class="muted sm">Avec l’application gratuite <b>ntfy</b> (Android, iPhone), Justine reçoit une notification à chaque nouveau message, changement de statut ou ticket réglé par une version (pas pour ses propres changements). Dans ntfy : « + » puis le sujet ci-dessous. Le nom du sujet fait office de mot de passe : ne le diffuse pas, et les notifications ne reprennent que le titre et le message du ticket.</p>
      <label class="row"><input type="checkbox" id="nfOn" ${c.on ? 'checked' : ''}> Envoyer les notifications</label>
      <div class="ptrow"><div><label>Sujet ntfy</label><input type="text" id="nfTopic" value="${esc(c.topic)}"></div>
        <div><label>Jeton GitHub (envoi par GitHub)</label><input type="password" id="nfTok" value="${esc(c.token || '')}" autocomplete="off" placeholder="github_pat_…"></div></div>
      <p class="muted sm">ntfy.sh refuse les envois faits directement depuis une page web : Not’axe demande donc à GitHub d’envoyer la notification (20 à 60 secondes de délai). Le jeton se crée sur GitHub › Settings › Developer settings › Fine-grained tokens, limité au dépôt <b>jujucomptapro</b> avec la seule permission <b>Actions : Read and write</b>. Il est enregistré dans tes données (Drive), jamais dans le code.</p>
      <details><summary class="muted sm">Envoi direct (sans GitHub)</summary><label>Serveur ntfy</label><input type="text" id="nfSrv" value="${esc(c.server)}"></details>
      <p><button id="nfSave">Enregistrer</button> <button class="sec" id="nfTest">Envoyer un test</button> <button class="sec" id="nfCopy">Copier le sujet</button></p></div>`;
    const get = () => ({ on: $('#nfOn').checked, topic: $('#nfTopic').value.trim(), server: $('#nfSrv').value.trim() || 'https://ntfy.sh', token: $('#nfTok').value.trim() });
    $('#nfSave').onclick = async () => { await Shared.set('tickets', 'cfg:ntfy', get()); toast('Notifications enregistrées ✓ (partagées avec les autres appareils par le Drive)'); };
    $('#nfCopy').onclick = async () => { try { await navigator.clipboard.writeText(get().topic); toast('Sujet copié ✓'); } catch { prompt('Sujet ntfy', get().topic); } };
    $('#nfTest').onclick = async () => {
      const g = get();
      try {
        const r = await tkNtfyPost(g, 'Not’axe', 'Test : les notifications des tickets arrivent bien ✓', ['ticket']);
        toast(r.ok ? (g.token ? 'Test confié à GitHub ✓ : il doit arriver dans ntfy d’ici une minute.' : 'Test envoyé ✓ : il doit arriver dans ntfy.')
          : g.token ? `GitHub a refusé (${r.status}) : ${r.status === 401 ? 'jeton invalide ou expiré' : r.status === 403 || r.status === 404 ? 'le jeton n’a pas la permission Actions (Read and write) sur jujucomptapro' : 'réessaie plus tard'}.` : 'Le serveur ntfy a refusé le test (' + r.status + ').', 7000);
      } catch (e) { toast(`Impossible de joindre ${g.token ? 'GitHub' : g.server} : ${navigator.onLine ? 'bloqué par le réseau, le DNS ou une extension du navigateur' : 'appareil hors ligne'} (${e.message}).`, 9000); }
    };
  };
  $('#tkCopy').onclick = async () => {
    // everything Claude should read: answered or edited questions (whoever is shown as author, answers may sit in
    // the exchanges or straight in the question text) and the other tickets, with their text and exchanges
    const orig = {}; ((await kvGet('questions'))?.questions || []).forEach((x) => (orig['claude-' + x.id] = (x.description || '').trim()));
    const msgs = tkMsgs;
    const edited = (t) => t.id in orig && (t.description || '').trim() !== orig[t.id];
    const qs = all.filter((t) => t.nature !== 'question' || msgs(t).length || edited(t) || t.nfiles || t.statut !== 'nouveau')
      .sort((x, y) => (x.qnum ? 0 : 1) - (y.qnum ? 0 : 1) || (+x.qnum || +x.num || 0) - (+y.qnum || +y.num || 0));
    const fn = {}; for (const t of qs) if (t.nfiles) fn[t.id] = (await Tickets.files(t)).map((n) => n.name).join(', ');
    if (!qs.length) { toast('Aucune réponse ni modification dans les tickets pour l’instant.'); return; }
    const txt = 'Tickets Not’axe (' + new Date().toLocaleString('fr-FR') + ')\n\n' + qs.map((t) => `#${tkNum(t)} ${t.titre}\nID : ${t.id} · Nature : ${tkLabel(TK_NATURES, t.nature)} · Statut : ${tkLabel(TK_STATUTS, t.statut)}${t.auteur ? ' · Auteur : ' + t.auteur : ''} · Pour : ${tkPour(t)}\n`
      + (t.nature !== 'question' || edited(t) ? `Texte${edited(t) ? ' (modifié)' : ''} : ${(t.description || '').trim() || '—'}\n` : '')
      + (t.nfiles ? `Fichiers joints : ${fn[t.id] || t.nfiles} (dans le ZIP)\n` : '')
      + msgs(t).map((m) => `- ${m.a || '?'} (${new Date(m.d).toLocaleDateString('fr-FR')}) : ${m.t}`).join('\n')).join('\n\n');
    let copied = true; try { await navigator.clipboard.writeText(txt); } catch { copied = false; }
    // one ZIP with the text and every attached file, to drop into the conversation with Claude
    const entries = [{ name: 'Réponses pour Claude.txt', data: txt }], clean = (x) => String(x).replace(/[\\/:*?"<>|]/g, '-');
    const seen = new Set(); // a file shared by several tickets (older versions) goes in once
    for (const t of qs) for (const n of (t.nfiles ? await Tickets.files(t) : [])) {
      if (seen.has(n.id)) continue; seen.add(n.id);
      try { entries.push({ name: `${clean('#' + tkNum(t))}/${clean(n.name)}`, data: await FS.blob(n) }); } catch { /* file not on this device yet */ }
    }
    const nf = entries.length - 1, day = new Date().toLocaleDateString('fr-FR').replace(/\//g, '-');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await Zip.make(entries)); a.download = `Not'axe réponses pour Claude ${day}.zip`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(`${qs.length} ticket(s)${nf ? ` et ${nf} fichier(s)` : ''} dans le ZIP téléchargé${copied ? ', texte aussi copié' : ''} : joins le ZIP à la conversation avec Claude ✓`, 7000);
  };
  $('#main').querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { viewTickets.f = { ...f, st: b.dataset.st }; viewTickets(); }));
  $('#tkZ').onchange = (e) => { viewTickets.f = { ...f, z: e.target.value }; viewTickets(); };
  $('#tkNa').onchange = (e) => { viewTickets.f = { ...f, n: e.target.value }; viewTickets(); };
  $('#tkAu').onchange = (e) => { viewTickets.f = { ...f, a: e.target.value }; viewTickets(); };
  $('#tkPo').onchange = (e) => { viewTickets.f = { ...f, p: e.target.value }; viewTickets(); };
  $('#main').querySelectorAll('[data-po]').forEach((b) => (b.onclick = () => { viewTickets.f = { ...f, p: f.p === b.dataset.po ? '' : b.dataset.po }; viewTickets(); }));
  $('#tkQ').oninput = (e) => { clearTimeout(viewTickets.tm); viewTickets.tm = setTimeout(() => { viewTickets.f = { ...f, q: e.target.value }; viewTickets().then(() => { const q = $('#tkQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 250); };
  $('#main').querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => viewTicket(b.dataset.t)));
}

// ticket fields; on an existing ticket the text is folded away (it is shown as the first message)
function tkForm(t, rows, fold) {
  const d = `<label for="tkD">${fold ? '' : 'Description'}</label><textarea id="tkD" rows="${rows}" placeholder="Ce qui se passe, ce que tu voudrais, sur quel acte ou quelle formalité… Tu peux coller une capture d’écran ici (Ctrl+V).">${esc(t.description)}</textarea>`;
  return `<label for="tkT">Titre</label><input type="text" id="tkT" value="${esc(t.titre)}" placeholder="ex. : afficher le total TTC dans la fiche d’acte">
      <div class="tkgrid">
        <div><label for="tkZo">Partie concernée</label><select id="tkZo">${TK_ZONES.map((z) => `<option ${t.zone === z ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></div>
        <div><label for="tkN">Nature</label><select id="tkN">${TK_NATURES.map(([k, l]) => `<option value="${k}" ${t.nature === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div><label for="tkA">Auteur</label><select id="tkA"><option value="">—</option>${TK_AUTEURS.map((a) => `<option ${t.auteur === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        <div><label for="tkPr">Pour (destinataire)</label><select id="tkPr">${TK_AUTEURS.map((a) => `<option ${tkPour(t) === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        <div><label for="tkS">Statut</label><select id="tkS">${TK_STATUTS.map(([k, l]) => `<option value="${k}" ${t.statut === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      </div>${fold ? `<details class="tkedit"><summary>✎ Modifier le texte ${t.nature === 'question' ? 'de la question' : 'de la demande'}</summary>${d}</details>` : d}`;
}
// one message of the discussion: mine on the right, the others on the left, status changes as a small line
function tkBubble(m, first, label) {
  const at = new Date(m.d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  if (!first && tkSysRe.test(m.t)) return `<div class="tksys">${esc(m.t)}${m.a ? ' · ' + esc(m.a) : ''} · ${at}</div>`;
  const a = m.a || '', side = a && a === tkMe() ? 'me' : 'them';
  return `<div class="${first ? 'tkbub tkq' : 'jent tkbub'} ${side} tka-${(a || 'x').toLowerCase()}">
      <div class="tkbh">${a ? `<b>${esc(a)}</b>` : '<b>?</b>'}${label ? ` <span class="tkql">${label}</span>` : ''} <span class="muted sm">${at}</span></div>
      <div class="tkbt">${esc(m.t)}</div></div>`;
}

// drafts of replies, per ticket (kept for the session, also across a reload)
function tkDraft(id, val) {
  const k = 'jcp.tkdraft.' + id;
  try { if (val === undefined) return sessionStorage.getItem(k) || ''; val ? sessionStorage.setItem(k, val) : sessionStorage.removeItem(k); } catch { /* private mode */ }
  return val || '';
}
async function viewTicket(id) {
  current = 'tickets'; renderNav(); formDirty = false;
  const all = await Tickets.list();
  let t = id ? await Tickets.get(id) : null;
  const isNew = !t;
  if (isNew) t = { id: uid(), num: Math.max(0, ...all.map((x) => +x.num || 0)) + 1, titre: '', zone: 'Général', nature: 'fonction', statut: 'nouveau', description: '', cree: Date.now(), echanges: [], auteur: tkMe() };
  rerender = isNew ? null : () => viewTicket(id);
  const files = isNew ? [] : await Tickets.files(t);
  const img = (n) => /\.(png|jpe?g|gif|webp)$/i.test(n.name);
  $('#main').innerHTML = `<div class="ftop"><button class="sec" id="tkBack">← Tickets</button>
      <div class="fttl"><h2>${isNew ? 'Nouveau ticket' : `#${tkNum(t)} ${esc(t.titre)}`}</h2>${isNew ? '' : `<div class="fmeta">${tkBadge(t.statut)} ${tkWho(t.auteur)}<span class="tkto">→</span>${tkWho(tkPour(t))} <span class="muted sm">créé ${when(t.cree)} · modifié ${when(t.maj)} · ID <code class="tkid">${esc(t.id)}</code></span></div>`}</div>
      <div class="factions">${isNew ? '' : '<button class="sec small" id="tkLnk" title="Copier le lien de ce ticket">🔗 Lien</button><button class="sec small" id="tkDel">🗑 Supprimer</button>'}<button id="tkSave">${isNew ? 'Créer le ticket' : 'Enregistrer'}</button></div></div>
    <div class="fgrid two">${isNew ? `<div class="fcol"><div class="card">${tkForm(t, 10)}</div></div>` : `<div class="fcol"><div class="card tkchat"><h3>${t.nature === 'question' ? 'Question et réponses' : 'Discussion'}</h3>
        <div class="tkthread">${tkBubble({ d: t.cree, a: t.auteur, t: t.description || '(pas de texte)' }, true, t.nature === 'question' ? 'Question' : 'Demande')}
          ${(t.echanges || []).map((m) => tkBubble(m)).join('')}</div>
        <div class="tkreply"><textarea id="tkMsg" rows="2" placeholder="${t.nature === 'question' ? 'Ta réponse…' : 'Écrire un message…'}"></textarea>
          <div class="tkmsgrow"><label class="muted sm">De <select id="tkMsgA">${TK_AUTEURS.map((a) => `<option ${(tkMe() || 'Justine') === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label><button id="tkMsgOk">${t.nature === 'question' ? 'Répondre' : 'Envoyer'}</button></div></div>
      </div></div>`}<div class="fcol">
      ${isNew ? '' : `<div class="card"><h3>Détails</h3>${tkForm(t, 6, true)}</div>`}
      <div class="card"><h3>Fichiers <span class="muted sm">${files.length || ''}</span></h3>
        <div class="tkfiles">${files.map((n) => `<div class="tkf" data-f="${esc(n.id)}">${img(n) ? `<img class="tkimg" data-f="${esc(n.id)}" alt="">` : '<span class="tkfi">📄</span>'}
          <button class="linkbtn tkopen" title="Ouvrir">${esc(n.name)}</button><span class="muted sm">${fmtSize(n.size || 0)}</span><button class="ghost tkfdel" title="Retirer">🗑</button></div>`).join('') || '<p class="muted">Aucun fichier.</p>'}</div>
        <p><label class="btn sec">Ajouter des fichiers<input type="file" id="tkAdd" multiple hidden></label> <span class="muted sm">ou colle une capture d’écran dans le texte ou la réponse. Ta réponse en cours est gardée.</span></p></div>
    </div></div>`;
  const dirty = () => { formDirty = true; $('#tkSave').classList.add('dirty'); };
  ['#tkT', '#tkD'].forEach((s) => ($(s).oninput = dirty)); ['#tkZo', '#tkN', '#tkS', '#tkA', '#tkPr'].forEach((s) => ($(s).onchange = dirty));
  const read = () => ({ ...t, titre: $('#tkT').value.trim(), zone: $('#tkZo').value, nature: $('#tkN').value, statut: $('#tkS').value, auteur: $('#tkA').value, pour: $('#tkPr').value, description: $('#tkD').value });
  const save = async (quiet) => {
    const v = read();
    if (!v.titre) { toast('Donne un titre au ticket.'); $('#tkT').focus(); return false; }
    if (isNew && v.auteur) localStorage.setItem('jcp.auteur', v.auteur);
    if (!isNew && v.pour !== tkPour(t)) (v.echanges ||= []).push({ d: Date.now() - 1, a: tkMe() || undefined, t: `Pour : ${tkPour(t)} → ${v.pour}` });
    if (v.statut !== t.statut && !isNew) (v.echanges ||= []).push({ d: Date.now(), a: tkMe() || undefined, t: `Statut : ${tkLabel(TK_STATUTS, t.statut)} → ${tkLabel(TK_STATUTS, v.statut)}` });
    v.nfiles = (await Tickets.files(v)).length;
    const was = t.statut, wasPour = tkPour(t);
    await Tickets.save(v); formDirty = false; Object.assign(t, v);
    if (isNew) tkNotify(v, `Nouveau ticket${v.auteur ? ' de ' + v.auteur : ''} : ${v.description || ''}`, v.auteur || tkMe());
    else if (v.pour !== wasPour && v.statut === was) tkNotify(v, `Ticket pour ${v.pour}`, tkMe());
    else if (v.statut !== was) tkNotify(v, `Statut : ${tkLabel(TK_STATUTS, was)} → ${tkLabel(TK_STATUTS, v.statut)}`, tkMe());
    if (!quiet) toast(isNew ? "Ticket créé ✓" : 'Ticket enregistré ✓');
    return true;
  };
  $('#tkSave').onclick = async () => { if (await save()) viewTicket(t.id); };
  $('#tkBack').onclick = () => { if (leave()) viewTickets(); };
  if ($('#tkLnk')) $('#tkLnk').onclick = copyLink;
  if ($('#tkDel')) $('#tkDel').onclick = async () => {
    if (!confirm(`Supprimer le ticket #${tkNum(t)} « ${t.titre} » et ses ${files.length} fichier(s) ?`)) return;
    await Tickets.remove(t); formDirty = false; toast('Ticket supprimé'); viewTickets();
  };
  // files: a new ticket is created first so its files have a folder
  const addFiles = async (list) => {
    if (!list.length) return;
    if (isNew || formDirty) { if (!(await save(true))) return; }
    const d = await Tickets.dir(t);
    for (const f of list) { try { await FS.copyInto(d, await memCopy(f)); } catch (e) { toast(`${f.name} : ${e.message}`, 5000); } }
    t.nfiles = (await Tickets.files(t)).length; if (t.nature === 'question' && t.statut === 'nouveau') t.statut = 'encours'; await Tickets.save(t);
    toast(`${list.length} fichier(s) ajouté(s) ✓`); viewTicket(t.id);
  };
  $('#tkAdd').onchange = (e) => addFiles([...e.target.files]);
  // a reply being written survives the screen being redrawn (adding a file, a sync…): kept until it is sent
  const msg = $('#tkMsg');
  if (msg) {
    msg.value = tkDraft(t.id);
    msg.addEventListener('input', () => tkDraft(t.id, msg.value));
    if (msg.value) { msg.focus(); msg.setSelectionRange(msg.value.length, msg.value.length); }
  }
  const pasteImgs = (e) => {
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    e.preventDefault();
    const stamp = new Date().toLocaleString('fr-FR').replace(/[/:]/g, '-').replace(/\s+/g, ' ');
    addFiles(imgs.map((f, i) => new File([f], `Capture ${stamp}${imgs.length > 1 ? ' ' + (i + 1) : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type })));
  };
  $('#tkD').addEventListener('paste', pasteImgs);
  if (msg) msg.addEventListener('paste', pasteImgs);
  $('#main').querySelectorAll('.tkf').forEach((row) => {
    const n = files.find((x) => x.id === row.dataset.f);
    row.querySelector('.tkopen').onclick = () => openFile(n);
    row.querySelector('.tkfdel').onclick = async () => { if (!confirm(`Retirer « ${n.name} » du ticket ?`)) return; await FS.remove(n); t.nfiles = files.length - 1; await Tickets.save(t); viewTicket(t.id); };
    const im = row.querySelector('.tkimg');
    if (im) FS.blob(n).then((b) => { im.src = URL.createObjectURL(b); im.onclick = () => openFile(n); }).catch(() => im.remove());
  });
  if ($('#tkMsgOk')) $('#tkMsgOk').onclick = async () => {
    const m = $('#tkMsg').value.trim(); if (!m) return $('#tkMsg').focus();
    const who = $('#tkMsgA').value; localStorage.setItem('jcp.auteur', who);
    const cur = (await Tickets.get(t.id)) || t; (cur.echanges ||= []).push({ d: Date.now(), a: who, t: m });
    if (cur.statut === 'nouveau') { cur.statut = 'encours'; cur.echanges.push({ d: Date.now() + 1, a: who, t: 'Statut : Nouveau → En cours' }); } // answered: in progress
    const v = { ...cur, ...(formDirty ? read() : {}) }; tkHandOff(v, who);
    await Tickets.save(v); formDirty = false;
    tkDraft(t.id, ''); tkNotify(cur, `${who} : ${m}`, who); viewTicket(t.id);
  };
  if ($('#tkMsg')) $('#tkMsg').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#tkMsgOk').click(); };
  const th = $('.tkthread'); if (th) th.scrollTop = th.scrollHeight;
  if (isNew) $('#tkT').focus();
}
