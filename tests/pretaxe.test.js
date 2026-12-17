// Reference cases for the pre-tax engine: node tests/pretaxe.test.js (must pass before each release)
const PT = require('../pretaxe/engine.js');
const { ptDept } = require('../pretaxe/departements.js');
let fails = 0;
const eq = (name, got, want) => { const ok = Math.abs(got - want) < 0.005; if (!ok) fails++; console.log((ok ? 'OK   ' : 'FAIL ') + name + ` : ${got} (attendu ${want})`); };
const line = (r, k) => (r.lines.find((l) => l.k === k) || {}).montant || 0;

// 1. Notafrais example: flat in co-ownership, 300 000 €, department at 4.50 %, total 23 053 €
let r = PT.venteAncien({ prix: 300000, dept: '60' }, { dept: ptDept });
eq('Notafrais — émoluments de vente', line(r, 'emol'), 2794.25);
eq('Notafrais — TVA', line(r, 'tva'), 838.85);
eq('Notafrais — CSI', line(r, 'csi'), 300);
eq('Notafrais — droits (4,50 %)', line(r, 'droits'), 17419.95);
eq('Notafrais — total', r.total, 23053.05);
eq('Notafrais — part notaire', r.repartition.notaire, 4194.25);
eq('Notafrais — part État', r.repartition.etat, 18558.8);

// 2. same sale in a department at 5 %: duties 6.31850 %
r = PT.venteAncien({ prix: 300000, dept: '75' }, { dept: ptDept });
eq('Paris 5 % — droits', line(r, 'droits'), 18955.5);
// 3. first-time buyer in Paris: back to 4.50 %
r = PT.venteAncien({ prix: 300000, dept: '75', primo: true }, { dept: ptDept });
eq('Primo-accédant — droits', line(r, 'droits'), 17419.95);
// 4. furniture excluded from duties and CSI
r = PT.venteAncien({ prix: 300000, meubles: 10000, dept: '60' }, { dept: ptDept });
eq('Meubles — CSI', line(r, 'csi'), 290);
eq('Meubles — droits', line(r, 'droits'), r2(290000 * 0.0580665));
// 5. cap at 10 % of the value for a small sale (5 000 €): fees 193.50 + 1 400 > 500
r = PT.venteAncien({ prix: 5000, dept: '60' }, { dept: ptDept });
eq('Écrêtement — part notaire', r.repartition.notaire, 500);
// 6. 20 % discount on the part above 100 000 €
r = PT.venteAncien({ prix: 300000, dept: '60', remise: 20 }, { dept: ptDept });
eq('Remise 20 %', line(r, 'remise'), -r2(200000 * 0.00799 * 0.2));
// 7. CSI minimum 15 €
r = PT.venteAncien({ prix: 1000, dept: '60' }, { dept: ptDept });
eq('CSI minimum', line(r, 'csi'), 15);
// 8. formalities from an act sheet: 194 (339,58) + 195 (15,31) + gel des avoirs (56,60) + 214 × 50 (0,19)
r = PT.venteAncien({ prix: 300000, dept: '60', formSource: 'Vente', formalitesListe: [{ code: '194', libelle: 'Forfait', qte: 1, pu: 339.58 }, { code: '195', libelle: 'CSN', qte: 1, pu: 15.31 }, { code: '', libelle: 'Gel des avoirs', qte: 1, pu: 56.6 }, { code: '214', libelle: 'Archivage', qte: 50, pu: 0.19 }] }, { dept: ptDept });
eq('Formalités de la fiche', line(r, 'formalites'), 420.99);
eq('TVA avec formalités de la fiche', line(r, 'tva'), r2((2794.25 + 420.99) * 0.2));
function r2(x) { return Math.round(x * 100) / 100; }
console.log(fails ? `${fails} échec(s)` : 'Tous les cas de référence passent.');
process.exit(fails ? 1 : 0);
