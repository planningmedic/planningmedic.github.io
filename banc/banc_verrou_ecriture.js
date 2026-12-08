/* banc_verrou_ecriture.js — (08/12/2026) le verrou d'écriture du routeur ne se rend plus
   en cours d'action.

   DÉFAUT TROUVÉ À LA REVUE DU 08/12/2026 (lecture du code). Le routeur prend le verrou du
   script pour chaque écriture et le garde jusqu'à la fin de l'exécution. Quatre fonctions
   appelées PENDANT une action prenaient ce même verrou pour leur petite section, puis le
   rendaient : la suite de l'action tournait sans protection. Une notification suffisait
   (notifierPush_ note la cloche, donc passe par _miroirNoterPoussee_) :
     - pose d'un TP ou de vacances qui déplace la récup d'un collègue : la notification part
       AVANT l'écriture du jour posé ;
     - échange accepté : les notifications partent AVANT le replacement des récups de samedi.
   Deux gestes dans la même seconde sur le même jour pouvaient passer tous les deux. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const { fabriqueVerrou, VERROUS, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d) : '')); } };

const lire = f => fs.readFileSync(path.join(__dirname, '..', 'gas', f), 'utf8');
const avant = f => execSync('git show b4f029e:gas/' + f, { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 26 });
const fonction = (source, nom) => {
  const i = source.indexOf('function ' + nom + '(');
  if (i < 0) return '';
  let j = source.indexOf('{', i), p = 0;
  for (; j < source.length; j++) { if (source[j] === '{') p++; else if (source[j] === '}' && --p === 0) break; }
  return source.slice(i, j + 1);
};

/* Un serveur minimal : propriétés, déclencheurs, et LE verrou du script (un seul, partagé). */
function monter(sources) {
  const P = {}, trg = [];
  const c = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Error,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = String(v); }, deleteProperty: k => { delete P[k]; } }) },
    LockService: { getScriptLock: () => fabriqueVerrou('script') },
    ScriptApp: { getProjectTriggers: () => trg.slice(), deleteTrigger: () => {},
      newTrigger: nom => ({ timeBased: () => ({ after: () => ({ create: () => trg.push({ getHandlerFunction: () => nom }) }) }) }) },
    Logger: { log: () => {} }, logAction: () => {} });
  vm.runInContext('var _ECRITURE_SOUS_VERROU_ = false;', c);
  vm.runInContext('const MIROIR_CLE_ATTENTE = "MIROIR_POUSSEES_EN_ATTENTE";', c);
  ['MIROIR_CLE_ARME', 'MIROIR_RATTRAPAGE_DELAI_MS', 'MIROIR_RATTRAPAGE_PERIME_MS'].forEach(n =>
    vm.runInContext(sources.miroir.match(new RegExp('const ' + n + '\\s*=\\s*[^;]+;'))[0], c));
  (sources.indispos + sources.tp).replace(/^const (TP_CLE_REPUBLIER\w*)\s*=\s*[^;]+;/gm, function (d) { vm.runInContext(d, c); return d; });
  const rv = fonction(sources.indispos, '_rendreVerrou_'); if (rv) vm.runInContext(rv, c);
  { const bc = require('./stubs').blocCompteurMiroir(sources.miroir); if (bc) vm.runInContext(bc, c); }
  vm.runInContext(fonction(sources.miroir, '_miroirNoterPoussee_'), c);
  vm.runInContext(fonction(sources.tp, '_tpRepublier_'), c);
  return { c, P };
}
/* Le routeur vient de prendre le verrou pour une écriture. */
const sousRouteur = (m) => { VERROUS.script = true; vm.runInContext('_ECRITURE_SOUS_VERROU_ = true;', m.c); };
const horsRouteur = (m) => { VERROUS.script = false; vm.runInContext('_ECRITURE_SOUS_VERROU_ = false;', m.c); };

console.log('\n═══ VE1 · pendant une écriture du routeur, le verrou reste pris ═══');
{
  const m = monter({ miroir: lire('miroir.gs'), tp: lire('temps_partiel.gs'), indispos: lire('Indispos.gs') });
  sousRouteur(m);
  vm.runInContext(`_miroirNoterPoussee_(['notifs'], 2027)`, m.c);
  V('note de poussée (celle que fait toute notification) : le verrou est toujours pris après', VERROUS.script === true);
  V('…et la note est bien écrite', JSON.parse(m.P.MIROIR_POUSSEES_EN_ATTENTE).familles.notifs === true, m.P);
  vm.runInContext(`_tpRepublier_(2027)`, m.c);
  V('republication différée notée : le verrou est toujours pris après', VERROUS.script === true);
  V('…et l\'année est bien dans la file', /2027/.test(m.P[vm.runInContext('TP_CLE_REPUBLIER', m.c)] || ''), m.P);
}

console.log('\n═══ VE2 · hors routeur (tâche programmée), le verrou se rend comme avant ═══');
{
  const m = monter({ miroir: lire('miroir.gs'), tp: lire('temps_partiel.gs'), indispos: lire('Indispos.gs') });
  horsRouteur(m);
  vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, m.c);
  V('note de poussée : verrou rendu', VERROUS.script === false);
  vm.runInContext(`_tpRepublier_(2027)`, m.c);
  V('republication différée : verrou rendu', VERROUS.script === false);
  V('_rendreVerrou_ dit ce qu\'il a fait (vrai hors routeur, faux pendant une écriture)',
    vm.runInContext('_rendreVerrou_({ releaseLock: function () {} })', m.c) === true
    && vm.runInContext('_ECRITURE_SOUS_VERROU_ = true; _rendreVerrou_({ releaseLock: function () { throw new Error("rendu"); } })', m.c) === false);
}

console.log('\n═══ VE3 · contre-épreuve : le serveur d\'avant rendait le verrou en pleine action ═══');
{
  const m = monter({ miroir: avant('miroir.gs'), tp: avant('temps_partiel.gs'), indispos: avant('Indispos.gs') });
  sousRouteur(m);
  vm.runInContext(`_miroirNoterPoussee_(['notifs'], 2027)`, m.c);
  V('ancien serveur — après la note d\'une notification, le verrou du routeur est perdu', VERROUS.script === false);
  sousRouteur(m);
  vm.runInContext(`_tpRepublier_(2027)`, m.c);
  V('ancien serveur — après la republication différée aussi', VERROUS.script === false);
  VERROUS.script = false;
}

console.log('\n═══ VE4 · les quatre fonctions passent par _rendreVerrou_, le routeur lève le drapeau avant de prendre le verrou ═══');
{
  const S = { miroir: lire('miroir.gs'), tp: lire('temps_partiel.gs'), gardes: lire('gardes.gs'), indispos: lire('Indispos.gs') };
  [['miroir', '_miroirNoterPoussee_'], ['tp', '_tpRepublier_'], ['tp', '_tpRouvrirSiLibere_'], ['gardes', 'retirerPlacementsPourDates']].forEach(([f, n]) => {
    const b = fonction(S[f], n);
    V(n + ' : plus de releaseLock direct, un appel à _rendreVerrou_', b && !/releaseLock\(/.test(b) && (b.match(/_rendreVerrou_\(/g) || []).length === 1, b ? (b.match(/releaseLock\(|_rendreVerrou_\(/g) || []) : 'introuvable');
  });
  const routeur = fonction(S.indispos, '_routeRequete_');
  V('le routeur lève le drapeau AVANT de tenter le verrou', /_ECRITURE_SOUS_VERROU_ = true;[\s\S]{0,200}tryLock\(/.test(routeur));
  V('le routeur ne rend jamais le verrou lui-même (Google le rend à la fin de l\'exécution)', !/releaseLock\(/.test(routeur));
  /* Les deux endroits où une notification part au milieu d'une action : ils ne sont protégés que
     si la note de la cloche ne rend plus le verrou. */
  const journal = fonction(S.miroir, '_notifJournalNoter_');
  V('la cloche note toujours une poussée (c\'est par là que le verrou se perdait)', /_miroirNoterPoussee_\(\['notifs'\]/.test(journal));
  const lib = fonction(S.tp, '_tpLibererRecups_'), pose = fonction(S.tp, '_poserTp_');
  V('pose qui déplace une récup : la notification part bien avant l\'écriture du jour posé (ordre inchangé, désormais sous verrou)',
    /notifierPush_\(/.test(lib) && pose.indexOf('_tpLibererRecups_(') < pose.indexOf("_tpGrilleEcrire_(annee, targetId, ds, 'TP')"));
}

console.log(`\nbanc_verrou_ecriture : ${ok} ✓ / ${ko} ✗`);
if (ko) process.exit(1);
