/* ═══════════════════════════════════════════════════════════════════════
   INDISPONIBILITES — Indisponibilités : lecture/écriture des INDISPOS_<annee>, souhaits, figeage, vacances (périodes, groupes, quotas), absences longues, fériés et ponts
   (15/09/2026, chantier 9 — étape 1) Fonctions sorties d'Indispos.gs telles
   quelles : aucune ligne de logique modifiée, seulement déplacée. Le routeur et
   ses aides (checkCode, _deny, _error, doGet/doPost) restent dans Indispos.gs.
   Un seul espace global dans Apps Script : rien à importer. */
const GAS_VERSION_INDISPOS_METIER = '2026-12-31.1';   // (31/12/2026) .1 : saisie de campagne — droit à TP au prorata si la quotité change dans l'année · (30/12/2026) .4 : pose des vacances et des TP — les confirmations « semaine Réa 1 » sont transmises (confirmesRea1) · (30/12/2026) .3 : lib hors secteur — radio interventionnelle séparée de la cardio, maternité retirée · (30/12/2026) .2 : patients lib hors secteur signalés au comité (onglet LIB_HORS_SECTEUR, action libHorsSecteur) · (25/12/2026) .1 : la saisie des MAR s'ouvre après le staff vacances (_saisieOuverteMar_) · (15/12/2026) .4 : prise de consultation — secteur du bloc lu le MATIN seulement (programme des endos le matin ; consultation de pédiatrie ou volant le matin : pas idéal pour un patient libéral) · .3 : prise de consultation — le titre déjà présent dans NOM (« DR », « PR ») n'est plus doublé (« Dr Dr ») · (15/12/2026) .2 : prise de consultation d'endoscopie — action getCreneauxEndo (page du secrétariat prise-consultation.html : consultations d'endo nommées, absences en dates seules, secteur du bloc jour par jour, rang de la règle des 30 %, sur 8 semaines) · (15/12/2026) .1 : export CPA — lignes identiques (même consultation, salle, secteur et jour de bloc, ligne corrigée à la main comprise) additionnées à la lecture : un seul encart par jour de bloc dans Mes consultations · (14/12/2026) .1 : INDISPOS FIGÉ APRÈS LA GÉNÉRATION — saveIndisposForDoctor et _tpRetirerDIndispos_ n'écrivent plus dans INDISPOS_{Y} quand GARDES_{Y} existe (statut du jour, congé long, retrait de TP) ; saveIndispos hors pose refusé une fois l'année générée · (13/12/2026) .2 : chaque secteur s'organise, le comité arbitre — validation de la semaine (poserConsultSecteur `valider`, ligne SEM de CONSULT_SECTEURS), demandes d'arbitrage (demanderArbitrage, fermerArbitrage : lignes ARB / ARB-FIN), suivi servi au comité et aux secteurs (_csecSuiviLire_), annonce aux MAR des secteurs après l'import CPA · .1 : import CPA — date opératoire impossible corrigée à la main (action corrigerCpa, colonne DATE_SAISIE de CPA_EXPORT) et reprise toute seule au réimport (payload.faux → corrigees / ecartes) · (12/12/2026) .1 : formation la journée, 18 h ou garde gardés — absent de « qui appeler » et des consultations des secteurs · (11/12/2026) .1 : consultations des secteurs — getConsultSecteur (lecture du calcul du comité pour un secteur), poserConsultSecteur (un secteur pose ses consultations : revérifiées une à une, tracées « secteur X · initiales », onglet CONSULT_SECTEURS, republication), étiquettes du comité servies par config_admin (miroir.gs) ; données du pilotage sorties dans _pilotageDonnees_ (même résultat pour le comité) · (10/12/2026) .1 : import CPA — une date opératoire le jour de la consultation est refusée (impossible) · (09/12/2026) .6 : getPilotageConsult sert `propre` (colonne LIBERAL = « P » : libéral sur son propre compte, consultation jamais remplacée par l'onglet) · (09/12/2026) .5 : temps partiels de campagne ouverts seulement après le staff vacances (action staffTermine, ligne STAFF_VACANCES_FAIT) et sur un jour qui reste vert · (09/12/2026) .4 : pilotage des consultations — action getPilotageConsult (admin, lecture : patients lib à venir de l'export CPA, groupement, rang de la règle des 30 %, salles déjà choisies) et poserSallesCpa (admin : salle de CPA choisie par l'onglet, écrite dans CPA_SALLES) ; calcul du rang sorti dans _rangsMarge_ (même résultat pour getConsultAbsences) · (09/12/2026) .3 : saveIndisposBatch n'applique que les cases changées sur l'écran qui valide (photo `connus`) — deux membres du comité ne s'écrasent plus · .2 : le staff vacances se ferme quand les gardes de l'année sont générées (saveIndisposBatch refusé) ; getVacancesConfig sert seuilsPresence, anneeIndispos, staffFerme · (09/12/2026) .1 : import CPA salle par salle — `couvert` (jour|salle du fichier) : seules ces salles sont remplacées, les autres salles du jour restent ; bilan compté sur toutes les salles du jour · (08/12/2026) .1 : campagne — `connus` : un jour inconnu de l'écran (copie rapide en retard) n'est plus retiré ; la réponse rend l'état réel, les jours conservés et les refus · (07/12/2026) .1 : la pose des TP et des vacances reçoit `connus` (jours affichés par l'écran à son ouverture) et le passe au serveur de pose · (30/11/2026) .1 : un enregistrement d'indispos réussi laisse une ligne au suivi des gestes (compté par le récap du lundi) · (29/11/2026) .1 : vocabulaire — légende du PDF « Garde Mater/Bloc » · (28/11/2026) .5 : getConsultAbsences renvoie les initiales du MAR connecté (pastille de l'en-tête commun) · .4 : Mes consultations — une ligne de l'export retirée est servie grisée (retire), pour pouvoir la remettre · .3 : PDF du récapitulatif aux couleurs uniques du portail (Réa bleu, Mater-Bloc rouge, 18 h orange, formation jaune) · .2 : Mes consultations — les confrères placés dans le secteur de la consultation passent en tête de « Qui appeler » (placements servis à la page) · (28/11/2026) .1 : Mes consultations — un patient « réglé » (avec ou sans confrère nommé) n'est plus montré qu'à celui qui l'a noté ; numéros de DECT du groupement servis à la page · (27/11/2026) .7 : congé long — les offres de bourse et propositions devenues sans objet sont fermées aussitôt · .6 : saveIndisposBatch enregistre janvier N+1 (JANVIER_SUIVANT), getVacancesConfig l'envoie · .5 : plus aucun montant de marge envoyé, seulement le rang · .4 : getVacancesConfig envoie les reliquats (onglet Récap du comité) · .3 : patients lib ouverts à tout le groupement libéral · .2 : getVacConfig envoie le reliquat de l'année précédente (staff vacances : janvier pris d'abord dessus) · .1 : marge NGAP renvoyée avec la marge CCAM (classement des confrères) · (26/11) .4 : consultation du secteur sans patient lib : plus montrée · .3 : consultations tenues par le secteur — les MAR du secteur du bloc la voient, celui qui la fait la prend (op secteur), choix « aucune salle » · .2 : export CPA — importCpa (droit maintenance, onglet CPA_EXPORT), rattachement des consultations aux salles (CPA_SALLES), lignes CPA servies dans getConsultAbsences, op salle et lignes cpa| dans patientsLib · .1 : patients lib d'une consultation — action patientsLib (droit patlib, onglet PATIENTS_LIB) et patients servis dans getConsultAbsences · (25/11/2026) .2 : action getRecapPdf (PDF du récapitulatif pour le MAR connecté) ; getOrdreVacances répond aussi pour y+2 · .1 : saveIndispos accepte la pose libre des vacances (payload.vac, voir _poserVac_ dans temps_partiel.gs) · (20/11/2026) .1 : setIndisposYear et envoyerRecapIndispos réservés au responsable · (15/11/2026) clearIndisposYear réservé au droit Maintenance (clôture d'année) · (10/11/2026) PDF récapitulatif par document Google (les couleurs passent) + renvoyerRecapPdf2027 · (09/11/2026) mail « Vos gardes » : 18 h, souhaits honorés, gardes qui allongent les vacances · (27/10/2026) VM/VA posés à la main : jamais écrasés par un enregistrement (MAR ou staff)
// précédente : '2026-10-22.2'

// La campagne de saisie des indispos est-elle EN COURS ?
// La ligne INDISPOS_ACTIVE de CONFIG n'existe que pendant la campagne :
//   - Wizard 1 (octobre)  → setIndisposYear() la CRÉE
//   - Wizard 3 (clôture)  → clearIndisposYear() la SUPPRIME
// Sa seule présence est donc l'indicateur — aucun réglage supplémentaire à tenir
// à jour. Attention : getIndisposYear() ne permet PAS de le savoir, car il se
// replie silencieusement sur getActiveYear() quand la ligne est absente.
/* (26/08/2026) Campagne FIGÉE : le planning de l'année de campagne existe déjà
   (généré), les indispos ne changent plus rien — l'écran indispos passe en
   lecture seule et la tuile du portail l'annonce. SOURCE UNIQUE : l'écran
   (getVacConfig) et la clé `acces` du miroir lisent tous deux ici. */
function _indisposFigees_() {
  return !!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GARDES_' + getIndisposYear());
}

/* (11/10/2026) FIN DE SAISIE. La ligne INDISPOS_FIN de CONFIG (une date) ferme la
   saisie des MAR à minuit le soir de cette date, heure de Paris : le 30/10/2026
   ferme le samedi 31/10 à 00:00. Le comité génère ensuite (le lundi suivant).
   L'administrateur peut toujours enregistrer. Sans la ligne : pas de date limite
   (comportement d'avant). Ouvrir une campagne la pose d'office au dernier vendredi
   d'octobre de l'année précédente (_dernierVendrediOctobre_). */
function _finSaisieIndispos_() {
  try {
    const data = _configRows_();
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() !== 'INDISPOS_FIN') continue;
      const v = data[r][1];
      if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, 'Europe/Paris', 'yyyy-MM-dd');
      const t = String(v).trim();
      let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) return t;
      m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
      return null;
    }
  } catch (e) {}
  return null;
}
function _saisieClose_(maintenant) {
  const fin = _finSaisieIndispos_();
  if (!fin) return false;
  return Utilities.formatDate(maintenant || new Date(), 'Europe/Paris', 'yyyy-MM-dd') > fin;
}
function _dernierVendrediOctobre_(annee) {
  const d = new Date(annee, 9, 31, 12, 0, 0);
  while (d.getDay() !== 5) d.setDate(d.getDate() - 1);
  return annee + '-10-' + ('0' + d.getDate()).slice(-2);
}
function _libelleFinSaisie_(fin) {
  const J = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  const M = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const d = new Date(Number(fin.slice(0, 4)), Number(fin.slice(5, 7)) - 1, Number(fin.slice(8, 10)), 12);
  return J[d.getDay()] + ' ' + d.getDate() + ' ' + M[d.getMonth()];
}

/* ══ (09/12/2026) LES VACANCES PASSENT AVANT LE TEMPS PARTIEL ════════════════
   Règle du responsable : « la pose des TP ne devrait pas être possible tant que
   le staff vacances n'a pas eu lieu », et elle ne doit plus être incontrôlée.
   Constat sur 2027 : la campagne s'ouvre à l'étape 4 de l'assistant, AVANT le
   staff (étape 5) ; les TP s'y posaient sous le seul contrôle du quota. Trois
   médecins ont pris les mêmes jeudi et vendredi de janvier : 13 et 12 présents.
   Deux verrous, pour un TP NOUVEAU de la campagne (un TP déjà en base reste) :
     1. le staff de l'année doit avoir eu lieu — ligne STAFF_VACANCES_FAIT de
        CONFIG, posée par le bouton « Le staff est terminé » de l'assistant ;
     2. le jour doit rester VERT après la pose : présents (même compte que tout
        le portail, _tpMondePresence_) moins les 2 sorties de garde réservées
        d'avance, moins ce TP, au moins égal au seuil de confort (onglet SEUILS).
   Les jours fixes de temps partiel ne passent pas par ici. */
const CAMPAGNE_SORTIES_DE_GARDE = 2;
function _staffVacancesFait_(annee) {
  try {
    const data = _configRows_();
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === 'STAFF_VACANCES_FAIT') return Number(String(data[r][1]).trim()) === Number(annee);
    }
  } catch (e) {}
  return false;
}
/* Présents prévus d'un jour de la campagne, sorties de garde déjà retirées. */
function _presenceCampagne_(annee) {
  const M = _tpMondePresence_(annee), S = seuilsPresence_();
  return { confort: S.confort, datesValides: M.datesValides, de: function (ds) { return M.presents(ds) - CAMPAGNE_SORTIES_DE_GARDE; } };
}

/* ── action "staffTermine" ── le comité déclare le staff vacances tenu : la saisie des MAR s'ouvre. */
function _act_staffTermine(R) {
  const { user } = R;
  if (user.role !== 'admin') return _deny();
  if (!_indisposOuverte_()) return _error('Aucune campagne ouverte : rien à déclarer.');
  const annee = getIndisposYear();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG');
  if (!sheet) return _error('CONFIG introuvable');
  const data = sheet.getDataRange().getValues();
  let trouve = false;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === 'STAFF_VACANCES_FAIT') { sheet.getRange(r + 1, 2).setValue(annee); trouve = true; break; }
  }
  if (!trouve) sheet.appendRow(['STAFF_VACANCES_FAIT', annee]);
  if (typeof viderCacheConfig === 'function') viderCacheConfig();
  logAction('staffTermine — staff vacances ' + annee + ' déclaré tenu : saisie des MAR ouverte (indisponibilités, souhaits, temps partiels)');
  return ContentService.createTextOutput(JSON.stringify({ success: true, annee: annee })).setMimeType(ContentService.MimeType.JSON);
}

/* (25/12/2026) LA SAISIE DES MAR S'OUVRE APRÈS LE STAFF VACANCES. Décision du responsable :
   les vacances d'abord, puis TOUTE la saisie (indisponibilités, souhaits, temps partiels).
   Avant, seuls les temps partiels attendaient : une indisponibilité posée avant le staff était
   écrasée sans un mot par des vacances posées le même jour. Source unique : la tuile de
   l'accueil (login, bootstrap, clé acces) et le mail du code lisent tous ici.
   Une année déjà générée reste consultable (la tuile y passe en « consultation seule »). */
function _saisieOuverteMar_() {
  return _indisposOuverte_() && (_staffVacancesFait_(getIndisposYear()) || _indisposFigees_());
}
function _indisposOuverte_() {
  try {
    const data = _configRows_();   // memo de CONFIG (code.gs)
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === 'INDISPOS_ACTIVE') {
        return !isNaN(parseInt(String(data[r][1]).trim()));
      }
    }
  } catch (e) {}
  return false;
}

// ── LIRE INDISPOS D'UN MAR ────────────────────────────────────────────
function getIndisposForDoctor(doctorId, year) {
  year = year || TEST_YEAR;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`INDISPOS_${year}`);
  if (!sheet) return {};
  const data = sheet.getDataRange().getValues();
  const dates = reconstruireDatesHeaders(data, year); // (C3b) helper unifié
  // MARs à partir de la ligne 4 (index 3)
  for (let r = 3; r < data.length; r++) {
    if (String(data[r][0]).trim() === String(doctorId).trim()) {
      const indispos = {};
      dates.forEach((date, i) => {
        if (!date) return;
        const val = String(data[r][i+1]||'').trim();
        if (val) indispos[date] = val;
      });
      return indispos;
    }
  }
  return {};
}

function _fusionIndispos_(existant, envoye, estRoleComite) {
  const out = {};
  const auComite = v => CODES_COMITE.has(String(v || '').trim().toUpperCase());
  const demiVac = v => CODES_DEMI_VAC.has(String(v || '').trim().toUpperCase());
  // 1) conserver les cases de L'AUTRE proprietaire, telles qu'en base —
  //    et TOUJOURS les demi-journees de vacances (VM/VA), posees a la main
  //    dans le classeur : aucun ecran n'en est proprietaire.
  Object.keys(existant || {}).forEach(function (d) {
    const v = String(existant[d] || '').trim();
    if (v && (demiVac(v) || auComite(v) !== estRoleComite)) out[d] = v;
  });
  // 2) poser MES cases telles qu'envoyees (une date absente = retrait)
  Object.keys(envoye || {}).forEach(function (d) {
    const v = String(envoye[d] || '').trim();
    if (!v) return;
    if (demiVac(v) || demiVac(out[d])) return;  // VM/VA : intouchables depuis un ecran
    if (auComite(v) !== estRoleComite) return;  // code hors de mon perimetre : ignore
    if (estRoleComite) { out[d] = v; return; }  // le comite ecrase (verrou vacances)
    if (out[d]) return;                         // MAR : case VAC/FORM intouchable
    out[d] = v;
  });
  return out;
}

// ── SAUVEGARDER INDISPOS D'UN MAR ────────────────────────────────────
function saveIndisposForDoctor(doctorId, indisposMap, year) {
  year = year || TEST_YEAR;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  /* (14/12/2026) INDISPOS FIGÉ APRÈS LA GÉNÉRATION — règle du responsable :
     INDISPOS_{Y} garde la saisie initiale des MAR, telle qu'elle était à la
     génération des gardes. Dès que GARDES_{Y} existe, plus rien n'y écrit :
     statut du jour du comité, congé long, saisie. GARDES fait foi. */
  if (ss.getSheetByName(`GARDES_${year}`)) return false;
  const sheet = ss.getSheetByName(`INDISPOS_${year}`);
  if (!sheet) return false;
  const data = sheet.getDataRange().getValues();
  const dates = reconstruireDatesHeaders(data, year); // (C3b) helper unifié
  // MARs à partir de la ligne 4 (index 3)
  for (let r = 3; r < data.length; r++) {
    if (String(data[r][0]).trim() === String(doctorId).trim()) {
      const rowValues = dates.map(date => date ? (indisposMap[date] || '') : '');
      sheet.getRange(r + 1, 2, 1, rowValues.length).setValues([rowValues]);
      return true;
    }
  }
  return false;
}

/* ── (23/08/2026) ÉCRIRE LE TEMPS PARTIEL DANS LA GRILLE DU PLANNING ──────
   GARDES_{Y} est l'onglet MAÎTRE. Un TP accordé s'y écrit, et nulle part
   ailleurs. Règles gravées :
     · on n'écrit QUE dans une case VIDE — jamais par-dessus une garde, un
       repos, une récupération, un 18h, un congé ou une formation ;
     · on n'efface QUE si la case porte exactement TP ;
     · lecture immédiatement avant écriture : entre l'affichage et le clic, un
       échange de gardes a pu remplir la case.
   Renvoie true si la grille a changé — l'appelant republie alors le planning. */
/* (LOT A · 01/09/2026) Efface la case TP d'un MAR dans INDISPOS_{Y}, et rien
   d'autre : si la case porte un autre code (vacances posées depuis par le
   comité, indisponibilité), on n'y touche pas. Silencieux si l'onglet ou la
   date n'existent pas — un retrait ne doit jamais faire échouer une pose. */
function _tpRetirerDIndispos_(annee, marId, ds) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss.getSheetByName('GARDES_' + annee)) return false;   // (14/12/2026) INDISPOS figé après la génération
    const sh = ss.getSheetByName('INDISPOS_' + annee);
    if (!sh) return false;
    const d = sh.getDataRange().getValues();
    const dates = reconstruireDatesHeaders(d, annee);
    const col = dates.indexOf(ds);
    if (col < 0) return false;
    for (let r = 3; r < d.length; r++) {
      if (String(d[r][0]).trim() !== String(marId).trim()) continue;
      if (String(d[r][col + 1] || '').trim().toUpperCase() !== 'TP') return false;
      sh.getRange(r + 1, col + 2).setValue('');
      return true;
    }
  } catch (e) { logAction('_tpRetirerDIndispos_ ' + marId + ' ' + ds + ' : ' + e.message); }
  return false;
}

// ── (RH-1) GARANTIR LES LIGNES D'UN MAR DANS LES ONGLETS ANNUELS ──────
// Un MAR créé/réactivé APRÈS l'init d'une année n'a de ligne ni dans
// INDISPOS_{Y}, ni dans GARDES_{Y}, ni dans AFFECTATIONS_{Y} → indispos
// impossibles à saisir (échec silencieux), don/échange/garde exceptionnelle
// en erreur « introuvable », affectations sautées. Ce helper ajoute les
// lignes manquantes (année active et suivantes) ; idempotent, n'écrase rien.
function ensureMarRows(marId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const id = String(marId).trim().toUpperCase();
  const created = [];
  if (!id) return created;
  const activeYear = getActiveYear();
  const years = [];
  ss.getSheets().forEach(sh => {
    const m = sh.getName().match(/^INDISPOS_(\d{4})$/);
    if (m && Number(m[1]) >= activeYear) years.push(Number(m[1]));
  });
  years.sort();
  years.forEach(y => {
    _ensureRowInSheet_(ss, `INDISPOS_${y}`, id, 4, created);      // MARs dès la ligne 4
    _ensureRowInSheet_(ss, `GARDES_${y}`, id, 4, created);        // idem (si année générée)
    _ensureRowInSheet_(ss, `AFFECTATIONS_${y}`, id, 2, created);  // MARs dès la ligne 2
  });
  return created;
}

// Ajoute une ligne [id] en bas de sheetName si l'id n'y figure pas déjà.
// firstDataRow = première ligne de données MAR (1-indexé). Copie le format
// de la dernière ligne existante (zébrures WE, bordures) pour rester lisible.
function _ensureRowInSheet_(ss, sheetName, id, firstDataRow, created) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;                                  // onglet absent → rien à faire
  const last = sheet.getLastRow();
  if (last >= firstDataRow) {
    const ids = sheet.getRange(firstDataRow, 1, last - firstDataRow + 1, 1).getValues();
    for (let i = 0; i < ids.length; i++)
      if (String(ids[i][0]).trim().toUpperCase() === id) return;  // déjà présent
  }
  const newRow = Math.max(last, firstDataRow - 1) + 1;
  if (last >= firstDataRow) {
    const nCols = sheet.getLastColumn();
    sheet.getRange(last, 1, 1, nCols).copyTo(sheet.getRange(newRow, 1, 1, nCols), {formatOnly: true});
  }
  sheet.getRange(newRow, 1).setValue(id);
  created.push(sheetName);
}

function _getVacShared(year) {
  if (_VAC_SHARED[year]) return _VAC_SHARED[year];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const gs = ss.getSheetByName('GROUPES_VAC');
  const ps = ss.getSheetByName('PERIODES_VAC');
  const is_ = ss.getSheetByName(`INDISPOS_${year}`);
  const ms = ss.getSheetByName('MEDECINS');
  _VAC_SHARED[year] = {
    groupData: gs ? gs.getDataRange().getValues() : [],
    perData:   ps ? ps.getDataRange().getValues() : [],
    indData:   is_ ? is_.getDataRange().getValues() : null,
    medData:   ms ? _medecinsRows_() : [],
    jfYear:     getJoursFeries(year),
    jfNextYear: getJoursFeries(year + 1),
  };
  return _VAC_SHARED[year];
}

/* ── ORDRE DE PASSAGE DES VACANCES — bandeau « Mes congés » ───────────────
   (13/08/2026) Répond pour DEUX années d'un coup, et c'est ce qui impose une
   fonction séparée de getVacConfig : celle-ci part de PERIODES_VAC, qui ne
   contient que les périodes de l'année de campagne, et de INDISPOS_{Y}, qui
   n'existe pas encore pour l'année suivante. L'ordre de passage, lui, ne
   dépend que de GROUPES_VAC et de l'année : il est donc calculable pour
   n'importe quelle année, même sans campagne ouverte.

   SENS DE ROTATION : à DROITE, le dernier repasse premier — pour les groupes
   entre eux comme pour les membres d'un groupe. C'est le sens de l'écran
   d'arbitrage, seul à faire foi (défaut du 30/07/2026 : le serveur tournait à
   gauche, les deux ordres ne coïncidaient qu'une année sur trois).

   NE RENVOIE QUE DES IDENTIFIANTS de MAR, jamais d'adresse ni de code. */
function getOrdreVacances(doctorId, annees) {
  const ORDRE_BASE_2026 = {
    HIVER:'CAB', PRINTEMPS:'ABC', ETE:'ABC', TOUSSAINT:'BCA', NOEL:'CAB',
  };
  const PERIODES = [
    ['Hiver','HIVER'], ['Printemps','PRINTEMPS'], ['Été','ETE'],
    ['Toussaint','TOUSSAINT'], ['Noël','NOEL'],
  ];

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const gs = ss.getSheetByName('GROUPES_VAC');
  if (!gs) return { annees: [] };
  const gd = gs.getDataRange().getValues();

  const groupes = { A: [], B: [], C: [] };
  const ordreBase = { A: {}, B: {}, C: {} };
  for (let r = 1; r < gd.length; r++) {
    const grp = String(gd[r][0]).trim();
    const id  = String(gd[r][1]).trim();
    const ord = Number(gd[r][2]);
    if (!id || !groupes[grp]) continue;
    groupes[grp].push(id);
    ordreBase[grp][id] = ord;
  }

  const out = [];
  (annees || []).forEach(function (an) {
    const offset = Number(an) - 2026;
    const ordonne = {};
    ['A','B','C'].forEach(function (g) {
      const tri = [...groupes[g]].sort((a,b) => ordreBase[g][a] - ordreBase[g][b]);
      const n = tri.length;
      const sh = n ? (((n - (offset % n)) % n) + n) % n : 0;
      ordonne[g] = [...tri.slice(sh), ...tri.slice(0, sh)];
    });

    let monGroupe = null, monRang = 0;
    ['A','B','C'].forEach(function (g) {
      const i = ordonne[g].indexOf(doctorId);
      if (i > -1) { monGroupe = g; monRang = i + 1; }
    });

    const gsh = (((3 - (offset % 3)) % 3) + 3) % 3;
    const periodes = PERIODES.map(function (p) {
      const arr = (ORDRE_BASE_2026[p[1]] || 'ABC').split('');
      return { nom: p[0], ordre: [...arr.slice(gsh), ...arr.slice(0, gsh)] };
    });

    out.push({
      annee: Number(an),
      monGroupe: monGroupe,
      monRang: monRang,
      tailleGroupe: monGroupe ? ordonne[monGroupe].length : 0,
      groupes: ordonne,
      periodes: periodes,
    });
  });
  return { annees: out };
}

function getVacConfig(doctorId, year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const _ctx = _getVacShared(year);

  const ORDRE_BASE_2026 = {
    HIVER:'CAB', PRINTEMPS:'ABC', ETE:'ABC', TOUSSAINT:'BCA', NOEL:'CAB',
  };

  function premierJourAnneePlanning(y) {
    const jan1 = new Date(y, 0, 1);
    const dow = jan1.getDay();
    const offset = dow === 1 ? 7 : dow === 0 ? 1 : 8 - dow;
    const d = new Date(y, 0, 1 + offset);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'00')}-${String(d.getDate()).padStart(2,'00')}`;
  }

  const groupData = _ctx.groupData;
  const groups = { A: [], B: [], C: [] };
  const ordre2026 = { A: {}, B: {}, C: {} };
  for (let r = 1; r < groupData.length; r++) {
    const grp = String(groupData[r][0]).trim();
    const id  = String(groupData[r][1]).trim();
    const ord = Number(groupData[r][2]);
    if (!id || !groups[grp]) continue;
    groups[grp].push(id);
    ordre2026[grp][id] = ord;
  }

  const offset = year - 2026;
  function getOrderedGroup(grp) {
    const sorted = [...groups[grp]].sort((a,b) => ordre2026[grp][a] - ordre2026[grp][b]);
    const shift = sorted.length ? (sorted.length - (offset % sorted.length)) % sorted.length : 0;  // rotation droite, cf. grpShift
    return [...sorted.slice(shift), ...sorted.slice(0, shift)];
  }
  const orderedA = getOrderedGroup('A');
  const orderedB = getOrderedGroup('B');
  const orderedC = getOrderedGroup('C');

  const perData = _ctx.perData;
  const debutAnnee = premierJourAnneePlanning(year);
  const finAnnee = premierJourAnneePlanning(year + 1);

  const indData = _ctx.indData;
  if (!indData) return { periodes: [], quotaVac: 40, totalVacDoc: 0 };

  const jan1Ind = new Date(year, 0, 1);
  const dow1Ind = jan1Ind.getDay();
  const off1Ind = dow1Ind === 1 ? 7 : dow1Ind === 0 ? 1 : 8 - dow1Ind;
  const startInd = new Date(year, 0, 1 + off1Ind, 12, 0, 0);
  const jan1NextInd = new Date(year + 1, 0, 1);
  const dow1NextInd = jan1NextInd.getDay();
  const offNextInd = dow1NextInd === 1 ? 7 : dow1NextInd === 0 ? 1 : 8 - dow1NextInd;
  const endInd = new Date(year + 1, 0, offNextInd);
  const indDates = [];
  const dtInd = new Date(startInd);
  while (dtInd <= endInd) {
    indDates.push(`${dtInd.getFullYear()}-${String(dtInd.getMonth()+1).padStart(2,'00')}-${String(dtInd.getDate()).padStart(2,'00')}`);
    dtInd.setDate(dtInd.getDate() + 1);
  }

  const vacByDoc = {};
  for (let r = 3; r < indData.length; r++) {
    const id = String(indData[r][0]).trim();
    if (!id) continue;
    vacByDoc[id] = new Set();
    indDates.forEach((date, i) => {
      const val = String(indData[r][i+1]||'').trim();
      if (val === 'VAC' || val === 'FORM') vacByDoc[id].add(date);
    });
  }

  const medData = _ctx.medData;
  let quotite = 100;
  for (let r = 1; r < medData.length; r++) {
    if (String(medData[r][0]).trim() === doctorId) {
      quotite = Number(medData[r][4]) || 100;
      break;
    }
  }
  const quotas = getQuotasConges(quotite);
  const quotaVac = quotas.vac;

  const jfYear = _ctx.jfYear;
  const jfNextYear = _ctx.jfNextYear;
  const totalVacDoc = [...(vacByDoc[doctorId] || [])].filter(date => {
    const dow = new Date(date).getDay();
    return dow !== 0 && dow !== 6 && !jfYear.has(date) && !jfNextYear.has(date);
  }).length;

  const periodes = [];
  for (let r = 1; r < perData.length; r++) {
    const nom = String(perData[r][0]).trim();
    const debutRaw = perData[r][1];
    const finRaw   = perData[r][2];
    const debut = debutRaw instanceof Date
      ? `${debutRaw.getFullYear()}-${String(debutRaw.getMonth()+1).padStart(2,'00')}-${String(debutRaw.getDate()).padStart(2,'00')}`
      : String(debutRaw).trim();
    const fin = finRaw instanceof Date
      ? `${finRaw.getFullYear()}-${String(finRaw.getMonth()+1).padStart(2,'00')}-${String(finRaw.getDate()).padStart(2,'00')}`
      : String(finRaw).trim();
    const seuil = Number(perData[r][3]);

    if (debut < debutAnnee || debut >= finAnnee) continue;

    const nomNorm = nom.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
    const base = ORDRE_BASE_2026[nomNorm] || 'ABC';
    const grpArr = base.split('');
    // ROTATION DROITE — « le dernier devient le premier » : ABC -> CAB -> BCA.
    // (30/07/2026) Le serveur tournait à GAUCHE (offset % 3) alors que staff.html et
    // admin.html tournent à DROITE : les deux ordres n'étaient identiques qu'une année
    // sur trois. Une année sur trois, le MAR désigné comme le moins prioritaire par le
    // calcul des conflits n'était PAS celui affiché au staff. Constaté en réel sur
    // l'hiver 2027. Le sens qui fait foi est celui de l'écran d'arbitrage.
    const grpShift = (3 - (offset % 3)) % 3;
    const orderedGrps = [...grpArr.slice(grpShift), ...grpArr.slice(0, grpShift)];
    const orderedList = [];
    orderedGrps.forEach(g => {
      if (g === 'A') orderedList.push(...orderedA);
      else if (g === 'B') orderedList.push(...orderedB);
      else if (g === 'C') orderedList.push(...orderedC);
    });

    const rang = orderedList.indexOf(doctorId) + 1;
    const joursBloqués = [];
    const joursDisponibles = [];
    const dt = new Date(debut + 'T12:00:00');
    const dtFin = new Date(fin + 'T12:00:00');

    while (dt <= dtFin) {
      const dateStr = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'00')}-${String(dt.getDate()).padStart(2,'00')}`;
      const _dow = dt.getDay();
      if (_dow === 0 || _dow === 6 || jfYear.has(dateStr) || jfNextYear.has(dateStr)) {
        joursDisponibles.push(dateStr); dt.setDate(dt.getDate() + 1); continue;
      }
      const marEnVacCeJour = orderedList.filter(id => vacByDoc[id]?.has(dateStr));
      const nbEnVac = marEnVacCeJour.length;
      const rangDansCeJour = marEnVacCeJour.indexOf(doctorId) + 1;

      if (rangDansCeJour > 0 && rangDansCeJour > seuil) joursBloqués.push(dateStr);
else joursDisponibles.push(dateStr);

      dt.setDate(dt.getDate() + 1);
    }

    const aBloqueAuMoinsUnJour = joursBloqués.length > 0;
    const tousBloqués = joursBloqués.length === (joursDisponibles.length + joursBloqués.length);

    periodes.push({
      nom, debut, fin, seuil, rang,
      joursBloqués, joursDisponibles,
      bloque: aBloqueAuMoinsUnJour, tousBloqués,
      marAvantNonValides: 0, marEnVac: 0, seuilAtteint: tousBloqués,
    });
  }

  return { periodes, quotaVac, quotaForm: quotas.form, quotaCtp: quotas.ctp,
           quotaIndispo: QUOTA_INDISPO, quotaIndispoWe: QUOTA_INDISPO_WE, totalVacDoc };
}

// ── R2 — Système de congés (quotas pilotés par CONFIG_CONGES) ──────────
function setupCongesConfig() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('CONFIG_CONGES');
  if (sheet) { SpreadsheetApp.getUi().alert('CONFIG_CONGES existe déjà — rien modifié.'); return; }
  sheet = ss.insertSheet('CONFIG_CONGES');
  sheet.getRange(1, 1, 1, 4).setValues([['QUOTITE', 'VAC', 'FORM', 'CTP']]).setFontWeight('bold');
  const rows = [[100,33,10,0],[90,30,9,12],[80,26,8,26],[60,20,6,62],[50,17,5,104]];
  sheet.getRange(2, 1, rows.length, 4).setValues(rows);
  sheet.setColumnWidth(1, 90); [2,3,4].forEach(c => sheet.setColumnWidth(c, 70));
  sheet.setFrozenRows(1);
  SpreadsheetApp.getUi().alert('✅ CONFIG_CONGES créé.\n\n⚠️ Chiffres à confirmer avec la DRH (surtout CTP).');
}

function _loadQuotasConges() {
  if (_quotasCache !== null) return _quotasCache;
  _quotasCache = {};
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG_CONGES');
  if (sheet) {
    const data = sheet.getDataRange().getValues();
    for (let r = 1; r < data.length; r++) {
      const q = Number(data[r][0]); if (!q) continue;
      _quotasCache[q] = { vac:Number(data[r][1])||0, form:Number(data[r][2])||0, ctp:Number(data[r][3])||0 };
    }
  }
  return _quotasCache;
}

function getQuotasConges(quotite) {
  const q = Number(quotite) || 100;
  const table = _loadQuotasConges();
  if (table[q]) return { vac:table[q].vac, form:table[q].form, ctp:q>=100?0:table[q].ctp };
  const tiers = Object.keys(table).map(Number);
  if (tiers.length) {
    const n = tiers.reduce((a,b) => Math.abs(b-q)<Math.abs(a-q)?b:a);
    return { vac:table[n].vac, form:table[n].form, ctp:q>=100?0:table[n].ctp };
  }
  return { vac:Math.round(17+16*(q-50)/50), form:Math.round(5+5*(q-50)/50), ctp:0 };
}

// ── VALIDATION VACANCES ───────────────────────────────────────────────
function getVacValidation(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const ORDRE_BASE_2026 = {
    HIVER:'CAB', PRINTEMPS:'ABC', ETE:'ABC', TOUSSAINT:'BCA', NOEL:'CAB',
  };

  function premierJourAnneePlanning(y) {
    const jan1 = new Date(y, 0, 1);
    const dow = jan1.getDay();
    const offset = dow === 1 ? 7 : dow === 0 ? 1 : 8 - dow;
    const d = new Date(y, 0, 1 + offset);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'00')}-${String(d.getDate()).padStart(2,'00')}`;
  }

  const groupSheet = ss.getSheetByName('GROUPES_VAC');
  const groupData = groupSheet.getDataRange().getValues();
  const groups = { A: [], B: [], C: [] };
  const ordre2026 = { A: {}, B: {}, C: {} };
  for (let r = 1; r < groupData.length; r++) {
    const grp = String(groupData[r][0]).trim();
    const id  = String(groupData[r][1]).trim();
    const ord = Number(groupData[r][2]);
    if (!id || !groups[grp]) continue;
    groups[grp].push(id);
    ordre2026[grp][id] = ord;
  }

  const offset = year - 2026;
  function getOrderedGroup(grp) {
    const sorted = [...groups[grp]].sort((a,b) => ordre2026[grp][a] - ordre2026[grp][b]);
    const shift = sorted.length ? (sorted.length - (offset % sorted.length)) % sorted.length : 0;  // rotation droite, cf. grpShift
    return [...sorted.slice(shift), ...sorted.slice(0, shift)];
  }
  const orderedA = getOrderedGroup('A');
  const orderedB = getOrderedGroup('B');
  const orderedC = getOrderedGroup('C');

  const perSheet = ss.getSheetByName('PERIODES_VAC');
  const perData = perSheet.getDataRange().getValues();
  const debutAnnee = premierJourAnneePlanning(year);
  const finAnnee = premierJourAnneePlanning(year + 1);

  const indSheet = ss.getSheetByName(`INDISPOS_${year}`);
  if (!indSheet) return [];

  const jan1Ind = new Date(year, 0, 1);
  const dow1Ind = jan1Ind.getDay();
  const off1Ind = dow1Ind === 1 ? 7 : dow1Ind === 0 ? 1 : 8 - dow1Ind;
  const startInd = new Date(year, 0, 1 + off1Ind, 12, 0, 0);
  const jan1NextInd = new Date(year + 1, 0, 1);
  const dow1NextInd = jan1NextInd.getDay();
  const offNextInd = dow1NextInd === 1 ? 7 : dow1NextInd === 0 ? 1 : 8 - dow1NextInd;
  const endInd = new Date(year + 1, 0, offNextInd);
  const indDates = [];
  const dtInd = new Date(startInd);
  while (dtInd <= endInd) {
    indDates.push(`${dtInd.getFullYear()}-${String(dtInd.getMonth()+1).padStart(2,'00')}-${String(dtInd.getDate()).padStart(2,'00')}`);
    dtInd.setDate(dtInd.getDate() + 1);
  }

  const indData = indSheet.getDataRange().getValues();
  const vacByDoc = {};
  for (let r = 3; r < indData.length; r++) {
    const id = String(indData[r][0]).trim();
    if (!id) continue;
    vacByDoc[id] = new Set();
    indDates.forEach((date, i) => {
      const val = String(indData[r][i+1]||'').trim();
      if (val === 'VAC' || val === 'FORM') vacByDoc[id].add(date);
    });
  }

  const medSheet = ss.getSheetByName('MEDECINS');
  const medData = _medecinsRows_();
  const nomMap = {};
  for (let r = 1; r < medData.length; r++) {
    const id = String(medData[r][COL_MED.ID]).trim();
    nomMap[id] = String(medData[r][COL_MED.NOM]).trim();
  }

  const jfYear = getJoursFeries(year);
  const jfNextYear = getJoursFeries(year + 1);

  const result = [];
  for (let r = 1; r < perData.length; r++) {
    const nom = String(perData[r][0]).trim();
    const debutRaw = perData[r][1];
    const finRaw   = perData[r][2];
    const debut = debutRaw instanceof Date
      ? `${debutRaw.getFullYear()}-${String(debutRaw.getMonth()+1).padStart(2,'00')}-${String(debutRaw.getDate()).padStart(2,'00')}`
      : String(debutRaw).trim();
    const fin = finRaw instanceof Date
      ? `${finRaw.getFullYear()}-${String(finRaw.getMonth()+1).padStart(2,'00')}-${String(finRaw.getDate()).padStart(2,'00')}`
      : String(finRaw).trim();
    const seuil = Number(perData[r][3]);

    if (debut < debutAnnee || debut >= finAnnee) continue;

    const nomNorm = nom.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
    const base = ORDRE_BASE_2026[nomNorm] || 'ABC';
    const grpArr = base.split('');
    // ROTATION DROITE — « le dernier devient le premier » : ABC -> CAB -> BCA.
    // (30/07/2026) Le serveur tournait à GAUCHE (offset % 3) alors que staff.html et
    // admin.html tournent à DROITE : les deux ordres n'étaient identiques qu'une année
    // sur trois. Une année sur trois, le MAR désigné comme le moins prioritaire par le
    // calcul des conflits n'était PAS celui affiché au staff. Constaté en réel sur
    // l'hiver 2027. Le sens qui fait foi est celui de l'écran d'arbitrage.
    const grpShift = (3 - (offset % 3)) % 3;
    const orderedGrps = [...grpArr.slice(grpShift), ...grpArr.slice(0, grpShift)];
    const orderedList = [];
    orderedGrps.forEach(g => {
      if (g === 'A') orderedList.push(...orderedA);
      else if (g === 'B') orderedList.push(...orderedB);
      else if (g === 'C') orderedList.push(...orderedC);
    });

    const mars = orderedList.map((id, idx) => {
      const rang = idx + 1;
      const joursVac = [...(vacByDoc[id] || [])].filter(d => d >= debut && d <= fin);
      const joursOuvres = joursVac.filter(d => {
        const dow = new Date(d).getDay();
        return dow !== 0 && dow !== 6 && !jfYear.has(d) && !jfNextYear.has(d);
      });

      let joursValides = 0, joursRefuses = 0;
      joursOuvres.forEach(date => {
        const marEnVacCeJour = orderedList.filter(mid => vacByDoc[mid]?.has(date));
        const rangCeJour = marEnVacCeJour.indexOf(id) + 1;
        if (rangCeJour > 0 && rangCeJour <= seuil) joursValides++;
        else if (rangCeJour > seuil) joursRefuses++;
      });

      let statut;
      if (joursOuvres.length === 0) statut = 'AUCUN';
      else if (joursRefuses === 0) statut = 'VALIDE';
      else if (joursValides === 0) statut = 'REFUSE';
      else statut = 'PARTIEL';

      return {id, nom:nomMap[id]||id, rang,
        joursVac:joursVac.length, joursOuvres:joursOuvres.length,
        joursValides, joursRefuses, statut};
    });

    result.push({ nom, debut, fin, seuil, mars });
  }

  return result;
}

/* ═══ ACTIONS DU ROUTEUR (15/09/2026, chantier 9 — étape 2) ═══
   Chaque bloc « if (action === …) » de _routeRequete_ est devenu une fonction
   _act_<nom>(R), corps mot pour mot, R = { e, payload, action, code, user }.
   Le contrôle de rôle reste dans le corps, là où il était ; la table ACTIONS
   (Indispos.gs) le déclare aussi, et le banc vérifie que les deux disent la
   même chose. */

/* ── action "getIndispos" ── */
function _act_getIndispos(R) {
  const { e, payload, action, code, user } = R;
  const targetId = user.role === 'admin' ? payload.doctorId : user.id;
  return ContentService.createTextOutput(JSON.stringify({
    success: true, indispos: getIndisposForDoctor(targetId, getIndisposYear())
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "saveIndispos" ── */
function _act_saveIndispos(R) {
  const { e, payload, action, code, user } = R;
  const targetId = user.role === 'admin' ? payload.doctorId : user.id;
  /* (POSE TP · 22/08/2026) DEUX CIRCUITS, DEUX ANNÉES — récit : docs/JOURNAL-Planning-Med.md §123 */
  /* (25/11/2026) POSE LIBRE DES VACANCES — même porte que les TP, même phase
     (une année générée), même choix d'année. Le MAR pour lui-même ; le comité
     peut le faire pour un MAR (doctorId), sous les mêmes règles. */
  if (payload.vac === true) {
    const phV = _phaseTp_();
    if (!phV.actif) return _error('La pose des vacances n\'est pas ouverte : aucune année générée.');
    const anneeV = Number(payload.year) || phV.annee;
    if (phV.annees.indexOf(anneeV) === -1) {
      return _error('L\'année ' + anneeV + ' n\'est pas ouverte à la pose (ouvertes : ' + phV.annees.join(', ') + ').');
    }
    return ContentService.createTextOutput(JSON.stringify(
      _poserVac_(user, targetId, payload.vacances, anneeV, payload.connus, payload.confirmesRea1)
    )).setMimeType(ContentService.MimeType.JSON);
  }
  if (payload.tp === true) {
    const ph = _phaseTp_();
    if (!ph.actif) return _error('La pose des jours de temps partiel n\'est pas ouverte : aucune année générée.');
    /* (LOT 5) Deux années peuvent être ouvertes à la fois (fin 2027 :
       le reliquat 2027 ET 2028). L'écran dit laquelle il montre ; toute
       autre valeur est refusée — jamais de repli silencieux d'année. */
    const anneeTp = Number(payload.year) || ph.annee;
    if (ph.annees.indexOf(anneeTp) === -1) {
      return _error('L\'année ' + anneeTp + ' n\'est pas ouverte à la pose (ouvertes : ' + ph.annees.join(', ') + ').');
    }
    return ContentService.createTextOutput(JSON.stringify(
      _poserTp_(user, targetId, payload.indispos, anneeTp, payload.connus, payload.confirmesRea1)
    )).setMimeType(ContentService.MimeType.JSON);
  }
  if (user.role !== 'admin' && !_indisposOuverte_()) {
    return _error('La campagne de saisie est fermée : indisponibilités et souhaits ne peuvent plus être enregistrés.');
  }
  /* (25/12/2026) Les vacances d'abord : rien ne se saisit avant la fin du staff. */
  if (user.role !== 'admin' && !_indisposFigees_() && !_staffVacancesFait_(getIndisposYear())) {
    return _error('La saisie ouvrira après le staff vacances : les vacances sont attribuées d\'abord.');
  }
  if (user.role !== 'admin' && _saisieClose_()) {
    return _error('La saisie est close depuis le ' + _libelleFinSaisie_(_finSaisieIndispos_())
      + ' à minuit : indisponibilités et souhaits ne peuvent plus être modifiés. Contactez le comité.');
  }
  const anneeInd = getIndisposYear();
  /* (14/12/2026) INDISPOS figé après la génération : la saisie de campagne
     ne s'enregistre plus, même pour le comité. Les absences se changent dans
     le planning (pose des vacances, des TP, statut du jour). */
  if (SpreadsheetApp.getActiveSpreadsheet().getSheetByName(`GARDES_${anneeInd}`)) {
    return _error(`Les gardes ${anneeInd} sont générées : les indisponibilités sont figées. Les absences se modifient dans le planning.`);
  }
  /* (LOT A · 01/09/2026) LE TEMPS PARTIEL REVIENT DANS LA CAMPAGNE — récit : docs/JOURNAL-Planning-Med.md §124 */
  const existantC = getIndisposForDoctor(targetId, anneeInd);
  const envoyeC = {}, tpRefuses = [];
  const quotaTpC = _quotaTpDe_(targetId, anneeInd);   // (31/12/2026) au prorata si la quotité change dans l'année
  const tpDepuisC = _tpDepuisDe_(targetId);
  const sansTpProfil = _tpFixeDe_(targetId) || quotaTpC <= 0;
  const jfC = getJoursFeries(anneeInd);
  let nbTpC = 0;
  const staffFaitC = _staffVacancesFait_(anneeInd);   // (09/12/2026) les vacances d'abord — voir _staffVacancesFait_
  let presC = null;                                   // l'effectif n'est lu que si un TP nouveau le demande
  /* (11/09/2026) QUOTA D'INDISPONIBILITÉS — récit : docs/JOURNAL-Planning-Med.md §125 */
  const indRefuses = [];
  let nbIndC = 0, nbIndWeC = 0;
  /* (05/10/2026) Sous-quota compté en WEEK-ENDS : la clé d'un week-end est son
     samedi. Un vendredi ou un dimanche d'un week-end déjà touché ne consomme rien
     de plus (mais compte toujours un jour dans QUOTA_INDISPO). L'écran couple le
     vendredi au dimanche (même binôme de garde) : un vendredi n'arrive donc
     jamais seul, et le compter ici ferme seulement la porte à un envoi qui
     contournerait l'écran. */
  const weVusC = {};
  /* (08/12/2026) L'ÉCRAN PEUT ÊTRE EN RETARD — même protection que la pose des TP et des vacances
     (_poseInconnu_, temps_partiel.gs). L'écran de campagne s'ouvre sur la copie rapide et envoie la
     photo complète de ses jours : « absent de la photo = retiré ». Rouvert dans les minutes qui
     suivent un enregistrement, il ignorait les jours saisis juste avant — et le suivant les effaçait
     sans un mot. Désormais l'écran envoie aussi `connus`, les jours qu'il affichait à l'ouverture.
     Un jour du MAR présent en base, absent de la photo ET inconnu de l'écran, est CONSERVÉ : il est
     remis dans l'envoi, EN TÊTE, pour compter dans les quotas avant les nouveaux jours. Les cases
     du comité et les demi-journées ne sont pas concernées (la fusion les garde déjà). Le comité
     écrit par un autre circuit : rien ne change pour lui. `connus` absent (page d'avant) : comme avant. */
  const envoiC = {}, conservesC = [];
  if (user.role !== 'admin' && Array.isArray(payload.connus)) {
    const inconnuC = _poseInconnu_(payload.connus);
    Object.keys(existantC || {}).sort().forEach(function (ds) {
      const vE = String(existantC[ds] || '').trim(), vU = vE.toUpperCase();
      if (!vE || CODES_COMITE.has(vU) || CODES_DEMI_VAC.has(vU)) return;
      if ((payload.indispos || {})[ds] !== undefined || !inconnuC(ds)) return;
      envoiC[ds] = vE; conservesC.push(ds);
    });
  }
  Object.keys(payload.indispos || {}).forEach(function (ds) { envoiC[ds] = payload.indispos[ds]; });
  Object.keys(envoiC).forEach(function (ds) {
    const v = String(envoiC[ds] || '').trim().toUpperCase();
    if (v === 'INDISPO' && user.role !== 'admin') {
      if (nbIndC >= QUOTA_INDISPO) { indRefuses.push(ds); return; }
      const _dowI = new Date(ds + 'T12:00:00').getDay();
      if (_dowI === 0 || _dowI === 5 || _dowI === 6) {
        const _sam = new Date(ds + 'T12:00:00');
        _sam.setDate(_sam.getDate() + (_dowI === 5 ? 1 : _dowI === 0 ? -1 : 0));
        const _cleWe = _sam.getFullYear() + '-' + String(_sam.getMonth() + 1).padStart(2, '0') + '-' + String(_sam.getDate()).padStart(2, '0');
        if (!weVusC[_cleWe]) {
          if (nbIndWeC >= QUOTA_INDISPO_WE) { indRefuses.push(ds + ' (week-end)'); return; }
          weVusC[_cleWe] = true; nbIndWeC++;
        }
      }
      nbIndC++; envoyeC[ds] = envoiC[ds]; return;
    }
    if (v !== 'TP' && v !== 'TPA') { envoyeC[ds] = envoiC[ds]; return; }
    /* TPA n'a pas de sens dans la campagne : il n'y a pas encore de
       planning, donc rien à mettre « sous réserve ». Tout devient TP. */
    if (sansTpProfil) { tpRefuses.push(ds + ' (profil sans jours de temps partiel)'); return; }
    const dow = new Date(ds + 'T12:00:00').getDay();
    if (dow === 0 || dow === 6 || jfC.has(ds)) { tpRefuses.push(ds + ' (jour non travaillé)'); return; }
    if (tpDepuisC && ds < tpDepuisC) { tpRefuses.push(ds + ' (encore à temps plein ce jour-là)'); return; }   // (31/12/2026)
    if (nbTpC >= quotaTpC) { tpRefuses.push(ds + ' (quota de ' + quotaTpC + ' atteint)'); return; }
    /* (09/12/2026) Un TP déjà en base reste ; un TP NOUVEAU attend le staff et un jour vert. */
    if (String((existantC || {})[ds] || '').trim().toUpperCase() !== 'TP') {
      if (!staffFaitC) { tpRefuses.push(ds + ' (le staff vacances n\'a pas encore eu lieu)'); return; }
      if (!presC) presC = _presenceCampagne_(anneeInd);
      const resteC = presC.de(ds) - 1;
      if (resteC < presC.confort) { tpRefuses.push(ds + ' (il resterait ' + resteC + ' présents, moins de ' + presC.confort + ')'); return; }
    }
    nbTpC++; envoyeC[ds] = 'TP';
  });
  if (tpRefuses.length) logAction('saveIndispos ' + targetId + ' (' + anneeInd + ') : ' +
    tpRefuses.length + ' TP refusés — ' + tpRefuses.slice(0, 20).join(', '));
  if (indRefuses.length) logAction('saveIndispos ' + targetId + ' (' + anneeInd + ') : ' +
    indRefuses.length + ' indispo(s) refusée(s), quota de ' + QUOTA_INDISPO +
    ' atteint — ' + indRefuses.slice(0, 20).join(', '));
  if (conservesC.length) logAction('saveIndispos ' + targetId + ' (' + anneeInd + ') : ' +
    conservesC.length + ' jour(s) inconnu(s) de l\'écran conservé(s) — ' + conservesC.slice(0, 20).join(', '));
  // Fusion par proprietaire de code — voir _fusionIndispos_.
  // NE PAS remonter cette logique dans saveIndisposForDoctor : ce helper
  // sert aussi a l'absence longue, qui doit continuer a poser une ligne
  // complete. La regle de propriete n'a de sens qu'ici, ou l'on connait
  // le role de l'appelant.
  const fusion = _fusionIndispos_(existantC, envoyeC, user.role === 'admin');
  const enregistre = saveIndisposForDoctor(targetId, fusion, anneeInd);
  /* (30/11/2026) Une ligne dans TRACES par enregistrement réussi : le récap du
     lundi (diagnostic.gs, recapSemaine) compte les indispos de la semaine. Jamais
     bloquant : historiser_ avale ses propres erreurs. */
  if (enregistre && typeof historiser_ === 'function') {
    try { historiser_([{ annee: anneeInd, quoi: 'indispos enregistrées', mar: targetId,
                         par: user.role === 'admin' ? 'comité (' + user.id + ')' : String(targetId) }]); } catch (e) {}
  }
  /* (08/12/2026) La réponse dit ce qui est réellement en base : l'écran s'y recale (jours conservés,
     jours refusés par un quota). Avant, elle ne disait que « réussi ». */
  return ContentService.createTextOutput(JSON.stringify({
    success: enregistre, indispos: enregistre ? fusion : undefined,
    conserves: conservesC, refuses: indRefuses.concat(tpRefuses)
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "saveIndisposBatch" ── */
// ── STAFF VACANCES : ENREGISTREMENT DE TOUS LES MARs EN UN APPEL ──
// « Valider et verrouiller » appelait saveIndispos une fois PAR MAR :
// 23 allers-retours serialises par Apps Script, ~3 min en reel, au point
// de passer pour un plantage. Ici : 1 aller-retour, 1 lecture d'onglet,
// 1 ecriture de bloc. Meme regle de fusion que saveIndispos (le comite
// ne remplace que les VAC/FORM et ne touche pas aux saisies des MARs).
function _act_saveIndisposBatch(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const anneeB = getIndisposYear();
  const ssB = SpreadsheetApp.getActiveSpreadsheet();
  const shB = ssB.getSheetByName(`INDISPOS_${anneeB}`);
  if (!shB) return _error(`INDISPOS_${anneeB} introuvable`);
  /* (09/12/2026) LE STAFF SE FERME QUAND LES GARDES SONT GÉNÉRÉES. Une fois
     GARDES_{Y} créé, GARDES fait foi et INDISPOS ne doit plus bouger (règle du
     24/11/2026). Or staff.html s'ouvre à toute date par son adresse : un
     « Valider et verrouiller » hors saison réécrivait les VAC/FORM d'une
     feuille figée. La page se met en consultation seule ; ce refus est le
     second rideau, pour une page restée ouverte ou d'avant la mise à jour. */
  if (ssB.getSheetByName(`GARDES_${anneeB}`)) {
    return _error(`Les gardes ${anneeB} sont générées : le staff vacances est fermé. Les absences se modifient dans le planning.`);
  }
  const dataB = shB.getDataRange().getValues();
  const datesB = reconstruireDatesHeaders(dataB, anneeB);
  const envoi = payload.indispos || {};
  const connus = (payload.connus && typeof payload.connus === 'object') ? payload.connus : null;   // (09/12/2026) photo de la page — voir plus bas
  const inconnus = [];
  let touches = 0, conserves = 0;
  // matrice complete relue depuis l'onglet : les lignes non visees
  // sont reecrites a l'identique, jamais perdues.
  const bloc = [];
  for (let r = 3; r < dataB.length; r++) {
    bloc.push(datesB.map((d, i) => d ? String(dataB[r][i + 1] || '').trim() : ''));
  }
  Object.keys(envoi).forEach(function (marId) {
    const id = String(marId).trim();
    let ligne = -1;
    for (let r = 3; r < dataB.length; r++) {
      if (String(dataB[r][0]).trim() === id) { ligne = r - 3; break; }
    }
    if (ligne < 0) { inconnus.push(id); return; }
    const existant = {};
    datesB.forEach(function (d, i) { if (d && bloc[ligne][i]) existant[d] = bloc[ligne][i]; });
    /* (09/12/2026) DEUX MEMBRES DU COMITÉ SUR LE STAFF — la page envoie la grille
       ENTIÈRE telle qu'elle l'a chargée, et pour les codes du comité une date
       absente vaut retrait. Celui qui validait en second effaçait donc, sans
       message, les VAC/FORM que le premier venait d'enregistrer (et remettait
       celles qu'il venait de retirer). Remède, le même que la campagne du 08/12 :
       la page joint `connus`, la photo de ce qu'elle a chargé. Seules les cases
       que CET écran a changées (envoi ≠ photo) s'appliquent, par-dessus ce que
       l'onglet contient MAINTENANT. Sans photo (page d'avant) : comportement
       d'origine, inchangé. */
    let envoiMar = envoi[marId] || {};
    if (connus) {
      const photo = connus[marId] || {};
      const eff = {};
      Object.keys(existant).forEach(function (d) {
        if (CODES_COMITE.has(String(existant[d] || '').trim().toUpperCase())) eff[d] = existant[d];
      });
      const jours = {};
      Object.keys(photo).forEach(function (d) { jours[d] = 1; });
      Object.keys(envoiMar).forEach(function (d) { jours[d] = 1; });
      Object.keys(jours).forEach(function (d) {
        const avant = String(photo[d] || '').trim(), apres = String(envoiMar[d] || '').trim();
        if (avant === apres) return;                 // case non touchée sur cet écran : l'onglet fait foi
        if (apres) eff[d] = apres; else delete eff[d];
      });
      datesB.forEach(function (d) {                  // ce que l'onglet a reçu d'un autre entre-temps
        if (!d) return;
        if (String(eff[d] || '').trim() !== String(envoiMar[d] || '').trim()) conserves++;
      });
      envoiMar = eff;
    }
    const fusion = _fusionIndispos_(existant, envoiMar, true);  // true = comite
    bloc[ligne] = datesB.map(d => d ? (fusion[d] || '') : '');
    touches++;
  });
  if (bloc.length) shB.getRange(4, 2, bloc.length, datesB.length).setValues(bloc);
  // (27/11/2026) Janvier N+1 (hors grille) : en attente dans JANVIER_SUIVANT, compté sur N.
  const janvierSuivant = _janvierSuivantDuComite_(anneeB, envoi, new Set(datesB.filter(Boolean)), 'comité (' + ((user && user.id) || 'admin') + ')');
  if (janvierSuivant) { try { _tpRepublier_(anneeB); } catch (e) {} }
  logAction(`saveIndisposBatch : ${touches} MAR(s) enregistre(s)` +
            (janvierSuivant ? ` — ${janvierSuivant} jour(s) de janvier ${anneeB + 1}` : '') +
            (inconnus.length ? ` — introuvables : ${inconnus.join(', ')}` : '') +
            (conserves ? ` — ${conserves} case(s) changée(s) ailleurs entre-temps, conservée(s)` : ''));
  return ContentService.createTextOutput(JSON.stringify({
    success: true, saved: touches, inconnus: inconnus, janvierSuivant: janvierSuivant, conserves: conserves
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getAllIndispos" ── */
function _act_getAllIndispos(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const indYear = Number(payload.year) || getIndisposYear();
  const sheet = ss.getSheetByName(`INDISPOS_${indYear}`);
  if (!sheet) return _error(`INDISPOS_${indYear} introuvable`);
  const data = sheet.getDataRange().getValues();
  const dates = reconstruireDatesHeaders(data, indYear); // (C3b) helper unifié
  const result = {};
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (!id) continue;
    result[id] = {};
    dates.forEach((date, i) => {
      if (!date) return;
      const val = String(data[r][i+1]||'').trim();
      if (val) result[id][date] = val;
    });
  }
  return ContentService.createTextOutput(JSON.stringify({
    success: true, data: result, year: indYear
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getJoursFeries" ── */
function _act_getJoursFeries(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const fYear = Number(payload.year) || TEST_YEAR;
  const jf = [...getJoursFeries(fYear), ...getJoursFeries(fYear + 1)];
  return ContentService.createTextOutput(JSON.stringify({success:true, joursFeries: jf, year: fYear}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getOrdreVacances" ── */
/* (13/08/2026) Bandeau « mon ordre de passage » de la vue Mes congés — récit : docs/JOURNAL-Planning-Med.md §126 */
function _act_getOrdreVacances(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'mar') return _deny();
  const _now = new Date();
  const _an = _now.getFullYear();
  const res = getOrdreVacances(user.id, [_an, _an + 1, _an + 2]);   // (25/11/2026) + y+2 : rang au prochain staff (récapitulatif)
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    annees: res.annees,
    anneePrincipale: (_now.getMonth() + 1) >= 9 ? _an + 1 : _an,
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getVacConfig" ── */
function _act_getVacConfig(R) {
  const { e, payload, action, code, user } = R;
  const indYear = getIndisposYear();
  const cfg = getVacConfig(user.id, indYear);
  const jf = getJoursFeries(indYear);
  const jfNext = getJoursFeries(indYear + 1);
  const _f = getMedecinFlags();
  const tpFixe = _f.rythme2sur2.has(user.id) || !!_f.tpJoursFixes[user.id];
  /* (25/08/2026) `genere` — récit : docs/JOURNAL-Planning-Med.md §127 */
  const _dejaGenere = _indisposFigees_();   // (26/08) source unique — partagée avec la clé acces
  /* (09/12/2026) L'effectif n'est lu que pour celui qui a des TP à poser, staff tenu, année non générée. */
  const _staffFaitCfg = _staffVacancesFait_(indYear);
  let _tpCampagneCfg = null;
  if (_staffFaitCfg && !_dejaGenere && cfg.quotaCtp > 0 && !tpFixe) {
    try {
      const pc = _presenceCampagne_(indYear), pres = {};
      pc.datesValides.forEach(function (ds) {
        const dw = new Date(ds + 'T12:00:00').getDay();
        if (dw === 0 || dw === 6 || jf.has(ds)) return;
        pres[ds] = pc.de(ds);
      });
      _tpCampagneCfg = { confort: pc.confort, presents: pres };
    } catch (e) { _tpCampagneCfg = null; }
  }
  return ContentService.createTextOutput(JSON.stringify({
    success: true, periodes: cfg.periodes, quotaVac: cfg.quotaVac,
    quotaForm: cfg.quotaForm, quotaCtp: cfg.quotaCtp, tpFixe: tpFixe,
    /* (13/09/2026) LES DEUX PLAFONDS D'INDISPONIBILITÉS — récit : docs/JOURNAL-Planning-Med.md §128 */
    quotaIndispo: QUOTA_INDISPO, quotaIndispoWe: QUOTA_INDISPO_WE,
    totalVacDoc: cfg.totalVacDoc, joursFeries: [...jf, ...jfNext],
    /* (27/11/2026) Reliquat de l'année précédente : au staff, les vacances de
       janvier sont prises d'abord dessus (même règle que la pose libre). */
    reliquatVac: reliquatVacDe_(user.id, indYear),
    genere: _dejaGenere, anneeCampagne: indYear,
    /* (11/10/2026) date limite de saisie (AAAA-MM-JJ, ou null) et son état */
    finSaisie: _finSaisieIndispos_(), saisieClose: _saisieClose_(),
    /* (09/12/2026) Temps partiels de campagne : ouverts après le staff, sur les jours verts. */
    staffVacancesFait: _staffFaitCfg, tpCampagne: _tpCampagneCfg,
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getVacValidation" ── */
function _act_getVacValidation(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  return ContentService.createTextOutput(JSON.stringify({
    success: true, data: getVacValidation(getIndisposYear())
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getVacancesConfig" ── */
function _act_getVacancesConfig(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const perSheet = ss.getSheetByName('PERIODES_VAC');
  let periodes = [];
  if (perSheet) {
    const perData = perSheet.getDataRange().getValues();
    for (let r = 1; r < perData.length; r++) {
      const nom = String(perData[r][0]).trim();
      if (!nom) continue;
      const debutRaw = perData[r][1], finRaw = perData[r][2];
      const debut = debutRaw instanceof Date
        ? `${debutRaw.getFullYear()}-${String(debutRaw.getMonth()+1).padStart(2,'00')}-${String(debutRaw.getDate()).padStart(2,'00')}`
        : String(debutRaw).trim();
      const fin = finRaw instanceof Date
        ? `${finRaw.getFullYear()}-${String(finRaw.getMonth()+1).padStart(2,'00')}-${String(finRaw.getDate()).padStart(2,'00')}`
        : String(finRaw).trim();
      periodes.push({nom, debut, fin, seuil:Number(perData[r][3])||8});
    }
  }
  // Année visée (wizard) : ne garder que ses périodes ; si aucune, proposer (API Nice + filet)
  const wizYear = Number(payload.year) || 0;
  if (wizYear) {
    const pourAnnee = periodes.filter(function(p){ return String(p.debut).startsWith(String(wizYear)); });
    periodes = pourAnnee.length ? pourAnnee : proposerVacances(wizYear);
  }
  const groupSheet = ss.getSheetByName('GROUPES_VAC');
  const groupes = {A:[],B:[],C:[]};
  if (groupSheet) {
    const groupData = groupSheet.getDataRange().getValues();
    const tempGroups = {A:[],B:[],C:[]};
    for (let r = 1; r < groupData.length; r++) {
      const grp = String(groupData[r][0]).trim(), id = String(groupData[r][1]).trim();
      const ord = Number(groupData[r][2])||0;
      if (!id||!tempGroups[grp]) continue;
      tempGroups[grp].push({id, ordre:ord});
    }
    ['A','B','C'].forEach(g => {
      groupes[g] = tempGroups[g].sort((a,b)=>a.ordre-b.ordre).map(m=>({id:m.id}));
    });
  }
  /* (14/09/2026 — chantier 11) LES QUOTAS VOYAGENT AVEC LA CONFIG. staff.html
     portait une copie figée de CONFIG_CONGES et s'est trouvé faux quatre fois
     (33 jours affichés pour 37). Le client affiche, le serveur calcule :
     la table est servie ici, telle que le serveur la lit (_loadQuotasConges). */
  // (27/11/2026) les reliquats de l'année précédente voyagent aussi (onglet Récap du comité)
  /* (09/12/2026) Deux champs pour le staff : les seuils de présence du portail
     (onglet SEUILS) pour colorer les jours hors périodes scolaires, et l'état
     « gardes générées » de l'année des indisponibilités, qui ferme le staff. */
  const anneeStaff = getIndisposYear();
  return ContentService.createTextOutput(JSON.stringify({success:true, periodes, groupes, quotasConges:_loadQuotasConges(), reliquats:reliquatsCampagne_(), janvierSuivant:janvierSuivantCampagne_(),
      seuilsPresence:seuilsPresence_(), anneeIndispos:anneeStaff, staffFerme:!!ss.getSheetByName(`GARDES_${anneeStaff}`)}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "savePeriodes" ── */
function _act_savePeriodes(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const periodes = payload.periodes;
  if (!Array.isArray(periodes)) return _error('Données invalides');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('PERIODES_VAC');
  if (!sheet) {
    sheet = ss.insertSheet('PERIODES_VAC');
    sheet.getRange(1,1,1,4).setValues([['NOM','DEBUT','FIN','SEUIL']]);
    sheet.getRange(1,1,1,4).setFontWeight('bold');
  }
  // (30/07/2026) L'onglet porte les periodes de TOUTES les annees (getVacancesConfig
  // filtre par l'annee de DEBUT). L'ancienne version rasait la table entiere : preparer
  // 2028 effacait les periodes de 2027. On ne remplace desormais que l'annee visee,
  // reconnue a l'annee de sa date de debut, exactement comme a la lecture.
  const anneeCible = String(Number(payload.year) || '');
  const _an = v => (v instanceof Date)
    ? String(v.getFullYear())
    : String(v || '').trim().slice(0, 4);
  const conservees = [];
  const ancien = sheet.getDataRange().getValues();
  for (let r = 1; r < ancien.length; r++) {
    const nom = String(ancien[r][0]).trim();
    if (!nom) continue;
    if (anneeCible && _an(ancien[r][1]) === anneeCible) continue;   // remplacee
    conservees.push([ancien[r][0], ancien[r][1], ancien[r][2], Number(ancien[r][3]) || 8]);
  }
  const nouvelles = periodes.map(p => [p.nom, p.debut, p.fin, Number(p.seuil) || 8]);
  // Filet : sans annee ciblee, on refuse de vider une table pleine.
  if (!anneeCible && !nouvelles.length && ancien.length > 1) {
    return _error('Refus : aucune période fournie, la table ne sera pas vidée');
  }
  const finales = anneeCible ? conservees.concat(nouvelles) : nouvelles;
  if (sheet.getLastRow() > 1) sheet.deleteRows(2, sheet.getLastRow() - 1);
  if (finales.length > 0) sheet.getRange(2, 1, finales.length, 4).setValues(finales);
  logAction(`savePeriodes${anneeCible ? ' ' + anneeCible : ''} : ${nouvelles.length} période(s) écrite(s), ${conservees.length} conservée(s)`);
  return ContentService.createTextOutput(JSON.stringify({success:true}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "saveGroupes" ── */
function _act_saveGroupes(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const groupes = payload.groupes;
  if (!groupes) return _error('Données invalides');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('GROUPES_VAC');
  if (!sheet) {
    sheet = ss.insertSheet('GROUPES_VAC');
    sheet.getRange(1,1,1,3).setValues([['GROUPE','MEDECIN_ID','ORDRE']]);
    sheet.getRange(1,1,1,3).setFontWeight('bold');
  }
  const rows = [];
  ['A','B','C'].forEach(grp => {
    (groupes[grp]||[]).forEach((mar, idx) => rows.push([grp, mar.id, idx+1]));
  });
  // (30/07/2026) Filet : un payload vide effacait GROUPES_VAC en silence, et le
  // wizard affichait « ✓ Groupes sauvegardes ». Cas reel : lecture initiale ratee,
  // wizGroupes reste {A:[],B:[],C:[]}. On refuse plutot que d'ecraser.
  if (!rows.length && sheet.getLastRow() > 1) {
    logAction('saveGroupes REFUSE : payload vide sur une table pleine');
    return _error('Refus : aucun groupe fourni, GROUPES_VAC ne sera pas vidé');
  }
  if (sheet.getLastRow() > 1) sheet.deleteRows(2, sheet.getLastRow() - 1);
  if (rows.length > 0) sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  return ContentService.createTextOutput(JSON.stringify({success:true}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getConflitsAll" ── */
function _act_getConflitsAll(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const year = Number(payload.year) || TEST_YEAR;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const medSheet = ss.getSheetByName('MEDECINS');
  if (!medSheet) return _error('Onglet MEDECINS introuvable');
  const medData = _medecinsRows_();
  const actifs = [];
  for (let r = 1; r < medData.length; r++) {
    const id = String(medData[r][COL_MED.ID]).trim();
    const actif = String(medData[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O';
    const email = String(medData[r][COL_MED.EMAIL]).trim();
    if (id && actif) actifs.push({id, nom: String(medData[r][COL_MED.NOM]).trim(), email});
  }
  const conflits = [];
  actifs.forEach(mar => {
    const cfg = getVacConfig(mar.id, year);
    const periodesConflits = [];
    cfg.periodes.forEach(p => {
      if (p.joursBloqués && p.joursBloqués.length > 0) {
        periodesConflits.push({
          periode: p.nom,
          debut: p.debut,
          fin: p.fin,
          joursBloqués: p.joursBloqués,
          joursDisponibles: p.joursDisponibles,
        });
      }
    });
    if (periodesConflits.length > 0) {
      conflits.push({
        id: mar.id,
        nom: mar.nom,
        email: mar.email,
        periodesConflits,
      });
    }
  });
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    conflits,
    total: actifs.length,
    nbConflits: conflits.length,
    nbResolus: actifs.length - conflits.length,
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── (09/11/2026) PIÈCE JOINTE DU MAIL « VOS GARDES » : L'ANNÉE DU MAR EN UNE PAGE ──
   Demandé par le responsable : le récapitulatif annuel du MAR, sur le modèle de
   la « fiche récap » (tuiles + calendrier des 12 mois), limité à ce que le
   logiciel a posé ou attribué : vacances, formation, temps partiel, gardes et
   18 h. Ni indisponibilités, ni souhaits. Fériés : liseré rouge, même sur une
   case colorée (code habituel du responsable).
   Le PDF est produit par la conversion HTML → PDF de Google, qui ne connaît ni
   flex ni grid : TABLEAUX ET COULEURS SEULEMENT. `codeDu` = codes de la ligne du
   MAR dans GARDES_{year} ({'2027-03-08':'G', …}). Fonction pure, testée au banc. */
function _htmlRecapMar_(nom, year, codeDu, isF) {
  /* (10/11/2026) RENDU « DOCUMENT GOOGLE ». Le PDF ne passe plus par le
     convertisseur HTML direct, qui jetait tous les fonds de couleur (constat sur
     les mails du 10/11 : calendrier tout blanc). Il passe par un document Google
     temporaire (voir _pdfRecapMar_), qui garde les fonds des CASES DE TABLEAU,
     mais pas ceux des blocs ni des pastilles. D'où : tout fond coloré est une
     case de tableau (bandeau, tuiles, légende), avec bgcolor ET background-color,
     et toute case de mise en page porte border:none (sinon : bordure noire). */
  /* (28/11/2026) UN SEUL CODE COULEUR DANS TOUT LE PORTAIL : mêmes couleurs que les
     écrans (partage/theme.css). Réa bleu, Mater-Bloc rouge, 18 h orange, vacances
     bleu pâle, temps partiel violet, formation jaune. Deux écarts voulus, propres au
     papier : le repos de garde est un gris plus soutenu (le gris de l'écran est
     ici le fond des week-ends) et la demi-journée de vacances un bleu plus pâle
     (une case de tableau ne se coupe pas en deux). */
  const COUL = { G:['#1d6fb8','#ffffff'], G2:['#be123c','#ffffff'], '18':['#c2560c','#ffffff'], RG:['#e2e8f0','#475569'],
                 V:['#dbeafe','#1d4ed8'], VA:['#eff6ff','#1d4ed8'], VM:['#eff6ff','#1d4ed8'], F:['#fef9c3','#854d0e'],
                 TP:['#f3e8ff','#6d28d9'], CL:['#cbd5e1','#334155'] };
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const ouvre = ds => { const w = new Date(ds + 'T12:00:00').getDay(); return w >= 1 && w <= 5 && !isF(ds); };
  const SANS = 'border:none;';
  const fond = c => ' bgcolor="' + c + '" style="background-color:' + c + ';';
  let nG = 0, nG2 = 0, n18 = 0, vac = 0, form = 0, tp = 0;
  Object.keys(codeDu).forEach(ds => {
    const c = codeDu[ds];
    if (c === 'G') nG++; else if (c === 'G2') nG2++; else if (c === '18') n18++;
    if (!ouvre(ds)) return;
    if (c === 'V') vac += 1; else if (c === 'VA' || c === 'VM') vac += 0.5;
    else if (c === 'F') form += 1; else if (c === 'TP') tp += 1;
  });
  const fmt = x => String(x).replace('.', ',');
  const tuile = (val, lib, bg, fg) => '<td' + fond(bg) + 'width:20%;padding:6px 8px;border:3px solid #ffffff">'
    + '<p style="margin:0;font-size:17pt;font-weight:bold;color:' + fg + '">' + val + '</p>'
    + '<p style="margin:0;font-size:7.5pt;color:#334155">' + lib + '</p></td>';
  const mois = m => {
    const premier = new Date(year, m, 1, 12), nb = new Date(year, m + 1, 0, 12).getDate();
    let dec = (premier.getDay() + 6) % 7, h = '<table style="border-collapse:collapse;width:100%">'
      + '<tr><td colspan="7" style="' + SANS + 'font-size:8pt;font-weight:bold;color:#0f172a;padding:2px 0 3px">' + MOIS[m] + '</td></tr><tr>';
    ['L','M','M','J','V','S','D'].forEach(j => { h += '<td style="' + SANS + 'font-size:6pt;color:#94a3b8;text-align:center">' + j + '</td>'; });
    h += '</tr><tr>';
    for (let k = 0; k < dec; k++) h += '<td style="' + SANS + '"></td>';
    for (let d = 1; d <= nb; d++) {
      const ds = iso(year, m + 1, d), c = codeDu[ds] || '', w = (dec + d - 1) % 7;
      const col = COUL[c], fer = isF(ds);
      const bg = col ? col[0] : (w >= 5 ? '#f1f5f9' : '#ffffff'), fg = col ? col[1] : '#334155';
      const bord = fer ? '1.5px solid #dc2626' : '1px solid #e2e8f0';
      h += '<td' + fond(bg) + 'width:14%;height:13px;text-align:center;font-size:6.5pt;color:' + fg
        + ';border:' + bord + (c === 'G' || c === 'G2' || c === '18' ? ';font-weight:bold' : '') + '">' + d + '</td>';
      if (w === 6 && d < nb) h += '</tr><tr>';
    }
    return h + '</tr></table>';
  };
  let cal = '<table style="border-collapse:collapse;width:100%">';
  for (let r = 0; r < 4; r++) {
    cal += '<tr>';
    for (let c = 0; c < 3; c++) cal += '<td style="' + SANS + 'vertical-align:top;padding:4px 7px;width:33%">' + mois(r * 3 + c) + '</td>';
    cal += '</tr>';
  }
  cal += '</table>';
  const suite = [1, 2].map(d => iso(year + 1, 1, d)).filter(ds => codeDu[ds] === 'G' || codeDu[ds] === 'G2' || codeDu[ds] === '18')
    .map(ds => ds.slice(8) + '/01/' + (year + 1) + ' : ' + (codeDu[ds] === '18' ? '18 h' : 'garde'));
  const leg = (c, l, bord) => '<td' + fond(c) + 'width:2%;border:' + (bord || '1px solid #cbd5e1') + '"></td>'
    + '<td style="' + SANS + 'width:9.1%;padding:0 3px;font-size:6.5pt;color:#334155">' + l + '</td>';   // (28/11/2026) 9 repères au lieu de 8 : Réa et Mater ont chacune le leur
  return '<html><head><meta charset="utf-8"></head><body style="font-family:Arial,Helvetica,sans-serif;margin:0;color:#0f172a">'
    + '<table style="border-collapse:collapse;width:100%"><tr><td' + fond('#0f172a') + 'padding:10px 14px;border:none">'
    + '<p style="margin:0;font-size:8pt;color:#94a3b8">PLANNING-MED · RÉCAPITULATIF ' + year + '</p>'
    + '<p style="margin:3px 0 0;font-size:16pt;font-weight:bold;color:#ffffff">' + nom + '</p>'
    + '<p style="margin:2px 0 0;font-size:8pt;color:#cbd5e1">Vacances, formation, temps partiel, gardes et 18 h attribués par le logiciel</p>'
    + '</td></tr></table>'
    + '<table style="border-collapse:collapse;width:100%;margin-top:8px"><tr>'
    + tuile(nG + nG2, 'gardes (' + nG + ' réa · ' + nG2 + ' mat)', '#e8f4fd', '#1d6fb8')
    + tuile(n18, '18 h', '#fff1e6', '#c2560c')
    + tuile(fmt(vac), 'jours de vacances (ouvrés)', '#dbeafe', '#1d4ed8')
    + tuile(fmt(form), 'jours de formation', '#fef9c3', '#854d0e')
    + tuile(tp, 'jours de temps partiel', '#f3e8ff', '#6d28d9')
    + '</tr></table>'
    + cal
    + (suite.length ? '<p style="font-size:7.5pt;color:#334155;margin:4px 7px">Hors calendrier : ' + suite.join(' · ') + '</p>' : '')
    + '<table style="border-collapse:collapse;width:100%;margin:6px 0 0"><tr>'
    + leg('#1d6fb8', 'Garde Réa') + leg('#be123c', 'Garde Mater/Bloc') + leg('#e2e8f0', 'Repos de garde') + leg('#c2560c', '18 h') + leg('#dbeafe', 'Vacances')
    + leg('#fef9c3', 'Formation') + leg('#f3e8ff', 'Temps partiel') + leg('#cbd5e1', 'Congé long')
    + leg('#ffffff', 'Férié', '1.5px solid #dc2626')
    + '</tr></table>'
    + '<p style="font-size:6.5pt;color:#94a3b8;margin:8px 7px 0">Document généré par Planning-Med. Les échanges ultérieurs n\'y figurent pas : le planning en ligne fait foi.</p>'
    + '</body></html>';
}
function _pdfRecapMar_(nom, year, codeDu, isF) {
  const html = _htmlRecapMar_(nom, year, codeDu, isF), nomPdf = 'Recapitulatif-' + year + '.pdf';
  /* (10/11/2026) Chemin principal : document Google temporaire → PDF (garde les
     couleurs). Repli : l'ancien convertisseur direct (PDF sans fonds, mais le
     mail part quand même avec sa pièce jointe). */
  try { return _pdfParDocGoogle_(html).setName(nomPdf); }
  catch (eDoc) {
    Logger.log('PDF récapitulatif : repli sur le convertisseur direct (' + eDoc.message + ')');
    return Utilities.newBlob(html, 'text/html', 'recap.html').getAs('application/pdf').setName(nomPdf);
  }
}
/* (10/11/2026) HTML → document Google → PDF, par l'API Drive (autorisation
   drive déjà accordée au script). Le document temporaire est supprimé
   définitivement dans tous les cas, même si l'export échoue. */
function _pdfParDocGoogle_(html) {
  const jeton = ScriptApp.getOAuthToken(), ent = { Authorization: 'Bearer ' + jeton };
  const sep = 'pm' + Utilities.getUuid().replace(/-/g, '');
  const meta = JSON.stringify({ name: 'planning-med-recap-temporaire', mimeType: 'application/vnd.google-apps.document' });
  const corps = '--' + sep + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n'
    + '--' + sep + '\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n' + html + '\r\n--' + sep + '--';
  const cree = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'post', contentType: 'multipart/related; boundary=' + sep, headers: ent,
    payload: Utilities.newBlob(corps).getBytes(), muteHttpExceptions: true });
  if (cree.getResponseCode() !== 200) throw new Error('création du document : HTTP ' + cree.getResponseCode());
  const id = JSON.parse(cree.getContentText()).id;
  try {
    const pdf = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=application/pdf',
      { headers: ent, muteHttpExceptions: true });
    if (pdf.getResponseCode() !== 200) throw new Error('export PDF : HTTP ' + pdf.getResponseCode());
    return pdf.getBlob();
  } finally {
    try { UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id, { method: 'delete', headers: ent, muteHttpExceptions: true }); }
    catch (eDel) { Logger.log('document temporaire non supprimé : ' + id); }
  }
}
/* (10/11/2026) RENVOI DU SEUL PDF, à lancer depuis l'éditeur. Le PDF parti
   avec le mail « Vos gardes » 2027 avait perdu ses couleurs, et les 18 h ont
   été réajustés ensuite (lot18hAppliquer). Chaque MAR reçoit un mail court
   avec son récapitulatif à jour ; ni le mail complet ni la notification ne
   repartent. */
function renvoyerRecapPdf2027() {
  const r = JSON.parse(_act_envoyerRecapIndispos({ e: {}, payload: { year: 2027, pdfSeul: true }, user: { role: 'admin' } }).getContent());
  Logger.log('Renvoi du PDF : ' + JSON.stringify(r));
  return r;
}

/* ── action "getRecapPdf" ── (25/11/2026) ─────────────────────────────────
   Le bouton « Télécharger en PDF » du récapitulatif du portail : la même page
   que la pièce jointe du mail « Vos gardes » (_pdfRecapMar_), pour le MAR
   connecté et l'année demandée, depuis GARDES_{année} (l'état du jour). Rien
   n'est écrit : le PDF revient en base 64, la page le propose au téléchargement. */
function _act_getRecapPdf(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'mar') return _deny();
  const year = Number(payload.year) || TEST_YEAR;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('GARDES_' + year);
  if (!sh) return _error('Le planning ' + year + ' n\'existe pas encore.');
  const d = sh.getDataRange().getValues();
  const d2c = buildDateToCol(d, year), c2d = {};
  Object.keys(d2c).forEach(function (ds) { c2d[d2c[ds]] = ds; });
  const codeDu = {};
  for (let r = 3; r < d.length; r++) {
    if (String(d[r][0]).trim() !== String(user.id).trim()) continue;
    for (let c = 1; c < d[r].length; c++) {
      const ds = c2d[c], v = String(d[r][c] == null ? '' : d[r][c]).trim().toUpperCase();
      if (ds && v) codeDu[ds] = v;
    }
    break;
  }
  const f1 = getJoursFeries(year), f2 = getJoursFeries(year + 1);
  const isF = function (ds) { return f1.has(ds) || f2.has(ds); };
  const blob = _pdfRecapMar_(user.name || user.id, year, codeDu, isF);
  return ContentService.createTextOutput(JSON.stringify({ success: true, nom: blob.getName(),
    pdf: Utilities.base64Encode(blob.getBytes()) })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "envoyerRecapIndispos" ── */
function _act_envoyerRecapIndispos(R) {
  const { e, payload, action, code, user } = R;
  // (Remplace l'ancien récap indispos) — Récapitulatif des GARDES attribuées (G réa / G2 mat).
  if (user.role !== 'admin') return _deny();
  if (!_droitResponsable_(payload)) return _error(MSG_RESPONSABLE_);
  { const _q = _quotaEmailInsuffisant_(_marsAvecEmail_()); if (_q) return _error(_q); }
  const year = Number(payload.year) || TEST_YEAR;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const medSheet = ss.getSheetByName('MEDECINS');
  if (!medSheet) return _error('Onglet MEDECINS introuvable');
  const medData = _medecinsRows_();

  const gardesSheet = ss.getSheetByName(`GARDES_${year}`);
  if (!gardesSheet) return _error(`Onglet GARDES_${year} introuvable`);
  const gData = gardesSheet.getDataRange().getValues();
  const dateToCol = buildDateToCol(gData, year);
  const colToDate = {};
  Object.keys(dateToCol).forEach(d => { colToDate[dateToCol[d]] = d; });

  // Fériés : Set (depuis getJoursFeries déjà déployé) pour savoir QUELS jours, + mapping nom local (mêmes calculs).
  const feriesSet = getJoursFeries(year), feriesSetN = getJoursFeries(year + 1);
  const isF = d => feriesSet.has(d) || feriesSetN.has(d);
  const feriesNamed = (y) => {
    const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
    const h=(19*a+b-d-g+15)%30,ii=Math.floor(c/4),k=c%4,l=(32+2*e+2*ii-h-k)%7,mm=Math.floor((a+11*h+22*l)/451);
    const mo=Math.floor((h+l-7*mm+114)/31), da=((h+l-7*mm+114)%31)+1;
    const paques=new Date(y,mo-1,da,12,0,0);
    const fmt=dt=>`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
    const add=(dt,n)=>{const x=new Date(dt);x.setDate(x.getDate()+n);return fmt(x);};
    const fix=(m2,d2)=>{const dt=new Date(y,m2-1,d2,12,0,0);if(dt.getDay()===0)dt.setDate(dt.getDate()+1);return fmt(dt);};
    const plain=(m2,d2)=>`${y}-${String(m2).padStart(2,'0')}-${String(d2).padStart(2,'0')}`;
    const M={};
    M[fix(1,1)]='Jour de l\'An'; M[plain(1,27)]='Sainte Dévote'; M[fix(5,1)]='Fête du Travail';
    M[fix(8,15)]='Assomption'; M[fix(11,1)]='Toussaint'; M[fix(11,19)]='Fête du Prince';
    M[fix(12,8)]='Immaculée Conception'; M[fix(12,25)]='Noël';
    M[add(paques,1)]='Lundi de Pâques'; M[add(paques,39)]='Ascension'; M[add(paques,50)]='Lundi de Pentecôte'; M[add(paques,60)]='Fête-Dieu';
    return M;
  };
  const fnames = Object.assign({}, feriesNamed(year), feriesNamed(year + 1));

  const JOURS = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
  const MOIS  = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const dd = n => String(n).padStart(2,'0');

  /* (09/11/2026) SOUHAITS DE L'ANNÉE — lus une fois dans INDISPOS_{year}, pour
     marquer dans le mail chaque garde que le MAR avait demandée. Onglet absent :
     aucune étiquette, le mail part quand même. */
  const souhaitsDe = {};
  try {
    const _ind = ss.getSheetByName(`INDISPOS_${year}`);
    if (_ind) {
      const _d = _ind.getDataRange().getValues();
      const _dates = reconstruireDatesHeaders(_d, year);
      for (let _r = 3; _r < _d.length; _r++) {
        const _id = String(_d[_r][0]).trim(); if (!_id) continue;
        _dates.forEach((_dt, _i) => { if (_dt && String(_d[_r][_i + 1] || '').trim().toUpperCase() === 'SOUHAIT') (souhaitsDe[_id] = souhaitsDe[_id] || {})[_dt] = true; });
      }
    }
  } catch (eS0) { /* confort d'affichage, jamais bloquant */ }

  /* (09/11/2026) COUPLES DE WEEK-END (ligne COUPLES_WEEKEND de CONFIG, aucun nom
     dans le code) : chacun des deux reçoit un encadré sur leurs week-ends en
     commun, et le constat chiffré — nuits de garde ensemble, garde pendant le
     18 h de l'autre — lu sur le planning, jamais supposé. */
  let couples = {};
  try { couples = (typeof getCouplesWeekend === 'function') ? getCouplesWeekend() : {}; } catch (eC) { couples = {}; }
  const codesDe = {}, nomDe = {};
  for (let ri = 3; ri < gData.length; ri++) {
    const _id = String(gData[ri][0]).trim(); if (!_id) continue;
    const o = {}; Object.keys(colToDate).forEach(col => { const v = String(gData[ri][Number(col)] || '').trim().toUpperCase(); if (v) o[colToDate[col]] = v; });
    codesDe[_id] = o;
  }
  for (let r0 = 1; r0 < medData.length; r0++) nomDe[String(medData[r0][COL_MED.ID]).trim()] = String(medData[r0][COL_MED.NOM]).trim();

  let sent = 0, skipped = 0;
  const errors = [], pjEchecs = [];

  for (let r = 1; r < medData.length; r++) {
    const id = String(medData[r][COL_MED.ID]).trim();
    const nom = String(medData[r][COL_MED.NOM]).trim();
    const actif = String(medData[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O';
    const email = String(medData[r][COL_MED.EMAIL]).trim();
    if (!id || !actif) continue;
    if (!email) { skipped++; continue; }

    // Gardes du MAR (G / G2 uniquement)
    const gardes = [], h18 = [], codeDu = {};
    for (let ri = 3; ri < gData.length; ri++) {
      if (String(gData[ri][0]).trim() !== id) continue;
      Object.keys(colToDate).forEach(col => {
        const date = colToDate[col];
        const val = String(gData[ri][Number(col)] || '').trim().toUpperCase();
        if (val) codeDu[date] = val;
        if (val === 'G' || val === 'G2') gardes.push({ date, type: val });
        if (val === '18') h18.push(date);           // (09/11/2026) les 18 h, demandés par le responsable
      });
      break;
    }
    h18.sort();
    const _souh = souhaitsDe[id] || {};
    /* (09/11/2026) GARDE QUI ALLONGE LES VACANCES : son repos tombe sur le dernier
       jour travaillé avant un départ (repos un jour de semaine, puis vacances,
       éventuellement après un samedi-dimanche). C'est ce que cherche la passe
       « confort » du générateur ; on le lit ici sur le planning lui-même. */
    const _plus = (ds, n) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + n);
      return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; };
    const libelleCourt = ds => { const t = new Date(ds + 'T12:00:00'); return JOURS[t.getDay()].toLowerCase() + ' ' + dd(t.getDate()) + '/' + dd(t.getMonth()+1); };
    const allonge = ds => {
      const rep = _plus(ds, 1), wr = new Date(rep + 'T12:00:00').getDay();
      if (codeDu[rep] !== 'RG' || wr === 0 || wr === 6 || isF(rep)) return false;
      for (let k = 2; k <= 4; k++) {
        const x = _plus(ds, k), c = codeDu[x] || '', w = new Date(x + 'T12:00:00').getDay();
        if (c === 'V') return true;
        if (!(w === 0 || w === 6 || isF(x)) || c) return false;
      }
      return false;
    };
    gardes.sort((x,y2) => x.date < y2.date ? -1 : (x.date > y2.date ? 1 : 0));

    let nRea=0, nMat=0, nWe=0, nFer=0, nSouh=0, nAll=0;
    const byMonth = {};
    gardes.forEach(gg => {
      const dt = new Date(gg.date + 'T12:00:00'), dw = dt.getDay();
      if (gg.type === 'G') nRea++; else nMat++;
      if (dw === 0 || dw === 5 || dw === 6) nWe++;   // même définition que le marquage
      if (isF(gg.date)) nFer++;
      gg.souh = !!_souh[gg.date]; gg.all = allonge(gg.date);
      if (gg.souh) nSouh++;
      if (gg.all) nAll++;
      const mo = Number(gg.date.slice(5,7)) - 1;
      (byMonth[mo] = byMonth[mo] || []).push(gg);
    });

    /* (25/08/2026) Récapitulatif des souhaits, demandé par le responsable : c'est ici
       qu'il a sa place, dans le mail que chacun reçoit et garde — plutôt que
       dans un bandeau du portail qu'on ferme et qu'on oublie. Colonnes lues
       PAR NOM : absentes des plannings générés avant cette date, d'où le repli
       silencieux (aucun encadré affiché). */
    let souhaitsHtml = '', souhaitsTexte = '';
    try {
      const _stS = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('STATS_GARDES_' + year);
      if (_stS && _stS.getLastRow() > 1) {
        const _sd = _stS.getDataRange().getValues();
        const _sh = _sd[0].map(function (x) { return String(x).trim(); });
        const _iP = _sh.indexOf('SOUHAITS POSES'), _iH = _sh.indexOf('SOUHAITS HONORES');
        if (_iP >= 0 && _iH >= 0) {
          for (let _r = 1; _r < _sd.length; _r++) {
            if (String(_sd[_r][0]).trim() !== String(id).trim()) continue;
            const _p = Number(_sd[_r][_iP]) || 0, _h = Number(_sd[_r][_iH]) || 0;
            if (!_p) break;                       // aucun souhait posé : on ne dit rien
            /* (22/10/2026) TAUX RAPPORTÉ AU POSSIBLE. « 6 retenus sur 52 » laissait lire
               12 % à qui avait posé 52 jeudis pour une part de 6, alors que 6 était le
               maximum. Le générateur écrit désormais ce maximum (SOUHAITS POSSIBLES) et
               combien de ceux-là sont obtenus (SOUHAITS POSSIBLES OBTENUS). Colonnes
               absentes (planning généré avant cette date) : l'ancienne phrase. */
            const _iQ = _sh.indexOf('SOUHAITS POSSIBLES'), _iU = _sh.indexOf('SOUHAITS POSSIBLES OBTENUS');
            const _avecPossible = _iQ >= 0 && _iU >= 0 && _sd[_r][_iQ] !== '' && _sd[_r][_iQ] != null;
            const _q = _avecPossible ? (Number(_sd[_r][_iQ]) || 0) : _p;
            const _u = _avecPossible ? Math.min(Number(_sd[_r][_iU]) || 0, _q) : _h;
            const _tous = _q > 0 && _u === _q;
            const _s = n => n > 1 ? 's' : '';
            let _titre, _detail = '';
            if (!_avecPossible) _titre = 'Souhaits : ' + _h + ' retenu' + _s(_h) + ' sur ' + _p;
            else if (!_q) _titre = 'Souhaits : ' + _p + ' demandé' + _s(_p) + ', aucun ne pouvait être accordé vu votre part de gardes';
            else {
              _titre = 'Souhaits : ' + _u + ' retenu' + _s(_u) + ' sur ' + _q + ' possible' + _s(_q)
                     + ' — ' + Math.round(100 * _u / _q) + ' %';
              if (_p > _q) _detail = _p + ' demandés : le possible tient compte de votre part de gardes, qu\'aucun souhait ne peut dépasser.';
            }
            souhaitsHtml =
              '<div style="background:' + (_tous ? '#ecfdf5' : '#f8fafc') + ';border:1px solid '
              + (_tous ? '#cdeee6' : '#eef1f5') + ';border-radius:12px;padding:13px 16px;margin-bottom:22px">'
              + '<div style="font-size:13px;color:' + (_tous ? '#0d9488' : '#334155')
              + ';font-weight:700">' + (_tous ? '✓ ' : '') + _titre + '</div>'
              + (_detail ? '<div style="font-size:12px;color:#64748b;margin-top:4px">' + _detail + '</div>' : '')
              + '</div>';
            souhaitsTexte = _titre + '.\n' + (_detail ? _detail + '\n' : '');
            break;
          }
        }
      }
    } catch (eS) { /* le récapitulatif des souhaits est un confort, jamais bloquant */ }

    let coupleHtml = '', coupleTexte = '';
    const P = couples[String(id).trim().toUpperCase()];
    if (P && codesDe[P]) {
      const moi = codeDu, lui = codesDe[P], nomP = nomDe[P] || P;
      const garde = (c, d) => c[d] === 'G' || c[d] === 'G2';
      let ensemble = 0, sur18 = 0; const weCommuns = [];
      Object.keys(colToDate).map(k => colToDate[k]).sort().forEach(d => {
        if (garde(moi, d) && garde(lui, d)) ensemble++;
        if ((garde(moi, d) && lui[d] === '18') || (garde(lui, d) && moi[d] === '18')) sur18++;
        if (new Date(d + 'T12:00:00').getDay() !== 5) return;
        const j = [d, _plus(d, 1), _plus(d, 2)];
        if (j.some(x => garde(moi, x)) && j.some(x => garde(lui, x))) {
          const qui = c => { const t = j.filter(x => garde(c, x)).map(x => JOURS[new Date(x + 'T12:00:00').getDay()].toLowerCase()); return t.join('-'); };
          weCommuns.push({ d, texte: libelleCourt(d) + ' → ' + libelleCourt(j[2]) + ' : vous ' + qui(moi) + ', ' + nomP + ' ' + qui(lui) });
        }
      });
      const ok = n => n === 0 ? '#047857' : '#b45309';
      coupleHtml = '<div style="background:#fdf4ff;border:1px solid #f5d0fe;border-radius:12px;padding:13px 16px;margin-bottom:22px">'
        + '<div style="font-size:13px;font-weight:700;color:#86198f">Vos week-ends avec ' + nomP + '</div>'
        + '<div style="font-size:12.5px;color:#334155;margin-top:6px"><b>' + weCommuns.length + '</b> week-end' + (weCommuns.length > 1 ? 's' : '') + ' de garde en commun'
        + (weCommuns.length ? ' :' : '.') + '</div>'
        + weCommuns.map(w => '<div style="font-size:12px;color:#475569;margin:3px 0 0 10px">• ' + w.texte + '</div>').join('')
        + '<div style="font-size:12.5px;margin-top:8px;color:' + ok(ensemble) + ';font-weight:700">' + (ensemble === 0 ? '✓ ' : '') + ensemble + ' nuit' + (ensemble > 1 ? 's' : '') + ' de garde en même temps</div>'
        + '<div style="font-size:12.5px;margin-top:2px;color:' + ok(sur18) + ';font-weight:700">' + (sur18 === 0 ? '✓ ' : '') + sur18 + ' jour' + (sur18 > 1 ? 's' : '') + ' où l\'un est de garde pendant le 18 h de l\'autre</div>'
        + '</div>';
      coupleTexte = 'Vos week-ends avec ' + nomP + ' : ' + weCommuns.length + ' en commun' + (weCommuns.length ? ' (' + weCommuns.map(w => w.texte).join(' ; ') + ')' : '')
        + '. ' + ensemble + ' nuit(s) de garde en même temps. ' + sur18 + ' jour(s) où l\'un est de garde pendant le 18 h de l\'autre.\n';
    }

    // ---------- HTML ----------
    const chips = (gardes.length ?
      `<span style="display:inline-block;background:#eef4ff;color:#1d4ed8;border:1px solid #dbe6ff;border-radius:999px;font-size:12px;font-weight:700;padding:4px 11px;margin:0 6px 6px 0">${nRea} réanimation</span>` +
      `<span style="display:inline-block;background:#ecfdf5;color:#0d9488;border:1px solid #cdeee6;border-radius:999px;font-size:12px;font-weight:700;padding:4px 11px;margin:0 6px 6px 0">${nMat} maternité</span>` : '') +
      (nWe ? `<span style="display:inline-block;background:#fff7ed;color:#c2410c;border:1px solid #fde3cf;border-radius:999px;font-size:12px;font-weight:700;padding:4px 11px;margin:0 6px 6px 0">${nWe} jour${nWe>1?'s':''} de week-end</span>` : '') +
      (nFer ? `<span style="display:inline-block;background:#fef2f2;color:#b91c1c;border:1px solid #fbd5d5;border-radius:999px;font-size:12px;font-weight:700;padding:4px 11px;margin:0 6px 6px 0">${nFer} férié${nFer>1?'s':''}</span>` : '') +
      (h18.length ? `<span style="display:inline-block;background:#f5f3ff;color:#6d28d9;border:1px solid #e4dcfd;border-radius:999px;font-size:12px;font-weight:700;padding:4px 11px;margin:0 6px 6px 0">${h18.length} × 18 h</span>` : '') +
      (nAll ? `<span style="display:inline-block;background:#f0f9ff;color:#0369a1;border:1px solid #cfe8f7;border-radius:999px;font-size:12px;font-weight:700;padding:4px 11px;margin:0 6px 6px 0">☀ ${nAll} garde${nAll>1?'s':''} qui allonge${nAll>1?'nt':''} vos vacances</span>` : '');

    /* (22/10/2026) EN-TÊTE DU MAIL — ces deux blocs étaient utilisés plus bas mais
       définis nulle part : l'envoi s'arrêtait au premier MAR ayant des gardes et
       personne ne recevait rien. Trouvé en rejouant le mail sur les indispos 2027 ;
       aucun scénario du banc ne l'envoyait (banc_mail_recap.js le fait désormais). */
    const summaryHtml =
      '<div style="margin-bottom:18px">'
      + '<div style="font-size:15px;font-weight:800;color:#0f172a;margin-bottom:10px">'
      + (gardes.length ? gardes.length + ' garde' + (gardes.length > 1 ? 's' : '') + (h18.length ? ' et ' + h18.length + ' × 18 h' : '') : h18.length + ' × 18 h') + ' en ' + year + '</div>'
      + chips + '</div>';
    const emptyHtml =
      '<div style="background:#f8fafc;border:1px solid #eef1f5;border-radius:12px;padding:13px 16px;'
      + 'margin-bottom:22px;font-size:14px;color:#64748b">Aucune garde programmée pour vous en ' + year + '.</div>';

    let rowsHtml = '';
    /* (26/08/2026) Un week-end de garde (vendredi + dimanche, même binôme) est
       présenté dans UN SEUL encadré : deux lignes séparées donnaient une liste
       hachée où rien ne disait que les deux dates allaient ensemble. Les jours
       sont d'abord regroupés en UNITÉS, puis rangés au mois du vendredi — un
       week-end à cheval sur deux mois reste donc d'un seul tenant. */
    const parDate = {};
    gardes.forEach(gg => { parDate[gg.date] = gg; });
    const dPlus = (ds, n) => {
      const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + n);
      return `${x.getFullYear()}-${dd(x.getMonth()+1)}-${dd(x.getDate())}`;
    };
    const pris = {};
    const unites = [];
    gardes.slice().sort((a,b) => a.date < b.date ? -1 : 1).forEach(gg => {
      if (pris[gg.date]) return;
      const dw = new Date(gg.date + 'T12:00:00').getDay();
      if (dw === 5) {
        const dim = dPlus(gg.date, 2), gd = parDate[dim];
        /* (26/08/2026) On lie dès qu'il y a garde le vendredi ET le dimanche : c'est
           le WEEK-END qui compte. Le rôle peut différer entre les deux jours (après
           un échange, par exemple) — chaque ligne porte le sien, le cadre les réunit
           quand même. Exiger le même rôle aurait dissocié ces week-ends à l'affichage. */
        if (gd && !pris[dim]) {
          pris[gg.date] = pris[dim] = 1;
          unites.push({ we: true, jours: [gg, gd] });
          return;
        }
      }
      pris[gg.date] = 1;
      unites.push({ we: false, jours: [gg] });
    });

    h18.forEach(d18 => unites.push({ h18: true, jours: [{ date: d18 }] }));
    unites.sort((a, b) => a.jours[0].date < b.jours[0].date ? -1 : 1);
    const parMois = {};
    unites.forEach(u => {
      const mo = Number(u.jours[0].date.slice(5,7)) - 1;
      (parMois[mo] = parMois[mo] || []).push(u);
    });

    const badgeDe = t => t === 'G'
      ? '<span style="display:inline-block;white-space:nowrap;background:#eef4ff;color:#1d4ed8;border-radius:7px;font-size:12px;font-weight:700;padding:4px 10px">G &middot; Réa</span>'
      : '<span style="display:inline-block;white-space:nowrap;background:#ecfdf5;color:#0d9488;border-radius:7px;font-size:12px;font-weight:700;padding:4px 10px">G2 &middot; Mat</span>';
    const _m = (c, b, t) => '<span style="display:inline-block;white-space:nowrap;font-size:10.5px;font-weight:700;color:' + c + ';background:' + b + ';border-radius:5px;padding:2px 7px;margin:4px 6px 0 0">' + t + '</span>';
    /* Étiquettes sous la date, sur leur propre ligne : sur un téléphone, date,
       étiquettes et badge Réa/Mat ne tiennent pas sur une seule ligne. */
    const marques = g => (g.souh || g.all)
      ? '<div>' + (g.souh ? _m('#047857', '#dcfce7', '★ Souhait') : '') + (g.all ? _m('#0369a1', '#e0f2fe', '☀ Allonge vos vacances') : '') + '</div>' : '';
    const libelle = ds => {
      const dt = new Date(ds + 'T12:00:00');
      return `${JOURS[dt.getDay()]} ${dd(dt.getDate())}/${dd(dt.getMonth()+1)}`;
    };

    Object.keys(parMois).map(Number).sort((p,q)=>p-q).forEach(mo => {
      rowsHtml += `<div style="font-size:12px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:#94a3b8;margin:18px 0 8px 2px">${MOIS[mo]}</div>`;
      parMois[mo].forEach(u => {
        if (u.h18) {
          rowsHtml += `<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border:1px dashed #e4dcfd;background:#fbfaff;border-radius:10px;margin-bottom:7px">`
            + `<span style="font-size:13px;font-weight:600;color:#475569">${libelle(u.jours[0].date)}</span>`
            + `<span style="display:inline-block;background:#f5f3ff;color:#6d28d9;border-radius:7px;font-size:12px;font-weight:700;padding:3px 10px">18 h</span></div>`;
          return;
        }
        if (u.we) {
          /* Chaque jour garde SA ligne (sa date, son rôle) ; c'est le cadre qui les
             réunit — le vendredi et le dimanche sont un seul week-end de garde. */
          rowsHtml += `<div style="border:1px solid #fde3cf;background:#fffaf5;border-radius:10px;padding:8px 12px 4px;margin-bottom:7px">`
            + `<div style="font-size:10.5px;font-weight:800;color:#c2410c;letter-spacing:.3px;margin-bottom:2px">WEEK-END</div>`
            + u.jours.map((g, i) => `<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;`
                + `${i ? 'border-top:1px solid #fde3cf;' : ''}">`
                + `<div><span style="font-size:14px;font-weight:700;color:#0f172a">${libelle(g.date)}</span>${marques(g)}</div>`
                + `${badgeDe(g.type)}</div>`).join('')
            + `</div>`;
          return;
        }
        const gg = u.jours[0];
        const dw = new Date(gg.date + 'T12:00:00').getDay();
        const ferie = isF(gg.date), sam = (dw === 6);
        let rowStyle = 'border:1px solid #eef1f5;', tag = '';
        if (ferie) {
          const nm = fnames[gg.date];
          rowStyle = 'border:1px solid #fbd5d5;background:#fef6f6;';
          tag = `<span style="white-space:nowrap;font-size:10.5px;font-weight:700;color:#b91c1c;background:#fdeaea;border-radius:5px;padding:2px 7px">Férié${nm?' &middot; '+nm:''}</span>`;
        } else if (sam) {
          rowStyle = 'border:1px solid #fde3cf;background:#fffaf5;';
          tag = '<span style="font-size:10.5px;font-weight:700;color:#c2410c;background:#fff1e6;border-radius:5px;padding:2px 7px">Samedi</span>';
        }
        rowsHtml += `<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;${rowStyle}border-radius:10px;margin-bottom:7px"><div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:14px;font-weight:700;color:#0f172a;white-space:nowrap">${libelle(gg.date)}</span>${tag}</div>${marques(gg)}</div>${badgeDe(gg.type)}</div>`;
      });
    });

    /* MAR à 18 h seulement : le message « aucune garde », puis ses 18 h. */
    const coreHtml = gardes.length ? (summaryHtml + souhaitsHtml + coupleHtml + rowsHtml)
      : h18.length ? (emptyHtml + summaryHtml + souhaitsHtml + coupleHtml + rowsHtml) : (emptyHtml + souhaitsHtml + coupleHtml);

    const html =
      '<div style="background:#e9edf1;padding:0;margin:0">' +
      '<div style="max-width:600px;margin:0 auto;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif">' +
        '<div style="background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e3e8ef">' +
          '<div style="background:#0f172a;padding:22px 26px">' +
            '<div style="color:#cbd5e1;font-size:12px;font-weight:600;letter-spacing:.4px;text-transform:uppercase">Planning-Med</div>' +
            '<div style="color:#ffffff;font-size:23px;font-weight:800;margin-top:12px">Vos gardes ' + year + '</div>' +
            '<div style="color:#94a3b8;font-size:14px;margin-top:3px">' + nom + '</div>' +
          '</div>' +
          '<div style="padding:22px 26px 8px">' +
            '<p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#334155">Bonjour ' + nom + ',<br>Le planning ' + year + ' vient d\'être généré. Voici vos gardes et vos 18 h pour l\'année — à reporter dans votre agenda. Votre récapitulatif de l\'année (calendrier) est en pièce jointe.</p>' +
            coreHtml +
            '<div style="border-top:1px solid #eef1f5;margin:8px 0 18px"></div>' +
            /* (09/11/2026) Plus de bouton vers le site : sur iPhone, un lien de mail s'ouvre
               dans Safari, jamais dans l'application installée, et redemande le code. */
            '<div style="text-align:center"><p style="margin:0;font-size:13px;color:#475569;line-height:1.5">Retrouvez le planning à jour dans l\'application Planning-Med.</p>' +
            '<p style="margin:10px 0 0;font-size:12px;color:#9aa4b2;line-height:1.5">Une erreur ou un échange à signaler ? Contactez le comité planning.</p></div>' +
          '</div>' +
          '<div style="background:#f8fafc;border-top:1px solid #eef1f5;padding:14px;text-align:center"><div style="font-size:11px;color:#9aa4b2">Le Comité Planning-Med</div></div>' +
        '</div>' +
      '</div>' +
      '</div>';

    // ---------- Texte brut (repli) ----------
    let bodyText = 'Bonjour ' + nom + ',\n\nLe planning ' + year + ' vient d\'être généré. Voici vos gardes :\n\n';
    if (souhaitsTexte) bodyText += souhaitsTexte + '\n';
    if (coupleTexte) bodyText += coupleTexte + '\n';
    if (!gardes.length) {
      bodyText += 'Aucune garde programmée pour vous en ' + year + '.\n';
    } else {
      bodyText += gardes.length + ' garde' + (gardes.length>1?'s':'') + ' — ' + nRea + ' réa / ' + nMat + ' mat'
        + (nWe ? ' \u00b7 ' + nWe + ' jour' + (nWe>1?'s':'') + ' de week-end' : '')
        + (nFer ? ' \u00b7 ' + nFer + ' férié' + (nFer>1?'s':'') : '') + '\n\n';
      Object.keys(byMonth).map(Number).sort((p,q)=>p-q).forEach(mo => {
        bodyText += MOIS[mo] + ' :\n';
        byMonth[mo].forEach(gg => {
          const dt = new Date(gg.date + 'T12:00:00'), dw = dt.getDay();
          const nm = fnames[gg.date];
          const tag = isF(gg.date) ? ' [Férié' + (nm?' '+nm:'') + ']' : ((dw===0||dw===5||dw===6) ? ' [week-end]' : '');
          bodyText += '  ' + JOURS[dw] + ' ' + dd(dt.getDate()) + '/' + dd(mo+1) + ' \u2014 ' + (gg.type==='G'?'G (réa)':'G2 (mat)') + tag
            + (gg.souh ? ' [souhait]' : '') + (gg.all ? ' [allonge vos vacances]' : '') + '\n';
        });
      });
    }
    if (h18.length) bodyText += '\n18 h (' + h18.length + ') : ' + h18.map(x => { const t = new Date(x + 'T12:00:00'); return JOURS[t.getDay()] + ' ' + dd(t.getDate()) + '/' + dd(t.getMonth()+1); }).join(', ') + '\n';
    bodyText += '\nRetrouvez le planning à jour dans l\'application Planning-Med.\n\nLe Comité Planning-Med';

    try {
      /* (09/11/2026) Pièce jointe : jamais bloquante. Si la conversion échoue,
         le mail part sans elle et l'échec est compté (pjEchecs). */
      let pj = null;
      try { pj = _pdfRecapMar_(nom, year, codeDu, isF); } catch (ePj) { pjEchecs.push(`${nom} : ${ePj.message}`); }
      const envoi = { to: email, subject: `[Planning-Med ${year}] Vos gardes ${year}`, htmlBody: html, body: bodyText };
      if (payload.pdfSeul) {
        /* (10/11/2026) Renvoi du seul récapitulatif : sans pièce jointe, pas de mail. */
        if (!pj) throw new Error('récapitulatif non produit, mail non envoyé');
        const txt = 'Bonjour ' + nom + ',\n\nVoici votre récapitulatif ' + year + ' corrigé, en pièce jointe : les couleurs manquaient '
          + 'dans celui envoyé avec le mail « Vos gardes ».\n\nLes 18 h ont aussi été réajustés pour toute l\'équipe : le 18 h du '
          + 'vendredi revient autant que possible au MAR de garde le samedi, et aucun 18 h ne tombe la veille d\'une absence. '
          + 'Ce récapitulatif en tient compte.\n\nLe planning en ligne fait foi.\n\nLe Comité Planning-Med';
        envoi.subject = `[Planning-Med ${year}] Votre récapitulatif ${year} (PDF corrigé)`;
        envoi.body = txt;
        envoi.htmlBody = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;line-height:1.5">'
          + txt.split('\n\n').map(p => '<p>' + p + '</p>').join('') + '</div>';
      }
      if (pj) envoi.attachments = [pj];
      MailApp.sendEmail(envoi);
      sent++;
    } catch(err) {
      errors.push(`${nom} : ${err.message}`);
    }
  }

  logAction(`envoyerRecapGardes ${year} — ${sent} emails, ${skipped} sans email, ${errors.length} erreur(s), ${pjEchecs.length} pièce(s) jointe(s) non produite(s)`);
  pjEchecs.slice(0, 5).forEach(t => logAction('  pièce jointe non produite : ' + t));
  return ContentService.createTextOutput(JSON.stringify({
    success: true, sent, skipped, errors, pjEchecs
  })).setMimeType(ContentService.MimeType.JSON);
}

/* ── action "setIndisposYear" ── */
function _act_setIndisposYear(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  if (!_droitResponsable_(payload)) return _error(MSG_RESPONSABLE_);
  const newYear = Number(payload.year);
  if (!newYear || newYear < 2026) return _error('Année invalide');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('CONFIG');
  if (!sheet) return _error('CONFIG introuvable');
  const data = sheet.getDataRange().getValues();
  let found = false;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === 'INDISPOS_ACTIVE') {
      sheet.getRange(r+1, 2).setValue(newYear);
      found = true; break;
    }
  }
  if (!found) sheet.appendRow(['INDISPOS_ACTIVE', newYear]);
  /* (11/10/2026) Date limite de saisie : dernier vendredi d'octobre de l'année
     précédente, posée d'office — sauf si elle est déjà passée (campagne ouverte
     tard) : on n'ouvre pas une campagne déjà close. Modifiable à la main dans CONFIG. */
  const _fin = _dernierVendrediOctobre_(newYear - 1);
  const _auj = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  let _rFin = -1;
  for (let r = 1; r < data.length; r++) { if (String(data[r][0]).trim() === 'INDISPOS_FIN') { _rFin = r; break; } }
  if (_fin >= _auj) {
    if (_rFin > 0) sheet.getRange(_rFin + 1, 2).setValue(_fin); else sheet.appendRow(['INDISPOS_FIN', _fin]);
  } else if (_rFin > 0) {
    sheet.deleteRow(_rFin + 1);
  }
  _configReset_();   // CONFIG modifie : le memo doit repartir a zero
  logAction(`setIndisposYear → ${newYear}`);
  return ContentService.createTextOutput(JSON.stringify({success:true, year:newYear}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "clearIndisposYear" ── */
function _act_clearIndisposYear(R) {
  const { e, payload, action, code, user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // (15/11/2026) page Maintenance seulement (fait partie de la clôture)
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('CONFIG');
  if (!sheet) return _error('CONFIG introuvable');
  const data = sheet.getDataRange().getValues();
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === 'INDISPOS_ACTIVE') {
      sheet.deleteRow(r+1); break;
    }
  }
  _configReset_();   // CONFIG modifie : le memo doit repartir a zero
  logAction('clearIndisposYear — INDISPOS_ACTIVE supprimée');
  return ContentService.createTextOutput(JSON.stringify({success:true}))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "poserAbsenceLongue" ── */
function _act_poserAbsenceLongue(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const marId = String(payload.marId || '').trim().toUpperCase();
  const d1 = String(payload.dateDebut || '').trim();
  const d2 = String(payload.dateFin   || '').trim();
  if (!marId || !d1 || !d2) return _error('marId, dateDebut et dateFin requis');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d1) || !/^\d{4}-\d{2}-\d{2}$/.test(d2)) return _error('Dates au format YYYY-MM-DD');
  if (d1 > d2) return _error('La date de début est après la date de fin');

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // Registre persistant des absences longues -> permet le report auto vers les années pas encore créées (initYear le rejoue)
  {
    let absSheet = ss.getSheetByName('ABSENCES_LONGUES');
    if (!absSheet) { absSheet = ss.insertSheet('ABSENCES_LONGUES'); absSheet.appendRow(['MAR_ID','DATE_DEBUT','DATE_FIN','POSE_LE']); }
    absSheet.getRange('B:C').setNumberFormat('@');   // dates stockées en TEXTE (pas de coercition Date)
    const adata = absSheet.getDataRange().getValues();
    let exists = false;
    for (let r = 1; r < adata.length; r++) {
      if (String(adata[r][0]).trim().toUpperCase() === marId
          && _isoDate(adata[r][1]) === d1 && _isoDate(adata[r][2]) === d2) { exists = true; break; }
    }
    if (!exists) absSheet.appendRow([marId, d1, d2, new Date()]);
  }

  // Toutes les dates calendaires de la plage [d1, d2]
  const allDates = [];
  { const cur = new Date(d1 + 'T12:00:00'), end = new Date(d2 + 'T12:00:00');
    while (cur <= end) {
      allDates.push(`${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}-${String(cur.getDate()).padStart(2,'0')}`);
      cur.setDate(cur.getDate() + 1);
    } }
  const nextStr = (d) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate()+1);
    return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; };

  // Années civiles couvrant la plage (1 ou 2 en pratique)
  const years = [];
  for (let y = Number(d1.slice(0,4)); y <= Number(d2.slice(0,4)); y++) years.push(y);

  const freed = [];                 // gardes libérées {date, role}
  const deferred = [];              // années de la plage pas encore créées (report différé à l'init)
  let nbCL = 0;
  const touched = [];

  years.forEach(year => {
    const gSheet = ss.getSheetByName(`GARDES_${year}`);
    if (gSheet) {
      // Année GÉNÉRÉE : CL écrase tout (gardes + RG), on note les gardes libérées
      const data = gSheet.getDataRange().getValues();
      const dateToCol = buildDateToCol(data, year);
      let row = -1;
      for (let r = 3; r < data.length; r++)
        if (String(data[r][0]).trim().toUpperCase() === marId) { row = r; break; }
      if (row < 0) return;
      const inYear = allDates.filter(dt => dateToCol[dt] !== undefined);
      if (!inYear.length) return;
      const indMap = getIndisposForDoctor(marId, year);
      inYear.forEach(dt => {
        const col = dateToCol[dt];
        const curv = String(data[row][col] || '').trim().toUpperCase();
        if (curv === 'G' || curv === 'G2') freed.push({ date: dt, role: curv });
        gSheet.getRange(row + 1, col + 1).setValue('CL');
        indMap[dt] = 'CL';
        nbCL++;
      });
      // Nettoie le RG du lendemain d'une garde libérée si ce lendemain est hors plage
      freed.forEach(f => {
        const lend = nextStr(f.date), lc = dateToCol[lend];
        if (lc !== undefined && inYear.indexOf(lend) < 0
            && String(data[row][lc] || '').trim().toUpperCase() === 'RG')
          gSheet.getRange(row + 1, lc + 1).setValue('');
      });
      saveIndisposForDoctor(marId, indMap, year);
      touched.push(`${year} (générée)`);
    } else {
      // Année NON générée : CL dans INDISPOS seulement (zéro garde à reprendre)
      const iSheet = ss.getSheetByName(`INDISPOS_${year}`);
      if (!iSheet) { deferred.push(year); return; }
      const idata = iSheet.getDataRange().getValues();
      const dset = new Set(reconstruireDatesHeaders(idata, year).filter(Boolean));
      const inYear = allDates.filter(dt => dset.has(dt));
      if (!inYear.length) return;
      const indMap = getIndisposForDoctor(marId, year);
      inYear.forEach(dt => { indMap[dt] = 'CL'; nbCL++; });
      saveIndisposForDoctor(marId, indMap, year);
      touched.push(`${year} (préparation)`);
    }
  });

  if (!nbCL && !deferred.length) return _error('Aucune date de la plage ne correspond à une année configurée (INDISPOS/GARDES).');
  freed.sort((a,b) => a.date < b.date ? -1 : 1);
  logAction(`poserAbsenceLongue — ${marId} ${d1} -> ${d2} : ${nbCL} j CL, ${freed.length} garde(s) liberee(s)${deferred.length ? ', reporté: ' + deferred.join('/') : ''}`);
  /* (27/11/2026) Une garde ou un 18 h que ce MAR avait mis en vitrine, ou proposé en échange,
     n'est plus à lui : l'offre est fermée TOUT DE SUITE (même règle qu'au passage horaire), au
     lieu de rester prenable jusqu'à une heure avec un message technique. Isolé : un échec ici
     ne fait jamais échouer la pose du congé. */
  try {
    if (typeof _echangesSansObjet_ === 'function' && _echangesSansObjet_() > 0 && typeof _echangesVersKV_ === 'function') _echangesVersKV_();
  } catch (eOffres) {}
  return ContentService.createTextOutput(JSON.stringify({ success: true, marId, nbCL, freed, touched, deferred }))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getAbsencesLongues" ── */
// ── (RH-2) Lister le registre des absences longues ──────────────────
function _act_getAbsencesLongues(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const absSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('ABSENCES_LONGUES');
  const absences = [];
  if (absSheet) {
    const adata = absSheet.getDataRange().getValues();
    for (let r = 1; r < adata.length; r++) {
      const id = String(adata[r][0]).trim().toUpperCase();
      if (!id) continue;
      absences.push({ marId: id, dateDebut: _isoDate(adata[r][1]), dateFin: _isoDate(adata[r][2]) });
    }
  }
  return ContentService.createTextOutput(JSON.stringify({ success: true, absences }))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "annulerAbsenceLongue" ── */
// ── (RH-2) Annuler ou raccourcir une absence longue ─────────────────
// Sans nouvelleFin : annulation totale (efface les CL de [d1,d2] + supprime
// la ligne du registre). Avec nouvelleFin : retour anticipé (efface les CL
// de ]nouvelleFin, d2] + met à jour la ligne du registre).
// SÉCURITÉ : on n'efface QUE les cases valant exactement 'CL' — jamais une
// garde, un statut ou toute autre valeur. Les gardes libérées à la pose ne
// sont PAS restaurées (redistribution par don/échange/garde exceptionnelle).
function _act_annulerAbsenceLongue(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'admin') return _deny();
  const marId = String(payload.marId || '').trim().toUpperCase();
  const d1 = String(payload.dateDebut || '').trim();
  const d2 = String(payload.dateFin   || '').trim();
  const nf = String(payload.nouvelleFin || '').trim();   // optionnel
  if (!marId || !d1 || !d2) return _error('marId, dateDebut et dateFin requis');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d1) || !/^\d{4}-\d{2}-\d{2}$/.test(d2)) return _error('Dates au format YYYY-MM-DD');
  if (nf && !/^\d{4}-\d{2}-\d{2}$/.test(nf)) return _error('nouvelleFin au format YYYY-MM-DD');
  if (nf && (nf < d1 || nf >= d2)) return _error('La nouvelle fin doit être dans la plage (≥ début, < fin actuelle)');

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1) Retrouver la ligne EXACTE du registre (marId + début + fin)
  const absSheet = ss.getSheetByName('ABSENCES_LONGUES');
  if (!absSheet) return _error('Registre ABSENCES_LONGUES introuvable');
  const adata = absSheet.getDataRange().getValues();
  let regRow = -1;
  for (let r = 1; r < adata.length; r++) {
    if (String(adata[r][0]).trim().toUpperCase() === marId
        && _isoDate(adata[r][1]) === d1 && _isoDate(adata[r][2]) === d2) { regRow = r; break; }
  }
  if (regRow < 0) return _error(`Absence introuvable au registre : ${marId} ${d1} -> ${d2}`);

  // 2) Plage à effacer : totale (annulation) ou queue (retour anticipé)
  const clearStart = nf ? (function(){ const x = new Date(nf + 'T12:00:00'); x.setDate(x.getDate()+1);
    return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; })() : d1;
  const clearEnd = d2;
  const allDates = [];
  { const cur = new Date(clearStart + 'T12:00:00'), end = new Date(clearEnd + 'T12:00:00');
    while (cur <= end) {
      allDates.push(`${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}-${String(cur.getDate()).padStart(2,'0')}`);
      cur.setDate(cur.getDate() + 1);
    } }

  // 3) Effacer les CL année par année (miroir exact de poserAbsenceLongue)
  let nbEfface = 0;
  const touched = [];
  const years = [];
  for (let y = Number(clearStart.slice(0,4)); y <= Number(clearEnd.slice(0,4)); y++) years.push(y);
  years.forEach(year => {
    const gSheet = ss.getSheetByName(`GARDES_${year}`);
    if (gSheet) {
      // Année générée : effacer les CL de GARDES + miroir INDISPOS
      const data = gSheet.getDataRange().getValues();
      const dateToCol = buildDateToCol(data, year);
      let row = -1;
      for (let r = 3; r < data.length; r++)
        if (String(data[r][0]).trim().toUpperCase() === marId) { row = r; break; }
      if (row < 0) return;
      const inYear = allDates.filter(dt => dateToCol[dt] !== undefined);
      if (!inYear.length) return;
      const indMap = getIndisposForDoctor(marId, year);
      let n = 0;
      inYear.forEach(dt => {
        const col = dateToCol[dt];
        if (String(data[row][col] || '').trim().toUpperCase() !== 'CL') return; // on ne touche QUE les CL
        gSheet.getRange(row + 1, col + 1).setValue('');
        if (indMap[dt] === 'CL') delete indMap[dt];
        n++;
      });
      if (n) { saveIndisposForDoctor(marId, indMap, year); nbEfface += n; touched.push(`${year} (générée)`); }
    } else {
      // Année non générée : effacer les CL d'INDISPOS seulement
      const iSheet = ss.getSheetByName(`INDISPOS_${year}`);
      if (!iSheet) return; // année pas créée : rien à effacer, la purge du registre suffit
      const idata = iSheet.getDataRange().getValues();
      const dset = new Set(reconstruireDatesHeaders(idata, year).filter(Boolean));
      const inYear = allDates.filter(dt => dset.has(dt));
      if (!inYear.length) return;
      const indMap = getIndisposForDoctor(marId, year);
      let n = 0;
      inYear.forEach(dt => { if (indMap[dt] === 'CL') { delete indMap[dt]; n++; } });
      if (n) { saveIndisposForDoctor(marId, indMap, year); nbEfface += n; touched.push(`${year} (préparation)`); }
    }
  });

  // 4) Registre : mise à jour (raccourci) ou suppression (annulation)
  if (nf) absSheet.getRange(regRow + 1, 3).setValue(nf);
  else    absSheet.deleteRow(regRow + 1);

  logAction(`annulerAbsenceLongue — ${marId} ${d1} -> ${d2}${nf ? ' raccourcie au ' + nf : ' ANNULEE'} : ${nbEfface} CL effacé(s)`);
  return ContentService.createTextOutput(JSON.stringify({ success: true, marId, nbEfface, touched, nouvelleFin: nf || null }))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ── action "getConsultAbsences" ── */
// ── ACTION : getConsultAbsences (Lot 5-bis) ──────────────────────────
// Alimente l'ecran « Consultations a venir ». LECTURE SEULE, aucune donnee patient.
// Un seul aller-retour : consultations posees + absences de chaque MAR.
// ⚠️ Deux reponses selon le role : le motif d'absence (`c`) n'est JOINT QUE pour
//    'mar' et 'admin'. En session 'secretariat' il n'est meme pas envoye — le
//    masquer cote navigateur le laisserait lisible dans le source de la page.
function _act_getConsultAbsences(R) {
  const { e, payload, action, code, user } = R;
  try {
    const JOURS_CONSULT = 20;  // 4 semaines ouvrees de consultations affichees
    const JOURS_ABS     = 20;  // 4 semaines d'absences APRES la derniere consultation
    const avecMotifs = (user.role !== 'secretariat');
    const _isoD = function (d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
             '-' + String(d.getDate()).padStart(2, '0');
    };
    // 1) Fenetre de jours ouvres a partir d'aujourd'hui. Il en faut
    //    JOURS_CONSULT + JOURS_ABS : chaque consultation regarde 4 semaines DEVANT
    //    elle, donc la derniere consultation affichee a besoin de 4 semaines de plus.
    const jours = [];
    const _cur = new Date(); _cur.setHours(12, 0, 0, 0);
    while (jours.length < JOURS_CONSULT + JOURS_ABS) {
      const _dw = _cur.getDay();
      if (_dw >= 1 && _dw <= 5) jours.push(_isoD(_cur));
      _cur.setDate(_cur.getDate() + 1);
    }
    const joursConsult = jours.slice(0, JOURS_CONSULT);

    // 2) Effectif actif (MEDECINS). Index figes : [0] id, [1] nom, [3] actif.
    const ssL = SpreadsheetApp.getActiveSpreadsheet();
    const medSh = ssL.getSheetByName('MEDECINS');
    if (!medSh) return _error('Onglet MEDECINS introuvable');
    const medD = _medecinsRows_();
    const noms = {};
    // Appartenance au groupement liberal : colonne LIBERAL de MEDECINS, lue PAR
    // TITRE (comme checkCode). ⚠️ Ne JAMAIS deduire l'appartenance du releve : un
    // membre dont le mois n'est pas encore saisi n'y figure pas, il serait retire
    // des remplacants possibles alors qu'il est parfaitement disponible.
    const _hdrMed = (medD[0] || []).map(function (x) { return String(x).trim().toUpperCase(); });
    const colLibC = _hdrMed.indexOf('LIBERAL');
    const groupement = {};
    for (let r = 1; r < medD.length; r++) {
      const id = String(medD[r][COL_MED.ID]).trim();
      if (!id) continue;
      if (String(medD[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
      noms[id] = String(medD[r][COL_MED.NOM]).trim();
      if (colLibC >= 0 && String(medD[r][colLibC]).trim().toUpperCase() === 'O') groupement[id] = true;
    }

    // 3) Consultations : lues dans le PLANNING PUBLIE (planning_{Y}.json), pas dans
    //    PLANNING_OVERRIDES. Raison : les overrides ne contiennent que ce que le comite
    //    a pose A LA MAIN ; tout ce qui vient de la generation (dont les affectations de
    //    secteur) n'y figure pas. Le JSON est le rendu final = generation + overrides,
    //    donc exactement ce que voient les MARs dans planning.html. S'il n'est pas publie,
    //    la consultation n'existe pour personne — la source est donc la bonne par
    //    definition. Le JSON est lu ICI, cote serveur : il ne part JAMAIS au navigateur
    //    (il contient le code d'absence brut de chaque MAR dans `status`).
    const consultations = [], docsPlan = [];
    const vus = {};                       // dedoublonnage date|mar|periode
    const anneesJ = {};
    // anneePlanning (code.gs) et non ds.slice(0,4) : les 1ers jours de janvier
    // appartiennent au planning de l'annee PRECEDENTE (cf. commentaire du helper).
    joursConsult.forEach(function (ds) { anneesJ[anneePlanning(ds)] = true; });
    Object.keys(anneesJ).forEach(function (an) {
      let doc;
      try {
        const raw = readPlanningFromDrive('planning_' + an + '.json');
        if (!raw) return;                  // annee non publiee : rien a lire
        doc = JSON.parse(raw);
      } catch (e) { return; }
      docsPlan.push(doc);                  // (30/12/2026) déjà lu : resservi aux patients lib hors secteur, sans relecture
      (doc.months || []).forEach(function (mois) {
        const jrs = mois.days || [];
        (mois.doctors || []).forEach(function (md) {
          const id = md.id;
          if (!noms[id]) return;           // MAR inactif ou inconnu
          (md.days || []).forEach(function (cell, i) {
            const j = jrs[i];
            if (!j || !j.date || joursConsult.indexOf(j.date) < 0) return;
            if (j.isWeekend || j.isFerie) return;
            const am = String((cell && cell.morning)   || '');
            const pm = String((cell && cell.afternoon) || '');
            const cs = String((cell && cell.cs)        || '');
            const _add = function (code, per) {
              const k = j.date + '|' + id + '|' + per;
              if (vus[k]) return;
              vus[k] = true;
              consultations.push({date: j.date, mar: id, cs: code, per: per});
            };
            if (am.indexOf('CS-') === 0) _add(am, 'am');
            if (pm.indexOf('CS-') === 0) _add(pm, 'pm');
            if (cs.indexOf('CS-') === 0) _add(cs, 'am');   // champ dedie (defensif)
            // MIROIR MATERNITE — mardi (dow 2) et jeudi (dow 4) matin.
            // Regle existante d'admin.html l.2586 : « la consult CS-MAT et la ligne MAT
            // sont la MEME personne, le MAR de mater fait la consult systematiquement ».
            // Elle n'est ecrite NULLE PART dans les donnees : elle est recalculee a
            // l'affichage. Sans cette reprise, l'ecran raterait toutes les consultations
            // de maternite. Sens unique, comme dans admin.html : etre en MAT implique la
            // consult, l'inverse n'est pas vrai.
            if ((j.dow === 2 || j.dow === 4) && am === 'MAT') _add('CS-MAT', 'am');
          });
        });
      });
    });
    consultations.sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.per < b.per ? -1 : 1);
    });

    // 4) Absences par MAR sur toute la fenetre.
    //    Source : GARDES_{Y} (onglet maitre : la campagne d'indispos y est recopiee
    //    par generateur_gardes.gs, et poserAbsenceLongue y ecrit CL directement).
    //    ABSENT_CODES (code.gs) = RG,V,F,CTP,CP,R,A,TP,CL — G/G2 volontairement
    //    ABSENTS de ce jeu : un MAR de garde peut assurer une intervention liberale.
    //    Trois absences ne figurent PAS dans GARDES et sont ajoutees ici, sans quoi
    //    l'ecran afficherait « disponible » a tort :
    //      TP  = jour fixe non travaille (colonne tp_jours_fixes de MEDECINS)
    //      OFF = semaine off du rythme 2/2
    //      HS  = hors periode d'activite (date_debut / date_fin)
    const FL = getMedecinFlags();
    const parAn = {};                                // annee -> {data, dateToCol}
    const _gardes = function (an) {
      if (parAn[an] === undefined) {
        const sh = ssL.getSheetByName('GARDES_' + an);
        if (!sh) { parAn[an] = null; }
        else {
          const dt = sh.getDataRange().getValues();
          const codes = {};
          for (let r = 3; r < dt.length; r++) {      // MARs des la ligne 4
            const gid = String(dt[r][0]).trim();
            if (gid) codes[gid] = dt[r];
          }
          parAn[an] = {codes: codes, col: buildDateToCol(dt, an)};
        }
      }
      return parAn[an];
    };

    const absences = {};
    const horsTotal = [];          // MAR hors service sur TOUTE la fenetre
    Object.keys(noms).forEach(function (id) {
      const liste = [];
      let nbHS = 0;
      const tpj = FL.tpJoursFixes[id];
      const dd  = FL.dateDebut[id], df = FL.dateFin[id];
      jours.forEach(function (ds) {
        let code = '';
        if (dd && ds < dd) code = 'HS';                        // pas encore en poste
        else if (df && ds >= df) code = 'HS';                  // a quitte le service
        else {
          const g = _gardes(anneePlanning(ds));   // pas ds.slice(0,4) : voir code.gs
          if (g) {
            const c = g.col[ds];
            if (c !== undefined && g.codes[id]) {
              code = String(g.codes[id][c] || '').trim().toUpperCase();
            }
          }
          if (!ABSENT_CODES.has(code)) code = '';              // present ce jour-la
          if (!code && typeof _formationsGarde_ === 'function' && _formationsGarde_().has(ds + '|' + String(id).toUpperCase())) code = 'F';   // (12/12/2026) formation la journée, 18 h ou garde gardés
          if (!code && tpj && tpj.has(new Date(ds + 'T12:00:00').getDay())) code = 'TP';
          if (!code && estSemaineOff(id, ds)) code = 'OFF';
        }
        if (code === 'HS') nbHS++;
        if (code) liste.push(avecMotifs ? {d: ds, c: code} : {d: ds});
      });
      // Hors service sur TOUS les jours de la fenetre (pas encore arrive, ou deja
      // parti) : il ne fait pas partie de l'effectif pour cette periode.
      if (nbHS === jours.length) { horsTotal.push(id); return; }
      if (liste.length) absences[id] = liste;
    });
    // ⚠️ Retirer AUSSI de `noms` et des consultations, pas seulement des absences :
    // un MAR absent de la carte d'absences serait lu comme PRESENT par le frontend
    // (« pas d'absence ce jour-la »), donc propose comme remplacant alors qu'il
    // n'est pas dans le service. C'est le faux « disponible » que l'outil doit eviter.
    horsTotal.forEach(function (id) { delete noms[id]; delete absences[id]; });
    const consultationsF = consultations.filter(function (c) { return !!noms[c.mar]; });

    // 5) MARGE LIBERALE (axe CCAM) — sert a classer les remplacants possibles.
    //    Une consultation liberale declenche un bloc : c'est le CCAM qui portera
    //    la charge, pas le NGAP. Calculee ICI et non par un appel getReleveLiberal
    //    du navigateur : cette action reste HORS de SECRETARIAT_ACTIONS. Ne sort
    //    qu'UNE valeur derivee par MAR — jamais les tarifs, pourcentages ni exces.
    //    ⚠️ Le jour ou le secretariat prend cette mission : remplacer ici la valeur
    //    par un rang (1, 2, 3…) quand avecMotifs === false. L'ordre reste, les
    //    montants disparaissent, et rien ne change dans la page.
    // (27/11/2026) Aussi l'axe NGAP : le confrère qui reprend un patient fait la consultation
    // (NGAP) ET l'anesthésie (CCAM) — les deux comptent dans ses 30 %.
    // (09/12/2026) Calcul sorti dans _rangsMarge_ (partagé avec le pilotage des consultations de l'admin).
    // Non-membre du groupement : aucun chiffre. Le masquage de la tuile ne suffit
    // pas — absences.html est une page publique, seul le serveur ferme la porte.
    const _rm = user.liberal ? _rangsMarge_() : { rangs: {}, mois: '' };
    const rangsMarge = _rm.rangs, margesMois = _rm.mois;
    // Patients lib : tout MAR du groupement libéral (27/11/2026 ; avant : droit `patlib`, le temps du test).
    let patlib = false, patients = [];
    try {
      if (_patlibDroit_(user)) { patlib = true; patients = _patlibLire_(user.id); }
    } catch (e) { patlib = false; patients = []; }   // jamais bloquant pour le reste de la page
    // (28/11/2026) « Le vrai canal est l'appel au collègue » : le DECT de chaque confrère du
    // groupement (colonne DECT de MEDECINS, la même que l'annuaire du portail). Servi aux seuls
    // MAR qui notent des patients lib — jamais au secrétariat.
    const dects = {};
    if (patlib) {
      for (let r = 1; r < medD.length; r++) {
        const idD = String(medD[r][COL_MED.ID]).trim(), d = String(medD[r][COL_MED.DECT] == null ? '' : medD[r][COL_MED.DECT]).trim();
        if (idD && d && groupement[idD] && noms[idD]) dects[idD] = d;
      }
    }
    // (26/11/2026) Export CPA : salles de mes consultations et leurs patients lib
    let salles = {}, aChoisir = [];
    if (patlib) {
      try {
        const exp = _cpaLire_();
        if (exp.length) {
          const jx = {}; exp.forEach(function (x) { jx[x.consult] = true; });
          const rs = _cpaResoudre_(user.id, _cpaConsultsJours_(Object.keys(jx)), exp, _cpaSallesLire_());
          salles = rs.salles; aChoisir = rs.aChoisir;
          patients = patients.concat(_cpaLignes_(user.id, rs.salles, exp));
          // Consultations du secteur : à valider (MAR du secteur) ou prises (elles deviennent les siennes)
          rs.pris.map(function (c) { return { date: c.date, per: c.per, cs: c.cs, mar: user.id, secteur: true }; })
            .concat(rs.secteurs.map(function (c) { return { date: c.date, per: c.per, cs: c.cs, mar: user.id, secteur: true, aValider: true, nbSecteur: c.nb, enAttente: c.enAttente }; }))
            .forEach(function (c) {
              if (joursConsult.indexOf(c.date) < 0) return;
              if (consultationsF.some(function (o) { return o.date === c.date && o.per === c.per && o.mar === user.id; })) return;
              consultationsF.push(c);
            });
          consultationsF.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.per < b.per ? -1 : 1); });
        }
      } catch (e) { salles = {}; aChoisir = []; }
    }

    // (28/11/2026) Placements au bloc des confrères du groupement, les jours de MES consultations
    // et les jours d'intervention de MES patients : sert à mettre le MAR du secteur en tête.
    let placements = {};
    if (patlib) {
      try {
        const jp = {};
        consultationsF.forEach(function (c) { if (c.mar === user.id) jp[c.date] = true; });
        patients.forEach(function (p) { if (p.mar === user.id) { jp[p.consult] = true; jp[p.bloc] = true; } });
        const garder = {};
        Object.keys(groupement).forEach(function (g) { if (noms[g] && g !== user.id) garder[g] = true; });
        if (Object.keys(jp).length) placements = _cpaPlacements_(Object.keys(jp), garder);
      } catch (e) { placements = {}; }   // confort de tri : jamais bloquant
    }

    // (30/12/2026) Patients lib hors secteur : ses signalements, son secteur mois par mois, et s'il y
    // est déjà placé (30 jours seulement, comme les postes dans le planning des MAR).
    let horsSecteur = []; const monSecteur = {};
    if (patlib) {
      try {
        horsSecteur = _libhsMiens_(user.id);
        const lim = new Date(); lim.setDate(lim.getDate() + 30);
        _libhsPlaces_(horsSecteur.filter(function (x) { return x.date <= _patlibJour_(lim); }), user.id, docsPlan);
        Object.assign(monSecteur, _libhsMonSecteur_(user.id, Object.keys(jours.reduce(function (o, d) { o[anneePlanning(d)] = true; return o; }, {}))));
      } catch (e) { /* confort : jamais bloquant */ }
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      horsSecteur: horsSecteur,    // (30/12/2026) patients lib qu'il a signalés au comité (aucun nom)
      monSecteur: monSecteur,      // 'AAAA-MM' -> secteur d'affectation du MAR connecté
      motifs: avecMotifs,          // le frontend sait s'il peut afficher un motif
      groupement: groupement,      // id -> true : membre du groupement liberal
      rangsMarge: rangsMarge,      // id -> rang (1 = le plus de place sous les 30 %), sans montant
      margesMois: margesMois,      // 'AAAA-MM' du releve utilise ('' si aucun)
      role: user.role,                       // (04/08/2026, fusion absences.html) auth + donnees en UN appel
      name: user.name || '',                 //  → le login separe devient un simple journal d'arriere-plan
      moi: user.role === 'mar' ? user.id : null,
      initials: user.role === 'mar' ? (user.initials || '') : '',   // (28/11/2026) en-tête commun : la pastille du compte montre les initiales
      jours: joursConsult,
      noms: noms,
      consultations: consultationsF,
      absences: absences,
      patlib: patlib,              // (26/11/2026) droit « patlib » : saisie des patients lib
      patients: patients,          // ses lignes (aucun nom de patient)
      dects: dects,                // (28/11/2026) id -> DECT des confrères du groupement (vide sans patlib)
      placements: placements,      // (28/11/2026) date -> id -> { am, pm } : secteurs du bloc (vide sans patlib)
      salles: salles,              // (26/11/2026) 'date|per' -> salle CPA de mes consultations
      aChoisir: aChoisir           // consultations dont la salle reste à choisir
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ══ PATIENTS LIB D'UNE CONSULTATION (26/11/2026) ══════════════════════════
   Le MAR note, pour chacune de ses consultations, ses patients lib : date
   opératoire + nombre. AUCUN NOM DE PATIENT, nulle part. S'il est absent le
   jour du geste, la page lui montre qui peut voir le patient à sa place ;
   après accord VERBAL, il le « confie » : le confrère le retrouve dans sa page.
   Prévenir le secrétariat des consultations reste un appel, hors de l'outil.
   Réservé au droit `patlib` (CONFIG / TUILES_PRIVEES), comme les autres
   tuiles réservées : le temps du test, puis ouvert au groupement.
   Le verdict (présent / absent) n'est JAMAIS enregistré : la page le
   recalcule à chaque ouverture, une absence posée après coup se voit. */
const PATLIB_ONGLET = 'PATIENTS_LIB';
const PATLIB_ENTETE = ['ID', 'MAR', 'DATE_CONSULT', 'PER', 'DATE_BLOC', 'NB', 'CONFIE_A', 'MAJ'];
function _patlibJour_(v) {
  if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
  return String(v == null ? '' : v).trim().slice(0, 10);
}
function _patlibFeuille_(creer) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(PATLIB_ONGLET);
  if (!sh && creer) {             // créé au premier patient noté, jamais avant
    sh = ss.insertSheet(PATLIB_ONGLET);
    sh.appendRow(PATLIB_ENTETE);
    sh.setFrozenRows(1);
  }
  return sh;
}
/* Ses lignes (MAR), date opératoire à venir seulement : le passé ne sert plus à rien.
   (28/11/2026, décision du responsable) CONFIE_A dit avec qui c'est réglé (identifiant d'un
   confrère, ou « - » : réglé autrement). C'est un pense-bête du MAR qui a noté la ligne :
   il n'est servi qu'à LUI, le confrère nommé ne voit rien de son côté. */
function _patlibLire_(id) {
  const sh = _patlibFeuille_(false);
  if (!sh) return [];
  const auj = _patlibJour_(new Date());
  const out = [];
  sh.getDataRange().getValues().slice(1).forEach(function (l) {
    const mar = String(l[1]).trim(), confie = String(l[6] || '').trim();
    const bloc = _patlibJour_(l[4]);
    if (!l[0] || bloc < auj) return;
    if (mar !== id) return;
    const cpa = String(l[0]).indexOf('cpa|') === 0;
    if (cpa) return;                                         // ma ligne CPA : servie par _cpaLignes_ (nombre 0 = retirée)
    out.push({ id: String(l[0]), mar: mar, consult: _patlibJour_(l[2]), per: String(l[3]).trim(),
               bloc: bloc, nb: Number(l[5]) || 1, confieA: confie, cpa: cpa });
  });
  return out;
}
/* Règle médico-légale : le geste au moins 48 h et au plus un mois après la
   consultation (même quantième le mois suivant), jamais un week-end. */
function _patlibDelai_(consult, bloc) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(consult) || !re.test(bloc)) return 'Date illisible.';
  const c = new Date(consult + 'T12:00:00'), b = new Date(bloc + 'T12:00:00');
  if (b.getDay() === 0 || b.getDay() === 6) return 'Cette date tombe un week-end.';
  const min = new Date(c); min.setDate(min.getDate() + 2);
  const max = new Date(c); max.setMonth(max.getMonth() + 1);
  if (b < min) return 'Trop tôt : la consultation doit avoir lieu au moins 48 h avant le geste.';
  if (b > max) return 'Trop tard : la consultation doit avoir lieu dans le mois qui précède le geste.';
  return '';
}
function _patlibMembre_(id) {        // actif ET membre du groupement libéral (colonne LIBERAL de MEDECINS)
  const med = _medecinsRows_();
  const col = (med[0] || []).map(function (x) { return String(x).trim().toUpperCase(); }).indexOf('LIBERAL');
  if (col < 0) return false;
  for (let r = 1; r < med.length; r++) {
    if (String(med[r][COL_MED.ID]).trim() !== id) continue;
    return String(med[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O' && String(med[r][col]).trim().toUpperCase() === 'O';
  }
  return false;
}
/* (27/11/2026) Ouvert à tout le groupement libéral (colonne LIBERAL de MEDECINS, portée
   par la session). Le droit réservé `patlib` reste reconnu. */
function _patlibDroit_(user) {
  return !!user && user.role === 'mar' && (user.liberal === true || _aDroitTuile_(user.id, 'patlib'));
}
function _act_patientsLib(R) {
  const { e, payload, action, code, user } = R;
  if (user.role !== 'mar') return _deny();
  try {
    if (!_patlibDroit_(user)) return _deny();
    const op = String(payload.op || '');
    const ok = function () {
      return ContentService.createTextOutput(JSON.stringify({ success: true, patients: _patlibLire_(user.id) }))
        .setMimeType(ContentService.MimeType.JSON);
    };
    if (op === 'ajouter') {
      const consult = String(payload.consult || ''), bloc = String(payload.bloc || '');
      const per = payload.per === 'am' ? 'am' : 'pm';
      const nb = Number(payload.nb);
      if (!(nb >= 1 && nb <= 9 && Math.floor(nb) === nb)) return _error('Nombre de patients invalide.');
      const err = _patlibDelai_(consult, bloc);
      if (err) return _error(err);
      _patlibFeuille_(true).appendRow([Utilities.getUuid(), user.id, consult, per, bloc, nb, '', new Date()]);
      return ok();
    }
    if (op === 'salle') {             // (26/11/2026) le MAR choisit sa salle CPA
      const date = String(payload.date || ''), per = payload.per === 'am' ? 'am' : 'pm', salle = String(payload.salle || '');
      const exp = _cpaLire_();
      const rs = _cpaResoudre_(user.id, _cpaConsultsJours_([date]), exp, _cpaSallesLire_());
      const prop = rs.aChoisir.filter(function (x) { return x.date === date && x.per === per; })[0];
      if (!prop || (prop.salles.indexOf(salle) < 0 && !(salle === '-' && prop.aucune))) return _error('Salle non proposée pour cette consultation.');
      _cpaSalleEcrire_(date, per, user.id, salle);
      return ok();
    }
    if (op === 'secteur') {           // (26/11/2026) consultation tenue par le secteur : « c'est moi qui la fais »
      const date = String(payload.date || ''), per = payload.per === 'am' ? 'am' : 'pm', cs = String(payload.cs || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^CS-[A-Z]+$/.test(cs)) return _error('Consultation introuvable.');
      const c = _cpaConsultsJours_([date]).filter(function (x) { return x.secteur && x.per === per && x.cs === cs; })[0];
      if (!c) return _error('Cette consultation n\'est plus tenue par le secteur.');
      const qui = _cpaSallesLire_()[date + '|' + per + '|' + cs] || '';
      if (payload.prendre) {
        if (c.membres.indexOf(user.id) < 0) return _error('Vous n\'êtes pas placé dans ce secteur ce jour-là.');
        if (qui && qui !== user.id) return _error('Un confrère a déjà pris cette consultation.');
        _cpaPrise_(date, per, cs, user.id);
      } else {
        if (qui !== user.id) return _error('Ce n\'est pas vous qui avez pris cette consultation.');
        _cpaPrise_(date, per, cs, '');
      }
      return ok();
    }
    if (String(payload.id || '').indexOf('cpa|') === 0) {   // une ligne venue de l'export CPA
      const p = String(payload.id).split('|');             // cpa|date|per|salle|bloc
      const exp = _cpaLire_();
      const x = exp.filter(function (e) { return e.consult === p[1] && e.per === p[2] && e.salle === p[3] && e.bloc === p[4]; })[0];
      if (!x) return _error('Ligne introuvable.');
      const rs = _cpaResoudre_(user.id, _cpaConsultsJours_([p[1]]), exp, _cpaSallesLire_());
      if (!_cpaASalle_(rs.salles, p[1] + '|' + p[2], p[3])) return _error('Ligne introuvable.');
      let nb = x.nb, confie;
      if (op === 'confier') {
        confie = String(payload.a || '').trim();
        if (confie !== '-' && (!confie || confie === user.id || !_patlibMembre_(confie))) return _error('Ce confrère ne fait pas partie du groupement libéral.');
      } else if (op === 'reprendre') confie = '';
      else if (op === 'supprimer') { nb = 0; confie = ''; }
      else return _error('Opération inconnue.');
      const f = _patlibFeuille_(true), lg = f.getDataRange().getValues();
      const ligne = [String(payload.id), user.id, p[1], p[2], p[4], nb, confie, new Date()];
      let n = -1;
      for (let r = 1; r < lg.length; r++) if (String(lg[r][0]) === String(payload.id)) { n = r; break; }
      if (n < 0) f.appendRow(ligne); else f.getRange(n + 1, 1, 1, 8).setValues([ligne]);
      return ok();
    }
    // Les autres opérations portent sur UNE ligne du MAR lui-même.
    const sh = _patlibFeuille_(false);
    if (!sh) return _error('Ligne introuvable.');
    const lignes = sh.getDataRange().getValues();
    let n = -1;
    for (let r = 1; r < lignes.length; r++) {
      if (String(lignes[r][0]) === String(payload.id || '')) { n = r; break; }
    }
    if (n < 0 || String(lignes[n][1]).trim() !== user.id) return _error('Ligne introuvable.');
    if (op === 'supprimer') { sh.deleteRow(n + 1); return ok(); }
    if (op === 'reprendre') { sh.getRange(n + 1, 7, 1, 2).setValues([['', new Date()]]); return ok(); }
    if (op === 'confier') {
      const a = String(payload.a || '').trim();   // « - » : réglé autrement, sans confrère nommé (28/11/2026)
      if (a !== '-' && (!a || a === user.id || !_patlibMembre_(a))) return _error('Ce confrère ne fait pas partie du groupement libéral.');
      sh.getRange(n + 1, 7, 1, 2).setValues([[a, new Date()]]);
      return ok();
    }
    return _error('Opération inconnue.');
  } catch (err) { return _error(err.message); }
}

/* ══ PATIENTS LIB HORS SECTEUR (30/12/2026) ═════════════════════════════════
   Un MAR volant, ou affecté à un autre secteur, a vu en consultation un patient lib : il le
   SIGNALE (jour, secteur, demi-journée si connue, nombre ; AUCUN NOM). Le comité le lit dans
   le volet « Patients lib signalés » en plaçant ce jour-là. Une aide : ne place personne. */
const LIBHS_ONGLET = 'LIB_HORS_SECTEUR';
const LIBHS_ENTETE = ['ID', 'MAR', 'DATE', 'PER', 'SECTEUR', 'NB', 'MAJ'];
const LIBHS_SECTEURS = ['VIS', 'ORT', 'ORL', 'END', 'CI', 'RI'];   // cardio et radio interventionnelles à part (pas au même endroit) ; pas de maternité
const LIBHS_MAX_JOURS = 92;
function _libhsLire_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LIBHS_ONGLET);
  if (!sh) return [];
  return sh.getDataRange().getValues().slice(1).map(function (l) {
    const per = String(l[3] || '').trim(), maj = l[6] instanceof Date ? _patlibJour_(l[6]) : '';
    return { id: String(l[0] || '').trim(), mar: String(l[1] || '').trim(), date: _patlibJour_(l[2]),
             per: per === 'am' || per === 'pm' ? per : '', secteur: String(l[4] || '').trim().toUpperCase(), nb: Number(l[5]) || 1, le: maj };
  }).filter(function (x) { return x.id && x.mar && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && LIBHS_SECTEURS.indexOf(x.secteur) > -1; });
}
/* Les siens, à venir seulement. */
function _libhsMiens_(id) {
  const auj = _patlibJour_(new Date());
  return _libhsLire_().filter(function (x) { return x.mar === id && x.date >= auj; })
    .map(function (x) { return { id: x.id, date: x.date, per: x.per, secteur: x.secteur, nb: x.nb, le: x.le }; });
}
/* Pour le volet du comité : même forme que les déclarations de LIBERAL_{année}, plus nb et per. */
function _libhsItems_(garder) {
  const out = {};
  try {
    _libhsLire_().forEach(function (x) {
      if (garder && !garder(x.date)) return;
      (out[x.date] = out[x.date] || []).push({ marId: x.mar, secteur: x.secteur, chirurgie: '', nb: x.nb, per: x.per });
    });
  } catch (e) { return {}; }   // confort de placement : jamais bloquant
  return out;
}
/* Y est-il déjà placé ? Lu dans les plannings publiés DÉJÀ chargés par la page (aucune lecture de plus). */
function _libhsPlaces_(liste, id, docs) {
  liste.forEach(function (x) {
    docs.forEach(function (doc) { (doc.months || []).forEach(function (mo) {
      const k = (mo.days || []).findIndex(function (d) { return d && d.date === x.date; });
      const md = k < 0 ? null : (mo.doctors || []).filter(function (d) { return d && d.id === id; })[0], c = md && (md.days || [])[k];
      if (!c) return;
      if ([['am', c.morning], ['pm', c.afternoon]].some(function (p) {
        return (!x.per || x.per === p[0]) && String(p[1] || '').split('+').map(function (t) { return t.trim(); }).indexOf(x.secteur) > -1; })) x.place = true;
    }); });
  });
}
/* 'AAAA-MM' -> secteur d'affectation d'UN MAR, lu dans l'onglet AFFECTATIONS (ID, puis janvier … décembre). */
function _libhsMonSecteur_(id, annees) {
  const out = {}, ss = SpreadsheetApp.getActiveSpreadsheet();
  annees.forEach(function (y) {
    const sh = ss.getSheetByName('AFFECTATIONS_' + y); if (!sh) return;
    sh.getDataRange().getValues().slice(1).forEach(function (l) {
      if (String(l[0] || '').trim() !== id) return;
      for (let m = 1; m <= 12; m++) out[y + '-' + String(m).padStart(2, '0')] = String(l[m] || '').trim().toUpperCase();
    });
  });
  return out;
}
function _act_libHorsSecteur(R) {
  const { payload, user } = R;
  if (user.role !== 'mar') return _deny();
  try {
    if (!_patlibDroit_(user)) return _deny();
    const op = String(payload.op || ''), ss = SpreadsheetApp.getActiveSpreadsheet();
    const ok = function () {
      return ContentService.createTextOutput(JSON.stringify({ success: true, horsSecteur: _libhsMiens_(user.id) })).setMimeType(ContentService.MimeType.JSON);
    };
    let sh = ss.getSheetByName(LIBHS_ONGLET), n = -1;
    if (op === 'modifier' || op === 'supprimer') {
      const lg = sh ? sh.getDataRange().getValues() : [];
      for (let r = 1; r < lg.length; r++) if (String(lg[r][0]) === String(payload.id || '')) { n = r; break; }
      if (n < 0 || String(lg[n][1]).trim() !== user.id) return _error('Signalement introuvable.');
      if (op === 'supprimer') { sh.deleteRow(n + 1); return ok(); }
    } else if (op !== 'ajouter') return _error('Opération inconnue.');
    const date = String(payload.date || ''), sec = String(payload.secteur || '').trim().toUpperCase(), nb = Number(payload.nb);
    const per = payload.per === 'am' || payload.per === 'pm' ? payload.per : '';
    const d = new Date(date + 'T12:00:00');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(d) || _patlibJour_(d) !== date) return _error('Date illisible.');
    if (d.getDay() === 0 || d.getDay() === 6) return _error('Cette date tombe un week-end.');
    if (date < _patlibJour_(new Date())) return _error('Cette date est passée.');
    const max = new Date(); max.setDate(max.getDate() + LIBHS_MAX_JOURS);
    if (date > _patlibJour_(max)) return _error('Cette date est trop lointaine.');
    if (LIBHS_SECTEURS.indexOf(sec) < 0) return _error('Secteur inconnu.');
    if (!(nb >= 1 && nb <= 9 && Math.floor(nb) === nb)) return _error('Nombre de patients invalide.');
    if (_libhsLire_().some(function (x) { return x.mar === user.id && x.date === date && x.per === per && x.secteur === sec && !(op === 'modifier' && x.id === String(payload.id)); }))
      return _error('Déjà signalé pour ce jour et ce secteur.');
    if (!sh) {                      // créé au premier signalement, jamais avant
      sh = ss.insertSheet(LIBHS_ONGLET); sh.appendRow(LIBHS_ENTETE); sh.setFrozenRows(1);
    }
    const ligne = [op === 'modifier' ? String(payload.id) : Utilities.getUuid(), user.id, date, per, sec, nb, new Date()];
    if (n < 0) sh.appendRow(ligne); else sh.getRange(n + 1, 1, 1, ligne.length).setValues([ligne]);
    return ok();
  } catch (err) { return _error(err.message); }
}

/* (09/12/2026) RANG de chaque MAR face à la règle des 30 % (1 = le plus de place sous les 30 %),
   d'après la plus serrée des marges CCAM et NGAP du dernier relevé. AUCUN montant ne sort : les
   montants « risquent de faire des histoires » (décision du responsable, 27/11/2026). Jamais
   bloquant : sans relevé, rangs vides. Sorti de getConsultAbsences pour servir aussi au pilotage
   des consultations de l'admin. */
function _rangsMarge_() {
  let marges = {}, margesNgap = {}, margesMois = '';
  try {
    if (typeof getReleveLiberal === 'function') {
      const rel = getReleveLiberal({});                 // annee liberale par defaut
      const its = (rel && rel.items) || [];
      if (its.length) {
        const dernier = its.map(function (i) { return i.mois; }).sort().pop();
        its.forEach(function (i) {
          if (i.mois !== dernier) return;
          // marge = T x (3 - 10p) / 7 : nulle a 30 %, negative au-dela
          if (i.tCcam !== null && i.pctCcam !== null) marges[i.marId] = i.tCcam * (3 - 10 * (i.pctCcam / 100)) / 7;
          if (i.tNgap !== null && i.tNgap !== undefined && i.pctNgap !== null && i.pctNgap !== undefined)
            margesNgap[i.marId] = i.tNgap * (3 - 10 * (i.pctNgap / 100)) / 7;
        });
        margesMois = dernier;
      }
    }
  } catch (e) { marges = {}; margesNgap = {}; margesMois = ''; }   // confort de tri : jamais bloquant
  const rangs = {};
  Object.keys(marges).concat(Object.keys(margesNgap))
    .filter(function (id, i, t) { return t.indexOf(id) === i; })
    .map(function (id) {
      const v = [marges[id], margesNgap[id]].filter(function (x) { return x !== undefined && x !== null; });
      return { id: id, m: Math.min.apply(null, v) };
    })
    .sort(function (a, b) { return b.m - a.m || (a.id < b.id ? -1 : 1); })
    .forEach(function (x, i) { rangs[x.id] = i + 1; });
  return { rangs: rangs, mois: margesMois };
}
/* ══ PILOTAGE DES CONSULTATIONS (09/12/2026) ══════════════════════════════
   Onglet Consultations de l'admin : le comité voit, pour chaque consultation qui a
   du lib à venir, le MAR qui évite d'appeler un confrère (calcul dans le navigateur,
   partage/pilotage_consult.js). Le serveur ne sert que ce que la page n'a pas : les
   patients lib de l'export CPA à venir (jour, demi-journée, salle, secteur, jour de
   bloc, nombre — ni nom, ni heure), le groupement libéral et le RANG de la règle des
   30 % (jamais un montant). Lecture seule. */
function _act_getPilotageConsult(R) {
  const { user } = R;
  if (user.role !== 'admin') return _deny();
  try {
    return ContentService.createTextOutput(JSON.stringify(_pilotageDonnees_())).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}
/* (11/12/2026) Les données du pilotage, servies au comité (onglet Consultations) ET aux
   secteurs (consultations.html, getConsultSecteur) : un seul calcul, le même résultat. */
function _pilotageDonnees_() {
    const auj = _patlibJour_(new Date());
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CPA_ONGLET);
    let importe = '';
    const lignes = [];
    if (sh) sh.getDataRange().getValues().slice(1).forEach(function (l) {
      if (!l[0]) return;
      const c = _patlibJour_(l[0]), b = _patlibJour_(l[4]);
      if (l[6] instanceof Date) { const t = Utilities.formatDate(l[6], 'Europe/Paris', "yyyy-MM-dd'T'HH:mm"); if (t > importe) importe = t; }
      if (!c || !b || c < auj || b < auj) return;
      lignes.push({ consult: c, per: String(l[1]).trim(), salle: String(l[2]).trim(), secteur: String(l[3]).trim(), bloc: b, nb: Number(l[5]) || 1 });
    });
    const medD = _medecinsRows_();
    const hdr = (medD[0] || []).map(function (x) { return String(x).trim().toUpperCase(); });
    const colLib = hdr.indexOf('LIBERAL'), groupement = {}, propre = {};
    for (let r = 1; r < medD.length; r++) {
      const id = String(medD[r][COL_MED.ID]).trim();
      if (!id || String(medD[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
      const v = colLib >= 0 ? String(medD[r][colLib]).trim().toUpperCase() : '';
      if (v === 'O') groupement[id] = true;
      else if (v === 'P') propre[id] = true;   // (09/12/2026) libéral sur son propre compte : consultation jamais remplacée
    }
    return { success: true, lignes: lignes, importe: importe,
      groupement: groupement, propre: propre, rangs: _rangsMarge_().rangs, choisies: _cpaSallesLire_(),
      suivi: _csecSuiviLire_() };   // (13/12/2026) semaines validées par les secteurs, demandes d'arbitrage ouvertes
}
/* (09/12/2026, décision du responsable) Le comité enregistre la SALLE de CPA de chaque MAR
   choisie par l'onglet Consultations (d'après les jours de bloc de ses patients lib) : même
   écriture que le choix du MAR dans « Mes consultations » (CPA_SALLES), il n'a donc plus rien
   à choisir. Sous verrou d'écriture. Rend les salles relues. */
function _act_poserSallesCpa(R) {
  const { payload, user } = R;
  if (user.role !== 'admin') return _deny();
  try {
    const re = /^\d{4}-\d{2}-\d{2}$/, ids = {};
    const medD = _medecinsRows_();
    for (let r = 1; r < medD.length; r++) { const id = String(medD[r][COL_MED.ID]).trim(); if (id) ids[id] = true; }
    const items = (payload.items || []).filter(function (x) {
      return x && re.test(String(x.date)) && (x.per === 'am' || x.per === 'pm') && ids[String(x.mar)] && /^\d{1,2}$/.test(String(x.salle));
    });
    if (!items.length) return _error('Aucune salle à enregistrer.');
    items.forEach(function (x) { _cpaSalleEcrire_(String(x.date), x.per, String(x.mar), String(x.salle)); });
    return ContentService.createTextOutput(JSON.stringify({ success: true, faites: items.length,
      refusees: (payload.items || []).length - items.length, choisies: _cpaSallesLire_() })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}
/* ══ (11/12/2026) CONSULTATIONS DES SECTEURS — page consultations.html ══════════════
   Décision du responsable (11/12/2026) : chaque secteur qui a du libéral organise
   lui-même ses consultations avec l'outil du comité (onglet Consultations), puis les
   pose directement dans le planning. Code COMMUN (CONFIG / CONSULT_CODE, rôle
   « consult ») : chacun choisit son secteur et donne ses initiales (traces).
   Les garde-fous sont tenus ICI — la page ne fait que proposer :
   - un secteur ne touche qu'à SES consultations (CS-<secteur>) ;
   - il ne retire jamais du bloc un MAR placé dans un AUTRE secteur ce demi-jour-là :
     réservé au comité. Un MAR volant, ou non placé, peut être posé ;
   - jamais un MAR absent, hors groupement libéral, en réa ou en mater, ni un jour
     passé, ni une année archivée ;
   - un MAR n'est retiré d'une consultation que s'il tient bien celle du secteur ;
   - chaque case écrite part dans les traces (« secteur ORL · AL ») et dans l'onglet
     CONSULT_SECTEURS (lu par l'admin : étiquette de la case, priorité sur une
     modification non publiée du comité) ; le planning est republié aussitôt.
   Aucun nom dans le code : les secteurs sont des codes, les MAR des identifiants. */
const CSEC_CODES = { END: 'CS-END', VIS: 'CS-VIS', ORT: 'CS-ORT', ORL: 'CS-ORL', INTER: 'CS-INTER' };
const CSEC_BLOC = { END: 'END', VIS: 'VIS', ORT: 'ORT', ORL: 'ORL', INTER: 'CI' };
const CSEC_NOMS = { END: 'endoscopie', VIS: 'viscéral', ORT: 'orthopédie', ORL: 'ORL', INTER: 'interventionnelle', CI: 'interventionnelle', REA: 'réa', MAT: 'mater' };
const CSEC_ONGLET = 'CONSULT_SECTEURS';
const CSEC_ENTETE = ['HORODATAGE', 'DATE', 'PER', 'MAR', 'SECTEUR', 'INITIALES', 'AVANT', 'APRES'];
const CSEC_ABSENTS = ['RG', 'V', 'F', 'CTP', 'CP', 'R', 'A', 'TP', 'CL'];   // les absences du calcul (partage/pilotage_consult.js)
const CSEC_INTERDITS = ['REA', 'MAT'];

function _csecToks_(v) { return String(v || '').split('+').map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean); }
function _csecIso_(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
/* Premier et dernier jour du trimestre civil d'une date (l'équité se compte par trimestre). */
function _csecTrimestre_(date) {
  const y = Number(date.slice(0, 4)), t = Math.floor((Number(date.slice(5, 7)) - 1) / 3);
  return [_csecIso_(new Date(y, t * 3, 1, 12)), _csecIso_(new Date(y, t * 3 + 3, 0, 12))];
}
/* Le planning publié des années demandées, jours [debut, fin], placements du comité déjà
   enregistrés compris (dernière couche, comme à la publication ; jamais sur une absence).
   jours[date] = { we, ferie, c: { id: [matin, après-midi, statut] } } ; init[id] ;
   aff[année][id][mois] (secteur du mois) ; dispo[année] = planning publié trouvé. */
function _csecJours_(annees, debut, fin, ov) {
  const jours = {}, init = {}, aff = {}, dispo = {};
  annees.forEach(function (y) {
    let doc = null;
    try { const raw = readPlanningFromDrive('planning_' + y + '.json'); doc = raw ? JSON.parse(raw) : null; } catch (e) { doc = null; }
    if (!doc) return;
    dispo[y] = true;
    try { const ra = readPlanningFromDrive('affectations_' + y + '.json'), a = ra ? JSON.parse(ra) : null; aff[y] = (a && (a.affectations || a)) || {}; }
    catch (e) { aff[y] = {}; }
    (doc.months || []).forEach(function (mo) {
      (mo.days || []).forEach(function (j, i) {
        if (!j || !j.date || j.date < debut || j.date > fin || anneePlanning(j.date) !== y) return;
        const o = jours[j.date] = jours[j.date] || { we: !!j.isWeekend, ferie: !!j.isFerie, c: {} };
        (mo.doctors || []).forEach(function (md) {
          if (!md || !md.id) return;
          if (!init[md.id]) init[md.id] = md.initials || md.id;
          const e = (md.days && md.days[i]) || {}, st = String(e.status || '').trim().toUpperCase();
          let am = String(e.morning || ''), pm = String(e.afternoon || '');
          const v = ov && ov[j.date] && ov[j.date][md.id];
          if (v && !CADUC_ABSENT_CODES.has(st)) { if (v.morning) am = v.morning; if (v.afternoon) pm = v.afternoon; }
          o.c[md.id] = [am, pm, e.form ? 'F' : st];   // (12/12/2026) formation la journée (18 h ou garde gardés) : absent pour les consultations
        });
      });
    });
  });
  return { jours: jours, init: init, aff: aff, dispo: dispo };
}
function _csecGroupement_() {
  const medD = _medecinsRows_(), hdr = (medD[0] || []).map(function (x) { return String(x).trim().toUpperCase(); });
  const colLib = hdr.indexOf('LIBERAL'), out = {};
  for (let r = 1; r < medD.length; r++) {
    const id = String(medD[r][COL_MED.ID]).trim();
    if (id && String(medD[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O' && colLib >= 0 && String(medD[r][colLib]).trim().toUpperCase() === 'O') out[id] = true;
  }
  return out;
}
/* Les poses des secteurs des 30 derniers jours et à venir (les plus récentes d'abord). */
function _csecPosesLire_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CSEC_ONGLET);
  if (!sh || sh.getLastRow() < 2) return [];
  const borne = _csecIso_(new Date(Date.now() - 30 * 86400000)), out = [];
  sh.getDataRange().getValues().slice(1).forEach(function (l) {
    const d = _patlibJour_(l[1]); if (!d || d < borne) return;
    if (['am', 'pm'].indexOf(String(l[2]).trim()) < 0) return;   // (13/12/2026) validations et arbitrages : lus par _csecSuiviLire_
    const h = l[0] instanceof Date ? Utilities.formatDate(l[0], 'Europe/Paris', "yyyy-MM-dd'T'HH:mm") : String(l[0]).slice(0, 16);
    out.push({ h: h, date: d, per: String(l[2]).trim(), mar: String(l[3]).trim(), secteur: String(l[4]).trim(),
               ini: String(l[5]).trim(), avant: String(l[6]).trim(), apres: String(l[7]).trim() });
  });
  return out.sort(function (a, b) { return a.h < b.h ? 1 : a.h > b.h ? -1 : 0; }).slice(0, 300);
}

/* ══ (13/12/2026, responsable) CHAQUE SECTEUR S'ORGANISE, LE COMITÉ ARBITRE ══════════════
   Les secteurs posent eux-mêmes leurs consultations ; le comité n'intervient que si un
   secteur est bloqué (MAR voulu placé dans un autre secteur) ou n'a rien validé à la date
   limite (vendredi 12 h avant la semaine — calculée par partage/pilotage_consult.js).
   Tout est écrit dans CONSULT_SECTEURS, colonne PER :
     SEM     — un secteur valide sa semaine (DATE = lundi) : « c'est fait » ;
     ARB     — demande d'arbitrage (DATE, AVANT = am|pm, APRES = le mot du secteur) ;
     ARB-FIN — demande close (APRES = « réglé » par le comité ou « retirée » par le secteur).
   La dernière ligne d'une demande décide de son état. Le comité n'a pas de téléphone « comité »
   (aucune notification ne cible le rôle admin) : il voit les demandes dans l'admin (bandeau,
   onglet Consultations). Les MAR des secteurs sont prévenus par la cloche. */
const CSEC_NOM_LONG = { END: 'Endoscopie', VIS: 'Viscéral', ORT: 'Orthopédie', ORL: 'ORL', INTER: 'Interventionnelle' };
function _csecEcrire_(lignes) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CSEC_ONGLET);
  if (!sh) { sh = ss.insertSheet(CSEC_ONGLET); sh.appendRow(CSEC_ENTETE); sh.setFrozenRows(1); }
  sh.getRange(sh.getLastRow() + 1, 1, lignes.length, CSEC_ENTETE.length).setValues(lignes);
}
function _csecHeure_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Europe/Paris', "yyyy-MM-dd'T'HH:mm") : String(v).slice(0, 16); }
/* Validations des semaines et demandes d'arbitrage encore ouvertes (jours à venir seulement). */
function _csecSuiviLire_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CSEC_ONGLET), valides = {}, arb = {};
  if (sh && sh.getLastRow() > 1) {
    const auj = _patlibJour_(new Date());
    sh.getDataRange().getValues().slice(1).forEach(function (l) {
      const type = String(l[2]).trim(), d = _patlibJour_(l[1]), sec = String(l[4]).trim();
      if (!d || !sec) return;
      if (type === 'SEM') valides[sec + '|' + d] = { ini: String(l[5]).trim(), h: _csecHeure_(l[0]) };
      else if (type === 'ARB' || type === 'ARB-FIN') {
        const per = String(l[6]).trim(), k = sec + '|' + d + '|' + per;
        if (type === 'ARB') arb[k] = { secteur: sec, date: d, per: per, ini: String(l[5]).trim(), h: _csecHeure_(l[0]), msg: String(l[7]) };
        else delete arb[k];
      }
    });
    Object.keys(arb).forEach(function (k) { if (arb[k].date < auj) delete arb[k]; });
  }
  return { valides: valides, arbitrages: Object.keys(arb).sort().map(function (k) { return arb[k]; }) };
}
function _csecJourTxt_(d) {
  const x = new Date(d + 'T12:00:00');
  return ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][x.getDay()] + ' ' + x.getDate() + '/' + ('0' + (x.getMonth() + 1)).slice(-2);
}
/* La copie rapide du comité suit (bandeau des demandes, étiquettes). */
function _csecPousser_(dates) {
  try {
    const ans = {}; (dates || []).forEach(function (d) { ans[anneePlanning(d)] = true; });
    if (!Object.keys(ans).length) ans[getActiveYear()] = true;
    Object.keys(ans).forEach(function (y) { if (typeof _miroirNoterPoussee_ === 'function') _miroirNoterPoussee_(['config_admin'], Number(y)); });
  } catch (e) {}
}
/* Les MAR d'un secteur qu'on prévient pour ses consultations : membres du groupement libéral,
   affectés à ce secteur le mois du lundi. Ouverture progressive : seuls ceux qui ont la page
   (CONFIG / TUILES_PRIVEES, clé consultsect) tant qu'elle est en essai. */
function _csecMarsDuSecteur_(sec, lundi) {
  const B = CSEC_BLOC[sec], grp = _csecGroupement_(), y = anneePlanning(lundi), m = Number(lundi.slice(5, 7));
  let aff = {};
  try { const ra = readPlanningFromDrive('affectations_' + y + '.json'), a = ra ? JSON.parse(ra) : null; aff = (a && (a.affectations || a)) || {}; } catch (e) { aff = {}; }
  return Object.keys(grp).filter(function (id) {
    const a = aff[id] || {}, v = String(a[m] || a[String(m)] || '').toUpperCase();
    return v === B && _csecOuvertA_(id);
  });
}
function _csecOuvertA_(id) { try { return _aDroitTuile_(id, 'consultsect'); } catch (e) { return false; } }

/* Après l'import du jeudi : chaque MAR d'un secteur qui a des semaines à organiser (patients
   lib, pas encore validées, date limite à venir) reçoit UNE notification. Jamais bloquant. */
function _consultAnnoncerImport_() {
  try {
    const P = _csecLimites_(), suivi = _csecSuiviLire_(), maintenant = Utilities.formatDate(new Date(), 'Europe/Paris', "yyyy-MM-dd'T'HH:mm");
    const parSec = {};
    _cpaLire_().forEach(function (l) {
      if (!CSEC_CODES[l.secteur] || l.bloc < l.consult) return;
      const lun = P.lundi(l.consult), lim = P.limite(lun);
      if (lim <= maintenant || suivi.valides[l.secteur + '|' + lun]) return;
      const o = parSec[l.secteur] = parSec[l.secteur] || {};
      o[lun] = (o[lun] || 0) + (Number(l.nb) || 1);
    });
    const parMar = {};
    Object.keys(parSec).forEach(function (sec) {
      Object.keys(parSec[sec]).sort().forEach(function (lun) {
        _csecMarsDuSecteur_(sec, lun).forEach(function (id) {
          (parMar[id] = parMar[id] || []).push(CSEC_NOM_LONG[sec] + ' : semaine du ' + _csecJourTxt_(lun).slice(5) + ' (' + parSec[sec][lun] + ' patient' + (parSec[sec][lun] > 1 ? 's' : '') + ' lib), à valider avant le ' + _csecJourTxt_(P.limite(lun).slice(0, 10)) + ' à 12 h');
        });
      });
    });
    // Un import refait (salle par salle, ou corrigé) ne renvoie pas le même message au même MAR.
    const props = PropertiesService.getScriptProperties();
    let n = 0;
    Object.keys(parMar).forEach(function (id) {
      const corps = parMar[id].join(' · '), cle = 'CSEC_ANNONCE_' + id;
      if (props.getProperty(cle) === corps) return;
      notifierPush_('Consultations à organiser', corps, './consultations.html', { id: id });
      props.setProperty(cle, corps); n++;
    });
    return n;
  } catch (e) { try { logAction('consultations des secteurs : annonce après import impossible — ' + e.message); } catch (e2) {} return 0; }
}
/* Lundi d'une date et date limite d'une semaine — mêmes règles que partage/pilotage_consult.js. */
function _csecLimites_() {
  const iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  return {
    lundi: function (date) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); },
    limite: function (lun) { const d = new Date(lun + 'T12:00:00'); d.setDate(d.getDate() - 3); return iso(d) + 'T12:00'; },
  };
}

/* ── Un secteur demande un arbitrage au comité (ou retire sa demande). ──
   payload : { secteur, initiales, date, per, message, retirer } */
function _act_demanderArbitrage(R) {
  const { payload, user } = R;
  if (user.role !== 'consult') return _deny();
  try {
    const p = payload || {}, sec = String(p.secteur || '').trim().toUpperCase();
    if (!CSEC_CODES[sec]) return _error('Secteur inconnu.');
    const ini = String(p.initiales || '').trim().toUpperCase();
    if (!/^[A-Z]{2,4}$/.test(ini)) return _error('Indiquez vos initiales (2 à 4 lettres).');
    const d = String(p.date || ''), per = p.per === 'am' || p.per === 'pm' ? p.per : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !per) return _error('Consultation illisible.');
    if (d < _patlibJour_(new Date())) return _error('Ce jour est passé.');
    const ouverte = _csecSuiviLire_().arbitrages.some(function (a) { return a.secteur === sec && a.date === d && a.per === per; });
    if (p.retirer === true) {
      if (ouverte) _csecEcrire_([[new Date(), d, 'ARB-FIN', '', sec, ini, per, 'retirée']]);
    } else {
      const msg = String(p.message == null ? '' : p.message).replace(/\s+/g, ' ').trim().slice(0, 300);
      if (!msg) return _error('Dites en un mot ce qu\'il faudrait au comité.');
      _csecEcrire_([[new Date(), d, 'ARB', '', sec, ini, per, msg]]);
    }
    _csecPousser_([d]);
    return ContentService.createTextOutput(JSON.stringify({ success: true, suivi: _csecSuiviLire_() })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}
/* ── Le comité clôt une demande (onglet Consultations) ; celui qui l'a faite est prévenu. ── */
function _act_fermerArbitrage(R) {
  const { payload, user } = R;
  if (user.role !== 'admin') return _deny();
  try {
    const p = payload || {}, sec = String(p.secteur || '').trim().toUpperCase(), d = String(p.date || ''), per = p.per;
    const a = _csecSuiviLire_().arbitrages.find(function (x) { return x.secteur === sec && x.date === d && x.per === per; });
    if (!a) return _error('Cette demande n\'est plus ouverte.');
    _csecEcrire_([[new Date(), d, 'ARB-FIN', '', sec, 'COMITE', per, 'réglé']]);
    // Celui qui a demandé : retrouvé par ses initiales (MEDECINS), prévenu par la cloche.
    const medD = _medecinsRows_();
    for (let r = 1; r < medD.length; r++) {
      if (String(medD[r][COL_MED.INITIALES]).trim().toUpperCase() !== a.ini) continue;
      try { notifierPush_('Arbitrage du comité', CSEC_NOM_LONG[sec] + ', ' + _csecJourTxt_(d) + ' ' + (per === 'am' ? 'matin' : 'après-midi') + ' : le comité a tranché.', './consultations.html', { id: String(medD[r][COL_MED.ID]).trim() }); } catch (eN) {}
      break;
    }
    _csecPousser_([d]);
    return ContentService.createTextOutput(JSON.stringify({ success: true, suivi: _csecSuiviLire_() })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ══ (15/12/2026, responsable) PRISE DE CONSULTATION D'ENDOSCOPIE — page du secrétariat ══
   prise-consultation.html : la secrétaire saisit la date de l'examen, la page propose les
   consultations d'endo (CS-END) dont le MAR sera aux endoscopies ce jour-là — c'est lui qui
   endormira le patient. Le choix des créneaux est fait par partage/creneaux_secretariat.js
   (le même que la page de démonstration) ; le serveur ne fait que servir les données.
   Ouvert au code du secrétariat (liste blanche SECRETARIAT_ACTIONS), à un MAR et au comité.
   Servi : sur 8 semaines à partir d'aujourd'hui (jours ouvrés d'une année publiée),
     · consultations — les CS-END nommées (planning publié + placements du comité enregistrés,
       dernière couche comme à la publication), des seuls membres du groupement libéral ;
     · absences — DATES SEULES, jamais le motif (même règle que getConsultAbsences) ; une
       demi-journée de vacances (VM/VA) compte la journée entière : le patient pourrait être
       endormi la demi-journée où le MAR n'est pas là (règle du responsable, 14/12/2026) ;
     · secteurLe — le(s) secteur(s) du bloc de chacun le MATIN, jour par jour (case vide : secteur du mois ;
       volant : aucun) ;
     · rang — l'ordre de la règle des 30 %, jamais un montant ;
     · noms — « Dr Nom », pour la secrétaire. */
const CREND_HORIZON_JOURS = 56;
function _act_getCreneauxEndo(R) {
  const { payload, user } = R;
  try {
    if (payload && payload.ouverture) { try { logConnexion(user); } catch (eL) {} }
    const auj = _patlibJour_(new Date());
    const finD = new Date(auj + 'T12:00:00'); finD.setDate(finD.getDate() + CREND_HORIZON_JOURS);
    const fin = _csecIso_(finD), annees = [];
    for (let y = anneePlanning(auj); y <= anneePlanning(fin); y++) annees.push(y);
    const J = _csecJours_(annees, auj, fin, loadPlanningOverrides());
    const grp = _csecGroupement_(), flags = getMedecinFlags(), medD = _medecinsRows_(), noms = {};
    const titre = function (v) { return String(v || '').trim().toLowerCase().replace(/(^|[\s'-])([a-zà-ÿ])/g, function (m, a, b) { return a + b.toUpperCase(); }); };
    for (let r = 1; r < medD.length; r++) {
      const id = String(medD[r][COL_MED.ID]).trim();
      if (!id || !grp[id]) continue;
      // NOM porte déjà le titre (« DR X », « PR X » — même règle que le reste du portail) : jamais « Dr Dr ».
      const nomBrut = String(medD[r][COL_MED.NOM] || '').trim(), pr = /^pr\.?\s+/i.test(nomBrut);
      noms[id] = (pr ? 'Pr ' : 'Dr ') + titre(nomBrut.replace(/^(dr|pr)\.?\s+/i, ''));
    }
    const baseAff = function (d, id) { const a = (J.aff[anneePlanning(d)] || {})[id] || {}; return String(a[Number(d.slice(5, 7))] || a[String(Number(d.slice(5, 7)))] || '').toUpperCase(); };
    const jours = Object.keys(J.jours).filter(function (d) { return !J.jours[d].we && !J.jours[d].ferie; }).sort();
    const consultations = [], absences = {}, secteurLe = {};
    jours.forEach(function (d) {
      Object.keys(J.jours[d].c).forEach(function (id) {
        if (!grp[id]) return;
        const c = J.jours[d].c[id], am = _csecToks_(c[0]), pm = _csecToks_(c[1]), st = String(c[2] || '').toUpperCase();
        const horsPoste = (flags.dateDebut[id] && d < flags.dateDebut[id]) || (flags.dateFin[id] && d >= flags.dateFin[id]);
        const absent = horsPoste || st === 'F' || st === 'VM' || st === 'VA' || CSEC_ABSENTS.indexOf(st) > -1
          || am.concat(pm).some(function (x) { return CSEC_ABSENTS.indexOf(x) > -1; });
        if (absent) { (absences[id] = absences[id] || []).push(d); return; }
        if (am.indexOf('CS-END') > -1) consultations.push({ date: d, per: 'am', cs: 'CS-END', mar: id });
        if (pm.indexOf('CS-END') > -1) consultations.push({ date: d, per: 'pm', cs: 'CS-END', mar: id });
        // (15/12/2026) Le MATIN seulement : le programme des endoscopies a lieu le matin. Un MAR en
        // consultation (pédiatrie…) ou volant le matin n'endormira pas le patient libéral, même s'il
        // rejoint les endos l'après-midi. Case vide matin ET après-midi : secteur du mois.
        let s = am.filter(function (x) { return x.indexOf('CS-') !== 0 && x !== 'VOLANT'; });
        if (!am.length && !pm.length) { const b = baseAff(d, id); s = b && b !== 'VOLANT' ? [b] : []; }
        s = s.filter(function (x, i) { return s.indexOf(x) === i; });
        if (s.length) (secteurLe[id] = secteurLe[id] || {})[d] = s;
      });
    });
    const rang = {};
    try { const rg = _rangsMarge_().rangs || {}; Object.keys(rg).forEach(function (id) { if (grp[id]) rang[id] = rg[id]; }); } catch (eR) {}
    return ContentService.createTextOutput(JSON.stringify({ success: true, aujourdhui: auj, jours: jours,
      consultations: consultations, absences: absences, secteurLe: secteurLe, noms: noms, rang: rang }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ── LECTURE : tout ce que la page doit avoir pour faire le MÊME calcul que l'onglet du comité. ── */
function _act_getConsultSecteur(R) {
  const { payload, user } = R;
  if (user.role !== 'consult') return _deny();
  try {
    if (payload && payload.ouverture) { try { logConnexion(user); } catch (eL) {} }
    const P = _pilotageDonnees_(), auj = _patlibJour_(new Date()), active = getActiveYear();
    let debut = _csecTrimestre_(auj)[0], fin = _csecTrimestre_(auj)[1];
    P.lignes.forEach(function (l) { [l.consult, l.bloc].forEach(function (d) { const t = _csecTrimestre_(d); if (t[0] < debut) debut = t[0]; if (t[1] > fin) fin = t[1]; }); });
    const annees = [];
    for (let y = anneePlanning(debut); y <= anneePlanning(fin); y++) annees.push(y);
    const J = _csecJours_(annees, debut, fin, loadPlanningOverrides());
    const flags = getMedecinFlags(), medD = _medecinsRows_(), mars = [];
    for (let r = 1; r < medD.length; r++) {
      const id = String(medD[r][COL_MED.ID]).trim(); if (!id) continue;
      mars.push({ id: id, actif: String(medD[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O', horsEffectif: flags.horsEffectif.has(id),
                  dateDebut: flags.dateDebut[id] || '', dateFin: flags.dateFin[id] || '' });
    }
    const notes = {}, n = loadPlanningNotes();
    Object.keys(n).forEach(function (d) { if (d >= debut && d <= fin && n[d].css) notes[d] = { css: n[d].css }; });
    const modifiables = {}; annees.forEach(function (y) { modifiables[y] = !!J.dispo[y] && y >= active; });
    delete P.success;
    return ContentService.createTextOutput(JSON.stringify({ success: true, aujourdhui: auj, active: active, pilotage: P,
      jours: J.jours, init: J.init, aff: J.aff, notes: notes, mars: mars, modifiables: modifiables, poses: _csecPosesLire_() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ── ÉCRITURE : les lignes cochées par un secteur, revérifiées une à une, puis publiées. ──
   payload : { secteur:'ORL', initiales:'AL', lignes:[{ date, per, salle, propose, remplace:{type:'mar'|'secteur', id} }] } */
function _act_poserConsultSecteur(R) {
  const { payload, user } = R;
  if (user.role !== 'consult') return _deny();
  try {
    const sec = String((payload && payload.secteur) || '').trim().toUpperCase(), code = CSEC_CODES[sec], B = CSEC_BLOC[sec];
    if (!code) return _error('Secteur inconnu.');
    const ini = String((payload && payload.initiales) || '').trim().toUpperCase();
    if (!/^[A-Z]{2,4}$/.test(ini)) return _error('Indiquez vos initiales (2 à 4 lettres).');
    const lignes = Array.isArray(payload.lignes) ? payload.lignes.slice(0, 60) : [];
    /* (13/12/2026) `valider` : les lundis des semaines que le secteur déclare organisées (« c'est fait »). */
    const valider = (Array.isArray(payload.valider) ? payload.valider : []).map(String).filter(function (d, i, t) {
      return /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + 'T12:00:00').getDay() === 1 && t.indexOf(d) === i;
    }).slice(0, 8);
    const ecrireValidations = function () {
      if (valider.length) { _csecEcrire_(valider.map(function (d) { return [new Date(), d, 'SEM', '', sec, ini, '', 'validée']; })); _csecPousser_(valider); }
    };
    if (!lignes.length && valider.length) {
      ecrireValidations();
      return ContentService.createTextOutput(JSON.stringify({ success: true, faites: 0, refus: [], valides: valider.length, poses: _csecPosesLire_(), suivi: _csecSuiviLire_() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (!lignes.length) return _error('Rien à poser.');
    // Les placements du comité encore en file chez le relais passent d'abord : la vérification lit l'état à jour.
    try { if (typeof journalAppliquer === 'function') journalAppliquer({ direct: true }); } catch (eJ) {}
    const auj = _patlibJour_(new Date()), active = getActiveYear(), re = /^\d{4}-\d{2}-\d{2}$/;
    const dates = lignes.map(function (l) { return String((l && l.date) || ''); }).filter(function (d) { return re.test(d); }).sort();
    if (!dates.length) return _error('Rien à poser.');
    const annees = []; dates.forEach(function (d) { const y = anneePlanning(d); if (annees.indexOf(y) < 0) annees.push(y); });
    const J = _csecJours_(annees, dates[0], dates[dates.length - 1], loadPlanningOverrides());
    const grp = _csecGroupement_(), flags = getMedecinFlags(), notes = loadPlanningNotes();
    const par = 'secteur ' + sec + ' · ' + ini, ecrites = {}, refus = [], journal = [], notesItems = [], salles = [], touchees = {};
    const cellule = function (d, id) { return (J.jours[d] && J.jours[d].c[id]) || null; };
    const baseAff = function (d, id) { const a = (J.aff[anneePlanning(d)] || {})[id] || {}; return String(a[Number(d.slice(5, 7))] || a[String(Number(d.slice(5, 7)))] || '').toUpperCase(); };
    const secteurs = function (d, per, id) {   // secteurs du bloc de ce demi-jour ; volant = aucun ; case vide = secteur du mois
      const c = cellule(d, id), t = c ? _csecToks_(c[per === 'am' ? 0 : 1]) : [];
      if (t.indexOf('VOLANT') > -1) return [];
      const s = t.filter(function (x) { return x.indexOf('CS-') !== 0; });
      if (s.length || t.length) return s;
      const b = baseAff(d, id); return b && b !== 'VOLANT' ? [b] : [];
    };
    const actif = function (id, d) { return (!flags.dateDebut[id] || d >= flags.dateDebut[id]) && (!flags.dateFin[id] || d < flags.dateFin[id]); };
    const ecrire = function (d, id, per, v, comment) {
      const c = cellule(d, id), avant = c[per === 'am' ? 0 : 1];
      c[per === 'am' ? 0 : 1] = v;
      const k = d + '|' + id, it = ecrites[k] = ecrites[k] || { date: d, marId: id, morning: null, afternoon: null, comment: '' };
      it[per === 'am' ? 'morning' : 'afternoon'] = v; if (comment) it.comment = comment;
      journal.push([new Date(), d, per, id, sec, ini, avant, v]);
      touchees[anneePlanning(d)] = true;
    };
    lignes.forEach(function (l) {
      const d = String((l && l.date) || ''), per = l && l.per;
      const non = function (raison) { refus.push({ date: d, per: per, raison: raison }); };
      if (!re.test(d) || (per !== 'am' && per !== 'pm')) return non('ligne illisible');
      if (d < auj) return non('jour passé');
      const y = anneePlanning(d);
      if (y < active || !J.dispo[y]) return non('jour d\'une année que cette page ne modifie pas');
      const jo = J.jours[d]; if (!jo || jo.we || jo.ferie) return non('jour non ouvré');
      const id = String((l && l.propose) || '').trim().toUpperCase(), c = cellule(d, id);
      if (!c) return non('MAR inconnu');
      const ini2 = J.init[id] || id;
      const t = _csecToks_(c[per === 'am' ? 0 : 1]);
      const lib = code === 'CS-END' && per === 'pm' && [2, 4].indexOf(new Date(d + 'T12:00:00').getDay()) > -1;
      if (t.indexOf(code) < 0) {   // à poser : toutes les règles ; s'il la tient déjà, seule sa salle peut changer
        if (!grp[id]) return non(ini2 + ' n\'est pas dans le groupement libéral');
        if (!actif(id, d) || CSEC_ABSENTS.indexOf(c[2]) > -1 || t.some(function (x) { return CSEC_ABSENTS.indexOf(x) > -1; })) return non(ini2 + ' est absent ce jour-là');
        if (t.some(function (x) { return CSEC_INTERDITS.indexOf(x) > -1; })) return non(ini2 + ' est en réa ou en mater ce jour-là');
        const autreCs = t.filter(function (x) { return x.indexOf('CS-') === 0; });
        if (autreCs.length) return non(ini2 + ' tient déjà une autre consultation ce jour-là');
        const s = secteurs(d, per, id);
        const ailleurs = s.filter(function (x) { return x !== B; });
        if (ailleurs.length) return non(ini2 + ' est placé en ' + ailleurs.map(function (x) { return CSEC_NOMS[x] || x.toLowerCase(); }).join(' + ') + ' ce jour-là : seul le comité peut le retirer de son secteur');
        if (sec === 'VIS' && s.indexOf('VIS') < 0) return non('la consultation de viscéral revient à un MAR du viscéral ce jour-là');
        ecrire(d, id, per, code, lib ? 'LIB' : '');
      }
      // Le MAR remplacé rend la consultation : il retourne à son secteur (ou au secteur du mois, sinon volant).
      const rp = l.remplace || null;
      if (rp && rp.type === 'mar') {
        const rid = String(rp.id || '').trim().toUpperCase(), rc = cellule(d, rid);
        const rt = rc ? _csecToks_(rc[per === 'am' ? 0 : 1]) : [];
        if (rid !== id && rt.indexOf(code) > -1) {
          const reste = rt.filter(function (x) { return x !== code; });
          ecrire(d, rid, per, reste.join('+') || baseAff(d, rid) || 'VOLANT', lib ? par : '');
        }
      } else if (rp && rp.type === 'secteur') {
        const css = ((notes[d] || {}).css || {})[per] || [];
        if (css.indexOf(code) > -1) {
          const nv = css.filter(function (x) { return x !== code; });
          notes[d].css[per] = nv;
          notesItems.push({ date: d, type: 'CSS', demi: per, texte: nv.join(',') });
          journal.push([new Date(), d, per, '', sec, ini, code + ' (secteur)', '']);
          touchees[y] = true;
        }
      }
      if (/^\d{1,2}$/.test(String(l.salle || ''))) salles.push([d, per, id, String(l.salle)]);
    });
    const items = Object.keys(ecrites).map(function (k) { return ecrites[k]; });
    if (items.length) savePlanningOverridesBatch(items, par);
    if (notesItems.length) {
      savePlanningNotesBatch(notesItems);
      historiser_(notesItems.map(function (x) { return { annee: anneePlanning(x.date), quoi: 'consultation du secteur devenue nominative', jour: x.date, par: par, detail: x.demi === 'am' ? 'matin' : 'après-midi' }; }));
    }
    salles.forEach(function (x) { _cpaSalleEcrire_(x[0], x[1], x[2], x[3]); });
    if (journal.length) {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      let sh = ss.getSheetByName(CSEC_ONGLET);
      if (!sh) { sh = ss.insertSheet(CSEC_ONGLET); sh.appendRow(CSEC_ENTETE); sh.setFrozenRows(1); }
      sh.getRange(sh.getLastRow() + 1, 1, journal.length, CSEC_ENTETE.length).setValues(journal);
    }
    Object.keys(touchees).forEach(function (y) {
      try { generatePlanning(Number(y)); } catch (eP) { try { logAction('consultations des secteurs : republication ' + y + ' impossible — ' + eP.message); } catch (e2) {} }
      try { if (typeof notifPlanifier === 'function') notifPlanifier(Number(y)); } catch (eN) {}
      // La copie rapide suit : planning de l'année (MAR) et config_admin (étiquettes du comité).
      try { if (typeof _miroirNoterPoussee_ === 'function') _miroirNoterPoussee_(['planning', 'config_admin'], Number(y)); } catch (eM) {}
    });
    ecrireValidations();
    return ContentService.createTextOutput(JSON.stringify({ success: true, faites: journal.length, refus: refus, valides: valider.length, poses: _csecPosesLire_(), suivi: _csecSuiviLire_() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}

/* ══ EXPORT CPA DE LA SEMAINE (26/11/2026) ═════════════════════════════════
   Le responsable importe l'export des 4 salles de CPA (page Maintenance). Le
   fichier est lu DANS LE NAVIGATEUR ; n'arrivent ici, pour chaque patient au
   régime Libéral, que : jour + demi-journée de consultation, salle, secteur,
   date opératoire, nombre. Ni nom, ni heure, ni type d'intervention.
   Une consultation du planning se rattache à sa salle : une seule salle de son
   secteur cette demi-journée (et un seul MAR de ce secteur) → automatique ;
   sinon le MAR choisit (CPA_SALLES). Les patients de la salle deviennent ses
   lignes (id « cpa|date|per|salle|bloc ») ; confier / reprendre / retirer une
   de ces lignes s'écrit dans PATIENTS_LIB sous le même id. */
const CPA_ONGLET = 'CPA_EXPORT';
const CPA_ENTETE = ['DATE_CONSULT', 'PER', 'SALLE', 'SECTEUR', 'DATE_BLOC', 'NB', 'IMPORT', 'DATE_SAISIE'];
/* (13/12/2026, responsable) DATE_SAISIE : remplie seulement sur une ligne dont la date opératoire a
   été corrigée à la main (page Maintenance) parce que celle de l'export était impossible (avant ou
   le jour de la consultation : faute de saisie dans Hôpital Manager). Elle garde la date FAUSSE :
   au réimport, un patient écarté avec la même date fausse, le même jour, la même demi-journée, la
   même salle et le même secteur reprend la correction tout seul. Si l'export n'a plus l'erreur,
   la ligne corrigée disparaît avec le reste de la salle. Les autres lecteurs ignorent la colonne. */
function _cpaFeuille_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CPA_ONGLET);
  if (!sh) { sh = ss.insertSheet(CPA_ONGLET); sh.appendRow(CPA_ENTETE); sh.setFrozenRows(1); }
  else if (String(sh.getRange(1, 8).getValue()).trim() !== 'DATE_SAISIE') sh.getRange(1, 8).setValue('DATE_SAISIE');
  return sh;
}
// Un patient écarté (date opératoire impossible) tel qu'envoyé par la page : null s'il est mal formé.
function _cpaFaux_(x) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!x) return null;
  const c = String(x.consult || ''), f = String(x.faux || x.bloc || ''), per = x.per === 'am' || x.per === 'pm' ? x.per : '';
  const salle = String(x.salle || '').trim(), sec = String(x.secteur || '');
  if (!re.test(c) || !re.test(f) || f > c || !per || !/^\d{1,2}$/.test(salle) || CPA_SECTEURS.indexOf(sec) < 0) return null;
  return { consult: c, per: per, salle: salle, secteur: sec, faux: f, nb: Math.max(1, Math.min(50, Number(x.nb) || 1)) };
}
const CPA_SALLES_ONGLET = 'CPA_SALLES';
const CPA_SALLES_ENTETE = ['DATE', 'PER', 'MAR', 'SALLE', 'MAJ'];
const CPA_SECTEURS = ['END', 'VIS', 'ORT', 'ORL', 'INTER', 'MAT'];
const CPA_BLOC = { END: 'END', VIS: 'VIS', ORT: 'ORT', ORL: 'ORL', INTER: 'CI', MAT: 'MAT', PED: 'PED' };   // consultation → secteur du bloc
function _cpaSecteur_(cs) { const c = String(cs || '').replace(/^CS-/, ''); return c === 'CI' ? 'INTER' : c; }
/* (15/12/2026) Défaut vu en production (consultation d'endo du 17/12, opérés le 21/12) : une ligne
   corrigée à la main (corrigerCpa) et une ligne de l'import pour la même consultation, la même salle et
   le même jour de bloc arrivaient séparées → deux encarts « vous serez absent » au lieu d'un, et une
   seule des deux lignes lue au moment de confier. Les lignes identiques sont désormais additionnées ici,
   pour tous les lecteurs (Mes consultations, pilotage, annonce aux secteurs). */
function _cpaLire_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CPA_ONGLET);
  if (!sh) return [];
  const out = [], vus = {};
  sh.getDataRange().getValues().slice(1).filter(function (l) { return l[0]; }).forEach(function (l) {
    const x = { consult: _patlibJour_(l[0]), per: String(l[1]).trim(), salle: String(l[2]).trim(),
                secteur: String(l[3]).trim(), bloc: _patlibJour_(l[4]), nb: Number(l[5]) || 1 };
    const k = [x.consult, x.per, x.salle, x.secteur, x.bloc].join('|');
    if (vus[k]) { vus[k].nb += x.nb; return; }
    vus[k] = x; out.push(x);
  });
  return out;
}
function _cpaSallesLire_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CPA_SALLES_ONGLET), out = {};
  if (!sh) return out;
  sh.getDataRange().getValues().slice(1).forEach(function (l) {
    if (!l[0]) return;
    const k = _patlibJour_(l[0]) + '|' + String(l[1]).trim(), mar = String(l[2]).trim(), sal = String(l[3]).trim();
    if (sal.indexOf('CS-') === 0) out[k + '|' + sal] = mar;      // consultation du secteur prise par ce MAR
    else out[k + '|' + mar] = sal;                                // salle choisie ('-' : aucune)
  });
  return out;
}
function _cpaSalleEcrire_(date, per, mar, salle) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CPA_SALLES_ONGLET);
  if (!sh) { sh = ss.insertSheet(CPA_SALLES_ONGLET); sh.appendRow(CPA_SALLES_ENTETE); sh.setFrozenRows(1); }
  const lg = sh.getDataRange().getValues();
  for (let r = 1; r < lg.length; r++) {
    if (_patlibJour_(lg[r][0]) === date && String(lg[r][1]).trim() === per && String(lg[r][2]).trim() === mar
        && String(lg[r][3]).trim().indexOf('CS-') !== 0) {
      sh.getRange(r + 1, 4, 1, 2).setValues([[salle, new Date()]]); return;
    }
  }
  sh.appendRow([date, per, mar, salle, new Date()]);
}
/* (26/11/2026) Consultation du secteur : « c'est moi qui la fais » (mar), ou plus personne (''). */
function _cpaPrise_(date, per, cs, mar) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CPA_SALLES_ONGLET);
  if (!sh) { if (!mar) return; sh = ss.insertSheet(CPA_SALLES_ONGLET); sh.appendRow(CPA_SALLES_ENTETE); sh.setFrozenRows(1); }
  const lg = sh.getDataRange().getValues();
  for (let r = lg.length - 1; r >= 1; r--) {
    if (_patlibJour_(lg[r][0]) === date && String(lg[r][1]).trim() === per && String(lg[r][3]).trim() === cs) {
      if (mar) { sh.getRange(r + 1, 3, 1, 3).setValues([[mar, cs, new Date()]]); return; }
      sh.deleteRow(r + 1);
    }
  }
  if (mar) sh.appendRow([date, per, mar, cs, new Date()]);
}
/* Une salle de `salles` (valeur : '2' ou ['2','4']) ? */
function _cpaASalle_(salles, k, salle) { const v = salles[k]; return Array.isArray(v) ? v.indexOf(salle) > -1 : v === salle; }
function _cpaAjSalle_(salles, k, salle) {
  const v = salles[k];
  if (v === undefined) salles[k] = salle;
  else if (!_cpaASalle_(salles, k, salle)) salles[k] = [].concat(v, [salle]);
}
function _cpaConsultsJours_(dates) {
  const out = [], vus = {}, ans = {};
  dates.forEach(function (d) { ans[anneePlanning(d)] = true; });
  Object.keys(ans).forEach(function (an) {
    let doc;
    try { const raw = readPlanningFromDrive('planning_' + an + '.json'); if (!raw) return; doc = JSON.parse(raw); }
    catch (e) { return; }
    const membres = {};                 // 'date|per|VIS' -> MAR placés dans ce secteur du bloc
    (doc.months || []).forEach(function (mois) {
      const jrs = mois.days || [];
      (mois.doctors || []).forEach(function (md) {
        (md.days || []).forEach(function (cell, i) {
          const j = jrs[i];
          if (!j || !j.date || dates.indexOf(j.date) < 0 || j.isWeekend || j.isFerie) return;
          const am = String((cell && cell.morning) || ''), pm = String((cell && cell.afternoon) || '');
          const add = function (code, per) {
            const k = j.date + '|' + md.id + '|' + per;
            if (vus[k]) return; vus[k] = true;
            out.push({ date: j.date, mar: md.id, cs: code, per: per });
          };
          if (am.indexOf('CS-') === 0) add(am, 'am');
          if (pm.indexOf('CS-') === 0) add(pm, 'pm');
          if ((j.dow === 2 || j.dow === 4) && am === 'MAT') add('CS-MAT', 'am');
          [['am', am], ['pm', pm]].forEach(function (x) {
            x[1].split('+').forEach(function (t) { t = t.trim(); if (t) (membres[j.date + '|' + x[0] + '|' + t] = membres[j.date + '|' + x[0] + '|' + t] || []).push(md.id); });
          });
        });
      });
    });
    // (26/11/2026) Consultation « tenue par le secteur, sans nom » (page admin, notes du
    // planning `css`) : faite par un des MAR placés dans ce secteur du bloc ce jour-là.
    Object.keys(doc.notes || {}).forEach(function (d) {
      if (dates.indexOf(d) < 0) return;
      const css = (doc.notes[d] || {}).css || {};
      ['am', 'pm'].forEach(function (per) {
        (Array.isArray(css[per]) ? css[per] : []).forEach(function (cs) {
          cs = String(cs);
          if (cs.indexOf('CS-') !== 0 || vus[d + '|' + cs + '|' + per]) return;
          vus[d + '|' + cs + '|' + per] = true;
          const bloc = CPA_BLOC[_cpaSecteur_(cs)] || '';
          out.push({ date: d, mar: '', cs: cs, per: per, secteur: true, membres: (bloc && membres[d + '|' + per + '|' + bloc]) || [] });
        });
      });
    });
  });
  return out;
}
/* (28/11/2026, décision du responsable) « Qui appeler » : priorité au MAR DU SECTEUR, avant tout
   classement lié au libéral. Pour les jours demandés, rend qui est placé dans quel secteur du bloc
   d'après le planning publié : { date: { id: { am: ['VIS'], pm: ['VIS','MAT'] } } }. Un jour dont le
   planning n'est pas encore posé ne rend rien : la page retombe alors sur l'ordre habituel. */
function _cpaPlacements_(dates, garder) {
  const out = {}, ans = {}, blocs = {};
  Object.keys(CPA_BLOC).forEach(function (k) { blocs[CPA_BLOC[k]] = true; });
  dates.forEach(function (d) { ans[anneePlanning(d)] = true; });
  Object.keys(ans).forEach(function (an) {
    let doc;
    try { const raw = readPlanningFromDrive('planning_' + an + '.json'); if (!raw) return; doc = JSON.parse(raw); }
    catch (e) { return; }
    (doc.months || []).forEach(function (mois) {
      const jrs = mois.days || [];
      (mois.doctors || []).forEach(function (md) {
        if (garder && !garder[md.id]) return;
        (md.days || []).forEach(function (cell, i) {
          const j = jrs[i];
          if (!j || !j.date || dates.indexOf(j.date) < 0) return;
          [['am', (cell && cell.morning) || ''], ['pm', (cell && cell.afternoon) || '']].forEach(function (x) {
            const t = String(x[1]).split('+').map(function (s) { return s.trim(); }).filter(function (s) { return blocs[s]; });
            if (!t.length) return;
            const o = (out[j.date] = out[j.date] || {}), m = (o[md.id] = o[md.id] || {});
            m[x[0]] = t;
          });
        });
      });
    });
  });
  return out;
}
/* Salles des consultations d'UN MAR. `choisies` : 'date|per|mar' -> salle. */
function _cpaResoudre_(id, consults, exp, choisies) {
  const salles = {}, aChoisir = [], secteurs = [], pris = [], auj = _patlibJour_(new Date());
  const candidates = function (c, sec) {
    const cand = [];
    exp.forEach(function (x) { if (x.consult === c.date && x.per === c.per && x.secteur === sec && cand.indexOf(x.salle) < 0) cand.push(x.salle); });
    return cand.sort();
  };
  consults.filter(function (c) { return c.mar === id && !c.secteur; }).forEach(function (c) {
    const sec = _cpaSecteur_(c.cs), k = c.date + '|' + c.per;
    const cand = candidates(c, sec);
    if (!cand.length) return;
    const mien = choisies[k + '|' + id];
    if (mien === '-') return;                                                              // « aucune de ces salles »
    if (mien && cand.indexOf(mien) > -1) { salles[k] = mien; return; }
    const autres = consults.filter(function (o) { return o.mar !== id && o.date === c.date && o.per === c.per && _cpaSecteur_(o.cs) === sec; });
    const coll = autres.filter(function (o) { return !o.secteur; }).map(function (o) { return o.mar; });
    const parSecteur = autres.some(function (o) { return o.secteur; });   // le secteur tient aussi une consultation : toujours demander
    const prises = coll.map(function (m) { return choisies[k + '|' + m]; }).filter(Boolean);
    const libres = cand.filter(function (s) { return prises.indexOf(s) < 0; });
    if (!parSecteur && !coll.length && cand.length === 1) { salles[k] = cand[0]; return; }                 // seul de son secteur, une seule salle
    if (!parSecteur && libres.length === 1 && coll.every(function (m) { return choisies[k + '|' + m]; })) { salles[k] = libres[0]; return; }   // les autres ont choisi
    if (libres.length) aChoisir.push(parSecteur ? { date: c.date, per: c.per, salles: libres, aucune: true } : { date: c.date, per: c.per, salles: libres });
  });
  // (26/11/2026) Consultations tenues par le secteur : la salle qui reste quand chaque MAR
  // nommé a choisi la sienne ; montrées aux MAR du secteur, à celui qui la prend ensuite.
  consults.filter(function (c) { return c.secteur; }).forEach(function (c) {
    const k = c.date + '|' + c.per, sec = _cpaSecteur_(c.cs), qui = choisies[k + '|' + c.cs] || '';
    if (qui ? qui !== id : (c.membres || []).indexOf(id) < 0) return;
    const nommes = consults.filter(function (o) { return !o.secteur && o.date === c.date && o.per === c.per && _cpaSecteur_(o.cs) === sec; }).map(function (o) { return o.mar; });
    const enAttente = !nommes.every(function (m) { return choisies[k + '|' + m]; });
    const libres = enAttente ? [] : candidates(c, sec).filter(function (s) { return nommes.every(function (m) { return choisies[k + '|' + m] !== s; }); });
    const nb = exp.filter(function (x) { return x.consult === c.date && x.per === c.per && x.secteur === sec && libres.indexOf(x.salle) > -1 && x.bloc >= auj; })
      .reduce(function (t, x) { return t + x.nb; }, 0);
    if (qui === id) { libres.forEach(function (s) { _cpaAjSalle_(salles, k, s); }); pris.push({ date: c.date, per: c.per, cs: c.cs }); }
    else {
      // (26/11/2026) Sans patient lib, on ne demande rien : ni salle du secteur avec des patients,
      // ni (en attente) aucun patient à venir dans tout ce secteur ce jour-là.
      const total = exp.filter(function (x) { return x.consult === c.date && x.per === c.per && x.secteur === sec && x.bloc >= auj; }).length;
      if (enAttente ? !total : !nb) return;
      secteurs.push({ date: c.date, per: c.per, cs: c.cs, nb: nb, enAttente: enAttente });
    }
  });
  return { salles: salles, aChoisir: aChoisir, secteurs: secteurs, pris: pris };
}
/* Les patients de mes salles, avec ce que j'en ai fait (confié, retiré). */
function _cpaLignes_(id, salles, exp) {
  const auj = _patlibJour_(new Date()), sur = {}, sh = _patlibFeuille_(false), out = [];
  if (sh) sh.getDataRange().getValues().slice(1).forEach(function (l) {
    if (String(l[0]).indexOf('cpa|') === 0 && String(l[1]).trim() === id) sur[String(l[0])] = { nb: Number(l[5]), confie: String(l[6] || '').trim() };
  });
  exp.forEach(function (x) {
    if (!_cpaASalle_(salles, x.consult + '|' + x.per, x.salle) || x.bloc < auj) return;
    const cle = 'cpa|' + x.consult + '|' + x.per + '|' + x.salle + '|' + x.bloc, o = sur[cle];
    // (28/11/2026) Ligne retirée (nombre 0) : servie quand même, grisée, pour pouvoir la remettre.
    if (o && o.nb === 0) { out.push({ id: cle, mar: id, consult: x.consult, per: x.per, bloc: x.bloc, nb: 0, nbExport: x.nb, confieA: '', cpa: true, retire: true }); return; }
    out.push({ id: cle, mar: id, consult: x.consult, per: x.per, bloc: x.bloc, nb: x.nb, confieA: o ? o.confie : '', cpa: true });
  });
  return out;
}
function _act_importCpa(R) {
  const { e, payload, action, code, user } = R;
  if (!_droitMaintenance_(user)) return _deny();
  try {
    const re = /^\d{4}-\d{2}-\d{2}$/, agg = {}, jours = {};
    let rejetees = 0;
    (payload.lignes || []).forEach(function (l) {
      const c = String(l.consult || ''), b = String(l.bloc || ''), per = l.per === 'am' ? 'am' : (l.per === 'pm' ? 'pm' : '');
      const salle = String(l.salle || '').trim(), sec = String(l.secteur || ''), nb = Number(l.nb) || 1;
      if (!re.test(c) || !re.test(b) || !per || !/^\d{1,2}$/.test(salle) || CPA_SECTEURS.indexOf(sec) < 0 || b <= c) { rejetees++; return; }   // (10/12/2026) opéré le jour de la consultation : impossible
      const k = [c, per, salle, sec, b].join('|');
      agg[k] = (agg[k] || 0) + nb; jours[c] = true;
    });
    if (!Object.keys(jours).length && !(payload.faux || []).length) return _error('Aucun patient lib reconnu dans ce fichier.');
    const sh = _cpaFeuille_();
    // Un nouvel import remplace l'ancien. (09/12/2026) Fichier d'une seule salle : `couvert` liste
    // chaque jour|salle du fichier (publics compris) et seules ces salles sont remplacées ; sans
    // `couvert` (ancienne page), tout le jour, comme avant.
    const couvert = {};
    (payload.couvert || []).forEach(function (k) { if (/^\d{4}-\d{2}-\d{2}\|\d{1,2}$/.test(String(k))) couvert[k] = true; });
    const parSalle = Object.keys(couvert).length > 0;
    const vals = sh.getDataRange().getValues(), corr = {};
    for (let r = vals.length - 1; r >= 1; r--) {
      const j = _patlibJour_(vals[r][0]);
      if (!(parSalle ? couvert[j + '|' + String(vals[r][2]).trim()] : jours[j])) continue;
      // (13/12/2026) Correction à la main d'une date impossible : retenue pour ce réimport
      const f = _patlibJour_(vals[r][7]);
      if (f) corr[[j, String(vals[r][1]).trim(), String(vals[r][2]).trim(), String(vals[r][3]).trim(), f].join('|')] = _patlibJour_(vals[r][4]);
      sh.deleteRow(r + 1);
    }
    // (13/12/2026) Patients écartés (date opératoire impossible) : corrigés d'après une correction
    // précédente, sinon renvoyés à la page qui propose de taper la vraie date.
    const aggC = {}, corrigees = [], ecartes = [];
    (payload.faux || []).forEach(function (x) {
      const e = _cpaFaux_(x);
      if (!e) return;
      jours[e.consult] = true;
      const v = corr[[e.consult, e.per, e.salle, e.secteur, e.faux].join('|')];
      if (v && v > e.consult) {
        const k = [e.consult, e.per, e.salle, e.secteur, v, e.faux].join('|');
        if (!aggC[k]) corrigees.push({ consult: e.consult, per: e.per, salle: e.salle, secteur: e.secteur, faux: e.faux, vrai: v });
        aggC[k] = (aggC[k] || 0) + e.nb;
      } else ecartes.push(e);
    });
    corrigees.forEach(function (c) { c.nb = aggC[[c.consult, c.per, c.salle, c.secteur, c.vrai, c.faux].join('|')]; });
    const maintenant = new Date();
    const lignes = Object.keys(agg).sort().map(function (k) { const p = k.split('|'); return [p[0], p[1], p[2], p[3], p[4], agg[k], maintenant, '']; })
      .concat(Object.keys(aggC).sort().map(function (k) { const p = k.split('|'); return [p[0], p[1], p[2], p[3], p[4], aggC[k], maintenant, p[5]]; }));
    if (lignes.length) sh.getRange(sh.getLastRow() + 1, 1, lignes.length, 8).setValues(lignes);
    const dates = Object.keys(jours).sort();
    if (!dates.length) return _error('Aucun patient lib reconnu dans ce fichier.');
    // Bilan : chaque salle de chaque demi-journée face aux consultations du planning
    const cons = _cpaConsultsJours_(dates), grp = {}, tous = {};
    lignes.forEach(function (l) { const k = [l[0], l[1], l[2], l[3]].join('|'); grp[k] = (grp[k] || 0) + l[5]; });
    // (09/12/2026) Nombre de salles d'un secteur : toutes celles du jour (les autres salles importées avant comprises)
    _cpaLire_().forEach(function (x) { if (dates.indexOf(x.consult) > -1) tous[[x.consult, x.per, x.salle, x.secteur].join('|')] = true; });
    const bilan = { auto: { consultations: 0, patients: 0 }, aConfirmer: { consultations: 0, patients: 0 }, sans: [] };
    Object.keys(grp).sort().forEach(function (k) {
      const p = k.split('|');
      const m = cons.filter(function (c) { return c.date === p[0] && c.per === p[1] && _cpaSecteur_(c.cs) === p[3]; }).length;
      const nbSalles = Object.keys(tous).filter(function (g) { const q = g.split('|'); return q[0] === p[0] && q[1] === p[1] && q[3] === p[3]; }).length;
      if (!m) bilan.sans.push({ date: p[0], per: p[1], salle: p[2], secteur: p[3], nb: grp[k] });
      else if (m === 1 && nbSalles === 1) { bilan.auto.consultations++; bilan.auto.patients += grp[k]; }
      else { bilan.aConfirmer.consultations++; bilan.aConfirmer.patients += grp[k]; }
    });
    const annonces = _consultAnnoncerImport_();   // (13/12/2026) les MAR des secteurs : semaines à organiser
    return ContentService.createTextOutput(JSON.stringify({ success: true, jours: dates, lignes: lignes.length, rejetees: rejetees, annonces: annonces,
      patients: lignes.reduce(function (t, l) { return t + l[5]; }, 0), bilan: bilan, corrigees: corrigees, ecartes: ecartes })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}
/* (13/12/2026, responsable) Page Maintenance : la vraie date opératoire d'un patient écarté (date de
   l'export impossible). Écrit une ligne de CPA_EXPORT avec la date fausse en DATE_SAISIE (même
   jour, demi-journée, salle, secteur et date fausse : la ligne est remplacée, jamais doublée).
   `annuler` retire la ligne. Répond si une consultation du planning accueille le patient. */
function _act_corrigerCpa(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();
  try {
    const e = _cpaFaux_(payload), annuler = payload.annuler === true, vrai = String(payload.vrai || '');
    if (!e) return _error('Patient introuvable : réimportez le fichier.');
    if (!annuler && (!/^\d{4}-\d{2}-\d{2}$/.test(vrai) || vrai <= e.consult)) return _error('La date opératoire doit être après le jour de la consultation.');
    const sh = _cpaFeuille_(), vals = sh.getDataRange().getValues();
    let ligne = 0;
    for (let r = 1; r < vals.length && !ligne; r++) {
      if (_patlibJour_(vals[r][0]) === e.consult && String(vals[r][1]).trim() === e.per && String(vals[r][2]).trim() === e.salle
          && String(vals[r][3]).trim() === e.secteur && _patlibJour_(vals[r][7]) === e.faux) ligne = r + 1;
    }
    if (annuler) { if (ligne) sh.deleteRow(ligne); }
    else {
      const l = [[e.consult, e.per, e.salle, e.secteur, vrai, e.nb, new Date(), e.faux]];
      sh.getRange(ligne || sh.getLastRow() + 1, 1, 1, 8).setValues(l);
    }
    const rattache = !annuler && _cpaConsultsJours_([e.consult]).some(function (c) { return c.date === e.consult && c.per === e.per && _cpaSecteur_(c.cs) === e.secteur; });
    return ContentService.createTextOutput(JSON.stringify({ success: true, annule: annuler, vrai: annuler ? '' : vrai, rattache: rattache })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) { return _error(err.message); }
}
