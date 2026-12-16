/* Feature tickets: requests about the app itself (new feature, improvement, bug), with the part of the app
 * concerned, a description, attached files and a status. Data in "tickets.json" (merged ticket by ticket),
 * files in the "Tickets" folder; both synced with Google Drive. No deadline on purpose. */
'use strict';

const TK_STATUTS = [['nouveau', 'Nouveau'], ['preciser', 'À préciser'], ['encours', 'En cours'], ['termine', 'Terminé'], ['abandonne', 'Abandonné']];
const TK_NATURES = [['fonction', 'Nouvelle fonctionnalité'], ['amelioration', 'Amélioration'], ['bug', 'Bug / erreur']];
const TK_ZONES = ['Acte', 'Formalité', 'Textes de référence', 'Documents', 'Accueil', 'Recherche', 'Glossaire', 'Contrôle de taxe', 'Fiche de paie (RH)',
  'À faire et agenda', 'Synchronisation Google Drive', 'Légifrance', 'Général'];
const tkLabel = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
const tkOpen = (t) => t.statut !== 'termine' && t.statut !== 'abandonne';

const Tickets = {
  async list() { return (await Shared.all('tickets', 't:')).map((e) => e.v).sort((a, b) => (b.maj || 0) - (a.maj || 0)); },
  async get(id) { return Shared.get('tickets', 't:' + id); },
  async save(t) { t.maj = Date.now(); await Shared.set('tickets', 't:' + t.id, t); },
  async remove(t) {
    await Shared.set('tickets', 't:' + t.id, null);
    const d = await Tickets.dir(t, false); if (d) await FS.remove(d);
  },
  // folder of the ticket's files: Tickets/<number> <id>
  async dir(t, create = true) {
    try {
      const td = await FS.dir(await FS.root(), 'Tickets', create);
      return await FS.dir(td, `#${t.num} ${t.id.slice(0, 8)}`, create);
    } catch (e) { if (!create && e.name === 'NotFoundError') return null; throw e; }
  },
  async files(t) { const d = await Tickets.dir(t, false); return d ? (await FS.list(d)).filter((n) => n.kind === 'file') : []; },
  async count() { return (await Tickets.list()).filter(tkOpen).length; },
};

function tkBadge(k) { return `<span class="tkst tk-${k}">${esc(tkLabel(TK_STATUTS, k))}</span>`; }
function tkZone(z) { const k = z === 'Acte' ? 'acte' : z === 'Formalité' ? 'formalite' : ''; return `<span class="tkz ${k ? 'kb-' + k : ''}">${esc(z)}</span>`; }

async function viewTickets() {
  current = 'tickets'; renderNav(); rerender = () => viewTickets(); formDirty = false;
  const all = await Tickets.list();
  const f = viewTickets.f || { st: 'ouverts', z: '', q: '' };
  const shown = all.filter((t) => (f.st === 'ouverts' ? tkOpen(t) : f.st === 'tous' ? true : t.statut === f.st)
    && (!f.z || t.zone === f.z) && (!f.q || (t.titre + ' ' + t.description).toLowerCase().includes(f.q.toLowerCase())));
  const cnt = (k) => all.filter((t) => t.statut === k).length;
  $('#main').innerHTML = `<div class="hhead"><h2>🎫 Tickets <span class="muted">(${all.filter(tkOpen).length} ouvert(s))</span></h2><button id="tkNew">＋ Nouveau ticket</button></div>
    <p class="muted">Idées, améliorations et erreurs à corriger dans Not’axe. Chaque ticket précise la partie concernée, une description, des fichiers (captures d’écran, PDF d’exemple…) et son statut.</p>
    <div class="card"><div class="tkfil">
      ${[['ouverts', `Ouverts (${all.filter(tkOpen).length})`], ...TK_STATUTS.map(([k, l]) => [k, `${l} (${cnt(k)})`]), ['tous', `Tous (${all.length})`]]
        .map(([k, l]) => `<button class="chip ${f.st === k ? 'princ' : ''}" data-st="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="row"><select id="tkZ"><option value="">Toutes les parties</option>${TK_ZONES.map((z) => `<option ${f.z === z ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>
        <input type="search" id="tkQ" class="grow" placeholder="Rechercher dans les tickets…" value="${esc(f.q)}"></div>
      <div class="list">${shown.map((t) => `<button class="item tkrow" data-t="${esc(t.id)}"><span class="t"><b>#${t.num}</b> ${esc(t.titre)}
          <br><span class="tkmeta">${tkZone(t.zone)} <span class="muted sm">${esc(tkLabel(TK_NATURES, t.nature))}${t.nfiles ? ` · 📎 ${t.nfiles}` : ''}${(t.echanges || []).length ? ` · 💬 ${t.echanges.length}` : ''}</span></span></span>
          <span class="tkr">${tkBadge(t.statut)}<span class="muted sm">${when(t.maj)}</span></span></button>`).join('')
        || `<p class="muted">${all.length ? 'Aucun ticket avec ces filtres.' : 'Aucun ticket pour l’instant. Crée le premier avec « Nouveau ticket ».'}</p>`}</div></div>`;
  $('#tkNew').onclick = () => viewTicket(null);
  $('#main').querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { viewTickets.f = { ...f, st: b.dataset.st }; viewTickets(); }));
  $('#tkZ').onchange = (e) => { viewTickets.f = { ...f, z: e.target.value }; viewTickets(); };
  $('#tkQ').oninput = (e) => { clearTimeout(viewTickets.tm); viewTickets.tm = setTimeout(() => { viewTickets.f = { ...f, q: e.target.value }; viewTickets().then(() => { const q = $('#tkQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 250); };
  $('#main').querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => viewTicket(b.dataset.t)));
}

async function viewTicket(id) {
  current = 'tickets'; renderNav(); formDirty = false;
  const all = await Tickets.list();
  let t = id ? await Tickets.get(id) : null;
  const isNew = !t;
  if (isNew) t = { id: uid(), num: Math.max(0, ...all.map((x) => x.num || 0)) + 1, titre: '', zone: 'Général', nature: 'fonction', statut: 'nouveau', description: '', cree: Date.now(), echanges: [] };
  rerender = isNew ? null : () => viewTicket(id);
  const files = isNew ? [] : await Tickets.files(t);
  const img = (n) => /\.(png|jpe?g|gif|webp)$/i.test(n.name);
  $('#main').innerHTML = `<div class="ftop"><button class="sec" id="tkBack">← Tickets</button>
      <div class="fttl"><h2>${isNew ? 'Nouveau ticket' : `#${t.num} ${esc(t.titre)}`}</h2>${isNew ? '' : `<div class="fmeta">${tkBadge(t.statut)} <span class="muted sm">créé ${when(t.cree)} · modifié ${when(t.maj)}</span></div>`}</div>
      <div class="factions">${isNew ? '' : '<button class="sec small" id="tkDel">🗑 Supprimer</button>'}<button id="tkSave">${isNew ? 'Créer le ticket' : 'Enregistrer'}</button></div></div>
    <div class="fgrid two"><div class="fcol"><div class="card">
      <label for="tkT">Titre</label><input type="text" id="tkT" value="${esc(t.titre)}" placeholder="ex. : afficher le total TTC dans la fiche d’acte">
      <div class="tkgrid">
        <div><label for="tkZo">Partie concernée</label><select id="tkZo">${TK_ZONES.map((z) => `<option ${t.zone === z ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></div>
        <div><label for="tkN">Nature</label><select id="tkN">${TK_NATURES.map(([k, l]) => `<option value="${k}" ${t.nature === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div><label for="tkS">Statut</label><select id="tkS">${TK_STATUTS.map(([k, l]) => `<option value="${k}" ${t.statut === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      </div>
      <label for="tkD">Description</label><textarea id="tkD" rows="10" placeholder="Ce qui se passe, ce que tu voudrais, sur quel acte ou quelle formalité… Tu peux coller une capture d’écran ici (Ctrl+V).">${esc(t.description)}</textarea>
    </div></div><div class="fcol">
      <div class="card"><h3>Fichiers <span class="muted sm">${files.length || ''}</span></h3>
        <div class="tkfiles">${files.map((n) => `<div class="tkf" data-f="${esc(n.id)}">${img(n) ? `<img class="tkimg" data-f="${esc(n.id)}" alt="">` : '<span class="tkfi">📄</span>'}
          <button class="linkbtn tkopen" title="Ouvrir">${esc(n.name)}</button><span class="muted sm">${fmtSize(n.size || 0)}</span><button class="ghost tkfdel" title="Retirer">🗑</button></div>`).join('') || '<p class="muted">Aucun fichier.</p>'}</div>
        <p><label class="btn sec">Ajouter des fichiers<input type="file" id="tkAdd" multiple hidden></label> <span class="muted sm">ou colle une capture d’écran dans la description</span></p></div>
      ${isNew ? '' : `<div class="card"><h3>Échanges</h3>
        <div class="jadd"><textarea id="tkMsg" rows="2" placeholder="Question, précision, réponse…"></textarea><button id="tkMsgOk">Ajouter</button></div>
        <div class="jlist">${(t.echanges || []).slice().reverse().map((m) => `<div class="jent"><div class="jd">${new Date(m.d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</div><div class="jt">${esc(m.t)}</div></div>`).join('') || '<p class="muted">Aucun échange.</p>'}</div></div>`}
    </div></div>`;
  const dirty = () => { formDirty = true; $('#tkSave').classList.add('dirty'); };
  ['#tkT', '#tkD'].forEach((s) => ($(s).oninput = dirty)); ['#tkZo', '#tkN', '#tkS'].forEach((s) => ($(s).onchange = dirty));
  const read = () => ({ ...t, titre: $('#tkT').value.trim(), zone: $('#tkZo').value, nature: $('#tkN').value, statut: $('#tkS').value, description: $('#tkD').value });
  const save = async (quiet) => {
    const v = read();
    if (!v.titre) { toast('Donne un titre au ticket.'); $('#tkT').focus(); return false; }
    if (v.statut !== t.statut && !isNew) (v.echanges ||= []).push({ d: Date.now(), t: `Statut : ${tkLabel(TK_STATUTS, t.statut)} → ${tkLabel(TK_STATUTS, v.statut)}` });
    v.nfiles = (await Tickets.files(v)).length;
    await Tickets.save(v); formDirty = false; Object.assign(t, v);
    if (!quiet) toast(isNew ? `Ticket #${v.num} créé ✓` : 'Ticket enregistré ✓');
    return true;
  };
  $('#tkSave').onclick = async () => { if (await save()) viewTicket(t.id); };
  $('#tkBack').onclick = () => { if (leave()) viewTickets(); };
  if ($('#tkDel')) $('#tkDel').onclick = async () => {
    if (!confirm(`Supprimer le ticket #${t.num} « ${t.titre} » et ses ${files.length} fichier(s) ?`)) return;
    await Tickets.remove(t); formDirty = false; toast('Ticket supprimé'); viewTickets();
  };
  // files: a new ticket is created first so its files have a folder
  const addFiles = async (list) => {
    if (!list.length) return;
    if (isNew || formDirty) { if (!(await save(true))) return; }
    const d = await Tickets.dir(t);
    for (const f of list) { try { await FS.copyInto(d, await memCopy(f)); } catch (e) { toast(`${f.name} : ${e.message}`, 5000); } }
    t.nfiles = (await Tickets.files(t)).length; await Tickets.save(t);
    toast(`${list.length} fichier(s) ajouté(s) ✓`); viewTicket(t.id);
  };
  $('#tkAdd').onchange = (e) => addFiles([...e.target.files]);
  $('#tkD').addEventListener('paste', (e) => {
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    e.preventDefault();
    const stamp = new Date().toLocaleString('fr-FR').replace(/[/:]/g, '-').replace(/\s+/g, ' ');
    addFiles(imgs.map((f, i) => new File([f], `Capture ${stamp}${imgs.length > 1 ? ' ' + (i + 1) : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type })));
  });
  $('#main').querySelectorAll('.tkf').forEach((row) => {
    const n = files.find((x) => x.id === row.dataset.f);
    row.querySelector('.tkopen').onclick = () => openFile(n);
    row.querySelector('.tkfdel').onclick = async () => { if (!confirm(`Retirer « ${n.name} » du ticket ?`)) return; await FS.remove(n); t.nfiles = files.length - 1; await Tickets.save(t); viewTicket(t.id); };
    const im = row.querySelector('.tkimg');
    if (im) FS.blob(n).then((b) => { im.src = URL.createObjectURL(b); im.onclick = () => openFile(n); }).catch(() => im.remove());
  });
  if ($('#tkMsgOk')) $('#tkMsgOk').onclick = async () => {
    const m = $('#tkMsg').value.trim(); if (!m) return $('#tkMsg').focus();
    const cur = (await Tickets.get(t.id)) || t; (cur.echanges ||= []).push({ d: Date.now(), t: m });
    await Tickets.save({ ...cur, ...(formDirty ? read() : {}) }); formDirty = false; viewTicket(t.id);
  };
  if (isNew) $('#tkT').focus();
}
