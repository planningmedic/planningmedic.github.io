/* ═══════════════════════════════════════════════════════════════════════
   echanges.gs — Échanges et dons de gardes entre MAR (phase 3)
   ═══════════════════════════════════════════════════════════════════════

   CIRCUIT (décisions arrêtées les 11-12/08/2026, ROADMAP « Priorité 2 ter ») :
   MAR ↔ MAR, AUCUNE validation du comité. Un MAR propose (don à un collègue
   nommé, ou échange de deux gardes datées), l'autre reçoit une notification,
   accepte ou refuse. S'il accepte, le planning s'écrit par applyModification
   (Indispos.gs) — le chemin d'écriture existant, avec TOUS ses garde-fous.

   RÈGLES DE CE FICHIER :
   - Les contrôles sont joués DEUX fois : à la CRÉATION (dryRun — un refus
     est immédiat, jamais 48 h plus tard) et à l'ACCEPTATION (pour de vrai —
     le planning a pu bouger entre-temps). JAMAIS de contrôle dupliqué ici :
     c'est applyModification qui juge, dans les deux cas.
   - Le demandeur est TOUJOURS user.id (résolu par checkCode), jamais lu du
     payload : personne ne crée une demande au nom d'un autre.
   - Lecture des écrans : JAMAIS le GAS, toujours le miroir (clé `echanges`,
     poussée à chaque écriture + filet horaire).
   - Une notification qui rate ne fait JAMAIS échouer le geste (notifierPush_
     avale tout).
   - Samedi qui change de mains : transfert du R de CE samedi, retrouvé dans
     LIENS_R_{année} (générateur 2026-08-13.1+). Si le transfert à la même
     date est impossible (R déjà pris, receveur occupé), l'échange aboutit
     QUAND MÊME et, depuis le 11/11/2026, un R neuf est posé au receveur
     (section « LES RÉCUPÉRATIONS SE RÈGLENT TOUTES SEULES », en fin de
     fichier). Année sans lien (2026) : rien d'automatique.
   - Échange samedi ↔ samedi : aucun R ne bouge (décision du 12/08 — le
     compte de samedis de chacun ne change pas). Depuis le 11/11/2026, les
     lignes LIENS_R suivent : chaque R, à SA date, est rattaché au samedi que
     son titulaire tient désormais (_recupsCroiserLiens_). Sans cela, le
     bouton « Réparer » prenait l'échange pour une erreur et déplaçait les R.

   ÉTATS D'UNE DEMANDE : attente → acceptee | refusee | expiree | impossible | annulee
   (annulee, 11/11/2026 : le demandeur retire sa proposition).
   `impossible` (ajout du 13/08) : l'acceptation a rejoué les contrôles et le
   planning ne permet plus le geste (il a bougé depuis la création). Les deux
   MAR sont prévenus ; la grille reste INTACTE.

   EXPIRATION : 48 h sans réponse → expirée, demandeur notifié. Rappel
   UNIQUE au receveur à 24 h. Déclencheur horaire à installer UNE fois
   depuis l'éditeur : installerDeclencheurEchanges().
   ═══════════════════════════════════════════════════════════════════════ */

const GAS_VERSION_ECHANGES = '2026-12-19.2';   // (19/12/2026) .2 : commentaire corrigé — un déplacement de récup ne prévient pas les secrétaires (aucun changement de comportement) · (19/12/2026) .1 : récup de samedi — le MAR ne la déplace plus à moins de 7 jours, ni depuis ni vers ce jour (« demandez au comité ») · (14/12/2026) .1 : commentaire — protection de la récup 7 → 14 jours (TP_RECUP_PREAVIS_JOURS) · (07/12/2026) .1 : le MAR déplace lui-même sa récup de samedi (deplacerRecupMar_, action deplacerRecup) ; marque « décalée par le TP d'un collègue » dans LIENS_R (colonnes D-F) ; liens par MAR pour l'écran (_recupsLiensParMar_) · (29/11/2026) .3 : une acceptation reçue deux fois n'est plus une erreur (« déjà acceptée », rien rejoué) et une demande déjà close n'est jamais réécrite « impossible » — vu en réel le 20/11 · (29/11/2026) .2 : ÉCHANGE ENTRE DEUX ANNÉES (gardes ou 18 h, entre MAR, dans la bourse et par le comité) — joué comme deux dons croisés, chacun dans son année, vérifiés à blanc avant d'écrire ; une année sans suivi des récupérations (2026) en est exclue · (29/11/2026) .1 : notification de la bourse — la ligne et le jour de la semaine (« sa garde de Réa du mardi 2 mars ») · (27/11/2026) .3 : le preneur doit pouvoir tenir ce qu'il reçoit (sans garde, hors contrat : refus avec message) ; preneur de 18 h prévenu avant de prendre ([18P]) ; demande de temps partiel retirée quand son jour est pris · .2 : la confirmation d'un don (garde ou 18 h, ciblé ou bourse) s'intitule « Don confirmé », plus « Échange confirmé » · (27/11/2026) .1 : BOURSE — offre RÉSERVÉE à un collègue (deposerBourse avec `reserve`, écrit dans RECEVEUR) : lui seul la voit et peut la prendre ou proposer un échange, elle reste réservée jusqu'à ce que le donneur la retire ; le collègue peut la décliner (declinerBourse), le donneur est prévenu · (25/11/2026) .2 : (25/11/2026) .2 : PAIRE À ÉVITER — celui qui prend une garde ou un 18 h la nuit où son binôme de la paire (CONFIG / PAIRES_A_EVITER) est de garde ou de 18 h est prévenu et confirme ([COUPLE], accepteCouple), sans blocage · (25/11/2026) .1 : BOURSE AUX GARDES — on met sa garde ou son 18 h en vitrine (deposerBourse), le premier qui la prend l'obtient (prendreBourse), un échange se propose sur l'offre (creerEchange avec offre) et le donneur choisit (repondreEchange) ; retirerBourse ; colonnes OFFRE, MODE, SOUHAIT · (23/11/2026) .1 : les vacances scolaires n'excluent plus une récupération — seule la présence du jour compte (jour vert), comme au calcul des gardes ; décision du responsable : « l'important c'est la présence du jour » · (20/11/2026) .1 : récupération seulement sur un jour qui RESTE VERT après la pose (seuil de confort de l'onglet SEUILS, 15) — décision du responsable : « un jour de récup ne peut être mis que sur des jours verts » ; sans jour vert possible, aucun R n'est posé · (19/11/2026) .2 : INVERSION des rôles d'un jour — le MAR de 18 h propose au collègue de garde ce jour-là (don de 18 h → [INV], accepteInversion) ; jouée comme le don de la garde du collègue au demandeur, le 18 h repris par le collègue · (19/11/2026) .1 : échange de gardes avec un 18 h sur la garde reçue — permis, le 18 h passe à l'autre MAR ; celui qui propose confirme ([18]), le collègue le lit dans la proposition · (18/11/2026) .3 : fin du dépôt — la cloche seule ici, le téléphone est prévenu par le Worker à la minute (1 h avant et à l'heure) · (18/11/2026) .2 : celui qui envoie est prévenu quand la garde ou le 18 h tombe dans la semaine Réa 1 du collègue ([REA1L], accepteRea1Lui), sans blocage · (18/11/2026) semaine Réa 1 : une garde entre MAR n'est plus bloquante, le MAR est prévenu et confirme ([REA1], accepteRea1), comme un 18 h · (17/11/2026) récupération recalée : plancher = seuil d'alerte de l'onglet SEUILS, effectif compté comme partout (hors effectif exclu, demi-journée de vacances présente) · (16/11/2026) semaine Réa 1 : garde BLOQUANTE entre MAR (envoi et acceptation), 18 h sur confirmation, confirmation gardée pour le comité · (16/11/2026) ouverture programmée mercredi 18/11 10 h, réponses vendredi 20/11 10 h ; notification d'ouverture au passage horaire · (16/11/2026) réponses le mercredi 18/11 à 10 h, notification à tous à l'ouverture du dépôt · (15/11/2026) dépôt sans course : seconde heure ECHANGES_REPONSES — avant elle on propose, refuse, annule, on n'accepte pas ; 48 h et rappel comptés depuis elle ; une notification à chacun à la fin du dépôt · (15/11/2026) annonce sans date : annoncerOuvertureEchanges, tuile verrouillée « Ouverture prochainement » (ECHANGES_ANNONCE) · (14/11/2026) ouverture programmée : ECHANGES_OUVERTURE, fermé avant l'instant, ouvert à tous ensuite à la seconde, sans déclencheur (programmerOuvertureEchanges) ; ouvrirEchanges note l'instant, fermerEchanges l'efface · (12/11/2026) les gardes ET les 18 h d'une année sans suivi des récupérations (2026) ne se donnent ni ne s'échangent plus entre MAR (_echangesFermee_) : refus à l'envoi, demande en attente fermée « sans objet » ; le comité n'est pas concerné · (12/11/2026) don d'un 18 h entre MAR (type don18, demande de l'équipe) : le receveur doit être libre ce jour-là ; 18 h reçu la veille, le lendemain ou la même semaine qu'un autre 18 h : dit au MAR, qui confirme ([18H], accepte18h) · (12/11/2026) semaine Réa 1 : une garde ou un 18 h pris dans sa propre semaine Réa 1 est dit au MAR, qui confirme ([REA1], accepteRea1) ; le comité en est averti dans les suites de son geste · (12/11/2026) demandes « sans objet » fermées toutes seules quand la garde a changé de mains ou est passée (_echangesSansObjet_), doublon refusé à l'envoi, garde passée refusée à l'envoi et à l'acceptation · (11/11/2026) échange samedi ↔ samedi : les R gardent leur date, les liens LIENS_R suivent le samedi tenu ; « Réparer » recolle de même un échange passé au lieu de déplacer les R · (11/11/2026) annulerEchange : le demandeur annule sa proposition en attente, le collègue est prévenu · (11/11/2026) don et échange sur un jour d'absence : le MAR concerné confirme ([ABS], accepteAbsence) et ses jours d'absence sont écrasés par la garde et son repos · (11/11/2026) gestes du comité (don, échange) : mêmes suites que entre MAR (_gesteSuites_, appliquerGesteComite_) · (11/11/2026) échange de deux 18 h entre MAR (type echange18) · (11/11/2026) un 18 h écrasé par un don passe au donneur, prévenu avant d'envoyer (accepte18) · (11/11/2026) récupérations automatiques : R neuf quand il ne peut pas suivre son samedi, R écrasé reposé, bouton Réparer (recupsReparer), lien recollé à la pose manuelle · (10/11/2026) l'historique dit qui a accepté (onglet HISTORIQUE)

const ECHANGES_ONGLET = 'ECHANGES';
const ECHANGES_ENTETE = ['ID', 'CREE_LE', 'TYPE', 'ANNEE', 'DATE', 'DATE2',
  'DEMANDEUR', 'RECEVEUR', 'ETAT', 'REPONDU_LE', 'RAPPEL_LE', 'INFO',
  'OFFRE', 'MODE', 'SOUHAIT'];   // (25/11/2026) bourse aux gardes : offre liée, ce que le donneur accepte, sa préférence
const ECHANGES_EXPIRATION_H = 48;
const ECHANGES_RAPPEL_H = 24;

/* ── LES DATES FACE À GOOGLE SHEETS (14/08/2026 — défaut trouvé au premier
   test réel) ──────────────────────────────────────────────────────────
   Sheets transforme d'office un texte « 2027-09-03 » en VRAIE date. À la
   relecture : un objet Date, qui s'affiche « Fri Sep 03 2027 00:00:00
   GMT+0200… » et que getDateIndex ne reconnaît pas — l'acceptation partait
   en `impossible`. Double blindage : (1) TOUTE lecture normalise (répare
   aussi les lignes déjà écrites), (2) toute écriture passe la plage en
   format texte d'abord. Même défaut, même remède pour LIENS_R (générateur
   + _transfererR_). La doublure du banc coerce désormais comme le vrai. */
function _echangesTz_() {
  try { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
  catch (e) { return 'Europe/Paris'; }
}
/* Date calendaire → toujours 'AAAA-MM-JJ' (fuseau du classeur). */
function _echangesTexteDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, _echangesTz_(), 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
/* Horodatage → toujours l'instant ISO (absolu, fuseau indifférent). */
function _echangesTexteInstant_(v) {
  if (v instanceof Date) return v.toISOString();
  return String(v == null ? '' : v).trim();
}
/* Pour les yeux : '2027-09-03' → '03/09/2027' (notifications, motifs). */
/* « mardi 2 mars » — pour les notifications, où le jour de la semaine compte. */
function _echangesJourLong_(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
  if (!m) return String(d);
  const j = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][j.getDay()] + ' ' + j.getDate() + ' '
    + ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][j.getMonth()];
}
function _echangesJoli_(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(d);
}

/* ── L'INTERRUPTEUR (13/08/2026 — décision le responsable) ─────────────────────
   Tout est déployé et éprouvé AVANT le staff, mais reste INVISIBLE pour
   les 23 jusqu'à la mise en service. Deux propriétés de script :
   - ECHANGES_OUVERTS ('O' = ouvert à tous) — position de l'interrupteur ;
   - ECHANGES_PILOTES ('ID1,ID2') — identifiants autorisés AVANT l'ouverture
     (le test réel à deux). AUCUN nom dans le dépôt : les identifiants
     vivent dans les propriétés du script, côté serveur.
   Le rôle admin passe toujours. L'état est répliqué au KV (clé
   notif_config, illisible par /read) pour que le Worker applique les MÊMES
   règles à l'abonnement aux notifications et à la lecture de `echanges`.

   MISE EN SERVICE (depuis l'éditeur Apps Script) : ouvrirEchanges().
   Retour arrière : fermerEchanges(). Après modification manuelle de
   ECHANGES_PILOTES : synchroniserEtatEchanges(). Aucun redéploiement,
   ni Worker ni GAS : effet dans la minute.

   (14/11/2026 — décision du responsable) OUVERTURE PROGRAMMÉE. Troisième
   propriété : ECHANGES_OUVERTURE, un instant ISO. Avant cet instant, fermé
   (la tuile d'accueil s'affiche verrouillée, avec un compte à rebours) ;
   à partir de cet instant, ouvert à tous, À LA SECONDE : le GAS et le
   Worker comparent l'heure à chaque demande. Aucun déclencheur : ceux de
   Google tombent à une minute quelconque de l'heure, l'ouverture aurait
   varié de 9 h 00 à 9 h 59. La page reçoit l'instant pour son compte à
   rebours et pour jouer une fois, dans les 7 jours, l'animation du cadenas.
   Programmer : modifier ECHANGES_OUVERTURE_A_PROGRAMMER ci-dessous, puis
   lancer programmerOuvertureEchanges(). Annuler : fermerEchanges().
   (15/11/2026) Date pas encore connue : annoncerOuvertureEchanges() — fermé,
   la tuile s'affiche verrouillée avec « Ouverture prochainement », sans compte
   à rebours (propriété ECHANGES_ANNONCE). La date programmée ensuite prend le relais. */
const ECHANGES_OUVERTURE_A_PROGRAMMER = '2026-11-18T10:00:00+01:00';   // (16/11/2026) ouverture du dépôt mercredi 18/11 à 10 h — ex. '2026-11-18T09:00:00+01:00' — heure de Paris (+01:00 en hiver, +02:00 en été)

/* (15/11/2026 — décision du responsable) DÉPÔT SANS COURSE. À l'ouverture, le
   premier connecté trouvait tous les preneurs, les suivants plus personne.
   Seconde heure, facultative : ECHANGES_REPONSES (propriété, instant ISO).
   Entre l'ouverture et cette heure, on PROPOSE, on REFUSE, on ANNULE ; on
   n'ACCEPTE pas — refus du serveur, pas seulement un bouton grisé. À l'heure
   dite, tout le monde peut accepter au même moment (les demandes, elles, arrivent
   chez le preneur dès qu'elles sont faites) ;
   le délai de 48 h et le rappel de 24 h ne comptent qu'à partir de là. Ensuite,
   tout fonctionne comme avant. Aucune ligne d'ECHANGES ne change de forme.
   Sans seconde heure : ouverture d'un coup, comme avant.
   Écrire l'heure ci-dessous AVANT de lancer programmerOuvertureEchanges() (ou
   ouvrirEchanges() pour un dépôt qui commence tout de suite) ; elle doit tomber
   après l'ouverture. Elle est effacée par fermerEchanges() et annoncerOuvertureEchanges(). */
const ECHANGES_REPONSES_A_PROGRAMMER = '2026-11-20T10:00:00+01:00';   // (16/11/2026) réponses vendredi 20/11 à 10 h — ex. '2026-11-19T09:00:00+01:00', même format

/* Instant ISO lisible → millisecondes ; illisible ou absent → null. */
function _echangesOuvertureMs_(v) {
  const t = Date.parse(String(v == null ? '' : v).trim());
  return isNaN(t) ? null : t;
}

function _echangesEtat_() {
  const props = PropertiesService.getScriptProperties();
  const pilotes = String(props.getProperty('ECHANGES_PILOTES') || '')
    .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const t = _echangesOuvertureMs_(props.getProperty('ECHANGES_OUVERTURE'));
  const r = _echangesOuvertureMs_(props.getProperty('ECHANGES_REPONSES'));
  return { ouvert: props.getProperty('ECHANGES_OUVERTS') === 'O', pilotes: pilotes,
           ouverture: t === null ? '' : new Date(t).toISOString(),
           annonce: props.getProperty('ECHANGES_ANNONCE') === 'O',
           reponses: r === null ? '' : new Date(r).toISOString() };
}

/* (15/11/2026) Dépôt sans course : vrai tant que l'heure des réponses n'est pas
   atteinte. Sans heure (ou heure illisible) : rien ne change, on répond. */
function _echangesEnDepot_(etat) {
  const r = _echangesOuvertureMs_((etat || _echangesEtat_()).reponses);
  return r !== null && Date.now() < r;
}
/* Point de départ du délai de 48 h (et du rappel de 24 h) : la création, ou
   l'heure des réponses si elle est plus tardive. Illisible : null (rien décidé). */
function _echangesDebutDelai_(creeLe, etat) {
  const c = Date.parse(String(creeLe));
  if (isNaN(c)) return null;
  const r = _echangesOuvertureMs_((etat || _echangesEtat_()).reponses);
  return r !== null && r > c ? r : c;
}
/* « mercredi 18/11 à 10 h » (heure de Paris). */
function _echangesQuandFr_(ms) {
  const d = new Date(ms);
  const j = ['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'][Number(Utilities.formatDate(d, 'Europe/Paris', 'u')) - 1];
  const m = Utilities.formatDate(d, 'Europe/Paris', 'mm');
  return j + ' ' + Utilities.formatDate(d, 'Europe/Paris', 'dd/MM') + ' à ' + Number(Utilities.formatDate(d, 'Europe/Paris', 'H')) + ' h' + (m === '00' ? '' : ' ' + m);
}
/* Phrase ajoutée aux notifications pendant le dépôt (vide sinon). */
function _echangesMentionDepot_() {
  const etat = _echangesEtat_();
  if (!_echangesEnDepot_(etat)) return '';
  return ' Vous pourrez répondre à partir du ' + _echangesQuandFr_(_echangesOuvertureMs_(etat.reponses)) + '.';
}
/* Pose (ou efface) l'heure des réponses. `brut` vide : effacée. Refuse une heure
   illisible ou qui ne tombe pas après l'ouverture (apresMs). */
function _echangesPoserReponses_(props, brut, apresMs) {
  props.deleteProperty('ECHANGES_REPONSES_ANNONCEES');
  if (!brut) { props.deleteProperty('ECHANGES_REPONSES'); return null; }
  const r = _echangesOuvertureMs_(brut);
  if (r === null) throw new Error('Heure des réponses illisible : ' + brut);
  if (r <= apresMs) throw new Error('L\'heure des réponses (' + brut + ') doit tomber après l\'ouverture des échanges.');
  props.setProperty('ECHANGES_REPONSES', new Date(r).toISOString());
  return r;
}

/* Ouvert à tous MAINTENANT : interrupteur levé, ou heure programmée atteinte.
   Même règle, mot pour mot, que echangesOuvertsCfg du Worker. */
function _echangesOuvertsMaintenant_(etat) {
  if (etat.ouvert) return true;
  const t = _echangesOuvertureMs_(etat.ouverture);
  return t !== null && Date.now() >= t;
}

function _echangesAutorise_(user) {
  if (user && user.role === 'admin') return true;
  const etat = _echangesEtat_();
  if (_echangesOuvertsMaintenant_(etat)) return true;
  return etat.pilotes.indexOf(String(user && user.id || '').toUpperCase()) > -1;
}

/* Ouverture immédiate. L'instant est noté : la tuile joue l'animation du
   cadenas une fois chez chacun, comme pour une ouverture programmée. */
function ouvrirEchanges(reponses) {
  const props = PropertiesService.getScriptProperties();
  const rep = _echangesPoserReponses_(props, reponses || ECHANGES_REPONSES_A_PROGRAMMER, Date.now());   // (15/11/2026) dépôt sans course, s'il y a une heure des réponses
  props.setProperty('ECHANGES_OUVERTS', 'O');
  props.setProperty('ECHANGES_OUVERTURE', new Date().toISOString());
  props.deleteProperty('ECHANGES_ANNONCE');
  const r = synchroniserEtatEchanges();
  /* (16/11/2026 — décision du responsable) Ouverture avec dépôt : une notification
     à tous les abonnés, qui dit jusqu'à quand on dépose. */
  if (rep) props.setProperty('ECHANGES_OUVERTURE_ANNONCEE', props.getProperty('ECHANGES_OUVERTURE'));   // le passage horaire ne la renverra pas
  if (rep) notifierPush_('Échanges de gardes ouverts',
    'Proposez vos dons et échanges dès maintenant. Accepter sera possible à partir du ' + _echangesQuandFr_(rep) + '.',
    './index.html');
  Logger.log('Échanges OUVERTS à tous' + (rep ? ' — DÉPÔT jusqu\'au ' + Utilities.formatDate(new Date(rep), 'Europe/Paris', 'dd/MM/yyyy HH:mm') + ' (heure de Paris), réponses ensuite' : '') + '. Sync KV : ' + JSON.stringify(r));
  return r;
}

/* Fermé jusqu'à l'instant donné (par défaut ECHANGES_OUVERTURE_A_PROGRAMMER),
   ouvert à tous ensuite, sans autre geste. Refuse une date illisible ou passée. */
function programmerOuvertureEchanges(quand, reponses) {
  const brut = quand || ECHANGES_OUVERTURE_A_PROGRAMMER;
  if (!brut) throw new Error('Aucune date : écrivez-la dans ECHANGES_OUVERTURE_A_PROGRAMMER (en tête de section), puis relancez. Date pas encore connue : annoncerOuvertureEchanges().');
  const t = _echangesOuvertureMs_(brut);
  if (t === null) throw new Error('Date d\'ouverture illisible : ' + brut);
  if (t <= Date.now()) throw new Error('Date d\'ouverture déjà passée : ' + brut + ' — pour ouvrir tout de suite, lancez ouvrirEchanges().');
  const props = PropertiesService.getScriptProperties();
  const rep = _echangesPoserReponses_(props, reponses || ECHANGES_REPONSES_A_PROGRAMMER, t);   // (15/11/2026) avant tout changement : une heure refusée ne touche à rien d'autre
  props.deleteProperty('ECHANGES_OUVERTS');
  props.setProperty('ECHANGES_OUVERTURE', new Date(t).toISOString());
  props.deleteProperty('ECHANGES_OUVERTURE_ANNONCEE');   // (16/11/2026) la notification d'ouverture partira au passage horaire
  const r = synchroniserEtatEchanges();
  Logger.log('Échanges FERMÉS jusqu\'au ' + Utilities.formatDate(new Date(t), 'Europe/Paris', 'dd/MM/yyyy HH:mm')
    + ' (heure de Paris), ouverts à tous ensuite'
    + (rep ? ' — DÉPÔT jusqu\'au ' + Utilities.formatDate(new Date(rep), 'Europe/Paris', 'dd/MM/yyyy HH:mm') + ', réponses ensuite' : '') + '. Sync KV : ' + JSON.stringify(r));
  return r;
}

/* (15/11/2026) Fermé, date pas encore connue : la tuile s'affiche verrouillée,
   « Ouverture prochainement ». Une date programmée ensuite prend le relais. */
function annoncerOuvertureEchanges() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('ECHANGES_OUVERTS');
  props.deleteProperty('ECHANGES_OUVERTURE');
  props.setProperty('ECHANGES_ANNONCE', 'O');
  _echangesPoserReponses_(props, '', 0);
  const r = synchroniserEtatEchanges();
  Logger.log('Échanges FERMÉS, ouverture annoncée « prochainement » (sans date). Sync KV : ' + JSON.stringify(r));
  return r;
}

/* Fermeture : l'ouverture programmée ou annoncée, s'il y en a une, est annulée aussi. */
function fermerEchanges() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('ECHANGES_OUVERTS');
  props.deleteProperty('ECHANGES_OUVERTURE');
  props.deleteProperty('ECHANGES_ANNONCE');
  _echangesPoserReponses_(props, '', 0);
  const r = synchroniserEtatEchanges();
  Logger.log('Échanges FERMÉS (admin + pilotes seuls). Sync KV : ' + JSON.stringify(r));
  return r;
}

/* Réplique l'état vers le KV. La clé notif_config n'est PAS dans les clés
   lisibles par /read : le Worker seul la consulte, personne ne la lit. */
function synchroniserEtatEchanges() {
  const jeton = PropertiesService.getScriptProperties().getProperty('MIROIR_PUSH_TOKEN');
  if (!jeton) return { success: false, error: 'MIROIR_PUSH_TOKEN absent' };
  return _miroirEnvoyerLot_({ notif_config: JSON.stringify(_echangesEtat_()) }, jeton);
}

/* ── Onglet ─────────────────────────────────────────────────────────── */
function _echangesFeuille_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ECHANGES_ONGLET);
  if (!sh) {
    sh = ss.insertSheet(ECHANGES_ONGLET);
    sh.getRange(1, 1, 1, ECHANGES_ENTETE.length).setValues([ECHANGES_ENTETE]).setFontWeight('bold');
    // Tout l'onglet en TEXTE : Sheets ne transformera jamais nos dates.
    try { sh.getRange(1, 1, sh.getMaxRows(), ECHANGES_ENTETE.length).setNumberFormat('@'); } catch (e) {}
  } else {
    /* (25/11/2026) Onglet d'avant la bourse : les colonnes OFFRE, MODE, SOUHAIT
       reçoivent leur titre au premier passage, rien d'autre ne bouge. */
    try {
      const n = sh.getLastColumn();
      if (n < ECHANGES_ENTETE.length) {
        sh.getRange(1, n + 1, 1, ECHANGES_ENTETE.length - n).setValues([ECHANGES_ENTETE.slice(n)]).setFontWeight('bold');
        sh.getRange(1, n + 1, sh.getMaxRows(), ECHANGES_ENTETE.length - n).setNumberFormat('@');
      }
    } catch (e) {}
  }
  return sh;
}

function _echangesLignes_() {
  /* LECTURE SEULE : un onglet absent = zéro demande, jamais une création.
     La synchro horaire du miroir passe par ici — un chemin de lecture qui
     écrirait dans le classeur créerait l'onglet au premier passage, avant
     même le premier usage. Seule creerEchange crée l'onglet. */
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ECHANGES_ONGLET);
  if (!sh) return { sh: null, lignes: [] };
  const data = sh.getDataRange().getValues();
  const lignes = [];
  const DATES = { DATE: 1, DATE2: 1 }, INSTANTS = { CREE_LE: 1, REPONDU_LE: 1, RAPPEL_LE: 1 };
  for (let r = 1; r < data.length; r++) {
    if (!String(data[r][0]).trim()) continue;
    const o = {};
    ECHANGES_ENTETE.forEach((h, i) => {
      o[h] = DATES[h] ? _echangesTexteDate_(data[r][i])
           : INSTANTS[h] ? _echangesTexteInstant_(data[r][i])
           : data[r][i];
    });
    o._row = r + 1;
    lignes.push(o);
  }
  return { sh: sh, lignes: lignes };
}

function _echangesMaintenant_() { return new Date().toISOString(); }

/* (14/08/2026) Un humain lit ces messages — récit : docs/JOURNAL-Planning-Med.md §84 */
function _echangesDr_(id) {
  const brut = String(id == null ? '' : id).trim();
  if (!brut) return '';
  let pr = [];
  try { pr = _effectifTitresGas_().titresPr || []; } catch (e) { pr = []; }
  const titre = pr.indexOf(brut) > -1 ? 'Pr ' : 'Dr ';
  return titre + brut.charAt(0).toUpperCase() + brut.slice(1).toLowerCase();
}

/* (12/11/2026) Deux familles de demandes : un DON n'a qu'une date (garde ou
   18 h), un échange en a deux ; un geste « 18 » porte sur des 18 h. */
function _echangesEstDon_(type) { return String(type) === 'don' || String(type) === 'don18' || String(type) === 'inversion' || _bourseEst_(type); }   // (19/11/2026) l'inversion n'a qu'une date
function _echangesEst18_(type)  { return String(type) === 'echange18' || String(type) === 'don18' || String(type) === 'bourse18'; }
/* (25/11/2026) Une offre de la bourse : une ligne sans receveur, qui ne s'écrit jamais dans le planning. */
function _bourseEst_(type) { return String(type) === 'bourse' || String(type) === 'bourse18'; }

function _echangesEstSamedi_(date) {
  return new Date(date + 'T12:00:00').getDay() === 6;
}

/* Le mod applyModification correspondant à une demande. Une seule table de
   correspondance : la création (dryRun) et l'acceptation jouent LE MÊME mod. */
function _echangesVersMod_(d) {
  if (d.TYPE === 'don') {
    return { type: 'donGarde', year: Number(d.ANNEE), date: d.DATE,
             doctorId: d.DEMANDEUR, doctorId2: d.RECEVEUR };
  }
  if (d.TYPE === 'don18') {   // (12/11/2026) un 18 h donné
    return { type: 'don18Jour', year: Number(d.ANNEE), date: d.DATE,
             doctorId: d.DEMANDEUR, doctorId2: d.RECEVEUR };
  }
  /* (19/11/2026) Inversion des rôles d'un même jour, demandée par celui qui est de
     18 h (DEMANDEUR) au collègue de garde (RECEVEUR) : c'est exactement le DON de la
     garde du RECEVEUR au DEMANDEUR. Le 18 h passe ensuite au RECEVEUR, libéré ce
     jour-là, par les suites ordinaires (_gesteSuites_). Mêmes contrôles, même juge. */
  if (d.TYPE === 'inversion') {
    return { type: 'donGarde', year: Number(d.ANNEE), date: d.DATE,
             doctorId: d.RECEVEUR, doctorId2: d.DEMANDEUR };
  }
  if (d.TYPE === 'echange18') {   // (11/11/2026) deux 18 h échangés
    return { type: 'echange18Jours', year: Number(d.ANNEE),
             date: d.DATE, date2: d.DATE2,
             doctorId: d.DEMANDEUR, doctorId2: d.RECEVEUR };
  }
  if (d.TYPE === 'echange') {
    return { type: 'echangeGardeJours', year: Number(d.ANNEE),
             date: d.DATE, date2: d.DATE2,
             doctorId: d.DEMANDEUR, doctorId2: d.RECEVEUR };
  }
  throw new Error('Type de demande inconnu : ' + d.TYPE);
}

/* ── (29/11/2026) ÉCHANGE ENTRE DEUX ANNÉES ─────────────────────────────
   Demande du responsable : échanger une garde de fin d'année contre une garde de
   l'année suivante (possible quand les deux onglets GARDES existent : entre la
   génération de N+1 et la clôture de N). Une demande ne porte qu'une ANNEE et le
   juge des gardes ne lit qu'un onglet : un tel échange était refusé.
   Il est joué comme DEUX DONS CROISÉS, chacun dans son année — le don sait déjà
   tout faire chez lui (repos du lendemain, récupération du samedi, 18 h écrasé,
   Réa 1, absences). Les deux sont vérifiés à blanc avant la première écriture.
   L'année d'une date est celle de l'onglet qui la contient : les premiers jours
   de janvier appartiennent à l'année d'avant (même géométrie que _recupsContexte_).
   Un échange dans une seule année ne passe par rien de tout cela. */
function _echangesAnneeDe_(ds) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ds || ''));
  if (!m) return 0;
  const y = Number(m[1]);
  const dw = new Date(y, 0, 1).getDay();
  const off = dw === 1 ? 7 : dw === 0 ? 1 : 8 - dw;
  const debut = y + '-01-' + String(1 + off).padStart(2, '0');
  return String(ds).slice(0, 10) >= debut ? y : y - 1;
}
/* Une demande → ce qu'il faut jouer. Échange (gardes ou 18 h) à cheval sur deux
   années : deux dons, chacun avec son année. Tout le reste : la demande elle-même. */
function _echangesParts_(d) {
  const t = String(d.TYPE);
  if (t !== 'echange' && t !== 'echange18') return [d];
  const y1 = _echangesAnneeDe_(d.DATE), y2 = _echangesAnneeDe_(d.DATE2);
  if (!y1 || !y2 || y1 === y2) return [d];
  const don = t === 'echange18' ? 'don18' : 'don';
  return [{ TYPE: don, ANNEE: y1, DATE: String(d.DATE), DATE2: '', DEMANDEUR: String(d.DEMANDEUR), RECEVEUR: String(d.RECEVEUR) },
          { TYPE: don, ANNEE: y2, DATE: String(d.DATE2), DATE2: '', DEMANDEUR: String(d.RECEVEUR), RECEVEUR: String(d.DEMANDEUR) }];
}
/* Joue une demande par le juge habituel (applyModification), à blanc ou pour de bon.
   Rend l'objet du geste (dont _absencesEcrasees). Lève si le geste est refusé.
   Deux années : les deux dons sont d'abord joués à blanc — si l'un est refusé, rien
   n'est écrit. Si le second échoue malgré tout à l'écriture (panne), le premier est
   rendu à son titulaire ; si même cela échoue, le motif le dit au comité. */
function _echangesJouer_(d, opts) {
  const parts = _echangesParts_(d);
  if (parts.length === 1) {
    const mod = Object.assign({}, opts || {}, _echangesVersMod_(d));
    applyModification(mod);
    return mod;
  }
  const jouer = function (p, plus) {
    const m = Object.assign({}, opts || {}, plus || {}, _echangesVersMod_(p));
    applyModification(m);
    return m;
  };
  const absences = function (liste) {
    return liste.reduce(function (acc, m) { return acc.concat(m._absencesEcrasees || []); }, []);
  };
  const blancs = parts.map(function (p) { return jouer(p, { dryRun: true }); });
  if (opts && opts.dryRun) return { dryRun: true, _absencesEcrasees: absences(blancs) };
  const faits = [];
  try {
    parts.forEach(function (p) { faits.push(jouer(p)); });
  } catch (err) {
    if (faits.length) {
      const p0 = parts[0], quoi = p0.TYPE === 'don18' ? 'le 18 h' : 'la garde', e = p0.TYPE === 'don18' ? '' : 'e';
      let rendu = true;
      try {
        applyModification(Object.assign({}, _echangesVersMod_({ TYPE: p0.TYPE, ANNEE: p0.ANNEE, DATE: p0.DATE, DATE2: '',
          DEMANDEUR: p0.RECEVEUR, RECEVEUR: p0.DEMANDEUR }), { par: 'annulation automatique (échange entre deux années interrompu)', ecraserAbsences: [p0.DEMANDEUR] }));
      } catch (e2) { rendu = false; }
      const suite = rendu
        ? ' — rien n\'a changé : ' + quoi + ' du ' + _echangesJoli_(p0.DATE) + ' est revenu' + e + ' au ' + _echangesDr_(p0.DEMANDEUR)
        : ' — ATTENTION : ' + quoi + ' du ' + _echangesJoli_(p0.DATE) + ' est resté' + e + ' au ' + _echangesDr_(p0.RECEVEUR) + ', à corriger par le comité';
      /* Une absence confirmée, effacée par le premier don, ne revient pas avec la garde : on le dit. */
      const perdues = (faits[0]._absencesEcrasees || []).map(function (a) { return a.code + ' du ' + _echangesJoli_(a.jour) + ' (' + a.who + ')'; });
      const reste = perdues.length ? ' — à reposer par le comité : ' + perdues.join(', ') : '';
      try { logAction('échange entre deux années interrompu — ' + p0.DATE + ' / ' + parts[1].DATE + ' : ' + err.message + suite + reste); } catch (e3) {}
      throw new Error(String(err.message) + suite + reste);
    }
    throw err;
  }
  return { _absencesEcrasees: absences(faits) };
}
/* Les relevés d'avant le geste (R et 18 h des deux MAR), année par année. */
function _echangesReleves_(d) {
  const ids = [String(d.DEMANDEUR), String(d.RECEVEUR)];
  return _echangesParts_(d).map(function (p) {
    return { part: p, r: _recupsReleve_(Number(p.ANNEE), ids), h: _echanges18Releve_(Number(p.ANNEE), ids) };
  });
}
/* Les suites d'après le geste, année par année, rendues comme une seule. */
function _echangesSuites_(releves, par) {
  const tout = releves.map(function (x) { return _gesteSuites_(x.part, x.r, x.h, par); });
  if (tout.length === 1) return tout[0];
  const s = { rInfos: [], reposes: [], reports18: [], infos: [], rea1: [] };
  tout.forEach(function (x) { Object.keys(s).forEach(function (k) { s[k] = s[k].concat(x[k] || []); }); });
  return s;
}

/* ── (11/11/2026) ABSENCES CONFIRMÉES PAR LE MAR ───────────────────────
   Décision du responsable : responsabiliser chacun. Un MAR noté absent un jour
   qu'un don ou un échange lui ferait prendre (la garde ou son repos) n'est plus
   bloqué : l'écran lui dit « vous êtes noté en vacances ce jour, vous
   confirmez ? » ; s'il confirme, la garde et le repos s'écrivent par-dessus.
   - le DEMANDEUR (échange) confirme à l'envoi ; sa confirmation est notée
     [ABS-OK] dans INFO, pour que l'acceptation puisse écraser ses jours ;
   - le RECEVEUR confirme à l'acceptation.
   Le préfixe [ABS] est lu par l'écran, qui demande la confirmation et renvoie
   avec accepteAbsence. Les absences que le geste écraserait sont données par
   applyModification lui-même (dryRun, mod._absencesEcrasees) : aucun contrôle
   n'est dupliqué ici. */
const ECHANGES_LIBELLES_ABSENCE = { V: 'en vacances', VM: 'en vacances le matin', VA: 'en vacances l\'après-midi',
  F: 'en formation', TP: 'en temps partiel', CTP: 'en temps partiel', CL: 'en congé long', CP: 'en congé', A: 'absent' };
function _echangesAbsencesDe_(mod, who) {
  return (mod._absencesEcrasees || []).filter(a => String(a.who) === String(who));
}
function _echangesTexteAbsences_(abs) {
  return abs.map(a => (ECHANGES_LIBELLES_ABSENCE[a.code] || 'absent') + ' le ' + _echangesJoli_(a.jour)).join(' et ');
}
function _echangesQuestionAbsence_(abs) {
  return '[ABS] Attention, vous êtes noté ' + _echangesTexteAbsences_(abs)
    + '. Vous confirmez ? Ce jour sera effacé et remplacé par la garde ou son repos.';
}

/* ── (12/11/2026) SEMAINE RÉA 1 : DITE AU MAR, JAMAIS BLOQUANTE ─────────
   Décision du responsable : un don ou un échange qui fait prendre à un MAR de
   l'équipe réa une garde dans SA semaine Réa 1 doit lui être dit. Il confirme,
   ou il renonce : rien n'est interdit.
   - garde : du dimanche de veille au jeudi (les nuits que le générateur lui
     épargne) ; vendredi et samedi ne déclenchent rien ;
   - 18 h : du lundi au vendredi.
   Le préfixe [REA1] est lu par l'écran, qui demande la confirmation et renvoie
   avec accepteRea1. Seuls les MAR listés dans REA1_{année} sont concernés :
   sans l'onglet, rien ne se passe. */
/* { id: { 'AAAA-MM-JJ': 1 } } — les jours (lundi → vendredi) des semaines Réa 1
   de chacun, lus dans REA1_{année} (colonnes « Du » et « REA 1 »). */
function _rea1Jours_(year) {
  const rea1 = {};
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sr = ss.getSheetByName('REA1_' + year);
    if (sr) {
      const v = sr.getDataRange().getValues();
      const ini = {};
      if (ss.getSheetByName('MEDECINS') && typeof _medecinsRows_ === 'function') {
        _medecinsRows_().slice(1).forEach(function (m) {
          const id = String(m[COL_MED.ID]).trim(), i = String(m[COL_MED.INITIALES] || '').trim().toUpperCase();
          if (id) { ini[id.toUpperCase()] = id; if (i) ini[i] = id; }
        });
      }
      for (let r = 1; r < v.length; r++) {
        let lun = _echangesTexteDate_(v[r][1]);
        if (/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.test(lun)) { const m = lun.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); lun = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
        const id = ini[String(v[r][3] == null ? '' : v[r][3]).trim().toUpperCase()];
        if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(lun)) continue;
        lun = _recupsDecale_(lun, -((_recupsDow_(lun) + 6) % 7));
        (rea1[id] = rea1[id] || {});
        for (let k = 0; k <= 4; k++) rea1[id][_recupsDecale_(lun, k)] = 1;
      }
    }
  } catch (e) {}
  return rea1;
}
/* Le lundi de la semaine Réa 1 de `id` que toucherait ce jour, ou ''.
   quoi = 'garde' (dimanche de veille → jeudi) ou '18' (lundi → vendredi). */
function _echangesRea1Lundi_(id, ds, quoi) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ds))) return '';
  const dow = _recupsDow_(ds);
  let lundi = '';
  if (quoi === '18') { if (dow >= 1 && dow <= 5) lundi = _recupsDecale_(ds, -(dow - 1)); }
  else if (dow === 0) lundi = _recupsDecale_(ds, 1);
  else if (dow >= 1 && dow <= 4) lundi = _recupsDecale_(ds, -(dow - 1));
  if (!lundi) return '';
  // Le dimanche de veille peut appartenir à l'année d'avant : l'onglet est celui du lundi.
  const jours = _rea1Jours_(Number(lundi.slice(0, 4)))[String(id)];
  return jours && jours[lundi] ? lundi : '';
}
/* Ce que la demande ferait prendre à chacun dans SA semaine Réa 1.
   d = { TYPE, DATE, DATE2, DEMANDEUR, RECEVEUR } ; menaces18 = les 18 h du
   receveur qu'un don ferait passer au donneur. → [{ who, jour, quoi, lundi }] */
function _echangesRea1Prises_(d, menaces18, menaces18Lui) {
  const dem = String(d.DEMANDEUR), rec = String(d.RECEVEUR);
  let prises = [];
  if (d.TYPE === 'don') {
    prises = [{ who: rec, jour: d.DATE, quoi: 'garde' }]
      .concat((menaces18 || []).map(function (j) { return { who: dem, jour: j, quoi: '18' }; }));
  } else if (d.TYPE === 'echange') {
    prises = [{ who: rec, jour: d.DATE, quoi: 'garde' }, { who: dem, jour: d.DATE2, quoi: 'garde' }]
      .concat((menaces18 || []).map(function (j) { return { who: dem, jour: j, quoi: '18' }; }))      // (19/11/2026) 18 h repris en échange
      .concat((menaces18Lui || []).map(function (j) { return { who: rec, jour: j, quoi: '18' }; }));
  } else if (d.TYPE === 'inversion') {   // (19/11/2026) le demandeur prend la garde, le receveur le 18 h
    prises = [{ who: dem, jour: d.DATE, quoi: 'garde' }, { who: rec, jour: d.DATE, quoi: '18' }];
  } else if (d.TYPE === 'echange18') {
    prises = [{ who: rec, jour: d.DATE, quoi: '18' }, { who: dem, jour: d.DATE2, quoi: '18' }];
  } else if (d.TYPE === 'don18') {   // (12/11/2026) un 18 h donné : seul le receveur prend quelque chose
    prises = [{ who: rec, jour: d.DATE, quoi: '18' }];
  }
  return prises.filter(function (x) { x.lundi = _echangesRea1Lundi_(x.who, x.jour, x.quoi); return !!x.lundi; });
}
function _echangesTexteRea1_(prises) {
  return prises.map(function (x) {
    return (x.quoi === '18' ? 'le 18 h du ' : 'la garde du ') + _echangesJoli_(x.jour)
      + ' tombe dans votre semaine Réa 1 (du ' + _echangesJoli_(x.lundi) + ' au ' + _echangesJoli_(_recupsDecale_(x.lundi, 4)) + ')';
  }).join(' et ');
}
/* (18/11/2026 — décision du responsable, retour au 12/11) Entre MAR, une GARDE
   dans la semaine Réa 1 n'est plus bloquante : comme un 18 h, le MAR est
   prévenu et confirme (question [REA1], renvoi avec accepteRea1). Le blocage du
   16/11 empêchait des arrangements légitimes (vu en réel le 18/11). */
function _echangesQuestionRea1_(prises) {
  return '[REA1] Attention, ' + _echangesTexteRea1_(prises) + '. Vous confirmez ?';
}
/* (18/11/2026 — demande du responsable) Celui qui ENVOIE est prévenu quand ce qu'il
   propose tombe dans la semaine Réa 1 du collègue : préfixe [REA1L], renvoi avec
   accepteRea1Lui. Rien n'est bloqué : le collègue confirmera en acceptant. */
function _echangesQuestionRea1Lui_(prises) {
  return '[REA1L] Attention, ' + prises.map(function (x) {
    return (x.quoi === '18' ? 'le 18 h du ' : 'la garde du ') + _echangesJoli_(x.jour) + ' tombe dans la semaine Réa 1 du '
      + _echangesDr_(x.who) + ' (du ' + _echangesJoli_(x.lundi) + ' au ' + _echangesJoli_(_recupsDecale_(x.lundi, 4)) + ')';
  }).join(' et ') + '. Il devra confirmer en acceptant. Vous envoyez quand même ?';
}
/* Pour le suivi (INFO de la demande, message au comité) : sans « votre ». */
function _echangesTraceRea1_(x) {
  return '⚠ ' + (x.quoi === '18' ? '18 h' : 'garde') + ' du ' + x.jour + ' en semaine Réa 1 de ' + x.who;
}

/* ── (12/11/2026) DEUX 18 H RAPPROCHÉS : DIT AU MAR, JAMAIS BLOQUANT ────
   Décision du responsable. Le générateur ne pose jamais deux 18 h de suite ni
   deux 18 h la même semaine (lundi → dimanche) au même MAR. Un don ou un
   échange de 18 h peut le faire : celui qui reçoit le 18 h le lit et confirme,
   ou renonce. Le demandeur d'un échange à l'envoi, le receveur à l'acceptation ;
   la notification de proposition le dit déjà. Préfixe [18H], renvoi accepte18h.
   Le 18 h qu'on rend dans le même geste (échange) ne compte pas. */
function _echanges18Proches_(d) {
  { const ps = _echangesParts_(d); if (ps.length > 1) return ps.reduce(function (acc, p) { return acc.concat(_echanges18Proches_(p)); }, []); }   // (29/11/2026) deux années
  const dem = String(d.DEMANDEUR), rec = String(d.RECEVEUR);
  let prises = [];
  if (d.TYPE === 'don18' || d.TYPE === 'inversion') prises = [{ who: rec, jour: String(d.DATE), sauf: '' }];   // (19/11/2026) l'inversion donne le 18 h au receveur
  else if (d.TYPE === 'echange18') prises = [{ who: rec, jour: String(d.DATE), sauf: String(d.DATE2) },
                                             { who: dem, jour: String(d.DATE2), sauf: String(d.DATE) }];
  if (!prises.length) return [];
  let cx;
  try { cx = _recupsContexte_(Number(d.ANNEE)); } catch (e) { return []; }
  const a18 = function (id, ds) { return _echanges18Code_(_recupsCase_(cx, id, ds)) === '18'; };
  return prises.filter(function (x) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.jour)) return false;
    x.suite = [_recupsDecale_(x.jour, -1), _recupsDecale_(x.jour, 1)].filter(function (j) { return j !== x.sauf && a18(x.who, j); });
    const lundi = _recupsDecale_(x.jour, -((_recupsDow_(x.jour) + 6) % 7));
    x.semaine = [];
    for (let k = 0; k <= 6; k++) {
      const j = _recupsDecale_(lundi, k);
      if (j !== x.jour && j !== x.sauf && x.suite.indexOf(j) < 0 && a18(x.who, j)) x.semaine.push(j);
    }
    return x.suite.length > 0 || x.semaine.length > 0;
  });
}
function _echangesTexte18Proches_(prises) {
  return prises.map(function (x) {
    const autres = x.suite.length ? x.suite : x.semaine;
    return 'avec le 18 h du ' + _echangesJoli_(x.jour) + ' vous ferez deux 18 h '
      + (x.suite.length ? 'de suite' : 'la même semaine')
      + ' (vous êtes déjà de 18 h le ' + autres.map(_echangesJoli_).join(' et le ') + ')';
  }).join(' et ');
}
function _echangesQuestion18Proches_(prises) {
  return '[18H] Attention, ' + _echangesTexte18Proches_(prises) + '. Vous confirmez ?';
}
function _echangesTrace18Proches_(x) {
  return '⚠ deux 18 h ' + (x.suite.length ? 'de suite' : 'la même semaine') + ' pour ' + x.who + ' (' + [x.jour].concat(x.suite.length ? x.suite : x.semaine).sort().join(', ') + ')';
}

/* ── 1. CRÉER ───────────────────────────────────────────────────────────
   p = { type:'don'|'don18'|'echange'|'echange18', year, date, date2?, receveur }
   Le demandeur est user.id, point. Les contrôles d'applyModification sont
   joués en dryRun : un refus est renvoyé TOUT DE SUITE, rien n'est écrit. */
function creerEchange(user, p) {
  let type = String(p.type || '').trim();
  const year = Number(p.year) || TEST_YEAR;
  const date = String(p.date || '').trim();
  const date2 = String(p.date2 || '').trim();
  const receveur = String(p.receveur || '').trim();

  if (type !== 'don' && type !== 'don18' && type !== 'echange' && type !== 'echange18') throw new Error('Type de demande inconnu');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Date invalide');
  if ((type === 'echange' || type === 'echange18') && !/^\d{4}-\d{2}-\d{2}$/.test(date2)) throw new Error('Seconde date invalide');
  if (!receveur) throw new Error('Destinataire absent');
  if (receveur === user.id) throw new Error('On ne se propose pas ' + (_echangesEst18_(type) ? 'un 18 h' : 'une garde') + ' à soi-même');
  /* Circuit fermé (avant ouvrirEchanges) : le RECEVEUR aussi doit être
     autorisé — sinon il recevrait une notification pour un écran qu'il ne
     voit pas. Après ouverture, ce contrôle laisse tout passer. */
  if (!_echangesAutorise_({ id: receveur, role: 'mar' })) {
    throw new Error('Les échanges ne sont pas encore ouverts à ' + receveur);
  }
  /* (19/11/2026 — vu en réel, décision du responsable) INVERSER SES RÔLES D'UN JOUR.
     Un MAR de 18 h veut prendre la garde du collègue de garde ce même jour, qui
     ferait son 18 h. Donner son 18 h était refusé (le collègue n'est pas libre),
     et seul le collègue pouvait lancer le geste. Désormais, le don de ce 18 h à un
     collègue DE GARDE CE JOUR-LÀ propose d'inverser les rôles ([INV], renvoi avec
     accepteInversion) : la demande devient une « inversion », jouée comme le don
     de la garde du collègue au demandeur — mêmes contrôles à l'envoi et à
     l'acceptation, mêmes suites (repos, R, Réa 1, absences, 18 h repris). */
  if (type === 'don18' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    let cxInv = null;
    try { cxInv = _recupsContexte_(year); } catch (e) {}
    const chezLui = cxInv ? _recupsCase_(cxInv, receveur, date) : null;
    const chezMoi = cxInv ? _recupsCase_(cxInv, user.id, date) : null;
    if ((chezLui === 'G' || chezLui === 'G2') && _echanges18Code_(chezMoi) === '18') {
      if (p.accepteInversion !== true) {
        throw new Error('[INV] Le ' + _echangesDr_(receveur) + ' est de garde ce jour-là. Proposez-lui d\'inverser vos rôles : vous prenez sa garde et son repos du lendemain, le '
          + _echangesDr_(receveur) + ' fait votre 18 h.');
      }
      type = 'inversion';
    }
  }

  /* (25/11/2026) BOURSE : un échange proposé sur une offre en vitrine. Le
     receveur est le donneur de l'offre, la garde demandée en retour est celle
     de l'offre ; le donneur choisit ensuite (repondreEchange). */
  const offreId = String(p.offre || '').trim();
  if (offreId) _bourseControlerProposition_(user, offreId, type, receveur, date2);

  const demande = { TYPE: type, ANNEE: year, DATE: date, DATE2: _echangesEstDon_(type) ? '' : date2,
                    DEMANDEUR: user.id, RECEVEUR: receveur };
  /* (27/11/2026) Chacun doit pouvoir tenir ce qu'il reçoit (sans garde, hors contrat). */
  { const inapte = _echangesInapteDemande_(demande, user.id); if (inapte) throw new Error(inapte); }
  /* (12/11/2026 — diagnostic du 11/11) Une garde déjà passée ne se propose
     plus : le planning du passé se réécrivait et la paie recevait un mail.
     Le jour même reste permis. */
  /* (12/11/2026 — décision du responsable) Les gardes et les 18 h d'une année sans
     suivi des récupérations ne passent plus par l'application : voir _echangesFermee_. */
  const fermee = _echangesFermee_(demande);
  if (fermee) throw new Error(fermee + ' : voyez avec le responsable.');
  const passee = _echangesPassee_(demande, _recupsAujourdhui_());
  if (passee) throw new Error(passee + ' : ' + (_echangesEst18_(type) ? 'il' : 'elle') + ' ne peut plus être proposé' + (_echangesEst18_(type) ? '' : 'e') + '.');
  /* (12/11/2026 — vu dans le classeur réel) La même garde proposée deux fois
     au même collègue : deux demandes en attente, dont une promise à
     « impossible ». Proposer la même garde à un AUTRE collègue reste permis. */
  const jumelle = _echangesLignes_().lignes.find(l => String(l.ETAT) === 'attente'
    && String(l.TYPE) === type && Number(l.ANNEE) === year && String(l.DATE) === date
    && String(l.DATE2 || '') === demande.DATE2
    && String(l.DEMANDEUR) === user.id && String(l.RECEVEUR) === receveur);
  if (jumelle) throw new Error('Vous avez déjà proposé ' + (_echangesEst18_(type) ? 'ce 18 h' : 'cette garde')
    + ' au ' + _echangesDr_(receveur) + ' : la demande attend sa réponse.');
  // Contrôles joués DÈS LA CRÉATION (décision du 11/08) : mêmes juges que
  // l'écriture réelle, aucune duplication. Lève en cas de refus.
  /* (11/11/2026) Les absences des deux MAR ne bloquent plus à l'envoi : celles
     du demandeur lui sont demandées ici, celles du receveur le seront quand il
     acceptera. Tous les autres contrôles jouent comme avant. */
  const essai = _echangesJouer_(demande, { dryRun: true, ecraserAbsences: [user.id, receveur] });   // (29/11/2026) deux années : deux dons croisés
  const absMoi = _echangesAbsencesDe_(essai, user.id);
  const absLui = _echangesAbsencesDe_(essai, receveur);
  if (absMoi.length && p.accepteAbsence !== true) throw new Error(_echangesQuestionAbsence_(absMoi));

  /* (11/11/2026) Le don écraserait un 18 h du receveur : il passera au
     donneur. Rien ne part tant que le donneur ne l'a pas confirmé. Le préfixe
     [18] est lu par l'écran, qui demande la confirmation. */
  /* (19/11/2026 — vu en réel) Même règle pour un ÉCHANGE de gardes : le 18 h du
     collègue sur la garde qu'il reçoit (ou son lendemain) passe à celui qui
     propose ; le 18 h de celui qui propose sur la garde qu'il reçoit passe au
     collègue, qui le lit dans la proposition. */
  const menaces18 = (type === 'don' || type === 'echange') ? _echanges18Menaces_(year, date, receveur) : [];
  const menaces18Lui = type === 'echange' ? _echanges18Menaces_(_echangesParts_(demande).length > 1 ? _echangesAnneeDe_(demande.DATE2) : year, demande.DATE2, user.id) : [];
  if (menaces18.length && p.accepte18 !== true) {
    throw new Error('[18] Le ' + _echangesDr_(receveur) + ' est de 18 h le ' + menaces18.map(_echangesJoli_).join(' et le ')
      + (type === 'echange' ? ' : en échangeant, c\'est vous qui ferez ce 18 h.' : ' : en lui donnant cette garde, c\'est vous qui ferez ce 18 h.')
      + ' Confirmez pour envoyer la proposition.');
  }

  /* (12/11/2026) Semaine Réa 1 : ce que le demandeur prendrait dans la sienne
     lui est demandé ici ; le receveur sera prévenu, puis interrogé à l'acceptation. */
  const rea1 = _echangesRea1Prises_(demande, menaces18, menaces18Lui);
  const rea1Moi = rea1.filter(x => x.who === String(user.id)), rea1Lui = rea1.filter(x => x.who === receveur);
  // (18/11/2026) garde ou 18 h : prévenu, il confirme ; le receveur sera prévenu et interrogé à l'acceptation
  if (rea1Moi.length && p.accepteRea1 !== true) throw new Error(_echangesQuestionRea1_(rea1Moi));
  if (rea1Lui.length && p.accepteRea1Lui !== true) throw new Error(_echangesQuestionRea1Lui_(rea1Lui));   // (18/11/2026) l'envoyeur est prévenu

  /* (12/11/2026) Deux 18 h de suite ou la même semaine : même principe. */
  const proches = _echanges18Proches_(demande);
  const prochesMoi = proches.filter(x => x.who === String(user.id)), prochesLui = proches.filter(x => x.who === receveur);
  if (prochesMoi.length && p.accepte18h !== true) throw new Error(_echangesQuestion18Proches_(prochesMoi));

  /* (25/11/2026) Paire à éviter : ce que le demandeur prendrait la nuit où sa paire est de sortie. */
  const coupleMoi = _echangesCouple_(demande).filter(x => x.who === String(user.id));
  if (coupleMoi.length && p.accepteCouple !== true) throw new Error(_echangesQuestionCouple_(coupleMoi));

  const id = 'E' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const sh = _echangesFeuille_();
  const ligne = sh.getLastRow() + 1;
  const plage = sh.getRange(ligne, 1, 1, ECHANGES_ENTETE.length);
  try { plage.setNumberFormat('@'); } catch (e) {}   // ceinture : l'onglet hérité d'avant le correctif n'est pas en texte
  plage.setValues([[id, _echangesMaintenant_(), type, year, date, demande.DATE2,
                    user.id, receveur, 'attente', '', '', absMoi.length ? '[ABS-OK]' : '', offreId, '', '']]);
  logAction('creerEchange ' + id + ' — ' + type + ' ' + date + (demande.DATE2 ? '/' + demande.DATE2 : '')
    + ' | ' + user.id + ' -> ' + receveur);

  _echangesVersKV_();
  notifierPush_(
    type === 'inversion' ? 'Proposition d\'inversion' : type === 'don' ? 'Proposition de garde' : type === 'don18' ? 'Proposition de 18 h' : type === 'echange18' ? 'Proposition d\'échange de 18 h' : 'Proposition d\'échange',
    (type === 'inversion'
      ? _echangesDr_(user.id) + ' vous propose d\'inverser vos rôles du ' + _echangesJoli_(date) + ' : le ' + _echangesDr_(user.id) + ' prend votre garde, vous faites son 18 h.'
      : type === 'don18'
      ? _echangesDr_(user.id) + ' vous propose son 18 h du ' + _echangesJoli_(date) + '.'
      : type === 'don'
      ? _echangesDr_(user.id) + ' vous propose sa garde du ' + _echangesJoli_(date) + '.'
        + (menaces18.length ? ' En acceptant, votre 18 h du ' + menaces18.map(_echangesJoli_).join(' et du ') + ' passe au ' + _echangesDr_(user.id) + '.' : '')
        + (absLui.length ? ' Attention, vous êtes noté ' + _echangesTexteAbsences_(absLui) + '.' : '')
      : type === 'echange18'
        ? _echangesDr_(user.id) + ' vous propose son 18 h du ' + _echangesJoli_(date) + ' contre le vôtre du ' + _echangesJoli_(demande.DATE2) + '.'
        : _echangesDr_(user.id) + ' vous propose sa garde du ' + _echangesJoli_(date) + ' contre la vôtre du ' + _echangesJoli_(demande.DATE2) + '.'
          + (menaces18.length ? ' En acceptant, votre 18 h du ' + menaces18.map(_echangesJoli_).join(' et du ') + ' passe au ' + _echangesDr_(user.id) + '.' : '')
          + (menaces18Lui.length ? ' En acceptant, vous ferez aussi son 18 h du ' + menaces18Lui.map(_echangesJoli_).join(' et du ') + '.' : '')
          + (absLui.length ? ' Attention, vous êtes noté ' + _echangesTexteAbsences_(absLui) + '.' : ''))
      + (rea1Lui.length ? ' Attention, ' + _echangesTexteRea1_(rea1Lui) + '.' : '')
      + (prochesLui.length ? ' Attention, ' + _echangesTexte18Proches_(prochesLui) + '.' : '')
      + _echangesMentionDepot_(),   // (15/11/2026) dépôt sans course : on ne peut pas encore accepter
    './index.html', { id: receveur, pastille: _echangesEnAttentePour_(receveur) });
  return { id: id, type: type };   // (19/11/2026) un don de 18 h peut être devenu une inversion
}

/* ── 2. RÉPONDRE ────────────────────────────────────────────────────────
   p = { id, reponse:'accepter'|'refuser' } — seul le RECEVEUR répond. */
function repondreEchange(user, p) {
  const id = String(p.id || '').trim();
  const reponse = String(p.reponse || '').trim();
  if (reponse !== 'accepter' && reponse !== 'refuser') throw new Error('Réponse inconnue');

  const { sh, lignes } = _echangesLignes_();
  const d = lignes.find(l => String(l.ID) === id);
  if (!d) throw new Error('Demande introuvable');
  if (String(d.RECEVEUR) !== user.id) throw new Error('Seul le destinataire peut répondre à cette demande');
  /* (29/11/2026 — vu en réel le 20/11) La même acceptation reçue deux fois (la page
     renvoie une fois, en silence, une requête dont la réponse s'est perdue) : la
     seconde n'est pas une erreur, la demande est déjà faite. Rien n'est rejoué. */
  if (reponse === 'accepter' && String(d.ETAT) === 'acceptee') {
    logAction('repondreEchange ' + id + ' — déjà acceptée, réponse reçue une seconde fois : rien rejoué');
    return { etat: 'acceptee', deja: true };
  }
  if (String(d.ETAT) !== 'attente') throw new Error('Demande déjà ' + d.ETAT + ' — plus rien à répondre');

  const colEtat = ECHANGES_ENTETE.indexOf('ETAT') + 1;
  const colRep  = ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1;
  const colInfo = ECHANGES_ENTETE.indexOf('INFO') + 1;

  if (reponse === 'refuser') {
    sh.getRange(d._row, colEtat).setValue('refusee');
    sh.getRange(d._row, colRep).setValue(_echangesMaintenant_());
    logAction('repondreEchange ' + id + ' — refusée par ' + user.id);
    _echangesVersKV_();
    notifierPush_('Proposition déclinée',
      _echangesDr_(d.RECEVEUR) + ' a décliné votre proposition du ' + _echangesJoli_(d.DATE) + '.',
      './index.html', { id: String(d.DEMANDEUR) });
    return { etat: 'refusee' };
  }

  /* (15/11/2026) Dépôt sans course : on refuse, on n'accepte pas avant l'heure
     des réponses — pour personne, comité compris. La demande reste en attente. */
  const etatEch = _echangesEtat_();
  if (_echangesEnDepot_(etatEch)) {
    throw new Error('Accepter s\'ouvre le ' + _echangesQuandFr_(_echangesOuvertureMs_(etatEch.reponses))
      + ', pour tout le monde en même temps. Vous pouvez déjà refuser.');
  }

  // ACCEPTER : rejouer TOUS les contrôles, pour de vrai cette fois.
  // Le planning a pu bouger depuis la création : un refus ici ne casse
  // rien — état `impossible`, grille intacte, les deux MAR prévenus.
  // (11/11/2026) Les R des deux MAR AVANT le geste : un R écrasé sera reposé.
  /* (11/11/2026) Le receveur noté absent un jour que le geste lui fait prendre :
     on lui pose la question AVANT d'écrire (préfixe [ABS], demande toujours en
     attente). Il renvoie avec accepteAbsence s'il confirme. Les jours du
     demandeur ne sont écrasables que s'il les a confirmés à l'envoi ([ABS-OK]). */
  /* (12/11/2026) Garde passée entre la proposition et la réponse : rien ne
     s'écrit dans le planning, la demande se ferme « sans objet ». */
  const passee = _echangesPassee_(d, _recupsAujourdhui_()) || _echangesFermee_(d);
  if (passee) {
    sh.getRange(d._row, colEtat).setValue('sansobjet');
    sh.getRange(d._row, colRep).setValue(_echangesMaintenant_());
    sh.getRange(d._row, colInfo).setValue(passee);
    logAction('repondreEchange ' + id + ' — SANS OBJET : ' + passee);
    _echangesVersKV_();
    return { etat: 'sansobjet', error: passee };
  }
  /* (27/11/2026) Chacun doit toujours pouvoir tenir ce qu'il reçoit : la fiche d'un
     MAR a pu changer depuis la proposition. La demande reste en attente. */
  { const inapte = _echangesInapteDemande_(d, user.id); if (inapte) throw new Error(inapte); }
  const ecraser = [String(d.RECEVEUR)].concat(/\[ABS-OK\]/.test(String(d.INFO)) ? [String(d.DEMANDEUR)] : []);
  if (p.accepteAbsence !== true) {
    let essai = null;
    try { essai = _echangesJouer_(d, { dryRun: true, ecraserAbsences: ecraser }); } catch (e) { essai = null; }   // le refus est rejoué et tracé juste en dessous
    const absLui = essai ? _echangesAbsencesDe_(essai, d.RECEVEUR) : [];
    if (absLui.length) throw new Error(_echangesQuestionAbsence_(absLui));
  }
  /* (12/11/2026) Semaine Réa 1 du receveur : même principe, préfixe [REA1],
     renvoi avec accepteRea1. La question n'est posée que si le geste passerait :
     une demande devenue impossible suit son chemin habituel, juste en dessous. */
  /* (18/11/2026) Garde ou 18 h dans sa semaine Réa 1 : prévenu, il confirme
     (question [REA1], renvoi avec accepteRea1) — plus de refus. */
  {
    const r1 = _echangesRea1Prises_(d, []).filter(x => x.who === String(d.RECEVEUR));
    if (r1.length && p.accepteRea1 !== true) {
      let passe = true;
      try { _echangesJouer_(d, { dryRun: true, ecraserAbsences: ecraser }); } catch (e) { passe = false; }
      if (passe) throw new Error(_echangesQuestionRea1_(r1));
    }
  }
  /* (12/11/2026) Deux 18 h de suite ou la même semaine pour le receveur :
     préfixe [18H], renvoi avec accepte18h — posé seulement si le geste passerait.
     Relevé AVANT d'écrire : il sert aussi au suivi de la demande. */
  const proches18 = _echanges18Proches_(d);
  if (p.accepte18h !== true) {
    const p18 = proches18.filter(x => x.who === String(d.RECEVEUR));
    if (p18.length) {
      let passe = true;
      try { _echangesJouer_(d, { dryRun: true, ecraserAbsences: ecraser }); } catch (e) { passe = false; }
      if (passe) throw new Error(_echangesQuestion18Proches_(p18));
    }
  }
  /* (25/11/2026) Paire à éviter, pour le receveur : même principe, posé seulement si le geste passerait. */
  if (p.accepteCouple !== true) {
    const cp = _echangesCouple_(d).filter(x => x.who === String(d.RECEVEUR));
    if (cp.length) {
      let passe = true;
      try { _echangesJouer_(d, { dryRun: true, ecraserAbsences: ecraser }); } catch (e) { passe = false; }
      if (passe) throw new Error(_echangesQuestionCouple_(cp));
    }
  }
  const releves = _echangesReleves_(d);   // (29/11/2026) une année, ou les deux
  let geste = null;
  try {
    geste = _echangesJouer_(d, { par: String(d.RECEVEUR) + ' (accepte la demande de ' + String(d.DEMANDEUR) + ')', ecraserAbsences: ecraser });
  } catch (err) {
    /* (29/11/2026 — vu en réel le 20/11) Une demande acceptée par une première
       exécution, rejouée par une seconde : le don était fait, la seconde a écrit
       « impossible » par-dessus et prévenu les deux MAR d'un échec qui n'en était
       pas un. On relit l'état : une demande déjà close n'est jamais réécrite. */
    let etatLu = 'attente';
    try { SpreadsheetApp.flush(); etatLu = String(sh.getRange(d._row, colEtat).getValue() || '').trim() || 'attente'; } catch (eL) {}
    if (etatLu !== 'attente') {
      logAction('repondreEchange ' + id + ' — déjà ' + etatLu + ', échec de la seconde réponse ignoré : ' + err.message);
      return etatLu === 'acceptee' ? { etat: 'acceptee', deja: true } : { etat: etatLu, error: 'Demande déjà ' + etatLu };
    }
    sh.getRange(d._row, colEtat).setValue('impossible');
    sh.getRange(d._row, colRep).setValue(_echangesMaintenant_());
    sh.getRange(d._row, colInfo).setValue(String(err.message).slice(0, 200));
    logAction('repondreEchange ' + id + ' — IMPOSSIBLE : ' + err.message);
    _echangesVersKV_();
    const corps = 'Le planning a changé depuis la proposition du ' + _echangesJoli_(d.DATE) + ' : ' + err.message;
    notifierPush_('Échange impossible', corps, './index.html', { id: String(d.DEMANDEUR) });
    notifierPush_('Échange impossible', corps, './index.html', { id: String(d.RECEVEUR) });
    return { etat: 'impossible', error: String(err.message) };
  }

  // (11/11/2026) Récupérations et 18 h : mêmes suites pour un geste du comité
  // (appliquerGesteComite_) — une seule source, _gesteSuites_.
  const suites = _echangesSuites_(releves, String(d.RECEVEUR) + ' (accepte ' + d.ID + ')');
  const rInfos = suites.rInfos;

  sh.getRange(d._row, colEtat).setValue('acceptee');
  sh.getRange(d._row, colRep).setValue(_echangesMaintenant_());
  // (11/11/2026) Les absences effacées, confirmées par le MAR, figurent dans le suivi de la demande.
  const infos = (geste._absencesEcrasees || []).map(a => a.code + ' du ' + a.jour + ' effacé (' + a.who + ', confirmé)').concat(suites.infos)
    .concat(proches18.map(_echangesTrace18Proches_));   // (12/11/2026) deux 18 h rapprochés, confirmés par le MAR
  if (infos.length) sh.getRange(d._row, colInfo).setValue(infos.join(' · ').slice(0, 200));
  logAction('repondreEchange ' + id + ' — acceptée' + (infos.length ? ' | ' + infos.join(' · ') : ''));
  // (25/11/2026) Bourse : l'offre se clôt, les autres échanges proposés dessus sont fermés et leurs auteurs prévenus.
  if (String(d.OFFRE || '').trim()) _bourseConclure_(String(d.OFFRE).trim(), d);
  // (12/11/2026) Les autres demandes en attente sur une garde qui vient de bouger se ferment seules.
  _echangesSansObjet_();
  // (27/11/2026) Une demande de temps partiel en attente sur un jour que ce geste vient d'occuper est retirée.
  releves.forEach(function (x) { try { if (typeof tpDemandesCaduques_ === 'function') tpDemandesCaduques_(Number(x.part.ANNEE)); } catch (eTp) {} });
  _echangesVersKV_();

  let corps = (d.TYPE === 'inversion')
    ? 'Rôles inversés le ' + _echangesJoli_(d.DATE) + ' : le ' + _echangesDr_(d.DEMANDEUR) + ' prend la garde, le ' + _echangesDr_(d.RECEVEUR) + ' fait le 18 h.'
    : (d.TYPE === 'don18')
    ? 'Le 18 h du ' + _echangesJoli_(d.DATE) + ' passe du ' + _echangesDr_(d.DEMANDEUR) + ' au ' + _echangesDr_(d.RECEVEUR) + '.'
    : (d.TYPE === 'don')
    ? 'La garde du ' + _echangesJoli_(d.DATE) + ' passe du ' + _echangesDr_(d.DEMANDEUR) + ' au ' + _echangesDr_(d.RECEVEUR) + '.'
    : (d.TYPE === 'echange18')
    ? '18 h échangés : le ' + _echangesDr_(d.DEMANDEUR) + ' fait le ' + _echangesJoli_(d.DATE2) + ', le ' + _echangesDr_(d.RECEVEUR) + ' fait le ' + _echangesJoli_(d.DATE) + '.'
    : 'Gardes échangées : le ' + _echangesDr_(d.DEMANDEUR) + ' prend le ' + _echangesJoli_(d.DATE2) + ', le ' + _echangesDr_(d.RECEVEUR) + ' prend le ' + _echangesJoli_(d.DATE) + '.';
  rInfos.forEach(r => { if (r.fait && !r.neuf) corps += ' La récupération du ' + _echangesJoli_(r.dateR) + ' est transférée.'; });
  // (27/11/2026) Un don (garde ou 18 h, ciblé ou pris dans la bourse) se confirme « Don confirmé » :
  // « Échange confirmé » laissait croire au donneur qu'il avait reçu une garde en retour.
  const titre = (d.TYPE === 'don' || d.TYPE === 'don18') ? 'Don confirmé' : 'Échange confirmé';
  notifierPush_(titre, corps, './index.html', { id: String(d.DEMANDEUR) });
  notifierPush_(titre, corps, './index.html', { id: String(d.RECEVEUR) });

  // Aucune date possible pour un R neuf : la trace est laissée par _gesteSuites_
  // (l'onglet Statuts le montre, calculé).
  return { etat: 'acceptee', r: rInfos };
}

/* ── 2 bis. ANNULER (11/11/2026 — demande du responsable) ─────────────
   p = { id } — seul le DEMANDEUR annule, et seulement une demande encore en
   attente. Rien n'est écrit dans le planning : la demande passe à « annulée »,
   le collègue est prévenu et sa pastille se met à jour. */
function annulerEchange(user, p) {
  const id = String(p.id || '').trim();
  const { sh, lignes } = _echangesLignes_();
  const d = lignes.find(l => String(l.ID) === id);
  if (!d) throw new Error('Demande introuvable');
  if (String(d.DEMANDEUR) !== user.id) throw new Error('Seul celui qui a fait la proposition peut l\'annuler');
  if (String(d.ETAT) !== 'attente') throw new Error('Demande déjà ' + d.ETAT + ' — plus rien à annuler');
  sh.getRange(d._row, ECHANGES_ENTETE.indexOf('ETAT') + 1).setValue('annulee');
  sh.getRange(d._row, ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1).setValue(_echangesMaintenant_());
  logAction('annulerEchange ' + id + ' — annulée par ' + user.id);
  _echangesVersKV_();
  notifierPush_('Proposition annulée',
    _echangesDr_(d.DEMANDEUR) + ' a annulé sa proposition du ' + _echangesJoli_(d.DATE) + '.',
    './index.html', { id: String(d.RECEVEUR), pastille: _echangesEnAttentePour_(String(d.RECEVEUR)) });
  return { etat: 'annulee' };
}

/* ── 2 ter. SANS OBJET (12/11/2026 — diagnostic du 11/11) ──────────────
   Une demande en attente ne suivait pas le planning : garde proposée à deux
   collègues, le premier accepte, la seconde restait « en attente » avec sa
   pastille et finissait en « impossible » au clic. Le responsable en a fermé
   trois à la main le 11/11.
   Une demande n'a plus d'objet quand :
   - la garde (ou le 18 h) proposée est passée ;
   - le demandeur ne tient plus ce qu'il propose ;
   - pour un échange, le receveur ne tient plus ce qui est demandé en retour.
   Elle passe alors à l'état `sansobjet`, motif dans INFO. Aucune notification
   (décision du 12/11) : personne n'a rien à faire. Une grille illisible ou une
   case introuvable ne décide RIEN : la demande reste en attente.
   Appelée après chaque geste réussi (acceptation, don ou échange du comité) et
   par le passage horaire, qui rattrape les autres chemins. Renvoie le nombre
   de demandes fermées ; l'appelant pousse la copie rapide. */
function _echangesPassee_(d, auj) {
  const est18 = _echangesEst18_(d.TYPE);
  const dit = function (ds) { return est18 ? 'Le 18 h du ' + _echangesJoli_(ds) + ' est déjà passé'
                                           : 'La garde du ' + _echangesJoli_(ds) + ' est déjà passée'; };
  if (String(d.DATE) < auj) return dit(String(d.DATE));
  if (!_echangesEstDon_(d.TYPE) && String(d.DATE2 || '') && String(d.DATE2) < auj) return dit(String(d.DATE2));
  return '';
}
/* (12/11/2026 — décision du responsable) LES GARDES ET LES 18 H D'UNE ANNÉE SANS
   SUIVI DES RÉCUPÉRATIONS NE S'ÉCHANGENT PAS ENTRE MAR. En pratique : le planning 2026,
   seul à ne pas avoir d'onglet LIENS_R (il court jusqu'au dimanche 3 janvier
   2027). Deux raisons, toutes deux vues en réel :
   - la récupération d'un samedi n'y suit pas la garde (« R non transféré, pas
     de lien 2026 », 11/11) : chaque don laissait un R à replacer à la main ;
   - la garde du dernier jour ne peut pas changer de mains, son repos tombant
     dans l'onglet de l'année suivante (diagnostic du 11/11).
   Plutôt que de toucher au juge des modifications de garde à sept semaines de
   la bascule, ces gardes repassent par le responsable, qui garde ainsi la main
   sur le planning 2026 jusqu'à sa clôture.
   Le critère est l'EXISTENCE de l'onglet LIENS_R_{année}, jamais un millésime
   écrit dans le code : toute année générée par le portail l'a.
   Les 18 h sont bloqués AUSSI (décision du responsable, le même jour : « tout
   est bloqué en 2026, gardes comme 18 ») : une seule règle, simple à dire à
   l'équipe. Seuls les gestes du comité (page admin) ne sont pas concernés.
   Renvoie le motif en clair, ou '' si l'année est ouverte. Classeur illisible :
   on ne ferme rien. */
function _echangesFermee_(d) {
  /* (29/11/2026) Échange entre deux années : les DEUX doivent être ouvertes. */
  const annees = _echangesParts_(d).map(function (p) { return Number(p.ANNEE); });
  for (let i = 0; i < annees.length; i++) {
    const y = annees[i];
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss.getSheetByName('GARDES_' + y)) continue;            // année absente ou archivée : d'autres contrôles le disent
      if (ss.getSheetByName('LIENS_R_' + y)) continue;
    } catch (e) { continue; }
    return 'Les gardes et les 18 h de ' + y + ' ne s\'échangent pas dans l\'application';
  }
  return '';
}
function _echangesMotifSansObjet_(d, cx, auj) {
  const passee = _echangesPassee_(d, auj) || _echangesFermee_(d);
  if (passee) return passee;
  if (!cx) return '';
  /* (19/11/2026) Inversion : le demandeur doit tenir encore son 18 h, le receveur sa garde. */
  if (d.TYPE === 'inversion') {
    const a = _recupsCase_(cx, String(d.DEMANDEUR), String(d.DATE)), b = _recupsCase_(cx, String(d.RECEVEUR), String(d.DATE));
    if (a !== null && _echanges18Code_(a) !== '18') return 'Le ' + _echangesDr_(d.DEMANDEUR) + ' n\'a plus le 18 h du ' + _echangesJoli_(d.DATE);
    if (b !== null && b !== 'G' && b !== 'G2') return 'Le ' + _echangesDr_(d.RECEVEUR) + ' n\'a plus la garde du ' + _echangesJoli_(d.DATE);
    return '';
  }
  const est18 = _echangesEst18_(d.TYPE);
  const tient = function (id, ds) {
    const v = _recupsCase_(cx, id, ds);
    if (v === null) return null;                       // ligne ou date introuvable : on ne décide pas
    return est18 ? _echanges18Code_(v) === '18' : (v === 'G' || v === 'G2');
  };
  const dit = function (id, ds) { return 'Le ' + _echangesDr_(id) + ' n\'a plus ' + (est18 ? 'le 18 h' : 'la garde') + ' du ' + _echangesJoli_(ds); };
  if (tient(String(d.DEMANDEUR), String(d.DATE)) === false) return dit(String(d.DEMANDEUR), String(d.DATE));
  if (!_echangesEstDon_(d.TYPE) && tient(String(d.RECEVEUR), String(d.DATE2)) === false) return dit(String(d.RECEVEUR), String(d.DATE2));
  return '';
}
function _echangesSansObjet_() {
  let fermees = 0;
  try {
    SpreadsheetApp.flush();                            // les écritures du geste d'abord, la relecture ensuite
    const { sh, lignes } = _echangesLignes_();
    const attente = lignes.filter(function (d) { return String(d.ETAT) === 'attente'; });
    if (!sh || !attente.length) return 0;
    const auj = _recupsAujourdhui_();
    const grilles = {};
    const grille = function (y) {
      if (!(y in grilles)) { try { grilles[y] = _recupsContexte_(y); } catch (e) { grilles[y] = null; } }
      return grilles[y];
    };
    const colEtat = ECHANGES_ENTETE.indexOf('ETAT') + 1;
    const colRep  = ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1;
    const colInfo = ECHANGES_ENTETE.indexOf('INFO') + 1;
    attente.forEach(function (d) {
      /* (29/11/2026) Échange entre deux années : chaque garde est cherchée dans son année. */
      let motif = '';
      const morceaux = _echangesParts_(d);
      if (morceaux.length === 1) motif = _echangesMotifSansObjet_(d, grille(Number(d.ANNEE)), auj);
      else morceaux.some(function (p) { motif = _echangesMotifSansObjet_(p, grille(Number(p.ANNEE)), auj); return !!motif; });
      if (!motif) return;
      sh.getRange(d._row, colEtat).setValue('sansobjet');
      sh.getRange(d._row, colRep).setValue(_echangesMaintenant_());
      sh.getRange(d._row, colInfo).setValue(motif.slice(0, 200));
      logAction('echanges ' + d.ID + ' — sans objet : ' + motif);
      fermees++;
    });
  } catch (e) { try { logAction('_echangesSansObjet_ — erreur : ' + e.message); } catch (e2) {} }
  return fermees;
}

/* (25/11/2026 — décision du responsable) PAIRE À ÉVITER. Deux MAR inscrits dans CONFIG /
   PAIRES_A_EVITER ne doivent pas être de sortie la même nuit (garde, ou garde + 18 h). Le
   générateur le tient ; entre MAR, ce n'est pas bloqué — si les deux le veulent, c'est leur
   choix — mais celui qui PREND une garde ou un 18 h cette nuit-là en est prévenu et confirme.
   Renvoie [{ who, date, autre, quoi }] : ce que chacun recevrait par le geste, la nuit où sa
   paire est de garde ou de 18 h. L'autre partie du geste n'est jamais comptée : elle quitte
   cette nuit-là. Sans paire configurée, ou classeur illisible : rien. */
function _echangesCouple_(d) {
  { const ps = _echangesParts_(d); if (ps.length > 1) return ps.reduce(function (acc, p) { return acc.concat(_echangesCouple_(p)); }, []); }   // (29/11/2026) deux années
  if (typeof getPairesEvitees !== 'function') return [];
  let m = null;
  try { m = getPairesEvitees(); } catch (e) { return []; }
  if (!m || !Object.keys(m).length) return [];
  let cx = null;
  try { cx = _recupsContexte_(Number(d.ANNEE)); } catch (e) { return []; }
  const t = String(d.TYPE), A = String(d.DEMANDEUR), B = String(d.RECEVEUR);
  const recus = [];
  if (t === 'don' || t === 'don18') recus.push({ who: B, date: String(d.DATE) });
  else if (t === 'inversion') { recus.push({ who: A, date: String(d.DATE) }); recus.push({ who: B, date: String(d.DATE) }); }
  else if (t === 'echange' || t === 'echange18') { recus.push({ who: B, date: String(d.DATE) }); recus.push({ who: A, date: String(d.DATE2) }); }
  const out = [];
  recus.forEach(function (r) {
    const autres = m[String(r.who).toUpperCase()];
    if (!autres) return;
    autres.forEach(function (x) {
      if (x === A || x === B) return;
      const v = _recupsCase_(cx, x, r.date);
      if (v === 'G' || v === 'G2') out.push({ who: r.who, date: r.date, autre: x, quoi: 'de garde' });
      else if (_echanges18Code_(v) === '18') out.push({ who: r.who, date: r.date, autre: x, quoi: 'de 18 h' });
    });
  });
  return out;
}
function _echangesQuestionCouple_(liste) {
  return '[COUPLE] Attention, ' + liste.map(function (x) {
    return 'le ' + _echangesDr_(x.autre) + ' est ' + x.quoi + ' le ' + _echangesJoli_(x.date);
  }).join(', et ') + ' : vous seriez tous les deux de sortie cette nuit-là. Vous confirmez ?';
}

/* ═══════════════════════════════════════════════════════════════════════
   (25/11/2026) BOURSE AUX GARDES — décisions du responsable du 24/11/2026
   ═══════════════════════════════════════════════════════════════════════
   On ne vise plus un collègue : on met sa garde (ou son 18 h) en vitrine, un
   jour à la fois. Tous les MAR la voient. Le donneur dit ce qu'il accepte :
   « don », « echange » ou « deux ».
   - Don : le premier qui la prend l'obtient (prendreBourse). C'est un don
     ordinaire, joué à l'instant même par le chemin de repondreEchange :
     mêmes contrôles, mêmes questions au preneur (absences, Réa 1, 18 h
     rapprochés), mêmes suites (repos, R, 18 h, historique).
   - Échange : on propose une de ses gardes sur l'offre (creerEchange avec
     `offre`) ; le donneur choisit parmi les propositions (repondreEchange).
   - Une offre conclue ferme les autres propositions faites dessus ; leurs
     auteurs sont prévenus.
   - Le donneur peut retirer son offre tant qu'elle n'est pas conclue.
   Une offre n'expire pas. Elle se ferme « sans objet » quand le donneur ne
   tient plus la garde ou quand la garde est passée (_echangesSansObjet_).
   Ligne d'une offre : TYPE bourse | bourse18, RECEVEUR vide, MODE, SOUHAIT.
   Les demandes liées (don pris, échange proposé) portent son ID dans OFFRE.
   (27/11/2026 — décision du responsable, vu en réel : un accord entre deux MAR
   doublé par un troisième plus rapide) OFFRE RÉSERVÉE : le donneur peut viser
   un collègue. Son identifiant va dans RECEVEUR. Lui seul voit l'offre (le
   relais la cache aux autres) et lui seul peut la prendre ou proposer un
   échange. Elle n'expire pas et reste réservée jusqu'à ce que le donneur la
   retire. Le collègue peut la décliner (declinerBourse) : l'offre se ferme,
   le donneur est prévenu et peut la redéposer. */
const BOURSE_MODES = { don: 1, echange: 1, deux: 1 };

function _bourseOffre_(lignes, id) {
  const o = lignes.find(l => String(l.ID) === String(id));
  if (!o || !_bourseEst_(o.TYPE)) throw new Error('Offre introuvable');
  return o;
}
function _bourseQuoi_(type) { return String(type) === 'bourse18' ? 'le 18 h' : 'la garde'; }
/* ═══ (27/11/2026) QUI PEUT RECEVOIR UNE GARDE OU UN 18 H ═════════════════
   DÉFAUT TROUVÉ AUX SCÉNARIOS DE VIE RÉELLE : rien ne contrôlait le preneur. Avec
   la bourse, où tout le monde voit la vitrine, un MAR noté « sans garde » prenait
   une garde, et un MAR dont le contrat était fini en prenait une un mois après son
   départ. Décision du responsable : blocage, avec un message.
     · garde  : refusée à un MAR sans garde (no_garde) ou 18 h seulement (only_18) ;
     · garde ou 18 h : refusé hors de ses dates de contrat (date_debut, date_fin),
       SAUF si sa case du jour porte le statut A — « absent de jour, garde
       possible » (décision du 08/11/2026).
   Les règles vivent dans MEDECINS (colonnes), jamais ici. Renvoie le motif du refus,
   ou '' si rien ne s'y oppose. `moi` : le message s'adresse à l'intéressé. */
function _echangesInapte_(id, ds, est18, moi, cx) {
  let f = null;
  try { if (typeof getMedecinFlags === 'function') f = getMedecinFlags(); } catch (e) {}
  if (!f) return '';
  id = String(id);
  const qui = moi ? 'Vous' : 'Le ' + _echangesDr_(id);
  const quoi = est18 ? 'ce 18 h' : 'cette garde';
  const a = moi ? 'vous' : 'lui';
  if (!est18 && ((f.noGarde && f.noGarde.has(id)) || (f.only18 && f.only18.has(id))))
    return qui + (moi ? ' ne faites' : ' ne fait') + ' pas de gardes : ' + quoi + ' ne peut pas ' + a + ' être attribuée. Voyez avec le responsable.';
  const dd = (f.dateDebut || {})[id], df = (f.dateFin || {})[id];
  if ((dd && ds < dd) || (df && ds >= df)) {
    let statut = '';
    try { statut = String(_recupsCase_(cx || _recupsContexte_(Number(ds.slice(0, 4))), id, ds) || ''); } catch (e) {}
    if (statut !== 'A')
      return qui + (moi ? ' n\'êtes' : ' n\'est') + ' pas en poste le ' + _echangesJoli_(ds) + ' : ' + quoi + ' ne peut pas ' + a + ' être attribué' + (est18 ? '' : 'e') + '. Voyez avec le responsable.';
  }
  return '';
}
/* Ce que chacun REÇOIT dans une demande : [{ who, date, est18 }]. */
function _echangesRecus_(d) {
  const t = String(d.TYPE), A = String(d.DEMANDEUR), B = String(d.RECEVEUR), d1 = String(d.DATE), d2 = String(d.DATE2 || '');
  if (t === 'don') return [{ who: B, date: d1, est18: false }];
  if (t === 'don18') return [{ who: B, date: d1, est18: true }];
  if (t === 'echange') return [{ who: B, date: d1, est18: false }, { who: A, date: d2, est18: false }];
  if (t === 'echange18') return [{ who: B, date: d1, est18: true }, { who: A, date: d2, est18: true }];
  if (t === 'inversion') return [{ who: A, date: d1, est18: false }, { who: B, date: d1, est18: true }];
  return [];
}
/* Premier motif de refus d'une demande, vu par `moiId` ; '' si tout le monde peut. */
function _echangesInapteDemande_(d, moiId) {
  const recus = _echangesRecus_(d);
  for (let i = 0; i < recus.length; i++) {
    const m = _echangesInapte_(recus[i].who, recus[i].date, recus[i].est18, recus[i].who === String(moiId));
    if (m) return m;
  }
  return '';
}

/* (27/11/2026) Offre réservée à un autre que moi : ni prise ni échange. */
function _bourseReserveeAilleurs_(o, user) {
  const r = String(o.RECEVEUR || '').trim();
  return r !== '' && r !== user.id;
}

/* Déposer : p = { year, date, mode, souhait, reserve? } — reserve = identifiant du collègue vise (27/11/2026) */
function deposerBourse(user, p) {
  const year = Number(p.year) || TEST_YEAR;
  const date = String(p.date || '').trim();
  const mode = String(p.mode || 'deux').trim();
  const souhait = String(p.souhait || '').trim().slice(0, 80);
  const reserve = String(p.reserve || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Date invalide');
  if (!BOURSE_MODES[mode]) throw new Error('Choix inconnu : don, échange ou les deux');
  if (reserve === user.id) throw new Error('On ne se réserve pas sa propre offre');
  let cx = null;
  try { cx = _recupsContexte_(year); } catch (e) {}
  const v = cx ? _recupsCase_(cx, user.id, date) : null;
  if (v === null) throw new Error('Planning ' + year + ' illisible : réessayez plus tard');
  if (reserve) {
    if (_recupsCase_(cx, reserve, date) === null) throw new Error('Collègue inconnu dans le planning ' + year);
    if (!_echangesAutorise_({ id: reserve, role: 'mar' })) throw new Error('Les échanges ne sont pas encore ouverts à ' + reserve);
  }
  const type = (v === 'G' || v === 'G2') ? 'bourse' : (_echanges18Code_(v) === '18' ? 'bourse18' : '');
  if (!type) throw new Error('Vous n\'avez ni garde ni 18 h le ' + _echangesJoli_(date));
  if (reserve) {   // (27/11/2026) le collègue visé doit pouvoir la tenir
    const inapteR = _echangesInapte_(reserve, date, type === 'bourse18', false, cx);
    if (inapteR) throw new Error(inapteR);
  }
  const offre = { TYPE: type, ANNEE: year, DATE: date, DATE2: '' };
  const fermee = _echangesFermee_(offre);
  if (fermee) throw new Error(fermee + ' : voyez avec le responsable.');
  const passee = _echangesPassee_(offre, _recupsAujourdhui_());
  if (passee) throw new Error(passee + '.');
  const deja = _echangesLignes_().lignes.find(l => String(l.ETAT) === 'attente' && _bourseEst_(l.TYPE)
    && String(l.DEMANDEUR) === user.id && Number(l.ANNEE) === year && String(l.DATE) === date && String(l.TYPE) === type);
  if (deja) throw new Error('Cette offre est déjà en vitrine.');

  const id = 'B' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const sh = _echangesFeuille_();
  const plage = sh.getRange(sh.getLastRow() + 1, 1, 1, ECHANGES_ENTETE.length);
  try { plage.setNumberFormat('@'); } catch (e) {}
  plage.setValues([[id, _echangesMaintenant_(), type, year, date, '', user.id, reserve, 'attente', '', '', '', '', mode, souhait]]);
  logAction('deposerBourse ' + id + ' — ' + type + ' ' + date + ' | ' + user.id + ' (' + mode + ')' + (reserve ? ' réservée à ' + reserve : ''));
  _echangesVersKV_();
  /* (29/11/2026) La notification dit la ligne et le jour de la semaine : « sa garde de Réa du
     mardi 2 mars ». Avant, « sa garde du 02/03/2027 » obligeait à ouvrir la bourse pour savoir
     si c'était un samedi, en Réa ou en Mater/Bloc. */
  const quoi = type === 'bourse18' ? 'son 18 h' : (v === 'G2' ? 'sa garde Mater/Bloc' : 'sa garde de Réa');
  const genre = mode === 'don' ? ' (don).' : mode === 'echange' ? ' (échange' + (souhait ? ', ' + souhait : '') + ').' : ' (don ou échange).';
  /* (27/11/2026) Réservée : seul le collègue vise est prévenu. Sinon : tous. */
  if (reserve) notifierPush_('Bourse aux gardes', _echangesDr_(user.id) + ' vous réserve ' + quoi + ' du ' + _echangesJourLong_(date) + genre,
    './index.html', { id: reserve, pastille: _echangesEnAttentePour_(reserve) });
  else notifierPush_('Bourse aux gardes', _echangesDr_(user.id) + ' propose ' + quoi + ' du ' + _echangesJourLong_(date) + genre, './index.html');
  return { id: id, type: type, mode: mode, reserve: reserve };
}

/* Contrôle d'un échange proposé sur une offre (appelé par creerEchange). */
function _bourseControlerProposition_(user, offreId, type, receveur, date2) {
  const o = _bourseOffre_(_echangesLignes_().lignes, offreId);
  if (String(o.ETAT) !== 'attente') throw new Error('Cette offre n\'est plus en vitrine');
  if (String(o.MODE) === 'don') throw new Error('Cette offre est un don : prenez-la directement');
  if (String(o.DEMANDEUR) === user.id) throw new Error('C\'est votre propre offre');
  if (_bourseReserveeAilleurs_(o, user)) throw new Error('Cette offre est réservée à un autre MAR');
  const attendu = String(o.TYPE) === 'bourse18' ? 'echange18' : 'echange';
  if (type !== attendu) throw new Error(attendu === 'echange18' ? 'Un 18 h s\'échange contre un 18 h' : 'Une garde s\'échange contre une garde');
  if (receveur !== String(o.DEMANDEUR) || date2 !== String(o.DATE)) throw new Error('La proposition ne correspond pas à l\'offre');
  const deja = _echangesLignes_().lignes.find(l => String(l.ETAT) === 'attente' && String(l.OFFRE || '') === offreId && String(l.DEMANDEUR) === user.id);
  if (deja) throw new Error('Vous avez déjà proposé un échange sur cette offre : annulez-le pour en proposer un autre');
}

/* Prendre une offre en don : p = { id, accepteAbsence, accepteRea1, accepte18h } */
function prendreBourse(user, p) {
  const id = String(p.id || '').trim();
  const { sh, lignes } = _echangesLignes_();
  const o = _bourseOffre_(lignes, id);
  if (String(o.ETAT) !== 'attente') throw new Error('Trop tard : cette offre n\'est plus en vitrine');
  if (String(o.MODE) === 'echange') throw new Error('Cette offre attend un échange : proposez une de vos gardes');
  if (String(o.DEMANDEUR) === user.id) throw new Error('C\'est votre propre offre');
  if (_bourseReserveeAilleurs_(o, user)) throw new Error('Cette offre est réservée à un autre MAR');
  const type = String(o.TYPE) === 'bourse18' ? 'don18' : 'don';
  const don = { TYPE: type, ANNEE: Number(o.ANNEE), DATE: String(o.DATE), DATE2: '', DEMANDEUR: String(o.DEMANDEUR), RECEVEUR: user.id };
  const fermee = _echangesPassee_(don, _recupsAujourdhui_()) || _echangesFermee_(don);
  if (fermee) throw new Error(fermee + '.');
  /* (27/11/2026) Le preneur doit pouvoir la tenir (sans garde, hors contrat). */
  { const inapte = _echangesInapteDemande_(don, user.id); if (inapte) throw new Error(inapte); }
  /* Essai à blanc d'abord : un refus franc (garde la veille, déjà de garde…)
     est dit tout de suite, sans laisser de ligne derrière lui. */
  applyModification(Object.assign({ dryRun: true, ecraserAbsences: [user.id] }, _echangesVersMod_(don)));
  /* (27/11/2026) LE PRENEUR EST DE 18 H ce jour-là ou le lendemain : son 18 h passe
     au donneur (règle du 11/11). Avec un don ciblé, le donneur le savait avant
     d'envoyer ; dans la bourse personne n'était prévenu avant. Décision du
     responsable : le preneur le lit et confirme AVANT que rien ne s'écrive
     (question [18P], renvoi avec accepte18Passe). Le donneur, lui, est prévenu
     au dépôt (écran) puis par notification. */
  if (type === 'don' && p.accepte18Passe !== true) {
    const miens = _echanges18Menaces_(Number(o.ANNEE), String(o.DATE), user.id);
    if (miens.length) throw new Error('[18P] Vous êtes de 18 h le ' + miens.map(_echangesJoli_).join(' et le ')
      + ' : en prenant cette garde, votre 18 h passe au ' + _echangesDr_(o.DEMANDEUR) + '. Vous confirmez ?');
  }

  const donId = 'E' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const ligne = sh.getLastRow() + 1;
  const plage = sh.getRange(ligne, 1, 1, ECHANGES_ENTETE.length);
  try { plage.setNumberFormat('@'); } catch (e) {}
  plage.setValues([[donId, _echangesMaintenant_(), type, don.ANNEE, don.DATE, '', don.DEMANDEUR, user.id, 'attente', '', '', '', id, '', '']]);
  let r;
  try {
    r = repondreEchange(user, Object.assign({}, p, { id: donId, reponse: 'accepter' }));
  } catch (err) {
    /* Une question au preneur ([ABS], [REA1], [18H]) ou un refus : rien n'est
       écrit, la ligne du don provisoire disparaît, l'offre reste en vitrine. */
    try { sh.deleteRow(ligne); } catch (e) {}
    throw err;
  }
  logAction('prendreBourse ' + id + ' — ' + user.id + ' : ' + (r && r.etat));
  return Object.assign({ don: donId }, r);
}

/* Clôture d'une offre après un don pris ou un échange choisi (appelé par repondreEchange). */
function _bourseConclure_(offreId, d) {
  const { sh, lignes } = _echangesLignes_();
  const o = lignes.find(l => String(l.ID) === offreId && _bourseEst_(l.TYPE));
  if (!o) return;
  const colEtat = ECHANGES_ENTETE.indexOf('ETAT') + 1, colRep = ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1, colInfo = ECHANGES_ENTETE.indexOf('INFO') + 1;
  const preneur = String(d.TYPE).indexOf('echange') === 0 ? String(d.DEMANDEUR) : String(d.RECEVEUR);
  if (String(o.ETAT) === 'attente') {
    sh.getRange(o._row, colEtat).setValue('acceptee');
    sh.getRange(o._row, colRep).setValue(_echangesMaintenant_());
    sh.getRange(o._row, colInfo).setValue((String(d.TYPE).indexOf('echange') === 0 ? 'Échangée avec ' : 'Prise par ') + preneur);
  }
  lignes.forEach(l => {
    if (String(l.OFFRE || '') !== offreId || String(l.ID) === String(d.ID) || String(l.ETAT) !== 'attente') return;
    sh.getRange(l._row, colEtat).setValue('sansobjet');
    sh.getRange(l._row, colRep).setValue(_echangesMaintenant_());
    sh.getRange(l._row, colInfo).setValue('Offre conclue avec un autre MAR');
    notifierPush_('Bourse aux gardes',
      _bourseQuoi_(o.TYPE).charAt(0).toUpperCase() + _bourseQuoi_(o.TYPE).slice(1) + ' du ' + _echangesJoli_(o.DATE) + ' du ' + _echangesDr_(o.DEMANDEUR)
        + ' est partie avec un autre MAR : votre proposition d\'échange est fermée.',
      './index.html', { id: String(l.DEMANDEUR) });
  });
  logAction('bourse ' + offreId + ' — conclue avec ' + preneur);
}

/* Retirer son offre : p = { id } */
function retirerBourse(user, p) {
  const id = String(p.id || '').trim();
  const { sh, lignes } = _echangesLignes_();
  const o = _bourseOffre_(lignes, id);
  if (String(o.DEMANDEUR) !== user.id) throw new Error('Seul le donneur peut retirer son offre');
  if (String(o.ETAT) !== 'attente') throw new Error('Offre déjà ' + o.ETAT + ' — plus rien à retirer');
  const colEtat = ECHANGES_ENTETE.indexOf('ETAT') + 1, colRep = ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1, colInfo = ECHANGES_ENTETE.indexOf('INFO') + 1;
  sh.getRange(o._row, colEtat).setValue('annulee');
  sh.getRange(o._row, colRep).setValue(_echangesMaintenant_());
  let n = 0;
  lignes.forEach(l => {
    if (String(l.OFFRE || '') !== id || String(l.ETAT) !== 'attente') return;
    sh.getRange(l._row, colEtat).setValue('annulee');
    sh.getRange(l._row, colRep).setValue(_echangesMaintenant_());
    sh.getRange(l._row, colInfo).setValue('Offre retirée par le donneur');
    notifierPush_('Bourse aux gardes', 'Le ' + _echangesDr_(user.id) + ' a retiré ' + _bourseQuoi_(o.TYPE) + ' du ' + _echangesJoli_(o.DATE)
      + ' de la bourse : votre proposition d\'échange est fermée.', './index.html', { id: String(l.DEMANDEUR) });
    n++;
  });
  /* (27/11/2026) Offre réservée : le collègue vise apprend qu'elle n'est plus pour lui. */
  const vise = String(o.RECEVEUR || '').trim();
  if (vise) notifierPush_('Bourse aux gardes', 'Le ' + _echangesDr_(user.id) + ' a retiré ' + _bourseQuoi_(o.TYPE) + ' du ' + _echangesJoli_(o.DATE)
    + ' qu\'il vous réservait.', './index.html', { id: vise });
  logAction('retirerBourse ' + id + ' — retirée par ' + user.id + (n ? ' (' + n + ' proposition(s) fermée(s))' : ''));
  _echangesVersKV_();
  return { etat: 'annulee', fermees: n };
}

/* (27/11/2026) Décliner une offre qui m'est réservée : p = { id }.
   L'offre se ferme (refusee), mes propositions d'échange dessus aussi ; le
   donneur est prévenu et peut la redéposer, réservée ou en vitrine. */
function declinerBourse(user, p) {
  const id = String(p.id || '').trim();
  const { sh, lignes } = _echangesLignes_();
  const o = _bourseOffre_(lignes, id);
  if (String(o.RECEVEUR || '').trim() !== user.id) throw new Error('Seul le collègue à qui elle est réservée peut la décliner');
  if (String(o.ETAT) !== 'attente') throw new Error('Offre déjà ' + o.ETAT + ' — plus rien à décliner');
  const colEtat = ECHANGES_ENTETE.indexOf('ETAT') + 1, colRep = ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1, colInfo = ECHANGES_ENTETE.indexOf('INFO') + 1;
  sh.getRange(o._row, colEtat).setValue('refusee');
  sh.getRange(o._row, colRep).setValue(_echangesMaintenant_());
  sh.getRange(o._row, colInfo).setValue('Déclinée par ' + user.id);
  lignes.forEach(l => {
    if (String(l.OFFRE || '') !== id || String(l.ETAT) !== 'attente') return;
    sh.getRange(l._row, colEtat).setValue('annulee');
    sh.getRange(l._row, colRep).setValue(_echangesMaintenant_());
    sh.getRange(l._row, colInfo).setValue('Offre déclinée');
  });
  notifierPush_('Bourse aux gardes', 'Le ' + _echangesDr_(user.id) + ' a décliné ' + _bourseQuoi_(o.TYPE) + ' du ' + _echangesJoli_(o.DATE)
    + ' que vous lui réserviez. Vous pouvez la redéposer.', './index.html', { id: String(o.DEMANDEUR) });
  logAction('declinerBourse ' + id + ' — déclinée par ' + user.id);
  _echangesVersKV_();
  return { etat: 'refusee' };
}

/* ── Alerte du comité : E-MAIL, jamais push ─────────────────────────────
   (14/08/2026) Le push est le canal du MAR : il ne vit que dans l'app
   installée, c'est-à-dire le portail personnel. Un membre du comité n'ouvre
   pas ce portail en tant que comité — il ouvre l'écran d'administration,
   exprès. Une alerte comité doit donc arriver là où le comité regarde : sa
   boîte mail. MÊME adresse et MÊME source que le diagnostic du lundi
   (DIAG_EMAIL dans l'onglet CONFIG), et MÊME mode d'essai que les mails de
   planning (NOTIF_EMAIL_TEST détourne tout tant qu'il existe).
   Aucune notification du circuit ne cible plus le rôle admin.
   Échec d'envoi = échange VALIDE quand même : la mention « R non transféré »
   reste écrite dans la demande, l'onglet fait foi. */
function _echangesAlerterComite_(r) {
  /* (23/08/2026) LE MAIL EST RETIRÉ — récit : docs/JOURNAL-Planning-Med.md §85 */
  try {
    logAction('récup à replacer — samedi ' + r.samedi + ' transféré de ' + r.donneur
              + ' à ' + r.receveur + (r.dateR ? ', R du ' + r.dateR : '')
              + ' — ' + r.motif + ' (alerte visible dans l\'onglet Statuts)');
  } catch (e) {}
}

/* ── Transfert du R d'un samedi ─────────────────────────────────────────
   Retrouve dans LIENS_R_{année} le R posé pour (samedi, donneur), vérifie
   qu'il est encore transférable, et le déplace vers le receveur. JAMAIS de
   création d'un R neuf — les sept contraintes de pose vivent dans le
   générateur et n'y sont pas dupliquées. Tout échec → l'échange reste
   valide, le comité replacera (motif renvoyé à l'appelant). */
function _transfererR_(year, samedi, donneur, receveur) {
  const base = { samedi: samedi, donneur: donneur, receveur: receveur, fait: false };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('LIENS_R_' + year);
  if (!sh) return Object.assign(base, { motif: 'aucune correspondance samedi→R pour ' + year + ' (année d\'avant le lien)', resume: 'R non transféré (pas de lien ' + year + ')' });

  const data = sh.getDataRange().getValues();
  let row = -1, dateR = '';
  for (let r = 1; r < data.length; r++) {
    // Blindage Sheets : les cellules peuvent être de VRAIES dates (coercition
    // à l'écriture) — on compare toujours des textes 'AAAA-MM-JJ'.
    if (_echangesTexteDate_(data[r][0]) === samedi && String(data[r][1]).trim() === donneur) {
      row = r + 1; dateR = _echangesTexteDate_(data[r][2]); break;
    }
  }
  if (row < 0) return _recupsSuivreSamedi_(year, base, '', 'lien introuvable pour ce samedi et ce MAR');

  const aujourd = Utilities.formatDate(new Date(), SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  if (dateR <= aujourd) return _recupsSuivreSamedi_(year, base, '', 'le R du ' + dateR + ' est déjà passé ou en cours');

  // Le déplacement lui-même passe par le même chemin cellule à cellule
  // qu'applyModification : lecture, contrôles, écriture.
  try {
    applyModification({ type: 'transfertR', year: year, date: dateR, doctorId: donneur, doctorId2: receveur, par: 'transfert du R avec le samedi' });
  } catch (err) {
    return _recupsSuivreSamedi_(year, base, dateR, String(err.message));
  }
  sh.getRange(row, 2).setValue(receveur); // le lien suit : MEDECIN = receveur
  return Object.assign(base, { fait: true, dateR: dateR, resume: 'R du ' + dateR + ' transféré' });
}

/* (11/11/2026) Le R ne peut pas suivre à la même date : le donneur rend le
   sien (s'il est à venir), le receveur en reçoit un neuf, le lien suit.
   Le comité n'entre en scène que si AUCUNE date n'est possible. */
function _recupsSuivreSamedi_(year, base, dateDonneur, motif) {
  let cx;
  try { cx = _recupsContexte_(year); }
  catch (e) { return Object.assign(base, { motif: motif, resume: 'R non transféré (' + String(motif).slice(0, 80) + ')' }); }
  let retire = '';
  if (dateDonneur && dateDonneur > cx.aujourdhui && _recupsCase_(cx, base.donneur, dateDonneur) === 'R') {
    _recupsEcrireCase_(cx, base.donneur, dateDonneur, '', true);
    cx.journal.push({ quoi: 'retrait', med: base.donneur, samedi: base.samedi, date: dateDonneur });
    retire = dateDonneur;
  }
  const lien = cx.liens.some(function (x) { return x.samedi === base.samedi && x.med === base.donneur; });
  const d = _recupsPoserNeuf_(cx, base.receveur, base.samedi, true, lien ? base.donneur : '');
  _recupsConclure_(cx, 'samedi ' + base.samedi + ' passé de ' + base.donneur + ' à ' + base.receveur);
  if (!d) return Object.assign(base, { dateR: dateDonneur, retire: retire,
    motif: motif + ' — et aucune date possible pour un R neuf',
    resume: 'R à placer par le comité (aucune date possible)' });
  return Object.assign(base, { fait: true, neuf: true, dateR: d, retire: retire,
    resume: 'R neuf du ' + d + (retire ? ' (R du ' + retire + ' retiré au donneur)' : '') });
}
/* ── 3. EXPIRER (déclencheur horaire) ──────────────────────────────────
   attente > 48 h → expirée, demandeur notifié.
   attente > 24 h sans rappel → rappel UNIQUE au receveur. */
function expirerEchanges() {
  try { if (typeof _bat_ === 'function') _bat_('expirerEchanges'); } catch (e) {}   // (27/08) battement de cœur — lu par le diagnostic
  /* (12/11/2026) Filet horaire : une garde déplacée par un autre chemin (statut,
     absence longue, saisie dans le classeur) ou passée ferme aussi sa demande. */
  const sansObjet = _echangesSansObjet_();
  /* (27/11/2026) Même filet pour les demandes de temps partiel : un jour occupé par un
     autre chemin (statut du comité, congé long, saisie dans le classeur) retire la demande. */
  try { if (typeof tpDemandesCaduques_ === 'function' && typeof _phaseTp_ === 'function') (_phaseTp_().annees || []).forEach(function (y) { tpDemandesCaduques_(y); }); } catch (eTp) {}
  const { sh, lignes } = _echangesLignes_();
  const maintenant = Date.now();
  const colEtat = ECHANGES_ENTETE.indexOf('ETAT') + 1;
  const colRep  = ECHANGES_ENTETE.indexOf('REPONDU_LE') + 1;
  const colRap  = ECHANGES_ENTETE.indexOf('RAPPEL_LE') + 1;
  let changements = 0;
  /* (15/11/2026) Dépôt sans course : les 48 h et le rappel comptent depuis
     l'heure des réponses quand elle est plus tardive que la création. */
  const etat = _echangesEtat_();

  lignes.forEach(d => {
    if (String(d.ETAT) !== 'attente') return;
    if (_bourseEst_(d.TYPE)) return;   // (25/11/2026) une offre en vitrine n'expire pas : elle reste jusqu'à preneur, retrait ou garde passée
    const debut = _echangesDebutDelai_(d.CREE_LE, etat);
    if (debut === null) return; // horodatage illisible : ne rien décider
    const age = maintenant - debut;
    if (!(age > 0)) return; // délai pas encore commencé (dépôt en cours)
    if (age > ECHANGES_EXPIRATION_H * 3600 * 1000) {
      sh.getRange(d._row, colEtat).setValue('expiree');
      sh.getRange(d._row, colRep).setValue(_echangesMaintenant_());
      changements++;
      logAction('expirerEchanges ' + d.ID + ' — expirée (48 h sans réponse)');
      notifierPush_('Proposition expirée',
        'Votre proposition du ' + _echangesJoli_(d.DATE) + ' au ' + _echangesDr_(d.RECEVEUR) + ' est restée 48 h sans réponse.',
        './index.html', { id: String(d.DEMANDEUR) });
    } else if (age > ECHANGES_RAPPEL_H * 3600 * 1000 && !String(d.RAPPEL_LE).trim()) {
      sh.getRange(d._row, colRap).setValue(_echangesMaintenant_());
      changements++;
      logAction('expirerEchanges ' + d.ID + ' — rappel 24 h');
      notifierPush_('Proposition en attente',
        _echangesDr_(d.DEMANDEUR) + ' attend votre réponse pour ' + (_echangesEst18_(d.TYPE) ? 'le 18 h' : 'la garde') + ' du ' + _echangesJoli_(d.DATE) + ' (expire dans 24 h).',
        './index.html', { id: String(d.RECEVEUR), pastille: _echangesEnAttentePour_(String(d.RECEVEUR)) });
    }
  });
  _echangesAnnoncerOuverture_(etat);
  _echangesAnnoncerReponses_(etat, lignes);
  if (changements || sansObjet) _echangesVersKV_();
  return { changements: changements + sansObjet };
}

/* (16/11/2026 — décision du responsable) Ouverture PROGRAMMÉE avec dépôt : la
   page s'ouvre seule à l'heure dite ; la notification à tous part au premier
   passage horaire qui suit (dans l'heure). Une seule fois par ouverture
   (ECHANGES_OUVERTURE_ANNONCEE ; ouvrirEchanges la pose lui-même, il notifie
   déjà). Rien sans dépôt (comme avant), rien pour une ouverture vieille de plus
   de 24 h (une heure des réponses posée après coup ne réveille rien). */
function _echangesAnnoncerOuverture_(etat) {
  const t = _echangesOuvertureMs_(etat.ouverture), r = _echangesOuvertureMs_(etat.reponses);
  if (t === null || r === null || !_echangesOuvertsMaintenant_(etat)) return false;
  const maintenant = Date.now();
  if (maintenant < t || maintenant - t > 24 * 3600 * 1000 || maintenant >= r) return false;
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ECHANGES_OUVERTURE_ANNONCEE') === etat.ouverture) return false;
  props.setProperty('ECHANGES_OUVERTURE_ANNONCEE', etat.ouverture);
  notifierPush_('Échanges de gardes ouverts',
    'Proposez vos dons et échanges dès maintenant. Accepter sera possible à partir du ' + _echangesQuandFr_(r) + '.',
    './index.html');
  logAction('expirerEchanges — ouverture programmée annoncée à tous');
  return true;
}

/* (15/11/2026) Fin du dépôt : au premier passage horaire après l'heure des
   réponses, chaque MAR qui a des demandes en attente le voit dans sa CLOCHE.
   Une seule fois par heure des réponses (ECHANGES_REPONSES_ANNONCEES).
   (18/11/2026 — décision du responsable) Les notifications sur le téléphone ne
   partent plus d'ici (jusqu'à 59 min de retard) : le Worker les envoie À LA
   MINUTE, 1 h avant et à l'heure (rappelsReponses). Ici : la cloche seule. */
function _echangesAnnoncerReponses_(etat, lignes) {
  const r = _echangesOuvertureMs_(etat.reponses);
  if (r === null || Date.now() < r) return 0;
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ECHANGES_REPONSES_ANNONCEES') === etat.reponses) return 0;
  props.setProperty('ECHANGES_REPONSES_ANNONCEES', etat.reponses);
  const parMar = {};
  lignes.forEach(d => {
    if (String(d.ETAT) === 'attente' && !_bourseEst_(d.TYPE)) parMar[String(d.RECEVEUR)] = (parMar[String(d.RECEVEUR)] || 0) + 1;
  });
  Object.keys(parMar).forEach(id => {
    const n = parMar[id];
    _notifJournalNoter_({ id: id }, 'Échanges : vous pouvez répondre',
      n > 1 ? 'Vous pouvez maintenant accepter : ' + n + ' demandes vous attendent, 48 h pour répondre.'
            : 'Vous pouvez maintenant accepter : une demande vous attend, 48 h pour répondre.',
      './index.html');
  });
  logAction('expirerEchanges — fin du dépôt : ' + Object.keys(parMar).length + ' MAR notés dans la cloche (le téléphone est prévenu par le Worker)');
  return Object.keys(parMar).length;
}

/* Installe le déclencheur horaire (idempotent — même règle que le miroir :
   on supprime d'abord les déclencheurs existants pour ne jamais empiler).
   À lancer UNE fois depuis l'éditeur Apps Script. */
function installerDeclencheurEchanges() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'expirerEchanges') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('expirerEchanges').timeBased().everyHours(1).create();
  Logger.log('Déclencheur expirerEchanges installé (horaire)');
}

/* ── 4. LECTURE (pour le miroir UNIQUEMENT) ────────────────────────────
   Enveloppe {success:true,…} stockée telle quelle au KV (clé `echanges`),
   même contrat que les tuiles. Les écrans ne lisent JAMAIS le GAS. */
function getEchangesEnveloppe() {
  const { lignes } = _echangesLignes_();
  return { success: true, echanges: lignes.map(d => ({
    id: String(d.ID), creeLe: String(d.CREE_LE), type: String(d.TYPE),
    annee: Number(d.ANNEE), date: String(d.DATE), date2: String(d.DATE2),
    demandeur: String(d.DEMANDEUR), receveur: String(d.RECEVEUR),
    etat: String(d.ETAT), reponduLe: String(d.REPONDU_LE),
    info: String(d.INFO),
    offre: String(d.OFFRE || ''), mode: String(d.MODE || ''), souhait: String(d.SOUHAIT || ''),   // (25/11/2026) bourse
  })) };
}

/* Combien de demandes attendent la réponse de CE MAR — la pastille de
   l'icône (posée par le téléphone à l'arrivée de la notification). */
function _echangesEnAttentePour_(id) {
  return _echangesLignes_().lignes.filter(function (d) {
    return String(d.ETAT) === 'attente' && String(d.RECEVEUR) === id;
  }).length;
}

/* Poussée immédiate vers le KV — non bloquante, le filet horaire rattrape. */
function _echangesVersKV_() {
  try {
    const jeton = PropertiesService.getScriptProperties().getProperty('MIROIR_PUSH_TOKEN');
    if (!jeton) return;
    /* (14/08/2026 — vu en test réel) Sans flush, la relecture qui bâtit
       l'enveloppe peut être servie d'AVANT les écritures de la même
       exécution : on poussait « attente » au relais alors que le classeur
       finissait bien en « acceptee ». Les écritures d'abord, l'enveloppe
       ensuite. */
    SpreadsheetApp.flush();
    _miroirEnvoyerLot_({ echanges: JSON.stringify(getEchangesEnveloppe()) }, jeton);
  } catch (e) { try { Logger.log('_echangesVersKV_ : ' + e.message); } catch (_) {} }
}

/* ═══════════════════════════════════════════════════════════════════════
   (11/11/2026) LES RÉCUPÉRATIONS SE RÈGLENT TOUTES SEULES
   ═══════════════════════════════════════════════════════════════════════
   Constat du 11/11 sur le classeur réel (2027) : quatre récupérations de
   samedi à régler, et une seule avait laissé une trace.
   - Trois R d'un même MAR avaient été ÉCRASÉS en silence : il avait accepté
     des dons de gardes tombant précisément sur ses jours de récupération.
     donGarde ne contrôlait pas le R.
   - Un samedi donné dont le R n'avait pas pu suivre (receveur pris ce
     jour-là) : le donneur gardait une récupération EN TROP, le receveur n'en
     avait aucune, et l'onglet LIENS_R pointait toujours vers le donneur.
   - Le bouton « Récup » promis par l'écran n'avait jamais existé, et le
     serveur refusait le code R : le comité ne pouvait rien replacer.
   Décision du responsable : tout doit être automatique.

   RÈGLES DE CHOIX D'UNE DATE (décidées le 11/11/2026) — celles du générateur
   (plancher de 15 présents, 2 R au plus le même jour, 3 jours entre deux R
   du même MAR), plus :
   - (23/11/2026) Les vacances scolaires ne comptent plus : seule la présence
     du jour décide (jour vert), comme au calcul des gardes — décision du
     responsable, « l'important c'est la présence du jour ». Sans date
     possible, le comité est alerté.
   - D'abord un jour qui allonge un week-end libre (vendredi ou lundi), un
     pont (jeudi avant un vendredi férié, mardi après un lundi férié) ou des
     congés déjà posés ; puis n'importe quel jour.
   - APRÈS le samedi, au plus tôt ; avant seulement en dernier recours, au
     plus près du samedi.
   - Toujours un jour à venir, et sur une case VIDE : on n'écrase rien.
   Le confort (2 R par jour, 3 jours d'écart) cède en dernier recours ; le
   plancher, jamais.

   TROIS CHEMINS L'UTILISENT :
   1. Un samedi change de mains et son R ne peut pas suivre à la même date :
      le R du donneur est retiré (s'il est à venir), un R neuf est posé au
      receveur, le lien suit (_transfererR_).
   2. Un don ou un échange écrase un R : il est reposé ailleurs, le lien suit
      (_recupsReposerPerdus_).
   3. Le bouton « Réparer » de la page Maintenance : rattrape tout écart
      entre samedis tenus, R posés et LIENS_R (recupsReparer).
   Le comité pose aussi un R à la main (onglet Statuts) : le lien se recolle
   tout seul (recupsRelierPose_, appelé par appliquerStatutJour).
   ═══════════════════════════════════════════════════════════════════════ */
/* (20/11/2026) Plancher : le seuil de CONFORT de l'onglet SEUILS (seuilsPresence_),
   le même pour tout le portail — un R ne se pose que sur un jour qui reste VERT après
   la pose (décision du responsable : « un jour de récup ne peut être mis que sur des
   jours verts »). Avant : le seuil d'alerte (13), qui laissait des jours à 13 ou 14. */
const RECUP_PLANCHER_REPLI = 15;
const RECUP_MAX_PAR_JOUR = 2;
const RECUP_ECART_JOURS = 3;
const RECUP_ABSENTS = ['V', 'F', 'TP', 'CL', 'CTP', 'CP', 'A', 'R', 'RG'];   // (17/11/2026) l'effectif : une demi-journée de vacances (VM, VA) reste présente
const RECUP_CONGES = ['V', 'VM', 'VA', 'F', 'TP', 'CL', 'CTP', 'CP', 'A'];

function _recupsDecale_(ds, n) {
  const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function _recupsDow_(ds) { return new Date(ds + 'T12:00:00').getDay(); }
function _recupsAujourdhui_() {
  return Utilities.formatDate(new Date(), _echangesTz_(), 'yyyy-MM-dd');
}

/* Tout ce qu'il faut pour juger une date, lu UNE fois : la grille GARDES,
   les réglages des MAR, les fériés, les vacances scolaires, les semaines
   Réa 1, les liens samedi → R. Les écritures passent par ce contexte, qui
   tient sa grille à jour : deux poses successives se voient. */
function _recupsContexte_(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('GARDES_' + year);
  if (!sh) throw new Error('GARDES_' + year + ' introuvable');
  const data = sh.getDataRange().getValues();
  const jan1 = new Date(year, 0, 1), dw = jan1.getDay();
  const off = dw === 1 ? 7 : dw === 0 ? 1 : 8 - dw;
  const debut = new Date(year, 0, 1 + off, 12, 0, 0);
  // Même géométrie qu'applyModification (getLastColumn) : la ligne la plus longue.
  const nCols = Math.max(0, data.reduce(function (m, l) { return Math.max(m, (l || []).length); }, 0) - 1);
  const dates = [], col = {};
  for (let i = 0; i < nCols; i++) {
    const d = new Date(debut); d.setDate(d.getDate() + i);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    dates.push(k); col[k] = i + 1;
  }
  const ligne = {}, ids = [];
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0] == null ? '' : data[r][0]).trim();
    if (id && ligne[id] === undefined) { ligne[id] = r; ids.push(id); }
  }
  // Actifs : MEDECINS fait foi s'il est lisible ; sinon toute la grille.
  let actifs = ids.slice();
  try {
    if (ss.getSheetByName('MEDECINS') && typeof _medecinsRows_ === 'function') {
      const ok = {};
      _medecinsRows_().slice(1).forEach(function (m) {
        if (String(m[COL_MED.ACTIF]).trim().toUpperCase() === 'O') ok[String(m[COL_MED.ID]).trim()] = 1;
      });
      actifs = ids.filter(function (id) { return ok[id]; });
    }
  } catch (e) {}
  let flags = { dateDebut: {}, dateFin: {}, tpJoursFixes: {} };
  try { if (typeof getMedecinFlags === 'function') flags = getMedecinFlags(); } catch (e) {}
  let feries = new Set();
  try { if (typeof getJoursFeries === 'function') feries = new Set(getJoursFeries(year)); } catch (e) {}
  const vacances = [];
  try {
    const pv = ss.getSheetByName('PERIODES_VAC');
    if (pv) pv.getDataRange().getValues().slice(1).forEach(function (l) {
      const a = _echangesTexteDate_(l[1]), b = _echangesTexteDate_(l[2]);
      if (/^\d{4}-\d{2}-\d{2}/.test(a) && /^\d{4}-\d{2}-\d{2}/.test(b)) vacances.push([a.slice(0, 10), b.slice(0, 10)]);
    });
  } catch (e) {}
  // Semaines Réa 1 (lundi → vendredi) : ni récupération ni 18 h (générateur, 24/10/2026).
  const rea1 = _rea1Jours_(year);
  const liensSh = ss.getSheetByName('LIENS_R_' + year);
  const liens = [];
  if (liensSh) liensSh.getDataRange().getValues().forEach(function (l, i) {
    if (i === 0) return;
    const s = _echangesTexteDate_(l[0]), m = String(l[1] == null ? '' : l[1]).trim();
    if (!s || !m) return;
    liens.push({ row: i + 1, samedi: s.slice(0, 10), med: m, dateR: _echangesTexteDate_(l[2]).slice(0, 10) });
  });
  return { year: year, sh: sh, data: data, dates: dates, col: col, ligne: ligne, ids: ids, actifs: actifs,
           flags: flags, feries: feries, vacances: vacances, rea1: rea1, liensSh: liensSh, liens: liens,
           aujourdhui: _recupsAujourdhui_(), ecrit: false, journal: [] };
}

function _recupsCase_(cx, id, ds) {
  const r = cx.ligne[id], c = cx.col[ds];
  if (r === undefined || c === undefined) return null;
  const v = cx.data[r][c];
  return String(v == null ? '' : v).trim().toUpperCase().replace(/\.0$/, '');
}
function _recupsEcrireCase_(cx, id, ds, code, ecrire) {
  const r = cx.ligne[id], c = cx.col[ds];
  if (r === undefined || c === undefined) throw new Error('case ' + id + ' ' + ds + ' introuvable');
  cx.data[r][c] = code;
  if (ecrire) { cx.sh.getRange(r + 1, c + 1).setValue(code); cx.ecrit = true; }
}
function _recupsHorsService_(cx, id, ds) {
  const f = cx.flags || {};
  const dd = (f.dateDebut || {})[id], df = (f.dateFin || {})[id];
  if ((dd && ds < dd) || (df && ds >= df)) return true;
  const tp = (f.tpJoursFixes || {})[id];
  if (tp && tp.has && tp.has(_recupsDow_(ds))) return true;
  try { if (typeof estSemaineOff === 'function' && estSemaineOff(id, ds)) return true; } catch (e) {}
  return false;
}
function _recupsPresents_(cx, ds) {
  let n = 0;
  const hors = (cx.flags && cx.flags.horsEffectif) || null;
  cx.actifs.forEach(function (m) {
    if (hors && hors.has && hors.has(m)) return;   // (17/11/2026) hors effectif : jamais compté
    if (_recupsHorsService_(cx, m, ds)) return;
    if (RECUP_ABSENTS.indexOf(_recupsCase_(cx, m, ds)) > -1) return;
    n++;
  });
  return n;
}
function _recupsNbR_(cx, ds) {
  let n = 0; cx.ids.forEach(function (m) { if (_recupsCase_(cx, m, ds) === 'R') n++; }); return n;
}
function _recupsEnVacancesScolaires_(cx, ds) {
  return cx.vacances.some(function (p) { return ds >= p[0] && ds <= p[1]; });
}
/* Le jour peut-il recevoir le R de `id` ? `ultime` relâche le plafond par jour et
   l'espacement, jamais le plancher (jour vert). Les vacances scolaires ne
   comptent pas (23/11/2026) : _recupsEnVacancesScolaires_ n'a plus d'appelant. */
function _recupsEligible_(cx, id, ds, ultime) {
  const dw = _recupsDow_(ds);
  if (dw === 0 || dw === 6 || cx.feries.has(ds)) return false;
  if (ds.slice(0, 4) !== String(cx.year) || ds <= cx.aujourdhui) return false;
  if (_recupsCase_(cx, id, ds) !== '') return false;
  if (_recupsHorsService_(cx, id, ds)) return false;
  if (cx.rea1[id] && cx.rea1[id][ds]) return false;
  const plancher = (typeof seuilsPresence_ === 'function') ? seuilsPresence_().confort : RECUP_PLANCHER_REPLI;   // (20/11/2026) jour vert
  if (_recupsPresents_(cx, ds) - 1 < plancher) return false;
  if (ultime) return true;
  if (_recupsNbR_(cx, ds) >= RECUP_MAX_PAR_JOUR) return false;
  for (let k = -RECUP_ECART_JOURS; k <= RECUP_ECART_JOURS; k++) {
    if (k && _recupsCase_(cx, id, _recupsDecale_(ds, k)) === 'R') return false;
  }
  return true;
}
/* Un jour qui sert à quelque chose : il allonge un week-end LIBRE, fait un
   pont avec un férié, ou colle à des congés déjà posés. */
function _recupsUtile_(cx, id, ds) {
  const dw = _recupsDow_(ds);
  const libre = function (x) { const v = _recupsCase_(cx, id, x); return v !== 'G' && v !== 'G2' && v !== 'RG'; };
  if (dw === 5 && libre(_recupsDecale_(ds, 1)) && libre(_recupsDecale_(ds, 2))) return true;
  if (dw === 1 && libre(_recupsDecale_(ds, -1)) && libre(_recupsDecale_(ds, -2))) return true;
  if (dw === 4 && cx.feries.has(_recupsDecale_(ds, 1)) && libre(_recupsDecale_(ds, 2)) && libre(_recupsDecale_(ds, 3))) return true;
  if (dw === 2 && cx.feries.has(_recupsDecale_(ds, -1)) && libre(_recupsDecale_(ds, -2)) && libre(_recupsDecale_(ds, -3))) return true;
  return [-1, 1].some(function (k) { return RECUP_CONGES.indexOf(_recupsCase_(cx, id, _recupsDecale_(ds, k))) > -1; });
}
/* La date du R de `id` pour le samedi `samedi` ('' si aucune). */
function _recupsChoisir_(cx, id, samedi) {
  const ref = samedi && samedi > cx.aujourdhui ? samedi : cx.aujourdhui;
  const apres = cx.dates.filter(function (d) { return d > ref; });
  const avant = cx.dates.filter(function (d) { return d < ref; }).reverse();
  const tours = [
    [apres, false, true], [apres, false, false], [apres, true, false],
    [avant, false, true], [avant, false, false], [avant, true, false],
  ];
  for (let t = 0; t < tours.length; t++) {
    const liste = tours[t][0], ultime = tours[t][1], utile = tours[t][2];
    for (let i = 0; i < liste.length; i++) {
      const d = liste[i];
      if (utile && !_recupsUtile_(cx, id, d)) continue;
      if (_recupsEligible_(cx, id, d, ultime)) return d;
    }
  }
  return '';
}
/* Lien samedi → R : met à jour la ligne, ou l'ajoute. */
function _recupsLier_(cx, samedi, med, dateR, ecrire, ancienMed) {
  const l = cx.liens.find(function (x) { return x.samedi === samedi && x.med === (ancienMed || med); });
  if (l) {
    l.med = med; l.dateR = dateR;
    if (ecrire && cx.liensSh) { try { cx.liensSh.getRange(l.row, 1, 1, 3).setNumberFormat('@'); } catch (e) {}
      cx.liensSh.getRange(l.row, 2, 1, 2).setValues([[med, dateR]]); cx.ecrit = true; }
    return;
  }
  const row = cx.liensSh ? cx.liensSh.getLastRow() + 1 : 0;
  cx.liens.push({ row: row, samedi: samedi, med: med, dateR: dateR });
  if (ecrire && cx.liensSh) { try { cx.liensSh.getRange(row, 1, 1, 3).setNumberFormat('@'); } catch (e) {}
    cx.liensSh.getRange(row, 1, 1, 3).setValues([[samedi, med, dateR]]); cx.ecrit = true; }
}
/* (11/11/2026) Rattache un lien existant à un autre samedi, SANS toucher à la
   date du R ni à la grille : seule la colonne SAMEDI de LIENS_R change. */
function _recupsRelierSamedi_(cx, lien, samedi, ecrire) {
  lien.samedi = samedi;
  if (ecrire && cx.liensSh && lien.row) {
    try { cx.liensSh.getRange(lien.row, 1).setNumberFormat('@'); } catch (e) {}
    cx.liensSh.getRange(lien.row, 1).setValue(samedi);
  }
}
/* Échange samedi ↔ samedi accepté : a tenait s1, b tenait s2 ; désormais a
   tient s2 et b tient s1. Chaque R reste à sa date, son lien suit. */
function _recupsCroiserLiens_(year, s1, s2, a, b) {
  let cx;
  try { cx = _recupsContexte_(year); } catch (e) { return ''; }
  if (!cx.liensSh) return '';
  const la = cx.liens.find(function (x) { return x.samedi === s1 && x.med === a; });
  const lb = cx.liens.find(function (x) { return x.samedi === s2 && x.med === b; });
  if (la) _recupsRelierSamedi_(cx, la, s2, true);
  if (lb) _recupsRelierSamedi_(cx, lb, s1, true);
  if (!la && !lb) return '';
  try { logAction('récups — échange de samedis ' + s1 + ' ↔ ' + s2 + ' (' + a + ', ' + b + ') : R à leur date, liens croisés'); } catch (e) {}
  return 'R à leur date, liens des samedis croisés';
}
/* ═══ (07/12/2026) LE MAR DÉPLACE LUI-MÊME SA RÉCUP DE SAMEDI ═══════════════════
   Décision du responsable (07/12/2026), maquette validée : chaque MAR déplace sa
   récupération depuis « Mes vacances » → « Gérer mes récups de samedi ».
     · le nouveau jour doit rester VERT : au moins le seuil de confort (15) de
       présents APRÈS la récup (repos de garde et MAR hors effectif non comptés,
       récups des collègues comptées absentes) — même juge que la pose
       automatique (_recupsPresents_) ;
     · (19/12/2026) au moins 7 jours à l'avance, pour le jour quitté comme pour le jour choisi
       (avant : aucun délai) — en dessous, « demandez au comité » ;
     · jamais un week-end, un férié, un jour déjà pris, un jour hors contrat,
       ni la semaine Réa 1 du MAR ;
     · le lien samedi → R suit la nouvelle date ; un éventuel « décalée par le
       TP d'un collègue » est effacé (le MAR a repris la main) ;
     · le planning est republié en différé (comme une pose de vacances). (19/12/2026) Aucun mail ne
       part vers les secrétaires : une récupération n'est pas un statut de paie (_paieCode_ l'écarte).
   La priorité du TP et des vacances ne change pas (_tpLibererRecups_) : une
   récup choisie par le MAR peut encore céder sa place, à plus de 14 jours. */
const RECUP_COLS_DECALEE = ['DECALEE_LE', 'DECALEE_DE', 'DECALEE_A'];   // colonnes D, E, F de LIENS_R_{Y}
function _recupsMarquerDecale_(cx, lien, avant, apres) {
  if (!cx.liensSh || !lien || !lien.row) return;
  try {
    if (String(cx.liensSh.getRange(1, 4).getValue() || '') !== RECUP_COLS_DECALEE[0]) cx.liensSh.getRange(1, 4, 1, 3).setValues([RECUP_COLS_DECALEE]);
    cx.liensSh.getRange(lien.row, 4, 1, 3).setNumberFormat('@');
    cx.liensSh.getRange(lien.row, 4, 1, 3).setValues([apres ? [cx.aujourdhui, avant, apres] : ['', '', '']]);
  } catch (e) { try { logAction('récups — marque « décalée » impossible : ' + e.message); } catch (e2) {} }
}
/* Les récups d'un MAR pour l'écran : { dateR: { samedi, decaleLe, decaleDe } }. Lecture
   seule de LIENS_R_{Y} ; la marque « décalée » ne vaut que si elle désigne la date
   actuelle du R (un échange ultérieur ne la fait pas resurgir). */
function _recupsLiensParMar_(annee) {
  const out = {};
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('LIENS_R_' + annee);
    if (!sh) return out;
    sh.getDataRange().getValues().forEach(function (l, i) {
      if (i === 0) return;
      const s = _echangesTexteDate_(l[0]).slice(0, 10), m = String(l[1] == null ? '' : l[1]).trim(), d = _echangesTexteDate_(l[2]).slice(0, 10);
      if (!s || !m || !d) return;
      const a = l.length > 5 ? _echangesTexteDate_(l[5]).slice(0, 10) : '';
      const x = { samedi: s };
      if (a && a === d) { x.decaleLe = _echangesTexteDate_(l[3]).slice(0, 10); x.decaleDe = _echangesTexteDate_(l[4]).slice(0, 10); }
      (out[m] = out[m] || {})[d] = x;
    });
  } catch (e) {}
  return out;
}
function deplacerRecupMar_(user, payload) {
  const id = String((user && user.id) || '').trim();
  const annee = Number(payload && payload.year);
  const avant = String((payload && payload.avant) || '').slice(0, 10), apres = String((payload && payload.date) || '').slice(0, 10);
  if (!id) return { success: false, error: 'Identité inconnue.' };
  if (!annee || !/^\d{4}-\d{2}-\d{2}$/.test(avant) || !/^\d{4}-\d{2}-\d{2}$/.test(apres)) return { success: false, error: 'Demande incomplète.' };
  let cx;
  try { cx = _recupsContexte_(annee); } catch (e) { return { success: false, error: 'Le planning ' + annee + ' n\'existe pas.' }; }
  if (cx.ligne[id] === undefined) return { success: false, error: 'Vous n\'êtes pas dans le planning ' + annee + '.' };
  if (_recupsCase_(cx, id, avant) !== 'R') return { success: false, error: 'Cette récupération n\'est plus le ' + _echangesJoli_(avant) + ' : rechargez l\'écran.' };
  if (avant <= cx.aujourdhui) return { success: false, error: 'Cette récupération est passée : elle ne se déplace plus.' };
  /* (19/12/2026 — décision du responsable) Même préavis que les vacances et le temps partiel : à moins de
     VAC_PREAVIS_JOURS (7) jours, une récup ne se déplace plus ici, ni depuis ce jour ni vers ce jour — le
     placement de la semaine publiée doit pouvoir suivre. Le comité, lui, passe par l'onglet Statuts. */
  const limitePreavis = _vacPlusJours_(cx.aujourdhui, VAC_PREAVIS_JOURS);
  if (avant < limitePreavis) return { success: false, refus: true, error: 'Votre récupération du ' + _echangesJoli_(avant) + ' est dans moins de ' + VAC_PREAVIS_JOURS + ' jours : elle ne se déplace plus ici. Demandez au comité.' };
  const refus = function (motif) { return { success: false, refus: true, error: 'Le ' + _echangesJoli_(apres) + ' n\'est pas possible : ' + motif + '.' }; };
  if (apres === avant) return refus('c\'est déjà le jour de cette récupération');
  if (apres.slice(0, 4) !== String(annee) || cx.col[apres] === undefined) return refus('hors de l\'année ' + annee);
  if (apres <= cx.aujourdhui) return refus('jour passé');
  if (apres < limitePreavis) return refus('c\'est dans moins de ' + VAC_PREAVIS_JOURS + ' jours, demandez au comité');
  const dw = _recupsDow_(apres);
  if (dw === 0 || dw === 6) return refus('week-end');
  if (cx.feries.has(apres)) return refus('jour férié');
  if (_recupsCase_(cx, id, apres) !== '') return refus('jour déjà pris');
  if (_recupsHorsService_(cx, id, apres)) return refus('jour hors contrat ou de temps partiel fixe');
  if (cx.rea1[id] && cx.rea1[id][apres]) return refus('semaine Réa 1');
  const plancher = (typeof seuilsPresence_ === 'function') ? seuilsPresence_().confort : RECUP_PLANCHER_REPLI;
  const reste = _recupsPresents_(cx, apres) - 1;
  if (reste < plancher) return refus('il resterait ' + reste + ' présents après votre récup (' + plancher + ' au moins)');
  // Écriture : l'ancienne case d'abord, puis la nouvelle, puis le lien.
  _recupsEcrireCase_(cx, id, avant, '', true);
  _recupsEcrireCase_(cx, id, apres, 'R', true);
  const lien = cx.liens.find(function (x) { return x.med === id && x.dateR === avant; }) || null;
  if (lien) { _recupsLier_(cx, lien.samedi, id, apres, true); _recupsMarquerDecale_(cx, lien, '', ''); }
  try { (typeof historiser_ === 'function') && historiser_([{ annee: annee, quoi: 'récupération déplacée (par le MAR)', mar: id, jour: apres, jour2: avant,
    autre: '', par: id, detail: (lien ? 'samedi ' + lien.samedi + ' — ' : '') + 'du ' + avant + ' au ' + apres + ' · ' + reste + ' présents après la récup' }]); } catch (eH) {}
  try { logAction('récups — ' + id + ' déplace sa récup ' + avant + ' → ' + apres + (lien ? ' (samedi ' + lien.samedi + ')' : '') + ', ' + reste + ' présents'); } catch (eL) {}
  try { if (typeof _tpRepublier_ === 'function') _tpRepublier_(annee); else generatePlanning(annee); } catch (eR) {}
  return { success: true, annee: annee, avant: avant, date: apres, samedi: lien ? lien.samedi : '', presents: reste };
}
/* Pose un R neuf pour (samedi, id), lien compris. Renvoie la date ou ''. */
function _recupsPoserNeuf_(cx, id, samedi, ecrire, ancienMed) {
  const d = _recupsChoisir_(cx, id, samedi);
  if (d) _recupsEcrireCase_(cx, id, d, 'R', ecrire);
  if (samedi && cx.liensSh) _recupsLier_(cx, samedi, id, d, ecrire, ancienMed);
  cx.journal.push(d ? { quoi: 'pose', med: id, samedi: samedi, date: d }
                    : { quoi: 'sansDate', med: id, samedi: samedi });
  return d;
}
/* Après des écritures de R : republier, armer les mails, prévenir les MAR. */
function _recupsConclure_(cx, par) {
  if (!cx.ecrit) return;
  try { if (typeof historiser_ === 'function') historiser_(cx.journal.filter(function (j) { return j.quoi !== 'sansDate' && j.quoi !== 'relien'; }).map(function (j) {
    return { annee: cx.year, quoi: j.quoi === 'retrait' ? 'récupération retirée' : 'récupération posée',
             mar: j.med, jour: j.date || '', jour2: j.samedi || '', autre: '', par: par || 'automatique', detail: j.samedi ? 'samedi ' + j.samedi : '' };
  })); } catch (e) {}
  try { generatePlanning(cx.year); } catch (e) { try { logAction('récups : republication impossible — ' + e.message); } catch (_) {} }
  try { notifPlanifier(cx.year); } catch (e) {}
  cx.journal.forEach(function (j) {
    let corps = '';
    if (j.quoi === 'pose') corps = 'Votre récupération' + (j.samedi ? ' du samedi ' + _echangesJoli_(j.samedi) : '') + ' est posée le ' + _echangesJoli_(j.date) + '.';
    else if (j.quoi === 'retrait') corps = 'Votre récupération du ' + _echangesJoli_(j.date) + ' est retirée : le samedi ' + _echangesJoli_(j.samedi) + ' n\'est plus le vôtre.';
    if (corps) { try { notifierPush_('Récupération', corps, './index.html', { id: j.med }); } catch (e) {} }
  });
  cx.journal.forEach(function (j) {
    try { logAction('récups — ' + j.quoi + ' ' + j.med + (j.samedi ? ' samedi ' + j.samedi : '') + (j.date ? ' → ' + j.date : '')
      + (j.quoi === 'sansDate' ? ' : AUCUNE DATE POSSIBLE, à placer par le comité' : '')); } catch (e) {}
  });
}

/* Chemin 2 : relevé des R avant un don ou un échange, puis repose de ceux
   que le geste a écrasés. */
function _recupsReleve_(year, ids) {
  const out = {};
  try {
    const cx = _recupsContexte_(year);
    ids.forEach(function (id) { out[id] = cx.dates.filter(function (d) { return _recupsCase_(cx, id, d) === 'R'; }); });
  } catch (e) {}
  return out;
}
function _recupsReposerPerdus_(year, releve, par) {
  const ids = Object.keys(releve || {});
  if (!ids.length) return [];
  let cx;
  try { cx = _recupsContexte_(year); } catch (e) { return []; }
  ids.forEach(function (id) {
    releve[id].forEach(function (d) {
      if (_recupsCase_(cx, id, d) === 'R' || d <= cx.aujourdhui) return;
      const l = cx.liens.find(function (x) { return x.med === id && x.dateR === d; });
      _recupsPoserNeuf_(cx, id, l ? l.samedi : '', true);
    });
  });
  _recupsConclure_(cx, par);
  return cx.journal;
}

/* Le comité pose un R à la main (onglet Statuts) : il compense le samedi
   de ce MAR dont le lien est cassé (R absent à la date notée), sinon un
   samedi tenu sans lien. Le plus ancien d'abord. */
function recupsRelierPose_(year, id, datesPosees) {
  let cx;
  try { cx = _recupsContexte_(year); } catch (e) { return 0; }
  if (!cx.liensSh) return 0;
  let n = 0;
  datesPosees.slice().sort().forEach(function (d) {
    if (_recupsCase_(cx, id, d) !== 'R') return;
    if (cx.liens.some(function (x) { return x.med === id && x.dateR === d; })) return;
    const tenus = cx.dates.filter(function (s) { return _recupsDow_(s) === 6 && /^G2?$/.test(_recupsCase_(cx, id, s) || ''); });
    const casse = cx.liens.filter(function (x) { return x.med === id && tenus.indexOf(x.samedi) > -1 && _recupsCase_(cx, id, x.dateR) !== 'R'; })
      .sort(function (a, b) { return a.samedi < b.samedi ? -1 : 1; })[0];
    if (casse) { _recupsLier_(cx, casse.samedi, id, d, true); n++; return; }
    const orphelin = tenus.filter(function (s) { return !cx.liens.some(function (x) { return x.samedi === s && x.med === id; }); })[0];
    if (orphelin) { _recupsLier_(cx, orphelin, id, d, true); n++; }
  });
  return n;
}

/* ── Chemin 3 : le bouton « Réparer » (page Maintenance) ────────────────
   appliquer=false : rien n'est écrit, la liste dit ce qui SERAIT fait.
   Pour chaque samedi à venir : ses tenants (G et G2), ses liens, leurs R.
   - lien vers un ancien tenant : son R (s'il est à venir) est retiré, le
     nouveau tenant reçoit un R neuf ;
   - lien vers le tenant mais R absent (écrasé) : R neuf ;
   - tenant sans lien : R neuf.
   Les samedis sont traités dans l'ordre du calendrier, comme au générateur. */
function recupsReparer(year, appliquer) {
  const cx = _recupsContexte_(year);
  if (!cx.liensSh) return { annee: year, actions: [], note: 'pas de liens samedi → récupération pour ' + year };
  const ecrire = !!appliquer;
  const samedis = cx.dates.filter(function (d) { return _recupsDow_(d) === 6 && d > cx.aujourdhui; });
  /* 0. (11/11/2026) Échange samedi ↔ samedi passé : le MAR n'a plus le samedi
     de son lien, mais il tient un autre samedi à venir qui n'a pas de lien à
     son nom. Son R est celui de ce samedi-là : on rattache le lien, on ne
     touche ni à la date ni à la grille (décision du 12/08 : aucun R ne bouge). */
  const _tient = function (id, s) { return /^G2?$/.test(_recupsCase_(cx, id, s) || ''); };
  cx.liens.filter(function (x) { return x.samedi > cx.aujourdhui && !_tient(x.med, x.samedi); }).forEach(function (x) {
    const autre = samedis.filter(function (s) {
      return _tient(x.med, s) && !cx.liens.some(function (y) { return y.samedi === s && y.med === x.med; });
    })[0];
    if (!autre) return;
    cx.journal.push({ quoi: 'relien', med: x.med, samedi: autre, ancien: x.samedi, date: x.dateR });
    _recupsRelierSamedi_(cx, x, autre, ecrire);
  });
  const traites = {};
  samedis.forEach(function (s) {
    const tenants = cx.ids.filter(function (id) { return /^G2?$/.test(_recupsCase_(cx, id, s) || ''); });
    const liensS = cx.liens.filter(function (x) { return x.samedi === s; });
    // 1. liens vers un MAR qui ne tient plus ce samedi
    liensS.filter(function (x) { return tenants.indexOf(x.med) < 0; }).forEach(function (x) {
      const nouveau = tenants.filter(function (t) { return !cx.liens.some(function (y) { return y.samedi === s && y.med === t; }); })[0];
      if (!nouveau) return;   // personne à qui le rattacher : on ne touche à rien
      const ancien = x.med;
      if (x.dateR && x.dateR > cx.aujourdhui && _recupsCase_(cx, ancien, x.dateR) === 'R'
          && !cx.liens.some(function (y) { return y !== x && y.med === ancien && y.dateR === x.dateR; })) {
        _recupsEcrireCase_(cx, ancien, x.dateR, '', ecrire);
        cx.journal.push({ quoi: 'retrait', med: ancien, samedi: s, date: x.dateR });
      }
      _recupsPoserNeuf_(cx, nouveau, s, ecrire, ancien);
      traites[s + '|' + nouveau] = 1;
    });
    // 2. et 3. tenants sans R valable
    tenants.forEach(function (t) {
      if (traites[s + '|' + t]) return;
      const l = cx.liens.find(function (x) { return x.samedi === s && x.med === t; });
      if (l && l.dateR && _recupsCase_(cx, t, l.dateR) === 'R') return;
      if (l && l.dateR && l.dateR <= cx.aujourdhui) return;   // déjà pris
      _recupsPoserNeuf_(cx, t, s, ecrire);
    });
  });
  if (ecrire) {
    _recupsConclure_(cx, 'bouton Réparer');
    logAction('recupsReparer ' + year + ' — ' + cx.journal.length + ' geste(s)');
  }
  return { annee: year, actions: cx.journal };
}

/* ═══════════════════════════════════════════════════════════════════════
   (11/11/2026) LE 18 H ÉCRASÉ PAR UN DON PASSE AU DONNEUR — ET ON LE DIT AVANT
   ═══════════════════════════════════════════════════════════════════════
   Constat du 11/11 (2027) : un don de garde du dimanche, accepté par un MAR
   de 18 h le lundi. Son repos de garde a remplacé le 18 h sans rien dire :
   le lundi n'avait plus de 18 h. Décision du responsable :
   - le 18 h passe AU DONNEUR, libéré ce jour-là par le geste (sa garde ou
     son repos vient de partir) ;
   - le donneur en est PRÉVENU AVANT d'envoyer : le serveur refuse la
     proposition tant qu'il ne l'a pas confirmée (accepte18), et le receveur
     le lit dans la proposition.
   À l'acceptation, le report se fait sur tout 18 h perdu par l'un des deux
   MAR (don ou échange), vers l'autre s'il est libre ce jour-là ; sinon le
   comité le voit dans les jours à découvert de l'onglet Statuts. */
function _echanges18Code_(v) { return String(v == null ? '' : v).trim().replace(/\.0$/, ''); }

/* Les 18 h du receveur qu'un DON écraserait : le jour de la garde, et le
   lendemain (son repos de garde). */
function _echanges18Menaces_(year, date, receveur) {
  try {
    const cx = _recupsContexte_(year);
    return [date, _recupsDecale_(date, 1)].filter(function (d) { return _echanges18Code_(_recupsCase_(cx, receveur, d)) === '18'; });
  } catch (e) { return []; }
}
function _echanges18Releve_(year, ids) {
  const out = {};
  try {
    const cx = _recupsContexte_(year);
    ids.forEach(function (id) { out[id] = cx.dates.filter(function (d) { return _echanges18Code_(_recupsCase_(cx, id, d)) === '18'; }); });
  } catch (e) {}
  return out;
}
/* releve : { A: [dates 18], B: [...] } AVANT le geste ; les deux MAR du geste. */
function _echanges18Reporter_(year, releve, par) {
  const ids = Object.keys(releve || {});
  if (ids.length !== 2) return [];
  let cx;
  try { cx = _recupsContexte_(year); } catch (e) { return []; }
  const faits = [];
  ids.forEach(function (id, i) {
    const autre = ids[1 - i];
    releve[id].forEach(function (d) {
      if (_echanges18Code_(_recupsCase_(cx, id, d)) === '18') return;
      if (_recupsCase_(cx, autre, d) === '') {
        _recupsEcrireCase_(cx, autre, d, '18', true);
        faits.push({ de: id, a: autre, date: d });
      } else faits.push({ de: id, a: '', date: d });
    });
  });
  if (!faits.length) return [];
  try { if (typeof historiser_ === 'function') historiser_(faits.filter(function (f) { return f.a; }).map(function (f) {
    return { annee: year, quoi: '18 h repris avec la garde', mar: f.a, jour: f.date, jour2: '', autre: f.de, par: par || 'automatique', detail: '' };
  })); } catch (e) {}
  if (cx.ecrit) {
    try { generatePlanning(year); } catch (e) {}
    try { notifPlanifier(year); } catch (e) {}
  }
  faits.forEach(function (f) {
    try {
      if (f.a) {
        notifierPush_('18 h', 'Vous faites le 18 h du ' + _echangesJoli_(f.date) + ', repris du ' + _echangesDr_(f.de) + ' avec la garde.', './index.html', { id: f.a });
        notifierPush_('18 h', 'Votre 18 h du ' + _echangesJoli_(f.date) + ' passe au ' + _echangesDr_(f.a) + '.', './index.html', { id: f.de });
        logAction('18 h du ' + f.date + ' : ' + f.de + ' → ' + f.a + ' (écrasé par le geste, repris par l\'autre MAR)');
      } else {
        logAction('18 h du ' + f.date + ' perdu par ' + f.de + ' : l\'autre MAR n\'est pas libre ce jour-là — jour à découvert (onglet Statuts)');
      }
    } catch (e) {}
  });
  return faits;
}

/* (11/11/2026) LES SUITES D'UN GESTE SUR LES GARDES, une seule source pour les
   échanges entre MAR (repondreEchange) et les gestes du comité (admin, carte
   « Modifier une garde » → appliquerGesteComite_). Défaut trouvé le 11/11 :
   le comité passait directement par applyModification, sans aucune de ces
   suites — la récup du samedi ne suivait pas, un R ou un 18 h écrasé disparaissait.
   d = { TYPE: 'don'|'don18'|'echange'|'echange18', ANNEE, DATE, DATE2, DEMANDEUR, RECEVEUR }.
   À appeler APRÈS applyModification, avec les relevés pris AVANT. */
function _gesteSuites_(d0, releveR, releve18, par) {
  /* (19/11/2026) Une inversion EST le don de la garde du receveur au demandeur :
     mêmes suites, vues dans ce sens-là (R du samedi, 18 h repris, Réa 1). */
  const d = (d0 && d0.TYPE === 'inversion')
    ? Object.assign({}, d0, { TYPE: 'don', DEMANDEUR: d0.RECEVEUR, RECEVEUR: d0.DEMANDEUR }) : d0;
  const y = Number(d.ANNEE);
  // Un R écrasé par la garde reçue (ou son repos) est reposé ailleurs AVANT les
  // transferts : seuls les R écrasés sont vus manquants.
  const reposes = _recupsReposerPerdus_(y, releveR, par);
  // Un 18 h écrasé passe à l'autre MAR du geste, libéré ce jour-là.
  // Un échange ou un don de 18 h déplace des 18 h exprès : rien à reporter.
  const reports18 = _echangesEst18_(d.TYPE) ? [] : _echanges18Reporter_(y, releve18, par);
  // Samedi qui change de mains → transfert du R de CE samedi.
  // Don : la garde du DATE passe au receveur. Échange : exactement un des deux
  // jours est un samedi ; samedi ↔ samedi, aucun R ne bouge (décision du 12/08).
  const rInfos = [];
  if (d.TYPE === 'don' && _echangesEstSamedi_(d.DATE)) {
    rInfos.push(_transfererR_(y, d.DATE, String(d.DEMANDEUR), String(d.RECEVEUR)));
  } else if (d.TYPE === 'echange') {
    const s1 = _echangesEstSamedi_(d.DATE), s2 = _echangesEstSamedi_(d.DATE2);
    if (s1 !== s2) {
      if (s1) rInfos.push(_transfererR_(y, d.DATE, String(d.DEMANDEUR), String(d.RECEVEUR)));
      else    rInfos.push(_transfererR_(y, d.DATE2, String(d.RECEVEUR), String(d.DEMANDEUR)));
    }
  }
  // (11/11/2026) Samedi ↔ samedi : les R restent à leur date, les liens suivent.
  const croises = (d.TYPE === 'echange' && _echangesEstSamedi_(d.DATE) && _echangesEstSamedi_(d.DATE2))
    ? _recupsCroiserLiens_(y, d.DATE, d.DATE2, String(d.DEMANDEUR), String(d.RECEVEUR)) : '';
  const infos = rInfos.map(r => r.resume).concat(croises ? [croises] : []).concat((reposes || []).map(j =>
    j.quoi === 'pose' ? 'R de ' + j.med + ' reposé le ' + j.date : 'R de ' + j.med + ' à placer par le comité'))
    .concat((reports18 || []).map(f => f.a ? '18 h du ' + f.date + ' : ' + f.de + ' → ' + f.a : '18 h du ' + f.date + ' perdu par ' + f.de));
  // (12/11/2026) Semaine Réa 1 : ce qui vient d'y être pris est dit — au suivi de la
  // demande entre MAR (qui l'ont confirmé), et au comité quand le geste est le sien.
  let enRea1 = [];
  try {
    enRea1 = _echangesRea1Prises_(d, []).concat((reports18 || []).filter(f => f.a).map(function (f) {
      return { who: String(f.a), jour: f.date, quoi: '18', lundi: _echangesRea1Lundi_(f.a, f.date, '18') };
    }).filter(x => x.lundi));
  } catch (e) {}
  enRea1.forEach(x => infos.push(_echangesTraceRea1_(x)));
  rInfos.forEach(r => { if (!r.fait) _echangesAlerterComite_(r); });
  return { rInfos: rInfos, reposes: reposes, reports18: reports18, infos: infos, rea1: enRea1 };
}

/* Un don ou un échange de gardes fait par le comité (page admin) : mêmes
   contrôles (applyModification), mêmes suites que entre MAR. Renvoie les
   suites en clair, que l'écran affiche. Lève si le geste est refusé. */
function appliquerGesteComite_(mod) {
  const TYPES = { donGarde: 'don', echangeGardeJours: 'echange' };
  const d = { TYPE: TYPES[mod.type], ANNEE: Number(mod.year) || TEST_YEAR, DATE: mod.date, DATE2: mod.date2 || '',
              DEMANDEUR: String(mod.doctorId), RECEVEUR: String(mod.doctorId2) };
  /* (29/11/2026) Échange entre deux années : deux dons croisés, comme entre MAR. Une année
     sans suivi des récupérations (2026) en est exclue, pour le comité aussi. */
  /* Deux dates d'un même onglet à cheval sur le 1er janvier (fin décembre ↔ premiers jours de
     janvier) : un échange ordinaire, dans l'année de l'onglet. */
  if (mod.type === 'echangeGardeJours' && String(mod.date).slice(0, 4) !== String(mod.date2 || '').slice(0, 4)
      && _echangesAnneeDe_(mod.date) && _echangesAnneeDe_(mod.date) === _echangesAnneeDe_(mod.date2)) {
    mod.year = _echangesAnneeDe_(mod.date); d.ANNEE = mod.year;
  }
  if (_echangesParts_(d).length > 1) {
    const fermee = _echangesFermee_(d);
    if (fermee) throw new Error(fermee + ' avec une autre année');
    const opts = Object.assign({}, mod);
    ['type', 'year', 'date', 'date2', 'doctorId', 'doctorId2'].forEach(function (k) { delete opts[k]; });
    if (mod.dryRun) { _echangesJouer_(d, opts); return { rInfos: [], reposes: [], reports18: [], infos: [], rea1: [] }; }
    const releves2 = _echangesReleves_(d);
    _echangesJouer_(d, opts);
    const s2 = _echangesSuites_(releves2, mod.par || 'comité');
    if (s2.infos.length) logAction('geste du comité ' + mod.type + ' ' + d.DATE + ' / ' + d.DATE2 + ' — ' + s2.infos.join(' · '));
    if (_echangesSansObjet_()) _echangesVersKV_();
    return s2;
  }
  const releveR = _recupsReleve_(d.ANNEE, [d.DEMANDEUR, d.RECEVEUR]);
  const releve18 = _echanges18Releve_(d.ANNEE, [d.DEMANDEUR, d.RECEVEUR]);
  applyModification(mod);
  const s = _gesteSuites_(d, releveR, releve18, mod.par || 'comité');
  if (s.infos.length) logAction('geste du comité ' + mod.type + ' ' + d.DATE + ' — ' + s.infos.join(' · '));
  // (12/11/2026) Une demande entre MAR qui portait sur cette garde n'a plus d'objet.
  if (!mod.dryRun && _echangesSansObjet_()) _echangesVersKV_();
  return s;
}
