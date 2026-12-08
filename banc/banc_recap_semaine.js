/* ═══ BANC — LE RÉCAP DE LA SEMAINE DANS LE MAIL DU LUNDI (30/11/2026) ═══
   Demande du responsable : le mail hebdomadaire (diagHebdo) porte, SOUS le
   diagnostic, ce qui s'est passé pendant la semaine — les nouvelles versions du
   site et l'activité des MAR, en TOTAUX seulement. On charge le VRAI code
   serveur dans un Google simulé, on remplit les onglets lus (ECHANGES, TRACES,
   CONNEXIONS, MEDECINS) avec des lignes dans et hors de la semaine, et on
   compte. Contrats éprouvés :
   - chaque total compte la semaine et seulement elle ;
   - aucun identifiant de MAR n'apparaît dans le texte ;
   - mail mis en page : état, points à traiter, tuiles avec la semaine d'avant,
     nouveautés, diagnostic résumé ; version texte jointe ;
   - une source qui plante donne une ligne « illisible », jamais un mail perdu ;
   - un enregistrement d'indispos réussi laisse sa ligne dans TRACES. */
const fs = require('fs'), vm = require('vm');
const stubs = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };

const FIN = new Date('2026-11-30T02:00:00+01:00');            // lundi 2 h, l'heure du mail
const J = n => new Date(FIN.getTime() - n * 864e5);           // n jours avant l'envoi
/* (01/12/2026) Le code exécuté voit « maintenant » = FIN (lundi 30/11, 2 h), quel
   que soit le jour du banc : diagHebdo() lit l'horloge pour nommer la semaine et
   l'âge des demandes en attente — le banc lancé le mardi 1/12 attendait la semaine
   du 23 au 29/11 et recevait celle du 24 au 30/11. */
const DateFIN = (function () {
  function D(...a) { return a.length ? new Date(...a) : new Date(FIN.getTime()); }
  D.prototype = Date.prototype; D.now = () => FIN.getTime(); D.UTC = Date.UTC; D.parse = Date.parse;
  return D;
})();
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
  const ctx = vm.createContext({ console, JSON, Date: DateFIN, Math, Object, Array, String, Number, RegExp, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {}, deleteProperty() {} }) },
    MailApp: { sendEmail: (a, b, c) => mails.push(typeof a === 'object' ? a : { to: a, subject: b, body: c }), getRemainingDailyQuota: () => 90 },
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


const DIAG = ['══ 1 · Ce que les MARs voient est-il juste et à jour ? ══',
  '── Site déployé (le dépôt est-il en ligne ?) ─────', '✅ Le site sert le dernier dépôt',
  '── Version du site ─────', '✅ v2.18.3 partout',
  '══ 2 · Les automatismes tournent-ils ? ══',
  '── Sauvegarde automatique ─────', '⚠️ Dernière sauvegarde il y a 8 jours',
  '── Environnement ─────', '✅ fuseau', '✅ quota',
  '══ 3 · Les données sont-elles saines ? ══',
  '── Gardes 2027 ─────', '❌ Jour sans garde Réa : 2027-03-26', '✅    → LE GESTE : poser une garde ce jour-là dans GARDES_2027.', '✅ repos présents',
  '── Équipe ─────', '✅ MEDECINS complet',
  '────────────────', '❌ 1 problème · ⚠️ 1', 'ℹ️ Diagnostic exécuté en 12 s'];

console.log('— Les données de la semaine —');
{
  const ctx = monde();
  V('le code expose recapSemaine', typeof ctx.recapSemaine === 'function');
  const R = ctx.recapSemaine(FIN), A = R.cur, P = R.prev;
  V('fenêtre : 7 jours avant l\'envoi, veille = dimanche', R.debut.getTime() === J(7).getTime() && ctx._recapJour_(R.veille) === '29/11');

  console.log('  · le site');
  V('3 versions dans l\'ordre de sortie', R.site.versions.map(x => x.v).join() === '2.18.0,2.18.1,2.18.2', R.site.versions);
  V('version poussée deux fois : le dernier titre', R.site.versions[0].t === 'Échange entre deux années (titre corrigé)', R.site.versions[0]);
  V('titre nettoyé du jargon « GAS … : » et capitalisé', R.site.versions[2].t === 'Validation des TP — le résultat reste affiché', R.site.versions[2]);
  V('le reste en un total (2 envois + 1 doublon)', R.site.autres === 3, R.site.autres);
  const a = ctx._appels[0];
  V('GitHub interrogé sur la semaine écoulée', a.url.includes('since=' + encodeURIComponent(J(7).toISOString())) && a.url.includes('until=' + encodeURIComponent(FIN.toISOString())));
  V('jeton présenté', a.o.headers.Authorization === 'Bearer JETON');

  console.log('  · échanges, dons, bourse');
  V('3 dons (dont un relu en vraie date), 2 échanges (inversion comprise) ; X5 proposé avant ne compte pas', A.ech.don === 3 && A.ech.echange === 2, A.ech);
  V('suites de la semaine par état', A.ech.acceptee === 1 && A.ech.refusee === 1 && A.ech.expiree === 1 && A.ech.annulee === 1 && A.ech.sansobjet === 1, A.ech);
  V('en attente aujourd\'hui : 2, la plus ancienne a 20 jours', A.ech.attente === 2 && A.ech.plusAncienJ === 20, A.ech);
  V('bourse : 1 garde + 1 18 h déposées, 1 prise, 2 en vitrine', A.bourse.garde === 1 && A.bourse.h18 === 1 && A.bourse.prises === 1 && A.bourse.vitrine === 2, A.bourse);
  V('semaine d\'avant : 1 échange (X5) et 1 don (X6) proposés, X6 accepté ; B3 (15 j) hors fenêtre', P.ech.don === 1 && P.ech.echange === 1 && P.ech.acceptee === 1 && P.bourse.garde === 0, [P.ech, P.bourse]);

  console.log('  · vacances, TP, indispos, automatique, comité');
  V('vacances : 3 jours, 1 demi-journée, 1 retiré, 3 MAR', A.vac.pose === 3 && A.vac.demi === 1 && A.vac.retire === 1 && A.vac.mars === 3, A.vac);
  V('vacances semaine d\'avant : 1 jour', P.vac.pose === 1, P.vac);
  V('TP : 2 posés (un QUAND en vraie date), 1 demandé, 1 validé, 1 refusé, 2 retirés, 4 MAR', A.tp.pose === 2 && A.tp.demande === 1 && A.tp.valide === 1 && A.tp.refuse === 1 && A.tp.retire === 2 && A.tp.mars === 4, A.tp);
  V('indispos : 3 enregistrements par 2 MAR, celui du comité exclu', A.ind.n === 3 && A.ind.mars === 2, A.ind);
  V('automatique : 1 récup posée, 1 déplacée, 1 jour de TP rouvert', A.auto.rPose === 1 && A.auto.rDeplace === 1 && A.auto.jtpRouvert === 1, A.auto);
  V('comité : 1 modification (pas l\'acceptation entre MAR), 1 jour fermé', A.comite.modif === 1 && A.comite.jtpFerme === 1, A.comite);

  console.log('  · connexions');
  V('2 MAR venus sur 5 actifs, 3 connexions (admin exclu), 2 absents depuis 15 j', A.cnx.mars === 2 && A.cnx.actifs === 5 && A.cnx.n === 3 && A.cnx.absents15 === 2, A.cnx);
  V('jour de pic : celui qui compte le plus de connexions', A.cnx.pic === ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'][J(1).getDay()], A.cnx.pic);
  V('semaine d\'avant : 1 MAR venu (CC)', P.cnx.mars === 1 && P.cnx.n === 1, P.cnx);
  V('rien n\'est écrit dans le classeur', ctx._feuilles.TRACES.length === 24 && ctx._feuilles.ECHANGES.length === 12);
}

console.log('— Le diagnostic lu par chapitres —');
{
  const ctx = monde();
  const D = ctx._recapLireDiag_(DIAG);
  V('3 chapitres, titres sans numéro ni ══, « MAR » invariable', D.chapitres.length === 3 && D.chapitres[0].titre === 'Ce que les MAR voient est-il juste et à jour ?', D.chapitres.map(c => c.titre));
  V('les ✅ comptés par chapitre, la ligne de geste exclue', D.chapitres.map(c => c.ok).join() === '2,2,2', D.chapitres.map(c => c.ok));
  V('un point ⚠️ et un ❌, avec son geste attaché', D.points.length === 2 && D.points[1].niv === 'err' && D.points[1].geste === 'poser une garde ce jour-là dans GARDES_2027.', D.points);
  V('sections en ordre : nom court, sans la parenthèse ; une section à problème en est exclue',
    D.chapitres[0].sections.filter(s => !s.pb).map(s => s.nom).join('|') === 'Site déployé|Version du site' && D.chapitres[2].sections.filter(s => !s.pb).map(s => s.nom).join('|') === 'Équipe', D.chapitres.map(c => c.sections));
  V('le résumé final et le chrono restent hors chapitres', D.chapitres[2].points.length === 1);
}

console.log('— Le mail du lundi —');
const envoyer = (opts, diag) => {
  const ctx = monde(opts);
  ctx._feuilles.CONFIG = [['CLE', 'VALEUR'], ['DIAG_EMAIL', 'moi@exemple.fr']];
  ctx._bat_ = () => {};
  ctx.diagnosticComplet = () => diag;
  ctx.diagHebdo();
  return ctx;
};
{
  const ctx = envoyer({}, { nbErr: 1, nbWarn: 1, results: DIAG });
  const m = ctx._mails[0];
  V('un seul mail, à DIAG_EMAIL, signé Planning-Med', ctx._mails.length === 1 && m.to === 'moi@exemple.fr' && m.name === 'Planning-Med');
  V('objet : état en tête, puis la semaine', /^❌ Semaine du \d\d\/\d\d — 1 problème à traiter — Planning-Med$/.test(m.subject), m.subject);
  const h = m.htmlBody || '';
  fs.writeFileSync('/tmp/banc_mail_lundi.html', h);
  V('HTML : titre de la semaine en clair', h.includes('Semaine du 23 au 29 novembre'), h.slice(0, 200));
  V('HTML : pastille rouge « 1 problème à traiter »', h.includes('#fee2e2') && h.includes('✕ 1 problème à traiter'));
  V('HTML : « À traiter » avec le ❌ en premier, puis le ⚠️, chacun avec son geste',
    h.indexOf('À traiter') > 0 && h.indexOf('Jour sans garde Réa') < h.indexOf('Dernière sauvegarde il y a 8 jours') && h.includes('→ poser une garde ce jour-là'));
  V('HTML : les tuiles et leur comparaison', h.includes('Échanges et dons') && h.includes('Connexions') && h.includes('semaine d&#39;avant') === false && h.includes('semaine d\'avant : 2 proposés ▲'), h.match(/semaine d'avant[^<]*/g));
  V('HTML : « 2 en attente, la plus ancienne depuis 20 j » en orange', h.includes('2 en attente</b>, la plus ancienne depuis 20 j'));
  V('HTML : encadré Automatique / Comité', h.includes('<b>Automatique</b> : 1 récupération posée · 1 déplacée') && h.includes('<b>Comité</b> : 1 modification du planning des gardes · 1 jour fermé au TP'));
  V('HTML : nouveautés avec étiquette de version', h.includes('>v2.18.0</span>') && h.includes('+ 3 corrections et réglages internes'));
  V('HTML : diagnostic résumé par question, ✓ et ✕ / !', h.includes('Les données sont-elles saines ?') && h.includes('✓ 2 <span style="color:#dc2626;">· ✕ 1</span>') && h.includes('En ordre : Site déployé · Version du site'));
  V('HTML : bouton vers Maintenance', h.includes('href="https://planningmedic.github.io/maintenance.html"'));
  V('HTML : aucun identifiant de MAR', !/\b(AA|BB|CC|DD|EE|FF|ADM)\b/.test(h));
  V('texte : récap puis diagnostic complet, signature en fin', m.body.startsWith('══════ LA SEMAINE DU 23/11 AU 29/11 ══════') && m.body.includes('── Diagnostic complet ──\n══ 1 ·') && /ne sert a rien\.$/.test(m.body), m.body.slice(0, 200));
  V('texte : aucun identifiant de MAR', !/\b(AA|BB|CC|DD|EE|FF|ADM)\b/.test(m.body.split('── Diagnostic complet ──')[0]));
}
{
  const ok = envoyer({}, { nbErr: 0, nbWarn: 0, results: DIAG.filter(l => !/^(⚠️|❌)/.test(l) && !/→ LE GESTE/.test(l)) })._mails[0];
  V('tout va bien : objet ✅, pastille verte, aucune section « À traiter / À surveiller »',
    /^✅ Semaine du 23\/11 — tout fonctionne — Planning-Med$/.test(ok.subject) && ok.htmlBody.includes('✓ Tout fonctionne<') && !ok.htmlBody.includes('À traiter') && !ok.htmlBody.includes('À surveiller'), ok.subject);
  const w = envoyer({}, { nbErr: 0, nbWarn: 2, results: DIAG })._mails[0];
  V('vigilance : objet ⚠️, pastille orange', /^⚠️ Semaine du 23\/11 — tout fonctionne, 2 points à surveiller — Planning-Med$/.test(w.subject) && w.htmlBody.includes('#fef3c7'), w.subject);
}
{
  const c = monde();
  c._feuilles.CONFIG = [['CLE', 'VALEUR'], ['DIAG_EMAIL', 'moi@exemple.fr']];
  c._bat_ = () => {};
  c.diagnosticComplet = () => ({ nbErr: 2, nbWarn: 0, results: ['❌ deux problèmes'] });
  c.recapSemaine = () => { throw new Error('boum'); };
  c.diagHebdo();
  const m = c._mails[0];
  V('récap en échec : le diagnostic part quand même, en texte, avec son objet d\'origine et une ligne qui le dit',
    c._mails.length === 1 && m.subject === '❌ 2 problème(s) — Planning-Med' && !m.htmlBody && m.body.includes('Récap de la semaine indisponible : boum'), m);
}

console.log('— Semaines calmes et pannes —');
{
  const ctx = monde({ feuilles: {}, commits: ['GAS seul', 'banc seul'] });
  const R = ctx.recapSemaine(FIN);
  V('aucune version : liste vide, le reste compté', R.site.versions.length === 0 && R.site.autres === 2);
  V('onglets absents : des zéros, jamais une erreur', R.cur.ech.don === 0 && R.cur.vac.pose === 0 && R.cur.cnx.n === 0 && !Object.keys(R.cur.erreurs).length, R.cur.erreurs);
  const h = ctx._recapHtml_({ nbErr: 0, nbWarn: 0, results: [] }, R);
  V('HTML calme : « Aucune nouvelle version », « Aucune demande en attente », Automatique « rien »',
    h.includes('Aucune nouvelle version cette semaine.') && h.includes('Aucune demande en attente') && h.includes('<b>Automatique</b> : rien'));

  const p = monde({ github: 'panne', casse: 'TRACES' });
  const Rp = p.recapSemaine(FIN);
  V('GitHub en panne : l\'erreur est gardée, le reste est là', Rp.site.erreur === 'GitHub a répondu 503' && Rp.cur.ech.don === 3);
  V('onglet cassé : ses tuiles seules disent « Lecture impossible »', Rp.cur.erreurs.traces === 'onglet cassé' && Rp.cur.cnx.n === 3);
  const hp = p._recapHtml_({ nbErr: 0, nbWarn: 0, results: [] }, Rp);
  V('HTML en panne : « Liste illisible » et trois tuiles « Lecture impossible »', hp.includes('Liste illisible (GitHub a répondu 503)') && (hp.match(/Lecture impossible : onglet cassé/g) || []).length === 3);

  const sj = monde({ jeton: '' }); sj.recapSemaine(FIN);
  V('sans jeton, GitHub lu quand même (dépôt public)', !sj._appels[0].o.headers.Authorization);
  const cent = []; for (let i = 0; i < 100; i++) cent.push('banc ' + i);
  const pg = monde({ pageUn: cent, pageDeux: ['v2.19.0 — nouvelle chose'] });
  const Rg = pg.recapSemaine(FIN);
  V('100 envois : la page suivante est lue', Rg.site.versions.length === 1 && Rg.site.versions[0].t === 'Nouvelle chose' && Rg.site.autres === 100, Rg.site);
  V('échappement : un texte de diagnostic avec < > & ne casse pas le HTML',
    pg._recapHtml_({ nbErr: 1, nbWarn: 0, results: ['══ 1 · Q ══', '── S ──', '❌ a <b> & c'] }, Rg).includes('a &lt;b&gt; &amp; c'));
}

console.log('— La trace d\'un enregistrement d\'indispos —');
{
  const src = fs.readFileSync('../gas/indisponibilites.gs', 'utf8');
  const corps = src.slice(src.indexOf('function _act_saveIndispos(R)'), src.indexOf('function _act_saveIndisposBatch(R)'));
  V('garde-fou : le corps de saveIndispos est isolé', corps.length > 1000 && corps.includes('saveIndisposForDoctor(targetId, fusion, anneeInd)'));
  const i = corps.indexOf("quoi: 'indispos enregistrées'");
  V('la trace n\'est posée qu\'après un enregistrement réussi', i > 0 && corps.lastIndexOf('if (enregistre', i) > corps.indexOf('const enregistre = saveIndisposForDoctor'));
  V('le comité est reconnu comme tel dans la trace', corps.includes("par: user.role === 'admin' ? 'comité (' + user.id + ')' : String(targetId)"));
  V('la réponse à la page garde `success` (08/12/2026 : elle rend en plus l\'état réel, les jours conservés et les refus)',
    /success: enregistre, indispos: enregistre \? fusion : undefined,\s*conserves: conservesC, refuses: indRefuses\.concat\(tpRefuses\)\s*\}/.test(corps));
  const ctx = monde();
  ctx._feuilles.TRACES = [['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL']];
  ctx.historiser_([{ annee: 2028, quoi: 'indispos enregistrées', mar: 'AA', par: 'AA' }]);
  const l = ctx._feuilles.TRACES[1];
  V('historiser_ écrit la ligne que le récap compte', l && l[2] === 'indispos enregistrées' && l[3] === 'AA' && l[7] === 'AA', l);
}

console.log(`\n${ok} OK · ${ko} en échec`);
process.exit(ko ? 1 : 0);
