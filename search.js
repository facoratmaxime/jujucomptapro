/* Global search: folder and file names, tax sheets, comments, tax model lines
 * and the full text of the PDFs (indexed in the background, cached in IndexedDB). */
'use strict';

const Search = (() => {
  // lower case, no accents, same length as the input (so positions match for snippets)
  const fold = (s) => [...String(s || '')].map((c) => (c.normalize('NFD')[0] || c).toLowerCase().charAt(0) || c).join('');
  const MAX_PAGES = 80;

  /* ---------- PDF text index ---------- */
  const idx = { running: false, done: 0, total: 0, listeners: new Set() };
  const emit = () => idx.listeners.forEach((f) => f(idx));
  async function pdfFullText(blob) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
    let t = '';
    for (let i = 1; i <= Math.min(pdf.numPages, MAX_PAGES); i++) {
      const c = await (await pdf.getPage(i)).getTextContent();
      t += c.items.map((x) => x.str + (x.hasEOL ? ' ' : '')).join(' ') + ' ';
    }
    pdf.destroy();
    return t.normalize('NFC').replace(/\s+/g, ' ').trim();
  }
  /* ---------- Word / Excel / LibreOffice: zip archives of XML, read with the browser's own DecompressionStream ---------- */
  const INDEXABLE = /\.(pdf|docx|docm|dotx|xlsx|xlsm|odt|ods)$/i;
  async function unzip(blob, wanted) {
    const buf = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let e = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('Archive illisible');
    const count = dv.getUint16(e + 10, true), out = {}, dec = new TextDecoder();
    let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true);
      const xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + xlen + clen;
      if (!wanted(name)) continue;
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      const data = buf.subarray(start, start + csize);
      let bytes = null;
      if (method === 0) bytes = data;
      else if (method === 8 && typeof DecompressionStream !== 'undefined')
        bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      if (bytes) out[name] = dec.decode(bytes);
    }
    return out;
  }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
  const strip = (x, paraEnd) => unxml(x.replace(paraEnd, '\n').replace(/<[^>]+>/g, ' '));
  async function officeText(name, blob) {
    const ext = name.split('.').pop().toLowerCase();
    if (ext.startsWith('doc') || ext === 'dotx') {
      const z = await unzip(blob, (n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));
      return Object.keys(z).sort().map((k) => strip(z[k].replace(/<w:instrText[^>]*>.*?<\/w:instrText>/g, ''), /<\/w:p>/g)).join('\n');
    }
    if (ext.startsWith('xls')) {
      const z = await unzip(blob, (n) => n === 'xl/sharedStrings.xml' || n === 'xl/workbook.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
      const parts = [];
      if (z['xl/workbook.xml']) parts.push([...z['xl/workbook.xml'].matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) => unxml(m[1])).join(' · '));
      if (z['xl/sharedStrings.xml']) parts.push(strip(z['xl/sharedStrings.xml'], /<\/si>/g));
      for (const k of Object.keys(z).filter((k) => k.includes('worksheets/'))) {
        for (const m of z[k].matchAll(/<c\b([^>]*)>(.*?)<\/c>/gs)) {
          if (/\bt="s"/.test(m[1])) continue; // shared strings already taken
          const v = m[2].match(/<v>([^<]*)<\/v>/) || m[2].match(/<t[^>]*>([^<]*)<\/t>/);
          if (v) parts.push(unxml(v[1]));
        }
      }
      return parts.join(' ');
    }
    if (ext === 'odt' || ext === 'ods') {
      const z = await unzip(blob, (n) => n === 'content.xml');
      return z['content.xml'] ? strip(z['content.xml'], /<\/text:p>|<\/table:table-cell>/g) : '';
    }
    return '';
  }
  async function fileText(n) {
    const blob = await FS.blob(n);
    const t = /\.pdf$/i.test(n.name) ? await pdfFullText(blob) : await officeText(n.name, blob);
    return t.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 2000000);
  }

  const key = (n) => 't:' + n.id;
  const stamp = (n) => `${n.rev || 0}|${n.md5 || ''}|${n.size || 0}`;
  async function indexPdfs() {
    if (idx.running) return;
    idx.running = true;
    try {
      const files = (await Nodes.all()).filter((n) => n.kind === 'file' && !n.deleted && n.hasBlob !== false && INDEXABLE.test(n.name));
      const todo = [];
      for (const n of files) { const c = await kvGet(key(n)); if (!c || c.stamp !== stamp(n)) todo.push(n); }
      idx.total = todo.length; idx.done = 0; emit();
      for (const n of todo) {
        let text = '';
        try { text = await fileText(n); } catch (e) { console.warn('index', n.name, e); }
        await kvSet(key(n), { stamp: stamp(n), text });
        idx.done++; emit();
        await new Promise((r) => setTimeout(r, 30)); // keep the app responsive
      }
    } finally { idx.running = false; idx.total = 0; emit(); }
  }

  /* ---------- search ---------- */
  async function run(q, { sections, comptaId, ficheFile, notesFile, modelesDir }) {
    const words = fold(q).split(/\s+/).filter((w) => w.length > 1 || /\d/.test(w));
    if (!words.length) return [];
    const all = (await Nodes.all()).filter((n) => !n.deleted);
    const byId = new Map(all.map((n) => [n.id, n]));
    const kids = new Map();
    for (const n of all) { if (!kids.has(n.parent)) kids.set(n.parent, []); kids.get(n.parent).push(n); }
    // section of a node, and the "card" folder (direct child of a section) it belongs to
    const locate = (n) => {
      let x = n, card = null;
      const ids = [].concat(comptaId);
      while (x && x.parent && !ids.includes(x.parent)) { card = x; x = byId.get(x.parent); }
      if (!x || !ids.includes(x.parent)) return null;
      return { sec: sections.find((s) => s.nom === x.name), secDir: x, card: card && card.kind === 'directory' ? card : null };
    };
    const readFiche = async (dir) => {
      const f = (kids.get(dir.id) || []).find((c) => c.name === ficheFile && c.kind === 'file');
      if (!f) return {};
      try { return JSON.parse(await (await FS.blob(f)).text()); } catch { return {}; }
    };
    const hits = [];
    const score = (fields) => {
      // every word must appear somewhere; title matches count more
      let s = 0, snip = null;
      for (const w of words) {
        let found = false;
        for (const [name, text, weight] of fields) {
          const i = fold(text).indexOf(w);
          if (i >= 0) { found = true; s += weight; if (!snip && name !== 'titre') snip = { name, text, i, len: w.length }; break; }
        }
        if (!found) return null;
      }
      return { s, snip };
    };
    for (const n of all) {
      const loc = locate(n);
      if (!loc || !loc.sec) continue;
      if (n.kind === 'directory') {
        if (n.name === modelesDir) continue;
        const isSection = n.id === loc.secDir.id;
        const isCard = loc.card && loc.card.id === n.id;
        if (!isSection && !isCard) continue;
        const f = await readFiche(n);
        const lignes = Object.values(f.modeles || {}).flatMap((m) => [m.libelle, ...(m.lignes || []).map((l) => l.descriptif)]).join(' · ');
        const r = score([['titre', n.name, 5], ['Article', [f.article, ...(f.articlesAutres || [])].join(' · '), 3], ['Tarif', f.tableau || (f.numero ? 'Tableau 5, n° ' + f.numero : ''), 3], ['Tarif', f.tarif, 3], ['Tarif selon la situation', Bareme.summary(f.bareme), 2], ['Base', f.base, 2], ['Formalités', f.formalites, 2],
          ['Droits', f.droits, 2], ['Commentaires', f.commentaires, 2], ['Journal', (f.journal || []).map((e) => e.t).join(' · '), 2], ['Texte de l’article (Légifrance)', (Lex.get(f.article) || {}).text || '', 1], ['Modèle de taxe', lignes, 2], ['Titre', f.titre, 1]]);
        if (r) hits.push({ type: isSection ? 'rubrique' : 'dossier', node: n, ...loc, ...r });
      } else {
        if (n.name === ficheFile || n.name === notesFile) continue;
        const c = INDEXABLE.test(n.name) ? await kvGet(key(n)) : null;
        const r = score([['titre', n.name, 4], [/\.pdf$/i.test(n.name) ? 'Texte du PDF' : 'Contenu du fichier', c?.text || '', 1]]);
        if (r) hits.push({ type: 'fichier', node: n, ...loc, ...r });
      }
    }
    return hits.sort((a, b) => b.s - a.s || a.node.name.localeCompare(b.node.name, 'fr'));
  }
  function snippet(sn, esc) {
    if (!sn) return '';
    const a = Math.max(0, sn.i - 70), b = Math.min(sn.text.length, sn.i + sn.len + 90);
    return `<span class="lab">${esc(sn.name)} :</span> ${a > 0 ? '…' : ''}${esc(sn.text.slice(a, sn.i))}<mark>${esc(sn.text.slice(sn.i, sn.i + sn.len))}</mark>${esc(sn.text.slice(sn.i + sn.len, b))}${b < sn.text.length ? '…' : ''}`;
  }
  function highlight(text, q, esc) {
    const words = fold(q).split(/\s+/).filter((w) => w.length > 1 || /\d/.test(w)), f = fold(text);
    const marks = new Array(text.length).fill(false);
    for (const w of words) { let i = f.indexOf(w); while (i >= 0) { for (let k = i; k < i + w.length; k++) marks[k] = true; i = f.indexOf(w, i + 1); } }
    let out = '', open = false;
    for (let i = 0; i < text.length; i++) {
      if (marks[i] && !open) { out += '<mark>'; open = true; } else if (!marks[i] && open) { out += '</mark>'; open = false; }
      out += esc(text[i]);
    }
    return out + (open ? '</mark>' : '');
  }

  const textOf = async (n) => { const c = await kvGet(key(n)); return c && c.stamp === stamp(n) ? c.text : null; };
  return { run, snippet, highlight, indexPdfs, textOf, onIndex: (f) => idx.listeners.add(f), idx, fold };
})();
