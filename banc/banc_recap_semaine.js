/* ═══ BANC — LE RÉCAP DE LA SEMAINE DANS LE MAIL DU LUNDI (30/11/2026) ═══
   Demande du responsable : le mail hebdomadaire (diagHebdo) porte, SOUS le
   diagnostic, ce qui s'est passé pendant la semaine — les nouvelles versions du
   site et l'activité des MAR, en TOTAUX seulement. On charge le VRAI code
   serveur dans un Google simulé, on remplit les onglets lus (ECHANGES, TRACES,
   CONNEXIONS, MEDECINS) avec des lignes dans et hors de la semaine, et on
   compte. Contrats éprouvés :
   - chaque total compte la semaine et seulement elle ;
   - aucun identifiant de MAR n'apparaît dans le texte ;
   - le diagnostic reste en tête, l'objet du mail ne change pas ;
   - une source qui plante donne une ligne « illisible », jamais un mail perdu ;
   - un enregistrement d'indispos réussi laisse sa ligne dans TRACES. */
const fs = require('fs'), vm = require('vm');
const stubs = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };

const FIN = new Date('2026-11-30T02:00:00+01:00');            // lundi 2 h, l'heure du mail
const J = n => new Date(FIN.getTime() - n * 864e5);           // n jours avant l'envoi
const iso = n => J(n).toISOString();
const txt = n => { const d = J(n), p = x => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':00'; };

function monde(opts) {
  opts = opts || {};
  const E = ['ID', 'CREE_LE', 'TYPE', 'ANNEE', 'DATE', 'DATE2', 'DEMANDEUR', 'RECEVEUR', 'ETAT', 'REPONDU_LE', 'RAPPEL_LE', 'INFO', 'OFFRE', 'MODE', 'SOUHAIT'];
  const e = (id, cree, type, etat, rep) => [id, cree, type, 2027, '2027-03-02', '', 'AA', 'BB', etat, rep || '', '', '', '', '', ''];
  const T = (quand, quoi, mar, par) => [quand, 2027, quoi, mar || '', '2027-03-02', '', '', par || '', ''];
  const MED_ENTETE = ['ID', 'NOM', 'INITIALES', 'ACTIF', 'QUOTITE', 'PCT', 'CODE', 'EMAIL', 'DECT', 'DD', 'DF', 'NG', 'O18', 'NWE', 'R22', 'SP', 'TPJ', 'DERNIERE_CONNEXION'];
  const med = (id, actif, dern) => { const l = new Array(MED_ENTETE.length).fill(''); l[0] = id; l[2] = id; l[3] = actif; l[17] = dern; return l; };
  const feuilles = opts.feuilles || {
    ECHANGES: [E,
      e('X1', iso(2), 'don', 'acceptee', iso(1)),
      e('X2', iso(3), 'don18', 'refusee', iso(2)),
      e('X3', iso(4), 'echange', 'attente'),
      e('X4', iso(5), 'inversion', 'expiree', iso(1)),
      e('X5', iso(10), 'echange18', 'annulee', iso(3)),       // proposé AVANT la semaine, annulé PENDANT
      e('X6', iso(12), 'don', 'acceptee', iso(9)),             // tout hors semaine
      e('X7', iso(20), 'echange', 'attente'),                  // vieux, toujours en attente : compte « aujourd'hui »
      e('B1', iso(2), 'bourse', 'attente'),                    // offre de la semaine, en vitrine
      e('B2', iso(6), 'bourse18', 'acceptee', iso(1)),         // offre de la semaine, conclue
      e('B3', iso(15), 'bourse', 'attente'),                   // vieille offre en vitrine
      e('X8', new Date(J(1)), 'don', 'sansobjet', new Date(J(0.5)))],   // instants relus en VRAIES dates par Sheets
    TRACES: [['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL'],
      T(txt(1), 'vacances posées', 'AA', 'AA'), T(txt(1), 'vacances posées', 'AA', 'AA'), T(txt(2), 'vacances posées', 'BB', 'BB'),
      T(txt(2), 'demi-journée de vacances posée (matin)', 'CC', 'CC'),
      T(txt(3), 'vacances retirées', 'AA', 'AA'),
      T(txt(9), 'vacances posées', 'DD', 'DD'),                // hors semaine
      T(txt(1), 'TP posé', 'AA', 'AA'), T(txt(1), 'TP demandé (sous réserve du comité)', 'BB', 'BB'),
      T(txt(2), 'TP validé par le comité', 'BB', 'comité (ADM)'), T(txt(2), 'TP refusé (jour fermé par le comité)', 'CC', 'comité (ADM)'),
      T(txt(3), 'demande de TP retirée', 'CC', 'CC'), T(txt(3), 'Demande de TP retirée (jour pris : G)', 'CC', 'automatique'),
      T(txt(2), 'jour fermé au TP par le comité', '', 'comité (ADM)'),
      T(txt(1), 'jour rouvert au TP automatiquement (équipe redevenue suffisante)', '', 'automatique'),
      T(txt(1), 'récupération posée', 'AA', 'automatique'), T(txt(1), 'récupération déplacée (TP d\'un collègue)', 'BB', 'automatique'),
      T(txt(2), 'indispos enregistrées', 'AA', 'AA'), T(txt(2), 'indispos enregistrées', 'AA', 'AA'), T(txt(3), 'indispos enregistrées', 'BB', 'BB'),
      T(txt(3), 'indispos enregistrées', 'CC', 'comité (ADM)'),  // geste du comité : pas une activité de MAR
      T(txt(2), 'modification : don', 'AA', 'comité (ADM)'),
      T(txt(2), 'modification : don', 'AA', 'BB (accepte la demande de AA)'),   // geste entre MAR : déjà compté dans ECHANGES
      T(J(1), 'TP posé', 'DD', 'DD')],                          // QUAND relu en vraie date
    CONNEXIONS: [['HORODATAGE', 'NOM', 'INITIALES', 'ROLE'],
      [J(1), 'x', 'AA', 'mar'], [J(1), 'x', 'AA', 'mar'], [J(2), 'x', 'BB', 'mar'],
      [J(2), 'x', '', 'admin'], [J(9), 'x', 'CC', 'mar']],
    MEDECINS: [MED_ENTETE,
      med('AA', 'O', J(1)), med('BB', 'O', J(2)), med('CC', 'O', J(9)),
      med('DD', 'O', J(20)), med('EE', 'O', ''), med('FF', 'N', J(1))]
  };
  const mails = [], appels = [];
  const feuille = (nom) => {
    if (opts.casse === nom) return { getDataRange: () => ({ getValues: () => { throw new Error('onglet cassé'); } }) };
    const data = feuilles[nom];
    return { getDataRange: () => ({ getValues: () => data }), getLastRow: () => data.length,
      getRange: (r, c, nr, nc) => ({ getValues: () => data.slice(r - 1, r - 1 + nr).map(l => l.slice(c - 1, c - 1 + nc)) }),
      appendRow: l => data.push(l), getName: () => nom };
  };
  const commits = opts.commits || [   // GitHub : le plus récent d'abord
    'v2.18.2 · GAS temps_partiel 2026-11-29.2 : validation des TP — le résultat reste affiché',
    'GAS gardes 2026-11-29.4 : jonction de deux années',
    'v2.18.1 — bourse : une proposition reçue dit sa date en toutes lettres',
    'banc : empreintes',
    'v2.18.0 — échange entre deux années (titre corrigé)',             // repoussé plus tard sous le même numéro
    'v2.18.0 — échange de gardes ou de 18 h entre deux années\n\ncorps du message ignoré'];
  const ctx = vm.createContext({ console, JSON, Date, Math, Object, Array, String, Number, RegExp, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {}, deleteProperty() {} }) },
    MailApp: { sendEmail: (a, b, c) => mails.push({ a, b, c }), getRemainingDailyQuota: () => 90 },
    UrlFetchApp: { fetch: (url, o) => { appels.push({ url: String(url), o });
      if (opts.github === 'panne') return { getResponseCode: () => 503, getContentText: () => '' };
      if (/[?&]page=1(&|$)/.test(url)) {
        const lot = (opts.pageUn || commits).map(m => ({ commit: { message: m } }));
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify(lot) };
      }
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify((opts.pageDeux || []).map(m => ({ commit: { message: m } }))) };
    } },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => feuilles[n] || opts.casse === n ? feuille(n) : null, getSpreadsheetTimeZone: () => 'Europe/Paris' }) },
    Session: { getScriptTimeZone: () => 'Europe/Paris' },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {} },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    Utilities: { formatDate: d => d.toISOString().slice(0, 10), sleep() {} },
    ContentService: { createTextOutput: () => ({ setMimeType: () => ({}) }), MimeType: { JSON: 1 } }
  });
  ctx.globalThis = ctx;
  ctx.getActiveYear = () => 2026;
  ctx.logAction = () => {};
  ctx._configRows_ = () => [['CLE', 'VALEUR']];
  vm.runInContext(fs.readFileSync('../gas/setup_annee.gs', 'utf8'), ctx);
  vm.runInContext(stubs.sourceGasTout(), ctx);
  // MEDECINS se lit par _medecinsRows_ / COL_MED (code.gs) : le vrai code, extrait
  const src = fs.readFileSync('../gas/code.gs', 'utf8');
  vm.runInContext((src.match(/^const COL_MED = Object\.freeze\(\{[^\n]*\}\);/m) || [''])[0] + '\n'
    + stubs.extraireFonction('../gas/code.gs', '_medecinsRows_'), ctx);
  ctx.getGithubToken = () => opts.jeton === undefined ? 'JETON' : opts.jeton;
  ctx._feuilles = feuilles; ctx._mails = mails; ctx._appels = appels;
  return ctx;
}

console.log('— Le bloc de la semaine —');
{
  const ctx = monde();
  V('le code expose recapSemaine', typeof ctx.recapSemaine === 'function');
  const L = ctx.recapSemaine(FIN);
  const t = L.join('\n');
  const ligne = deb => L.find(l => l.startsWith(deb)) || '';
  V('titre : la semaine du lundi au dimanche écoulés', L[0] === '══════ LA SEMAINE DU 23/11 AU 29/11 ══════', L[0]);

  console.log('  · le site');
  V('3 nouvelles versions, dans l\'ordre où elles sont sorties', /3 nouvelles versions :\n  • v2\.18\.0 — [^\n]*\n  • v2\.18\.1 — [^\n]*\n  • v2\.18\.2 — /.test(t), t);
  V('le titre d\'une version poussée deux fois est le dernier', t.includes('v2.18.0 — échange entre deux années (titre corrigé)') && !t.includes('corps du message'));
  V('le séparateur « · » est retiré du titre', t.includes('• v2.18.2 — GAS temps_partiel'));
  V('le reste en un seul total (2 envois sans version + 1 doublon)', t.includes('+ 3 autres modifications (serveur, corrections, essais)'), t);
  const a = ctx._appels[0];
  V('GitHub interrogé sur la bonne fenêtre (7 jours avant l\'envoi)', a && a.url.includes('since=' + encodeURIComponent(J(7).toISOString())) && a.url.includes('until=' + encodeURIComponent(FIN.toISOString())), a && a.url);
  V('le jeton du serveur est présenté (limite de lecture plus large)', a && a.o.headers.Authorization === 'Bearer JETON');
  V('moins de 100 envois : une seule page lue', ctx._appels.length === 1, ctx._appels.length);

  console.log('  · échanges, dons, bourse');
  V('propositions de la semaine : 3 dons (dont un relu en vraie date), 2 échanges (inversion comprise), le X5 proposé avant ne compte pas',
    ligne('Échanges et dons') === 'Échanges et dons : 5 proposés (3 dons · 2 échanges)', ligne('Échanges et dons'));
  V('suites de la semaine, par état — y compris une réponse à une vieille demande et des dates relues en vraies dates',
    L.includes('  Suites cette semaine : 1 accepté(s) · 1 refusé(s) · 1 expiré(s) · 1 annulé(s) · 1 sans objet'), L);
  V('en attente aujourd\'hui : toutes les demandes ouvertes, quel que soit leur âge (offres exclues)', L.includes('  En attente de réponse aujourd\'hui : 2'), L);
  V('bourse : 2 offres déposées, 1 conclue, 2 en vitrine aujourd\'hui', ligne('Bourse') === 'Bourse aux gardes : 2 déposée(s) · 1 conclue(s) · 2 en vitrine aujourd\'hui', ligne('Bourse'));

  console.log('  · vacances, TP, récupérations, indispos, comité');
  V('vacances : 3 jours, 1 demi-journée, 1 retiré, 3 MAR — la semaine d\'avant exclue',
    ligne('Vacances') === 'Vacances : 3 jour(s) posé(s) · 1 demi-journée(s) posée(s) · 1 jour(s) retiré(s) (3 MAR)', ligne('Vacances'));
  V('TP : chaque mouvement compté, les deux formes de retrait réunies, QUAND relu en vraie date',
    ligne('Temps partiel') === 'Temps partiel : 2 posé(s) · 1 demandé(s) au comité · 1 validé(s) · 1 refusé(s) · 2 retiré(s) (4 MAR)', ligne('Temps partiel'));
  V('jours fermés / rouverts au TP', ligne('Jours fermés') === 'Jours fermés au TP : 1 fermé(s) par le comité · 1 rouvert(s)', ligne('Jours fermés'));
  V('récupérations automatiques', ligne('Récupérations') === 'Récupérations (automatiques) : 1 posée(s) · 1 déplacée(s)', ligne('Récupérations'));
  V('indispos : 3 enregistrements des MAR (2 MAR), celui du comité exclu', ligne('Indispos') === 'Indispos : 3 enregistrements (2 MAR)', ligne('Indispos'));
  V('comité : seul le geste du comité compte, pas l\'acceptation entre MAR', ligne('Comité') === 'Comité : 1 modification du planning des gardes', ligne('Comité'));

  console.log('  · connexions');
  V('connexions : 2 MAR actifs venus sur 5, 3 connexions de MAR (admin exclu), 2 absents depuis 15 jours (dont un jamais venu), inactif ignoré',
    ligne('Connexions') === 'Connexions : 2 MAR sur 5 connectés (3 connexions) · 2 sans connexion depuis 15 jours', ligne('Connexions'));

  console.log('  · confidentialité');
  V('aucun identifiant de MAR dans le texte', !/\b(AA|BB|CC|DD|EE|FF|ADM)\b/.test(t), t);
  V('rien n\'est écrit dans le classeur (lecture seule)', ctx._feuilles.TRACES.length === 24 && ctx._feuilles.ECHANGES.length === 12);
}

console.log('— Les semaines calmes et les pannes —');
{
  const ctx = monde({ feuilles: {}, commits: ['GAS seul', 'banc seul'] });
  const L = ctx.recapSemaine(FIN);
  V('aucune version : on le dit, et le reste est compté', L.includes('Aucune nouvelle version du site cette semaine.') && L.includes('  + 2 autres modifications (serveur, corrections, essais)'), L);
  V('onglets absents : des lignes « aucun », jamais une erreur',
    L.includes('Échanges et dons : aucun.') && L.includes('Vacances : rien de posé ni de retiré') && L.includes('Temps partiel : aucun mouvement') && L.includes('Indispos : aucun enregistrement'), L);
  V('sans mouvement, les lignes facultatives disparaissent (jours fermés, récupérations, comité, bourse)',
    !L.some(l => /^(Jours fermés|Récupérations|Comité|Bourse)/.test(l)), L);

  const p = monde({ github: 'panne', casse: 'TRACES' }).recapSemaine(FIN);
  V('GitHub en panne : une ligne le dit, le reste du récap est là', p.some(l => /^Liste des versions illisible \(GitHub a répondu 503\)/.test(l)) && p.some(l => l.startsWith('Échanges et dons : 5 proposés')), p);
  V('un onglet cassé : sa ligne seule devient « illisible »', p.includes('Vacances, TP, indispos : illisible (onglet cassé).') && p.some(l => l.startsWith('Connexions :')), p);

  const sansJeton = monde({ jeton: '' });
  sansJeton.recapSemaine(FIN);
  V('sans jeton, GitHub est lu quand même (dépôt public)', sansJeton._appels.length === 1 && !sansJeton._appels[0].o.headers.Authorization);

  const cent = []; for (let i = 0; i < 100; i++) cent.push('banc ' + i);
  const pg = monde({ pageUn: cent, pageDeux: ['v2.19.0 — nouvelle chose'] });
  const Lp = pg.recapSemaine(FIN);
  V('100 envois : la page suivante est lue', pg._appels.length === 2 && Lp.includes('  • v2.19.0 — nouvelle chose') && Lp.includes('  + 100 autres modifications (serveur, corrections, essais)'), Lp);
}

console.log('— Dans le mail du lundi —');
{
  const ctx = monde();
  ctx._feuilles.CONFIG = [['CLE', 'VALEUR'], ['DIAG_EMAIL', 'moi@exemple.fr']];
  ctx._bat_ = () => {};
  ctx.diagnosticComplet = () => ({ nbErr: 0, nbWarn: 1, results: ['══ DIAGNOSTIC ══', '✅ tout va bien'] });
  ctx.diagHebdo();
  const m = ctx._mails[0];
  V('un seul mail part, à DIAG_EMAIL', ctx._mails.length === 1 && m.a === 'moi@exemple.fr');
  V('l\'objet reste celui du diagnostic', m.b === '✅ RAS (1 point(s) de vigilance) — Planning-Med', m.b);
  V('le diagnostic est en tête, le récap dessous, la signature en fin',
    m.c.startsWith('══ DIAGNOSTIC ══\n✅ tout va bien\n\n══════ LA SEMAINE DU') && m.c.indexOf('══════ LA SEMAINE DU') > m.c.indexOf('✅ tout va bien') && /Repondre a ce mail ne sert a rien\.$/.test(m.c), m.c.slice(0, 300));
  V('le récap du mail porte l\'activité', m.c.includes('── Activité des MAR (totaux) ──') && m.c.includes('── Le site ──'));

  const c2 = monde();
  c2._feuilles.CONFIG = [['CLE', 'VALEUR'], ['DIAG_EMAIL', 'moi@exemple.fr']];
  c2._bat_ = () => {};
  c2.diagnosticComplet = () => ({ nbErr: 2, nbWarn: 0, results: ['❌ deux problèmes'] });
  c2.recapSemaine = () => { throw new Error('boum'); };
  c2.diagHebdo();
  V('récap en échec : le mail du diagnostic part quand même, avec une ligne qui le dit',
    c2._mails.length === 1 && c2._mails[0].b === '❌ 2 problème(s) — Planning-Med' && c2._mails[0].c.includes('Récap de la semaine indisponible : boum'), c2._mails);
}

console.log('— La trace d\'un enregistrement d\'indispos —');
{
  const src = fs.readFileSync('../gas/indisponibilites.gs', 'utf8');
  const corps = src.slice(src.indexOf('function _act_saveIndispos(R)'), src.indexOf('function _act_saveIndisposBatch(R)'));
  V('garde-fou : le corps de saveIndispos est isolé', corps.length > 1000 && corps.includes('saveIndisposForDoctor(targetId, fusion, anneeInd)'));
  const i = corps.indexOf("quoi: 'indispos enregistrées'");
  V('la trace n\'est posée qu\'après un enregistrement réussi', i > 0 && corps.lastIndexOf('if (enregistre', i) > corps.indexOf('const enregistre = saveIndisposForDoctor'));
  V('le comité est reconnu comme tel dans la trace (pas compté comme un MAR)', corps.includes("par: user.role === 'admin' ? 'comité (' + user.id + ')' : String(targetId)"));
  V('la réponse à la page est inchangée (success)', /success: enregistre\s*\}/.test(corps));
  // la trace passe par le vrai historiser_ : même libellé que celui que le récap compte
  const ctx = monde();
  ctx._feuilles.TRACES = [['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL']];
  ctx.historiser_([{ annee: 2028, quoi: 'indispos enregistrées', mar: 'AA', par: 'AA' }]);
  const l = ctx._feuilles.TRACES[1];
  V('historiser_ écrit la ligne (QUAND horodaté, QUOI, MAR, PAR)', l && l[2] === 'indispos enregistrées' && l[3] === 'AA' && l[7] === 'AA', l);
}

console.log(`\n${ok} OK · ${ko} en échec`);
process.exit(ko ? 1 : 0);
