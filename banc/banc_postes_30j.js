/* ═══ BANC — POSTES AFFICHÉS 30 JOURS À L'AVANCE (16/12/2026) ═══
   Au-delà de 30 jours, le planning des MAR (planning.html) n'affiche plus les postes
   (secteur de bloc, réa, volant, aide, interne) : gardes, 18 h, absences et
   consultations restent visibles. Ce banc exécute les VRAIES fonctions de la page :
     P1. le masquage d'une copie du planning (_masquerPostesLointains) ;
     P2. le câblage : chaque DATA affiché passe par le masque, le cache et la copie
         de session gardent les données entières ;
     P3. les aides sans nom et l'interne, cachés au-delà de l'horizon.
   CONTRE-ÉPREUVE : la page d'avant (sans masque) laisse le poste d'un jour lointain. */
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { extraireFonction } = require('./stubs');

let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const PAGE = path.join(__dirname, '..', 'planning.html');

function monter(fichier) {
  const ctx = vm.createContext({ Object, Array, String, Date, JSON });
  ['todayStr', '_plusDays'].forEach(n => vm.runInContext(extraireFonction(fichier, n), ctx));
  const src = fs.readFileSync(fichier, 'utf8');
  const m = src.match(/const HORIZON_POSTES_JOURS = \d+;/);
  if (m) vm.runInContext(m[0].replace('const ', 'var '), ctx);
  ['_datePosteMasquee', '_datePosteVisible', '_sansPostes', '_masquerPostesLointains'].forEach(n => {
    try { vm.runInContext(extraireFonction(fichier, n), ctx); } catch (e) {}
  });
  return ctx;
}

const ctx = monter(PAGE);
const auj = ctx.todayStr();
const j = n => ctx._plusDays(auj, n);
const plan = { notes: {}, months: [{ id: 'm', days: [{ date: j(10) }, { date: j(30) }, { date: j(31) }, { date: j(60) }, { date: j(61) }],
  doctors: [
    { id: 'A', initials: 'AA', days: [
      { morning: 'VIS', afternoon: 'VIS' },
      { morning: 'END', afternoon: 'CS-END', lib: true },
      { morning: 'END', afternoon: 'CS-END', lib: true },
      { status: 'G', morning: 'REA', afternoon: 'REA' },
      { morning: 'END+CS-PED', afternoon: 'END' } ] },
    { id: 'B', initials: 'BB', days: [
      { status: 'V' }, { status: 'TP' }, { status: 'V' }, { morning: 'CS-ORL', afternoon: 'ORL' }, { status: '18', morning: 'VOLANT', afternoon: 'VOLANT' } ] },
  ] }] };
const brut = JSON.stringify(plan);

console.log('\n═══ P1. Le masque ═══');
V('la fonction de masque existe dans la page', typeof ctx._masquerPostesLointains === 'function');
const vu = ctx._masquerPostesLointains(plan);
const A = vu.months[0].doctors[0].days, B = vu.months[0].doctors[1].days;
V('à 10 jours : le poste reste affiché', A[0].morning === 'VIS' && A[0].afternoon === 'VIS' && !A[0].masque, A[0]);
V('à 30 jours pile : le poste reste affiché', A[1].morning === 'END' && A[1].afternoon === 'CS-END' && !A[1].masque, A[1]);
V('à 31 jours : le bloc est caché, la consultation (et son « lib. ») restent', A[2].morning === '' && A[2].afternoon === 'CS-END' && A[2].lib === true && A[2].masque === true, A[2]);
V('au-delà : la garde reste visible, le poste du jour disparaît', A[3].status === 'G' && A[3].morning === '' && A[3].afternoon === '', A[3]);
V('double poste « endos + consultation de pédiatrie » : seule la consultation reste', A[4].morning === 'CS-PED' && A[4].afternoon === '', A[4]);
V('consultation d\'ORL le matin, bloc l\'après-midi : la consultation reste', B[3].morning === 'CS-ORL' && B[3].afternoon === '', B[3]);
V('18 h et volant au-delà : le 18 h reste, le volant disparaît', B[4].status === '18' && B[4].morning === '' && B[4].afternoon === '', B[4]);
V('les absences ne bougent pas', B[0].status === 'V' && B[2].status === 'V' && B[1].status === 'TP');
V('le planning d\'origine n\'est pas modifié (cache et copie de session entiers)', JSON.stringify(plan) === brut);
V('la date d\'affichage annoncée = le jour moins 30 jours', ctx._datePosteVisible(j(45)) === j(15));
V('un planning vide ou absent passe sans erreur', ctx._masquerPostesLointains(null) === null && ctx._masquerPostesLointains({}).months === undefined);

console.log('\n═══ P2. Le câblage dans la page ═══');
const src = fs.readFileSync(PAGE, 'utf8');
const affect = (src.match(/\bDATA\s*=\s*[^=;][^;]*;/g) || []).filter(x => !/^DATA\s*=\s*null/.test(x));
V('chaque planning affiché (DATA = …) passe par le masque', affect.length >= 3 && affect.every(x => /_masquerPostesLointains\(/.test(x)), affect);
V('le cache garde les données entières (jamais la copie masquée)', !/PLANNING_CACHE\[[^\]]+\]\s*=\s*DATA\b/.test(src));
V('la copie de session garde les données entières', !/_ssPlanWrite\([^)]*\bDATA\b/.test(src));
V('l\'aide sans nom est cachée au-delà de l\'horizon', /function _aidesDuJour\(ds, demi\)\{ if \(_datePosteMasquee\(ds\)\) return \[\];/.test(src));
V('l\'interne en réa est caché au-delà de l\'horizon (semaine et jour)', (src.match(/_datePosteMasquee\([^)]*\)\?\[\]:\(_notesDuJour\([^)]*\)\.int\|\|\[\]\)/g) || []).length === 2);
V('la journée dit quand les postes apparaîtront et la case affiche « À venir »',
  /Les postes de ce jour s’afficheront à partir du/.test(src) && /loinJ\?'À venir':'—'/.test(src));

console.log('\n═══ Contre-épreuve : la page d\'avant ═══');
{
  const tmp = path.join(require('os').tmpdir(), 'planning_avant.html');
  fs.writeFileSync(tmp, src.replace(/function _masquerPostesLointains\(/, 'function _ancien_('));
  const c0 = monter(tmp);
  const sans = typeof c0._masquerPostesLointains === 'function' ? c0._masquerPostesLointains(plan) : plan;
  V('sans masque, le poste à 31 jours reste affiché (ce que voyaient les MAR)', sans.months[0].doctors[0].days[2].morning === 'END');
}

console.log(`\n${ok} OK · ${ko} en échec`);
process.exit(ko ? 1 : 0);
