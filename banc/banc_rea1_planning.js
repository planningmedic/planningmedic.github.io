/* ═══ BANC — LE RÉA 1 DE LA SEMAINE SE VOIT DANS LE PLANNING (14/12/2026) ═══
   Demande du responsable : repérer le Réa 1 dans le planning, vue MAR et vue admin.
   Maquette retenue (piste A) : une étiquette « R1 » sur l'aimant du Réa 1 dans la
   réanimation (vue téléphone), « Réa 1 cette semaine » sur la carte du Réa 1 lui-même ;
   dans l'admin, une pastille « R1 » à côté de ses initiales.
   Ce qui ne doit JAMAIS arriver :
     · R1 sur un autre MAR que celui du tableau de l'équipe réa ;
     · R1 hors de la réanimation (le Réa 1 posé ailleurs un jour reste sans étiquette) ;
     · un planning publié sans Réa 1 (année sans tableau) qui casse ou affiche quelque chose ;
     · le serveur qui publie le Réa 1 sous un autre format que { date: id }.
   Les pages sont chargées TELLES QUELLES (jsdom), le serveur est EXTRAIT de gas/code.gs.
   Contre-preuve : la version d'avant (git) n'affiche aucune étiquette R1. */
const { JSDOM, VirtualConsole } = require('jsdom');
const vm = require('vm');
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 220) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const RACINE = path.join(__dirname, '..');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
const txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');

/* ── Jeu fictif : semaine du lundi 4 janvier 2027. Réa 1 = QA, Réa 2 = QB. ── */
const DATES = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
const jours = DATES.map((date, i) => ({ date, day: +date.slice(8), dow: (i + 1) % 7, weekday: (i + 1) % 7, isWeekend: i >= 5, isFerie: false, year: 2027 }));
const sept = f => DATES.map((_, i) => f(i));
const doc = (id, f) => ({ id, initials: id, days: sept(f) });
const MOIS = [{ id: '2027-01', year: 2027, month: 1, days: jours, doctors: [
  doc('QA', i => i < 5 ? (i === 2 ? { morning: 'VIS', afternoon: 'VIS' } : { morning: 'REA', afternoon: 'REA' }) : {}),   // mercredi : posé en viscéral
  doc('QB', i => i < 5 ? { morning: 'REA', afternoon: 'REA' } : {}),
  doc('QC', i => i < 5 ? { morning: 'END', afternoon: 'END' } : {}),
] }];
const REA1 = { '2027-01-04': 'QA', '2027-01-05': 'QA', '2027-01-06': 'QA', '2027-01-07': 'QA', '2027-01-08': 'QA' };
const SECT = [
  { code: 'VIS', label: 'Bloc viscéral', court: 'Viscéral', icon: 'Activity' },
  { code: 'REA', label: 'Réanimation', court: 'Réa', icon: 'HeartPulse' },
  { code: 'END', label: 'Endoscopies', court: 'Endo', icon: 'Microscope' },
  { code: 'CS', label: 'Consultation', icon: 'Stethoscope' }];

function monterPlanning(html, largeur) {
  const vc = new VirtualConsole(); const erreurs = [];
  vc.on('jsdomError', e => erreurs.push(String(e.message).split('\n')[0]));
  const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/planning.html', pretendToBeVisual: true,
    beforeParse(win) {
      Object.defineProperty(win, 'innerWidth', { value: largeur, configurable: true, writable: true });
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      win.Element.prototype.scrollIntoView = function () {};
      win.scrollTo = () => {};
      win.eval(lire('partage/session.js'));
      win.eval(lire('partage/portail.js'));
      win.eval(lire('partage/rendu_equite.js'));
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = () => true;
  w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
  return { w, erreurs };
}
function jour(w, date, moi, rea1) {
  w.eval(`todayStr = () => '2027-01-04';
    DATA = { months: ${JSON.stringify(MOIS)}${rea1 ? ', rea1: ' + JSON.stringify(rea1) : ''} };
    SECTORS_DEF = ${JSON.stringify(SECT)};
    MY_ID = ${moi ? "'" + moi + "'" : 'null'};
    currentMonthId = '2027-01'; buildMobileDayList();
    currentDayIdx = allDaysFlat.findIndex(x => x.date === '${date}');
    renderMobileDay();`);
  return w.document.getElementById('mobileDayContent');
}
const plaque = (C, nom) => [...C.querySelectorAll('.jb-plaque')].find(p => txt(p.querySelector('.jb-ruban')) === nom);
const aimants = (el, init) => el ? [...el.querySelectorAll('.jb-aim')].filter(a => a.firstChild && a.firstChild.textContent === init) : [];

(async () => {
  console.log('\n═══ R1. Le serveur publie le Réa 1 jour par jour ═══');
  {
    const code = lire('gas/code.gs');
    const i = code.indexOf('  let rea1 = {};'), j = code.indexOf('const _planningJson', i);
    V('le bloc Réa 1 précède l\'écriture du planning publié', i > 0 && j > i);
    const bloc = code.slice(i, j);
    const essai = (rea1Jours) => {
      const c = vm.createContext({ Logger: { log() {} }, Object, year: 2027 });
      if (rea1Jours) c._rea1Jours_ = rea1Jours;
      vm.runInContext(bloc + '; this.__r = rea1;', c);
      return JSON.parse(JSON.stringify(c.__r));
    };
    const r = essai(() => ({ QA: { '2027-01-04': 1, '2027-01-08': 1 }, QB: { '2027-01-11': 1 } }));
    V('format { date: id } : un MAR par jour ouvré de sa semaine', JSON.stringify(r) === JSON.stringify({ '2027-01-04': 'QA', '2027-01-08': 'QA', '2027-01-11': 'QB' }), r);
    V('sans la fonction (onglet des échanges absent) : rien, sans erreur', JSON.stringify(essai(null)) === '{}');
    V('lecture en échec : rien, sans erreur (le planning est publié quand même)', JSON.stringify(essai(() => { throw new Error('onglet illisible'); })) === '{}');
    V('le Réa 1 part dans planning_{année}.json avec les notes', /JSON\.stringify\(\{months: monthsMin, equiteInitiale, notes, rea1\}\)/.test(code));
    V('il est lu dans REA1_{année} par la même fonction que les échanges et les contrôles', /_rea1Jours_\(year\)/.test(bloc) && /function _rea1Jours_\(year\)/.test(lire('gas/echanges.gs')));
  }

  console.log('\n═══ R2. Vue MAR sur téléphone : étiquette « R1 » ═══');
  const { w, erreurs } = monterPlanning(lire('planning.html'), 390);
  await dodo(300);
  {
    let C = jour(w, '2027-01-04', 'QC', REA1);
    const rea = plaque(C, 'Réanimation');
    const qa = aimants(rea, 'QA'), qb = aimants(rea, 'QB');
    V('le Réa 1 porte « R1 » en réanimation, matin et après-midi', qa.length === 2 && qa.every(a => a.querySelector('.jb-ong.r1') && txt(a.querySelector('.jb-ong.r1')) === 'R1'), qa.map(a => a.outerHTML));
    V('…le Réa 2 n\'en porte pas', qb.length === 2 && qb.every(a => !a.querySelector('.jb-ong.r1')));
    V('…ni personne dans un autre secteur', aimants(plaque(C, 'Endoscopies'), 'QC').every(a => !a.querySelector('.jb-ong.r1')));
    V('l\'aimant le dit aux lecteurs d\'écran (« QA, Réa 1 »)', qa.every(a => a.getAttribute('aria-label') === 'QA, Réa 1'));
    V('la légende explique « R1 »', /R1 ?Réa 1 de la semaine/.test(txt(C.querySelector('.jb-legende'))), txt(C.querySelector('.jb-legende')));
    V('un autre MAR n\'a pas « Réa 1 cette semaine » sur sa carte', !/Réa 1 cette semaine/.test(txt(C.querySelector('.jb-vous'))));

    C = jour(w, '2027-01-06', 'QC', REA1);
    V('le Réa 1 posé ailleurs un jour : pas d\'étiquette dans ce secteur', aimants(plaque(C, 'Bloc viscéral'), 'QA').every(a => !a.querySelector('.jb-ong.r1')) && aimants(plaque(C, 'Bloc viscéral'), 'QA').length === 2);

    C = jour(w, '2027-01-05', 'QA', REA1);
    const vous = C.querySelector('.jb-vous');
    V('le Réa 1 lui-même : « Réa 1 cette semaine » sur sa carte du jour', !!vous.querySelector('.jb-r1sem') && txt(vous.querySelector('.jb-r1sem')) === 'Réa 1 cette semaine');
    V('…et son aimant reste rouge (« vous ») avec « R1 »', aimants(plaque(C, 'Réanimation'), 'QA').every(a => a.classList.contains('moi') && a.querySelector('.jb-ong.r1')));
    V('…lu « QA, vous, Réa 1 »', aimants(plaque(C, 'Réanimation'), 'QA').every(a => a.getAttribute('aria-label') === 'QA, vous, Réa 1'));

    C = jour(w, '2027-01-09', 'QA', REA1);
    V('week-end : rien sur la carte du Réa 1', !C.querySelector('.jb-r1sem'));

    C = jour(w, '2027-01-04', 'QC', null);
    V('planning publié sans Réa 1 (année sans tableau) : aucune étiquette, aucune légende R1', !C.querySelector('.jb-ong.r1') && !/Réa 1 de la semaine/.test(txt(C)));
    C = jour(w, '2027-01-04', 'QC', { '2027-01-04': 'INCONNU' });
    V('un identifiant inconnu : aucune étiquette', !C.querySelector('.jb-ong.r1') && !/Réa 1 de la semaine/.test(txt(C)));
    V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 3));
  }

  console.log('\n═══ R3. Vue MAR sur ordinateur (grille de la semaine) ═══');
  {
    const P = monterPlanning(lire('planning.html'), 1280);
    await dodo(300);
    P.w.eval(`todayStr = () => '2027-01-04'; DATA = { months: ${JSON.stringify(MOIS)}, rea1: ${JSON.stringify(REA1)} };
      SECTORS_DEF = ${JSON.stringify(SECT)}; MY_ID = 'QB'; currentMonthId = '2027-01'; currentWeekIdx = 0; render();`);
    const lignes = [...P.w.document.querySelectorAll('#planningTable tr.sector-row')];
    const ligne = nom => lignes.find(l => txt(l.querySelector('.td-sector')) === nom);
    const tags = l => l ? [...l.querySelectorAll('.slot-name.chip-r1')].map(x => x.firstChild.textContent + '|' + txt(x.querySelector('.r1-tag'))) : [];
    const r = tags(ligne('Réanimation'));
    V('réanimation : « R1 » à côté de QA, matin et après-midi des 4 jours où il y est', r.length === 8 && r.every(x => x === 'QA|R1'), r);
    V('ni sur QB, ni dans un autre secteur', [...P.w.document.querySelectorAll('.chip-r1')].every(x => x.firstChild.textContent === 'QA') && tags(ligne('Bloc viscéral')).length === 0);
    V('l\'info-bulle dit « Réa 1 de la semaine »', [...P.w.document.querySelectorAll('.chip-r1')].every(x => x.getAttribute('title') === 'Réa 1 de la semaine'));
    V('aucune erreur JavaScript', P.erreurs.length === 0, P.erreurs.slice(0, 3));
  }

  console.log('\n═══ R4. Admin : pastille « R1 » dans la case Réanimation ═══');
  {
    const adm = lire('admin.html');
    const vc = new VirtualConsole(); const erreurs = [];
    vc.on('jsdomError', e => erreurs.push(String(e.message).split('\n')[0]));
    const dom = new JSDOM(adm, { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
      beforeParse(win) { ['portail.js', 'rendu_equite.js'].forEach(f => win.eval(lire('partage/' + f))); win.todayStr = () => '2027-01-04'; } });
    const w2 = dom.window;
    await dodo(400);
    const docsA = MOIS[0].doctors.map(d => Object.assign({}, d, { days: d.days.map(e => Object.assign({ status: '', morning: '', afternoon: '', cs: '' }, e)) }));
    const init = (rea1) => `
      SECTEURS_CFG = [{ordre:1,code:'VIS',label:'Bloc viscéral',court:'Viscéral',aff:'Viscéral',icon:'Activity',bg:'#EFF6FF',fg:'#1D4ED8',cs:'CS-VIS',actif:true},
                      {ordre:2,code:'REA',label:'Réanimation',court:'Réa',aff:'Réanimation',icon:'HeartPulse',bg:'#FFF1F2',fg:'#BE123C',cs:'',actif:true}];
      rebuildSecteursDerivations();
      loadCsTemplate({ types:[], required:{0:{am:{},pm:{}},1:{am:{},pm:{}},2:{am:{},pm:{}},3:{am:{},pm:{}},4:{am:{},pm:{}}} });
      DATA = ${JSON.stringify({ months: [{ id: '2027-01', year: 2027, month: 1, days: jours, weeks: [], doctors: docsA }] })};
      ${rea1 ? 'DATA.rea1 = ' + JSON.stringify(rea1) + ';' : ''}
      marsData = []; window.AFFM = {}; _localOverrides = {}; currentWeekIdx = 0; SALLES_CFG = null; window._PLAN_NOTES = {};
      renderWeek();`;
    w2.eval(init(REA1));
    const ligneA = nom => [...w2.document.querySelectorAll('#planTable .sector-row')].find(l => new RegExp(nom).test(txt(l)));
    const pastilles = [...w2.document.querySelectorAll('#planTable .slot-name.chip-r1')];
    V('pastille « R1 » à côté de QA, dans la case Réanimation (8 demi-journées)', pastilles.length === 8 && pastilles.every(x => x.firstChild.textContent === 'QA' && txt(x.querySelector('.r1-tag')) === 'R1'), pastilles.map(x => x.outerHTML).slice(0, 2));
    V('…toutes dans la ligne Réanimation', pastilles.every(x => ligneA('Réanimation') && ligneA('Réanimation').contains(x)));
    V('QA posé en viscéral le mercredi : pas de pastille là-bas', !ligneA('Bloc viscéral') || !ligneA('Bloc viscéral').querySelector('.chip-r1'));
    V('l\'info-bulle dit « Réa 1 de la semaine »', pastilles.every(x => /Réa 1 de la semaine/.test(x.getAttribute('title'))));
    w2.eval(init(null));
    V('sans Réa 1 publié : aucune pastille', w2.document.querySelectorAll('#planTable .chip-r1').length === 0);
    V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 3));
  }

  console.log('\n═══ R5. Contre-preuve : la version d\'avant ═══');
  {
    let AVANT = null;
    try { AVANT = execSync('git show 2d092aa:planning.html', { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) {}
    if (AVANT) {
      const a = monterPlanning(AVANT, 390); await dodo(300);
      const CA = jour(a.w, '2027-01-04', 'QA', REA1);
      V('AVANT : aucune étiquette « R1 », même avec le Réa 1 dans les données', !CA.querySelector('.jb-ong.r1') && !/R1/.test(txt(CA)));
    } else V('historique git disponible pour la contre-preuve (cloner sans --depth 1)', false);
    let AVANT_GS = null;
    try { AVANT_GS = execSync('git show 2d092aa:gas/code.gs', { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) {}
    V('AVANT : le planning publié ne portait pas le Réa 1', !!AVANT_GS && /JSON\.stringify\(\{months: monthsMin, equiteInitiale, notes\}\)/.test(AVANT_GS));
  }

  console.log(`\n${ko === 0 ? '✅' : '❌'} banc_rea1_planning : ${ok} vérifications, ${ko} échec(s)`);
  process.exit(ko ? 1 : 0);
})();
