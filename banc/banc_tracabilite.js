/* ═══ BANC — TRAÇABILITÉ DES ACTIONS (03/12/2026) ═══
   Question du responsable : « toute action, quel qu'en soit l'auteur, peut-elle être
   retracée ? ». Avant ce lot : non (LOGS ≈ 10 jours sans auteur, ou rien du tout).
   On prouve ici, sur le VRAI code extrait des .gs :
     T1. le routeur écrit UNE ligne TRACES pour toute action réussie de TRACE_CENTRALE,
         et aucune pour un échec, une lecture ou une action qui se trace déjà elle-même ;
     T2. l'auteur : « comité » pour le code partagé, l'identifiant d'un MAR, et le
         responsable qui valide une opération annuelle ;
     T3. AUCUN SECRET recopié (valeur de CONFIG, code d'accès, e-mail) ;
     T4. une trace qui échoue ne fait jamais échouer l'action ;
     T5. la table est juste : chaque action existe, aucune action déjà tracée n'y est ;
     T6. les cases du planning : ancienne → nouvelle valeur, rien si rien ne change ;
     T7. le statut du jour : une ligne, l'état d'avant de chaque jour ;
     T8. les contre-épreuves : sans le branchement, plus aucune ligne. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); }
                         else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const G = n => path.join(__dirname, '..', 'gas', n);
const IND = G('Indispos.gs'), GARDES = G('gardes.gs'), CODE = G('code.gs'), JOURNAL = G('journal.gs');
const SRC_G = fs.readFileSync(GARDES, 'utf8');
function constMulti(src, nom) {
  const i = src.indexOf('const ' + nom + ' = ');
  if (i < 0) throw new Error(nom + ' introuvable');
  const j = src.indexOf('\n};', i);
  const k = src.indexOf(';', i);
  return (j > 0 && (src.indexOf('{', i) < k)) ? src.slice(i, j + 3) : src.slice(i, k + 1);
}
const ContentService = { MimeType: { JSON: 'json' },
  createTextOutput: t => { const o = { getContent: () => t, setMimeType: () => o }; return o; } };
const OUI = o => ContentService.createTextOutput(JSON.stringify(Object.assign({ success: true }, o || {})));
const NON = m => ContentService.createTextOutput(JSON.stringify({ success: false, error: m }));

const FN_TRACE = ['historiser_', '_traceTxt_', '_traceAuteur_', '_traceMar_', '_traceAvant_', '_traceDates_',
                  '_traceDatesListes_', '_traceDetail_', '_traceReussie_', '_tracerCentral_'];
function monde(opts) {
  opts = opts || {};
  const cl = new Classeur();
  cl.ajouter('MEDECINS', [['ID','NOM','INITIALES','ACTIF','QUOTITE','PCT','CODE','EMAIL','DECT','DEBUT','FIN','NOG','O18','NOWE','R22','SP','TPJ'],
                          ['MAR01','DR UN','U1','O',100,100,'K7Q2ZZ','un@exemple.fr','81234','','','N','N','N','N','N','']]);
  const appels = [];
  const ctx = vm.createContext({ JSON, String, Number, Set, Object, Array, Date, Math, RegExp, console, ContentService,
    WRITE_ACTIONS_LOCK: new Set(['saveConfig', 'saveMedecin', 'creerEchange', 'resetCodeMar', 'generateGardes', 'patientsLib']),
    _statsActionIncr_: () => {}, viderCacheConfig: () => {},
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => cl },
    Utilities: { formatDate: (d, tz, f) => '2026-12-03 10:00:00' },
    Session: { getScriptTimeZone: () => 'Europe/Paris' },
    logAction: m => appels.push('LOG ' + m),
    _medecinsRows_: () => cl.getSheetByName('MEDECINS').lignes.map(l => l.slice()),
    checkCode: c => ({ ADM: { role: 'admin', id: 'ADMIN' }, M1: { role: 'mar', id: 'MAR01' },
                       RESP: { role: 'mar', id: 'RESP01' }, SEC: { role: 'secretariat', id: 'SECRETARIAT' } })[c] || null,
    _listeBlancheRole_: r => r === 'secretariat' ? new Set(['login', 'getConsultAbsences']) : null,
    portailRoute: (a, p, u) => a === 'declareLiberal' ? OUI() : null,
  });
  vm.runInContext(['TRACE_CENTRALE', 'TRACE_MEDECIN_CHAMPS', 'TRACE_MEDECIN_MASQUES', 'HISTORIQUE_ONGLET', 'HISTORIQUE_ENTETE']
    .map(n => constMulti(SRC_G, n)).join('\n'), ctx);
  vm.runInContext(FN_TRACE.map(n => extraireFonction(GARDES, n)).join('\n'), ctx);
  let routeur = extraireFonction(IND, '_routeRequete_');
  if (opts.routeur) routeur = opts.routeur(routeur);
  vm.runInContext(routeur, ctx);
  /* Les actions : des doublures qui imitent la réponse (le corps réel n'est pas l'objet ici). */
  const avecCode = {
    saveConfig:  { fn: R => OUI() },
    saveMedecin: { fn: R => { const m = R.payload.medecin; const f = cl.getSheetByName('MEDECINS'); f.lignes[1][4] = Number(m.quotite); if (m.codeAcces) f.lignes[1][6] = m.codeAcces; if (m.email) f.lignes[1][7] = m.email; return OUI(); } },
    resetCodeMar:{ fn: R => OUI({ code: 'NOUVEAU9' }) },
    generateGardes: { fn: R => OUI() },
    creerEchange: { fn: R => OUI() },
    getGardes:   { fn: R => OUI({ data: {} }) },
    patientsLib: { fn: R => OUI() },
    poserAbsenceLongue: { fn: R => R.payload.marId ? OUI() : NON('marId requis') },
    marquerPrevenu: { fn: R => OUI() },
  };
  ctx._actions_ = () => ({ sansCode: {}, avecCode });
  const appel = (code, action, payload) => ctx._routeRequete_({ parameter: { payload: JSON.stringify(Object.assign({ action, code }, payload || {})) } });
  const traces = () => { const f = cl.getSheetByName('TRACES'); return f ? f.lignes.slice(1) : []; };
  return { cl, ctx, appel, traces, appels };
}
const H = ['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL'];
const col = n => H.indexOf(n);

console.log('\n═══ T1. Une ligne par action réussie, aucune pour le reste ═══');
{
  const w = monde();
  const r = w.appel('ADM', 'poserAbsenceLongue', { marId: 'MAR01', dateDebut: '2027-03-01', dateFin: '2027-04-30' });
  V('l\'action répond comme avant (réponse intacte)', JSON.parse(r.getContent()).success === true);
  let t = w.traces();
  V('une ligne, avec l\'en-tête de TRACES', t.length === 1 && w.cl.getSheetByName('TRACES').lignes[0].join('|') === H.join('|'), t);
  V('libellé en clair, MAR visé, première et dernière date', t[0][col('QUOI')] === 'absence longue posée' && t[0][col('MAR')] === 'MAR01'
    && String(t[0][col('JOUR')]).length && String(t[0][col('JOUR2')]).length, t[0]);
  w.appel('ADM', 'poserAbsenceLongue', { dateDebut: '2027-03-01' });
  V('une action en échec ne laisse pas de ligne', w.traces().length === 1, w.traces().length);
  w.appel('ADM', 'getGardes', { year: 2027 });
  V('une lecture ne laisse pas de ligne', w.traces().length === 1);
  w.appel('M1', 'creerEchange', { date: '2027-02-02' });
  V('une action qui se trace déjà elle-même (échange) n\'a pas de seconde ligne', w.traces().length === 1);
  w.appel('ZZZ', 'saveConfig', { key: 'X', value: 'Y' });
  V('un code refusé ne laisse pas de ligne', w.traces().length === 1);
  w.appel('M1', 'declareLiberal', { date: '2027-01-05' });
  t = w.traces();
  V('les actions du portail sont tracées aussi (activité libérale)', t.length === 2 && t[1][col('QUOI')] === 'activité libérale déclarée' && t[1][col('PAR')] === 'MAR01', t[1]);
}

console.log('\n═══ T2. Qui a agi ═══');
{
  const w = monde();
  w.appel('ADM', 'marquerPrevenu', { cle: 'tp_tendu|MAR01|2027-02-01', prevenu: false });
  w.appel('M1', 'patientsLib', { op: 'salle', date: '2026-12-07', salle: '2', per: 'pm' });
  w.appel('ADM', 'generateGardes', { year: 2028, codeResponsable: 'RESP' });
  const t = w.traces();
  V('code partagé du comité → « comité »', t[0][col('PAR')] === 'comité', t[0]);
  V('décocher « Prévenu » est tracé, avec la case concernée', /décochée · tp_tendu\|MAR01\|2027-02-01/.test(t[0][col('DETAIL')]), t[0][col('DETAIL')]);
  V('code d\'un MAR → son identifiant', t[1][col('PAR')] === 'MAR01' && /op salle · salle 2 · per pm/.test(t[1][col('DETAIL')]), t[1]);
  V('opération annuelle → « comité (validé par » le responsable)', t[2][col('PAR')] === 'comité (validé par RESP01)' && t[2][col('ANNEE')] === 2028, t[2]);
}

console.log('\n═══ T3. Aucun secret recopié ═══');
{
  const w = monde();
  w.appel('ADM', 'saveConfig', { key: 'ADMIN_CODE', value: 'S3CRET-ZZ' });
  w.appel('ADM', 'resetCodeMar', { medecin: 'MAR01' });
  w.appel('ADM', 'saveMedecin', { medecin: { id: 'MAR01', quotite: 90, codeAcces: 'NEWCODE7', email: 'autre@exemple.fr' } });
  const tout = JSON.stringify(w.traces());
  V('la valeur d\'un réglage n\'est jamais recopiée', !tout.includes('S3CRET-ZZ') && /clé ADMIN_CODE \(valeur non recopiée\)/.test(tout), tout);
  V('le nouveau code d\'accès renvoyé par le serveur n\'est jamais recopié', !tout.includes('NOUVEAU9'));
  V('fiche médecin : le code et l\'e-mail sont « modifiés », sans leur valeur', /code d'accès modifié/.test(tout) && /e-mail modifié/.test(tout)
    && !tout.includes('NEWCODE7') && !tout.includes('autre@exemple.fr') && !tout.includes('K7Q2ZZ') && !tout.includes('un@exemple.fr'), tout);
  V('fiche médecin : la quotité dit avant → après', /quotité 100 → 90/.test(tout), tout);
  V('le code tapé par l\'auteur n\'apparaît jamais', !/\bADM\b|"M1"/.test(tout));
}

console.log('\n═══ T4. Une trace qui échoue ne bloque jamais l\'action ═══');
{
  const w = monde();
  w.cl.ajouter('TRACES', [H.slice()]);
  w.cl.getSheetByName('TRACES').appendRow = () => { throw new Error('quota dépassé'); };
  const r = w.appel('ADM', 'saveConfig', { key: 'X', value: '1' });
  V('l\'action réussit quand même', r && JSON.parse(r.getContent()).success === true, r && r.getContent());
  V('l\'échec de la trace est noté dans LOGS', w.appels.some(a => /historique — écriture impossible/.test(a)), w.appels);
}

console.log('\n═══ T5. La table elle-même ═══');
{
  const ctx = vm.createContext({});
  vm.runInContext(constMulti(SRC_G, 'TRACE_CENTRALE'), ctx);
  const table = vm.runInContext('TRACE_CENTRALE', ctx);
  const srcInd = fs.readFileSync(IND, 'utf8'), srcPortail = fs.readFileSync(G('portail.gs'), 'utf8');
  const absentes = Object.keys(table).filter(a => !new RegExp('"' + a + '"\\s*:\\s*\\{ role:').test(srcInd) && !srcPortail.includes("case '" + a + "'"));
  V('chaque action de la table existe (routeur ou portail) : ' + Object.keys(table).length + ' actions', absentes.length === 0, absentes);
  const dejaTracees = ['applyModification', 'deciderJourTp', 'deciderJourTpLot', 'creerEchange', 'repondreEchange', 'prendreBourse',
                       'saveIndispos', 'getPoseTp', 'recupsReparer', 'deplacerRecup', 'savePlanningOverride', 'savePlanningOverridesBatch', 'setDailyStatus',
                       'poserConsultSecteur', 'setFormationGarde'];   // (12/12/2026) setFormationGarde : par historiser_ · (11/12/2026) chaque case par savePlanningOverridesBatch (« secteur X · initiales »), la consultation sans nom par historiser_
  V('aucune action qui se trace déjà elle-même n\'y figure (pas de doublon)', dejaTracees.every(a => !table[a]), dejaTracees.filter(a => table[a]));
  /* Toute écriture sous verrou est tracée, soit par la table, soit par elle-même. */
  const W = srcInd.match(/WRITE_ACTIONS_LOCK = new Set\(\[([\s\S]*?)\]\);/)[1].match(/'([A-Za-z0-9_]+)'/g).map(s => s.slice(1, -1));
  const sansTrace = W.filter(a => !table[a] && dejaTracees.indexOf(a) < 0);
  V('chaque écriture protégée par le verrou est tracée (' + W.length + ' actions)', sansTrace.length === 0, sansTrace);
  V('aucun libellé vide', Object.values(table).every(l => String(l).trim().length > 3));
}

console.log('\n═══ T6. Cases du planning : ancienne → nouvelle valeur ═══');
function mondePlacements() {
  const cl = new Classeur();
  cl.ajouter('PLANNING_OVERRIDES', [['DATE','MAR_ID','MATIN','APREM','COMMENTAIRE'], ['2027-03-14', 'MAR01', 'BLOC3', 'BLOC3', '']]);
  const ctx = vm.createContext({ JSON, String, Number, Object, Array, Date, Math, console,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl },
    LockService: { getScriptLock: () => ({ waitLock: () => true, releaseLock: () => {} }) },
    Logger: { log: () => {} }, Utilities: { formatDate: () => '2026-12-03 10:00:00' }, Session: { getScriptTimeZone: () => 'Europe/Paris' },
    logAction: () => {} });
  vm.runInContext(['HISTORIQUE_ONGLET', 'HISTORIQUE_ENTETE'].map(n => constMulti(SRC_G, n)).join('\n'), ctx);
  vm.runInContext(['historiser_'].map(n => extraireFonction(GARDES, n)).concat(
    ['_tracePlacement_', 'savePlanningOverride', 'savePlanningOverridesBatch'].map(n => extraireFonction(CODE, n))).join('\n'), ctx);
  const traces = () => { const f = cl.getSheetByName('TRACES'); return f ? f.lignes.slice(1) : []; };
  return { cl, ctx, traces };
}
{
  const w = mondePlacements();
  w.ctx.savePlanningOverridesBatch([{ date: '2027-03-14', marId: 'mar01', morning: 'SSPI', afternoon: null },
                                    { date: '2027-03-15', marId: 'MAR02', morning: 'VIS', afternoon: 'VIS' }]);
  let t = w.traces();
  V('deux cases changées → deux lignes', t.length === 2, t);
  V('case existante : « matin : BLOC3 → SSPI », l\'après-midi non touché n\'est pas cité',
    t[0][col('DETAIL')] === 'matin : BLOC3 → SSPI' && t[0][col('QUOI')] === 'case du planning' && t[0][col('MAR')] === 'MAR01' && t[0][col('PAR')] === 'comité', t[0]);
  V('case nouvelle : « — » (rien de posé) → la valeur', t[1][col('DETAIL')] === 'matin : — → VIS ; après-midi : — → VIS', t[1]);
  w.ctx.savePlanningOverridesBatch([{ date: '2027-03-14', marId: 'MAR01', morning: 'SSPI' }]);
  V('renvoyer la même valeur ne crée aucune ligne', w.traces().length === 2, w.traces().length);
  w.ctx.savePlanningOverride('2027-03-14', 'MAR01', null, 'REA', '');
  t = w.traces();
  V('l\'écriture case par case trace de même (« après-midi : BLOC3 → REA »)', t.length === 3 && t[2][col('DETAIL')] === 'après-midi : BLOC3 → REA', t[2]);
  w.ctx.savePlanningOverride('2027-03-14', 'MAR01', null, 'REA', '');
  V('…et ne trace rien si rien ne change', w.traces().length === 3);
  const ov = w.cl.getSheetByName('PLANNING_OVERRIDES').lignes;
  V('le classeur est écrit comme avant (la trace ne change rien aux placements)', ov[1].slice(0, 4).join('|') === '2027-03-14|MAR01|SSPI|REA' && ov.length === 3, ov);
}

console.log('\n═══ T7. Statut du jour : une ligne, l\'état d\'avant de chaque jour ═══');
{
  const cl = new Classeur();
  const jours = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04'];
  cl.ajouter('GARDES_2027', [['', ...jours], ['', ...jours], ['', ...jours], ['MAR01', 'TP', '', 'V', 'G']]);
  const ctx = vm.createContext({ JSON, String, Number, Object, Array, Set, Date, Math, console,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl }, Logger: { log: () => {} },
    Utilities: { formatDate: () => '2026-12-03 10:00:00' }, Session: { getScriptTimeZone: () => 'Europe/Paris' },
    logAction: () => {}, buildDateToCol: () => ({ '2027-03-01': 1, '2027-03-02': 2, '2027-03-03': 3, '2027-03-04': 4 }),
    retirerPlacementsPourDates: () => 0, getIndisposForDoctor: () => ({}), saveIndisposForDoctor: () => {} });
  vm.runInContext(['HISTORIQUE_ONGLET', 'HISTORIQUE_ENTETE'].map(n => constMulti(SRC_G, n)).join('\n'), ctx);
  vm.runInContext(extraireFonction(GARDES, 'historiser_') + '\n' + extraireFonction(GARDES, 'appliquerStatutJour'), ctx);
  const res = ctx.appliquerStatutJour(2027, 'MAR01', 'V', jours);
  const t = (cl.getSheetByName('TRACES') || { lignes: [[]] }).lignes.slice(1);
  V('la garde reste protégée (rejetée), comme avant', res.rejected.length === 1 && res.applied.length === 3, res);
  V('une seule ligne pour le geste', t.length === 1, t);
  V('« V × 2 (avant : TP, —) » : le jour déjà en V ne compte pas', t[0] && t[0][col('DETAIL')] === 'V × 2 (avant : TP, —)', t[0]);
  /* Sheets convertit les textes de date en dates (la doublure l'imite) : on relit en jour local. */
  const jl = v => (v && typeof v.getFullYear === 'function') ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : v;
  V('première et dernière date réellement changées', t[0] && jl(t[0][col('JOUR')]) === '2027-03-01' && jl(t[0][col('JOUR2')]) === '2027-03-02', t[0]);
  ctx.appliquerStatutJour(2027, 'MAR01', 'V', ['2027-03-01']);
  V('reposer le même statut ne crée aucune ligne', cl.getSheetByName('TRACES').lignes.length === 2);
}

console.log('\n═══ T8. Branchements et contre-épreuves ═══');
{
  const srcInd = fs.readFileSync(IND, 'utf8');
  V('le routeur appelle la trace après chaque action de la table', /const _out = _actions_\(\)\.avecCode\[action\]\.fn\(\{ e, payload, action, code, user \}\);\n\s*if \(typeof _tracerCentral_ === 'function'\) _tracerCentral_\(action, payload, user, _out, _avant\);/.test(srcInd));
  V('…et après chaque action du portail', /if \(_rp && typeof _tracerCentral_ === 'function'\) _tracerCentral_\(action, payload, user, _rp, null\);/.test(srcInd));
  V('le relais du comité trace la publication', /historiser_\(\[\{ annee: y, quoi: 'planning publié', par: _journalPar_\(_journalMembre_\(it\)\) \|\| 'comité'/.test(fs.readFileSync(JOURNAL, 'utf8')));
  V('le code ne supprime jamais de ligne de TRACES', !/(HISTORIQUE_ONGLET|'TRACES')[^\n]*(deleteRow|clear)/.test(SRC_G + fs.readFileSync(CODE, 'utf8')));
  // CONTRE-ÉPREUVE : sans le branchement, la même action ne laisse plus rien.
  const sansBranchement = r => r.replace("if (typeof _tracerCentral_ === 'function') _tracerCentral_(action, payload, user, _out, _avant);", '');
  const w = monde({ routeur: sansBranchement });
  V('contre-épreuve : le branchement a bien été retiré', sansBranchement(extraireFonction(IND, '_routeRequete_')) !== extraireFonction(IND, '_routeRequete_'));
  w.appel('ADM', 'saveConfig', { key: 'X', value: '1' });
  V('contre-épreuve : sans branchement, aucune ligne (le banc voit l\'absence)', w.traces().length === 0, w.traces());
  // CONTRE-ÉPREUVE : un résumé qui recopierait la valeur serait vu par T3.
  const ctx = vm.createContext({});
  vm.runInContext(constMulti(SRC_G, 'TRACE_CENTRALE') + '\n' + extraireFonction(GARDES, '_traceDetail_').replace("' (valeur non recopiée)'", "' = ' + p.value"), ctx);
  V('contre-épreuve : un résumé fautif laisserait passer le secret (le test le verrait)', /S3CRET/.test(ctx._traceDetail_('saveConfig', { key: 'K', value: 'S3CRET' }, null)));
}

console.log(`\n${ok} OK · ${ko} en échec`);
process.exit(ko ? 1 : 0);
