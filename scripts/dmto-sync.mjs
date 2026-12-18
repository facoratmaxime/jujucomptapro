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
