/* ═══ BANC — LES PREMIERS JOURS DE JANVIER DANS LE PLANNING (30/12/2026) ═══
   Vu par le responsable : impossible de voir les 1er, 2 et 3 janvier 2027 sur téléphone. Ces jours sont
   dans le planning 2026 (il finit le dimanche 3), dans un petit mois retiré du menu parce que « déjà
   visible en décembre » : vrai pour la vue semaine de l'ordinateur, faux jour par jour.
   Vraie page planning.html, navigateur simulé, clics sur les vraies flèches. */
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const iso = d => d.toISOString().slice(0, 10);
const NOMS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
/* Une année de planning entière : du premier lundi de janvier au dimanche d'avant le suivant. Garde du jour : G<jour>. */
const debut = y => { const j = new Date(Date.UTC(y, 0, 1)).getUTCDay(); return new Date(Date.UTC(y, 0, 1 + (j === 1 ? 7 : j === 0 ? 1 : 8 - j))); };
function planning(y) {
  const months = [];
  for (let d = debut(y); d < debut(y + 1); d = new Date(+d + 864e5)) {
    const id = iso(d).slice(0, 7); let m = months[months.length - 1];
    if (!m || m.id !== id) months.push(m = { id, label: NOMS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(), year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, days: [], doctors: [{ id: 'ALPHA', initials: 'AL', days: [] }, { id: 'BRAVO', initials: 'BR', days: [] }] });
    const w = d.getUTCDay();
    m.days.push({ date: iso(d), day: d.getUTCDate(), weekday: 'DLMMJVS'[w], dow: w, isWeekend: w % 6 === 0, isFerie: d.getUTCDate() === 1 && d.getUTCMonth() === 0 });
    const pair = d.getUTCDate() % 2; m.doctors[0].days.push(pair ? { status: 'G' } : { status: 'RG' }); m.doctors[1].days.push(pair ? { status: 'RG' } : { status: 'G' });
  }
  return { months };
}
const errs = [];
async function ouvrir(jour, annees, active, tel) {
  const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(String(e.message).split('\n')[0]));
  const dom = new JSDOM(lire('planning.html'), { runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, url: 'https://planningmedic.github.io/planning.html',
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} }); w.fetch = () => new Promise(() => {}); w.HTMLElement.prototype.scrollIntoView = () => {};
      w.innerWidth = tel ? 390 : 1300;
      const D = w.Date, t0 = new D(jour + 'T10:00:00').getTime();
      w.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(t0); } static now() { return t0; } };
      w.eval(lire('partage/session.js')); w.eval(lire('partage/portail.js'));
    } });
  const w = dom.window; await dodo(80);
  const P = {}; annees.forEach(y => { P[y] = planning(y); });
  w.eval(`Object.assign(PLANNING_CACHE, ${JSON.stringify(P)}); ${JSON.stringify(annees)}.forEach(y => { AFF_CACHE[y] = {}; });
    SECTORS_DEF = [{ code: 'VIS', label: 'Viscéral', court: 'Viscéral', icon: 'Activity' }, { code: 'REA', label: 'Réanimation', court: 'Réa', icon: 'HeartPulse' }, { code: 'MAT', label: 'Maternité', court: 'Maternité', icon: 'Baby' }];
    currentYear = ${active}; buildYearSelect(${JSON.stringify(annees)});`);
  await w.eval(`loadYear(${active})`); await dodo(30);
  const g = id => w.document.getElementById(id);
  return { w, g, jour: () => g('mobileDayDate').textContent.toLowerCase(), date: () => w.eval('allDaysFlat[currentDayIdx].date'), menu: () => [...g('monthSelect').options].map(o => o.textContent),
    choisi: () => g('monthSelect').selectedOptions[0].textContent, mois: v => { g('monthSelect').value = v; g('monthSelect').onchange(); },
    suiv: async () => { w.eval('mobileNextDay()'); await dodo(30); }, prec: async () => { w.eval('mobilePrevDay()'); await dodo(30); } };
}
(async () => {
  console.log('\n═══ 1. Téléphone, mercredi 30 décembre 2026 ═══');
  let p = await ouvrir('2026-12-30', [2026, 2027], 2026, true);
  V('ouvre sur aujourd\'hui, menu à 12 mois', p.jour() === '30 décembre' && p.menu().length === 12 && p.choisi() === 'Décembre', [p.jour(), p.menu()]);
  const vus = []; for (let i = 0; i < 4; i++) { await p.suiv(); vus.push(p.date()); }
  V('flèche « suivant » : 31 décembre, puis 1er, 2 et 3 janvier 2027', vus.join() === '2026-12-31,2027-01-01,2027-01-02,2027-01-03', vus);
  V('dimanche 3 : la bonne garde (celle du 3 janvier, pas du 3 décembre), le menu reste sur Décembre', p.jour() === '3 janvier' && /AL/.test(p.g('mobileDayContent').textContent) && p.choisi() === 'Décembre');
  await p.prec(); V('samedi 2 : l\'autre MAR est de garde', p.w.eval(`allDaysFlat[currentDayIdx].month.doctors.find(d => d.days[allDaysFlat[currentDayIdx].dayIdx].status === 'G').initials`) === 'BR');
  await p.suiv(); await p.suiv(); V('après le 3 : lundi 4 janvier, planning 2027', p.date() === '2027-01-04' && p.w.eval('currentYear') === 2027 && p.g('yearSelect').value === '2027', p.date());
  await p.prec(); V('retour en arrière depuis le 4 : dimanche 3', p.date() === '2027-01-03' && p.w.eval('currentYear') === 2026, p.date());
  await p.suiv(); p.w.eval('mobileGoToday()'); await dodo(60);
  V('« Aujourd\'hui » depuis 2027 ramène au 30 décembre 2026', p.date() === '2026-12-30', p.date());
  p.mois('2026-01'); await p.prec(); V('premier jour de la première année publiée : la flèche ne casse rien', p.date() === '2026-01-05');

  console.log('\n═══ 2. Vendredi 1er janvier 2027 ═══');
  p = await ouvrir('2027-01-01', [2026, 2027], 2026, true);
  V('téléphone : ouvre sur le 1er janvier, menu sur Décembre (il affichait Janvier 2026)', p.date() === '2027-01-01' && p.choisi() === 'Décembre', [p.date(), p.choisi()]);
  await p.prec(); V('… « précédent » : 31 décembre', p.date() === '2026-12-31', p.date());
  p = await ouvrir('2027-01-01', [2026, 2027], 2026, false);
  V('ordinateur : la semaine du 28 décembre au 3 janvier, menu sur Décembre 2026', /28 déc.*3 janv/.test(p.g('weekBarLabel').textContent) && p.choisi() === 'Décembre 2026', [p.g('weekBarLabel').textContent, p.choisi()]);
  p.w.eval('stepWeek(1)'); V('… semaine suivante en bout d\'année : rien ne bouge, le menu reste juste', p.w.eval('currentMonthId') === '2026-12' && p.choisi() === 'Décembre 2026');
  p.w.eval('stepWeek(-1)'); V('… semaine précédente : 21 au 27 décembre', /21 déc.*27 déc/.test(p.g('weekBarLabel').textContent), p.g('weekBarLabel').textContent);

  console.log('\n═══ 3. Les autres années : chaque jour reste atteignable ═══');
  for (const y of [2027, 2028, 2029, 2030, 2031, 2032, 2033]) {
    p = await ouvrir(y + '-06-15', [y], y, true);
    const attendu = p.w.eval('DATA.months.reduce((n, m) => n + m.days.length, 0)'), jours = new Set();
    p.mois(y + '-01'); for (let i = 0; i < 380; i++) { jours.add(p.date()); p.w.eval('mobileNextDay()'); }
    p.w.eval('isMobile = false; buildMonthSelect()');
    const sem = new Set(p.w.eval(`[...document.getElementById('monthSelect').options].flatMap(o => getWeeksInMonth(DATA.months.find(m => m.id === o.value)).flatMap(s => s.days.filter(d => d.dayIdx >= 0).map(d => d.date)))`));
    V(`${y} : ${attendu} jours, tous visibles au téléphone et à l'ordinateur`, jours.size === attendu && sem.size === attendu, { tel: jours.size, ordi: sem.size, attendu });
  }
  V('aucune erreur JavaScript', !errs.length, errs.slice(0, 3));
  console.log(`\n  ${ok} ✓  ${ko} ✗`); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC', e.stack); process.exit(1); });
