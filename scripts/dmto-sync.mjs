// Departmental transfer-duty rates (DMTO): the DGFiP publishes a PDF table, usually every month, on
// https://www.impots.gouv.fr/droits-denregistrement ("Taux, abattements et exonérations au JJ/MM/AAAA").
// This script finds the newest table, reads the rate of every department and writes data/dmto.json.
// The app compares it with its own snapshot (pretaxe/departements.js) and warns when a rate changed.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const PAGE = 'https://www.impots.gouv.fr/droits-denregistrement';
const OUT = 'data/dmto.json';
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; notaxe-dmto-check; +https://github.com/facoratmaxime/jujucomptapro)' };

const html = await (await fetch(PAGE, { headers: UA })).text();
const links = [...html.matchAll(/href="([^"]*dmto_(\d{4})-(\d{2})\.pdf)"/g)].map((m) => ({ url: new URL(m[1], PAGE).href, an: +m[2], mois: +m[3] }));
if (!links.length) { console.error('Aucun tableau DMTO trouvé sur la page : la page a peut-être changé.'); process.exit(1); }
links.sort((a, b) => b.an - a.an || b.mois - a.mois);
const last = links[0], fichier = last.url.split('/').pop(), date = `${last.an}-${String(last.mois).padStart(2, '0')}-01`;
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const today = new Date().toISOString().slice(0, 10);
if (prev && prev.fichier === fichier && !process.env.DMTO_FORCE) {
  writeFileSync(OUT, JSON.stringify({ ...prev, verifie: today }, null, 1) + '\n');
  console.log(`Toujours le tableau ${fichier} : rien de nouveau.`);
  process.exit(0);
}
const pdf = Buffer.from(await (await fetch(last.url, { headers: UA })).arrayBuffer());
writeFileSync('/tmp/dmto.pdf', pdf);
const txt = execFileSync('pdftotext', ['-layout', '/tmp/dmto.pdf', '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
if (process.env.DMTO_DEBUG) { console.log(txt.split('\n').filter((l) => /^\s*(\d{2,3}|2A|2B)\s+\S/.test(l)).slice(0, 400).join('\n')); process.exit(0); }

// The first table lists each department on one line: "75 Paris   5,00 %   4,50 %". First column: rate voted
// under the 2025 finance act (up to 5 %, not for first-time buyers), empty when the department did not raise
// it; second column: rate of CGI art. 1594 D (droit commun, also the first-time buyers' rate). Further right,
// other columns (allowances, reduced rates) are ignored. A long name may push the rates to the next line.
const lines = txt.split('\n'), stop = lines.findIndex((l, i) => i > 50 && /^\s*01\s+AIN\b/.test(l));
const rows = lines.slice(0, stop > 0 ? stop : undefined);
const rates = (l) => [...l.matchAll(/(\d),(\d{2})\s*%/g)].filter((m) => m.index < 95).map((m) => +`${m[1]}.${m[2]}`);
const depts = {};
for (let i = 0; i < rows.length; i++) {
  const m = rows[i].match(/^\s*(\d{2,3}|2A|2B)\s+(?:–\s*)?(\S.*?)(?:\s{2,}|$)/);
  if (!m) continue;
  let r = rates(rows[i]), j = i;
  while (!r.length && j < i + 3 && j + 1 < rows.length && !/^\s*(\d{2,3}|2A|2B)\s+\S/.test(rows[j + 1])) r = rates(rows[++j]);
  if (!r.length) continue;
  const [code, nom] = [m[1], m[2].trim()];
  const e = r.length >= 2 ? { taux: r[0], droitCommun: r[1] } : { taux: r[0], droitCommun: r[0] };
  if (code === '69') { (depts['69'] ||= { parties: {} }).parties[/métropole de lyon/i.test(nom) ? 'metropole' : 'rhone'] = e; continue; }
  if (code === '20') { depts['2A'] = { ...e }; depts['2B'] = { ...e }; continue; }
  if (!depts[code]) depts[code] = e;
}
// Bas-Rhin and Haut-Rhin are one authority (Collectivité européenne d'Alsace), listed on a line of its own
if (!depts['67'] || !depts['68']) {
  const i = rows.findIndex((l) => /alsace|\b6[78]\b.*rhin/i.test(l));
  if (i >= 0) { let r = []; for (let j = i; j < Math.min(i + 3, rows.length) && !r.length; j++) r = rates(rows[j]);
    if (r.length) { const e = r.length >= 2 ? { taux: r[0], droitCommun: r[1] } : { taux: r[0], droitCommun: r[0] }; depts['67'] ||= { ...e }; depts['68'] ||= { ...e }; }
    else console.error('Ligne Alsace sans taux :', rows.slice(i, i + 3).join(' / ')); }
  else console.error('Pas de ligne Alsace :', rows.filter((l) => /rhin|alsace|^\s*6[678]/i.test(l)).join(' / '));
}
if (depts['69']) { const p = depts['69'].parties, a = p.metropole || p.rhone, b = p.rhone || p.metropole; depts['69'] = { ...a, ...(a.taux !== b.taux ? { rhoneHorsMetropole: b } : {}) }; }

// sanity checks: every department, rates within the legal bounds (1.20 % to 5 %)
const attendus = [...Array.from({ length: 95 }, (_, k) => String(k + 1).padStart(2, '0')).filter((c) => c !== '20'), '2A', '2B', '971', '972', '973', '974', '976'];
const manquants = attendus.filter((c) => !depts[c]), hors = Object.entries(depts).filter(([, d]) => !(d.taux >= 1.2 && d.taux <= 5 && d.droitCommun >= 1.2 && d.droitCommun <= 5));
if (manquants.length || hors.length) {
  console.error(`Tableau ${fichier} mal lu : manquants ${manquants.join(', ') || '—'} ; hors limites ${hors.map(([c]) => c).join(', ') || '—'}.`);
  console.error('Lignes lues :', JSON.stringify(depts));
  process.exit(1);
}
const res = { source: PAGE, fichier, url: last.url, date, verifie: today, depts: Object.fromEntries(attendus.map((c) => [c, depts[c]])) };
writeFileSync(OUT, JSON.stringify(res, null, 1) + '\n');
const changes = prev ? attendus.filter((c) => JSON.stringify(prev.depts?.[c]) !== JSON.stringify(res.depts[c])) : [];
console.log(`Tableau ${fichier} lu : ${attendus.length} départements.${prev ? ` Changements : ${changes.join(', ') || 'aucun'}.` : ''}`);
