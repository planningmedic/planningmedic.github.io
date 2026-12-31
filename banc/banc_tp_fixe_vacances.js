/* ═══ BANC — JOURS FIXES DE TEMPS PARTIEL DANS UNE SEMAINE DE VACANCES (01/12/2026) ═══
   Un MAR à jours fixes (ex. jeudi + vendredi, colonne tp_jours_fixes de MEDECINS)
   pose ses vacances par semaines entières : GARDES porte alors V sur ses jours
   fixes. Ces jours ne sont pas travaillés : ils ne coûtent rien sur le quota, et
   la paie doit y lire « temps partiel », jamais « vacances ».
   Défaut trouvé en production (responsable, 01/12/2026) : 12 jeudis et vendredis
   affichés V dans la vue paie et décomptés par « Ce qu'il reste à poser ».
   Ce qui ne doit JAMAIS arriver :
     F1. « Ce qu'il reste à poser » (computeReliquats) compte un V posé sur un jour
         fixe, ou le 24/12 / 31/12 pour une journée entière ;
     F2. le planning publié (generatePlanningFromGardes) affiche V/VM/VA sur un jour
         fixe — d'où la vue paie (« vacances » à décompter dans le logiciel de paie) ;
     F3. le compteur du staff vacances (staff.html) compte un VAC sur un jour fixe.
   Le code exécuté est EXTRAIT des fichiers livrés. Effectif fictif uniquement. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const { execSync } = require('child_process');
const { extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 220) : '')); } };
process.chdir(__dirname);
const RACINE = path.join(__dirname, '..');
const sem = (lundi, n) => { const o = []; const d = new Date(lundi + 'T12:00:00'); for (let k = 0; k < (n || 5); k++) { o.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); d.setDate(d.getDate() + 1); } return o; };

/* ═══ F1. Ce qu'il reste à poser ═══════════════════════════════════════ */
console.log('\n═══ F1 · « Ce qu\'il reste à poser » ne compte pas les jours fixes ═══');
{
  /* Le monde de banc_points_verif (colonnes de production, MAR FIXE à JEU, VEN). */
  const { Classeur, socleMedecins } = require('./stubs');
  const SRC = require('./stubs').sourceGasTout();
  function monde(cases, srcGardes) {
    const cl = new Classeur();
    const L = (id, q, fixes) => [id, id, id.slice(0, 2), 'O', q, 100, 'C' + id, '', '', '', '', '', '', '', '', '', fixes || ''];
    cl.ajouter('MEDECINS', [['ID','NOM','INITIALES','ACTIF','QUOTITE','PCT_GARDES','CODE','EMAIL','DECT','date_debut','date_fin','no_garde','only_18','no_weekend','rythme_2sur2','souhait_plafond','tp_jours_fixes'],
      L('FIXE', 60, 'JEU, VEN'), L('PLEIN', 100)]);
    cl.ajouter('CONFIG', [['CLE','VALEUR'], ['ANNEE_ACTIVE', '2027']]);
    cl.ajouter('CONFIG_CONGES', [['QUOTITE','VAC','FORM','CTP'], [100,33,10,0], [60,20,6,4]]);
    const nCols = 364, debut = new Date(2027, 0, 4, 12);
    const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    const e1 = ['MEDECIN'], e2 = ['JOUR'], e3 = ['N°'];
    for (let c = 0; c < nCols; c++) { const d = new Date(debut); d.setDate(d.getDate() + c);
      e1.push(d.getDate() === 1 || c === 0 ? MOIS[d.getMonth()] : ''); e2.push('LMMJVSD'[(d.getDay() + 6) % 7]); e3.push(String(d.getDate())); }
    const g = [e1, e2, e3, ['FIXE'].concat(Array(nCols).fill('')), ['PLEIN'].concat(Array(nCols).fill(''))];
    cases.forEach(([id, ds, code]) => { const c = Math.round((new Date(ds + 'T12:00:00') - debut) / 86400000) + 1; g[id === 'FIXE' ? 3 : 4][c] = code; });
    cl.ajouter('GARDES_2027', g);
    const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set, RegExp, parseInt, isNaN,
      SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush() {} }, Logger: { log() {} }, Session: { getScriptTimeZone: () => 'Europe/Paris' } });
    ctx.globalThis = ctx;
    socleMedecins(ctx);
    require('./stubs').socleReliquats(ctx);
    vm.runInContext('function _configRows_(){ return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("CONFIG").getDataRange().getValues(); }', ctx);
    vm.runInContext('let _medFlagsCache = null; let _quotasCache = null; function _cacheLire_(){ return null; } function _cacheEcrire_(){}', ctx);
    ['getActiveYear', 'getPremierJourPlanning', 'reconstruireDatesHeaders', 'buildDateToCol', 'getJoursFeries', 'getMedecinFlags'].forEach(n =>
      vm.runInContext(extraireFonction('../gas/code.gs', n), ctx));
    ['_loadQuotasConges', 'getQuotasConges', '_quotiteDe_', '_quotiteDatee_', '_quotaTpDe_', '_tpDemandesSheet_', '_tpDemandes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), ctx));
    vm.runInContext(srcGardes || extraireFonction('../gas/Indispos.gs', 'computeReliquats'), ctx);
    return l => JSON.parse(JSON.stringify(vm.runInContext('computeReliquats(2027)', ctx))).lignes.find(x => x.id === l).vac;
  }
  /* Trois semaines pleines (dont jeudi + vendredi), une demi-journée un jeudi, et
     les 24 et 31/12 (vendredis en 2027 : jours fixes de FIXE, donc 0 pour lui). */
  const cases = [];
  ['2027-03-08', '2027-07-19', '2027-07-26'].forEach(l => sem(l).forEach(ds => { cases.push(['FIXE', ds, 'V']); cases.push(['PLEIN', ds, 'V']); }));
  cases.push(['FIXE', '2027-04-15', 'VM']);   // jeudi
  cases.push(['FIXE', '2027-12-20', 'V'], ['FIXE', '2027-12-24', 'V'], ['FIXE', '2027-12-31', 'V']);
  cases.push(['PLEIN', '2027-12-24', 'V'], ['PLEIN', '2027-12-31', 'V']);
  const lire = monde(cases);
  const fx = lire('FIXE'), pl = lire('PLEIN');
  V('FIXE (jeudi + vendredi) : 3 semaines pleines = 9 jours, la ½ du jeudi = 0, 24 et 31/12 (vendredis) = 0, lundi 20/12 = 1 → 10 posés',
    fx.pose === 10, fx);
  V('PLEIN (sans jours fixes) : 15 jours + ½ (24/12) + ½ (31/12) = 16', pl.pose === 16, pl);
  V('le reste se déduit du même compte (quota − posés)', fx.reste === fx.quota - fx.pose && pl.reste === pl.quota - pl.pose, [fx, pl]);

  /* CONTRE-ÉPREUVE : la version d'avant (git) comptait les 5 jours de chaque semaine. */
  let avant = null;
  try { avant = execSync('git show HEAD:gas/gardes.gs', { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) {}
  if (avant && /const fixes = FLAGS\.tpJoursFixes\[id\];\n    for \(let c = 1/.test(fs.readFileSync('../gas/gardes.gs', 'utf8')) && !/jour fixe de temps partiel : rien à décompter/.test(avant)) {
    const i = avant.indexOf('function computeReliquats('); let p = 0, j = avant.indexOf('{', i);
    for (; j < avant.length; j++) { if (avant[j] === '{') p++; else if (avant[j] === '}') { p--; if (!p) break; } }
    const lireAvant = monde(cases, avant.slice(i, j + 1));
    const a = lireAvant('FIXE');
    V('CONTRE-ÉPREUVE : la version d\'avant comptait les jeudis et vendredis (FIXE à plus de 10)', a.pose > 10, a);
  } else V('contre-épreuve sautée (version d\'avant déjà corrigée ou historique absent)', true);
}

/* ═══ F2. Planning publié → vue paie ═══════════════════════════════════ */
console.log('\n═══ F2 · le planning publié affiche TP (et non V) sur un jour fixe ═══');
{
  const monde = require('./monde');
  const YEAR = 2027, W = monde.monter(YEAR);
  const run = s => vm.runInContext(s, W.ctx);
  const med = W.cl.getSheetByName('MEDECINS'), md = med.getDataRange().getValues();
  const rF = 1, ID = String(md[rF][0]);
  med.getRange(rF + 1, 17).setValue('JEU, VEN');   // colonne Q, comme en production
  run('_medFlagsCache = null; _medecinsInvalider_();');
  const sh = W.cl.getSheetByName(`GARDES_${YEAR}`), data = sh.getDataRange().getValues();
  const d2c = run(`buildDateToCol(${JSON.stringify(data)}, ${YEAR})`);
  const r = data.findIndex(l => String(l[0]).trim() === ID);
  const semaine = sem('2027-03-08');            // lundi 08 → vendredi 12/03/2027
  semaine.forEach(ds => sh.getRange(r + 1, d2c[ds] + 1).setValue('V'));
  sh.getRange(r + 1, d2c['2027-03-18'] + 1).setValue('VA');   // jeudi suivant, ½ journée
  sh.getRange(r + 1, d2c['2027-03-25'] + 1).setValue('');     // jeudi vide : TP comme avant
  const months = run(`generatePlanningFromGardes(${YEAR})`);
  const st = ds => { const m = months.find(x => (x.days || []).some(d => d.date === ds)); const i = m.days.findIndex(d => d.date === ds);
    return (m.doctors.find(d => d.id === ID).days[i] || {}).status; };
  V('lundi à mercredi de la semaine de vacances : V', ['2027-03-08', '2027-03-09', '2027-03-10'].every(ds => st(ds) === 'V'), semaine.map(st));
  V('jeudi et vendredi de la même semaine : TP', st('2027-03-11') === 'TP' && st('2027-03-12') === 'TP', [st('2027-03-11'), st('2027-03-12')]);
  V('½ journée de vacances posée sur un jeudi fixe : TP', st('2027-03-18') === 'TP', st('2027-03-18'));
  V('jeudi ordinaire (case vide) : TP, comme avant', st('2027-03-25') === 'TP', st('2027-03-25'));
  /* La vue paie lit ce planning publié : elle reçoit TP, plus V. */
  const pj = JSON.parse(JSON.stringify(months.filter(m => (m.days || []).some(d => d.date === '2027-03-11'))));
  const paie = JSON.parse(JSON.stringify(run(`_paieAplatir_(${JSON.stringify({ months: pj })})`)));
  const c = paie.cases[ID] || {};
  V('vue paie : jeudi et vendredi « temps partiel », lundi à mercredi « vacances »',
    c['2027-03-11'] === 'TP' && c['2027-03-12'] === 'TP' && c['2027-03-08'] === 'V' && c['2027-03-10'] === 'V', c);
  /* Un MAR sans jours fixes garde ses V un jeudi. */
  const r2 = data.findIndex((l, k) => k > 3 && String(l[0]).trim() && String(l[0]).trim() !== ID && !String(l[d2c['2027-03-11']] || '').trim());
  const ID2 = String(data[r2][0]).trim();
  sh.getRange(r2 + 1, d2c['2027-03-11'] + 1).setValue('V');
  const m2 = run(`generatePlanningFromGardes(${YEAR})`), mm = m2.find(x => x.days.some(d => d.date === '2027-03-11'));
  const st2 = (mm.doctors.find(d => d.id === ID2).days[mm.days.findIndex(d => d.date === '2027-03-11')] || {}).status;
  V('CONTRE-ÉPREUVE : un MAR sans jours fixes garde son V un jeudi', st2 === 'V', st2);
  V('GARDES n\'est pas réécrit (le V du jeudi reste dans l\'onglet)', String(sh.getDataRange().getValues()[r][d2c['2027-03-11']]) === 'V');
}

/* ═══ F3. Compteur du staff vacances ═══════════════════════════════════ */
console.log('\n═══ F3 · staff vacances : un VAC sur un jour fixe ne compte pas ═══');
{
  const src = fs.readFileSync(path.join(RACINE, 'staff.html'), 'utf8');
  const extraire = nom => { const i = src.indexOf('function ' + nom + '('); if (i < 0) throw new Error(nom); let p = 0, j = src.indexOf('{', i);
    for (; j < src.length; j++) { if (src[j] === '{') p++; else if (src[j] === '}') { p--; if (!p) break; } } return src.slice(i, j + 1); };
  const ligne = d => { const i = src.indexOf(d); if (i < 0) throw new Error(d); return src.slice(i, src.indexOf('\n', i)); };
  const ctx = vm.createContext({ Date, Set, String, Object, Number, Math, Array, RegExp, console });
  vm.runInContext('var joursFeries = new Set(), saisies = {}, demiVac = {}, medecins = [{ id: "FX", tpJoursFixes: "JEU, VEN" }, { id: "PL", tpJoursFixes: "" }];', ctx);
  vm.runInContext(ligne('const JOURS_CODE='), ctx);
  ['isWeekend', 'estChome', 'estJourFixe', 'countForMAR'].forEach(f => vm.runInContext(extraire(f), ctx));
  const s = {}; ['FX', 'PL'].forEach(id => { s[id] = {}; sem('2028-03-06').concat(sem('2028-03-13')).forEach(ds => { s[id][ds] = 'VAC'; }); });
  s.FX['2028-12-22'] = 'FORM'; s.FX['2028-12-21'] = 'VAC'; s.PL['2028-12-22'] = 'VAC';   // 21/12/2028 = jeudi ; 22/12 = vendredi
  vm.runInContext('saisies = ' + JSON.stringify(s) + '; demiVac = { FX: { "2028-03-23": "VM" } };', ctx);   // 23/03/2028 = jeudi
  V('FX (jeudi + vendredi) : 2 semaines pleines = 6, VAC d\'un jeudi = 0, ½ d\'un jeudi = 0', ctx.countForMAR('FX', 'VAC') === 6, ctx.countForMAR('FX', 'VAC'));
  V('PL (sans jours fixes) : 10 + 1 = 11', ctx.countForMAR('PL', 'VAC') === 11, ctx.countForMAR('PL', 'VAC'));
  V('une FORM sur un jour fixe se compte toujours (seules les vacances sont concernées)', ctx.countForMAR('FX', 'FORM') === 1);
  vm.runInContext('saisies.PL["2028-12-29"] = "VAC"; saisies.PL["2028-12-25"] = "VAC";', ctx);   // vendredi 29/12 ; 25/12 sans férié dans ce monde
  vm.runInContext('saisies.PL["2027-12-24"] = "VAC"; saisies.PL["2027-12-31"] = "VAC";', ctx);
  V('24/12 et 31/12 : ½ chacun (PL : 11 + 1 + 1 + ½ + ½ = 14)', ctx.countForMAR('PL', 'VAC') === 14, ctx.countForMAR('PL', 'VAC'));
  V('la période affichée (paramètre days) suit le même compte', ctx.countForMAR('FX', 'VAC', sem('2028-03-06')) === 3);
}

/* ═══ Documentation ═══════════════════════════════════════════════════ */
console.log('\n═══ Les guides le disent ═══');
{
  const G = fs.readFileSync(path.join(RACINE, 'docs', 'guide-comite.html'), 'utf8');
  V('guide du comité : jours fixes de temps partiel dans une semaine de vacances', /jours fixes de temps partiel[^<]{0,200}semaine de vacances|semaine de vacances[^<]{0,200}jours fixes de temps partiel/i.test(G));
}

console.log(`\n  ${ok} vérifications OK, ${ko} en échec`);
process.exit(ko ? 1 : 0);
