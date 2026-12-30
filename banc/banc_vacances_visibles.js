/* ═══ BANC — VACANCES SCOLAIRES VISIBLES DANS L'ONGLET PLANNING (30/12/2026) ═══
   Demande du responsable : sur la page admin, rien ne disait qu'une semaine est en vacances scolaires.
   Étiquette à côté du numéro de semaine, jours concernés en bleu, trait bleu sur téléphone.
   Ce qui ne doit JAMAIS arriver : une semaine normale marquée ; un jour de reprise en bleu.
   La VRAIE page, dans un navigateur simulé. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const MARS = [['ALPHA', 'AL'], ['BRAVO', 'BR'], ['CHARLI', 'CH'], ['DELTA', 'DE']];
function mois(y, m, de, a) {
  const days = [];
  for (let d = de || 1; d <= (a || new Date(y, m, 0).getDate()); d++) { const j = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    days.push({ date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d, weekday: j, dow: j, isWeekend: j === 0 || j === 6, isFerie: false }); }
  return { id: `${y}-${String(m).padStart(2, '0')}`, label: 'm', year: y, month: m, days, weeks: [],
    doctors: MARS.map(([id, initials]) => ({ id, initials, days: days.map(() => ({ status: '', morning: '', afternoon: '', cs: '' })) })) };
}
const poser = (mo, date, id, e) => Object.assign(mo.doctors.find(d => d.id === id).days[mo.days.findIndex(d => d.date === date)], e);
const sec = (code, label, cs, i) => ({ code, label, court: code, aff: label, icon: '', bg: null, fg: null, cs, actif: true, xlLabel: label, xlBg: 'F2F2F2', xlRows: 2, ordre: i });

(async () => {
  const vc = new VirtualConsole(), erreurs = []; vc.on('jsdomError', e => erreurs.push(e.message));
  const dom = new JSDOM(fs.readFileSync('../admin.html', 'utf8'), {
    runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(win) { win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8')); }   /* (14/09/2026) le socle, comme le vrai site */,
  });

  const w = dom.window; await dodo(500);
  const M = [2, 3, 7, 8, 9, 12].map(m => mois(2027, m));
  w.eval(`DATA = ${JSON.stringify({ months: M })}; ADMIN_YEAR = 2027; marsData = []; _localOverrides = {}; _localLib = {}; _localVides = {}; todayStr = () => '2027-02-24';
    SECTEURS_CFG = ${JSON.stringify([sec('VIS', 'Viscéral', 'CS-VIS', 1)])}; rebuildSecteursDerivations(); CS_TYPES = []; CS_REQUIRED = {}; toast = () => {}; api = async () => ({}); miroirRead = async () => null;
    CSVAC = { semaine: {}, periodes: [{ nom: 'Hiver', debut: '2027-02-20', fin: '2027-03-07' }, { nom: 'Été', debut: '2027-07-03', fin: '2027-09-01' }, { nom: '<i>X</i>', debut: '2027-12-06', fin: '2027-12-12' }] };`);
  const voir = lundi => { w.eval(`currentWeekIdx = getAllWeeks().findIndex(x => x.lundi === '${lundi}'); renderWeek();`);
    const e = w.document.getElementById('weekVac');
    return { t: e.style.display === 'none' ? '' : e.querySelector('b').textContent + ' | ' + e.querySelector('small').textContent,
      j: [...w.document.querySelectorAll('#planTable th.th-day')].map(x => x.classList.contains('vacsc') ? 'V' : '.').join(''),
      m: [...w.document.querySelectorAll('#mjDay .mj-j')].map(x => x.classList.contains('vacsc') ? 'V' : '.').join('') }; };
  console.log('\n═══ Vacances scolaires dans l\'onglet Planning ═══');
  let x = voir('2027-02-22');
  V('semaine entière : nom et rang', x.t === 'Vacances scolaires · Hiver | semaine 1 sur 2' && x.j === 'VVVVVVV' && x.m === 'VVVVV', x);
  V('aujourd\'hui garde sa marque', w.document.querySelector('#planTable th.today.vacsc') !== null);
  x = voir('2027-03-01'); V('deuxième semaine', x.t.endsWith('semaine 2 sur 2'), x);
  x = voir('2027-03-08'); V('semaine suivante : plus rien', x.t === '' && x.j === '.......' && x.m === '.....', x);
  x = voir('2027-02-15'); V('veille des vacances : à partir du samedi, le week-end seul en bleu', x.t.endsWith('à partir du samedi 20/02') && x.j === '.....VV' && x.m === '.....', x);
  x = voir('2027-08-30'); V('reprise en milieu de semaine : seuls les jours de vacances en bleu', x.t === 'Vacances scolaires · Été | jusqu\'au mercredi 1/09' && x.j === 'VVV....' && x.m === 'VVV..', x);
  x = voir('2027-07-12'); V('été : la semaine de reprise ne compte pas dans le total', x.t.endsWith('semaine 2 sur 8'), x);
  x = voir('2027-12-06'); V('une seule semaine, nom affiché tel quel', x.t === 'Vacances scolaires · <i>X</i> | toute la semaine', x);
  w.eval('CSVAC = null'); x = voir('2027-02-22'); V('dates non reçues : rien, et la page s\'affiche', x.t === '' && x.j === '.......', x);
  V('aucune erreur dans la page', !erreurs.length, erreurs);
  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ERREUR', e); process.exit(1); });
