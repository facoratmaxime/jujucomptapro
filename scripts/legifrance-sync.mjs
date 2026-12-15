#!/usr/bin/env node
/* Downloads the tariff articles of notaries (Code de commerce, A444-…) from the official
 * Légifrance API (PISTE) into data/legifrance.json, and logs what changed since the last run.
 *
 * Environment:
 *   PISTE_CLIENT_ID, PISTE_CLIENT_SECRET  (required, GitHub repository secrets)
 *   PISTE_SANDBOX=1                       use the PISTE sandbox instead of production
 *   PISTE_TOKEN_URL, PISTE_API_URL        override the endpoints (tests)
 *   LF_FROM, LF_TO                        range of A444 article numbers (default 1-200)
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

const OUT = process.env.LF_OUT || 'data/legifrance.json';
const SANDBOX = process.env.PISTE_SANDBOX === '1';
const TOKEN_URL = process.env.PISTE_TOKEN_URL || (SANDBOX ? 'https://sandbox-oauth.piste.gouv.fr/api/oauth/token' : 'https://oauth.piste.gouv.fr/api/oauth/token');
const API = process.env.PISTE_API_URL || (SANDBOX ? 'https://sandbox-api.piste.gouv.fr' : 'https://api.piste.gouv.fr') + '/dila/legifrance/lf-engine-app';
const CODE_COMMERCE = 'LEGITEXT000005634379';
const FROM = +(process.env.LF_FROM || 1), TO = +(process.env.LF_TO || 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Notaxe/1.0 (+https://github.com/facoratmaxime/jujucomptapro)';
let diagDone = false;
/* on the first refusal, try a few variants to see what the gateway accepts (statuses only, no secret printed) */
async function diagnose() {
  console.log('--- Diagnostic du refus 403 ---');
  const t = await getToken();
  const probes = [
    ['GET', '/consult/ping', null, {}],
    ['GET', '/search/ping', null, {}],
    ['POST', '/consult/getArticle', { id: 'LEGIARTI000032132242' }, {}],
    ['POST', '/consult/getArticle', { id: 'LEGIARTI000032132242' }, { 'User-Agent': 'curl/8.5.0' }],
    ['POST', '/consult/getArticle', { id: 'LEGIARTI000032132242' }, { Accept: '*/*' }],
    ['POST', '/consult/getArticleWithIdandNum', { id: CODE_COMMERCE, num: 'A444-127' }, {}],
    ['POST', '/search', { fond: 'CODE_ETAT', recherche: { champs: [{ typeChamp: 'NUM_ARTICLE', operateur: 'ET', criteres: [{ typeRecherche: 'EXACTE', valeur: 'A444-127', operateur: 'ET' }] }], pageNumber: 1, pageSize: 1, operateur: 'ET', sort: 'PERTINENCE', typePagination: 'ARTICLE' } }, {}],
  ];
  for (const [m, p, b, h] of probes) {
    try {
      const r = await fetch(API + p, { method: m, headers: { Authorization: 'Bearer ' + t, Accept: 'application/json', 'User-Agent': UA, ...(b ? { 'Content-Type': 'application/json' } : {}), ...h }, body: b ? JSON.stringify(b) : undefined });
      const txt = (await r.text()).replace(/\s+/g, ' ').slice(0, 160);
      console.log(`${m} ${p} ${Object.keys(h).length ? JSON.stringify(h) + ' ' : ''}→ ${r.status} ${r.headers.get('content-type') || ''} | ${txt}`);
    } catch (e) { console.log(`${m} ${p} → erreur réseau : ${e.message}`); }
  }
  console.log(`API : ${API}`);
  console.log('--- fin du diagnostic ---');
}

const { PISTE_CLIENT_ID: ID, PISTE_CLIENT_SECRET: SECRET } = process.env;
if (!ID || !SECRET) { console.error('PISTE_CLIENT_ID / PISTE_CLIENT_SECRET manquants (secrets du dépôt GitHub).'); process.exit(1); }

let token = null, tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp) return token;
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: ID, client_secret: SECRET, scope: 'openid' }) });
  if (!r.ok) throw new Error(`Jeton PISTE refusé (${r.status}) : ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  if (!token) console.log(`Jeton obtenu (type ${j.token_type || '?'}, portée « ${j.scope || '?'} », ${j.expires_in || '?'} s).`);
  token = j.access_token; tokenExp = Date.now() + ((j.expires_in || 3600) - 120) * 1000;
  return token;
}
async function call(path, body, attempt = 0, soft403 = false) {
  const r = await fetch(API + path, { method: 'POST', headers: { Authorization: 'Bearer ' + (await getToken()), 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA }, body: JSON.stringify(body) });
  if (r.status === 403 && process.env.LF_DIAG === '1' && !diagDone) { diagDone = true; await diagnose(); }
  if (r.status === 401 && attempt < 1) { token = null; return call(path, body, attempt + 1, soft403); }
  if ((r.status === 429 || r.status >= 500) && attempt < 7) {
    // quota per second/minute: wait what PISTE asks (Retry-After), else 2, 4, 8… up to 60 s
    const ra = +r.headers.get('retry-after');
    const wait = ra > 0 ? ra * 1000 + 250 : Math.min(60000, 2000 * 2 ** attempt);
    if (attempt === 0 || attempt >= 3) console.log(`\n${path} : trop de requêtes (${r.status}), nouvel essai dans ${Math.round(wait / 1000)} s`);
    await sleep(wait); return call(path, body, attempt + 1, soft403);
  }
  if (r.status === 403 && soft403) return { forbidden: true };
  if (r.status === 403) throw Object.assign(new Error(`Accès refusé (403) à l’API Légifrance sur ${SANDBOX ? 'le bac à sable (Sandbox)' : 'la production'} : l’application PISTE n’est pas abonnée à l’API « Légifrance » ou ses conditions d’utilisation (CGU) ne sont pas acceptées. Le jeton, lui, a bien été obtenu.`), { status: 403 });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`${path} → ${r.status} : ${(await r.text()).slice(0, 300)}`);
  return r.json();
}
const strip = (h) => String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

/* one article by its number: direct endpoint first, then search + getArticle */
let direct = true;
async function article(num) {
  if (direct) {
    try {
      const j = await call('/consult/getArticleWithIdandNum', { id: CODE_COMMERCE, num }, 0, true);
      if (j?.forbidden) { direct = false; console.log('Fonction directe « article par numéro » non autorisée pour cette application : passage par la recherche.'); }
      else if (j && (j.article || j.id)) return j.article || j;
      if (j === null) { /* not found or endpoint missing: try the search below */ }
    } catch (e) { if (e.status === 403) throw e; console.warn('getArticleWithIdandNum indisponible, passage par la recherche :', e.message); direct = false; }
  }
  const s = await call('/search', { fond: 'CODE_ETAT', recherche: {
    champs: [{ typeChamp: 'NUM_ARTICLE', operateur: 'ET', criteres: [{ typeRecherche: 'EXACTE', valeur: num, operateur: 'ET' }] }],
    filtres: [{ facette: 'NOM_CODE', valeurs: ['Code de commerce'] }], pageNumber: 1, pageSize: 5, operateur: 'ET', sort: 'PERTINENCE', typePagination: 'ARTICLE' } });
  const ids = [];
  for (const res of s?.results || []) for (const sec of res.sections || []) for (const ex of sec.extracts || []) if (ex.num === num && ex.id) ids.push(ex.id);
  for (const res of s?.results || []) for (const ex of res.extracts || []) if (ex.num === num && ex.id) ids.push(ex.id);
  if (!ids.length) return null;
  const a = await call('/consult/getArticle', { id: ids[0] });
  return a?.article || a;
}

const day = (ms) => (ms && ms < 32000000000000 ? new Date(ms).toISOString().slice(0, 10) : null);
async function main() {
  let prev = { articles: {}, changes: [] };
  try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }
  const articles = {}, changes = [], today = new Date().toISOString().slice(0, 10);
  let missing = 0;
  for (let k = FROM; k <= TO; k++) {
    const num = `A444-${k}`;
    let a = null;
    try { a = await article(num); } catch (e) { console.error(num, e.message); throw e; }
    await sleep(+(process.env.LF_PAUSE || 600));
    if (!a || !(a.texte || a.texteHtml)) { missing++; continue; }
    const text = a.texte ? strip(a.texte) : strip(a.texteHtml);
    const hash = createHash('sha1').update(text).digest('hex').slice(0, 12);
    articles[num] = { num, id: a.id || null, cid: a.cid || null, etat: a.etat || null, debut: day(a.dateDebut), fin: day(a.dateFin), hash, text };
    const old = prev.articles?.[num];
    if (!old) { if (Object.keys(prev.articles || {}).length) changes.push({ num, date: today, type: 'nouveau' }); }
    else if (old.hash !== hash || old.etat !== articles[num].etat) changes.push({ num, date: today, type: articles[num].etat && /ABROG/i.test(articles[num].etat) ? 'abrogé' : 'modifié', debut: articles[num].debut });
    process.stdout.write(`${num} ✓  `);
  }
  for (const num of Object.keys(prev.articles || {})) if (!articles[num]) changes.push({ num, date: today, type: 'retiré' });
  console.log(`\n${Object.keys(articles).length} articles, ${missing} numéros sans article, ${changes.length} changement(s).`);
  if (!Object.keys(articles).length) throw new Error('Aucun article récupéré : vérifier les identifiants et l’abonnement à l’API Légifrance.');
  const data = { source: 'API Légifrance (DILA) via PISTE', code: 'Code de commerce', texte: CODE_COMMERCE, maj: today,
    nb: Object.keys(articles).length, changes: [...changes, ...(prev.changes || [])].slice(0, 100), articles };
  // keep the same file (and no commit) when nothing changed but the date
  if (prev.articles && !changes.length && JSON.stringify(prev.articles) === JSON.stringify(articles)) { console.log('Aucun changement.'); return; }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(data, null, 1) + '\n');
  console.log(`Écrit : ${OUT}`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
