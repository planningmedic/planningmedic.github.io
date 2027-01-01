/* ═══════════════════════════════════════════════════════════════════════
   GARDES — Gardes : statut du planning, placements manuels (overrides), affectations, panneau du jour, reliquats, Noël, publication
   (15/09/2026, chantier 9 — étape 1) Fonctions sorties d'Indispos.gs telles
   quelles : aucune ligne de logique modifiée, seulement déplacée. Le routeur et
   ses aides (checkCode, _deny, _error, doGet/doPost) restent dans Indispos.gs.
   Un seul espace global dans Apps Script : rien à importer. */
const GAS_VERSION_GARDES = '2027-01-01.1';   // (01/01/2027) .1 : les ouvertures du comité, qui portent désormais des initiales, restent hors des actifs de la semaine · (31/12/2026) .1 : « Ce qu'il reste à poser » — droit à TP au prorata si la quotité change dans l'année · (30/12/2026) .2 : le volet du comité porte les patients lib signalés ; trace de libHorsSecteur · (29/12/2026) .1 : consultations fermées ou rouvertes partagées par le comité (note CSE) ; semaine type des vacances scolaires (onglet CS_VACANCES, lu seulement) · (25/12/2026) .2 : à partir de 2028, l'ancien assistant ne génère plus (un seul chemin : le calcul exact) · (25/12/2026) .1 : TRACES dit quel membre du comité a agi ; l'envoi des récapitulatifs depuis Maintenance y est noté · (19/12/2026) .1 : contrôle « présent sans poste » — la pose de DVI du mardi matin, attribuée par le planning sans placement, compte comme un poste · (18/12/2026) .1 : onglet Contrôles — famille « Placements à revoir » (placé mais absent, consultation tenue par un absent, volant oublié), tout placement enregistré, sans point bloquant · (14/12/2026) .1 : action echangeSecteur supprimée (aucune page ne l'appelait ; elle intervertissait deux cases d'INDISPOS) · (13/12/2026) .2 : traces « demande d'arbitrage d'un secteur » (demanderArbitrage) et « arbitrage de consultation réglé » (fermerArbitrage) · (13/12/2026) .1 : trace « date opératoire corrigée (export CPA) » (corrigerCpa) · (12/12/2026) .1 : formation la journée avec 18 h ou garde gardés — onglet FORMATIONS_GARDE, action setFormationGarde (comité), getGardes sert `formations` · (09/12/2026) .2 : trace centrale — staffTermine · (09/12/2026) .1 : trace centrale — salles de CPA choisies par l'onglet Consultations du comité (poserSallesCpa) · (08/12/2026) .1 : le retrait de placements ne rend plus le verrou d'écriture en cours d'action (_rendreVerrou_) · (07/12/2026) .1 : trace centrale — notification libre de la page Maintenance (envoyerNotif : destinataires et titre, jamais le message) · (03/12/2026) .1 : traçabilité — trace centrale (TRACE_CENTRALE, _tracerCentral_, aucun secret recopié) ; statut du jour tracé avec l'état d'avant · (01/12/2026) .2 : getPlanningPaie note l'ouverture de la page par les secrétaires (statistiques d'usage) · .1 : « Ce qu'il reste à poser » — les vacances posées sur un jour fixe de temps partiel ne comptent plus, le 24/12 et le 31/12 valent ½ (même décompte que le contrôle « congés ») · (29/11/2026) .4 : jonction de deux années — la veille du premier lundi et le lendemain du dernier dimanche se lisent dans l'onglet voisin (deux gardes de suite refusées : don, échange, garde exceptionnelle, bourse, comité) ; la garde du dernier dimanche refusée avec un motif lisible · (29/11/2026) .3 : un échange du comité entre deux années passe par les deux dons croisés d'echanges.gs · (29/11/2026) .2 : vocabulaire — « garde Mater/Bloc » · (29/11/2026) .1 : contrôles — « De garde un jour posé en indispo » retiré, l'onglet des indisponibilités n'est plus lu par les contrôles · (28/11/2026) .1 : contrôles — « Indispos et planning concordent » retiré (faux par construction : les indisponibilités sont figées après la génération, le planning vit toute l'année) · (27/11/2026) .1 : janvier N+1 en attente compté sur N (compteur du comité, contrôle congés) · (26/11/2026) .3 : heatmap de présence — un MAR hors contrat (avant son arrivée, après son départ) n'est plus listé parmi les absents (il n'était déjà pas compté) · (26/11/2026) .2 : exception « toute l'année » du reliquat dans le compteur du comité et le contrôle « congés » · (26/11/2026) .1 : reliquat de vacances — le compteur du comité et le contrôle « congés » retirent du quota de l'année les vacances de janvier prises sur le reliquat de l'année précédente · (25/11/2026) .2 : Contrôles — les V de week-end et de férié retirés du planning (décision du responsable : « ils ne servent à rien ») : plus d'écart indispos ↔ planning ces jours-là, et le 18 h la veille de vacances regarde le prochain jour ouvré · (25/11/2026) .1 : SALLES / MAR — notes SALLES (nombre de salles corrigé un jour donné, partagé par le comité) et semaine type lue dans l'onglet SALLES_TYPE (getSallesType) · (20/11/2026) .4 : Contrôles — une récupération sur un jour qui n'est pas vert (moins que le seuil de confort) est signalée, comme la règle de pose · (20/11/2026) .3 : notes AIDE — case de bloc aidée par un autre secteur, sans nom · (20/11/2026) .2 : notes CSS — consultation tenue par le secteur, sans nom · (20/11/2026) .1 : generateGardes réservé au responsable · (19/11/2026) .5 : NOTES DU PLANNING (onglet PLANNING_NOTES) — interne en réa (INT, matin / après-midi) et infos du jour (texte libre) : loadPlanningNotes, savePlanningNotesBatch, action savePlanningNotes · (19/11/2026) .4 : le rappel « demande de TP en attente » renvoie à la tuile Temps partiel (bouton Valider) · (19/11/2026) .3 : texte du rappel « demande de TP en attente » : la validation se fait en haut de l'onglet Contrôles (plus l'onglet Équipe) · (19/11/2026) .2 : échange de gardes — un R sur la garde reçue ne bloque plus, il est reposé ailleurs (comme pour un don) · (19/11/2026) .1 : échange de gardes — un 18 h sur la garde reçue ne bloque plus : l'autre MAR, libéré ce jour-là, le reprend (comme pour un don) · (18/11/2026) .1 : PRÉSENCE JOUR PAR JOUR envoyée avec les contrôles (presence : postables, repos de garde et absents par motif, chaque jour ouvré) pour la heatmap de l'onglet Contrôles — même compte que la pose des TP · (17/11/2026) .2 : ONGLET CONTRÔLES — six familles (Réa 1, temps partiel, congés, 18 h, récupérations, gardes), points rouge / orange / info et liste de ce qui est en ordre ; jour tendu = sous le seuil d'alerte de l'onglet SEUILS ; une récup en vacances scolaires n'est plus un point · (17/11/2026) POINTS À VÉRIFIER (onglet Statuts du comité) : semaine Réa 1 occupée, vacances au-delà du droit, temps partiel un jour tendu — recalculés à chaque lecture (getPointsVerif) ; case « Prévenu » gardée dans l'onglet VERIF_PREVENUS (marquerPrevenu) · (12/11/2026) statistiques : V (vendredis), WE = samedis + dimanches et sa part transmis à l'écran d'équité (champsWeStats_) · (12/11/2026) plus aucun nom de personne dans le code : l'exclusion d'une ligne MEDECINS par son nom (rotation des fêtes) est retirée, aucune ligne ne le portait · (12/11/2026) don d'un 18 h (don18Jour) : le receveur doit être libre ce jour-là, rien n'est écrasé · (11/11/2026) échange de gardes refusé : le motif nomme le MAR, le jour et la raison (garde, repos de garde, 18 h, récupération) au lieu de « un des médecins a déjà une garde » · (11/11/2026) don et échange : une absence (V, VM, VA, F, TP, CL, CTP, CP, A) confirmée par le MAR est écrasée par la garde et son repos (mod.ecraserAbsences), tracée dans l'historique · (11/11/2026) applyModification du comité : don et échange passent par appliquerGesteComite_ · (11/11/2026) échange de gardes : le repos d'arrivée n'écrase plus une absence, pas de garde la veille ni le lendemain · (11/11/2026) échange de deux 18 h (echange18Jours) · (11/11/2026) le comité pose un R (statut « R ») et le lien samedi → R se recolle · (10/11/2026) lotRolesVerifier / lotRolesAppliquer (inversion réa / mater par lot, depuis l'éditeur) · (10/11/2026) un échange, un don ou une modification republie et prévient (MAR et paie) pour l'année DE LA GARDE, plus l'année active · (10/11/2026) le suivi des gestes écrit dans son propre onglet TRACES, plus jamais dans HISTORIQUE (archive des gardes par année) · (10/11/2026) onglet de suivi (TP, modifications, échanges, lot de 18 h), jamais effacé · (10/11/2026) lot18hVerifier / lot18hAppliquer (réattribution de 18 h par lot, depuis l'éditeur) · (27/10/2026) VM/VA : bloquent un don/échange, comptent 0,5 jour au reliquat · (18/10/2026) action getPlanningPaie (vue des secrétaires de paie)

// ── Sonde : les positions de STATS que code.gs lit à l'aveugle ──
function _sondeStatsEntetes_(check, R, annee) {
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('STATS_GARDES_' + annee);
    if (!sh) return;
    /* (05/09/2026) La colonne 23 (CIBLE JF) est désormais lue elle aussi — récit : docs/JOURNAL-Planning-Med.md §91 */
    const nCol = Math.min(23, sh.getLastColumn());
    const h = sh.getRange(1, 1, 1, nCol).getValues()[0].map(v => String(v).trim());
    const attendu = { 0:'MEDECIN', 1:'CIBLE', 17:'CIBLE SAM', 18:'CIBLE JEU', 19:'CIBLE VD', 21:'CIBLE VJF' };
    if (nCol >= 23) attendu[22] = 'CIBLE JF';
    const faux = Object.keys(attendu).filter(i => h[i] !== attendu[i]).map(i => `col ${Number(i)+1} : « ${h[i]} » au lieu de « ${attendu[i]} »`);
    if (faux.length) {
      check(`STATS_GARDES_${annee} : en-tête déplacé — ${faux.join(' · ')} — code.gs lit ces colonnes PAR POSITION, l'équité se casserait en silence`, R.ERR);
      check('   → LE GESTE : remettre les colonnes à leur place (ne jamais insérer/supprimer de colonne dans STATS), ou régénérer les cibles.', R.OK);
    } else check(`STATS_GARDES_${annee} : les ${nCol >= 23 ? 7 : 6} colonnes lues par position sont où le code les attend`, R.OK);
  } catch (e) { check('STATS en-têtes : sonde en échec (' + e.message + ')', R.WARN); }
}

/* Date -> 'AAAA-MM-JJ' du LUNDI de sa semaine. Pas de Utilities ici : la
   fonction doit tourner à l'identique dans le banc, hors environnement Google. */
function _statsLundi_(d) {
  const j = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dec = (j.getDay() + 6) % 7;          // lundi = 0
  j.setDate(j.getDate() - dec);
  return _statsJour_(j);
}

function _statsJour_(d) {
  return d.getFullYear() + '-' +
         String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
}

/* Feuille de compteurs : créée à la demande, jamais dans setup_annee (elle ne
   dépend pas de l'année de planning et ne doit surtout pas être ré-initialisée
   au changement d'année — elle porte l'historique). */
function _statsFeuille_(ss, nom, entete) {
  let f = ss.getSheetByName(nom);
  if (!f) {
    f = ss.insertSheet(nom);
    f.getRange(1, 1, 1, entete.length).setValues([entete]);
    f.getRange(1, 1, 1, entete.length).setFontWeight('bold');
  }
  return f;
}

/* Grille 7 jours × 24 heures, cumulée depuis l'origine. Une case = un compteur.
   Incrémentée à la connexion : aucune dépendance aux lignes brutes. */
function _statsHeureIncr_(ss, d) {
  if (_statsJour_(d) < STATS_ORIGINE) return;
  const JOURS = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
  const entete = ['JOUR'];
  for (let h = 0; h < 24; h++) entete.push('H' + String(h).padStart(2, '0'));
  const f = _statsFeuille_(ss, 'STATS_HEURES', entete);
  if (f.getLastRow() < 8) {
    for (let i = 0; i < 7; i++) {
      if (f.getLastRow() < i + 2) {
        const ligne = [JOURS[i]];
        for (let h = 0; h < 24; h++) ligne.push(0);
        f.appendRow(ligne);
      }
    }
  }
  const ligne = ((d.getDay() + 6) % 7) + 2;   // lundi -> ligne 2
  const col   = d.getHours() + 2;             // H00 -> colonne 2
  const cell  = f.getRange(ligne, col, 1, 1);
  cell.setValue(Number(cell.getValue() || 0) + 1);
}

/* Dernière connexion, par médecin. Colonne ajoutée EN FIN d'onglet MEDECINS et
   repérée par son EN-TÊTE : toutes les autres lectures de MEDECINS utilisent des
   index FIGÉS, une insertion au milieu rendrait les codes d'accès inopérants
   (constaté en réel le 21/07/2026). */
function _statsDerniereConnexion_(ss, user, d) {
  if (!user || !user.id || user.id === 'SECRETARIAT') return;
  const f = ss.getSheetByName('MEDECINS');
  if (!f) return;
  const data = f.getDataRange().getValues();
  if (!data.length) return;
  let col = -1;
  for (let c = 0; c < data[0].length; c++) {
    if (String(data[0][c]).trim().toUpperCase() === 'DERNIERE_CONNEXION') { col = c; break; }
  }
  if (col < 0) {
    col = data[0].length;                       // toujours EN FIN
    f.getRange(1, col + 1, 1, 1).setValue('DERNIERE_CONNEXION');  _medecinsInvalider_();   // (14/09/2026) MEDECINS a changé : le memo de la requête est périmé
    f.getRange(1, col + 1, 1, 1).setFontWeight('bold');
  }
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === String(user.id).trim()) {
      f.getRange(r + 1, col + 1, 1, 1).setValue(_statsJour_(d));  _medecinsInvalider_();   // (14/09/2026) MEDECINS a changé : le memo de la requête est périmé
      return;
    }
  }
}

/* ═══ COMPTEUR D'USAGE PAR RÔLE (31/08/2026) ═══════════════════════════
   Répond à une question que les connexions seules ne tranchent pas : le comité
   OUVRE-t-il la page d'administration, ou s'en SERT-il ?

   Même principe que STATS_HEURES : on incrémente AU MOMENT du geste, on ne
   reconstruit jamais après coup. LOGS ne pouvait pas servir de source — il ne
   garde que 500 lignes et son message est du texte libre, pas une donnée
   rangée.

   Une ligne par couple (rôle, action). '(ouverture)' est l'action des
   connexions. Aucune donnée nominative : le rôle, jamais la personne — le code
   d'administration est de toute façon partagé et ne porte aucun nom.

   PROTÉGÉ PAR UN FILET : tout appelant enveloppe l'appel dans un try/catch.
   Un compteur n'a jamais le droit de faire échouer une publication de planning. */
function _statsActionIncr_(ss, role, action, d) {
  d = d || new Date();
  if (_statsJour_(d) < STATS_ORIGINE) return;
  const r = String(role || '').trim().toLowerCase();
  const a = String(action || '').trim();
  if (!r || !a) return;
  const f = _statsFeuille_(ss, 'STATS_ACTIONS', ['ROLE','ACTION','NOMBRE','DERNIERE']);
  const data = f.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toLowerCase() === r &&
        String(data[i][1]).trim() === a) {
      f.getRange(i + 1, 3, 1, 2).setValues([[Number(data[i][2] || 0) + 1, _statsJour_(d)]]);
      return;
    }
  }
  f.appendRow([r, a, 1, _statsJour_(d)]);
}

/* Recalcule les semaines ENCORE OUVERTES depuis les lignes brutes, et les fige
   dès qu'elles sont terminées. Une semaine figée n'est plus jamais retouchée :
   c'est ce qui rend la fonction sûre à rejouer, et ce qui protège la courbe
   quand les lignes brutes commencent à disparaître.
   Posée sur un déclencheur hebdomadaire ET appelée avant toute purge. */
function statsRecalculer() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const brut = ss.getSheetByName('CONNEXIONS');
  if (!brut) return 'Aucune connexion enregistrée.';
  const f = _statsFeuille_(ss, 'STATS_SEMAINE',
                           ['SEMAINE','CONNEXIONS','ACTIFS','FIGEE']);

  /* Google Sheets CONVERTIT « 2026-09-07 » en objet Date à l'écriture, et le
     format texte ne suffit pas toujours à l'en empêcher. Une clé relue serait
     donc un Date et ne correspondrait plus à la clé calculée : la semaine
     paraîtrait inconnue, serait recomptée à chaque passage, et RÉTRÉCIRAIT à
     mesure que ses lignes brutes disparaissent. Défaut trouvé au banc le
     29/08/2026. On normalise donc TOUTE clé relue. */
  const _cleSem_ = function (v) {
    /* Volontairement PAS `instanceof Date` : dès qu'il existe deux contextes
       d'exécution (le banc en a un), un Date venu de l'autre contexte échoue au
       test et la normalisation est silencieusement sautée. On reconnaît la date
       à ce qu'elle sait faire, pas à sa filiation. */
    if (v && typeof v.getFullYear === 'function') return _statsJour_(v);
    return String(v).trim();
  };
  const dejaFigees = {};
  const lignesStats = f.getDataRange().getValues();
  const posLigne = {};
  for (let r = 1; r < lignesStats.length; r++) {
    const s = _cleSem_(lignesStats[r][0]);
    if (!s) continue;
    posLigne[s] = r + 1;
    if (String(lignesStats[r][3]).trim().toUpperCase() === 'O') dejaFigees[s] = true;
  }

  const total = {}, gens = {};
  const data = brut.getDataRange().getValues();
  for (let r = 1; r < data.length; r++) {
    const h = data[r][0];
    if (!h) continue;
    const d = (h instanceof Date) ? h : new Date(h);
    if (isNaN(d.getTime())) continue;
    if (_statsJour_(d) < STATS_ORIGINE) continue;      // avant l'ouverture au service
    const sem = _statsLundi_(d);
    if (dejaFigees[sem]) continue;                     // jamais recompter une semaine close
    if (String(data[r][3] || '').trim().toLowerCase() === 'admin') continue;   // (01/01/2027) porte désormais des initiales : toujours hors des actifs
    const qui = String(data[r][2] || data[r][1] || '').trim();
    if (!qui) continue;
    total[sem] = (total[sem] || 0) + 1;
    if (!gens[sem]) gens[sem] = {};
    gens[sem][qui] = true;
  }

  /* Une semaine est FIGÉE dès que son lundi + 7 jours est passé. */
  const lundiCourant = _statsLundi_(new Date());
  let ecrites = 0;
  Object.keys(total).sort().forEach(function (sem) {
    const actifs = Object.keys(gens[sem]).length;
    const close  = (sem < lundiCourant) ? 'O' : 'N';
    if (posLigne[sem]) {
      f.getRange(posLigne[sem], 2, 1, 3).setValues([[total[sem], actifs, close]]);
    } else {
      f.appendRow([sem, total[sem], actifs, close]);
    }
    ecrites++;
  });
  return ecrites + ' semaine(s) mise(s) à jour.';
}

/* À lancer UNE fois depuis l'éditeur Apps Script. Idempotent. */
function installStatsTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'statsRecalculer'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('statsRecalculer').timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).nearMinute(0).create();
  return 'Declencheur statsRecalculer installe : tous les lundis vers 3 h.';
}

// ── DIAG : localiser les gardes de GARDES_{Y} exclues du planning publié ──
// Rejoue EXACTEMENT les règles du constructeur JSON (generatePlanningFromGardes) :
//  - MAR absent de l'effectif MEDECINS (ACTIF=O) → ligne jamais lue ;
//  - garde hors période d'activité (< date_debut ou ≥ date_fin) → remise à vide ;
//  - colonne dont la date dépasse la borne de l'année → jamais construite ;
//  - ligne en double pour un même id (le JSON ne lit que la dernière).
// Renvoie [{id, date, cell, code, reason}] = les cases comptées « dans l'onglet »
// mais absentes du JSON (donc de l'écart X vs Y du diagnostic).
function _findPhantomGardes_(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`GARDES_${year}`);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (!data.length || !data[0]) return [];

  const DOCTORS = getDoctorsFromMedecins();
  const effectif = {}; DOCTORS.forEach(d => { effectif[d.id] = true; });
  const FLAGS = getMedecinFlags();

  const dateToCol = buildDateToCol(data, year);
  const colToDate = {}; Object.keys(dateToCol).forEach(ds => { colToDate[dateToCol[ds]] = ds; });

  const start = getPremierJourPlanning(year);
  const nextStart = getPremierJourPlanning(year + 1);
  const endD = new Date(nextStart); endD.setDate(nextStart.getDate() - 1);
  const fmt = dt => `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
  const startStr = fmt(start), endStr = fmt(endD);

  // Ligne retenue par id (la DERNIÈRE gagne, comme le JSON)
  const doctorRow = {};
  for (let r = 3; r < data.length; r++) { const id = String(data[r][0]).trim(); if (id) doctorRow[id] = r; }

  // Cases G/G2 réellement INCLUSES dans le JSON : clé `${id}|${date}`
  const included = {};
  DOCTORS.forEach(doc => {
    const rr = doctorRow[doc.id]; if (rr == null) return;
    const dd0 = FLAGS.dateDebut[doc.id], df0 = FLAGS.dateFin[doc.id];
    for (let c = 1; c < data[0].length; c++) {
      const ds = colToDate[c];
      if (!ds || ds < startStr || ds > endStr) continue;
      if ((dd0 && ds < dd0) || (df0 && ds >= df0)) continue;
      const v = String(data[rr][c] || '').trim().toUpperCase();
      if (v === 'G' || v === 'G2') included[`${doc.id}|${ds}`] = true;
    }
  });

  // Toutes les cases G/G2 de l'onglet ; phantom = non incluse dans le JSON
  const phantoms = [];
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    for (let c = 1; c < data[0].length; c++) {
      const v = String(data[r][c] || '').trim().toUpperCase();
      if (v !== 'G' && v !== 'G2') continue;
      const ds = colToDate[c];
      if (id && ds && included[`${id}|${ds}`]) continue;   // bien publiée
      const dateLabel = ds || `colonne ${c + 1}`;
      let reason;
      if (!id) reason = 'ligne sans identifiant MAR';
      else if (!effectif[id]) reason = `MAR « ${id} » absent de l'effectif MEDECINS (inactif ou id modifié)`;
      else if (!ds || ds < startStr || ds > endStr) reason = 'colonne hors année (date au-delà de la borne du planning)';
      else {
        const dd0 = FLAGS.dateDebut[id], df0 = FLAGS.dateFin[id];
        if (dd0 && ds < dd0) reason = `avant l'arrivée de ${id} (date_debut ${dd0})`;
        else if (df0 && ds >= df0) reason = `après le départ de ${id} (date_fin ${df0})`;
        else reason = `ligne en double pour ${id} dans GARDES_${year}`;
      }
      phantoms.push({ id: id || '—', date: dateLabel, cell: `L${r + 1}C${c + 1}`, code: v, reason });
    }
  }
  return phantoms;
}

// ── APPLY MODIFICATION (Comité) ───────────────────────────────────────
function applyModification(mod) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const year = Number(mod.year) || TEST_YEAR;

  /* (03/08/2026) Verrou explicite sur les annees cloturees. La protection existait
     deja, mais par accident : getSheet() ne cherchant que dans le maitre, une annee
     archivee produisait « Onglet GARDES_YYYY introuvable ». Le jour ou cette fonction
     lira les archives pour une bonne raison, la protection disparaitrait sans que
     personne ne s'en apercoive. La regle est donc ecrite, et le message est lisible. */
  if (!ss.getSheetByName(`GARDES_${year}`)) {
    throw new Error(`Année ${year} archivée — consultation seule, aucune modification possible`);
  }

  function getSheet(name) {
    const s = ss.getSheetByName(name);
    if (!s) throw new Error(`Onglet ${name} introuvable`);
    return s;
  }

  function buildDateIndex(sheet, an) {
    const jan1 = new Date(an || year, 0, 1);
    const dow1 = jan1.getDay();
    const off1 = dow1 === 1 ? 7 : dow1 === 0 ? 1 : 8 - dow1;
    const startDate = new Date(an || year, 0, 1 + off1, 12, 0, 0);
    const nCols = sheet.getLastColumn() - 1;
    const index = {};
    for (let i = 0; i < nCols; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'00')}-${String(d.getDate()).padStart(2,'00')}`;
      index[key] = i + 2;
    }
    return index;
  }

  function getDateIndex(sheet, date) { return buildDateIndex(sheet)[date] || -1; }

  function getDoctorRow(sheet, doctorId) {
    const col = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues();
    for (let i = 3; i < col.length; i++) {
      if (String(col[i][0]).trim() === doctorId) return i + 1;
    }
    return -1;
  }

  function writeCell(sheetName, doctorId, date, value) {
    const sheet = getSheet(sheetName);
    const col = getDateIndex(sheet, date);
    const row = getDoctorRow(sheet, doctorId);
    if (col < 0) throw new Error(`Date ${date} introuvable dans ${sheetName}`);
    if (row < 0) throw new Error(`Médecin ${doctorId} introuvable dans ${sheetName}`);
    /* (13/08/2026 — échanges, phase 3) Mode dryRun : TOUS les contrôles sont
       joués (la doctrine 2026-08-05.12 garantit qu'ils précèdent la première
       écriture), l'existence des cellules visées comprise — seule l'écriture
       elle-même est neutralisée. C'est ce qui permet de juger une demande
       d'échange DÈS SA CRÉATION sans dupliquer un seul contrôle. */
    if (mod.dryRun) return;
    sheet.getRange(row, col).setValue(value);
  }

  function readCell(sheetName, doctorId, date) {
    const sheet = getSheet(sheetName);
    const col = getDateIndex(sheet, date);
    const row = getDoctorRow(sheet, doctorId);
    if (col < 0 || row < 0) return '';
    return String(sheet.getRange(row, col).getValue()).trim();
  }

  function nextDay(date) {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'00')}-${String(d.getDate()).padStart(2,'00')}`;
  }

  function prevDay(date) {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'00')}-${String(d.getDate()).padStart(2,'00')}`;
  }

  /* ── GARDE-FOUS (02/08/2026) ──────────────────────────────────────────────
     Un don / une garde exceptionnelle ecrivait le RG du lendemain SANS regarder
     la case d'arrivee. Constate sur 2027 : la garde du jeudi 25/03 donnee a
     DURAND a fait ecrire 'RG' le vendredi 26/03, ecrasant SA PROPRE garde de
     ce jour-la. Resultat : 26/03/2027 sans G, un RG orphelin le 27, aucun signal.
     Trois regles desormais :
       1. aucune ecriture ne detruit un G/G2 existant ;
       2. personne ne recoit une garde adjacente a une garde qu'il tient deja ;
       3. toutes les cases visees sont verifiees AVANT la premiere ecriture
          (writeCell leve une erreur si le MAR est absent de la grille — ex. un
          MAR actif mais sorti de GARDES_{annee} — et laissait la modification
          a moitie appliquee, donc une garde perdue). */
  const estGarde = v => /^G2?$/i.test(String(v == null ? '' : v).trim());

  function refuseSiGarde(who, jour, motif) {
    const v = readCell(`GARDES_${year}`, who, jour);
    if (estGarde(v)) throw new Error(`${who} est deja de garde (${v}) le ${jour} — ${motif}`);
  }

  /* (29/11/2026) LA JONCTION DE DEUX ANNÉES. Chaque onglet GARDES commence un lundi et
     finit un dimanche : la veille du premier lundi est dans l'onglet d'avant, le lendemain
     du dernier dimanche dans celui d'après. Lue dans le seul onglet de l'année, cette case
     paraissait vide : un MAR de garde le dimanche recevait la garde du lundi (et son repos
     du lundi était écrasé). Pour les contrôles de veille et de lendemain, la case hors de
     l'onglet se lit dans l'onglet voisin s'il existe — lecture seule, jamais d'écriture.
     Onglet voisin absent (année archivée ou pas encore générée) : case vide, comme avant. */
  function lireGardeAutour(who, jour) {
    const sheet = getSheet(`GARDES_${year}`);
    if (getDateIndex(sheet, jour) > 0) return readCell(`GARDES_${year}`, who, jour);
    for (const an of [year - 1, year + 1]) {
      const voisin = ss.getSheetByName(`GARDES_${an}`);
      if (!voisin) continue;
      const col = buildDateIndex(voisin, an)[jour] || -1;
      if (col < 0) continue;
      const row = getDoctorRow(voisin, who);
      return row < 0 ? '' : String(voisin.getRange(row, col).getValue()).trim();
    }
    return '';
  }

  /* (29/11/2026 — décision du responsable) La garde du dernier dimanche de l'onglet a son
     repos dans l'onglet suivant : un geste ne s'écrit que dans une année, il est refusé —
     avec un motif lisible, au lieu de « Date … introuvable dans GARDES_… ». */
  function refuseSiReposHorsAnnee(jourGarde, jourRepos, geste) {
    const sheet = getSheet(`GARDES_${year}`);
    if (getDateIndex(sheet, jourGarde) < 0 || getDateIndex(sheet, jourRepos) > 0) return;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jourGarde);
    const joli = m ? m[3] + '/' + m[2] + '/' + m[1] : jourGarde;
    throw new Error(`La garde du ${joli} est le dernier jour du planning ${year} : son repos tombe dans le planning suivant — ${geste} impossible dans l'application, à faire à la main par le comité`);
  }

  function refuseSiAdjacente(who, jour) {
    [prevDay(jour), nextDay(jour)].forEach(d => {
      const v = lireGardeAutour(who, d);
      if (estGarde(v)) throw new Error(`${who} est de garde (${v}) le ${d} — deux gardes consecutives sont impossibles`);
    });
  }

  /* (12/08/2026 — phase 2 échanges) Un don ne regardait que la grille des — récit : docs/JOURNAL-Planning-Med.md §92 */
  /* (05/10/2026 — demande du responsable) L'ABSENCE SE LIT DANS GARDES, plus dans
     INDISPOS. Une fois les gardes générées, c'est GARDES qui fait foi : une
     absence ajoutée à la main dans GARDES doit bloquer, et une indisponibilité de
     campagne ne bloque plus un échange que le receveur accepte (son accord vaut
     levée). Codes de GARDES uniquement ; « 18 » (poste 18h) n'est pas une absence. */
  const ABSENCES = ['V', 'VM', 'VA', 'F', 'TP', 'CL', 'CTP', 'CP', 'A'];   // (27/10/2026) VM/VA : demi-journée de vacances
  /* (11/11/2026 — décision du responsable) UNE ABSENCE PEUT ÊTRE ÉCRASÉE PAR UN
     MAR QUI L'A CONFIRMÉE. Un MAR noté absent (vacances, formation, TP, congé…)
     qui veut quand même prendre une garde en est responsable : l'écran l'avertit,
     il confirme, et la garde et son repos s'écrivent par-dessus. Seuls les MAR
     listés dans mod.ecraserAbsences (ceux qui ont confirmé) en bénéficient ; le
     comité et tous les autres chemins restent bloqués comme avant. Les absences
     effacées sont rendues dans mod._absencesEcrasees (dryRun compris) : c'est ce
     qui permet à l'écran de dire, avant toute écriture, quels jours seront effacés. */
  const ecraseurs = (mod.ecraserAbsences || []).map(String);
  mod._absencesEcrasees = [];
  function absenceDe(who, jour) {
    const v = String(readCell(`GARDES_${year}`, who, jour) || '').trim().toUpperCase();
    return ABSENCES.indexOf(v) > -1 ? v : '';
  }
  function ecraseAbsence(who, jour) {   // vrai si l'absence de ce jour peut être écrasée (et la note)
    const v = absenceDe(who, jour);
    if (!v || ecraseurs.indexOf(String(who)) < 0) return false;
    if (!mod._absencesEcrasees.some(a => a.who === who && a.jour === jour))
      mod._absencesEcrasees.push({ who: who, jour: jour, code: v });
    return true;
  }
  function refuseSiIndisponible(who, jour, motif) {
    const v = absenceDe(who, jour);
    if (v && !ecraseAbsence(who, jour)) {
      throw new Error(`${who} est indisponible (${v}) le ${jour} — ${motif}`);
    }
  }

  // Pre-vol : la case existe-t-elle ? Meme controle que writeCell, mais AVANT
  // d'ecrire quoi que ce soit, pour ne jamais laisser une modification a moitie faite.
  function verifieCellules(paires) {
    const sheetName = `GARDES_${year}`;
    const sheet = getSheet(sheetName);
    paires.forEach(([who, jour]) => {
      if (!who || !jour) return;
      if (getDateIndex(sheet, jour) < 0) throw new Error(`Date ${jour} introuvable dans ${sheetName}`);
      if (getDoctorRow(sheet, who)  < 0) throw new Error(`${who} est absent de ${sheetName} — modification impossible`);
    });
  }

  const { type, date, doctorId, doctorId2, value, date2 } = mod;

  // (02/08/2026 - correctif) Le journal etait ecrit APRES le switch : un geste refuse
  // levait une exception et ne laissait donc aucune trace — exactement le cas qu'on
  // veut tracer. On capture, on journalise succes ET refus, puis on relance l'erreur.
  let _echec = null;
  try {

  switch (type) {
    /* (14/12/2026) 'echangeSecteur' supprimé : aucune page ne l'appelait, et il
       intervertissait deux cases d'INDISPOS, figé après la génération. */
    case 'transfertR': {
      /* (13/08/2026 — échanges, phase 3) La récupération d'un samedi transféré
         suit son samedi : le R du donneur (doctorId@date) passe au receveur
         (doctorId2@date), MÊME date — neutre pour l'effectif présent ce
         jour-là, donc aucun critère de pose à rejouer. Jamais de création
         d'un R neuf : les contraintes de pose vivent dans le générateur. */
      verifieCellules([[doctorId, date], [doctorId2, date]]);
      const valR = readCell(`GARDES_${year}`, doctorId, date);
      if (String(valR).toUpperCase() !== 'R') throw new Error(`${doctorId} n'a pas de R le ${date} — rien à transférer`);
      if (readCell(`GARDES_${year}`, doctorId2, date) !== '') throw new Error(`${doctorId2} n'est pas libre le ${date} — R à replacer manuellement`);
      refuseSiIndisponible(doctorId2, date, 'R à replacer manuellement');
      writeCell(`GARDES_${year}`, doctorId, date, '');
      writeCell(`GARDES_${year}`, doctorId2, date, 'R');
      break;
    }
    case 'gardeExceptionnelle': {
      const lendemain = nextDay(date);
      refuseSiReposHorsAnnee(date, lendemain, 'garde exceptionnelle');
      verifieCellules([[doctorId, date], [doctorId, lendemain]]);
      refuseSiGarde(doctorId, date, 'garde exceptionnelle impossible');
      refuseSiAdjacente(doctorId, date);
      writeCell(`GARDES_${year}`, doctorId, date, value || 'G');
      writeCell(`GARDES_${year}`, doctorId, lendemain, 'RG');
      break;
    }
    case 'echangeGarde': {
      /* (2026-08-05.12, CORRECTIF) TOUT VÉRIFIER AVANT D'ÉCRIRE — récit : docs/JOURNAL-Planning-Med.md §93 */
      const jourRG = date2 || nextDay(date);
      verifieCellules([[doctorId, date], [doctorId2, date], [doctorId, jourRG], [doctorId2, jourRG]]);
      refuseSiGarde(doctorId,  jourRG, 'l\'echange deplacerait cette garde — a traiter manuellement');
      refuseSiGarde(doctorId2, jourRG, 'l\'echange deplacerait cette garde — a traiter manuellement');
      // Toutes les lectures AVANT la première écriture : aucune ne peut plus échouer ensuite.
      const valGardeA = readCell(`GARDES_${year}`, doctorId,  date);
      const valGardeB = readCell(`GARDES_${year}`, doctorId2, date);
      const valRGA    = readCell(`GARDES_${year}`, doctorId,  jourRG);
      const valRGB    = readCell(`GARDES_${year}`, doctorId2, jourRG);
      writeCell(`GARDES_${year}`, doctorId,  date,   valGardeB);
      writeCell(`GARDES_${year}`, doctorId2, date,   valGardeA);
      writeCell(`GARDES_${year}`, doctorId,  jourRG, valRGB);
      writeCell(`GARDES_${year}`, doctorId2, jourRG, valRGA);
      break;
    }
    case 'donGarde': {
      const valGarde = readCell(`GARDES_${year}`, doctorId, date);
      const jourRG = date2 || nextDay(date);
      refuseSiReposHorsAnnee(date, jourRG, 'don');
      verifieCellules([[doctorId, date], [doctorId2, date], [doctorId, jourRG], [doctorId2, jourRG]]);
      if (!estGarde(valGarde)) throw new Error(`${doctorId} n'a pas de garde le ${date} — rien a donner`);
      refuseSiGarde(doctorId2, date,   'don impossible');
      refuseSiGarde(doctorId2, jourRG, 'le repos de garde ecraserait cette garde — don impossible');
      refuseSiAdjacente(doctorId2, date);
      // (12/08/2026 — phase 2) Le receveur doit être disponible le jour de la
      // garde ET le lendemain (son repos de garde) : tout vérifié avant d'écrire.
      refuseSiIndisponible(doctorId2, date,   'don impossible');
      refuseSiIndisponible(doctorId2, jourRG, 'son repos de garde tomberait sur cette absence — don impossible');
      writeCell(`GARDES_${year}`, doctorId,  date,   '');
      writeCell(`GARDES_${year}`, doctorId2, date,   valGarde);
      writeCell(`GARDES_${year}`, doctorId,  jourRG, '');
      writeCell(`GARDES_${year}`, doctorId2, jourRG, 'RG');
      break;
    }
    case 'echange18Jours': {
      /* (11/11/2026 — demande de l'équipe) Échange de DEUX 18 h à deux dates :
         doctorId@date (18) <-> doctorId2@date2 (18). Chacun doit être libre à la
         date qu'il reçoit (case vide) : rien n'est jamais écrasé. */
      if (date === date2) throw new Error('Les deux dates doivent être différentes');
      verifieCellules([[doctorId, date], [doctorId, date2], [doctorId2, date], [doctorId2, date2]]);
      const _c = v => String(v == null ? '' : v).trim().replace(/\.0$/, '');
      if (_c(readCell(`GARDES_${year}`, doctorId,  date))  !== '18') throw new Error(`${doctorId} n'est pas de 18 h le ${date}`);
      if (_c(readCell(`GARDES_${year}`, doctorId2, date2)) !== '18') throw new Error(`${doctorId2} n'est pas de 18 h le ${date2}`);
      const surA = _c(readCell(`GARDES_${year}`, doctorId,  date2));
      const surB = _c(readCell(`GARDES_${year}`, doctorId2, date));
      if (surA) throw new Error(`${doctorId} n'est pas libre le ${date2} (${surA}) — échange de 18 h impossible`);
      if (surB) throw new Error(`${doctorId2} n'est pas libre le ${date} (${surB}) — échange de 18 h impossible`);
      writeCell(`GARDES_${year}`, doctorId,  date,  '');
      writeCell(`GARDES_${year}`, doctorId2, date,  '18');
      writeCell(`GARDES_${year}`, doctorId2, date2, '');
      writeCell(`GARDES_${year}`, doctorId,  date2, '18');
      break;
    }
    case 'don18Jour': {
      /* (12/11/2026 — demande de l'équipe) DON d'un 18 h : doctorId@date (18)
         passe à doctorId2, qui doit être libre ce jour-là (case vide) : rien
         n'est jamais écrasé, comme pour l'échange de 18 h. */
      verifieCellules([[doctorId, date], [doctorId2, date]]);
      const _c18 = v => String(v == null ? '' : v).trim().replace(/\.0$/, '');
      if (_c18(readCell(`GARDES_${year}`, doctorId, date)) !== '18') throw new Error(`${doctorId} n'est pas de 18 h le ${date}`);
      const sur = _c18(readCell(`GARDES_${year}`, doctorId2, date));
      if (sur) throw new Error(`${doctorId2} n'est pas libre le ${date} (${sur}) — don de 18 h impossible`);
      writeCell(`GARDES_${year}`, doctorId,  date, '');
      writeCell(`GARDES_${year}`, doctorId2, date, '18');
      break;
    }
    case 'echangeGardeJours': {
      // Échange de DEUX gardes sur deux dates : doctorId@date <-> doctorId2@date2 (le rôle reste attaché à sa date).
      if (date === date2) throw new Error('Les deux dates doivent être différentes');
      const codeA = readCell(`GARDES_${year}`, doctorId,  date);
      const codeB = readCell(`GARDES_${year}`, doctorId2, date2);
      if (!/^G2?$/.test(String(codeA).toUpperCase())) throw new Error(`Pas de garde G/G2 pour ${doctorId} le ${date}`);
      if (!/^G2?$/.test(String(codeB).toUpperCase())) throw new Error(`Pas de garde G/G2 pour ${doctorId2} le ${date2}`);
      /* (12/08/2026 — demande le responsable) L'échange de deux gardes ADJACENTES
         (lundi/mardi) était refusé « à échanger manuellement ». La raison
         historique : les contrôles regardaient l'état de DÉPART, où le repos
         de l'un tombe sur la garde de l'autre — alors que l'état d'ARRIVÉE
         est parfaitement sain. On traite donc ce cas à part : préconditions
         strictes sur l'état de départ (celui que pose le générateur), puis
         écriture de l'état final calculé, cellule par cellule.
         A garde J, B garde J+1. Après échange : B garde J (repos J+1),
         A garde J+1 (repos J+2). Chaque date conserve son rôle G/G2. */
      const adjacent = (date2 === nextDay(date)) || (date === nextDay(date2));
      if (adjacent) {
        // Normalisation : dA = le premier jour, son titulaire tA ; dB = le lendemain, titulaire tB.
        const ordreDirect = (date2 === nextDay(date));
        const dA = ordreDirect ? date : date2;
        const dB = ordreDirect ? date2 : date;
        const tA = ordreDirect ? doctorId : doctorId2;
        const tB = ordreDirect ? doctorId2 : doctorId;
        const dC = nextDay(dB); // le surlendemain : repos final de tA
        refuseSiReposHorsAnnee(dB, dC, 'échange');
        const codeJ1 = readCell(`GARDES_${year}`, tA, dA); // rôle du 1er jour
        const codeJ2 = readCell(`GARDES_${year}`, tB, dB); // rôle du 2e jour
        verifieCellules([[tA, dA], [tB, dA], [tA, dB], [tB, dB], [tA, dC], [tB, dC]]);
        // Préconditions : l'état exact que pose le générateur, sinon on ne devine pas.
        if (String(readCell(`GARDES_${year}`, tA, dB)).toUpperCase() !== 'RG')
          throw new Error(`${tA} n'a pas son repos de garde le ${dB} — échange à traiter manuellement`);
        if (String(readCell(`GARDES_${year}`, tB, dC)).toUpperCase() !== 'RG')
          throw new Error(`${tB} n'a pas son repos de garde le ${dC} — échange à traiter manuellement`);
        // (11/11/2026) Une absence confirmée n'empêche plus d'être « libre » : elle sera écrasée.
        if (readCell(`GARDES_${year}`, tB, dA) !== '' && !ecraseAbsence(tB, dA))
          throw new Error(`${tB} n'est pas libre le ${dA} — échange à traiter manuellement`);
        if (readCell(`GARDES_${year}`, tA, dC) !== '' && !ecraseAbsence(tA, dC))
          throw new Error(`${tA} n'est pas libre le ${dC} — échange à traiter manuellement`);
        // Vraies adjacences à l'ARRIVÉE : tB garderait dA avec une garde la veille,
        // tA garderait dB avec une garde le surlendemain.
        const veille = prevDay(dA);
        if (estGarde(lireGardeAutour(tB, veille)))
          throw new Error(`${tB} est de garde le ${veille} — deux gardes consecutives sont impossibles`);
        if (estGarde(lireGardeAutour(tA, nextDay(dC))))
          throw new Error(`${tA} est de garde le ${nextDay(dC)} — deux gardes consecutives sont impossibles`);
        // Disponibilité des jours nouvellement reçus (même règle que le don) :
        // tB reçoit la garde du ${dA}, tA reçoit celle du ${dB} et son repos glisse au ${dC}.
        refuseSiIndisponible(tB, dA, 'echange impossible');
        refuseSiIndisponible(tA, dC, 'son repos de garde tomberait sur cette absence — echange impossible');
        // Écriture de l'état final. Tout est vérifié : plus rien ne peut échouer.
        writeCell(`GARDES_${year}`, tA, dA, '');       // tA quitte le 1er jour
        writeCell(`GARDES_${year}`, tB, dA, codeJ1);   // tB le prend (rôle conservé)
        writeCell(`GARDES_${year}`, tA, dB, codeJ2);   // tA prend le 2e jour (écrase son propre RG)
        writeCell(`GARDES_${year}`, tB, dB, 'RG');     // repos de tB après sa nouvelle garde
        writeCell(`GARDES_${year}`, tA, dC, 'RG');     // repos de tA après la sienne
        writeCell(`GARDES_${year}`, tB, dC, '');       // l'ancien repos de tB s'efface
        break;
      }
      const rg1 = nextDay(date), rg2 = nextDay(date2);
      refuseSiReposHorsAnnee(date, rg1, 'échange');
      refuseSiReposHorsAnnee(date2, rg2, 'échange');
      verifieCellules([[doctorId, date], [doctorId2, date], [doctorId, date2], [doctorId2, date2], [doctorId2, rg1], [doctorId, rg2]]);
      // refus si un MAR a déjà quelque chose à la date d'arrivée (évite d'écraser une garde existante)
      // (11/11/2026) Une absence confirmée à la date d'arrivée n'est pas « quelque chose » : elle sera écrasée.
      /* (11/11/2026 — vu en réel) Le motif disait « un des médecins a déjà une garde
         à l'autre date » même quand la case portait un repos de garde : on ne savait
         ni qui, ni quel jour, ni pourquoi. Le message nomme désormais les trois. */
      [[doctorId, date2], [doctorId2, date]].forEach(([qui, jour]) => {
        const v = String(readCell(`GARDES_${year}`, qui, jour) || '').trim().toUpperCase().replace(/\.0$/, '');
        /* (19/11/2026 — vu en réel, décision du responsable) Un 18 h sur la garde
           reçue ne bloque plus, comme pour un don : l'autre MAR, qui vient de
           lâcher cette garde, est libre ce jour-là et reprend le 18 h (echanges.gs,
           _echanges18Reporter_). Celui qui propose l'a confirmé avant d'envoyer. */
        // (19/11/2026 — décision du responsable) Un R non plus, comme pour un don : il est reposé ailleurs (_recupsReposerPerdus_).
        if (!v || v === '18' || v === 'R' || ecraseAbsence(qui, jour)) return;
        const nom = (typeof _echangesDr_ === 'function') ? _echangesDr_(qui) : qui;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour);
        const joli = m ? m[3] + '/' + m[2] + '/' + m[1] : jour;
        const pourquoi = estGarde(v) ? 'est déjà de garde le ' + joli
          : v === 'RG' ? 'est en repos de garde le ' + joli + ' (de garde la veille) : deux gardes de suite sont impossibles'
          : 'n\'est pas libre le ' + joli + ' (' + v + ')';
        throw new Error(nom + ' ' + pourquoi + ' — échange impossible');
      });
      /* (11/11/2026) LE REPOS DE GARDE D'ARRIVÉE ÉTAIT ÉCRIT SANS REGARDER LA CASE :
         un jour de vacances ou de formation, une garde le lendemain, étaient écrasés.
         Même règle que le don : pas de garde la veille ni le lendemain de la garde
         reçue, pas d'absence le jour du repos. Un R ou un 18 h sur ce jour reste
         permis : ils sont rattrapés après coup (R reposé, 18 h repris par l'autre
         MAR, libéré ce jour-là — echanges.gs). */
      refuseSiAdjacente(doctorId2, date);
      refuseSiAdjacente(doctorId,  date2);
      refuseSiIndisponible(doctorId2, rg1, 'son repos de garde tomberait sur cette absence — echange impossible');
      refuseSiIndisponible(doctorId,  rg2, 'son repos de garde tomberait sur cette absence — echange impossible');
      // échange des gardes (chaque date conserve son rôle G/G2)
      writeCell(`GARDES_${year}`, doctorId,  date,  '');
      writeCell(`GARDES_${year}`, doctorId2, date,  codeA);
      writeCell(`GARDES_${year}`, doctorId2, date2, '');
      writeCell(`GARDES_${year}`, doctorId,  date2, codeB);
      // les repos de garde (RG) du lendemain suivent la personne
      writeCell(`GARDES_${year}`, doctorId,  rg1, '');
      writeCell(`GARDES_${year}`, doctorId2, rg1, 'RG');
      writeCell(`GARDES_${year}`, doctorId2, rg2, '');
      writeCell(`GARDES_${year}`, doctorId,  rg2, 'RG');
      break;
    }
    // (C3b) 'indispo'/'secteur'/'libre' retirés — écrivaient dans OVERRIDES (jamais lu).
    // Le placement secteur réel passe par savePlanningOverride → PLANNING_OVERRIDES.
    default:
      throw new Error(`Type de modification inconnu : ${type}`);
  }

  } catch (e) { _echec = e; }

  // (02/08/2026) Ces gestes ne laissaient aucune trace : LOGS ne disait rien d'un
  // don, d'un echange ou d'une garde exceptionnelle. Diagnostic aveugle garanti.
  logAction(`applyModification ${type} — ${date || ''}${date2 ? ' / ' + date2 : ''}`
    + `${doctorId ? ' | ' + doctorId : ''}${doctorId2 ? ' -> ' + doctorId2 : ''}`
    + `${mod.dryRun ? ' [contrôle seul]' : ''}`
    + `${_echec ? ' — REFUSE : ' + _echec.message : ' — OK'}`);
  if (_echec) throw _echec;

  // (13/08/2026) dryRun : rien n'a été écrit — pas de republication, pas de notifieur.
  if (mod.dryRun) return true;

  /* (10/11/2026) HISTORIQUE : le geste réussi y laisse une ligne horodatée. */
  (typeof historiser_ === 'function') && historiser_([{ annee: year, quoi: 'modification : ' + type, mar: doctorId, jour: date, jour2: date2 || '',
                 autre: doctorId2 || '', par: mod.par || '', detail: value ? 'code ' + value : '' }]
    // (11/11/2026) Chaque absence effacée par un MAR qui l'a confirmée laisse sa ligne.
    .concat(mod._absencesEcrasees.map(a => ({ annee: year, quoi: 'absence effacée (confirmée par le MAR)', mar: a.who, jour: a.jour, jour2: '',
                 autre: '', par: mod.par || '', detail: 'code ' + a.code + ' remplacé par la garde ou son repos' }))));
  /* (10/11/2026) L'ANNÉE DE LA GARDE, jamais l'année active par défaut : un don de
     2027 accepté pendant que 2026 est l'année active republiait 2026 et armait les
     mails (MAR et secrétaires de paie) pour 2026 — rien ne partait pour 2027. */
  generatePlanning(year);
  // (01/08/2026) Un don, un echange de gardes ou de secteurs modifie le statut ou le
  // secteur des MAR concernes. On arme le notifieur comme le fait publishPlanning :
  // le filtre existant fait le tri (un statut part toujours, un secteur seulement
  // dans la fenetre de l'Excel). Isole : un echec du notifieur ne doit jamais faire
  // echouer la modification, qui est deja ecrite dans le classeur a ce stade.
  try { notifPlanifier(year); }
  catch (e) { logAction('notifPlanifier apres modification : ' + e.message); }
  return true;
}

// ── STATUT CYCLE PLANNING ────────────────────────────────────────────
function getPlanningStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const year = TEST_YEAR;
  const nextYear = year + 1;
  const indNextSheet = ss.getSheetByName('INDISPOS_' + nextYear);
  const indisposN1Exists = !!indNextSheet;
  let indisposN1Complete = false, marsManquants = 0;
  if (indNextSheet) {
    const medSheet = ss.getSheetByName('MEDECINS');
    const medData = medSheet ? _medecinsRows_() : [];
    const actifs = [];
    for (let r = 1; r < medData.length; r++) {
      if (String(medData[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O') actifs.push(String(medData[r][COL_MED.ID]).trim());
    }
    const indData = indNextSheet.getDataRange().getValues();
    const indById = {};
    for (let r = 3; r < indData.length; r++) {
      const id = String(indData[r][0]).trim();
      if (!id) continue;
      indById[id] = indData[r].slice(1).some(v => String(v).trim() !== '');
    }
    marsManquants = actifs.filter(id => !indById[id]).length;
    indisposN1Complete = marsManquants === 0;
  }
  const gardesNextSheet = ss.getSheetByName('GARDES_' + nextYear);
  const gardesN1Generated = !!(gardesNextSheet && gardesNextSheet.getLastRow() > 3);
  // Vérifier la présence de stats_N.json sur GitHub Pages
let gardesNClosed = false;
try {
  const checkUrl = 'https://planningmedic.github.io/stats_' + year + '.json';
  const resp = UrlFetchApp.fetch(checkUrl, {muteHttpExceptions: true});
  gardesNClosed = resp.getResponseCode() === 200;
} catch(e) {
  gardesNClosed = false;
}
  /* (25/12/2026) staff de l'année suivante déclaré terminé ? L'assistant de démarrage y revient sinon. */
  const staffN1Fait = _staffVacancesFait_(nextYear);
  return { staffN1Fait, indisposN1Exists, indisposN1Complete, marsManquants, gardesN1Generated, gardesNClosed, year, nextYear };
}

function _buildOverrides_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('OVERRIDES');
  if (!sheet) return { success:true, overrides:[], total:0, passed:0, upcoming:0 };
  const data = sheet.getDataRange().getValues();
  const today = new Date(); today.setHours(0,0,0,0);
  const overrides = [];
  for (let r = 1; r < data.length; r++) {
    const raw = data[r][0];
    if (!raw) continue;
    let dateStr = raw instanceof Date
      ? `${raw.getFullYear()}-${String(raw.getMonth()+1).padStart(2,'00')}-${String(raw.getDate()).padStart(2,'00')}`
      : String(raw).trim();
    if (!dateStr) continue;
    const isFuture = new Date(dateStr + 'T00:00:00') >= today;
    overrides.push({rowIndex:r+1, date:dateStr,
      doctorId:String(data[r][1]||'').trim().toUpperCase(),
      morning:String(data[r][2]||'').trim().toUpperCase(),
      afternoon:String(data[r][3]||'').trim().toUpperCase(),
      comment:String(data[r][4]||'').trim(), isFuture});
  }
  return { success:true, overrides,
    total:overrides.length,
    passed:overrides.filter(o=>!o.isFuture).length,
    upcoming:overrides.filter(o=>o.isFuture).length };
}

/* (19/08/2026) Écrit la grille complète des affectations dans l'onglet — récit : docs/JOURNAL-Planning-Med.md §94 */
function ecrireAffectations(sheet, aff) {
  const data = sheet.getDataRange().getValues();
  const idToRow = {};
  for (let r = 1; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (id) idToRow[id] = r + 1;
  }
  let maj = 0, crees = 0;
  Object.keys(aff).forEach(doctorId => {
    const vals = [];
    for (let m = 1; m <= 12; m++) vals.push(aff[doctorId][m] || 'VOLANT');
    const rowNum = idToRow[doctorId];
    if (rowNum) { sheet.getRange(rowNum, 2, 1, 12).setValues([vals]); maj++; }
    else { sheet.appendRow([doctorId].concat(vals)); crees++; }
  });
  return { maj: maj, crees: crees };
}

// ── doPost — même logique que doGet ──────────────────────────────────
// ── (28/07/2026) CHRONOMETRE SERVEUR DANS CHAQUE REPONSE ─────────────
// Constat du jour : getMARsDispoJour = ~3 s cote serveur, 18,7 s cote
// navigateur — 15 s perdues quelque part entre Google et l'hopital, sans
// pouvoir dire ou. Chaque reponse JSON porte desormais sa duree d'execution
// reelle (_srv_ms) : chronoAPI() (admin.html) separe alors « serveur » et
// « transport+file », et le diagnostic se lit sans ouvrir le menu Executions.
// L'aiguillage historique est INTACT : doGet ne fait plus que le chronometrer.
/* (2026-08-05.11) Retire les lignes de PLANNING_OVERRIDES visant ce MAR à ces
   dates. Ciblage par (date, MAR) — JAMAIS par numéro de ligne : les rangs
   bougent entre le moment où on les lit et celui où on écrit. Même verrou et
   même normalisation de date que savePlanningOverridesBatch ; suppression de
   la FIN vers le DÉBUT (une suppression ne décale que les lignes en dessous). */
function retirerPlacementsPourDates(marId, dates) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('PLANNING_OVERRIDES');
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const cible = String(marId || '').trim().toUpperCase();
  const jours = {};
  (dates || []).forEach(function (d) { jours[String(d).trim()] = true; });
  if (!cible || !Object.keys(jours).length) return 0;

  const lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (e) { Logger.log('retirerPlacements : verrou indisponible, on continue'); }
  try {
    const data = sheet.getDataRange().getValues();
    const aSupprimer = [];
    for (let r = 1; r < data.length; r++) {
      const brut = data[r][0];
      const dateStr = brut instanceof Date
        ? `${brut.getFullYear()}-${String(brut.getMonth()+1).padStart(2,'0')}-${String(brut.getDate()).padStart(2,'0')}`
        : String(brut).trim();
      if (!jours[dateStr]) continue;
      if (String(data[r][1]).trim().toUpperCase() !== cible) continue;
      aSupprimer.push(r);
    }
    aSupprimer.sort(function (a, b) { return b - a; }).forEach(function (r) { sheet.deleteRow(r + 1); });
    return aSupprimer.length;
  } finally {
    _rendreVerrou_(lock);   // (08/12/2026) jamais pendant une écriture du routeur
  }
}

function appliquerStatutJour(year, marIdBrut, statutBrut, datesBrutes, par) {
  const payload = { marId: marIdBrut, statut: statutBrut, dates: datesBrutes };
                  const marId  = String(payload.marId || '').trim().toUpperCase();
      const statut = String(payload.statut || '').trim().toUpperCase(); // '' = effacer
      const dates  = Array.isArray(payload.dates)
        ? payload.dates
        : (payload.date ? [String(payload.date)] : []);
      if (!marId || !dates.length) throw new Error('marId et date(s) requis');

      /* (11/11/2026) « R » : le comité pose une récupération de samedi. Le bouton
         existait dans le texte de l'écran, jamais dans le code : depuis le 23/08,
         « Placer la récup » ne menait à rien. Le lien samedi → R se recolle ensuite. */
      const ALLOWED = new Set(['', 'V', 'F', 'TP', 'CL', 'A', '18', 'R']);   // (31/07/2026) « I » retire : l'indispo de garde se pose dans INDISPOS
      if (!ALLOWED.has(statut)) throw new Error(`Statut non autorisé : ${statut}`);

      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(`GARDES_${year}`);
      if (!sheet) throw new Error(`GARDES_${year} introuvable`);
      const data = sheet.getDataRange().getValues();
      const dateToCol = buildDateToCol(data, year);

      let row = -1;
      for (let r = 3; r < data.length; r++) {
        if (String(data[r][0]).trim().toUpperCase() === marId) { row = r; break; }
      }
      if (row < 0) throw new Error(`${marId} introuvable dans GARDES_${year}`);

      const GARDE_BLOCK = new Set(['G', 'G2', 'RG']); // garde + récup → échange/don
      const applied = [], rejected = [], avant = [];
      dates.forEach(d => {
        const col = dateToCol[d];
        if (col === undefined) { rejected.push(`${d} (hors planning)`); return; }
        const current = String(data[row][col] || '').trim().toUpperCase();
        if (GARDE_BLOCK.has(current)) { rejected.push(`${d} (${current} → échange/don)`); return; }
        sheet.getRange(row + 1, col + 1).setValue(statut);
        applied.push(d);
        avant.push(current);
      });
      /* (03/12/2026) TRAÇABILITÉ — une ligne par geste, avec l'état d'avant de chaque jour
         (« — » = vide). Les jours qui portaient déjà ce statut ne comptent pas. */
      try {
        const chg = [];
        applied.forEach((d, i) => { if (avant[i] !== statut) chg.push([d, avant[i]]); });
        if (chg.length && typeof historiser_ === 'function') {
          const t = v => v === '' ? '—' : v;
          const tri = chg.map(c => c[0]).sort();
          historiser_([{ annee: year, quoi: 'statut du jour', mar: marId, jour: tri[0], jour2: tri.length > 1 ? tri[tri.length - 1] : '',
                         par: par || 'comité',
                         detail: (statut || 'effacé') + ' × ' + chg.length + ' (avant : '
                           + (chg.length <= 10 ? chg.map(c => t(c[1])).join(', ') : chg.length + ' jours') + ')' }]);
        }
      } catch (e) {}

      if (applied.length) {
        /* (2026-08-05.11) LE DERNIER GESTE GAGNE — récit : docs/JOURNAL-Planning-Med.md §95 */
        const STATUTS_RETIRANT_PLACEMENT = new Set(['V', 'F', 'TP', 'CL', 'A']);
        if (STATUTS_RETIRANT_PLACEMENT.has(statut)) {
          try {
            const _nbRet = retirerPlacementsPourDates(marId, applied);
            if (_nbRet) logAction(`setDailyStatus — ${_nbRet} placement(s) retiré(s) (${marId}, statut ${statut})`);
          } catch (e) { Logger.log('Retrait des placements : ' + e.message); }
        }
        try {
          const indMap = {'':'', 'V':'VAC', 'F':'FORM', 'TP':'TP', 'CL':'CL', 'A':'A', '18':'INDISPO', 'R':''};
          const existing = getIndisposForDoctor(marId, year);
          applied.forEach(d => { existing[d] = indMap[statut]; });
          saveIndisposForDoctor(marId, existing, year);
        } catch(e) { Logger.log('Miroir INDISPOS: ' + e.message); }
        if (statut === 'R' && typeof recupsRelierPose_ === 'function') {
          try { const _nl = recupsRelierPose_(year, marId, applied); if (_nl) logAction(`setDailyStatus — ${_nl} lien(s) samedi → R recollé(s) (${marId})`); }
          catch (e) { Logger.log('Liens R : ' + e.message); }
        }
        // (C3) plus d'auto-republication : déclenchée par le bouton « Publier » (action publishPlanning).
      }
      logAction(`setDailyStatus — ${marId} "${statut || '∅'}" ×${applied.length}, ${rejected.length} rejeté(s)`);
      return { applied: applied, rejected: rejected };
}

/* ══ (12/12/2026) FORMATION LA JOURNÉE, GARDE OU 18 H GARDÉS (« F18 », « FG ») ══════════
   Décision du responsable : un MAR peut être en formation la journée et assurer le 18 h
   ou la garde du soir. Une case de GARDES ne porte qu'un code : elle GARDE 18, G ou G2
   (équité, échanges, bourse, calendrier, mails : rien ne change) et la formation vit à
   part, dans l'onglet FORMATIONS_GARDE (une ligne = un MAR, un jour), écrit par le seul
   comité (onglet Statuts, action setFormationGarde) et tracé.
   Ce qu'elle change, partout où se lit la JOURNÉE :
   - planning publié : jour marqué `form` (statut inchangé), le MAR sorti de son secteur ;
     si le 18 h ou la garde a quitté ce MAR (échange, don, bourse), il reste en formation :
     statut publié 'F' ;
   - présence (heatmap, TP, vacances, récup) : compté en formation (_tpMondePresence_) ;
   - consultations et « qui appeler » : jamais proposé ce jour-là ;
   - paie : F pour le 18 h (le 18 h n'y figure pas) ; la garde garde son G. */
const FORMGARDE_ONGLET = 'FORMATIONS_GARDE';
const FORMGARDE_ENTETE = ['DATE', 'MAR', 'PAR', 'HORODATAGE'];
const FORMGARDE_CODES = { '18': true, 'G': true, 'G2': true };
let _FORMGARDE_MEMO_ = null;   // une lecture par exécution
function _formationsGarde_() {
  if (_FORMGARDE_MEMO_) return _FORMGARDE_MEMO_;
  const out = new Set();
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FORMGARDE_ONGLET);
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (l) {
        const d = l[0] instanceof Date ? Utilities.formatDate(l[0], 'Europe/Paris', 'yyyy-MM-dd') : String(l[0] || '').trim().slice(0, 10);
        const id = String(l[1] || '').trim().toUpperCase();
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && id) out.add(d + '|' + id);
      });
    }
  } catch (e) {}
  _FORMGARDE_MEMO_ = out;
  return out;
}
function _formationsGardeAnnee_(year) {   // pour l'onglet Statuts (getGardes, copie rapide)
  const out = [];
  _formationsGarde_().forEach(function (k) { if (anneePlanning(k.slice(0, 10)) === Number(year)) out.push(k); });
  return out.sort();
}

/* ── action "setFormationGarde" (comité) : payload { year, marId, date, on } ── */
function _act_setFormationGarde(R) {
  const { payload, user } = R;
  if (user.role !== 'admin') return _deny();
  try {
    const year = Number(payload.year) || getActiveYear();
    const marId = String(payload.marId || '').trim().toUpperCase(), date = String(payload.date || '').trim();
    if (!marId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return _error('MAR et jour requis');
    if (anneePlanning(date) !== year) return _error('Ce jour n\'appartient pas à l\'année ' + year);
    const on = payload.on !== false && payload.on !== 0 && payload.on !== 'false';
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const shG = ss.getSheetByName('GARDES_' + year);
    if (!shG) return _error('GARDES_' + year + ' introuvable');
    const dG = shG.getDataRange().getValues(), col = buildDateToCol(dG, year)[date];
    let code = '';
    for (let r = 3; r < dG.length; r++) if (String(dG[r][0]).trim().toUpperCase() === marId) { code = col === undefined ? '' : String(dG[r][col] || '').trim().toUpperCase(); break; }
    let sh = ss.getSheetByName(FORMGARDE_ONGLET);
    const lignes = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
    const iso = function (v) { return v instanceof Date ? Utilities.formatDate(v, 'Europe/Paris', 'yyyy-MM-dd') : String(v || '').trim().slice(0, 10); };
    const deja = lignes.map(function (l, i) { return iso(l[0]) === date && String(l[1]).trim().toUpperCase() === marId ? i : -1; }).filter(function (i) { return i >= 0; });
    if (on) {
      if (!FORMGARDE_CODES[code]) return _error(marId + ' n\'a ni 18 h ni garde le ' + date + ' : posez une formation simple (F).');
      if (!deja.length) {
        if (!sh) { sh = ss.insertSheet(FORMGARDE_ONGLET); sh.appendRow(FORMGARDE_ENTETE); sh.setFrozenRows(1); }
        sh.appendRow([date, marId, 'comité', new Date()]);
        try { retirerPlacementsPourDates(marId, [date]); } catch (eP) {}   // formation la journée : plus de placement ce jour-là
      }
    } else {
      deja.sort(function (a, b) { return b - a; }).forEach(function (i) { sh.deleteRow(i + 2); });
    }
    _FORMGARDE_MEMO_ = null;
    if ((on && !deja.length) || (!on && deja.length)) {
      try { historiser_([{ annee: year, quoi: on ? 'formation la journée posée (garde gardée)' : 'formation la journée retirée',
                           mar: marId, jour: date, par: user.membre ? 'comité (' + user.membre + ')' : 'comité', detail: code || '—' }]); } catch (eH) {}
    }
    return ContentService.createTextOutput(JSON.stringify({ success: true, on: on, code: code, formations: _formationsGardeAnnee_(year) }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

// ── Éligibles Noël/Jour de l'An (bandeau staff.html) ───────────────────
// Réutilise la rotation overdueKey du générateur : jamais-fait d'abord,
// puis l'année la plus ancienne. Exclut no_garde et les profils souhait_plafond,
// et les MAR hors année planning (date_debut/date_fin).
// PLANCHER = PLAFOND = 8 : il faut EXACTEMENT 8 MAR distincts. Les 4 dates
// (24/12, 25/12, 31/12, 01/01) portent chacune 2 gardes (G rea + G2 mat), et
// elles ne peuvent jamais tomber dans la meme unite de couplage (les couplages
// se font a +/-2 jours, ces dates sont espacees de 1 ou 7). Le bandeau doit
// donc toujours proposer 8 noms, meme si moins de MAR sont "en retard".
// Seuils EN DUR (30/07/2026). La lecture de CONFIG (NOEL_SEUIL_ANS / NOEL_PLANCHER /
// NOEL_PLAFOND) a ete SUPPRIMEE : aucune des trois lignes n'existait dans le classeur,
// donc c'etait une lecture d'onglet a chaque affichage du bandeau pour rien.
// SEUIL = 3 ans : "en retard" = jamais fait, ou pas fait depuis 3 ans.
/* (01/09/2026) CE QU'IL RESTE À POSER, pour chaque MAR — récit : docs/JOURNAL-Planning-Med.md §96 */
function computeReliquats(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const gardes = ss.getSheetByName('GARDES_' + year);
  const genere = !!gardes;
  const jf = getJoursFeries(year);
  const jf2 = getJoursFeries(year + 1);
  const ouvre = ds => {
    const d = new Date(ds + 'T12:00:00').getDay();
    return d !== 0 && d !== 6 && !jf.has(ds) && !jf2.has(ds);
  };
  /* Deux jeux de codes pour la même chose : INDISPOS parle en VAC/FORM/TP,
     GARDES en V/F/TP. Une table par source, jamais un mélange des deux. */
  const source = genere ? gardes : ss.getSheetByName('INDISPOS_' + year);
  if (!source) return { success: false, error: 'Ni GARDES_' + year + ' ni INDISPOS_' + year };
  const CODES = genere ? { V: 'vac', F: 'form', TP: 'tp' }
                       : { VAC: 'vac', FORM: 'form', TP: 'tp' };
  const data = source.getDataRange().getValues();
  const dates = genere ? null : reconstruireDatesHeaders(data, year);
  const d2c = genere ? buildDateToCol(data, year) : null;
  const colDate = [];
  if (genere) { Object.keys(d2c).forEach(ds => { colDate[d2c[ds]] = ds; }); }

  /* (01/12/2026) Les vacances se comptent comme le contrôle « congés » et la pose
     libre (_vacPoids_) : un jour fixe de temps partiel n'est pas un jour travaillé
     (une semaine de vacances posée en entier y écrit des V qui ne coûtent rien),
     et le 24/12 comme le 31/12 ne valent qu'une demi-journée. Avant ce correctif,
     un MAR à jours fixes jeudi + vendredi perdait 2 jours par semaine pleine. */
  const FLAGS = getMedecinFlags();
  const dowDe = ds => new Date(ds + 'T12:00:00').getDay();
  const poses = {}, relToutAn = reliquatsToutAnnee_(year);
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim(); if (!id) continue;
    const p = poses[id] = { vac: 0, form: 0, tp: 0, janv: 0 };
    const fixes = FLAGS.tpJoursFixes[id];
    for (let c = 1; c < data[r].length; c++) {
      const ds = genere ? colDate[c] : dates[c - 1];
      if (!ds || !ouvre(ds)) continue;
      const _v = String(data[r][c] || '').trim().toUpperCase();
      const janv = _vacSurReliquatPossible_(ds, year, relToutAn[id]);   // (26/11/2026) janvier (ou toute l'année, exception) : pris d'abord sur le reliquat de l'année précédente
      const k = (_v === 'VM' || _v === 'VA') ? 'vac' : CODES[_v];
      if (!k) continue;
      if (k === 'vac') {
        if (fixes && fixes.has(dowDe(ds))) continue;   // (01/12/2026) jour fixe de temps partiel : rien à décompter
        const poids = (_v === 'VM' || _v === 'VA' || /-12-(24|31)$/.test(ds)) ? 0.5 : 1;   // (27/10/2026) demi-journée · (01/12/2026) 24/12 et 31/12
        p.vac += poids; if (janv) p.janv += poids;
        continue;
      }
      p[k]++;
    }
  }

  // Demandes de temps partiel non encore tranchées par le comité
  const attente = {};
  try { _tpDemandes_(year).forEach(x => { attente[x.mar] = (attente[x.mar] || 0) + 1; }); } catch (e) {}

  const med = _medecinsRows_();
  const lignes = [];
  const reliquats = reliquatsVac_(year);
  const jsAttente = _janvierSuivantOuvert_(year) ? _janvierSuivantLire_(year) : {};
  for (let r = 1; r < med.length; r++) {
    const id = String(med[r][COL_MED.ID]).trim(); if (!id) continue;
    if (String(med[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
    const quotite = Number(med[r][COL_MED.QUOTITE]) || 100;
    const q = getQuotasConges(quotite);
    const p = poses[id] || { vac: 0, form: 0, tp: 0, janv: 0 };
    /* (26/11/2026) Les vacances de janvier prises sur le reliquat de l'année
       précédente ne comptent pas sur le quota de l'année. */
    /* (27/11/2026) …et les jours de janvier N+1 posés pendant N, en attente du
       planning N+1 (JANVIER_SUIVANT), comptent sur N. */
    Object.keys(jsAttente[id] || {}).forEach(function (ds) {
      if (FLAGS.tpJoursFixes[id] && FLAGS.tpJoursFixes[id].has(dowDe(ds))) return;   // (01/12/2026) jour fixe de temps partiel
      p.vac += jsAttente[id][ds] === 'V' ? 1 : 0.5;
    });
    const droitR = Number(reliquats[id]) || 0, prisR = _vacSurReliquat_(p.janv, droitR), vacAn = p.vac - prisR;
    const att = attente[id] || 0;
    /* Un profil à jours fixes convenus ou en rythme deux semaines sur deux
       n'a pas de temps partiel à poser : afficher un quota lui inventerait
       des jours qu'il n'a pas. */
    const tpQuota = (FLAGS.rythme2sur2.has(id) || FLAGS.tpJoursFixes[id]) ? 0 : _quotaTpDe_(id, year);   // (31/12/2026) prorata
    lignes.push({
      id: id, init: String(med[r][COL_MED.INITIALES] || '').trim() || id,
      nom: String(med[r][COL_MED.NOM] || '').trim(), quotite: quotite,
      vac:  { pose: vacAn,  quota: q.vac,  reste: q.vac  - vacAn,
              reliquat: droitR ? { annee: year - 1, droit: droitR, pris: prisR, reste: droitR - prisR, touteAnnee: !!relToutAn[id] } : null },
      form: { pose: p.form, quota: q.form, reste: q.form - p.form },
      tp:   { pose: p.tp,   quota: tpQuota, attente: att,
              reste: Math.max(0, tpQuota - p.tp - att) }
    });
  }
  lignes.sort((a, b) => (b.vac.reste + b.form.reste + b.tp.reste)
                      - (a.vac.reste + a.form.reste + a.tp.reste)
                      || (a.id < b.id ? -1 : 1));
  return { success: true, year: year, genere: genere,
           source: genere ? 'GARDES_' + year : 'INDISPOS_' + year, lignes: lignes };
}

/* (01/09/2026) L'HISTORIQUE BRUT, pour le tableau du staff vacances — récit : docs/JOURNAL-Planning-Med.md §97 */
const NOEL_AN_DOUBLE_GARDE_DEPUIS = 2025;   // 4 postes avant, 8 à partir de là
function noelAnPostes(annee) {
  return Number(annee) >= NOEL_AN_DOUBLE_GARDE_DEPUIS ? 8 : 4;
}

function computeNoelAnHistorique(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const FLAGS = getMedecinFlags();
  const planStart = toDateStr(getPremierJourPlanning(year));
  const planEnd   = toDateStr(new Date(getPremierJourPlanning(year + 1).getTime() - 86400000));
  const horsAnnee = id => { const dd=FLAGS.dateDebut[id], df=FLAGS.dateFin[id];
    if(df && df<planStart) return true; if(dd && dd>planEnd) return true; return false; };
  const detail = getNoelHistoryDetail(year);
  const out = [];
  const med = ss.getSheetByName('MEDECINS');
  if (med) {
    const md = _medecinsRows_();
    for (let r = 1; r < md.length; r++) {
      const id = String(md[r][COL_MED.ID]).trim(); if (!id) continue;
      if (String(md[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
      if (FLAGS.noGarde.has(id)) continue;
      if (FLAGS.souhaitPlafond.has(id)) continue;
      if (horsAnnee(id)) continue;
      const annees = detail[id] || [];
      out.push({ id: id, init: String(md[r][COL_MED.INITIALES] || '').trim() || id,
                 nom: String(md[r][COL_MED.NOM] || '').trim(),
                 annees: annees,
                 last: annees.length ? annees[annees.length - 1] : null });
    }
  }
  out.sort(function (a, b) {
    const ka = a.last == null ? [0, 0] : [1, a.last];
    const kb = b.last == null ? [0, 0] : [1, b.last];
    return ka[0] - kb[0] || ka[1] - kb[1] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  /* Les années à afficher en colonnes, et ce que chacune mobilisait. On part
     de la plus ancienne trouvée, sans jamais dépasser huit colonnes : au-delà
     le tableau devient illisible sur un écran de portable. */
  const toutes = {};
  out.forEach(function (x) { x.annees.forEach(function (a) { toutes[a] = true; }); });
  let liste = Object.keys(toutes).map(Number).sort(function (a, b) { return a - b; });
  const fin = year - 1;
  if (!liste.length) liste = [fin];
  for (let a = liste[liste.length - 1] + 1; a <= fin; a++) liste.push(a);
  if (liste.length > 8) liste = liste.slice(liste.length - 8);
  /* ⚠️ `tenus` compte TOUT l'historique de l'année, pas les seules lignes
     affichées. Un médecin parti n'apparaît plus dans le tableau, mais il a bien
     tenu sa garde : le compter à part ferait annoncer un trou là où l'année est
     complète. Constaté sur les données réelles du 01/09 — deux anciens du
     service faisaient afficher « 3/4 » sur une année pourtant pleine. */
  const annees = liste.map(function (a) {
    let n = 0;
    Object.keys(detail).forEach(function (id) { if (detail[id].indexOf(a) >= 0) n++; });
    return { annee: a, postes: noelAnPostes(a), tenus: n };
  });
  return { mars: out, annees: annees };
}

function computeNoelAnEligibles(year, tous) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const SEUIL = 3, PLANCHER = 8, PLAFOND = 8;

  const FLAGS = getMedecinFlags();
  const planStart = toDateStr(getPremierJourPlanning(year));
  const planEnd   = toDateStr(new Date(getPremierJourPlanning(year + 1).getTime() - 86400000));
  const horsAnnee = id => { const dd=FLAGS.dateDebut[id], df=FLAGS.dateFin[id]; if(df && df<planStart) return true; if(dd && dd>planEnd) return true; return false; };

  // Effectif éligible : actifs − no_garde − souhait_plafond − hors année
  const initMap = {}, eligibles = [];
  const med = ss.getSheetByName('MEDECINS');
  if (med) {
    const md = _medecinsRows_();
    for (let r=1;r<md.length;r++){
      const id = String(md[r][COL_MED.ID]).trim(); if(!id) continue;
      initMap[id] = String(md[r][COL_MED.INITIALES]||'').trim() || id;
      if (String(md[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
      if (FLAGS.noGarde.has(id)) continue;
      if (FLAGS.souhaitPlafond.has(id)) continue;
      if (horsAnnee(id)) continue;
      eligibles.push(id);
    }
  }

  // Historique Noël/An : source unique getNoelHistory(year) = HISTORIQUE ∪ onglets
  // GARDES_{Y} présents (voir code.gs). Prend en compte l'année générée mais pas
  // encore archivée, pour ne pas re-proposer qui vient de faire Noël l'an passé.
  const noelHistory = getNoelHistory(year);

  const overdueKey = m => { const ly=noelHistory[m]; return ly==null ? [0,0,m] : [1,ly,m]; };
  const cmp = (a,b)=>a[0]-b[0]||a[1]-b[1]||(a[2]<b[2]?-1:a[2]>b[2]?1:0);
  eligibles.sort((a,b)=>cmp(overdueKey(a),overdueKey(b)));

  // "En retard" = jamais fait OU pas fait depuis ≥ SEUIL ans
  const enRetard = eligibles.filter(id => { const ly=noelHistory[id]; return ly==null || (year-ly)>=SEUIL; });
  let finalIds = enRetard.slice();
  if (finalIds.length < PLANCHER) finalIds = eligibles.slice(0, PLANCHER);
  // (31/07/2026) `tous` : renvoie la liste COMPLETE, sans le plafond de 8. Le bandeau
  // du staff en affiche 8 ; a egalite d'annee le tri est ALPHABETIQUE, donc des
  // prioritaires legitimes restent invisibles. Le controle du W2 doit porter sur tous.
  if (!tous) finalIds = finalIds.slice(0, PLAFOND);

  return finalIds.map(id => ({ id, init: initMap[id]||id, last: (noelHistory[id]!=null ? noelHistory[id] : null) }));
}

/* (24/08/2026) Tri des placements caducs pour le Diagnostic : seul l'avenir
   mérite un avertissement — un conflit passé est de l'histoire, la
   publication a déjà affiché l'absence. Comparaison sur l'ISO 'yyyy-MM-dd' :
   aujourd'hui compte comme à venir. Pure, testée au banc. */
function _caducsTrier_(liste, aujourdhuiIso) {
  const futurs = [], passes = [];
  (liste || []).forEach(function (x) {
    (String(x && x.date) >= aujourdhuiIso ? futurs : passes).push(x);
  });
  return { futurs: futurs, passes: passes };
}

/* ═══ ACTIONS DU ROUTEUR (15/09/2026, chantier 9 — étape 2) ═══
   Chaque bloc « if (action === …) » de _routeRequete_ est devenu une fonction
   _act_<nom>(R), corps mot pour mot, R = { e, payload, action, code, user }.
   Le contrôle de rôle reste dans le corps, là où il était ; la table ACTIONS
   (Indispos.gs) le déclare aussi, et le banc vérifie que les deux disent la
   même chose. */

/* ── action "getStatsLive" ── */
function _act_getStatsLive(R) {
  const { e, payload, action, code, user } = R;
  const statsYear = Number(payload.year) || TEST_YEAR;
  try {
    return ContentService.createTextOutput(JSON.stringify({success:true, stats:computeStatsLive(statsYear)}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ── action "getReliquats" ── */
/* (01/09/2026) LE RELIQUAT DE CONGÉS, MAR par MAR — récit : docs/JOURNAL-Planning-Med.md §98 */
function _act_getReliquats(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const anR = Number(payload.year) || getActiveYear();
  return ContentService.createTextOutput(JSON.stringify(computeReliquats(anR)))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ══ (17/11/2026) CONTRÔLES DU PLANNING — onglet Contrôles du comité ════════════
   Tout ce que le comité doit voir ou signaler, CALCULÉ à chaque lecture depuis le
   planning : un point disparaît de lui-même dès que la case est corrigée, sans
   liste à tenir. Seuls les jours à venir comptent : un jour passé ne se corrige plus.
   Six familles, décidées par le responsable le 17/11/2026 :
     · rea1   — semaine Réa 1 : absence du lundi au vendredi, demande de TP en
                attente, garde du dimanche au jeudi ;
     · tp     — temps partiel un jour TENDU (sous le seuil d'alerte de l'onglet
                SEUILS, compté comme à la pose : _tpMondePresence_), TP un
                week-end ou un férié, demandes en attente (pour information) ;
     · conges — vacances au-delà du droit de l'année (jours ouvrés, jours fixes de
                TP exclus, 24 et 31/12 à 0,5), écart indispos ↔ planning, code
                hors période de contrat ;
     · h18    — jour ouvré sans 18 h, 18 h la veille de vacances (même règle que
                le calcul des gardes : lendemain en V ou VM), 18 h du vendredi
                sans garde le samedi (pour information) ;
     · recups — récupération un jour tendu (une récup en vacances scolaires n'est
                PAS un souci si l'effectif tient — décision du 17/11/2026),
                samedis tenus sans récup ou récups sans samedi ;
     · gardes — nuit sans G ou sans G2, garde sans repos le lendemain, 4 gardes en
                7 jours.
   Chaque point : { cle, fam, code, niv, id, init, date, texte }. niv = rouge
   (bloquant) · orange (à vérifier) · info. `oks` : ce qui a été contrôlé et est
   en ordre, famille par famille. La case « Prévenu » (onglet VERIF_PREVENUS) ne
   change rien au calcul. Aucun nom de personne ici : tout vient du classeur. */
const VERIF_ONGLET = 'VERIF_PREVENUS';
const VERIF_ENTETE = ['CLE', 'LE', 'PAR'];
const VERIF_EQUIPE = 'EQUIPE';            // « id » d'un point qui ne concerne personne en particulier (une nuit sans G…)
const VERIF_LIB_REA1 = { TP: 'Temps partiel posé', F: 'Formation posée', V: 'Vacances posées', VM: 'Demi-journée de vacances posée',
  VA: 'Demi-journée de vacances posée', CL: 'Congé posé', A: 'Absence posée', R: 'Récupération de samedi posée' };
const VERIF_INDISPOS_GARDES = { VAC: 'V', FORM: 'F', CL: 'CL', A: 'A', VA: 'VA', VM: 'VM' };

function _verifPrevenusSheet_(creer) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(VERIF_ONGLET);
  if (!sh && creer) {
    sh = ss.insertSheet(VERIF_ONGLET);
    sh.getRange(1, 1, 1, VERIF_ENTETE.length).setValues([VERIF_ENTETE]);
  }
  return sh;
}
function _verifPrevenus_() {
  const sh = _verifPrevenusSheet_(false), out = {};
  if (!sh) return out;
  const d = sh.getDataRange().getValues();
  for (let r = 1; r < d.length; r++) {
    const cle = String(d[r][0] || '').trim(); if (!cle) continue;
    const le = d[r][1] instanceof Date ? Utilities.formatDate(d[r][1], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(d[r][1] || '').trim();
    out[cle] = { le: le, par: String(d[r][2] || '').trim() };
  }
  return out;
}
function _verifJjMm_(ds) { const p = String(ds).split('-'); return p[2] + '/' + p[1]; }
function _verifDecale_(ds, n) {
  const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function computePointsVerif(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('GARDES_' + year);
  if (!sh) return { success: true, year: year, genere: false, points: [], oks: {}, prevenus: {} };
  const tz = Session.getScriptTimeZone();
  const aujourdHui = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const S = seuilsPresence_();
  const jf = getJoursFeries(year), jf2 = getJoursFeries(year + 1);
  const ferie = ds => jf.has(ds) || jf2.has(ds);
  const dow = ds => new Date(ds + 'T12:00:00').getDay();
  const ouvre = ds => { const d = dow(ds); return d !== 0 && d !== 6 && !ferie(ds); };

  /* La grille du planning, lue une fois */
  const data = sh.getDataRange().getValues();
  const d2c = buildDateToCol(data, year), dates = Object.keys(d2c).sort();
  const colDate = []; dates.forEach(ds => { colDate[d2c[ds]] = ds; });
  const grille = {};
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim(); if (!id) continue;
    const g = grille[id] = {};
    for (let c = 1; c < data[r].length; c++) {
      const ds = colDate[c]; if (!ds) continue;
      const v = String(data[r][c] == null ? '' : data[r][c]).trim().toUpperCase();
      if (v) g[ds] = v;
    }
  }
  const code = (id, ds) => (grille[id] || {})[ds] || '';
  const FLAGS = getMedecinFlags();
  const med = _medecinsRows_(), info = {};
  for (let r = 1; r < med.length; r++) {
    const id = String(med[r][COL_MED.ID]).trim(); if (!id) continue;
    info[id] = { init: String(med[r][COL_MED.INITIALES] || '').trim() || id,
                 actif: String(med[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O',
                 quotite: Number(med[r][COL_MED.QUOTITE]) || 100 };
  }
  const actifs = Object.keys(info).filter(id => info[id].actif && grille[id]);
  const horsInit = actifs.filter(id => FLAGS.horsEffectif && FLAGS.horsEffectif.has(id)).map(id => info[id].init);
  const horsTxt = horsInit.length ? ' (hors ' + horsInit.join(', ') + ')' : '';
  const aVenir = dates.filter(ds => ds >= aujourdHui);

  const points = [], vus = {}, oks = {};
  const ajouter = (fam, cod, niv, id, date, texte) => {
    const cle = cod + '|' + id + '|' + (date || year);
    if (vus[cle]) return; vus[cle] = 1;
    points.push({ cle: cle, fam: fam, code: cod, niv: niv, id: id,
                  init: id === VERIF_EQUIPE ? 'Équipe' : ((info[id] || {}).init || id), date: date || null, texte: texte });
  };
  const nb = cod => points.filter(p => p.code === cod).length;
  const ok = (fam, cods, texte) => { if (!cods.some(c => nb(c))) (oks[fam] = oks[fam] || []).push(texte); };
  const semaine = ds => { const lun = _verifDecale_(ds, -((dow(ds) + 6) % 7));
    return '(' + _verifJjMm_(lun) + ' → ' + _verifJjMm_(_verifDecale_(lun, 4)) + ')'; };

  /* ── RÉA 1 ── (onglet REA1_{year}, lu par la même fonction que les échanges) */
  const rea1 = (typeof _rea1Jours_ === 'function') ? _rea1Jours_(year) : {};
  Object.keys(rea1).forEach(id => {
    Object.keys(rea1[id]).sort().forEach(ds => {
      if (ds < aujourdHui) return;
      const lib = VERIF_LIB_REA1[code(id, ds)];
      if (lib) ajouter('rea1', 'rea', 'rouge', id, ds, lib + ' dans sa semaine Réa 1 ' + semaine(ds) + '.');
      /* garde du dimanche (veille) au jeudi : bloquante entre MAR depuis le 16/11 */
      if (dow(ds) >= 1 && dow(ds) <= 4) {
        const c = code(id, ds); if (c === 'G' || c === 'G2') ajouter('rea1', 'rea1g', 'rouge', id, ds, 'De garde dans sa semaine Réa 1 ' + semaine(ds) + '.');
      }
      if (dow(ds) === 1) { const dim = _verifDecale_(ds, -1), c = code(id, dim);
        if (dim >= aujourdHui && (c === 'G' || c === 'G2')) ajouter('rea1', 'rea1g', 'rouge', id, dim, 'De garde la veille de sa semaine Réa 1 ' + semaine(ds) + '.'); }
    });
  });
  try {
    _tpDemandes_(year).forEach(x => {
      if (x.date < aujourdHui) return;
      if ((rea1[x.mar] || {})[x.date]) ajouter('rea1', 'rea', 'rouge', x.mar, x.date, 'Demande de temps partiel en attente dans sa semaine Réa 1 ' + semaine(x.date) + '.');
      else ajouter('tp', 'tpdem', 'info', x.mar, x.date, 'Demande de temps partiel en attente de réponse du comité (à valider dans la tuile Temps partiel).');
    });
  } catch (e) {}
  ok('rea1', ['rea'], 'Aucune absence posée dans une semaine Réa 1');
  ok('rea1', ['rea1g'], 'Aucune garde du dimanche au jeudi d\'une semaine Réa 1');

  /* ── L'EFFECTIF : le compte de la pose des TP, tel quel ── */
  const M = _tpMondePresence_(year);

  /* ── TEMPS PARTIEL ── */
  Object.keys(M.enTp).forEach(id => {
    Object.keys(M.enTp[id]).sort().forEach(ds => {
      if (ds < aujourdHui) return;
      if (!ouvre(ds)) { ajouter('tp', 'tpwe', 'orange', id, ds, 'Temps partiel posé un week-end ou un jour férié.'); return; }
      const n = M.presents(ds);                  // le MAR est déjà compté absent : c'est « s'il est absent »
      if (n < S.alerte) ajouter('tp', 'tendu', 'orange', id, ds, n + ' MAR postables' + horsTxt + " s'il est absent.");
    });
  });
  ok('tp', ['tendu'], 'Aucun temps partiel un jour tendu (moins de ' + S.alerte + ' postables)');
  ok('tp', ['tpwe'], 'Aucun temps partiel un week-end ou un férié');

  /* ── CONGÉS ── */
  const reliquats = reliquatsVac_(year), relToutAn = reliquatsToutAnnee_(year);   // (26/11/2026) janvier (ou toute l'année) : pris d'abord sur le reliquat de l'année précédente
  const jsAttente = _janvierSuivantOuvert_(year) ? _janvierSuivantLire_(year) : {};   // (27/11/2026) janvier N+1 en attente : compté sur N
  actifs.forEach(id => {
    const fixes = FLAGS.tpJoursFixes[id];
    let pose = 0, janv = 0;
    Object.keys(jsAttente[id] || {}).forEach(ds => { if (!(fixes && fixes.has(dow(ds)))) pose += jsAttente[id][ds] === 'V' ? 1 : 0.5; });
    Object.keys(grille[id]).forEach(ds => {
      if (Number(ds.slice(0, 4)) !== year || !ouvre(ds)) return;
      if (fixes && fixes.has(dow(ds))) return;   // jour fixe de temps partiel : pas un jour travaillé
      const c = grille[id][ds], demiFerie = /-12-(24|31)$/.test(ds);
      const p = c === 'V' ? (demiFerie ? 0.5 : 1) : (c === 'VM' || c === 'VA') ? 0.5 : 0;
      pose += p; if (_vacSurReliquatPossible_(ds, year, relToutAn[id])) janv += p;
    });
    const prisR = _vacSurReliquat_(janv, reliquats[id]);
    pose -= prisR;
    const droit = getQuotasConges(info[id].quotite).vac;
    if (pose > droit) {
      const f = x => String(x).replace('.', ',');
      ajouter('conges', 'vac', 'orange', id, null, f(pose) + ' jours de vacances posés en ' + year + ' pour un droit de ' + f(droit)
        + ' jours (' + info[id].quotite + ' %) : ' + f(pose - droit) + ' de trop.'
        + (prisR ? ' Sans compter ' + f(prisR) + (relToutAn[id] ? ' jour(s)' : ' jour(s) de janvier') + ' pris sur le reliquat ' + (year - 1) + '.' : ''));
    }
  });
  /* (28/11/2026, décision du responsable) LE CONTRÔLE « INDISPOS ET PLANNING CONCORDENT » EST RETIRÉ.
     Il était faux par construction : les indisponibilités servent à générer les gardes, puis
     sont figées en lecture seule, alors que le planning vit toute l'année (pose libre des
     vacances par les MAR, statuts posés par le comité, dons). Comparer les deux allumait une
     alerte à chaque pose normale. Le planning est la seule référence une fois l'année générée. */
  /* (29/11/2026, décision du responsable) LE CONTRÔLE « DE GARDE UN JOUR POSÉ EN INDISPO » EST
     RETIRÉ lui aussi : « les indispos, c'est terminé une fois les gardes publiées ». L'onglet des
     indisponibilités n'est donc plus lu du tout par les contrôles. */
  actifs.forEach(id => {
    const dd = FLAGS.dateDebut[id], df = FLAGS.dateFin[id];
    if (!dd && !df) return;
    aVenir.forEach(ds => { const c = code(id, ds);
      if (c && ((dd && ds < dd) || (df && ds >= df))) ajouter('conges', 'contrat', 'orange', id, ds, 'Code « ' + c + ' » hors de sa période de contrat.'); });
  });
  ok('conges', ['vac'], 'Personne au-delà de son droit de vacances');
  ok('conges', ['contrat'], 'Aucun code hors période de contrat');

  /* ── 18 H ── */
  let ouvresAVenir = 0;
  aVenir.forEach(ds => {
    if (!ouvre(ds)) return;
    ouvresAVenir++;
    const q = actifs.filter(id => code(id, ds) === '18');
    if (!q.length) ajouter('h18', 'sans18', 'rouge', VERIF_EQUIPE, ds, 'Aucun 18 h ce jour ouvré.');
    q.forEach(id => {
      /* (25/11/2026) la « veille » est le dernier jour ouvré avant les vacances :
         les V de week-end et de férié sont retirés du planning, on regarde le
         prochain jour ouvré (18 h du vendredi, vacances dès le lundi). */
      let lend = _verifDecale_(ds, 1);
      for (let k = 0; k < 10 && !ouvre(lend); k++) lend = _verifDecale_(lend, 1);
      const dem = code(id, lend), quand = lend === _verifDecale_(ds, 1) ? 'le lendemain' : 'dès le ' + lend.slice(8, 10) + '/' + lend.slice(5, 7);
      if (dem === 'V' || dem === 'VM') ajouter('h18', 'h18veille', 'orange', id, ds, '18 h la veille de ses vacances (' + (dem === 'VM' ? 'demi-journée ' : '') + quand + ').');
      if (dow(ds) === 5) { const sam = code(id, _verifDecale_(ds, 1));
        if (sam !== 'G' && sam !== 'G2') ajouter('h18', 'h18ven', 'info', id, ds, '18 h du vendredi sans être de garde le samedi.'); }
    });
  });
  ok('h18', ['sans18'], 'Un 18 h chaque jour ouvré à venir (' + ouvresAVenir + ')');
  ok('h18', ['h18veille'], 'Aucun 18 h la veille de vacances');

  /* ── RÉCUPÉRATIONS ── */
  let nbR = 0;
  Object.keys(M.enRepos).forEach(id => {
    Object.keys(M.enRepos[id]).forEach(ds => {
      if (M.enRepos[id][ds] !== 'R') return;
      nbR++;
      if (ds < aujourdHui || !ouvre(ds)) return;
      const n = M.presents(ds);                  // la récup est déjà comptée absente
      if (n < S.confort) ajouter('recups', 'rtendu', 'orange', id, ds, 'Récupération un jour non vert : ' + n + ' MAR postables' + horsTxt + '.');   // (20/11/2026) jour vert seulement
    });
  });
  actifs.forEach(id => {
    let sam = 0, r = 0;
    Object.keys(grille[id]).forEach(ds => { const c = grille[id][ds];
      if (dow(ds) === 6 && (c === 'G' || c === 'G2')) sam++; if (c === 'R') r++; });
    if (sam !== r) ajouter('recups', 'recart', 'orange', id, null, sam > r
      ? _pl_(sam - r, 'récupération de samedi due', 'récupérations de samedi dues') + ' (' + sam + ' samedis tenus, ' + r + ' posées).'
      : _pl_(r - sam, 'récupération de samedi en trop', 'récupérations de samedi en trop') + ' (' + sam + ' samedis tenus, ' + r + ' posées).');
  });
  ok('recups', ['recart'], 'Chaque samedi tenu a sa récup (' + nbR + ')');
  ok('recups', ['rtendu'], 'Aucune récup un jour non vert (moins de ' + S.confort + ' postables)');

  /* ── GARDES ── */
  let nuits = 0;
  aVenir.forEach(ds => {
    nuits++;
    const g = actifs.filter(id => code(id, ds) === 'G'), g2 = actifs.filter(id => code(id, ds) === 'G2');
    if (g.length !== 1 || g2.length !== 1) ajouter('gardes', 'nuit', 'rouge', VERIF_EQUIPE, ds, g.length + ' G et ' + g2.length + ' G2 cette nuit-là.');
    g.concat(g2).forEach(id => {
      const dem = _verifDecale_(ds, 1), c = code(id, dem);
      if (dem in d2c && c !== 'RG') ajouter('gardes', 'rg', 'orange', id, ds, 'De garde, mais pas de repos le lendemain (« ' + (c || 'vide') + ' »).');
    });
  });
  actifs.forEach(id => {
    const gd = dates.filter(ds => { const c = code(id, ds); return c === 'G' || c === 'G2'; });
    gd.forEach((ds, k) => {
      if (ds < aujourdHui) return;
      const fin = _verifDecale_(ds, 6), n = gd.slice(k).filter(x => x <= fin).length;
      if (n >= 4) ajouter('gardes', 'densite', 'orange', id, ds, n + ' gardes en 7 jours à partir de ce jour.');
    });
  });
  ok('gardes', ['nuit'], 'Chaque nuit à venir a un G et un G2 (' + nuits + ')');
  ok('gardes', ['rg'], 'Chaque garde est suivie de son repos');
  ok('gardes', ['densite'], 'Jamais 4 gardes en 7 jours');

  /* ── PLACEMENTS À REVOIR ── (18/12/2026, demande du responsable)
     Le comité place en avance ; les MAR bougent ensuite seuls (vacances, temps partiel,
     récupération déplacée, garde prise ou donnée à la bourse) et rien ne le lui disait.
     Tout placement ENREGISTRÉ est surveillé, quelle que soit sa date (« horizon maximal »).
     Aucun point n'est bloquant (décision du 18/12) : tout est « à signaler », au même rang.
     Temps partiel et récupération comptent comme une absence (choix A du 18/12 : la
     réquisition d'un MAR en temps partiel n'arrive presque jamais). */
  _verifPlacements_({ year: year, aujourdHui: aujourdHui, d2c: d2c, code: code, M: M, actifs: actifs, FLAGS: FLAGS, ouvre: ouvre, ajouter: ajouter });
  ok('placements', ['plabs'], 'Aucun MAR placé un jour où il est absent');
  ok('placements', ['plcs'], 'Aucune consultation tenue par un MAR absent');
  ok('placements', ['plsans'], 'Aucun volant oublié un jour déjà placé');

  const RANG = { rouge: 0, orange: 1, info: 2 };
  points.sort((a, b) => String(a.date || '0').localeCompare(String(b.date || '0')) || (RANG[a.niv] - RANG[b.niv]) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const tous = _verifPrevenus_(), prevenus = {};
  points.forEach(p => { if (tous[p.cle]) prevenus[p.cle] = tous[p.cle]; });   // un point corrigé emporte sa coche
  /* Les vacances scolaires, pour le dessin de l'année (onglet PERIODES_VAC) */
  const vacsc = [];
  try {
    const pv = ss.getSheetByName('PERIODES_VAC');
    if (pv) pv.getDataRange().getValues().slice(1).forEach(l => {
      const f = v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '').slice(0, 10);
      const a = f(l[1]), b = f(l[2]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)) vacsc.push([a, b]);
    });
  } catch (e) {}
  /* (18/11/2026) LA PRÉSENCE JOUR PAR JOUR — la heatmap de l'onglet Contrôles.
     Chaque jour ouvré de l'année : p = MAR postables (le compte de la pose des
     TP, _tpMondePresence_, tel quel), rg = repos de garde du jour (le « total
     avec RG » = p + rg), ab = les absents rangés par motif (initiales). Un MAR
     hors effectif n'apparaît nulle part. p + absents = effectif : jamais de
     MAR perdu ni compté deux fois.
     (26/11/2026) Un MAR hors contrat (avant son arrivée, après son départ)
     n'apparaît pas non plus parmi les absents — décision du responsable : « ça
     ne sert à rien, ça pollue ». Il n'était déjà pas compté dans p. */
  const presence = {};
  dates.forEach(ds => {
    if (ds.slice(0, 4) !== String(year) || !ouvre(ds)) return;
    const ab = {}; let rg = 0;
    M.ids.forEach(id => {
      const k = _verifPourquoi_(M, id, ds);
      if (!k || k === 'Hors contrat') return;
      if (k === 'Repos de garde') rg++;
      (ab[k] = ab[k] || []).push((info[id] || {}).init || id);
    });
    presence[ds] = { p: M.presents(ds), rg: rg, ab: ab };
  });
  return { success: true, year: year, genere: true, seuils: S, points: points, oks: oks, prevenus: prevenus, vacsc: vacsc,
           presence: presence, feries: dates.filter(ds => ds.slice(0, 4) === String(year) && ferie(ds) && dow(ds) !== 0 && dow(ds) !== 6) };
}
/* (18/12/2026) PLACEMENTS À REVOIR — famille « placements » de l'onglet Contrôles.
   Trois constats, lus dans PLANNING_OVERRIDES (les placements enregistrés, publiés ou
   non) croisés avec la grille de l'année :
     · plabs  : le MAR est placé dans un secteur un jour où il est absent ;
     · plcs   : même chose, et sa case est une consultation — elle n'a plus de médecin ;
     · plsans : un volant du mois est présent sans poste alors qu'au moins la moitié des
                autres volants présents ce jour-là sont placés (le jour a été placé, puis
                quelque chose a changé : garde donnée, vacances retirées…).
   L'absence est celle de _verifPourquoi_ (les tests de la heatmap de présence), plus la
   demi-journée de vacances : VM ne casse que le matin, VA que l'après-midi.
   Le statut posé par le comité dans l'onglet Statuts retire déjà le placement
   (retirerPlacementsPourDates) : ces points ne naissent donc que des gestes des MAR. */
const VERIF_PLA_MOTIFS = { 'Vacances': 'en vacances', 'Formation': 'en formation', 'Congé long': 'en congé long',
  'Temps partiel': 'en temps partiel', 'Congé': 'en congé', 'Absent': 'absent', 'Repos de garde': 'en repos de garde', 'Récup': 'en récupération' };
function _verifPlaJetons_(v) {
  return String(v || '').split('+').map(function (t) { return t.trim().toUpperCase(); }).filter(function (t) { return t && t !== 'VOLANT'; });
}
function _verifPlaLibelles_() {
  const lib = {};
  try { (getSecteurs() || []).forEach(function (s) {
    if (!s || !s.code) return;
    lib[String(s.code).toUpperCase()] = s.label || s.code;
    if (s.cs) lib[String(s.cs).toUpperCase()] = s.label || s.code;
  }); } catch (e) {}
  return lib;
}
function _verifPlacements_(c) {
  const ov = loadPlanningOverrides(), lib = _verifPlaLibelles_();
  const nom = function (t) { return '« ' + (lib[t] || t.replace(/^CS-/, '')) + ' »'; };
  const actif = {}; c.actifs.forEach(function (id) { actif[id] = true; });
  const DEMI = { am: ' le matin', pm: " l'après-midi" }, DE = { am: 'du matin', pm: "de l'après-midi" };

  /* 1. Placé, mais absent */
  Object.keys(ov).sort().forEach(function (ds) {
    if (ds < c.aujourdHui || !(ds in c.d2c)) return;
    Object.keys(ov[ds]).forEach(function (id) {
      if (!actif[id]) return;
      const cases = { am: _verifPlaJetons_(ov[ds][id].morning), pm: _verifPlaJetons_(ov[ds][id].afternoon) };
      if (!cases.am.length && !cases.pm.length) return;
      const pq = _verifPourquoi_(c.M, id, ds), cod = c.code(id, ds);
      if (pq === 'Hors contrat') return;
      let touchees, motif;
      if (pq) { touchees = ['am', 'pm']; motif = VERIF_PLA_MOTIFS[pq] || 'absent'; }
      else if (cod === 'VM') { touchees = ['am']; motif = 'en vacances le matin'; }
      else if (cod === 'VA') { touchees = ['pm']; motif = "en vacances l'après-midi"; }
      else return;
      touchees = touchees.filter(function (h) { return cases[h].length; });
      if (!touchees.length) return;
      const cs = [];
      touchees.forEach(function (h) { cases[h].forEach(function (t) { if (t.indexOf('CS-') === 0) cs.push('Consultation ' + nom(t) + ' ' + DE[h]); }); });
      if (cs.length) {
        c.ajouter('placements', 'plcs', 'orange', id, ds, cs.join(', ') + ' sans médecin : il la tient, mais il est ' + motif + '.');
        return;
      }
      const sect = []; touchees.forEach(function (h) { cases[h].forEach(function (t) { if (sect.indexOf(t) < 0) sect.push(t); }); });
      const demi = touchees.length === 1 ? DEMI[touchees[0]] : '';
      c.ajouter('placements', 'plabs', 'orange', id, ds, 'Placé ' + sect.map(nom).join(' et ') + demi + ', mais ' + motif + '.');
    });
  });

  /* 2. Volant présent sans poste, un jour déjà placé */
  let aff = null;
  try { aff = loadAffectations(c.year); } catch (e) { return; }   // pas d'onglet des secteurs du mois : rien à dire
  const hors = c.FLAGS.horsEffectif || new Set(), plafond = c.FLAGS.souhaitPlafond || new Set();
  Object.keys(c.d2c).sort().forEach(function (ds) {
    if (ds < c.aujourdHui || Number(ds.slice(0, 4)) !== Number(c.year) || !c.ouvre(ds)) return;
    const mois = Number(ds.slice(5, 7)), jour = ov[ds] || {};
    const volants = c.actifs.filter(function (id) {
      return !hors.has(id) && !plafond.has(id) && normalizeAffectation((aff[id] || {})[mois]) === 'VOLANT' && !_verifPourquoi_(c.M, id, ds);
    });
    if (volants.length < 2) return;
    const dviAuto = _verifPlaDviAuto_(c, ds);
    const sans = {};
    ['am', 'pm'].forEach(function (h) {
      const la = volants.filter(function (id) { const cod = c.code(id, ds); return !(h === 'am' && cod === 'VM') && !(h === 'pm' && cod === 'VA'); });
      /* (19/12/2026) Le mardi matin, le MAR à qui le planning donne tout seul la pose de DVI a un poste, sans placement enregistré. */
      const place = function (id) { return (h === 'am' && id === dviAuto) || _verifPlaJetons_((jour[id] || {})[h === 'am' ? 'morning' : 'afternoon']).length > 0; };
      la.forEach(function (id) {
        if (place(id)) return;
        const autres = la.filter(function (x) { return x !== id; }), n = autres.filter(place).length;
        if (autres.length && n * 2 >= autres.length) (sans[id] = sans[id] || []).push(h);
      });
    });
    Object.keys(sans).forEach(function (id) {
      c.ajouter('placements', 'plsans', 'orange', id, ds, 'Présent sans poste' + (sans[id].length === 1 ? DEMI[sans[id][0]] : '') + ' : les autres volants du jour sont placés.');
    });
  });
}
/* (19/12/2026) LA POSE DE DVI DU MARDI MATIN, ATTRIBUÉE SANS PLACEMENT.
   Défaut vu en production : un volant habilité, posté à la DVI matin et après-midi, était
   signalé « présent sans poste le matin ». Le planning publié (generatePlanning, code.gs §3b)
   donne en effet la DVI du mardi matin au PREMIER MAR habilité présent, dans l'ordre de
   l'équipe, sans rien écrire dans les placements : le contrôle, qui ne lisait que les
   placements, ne la voyait pas. Cette fonction reprend la règle du planning À L'IDENTIQUE
   (même liste d'habilités, même ordre, même lecture de la case du jour, mêmes codes
   d'absence) et rend l'identifiant de ce MAR, ou '' (pas un mardi, personne d'habilité présent). */
function _verifPlaDviAuto_(c, ds) {
  if (new Date(ds + 'T12:00:00').getDay() !== 2) return '';
  const hab = _dviHabilites_(); if (!hab.length) return '';
  const docs = getDoctorsFromMedecins();
  for (let i = 0; i < docs.length; i++) {
    const id = docs[i].id;
    if (hab.indexOf(String(id).toUpperCase()) < 0) continue;
    const dd = c.FLAGS.dateDebut[id], df = c.FLAGS.dateFin[id];
    if ((dd && ds < dd) || (df && ds >= df)) continue;
    let code = c.code(id, ds);
    if (!code && estSemaineOff(id, ds)) code = 'A';
    const tp = c.FLAGS.tpJoursFixes[id];
    if (tp && tp.has(2) && (!code || code === 'V' || code === 'VM' || code === 'VA')) code = 'TP';
    if (!ABSENT_CODES.has(code)) return id;
  }
  return '';
}
/* Pourquoi un MAR n'est pas postable ce jour-là — les MÊMES tests, dans le MÊME
   ordre, que presents() de _tpMondePresence_ (temps_partiel.gs). '' = postable. */
const VERIF_MOTIFS = { VAC: 'Vacances', FORM: 'Formation', CL: 'Congé long', TP: 'Temps partiel', CTP: 'Temps partiel',
  CP: 'Congé', A: 'Absent', RG_TRANSITION: 'Repos de garde' };
function _verifPourquoi_(M, id, ds) {
  const FLAGS = getMedecinFlags();
  const dd = FLAGS.dateDebut[id], df = FLAGS.dateFin[id];
  if ((dd && ds < dd) || (df && ds >= df)) return 'Hors contrat';
  const ind = (M.indispos[id] || {})[ds];
  if (VERIF_MOTIFS[ind]) return VERIF_MOTIFS[ind];
  if (estSemaineOff(id, ds)) return 'Temps partiel';
  const tpF = FLAGS.tpJoursFixes[id];
  if (tpF && tpF.has(new Date(ds + 'T12:00:00').getDay())) return 'Temps partiel';
  const rep = (M.enRepos[id] || {})[ds];
  if (rep === 'RG') return 'Repos de garde';
  if (rep === 'R') return 'Récup';
  if ((M.enTp[id] || {})[ds]) return 'Temps partiel';
  return '';
}
function _pl_(n, s, p) { return n + ' ' + (n > 1 ? p : s); }

/* ── action "getPointsVerif" ── */
function _act_getPointsVerif(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const an = Number(payload.year) || getActiveYear();
  return ContentService.createTextOutput(JSON.stringify(computePointsVerif(an)))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "marquerPrevenu" ── la case « Prévenu » d'un point : cochée le … */
function _act_marquerPrevenu(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const cle = String(payload.cle || '').trim();
  if (!/^[a-z0-9]+\|[^|]+\|[0-9-]+$/.test(cle)) return _error('Point inconnu');
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const sh = _verifPrevenusSheet_(true);
    const d = sh.getDataRange().getValues();
    for (let r = d.length - 1; r >= 1; r--) if (String(d[r][0]).trim() === cle) sh.deleteRow(r + 1);
    let marque = null;
    if (payload.prevenu === true) {
      const le = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
      const par = String(user.id || 'comité').trim().slice(0, 20);   // (25/12/2026) les initiales annoncées, sinon ADMIN (code partagé)
      sh.appendRow([cle, le, par]);
      marque = { le: le, par: par };
    }
    return ContentService.createTextOutput(JSON.stringify({ success: true, cle: cle, prevenu: marque }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally { verrou.releaseLock(); }
}

/* ── action "getNoelAnEligibles" ── */
function _act_getNoelAnEligibles(R) {
  const { e, payload, action, code, user } = R;
  const yr = parseInt(payload.year) || getIndisposYear();
  const _rep = { success: true, year: yr,
                 eligibles: computeNoelAnEligibles(yr, payload.tous === true) };
  /* (01/09/2026) `historique` : l'ÉQUIPE ENTIÈRE avec toutes ses années de
     Noël, pour le tableau du staff. Champ à part, volontairement : le
     contrôle du W2 (admin.html) travaille sur `eligibles`, c'est-à-dire les
     seuls PRIORITAIRES. Élargir cette liste-là ferait signaler comme
     bloquants des MAR que le comité n'a aucune raison de retenir. */
  if (payload.historique === true) _rep.historique = computeNoelAnHistorique(yr);
  return ContentService.createTextOutput(JSON.stringify(_rep))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "applyModification" ── */
function _act_applyModification(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const _mod = Object.assign({}, payload.modification, { par: 'comité (' + (user.id || 'admin') + ')' });
  /* (11/11/2026) Don et échange de gardes : mêmes suites qu'entre MAR (récup du
     samedi, R ou 18 h écrasés) — echanges.gs, appliquerGesteComite_. */
  /* (29/11/2026) Échange entre deux années : le juge ne lit qu'un onglet — même à blanc,
     il passe par les deux dons croisés d'echanges.gs. */
  const _deuxAnnees = _mod.type === 'echangeGardeJours' && typeof _echangesAnneeDe_ === 'function'
    && _echangesAnneeDe_(_mod.date) !== _echangesAnneeDe_(_mod.date2);
  if ((!_mod.dryRun || _deuxAnnees) && (_mod.type === 'donGarde' || _mod.type === 'echangeGardeJours') && typeof appliquerGesteComite_ === 'function') {
    const _s = appliquerGesteComite_(_mod);
    return ContentService.createTextOutput(JSON.stringify({ success: true, suites: _s.infos }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify({
    success: applyModification(_mod)
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getStats" ── */
function _act_getStats(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const statsYear = Number(payload.year) || TEST_YEAR;
  // (03/08/2026) Repli archives, meme raison que getGardes ci-dessus.
  const ss = _ssWithSheet(`STATS_GARDES_${statsYear}`) || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`STATS_GARDES_${statsYear}`);
  if (!sheet) return _error(`Onglet STATS_GARDES_${statsYear} introuvable`);
  const data = sheet.getDataRange().getValues();
  const stats = [];
  for (let r = 1; r < data.length; r++) {
    if (!data[r][0]) continue;
    stats.push(Object.assign({medecin:data[r][0], cible:data[r][1], total:data[r][2],
      g:data[r][3], g2:data[r][4], lun:data[r][5], mar:data[r][6], mer:data[r][7],
      jeu:data[r][8], ven:data[r][9], sat:data[r][10], dim:data[r][11],
      recupR:data[r][12], h18:data[r][13],
      jf:data[r][14], vjf:data[r][15], vd:data[r][20], cSat:data[r][17], cJeu:data[r][18], cVd:data[r][19], cVjf:data[r][21], cJf:data[r][22]}, champsWeStats_(data, r)));
  }
  return ContentService.createTextOutput(JSON.stringify({success:true, stats}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "generateGardes" ── */
function _act_generateGardes(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  if (!_droitResponsable_(payload)) return _error(MSG_RESPONSABLE_);
  logAction('DEBUG generateGardes: payload.year=' + payload.year + ' TEST_YEAR=' + TEST_YEAR);
  const yearToGenerate = Number(payload.year) || TEST_YEAR;
  logAction('DEBUG yearToGenerate=' + yearToGenerate);
  /* (25/12/2026) UN SEUL CHEMIN à partir de 2028 : le calcul exact, page Maintenance (solveur.gs).
     Deux façons de générer, c'était deux façons de se tromper. L'ancien calcul (generateGardes)
     reste dans le code : il prépare et applique le calcul exact, et sert de réserve. */
  if (yearToGenerate >= 2028) return _error('À partir de 2028, les gardes se créent depuis la page Maintenance, carte « Gardes : calcul exact ».');
  if (yearToGenerate === 2026) return _error('Génération désactivée — GARDES_2026 est sanctuarisé');
if (yearToGenerate === 2026) return _error('Génération désactivée — GARDES_2026 est sanctuarisé');
  // ── (W2-R) Garde d'idempotence — même principe que archiveYear (15/07/2026).
  // Cas visé : la génération a RÉUSSI côté serveur mais la réponse s'est
  // perdue (réseau, onglet fermé, veille) → au réessai, generateGardes()
  // lèverait « GARDES_{Y} existe déjà — supprimez d'abord l'onglet », un
  // message que l'utilisateur pourrait suivre et DÉTRUIRE un planning valide.
  // Ici : si l'année est déjà générée ET cohérente, on ne régénère pas, on
  // renvoie les stats existantes et le wizard enchaîne sur publication/récaps.
  // Le verrou de generateGardes() reste intact (appel direct depuis l'éditeur).
  {
    const ssChk = SpreadsheetApp.getActiveSpreadsheet();
    const gChk = ssChk.getSheetByName(`GARDES_${yearToGenerate}`);
    const sChk = ssChk.getSheetByName(`STATS_GARDES_${yearToGenerate}`);
    // Cohérence stricte : les DEUX onglets présents et STATS non vide
    // (au moins une ligne de données sous l'en-tête). Sinon → génération
    // réellement incomplète : on laisse le flux normal remonter l'erreur.
    if (gChk && sChk && sChk.getLastRow() > 1) {
      const dChk = sChk.getDataRange().getValues();
      const statsChk = [];
      for (let r = 1; r < dChk.length; r++) {
        if (!dChk[r][0]) continue;
        statsChk.push(Object.assign({medecin:dChk[r][0], cible:dChk[r][1], total:dChk[r][2],
          g:dChk[r][3], g2:dChk[r][4], lun:dChk[r][5], mar:dChk[r][6], mer:dChk[r][7],
          jeu:dChk[r][8], ven:dChk[r][9], sat:dChk[r][10], dim:dChk[r][11],
          recupR:dChk[r][12], h18:dChk[r][13],
          jf:dChk[r][14], vjf:dChk[r][15], vd:dChk[r][20], cSat:dChk[r][17],
          cJeu:dChk[r][18], cVd:dChk[r][19], cVjf:dChk[r][21], cJf:dChk[r][22]}, champsWeStats_(dChk, r)));
      }
      logAction(`generateGardes — ${yearToGenerate} déjà générée : reprise sans régénération (${statsChk.length} MARs)`);
      return ContentService.createTextOutput(JSON.stringify({
        success: true, alreadyDone: true, stats: statsChk
      })).setMimeType(ContentService.MimeType.JSON);
    }
  }
let _genWarn = { warnings: [], nbWarnings: 0 };
try {
  _genWarn = generateGardes(yearToGenerate) || _genWarn;
  generatePlanning(yearToGenerate);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(`STATS_GARDES_${yearToGenerate}`);
    const data = sheet.getDataRange().getValues();
    const stats = [];
    for (let r = 1; r < data.length; r++) {
      if (!data[r][0]) continue;
      stats.push(Object.assign({medecin:data[r][0], cible:data[r][1], total:data[r][2],
        g:data[r][3], g2:data[r][4], lun:data[r][5], mar:data[r][6], mer:data[r][7],
        jeu:data[r][8], ven:data[r][9], sat:data[r][10], dim:data[r][11],
        recupR:data[r][12], h18:data[r][13],
        jf:data[r][14], vjf:data[r][15], vd:data[r][20], cSat:data[r][17], cJeu:data[r][18], cVd:data[r][19], cVjf:data[r][21], cJf:data[r][22]}, champsWeStats_(data, r)));
    }
    /* (01/09/2026) LES AVERTISSEMENTS DOIVENT SURVIVRE À LA FERMETURE DE — récit : docs/JOURNAL-Planning-Med.md §99 */
    logAction(`generateGardes ${yearToGenerate} — ${_genWarn.nbWarnings} avertissement(s)`);
    {
      const _w = _genWarn.warnings || [];
      const _MAX = 25;
      _w.slice(0, _MAX).forEach(function (t, k) {
        logAction(`  avertissement ${k + 1}/${_genWarn.nbWarnings} · ${yearToGenerate} : ${t}`);
      });
      if (_w.length > _MAX) {
        logAction(`  … ${_w.length - _MAX} avertissement(s) de plus, non détaillés (voir l'écran de génération)`);
      }
    }
    return ContentService.createTextOutput(JSON.stringify({success:true, stats,
      warnings: _genWarn.warnings, nbWarnings: _genWarn.nbWarnings}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    /* (LOT C · 01/09/2026) Un jour sans binôme n'est pas une panne : c'est
       un diagnostic. Le générateur attache la STRUCTURE (err.joursVides) ;
       la renvoyer telle quelle permet à l'écran de la mettre en forme.
       Sans elle, le comité recevait trente lignes aplaties en un seul
       paragraphe rouge, où le levier utile était noyé. */
    if (err && err.joursVides) {
      logAction('generateGardes ' + yearToGenerate + ' — bloqué : ' +
        err.joursVides.length + ' jour(s) sans binôme (' +
        err.joursVides.map(function (o) { return o.date; }).join(', ') + ')');
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        error: err.joursVides.length + ' jour(s) sans binôme de garde — rien n\'a été écrit.',
        joursVides: err.joursVides,
        messageComplet: err.message
      })).setMimeType(ContentService.MimeType.JSON);
    }
    return _error(err.message);
  }
}

/* ── action "getGardes" ── */
function _act_getGardes(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const gYear = Number(payload.year) || TEST_YEAR;              // (C3) année paramétrable
  /* (03/08/2026) Repli sur le classeur d'archives : une annee cloturee voit ses
     onglets deplaces hors du maitre, et cet endpoint repondait « introuvable ».
     L'onglet Statuts et l'equite initiale d'une annee passee etaient donc morts. */
  const ss = _ssWithSheet(`GARDES_${gYear}`) || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`GARDES_${gYear}`);
  if (!sheet) return _error(`Onglet GARDES_${gYear} introuvable`);
  const data = sheet.getDataRange().getValues();
  const dateToCol = buildDateToCol(data, gYear);                // (C3) ancré 1er lundi → fin du décalage + queue janvier N+1
  const result = {};
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (!id) continue;
    Object.keys(dateToCol).forEach(date => {
      const val = String(data[r][dateToCol[date]] || '').trim();
      if (!val) return;
      if (!result[date]) result[date] = {};
      result[date][id] = val;
    });
  }
  return ContentService.createTextOutput(JSON.stringify({success:true, data:result, year:gYear, formations: _formationsGardeAnnee_(gYear)}))   // (12/12/2026) formations la journée, garde gardée
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "publishPlanning" ── */
function _act_publishPlanning(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  try {
    /* (2026-08-04.8) PUBLICATION COMBINEE : le lot de placements en
       attente arrive DANS le meme appel (payload.items) — un aller-retour
       au lieu de deux. Meme fonction que l'action dediee : lignes visees
       par (date, MAR), rejouable sans doublon. Lot vide ou absent :
       comportement inchange. */
    let _lotEcrit = 0;
    if (Array.isArray(payload.items) && payload.items.length) {
      const _resLot = savePlanningOverridesBatch(payload.items, user.membre ? _parComite_(user.membre) : undefined);
      _lotEcrit = (_resLot && _resLot.saved) || 0;
    }
    generatePlanning(Number(payload.year) || TEST_YEAR);
    // Notifications : arme le minuteur d'accalmie. Isolé : un échec ici
    // ne doit jamais faire échouer la publication.
    try { notifPlanifier(Number(payload.year) || TEST_YEAR); } catch (e) {}
    return ContentService.createTextOutput(JSON.stringify({
      success: true, message: `Planning ${TEST_YEAR} publié`, lotEcrit: _lotEcrit
    })).setMimeType(ContentService.MimeType.JSON);
  } catch(err) { return _error(err.message); }
}

/* ── action "getOverrides" ── */
function _act_getOverrides(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  return ContentService.createTextOutput(JSON.stringify(_buildOverrides_()))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "deleteOverride" ── */
function _act_deleteOverride(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const rowIndex = Number(payload.rowIndex);
  if (!rowIndex || rowIndex < 2) return _error('Index invalide');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('OVERRIDES');
  if (!sheet) return _error('Onglet OVERRIDES introuvable');
  sheet.deleteRow(rowIndex);
  generatePlanning();
  return ContentService.createTextOutput(JSON.stringify({success:true}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getAffectations" ── */
function _act_getAffectations(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const affYear = Number(payload.year) || TEST_YEAR;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`AFFECTATIONS_${affYear}`);
  if (!sheet) return ContentService.createTextOutput(JSON.stringify({success:true, affectations:{}}))
    .setMimeType(ContentService.MimeType.JSON);
  const data = sheet.getDataRange().getValues();
  const affectations = {};
  for (let r = 1; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (!id) continue;
    affectations[id] = {};
    for (let m = 1; m <= 12; m++) {
      const val = String(data[r][m]||'').trim();
      if (val) affectations[id][m] = val;
    }
  }
  return ContentService.createTextOutput(JSON.stringify({success:true, affectations}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "saveAffectations" ── */
function _act_saveAffectations(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const aff = payload.affectations;
  if (!aff) return _error('Données manquantes');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const affYear = Number(payload.year) || TEST_YEAR;
  const sheetName = `AFFECTATIONS_${affYear}`;
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return _error(`Onglet ${sheetName} introuvable`);
  const res = ecrireAffectations(sheet, aff);
  logAction(`saveAffectations — ${res.maj} MAR(s) mis à jour` +
        (res.crees ? `, ${res.crees} ligne(s) créée(s)` : ''));
  
  // ← AJOUT : republier le planning après chaque modification d'affectation
  try { generatePlanning(affYear); } catch(e) { Logger.log('generatePlanning error: ' + e.message); }

  return ContentService.createTextOutput(JSON.stringify({success:true}))
.setMimeType(ContentService.MimeType.JSON);
}

/* ── action "saveAffectationsMar" ── */
function _act_saveAffectationsMar(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const medecinId = String(payload.medecin || '').trim().toUpperCase();
  const aff = payload.affectations;
  if (!medecinId || !aff) return _error('Données manquantes');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`AFFECTATIONS_${TEST_YEAR}`);
  if (!sheet) return _error(`Onglet AFFECTATIONS_${TEST_YEAR} introuvable`);
  const data = sheet.getDataRange().getValues();
  const vals = [];
  for (let m = 1; m <= 12; m++) vals.push(aff[m] || 'VOLANT');
  let found = false;
  for (let r = 1; r < data.length; r++) {
if (String(data[r][0]).trim().toUpperCase() === medecinId) {
  sheet.getRange(r + 1, 2, 1, 12).setValues([vals]);
  found = true; break;
}
  }
  if (!found) {
sheet.appendRow([medecinId, ...vals]);
  }
  logAction(`saveAffectationsMar — ${medecinId} mis à jour`);
  return ContentService.createTextOutput(JSON.stringify({success: true, created: !found}))
.setMimeType(ContentService.MimeType.JSON);
}

/* ── action "savePlanningOverride" ── */
// ── ACTION : savePlanningOverride ─────────────────────────────────────
// Appelé quand le comité place un MAR dans une case flash
// payload : { action, code, date, marId, morning, afternoon, comment }
function _act_savePlanningOverride(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const { date, marId, morning, afternoon, comment } = payload;
  if (!date || !marId) return _error('date et marId requis');
  try {
// Passer morning/afternoon TELS QUELS : null ou '' = « demi-jour non modifié »
// (savePlanningOverride ne touchera alors pas cette colonne). Plus de recopie matin→aprem.
savePlanningOverride(date, marId, morning, afternoon, comment || '', user.membre ? _parComite_(user.membre) : undefined);
logAction(`savePlanningOverride — ${marId} le ${date} → ${morning}`);
return ContentService.createTextOutput(JSON.stringify({success: true}))
  .setMimeType(ContentService.MimeType.JSON);
  } catch(e) {
return _error(e.message);
  }
}

/* ── action "savePlanningOverridesBatch" ── */
// ── ACTION : savePlanningOverridesBatch ───────────────────────────────
// Toute une rafale de placements du comité en UN appel (>20 par session mesurés).
// payload : { action, code, items:[{date, marId, morning, afternoon, comment}, …] }
// Exclue de WRITE_ACTIONS_LOCK comme l'unitaire : verrou dédié dans code.gs
// (même verrou de script → exclusion mutuelle avec l'unitaire et deleteOverride).
function _act_savePlanningOverridesBatch(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) return _error('items requis');
  try {
const res = savePlanningOverridesBatch(items, user.membre ? _parComite_(user.membre) : undefined);
logAction(`savePlanningOverridesBatch — ${res.saved} placement(s) (${items.length} item(s) reçus)`);
return ContentService.createTextOutput(JSON.stringify({success: true, saved: res.saved}))
  .setMimeType(ContentService.MimeType.JSON);
  } catch(e) {
return _error(e.message);
  }
}

/* ══ (19/11/2026) NOTES DU PLANNING — onglet PLANNING_NOTES ══════════════
   Ce qui n'est PAS un placement de MAR et ne doit donc jamais aller dans
   PLANNING_OVERRIDES (relu partout comme « un MAR, un jour ») :
     - INT  : l'interne de réanimation, au matin et/ou à l'après-midi ;
     - INFO : les infos du jour, texte libre saisi par le comité.
   Colonnes : DATE | TYPE | DEMI | TEXTE. Une ligne par (DATE, TYPE, DEMI) ;
   un texte vide supprime la ligne. Les notes partent dans planning_{Y}.json
   à la publication (vue des MAR) et dans config_admin (vue du comité). */
const NOTES_ENTETE_ = ['DATE', 'TYPE', 'DEMI', 'TEXTE'];
const NOTES_TYPES_ = { INT: true, INFO: true, CSS: true, AIDE: true, SALLES: true, CSE: true };
/* (29/12/2026) CSE = consultation FERMÉE (F) ou ROUVERTE (O) par le comité, partagée entre tous ses
   membres (avant : gardée sur le seul navigateur qui l'avait fermée). Une ligne par demi-journée,
   TEXTE = CODE:ÉTAT:INITIALES séparés par des virgules (ex. CS-VIS:F:AL,CS-ORL:O:BE). « O » sert à
   rouvrir une consultation que la semaine type des vacances ferme.
   À l'ENREGISTREMENT, l'écran n'envoie que ce qui change (CODE:F, CODE:O, ou CODE:- pour effacer) et
   le serveur le fusionne avec l'existant : deux membres du comité ne s'effacent pas l'un l'autre. */
function _notesEtatsCs_(x) {
  const vus = {};
  return String(x || '').split(',').map(function (c) { return c.trim(); })
    .filter(function (c) { const m = /^(CS-[A-Z0-9-]{1,20}):([FO]):([^,:]{0,12})$/.exec(c);
      if (!m || vus[m[1]]) return false; vus[m[1]] = true; return true; });
}
function _notesEtatsFusion_(ancien, change, qui) {
  const o = {};
  _notesEtatsCs_(ancien).forEach(function (c) { o[c.split(':')[0]] = c; });
  const par = String(qui || '').replace(/[,:]/g, '').trim().slice(0, 12);
  String(change || '').split(',').forEach(function (c) {
    const m = /^(CS-[A-Z0-9-]{1,20}):([FO-])$/.exec(c.trim()); if (!m) return;
    if (m[2] === '-') delete o[m[1]]; else o[m[1]] = m[1] + ':' + m[2] + ':' + par;
  });
  return Object.keys(o).map(function (k) { return o[k]; }).join(',');
}
/* (25/11/2026) SALLES = nombre de salles (ou de MAR attendus) corrigé par le comité pour un jour
   donné, à la place de la semaine type de l'onglet SALLES_TYPE : une ligne par demi-journée,
   TEXTE = paires SECTEUR:NOMBRE séparées par des virgules (ex. VIS:6,ORT:5). Repère d'affichage
   du comité seulement : n'affecte personne. */
function _notesSalles_(x) {
  const vus = {};
  return String(x || '').split(',').map(function (c) { return c.trim().toUpperCase(); })
    .filter(function (c) { const m = /^([A-Z0-9]{2,8}):(\d{1,2})$/.exec(c);
      if (!m || m[1].indexOf('CS') === 0 || vus[m[1]]) return false; vus[m[1]] = true; return true; });
}
/* (20/11/2026) CSS = consultation tenue par le SECTEUR, sans nom (comme « VISC » dans l'Excel
   papier) : une ligne par demi-journée, TEXTE = codes de consultation séparés par des virgules. */
function _notesCodesCs_(x) {
  const vus = {};
  return String(x || '').split(',').map(function (c) { return c.trim().toUpperCase(); })
    .filter(function (c) { if (!/^CS-[A-Z0-9-]{1,20}$/.test(c) || vus[c]) return false; vus[c] = true; return true; });
}
/* (20/11/2026) AIDE = une case de bloc aidée par un AUTRE secteur, sans nom de MAR (comme « ORL »
   dans la ligne viscéral de l'Excel papier) : une ligne par demi-journée, TEXTE = paires
   SECTEUR_AIDÉ:SECTEUR_QUI_AIDE séparées par des virgules (ex. VIS:ORL,END:ORT). */
function _notesAides_(x) {
  const vus = {};
  return String(x || '').split(',').map(function (c) { return c.trim().toUpperCase(); })
    .filter(function (c) { const m = /^([A-Z0-9]{2,8}):([A-Z0-9]{2,8})$/.exec(c);
      if (!m || m[1] === m[2] || m[1].indexOf('CS') === 0 || m[2].indexOf('CS') === 0 || vus[c]) return false; vus[c] = true; return true; });
}
function _notesOnglet_(creer) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('PLANNING_NOTES');
  if (!sh && creer) { sh = ss.insertSheet('PLANNING_NOTES'); sh.appendRow(NOTES_ENTETE_); sh.setFrozenRows(1); }
  return sh;
}
function _notesDate_(v) {
  if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
  return String(v || '').trim().slice(0, 10);
}
/* { 'AAAA-MM-JJ': { info: 'texte', int: ['am','pm'], css: { am: ['CS-VIS'], pm: [] }, aide: { am: [], pm: ['VIS:ORL'] }, salles: { am: { VIS: 6 }, pm: {} }, cse: { am: {}, pm: { 'CS-VIS': { e: 'F', par: 'AL' } } } } } — vide s'il n'y a rien. */
function loadPlanningNotes() {
  const sh = _notesOnglet_(false);
  const out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getDataRange().getValues().slice(1).forEach(function (r) {
    const d = _notesDate_(r[0]), t = String(r[1] || '').trim().toUpperCase(), demi = String(r[2] || '').trim().toLowerCase(), x = String(r[3] == null ? '' : r[3]).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !NOTES_TYPES_[t] || !x) return;
    const j = out[d] = out[d] || {};
    if (t === 'INFO') j.info = x;
    if (t === 'INT' && (demi === 'am' || demi === 'pm')) { j.int = j.int || []; if (j.int.indexOf(demi) < 0) j.int.push(demi); }
    if (t === 'CSS' && (demi === 'am' || demi === 'pm')) { const l = _notesCodesCs_(x); if (l.length) { j.css = j.css || { am: [], pm: [] }; j.css[demi] = l; } }
    if (t === 'AIDE' && (demi === 'am' || demi === 'pm')) { const l = _notesAides_(x); if (l.length) { j.aide = j.aide || { am: [], pm: [] }; j.aide[demi] = l; } }
    if (t === 'SALLES' && (demi === 'am' || demi === 'pm')) { const l = _notesSalles_(x); if (l.length) { j.salles = j.salles || { am: {}, pm: {} };
      l.forEach(function (p) { const q = p.split(':'); j.salles[demi][q[0]] = Number(q[1]); }); } }
    if (t === 'CSE' && (demi === 'am' || demi === 'pm')) { const l = _notesEtatsCs_(x); if (l.length) { j.cse = j.cse || { am: {}, pm: {} };
      l.forEach(function (p) { const q = p.split(':'); j.cse[demi][q[0]] = { e: q[1], par: q[2] || '' }; }); } }
  });
  return out;
}
/* items : [{date, type:'INT'|'INFO'|'CSS'|'AIDE'|'SALLES'|'CSE', demi:'am'|'pm'|'', texte}] — texte vide = suppression
   (sauf CSE : seulement ce qui change, voir _notesEtatsFusion_). `qui` : initiales du membre du comité. */
function savePlanningNotesBatch(items, qui) {
  const sh = _notesOnglet_(true);
  const data = sh.getDataRange().getValues();
  const ligneDe = {}, etatDe = {};
  for (let r = 1; r < data.length; r++) {
    const k = _notesDate_(data[r][0]) + '|' + String(data[r][1] || '').trim().toUpperCase() + '|' + String(data[r][2] || '').trim().toLowerCase();
    ligneDe[k] = r + 1;
    if (k.indexOf('|CSE|') > 0) etatDe[k] = String(data[r][3] == null ? '' : data[r][3]);
  }
  const aSupprimer = [];
  let ecrits = 0;
  items.forEach(function (it) {
    const d = _notesDate_(it && it.date), t = String((it && it.type) || '').trim().toUpperCase();
    let demi = String((it && it.demi) || '').trim().toLowerCase();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !NOTES_TYPES_[t]) return;
    if (t === 'INFO') demi = '';
    if ((t === 'INT' || t === 'CSS' || t === 'AIDE' || t === 'SALLES' || t === 'CSE') && demi !== 'am' && demi !== 'pm') return;
    let texte = String((it && it.texte) == null ? '' : it.texte).trim().slice(0, 400);
    if (t === 'CSS') texte = _notesCodesCs_(texte).join(',');   // codes de consultation seulement
    if (t === 'AIDE') texte = _notesAides_(texte).join(',');   // paires secteur:secteur seulement
    if (t === 'SALLES') texte = _notesSalles_(texte).join(',');   // paires secteur:nombre seulement
    const cle = d + '|' + t + '|' + demi, ligne = ligneDe[cle];
    if (t === 'CSE') { if (!texte) return; texte = etatDe[cle] = _notesEtatsFusion_(etatDe[cle], texte, qui); }
    if (!texte) { if (ligne) aSupprimer.push(ligne); ecrits++; return; }
    if (ligne) sh.getRange(ligne, 1, 1, 4).setValues([[d, t, demi, texte]]);
    else { sh.appendRow([d, t, demi, texte]); ligneDe[cle] = sh.getLastRow(); }
    ecrits++;
  });
  aSupprimer.sort(function (a, b) { return b - a; }).forEach(function (l) { sh.deleteRow(l); });
  return { saved: ecrits };
}
/* ══ (25/11/2026) SEMAINE TYPE DES SALLES — onglet SALLES_TYPE ═══════════
   Saisi à la main par le responsable, lu seulement (jamais créé ni écrit par le code).
   Colonnes : SECTEUR | MODE | SALLES_PAR_MAR | LUN_AM | LUN_PM | … | VEN_PM.
     MODE SALLES : les cases donnent un nombre de salles ; MAR attendus = salles ÷ SALLES_PAR_MAR,
                   arrondi au-dessus ;
     MODE MAR    : les cases donnent directement le nombre de MAR attendus.
   Une case VIDE = pas de compteur ce demi-jour ; 0 = fermé.
   Retour : { secteurs: { CODE: { mode, parMar } }, type: { CODE: { 0: { am, pm }, … 4: {…} } } }
   (null dans une case vide), ou null si l'onglet manque. */
function getSallesType() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('SALLES_TYPE');
  if (!sh || sh.getLastRow() < 2) return null;
  const rows = sh.getDataRange().getValues();
  const out = { secteurs: {}, type: {} };
  for (let r = 1; r < rows.length; r++) {
    const code = String(rows[r][0] || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{2,8}$/.test(code)) continue;
    const mode = String(rows[r][1] || '').trim().toUpperCase() === 'MAR' ? 'MAR' : 'SALLES';
    const par = Math.max(1, Math.round(Number(rows[r][2]) || 1));
    out.secteurs[code] = { mode: mode, parMar: mode === 'MAR' ? 1 : par };
    out.type[code] = {};
    for (let d = 0; d < 5; d++) {
      const v = function (c) { const x = rows[r][3 + d * 2 + c]; return (x === '' || x == null || isNaN(Number(x))) ? null : Math.max(0, Math.round(Number(x))); };
      out.type[code][d] = { am: v(0), pm: v(1) };
    }
  }
  return out;
}

/* ══ (29/12/2026) SEMAINE TYPE DES CONSULTATIONS PENDANT LES VACANCES SCOLAIRES ═══════
   Onglet CS_VACANCES, saisi à la main, lu seulement (jamais créé ni écrit par le code).
   Colonnes, retrouvées par leur titre : CODE | LUN_AM | LUN_PM | … | VEN_PM. Une case donne le
   nombre de consultations de ce demi-jour pendant les vacances :
     vide     = comme une semaine normale (CS_TEMPLATE) ;
     0        = fermée ;
     « 1 si 2 » = 1 consultation s'il y a au moins 2 MAR dans le secteur ce demi-jour, sinon fermée.
   Les dates viennent de PERIODES_VAC (bornes comprises).
   Retour : { semaine: { CODE: { 0: { am: { n, si } | null, pm }, … 4 } }, periodes: [{ nom, debut, fin }] },
   ou null si l'onglet manque ou est vide : toutes les semaines restent alors normales. */
function getCsVacances() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('CS_VACANCES');
  if (!sh || sh.getLastRow() < 2) return null;
  const rows = sh.getDataRange().getValues();
  const titres = rows[0].map(function (h) { return String(h || '').trim().toUpperCase(); });
  const J = ['LUN', 'MAR', 'MER', 'JEU', 'VEN'], semaine = {};
  for (let r = 1; r < rows.length; r++) {
    const code = String(rows[r][0] || '').trim().toUpperCase();
    if (!/^CS-[A-Z0-9-]{1,20}$/.test(code)) continue;
    const s = {};
    J.forEach(function (j, d) {
      s[d] = {};
      ['am', 'pm'].forEach(function (h) {
        const c = titres.indexOf(j + '_' + h.toUpperCase());
        const m = c < 0 ? null : /^(\d{1,2})(?:\s*SI\s*(\d{1,2}))?$/.exec(String(rows[r][c] == null ? '' : rows[r][c]).trim().toUpperCase());
        s[d][h] = m ? { n: Number(m[1]), si: Number(m[2]) || 0 } : null;
      });
    });
    semaine[code] = s;
  }
  if (!Object.keys(semaine).length) return null;
  const periodes = [], pv = ss.getSheetByName('PERIODES_VAC');
  if (pv && pv.getLastRow() > 1) pv.getDataRange().getValues().slice(1).forEach(function (l) {
    const a = _notesDate_(l[1]), b = _notesDate_(l[2]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{4}-\d{2}-\d{2}$/.test(b)) periodes.push({ nom: String(l[0] || '').trim(), debut: a, fin: b });
  });
  return { semaine: semaine, periodes: periodes };
}

/* ── action "savePlanningNotes" (comité) ── */
function _act_savePlanningNotes(R) {
  const { payload, user } = R;
  if (user.role !== 'admin') return _deny();
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) return _error('items requis');
  try {
    const res = savePlanningNotesBatch(items, user.membre);
    logAction('savePlanningNotes — ' + res.saved + ' note(s)');
    return ContentService.createTextOutput(JSON.stringify({ success: true, saved: res.saved, notes: loadPlanningNotes() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ── action "getPanneauSemaine" ── */
// ── ACTION : getPanneauSemaine ────────────────────────────────────────
// (28/07/2026) UN SEUL APPEL POUR TOUTE LA SEMAINE.
// Mesure du jour : une requete qui ne fait RIEN (17 ms de travail) coute 2 a 3 s
// d'attente a la porte d'entree Google — identique sur un deploiement neuf, donc
// hors de notre controle. Le seul levier est de payer ce peage moins souvent.
// Le panneau de placement coutait 2 appels PAR JOUR ouvert (dispos + liberal) ;
// il n'en coute plus qu'UN pour les 7 jours, lance en arriere-plan des l'affichage
// de la semaine. Au clic, le panneau s'ouvre sans aucun appel.
// Le surcout serveur est faible : les onglets (GARDES, AFFECTATIONS, MEDECINS)
// sont lus UNE fois pour les 7 jours, la ou getMARsDispoJour les relisait a chaque
// appel. Seule la boucle par jour se repete, sur des donnees deja en memoire.
// payload : { action, code, dates:[ '2026-08-03', … ] }  (1 a 10 dates)
function _act_getPanneauSemaine(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const dates = Array.isArray(payload.dates) ? payload.dates.map(function(d){ return String(d||'').trim(); }).filter(Boolean) : [];
  if (!dates.length) return _error('dates requises');
  if (dates.length > 10) return _error('10 dates maximum');
  try {
const ss = SpreadsheetApp.getActiveSpreadsheet();
// Une seule annee par appel : la semaine a cheval sur deux annees civiles reste
// dans la meme annee de planning (GARDES_{Y} couvre jusqu'a debut janvier).
const year = Number(dates[0].slice(0,4));
const gardesSheet = ss.getSheetByName('GARDES_' + year);
if (!gardesSheet) return _error('GARDES_' + year + ' introuvable');

// ── Lectures MUTUALISEES : une fois pour les 7 jours ──
const gardesData = gardesSheet.getDataRange().getValues();
const dateToCol  = buildDateToCol(gardesData, year);
const affSheet   = ss.getSheetByName('AFFECTATIONS_' + year);
const affData    = affSheet ? affSheet.getDataRange().getValues() : null;
const medSheet   = ss.getSheetByName('MEDECINS');
const actifs = [];
const initMap = {};
if (medSheet) {
  const medData = _medecinsRows_();
  for (let r = 1; r < medData.length; r++) {
    const id = String(medData[r][COL_MED.ID]).trim();
    if (!id) continue;
    initMap[id] = String(medData[r][COL_MED.INITIALES] || '').trim();
    if (String(medData[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O') actifs.push(id);
  }
}
const FLAGS = getMedecinFlags();
// Affectations par mois : memoisees, la semaine ne couvre au plus que deux mois.
const affParMois = {};
const _affDuMois = function (monthIdx) {
  if (affParMois[monthIdx]) return affParMois[monthIdx];
  const m = {};
  if (affData) {
    for (let r = 1; r < affData.length; r++) {
      const id = String(affData[r][0]).trim();
      if (!id) continue;
      m[id] = normalizeAffectation(String(affData[r][monthIdx] || '').trim().toUpperCase());
    }
  }
  affParMois[monthIdx] = m;
  return m;
};
/* (04/08/2026, etage 2) CŒUR PARTAGÉ — la logique de tri vit desormais
   dans calculerDispoJour (fichier `dispo_jour`, source unique du depot :
   partage/dispo_jour.js, incluse A L'IDENTIQUE cote frontend).
   Equivalence prouvee par test-oracle (400 cas) avant extraction.
   Toute evolution du tri se fait LA-BAS et se deploie des deux cotes. */
const jours = {};
dates.forEach(function (targetDate) {
  const colIdx = dateToCol[targetDate];
  if (colIdx === undefined) { jours[targetDate] = {dispo: [], absent: true}; return; }
  const codeById = {};
  for (let r = 3; r < gardesData.length; r++) {
    const gid = String(gardesData[r][0]).trim();
    if (gid) codeById[gid] = String(gardesData[r][colIdx] || '').trim().toUpperCase();
  }
  jours[targetDate] = { dispo: calculerDispoJour(targetDate, {
    actifs: actifs, initiales: initMap,
    affectationDuMois: _affDuMois(new Date(targetDate + 'T12:00:00').getMonth() + 1),
    codeById: codeById, flags: FLAGS,
  }) };
});

// ── Liberal : l'onglet LIBERAL_{Y} lu UNE fois pour les 7 jours ──
// (listLiberalJour le relisait entierement a chaque jour ouvert)
const liberal = {};
dates.forEach(function (d) { liberal[d] = []; });
try {
  // ⚠️ Une semaine peut chevaucher DEUX annees civiles (28/12 → 03/01), et les
  // declarations sont rangees par annee civile de la DATE DE BLOC. Lire le seul
  // onglet du lundi faisait disparaitre les interventions de janvier (mesure du
  // 29/07/2026 : 3 jours en 2026→2027, 6 en 2029→2030). On lit chaque annee
  // presente dans la semaine. (Ici c'est bien l'annee CIVILE, pas anneePlanning :
  // les onglets LIBERAL_{Y} suivent le releve, qui est calendaire.)
  const _libAns = {};
  dates.forEach(function (d) { _libAns[_libYearOf(d)] = true; });
  Object.keys(_libAns).forEach(function (_an) {
    const libSh = ss.getSheetByName(_libSheetName(Number(_an)));
    if (!libSh) return;
    const libData = libSh.getDataRange().getValues();
    for (let r = 1; r < libData.length; r++) {
      const dBloc = _isoDate(libData[r][2]);
      if (!liberal.hasOwnProperty(dBloc)) continue;
      liberal[dBloc].push({
        id:         String(libData[r][0]),
        marId:      String(libData[r][3]).trim(),
        secteur:    String(libData[r][4]).trim().toUpperCase(),
        chirurgie:  String(libData[r][5] || '').trim(),
        specialite: String(libData[r][6] || '').trim().toUpperCase(),
        brCcam:     _libMoney_(libData[r][7]),
        brNgap:     _libMoney_(libData[r][8]),
      });
    }
  });
  if (typeof _libhsItems_ === 'function') {   // (30/12/2026) patients lib signalés par les MAR
    const _hs = _libhsItems_(function (d) { return liberal.hasOwnProperty(d); });
    Object.keys(_hs).forEach(function (d) { liberal[d] = liberal[d].concat(_hs[d]); });
  }
  Object.keys(liberal).forEach(function (d) {
    liberal[d].sort(function (a, b) { return String(a.marId).localeCompare(String(b.marId)); });
  });
} catch(e) {
  // Le volet liberal est un confort : son echec ne doit jamais priver le comite
  // des dispos. On renvoie des listes vides plutot qu'une erreur.
}

return ContentService.createTextOutput(JSON.stringify({
  success: true, dates: dates, jours: jours, liberal: liberal
})).setMimeType(ContentService.MimeType.JSON);
  } catch(e) {
return _error(e.message);
  }
}

/* ── action "getMARsDispoJour" ── */
// ── ACTION : getMARsDispoJour ─────────────────────────────────────────
// Retourne les MARs disponibles un jour donné pour le popup "combler case flash"
// Groupés par rôle : VOLANT / CTP / R / autres présents
// payload : { action, code, date }
function _act_getMARsDispoJour(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const targetDate = String(payload.date || '').trim();
  if (!targetDate) return _error('date requise');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const year = Number(targetDate.slice(0,4));
  const gardesSheet = ss.getSheetByName(`GARDES_${year}`);
  if (!gardesSheet) return _error(`GARDES_${year} introuvable`);

  const gardesData = gardesSheet.getDataRange().getValues();
  const dateToCol = buildDateToCol(gardesData, year);
  const colIdx = dateToCol[targetDate];
  if (colIdx === undefined) return _error(`Date ${targetDate} introuvable dans GARDES_${year}`);

  const affSheet = ss.getSheetByName(`AFFECTATIONS_${year}`);
  const medSheet = ss.getSheetByName('MEDECINS');

  // Lire l'affectation de chaque MAR
  const affMap = {}; // marId → secteur
  if (affSheet) {
const affData = affSheet.getDataRange().getValues();
const dt = new Date(targetDate + 'T12:00:00');
const monthIdx = dt.getMonth() + 1; // 1-12
for (let r = 1; r < affData.length; r++) {
  const id = String(affData[r][0]).trim();
  if (!id) continue;
  // Colonne du mois (1=JAN, 2=FEV, ... 12=DEC)
  affMap[id] = normalizeAffectation(String(affData[r][monthIdx] || '').trim().toUpperCase());
}
  }

  // Lire les actifs depuis MEDECINS
  const actifs = new Set();
  const initMap = {};
  if (medSheet) {
const medData = _medecinsRows_();
for (let r = 1; r < medData.length; r++) {
  const id = String(medData[r][COL_MED.ID]).trim();
  if (!id) continue;
  initMap[id] = String(medData[r][COL_MED.INITIALES] || '').trim();   // colonne INITIALES
  if (String(medData[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O') actifs.add(id);
}
  }

  const FLAGS = getMedecinFlags(); // (C2-D2) date_debut/date_fin externalisées → MEDECINS

  // (C2-D2) Index des codes GARDES par MAR (un MAR sans ligne GARDES → code vide).
  const codeById = {};
  for (let r = 3; r < gardesData.length; r++) {
const gid = String(gardesData[r][0]).trim();
if (gid) codeById[gid] = String(gardesData[r][colIdx] || '').trim().toUpperCase();
  }

  /* (04/08/2026, etage 2) CŒUR PARTAGÉ — meme delegation que getPanneauSemaine :
 calculerDispoJour (fichier `dispo_jour` / partage/dispo_jour.js). L'iteration
 sur l'effectif MEDECINS actifs (C2-D2) et toutes les regles (TP fixes C2-D3,
 bornes, rythme 2/2, tri VOLANT en tete) vivent dans le module. */
  const dispo = calculerDispoJour(targetDate, {
actifs: Array.from(actifs), initiales: initMap,
affectationDuMois: affMap, codeById: codeById, flags: FLAGS,
  });

  return ContentService.createTextOutput(JSON.stringify({
success: true, date: targetDate, dispo
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "recupsReparer" (11/11/2026) ── page Maintenance : aperçu ou
   réparation des récupérations de samedi (echanges.gs, recupsReparer), pour
   chaque année qui a ses liens samedi → R, ou la seule année demandée. */
function _act_recupsReparer(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // page Maintenance seulement (equipe.gs)
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const annees = ss.getSheets().map(function (s) { const m = /^LIENS_R_(\d{4})$/.exec(s.getName()); return m ? Number(m[1]) : 0; })
      .filter(function (y) { return y && ss.getSheetByName('GARDES_' + y); })
      .filter(function (y) { return !Number(payload.year) || y === Number(payload.year); }).sort();
    const res = annees.map(function (y) { return recupsReparer(y, payload.appliquer === true); });
    return ContentService.createTextOutput(JSON.stringify({ success: true, appliquer: payload.appliquer === true, annees: res }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (e) { return _error(e.message); }
}

/* ── action "setDailyStatus" ── */
/* (10/09/2026) ENVOI DES CODES SUPPRIMÉ — récit : docs/JOURNAL-Planning-Med.md §100 */
function _act_setDailyStatus(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  /* (2026-08-05.9) Corps extrait dans appliquerStatutJour — une seule
     source pour le routage et l'applicateur du journal. */
  try {
    const res = appliquerStatutJour(
      Number(payload.year) || TEST_YEAR,
      payload.marId, payload.statut,
      Array.isArray(payload.dates) ? payload.dates : (payload.date ? [String(payload.date)] : []),
      user.membre ? _parComite_(user.membre) : undefined);
    return ContentService.createTextOutput(JSON.stringify({ success: true, applied: res.applied, rejected: res.rejected }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (e) { return _error(e.message); }
}

/* ── action "getAffectationsJson" ── */
function _act_getAffectationsJson(R) {
  const { e, payload, action, code, user } = R;
  const jy = parseInt(payload.year) || getActiveYear();
  const raw = readPlanningFromDrive(`affectations_${jy}.json`);
  if (!raw) return _error(`affectations_${jy}.json introuvable dans le Drive`);
  return ContentService.createTextOutput(JSON.stringify({success:true, affectations: JSON.parse(raw)}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getPlanningJson" ── */
// ── JSON du planning (Drive) — consommés par planning.html / index.html ──
// (Reconstruits après la régression de recopie : ils n'existaient qu'en prod.)
function _act_getPlanningJson(R) {
  const { e, payload, action, code, user } = R;
  const jy = parseInt(payload.year) || getActiveYear();
  const raw = readPlanningFromDrive(`planning_${jy}.json`);
  if (!raw) return _error(`planning_${jy}.json introuvable dans le Drive`);
  return ContentService.createTextOutput(JSON.stringify({success:true, planning: JSON.parse(raw)}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getPlanningPaie" (18/10/2026) ──────────────────────────────
   Vue des SECRETAIRES DE PAIE (saisie Chronos) : gardes réa (G), gardes
   maternité (G2) et vacances (V), mois par mois. LECTURE SEULE.
   Qui : le code partagé « paie », le comité, et un MAR qui a la tuile cachée
   `paie` (CONFIG / TUILES_PRIVEES) — même critère que la tuile du portail.
   Le tri des codes se fait ICI, côté serveur (_planningPaie_, code.gs) : un
   motif écarté n'est jamais envoyé, donc jamais lisible dans la page. */
function _act_getPlanningPaie(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'paie' && user.role !== 'admin'
      && !(user.role === 'mar' && _aDroitTuile_(user.id, 'paie'))) return _deny();
  /* (01/12/2026) La page des absences n'appelle jamais « login » : sans cette
     ligne, aucune connexion des secrétaires n'était enregistrée. Seulement le
     code partagé des secrétaires (pas le comité ni un MAR qui ouvre la tuile
     cachée), et seulement à l'ouverture de la page (payload.ouverture). Filet :
     un journal en panne ne bloque jamais l'affichage. */
  if (user.role === 'paie' && payload && payload.ouverture) {
    try { logConnexion(user); } catch (eL) {}
  }
  try {
    const y = parseInt(payload.year) || getActiveYear();
    const raw = readPlanningFromDrive('planning_' + y + '.json');
    if (!raw) return ContentService.createTextOutput(JSON.stringify({
      success: true, role: user.role, nom: _paieNomSession_(user), annee: y, absent: true
    })).setMimeType(ContentService.MimeType.JSON);
    const vue = _planningPaie_(JSON.parse(raw), y, _paieRecentsLire_());
    return ContentService.createTextOutput(JSON.stringify(Object.assign(
      { success: true, role: user.role, nom: _paieNomSession_(user) }, vue
    ))).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return _error(String(err.message));
  }
}


/* ── (10/11/2026) LOT DE 18 H, à lancer depuis l'éditeur ───────────────────
   Après la génération 2027, des 18 h tombaient la veille d'une absence, et le
   18 h du vendredi n'allait pas toujours à un MAR de garde le samedi. Le lot
   (calculé hors du classeur, vérifié règle par règle) vit dans un fichier JSON
   du Drive, jamais dans le code : { annee, motif, changements: [{ date, avant,
   apres }] } — « avant » perd le 18 h de ce jour, « apres » le reçoit.
     1. lot18hVerifier()  : contrôle seul, n'écrit rien.
     2. lot18hAppliquer() : contrôle, puis écrit, republie, arme les notifications.
   Tout ou rien : une seule case qui n'est plus dans l'état attendu (18 h chez
   « avant », case vide chez « apres ») et RIEN n'est écrit. Chacun garde son
   nombre de 18 h (solde nul exigé). */
const LOT_18H_FICHIER = 'lot-18h-2027.json';
function lot18hVerifier()  { return _lot18h_(false); }
function lot18hAppliquer() { return _lot18h_(true); }
function _lot18h_(ecrire) {
  let f = null;
  const it = DriveApp.getFilesByName(LOT_18H_FICHIER);
  while (it.hasNext()) { const x = it.next(); if (!x.isTrashed()) { f = x; break; } }
  if (!f) throw new Error('Fichier ' + LOT_18H_FICHIER + ' introuvable dans le Drive');
  const lot = JSON.parse(f.getBlob().getDataAsString());
  const year = Number(lot.annee), ch = Array.isArray(lot.changements) ? lot.changements : [];
  if (!year || !ch.length) throw new Error('Lot vide ou sans année');
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GARDES_' + year);
  if (!sh) throw new Error('Onglet GARDES_' + year + ' introuvable');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const data = sh.getDataRange().getValues(), d2c = buildDateToCol(data, year), ligne = {};
    for (let r = 3; r < data.length; r++) { const id = String(data[r][0]).trim(); if (id) ligne[id] = r; }
    const pbs = [], solde = {}, vus = {};
    ch.forEach(c => {
      const col = d2c[c.date], ra = ligne[c.avant], rb = ligne[c.apres];
      if (col === undefined || ra === undefined || rb === undefined) { pbs.push(c.date + ' : date ou MAR inconnu'); return; }
      if (vus[c.date]) pbs.push(c.date + ' : date présente deux fois dans le lot');
      vus[c.date] = true;
      if (String(data[ra][col]).trim() !== '18') pbs.push(c.date + ' : ' + c.avant + ' n\'a plus le 18 h');
      if (String(data[rb][col]).trim() !== '') pbs.push(c.date + ' : ' + c.apres + ' n\'est plus libre');
      solde[c.avant] = (solde[c.avant] || 0) - 1; solde[c.apres] = (solde[c.apres] || 0) + 1;
    });
    Object.keys(solde).forEach(k => { if (solde[k]) pbs.push(k + ' : nombre de 18 h modifié (' + solde[k] + ')'); });
    if (pbs.length) {
      Logger.log('LOT REFUSÉ — rien n\'a été écrit :\n' + pbs.join('\n'));
      return { ok: false, problemes: pbs };
    }
    Logger.log('Lot vérifié : ' + ch.length + ' case(s) de 18 h dans l\'état attendu, soldes nuls.');
    if (!ecrire) return { ok: true, verifie: ch.length };
    ch.forEach(c => {
      sh.getRange(ligne[c.avant] + 1, d2c[c.date] + 1).setValue('');
      sh.getRange(ligne[c.apres] + 1, d2c[c.date] + 1).setValue(18);
    });
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  (typeof historiser_ === 'function') && historiser_(ch.map(c => ({ annee: year, quoi: '18 h réattribué (lot)', mar: c.avant, jour: c.date, autre: c.apres,
    par: 'comité (lot)', detail: lot.motif || '' })));
  logAction('lot18h ' + year + ' — ' + ch.length + ' case(s) de 18 h réattribuée(s) (' + (lot.motif || '') + ')');
  generatePlanning(year);
  try { miroirPousserFamilles_(['planning', 'affectations', 'gardes', 'stats'], year); }
  catch (eM) { logAction('lot18h — rafraîchissement du portail : ' + eM.message); }
  try { notifPlanifier(year); } catch (eN) { logAction('lot18h — notifPlanifier : ' + eN.message); }
  Logger.log('Lot appliqué : ' + ch.length + ' case(s) écrite(s), planning ' + year + ' republié.');
  return { ok: true, ecrit: ch.length };
}


/* ── (10/11/2026) LOT D'INVERSION RÉA / MATER, à lancer depuis l'éditeur ──────
   Après la génération 2027, l'écart entre gardes réa (G) et mater (G2) allait
   jusqu'à 10 chez certains MAR. La correction inverse les rôles des DEUX MAR
   d'une même nuit : personne ne change de nuit, repos et récupérations restent
   en place, le nombre de gardes de chacun est inchangé. Le lot vit dans un
   fichier JSON du Drive, jamais dans le code : { annee, motif, changements:
   [{ date, g, g2 }] } — « g » tient aujourd'hui la réa et passe en mater,
   « g2 » l'inverse.
     1. lotRolesVerifier()  : contrôle seul, n'écrit rien.
     2. lotRolesAppliquer() : contrôle, puis écrit, republie, arme les notifications.
   Tout ou rien : une seule nuit qui n'est plus dans l'état attendu (G chez « g »,
   G2 chez « g2 ») et RIEN n'est écrit. */
const LOT_ROLES_FICHIER = 'lot-roles-2027.json';
function lotRolesVerifier()  { return _lotRoles_(false); }
function lotRolesAppliquer() { return _lotRoles_(true); }
function _lotRoles_(ecrire) {
  let f = null;
  const it = DriveApp.getFilesByName(LOT_ROLES_FICHIER);
  while (it.hasNext()) { const x = it.next(); if (!x.isTrashed()) { f = x; break; } }
  if (!f) throw new Error('Fichier ' + LOT_ROLES_FICHIER + ' introuvable dans le Drive');
  const lot = JSON.parse(f.getBlob().getDataAsString());
  const year = Number(lot.annee), ch = Array.isArray(lot.changements) ? lot.changements : [];
  if (!year || !ch.length) throw new Error('Lot vide ou sans année');
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GARDES_' + year);
  if (!sh) throw new Error('Onglet GARDES_' + year + ' introuvable');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const data = sh.getDataRange().getValues(), d2c = buildDateToCol(data, year), ligne = {};
    for (let r = 3; r < data.length; r++) { const id = String(data[r][0]).trim(); if (id) ligne[id] = r; }
    const pbs = [], vus = {};
    ch.forEach(c => {
      const col = d2c[c.date], ra = ligne[c.g], rb = ligne[c.g2];
      if (col === undefined || ra === undefined || rb === undefined || c.g === c.g2) { pbs.push(c.date + ' : date ou MAR inconnu'); return; }
      if (vus[c.date]) pbs.push(c.date + ' : date présente deux fois dans le lot');
      vus[c.date] = true;
      if (String(data[ra][col]).trim().toUpperCase() !== 'G')  pbs.push(c.date + ' : ' + c.g + ' n\'est plus de garde réa');
      if (String(data[rb][col]).trim().toUpperCase() !== 'G2') pbs.push(c.date + ' : ' + c.g2 + ' n\'est plus de garde Mater/Bloc');
    });
    if (pbs.length) {
      Logger.log('LOT REFUSÉ — rien n\'a été écrit :\n' + pbs.join('\n'));
      return { ok: false, problemes: pbs };
    }
    Logger.log('Lot vérifié : ' + ch.length + ' nuit(s) dans l\'état attendu.');
    if (!ecrire) return { ok: true, verifie: ch.length };
    ch.forEach(c => {
      sh.getRange(ligne[c.g] + 1, d2c[c.date] + 1).setValue('G2');
      sh.getRange(ligne[c.g2] + 1, d2c[c.date] + 1).setValue('G');
    });
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  (typeof historiser_ === 'function') && historiser_(ch.map(c => ({ annee: year, quoi: 'réa / mater inversés (lot)', mar: c.g, jour: c.date, autre: c.g2,
    par: 'comité (lot)', detail: lot.motif || '' })));
  logAction('lotRoles ' + year + ' — ' + ch.length + ' nuit(s) réa / mater inversée(s) (' + (lot.motif || '') + ')');
  generatePlanning(year);
  try { miroirPousserFamilles_(['planning', 'affectations', 'gardes', 'stats'], year); }
  catch (eM) { logAction('lotRoles — rafraîchissement du portail : ' + eM.message); }
  try { notifPlanifier(year); } catch (eN) { logAction('lotRoles — notifPlanifier : ' + eN.message); }
  Logger.log('Lot appliqué : ' + ch.length + ' nuit(s) écrite(s), planning ' + year + ' republié.');
  return { ok: true, ecrit: ch.length };
}

/* ── (10/11/2026) ONGLET HISTORIQUE — une ligne par geste, jamais effacée ──
   Pour arbitrer (« qui a posé ce TP en premier ? ») : le journal LOGS ne
   garde que ses 500 dernières lignes et ne dit pas quels jours. Ici : quand,
   quoi, quel MAR, quels jours, qui a agi. Jamais bloquant : un échec
   d'écriture ne fait jamais échouer le geste lui-même. Aucune ligne n'est
   jamais supprimée par le code. */
/* (10/11/2026) TRACES et non HISTORIQUE : « HISTORIQUE » est déjà l'archive des gardes
   par MAR et par année (18 colonnes, lue par la rotation de Noël, la clôture et le
   Diagnostic). Le premier envoi y avait écrit 16 lignes par erreur de nom. */
const HISTORIQUE_ONGLET = 'TRACES';
const HISTORIQUE_ENTETE = ['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL'];
function historiser_(lignes) {
  try {
    if (!lignes || !lignes.length) return;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(HISTORIQUE_ONGLET);
    if (!sh) { sh = ss.insertSheet(HISTORIQUE_ONGLET); sh.appendRow(HISTORIQUE_ENTETE); }
    const quand = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
    lignes.forEach(l => sh.appendRow([quand, l.annee || '', l.quoi || '', l.mar || '', l.jour || '', l.jour2 || '',
                                      l.autre || '', l.par || '', l.detail || '']));
  } catch (e) { try { logAction('historique — écriture impossible : ' + e.message); } catch (e2) {} }
}

/* ═══ (03/12/2026) TRAÇABILITÉ — LA TRACE CENTRALE ═══════════════════════════
   Demande du responsable : « toute action, quel qu'en soit l'auteur, peut-elle être
   retracée ? ». Réponse avant ce lot : non — une partie des écritures ne laissait
   qu'une ligne dans LOGS (500 lignes ≈ 10 jours, sans auteur), d'autres rien.
   Désormais le routeur écrit UNE ligne dans TRACES pour toute action réussie de la
   table ci-dessous. Les actions qui tracent déjà elles-mêmes, plus finement (TP,
   vacances, récupérations, indispos, dons, échanges, bourse prise, décisions TP du
   comité, modifications du comité), n'y figurent PAS : jamais de doublon.
   Les cases du planning (placements, statut du jour) sont tracées là où elles sont
   écrites (code.gs, appliquerStatutJour), AVEC l'ancienne valeur, quel que soit le
   chemin (appel direct ou relais du comité).
   ⚠️ AUCUN SECRET dans TRACES : le résumé ne prend que des champs nommés ici (jamais
   un code d'accès, une valeur de CONFIG, une adresse, un texte de mail).
   Jamais bloquant : une trace qui échoue ne fait jamais échouer l'action.
   Le comité a un code partagé : « comité (AB) » si la page a dit qui (25/12/2026), sinon « comité ». */
const TRACE_CENTRALE = {
  // comité (page admin)
  addMedecinToGroupe: 'MAR ajouté à un groupe de vacances', annulerAbsenceLongue: 'absence longue annulée ou raccourcie',
  deleteOverride: 'placement supprimé', envoyerRecapIndispos: 'récapitulatif des gardes envoyé par mail',
  generateGardes: 'gardes générées', initYear: 'année démarrée', marquerPrevenu: 'case « Prévenu »',
  mailListe: 'mail envoyé à des MAR', mailMessage: 'message envoyé par mail', mailNonLus: 'rappel envoyé par mail',
  poserAbsenceLongue: 'absence longue posée', poserSallesCpa: 'salles de CPA choisies (onglet Consultations)', fermerArbitrage: 'arbitrage de consultation réglé', demanderArbitrage: 'demande d\'arbitrage d\'un secteur', publishPlanning: 'planning publié', resetCodeMar: 'code d\'accès réinitialisé',
  saveAffectations: 'affectations enregistrées', saveAffectationsMar: 'affectations d\'un MAR enregistrées',
  saveConfig: 'réglage modifié', saveGroupes: 'groupes de vacances enregistrés', saveIndisposBatch: 'indispos enregistrées (lot)',
  saveMedecin: 'fiche médecin enregistrée', savePeriodes: 'périodes de vacances enregistrées',
  savePlanningNotes: 'notes du planning enregistrées', setIndisposYear: 'année des indispos changée',
  staffTermine: 'staff vacances déclaré terminé (saisie des MAR ouverte)',   // (09/12/2026)
  // page Maintenance
  archiveYear: 'année archivée', clearIndisposYear: 'indispos de l\'année effacées', cloturerAnnee: 'année clôturée',
  envoyerNotif: 'notification envoyée', importCpa: 'export CPA importé', corrigerCpa: 'date opératoire corrigée (export CPA)', paieModeEmploi: 'mode d\'emploi envoyé aux secrétaires', republierPlanning: 'planning republié',
  sendCodes: 'codes d\'accès envoyés à tous', sendCodesMar: 'code d\'accès envoyé', setActiveYear: 'année active changée',
  solveurAppliquer: 'plan du solveur appliqué', solveurLancer: 'solveur lancé', solveurRecaps: 'récapitulatifs « Vos gardes » envoyés par mail',
  // MAR
  annulerEchange: 'demande d\'échange annulée', declinerBourse: 'offre de la bourse déclinée',
  deposerBourse: 'garde déposée à la bourse', retirerBourse: 'garde retirée de la bourse', patientsLib: 'patients lib', libHorsSecteur: 'patient lib hors secteur signalé au comité',
  // portail
  declareLiberal: 'activité libérale déclarée', deleteLiberal: 'déclaration libérale supprimée',
  saveCotationType: 'cotation type enregistrée', saveCotationsTypeLot: 'cotations types enregistrées (lot)',
  deleteCotationType: 'cotation type supprimée', setVeilleAbo: 'abonnement à la veille',
};
/* Champs de MEDECINS dont la valeur peut figurer dans la trace (aucun secret). Les
   autres (code d'accès, e-mail, DECT) sont signalés « modifié », sans la valeur. */
const TRACE_MEDECIN_CHAMPS = [[1, 'nom', 'nom'], [2, 'initiales', 'initiales'], [3, 'actif', 'actif'], [4, 'quotite', 'quotité'],
  [5, 'pctGardes', '% gardes'], [9, 'dateDebut', 'arrivée'], [10, 'dateFin', 'départ'], [11, 'noGarde', 'pas de garde'],
  [12, 'only18', '18 h seulement'], [13, 'noWeekend', 'pas de week-end'], [14, 'rythme2sur2', 'rythme 2 sur 2'],
  [15, 'souhaitPlafond', 'souhait plafond'], [16, 'tpJoursFixes', 'TP jours fixes']];
const TRACE_MEDECIN_MASQUES = [[6, 'codeAcces', 'code d\'accès'], [7, 'email', 'e-mail'], [8, 'dect', 'DECT']];

function _traceTxt_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const s = String(v == null ? '' : v).trim();
  return s === '' ? '—' : s;
}
function _traceAuteur_(user, payload) {
  if (!user) return '';
  let par = user.role === 'admin' ? (user.membre ? 'comité (' + user.membre + ')' : 'comité')
          : user.role === 'mar' ? String(user.id || '')
          : user.role === 'secretariat' ? 'secrétariat'
          : user.role === 'paie' ? 'secrétaires paie' : String(user.role || '');
  if (payload && payload.codeResponsable && typeof checkCode === 'function') {
    try { const r = checkCode(payload.codeResponsable); if (r && r.role === 'mar') par += ' (validé par ' + r.id + ')'; } catch (e) {}
  }
  return par;
}
function _traceMar_(payload) {
  const p = payload || {};
  let v = p.marId || p.doctorId || p.targetId || '';
  if (!v && p.medecin) v = (typeof p.medecin === 'object') ? p.medecin.id : p.medecin;
  return String(v || '').trim().toUpperCase().slice(0, 40);
}
/* Lu AVANT l'action, pour dire ce qui a changé (fiche médecin seulement). */
function _traceAvant_(action, payload) {
  try {
    if (!TRACE_CENTRALE[action] || action !== 'saveMedecin') return null;
    const id = _traceMar_(payload);
    const rows = _medecinsRows_();
    for (let r = 1; r < rows.length; r++) {
      if (String(rows[r][0]).trim().toUpperCase() === id) return { medecin: rows[r].slice() };
    }
    return { medecin: null };
  } catch (e) { return null; }
}
function _traceDates_(p) {
  const ds = [];
  if (p.date) ds.push(String(p.date));
  if (p.dateDebut) ds.push(String(p.dateDebut));
  if (Array.isArray(p.dates)) p.dates.forEach(function (d) { ds.push(String(d)); });
  if (p.dateFin) ds.push(String(p.dateFin));
  if (p.nouvelleFin) ds.push(String(p.nouvelleFin));
  _traceDatesListes_(p).forEach(function (d) { ds.push(d); });
  const ok = ds.filter(function (d) { return /^\d{4}-\d\d-\d\d/.test(d); }).map(function (d) { return d.slice(0, 10); }).sort();
  return ok.length ? [ok[0], ok.length > 1 && ok[ok.length - 1] !== ok[0] ? ok[ok.length - 1] : ''] : ['', ''];
}
/* Dates portées par des listes (import CPA, notes du planning). */
function _traceDatesListes_(p) {
  const out = [];
  [p.lignes, p.items].forEach(function (l) {
    if (!Array.isArray(l)) return;
    l.forEach(function (x) { const d = x && (x.consult || x.date); if (d) out.push(String(d)); });
  });
  return out;
}
function _traceDetail_(action, payload, avant) {
  const p = payload || {};
  const bouts = [];
  const n = function (x) { return Array.isArray(x) ? x.length : (x && typeof x === 'object') ? Object.keys(x).length : 0; };
  if (action === 'saveConfig') bouts.push('clé ' + String(p.key || '').trim() + ' (valeur non recopiée)');
  else if (action === 'marquerPrevenu') bouts.push((p.prevenu ? 'cochée' : 'décochée') + ' · ' + String(p.cle || ''));
  else if (action === 'saveMedecin' && avant && p.medecin) {
    const m = p.medecin, ex = avant.medecin;
    if (!ex) bouts.push('nouvelle fiche');
    else {
      const yn = function (v) { return v ? 'O' : 'N'; };
      TRACE_MEDECIN_CHAMPS.forEach(function (c) {
        if (m[c[1]] === undefined || m[c[1]] === null) return;
        const neuf = (typeof m[c[1]] === 'boolean') ? yn(m[c[1]]) : _traceTxt_(m[c[1]]);
        const vieux = _traceTxt_(ex[c[0]]);
        if (neuf !== vieux && !(m[c[1]] === '' && (c[1] === 'quotite' || c[1] === 'pctGardes'))) bouts.push(c[2] + ' ' + vieux + ' → ' + neuf);
      });
      TRACE_MEDECIN_MASQUES.forEach(function (c) {
        if (m[c[1]] === undefined || m[c[1]] === null || String(m[c[1]]).trim() === '') return;
        if (String(m[c[1]]).trim() !== String(ex[c[0]] == null ? '' : ex[c[0]]).trim()) bouts.push(c[2] + ' modifié');
      });
      if (!bouts.length) bouts.push('aucun changement');
    }
  }
  else if (action === 'addMedecinToGroupe') bouts.push('groupe ' + String(p.groupe || ''));
  else if (action === 'annulerAbsenceLongue') bouts.push(p.nouvelleFin ? 'fin ramenée au ' + p.nouvelleFin : 'annulée');
  else if (action === 'importCpa') bouts.push(n(p.lignes) + ' ligne(s)');
  else if (action === 'demanderArbitrage') bouts.push(String(p.secteur || '') + ' · ' + String(p.initiales || '') + ' · ' + String(p.date || '') + ' ' + String(p.per || '') + (p.retirer === true ? ' · retirée' : ''));
  else if (action === 'fermerArbitrage') bouts.push(String(p.secteur || '') + ' · ' + String(p.date || '') + ' ' + String(p.per || ''));
  else if (action === 'corrigerCpa') bouts.push('salle ' + String(p.salle || '') + ' · ' + String(p.per || '') + ' · saisie ' + String(p.faux || '') + (p.annuler === true ? ' · annulée' : ' → ' + String(p.vrai || '')));
  else if (action === 'envoyerNotif') bouts.push((p.tous === true ? 'à tout le service' : 'à ' + (Array.isArray(p.ids) ? p.ids.join(', ') : '')) + ' · « ' + String(p.titre || '').trim().slice(0, 40) + ' » (message non recopié)');
  else if (action === 'patientsLib') {
    ['op', 'salle', 'per', 'nb', 'bloc'].forEach(function (k) { if (p[k] !== undefined && p[k] !== '') bouts.push(k + ' ' + String(p[k])); });
  }
  else if (action === 'libHorsSecteur') {
    ['op', 'secteur', 'per', 'nb'].forEach(function (k) { if (p[k] !== undefined && p[k] !== '') bouts.push(k + ' ' + String(p[k])); });
  }
  else if (action === 'solveurAppliquer') bouts.push(p.essai ? 'essai' : 'pour de vrai');
  else if (action === 'mailListe' && p.nb) bouts.push(String(p.nb) + ' destinataire(s)');
  else if (action === 'mailMessage' && p.id) bouts.push('à ' + String(p.id));
  else if (/^(saveAffectations|saveAffectationsMar|saveGroupes|savePeriodes|saveIndisposBatch|savePlanningNotes|saveCotationsTypeLot)$/.test(action)) {
    const k = { saveAffectations: 'affectations', saveAffectationsMar: 'affectations', saveGroupes: 'groupes', savePeriodes: 'periodes',
                saveIndisposBatch: 'indispos', savePlanningNotes: 'items', saveCotationsTypeLot: 'items' }[action];
    bouts.push(n(p[k]) + ' élément(s)');
  }
  else if (/Bourse$/.test(action) && p.mode) bouts.push('mode ' + String(p.mode));
  if (p.year) bouts.push('année ' + String(p.year));
  return bouts.join(' · ').slice(0, 300);
}
function _traceReussie_(out) {
  try {
    const t = (out && typeof out.getContent === 'function') ? out.getContent() : null;
    if (!t) return false;
    if (t.length < 200000) { const o = JSON.parse(t); return !!o && o.success === true; }
    return /^\{\s*"success"\s*:\s*true/.test(t);
  } catch (e) { return false; }
}
function _tracerCentral_(action, payload, user, out, avant) {
  try {
    if (!TRACE_CENTRALE[action] || !_traceReussie_(out)) return;
    const p = payload || {};
    const d = _traceDates_(p);
    historiser_([{ annee: p.year || (d[0] ? d[0].slice(0, 4) : ''), quoi: TRACE_CENTRALE[action], mar: _traceMar_(p),
                   jour: d[0], jour2: d[1], par: _traceAuteur_(user, p), detail: _traceDetail_(action, p, avant) }]);
  } catch (e) { try { logAction('trace centrale — ' + action + ' : ' + e.message); } catch (e2) {} }
}
