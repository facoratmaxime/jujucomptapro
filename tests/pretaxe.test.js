// Reference cases for the pre-tax engine: node tests/pretaxe.test.js (must pass before each release)
const PT = require('../pretaxe/engine.js');
const { ptDept, PT_DMTO, ptDmtoApply } = require('../pretaxe/departements.js');
let fails = 0;
const eq = (name, got, want) => { const ok = Math.abs(got - want) < 0.005; if (!ok) fails++; console.log((ok ? 'OK   ' : 'FAIL ') + name + ` : ${got} (attendu ${want})`); };
const F = { formSource: '__forfait', formalites: 1400, debours: 300, provision: 0 }; // lump sums of the Notafrais example
const line = (r, k) => (r.lines.find((l) => l.k === k) || {}).montant || 0;

// 1. Notafrais example: flat in co-ownership, 300 000 €, department at 4.50 %, total 23 053 €
let r = PT.venteAncien({ ...F, prix: 300000, dept: '60' }, { dept: ptDept });
eq('Notafrais — émoluments de vente', line(r, 'emol'), 2794.25);
eq('Notafrais — TVA', line(r, 'tva'), 838.85);
eq('Notafrais — CSI', line(r, 'csi'), 300);
eq('Notafrais — droits (4,50 %)', line(r, 'droits'), 17420); // the online simulator shows 17 419,95 ; the office rounds each part to the euro
eq('Notafrais — total', r.total, 23053.1);
eq('Notafrais — part notaire', r.repartition.notaire, 4194.25);
eq('Notafrais — part État', r.repartition.etat, 18558.85);

// 2. same sale in a department at 5 %: duties 6.31850 %
r = PT.venteAncien({ ...F, prix: 300000, dept: '75' }, { dept: ptDept });
eq('Paris 5 % — droits', line(r, 'droits'), 18956);
// 3. first-time buyer in Paris: back to 4.50 %
r = PT.venteAncien({ ...F, prix: 300000, dept: '75', primo: true }, { dept: ptDept });
eq('Primo-accédant — droits', line(r, 'droits'), 17420);
// 3 bis. total waiver (Justine's Notafrais screen, 19/12/2026): Paris, 100 000 €, formalities 1 153,35 €
r = PT.venteAncien({ formSource: '__forfait', formalites: 1153.35, provision: 0, prix: 100000, dept: '75', remiseTotale: true }, { dept: ptDept });
eq('Remise totale — renonciation', line(r, 'remiseTotale'), -2349.60);
eq('Remise totale — cotisations (12 % du brut)', line(r, 'cotisation'), 281.95);
eq('Remise totale — TVA sur cotisations', line(r, 'tva'), 56.39); // Notafrais counts per contribution (281,94 + 56,40): same total
eq('Remise totale — trésor', line(r, 'droits') + line(r, 'csi'), 6419);
eq('Remise totale — total TTC', r.total, 6788.48);
// with a cap: the contributions stay on the gross subtotal (cap not counted)
r = PT.venteAncien({ formSource: '__forfait', formalites: 1400, provision: 0, prix: 5000, dept: '60', remiseTotale: true }, { dept: ptDept });
eq('Remise totale + petit prix — pas d’écrêtement', line(r, 'ecretement'), 0);
eq('Remise totale + petit prix — cotisations sur le brut', line(r, 'cotisation'), Math.round((line(r, 'emol') + 1400) * 12) / 100);
// 4. furniture excluded from duties and CSI
r = PT.venteAncien({ ...F, prix: 300000, meubles: 10000, dept: '60' }, { dept: ptDept });
eq('Meubles — CSI', line(r, 'csi'), 290);
eq('Meubles — droits', line(r, 'droits'), 16839);
// 5. cap at 10 % of the value for a small sale (5 000 €): fees 193.50 + 1 400 > 500
r = PT.venteAncien({ ...F, prix: 5000, dept: '60' }, { dept: ptDept });
eq('Écrêtement — part notaire', r.repartition.notaire, 500);
// 6. 20 % discount on the part above 100 000 €
r = PT.venteAncien({ ...F, prix: 300000, dept: '60', remise: 20 }, { dept: ptDept });
eq('Remise 20 %', line(r, 'remise'), -r2(200000 * 0.00799 * 0.2));
// 7. CSI minimum 15 €
r = PT.venteAncien({ ...F, prix: 1000, dept: '60' }, { dept: ptDept });
eq('CSI minimum', line(r, 'csi'), 15);
// 8. formalities from an act sheet: 194 (339,58) + 195 (15,31) + gel des avoirs (56,60) + 214 × 50 (0,19)
r = PT.venteAncien({ ...F, prix: 300000, dept: '60', formSource: 'Vente', formalitesListe: [{ code: '194', libelle: 'Forfait', qte: 1, pu: 339.58 }, { code: '195', libelle: 'CSN', qte: 1, pu: 15.31 }, { code: '', libelle: 'Gel des avoirs', qte: 1, pu: 56.6 }, { code: '214', libelle: 'Archivage', qte: 50, pu: 0.19 }] }, { dept: ptDept });
eq('Formalités de la fiche', line(r, 'formalites'), 420.99);
eq('TVA avec formalités de la fiche', line(r, 'tva'), r2((2794.25 + 420.99) * 0.2));
function r2(x) { return Math.round(x * 100) / 100; }

// Justine's model (pré-taxe n° 59011, vente de lots de copropriété): price set so that the sale fee is 19,73 €
r = PT.venteAncien({ prix: 509.8, dept: '75', provision: 0 }, { dept: ptDept });
eq('Modèle étude — émoluments d’acte', line(r, 'emol'), 19.73);
eq('Modèle étude — émoluments de formalités', line(r, 'formalites'), 1249.52);
eq('Modèle étude — écrêtement', line(r, 'ecretement'), -1179.25);
eq('Modèle étude — TVA', line(r, 'tva'), 18);
eq('Modèle étude — CSI', line(r, 'csi'), 15);
eq('Modèle étude — débours', line(r, 'debours'), 31.14);
eq('Modèle étude — total hors droits', r2(r.total - line(r, 'droits')), 154.14);
// number of pages: quantity of the archiving copy (code 214)
r = PT.venteAncien({ prix: 300000, dept: '75', pages: 40 }, { dept: ptDept });
eq('Pages — formalités (40 pages)', line(r, 'formalites'), r2(1249.52 - 260 * 0.19));

// Office pre-taxes of 17/12/2026 (Notafrais, Paris), with their own list of formalities; duties rounded to the euro
const L = (total) => ({ provision: 0, formSource: 'pré-taxe de l’étude', formalitesListe: [{ code: '', libelle: 'Formalités de la pré-taxe', qte: 1, pu: total }] });
r = PT.venteAncien({ ...L(1249.52), prix: 300000, dept: '75' }, { dept: ptDept });
eq('Étude 300 000 € — émoluments', line(r, 'emol'), 2794.25);
eq('Étude 300 000 € — TVA', line(r, 'tva'), 808.75);
eq('Étude 300 000 € — droits', line(r, 'droits'), 18956);
eq('Étude 300 000 € — CSI', line(r, 'csi'), 300);
eq('Étude 300 000 € — total', r.total, 24139.66);
r = PT.venteAncien({ ...L(1249.52), prix: 300000, meubles: 50000, dept: '75' }, { dept: ptDept });
eq('Étude meubles 50 000 € — émoluments (prix total)', line(r, 'emol'), 2794.25);
eq('Étude meubles 50 000 € — droits', line(r, 'droits'), 15796);
eq('Étude meubles 50 000 € — CSI', line(r, 'csi'), 250);
eq('Étude meubles 50 000 € — total', r.total, 20929.66);
r = PT.venteAncien({ ...L(838.26), prix: 3000, dept: '75' }, { dept: ptDept });
eq('Étude écrêtement 3 000 € — émoluments', line(r, 'emol'), 116.1);
eq('Étude écrêtement 3 000 € — écrêtement', line(r, 'ecretement'), -654.36);
eq('Étude écrêtement 3 000 € — TVA', line(r, 'tva'), 60);
eq('Étude écrêtement 3 000 € — droits', line(r, 'droits'), 190);
eq('Étude écrêtement 3 000 € — total', r.total, 596.14);

// Office model for a house (bien individuel), same fictitious price as the co-ownership model
r = PT.venteAncien({ prix: 509.8, dept: '75', bien: 'maison', provision: 0 }, { dept: ptDept });
eq('Maison — émoluments de formalités', line(r, 'formalites'), 1136.33);
eq('Maison — écrêtement', line(r, 'ecretement'), -1066.06);
eq('Maison — total hors droits', r2(r.total - line(r, 'droits')), 154.14);
// Office pre-tax: sale 300 000 € + loan 200 000 € with a mortgage (20 % accessories)
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', montantHC: 200000 }, { dept: ptDept });
eq('Vente + prêt — émoluments du prêt', line(r, 'emolPret'), 664.76);
eq('Vente + prêt — formalités du prêt', line(r, 'formPret'), 79.13);
eq('Vente + prêt — TVA', line(r, 'tva'), 957.53);
eq('Vente + prêt — TPF du prêt', line(r, 'tpfPret'), 1716);
eq('Vente + prêt — CSI du prêt (inscription 0,05 %, Q23)', line(r, 'csiPret'), 120);
eq('Vente + prêt — débours', r2(line(r, 'debours') + line(r, 'provision')), 431.14);
eq('Vente + prêt — total (CSI du prêt à 0,05 %)', r.total, 27268.33);

// Q21: loan without a conventional mortgage = CSI only on loan + accessories; default provision 400 €; total rounded up
// 3.73: conventional mortgage for part of the loan, the rest in lender's privilege (PPD): TPF on the mortgage part only, CSI on the whole loan
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', montantHC: 50000 }, { dept: ptDept });
eq('Prêt mixte — TPF sur l’hypothèque seule', line(r, 'tpfPret'), Math.round(50000 * 1.2 * 0.00715));
eq('Prêt mixte — CSI sur tout le prêt', line(r, 'csiPret'), Math.round(200000 * 1.2 * 0.0005));
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', caution: true }, { dept: ptDept });
eq('Vente + prêt avec caution — ¼ des émoluments du prêt', line(r, 'caution'), Math.round(line(r, 'emolPret') * 25) / 100);
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', caution: true, montantCaution: 100000 }, { dept: ptDept });
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', caution: true, montantCaution: 500000 }, { dept: ptDept });
eq('Caution supérieure au prêt — ramenée au prêt', line(r, 'caution'), Math.round(line(r, 'emolPret') * 25) / 100);
r = PT.pretSeul({ montant: 110000, typePret: 'pro', accessoires: 15, caution: 'dans', montantCaution: 900000 });
eq('Prêt seul, caution supérieure au prêt — ramenée au prêt', line(r, 'caution'), 175.39);
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', caution: true, montantCaution: 100000 }, { dept: ptDept });
eq('Vente + prêt, caution partielle — ¼ sur 100 000 €', line(r, 'caution'), Math.round(PT.tranches(100000, PT.BAREME_PRET).total * 25) / 100);
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier' }, { dept: ptDept });
eq('Prêt sans montant d’hypothèque = tout en PPD : pas de TPF', line(r, 'tpfPret'), 0);
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000, typePret: 'particulier', garantie: 'sans' }, { dept: ptDept });
eq('Prêt sans hypothèque — pas de TPF', line(r, 'tpfPret'), 0);
eq('Prêt sans hypothèque — CSI sur 240 000 €', line(r, 'csiPret'), 120);
eq('Prêt sans hypothèque — total', r.total, r2(27268.33 - 1716));
eq('Arrondi à la centaine supérieure', r.arrondi, 25600);
r = PT.venteAncien({ prix: 300000, dept: '75' }, { dept: ptDept });
eq('Provision de 400 € par défaut (vente seule)', line(r, 'provision'), 400);
eq('Vente seule avec provision — total', r.total, r2(24139.66 + 400));
eq('Vente seule — arrondi', r.arrondi, 24600);

// Office pre-tax n° 4991: sale of a plot of land, 20 000 €, Paris (terrain model, no MICEN)
r = PT.venteAncien({ prix: 20000, dept: '75', bien: 'terrain', provision: 0 }, { dept: ptDept });
eq('Terrain — émoluments', line(r, 'emol'), 451.05);
eq('Terrain — formalités', line(r, 'formalites'), 808.08);
eq('Terrain — droits', line(r, 'droits'), 1264);
eq('Terrain — débours', line(r, 'debours'), 24);
eq('Terrain — total', r.total, 2818.96);
// Office pre-tax n° 4990: professional mortgage loan 300 000 €, lender's legal mortgage only (A. 444-139)
r = PT.pretSeul({ montant: 300000, typePret: 'pro', garantie: 'hlpd', provision: 0 });
eq('Prêt pro — émoluments', line(r, 'emolPret'), 1535.66);
eq('Prêt pro — formalités', line(r, 'formalites'), 231.93);
// Q24: no conventional mortgage → no TPF (the pre-tax showed the 25 € minimum; Justine: it is 0)
eq('Prêt pro — pas de TPF sans hypothèque conventionnelle', line(r, 'tpf'), 0);
eq('Prêt pro — CSI inscription 0,05 %', line(r, 'csi'), 180);
eq('Prêt pro — total (n° 4990 moins les 25 € de TPF, Q24)', r.total, 2457.25);
// Notafrais simulator: private loan 300 000 € = 200 000 € legal mortgage + 100 000 € conventional mortgage, 20 %
r = PT.pretSeul({ typePret: 'particulier', montant: 300000, garantie: 'mixte', montantHC: 100000 });
eq('Prêt mixte — émoluments (Notafrais 931 €)', Math.round(line(r, 'emolPret')), 931);
eq('Prêt mixte — TPF', line(r, 'tpf'), 858);
eq('Prêt mixte — CSI', line(r, 'csi'), 180);
eq('Prêt mixte — enregistrement', line(r, 'enreg'), 125);
// Fixed-fee acts: the office's amount + civil status requests
r = PT.acteFixe({ acte: 'pacs', ecFrance: 2, ecEtranger: 1 });
eq('PACS — provision à demander', r.total, r2(343.65 + 7.68 + 0.66));

// Office pre-tax n° 59408: professional loan 110 000 € with a guarantor in the deed (A. 444-127), 15 % accessories
r = PT.pretSeul({ montant: 110000, typePret: 'pro', garantie: 'hlpd', accessoires: 15, caution: 'dans' });
eq('Prêt pro + caution — émoluments', line(r, 'emolPret'), 701.56);
eq('Prêt pro + caution — cautionnement (1/4)', line(r, 'caution'), 175.39);
eq('Prêt pro + caution — CSI 0,05 % sur 126 500 € arrondie', line(r, 'csi'), 63);
// Q24: guarantee on the amount guaranteed, whatever the number of guarantors
r = PT.pretSeul({ montant: 110000, typePret: 'pro', garantie: 'hlpd', accessoires: 15, caution: 'dans', montantCaution: 110000 });
eq('Caution sur le montant cautionné = tout le prêt', line(r, 'caution'), 175.39);
r = PT.pretSeul({ montant: 110000, typePret: 'pro', garantie: 'hlpd', accessoires: 15, caution: 'separe', montantCaution: 50000 });
eq('Caution acte séparé sur 50 000 € (½ des émoluments pro sur 50 000 €)', line(r, 'caution'), PT.r2(PT.r2(PT.tranches(50000, PT.BAREME_PRET_PRO).total) / 2));
r = PT.pretSeul({ montant: 110000, typePret: 'pro', garantie: 'hlpd', accessoires: 15 });
eq('Q24 : sans hypothèque conventionnelle, pas de TPF', line(r, 'tpf') || 0, 0);

// Q24: a private loan has no Infogreffe consultation; a professional one has it
r = PT.pretSeul({ montant: 300000, typePret: 'particulier', garantie: 'hlpd', provision: 0 });
eq('Prêt particulier — formalités sans Infogreffe', line(r, 'formalites'), PT.r2(231.93 - 11.32));
// office template "Prêt particulier" (n° 59010, 1-page copies): same formalities
r = PT.pretSeul({ montant: 1, typePret: 'particulier', garantie: 'hlpd', pagesCopie: 1, pages: 1, provision: 0 });
eq('Modèle prêt particulier n° 59010 — formalités', line(r, 'formalites'), 155.93);
r = PT.pretSeul({ montant: 1, typePret: 'pro', garantie: 'hlpd', pagesCopie: 1, pages: 1, provision: 0 });
eq('Modèle prêt professionnel n° 59011 — formalités', line(r, 'formalites'), 167.25);

// departmental rates read every day from the DGFiP table (data/dmto.json): same rates as the snapshot today
const dmto = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../data/dmto.json'), 'utf8'));
eq('Tableau DGFiP lu et complet', ptDmtoApply(dmto) ? 1 : 0, 1);
eq('Tableau DGFiP : aucun écart avec les taux intégrés', PT_DMTO.changes.length, 0);
eq('Paris : 5 % (droit commun 4,50 %)', ptDept('75').taux * 100 + ptDept('75').droitCommun, 504.5);
// a department that changes its rate: the new rate is used and reported
const autre = JSON.parse(JSON.stringify(dmto)); autre.depts['75'] = { taux: 4.5, droitCommun: 4.5 };
ptDmtoApply(autre);
eq('Changement de taux signalé', PT_DMTO.changes.map((c) => c.code).join(), '75');
r = PT.venteAncien({ prix: 300000, dept: '75', provision: 0 }, { dept: ptDept });
eq('Changement de taux appliqué au calcul', r.tauxDept, 4.5);
ptDmtoApply(dmto); // back to the real table for the rest
// an incomplete table is ignored
const trou = JSON.parse(JSON.stringify(dmto)); delete trou.depts['13'];
eq('Tableau incomplet ignoré', ptDmtoApply(trou) ? 1 : 0, 0);

// duties regimes (ticket #7): reduced rate, commitments, old saved pré-taxes
const droits = (o) => line(PT.venteAncien({ prix: 300000, dept: '75', provision: 0, ...o }, { dept: ptDept }), 'droits');
eq('Régime : droit commun par défaut (Paris, 300 000 €)', droits({}), 18956);
eq('Régime : taux réduit 0,715 %', droits({ regime: 'reduit' }), 2145);
eq('Régime : engagement de revendre, droit fixe', droits({ regime: 'revendre' }), 125);
eq('Régime : engagement de construire, droit fixe', droits({ regime: 'construire' }), 125);
eq('Régime : SAFER exonérée', droits({ regime: 'safer' }), 0);
eq('Ancienne pré-taxe « preneur en place » → taux réduit', droits({ acquereur: 'preneur' }), 2145);
eq('Ancienne pré-taxe « engagement de revendre » → droit fixe', droits({ revente5: true }), 125);

// ticket #32: additional 0.6 % tax for professional premises in Île-de-France only
eq('Local pro à Paris : + 0,60 %', droits({ usage: 'pro' }), 18956 + 1800);
eq('Local pro dans le Rhône : pas de taxe additionnelle', line(PT.venteAncien({ prix: 300000, dept: '69', provision: 0, usage: 'pro' }, { dept: ptDept }), 'droits'),
  line(PT.venteAncien({ prix: 300000, dept: '69', provision: 0 }, { dept: ptDept }), 'droits'));
eq('Local pro, engagement de revendre : pas de taxe additionnelle', droits({ usage: 'pro', regime: 'revendre' }), 125);

// 3.77: the type of loan must be chosen
r = PT.venteAncien({ prix: 300000, dept: '75', pret: 200000 }, { dept: ptDept });
eq('Prêt sans type choisi : pas de calcul', r.ok ? 1 : 0, 0);
r = PT.pretSeul({ montant: 100000 });
eq('Prêt seul sans type choisi : pas de calcul', r.ok ? 1 : 0, 0);

// 3.86: pre-tax from an act sheet (abandon of property, A. 444-118: 1° fixed 26,41 €, 2° brackets on the value)
{ const sits = [{ label: '1°', mode: 'fixe', valeur: '26.41' }, { label: '2°', mode: 'tranches', valeur: '0-6500:1.935;6500-17000:1.064;17000-30000:0.726;30000-:0.532' }];
  let rf = PT.acteFiche({ ficheNom: 'Abandon', situations: sits, sit: '0', provision: 0 });
  eq('Fiche — abandon par acte séparé : émolument fixe', line(rf, 'emolActe'), 26.41);
  rf = PT.acteFiche({ ficheNom: 'Abandon', situations: sits, sit: '1', assiette: 100000, droits: 125, provision: 0 });
  eq('Fiche — abandon accepté, 100 000 € : barème', line(rf, 'emolActe'), 704.28);
  eq('Fiche — total (émol. + TVA + droits + débours)', rf.total, 704.28 + 140.86 + 125 + 31.14);
  rf = PT.acteFiche({ ficheNom: 'Abandon', situations: sits, sit: '1', provision: 0 });
  eq('Fiche — sans assiette : pas de calcul', rf.ok ? 1 : 0, 0); }

// 3.93: fees (honoraires) on top of a fixed amount or a tariff, excl. VAT + 20 % VAT
{ let rh = PT.acteFixe({ acte: 'promesse', honoraires: 500 });
  eq('Promesse + 500 € HT d’honoraires : total', rh.total, 132.14 + 500 + 100);
  rh = PT.acteFiche({ ficheNom: 'Règlement de copropriété', situations: [{ label: 'x', mode: 'fixe', valeur: '100' }], honoraires: 1000, provision: 0 });
  eq('Fiche + 1 000 € HT d’honoraires : TVA sur émol. + honoraires', line(rh, 'tva'), 220); }

console.log(fails ? `${fails} échec(s)` : 'Tous les cas de référence passent.');
process.exit(fails ? 1 : 0);

