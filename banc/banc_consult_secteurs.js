/* ═══ BANC — CONSULTATIONS DES SECTEURS (11/12/2026) ═══
   Décision du responsable : chaque secteur qui a du libéral organise lui-même ses
   consultations avec l'outil de l'onglet Consultations du comité, et les pose
   directement dans le planning. Code COMMUN (rôle « consult »), chacun choisit son
   secteur et donne ses initiales ; un secteur ne retire jamais du bloc un MAR placé
   dans un AUTRE secteur ce jour-là (le comité seul le peut).
   [1] le serveur : le vrai code dans un classeur simulé — la porte (code partagé,
       liste blanche), la lecture, et la pose revérifiée ligne par ligne, chaque
       règle prouvée par un cas qui la viole ;
   [2] la page consultations.html telle quelle dans un navigateur simulé : entrée,
       tableau limité au secteur, ligne verrouillée, envoi de la seule sélection ;
   [3] l'admin : étiquette « ORL·AL » et priorité de la pose du secteur sur une
       modification du comité non publiée (copie rapide, aucun appel à Apps Script).
   Ce que le banc ne prouve PAS : la vraie publication (Drive, copie rapide) ni le
   temps de réponse d'Apps Script — c'est l'essai réel qui le dira. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };

/* Un lundi à plus de 3 semaines, loin d'une fin d'année de planning (même règle que le banc du pilotage). */
let LUN = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 21 - ((d.getDay() + 6) % 7)); return iso(d); })();
while (Number(LUN.slice(5, 7)) === 12 || (Number(LUN.slice(5, 7)) === 1 && Number(LUN.slice(8)) < 12)) LUN = plus(LUN, 7);
const AN = Number(LUN.slice(0, 4)), MAR_ = plus(LUN, 1), JEU = plus(LUN, 3), B1 = plus(LUN, 8), B2 = plus(LUN, 10);
const IDS = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA'], SECT = { ALPHA: 'VIS', BRAVO: 'VIS', CHARLIE: 'ORT', DELTA: 'ORL' };

/* Le planning publié : chacun dans son secteur ; BRAVO (viscéral) tient la consultation d'ORL du
   jeudi matin mais sera absent au bloc du B2 ; DELTA (seul MAR d'ORL) est en vacances ce jeudi. */
function planningPublie() {
  const days = [], docs = IDS.map(id => ({ id, initials: id.slice(0, 2), days: [] }));
  for (let k = -7; k < 21; k++) {
    const d = plus(LUN, k), w = new Date(d + 'T12:00:00').getDay(), we = w === 0 || w === 6;
    days.push({ date: d, isWeekend: we, isFerie: false });
    docs.forEach(md => {
      let c = { morning: we ? '' : SECT[md.id], afternoon: we ? '' : SECT[md.id], status: '' };
      if (md.id === 'BRAVO' && d === JEU) c.morning = 'CS-ORL';
      if (md.id === 'BRAVO' && d === B2) c = { morning: '', afternoon: '', status: 'V' };
      if (md.id === 'DELTA' && d === JEU) c = { morning: '', afternoon: '', status: 'V' };
      md.days.push(c);
    });
  }
  return { months: [{ days, doctors: docs }] };
}
const LIGNES_CPA = [
  { consult: MAR_, per: 'am', salle: '2', secteur: 'ORL', bloc: B1, nb: 1 },   // tenue par le secteur → DELTA, nominative
  { consult: JEU, per: 'am', salle: '2', secteur: 'ORL', bloc: B2, nb: 2 },    // BRAVO absent au bloc → un MAR d'un autre secteur → verrouillé
  { consult: LUN, per: 'am', salle: '3', secteur: 'VIS', bloc: B1, nb: 1 },    // un autre secteur : jamais montré à l'ORL
];

/* ── 1. SERVEUR ─────────────────────────────────────────────────────────── */
console.log('\n[1] Serveur : la porte, la lecture, la pose revérifiée');
const ind = lire('gas/Indispos.gs'), metier = lire('gas/indisponibilites.gs');
{
  V('code partagé lu dans CONFIG / CONSULT_CODE (aucun défaut)', /_cle === 'CONSULT_CODE'\s*&& consultCode === null/.test(ind) && /let consultCode = null;/.test(ind));
  V('rôle « consult » : id et nom sans personne', /return \{role: 'consult', id: 'CONSULT', name: 'Consultations des secteurs'/.test(ind));
  const ctx = vm.createContext({});
  vm.runInContext(ind.match(/const SECRETARIAT_ACTIONS = new Set\(\[[\s\S]*?\]\);/)[0] + ind.match(/const PAIE_ACTIONS = new Set\(\[[\s\S]*?\]\);/)[0]
    + ind.match(/const CONSULT_ACTIONS = new Set\(\[[\s\S]*?\]\);/)[0] + extraireFonction(path.join(__dirname, '../gas/Indispos.gs'), '_listeBlancheRole_')
    + ';this.L = _listeBlancheRole_("consult");', ctx);
  V('liste blanche : la lecture, la pose et la demande au comité, rien d\'autre (ni planning brut, ni échanges, ni login)',
    JSON.stringify([...ctx.L].sort()) === '["demanderArbitrage","getConsultSecteur","poserConsultSecteur"]', [...ctx.L]);   // (13/12/2026) + demanderArbitrage
  V('la pose est une écriture sous verrou', /'poserConsultSecteur',/.test(ind.slice(ind.indexOf('WRITE_ACTIONS_LOCK'), ind.indexOf(']);', ind.indexOf('WRITE_ACTIONS_LOCK')))));
}

function monde(opts) {
  opts = opts || {};
  const cl = new Classeur();
  const ent = ['ID', 'NOM', 'INITIALES', 'ACTIF'].concat(Array(13).fill('')).concat(['LIBERAL']);
  const med = (id, lib) => [id, 'Dr ' + id, id.slice(0, 2), 'O'].concat(Array(13).fill('')).concat([lib]);
  cl.ajouter('MEDECINS', [ent, med('ALPHA', opts.alphaHors ? 'N' : 'O'), med('BRAVO', 'O'), med('CHARLIE', 'O'), med('DELTA', 'O'), med('ZULU', 'N')]);
  cl.ajouter('CONFIG', [['PARAMETRE', 'VALEUR'], ['TUILES_PRIVEES', opts.tuiles || 'DELTA: consultsect']]);   // (13/12/2026) page en essai : clé consultsect
  cl.ajouter('CPA_EXPORT', [['DATE_CONSULT', 'PER', 'SALLE', 'SECTEUR', 'DATE_BLOC', 'NB', 'IMPORT']].concat(
    LIGNES_CPA.map(l => [l.consult, l.per, l.salle, l.secteur, l.bloc, l.nb, new Date('2026-12-10T09:30:00')])));
  const doc = planningPublie();
  const notes = { [MAR_]: { css: { am: ['CS-ORL'], pm: [] } } };
  const ov = opts.ov || {};
  const trace = { batch: [], par: [], notes: [], hist: [], publie: [], journal: 0, miroir: [], notif: [], push: [] };
  const props = {};
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Set, Math, Error, isNaN, RegExp,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush: () => {} },
    ContentService: { createTextOutput: t => ({ texte: t, setMimeType() { return this; }, getContent() { return this.texte; } }), MimeType: { JSON: 'json' } },
    Utilities: { formatDate: (d, tz, f) => iso(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') },
    readPlanningFromDrive: n => n === 'planning_' + AN + '.json' ? JSON.stringify(doc)
      : n === 'affectations_' + AN + '.json' ? JSON.stringify({ year: AN, affectations: Object.fromEntries(IDS.map(id => [id, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, SECT[id]]))])) }) : null,
    loadPlanningOverrides: () => JSON.parse(JSON.stringify(ov)),
    loadPlanningNotes: () => JSON.parse(JSON.stringify(notes)),
    savePlanningNotesBatch: items => { trace.notes.push(...items); return { saved: items.length }; },
    savePlanningOverridesBatch: (items, par) => { trace.batch.push(...items); trace.par.push(par); return { saved: items.length }; },
    historiser_: l => { trace.hist.push(...l); },
    generatePlanning: y => { trace.publie.push(y); },
    notifPlanifier: y => { trace.notif.push(y); },
    _miroirNoterPoussee_: (f, y) => { trace.miroir.push([f.join(','), y]); },
    journalAppliquer: () => { trace.journal++; return 0; },
    getActiveYear: () => opts.active || AN,
    getMedecinFlags: () => ({ horsEffectif: new Set(), dateDebut: {}, dateFin: opts.dateFin || {} }),
    logConnexion: () => {}, _rangsMarge_: () => ({ rangs: {} }), logAction: () => {},
    _cacheLire_: () => null, _cacheEcrire_: () => {}, _serDate_: x => x, _deserDate_: x => x,
    notifierPush_: (titre, corps, url, cible) => { trace.push.push({ titre, corps, url, cible }); return { success: true }; },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] == null ? null : props[k], setProperty: (k, v) => { props[k] = v; } }) },
  });
  ctx.globalThis = ctx;
  vm.runInContext('const COL_MED = Object.freeze({ ID:0, NOM:1, INITIALES:2, ACTIF:3 }); const CADUC_ABSENT_CODES = new Set([\'RG\',\'V\',\'CP\',\'F\',\'CTP\',\'A\',\'CL\']);', ctx);
  for (const c of ['CPA_ONGLET', 'CPA_SALLES_ONGLET', 'CPA_SALLES_ENTETE', 'CSEC_CODES', 'CSEC_BLOC', 'CSEC_NOMS', 'CSEC_ONGLET', 'CSEC_ENTETE', 'CSEC_ABSENTS', 'CSEC_INTERDITS', 'CSEC_NOM_LONG'])
    vm.runInContext(metier.match(new RegExp('const ' + c + ' = [^;]+;'))[0], ctx);
  for (const [f, n] of [['../gas/code.gs', '_medecinsRows_'], ['../gas/code.gs', 'anneePlanning'], ['../gas/code.gs', 'getPremierJourPlanning'],
    ['../gas/Indispos.gs', '_deny'], ['../gas/Indispos.gs', '_error'], ['../gas/indisponibilites.gs', '_patlibJour_'],
    ['../gas/indisponibilites.gs', '_pilotageDonnees_'], ['../gas/indisponibilites.gs', '_cpaSallesLire_'], ['../gas/indisponibilites.gs', '_cpaSalleEcrire_'],
    ['../gas/indisponibilites.gs', '_csecToks_'], ['../gas/indisponibilites.gs', '_csecIso_'], ['../gas/indisponibilites.gs', '_csecTrimestre_'],
    ['../gas/indisponibilites.gs', '_csecJours_'], ['../gas/indisponibilites.gs', '_csecGroupement_'], ['../gas/indisponibilites.gs', '_csecPosesLire_'],
    ['../gas/indisponibilites.gs', '_act_getConsultSecteur'], ['../gas/indisponibilites.gs', '_act_poserConsultSecteur'],
    // (13/12/2026) chaque secteur s'organise, le comité arbitre
    ['../gas/code.gs', '_configRows_'], ['../gas/equipe.gs', '_tuilesPriveesDe_'], ['../gas/equipe.gs', '_aDroitTuile_'], ['../gas/indisponibilites.gs', '_cpaLire_'],
    ['../gas/indisponibilites.gs', '_csecEcrire_'], ['../gas/indisponibilites.gs', '_csecHeure_'], ['../gas/indisponibilites.gs', '_csecSuiviLire_'],
    ['../gas/indisponibilites.gs', '_csecJourTxt_'], ['../gas/indisponibilites.gs', '_csecPousser_'], ['../gas/indisponibilites.gs', '_csecMarsDuSecteur_'],
    ['../gas/indisponibilites.gs', '_csecOuvertA_'], ['../gas/indisponibilites.gs', '_consultAnnoncerImport_'], ['../gas/indisponibilites.gs', '_csecLimites_'],
    ['../gas/indisponibilites.gs', '_act_demanderArbitrage'], ['../gas/indisponibilites.gs', '_act_fermerArbitrage']])
    vm.runInContext(extraireFonction(path.join(__dirname, f), n), ctx);
  const lireR = u => JSON.parse(ctx._act_getConsultSecteur({ payload: { ouverture: 1 }, user: u }).getContent());
  const poser = (u, p) => JSON.parse(ctx._act_poserConsultSecteur({ payload: p, user: u }).getContent());
  const demander = (u, p) => JSON.parse(ctx._act_demanderArbitrage({ payload: p, user: u }).getContent());
  const fermer = (u, p) => JSON.parse(ctx._act_fermerArbitrage({ payload: p, user: u }).getContent());
  return { cl, ctx, trace, lireR, poser, demander, fermer, doc };
}
const CONS = { role: 'consult', id: 'CONSULT' };
let LECTURE = null;
{
  const W = monde({ ov: { [LUN]: { CHARLIE: { morning: 'ORL', afternoon: '' } } } });
  V('lecture : refusée au comité et à un MAR (code des secteurs seulement)',
    W.lireR({ role: 'admin', id: 'ADMIN' }).error === 'Accès refusé' && W.lireR({ role: 'mar', id: 'ALPHA' }).error === 'Accès refusé');
  const r = LECTURE = W.lireR(CONS);
  V('lecture : les données du calcul du comité (toutes les consultations à venir, groupement, salles)',
    r.success && r.pilotage.lignes.length === 3 && r.pilotage.groupement.ALPHA && !r.pilotage.groupement.ZULU && 'choisies' in r.pilotage, r.pilotage);
  V('lecture : le planning publié des trimestres utiles, au format compact', r.jours[JEU] && r.jours[JEU].c.BRAVO[0] === 'CS-ORL' && r.jours[JEU].c.DELTA[2] === 'V' && r.init.ALPHA === 'AL');
  V('lecture : un placement du comité déjà enregistré compte (dernière couche, comme à la publication)', r.jours[LUN].c.CHARLIE[0] === 'ORL', r.jours[LUN] && r.jours[LUN].c.CHARLIE);
  V('lecture : consultations tenues par le secteur, affectations, année modifiable', r.notes[MAR_].css.am[0] === 'CS-ORL' && r.aff[AN].DELTA[3] === 'ORL' && r.modifiables[AN] === true);
  V('lecture : aucun code, aucun nom de famille, aucun montant', !/Dr |CODE|tCcam|pct/.test(JSON.stringify(r)));
}
{
  const W = monde();
  const base = { secteur: 'ORL', initiales: 'AL' };
  V('pose : refusée au comité et à un MAR', W.poser({ role: 'admin', id: 'ADMIN' }, Object.assign({ lignes: [{}] }, base)).error === 'Accès refusé'
    && W.poser({ role: 'mar', id: 'ALPHA' }, Object.assign({ lignes: [{}] }, base)).error === 'Accès refusé');
  V('pose : secteur inconnu, ou sans libéral (mater), refusé', /Secteur inconnu/.test(W.poser(CONS, { secteur: 'MAT', initiales: 'AL', lignes: [{}] }).error));
  V('pose : initiales obligatoires (elles signent la pose)', /initiales/.test(W.poser(CONS, { secteur: 'ORL', initiales: '', lignes: [{}] }).error));
  // La consultation tenue par le secteur devient nominative (DELTA, d'ORL).
  const r = W.poser(CONS, Object.assign({ lignes: [{ date: MAR_, per: 'am', salle: '2', propose: 'DELTA', remplace: { type: 'secteur' } }] }, base));
  const it = W.trace.batch.find(x => x.marId === 'DELTA');
  V('poser : DELTA en CS-ORL le matin, sans toucher l\'après-midi', r.success && r.faites === 2 && it && it.date === MAR_ && it.morning === 'CS-ORL' && it.afternoon === null, W.trace.batch);
  V('… signé « secteur ORL · AL » dans les traces', W.trace.par[0] === 'secteur ORL · AL');
  V('… la consultation sans nom est retirée des notes, et tracée', W.trace.notes.length === 1 && W.trace.notes[0].type === 'CSS' && W.trace.notes[0].texte === '' && W.trace.hist.length === 1 && W.trace.hist[0].par === 'secteur ORL · AL');
  V('… salle de CPA enregistrée pour DELTA', W.cl.getSheetByName('CPA_SALLES').getDataRange().getValues().some(l => l[2] === 'DELTA' && String(l[3]) === '2'));
  const sh = W.cl.getSheetByName('CONSULT_SECTEURS'), lg = sh.getDataRange().getValues();
  V('… onglet CONSULT_SECTEURS : une ligne par case (avant → après), secteur et initiales', lg.length === 3 && lg[1][3] === 'DELTA' && lg[1][4] === 'ORL' && lg[1][5] === 'AL' && lg[1][6] === 'ORL' && lg[1][7] === 'CS-ORL', lg);
  V('… les placements du comité encore en file sont appliqués AVANT la vérification', W.trace.journal === 1);
  V('… republié et la copie rapide suit (planning + config_admin)', W.trace.publie.length === 1 && W.trace.publie[0] === AN && W.trace.miroir.some(m => m[0] === 'planning,config_admin' && m[1] === AN));
  V('… la réponse rend les poses relues', r.poses.length === 2 && r.poses.some(p => p.mar === 'DELTA' && p.apres === 'CS-ORL' && p.ini === 'AL'), r.poses);
}
{
  const W = monde({ alphaHors: true });
  const base = { secteur: 'ORL', initiales: 'AL' }, PASSE = iso(new Date(Date.now() - 3 * 86400000));
  const r = W.poser(CONS, Object.assign({ lignes: [
    { date: JEU, per: 'am', salle: '2', propose: 'CHARLIE', remplace: { type: 'mar', id: 'BRAVO' } },   // CHARLIE en orthopédie
    { date: JEU, per: 'pm', salle: '2', propose: 'ALPHA', remplace: null },                               // hors groupement (ici)
    { date: JEU, per: 'pm', salle: '', propose: 'DELTA', remplace: null },                                // en vacances
    { date: PASSE, per: 'am', salle: '', propose: 'DELTA', remplace: null },                              // passé
    { date: JEU, per: 'am', salle: '', propose: 'INCONNU', remplace: null },                              // pas au planning
    { date: plus(LUN, 5), per: 'am', salle: '', propose: 'DELTA', remplace: null },                       // samedi
  ] }, base));
  const raison = k => (r.refus.find(x => x.date === k[0] && x.per === k[1] && new RegExp(k[2]).test(x.raison)) || null);
  V('règle du 11/12 : un MAR placé dans un autre secteur n\'est jamais retiré par un secteur',
    !!raison([JEU, 'am', 'CH est placé en orthopédie ce jour-là : seul le comité peut le retirer de son secteur']), r.refus);
  V('… et BRAVO garde sa consultation (le remplacement suit la pose, jamais seul)', !W.trace.batch.some(x => x.marId === 'BRAVO'));
  V('hors groupement libéral : refusé', !!raison([JEU, 'pm', "AL n'est pas dans le groupement libéral"]), r.refus);
  V('MAR absent du planning : refusé', !!raison([JEU, 'am', 'MAR inconnu']));
  V('absent ce jour-là : refusé', !!raison([JEU, 'pm', 'DE est absent ce jour-là']));
  V('jour passé, jour non ouvré : refusés', !!raison([PASSE, 'am', 'jour passé']) && !!raison([plus(LUN, 5), 'am', 'jour non ouvré']));
  V('rien d\'écrit, rien de publié quand tout est refusé', r.success && r.faites === 0 && !W.trace.batch.length && !W.trace.publie.length && !W.cl.getSheetByName('CONSULT_SECTEURS'), r);
}
{
  // Un MAR volant ce jour-là peut être posé ; le titulaire (d'un autre secteur) rend la consultation et retourne au sien.
  const W = monde({ ov: { [JEU]: { ALPHA: { morning: 'VOLANT', afternoon: '' } } } });
  const r = W.poser(CONS, { secteur: 'ORL', initiales: 'AL', lignes: [{ date: JEU, per: 'am', salle: '', propose: 'ALPHA', remplace: { type: 'mar', id: 'BRAVO' } }] });
  const a = W.trace.batch.find(x => x.marId === 'ALPHA'), b = W.trace.batch.find(x => x.marId === 'BRAVO');
  V('un MAR volant peut être posé (il n\'est retiré d\'aucun secteur)', r.success && a && a.morning === 'CS-ORL', r);
  V('le MAR remplacé rend la consultation et retourne à son secteur du mois', b && b.morning === 'VIS', W.trace.batch);
  const r2 = W.poser(CONS, { secteur: 'END', initiales: 'AL', lignes: [{ date: JEU, per: 'pm', salle: '', propose: 'CHARLIE', remplace: { type: 'mar', id: 'DELTA' } }] });
  V('un secteur ne retire jamais la consultation d\'un autre : DELTA ne tient pas celle d\'endo, rien ne lui est fait', !W.trace.batch.some(x => x.marId === 'DELTA'), W.trace.batch);
  V('… et CHARLIE, en orthopédie, n\'est pas posé en endo', r2.refus.length === 1 && /orthopédie/.test(r2.refus[0].raison), r2);
  const W3 = monde({ active: AN + 1 });
  const r3 = W3.poser(CONS, { secteur: 'ORL', initiales: 'AL', lignes: [{ date: MAR_, per: 'am', salle: '', propose: 'DELTA', remplace: { type: 'secteur' } }] });
  V('une année close (archivée) n\'est jamais modifiée ici', r3.faites === 0 && /année que cette page ne modifie pas/.test(r3.refus[0].raison), r3);
  const W4 = monde();
  const r4 = W4.poser(CONS, { secteur: 'VIS', initiales: 'AL', lignes: [{ date: LUN, per: 'am', salle: '', propose: 'DELTA', remplace: null }] });
  V('la consultation de viscéral revient à un MAR du viscéral (DELTA, d\'ORL, refusé)', r4.faites === 0 && /ORL ce jour-là|viscéral/.test(r4.refus[0].raison), r4);
}

/* ── 1 bis. CHAQUE SECTEUR S'ORGANISE, LE COMITÉ ARBITRE (13/12/2026) ───── */
console.log('\n[1 bis] Chaque secteur s\'organise, le comité arbitre : calcul, serveur');
const P = require('../partage/pilotage_consult.js');
{
  V('date limite d\'une semaine : le vendredi qui la précède, à 12 h', P.limiteSemaine('2026-12-21') === '2026-12-18T12:00' && P.limiteSemaine('2027-01-04') === '2027-01-01T12:00');
  const lg = (sec, sem, nb, couvA, aApp) => ({ secteur: sec, semaine: sem, nb, couvActuel: couvA, aAppliquer: aApp });
  const L0 = [lg('ORT', '2026-12-21', 4, 3, true), lg('ORT', '2026-12-21', 3, 3, false), lg('VIS', '2026-12-21', 2, 2, false), lg('MAT', '2026-12-21', 1, 1, false),
              lg('ORL', '2026-12-21', 2, 1, false), lg('END', '2026-12-21', 5, 5, true)];
  const suivi = { valides: { 'VIS|2026-12-21': { ini: 'TR', h: '2026-12-17T13:05' }, 'ORL|2026-12-21': { ini: 'PD', h: '2026-12-16T08:12' } },
                  arbitrages: [{ secteur: 'ORT', date: '2026-12-24', per: 'pm', ini: 'NS', h: '2026-12-17T19:02', msg: 'MB en consult' }] };
  const E = P.etatSecteurs(L0, suivi, '2026-12-17T20:00'), e = s => E.find(x => x.secteur === s);
  V('état : une ligne par secteur avec du libéral (la maternité n\'en fait pas partie)', E.length === 4 && !e('MAT'), E.map(x => x.secteur));
  V('… demande d\'arbitrage ouverte → « bloqué », même avec des patients couverts', e('ORT').etat === 'bloque' && e('ORT').arbitrages.length === 1 && e('ORT').patients === 7 && e('ORT').couvActuel === 6);
  V('… semaine validée → « posé », tout couvert', e('VIS').etat === 'pose' && e('VIS').aAppeler === 0 && e('VIS').valide.ini === 'TR');
  V('… validée mais un patient sans MAR au bloc → « posé », 1 à appeler', e('ORL').etat === 'pose' && e('ORL').aAppeler === 1);
  V('… pas validée avant la date limite → « attente », changements comptés', e('END').etat === 'attente' && e('END').changements === 1);
  const E2 = P.etatSecteurs(L0, suivi, '2026-12-18T12:00');
  V('… vendredi 12 h passé sans validation → « retard » (le comité reprend)', E2.find(x => x.secteur === 'END').etat === 'retard' && E2.find(x => x.secteur === 'VIS').etat === 'pose');
}
{
  const W = monde(), lun = LUN;
  V('valider : seulement avec un lundi (une autre date est ignorée → rien à poser)', /Rien à poser/.test(W.poser(CONS, { secteur: 'ORL', initiales: 'AL', lignes: [], valider: [MAR_] }).error || ''));
  const r = W.poser(CONS, { secteur: 'ORL', initiales: 'AL', lignes: [], valider: [lun, lun] });
  const lg = W.cl.getSheetByName('CONSULT_SECTEURS').getDataRange().getValues();
  V('« Valider la semaine » sans rien poser : une ligne SEM (lundi, secteur, initiales), rien publié', r.success && r.valides === 1 && lg.length === 2 && lg[1][2] === 'SEM' && lg[1][4] === 'ORL' && lg[1][5] === 'AL'
    && !W.trace.batch.length && !W.trace.publie.length, { r, lg });
  V('… le suivi la rend (comité et secteurs), la copie rapide du comité suit', r.suivi.valides['ORL|' + lun] && r.suivi.valides['ORL|' + lun].ini === 'AL' && W.trace.miroir.some(m => m[0] === 'config_admin'));
  V('… une validation n\'est jamais prise pour une pose (étiquettes du comité)', r.poses.length === 0);
  const r2 = W.poser(CONS, { secteur: 'ORL', initiales: 'AL', lignes: [{ date: MAR_, per: 'am', salle: '2', propose: 'DELTA', remplace: { type: 'secteur' } }], valider: [lun] });
  V('poser une semaine la valide aussi', r2.success && r2.faites === 2 && r2.valides === 1 && r2.poses.length === 2);
  V('le comité lit le même suivi (onglet Consultations)', !!W.ctx._pilotageDonnees_().suivi.valides['ORL|' + lun]);
}
{
  const W = monde(), base = { secteur: 'ORL', initiales: 'AL', date: JEU, per: 'am' };
  V('demande d\'arbitrage : refusée au comité et à un MAR', W.demander({ role: 'admin', id: 'ADMIN' }, base).error === 'Accès refusé' && W.demander({ role: 'mar', id: 'ALPHA' }, base).error === 'Accès refusé');
  V('… un mot est obligatoire, un jour passé refusé', /un mot/.test(W.demander(CONS, Object.assign({ message: '  ' }, base)).error)
    && /passé/.test(W.demander(CONS, Object.assign({}, base, { date: iso(new Date(Date.now() - 2 * 86400000)), message: 'x' })).error));
  const r = W.demander(CONS, Object.assign({ message: 'BR opère nos 2 patients, il faudrait le remplacer en viscéral.' }, base));
  const a = r.suivi && r.suivi.arbitrages[0];
  V('… envoyée : ouverte dans le suivi (secteur, jour, demi-journée, initiales, mot)', r.success && r.suivi.arbitrages.length === 1 && a.secteur === 'ORL' && a.date === JEU && a.per === 'am' && a.ini === 'AL' && /remplacer en viscéral/.test(a.msg), r);
  V('… le comité la voit dans sa copie rapide (pas de notification « comité » : il n\'a pas de téléphone comité)', W.trace.miroir.some(m => m[0] === 'config_admin') && !W.trace.push.length);
  V('… jamais prise pour une pose', JSON.parse(W.ctx._act_getConsultSecteur({ payload: {}, user: CONS }).getContent()).poses.length === 0);
  V('fermer : refusé au code des secteurs (le comité seul)', W.fermer(CONS, base).error === 'Accès refusé');
  const f = W.fermer({ role: 'admin', id: 'ADMIN' }, base);
  V('le comité la règle : close, et celui qui l\'a faite (AL → ALPHA, par ses initiales) est prévenu par la cloche', f.success && !f.suivi.arbitrages.length
    && W.trace.push.length === 1 && W.trace.push[0].cible.id === 'ALPHA' && /le comité a tranché/.test(W.trace.push[0].corps), W.trace.push);
  V('… une demande déjà close ne se règle pas deux fois', /plus ouverte/.test(W.fermer({ role: 'admin', id: 'ADMIN' }, base).error));
  W.demander(CONS, Object.assign({ message: 'encore' }, base));
  const x = W.demander(CONS, Object.assign({ retirer: true }, base));
  V('le secteur peut retirer sa demande', x.success && !x.suivi.arbitrages.length);
}
{
  const W = monde();
  const n = W.ctx._consultAnnoncerImport_();
  const pour = id => W.trace.push.filter(p => p.cible && p.cible.id === id);
  V('après l\'import : les MAR du secteur qui ont la page (DELTA, ORL) sont prévenus de la semaine à organiser', n === 1 && pour('DELTA').length === 1
    && /ORL : semaine du/.test(pour('DELTA')[0].corps) && /3 patients lib/.test(pour('DELTA')[0].corps) && /à valider avant le ven\./.test(pour('DELTA')[0].corps), W.trace.push);
  V('… pas ceux qui n\'ont pas encore la page (essai : clé consultsect), ni hors secteur', !pour('ALPHA').length && !pour('BRAVO').length && !pour('CHARLIE').length);
  V('… un import refait ne renvoie pas le même message', W.ctx._consultAnnoncerImport_() === 0 && pour('DELTA').length === 1);
  W.poser(CONS, { secteur: 'ORL', initiales: 'DE', lignes: [], valider: [LUN] });
  const W2 = monde(); W2.poser(CONS, { secteur: 'ORL', initiales: 'DE', lignes: [], valider: [LUN] });
  V('… une semaine déjà validée n\'est plus annoncée', W2.ctx._consultAnnoncerImport_() === 0 && !W2.trace.push.length);
  V('serveur : demande sous verrou, réservée au code des secteurs ; règlement réservé au comité, tracé',
    /'demanderArbitrage', 'fermerArbitrage',/.test(ind) && /"fermerArbitrage"\s*:\s*\{ role: 'admin'/.test(ind) && /fermerArbitrage: 'arbitrage de consultation réglé'/.test(lire('gas/gardes.gs'))
    && /out\.suiviSecteurs = _csecSuiviLire_\(\)/.test(lire('gas/miroir.gs')) && /const annonces = _consultAnnoncerImport_\(\)/.test(metier));
}

/* ── 2. PAGE ────────────────────────────────────────────────────────────── */
console.log('\n[2] Page : consultations.html');
(async () => {
  const vc = new VirtualConsole(), erreurs = [], envois = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  let reponse = LECTURE;
  const SUIVI = { valides: {}, arbitrages: [] };
  const dom = new JSDOM(lire('consultations.html'), { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/consultations.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.eval(lire('partage/pilotage_consult.js'));
      win.fetch = async (url, opt) => {
        const p = JSON.parse((opt && opt.body) || '{}'); envois.push(p);
        if (p.code !== 'SECTEURS') return { ok: true, status: 200, json: async () => ({ success: false, error: 'Code invalide' }) };
        if (p.action === 'getConsultSecteur') return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(reponse)) };
        if (p.action === 'poserConsultSecteur') {   // (13/12/2026) la réponse rend le suivi (semaines validées)
          (p.valider || []).forEach(l => { SUIVI.valides[p.secteur + '|' + l] = { ini: p.initiales, h: '2026-12-15T21:40' }; });
          return { ok: true, status: 200, json: async () => ({ success: true, faites: p.lignes.length ? 2 : 0, refus: [], poses: [], suivi: JSON.parse(JSON.stringify(SUIVI)) }) };
        }
        if (p.action === 'demanderArbitrage') {
          SUIVI.arbitrages = p.retirer ? [] : [{ secteur: p.secteur, date: p.date, per: p.per, ini: p.initiales, h: '2026-12-17T19:02', msg: p.message }];
          return { ok: true, status: 200, json: async () => ({ success: true, suivi: JSON.parse(JSON.stringify(SUIVI)) }) };
        }
        return { ok: true, status: 200, json: async () => ({ success: false, error: 'non simulé' }) };
      };
    } });
  const w = dom.window, d = w.document, attendre = ms => new Promise(r => setTimeout(r, ms || 60));
  // La page ne charge pas partage/pilotage_consult.js deux fois : le script de la page l'a déjà (balise).
  V('la page charge le calcul du comité (partage/pilotage_consult.js)', /<script src="partage\/pilotage_consult\.js"><\/script>/.test(lire('consultations.html')));
  await attendre(100);
  V('à l\'ouverture : l\'entrée (code, initiales, 5 secteurs avec libéral — pas la mater)', d.getElementById('entree').style.display !== 'none'
    && d.querySelectorAll('.secb').length === 5 && !/Mater/i.test(d.getElementById('secs').textContent));
  const secb = c => d.querySelector('.secb[data-sec="' + c + '"]');
  d.getElementById('inCode').value = 'FAUX'; d.getElementById('inIni').value = 'al';
  secb('ORL').click(); await attendre(120);
  V('mauvais code : message clair, rien d\'ouvert', /n'ouvre pas les consultations des secteurs/.test(d.getElementById('err').textContent) && d.getElementById('main').style.display === 'none');
  d.getElementById('inCode').value = 'secteurs'; d.getElementById('inIni').value = '';
  secb('ORL').click(); await attendre(60);
  V('initiales manquantes : demandées avant tout appel', /initiales/.test(d.getElementById('err').textContent) && !envois.some(e => e.code === 'SECTEURS'));
  d.getElementById('inIni').value = 'al';
  secb('ORL').click(); await attendre(200);
  V('bon code : la page du secteur s\'ouvre (titre, secteur, initiales)', d.getElementById('main').style.display === '' && /Consultations · ORL/.test(d.getElementById('titre').textContent)
    && /Vous : AL/.test(d.getElementById('chipIni').textContent), d.getElementById('titre').textContent);
  V('… l\'ouverture est notée une fois (statistiques d\'usage)', envois.filter(e => e.code === 'SECTEURS' && e.action === 'getConsultSecteur' && e.ouverture === 1).length === 1);
  V('… code, initiales et secteur mémorisés sur l\'appareil', JSON.parse(w.localStorage.getItem('pmConsultSecteurs')).sec === 'ORL' && JSON.parse(w.localStorage.getItem('pmConsultSecteurs')).ini === 'AL');
  const corps = d.getElementById('corps'), txt = () => corps.textContent.replace(/\s+/g, ' ');
  // Semaine des deux consultations d'ORL
  V('seules les consultations d\'ORL : 3 patients lib, jamais celle du viscéral', /3\s*patients lib d'ORL à venir/.test(txt()) && !/salle 3/.test(txt()), txt().slice(0, 300));
  V('la consultation tenue par le secteur devient nominative : DELTA (DE)', /ORL\s*→\s*DE/.test(txt()) && /devient nominative/.test(txt()), txt());
  const cad = corps.querySelectorAll('.pc-t .cadenas');   // (12/12/2026) le tableau (PC) ; les cartes (téléphone) portent le même cadenas
  V('la ligne qui retirerait un MAR d\'un autre secteur est verrouillée 🔒, avec l\'explication', cad.length === 1 && corps.querySelectorAll('.cm .cadenas').length === 1 && /seul le comité peut le retirer de son secteur/.test(txt()), txt());
  V('bouton : « Appliquer la sélection (1) » — la ligne verrouillée n\'en fait pas partie', d.getElementById('btnApp').textContent === 'Appliquer la sélection (1)', d.getElementById('btnApp').textContent);
  V('équité : affichée pour les seuls MAR concernés par l\'ORL', corps.querySelectorAll('.pc-eqr').length >= 2 && corps.querySelectorAll('.pc-eqr').length < 4, corps.querySelectorAll('.pc-eqr').length);
  /* (13/12/2026) Chaque secteur s'organise, le comité arbitre : date limite, validation, demande au comité. */
  V('bandeau : date limite de la semaine (vendredi 12 h) et « Valider la semaine »', /À valider avant le ven\. .* à 12 h/.test(txt()) && !!d.getElementById('btnValider'), txt().slice(0, 400));
  d.getElementById('btnValider').click(); await attendre(120);
  const ev = envois.filter(e => e.action === 'poserConsultSecteur').pop();
  V('« Valider la semaine » : rien posé, seulement la semaine affichée envoyée, avec les initiales', ev && ev.lignes.length === 0 && ev.valider.length === 1 && ev.valider[0] === LUN && ev.initiales === 'AL', ev);
  V('… le bandeau passe au vert : « Semaine validée par AL »', /Semaine validée par AL/.test(txt()) && !d.getElementById('btnValider'), txt().slice(0, 300));
  const ba = corps.querySelector('.pc-t [data-arb]');
  V('ligne verrouillée : un bouton « Demander au comité »', !!ba && corps.querySelectorAll('.pc-t [data-arb]').length === 1);
  ba.click(); await attendre(20);
  const ta = d.getElementById('arbTxt');
  V('… une fenêtre avec un mot déjà rédigé, modifiable', !!ta && /en consultation/.test(ta.value));
  ta.value = 'BR opère nos patients, il faudrait le remplacer en viscéral.';
  d.getElementById('oui').click(); await attendre(150);
  const ea = envois.filter(e => e.action === 'demanderArbitrage').pop();
  V('… envoyée : secteur, initiales, jour, demi-journée et le mot', ea && ea.secteur === 'ORL' && ea.initiales === 'AL' && ea.date === JEU && ea.per === 'am' && /remplacer en viscéral/.test(ea.message), ea);
  V('… la ligne dit « Demande envoyée au comité par AL », avec « Retirer »', /Demande envoyée au comité par AL/.test(txt()) && !!corps.querySelector('.pc-t [data-arbx]') && !corps.querySelector('.pc-t [data-arb]'), txt());
  corps.querySelector('.pc-t [data-arbx]').click(); await attendre(150);
  V('« Retirer » : la demande part, le bouton revient', envois.filter(e => e.action === 'demanderArbitrage').pop().retirer === true && !!corps.querySelector('.pc-t [data-arb]'));
  d.getElementById('btnApp').click(); await attendre(30);
  V('confirmation : « Poser 1 consultation d\'ORL dans le planning ? », signée des initiales',
    /Poser 1 consultation d'ORL dans le planning/.test(d.body.textContent) && /au nom de AL/.test(d.body.textContent));
  d.getElementById('oui').click(); await attendre(250);
  const env = envois.filter(e => e.action === 'poserConsultSecteur').pop();
  V('… poser valide aussi la semaine (« notée comme organisée »)', env && JSON.stringify(env.valider) === JSON.stringify([LUN]), env);
  V('envoi : le secteur, les initiales, la seule ligne cochée (DELTA, consultation sans nom)', env && env.secteur === 'ORL' && env.initiales === 'AL' && env.lignes.length === 1
    && env.lignes[0].propose === 'DELTA' && env.lignes[0].remplace.type === 'secteur' && env.lignes[0].date === MAR_, env);
  V('après la pose : bilan affiché, planning relu', /2 changements/.test(d.getElementById('bilan').textContent) && envois.filter(e => e.code === 'SECTEURS' && e.action === 'getConsultSecteur').length === 2);
  // Retour à l'entrée : les compteurs par secteur apparaissent.
  d.getElementById('btnChanger').click(); await attendre(30);
  V('« Changer de secteur » : l\'entrée revient, avec le nombre de patients de chaque secteur', /3 patients lib/.test(secb('ORL').textContent) && /1 patient lib/.test(secb('VIS').textContent), secb('ORL').textContent);
  V('aucune erreur de script', !erreurs.length, erreurs.slice(0, 3));
  // Reprise : une page rouverte sur cet appareil va droit au secteur.
  const dom2 = new JSDOM(lire('consultations.html'), { runScripts: 'dangerously', url: 'https://planningmedic.github.io/consultations.html', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.setItem('pmConsultSecteurs', JSON.stringify({ code: 'SECTEURS', ini: 'AL', sec: 'ORL' })); win.eval(lire('partage/pilotage_consult.js')); win.fetch = dom.window.fetch; } });
  await attendre(250);
  V('rouverte sur le même appareil : directement sur le secteur mémorisé', dom2.window.document.getElementById('main').style.display === '' && /ORL/.test(dom2.window.document.getElementById('chipSec').textContent));

  /* ── 3. ADMIN ─────────────────────────────────────────────────────────── */
  console.log('\n[3] Admin : étiquette des secteurs, priorité sur une modification non publiée');
  const A = lire('admin.html');
  V('aucun appel à Apps Script pour les poses : elles viennent de la copie rapide (config_admin)', !/getPosesSecteurs/.test(A) && /_MIROIR_CFG && _MIROIR_CFG\.posesSecteurs/.test(A)
    && /out\.posesSecteurs = _csecPosesLire_\(\)/.test(lire('gas/miroir.gs')));
  const vc3 = new VirtualConsole(), err3 = [];
  vc3.on('jsdomError', e => err3.push(e.message));
  const dom3 = new JSDOM(A, { runScripts: 'dangerously', virtualConsole: vc3, url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = function () {}; win.alert = function () {}; win.confirm = () => true;
      win.eval(lire('partage/session.js')); win.eval(lire('partage/portail.js'));
      win.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: false, error: 'non simulé' }) });
    } });
  const a = dom3.window;
  await attendre(400);
  a.localStorage.setItem('pm_posesSecteursVues', '2026-01-01T00:00');
  a.eval(`ADMIN_CODE = 'ADMINTEST'; marsData = ${JSON.stringify(IDS.map(id => ({ id, initiales: id.slice(0, 2), actif: true })))};
    _localOverrides = { '${JEU}': { BRAVO: { am: 'VIS', pm: null }, CHARLIE: { am: 'ORT', pm: null } } };
    _batchPending = { '${JEU}|BRAVO': { date: '${JEU}', marId: 'BRAVO', morning: 'VIS', afternoon: null, comment: '' } };
    _MIROIR_CFG = { posesSecteurs: [{ h: '2027-12-11T11:40', date: '${JEU}', per: 'am', mar: 'BRAVO', secteur: 'ORL', ini: 'AL', avant: 'VIS', apres: 'CS-ORL' }] };
    chargerPosesSecteurs();`);
  const ov = JSON.parse(a.eval('JSON.stringify(_localOverrides)')), lot = JSON.parse(a.eval('JSON.stringify(_batchPending)'));
  V('modification non publiée du comité sur la même case : retirée, la pose du secteur reste', !(ov[JEU] && ov[JEU].BRAVO) && !lot[JEU + '|BRAVO'], { ov, lot });
  V('… une autre case du comité n\'est pas touchée', ov[JEU] && ov[JEU].CHARLIE && ov[JEU].CHARLIE.am === 'ORT');
  const band = a.document.getElementById('sectBandeau');
  V('bandeau : qui a posé quoi, et quelle modification du comité a été remplacée', band.style.display === '' && /ORL/.test(band.textContent) && /1 consultation \(AL/.test(band.textContent)
    && /remplacées par les leurs/.test(band.textContent) && /\(BR\)/.test(band.textContent), band.textContent);
  V('étiquette de la case : « ORL·AL », avec qui et quand au survol', /class="cs-par" title="Posé par le secteur ORL \(AL\) le 11\/12 à 11 h 40">ORL·AL</.test(a.eval(`_poseSecteurTag('${JEU}', 'am', 'BRAVO', 'CS-ORL')`))
    && a.eval(`_poseSecteurTag('${JEU}', 'pm', 'BRAVO', 'CS-ORL')`) === '', a.eval(`_poseSecteurTag('${JEU}', 'am', 'BRAVO', 'CS-ORL')`));
  a.document.getElementById('sectBandeau').style.display = 'none';
  a.eval('chargerPosesSecteurs()');
  V('rouverte : la même pose n\'est plus annoncée (déjà vue)', a.document.getElementById('sectBandeau').style.display === 'none');
  V('aucune erreur de script (admin)', !err3.length, err3.slice(0, 3));

  console.log(`\n${ok} ✓   ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
