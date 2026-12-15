/* HR: payslip simulator for notary office employees (draft).
 * All rates are grouped in RATES so they can be updated every 1 January. */
'use strict';

const Paie = (() => {
  const RATES = {
    annee: 2026,
    pmss: 4005,
    crpcen: { vieilSal: 13.03, vieilPat: 16.91, maladiePlein: 13.30, maladieReduit: 7.30 },
    cnav: { plafSal: 6.90, plafPat: 8.55, deplafSal: 0.40, deplafPat: 2.11 },
    agirc: { t1Sal: 3.15, t1Pat: 4.72, t2Sal: 8.64, t2Pat: 12.95, ceg1Sal: 0.86, ceg1Pat: 1.29, ceg2Sal: 1.08, ceg2Pat: 1.62, cetSal: 0.14, cetPat: 0.21 },
    apec: { sal: 0.024, pat: 0.036 },
    prevoyance: { sal: 0.15, pat: 0.75, dependancePat: 0.10 },
    mutuelleCrpcen: 70.09,        // salarié seul, régime conventionnel (1,75 % PMSS)
    csg: { assiette: 98.25, deduc: 6.80, nonDeduc: 2.40, crds: 0.50 },
    allocFam: 5.25, chomage: 4.00, ags: 0.25, fnalMoins50: 0.10, fnal50: 0.50,
    // convention collective du notariat (IDCC 2205), avenant n° 65 : point à 16,06 € pour 35 h depuis le 1er mars 2026
    notariat: { point: 16.06, depuis: '1er mars 2026',
      grille: [['E', 'Employé', 120], ['T1', 'Technicien niveau 1', 132], ['T2', 'Technicien niveau 2', 146], ['T3', 'Technicien niveau 3', 195],
        ['C1', 'Cadre niveau 1', 220], ['C2', 'Cadre niveau 2', 270], ['C3', 'Cadre niveau 3', 340], ['C4', 'Cadre niveau 4', 380]] },
  };
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const eur = (v) => (v == null || v === 0 ? '' : v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const pct = (v) => (v == null ? '' : v.toLocaleString('fr-FR', { maximumFractionDigits: 3 }) + ' %');

  function compute(p) {
    const R = RATES, b = p.brut, P = R.pmss;
    const t1 = Math.min(b, P), t2 = Math.max(0, Math.min(b, 8 * P) - P);
    const L = [];
    const add = (o) => L.push({ sal: 0, pat: 0, ...o, sal: r2(o.sal || 0), pat: r2(o.pat || 0) });

    // retirement
    if (p.avant2023) {
      add({ g: 'Retraite', lib: 'Vieillesse CRPCEN', base: b, tSal: R.crpcen.vieilSal, tPat: R.crpcen.vieilPat, sal: b * R.crpcen.vieilSal / 100, pat: b * R.crpcen.vieilPat / 100,
        info: 'Régime spécial des clercs et employés de notaires. Une seule cotisation couvre la retraite de base et la retraite complémentaire : il n’y a donc pas de lignes Agirc-Arrco. Ne concerne que les salariés recrutés avant le 1er septembre 2023.' });
    } else {
      add({ g: 'Retraite', lib: 'Vieillesse plafonnée (CNAV)', base: t1, tSal: R.cnav.plafSal, tPat: R.cnav.plafPat, sal: t1 * R.cnav.plafSal / 100, pat: t1 * R.cnav.plafPat / 100,
        info: `Retraite de base du régime général, dans la limite du plafond mensuel de la Sécurité sociale (${eur(P)} €). Salariés du notariat recrutés depuis le 1er septembre 2023.` });
      add({ g: 'Retraite', lib: 'Vieillesse déplafonnée (CNAV)', base: b, tSal: R.cnav.deplafSal, tPat: R.cnav.deplafPat, sal: b * R.cnav.deplafSal / 100, pat: b * R.cnav.deplafPat / 100,
        info: 'Complément de la retraite de base, calculé sur la totalité du salaire.' });
      add({ g: 'Retraite', lib: 'Agirc-Arrco tranche 1', base: t1, tSal: R.agirc.t1Sal, tPat: R.agirc.t1Pat, sal: t1 * R.agirc.t1Sal / 100, pat: t1 * R.agirc.t1Pat / 100,
        info: 'Retraite complémentaire obligatoire, sur la part du salaire jusqu’au plafond. Elle donne des points de retraite.' });
      add({ g: 'Retraite', lib: 'CEG tranche 1', base: t1, tSal: R.agirc.ceg1Sal, tPat: R.agirc.ceg1Pat, sal: t1 * R.agirc.ceg1Sal / 100, pat: t1 * R.agirc.ceg1Pat / 100,
        info: 'Contribution d’équilibre général : finance l’équilibre du régime Agirc-Arrco, elle ne donne pas de points.' });
      if (t2 > 0) {
        add({ g: 'Retraite', lib: 'Agirc-Arrco tranche 2', base: t2, tSal: R.agirc.t2Sal, tPat: R.agirc.t2Pat, sal: t2 * R.agirc.t2Sal / 100, pat: t2 * R.agirc.t2Pat / 100,
          info: 'Part du salaire au-dessus du plafond (jusqu’à 8 plafonds), à un taux plus élevé.' });
        add({ g: 'Retraite', lib: 'CEG tranche 2', base: t2, tSal: R.agirc.ceg2Sal, tPat: R.agirc.ceg2Pat, sal: t2 * R.agirc.ceg2Sal / 100, pat: t2 * R.agirc.ceg2Pat / 100, info: 'Contribution d’équilibre général sur la tranche 2.' });
        add({ g: 'Retraite', lib: 'CET', base: t1 + t2, tSal: R.agirc.cetSal, tPat: R.agirc.cetPat, sal: (t1 + t2) * R.agirc.cetSal / 100, pat: (t1 + t2) * R.agirc.cetPat / 100,
          info: 'Contribution d’équilibre technique : due seulement quand le salaire dépasse le plafond, sur tout le salaire jusqu’à 8 plafonds.' });
      }
    }
    if (p.cadre) {
      const ba = Math.min(b, 4 * P);
      add({ g: 'Retraite', lib: 'APEC (cadres)', base: ba, tSal: R.apec.sal, tPat: R.apec.pat, sal: ba * R.apec.sal / 100, pat: ba * R.apec.pat / 100,
        info: 'Association pour l’emploi des cadres : cotisation des cadres, dans la limite de 4 plafonds.' });
    }
    // health & welfare
    const tMal = p.maladieReduit ? R.crpcen.maladieReduit : R.crpcen.maladiePlein;
    add({ g: 'Santé', lib: 'Maladie CRPCEN', base: b, tPat: tMal, pat: b * tMal / 100,
      info: `Assurance maladie gérée par la CRPCEN pour tous les salariés du notariat. Pas de part salarié. Taux employeur ${pct(tMal)} (dont 0,30 % de contribution autonomie CNSA) ; un taux réduit de ${pct(R.crpcen.maladieReduit)} peut s’appliquer selon les cas : à vérifier.` });
    const prevPat = b * R.prevoyance.pat / 100, depPat = b * R.prevoyance.dependancePat / 100;
    add({ g: 'Santé', lib: 'Prévoyance notariat', base: b, tSal: R.prevoyance.sal, tPat: R.prevoyance.pat, sal: b * R.prevoyance.sal / 100, pat: prevPat,
      info: 'Régime de branche : décès, incapacité de travail (arrêt maladie) et invalidité. Taux fixés chaque année par accord de branche.' });
    add({ g: 'Santé', lib: 'Prévoyance dépendance', base: b, tPat: R.prevoyance.dependancePat, pat: depPat, info: 'Couverture dépendance totale du régime de branche, à la charge de l’employeur.' });
    const mutTot = p.mutuelle, mutSal = r2(Math.ceil(mutTot * 50) / 100), mutPat = r2(mutTot - mutSal);
    add({ g: 'Santé', lib: 'Mutuelle (frais de santé)', base: null, sal: mutSal, pat: mutPat,
      info: `Complémentaire santé obligatoire du notariat : ${eur(mutTot)} € par mois au total (salarié seul, salariés CRPCEN), payée à moitié par l’employeur. Plus élevée avec des ayants droit ou une option.` });
    // unemployment & family
    add({ g: 'Emploi et famille', lib: 'Assurance chômage', base: b, tPat: R.chomage, pat: b * R.chomage / 100, info: 'Entièrement à la charge de l’employeur : la part salarié a été supprimée en octobre 2018.' });
    add({ g: 'Emploi et famille', lib: 'AGS (garantie des salaires)', base: b, tPat: R.ags, pat: b * R.ags / 100, info: 'Garantit le paiement des salaires si l’employeur est en redressement ou liquidation judiciaire.' });
    add({ g: 'Emploi et famille', lib: 'Allocations familiales', base: b, tPat: R.allocFam, pat: b * R.allocFam / 100, info: 'Financement de la branche famille, à la charge de l’employeur.' });
    const fnal = p.effectif50 ? R.fnal50 : R.fnalMoins50, fnalBase = p.effectif50 ? b : t1;
    add({ g: 'Emploi et famille', lib: 'FNAL (aide au logement)', base: fnalBase, tPat: fnal, pat: fnalBase * fnal / 100,
      info: p.effectif50 ? '0,50 % sur tout le salaire (50 salariés et plus).' : '0,10 % dans la limite du plafond (moins de 50 salariés).' });
    // CSG / CRDS
    const csgBase = r2(b * R.csg.assiette / 100 + prevPat + depPat + mutPat);
    const csgInfo = `Base = ${pct(R.csg.assiette)} du brut + part employeur de la prévoyance et de la mutuelle = ${eur(csgBase)} €.`;
    add({ g: 'CSG / CRDS', lib: 'CSG déductible', base: csgBase, tSal: R.csg.deduc, sal: csgBase * R.csg.deduc / 100, info: `Contribution sociale généralisée, déductible du revenu imposable. ${csgInfo}`, deduc: true });
    add({ g: 'CSG / CRDS', lib: 'CSG non déductible', base: csgBase, tSal: R.csg.nonDeduc, sal: csgBase * R.csg.nonDeduc / 100, info: `Retenue sur le salaire mais quand même soumise à l’impôt sur le revenu. ${csgInfo}`, impo: true });
    add({ g: 'CSG / CRDS', lib: 'CRDS', base: csgBase, tSal: R.csg.crds, sal: csgBase * R.csg.crds / 100, info: `Contribution au remboursement de la dette sociale, non déductible. ${csgInfo}`, impo: true });

    const totSal = r2(L.reduce((a, l) => a + l.sal, 0)), totPat = r2(L.reduce((a, l) => a + l.pat, 0));
    const net = r2(b - totSal);
    const imposable = r2(net + L.filter((l) => l.impo).reduce((a, l) => a + l.sal, 0) + mutPat);
    const pas = r2(imposable * (p.tauxPas || 0) / 100);
    return { lignes: L, totSal, totPat, net, imposable, pas, verse: r2(net - pas), cout: r2(b + totPat) };
  }

  const DEFAULTS = { mode: 'brut', brut: 3000, coef: 146, coefAutre: '', quotite: 100, supplement: 0, netCible: 2300, treizieme: false,
    cadre: false, avant2023: true, mutuelle: RATES.mutuelleCrpcen, tauxPas: 0, maladieReduit: false, effectif50: false };

  /* gross salary giving a wanted net before tax (bisection on compute) */
  function brutPourNet(net, p) {
    let lo = 0, hi = Math.max(1000, net * 3);
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (compute({ ...p, brut: mid }).net < net) lo = mid; else hi = mid; }
    return r2(hi);
  }

  function view(main, esc) {
    let p = { ...DEFAULTS };
    try { Object.assign(p, JSON.parse(localStorage.getItem('jcp.paie') || '{}')); } catch { /* ignore */ }
    const N = RATES.notariat;
    main.innerHTML = `<h2>Simulateur de fiche de paie <span class="tag beta">ébauche</span></h2>
      <div class="card">
        <div class="seg" id="p_mode">${[['brut', 'Je connais le brut'], ['coef', 'Coefficient conventionnel'], ['net', 'Je vise un net']].map(([k, l]) => `<button type="button" data-m="${k}" class="${p.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="grid2">
          <div class="m-brut"><label>Salaire brut mensuel de base (€)</label><input type="number" id="p_brut" min="0" step="0.01" value="${p.brut}"></div>
          <div class="m-coef"><label>Coefficient (grille du notariat)</label><select id="p_coef">${N.grille.map(([c, l, v]) => `<option value="${v}" ${+p.coef === v ? 'selected' : ''}>${c} – ${l} (${v})</option>`).join('')}<option value="autre" ${p.coef === 'autre' ? 'selected' : ''}>Autre coefficient…</option></select></div>
          <div class="m-coef m-autre"><label>Coefficient personnalisé</label><input type="number" id="p_coefAutre" min="0" step="1" value="${p.coefAutre}"></div>
          <div class="m-coef"><label>Temps de travail (%)</label><input type="number" id="p_quot" min="1" max="100" step="1" value="${p.quotite}"></div>
          <div class="m-coef"><label>Supplément au-dessus du minimum (€)</label><input type="number" id="p_supp" min="0" step="0.01" value="${p.supplement}"></div>
          <div class="m-net"><label>Net mensuel souhaité avant impôt (€)</label><input type="number" id="p_net" min="0" step="0.01" value="${p.netCible}"></div>
          <div><label>Taux de prélèvement à la source (%)</label><input type="number" id="p_pas" min="0" max="60" step="0.1" value="${p.tauxPas}"></div>
          <div><label>Mutuelle : cotisation mensuelle totale (€)</label><input type="number" id="p_mut" min="0" step="0.01" value="${p.mutuelle}"></div>
          <div><label>Statut</label><select id="p_cadre"><option value="0">Non-cadre</option><option value="1" ${p.cadre ? 'selected' : ''}>Cadre</option></select></div>
        </div>
        <p class="muted sm m-coef">Salaire minimum = coefficient × valeur du point (${N.point.toLocaleString('fr-FR')} € depuis le ${N.depuis}, pour 35 h), au prorata du temps de travail.</p>
        <label class="chk"><input type="checkbox" id="p_13" ${p.treizieme ? 'checked' : ''}> Mois de versement du 13e mois (prime égale au salaire de base du mois)</label>
        <label class="chk"><input type="checkbox" id="p_av" ${p.avant2023 ? 'checked' : ''}> Embauché(e) dans le notariat avant le 1er septembre 2023 (retraite CRPCEN)</label>
        <label class="chk"><input type="checkbox" id="p_red" ${p.maladieReduit ? 'checked' : ''}> Taux maladie employeur réduit (${pct(RATES.crpcen.maladieReduit)})</label>
        <label class="chk"><input type="checkbox" id="p_50" ${p.effectif50 ? 'checked' : ''}> Étude de 50 salariés ou plus</label></div>
      <div id="p_res"></div>
      <p class="muted">Simulation pédagogique avec les taux au 1er janvier ${RATES.annee} (plafond mensuel ${eur(RATES.pmss)} €). Elle ne remplace pas le logiciel de paie :
      les taux employeur sont à vérifier. Pour le mois du 13e mois, le plafond de la Sécurité sociale est appliqué au mois seul (un vrai logiciel régularise le plafond sur l’année).
      Pas encore pris en compte : accident du travail, formation professionnelle, taxe d’apprentissage, versement mobilité, forfait social, réduction générale de cotisations,
      heures supplémentaires, absences, prime d’ancienneté, titres-restaurant, transport.</p>`;
    const $ = (s) => main.querySelector(s);
    let lastCoef = p.coef;
    const draw = () => {
      p = { mode: main.querySelector('#p_mode .on').dataset.m, brut: +$('#p_brut').value || 0, coef: $('#p_coef').value === 'autre' ? 'autre' : +$('#p_coef').value,
        coefAutre: $('#p_coefAutre').value, quotite: +$('#p_quot').value || 100, supplement: +$('#p_supp').value || 0, netCible: +$('#p_net').value || 0,
        treizieme: $('#p_13').checked, tauxPas: +$('#p_pas').value || 0, mutuelle: +$('#p_mut').value || 0, cadre: $('#p_cadre').value === '1',
        avant2023: $('#p_av').checked, maladieReduit: $('#p_red').checked, effectif50: $('#p_50').checked };
      // a cadre coefficient selects the cadre status (can be changed afterwards)
      const coefVal = p.coef === 'autre' ? +p.coefAutre || 0 : p.coef;
      if (p.mode === 'coef' && p.coef !== lastCoef) { p.cadre = coefVal >= 220; $('#p_cadre').value = p.cadre ? '1' : '0'; }
      lastCoef = p.coef;
      main.querySelectorAll('.m-brut,.m-coef,.m-net').forEach((el) => { el.hidden = !el.classList.contains('m-' + p.mode); });
      main.querySelectorAll('.m-autre').forEach((el) => { el.hidden = p.mode !== 'coef' || p.coef !== 'autre'; });
      try { localStorage.setItem('jcp.paie', JSON.stringify(p)); } catch { /* ignore */ }
      // base salary according to the mode
      let base, origine;
      if (p.mode === 'coef') {
        const mini = r2(coefVal * N.point * p.quotite / 100);
        base = r2(mini + p.supplement);
        origine = `${coefVal} × ${N.point.toLocaleString('fr-FR')} €${p.quotite !== 100 ? ` × ${p.quotite} %` : ''} = ${eur(mini)} €${p.supplement ? ` + supplément ${eur(p.supplement)} €` : ''}`;
      } else if (p.mode === 'net') {
        base = brutPourNet(p.netCible, p);
        origine = `brut calculé pour obtenir ${eur(p.netCible)} € net avant impôt${p.treizieme ? ' (hors 13e mois)' : ''}`;
      } else { base = p.brut; origine = 'saisi'; }
      const prime = p.treizieme ? base : 0;
      const c = compute({ ...p, brut: r2(base + prime) });
      let g = '';
      const rows = c.lignes.map((l, i) => {
        const head = l.g !== g ? `<tr class="blk"><td colspan="5">${esc(l.g)}</td></tr>` : ''; g = l.g;
        return `${head}<tr class="ln" data-i="${i}"><td><span class="tw">▸</span> ${esc(l.lib)}</td><td class="r cb">${l.base == null ? '' : eur(l.base)}</td>
          <td class="r ct">${l.tSal ? pct(l.tSal) : ''}${l.tSal && l.tPat ? ' / ' : ''}${l.tPat ? pct(l.tPat) : ''}</td><td class="r">${eur(l.sal)}</td><td class="r pat">${eur(l.pat)}</td></tr>
          <tr class="expl" id="ex${i}" hidden><td colspan="5"><span class="mob">${l.base == null ? '' : `Base ${eur(l.base)} € · `}${l.tSal ? 'taux salarié ' + pct(l.tSal) : ''}${l.tSal && l.tPat ? ' · ' : ''}${l.tPat ? 'taux employeur ' + pct(l.tPat) : ''}<br></span>${esc(l.info)}</td></tr>`;
      }).join('');
      const T = (label, sal, pat, cls = 'tot') => `<tr class="${cls}"><td>${label}</td><td class="cb"></td><td class="ct"></td><td class="r">${sal}</td><td class="r pat">${pat}</td></tr>`;
      const sub = (label, v) => `<tr><td>${label}</td><td class="cb"></td><td class="ct"></td><td class="r">${v}</td><td></td></tr>`;
      $('#p_res').innerHTML = `<div class="card"><div class="tscroll"><table class="taxe paie"><thead><tr><th>Ligne</th><th class="r cb">Base</th><th class="r ct">Taux sal. / pat.</th><th class="r">Part salarié</th><th class="r pat">Part employeur</th></tr></thead>
        <tbody>${sub(`Salaire de base <span class="muted sm">(${esc(origine)})</span>`, eur(base))}${prime ? sub('Prime de 13e mois', eur(prime)) : ''}
        ${T('Salaire brut', eur(r2(base + prime)), '')}${rows}
        ${T('Total des cotisations', eur(c.totSal), eur(c.totPat))}
        ${T('Net à payer avant impôt', eur(c.net), '', 'tot big')}
        ${T(`Prélèvement à la source (${pct(p.tauxPas)} × net imposable)`, c.pas ? '− ' + eur(c.pas) : '0,00', '', '')}
        ${T('Net versé', eur(c.verse), '', 'tot big')}
        ${T('Net imposable <span class="muted">(net + CSG non déductible + CRDS + part employeur mutuelle)</span>', eur(c.imposable), '', '')}
        ${T('Coût employeur (partiel)', '', eur(c.cout))}</tbody></table></div>
        ${p.mode === 'coef' && base < 1867.02 * p.quotite / 100 ? '<p class="warn">⚠ Inférieur au SMIC : vérifier.</p>' : ''}
        <p class="muted">Touche une ligne pour voir son explication.${p.treizieme ? ' Sur l’année, le 13e mois représente un mois de salaire de base en plus.' : ''}</p></div>`;
      $('#p_res').querySelectorAll('tr.ln').forEach((tr) => (tr.onclick = () => {
        const ex = $('#ex' + tr.dataset.i); ex.hidden = !ex.hidden; tr.querySelector('.tw').textContent = ex.hidden ? '▸' : '▾';
      }));
    };
    main.querySelectorAll('#p_mode button').forEach((b) => (b.onclick = () => { main.querySelectorAll('#p_mode button').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    main.querySelectorAll('input, select').forEach((el) => (el.oninput = draw));
    draw();
  }

  return { RATES, compute, view, brutPourNet };
})();
