// ⚠️ RÈGLE (détecteur de dérive dépôt↔Apps Script) : incrémenter cette version
// à CHAQUE push de ce fichier. Le diagnostic (admin → Maintenance) compare la
// version déployée ici avec celle du dépôt et signale toute recopie oubliée.
const GAS_VERSION_INDISPOS = '2027-01-01.1';   // (01/01/2027) .1 : action comiteAnnonce (qui, au comité, a ouvert l'admin) · (30/12/2026) .2 : action libHorsSecteur (MAR, sous verrou) · (25/12/2026) .1 : le comité dit qui il est (CONFIG / COMITE_MEMBRES) — `membre` envoyé par les pages admin et staff, noté dans TRACES · (15/12/2026) .1 : action getCreneauxEndo (lecture, tout code valide ; ouverte au code du secrétariat par SECRETARIAT_ACTIONS) — prise de consultation d'endoscopie · (13/12/2026) .2 : actions demanderArbitrage (rôle consult, liste blanche) et fermerArbitrage (comité), sous verrou · (13/12/2026) .1 : action corrigerCpa (droit maintenance, sous verrou) — vraie date opératoire d'un patient lib écarté à l'import CPA · (12/12/2026) .1 : action setFormationGarde (comité, sous verrou) — formation la journée, 18 h ou garde gardés · (11/12/2026) .1 : rôle « consult » (code partagé CONFIG / CONSULT_CODE, liste blanche CONSULT_ACTIONS) ; actions getConsultSecteur, poserConsultSecteur (sous verrou) — consultations des secteurs · (09/12/2026) .2 : action staffTermine · (09/12/2026) .1 : actions getPilotageConsult (admin, lecture) et poserSallesCpa (admin, sous verrou) — onglet Consultations du comité · (08/12/2026) .3 : action pousserEchanges · (08/12/2026) .2 : journalAppliquerMaintenant transmet les noms des fiches déposées · (08/12/2026) .1 : _rendreVerrou_ — le verrou d'écriture du routeur n'est plus rendu en cours d'action par les fonctions appelées (note de poussée, republication, réouverture, retrait de placements) · (07/12/2026) .2 : action envoyerNotif (rôle maintenance) — notification libre depuis la page Maintenance · (07/12/2026) .1 : action deplacerRecup (le MAR déplace sa récup de samedi), sous verrou d'écriture · (03/12/2026) .1 : traçabilité — le routeur écrit une ligne TRACES pour toute action réussie de TRACE_CENTRALE (gardes.gs), portail compris · (29/11/2026) .1 : une écriture sous verrou est envoyée au classeur AVANT que le verrou ne se libère (la requête suivante ne lit plus l'état d'avant) · (27/11/2026) .4 : action solveurRecaps (récapitulatifs depuis la page Maintenance) · .3 : deciderJourTp, deciderJourTpLot et solveurAppliquer sous verrou d'écriture · .2 : action declinerBourse (bourse, offre réservée), sous verrou · (27/11/2026) .1 : initYear recopie les jours de JANVIER_SUIVANT dans la nouvelle grille · (26/11/2026) .3 : action importCpa (droit maintenance), sous verrou · .2 : action patientsLib (mar, droit patlib), sous verrou · .1 : action paieModeEmploi (rôle maintenance) · (25/11/2026) .3 : action republierPlanning (rôle maintenance), sous verrou · (25/11/2026) .2 : actions de la bourse aux gardes (deposerBourse, prendreBourse, retirerBourse), sous verrou · (25/11/2026) .1 : action getRecapPdf (mar seulement) dans la table · (20/11/2026) .1 : initYear réservé au responsable · (19/11/2026) .1 : action savePlanningNotes (notes du planning : interne en réa, infos du jour), sous verrou · (18/11/2026) .2 : actions solveurLancer, solveurEtat, solveurAppliquer (rôle maintenance, solveur.gs) · (18/11/2026) action miroirSyncMaintenant (rôle maintenance) · (17/11/2026) actions getPointsVerif et marquerPrevenu (comité) · (15/11/2026) .2 : clôture, répétition, changement d'année et fermeture de campagne réservés au droit Maintenance (code comité refusé) · (15/11/2026) clôture d'année : archiveYear délègue à la clôture complète en un appel (cloturerAnnee_), actions cloturerAnnee et clotureVerifier (répétition à blanc) ; setActiveYear relit la case et échoue si rien n'a été écrit · (11/11/2026) action annulerEchange (tout code valide, le demandeur seul — contrôlé dans echanges.gs) · (11/11/2026) action recupsReparer (rôle maintenance) · (01/11/2026) rôle `maintenance` (diagComplet, viderCacheConfig, sendCodes) · (27/10/2026) demi-journées de vacances VM/VA (CODES_DEMI_VAC) · (27/10/2026) champ ordreMc (colonne ORDRE_MC) · (24/10/2026) action journalAppliquerMaintenant (journal.gs) · (18/10/2026) rôle « paie » (code partagé des secrétaires de paie) + refus par défaut de tout rôle autre que admin/mar hors de sa liste blanche

/* ── (01/08/2026) MARQUEUR DE TEMPS GLOBAL — mesure, ne change rien ───────
   `_srv_ms` chronometre l'INTERIEUR de doGet. Or avant que doGet soit appele,
   Apps Script evalue toutes les constantes de premier niveau — dont TEST_YEAR,
   juste en dessous, qui ouvre le classeur et lit CONFIG. Ce temps etait compte
   comme « attente Google » alors qu'il est a NOUS.
   Ce marqueur permet a doGet de renvoyer `_glob_ms` = temps ecoule entre ici et
   l'entree dans doGet. Il ne mesure PAS la compilation du code (545 Ko), qui a
   lieu avant toute execution : pour celle-la, comparer avec la duree totale
   affichee dans le menu « Executions » d'Apps Script.
   Cout : un Date.now(). A retirer si le diagnostic conclut. */
const _T_GLOBAUX = Date.now();

// ── CONFIG ─────────────────────────────────────────────────────────────
const GITHUB_USER_INDISPOS = 'planningmedic';
const GITHUB_REPO_INDISPOS = 'planningmedic.github.io';
const TEST_YEAR = getActiveYear();

function getIndisposYear() {
  const data = _configRows_();   // memo de CONFIG (code.gs)
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === 'INDISPOS_ACTIVE') {
      const y = parseInt(String(data[r][1]).trim());
      if (!isNaN(y)) return y;
    }
  }
  return getActiveYear();
}

// (C3) MEDECINS_LIST supprimé — l'effectif vient de l'onglet MEDECINS.

/* ═════════ DIAGNOSTIC EN TROIS QUESTIONS + SENTINELLE (27/08/2026) ═════════
   Recul pris après trois incidents silencieux la même semaine : le dépôt juste
   mais le site servant l'ancien (événement Pages perdu), une donnée fausse dans
   PERIODES_VAC (Toussaint 2027), et le constat que les déclencheurs peuvent
   mourir sans laisser de trace. Le diagnostic devient : trois QUESTIONS
   (chapitres) au lieu de sections d'inventaire, des sondes de bout en bout,
   des battements de cœur, et une sentinelle quotidienne qui n'écrit QUE si ❌.
   Contrainte du responsable : rester loin sous la minute — chaque sonde réseau
   attrape ses erreurs et rend ⚠️ « injoignable » plutôt que de bloquer. */

function logAction(message) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName('LOGS');
    if (!sheet) {
      sheet = ss.insertSheet('LOGS');
      sheet.getRange(1, 1, 1, 2).setValues([['TIMESTAMP','MESSAGE']]);
      sheet.getRange(1, 1, 1, 2).setFontWeight('bold');
      sheet.setColumnWidth(1, 160);
      sheet.setColumnWidth(2, 400);
    }
    sheet.appendRow([new Date(), message]);
    if (sheet.getLastRow() > 501) sheet.deleteRows(2, sheet.getLastRow() - 501);
  } catch(e) {
    Logger.log('logAction error: ' + e.message);
  }
}

// ── JOURNAL DES CONNEXIONS (qui se connecte, quand, avec quel rôle) ────
/* (29/08/2026) Trois besoins, trois durées de vie — récit : docs/JOURNAL-Planning-Med.md §69 */
const CONNEXIONS_PLAFOND = 10000;    // ~3 mois de détail nominatif à 25 MAR
const STATS_ORIGINE      = '2026-09-04';  // présentation au service = jour zéro

// (C3) setupIndispos supprimé — remplacé par initYear / setupAnnee.

// ── FUSION DES DEUX PROPRIETAIRES DE INDISPOS_{Y} ────────────────────
// L'onglet porte DEUX familles de codes, avec un proprietaire net :
//    VAC / FORM             -> le comite (staff.html, staff vacances)
//    INDISPO / SOUHAIT / TP -> le MAR    (indispos.html)
// Avant le 30/07/2026, saveIndispos REECRIVAIT la ligne entiere avec ce
// qu'envoyait la page. Deux pertes silencieuses en decoulaient :
//  1) « Valider et verrouiller » du staff n'envoie QUE les VAC/FORM :
//     revalider apres la campagne effacait toutes les saisies des MARs ;
//  2) une page MAR ouverte AVANT la pose des vacances les effacait en
//     enregistrant plus tard (elle renvoyait sa photo perimee).
// Regle posee : chacun remplace INTEGRALEMENT ses propres cases — un
// retrait reste donc possible des deux cotes — et ne touche JAMAIS
// celles de l'autre. En cas de conflit sur une date, la case du comite
// gagne : c'est le verrou des vacances, cote SERVEUR et non navigateur.
const CODES_COMITE = new Set(['VAC', 'FORM']);
/* (27/10/2026) DEMI-JOURNÉES DE VACANCES. VM = vacances le matin, VA = vacances
   l'après-midi. Posées À LA MAIN par le responsable, dans INDISPOS_{Y} avant la
   génération puis dans GARDES_{Y} après : au staff vacances, la demi-journée
   n'est pas encore connue. Elles n'appartiennent donc à AUCUN écran — ni le MAR
   ni le staff ne peuvent les poser, les retirer ou les écraser en enregistrant
   (voir _fusionIndispos_). Effets : pas de garde ce jour-là NI la veille,
   absent du planning sur la seule demi-journée, 0,5 jour de vacances. */
const CODES_DEMI_VAC = new Set(['VM', 'VA']);
/* ═══ (POSE TP · 22/08/2026) LE CIRCUIT DE POSE DES TEMPS PARTIELS ═══════════
   Les TP se posent APRÈS la génération, dans ce qui reste. Trois familles de
   codes cohabitent désormais dans INDISPOS_{Y}, chacune avec son propriétaire :
     VAC / FORM        -> le comité   (staff vacances)
     INDISPO / SOUHAIT -> le MAR, pendant la campagne (indispos.html)
     TP / TPA          -> le MAR, via CE circuit, toute l'année
   TPA = « TP en attente » (jour jaune, sous réserve du comité). Il ne compte
   NI comme absence NI dans le quota : sinon la demande ferait elle-même
   baisser l'effectif, et deux demandes le même jour se bloqueraient. */

/* Republier le planning : le fichier que lisent les 23 est figé à la
   publication, écrire dans GARDES ne suffit pas. On ne réveille PAS le
   notifieur de changement de planning — la notification dédiée du circuit TP
   est plus précise, et deux messages pour un même événement se contredisent. */
/* (23/08/2026) REPUBLICATION DIFFÉRÉE — récit : docs/JOURNAL-Planning-Med.md §70 */
const TP_CLE_REPUBLIER = 'TP_ANNEES_A_REPUBLIER';

/* Qui porte le titre « Pr », qui releve du regime de souhaits garantis.
   Lu dans MEDECINS : colonne B = NOM, colonne P = souhait_plafond. Les MAR
   inactifs sont inclus — un nom affiche dans un planning passe doit rester
   correct. Miroir exact de _effectifTitres_ (miroir.gs) : une seule regle,
   deux lecteurs. Resultat memorise le temps d'une execution. */
var _EFFECTIF_TITRES_MEMO = null;
/* ═══ (25/12/2026) QUI, AU COMITÉ ? ═══
   Le code du comité est commun. Les pages admin et staff envoient `membre` : les initiales
   choisies à l'ouverture. Acceptées seulement si elles sont dans CONFIG / COMITE_MEMBRES
   (« AB, CD, … ») ; clé absente = aucune question, on note « comité » comme avant.
   Déclaratif : ça dit qui s'est annoncé, ce n'est pas un contrôle d'accès. */
function _comiteMembres_() {
  const d = _configRows_();
  for (let r = 1; r < d.length; r++) {
    if (String(d[r][0]).trim() !== 'COMITE_MEMBRES') continue;
    return String(d[r][1] == null ? '' : d[r][1]).toUpperCase().split(/[,;\s]+/)
      .filter(function (x, i, t) { return /^[A-Z]{2,4}$/.test(x) && t.indexOf(x) === i; });
  }
  return [];
}
function _comiteMembre_(v) {
  const m = String(v == null ? '' : v).trim().toUpperCase();
  if (!m) return '';
  try { return _comiteMembres_().indexOf(m) >= 0 ? m : ''; } catch (e) { return ''; }
}
/* La liste, au seul comité (champ absent pour tout autre code). */
function _comiteListePour_(user) {
  if (!user || user.role !== 'admin') return undefined;
  try { return _comiteMembres_(); } catch (e) { return []; }
}
/* L'auteur écrit dans TRACES pour un geste du comité. */
function _parComite_(membre) { return membre ? 'comité (' + membre + ')' : 'comité'; }

function checkCode(code) {
  /* CASSE IGNOREE (27/07/2026). Le code etait compare a l'identique : taper son
     code en minuscules donnait « Code incorrect », sans indice. Le piege etait
     invisible parce que les champs de saisie portent autocapitalize="characters" :
     le telephone corrigeait tout seul, PAS l'ordinateur. Meme code, accepte sur
     mobile et refuse sur PC — incomprehensible pour l'utilisateur.
     Sans risque de collision : generateCode() n'emet que des MAJUSCULES
     (ABCDEFGHJKLMNPQRSTUVWXYZ23456789) et resetCodeMar verifie deja l'unicite en
     majuscules. Deux codes ne peuvent donc pas differer par la seule casse.
     ⚠️ Si un code est un jour saisi A LA MAIN dans le classeur, il doit rester
     unique une fois mis en majuscules. */
  const _normCode = function (v) { return String(v == null ? '' : v).trim().toUpperCase(); };
  const codeN = _normCode(code);
  // Un code vide ne doit JAMAIS ouvrir de session : sans ce garde-fou, il
  // correspondrait a la cellule vide d'un MAR sans code.
  if (!codeN) return null;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let adminCode = null;   // AUCUN code par défaut : ADMIN_CODE doit exister dans CONFIG
  // Code PARTAGE du secretariat d'anesthesie (lecture seule). Meme regime que
  // ADMIN_CODE : aucun defaut, la cle doit exister dans CONFIG pour que le role vive.
  let secretariatCode = null;
  /* (18/10/2026) Code PARTAGE des secrétaires de PAIE (saisie Chronos). Autre
     groupe que le secrétariat d'anesthésie, autre code, autre périmètre : ce rôle
     voit les gardes et les vacances (G, G2, V) et RIEN d'autre. Même régime que
     les deux codes ci-dessus : aucun défaut, la clé CONFIG / PAIE_CODE doit exister. */
  let paieCode = null;
  /* (11/12/2026) Code PARTAGÉ des consultations des secteurs (consultations.html) : chaque
     secteur qui a du libéral pose lui-même ses consultations. Même régime : aucun défaut,
     la clé CONFIG / CONSULT_CODE doit exister ; périmètre verrouillé par CONSULT_ACTIONS. */
  let consultCode = null;
  /* (08/09/2026) Tuiles reservees — cle CONFIG / TUILES_PRIVEES. Lue ICI, dans
     la boucle qui parcourt deja CONFIG : aucune lecture supplementaire du
     classeur a chaque connexion. */
  let tuilesBrut = null;
  {
    const configData = _configRows_();   // memo de CONFIG (code.gs)
    for (let r = 1; r < configData.length; r++) {
      const _cle = String(configData[r][0]).trim();
      // Premiere occurrence gagnante pour chaque cle (comportement d'origine conserve :
      // le `break` initial faisait deja gagner la premiere ligne ADMIN_CODE).
      if (_cle === 'ADMIN_CODE'       && adminCode === null)       adminCode = String(configData[r][1]).trim();
      else if (_cle === 'SECRETARIAT_CODE' && secretariatCode === null) secretariatCode = String(configData[r][1]).trim();
      else if (_cle === 'PAIE_CODE'        && paieCode === null)        paieCode = String(configData[r][1]).trim();
      else if (_cle === 'CONSULT_CODE'     && consultCode === null)     consultCode = String(configData[r][1]).trim();
      else if (_cle === 'TUILES_PRIVEES'   && tuilesBrut === null)      tuilesBrut = String(configData[r][1]);
    }
  }
  if (adminCode && _normCode(adminCode) === codeN) return {role: 'admin', id: 'ADMIN'};
  // ROLE SECRETARIAT (Lot 5-bis). Code partage, donc perimetre verrouille par la
  // liste blanche SECRETARIAT_ACTIONS dans doGet — refus par defaut de tout le reste.
  // Aucune donnee nominative renvoyee ici (ni nom, ni RPPS, ni prenom).
  // `name` sert uniquement de libelle dans le journal CONNEXIONS (logConnexion lit
  // user.name) : le code etant partage, on ne peut pas savoir QUI s'est connecte.
  if (secretariatCode && _normCode(secretariatCode) === codeN) {
    return {role: 'secretariat', id: 'SECRETARIAT', name: 'Secrétariat', initials: 'SEC'};
  }
  // ROLE PAIE (18/10/2026). Code partage : perimetre verrouille par PAIE_ACTIONS.
  // Teste APRES le secretariat : si les deux codes etaient identiques, c'est le
  // role le plus restreint en motifs (secretariat) qui gagne — le guide du
  // fichier maitre demande de toute facon deux codes differents.
  if (paieCode && _normCode(paieCode) === codeN) {
    return {role: 'paie', id: 'PAIE', name: 'Secrétariat paie', initials: 'PAIE'};
  }
  // ROLE CONSULT (11/12/2026). Code partage des secteurs : perimetre verrouille par CONSULT_ACTIONS.
  if (consultCode && _normCode(consultCode) === codeN) {
    return {role: 'consult', id: 'CONSULT', name: 'Consultations des secteurs', initials: 'CONS'};
  }

  const sheet = ss.getSheetByName('MEDECINS');
  if (!sheet) return null;
  const data = _medecinsRows_();
  // Colonnes reperees par leur EN-TETE et non par un index fige : leur position peut
  // donc changer sans toucher au code.
  // ⚠️ Cela ne vaut QUE pour ces colonnes-ci. Toutes les autres lectures de MEDECINS
  // utilisent des index FIGES ([0] id, [1] nom, [2] initiales, [3] actif, [6] code,
  // [8] dect, [9..16] gardes). Consequence : une NOUVELLE colonne s'ajoute TOUJOURS
  // EN FIN d'onglet. Une insertion au milieu decale tout et rend les codes d'acces
  // inoperants -- constate en reel le 21/07/2026 (checkCode lisait la colonne voisine,
  // symptome : « code refuse » alors que le code est correct dans le classeur).
  const _colParTitre = function (titre) {
    if (!data.length) return -1;
    for (let c = 0; c < data[0].length; c++) {
      if (String(data[0][c]).trim().toUpperCase() === titre) return c;
    }
    return -1;
  };
  const colLib  = _colParTitre('LIBERAL');   // O/N : membre du groupement liberal
  const colRpps = _colParTitre('RPPS');      // n° RPPS, pre-remplissage des devis
  const colOrdre = _colParTitre('ORDRE_MC'); // (27/10/2026) n° Ordre des medecins de Monaco, devis
  // PRENOM : colonne DEDIEE, ajoutee en fin d'onglet. Surtout NE PAS mettre le prenom
  // dans la colonne NOM : celle-ci alimente le planning, le dashboard et l'export Excel,
  // ou un nom rallonge deborderait partout.
  const colPre  = _colParTitre('PRENOM');
  for (let r = 1; r < data.length; r++) {
    if (_normCode(data[r][COL_MED.CODE]) === codeN) {
      return {role:'mar', id:data[r][COL_MED.ID], name:data[r][COL_MED.NOM], initials:data[r][COL_MED.INITIALES],
              // (POSE TP · 22/08/2026) Quotité (col. E) : pilote l'éligibilité à la
              // tuile « Mes jours de temps partiel » et le quota annuel (CONFIG_CONGES).
              quotite: Number(data[r][COL_MED.QUOTITE]) || 100,
              liberal: colLib >= 0 && String(data[r][colLib]).trim().toUpperCase() === 'O',
              // DONNEE NOMINATIVE. Le RPPS vit UNIQUEMENT dans le classeur prive, jamais
              // dans le depot (public). Il n'est renvoye qu'au MAR identifie par SON code
              // personnel, et pour sa seule ligne : personne ne recoit le RPPS d'un autre.
              rpps: colRpps >= 0 ? String(data[r][colRpps] == null ? '' : data[r][colRpps]).trim() : '',
              // (27/10/2026) Meme regime que le RPPS : classeur prive, renvoye au seul MAR identifie.
              ordreMc: colOrdre >= 0 ? String(data[r][colOrdre] == null ? '' : data[r][colOrdre]).trim() : '',
              // DONNEE NOMINATIVE, meme regime que le RPPS : classeur prive uniquement,
              // renvoyee au seul MAR identifie par son propre code.
              prenom: colPre >= 0 ? String(data[r][colPre] == null ? '' : data[r][colPre]).trim() : '',
              /* (08/09/2026) Tuiles reservees. Ce champ existe AUSSI dans la cle
                 `acces` de la copie rapide (miroir.gs, meme format CONFIG). Les
                 DEUX chemins doivent le porter : sinon la tuile s'affiche quand
                 le relais repond et disparait des qu'il est en panne. */
              tuiles: _tuilesPriveesDe_(tuilesBrut, data[r][COL_MED.ID])};
    }
  }
  return null;
}

// ── JOURS FÉRIÉS ─────────────────────────────────────────────────────
// (C3) Définition unique : getJoursFeries() est global, défini dans code.gs.

// ── CALCUL PRIORITÉS VACANCES ─────────────────────────────────────────
// ── Cache PAR-EXÉCUTION des onglets partagés (process neuf à chaque requête →
// jamais de données périmées). Évite que getVacConfig relise GROUPES_VAC / PERIODES_VAC /
// INDISPOS / MEDECINS une fois PAR médecin (getConflitsAll boucle sur ~20 MARs).
var _VAC_SHARED = {};
/* (11/09/2026) QUOTA D'INDISPONIBILITÉS — récit : docs/JOURNAL-Planning-Med.md §71 */
/* (05/10/2026) 20 → 30 : mesuré sur le vrai générateur (3 tirages par réglage),
   le surplus tombe en semaine et ne change ni la couverture ni l'équité.
   (06/10/2026) 30 → 40, sous-quota week-end inchangé à 5. Mesure : vrai
   générateur, effectif réel, congés de la campagne simulée, pire cas (tout le
   monde vise les mêmes 12 week-ends), 10 tirages : 30/5 → 4 refus, 40/5 → 3,
   40/6 → 5, 40/7 → 9. Les 10 jours de plus tombent en semaine et ne changent
   rien ; c'est le nombre de week-ends qui casse. Écart à la cible : 1 partout. */
const QUOTA_INDISPO = 40;
/* (11/09/2026) SOUS-QUOTA WEEK-END — récit : docs/JOURNAL-Planning-Med.md §72 */
/* (05/10/2026) EN WEEK-ENDS, PLUS EN JOURS. Un week-end est « touché » dès qu'une
   indisponibilité tombe sur son vendredi, son samedi ou son dimanche ; 1, 2 ou 3
   jours posés comptent 1. Avant, bloquer un week-end entier (VSD) consommait 3 des
   8 jours : deux week-ends par an. Mesure : 5 week-ends VSD complets tiennent même
   quand tout le monde vise les mêmes 12 week-ends ; 6 cassent la génération dans
   2 tirages sur 3. Les jours posés comptent toujours dans QUOTA_INDISPO. */
const QUOTA_INDISPO_WE = 5;   // week-ends (vendredi, samedi, dimanche d'un même week-end = 1)

let _quotasCache = null;
// ── (RH-C) ACTIONS D'ÉCRITURE SÉRIALISÉES PAR VERROU ─────────────────
// Toute action de cette liste prend le verrou de script avant de s'exécuter :
// les écritures se font une par une, jamais entremêlées. Élimine les courses
// « lire-modifier-écrire » (écrasement de ligne d'indispos, don de garde
// dupliqué, suppression de la mauvaise ligne après décalage).
// EXCLUS volontairement :
//  - savePlanningOverride : verrou dédié déjà en place (même verrou de script
//    → exclusion mutuelle assurée avec deleteOverride et les autres écritures) ;
//  - savePlanningOverridesBatch : même verrou dédié (code.gs), mêmes garanties ;
//  - markVeille : écriture d'une cellule ciblée, lignes jamais supprimées ;
// INCLUS (routées par portail.gs mais écrivantes — le verrou est vérifié AVANT
// la délégation, par nom d'action) :
//  - declareLiberal : lire-modifier-écrire avec fusion sur LIBERAL_{Y} ;
//  - deleteLiberal  : supprime une ligne (décalage → ciblage par ID, pas par n° de ligne).
//  - genererCRH : aucune écriture de données ;
//  - sendCodes* / envoyerRecapIndispos : emails (lents, pas d'écriture à risque).
// NB : pas de releaseLock explicite — Google libère le verrou automatiquement
// à la fin de chaque exécution.
// (18/08/2026) _rangRole_ supprimé : le rang de tri vit dans le module partagé
// dispo_jour (partage/dispo_jour.js) — la copie locale n'avait plus d'appelant.

const WRITE_ACTIONS_LOCK = new Set([
  'addMedecinToGroupe', 'annulerAbsenceLongue', 'applyModification',
  'archiveYear', 'clearIndisposYear', 'cloturerAnnee', 'creerEchange', 'deleteOverride',
  'generateGardes', 'initYear', 'poserAbsenceLongue', 'publishPlanning', 'republierPlanning',
  'repondreEchange', 'annulerEchange', 'recupsReparer',
  'deplacerRecup',   // (07/12/2026) le MAR déplace sa récup de samedi : lit l'effectif puis écrit GARDES et LIENS_R
  'deposerBourse', 'prendreBourse', 'retirerBourse', 'declinerBourse',   // (27/11/2026) declinerBourse · (25/11/2026) bourse aux gardes : le premier qui prend l'obtient, sous verrou
  'saveAffectations', 'saveAffectationsMar', 'saveConfig', 'saveGroupes',
  'resetCodeMar',
  'saveIndispos', 'saveIndisposBatch', 'saveMedecin', 'savePeriodes', 'setActiveYear',
  'setDailyStatus', 'setFormationGarde', 'setIndisposYear', 'staffTermine',
  'declareLiberal', 'deleteLiberal',
  'importCpa',           // (26/11/2026) export CPA : remplace les jours importés
  'corrigerCpa',         // (13/12/2026) import CPA : vraie date opératoire d'un patient écarté (lire-modifier-écrire CPA_EXPORT)
  'poserSallesCpa',      // (09/12/2026) onglet Consultations : salles de CPA (lire-modifier-écrire CPA_SALLES)
  'poserConsultSecteur', // (11/12/2026) un secteur pose ses consultations (lit l'état, écrit placements, notes, salles, republie)
  'demanderArbitrage', 'fermerArbitrage',   // (13/12/2026) demandes d'arbitrage des secteurs (lire-modifier-écrire CONSULT_SECTEURS)
  'patientsLib',         // (26/11/2026) patients lib : ajouter, confier, reprendre, supprimer
  'libHorsSecteur',      // (30/12/2026) patients lib hors secteur : signaler, modifier, supprimer
  'savePlanningNotes',   // (19/11/2026) notes du planning : lire-modifier-écrire sur PLANNING_NOTES
  /* (27/11/2026) Trois écritures étaient restées hors de la liste, sans verrou propre :
     la décision du comité sur un jour de TP (écrit dans GARDES et republie), son envoi
     par lot, et l'application du plan du solveur. Une décision prise au même instant
     qu'une pose ou un échange se jugeait sur une lecture périmée. Le lot appelle
     désormais la décision directement (temps_partiel.gs) : un seul verrou, pris ici. */
  'deciderJourTp', 'deciderJourTpLot', 'solveurAppliquer',
]);

// (Lot 5-bis) PERIMETRE DU ROLE SECRETARIAT — liste blanche, REFUS PAR DEFAUT.
// Le code du secretariat est PARTAGE : son perimetre se definit ici, en un seul
// endroit, et JAMAIS par des gardes ajoutees action par action (audit du 24/07 :
// 10 actions d'Indispos.gs sont ouvertes a tout code valide, dont saveIndispos
// qui ECRIT, et getStatsLive qui renvoie des stats nominatives).
// ⚠️ NE JAMAIS y ajouter getPlanningJson ni getAffectationsJson : planning_{Y}.json
// contient le CODE D'ABSENCE BRUT de chaque MAR pour toute l'annee (code.gs : la
// valeur de GARDES_{Y} est recopiee dans `status`). Les y autoriser contournerait
// la regle « dates seules » de l'ecran Consultations a venir.
const SECRETARIAT_ACTIONS = new Set([
  'login',
  'getConsultAbsences',
  'getCreneauxEndo',     // (15/12/2026) prise de consultation d'endoscopie (prise-consultation.html) : lecture seule, absences en dates seules
]);

/* (18/10/2026) PERIMETRE DU ROLE PAIE — meme regle : liste blanche, refus par
   defaut. getPlanningPaie ne renvoie que G, G2 et V : jamais un autre motif
   d'absence. ⚠️ Comme pour le secretariat, NE JAMAIS y ajouter getPlanningJson
   ni getAffectationsJson (ils portent tous les codes bruts de l'annee). */
const PAIE_ACTIONS = new Set([
  'login',
  'getPlanningPaie',
]);

/* (11/12/2026) PERIMETRE DU ROLE CONSULT (code partage des secteurs, consultations.html) :
   lire ce qu'il faut pour le calcul du comite, poser les consultations de SON secteur
   (verifiees une a une par le serveur). Rien d'autre. */
const CONSULT_ACTIONS = new Set([
  'getConsultSecteur',
  'poserConsultSecteur',
  'demanderArbitrage',   // (13/12/2026) un secteur bloqué demande au comité
]);

/* (18/10/2026) Liste blanche de chaque role a code PARTAGE. Le routeur refuse
   tout role qui n'est ni 'admin' ni 'mar' et n'a pas de ligne ici : un role
   ajoute demain dans checkCode sans sa liste est ferme, pas grand ouvert.
   Avant : le refus etait ecrit pour le seul nom 'secretariat' — un nouveau role
   oublie aurait atteint toutes les actions « tout code valide », dont creerEchange. */
function _listeBlancheRole_(role) {
  if (role === 'secretariat') return SECRETARIAT_ACTIONS;
  if (role === 'paie') return PAIE_ACTIONS;
  if (role === 'consult') return CONSULT_ACTIONS;
  return null;
}

/* ═══ LA TABLE DES ACTIONS (15/09/2026, chantier 9 — étape 2) ═══
   Une ligne par action : son nom, qui a le droit, quelle fonction. Avant : 64
   « if (action === …) » de 2 700 lignes dans lesquels le contrôle de rôle se
   perdait. Le corps des actions vit dans les fichiers métier (_act_<nom>), le
   contrôle de rôle est resté DANS chaque corps, inchangé ; « role » ci-dessous
   le DÉCLARE, et banc_contrat_routeur.js vérifie que la déclaration et le corps
   disent la même chose. Rôles : admin (refus sec hors comité) · mar seulement ·
   tout code valide (tout code authentifié ; le secrétariat n'accède qu'aux
   SECRETARIAT_ACTIONS) · conditionnel (le rôle décide du périmètre à l'intérieur) ·
   maintenance (01/11/2026 : seul un MAR qui a la tuile cachée `maintenance` —
   _droitMaintenance_, equipe.gs ; le code comité ne suffit pas).
   Les tables sont construites AU PREMIER APPEL, pas au chargement : les fonctions
   _act_… vivent dans d'autres fichiers, et Apps Script charge les fichiers dans un
   ordre qu'il ne garantit pas (piège déjà rencontré avec ARCHIVE_DRIVE_ID). */
let _ACTIONS_MEMO_ = null;
function _actions_() {
  if (_ACTIONS_MEMO_) return _ACTIONS_MEMO_;
  const SANS_CODE = {   // servies AVANT checkCode : des listes d'années, rien de nominatif
    "getActiveYear"               : { role: 'sans code'         , fn: _act_getActiveYear },
    "getAnneesDisponibles"        : { role: 'sans code'         , fn: _act_getAnneesDisponibles },
  };
  const AVEC_CODE = {
    "viderCacheConfig"            : { role: 'maintenance'       , fn: _act_viderCacheConfig },   // equipe.gs
    "paieModeEmploi"              : { role: 'maintenance'       , fn: _act_paieModeEmploi },   // equipe.gs (26/11/2026) mail mode d'emploi aux secrétaires
    "envoyerNotif"                : { role: 'maintenance'       , fn: _act_envoyerNotif },   // equipe.gs (07/12/2026) notification libre (bannière + cloche)
    "miroirSyncMaintenant"        : { role: 'maintenance'       , fn: _act_miroirSyncMaintenant },   // equipe.gs (18/11/2026)
    "republierPlanning"           : { role: 'maintenance'       , fn: _act_republierPlanning },   // equipe.gs (25/11/2026) republier le planning depuis la page Maintenance
    "getStatus"                   : { role: 'tout code valide'  , fn: _act_getStatus },   // equipe.gs
    "getStatsLive"                : { role: 'tout code valide'  , fn: _act_getStatsLive },   // gardes.gs
    "login"                       : { role: 'tout code valide'  , fn: _act_login },   // equipe.gs
    "comiteAnnonce"               : { role: 'admin'             , fn: _act_comiteAnnonce },   // equipe.gs (01/01/2027) initiales du comité dans CONNEXIONS
    "getReliquats"                : { role: 'admin'             , fn: _act_getReliquats },   // gardes.gs
    "getPointsVerif"              : { role: 'admin'             , fn: _act_getPointsVerif },   // gardes.gs (17/11/2026)
    "marquerPrevenu"              : { role: 'admin'             , fn: _act_marquerPrevenu },   // gardes.gs (17/11/2026)
    "getNoelAnEligibles"          : { role: 'tout code valide'  , fn: _act_getNoelAnEligibles },   // gardes.gs
    "getIndispos"                 : { role: 'conditionnel'      , fn: _act_getIndispos },   // indisponibilites.gs
    "deciderJourTpLot"            : { role: 'admin'             , fn: _act_deciderJourTpLot },   // temps_partiel.gs
    "deciderJourTp"               : { role: 'admin'                    , fn: _act_deciderJourTp },   // temps_partiel.gs
    "getPoseTp"                   : { role: 'conditionnel'             , fn: _act_getPoseTp },   // temps_partiel.gs
    "saveIndispos"                : { role: 'conditionnel'      , fn: _act_saveIndispos },   // indisponibilites.gs
    "saveIndisposBatch"           : { role: 'admin'             , fn: _act_saveIndisposBatch },   // indisponibilites.gs
    "getAllIndispos"              : { role: 'admin'             , fn: _act_getAllIndispos },   // indisponibilites.gs
    "applyModification"           : { role: 'admin'             , fn: _act_applyModification },   // gardes.gs
    "creerEchange"                : { role: 'tout code valide'  , fn: _act_creerEchange },   // equipe.gs
    "repondreEchange"             : { role: 'tout code valide'  , fn: _act_repondreEchange },   // equipe.gs
    "annulerEchange"              : { role: 'tout code valide'  , fn: _act_annulerEchange },   // equipe.gs (11/11/2026)
    "pousserEchanges"             : { role: 'tout code valide'  , fn: _act_pousserEchanges },   // equipe.gs (08/12/2026) copie des échanges demandée par la page après un geste
    "deposerBourse"               : { role: 'tout code valide'  , fn: _act_deposerBourse },   // equipe.gs (25/11/2026) bourse aux gardes
    "prendreBourse"               : { role: 'tout code valide'  , fn: _act_prendreBourse },   // equipe.gs (25/11/2026)
    "retirerBourse"               : { role: 'tout code valide'  , fn: _act_retirerBourse },   // equipe.gs (25/11/2026)
    "declinerBourse"              : { role: 'tout code valide'  , fn: _act_declinerBourse },   // equipe.gs (27/11/2026) offre réservée déclinée
    "getStats"                    : { role: 'admin'             , fn: _act_getStats },   // gardes.gs
    "generateGardes"              : { role: 'admin'             , fn: _act_generateGardes },   // gardes.gs
    "getGardes"                   : { role: 'admin'             , fn: _act_getGardes },   // gardes.gs
    "getJoursFeries"              : { role: 'admin'             , fn: _act_getJoursFeries },   // indisponibilites.gs
    "getOrdreVacances"            : { role: 'mar seulement'     , fn: _act_getOrdreVacances },   // indisponibilites.gs
    "getRecapPdf"                 : { role: 'mar seulement'     , fn: _act_getRecapPdf },
    "deplacerRecup"               : { role: 'mar seulement'     , fn: _act_deplacerRecup },   // echanges.gs (07/12/2026) le MAR déplace sa récup de samedi   // indisponibilites.gs (25/11/2026) PDF du récapitulatif
    "getVacConfig"                : { role: 'tout code valide'  , fn: _act_getVacConfig },   // indisponibilites.gs
    "setActiveYear"               : { role: 'maintenance'       , fn: _act_setActiveYear },   // Indispos.gs (15/11/2026) page Maintenance seulement
    "initYear"                    : { role: 'admin'             , fn: _act_initYear },   // Indispos.gs
    "publishPlanning"             : { role: 'admin'             , fn: _act_publishPlanning },   // gardes.gs
    "getVacValidation"            : { role: 'admin'             , fn: _act_getVacValidation },   // indisponibilites.gs
    "getOverrides"                : { role: 'admin'             , fn: _act_getOverrides },   // gardes.gs
    "deleteOverride"              : { role: 'admin'             , fn: _act_deleteOverride },   // gardes.gs
    "getAdminBootstrap"           : { role: 'admin'             , fn: _act_getAdminBootstrap },   // equipe.gs
    "getMedecins"                 : { role: 'conditionnel'      , fn: _act_getMedecins },   // equipe.gs
    "saveMedecin"                 : { role: 'admin'             , fn: _act_saveMedecin },   // equipe.gs
    "getAffectations"             : { role: 'admin'             , fn: _act_getAffectations },   // gardes.gs
    "saveAffectations"            : { role: 'admin'             , fn: _act_saveAffectations },   // gardes.gs
    "getVacancesConfig"           : { role: 'admin'             , fn: _act_getVacancesConfig },   // indisponibilites.gs
    "savePeriodes"                : { role: 'admin'             , fn: _act_savePeriodes },   // indisponibilites.gs
    "saveGroupes"                 : { role: 'admin'             , fn: _act_saveGroupes },   // indisponibilites.gs
    "saveConfig"                  : { role: 'admin'             , fn: _act_saveConfig },   // equipe.gs
    "sendCodes"                   : { role: 'maintenance'       , fn: _act_sendCodes },   // equipe.gs
    "mailNonLus"                  : { role: 'admin'             , fn: _act_mailNonLus },   // equipe.gs
    "mailListe"                   : { role: 'admin'             , fn: _act_mailListe },   // equipe.gs
    "mailMessage"                 : { role: 'admin'             , fn: _act_mailMessage },   // equipe.gs
    "diagComplet"                 : { role: 'maintenance'       , fn: _act_diagComplet },   // diagnostic.gs
    "solveurLancer"               : { role: 'maintenance'       , fn: _act_solveurLancer },   // solveur.gs (18/11/2026) solveur exact : lancer le calcul
    "solveurEtat"                 : { role: 'maintenance'       , fn: _act_solveurEtat },   // solveur.gs (18/11/2026) solveur exact : état du calcul
    "solveurAppliquer"            : { role: 'maintenance'       , fn: _act_solveurAppliquer },   // solveur.gs (18/11/2026) solveur exact : essai à blanc ou application
    "solveurRecaps"               : { role: 'maintenance'       , fn: _act_solveurRecaps },   // solveur.gs (27/11/2026) solveur exact : récapitulatifs « Vos gardes » depuis la page Maintenance
    "recupsReparer"               : { role: 'maintenance'       , fn: _act_recupsReparer },   // gardes.gs (11/11/2026) récupérations de samedi : aperçu puis réparation
    "archiveYear"                 : { role: 'maintenance'       , fn: _act_archiveYear },   // Indispos.gs → cloturerAnnee_ (setup_annee.gs)
    "cloturerAnnee"               : { role: 'maintenance'       , fn: _act_cloturerAnnee },   // Indispos.gs (15/11/2026) clôture complète en un appel
    "clotureVerifier"             : { role: 'maintenance'       , fn: _act_clotureVerifier },   // Indispos.gs (15/11/2026) répétition à blanc
    "saveAffectationsMar"         : { role: 'admin'             , fn: _act_saveAffectationsMar },   // gardes.gs
    "addMedecinToGroupe"          : { role: 'admin'             , fn: _act_addMedecinToGroupe },   // equipe.gs
    "resetCodeMar"                : { role: 'admin'             , fn: _act_resetCodeMar },   // equipe.gs
    "sendCodesMar"                : { role: 'conditionnel'      , fn: _act_sendCodesMar },   // equipe.gs
    "getConflitsAll"              : { role: 'admin'             , fn: _act_getConflitsAll },   // indisponibilites.gs
    "envoyerRecapIndispos"        : { role: 'admin'             , fn: _act_envoyerRecapIndispos },   // indisponibilites.gs
    "setIndisposYear"             : { role: 'admin'             , fn: _act_setIndisposYear },   // indisponibilites.gs
    "staffTermine"                : { role: 'admin'             , fn: _act_staffTermine },   // indisponibilites.gs (09/12/2026) le staff vacances est tenu : les temps partiels s'ouvrent
    "clearIndisposYear"           : { role: 'maintenance'       , fn: _act_clearIndisposYear },   // indisponibilites.gs (15/11/2026) page Maintenance seulement
    "savePlanningOverride"        : { role: 'admin'             , fn: _act_savePlanningOverride },   // gardes.gs
    "savePlanningOverridesBatch"  : { role: 'admin'             , fn: _act_savePlanningOverridesBatch },   // gardes.gs
    "savePlanningNotes"           : { role: 'admin'             , fn: _act_savePlanningNotes },   // gardes.gs (19/11/2026) interne en réa + infos du jour
    "getPanneauSemaine"           : { role: 'admin'             , fn: _act_getPanneauSemaine },   // gardes.gs
    "getMARsDispoJour"            : { role: 'admin'             , fn: _act_getMARsDispoJour },   // gardes.gs
    "setDailyStatus"              : { role: 'admin'             , fn: _act_setDailyStatus },   // gardes.gs
    "setFormationGarde"           : { role: 'admin'             , fn: _act_setFormationGarde },   // gardes.gs (12/12/2026) formation la journée, 18 h ou garde gardés
    "poserAbsenceLongue"          : { role: 'admin'             , fn: _act_poserAbsenceLongue },   // indisponibilites.gs
    "getAbsencesLongues"          : { role: 'admin'             , fn: _act_getAbsencesLongues },   // indisponibilites.gs
    "annulerAbsenceLongue"        : { role: 'admin'             , fn: _act_annulerAbsenceLongue },   // indisponibilites.gs
    "getConsultAbsences"          : { role: 'conditionnel'      , fn: _act_getConsultAbsences },   // indisponibilites.gs
    "getPilotageConsult"          : { role: 'admin'             , fn: _act_getPilotageConsult },   // indisponibilites.gs (09/12/2026) onglet Consultations : patients lib à venir, groupement, rangs 30 % (lecture)
    "poserSallesCpa"              : { role: 'admin'             , fn: _act_poserSallesCpa },
    "getCreneauxEndo"             : { role: 'tout code valide'  , fn: _act_getCreneauxEndo },   // indisponibilites.gs (15/12/2026) prise-consultation.html : consultations d'endo pour le secrétariat
    "getConsultSecteur"           : { role: 'conditionnel'      , fn: _act_getConsultSecteur },   // indisponibilites.gs (11/12/2026) consultations.html : lecture pour le calcul du secteur (code partagé « consult »)
    "poserConsultSecteur"         : { role: 'conditionnel'      , fn: _act_poserConsultSecteur },
    "demanderArbitrage"           : { role: 'conditionnel'      , fn: _act_demanderArbitrage },   // indisponibilites.gs (13/12/2026) consultations.html : un secteur bloqué demande au comité (code partagé « consult »)
    "fermerArbitrage"             : { role: 'admin'             , fn: _act_fermerArbitrage },   // indisponibilites.gs (13/12/2026) onglet Consultations : le comité clôt une demande d'arbitrage   // indisponibilites.gs (11/12/2026) consultations.html : un secteur pose ses consultations (sous verrou, revérifiées, publiées)   // indisponibilites.gs (09/12/2026) onglet Consultations : salle de CPA choisie pour le MAR (CPA_SALLES)
    "importCpa"                   : { role: 'maintenance'       , fn: _act_importCpa },   // indisponibilites.gs (26/11/2026) export CPA de la semaine (patients lib)
    "corrigerCpa"                 : { role: 'maintenance'       , fn: _act_corrigerCpa },   // indisponibilites.gs (13/12/2026) vraie date opératoire d'un patient écarté
    "patientsLib"                 : { role: 'mar seulement'     , fn: _act_patientsLib },   // indisponibilites.gs (26/11/2026) patients lib d'une consultation (droit patlib)
    "libHorsSecteur"              : { role: 'mar seulement'     , fn: _act_libHorsSecteur },   // indisponibilites.gs (30/12/2026) patients lib hors secteur, signalés au comité
    "getPlanningJson"             : { role: 'tout code valide'  , fn: _act_getPlanningJson },   // gardes.gs
    "getAffectationsJson"         : { role: 'tout code valide'  , fn: _act_getAffectationsJson },   // gardes.gs
    "getPlanningPaie"             : { role: 'conditionnel'      , fn: _act_getPlanningPaie },   // gardes.gs (18/10/2026) vue paie
    "journalAppliquerMaintenant"  : { role: 'admin'             , fn: _act_journalAppliquerMaintenant },   // Indispos.gs → journal.gs (24/10/2026) application immédiate après dépôt
  };
  _ACTIONS_MEMO_ = { sansCode: SANS_CODE, avecCode: AVEC_CODE };
  return _ACTIONS_MEMO_;
}

function _routeRequete_(e) {
  try {
    const payload = JSON.parse(e.parameter.payload || '{}');
    const action = payload.action;
    const code = payload.code;

    /* (15/09/2026) Les deux actions sans code : la table SANS_CODE. */
    if (_actions_().sansCode[action]) return _actions_().sansCode[action].fn({ e, payload, action, code, user: null });
    const user = checkCode(code);
    if (!user) {
      /* (01/08/2026) DEUX CAUSES, DEUX MESSAGES — récit : docs/JOURNAL-Planning-Med.md §73 */
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        error: String(code == null ? '' : code).trim()
               ? 'Code invalide'
               : 'Code absent de la requête'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    /* (25/12/2026) Comité : les initiales annoncées par la page, si elles sont dans la liste.
       L'id suit : les lignes « comité (id) » déjà écrites partout disent alors qui. */
    if (user.role === 'admin' && typeof _comiteMembre_ === 'function') {
      const _qui = _comiteMembre_(payload.membre);
      if (_qui) { user.membre = _qui; user.id = _qui; }
    }
    // (Lot 5-bis) REFUS PAR DEFAUT du role secretariat. Place ICI, juste apres
    // checkCode et AVANT le verrou d'ecriture et tout traitement d'action : rien
    // ne peut etre atteint qui ne figure pas dans SECRETARIAT_ACTIONS.
    // (18/10/2026) Generalise a tout role autre que admin / mar : liste blanche
    // du role (_listeBlancheRole_), et refus si le role n'en a pas.
    if (user.role !== 'admin' && user.role !== 'mar') {
      const _liste = _listeBlancheRole_(user.role);
      if (!_liste || !_liste.has(action)) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false, error: 'Action non autorisée pour ce code'
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
    // (RH-C) Verrou d'écriture global : sérialise les actions qui modifient
    // les données. Les lectures ne prennent jamais le verrou (dashboard fluide).
    /* (01/08/2026) TOUTE ECRITURE VIDE LE CACHE DE CONFIGURATION — récit : docs/JOURNAL-Planning-Med.md §74 */
    if (WRITE_ACTIONS_LOCK.has(action)) {
      /* (31/08/2026) COMPTEUR D'USAGE — récit : docs/JOURNAL-Planning-Med.md §75 */
      try { _statsActionIncr_(SpreadsheetApp.getActiveSpreadsheet(), user.role, action); } catch (e) {}
      try { viderCacheConfig(); } catch (e) {}
      const _wl = LockService.getScriptLock();
      _ECRITURE_SOUS_VERROU_ = true;   // (29/11/2026) doGet videra les écritures avant la fin de l'exécution
      if (!_wl.tryLock(20000)) {
        return ContentService.createTextOutput(JSON.stringify({ success: false,
          error: 'Une autre opération d\'écriture est en cours — réessayez dans quelques secondes.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    /* (15/09/2026) Toute action connue : sa fonction, avec la requête. Le contrôle
       de rôle est dans le corps de chaque action, comme avant. */
    /* (03/12/2026) TRAÇABILITÉ : l'état d'avant est lu, l'action s'exécute, puis UNE ligne
       part dans TRACES si elle a réussi (_tracerCentral_, gardes.gs — jamais bloquant). */
    if (_actions_().avecCode[action]) {
      const _avant = (typeof _traceAvant_ === 'function') ? _traceAvant_(action, payload) : null;
      const _out = _actions_().avecCode[action].fn({ e, payload, action, code, user });
      if (typeof _tracerCentral_ === 'function') _tracerCentral_(action, payload, user, _out, _avant);
      return _out;
    }

    // ── PORTAIL (index.html) : délégation au routeur de portail.gs ──
    // Auth déjà faite plus haut (checkCode) → toute action portail est code-gated.
    if (typeof portailRoute === 'function') {
      const _rp = portailRoute(action, payload, user);
      if (_rp && typeof _tracerCentral_ === 'function') _tracerCentral_(action, payload, user, _rp, null);
      if (_rp) return _rp;
    }

    return ContentService.createTextOutput(JSON.stringify({success:false, error:'Action inconnue'}))
      .setMimeType(ContentService.MimeType.JSON);

  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({success:false, error:err.message}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ── HELPERS INTERNES ─────────────────────────────────────────────────
function _deny() {
  return ContentService.createTextOutput(JSON.stringify({success:false, error:'Accès refusé'}))
    .setMimeType(ContentService.MimeType.JSON);
}
function _error(msg) {
  return ContentService.createTextOutput(JSON.stringify({success:false, error:msg}))
    .setMimeType(ContentService.MimeType.JSON);
}
// Normalise une valeur de cellule (texte OU objet Date) en 'yyyy-MM-dd' — évite la coercition date de Sheets.
// _isoDate : DEFINITION UNIQUE dans portail.gs (espace de noms commun Apps Script).
// Le doublon qui vivait ici a ete supprime le 29/07/2026 : les deux versions
// divergeaient et l'ordre des fichiers du projet decidait silencieusement
// laquelle tournait. La version conservee (portail.gs) est la plus stricte.

/* (29/11/2026 — vu en réel le 20/11) Le verrou d'écriture se libère à la fin de
   l'exécution, et rien ne garantissait que les dernières écritures soient déjà
   parties dans le classeur à cet instant : la requête suivante, qui attendait le
   verrou, pouvait relire l'état d'avant (une demande encore « en attente » alors
   qu'elle venait d'être acceptée). On vide les écritures ici, avant de rendre la main. */
var _ECRITURE_SOUS_VERROU_ = false;
/* (08/12/2026) LE VERROU D'ÉCRITURE NE SE REND PLUS EN COURS D'ACTION. Le routeur prend le
   verrou du script pour toute écriture et le garde jusqu'à la fin de l'exécution. Mais
   plusieurs fonctions appelées PENDANT une action prennent ce même verrou pour leur petite
   section (note de poussée, republication différée, réouverture d'un jour, retrait de
   placements) puis le rendaient : c'est le même verrou, donc toute la suite de l'action
   tournait sans protection. Une notification suffisait (elle note la cloche) : pose qui
   déplace la récup d'un collègue — le jour posé s'écrivait après ; échange accepté — les
   récups de samedi se replaçaient après. Deux gestes dans la même seconde sur le même jour
   pouvaient passer tous les deux. Ces fonctions rendent désormais le verrou par ici : rien
   n'est rendu tant qu'une écriture du routeur est en cours. Hors routeur (tâches
   programmées), le drapeau est faux et le verrou se rend comme avant. */
function _rendreVerrou_(verrou) {
  if (_ECRITURE_SOUS_VERROU_) return false;
  try { if (verrou) verrou.releaseLock(); } catch (e) {}
  return true;
}
function doGet(e) {
  const _t0 = Date.now();
  const out = _routeRequete_(e);
  if (_ECRITURE_SOUS_VERROU_) { try { SpreadsheetApp.flush(); } catch (_f) {} }
  // (03/08/2026, miroir) Après une ÉCRITURE réussie, déposer les données à
  // jour au miroir Cloudflare (miroir.gs). Coût nul pour les lectures (un
  // simple lookup) ; jamais bloquant : une panne du miroir n'affecte
  // aucune réponse du portail.
  try { miroirApresRequete_(e, out.getContent()); } catch (_m) {}
  return _ajouterDureeServeur_(out, _t0);
}
function _ajouterDureeServeur_(out, t0) {
  try {
    /* (01/08/2026) INSERTION PAR TEXTE, PLUS PAR ANALYSE COMPLETE — récit : docs/JOURNAL-Planning-Med.md §76 */
    const txt = out.getContent();
    if (!txt || txt.charAt(0) !== '{') return out;
    let _g = null;
    try { _g = t0 - _T_GLOBAUX; } catch (e) { _g = null; }
    const _champs = '"_srv_ms":' + (Date.now() - t0)
                  + (_g === null ? '' : ',"_glob_ms":' + _g);
    if (txt.charAt(1) === '"') {
      return ContentService.createTextOutput('{' + _champs + ',' + txt.slice(1))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (txt.length > 400000) return out;          // repli : ancienne voie
    const o = JSON.parse(txt);
    o._srv_ms = Date.now() - t0;
    if (_g !== null) o._glob_ms = _g;
    return ContentService.createTextOutput(JSON.stringify(o))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return out;   // au moindre doute, la reponse d'origine part telle quelle
  }
}

function doPost(e) {
  // Réutiliser doGet en reconstituant e.parameter
  try {
    const payload = JSON.parse(e.postData.contents);
    return doGet({parameter: {payload: JSON.stringify(payload)}});
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({success:false, error:err.message}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
/* ═══ ACTIONS RESTÉES ICI : l'année (setActiveYear, initYear, archiveYear) et les deux listes sans code ═══ */

/* ── action "journalAppliquerMaintenant" (24/10/2026) ──
   Corps de l'action dans journal.gs (journalAppliquer). Appelée par admin.html juste après un dépôt au journal, sans attendre la
   réponse. Hors WRITE_ACTIONS_LOCK : comme le déclencheur, l'applicateur
   prend son propre verrou de document, et la note miroir prend le verrou de
   script (les prendre tous deux ici bloquerait la note). Une requête de page
   ne compte pas dans les 90 min/jour de tâches de fond. */
function _act_journalAppliquerMaintenant(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const n = journalAppliquer({ direct: true, cles: payload && payload.cles });   // (08/12/2026) noms des fiches déposées par la page
  return ContentService.createTextOutput(JSON.stringify({
    success: true, appliquees: n
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getActiveYear" ── */
function _act_getActiveYear(R) {
  const { e, payload, action, code, user } = R;
  return ContentService.createTextOutput(JSON.stringify({
    success: true, year: TEST_YEAR
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getAnneesDisponibles" ── */
/* (03/08/2026) Quelles annees sont consultables ? — récit : docs/JOURNAL-Planning-Med.md §77 */
function _act_getAnneesDisponibles(R) {
  const { e, payload, action, code, user } = R;
  const vues = {};
  const scan = (classeur, archivee) => {
    try {
      classeur.getSheets().forEach(sh => {
        const m = sh.getName().match(/^GARDES_(\d{4})$/);
        if (!m) return;
        const y = Number(m[1]);
        if (vues[y] === undefined) vues[y] = archivee;
      });
    } catch (e) { /* classeur inaccessible : on garde ce qu'on a */ }
  };
  scan(SpreadsheetApp.getActiveSpreadsheet(), false);
  try { scan(SpreadsheetApp.openById(ARCHIVE_SS_ID), true); } catch (e) {}
  const annees = Object.keys(vues).map(Number).sort()
    .map(y => ({ annee: y, archivee: vues[y] }));
  return ContentService.createTextOutput(JSON.stringify({
    success: true, active: TEST_YEAR, annees
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "setActiveYear" ── */
/* (15/11/2026) La case est écrite PUIS RELUE (_clotureEcrireAnnee_) : une ligne
   ANNEE_ACTIVE absente répondait « succès » sans rien écrire, et le portail se
   repliait en silence sur 2026. */
function _act_setActiveYear(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // (15/11/2026) page Maintenance seulement : le code comité est refusé
  const newYear = Number(payload.year);
  if (!newYear || newYear < 2026) return _error('Année invalide');
  try { _clotureEcrireAnnee_(newYear); }
  catch (err) { return _error(`Année active non modifiée : ${err.message}`); }
  logAction(`setActiveYear → ${newYear}`);
  return ContentService.createTextOutput(JSON.stringify({success:true, year:newYear}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "initYear" ── */
function _act_initYear(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  if (!_droitResponsable_(payload)) return _error(MSG_RESPONSABLE_);
  const newYear = Number(payload.year);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let indSheet = ss.getSheetByName(`INDISPOS_${newYear}`);
  if (indSheet) return _error(`INDISPOS_${newYear} existe déjà`);
  // ── Effectif = onglet MEDECINS (actifs), source unique (plus de MEDECINS_LIST en dur) ──
  const medSheetSrc = ss.getSheetByName('MEDECINS');
  const actifsIds = [];
  if (medSheetSrc) {
    const medSrcData = _medecinsRows_();
    for (let r = 1; r < medSrcData.length; r++) {
      const id = String(medSrcData[r][COL_MED.ID]).trim();
      const actif = String(medSrcData[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O';
      if (id && actif) actifsIds.push(id);
    }
  }
  if (!actifsIds.length) return _error('Aucun MAR actif dans MEDECINS — vérifiez la colonne ACTIF (O/N)');
  indSheet = ss.insertSheet(`INDISPOS_${newYear}`);

  const jan1 = new Date(newYear, 0, 1);
  const dow1 = jan1.getDay();
  const offset = dow1 === 1 ? 7 : dow1 === 0 ? 1 : 8 - dow1;
  const startDate = new Date(newYear, 0, 1 + offset);
  const jan1Next = new Date(newYear + 1, 0, 1);
  const dow1Next = jan1Next.getDay();
  const offsetNext = dow1Next === 1 ? 7 : dow1Next === 0 ? 1 : 8 - dow1Next;
  const endDate = new Date(newYear + 1, 0, offsetNext);
  const days = [];
  const dLoop = new Date(startDate);
  while (dLoop <= endDate) { days.push(new Date(dLoop)); dLoop.setDate(dLoop.getDate() + 1); }

  const ROUGE = '#C0392B', GRIS_WE = '#CFD8DC', BLANC = '#FFFFFF';
  const JOURS_ABR = ['D','L','M','M','J','V','S'];
  const nCols = days.length + 1;
  indSheet.setFrozenRows(3);

  const row1 = ['MÉDECIN']; days.forEach(() => row1.push(''));
  indSheet.getRange(1, 1, 1, nCols).setValues([row1]);
  indSheet.getRange(1, 1).setFontWeight('bold').setBackground(ROUGE).setFontColor(BLANC);

  // (UX) En-têtes de mois par tranches hebdomadaires : le mois reste visible
  // à toute position de scroll (helper partagé ecrireEntetesMois, code.gs).
  ecrireEntetesMois(indSheet, days.map(d => ({ month: d.getMonth() + 1, dow: d.getDay() })));

  const row2 = ['JOUR']; days.forEach(d => row2.push(JOURS_ABR[d.getDay()]));
  indSheet.getRange(2, 1, 1, nCols).setValues([row2]);
  indSheet.getRange(2, 1).setFontWeight('bold').setBackground(ROUGE).setFontColor(BLANC);

  const row3 = ['N°']; days.forEach(d => row3.push(d.getDate()));
  indSheet.getRange(3, 1, 1, nCols).setValues([row3]);
  indSheet.getRange(3, 1).setFontWeight('bold').setBackground(ROUGE).setFontColor(BLANC);

  const medRows = actifsIds.map(id => [id, ...Array(days.length).fill('')]);
  indSheet.getRange(4, 1, medRows.length, nCols).setValues(medRows);

  // ── Report des absences longues (CL) chevauchant cette année (registre ABSENCES_LONGUES) ──
  try {
    const absSheet = ss.getSheetByName('ABSENCES_LONGUES');
    if (absSheet && days.length) {
      const adata = absSheet.getDataRange().getValues();
      const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      const planStart = fmt(days[0]), planEnd = fmt(days[days.length - 1]);
      const rowOf = {}; actifsIds.forEach((id, i) => { rowOf[String(id).trim().toUpperCase()] = 4 + i; });
      for (let r = 1; r < adata.length; r++) {
        const id = String(adata[r][0]).trim().toUpperCase();
        const a  = _isoDate(adata[r][1]), b = _isoDate(adata[r][2]);
        if (!id || !a || !b || !(id in rowOf)) continue;
        if (b < planStart || a > planEnd) continue;     // ne chevauche pas l'année planning
        days.forEach((day, i) => { const ds = fmt(day); if (ds >= a && ds <= b) indSheet.getRange(rowOf[id], i + 2).setValue('CL'); });
      }
    }
  } catch(e) {}

  /* (27/11/2026) Les jours de janvier posés pendant l'année précédente, en
     attente dans JANVIER_SUIVANT, rejoignent la grille (puis quittent l'onglet). */
  let janvierSuivantCopies = 0;
  try {
    const fmtJ = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const colDe = {}; days.forEach((day, i) => { colDe[fmtJ(day)] = i + 2; });
    const ligneDe = {}; actifsIds.forEach((id, i) => { ligneDe[String(id).trim().toUpperCase()] = 4 + i; });
    janvierSuivantCopies = _janvierSuivantTransferer_(newYear, function (id, ds, codeInd) {
      const l = ligneDe[String(id).trim().toUpperCase()], c = colDe[ds];
      if (!l || !c) return false;
      indSheet.getRange(l, c).setValue(codeInd);
      return true;
    });
  } catch (eJs) { try { Logger.log('janvier suivant : ' + eJs.message); } catch (e2) {} }
  const jfY = getJoursFeries(newYear);
  const jfYn = getJoursFeries(newYear + 1);
  days.forEach((day, i) => {
    const col = i + 2, isWE = day.getDay() === 0 || day.getDay() === 6;
    const ds = `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`;
    const isFerie = jfY.has(ds) || jfYn.has(ds);
    if (isWE || isFerie) indSheet.getRange(2, col, 2 + medRows.length, 1).setBackground(GRIS_WE); // ligne 1 = bandeau des mois, préservé
    const nextDay = days[i + 1];
    if (!nextDay || nextDay.getMonth() !== day.getMonth()) {
      indSheet.getRange(1, col, 3 + medRows.length, 1)
        .setBorder(null, null, null, true, null, null, '#000000', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    }
  });
  indSheet.setColumnWidth(1, 120);
  for (let c = 2; c <= nCols; c++) indSheet.setColumnWidth(c, 35);
  indSheet.getRange(1, 2, 3 + medRows.length, nCols - 1).setHorizontalAlignment('center');
// ── Créer AFFECTATIONS_newYear si inexistant ──────────────────────
const affName = `AFFECTATIONS_${newYear}`;
let affSheet = ss.getSheetByName(affName);
if (!affSheet) {
  affSheet = ss.insertSheet(affName);
  const RED = '#C0392B', WHITE = '#FFFFFF';
  const MONTHS_SHORT = ['JAN','FEV','MARS','AVRIL','MAI','JUIN',
                    'JUILLET','AOUT','SEPT','OCT','NOV','DEC'];
  const affHeaders = ['MÉDECIN', ...MONTHS_SHORT.map(m => `${m} ${newYear}`)];
  affSheet.getRange(1, 1, 1, affHeaders.length).setValues([affHeaders]);
  affSheet.getRange(1, 1, 1, affHeaders.length)
.setFontWeight('bold').setBackground(RED).setFontColor(WHITE).setHorizontalAlignment('center');
  affSheet.setColumnWidth(1, 140);
  for (let c = 2; c <= affHeaders.length; c++) affSheet.setColumnWidth(c, 90);
  affSheet.setFrozenRows(1);
  affSheet.setFrozenColumns(1);

  // Lire les MARs actifs depuis MEDECINS
  const medSheet2 = ss.getSheetByName('MEDECINS');
  const affRows = [];
  if (medSheet2) {
const medData2 = _medecinsRows_();
for (let r = 1; r < medData2.length; r++) {
  const id = String(medData2[r][COL_MED.ID]).trim();
  const actif = String(medData2[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O';
  if (id && actif) affRows.push([id, ...Array(12).fill('VOLANT')]);
}
  }
  if (affRows.length > 0) {
affSheet.getRange(2, 1, affRows.length, affHeaders.length).setValues(affRows);
affSheet.getRange(2, 2, affRows.length, 12)
  .setFontColor('#64748B').setHorizontalAlignment('center');
  }
  Logger.log(`✅ ${affName} créé (${affRows.length} MARs)`);
}
  return ContentService.createTextOutput(JSON.stringify({
    success: true, message: `INDISPOS_${newYear} créé avec ${days.length} jours`
      + (janvierSuivantCopies ? ` — ${janvierSuivantCopies} jour(s) de janvier posé(s) en ${newYear - 1} recopié(s)` : '')
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "archiveYear" ── */
/* (15/11/2026, lot A) Délègue à la clôture complète (setup_annee.gs) : contrôles,
   copie de sécurité, bilan, déplacement sûr, bascule relue, campagne fermée,
   contrôle d'après — en UN appel. L'écran actuel enchaîne ensuite setActiveYear
   et clearIndisposYear : ils trouvent tout déjà fait et répondent succès. */
function _act_archiveYear(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // (15/11/2026) page Maintenance seulement : le code comité est refusé
  const yearToArchive = Number(payload.year);
  if (!yearToArchive || yearToArchive < 2026) return _error('Année invalide');
  try {
    const r = cloturerAnnee_(yearToArchive);
    return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ── action "cloturerAnnee" (15/11/2026) : la même clôture, nommée pour l'écran à venir ── */
function _act_cloturerAnnee(R) {
  const { user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // (15/11/2026) page Maintenance seulement : le code comité est refusé
  return _act_archiveYear(R);
}

/* ── action "clotureVerifier" (15/11/2026) : répétition à blanc, RIEN n'est écrit ── */
function _act_clotureVerifier(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // (15/11/2026) page Maintenance seulement : le code comité est refusé
  try {
    const v = clotureVerifier_(Number(payload.year) || getActiveYear());
    delete v.etat;   // l'écran n'en a pas besoin
    v.success = true;
    return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

