/* ═══ BANC — ONGLET CONTRÔLES DU COMITÉ ET HORS EFFECTIF (17/11/2026) ═══
   Décision du responsable : l'admin est un tableau de bord de tout ce qui cloche
   dans le planning (onglet Contrôles) — sept familles : Réa 1, temps partiel,
   congés, placements (18/12/2026), 18 h, récupérations, gardes — et le comité coche « Prévenu ». Le chef
   de service n'est jamais compté parmi les postables (colonne HORS_EFFECTIF).
   Jour tendu = moins que le seuil d'alerte de l'onglet SEUILS (13 par défaut),
   le même partout : pose des TP, contrôles, placement des récupérations.

   Ce qui ne doit JAMAIS arriver :
     · un MAR marqué HORS_EFFECTIF compté dans l'effectif présent ;
     · un TP signalé « jour tendu » alors qu'il reste 13 postables, ou oublié à 12 ;
     · un seuil changé dans l'onglet SEUILS et ignoré par les contrôles ;
     · une récupération signalée parce qu'elle tombe en vacances scolaires ;
     · un jour passé signalé ;
     · un jour fixe de temps partiel compté comme un jour de vacances ;
     · le 24/12 ou le 31/12 compté une journée entière ;
     · une coche « Prévenu » qui survit à la correction du point ;
     · un MAR (rôle mar) qui lit ou coche les points.
   Tout le code exécuté est EXTRAIT des fichiers livrés. */
const vm = require('vm');
const { Classeur, extraireFonction, socleMedecins } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 220) : '')); } };
const SRC = require('./stubs').sourceGasTout();
const constante = nom => { const m = SRC.match(new RegExp('const\\s+' + nom + '\\s*=[^;]*;')); if (!m) throw new Error(nom); return m[0]; };

const P = n => 'P' + String(n).padStart(2, '0');
/* MEDECINS aux colonnes de production ; HORS_EFFECTIF en 18e colonne, repérée par son titre. */
function ligneMed(id, init, quotite, opts) {
  opts = opts || {};
  return [id, id, init, 'O', quotite, 100, 'C' + id, '', '', '', '', '', '', '', '', '', opts.fixes || '', opts.hors ? 'O' : ''];
}
function monde(opts) {
  opts = opts || {};
  const cl = new Classeur();
  const med = [['ID','NOM','INITIALES','ACTIF','QUOTITE','PCT_GARDES','CODE','EMAIL','DECT','date_debut','date_fin','no_garde','only_18','no_weekend','rythme_2sur2','souhait_plafond','tp_jours_fixes', opts.sansColonne ? 'AUTRE' : 'HORS_EFFECTIF']];
  med.push(ligneMed('REA', 'RE', 80));
  med.push(ligneMed('ZORRO', 'ZO', 90));
  med.push(ligneMed('VACX', 'VX', 90));
  med.push(ligneMed('FIXE', 'FX', 60, { fixes: 'JEU, VEN' }));
  for (let i = 1; i <= 11; i++) med.push(ligneMed(P(i), 'Q' + i, 100));
  med.push(ligneMed('CHEF', 'CH', 100, { hors: true }));
  (opts.fins || []).forEach(([id, df]) => { med.find(l => l[0] === id)[10] = df; });   // date_fin
  const ids = med.slice(1).map(l => l[0]);
  cl.ajouter('MEDECINS', med);
  cl.ajouter('CONFIG', [['CLE','VALEUR'], ['ANNEE_ACTIVE', '2027']].concat(opts.dvi ? [['DVI_HABILITES', opts.dvi]] : []));   // (19/12/2026) habilités à la pose de DVI
  cl.ajouter('CONFIG_CONGES', [['QUOTITE','VAC','FORM','CTP'], [100,33,10,0], [90,30,9,2], [80,26,8,3], [60,20,6,4], [50,17,5,4]]);
  /* INDISPOS_2027 : l'effectif présent y lit les absences (comme en production). */
  const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const datesI = [], e1 = [''], e2 = [''];
  for (let m = 0; m < 12; m++) { const nb = new Date(2027, m + 1, 0).getDate();
    for (let j = 1; j <= nb; j++) { datesI.push(`2027-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`); e1.push(j === 1 ? `${MOIS[m]} 2027` : ''); e2.push(j); } }
  const ind = [e1, [''].concat(datesI.map(() => '')), e2];
  ids.forEach(id => ind.push([id].concat(datesI.map(() => ''))));
  /* GARDES_2027 : 04/01/2027 = colonne 1, 364 jours. */
  const nCols = 364, debut = new Date(2027, 0, 4, 12);
  const g = [Array(nCols + 1).fill(''), Array(nCols + 1).fill(''), Array(nCols + 1).fill('')];
  ids.forEach(id => g.push([id].concat(Array(nCols).fill(''))));
  const MAPI = { V: 'VAC', F: 'FORM', TP: 'TP', CL: 'CL', A: 'A', VA: 'VA', VM: 'VM' };
  (opts.indispos || []).forEach(([id, ds, code]) => { ind[3 + ids.indexOf(id)][1 + datesI.indexOf(ds)] = code; });
  (opts.cases || []).forEach(([id, ds, code]) => {
    const c = Math.round((new Date(ds + 'T12:00:00') - debut) / 86400000) + 1;
    g[3 + ids.indexOf(id)][c] = code;
    if (MAPI[code] && datesI.indexOf(ds) >= 0) ind[3 + ids.indexOf(id)][1 + datesI.indexOf(ds)] = MAPI[code];
  });
  cl.ajouter('GARDES_2027', g);
  cl.ajouter('INDISPOS_2027', ind);
  cl.ajouter('LIENS_R_2027', [['SAMEDI','MEDECIN','DATE R']]);
  if (opts.rea1) cl.ajouter('REA1_2027', [['Semaine n°','Du','Au','REA 1','REA 2']].concat(opts.rea1));
  if (opts.demandes) cl.ajouter('TP_DEMANDES', [['ANNEE','DATE','MAR','QUAND']].concat(opts.demandes));
  /* (18/12/2026) Placements à revoir : les placements enregistrés et les secteurs du mois. */
  if (opts.placements) cl.ajouter('PLANNING_OVERRIDES', [['DATE','MAR','MATIN','APRES-MIDI','TAG']].concat(opts.placements));
  if (opts.volants) { const MA = ['JAN','FEV','MARS','AVRIL','MAI','JUIN','JUILLET','AOUT','SEPT','OCT','NOV','DEC'];
    cl.ajouter('AFFECTATIONS_2027', [[''].concat(MA.map(m => m + ' 2027'))].concat(ids.map(id => [id].concat(MA.map(() => opts.volants.indexOf(id) >= 0 ? 'VOLANT' : 'VIS'))))); }

  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set, RegExp, parseInt, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush() {} }, Logger: { log() {} },
    Session: { getScriptTimeZone: () => 'Europe/Paris' } });
  ctx.globalThis = ctx;
  ctx.__aujourdhui = opts.aujourdhui || '2027-01-01';
  ctx.Utilities = { formatDate: (d) => {
    if (Math.abs(d - Date.now()) < 120000) return ctx.__aujourdhui;   // « maintenant » : le jour du scénario
    const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); } };
  socleMedecins(ctx);
  require('./stubs').socleReliquats(ctx);   // (26/11/2026) reliquat de vacances de l'année précédente
  vm.runInContext('const ContentService = { MimeType:{JSON:1}, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) };', ctx);
  vm.runInContext('var LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };', ctx);
  vm.runInContext('function _configRows_(){ return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("CONFIG").getDataRange().getValues(); }', ctx);
  vm.runInContext('let _medFlagsCache = null; let _quotasCache = null;', ctx);
  ['getActiveYear', 'getPremierJourPlanning', 'reconstruireDatesHeaders', 'buildDateToCol', 'getJoursFeries', 'getMedecinFlags', 'seuilsPresence_'].forEach(n =>
    vm.runInContext(extraireFonction('../gas/code.gs', n), ctx));
  vm.runInContext('function _cacheLire_(){ return null; } function _cacheEcrire_(){}', ctx);
  vm.runInContext("const SEUILS_TAB = 'SEUILS'; const _SEUILS_HEADER = ['CLE', 'VALEUR', 'DESCRIPTION']; const _SEUILS_SEED = [];", ctx);
  ['getOrCreateSeuilsTab', 'getSeuils'].forEach(n => vm.runInContext(extraireFonction('../gas/portail.gs', n), ctx));
  if (opts.seuils) cl.ajouter('SEUILS', [['CLE', 'VALEUR', 'DESCRIPTION']].concat(opts.seuils));
  vm.runInContext(extraireFonction('../gas/generateur_gardes.gs', 'estSemaineOff'), ctx);
  ['_loadQuotasConges', 'getQuotasConges', '_quotiteDe_', '_quotiteDatee_', '_quotaTpDe_', '_tpMondePresence_', '_tpDemandesSheet_', '_tpDemandes_',
   '_echangesTz_', '_echangesTexteDate_', '_recupsDecale_', '_recupsDow_', '_rea1Jours_',
   '_verifPrevenusSheet_', '_verifPrevenus_', '_verifJjMm_', '_verifDecale_', '_pl_', 'computePointsVerif', '_verifPourquoi_',
   '_act_getPointsVerif', '_act_marquerPrevenu', '_deny', '_error'].forEach(n =>
    vm.runInContext(extraireFonction('../gas/Indispos.gs', n), ctx));
  ['VERIF_ONGLET', 'VERIF_ENTETE', 'VERIF_EQUIPE', 'VERIF_LIB_REA1', 'VERIF_INDISPOS_GARDES', 'VERIF_MOTIFS', 'VERIF_PLA_MOTIFS'].forEach(n => vm.runInContext(constante(n), ctx));
  /* (18/12/2026) Placements à revoir : le vrai code des placements et des secteurs du mois ; seule la liste des secteurs est fournie. */
  vm.runInContext("var _AFF_CODES_CACHE = null; var _AFF_INCONNUS_VUS = {}; function logAction(){}"
    + " function getSecteurs(){ return [{code:'VIS',label:'Viscéral',cs:'CS-VIS',aff:'VIS',actif:true},{code:'END',label:'Endoscopies',cs:'CS-END',aff:'END',actif:true},{code:'ORL',label:'ORL',cs:'CS-ORL',aff:'ORL',actif:true}]; }", ctx);
  vm.runInContext((require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'code.gs'), 'utf8').match(/const _AFF_ALIAS = \{[\s\S]*?\n\};/) || [''])[0], ctx);
  ['getDoctorsFromMedecins', 'loadPlanningOverrides', 'loadAffectations', '_affCodesValides_', 'normalizeAffectation'].forEach(n => vm.runInContext(extraireFonction('../gas/code.gs', n), ctx));
  /* (19/12/2026) La pose de DVI du mardi matin : la vraie liste d'habilités et les vrais codes d'absence du planning. */
  vm.runInContext((require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'code.gs'), 'utf8').match(/const ABSENT_CODES = new Set\(\[[^\]]*\]\);/) || [''])[0], ctx);
  vm.runInContext(extraireFonction('../gas/code.gs', '_dviHabilites_'), ctx);
  ['_verifPlaJetons_', '_verifPlaLibelles_', '_verifPlacements_', '_verifPlaDviAuto_'].forEach(n => vm.runInContext(extraireFonction('../gas/gardes.gs', n), ctx));
  const frais = () => vm.runInContext('_medFlagsCache = null; _quotasCache = null; _medecinsInvalider_();', ctx);
  return {
    cl, ctx,
    presents: ds => { frais(); return vm.runInContext(`_tpMondePresence_(2027).presents(${JSON.stringify(ds)})`, ctx); },
    points: (user) => { frais(); return vm.runInContext(`_act_getPointsVerif({ e:{}, payload:{ year: 2027 }, action:'getPointsVerif', code:'x', user: ${JSON.stringify(user || { role: 'admin', id: 'ADMIN' })} })`, ctx); },
    cocher: (cle, prevenu, user) => vm.runInContext(`_act_marquerPrevenu({ e:{}, payload:{ cle: ${JSON.stringify(cle)}, prevenu: ${!!prevenu} }, action:'marquerPrevenu', code:'x', user: ${JSON.stringify(user || { role: 'admin', id: 'ADMIN' })} })`, ctx),
    poser: (id, ds, code) => {   // une case du planning change (comme un geste du comité)
      const sh = cl.getSheetByName('GARDES_2027'), d = sh.getDataRange().getValues();
      const r = d.findIndex(l => l[0] === id), c = Math.round((new Date(ds + 'T12:00:00') - new Date(2027, 0, 4, 12)) / 86400000) + 1;
      sh.getRange(r + 1, c + 1).setValue(code);
    },
  };
}
const semaine = (lundi, code) => { const out = []; for (let k = 0; k < 5; k++) { const d = new Date(lundi + 'T12:00:00'); d.setDate(d.getDate() + k);
  out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); } return out.map(ds => [null, ds, code]); };
const pour = (id, lignes) => lignes.map(l => [id, l[1], l[2]]);
const cles = r => (r.points || []).map(p => p.cle);

console.log('\n═══ HE · le MAR hors effectif n\'est jamais compté parmi les présents ═══');
{
  const avec = monde(), sans = monde({ sansColonne: true });
  V('lundi ordinaire : 15 présents quand le chef de service est hors effectif', avec.presents('2027-03-01') === 15, avec.presents('2027-03-01'));
  V('contre-épreuve : sans la colonne HORS_EFFECTIF, il est compté (16)', sans.presents('2027-03-01') === 16, sans.presents('2027-03-01'));
  V('la colonne est repérée par son TITRE, pas par sa place', /HORS_EFFECTIF/.test(extraireFonction('../gas/code.gs', 'getMedecinFlags')) && !/COL_MED\.HORS/.test(SRC));
  V('jour fixe de temps partiel toujours retiré (jeudi : 14)', avec.presents('2027-03-04') === 14, avec.presents('2027-03-04'));
}

console.log('\n═══ JT · TP un jour tendu : ≤ 12 postables s\'il est absent, pas 13 ═══');
{
  const b = monde({ cases: [
    ['ZORRO', '2027-03-02', 'TP'], ['P01', '2027-03-02', 'V'], ['P02', '2027-03-02', 'V'], ['P03', '2027-03-02', 'V'],   // 15 - 1 - 3 = 11
    ['ZORRO', '2027-03-03', 'TP'], ['P01', '2027-03-03', 'V'], ['P02', '2027-03-03', 'V'],                              // 12 : limite, signalé
    ['ZORRO', '2027-03-10', 'TP'], ['P01', '2027-03-10', 'V'],                                                           // 13 : pas signalé
  ] });
  const r = b.points();
  V('lecture réussie, année générée', r.success === true && r.genere === true, r);
  const t = (r.points || []).filter(p => p.code === 'tendu');
  V('11 postables : signalé', t.some(p => p.date === '2027-03-02'), t);
  V('12 postables : signalé (même seuil que le refus à la pose)', t.some(p => p.date === '2027-03-03'), t);
  V('13 postables : pas signalé', !t.some(p => p.date === '2027-03-10'), t);
  const p2 = t.find(p => p.date === '2027-03-02') || {};
  V('le texte dit le compte et qui n\'est pas compté, par ses initiales du classeur', p2.texte === "11 MAR postables (hors CH) s'il est absent.", p2.texte);
  V('le seuil est celui du refus à la pose : seuilsPresence_().alerte, des deux côtés', /reste < S\.alerte/.test(extraireFonction('../gas/temps_partiel.gs', '_poserTp_'))
    && /n < S\.alerte/.test(extraireFonction('../gas/gardes.gs', 'computePointsVerif')));
  V('un point tendu est orange, dans la famille temps partiel', p2.niv === 'orange' && p2.fam === 'tp', p2);
  /* Le point disparaît dès que la case est corrigée. */
  b.poser('P03', '2027-03-02', ''); b.poser('P02', '2027-03-02', '');
  const sh = b.cl.getSheetByName('INDISPOS_2027'), d = sh.getDataRange().getValues();
  ['P02', 'P03'].forEach(id => { const rr = d.findIndex(l => l[0] === id); const cc = 1 + (new Date('2027-03-02T12:00:00') - new Date(2027, 0, 1, 12)) / 86400000; sh.getRange(rr + 1, Math.round(cc) + 1).setValue(''); });
  const r2 = b.points();
  V('deux absences retirées (13 postables) : le point du 02/03 a disparu', !cles(r2).includes('tendu|ZORRO|2027-03-02'), cles(r2));
  /* Un jour passé n'est plus à corriger. */
  const passe = monde({ aujourdhui: '2027-03-03', cases: [
    ['ZORRO', '2027-03-02', 'TP'], ['P01', '2027-03-02', 'V'], ['P02', '2027-03-02', 'V'], ['P03', '2027-03-02', 'V'],
    ['ZORRO', '2027-03-03', 'TP'], ['P01', '2027-03-03', 'V'], ['P02', '2027-03-03', 'V'] ] });
  const rp = cles(passe.points());
  V('vu le 03/03 : le 02/03 (passé) n\'est plus signalé, le 03/03 (aujourd\'hui) l\'est', !rp.includes('tendu|ZORRO|2027-03-02') && rp.includes('tendu|ZORRO|2027-03-03'), rp);
}

console.log('\n═══ R1 · semaine Réa 1 occupée ═══');
{
  const b = monde({
    rea1: [[14, new Date(2027, 3, 5), new Date(2027, 3, 9), 'RE', 'Q1']],
    demandes: [[2027, new Date(2027, 3, 8), 'REA', '2027-04-01T10:00:00Z']],
    cases: [['REA', '2027-04-06', 'TP'], ['REA', '2027-04-09', 'F'], ['REA', '2027-04-12', 'TP'], ['P01', '2027-04-06', 'TP']] });
  const r = b.points();
  const rea = (r.points || []).filter(p => p.fam === 'rea1' && p.code === 'rea');
  V('TP le mardi de sa semaine : signalé', rea.some(p => p.id === 'REA' && p.date === '2027-04-06'), rea);
  V('formation le vendredi de sa semaine : signalée', rea.some(p => p.id === 'REA' && p.date === '2027-04-09' && /^Formation/.test(p.texte)), rea);
  V('demande de TP en attente dans sa semaine : signalée', rea.some(p => p.date === '2027-04-08' && /Demande/.test(p.texte)), rea);
  V('TP la semaine suivante : pas signalé', !rea.some(p => p.date === '2027-04-12'), rea);
  V('un autre MAR en TP cette semaine-là : pas concerné', !rea.some(p => p.id === 'P01'), rea);
  const p = rea.find(x => x.date === '2027-04-06') || {};
  V('le texte donne la semaine', p.texte === 'Temps partiel posé dans sa semaine Réa 1 (05/04 → 09/04).', p.texte);
  V('les initiales accompagnent le point', p.init === 'RE', p);
  const sansOnglet = monde({ cases: [['REA', '2027-04-06', 'TP']] });
  V('sans onglet REA1_2027 : aucun point Réa 1', !(sansOnglet.points().points || []).some(x => x.fam === 'rea1'));
}

console.log('\n═══ VA · vacances au-delà du droit ═══');
{
  const lundis = n => { const out = []; let d = new Date(2027, 1, 1, 12); for (let i = 0; i < n; i++) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 7); } return out; };
  const semaines = (id, n) => [].concat(...lundis(n).map(l => pour(id, semaine(l, 'V'))));
  const vacx = semaines('VACX', 6).concat([['VACX', '2027-09-01', 'V']]);              // 31 jours ouvrés pour 30
  const fixe = semaines('FIXE', 5);                                                     // 25 jours, dont 10 jeudis/vendredis fixes
  const p04 = semaines('P04', 6).slice(0, 32).concat([['P04', '2027-12-24', 'V'], ['P04', '2027-12-31', 'V']]);   // 32 + 0,5 + 0,5 = 33
  const b = monde({ cases: vacx.concat(fixe, p04) });
  const vac = (b.points().points || []).filter(p => p.code === 'vac');
  const vx = vac.find(p => p.id === 'VACX') || {};
  V('31 jours pour un droit de 30 : signalé, avec le compte', vx.texte === '31 jours de vacances posés en 2027 pour un droit de 30 jours (90 %) : 1 de trop.', vx.texte);
  V('jours fixes de temps partiel non comptés (15 jours réels pour 20)', !vac.some(p => p.id === 'FIXE'), vac);
  V('24/12 et 31/12 comptés pour une demi-journée (33 pour 33)', !vac.some(p => p.id === 'P04'), vac);
  V('un point de vacances n\'a pas de date : sa clé porte l\'année', vx.cle === 'vac|VACX|2027' && vx.date === null, vx);
}

console.log('\n═══ VR · vacances de janvier prises sur le reliquat de l\'année précédente (26/11/2026) ═══');
{
  const lundis = n => { const out = []; let d = new Date(2027, 1, 1, 12); for (let i = 0; i < n; i++) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 7); } return out; };
  const semaines = (id, n) => [].concat(...lundis(n).map(l => pour(id, semaine(l, 'V'))));
  const janv = id => [[id, '2027-01-12', 'V'], [id, '2027-01-13', 'V']];
  // VACX (90 %, droit 30) : 30 jours en février–mars + 2 en janvier, reliquat 2026 de 1 → 31 sur l'année, 1 de trop.
  // P04 (100 %, droit 33) : 33 jours + 2 en janvier, reliquat 2026 de 3 (saisi par ses initiales) → 33, rien à dire.
  const b = monde({ cases: semaines('VACX', 6).concat(janv('VACX'), semaines('P04', 7).slice(0, 33), janv('P04')) });
  const ini = (b.cl.getSheetByName('MEDECINS').lignes.find(l => l[0] === 'P04') || [])[2];
  b.cl.ajouter('RELIQUATS', [['MAR', 'ANNEE', 'JOURS', 'ORIGINE'], ['VACX', 2026, 1, ''], [ini, 2026, '3', ''], ['P04', 2025, 9, 'autre année : ignorée']]);
  const vac = (b.points().points || []).filter(p => p.code === 'vac');
  const vx = vac.find(p => p.id === 'VACX') || {};
  V('reliquat de 1 : un seul des 2 jours de janvier sort du compte (31 pour 30), et le texte le dit',
    vx.texte === '31 jours de vacances posés en 2027 pour un droit de 30 jours (90 %) : 1 de trop. Sans compter 1 jour(s) de janvier pris sur le reliquat 2026.', vx.texte);
  V('reliquat plus grand que janvier (3 pour 2) : les 2 jours sortent, 33 pour 33, aucun point (ligne saisie par les initiales)', !vac.some(p => p.id === 'P04'), vac);
  // Exception « toute l'année » : 31 jours en février–mars pour un droit de 30, reliquat de 1 valable sur l'année → rien à dire.
  const t = monde({ cases: semaines('VACX', 6).concat([['VACX', '2027-09-01', 'V']]) });
  t.cl.ajouter('RELIQUATS', [['MAR', 'ANNEE', 'JOURS', 'ORIGINE'], ['VACX', 2026, 1, "Toute l'année (congé long)"]]);
  V('« toute l\'année » : un jour de septembre pris sur le reliquat, 30 pour 30, aucun point', !(t.points().points || []).some(p => p.code === 'vac' && p.id === 'VACX'));
  // (27/11/2026) Janvier 2028 posé pendant 2027 (JANVIER_SUIVANT, planning 2028 pas créé) : compté sur 2027.
  const js = monde({ cases: semaines('VACX', 6) });
  js.cl.ajouter('JANVIER_SUIVANT', [['MAR', 'DATE', 'CODE', 'ANNEE', 'POSE_LE', 'PAR'], ['VACX', "'2028-01-14", 'V', 2027, '', ''], ['VACX', "'2028-01-17", 'VA', 2026, '', 'autre année : ignorée']]);
  const pj = (js.points().points || []).find(p => p.code === 'vac' && p.id === 'VACX') || {};
  V('janvier 2028 en attente : 30 + 1 = 31 jours pour un droit de 30 → 1 de trop', /^31 jours de vacances posés en 2027 pour un droit de 30/.test(pj.texte || ''), pj.texte);
  const sans = monde({ cases: semaines('P04', 7).slice(0, 33).concat(janv('P04')) });
  V('contre-épreuve : sans onglet RELIQUATS, les jours de janvier comptent (35 pour 33)', (sans.points().points || []).some(p => p.code === 'vac' && p.id === 'P04'));
}

console.log('\n═══ PR · la case « Prévenu » ═══');
{
  const b = monde({ cases: [['ZORRO', '2027-03-02', 'TP'], ['P01', '2027-03-02', 'V'], ['P02', '2027-03-02', 'V'], ['P03', '2027-03-02', 'V']] });
  const cle = 'tendu|ZORRO|2027-03-02';
  const c = b.cocher(cle, true);
  V('cocher : enregistré, avec la date', c.success === true && c.prevenu && c.prevenu.le === '2027-01-01', c);
  V('l\'onglet VERIF_PREVENUS est créé avec son en-tête', !!b.cl.getSheetByName('VERIF_PREVENUS') && b.cl.getSheetByName('VERIF_PREVENUS').lignes[0].join() === 'CLE,LE,PAR');
  V('relu à la lecture suivante', !!(b.points().prevenus || {})[cle]);
  b.cocher(cle, true);
  V('cocher deux fois ne double pas la ligne', b.cl.getSheetByName('VERIF_PREVENUS').lignes.length === 2, b.cl.getSheetByName('VERIF_PREVENUS').lignes.length);
  b.cocher(cle, false);
  V('décocher : la coche disparaît', !(b.points().prevenus || {})[cle]);
  b.cocher(cle, true);
  b.poser('ZORRO', '2027-03-02', '');
  const sh = b.cl.getSheetByName('INDISPOS_2027'), d = sh.getDataRange().getValues();
  sh.getRange(d.findIndex(l => l[0] === 'ZORRO') + 1, Math.round((new Date('2027-03-02T12:00:00') - new Date(2027, 0, 1, 12)) / 86400000) + 2).setValue('');
  const r = b.points();
  V('point corrigé : il disparaît, et sa coche avec lui', !cles(r).includes(cle) && !(r.prevenus || {})[cle], r);
  V('une clé inconnue est refusée', b.cocher('nimporte|quoi', true).success === false);
  const mar = { role: 'mar', id: 'ZORRO' };
  V('un MAR ne lit pas les points', b.points(mar).success === false);
  V('un MAR ne coche pas', b.cocher(cle, true, mar).success === false);
}

console.log('\n═══ SE · le seuil vient de l\'onglet SEUILS du classeur ═══');
{
  const cases = [['ZORRO', '2027-03-03', 'TP'], ['P01', '2027-03-03', 'V'], ['P02', '2027-03-03', 'V']];   // 12 postables s'il est absent
  const def = monde({ cases }), bas = monde({ cases, seuils: [['SEUIL_PRESENCE_ALERTE', 12, ''], ['SEUIL_PRESENCE_CONFORT', 14, '']] });
  const haut = monde({ cases: [['ZORRO', '2027-03-10', 'TP'], ['P01', '2027-03-10', 'V']], seuils: [['SEUIL_PRESENCE_ALERTE', 14, ''], ['SEUIL_PRESENCE_CONFORT', 16, '']] });
  V('sans onglet SEUILS : 13 par défaut, 12 postables signalé', cles(def.points()).includes('tendu|ZORRO|2027-03-03'));
  V('onglet SEUILS à 12 : 12 postables n\'est plus tendu', !cles(bas.points()).includes('tendu|ZORRO|2027-03-03'), cles(bas.points()).filter(c => /^tendu/.test(c)));
  V('onglet SEUILS à 14 : 13 postables devient tendu', cles(haut.points()).includes('tendu|ZORRO|2027-03-10'));
  V('le seuil lu est renvoyé à l\'écran', JSON.stringify(bas.points().seuils) === '{"alerte":12,"confort":14}', bas.points().seuils);
  const absurde = monde({ seuils: [['SEUIL_PRESENCE_ALERTE', 13, ''], ['SEUIL_PRESENCE_CONFORT', 10, '']] });
  V('un confort sous l\'alerte est corrigé (alerte + 2)', vm.runInContext('JSON.stringify(seuilsPresence_())', absurde.ctx) === '{"alerte":13,"confort":15}');
  /* Les autres usages du seuil : une seule source. */
  const gen = extraireFonction('../gas/generateur_gardes.gs', '_rPresents') + require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'generateur_gardes.gs'), 'utf8').match(/const R_PLANCHER\s*=[^\n]*/)[0];
  /* (20/11/2026) les récupérations ne se posent que sur un jour qui reste vert : le seuil de confort. */
  V('placement des récups (génération) : seuilsPresence_().confort (jour vert)', /seuilsPresence_\(\)\.confort/.test(gen) && !/seuilsPresence_\(\)\.alerte/.test(gen), gen.slice(-160));
  const ech = require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'echanges.gs'), 'utf8');
  V('placement des récups (échanges) : seuilsPresence_().confort (jour vert)', /const plancher = \(typeof seuilsPresence_ === 'function'\) \? seuilsPresence_\(\)\.confort : RECUP_PLANCHER_REPLI;/.test(ech));
  const adm = require('fs').readFileSync(require('path').join(__dirname, '..', 'admin.html'), 'utf8');
  V('bande de présence de l\'admin : le MAR hors effectif n\'est pas compté', /m\.horsEffectif/.test(adm));
}

console.log('\n═══ H18 · les 18 h ═══');
{
  const b = monde({ cases: [['P05', '2027-03-04', '18'], ['P05', '2027-03-05', 'V'], ['P06', '2027-03-05', '18'], ['P06', '2027-03-06', 'G'], ['P07', '2027-03-12', '18']] });
  const r = b.points(), c = cles(r);
  V('18 h la veille de vacances : orange', r.points.some(p => p.cle === 'h18veille|P05|2027-03-04' && p.niv === 'orange'), c.filter(x => /^h18/.test(x)));
  V('18 h du vendredi avec garde le samedi : rien', !c.includes('h18ven|P06|2027-03-05'));
  V('18 h du vendredi sans garde le samedi : pour information', r.points.some(p => p.cle === 'h18ven|P07|2027-03-12' && p.niv === 'info'));
  V('jour ouvré sans 18 h : rouge, pour l\'équipe', r.points.some(p => p.cle === 'sans18|EQUIPE|2027-03-01' && p.niv === 'rouge' && p.init === 'Équipe'));
  V('jour ouvré avec son 18 h : rien', !c.includes('sans18|EQUIPE|2027-03-04'));
  V('samedi sans 18 h : rien (pas un jour ouvré)', !c.includes('sans18|EQUIPE|2027-03-06'));
}
{
  /* (25/11/2026) V de week-end et de férié retirés du planning : la veille = le dernier jour ouvré. */
  const b = monde({ cases: [['P05', '2027-03-12', '18'], ['P05', '2027-03-15', 'V'],          // vendredi 18 h, vacances dès le lundi, week-end vide
    ['P06', '2027-05-05', '18'], ['P06', '2027-05-07', 'V'],                                 // mercredi 18 h, jeudi 06/05 férié vide, V le vendredi
    ['P07', '2027-03-19', '18'], ['P07', '2027-03-23', 'V']] });                             // vendredi 18 h, lundi libre, V le mardi : rien
  const r = b.points(), c = cles(r), pt = k => r.points.find(p => p.cle === k);
  V('18 h du vendredi, vacances dès le lundi (week-end sans V) : orange', pt('h18veille|P05|2027-03-12') && pt('h18veille|P05|2027-03-12').niv === 'orange' && /dès le 15\/03/.test(pt('h18veille|P05|2027-03-12').texte), c.filter(x => /^h18veille/.test(x)));
  V('18 h la veille d\'un férié, vacances le jour ouvré suivant : orange', c.includes('h18veille|P06|2027-05-05'));
  V('un jour ouvré libre entre le 18 h et les vacances : rien', !c.includes('h18veille|P07|2027-03-19'));
}

console.log('\n═══ RC · les récupérations ═══');
{
  const b = monde({ cases: [
    ['P08', '2027-03-06', 'G'], ['P08', '2027-03-07', 'RG'], ['P08', '2027-03-02', 'R'], ['P01', '2027-03-02', 'V'], ['P02', '2027-03-02', 'V'], ['P03', '2027-03-02', 'V'],   // R un jour à 11
    ['P09', '2027-03-13', 'G'], ['P09', '2027-03-14', 'RG'], ['P09', '2027-04-06', 'R'],   // R un jour ordinaire, même en vacances scolaires
    ['P10', '2027-03-20', 'G'], ['P10', '2027-03-21', 'RG'] ],                              // samedi sans récup
    /* (20/11/2026) le petit monde n'a que 15 postables : seuils abaissés pour qu'un jour ordinaire (14) reste vert */
    seuils: [['SEUIL_PRESENCE_ALERTE', 11, ''], ['SEUIL_PRESENCE_CONFORT', 13, '']] });
  const r = b.points(), pt = cle => r.points.find(p => p.cle === cle);
  V('récup un jour non vert : orange, avec le compte', pt('rtendu|P08|2027-03-02') && /11 MAR postables/.test(pt('rtendu|P08|2027-03-02').texte), cles(r).filter(x => /^r/.test(x)));
  V('(20/11/2026) récup signalée dès qu\'un jour n\'est pas vert (seuil de confort, comme la règle de pose)', /n < S\.confort\) ajouter\('recups', 'rtendu'/.test(extraireFonction('../gas/gardes.gs', 'computePointsVerif')));
  V('récup un jour ordinaire : rien, vacances scolaires ou non', !cles(r).some(x => /\|P09\|/.test(x) && /^r/.test(x)));
  V('samedi tenu sans récup : signalé', pt('recart|P10|2027') && /1 récupération de samedi due/.test(pt('recart|P10|2027').texte), pt('recart|P10|2027'));
  V('samedi tenu avec sa récup : rien', !pt('recart|P08|2027') && !pt('recart|P09|2027'));
  V('aucune règle « vacances scolaires » dans les contrôles', !/PERIODES_VAC[\s\S]{0,400}rtendu|vacsc[\s\S]{0,200}ajouter/.test(extraireFonction('../gas/gardes.gs', 'computePointsVerif')));
}

console.log('\n═══ GA · les gardes ═══');
{
  const b = monde({ rea1: [[14, new Date(2027, 3, 5), new Date(2027, 3, 9), 'RE', 'Q1']], cases: [
    ['P01', '2027-03-09', 'G'], ['P02', '2027-03-09', 'G2'], ['P01', '2027-03-10', 'RG'], ['P02', '2027-03-10', 'RG'],   // nuit complète
    ['P03', '2027-03-11', 'G'], ['P03', '2027-03-12', '18'],                                                             // pas de repos
    ['P04', '2027-05-03', 'G'], ['P04', '2027-05-04', 'RG'], ['P04', '2027-05-05', 'G'], ['P04', '2027-05-06', 'RG'],
    ['P04', '2027-05-07', 'G'], ['P04', '2027-05-08', 'RG'], ['P04', '2027-05-09', 'G'], ['P04', '2027-05-10', 'RG'],   // 4 en 7 jours
    ['REA', '2027-04-07', 'G'], ['REA', '2027-04-08', 'RG'], ['REA', '2027-04-04', 'G2'], ['REA', '2027-04-05', 'RG'] ] });
  const r = b.points(), c = cles(r), pt = cle => r.points.find(p => p.cle === cle);
  V('nuit avec un G et un G2 : rien', !c.includes('nuit|EQUIPE|2027-03-09'));
  V('nuit sans G2 : rouge', pt('nuit|EQUIPE|2027-03-11') && pt('nuit|EQUIPE|2027-03-11').niv === 'rouge' && /1 G et 0 G2/.test(pt('nuit|EQUIPE|2027-03-11').texte));
  V('garde suivie d\'un 18 h au lieu du repos : orange', pt('rg|P03|2027-03-11') && /« 18 »/.test(pt('rg|P03|2027-03-11').texte));
  V('garde suivie de son repos : rien', !c.includes('rg|P01|2027-03-09'));
  V('4 gardes en 7 jours : orange', pt('densite|P04|2027-05-03') && pt('densite|P04|2027-05-03').niv === 'orange');
  V('garde le mercredi de sa semaine Réa 1 : rouge', pt('rea1g|REA|2027-04-07') && pt('rea1g|REA|2027-04-07').niv === 'rouge');
  V('garde le dimanche veille de sa semaine Réa 1 : rouge', pt('rea1g|REA|2027-04-04') && /veille/.test(pt('rea1g|REA|2027-04-04').texte));
  V('ce qui est en ordre est listé par famille', Array.isArray(r.oks.h18) || Array.isArray(r.oks.tp), Object.keys(r.oks));
}

console.log('\n═══ CO · indispos et planning ne sont plus comparés (28/11/2026) ═══');
/* Décision du responsable : le contrôle était faux par construction. Les indisponibilités
   servent à générer les gardes puis sont figées ; le planning vit toute l'année. DÉFAUT VU
   en rejouant une pose de vacances : chaque jour posé par un MAR allumait « Planning : « V »,
   absent des indispos » chez le comité. */
{
  const b = monde({ indispos: [['P05', '2027-06-01', 'VAC'], ['P06', '2027-06-02', 'VAC']], cases: [['P06', '2027-06-02', 'G'], ['P06', '2027-06-03', 'RG'], ['P07', '2027-06-08', 'V'], ['P08', '2027-06-09', 'F']] });
  const r = b.points(), c = cles(r);
  V('un jour de vacances posé au planning, absent des indispos (pose libre) : rien', !c.some(x => /\|P07\|2027-06-08/.test(x)), c.filter(x => /P07/.test(x)));
  V('une formation posée au planning, absente des indispos : rien', !c.some(x => /\|P08\|2027-06-09/.test(x)));
  V('des vacances aux indispos, case vide au planning (jour retiré depuis) : rien', !c.some(x => /\|P05\|2027-06-01/.test(x)));
  V('aucun point de cette famille, nulle part', !c.some(x => /^concord\|/.test(x)), c.filter(x => /^concord/.test(x)));
  V('la ligne « Indispos et planning concordent » n\'est plus annoncée', !JSON.stringify(r.oks || {}).includes('concordent'));
  V('les deux autres contrôles des congés restent', /au-delà de son droit de vacances/.test(JSON.stringify(r.oks || {})) && /hors période de contrat/.test(JSON.stringify(r.oks || {})), r.oks && r.oks.conges);
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'gas', 'gardes.gs'), 'utf8');
  V('le serveur ne fabrique plus ce point', !/ajouter\('conges', 'concord'/.test(src) && !/ok\('conges', \['concord'\]/.test(src));
  let av = null; try { av = require('child_process').execSync('git show 86d446d:gas/gardes.gs', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
  if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
  else V('contre-preuve : la version d\'avant signalait « Planning : « V », absent des indispos »', /'Planning : « ' \+ gv \+ ' », absent des indispos\.'/.test(av) && /ok\('conges', \['concord'\], 'Indispos et planning concordent'\)/.test(av));
}

console.log('\n═══ GI · « de garde un jour posé en indispo » n\'est plus signalé (29/11/2026) ═══');
/* Décision du responsable : « les indispos, c'est terminé une fois les gardes publiées ». */
{
  const b = monde({ indispos: [['P06', '2027-06-02', 'INDISPO']], cases: [['P06', '2027-06-02', 'G'], ['P06', '2027-06-03', 'RG']] });
  const r = b.points(), c = cles(r);
  V('une garde sur un jour déclaré en indispo : aucun point', !c.some(x => /^indispo\|/.test(x)) && !c.some(x => /\|P06\|2027-06-02/.test(x) && /indispo/.test(x)), c.filter(x => /P06/.test(x)));
  V('la ligne « Aucune garde posée sur une indispo » n\'est plus annoncée', !/posée sur une indispo/.test(JSON.stringify(r.oks || {})));
  V('les autres contrôles des gardes restent', /suivie de son repos/.test(JSON.stringify(r.oks || {})) && /Jamais 4 gardes en 7 jours/.test(JSON.stringify(r.oks || {})), r.oks && r.oks.gardes);
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'gas', 'gardes.gs'), 'utf8');
  const corps = src.slice(src.indexOf('function computePointsVerif'), src.indexOf("const RANG = { rouge: 0, orange: 1, info: 2 };"));
  V('le serveur ne fabrique plus ce point', !/ajouter\('gardes', 'indispo'/.test(src) && !/ok\('gardes', \['indispo'\]/.test(src));
  V('les contrôles ne lisent plus l\'onglet des indisponibilités', corps.length > 500 && !/getSheetByName\('INDISPOS_' \+ year\)/.test(corps), corps.length);
  let av = null; try { av = require('child_process').execSync('git show 13c82a2:gas/gardes.gs', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
  if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
  else V('contre-preuve : la version d\'avant signalait « De garde un jour posé en indispo »', /ajouter\('gardes', 'indispo', 'info'/.test(av));
}

console.log('\n═══ PS · la présence jour par jour (heatmap de l\'onglet Contrôles, 18/11/2026) ═══');
{
  const b = monde({ cases: [
    ['P01', '2027-03-02', 'V'], ['P02', '2027-03-02', 'V'], ['P03', '2027-03-02', 'RG'], ['P04', '2027-03-02', 'R'],
    ['ZORRO', '2027-03-02', 'TP'], ['P05', '2027-03-02', 'F'], ['P06', '2027-03-02', 'G'] ] });
  const r = b.points(), P = r.presence || {}, j = P['2027-03-02'] || {};
  const nAb = x => Object.keys(x.ab || {}).reduce((t, k) => t + x.ab[k].length, 0);
  V('la présence arrive avec les contrôles, un jour par jour ouvré', Object.keys(P).length > 240 && Object.keys(P).length < 262, Object.keys(P).length);
  V('postables = le compte de la pose des TP, tel quel (mardi 02/03 : 15 − 6 = 9)', j.p === b.presents('2027-03-02') && j.p === 9, j);
  V('postables + absents = effectif hors chef, tous les jours (jamais un MAR perdu ou compté deux fois)', Object.keys(P).every(ds => P[ds].p + nAb(P[ds]) === 15), Object.keys(P).filter(ds => P[ds].p + nAb(P[ds]) !== 15).slice(0, 3));
  V('chaque motif à sa place : vacances, repos de garde, récup, temps partiel, formation', (j.ab['Vacances'] || []).join() === 'Q1,Q2' && (j.ab['Repos de garde'] || []).join() === 'Q3'
    && (j.ab['Récup'] || []).join() === 'Q4' && (j.ab['Temps partiel'] || []).join() === 'ZO' && (j.ab['Formation'] || []).join() === 'Q5', j.ab);
  V('une garde du jour reste postable (G compté présent)', !Object.keys(j.ab).some(k => j.ab[k].includes('Q6')));
  V('rg = les repos de garde du jour (total avec RG = 10)', j.rg === 1 && j.p + j.rg === 10, j);
  V('le chef hors effectif n\'apparaît nulle part', Object.keys(P).every(ds => !Object.keys(P[ds].ab).some(k => P[ds].ab[k].includes('CH'))));
  V('jour fixe de temps partiel : motif « Temps partiel » (jeudi)', ((P['2027-03-04'] || {}).ab || {})['Temps partiel'] && P['2027-03-04'].ab['Temps partiel'].includes('FX'), (P['2027-03-04'] || {}).ab);
  V('ni week-end ni férié dans la présence ; le férié est envoyé à part', !P['2027-03-06'] && !P['2027-11-01'] && (r.feries || []).includes('2027-11-01'), r.feries);
}

console.log('\n═══ HC · un MAR hors contrat n\'encombre pas la heatmap (26/11/2026) ═══');
{
  /* Défaut constaté en production : après la fin de contrat d'un MAR, chaque jour
     de la heatmap affichait « Hors contrat · 1 » — inutile, il n'est pas compté. */
  const b = monde({ fins: [['P11', '2027-07-01']] });
  const P = b.points().presence || {}, nAb = x => Object.keys(x.ab || {}).reduce((t, k) => t + x.ab[k].length, 0);
  V('aucun jour ne liste « Hors contrat » parmi les absents', Object.keys(P).every(ds => !(P[ds].ab || {})['Hors contrat']), Object.keys(P).filter(ds => (P[ds].ab || {})['Hors contrat']).slice(0, 3));
  V('le MAR parti n\'apparaît nulle part après son départ (mardi 06/07)', !Object.keys(P['2027-07-06'].ab).some(k => P['2027-07-06'].ab[k].includes('Q11')), P['2027-07-06'].ab);
  V('postables inchangés : 15 avant le départ (mardi 29/06), 14 après (mardi 06/07)', P['2027-06-29'].p === 15 && P['2027-07-06'].p === 14, [P['2027-06-29'].p, P['2027-07-06'].p]);
  V('postables + absents = effectif sous contrat (15 avant, 14 après)', nAb(P['2027-06-29']) + P['2027-06-29'].p === 15 && nAb(P['2027-07-06']) + P['2027-07-06'].p === 14);
}

console.log('\n═══ GF · une fois l\'année générée, GARDES fait foi (24/11/2026) ═══');
{
  /* Défaut de production : en 2026, les absences n'existaient que dans GARDES_2026
     (INDISPOS_2026 ne portait que des INDISPO) — la heatmap était toute verte. */
  const b = monde({ indispos: [['P07', '2027-06-01', 'VAC']] });   // vestige : dans INDISPOS seulement
  V('une absence restée dans INDISPOS seulement ne compte plus (mardi 01/06 : 15)', b.presents('2027-06-01') === 15, b.presents('2027-06-01'));
  [['P01', 'A'], ['P02', 'CL'], ['P03', 'CP'], ['P04', 'V'], ['P05', 'F']].forEach(([id, c]) => b.poser(id, '2027-06-08', c));
  V('A, CL, CP, V, F écrits dans GARDES seulement : 5 absents (mardi 08/06 : 10)', b.presents('2027-06-08') === 10, b.presents('2027-06-08'));
  [['P01', 'VM'], ['P02', 'VA'], ['P03', 'E'], ['P04', 'I'], ['P05', 'B']].forEach(([id, c]) => b.poser(id, '2027-06-15', c));
  V('VM, VA et tout autre code (E, I, B) : présents (mardi 15/06 : 15)', b.presents('2027-06-15') === 15, b.presents('2027-06-15'));
  const j = (b.points().presence || {})['2027-06-08'] || {};
  V('heatmap : chaque absence lue dans GARDES a son motif', (j.ab || {})['Absent'] + '' === 'Q1' && (j.ab || {})['Congé long'] + '' === 'Q2'
    && (j.ab || {})['Congé'] + '' === 'Q3' && (j.ab || {})['Vacances'] + '' === 'Q4' && (j.ab || {})['Formation'] + '' === 'Q5' && j.p === 10, j);
  V('les jours de l\'année sont ceux du planning (04/01/2027 → 364 jours)',
    vm.runInContext("(function(){ const M = _tpMondePresence_(2027); return M.datesValides.has('2027-01-04') && M.datesValides.size === 364; })()", b.ctx));
  b.cl.deleteSheet(b.cl.getSheetByName('GARDES_2027'));
  V('contre-épreuve : année pas encore générée (sans GARDES), INDISPOS est lu (01/06 : 14)', b.presents('2027-06-01') === 14, b.presents('2027-06-01'));
}

console.log('\n═══ PL · placements à revoir : ce qui a changé après le placement du comité (18/12/2026) ═══');
{
  /* Mardi 09/03/2027 et jeudi 13/05/2027 (dix semaines plus loin). Volants du mois : P08 à P11. */
  const J = '2027-03-09', LOIN = '2027-05-13', VOL = ['P08', 'P09', 'P10', 'P11'];
  const plac = [[J, 'P01', 'VIS', 'VIS', ''], [J, 'P02', 'END', 'CS-END', ''], [J, 'P03', 'ORL', 'ORL', ''], [J, 'P04', 'VIS', 'VIS', ''], [J, 'P05', 'VIS', 'VIS', ''],
    [J, 'P06', 'END', 'END', ''], [J, 'P07', 'ORL', 'VIS', ''], [J, 'P08', 'VIS', 'VIS', ''], [J, 'P09', 'END', 'END', ''], [J, 'P10', 'ORL', 'ORL', ''],
    [LOIN, 'P02', 'END', 'CS-END', ''], ['2027-01-05', 'P01', 'VIS', 'VIS', '']];
  const b = monde({ aujourdhui: '2027-03-01', placements: plac, volants: VOL,
    cases: [['P01', J, 'V'], ['P02', J, 'V'], ['P03', J, 'RG'], ['P04', J, 'TP'], ['P05', J, 'R'], ['P06', J, 'VM'], ['P07', J, 'VA'],
            ['P02', LOIN, 'V'], ['P01', '2027-01-05', 'V'], ['P08', '2027-03-10', 'V']] });
  const r = b.points(), pl = (r.points || []).filter(x => x.fam === 'placements'), de = (id, ds) => pl.filter(x => x.id === id && x.date === (ds || J));
  V('placé au viscéral, puis en vacances : signalé', de('P01').length === 1 && de('P01')[0].code === 'plabs' && /Placé « Viscéral », mais en vacances\./.test(de('P01')[0].texte), de('P01'));
  V('il tenait une consultation : c\'est elle qui est signalée, « sans médecin »', de('P02').length === 1 && de('P02')[0].code === 'plcs'
    && /Consultation « Endoscopies » de l'après-midi sans médecin : il la tient, mais il est en vacances\./.test(de('P02')[0].texte), de('P02'));
  V('repos de garde (garde prise à la bourse) : signalé', de('P03').length === 1 && /mais en repos de garde\./.test(de('P03')[0].texte), de('P03'));
  V('temps partiel posé après le placement : signalé comme une absence (choix A)', de('P04').length === 1 && /mais en temps partiel\./.test(de('P04')[0].texte), de('P04'));
  V('récupération déplacée sur un jour placé : signalée comme une absence (choix A)', de('P05').length === 1 && /mais en récupération\./.test(de('P05')[0].texte), de('P05'));
  V('vacances du matin : seule la case du matin compte', de('P06').length === 1 && /Placé « Endoscopies » le matin, mais en vacances le matin\./.test(de('P06')[0].texte), de('P06'));
  V('vacances de l\'après-midi : seule la case de l\'après-midi compte', de('P07').length === 1 && /Placé « Viscéral » l'après-midi, mais en vacances l'après-midi\./.test(de('P07')[0].texte), de('P07'));
  V('horizon maximal : la consultation du 13 mai, dix semaines plus loin, est déjà signalée', de('P02', LOIN).length === 1 && de('P02', LOIN)[0].code === 'plcs', de('P02', LOIN));
  V('un jour passé n\'est pas signalé', !de('P01', '2027-01-05').length);
  V('un MAR présent et placé n\'est pas signalé', !de('P08').length && !de('P09').length && !de('P10').length, pl.filter(x => /P08|P09|P10/.test(x.id)));
  V('volant présent sans poste alors que les trois autres volants sont placés : signalé', de('P11').length === 1 && de('P11')[0].code === 'plsans'
    && /Présent sans poste : les autres volants du jour sont placés\./.test(de('P11')[0].texte), de('P11'));
  V('un jour que le comité n\'a pas encore placé : aucun volant réclamé', !pl.some(x => x.code === 'plsans' && x.date !== J), pl.filter(x => x.code === 'plsans'));
  V('aucun point n\'est bloquant : tout est « à signaler », au même rang', pl.length === 9 && pl.every(x => x.niv === 'orange'), pl.map(x => x.niv + ' ' + x.cle));
  V('la clé d\'un point se coche « Prévenu » comme les autres', b.cocher('plcs|P02|' + LOIN, true).success === true && !!b.points().prevenus['plcs|P02|' + LOIN]);
  /* le point disparaît dès que la cause disparaît */
  b.poser('P01', J, '');
  V('vacances retirées : le point disparaît tout seul', !(b.points().points || []).some(x => x.cle === 'plabs|P01|' + J));
  const sh = b.cl.getSheetByName('PLANNING_OVERRIDES'), d = sh.getDataRange().getValues();
  sh.getRange(d.findIndex(l => l[0] === LOIN && l[1] === 'P02') + 1, 4).setValue('');
  V('consultation retirée au MAR absent : il reste « placé mais absent », plus « sans médecin »', (() => { const q = (b.points().points || []).filter(x => x.id === 'P02' && x.date === LOIN);
    return q.length === 1 && q[0].code === 'plabs'; })());
  /* rien à dire sans placement */
  const vide = monde({ aujourdhui: '2027-03-01', volants: VOL, cases: [['P01', J, 'V']] }).points();
  V('aucun placement enregistré : aucun point, trois lignes « en ordre »', !(vide.points || []).some(x => x.fam === 'placements') && ((vide.oks || {}).placements || []).length === 3, (vide.oks || {}).placements);
  const sansAff = monde({ aujourdhui: '2027-03-01', placements: plac, cases: [['P01', J, 'V']] }).points();
  V('sans onglet des secteurs du mois : les placés-absents restent signalés, aucun volant inventé', (sansAff.points || []).some(x => x.cle === 'plabs|P01|' + J) && !(sansAff.points || []).some(x => x.code === 'plsans'));
  /* (19/12/2026) DÉFAUT DE PRODUCTION — un volant habilité à la DVI, posté matin (par le planning, sans placement) et après-midi
     (par le comité), était signalé « présent sans poste le matin ». J est un mardi. */
  { const base = [[J, 'P08', 'VIS', 'VIS', ''], [J, 'P09', 'END', 'END', ''], [J, 'P10', 'ORL', 'ORL', '']];
    const sansPoste = (o) => (monde(Object.assign({ aujourdhui: '2027-03-01', volants: VOL }, o)).points().points || []).filter(x => x.code === 'plsans');
    let q = sansPoste({ placements: base.concat([[J, 'P11', '', 'DVI', '']]), dvi: 'P11' });
    V('DVI : le volant habilité, DVI l\'après-midi par le comité et le matin par le planning, n\'est plus signalé', q.length === 0, q);
    q = sansPoste({ placements: base.concat([[J, 'P11', '', 'DVI', '']]) });
    V('DVI contre-épreuve — le même, sans habilitation : « sans poste le matin » reste signalé', q.length === 1 && q[0].id === 'P11' && /Présent sans poste le matin/.test(q[0].texte), q);
    q = sansPoste({ placements: base, dvi: 'P11' });
    V('DVI : le matin seul est couvert — rien l\'après-midi, il est signalé « l\'après-midi »', q.length === 1 && /Présent sans poste l'après-midi/.test(q[0].texte), q);
    q = sansPoste({ placements: base, dvi: 'P02, P11' });
    V('DVI : la pose va au premier habilité présent dans l\'ordre de l\'équipe — le second reste signalé toute la journée', q.length === 1 && q[0].id === 'P11' && /Présent sans poste : /.test(q[0].texte), q);
    q = sansPoste({ placements: base, dvi: 'P02, P11', cases: [['P02', J, 'V']] });
    V('DVI : le premier habilité est en vacances — la pose revient au second, couvert le matin', q.length === 1 && /Présent sans poste l'après-midi/.test(q[0].texte), q);
    q = sansPoste({ placements: base, dvi: 'P02, P11', cases: [['P02', J, 'G']] });
    V('DVI : un habilité de garde ce jour-là reste présent pour le planning — il garde la pose', q.length === 1 && /Présent sans poste : /.test(q[0].texte), q);
    const MER = '2027-03-10';
    q = sansPoste({ placements: [[MER, 'P08', 'VIS', 'VIS', ''], [MER, 'P09', 'END', 'END', ''], [MER, 'P10', 'ORL', 'ORL', '']], dvi: 'P11' });
    V('DVI : un mercredi, aucune pose — l\'habilité sans poste est signalé toute la journée', q.length === 1 && q[0].date === MER && /Présent sans poste : /.test(q[0].texte), q);
    V('DVI : la règle est celle du planning (même liste, mêmes codes d\'absence)', (() => { const g = require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'gardes.gs'), 'utf8'), f = g.slice(g.indexOf('function _verifPlaDviAuto_'));
      return /_dviHabilites_\(\)/.test(f.slice(0, 1200)) && /ABSENT_CODES\.has/.test(f.slice(0, 1200)) && /getDoctorsFromMedecins\(\)/.test(f.slice(0, 1200)); })());
    V('DVI contre-preuve : la version d\'avant ne connaissait pas la pose du mardi matin', (() => { let av = null;
      try { av = require('child_process').execSync('git show 4c9a7dd:gas/gardes.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
      return !!av && !/_verifPlaDviAuto_/.test(av); })()); }
  V('contre-preuve : la version d\'avant ne signalait aucun placement', (() => { let av = null;
    try { av = require('child_process').execSync('git show bd77ad7:gas/gardes.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
    return !!av && !/_verifPlacements_|'placements'/.test(av); })());
}

console.log('\n═══ RT · le routeur et l\'écran ═══');
{
  const ind = require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'Indispos.gs'), 'utf8');
  V('getPointsVerif déclarée au routeur, réservée au comité', /"getPointsVerif"\s*:\s*\{\s*role:\s*'admin'\s*,\s*fn:\s*_act_getPointsVerif\s*\}/.test(ind));
  V('marquerPrevenu déclarée au routeur, réservée au comité', /"marquerPrevenu"\s*:\s*\{\s*role:\s*'admin'\s*,\s*fn:\s*_act_marquerPrevenu\s*\}/.test(ind));
  const adm = require('fs').readFileSync(require('path').join(__dirname, '..', 'admin.html'), 'utf8');
  V('admin : un onglet Contrôles, avec sa pastille', /id="tab-controles"[^\n]*id="pastilleCtl"/.test(adm) && /id="panel-controles"/.test(adm));
  V('admin : chargé à l\'ouverture de l\'onglet, pas à l\'ouverture de la page', /name==='controles'\) \{ chargerControles\(/.test(adm)
    && !/async function initDashboard\(\)[\s\S]*?\n\}/.exec(adm)[0].includes('chargerControles'));
  V('admin : l\'ancien bandeau de l\'onglet Statuts est retiré', !/verifStatuts|pastilleVerif/.test(adm));
  V('« Prévenu » accepte les clés de toutes les familles', /\[a-z0-9\]\+\\\|/.test(extraireFonction('../gas/gardes.gs', '_act_marquerPrevenu')));
}

/* L'écran, exécuté : le vrai admin.html dans un navigateur simulé. */
(async () => {
  console.log('\n═══ EC · l\'onglet Contrôles, dessiné ═══');
  const { JSDOM, VirtualConsole } = require('jsdom');
  const fs = require('fs'), path = require('path');
  const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const vc = new VirtualConsole();
  const erreurs = []; vc.on('jsdomError', e => erreurs.push(String(e && e.message)));
  const dom = new JSDOM(lire('admin.html'), { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
    beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.Element.prototype.scrollIntoView = function () {}; w.scrollTo = () => {};
      w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
      ['partage/portail.js', 'partage/rendu_equite.js', 'partage/dispo_jour.js', 'version.js'].forEach(f => { try { w.eval(lire(f)); } catch (e) {} }); } });
  const w = dom.window, D = w.document;
  await new Promise(r => setTimeout(r, 300));
  const appels = [];
  w.__appels = appels;
  w.__reponse = { success: true, genere: true, seuils: { alerte: 13, confort: 15 }, prevenus: {}, vacsc: [['2027-07-03', '2027-09-01']], feries: ['2027-11-01'],
    presence: { '2027-03-02': { p: 11, rg: 2, ab: { 'Vacances': ['Q1', 'Q2'], 'Repos de garde': ['Q3', 'Q4'] } }, '2027-03-03': { p: 12, rg: 2, ab: { 'Vacances': ['Q1'] } },
      '2027-03-04': { p: 16, rg: 0, ab: {} }, '2027-07-16': { p: 14, rg: 2, ab: { 'Vacances': ['Q7'] } } }, oks: { gardes: ['Chaque nuit à venir a un G et un G2 (300)'], h18: ['Un 18 h chaque jour ouvré à venir (200)'] }, points: [
    { cle:'rea|REA|2027-04-06', fam:'rea1', code:'rea', niv:'rouge', id:'REA', init:'RE', date:'2027-04-06', texte:'Temps partiel posé dans sa semaine Réa 1 (05/04 → 09/04).' },
    { cle:'tendu|ZORRO|2027-03-02', fam:'tp', code:'tendu', niv:'orange', id:'ZORRO', init:'ZO', date:'2027-03-02', texte:"11 MAR postables (hors CH) s'il est absent." },
    { cle:'tpdem|ZORRO|2027-07-16', fam:'tp', code:'tpdem', niv:'info', id:'ZORRO', init:'ZO', date:'2027-07-16', texte:'Demande de temps partiel en attente de réponse du comité (à valider dans la tuile Temps partiel).' },
    { cle:'vac|VACX|2027', fam:'conges', code:'vac', niv:'orange', id:'VACX', init:'VX', date:null, texte:'31 jours de vacances posés en 2027 pour un droit de 30 jours (90 %) : 1 de trop.' },
    { cle:'rtendu|P08|2027-03-02', fam:'recups', code:'rtendu', niv:'orange', id:'P08', init:'Q8', date:'2027-03-02', texte:'Récupération un jour tendu : 11 MAR postables (hors CH).' } ] };
  w.eval(`ADMIN_YEAR = 2027; api = async function(p){ window.__appels.push(p); return p.action==='marquerPrevenu' ? {success:true, prevenu:{le:'2027-01-02', par:'ADMIN'}} : window.__reponse; };`);
  V('rien n\'est demandé au serveur à l\'ouverture de la page', !appels.some(a => a.action === 'getPointsVerif'));
  /* (19/12/2026) « D'ici 14 jours » se compte depuis aujourd'hui : le banc fixe le jour (20 février 2027 → jusqu'au 6 mars). */
  w.eval("_ctlAuj = function(){ return '2027-02-20'; }; showTab('controles')");
  await new Promise(r => setTimeout(r, 80));
  const el = D.getElementById('ctlContenu'), past = D.getElementById('pastilleCtl');
  V('ouvrir l\'onglet charge les contrôles de l\'année', appels.filter(a => a.action === 'getPointsVerif' && a.year === 2027).length === 1, appels);
  const plat = () => D.getElementById('ctlContenu').textContent.replace(/\s+/g, ' ');
  /* (19/12/2026) ÉCRAN RÉORGANISÉ — présence, ligne de chiffres, cartes de famille, deux listes */
  V('le total : 4 points à traiter (l\'information n\'est pas comptée)', /4\s*points à traiter/.test(plat()), plat().slice(0, 200));
  V('la ligne de chiffres : 2 d\'ici 14 jours, 2 ensuite, 0 prévenu sur 4', /2 d'ici 14 jours/.test(plat()) && /2 ensuite/.test(plat()) && /0 prévenu sur 4/.test(plat()), plat().slice(0, 300));
  V('la présence des MAR est en première ligne, avant la ligne de chiffres', el.querySelector('.nx').firstElementChild.classList.contains('bx-pres')
    && el.querySelector('.nx').children[1].classList.contains('nx-bandeau'));
  V('l\'ancien bandeau noir et les tuiles dessinées ont disparu', !el.querySelector('.bx-hero, .bx-rea, .bx-vac, .bx-rec, .bx-h18, .bx-gar, .bx-prev, .bx-grille'));
  V('pastille de l\'onglet : 4, rouge car un point bloquant', past.style.display !== 'none' && past.textContent === '4' && /217, 45, 32|#D92D20/i.test(past.style.background), past.style.background);
  { const cartes = [...el.querySelectorAll('.nx-fam .nx-c')];
    V('une carte par famille qui a des points, dans l\'ordre (Réa 1, Temps partiel, Vacances, Récupérations)', cartes.map(c => c.querySelector('.nx-c-hd span').textContent).join() === 'Semaines Réa 1,Temps partiel,Vacances,Récupérations', cartes.length);
    V('toutes les cartes ont le même dessin : douze barres, une par mois', cartes.length === 4 && cartes.every(c => c.querySelectorAll('.nx-c-bars i').length === 12));
    const hautes = c => [...c.querySelectorAll('.nx-c-bars i')].map((b, m) => b.classList.contains('p') ? m : -1).filter(m => m >= 0).join();
    V('la barre levée est celle du mois du point (Réa 1 en avril, temps partiel en mars, vacances sans date : aucune)', hautes(cartes[0]) === '3' && hautes(cartes[1]) === '2' && hautes(cartes[2]) === '', cartes.map(hautes));
    V('le chiffre de la carte : les points à traiter de la famille', cartes.map(c => c.querySelector('.nx-c-hd b').textContent).join() === '1,1,1,1'); }
  { const pastilles = [...el.querySelectorAll('.nx-ok .nx-okb')].map(b => b.textContent);
    V('une famille sans point n\'a plus de tuile : une pastille « En ordre » (18 h, Gardes)', pastilles.join() === '✓ 18 h,✓ Gardes' && /En ordre/.test(el.querySelector('.nx-ok').textContent), pastilles);
    V('…et ce qui est en ordre n\'est montré qu\'à la demande', !/Chaque nuit à venir a un G et un G2/.test(plat()));
    [...el.querySelectorAll('.nx-ok .nx-okb')][1].click();
    V('toucher la pastille Gardes dit ce qui est en ordre', /Chaque nuit à venir a un G et un G2/.test(plat()) && !!D.querySelector('#ctlContenu .nx-okd'));
    w.eval("ctlOkVoir('gardes')");
    V('la toucher de nouveau le replie', !D.querySelector('#ctlContenu .nx-okd')); }
  V('les listes : un point par ligne, aucune ligne en double', D.querySelectorAll('#ctlContenu .bx-l').length === 4
    && new Set([...D.querySelectorAll('#ctlContenu .bx-l input')].map(x => x.getAttribute('onchange'))).size === 4);
  V('« D\'ici 14 jours » : les 2 points du 2 mars, et la date limite (samedi 6 mars)', D.querySelectorAll('#ctlProche .bx-l').length === 2 && /jusqu'au samedi 6 mars/.test(D.getElementById('ctlProche').textContent)
    && D.querySelector('#ctlProche .nx-cpt').textContent === '2', D.getElementById('ctlProche').textContent.slice(0, 120));
  V('« Ensuite » : le reste, rangé par mois (Avril, Sur l\'année)', D.querySelectorAll('#ctlSuite .bx-l').length === 2 && /Avril/.test(D.getElementById('ctlSuite').textContent) && /Sur l'année/.test(D.getElementById('ctlSuite').textContent)
    && !/Mars/.test(D.getElementById('ctlSuite').textContent));
  V('aucune demande de temps partiel : pas de bloc « À décider », la liste prend toute la largeur', !D.getElementById('ctlDecider') && D.getElementById('ctlListe').classList.contains('seul'));
  /* (29/11/2026) redondances retirées de l'onglet Contrôles */
  V('la demande de temps partiel en attente n\'est pas répétée dans les listes (elle est dans « À décider »)', ![...el.querySelectorAll('.bx-l')].some(l => /Demande de temps partiel en attente/.test(l.textContent)));
  V('…mais le point du serveur sert toujours à la frise de présence', /x\.code === 'tpdem'/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'admin.html'), 'utf8').split('function _presModele')[1].slice(0, 2500)));
  V('aucune erreur de script', !erreurs.length, erreurs);
  /* (18/11/2026) la tuile Présence et son panneau */
  const tuile = D.querySelector('#ctlContenu .bx-pres');
  V('tuile Présence : le jour le plus bas ne finit pas par deux points (« le jeu. 22 avr. », pas « avr.. »)', w.eval("_presLibPh('2027-04-22')") === 'jeu. 22 avr' && w.eval("_presLibPh('2027-03-02')") === 'mar. 2 mars'
    && !/\.\./.test(tuile ? tuile.textContent : '..') && /_presLibPh\(M\.mini\) \+ '\.'/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'admin.html'), 'utf8')));
  V('tuile Présence : le nombre de jours tendus (11 et 12 → 2) et le plus bas', tuile && tuile.querySelector('.bx-big').textContent === '2' && /Plus bas : 11 le mar\. 2 mars/.test(tuile.textContent), tuile && tuile.textContent.slice(0, 160));
  V('tuile Présence : la frise de 52 semaines × 5 jours', tuile && tuile.querySelectorAll('.pres-mini i').length === 260);
  w.eval('presOuvrir()');
  const fond = D.getElementById('hmFond');
  V('un clic ouvre le panneau plein écran', fond && fond.classList.contains('on'));
  V('le panneau : une case par jour reçu, couleur selon le seuil', D.querySelectorAll('#hmBig b[data-d]').length === 4
    && /var\(--h0\)/.test(D.querySelector('#hmBig b[data-d="2027-03-02"]').getAttribute('style')) && /var\(--h3\)/.test(D.querySelector('#hmBig b[data-d="2027-03-04"]').getAttribute('style')));
  V('la demande de TP en attente est cerclée', D.querySelector('#hmBig b[data-d="2027-07-16"]').classList.contains('dem') && !D.querySelector('#hmBig b[data-d="2027-03-02"]').classList.contains('dem'));
  V('une période chaude : les 2 jours d\'affilée sous 13', D.querySelectorAll('#hmFond .hm-per').length === 1 && /2 jours ouvrés/.test(D.querySelector('#hmFond .hm-per').textContent));
  V('le jour le plus bas est ouvert d\'office : 11, total 13 avec les repos de garde, absents par motif', /11/.test(D.querySelector('#hmDet .n').textContent) && /13 avec les repos de garde/.test(D.getElementById('hmDet').textContent)
    && /Vacances · 2/.test(D.getElementById('hmDet').textContent) && D.querySelectorAll('#hmDet .chips em').length === 4);
  w.eval("presJour('2027-07-16')");
  V('un jour à demande : « ZO → 13 si accordée »', /Demande de TP en attente : ZO → 13 si accordée/.test(D.getElementById('hmDet').textContent), D.getElementById('hmDet').textContent);
  D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  V('Échap ferme le panneau', !fond.classList.contains('on'));
  /* (11/12/2026) Défaut vu en production : 2026 compte 53 semaines (1er janvier un jeudi) et la
     dernière (28 → 31 déc.) manquait à la heatmap, bâtie sur 52 semaines fixes. */
  { w.eval("window.__ctlSauve = { an: CTL.an, presence: CTL.presence, feries: CTL.feries }; CTL.an = 2026; CTL.feries = ['2026-12-25'];"
      + "CTL.presence = { '2026-01-02': { p: 15, rg: 0, ab: {} }, '2026-12-24': { p: 10, rg: 2, ab: {} }, '2026-12-31': { p: 12, rg: 1, ab: {} } };");
    const t26 = new w.DOMParser().parseFromString(w.eval('_ctlPresTuile()'), 'text/html');
    V('2026 (53 semaines) : la frise de la tuile va jusqu\'au 31 décembre (53 × 5 cases)', t26.querySelectorAll('.pres-mini i').length === 265
      && /--nsem:\s*53/.test(t26.querySelector('.pres-d').getAttribute('style') || ''), t26.querySelectorAll('.pres-mini i').length);
    w.eval('presOuvrir()');
    V('2026 : le panneau dessine la semaine du 28 au 31 décembre', D.querySelectorAll('#hmBig b').length === 265 && !!D.querySelector('#hmBig b[data-d="2026-12-31"]')
      && /--nsem:\s*53/.test(D.querySelector('#hmFond .hm-gw').getAttribute('style') || ''), D.querySelectorAll('#hmBig b').length);
    V('2026 : le 2 janvier reste dessiné, en première colonne', D.querySelectorAll('#hmBig b')[4] === D.querySelector('#hmBig b[data-d="2026-01-02"]'));
    D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
    w.eval('CTL.an = __ctlSauve.an; CTL.presence = __ctlSauve.presence; CTL.feries = __ctlSauve.feries;');
    V('2027 (52 semaines) : toujours 52 colonnes', w.eval('_presModele().sem.length') === 52);
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'admin.html'), 'utf8');
    V('bande de présence de l\'onglet Planning : même règle (jusqu\'à la semaine du 31 décembre), plus de 52 fixe', !/for \(let w = 0; w < 52; w\+\+\)/.test(src)
      && /if \(x\[0\] > fin\) break; sem\.push\(x\)/.test(src) && /setProperty\('--nsem', sem\.length\)/.test(src));
    V('icône de l\'onglet Contrôles lisible sur les PC du service (🔍, pas 🩺 absent de leurs polices)', /id="tab-controles">🔍 Contrôles/.test(src) && !/🩺/.test(src)); }
  V('aucune erreur de script (tuile et panneau)', !erreurs.length, erreurs);
  D.querySelector('#ctlContenu .nx-c.nx-tp').click();
  V('toucher une carte : les listes ne gardent que sa famille (sans la demande en attente)', D.querySelectorAll('#ctlContenu .bx-l').length === 1
    && D.querySelector('#ctlContenu .nx-c.nx-tp').classList.contains('on') && D.querySelector('#ctlContenu .nx-fam').classList.contains('filtre'));
  V('…« Tout afficher » apparaît', D.querySelectorAll('#ctlContenu .nx-tout').length === 2);
  D.querySelector('#ctlContenu .nx-c.nx-tp').click();
  V('la toucher une seconde fois rend toutes les familles', D.querySelectorAll('#ctlContenu .bx-l').length === 4 && !D.querySelector('#ctlContenu .nx-tout') && !D.querySelector('#ctlContenu .nx-c.on'));
  w.eval("ctlFam('rea1')"); D.querySelector('#ctlContenu .nx-tout').click();
  V('« Tout afficher » retire le filtre', D.querySelectorAll('#ctlContenu .bx-l').length === 4);
  /* « À décider » : la demande de temps partiel se tranche sur place, sans fenêtre */
  { w.eval("TPC = { annee: 2027, demandes: [{ id: 'ZORRO', jour: '2027-07-16', etat: null }], presents: { '2027-07-16': 15 }, fermes: new Set() }; renderControles();");
    const dec = () => D.getElementById('ctlDecider');
    V('une demande en attente : le bloc « À décider » à côté de « D\'ici 14 jours »', !!dec() && dec().parentNode.id === 'ctlListe' && !D.getElementById('ctlListe').classList.contains('seul')
      && /vendredi 16 juillet 2027/.test(dec().textContent) && /14 présents si vous validez/.test(dec().textContent), dec() && dec().textContent.slice(0, 160));
    V('la ligne de chiffres l\'annonce : 1 temps partiel à valider', /1 temps partiel à valider/.test(plat()));
    V('rien à enregistrer tant que rien n\'est marqué', !dec().querySelector('.nx-enr'));
    dec().querySelector('.tpc-b-ok').click();
    V('« Valider » marque la ligne, sans rien envoyer', /✓ validé/.test(dec().textContent) && /Enregistrer 1 décision/.test(dec().querySelector('.nx-enr').textContent) && !appels.some(a => a.action === 'deciderJourTpLot'));
    dec().querySelector('.tpc-annuler').click();
    V('« annuler » la rend à décider', !dec().querySelector('.nx-enr') && !!dec().querySelector('.tpc-b-ko'));
    dec().querySelector('.tpc-b-ko').click();
    V('« Refuser » : jour fermé pour l\'équipe, à dire au MAR', /Refusé — jour fermé pour l'équipe/.test(dec().textContent));
    dec().querySelector('.tpc-annuler').click(); dec().querySelector('.tpc-b-ok').click();
    dec().querySelector('.nx-enr').click();
    V('pendant l\'envoi : le bouton le dit et ne renvoie pas une seconde fois', dec().querySelector('.nx-enr').disabled && /Enregistrement/.test(dec().querySelector('.nx-enr').textContent)
      && (w.eval('tpcEnvoyer()'), appels.filter(a => a.action === 'deciderJourTpLot').length === 1));
    await new Promise(r => setTimeout(r, 80));
    const env = appels.filter(a => a.action === 'deciderJourTpLot');
    V('« Enregistrer » envoie la décision en un lot', env.length === 1 && env[0].year === 2027 && env[0].decisions.length === 1 && env[0].decisions[0].decision === 'valider'
      && env[0].decisions[0].doctorId === 'ZORRO' && env[0].decisions[0].date === '2027-07-16', env);
    w.eval("TPC = null; TPC_BILAN = ''; renderControles();");
    V('aucune erreur de script (À décider)', !erreurs.length, erreurs); }
  const cb = [...D.querySelectorAll('#ctlContenu .bx-l input[type=checkbox]')].find(x => /tendu\|ZORRO/.test(x.getAttribute('onchange')));
  cb.checked = true; cb.dispatchEvent(new w.Event('change'));
  await new Promise(r => setTimeout(r, 50));
  V('cocher « Prévenu » envoie la clé au serveur', appels.some(a => a.action === 'marquerPrevenu' && a.cle === 'tendu|ZORRO|2027-03-02' && a.prevenu === true), appels.slice(-1));
  V('la ligne affiche la date de la coche et le total baisse', /Prévenu le 02\/01/.test(D.getElementById('ctlContenu').textContent) && D.getElementById('pastilleCtl').textContent === '3');
  V('…la ligne de chiffres suit : 3 points, 1 prévenu sur 4, et la ligne cochée reste à sa place, pâlie', /3\s*points à traiter/.test(plat()) && /1 prévenu sur 4/.test(plat())
    && D.querySelectorAll('#ctlProche .bx-l.vu').length === 1 && D.querySelector('#ctlProche .nx-cpt').textContent === '1');
  /* (19/12/2026) Un temps partiel enregistré relance les contrôles (il peut créer un jour tendu) : on compte depuis ici. */
  const nCharg = appels.filter(a => a.action === 'getPointsVerif').length;
  w.eval("showTab('statuts'); showTab('controles')");
  await new Promise(r => setTimeout(r, 50));
  V('revenir sur l\'onglet ne recharge pas', appels.filter(a => a.action === 'getPointsVerif').length === nCharg && nCharg === 2, nCharg);
  w.__reponse = Object.assign({}, w.__reponse, { points: [] });
  w.eval("chargerControles(true)");
  await new Promise(r => setTimeout(r, 80));
  V('« Relancer » recharge ; plus aucun point : « Tout est en ordre », pastille masquée', /Tout est en ordre/.test(D.getElementById('ctlContenu').textContent) && D.getElementById('pastilleCtl').style.display === 'none');
  /* (18/12/2026) Placements à revoir, dessinés */
  w.__reponse = Object.assign({}, w.__reponse, { oks: { placements: ['Aucun volant oublié un jour déjà placé'] }, points: [
    { cle:'plabs|P01|2027-03-09', fam:'placements', code:'plabs', niv:'orange', id:'P01', init:'Q1', date:'2027-03-09', texte:'Placé « Viscéral », mais en vacances.' },
    { cle:'plsans|P11|2027-03-09', fam:'placements', code:'plsans', niv:'orange', id:'P11', init:'QB', date:'2027-03-09', texte:'Présent sans poste : les autres volants du jour sont placés.' },
    { cle:'plcs|P02|2027-05-13', fam:'placements', code:'plcs', niv:'orange', id:'P02', init:'Q2', date:'2027-05-13', texte:"Consultation « Endoscopies » de l'après-midi sans médecin : il la tient, mais il est en vacances." } ] });
  w.eval("chargerControles(true)");
  await new Promise(r => setTimeout(r, 80));
  { const t = D.querySelector('#ctlContenu .nx-c.nx-placements');
    V('carte « Placements » : le total (3)', !!t && t.querySelector('.nx-c-hd b').textContent === '3' && t.querySelector('.nx-c-hd span').textContent === 'Placements');
    const b = t ? [...t.querySelectorAll('.nx-c-bars i')] : [];
    V('ses barres : mars (2 points) plus haute que mai (1 point), les autres mois à plat', b.length === 12 && b.filter(x => x.classList.contains('p')).length === 2
      && parseInt(b[2].style.height, 10) > parseInt(b[4].style.height, 10) && /Mars : 2/.test(b[2].getAttribute('title')), b.map(x => x.style.height));
    V('pastille de l\'onglet : 3, orange — aucun point bloquant', D.getElementById('pastilleCtl').textContent === '3' && !/217, 45, 32|#D92D20/i.test(D.getElementById('pastilleCtl').style.background), D.getElementById('pastilleCtl').style.background);
    V('« Tout est en ordre » n\'est pas annoncé, et aucun « bloquant »', /3\s*points à traiter/.test(plat()) && !/Tout est en ordre|bloquant/.test(plat()));
    w.eval("ctlFam('placements')");
    const lignes = [...D.querySelectorAll('#ctlContenu .bx-l')];
    V('toucher la carte filtre les listes sur ses trois points', lignes.length === 3 && /Placements/.test(D.querySelector('#ctlSuite .nx-aide').textContent));
    V('chaque ligne a « Prévenu » et « Ouvrir la semaine »', lignes.every(l => /Prévenu/.test(l.textContent) && /Ouvrir la semaine/.test(l.textContent)));
    w.eval("getAllWeeks = function(){ return [{ lundi:'2027-03-01' }, { lundi:'2027-03-08' }, { lundi:'2027-05-10' }]; }; renderWeek = function(){ window.__rendu = currentWeekIdx; };");
    lignes[2].querySelector('.a button').click();
    V('« Ouvrir la semaine » mène à l\'onglet Planning, sur la semaine du 10 mai', D.getElementById('panel-planning').classList.contains('active') && w.__rendu === 2, w.__rendu);
    w.eval("showTab('controles'); ctlFam(null)");
    V('les prévenus sont dans la ligne de chiffres (0 prévenu sur 3), plus dans une tuile', /0 prévenu sur 3/.test(plat()) && !D.querySelector('#ctlContenu .bx-prev'));
    w.__reponse = Object.assign({}, w.__reponse, { points: [], oks: {} });
    w.eval("chargerControles(true)"); await new Promise(r => setTimeout(r, 80));
    V('serveur pas encore mis à jour (aucune ligne « placements ») : l\'écran le dit au lieu d\'afficher un ✓', /mise à jour du serveur à appliquer/.test((D.querySelector('#ctlContenu .nx-ok .att') || {}).textContent || '')
      && /Maintenance → Mise à jour du serveur → Appliquer/.test(plat()) && ![...D.querySelectorAll('#ctlContenu .nx-okb')].some(x => /Placements/.test(x.textContent)));
    w.__reponse = Object.assign({}, w.__reponse, { oks: { placements: ['Aucun MAR placé un jour où il est absent'] } });
    w.eval("chargerControles(true)"); await new Promise(r => setTimeout(r, 80));
    V('rien à revoir : pastille verte « Placements », qui dit ce qui est en ordre', (function(){ const pp = [...D.querySelectorAll('#ctlContenu .nx-okb')].find(x => /Placements/.test(x.textContent));
      if (!pp || D.querySelector('#ctlContenu .nx-ok .att')) return false; pp.click(); return /Aucun MAR placé un jour où il est absent/.test(plat()); })());
    V('aucune erreur de script (placements)', !erreurs.length, erreurs); }
  w.eval("ctlOuvrir('REA', '2027-04-06')");
  V('« Ouvrir » mène à l\'onglet Statuts, sur le MAR et le mois', w.eval("STAT.marId==='REA' && STAT.monthKey==='2027-04' && STAT.view==='mar'") && D.getElementById('panel-statuts').classList.contains('active'));

  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
