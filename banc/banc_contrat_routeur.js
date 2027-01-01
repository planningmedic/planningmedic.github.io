/* ═══ BANC — LE CONTRAT DES 64 ACTIONS DU ROUTEUR (14/09/2026, fondation du chantier 9) ═══
   Avant de découper Indispos.gs (un fichier par sujet, le routeur en table),
   on fige ce qui existe : chaque action, et le contrôle d'accès tel qu'il
   est écrit AUJOURD'HUI dans les `if (action === '…')`. Extrait
   automatiquement le 14/09/2026, relu à la main.
     · 'sans code'        : servie avant checkCode (getActiveYear, getAnneesDisponibles) ;
     · 'tout code valide' : n'importe quel MAR authentifié ;
     · 'admin'            : `if (user.role !== 'admin') return _deny();` en tête ;
     · 'conditionnel'     : le rôle décide du périmètre à l'intérieur (getIndispos,
                            saveIndispos : un MAR n'agit que sur lui-même).
   Quand la table du routeur sera écrite, elle devra reproduire EXACTEMENT
   cette liste : une action de plus, de moins, ou un rôle qui change fait
   échouer ce scénario. Tant qu'Indispos.gs n'est pas découpé, il vérifie
   que le fichier n'a pas bougé de son contrat entre deux sessions. */
const fs = require('fs'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); }
                         else { ko++; console.log('  ✗ ' + t, d === undefined ? '' : JSON.stringify(d)); } };
/* (15/09/2026, étape 2) Le contrat est relu depuis les CORPS eux-mêmes (inchangés
   depuis le 13/09), avec un classifieur qui ignore les commentaires. Quatre libellés
   du 13/09 étaient approximatifs — le corps n'a pas bougé, l'étiquette si :
   getOrdreVacances est « mar seulement » (`if (user.role !== 'mar') return _deny()`),
   getPoseTp et getConsultAbsences sont « conditionnel » (un MAR ne reçoit que sa part),
   deciderJourTp est « admin » (refus multi-lignes que la première lecture avait raté). */
const CONTRAT = {
  'getActiveYear'             : 'sans code',
  'getAnneesDisponibles'      : 'sans code',
  'viderCacheConfig'          : 'maintenance',
  'paieModeEmploi'            : 'maintenance',   // (26/11/2026) mail « mode d'emploi » aux secrétaires
  'envoyerNotif'              : 'maintenance',   // (07/12/2026) notification libre (page Maintenance)
  'getStatus'                 : 'tout code valide',
  'getStatsLive'              : 'tout code valide',
  'login'                     : 'tout code valide',
  'comiteAnnonce'             : 'admin',   // (01/01/2027) initiales du comité dans CONNEXIONS
  'getReliquats'              : 'admin',
  'getPointsVerif'            : 'admin',   // (17/11/2026) onglet Contrôles du comité
  'marquerPrevenu'            : 'admin',
  'savePlanningNotes'         : 'admin',   // (19/11/2026) interne et infos du jour   // (17/11/2026) case « Prévenu »
  'getNoelAnEligibles'        : 'tout code valide',
  'getIndispos'               : 'conditionnel',
  'deciderJourTpLot'          : 'admin',
  'deciderJourTp'             : 'admin',
  'getPoseTp'                 : 'conditionnel',
  'saveIndispos'              : 'conditionnel',
  'saveIndisposBatch'         : 'admin',
  'getAllIndispos'            : 'admin',
  'applyModification'         : 'admin',
  'creerEchange'              : 'tout code valide',
  'repondreEchange'           : 'tout code valide',
  'annulerEchange'            : 'tout code valide',
  'pousserEchanges'           : 'tout code valide',   // (08/12/2026)
  'deposerBourse'             : 'tout code valide',   // (25/11/2026) bourse aux gardes
  'prendreBourse'             : 'tout code valide',
  'retirerBourse'             : 'tout code valide',
  'declinerBourse'            : 'tout code valide',   // (27/11/2026) offre réservée déclinée
  'getStats'                  : 'admin',
  'generateGardes'            : 'admin',
  'getGardes'                 : 'admin',
  'getJoursFeries'            : 'admin',
  'getOrdreVacances'          : 'mar seulement',
  'getRecapPdf'               : 'mar seulement',
  'deplacerRecup'             : 'mar seulement',   // (07/12/2026) le MAR déplace sa récup de samedi
  'importCpa'                 : 'maintenance',   // (26/11/2026) export CPA de la semaine
  'corrigerCpa'               : 'maintenance',   // (13/12/2026) vraie date opératoire d'un patient écarté
  'getPilotageConsult'        : 'admin',         // (09/12/2026) onglet Consultations du comité (lecture seule)
  'poserSallesCpa'            : 'admin',         // (09/12/2026) onglet Consultations : salles de CPA choisies (sous verrou)
  'setFormationGarde'         : 'admin',         // (12/12/2026) onglet Statuts : formation la journée, 18 h ou garde gardés (sous verrou)
  'getConsultSecteur'         : 'conditionnel',  // (11/12/2026) consultations des secteurs : lecture (code partagé « consult » seul)
  'getCreneauxEndo'           : 'tout code valide',   // (15/12/2026) prise de consultation d'endoscopie (secrétariat, lecture)
  'poserConsultSecteur'       : 'conditionnel',  // (11/12/2026) consultations des secteurs : pose revérifiée (code partagé « consult » seul, sous verrou)
  'demanderArbitrage'         : 'conditionnel',  // (13/12/2026) un secteur bloqué demande au comité (code partagé « consult » seul, sous verrou)
  'fermerArbitrage'           : 'admin',         // (13/12/2026) le comité clôt une demande d'arbitrage
  'patientsLib'               : 'mar seulement',   // (26/11/2026) patients lib d'une consultation (droit patlib)   // (25/11/2026) PDF du récapitulatif
  'libHorsSecteur'            : 'mar seulement',   // (30/12/2026) patients lib hors secteur signalés au comité
  'getVacConfig'              : 'tout code valide',
  'setActiveYear'             : 'maintenance',
  'initYear'                  : 'admin',
  'publishPlanning'           : 'admin',
  'getVacValidation'          : 'admin',
  'getOverrides'              : 'admin',
  'deleteOverride'            : 'admin',
  'getAdminBootstrap'         : 'admin',
  'getMedecins'               : 'conditionnel',
  'saveMedecin'               : 'admin',
  'getAffectations'           : 'admin',
  'saveAffectations'          : 'admin',
  'getVacancesConfig'         : 'admin',
  'savePeriodes'              : 'admin',
  'saveGroupes'               : 'admin',
  'saveConfig'                : 'admin',
  'sendCodes'                 : 'maintenance',
  'mailNonLus'                : 'admin',
  'mailListe'                 : 'admin',
  'mailMessage'               : 'admin',
  'diagComplet'               : 'maintenance',
  'miroirSyncMaintenant'      : 'maintenance',   // (18/11/2026) synchronisation complète à la demande
  'republierPlanning'         : 'maintenance',   // (25/11/2026) republier le planning depuis la page Maintenance
  'solveurLancer'             : 'maintenance',   // (18/11/2026) solveur exact : lancer le calcul
  'solveurEtat'               : 'maintenance',   // (18/11/2026) solveur exact : état
  'solveurAppliquer'          : 'maintenance',   // (18/11/2026) solveur exact : essai à blanc ou application
  'solveurRecaps'             : 'maintenance',   // (27/11/2026) solveur exact : récapitulatifs depuis la page Maintenance
  'recupsReparer'             : 'maintenance',   // (11/11/2026) récupérations de samedi : aperçu puis réparation
  'archiveYear'               : 'maintenance',
  'cloturerAnnee'             : 'maintenance',   // (15/11/2026) clôture d'année en un appel
  'clotureVerifier'           : 'maintenance',   // (15/11/2026) répétition à blanc de la clôture
  'saveAffectationsMar'       : 'admin',
  'addMedecinToGroupe'        : 'admin',
  'resetCodeMar'              : 'admin',
  'sendCodesMar'              : 'conditionnel',
  'getConflitsAll'            : 'admin',
  'envoyerRecapIndispos'      : 'admin',
  'setIndisposYear'           : 'admin',
  'staffTermine'              : 'admin',
  'clearIndisposYear'         : 'maintenance',
  'savePlanningOverride'      : 'admin',
  'savePlanningOverridesBatch': 'admin',
  'getPanneauSemaine'         : 'admin',
  'getMARsDispoJour'          : 'admin',
  'setDailyStatus'            : 'admin',
  'poserAbsenceLongue'        : 'admin',
  'getAbsencesLongues'        : 'admin',
  'annulerAbsenceLongue'      : 'admin',
  'getConsultAbsences'        : 'conditionnel',
  'getPlanningJson'           : 'tout code valide',
  'getAffectationsJson'       : 'tout code valide',
  // (18/10/2026) Vue paie : le corps admet le code paie, le comité et le MAR qui a la tuile cachée.
  'getPlanningPaie'           : 'conditionnel',
  // (24/10/2026) Application immédiate du journal, demandée par la page admin après un dépôt.
  'journalAppliquerMaintenant': 'admin',
  /* (01/11/2026) Outils de maintenance retirés au comité : diagComplet, viderCacheConfig
     et sendCodes passent au rôle `maintenance` (seul le MAR qui a la tuile cachée) ;
     getMedecins et sendCodesMar deviennent `conditionnel` (comité OU maintenance) —
     l'assistant d'arrivée d'un MAR et l'onglet Équipe les utilisent toujours. */
};
function classer(fn, tout) {
  /* admin : refus hors comité en tête (1 ou plusieurs lignes) ; mar seulement : refus
     hors MAR en tête ; conditionnel : le rôle décide du périmètre à l'intérieur ;
     sinon tout code valide. Les commentaires sont retirés avant lecture. */
  const k = tout.indexOf('function ' + fn + '('); if (k < 0) return 'FONCTION ABSENTE';
  let prof = 0, j = tout.indexOf('{', k); for (; j < tout.length; j++) { if (tout[j] === '{') prof++; else if (tout[j] === '}') { prof--; if (!prof) break; } }
  const sans = tout.slice(k, j + 1).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const l = sans.split('\n').slice(2).map(x => x.trim()).filter(Boolean);
  for (const x of l.slice(0, 3)) { if (/^if \(user\.role !== 'admin'\)/.test(x)) return 'admin'; if (/^if \(user\.role !== 'mar'\)/.test(x)) return 'mar seulement';
    if (/^if \(!_droitMaintenance_\(user\)\) return _deny\(\);/.test(x)) return 'maintenance'; }
  if (/if \([^)]*user\.role/.test(sans) || /user\.role\s*[!=]==/.test(sans)) return 'conditionnel';
  return 'tout code valide';
}
function contratActuel() {
  /* (15/09/2026 — étape 2) Le routeur est une TABLE : _actions_() dans Indispos.gs
     (ou routeur.gs), une ligne par action avec son rôle déclaré et sa fonction
     _act_<nom>, dont le corps vit dans un fichier métier. Le contrat se lit dans la
     table ; et pour chaque action on relit le corps pour vérifier que le contrôle de
     rôle qui s'y trouve dit la même chose que la déclaration. */
  const cands = ['routeur.gs', 'Indispos.gs'].map(f => path.join(__dirname, '..', 'gas', f)).filter(fs.existsSync);
  const src = fs.readFileSync(cands[0], 'utf8');
  const tout = require('./stubs').sourceGasTout();
  const out = {}, corps = {};
  const reTable = /"(\w+)"\s*:\s*\{\s*role:\s*'([^']+)'\s*,\s*fn:\s*(_act_\w+)\s*\}/g; let m;
  while ((m = reTable.exec(src))) {
    out[m[1]] = m[2];
    const k = tout.indexOf('function ' + m[3] + '(');
    const fen = k >= 0 ? tout.slice(k, k + 700) : '';
    corps[m[1]] = classer(m[3], tout);
  }
  return { fichier: path.basename(cands[0]), actions: out, corps };
}
console.log('═══ Le routeur répond au contrat des 72 actions ═══');
const { fichier, actions, corps } = contratActuel();
const attendu = Object.assign({}, CONTRAT, { getActiveYear: 'sans code', getAnneesDisponibles: 'sans code' });
V('le routeur est lu dans ' + fichier, !!fichier);
V('102 actions, ni plus ni moins', Object.keys(actions).length === 102, Object.keys(actions).length);   // (30/12/2026) + libHorsSecteur · (15/12/2026) + getCreneauxEndo · (13/12/2026) + demanderArbitrage, + fermerArbitrage · (13/12/2026) + corrigerCpa · (12/12/2026) + setFormationGarde · (11/12/2026) + getConsultSecteur, + poserConsultSecteur · (09/12/2026) + staffTermine · (09/12/2026) + getPilotageConsult, + poserSallesCpa · (08/12/2026) + pousserEchanges · (07/12/2026) + envoyerNotif · (07/12/2026) + deplacerRecup · (27/11/2026) + decline, + solveurRecapsrBourse · (26/11/2026) + importCpa · (26/11/2026) + patientsLib · (26/11/2026) + paieModeEmploi · (25/11/2026) + getRecapPdf, + trois actions de la bourse aux gardes, + republierPlanning
const manquantes = Object.keys(attendu).filter(a => !(a in actions));
const enTrop = Object.keys(actions).filter(a => !(a in attendu));
V('aucune action du contrat ne manque', manquantes.length === 0, manquantes);
V('aucune action hors contrat', enTrop.length === 0, enTrop);
const roleChange = Object.keys(attendu).filter(a => actions[a] && actions[a] !== attendu[a]).map(a => a + ': ' + attendu[a] + ' → ' + actions[a]);
V('chaque action garde exactement son contrôle d\'accès', roleChange.length === 0, roleChange);
V('exactement deux actions sans code : les listes d\'années', Object.values(actions).filter(r => r === 'sans code').length === 2);
V('50 actions réservées au comité', Object.values(actions).filter(r => r === 'admin').length === 50, Object.values(actions).filter(r => r === 'admin').length);
V('exactement dix-sept actions de maintenance : diagnostic, cache, synchronisation, envoi groupé des codes, réparation des récupérations, les cinq de la clôture d\'année (15/11/2026) et les quatre du solveur exact (18/11 et 27/11/2026), le mode d\'emploi aux secrétaires (26/11/2026), l\'import de l\'export CPA (26/11/2026)',
  JSON.stringify(Object.keys(actions).filter(a => actions[a] === 'maintenance').sort()) === JSON.stringify(['archiveYear', 'clearIndisposYear', 'clotureVerifier', 'cloturerAnnee', 'corrigerCpa', 'diagComplet', 'envoyerNotif', 'importCpa', 'miroirSyncMaintenant', 'paieModeEmploi', 'recupsReparer', 'republierPlanning', 'sendCodes', 'setActiveYear', 'solveurAppliquer', 'solveurEtat', 'solveurLancer', 'solveurRecaps', 'viderCacheConfig']),
  Object.keys(actions).filter(a => actions[a] === 'maintenance'));
{ /* La porte de maintenance n'admet QUE le MAR qui a la tuile : ni le comité, ni un MAR sans la clé. */
  const tout = require('./stubs').sourceGasTout();
  const k = tout.indexOf('function _droitMaintenance_('); const corpsM = k < 0 ? '' : tout.slice(k, tout.indexOf('\n}', k));
  V('_droitMaintenance_ exige un MAR ET la tuile `maintenance`',
    /user\.role === 'mar'/.test(corpsM) && /_aDroitTuile_\(user\.id, 'maintenance'\)/.test(corpsM) && !/'admin'/.test(corpsM), corpsM.slice(0, 200)); }
const desaccords = Object.keys(actions).filter(a => actions[a] !== 'sans code' && corps[a] !== actions[a]).map(a => a + ': table=' + actions[a] + ' corps=' + corps[a]);
V('pour chaque action, le rôle DÉCLARÉ dans la table est celui que le CORPS vérifie', desaccords.length === 0, desaccords);
V('chaque fonction _act_ existe dans le code métier', !Object.values(corps).includes('FONCTION ABSENTE'));
V('plus aucun « if (action === … ) » : le routeur est une table', !/if \(action === '/.test(fs.readFileSync(path.join(__dirname, '..', 'gas', fichier), 'utf8')));
console.log('\n' + ok + ' OK · ' + ko + ' en échec');
if (ko) process.exit(1);
