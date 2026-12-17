/* "Émoluments de formalités possibles": the list of formalities that go with an act. */
'use strict';

const Formalites = (() => {
  const num = (s) => { const v = parseFloat(String(s ?? '').replace(/[\s  €]/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  const eur = (v) => (v == null ? '' : v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  /* old free text "196 – ACTES ETAT CIVIL (DEMANDE) ; 214 – COPIE (×50)" -> list */
  function fromText(t) {
    return String(t || '').split(/\s*;\s*|\n+/).map((s) => s.trim()).filter(Boolean).map((s) => {
      const q = s.match(/\(\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*\)\s*$/);
      const body = s.replace(/\(\s*[×x]\s*\d+(?:[.,]\d+)?\s*\)\s*$/, '').trim();
      const m = body.match(/^(\d{3})\s*[-–—]?\s*(.*)$/);
      return { code: m ? m[1] : '', libelle: (m ? m[2] : body).trim(), qte: q ? num(q[1]) : 1, pu: null, cas: 'toujours' };
    });
  }
  /* formalities of the act's tax models, with how often they appear */
  function fromModels(models) {
    const mods = (models || []).filter((m) => m && m.lignes), map = new Map();
    for (const md of mods) {
      const seen = new Set();
      for (const l of md.lignes.filter((x) => x.cat === 'formalites')) {
        const code = (l.descriptif.match(/^\s*(\d{3})/) || [])[1] || '';
        const lib = l.descriptif.replace(/^\s*\d{3}\s*[-–]\s*/, '').trim();
        const k = code + '|' + lib;
        const e = map.get(k) || { code, libelle: lib, qte: l.base || 1, pu: l.unitaire, n: 0 };
        if (!seen.has(k)) { e.n++; seen.add(k); }
        map.set(k, e);
      }
    }
    return [...map.values()].map((e) => ({ code: e.code, libelle: e.libelle, qte: e.qte, pu: e.pu, cas: e.n >= Math.ceil(mods.length / 2) ? 'toujours' : 'selon', freq: `${e.n}/${mods.length}` }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }
  const text = (list) => (list || []).map((f) => `${f.code ? f.code + ' – ' : ''}${f.libelle}${f.qte && f.qte !== 1 ? ` (×${f.qte})` : ''}${f.cas === 'selon' ? ' [selon le cas]' : ''}`).join(' ; ');
  const total = (list, cas) => r2((list || []).filter((f) => !cas || f.cas === cas).reduce((a, f) => a + (num(f.qte) || 0) * (num(f.pu) || 0), 0));

  /* editable block; links: code -> formality folder ({ d, sec }) */
  function mount(box, fiche, esc, onDirty, { models, links, open }) {
    let rows = Array.isArray(fiche.formalitesListe) ? fiche.formalitesListe.map((x) => ({ ...x })) : fromText(fiche.formalites);
    const draw = () => {
      const tot = total(rows, 'toujours'), totAll = total(rows);
      box.innerHTML = `<div class="frows">${rows.length ? `<div class="frow fhead"><span>Code</span><span>Formalité</span><span>Qté</span><span>Prix unit. HT</span><span>Quand</span><span></span><span></span></div>` : ''}
        ${rows.map((r, i) => {
          const lk = r.code && links.get(r.code);
          return `<div class="frow" data-i="${i}"><input type="text" class="f-code" value="${esc(r.code)}" placeholder="216" maxlength="4" inputmode="numeric">
            <input type="text" class="f-lib" value="${esc(r.libelle)}" placeholder="Libellé de la formalité">
            <input type="number" class="f-qte" value="${r.qte ?? ''}" min="0" step="1">
            <input type="number" class="f-pu" value="${r.pu ?? ''}" min="0" step="0.01" placeholder="€">
            <select class="f-cas"><option value="toujours" ${r.cas !== 'selon' ? 'selected' : ''}>Toujours</option><option value="selon" ${r.cas === 'selon' ? 'selected' : ''}>Selon le cas</option></select>
            ${lk ? `<a class="lf f-go" title="Ouvrir la fiche de la formalité « ${esc(lk.d.name)} »">↗</a>` : '<span class="lf"></span>'}
            <button type="button" class="ghost del f-del" title="Retirer">🗑</button>
            ${r.freq ? `<span class="muted sm f-freq">dans ${esc(r.freq)} modèle(s)</span>` : ''}</div>`;
        }).join('') || '<p class="muted" style="margin:0">Aucune formalité listée.</p>'}</div>
        <p class="ftot">${rows.length} formalité(s)${tot ? ` · total habituel <b>${eur(tot)}</b> HT` : ''}${totAll !== tot && totAll ? ` · avec les « selon le cas » : ${eur(totAll)} HT` : ''}</p>
        <p style="margin:6px 0 0"><button type="button" class="sec small f-add">+ Ajouter une formalité</button>
          ${models.length ? `<button type="button" class="sec small f-mod">⤓ Reprendre des modèles de taxe (${models.length})</button>` : ''}</p>`;
      box.querySelectorAll('.frow[data-i]').forEach((el) => {
        const i = +el.dataset.i, set = (k, v) => { rows[i][k] = v; delete rows[i].freq; onDirty(); };
        el.querySelector('.f-code').oninput = (e) => set('code', e.target.value.trim());
        el.querySelector('.f-code').onchange = () => { // refresh only this row's link, keep focus elsewhere
          const lk = rows[i].code && links.get(rows[i].code), cur = el.querySelector('.f-go, span.lf');
          const nu = document.createElement(lk ? 'a' : 'span'); nu.className = lk ? 'lf f-go' : 'lf';
          if (lk) { nu.textContent = '↗'; nu.title = `Ouvrir la fiche de la formalité « ${lk.d.name} »`; nu.onclick = () => open(links.get(rows[i].code)); }
          cur.replaceWith(nu);
        };
        el.querySelector('.f-lib').oninput = (e) => set('libelle', e.target.value);
        el.querySelector('.f-qte').oninput = (e) => { set('qte', num(e.target.value)); upd(); };
        el.querySelector('.f-pu').oninput = (e) => { set('pu', num(e.target.value)); upd(); };
        el.querySelector('.f-cas').onchange = (e) => { set('cas', e.target.value); draw(); };
        el.querySelector('.f-del').onclick = () => { rows.splice(i, 1); onDirty(); draw(); };
        const go = el.querySelector('.f-go'); if (go) go.onclick = () => open(links.get(rows[i].code));
      });
      box.querySelector('.f-add').onclick = () => { rows.push({ code: '', libelle: '', qte: 1, pu: null, cas: 'toujours' }); onDirty(); draw(); box.querySelectorAll('.f-code')[rows.length - 1].focus(); };
      const fm = box.querySelector('.f-mod');
      if (fm) fm.onclick = () => {
        const add = fromModels(models), keys = new Set(rows.map((r) => r.code + '|' + r.libelle));
        let n = 0; for (const a of add) if (!keys.has(a.code + '|' + a.libelle)) { rows.push(a); n++; }
        rows.sort((a, b) => a.code.localeCompare(b.code)); onDirty(); draw();
        toast(n ? `${n} formalité(s) ajoutée(s) depuis les modèles` : 'Toutes les formalités des modèles sont déjà dans la liste', 3500);
      };
    };
    const upd = () => { const p = box.querySelector('.ftot'); const tot = total(rows, 'toujours'), totAll = total(rows);
      p.innerHTML = `${rows.length} formalité(s)${tot ? ` · total habituel <b>${eur(tot)}</b> HT` : ''}${totAll !== tot && totAll ? ` · avec les « selon le cas » : ${eur(totAll)} HT` : ''}`; };
    draw();
    return { read: () => rows.filter((r) => r.code || r.libelle).map(({ freq, ...r }) => r), set: (list) => { rows = list.map((x) => ({ ...x })); onDirty(); draw(); } };
  }

  /* Checklist of every formality of the "Formalités" section (ticket #1): tick the ones that go with the act.
     all: [{ code, nom, pu, d }] ; the act's list stays in fiche.formalitesListe (same format as before), so the
     "actes liés" of a formality and the tax control keep working. Entries without a matching formality are kept. */
  function checklist(box, fiche, esc, onDirty, { all, models, open, onTotal = () => {} }) {
    const prev = Array.isArray(fiche.formalitesListe) ? fiche.formalitesListe : fromText(fiche.formalites);
    const st = new Map(all.map((f) => [f.code, { on: false, qte: 1, cas: 'toujours' }]));
    const autres = [];
    for (const x of prev) {
      if (x.code && st.has(x.code)) st.set(x.code, { on: true, qte: num(x.qte) || 1, cas: x.cas || 'toujours', pu: x.pu });
      else autres.push({ ...x });
    }
    let filtre = '', seulement = prev.length > 0;
    const pu = (f) => (f.pu != null ? f.pu : num(st.get(f.code).pu));
    const tot = () => r2(all.reduce((a, f) => { const e = st.get(f.code); return a + (e.on ? (e.qte || 0) * (pu(f) || 0) : 0); }, 0)
      + autres.reduce((a, x) => a + (num(x.qte) || 0) * (num(x.pu) || 0), 0));
    const draw = () => {
      const q = filtre.toLowerCase(), n = [...st.values()].filter((e) => e.on).length + autres.length;
      const shown = all.filter((f) => (!seulement || st.get(f.code).on) && (!q || (f.code + ' ' + f.nom).toLowerCase().includes(q)));
      box.innerHTML = `<div class="fcbar"><input type="search" class="fc-q" placeholder="Rechercher une formalité (n° ou nom)…" value="${esc(filtre)}">
          <label class="fc-only"><input type="checkbox" class="fc-seul" ${seulement ? 'checked' : ''}> Cochées seulement</label></div>
        <div class="fclist">${shown.map((f) => { const e = st.get(f.code), p = pu(f);
          return `<div class="fci ${e.on ? 'on' : ''}" data-c="${esc(f.code)}"><label><input type="checkbox" class="fc-on" ${e.on ? 'checked' : ''}><span class="fcn">${esc(f.code)}</span><span class="fct">${esc(f.nom.replace(/^\d{3}\s*[-–—]?\s*/, ''))}</span></label>
            <span class="fcp">${p != null ? eur(p) : '<span class="muted sm">montant ?</span>'}</span>
            ${e.on ? `<span class="fcq">× <input type="number" class="fc-qte" min="0" step="1" value="${e.qte}"></span>` : '<span class="fcq"></span>'}
            <a class="lf fc-go" title="Ouvrir la fiche de la formalité">↗</a></div>`; }).join('')
          || `<p class="muted" style="margin:6px 0">${all.length ? (seulement ? 'Aucune formalité cochée. Décoche « Cochées seulement » pour voir toute la liste.' : 'Aucune formalité ne correspond.') : 'Aucune formalité dans la rubrique Formalités pour l’instant.'}</p>`}</div>
        ${autres.length ? `<p class="muted sm" style="margin:8px 0 2px">Autres formalités de la fiche (sans dossier dans Formalités) :</p>${autres.map((x, i) => `<div class="fci on fcx" data-x="${i}"><span class="fcn">${esc(x.code || '—')}</span><span class="fct">${esc(x.libelle)}</span>
            <span class="fcp">${num(x.pu) != null ? eur(num(x.pu)) : ''}</span><span class="fcq">${num(x.qte) && num(x.qte) !== 1 ? '× ' + num(x.qte) : ''}</span><button type="button" class="ghost fc-xdel" title="Retirer">🗑</button></div>`).join('')}` : ''}
        <p class="ftot">${n} formalité(s) cochée(s) · total <b>${eur(tot())}</b> HT
          ${models.length ? ` <button type="button" class="sec small fc-mod">⤓ Cocher d’après les modèles de taxe (${models.length})</button>` : ''}</p>`;
      onTotal(tot());
      box.querySelector('.fc-q').oninput = (e) => { filtre = e.target.value; const pos = e.target.selectionStart; draw(); const i = box.querySelector('.fc-q'); i.focus(); i.setSelectionRange(pos, pos); };
      box.querySelector('.fc-seul').onchange = (e) => { seulement = e.target.checked; draw(); };
      box.querySelectorAll('.fci[data-c]').forEach((el) => {
        const f = all.find((x) => x.code === el.dataset.c), e = st.get(f.code);
        el.querySelector('.fc-on').onchange = (ev) => { e.on = ev.target.checked; onDirty(); draw(); };
        const qi = el.querySelector('.fc-qte'); if (qi) qi.oninput = (ev) => { e.qte = num(ev.target.value) || 0; onDirty(); box.querySelector('.ftot b').textContent = eur(tot()); onTotal(tot()); };
        el.querySelector('.fc-go').onclick = () => open(f);
      });
      box.querySelectorAll('.fc-xdel').forEach((b) => (b.onclick = () => { autres.splice(+b.closest('[data-x]').dataset.x, 1); onDirty(); draw(); }));
      const bm = box.querySelector('.fc-mod');
      if (bm) bm.onclick = () => {
        let k = 0;
        for (const x of fromModels(models)) { const e = x.code && st.get(x.code); if (e && !e.on) { e.on = true; e.qte = num(x.qte) || 1; e.cas = x.cas; k++; } }
        toast(k ? `${k} formalité(s) cochée(s) d’après les modèles` : 'Rien de nouveau dans les modèles'); seulement = false; onDirty(); draw();
      };
    };
    draw();
    return {
      read: () => [...all.filter((f) => st.get(f.code).on).map((f) => { const e = st.get(f.code); return { code: f.code, libelle: f.nom.replace(/^\d{3}\s*[-–—]?\s*/, ''), qte: e.qte, pu: pu(f), cas: e.cas }; }), ...autres],
      total: tot,
    };
  }

  return { mount, checklist, fromText, fromModels, text, total };
})();
