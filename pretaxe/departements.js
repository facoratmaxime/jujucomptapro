/* Department share of the transfer duties ("taxe départementale de publicité foncière / droit départemental").
 * Snapshot of the DGFiP table as of 1 June 2026: 5 % in most departments (allowed for deeds signed
 * from 1 April 2025 to 31 March 2028), 4.50 % in eleven, 3.80 % in the Indre.
 * First-time buyers keep 4.50 % in the departments at 5 %. To check on the official table when it changes. */
'use strict';

const PT_DEPTS_DATE = '1er juin 2026';
const PT_DEPTS_SOURCE = 'https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/fiscalite-locale/fiscalite-indirecte-locale/droits-de-mutation';
const PT_DEPTS_AT_450 = ['05', '06', '07', '16', '26', '48', '60', '65', '71', '971', '976'];
const PT_DEPTS_AT_380 = ['36'];
const PT_DEPTS = [
  ['01', 'Ain'], ['02', 'Aisne'], ['03', 'Allier'], ['04', 'Alpes-de-Haute-Provence'], ['05', 'Hautes-Alpes'], ['06', 'Alpes-Maritimes'],
  ['07', 'Ardèche'], ['08', 'Ardennes'], ['09', 'Ariège'], ['10', 'Aube'], ['11', 'Aude'], ['12', 'Aveyron'], ['13', 'Bouches-du-Rhône'],
  ['14', 'Calvados'], ['15', 'Cantal'], ['16', 'Charente'], ['17', 'Charente-Maritime'], ['18', 'Cher'], ['19', 'Corrèze'],
  ['2A', 'Corse-du-Sud'], ['2B', 'Haute-Corse'], ['21', 'Côte-d’Or'], ['22', 'Côtes-d’Armor'], ['23', 'Creuse'], ['24', 'Dordogne'],
  ['25', 'Doubs'], ['26', 'Drôme'], ['27', 'Eure'], ['28', 'Eure-et-Loir'], ['29', 'Finistère'], ['30', 'Gard'], ['31', 'Haute-Garonne'],
  ['32', 'Gers'], ['33', 'Gironde'], ['34', 'Hérault'], ['35', 'Ille-et-Vilaine'], ['36', 'Indre'], ['37', 'Indre-et-Loire'], ['38', 'Isère'],
  ['39', 'Jura'], ['40', 'Landes'], ['41', 'Loir-et-Cher'], ['42', 'Loire'], ['43', 'Haute-Loire'], ['44', 'Loire-Atlantique'], ['45', 'Loiret'],
  ['46', 'Lot'], ['47', 'Lot-et-Garonne'], ['48', 'Lozère'], ['49', 'Maine-et-Loire'], ['50', 'Manche'], ['51', 'Marne'], ['52', 'Haute-Marne'],
  ['53', 'Mayenne'], ['54', 'Meurthe-et-Moselle'], ['55', 'Meuse'], ['56', 'Morbihan'], ['57', 'Moselle'], ['58', 'Nièvre'], ['59', 'Nord'],
  ['60', 'Oise'], ['61', 'Orne'], ['62', 'Pas-de-Calais'], ['63', 'Puy-de-Dôme'], ['64', 'Pyrénées-Atlantiques'], ['65', 'Hautes-Pyrénées'],
  ['66', 'Pyrénées-Orientales'], ['67', 'Bas-Rhin'], ['68', 'Haut-Rhin'], ['69', 'Rhône et Métropole de Lyon'], ['70', 'Haute-Saône'],
  ['71', 'Saône-et-Loire'], ['72', 'Sarthe'], ['73', 'Savoie'], ['74', 'Haute-Savoie'], ['75', 'Paris'], ['76', 'Seine-Maritime'],
  ['77', 'Seine-et-Marne'], ['78', 'Yvelines'], ['79', 'Deux-Sèvres'], ['80', 'Somme'], ['81', 'Tarn'], ['82', 'Tarn-et-Garonne'], ['83', 'Var'],
  ['84', 'Vaucluse'], ['85', 'Vendée'], ['86', 'Vienne'], ['87', 'Haute-Vienne'], ['88', 'Vosges'], ['89', 'Yonne'], ['90', 'Territoire de Belfort'],
  ['91', 'Essonne'], ['92', 'Hauts-de-Seine'], ['93', 'Seine-Saint-Denis'], ['94', 'Val-de-Marne'], ['95', 'Val-d’Oise'],
  ['971', 'Guadeloupe'], ['972', 'Martinique'], ['973', 'Guyane'], ['974', 'La Réunion'], ['976', 'Mayotte'],
].map(([code, nom]) => ({ code, nom, taux: PT_DEPTS_AT_380.includes(code) ? 3.8 : PT_DEPTS_AT_450.includes(code) ? 4.5 : 5 }));
const ptDept = (code) => PT_DEPTS.find((d) => d.code === code) || null;

/* The table checked every day on GitHub (scripts/dmto-sync.mjs → data/dmto.json). When it is readable and complete,
 * its rates replace the snapshot above; the pre-tax shows its date, when it was last checked, and what changed. */
const PT_DMTO = { date: '2026-06-01', fichier: 'dmto_2026-06.pdf', url: 'https://www.impots.gouv.fr/sites/default/files/media/1_metier/3_partenaire/notaires/dmto/dmto_2026-06.pdf',
  page: 'https://www.impots.gouv.fr/droits-denregistrement', verifie: null, changes: [], lu: false };
function ptDmtoApply(d) {
  if (!d?.depts || PT_DEPTS.some((x) => !d.depts[x.code])) return false; // incomplete: keep the snapshot
  const snap = (c) => (PT_DEPTS_AT_380.includes(c) ? 3.8 : PT_DEPTS_AT_450.includes(c) ? 4.5 : 5);
  PT_DMTO.changes = [];
  for (const x of PT_DEPTS) {
    const e = d.depts[x.code];
    if (e.taux !== snap(x.code)) PT_DMTO.changes.push({ code: x.code, nom: x.nom, avant: snap(x.code), apres: e.taux });
    x.taux = e.taux; x.droitCommun = e.droitCommun;
    if (e.rhoneHorsMetropole) x.rhoneHorsMetropole = e.rhoneHorsMetropole;
  }
  Object.assign(PT_DMTO, { date: d.date, fichier: d.fichier, url: d.url || PT_DMTO.url, page: d.source || PT_DMTO.page, verifie: d.verifie, lu: true });
  return true;
}
async function ptDmtoLoad() {
  if (ptDmtoLoad.p) return ptDmtoLoad.p;
  return (ptDmtoLoad.p = (async () => {
    let d = null;
    try { const r = await fetch('data/dmto.json', { cache: 'no-cache' }); if (r.ok) { d = await r.json(); await kvSet('dmto', d); } } catch { /* offline */ }
    if (!d) try { d = await kvGet('dmto'); } catch { /* no store yet */ }
    return ptDmtoApply(d);
  })());
}
// days since the last daily check (null when unknown): a stale check means the GitHub job stopped
const ptDmtoAge = () => (PT_DMTO.verifie ? Math.floor((Date.now() - Date.parse(PT_DMTO.verifie)) / 864e5) : null);

if (typeof module !== 'undefined') module.exports = { PT_DEPTS, ptDept, PT_DEPTS_DATE, PT_DMTO, ptDmtoApply };
