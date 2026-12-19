/* Texts of the tariff articles downloaded from the Légifrance API by the weekly GitHub task
 * (data/legifrance.json). The app works without this file. */
'use strict';

const Lex = (() => {
  let data = null, loading = null;
  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) loading = fetch('data/legifrance.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => (data = d));
    return loading;
  }
  // "C. com., art. A. 444-127" / "A444-127" / "art. A 444-127" -> "A444-127"
  const numOf = (ref) => { const m = String(ref || '').match(/\b([ALRD])\s?\.?\s?(\d{3})\s?-\s?(\d+(?:-\d+)?)/); return m ? `${m[1]}${m[2]}-${m[3]}` : null; };
  const get = (ref) => { const n = numOf(ref); return n && data?.articles ? data.articles[n] || null : null; };
  const changeOf = (ref) => { const n = numOf(ref); return n && data?.changes ? data.changes.find((c) => c.num === n) || null : null; };
  // numbers of tableau 5 an article covers, read in its text ("numéro 98 du tableau 5", "numéros 168 à 170 du tableau 5")
  const numerosOf = (ref) => {
    const a = get(ref); if (!a) return [];
    const m = a.text.match(/num[ée]ros?\s+(\d+)(?:\s*(à|et)\s*(\d+))?\s+du\s+tableau\s+(?:5\b|mentionn[ée] à l.article A\.\s?444-53)/i); if (!m) return [];
    if (!m[3]) return [+m[1]];
    if (m[2] === 'et') return [+m[1], +m[3]];
    return Array.from({ length: Math.max(0, +m[3] - +m[1] + 1) }, (_, i) => +m[1] + i);
  };
  // the tariff article of a tableau 5 number, according to Légifrance
  const articleOfNumero = (n) => {
    if (!data?.articles || !n) return null;
    for (const k of Object.keys(data.articles)) if (k.startsWith('A444-') && numerosOf(k).includes(+n)) return k;
    return null;
  };
  const fr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '');
  return { load, numOf, get, changeOf, numerosOf, articleOfNumero, fr, get data() { return data; } };
})();
