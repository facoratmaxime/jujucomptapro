#!/usr/bin/env node
/* Downloads the tariff articles of notaries (Code de commerce, A444-…) from the official
 * Légifrance API (PISTE) into data/legifrance.json, little by little (PISTE quotas):
 * each run checks a batch of article numbers, the never-seen and the oldest-checked first,
 * stops cleanly when the quota is reached, and logs what changed.
 *
 * Environment:
 *   PISTE_CLIENT_ID, PISTE_CLIENT_SECRET  (required, GitHub repository secrets)
 *   PISTE_SANDBOX=1                       use the PISTE sandbox instead of production
 *   PISTE_TOKEN_URL, PISTE_API_URL        override the endpoints (tests)
 *   LF_FROM, LF_TO                        range of A444 article numbers (default 1-200)
 *   LF_MAX                                article numbers checked per run (default 40)
 *   LF_PAUSE                              pause between calls in ms (default 1500)
 *   LF_DIAG=1                             print diagnostics on the first 403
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
const MAX = +(process.env.LF_MAX || 60), PAUSE = +(process.env.LF_PAUSE ?? 1500);
const MAX_WAIT = 90; // seconds: beyond that, the quota is exhausted for now -> stop and resume next run
const RECHECK_ABSENT_DAYS = 60;
const UA = 'Notaxe/1.0 (+https://github.com/facoratmaxime/jujucomptapro)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);
const nowIso = new Date().toISOString();

class Quota extends Error { constructor(s) { super(`Quota PISTE atteint : l’API demande d’attendre ${Math.round(s / 60)} min.`); this.wait = s; } }

const { PISTE_CLIENT_ID: ID, PISTE_CLIENT_SECRET: SECRET } = process.env;

let token = null, tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp) return token;
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: ID, client_secret: SECRET, scope: 'openid' }) });
  if (!r.ok) throw new Error(`Jeton PISTE refusé (${r.status}) : identifiants invalides ou ne correspondant pas à l’environnement (${SANDBOX ? 'Sandbox' : 'Production'}).`);
  const j = await r.json();
  if (!token) console.log(`Jeton obtenu (type ${j.token_type || '?'}, portée « ${j.scope || '?'} », ${j.expires_in || '?'} s).`);
  token = j.access_token; tokenExp = Date.now() + ((j.expires_in || 3600) - 120) * 1000;
  return token;
}
let diagDone = false;
async function call(path, body, attempt = 0, soft403 = false) {
  const r = await fetch(API + path, { method: 'POST', headers: { Authorization: 'Bearer ' + (await getToken()), 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA }, body: JSON.stringify(body) });
  if (r.status === 403 && process.env.LF_DIAG === '1' && !diagDone) { diagDone = true; await diagnose(); }
  if (r.status === 401 && attempt < 1) { token = null; return call(path, body, attempt + 1, soft403); }
  if (r.status === 429 || r.status >= 500) {
    const ra = +r.headers.get('retry-after');
    if (ra > MAX_WAIT) throw new Quota(ra);
    if (attempt >= 5) { if (r.status === 429) throw new Quota(ra || 3600); throw new Error(`${path} → ${r.status}`); }
    const wait = ra > 0 ? ra * 1000 + 250 : Math.min(60000, 3000 * 2 ** attempt);
    console.log(`\n${path} : ${r.status}, nouvel essai dans ${Math.round(wait / 1000)} s`);
    await sleep(wait); return call(path, body, attempt + 1, soft403);
  }
  if (r.status === 403 && soft403) return { forbidden: true };
  if (r.status === 403) throw Object.assign(new Error(`Accès refusé (403) à l’API Légifrance (${SANDBOX ? 'Sandbox' : 'Production'}) : application PISTE non abonnée à l’API « Légifrance » ou CGU non acceptées.`), { status: 403 });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`${path} → ${r.status} : ${(await r.text()).slice(0, 300)}`);
  return r.json();
}
async function diagnose() {
  console.log('--- Diagnostic du refus 403 ---');
  const t = await getToken();
  for (const [m, p, b] of [['GET', '/consult/ping'], ['POST', '/consult/getArticle', { id: 'LEGIARTI000032132242' }]]) {
    try {
      const r = await fetch(API + p, { method: m, headers: { Authorization: 'Bearer ' + t, Accept: 'application/json', 'User-Agent': UA, ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined });
      console.log(`${m} ${p} → ${r.status} | ${(await r.text()).replace(/\s+/g, ' ').slice(0, 160)}`);
    } catch (e) { console.log(`${m} ${p} → erreur réseau : ${e.message}`); }
  }
  console.log('--- fin du diagnostic ---');
}
const strip = (h) => String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

/* one article by its number: direct endpoint if allowed, else search + getArticle */
let direct = process.env.LF_DIRECT !== '0';
async function article(num) {
  if (direct) {
    const j = await call('/consult/getArticleWithIdandNum', { id: CODE_COMMERCE, num }, 0, true);
    if (j?.forbidden) { direct = false; console.log('Fonction directe « article par numéro » non autorisée : passage par la recherche.'); }
    else if (j && (j.article || j.id)) return j.article || j;
    await sleep(PAUSE);
  }
  const s = await call('/search', { fond: 'CODE_ETAT', recherche: {
    champs: [{ typeChamp: 'NUM_ARTICLE', operateur: 'ET', criteres: [{ typeRecherche: 'EXACTE', valeur: num, operateur: 'ET' }] }],
    filtres: [{ facette: 'NOM_CODE', valeurs: ['Code de commerce'] }], pageNumber: 1, pageSize: 5, operateur: 'ET', sort: 'PERTINENCE', typePagination: 'ARTICLE' } });
  // keep only hits of the Code de commerce, the version in force first
  const cands = [];
  for (const res of s?.results || []) {
    const tj = JSON.stringify(res.titles || res.title || '');
    const inCode = isCommerce(tj) || !/LEGITEXT|Code /.test(tj); // unknown origin: accepted, the article is checked below
    const exs = [...(res.extracts || []), ...(res.sections || []).flatMap((sec) => sec.extracts || [])];
    for (const ex of exs) if (ex.num === num && ex.id && inCode) cands.push({ id: ex.id, vig: /VIGUEUR/i.test(ex.legalStatus || ex.etat || '') && !/DIFF/i.test(ex.legalStatus || '') });
  }
  if (!cands.length) return null;
  cands.sort((x, y) => y.vig - x.vig);
  await sleep(PAUSE);
  let a = await call('/consult/getArticle', { id: cands[0].id });
  a = a?.article || a;
  if (!a || (/LEGITEXT\d{12}/.test(JSON.stringify(a)) && !isCommerce(a))) return null; // belongs to another code
  // an old version: fetch the version in force from its history
  if (a.etat && a.etat !== 'VIGUEUR') {
    const v = (a.articleVersions || []).find((x) => x.etat === 'VIGUEUR');
    if (v?.id && v.id !== a.id) { await sleep(PAUSE); const b = await call('/consult/getArticle', { id: v.id }); if (b && isCommerce(b.article || b)) a = b.article || b; }
  }
  return a;
}
// does this search hit / article belong to the Code de commerce?
const isCommerce = (o) => { const j = JSON.stringify(o || ''); return j.includes(CODE_COMMERCE) || /Code de commerce/i.test(j); };

const day = (ms) => (ms && ms < 32000000000000 ? new Date(ms).toISOString().slice(0, 10) : null);
const daysAgo = (d) => (d ? (Date.now() - Date.parse(d)) / 86400000 : Infinity);

async function main() {
  let prev = {};
  try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }
  const SCHEMA = 2; // 2: code check + version in force (earlier files may hold articles of other codes)
  if (prev.schema !== SCHEMA) { if (prev.articles) console.log('Nouvelle méthode de récupération : on repart de zéro.'); prev = { maj: prev.maj }; }
  const articles = { ...(prev.articles || {}) }, absents = { ...(prev.absents || {}) };
  const changes = [];
  const wasAbsent = new Set(Object.keys(prev.absents || {})); // 'nouveau' only for a number known to be empty before
  const nums = []; for (let k = FROM; k <= TO; k++) nums.push(`A444-${k}`);
  const save = async (etat) => {
    const data = { schema: SCHEMA, source: 'API Légifrance (DILA) via PISTE', code: 'Code de commerce', texte: CODE_COMMERCE,
      maj: etat.ok ? today : prev.maj || null, nb: Object.keys(articles).length, plage: `A444-${FROM} à A444-${TO}`,
      etat: { ...etat, date: nowIso, verifies: nums.filter((n) => articles[n] || absents[n]).length, total: nums.length },
      changes: [...changes, ...(prev.changes || [])].slice(0, 100), absents, articles };
    await mkdir(dirname(OUT), { recursive: true });
    await writeFile(OUT, JSON.stringify(data, null, 1) + '\n');
  };
  if (!ID || !SECRET) {
    console.error('PISTE_CLIENT_ID / PISTE_CLIENT_SECRET manquants (secrets du dépôt GitHub).');
    await save({ ok: false, message: 'Identifiants PISTE manquants dans les secrets GitHub.' });
    process.exitCode = 1; return;
  }
  // first fetch finished and today's check already done: nothing to do until tomorrow (saves the PISTE quota)
  if (prev.etat?.ok && !prev.etat.partiel && prev.maj === today && process.env.LF_FORCE !== '1') { console.log('Déjà vérifié aujourd’hui.'); return; }
  // batch: never-seen numbers, then the oldest-checked articles, then old absences
  const unseen = nums.filter((n) => !articles[n] && !absents[n]);
  const known = nums.filter((n) => articles[n]).sort((a, b) => (articles[a].verifie || '').localeCompare(articles[b].verifie || ''));
  const oldAbs = nums.filter((n) => absents[n] && daysAgo(absents[n]) > RECHECK_ABSENT_DAYS);
  const batch = [...unseen, ...known, ...oldAbs].slice(0, MAX);
  console.log(`Lot : ${batch.length} numéro(s) (${unseen.length} jamais vus, ${known.length} connus, ${oldAbs.length} absences à revérifier).`);

  let done = 0;
  try {
    for (const num of batch) {
      const a = await article(num);
      await sleep(PAUSE);
      done++;
      if (!a || !(a.texte || a.texteHtml)) { absents[num] = today; delete articles[num]; continue; }
      delete absents[num];
      const text = a.texte ? strip(a.texte) : strip(a.texteHtml);
      const hash = createHash('sha1').update(text).digest('hex').slice(0, 12);
      const old = articles[num];
      const cur = { num, id: a.id || null, cid: a.cid || null, etat: a.etat || null, debut: day(a.dateDebut), fin: day(a.dateFin), hash, verifie: today, text };
      if (!old) { if (wasAbsent.has(num)) changes.push({ num, date: today, type: 'nouveau' }); }
      else if (old.hash !== hash || old.etat !== cur.etat) changes.push({ num, date: today, type: cur.etat && /ABROG/i.test(cur.etat) ? 'abrogé' : 'modifié', debut: cur.debut });
      articles[num] = cur;
      process.stdout.write(`${num} ✓  `);
    }
  } catch (e) {
    if (e instanceof Quota) {
      console.log(`\n${e.message} ${done} numéro(s) traité(s) ; la suite au prochain lancement.`);
      await save({ ok: true, partiel: true, message: `Quota PISTE atteint après ${done} vérification(s) : reprise au prochain lancement.` });
      return;
    }
    console.error('\n' + e.message);
    await save({ ok: false, message: e.message });
    process.exitCode = 1; return;
  }
  const remaining = nums.filter((n) => !articles[n] && !absents[n]).length;
  console.log(`\n${Object.keys(articles).length} article(s) connu(s), ${changes.length} changement(s), ${remaining} numéro(s) encore jamais vérifié(s).`);
  await save({ ok: true, partiel: remaining > 0, message: remaining ? `Première récupération en cours : ${remaining} numéro(s) restant(s).` : 'À jour.' });
}
main().catch((e) => { console.error(e.message); process.exit(1); });
