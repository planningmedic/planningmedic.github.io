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
  V('liste blanche : la lecture et la pose, rien d\'autre (ni planning brut, ni échanges, ni login)',
    JSON.stringify([...ctx.L].sort()) === '["getConsultSecteur","poserConsultSecteur"]', [...ctx.L]);
  V('la pose est une écriture sous verrou', /'poserConsultSecteur',/.test(ind.slice(ind.indexOf('WRITE_ACTIONS_LOCK'), ind.indexOf(']);', ind.indexOf('WRITE_ACTIONS_LOCK')))));
}

function monde(opts) {
  opts = opts || {};
  const cl = new Classeur();
  const ent = ['ID', 'NOM', 'INITIALES', 'ACTIF'].concat(Array(13).fill('')).concat(['LIBERAL']);
  const med = (id, lib) => [id, 'Dr ' + id, id.slice(0, 2), 'O'].concat(Array(13).fill('')).concat([lib]);
  cl.ajouter('MEDECINS', [ent, med('ALPHA', opts.alphaHors ? 'N' : 'O'), med('BRAVO', 'O'), med('CHARLIE', 'O'), med('DELTA', 'O'), med('ZULU', 'N')]);
  cl.ajouter('CPA_EXPORT', [['DATE_CONSULT', 'PER', 'SALLE', 'SECTEUR', 'DATE_BLOC', 'NB', 'IMPORT']].concat(
    LIGNES_CPA.map(l => [l.consult, l.per, l.salle, l.secteur, l.bloc, l.nb, new Date('2026-12-10T09:30:00')])));
  const doc = planningPublie();
  const notes = { [MAR_]: { css: { am: ['CS-ORL'], pm: [] } } };
  const ov = opts.ov || {};
  const trace = { batch: [], par: [], notes: [], hist: [], publie: [], journal: 0, miroir: [], notif: [] };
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
  });
  ctx.globalThis = ctx;
  vm.runInContext('const COL_MED = Object.freeze({ ID:0, NOM:1, INITIALES:2, ACTIF:3 }); const CADUC_ABSENT_CODES = new Set([\'RG\',\'V\',\'CP\',\'F\',\'CTP\',\'A\',\'CL\']);', ctx);
  for (const c of ['CPA_ONGLET', 'CPA_SALLES_ONGLET', 'CPA_SALLES_ENTETE', 'CSEC_CODES', 'CSEC_BLOC', 'CSEC_NOMS', 'CSEC_ONGLET', 'CSEC_ENTETE', 'CSEC_ABSENTS', 'CSEC_INTERDITS'])
    vm.runInContext(metier.match(new RegExp('const ' + c + ' = [^;]+;'))[0], ctx);
  for (const [f, n] of [['../gas/code.gs', '_medecinsRows_'], ['../gas/code.gs', 'anneePlanning'], ['../gas/code.gs', 'getPremierJourPlanning'],
    ['../gas/Indispos.gs', '_deny'], ['../gas/Indispos.gs', '_error'], ['../gas/indisponibilites.gs', '_patlibJour_'],
    ['../gas/indisponibilites.gs', '_pilotageDonnees_'], ['../gas/indisponibilites.gs', '_cpaSallesLire_'], ['../gas/indisponibilites.gs', '_cpaSalleEcrire_'],
    ['../gas/indisponibilites.gs', '_csecToks_'], ['../gas/indisponibilites.gs', '_csecIso_'], ['../gas/indisponibilites.gs', '_csecTrimestre_'],
    ['../gas/indisponibilites.gs', '_csecJours_'], ['../gas/indisponibilites.gs', '_csecGroupement_'], ['../gas/indisponibilites.gs', '_csecPosesLire_'],
    ['../gas/indisponibilites.gs', '_act_getConsultSecteur'], ['../gas/indisponibilites.gs', '_act_poserConsultSecteur']])
    vm.runInContext(extraireFonction(path.join(__dirname, f), n), ctx);
  const lireR = u => JSON.parse(ctx._act_getConsultSecteur({ payload: { ouverture: 1 }, user: u }).getContent());
  const poser = (u, p) => JSON.parse(ctx._act_poserConsultSecteur({ payload: p, user: u }).getContent());
  return { cl, ctx, trace, lireR, poser, doc };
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

/* ── 2. PAGE ────────────────────────────────────────────────────────────── */
console.log('\n[2] Page : consultations.html');
(async () => {
  const vc = new VirtualConsole(), erreurs = [], envois = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  let reponse = LECTURE;
  const dom = new JSDOM(lire('consultations.html'), { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/consultations.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.eval(lire('partage/pilotage_consult.js'));
      win.fetch = async (url, opt) => {
        const p = JSON.parse((opt && opt.body) || '{}'); envois.push(p);
        if (p.code !== 'SECTEURS') return { ok: true, status: 200, json: async () => ({ success: false, error: 'Code invalide' }) };
        if (p.action === 'getConsultSecteur') return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(reponse)) };
        if (p.action === 'poserConsultSecteur') return { ok: true, status: 200, json: async () => ({ success: true, faites: 2, refus: [], poses: [] }) };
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
  d.getElementById('btnApp').click(); await attendre(30);
  V('confirmation : « Poser 1 consultation d\'ORL dans le planning ? », signée des initiales',
    /Poser 1 consultation d'ORL dans le planning/.test(d.body.textContent) && /au nom de AL/.test(d.body.textContent));
  d.getElementById('oui').click(); await attendre(250);
  const env = envois.filter(e => e.action === 'poserConsultSecteur').pop();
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
