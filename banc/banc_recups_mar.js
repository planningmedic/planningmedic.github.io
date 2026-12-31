/* ═══ BANC — LE MAR DÉPLACE LUI-MÊME SA RÉCUP DE SAMEDI (07/12/2026) ═══════════
   Décision du responsable (07/12/2026), maquette cliquable validée :
   · « Mes vacances » / « Mes vacances et TP » → « Gérer mes récups de samedi »
     (indispos.html?recup=1) ;
   · nouveau jour VERT : au moins 15 présents APRÈS la récup (repos de garde et
     hors effectif non comptés, récups des collègues comptées absentes) ;
   · (19/12/2026) au moins 7 jours à l'avance, comme les vacances et le temps partiel
     (avant : aucun délai) ; jamais week-end, férié, jour pris, Réa 1 ;
   · le lien samedi → R suit ; republication différée (mails de changement) ;
   · la priorité du TP et des vacances reste (protection ramenée de 30 à 7 jours),
     et une récup décalée ainsi s'affiche « décalée » dans l'écran du MAR ;
   · une carte « Nouveau » l'annonce une fois par appareil.
   Tout le code exécuté est EXTRAIT des fichiers livrés (même monde que
   banc_pose_vacances.js : 16 MAR actifs, 2027 générée), puis la vraie page
   indispos.html?recup=1 est pilotée, et la vraie carte d'annonce ouverte. */
const vm = require('vm'), fs = require('fs');
const { Classeur, extraireFonction, socleMedecins } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 190) : '')); } };

const SRC_IND = require('./stubs').sourceGasTout() /* (15/09) Indispos.gs découpé : tout le code serveur métier */;

/* Le bloc routeur `if (action === 'saveIndispos') { … }` est découpé du vrai
   fichier par appariement d'accolades, puis enveloppé dans une fonction. */
/* (15/09/2026) Le bloc routeur est devenu _act_saveIndispos(R) : même handler, via stubs.blocAction. */
function extraireBlocHandler() { return require('./stubs').blocAction('saveIndispos', 'handlerSaveIndispos'); }

/* Constantes réelles extraites du fichier livré (jamais recopiées à la main). */
function extraireConst(nom) {
  const m = SRC_IND.match(new RegExp('(?:const|let)\\s+' + nom + '[^;\\n]*;'));
  if (!m) throw new Error(nom + ' introuvable dans Indispos.gs');
  return m[0];
}

const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function ongletIndispos(annee, ids) {
  const dates = [], e1 = [''], e2 = [''];
  for (let m = 0; m < 12; m++) {
    const nb = new Date(annee, m + 1, 0).getDate();
    for (let j = 1; j <= nb; j++) {
      dates.push(`${annee}-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`);
      e1.push(j === 1 ? `${MOIS[m]} ${annee}` : '');
      e2.push(j);
    }
  }
  const lignes = [e1, [''].concat(dates.map(() => '')), e2];
  ids.forEach(id => lignes.push([id].concat(dates.map(() => ''))));
  return { lignes, dates };
}

/* MEDECINS aux colonnes EXACTES de production (0 id, 3 actif, 4 quotité,
   14 rythme_2sur2, 16 tp_jours_fixes). */
function ligneMed(id, quotite, opts) {
  const l = [id, id, id.slice(0, 2), 'O', quotite, 100, 'C' + id, '', '', '', '', '', '', '',
             (opts && opts.rythme2sur2) ? 'O' : '', '', (opts && opts.tpFixes) || ''];
  return l;
}

/* Le monde : 16 MAR actifs (POSEUR 80 %, ZORRO 90 %, 14 pleins), année active
   2026, planning 2027 généré (GARDES + LIENS_R). Effectif simple à compter :
   ni rythme 2/2 ni jours fixes ici — l'éligibilité a son propre monde. */
function monde(opts) {
  opts = opts || {};
  const cl = new Classeur();
  const ids = ['POSEUR', 'ZORRO'];
  for (let i = 1; i <= 14; i++) ids.push('PLEIN' + String(i).padStart(2, '0'));
  const med = [['ID','NOM','INITIALES','ACTIF','QUOTITE','PCT_GARDES','CODE','EMAIL','DECT','date_debut','date_fin','no_garde','only_18','no_weekend','rythme_2sur2','souhait_plafond','tp_jours_fixes']];
  med.push(ligneMed('POSEUR', 80));
  med.push(ligneMed('ZORRO', 90));
  for (let i = 1; i <= 14; i++) med.push(ligneMed('PLEIN' + String(i).padStart(2, '0'), 100));
  if (opts.extras) opts.extras.forEach(l => { med.push(l); ids.push(l[0]); });
  cl.ajouter('MEDECINS', med);
  const cfg = [['CLE','VALEUR'], ['ANNEE_ACTIVE', '2026']];
  if (opts.campagne) cfg.push(['INDISPOS_ACTIVE', '2027']);
  if (opts.finSaisie) cfg.push(['INDISPOS_FIN', opts.finSaisie]);   // (11/10/2026) date limite de saisie
  cl.ajouter('CONFIG', cfg);
  cl.ajouter('CONFIG_CONGES', [['QUOTITE','VAC','FORM','CTP'], [100,33,10,0], [90,30,9,2], [80,26,8,3], [60,20,6,4], [50,17,5,4]]);
  const ind27 = ongletIndispos(2027, ids);
  (opts.indispos || []).forEach(([id, ds, code]) => {
    const r = 3 + ids.indexOf(id), c = 1 + ind27.dates.indexOf(ds);
    ind27.lignes[r][c] = code;
  });
  cl.ajouter('INDISPOS_2027', ind27.lignes);
  cl.ajouter('INDISPOS_2026', ongletIndispos(2026, ids).lignes);   // témoin anti-fuite
  if (opts.gardes2027 !== false) {
    /* GARDES_{Y} : colonnes positionnelles depuis le 1er jour planning
       (buildDateToCol), MAR dès la ligne 4. 04/01/2027 = colonne 1. */
    const nCols = 364;
    const g = [Array(nCols + 1).fill(''), Array(nCols + 1).fill(''), Array(nCols + 1).fill('')];
    const debut = new Date(2027, 0, 4, 12, 0, 0);
    const colDe = ds => {
      const dt = new Date(ds + 'T12:00:00');
      return Math.round((dt - debut) / 86400000) + 1;
    };
    ids.forEach(id => g.push([id].concat(Array(nCols).fill(''))));
    /* (23/08/2026) Le générateur RECOPIE les absences d'INDISPOS dans GARDES
       (V, F, CL) au moment du calcul, et depuis la refonte c'est GARDES qui
       porte les TP. Le décor doit refléter cette réalité, sinon on teste un
       classeur qui n'existe pas. Les demandes en attente (TPA), elles,
       n'entrent nulle part dans le planning : registre TP_DEMANDES. */
    const MAP_GARDES = { VAC: 'V', FORM: 'F', CL: 'CL', CTP: 'TP', TP: 'TP' };
    const demandes = [['ANNEE', 'DATE', 'MAR', 'QUAND']];
    (opts.indispos || []).forEach(([id, ds, code]) => {
      const c = String(code).toUpperCase();
      if (c === 'TPA') { demandes.push([2027, ds, id, '2026-08-23T00:00:00Z']); return; }
      if (MAP_GARDES[c]) g[3 + ids.indexOf(id)][colDe(ds)] = MAP_GARDES[c];
    });
    (opts.gardes || []).forEach(([id, ds, code]) => { g[3 + ids.indexOf(id)][colDe(ds)] = code; });
    cl.ajouter('GARDES_2027', g);
    if (demandes.length > 1) cl.ajouter('TP_DEMANDES', demandes);
  }
  if (opts.liens2027 !== false) cl.ajouter('LIENS_R_2027', [['A']]);
  if (opts.gardes2026) cl.ajouter('GARDES_2026', [['A']]);

  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set, RegExp, parseInt, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl }, Logger: { log() {} },
    Utilities: { formatDate: (d, tz, fmt) => { const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); } },   // heure LOCALE, comme le vrai formatDate dans le fuseau du script : toISOString() reculait d'un jour hors UTC
    Session: { getScriptTimeZone: () => 'Europe/Paris' } });
  ctx.globalThis = ctx;
  socleMedecins(ctx);   // (14/09/2026) COL_MED, _medecinsRows_, _medecinsInvalider_ (code.gs)
  require('./stubs').socleReliquats(ctx);   // (26/11/2026) reliquat de vacances de l'année précédente
  /* Doublures d'infrastructure (jamais de logique métier) : journal, memo
     CONFIG (lecture directe, pas de cache à invalider), réponse HTTP. */
  vm.runInContext('function logAction(){}', ctx);
  /* Republication du planning : infrastructure. On COMPTE les appels au
     lieu de republier — `monde().republications`. */
  const republications = [];
  ctx.__republications = republications;
  vm.runInContext('function generatePlanning(a){ __republications.push(a); }', ctx);
  /* (23/08/2026) La republication est DIFFÉRÉE : la requête note l'année et
     arme un déclencheur. On simule les deux surfaces d'infrastructure —
     propriétés du script et déclencheurs — pour observer la file et vérifier
     qu'un seul déclencheur est armé, quel que soit le nombre de décisions. */
  const propsSim = {};
  const declencheurs = [];
  ctx.__props = propsSim;
  ctx.__declencheurs = declencheurs;
  vm.runInContext(`
    var PropertiesService = { getScriptProperties: function () { return {
      getProperty: function (k) { return __props[k] === undefined ? null : __props[k]; },
      setProperty: function (k, v) { __props[k] = v; },
      deleteProperty: function (k) { delete __props[k]; } }; } };
    var LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };
    var ScriptApp = {
      getProjectTriggers: function () { return __declencheurs.map(function (n) {
        return { getHandlerFunction: function () { return n; } }; }); },
      newTrigger: function (n) { return { timeBased: function () { return {
        after: function () { return { create: function () { __declencheurs.push(n); } }; } }; } }; },
      deleteTrigger: function (t) { const i = __declencheurs.indexOf(t.getHandlerFunction());
        if (i >= 0) __declencheurs.splice(i, 1); } };
  `, ctx);
  /* (23/08/2026) Doublure du canal de notification : le comité notifie
     désormais le MAR à chaque réponse. Elle COLLECTE au lieu d'envoyer —
     `monde().envois` porte tout ce qui serait parti. */
  const envois = [];
  ctx.__envois = envois;
  vm.runInContext('function notifierPush_(titre, corps, url, cible) { __envois.push({ titre: titre, corps: corps, url: url, cible: cible }); return { success: true }; }', ctx);
  vm.runInContext('function _configRows_(){ return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("CONFIG").getDataRange().getValues(); }', ctx);
  vm.runInContext('const ContentService = { MimeType:{JSON:1}, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) };', ctx);
  // Fonctions RÉELLES des fichiers livrés
  ['getActiveYear', 'getPremierJourPlanning', 'reconstruireDatesHeaders', 'buildDateToCol', 'getJoursFeries', 'seuilsPresence_'].forEach(n =>
    vm.runInContext('let _medFlagsCacheDummy;' === n ? '' : extraireFonction('../gas/code.gs', n), ctx));
  vm.runInContext('let _medFlagsCache = null;', ctx);
  vm.runInContext(extraireFonction('../gas/code.gs', 'getMedecinFlags'), ctx);
  vm.runInContext(extraireFonction('../gas/generateur_gardes.gs', 'estSemaineOff'), ctx);
  vm.runInContext('let _quotasCache = null;', ctx);
  vm.runInContext(extraireConst('CODES_COMITE'), ctx);
  vm.runInContext(extraireConst('CODES_DEMI_VAC'), ctx);   // (27/10/2026) lue par _fusionIndispos_
  /* (11/09/2026) Le bloc routeur est découpé du fichier : les constantes qu'il
     lit au niveau du fichier ne suivent pas. Elles sont extraites du fichier
     livré, jamais recopiées ici — un quota écrit en double finit par diverger. */
  vm.runInContext(extraireConst('QUOTA_INDISPO'), ctx);
  vm.runInContext(extraireConst('QUOTA_INDISPO_WE'), ctx);
  vm.runInContext("const TP_CLE_REPUBLIER = 'TP_ANNEES_A_REPUBLIER';", ctx);
  ['_indisposOuverte_', '_indisposFigees_', '_staffVacancesFait_', '_finSaisieIndispos_', '_saisieClose_', '_libelleFinSaisie_', 'getIndisposYear', '_phaseTp_', 'getIndisposForDoctor', 'saveIndisposForDoctor',
   '_fusionIndispos_', '_loadQuotasConges', 'getQuotasConges', '_tpFixeDe_', '_quotiteDe_', '_quotiteDatee_', '_quotaTpDe_', '_tpDepuisDe_',
   '_tpFermesEntete_', '_tpFermesSheet_', '_tpFermes_', '_tpFermerJour_', '_tpRouvrirJour_', '_tpRouvrirSiLibere_', '_tpJourLisible_', '_tpNotifier_',
  '_tpGrilleEcrire_', '_tpGrilleLire_', '_tpRetirerDIndispos_', '_tpRepublier_', 'tpRepublicationDifferee',
   '_tpDemandesSheet_', '_tpDemandes_', '_tpDemandeAjouter_', '_tpDemandeRetirer_',
   '_tpMondePresence_', '_poseInconnu_', '_poserTp_', '_error',
   '_vacPlusJours_', '_vacJoursFixes_', '_vacPoids_', '_vacGrilleEcrire_', '_vacRetirerDIndispos_', '_poserVac_', '_construirePoseTp_'].forEach(n =>
    vm.runInContext(extraireFonction('../gas/Indispos.gs', n), ctx));
  /* (10/11/2026) Onglet HISTORIQUE : la vraie fonction, extraite du fichier livré. */
  vm.runInContext(extraireConst('HISTORIQUE_ONGLET'), ctx);
  vm.runInContext(extraireConst('HISTORIQUE_ENTETE'), ctx);
  vm.runInContext(extraireFonction('../gas/Indispos.gs', 'historiser_'), ctx);
  vm.runInContext(extraireConst('VAC_PREAVIS_JOURS'), ctx);
  vm.runInContext(extraireConst('VAC_CODES_LIBRES'), ctx);
  vm.runInContext(SRC_IND.match(/const VAC_LIBELLE_OCCUPE = \{[\s\S]*?\};/)[0], ctx);
  /* L'horloge est de l'infrastructure : réglable par le banc (ctx.__auj). */
  ctx.__auj = '2026-11-25';
  vm.runInContext('function _vacAujourdhui_(){ return __auj; }', ctx);
  /* Les mails de changement : on COMPTE les années armées au lieu d'armer. */
  ctx.__notifs = [];
  vm.runInContext('function notifPlanifier(y){ __notifs.push(y); }', ctx);
  vm.runInContext(extraireBlocHandler(), ctx);
  const appel = (payload, user) => vm.runInContext(
    `handlerSaveIndispos('saveIndispos', ${JSON.stringify(payload)}, ${JSON.stringify(user)})`, ctx);
  const lireInd = (id, annee) => vm.runInContext(`getIndisposForDoctor('${id}', ${annee})`, ctx);
  const lireIndBrut = (id, ds) => { const sh = cl.getSheetByName('INDISPOS_2027').getDataRange().getValues();
    const dates = vm.runInContext('reconstruireDatesHeaders', ctx)(sh, 2027); const c = dates.indexOf(ds);
    for (let r = 3; r < sh.length; r++) if (sh[r][0] === id) return String(sh[r][c + 1] || ''); return '?'; };
  return { cl, ctx, appel, lireInd, lireIndBrut, envois, republications, declencheurs,
           file: () => JSON.parse(propsSim['TP_ANNEES_A_REPUBLIER'] || '[]'),
           jouerDifferee: () => vm.runInContext('tpRepublicationDifferee()', ctx),
           lireGarde: (id, ds) => vm.runInContext(`_tpGrilleLire_(2027, ${JSON.stringify(id)})[${JSON.stringify(ds)}] || ''`, ctx),
           demandes: () => vm.runInContext('JSON.parse(JSON.stringify(_tpDemandes_(2027)))', ctx) };
}

const MAR = { role: 'mar', id: 'PLEIN01' };
const nbV = (b, id, liste) => liste.filter(ds => b.lireGarde(id, ds) === 'V').length;
// Rend un jour « tendu » : n collègues déjà en vacances ce jour-là (16 MAR actifs).
const tendu = (ds, n) => Array.from({ length: n }, (_, i) => ['PLEIN' + String(10 + i).padStart(2, '0'), ds, 'V']);

/* ── Le module des récups, extrait d'echanges.gs / temps_partiel.gs ── */
const SRC_ECH = fs.readFileSync('../gas/echanges.gs', 'utf8'), SRC_TP = fs.readFileSync('../gas/temps_partiel.gs', 'utf8');
const constDe = (src, nom) => { const m = src.match(new RegExp('const\\s+' + nom + '[^;\\n]*;')); if (!m) throw new Error(nom); return m[0]; };
function mondeR(opts) {
  opts = opts || {};
  const b = monde({ gardes: opts.gardes || [], indispos: opts.indispos || [], liens2027: false });
  b.cl.ajouter('LIENS_R_2027', [['SAMEDI', 'MED', 'DATE_R']].concat(opts.liens || []));
  if (opts.rea1) b.cl.ajouter('REA1_2027', [['Semaine n°', 'Du', 'Au', 'REA 1 (1re semaine)', 'REA 2 (2e semaine)']].concat(opts.rea1));
  ['RECUP_PLANCHER_REPLI', 'RECUP_MAX_PAR_JOUR', 'RECUP_ECART_JOURS', 'RECUP_ABSENTS', 'RECUP_CONGES'].forEach(n => vm.runInContext(constDe(SRC_ECH, n), b.ctx));
  vm.runInContext(SRC_ECH.match(/const RECUP_COLS_DECALEE = \[[^\]]*\];/)[0], b.ctx);
  vm.runInContext(constDe(SRC_TP, 'TP_RECUP_PREAVIS_JOURS'), b.ctx);
  ['_echangesTz_', '_echangesTexteDate_', '_echangesJoli_', '_rea1Jours_', '_recupsDecale_', '_recupsDow_', '_recupsAujourdhui_',
   '_recupsContexte_', '_recupsCase_', '_recupsEcrireCase_', '_recupsHorsService_', '_recupsPresents_', '_recupsNbR_',
   '_recupsEligible_', '_recupsUtile_', '_recupsChoisir_', '_recupsLier_',
   '_recupsMarquerDecale_', '_recupsLiensParMar_', 'deplacerRecupMar_'].forEach(n => vm.runInContext(extraireFonction('../gas/echanges.gs', n), b.ctx));
  ['_tpLibererRecups_', '_tpRecupsCedables_', '_act_deplacerRecup'].forEach(n => vm.runInContext(extraireFonction('../gas/temps_partiel.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_deny'), b.ctx);
  /* L'horloge (« aujourd'hui ») est réglable ; toute autre date se formate normalement. */
  if (opts.auj) { const f = b.ctx.Utilities.formatDate; b.ctx.Utilities = { formatDate: (d, tz, fmt) => (Math.abs(d - Date.now()) < 60000 ? opts.auj : f(d, tz, fmt)) }; }
  b.deplacer = (qui, avant, date) => vm.runInContext(`JSON.parse(JSON.stringify(deplacerRecupMar_(${JSON.stringify({ role: 'mar', id: qui })}, ${JSON.stringify({ year: 2027, avant, date })})))`, b.ctx);
  b.lien = (qui) => (b.cl.getSheetByName('LIENS_R_2027').getDataRange().getValues().find(l => l[1] === qui) || []).map(x => vm.runInContext('_echangesTexteDate_', b.ctx)(x));
  b.traces = () => (b.cl.getSheetByName('TRACES') ? b.cl.getSheetByName('TRACES').getDataRange().getValues().slice(1).map(l => l.map(x => x instanceof Date ? vm.runInContext('_echangesTexteDate_', b.ctx)(x).slice(0, 10) : x)) : []);
  return b;
}
const R5 = { gardes: [['PLEIN05', '2027-03-15', 'R'], ['PLEIN05', '2027-03-13', 'G']], liens: [['2027-03-13', 'PLEIN05', '2027-03-15']] };

console.log('\n═══ RM1 · le MAR déplace sa récup sur un jour vert ═══');
{
  const b = mondeR(R5);
  const r = b.deplacer('PLEIN05', '2027-03-15', '2027-03-19');
  V('accepté : 16 présents, il en reste 15 après la récup (seuil de confort)', r.success === true && r.presents === 15, r);
  V('la grille suit : plus de R le 15, un R le 19', b.lireGarde('PLEIN05', '2027-03-15') === '' && b.lireGarde('PLEIN05', '2027-03-19') === 'R');
  V('le lien samedi → R suit la nouvelle date', JSON.stringify(b.lien('PLEIN05').slice(0, 3)) === JSON.stringify(['2027-03-13', 'PLEIN05', '2027-03-19']), b.lien('PLEIN05'));
  const t = b.traces().find(l => /récupération déplacée \(par le MAR\)/.test(l[2]));
  V('une ligne de trace : qui, quand, de quel jour à quel jour, le samedi', t && t[3] === 'PLEIN05' && t[4] === '2027-03-19' && t[5] === '2027-03-15' && t[7] === 'PLEIN05' && /samedi 2027-03-13/.test(t[8]), t);
  V('la republication est armée en différé (mails de changement, secrétariat compris)', b.declencheurs.length === 1 && b.declencheurs[0] === 'tpRepublicationDifferee' && b.file().indexOf(2027) >= 0, [b.declencheurs, b.file()]);
  V('aucune notification au MAR : c\'est lui qui l\'a fait', b.envois.length === 0, b.envois);
}

console.log('\n═══ RM2 · les refus du serveur (l\'écran peut être en retard) ═══');
{
  let b = mondeR({ gardes: R5.gardes.concat([['PLEIN06', '2027-03-19', 'V']]), liens: R5.liens });
  let r = b.deplacer('PLEIN05', '2027-03-15', '2027-03-19');
  V('15 présents ce jour-là → il en resterait 14 : refusé, avec le chiffre', r.success === false && /il resterait 14 présents après votre récup \(15 au moins\)/.test(r.error), r);
  V('…rien n\'a bougé (grille ni lien)', b.lireGarde('PLEIN05', '2027-03-15') === 'R' && b.lireGarde('PLEIN05', '2027-03-19') === '' && b.lien('PLEIN05')[2] === '2027-03-15', b.lien('PLEIN05'));
  V('…et aucune republication', b.declencheurs.length === 0);
  b = mondeR(R5);
  V('un samedi : refusé (week-end)', /week-end/.test(b.deplacer('PLEIN05', '2027-03-15', '2027-03-20').error || ''));
  V('l\'Ascension (06/05/2027) : refusé (jour férié)', /jour férié/.test(b.deplacer('PLEIN05', '2027-03-15', '2027-05-06').error || ''));
  b = mondeR({ gardes: R5.gardes.concat([['PLEIN05', '2027-03-18', 'G']]), liens: R5.liens });
  V('un jour de garde : refusé (jour déjà pris)', /jour déjà pris/.test(b.deplacer('PLEIN05', '2027-03-15', '2027-03-18').error || ''));
  b = mondeR(R5);
  V('une date qui n\'est pas une de ses récups : refusé, « rechargez »', /n'est plus le 16\/03\/2027 : rechargez/.test(b.deplacer('PLEIN05', '2027-03-16', '2027-03-19').error || ''));
  V('la récup d\'un collègue ne se déplace pas (PLEIN06 n\'a rien le 15)', b.deplacer('PLEIN06', '2027-03-15', '2027-03-19').success === false && b.lireGarde('PLEIN05', '2027-03-15') === 'R');
  b = mondeR(Object.assign({ auj: '2027-03-17' }, R5));
  V('une récup passée ne se déplace plus', /passée/.test(b.deplacer('PLEIN05', '2027-03-15', '2027-03-19').error || ''));
  /* (19/12/2026 — décision du responsable) Même préavis de 7 jours que les vacances et le temps partiel,
     pour le jour quitté comme pour le jour choisi. Récup le lundi 15/03, déplacée vers le vendredi 19/03. */
  b = mondeR(Object.assign({ auj: '2027-03-01' }, R5));
  V('14 jours avant : la récup se déplace', b.deplacer('PLEIN05', '2027-03-15', '2027-03-19').success === true);
  b = mondeR(Object.assign({ auj: '2027-03-08' }, R5));
  V('exactement 7 jours avant (aujourd\'hui le 8, récup le 15) : encore possible', b.deplacer('PLEIN05', '2027-03-15', '2027-03-19').success === true);
  b = mondeR(Object.assign({ auj: '2027-03-09' }, R5));
  { const r = b.deplacer('PLEIN05', '2027-03-15', '2027-03-19');
    V('6 jours avant (aujourd\'hui le 9) : refusé, « demandez au comité », rien ne bouge', r.success === false && r.refus === true
      && /Votre récupération du 15\/03\/2027 est dans moins de 7 jours : elle ne se déplace plus ici\. Demandez au comité\./.test(r.error || '')
      && b.lireGarde('PLEIN05', '2027-03-15') === 'R' && b.lireGarde('PLEIN05', '2027-03-19') === '' && b.declencheurs.length === 0, r); }
  b = mondeR(Object.assign({ auj: '2027-03-05' }, R5));
  { const r = b.deplacer('PLEIN05', '2027-03-15', '2027-03-11');
    V('vers un jour à moins de 7 jours (aujourd\'hui le 5, vers le 11) : refusé, « demandez au comité »', r.success === false
      && /Le 11\/03\/2027 n'est pas possible : c'est dans moins de 7 jours, demandez au comité\./.test(r.error || '') && b.lireGarde('PLEIN05', '2027-03-15') === 'R', r); }
  b = mondeR(Object.assign({ auj: '2027-03-05' }, R5));
  V('vers le jour même du délai (aujourd\'hui le 5, vers le 12) : accepté', b.deplacer('PLEIN05', '2027-03-15', '2027-03-12').success === true);
  b = mondeR(Object.assign({ auj: '2027-03-05' }, R5));
  V('aujourd\'hui même : « jour passé »', /jour passé/.test(b.deplacer('PLEIN05', '2027-03-15', '2027-03-05').error || ''));
  V('contre-preuve : la version d\'avant n\'avait aucun délai pour la récup', (() => { let av = null;
    try { av = require('child_process').execSync('git show c82de9c:gas/echanges.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
    return !!av && !/limitePreavis/.test(av) && /limitePreavis/.test(SRC_ECH); })());
  /* L'écran : les vraies fonctions de la page, avec une date du jour réglée. */
  { const cx = vm.createContext({ console });
    const PG = '../indispos.html';
    vm.runInContext("var dits = []; function tpxAujourdhui(){ return '2027-03-09'; } function rcxDire(t, e){ dits.push(t); } function rcxRendre(){}"
      + " var RCX_ETIQ = {}; var RCX_MOIS_C = ['janv','févr','mars','avr','mai','juin','juil','août','sept','oct','nov','déc'];"
      + " var RCX = { annee: 2027, raw: { '2027-03-12': 17, '2027-03-16': 17 }, seuils: { alerte: 13, confort: 15 }, feries: new Set(), jours: { '2027-03-15': 'R', '2027-03-29': 'R' },"
      + " recups: {}, rea1: new Set(), fixes: [], cur: '2027-03-29', choisi: null, preavis: 7, limite: '2027-03-16' };", cx);
    ['rcxJoli', 'rcxCap', 'rcxEtat', 'rcxCarte', 'rcxClic'].forEach(n => vm.runInContext(extraireFonction(PG, n), cx));
    const e = ds => vm.runInContext('JSON.parse(JSON.stringify(rcxEtat(' + JSON.stringify(ds) + ')))', cx);
    V('écran : un jour à moins de 7 jours porte l\'étiquette « - 7 J », il n\'est pas vert', e('2027-03-12').s === 'bloque' && e('2027-03-12').b[0] === '- 7 J' && e('2027-03-12').proche === true, e('2027-03-12'));
    V('écran : le premier jour hors délai (le 16) est vert', e('2027-03-16').s === 'libre', e('2027-03-16'));
    vm.runInContext("rcxClic('2027-03-12')", cx);
    V('écran : le toucher dit « demandez au comité »', /est dans moins de 7 jours : une récup ne s'y pose plus ici\. Demandez au comité\./.test(vm.runInContext('dits.join("|")', cx)), vm.runInContext('dits', cx));
    const c15 = vm.runInContext("rcxCarte('2027-03-15')", cx), c29 = vm.runInContext("rcxCarte('2027-03-29')", cx);
    V('écran : la récup du 15 (dans 6 jours) n\'a plus de bouton Déplacer, elle dit « demandez au comité »', !/rcx-btn/.test(c15) && /Moins de 7 jours :<br>demandez au comité/.test(c15), c15);
    V('écran : la récup du 29 garde son bouton Déplacer', /rcx-btn/.test(c29) && !/demandez au comité/.test(c29)); }
  b = mondeR({ gardes: R5.gardes, liens: R5.liens, rea1: [['12', '22/03/2027', '26/03/2027', 'PLEIN05', 'ZORRO']] });
  V('sa semaine Réa 1 : refusé', /semaine Réa 1/.test(b.deplacer('PLEIN05', '2027-03-15', '2027-03-23').error || ''), b.deplacer('PLEIN05', '2027-03-15', '2027-03-23'));
  V('hors de l\'année : refusé', /hors de l'année 2027/.test(b.deplacer('PLEIN05', '2027-03-15', '2028-01-10').error || ''));
}

console.log('\n═══ RM3 · l\'action passe par le routeur : MAR seulement ═══');
{
  const b = mondeR(R5);
  const rep = (u) => JSON.parse(JSON.stringify(vm.runInContext(`_act_deplacerRecup({ payload: ${JSON.stringify({ year: 2027, avant: '2027-03-15', date: '2027-03-19' })}, user: ${JSON.stringify(u)} })`, b.ctx)));
  const adm = rep({ role: 'admin', id: 'ADMIN' });
  V('le code du comité est refusé', adm && adm.success === false && b.lireGarde('PLEIN05', '2027-03-15') === 'R', adm);
  const mar = rep({ role: 'mar', id: 'PLEIN05' });
  V('le MAR obtient le déplacement', mar && mar.success === true && b.lireGarde('PLEIN05', '2027-03-19') === 'R', mar);
  const IND = fs.readFileSync('../gas/Indispos.gs', 'utf8'), MIR = fs.readFileSync('../gas/miroir.gs', 'utf8');
  V('l\'action est sous le verrou d\'écriture', /WRITE_ACTIONS_LOCK = new Set\(\[[\s\S]*'deplacerRecup'[\s\S]*?\]\);/.test(IND));
  V('la copie rapide suit (planning, gardes, clé de pose)', /deplacerRecup:\s*\['indispos', 'gardes', 'planning'\]/.test(MIR));
}

console.log('\n═══ RM4 · TP d\'un collègue : la récup cède (à plus de 7 jours) et l\'écran dit « décalée » ═══');
{
  // 16 présents − 2 récups = 14 : un TP du POSEUR ne serait pas vert ; les deux récups partent.
  const b = mondeR({ gardes: [['PLEIN05', '2027-03-15', 'R'], ['PLEIN06', '2027-03-15', 'R'], ['PLEIN05', '2027-03-13', 'G']], liens: [['2027-03-13', 'PLEIN05', '2027-03-15']], auj: '2027-02-01' });
  const plan = JSON.parse(JSON.stringify(vm.runInContext(`_tpLibererRecups_(2027, '2027-03-15', 'POSEUR', 2, null, 'POSEUR', 'temps partiel')`, b.ctx)));
  const p5 = plan && plan.find(p => p.med === 'PLEIN05');
  V('la récup de PLEIN05 part ailleurs', p5 && p5.date && p5.date !== '2027-03-15' && b.lireGarde('PLEIN05', p5.date) === 'R', plan);
  const l = b.lien('PLEIN05');
  V('LIENS_R garde la trace : décalée le (aujourd\'hui), de (ancienne date), à (nouvelle)', l[3] === '2027-02-01' && l[4] === '2027-03-15' && l[5] === p5.date, l);
  let x = JSON.parse(JSON.stringify(vm.runInContext('_recupsLiensParMar_(2027)', b.ctx)));
  V('l\'écran le reçoit : { samedi, decaleLe, decaleDe } sur la nouvelle date', x.PLEIN05 && x.PLEIN05[p5.date] && x.PLEIN05[p5.date].samedi === '2027-03-13' && x.PLEIN05[p5.date].decaleDe === '2027-03-15' && x.PLEIN05[p5.date].decaleLe === '2027-02-01', x);
  const cible = p5.date === '2027-03-23' ? '2027-03-24' : '2027-03-23';
  const r = b.deplacer('PLEIN05', p5.date, cible);
  x = JSON.parse(JSON.stringify(vm.runInContext('_recupsLiensParMar_(2027)', b.ctx)));
  V('le MAR la redéplace : la marque « décalée » s\'efface', r.success && x.PLEIN05[cible] && !x.PLEIN05[cible].decaleLe, [r, x.PLEIN05]);
  V('contre-épreuve : une marque qui ne désigne plus la date actuelle du R ne ressort pas', (() => {
    const sh = b.cl.getSheetByName('LIENS_R_2027'); const v = sh.getDataRange().getValues(); const i = v.findIndex(l => l[1] === 'PLEIN05');
    sh.getRange(i + 1, 4, 1, 3).setValues([['2027-02-01', '2027-03-15', '2027-04-01']]);
    const y = JSON.parse(JSON.stringify(vm.runInContext('_recupsLiensParMar_(2027)', b.ctx)));
    return y.PLEIN05[cible] && !y.PLEIN05[cible].decaleLe; })());
}

console.log('\n═══ RM5 · la clé de pose porte ce qu\'il faut à l\'écran ═══');
{
  const b = mondeR({ gardes: [['PLEIN05', '2027-03-15', 'R'], ['PLEIN06', '2027-03-15', 'R'], ['PLEIN05', '2027-03-13', 'G']], liens: [['2027-03-13', 'PLEIN05', '2027-03-15']], auj: '2027-01-10' });
  const k = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027)))', b.ctx);
  V('écran TP/vacances : les deux récups à plus de 7 jours comptent présentes (16)', k.presents['2027-03-15'] === 16, k.presents['2027-03-15']);
  V('`cedes` dit combien ont été ajoutées (2) : l\'écran des récups retrouve 14', k.cedes && k.cedes['2027-03-15'] === 2 && k.presents['2027-03-15'] - k.cedes['2027-03-15'] === 14, k.cedes);
  V('chaque MAR reçoit ses récups et leur samedi (parMar.recups)', k.parMar.PLEIN05.recups && k.parMar.PLEIN05.recups['2027-03-15'] && k.parMar.PLEIN05.recups['2027-03-15'].samedi === '2027-03-13', k.parMar.PLEIN05.recups);
  V('…et rien de ceux des autres (PLEIN06 n\'a pas de lien)', JSON.stringify(k.parMar.PLEIN06.recups) === '{}', k.parMar.PLEIN06.recups);
}

/* ═══ La vraie page, pilotée ═══ */
const { JSDOM, VirtualConsole } = require('jsdom');
async function ouvrir(cle, repondre, qui) {
  qui = qui || 'PLEIN05';
  const srcW = fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W =');
  const wctx = vm.createContext({ console, JSON, Object, String, Number, Array, Math, Set, RegExp, Date, Promise,
    crypto: require('crypto').webcrypto, TextEncoder, Response, Request, Headers, URL });
  wctx.globalThis = wctx; vm.runInContext(srcW, wctx);
  const WK = wctx.__W, crypto = require('crypto'), CODE = 'CODE1';
  const M = new Map();
  M.set('acces', JSON.stringify({ users: [{ h: crypto.createHash('sha256').update(CODE).digest('hex'),
    id: qui, role: 'mar', name: 'DR ' + qui, initials: 'PL', quotite: 100, tpFixe: false }],
    phaseTp: { actif: true, annee: 2027, annees: [2027] }, indisposYear: 2027 }));
  M.set('pose_tp_2027', JSON.stringify(cle));
  const KV = { get: async k => M.has(k) ? M.get(k) : null, put: async (k, v) => { M.set(k, v); }, delete: async k => { M.delete(k); },
               list: async o => ({ keys: [...M.keys()].filter(k => k.startsWith(o.prefix || '')).map(name => ({ name })) }) };
  const env = { KV, PUSH_TOKEN: 'JETON' };
  const vc = new VirtualConsole(), erreurs = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  const dom = new JSDOM(fs.readFileSync('../indispos.html', 'utf8'), { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/indispos.html?recup=1', pretendToBeVisual: true,
    beforeParse: win => {
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      win.Element.prototype.scrollIntoView = () => {}; win.scrollTo = () => {};
      win.eval(fs.readFileSync('../partage/session.js', 'utf8'));
      win.eval(fs.readFileSync('../partage/portail.js', 'utf8'));
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = () => true;
  w.__envois = [];
  w.fetch = async (url, opt) => {
    const u = String(url);
    if (u.includes('workers.dev')) return WK.fetch(new Request('https://worker' + u.replace(/^https:\/\/[^/]+/, ''), { method: 'POST', body: opt.body }), env);
    const p = JSON.parse(opt.body || '{}'); w.__envois.push(p);
    return { ok: true, json: async () => repondre(p) };
  };
  await new Promise(r => setTimeout(r, 300));
  await w.doLogin(CODE, true);
  await new Promise(r => setTimeout(r, 300));
  return { w, erreurs };
}


(async function () {
  console.log('\n═══ RM6 · la vraie page ?recup=1 : liste, calendrier, refus, enregistrement ═══');
  const b = mondeR({ gardes: R5.gardes.concat([['PLEIN06', '2027-03-17', 'V']]), liens: R5.liens, auj: '2026-12-07' });
  const cle = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027)))', b.ctx);
  const envois = [];
  const { w, erreurs } = await ouvrir(cle, p => {
    envois.push(p);
    if (p.action === 'deplacerRecup') return JSON.parse(JSON.stringify(vm.runInContext(`deplacerRecupMar_({ role: 'mar', id: 'PLEIN05' }, ${JSON.stringify(p)})`, b.ctx)));
    return { success: false, error: 'non simulé' };
  });
  const d = w.document;
  V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 3));
  V('l\'écran des récups est affiché (ni campagne, ni vacances, ni TP)', d.getElementById('recApp').style.display === 'block' && d.getElementById('vacApp').style.display !== 'block' && d.getElementById('tpApp').style.display !== 'block');
  V('le titre de l\'en-tête est « Mes récups »', d.querySelector('.header-title').textContent === 'Mes récups');
  const carte = d.querySelector('.rcx-c');
  V('la récup est listée avec son samedi', carte && /15 mars/.test(carte.textContent) && /samedi 13 mars travaillé/.test(carte.textContent), carte && carte.textContent);
  V('le seuil vient du classeur (15), pas du code', /au moins 15 présents/.test(d.querySelector('#recApp .vcx-phase').textContent));
  carte.querySelector('.rcx-btn').click();
  V('Déplacer ouvre le calendrier sur le mois de la récup', /Mars 2027/.test(d.querySelector('#recApp .month-title').textContent) && d.querySelector('.header-title').textContent === 'Déplacer ma récup');
  const c = ds => d.querySelector('#rcxGrid [data-ds="' + ds + '"]');
  V('sa récup actuelle est marquée « à bouger »', c('2027-03-15').classList.contains('r') && /À BOUGER/.test(c('2027-03-15').textContent));
  V('un jour à 16 présents est vert et affiche 15 (présents APRÈS la récup)', c('2027-03-16').classList.contains('libre') && /15/.test(c('2027-03-16').querySelector('.vcx-e').textContent), c('2027-03-16').outerHTML);
  V('le jour où un collègue est en vacances (15) est noir, 14', c('2027-03-17').classList.contains('ferme') && c('2027-03-17').querySelector('.vcx-e').textContent === '14');
  V('le samedi de garde est un week-end (non touchable)', c('2027-03-13').classList.contains('we'));
  c('2027-03-17').click();
  V('toucher un jour noir : message en rouge, rien de choisi', d.getElementById('rcxHint').classList.contains('err') && /il resterait 14 présents/.test(d.getElementById('rcxHint').textContent) && d.getElementById('rcxBs').disabled);
  c('2027-03-16').click();
  V('toucher un jour vert : choisi, Enregistrer actif', c('2027-03-16').classList.contains('r') && /CHOISI/.test(c('2027-03-16').textContent) && !d.getElementById('rcxBs').disabled && /AVANT/.test(c('2027-03-15').textContent));
  await w.rcxEnregistrer();
  const env = envois.find(p => p.action === 'deplacerRecup');
  V('l\'envoi porte l\'année, l\'ancienne et la nouvelle date', env && env.year === 2027 && env.avant === '2027-03-15' && env.date === '2027-03-16', env);
  V('le classeur a bougé (serveur réel)', b.lireGarde('PLEIN05', '2027-03-15') === '' && b.lireGarde('PLEIN05', '2027-03-16') === 'R');
  V('la confirmation s\'affiche, la liste montre la nouvelle date', d.getElementById('rcxSheet').classList.contains('show') && /16 mars/.test(d.querySelector('.rcx-c').textContent) && /Le planning est à jour\./.test(d.getElementById('rcxRecap').textContent));
  /* (19/12/2026) Texte faux retiré : une récupération ne part pas vers les secrétaires (le serveur l'écarte du mail). */
  V('ni la confirmation ni l\'écran ne disent que le secrétariat est prévenu', !/secrétariat/i.test(d.getElementById('rcxRecap').textContent) && !/secrétariat/i.test(d.getElementById('rcxCorps') ? d.getElementById('rcxCorps').textContent : d.body.textContent.replace(d.getElementById('vcxRecap') ? d.getElementById('vcxRecap').textContent : '', '')));
  V('…et c\'est vrai côté serveur : le code « R » n\'est pas un statut envoyé aux secrétaires', (() => { const g = require('fs').readFileSync(require('path').join(__dirname, '..', 'gas', 'code.gs'), 'utf8');
    const f = g.slice(g.indexOf('function _paieCode_'), g.indexOf('function _paieCodeJour_')); return f.length > 50 && !/'R'/.test(f) && /return '';/.test(f); })());

  console.log('\n═══ RM7 · la vraie page : un refus du serveur est dit, rien ne change à l\'écran ═══');
  {
    const b2 = mondeR(R5);
    const cle2 = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027)))', b2.ctx);
    const { w: w2 } = await ouvrir(cle2, p => {
      // Entre-temps un collègue a pris des vacances le 16 : le serveur juge sur l'état réel.
      if (p.action === 'deplacerRecup') { const sh = b2.cl.getSheetByName('GARDES_2027'), v = sh.getDataRange().getValues();
        sh.getRange(v.findIndex(l => l[0] === 'PLEIN07') + 1, 1 + vm.runInContext("buildDateToCol(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GARDES_2027').getDataRange().getValues(), 2027)['2027-03-16']", b2.ctx)).setValue('V');
        return JSON.parse(JSON.stringify(vm.runInContext(`deplacerRecupMar_({ role: 'mar', id: 'PLEIN05' }, ${JSON.stringify(p)})`, b2.ctx))); }
      return { success: false };
    });
    const d2 = w2.document;
    d2.querySelector('.rcx-btn').click();
    d2.querySelector('#rcxGrid [data-ds="2027-03-16"]').click();
    await w2.rcxEnregistrer();
    V('le refus est affiché en rouge avec le motif du serveur', /il resterait 14/.test(d2.getElementById('rcxHint').textContent) && d2.getElementById('rcxHint').classList.contains('err'), d2.getElementById('rcxHint').textContent);
    V('la récup reste au 15, dans le classeur comme à l\'écran', b2.lireGarde('PLEIN05', '2027-03-15') === 'R' && /À BOUGER/.test(d2.querySelector('#rcxGrid [data-ds="2027-03-15"]').textContent));
  }

  console.log('\n═══ RM8 · la vraie page : « Récup décalée » quand le TP d\'un collègue est passé avant ═══');
  {
    const b3 = mondeR({ gardes: [['PLEIN05', '2027-03-15', 'R'], ['PLEIN06', '2027-03-15', 'R'], ['PLEIN05', '2027-03-13', 'G']], liens: [['2027-03-13', 'PLEIN05', '2027-03-15']], auj: '2026-12-07' });
    vm.runInContext(`_tpLibererRecups_(2027, '2027-03-15', 'POSEUR', 2, null, 'POSEUR', 'temps partiel')`, b3.ctx);
    const cle3 = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027)))', b3.ctx);
    const { w: w3, erreurs: e3 } = await ouvrir(cle3, () => ({ success: false }));
    const al = w3.document.querySelector('.rcx-alerte');
    V('aucune erreur JavaScript', e3.length === 0, e3.slice(0, 3));
    V('le bandeau dit quoi, quand et la nouvelle date, sans nom', al && /Récup décalée/.test(al.textContent) && /lundi 15 mars/.test(al.textContent) && /samedi 13 mars/.test(al.textContent) && !/POSEUR/.test(al.textContent), al && al.textContent);
    V('la carte porte « Décalée le 07/12 »', /Décalée le 07\/12/.test(w3.document.querySelector('.rcx-c').textContent));
  }

  console.log('\n═══ RM9 · l\'entrée : « Gérer mes récups de samedi » dans les deux tuiles ═══');
  {
    const INDEX = fs.readFileSync('../index.html', 'utf8');
    const blocTuile = cle => { const i = INDEX.indexOf("{ key:'" + cle + "'"); return INDEX.slice(i, INDEX.indexOf('] },', i)); };
    ['vac', 'tp'].forEach(t => V('tuile « ' + t + ' » : le choix mène à indispos.html?recup=1, avant « Mon récapitulatif »',
      /Gérer mes récups de samedi[\s\S]*href:'indispos\.html\?recup=1'[\s\S]*Mon récapitulatif/.test(blocTuile(t))));
    V('pas de tuile à part (décision du responsable : « peu utilisé »)', !/key:'recups'/.test(INDEX));
  }

  console.log('\n═══ RM10 · la carte « Nouveau » : une fois par appareil, une carte à la fois ═══');
  {
    const ANN = fs.readFileSync('../partage/annonce_version.js', 'utf8');
    const page = (vue, nouv) => {
      const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'dangerously', url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true });
      const w = dom.window; w.SITE_VERSION = 'v2.24.0';
      if (vue) w.localStorage.setItem('pmVersionMajeureVue', vue);
      if (nouv) w.localStorage.setItem('pmNouveautesVues', nouv);
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
      w.eval(ANN); return w;
    };
    const carte = w => w.document.querySelector('.av-fond');
    let w = page('2');
    V('pose libre fermée : pas de carte, rien n\'est retenu', w.AnnonceVersion.verifier({ poseOuverte: false }) === false && !carte(w) && !w.localStorage.getItem('pmNouveautesVues'));
    V('pose ouverte : la carte « Nouveau » s\'ouvre', w.AnnonceVersion.verifier({ poseOuverte: true, libelleTuile: 'Mes vacances et TP' }) === true && !!carte(w));
    const t = carte(w).textContent;
    V('elle dit « Nouveau », le titre et deux lignes claires (où, quand)', /Nouveau/.test(t) && /Vos récups de samedi, en libre-service/.test(t)
      && carte(w).querySelectorAll('.av-liste li').length === 2 && /Mes vacances et TP → Gérer mes récups de samedi/.test(t) && /au moins 15 présents après votre récup/.test(t), t);
    V('deux boutons : « Voir mes récups » et « Plus tard »', /Voir mes récups/.test(carte(w).querySelector('.av-btn').textContent) && !!carte(w).querySelector('.av-tard'));
    V('rappelée dans la même ouverture : toujours une seule carte', w.AnnonceVersion.verifier({ poseOuverte: true }) === false && w.document.querySelectorAll('.av-fond').length === 1);
    w = page('2', w.localStorage.getItem('pmNouveautesVues'));
    V('ouverture suivante sur le même appareil : plus de carte', w.AnnonceVersion.verifier({ poseOuverte: true }) === false && !carte(w));
    w = page(null);
    w.SITE_VERSION = 'v2.24.0';
    const v1 = w.AnnonceVersion.verifier({ poseOuverte: true });
    V('appareil qui n\'a jamais vu la v2 : la carte de version d\'abord, pas les deux à la fois', v1 === true && w.document.querySelectorAll('.av-fond').length === 1 && /version 2\.0/.test(carte(w).textContent)
      && w.AnnonceVersion.verifier({ poseOuverte: true }) === false && !w.localStorage.getItem('pmNouveautesVues'));
    w = page('2');
    w.AnnonceVersion.verifier({ poseOuverte: true, libelleTuile: 'Mes vacances' });
    V('profil temps plein : « Mes vacances → Gérer mes récups de samedi »', /Mes vacances → Gérer mes récups de samedi/.test(carte(w).textContent));
    w.document.querySelector('.av-tard').click();
    await new Promise(r => setTimeout(r, 600));
    V('« Plus tard » ferme la carte (elle ne revient pas)', !carte(w) && /recups-samedi/.test(w.localStorage.getItem('pmNouveautesVues')));
  }

  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
