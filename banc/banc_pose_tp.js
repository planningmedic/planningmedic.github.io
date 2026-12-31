/* ═══ BANC — POSE DES TEMPS PARTIELS APRÈS GÉNÉRATION (lot 1, 22/08/2026) ═══
   Le socle serveur du chantier TP : phase déduite (_phaseTp_), routage d'année,
   verrou par type sur saveIndispos, et le juge de bande (_poserTp_) qui tranche
   chaque jour NOUVEAU sur l'état réel du classeur — vert ≥ 15 → TP validé,
   jaune 13-14 → TPA (sous réserve), noir ≤ 12 → refus.
   Tout le code exécuté ici est EXTRAIT des fichiers livrés, bloc routeur
   compris : recopier la logique dans le test prouverait le test, pas le code.
   Les seuils 15 / 13 / 12 sont VERROUILLÉS en dur dans les vérifications. */
const vm = require('vm'), fs = require('fs');
const __attentes = [];   // (01/12/2026) vérifications qui attendent une promesse (tpcEnvoyer)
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
  /* (09/12/2026) Un TP NOUVEAU de campagne attend le staff vacances et un jour vert
     (banc_tp_apres_staff.js). Ce monde de 16 médecins sert à d'autres règles : le staff
     y est tenu et les seuils de campagne sont à sa taille, sauf demande contraire. */
  if (opts.campagne && !opts.staffNonTenu) cfg.push(['STAFF_VACANCES_FAIT', '2027']);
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
  /* (14/12/2026) Une campagne de saisie se tient AVANT la génération : depuis qu'INDISPOS
     est figé dès que GARDES_{Y} existe (banc_indispos_fige.js), un monde « campagne »
     n'a pas de GARDES_2027, sauf demande expresse (gardes2027: true). */
  if (opts.campagne ? opts.gardes2027 === true : opts.gardes2027 !== false) {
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
  /* (27/11/2026) La réponse garde getContent(), comme la vraie : le lot de décisions relit la réponse de chaque décision par là. */
  vm.runInContext('const ContentService = { MimeType:{JSON:1}, createTextOutput: s => ({ setMimeType: () => Object.defineProperty(JSON.parse(s), "getContent", { value: () => s, enumerable: false }) }) };', ctx);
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
  vm.runInContext(extraireConst('CAMPAGNE_SORTIES_DE_GARDE'), ctx);
  vm.runInContext(extraireConst('VAC_PREAVIS_JOURS'), ctx);   // (19/12/2026) le temps partiel a le préavis des vacances
  if (opts.campagne && !opts.gardes && !opts.seuilsReels) vm.runInContext('function getSeuils(){ return { SEUIL_PRESENCE_ALERTE: 8, SEUIL_PRESENCE_CONFORT: 10 }; }', ctx);
  ['_indisposOuverte_', '_indisposFigees_', '_staffVacancesFait_', '_finSaisieIndispos_', '_saisieClose_', '_libelleFinSaisie_', 'getIndisposYear', '_phaseTp_', 'getIndisposForDoctor', 'saveIndisposForDoctor',
   '_fusionIndispos_', '_loadQuotasConges', 'getQuotasConges', '_tpFixeDe_', '_quotiteDe_', '_quotiteDatee_', '_quotaTpDe_', '_tpDepuisDe_',
   '_tpFermesEntete_', '_tpFermesSheet_', '_tpFermes_', '_tpFermerJour_', '_tpRouvrirJour_', '_tpRouvrirSiLibere_', '_tpJourLisible_', '_tpNotifier_',
  '_tpGrilleEcrire_', '_tpGrilleLire_', '_tpRetirerDIndispos_', '_tpRepublier_', 'tpRepublicationDifferee',
   '_tpDemandesSheet_', '_tpDemandes_', '_tpDemandeAjouter_', '_tpDemandeRetirer_',
   '_tpMondePresence_', '_poseInconnu_', '_poserTp_', '_error', '_vacJoursFixes_', '_vacPlusJours_', '_staffVacancesFait_', '_presenceCampagne_'].forEach(n =>
    vm.runInContext(extraireFonction('../gas/Indispos.gs', n), ctx));
  /* (10/11/2026) Onglet HISTORIQUE : la vraie fonction, extraite du fichier livré. */
  vm.runInContext(extraireConst('HISTORIQUE_ONGLET'), ctx);
  vm.runInContext(extraireConst('HISTORIQUE_ENTETE'), ctx);
  vm.runInContext(extraireFonction('../gas/Indispos.gs', 'historiser_'), ctx);
  vm.runInContext(extraireBlocHandler(), ctx);
  const appel = (payload, user) => vm.runInContext(
    `handlerSaveIndispos('saveIndispos', ${JSON.stringify(payload)}, ${JSON.stringify(user)})`, ctx);
  const lireInd = (id, annee) => vm.runInContext(`getIndisposForDoctor('${id}', ${annee})`, ctx);
  return { cl, ctx, appel, lireInd, envois, republications, declencheurs,
           file: () => JSON.parse(propsSim['TP_ANNEES_A_REPUBLIER'] || '[]'),
           jouerDifferee: () => vm.runInContext('tpRepublicationDifferee()', ctx),
           lireGarde: (id, ds) => vm.runInContext(`_tpGrilleLire_(2027, ${JSON.stringify(id)})[${JSON.stringify(ds)}] || ''`, ctx),
           demandes: () => vm.runInContext('JSON.parse(JSON.stringify(_tpDemandes_(2027)))', ctx) };
}
const MAR = { role: 'mar', id: 'POSEUR' };
const ADMIN = { role: 'admin', id: 'ADMIN' };

/* (11/09/2026) LE QUOTA D'INDISPONIBILITÉS, PROUVÉ SUR LE VRAI HANDLER.
   Le seuil de 25 vient d'une mesure : à 36 par MAR, toutes posées en week-end,
   l'équité tient encore ; à 37 elle décroche sur les trois tirages. 25 laisse
   30 % de marge. Ce qui est vérifié ici n'est pas le chiffre mais la RÈGLE :
   que le serveur refuse au-delà, et qu'il compte sur l'état fusionné — sans
   quoi on poserait 25 jours par appel, autant de fois qu'on veut. */
console.log('\n═══ PT00 bis · (08/12/2026) campagne : un écran en retard n\'efface plus les jours qu\'il ignore ═══');
{
  /* Le scénario réel : un MAR saisit 5 jours et enregistre ; il rouvre l'écran deux minutes plus
     tard, la copie rapide n'a pas suivi, ses 5 jours n'y sont pas ; il en ajoute un 6e. L'écran
     envoie « tous mes jours : le 6e » — et le serveur effaçait les 5 premiers. */
  const cinq = { '2027-03-01': 'INDISPO', '2027-03-02': 'INDISPO', '2027-03-03': 'SOUHAIT', '2027-03-04': 'INDISPO', '2027-03-08': 'INDISPO' };
  const nb = (b) => { const lu = b.lireInd('POSEUR', 2027); return Object.keys(lu).filter(d => lu[d]).length; };

  const avant = monde({ campagne: true });
  avant.appel({ indispos: cinq }, MAR);
  avant.appel({ indispos: { '2027-03-09': 'INDISPO' } }, MAR);                       // page d'avant : pas de `connus`
  V('contre-épreuve — page d\'avant (sans `connus`) : les 5 premiers jours sont effacés (le défaut)', nb(avant) === 1, avant.lireInd('POSEUR', 2027));

  const b = monde({ campagne: true });
  const r1 = b.appel({ indispos: cinq, connus: [] }, MAR);
  V('5 jours saisis, 5 enregistrés', nb(b) === 5 && r1.success === true, b.lireInd('POSEUR', 2027));
  V('la réponse rend l\'état réel', r1.indispos && Object.keys(r1.indispos).length === 5 && r1.indispos['2027-03-03'] === 'SOUHAIT', r1.indispos);
  V('rien de conservé ni de refusé à signaler', r1.conserves.length === 0 && r1.refuses.length === 0, r1);
  const r2 = b.appel({ indispos: { '2027-03-09': 'INDISPO' }, connus: [] }, MAR);     // écran en retard : il ne connaît aucun des 5
  V('écran en retard + un 6e jour : les 6 sont en base', nb(b) === 6, b.lireInd('POSEUR', 2027));
  V('…le serveur dit lesquels il a conservés (5)', r2.conserves.length === 5 && r2.conserves.indexOf('2027-03-03') !== -1, r2.conserves);
  V('…et rend les 6 à l\'écran, souhait compris', Object.keys(r2.indispos).length === 6 && r2.indispos['2027-03-03'] === 'SOUHAIT' && r2.indispos['2027-03-09'] === 'INDISPO', r2.indispos);

  /* Un retrait VOULU reste un retrait : l'écran connaissait le jour et ne l'envoie plus. */
  const six = Object.keys(b.lireInd('POSEUR', 2027)).filter(d => b.lireInd('POSEUR', 2027)[d]);
  const photo = {}; six.filter(d => d !== '2027-03-04').forEach(d => { photo[d] = b.lireInd('POSEUR', 2027)[d]; });
  const r3 = b.appel({ indispos: photo, connus: six }, MAR);
  V('jour connu de l\'écran et retiré de la photo : il est retiré', nb(b) === 5 && b.lireInd('POSEUR', 2027)['2027-03-04'] === undefined && r3.conserves.length === 0, b.lireInd('POSEUR', 2027));

  /* Écran en retard d'UNE partie seulement : il connaît 2 jours, en retire 1, en ajoute 1. */
  const c = monde({ campagne: true });
  c.appel({ indispos: cinq, connus: [] }, MAR);
  const r4 = c.appel({ indispos: { '2027-03-01': 'INDISPO', '2027-03-10': 'INDISPO' }, connus: ['2027-03-01', '2027-03-02'] }, MAR);
  const lu4 = c.lireInd('POSEUR', 2027);
  V('connu et gardé → reste ; connu et retiré → retiré ; inconnu → conservé ; nouveau → ajouté',
    lu4['2027-03-01'] === 'INDISPO' && lu4['2027-03-02'] === undefined && lu4['2027-03-03'] === 'SOUHAIT' && lu4['2027-03-04'] === 'INDISPO'
    && lu4['2027-03-08'] === 'INDISPO' && lu4['2027-03-10'] === 'INDISPO' && r4.conserves.length === 3, [lu4, r4.conserves]);

  /* Les jours conservés comptent dans le quota AVANT les nouveaux : on ne dépasse jamais. */
  const q = monde({ campagne: true });
  const Qi = vm.runInContext('QUOTA_INDISPO', q.ctx);
  const semaine = (mois, n) => { const o = {}; let k = 0, pris = 0;
    while (pris < n && k < 300) { const d = new Date(Date.UTC(2027, mois, 1)); d.setUTCDate(d.getUTCDate() + k); k++;
      const w = d.getUTCDay(); if (w === 0 || w === 5 || w === 6) continue; o[d.toISOString().slice(0, 10)] = 'INDISPO'; pris++; }
    return o; };
  q.appel({ indispos: semaine(1, Qi), connus: [] }, MAR);
  const r5 = q.appel({ indispos: semaine(8, 3), connus: [] }, MAR);                    // écran en retard : il croit n'avoir rien posé
  const lu5 = q.lireInd('POSEUR', 2027);
  V('quota plein + écran en retard qui ajoute 3 jours : le quota tient (' + Qi + ')', Object.keys(lu5).filter(d => lu5[d] === 'INDISPO').length === Qi, Object.keys(lu5).length);
  V('…les jours déjà enregistrés sont gardés, les 3 nouveaux refusés ET signalés', r5.conserves.length === Qi && r5.refuses.length === 3 && Object.keys(semaine(8, 3)).every(d => lu5[d] === undefined), [r5.conserves.length, r5.refuses]);

  /* Les cases du comité ne sont pas « conservées » : la fusion les garde déjà, rien à signaler. */
  const k = monde({ campagne: true, indispos: [['POSEUR', '2027-04-12', 'VAC'], ['POSEUR', '2027-04-13', 'VM']] });
  const r6 = k.appel({ indispos: { '2027-04-20': 'INDISPO' }, connus: [] }, MAR);
  const lu6 = k.lireInd('POSEUR', 2027);
  V('vacances et demi-journée du comité : toujours là, et pas comptées comme « conservées »', lu6['2027-04-12'] === 'VAC' && lu6['2027-04-13'] === 'VM' && lu6['2027-04-20'] === 'INDISPO' && r6.conserves.length === 0, [lu6, r6.conserves]);

  /* Le comité écrit par son propre circuit : `connus` n'y change rien. */
  const a = monde({ campagne: true, indispos: [['POSEUR', '2027-04-12', 'VAC'], ['POSEUR', '2027-04-14', 'INDISPO']] });
  const r7 = a.appel({ doctorId: 'POSEUR', indispos: { '2027-04-19': 'VAC' }, connus: [] }, ADMIN);
  const lu7 = a.lireInd('POSEUR', 2027);
  V('comité : sa photo de vacances remplace les siennes comme avant, la saisie du MAR est intacte', lu7['2027-04-12'] === undefined && lu7['2027-04-19'] === 'VAC' && lu7['2027-04-14'] === 'INDISPO' && r7.conserves.length === 0, [lu7, r7.conserves]);
  const anc = require('child_process').execSync('git show 704a9fe:gas/indisponibilites.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 26 });
  V('contre-épreuve — serveur d\'avant : l\'enregistrement de campagne ignorait `connus`', !/conservesC/.test(anc));
}

console.log('\n═══ PT00 · le quota d\'indisponibilités tient côté serveur ═══');
{
  const b = monde({ campagne: true });
  const Q = vm.runInContext('QUOTA_INDISPO', b.ctx);
  V('le quota est lu du fichier livré (40 depuis le 06/10/2026)', Q === 40, Q);

  /* L'écran envoie TOUJOURS la carte complète, jamais un delta : ce qui n'y est
     pas est retiré. On teste donc comme il envoie. */
  /* Jours de SEMAINE uniquement : le quota général et le sous-quota week-end se
     testent séparément, sinon le second masque le premier. */
  const carte = (mois, n) => { const o = {}; let k = 0, pris = 0;
    while (pris < n && k < 300) { const d = new Date(Date.UTC(2027, mois, 1));
      d.setUTCDate(d.getUTCDate() + k); k++;
      const w = d.getUTCDay(); if (w === 0 || w === 5 || w === 6) continue;
      o[d.toISOString().slice(0, 10)] = 'INDISPO'; pris++; }
    return o; };
  const compte = (id, an) => { const lu = b.lireInd(id, an || 2027);
    return Object.keys(lu).filter(d => lu[d] === 'INDISPO').length; };

  b.appel({ indispos: carte(2, Q), annee: 2027 }, MAR);
  V(`${Q} envoyées, ${Q} enregistrées`, compte('POSEUR') === Q, compte('POSEUR'));

  /* Le cas qui compte : on en envoie DIX DE PLUS que le plafond. */
  b.appel({ indispos: carte(2, Q + 10), annee: 2027 }, MAR);
  V(`${Q + 10} envoyées, le serveur en garde ${Q}`, compte('POSEUR') === Q, compte('POSEUR'));

  /* Et le plafond n'est pas un compteur à sens unique : on redescend. */
  b.appel({ indispos: carte(2, 5), annee: 2027 }, MAR);
  V('on peut redescendre à 5', compte('POSEUR') === 5, compte('POSEUR'));
  b.appel({ indispos: carte(5, Q), annee: 2027 }, MAR);
  V('puis remonter au plafond sur d\'autres dates', compte('POSEUR') === Q, compte('POSEUR'));

  /* Le comité arbitre les cas particuliers : le plafonner l'obligerait à
     passer par le classeur. */
  /* Le sous-quota week-end (samedis et dimanches) se compte à part. À dire
     honnêtement : il ne protège pas de l'empilement volontaire — trois week-ends
     bloqués par tout le monde suffisent à casser la génération, bien en dessous
     de 8. Il borne l'empilement accidentel, et il est visible. */
  const QW = vm.runInContext('QUOTA_INDISPO_WE', b.ctx);
  V('le sous-quota week-end est lu du fichier livré (5 week-ends depuis le 05/10/2026)', QW === 5, QW);
  /* Vendredi, samedi, dimanche : les trois jours qui retirent d'un axe de garde.
     Le vendredi en fait partie parce que la garde de week-end est une unité
     vendredi+dimanche — le bloquer sort de l'unité entière, et l'oublier
     laissait une faille : une seule indisponibilité de vendredi évitait tout le
     week-end sans rien consommer du sous-quota. */
  const estWeJ = w => w === 0 || w === 5 || w === 6;
  const weekends = n => { const o = {}; let k = 0, pris = 0;
    while (pris < n && k < 364) { const d = new Date(Date.UTC(2027, 0, 4));
      d.setUTCDate(d.getUTCDate() + k); k++;
      if (!estWeJ(d.getUTCDay())) continue;
      o[d.toISOString().slice(0, 10)] = 'INDISPO'; pris++; }
    return o; };
  /* (05/10/2026) LE SOUS-QUOTA SE COMPTE EN WEEK-ENDS. Un week-end est touché dès
     qu'une indisponibilité tombe sur son vendredi, son samedi ou son dimanche ;
     poser les trois jours compte 1. Les cartes ci-dessous posent donc des
     week-ends ENTIERS (VSD), comme le fait un MAR qui bloque un week-end. */
  const vsd = (n, depart) => { const o = {}; let k = 0, pris = 0;
    while (pris < n && k < 364) { const d = new Date(Date.UTC(2027, 0, depart || 4));
      d.setUTCDate(d.getUTCDate() + k); k++;
      if (d.getUTCDay() !== 5) continue;
      for (let j = 0; j < 3; j++) { const x = new Date(d); x.setUTCDate(x.getUTCDate() + j); o[x.toISOString().slice(0, 10)] = 'INDISPO'; }
      pris++; }
    return o; };
  const cleWe = d => { const t = new Date(d + 'T12:00:00Z'), w = t.getUTCDay();
    if (w !== 0 && w !== 5 && w !== 6) return null;
    t.setUTCDate(t.getUTCDate() + (w === 5 ? 1 : w === 0 ? -1 : 0)); return t.toISOString().slice(0, 10); };
  const nbWe = lu => new Set(Object.keys(lu).filter(d => lu[d] === 'INDISPO').map(cleWe).filter(Boolean)).size;
  const b3 = monde({ campagne: true });
  const cpt3 = (filtre) => { const lu = b3.lireInd('POSEUR', 2027);
    return Object.keys(lu).filter(d => lu[d] === 'INDISPO' && (!filtre || filtre(d))).length; };
  const estWe = d => estWeJ(new Date(d + 'T12:00:00Z').getUTCDay());

  b3.appel({ indispos: vsd(QW), annee: 2027 }, MAR);
  V(`${QW} week-ends ENTIERS (VSD) passent : ${QW * 3} jours`, cpt3(estWe) === QW * 3 && nbWe(b3.lireInd('POSEUR', 2027)) === QW, cpt3(estWe));

  b3.appel({ indispos: vsd(QW + 3), annee: 2027 }, MAR);
  V(`${QW + 3} week-ends envoyés, ${QW} gardés`, nbWe(b3.lireInd('POSEUR', 2027)) === QW, nbWe(b3.lireInd('POSEUR', 2027)));
  V('et chacun garde ses trois jours', cpt3(estWe) === QW * 3, cpt3(estWe));

  /* Le cœur du changement : vendredi, samedi et dimanche d'un même week-end ne
     consomment qu'UN week-end. Avant, ils en consommaient trois sur huit. */
  const bU = monde({ campagne: true });
  const unSeul = vsd(1);
  Object.assign(unSeul, vsd(QW - 1, 60));   // + QW-1 autres week-ends entiers, plus loin
  bU.appel({ indispos: unSeul, annee: 2027 }, MAR);
  V(`${QW} week-ends VSD = ${QW} sur ${QW}, rien de refusé`, nbWe(bU.lireInd('POSEUR', 2027)) === QW
    && Object.keys(bU.lireInd('POSEUR', 2027)).filter(d => bU.lireInd('POSEUR', 2027)[d] === 'INDISPO').length === QW * 3);
  /* Plein : un samedi d'un week-end DÉJÀ touché passe encore (il le complète),
     un samedi d'un week-end nouveau est refusé. */
  const bC = monde({ campagne: true });
  const plein = {}; Object.keys(vsd(QW)).forEach(d => { if (new Date(d + 'T12:00:00Z').getUTCDay() === 5) plein[d] = 'INDISPO'; });
  bC.appel({ indispos: plein, annee: 2027 }, MAR);
  const ven1 = Object.keys(plein).sort()[0];
  const sam1 = new Date(ven1 + 'T12:00:00Z'); sam1.setUTCDate(sam1.getUTCDate() + 1);
  const complet = Object.assign({}, plein, { [sam1.toISOString().slice(0, 10)]: 'INDISPO', '2027-10-16': 'INDISPO' });
  bC.appel({ indispos: complet, annee: 2027 }, MAR);
  const luC = bC.lireInd('POSEUR', 2027);
  V('plein : compléter un week-end déjà touché passe', luC[sam1.toISOString().slice(0, 10)] === 'INDISPO', luC);
  V('plein : un week-end nouveau est refusé', luC['2027-10-16'] !== 'INDISPO' && nbWe(luC) === QW, nbWe(luC));

  /* Le sous-quota ne doit pas manger le quota général : il reste de la place
     en semaine. */
  const mixte = vsd(QW + 3);
  for (let k = 0; k < 6; k++) { const d = new Date(Date.UTC(2027, 8, 6));
    d.setUTCDate(d.getUTCDate() + k * 7); mixte[d.toISOString().slice(0, 10)] = 'INDISPO'; }
  b3.appel({ indispos: mixte, annee: 2027 }, MAR);
  V('les jours de semaine passent quand même', cpt3(d => !estWe(d)) === 6, cpt3(d => !estWe(d)));
  V('le total reste sous le quota général', cpt3() <= Q, cpt3());

  /* LE POINT QU'ON SE REPOSERA : un week-end couvert par des CONGÉS ne consomme
     pas le sous-quota. Le compte ne porte que sur le code INDISPO — les congés,
     la formation et le temps partiel ont leurs propres quotas et leur propre
     circuit. Sans ce test, un refactor du comptage le casserait en silence. */
  const b4 = monde({ campagne: true });
  const melange = {};
  Object.assign(melange, vsd(QW));
  /* Puis SIX week-ends de plus, mais en congés : ils ne doivent rien consommer. */
  { let k = 200, we = 0;
    while (we < 12 && k < 364) { const d = new Date(Date.UTC(2027, 0, 4));
      d.setUTCDate(d.getUTCDate() + k); k++;
      if (!estWeJ(d.getUTCDay())) continue;
      melange[d.toISOString().slice(0, 10)] = 'VAC'; we++; } }
  b4.appel({ indispos: melange, annee: 2027 }, MAR);
  const lu4 = b4.lireInd('POSEUR', 2027);
  const estWe4 = d => estWeJ(new Date(d + 'T12:00:00Z').getUTCDay());
  const indWe4 = nbWe(lu4);
  V(`${QW} week-ends d'indisponibilité passent malgré 12 jours de week-end en congés`,
    indWe4 === QW, indWe4);

  /* Et l'inverse : le sous-quota étant plein, une indisponibilité de week-end de
     plus est refusée même si des week-ends de congés existent à côté. */
  Object.assign(melange, vsd(QW + 2));
  b4.appel({ indispos: melange, annee: 2027 }, MAR);
  const lu5 = b4.lireInd('POSEUR', 2027);
  V('au-delà, le refus s\'applique quand même', nbWe(lu5) === QW, nbWe(lu5));

  /* LA FAILLE, EN TEST. Huit vendredis seuls : chacun sort son auteur de toute
     l'unité vendredi-dimanche. Tant que le sous-quota ne comptait que samedi et
     dimanche, ils ne consommaient rien et un neuvième passait. */
  const b5 = monde({ campagne: true });
  const vendredis = n => { const o = {}; let k = 0, pris = 0;
    while (pris < n && k < 364) { const d = new Date(Date.UTC(2027, 0, 4));
      d.setUTCDate(d.getUTCDate() + k); k++;
      if (d.getUTCDay() !== 5) continue;
      o[d.toISOString().slice(0, 10)] = 'INDISPO'; pris++; }
    return o; };
  b5.appel({ indispos: vendredis(QW + 4), annee: 2027 }, MAR);
  const lu6 = b5.lireInd('POSEUR', 2027);
  const nbVen = Object.keys(lu6).filter(d => lu6[d] === 'INDISPO').length;
  V(`${QW + 4} vendredis envoyés, ${QW} gardés — le vendredi compte`,
    nbVen === QW, nbVen);

  /* L'exemption du comité n'est PAS vérifiée ici : dans ce bac à sable, l'écriture
     du comité vise l'année active et non celle du message, et démêler ce chemin
     coûterait plus qu'il ne prouve. Elle l'est par lecture du code dans
     banc_quota_indispos.js — et c'est dit, plutôt que laissé croire. */
}

console.log('\n═══ PT01 · la phase se DÉDUIT — GARDES seul ne suffit pas, LIENS_R non plus ═══');
{
  let b = monde({});
  let ph = vm.runInContext('_phaseTp_()', b.ctx);
  V('GARDES_2027 + LIENS_R_2027 → phase active pour 2027', ph.actif === true && ph.annee === 2027, ph);

  b = monde({ liens2027: false, gardes2026: true });
  ph = vm.runInContext('_phaseTp_()', b.ctx);
  V('année tenue à la main (GARDES sans LIENS_R) → phase FERMÉE', ph.actif === false, ph);

  b = monde({ gardes2027: false, gardes2026: true });
  ph = vm.runInContext('_phaseTp_()', b.ctx);
  V('GARDES_2027 supprimé pour régénérer → la phase se referme SEULE, sans retomber sur 2026', ph.actif === false, ph);
}

console.log('\n═══ PT02 · routage d\'année : les TP vont dans 2027, jamais dans l\'année de repli ═══');
{
  const b = monde({});   // campagne FERMÉE : getIndisposYear() se replie sur 2026
  const an = vm.runInContext('getIndisposYear()', b.ctx);
  V('témoin : getIndisposYear() répond bien 2026 (le repli silencieux)', an === 2026, an);
  const rep = b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, MAR);
  V('la pose réussit', rep && rep.success === true, rep);
  V('la réponse annonce 2027', rep.annee === 2027, rep.annee);
  V('le TP est écrit dans GARDES_2027, l\'onglet maître du planning', b.lireGarde('POSEUR', '2027-03-01') === 'TP');
  V('INDISPOS_2026 est resté vierge — aucune fuite', Object.keys(b.lireInd('POSEUR', 2026)).length === 0, b.lireInd('POSEUR', 2026));
}

console.log('\n═══ PT03 · verrou par type : hors campagne, la saisie classique est refusée ═══');
{
  const b = monde({});
  const rep = b.appel({ indispos: { '2027-04-01': 'INDISPO' } }, MAR);
  V('rôle mar, hors campagne → refus explicite', rep && rep.success === false && /campagne/.test(rep.error || ''), rep);
  V('rien n\'a été écrit', Object.keys(b.lireInd('POSEUR', 2026)).length === 0);
  const b2 = monde({ campagne: true });
  const rep2 = b2.appel({ indispos: { '2027-04-01': 'INDISPO' } }, MAR);
  V('campagne ouverte → la même saisie passe', rep2 && rep2.success === true, rep2);
  V('…et va dans l\'année de campagne (2027)', b2.lireInd('POSEUR', 2027)['2027-04-01'] === 'INDISPO');
  const b3 = monde({});
  const rep3 = b3.appel({ doctorId: 'ZORRO', indispos: { '2026-04-02': 'VAC' } }, ADMIN);
  V('le comité, lui, n\'est pas verrouillé — il corrige l\'année active (2026), comportement historique', rep3 && rep3.success === true && b3.lireInd('ZORRO', 2026)['2026-04-02'] === 'VAC', [rep3, b3.lireInd('ZORRO', 2026)]);
}

/* (LOT A · 01/09/2026) PT04 RETOURNÉ. Ce bloc éprouvait la doctrine du 23/08 :
   « le circuit campagne ignore les TP ». Le comité a tranché l'inverse le
   01/09 — le temps partiel se pose PENDANT la campagne, avec les
   indisponibilités et les gardes souhaitées. Le test n'est pas supprimé : il
   vérifie désormais la règle nouvelle, et sert de trace de ce renversement. */
console.log('\n═══ PT04 · le circuit campagne ACCEPTE les TP (lot A, 01/09/2026) ═══');
{
  const b = monde({ campagne: true, indispos: [['POSEUR', '2027-03-09', 'TP'], ['POSEUR', '2027-03-15', 'INDISPO']] });
  const rep = b.appel({ indispos: { '2027-03-09': 'TP', '2027-03-16': 'INDISPO', '2027-05-05': 'TP' } }, MAR);
  V('l\'enregistrement campagne réussit', rep && rep.success === true, rep);
  const relu = b.lireInd('POSEUR', 2027);
  V('un TP déjà en base et renvoyé est CONSERVÉ', relu['2027-03-09'] === 'TP', relu['2027-03-09']);
  V('un TP neuf posé pendant la campagne est ENREGISTRÉ dans INDISPOS', relu['2027-05-05'] === 'TP', relu['2027-05-05']);
  V('l\'INDISPO retirée est bien partie, la nouvelle est là', !relu['2027-03-15'] && relu['2027-03-16'] === 'INDISPO', relu);
  /* Une date absente de l'envoi vaut retrait — pour le TP comme pour le reste. */
  const rep2 = b.appel({ indispos: { '2027-03-16': 'INDISPO' } }, MAR);
  V('un TP absent du nouvel envoi est retiré', rep2.success === true && !b.lireInd('POSEUR', 2027)['2027-05-05']);
}

/* ═══ PT04 bis · (09/12/2026) LES VACANCES PASSENT AVANT LE TEMPS PARTIEL ═══
   Constat sur le planning 2027 : la campagne s'ouvre avant le staff vacances, et
   un TP s'y posait sous le seul contrôle du quota. Trois médecins ont pris les
   mêmes jeudi et vendredi de janvier : 13 et 12 présents, sans aucun signal.
   Règle du responsable : pas de TP nouveau avant le staff ; ensuite, seulement
   sur un jour qui reste vert. Rejoué ici sur le VRAI _act_saveIndispos. */
console.log('\n═══ PT04 bis · campagne : pas de TP avant le staff, puis jours verts seulement ═══');
{
  /* 1. Staff pas encore tenu. */
  const a = monde({ campagne: true, staffNonTenu: true, indispos: [['POSEUR', '2027-03-09', 'TP']] });
  const ra = a.appel({ indispos: { '2027-03-09': 'TP', '2027-05-05': 'TP', '2027-03-16': 'INDISPO' } }, MAR);
  const la = a.lireInd('POSEUR', 2027);
  /* (25/12/2026) Décision du responsable : avant le staff, TOUTE la saisie est refusée, plus seulement les TP. */
  const rTxt = JSON.stringify(ra);
  V('avant le staff : la saisie est refusée en bloc, rien n\'est écrit', /ouvrira après le staff vacances/.test(rTxt) && !la['2027-05-05'] && !la['2027-03-16'], [ra, la]);
  V('avant le staff : un TP déjà en base reste', la['2027-03-09'] === 'TP', la);
  V('avant le staff : le comité, lui, peut toujours enregistrer', a.appel({ doctorId: 'POSEUR', indispos: { '2027-03-09': 'TP', '2027-03-17': 'INDISPO' } }, { role: 'admin', id: 'ADMIN' }).success === true);

  /* 2. Le comité déclare le staff tenu : la vraie action, sur le classeur simulé. */
  vm.runInContext('function _deny(){ return { success: false, error: "refus" }; } function viderCacheConfig(){}', a.ctx);
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_act_staffTermine'), a.ctx);
  const refusMar = vm.runInContext('_act_staffTermine({ user: { role: "mar", id: "POSEUR" } })', a.ctx);
  V('un médecin ne peut pas déclarer le staff tenu', refusMar.success === false && !a.cl.getSheetByName('CONFIG').lignes.some(l => l[0] === 'STAFF_VACANCES_FAIT'), refusMar);
  const okStaff = vm.runInContext('_act_staffTermine({ user: { role: "admin", id: "ADMIN" } })', a.ctx);
  V('le comité le déclare : CONFIG porte STAFF_VACANCES_FAIT = 2027', okStaff.success === true && okStaff.annee === 2027
    && a.cl.getSheetByName('CONFIG').lignes.some(l => l[0] === 'STAFF_VACANCES_FAIT' && Number(l[1]) === 2027), a.cl.getSheetByName('CONFIG').lignes);
  vm.runInContext('_act_staffTermine({ user: { role: "admin", id: "ADMIN" } })', a.ctx);
  V('déclaré deux fois : une seule ligne', a.cl.getSheetByName('CONFIG').lignes.filter(l => l[0] === 'STAFF_VACANCES_FAIT').length === 1);
  const ra2 = a.appel({ indispos: { '2027-03-09': 'TP', '2027-05-05': 'TP', '2027-03-16': 'INDISPO' } }, MAR);
  V('après le staff : la même saisie passe (indisponibilité, et TP sur un jour vert)', ra2.success === true && a.lireInd('POSEUR', 2027)['2027-03-16'] === 'INDISPO' && a.lireInd('POSEUR', 2027)['2027-05-05'] === 'TP' && !(ra2.refuses || []).length, ra2.refuses);
  const horsCampagne = monde({});
  vm.runInContext('function _deny(){ return { success: false }; } function viderCacheConfig(){}', horsCampagne.ctx);
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_act_staffTermine'), horsCampagne.ctx);
  V('hors campagne : rien à déclarer', vm.runInContext('_act_staffTermine({ user: { role: "admin", id: "ADMIN" } })', horsCampagne.ctx).success === false);
  V('le staff d\'une autre année ne compte pas', vm.runInContext('_staffVacancesFait_(2028)', a.ctx) === false && vm.runInContext('_staffVacancesFait_(2027)', a.ctx) === true);

  /* 3. Staff tenu, mais le jour ne resterait pas vert. Monde : 16 médecins, seuil de confort 10
        (les seuils de campagne du banc) → 16 − 2 sorties de garde = 14 présents un jour vide. */
  const vacs = [];
  ['PLEIN01', 'PLEIN02', 'PLEIN03', 'PLEIN04', 'PLEIN05'].forEach(id => vacs.push([id, '2027-05-13', 'VAC']));   // jeudi : 5 vacances posées au staff
  ['PLEIN01', 'PLEIN02', 'PLEIN03', 'PLEIN04'].forEach(id => vacs.push([id, '2027-05-04', 'VAC']));            // mardi : 4 vacances
  const b = monde({ campagne: true, indispos: vacs });
  const rb = b.appel({ indispos: { '2027-05-04': 'TP', '2027-05-05': 'TP', '2027-05-13': 'TP' } }, MAR);
  const lb = b.lireInd('POSEUR', 2027);
  V('jour à 5 vacances : 14 − 5 − 1 = 8, sous 10 → TP refusé', !lb['2027-05-13'] && (rb.refuses || []).some(x => /2027-05-13 \(il resterait 8 présents, moins de 10\)/.test(x)), rb.refuses);
  V('jour à 4 vacances : il resterait 9 → refusé aussi', !lb['2027-05-04'] && (rb.refuses || []).some(x => /2027-05-04 \(il resterait 9 présents, moins de 10\)/.test(x)), rb.refuses);
  V('jour vide : il resterait 13 → accepté', lb['2027-05-05'] === 'TP', lb);
  V('un jour refusé ne consomme pas le quota (3 jours à 80 %)', b.appel({ indispos: { '2027-05-05': 'TP', '2027-05-11': 'TP', '2027-05-12': 'TP', '2027-05-13': 'TP' } }, MAR).success
    && ['2027-05-05', '2027-05-11', '2027-05-12'].every(d => b.lireInd('POSEUR', 2027)[d] === 'TP'), b.lireInd('POSEUR', 2027));

  /* 4. Le TP d'un collègue déjà posé compte : deux médecins ne vident plus le même jour. */
  const c = monde({ campagne: true, indispos: ['PLEIN01', 'PLEIN02', 'PLEIN03'].map(id => [id, '2027-06-08', 'VAC']).concat([['ZORRO', '2027-06-08', 'TP']]) });
  const rc = c.appel({ indispos: { '2027-06-08': 'TP' } }, MAR);
  V('3 vacances + le TP d\'un collègue : 14 − 4 − 1 = 9 → refusé', !c.lireInd('POSEUR', 2027)['2027-06-08'] && /il resterait 9 présents/.test((rc.refuses || []).join(' ')), rc.refuses);

  /* 5. Avec les seuils du service (15), ce petit monde n'a aucun jour vert : tout TP nouveau est refusé. */
  const d = monde({ campagne: true, seuilsReels: true });
  const rd = d.appel({ indispos: { '2027-05-05': 'TP' } }, MAR);
  V('seuil réel de 15 : 14 − 1 = 13 → refusé, raison chiffrée', !d.lireInd('POSEUR', 2027)['2027-05-05'] && /il resterait 13 présents, moins de 15/.test((rd.refuses || []).join(' ')), rd.refuses);

  /* 6. Ce que la page et l'assistant en font. */
  const PAGE_IND = fs.readFileSync('../indispos.html', 'utf8'), PAGE_ADM = fs.readFileSync('../admin.html', 'utf8');
  V('la page refuse d\'emblée un TP nouveau avant le staff', /if \(vacConfig\.staffVacancesFait === false\) \{\s*showToast\('🕐 Les temps partiels s\\'ouvriront après le staff vacances'\)/.test(PAGE_IND));
  V('la page refuse d\'emblée un jour qui ne resterait pas vert', /_tc\.presents\[date\] - 1 < _tc\.confort/.test(PAGE_IND));
  V('la page affiche la raison donnée par le serveur', /const mR = nR \? \(String\(res\.refuses\[0\]\)\.match/.test(PAGE_IND));
  V('une réponse d\'avant la mise à jour (champ absent) ne bloque rien', !/staffVacancesFait\s*!==\s*true/.test(PAGE_IND));
  V('« Le staff est terminé » appelle le serveur avant l\'écran de fin', /async function wizConfirmStaff\(\) \{[\s\S]{0,160}api\(\{action:'staffTermine'\}\)[\s\S]{0,400}wizFinish\(\);/.test(PAGE_ADM));
  V('getVacConfig sert l\'état du staff et les présents de campagne', /staffVacancesFait: _staffFaitCfg, tpCampagne: _tpCampagneCfg/.test(SRC_IND)
    && /if \(_staffFaitCfg && !_dejaGenere && cfg\.quotaCtp > 0 && !tpFixe\)/.test(SRC_IND));
}

console.log('\n═══ PT05 · les trois bandes, seuils verrouillés : 16→TP · 15→TPA · 13→refus ═══');
{
  const b = monde({ indispos: [
    ['PLEIN01', '2027-03-02', 'VAC'],                                              // mardi : 15 présents
    ['PLEIN01', '2027-03-03', 'VAC'], ['PLEIN02', '2027-03-03', 'VAC'], ['PLEIN03', '2027-03-03', 'VAC'],  // mercredi : 13
  ] });
  const rep = b.appel({ tp: true, indispos: { '2027-03-01': 'TP', '2027-03-02': 'TP', '2027-03-03': 'TP' } }, MAR);
  V('16 présents → il resterait 15 → TP validé', rep.resultat['2027-03-01'] === 'TP', rep.resultat);
  V('15 présents → il resterait 14 → TPA, sous réserve', rep.resultat['2027-03-02'] === 'TPA', rep.resultat);
  V('13 présents → il resterait 12 → REFUSÉ, motif chiffré', /13 présents/.test(rep.resultat['2027-03-03'] || ''), rep.resultat);
  const relu = b.lireInd('POSEUR', 2027);
  V('la GRILLE porte le TP validé, le REGISTRE la demande, et le refus rien',
    b.lireGarde('POSEUR', '2027-03-01') === 'TP'
    && b.demandes().some(x => x.date === '2027-03-02')
    && !b.lireGarde('POSEUR', '2027-03-03'), b.demandes());
  V('le quota ne compte que le validé (1/3)', rep.quota.valides === 1 && rep.quota.total === 3, rep.quota);
}

console.log('\n═══ PT06 · G compte PRÉSENT, RG compte ABSENT — la définition du générateur ═══');
{
  const b = monde({ gardes: [['PLEIN01', '2027-03-01', 'G'], ['PLEIN02', '2027-03-02', 'RG']] });
  const rep = b.appel({ tp: true, indispos: { '2027-03-01': 'TP', '2027-03-02': 'TP' } }, MAR);
  V('un collègue de garde ne baisse pas l\'effectif : jour vert → TP', rep.resultat['2027-03-01'] === 'TP', rep.resultat);
  V('un collègue en repos de garde le baisse : 15 → TPA', rep.resultat['2027-03-02'] === 'TPA', rep.resultat);
}

console.log('\n═══ PT07 · refus individuels : garde, repos, week-end, férié, jour déjà pris ═══');
{
  const b = monde({
    gardes: [['POSEUR', '2027-03-04', 'G'], ['POSEUR', '2027-03-05', 'RG'], ['POSEUR', '2027-03-11', '18']],
    indispos: [['POSEUR', '2027-03-08', 'VAC'], ['POSEUR', '2027-03-09', 'INDISPO'], ['POSEUR', '2027-03-10', 'SOUHAIT']],
  });
  const jf = [...vm.runInContext('getJoursFeries(2027)', b.ctx)]
    .filter(d => { const w = new Date(d + 'T12:00:00').getDay(); return w >= 1 && w <= 5 && d > '2027-01-04' && d < '2027-12-31'; })[0];
  const envoi = { '2027-03-04': 'TP', '2027-03-05': 'TP', '2027-03-06': 'TP', '2027-03-08': 'TP',
                  '2027-03-09': 'TP', '2027-03-10': 'TP', '2027-03-11': 'TP' };
  envoi[jf] = 'TP';
  const rep = b.appel({ tp: true, indispos: envoi }, MAR);
  V('jour de garde → refusé, avec le code du planning', /déjà G/.test(rep.resultat['2027-03-04'] || ''), rep.resultat['2027-03-04']);
  V('repos de garde → refusé, avec le code du planning', /déjà RG/.test(rep.resultat['2027-03-05'] || ''), rep.resultat['2027-03-05']);
  V('samedi → refusé', /week-end/.test(rep.resultat['2027-03-06'] || ''), rep.resultat['2027-03-06']);
  V('jour férié (' + jf + ') → refusé', /férié/.test(rep.resultat[jf] || ''), rep.resultat[jf]);
  V('jour déjà en congés → refusé, code du planning en clair', /déjà V/.test(rep.resultat['2027-03-08'] || ''), rep.resultat['2027-03-08']);
  V('garde de 18h → refusé : on est AU TRAVAIL ce jour-là (arbitrage 22/08)',
    /déjà 18/.test(rep.resultat['2027-03-11'] || ''), rep.resultat['2027-03-11']);
  V('jour INDISPO de campagne → le TP PASSE : vestige sans objet après génération',
    rep.resultat['2027-03-09'] === 'TP', rep.resultat['2027-03-09']);
  V('…et la case porte désormais TP (le vestige est écrasé)',
    b.lireGarde('POSEUR', '2027-03-09') === 'TP', b.lireInd('POSEUR', 2027)['2027-03-09']);
  V('jour SOUHAIT de campagne → le TP passe aussi', rep.resultat['2027-03-10'] === 'TP', rep.resultat['2027-03-10']);
  V('les jours REFUSÉS n\'ont rien écrit — les congés et la garde restent intacts',
    b.lireGarde('POSEUR', '2027-03-08') === 'V' && b.lireGarde('POSEUR', '2027-03-04') === 'G');
}

console.log('\n═══ PT08 · quota : les TP validés le consomment, les TPA jamais ═══');
{
  const b = monde({ indispos: [['PLEIN01', '2027-03-05', 'VAC']] });   // vendredi 05/03 : 15 présents
  const rep = b.appel({ tp: true, indispos: {
    '2027-03-01': 'TP', '2027-03-02': 'TP', '2027-03-03': 'TP',   // 3 jours verts = quota 80 % plein
    '2027-03-04': 'TP',                                            // 4e jour vert → au-delà
    '2027-03-05': 'TP',                                            // jour jaune → TPA malgré le quota plein
  } }, MAR);
  V('les 3 premiers jours verts passent', ['2027-03-01', '2027-03-02', '2027-03-03'].every(d => rep.resultat[d] === 'TP'), rep.resultat);
  V('le 4e est refusé « quota atteint »', /quota/.test(rep.resultat['2027-03-04'] || ''), rep.resultat['2027-03-04']);
  V('quota plein : un jour jaune est REFUSÉ, il ne peut plus devenir une demande',
    /quota atteint/.test(rep.resultat['2027-03-05'] || ''), rep.resultat['2027-03-05']);
  V('quota annoncé : 3/3', rep.quota.valides === 3 && rep.quota.total === 3, rep.quota);
}

console.log('\n═══ PT09 · un jour validé est ACQUIS ; un retrait reste possible ═══');
{
  const b = monde({ indispos: [
    ['POSEUR', '2027-03-03', 'TP'],                                   // déjà validé…
    ['PLEIN01', '2027-03-03', 'VAC'], ['PLEIN02', '2027-03-03', 'VAC'], ['PLEIN03', '2027-03-03', 'VAC'],  // …sur un jour devenu noir
  ] });
  const rep = b.appel({ tp: true, indispos: { '2027-03-03': 'TP' } }, MAR);
  V('le jour conservé reste TP, jamais re-jugé', rep.resultat['2027-03-03'] === 'TP' && b.lireGarde('POSEUR', '2027-03-03') === 'TP', rep.resultat);
  const rep2 = b.appel({ tp: true, indispos: {} }, MAR);
  V('l\'omettre de l\'envoi le retire (rendre un jour reste possible)', rep2.success === true && !b.lireGarde('POSEUR', '2027-03-03'), b.lireInd('POSEUR', 2027));
}

console.log('\n═══ PT10 · un MAR ne s\'auto-valide pas ; le comité, si — et c\'est annulable ═══');
{
  const b = monde({ indispos: [['POSEUR', '2027-03-02', 'TPA']] });
  const rep = b.appel({ tp: true, indispos: { '2027-03-02': 'TP' } }, MAR);
  V('le MAR envoie TP sur son TPA → reste TPA', rep.resultat['2027-03-02'] === 'TPA' && b.demandes().some(x => x.mar === 'POSEUR' && x.date === '2027-03-02'), rep.resultat);
  const rep2 = b.appel({ tp: true, doctorId: 'POSEUR', indispos: { '2027-03-02': 'TP' } }, ADMIN);
  V('renvoyer une demande en attente la LAISSE en attente — seul le comité tranche',
    rep2.resultat['2027-03-02'] === 'TPA' && !b.lireGarde('POSEUR', '2027-03-02'), rep2.resultat);
  const rep3 = b.appel({ tp: true, doctorId: 'POSEUR', indispos: { '2027-03-02': 'TPA' } }, ADMIN);
  V('…et peut revenir en arrière : TP → TPA (décision annulable)', rep3.success === true && b.demandes().some(x => x.mar === 'POSEUR' && x.date === '2027-03-02'), b.lireInd('POSEUR', 2027));
}

console.log('\n═══ PT11 · deux MAR, le même jour : la cascade juste ═══');
{
  // Jour VERT à 16 présents : le 1er valide (16→15), le 2e passe sous réserve (15→14).
  const b = monde({});
  b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, MAR);
  const rep = b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, { role: 'mar', id: 'ZORRO' });
  V('après un TP VALIDÉ, le même jour glisse en TPA pour le suivant', rep.resultat['2027-03-01'] === 'TPA', rep.resultat);
  // Jour JAUNE à 15 présents : deux TPA ne se bloquent pas mutuellement.
  const b2 = monde({ indispos: [['PLEIN01', '2027-03-02', 'VAC']] });
  b2.appel({ tp: true, indispos: { '2027-03-02': 'TP' } }, MAR);
  const rep2 = b2.appel({ tp: true, indispos: { '2027-03-02': 'TP' } }, { role: 'mar', id: 'ZORRO' });
  V('un TPA ne baisse PAS l\'effectif : la 2e demande obtient aussi TPA', rep2.resultat['2027-03-02'] === 'TPA', rep2.resultat);
  V('les deux demandes coexistent dans le REGISTRE, pas dans le planning',
    b2.demandes().filter(x => x.date === '2027-03-02').length === 2
    && !b2.lireGarde('POSEUR', '2027-03-02') && !b2.lireGarde('ZORRO', '2027-03-02'), b2.demandes());
}

console.log('\n═══ PT12 · éligibilité SANS nom en dur : plein temps, jours fixes, rythme 2/2 ═══');
{
  const b = monde({ extras: [
    ligneMed('FIXE', 60, { tpFixes: 'JEU, VEN' }),
    ligneMed('CYCLE', 50, { rythme2sur2: true }),
  ] });
  const r1 = b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, { role: 'mar', id: 'PLEIN01' });
  V('quotité 100 → aucun jour posé, motif de profil',
    /profil/.test(r1.resultat['2027-03-01'] || '') && r1.quota.total === 0, r1);
  const r2 = b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, { role: 'mar', id: 'FIXE' });
  V('jours fixes déclarés → aucun jour posé (BOISSY s\'exclut par sa colonne)',
    /profil/.test(r2.resultat['2027-03-01'] || ''), r2);
  const r3 = b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, { role: 'mar', id: 'CYCLE' });
  V('rythme 2 semaines sur 2 → aucun jour posé', /profil/.test(r3.resultat['2027-03-01'] || ''), r3);
  const r4 = b.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, MAR);
  V('quotité 80 sans jours fixes → accepté', r4.success === true && r4.resultat['2027-03-01'] === 'TP', r4);
}

console.log('\n═══ PT13 · une date hors année ou la phase fermée n\'écrivent RIEN ═══');
{
  const b = monde({});
  const rep = b.appel({ tp: true, indispos: { '2026-06-01': 'TP', '2028-02-02': 'TP' } }, MAR);
  V('dates hors 2027 → refusées « hors année »', rep.resultat['2026-06-01'] === 'hors année' && rep.resultat['2028-02-02'] === 'hors année', rep.resultat);
  const b2 = monde({ gardes2027: false });
  const rep2 = b2.appel({ tp: true, indispos: { '2027-03-01': 'TP' } }, MAR);
  V('phase fermée → refus global, message clair', rep2 && rep2.success === false && /générée/.test(rep2.error || ''), rep2);
}

console.log('\n═══ PT14 · la tuile du portail : visible pour les bons MAR, aux bons moments ═══');
{
  /* On extrait le VRAI tableau TILES et LA ligne de filtrage de index.html
     (même méthode que banc_pages_mar §29) et on les fait tourner dans un bac
     à sable où l'on règle l'état du monde. */
  const src = fs.readFileSync('../index.html', 'utf8');
  const mTiles = src.match(/const TILES = \[[\s\S]*?\n\];/);
  const mFiltre = src.match(/TILES\.filter\((t => [\s\S]*?)\)\.map\(t =>/);
  V('le tableau des tuiles et le filtre sont lisibles dans la page', !!mTiles && !!mFiltre);
  const etat = (monde) => {
    const bac = vm.createContext(Object.assign({ window: { innerWidth: 1440 },
      MY_ID: 'POSEUR', MY_LIBERAL: false, INDISPOS_OUVERTE: false,
      PHASE_TP: null, MY_QUOTITE: 100, MY_TPFIXE: false, MY_TUILES: [] }, monde));
    vm.runInContext(mTiles[0], bac);
    return vm.runInContext(`TILES.filter(${mFiltre[1]}).map(t => t.key)`, bac);
  };
  const vieux = etat({});   // vieux serveur : phaseTp jamais renvoyé
  V('vieux serveur (pas de phaseTp) → la tuile TP n\'existe pour personne', !vieux.includes('tp'), vieux);
  const normal = etat({ PHASE_TP: { actif: true, annee: 2027 }, MY_QUOTITE: 80 });
  V('phase active + quotité 80 → la tuile TP apparaît', normal.includes('tp'), normal);
  V('…et hors campagne, la tuile campagne reste absente', !normal.includes('indispos'), normal);
  const octobre = etat({ PHASE_TP: { actif: true, annee: 2027 }, MY_QUOTITE: 80, INDISPOS_OUVERTE: true });
  V('octobre : campagne ET pose TP cohabitent — les deux tuiles', octobre.includes('tp') && octobre.includes('indispos'), octobre);
  const plein = etat({ PHASE_TP: { actif: true, annee: 2027 }, MY_QUOTITE: 100 });
  V('quotité 100 → jamais de tuile TP', !plein.includes('tp'), plein);
  const fixe = etat({ PHASE_TP: { actif: true, annee: 2027 }, MY_QUOTITE: 60, MY_TPFIXE: true });
  V('jours fixes ou rythme 2/2 → jamais de tuile TP', !fixe.includes('tp'), fixe);
  /* (25/11/2026, lot 2) « Mon récapitulatif » (conges) quitte l'accueil une fois l'année générée : il passe dans les choix de la tuile de pose. */
  const perdues = vieux.filter(k => !normal.includes(k) && k !== 'indispos' && k !== 'conges');
  V('le nouveau filtre ne fait disparaître aucune AUTRE tuile', perdues.length === 0, perdues);
}

console.log('\n═══ PT15 · toute icône demandée par une tuile existe dans le bundle local ═══');
{
  /* Le bundle lucide n'embarque QUE les icônes listées : un nom absent donne
     un carré vide, sans erreur. On vérifie CHAQUE icône du tableau TILES —
     la tuile TP d'aujourd'hui, et toutes celles de demain. */
  const src = fs.readFileSync('../index.html', 'utf8');
  const bundle = fs.readFileSync('../assets/vendor/lucide-icons.js', 'utf8');
  const mIcons = bundle.match(/var ICONS = (\{[\s\S]*?\});/);
  const dispo = new Set(Object.keys(JSON.parse(mIcons[1])));
  const demandees = [...src.match(/const TILES = \[[\s\S]*?\n\];/)[0].matchAll(/icon:'([a-z-]+)'/g)].map(m => m[1]);
  V('au moins 10 icônes de tuiles trouvées (le listage fonctionne)', demandees.length >= 10, demandees.length);
  const absentes = demandees.filter(n => !dispo.has(n));
  V('chaque icône de tuile est dans le bundle — dont calendar-clock', absentes.length === 0 && demandees.includes('calendar-clock'), absentes);
}

console.log('\n═══ PT16 · la clé pose_tp : effectifs anonymes, blocages par MAR, auto-fermeture ═══');
{
  const b = monde({ gardes: [['POSEUR', '2027-03-04', 'G'], ['POSEUR', '2027-03-05', 'RG'], ['ZORRO', '2027-03-05', 'R'], ['POSEUR', '2027-03-18', '18']],
                    indispos: [['POSEUR', '2027-03-09', 'TP'], ['POSEUR', '2027-03-15', 'VAC'], ['PLEIN01', '2027-03-02', 'VAC'], ['POSEUR', '2027-03-22', 'INDISPO']] });
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b.ctx);
  const cle = vm.runInContext('_construirePoseTp_(2027)', b.ctx);
  V('la clé se construit, année 2027', cle.success === true && !cle.ferme && cle.year === 2027, cle.year);
  V('les effectifs sont des NOMBRES par jour ouvré — aucun week-end dedans',
    cle.presents['2027-03-01'] === 16 && cle.presents['2027-03-06'] === undefined, cle.presents['2027-03-01']);
  V('un TP posé et une VAC comptent absents : 15 présents ces jours-là',
    cle.presents['2027-03-09'] === 15 && cle.presents['2027-03-02'] === 15, [cle.presents['2027-03-09'], cle.presents['2027-03-02']]);
  V('un férié n\'apparaît pas dans les effectifs (jamais posable)', cle.presents['2027-01-01'] === undefined);
  const moi = cle.parMar['POSEUR'];
  V('mes blocages portent le CODE exact : G, RG, VAC, TP', moi.jours['2027-03-04'] === 'G' && moi.jours['2027-03-05'] === 'RG'
    && moi.jours['2027-03-15'] === 'VAC' && moi.jours['2027-03-09'] === 'TP', moi.jours);
  V('la récup R du collègue est distinguée de RG', cle.parMar['ZORRO'].jours['2027-03-05'] === 'R', cle.parMar['ZORRO'].jours['2027-03-05']);
  V('ma garde de 18h apparaît en blocage (code 18)', moi.jours['2027-03-18'] === '18', moi.jours['2027-03-18']);
  V('mon INDISPO de campagne N\'apparaît PAS : le jour est jugé par sa bande', moi.jours['2027-03-22'] === undefined, moi.jours['2027-03-22']);
  V('…mais il compte toujours PRÉSENT dans l\'effectif (INDISPO ≠ absent)', cle.presents['2027-03-22'] === 16, cle.presents['2027-03-22']);
  V('mon quota vient de CONFIG_CONGES (80 % → 3)', moi.quota === 3, moi.quota);
  V('le plein temps est marqué : quota 0', cle.parMar['PLEIN01'].quota === 0, cle.parMar['PLEIN01'].quota);
  const b2 = monde({ gardes2027: false });
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b2.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b2.ctx);
  const cle2 = vm.runInContext('_construirePoseTp_(2027)', b2.ctx);
  V('GARDES_2027 supprimé → la clé dit { ferme } : elle s\'auto-nettoie', cle2.ferme === true, cle2);
}

console.log('\n═══ PT17 · l\'action getPoseTp : le MAR ne voit que lui, le comité voit tout ═══');
{
  const b = monde({ indispos: [['ZORRO', '2027-03-09', 'TP']] });
  // (15/09/2026) l'action est une fonction _act_getPoseTp, déclarée dans la table du routeur
  V('l\'action getPoseTp existe dans la table du routeur', /"getPoseTp"\s*:\s*\{ role:/.test(SRC_IND));
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b.ctx);
  vm.runInContext(require('./stubs').blocAction('getPoseTp', 'handlerGetPoseTp'), b.ctx);
  const mar = vm.runInContext("handlerGetPoseTp('getPoseTp', {}, {role:'mar', id:'POSEUR'})", b.ctx);
  V('rôle mar : effectifs présents, parMar réduit à LUI SEUL',
    mar.presents && Object.keys(mar.parMar).length === 1 && !!mar.parMar['POSEUR'], Object.keys(mar.parMar || {}));
  V('…le TP du collègue est invisible', !mar.parMar['ZORRO']);
  const adm = vm.runInContext("handlerGetPoseTp('getPoseTp', {}, {role:'admin', id:'ADMIN'})", b.ctx);
  V('rôle admin : parMar COMPLET (l\'écran comité du lot 4 lira la même chose)',
    Object.keys(adm.parMar).length >= 16 && adm.parMar['ZORRO'].jours['2027-03-09'] === 'TP', Object.keys(adm.parMar).length);
  const b2 = monde({ gardes2027: false });
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b2.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b2.ctx);
  vm.runInContext(require('./stubs').blocAction('getPoseTp', 'handlerGetPoseTp'), b2.ctx);
  const ferme = vm.runInContext("handlerGetPoseTp('getPoseTp', {}, {role:'mar', id:'POSEUR'})", b2.ctx);
  V('phase fermée → { ferme:true }, jamais d\'erreur', ferme.success === true && ferme.ferme === true, ferme);
}

console.log('\n═══ PT18 · le relais : la clé est autorisée, validée, filtrée à l\'identité ═══');
{
  const W = fs.readFileSync('../cloudflare/worker.js', 'utf8');
  const wctx = vm.createContext({ console, JSON, Object, String, RegExp });
  const mCle = W.match(/const CLE_VALIDE = [^;]+;/);
  vm.runInContext(mCle[0], wctx);
  ['autorise', 'filtreIndispos', 'filtrePoseTp'].forEach(n => vm.runInContext(extraireFonction('../cloudflare/worker.js', n), wctx));
  V('CLE_VALIDE accepte pose_tp_2027', vm.runInContext("CLE_VALIDE.test('pose_tp_2027')", wctx));
  V('un MAR est autorisé à lire pose_tp_2027', vm.runInContext("autorise({role:'mar'}, 'pose_tp_2027')", wctx));
  V('gardes_2027 reste réservée au comité (rien n\'a bougé)', !vm.runInContext("autorise({role:'mar'}, 'gardes_2027')", wctx));
  const filtre = vm.runInContext(
    "filtrePoseTp({year:2027, presents:{'2027-03-01':16}, joursFeries:['2027-01-01'], parMar:{POSEUR:{jours:{},quota:3}, ZORRO:{jours:{'2027-03-09':'TP'},quota:2}}}, 'POSEUR')", wctx);
  V('le filtre garde effectifs et fériés, réduit parMar à moi',
    filtre.presents['2027-03-01'] === 16 && filtre.joursFeries.length === 1
    && Object.keys(filtre.parMar).length === 1 && !!filtre.parMar['POSEUR'], filtre);
  V('le Worker filtre pose_tp pour un non-admin (câblage /read présent)',
    /pose_tp_\\d\{4\}[\s\S]{0,80}filtrePoseTp/.test(W), 'motif absent');
}

console.log('\n═══ PT19 · le miroir pousse la clé, et indispos suit l\'année de PHASE ═══');
{
  const M = fs.readFileSync('../gas/miroir.gs', 'utf8');
  V('pose_tp_{Y} est enregistrée quand gardes OU indispos bougent',
    /uniq\['gardes'\] \|\| uniq\['indispos'\][\s\S]{0,900}pose_tp_/.test(M));
  V('…pour l\'année active ET la suivante (auto-nettoyage compris)',
    /\[annee, annee \+ 1\]\.forEach[\s\S]{0,200}pose_tp_/.test(M));
  V('la famille indispos pousse AUSSI toutes les années de la phase TP',
    /uniq\['indispos'\][\s\S]{0,1200}_phaseTp_\(\)[\s\S]{0,500}indispos_' \+ yPh/.test(M));
  V('saveIndispos déclenche bien la famille indispos (mappage existant intact)',
    /saveIndispos:\s*\['indispos', 'acces', 'gardes', 'planning'\]/.test(M));
}

console.log('\n═══ PT20 · l\'écran : mêmes seuils que le serveur, extraits de la vraie page ═══');
{
  const bacE = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set });
  ['tpxBadge', 'tpxAujourdhui', 'tpxEtat', 'tpxCompte'].forEach(n => vm.runInContext(extraireFonction('../indispos.html', n), bacE));
  const regle = (TPX) => { bacE.TPX = TPX; return bacE; };
  const T = { annee: 2027, presents: { '2027-03-01': 16, '2027-03-02': 15, '2027-03-03': 13, '2027-03-17': 18 },
    feries: new Set(['2027-03-24']), fermes: new Set(['2027-03-17']),
    jours: { '2027-03-09': 'TP', '2027-03-10': 'TPA', '2027-03-04': 'G', '2027-03-15': 'VAC' },
    quota: 3, pend: {}, retire: new Set() };
  regle(T);
  const et = (d) => vm.runInContext(`tpxEtat('${d}')`, bacE);
  V('16 présents → vert (il resterait 15)', et('2027-03-01').s === 'libre');
  V('15 présents → jaune', et('2027-03-02').s === 'plein');
  V('13 présents → noir, fermé', et('2027-03-03').s === 'ferme');
  V('samedi → week-end', et('2027-03-06').s === 'weekend');
  V('férié → gris avec badge FÉRIÉ', et('2027-03-24').s === 'bloque' && et('2027-03-24').badge.b === 'FÉRIÉ');
  V('mon TP → violet, mon TPA → orange', et('2027-03-09').s === 'pose' && et('2027-03-10').s === 'reserve');
  V('ma garde et mes congés → gris avec le bon badge',
    et('2027-03-04').badge.b === 'GARDE' && et('2027-03-15').badge.b === 'VAC.');
  T.jours['2027-03-16'] = '18'; regle(T);
  V('ma garde de 18h → gris, badge 18 h (on est au travail)', et('2027-03-16').s === 'bloque' && et('2027-03-16').badge.b === '18 h', et('2027-03-16'));
  V('un jour fermé par le comité → NOIR pour moi, même à 18 présents (lot 4)', et('2027-03-17').s === 'ferme', et('2027-03-17'));
  T.retire.add('2027-03-09'); T.presents['2027-03-09'] = 16; regle(T);
  V('un TP retiré localement redevient un jour jugé par sa bande', et('2027-03-09').s === 'libre');
  T.pend['2027-03-02'] = 'TPA'; regle(T);
  const c = vm.runInContext('tpxCompte()', bacE);
  V('le compteur : 0 posé (TP retiré), 2 sous réserve (TPA + pose locale jaune), 2 en attente',
    c.poses === 0 && c.reserves === 2 && c.attente === 2, c);
  const page = fs.readFileSync('../indispos.html', 'utf8');
  V('l\'enregistrement envoie bien le drapeau du circuit TP ({ tp: true, year })',
    /saveIndispos', \{ tp: true, year: TPX\.annee, indispos: map[,} ]/.test(page));
  V('le bouton « Temps partiel » a quitté l\'écran campagne', !/btnCTP/.test(page.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')));
}


console.log('\n═══ PT21 · TP_FERMES : fermer, refuser pour tous, rouvrir ═══');
{
  const b = monde({});
  vm.runInContext("_tpFermerJour_(2027, '2027-03-02', 'PERRIN')", b.ctx);
  vm.runInContext("_tpFermerJour_(2027, '2027-03-02', 'PERRIN')", b.ctx);   // idempotent
  V('l\'onglet TP_FERMES est créé au premier refus, une seule ligne',
    b.cl.getSheetByName('TP_FERMES').getDataRange().getValues().length === 2);
  V('la liste des fermés porte le jour', vm.runInContext("_tpFermes_(2027).has('2027-03-02')", b.ctx));
  const rep = b.appel({ tp: true, indispos: { '2027-03-02': 'TP' } }, MAR);
  V('poser sur un jour fermé → refus « jour fermé par le comité »',
    /fermé par le comité/.test(rep.resultat['2027-03-02'] || ''), rep.resultat['2027-03-02']);
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b.ctx);
  V('la clé pose_tp expose les jours fermés',
    vm.runInContext("_construirePoseTp_(2027).fermes.indexOf('2027-03-02') >= 0", b.ctx));
  vm.runInContext("_tpRouvrirJour_(2027, '2027-03-02')", b.ctx);
  V('rouvrir retire le jour de la liste', vm.runInContext("!_tpFermes_(2027).has('2027-03-02')", b.ctx));
}

console.log('\n═══ PT22 · deciderJourTp : les quatre gestes du comité, annulables ═══');
{
  const b = monde({ indispos: [['POSEUR', '2027-03-02', 'TPA'], ['ZORRO', '2027-03-02', 'TPA'], ['POSEUR', '2027-03-05', 'TPA']] });
  V('l\'action deciderJourTp existe dans la table du routeur', /"deciderJourTp"\s*:\s*\{ role:/.test(SRC_IND));
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  const dec = (p, u) => vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify(p)}, ${JSON.stringify(u)})`, b.ctx);
  V('un rôle mar est refusé', dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' }, MAR).success === false);
  const v = dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' }, ADMIN);
  V('valider : la TPA devient TP, quota compté', v.success === true && b.lireGarde('POSEUR', '2027-03-02') === 'TP', v);
  /* (29/11/2026 — vu en réel le 26/11) La même validation renvoyée : « déjà fait », plus « échec ». */
  const v2 = dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' }, ADMIN);
  V('valider une seconde fois : succès « déjà fait », rien de rejoué', v2.success === true && v2.deja === true && b.lireGarde('POSEUR', '2027-03-02') === 'TP', v2);
  const v3 = dec({ decision: 'valider', doctorId: 'ZORRO', date: '2027-03-05' }, ADMIN);
  V('CONTRE-PREUVE : aucune demande et pas de TP dans le planning → toujours refusé', v3.success === false && /plus en attente/.test(v3.error || ''), v3);
  const av = dec({ decision: 'annuler_validation', doctorId: 'POSEUR', date: '2027-03-02' }, ADMIN);
  V('annuler la validation : le TP redevient TPA', av.success === true && b.demandes().some(x => x.mar === 'POSEUR' && x.date === '2027-03-02'));
  const r = dec({ decision: 'refuser', date: '2027-03-02' }, ADMIN);
  V('refuser : le jour est fermé et LES DEUX demandes du jour sont rendues',
    r.success === true && r.fermes.indexOf('2027-03-02') >= 0
    && r.rendues['POSEUR'] === 'TPA' && r.rendues['ZORRO'] === 'TPA'
    && !b.lireGarde('POSEUR', '2027-03-02') && !b.lireGarde('ZORRO', '2027-03-02'), r);
  V('…la demande d\'un AUTRE jour n\'est pas touchée', b.demandes().some(x => x.mar === 'POSEUR' && x.date === '2027-03-05'));
  const ar = dec({ decision: 'annuler_refus', date: '2027-03-02', retablir: r.rendues }, ADMIN);
  V('annuler le refus : le jour rouvre, les TPA sont rétablies',
    ar.success === true && ar.fermes.indexOf('2027-03-02') < 0
    && b.demandes().some(x => x.mar === 'POSEUR' && x.date === '2027-03-02') && b.demandes().some(x => x.mar === 'ZORRO' && x.date === '2027-03-02'), ar);
  const TPsrc = fs.readFileSync('../gas/temps_partiel.gs', 'utf8');
  V('le lot compte à part les décisions déjà faites (ni « appliquée » ni « échec »)',
    /if \(rep && rep\.success && rep\.deja\) deja\+\+; else if \(rep && rep\.success\) faits\+\+; else rates\+\+;/.test(TPsrc)
    && /faits: faits, rates: rates, deja: deja, detail: detail/.test(TPsrc));
  const M2 = fs.readFileSync('../gas/miroir.gs', 'utf8');
  V('deciderJourTp déclenche la famille indispos (l\'écran des 8 suit dans la minute)',
    /deciderJourTp:\s*\['indispos', 'acces', 'gardes', 'planning'\]/.test(M2));
}

console.log('\n═══ PT22b · un jour fermé redevenu vert se rouvre seul, les refusés sont prévenus (24/11/2026) ═══');
{
  /* Décision du responsable (24/11/2026) : le comité ferme un jour JAUNE ; si
     des collègues le libèrent ensuite et qu'il redevient VERT, la raison du
     refus a disparu. Le jour se rouvre, les refusés sont prévenus, leur
     demande n'est PAS remise en attente d'office. */
  const J = '2027-03-02';
  const b = monde({ indispos: [['PLEIN01', J, 'TP'], ['POSEUR', J, 'TPA'], ['ZORRO', J, 'TPA']] });
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b.ctx);
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  const dec = (p) => vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify(p)}, ${JSON.stringify(ADMIN)})`, b.ctx);
  const cle = () => vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027)))', b.ctx);
  /* La cellule DATE revient en Date, comme dans le vrai classeur : on la relit en date locale. */
  const jourDe = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v);
  const ligne = () => b.cl.getSheetByName('TP_FERMES').getDataRange().getValues().filter((l, i) => i > 0 && jourDe(l[1]) === J)[0];
  V('décor : 15 présents ce jour-là → jaune (il resterait 14)', cle().presents[J] === 15, cle().presents[J]);
  const r = dec({ decision: 'refuser', date: J });
  V('refus enregistré', r.success === true && r.fermes.indexOf(J) >= 0, r);
  const l = ligne();
  V('la fermeture garde QUI a été refusé et l\'effectif du moment (15)',
    l && /POSEUR/.test(l[4]) && /ZORRO/.test(l[4]) && Number(l[5]) === 15, l);
  V('l\'en-tête de TP_FERMES porte MARS et EFFECTIF',
    JSON.stringify(b.cl.getSheetByName('TP_FERMES').getDataRange().getValues()[0].slice(0, 6)) === JSON.stringify(['ANNEE', 'DATE', 'PAR', 'QUAND', 'MARS', 'EFFECTIF']));
  b.envois.length = 0;
  V('tant que rien ne bouge, le jour reste fermé à la reconstruction', cle().fermes.indexOf(J) >= 0 && b.envois.length === 0, b.envois);
  // Un collègue libère le jour : son TP est retiré du planning → 16 présents, vert.
  V('décor : le TP du collègue est retiré du planning', vm.runInContext(`_tpGrilleEcrire_(2027, 'PLEIN01', '${J}', '')`, b.ctx) === true);
  b.envois.length = 0;
  const c2 = cle();
  V('16 présents (il resterait 15) → le jour sort des fermés tout seul', c2.presents[J] === 16 && c2.fermes.indexOf(J) < 0, [c2.presents[J], c2.fermes]);
  V('…la ligne a quitté TP_FERMES', !ligne());
  const cibles = b.envois.map(e => e.cible.id).sort();
  V('les DEUX refusés, et eux seuls, sont prévenus', JSON.stringify(cibles) === JSON.stringify(['POSEUR', 'ZORRO']), b.envois);
  V('…message lisible : jour de nouveau ouvert, avec la date en clair',
    b.envois.every(e => /ouvert/i.test(e.titre + e.corps) && /mardi 2 mars/.test(e.corps)), b.envois[0]);
  V('…leur demande n\'est PAS remise en attente d\'office', !b.demandes().some(x => x.date === J), b.demandes());
  b.envois.length = 0;
  cle();
  V('reconstruire encore ne renvoie aucune notification (une seule fois)', b.envois.length === 0, b.envois);
  const res = vm.runInContext(`JSON.parse(JSON.stringify(_tpRouvrirSiLibere_(2027, {}))) `, b.ctx);
  V('rien à rouvrir → liste vide', Array.isArray(res) && res.length === 0, res);
}
{
  /* Contre-preuves : un refus sur un jour DÉJÀ vert (refus délibéré) n'est
     jamais défait ; une fermeture sans effectif enregistré non plus ; un jour
     qui remonte sans redevenir vert reste fermé. */
  const b = monde({ indispos: [['PLEIN01', '2027-03-03', 'TP'], ['PLEIN02', '2027-03-03', 'TP']] });
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b.ctx);
  vm.runInContext("_tpFermerJour_(2027, '2027-03-01', 'ADMIN', ['POSEUR'], 16)", b.ctx);   // déjà vert au refus
  vm.runInContext("_tpFermerJour_(2027, '2027-03-04', 'ADMIN', ['POSEUR'])", b.ctx);       // sans effectif
  vm.runInContext("_tpFermerJour_(2027, '2027-03-03', 'ADMIN', ['ZORRO'], 14)", b.ctx);    // 14 au refus
  vm.runInContext("_tpGrilleEcrire_(2027, 'PLEIN01', '2027-03-03', '')", b.ctx);           // → 15 : jaune
  b.envois.length = 0;
  const f = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027).fermes))', b.ctx);
  V('refus posé sur un jour déjà vert → reste fermé', f.indexOf('2027-03-01') >= 0, f);
  V('fermeture sans effectif enregistré → reste fermée', f.indexOf('2027-03-04') >= 0, f);
  V('effectif remonté mais jour encore jaune → reste fermé', f.indexOf('2027-03-03') >= 0, f);
  V('…et personne n\'est prévenu', b.envois.length === 0, b.envois);
  vm.runInContext("_tpGrilleEcrire_(2027, 'PLEIN02', '2027-03-03', '')", b.ctx);           // → 16 : vert
  const f2 = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027).fermes))', b.ctx);
  V('…puis vert → rouvert, ZORRO prévenu', f2.indexOf('2027-03-03') < 0 && b.envois.length === 1 && b.envois[0].cible.id === 'ZORRO', [f2, b.envois]);
  V('un jour PASSÉ ne se rouvre jamais (le code compare à aujourd\'hui)',
    /if \(!ds \|\| ds < auj\) continue;/.test(fs.readFileSync('../gas/temps_partiel.gs', 'utf8')));
}

console.log('\n═══ PT23 · le bloc comité d\'admin : effectif de l\'INSTANT ═══');
{
  const bacA = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set });
  vm.runInContext(extraireFonction('../admin.html', 'tpcPresentsSi'), bacA);
  bacA.TPC = { presents: { '2027-03-23': 15, '2027-04-02': 15 },
    demandes: [
      { id: 'SERVANT', jour: '2027-03-23', etat: null },
      { id: 'CHAPUIS', jour: '2027-03-23', etat: null },
      { id: 'ZEVACO', jour: '2027-04-02', etat: null }] };
  const psi = (i) => vm.runInContext(`tpcPresentsSi(TPC.demandes[${i}])`, bacA);
  V('avant toute décision : 14 présents si on valide (15 − le demandeur)', psi(0) === 14 && psi(1) === 14, [psi(0), psi(1)]);
  bacA.TPC.demandes[0].etat = 'ok';
  V('SERVANT validé → la ligne de CHAPUIS se recalcule : 13 (le point de la maquette)', psi(1) === 13, psi(1));
  V('…et le jour d\'un AUTRE jour ne bouge pas', psi(2) === 14, psi(2));
  /* (01/12/2026) Défaut vu en réel : « 14 présents si vous validez », puis après le clic
     « Validé — 13 présents ». tpcDecider décrémentait l'effectif ET tpcPresentsSi
     retirait les validations de la séance : le MAR était compté absent deux fois. */
  {
    const bacD = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set, Promise });
    ['tpcPresentsSi', 'tpcDecider', 'tpcAnnuler'].forEach(n => vm.runInContext(extraireFonction('../admin.html', n), bacD));
    vm.runInContext('async ' + extraireFonction('../admin.html', 'tpcEnvoyer'), bacD);
    vm.runInContext('var __rendus = 0; function tpcRendre(){ __rendus++; } function showToast(){} function getInitials(x){ return x; } function _ctlPl(n,a,b){ return n + " " + (n > 1 ? b : a); } function _tpcFaitsNoter(){} var CTL = { charge: false }; var TPC_BILAN = ""; var TPC_ENVOI = false; function _tpcMaj(){} var __bouton = { textContent: "", disabled: false }; var document = { getElementById: function(){ return __bouton; } }; var __lot = null; async function api(o){ __lot = o; return { success: true, faits: 1, rates: 0, detail: o.decisions.map(function(d){ return Object.assign({ success: true }, d); }) }; }', bacD);
    bacD.TPC = { annee: 2027, fermes: new Set(), presents: { '2027-04-09': 15 },
      demandes: [{ id: 'WINTER', jour: '2027-04-09', etat: null }, { id: 'XAVIER', jour: '2027-04-09', etat: null }] };
    const ps = i => vm.runInContext(`tpcPresentsSi(TPC.demandes[${i}])`, bacD);
    V('PT23b avant le clic : 14 présents si on valide', ps(0) === 14, ps(0));
    vm.runInContext('tpcDecider(0, "ok")', bacD);
    V('PT23b après le clic « Valider » : la ligne validée dit toujours 14 (plus 13)', ps(0) === 14, ps(0));
    V('PT23b …l\'autre demande du même jour passe à 13 (une seule fois)', ps(1) === 13, ps(1));
    vm.runInContext('tpcAnnuler(0)', bacD);
    V('PT23b annuler rend l\'état de départ (14 et 14), effectif de base intact', ps(0) === 14 && ps(1) === 14 && bacD.TPC.presents['2027-04-09'] === 15, [ps(0), ps(1), bacD.TPC.presents['2027-04-09']]);
    vm.runInContext('tpcDecider(0, "ok")', bacD);
    __attentes.push(vm.runInContext('tpcEnvoyer()', bacD).then(() => V('PT23b après « Enregistrer » : la validation sort de la séance, l\'effectif de base passe à 14, l\'autre demande reste à 13',
      bacD.TPC.demandes.length === 1 && bacD.TPC.presents['2027-04-09'] === 14 && ps(0) === 13, [bacD.TPC.demandes.length, bacD.TPC.presents['2027-04-09'], ps(0)])));
  }
  const adm = fs.readFileSync('../admin.html', 'utf8');
  /* (19/11/2026) Décision du responsable : la validation des TP en attente se fait
     dans l'onglet Contrôles (2e onglet), plus dans l'onglet Équipe. */
  V('le bloc est accroché à l\'onglet Contrôles', /name==='controles'[^\n]*tpcCharger\(\)/.test(adm));
  V('…et plus à l\'onglet Équipe', !/name==='equipe'[^\n]*tpcCharger\(\)/.test(adm));
  (() => {
    const pC = adm.indexOf('id="panel-controles"'), pB = adm.indexOf('id="tpcBloc"'), pE = adm.indexOf('id="panel-equipe"');
    const fin = adm.indexOf('class="tab-panel"', pC + 10);
    V('le bloc de validation vit dans le panneau Contrôles', pC > 0 && pB > pC && (fin < 0 || pB < fin), [pC, pB, fin]);
    V('le panneau Équipe ne porte plus le bloc', !(pB > pE && pB < adm.indexOf('class="tab-panel"', pE + 10)));
    const ordre = [...adm.matchAll(/class="nav-tab[^"]*" onclick="showTab\('([a-z]+)'\)/g)].map(m => m[1]);
    V('l\'onglet Contrôles est le 2e de la barre, juste après Planning', ordre[0] === 'planning' && ordre[1] === 'controles', ordre);
    /* (19/11/2026) Décision du responsable : l'encart « N jours à valider » doublait
       la tuile violette Temps partiel — une seule tuile, 2 en 1. */
    V('plus d\'encart orange : la validation s\'ouvre depuis la tuile Temps partiel',
      !/class="tpc-alerte"/.test(adm) && /function _tpcBande\(/.test(adm) && /_tpcTuile\(/.test(adm) && /onclick="tpcOuvrir\(\)"/.test(adm));
  })();
  V('les décisions partent en LOT, plus une par une',
    /action: 'deciderJourTpLot'/.test(adm) && !/action: 'deciderJourTp',/.test(adm));
  V('on peut tout défaire AVANT d\'enregistrer', /function tpcToutAnnuler/.test(adm));
}


console.log('\n═══ PT24 · lot 5 serveur : phase à DEUX années, jours passés figés ═══');
{
  // Phase multi-années : GARDES_2027+LIENS_R_2027 ET GARDES_2028+LIENS_R_2028, active 2027
  const b2a = monde({});
  b2a.cl.ajouter('GARDES_2028', b2a.cl.getSheetByName('GARDES_2027').getDataRange().getValues().map(r => r.slice()));
  b2a.cl.ajouter('LIENS_R_2028', [['A']]);
  b2a.cl.getSheetByName('CONFIG').getDataRange().getValues();   // témoin : lecture ok
  const cfg = b2a.cl.getSheetByName('CONFIG');
  const d = cfg.getDataRange().getValues();
  for (let r = 0; r < d.length; r++) if (String(d[r][0]) === 'ANNEE_ACTIVE') cfg.lignes[r][1] = 2027;
  const ph2 = vm.runInContext('_phaseTp_()', b2a.ctx);
  V('deux années générées → phase ouverte sur LES DEUX, la plus récente en tête',
    ph2.actif === true && JSON.stringify(ph2.annees) === '[2027,2028]' && ph2.annee === 2028, ph2);
  const repMauvaise = b2a.appel({ tp: true, year: 2026, indispos: { '2026-03-01': 'TP' } }, MAR);
  V('demander une année NON ouverte → refus chiffré, jamais de repli',
    repMauvaise.success === false && /2026/.test(repMauvaise.error || ''), repMauvaise.error);
  const rep27 = b2a.appel({ tp: true, year: 2027, indispos: { '2027-03-01': 'TP' } }, MAR);
  V('demander explicitement 2027 alors que 2028 existe → la pose va dans 2027',
    rep27.success === true && rep27.annee === 2027 && b2a.lireGarde('POSEUR', '2027-03-01') === 'TP', rep27);

  // Jours passés figés : « aujourd'hui » forcé au 15/06/2027 dans ce monde
  const b = monde({ indispos: [['POSEUR', '2027-03-09', 'TP'], ['POSEUR', '2027-03-10', 'TPA'], ['POSEUR', '2027-09-06', 'TP']] });
  b.ctx.Utilities = { formatDate: () => '2027-06-15' };
  const repVide = b.appel({ tp: true, indispos: {} }, MAR);
  V('envoi SANS les jours passés → le TP révolu est CONSERVÉ dans la grille (figé)',
    b.lireGarde('POSEUR', '2027-03-09') === 'TP', b.lireGarde('POSEUR', '2027-03-09'));
  V('…et une demande en attente sur un jour révolu EXPIRE : plus personne ne la validera',
    !b.demandes().some(x => x.date === '2027-03-10'), b.demandes());
  V('…et le TP passé reste COMPTÉ dans le quota', repVide.quota.valides >= 1, repVide.quota);
  V('…le TP futur absent de l\'envoi, lui, est bien retiré (règle inchangée)',
    !b.lireGarde('POSEUR', '2027-09-06'), b.lireInd('POSEUR', 2027)['2027-09-06']);
  const repRetro = b.appel({ tp: true, indispos: { '2027-03-09': 'TP', '2027-03-10': 'TPA', '2027-02-01': 'TP' } }, MAR);
  V('poser rétroactivement sur un jour révolu → « jour passé »',
    repRetro.resultat['2027-02-01'] === 'jour passé', repRetro.resultat['2027-02-01']);
  V('un TP passé renvoyé tel quel est figé, pas re-jugé',
    repRetro.resultat['2027-03-09'] === 'TP', repRetro.resultat);
  const bAdm = monde({ indispos: [['ZORRO', '2027-03-09', 'TP']] });
  bAdm.ctx.Utilities = { formatDate: () => '2027-06-15' };
  bAdm.appel({ tp: true, doctorId: 'ZORRO', indispos: {} }, ADMIN);
  V('le comité, lui, PEUT corriger l\'historique (TP passé retiré)',
    !bAdm.lireGarde('ZORRO', '2027-03-09'), bAdm.lireGarde('ZORRO', '2027-03-09'));
}

console.log('\n═══ PT25 · lot 5 écran : le passé figé, le compteur, l\'année au départ ═══');
{
  const bacE = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set });
  ['tpxBadge', 'tpxAujourdhui', 'tpxEtat', 'tpxCompte'].forEach(n => vm.runInContext(extraireFonction('../indispos.html', n), bacE));
  bacE.TPX = { annee: 2025, presents: { '2025-03-03': 16 }, feries: new Set(), fermes: new Set(),
    jours: { '2025-03-04': 'TP', '2025-03-05': 'TPA', '2025-03-06': 'G' }, quota: 26, pend: {}, retire: new Set() };
  const et = (d) => vm.runInContext(`tpxEtat('${d}')`, bacE);
  V('un TP révolu s\'affiche violet mais FIGÉ', et('2025-03-04').s === 'pose' && et('2025-03-04').passe === true, et('2025-03-04'));
  V('une garde révolue garde son badge, figée', et('2025-03-06').s === 'bloque' && et('2025-03-06').passe === true);
  V('un jour révolu resté vide est gris « PASSÉ »', et('2025-03-03').badge && et('2025-03-03').badge.b === 'PASSÉ', et('2025-03-03'));
  const c = vm.runInContext('tpxCompte()', bacE);
  V('le compteur : le TP passé compte POSÉ, la TPA expirée ne compte plus « sous réserve »',
    c.poses === 1 && c.reserves === 0, c);
  const page = fs.readFileSync('../indispos.html', 'utf8');
  V('l\'enregistrement porte l\'année affichée ({ tp, year })',
    /saveIndispos', \{ tp: true, year: TPX\.annee, indispos: map[,} ]/.test(page));
  V('un jour passé ne réagit plus au toucher', /e\.passe[\s\S]{0,80}Ce jour est passé/.test(page));
  V('le sélecteur d\'années existe et reste caché à une seule année ouverte',
    /tpxAnnees/.test(page) && /tpxChangerAnnee/.test(page) && /ans\.length < 2/.test(page));
}

console.log('\n═══ PT26 · lot 5 comité : fusion des années ouvertes, demandes expirées écartées ═══');
{
  const adm = fs.readFileSync('../admin.html', 'utf8');
  V('le bloc comité fusionne TOUTES les clés ouvertes', /cles\.forEach[\s\S]{0,300}Object\.assign\(TPC\.presents/.test(adm));
  V('une TPA expirée n\'est pas listée (jour ≥ aujourd\'hui)', /'TPA' && ds >= auj/.test(adm));
  /* (23/08/2026) admin.html parle au serveur par api({action}), jamais par
     apiCall — le motif suit la vraie forme d'appel de la page. */
  V('le repli serveur va chercher les autres années ouvertes',
    /r\.annees[\s\S]{0,240}action: 'getPoseTp', year: yA/.test(adm));
}


console.log('\n═══ PT27 · CORRECTIF : le portail s\'ouvre par le relais — la tuile doit y trouver ses critères ═══');
{
  /* Défaut du 22/08 au soir, trouvé en production : index.html appelle
     miroirBootDash() puis applyUserBadge(m.identite). L\'identité venait de la
     clé `acces` et du Worker, qui ne portaient NI phase NI quotité NI tpFixe :
     la tuile restait invisible pour les 8 éligibles. Les trois étages sont
     testés ici, plus le consommateur (le filtre de tuiles). */
  const b = monde({});
  ['_tpFixeDe_', '_quotiteDe_', '_phaseTp_'].forEach(n => {
    try { vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx); } catch (e) {}
  });
  vm.runInContext('function _indisposOuverte_() { return false; }', b.ctx);
  vm.runInContext('function getIndisposYear() { return 2026; }', b.ctx);
  vm.runInContext('function _configRows_() { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("CONFIG").getDataRange().getValues(); }', b.ctx);
  vm.runInContext('var Utilities = { computeDigest: function () { return [1, 2, 3]; }, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 } };', b.ctx);
  vm.runInContext(extraireFonction('../gas/miroir.gs', '_miroirSha256_'), b.ctx);
  vm.runInContext(extraireFonction('../gas/miroir.gs', '_miroirConstruireAcces_'), b.ctx);
  const acces = vm.runInContext('_miroirConstruireAcces_()', b.ctx);
  V('la clé `acces` porte la phase TP', acces.phaseTp && acces.phaseTp.actif === true && acces.phaseTp.annee === 2027, acces.phaseTp);
  const moi = acces.users.filter(function (u) { return u.id === 'POSEUR'; })[0];
  const plein = acces.users.filter(function (u) { return u.id === 'PLEIN01'; })[0];
  V('chaque MAR porte SA quotité', moi && moi.quotite === 80 && plein && plein.quotite === 100, [moi && moi.quotite, plein && plein.quotite]);
  V('…et son drapeau « jours fixes / rythme 2 sur 2 »', moi && moi.tpFixe === false, moi && moi.tpFixe);

  // Étage Worker : la liste blanche doit laisser passer les trois champs
  const W = fs.readFileSync('../cloudflare/worker.js', 'utf8');
  V('le Worker recopie phaseTp dans l\'identité', /identite = \{[\s\S]{0,900}phaseTp: acces\.phaseTp/.test(W));
  V('…ainsi que quotite et tpFixe', /quotite: Number\(user\.quotite\)[\s\S]{0,120}tpFixe: !!user\.tpFixe/.test(W));
  V('vieille clé `acces` → valeurs sûres, tuile cachée (aucune erreur)',
    /phaseTp: acces\.phaseTp \|\| \{ actif: false/.test(W) && /Number\(user\.quotite\) \|\| 100/.test(W));

  // Le consommateur : le portail ouvre par le relais, PAS par la connexion GAS
  const dash = fs.readFileSync('../index.html', 'utf8');
  V('témoin du défaut : le portail s\'ouvre par le relais, qui pose l\'identité',
    /applyUserBadge\(m\.identite/.test(dash) && /const _mb = await miroirBootDash\(\);/.test(dash) && /_mb === true/.test(dash));   // (29/11/2026) le résultat est gardé : 'comite' = code du comité, refusé
  V('applyUserBadge lit les trois champs de l\'identité reçue',
    /PHASE_TP = \(r\.phaseTp && r\.phaseTp\.actif\)/.test(dash) && /MY_QUOTITE = Number\(r\.quotite\)/.test(dash) && /MY_TPFIXE = !!r\.tpFixe/.test(dash));

  // La phase vit dans `acces` : générer une année doit reconstruire cette clé
  const M = fs.readFileSync('../gas/miroir.gs', 'utf8');
  V('generateGardes reconstruit `acces` (sinon la tuile attendrait la synchro horaire)',
    /generateGardes:\s*\['annees', 'acces'/.test(M));
  V('archiveYear aussi (la phase se referme avec l\'archivage)', /archiveYear:\s*\['planning', 'affectations', 'annees', 'acces'/.test(M));
}


console.log('\n═══ PT28 · LE VOYAGE : la clé mise en texte, servie par le relais, montée dans la VRAIE page ═══');
{
  /* Défaut du 23/08 au matin, trouvé en production : `getJoursFeries` renvoie
     un ENSEMBLE. Le banc passait l'objet directement — intact. La copie rapide,
     elle, met tout en TEXTE : un ensemble y devient {}, et l'écran plantait sur
     `new Set({})`. Écran blanc, erreur avalée par le filet de connexion.
     Ce scénario refait le trajet complet : construction → texte → relais →
     page réelle pilotée, et exige un calendrier affiché. */
  const b = monde({});
  ['_tpFermesSheet_', '_tpFermes_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_construirePoseTp_'), b.ctx);
  const cle = vm.runInContext('_construirePoseTp_(2027)', b.ctx);

  // 1. Le voyage en texte, celui de la copie rapide
  const apres = JSON.parse(JSON.stringify(cle));
  V('les fériés voyagent en LISTE (un ensemble deviendrait {} — la cause du 23/08)',
    Array.isArray(apres.joursFeries) && apres.joursFeries.length > 0, apres.joursFeries);
  V('les jours fermés aussi', Array.isArray(apres.fermes));
  V('rien ne se perd en route : effectifs et blocages intacts',
    Object.keys(apres.presents).length === Object.keys(cle.presents).length
    && Object.keys(apres.parMar).length === Object.keys(cle.parMar).length);
  const suspects = [];
  (function scanne(o, chemin) {
    if (o instanceof Set || o instanceof Map) { suspects.push(chemin); return; }
    if (o && typeof o === 'object' && !Array.isArray(o)) {
      Object.keys(o).forEach(function (k) { scanne(o[k], chemin + '.' + k); });
    }
  })(cle, 'pose_tp');
  V('aucun ensemble ni table n\'est laissé dans la clé (ils ne survivent pas au voyage)',
    suspects.length === 0, suspects);

  // Le pilotage de la VRAIE page avec cette clé : scénario banc_pose_tp_page.js
}


console.log('\n═══ PT29 · la réponse du comité se NOTIFIE, à la bonne personne ═══');
{
  /* (23/08/2026) Décision du responsable : validation ET refus se notifient au MAR
     concerné. Un refus ferme le jour pour toute l'équipe, mais SEULS les
     demandeurs sont prévenus — les autres le verront noir, sans message. */
  const b = monde({ indispos: [['POSEUR', '2027-03-02', 'TPA'], ['ZORRO', '2027-03-02', 'TPA'],
                               ['POSEUR', '2027-03-05', 'TPA']] });
  const envois = b.envois;
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  const dec = (p) => vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify(p)}, ${JSON.stringify(ADMIN)})`, b.ctx);

  V('la date se dit en toutes lettres, pas en chiffres',
    vm.runInContext("_tpJourLisible_('2027-02-18')", b.ctx) === 'jeudi 18 février',
    vm.runInContext("_tpJourLisible_('2027-02-18')", b.ctx));

  envois.length = 0;
  dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' });
  V('valider → UNE notification, au seul MAR concerné',
    envois.length === 1 && envois[0].cible.id === 'POSEUR', envois);
  V('…elle dit que le jour est validé, avec la date lisible',
    /validé/i.test(envois[0].titre) && /mardi 2 mars/.test(envois[0].corps), envois[0]);
  V('…et elle ramène sur l\'écran de pose', /indispos\.html\?tp=1/.test(envois[0].url), envois[0].url);

  envois.length = 0;
  dec({ decision: 'annuler_validation', doctorId: 'POSEUR', date: '2027-03-02' });
  V('annuler une validation prévient aussi (le jour redevient incertain)',
    envois.length === 1 && /attente/i.test(envois[0].titre), envois);

  envois.length = 0;
  const r = dec({ decision: 'refuser', date: '2027-03-02' });
  const vises = envois.map(function (e) { return e.cible.id; }).sort();
  V('refuser → les DEUX demandeurs de ce jour sont prévenus',
    envois.length === 2 && vises[0] === 'POSEUR' && vises[1] === 'ZORRO', vises);
  V('…et personne d\'autre : les 14 autres MARs verront le jour noir, sans message',
    envois.every(function (e) { return e.cible && e.cible.id; }) && envois.length === 2, envois.length);
  V('le message dit pourquoi, sans jargon',
    /refusé/i.test(envois[0].titre) && /trop réduite/.test(envois[0].corps), envois[0]);

  envois.length = 0;
  dec({ decision: 'annuler_refus', date: '2027-03-02', retablir: r.rendues });
  V('annuler un refus prévient ceux qu\'on rétablit', envois.length === 2, envois.map(function (e) { return e.cible.id; }));

  /* Garde-fou : une notification qui échoue ne doit JAMAIS faire rater la
     décision — c'est la règle du canal depuis le 12/08. */
  vm.runInContext('function notifierPush_() { throw new Error("relais injoignable"); }', b.ctx);
  let jete = null, ok2 = null;
  try { ok2 = dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-05' }); } catch (e) { jete = e; }
  V('une notification en échec ne fait pas échouer la décision',
    !jete && ok2 && ok2.success === true && b.lireGarde('POSEUR', '2027-03-05') === 'TP', jete && jete.message);
}


console.log('\n═══ PT30 · la republication est DIFFÉRÉE : personne n\'attend dix secondes ═══');
{
  /* (23/08/2026) Republier coûte ~10 s (mesure du 09/08). Dans la requête,
     chaque validation ferait attendre le comité — cinquante secondes sur une
     série de cinq. La requête NOTE l'année et arme UN déclencheur unique ;
     la republication tombe dans la minute. Au pire, le planning publié a une
     minute de retard : le classeur, lui, est déjà juste. */
  const b = monde({ indispos: [['POSEUR', '2027-03-02', 'TPA'], ['ZORRO', '2027-03-02', 'TPA'],
                               ['POSEUR', '2027-03-05', 'TPA']] });
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  const dec = (p) => vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify(p)}, ${JSON.stringify(ADMIN)})`, b.ctx);

  b.republications.length = 0;
  const v1 = dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' });
  V('la décision aboutit sans republier dans la requête',
    v1.success === true && b.republications.length === 0, b.republications);
  V('…l\'année est notée pour plus tard', JSON.stringify(b.file()) === '[2027]', b.file());
  V('…et UN déclencheur est armé', b.declencheurs.filter(x => x === 'tpRepublicationDifferee').length === 1, b.declencheurs);

  const v2 = dec({ decision: 'valider', doctorId: 'ZORRO', date: '2027-03-02' });
  V('une deuxième décision n\'arme PAS un deuxième déclencheur',
    v2.success === true && b.declencheurs.filter(x => x === 'tpRepublicationDifferee').length === 1, b.declencheurs);
  V('…et la file ne double pas l\'année', JSON.stringify(b.file()) === '[2027]', b.file());
  V('le planning est déjà juste dans le classeur, avant même de republier',
    b.lireGarde('POSEUR', '2027-03-02') === 'TP' && b.lireGarde('ZORRO', '2027-03-02') === 'TP');

  b.jouerDifferee();
  V('le déclencheur republie UNE fois pour les deux décisions',
    b.republications.length === 1 && b.republications[0] === 2027, b.republications);
  V('…il se nettoie derrière lui', b.declencheurs.indexOf('tpRepublicationDifferee') === -1, b.declencheurs);
  V('…et vide la file', JSON.stringify(b.file()) === '[]', b.file());

  // Une pose de MAR suit le même chemin
  const b2 = monde({});
  b2.republications.length = 0;
  const rep = b2.appel({ tp: true, indispos: { '2027-03-01': 'TP', '2027-03-03': 'TP' } }, MAR);
  V('une pose de plusieurs jours ne republie pas non plus dans la requête',
    rep.success === true && b2.republications.length === 0 && JSON.stringify(b2.file()) === '[2027]', b2.file());
  b2.jouerDifferee();
  V('…une seule republication pour tout l\'envoi', b2.republications.length === 1, b2.republications);
}


console.log('\n═══ PT31 · deux défauts trouvés en production le 23/08 ═══');
{
  /* (a) L'ANNÉE DOIT VOYAGER. Le serveur choisit les clés à rafraîchir avec
     `payload.year`, sinon il retombe sur l'année ACTIVE. L'écran comité
     n'envoyait rien : après une validation sur 2027, il rafraîchissait 2026 —
     l'alerte restait affichée, et il fallait relancer la synchro à la main. */
  const adm = fs.readFileSync('../admin.html', 'utf8');
  const decisions = (adm.match(/action: 'deciderJourTp'/g) || []).length;
  const avecAnnee = (adm.match(/action: 'deciderJourTp', year: TPC\.annee/g) || []).length;
  V('l\'envoi groupé porte l\'année — sans elle le serveur rafraîchirait 2026',
    /action: 'deciderJourTpLot', year: TPC\.annee/.test(adm), 'année absente');
  V('…et TPC porte bien une année, prise sur la clé la plus récente', /annee: Number\(\(cles\[cles\.length - 1\]/.test(adm));
  const M = fs.readFileSync('../gas/miroir.gs', 'utf8');
  // (11/11/2026) La lecture est passée dans _miroirAnneeDuPayload_ (qui sait aussi
  // retrouver l'année d'une demande d'échange) ; la règle reste : payload, sinon active.
  V('témoin : le serveur lit l\'année dans le payload, sinon l\'année active',
    /if \(Number\(payload\.year\)\) return Number\(payload\.year\);/.test(M) && /const annee = anneeLue \|\| getActiveYear\(\);/.test(M));

  /* (b) RETIRER N'EST PAS REFUSER. Le récapitulatif rangeait tout verdict
     autre que TP/TPA dans les refusés : un MAR qui corrigeait sa propre
     erreur lisait « refusé ». */
  const page = fs.readFileSync('../indispos.html', 'utf8');
  V('le récapitulatif écarte « retiré » des refus', /r\[ds\] !== 'retiré'[\s\S]{0,320}refus\.push/.test(page));
  V('…et l\'annonce pour ce qu\'elle est : un retrait, à la demande du MAR',
    /jour' \+ \(retires\.length > 1 \? 's' : ''\) \+ ' retiré/.test(page) && /reviennent dans votre quota/.test(page));

  /* Le serveur, lui, dit bien « retiré » — c'est ce mot que l'écran lit. */
  const b = monde({ indispos: [['POSEUR', '2027-03-09', 'TP']] });
  const rep = b.appel({ tp: true, indispos: {} }, MAR);
  V('le serveur qualifie un jour rendu de « retiré », jamais de refus',
    rep.resultat['2027-03-09'] === 'retiré', rep.resultat);
  V('…et la case du planning est bien libérée', !b.lireGarde('POSEUR', '2027-03-09'));
}


console.log('\n═══ PT32 · trois nombres, trois mots — accordé, en attente, restant ═══');
{
  /* (23/08/2026, production) « 19 posés » à côté de « 7 sous réserve » et
     « 7 restants sur 26 » se lisait comme si les 19 contenaient les jaunes.
     Vérifié dans le classeur : 19 TP dans GARDES + 7 lignes en attente = 26
     jours posés. Les chiffres étaient justes, le vocabulaire non. */
  const page = fs.readFileSync('../indispos.html', 'utf8');
  /* (06/09/2026) Les trois chiffres ont été remplacés par une JAUGE en trois
     temps — déjà pris, posé à venir, en attente du comité — et une phrase. Le
     vocabulaire reste le point à tenir : « accordés » et « en attente du
     comité », jamais « posés » ni « sous réserve », qui laissaient croire que
     les jaunes étaient acquis. */
  V('le compteur dit « accordés », plus « posés »', /'Jours accordés · ' \+ TPX\.annee/.test(page));
  V('…et « en attente du comité », plus « sous réserve »', /' en attente du comité<\/span>'/.test(page));
  V('la jauge distingue le déjà-pris, le posé à venir et l\'attente',
    /id="tpxJaugePasse"/.test(page) && /id="tpxJauge"/.test(page) && /id="tpxJaugeRes"/.test(page));
  V('…et la phrase annonce ce qu\'il reste à poser', /il vous reste <b>' \+ restants/.test(page));
  V('le récapitulatif ne dit plus « rien à faire » sans nuance',
    /inscrits au planning, rien à faire/.test(page) && !/C\\'est bon, rien à faire/.test(page));
  V('les jours en attente sont annoncés comme un SUPPLÉMENT', /EN PLUS, en attente du comité/.test(page));
  V('…et comme absents du planning', /ne sont <b>pas<\/b> '\s*\+\s*'inscrits au planning/.test(page));
  V('le titre annonce combien de jours attendent', /'s attendent' : ' attend'/.test(page));

  /* Le compteur lui-même : les deux familles ne se mélangent jamais. */
  const bacE = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set });
  ['tpxBadge', 'tpxAujourdhui', 'tpxEtat', 'tpxCompte'].forEach(n => vm.runInContext(extraireFonction('../indispos.html', n), bacE));
  bacE.TPX = { annee: 2027, presents: {}, feries: new Set(), fermes: new Set(), quota: 26,
    jours: { '2027-11-02': 'TP', '2027-11-03': 'TP', '2027-12-15': 'TPA' }, pend: {}, retire: new Set() };
  const c = vm.runInContext('tpxCompte()', bacE);
  V('deux accordés et une demande ne font pas trois accordés',
    c.poses === 2 && c.reserves === 1, c);
}


console.log('\n═══ PT33 · le plafond couvre AUSSI les demandes en attente ═══');
{
  /* (23/08/2026) Sans plafond commun, on pouvait poser tout son quota en vert
     PUIS demander dix jours jaunes de plus — et finir au-dessus du quota si le
     comité disait oui. Accordés + en attente ne dépassent jamais le total. */
  const b = monde({});                       // POSEUR : 80 %, quota 3
  const envoi = {};
  ['2027-03-01', '2027-03-03', '2027-03-08'].forEach(d => { envoi[d] = 'TP'; });
  const r1 = b.appel({ tp: true, indispos: envoi }, MAR);
  const verts = Object.keys(r1.resultat).filter(d => r1.resultat[d] === 'TP').length;
  V('les trois jours du quota sont accordés', verts === 3, r1.resultat);
  envoi['2027-03-02'] = 'TP';                // un jour JAUNE en plus
  const r2 = b.appel({ tp: true, indispos: envoi }, MAR);
  V('une demande de plus est REFUSÉE : le quota est déjà pris',
    /quota atteint/.test(r2.resultat['2027-03-02'] || ''), r2.resultat['2027-03-02']);
  V('…et rien n\'est entré dans le registre', !b.demandes().some(x => x.date === '2027-03-02'), b.demandes());

  // L'inverse : une demande d'abord, puis des verts qui déborderaient.
  // Un absent de plus le 02/03 suffit à rendre ce jour JAUNE (sondé : 15 présents).
  const b2 = monde({ indispos: [['PLEIN01', '2027-03-02', 'VAC']] });
  const e2 = { '2027-03-02': 'TP' };         // jaune → demande
  const r3 = b2.appel({ tp: true, indispos: e2 }, MAR);
  V('un jour jaune part en demande', r3.resultat['2027-03-02'] === 'TPA', r3.resultat);
  V('le compte renvoyé distingue accordés et en attente',
    r3.quota.valides === 0 && r3.quota.attente === 1 && r3.quota.total === 3, r3.quota);
  ['2027-03-01', '2027-03-03', '2027-03-08'].forEach(d => { e2[d] = 'TP'; });
  const r4 = b2.appel({ tp: true, indispos: e2 }, MAR);
  const acc = Object.keys(r4.resultat).filter(d => r4.resultat[d] === 'TP').length;
  V('deux verts passent, le troisième est refusé — la demande occupe une place',
    acc === 2 && Object.keys(r4.resultat).some(d => /quota atteint/.test(r4.resultat[d] || '')), r4.resultat);

  const page = fs.readFileSync('../indispos.html', 'utf8');
  V('l\'écran refuse aussi de dépasser, sans attendre le serveur',
    /c\.poses \+ c\.reserves >= TPX\.quota/.test(page));
}

console.log('\n═══ PT34 · les décisions du comité partent EN LOT ═══');
{
  /* (23/08/2026) Chaque clic partait au serveur : quinze jours à trancher,
     quinze allers-retours. Le comité marque, puis envoie tout d'un coup. */
  const adm = fs.readFileSync('../admin.html', 'utf8');
  V('marquer une décision n\'appelle plus le serveur',
    /function tpcDecider\(i, etat\) \{[\s\S]{0,700}\}/.test(adm)
    && !/function tpcDecider[\s\S]{0,700}await api\(/.test(adm));
  V('un bouton d\'envoi groupé existe', /tpcEnvoyer/.test(adm) && /Enregistrer les décisions/.test(adm));
  V('…et il envoie UNE requête pour toute la série', /action: 'deciderJourTpLot', year: TPC\.annee, decisions/.test(adm));
  V('un refus n\'est envoyé qu\'une fois par jour (le serveur ferme le jour)', /if \(vus\[d\.jour\]\) return;/.test(adm));
  V('« Tout défaire » permet de revenir avant d\'enregistrer', /tpcToutAnnuler/.test(adm));
  V('la barre dit que rien n\'est enregistré avant le clic', /est enregistré tant que/.test(adm));

  const M = fs.readFileSync('../gas/miroir.gs', 'utf8');
  V('l\'action de lot rafraîchit les mêmes familles',
    /deciderJourTpLot:\s*\['indispos', 'acces', 'gardes', 'planning'\]/.test(M));
  V('le serveur expose bien l\'action de lot', /"deciderJourTpLot"\s*:\s*\{ role:/.test(SRC_IND));   // (15/09) table du routeur
  /* (27/11/2026) Le lot appelle la MÊME fonction qu'une décision isolée, directement :
     il tient déjà le verrou d'écriture, repasser par le routeur le redemanderait. */
  V('…et chaque ligne passe par la MÊME fonction qu\'une décision isolée',
    /function _act_deciderJourTpLot[\s\S]{0,1400}_act_deciderJourTp\(\{[\s\S]{0,160}action: 'deciderJourTp'/.test(SRC_IND)
    && !/function _act_deciderJourTpLot[\s\S]{0,1400}_routeRequete_\(/.test(SRC_IND.slice(SRC_IND.indexOf('function _act_deciderJourTpLot'), SRC_IND.indexOf('function _act_deciderJourTp('))));
  V('…un échec de ligne n\'arrête pas les autres', /catch \(eL\) \{[\s\S]{0,160}rates\+\+/.test(SRC_IND));
}


console.log('\n═══ PT35 · après un envoi, l\'écran se corrige SANS un appel de plus ═══');
{
  /* (23/08/2026) La copie rapide se rafraîchit ~1 min 45 après une écriture
     (trace LOGS). Deux mauvaises réponses : la relire tout de suite ferait
     revenir les demandes déjà tranchées ; relire le serveur coûterait 10 à
     20 s d'attente. La bonne : la réponse dit ligne par ligne ce qui est
     passé — on retire ces lignes, l'écran est juste instantanément. */
  const adm = fs.readFileSync('../admin.html', 'utf8');
  V('aucune relecture après l\'envoi', !/await tpcCharger\(/.test(adm.slice(adm.indexOf('async function tpcEnvoyer'))));
  V('les lignes traitées sont retirées d\'après le détail du serveur',
    /res\.detail \|\| \[\]/.test(adm) && /TPC\.demandes = TPC\.demandes\.filter/.test(adm));
  V('un refus retire toutes les demandes du jour', /passees\['refuser\|' \+ d\.jour/.test(adm));
  V('la copie rapide reste la source à l\'ouverture — c\'est elle qui est instantanée',
    /const m = await miroirRead\(\['pose_tp_'/.test(adm));
  V('le repli serveur ne sert que si la clé manque', /if \(!cles\.length\) \{\s*\n\s*const r = await api\(\{ action: 'getPoseTp' \}\)/.test(adm));
}

/* (11/10/2026) DATE LIMITE DE SAISIE — exécutée pour de vrai sur le handler livré.
   Passé minuit le soir de INDISPOS_FIN, un MAR ne peut plus rien enregistrer ;
   l'administrateur, si. Avant la date, rien ne change. (banc_fin_saisie.js) */
console.log('\n═══ PT-FIN · date limite de saisie ═══');
{
  const passee = monde({ campagne: true, finSaisie: '2020-10-30' });
  const r = passee.appel({ indispos: { '2027-03-10': 'INDISPO' }, annee: 2027 }, MAR);
  V('date passée : l\'enregistrement du MAR est refusé', r && r.success === false, r);
  V('…le refus dit la date', /close depuis le vendredi 30 octobre à minuit/.test((r && r.error) || ''), r);
  V('…et rien n\'est écrit', !passee.lireInd('POSEUR', 2027)['2027-03-10'], passee.lireInd('POSEUR', 2027));
  /* Par cette voie, le comité n'écrit que ses propres codes (congés, formations). */
  const ra = passee.appel({ doctorId: 'POSEUR', indispos: { '2027-03-10': 'VAC' }, annee: 2027 }, ADMIN);
  V('le comité peut toujours enregistrer après la date', ra && ra.success !== false && passee.lireInd('POSEUR', 2027)['2027-03-10'] === 'VAC', ra);
  const avenir = monde({ campagne: true, finSaisie: '2099-10-30' });
  avenir.appel({ indispos: { '2027-03-10': 'INDISPO' }, annee: 2027 }, MAR);
  V('date à venir : le MAR enregistre normalement', avenir.lireInd('POSEUR', 2027)['2027-03-10'] === 'INDISPO');
}

/* (10/11/2026) HISTORIQUE — chaque jour qui change d'état laisse une ligne
   horodatée, avec son auteur, et rien n'est jamais effacé. Demande du
   responsable : pouvoir arbitrer « qui a posé en premier ». */
console.log('\n═══ PT-HISTO · l\'onglet TRACES trace chaque TP posé, demandé, retiré ═══');
{
  const b = monde({ indispos: [['PLEIN01', '2027-03-02', 'VAC']] });
  /* L'archive des gardes HISTORIQUE existe dans le vrai classeur : elle ne doit jamais bouger. */
  const ARCH = [['ID','ANNEE','TOTAL','G','G2','LUN','MAR','MER','JEU','VEN','SAM','DIM','VD','VEILLE JF','JF','NOEL/AN','RECUP R','18H'],
                ['PLEIN01', 2025, 10, 6, 4, 1, 1, 1, 2, 1, 2, 2, 0, 0, 0, 1, 2, 3]];
  b.cl.ajouter('HISTORIQUE', ARCH.map(l => l.slice()));
  const archAvant = JSON.stringify(b.cl.getSheetByName('HISTORIQUE').lignes);
  /* Sheets convertit les textes de date en dates (le décor l'imite) : on relit en jour local. */
  const norm = v => (v instanceof Date || (v && typeof v.getFullYear === 'function'))
    ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : v;
  const histo = () => { const f = b.cl.getSheetByName('TRACES'); return f ? f.lignes.map(l => l.map(norm)) : []; };
  b.appel({ tp: true, indispos: { '2027-03-01': 'TP', '2027-03-02': 'TP' } }, MAR);
  let h = histo();
  V('l\'onglet est créé avec son en-tête', h.length >= 1 && h[0].join('|') === 'QUAND|ANNEE|QUOI|MAR|JOUR|JOUR2|AUTRE_MAR|PAR|DETAIL', h[0]);
  V('le TP posé et la demande sous réserve ont chacun leur ligne', h.some(l => l[2] === 'TP posé' && l[4] === '2027-03-01' && l[3] === 'POSEUR')
    && h.some(l => /sous réserve/.test(l[2]) && l[4] === '2027-03-02'), h);
  V('chaque ligne est horodatée et dit qui a agi (le MAR lui-même)', h.slice(1).every(l => /^\d{4}-\d\d-\d\d/.test(String(l[0])) && l[7] === 'POSEUR'), h);
  const n1 = h.length;
  b.appel({ tp: true, indispos: { '2027-03-01': 'TP', '2027-03-02': 'TP' } }, MAR);
  V('renvoyer les mêmes jours ne crée aucune ligne', histo().length === n1, histo().length);
  b.appel({ tp: true, indispos: { '2027-03-02': 'TP' } }, MAR);
  h = histo();
  V('un TP retiré a sa ligne', h.some(l => l[2] === 'TP retiré' && l[4] === '2027-03-01'), h);
  V('les lignes précédentes sont toujours là (rien n\'est effacé)', h.length === n1 + 1 && h.slice(0, n1).join() === histo().slice(0, n1).join());
  b.appel({ tp: true, doctorId: 'POSEUR', indispos: { '2027-03-02': 'TP', '2027-03-04': 'TP' } }, ADMIN);
  V('posé par le comité pour un MAR : l\'auteur est le comité', histo().some(l => l[2] === 'TP posé' && l[4] === '2027-03-04' && /^comité \(ADMIN\)/.test(l[7])), histo());
  V('l\'archive HISTORIQUE n\'a pas bougé d\'une case (aucune ligne ajoutée)', JSON.stringify(b.cl.getSheetByName('HISTORIQUE').lignes) === archAvant,
    b.cl.getSheetByName('HISTORIQUE').lignes.length);
  /* Contrat : la pose passe par l'historique. */
  const src = require('./stubs').sourceGasTout();
  V('le code de pose appelle bien l\'historique', /historiser_\(lignes\.map/.test(src));
}
{ const src = require('./stubs').sourceGasTout() + fs.readFileSync('../gas/echanges.gs', 'utf8');
  V('modifications du comité, échanges acceptés, décisions sur les TP et lot de 18 h passent aussi par l\'historique',
    /quoi: 'modification : ' \+ type/.test(src) && /accepte la demande de/.test(src) && /TP validé par le comité/.test(src)
    && /TP refusé \(jour fermé par le comité\)/.test(src) && /18 h réattribué \(lot\)/.test(src));
  V('le code ne supprime jamais de ligne de l\'historique', !/(HISTORIQUE|TRACES)[^\n]*(deleteRow|clear)/.test(src));
  V('le suivi des gestes a son propre onglet, distinct de l\'archive HISTORIQUE', /const HISTORIQUE_ONGLET = 'TRACES';/.test(src)); }

console.log('\n═══ PT-R1 · semaine Réa 1 (16/11/2026) : TP NON bloquant — accepté et signalé, semaine envoyée à l\'écran ═══');
{
  const avecRea1 = (b) => {
    /* REA1_2027 tel que le vrai : « Du » en JJ/MM/AAAA, colonne REA 1. POSEUR est Réa 1 la semaine du 08/03. */
    b.cl.ajouter('REA1_2027', [['Semaine n°','Du','Au','REA 1 (1re semaine)','REA 2 (2e semaine)'], ['10','08/03/2027','12/03/2027','POSEUR','ZORRO']]);
    ['_echangesTexteDate_', '_recupsDecale_', '_recupsDow_', '_rea1Jours_'].forEach(n =>
      vm.runInContext(extraireFonction('../gas/echanges.gs', n), b.ctx));
    return b;
  };
  let b = avecRea1(monde());
  let rep = b.appel({ tp: true, indispos: { '2027-03-08': 'TP', '2027-03-16': 'TP' } }, MAR);
  V('MAR : un jour de sa semaine Réa 1 PASSE (pas bloquant)', rep.resultat['2027-03-08'] === 'TP' && b.lireGarde('POSEUR', '2027-03-08') === 'TP', rep.resultat);
  V('MAR : …et il est signalé (alertesRea1), le jour hors semaine non', JSON.stringify(rep.alertesRea1) === '["2027-03-08"]', rep.alertesRea1);
  /* (30/12/2026) La confirmation du MAR est gardée dans HISTORIQUE — jamais affirmée sans avoir été reçue. */
  const histoTp = x => { const h = x.cl.getSheetByName(vm.runInContext('HISTORIQUE_ONGLET', x.ctx)); return h ? h.getDataRange().getValues().slice(1).map(l => String(l[8])) : []; };
  V('HISTORIQUE : sans confirmation reçue, « signalée au récapitulatif », jamais « a confirmé »',
    histoTp(b).filter(d => /semaine Réa 1 : signalée au récapitulatif/.test(d)).length === 1 && !histoTp(b).some(d => /a confirmé/.test(d)), histoTp(b));
  b = avecRea1(monde());
  b.appel({ tp: true, indispos: { '2027-03-08': 'TP', '2027-03-16': 'TP' }, confirmesRea1: ['2027-03-08'] }, MAR);
  V('HISTORIQUE : TP confirmé → « prévenu, a confirmé à l\'écran », sur ce jour seulement', histoTp(b).filter(d => /semaine Réa 1 : prévenu, a confirmé à l'écran/.test(d)).length === 1 && histoTp(b).filter(d => /Réa 1/.test(d)).length === 1, histoTp(b));
  b.appel({ tp: true, indispos: { '2027-03-16': 'TP' } }, MAR);
  V('…retirer le jour n\'ajoute aucune mention Réa 1', histoTp(b).filter(d => /Réa 1/.test(d)).length === 1, histoTp(b));
  b = avecRea1(monde());
  b.appel({ tp: true, doctorId: 'POSEUR', indispos: { '2027-03-09': 'TP' }, confirmesRea1: ['2027-03-09'] }, ADMIN);
  V('HISTORIQUE : posé par le comité → jamais « a confirmé »', histoTp(b).length === 1 && !histoTp(b).some(d => /a confirmé/.test(d)), histoTp(b));
  b = avecRea1(monde());
  rep = b.appel({ tp: true, doctorId: 'POSEUR', indispos: { '2027-03-09': 'TP' } }, ADMIN);
  V('COMITÉ : le jour passe, signalé aussi', rep.resultat['2027-03-09'] === 'TP' && JSON.stringify(rep.alertesRea1) === '["2027-03-09"]', rep);
  b = avecRea1(monde());
  rep = b.appel({ tp: true, indispos: { '2027-03-08': 'TP' } }, { role: 'mar', id: 'ZORRO' });
  V('un autre MAR (pas Réa 1 cette semaine) : aucun signalement', rep.resultat['2027-03-08'] === 'TP' && rep.alertesRea1.length === 0, rep);
  b = monde();
  rep = b.appel({ tp: true, indispos: { '2027-03-08': 'TP' } }, MAR);
  V('contre-épreuve — sans onglet REA1 : rien de signalé', rep.resultat['2027-03-08'] === 'TP' && rep.alertesRea1.length === 0, rep);
  b = avecRea1(monde());
  ['_tpFermes_', '_construirePoseTp_'].forEach(n => vm.runInContext(extraireFonction('../gas/Indispos.gs', n), b.ctx));
  const cle = vm.runInContext('JSON.parse(JSON.stringify(_construirePoseTp_(2027)))', b.ctx);
  V('la clé de l\'écran porte SA semaine Réa 1 (lundi → vendredi), à lui seul',
    JSON.stringify(cle.parMar.POSEUR.rea1) === '["2027-03-08","2027-03-09","2027-03-10","2027-03-11","2027-03-12"]'
    && JSON.stringify(cle.parMar.ZORRO.rea1) === '[]', cle.parMar && cle.parMar.POSEUR && cle.parMar.POSEUR.rea1);
  const srcTp = fs.readFileSync('../gas/temps_partiel.gs', 'utf8'), srcAdm = fs.readFileSync('../admin.html', 'utf8'), srcInd = fs.readFileSync('../indispos.html', 'utf8');
  V('validation d\'une demande par le comité dans la semaine Réa 1 : signalée (alerteRea1) et transmise au lot',
    /out\.alerteRea1 = true/.test(srcTp) && /alerteRea1: !!\(rep && rep\.alerteRea1\)/.test(srcTp));
  V('…l\'écran du comité l\'affiche, et le récapitulatif de pose aussi',
    /x\.success && x\.alerteRea1/.test(srcAdm) && /Semaine Réa 1 : /.test(srcAdm) && /res\.alertesRea1/.test(srcInd) && /dans sa semaine Réa 1/.test(srcInd));
  V('l\'écran grise la semaine (badge RÉA 1) et demande confirmation avant de poser',
    /b-tpx-rea1">RÉA 1</.test(srcInd) && /function tpxConfirmerRea1\(ds\)/.test(srcInd) && /TPX\.rea1\.has\(ds\) && !TPX\.okRea1\.has\(ds\)/.test(srcInd));
}

/* (26/11/2026) LE TP PASSE AVANT LA RÉCUP DE SAMEDI — décision du responsable.
   Un jour non vert à cause de récups devient vert en les déplaçant, à la pose
   comme à la validation du comité ; jamais une récup à moins de 30 jours (7 depuis le 07/12/2026) ;
   tout ou rien ; le MAR dont la récup bouge est prévenu. Code RÉEL : les
   fonctions des récups sont extraites d'echanges.gs, rien n'est recopié. */
console.log('\n═══ PT40 · le TP passe avant la récup de samedi (sauf à moins de 14 jours) ═══');
{
  const SRC_ECH = fs.readFileSync('../gas/echanges.gs', 'utf8');
  const SRC_TP = fs.readFileSync('../gas/temps_partiel.gs', 'utf8');
  const constDe = (src, nom) => { const m = src.match(new RegExp('const\\s+' + nom + '[^;\\n]*;')); if (!m) throw new Error(nom); return m[0]; };
  const JOUR = '2027-03-15';   // lundi
  function mondeR(opts) {
    opts = opts || {};
    const b = monde({ gardes: opts.gardes || [], indispos: opts.indispos || [], liens2027: false, extras: opts.extras });
    b.cl.ajouter('LIENS_R_2027', [['SAMEDI', 'MED', 'DATE_R']].concat(opts.liens || []));
    ['RECUP_PLANCHER_REPLI', 'RECUP_MAX_PAR_JOUR', 'RECUP_ECART_JOURS', 'RECUP_ABSENTS', 'RECUP_CONGES'].forEach(n => vm.runInContext(constDe(SRC_ECH, n), b.ctx));
    vm.runInContext(constDe(SRC_TP, 'TP_RECUP_PREAVIS_JOURS'), b.ctx);
    ['_echangesTz_', '_echangesTexteDate_', '_echangesJoli_', '_rea1Jours_', '_recupsDecale_', '_recupsDow_', '_recupsAujourdhui_',
     '_recupsContexte_', '_recupsCase_', '_recupsEcrireCase_', '_recupsHorsService_', '_recupsPresents_', '_recupsNbR_',
     '_recupsEligible_', '_recupsUtile_', '_recupsChoisir_', '_recupsLier_'].forEach(n => vm.runInContext(extraireFonction('../gas/echanges.gs', n), b.ctx));
    vm.runInContext(extraireFonction('../gas/temps_partiel.gs', '_tpLibererRecups_'), b.ctx);
    if (opts.auj) b.ctx.Utilities = { formatDate: () => opts.auj };
    return b;
  }
  const lienDe = (b, med) => vm.runInContext(`_echangesTexteDate_((SpreadsheetApp.getActiveSpreadsheet().getSheetByName('LIENS_R_2027').getDataRange().getValues().find(l => l[1] === ${JSON.stringify(med)}) || [])[2])`, b.ctx);
  const presentsLe = (b, ds) => vm.runInContext(`_tpMondePresence_(2027).presents(${JSON.stringify(ds)})`, b.ctx);
  const deuxR = { gardes: [['PLEIN01', JOUR, 'R'], ['PLEIN02', JOUR, 'R'], ['PLEIN01', '2027-03-13', 'G']],
                  liens: [['2027-03-13', 'PLEIN01', JOUR]] };

  // 1. Pose par le MAR : 16 − 2 récups = 14 présents → il resterait 13 (orange). Les deux récups partent, le TP passe.
  let b = mondeR(deuxR);
  V('décor : 14 présents le jour voulu (deux récups), le jour n\'est pas vert', presentsLe(b, JOUR) === 14, presentsLe(b, JOUR));
  let rep = b.appel({ tp: true, indispos: { [JOUR]: 'TP' } }, MAR);
  const n1 = b.lireGarde('PLEIN01', JOUR), n2 = b.lireGarde('PLEIN02', JOUR);
  V('pose MAR : le TP est ACCORDÉ (plus en attente)', rep.resultat[JOUR] === 'TP' && b.lireGarde('POSEUR', JOUR) === 'TP', rep.resultat);
  V('…les deux récups ont quitté ce jour', n1 === '' && n2 === '', [n1, n2]);
  const d1 = vm.runInContext(`Object.keys(_tpGrilleLire_(2027,'PLEIN01')).filter(d => _tpGrilleLire_(2027,'PLEIN01')[d]==='R')`, b.ctx);
  const d2 = vm.runInContext(`Object.keys(_tpGrilleLire_(2027,'PLEIN02')).filter(d => _tpGrilleLire_(2027,'PLEIN02')[d]==='R')`, b.ctx);
  V('…chacune est reposée UNE fois, ailleurs', d1.length === 1 && d2.length === 1 && d1[0] !== JOUR && d2[0] !== JOUR, [d1, d2]);
  V('…sur un jour qui reste vert (≥ 15 postables avec le R)', presentsLe(b, d1[0]) >= 15 && presentsLe(b, d2[0]) >= 15, [presentsLe(b, d1[0]), presentsLe(b, d2[0])]);
  V('…le lien samedi → R suit la nouvelle date', lienDe(b, 'PLEIN01') === d1[0], lienDe(b, 'PLEIN01'));
  V('…le jour du TP reste vert (15 postables)', presentsLe(b, JOUR) === 15, presentsLe(b, JOUR));
  const notifR = b.envois.filter(e => e.titre === 'Récupération déplacée');
  V('…les deux MAR concernés sont prévenus, sans le nom du collègue',
    notifR.length === 2 && notifR.every(e => /15\/03\/2027/.test(e.corps) && !/POSEUR/.test(e.corps))
    && notifR.map(e => e.cible.id).sort().join() === 'PLEIN01,PLEIN02', notifR);
  V('…une seule republication armée (celle du TP)', b.declencheurs.length === 1 && b.republications.length === 0, [b.declencheurs, b.republications]);

  // 2. Tout ou rien : une récup + des vacances → il manque 2, une seule récup à bouger → rien ne bouge.
  b = mondeR({ gardes: [['PLEIN01', JOUR, 'R']], indispos: [['PLEIN03', JOUR, 'VAC']] });
  rep = b.appel({ tp: true, indispos: { [JOUR]: 'TP' } }, MAR);
  V('une récup ne suffit pas à rendre le jour vert : elle RESTE, le TP part en attente',
    rep.resultat[JOUR] === 'TPA' && b.lireGarde('PLEIN01', JOUR) === 'R' && !b.envois.some(e => e.titre === 'Récupération déplacée'), rep.resultat);

  // 3. À moins de 14 jours (30 jusqu'au 07/12/2026, 7 jusqu'au 14/12/2026) : la récup ne bouge pas.
  b = mondeR(Object.assign({ auj: '2027-03-02' }, deuxR));
  rep = b.appel({ tp: true, indispos: { [JOUR]: 'TP' } }, MAR);
  V('récups dans 13 jours : elles RESTENT, le TP part en attente',
    rep.resultat[JOUR] === 'TPA' && b.lireGarde('PLEIN01', JOUR) === 'R' && b.lireGarde('PLEIN02', JOUR) === 'R', rep.resultat);
  b = mondeR(Object.assign({ auj: '2027-03-01' }, deuxR));
  rep = b.appel({ tp: true, indispos: { [JOUR]: 'TP' } }, MAR);
  V('contre-épreuve — récups dans 14 jours pile : elles partent, le TP passe',
    rep.resultat[JOUR] === 'TP' && b.lireGarde('PLEIN01', JOUR) === '', rep.resultat);

  // 4. Validation par le comité d'une demande en attente.
  b = mondeR({ gardes: deuxR.gardes, liens: deuxR.liens, indispos: [['POSEUR', JOUR, 'TPA']] });
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  rep = vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify({ decision: 'valider', doctorId: 'POSEUR', date: JOUR, year: 2027 })}, ${JSON.stringify(ADMIN)})`, b.ctx);
  V('comité : la validation déplace les deux récups et le jour finit vert',
    rep.success && rep.recupsDeplacees === 2 && b.lireGarde('POSEUR', JOUR) === 'TP' && b.lireGarde('PLEIN01', JOUR) === '' && presentsLe(b, JOUR) === 15, rep);
  b = mondeR({ gardes: deuxR.gardes, indispos: [['POSEUR', JOUR, 'TPA'], ['PLEIN03', JOUR, 'VAC'], ['PLEIN04', JOUR, 'VAC']] });
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  rep = vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify({ decision: 'valider', doctorId: 'POSEUR', date: JOUR, year: 2027 })}, ${JSON.stringify(ADMIN)})`, b.ctx);
  V('comité : récups insuffisantes pour le vert → validé quand même, aucune récup ne bouge',
    rep.success && rep.recupsDeplacees === 0 && b.lireGarde('PLEIN01', JOUR) === 'R' && b.lireGarde('PLEIN02', JOUR) === 'R', rep);

  // 5. Le minimum : 17 MAR, deux récups → il manque UN postable, UNE seule récup part.
  b = mondeR({ extras: [ligneMed('PLEIN15', 100)], gardes: [['PLEIN01', JOUR, 'R'], ['PLEIN02', JOUR, 'R']] });
  rep = b.appel({ tp: true, indispos: { [JOUR]: 'TP' } }, MAR);
  const restees = ['PLEIN01', 'PLEIN02'].filter(m => b.lireGarde(m, JOUR) === 'R').length;
  V('il ne manque qu\'un postable : une seule récup part, l\'autre reste',
    rep.resultat[JOUR] === 'TP' && restees === 1 && presentsLe(b, JOUR) === 15, [rep.resultat, restees]);
}

console.log('\n═══ PT41 · décisions du comité SOUS VERROU d\'écriture (27/11/2026) ═══');
{
  /* DÉFAUT TROUVÉ AU DIAGNOSTIC DU 27/11 : deciderJourTp, deciderJourTpLot et
     solveurAppliquer écrivaient hors de la liste du verrou, sans verrou propre.
     Une décision prise au même instant qu'une pose se jugeait sur une lecture périmée. */
  const IND = fs.readFileSync('../gas/Indispos.gs', 'utf8');
  const liste = (IND.match(/WRITE_ACTIONS_LOCK = new Set\(\[([\s\S]*?)\]\);/) || [, ''])[1];
  ['deciderJourTp', 'deciderJourTpLot', 'solveurAppliquer'].forEach(function (a) {
    V(a + ' est dans la liste du verrou d\'écriture', new RegExp("'" + a + "'").test(liste));
  });
  /* Le VRAI lot, avec la vraie décision : deux jours validés d'un coup, un refusé. */
  const b = monde({ indispos: [['POSEUR', '2027-03-02', 'TPA'], ['POSEUR', '2027-03-05', 'TPA'], ['ZORRO', '2027-03-09', 'TPA']] });
  vm.runInContext(require('./stubs').blocAction('deciderJourTp'), b.ctx);
  vm.runInContext(require('./stubs').blocAction('deciderJourTpLot', 'handlerLot'), b.ctx);
  /* Si le lot repassait par le routeur, cet appel échouerait : le routeur n'existe pas ici. */
  V('le lot ne dépend plus du routeur', vm.runInContext("typeof _routeRequete_ === 'undefined'", b.ctx));
  const lire = function (r) { return (r && typeof r.getContent === 'function') ? JSON.parse(r.getContent()) : r; };
  const rep = lire(vm.runInContext("handlerLot('deciderJourTpLot', " + JSON.stringify({ code: 'X', year: 2027, decisions: [
    { decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' },
    { decision: 'valider', doctorId: 'POSEUR', date: '2027-03-05' },
    { decision: 'inconnue', doctorId: 'ZORRO', date: '2027-03-09' },
  ] }) + ", " + JSON.stringify(ADMIN) + ")", b.ctx));
  V('le lot répond, avec le détail de chaque ligne', rep && rep.success === true && Array.isArray(rep.detail) && rep.detail.length === 3, rep);
  V('les deux validations sont appliquées', rep && rep.faits === 2 && rep.detail[0].success === true && rep.detail[1].success === true, rep && rep.detail);
  V('la ligne invalide est comptée en échec, sans arrêter les autres', rep && rep.rates === 1 && rep.detail[2].success === false && /inconnue/.test(rep.detail[2].error || ''), rep && rep.detail);
  const refus = lire(vm.runInContext("handlerLot('deciderJourTpLot', " + JSON.stringify({ decisions: [{ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' }] }) + ", " + JSON.stringify({ role: 'mar', id: 'POSEUR' }) + ")", b.ctx));
  V('un MAR ne peut toujours pas décider par lot', refus && refus.success === false, refus);
}

console.log('\n═══ PT42 · une demande en attente dont le jour est pris est retirée toute seule (27/11/2026) ═══');
{
  /* DÉFAUT TROUVÉ AUX SCÉNARIOS DE VIE RÉELLE : un MAR a un jour « sous réserve », puis prend
     une garde ce jour-là. « Valider » répondait « la case n'est plus libre » ; « Refuser »
     fermait le jour pour toute l'équipe et rendait aussi la demande d'un collègue étranger
     à l'affaire. Décision du responsable : la demande disparaît toute seule. */
  const b = monde({ indispos: [['POSEUR', '2027-03-02', 'TPA'], ['ZORRO', '2027-03-02', 'TPA'], ['POSEUR', '2027-03-05', 'TPA'], ['ZORRO', '2027-03-10', 'TPA']] });
  vm.runInContext(require('./stubs').blocAction('deciderJourTp', 'handlerDecider'), b.ctx);
  vm.runInContext(require('./stubs').extraireFonction('../gas/temps_partiel.gs', 'tpDemandesCaduques_'), b.ctx);
  const dec = (p) => vm.runInContext(`handlerDecider('deciderJourTp', ${JSON.stringify(p)}, ${JSON.stringify(ADMIN)})`, b.ctx);
  const ecrire = (id, ds, code) => vm.runInContext(`(function(){ const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GARDES_2027'); const d = sh.getDataRange().getValues(); const c = buildDateToCol(d, 2027)[${JSON.stringify(ds)}]; let r = -1; for (var i = 3; i < d.length; i++) if (String(d[i][0]).trim() === ${JSON.stringify(id)}) r = i; sh.getRange(r + 1, c + 1).setValue(${JSON.stringify(code)}); })()`, b.ctx);
  const cles = () => b.demandes().map(x => x.mar + ' ' + x.date).sort().join(' | ');
  V('au départ : quatre demandes en attente', b.demandes().length === 4, cles());
  V('rien n\'est pris : rien n\'est retiré', vm.runInContext('tpDemandesCaduques_(2027).length', b.ctx) === 0 && b.demandes().length === 4);

  /* Le défaut, tel qu'il se présentait : la garde est écrite, le comité ne peut plus valider. */
  ecrire('POSEUR', '2027-03-02', 'G');
  const v = dec({ decision: 'valider', doctorId: 'POSEUR', date: '2027-03-02' });
  V('contre-épreuve : sans le nettoyage, « Valider » est refusé et la demande reste', v.success === false && /plus libre/.test(v.error || '') && /POSEUR 2027-03-02/.test(cles()), [v, cles()]);

  b.envois.length = 0;
  const out = JSON.parse(vm.runInContext('JSON.stringify(tpDemandesCaduques_(2027))', b.ctx));
  V('la demande du jour pris est retirée — elle seule', out.length === 1 && out[0].mar === 'POSEUR' && out[0].date === '2027-03-02' && out[0].code === 'G', out);
  V('…la demande du COLLÈGUE le même jour reste, et celle d\'un autre jour aussi', cles() === 'POSEUR 2027-03-05 | ZORRO 2027-03-02 | ZORRO 2027-03-10', cles());
  V('le MAR est prévenu, avec la date lisible et la raison', b.envois.length === 1 && b.envois[0].cible.id === 'POSEUR' && /retirée/.test(b.envois[0].titre) && /mardi 2 mars/.test(b.envois[0].corps) && /de garde/.test(b.envois[0].corps), b.envois);
  V('la garde n\'est pas touchée', b.lireGarde('POSEUR', '2027-03-02') === 'G');
  V('le jour n\'est pas fermé pour l\'équipe', !/2027-03-02/.test(vm.runInContext('JSON.stringify(_tpFermes_(2027))', b.ctx)));
  const vz = dec({ decision: 'valider', doctorId: 'ZORRO', date: '2027-03-02' });
  V('le comité peut toujours valider le collègue, ce même jour', vz.success === true && b.lireGarde('ZORRO', '2027-03-02') === 'TP', vz);

  /* Tout ce qui occupe la case retire la demande : repos de garde, 18 h, statut du comité. */
  ecrire('POSEUR', '2027-03-05', 'RG'); ecrire('ZORRO', '2027-03-10', '18');
  b.envois.length = 0;
  const out2 = JSON.parse(vm.runInContext('JSON.stringify(tpDemandesCaduques_(2027))', b.ctx));
  V('repos de garde et 18 h : les deux demandes partent', out2.length === 2 && b.demandes().length === 0, [out2, cles()]);
  V('…chacun avec sa raison', b.envois.some(e => e.cible.id === 'POSEUR' && /repos de garde/.test(e.corps)) && b.envois.some(e => e.cible.id === 'ZORRO' && /de 18 h/.test(e.corps)), b.envois);
  V('un second passage ne refait rien', vm.runInContext('tpDemandesCaduques_(2027).length', b.ctx) === 0 && b.envois.length === 2);
  V('une année sans demande : rien, sans erreur', vm.runInContext('tpDemandesCaduques_(2031).length', b.ctx) === 0);
  const E = fs.readFileSync('../gas/echanges.gs', 'utf8');
  V('branché après un don ou un échange accepté, et au passage horaire', (E.match(/tpDemandesCaduques_\(/g) || []).length >= 2 && /typeof tpDemandesCaduques_ === 'function'/.test(E));
}

console.log('\n═══ PT43 · copie rapide en retard : un TP inconnu de l\'écran n\'est jamais retiré (07/12/2026) ═══');
{
  /* DÉFAUT TROUVÉ AU DIAGNOSTIC DU 07/12/2026 — même mécanisme que les vacances (PV18) :
     photo complète envoyée par un écran ouvert sur une copie en retard. Pour un TP c'est
     pire : le jour retiré peut ne plus être vert, donc impossible à reposer. */
  // POSEUR est à 80 % : 3 jours de TP dans l'année.
  const decor = () => monde({ indispos: [['POSEUR', '2027-03-01', 'TP'], ['POSEUR', '2027-03-08', 'TP'], ['POSEUR', '2027-03-15', 'TPA']] });
  const b = decor();
  // L'écran en retard ne connaît que le 01/03 ; le MAR ajoute le 22/03.
  const r = b.appel({ tp: true, year: 2027, indispos: { '2027-03-01': 'TP', '2027-03-22': 'TP' }, connus: ['2027-03-01'] }, MAR);
  V('le TP inconnu de l\'écran (08/03) reste au planning', b.lireGarde('POSEUR', '2027-03-08') === 'TP' && r.resultat['2027-03-08'] === 'TP', r.resultat);
  V('la demande en attente inconnue (15/03) reste dans le registre', r.resultat['2027-03-15'] === 'TPA' && b.demandes().some(x => x.mar === 'POSEUR' && x.date === '2027-03-15'), [r.resultat, b.demandes()]);
  V('…les deux sont rendus dans `conserves`', r.conserves.slice().sort().join() === '2027-03-08,2027-03-15', r.conserves);
  V('…et comptent dans le quota : 2 accordés + 1 en attente = 3 sur 3, le jour de plus est refusé « quota atteint »',
    r.quota.valides === 2 && r.quota.attente === 1 && /quota atteint/.test(r.resultat['2027-03-22'] || '') && b.lireGarde('POSEUR', '2027-03-22') === '', [r.quota, r.resultat['2027-03-22']]);
  const bN = monde({ indispos: [['POSEUR', '2027-03-01', 'TP'], ['POSEUR', '2027-03-08', 'TP']] });
  const rN = bN.appel({ tp: true, year: 2027, indispos: { '2027-03-01': 'TP', '2027-03-22': 'TP' }, connus: ['2027-03-01'] }, MAR);
  V('avec de la place au quota : le nouveau jour est posé, le jour inconnu conservé (3 sur 3)',
    rN.resultat['2027-03-22'] === 'TP' && bN.lireGarde('POSEUR', '2027-03-22') === 'TP' && bN.lireGarde('POSEUR', '2027-03-08') === 'TP' && rN.quota.valides === 3, [rN.resultat, rN.quota]);
  const b2 = decor();
  const r2 = b2.appel({ tp: true, year: 2027, indispos: { '2027-03-01': 'TP' }, connus: ['2027-03-01', '2027-03-08', '2027-03-15'] }, MAR);
  V('un TP et une demande CONNUS de l\'écran, absents de l\'envoi : retraits voulus',
    r2.resultat['2027-03-08'] === 'retiré' && r2.resultat['2027-03-15'] === 'retiré' && b2.lireGarde('POSEUR', '2027-03-08') === '' && r2.conserves.length === 0, r2);
  const b3 = decor();
  const r3 = b3.appel({ tp: true, year: 2027, indispos: { '2027-03-01': 'TP', '2027-03-22': 'TP' } }, MAR);
  V('contre-épreuve — sans `connus` (page d\'avant) : le 08/03 et la demande du 15/03 sont retirés, comme avant',
    r3.resultat['2027-03-08'] === 'retiré' && r3.resultat['2027-03-15'] === 'retiré' && b3.lireGarde('POSEUR', '2027-03-08') === '', r3.resultat);
  const pg = fs.readFileSync('../indispos.html', 'utf8');
  V('l\'écran des TP envoie `connus` avec sa photo', /apiCall\('saveIndispos', \{ tp: true, year: TPX\.annee, indispos: map, connus: connus,\s+confirmesRea1: /.test(pg));
  V('…et le routeur le passe aux deux poses', /_poserTp_\(user, targetId, payload\.indispos, anneeTp, payload\.connus, payload\.confirmesRea1\)/.test(SRC_IND) && /_poserVac_\(user, targetId, payload\.vacances, anneeV, payload\.connus, payload\.confirmesRea1\)/.test(SRC_IND));
}

console.log('\n═══ PT44 · même préavis de 7 jours que les vacances, pour poser comme pour retirer (19/12/2026) ═══');
{
  /* Décision du responsable (19/12/2026) : le placement de la semaine publiée doit pouvoir suivre.
     Aujourd'hui : lundi 01/03/2027. Premier jour encore modifiable : lundi 08/03. POSEUR : 3 jours de TP. */
  const decor = (ind) => { const b = monde({ indispos: ind || [] }); b.ctx.Utilities = { formatDate: () => '2027-03-01' }; return b; };
  let b = decor();
  let r = b.appel({ tp: true, year: 2027, indispos: { '2027-03-05': 'TP', '2027-03-08': 'TP' }, connus: [] }, MAR);
  V('poser à 4 jours (vendredi 05/03) : refusé, « moins de 7 jours : demandez au comité », rien au planning',
    r.resultat['2027-03-05'] === 'moins de 7 jours : demandez au comité' && b.lireGarde('POSEUR', '2027-03-05') === '', r.resultat);
  V('poser à 7 jours tout juste (lundi 08/03) : accepté', r.resultat['2027-03-08'] === 'TP' && b.lireGarde('POSEUR', '2027-03-08') === 'TP', r.resultat);
  V('le jour refusé ne compte pas dans le quota (1 sur 3)', r.quota.valides === 1 && r.quota.total === 3, r.quota);
  b = decor([['POSEUR', '2027-03-04', 'TP'], ['POSEUR', '2027-03-10', 'TP']]);
  r = b.appel({ tp: true, year: 2027, indispos: {}, connus: ['2027-03-04', '2027-03-10'] }, MAR);
  V('retirer un TP à 3 jours (jeudi 04/03) : refusé, le jour reste au planning', b.lireGarde('POSEUR', '2027-03-04') === 'TP' && r.resultat['2027-03-04'] === 'TP', r.resultat);
  V('…il est rendu dans `figes`, avec le délai, pour que l\'écran le dise', JSON.stringify(r.figes) === '["2027-03-04"]' && r.preavis === 7, [r.figes, r.preavis]);
  V('…et il reste compté dans le quota', r.quota.valides === 1, r.quota);
  V('retirer un TP à 9 jours (mercredi 10/03) : accepté', r.resultat['2027-03-10'] === 'retiré' && b.lireGarde('POSEUR', '2027-03-10') === '', r.resultat);
  b = decor([['POSEUR', '2027-03-04', 'TPA']]);
  r = b.appel({ tp: true, year: 2027, indispos: {}, connus: ['2027-03-04'] }, MAR);
  V('une demande encore en attente (rien au planning) se retire toujours, même à 3 jours', r.resultat['2027-03-04'] === 'retiré' && !b.demandes().some(x => x.date === '2027-03-04'), [r.resultat, b.demandes()]);
  const bA = decor([['ZORRO', '2027-03-04', 'TP']]);
  const rA = bA.appel({ tp: true, doctorId: 'ZORRO', year: 2027, indispos: { '2027-03-05': 'TP' }, connus: ['2027-03-04'] }, ADMIN);
  V('le comité n\'a pas ce délai : il pose à 4 jours et retire à 3 jours', bA.lireGarde('ZORRO', '2027-03-05') === 'TP' && bA.lireGarde('ZORRO', '2027-03-04') === '' && !(rA.figes || []).length, rA);
  b = decor([['POSEUR', '2027-02-22', 'TP']]);
  r = b.appel({ tp: true, year: 2027, indispos: {}, connus: ['2027-02-22'] }, MAR);
  V('un TP passé reste figé comme avant, sans être rangé dans `figes`', r.resultat['2027-02-22'] === 'TP' && !(r.figes || []).length, r);
  V('contre-preuve : la version d\'avant n\'avait aucun délai pour le temps partiel', (() => { let av = null;
    try { av = require('child_process').execSync('git show c82de9c:gas/temps_partiel.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
    return !!av && !/tropProche/.test(av) && /tropProche/.test(fs.readFileSync('../gas/temps_partiel.gs', 'utf8')); })());

  /* L'écran : les vraies fonctions de la page, avec une date du jour réglée. */
  const cx = vm.createContext({ console });
  vm.runInContext("var dits = [], rendus = 0; function tpxAujourdhui(){ return '2027-03-01'; } function showToast(t){ dits.push(t); } function tpxRefus(t){} function tpxRendre(){ rendus++; }"
    + " function tpxCompte(){ return { poses: 1, reserves: 0 }; } function tpxConfirmerRea1(){}"
    + " var MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];"
    + " var TPX = { annee: 2027, presents: { '2027-03-03': 17, '2027-03-05': 17, '2027-03-08': 17 }, seuils: { alerte: 13, confort: 15 }, feries: new Set(), fermes: new Set(),"
    + " jours: { '2027-03-04': 'TP', '2027-03-10': 'TP' }, quota: 3, pend: {}, rea1: new Set(), okRea1: new Set(), retire: new Set(), outil: 'TP', preavis: 7, limite: '2027-03-08' };", cx);
  ['tpxBadge', 'tpxEtat', 'tpxFige', 'tpxClic'].forEach(n => vm.runInContext(extraireFonction('../indispos.html', n), cx));
  const fige = ds => vm.runInContext('tpxFige(' + JSON.stringify(ds) + ', tpxEtat(' + JSON.stringify(ds) + '))', cx);
  V('écran : un jour libre à 4 jours et un TP posé à 3 jours sont pâlis ; à 7 jours et plus, non', fige('2027-03-05') && fige('2027-03-04') && !fige('2027-03-08') && !fige('2027-03-10'));
  vm.runInContext("tpxClic('2027-03-05')", cx);
  V('écran : toucher un jour à 4 jours dit « demandez au comité » et ne pose rien',
    /Le vendredi 5 mars est à moins de 7 jours : il ne se modifie plus ici\. Demandez au comité\./.test(vm.runInContext('dits[dits.length - 1]', cx)) && vm.runInContext('Object.keys(TPX.pend).length', cx) === 0, vm.runInContext('dits', cx));
  vm.runInContext("TPX.outil = 'ERASE'; tpxClic('2027-03-04')", cx);
  V('écran : retirer un TP à 3 jours dit « demandez au comité » et ne retire rien',
    /Le jeudi 4 mars est à moins de 7 jours/.test(vm.runInContext('dits[dits.length - 1]', cx)) && vm.runInContext('TPX.retire.size', cx) === 0);
  vm.runInContext("tpxClic('2027-03-10')", cx);
  V('écran : retirer un TP à 9 jours marche comme avant', vm.runInContext("TPX.retire.has('2027-03-10')", cx) === true);
  vm.runInContext("TPX.outil = 'TP'; tpxClic('2027-03-08')", cx);
  V('écran : poser à 7 jours tout juste marche comme avant', vm.runInContext("TPX.pend['2027-03-08']", cx) === 'TP');
  const pg = fs.readFileSync('../indispos.html', 'utf8');
  V('écran : la légende et la consigne annoncent le délai et le renvoi au comité', /Moins de <span class="tpx-preavis">7<\/span> jours : demandez au comité/.test(pg) && /Pour un jour plus proche : demandez au comité\./.test(pg));
  V('écran : un retrait refusé par le serveur est dit dans le récapitulatif', /\(res\.figes \|\| \[\]\)\.forEach\(function \(ds\) \{ refus\.push/.test(pg));
}

console.log('\n═══ (31/12/2026) quotité qui change en cours d\'année ═══');
{
  /* ZORRO : 100 % puis 90 % au 01/07/2027. Droit d'une année pleine à 90 % : 26 (monté pour ce test). */
  const daté = (avant, depuis, opts) => {
    const b = monde(opts);
    const m = b.cl.getSheetByName('MEDECINS');
    m.lignes[0].push('QUOTITE_AVANT', 'QUOTITE_DEPUIS');
    m.lignes.slice(1).forEach(l => { while (l.length < m.lignes[0].length) l.push(''); });
    const z = m.lignes.find(l => l[0] === 'ZORRO'); z[z.length - 2] = avant; z[z.length - 1] = depuis;
    b.cl.getSheetByName('CONFIG_CONGES').lignes.find(l => l[0] === 90)[3] = 26;
    vm.runInContext('_medecinsInvalider_(); _quotasCache = null;', b.ctx);
    b.droit = (id, y) => vm.runInContext(`_quotaTpDe_('${id}', ${y})`, b.ctx);
    return b;
  };
  let b = daté(100, '2027-07-01');
  V('année du changement : prorata (26 × 184/365 → 13)', b.droit('ZORRO', 2027) === 13, b.droit('ZORRO', 2027));
  V('année d\'après : droit plein (26) ; année d\'avant : aucun', b.droit('ZORRO', 2028) === 26 && b.droit('ZORRO', 2026) === 0);
  V('les autres MAR ne bougent pas', b.droit('POSEUR', 2027) === 3 && b.droit('PLEIN01', 2027) === 0);
  b = daté(100, '01/03/2027'); V('date écrite en jj/mm/aaaa, au 1er mars : 22', b.droit('ZORRO', 2027) === 22, b.droit('ZORRO', 2027));
  b = daté(100, new Date(2027, 2, 1)); V('vraie date du classeur : 22', b.droit('ZORRO', 2027) === 22, b.droit('ZORRO', 2027));
  b = daté(80, '2027-07-01'); V('80 % puis 90 % : les deux droits se partagent l\'année (3 et 26 → 15)', b.droit('ZORRO', 2027) === 15, b.droit('ZORRO', 2027));
  b = daté('', ''); V('colonnes vides : rien ne change (26)', b.droit('ZORRO', 2027) === 26);
  b = daté(100, 'mars'); V('date illisible : rien ne change (26)', b.droit('ZORRO', 2027) === 26);
  b = monde(); V('colonnes absentes : rien ne change', vm.runInContext("_quotaTpDe_('ZORRO', 2027)", b.ctx) === 2 && vm.runInContext("_quotiteDatee_('ZORRO')", b.ctx) === null);

  const Z = { role: 'mar', id: 'ZORRO' };
  b = daté(100, '2027-07-01');
  const jours = {}; let d = new Date(Date.UTC(2027, 6, 6)), n = 0;
  while (n < 14) { const w = d.getUTCDay(), ds = d.toISOString().slice(0, 10); if (w === 2 || w === 3) { jours[ds] = 'TP'; n++; } d.setUTCDate(d.getUTCDate() + 1); }
  let r = b.appel({ tp: true, year: 2027, indispos: Object.assign({ '2027-06-30': 'TP' }, jours), connus: [] }, Z);
  V('pose : le jour d\'avant le changement est refusé, avec sa raison', /encore à temps plein avant le 01\/07/.test(r.resultat['2027-06-30']) && b.lireGarde('ZORRO', '2027-06-30') === '', r.resultat['2027-06-30']);
  V('pose : 13 jours accordés, le 14e refusé pour quota', Object.keys(jours).filter(x => r.resultat[x] === 'TP').length === 13 && /quota atteint \(13/.test(r.resultat[Object.keys(jours)[13]]), r);
  r = b.appel({ tp: true, doctorId: 'ZORRO', year: 2027, indispos: { '2027-06-29': 'TP' }, connus: [] }, ADMIN);
  V('le comité ne pose pas non plus de TP à un temps plein', /encore à temps plein/.test(r.resultat['2027-06-29']), r.resultat);
  b = daté(100, '2027-07-01', { campagne: true });
  b.appel({ indispos: { '2027-06-29': 'TP', '2027-07-06': 'TP' }, connus: [] }, Z);
  V('campagne : même règle (juin refusé, juillet pris)', !b.lireInd('ZORRO', 2027)['2027-06-29'] && b.lireInd('ZORRO', 2027)['2027-07-06'] === 'TP', b.lireInd('ZORRO', 2027));

  /* L'écran du MAR */
  const cx = vm.createContext({ console });
  vm.runInContext("function tpxAujourdhui(){ return '2027-01-04'; } var dits=[]; function showToast(t){dits.push(t);} function tpxRefus(t){dits.push(t);} function tpxRendre(){} function tpxCompte(){return{poses:0,reserves:0};} function tpxConfirmerRea1(){}"
    + " var MONTHS_FR=[]; var TPX={annee:2027,depuis:'2027-07-01',presents:{'2027-06-30':18,'2027-07-01':18},seuils:{alerte:13,confort:15},feries:new Set(),fermes:new Set(),jours:{},quota:13,pend:{},rea1:new Set(),okRea1:new Set(),retire:new Set(),outil:'TP',preavis:7,limite:'2027-01-11'};", cx);
  ['tpxBadge', 'tpxEtat', 'tpxFige', 'tpxClic'].forEach(f => vm.runInContext(extraireFonction('../indispos.html', f), cx));
  vm.runInContext("tpxClic('2027-06-30'); tpxClic('2027-07-01')", cx);
  V('écran : le jour d\'avant est marqué « 100 % », ne se pose pas et dit pourquoi', vm.runInContext("tpxEtat('2027-06-30').badge.b", cx) === '100 %' && !vm.runInContext("TPX.pend['2027-06-30']", cx) && /temps partiels commencent le 01\/07/.test(vm.runInContext('dits[0]', cx)), vm.runInContext('dits', cx));
  V('écran : le jour du changement se pose', vm.runInContext("TPX.pend['2027-07-01']", cx) === 'TP');

  /* L'admin */
  const ca = vm.createContext({});
  vm.runInContext(extraireFonction('../admin.html', 'quotiteTxt'), ca);
  const q = (m, j) => vm.runInContext(`quotiteTxt(${JSON.stringify(m)}, '${j}')`, ca).replace(/<[^>]+>/g, '');
  const mz = { quotite: 90, quotiteDatee: { avant: 100, depuis: '2027-07-01' } };
  V('admin : « 100% puis 90% le 01/07/2027 » jusqu\'à la veille, « 90% » le jour même', q(mz, '2027-06-30') === '100% puis 90% le 01/07/2027' && q(mz, '2027-07-01') === '90%', [q(mz, '2027-06-30'), q(mz, '2027-07-01')]);
  V('admin : un MAR sans changement garde sa quotité', q({ quotite: 80, quotiteDatee: null }, '2027-02-01') === '80%' && q({}, '2027-02-01') === '100%');
}

Promise.all(__attentes).then(() => {
  console.log(`\n${ko === 0 ? '✅' : '❌'} banc_pose_tp : ${ok} vérifications, ${ko} échec(s)`);
  if (ko > 0) process.exit(1);
});
