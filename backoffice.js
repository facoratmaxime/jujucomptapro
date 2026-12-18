/* Backoffice: the office's settings and the app's administration (Drive, notifications, versions).
 * The settings are kept in the shared store "parametres" (synced with Google Drive, merged key by key). */
'use strict';

const Params = {
  MODELES: [['copro', 'Vente — lots de copropriété'], ['maison', 'Vente — maison individuelle'], ['terrain', 'Vente — terrain'],
    ['pretVente', 'Prêt dans l’acte de vente'], ['pretSeul', 'Prêt hypothécaire seul']],
  DEBOURS: [['standard', 'Débours habituels (vente, prêt)'], ['terrain', 'Débours d’une vente de terrain']],
  // the offices (clients) set up in the app; for now one study, "TEST", where Justine refines the models
  async etudes() { return (await Shared.get('parametres', 'etudes')) || [{ id: 'test', nom: 'TEST', dossier: 'TEST' }]; },
  actif() { try { return localStorage.getItem('jcp.etude') || 'test'; } catch { return 'test'; } },
  // switching study changes the working folder (Études/<study>): the app restarts on it
  setActif(id, dossier) { try { localStorage.setItem('jcp.etude', id); if (dossier) localStorage.setItem('jcp.etudeDossier', dossier); } catch { /* private mode */ } Params.chip(); },
  dossierOf: (e) => e.dossier || (e.id === 'test' ? 'TEST' : e.nom),
  // the study this device works on, shown in the top bar
  async chip() {
    const b = document.getElementById('etudeChip'); if (!b) return;
    try { const e = (await Params.etudes()).find((x) => x.id === Params.actif()); b.textContent = '🏛️ ' + (e ? e.nom : 'TEST'); b.hidden = false; } catch { b.hidden = true; }
    b.onclick = () => { if (leave()) viewBackoffice(); };
  },
  key: (k) => 'e:' + Params.actif() + ':' + k, // settings are stored per study
  // every setting of the active study, its values over the defaults written in the code
  async load() {
    const d = PT.DEFAUTS_ETUDE(), g = async (k) => Shared.get('parametres', Params.key(k));
    const gen = (await g('general')) || {}, cfg = { identite: (await g('identite')) || {}, modeles: {}, debours: {}, forfaits: (await g('forfaits')) || null };
    for (const [k] of Params.MODELES) cfg.modeles[k] = (await g('modele:' + k)) || null;
    for (const [k] of Params.DEBOURS) cfg.debours[k] = (await g('debours:' + k)) || null;
    return { cfg: { ...cfg, provision: gen.provision, arrondi: gen.arrondi, dept: gen.dept }, defauts: d };
  },
  async apply() { try { PT.configure((await Params.load()).cfg); } catch { /* defaults stay */ } Params.chip(); },
};

/* ---------- one folder per study in the Drive: Not'axe/Études/<study>/… and Not'axe/Commun/… ----------
 * Before 3.51 everything sat at the top of the Not'axe folder. At start-up, whatever is still there is moved:
 * the reference texts to Commun/Comptabilité, the studies' settings to Commun, all the rest to Études/TEST.
 * Moving keeps each item's Drive id, so the next sync moves them on Drive too (nothing is sent again). */
const COMMUN_SECS = ['dg', 'reglements', 'modif2018', 'deonto', 'circulaires']; // reference texts, the same for every study
const Etudes = {
  async move(n, dest) {
    const same = await FS.find(dest, n.name);
    if (same && same.id !== n.id) {
      if (same.kind === 'directory' && n.kind === 'directory') { // the same folder on both sides: merge their contents
        for (const c of await FS.list(n)) await Etudes.move(c, same);
        await FS.remove(n); return;
      }
      if (n.kind === 'file' && !/\.json$/.test(n.name)) { const i = n.name.lastIndexOf('.'), st = ` (conflit ${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')})`; await FS.rename(n, i > 0 ? n.name.slice(0, i) + st + n.name.slice(i) : n.name + st); n = await Nodes.get(n.id); }
      else if (n.kind === 'file') { // a JSON store already there: keep both, the app merges "(conflit …)" copies key by key
        const base = n.name.replace(/\.json$/, ''); await FS.rename(n, `${base} (conflit ${Date.now()}).json`); n = await Nodes.get(n.id);
      }
    }
    await Nodes.update(n.id, (x) => { x.parent = dest.id; x.dirty = true; x.rev = (x.rev || 0) + 1; x.mtime = Date.now(); });
  },
  async copyTree(src, dest) {
    for (const c of await FS.list(src)) {
      if (c.kind === 'directory') await Etudes.copyTree(c, await FS.dir(dest, c.name));
      else if (!(await FS.find(dest, c.name))) { try { await FS.write(dest, c.name, await FS.blob(c), c.mime); } catch { /* not on this device: skipped */ } }
    }
  },
  async migrate() {
    const top = await FS.top(), kids = (await FS.list(top)).filter((n) => n.name !== ETUDES_DIR && n.name !== COMMUN_DIR);
    if (!kids.length) return false;
    // a copy of the tree as it was, kept on this device in case something has to be put back by hand
    try { await kvSet('avantEtudes', { d: Date.now(), nodes: (await Nodes.all()).map(({ id, parent, name, kind, driveId }) => ({ id, parent, name, kind, driveId })) }); } catch { /* best effort */ }
    const test = await FS.dir(await FS.dir(top, ETUDES_DIR), 'TEST'), commun = await FS.commun(), communCompta = await FS.dir(commun, 'Comptabilité');
    const refs = new Set(SECTIONS.filter((x) => COMMUN_SECS.includes(x.id)).map((x) => normName(x.nom)));
    for (const k of kids) {
      if (k.kind === 'directory' && k.name === 'Comptabilité') for (const c of await FS.list(k)) if (refs.has(c.name)) await Etudes.move(c, communCompta);
      await Etudes.move(k, /^parametres(?: \(conflit[^)]*\))?\.json$/.test(k.name) ? commun : test);
    }
    FS.touched();
    return true;
  },
};

async function viewBackoffice() {
  current = 'backoffice'; renderNav(); rerender = null; formDirty = false;
  const card = (id, ico, t, d) => `<button class="item bo-card" id="${id}"><span class="bo-ico">${ico}</span><span><b>${t}</b><br><span class="muted sm">${d}</span></span></button>`;
  const etudes = await Params.etudes(), actif = Params.actif(), cur = etudes.find((e) => e.id === actif) || etudes[0];
  $('#main').innerHTML = `<h2>⚙️ Backoffice</h2>
    <p class="muted">Réglages des études et administration de l’appli. Ce qui est réglé ici s’applique sur tous les appareils (synchronisé par Google Drive).</p>
    <div class="card bo-etude"><h3>Étude active : ${esc(cur.nom)} <button class="sec small" id="boRename" title="Changer le nom de l’étude">✏️ Renommer</button></h3>
      <p class="muted sm">Chaque étude cliente a ses propres paramètres (modèles de formalités, débours, forfaits, identité). L’étude TEST est le premier client : Justine y peaufine les modèles, qui serviront de base aux suivantes.</p>
      <div class="bo-etudes">${etudes.map((e) => `<button class="${e.id === cur.id ? '' : 'sec'} small" data-e="${esc(e.id)}">${esc(e.nom)}</button>`).join('')}
        <button class="sec small" id="boNewEtude">＋ Nouvelle étude</button></div></div>
    <div class="bo-grid">
      ${card('boParam', '🏛️', `Paramètres de l’étude ${esc(cur.nom)}`, 'Identité, département, provision et arrondi, modèles de formalités, débours, forfaits des actes fixes')}
      ${card('boData', '☁️', 'Google Drive et import', 'Synchronisation, import de fichiers, sauvegarde')}
      ${card('boNotif', '🔔', 'Notifications des tickets', 'Sujet ntfy et jeton GitHub')}
      ${card('boTickets', '🎫', 'Tickets et réponses pour Claude', 'Suivi des demandes, ZIP des réponses et fichiers')}
    </div>
    <div class="card"><h3>Version</h3><p>${esc(versionText())}</p>
      <details><summary>Dernières nouveautés</summary><ul class="bo-log">${(self.CHANGELOG || []).slice(0, 8).map((e) => `<li><b>${esc(e.v)}</b> — ${(e.items || []).map(esc).join(' ')}</li>`).join('')}</ul></details></div>`;
  $('#boParam').onclick = () => viewParametres();
  $('#main').querySelectorAll('.bo-etudes [data-e]').forEach((b) => (b.onclick = () => {
    const e = etudes.find((x) => x.id === b.dataset.e); if (!e || e.id === cur.id || !leave()) return;
    Params.setActif(e.id, Params.dossierOf(e)); location.hash = 'backoffice'; location.reload(); // restart on the study's folder
  }));
  // renaming changes the name only: the study keeps its settings (they are stored under its id)
  $('#boRename').onclick = async () => {
    const nom = (prompt('Nouveau nom de l’étude :', cur.nom) || '').trim();
    if (!nom || nom === cur.nom) return;
    if (etudes.some((e) => e.id !== cur.id && e.nom.toLowerCase() === nom.toLowerCase())) { toast('Une autre étude porte déjà ce nom.'); return; }
    const dossier = nom.replace(/[\\/:*?"<>|]/g, '-');
    try { const d = await FS.find(await FS.dir(await FS.top(), ETUDES_DIR), Params.dossierOf(cur)); if (d) await FS.rename(d, dossier); } catch { /* folder renamed at the next start */ }
    await Shared.set('parametres', 'etudes', etudes.map((e) => (e.id === cur.id ? { ...e, nom, dossier } : e)));
    Params.setActif(cur.id, dossier); toast(`Étude renommée « ${nom} » ✓ (dossier Drive renommé aussi)`); viewBackoffice();
  };
  $('#boNewEtude').onclick = async () => {
    const nom = (prompt('Nom de la nouvelle étude (client) :') || '').trim(); if (!nom) return;
    const id = nom.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'etude';
    if (etudes.some((e) => e.id === id)) { toast('Cette étude existe déjà.'); return; }
    // it starts from the active study's settings
    const src = Object.fromEntries((await Shared.all('parametres', 'e:' + cur.id + ':')).map((e) => ['e:' + id + ':' + e.key.slice(('e:' + cur.id + ':').length), e.v]));
    const dossier = nom.replace(/[\\/:*?"<>|]/g, '-');
    if (!confirm(`Créer l’étude « ${nom} » ?\n\nElle reprend les paramètres et les fiches Actes et Formalités de ${cur.nom}. Ses pré-taxes, tâches, tickets et documents partiront de zéro. Not’axe redémarrera sur la nouvelle étude.`)) return;
    toast('Création de l’étude…', 8000);
    const dest = await FS.dir(await FS.dir(await FS.top(), ETUDES_DIR), dossier), destCompta = await FS.dir(dest, 'Comptabilité');
    for (const sec of SECTIONS.filter((x) => x.kind)) {
      const from = await FS.find(compta, sec.nom); if (from) await Etudes.copyTree(from, await FS.dir(destCompta, sec.nom));
    }
    await Shared.setMany('parametres', { ...src, etudes: [...etudes, { id, nom, dossier }] });
    Params.setActif(id, dossier); location.hash = 'backoffice'; location.reload();
  };
  $('#boData').onclick = () => viewData();
  $('#boTickets').onclick = () => viewTickets();
  $('#boNotif').onclick = async () => { await viewTickets(); $('#tkBell')?.click(); };
}

async function viewParametres(onglet = 'general') {
  current = 'parametres'; renderNav(); rerender = null; formDirty = false;
  const { cfg, defauts } = await Params.load();
  const tabs = [['general', 'Général'], ['modeles', 'Modèles de formalités'], ['debours', 'Débours'], ['forfaits', 'Forfaits des actes fixes']];
  $('#main').innerHTML = `<div class="ftop"><button class="sec" id="boBack">← Backoffice</button><div class="fttl"><h2>🏛️ Paramètres de l’étude <span class="tag">${esc(((await Params.etudes()).find((e) => e.id === Params.actif()) || { nom: 'TEST' }).nom)}</span></h2>
      <div class="fmeta muted sm">Les valeurs d’origine sont celles de l’étude de Justine ; chaque partie peut être rétablie. Pour une autre étude : Backoffice › Étude active.</div></div></div>
    <div class="bo-tabs">${tabs.map(([k, l]) => `<button class="${k === onglet ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
    <div id="boBody"></div>`;
  $('#boBack').onclick = () => { if (leave()) viewBackoffice(); };
  $('#main').querySelectorAll('.bo-tabs button').forEach((b) => (b.onclick = () => { if (leave()) viewParametres(b.dataset.t); }));
  const body = $('#boBody'), dirty = () => { formDirty = true; $('#boSave')?.classList.add('dirty'); };
  const saveKeys = async (obj, msg) => { await Shared.setMany('parametres', Object.fromEntries(Object.entries(obj).map(([k, v]) => [Params.key(k), v]))); formDirty = false; await Params.apply(); toast(msg || 'Paramètres enregistrés ✓'); };

  if (onglet === 'general') {
    const id = cfg.identite || {}, prov = cfg.provision ?? defauts.provision, arr = cfg.arrondi || 'centaine', dept = cfg.dept || defauts.dept;
    body.innerHTML = `<div class="fgrid two"><div class="fcol"><div class="card"><h3>Identité de l’office</h3>
        <p class="muted sm">Affichée en tête du Projet de taxe imprimé.</p>
        <label>Nom de l’office</label><input type="text" id="pOffice" value="${esc(id.office || '')}" placeholder="ex. Office notarial de …">
        <label>Adresse</label><textarea id="pAdresse" rows="2">${esc(id.adresse || '')}</textarea>
        <label>Notaire</label><input type="text" id="pNotaire" value="${esc(id.notaire || '')}">
        <label>Téléphone / e-mail</label><input type="text" id="pContact" value="${esc(id.contact || '')}"></div></div>
      <div class="fcol"><div class="card"><h3>Pré-taxe</h3>
        <label>Département par défaut</label><select id="pDept">${PT_DEPTS.map((d) => `<option value="${d.code}" ${dept === d.code ? 'selected' : ''}>${d.code} · ${esc(d.nom)}</option>`).join('')}</select>
        <label>Provision sur débours par défaut (€)</label><input type="text" id="pProv" inputmode="decimal" value="${esc(prov)}">
        <label>Provision à demander arrondie à</label><select id="pArr">${[['centaine', 'la centaine d’euros supérieure'], ['dizaine', 'la dizaine d’euros supérieure'], ['euro', 'l’euro supérieur'], ['aucun', 'pas d’arrondi']].map(([k, l]) => `<option value="${k}" ${arr === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div></div></div>
      <p><button id="boSave">Enregistrer</button></p>`;
    body.querySelectorAll('input,textarea,select').forEach((el) => el.addEventListener('input', dirty));
    $('#boSave').onclick = () => saveKeys({
      identite: { office: $('#pOffice').value.trim(), adresse: $('#pAdresse').value.trim(), notaire: $('#pNotaire').value.trim(), contact: $('#pContact').value.trim() },
      general: { dept: $('#pDept').value, provision: PT.num($('#pProv').value), arrondi: $('#pArr').value },
    });
    return;
  }

  // an editable list of lines: formalities (code, label, quantity, unit price), disbursements or fixed acts (label, amount)
  const editor = (rows, kind) => {
    const f = kind === 'formalites';
    const tr = (r) => f ? `<tr><td><input class="bo-code" value="${esc(r.code ?? '')}"></td><td><input class="bo-lib" value="${esc(r.libelle ?? '')}"></td><td><input class="bo-n" inputmode="decimal" value="${esc(r.qte ?? 1)}"></td><td><input class="bo-n" inputmode="decimal" value="${esc(r.pu ?? '')}"></td><td class="bo-tot"></td><td><button class="ghost bo-del" title="Retirer">🗑</button></td></tr>`
      : `<tr><td><input class="bo-lib" value="${esc(r[1] ?? '')}"></td><td><input class="bo-n" inputmode="decimal" value="${esc(r[2] ?? r.m ?? '')}"></td><td><button class="ghost bo-del" title="Retirer">🗑</button></td></tr>`;
    return `<table class="bo-table"><thead><tr>${f ? '<th>Code</th><th>Libellé</th><th>Quantité</th><th>Montant unitaire (€)</th><th>Total</th>' : `<th>Libellé</th><th>Montant (€)</th>`}<th></th></tr></thead>
      <tbody>${rows.map(tr).join('')}</tbody><tfoot><tr><td colspan="${f ? 4 : 1}"><button class="sec small bo-add">＋ Ajouter une ligne</button></td><td class="bo-sum" colspan="${f ? 2 : 2}"></td></tr></tfoot></table>`;
  };
  const wire = (box, kind) => {
    const f = kind === 'formalites';
    const sum = () => {
      let t = 0;
      box.querySelectorAll('tbody tr').forEach((r) => {
        const n = r.querySelectorAll('.bo-n'), v = f ? PT.num(n[0].value) * PT.num(n[1].value) : PT.num(n[0].value);
        t += v || 0; if (f) r.querySelector('.bo-tot').textContent = PT.eur(PT.r2(v || 0));
      });
      box.querySelector('.bo-sum').textContent = 'Total : ' + PT.eur(PT.r2(t));
    };
    box.addEventListener('input', () => { dirty(); sum(); });
    box.addEventListener('click', (e) => {
      if (e.target.closest('.bo-del')) { e.target.closest('tr').remove(); dirty(); sum(); }
      if (e.target.closest('.bo-add')) {
        const tb = box.querySelector('tbody'), r = tb.insertRow(); r.innerHTML = f ? '<td><input class="bo-code"></td><td><input class="bo-lib"></td><td><input class="bo-n" inputmode="decimal" value="1"></td><td><input class="bo-n" inputmode="decimal"></td><td class="bo-tot"></td><td><button class="ghost bo-del">🗑</button></td>'
          : '<td><input class="bo-lib"></td><td><input class="bo-n" inputmode="decimal"></td><td><button class="ghost bo-del">🗑</button></td>';
        r.querySelector('input').focus(); dirty(); sum();
      }
    });
    sum();
    return () => [...box.querySelectorAll('tbody tr')].map((r) => {
      const lib = r.querySelector('.bo-lib').value.trim(), n = r.querySelectorAll('.bo-n');
      return f ? { code: r.querySelector('.bo-code').value.trim(), libelle: lib, qte: PT.num(n[0].value) || 0, pu: PT.num(n[1].value) || 0 } : [lib, PT.num(n[0].value) || 0];
    }).filter((x) => (f ? x.libelle || x.code : x[0]));
  };
  const section = (title, note, key, rows, kind, perso) => `<div class="card" data-key="${key}"><h3>${esc(title)} ${perso ? '<span class="tag">personnalisé</span>' : '<span class="muted sm">· valeurs d’origine</span>'}</h3>
      ${note ? `<p class="muted sm">${note}</p>` : ''}${editor(rows, kind)}
      <p><button class="bo-save">Enregistrer</button> ${perso ? '<button class="sec bo-reset">Rétablir les valeurs d’origine</button>' : ''}</p></div>`;
  const mount = (sel) => {
    body.querySelectorAll('.card[data-key]').forEach((c) => {
      const kind = c.dataset.key.startsWith('modele:') ? 'formalites' : 'montants', read = wire(c, kind);
      c.querySelector('.bo-save').onclick = async () => {
        let v = read();
        if (c.dataset.key === 'forfaits') v = v.map(([l, m], i) => [sel.ids[i] || 'f-' + l.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 30) + '-' + i, l, m]);
        await saveKeys({ [c.dataset.key]: v }); viewParametres(onglet);
      };
      const rs = c.querySelector('.bo-reset');
      if (rs) rs.onclick = async () => { if (!confirm('Rétablir les valeurs d’origine pour cette partie ?')) return; await saveKeys({ [c.dataset.key]: null }, 'Valeurs d’origine rétablies ✓'); viewParametres(onglet); };
    });
  };

  if (onglet === 'modeles') {
    body.innerHTML = `<p class="muted">Les formalités ajoutées d’office dans la pré-taxe, par type d’acte. Le code 214 (copie d’archivage) porte le nombre de pages par défaut ; le code 212 celui de la copie exécutoire.</p>`
      + Params.MODELES.map(([k, l]) => section(l, '', 'modele:' + k, cfg.modeles[k] || defauts.modeles[k], 'formalites', !!cfg.modeles[k])).join('');
    mount({});
  } else if (onglet === 'debours') {
    body.innerHTML = `<p class="muted">Les débours repris quand la case « Débours » de la pré-taxe reste vide. La provision sur débours se règle dans l’onglet Général.</p>`
      + Params.DEBOURS.map(([k, l]) => section(l, '', 'debours:' + k, (cfg.debours[k] || defauts.debours[k]).map((d) => ['', d[0], d[1]]), 'montants', !!cfg.debours[k])).join('');
    mount({}); // stored as [label, amount]
  } else {
    // acts added to Not'axe after the office saved its list are shown (and kept) after its own ones
    const list = cfg.forfaits ? [...cfg.forfaits, ...defauts.forfaits.filter((f) => !cfg.forfaits.some((x) => x[0] === f[0]))] : defauts.forfaits;
    body.innerHTML = `<p class="muted">Montants à demander pour les actes à émolument fixe (émoluments, TVA, formalités et débours habituels compris), proposés dans Pré-taxe › Actes à émolument fixe.</p>`
      + section('Forfaits des actes à émolument fixe', '', 'forfaits', list, 'montants', !!cfg.forfaits);
    mount({ ids: list.map((x) => x[0]) });
  }
}
