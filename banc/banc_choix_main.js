/* ═══ BANC — CHOIX À LA MAIN DES CONSULTATIONS (12/12/2026) ═══
   Décision du responsable : sur la page des secteurs (et dans l'onglet Consultations du comité),
   on touche les initiales proposées et on choisit soi-même le MAR. Pour que ce ne soit pas
   « n'importe qui », la liste ne contient que les MAR DU SECTEUR ce demi-jour : placés dans le
   secteur ; case vide → secteur du mois ; retiré par le comité (« VOLANT » dans la case) → toujours
   de son secteur du mois ; un volant du mois n'est d'aucun secteur. Le comité n'a pas à placer à
   l'avance : l'affectation du mois suffit. Le calcul garde le choix et refait le reste autour.
   Accès depuis l'accueil : 2e choix de la tuile « Mes consultations », réservé (clé `consultsect`)
   le temps du test.
   [1] le calcul (partage/pilotage_consult.js), chaque règle prouvée par un cas qui la viole ;
   [2] la page consultations.html dans un navigateur simulé : liste, choix, recalcul, envoi ;
   [3] l'onglet du comité (admin.html) : même calcul, même liste ;
   [4] l'accueil : le 2e choix n'apparaît qu'avec la clé, sinon la tuile ouvre « Mes consultations ».
   Ce que le banc ne prouve PAS : l'aspect à l'écran du téléphone (vérifié à l'œil sur captures). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const PC = require('../partage/pilotage_consult.js');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
let LUN = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 21 - ((d.getDay() + 6) % 7)); return iso(d); })();
while (Number(LUN.slice(5, 7)) === 12 || (Number(LUN.slice(5, 7)) === 1 && Number(LUN.slice(8)) < 12)) LUN = plus(LUN, 7);
const MAR_ = plus(LUN, 1), MER = plus(LUN, 2), JEU = plus(LUN, 3), VEN = plus(LUN, 4), LUN2 = plus(LUN, 7);

/* Un service fictif. Secteur du mois de chacun, et les cases qui s'en écartent.
   Mardi après-midi (2 salles d'ORL avec du lib) :
     ABEL  ORL, placé ORL                     → dans la liste
     CDRIC volant du mois, placé ORL ce jour  → dans la liste (placé dans le secteur)
     EFREM ORL, tient la consultation (CS-ORL) → dans la liste (titulaire)
     GHISL ORL, « VOLANT » dans la case        → dans la liste (retiré de l'ORL par le comité)
     IJOEL volant du mois, case vide           → hors liste : volant
     KLARA ORL du mois, placée en viscéral     → hors liste : placée ailleurs
     MNEMO viscéral, en vacances               → hors liste : absent
     ZUMBA hors groupement libéral             → jamais montré */
const MOIS = { ABEL: 'ORL', CDRIC: 'VOLANT', EFREM: 'ORL', GHISL: 'ORL', IJOEL: 'VOLANT', KLARA: 'ORL', MNEMO: 'VIS', ZUMBA: 'VIS' };
const INI = { ABEL: 'AB', CDRIC: 'CD', EFREM: 'EF', GHISL: 'GH', IJOEL: 'IJ', KLARA: 'KL', MNEMO: 'MN', ZUMBA: 'ZU' };
const CASES = {
  [MAR_]: { CDRIC: ['ORL', 'ORL'], EFREM: ['ORL', 'CS-ORL'], GHISL: ['ORL', 'VOLANT'], IJOEL: ['', ''], KLARA: ['VIS', 'VIS'], MNEMO: ['', '', 'V'] },
  [MER]: { EFREM: ['', '', 'V'], GHISL: ['ORT', 'ORT'] },
  [JEU]: { CDRIC: ['ORL', 'ORL'], GHISL: ['', '', 'V'] },
  [VEN]: { CDRIC: ['VIS', 'VIS'], EFREM: ['', '', 'V'] },
  [LUN2]: { EFREM: ['', '', 'V'], ABEL: ['VIS', 'VIS'] },
};
const IDS = Object.keys(MOIS), GRP = Object.fromEntries(IDS.filter(id => id !== 'ZUMBA').map(id => [id, true]));
const LIGNES = [
  { consult: MAR_, per: 'pm', salle: '2', secteur: 'ORL', bloc: JEU, nb: 1 },
  { consult: MAR_, per: 'pm', salle: '2', secteur: 'ORL', bloc: VEN, nb: 2 },
  { consult: MAR_, per: 'pm', salle: '3', secteur: 'ORL', bloc: MER, nb: 2 },
  { consult: JEU, per: 'am', salle: '1', secteur: 'ORL', bloc: LUN2, nb: 1 },
];
const JOURS = {};
for (let k = -7; k < 28; k++) {
  const d = plus(LUN, k), w = new Date(d + 'T12:00:00').getDay(), we = w === 0 || w === 6, c = {};
  IDS.forEach(id => { const x = CASES[d] && CASES[d][id]; c[id] = we ? ['', '', ''] : x ? [x[0], x[1], x[2] || ''] : [MOIS[id], MOIS[id], '']; });
  JOURS[d] = { we, ferie: false, c };
}
const L = {
  mars: IDS.map(id => ({ id, init: INI[id] })),
  cellule: (d, id) => { const c = JOURS[d] && JOURS[d].c[id]; return c ? { am: c[0], pm: c[1], status: c[2] } : null; },
  jour: d => JOURS[d] ? { we: JOURS[d].we, ferie: false } : null,
  actif: () => true, css: () => [],
  baseAff: (d, id) => MOIS[id],
  joursTrimestre: cle => Object.keys(JOURS).filter(d => d.slice(0, 4) + '-T' + (Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1) === cle),
  modifiable: () => true,
};
const calc = forces => PC.calculerPilotage({ lignes: LIGNES, aujourdhui: iso(new Date()), lecture: L, groupement: GRP, rangs: {}, choisies: {}, propre: {}, forces });
const ligne = (R, d, per, salle) => R.lignes.find(l => l.date === d && l.per === per && l.salle === salle);

/* ── 1. LE CALCUL ─────────────────────────────────────────────────────── */
console.log('\n[1] Calcul : la liste du secteur, le choix gardé, le reste refait autour');
const R0 = calc({}), RS = calc(undefined);
{
  V('sans choix à la main : exactement la même proposition qu\'avant (forces absentes ou vides)',
    JSON.stringify(R0.lignes.map(l => [l.salle, l.propose, l.couv])) === JSON.stringify(RS.lignes.map(l => [l.salle, l.propose, l.couv])));
  const l2 = ligne(R0, MAR_, 'pm', '2'), ids = l2.choix.map(c => c.id).sort();
  V('liste du mardi : AB (placé ORL), CD (volant du mois placé ORL), EF (tient la consultation), GH (retiré de l\'ORL)',
    JSON.stringify(ids) === '["ABEL","CDRIC","EFREM","GHISL"]', ids);
  const ex = Object.fromEntries(l2.exclus.map(e => [e.id, e.pourquoi]));
  V('hors liste, avec le motif : IJ volant, KL placée en viscéral, MN absent', /volant/.test(ex.IJOEL) && /placé en viscéral/.test(ex.KLARA) && /absent/.test(ex.MNEMO), ex);
  V('un MAR hors groupement libéral n\'apparaît nulle part', !ids.includes('ZUMBA') && !('ZUMBA' in ex));
  V('chaque MAR de la liste vient avec ce qu\'il couvre (CD 3/3, EF 1/3 : absent le vendredi)',
    l2.choix.find(c => c.id === 'CDRIC').couv === 3 && l2.choix.find(c => c.id === 'EFREM').couv === 1 && l2.choix.find(c => c.id === 'EFREM').manque[0] === VEN);
  V('le comité n\'a rien à placer : le jeudi, KL (case vide, ORL du mois) est dans la liste', ligne(R0, JEU, 'am', '1').choix.some(c => c.id === 'KLARA'));
  V('proposition du calcul seul : AB en salle 2', l2.propose === 'ABEL' && !l2.force);
}
{
  const R = calc({ [MAR_ + '|pm|2']: 'CDRIC' }), l2 = ligne(R, MAR_, 'pm', '2'), l3 = ligne(R, MAR_, 'pm', '3');
  V('choix gardé : CD en salle 2, marqué « choisi à la main »', l2.propose === 'CDRIC' && l2.force && /^Choisi à la main\./.test(l2.raison) && l2.change, l2);
  V('… EF rend la consultation (remplacé), comme pour une proposition', l2.remplace && l2.remplace.type === 'mar' && l2.remplace.id === 'EFREM');
  V('… le reste est refait autour : AB, libéré, passe en salle 3', l3.propose === 'ABEL' && !l3.force, l3.propose);
}
{
  const R = calc({ [MAR_ + '|pm|2']: 'EFREM' }), l2 = ligne(R, MAR_, 'pm', '2');
  V('choisir celui qui tient déjà la consultation : il la garde, rien à poser pour cette salle', l2.propose === 'EFREM' && l2.force && !l2.change);
}
{
  const R = calc({ [MAR_ + '|pm|2']: 'MNEMO' }), l2 = ligne(R, MAR_, 'pm', '2');
  V('contre-preuve : un choix impossible (MN absent) est ignoré, la ligne le dit', !l2.force && l2.forceRefus && l2.propose === 'ABEL' && /n'est pas possible ici/.test(l2.raison), l2.raison);
}
{
  const R = calc({ [MAR_ + '|pm|2']: 'CDRIC', [MAR_ + '|pm|3']: 'CDRIC' });
  V('contre-preuve : le même MAR choisi pour deux salles de la même demi-journée → la seconde est ignorée',
    ligne(R, MAR_, 'pm', '2').propose === 'CDRIC' && ligne(R, MAR_, 'pm', '3').propose !== 'CDRIC' && ligne(R, MAR_, 'pm', '3').forceRefus);
}
{
  const R = calc({ [MAR_ + '|pm|2']: 'EFREM' });
  V('un choix qui laisse des patients à appeler : « qui peut venir » est refait pour lui', ligne(R, MAR_, 'pm', '2').aVoir.length === 1 && ligne(R, MAR_, 'pm', '2').aVoir[0].bloc === VEN);
}

/* ── 2. LA PAGE DES SECTEURS ──────────────────────────────────────────── */
console.log('\n[2] Page : consultations.html');
(async () => {
  const P = lire('consultations.html');
  V('la page passe les choix au calcul et garde la proposition seule pour comparer', /forces: f/.test(P) && /RES0 = calc\(\{\}\)/.test(P));
  const reponse = {
    success: true, aujourdhui: iso(new Date()), jours: JOURS, init: INI, aff: {}, notes: {}, poses: [],
    modifiables: { [Number(MAR_.slice(0, 4))]: true, [Number(MAR_.slice(0, 4)) - 1]: true },
    mars: IDS.map(id => ({ id, actif: true })),
    pilotage: { lignes: LIGNES, groupement: GRP, rangs: {}, choisies: {}, propre: {}, importe: iso(new Date()) + 'T09:00' },
  };
  // Le secteur du mois passe par la lecture de la page (aff[année][MAR][mois]).
  const anDe = d => { const y = Number(d.slice(0, 4)), w = new Date(y, 0, 1).getDay(), off = w === 1 ? 7 : w === 0 ? 1 : 8 - w; return new Date(d + 'T12:00:00') < new Date(y, 0, 1 + off, 12) ? y - 1 : y; };
  [...new Set(Object.keys(JOURS).map(anDe))].forEach(y => { reponse.aff[y] = Object.fromEntries(IDS.map(id => [id, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, MOIS[id]]))])); reponse.modifiables[y] = true; });
  const vc = new VirtualConsole(), erreurs = [], envois = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  const dom = new JSDOM(P, { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/consultations.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.eval(lire('partage/pilotage_consult.js'));
      win.localStorage.setItem('pmConsultSecteurs', JSON.stringify({ code: 'SECTEURS', ini: 'AL', sec: 'ORL' }));
      win.fetch = async (url, opt) => {
        const p = JSON.parse((opt && opt.body) || '{}'); envois.push(p);
        if (p.action === 'getConsultSecteur') return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(reponse)) };
        if (p.action === 'poserConsultSecteur') return { ok: true, status: 200, json: async () => ({ success: true, faites: 3, refus: [], poses: [] }) };
        return { ok: true, status: 200, json: async () => ({ success: false }) };
      };
    } });
  const w = dom.window, d = w.document, attendre = ms => new Promise(r => setTimeout(r, ms || 60));
  await attendre(300);
  const corps = d.getElementById('corps');
  V('page ouverte sur l\'ORL (secteur mémorisé)', d.getElementById('main').style.display === '' && corps.querySelectorAll('.pc-t tbody tr').length > 0);
  V('téléphone : une carte par consultation, en plus du tableau du PC', corps.querySelectorAll('.cm').length === corps.querySelectorAll('.pc-t tbody tr:not(.pc-jour)').length && corps.querySelectorAll('.cm').length === 3);
  const k2 = MAR_ + '|pm|2';
  V('les initiales proposées se touchent (tableau et carte)', corps.querySelectorAll('[data-chg="' + k2 + '"]').length === 2);
  corps.querySelector('.pc-t [data-chg="' + k2 + '"]').click(); await attendre(30);
  const fe = d.querySelector('.fond-choix');
  const opts = fe ? [...fe.querySelectorAll('.opt[data-id]')].map(b => b.dataset.id).sort() : [];
  V('la fenêtre de choix ne propose que les MAR du secteur ce jour-là', JSON.stringify(opts) === '["ABEL","CDRIC","EFREM","GHISL"]', opts);
  V('… et dit pourquoi les autres n\'y sont pas (volant, placé en viscéral, absent)', fe && /IJ — volant/.test(fe.textContent) && /KL — placé en viscéral/.test(fe.textContent) && /MN — absent/.test(fe.textContent));
  V('… AB coché d\'office, marqué « proposé par le calcul »', fe.querySelector('.opt.sel').dataset.id === 'ABEL' && /proposé par le calcul/.test(fe.querySelector('.opt.sel').textContent));
  fe.querySelector('.opt[data-id="CDRIC"]').click(); await attendre(10);
  V('toucher CD : « Choisir CD »', /Choisir CD/.test(d.querySelector('.fond-choix [data-a=oui]').textContent));
  d.querySelector('.fond-choix [data-a=oui]').click(); await attendre(60);
  const tr2 = [...corps.querySelectorAll('.pc-t tbody tr')].find(t => t.querySelector('[data-chg="' + k2 + '"]'));
  V('la ligne montre CD en violet, « choix manuel », et ce que proposait le calcul', !d.querySelector('.fond-choix') && tr2.querySelector('.pc-ini.main').textContent === 'CD'
    && /choix manuel/.test(tr2.textContent) && /le calcul proposait AB/.test(tr2.textContent), tr2 && tr2.textContent);
  V('« Revenir aux propositions » apparaît', d.getElementById('btnRaz').style.display === '');
  d.getElementById('btnApp').click(); await attendre(20);
  V('confirmation : le choix à la main est compté', /1 choisi à la main/.test(d.body.textContent));
  d.getElementById('oui').click(); await attendre(250);
  const env = envois.filter(e => e.action === 'poserConsultSecteur').pop();
  const l2 = env && env.lignes.find(x => x.date === MAR_ && x.salle === '2'), l3 = env && env.lignes.find(x => x.date === MAR_ && x.salle === '3');
  V('envoi : CD en salle 2 (EF remplacé), AB en salle 3 — le serveur revérifie comme avant',
    l2 && l2.propose === 'CDRIC' && l2.remplace && l2.remplace.id === 'EFREM' && l3 && l3.propose === 'ABEL', env && env.lignes);
  V('après la pose : les choix sont effacés (plus de bouton « Revenir »)', d.getElementById('btnRaz').style.display === 'none');
  // Revenir à la proposition
  corps.querySelector('.pc-t [data-chg="' + k2 + '"]').click(); await attendre(20);
  d.querySelector('.fond-choix .opt[data-id="GHISL"]').click(); await attendre(10);
  d.querySelector('.fond-choix [data-a=oui]').click(); await attendre(60);
  V('choisir GH (retiré de l\'ORL) est possible', [...corps.querySelectorAll('.pc-t .pc-ini.main')].some(e => e.textContent === 'GH'));
  d.getElementById('btnRaz').click(); await attendre(60);
  V('« Revenir aux propositions » : la proposition du calcul revient', !corps.querySelector('.pc-t .pc-ini.main') && d.getElementById('btnRaz').style.display === 'none');
  V('le choix à la main est expliqué dans « Comment la proposition est choisie »', /Vous pouvez choisir vous-même/.test(corps.textContent));
  V('aucune erreur de script', !erreurs.length, erreurs.slice(0, 3));

  /* ── 3. L'ONGLET DU COMITÉ ──────────────────────────────────────────── */
  console.log('\n[3] Admin : onglet Consultations');
  const A = lire('admin.html');
  V('même calcul, choix passés (forces) et proposition seule gardée pour comparer', /forces: f \}\)/.test(A) && /_pc\.res0 = calc\(\{\}\)/.test(A));
  V('la fenêtre de choix lit la liste du calcul (l.choix) et ses motifs (l.exclus)', /function _pcChoix\(gi\)/.test(A) && /l\.choix\.slice\(\)/.test(A) && /l\.exclus\.map/.test(A));
  V('après application, les choix sont effacés', /_pc\.forces = \{\};\n    _pcCalculer\(\);/.test(A));

  /* ── 4. L'ACCUEIL ───────────────────────────────────────────────────── */
  console.log('\n[4] Accueil : la tuile « Mes consultations »');
  const I = lire('index.html');
  const src = I.slice(I.indexOf("{ key:'consult'"), I.indexOf('] },', I.indexOf("{ key:'consult'")) + 4);
  const fonc = I.match(/function _splitVisible\(t\)\{[^\n]+\}/)[0];
  const essai = tuiles => vm.runInNewContext('var MY_TUILES = ' + JSON.stringify(tuiles) + ';' + fonc + ';var t = ' + src.replace(/,\s*$/, '') + ';_splitVisible(t)');
  V('sans la clé : un seul choix, « Mes consultations » (la tuile ouvre la page comme avant)', JSON.stringify(essai([]).map(h => h.href)) === '["absences.html"]');
  V('avec la clé `consultsect` : « Organiser mon secteur » s\'ajoute (consultations.html)', JSON.stringify(essai(['consultsect']).map(h => h.href)) === '["absences.html","consultations.html"]');
  V('un seul choix restant → lien direct, pas de feuille du bas', /if \(t\.ready && sp && sp\.length === 1\) return '<a class="tile'/.test(I));
  V('la feuille du bas ne montre que les choix permis', /_splitVisible\(t\)\.map\(h =>/.test(I));
  V('l\'icône du 2e choix existe dans le paquet local', /"clipboard-list":\[/.test(lire('assets/vendor/lucide-icons.js')));

  console.log(`\n${ok} ✓   ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
