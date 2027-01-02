/* ═══ BANC — CONSULTATIONS FERMÉES : PARTAGÉES, ET SEMAINE TYPE DES VACANCES (29/12/2026) ═══
   Demande du comité : pendant les vacances scolaires, certaines consultations ferment (la 2e de
   viscéral et d'endo le lundi, la 2e d'endo le jeudi, l'ORL passe l'après-midi, l'ortho du vendredi
   matin n'ouvre qu'avec 2 MAR dans le secteur). L'écran montrait une semaine normale. Et une
   consultation fermée par un membre du comité restait ouverte sur l'écran des autres.
   Ce qui ne doit JAMAIS arriver :
     · une semaine normale changée par ces règles ;
     · deux membres du comité qui effacent la fermeture l'un de l'autre ;
     · une consultation rouverte pendant les vacances qui se referme toute seule ;
     · un MAR déjà placé retiré ou caché par la semaine type ;
     · le code qui crée ou écrit l'onglet CS_VACANCES.
   Tout le code exécuté est EXTRAIT des fichiers livrés. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 260) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const adm = lire('admin.html'), gardes = lire('gas/gardes.gs');
const H = ['CODE', 'LUN_AM', 'LUN_PM', 'MAR_AM', 'MAR_PM', 'MER_AM', 'MER_PM', 'JEU_AM', 'JEU_PM', 'VEN_AM', 'VEN_PM'];
const REGLES = [H,
  ['CS-VIS', '', 1, '', '', '', '', '', '', '', ''],
  ['CS-END', '', '1', '', '', '', '', '', 1, '', ''],
  ['CS-ORL', '', '', 0, 1, 0, '', 0, 1, '', ''],
  ['CS-ORT', '', '', '', '', '', '', '', '', '1 si 2', '']];

function serveur() {
  const cl = new Classeur();
  const ctx = vm.createContext({ console, JSON, Date, String, Number, Object, Array, Math, RegExp, Error, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl } });
  ['NOTES_ENTETE_', 'NOTES_TYPES_'].forEach(n => vm.runInContext(gardes.match(new RegExp('const\\s+' + n + '\\s*=[^;]*;'))[0].replace('const ', 'var '), ctx));
  ['_notesOnglet_', '_notesDate_', '_notesCodesCs_', '_notesAides_', '_notesSalles_', '_notesEtatsCs_', '_notesEtatsFusion_', 'loadPlanningNotes', 'savePlanningNotesBatch', 'getCsVacances']
    .forEach(n => vm.runInContext(extraireFonction('../gas/gardes.gs', n), ctx));
  return { cl, ctx, ev: e => vm.runInContext(e, ctx) };
}
const PER = [['NOM', 'DATE_DEBUT', 'DATE_FIN', 'SEUIL'], ['Hiver', '2027-02-20', '2027-03-07', 8], ['Été', new Date(2027, 6, 3), new Date(2027, 8, 1), 10]];
const LUN = '2027-02-22', MAR_ = '2027-02-23', MER = '2027-02-24', JEU = '2027-02-25', VEN = '2027-02-26', NORMAL = '2027-02-15';

const i0 = adm.indexOf('let CSVAC = null;'), i1 = adm.indexOf('\nfunction renderWeek()', i0);
const BLOC = adm.slice(i0, i1).replace('let CSVAC', 'var CSVAC');
function fonctionAdm(nom) { const i = adm.indexOf('\nfunction ' + nom + '('); return adm.slice(i + 1, adm.indexOf('\n}\n', i) + 2); }
/* Un poste du comité : sa mémoire à lui, un serveur commun. */
function poste(S, qui, csvac) {
  const libres = [];
  const ctx = vm.createContext({ console, JSON, Math, Number, String, Object, Array, Date, Set, Promise,
    CS_TYPES: [{ code: 'CS-VIS', label: 'CS Viscéral' }, { code: 'CS-ORT', label: 'CS Orthopédie' }, { code: 'CS-ORL', label: 'CS ORL' }, { code: 'CS-END', label: 'CS Endoscopies' }],
    CS_REQUIRED: { 0: { am: {}, pm: { 'CS-VIS': 2, 'CS-END': 2 } }, 1: { am: { 'CS-ORL': 1 }, pm: { 'CS-VIS': 1, 'CS-ORT': 1, 'CS-END': 1 } },
      2: { am: { 'CS-ORL': 1 }, pm: { 'CS-VIS': 1, 'CS-ORT': 1, 'CS-END': 1 } }, 3: { am: { 'CS-ORL': 1 }, pm: { 'CS-VIS': 1, 'CS-END': 2 } }, 4: { am: { 'CS-ORL': 1, 'CS-ORT': 1 }, pm: {} } },
    CS_SECTOR_MIRROR: { 'CS-VIS': 'VIS', 'CS-ORT': 'ORT', 'CS-ORL': 'ORL', 'CS-END': 'END' },
    _escHtml: s => String(s), renderWeek() {}, _localOpens: {}, _localOverrides: {}, _csOccupants: {},
    _csSecteurs: (n, d, k) => ((((n || {})[d] || {}).css || {})[k] || []),
    _saveOverrideBg: (...a) => libres.push(a) });
  ctx.window = ctx;
  ctx._PLAN_NOTES = JSON.parse(JSON.stringify(S.ev('loadPlanningNotes()')));
  ctx._enregistrerNotes = items => { S.ctx.__i = items; S.ctx.__q = qui; S.ev('savePlanningNotesBatch(__i, __q)'); ctx._PLAN_NOTES = JSON.parse(JSON.stringify(S.ev('loadPlanningNotes()'))); return Promise.resolve(true); };
  vm.runInContext('function _notesPlanning() { return window._PLAN_NOTES; }', ctx);
  vm.runInContext(BLOC, ctx);
  ['_csLibSecteur', '_poserLocal', 'closeConsult', 'reopenConsult'].forEach(n => vm.runInContext(fonctionAdm(n), ctx));
  ctx.CSVAC = csvac;
  return { ctx, libres, ev: e => vm.runInContext(e, ctx), etat: (t, d, h, n) => { ctx.__a = [t, d, h, n || 0]; return vm.runInContext('_csEtat(...__a)', ctx).etat; } };
}

console.log('\n═══ 1. Lecture de la semaine type des vacances ═══');
const S = serveur();
V('onglet absent : semaines normales, rien de créé', S.ev('getCsVacances()') === null && !S.cl.getSheetByName('CS_VACANCES'));
S.cl.ajouter('PERIODES_VAC', PER);
S.cl.ajouter('CS_VACANCES', REGLES.map(l => l.slice()).concat([['pas un code', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]]));
const T = JSON.parse(JSON.stringify(S.ev('getCsVacances()')));
V('quatre consultations lues, la ligne invalide ignorée', Object.keys(T.semaine).join() === 'CS-VIS,CS-END,CS-ORL,CS-ORT', Object.keys(T.semaine));
V('vide = comme d\'habitude (null), 0 = fermée', T.semaine['CS-VIS'][1].pm === null && T.semaine['CS-ORL'][1].am.n === 0);
V('« 1 si 2 » compris', T.semaine['CS-ORT'][4].am.n === 1 && T.semaine['CS-ORT'][4].am.si === 2, T.semaine['CS-ORT'][4]);
V('les dates viennent de PERIODES_VAC, texte ou date', T.periodes.length === 2 && T.periodes[1].debut === '2027-07-03' && T.periodes[1].fin === '2027-09-01', T.periodes);
{ const S0 = serveur(); S0.cl.ajouter('CS_VACANCES', [H]); V('onglet vidé (titres seuls) : semaines normales', S0.ev('getCsVacances()') === null); }
V('le code ne crée ni n\'écrit jamais CS_VACANCES', !/insertSheet\(\s*'CS_VACANCES'/.test(gardes) && S.cl.getSheetByName('CS_VACANCES').lignes.length === 6);

console.log('\n═══ 2. Les règles du comité, jour par jour ═══');
const A = poste(S, 'AL', T);
V('lundi : une seule de viscéral et une seule d\'endo', A.etat('CS-VIS', LUN, 'pm') === 'vac2' && A.etat('CS-END', LUN, 'pm') === 'vac2');
V('jeudi : une seule d\'endo ; viscéral inchangé', A.etat('CS-END', JEU, 'pm') === 'vac2' && A.etat('CS-VIS', JEU, 'pm') === '');
V('ORL : fermée les matins de mardi, mercredi et jeudi', [MAR_, MER, JEU].every(d => A.etat('CS-ORL', d, 'am') === 'vac'));
V('ORL : vendredi matin gardée, après-midi du mardi et du jeudi prévue, rien le mercredi', A.etat('CS-ORL', VEN, 'am') === ''
  && A.ev(`_csPrevues('CS-ORL','${MAR_}','pm').n`) === 1 && A.ev(`_csPrevues('CS-ORL','${JEU}','pm').n`) === 1 && A.ev(`_csPrevues('CS-ORL','${MER}','pm').n`) === 0);
V('ortho du vendredi matin : fermée à 0 ou 1 MAR, ouverte à 2', A.etat('CS-ORT', VEN, 'am', 0) === 'vac' && A.etat('CS-ORT', VEN, 'am', 1) === 'vac' && A.etat('CS-ORT', VEN, 'am', 2) === '');
V('l\'été suit les mêmes règles, bornes comprises', A.etat('CS-VIS', '2027-07-05', 'pm') === 'vac2' && A.etat('CS-ORL', '2027-09-01', 'am') === 'vac' && A.etat('CS-ORL', '2027-09-02', 'am') === '');
V('semaine normale : rien ne change', ['CS-VIS', 'CS-END', 'CS-ORL', 'CS-ORT'].every(t => [0, 1, 2, 3, 4].every(j => ['am', 'pm'].every(h => A.etat(t, '2027-02-' + (15 + j), h) === ''))));
V('sans onglet : les vacances sont des semaines normales', (B => B.etat('CS-VIS', LUN, 'pm') === '' && B.etat('CS-ORL', MAR_, 'am') === '')(poste(S, 'AL', null)));
A.ctx.__s = { ORT: Array(7).fill(null).map(() => ({ am: [], pm: [] })) }; A.ctx.__s.ORT[4].am = [{ id: 'M1' }, { id: 'M2', absent: 'V' }, { id: 'M1' }];
A.ctx.__c = { 'CS-ORT': Array(7).fill(null).map(() => ({ am: [], pm: [] })) }; A.ctx.__c['CS-ORT'][4].am = [{ id: 'M1' }];
V('compte du secteur : un même MAR une seule fois, un absent jamais', A.ev(`_csNbSecteur('CS-ORT', __s, __c, 4, 'am')`) === 1);
A.ctx.__c['CS-ORT'][4].am = [{ id: 'M3' }];
V('celui qui consulte et celui du bloc font bien 2', A.ev(`_csNbSecteur('CS-ORT', __s, __c, 4, 'am')`) === 2);

console.log('\n═══ 3. Le rappel des règles ═══');
{ A.ctx.__f = (t, d, h) => false; const t = A.ev('_csTexteVacances(__f)');
  V('lisible et complet', t === 'Viscéral : 1 seule le lundi après-midi · Orthopédie du vendredi matin : fermée (il faut 2 MAR dans le secteur) · ORL : mardi après-midi, jeudi après-midi, vendredi matin · Endoscopies : 1 seule le lundi après-midi, 1 seule le jeudi après-midi', t);
  const jours = d => [0, 1, 2, 3, 4].map(i => ({ date: '2027-02-' + (d + i) }));
  A.ctx.__v = jours(22); A.ctx.__n = jours(15); A.ctx.__sm = {}; A.ctx.__cm = {};
  V('affiché pendant les vacances, avec leur nom', A.ev('_csBandeauVacances(__v, __sm, __cm)').includes('Vacances scolaires · Hiver'));
  V('absent d\'une semaine normale', A.ev('_csBandeauVacances(__n, __sm, __cm)') === ''); }

console.log('\n═══ 4. Une fermeture vaut pour tout le comité ═══');
{ const N = poste(S, 'NN', T), M = '2027-02-17';
  N.ctx._csOccupants[`${M}|CS-VIS|pm`] = ['M7'];
  N.ev(`closeConsult('CS-VIS','${M}','pm')`);
  V('le MAR qui la tenait est libéré, comme avant', N.libres.length === 1 && N.libres[0][0] === 'M7' && N.ctx._localOverrides[M].M7.pm === 'VOLANT');
  const Z = poste(S, 'ZZ', T);
  V('un autre membre du comité la voit fermée, et par qui', Z.etat('CS-VIS', M, 'pm') === 'comite' && Z.ev(`_csNote('${M}','pm','CS-VIS').par`) === 'NN');
  /* A a ouvert sa page AVANT : il ne connaît pas la fermeture. Il en ferme une autre, même demi-journée. */
  A.ev(`closeConsult('CS-END','${M}','pm')`);
  const L = poste(S, 'LL', T);
  V('deux membres le même après-midi : aucune fermeture perdue', L.etat('CS-VIS', M, 'pm') === 'comite' && L.etat('CS-END', M, 'pm') === 'comite');
  V('une seule ligne par demi-journée', S.cl.getSheetByName('PLANNING_NOTES').lignes.filter(l => l[1] === 'CSE').length === 1, S.cl.getSheetByName('PLANNING_NOTES').lignes);
  L.ev(`reopenConsult('CS-VIS','${M}','pm')`);
  const Q = poste(S, 'QQ', T);
  V('rouverte par un autre : rouverte pour tous, l\'autre reste fermée', Q.etat('CS-VIS', M, 'pm') === '' && Q.etat('CS-END', M, 'pm') === 'comite');
  Q.ev(`reopenConsult('CS-END','${M}','pm')`);
  V('plus rien de fermé : la ligne disparaît du classeur', S.cl.getSheetByName('PLANNING_NOTES').lignes.filter(l => l[1] === 'CSE').length === 0);
}

console.log('\n═══ 5. Rouvrir pendant les vacances ═══');
{ A.ev(`reopenConsult('CS-ORL','${MAR_}','am')`);
  const B = poste(S, 'BB', T);
  V('elle reste rouverte, chez tous', A.etat('CS-ORL', MAR_, 'am') === '' && B.etat('CS-ORL', MAR_, 'am') === '');
  V('seulement ce jour-là', B.etat('CS-ORL', MER, 'am') === 'vac' && B.etat('CS-ORL', '2027-03-02', 'am') === 'vac');
  B.ev(`closeConsult('CS-ORL','${MAR_}','am')`);
  V('puis refermée à la main', poste(S, 'CC', T).etat('CS-ORL', MAR_, 'am') === 'comite'); }

console.log('\n═══ 6. Tenue par le secteur, saisies invalides ═══');
{ S.ctx.__i = [{ date: '2027-02-16', type: 'CSS', demi: 'pm', texte: 'CS-VIS,CS-ORT' }]; S.ev('savePlanningNotesBatch(__i)');
  const B = poste(S, 'BB', T); B.ev(`closeConsult('CS-VIS','2027-02-16','pm')`);
  const j = JSON.parse(JSON.stringify(S.ev('loadPlanningNotes()')))['2027-02-16'];
  V('fermer retire aussi « tenue par le secteur », et seulement elle', j.css.pm.join() === 'CS-ORT' && j.cse.pm['CS-VIS'].e === 'F', j);
  S.ctx.__i = [{ date: '2027-02-18', type: 'CSE', demi: 'pm', texte: 'VIS:F' }, { date: '2027-02-18', type: 'CSE', demi: 'soir', texte: 'CS-VIS:F' }, { date: '2027-02-18', type: 'CSE', demi: 'pm', texte: '' }]; S.ev('savePlanningNotesBatch(__i)');
  V('code ou demi-journée invalide : rien d\'écrit', !S.ev('loadPlanningNotes()')['2027-02-18']);
  S.ctx.__i = [{ date: '2027-02-18', type: 'CSE', demi: 'pm', texte: 'CS-VIS:F' }]; S.ev('savePlanningNotesBatch(__i)');
  V('membre inconnu : fermée quand même, sans initiales', S.ev('loadPlanningNotes()')['2027-02-18'].cse.pm['CS-VIS'].par === ''); }

console.log('\n═══ 7. Branchements et contre-preuves ═══');
{ const mi = lire('gas/miroir.gs'), eq = lire('gas/equipe.gs');
  V('servie par la copie rapide et par l\'ouverture de secours', mi.includes('out.csVacances = getCsVacances()') && eq.includes('out.csVacances = getCsVacances()') && adm.includes('csVacances: cfg.csVacances || null'));
  V('modifier l\'onglet ou les dates rafraîchit la page du comité', /CS_VACANCES:\s+\['config_admin'\]/.test(mi) && /PERIODES_VAC: \[[^\]]*'config_admin'/.test(mi));
  V('l\'auteur est transmis au serveur', gardes.includes('savePlanningNotesBatch(items, user.membre)'));
  V('plus aucune fermeture gardée dans le navigateur', !/_localCloses|csCloses/.test(adm));
  const S2 = serveur(); S2.ctx._notesEtatsFusion_ = (a, c, q) => c + ':' + q;   // fusion retirée
  [['CS-VIS:F', 'AA'], ['CS-END:F', 'BB']].forEach(x => { S2.ctx.__i = [{ date: MER, type: 'CSE', demi: 'pm', texte: x[0] }]; S2.ctx.__q = x[1]; S2.ev('savePlanningNotesBatch(__i, __q)'); });
  V('contre-épreuve : sans la fusion, la première fermeture serait perdue', !S2.ev('loadPlanningNotes()')[MER].cse.pm['CS-VIS']);
  const Bx = poste(S, 'BB', T); vm.runInContext(fonctionAdm('reopenConsult').replace("_r ? 'O' : '-'", "'-'"), Bx.ctx); Bx.ev(`reopenConsult('CS-ORL','${JEU}','am')`);
  V('contre-épreuve : sans le « O », rouvrir pendant les vacances ne tiendrait pas', Bx.etat('CS-ORL', JEU, 'am') === 'vac'); }

console.log(`\n  ${ok} ✓  ${ko} ✗`);
process.exit(ko ? 1 : 0);
