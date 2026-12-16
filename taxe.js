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

  /* Legal article references in a text, e.g. "C. com., art. A. 444-118".
   * Returns the main one (tariff article A. 444-… first seen, else the most cited) and a few others. */
  const CODES = [[/^(C\.\s?com\.|Code de commerce)/i, 'C. com.'], [/^(C\.\s?G\.\s?I\.|CGI|Code g[ée]n[ée]ral des imp[ôo]ts)/i, 'CGI'],
    [/^(C\.\s?civ\.|Code civil)/i, 'C. civ.'], [/^(C\.\s?trav\.|Code du travail)/i, 'C. trav.'], [/^(CSS|C\.\s?s[ée]c\.\s?soc\.|Code de la s[ée]curit[ée] sociale)/i, 'CSS']];
  const codeOf = (s) => { for (const [re, c] of CODES) if (re.test(s.trim())) return c; return null; };
  function articles(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const re = /\b([ALRD])\s?\.?\s?(\d{1,4})\s?[-‑–]\s?(\d{1,4}(?:\s?[-‑–]\s?\d{1,3})?)\b/g;
    const found = new Map(); let m;
    while ((m = re.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 40), m.index), after = t.slice(re.lastIndex, re.lastIndex + 40);
      if (!/art(icle)?s?\.?\s*$/i.test(before) && m[2] !== '444') continue; // without "art." keep only tariff articles
      const cb = before.match(/(C\.\s?com\.|C\.\s?G\.\s?I\.|CGI|C\.\s?civ\.|C\.\s?trav\.|CSS|Code [^,.;]{3,30})\s*,?\s*art(icle)?s?\.?\s*$/i);
      const ca = after.match(/^\s*(?:du|de la|,)?\s*(C\.\s?com\.|C\.\s?G\.\s?I\.|CGI|C\.\s?civ\.|C\.\s?trav\.|CSS|Code [a-zéèêûô ]{3,30})/i);
      let code = (cb && codeOf(cb[1])) || (ca && codeOf(ca[1])) || (m[2] === '444' ? 'C. com.' : null);
      const ref = `${code ? code + ', ' : ''}art. ${m[1]}. ${m[2]}-${m[3].replace(/\s/g, '').replace(/[‑–]/g, '-')}`;
      const e = found.get(ref) || { ref, n: 0, first: m.index, tarif: m[2] === '444' ? (m[1] === 'A' ? 2 : 1) : 0 };
      e.n++; found.set(ref, e);
    }
    // plain-number articles (art. 683 du CGI, art. 1394 du Code civil): only with a code next to them
    const re2 = /(?:(C\.\s?com\.|C\.\s?G\.\s?I\.|CGI|C\.\s?civ\.|C\.\s?trav\.|Code [^,.;]{3,30})\s*,\s*)?\bart(?:icle)?s?\.?\s*(\d{1,4}(?:\s?(?:bis|ter|quater|quinquies|[A-Z]{1,2}))?)\b(?!\s?[-‑–]\s?\d)(?:\s*(?:du|de la|,)\s*(C\.\s?com\.|C\.\s?G\.\s?I\.|CGI|C\.\s?civ\.|C\.\s?trav\.|[Cc]ode [a-zéèêûô ]{3,30}))?/g;
    while ((m = re2.exec(t))) {
      const code = (m[1] && codeOf(m[1])) || (m[3] && codeOf(m[3]));
      if (!code) continue;
      const ref = `${code}, art. ${m[2].replace(/\s+/g, ' ')}`;
      const e = found.get(ref) || { ref, n: 0, first: m.index, tarif: 0 };
      e.n++; found.set(ref, e);
    }
    const list = [...found.values()];
    if (!list.length) return { principal: '', autres: [] };
    const early = list.filter((e) => e.tarif === 2 && e.first < 1500).sort((a, b) => a.first - b.first)[0];
    const ranked = list.sort((a, b) => (b.tarif - a.tarif) || (b.n - a.n) || (a.first - b.first));
    const principal = (early || ranked[0]).ref;
    return { principal, autres: ranked.map((e) => e.ref).filter((r) => r !== principal).slice(0, 5) };
  }

  /* "Tableau 5, n° 98" (or "n° 98 du tableau 5"): entry of the tariff tables annexed to the Code de commerce */
  function tableaux(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const found = [];
    // the title of a tariff fascicle: "Tableau 5, Actes. – NAME OF THE ACT. – Tableau 5, n° 98": this one is the reference
    const title = t.match(/Tableau\s*\d+\s*,\s*[A-Za-zÀ-ÿ]+\s*\.\s*[–—-]\s*.+?\s*\.?\s*[–—-]\s*Tableau\s*(\d+)\s*,\s*n\s*[°ºo]\s*(\d+)/i);
    if (title) found.push({ ref: `Tableau ${title[1]}, n° ${title[2]}`, n: 1, first: -1 });
    const push = (tb, n, i) => { const ref = `Tableau ${tb}, n° ${n}`; const e = found.find((x) => x.ref === ref); if (e) e.n++; else found.push({ ref, n: 1, first: i }); };
    for (const m of t.matchAll(/Tableau\s*(\d+)\s*,\s*n\s*[°ºo]\s*(\d+)/gi)) push(m[1], m[2], m.index);
    for (const m of t.matchAll(/\bn\s*[°ºo]\s*(\d+)\s+du\s+tableau\s*(\d+)/gi)) push(m[2], m[1], m.index);
    if (!found.length) return { principal: '', autres: [] };
    found.sort((a, b) => a.first - b.first);
    return { principal: found[0].ref, autres: found.slice(1).sort((a, b) => b.n - a.n).map((e) => e.ref).slice(0, 5) };
  }
  // Légifrance full-text search of "98 du tableau 5" finds the matching article (e.g. A444-118)
  const tableauUrl = (ref) => { const m = String(ref).match(/Tableau\s*(\d+)\s*,\s*n\s*°?\s*(\d+)/i); return m ? 'https://www.legifrance.gouv.fr/search/code?tab_selection=code&searchField=ALL&query=' + encodeURIComponent(`"${m[2]} du tableau ${m[1]}"`) + '&searchType=ALL&typePagination=DEFAULT&pageSize=10&page=1' : null; };

  /* "Base de perception : 15,09 €" in a formality PDF -> "15,09 €" (amount if there is one, else the short text) */
  // amounts as written in the tariff commentaries: "11, 24 euro(s)", "1 234,56 €", "15 euros"
  const AMOUNT = /(\d{1,3}(?:[\s  .]\d{3})*(?:\s*[,，]\s*\d{1,2})?)\s*(?:€|euros?(?:\s*\(\s*s\s*\))?|EUR\b)/gi;
  // a decimal amount without its currency (the PDF may put "euro(s)" elsewhere in the text)
  const DECIMAL = /(?:^|[^\d,.])(\d{1,3}(?:[\s  .]\d{3})*\s*[,，]\s*\d{2})(?![\d%])/g;
  function amountOf(str) {
    const v = parseFloat(str.replace(/[\s  ]/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(/[,，]/, '.'));
    if (isNaN(v)) return '';
    return v.toLocaleString('fr-FR', { minimumFractionDigits: /,\s?\d{1,2}$/.test(str) ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  }
  /* "Base de perception" of a formality: the amount given in that paragraph; when the PDF puts the bold amount
     elsewhere in the text ("L'émolument fixe de couvre…"), the fixed amount of the "Tarification" block */
  /* Base of a formality's fees, read in the commentary PDF:
     1. the amount of the "Base de perception" paragraph;
     2. otherwise the fixed amount given under "Tarification" (ex. "Archivage numérisé des actes 0,19 euro(s)"),
        also when the PDF puts the bold amount of the paragraph elsewhere in the text;
     3. otherwise a short wording of the paragraph ("le prix", "la valeur du bien"). */
  function basePerception(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const first = (zone, re = AMOUNT) => { re.lastIndex = 0; const x = re.exec(zone); return x ? amountOf(x[1]) : ''; };
    const m = t.match(/Base\s+de\s+perception\s*[:.–-]?\s*(.{1,400})/i);
    const sect = m ? m[1].split(/\s§\s*\d|\sExceptions?\b/)[0] : '';
    if (sect) { const a = first(sect.slice(0, 160)); if (a) return a; }
    // "Tarification (A. 28 févr. 2020) : … 11, 24 euro(s) § 1 …"
    const tm = t.match(/Tarification\b(.{0,500})/i);
    if (tm) {
      const zone = tm[1].split(/\s§\s*\d/)[0];
      const a = first(zone) || first(zone.replace(/\b(?:19|20)\d{2}\b/g, ' '), DECIMAL);
      if (a) return a;
    }
    if (!sect) return '';
    const short = sect.split(/[.;]\s|\s[–-]\s/)[0].trim();
    return short.length <= 60 && !/\b(?:couvre|peut|doit|est|sont)\b/i.test(short) ? short : '';
  }

  return { parse, toFiche, html, eur, articles, tableaux, tableauUrl, basePerception };
})();
