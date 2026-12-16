/* Window shown during a Google Drive sync: lists the changes from other devices, the changes made here
 * and the conflicts; each change can be accepted or refused before anything is applied. */
'use strict';

const SyncReview = (() => {
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FIELDS = { article: 'Article principal', articlesAutres: 'Autres articles', tableau: 'Correspondance au tarif', tableauxAutres: 'Autres références',
    base: 'Base des émoluments', basePerception: 'Base de perception (PDF)', statut: 'Statut', commentaires: 'Commentaires', journal: 'Journal des cas',
    bareme: 'Tarif selon la situation', formalitesListe: 'Formalités de l’acte', formalites: 'Formalités (texte)', droits: 'Droits de mutation', tarif: 'Libellé du tarif',
    modeles: 'Modèles de taxe', numero: 'Numéro' };
  const SKIP = /Auto$|^lexVu$/;
  const LABEL = {
    in: { new: 'Ajouté sur un autre appareil', mod: 'Modifié sur un autre appareil', ren: 'Renommé ou déplacé sur un autre appareil', del: 'Supprimé sur un autre appareil' },
    out: { new: 'Ajouté sur cet appareil', mod: 'Modifié sur cet appareil', ren: 'Renommé ou déplacé sur cet appareil', del: 'Supprimé sur cet appareil' },
  };
  const IF_REFUSED = {
    in: { new: 'sera mis à la corbeille de Google Drive', mod: 'ta version sera renvoyée sur Drive', ren: 'le nom et l’emplacement d’ici seront renvoyés sur Drive', del: 'sera renvoyé sur Drive depuis cet appareil' },
    out: { new: 'sera supprimé de cet appareil', mod: 'ta modification sera annulée (version de Drive)', ren: 'le nom et l’emplacement de Drive seront rétablis', del: 'sera restauré sur cet appareil' },
  };
  const ICON = { new: '＋', mod: '✎', ren: '↪', del: '🗑' };

  /* ---------- comparison of two versions ---------- */
  const short = (v) => {
    if (v == null || v === '') return '<span class="muted">(vide)</span>';
    if (Array.isArray(v)) {
      if (v.length && typeof v[0] === 'object') return v.map((x) => e(x.t || x.texte || x.libelle || x.label || x.code || JSON.stringify(x))).join('<br>');
      return e(v.join(', '));
    }
    if (typeof v === 'object') {
      if (v.situations) return e(typeof Bareme !== 'undefined' ? Bareme.summary(v) : JSON.stringify(v));
      const k = Object.keys(v); return k.length ? e(k.join(', ')) : '<span class="muted">(vide)</span>';
    }
    return e(String(v)).replace(/\n/g, '<br>');
  };
  function jsonDiff(a, b) {
    const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter((k) => !SKIP.test(k));
    const rows = keys.filter((k) => JSON.stringify(a?.[k] ?? null) !== JSON.stringify(b?.[k] ?? null));
    if (!rows.length) return '<p class="muted sm">Contenu identique (seules des informations techniques diffèrent).</p>';
    return `<table class="rvdiff"><tr><th>Information</th><th>Sur cet appareil</th><th>Sur Google Drive</th></tr>${rows.map((k) =>
      `<tr><td>${e(FIELDS[k] || k)}</td><td>${short(a?.[k])}</td><td>${short(b?.[k])}</td></tr>`).join('')}</table>`;
  }
  function lineDiff(a, b) {
    const A = a.split('\n').slice(0, 400), B = b.split('\n').slice(0, 400), n = A.length, m = B.length;
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { out.push(['=', A[i]]); i++; j++; }
      else if (i < n && (j >= m || L[i + 1][j] >= L[i][j + 1])) out.push(['-', A[i++]]);
      else out.push(['+', B[j++]]);
    }
    if (!out.some((x) => x[0] !== '=')) return '<p class="muted sm">Texte identique.</p>';
    return `<p class="muted sm"><span class="dl-">— sur cet appareil</span> · <span class="dl+">+ sur Google Drive</span></p><pre class="rvtxt">${out.filter((x, k) =>
      x[0] !== '=' || out.slice(Math.max(0, k - 2), k + 3).some((y) => y[0] !== '=')).map(([t, l]) => `<span class="dl${t === '=' ? '' : t}">${t === '=' ? ' ' : t} ${e(l)}</span>`).join('\n')}</pre>`;
  }
  const size = (b) => (b ? (b.size > 1048576 ? (b.size / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(b.size / 1024)) + ' Ko') : '—');
  async function compare(it, download) {
    const name = it.n?.name || it.f?.name || '';
    const local = it.n?.hasBlob ? await Blobs.get(it.n.id) : null;
    const remote = it.f ? await download(it.f.id) : null;
    if (/\.json$/i.test(name) && local && remote) {
      try { return jsonDiff(JSON.parse(await local.text()), JSON.parse(await remote.text())); } catch { /* not JSON */ }
    }
    if (/\.(md|txt|csv)$/i.test(name) && local && remote) return lineDiff(await local.text(), await remote.text());
    const url = (b) => (b ? URL.createObjectURL(b) : '');
    return `<table class="rvdiff"><tr><th></th><th>Sur cet appareil</th><th>Sur Google Drive</th></tr>
      <tr><td>Taille</td><td>${size(local)}</td><td>${size(remote)}</td></tr>
      <tr><td>Modifié</td><td>${it.n?.mtime ? new Date(it.n.mtime).toLocaleString('fr-FR') : '—'}</td><td>${it.f?.modifiedTime ? new Date(it.f.modifiedTime).toLocaleString('fr-FR') : '—'}</td></tr>
      <tr><td>Ouvrir</td><td>${local ? `<a href="${url(local)}" target="_blank" rel="noopener">version d’ici ↗</a>` : '—'}</td><td>${remote ? `<a href="${url(remote)}" target="_blank" rel="noopener">version Drive ↗</a>` : '—'}</td></tr></table>`;
  }

  /* ---------- the window ---------- */
  function open(items, { download }) {
    return new Promise((resolve) => {
      const choice = new Map(items.map((it) => [it.id, it.dir === 'conflict' ? 'both' : 'accept']));
      const canRefuse = (it) => !((it.dir === 'in' && (it.type === 'mod' || it.type === 'del') && it.kind === 'file' && !it.n?.hasBlob));
      const box = document.createElement('div');
      box.className = 'modal rvmodal';
      const groups = [['conflict', '⚠ Conflits', 'Modifiés à la fois sur cet appareil et sur un autre : choisis la version à garder.'],
        ['in', '⬇ Venant de Google Drive', 'Changements faits sur un autre appareil (PC du cabinet, téléphone…).'],
        ['out', '⬆ Faits sur cet appareil', 'Changements qui vont être envoyés sur Google Drive.']];
      const what = (it) => `${it.kind === 'directory' ? '📁' : '📄'} <b>${e(it.path)}</b>${it.count ? ` <span class="muted sm">(+${it.count} élément(s))</span>` : ''}`;
      const row = (it) => {
        const c = choice.get(it.id), cmp = it.kind === 'file' && (it.type === 'mod' || it.dir === 'conflict') && it.f;
        const ctl = it.dir === 'conflict'
          ? `<div class="rvch">${[['both', 'Garder les deux'], ['mine', 'Garder ma version'], ['theirs', 'Prendre celle de Drive']].map(([v, l]) =>
            `<label><input type="radio" name="r-${e(it.id)}" value="${v}" ${c === v ? 'checked' : ''}> ${l}</label>`).join('')}</div>`
          : `<div class="rvch"><button class="rvb ok ${c === 'accept' ? 'on' : ''}" data-v="accept">✓ Accepter</button><button class="rvb no ${c === 'refuse' ? 'on' : ''}" data-v="refuse" ${canRefuse(it) ? '' : 'disabled title="Ce fichier n’est pas sur cet appareil"'}>✗ Refuser</button></div>`;
        const note = it.dir === 'conflict' ? (c === 'both' ? 'La version de Drive sera ajoutée à côté, en copie « (conflit Drive …) ».' : c === 'mine' ? 'Ta version remplacera celle de Drive.' : 'La version de Drive remplacera la tienne.')
          : c === 'refuse' ? 'Refusé : ' + IF_REFUSED[it.dir][it.type] + '.' : '';
        return `<div class="rvi ${it.dir === 'conflict' ? 'cf' : ''} ${c === 'refuse' ? 'refused' : ''}" data-id="${e(it.id)}">
          <div class="rvh"><span class="rvic">${it.dir === 'conflict' ? '⚠' : ICON[it.type]}</span><div class="rvt">${what(it)}
            <div class="muted sm">${it.dir === 'conflict' ? 'Modifié ici et sur un autre appareil' : LABEL[it.dir][it.type]}${it.to ? ` → <b>${e(it.to)}</b>` : ''}${it.also ? ` · aussi renommé ou déplacé : ${e(it.also)}` : ''}</div></div>${ctl}</div>
          ${note ? `<div class="rvnote sm">${note}</div>` : ''}
          ${cmp ? `<button class="linkbtn rvcmp">Comparer les versions</button><div class="rvcmpbox"></div>` : ''}</div>`;
      };
      const draw = () => {
        const open = new Set([...box.querySelectorAll('.rvcmpbox')].filter((x) => x.innerHTML).map((x) => x.closest('.rvi').dataset.id));
        const keep = new Map([...box.querySelectorAll('.rvcmpbox')].filter((x) => x.innerHTML).map((x) => [x.closest('.rvi').dataset.id, x.innerHTML]));
        const nCf = items.filter((i) => i.dir === 'conflict').length;
        box.innerHTML = `<div class="mbox rvbox"><div class="rvtop"><h3>Synchronisation Google Drive</h3>
            <p class="sm">${items.length} changement(s) à valider${nCf ? ` dont <b class="late">${nCf} conflit(s)</b>` : ''}. Rien n’est appliqué avant que tu cliques sur « Appliquer ».</p>
            <div class="row"><button class="sec small" id="rvAll">Tout accepter</button><button class="sec small" id="rvNone">Tout refuser</button></div></div>
          <div class="rvlist">${groups.map(([d, t, sub]) => { const l = items.filter((i) => i.dir === d); return l.length ? `<h4 class="rvg rvg-${d}">${t} <span class="muted">${l.length}</span></h4><p class="muted sm">${sub}</p>${l.map(row).join('')}` : ''; }).join('')}</div>
          <div class="rvfoot"><button class="sec" id="rvLater" title="Rien n’est envoyé ni reçu ; la fenêtre reviendra dans 15 minutes ou à la prochaine synchro manuelle">Plus tard</button><button id="rvOk">Appliquer</button></div></div>`;
        for (const [id, html] of keep) { const r = box.querySelector(`.rvi[data-id="${CSS.escape(id)}"] .rvcmpbox`); if (r && open.has(id)) r.innerHTML = html; }
        box.querySelectorAll('.rvi').forEach((r) => {
          const it = items.find((x) => x.id === r.dataset.id);
          r.querySelectorAll('.rvb').forEach((b) => (b.onclick = () => { choice.set(it.id, b.dataset.v); draw(); }));
          r.querySelectorAll('input[type=radio]').forEach((x) => (x.onchange = () => { choice.set(it.id, x.value); draw(); }));
          const cb = r.querySelector('.rvcmp');
          if (cb) cb.onclick = async () => {
            const z = r.querySelector('.rvcmpbox');
            if (z.innerHTML) { z.innerHTML = ''; return; }
            z.innerHTML = '<p class="muted sm">Comparaison…</p>';
            try { z.innerHTML = await compare(it, download); } catch (err) { z.innerHTML = `<p class="muted sm">Comparaison impossible : ${e(err.message)}</p>`; }
          };
        });
        box.querySelector('#rvAll').onclick = () => { items.forEach((i) => { if (i.dir !== 'conflict') choice.set(i.id, 'accept'); }); draw(); };
        box.querySelector('#rvNone').onclick = () => { items.forEach((i) => { if (i.dir !== 'conflict' && canRefuse(i)) choice.set(i.id, 'refuse'); }); draw(); };
        box.querySelector('#rvLater').onclick = () => { box.remove(); resolve(null); };
        box.querySelector('#rvOk').onclick = () => { box.remove(); resolve(choice); };
      };
      document.body.appendChild(box);
      draw();
    });
  }

  return { open, jsonDiff, lineDiff };
})();
