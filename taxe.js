/* Reading of "Projet de taxe" PDFs (tax projects exported by the office software).
 * Only the tax lines and totals are kept (no header, no client). */
'use strict';

const Taxe = (() => {
  const num = (s) => { const v = parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  const isNum = (s) => /^-?\d{1,3}([\s  ]?\d{3})*[.,]\d{2}$/.test(s.trim());
  const eur = (v) => (v == null ? '' : v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');
  const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase();

  /* text items with positions, page by page */
  async function items(file) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const c = await (await pdf.getPage(i)).getTextContent();
      pages.push(c.items.filter((x) => x.str.trim()).map((x) => ({ s: x.str.normalize('NFC'), x: x.transform[4], y: x.transform[5], w: x.width })));
    }
    return pages;
  }
  /* group items into visual lines (same y), left to right */
  function lines(its) {
    const out = [];
    for (const it of [...its].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const l = out.find((L) => Math.abs(L.y - it.y) < 2.5);
      if (l) l.items.push(it); else out.push({ y: it.y, items: [it] });
    }
    out.forEach((l) => l.items.sort((a, b) => a.x - b.x));
    return out;
  }
  function category(d) {
    const t = d.toUpperCase();
    if (/^\d{3}\s*-/.test(d.trim())) return 'formalites';
    if (/PUBLICIT[EÉ] FONCI|C\.?S\.?I\.?|ENREGISTREMENT|DROITS?\b|TAXE (ADD|COMMUNALE|D[EÉ]PART)|MUTATION|TR[EÉ]SOR|FISCAL/.test(t)) return 'tresor';
    if (/D[EÉ]BOURS|ADSN|MICEN|GREFFE|FRAIS|PR[EÉ]VI|^\*/.test(t)) return 'debours';
    if (/HONORAIRE/.test(t)) return 'honoraires';
    return 'acte';
  }

  async function parse(file) {
    const pages = await items(file);
    const flat = pages.flat().map((i) => i.s).join(' ').replace(/\s+/g, ' ');
    if (!/Projet de taxe/i.test(flat) || !/Descriptif/i.test(flat)) return null;
    const res = { numero: (flat.match(/Projet de taxe n°\s*(\d+)/i) || [])[1] || '',
      libelle: ((flat.match(/Libell[ée]\s*:\s*(.+?)\s+Date Acte/i) || [])[1] || '').trim(), lignes: [], totaux: {} };

    for (const its of pages) {
      const L = lines(its);
      const hi = L.findIndex((l) => l.items.some((i) => /^Descriptif$/i.test(i.s.trim())));
      if (hi < 0) continue;
      // column centers from the header row
      const head = L[hi].items, center = (re) => { const h = head.find((i) => re.test(i.s)); return h ? h.x + h.w / 2 : null; };
      const cols = [['base', center(/Base/i)], ['unitaire', center(/unitaire/i)], ['montant', center(/^Montant$/i)]].filter((c) => c[1] != null);
      const descRight = Math.min(...cols.map((c) => c[1])) - 40;
      let last = null;
      for (let k = hi + 1; k < L.length; k++) {
        const row = L[k].items;
        if (row.some((i) => /^(Trésors?|Émoluments d|Total)/i.test(i.s.trim()))) break; // totals block
        const desc = row.filter((i) => !(isNum(i.s) && i.x > descRight)).map((i) => i.s.trim()).join(' ').replace(/\s+/g, ' ').trim();
        const nums = row.filter((i) => isNum(i.s) && i.x > descRight);
        if (!nums.length) { if (last && desc) last.descriptif += ' ' + desc; continue; }
        const line = { descriptif: desc, base: null, unitaire: null, montant: null };
        for (const n of nums) {
          const cx = n.x + n.w / 2;
          const col = cols.reduce((a, c) => (Math.abs(c[1] - cx) < Math.abs(a[1] - cx) ? c : a));
          line[col[0]] = num(n.s);
        }
        res.lignes.push(line); last = line;
      }
    }
    res.lignes.forEach((l) => { l.descriptif = l.descriptif.replace(/\s+/g, ' ').trim(); l.cat = category(l.descriptif); });

    // totals printed on the document
    const T = (re) => { const m = flat.match(re); return m ? num(m[1]) : null; };
    const N = '(-?\\d{1,3}(?:[\\s\\u00a0\\u202f]?\\d{3})*[.,]\\d{2})';
    res.totaux = {
      tresor: T(new RegExp('Trésors?\\s+' + N, 'i')),
      debours: T(new RegExp('Déboursé non soumis à TVA\\s+' + N, 'i')),
      emolActe: T(new RegExp('Émoluments d.acte\\s+' + N, 'i')),
      emolForm: T(new RegExp('Émoluments de formalités\\s+' + N, 'i')),
      ht: T(new RegExp('Total H\\.?T\\.?\\s+' + N, 'i')),
      tva: T(new RegExp('TVA [\\d,.]+\\s*%\\s*sur\\s*' + N + '\\s+' + N, 'i')) != null ? num(flat.match(new RegExp('TVA [\\d,.]+\\s*%\\s*sur\\s*' + N + '\\s+' + N, 'i'))[2]) : null,
      total: T(new RegExp('TOTAL\\s*:?\\s*\\(Euros\\)\\s+' + N, 'i')),
    };
    // sums by block, compared with the printed totals
    const sum = (c) => Math.round(res.lignes.filter((l) => l.cat === c).reduce((a, l) => a + (l.montant || 0), 0) * 100) / 100;
    res.sommes = { acte: sum('acte'), formalites: sum('formalites'), debours: sum('debours'), tresor: sum('tresor'), honoraires: sum('honoraires') };
    const chk = [['acte', 'emolActe'], ['formalites', 'emolForm'], ['debours', 'debours'], ['tresor', 'tresor']];
    res.ecarts = chk.filter(([a, b]) => res.totaux[b] != null && Math.abs(res.sommes[a] - res.totaux[b]) > 0.011).map(([a]) => a);
    return res.lignes.length ? res : null;
  }

  /* values proposed for the tax sheet */
  function toFiche(m) {
    const by = (c) => m.lignes.filter((l) => l.cat === c);
    const acte = by('acte');
    const qty = (l) => (l.base && l.base !== 1 ? ` (×${l.base.toLocaleString('fr-FR')})` : '');
    return {
      tarif: acte.map((l) => l.descriptif).join(' ; '),
      base: acte.filter((l) => l.base).map((l) => eur(l.base)).join(' ; '),
      formalites: by('formalites').map((l) => l.descriptif.replace(/^(\d{3})\s*-\s*/, '$1 – ') + qty(l)).join(' ; '),
      droits: by('tresor').map((l) => l.descriptif + (l.base && l.base !== 1 ? ` sur ${eur(l.base)}` : '') + ` : ${eur(l.montant)}`).join(' ; '),
    };
  }

  const LABELS = { acte: 'Émolument d’acte', formalites: 'Émoluments de formalités', honoraires: 'Honoraires', debours: 'Débours', tresor: 'Trésor (droits et taxes)' };
  function html(m, esc) {
    const blocks = Object.keys(LABELS).filter((c) => m.lignes.some((l) => l.cat === c)).map((c) => `
      <tr class="blk"><td colspan="3">${LABELS[c]}</td><td class="r">${eur(m.sommes[c])}</td></tr>
      ${m.lignes.filter((l) => l.cat === c).map((l) => `<tr><td>${esc(l.descriptif)}</td><td class="r">${l.base == null ? '' : l.base.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}</td><td class="r">${l.unitaire == null ? '' : eur(l.unitaire)}</td><td class="r">${eur(l.montant)}</td></tr>`).join('')}`).join('');
    const t = m.totaux;
    return `<table class="taxe"><thead><tr><th>Descriptif</th><th class="r">Base</th><th class="r">Unitaire</th><th class="r">Montant</th></tr></thead><tbody>${blocks}
      ${t.ht != null ? `<tr class="tot"><td colspan="3">Total H.T. (émoluments)</td><td class="r">${eur(t.ht)}</td></tr>` : ''}
      ${t.tva != null ? `<tr class="tot"><td colspan="3">TVA</td><td class="r">${eur(t.tva)}</td></tr>` : ''}
      ${t.total != null ? `<tr class="tot big"><td colspan="3">TOTAL</td><td class="r">${eur(t.total)}</td></tr>` : ''}</tbody></table>
      ${m.ecarts.length ? `<p class="warn">⚠ Écart entre les lignes lues et les totaux du PDF (${m.ecarts.map((c) => LABELS[c]).join(', ')}) : vérifie le détail.</p>` : '<p class="muted">✓ Totaux vérifiés avec ceux du PDF.</p>'}`;
  }

  return { parse, toFiche, html, eur };
})();
