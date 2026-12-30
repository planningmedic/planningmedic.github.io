// ⚠️ RÈGLE (détecteur de dérive dépôt↔Apps Script) : incrémenter cette version
// à CHAQUE push de ce fichier. Le diagnostic (admin → Maintenance) compare la
// version déployée ici avec celle du dépôt et signale toute recopie oubliée.
const GAS_VERSION_MIROIR = '2026-12-30.2';   // (30/12/2026) .2 : le volet du comité (liberal_{année}) porte les patients lib signalés · (29/12/2026) .1 : config_admin porte la semaine type des vacances scolaires (CS_VACANCES + PERIODES_VAC) · (25/12/2026) .3 : la tuile de saisie apparaît après le staff vacances · (25/12/2026) .2 : config_admin porte les placements enregistrés (voyant « Vue équipe ») · (25/12/2026) .1 : config_admin porte la liste des membres du comité · (13/12/2026) .1 : config_admin porte le suivi des secteurs (suiviSecteurs : demandes d'arbitrage ouvertes, semaines validées) · (12/12/2026) .1 : gardes_{Y} porte les formations la journée (garde gardée) ; setFormationGarde pousse `gardes` · (11/12/2026) .1 : config_admin porte les consultations posées par les secteurs (posesSecteurs) — le comité les voit sans appel à Apps Script · (09/12/2026) .1 : la fiche vacances_admin porte seuilsPresence, anneeIndispos et staffFerme (le staff ne redemande plus la config au serveur) · (08/12/2026) .4 : les échanges ne sont plus poussés DANS la requête du geste (le MAR attendait l'envoi) — la page demande la poussée juste après, sans l'attendre (action pousserEchanges) · (08/12/2026) .3 : DOCUMENTS — la liste des dates tient en plusieurs morceaux ; au-delà de ~150 documents, une cinquantaine étaient oubliés à chaque passage et recopiés en boucle (1 écriture au relais par heure pour rien) · (08/12/2026) .2 : LE REGROUPEMENT NE SERT QUE QUAND LE QUOTA CHAUFFE — le serveur compte ses écritures du jour au relais ; sous 400 la poussée part tout de suite, au-delà elle se regroupe par 5 min jusqu'à minuit UTC ; durée de la poussée et compteur écrits dans LOGS · (08/12/2026) .1 : la note de poussée ne rend plus le verrou d'écriture en cours d'action (_rendreVerrou_) — la poussée immédiate des échanges repasse du même coup sous verrou · (07/12/2026) .3 : ÉCHANGES POUSSÉS TOUT DE SUITE — après un geste d'échange ou de bourse, la seule clé `echanges` part dans la requête (1 écriture par geste) ; le reste demeure regroupé à 5 min, qui rattrape aussi un échec · (07/12/2026) .2 : REGROUPEMENT DES POUSSÉES (au plus une toutes les 5 min, quota Cloudflare) et DÉCLENCHEUR DE POUSSÉE COINCÉ REMPLACÉ — un déclencheur miroirRattrapage armé depuis plus de 10 min (ou d'âge inconnu) est supprimé et réarmé à la note suivante ; constaté : aucune poussée différée depuis le 24/11, copie rapide rafraîchie seulement par la synchro horaire · (07/12/2026) .1 : deplacerRecup fait suivre la copie rapide (indispos, gardes, planning) · (29/11/2026) .2 : une modification faite depuis la page admin rafraîchit l'année de la garde (lue dans la modification), plus l'année active ; « Vérifier » les récupérations n'écrit rien et ne repousse plus rien ; l'alerte « année absente » ne vise plus que les familles rangées par année · (29/11/2026) .1 : une saisie à la main dans GARDES_{Y} republie le planning de l'année (déjà publiée) et arme les mails de changement · (27/11/2026) .4 : vacances_admin porte janvierSuivant · .3 : declinerBourse repousse les échanges (offre réservée déclinée), année lue dans l'offre · (27/11/2026) .2 : une saisie dans JANVIER_SUIVANT rafraîchit l'écran de pose et les compteurs · .1 : vacances_admin porte les reliquats (onglet Récap du comité) · (26/11/2026) .1 : une saisie dans RELIQUATS rafraîchit les compteurs et l'écran de pose · (25/11/2026) .3 : bourse aux gardes — déposer et retirer repoussent les échanges, prendre comme une acceptation ; année lue dans l'offre · (25/11/2026) .2 : la clé ordre_vac porte trois années (y, y+1, y+2) — rang au prochain staff vacances dans le récapitulatif · (25/11/2026) .1 : semaine type des salles (onglet SALLES_TYPE) dans config_admin, repoussée sur édition manuelle · (20/11/2026) .1 : poussée différée par année — chaque famille n'est repoussée que pour ses années, les familles sans année une seule fois avec l'année active (≈ 3 écritures Cloudflare de moins par échange accepté, config_admin ne bascule plus sur 2027) · (19/11/2026) .1 : notes du planning (PLANNING_NOTES) dans config_admin, poussées après savePlanningNotes et sur édition manuelle · (12/11/2026) copie des statistiques : V, WE = samedis + dimanches et sa part (champsWeStats_) · (11/11/2026) accepter ou annuler un échange repousse le planning de l'année DE LA DEMANDE (lue dans ECHANGES), plus l'année active · (11/11/2026) annulerEchange rafraîchit les échanges · (11/11/2026) recupsReparer rafraîchit planning et gardes · (06/11/2026) retrait d'annonceFinSaisie (envoyée) · (02/11/2026) commentaire : identifiants d'exemple fictifs · (27/10/2026) champ ordreMc dans acces · (20/10/2026) clé etablissement (nom et adresse du devis) · (21/10) setVeilleAbo → veille_marques

/* ═══════════════════════════════════════════════════════════════════════
   MIROIR.GS — alimentation du miroir de lecture Cloudflare
   ═══════════════════════════════════════════════════════════════════════

   POURQUOI. Mesures du 03/08 : un appel Apps Script coûte 2,5 à 5 s quel
   que soit le travail serveur (compilation des ~575 Ko à CHAQUE requête,
   redirection 302, file d'attente par compte). Les pages qui LISENT via
   Apps Script ne peuvent donc jamais s'ouvrir vite. Le miroir Cloudflare
   sert les mêmes données en ~150 ms : ce fichier est le tuyau qui l'alimente.

   PRINCIPE. Apps Script reste le SEUL écrivain des données. Après chaque
   écriture réussie, il dépose une copie à jour chez Cloudflare (POST /push,
   jeton secret). En filet, une synchronisation complète horaire résorbe
   tout écart (envoi raté, modification à la main dans le classeur).

   SÉCURITÉ.
   - Le jeton d'écriture vit dans les PROPRIÉTÉS DU SCRIPT (clé
     MIROIR_PUSH_TOKEN), JAMAIS dans ce fichier ni dans le dépôt.
   - Les codes d'accès ne quittent jamais le script en clair : seules leurs
     empreintes SHA-256 sont déposées (clé `acces`), pour que le Worker
     authentifie sans détenir les codes.
   - Le code du SECRÉTARIAT n'est PAS déposé, même en empreinte : ce rôle
     n'a aucune lecture au miroir (règle de _routeRequete_ conservée), son
     empreinte n'y a donc aucun usage.
   - LISTE ROUGE RÉVISÉE le 17/08/2026 : PARAMETRES/CONFIG, Gmail et les
     journaux n'y transitent toujours JAMAIS. Le RELEVÉ LIBÉRAL, lui, y est
     désormais admis (clé `releve_liberal_{Y}`), sur décision du responsable.
     Motif : la page du suivi tombait par intermittence — elle était la
     dernière à ne parler qu'à Apps Script — et un échec s'y affichait
     « aucun relevé saisi », ce qui est un mensonge.
     Ce qui protège : la clé est réservée aux MEMBRES DU GROUPEMENT côté
     Worker (role mar + liberal), soit exactement la règle de l'action
     getReleveLiberal. Mêmes données, mêmes personnes, même code d'accès —
     seul le lieu de stockage change.

   JAMAIS BLOQUANT. Toute fonction de ce fichier avale ses erreurs : un
   miroir en panne ne doit JAMAIS faire échouer une écriture du portail.
   Le filet horaire rattrape ; le client, lui, se replie sur le circuit GAS.

   CONTRAT DES CLÉS (doit rester identique à CLE_VALIDE dans
   cloudflare/worker.js ; le Worker refuse toute clé hors liste) :
     acces, annees, secteurs, config_admin,
     planning_{Y}, affectations_{Y}, indispos_{Y}
   AJOUT 04/08 : clés `topos`, `staffs`, `veille`, `protocoles`, `annuaire`
   (tuiles du dashboard, enveloppes {success:true,…} stockées telles quelles).
   Pas d'accroche d'écriture pour elles : topos/protocoles vivent dans des
   dossiers Drive gérés à la main, veille via son déclencheur hebdo — la
   synchro HORAIRE est leur seule source de fraîcheur (délai assumé : ces
   contenus changent rarement). Décision vacances : getVacConfig est PAR MAR
   (quota, TP) et reste au GAS, appelé SANS bloquer l'affichage — pas de clé
   miroir.
   ═══════════════════════════════════════════════════════════════════ */

const MIROIR_URL = 'https://miroir.planningmedic.workers.dev';

/* Quelles écritures rafraîchissent quelles clés. Table SÉPARÉE de
   WRITE_ACTIONS_LOCK : savePlanningOverridesBatch, par exemple, est une
   écriture avec verrou dédié (code.gs) qui ne figure pas dans LOCK.
   Principe : pousser un peu trop large plutôt que trop étroit — une clé
   repoussée à l'identique ne coûte qu'un envoi, une clé oubliée coûte une
   donnée périmée servie à 23 MARs. */
/* (2026-08-04.5, AUDIT) Une famille = ce que l'action MODIFIE REELLEMENT — récit : docs/JOURNAL-Planning-Med.md §130 */
const MIROIR_APRES_ECRITURE = {
  publishPlanning:            ['planning', 'affectations', 'annees', 'config_admin', 'gardes', 'stats'],
  setDailyStatus:             ['gardes', 'indispos'],
  setFormationGarde:          ['gardes'],   // (12/12/2026) formation la journée, garde gardée : l'onglet Statuts la relit (publication : bouton Publier)
  applyModification:          ['planning', 'config_admin', 'gardes', 'stats'],
  creerEchange:               ['echanges'],   // (13/08/2026) une demande créée → l'écran des 23 suit
  repondreEchange:            ['planning', 'config_admin', 'gardes', 'stats', 'echanges'],   // acceptation = écriture planning
  annulerEchange:             ['echanges'],   // (11/11/2026) demande annulée : seul l'onglet des échanges change
  deposerBourse:              ['echanges'],   // (25/11/2026) bourse aux gardes : une offre en vitrine
  retirerBourse:              ['echanges'],   // (25/11/2026) offre retirée
  declinerBourse:             ['echanges'],   // (27/11/2026) offre réservée déclinée
  prendreBourse:              ['planning', 'config_admin', 'gardes', 'stats', 'echanges'],   // (25/11/2026) offre prise = don joué, écriture planning
  recupsReparer:              ['planning', 'config_admin', 'gardes', 'stats'],   // (11/11/2026) bouton Réparer : R posés ou retirés
  deleteOverride:             ['config_admin'],
  savePlanningOverridesBatch: ['config_admin'],
  savePlanningNotes:          ['config_admin'],   // (19/11/2026) interne en réa et infos du jour : le comité les relit dans config_admin
  generateGardes:             ['annees', 'acces', 'config_admin', 'gardes', 'stats'],   // (22/08) `acces` porte la phase TP : la tuile doit suivre la génération
  declareLiberal:             ['liberal'],   // (2026-08-05.9) un MAR déclare → le volet du comité suit
  deleteLiberal:              ['liberal'],
  libHorsSecteur:             ['liberal'],   // (30/12/2026) patient lib hors secteur signalé → le volet du comité suit
  // (17/08/2026) La bibliotheque de cotations types s'edite depuis une page :
  // ce qui est enregistre doit parvenir aux 19 sans attendre la synchro horaire.
  saveCotationType:           ['cotations_type'],
  deleteCotationType:         ['cotations_type'],
  saveCotationsTypeLot:       ['cotations_type'],   // (01/10/2026) import Excel : une seule poussee pour tout le lot
  archiveYear:                ['planning', 'affectations', 'annees', 'acces', 'config_admin', 'gardes', 'stats'],
  setActiveYear:              ['annees', 'acces', 'config_admin'],
  initYear:                   ['annees', 'config_admin'],
  // Affectations sectorielles
  saveAffectations:           ['affectations'],
  saveAffectationsMar:        ['affectations'],
  // Médecins et codes d'accès
  saveMedecin:                ['acces', 'config_admin'],
  resetCodeMar:               ['acces', 'config_admin'],
  addMedecinToGroupe:         ['config_admin'],
  saveConfig:                 ['acces', 'config_admin'],
  savePeriodes:               ['config_admin', 'vacances_admin'],
  saveGroupes:                ['config_admin', 'vacances_admin', 'ordre_vac'],
  // Indisponibilités (l'année de campagne et son état vivent dans `acces`)
  /* (23/08/2026) Un temps partiel s'écrit dans GARDES et republie le planning :
     les deux familles doivent suivre, sinon la grille du comité et le planning
     des 23 restent périmés jusqu'à la synchro horaire. */
  saveIndispos:               ['indispos', 'acces', 'gardes', 'planning'],
  deplacerRecup:              ['indispos', 'gardes', 'planning'],   // (07/12/2026) récup de samedi déplacée par le MAR : GARDES change, la clé de pose suit
  deciderJourTp:              ['indispos', 'acces', 'gardes', 'planning'],
  deciderJourTpLot:           ['indispos', 'acces', 'gardes', 'planning'],
  saveIndisposBatch:          ['indispos', 'acces'],
  poserAbsenceLongue:         ['indispos', 'acces'],
  annulerAbsenceLongue:       ['indispos', 'acces'],
  clearIndisposYear:          ['indispos', 'acces'],
  setIndisposYear:            ['indispos', 'acces'],
  staffTermine:               ['indispos', 'acces'],   // (25/12/2026) la saisie s'ouvre : la tuile des MAR apparaît
  // (2026-08-08.1) Lu/★ par MAR : la marque suit sur les autres appareils
  // en ~1-2 min (accroche différée) ; l'écran qui a marqué est déjà à jour
  // (optimisme + file locale du dashboard).
  markVeille:                 ['veille_marques'],
  setVeilleAbo:               ['veille_marques'],   // (21/10/2026) l'abonnement au mail du lundi voyage avec les marques
};

/* ── POINT D'ACCROCHE — appelé par doGet (Indispos.gs) après le routage ──
   `e` : l'événement brut ; `outTexte` : la réponse déjà produite.
   Ne pousse que si l'action est une écriture connue ET que la réponse
   annonce un succès (une écriture refusée ne change rien au classeur).
   Coût pour les LECTURES : un lookup d'objet, ~0 ms. */
/* (2026-08-05.6) ACCROCHE DIFFEREE — récit : docs/JOURNAL-Planning-Med.md §131 */
const MIROIR_CLE_ATTENTE = 'MIROIR_POUSSEES_EN_ATTENTE';
/* (07/12/2026) Heure d'armement du déclencheur de poussée différée, et âge au-delà
   duquel un déclencheur encore présent est tenu pour coincé (il part normalement
   à l'heure prévue et se supprime lui-même en premier). */
const MIROIR_CLE_ARME = 'MIROIR_RATTRAPAGE_ARME_LE';
/* (07/12/2026) REGROUPEMENT : la poussée différée part 5 min après la première
   note ; tout ce qui est noté entre-temps part dans le même envoi. Au plus une
   poussée toutes les 5 min (≈ 290 par jour au pire), pour tenir le quota gratuit
   de 1 000 écritures Cloudflare par jour — décision du responsable. La synchro
   horaire reste le filet. */
const MIROIR_RATTRAPAGE_DELAI_MS = 5 * 60 * 1000;
const MIROIR_RATTRAPAGE_PERIME_MS = MIROIR_RATTRAPAGE_DELAI_MS + 5 * 60 * 1000;
/* (08/12/2026) LE REGROUPEMENT NE SERT QUE QUAND LE QUOTA CHAUFFE. Regrouper tous les
   jours retardait la copie de 5 à 6 min pour tout le monde, alors que le quota gratuit
   (1 000 écritures par jour) n'est menacé que deux jours par an : un jour ordinaire en
   consomme quelques dizaines. Le serveur compte donc ce qu'il écrit au relais dans la
   journée (jour UTC, comme le quota) :
     - sous MIROIR_SEUIL_REGROUPEMENT : la poussée part tout de suite (déclencheur à 1 s,
       que Google lance en pratique dans la minute ou deux) ;
     - au-delà : repli sur le regroupement à 5 min, jusqu'au lendemain.
   Le seuil est prudent : le serveur ne voit pas les écritures faites directement au
   relais (gestes de placement du comité, pense-bête). Les échanges, eux, partent dans
   la requête quel que soit le compteur (1 écriture par geste). */
const MIROIR_RATTRAPAGE_DELAI_COURT_MS = 1000;
const MIROIR_SEUIL_REGROUPEMENT = 400;
const MIROIR_CLE_COMPTEUR = 'MIROIR_ECRITURES_JOUR';
function _miroirJourUtc_() { return new Date().toISOString().slice(0, 10); }
function _miroirEcrituresDuJour_() {
  try {
    const c = JSON.parse(PropertiesService.getScriptProperties().getProperty(MIROIR_CLE_COMPTEUR) || 'null');
    return (c && c.j === _miroirJourUtc_()) ? (Number(c.n) || 0) : 0;
  } catch (e) { return 0; }
}
/* Ajoute n écritures au compteur du jour. Le franchissement du seuil s'écrit une fois dans
   LOGS. Jamais bloquant : un compteur illisible vaut zéro (poussée immédiate), et la
   synchro horaire reste le filet. Deux exécutions simultanées peuvent perdre un ajout :
   le seuil est assez bas pour l'absorber. */
function _miroirCompterEcritures_(n) {
  n = Number(n) || 0;
  if (!(n > 0)) return;
  try {
    const avant = _miroirEcrituresDuJour_();
    const apres = avant + n;
    PropertiesService.getScriptProperties().setProperty(MIROIR_CLE_COMPTEUR, JSON.stringify({ j: _miroirJourUtc_(), n: apres }));
    if (avant < MIROIR_SEUIL_REGROUPEMENT && apres >= MIROIR_SEUIL_REGROUPEMENT) {
      try { logAction('miroir : ' + apres + ' écritures au relais aujourd\'hui (seuil ' + MIROIR_SEUIL_REGROUPEMENT
        + ' sur 1 000) — les poussées sont regroupées par 5 min jusqu\'à minuit UTC'); } catch (e) {}
    }
  } catch (e) {}
}
function _miroirDelaiPoussee_() {
  return _miroirEcrituresDuJour_() >= MIROIR_SEUIL_REGROUPEMENT ? MIROIR_RATTRAPAGE_DELAI_MS : MIROIR_RATTRAPAGE_DELAI_COURT_MS;
}
/* (29/11/2026) Les familles dont la clé porte l'année (planning_2027, gardes_2027…) :
   pour elles seules, une année absente de la requête est un vrai risque. */
const MIROIR_FAMILLES_PAR_ANNEE = ['planning', 'affectations', 'gardes', 'joursferies', 'stats', 'liberal', 'indispos'];

/* (11/11/2026 — vu en réel) L'ANNÉE D'UN ÉCHANGE SE LIT DANS LA DEMANDE.
   Accepter ou annuler n'envoie que l'identifiant de la demande, sans année :
   l'accroche se repliait sur l'année ACTIVE (2026) et ne repoussait pas le
   planning 2027 que l'échange venait de modifier. Les écrans (vue annuelle,
   « Mes gardes ») restaient sur l'ancien planning jusqu'à la poussée suivante
   (mails de changement, environ 10 min plus tard) ou la synchro horaire. */
function _miroirAnneeDuPayload_(payload) {
  if (Number(payload.year)) return Number(payload.year);
  /* (29/11/2026) La page admin range l'année DANS la modification (gardes.gs la lit
     là) : l'accroche ne la voyait pas et repoussait l'année active. */
  /* (30/12/2026) Signalé en décembre pour janvier : le volet de l'année du JOUR OPÉRATOIRE. */
  if (payload.action === 'libHorsSecteur' && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.date || ''))) return anneePlanning(payload.date);
  if (payload.modification && Number(payload.modification.year)) return Number(payload.modification.year);
  if (payload.id && (payload.action === 'repondreEchange' || payload.action === 'annulerEchange' || payload.action === 'prendreBourse' || payload.action === 'retirerBourse' || payload.action === 'declinerBourse')) {
    try {
      const d = _echangesLignes_().lignes.find(function (l) { return String(l.ID) === String(payload.id); });
      if (d && Number(d.ANNEE)) return Number(d.ANNEE);
    } catch (e) { /* repli ci-dessous */ }
  }
  return 0;
}

function miroirApresRequete_(e, outTexte) {
  try {
    const payload = JSON.parse((e && e.parameter && e.parameter.payload) || '{}');
    const familles = MIROIR_APRES_ECRITURE[payload.action];
    if (!familles) return;
    if (String(outTexte || '').indexOf('"success":true') === -1) return;
    /* (29/11/2026) « Vérifier » les récupérations (sans appliquer) n'écrit rien : rien à repousser. */
    if (payload.action === 'recupsReparer' && payload.appliquer !== true) return;
    const anneeLue = _miroirAnneeDuPayload_(payload);
    const annee = anneeLue || getActiveYear();
    _miroirNoterPoussee_(familles, annee);
    /* (08/12/2026) LES ÉCHANGES NE SONT PLUS POUSSÉS DANS LA REQUÊTE. Du 07 au 08/12 la clé
       `echanges` partait ici même, avant la réponse : les collègues voyaient l'offre tout de
       suite, mais celui qui venait de cliquer attendait l'envoi en plus (≈ 2 à 4 s mesurées
       sur un envoi comparable). Règle du responsable (08/12) : ce que fait un MAR doit lui
       paraître immédiat. La réponse repart donc sans attendre ; la page demande la poussée
       juste après, dans un appel séparé qu'elle n'attend pas (action `pousserEchanges`,
       equipe.gs). La famille reste dans la note ci-dessus : une page d'avant, ou un appel
       perdu, est rattrapé par la poussée différée. */
    const immediat = '';
    /* (23/08/2026) TRACE — récit : docs/JOURNAL-Planning-Med.md §132 */
    /* (29/11/2026) L'alerte ne vise que les familles rangées par année : config_admin
       (notes, placements) est une seule clé, l'année active y est la bonne. */
    const parAnnee = familles.some(function (f) { return MIROIR_FAMILLES_PAR_ANNEE.indexOf(f) > -1; });
    logAction('miroir : ' + payload.action + ' → familles [' + familles.join(',') + '] année ' + annee
              + (anneeLue || !parAnnee ? '' : ' (ANNÉE ABSENTE du payload — repli sur l\'année active)') + immediat);
  } catch (err) { /* jamais bloquant */ }
}

/* Fusionne familles + annee dans la file d'attente persistee, sous verrou
   (deux ecritures paralleles ne s'ecrasent pas), et garantit le declencheur. */
function _miroirNoterPoussee_(familles, annee) {
  const verrou = LockService.getScriptLock();
  try { verrou.waitLock(5000); } catch (e) { /* sans verrou : on note quand meme */ }
  try {
    const props = PropertiesService.getScriptProperties();
    let attente = {};
    try { attente = JSON.parse(props.getProperty(MIROIR_CLE_ATTENTE) || '{}'); } catch (e) { attente = {}; }
    attente.familles = attente.familles || {};
    attente.annees = attente.annees || {};
    var etaitVide = !Object.keys(attente.familles).length;
    familles.forEach(function (f) { attente.familles[f] = true; });
    attente.annees[String(annee)] = true;
    /* (20/11/2026) La paire famille → année est retenue : voir _miroirPlanRattrapage_. */
    attente.parAnnee = attente.parAnnee || {};
    const pa = attente.parAnnee[String(annee)] = attente.parAnnee[String(annee)] || {};
    familles.forEach(function (f) { pa[f] = true; });
    props.setProperty(MIROIR_CLE_ATTENTE, JSON.stringify(attente));
  } finally {
    _rendreVerrou_(verrou);   // (08/12/2026) jamais pendant une écriture du routeur — voir _rendreVerrou_ (Indispos.gs)
  }
  /* Declencheur verifie SEULEMENT quand la file etait vide : une note deja
     presente implique un declencheur en attente (ou un cas d'echec couvert
     par la synchro horaire). L'ecriture typique ne paie ainsi que la note
     (~100 ms), pas l'inventaire des declencheurs.
     ── INVENTAIRE DES FENETRES DE PERTE (audit du 05/08) — toutes bornees :
     l'ECRITURE DU CLASSEUR, elle, est TOUJOURS synchrone dans l'action ;
     seul le rafraichissement de la COPIE de lecture peut etre retarde.
     (a) echec d'ecriture de la note (quota props) → miroir rattrape par la
         synchro HORAIRE ; (b) verrou indisponible 5 s + deux notes
         simultanees → la derniere gagne, l'autre rattrapee par la synchro ;
     (c) echec de creation du declencheur → idem. Pire cas absolu : copie de
     lecture en retard d'UNE heure, donnees du classeur intactes. */
  /* (23/08/2026) BLOCAGE DÉFINITIF CORRIGÉ — récit : docs/JOURNAL-Planning-Med.md §133 */
  /* (07/12/2026 — vu en réel) DÉCLENCHEUR COINCÉ. Aucune « poussée différée » dans
     LOGS du 24/11 au 07/12 : la copie rapide n'était rafraîchie que par la synchro
     horaire (la cloche, un échange accepté… jusqu'à une heure de retard). Cause la
     plus probable : un déclencheur miroirRattrapage resté dans la liste sans jamais
     partir — sa seule présence empêchait d'en armer un neuf. Désormais un
     déclencheur armé depuis plus de 5 min, ou dont l'heure d'armement est inconnue,
     est supprimé et remplacé, avec une ligne dans LOGS. Le délai de 5 min (regroupement)
     laisse 10 min avant de juger un déclencheur coincé. */
  const props = PropertiesService.getScriptProperties();
  const presents = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'miroirRattrapage';
  });
  let armer = !presents.length;
  if (presents.length) {
    const arme = Number(props.getProperty(MIROIR_CLE_ARME) || 0);
    if (!arme || Date.now() - arme > MIROIR_RATTRAPAGE_PERIME_MS) {
      presents.forEach(function (t) { try { ScriptApp.deleteTrigger(t); } catch (e) {} });
      armer = true;
      try { logAction('miroir : déclencheur de poussée coincé remplacé (' + presents.length + ', armé '
        + (arme ? Math.round((Date.now() - arme) / 60000) + ' min avant' : 'à une heure inconnue') + ')'); } catch (e) {}
    }
  }
  if (armer) {
    try {
      ScriptApp.newTrigger('miroirRattrapage').timeBased().after(_miroirDelaiPoussee_()).create();   // (08/12/2026) tout de suite, ou 5 min si le quota chauffe
      props.setProperty(MIROIR_CLE_ARME, String(Date.now()));
    }
    catch (e) { try { logAction('miroir : déclencheur impossible — ' + e.message); } catch (e2) {} }
  }
}

/* Execute par le declencheur (5 min apres la premiere note — regroupement, 07/12/2026) : pousse le cumul,
   se nettoie. Un echec ici n'est pas grave : la synchro horaire repasse. */
function miroirRattrapage() {
  // Supprimer NOS declencheurs d'abord : meme si la pousse echoue, pas d'orphelins.
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'miroirRattrapage') {
      try { ScriptApp.deleteTrigger(t); } catch (e) {}
    }
  });
  try { PropertiesService.getScriptProperties().deleteProperty(MIROIR_CLE_ARME); } catch (e) {}
  const verrou = LockService.getScriptLock();
  let attente = null;
  try { verrou.waitLock(10000); } catch (e) {}
  try {
    const props = PropertiesService.getScriptProperties();
    try { attente = JSON.parse(props.getProperty(MIROIR_CLE_ATTENTE) || 'null'); } catch (e) { attente = null; }
    props.deleteProperty(MIROIR_CLE_ATTENTE);
  } finally {
    try { verrou.releaseLock(); } catch (e) {}
  }
  if (!attente || !attente.familles) return;
  const familles = Object.keys(attente.familles);
  const plan = _miroirPlanRattrapage_(attente, getActiveYear());
  const annees = plan.map(function (p) { return p.annee; });
  const bilan = [];
  const _debut = Date.now();   // (08/12/2026) la durée s'écrit dans LOGS : c'est elle qui dira si une poussée peut partir dans la requête
  plan.forEach(function (p) {
    const y = p.annee;
    try {
      const r = miroirPousserFamilles_(p.familles, y, false);
      bilan.push(y + (r && r.success === false ? ' ÉCHEC : ' + (r.error || '?') : ' ok')
                 + (r && r.ecrites !== undefined ? ' — ' + r.ecrites + ' écrite(s)' : '')
                 + (r && r.listeEcrites ? ' [' + r.listeEcrites.join(' ') + ']' : '')
                 + (r && r.refusesWorker && r.refusesWorker.length
                    ? ' — ⚠ REFUSÉES PAR LE RELAIS : [' + r.refusesWorker.join(' ') + ']' : '')
                 + (r && r.inchangees ? ', ' + r.inchangees + ' inchangée(s)'
                    + (r.listeInchangees ? ' [' + r.listeInchangees.join(' ') + ']' : '') : ''));
    } catch (e) { bilan.push(y + ' ÉCHEC : ' + e.message); }
  });
  Logger.log('miroirRattrapage : ' + familles.join(',') + ' / annees ' + annees.join(','));
  logAction('miroir : poussée différée [' + familles.join(',') + '] → ' + bilan.join(' · ')
            + ' (' + (Math.round((Date.now() - _debut) / 100) / 10) + ' s, ' + _miroirEcrituresDuJour_() + ' écriture(s) ce jour)');
  /* Course rare : une ecriture a note PENDANT cette pousse (sa file n'etait
     pas vide → elle n'a pas cree de declencheur, et le notre est deja
     supprime). On re-arme pour elle. */
  try {
    if (PropertiesService.getScriptProperties().getProperty(MIROIR_CLE_ATTENTE)) {
      ScriptApp.newTrigger('miroirRattrapage').timeBased().after(_miroirDelaiPoussee_()).create();   // (08/12/2026)
      PropertiesService.getScriptProperties().setProperty(MIROIR_CLE_ARME, String(Date.now()));
    }
  } catch (e) { /* synchro horaire */ }
}

/* ═══ PLAN DE LA POUSSÉE DIFFÉRÉE (20/11/2026 — vu en réel) ═══════════════
   Relevé Cloudflare du 20/11 : 456 écritures entre 10 h et 11 h, ~960 sur la
   journée pour un plafond gratuit de 1 000. Cause : la file mélangeait les
   familles et les années. Une acceptation d'échange (familles 2027) suivie de
   sa notification (famille notifs, année active 2026) faisait repousser
   TOUTES les familles pour LES DEUX années : 8 à 9 écritures au lieu de 5 à 6.
   Pire, config_admin (clé unique, sans année dans son nom) était bâtie deux
   fois, 2026 puis 2027 : la copie gardait la version 2027 (anneeSuivante
   faux), que la synchro horaire remettait en 2026 — une écriture de plus à
   chaque heure, et un drapeau « année suivante » faux entre-temps.
   Désormais : chaque famille liée à une année n'est poussée que pour SES
   années ; les familles sans année (une seule clé pour tous) ne le sont
   qu'une fois, avec l'année active — exactement comme la synchro horaire.
   Ancienne note sans parAnnee (posée avant la mise à jour) : produit
   croisé, l'ancien comportement. */
const MIROIR_FAMILLES_SANS_ANNEE = {
  acces: 1, annees: 1, secteurs: 1, specialites: 1, releve_liberal: 1,
  cotations_type: 1, etablissement: 1, config_admin: 1, echanges: 1,
  notifs: 1, tuiles: 1, mail: 1, vacances_admin: 1, ordre_vac: 1,
  veille_marques: 1,
};
function _miroirPlanRattrapage_(attente, actif) {
  const parAnnee = {};
  if (attente && attente.parAnnee && typeof attente.parAnnee === 'object') {
    Object.keys(attente.parAnnee).forEach(function (y) {
      parAnnee[y] = Object.keys(attente.parAnnee[y] || {});
    });
  } else {
    const fams = Object.keys((attente && attente.familles) || {});
    const ans = Object.keys((attente && attente.annees) || {});
    (ans.length ? ans : [String(actif)]).forEach(function (y) { parAnnee[y] = fams.slice(); });
  }
  const sansAnnee = {};
  const plan = {};
  Object.keys(parAnnee).forEach(function (y) {
    parAnnee[y].forEach(function (f) {
      if (MIROIR_FAMILLES_SANS_ANNEE[f] === 1) { sansAnnee[f] = true; return; }
      (plan[y] = plan[y] || {})[f] = true;
    });
  });
  if (Object.keys(sansAnnee).length) {
    const ya = String(actif);
    plan[ya] = plan[ya] || {};
    Object.keys(sansAnnee).forEach(function (f) { plan[ya][f] = true; });
  }
  return Object.keys(plan).sort().map(function (y) {
    return { annee: Number(y), familles: Object.keys(plan[y]) };
  });
}

/* ── SYNCHRO COMPLÈTE — filet horaire + amorçage initial ─────────────────
   À lancer UNE FOIS à la main depuis l'éditeur Apps Script (Exécuter >
   miroirSyncComplet) pour remplir le miroir, puis automatiquement chaque
   heure via miroirInstallerDeclencheur(). */
function miroirSyncComplet() {
  try { if (typeof _bat_ === 'function') _bat_('miroirSyncComplet'); } catch (e) {}   // (27/08) battement de cœur — lu par le diagnostic
  const familles = ['acces', 'annees', 'secteurs', 'config_admin',
                    'planning', 'affectations', 'indispos', 'tuiles',
                    'gardes', 'joursferies', 'stats', 'vacances_admin', 'mail', 'liberal',
                    'specialites', 'cotations_type', 'etablissement', 'releve_liberal',
                    'veille_marques', 'ordre_vac', 'echanges', 'notifs'];
  try { PropertiesService.getScriptProperties().deleteProperty(MIROIR_CLE_ATTENTE); } catch (e) {}   // la synchro pousse un sur-ensemble : la note devient caduque
  /* (2026-08-20.1) UNE FOIS PAR JOUR, tout repart sans condition — récit : docs/JOURNAL-Planning-Med.md §134 */
  try { if (new Date().getHours() === 4) miroirOublierEmpreintes(); } catch (e) {}
  const res = miroirPousserFamilles_(familles, getActiveYear(), true);   // synchro : toutes les annees consultables
  Logger.log('miroirSyncComplet : ' + JSON.stringify(res));
  return res;
}

/* Installe le déclencheur horaire (idempotent : supprime d'abord les
   déclencheurs existants de miroirSyncComplet pour ne jamais en empiler). */
/* (2026-08-05.8) MODIFICATIONS MANUELLES DU CLASSEUR — récit : docs/JOURNAL-Planning-Med.md §135 */
/* (2026-08-06.11) Liste établie par INVENTAIRE — récit : docs/JOURNAL-Planning-Med.md §136 */
const MIROIR_ONGLETS_SUIVIS = {
  GARDES:       ['gardes', 'indispos', 'stats'],   // statuts et gardes
  STATS_GARDES: ['gardes', 'stats'],               // équité de référence et dette
  INDISPOS:     ['indispos'],
  NOTIFS_JOURNAL: ['notifs'],                      // (23/08 — cloche) une ligne retirée à la main : la copie suit
  MEDECINS:     ['config_admin', 'annees', 'acces'],
  SECTEURS:     ['secteurs'],
  SPECIALITES:  ['specialites'],                   // (17/08/2026) page de cotation
  COTATIONS_TYPE: ['cotations_type'],              // (17/08/2026) page de cotation
  ETABLISSEMENT: ['etablissement'],                // (20/10/2026) nom et adresse du devis
  AFFECTATIONS: ['affectations', 'config_admin'],  // détermine les cases à pourvoir
  PLANNING_OVERRIDES: ['config_admin'],
  PLANNING_NOTES: ['config_admin'],               // (19/11/2026) correction manuelle d'une note du planning
  CS_TEMPLATE:  ['config_admin'],                  // modèle de consultations
  CS_VACANCES:  ['config_admin'],                  // (29/12/2026) semaine type des vacances scolaires
  SALLES_TYPE:  ['config_admin'],                  // (25/11/2026) semaine type des salles
  SEUILS:       ['config_admin'],                  // bornes de la carte de tension
  LIBERAL:      ['liberal'],
  LIB_HORS_SECTEUR: ['liberal'],                   // (30/12/2026) correction manuelle d'un signalement
  /* ⚠️ ORDRE SIGNIFICATIF : 'LIBERAL_CA_2026' commence par 'LIBERAL_' et
     correspond donc AUSSI à l'entrée ci-dessus. La boucle garde la DERNIÈRE
     correspondance : cette ligne doit rester APRÈS 'LIBERAL', sans quoi une
     saisie du relevé rafraîchirait le volet du comité au lieu du relevé. */
  LIBERAL_CA:   ['releve_liberal'],                // (17/08/2026) saisie mensuelle du relevé
  PERIODES_VAC: ['vacances_admin', 'stats', 'config_admin'],   // (29/12/2026) config_admin : dates de la semaine type des vacances
  RELIQUATS:    ['gardes', 'vacances_admin'],
  JANVIER_SUIVANT: ['gardes', 'vacances_admin'],   // (27/11/2026) janvier N+1 posé pendant N : écran de pose et compteurs     // (26/11/2026) reliquat de vacances saisi : les compteurs et l'écran de pose suivent
  CONFIG_CONGES: ['vacances_admin'],               // (14/09/2026) les quotas sont dans vacances_admin : une modification les rafraîchit
  GROUPES_VAC:  ['vacances_admin', 'ordre_vac'],
  VEILLE_MARQUES: ['veille_marques'],              // (2026-08-08.1) correction manuelle d'une marque
  ECHANGES:     ['echanges'],                      // (13/08/2026) correction manuelle d'une demande
};

function miroirSurEdition(e) {
  try {
    const nom = String((e && e.range && e.range.getSheet().getName()) || '').trim().toUpperCase();
    let familles = null, annee = getActiveYear();
    Object.keys(MIROIR_ONGLETS_SUIVIS).forEach(function (prefixe) {
      if (nom === prefixe || nom.indexOf(prefixe + '_') === 0) {
        familles = MIROIR_ONGLETS_SUIVIS[prefixe];
        const m = nom.match(/_(\d{4})$/);            // GARDES_2027, INDISPOS_2026…
        if (m) annee = Number(m[1]);
      }
    });
    if (!familles) return;                            // onglet non concerné : rien à faire
    _miroirNoterPoussee_(familles, annee);            // même file que les écritures du portail
    /* (29/11/2026) Une case de GARDES_{Y} changée à la main republie le planning de cette année. */
    const mg = nom.match(/^GARDES_(\d{4})$/);
    if (mg && typeof _republierApresSaisie_ === 'function') _republierApresSaisie_(Number(mg[1]));
  } catch (err) { /* jamais bloquant pour l'utilisateur du classeur */ }
}

/* ── (29/11/2026) SAISIE À LA MAIN DANS GARDES_{Y} : LE PLANNING SUIT ───────
   Décision du responsable. Avant : une case de garde changée directement dans le
   classeur rafraîchissait la copie rapide, mais ni le planning publié ni le mail
   des secrétaires ne suivaient tant que le comité ne publiait pas.
   Désormais la saisie note l'année dans la file de republication déjà utilisée par
   la pose des vacances et du temps partiel (_tpRepublier_) : UNE republication,
   environ une minute après la dernière note, puis le minuteur des mails de
   changement (10 min). Vingt cases tapées d'affilée = une seule republication.
   GARDE-FOU : une année dont le planning n'a JAMAIS été publié (gardes générées,
   publication pas encore faite) n'est pas publiée par une retouche — ce geste
   reste celui du comité. Les écritures du portail ne passent pas par ici : Google
   n'appelle ce déclencheur que pour une saisie humaine. */
function _republierApresSaisie_(annee) {
  try {
    if (!(annee > 2000)) return;
    if (!readPlanningFromDrive('planning_' + annee + '.json')) return;   // jamais publiée : on ne publie pas à la place du comité
    _tpRepublier_(annee);
  } catch (e) { /* jamais bloquant pour l'utilisateur du classeur */ }
}

function miroirInstallerDeclencheur() {
  // (2026-08-05.8) Écoute des éditions manuelles, en plus du filet horaire.
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'miroirSurEdition') ScriptApp.deleteTrigger(t);
  });
  try {
    ScriptApp.newTrigger('miroirSurEdition')
      .forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onEdit().create();
    Logger.log('Déclencheur d\'édition installé sur miroirSurEdition.');
  } catch (e) { Logger.log('Déclencheur d\'édition NON installé : ' + e.message); }

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'miroirSyncComplet') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('miroirSyncComplet').timeBased().everyHours(1).create();
  Logger.log('Déclencheur horaire installé sur miroirSyncComplet.');
}

/* ── CONSTRUCTION + ENVOI ────────────────────────────────────────────────
   Traduit des familles logiques en clés concrètes, construit chaque valeur,
   pousse le tout en UN appel HTTP. Une famille qui échoue à se construire
   est simplement omise (le filet horaire retentera). */
/* (2026-08-04.5) `toutesAnnees` : true = synchro horaire (couverture de
   toutes les annees consultables) ; false/absent = accroche d'ecriture —
   SEULE l'annee concernee est reconstruite. C'etait la racine des ecritures
   lentes du 04/08 : chaque pose reconstruisait gardes+stats+planning de
   TOUTES les annees, dans la requete, avant de repondre. */
function miroirPousserFamilles_(familles, annee, toutesAnnees) {
  /* (14/08/2026) Les enveloppes se bâtissent en relisant le classeur DANS la
     même exécution que les écritures de l'action : sans flush, la relecture
     peut être servie d'avant. Un seul flush ici protège toutes les familles
     (gardes, stats, echanges, indispos…). */
  try { SpreadsheetApp.flush(); } catch (e) {}
  const items = {};
  const uniq = {};
  familles.forEach(function (f) { uniq[f] = true; });

  if (uniq['acces'])        _miroirAjoute_(items, 'acces',        _miroirConstruireAcces_);
  if (uniq['annees'])       _miroirAjoute_(items, 'annees',       _miroirConstruireAnnees_);
  if (uniq['secteurs'])     _miroirAjoute_(items, 'secteurs',     function () { return getSecteurs(); });
  /* (17/08/2026) Les deux listes de la page de cotation. Elles bougent
     rarement (un code de specialite, une cotation type ajoutee) mais etaient
     redemandees a Apps Script a CHAQUE ouverture de la page. */
  if (uniq['specialites'])     _miroirAjoute_(items, 'specialites',     function () { return getSpecialites(); });
  /* (17/08/2026) Relevé du groupement — récit : docs/JOURNAL-Planning-Med.md §137 */
  if (uniq['releve_liberal']) {
    const anneeCivile = new Date().getFullYear();
    _miroirAjouteEnveloppe_(items, 'releve_liberal_' + anneeCivile, function () {
      return getReleveLiberal({ year: anneeCivile });
    });
  }
  if (uniq['cotations_type'])  _miroirAjoute_(items, 'cotations_type',  function () { return getCotationsType(); });
  if (uniq['etablissement'])   _miroirAjoute_(items, 'etablissement',   function () { return getEtablissement(); });   // (20/10/2026)
  if (uniq['config_admin']) _miroirAjoute_(items, 'config_admin', function () { return _miroirConstruireConfigAdmin_(annee); });

  if (uniq['planning'] || uniq['affectations']) {
    /* (03/08/2026, correctif) TOUTES les annees consultables, pas « active — récit : docs/JOURNAL-Planning-Med.md §138 */
    const annees = [];
    if (toutesAnnees) {
      try {
        _miroirConstruireAnnees_().annees.forEach(function (a) { annees.push(Number(a.annee)); });
      } catch (e) { /* repli ci-dessous : au minimum l'annee courante */ }
      try { if (_jsonFilesByName_('planning_' + (annee + 1) + '.json').length > 0 && annees.indexOf(annee + 1) === -1) annees.push(annee + 1); } catch (e) {}
    }
    if (annees.indexOf(annee) === -1) annees.push(annee);
    annees.forEach(function (y) {
      if (uniq['planning'])     _miroirAjouteFichierDrive_(items, 'planning_' + y,     'planning_' + y + '.json');
      if (uniq['affectations']) _miroirAjouteFichierDrive_(items, 'affectations_' + y, 'affectations_' + y + '.json');
    });
  }

  if (uniq['echanges']) {
    // (13/08/2026 — phase 3) Même contrat que les tuiles : enveloppe stockée
    // telle quelle, jamais poussée en échec.
    _miroirAjouteEnveloppe_(items, 'echanges', function () { return getEchangesEnveloppe(); });
  }

  if (uniq['notifs']) {
    /* (23/08/2026 — cloche) Le journal des notifications, 30 jours, groupé
       par destinataire. UNE clé pour tous : une écriture KV par événement,
       pas 23 — le dashboard n'affiche que les entrées de son MAR (et '*'). */
    _miroirAjouteEnveloppe_(items, 'notifs', function () { return _miroirConstruireNotifs_(); });
  }

  if (uniq['tuiles']) {
    // Enveloppes {success:true,…} stockées TELLES QUELLES : le client les
    // consomme comme une réponse apiPost. Garde : jamais pousser un échec.
    _miroirAjouteEnveloppe_(items, 'topos',      function () { return listTopos(); });
    _miroirAjouteEnveloppe_(items, 'staffs',     function () { return listStaffs(); });
    _miroirAjouteEnveloppe_(items, 'veille',     function () { return getVeille(); });
    _miroirAjouteEnveloppe_(items, 'protocoles', function () { return listProtocoles(); });
    _miroirAjouteEnveloppe_(items, 'annuaire',   function () { return listAnnuaire(); });
    _miroirAjouteEnveloppe_(items, 'recommandations', function () { return listRecommandations(); });   // (26/09/2026)
  }

  if (uniq['gardes'] || uniq['joursferies'] || uniq['stats']) {
    // Memes annees que le planning : toutes les annees consultables.
    const anneesOutils = [];
    if (toutesAnnees) {
      try { _miroirConstruireAnnees_().annees.forEach(function (a) { anneesOutils.push(Number(a.annee)); }); } catch (e) {}
    }
    if (anneesOutils.indexOf(annee) === -1) anneesOutils.push(annee);
    anneesOutils.forEach(function (y) {
      if (uniq['gardes'])      _miroirAjouteEnveloppe_(items, 'gardes_' + y,      function () { return _miroirConstruireGardes_(y); });
      /* (CORRECTIF 23/08/2026) `getJoursFeries` renvoie un ENSEMBLE, qui n'a pas
         de `.concat` : cette cle levait une exception depuis sa creation et
         n'a donc JAMAIS ete poussee — les ecrans du comite retombaient en
         silence sur Apps Script pour connaitre les feries. Meme famille de
         defaut que l'ecran de pose du 23/08 : une LISTE, toujours. */
      if (uniq['joursferies']) _miroirAjouteEnveloppe_(items, 'joursferies_' + y, function () {
        const l = Array.from(getJoursFeries(y)).concat(Array.from(getJoursFeries(y + 1)));
        return { success: true, joursFeries: l.sort(), year: y };
      });
      if (uniq['stats'])       _miroirAjouteEnveloppe_(items, 'stats_' + y,       function () { return _miroirConstruireStats_(y); });
      /* (2026-08-13.2) INSTANTANE D'EQUITE — récit : docs/JOURNAL-Planning-Med.md §139 */
      if (uniq['stats'])       _miroirAjouteEnveloppe_(items, 'equite_live_' + y, function () {
        return { success: true, stats: computeStatsLive(y) };
      });
    });
  }

  if (uniq['mail']) {
    /* (2026-08-05.7) Compteur de non-lus : un NOMBRE seul, jamais d'objet ni
       d'expediteur. Il vient du miroir pour que le badge s'affiche a
       l'ouverture SANS aucun appel Google — et pour qu'une panne Gmail ne
       laisse plus le comite aveugle (mesure du 05/08 : mailNonLus en echec a
       20 s, badge muet). La LISTE des messages, elle, reste a la demande. */
    _miroirAjouteEnveloppe_(items, 'mail_nonlus', function () {
      const lab = Gmail.Users.Labels.get('me', 'INBOX');
      return { success: true, nonLus: Number(lab.messagesUnread || 0), maj: new Date().toISOString() };
    });
  }

  if (uniq['liberal']) {
    /* (2026-08-05.9) Activité libérale du jour, pour le volet du panneau de — récit : docs/JOURNAL-Planning-Med.md §140 */
    _miroirAjouteEnveloppe_(items, 'liberal_' + annee, function () {
      return _miroirConstruireLiberal_(annee);
    });
  }

  if (uniq['liberal']) {
    /* (17/08/2026) MES DECLARATIONS — récit : docs/JOURNAL-Planning-Med.md §141 */
    _miroirAjoute_(items, 'liberal_mar_' + annee, function () {
      return _miroirConstruireLiberalMar_(annee);
    });
  }

  if (uniq['vacances_admin']) {
    _miroirAjouteEnveloppe_(items, 'vacances_admin', _miroirConstruireVacancesAdmin_);
  }

  if (uniq['indispos']) {
    const iy = (function () { try { return getIndisposYear(); } catch (e) { return annee; } })();
    _miroirAjoute_(items, 'indispos_' + iy, function () { return _miroirConstruireIndispos_(iy); });
    /* (LOT 3 · 22/08/2026) L'annee de la PHASE TP aussi : une pose de TP ecrit
       dans INDISPOS_{phase} qui peut differer de l'annee de campagne (hors
       campagne, getIndisposYear se replie sur l'annee active). Sans cette
       ligne, la copie rapide de l'ecran de pose resterait figee apres chaque
       enregistrement — le cousin miroir du piege d'annee du 22/08. */
    try {
      const phI = _phaseTp_();
      (phI.annees || []).forEach(function (yPh) {
        if (phI.actif && yPh !== iy) {
          _miroirAjoute_(items, 'indispos_' + yPh, function () { return _miroirConstruireIndispos_(yPh); });
        }
      });
    } catch (ePh) { /* phase indisponible : la cle de campagne suffit */ }
  }

  if (uniq['gardes'] || uniq['indispos']) {
    /* (LOT 3 · 22/08/2026) La cle de l'ecran de pose des TP — récit : docs/JOURNAL-Planning-Med.md §142 */
    [annee, annee + 1].forEach(function (yP) {
      _miroirAjouteEnveloppe_(items, 'pose_tp_' + yP, function () { return _construirePoseTp_(yP); });
    });
  }

  if (uniq['ordre_vac']) {
    /* (2026-08-13.1) Ordre de passage des vacances, pour l'annee en cours et la — récit : docs/JOURNAL-Planning-Med.md §143 */
    _miroirAjoute_(items, 'ordre_vac', function () {
      const y = new Date().getFullYear();
      /* (25/11/2026) Trois années : le récapitulatif montre le rang au PROCHAIN
         staff vacances — l'année qui suit la dernière année générée, donc
         jusqu'à y + 2 en fin d'année (gardes de y + 1 déjà générées). */
      const r = getOrdreVacances(null, [y, y + 1, y + 2]);
      return {
        annees: (r.annees || []).map(function (a) {
          return { annee: a.annee, groupes: a.groupes, periodes: a.periodes };
        }),
        t: Date.now(),
      };
    });
  }

  if (uniq['veille_marques']) {
    // (2026-08-08.1) Meme format que les indispos : {parMar:{ID:…}}, filtré
    // par le Worker — chacun ne reçoit que ses marques, admin compris.
    _miroirAjoute_(items, 'veille_marques', function () {
      return { parMar: _veilleMarquesParMar(), t: Date.now() };
    });
  }

  /* (2026-08-09.1) OUBLI DES ANNEES RETIREES — voir _miroirPurgerAnnees_.
     UNIQUEMENT en synchro complete : une accroche d'ecriture ne connait qu'une
     annee et n'a aucune vue d'ensemble, elle n'a pas a decider d'un effacement. */
  var _purge = null;
  if (toutesAnnees) {
    try { _purge = _miroirPurgerAnnees_(items, annee); }
    catch (e) { _purge = { refus: 'exception : ' + e.message }; }
  }

  if (!Object.keys(items).length) return { success: false, error: 'aucune clé construite' };
  const _res = _miroirEnvoyer_(items);
  if (_purge) _res.purge = _purge;
  return _res;
}

/* ═══ COPIE DES DOCUMENTS (topos et protocoles) — 2026-08-10.1 ═══════════
   POURQUOI. Servir un PDF par Apps Script est le geste le plus cher du
   portail : mesure du 08/08, `getProtocole` 6,1 s et `getTopo` 11,5 s,
   quand tout le reste de la page arrive du miroir en 100-270 ms. C'est
   50 a 100 fois plus cher que n'importe quel autre geste, et c'est le seul
   appel lourd que 23 MARs peuvent empiler — d'ou la consigne actuelle de ne
   JAMAIS faire ouvrir un document collectivement en reunion.

   CE QUE FAIT CETTE TACHE. Une fois par heure, elle depose au miroir UN
   document dont la date de modification a change depuis sa derniere copie.
   Un seul par passage : encoder puis transmettre un PDF de plusieurs Mo est
   long, et cette tache ne doit jamais devenir celle qui sature le quota
   quotidien de declencheurs (90 min/jour sur un compte gmail — voir
   ROADMAP). Au premier lancement : 17 documents = 17 heures. Ensuite elle
   ne trouve plus rien et sort en une seconde.

   CE QU'ELLE NE FAIT PAS. Elle ne touche pas aux pages : tant que l'etape 3
   n'est pas livree, `getTopo`/`getProtocole` restent le chemin de lecture.
   Les copies sont deposees et inutilisees — donc aucune regression possible.

   FORME DE LA VALEUR. STRICTEMENT celle que renvoie `getTopo` aujourd'hui
   ({success, name, mimeType, dataB64}), pour que la bascule de l'etape 3 ne
   change QUE la source, jamais le traitement.

   POIDS. Inventaire du 10/08 : 17 PDF, 30,6 Mo, le plus lourd 5,7 Mo. La
   contrainte n'est pas le stockage (25 Mo par cle) mais la MEMOIRE du
   Worker (128 Mo) : recevoir un envoi le fait lire, analyser et controler,
   soit ~3 copies en memoire. A 8 Mo de PDF (10,7 Mo encodes) on reste sous
   la moitie ; au-dela on s'en approche. D'ou le plafond ci-dessous, qui
   ECARTE le document sans jamais le casser : il reste servi par l'ancien
   chemin, et le Diagnostic le signale. */
/* (01/10/2026) UNE FONCTION, PLUS UNE CONSTANTE. Les trois noms sont definis dans
   portail.gs : lus au CHARGEMENT de ce fichier, ils exigeaient que portail.gs soit
   charge avant miroir.gs. Un envoi par clasp a range les fichiers par ordre
   alphabetique (miroir avant portail) : « TOPOS_FOLDER is not defined », TOUT le
   serveur en erreur. Lus a l'appel, ils ne dependent plus de l'ordre. */
function _docDossiers_() { return [TOPOS_FOLDER, PROTOS_FOLDER, RECOS_FOLDER]; }   // definis dans portail.gs
const DOC_POIDS_MAX     = 8 * 1024 * 1024;                 // au-dela : laisse sur le chemin Apps Script
const DOC_PROP_DATES    = 'MIROIR_DOCS_DATES';             // { idDrive: 'AAAA-MM-JJTHH:MM:SSZ' }
const DOC_PROP_MORCEAU  = 7500;                            // (08/12/2026) caractères par morceau de la liste des dates (plafond Google : 9 Ko par propriété)
const DOC_PROP_MORCEAUX_MAX = 40;                          // garde-fou : ~4 800 documents
/* (26/09/2026) BUDGET PAR PASSAGE. Avant : un document par heure, quel que
   soit son poids — 76 fiches de recommandations de ~70 Ko auraient mis
   76 heures a arriver. Desormais : le premier document a faire passe
   TOUJOURS (meme un PDF de 5 Mo, comme avant), puis on en ajoute tant que
   le cumul reste sous DOC_BUDGET_PASSAGE, sans depasser DOC_PAR_PASSAGE
   documents (le Worker accepte 20 cles par envoi ; on garde de la marge
   pour les effacements). Les gros topos continuent donc de passer un par
   un ; les petites fiches passent par paquets de ~14. */
const DOC_PAR_PASSAGE   = 15;                              // plafond de documents par passage
const DOC_BUDGET_PASSAGE = 1024 * 1024;                    // cumul max (octets) au-dela du premier

const DOC_PROFONDEUR    = 4;                               // (01/10/2026) niveaux de sous-dossiers parcourus sous la racine

/* Recense les PDF des dossiers (racine + sous-dossiers, jusqu'a
   DOC_PROFONDEUR niveaux : Topos = 1 niveau, Protocoles = specialite puis
   sous-dossier, Recommandations = source > theme > PDF, Fiches pratiques =
   groupe > source > theme > PDF). Renvoie
   { ok:true, docs:[{id,nom,maj,taille}] } ou { ok:false } si UN dossier est
   injoignable — dans ce cas on ne conclut RIEN (regle 3 : « je n'ai pas pu
   lire » n'est pas « ca n'existe plus »). */
function _docsRecenser_() {
  const docs = [];
  let ok = true;
  const ajouterFichiers = function (dossier) {
    const it = dossier.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      const nom = String(f.getName());
      if (f.getMimeType() !== 'application/pdf' && !/\.pdf$/i.test(nom)) continue;
      docs.push({ id: f.getId(), nom: nom, taille: f.getSize(),
                  maj: Utilities.formatDate(f.getLastUpdated(), 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'") });
    }
  };
  /* (01/10/2026) Descente bornee a DOC_PROFONDEUR niveaux de sous-dossiers
     sous la racine (avant : trois boucles imbriquees, racine + 3 niveaux).
     Protocoles : specialite > sous-dossier ; Recommandations : source > theme ;
     Fiches pratiques : groupe > source > theme > PDF, plus un niveau de marge. */
  const descendre = function (dossier, niveau) {
    ajouterFichiers(dossier);
    if (niveau >= DOC_PROFONDEUR) return;
    const sous = dossier.getFolders();
    while (sous.hasNext()) descendre(sous.next(), niveau + 1);
  };
  _docDossiers_().forEach(function (nomDossier) {
    try {
      const it = DriveApp.getFoldersByName(nomDossier);
      if (!it.hasNext()) return;                      // dossier absent : normal si jamais cree
      descendre(it.next(), 0);
    } catch (e) { ok = false; }
  });
  return { ok: ok, docs: docs };
}

/* (08/12/2026) LA LISTE DES DATES TIENT EN PLUSIEURS MORCEAUX.
   Constaté le 08/12 : une écriture au relais chaque heure, jour et nuit, sans qu'aucun document
   ait changé. La liste { idDrive: date } tenait dans UNE propriété (plafond Google : 9 Ko), soit
   ~150 documents ; au-delà, seules les 100 dates les plus récentes étaient gardées. Avec 157
   documents, une cinquantaine étaient « oubliés » à chaque passage, donc jugés nouveaux au
   suivant, et recopiés en boucle — toujours les mêmes, les plus anciens.
   Désormais la liste est rangée en morceaux de DOC_PROP_MORCEAU caractères : MIROIR_DOCS_DATES,
   puis MIROIR_DOCS_DATES_1, _2… Plus rien n'est oublié. Lecture : tous les morceaux, fusionnés ;
   un morceau illisible est ignoré (ses documents sont recopiés une fois, sans dommage). */
function _docsDatesLues_() {
  const P = PropertiesService.getScriptProperties(), out = {};
  for (let i = 0; i < DOC_PROP_MORCEAUX_MAX; i++) {
    const brut = P.getProperty(i ? DOC_PROP_DATES + '_' + i : DOC_PROP_DATES);
    if (!brut) { if (i) break; continue; }
    try { const o = JSON.parse(brut); if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { out[k] = o[k]; }); }
    catch (e) { /* morceau illisible : ignoré */ }
  }
  return out;
}
function _docsDatesEcrites_(obj) {
  const P = PropertiesService.getScriptProperties();
  const morceaux = [];
  let cour = {}, taille = 2;
  Object.keys(obj).sort().forEach(function (k) {
    const t = JSON.stringify(k).length + JSON.stringify(obj[k]).length + 2;
    if (taille + t > DOC_PROP_MORCEAU && Object.keys(cour).length) { morceaux.push(cour); cour = {}; taille = 2; }
    cour[k] = obj[k]; taille += t;
  });
  morceaux.push(cour);
  /* Garde-fou : au-delà de DOC_PROP_MORCEAUX_MAX morceaux (plusieurs milliers de documents), on
     garde les premiers ; les autres seraient recopiés une fois de trop, sans dommage. */
  const gardes = morceaux.slice(0, DOC_PROP_MORCEAUX_MAX);
  gardes.forEach(function (m, i) { P.setProperty(i ? DOC_PROP_DATES + '_' + i : DOC_PROP_DATES, JSON.stringify(m)); });
  for (let i = gardes.length; i < DOC_PROP_MORCEAUX_MAX; i++) {     // morceaux d'un rangement plus long : retirés
    const nom = DOC_PROP_DATES + '_' + i;
    if (P.getProperty(nom) === null) break;
    P.deleteProperty(nom);
  }
}

/* Tache horaire. Renvoie un compte rendu, ne leve jamais : un echec de copie
   ne doit pas empecher le passage suivant. */
function miroirDocuments() {
  try { if (typeof _bat_ === 'function') _bat_('miroirDocuments'); } catch (e) {}   // (27/08) battement de cœur — lu par le diagnostic
  const rec = _docsRecenser_();
  if (!rec.ok) {
    const m = { refus: 'un dossier de documents est injoignable — aucune copie, aucun effacement' };
    Logger.log('miroirDocuments : ' + JSON.stringify(m));
    return m;
  }

  const dates = _docsDatesLues_();
  const vus = {};
  const trop = [];
  const aFaire = [];
  rec.docs.forEach(function (d) {
    vus[d.id] = true;
    if (d.taille > DOC_POIDS_MAX) { trop.push(d.nom + ' (' + Math.round(d.taille / 1048576) + ' Mo)'); return; }
    if (dates[d.id] !== d.maj) aFaire.push(d);
  });

  /* Effacement des documents disparus du Drive (ou devenus trop lourds).
     Meme principe que la purge des annees : on n'efface que ce dont on est
     SUR qu'il n'a plus lieu d'etre, le recensement ayant reussi. */
  const items = {};
  const effaces = [];
  Object.keys(dates).forEach(function (id) {
    if (!vus[id]) { items['doc_' + id] = null; effaces.push(id); }
  });

  const copies = [];
  const erreurs = [];
  let cumul = 0;
  const lot = aFaire.filter(function (d, i) {
    if (i >= DOC_PAR_PASSAGE) return false;
    if (i > 0 && cumul + d.taille > DOC_BUDGET_PASSAGE) return false;
    cumul += d.taille;
    return true;
  });
  lot.forEach(function (d) {
    try {
      const blob = DriveApp.getFileById(d.id).getBlob();
      items['doc_' + d.id] = JSON.stringify({
        success: true,
        name: d.nom,
        mimeType: blob.getContentType() || 'application/pdf',
        dataB64: Utilities.base64Encode(blob.getBytes()),
      });
      copies.push(d);
    } catch (e) { erreurs.push(d.nom + ' : ' + e.message); }
  });

  /* (banc, 10/08) Ne JAMAIS renvoyer « rien a faire » quand une copie a
     echoue : le compte rendu serait rassurant a tort, et l'echec invisible.
     `erreurs` est toujours present dans le retour. */
  if (!Object.keys(items).length) {
    const m = { rien: !erreurs.length, total: rec.docs.length, ecartes: trop,
                erreurs: erreurs, copies: [], effaces: 0,
                restants: Math.max(0, aFaire.length - copies.length) };
    Logger.log('miroirDocuments : ' + JSON.stringify(m));
    return m;
  }

  const env = _miroirEnvoyer_(items);
  if (env && env.success) {
    copies.forEach(function (d) { dates[d.id] = d.maj; });
    effaces.forEach(function (id) { delete dates[id]; });
    try { _docsDatesEcrites_(dates); } catch (e) { erreurs.push('dates non enregistrees : ' + e.message); }
  }

  const m = {
    copies: copies.map(function (d) { return d.nom; }),
    effaces: effaces.length,
    restants: Math.max(0, aFaire.length - copies.length),
    ecartes: trop,
    erreurs: erreurs,
    envoi: env && env.success,
  };
  Logger.log('miroirDocuments : ' + JSON.stringify(m));
  return m;
}

/* Installe le declencheur horaire (idempotent). A lancer UNE FOIS a la main.
   Decale volontairement de miroirSyncComplet : deux taches lourdes qui
   partent ensemble se disputeraient la file d'execution. */
function miroirDocumentsInstallerDeclencheur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'miroirDocuments') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('miroirDocuments').timeBased().everyHours(1).create();
  Logger.log('Declencheur horaire installe sur miroirDocuments.');
}

/* ── OUBLI DES ANNEES RETIREES (2026-08-09.1) ────────────────────────────
   POURQUOI. Le miroir ne savait pas OUBLIER. `_miroirAjoute_`,
   `_miroirAjouteEnveloppe_` et `_miroirAjouteFichierDrive_` omettent la cle
   quand la source manque : elle n'est ni mise a jour, ni supprimee — elle
   reste servie telle quelle, sans fin. Constate le 09/08 : supprimer les
   onglets et les JSON 2027 ne retirait pas `planning_2027` du miroir, et les
   23 MARs auraient continue de voir des gardes fictives dans « prochaine
   garde » et « mes conges » — d'autant que index.html demande
   `planning_{active+1}` a CHAQUE ouverture depuis la v1.30.2 (le seuil
   « des octobre » a saute le 08/08).

   PRINCIPE. Separer deux questions que le code confondait :
     « je n'ai pas reussi a lire »  → garder l'ancienne valeur (inchange) ;
     « cette donnee n'a plus lieu d'etre » → l'effacer.
   La seconde se tranche sur la STRUCTURE (quels onglets GARDES_{Y} existent),
   jamais sur le succes d'une lecture de donnees. Lister des onglets ne peut
   pas echouer a moitie : soit le classeur s'ouvre, soit il ne s'ouvre pas.

   GARDE-FOUS (un effacement automatique porte sur ce que lisent 23 MARs) :
     1. seules les cles PAR ANNEE sont effacables — jamais une liste commune
        (topos, protocoles, annuaire, secteurs, acces…) ;
     2. si le balayage d'UN des deux classeurs echoue, on n'efface RIEN ;
     3. l'annee active et l'annee de campagne ne sont jamais effacees, meme
        absentes du balayage ;
     4. plafond : au-dela de MIROIR_PURGE_MAX_ANNEES annees d'un coup, refus
        et trace — une annee qui sort est normal, cinq est un defaut.
   Envoyer `null` sur une cle deja absente est sans effet cote Worker. */
/* La fenetre de balayage part de la PLUS ANCIENNE annee reellement connue
   (jamais d'un nombre fixe : le projet date de 2026, remonter 5 ans en
   arriere designait 2021-2023, qui n'ont jamais existe — sept candidates
   pour un plafond de trois, donc refus systematique et fonction inerte.
   Defaut trouve au banc le 09/08, invisible en lecture). */
const MIROIR_PURGE_APRES       = 2;   // annees balayees au-dela de l'annee courante
const MIROIR_PURGE_MAX_ANNEES  = 3;   // plafond de securite par passe
/* (16/08/2026) `equite_live_` manquait à cette liste — récit : docs/JOURNAL-Planning-Med.md §144 */
const MIROIR_CLES_PAR_ANNEE    = ['planning_', 'affectations_', 'indispos_',
                                  'gardes_', 'stats_', 'equite_live_',
                                  'joursferies_', 'liberal_', 'liberal_mar_'];
/* (17/08/2026) 'liberal_mar_' ajoute ICI en meme temps que la cle elle-meme.
   Le banc l'a exige : toute cle datee par annee doit figurer dans les cles
   effacables, sinon elle survit au menage de fin d'annee — c'est exactement
   ce qui etait arrive a 'equite_live_', restee dehors depuis sa creation. */

/* Balayage STRUCTUREL des deux classeurs. `complet` = les deux ont repondu.
   Volontairement distinct de `_miroirConstruireAnnees_` : celui-ci tolere
   l'echec en silence (c'est bon pour un selecteur, jamais pour un effacement). */
function _miroirAnneesAttendues_() {
  const vues = {};
  let complet = true;
  const balaye = function (ouvrir) {
    try {
      ouvrir().getSheets().forEach(function (sh) {
        const m = String(sh.getName()).match(/^GARDES_(\d{4})$/);
        if (m) vues[Number(m[1])] = true;
      });
    } catch (e) { complet = false; }
  };
  balaye(function () { return SpreadsheetApp.getActiveSpreadsheet(); });
  balaye(function () { return SpreadsheetApp.openById(ARCHIVE_SS_ID); });
  return { annees: vues, complet: complet };
}

/* Ajoute a `items` les cles a effacer (valeur null). Renvoie un compte rendu
   destine au journal — jamais une exception : le ménage ne doit pas empecher
   la poussee. */
function _miroirPurgerAnnees_(items, annee) {
  const att = _miroirAnneesAttendues_();
  if (!att.complet) return { refus: 'balayage incomplet (classeur inaccessible) — aucun effacement' };

  const gardees = {};
  Object.keys(att.annees).forEach(function (y) { gardees[Number(y)] = true; });
  gardees[Number(annee)] = true;                                   // garde-fou 3
  try { gardees[Number(getActiveYear())] = true; } catch (e) {}
  try { const iy = getIndisposYear(); if (iy) gardees[Number(iy)] = true; } catch (e) {}

  const connues = Object.keys(att.annees).map(Number);
  if (!connues.length) {
    return { refus: 'aucun onglet GARDES_{Y} dans les deux classeurs — structure anormale, aucun effacement' };
  }

  const base = Number(annee) || new Date().getFullYear();
  const debut = Math.min.apply(null, connues.concat([base]));
  const aEffacer = [];
  for (let y = debut; y <= base + MIROIR_PURGE_APRES; y++) {
    if (!gardees[y]) aEffacer.push(y);
  }
  if (aEffacer.length > MIROIR_PURGE_MAX_ANNEES) {
    return { refus: aEffacer.length + ' annees a effacer (plafond ' + MIROIR_PURGE_MAX_ANNEES
                    + ') — aucun effacement, verifier le classeur', annees: aEffacer };
  }

  const cles = [];
  aEffacer.forEach(function (y) {
    MIROIR_CLES_PAR_ANNEE.forEach(function (prefixe) {
      const cle = prefixe + y;
      if (!(cle in items)) { items[cle] = null; cles.push(cle); }   // jamais ecraser une cle construite
    });
  });
  return { annees: aEffacer, cles: cles.length };
}

/* Construit une valeur et l'ajoute aux items sous forme de chaîne JSON.
   Échec silencieux : la clé est omise, jamais poussée corrompue. */
function _miroirAjoute_(items, cle, construire) {
  try {
    const v = construire();
    if (v !== null && v !== undefined) items[cle] = JSON.stringify(v);
  } catch (err) { /* omise ; filet horaire */ }
}

/* Enveloppe d'action ({success:true,…}) : poussée telle quelle, mais JAMAIS
   si l'action a échoué — un échec figé au miroir serait servi en boucle. */
/* (2026-08-05.9) Déclarations libérales de l'année, groupées PAR DATE :
   { "2027-03-03": [{marId, secteur, chirurgie}, …], … }
   Même forme que ce que renvoie listLiberalJour, pour que le volet consomme
   l'un ou l'autre sans distinction. */
function _miroirConstruireLiberal_(annee) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('LIBERAL_' + annee);
  // (30/12/2026) Les patients lib signalés par les MAR (LIB_HORS_SECTEUR), dans le même volet.
  const jours = typeof _libhsItems_ === 'function' ? _libhsItems_(function (d) { return anneePlanning(d) === Number(annee); }) : {};
  const data = (sh && sh.getLastRow() >= 2) ? sh.getDataRange().getValues() : [];
  for (let r = 1; r < data.length; r++) {
    const brut = data[r][2];
    const date = brut instanceof Date
      ? `${brut.getFullYear()}-${String(brut.getMonth()+1).padStart(2,'0')}-${String(brut.getDate()).padStart(2,'0')}`
      : String(brut || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const marId = String(data[r][3]).trim();
    if (!marId) continue;
    (jours[date] = jours[date] || []).push({
      marId: marId,
      secteur: String(data[r][4]).trim().toUpperCase(),
      chirurgie: String(data[r][5] || '').trim(),
    });
  }
  Object.keys(jours).forEach(function (d) {
    jours[d].sort(function (a, b) { return String(a.marId).localeCompare(String(b.marId)); });
  });
  return { success: true, annee: Number(annee), jours: jours };
}

function _miroirAjouteEnveloppe_(items, cle, construire) {
  try {
    const v = construire();
    if (v && v.success === true) items[cle] = JSON.stringify(v);
  } catch (err) { /* omise ; filet horaire */ }
}

/* Les JSON du Drive sont DÉJÀ des chaînes JSON : envoi tel quel, sans
   parse/stringify inutile (le Worker valide l'analysabilité à la réception). */
function _miroirAjouteFichierDrive_(items, cle, nomFichier) {
  try {
    const brut = readPlanningFromDrive(nomFichier);
    if (brut) items[cle] = brut;
  } catch (err) { /* omise ; filet horaire */ }
}

/* (2026-08-05.10) ENVOI PAR PAQUETS — récit : docs/JOURNAL-Planning-Med.md §145 */
const MIROIR_MAX_CLES = 20;

/* ═══ ENVOI DIFFÉRENTIEL (2026-08-20.1) ═══════════════════════════════
   POURQUOI. Relevé Cloudflare du 20/08 à 09h38 : 380 écritures et 640
   fouilles consommées sur des plafonds gratuits de 1 000/jour. La synchro
   HORAIRE renvoyait ses ~29 clés à chaque passage, identiques ou non — un
   dimanche sans une seule modification coûtait exactement autant qu'un
   mardi de réunion. Le compteur de courrier, réécrit toutes les 5 minutes,
   dépensait à lui seul ~288 écritures pour une pastille qui ne bouge pas.

   PRINCIPE. On garde l'empreinte de ce qui a été RÉELLEMENT écrit au
   miroir. Une clé dont l'empreinte n'a pas bougé n'est pas renvoyée.

   TROIS GARDE-FOUS, chacun contre une façon de figer une donnée :
   1. L'empreinte n'est enregistrée que pour les clés que le Worker déclare
      avoir écrites (`ecrits`) ou supprimées (`supprimes`). Une clé refusée
      — ou un Worker ancien qui ne dit rien — ne laisse aucune empreinte :
      elle repart au passage suivant. La dégradation va vers le renvoi,
      jamais vers le silence.
   2. Une SUPPRESSION (valeur null) n'est filtrée QUE si le Worker a déjà
      confirmé avoir effacé cette clé (`supprimes`) et que rien ne l'a
      réécrite depuis : ne PAS effacer laisserait une donnée périmée servie
      à 23 MARs, mais effacer une clé déjà absente n'est PAS gratuit.
      (26/09/2026) Relevé : la purge des années 2027-2028 renvoyait 18
      effacements à CHAQUE synchro horaire (~430 opérations/jour sur un
      plafond gratuit de 1 000) pour des clés absentes depuis des semaines.
      Désormais une suppression confirmée laisse une marque MIROIR_EFFACEE ;
      toute réécriture de la clé remplace la marque par une vraie empreinte,
      et l'oubli de 4 h (garde-fou 3) renvoie tout, effacements compris.
   3. Les empreintes sont oubliées une fois par jour (synchro de 4 h) : tout
      repart sans condition. C'est le filet contre une dérive qu'on ne peut
      pas voir d'ici — miroir vidé à la main, écriture perdue côté
      Cloudflare. Au pire, 24 h de décalage sur une clé qui ne bouge jamais.

   ⚠️ HORODATAGES. Six clés portent un `t` ou un `maj` régénéré à chaque
   construction (acces, config_admin, mail_nonlus, ordre_vac,
   veille_marques, indispos_{Y}). Sans précaution leur empreinte changerait
   toujours et le filtre ne servirait à rien sur les six clés les plus
   fréquentes. L'empreinte est donc calculée SANS ces champs. Vérifié le
   20/08 par lecture de admin.html, planning.html et index.html : aucune
   page ne lit `t` ni `maj` — seul `mail_nonlus.nonLus` est consommé. La
   VALEUR ENVOYÉE, elle, n'est pas touchée : on ne change que ce qui sert
   à comparer. */
const MIROIR_CLE_EMPREINTES = 'MIROIR_EMPREINTES';
const MIROIR_EFFACEE = '-';                  // (26/09/2026) marque « effacement confirmé par le Worker » (garde-fou 2)
const MIROIR_CLES_HORODATEES = {
  acces: 1, config_admin: 1, mail_nonlus: 1, ordre_vac: 1, veille_marques: 1,
};

/* Valeur privée de son horodatage, pour comparaison SEULEMENT. */
function _miroirValeurStable_(cle, texte) {
  const horodatee = MIROIR_CLES_HORODATEES[cle] === 1 || /^indispos_\d{4}$/.test(cle);
  if (!horodatee) return texte;
  try {
    const o = JSON.parse(texte);
    if (o && typeof o === 'object') { delete o.t; delete o.maj; return JSON.stringify(o); }
  } catch (e) { /* illisible : on compare le brut, au pire on renvoie */ }
  return texte;
}

/* 16 caractères de SHA-256 : assez pour que deux valeurs différentes ne se
   confondent pas, assez court pour que ~40 clés tiennent dans UNE propriété
   de script (limite : 9 Ko par valeur). */
function _miroirEmpreinte_(cle, texte) {
  try { return _miroirSha256_(_miroirValeurStable_(cle, texte)).slice(0, 16); }
  catch (e) { return null; }   // pas d'empreinte = clé renvoyée au prochain passage
}

function _miroirEmpreintesLues_() {
  try {
    const brut = PropertiesService.getScriptProperties().getProperty(MIROIR_CLE_EMPREINTES);
    const o = brut ? JSON.parse(brut) : null;
    return (o && typeof o === 'object') ? o : {};
  } catch (e) { return {}; }
}

function _miroirEmpreintesEcrites_(emp) {
  try { PropertiesService.getScriptProperties().setProperty(MIROIR_CLE_EMPREINTES, JSON.stringify(emp)); }
  catch (e) { /* jamais bloquant : sans empreintes, tout repart — comportement d'avant */ }
}

/* À lancer à la main si le miroir semble figé sur une vieille valeur :
   la poussée suivante renvoie TOUT sans condition. */
function miroirOublierEmpreintes() {
  try { PropertiesService.getScriptProperties().deleteProperty(MIROIR_CLE_EMPREINTES); } catch (e) {}
  Logger.log('Empreintes du miroir oubliées : la prochaine poussée renverra tout.');
  return { success: true };
}

function _miroirEnvoyer_(items) {
  const jeton = PropertiesService.getScriptProperties().getProperty('MIROIR_PUSH_TOKEN');
  if (!jeton) return { success: false, error: 'MIROIR_PUSH_TOKEN absent des propriétés du script' };
  const cles = Object.keys(items || {});
  if (!cles.length) return { success: false, error: 'aucune clé à envoyer' };

  /* Tri du lot : ce qui a bougé part, le reste attend d'avoir bougé.
     Les copies de documents (doc_*) sont déjà différentielles par leur date
     de modification Drive — les filtrer une seconde fois n'apporterait rien
     et gonflerait la table d'empreintes. */
  const empreintes = _miroirEmpreintesLues_();
  const aEnvoyer = {};
  const inchangees = [];
  cles.forEach(function (c) {
    const v = items[c];
    if (v === null) {                                             // garde-fou 2
      if (String(c).indexOf('doc_') !== 0 && empreintes[c] === MIROIR_EFFACEE) { inchangees.push(c); return; }
      aEnvoyer[c] = null; return;
    }
    if (String(c).indexOf('doc_') === 0) { aEnvoyer[c] = v; return; }
    const e = _miroirEmpreinte_(c, v);
    if (e && empreintes[c] === e) { inchangees.push(c); return; }
    aEnvoyer[c] = v;
  });

  const aEnvoyerCles = Object.keys(aEnvoyer);
  if (!aEnvoyerCles.length) {
    return { success: true, ecrites: 0, cles: cles.length, lots: 0,
             inchangees: inchangees.length, listeInchangees: inchangees.slice(0, 12) };
  }

  const lots = [];
  for (let i = 0; i < aEnvoyerCles.length; i += MIROIR_MAX_CLES) {
    const lot = {};
    aEnvoyerCles.slice(i, i + MIROIR_MAX_CLES).forEach(function (c) { lot[c] = aEnvoyer[c]; });
    lots.push(lot);
  }

  const echecs = [];
  const refusesWorker = [];       // (23/08/2026) clés que le Worker a REJETÉES
  let ecrites = 0;
  let empreintesChangees = false;
  lots.forEach(function (lot, n) {
    const r = _miroirEnvoyerLot_(lot, jeton);
    if (r && r.success) {
      /* Le Worker peut refuser une clé (nom inconnu de sa liste, valeur non
         analysable) tout en répondant success:true pour le lot. C'était le
         dernier angle mort : Apps Script comptait l'envoi comme réussi, la
         page ne trouvait rien, et se repliait sur le serveur — dix secondes
         d'attente sans la moindre trace. */
      (Array.isArray(r.refuses) ? r.refuses : []).forEach(function (c) { refusesWorker.push(c); });
      ecrites += (typeof r.ecrites === 'number' ? r.ecrites : Object.keys(lot).length);
      /* Garde-fou 1 : on ne retient que ce que le Worker DIT avoir traité.
         Une clé refusée n'a pas d'empreinte et repart au passage suivant. */
      (Array.isArray(r.supprimes) ? r.supprimes : []).forEach(function (c) {
        if (String(c).indexOf('doc_') === 0) {                    // doc_* : différentiel par date, pas de marque
          if (c in empreintes) { delete empreintes[c]; empreintesChangees = true; }
          return;
        }
        if (empreintes[c] !== MIROIR_EFFACEE) { empreintes[c] = MIROIR_EFFACEE; empreintesChangees = true; }
      });
      (Array.isArray(r.ecrits) ? r.ecrits : []).forEach(function (c) {
        if (String(c).indexOf('doc_') === 0) return;
        if (!(c in lot) || lot[c] === null) return;
        const e = _miroirEmpreinte_(c, lot[c]);
        if (e) { empreintes[c] = e; empreintesChangees = true; }
      });
    } else {
      echecs.push('lot ' + (n + 1) + '/' + lots.length + ' : ' + ((r && r.error) || 'erreur inconnue'));
    }
  });

  if (empreintesChangees) _miroirEmpreintesEcrites_(empreintes);
  _miroirCompterEcritures_(ecrites);   // (08/12/2026) compteur du jour : au-delà du seuil, les poussées se regroupent

  if (echecs.length) {
    return { success: false, error: echecs.join(' · '), lots: lots.length, ecrites: ecrites,
             inchangees: inchangees.length };
  }
  return { success: true, ecrites: ecrites, cles: cles.length, lots: lots.length,
           refusesWorker: refusesWorker,
           listeEcrites: aEnvoyerCles.slice(0, 12), listeInchangees: inchangees.slice(0, 12),
           inchangees: inchangees.length };
}

function _miroirEnvoyerLot_(items, jeton) {
  try {
    const rep = UrlFetchApp.fetch(MIROIR_URL + '/push', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ token: jeton, items: items }),
      muteHttpExceptions: true,
    });
    const texte = rep.getContentText();
    try { return JSON.parse(texte); }
    catch (e) { return { success: false, error: 'réponse Worker illisible : ' + String(texte).slice(0, 120) }; }
  } catch (err) {
    return { success: false, error: 'envoi impossible : ' + err.message };
  }
}

/* ── BUILDERS ────────────────────────────────────────────────────────────

   `acces` : empreintes SHA-256 des codes + identité, MÊMES SOURCES que
   checkCode (Indispos.gs) : ADMIN_CODE dans CONFIG, codes MAR en colonne 7
   de MEDECINS, colonnes LIBERAL/RPPS/PRENOM repérées par EN-TÊTE.
   FIDÉLITÉ À checkCode, pas d'interprétation : checkCode ne filtre PAS sur
   la colonne « actif », donc ici non plus — un code présent dans l'onglet
   ouvre une session, au miroir comme au GAS. Le code secrétariat est
   volontairement ABSENT (aucune lecture miroir pour ce rôle). */
function _miroirConstruireAcces_() {
  const norm = function (v) { return String(v == null ? '' : v).trim().toUpperCase(); };
  const users = [];
  /* (17/08/2026) Qui gere la bibliotheque de cotations types. La fabrique
     appelait Apps Script UNIQUEMENT pour connaitre ce droit : en le faisant
     voyager avec l'identite, elle n'a plus aucune lecture a demander au
     serveur. Cle CONFIG / LIBERAL_ADMIN — jamais de nom dans le code. */
  var libAdmin = '';
  /* (08/09/2026) TUILES RESTREINTES — récit : docs/JOURNAL-Planning-Med.md §146 */
  var tuilesParMar = {};
  try {
    const cfgA = _configRows_();
    for (var ra = 1; ra < cfgA.length; ra++) {
      const cle = String(cfgA[ra][0]).trim();
      if (cle === 'LIBERAL_ADMIN') libAdmin = norm(cfgA[ra][1]);
      else if (cle === 'TUILES_PRIVEES') tuilesParMar = _tuilesPriveesLire_(cfgA[ra][1]);
    }
  } catch (e) { /* sans la cle, personne ne gere : le bon defaut */ }

  // ADMIN_CODE — première occurrence gagnante, comme checkCode.
  try {
    const cfg = _configRows_();
    for (var r = 1; r < cfg.length; r++) {
      if (String(cfg[r][0]).trim() === 'ADMIN_CODE') {
        const c = norm(cfg[r][1]);
        if (c) users.push({ h: _miroirSha256_(c), id: 'ADMIN', role: 'admin',
                            name: 'Comité', initials: 'ADM', prenom: '', liberal: false, rpps: '' });
        break;
      }
    }
  } catch (e) { /* sans ADMIN_CODE, l'admin passera par le repli GAS */ }

  // Codes MAR — colonne 7 ([6]) de MEDECINS, en-têtes pour le reste.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('MEDECINS');
  if (sheet) {
    const data = _medecinsRows_();
    const colParTitre = function (titre) {
      if (!data.length) return -1;
      for (var c = 0; c < data[0].length; c++) {
        if (String(data[0][c]).trim().toUpperCase() === titre) return c;
      }
      return -1;
    };
    const colLib = colParTitre('LIBERAL'), colRpps = colParTitre('RPPS'), colPre = colParTitre('PRENOM');
    const colOrdre = colParTitre('ORDRE_MC');   // (27/10/2026) n° Ordre des medecins de Monaco
    for (var i = 1; i < data.length; i++) {
      const code = norm(data[i][COL_MED.CODE]);
      if (!code) continue;
      users.push({
        h: _miroirSha256_(code),
        id: String(data[i][COL_MED.ID]).trim(), role: 'mar',
        name: data[i][COL_MED.NOM], initials: data[i][COL_MED.INITIALES],
        prenom: colPre >= 0 ? String(data[i][colPre] == null ? '' : data[i][colPre]).trim() : '',
        liberal: colLib >= 0 && String(data[i][colLib]).trim().toUpperCase() === 'O',
        libAdmin: !!libAdmin && norm(data[i][COL_MED.ID]) === libAdmin,
        tuiles: tuilesParMar[norm(data[i][0])] || [],
        rpps: colRpps >= 0 ? String(data[i][colRpps] == null ? '' : data[i][colRpps]).trim() : '',
        ordreMc: colOrdre >= 0 ? String(data[i][colOrdre] == null ? '' : data[i][colOrdre]).trim() : '',
        /* (CORRECTIF 22/08/2026) Éligibilité à la pose des TP. Le portail
           s'ouvre par la COPIE RAPIDE, pas par la connexion au serveur :
           sans ces deux champs ici, la tuile ne peut pas s'afficher. */
        quotite: (function () { try { return _quotiteDe_(String(data[i][COL_MED.ID]).trim()); } catch (eQ) { return 100; } })(),
        tpFixe: (function () { try { return _tpFixeDe_(String(data[i][COL_MED.ID]).trim()); } catch (eF) { return false; } })(),
      });
    }
  }

  const acces = { users: users, t: Date.now() };
  /* (08/09/2026) DEUX LISTES GLOBALES, DEDUITES DE MEDECINS — récit : docs/JOURNAL-Planning-Med.md §147 */
  try {
    const eff = _effectifTitres_();
    acces.titresPr = eff.titresPr;
    acces.souhaitsPlafond = eff.souhaitsPlafond;
  } catch (e) { acces.titresPr = []; acces.souhaitsPlafond = []; }
  try { acces.indisposYear = getIndisposYear(); } catch (e) { acces.indisposYear = null; }
  try { acces.indisposOuverte = _saisieOuverteMar_(); } catch (e) { acces.indisposOuverte = false; }
  // (26/08/2026) Campagne figée (planning de l'année de campagne déjà généré) :
  // même source unique que l'écran indispos (_indisposFigees_, Indispos.gs).
  try { acces.indisposFigees = _indisposFigees_(); } catch (e) { acces.indisposFigees = false; }
  // (11/10/2026) Date limite de saisie (CONFIG / INDISPOS_FIN) : la tuile du portail la lit.
  try { acces.finSaisie = _finSaisieIndispos_(); } catch (e) { acces.finSaisie = null; }
  try { acces.phaseTp = _phaseTp_(); } catch (e) { acces.phaseTp = { actif: false, annee: null, annees: [] }; }
  return acces;
}

/* Effectif : qui porte le titre « Pr », qui releve du regime de souhaits
   garantis. Lu dans MEDECINS, la seule source. Colonne B = NOM (préfixe « PR »),
   colonne P = souhait_plafond. Les MAR inactifs sont inclus : un nom affiche
   dans un planning passe doit rester correct.
   La MEME liste est calculee par _effectifTitresGas_ (Indispos.gs) pour le
   chemin « connexion au serveur ». Deux lecteurs, une seule regle. */
function _effectifTitres_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('MEDECINS');
  if (!sh) return { titresPr: [], souhaitsPlafond: [] };
  const data = _medecinsRows_();
  const titresPr = [], souhaitsPlafond = [];
  for (var i = 1; i < data.length; i++) {
    const id = String(data[i][COL_MED.ID] == null ? '' : data[i][COL_MED.ID]).trim();
    if (!id) continue;
    if (/^PR\b/i.test(String(data[i][COL_MED.NOM] == null ? '' : data[i][COL_MED.NOM]).trim())) titresPr.push(id);
    if (String(data[i][COL_MED.SOUHAIT_PLAFOND] == null ? '' : data[i][COL_MED.SOUHAIT_PLAFOND]).trim().toUpperCase() === 'O') souhaitsPlafond.push(id);
  }
  return { titresPr: titresPr, souhaitsPlafond: souhaitsPlafond };
}

/* Analyse la valeur de CONFIG / TUILES_PRIVEES.
   « AXE:crh,stats;WY:liberal » -> { AXE:['crh','stats'], WY:['liberal'] }
   Tolerant aux espaces et a la casse des identifiants ; une entree mal
   formee est ignoree plutot que de faire tomber la connexion de tous. */
function _tuilesPriveesLire_(valeur) {
  const out = {};
  String(valeur == null ? '' : valeur).split(';').forEach(function (bloc) {
    const deuxPoints = bloc.indexOf(':');
    if (deuxPoints < 1) return;
    const id = bloc.slice(0, deuxPoints).trim().toUpperCase();
    if (!id) return;
    const cles = bloc.slice(deuxPoints + 1).split(',')
      .map(function (c) { return c.trim(); }).filter(Boolean);
    if (cles.length) out[id] = (out[id] || []).concat(cles);
  });
  return out;
}

function _miroirSha256_(texte) {
  const octets = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texte, Utilities.Charset.UTF_8);
  return octets.map(function (o) {
    const v = (o < 0 ? o + 256 : o).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

/* `annees` : même balayage que l'action getAnneesDisponibles (onglets
   GARDES_{Y} du classeur actif + classeur d'archives). */
function _miroirConstruireAnnees_() {
  const vues = {};
  const balaye = function (classeur, archivee) {
    try {
      classeur.getSheets().forEach(function (sh) {
        const m = sh.getName().match(/^GARDES_(\d{4})$/);
        if (!m) return;
        const y = Number(m[1]);
        if (vues[y] === undefined) vues[y] = archivee;
      });
    } catch (e) { /* classeur inaccessible : on garde ce qu'on a */ }
  };
  balaye(SpreadsheetApp.getActiveSpreadsheet(), false);
  try { balaye(SpreadsheetApp.openById(ARCHIVE_SS_ID), true); } catch (e) {}
  const annees = Object.keys(vues).map(Number).sort(function (a, b) { return a - b; })
    .map(function (y) { return { annee: y, archivee: vues[y] }; });
  return { active: getActiveYear(), annees: annees };
}

/* (25/12/2026) LES PLACEMENTS ENREGISTRÉS, POUR LE VOYANT « VUE ÉQUIPE » de l'admin.
   Le voyant comparait le planning publié à la seule mémoire du navigateur : un placement
   devenu caduc ou changé ailleurs l'allumait pour toujours, et une modification faite sur
   un autre poste ne l'allumait jamais. La page reçoit donc ce que dit le classeur, à partir
   d'il y a 14 jours : { t, depuis, jours: { date: { MAR: [matin, après-midi, 1 si LIB] } } }. */
function _placementsEnregistres_() {
  const d = new Date(); d.setDate(d.getDate() - 14);
  const depuis = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const t = Date.now(), tout = loadPlanningOverrides(), jours = {};   // t AVANT la lecture : jamais plus récent que ce qui est lu
  Object.keys(tout).forEach(function (date) {
    if (date < depuis) return;
    const j = {};
    Object.keys(tout[date]).forEach(function (id) {
      const o = tout[date][id];
      if (!o.morning && !o.afternoon) return;
      j[id] = o.tag === 'LIB' ? [o.morning, o.afternoon, 1] : [o.morning, o.afternoon];
    });
    if (Object.keys(j).length) jours[date] = j;
  });
  return { t: t, depuis: depuis, jours: jours };
}

/* `config_admin` : la part CONFIGURATION du bootstrap admin — médecins,
   overrides, seuils, modèle CS, année stats fiables, existence N+1.
   Chaque morceau tolère l'échec, comme dans getAdminBootstrap.
   ⚠️ Servi par le Worker au SEUL rôle admin (les fiches médecins portent
   emails et RPPS). Les parts VIVANTES du bootstrap (Gmail, journal)
   restent sur le circuit GAS, chargées après l'affichage. */
function _miroirConstruireConfigAdmin_(annee) {
  const out = { t: Date.now(), annee: annee };
  try { const m = _buildMedecins_(); out.medecins = m.error ? [] : m.medecins; } catch (e) { out.medecins = []; }
  try { out.overrides = _buildOverrides_(); } catch (e) { out.overrides = null; }
  try { out.seuils = getSeuils(); } catch (e) { out.seuils = null; }
  try { out.csTemplate = getCsTemplate(); } catch (e) { out.csTemplate = null; }
  try { out.notes = loadPlanningNotes(); } catch (e) { out.notes = null; }   // (19/11/2026) interne en réa, infos du jour
  try { out.sallesType = getSallesType(); } catch (e) { out.sallesType = null; }   // (25/11/2026) semaine type des salles
  try { out.csVacances = getCsVacances(); } catch (e) { out.csVacances = null; }   // (29/12/2026) semaine type des vacances scolaires
  try { out.posesSecteurs = _csecPosesLire_(); } catch (e) { out.posesSecteurs = null; }   // (11/12/2026) consultations posées par les secteurs (étiquettes de l'admin)
  try { out.suiviSecteurs = _csecSuiviLire_(); } catch (e) { out.suiviSecteurs = null; }   // (13/12/2026) demandes d'arbitrage des secteurs (bandeau de l'admin)
  try { out.placements = _placementsEnregistres_(); } catch (e) { out.placements = null; }   // (25/12/2026) voyant « Vue équipe »
  try { out.comite = _comiteMembres_(); } catch (e) { out.comite = []; }   // (25/12/2026) « Qui êtes-vous ? » à l'ouverture de l'admin et du staff
  try { out.anneeStatsFiables = PREMIERE_ANNEE_STATS_FIABLES; } catch (e) { out.anneeStatsFiables = null; }
  try { out.anneeSuivante = _jsonFilesByName_('planning_' + (annee + 1) + '.json').length > 0; } catch (e) { out.anneeSuivante = null; }
  return out;
}

/* `indispos_{Y}` : même lecture que l'action getAllIndispos (onglet
   INDISPOS_{Y}, dates reconstruites par le helper unifié), emballée dans
   {parMar:{ID:{date:val}}} — le format que le Worker sait FILTRER par MAR. */
function _miroirConstruireIndispos_(annee) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('INDISPOS_' + annee);
  if (!sheet) return null;
  const data = sheet.getDataRange().getValues();
  const dates = reconstruireDatesHeaders(data, annee);
  const parMar = {};
  for (var r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (!id) continue;
    parMar[id] = {};
    dates.forEach(function (date, i) {
      if (!date) return;
      const val = String(data[r][i + 1] || '').trim();
      if (val) parMar[id][date] = val;
    });
  }
  return { parMar: parMar, annee: annee, t: Date.now() };
}


/* ── BUILDERS LOT B (04/08/2026) — outils du comite ──────────────────────
   ⚠️ FIDELITE : `gardes`, `stats` et `vacances_admin` sont des COPIES
   CONFORMES des blocs inline de _routeRequete_ (Indispos.gs : actions
   getGardes, getStats, getVacancesConfig SANS parametre year). Ces blocs
   sont de purs dumps d'onglets ; si l'un d'eux change dans Indispos.gs,
   REPERCUTER ICI. `joursferies` appelle la vraie fonction (code.gs) :
   zero duplication. Enveloppes identiques aux actions → le client les
   consomme comme une reponse api(). */

function _miroirConstruireGardes_(gYear) {
  const ss = _ssWithSheet('GARDES_' + gYear) || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('GARDES_' + gYear);
  if (!sheet) return null;
  const data = sheet.getDataRange().getValues();
  const dateToCol = buildDateToCol(data, gYear);
  const result = {};
  for (var r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (!id) continue;
    Object.keys(dateToCol).forEach(function (date) {
      const val = String(data[r][dateToCol[date]] || '').trim();
      if (!val) return;
      if (!result[date]) result[date] = {};
      result[date][id] = val;
    });
  }
  return { success: true, data: result, year: gYear, formations: _formationsGardeAnnee_(gYear) };   // (12/12/2026) formations la journée (onglet Statuts)
}

function _miroirConstruireStats_(statsYear) {
  const ss = _ssWithSheet('STATS_GARDES_' + statsYear) || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('STATS_GARDES_' + statsYear);
  if (!sheet) return null;
  const data = sheet.getDataRange().getValues();
  const stats = [];
  for (var r = 1; r < data.length; r++) {
    if (!data[r][0]) continue;
    stats.push(Object.assign({medecin:data[r][0], cible:data[r][1], total:data[r][2],
      g:data[r][3], g2:data[r][4], lun:data[r][5], mar:data[r][6], mer:data[r][7],
      jeu:data[r][8], ven:data[r][9], sat:data[r][10], dim:data[r][11],
      recupR:data[r][12], h18:data[r][13],
      jf:data[r][14], vjf:data[r][15], vd:data[r][20], cSat:data[r][17], cJeu:data[r][18], cVd:data[r][19], cVjf:data[r][21], cJf:data[r][22]}, champsWeStats_(data, r)));
  }
  return { success: true, stats: stats };
}

/* Structure identique aux indispos : { parMar: { ID: [ligne, ...] } }. Le
   Worker sait deja filtrer cette forme — une seule mecanique a maintenir. */
function _miroirConstruireLiberalMar_(annee) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('LIBERAL_' + annee);
  if (!sh || sh.getLastRow() < 2) return { annee: Number(annee), parMar: {} };
  const data = sh.getDataRange().getValues();
  const iso = function (v) {
    if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0')
                                + '-' + String(v.getDate()).padStart(2, '0');
    return String(v || '').trim();
  };
  const nombre = function (v) { const n = Number(v); return isFinite(n) ? n : 0; };
  const parMar = {};
  for (let r = 1; r < data.length; r++) {
    const marId = String(data[r][3] || '').trim();
    const dateBloc = iso(data[r][2]);
    if (!marId || !/^\d{4}-\d{2}-\d{2}$/.test(dateBloc)) continue;
    (parMar[marId] = parMar[marId] || []).push({
      id:          String(data[r][0]),
      dateConsult: iso(data[r][1]),
      dateBloc:    dateBloc,
      secteur:     String(data[r][4] || '').trim().toUpperCase(),
      chirurgie:   String(data[r][5] || '').trim(),
      specialite:  String(data[r][6] || '').trim().toUpperCase(),
      brCcam:      nombre(data[r][7]),
      brNgap:      nombre(data[r][8]),
    });
  }
  Object.keys(parMar).forEach(function (k) {
    parMar[k].sort(function (a, b) { return String(a.dateBloc).localeCompare(String(b.dateBloc)); });
  });
  return { annee: Number(annee), parMar: parMar };
}

function _miroirConstruireVacancesAdmin_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const perSheet = ss.getSheetByName('PERIODES_VAC');
  const periodes = [];
  if (perSheet) {
    const perData = perSheet.getDataRange().getValues();
    for (var r = 1; r < perData.length; r++) {
      const nom = String(perData[r][0]).trim();
      if (!nom) continue;
      const debutRaw = perData[r][1], finRaw = perData[r][2];
      const debut = debutRaw instanceof Date
        ? debutRaw.getFullYear() + '-' + String(debutRaw.getMonth()+1).padStart(2,'0') + '-' + String(debutRaw.getDate()).padStart(2,'0')
        : String(debutRaw).trim();
      const fin = finRaw instanceof Date
        ? finRaw.getFullYear() + '-' + String(finRaw.getMonth()+1).padStart(2,'0') + '-' + String(finRaw.getDate()).padStart(2,'0')
        : String(finRaw).trim();
      periodes.push({nom: nom, debut: debut, fin: fin, seuil: Number(perData[r][3]) || 8});
    }
  }
  const groupSheet = ss.getSheetByName('GROUPES_VAC');
  const groupes = {A: [], B: [], C: []};
  if (groupSheet) {
    const groupData = groupSheet.getDataRange().getValues();
    const tempGroups = {A: [], B: [], C: []};
    for (var r2 = 1; r2 < groupData.length; r2++) {
      const grp = String(groupData[r2][0]).trim(), id = String(groupData[r2][1]).trim();
      const ord = Number(groupData[r2][2]) || 0;
      if (!id || !tempGroups[grp]) continue;
      tempGroups[grp].push({id: id, ordre: ord});
    }
    ['A', 'B', 'C'].forEach(function (gk) {
      groupes[gk] = tempGroups[gk].sort(function (x, y) { return x.ordre - y.ordre; }).map(function (m) { return {id: m.id}; });
    });
  }
  /* (04/09/2026) L'HISTORIQUE DE NOËL VOYAGE AVEC LES PÉRIODES — récit : docs/JOURNAL-Planning-Med.md §148 */
  var noel = null;
  try {
    var yNoel = getIndisposYear();
    noel = { annee: Number(yNoel), historique: computeNoelAnHistorique(yNoel) };
  } catch (e) { noel = null; }

  // (14/09/2026 — chantier 11) les quotas de congés voyagent avec la config, comme dans l'action getVacancesConfig.
  // (27/11/2026) …et les reliquats de l'année précédente (onglet Récap du comité)
  var reliquats = null;
  try { reliquats = reliquatsCampagne_(); } catch (e) { reliquats = null; }
  var janvierSuivant = null;   // (27/11/2026) janvier N+1 posable au staff tant que le planning N+1 n'existe pas
  try { janvierSuivant = janvierSuivantCampagne_(); } catch (e) { janvierSuivant = null; }
  /* (09/12/2026) Les trois champs que le staff lit depuis la v2.29.0 — seuils de présence,
     année des indisponibilités, staff fermé une fois ses gardes générées. Ils n'avaient été
     ajoutés qu'à l'action getVacancesConfig : cette fiche, bâtie ICI et non par l'action, ne
     les portait pas, et la page redemandait la config au serveur à chaque ouverture. */
  var seuilsStaff = null, anneeStaff = null, staffFerme = false;
  try {
    seuilsStaff = seuilsPresence_();
    anneeStaff = getIndisposYear();
    staffFerme = !!ss.getSheetByName('GARDES_' + anneeStaff);
  } catch (e) { seuilsStaff = null; anneeStaff = null; staffFerme = undefined; }   // champ absent → la page redemande au serveur
  var fiche = { success: true, periodes: periodes, groupes: groupes, noel: noel, quotasConges: _loadQuotasConges(), reliquats: reliquats, janvierSuivant: janvierSuivant };
  if (staffFerme !== undefined) { fiche.seuilsPresence = seuilsStaff; fiche.anneeIndispos = anneeStaff; fiche.staffFerme = staffFerme; }
  return fiche;
}


/* ═══ NOTIFICATIONS PUSH (12/08/2026 — phase 1) ══════════════════════
   Le GAS ne chiffre rien : il demande au Worker d'envoyer (jeton
   MIROIR_PUSH_TOKEN, le même que le miroir). JAMAIS bloquant : une
   notification qui rate ne doit jamais faire échouer le geste qui la
   déclenche — tout est avalé, le résultat est journalisé via Logger. */
function notifierPush_(titre, corps, url, cible, sansJournal) {
  /* (23/08/2026 — cloche) Le serveur note ce qu'il ENVOIE, avant même de
     tenter l'envoi : la ligne du journal existe même si le push rate.
     `sansJournal` : réservé au test du canal. Jamais bloquant. */
  if (!sansJournal) _notifJournalNoter_(cible, titre, corps, url);
  try {
    const jeton = PropertiesService.getScriptProperties().getProperty('MIROIR_PUSH_TOKEN');
    if (!jeton) { Logger.log('notifierPush_ : MIROIR_PUSH_TOKEN absent'); return { success: false }; }
    /* (13/08/2026 — phase 3) `cible` optionnelle : { id: 'DURAND' } pour UNE
       personne, { role: 'admin' } pour le comité. Absente = tous les abonnés
       (comportement de la phase 1, inchangé — la génération annonce à tous). */
    const charge = { token: jeton, titre: titre, corps: corps, url: url };
    if (cible && (cible.id || cible.role)) charge.cible = cible;
    /* (pastille) Nombre à poser sur l'icône de l'app du destinataire —
       calculé par l'appelant, transporté tel quel jusqu'au téléphone. */
    if (cible && typeof cible.pastille === 'number') charge.pastille = cible.pastille;
    const rep = UrlFetchApp.fetch(MIROIR_URL + '/notif-envoyer', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(charge),
      muteHttpExceptions: true,
    });
    const r = JSON.parse(rep.getContentText());
    Logger.log('notifierPush_ : ' + rep.getResponseCode() + ' — ' + rep.getContentText().slice(0, 200));
    return r;
  } catch (err) {
    Logger.log('notifierPush_ : échec — ' + err.message);
    return { success: false, error: err.message };
  }
}

/* ═══ LE JOURNAL DES NOTIFICATIONS — la cloche du dashboard (23/08/2026) ═══
   Principe des applis grand public : le serveur tient le registre de ce
   qu'il envoie, la notification push n'est qu'une sonnette. Onglet
   NOTIFS_JOURNAL (QUAND | MAR | TITRE | CORPS | URL) — le classeur reste la
   seule vérité. MAR : un id, ou '*' (adressé à tous, ex. génération). Une
   cible par rôle (comité) n'y entre pas : la cloche est l'écran du MAR.
   Rétention 30 jours, purgée au fil de l'eau — aucun déclencheur dédié.
   Les futurs changements de planning (aujourd'hui par mail) s'y ajouteront
   par UN appel de plus à _notifJournalNoter_ : accueillis par construction. */
const NOTIF_JOURNAL_ONGLET = 'NOTIFS_JOURNAL';
const NOTIF_JOURNAL_JOURS  = 30;

function _notifJournalNoter_(cible, titre, corps, url) {
  try {
    /* (06/09/2026) DÉFAUT VU EN PRODUCTION — récit : docs/JOURNAL-Planning-Med.md §149 */
    if (cible && cible.role && cible.role !== 'mar') return;   // comité : pas de cloche
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(NOTIF_JOURNAL_ONGLET);
    if (!sh) {
      sh = ss.insertSheet(NOTIF_JOURNAL_ONGLET);
      sh.appendRow(['QUAND', 'MAR', 'TITRE', 'CORPS', 'URL']);
    }
    /* `role:'mar'` → '*' : tout le monde. Un id nommé garde son id. */
    const mar = (cible && cible.id) ? String(cible.id).trim() : '*';
    sh.appendRow([new Date().toISOString(), mar,
                  String(titre || ''), String(corps || ''), String(url || '')]);
    /* Purge au fil de l'eau : les lignes s'ajoutent en bas, les plus
       anciennes sont donc en tête — on retire tant que la première ligne de
       données a plus de 30 jours. Une ligne illisible arrête la purge sans
       jamais boucler. */
    const limite = Date.now() - NOTIF_JOURNAL_JOURS * 86400 * 1000;
    while (sh.getLastRow() > 1) {
      const v = sh.getRange(2, 1).getValue();
      const t = v instanceof Date ? v.getTime() : new Date(String(v)).getTime();
      if (isNaN(t) || t >= limite) break;
      sh.deleteRow(2);
    }
    _miroirNoterPoussee_(['notifs'], getActiveYear());   // la copie rapide suit dans la minute
  } catch (e) { try { Logger.log('_notifJournalNoter_ : ' + e.message); } catch (e2) {} }
}

/* La clé `notifs` de la copie rapide : { '<ID>': [{q,t,c,u}…], '*': […] },
   30 jours, du plus récent au plus ancien. */
function _miroirConstruireNotifs_() {
  const out = {};
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOTIF_JOURNAL_ONGLET);
  if (sh) {
    const d = sh.getDataRange().getValues();
    const limite = Date.now() - NOTIF_JOURNAL_JOURS * 86400 * 1000;
    for (var r = 1; r < d.length; r++) {
      const v = d[r][0];
      const t = v instanceof Date ? v.getTime() : new Date(String(v)).getTime();
      if (isNaN(t) || t < limite) continue;
      const mar = String(d[r][1] || '*').trim() || '*';
      (out[mar] = out[mar] || []).push({
        q: new Date(t).toISOString(),
        t: String(d[r][2] || ''), c: String(d[r][3] || ''), u: String(d[r][4] || ''),
      });
    }
    Object.keys(out).forEach(function (k) {
      out[k].sort(function (a, b) { return a.q < b.q ? 1 : -1; });
    });
  }
  return { success: true, notifs: out };
}

