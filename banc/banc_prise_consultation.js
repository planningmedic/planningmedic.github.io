/* ═══ BANC — PRISE DE CONSULTATION D'ENDOSCOPIE (15/12/2026) ═══
   Décision du responsable : pour les endos, la secrétaire saisit la date de l'examen et
   l'outil oriente d'emblée le patient vers la consultation du médecin qui sera aux
   endoscopies ce jour-là. S'il n'y en a pas, l'outil le dit et montre quand même les
   autres consultations (médecin présent ailleurs, ou absent le jour de l'examen : patient
   à confier) — « choix 1 ».
   [1] le serveur (getCreneauxEndo) : le vrai code dans un classeur simulé — la porte
       (code du secrétariat, liste blanche), ce qui est servi et ce qui ne l'est JAMAIS
       (motif d'absence, montant, code), chaque règle prouvée par un cas qui la viole ;
   [2] la logique partagée : le médecin absent le jour de l'examen est gardé à part, jamais
       recommandé ; contre-preuve sur la version d'avant (il disparaissait) ;
   [3] la page prise-consultation.html telle quelle dans un navigateur simulé : code,
       consultation idéale, « pas de consultation idéale », médecin absent, rappel.
   Ce que le banc ne prouve PAS : le vrai planning publié (Drive) ni le temps de réponse
   d'Apps Script — c'est l'essai réel qui le dira. */
const vm = require('vm'), fs = require('fs'), path = require('path'), cp = require('child_process');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };

/* Un lundi à plus de 2 semaines, loin d'une fin d'année de planning. */
let LUN = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 14 - ((d.getDay() + 6) % 7)); return iso(d); })();
while (Number(LUN.slice(5, 7)) >= 11 || (Number(LUN.slice(5, 7)) === 1 && Number(LUN.slice(8)) < 12)) LUN = plus(LUN, 7);
const AN = Number(LUN.slice(0, 4));
const MAR_ = plus(LUN, 1), MER = plus(LUN, 2), JEU = plus(LUN, 3), VEN = plus(LUN, 4);
const LUN2 = plus(LUN, 7), MAR2 = plus(LUN, 8), MER2 = plus(LUN, 9), JEU2 = plus(LUN, 10);
const IDS = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ZULU'];
const AFF = { ALPHA: 'END', BRAVO: 'END', CHARLIE: 'REA', DELTA: 'VOLANT', ZULU: 'END' };

/* Le planning publié (dernière couche comprise) :
   · ALPHA (endo) tient la consultation d'endo du lundi après-midi ; en vacances l'après-midi (VA) le MER2 ;
   · BRAVO (endo) tient celle du mardi ; en vacances (V) le JEU2 ;
   · CHARLIE (réa) tient celle du jeudi ; en réa toute la semaine 2 ;
   · DELTA (volant) : case vide = volant, aucun secteur ;
   · ZULU (endo, HORS groupement) tient celle du mercredi : jamais servie. */
function planningPublie() {
  const days = [], docs = IDS.map(id => ({ id, initials: id.slice(0, 2), days: [] }));
  for (let k = -7; k < 70; k++) {
    const d = plus(LUN, k), w = new Date(d + 'T12:00:00').getDay(), we = w === 0 || w === 6;
    days.push({ date: d, isWeekend: we, isFerie: d === VEN });
    docs.forEach(md => {
      const base = we || d === VEN ? '' : (md.id === 'DELTA' ? '' : AFF[md.id]);
      let c = { morning: base, afternoon: base, status: '' };
      if (md.id === 'ALPHA' && d === LUN) c.afternoon = 'CS-END';
      if (md.id === 'BRAVO' && d === MAR_) c.afternoon = 'CS-END';
      if (md.id === 'CHARLIE' && d === JEU) c = { morning: 'END', afternoon: 'CS-END', status: '' };
      if (md.id === 'ZULU' && d === MER) c.afternoon = 'CS-END';
      if (md.id === 'ALPHA' && d === MER2) c = { morning: 'END', afternoon: 'V', status: 'VA' };
      if (md.id === 'BRAVO' && d === JEU2) c = { morning: '', afternoon: '', status: 'V' };
      if (md.id === 'DELTA' && d === MAR_) c = { morning: '', afternoon: '', status: 'RG' };
      // (15/12/2026) BRAVO : consultation de pédiatrie le matin, endos l'après-midi (MER2) ; volant le matin, endos l'après-midi (LUN2)
      if (md.id === 'BRAVO' && d === MER2) c = { morning: 'CS-PED', afternoon: 'END', status: '' };
      if (md.id === 'BRAVO' && d === LUN2) c = { morning: 'VOLANT', afternoon: 'END', status: '' };
      md.days.push(c);
    });
  }
  return { months: [{ days, doctors: docs }] };
}

/* ── 1. SERVEUR ─────────────────────────────────────────────────────────── */
console.log('\n[1] Serveur : la porte, ce qui est servi, ce qui ne l\'est jamais');
const ind = lire('gas/Indispos.gs'), metier = lire('gas/indisponibilites.gs');
{
  const ctx = vm.createContext({});
  vm.runInContext(ind.match(/const SECRETARIAT_ACTIONS = new Set\(\[[\s\S]*?\]\);/)[0] + ind.match(/const PAIE_ACTIONS = new Set\(\[[\s\S]*?\]\);/)[0]
    + ind.match(/const CONSULT_ACTIONS = new Set\(\[[\s\S]*?\]\);/)[0] + extraireFonction(path.join(__dirname, '../gas/Indispos.gs'), '_listeBlancheRole_')
    + ';this.S = _listeBlancheRole_("secretariat"); this.P = _listeBlancheRole_("paie"); this.C = _listeBlancheRole_("consult");', ctx);
  V('code du secrétariat : la prise de consultation s\'ajoute à sa liste blanche, rien d\'autre',
    JSON.stringify([...ctx.S].sort()) === '["getConsultAbsences","getCreneauxEndo","login"]', [...ctx.S]);
  V('… ni le code de la paie, ni celui des secteurs', !ctx.P.has('getCreneauxEndo') && !ctx.C.has('getCreneauxEndo'));
  V('lecture seule : jamais sous le verrou d\'écriture', !/'getCreneauxEndo'/.test(ind.slice(ind.indexOf('WRITE_ACTIONS_LOCK'), ind.indexOf(']);', ind.indexOf('WRITE_ACTIONS_LOCK')))));
}

function monde(opts) {
  opts = opts || {};
  const cl = new Classeur();
  const ent = ['ID', 'NOM', 'INITIALES', 'ACTIF'].concat(Array(13).fill('')).concat(['LIBERAL']);
  const med = (id, lib) => [id, id === 'DELTA' ? "D'ARC-LEROY" : id === 'ALPHA' ? 'DR ALPHA' : id === 'BRAVO' ? 'Dr. BRAVO' : id === 'CHARLIE' ? 'PR CHARLIE' : id, id.slice(0, 2), 'O'].concat(Array(13).fill('')).concat([lib]);
  cl.ajouter('MEDECINS', [ent, med('ALPHA', 'O'), med('BRAVO', 'O'), med('CHARLIE', 'O'), med('DELTA', 'O'), med('ZULU', 'N')]);
  const doc = planningPublie();
  const ov = opts.ov || {};
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Set, Math, Error, isNaN, RegExp,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush: () => {} },
    ContentService: { createTextOutput: t => ({ texte: t, setMimeType() { return this; }, getContent() { return this.texte; } }), MimeType: { JSON: 'json' } },
    readPlanningFromDrive: n => n === 'planning_' + AN + '.json' ? JSON.stringify(doc)
      : n === 'affectations_' + AN + '.json' ? JSON.stringify({ year: AN, affectations: Object.fromEntries(IDS.map(id => [id, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, AFF[id]]))])) }) : null,
    loadPlanningOverrides: () => JSON.parse(JSON.stringify(ov)),
    getMedecinFlags: () => ({ horsEffectif: new Set(), dateDebut: {}, dateFin: opts.dateFin || {} }),
    logConnexion: () => { ctx._connexions = (ctx._connexions || 0) + 1; },
    _rangsMarge_: () => ({ rangs: { BRAVO: 1, ALPHA: 2, ZULU: 3 }, mois: '2026-11' }),
  });
  ctx.globalThis = ctx;
  vm.runInContext('const COL_MED = Object.freeze({ ID:0, NOM:1, INITIALES:2, ACTIF:3 }); const CADUC_ABSENT_CODES = new Set([\'RG\',\'V\',\'CP\',\'F\',\'CTP\',\'A\',\'CL\']);', ctx);
  for (const c of ['CSEC_ABSENTS', 'CREND_HORIZON_JOURS']) vm.runInContext(metier.match(new RegExp('const ' + c + ' = [^;]+;'))[0], ctx);
  for (const [f, n] of [['../gas/code.gs', '_medecinsRows_'], ['../gas/code.gs', 'anneePlanning'], ['../gas/code.gs', 'getPremierJourPlanning'],
    ['../gas/Indispos.gs', '_deny'], ['../gas/Indispos.gs', '_error'], ['../gas/indisponibilites.gs', '_patlibJour_'],
    ['../gas/indisponibilites.gs', '_csecToks_'], ['../gas/indisponibilites.gs', '_csecIso_'], ['../gas/indisponibilites.gs', '_csecJours_'],
    ['../gas/indisponibilites.gs', '_csecGroupement_'], ['../gas/indisponibilites.gs', '_act_getCreneauxEndo']])
    vm.runInContext(extraireFonction(path.join(__dirname, f), n), ctx);
  const lireR = (u, p) => JSON.parse(ctx._act_getCreneauxEndo({ payload: p || {}, user: u }).getContent());
  return { ctx, lireR };
}
const SEC = { role: 'secretariat', id: 'SECRETARIAT' };
let REPONSE = null;
{
  const W = monde({ ov: { [JEU2]: { CHARLIE: { morning: 'END', afternoon: 'END' } } } });
  const r = REPONSE = W.lireR(SEC, { ouverture: 1 });
  V('lecture : réussie pour le code du secrétariat, ouverture notée (statistiques d\'usage)', r.success === true && W.ctx._connexions === 1, r);
  V('… et aussi pour un MAR ou le comité (pour essayer la page)', W.lireR({ role: 'mar', id: 'ALPHA' }).success && W.lireR({ role: 'admin', id: 'ADMIN' }).success);
  const fin = plus(r.aujourdhui, 56);
  V('horizon : 8 semaines à partir d\'aujourd\'hui, jours ouvrés seulement (ni week-end, ni férié)',
    r.jours.length > 0 && r.jours[0] >= r.aujourdhui && r.jours[r.jours.length - 1] <= fin && !r.jours.includes(VEN)
    && r.jours.every(d => { const w = new Date(d + 'T12:00:00').getDay(); return w >= 1 && w <= 5; }), r.jours.slice(0, 3));
  const cs = r.consultations.map(c => c.date + '|' + c.per + '|' + c.mar).sort();
  V('consultations : les CS-END nommées des membres du groupement (ALPHA, BRAVO, CHARLIE), demi-journée comprise',
    JSON.stringify(cs) === JSON.stringify([LUN + '|pm|ALPHA', MAR_ + '|pm|BRAVO', JEU + '|pm|CHARLIE'].sort()), cs);
  V('… jamais celle d\'un médecin hors groupement (ZULU)', !r.consultations.some(c => c.mar === 'ZULU') && !('ZULU' in r.noms));
  V('absences : en dates seules (jamais un motif)', Array.isArray(r.absences.BRAVO) && r.absences.BRAVO.every(x => typeof x === 'string') && r.absences.BRAVO.includes(JEU2), r.absences);
  V('… une demi-journée de vacances (VA) compte la journée entière', (r.absences.ALPHA || []).includes(MER2), r.absences.ALPHA);
  V('… une récupération (RG) aussi', (r.absences.DELTA || []).includes(MAR_));
  V('secteur du bloc jour par jour : endo, réa', JSON.stringify(r.secteurLe.ALPHA[MAR_]) === '["END"]' && JSON.stringify(r.secteurLe.CHARLIE[MAR_]) === '["REA"]', r.secteurLe);
  V('… la consultation ne compte pas comme un secteur ; le matin aux endos, oui', JSON.stringify(r.secteurLe.CHARLIE[JEU]) === '["END"]' && JSON.stringify(r.secteurLe.ALPHA[LUN]) === '["END"]');
  V('… un placement du comité enregistré compte (CHARLIE aux endos le JEU2)', JSON.stringify(r.secteurLe.CHARLIE[JEU2]) === '["END"]', r.secteurLe.CHARLIE[JEU2]);
  V('… un volant (case vide, volant du mois) n\'a aucun secteur', !r.secteurLe.DELTA || !r.secteurLe.DELTA[LUN], r.secteurLe.DELTA);
  V('… le MATIN seulement : consultation de pédiatrie le matin puis endos l\'après-midi = pas aux endos (MER2)', !(r.secteurLe.BRAVO || {})[MER2], (r.secteurLe.BRAVO || {})[MER2]);
  V('… volant le matin puis endos l\'après-midi = pas aux endos (LUN2)', !(r.secteurLe.BRAVO || {})[LUN2], (r.secteurLe.BRAVO || {})[LUN2]);
  V('… aux endos le matin et en consultation l\'après-midi = aux endos (ALPHA, LUN)', JSON.stringify(r.secteurLe.ALPHA[LUN]) === '["END"]');
  V('noms : « Dr Nom » pour la secrétaire, majuscules d\'un nom composé respectées', r.noms.DELTA === "Dr D'Arc-Leroy", r.noms);
  V('… le « DR » déjà écrit dans le fichier maître n\'est pas doublé (défaut vu en production : « Dr Dr »)', r.noms.ALPHA === 'Dr Alpha' && r.noms.BRAVO === 'Dr Bravo' && !/Dr Dr/i.test(JSON.stringify(r.noms)), r.noms);
  V('… un « PR » donne « Pr », comme ailleurs dans le portail', r.noms.CHARLIE === 'Pr Charlie', r.noms);
  V('rang de la règle des 30 % : un rang, jamais un montant ; hors groupement retiré', JSON.stringify(r.rang) === '{"BRAVO":1,"ALPHA":2}', r.rang);
  V('rien de sensible dans la réponse (ni motif, ni montant, ni code, ni mois du relevé)', !/"(V|VA|RG|CL|TP)"|tCcam|pct|CODE|2026-11/.test(JSON.stringify(r)), JSON.stringify(r).slice(0, 200));
  const W2 = monde({ dateFin: { ALPHA: MAR_ } });
  const r2 = W2.lireR(SEC);
  V('un médecin parti du service est absent à partir de sa date de fin', r2.absences.ALPHA.includes(MAR_) && !r2.absences.ALPHA.includes(LUN), r2.absences.ALPHA);
}

/* ── 2. LOGIQUE ─────────────────────────────────────────────────────────── */
console.log('\n[2] Logique : le médecin absent le jour de l\'examen est gardé à part');
const C = require('../partage/creneaux_secretariat.js');
const ctxL = src => ({ aujourdhui: REPONSE.aujourdhui, jours: REPONSE.jours, consultations: src.consultations, absences: src.absences,
  groupement: Object.fromEntries(Object.keys(src.noms).map(k => [k, true])), secteurDe: {}, secteurLe: (id, d) => (src.secteurLe[id] || {})[d] || [], rang: src.rang });
{
  const r = C.proposer(JEU2, 'END', ctxL(REPONSE));
  V('examen JEU2 : ALPHA et CHARLIE (aux endos ce jour-là) sont les consultations idéales', r.enSecteur.map(x => x.mar).sort().join() === 'ALPHA,CHARLIE', r.enSecteur);
  V('… BRAVO, en vacances ce jour-là → à part, jamais recommandé',
    r.parDate.absents.map(c => c.mar).join() === 'BRAVO' && !r.recommandes.some(c => c.mar === 'BRAVO'), r.parDate.absents);
  const r2 = C.proposer(MER2, 'END', ctxL(REPONSE));
  V('examen MER2 : ALPHA (VA ce jour-là) passe dans les absents', r2.parDate.absents.some(c => c.mar === 'ALPHA') && !r2.enSecteur.some(x => x.mar === 'ALPHA'), r2);
  // Contre-preuve : la version d'avant (e2ed56d, avant le 15/12/2026) ne gardait pas les absents.
  let avant = null;
  try { avant = cp.execSync('git show e2ed56d:partage/creneaux_secretariat.js', { cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { avant = null; }
  if (avant && !/parAbs/.test(avant)) {
    const m = { exports: {} }; new Function('module', avant)(m);
    const ra = m.exports.proposer(JEU2, 'END', ctxL(REPONSE));
    V('contre-preuve : avec la version d\'avant, BRAVO (absent le jour de l\'examen) disparaissait', !(ra.parDate.absents || []).length && !JSON.stringify(ra).includes('BRAVO'), ra.parDate);
  } else V('contre-preuve : version d\'avant lue sur le dépôt (clone complet requis)', !!avant && /parAbs/.test(avant) === false, avant ? 'déjà poussée' : 'introuvable');
}

/* ── 3. PAGE ────────────────────────────────────────────────────────────── */
console.log('\n[3] Page : prise-consultation.html');
(async () => {
  const vc = new VirtualConsole(), erreurs = [], envois = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  let reponse = JSON.parse(JSON.stringify(REPONSE));
  const html = lire('prise-consultation.html');
  V('accueil : tuile réservée « Prise de consultation endo » (clé priseconsult, bloc Réservé) vers la page',
    /\{ key:'priseconsult',[^\n]*href:'prise-consultation\.html'[^\n]*prive:true, bloc:'reserve' \}/.test(lire('index.html')));
  V('la page charge la logique partagée, la session commune et la version (aucune copie de la logique)',
    /<script src="partage\/creneaux_secretariat\.js"><\/script>/.test(html) && /<script src="partage\/session\.js"><\/script>/.test(html) && /<script src="version\.js"><\/script>/.test(html) && !/function proposer/.test(html));
  const dom = new JSDOM(html.replace(/<script src="[^"]+"><\/script>/g, ''), { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/prise-consultation.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.eval(lire('version.js')); win.eval(lire('partage/session.js'));
      win.eval(lire('partage/creneaux_secretariat.js').replace(/if \(typeof module[^\n]*/, '') + ';window.CRENEAUX_SECRETARIAT = CRENEAUX_SECRETARIAT;');
      win.fetch = async (url, opt) => {
        const p = JSON.parse((opt && opt.body) || '{}'); envois.push(p);
        if (p.code !== 'SECR') return { ok: true, status: 200, json: async () => ({ success: false, error: 'Code invalide' }) };
        if (p.action === 'getCreneauxEndo') return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(reponse)) };
        return { ok: true, status: 200, json: async () => ({ success: false, error: 'non simulé' }) };
      };
    } });
  const w = dom.window, d = w.document, attendre = ms => new Promise(r => setTimeout(r, ms || 60));
  await attendre(80);
  const vis = id => d.getElementById(id).style.display !== 'none';
  V('sans code mémorisé : l\'écran du code, rien d\'autre, aucun appel', vis('entree') && !vis('main') && !envois.length);
  d.getElementById('inCode').value = 'faux'; d.getElementById('btnCode').click(); await attendre(120);
  V('mauvais code : message clair, rien d\'ouvert', /n'ouvre pas la prise de consultation/.test(d.getElementById('err').textContent) && !vis('main'));
  d.getElementById('inCode').value = 'secr'; d.getElementById('btnCode').click(); await attendre(150);
  V('bon code : la page s\'ouvre, l\'ouverture est notée une fois', vis('main') && !vis('entree') && envois.filter(e => e.code === 'SECR' && e.action === 'getCreneauxEndo' && e.ouverture === 1).length === 1);
  V('… le code est gardé pour l\'onglet (session commune du portail)', w.SessionPortail.lire() === 'SECR');
  V('… la date ne peut pas être avant aujourd\'hui ni après l\'horizon', d.getElementById('dt').min === REPONSE.aujourdhui && d.getElementById('dt').max === REPONSE.jours[REPONSE.jours.length - 1]);
  const res = () => d.getElementById('res').textContent.replace(/\s+/g, ' ');
  const choisir = async v => { const i = d.getElementById('dt'); i.value = v; i.dispatchEvent(new w.Event('change')); await attendre(30); };
  await choisir(JEU2);
  V('examen JEU2 : les consultations idéales (Dr Alpha, Pr Charlie) en tête, aux endos le jour de l\'examen',
    /À proposer en premier/i.test(res()) && d.querySelectorAll('.rc').length === 2 && [...d.querySelectorAll('.rc')].every(b => /(Dr Alpha|Pr Charlie)/.test(b.textContent) && /En Endoscopie le/.test(b.textContent)), res().slice(0, 300));
  V('… les autres consultations derrière un lien, avec leur nombre de médecins', /Voir les autres consultations \(\d médecins?\)/.test(res()), res());
  d.getElementById('btnAutres').click(); await attendre(30);
  V('… dépliées : Dr Bravo, absent ce jour-là → « patient à confier »', /Médecins absents le \d+ : le patient sera confié à un collègue/.test(res()) && /Dr Bravo.*Absent le \d+ : patient à confier/.test(res()), res());
  const btAbs = [...d.querySelectorAll('.slot')].find(b => b.dataset.m === 'BRAVO');
  btAbs.click(); await attendre(30);
  V('choisir une consultation d\'un absent : le rappel dit que le patient sera confié', /Dr Bravo sera absent le jour de l'examen : le patient sera confié à un collègue/.test(d.querySelector('.choix').textContent), d.querySelector('.choix') && d.querySelector('.choix').textContent);
  // Pas de consultation idéale : personne aux endos le jour de l'examen.
  reponse = JSON.parse(JSON.stringify(REPONSE));
  Object.keys(reponse.secteurLe).forEach(id => { if (reponse.secteurLe[id][JEU2]) reponse.secteurLe[id][JEU2] = ['REA']; });
  w.SessionPortail.oublier(); d.getElementById('btnSortir').click(); await attendre(30);
  V('« Changer de code » : retour à l\'écran du code, code oublié', vis('entree') && !w.SessionPortail.lire());
  d.getElementById('inCode').value = 'SECR'; d.getElementById('btnCode').click(); await attendre(150);
  await choisir(JEU2);
  V('personne aux endos le jour de l\'examen : « Pas de consultation idéale », puis les autres quand même',
    /Pas de consultation idéale/.test(res()) && /Médecins présents le \d+ mais pas aux endoscopies/.test(res()) && /Pr Charlie/.test(res()), res().slice(0, 400));
  await choisir(VEN);
  V('jour férié : « pas un jour d\'examen »', /n'est pas un jour d'examen/.test(res()));
  await choisir(plus(REPONSE.jours[REPONSE.jours.length - 1], 7));
  V('au-delà de l\'horizon : le planning n\'est pas encore connu', /pas encore connu/.test(res()));
  V('rien de libéral ni de chiffré à l\'écran (ni montant, ni %)', !/€|%|marge/i.test(d.body.textContent));
  V('aucune erreur dans la page', erreurs.length === 0, erreurs);
  console.log(`\n${ok} ✓   ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
