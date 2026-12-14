/* ═══ BANC — INDISPOS FIGÉ APRÈS LA GÉNÉRATION (14/12/2026) ═══════════════════
   Règle du responsable : INDISPOS_{Y} est la saisie initiale des MAR. Une fois
   les gardes de l'année générées (GARDES_{Y} existe), plus rien n'y écrit.
   GARDES fait foi. Constaté en production : un retrait de vacances après la
   génération avait effacé deux cases d'INDISPOS_2027, et des vacances posées
   après la génération y étaient apparues.

   On éprouve, sur le VRAI code extrait des fichiers livrés :
   · saveIndisposForDoctor (statut du jour du comité, congé long, saisie) ;
   · _tpRetirerDIndispos_ (retrait d'un TP) ;
   · _vacRetirerDIndispos_ (retrait de vacances) ;
   · le refus de saveIndispos hors pose, une fois l'année générée ;
   · la disparition de l'action echangeSecteur.
   Contre-épreuve : AVANT la génération (pas de GARDES_{Y}), tout écrit encore. */
const vm = require('vm'), fs = require('fs');
const { Classeur, VERROUS, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 190) : '')); } };

const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function monde(annee, genere) {
  VERROUS.script = false;
  const cl = new Classeur();
  const dates = [], e1 = [''], e2 = [''];
  for (let m = 0; m < 12; m++) {
    const nb = new Date(annee, m + 1, 0).getDate();
    for (let j = 1; j <= nb; j++) {
      dates.push(`${annee}-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`);
      e1.push(j === 1 ? `${MOIS[m]} ${annee}` : '');
      e2.push(j);
    }
  }
  const ligne = (id, cases) => [id].concat(dates.map(d => cases[d] || ''));
  cl.ajouter(`INDISPOS_${annee}`, [e1, dates.map(() => ''), e2,
    ligne('ALPHA', { [`${annee}-03-15`]: 'VAC', [`${annee}-03-16`]: 'TP', [`${annee}-05-05`]: 'INDISPO' }),
    ligne('BRAVO', {})]);
  if (genere) cl.ajouter(`GARDES_${annee}`, [['MEDECIN'], ['JOUR'], ['N°'], ['ALPHA'], ['BRAVO']]);
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, RegExp, parseInt,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl }, TEST_YEAR: annee, Logger: { log() {} }, logAction() {} });
  ctx.globalThis = ctx;
  vm.runInContext(extraireFonction('../gas/code.gs', 'reconstruireDatesHeaders'), ctx);
  ['getIndisposForDoctor', 'saveIndisposForDoctor', '_tpRetirerDIndispos_'].forEach(n =>
    vm.runInContext(extraireFonction('../gas/indisponibilites.gs', n), ctx));
  vm.runInContext(extraireFonction('../gas/temps_partiel.gs', '_vacRetirerDIndispos_'), ctx);
  const photo = () => JSON.stringify(cl.getSheetByName(`INDISPOS_${annee}`).getDataRange().getValues());
  const run = s => vm.runInContext(s, ctx);
  return { cl, run, photo };
}

console.log('\n═══ IF1 · gardes générées : aucune écriture dans INDISPOS ═══');
{
  const b = monde(2027, true);
  const avant = b.photo();
  const r1 = b.run(`saveIndisposForDoctor('ALPHA', { '2027-04-01': 'VAC', '2027-03-15': 'CL' }, 2027)`);
  V('statut du jour / congé long : saveIndisposForDoctor n\'écrit rien et le dit (false)', r1 === false && b.photo() === avant, r1);
  const r2 = b.run(`_tpRetirerDIndispos_(2027, 'ALPHA', '2027-03-16')`);
  V('retrait d\'un TP : la case TP d\'INDISPOS reste', r2 === false && b.photo() === avant, r2);
  const r3 = b.run(`_vacRetirerDIndispos_(2027, 'ALPHA', '2027-03-15')`);
  V('retrait de vacances : la case VAC d\'INDISPOS reste', r3 === false && b.photo() === avant, r3);
  const relu = b.run(`getIndisposForDoctor('ALPHA', 2027)`);
  V('la saisie initiale se relit à l\'identique (VAC, TP, INDISPO)',
    relu['2027-03-15'] === 'VAC' && relu['2027-03-16'] === 'TP' && relu['2027-05-05'] === 'INDISPO' && Object.keys(relu).length === 3, relu);
}

console.log('\n═══ IF2 · contre-épreuve : AVANT la génération, tout écrit encore ═══');
{
  const b = monde(2027, false);
  const r1 = b.run(`saveIndisposForDoctor('BRAVO', { '2027-04-01': 'VAC' }, 2027)`);
  V('saisie de campagne écrite', r1 === true && b.run(`getIndisposForDoctor('BRAVO', 2027)`)['2027-04-01'] === 'VAC', r1);
  V('retrait d\'un TP de campagne : effacé', b.run(`_tpRetirerDIndispos_(2027, 'ALPHA', '2027-03-16')`) === true
    && !b.run(`getIndisposForDoctor('ALPHA', 2027)`)['2027-03-16']);
  V('retrait de vacances de campagne : effacé', b.run(`_vacRetirerDIndispos_(2027, 'ALPHA', '2027-03-15')`) === true
    && !b.run(`getIndisposForDoctor('ALPHA', 2027)`)['2027-03-15']);
}

console.log('\n═══ IF3 · une année générée ne fige pas la suivante ═══');
{
  const b = monde(2028, false);
  b.cl.ajouter('GARDES_2027', [['MEDECIN']]);
  V('GARDES_2027 présent, INDISPOS_2028 s\'écrit toujours',
    b.run(`saveIndisposForDoctor('BRAVO', { '2028-02-02': 'FORM' }, 2028)`) === true
    && b.run(`getIndisposForDoctor('BRAVO', 2028)`)['2028-02-02'] === 'FORM');
}

console.log('\n═══ IF4 · le code livré ═══');
{
  const ind = fs.readFileSync(__dirname + '/../gas/indisponibilites.gs', 'utf8');
  const debut = ind.indexOf('function _act_saveIndispos(');
  const corps = ind.slice(debut, ind.indexOf('\nfunction ', debut + 10));
  const iRefus = corps.indexOf('les indisponibilités sont figées'), iVac = corps.indexOf('payload.vac === true'),
        iTp = corps.indexOf('payload.tp === true'), iSave = corps.indexOf('saveIndisposForDoctor(');
  V('saveIndispos refuse la saisie une fois l\'année générée, après la pose des vacances et des TP, avant toute écriture',
    iRefus > iVac && iRefus > iTp && iRefus < iSave && /getSheetByName\(`GARDES_\$\{anneeInd\}`\)/.test(corps), { iRefus, iVac, iTp, iSave });
  const tousGas = fs.readdirSync(__dirname + '/../gas').filter(f => f.endsWith('.gs'))
    .map(f => fs.readFileSync(__dirname + '/../gas/' + f, 'utf8')).join('\n');
  V('l\'action echangeSecteur n\'existe plus (aucune page ne l\'appelait)', !/case\s+'echangeSecteur'/.test(tousGas));
  const pages = fs.readdirSync(__dirname + '/..').filter(f => f.endsWith('.html'))
    .map(f => fs.readFileSync(__dirname + '/../' + f, 'utf8')).join('\n');
  V('aucune page ne l\'appelle', pages.indexOf('echangeSecteur') === -1);
}

console.log(`\n  ${ok} ✓  ${ko} ✗`);
process.exit(ko ? 1 : 0);
