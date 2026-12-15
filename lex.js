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
  const fr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '');
  return { load, numOf, get, changeOf, fr, get data() { return data; } };
})();
