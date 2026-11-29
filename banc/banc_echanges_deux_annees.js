/* ═══ BANC — ÉCHANGE ENTRE DEUX ANNÉES (29/11/2026) ═══
   Demande du responsable : échanger une garde de fin d'année contre une garde de l'année
   suivante. Une demande ne porte qu'une année et le juge des gardes ne lit qu'un onglet :
   l'échange était refusé (« Pas de garde G/G2 pour … »), et l'écran du comité disait
   « Échange entre deux années non géré ».

   Le VRAI code : echanges.gs entier + applyModification (Indispos.gs), dans un classeur
   simulé qui porte DEUX années entières (GARDES, INDISPOS, LIENS_R de chacune).

   Ce qui est éprouvé : l'échange joué comme deux dons croisés, chacun dans son année
   (gardes, repos du lendemain, récupération du samedi, 18 h repris) ; rien n'est écrit si
   l'un des deux est refusé ; la panne entre les deux écritures ; l'année sans suivi des
   récupérations exclue (pour le comité aussi) ; les 18 h ; la bourse ; le geste du comité ;
   et qu'un échange dans une seule année passe par le chemin d'avant, inchangé. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { Classeur, fabriqueVerrou, VERROUS, extraireFonction } = require('./stubs');
const { MARS } = require('./jeu_donnees');
let ok = 0, ko = 0;
const AUJOURDHUI = '2027-11-20';
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 260) : '')); } };

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function debutDe(annee) {
  const dow = new Date(annee, 0, 1).getDay();
  const off = dow === 1 ? 7 : dow === 0 ? 1 : 8 - dow;
  return new Date(annee, 0, 1 + off, 12, 0, 0);
}
function datesDe(annee) {
  const out = [], fin = iso(debutDe(annee + 1));
  for (let i = 0; i < 400; i++) { const d = new Date(debutDe(annee)); d.setDate(d.getDate() + i); if (iso(d) >= fin) break; out.push(iso(d)); }
  return out;
}

/* Monde à plusieurs années. opts.sansLiens = [années sans onglet LIENS_R] ; opts.liensR = { année: lignes }. */
function monde(annees, opts) {
  opts = opts || {};
  VERROUS.script = false; VERROUS.document = false;
  const cl = new Classeur();
  const dates = {};
  cl.ajouter('CONFIG', [['CLE', 'VALEUR'], ['DIAG_EMAIL', 'comite@example.test']]);
  annees.forEach(function (y) {
    dates[y] = datesDe(y);
    /* (29/11/2026) Une colonne par jour, rien de plus : comme le vrai classeur (GARDES_2027 s'arrête
       au dimanche 2/01/2028, colonne NA). Une colonne vide de trop laissait le juge écrire le repos du
       dernier dimanche dans une case qui n'existe pas en vrai. */
    const grille = () => [[''], [''], ['MAR'].concat(dates[y].map(() => ''))]
      .concat(MARS.slice(0, 8).map(id => [id].concat(dates[y].map(() => ''))));
    cl.ajouter(`GARDES_${y}`, grille());
    cl.ajouter(`INDISPOS_${y}`, grille());
    if ((opts.sansLiens || []).indexOf(y) < 0) cl.ajouter(`LIENS_R_${y}`, [['SAMEDI', 'MEDECIN', 'DATE R']].concat((opts.liensR || {})[y] || []));
  });
  const notifs = [], journal = [], republie = [], prevenu = [], gestes = [];
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Set, Math, Error, isNaN, parseInt, RegExp,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush: () => {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'MIROIR_PUSH_TOKEN' ? 'JETON' : (k === 'ECHANGES_OUVERTS' ? 'O' : null)), setProperty: () => {}, deleteProperty: () => {} }) },
    LockService: { getScriptLock: () => fabriqueVerrou('script'), getDocumentLock: () => fabriqueVerrou('document') },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create: () => {} }) }) }), deleteTrigger: () => {} },
    Utilities: { formatDate: (d) => { const x = new Date(d); if (Math.abs(x - Date.now()) < 60000) return opts.aujourdhui || AUJOURDHUI; return iso(x); } },
    Logger: { log: () => {} }, logAction: m => journal.push(String(m)),
    MailApp: { sendEmail: () => {}, getRemainingDailyQuota: () => 100 },
    TEST_YEAR: annees[0],
    generatePlanning: (y) => { republie.push(y); },
    notifPlanifier: (y) => { prevenu.push(y); },
    notifierPush_: (titre, corps, url, cible) => { notifs.push({ titre, corps, url, cible }); return { success: true }; },
    _miroirEnvoyerLot_: () => ({ success: true }),
  });
  ctx.globalThis = ctx;
  vm.runInContext(opts.juge || extraireFonction('../gas/Indispos.gs', 'applyModification'), ctx);   // opts.juge : un autre applyModification (contre-preuve)
  vm.runInContext(opts.source || fs.readFileSync(path.join(__dirname, '..', 'gas', 'echanges.gs'), 'utf8'), ctx);
  /* Le juge est observé (quels gestes, dans quelle année, à blanc ou non) et peut tomber en
     panne sur commande : c'est le seul moyen de jouer « la seconde écriture échoue ». */
  const vrai = ctx.applyModification;
  const panne = { quand: null };
  ctx.applyModification = function (mod) {
    gestes.push({ type: mod.type, year: mod.year, date: mod.date, blanc: !!mod.dryRun, de: mod.doctorId, a: mod.doctorId2 });
    if (panne.quand && panne.quand(mod)) throw new Error('Service Google indisponible');
    return vrai(mod);
  };
  const anneeDe = date => annees.find(y => dates[y].indexOf(date) > -1);
  const ligne = (f, mar) => f.lignes[f.lignes.findIndex(l => String(l[0]).trim() === mar)];
  const poser = (mar, date, code, prefixe) => { const y = anneeDe(date); ligne(cl.getSheetByName((prefixe || 'GARDES_') + y), mar)[dates[y].indexOf(date) + 1] = code; };
  const lire = (mar, date, prefixe) => { const y = anneeDe(date); return ligne(cl.getSheetByName((prefixe || 'GARDES_') + y), mar)[dates[y].indexOf(date) + 1] || ''; };
  const echanges = () => { const f = cl.getSheetByName('ECHANGES'); return f ? f.lignes.slice(1).filter(l => l[0]) : []; };
  const liens = y => cl.getSheetByName('LIENS_R_' + y).lignes.slice(1).map(l => l.slice(0, 3).map(String));
  const photo = () => JSON.stringify(annees.map(y => cl.getSheetByName('GARDES_' + y).lignes));
  return { cl, ctx, dates, poser, lire, echanges, liens, photo, notifs, journal, republie, prevenu, gestes, panne };
}
const COL = { ID: 0, TYPE: 2, ANNEE: 3, DATE: 4, DATE2: 5, DEMANDEUR: 6, RECEVEUR: 7, ETAT: 8, INFO: 11, OFFRE: 12 };
const user = id => JSON.stringify({ id: id, role: 'mar', name: 'DR ' + id });
const run = (b, code) => vm.runInContext(code, b.ctx);
const essai = (b, code) => { try { return { r: run(b, code) }; } catch (e) { return { err: e.message }; } };
const J = JSON.stringify;
const lendemain = ds => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + 1); return iso(d); };
const creer = (b, qui, type, year, date, date2, receveur, plus) =>
  essai(b, `creerEchange(${user(qui)}, Object.assign({ type:${J(type)}, year:${year}, date:${J(date)}, date2:${J(date2)}, receveur:${J(receveur)} }, ${J(plus || {})}))`);
const repondre = (b, qui, id, plus) => essai(b, `repondreEchange(${user(qui)}, Object.assign({ id:${J(id)}, reponse:'accepter' }, ${J(plus || {})}))`);

/* Les deux gardes de l'exemple du responsable : une de mi-décembre, une d'octobre suivant. */
const D1 = '2027-12-16', D2 = '2028-10-05';          // deux jeudis
function decor(b) {
  b.poser('ALPHA', D1, 'G'); b.poser('ALPHA', lendemain(D1), 'RG');
  b.poser('BRAVO', D2, 'G2'); b.poser('BRAVO', lendemain(D2), 'RG');
}

console.log('\n═══ 1. L\'année d\'une date est celle de l\'onglet qui la contient ═══');
{
  const b = monde([2027, 2028]);
  const a = ds => run(b, `_echangesAnneeDe_(${J(ds)})`);
  V('une date de décembre 2027 est en 2027', a('2027-12-16') === 2027);
  V('le premier jour de l\'onglet 2028 est en 2028', a(b.dates[2028][0]) === 2028, b.dates[2028][0]);
  V('les premiers jours de janvier 2028 appartiennent encore à 2027', a(b.dates[2027][b.dates[2027].length - 1]) === 2027 && /^2028-01-/.test(b.dates[2027][b.dates[2027].length - 1]), b.dates[2027].slice(-1));
  V('même découpage que les onglets du banc, sur trois années', [2027, 2028].every(y => b.dates[y].every(d => a(d) === y)));
  const un = run(b, `_echangesParts_({ TYPE:'echange', ANNEE:2027, DATE:'2027-03-04', DATE2:'2027-12-16', DEMANDEUR:'ALPHA', RECEVEUR:'BRAVO' })`);
  V('un échange dans une seule année reste UNE demande, inchangée', un.length === 1 && un[0].TYPE === 'echange');
  const fin = run(b, `_echangesParts_({ TYPE:'echange', ANNEE:2027, DATE:'2027-12-16', DATE2:${J(b.dates[2027][b.dates[2027].length - 1])}, DEMANDEUR:'ALPHA', RECEVEUR:'BRAVO' })`);
  V('fin décembre contre les premiers jours de janvier (même onglet) : UNE demande aussi', fin.length === 1);
  const deux = run(b, `_echangesParts_({ TYPE:'echange', ANNEE:2027, DATE:${J(D1)}, DATE2:${J(D2)}, DEMANDEUR:'ALPHA', RECEVEUR:'BRAVO' })`);
  V('deux années : deux dons croisés, chacun dans son année',
    deux.length === 2 && deux[0].TYPE === 'don' && deux[0].ANNEE === 2027 && deux[0].DATE === D1 && deux[0].DEMANDEUR === 'ALPHA' && deux[0].RECEVEUR === 'BRAVO'
    && deux[1].TYPE === 'don' && deux[1].ANNEE === 2028 && deux[1].DATE === D2 && deux[1].DEMANDEUR === 'BRAVO' && deux[1].RECEVEUR === 'ALPHA', deux);
  const don = run(b, `_echangesParts_({ TYPE:'don', ANNEE:2027, DATE:${J(D1)}, DATE2:'', DEMANDEUR:'ALPHA', RECEVEUR:'BRAVO' })`);
  V('un don n\'est jamais découpé', don.length === 1 && don[0].TYPE === 'don');
}

console.log('\n═══ 2. Proposer puis accepter : chaque garde change de mains dans son année ═══');
{
  const b = monde([2027, 2028]); decor(b);
  const avant = b.photo();
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  V('la proposition est acceptée par le serveur', c.r && c.r.id, c);
  V('rien n\'est écrit à la proposition', b.photo() === avant);
  V('les deux dons ont été vérifiés à blanc, un par année', b.gestes.filter(g => g.blanc && g.type === 'donGarde').map(g => g.year).join() === '2027,2028', b.gestes);
  const l = run(b, 'getEchangesEnveloppe()').echanges.filter(x => x.id === c.r.id);
  V('la demande est UNE ligne « echange », année de la première garde', b.echanges().length === 1 && l.length === 1 && l[0].type === 'echange' && Number(l[0].annee) === 2027 && l[0].date === D1 && l[0].date2 === D2, l);
  V('le collègue est prévenu, les deux dates avec leur année', b.notifs.length === 1 && b.notifs[0].cible.id === 'BRAVO' && /16\/12\/2027/.test(b.notifs[0].corps) && /05\/10\/2028/.test(b.notifs[0].corps), b.notifs);
  b.notifs.length = 0; b.gestes.length = 0;
  const r = repondre(b, 'BRAVO', c.r.id);
  V('l\'échange est accepté', r.r && r.r.etat === 'acceptee', r);
  V('2027 : la garde et son repos passent au collègue', b.lire('BRAVO', D1) === 'G' && b.lire('BRAVO', lendemain(D1)) === 'RG' && b.lire('ALPHA', D1) === '' && b.lire('ALPHA', lendemain(D1)) === '', [b.lire('BRAVO', D1), b.lire('ALPHA', D1)]);
  V('2028 : la garde (rôle conservé) et son repos passent au demandeur', b.lire('ALPHA', D2) === 'G2' && b.lire('ALPHA', lendemain(D2)) === 'RG' && b.lire('BRAVO', D2) === '' && b.lire('BRAVO', lendemain(D2)) === '', [b.lire('ALPHA', D2), b.lire('BRAVO', D2)]);
  const reels = b.gestes.filter(g => !g.blanc);
  V('deux écritures réelles, dans l\'ordre : 2027 puis 2028', reels.length === 2 && reels[0].year === 2027 && reels[1].year === 2028, reels);
  { const avantEcrire = b.gestes.slice(0, b.gestes.findIndex(g => !g.blanc)).filter(g => g.blanc).map(g => g.year);
    V('…et les DEUX années ont été vérifiées à blanc juste avant la première écriture', avantEcrire.slice(-2).join() === '2027,2028', b.gestes); }
  V('la demande est « acceptee »', b.echanges().find(x => x[COL.ID] === c.r.id)[COL.ETAT] === 'acceptee');
  V('les deux MAR reçoivent « Échange confirmé », avec les deux dates', b.notifs.filter(n => n.titre === 'Échange confirmé').map(n => n.cible.id).sort().join() === 'ALPHA,BRAVO'
    && /05\/10\/2028/.test(b.notifs[0].corps) && /16\/12\/2027/.test(b.notifs[0].corps), b.notifs);
}

console.log('\n═══ 3. Un des deux dons est refusé : rien n\'est écrit, nulle part ═══');
{
  const b = monde([2027, 2028]); decor(b);
  b.poser('ALPHA', '2028-10-04', 'G');                // la veille : deux gardes de suite pour le demandeur en 2028
  const avant = b.photo();
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  V('la proposition est refusée dès l\'envoi', !!c.err, c);
  V('aucune case n\'a bougé, dans aucune des deux années', b.photo() === avant);
  V('aucune demande n\'est créée', b.echanges().length === 0);
  V('aucune écriture réelle n\'a été tentée', b.gestes.every(g => g.blanc), b.gestes);
}
{
  /* Le planning bouge entre la proposition et l'acceptation : la garde 2028 du collègue est partie. */
  const b = monde([2027, 2028]); decor(b);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  b.poser('BRAVO', D2, ''); b.poser('BRAVO', lendemain(D2), ''); b.poser('CHARLI', D2, 'G2'); b.poser('CHARLI', lendemain(D2), 'RG');
  const avant = b.photo(); b.gestes.length = 0;
  const r = repondre(b, 'BRAVO', c.r.id);
  V('acceptation d\'une demande devenue impossible : état « impossible »', r.r && r.r.etat === 'impossible', r);
  V('…et la garde 2027, qui aurait pu passer seule, n\'a PAS bougé', b.photo() === avant && b.lire('ALPHA', D1) === 'G');
  V('…aucune écriture réelle', b.gestes.every(g => g.blanc), b.gestes);
}

console.log('\n═══ 4. Panne entre les deux écritures : la première est rendue ═══');
{
  const b = monde([2027, 2028]); decor(b);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  const avant = b.photo();
  b.panne.quand = mod => !mod.dryRun && mod.year === 2028;
  const r = repondre(b, 'BRAVO', c.r.id);
  b.panne.quand = null;
  V('la demande passe « impossible »', r.r && r.r.etat === 'impossible', r);
  V('la garde 2027 est revenue à son titulaire : le planning est celui d\'avant', b.photo() === avant, [b.lire('ALPHA', D1), b.lire('BRAVO', D1)]);
  V('le motif dit que rien n\'a changé', /rien n'a changé/.test(r.r.error || '') && /16\/12\/2027/.test(r.r.error || ''), r.r.error);
  V('la trace est au registre', b.journal.some(m => /échange entre deux années interrompu/.test(m)), b.journal.slice(-3));
}
{
  const b = monde([2027, 2028]); decor(b);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  let reels = 0;
  b.panne.quand = mod => !mod.dryRun && (++reels) >= 2;        // la seconde écriture ET l'annulation échouent
  const r = repondre(b, 'BRAVO', c.r.id);
  b.panne.quand = null;
  V('annulation impossible elle aussi : le motif le DIT au comité', r.r && r.r.etat === 'impossible' && /ATTENTION/.test(r.r.error || '') && /à corriger par le comité/.test(r.r.error || ''), r);
  V('…et le motif est gardé sur la demande', /ATTENTION/.test(String(b.echanges().find(x => x[COL.ID] === c.r.id)[COL.INFO])), b.echanges()[0]);
}

{
  /* Le collègue était noté en vacances le jour de la garde 2027 et l'a confirmé : son absence est
     effacée par le premier don. Si la seconde écriture tombe, la garde revient, pas l'absence. */
  const b = monde([2027, 2028]); decor(b);
  b.poser('BRAVO', D1, 'V');
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  const q = repondre(b, 'BRAVO', c.r && c.r.id);
  V('le collègue noté en vacances est interrogé avant d\'écrire', /^\[ABS\]/.test(q.err || ''), [c, q]);
  b.panne.quand = mod => !mod.dryRun && mod.year === 2028;
  const r = repondre(b, 'BRAVO', c.r.id, { accepteAbsence: true });
  b.panne.quand = null;
  V('panne : la garde 2027 est rendue', r.r && r.r.etat === 'impossible' && b.lire('ALPHA', D1) === 'G' && b.lire('BRAVO', D1) !== 'G', [r, b.lire('ALPHA', D1), b.lire('BRAVO', D1)]);
  V('…et l\'absence effacée est signalée au comité, à reposer', /à reposer par le comité : V du 16\/12\/2027 \(BRAVO\)/.test(r.r.error || ''), r.r && r.r.error);
}

console.log('\n═══ 5. Une année sans suivi des récupérations est exclue ═══');
{
  const b = monde([2026, 2027], { sansLiens: [2026], aujourdhui: '2026-11-29' });
  const d26 = '2026-12-17', d27 = '2027-10-07';
  b.poser('ALPHA', d26, 'G'); b.poser('ALPHA', lendemain(d26), 'RG');
  b.poser('BRAVO', d27, 'G'); b.poser('BRAVO', lendemain(d27), 'RG');
  const avant = b.photo();
  const c = creer(b, 'ALPHA', 'echange', 2026, d26, d27, 'BRAVO');
  V('2026 contre 2027 : refusé', /2026 ne s'échangent pas dans l'application/.test(c.err || ''), c);
  const c2 = creer(b, 'BRAVO', 'echange', 2027, d27, d26, 'ALPHA');
  V('2027 contre 2026 (proposé dans l\'autre sens) : refusé aussi', /2026 ne s'échangent pas dans l'application/.test(c2.err || ''), c2);
  V('rien n\'a bougé', b.photo() === avant && b.echanges().length === 0);
  const k = essai(b, `appliquerGesteComite_({ type:'echangeGardeJours', year:2026, date:${J(d26)}, doctorId:'ALPHA', date2:${J(d27)}, doctorId2:'BRAVO' })`);
  V('le comité non plus ne croise pas 2026 avec une autre année', /2026 ne s'échangent pas/.test(k.err || '') && b.photo() === avant, k);
}

console.log('\n═══ 6. Samedi : chaque récupération suit son samedi, dans son année ═══');
{
  const S1 = '2027-12-11', R1 = '2027-12-20', S2 = '2028-10-07', R2 = '2028-10-16';     // deux samedis, deux lundis
  const b = monde([2027, 2028], { liensR: { 2027: [[S1, 'ALPHA', R1]], 2028: [[S2, 'BRAVO', R2]] } });
  b.poser('ALPHA', S1, 'G'); b.poser('ALPHA', lendemain(S1), 'RG'); b.poser('ALPHA', R1, 'R');
  b.poser('BRAVO', S2, 'G'); b.poser('BRAVO', lendemain(S2), 'RG'); b.poser('BRAVO', R2, 'R');
  const c = creer(b, 'ALPHA', 'echange', 2027, S1, S2, 'BRAVO');
  const r = repondre(b, 'BRAVO', c.r && c.r.id);
  V('samedi contre samedi, deux années : accepté', r.r && r.r.etat === 'acceptee', [c, r]);
  V('2027 : la récupération passe à celui qui tient désormais le samedi', b.lire('BRAVO', R1) === 'R' && b.lire('ALPHA', R1) === '', [b.lire('BRAVO', R1), b.lire('ALPHA', R1)]);
  V('2028 : idem dans l\'autre sens', b.lire('ALPHA', R2) === 'R' && b.lire('BRAVO', R2) === '', [b.lire('ALPHA', R2), b.lire('BRAVO', R2)]);
  V('les liens suivent, chacun dans son onglet', J(b.liens(2027)) === J([[S1, 'BRAVO', R1]]) && J(b.liens(2028)) === J([[S2, 'ALPHA', R2]]), [b.liens(2027), b.liens(2028)]);
  V('les deux plannings sont republiés', b.republie.indexOf(2027) > -1 && b.republie.indexOf(2028) > -1, b.republie);
}

console.log('\n═══ 7. 18 h : échange entre deux années, et 18 h repris avec la garde ═══');
{
  const b = monde([2027, 2028]);
  const h1 = '2027-12-14', h2 = '2028-10-03';
  b.poser('ALPHA', h1, '18'); b.poser('BRAVO', h2, '18');
  const c = creer(b, 'ALPHA', 'echange18', 2027, h1, h2, 'BRAVO');
  const r = repondre(b, 'BRAVO', c.r && c.r.id);
  V('deux 18 h échangés entre deux années', r.r && r.r.etat === 'acceptee' && b.lire('BRAVO', h1) === '18' && b.lire('ALPHA', h1) === '' && b.lire('ALPHA', h2) === '18' && b.lire('BRAVO', h2) === '', [c, r]);
  V('…par deux dons de 18 h, un par année', b.gestes.filter(g => !g.blanc).map(g => g.type + g.year).join() === 'don18Jour2027,don18Jour2028', b.gestes.filter(g => !g.blanc));
}
{
  const b = monde([2027, 2028]); decor(b);
  b.poser('BRAVO', D1, '18');                          // le collègue est de 18 h le jour de la garde qu'il reçoit
  const c0 = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  V('le demandeur est prévenu qu\'il reprendra ce 18 h', /^\[18\]/.test(c0.err || ''), c0);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO', { accepte18: true });
  const r = repondre(b, 'BRAVO', c.r && c.r.id);
  V('accepté : le 18 h du collègue passe au demandeur, dans la bonne année', r.r && r.r.etat === 'acceptee' && b.lire('BRAVO', D1) === 'G' && b.lire('ALPHA', D1) === '18', [r, b.lire('ALPHA', D1), b.lire('BRAVO', D1)]);
}

console.log('\n═══ 8. Bourse : une garde de l\'autre année proposée sur une offre ═══');
{
  const b = monde([2027, 2028]); decor(b);
  const o = run(b, `deposerBourse(${user('BRAVO')}, { year:2028, date:${J(D2)}, mode:'echange', souhait:'' })`);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO', { offre: o.id });
  V('la proposition sur l\'offre est reçue', c.r && c.r.id, c);
  const r = repondre(b, 'BRAVO', c.r && c.r.id);
  V('le donneur l\'accepte : les deux gardes changent de mains', r.r && r.r.etat === 'acceptee' && b.lire('BRAVO', D1) === 'G' && b.lire('ALPHA', D2) === 'G2', r);
  V('l\'offre est close', b.echanges().find(x => x[COL.ID] === o.id)[COL.ETAT] !== 'attente', b.echanges().find(x => x[COL.ID] === o.id));
}

console.log('\n═══ 9. Demande en attente dont une garde est partie : fermée « sans objet » ═══');
{
  const b = monde([2027, 2028]); decor(b);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  b.poser('BRAVO', D2, ''); b.poser('BRAVO', lendemain(D2), '');           // la garde 2028 du collègue a disparu
  const n = run(b, '_echangesSansObjet_()');
  const l = b.echanges().find(x => x[COL.ID] === c.r.id);
  V('la garde de la SECONDE année est bien cherchée dans son onglet', n === 1 && l[COL.ETAT] === 'sansobjet' && /BRAVO/i.test(String(l[COL.INFO])) && /05\/10\/2028/.test(String(l[COL.INFO])), [n, l]);
}
{
  const b = monde([2027, 2028]); decor(b);
  const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
  V('tant que les deux gardes sont tenues, la demande reste en attente', run(b, '_echangesSansObjet_()') === 0 && b.echanges().find(x => x[COL.ID] === c.r.id)[COL.ETAT] === 'attente');
}

console.log('\n═══ 10. Le comité : même mécanique ═══');
{
  const b = monde([2027, 2028]); decor(b);
  const avant = b.photo();
  const blanc = essai(b, `appliquerGesteComite_({ type:'echangeGardeJours', year:2027, date:${J(D1)}, doctorId:'ALPHA', date2:${J(D2)}, doctorId2:'BRAVO', dryRun:true })`);
  V('à blanc : accepté, rien d\'écrit', !blanc.err && b.photo() === avant, blanc);
  const k = essai(b, `appliquerGesteComite_({ type:'echangeGardeJours', year:2027, date:${J(D1)}, doctorId:'ALPHA', date2:${J(D2)}, doctorId2:'BRAVO', par:'comité' })`);
  V('pour de bon : les deux gardes changent de mains', !k.err && b.lire('BRAVO', D1) === 'G' && b.lire('ALPHA', D2) === 'G2' && b.lire('ALPHA', D1) === '' && b.lire('BRAVO', D2) === '', k);
  const src = fs.readFileSync(path.join(__dirname, '..', 'gas', 'gardes.gs'), 'utf8');
  V('l\'action du comité aiguille aussi l\'essai à blanc vers les deux dons', /_deuxAnnees = _mod\.type === 'echangeGardeJours'/.test(src) && /\(!_mod\.dryRun \|\| _deuxAnnees\)/.test(src));
  const adm = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  V('l\'écran du comité ne refuse plus « Échange entre deux années non géré »', !/Échange entre deux années non géré/.test(adm));
}
{
  /* Fin décembre contre les premiers jours de janvier : même onglet, échange ordinaire. */
  const b = monde([2027, 2028]);
  const fin = b.dates[2027][b.dates[2027].length - 2];           // un jour de janvier 2028 rangé dans l'onglet 2027
  b.poser('ALPHA', D1, 'G'); b.poser('ALPHA', lendemain(D1), 'RG'); b.poser('BRAVO', fin, 'G'); b.poser('BRAVO', lendemain(fin), 'RG');
  const k = essai(b, `appliquerGesteComite_({ type:'echangeGardeJours', year:2028, date:${J(fin)}, doctorId:'BRAVO', date2:${J(D1)}, doctorId2:'ALPHA', par:'comité' })`);
  V('décembre ↔ début janvier du même onglet : un échange ordinaire, dans l\'année de l\'onglet', !k.err && /^2028-01-/.test(fin) && b.lire('ALPHA', fin) === 'G' && b.lire('BRAVO', D1) === 'G'
    && b.gestes.filter(g => !g.blanc).length === 1 && b.gestes.filter(g => !g.blanc)[0].type === 'echangeGardeJours' && b.gestes.filter(g => !g.blanc)[0].year === 2027, [k, b.gestes]);
}

console.log('\n═══ 11. Un échange dans UNE année passe par le chemin d\'avant ═══');
{
  const b = monde([2027, 2028]);
  const a = '2027-12-09', z = '2027-12-16';
  b.poser('ALPHA', a, 'G'); b.poser('ALPHA', lendemain(a), 'RG'); b.poser('BRAVO', z, 'G2'); b.poser('BRAVO', lendemain(z), 'RG');
  const c = creer(b, 'ALPHA', 'echange', 2027, a, z, 'BRAVO');
  const r = repondre(b, 'BRAVO', c.r && c.r.id);
  V('accepté', r.r && r.r.etat === 'acceptee' && b.lire('BRAVO', a) === 'G' && b.lire('ALPHA', z) === 'G2', [c, r]);
  V('UN seul geste « échange », aucun don', b.gestes.every(g => g.type === 'echangeGardeJours' && g.year === 2027) && b.gestes.filter(g => !g.blanc).length === 1, b.gestes);
}

console.log('\n═══ 12. Contre-preuve : la version d\'avant refusait ═══');
{
  let av = null;
  try { av = require('child_process').execSync('git show 3bd0d99:gas/echanges.gs', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
  if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
  else {
    V('avant : aucune notion de deux années dans le serveur', !/_echangesParts_|_echangesAnneeDe_/.test(av));
    const b = monde([2027, 2028], { source: av }); decor(b);       // l'ancien echanges.gs, dans le même monde
    const c = creer(b, 'ALPHA', 'echange', 2027, D1, D2, 'BRAVO');
    V('avant : la même proposition était refusée', !!c.err && b.echanges().length === 0, c);
  }
  const adm = (() => { try { return require('child_process').execSync('git show 3bd0d99:admin.html', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) { return null; } })();
  if (adm) V('avant : l\'écran du comité refusait', /Échange entre deux années non géré/.test(adm));
}

console.log('\n═══ 13. Les écrans : la date de l\'autre année porte son millésime ═══');
{
  const idx = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const f = new Function(idx.match(/function _echJour\(date\)\{[^\n]+/)[0] + idx.match(/function _echCourt\(date\)\{[^\n]+/)[0] + idx.match(/function _echCourtAn\(date, autre\)\{[^\n]+/)[0] + 'return _echCourtAn;')();
  V('même année : « 16/12 », comme avant', f('2027-12-16', '2027-03-04') === '16/12', f('2027-12-16', '2027-03-04'));
  V('autre année : « 05/10/2028 »', f('2028-10-05', '2027-12-16') === '05/10/2028', f('2028-10-05', '2027-12-16'));
  V('la carte d\'une demande, la proposition sur une offre et le choix du donneur s\'en servent', (idx.match(/_echCourtAn\(/g) || []).length >= 5 && /_echDateLongue\(p\.date, e\.date\)/.test(idx), (idx.match(/_echCourtAn\(/g) || []).length);
  const gm = fs.readFileSync(path.join(__dirname, '..', 'docs', 'guide-mar.html'), 'utf8'), gc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'guide-comite.html'), 'utf8');
  V('les deux guides le disent', /deux années différentes/.test(gm) && /deux années différentes/.test(gc));
}

console.log('\n═══ 14. Jonction de deux années : deux gardes de suite refusées ═══');
/* (29/11/2026) Le contrôle « pas deux gardes de suite » ne lisait que l'onglet de l'année.
   Chaque onglet commence un lundi : la veille du premier lundi (dernier dimanche de l'onglet
   d'avant) et le lendemain du dernier dimanche (premier lundi de l'onglet d'après) lui
   échappaient. Les mêmes situations au milieu d'une année servent de témoins. */
{
  const b0 = monde([2027, 2028]);
  const DIM = b0.dates[2027][b0.dates[2027].length - 1], LUN = b0.dates[2028][0], SAM = b0.dates[2027][b0.dates[2027].length - 2];
  const MAR = lendemain(LUN);
  V('géométrie : l\'onglet 2027 finit le dimanche 02/01/2028, 2028 commence le lundi 03/01/2028',
    DIM === '2028-01-02' && new Date(DIM + 'T12:00:00').getDay() === 0 && LUN === '2028-01-03' && SAM === '2028-01-01', [SAM, DIM, LUN]);
  V('le monde a une colonne par jour, comme le vrai classeur (pas de colonne vide en trop)',
    b0.cl.getSheetByName('GARDES_2027').getLastColumn() === b0.dates[2027].length + 1, b0.cl.getSheetByName('GARDES_2027').getLastColumn());
  const don = (b, y, d, de, a) => essai(b, `applyModification({ type:'donGarde', year:${y}, date:${J(d)}, doctorId:${J(de)}, doctorId2:${J(a)} })`);
  const CONSEC = /deux gardes consecutives sont impossibles/;
  /* Mi-année : un dimanche et son lundi dans le même onglet. */
  const mD = '2027-06-13', mL = '2027-06-14', mM = '2027-06-15';
  const scene1 = (b, d, l, m) => { b.poser('ALPHA', d, 'G'); b.poser('BRAVO', l, 'G'); b.poser('BRAVO', m, 'RG'); };
  const scene2 = (b, d, l, m) => { scene1(b, d, l, m); b.poser('ALPHA', l, 'RG'); };

  { const b = monde([2027, 2028]); scene1(b, mD, mL, mM); const r = don(b, 2027, mL, 'BRAVO', 'ALPHA');
    V('témoin 1 (mi-année) : de garde le dimanche, la garde du lundi est refusée', CONSEC.test(r.err || ''), r); }
  { const b = monde([2027, 2028]); scene1(b, DIM, LUN, MAR); const avant = b.photo(); const r = don(b, 2028, LUN, 'BRAVO', 'ALPHA');
    V('cas 1 (jonction) : de garde le dernier dimanche de 2027, la garde du lundi 03/01/2028 est refusée', CONSEC.test(r.err || '') && r.err.indexOf(DIM) > -1, r);
    V('cas 1 : rien n\'a bougé, dans aucune des deux années', b.photo() === avant); }
  { const b = monde([2027, 2028]); scene2(b, mD, mL, mM); const r = don(b, 2027, mL, 'BRAVO', 'ALPHA');
    V('témoin 2 (mi-année) : même refus quand son repos du lundi est posé', CONSEC.test(r.err || '') && b.lire('ALPHA', mL) === 'RG', r); }
  { const b = monde([2027, 2028]); scene2(b, DIM, LUN, MAR); const avant = b.photo(); const r = don(b, 2028, LUN, 'BRAVO', 'ALPHA');
    V('cas 2 (jonction) : refusé aussi', CONSEC.test(r.err || ''), r);
    V('cas 2 : son repos du lundi 03/01/2028 est intact après le refus (RG, pas G)', b.lire('ALPHA', LUN) === 'RG' && b.lire('BRAVO', LUN) === 'G' && b.lire('ALPHA', MAR) === '', [b.lire('ALPHA', LUN), b.lire('BRAVO', LUN)]);
    V('cas 2 : aucune autre case n\'a bougé', b.photo() === avant); }
  /* Cas 3 : garde samedi, repos dimanche, garde lundi (« garde-repos-garde ») — permis, décision du
     responsable du 29/11/2026 : accepté des deux côtés, la jonction ne change rien. */
  { const b = monde([2027, 2028]); b.poser('ALPHA', '2027-06-14', 'G'); b.poser('ALPHA', '2027-06-15', 'RG'); b.poser('BRAVO', '2027-06-12', 'G'); b.poser('BRAVO', '2027-06-13', 'RG');
    const r = don(b, 2027, '2027-06-12', 'BRAVO', 'ALPHA');
    V('témoin 3 (mi-année) : garde-repos-garde accepté', r.r === true && b.lire('ALPHA', '2027-06-12') === 'G' && b.lire('ALPHA', '2027-06-13') === 'RG' && b.lire('ALPHA', '2027-06-14') === 'G', r); }
  { const b = monde([2027, 2028]); b.poser('ALPHA', LUN, 'G'); b.poser('ALPHA', MAR, 'RG'); b.poser('BRAVO', SAM, 'G'); b.poser('BRAVO', DIM, 'RG');
    const r = don(b, 2027, SAM, 'BRAVO', 'ALPHA');
    V('cas 3 (jonction) : garde-repos-garde accepté aussi (samedi 01/01, repos dimanche, garde lundi 03/01)', r.r === true && b.lire('ALPHA', SAM) === 'G' && b.lire('ALPHA', DIM) === 'RG' && b.lire('ALPHA', LUN) === 'G', r); }

  /* Les autres chemins du même juge. */
  { const b = monde([2027, 2028]); scene1(b, DIM, LUN, MAR); const avant = b.photo();
    const c = creer(b, 'BRAVO', 'don', 2028, LUN, '', 'ALPHA');
    V('entre MAR : le don proposé est refusé dès l\'envoi, aucune demande créée', CONSEC.test(c.err || '') && b.echanges().length === 0 && b.photo() === avant, c); }
  { const b = monde([2027, 2028]); scene1(b, DIM, LUN, MAR); const avant = b.photo();
    const o = essai(b, `deposerBourse(${user('BRAVO')}, { year:2028, date:${J(LUN)}, mode:'don', souhait:'' })`);
    const p = o.r ? essai(b, `prendreBourse(${user('ALPHA')}, { id:${J(o.r.id)} })`) : o;
    V('bourse : la garde du lundi en vitrine ne peut pas être prise par le MAR de garde le dimanche', !!o.r && CONSEC.test((p.err || (p.r && p.r.error) || '')) && b.lire('ALPHA', LUN) === '' && b.lire('BRAVO', LUN) === 'G', [o, p]);
    V('bourse : planning intact', b.photo() === avant); }
  { const b = monde([2027, 2028]); scene1(b, DIM, LUN, MAR); const avant = b.photo();
    const k = essai(b, `appliquerGesteComite_({ type:'donGarde', year:2028, date:${J(LUN)}, doctorId:'BRAVO', doctorId2:'ALPHA', par:'comité' })`);
    V('comité : le même don est refusé', CONSEC.test(k.err || '') && b.photo() === avant, k); }
  { const b = monde([2027, 2028]); b.poser('ALPHA', DIM, 'G'); b.poser('ALPHA', '2028-01-20', 'G'); b.poser('ALPHA', '2028-01-21', 'RG'); b.poser('BRAVO', LUN, 'G'); b.poser('BRAVO', MAR, 'RG');
    const avant = b.photo();
    const k = essai(b, `applyModification({ type:'echangeGardeJours', year:2028, date:${J(LUN)}, doctorId:'BRAVO', date2:'2028-01-20', doctorId2:'ALPHA' })`);
    V('échange de deux jours : recevoir le lundi 03/01 en étant de garde le dimanche est refusé', CONSEC.test(k.err || '') && b.photo() === avant, k); }
  { const b = monde([2027, 2028]); b.poser('ALPHA', LUN, 'G'); b.poser('ALPHA', MAR, 'RG'); b.poser('BRAVO', MAR, 'G'); b.poser('BRAVO', lendemain(MAR), 'RG'); b.poser('BRAVO', DIM, 'G');
    const avant = b.photo();
    const k = essai(b, `applyModification({ type:'echangeGardeJours', year:2028, date:${J(LUN)}, doctorId:'ALPHA', date2:${J(MAR)}, doctorId2:'BRAVO' })`);
    V('échange de deux gardes qui se suivent (lundi/mardi) : la veille du lundi est lue dans 2027', CONSEC.test(k.err || '') && k.err.indexOf(DIM) > -1 && b.photo() === avant, k); }
  { const b = monde([2027, 2028]); b.poser('ALPHA', DIM, 'G'); const avant = b.photo();
    const k = essai(b, `applyModification({ type:'gardeExceptionnelle', year:2028, date:${J(LUN)}, doctorId:'ALPHA', value:'G' })`);
    V('garde exceptionnelle le lundi 03/01 pour le MAR de garde le dimanche : refusée', CONSEC.test(k.err || '') && b.photo() === avant, k); }
  { const b = monde([2027, 2028]); b.poser('BRAVO', LUN, 'G'); b.poser('BRAVO', MAR, 'RG');
    const r = don(b, 2028, LUN, 'BRAVO', 'ALPHA');
    V('non-régression : un MAR libre le dimanche reçoit bien la garde du lundi 03/01 (et son repos)', r.r === true && b.lire('ALPHA', LUN) === 'G' && b.lire('ALPHA', MAR) === 'RG' && b.lire('BRAVO', LUN) === '' && b.lire('BRAVO', MAR) === '', r); }
  { const b = monde([2028]); b.poser('BRAVO', LUN, 'G'); b.poser('BRAVO', MAR, 'RG');
    const r = don(b, 2028, LUN, 'BRAVO', 'ALPHA');
    V('onglet voisin absent (année archivée) : rien n\'est refusé, comme avant', r.r === true && b.lire('ALPHA', LUN) === 'G', r); }
  { /* La jonction réelle d'aujourd'hui : 2026 (fermé aux MAR) et 2027. Lu, jamais écrit. */
    const b = monde([2026, 2027], { sansLiens: [2026], aujourdhui: '2026-11-29' });
    const d26 = b.dates[2026][b.dates[2026].length - 1], l27 = b.dates[2027][0];
    b.poser('ALPHA', d26, 'G'); b.poser('BRAVO', l27, 'G'); b.poser('BRAVO', lendemain(l27), 'RG');
    const avant = b.photo();
    const r = don(b, 2027, l27, 'BRAVO', 'ALPHA');
    V('jonction 2026/2027 : de garde le dimanche 03/01/2027 (onglet 2026), la garde du lundi 04/01/2027 est refusée', d26 === '2027-01-03' && l27 === '2027-01-04' && CONSEC.test(r.err || ''), [d26, l27, r]);
    V('…et l\'onglet 2026 n\'est que lu : rien n\'y est écrit', b.photo() === avant); }

  /* Le don du dernier dimanche : son repos tombe dans l'onglet suivant — refus, motif lisible
     (décision du responsable du 29/11/2026). */
  { const b = monde([2027, 2028]); b.poser('BRAVO', DIM, 'G'); b.poser('BRAVO', LUN, 'RG'); const avant = b.photo();
    const r = don(b, 2027, DIM, 'BRAVO', 'ALPHA');
    V('don de la garde du dernier dimanche : refusé, motif lisible', /dernier jour du planning 2027/.test(r.err || '') && /02\/01\/2028/.test(r.err || '') && /à faire à la main par le comité/.test(r.err || '') && !/introuvable/.test(r.err || ''), r);
    V('…rien n\'a bougé (garde et repos du lundi restent au donneur)', b.photo() === avant && b.lire('BRAVO', DIM) === 'G' && b.lire('BRAVO', LUN) === 'RG'); }
  { const b = monde([2027]); b.poser('BRAVO', DIM, 'G');
    const r = don(b, 2027, DIM, 'BRAVO', 'ALPHA');
    V('même refus lisible quand l\'année suivante n\'est pas encore générée', /dernier jour du planning 2027/.test(r.err || ''), r); }
  { const b = monde([2027, 2028]); b.poser('BRAVO', DIM, 'G'); const avant = b.photo();
    const c = creer(b, 'BRAVO', 'don', 2027, DIM, '', 'ALPHA');
    V('entre MAR : le motif lisible arrive jusqu\'à l\'écran, aucune demande créée', /dernier jour du planning 2027/.test(c.err || '') && b.echanges().length === 0 && b.photo() === avant, c); }
  { const b = monde([2027, 2028]); b.poser('ALPHA', DIM, 'G'); b.poser('BRAVO', '2027-12-16', 'G'); b.poser('BRAVO', '2027-12-17', 'RG');
    const k = essai(b, `applyModification({ type:'echangeGardeJours', year:2027, date:${J(DIM)}, doctorId:'ALPHA', date2:'2027-12-16', doctorId2:'BRAVO' })`);
    const g = essai(b, `applyModification({ type:'gardeExceptionnelle', year:2027, date:${J(DIM)}, doctorId:'CHARLI', value:'G' })`);
    V('échange et garde exceptionnelle sur le dernier dimanche : même motif lisible', /dernier jour du planning 2027/.test(k.err || '') && /dernier jour du planning 2027/.test(g.err || ''), [k, g]); }

  /* Contre-preuve : la version d'avant (sommet du 29/11/2026 avant ce correctif). */
  let av = null;
  try { av = require('child_process').execSync('git show fb17892:gas/gardes.gs', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
  if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
  else {
    const tmp = path.join(require('os').tmpdir(), 'gardes_avant_' + process.pid + '.gs');
    fs.writeFileSync(tmp, av);
    const juge = extraireFonction(tmp, 'applyModification');
    fs.unlinkSync(tmp);
    V('avant : aucune lecture de l\'onglet voisin', !/lireGardeAutour/.test(av));
    { const b = monde([2027, 2028], { juge }); scene1(b, DIM, LUN, MAR); const r = don(b, 2028, LUN, 'BRAVO', 'ALPHA');
      V('avant : le cas 1 était accepté (deux gardes de suite)', r.r === true && b.lire('ALPHA', DIM) === 'G' && b.lire('ALPHA', LUN) === 'G', r); }
    { const b = monde([2027, 2028], { juge }); scene2(b, DIM, LUN, MAR); const r = don(b, 2028, LUN, 'BRAVO', 'ALPHA');
      V('avant : le cas 2 était accepté et le repos du lundi écrasé par la garde', r.r === true && b.lire('ALPHA', LUN) === 'G', r); }
    { const b = monde([2027, 2028], { juge }); scene1(b, mD, mL, mM); const r = don(b, 2027, mL, 'BRAVO', 'ALPHA');
      V('avant : le témoin mi-année était déjà refusé', CONSEC.test(r.err || ''), r); }
    { const b = monde([2027, 2028], { juge }); b.poser('BRAVO', DIM, 'G'); b.poser('BRAVO', LUN, 'RG'); const r = don(b, 2027, DIM, 'BRAVO', 'ALPHA');
      V('avant : le don du dernier dimanche était refusé, mais par « Date … introuvable »', /introuvable dans GARDES_2027/.test(r.err || ''), r); }
  }
}

console.log(`\n${ok} OK · ${ko} en échec`);
if (ko) process.exit(1);
