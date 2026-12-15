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

  return { mount, fromText, fromModels, text, total };
})();
