const vm = require('vm');
const { Classeur, fabriqueVerrou, VERROUS, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d) : '')); } };

console.log('\n═══ 6. Notes du miroir : coalescence et éditions manuelles ═══');
VERROUS.script = false;
const PROPS = {}; const triggers = []; const pousses = [];
const cl = new Classeur();
const ctx = vm.createContext({
  console, JSON, Date, Number, String, Object, Array, Set, Math, Error,
  PropertiesService: { getScriptProperties: () => ({
    getProperty: k => (k in PROPS ? PROPS[k] : null),
    setProperty: (k, v) => { PROPS[k] = String(v); },
    deleteProperty: k => { delete PROPS[k]; } }) },
  LockService: { getScriptLock: () => fabriqueVerrou('script') },
  ScriptApp: {
    getProjectTriggers: () => triggers.slice(),
    newTrigger: nom => ({ timeBased: () => ({ after: ms => ({ create: () => triggers.push({ h: nom, ms: ms, getHandlerFunction: () => nom }) }) }) }),
    deleteTrigger: t => { const i = triggers.findIndex(x => x.h === t.h); if (i >= 0) triggers.splice(i, 1); },
  },
  Logger: { log: () => {} },
  SpreadsheetApp: { getActiveSpreadsheet: () => cl },
  getActiveYear: () => 2026,
  miroirPousserFamilles_: (f, y) => pousses.push({ familles: f.slice().sort(), annee: y }),
});
ctx.globalThis = ctx;
vm.runInContext('const MIROIR_CLE_ATTENTE = "MIROIR_POUSSEES_EN_ATTENTE";', ctx);
['MIROIR_CLE_ARME', 'MIROIR_RATTRAPAGE_DELAI_MS', 'MIROIR_RATTRAPAGE_PERIME_MS'].forEach(n =>
  vm.runInContext(require('fs').readFileSync('../gas/miroir.gs','utf8').match(new RegExp('const ' + n + '\\s*=\\s*[^;]+;'))[0], ctx));
['_miroirNoterPoussee_', 'miroirRattrapage', 'miroirSurEdition', '_miroirPlanRattrapage_'].forEach(n =>
  vm.runInContext(extraireFonction('../gas/miroir.gs', n), ctx));
vm.runInContext(require('fs').readFileSync('../gas/miroir.gs','utf8').match(/const MIROIR_FAMILLES_SANS_ANNEE = \{[\s\S]*?\};/)[0], ctx);
vm.runInContext(extraireFonction('../gas/miroir.gs', 'miroirSurEdition').includes('MIROIR_ONGLETS_SUIVIS')
  ? require('fs').readFileSync('../gas/miroir.gs','utf8').match(/const MIROIR_ONGLETS_SUIVIS = \{[\s\S]*?\};/)[0] : '', ctx);

// rafale de 5 écritures → UNE note, UN déclencheur
/* (23/08/2026) La poussée différée écrit désormais dans LOGS — une trace, pas
   une logique : on la collecte au lieu de l'écrire. */
const journal = [];
ctx.__journal = journal;
vm.runInContext('function logAction(m){ __journal.push(m); }', ctx);
vm.runInContext(`_miroirNoterPoussee_(['config_admin'], 2027)`, ctx);
vm.runInContext(`_miroirNoterPoussee_(['config_admin'], 2027)`, ctx);
vm.runInContext(`_miroirNoterPoussee_(['gardes','indispos'], 2027)`, ctx);
vm.runInContext(`_miroirNoterPoussee_(['config_admin'], 2026)`, ctx);
V('un seul déclencheur pour 4 écritures', triggers.length === 1, triggers.length);
V('jour ordinaire : la poussée part tout de suite après la première note (08/12/2026, délai 1 s)', triggers[0] && triggers[0].ms === 1000, triggers[0] && triggers[0].ms);
V('la note cumule les familles', JSON.parse(PROPS.MIROIR_POUSSEES_EN_ATTENTE).familles.config_admin === true);
vm.runInContext('miroirRattrapage()', ctx);
V('une seule poussée par année (2 années touchées)', pousses.length === 2, pousses);
/* (20/11/2026) config_admin est une famille SANS année : poussée une fois,
   avec l'année active (2026) ; gardes et indispos restent sur 2027. */
V('config_admin part une seule fois, avec l\'année active',
  pousses.filter(p => p.familles.includes('config_admin')).length === 1
  && pousses.find(p => p.familles.includes('config_admin')).annee === 2026, pousses);
V('les familles de 2027 sont fusionnées dans une seule poussée',
  (pousses.find(p => p.annee === 2027) || {familles:[]}).familles.join(',') === 'gardes,indispos', pousses);
V('la note est purgée', !PROPS.MIROIR_POUSSEES_EN_ATTENTE);
V('aucun déclencheur orphelin', triggers.length === 0, triggers);
/* (23/08/2026) BLOCAGE DÉFINITIF. Le déclencheur n'était armé que si la file
   était VIDE. Une exécution morte avant la purge laissait la file pleine :
   plus aucune note n'armait de déclencheur, la copie rapide ne se
   rafraîchissait PLUS JAMAIS seule. Constaté en production. */
PROPS.MIROIR_POUSSEES_EN_ATTENTE = JSON.stringify({ familles: { gardes: true }, annees: { 2027: true } });
triggers.length = 0;                       // la file est pleine, aucun déclencheur
vm.runInContext(`_miroirNoterPoussee_(['indispos'], 2027)`, ctx);
V('file pleine SANS déclencheur → un déclencheur est quand même armé',
  triggers.length === 1, triggers);
vm.runInContext(`_miroirNoterPoussee_(['acces'], 2027)`, ctx);
V('…et il n\'en crée pas un deuxième', triggers.length === 1, triggers);
/* (07/12/2026 — vu en réel) DÉCLENCHEUR COINCÉ : aucune poussée différée dans LOGS du
   24/11 au 07/12. Un déclencheur resté dans la liste sans jamais partir suffisait à
   empêcher d'en armer un neuf. Il est désormais remplacé au-delà de 5 min. */
{
  V('l\'heure d\'armement est notée', Number(PROPS.MIROIR_RATTRAPAGE_ARME_LE) > Date.now() - 5000, PROPS.MIROIR_RATTRAPAGE_ARME_LE);
  vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
  V('déclencheur armé il y a quelques secondes : gardé, pas de doublon', triggers.length === 1 && !journal.some(m => /coincé/.test(m)), triggers);
  PROPS.MIROIR_RATTRAPAGE_ARME_LE = String(Date.now() - 8 * 60000);    // armé il y a 8 min : encore dans son délai
  vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
  V('armé depuis 8 min (délai de 5 min + marge) : gardé', triggers.length === 1 && !journal.some(m => /coincé/.test(m)), journal);
  PROPS.MIROIR_RATTRAPAGE_ARME_LE = String(Date.now() - 15 * 60000);   // armé il y a 15 min, jamais parti
  const ancien = triggers[0];
  vm.runInContext(`_miroirNoterPoussee_(['notifs'], 2026)`, ctx);
  V('armé depuis 15 min et toujours là : remplacé par un neuf', triggers.length === 1 && triggers[0] !== ancien, triggers);
  V('le remplacement est écrit dans LOGS', journal.some(m => /déclencheur de poussée coincé remplacé \(1, armé 15 min avant\)/.test(m)), journal);
  V('la nouvelle heure d\'armement est notée', Number(PROPS.MIROIR_RATTRAPAGE_ARME_LE) > Date.now() - 5000);
  delete PROPS.MIROIR_RATTRAPAGE_ARME_LE;                               // cas du premier passage après la mise à jour
  const ancien2 = triggers[0];
  vm.runInContext(`_miroirNoterPoussee_(['notifs'], 2026)`, ctx);
  V('déclencheur d\'heure inconnue (déjà là avant la mise à jour) : remplacé', triggers.length === 1 && triggers[0] !== ancien2
    && journal.some(m => /à une heure inconnue/.test(m)), journal);
  vm.runInContext('miroirRattrapage()', ctx);
  V('la poussée efface l\'heure d\'armement et son déclencheur', !PROPS.MIROIR_RATTRAPAGE_ARME_LE && triggers.length === 0, { p: PROPS.MIROIR_RATTRAPAGE_ARME_LE, t: triggers.length });
  V('la note (planning, notifs) est bien partie', pousses.some(p => p.familles.includes('notifs')), pousses.slice(-3));
}
/* (23/08/2026) La poussée était MUETTE : quand la copie rapide ne se
   rafraîchissait pas, rien ne disait si l'écriture avait été notée, avec
   quelle année, ni si la poussée avait eu lieu. Deux symptômes en production
   sans aucune trace pour trancher. */
V('la poussée différée laisse une trace dans le journal',
  journal.some(function (m) { return /poussée différée/.test(m); }), journal);
V('…qui nomme les familles et les années',
  journal.some(function (m) { return /config_admin/.test(m) && /2027/.test(m); }), journal);

console.log('\n═══ 6 ter. Échange 2027 + notification : pas de produit croisé des années (20/11/2026) ═══');
{
  /* Vu en réel le 20/11 : ~960 écritures Cloudflare sur un plafond de 1 000.
     L'acceptation d'un échange note ses familles en 2027, sa notification
     note « notifs » en année active (2026). L'ancienne file repoussait TOUT
     pour les deux années : planning, gardes, stats 2026 reconstruits pour
     rien, config_admin bâtie deux fois — et laissée en version 2027. */
  pousses.length = 0; triggers.length = 0; delete PROPS.MIROIR_POUSSEES_EN_ATTENTE;
  vm.runInContext(`_miroirNoterPoussee_(['planning','config_admin','gardes','stats','echanges'], 2027)`, ctx);
  vm.runInContext(`_miroirNoterPoussee_(['notifs'], 2026)`, ctx);
  vm.runInContext('miroirRattrapage()', ctx);
  const p26 = pousses.find(p => p.annee === 2026) || { familles: [] };
  const p27 = pousses.find(p => p.annee === 2027) || { familles: [] };
  V('2026 ne repousse NI planning, NI gardes, NI stats', !p26.familles.some(f => ['planning','gardes','stats'].includes(f)), pousses);
  V('2026 ne pousse que les familles sans année (config_admin, echanges, notifs)',
    p26.familles.join(',') === 'config_admin,echanges,notifs', p26);
  V('2027 pousse planning, gardes, stats — et rien d\'autre', p27.familles.join(',') === 'gardes,planning,stats', p27);
  V('config_admin n\'est bâtie qu\'UNE fois', pousses.filter(p => p.familles.includes('config_admin')).length === 1, pousses);

  console.log('\n═══ 6 a. Échanges : la réponse repart tout de suite, la page demande la copie juste après (08/12/2026) ═══');
  {
    /* DIAGNOSTIC DU 07/12/2026. Avec le regroupement à 5 min, la notification d'une
       proposition arrivait jusqu'à ~6 min avant la proposition elle-même dans l'appli. */
    const fsM = require('fs'), { execSync } = require('child_process');
    const monter = (source) => {
      const P = {}, trg = [], imm = [], jr = [];
      const c = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Set, Math, Error,
        PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = String(v); }, deleteProperty: k => { delete P[k]; } }) },
        LockService: { getScriptLock: () => fabriqueVerrou('script') },
        ScriptApp: { getProjectTriggers: () => trg.slice(), newTrigger: nom => ({ timeBased: () => ({ after: ms => ({ create: () => trg.push({ h: nom, ms, getHandlerFunction: () => nom }) }) }) }), deleteTrigger: () => {} },
        getActiveYear: () => 2026, logAction: m => jr.push(m) });
      c.__imm = imm; c.__mode = 'ok';
      vm.runInContext(`function miroirPousserFamilles_(f, y) { __imm.push({ familles: f.slice(), annee: y });
        if (__mode === 'panne') throw new Error('relais muet'); if (__mode === 'refus') return { success: false, error: 'jeton absent' };
        return { success: true, ecrites: 1 }; }`, c);
      vm.runInContext('const MIROIR_CLE_ATTENTE = "MIROIR_POUSSEES_EN_ATTENTE";', c);
      ['MIROIR_CLE_ARME', 'MIROIR_RATTRAPAGE_DELAI_MS', 'MIROIR_RATTRAPAGE_PERIME_MS', 'MIROIR_FAMILLES_PAR_ANNEE'].forEach(n =>
        vm.runInContext(source.match(new RegExp('const ' + n + '\\s*=\\s*[^;]+;'))[0], c));
      vm.runInContext(source.match(/const MIROIR_APRES_ECRITURE = \{[\s\S]*?\n\};/)[0], c);
      const fonction = n => { const i = source.indexOf('function ' + n + '('); let j = source.indexOf('{', i), p = 0;
        for (; j < source.length; j++) { if (source[j] === '{') p++; else if (source[j] === '}' && --p === 0) break; } return source.slice(i, j + 1); };
      vm.runInContext('var _ECRITURE_SOUS_VERROU_ = false; function _rendreVerrou_(v) { if (_ECRITURE_SOUS_VERROU_) return false; try { v.releaseLock(); } catch (e) {} return true; }', c);   // (08/12/2026) hors routeur
      { const bc = require('./stubs').blocCompteurMiroir(source); if (bc) vm.runInContext(bc, c); }   // (08/12/2026) compteur du jour
      ['_miroirAnneeDuPayload_', '_miroirNoterPoussee_', 'miroirApresRequete_'].forEach(n => vm.runInContext(fonction(n), c));
      const geste = (payload, reponse) => vm.runInContext(`miroirApresRequete_(${JSON.stringify({ parameter: { payload: JSON.stringify(payload) } })}, ${JSON.stringify(reponse === undefined ? '{"success":true}' : reponse)})`, c);
      const note = () => JSON.parse(P.MIROIR_POUSSEES_EN_ATTENTE || '{}');
      return { c, imm, jr, trg, geste, note };
    };
    const src = fsM.readFileSync('../gas/miroir.gs', 'utf8');
    /* (08/12/2026) RÈGLE DU RESPONSABLE : ce que fait un MAR doit lui paraître immédiat. Du 07 au
       08/12 le serveur poussait la clé des échanges AVANT de répondre : celui qui cliquait
       attendait l'envoi. Désormais la réponse repart tout de suite, et c'est la page qui
       demande la poussée juste après, dans un appel qu'elle n'attend pas. */
    const m = monter(src);
    m.geste({ action: 'creerEchange', year: 2027 });
    V('proposition créée : PLUS AUCUNE poussée dans la requête — la réponse repart sans attendre', m.imm.length === 0, m.imm);
    V('…la famille est notée : la poussée différée suivra de toute façon', m.note().familles.echanges === true && m.trg.length === 1, [m.note(), m.trg]);
    ['repondreEchange', 'deposerBourse', 'retirerBourse', 'declinerBourse', 'prendreBourse', 'annulerEchange'].forEach(a => m.geste({ action: a, year: 2027 }));
    V('accepter, bourse (déposer, retirer, décliner, prendre), annuler : aucune poussée dans la requête non plus', m.imm.length === 0, m.imm);
    V('…planning, gardes, stats restent notés pour la poussée différée', ['planning', 'gardes', 'stats', 'config_admin', 'echanges'].every(f => m.note().familles[f]), m.note());
    V('LOGS ne parle plus de poussée « tout de suite »', !m.jr.some(l => /tout de suite/.test(l)), m.jr);
    // Contre-épreuve : le serveur de la veille (v2.26.14) poussait dans la requête.
    const veille = monter(execSync('git show e0a992a:gas/miroir.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 26 }));
    veille.geste({ action: 'creerEchange', year: 2027 });
    V('contre-épreuve — serveur d\'avant (v2.26.14) : une poussée DANS la requête, donc une attente pour celui qui clique', veille.imm.length === 1 && veille.imm[0].familles.join() === 'echanges', veille.imm);

    /* L'action demandée par la page : elle pousse la seule clé des échanges. */
    {
      const eq = fsM.readFileSync('../gas/equipe.gs', 'utf8');
      const pousses = [], jl = [];
      const c2 = vm.createContext({ JSON, Number, String, Object, Array, Error,
        ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => ({ getContent: () => t }) }) },
        getActiveYear: () => 2026, logAction: x => jl.push(x), _deny: () => ({ getContent: () => '{"success":false,"error":"Accès refusé"}' }) });
      c2.__mode = 'ok'; c2.__ok = true; c2.__p = pousses;
      vm.runInContext(`function _echangesAutorise_(u) { return __ok; }
        function miroirPousserFamilles_(f, y) { __p.push({ f: f.slice(), y: y }); if (__mode === 'panne') throw new Error('relais muet');
          return __mode === 'rien' ? { success: true, ecrites: 0 } : { success: true, ecrites: 1 }; }`, c2);
      const i2 = eq.indexOf('function _act_pousserEchanges('); let j2 = eq.indexOf('{', i2), n2 = 0;
      for (; j2 < eq.length; j2++) { if (eq[j2] === '{') n2++; else if (eq[j2] === '}' && --n2 === 0) break; }
      vm.runInContext(eq.slice(i2, j2 + 1), c2);
      const appel = (payload) => JSON.parse(vm.runInContext(`_act_pousserEchanges({ payload: ${JSON.stringify(payload)}, user: { role: 'mar', id: 'AA' } })`, c2).getContent());
      const r1 = appel({ year: 2027 });
      V('pousserEchanges : la SEULE clé des échanges est poussée, pour l\'année du geste', r1.success === true && pousses.length === 1 && pousses[0].f.join() === 'echanges' && pousses[0].y === 2027, pousses);
      V('…une ligne dans LOGS quand quelque chose est écrit', jl.length === 1 && /échanges poussés à la demande de la page \(1 écrite\(s\)\)/.test(jl[0]), jl);
      c2.__mode = 'rien'; jl.length = 0; appel({});
      V('rien n\'a changé : aucune ligne dans LOGS (pas de bruit), année active par défaut', jl.length === 0 && pousses[1].y === 2026, [jl, pousses[1]]);
      c2.__mode = 'panne'; jl.length = 0; const r3 = appel({ year: 2027 });
      V('relais muet : pas d\'erreur levée, c\'est dit dans LOGS, la poussée différée rattrape', r3.success === false && /NON poussés à la demande de la page \(relais muet\)/.test(jl[0] || ''), [r3, jl]);
      c2.__ok = false; pousses.length = 0; const r4 = appel({ year: 2027 });
      V('réservée à qui a droit aux échanges', r4.success === false && pousses.length === 0, r4);
      const routeur = fsM.readFileSync('../gas/Indispos.gs', 'utf8');
      V('l\'action est au routeur, hors du verrou d\'écriture', /"pousserEchanges"\s*:\s*\{ role: 'tout code valide'\s*, fn: _act_pousserEchanges \}/.test(routeur)
        && !/WRITE_ACTIONS_LOCK = new Set\(\[[^\]]*pousserEchanges/.test(routeur));
      V('…et hors des actions qui notent une poussée (elle ne se rappelle pas elle-même)', !/pousserEchanges\s*:/.test(src.match(/const MIROIR_APRES_ECRITURE = \{[\s\S]*?\n\};/)[0]));
    }
  }

  console.log('\n═══ 6 b. Le regroupement ne sert que quand le quota chauffe (08/12/2026) ═══');
  {
    /* Regrouper tous les jours retardait la copie de 5 à 6 min pour tout le monde, alors que le
       quota gratuit (1 000 écritures par jour) n'est menacé que deux jours par an. Le serveur
       compte ses écritures du jour : sous 400 la poussée part tout de suite, au-delà elle se
       regroupe par 5 min jusqu'à minuit UTC. */
    const jour = new Date().toISOString().slice(0, 10);
    const neuf = () => { triggers.length = 0; delete PROPS.MIROIR_POUSSEES_EN_ATTENTE; delete PROPS.MIROIR_RATTRAPAGE_ARME_LE; journal.length = 0; };
    neuf(); delete PROPS.MIROIR_ECRITURES_JOUR;
    vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
    V('aucune écriture aujourd\'hui : départ immédiat (1 s)', triggers.length === 1 && triggers[0].ms === 1000, triggers);
    neuf(); PROPS.MIROIR_ECRITURES_JOUR = JSON.stringify({ j: jour, n: 399 });
    vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
    V('399 écritures : encore immédiat', triggers[0].ms === 1000, triggers);
    neuf(); PROPS.MIROIR_ECRITURES_JOUR = JSON.stringify({ j: jour, n: 400 });
    vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
    V('400 écritures : repli sur le regroupement à 5 min', triggers[0].ms === 5 * 60 * 1000, triggers);
    neuf(); PROPS.MIROIR_ECRITURES_JOUR = JSON.stringify({ j: '2026-01-01', n: 950 });
    vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
    V('compteur d\'un AUTRE jour (950) : il ne compte plus, départ immédiat', triggers[0].ms === 1000 && vm.runInContext('_miroirEcrituresDuJour_()', ctx) === 0, triggers);
    neuf(); PROPS.MIROIR_ECRITURES_JOUR = 'illisible{';
    vm.runInContext(`_miroirNoterPoussee_(['planning'], 2027)`, ctx);
    V('compteur illisible : jamais bloquant, départ immédiat', triggers.length === 1 && triggers[0].ms === 1000, triggers);
    // Le compteur monte avec ce qui est réellement écrit, et le franchissement s'écrit UNE fois dans LOGS.
    neuf(); PROPS.MIROIR_ECRITURES_JOUR = JSON.stringify({ j: jour, n: 396 });
    vm.runInContext('_miroirCompterEcritures_(3)', ctx);
    V('396 + 3 = 399 : rien dans LOGS', JSON.parse(PROPS.MIROIR_ECRITURES_JOUR).n === 399 && !journal.length, [PROPS.MIROIR_ECRITURES_JOUR, journal]);
    vm.runInContext('_miroirCompterEcritures_(2)', ctx);
    V('399 + 2 = 401 : le passage au regroupement est écrit dans LOGS', JSON.parse(PROPS.MIROIR_ECRITURES_JOUR).n === 401
      && journal.length === 1 && /401 écritures au relais aujourd'hui \(seuil 400 sur 1 000\) — les poussées sont regroupées par 5 min/.test(journal[0]), journal);
    vm.runInContext('_miroirCompterEcritures_(5)', ctx);
    V('…une seule fois (406 : pas de seconde ligne)', journal.length === 1 && JSON.parse(PROPS.MIROIR_ECRITURES_JOUR).n === 406, journal);
    vm.runInContext('_miroirCompterEcritures_(0)', ctx);
    V('zéro écriture : le compteur ne bouge pas', JSON.parse(PROPS.MIROIR_ECRITURES_JOUR).n === 406);
    // La poussée différée écrit sa durée et le compteur du jour dans LOGS.
    neuf(); PROPS.MIROIR_ECRITURES_JOUR = JSON.stringify({ j: jour, n: 12 });
    vm.runInContext(`_miroirNoterPoussee_(['notifs'], 2026)`, ctx);
    vm.runInContext('miroirRattrapage()', ctx);
    V('la poussée différée écrit sa durée et le compteur du jour dans LOGS', journal.some(l => /poussée différée[\s\S]*\(\d+(\.\d)? s, 12 écriture\(s\) ce jour\)/.test(l)), journal);
    // Contre-épreuve : le serveur d'avant (commit ac68997) regroupait toujours par 5 min.
    const avant = require('child_process').execSync('git show ac68997:gas/miroir.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 26 });
    V('contre-épreuve — ancien serveur : 5 min en dur, pas de compteur',
      /\.after\(MIROIR_RATTRAPAGE_DELAI_MS\)\.create\(\)/.test(avant) && !/_miroirDelaiPoussee_/.test(avant)
      && !/\.after\(MIROIR_RATTRAPAGE_DELAI_MS\)\.create\(\)/.test(require('fs').readFileSync('../gas/miroir.gs', 'utf8')));
    neuf(); delete PROPS.MIROIR_ECRITURES_JOUR; pousses.length = 0;
  }

  // Note posée par l'ANCIEN code juste avant la mise à jour : pas de parAnnee → comportement d'avant
  pousses.length = 0; triggers.length = 0;
  PROPS.MIROIR_POUSSEES_EN_ATTENTE = JSON.stringify({ familles: { gardes: true, config_admin: true }, annees: { 2026: true, 2027: true } });
  vm.runInContext('miroirRattrapage()', ctx);
  V('ancienne note sans parAnnee : gardes repoussé pour les deux années (rien de perdu)',
    pousses.filter(p => p.familles.includes('gardes')).map(p => p.annee).join(',') === '2026,2027', pousses);
  V('…et config_admin une seule fois quand même', pousses.filter(p => p.familles.includes('config_admin')).length === 1, pousses);

  // La table des familles sans année ne doit contenir AUCUNE famille dont la clé dépend de l'année
  const srcM = require('fs').readFileSync('../gas/miroir.gs', 'utf8');
  const tableSA = srcM.match(/const MIROIR_FAMILLES_SANS_ANNEE = \{([\s\S]*?)\};/)[1];
  const AVEC_ANNEE = ['planning', 'affectations', 'gardes', 'stats', 'joursferies', 'liberal', 'indispos'];
  V('aucune famille à clé annuelle n\'est rangée « sans année »', !AVEC_ANNEE.some(f => new RegExp('\\b' + f + ':').test(tableSA)), tableSA);
}

// édition manuelle du classeur
const edition = nom => vm.runInContext(`miroirSurEdition({ range: { getSheet: () => ({ getName: () => ${JSON.stringify(nom)} }) } })`, ctx);
pousses.length = 0; triggers.length = 0;
edition('GARDES_2027');
V('éditer GARDES_2027 pose une note', !!PROPS.MIROIR_POUSSEES_EN_ATTENTE);
const note = JSON.parse(PROPS.MIROIR_POUSSEES_EN_ATTENTE);
V('la bonne année est déduite du nom d\'onglet', note.annees['2027'] === true, note.annees);
V('les bonnes familles sont notées', note.familles.gardes && note.familles.indispos, note.familles);
edition('PLANNING_OVERRIDES');
V('éditer PLANNING_OVERRIDES note config_admin', JSON.parse(PROPS.MIROIR_POUSSEES_EN_ATTENTE).familles.config_admin === true);
const avant = JSON.stringify(PROPS.MIROIR_POUSSEES_EN_ATTENTE);
edition('LOGS');
V('éditer un onglet non suivi ne note RIEN', JSON.stringify(PROPS.MIROIR_POUSSEES_EN_ATTENTE) === avant);
edition('CONNEXIONS');
V('éditer CONNEXIONS ne note rien non plus', JSON.stringify(PROPS.MIROIR_POUSSEES_EN_ATTENTE) === avant);
vm.runInContext('miroirRattrapage()', ctx);
V('la poussée suit l\'édition manuelle', pousses.length >= 1, pousses);

console.log('\n═══ 56. Inventaire des onglets écoutés (06/08/2026) ═══');
{
  /* Chaque famille du miroir a une source dans le classeur. Si un onglet
     source n'est pas écouté, une correction manuelle y attend la synchro
     HORAIRE — sans que rien ne le signale. Trois manquaient. */
  const fs2 = require('fs');
  const src = fs2.readFileSync('../gas/miroir.gs', 'utf8');
  const table = src.match(/const MIROIR_ONGLETS_SUIVIS = \{([\s\S]*?)\};/)[1];
  const suivis = {};
  table.replace(/(\w+):\s*\[([^\]]*)\]/g, (m, o, f) => { suivis[o] = f.replace(/['\s]/g, '').split(','); });

  const ATTENDU = {
    GARDES: 'gardes', STATS_GARDES: 'stats', INDISPOS: 'indispos', MEDECINS: 'config_admin',
    SECTEURS: 'secteurs', AFFECTATIONS: 'affectations', PLANNING_OVERRIDES: 'config_admin',
    CS_TEMPLATE: 'config_admin', SEUILS: 'config_admin', LIBERAL: 'liberal',
    PERIODES_VAC: 'vacances_admin', GROUPES_VAC: 'vacances_admin',
  };
  Object.entries(ATTENDU).forEach(([onglet, famille]) => {
    V(`${onglet} est écouté (famille « ${famille} »)`,
      suivis[onglet] && suivis[onglet].includes(famille), suivis[onglet]);
  });

  // les trois oublis du 05/08, nommément
  V('AFFECTATIONS — l\'oubli qui masquait les cases à pourvoir', !!suivis.AFFECTATIONS);
  V('STATS_GARDES — l\'équité de référence et la dette', !!suivis.STATS_GARDES);
  V('CS_TEMPLATE et SEUILS — consultations et bornes de tension', !!suivis.CS_TEMPLATE && !!suivis.SEUILS);

  // toute famille construite par le miroir doit avoir au moins une source écoutée
  const construites = [...src.matchAll(/if \(uniq\['(\w+)'\]\)/g)].map(m => m[1]);
  const couvertes = new Set(Object.values(suivis).flat());
  const SANS_SOURCE = ['annees', 'planning', 'affectations', 'tuiles', 'joursferies', 'mail'];
  const orphelines = construites.filter(f => !couvertes.has(f) && !SANS_SOURCE.includes(f));
  V('aucune famille sans onglet source écouté', orphelines.length === 0, orphelines);
}

/* ═══ OUBLI DES ANNEES RETIREES (2026-08-09) ═══════════════════════════
   Defaut trouve en production le 09/08 : supprimer les onglets et les JSON
   2027 ne retirait PAS `planning_2027` du miroir — les 23 MARs auraient
   continue de voir des gardes fictives. On verifie les deux sens :
   ce qui doit partir part, et surtout ce qui ne doit PAS partir reste. */
{
  console.log('\n═══ 6 bis. Le miroir sait oublier une année retirée ═══');
  const fs2 = require('fs');
  const src2 = fs2.readFileSync('../gas/miroir.gs', 'utf8');

  const monter = (onglets, archives, opts) => {
    opts = opts || {};
    const actif = new Classeur();
    onglets.forEach(n => actif.ajouter(n, [[]]));
    const arch = new Classeur();
    (archives || []).forEach(n => arch.ajouter(n, [[]]));
    const c = vm.createContext({
      console, JSON, Date, Number, String, Object, Array, Set, Math, Error, RegExp,
      SpreadsheetApp: {
        getActiveSpreadsheet: () => { if (opts.actifKO) throw new Error('classeur injoignable'); return actif; },
        openById: () => { if (opts.archiveKO) throw new Error('archive injoignable'); return arch; },
      },
      ARCHIVE_SS_ID: 'ARCH',
      getActiveYear: () => opts.active || 2026,
      getIndisposYear: () => opts.indispos || null,
    });
    c.globalThis = c;
    ['MIROIR_PURGE_APRES', 'MIROIR_PURGE_MAX_ANNEES', 'MIROIR_CLES_PAR_ANNEE']
      .forEach(n => vm.runInContext(src2.match(new RegExp('const ' + n + ' *=[^;]+;'))[0], c));
    ['_miroirAnneesAttendues_', '_miroirPurgerAnnees_'].forEach(n =>
      vm.runInContext(extraireFonction('../gas/miroir.gs', n), c));
    return c;
  };
  const purger = (c, items, annee) => {
    c.__items = items || {};
    const r = vm.runInContext('_miroirPurgerAnnees_(__items, ' + annee + ')', c);
    return { rapport: r, items: c.__items };
  };

  // 1. Le cas reel : 2027 retire du classeur → ses cles sont effacees
  {
    const c = monter(['GARDES_2026', 'MEDECINS'], [], { active: 2026 });
    const { rapport, items } = purger(c, {}, 2026);
    V('2027 retiré : la purge le désigne', (rapport.annees || []).indexOf(2027) >= 0, rapport);
    V('planning_2027 marqué pour effacement', items.planning_2027 === null, Object.keys(items));
    V('affectations_2027 aussi', items.affectations_2027 === null);
    V('indispos_2027 aussi', items.indispos_2027 === null);
    V('l\'effacement se fait par la valeur null (contrat du Worker)',
      Object.keys(items).every(k => items[k] === null));
    V('2026 (année active) n\'est JAMAIS effacée', !('planning_2026' in items), Object.keys(items));
  }

  // 2. Le garde-fou qui compte : une panne ne doit rien effacer
  {
    const c = monter(['GARDES_2026'], [], { active: 2026, archiveKO: true });
    const { rapport, items } = purger(c, {}, 2026);
    V('archive injoignable → AUCUN effacement', Object.keys(items).length === 0, rapport);
    V('le refus est tracé', !!rapport.refus, rapport);
  }
  {
    const c = monter(['GARDES_2026'], [], { active: 2026, actifKO: true });
    const { items } = purger(c, {}, 2026);
    V('classeur principal injoignable → AUCUN effacement', Object.keys(items).length === 0);
  }

  // 3. Une année archivée reste servie
  {
    const c = monter(['GARDES_2026'], ['GARDES_2025', 'GARDES_2024'], { active: 2026 });
    const { items } = purger(c, {}, 2026);
    V('une année ARCHIVÉE n\'est pas effacée', !('planning_2025' in items) && !('planning_2024' in items),
      Object.keys(items));
  }

  // 4. L'année de campagne (INDISPOS_ACTIVE) est protégée même sans GARDES_
  {
    const c = monter(['GARDES_2026'], [], { active: 2026, indispos: 2027 });
    const { items } = purger(c, {}, 2026);
    V('l\'année de campagne est protégée même sans onglet GARDES_',
      !('indispos_2027' in items), Object.keys(items));
  }

  // 5. Structure anormale : aucun onglet d'année → on n'efface rien
  {
    const c = monter(['MEDECINS'], [], { active: 2026 });
    const { rapport, items } = purger(c, {}, 2026);
    V('classeur sans aucun onglet GARDES_ → refus', !!rapport.refus, rapport);
    V('et donc aucune clé effacée', Object.keys(items).length === 0);
  }

  // 5 bis. Le défaut trouvé au banc le 09/08 : la fenêtre ne doit pas
  // remonter avant la plus ancienne année connue, sinon le plafond saute
  // et la purge ne s'exécute JAMAIS.
  {
    const c = monter(['GARDES_2026'], ['GARDES_2025', 'GARDES_2024'], { active: 2026 });
    const { rapport, items } = purger(c, {}, 2026);
    V('avec 3 années connues, la purge s\'exécute (pas de refus)', !rapport.refus, rapport);
    V('elle ne vise que l\'après (2027, 2028)',
      JSON.stringify(rapport.annees) === JSON.stringify([2027, 2028]), rapport.annees);
    V('aucune année connue n\'est touchée',
      !('planning_2024' in items) && !('planning_2025' in items) && !('planning_2026' in items));
  }

  // 5 ter. Plafond réel : trop d'années à effacer d'un coup → refus
  {
    const c = monter(['GARDES_2020'], [], { active: 2026 });
    const { rapport, items } = purger(c, {}, 2026);
    V('un écart anormal déclenche le plafond', !!rapport.refus, rapport);
    V('et rien n\'est effacé', Object.keys(items).length === 0);
  }

  // 6. Une clé construite dans la même passe n'est jamais écrasée par null
  {
    const c = monter(['GARDES_2026'], [], { active: 2026 });
    const { items } = purger(c, { planning_2027: '{"months":[]}' }, 2026);
    V('une clé déjà construite n\'est pas remplacée par un effacement',
      items.planning_2027 === '{"months":[]}', items.planning_2027);
  }

  // 7. Les listes communes ne sont JAMAIS effaçables
  {
    const listes = ['topos', 'protocoles', 'annuaire', 'secteurs', 'acces', 'veille', 'staffs'];
    const parAnnee = src2.match(/const MIROIR_CLES_PAR_ANNEE *=[\s\S]*?\];/)[0];
    V('aucune liste commune dans les clés effaçables',
      listes.every(l => !new RegExp("'" + l + "'").test(parAnnee)), parAnnee);
    V('toutes les clés effaçables se terminent par un séparateur d\'année',
      (parAnnee.match(/'[a-z_]+_'/g) || []).length >= 5, parAnnee);
  }

  /* 7 bis. (16/08/2026) LE TEST QUI MANQUAIT — et qui aurait vu le trou.
     Les tests ci-dessus nomment trois clés à la main (planning_, affectations_,
     indispos_). Ils ne pouvaient donc PAS voir qu'une famille poussée par année
     échappait à l'oubli : `equite_live_{Y}`, ajoutée le 13/08, est restée quatre
     jours hors de la purge. On ne compare plus la liste à des noms écrits ici,
     mais à ce que le miroir CONSTRUIT réellement par année. */
  {
    const parAnnee = src2.match(/const MIROIR_CLES_PAR_ANNEE *=[\s\S]*?\];/)[0];
    const efface = (parAnnee.match(/'([a-z_]+_)'/g) || []).map(x => x.replace(/'/g, ''));
    /* Toutes les clés bâties avec l'année en suffixe, relevées dans le code :
       _miroirAjoute*(items, 'xxx_' + y, …) — y, annee ou année. */
    const construites = [...src2.matchAll(/items,\s*'([a-z_]+_)'\s*\+\s*(?:y|annee|année)\b/g)]
      .map(m => m[1]);
    const oubliees = [...new Set(construites)].filter(p => efface.indexOf(p) === -1);
    V('toute clé construite par année figure dans les clés effaçables',
      oubliees.length === 0, oubliees);
    console.log('    ' + [...new Set(construites)].length + ' familles par année, '
                + efface.length + ' effaçables');
    V('equite_live_ en fait partie (défaut du 16/08)', efface.indexOf('equite_live_') > -1, efface);
  }

  // 7 ter. Le cas réel du 4 septembre : 2027 retiré, TOUTES ses clés partent
  {
    const c = monter(['GARDES_2026', 'MEDECINS'], [], { active: 2026 });
    const { items } = purger(c, {}, 2026);
    const parAnnee = src2.match(/const MIROIR_CLES_PAR_ANNEE *=[\s\S]*?\];/)[0];
    const efface = (parAnnee.match(/'([a-z_]+_)'/g) || []).map(x => x.replace(/'/g, ''));
    const manquantes = efface.filter(p => items[p + '2027'] !== null);
    V('après le ménage du 4/09, aucune clé 2027 ne survit', manquantes.length === 0, manquantes);
    V('equite_live_2027 est bien effacée', items['equite_live_2027'] === null);
  }

  // 8. La purge n'est câblée QUE dans la synchro complète
  {
    V('la purge n\'est appelée que si toutesAnnees',
      /if \(toutesAnnees\) \{[\s\S]{0,200}_miroirPurgerAnnees_/.test(src2));
  }
}

/* ═══ COPIE DES DOCUMENTS AU MIROIR (2026-08-10) ══════════════════════
   Le geste le plus cher du portail (6-11 s) doit devenir une lecture de
   copie. On verifie surtout ce qui ne doit PAS arriver : copier en boucle,
   effacer sur une lecture ratee, saturer une passe. */
{
  console.log('\n═══ 6 ter. Copie des documents (topos / protocoles) ═══');
  const fs3 = require('fs');
  const src3 = fs3.readFileSync('../gas/miroir.gs', 'utf8');

  /* (08/12/2026) Une fonction tirée d'un texte source (version d'avant, pour les contre-épreuves). */
  const extraireDe = (source, nom) => {
    const i = source.indexOf('function ' + nom + '('); if (i < 0) throw new Error('fonction absente : ' + nom);
    let n = 0;
    for (let x = source.indexOf('{', i); x < source.length; x++) {
      if (source[x] === '{') n++; else if (source[x] === '}') { n--; if (!n) return source.slice(i, x + 1); }
    }
    throw new Error('fonction non fermée : ' + nom);
  };
  const faireDoc = (id, nom, maj, taille) => ({
    getId: () => id, getName: () => nom, getSize: () => taille,
    getMimeType: () => 'application/pdf',
    getLastUpdated: () => new Date(maj),
    getBlob: () => ({ getContentType: () => 'application/pdf', getBytes: () => 'OCTETS-' + id }),
  });
  const faireDossier = (fichiers, sous) => ({
    getFiles: () => { let i = 0; return { hasNext: () => i < fichiers.length, next: () => fichiers[i++] }; },
    getFolders: () => { const l = sous || []; let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; },
  });

  const monterDocs = (parDossier, opts) => {
    opts = opts || {};
    const envois = [];
    const props = { valeurs: {} };
    const c = vm.createContext({
      console, JSON, Date, Number, String, Object, Array, Math, Error, RegExp, Buffer,
      Logger: { log: () => {} },
      Utilities: {
        formatDate: (d) => new Date(d).toISOString().replace(/\.\d+Z$/, 'Z'),
        base64Encode: (s) => Buffer.from(String(s)).toString('base64'),
      },
      PropertiesService: { getScriptProperties: () => ({
        getProperty: (k) => (k in props.valeurs ? props.valeurs[k] : null),
        setProperty: (k, v) => { if (v.length > 9216) throw new Error('Limit exceeded: Properties value size'); props.valeurs[k] = v; },
        deleteProperty: (k) => { delete props.valeurs[k]; },
      }) },
      DriveApp: {
        getFoldersByName: (n) => {
          if (opts.enPanne && opts.enPanne === n) throw new Error('Drive injoignable');
          const d = parDossier[n];
          let pris = false;
          return { hasNext: () => !!d && !pris, next: () => { pris = true; return d; } };
        },
        getFileById: (id) => {
          if (opts.blobKO && opts.blobKO === id) throw new Error('lecture impossible');
          return { getBlob: () => ({ getContentType: () => 'application/pdf', getBytes: () => 'OCTETS-' + id }) };
        },
      },
      TOPOS_FOLDER: 'Planning-Med-Topos',
      PROTOS_FOLDER: 'Planning-Med-Protocoles',
      RECOS_FOLDER: 'Planning-Med-Recommandations',
      _miroirEnvoyer_: (items) => { envois.push(items); return { success: opts.envoiKO ? false : true }; },
      ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create: () => {} }) }) }) },
    });
    c.globalThis = c;
    const srcD = opts.source || src3;   // (08/12/2026) `source` : rejouer une version d'avant, pour la contre-épreuve
    ['DOC_POIDS_MAX', 'DOC_PROP_DATES', 'DOC_PROP_MORCEAU', 'DOC_PROP_MORCEAUX_MAX', 'DOC_PAR_PASSAGE', 'DOC_BUDGET_PASSAGE', 'DOC_PROFONDEUR'].forEach(n => {
      const d = srcD.match(new RegExp('const ' + n + ' *=[^;]+;')); if (d) vm.runInContext(d[0], c); });
    ['_docDossiers_', '_docsRecenser_', '_docsDatesLues_', '_docsDatesEcrites_', 'miroirDocuments'].forEach(n =>
      vm.runInContext(opts.source ? extraireDe(opts.source, n) : extraireFonction('../gas/miroir.gs', n), c));
    return { c, envois, props, lancer: () => vm.runInContext('miroirDocuments()', c) };
  };

  const T = 'Planning-Med-Topos', P = 'Planning-Med-Protocoles';

  // 1. Premiere passe : UN document copie, pas dix-sept
  {
    const docs = [faireDoc('a', 'Topo A.pdf', '2026-08-01T10:00:00Z', 500000),
                  faireDoc('b', 'Topo B.pdf', '2026-08-02T10:00:00Z', 600000),
                  faireDoc('c', 'Topo C.pdf', '2026-08-03T10:00:00Z', 700000)];
    const m = monterDocs({ [T]: faireDossier(docs), [P]: faireDossier([]) });
    const r = m.lancer();
    V('un seul document par passage', r.copies.length === 1, r);
    V('les autres sont annonces comme restants', r.restants === 2, r);
    V('la cle porte le prefixe doc_ et l\'identifiant Drive',
      Object.keys(m.envois[0]).every(k => /^doc_[a-z]$/.test(k)), Object.keys(m.envois[0]));
    const v = JSON.parse(m.envois[0][Object.keys(m.envois[0])[0]]);
    V('la valeur a la forme EXACTE de getTopo (success/name/mimeType/dataB64)',
      v.success === true && !!v.name && v.mimeType === 'application/pdf' && !!v.dataB64,
      Object.keys(v));
  }

  // 2. Rien ne bouge → passage a vide, aucun envoi (le cas 23 h sur 24)
  {
    const docs = [faireDoc('a', 'Topo A.pdf', '2026-08-01T10:00:00Z', 500000)];
    const m = monterDocs({ [T]: faireDossier(docs), [P]: faireDossier([]) });
    m.lancer();
    const r2 = m.lancer();
    V('deuxième passage : rien a faire', r2.rien === true, r2);
    V('et AUCUN envoi supplementaire', m.envois.length === 1, m.envois.length);
  }

  // 3. Document modifie → recopie ; document inchange → jamais recopie
  {
    const a = faireDoc('a', 'Topo A.pdf', '2026-08-01T10:00:00Z', 500000);
    const dossier = { fichiers: [a] };
    const m = monterDocs({ [T]: faireDossier(dossier.fichiers), [P]: faireDossier([]) });
    m.lancer();
    dossier.fichiers[0] = faireDoc('a', 'Topo A.pdf', '2026-08-09T10:00:00Z', 500000);
    const r = m.lancer();
    V('un document modifie est recopie', r.copies.length === 1, r);
  }

  // 4. LE GARDE-FOU : un dossier injoignable → aucune copie, aucun effacement
  {
    const m = monterDocs({ [T]: faireDossier([faireDoc('a', 'A.pdf', '2026-08-01T10:00:00Z', 5e5)]),
                           [P]: faireDossier([]) }, { enPanne: P });
    const r = m.lancer();
    V('dossier injoignable → refus explicite', !!r.refus, r);
    V('et AUCUN envoi', m.envois.length === 0, m.envois.length);
  }

  // 5. Document disparu du Drive → sa copie est effacee (valeur null)
  {
    const a = faireDoc('a', 'A.pdf', '2026-08-01T10:00:00Z', 5e5);
    const b = faireDoc('b', 'B.pdf', '2026-08-01T10:00:00Z', 5e5);
    const etat = { l: [a, b] };
    const m = monterDocs({ [T]: { getFiles: () => { let i = 0; return { hasNext: () => i < etat.l.length, next: () => etat.l[i++] }; }, getFolders: () => ({ hasNext: () => false }) },
                           [P]: faireDossier([]) });
    m.lancer(); m.lancer();                       // a puis b copies
    etat.l = [a];                                 // b retire du Drive
    const r = m.lancer();
    V('un document retire est efface du miroir', r.effaces === 1, r);
    const dernier = m.envois[m.envois.length - 1];
    V('l\'effacement passe par la valeur null', dernier['doc_b'] === null, dernier);
  }

  // 5 bis. (08/12/2026) AU-DELÀ DE 150 DOCUMENTS, PLUS AUCUN N'EST RECOPIÉ EN BOUCLE
  {
    /* Constaté en production : 157 documents, une écriture au relais chaque heure, jour et nuit.
       La liste des dates ne tenait que ~150 documents dans une propriété ; le surplus était oublié,
       donc recopié au passage suivant, sans fin. Identifiants à la longueur réelle de Drive (33). */
    const N = 160;
    const id = (i) => '1' + String(i).padStart(4, '0') + 'AbCdEfGhIjKlMnOpQrStUvWxYz01';
    const docs = []; for (let i = 0; i < N; i++) docs.push(faireDoc(id(i), 'Doc ' + i + '.pdf', '2026-0' + (1 + i % 9) + '-10T10:00:00Z', 40000));
    V('garde-fou : identifiants de 33 caractères, comme Drive', id(7).length === 33, id(7).length);
    const jouer = (m) => { let n = 0, r; do { r = m.lancer(); n++; } while (!r.rien && n < 60); return { passes: n, r }; };
    const m = monterDocs({ [T]: faireDossier(docs), [P]: faireDossier([]) });
    const j = jouer(m);
    V(N + ' documents : tous copiés, puis un passage À VIDE', j.r.rien === true && j.passes < 60, { passes: j.passes, r: j.r });
    const envoisApres = m.envois.length;
    for (let k = 0; k < 24; k++) m.lancer();                                   // une journée de passages horaires
    V('…et 24 passages plus tard : AUCUN envoi de plus (0 écriture au relais)', m.envois.length === envoisApres, m.envois.length - envoisApres);
    const noms = Object.keys(m.props.valeurs).filter(k => k.indexOf('MIROIR_DOCS_DATES') === 0).sort();
    V('la liste tient en plusieurs morceaux, chacun sous le plafond Google de 9 Ko', noms.length >= 2 && noms.every(k => m.props.valeurs[k].length <= 9216), noms.map(k => k + ':' + m.props.valeurs[k].length));
    const relu = vm.runInContext('_docsDatesLues_()', m.c);
    V('aucun document oublié : ' + N + ' dates relues', Object.keys(relu).length === N, Object.keys(relu).length);
    /* Contre-épreuve : le serveur d'avant, mêmes documents. */
    const avantSrc = require('child_process').execSync('git show f29be89:gas/miroir.gs', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 26 });
    const a = monterDocs({ [T]: faireDossier(docs), [P]: faireDossier([]) }, { source: avantSrc });
    const ja = jouer(a);
    const avantEnvois = a.envois.length;
    for (let k = 0; k < 24; k++) a.lancer();
    V('contre-épreuve — serveur d\'avant : jamais de passage à vide, il recopie encore à chaque passage', ja.r.rien !== true && a.envois.length - avantEnvois === 24, { rien: ja.r.rien, enPlus: a.envois.length - avantEnvois });
    /* La liste raccourcit : les morceaux en trop sont retirés, rien de périmé ne reste. */
    const peu = docs.slice(0, 20);
    const etat = { l: docs };
    const m2 = monterDocs({ [T]: { getFiles: () => { let i = 0; return { hasNext: () => i < etat.l.length, next: () => etat.l[i++] }; }, getFolders: () => ({ hasNext: () => false }) }, [P]: faireDossier([]) });
    jouer(m2); etat.l = peu; jouer(m2);
    const noms2 = Object.keys(m2.props.valeurs).filter(k => k.indexOf('MIROIR_DOCS_DATES') === 0);
    V('140 documents retirés du Drive : un seul morceau reste, 20 dates', noms2.length === 1 && Object.keys(vm.runInContext('_docsDatesLues_()', m2.c)).length === 20, noms2);
    /* Passage de l'ancien rangement au nouveau : la propriété unique d'avant est relue telle quelle. */
    const m3 = monterDocs({ [T]: faireDossier(docs.slice(0, 3)), [P]: faireDossier([]) });
    m3.props.valeurs.MIROIR_DOCS_DATES = JSON.stringify({ [id(0)]: '2026-01-10T10:00:00Z', [id(1)]: '2026-02-10T10:00:00Z', [id(2)]: '2026-03-10T10:00:00Z' });
    const r3 = m3.lancer();
    V('ancienne liste (une seule propriété) relue telle quelle : rien à recopier', r3.rien === true && m3.envois.length === 0, r3);
    m3.props.valeurs.MIROIR_DOCS_DATES = 'illisible{';
    const r4 = m3.lancer();
    V('liste illisible : pas d\'erreur, les documents sont simplement recopiés', !r4.refus && r4.copies.length >= 1, r4);
  }

  // 6. Trop lourd → ecarte, JAMAIS copie, et signale
  {
    const gros = faireDoc('g', 'Enorme.pdf', '2026-08-01T10:00:00Z', 20 * 1024 * 1024);
    const m = monterDocs({ [T]: faireDossier([gros]), [P]: faireDossier([]) });
    const r = m.lancer();
    V('un document trop lourd est ecarte', r.ecartes.length === 1, r);
    V('il n\'est PAS copie', m.envois.length === 0, m.envois.length);
  }

  // 7. Protocoles : deux niveaux de sous-dossiers (specialite > sous-dossier)
  {
    const p1 = faireDoc('p1', 'Antibio.pdf', '2026-08-01T10:00:00Z', 2e5);
    const p2 = faireDoc('p2', 'ACR.pdf', '2026-08-01T10:00:00Z', 2e5);
    const sousSous = faireDossier([p2]);
    const specialite = faireDossier([p1], [sousSous]);
    const m = monterDocs({ [T]: faireDossier([]), [P]: faireDossier([], [specialite]) });
    const rec = vm.runInContext('_docsRecenser_()', m.c);
    V('les protocoles sont vus sur DEUX niveaux', rec.docs.length === 2, rec.docs.map(d => d.nom));
  }

  // 7 bis. (26/09/2026) Recommandations : source > theme > PDF (TROIS niveaux)
  {
    const R = 'Planning-Med-Recommandations';
    const fiche = faireDoc('r1', 'RFE 2026 - Voies aeriennes.pdf', '2026-09-26T10:00:00Z', 7e4);
    const theme = faireDossier([fiche]);
    const source = faireDossier([], [theme]);
    const m = monterDocs({ [T]: faireDossier([]), [P]: faireDossier([]), [R]: faireDossier([], [source]) });
    const rec = vm.runInContext('_docsRecenser_()', m.c);
    V('les recommandations sont vues sur TROIS niveaux', rec.docs.length === 1 && rec.docs[0].id === 'r1', rec.docs.map(d => d.nom));
  }

  // 7 bis-2. (01/10/2026) Fiches pratiques : groupe > source > theme > PDF (4e niveau)
  //          + un niveau de marge ; au-dela, rien (descente bornee).
  {
    const R = 'Planning-Med-Recommandations';
    const reco = faireDoc('g4', 'RFE 2026 - Voies aeriennes.pdf', '2026-10-01T10:00:00Z', 7e4);
    const memo = faireDoc('m3', 'Duodénopancréatectomie céphalique.pdf', '2026-10-01T10:00:00Z', 9e4);
    const marge = faireDoc('n5', 'Niveau 5.pdf', '2026-10-01T10:00:00Z', 5e4);
    const tropLoin = faireDoc('n6', 'Niveau 6.pdf', '2026-10-01T10:00:00Z', 5e4);
    const groupe = faireDossier([], [faireDossier([], [faireDossier([reco], [faireDossier([marge], [faireDossier([tropLoin])])])])]);
    const fichesMemo = faireDossier([], [faireDossier([memo])]);
    const m = monterDocs({ [T]: faireDossier([]), [P]: faireDossier([]), [R]: faireDossier([], [groupe, fichesMemo]) });
    const rec = vm.runInContext('_docsRecenser_()', m.c);
    const ids = rec.docs.map(d => d.id).sort();
    V('un PDF au 4e niveau (groupe > source > thème) est recensé pour la copie', ids.includes('g4'), ids);
    V('un PDF de fiche mémo (source > spécialité) est recensé', ids.includes('m3'), ids);
    V('un niveau de marge au-delà est encore recensé', ids.includes('n5'), ids);
    V('la descente reste bornée (rien au-delà de DOC_PROFONDEUR)', !ids.includes('n6') && rec.ok, ids);
    const r = m.lancer();
    V('…et ces PDF partent bien au miroir sous doc_<id>', r.copies.length === 3 && 'doc_g4' in m.envois[0] && 'doc_m3' in m.envois[0], r);
  }

  // 7 ter. (26/09/2026) Budget par passage : les petites fiches passent par paquets
  {
    const petits = [];
    for (let i = 0; i < 20; i++) petits.push(faireDoc('f' + i, 'Fiche ' + i + '.pdf', '2026-09-26T10:00:00Z', 7e4));
    const m = monterDocs({ [T]: faireDossier([]), [P]: faireDossier(petits) });
    const r = m.lancer();
    V('20 fiches de 70 Ko : un paquet de 14 (budget 1 Mo), pas une seule', r.copies.length === 14, r);
    V('jamais plus de DOC_PAR_PASSAGE cles doc_ dans un envoi', Object.keys(m.envois[0]).length <= 15, Object.keys(m.envois[0]).length);
    V('les 6 autres restent a faire', r.restants === 6, r);
    const gros = [faireDoc('g1', 'Gros.pdf', '2026-09-26T10:00:00Z', 5e6), faireDoc('p1', 'Petit.pdf', '2026-09-26T10:00:00Z', 7e4)];
    const m2 = monterDocs({ [T]: faireDossier(gros), [P]: faireDossier([]) });
    const r2 = m2.lancer();
    V('un gros document passe seul (le premier passe toujours, meme au-dela du budget)', r2.copies.length === 1 && r2.copies[0] === 'Gros.pdf', r2);
  }

  // 8. Envoi en echec → les dates ne sont PAS enregistrees (on recopiera)
  {
    const m = monterDocs({ [T]: faireDossier([faireDoc('a', 'A.pdf', '2026-08-01T10:00:00Z', 5e5)]),
                           [P]: faireDossier([]) }, { envoiKO: true });
    m.lancer();
    const r2 = m.lancer();
    V('envoi rate → le document reste a copier', (r2.copies || []).length === 1, r2);
  }

  // 9. Blob illisible → erreur tracee, la tache ne leve pas
  {
    const m = monterDocs({ [T]: faireDossier([faireDoc('x', 'X.pdf', '2026-08-01T10:00:00Z', 5e5)]),
                           [P]: faireDossier([]) }, { blobKO: 'x' });
    let leve = false, r = null;
    try { r = m.lancer(); } catch (e) { leve = true; }
    V('un document illisible ne fait pas planter la tache', !leve && !!r, r);
    V('et l\'erreur est tracee', r && r.erreurs.length === 1, r && r.erreurs);
  }
}

/* ═══ ETAPE 3 : le portail lit la copie, et REPLIE si elle manque ═══════
   C'est la seule etape qui touche une page. Le repli est ce qui rend la
   bascule sans risque : un document non encore copie doit rester LENT,
   jamais casse. On le verifie dans les deux sens. */
{
  console.log('\n═══ 6 quater. Lecture d\'un document par le portail (miroir + repli) ═══');
  const fs4 = require('fs');
  const html = fs4.readFileSync('../index.html', 'utf8');

  const corps = html.match(/async function _lireDoc\(id, action\)\{[\s\S]*?\n\}/);
  V('la page contient bien _lireDoc', !!corps);

  const monter = (opts) => {
    const appels = { miroir: [], gas: [] };
    const c = vm.createContext({
      console, JSON, Object, String, Error,
      miroirRead: async (cles) => {
        appels.miroir.push(cles);
        if (opts.miroirKO) throw new Error('miroir injoignable');
        if (!opts.copie) return { success: true, data: {} };
        const d = {}; d[cles[0]] = opts.copie;
        return { success: true, data: d };
      },
      apiPost: async (p) => { appels.gas.push(p); return { success: true, name: 'via GAS.pdf', mimeType: 'application/pdf', dataB64: 'GAS' }; },
    });
    c.globalThis = c;
    vm.runInContext(corps[0], c);
    return { c, appels, lire: (id, act) => vm.runInContext(`_lireDoc(${JSON.stringify(id)}, ${JSON.stringify(act)})`, c) };
  };

  const attendre = (p) => { let r, e; p.then(v => r = v, x => e = x); return new Promise(res => setImmediate(() => res({ r, e }))); };

  (async () => {
    // 1. Copie presente → lecture miroir, AUCUN appel serveur
    {
      const m = monter({ copie: { success: true, name: 'Topo.pdf', mimeType: 'application/pdf', dataB64: 'MIROIR' } });
      const r = await m.lire('abc', 'getTopo');
      V('copie présente → contenu servi par le miroir', r.dataB64 === 'MIROIR', r && r.name);
      V('et AUCUN appel Apps Script', m.appels.gas.length === 0, m.appels.gas);
      V('la clé demandée est doc_<id>', m.appels.miroir[0][0] === 'doc_abc', m.appels.miroir[0]);
    }
    // 2. LE REPLI : copie absente → ancien chemin, document quand même servi
    {
      const m = monter({ copie: null });
      const r = await m.lire('abc', 'getTopo');
      V('copie absente → repli sur Apps Script', r.dataB64 === 'GAS', r);
      V('l\'action d\'origine est conservée', m.appels.gas[0].action === 'getTopo', m.appels.gas[0]);
      V('l\'identifiant est transmis', m.appels.gas[0].id === 'abc', m.appels.gas[0]);
    }
    // 3. Miroir en panne → repli, jamais d'erreur remontée
    {
      const m = monter({ miroirKO: true });
      const r = await m.lire('xyz', 'getProtocole');
      V('miroir injoignable → repli, document servi', r && r.success === true, r);
      V('et c\'est bien getProtocole qui part', m.appels.gas[0].action === 'getProtocole', m.appels.gas[0]);
    }
    // 4. Copie presente mais INCOMPLETE (sans contenu) → repli
    {
      const m = monter({ copie: { success: true, name: 'Vide.pdf' } });
      const r = await m.lire('abc', 'getTopo');
      V('copie sans contenu → repli (jamais un document vide à l\'écran)', r.dataB64 === 'GAS', r);
    }
    // 5. Le protocole passe par le MEME chemin que le topo
    {
      const m = monter({ copie: { success: true, name: 'P.pdf', mimeType: 'application/pdf', dataB64: 'MIROIR' } });
      await m.lire('p1', 'getProtocole');
      V('les protocoles lisent aussi la copie', m.appels.gas.length === 0, m.appels.gas);
    }

    // 6. Contrat de source : openDoc ne doit plus appeler apiPost en direct
    const bloc = html.match(/async function openDoc\([\s\S]*?\n\}/)[0];
    V('openDoc passe par _lireDoc', /_lireDoc\(/.test(bloc));
    V('openDoc n\'appelle plus apiPost directement', !/apiPost\(\{action:action/.test(bloc), bloc.slice(0, 0));

    console.log(`\n${ok} OK · ${ko} en échec`);
    if (ko) process.exit(1);
  })();
}
