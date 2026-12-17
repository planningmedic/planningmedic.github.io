/* ═══ BANC — LA LIGNE « POSTABLES » DE LA VUE ANNÉE (17/12/2026) ═══
   Décision du responsable (17/12/2026), maquette validée : tous les MAR voient,
   dans Planning → Année, une seule ligne « Postables » sous les numéros de jours :
   le nombre de MAR postables de chaque jour ouvré (repos de garde et hors
   effectif non comptés), coloré par les seuils de l'onglet SEUILS.
   Source : la clé pose_tp_{Y} de la copie rapide (celle des écrans de pose),
   MOINS les récups « cédables » (cedes) que ces écrans ajoutent — l'effectif réel,
   celui de la heatmap des Contrôles et du PDF des statuts.
   La vraie page planning.html est chargée ; seule la copie rapide est simulée.
   Contre-épreuve : sans la soustraction de cedes, P2 tombe ; sans le chargement
   à la demande (une seule lecture), P8 tombe. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
process.chdir(__dirname);
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 200) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));

function ouvrir(cles) {
  const contenu = fs.readFileSync('../planning.html', 'utf8');
  const vc = new VirtualConsole(); const erreurs = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  const lectures = [];
  const dom = new JSDOM(contenu, { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/planning.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'portail.js'), 'utf8'));
      win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      win.Element.prototype.scrollIntoView = function () {};
      win.scrollTo = () => {};
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = () => true;
  w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
  return { w, erreurs, lectures, installer() {
    w.miroirRead = async keys => { lectures.push(keys.slice()); const data = {}; keys.forEach(k => { if (cles[k]) data[k] = cles[k]; }); return { success: true, data }; };
  } };
}

/* Janvier 2027 : le 1er (vendredi) et le 27 (mercredi) sont fériés. */
function data2027() {
  const fer = new Set(['2027-01-01', '2027-01-27']);
  const days = [];
  for (let d = 1; d <= 31; d++) {
    const ds = '2027-01-' + String(d).padStart(2, '0'), dw = new Date(ds + 'T12:00:00').getDay();
    days.push({ date: ds, day: d, isWeekend: dw === 0 || dw === 6, isFerie: fer.has(ds) });
  }
  return { months: [{ year: 2027, month: 1, days, doctors: [{ id: 'AXE', initials: 'AXE', days: days.map(() => ({ status: '' })) }] }] };
}
const CLE = { success: true, year: 2027, seuils: { alerte: 13, confort: 15 },
  presents: { '2027-01-04': 16, '2027-01-05': 17, '2027-01-06': 14, '2027-01-07': 12, '2027-01-08': 15, '2027-01-27': 16 },
  cedes: { '2027-01-05': 2 } };

(async () => {
  console.log('\n═══ P · la ligne des postables ═══');
  {
    const o = ouvrir({ pose_tp_2027: CLE });
    await dodo(300); o.installer();
    const w = o.w, D = w.document;
    w.eval('DATA = ' + JSON.stringify(data2027()) + '; currentMainView = "annee"; renderAnnee();');
    await dodo(50);
    const c = ds => { const i = data2027().months[0].days.findIndex(x => x.date === ds); return D.querySelectorAll('td.ann-post')[i]; };
    V('P1 la ligne « Postables » est là, sous les numéros de jours', !!D.querySelector('th.ann-post-lbl') && /Postables/.test(D.querySelector('th.ann-post-lbl').textContent)
      && D.querySelectorAll('td.ann-post').length === 31);
    V('P2 le chiffre = effectif réel : les récups cédables sont retirées (17 − 2 = 15)', c('2027-01-05').textContent === '15', c('2027-01-05') && c('2027-01-05').textContent);
    V('P3 16 → vert ; 15 → vert (seuil de confort compris)', c('2027-01-04').classList.contains('ok') && c('2027-01-08').classList.contains('ok') && c('2027-01-05').classList.contains('ok'));
    V('P4 14 → orange', c('2027-01-06').classList.contains('mi') && c('2027-01-06').textContent === '14');
    V('P5 12 → rouge (jour tendu)', c('2027-01-07').classList.contains('ba') && c('2027-01-07').textContent === '12');
    V('P6 week-end et férié : case vide, même si la clé porte un chiffre', c('2027-01-09').textContent === '' && c('2027-01-09').classList.contains('we')
      && c('2027-01-27').textContent === '' && c('2027-01-01').textContent === '');
    c('2027-01-07').click();
    V('P7 toucher un chiffre : la date et le nombre en clair, « jour tendu »', /12 MAR postables, jour tendu/.test(D.getElementById('annPostInfo').textContent), D.getElementById('annPostInfo').textContent);
    w.eval('renderAnnee();'); await dodo(30);
    V('P8 une seule lecture de la copie rapide (années 2027 et 2028), pas une par affichage',
      o.lectures.length === 1 && o.lectures[0].join() === 'pose_tp_2027,pose_tp_2028', o.lectures);
    V('P9 aucune erreur JavaScript', o.erreurs.length === 0, o.erreurs.slice(0, 2));
  }
  {
    const o = ouvrir({});
    await dodo(300); o.installer();
    const w = o.w, D = w.document;
    w.eval('DATA = ' + JSON.stringify(data2027()) + '; currentMainView = "annee"; renderAnnee();');
    await dodo(50);
    V('P10 pas de clé (copie rapide vide) : pas de ligne, le tableau des MAR s\'affiche quand même',
      !D.querySelector('th.ann-post-lbl') && D.querySelectorAll('td.ann-cell').length === 31 && o.erreurs.length === 0, o.erreurs.slice(0, 2));
  }
  {
    const o = ouvrir({ pose_tp_2027: { success: true, ferme: true, year: 2027 } });
    await dodo(300); o.installer();
    const w = o.w, D = w.document;
    w.eval('DATA = ' + JSON.stringify(data2027()) + '; currentMainView = "annee"; renderAnnee();');
    await dodo(50);
    V('P11 clé « fermée » : pas de ligne', !D.querySelector('th.ann-post-lbl') && o.erreurs.length === 0);
  }
  console.log('\n═══ S · source ═══');
  {
    const pg = fs.readFileSync('../planning.html', 'utf8');
    V('S1 aucun seuil en dur pour colorer : la ligne lit les seuils de la clé', /n>=S\.confort\?'ok':\(n>=S\.alerte\?'mi':'ba'\)/.test(pg));
    V('S2 chargée à l\'ouverture de la vue Année seulement (rien au démarrage de la page)', !/annPostCharger\(/.test(pg.slice(0, pg.indexOf('function renderAnnee'))
      .replace(/async function annPostCharger\(/, '')));
  }
  console.log(`\n${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
