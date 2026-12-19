/* "Tarif à utiliser": list of situations with their fee rule, read from the text of a
 * tariff article (e.g. A444-127: 1° a quarter, 2° the whole, 3° half of the main deed's fees). */
'use strict';

const Bareme = (() => {
  const MODES = [
    ['fraction', 'Fraction des émoluments de l’acte principal'],
    ['fixe', 'Montant fixe (€ HT)'],
    ['pourcentage', 'Pourcentage d’une base'],
    ['tranches', 'Barème proportionnel par tranches'],
    ['libre', 'Honoraires libres / sur devis'],
    ['autre', 'Autre (voir le texte)'],
  ];
  const WORDS = [[/trois\s+quarts/, 0.75, '3/4'], [/\bdeux\s+tiers/, 2 / 3, '2/3'], [/\bun\s+quart|\bquart\b/, 0.25, '1/4'], [/\bun\s+tiers|\btiers\b/, 1 / 3, '1/3'],
    [/\bmoiti[ée]/, 0.5, '1/2'], [/\bdouble\b/, 2, '2'], [/totalit[ée]|qui auraient [ée]t[ée] per[çc]us|m[êe]mes [ée]moluments/, 1, '1']];
  const num = (s) => { const v = parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const eur = (v) => (v == null ? '' : v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');

  /* rule of one piece of text */
  function rule(seg) {
    const t = seg.toLowerCase();
    if (/honoraires\s+libres|librement|convention d.honoraires/.test(t)) return { mode: 'libre', valeur: '' };
    if (/tranche|bar[èe]me|de \d[\d\s]* ?€ (?:à|a) \d/.test(t) && /%/.test(t)) return { mode: 'tranches', valeur: tranchesFromText(seg) };
    for (const [re, , label] of WORDS) if (re.test(t)) return { mode: 'fraction', valeur: label };
    const f = t.match(/(\d)\s*\/\s*(\d)/); if (f) return { mode: 'fraction', valeur: `${f[1]}/${f[2]}` };
    const e = seg.match(/(\d[\d\s  ]*[.,]\d{2})\s*(?:€|euros?)/i); if (e) return { mode: 'fixe', valeur: e[1].replace(/[\s  ]/g, '') };
    const p = seg.match(/(\d+(?:[.,]\d+)?)\s*%/); if (p) return { mode: 'pourcentage', valeur: p[1] };
    return { mode: 'autre', valeur: '' };
  }
  // "de 0 à 6 500 € : 3,870 % ; de 6 500 € à 17 000 € : 1,596 % ; au-delà de 60 000 € : 0,799 %" -> "0-6500:3.870;6500-17000:1.596;60000-:0.799"
  function tranchesFromText(s) {
    const out = [];
    for (const m of s.matchAll(/(?:de\s+(\d[\d\s  ]*)\s*(?:€|euros?)?\s*(?:à|a|jusqu.à)\s*(\d[\d\s  ]*)|(?:au-del[àa]\s+de|plus\s+de|sup[ée]rieure?s?\s+[àa])\s+(\d[\d\s  ]*))\s*(?:€|euros?)?\s*[:,]?\s*(\d+[.,]\d+)\s*%/gi)) {
      out.push(m[3] ? `${num(m[3])}-:${m[4].replace(',', '.')}` : `${num(m[1])}-${num(m[2])}:${m[4].replace(',', '.')}`);
    }
    return out.join(';');
  }
  /* split an article text into situations "1°, 2°, 3°" */
  function parse(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    const parts = t.split(/(?=(?:^|[\s;:.])\d{1,2}\s?°\s)/).map((x) => x.trim()).filter(Boolean);
    const items = parts.filter((p) => /^\d{1,2}\s?°/.test(p));
    const segs = items.length >= 2 ? items : [t];
    return segs.map((s) => {
      const label = s.replace(/^\d{1,2}\s?°\s*/, '').replace(/\s*[;.]\s*$/, '')
        .replace(/,?\s*(?:d['’]un\s+[ée]molument|des\s+[ée]moluments|d['’]une\s+somme|un\s+[ée]molument|un quart|la moiti[ée]|le tiers|la totalit[ée]|les [ée]moluments qui auraient|trois quarts|deux tiers).*$/i, '').trim();
      const n = (s.match(/^(\d{1,2})\s?°/) || [])[1];
      return { label: (n ? n + '° ' : '') + (label.length > 180 ? label.slice(0, 177) + '…' : label), ...rule(s) };
    });
  }
  /* fee for a situation; input = main deed fees (fraction) or base (percentage/brackets) */
  function compute(sit, input) {
    const v = sit.valeur, x = num(input);
    if (sit.mode === 'fixe') return { ok: true, montant: num(v), detail: 'montant fixe' };
    if (sit.mode === 'fraction') {
      const f = String(v).match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/), k = f ? +f[1] / +f[2] : num(v);
      if (k == null || x == null) return { ok: false };
      return { ok: true, montant: r2(x * k), detail: `${v} × ${eur(x)}` };
    }
    if (sit.mode === 'pourcentage') { const k = num(v); if (k == null || x == null) return { ok: false }; return { ok: true, montant: r2(x * k / 100), detail: `${String(v).replace('.', ',')} % × ${eur(x)}` }; }
    if (sit.mode === 'tranches') {
      if (x == null) return { ok: false };
      let tot = 0; const det = [];
      for (const tr of String(v).split(';').map((s) => s.trim()).filter(Boolean)) {
        const m = tr.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)?\s*:\s*(\d+(?:[.,]\d+)?)$/); if (!m) return { ok: false, err: `Tranche illisible : « ${tr} »` };
        const lo = +m[1], hi = m[2] ? +m[2] : Infinity, rate = num(m[3]);
        const part = Math.max(0, Math.min(x, hi) - lo);
        if (part > 0) { tot += part * rate / 100; det.push(`${eur(part)} × ${String(rate).replace('.', ',')} %`); }
      }
      return { ok: true, montant: r2(tot), detail: det.join(' + ') };
    }
    return { ok: false };
  }
  // the fee of a situation in words, shown under each choice: « 26,41 € HT », « Barème : 1,935 % de 0 à 6 500 € ; … », « 1/4 des émoluments de l’acte principal »
  function describe(r) {
    const v = String(r?.valeur ?? ''), n = (x) => Number(x).toLocaleString('fr-FR');
    if (r.mode === 'fixe') return num(v) != null ? eur(num(v)) + ' HT' : 'Montant fixe';
    if (r.mode === 'fraction') return `${v || '?'} des émoluments de l’acte principal`;
    if (r.mode === 'pourcentage') return `${v.replace('.', ',')} % de l’assiette`;
    if (r.mode === 'tranches') return 'Barème : ' + v.split(';').filter(Boolean).map((t) => { const m = t.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)?\s*:\s*(\d+(?:[.,]\d+)?)$/); if (!m) return t;
      return `${String(m[3]).replace('.', ',')} % ${m[2] ? `de ${n(m[1])} à ${n(m[2])} €` : `au-delà de ${n(m[1])} €`}`; }).join(' ; ');
    if (r.mode === 'libre') return 'Honoraires libres';
    return 'Voir le texte de l’article';
  }
  // the same, as HTML: a brackets scale becomes a small table (tranche d’assiette | taux)
  function describeHtml(r) {
    if (r?.mode !== 'tranches') return `<span class="csitm">${esc0(describe(r))}</span>`;
    const n = (x) => Number(x).toLocaleString('fr-FR');
    const rows = String(r.valeur || '').split(';').filter(Boolean).map((t) => t.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)?\s*:\s*(\d+(?:[.,]\d+)?)$/)).filter(Boolean);
    if (!rows.length) return `<span class="csitm">${esc0(describe(r))}</span>`;
    return `<table class="btab"><thead><tr><th>Tranche d’assiette</th><th>Taux</th></tr></thead><tbody>${rows.map((m) => `<tr><td>${m[2] ? `De ${n(m[1])} € à ${n(m[2])} €` : `Plus de ${n(m[1])} €`}</td><td>${String(m[3]).replace('.', ',')} %</td></tr>`).join('')}</tbody></table>`;
  }
  const esc0 = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const needs = (mode) => (mode === 'fraction' ? 'Émoluments de l’acte principal (€ HT)' : mode === 'pourcentage' || mode === 'tranches' ? 'Assiette de l’émolument (€)' : null);
  const hint = { fraction: 'ex. 1/4, 1/2, 1', fixe: 'ex. 26,41', pourcentage: 'ex. 0,5', tranches: 'ex. 0-6500:3.870;6500-17000:1.596;17000-60000:1.064;60000-:0.799', libre: '', autre: '' };

  /* editable block inside the tax sheet */
  /* onCalc(amount | null): the fee of the act as computed, for the sheet's total */
  function mount(box, data, esc, onDirty, lex, onCalc = () => {}) {
    let rows = (data?.situations || []).map((x) => ({ ...x }));
    // nothing yet: propose the situations of the cited article (Légifrance text), saved only with « Enregistrer »
    let proposed = false;
    if (!rows.length && lex?.text) { rows = parse(lex.text); proposed = rows.length > 0; }
    // a scale saved before v3.16 could miss its last bracket ("Plus de 60 000 €"): offer the complete one
    let incomplet = null;
    if (!proposed && lex?.text) {
      const fresh = parse(lex.text);
      rows.forEach((r, i) => { const f = fresh[i]; if (r.mode === 'tranches' && f?.mode === 'tranches' && f.valeur.length > String(r.valeur).length && f.valeur.startsWith(r.valeur)) (incomplet ||= []).push([i, f.valeur]); });
    }
    const draw = () => {
      if (proposed && draw.n++) proposed = false; // the notice disappears once edited
      const editor = `${proposed ? `<p class="bprop">Proposé à partir du texte de l’article ${esc(lex.num)} (Légifrance${lex.debut ? `, en vigueur depuis le ${new Date(lex.debut).toLocaleDateString('fr-FR')}` : ''}). Vérifie puis enregistre la fiche pour le garder.</p>` : ''}<div class="brows">${rows.map((r, i) => `<div class="brow" data-i="${i}">
          <input type="text" class="b-lab" value="${esc(r.label)}" placeholder="Situation (ex. 1° Consenti par un tiers dans l’acte principal)">
          <select class="b-mode">${MODES.map(([k, l]) => `<option value="${k}" ${r.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <input type="text" class="b-val" value="${esc(r.valeur)}" placeholder="${hint[r.mode] || ''}" ${r.mode === 'libre' || r.mode === 'autre' ? 'disabled' : ''}>
          <button type="button" class="ghost del b-del" title="Retirer">🗑</button></div>`).join('') || '<p class="muted" style="margin:0">Aucune situation. Colle le texte de l’article ou ajoute une ligne.</p>'}</div>
        <p style="margin:6px 0"><button type="button" class="sec small b-add">+ Ajouter une situation</button>
          ${lex ? `<button type="button" class="sec small b-lex" title="Texte téléchargé depuis l’API Légifrance">⤓ Remplir depuis Légifrance (${esc(lex.num)})</button>` : ''}
          <button type="button" class="sec small b-paste">📋 Remplir depuis un texte copié</button></p>
        <div class="b-pastebox" hidden><textarea rows="5" placeholder="Colle ici le texte de l’article copié sur Légifrance (ex. « L'antichrèse et le cautionnement par acte séparé … donnent lieu à la perception : 1° … 2° … 3° … »)"></textarea>
          <p><button type="button" class="small b-go">Analyser le texte</button> <span class="muted sm">Remplace les situations actuelles.</span></p></div>`;
      const keepIn = box.querySelector('.c-in')?.value || '', keepSit = box.querySelector('.c-sit')?.value || '0', wasOpen = box.querySelector('.bedit')?.open;
      box.innerHTML = `${incomplet ? `<p class="bprop">⚠ Le barème enregistré semble incomplet : il manque la dernière tranche lue sur Légifrance. <button type="button" class="sec small b-fix">Compléter le barème</button></p>` : ''}${rows.length ? `<div class="calc emacte">${rows.length > 1 ? `<label>Situation</label><div class="c-sits">${rows.map((r, i) => `<label class="csit"><input type="radio" name="csit" value="${i}"><span>${esc(r.label || 'Situation ' + (i + 1))}${describeHtml(r)}</span></label>`).join('')}</div><input type="hidden" class="c-sit" value="0">` : `<input type="hidden" class="c-sit" value="0"><p class="muted sm" style="margin:0">${esc(rows[0].label || '')}</p>${describeHtml(rows[0])}`}
          <label class="c-lab"></label><div class="row"><input type="text" inputmode="decimal" class="c-in" value="${esc(keepIn)}"><span class="c-out"></span></div></div>`
        : '<p class="muted">Aucun tarif défini pour cet acte : renseigne le barème ci-dessous.</p>'}
        <details class="bedit" ${!rows.length || proposed || wasOpen ? 'open' : ''}><summary>Barème appliqué <span class="muted sm">(${rows.length} situation(s), modifiable)</span></summary>${editor}</details>`;
      { const k = rows[+keepSit] ? keepSit : '0', h = box.querySelector('.c-sit'); if (h) h.value = k;
        box.querySelectorAll('input[name=csit]').forEach((r) => { r.checked = r.value === k; r.onchange = () => { h.value = r.value; calc(); }; }); }
      box.querySelectorAll('.brow').forEach((el) => {
        const i = +el.dataset.i;
        el.querySelector('.b-lab').oninput = (e) => { rows[i].label = e.target.value; onDirty(); };
        el.querySelector('.b-val').oninput = (e) => { rows[i].valeur = e.target.value; onDirty(); calc(); };
        el.querySelector('.b-mode').onchange = (e) => { rows[i].mode = e.target.value; onDirty(); draw(); };
        el.querySelector('.b-del').onclick = () => { rows.splice(i, 1); onDirty(); draw(); };
      });
      const bf = box.querySelector('.b-fix');
      if (bf) bf.onclick = () => { for (const [i, v] of incomplet) rows[i].valeur = v; incomplet = null; onDirty(); draw(); };
      box.querySelector('.b-add').onclick = () => { rows.push({ label: '', mode: 'fraction', valeur: '' }); onDirty(); draw(); };
      const bl = box.querySelector('.b-lex');
      if (bl) bl.onclick = () => {
        if (rows.length && !confirm(`Remplacer les situations actuelles par celles lues dans l’article ${lex.num} ?`)) return;
        const res = parse(lex.text); if (!res.length) return; rows = res; onDirty(); draw();
      };
      box.querySelector('.b-paste').onclick = () => { const pb = box.querySelector('.b-pastebox'); pb.hidden = !pb.hidden; if (!pb.hidden) pb.querySelector('textarea').focus(); };
      box.querySelector('.b-go').onclick = () => {
        const res = parse(box.querySelector('.b-pastebox textarea').value);
        if (!res.length) return;
        rows = res; onDirty(); draw();
      };
      const calc = () => {
        const s = box.querySelector('.c-sit'); if (!s) return;
        const r = rows[+s.value] || rows[0], need = needs(r.mode);
        box.querySelector('.c-in').hidden = !need;
        // the fixed amount is already written under its situation: no second « Émolument fixe » line
        box.querySelector('.c-lab').hidden = !need; box.querySelector('.c-out').hidden = !need;
        box.querySelector('.c-lab').textContent = need || (r.mode === 'fixe' ? 'Émolument fixe' : r.mode === 'libre' ? 'Honoraires libres : pas de calcul.' : 'Voir le texte de l’article');
        box.querySelector('.c-in').placeholder = r.mode === 'tranches' ? 'ex. 250 000' : '';
        const c = compute(r, box.querySelector('.c-in').value);
        box.querySelector('.c-out').innerHTML = c.ok ? `${need ? '= ' : ''}<b>${eur(c.montant)}</b> HT <span class="muted sm">${c.detail === 'montant fixe' ? '' : '(' + esc(c.detail) + ')'}</span>` : c.err ? `<span class="warn">${esc(c.err)}</span>` : '';
        onCalc(c.ok ? c.montant : null);
      };
      if (box.querySelector('.c-sit')) { box.querySelector('.c-sit').onchange = calc; box.querySelector('.c-in').oninput = calc; calc(); } else onCalc(null);
    };
    draw.n = 0; draw();
    return { read: () => ({ situations: rows.filter((r) => r.label || r.valeur) }) };
  }
  const FW = { '1': 'la totalité', '1/2': 'la moitié (1/2)', '1/3': 'un tiers (1/3)', '2/3': 'deux tiers (2/3)', '1/4': 'un quart (1/4)', '3/4': 'trois quarts (3/4)', '2': 'le double' };
  const fracWords = (v) => FW[String(v).replace(/\s/g, '')] || v;
  /* one-line summary for lists, search and export */
  const summary = (b) => (b?.situations || []).map((s) => `${s.label} : ${s.mode === 'fraction' ? fracWords(s.valeur) + ' des émoluments de l’acte principal' : s.mode === 'fixe' ? s.valeur + ' € HT' : s.mode === 'pourcentage' ? s.valeur + ' %' : s.mode === 'tranches' ? 'barème ' + s.valeur : s.mode === 'libre' ? 'honoraires libres' : 'voir le texte'}`).join(' ; ');

  /* text for "Base des émoluments" of a formality: the amount(s) of the article's table */
  function baseText(situations) {
    const l = (situations || []).filter((s) => s.mode !== 'libre' && s.mode !== 'autre');
    const one = (s) => (s.mode === 'fixe' ? `${String(s.valeur).replace('.', ',')} € HT` : summary({ situations: [s] }).replace(/^.*? : /, ''));
    if (!l.length) return '';
    if (l.length === 1) return one(l[0]);
    return l.map((s) => `${s.label.replace(/\s+/g, ' ').slice(0, 60)} : ${one(s)}`).join(' ; ');
  }
  return { parse, compute, mount, summary, baseText, describe, describeHtml, MODES };
})();
