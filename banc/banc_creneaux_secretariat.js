/* ═══ BANC — CRÉNEAUX SECRÉTARIAT (07/10/2026) ═══
   Circuit : le patient libéral donne sa date d'intervention et son secteur,
   l'outil propose les consultations qui conviennent.
   [1] la logique pure (partage/creneaux_secretariat.js), règle par règle,
       chaque règle prouvée par un cas qui la viole ;
   [2] la page de démonstration (demo-secretariat.html) dans un navigateur
       simulé : aucun appel réseau, aucun chiffre libéral, les trois exemples
       donnent ce qu'ils annoncent, le clic sur un créneau affiche le rappel.

   Ce que le banc ne prouve PAS : que les vraies données du service (secteur
   d'affectation, rang) arriveront sous cette forme — c'est l'étape suivante,
   côté serveur. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');

let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const racine = (...p) => path.join(__dirname, '..', ...p);
const C = require(racine('partage/creneaux_secretariat.js'));

/* ── 1. LOGIQUE ─────────────────────────────────────────────────────────── */
console.log('\n[1] Logique : les cinq conditions et l\'ordre');
const J = ['2026-10-12','2026-10-13','2026-10-14','2026-10-15','2026-10-16',
           '2026-10-19','2026-10-20','2026-10-21','2026-10-22','2026-10-23'];
const OP = '2026-10-21';
const base = () => ({
  aujourdhui: '2026-10-12', jours: J.slice(),
  consultations: [
    { date: '2026-10-13', per: 'am', cs: 'CS-END', mar: 'A' },
    { date: '2026-10-14', per: 'pm', cs: 'CS-END', mar: 'A' },
    { date: '2026-10-13', per: 'pm', cs: 'CS-END', mar: 'B' },
    { date: '2026-10-15', per: 'am', cs: 'CS-END', mar: 'V' },   // autre secteur
    { date: '2026-10-16', per: 'pm', cs: 'CS-POLY', mar: 'P' },  // polyvalent, libéral
    { date: '2026-10-16', per: 'am', cs: 'CS-VIS', mar: 'A' },   // mauvais type
  ],
  absences: {}, groupement: { A: true, B: true, V: true, P: true },
  secteurDe: { A: 'END', B: 'END', V: 'VIS', P: 'ORT' }, rang: { A: 2, B: 1, V: 3, P: 4 },
});
const ids = l => l.map(x => x.mar).join(',');
let r = C.proposer(OP, 'END', base());
V('cas nominal : les médecins du secteur, rang 1 en tête', ids(r.enSecteur) === 'B,A', r);
V('les autres secteurs sont séparés, dans l\'ordre des rangs', ids(r.autresSecteurs) === 'V,P', r);
V('une consultation d\'un autre type (viscéral) n\'est pas proposée pour l\'endoscopie',
  r.enSecteur.find(x => x.mar === 'A').creneaux.every(c => c.cs === 'CS-END'));
V('la consultation polyvalente d\'un libéral est proposée', r.autresSecteurs.some(x => x.mar === 'P' && x.creneaux[0].cs === 'CS-POLY'));
V('les créneaux d\'un médecin sont rangés du plus tôt au plus tard',
  r.enSecteur.find(x => x.mar === 'A').creneaux.map(c => c.date).join() === '2026-10-13,2026-10-14');

let c = base(); c.absences = { B: ['2026-10-21'] };
V('absent le jour de l\'intervention → écarté', ids(C.proposer(OP, 'END', c).enSecteur) === 'A');
c = base(); c.absences = { A: [{ d: '2026-10-13' }] };
V('absent le jour de la consultation → ce créneau seul est écarté (forme {d} admise)',
  C.proposer(OP, 'END', c).enSecteur.find(x => x.mar === 'A').creneaux.map(x => x.date).join() === '2026-10-14');
c = base(); delete c.groupement.B;
V('hors groupement libéral → écarté', ids(C.proposer(OP, 'END', c).enSecteur) === 'A');
c = base(); c.consultations.push({ date: OP, per: 'am', cs: 'CS-END', mar: 'B' }, { date: '2026-10-22', per: 'am', cs: 'CS-END', mar: 'B' });
V('une consultation le jour même ou après l\'intervention n\'est pas proposée',
  C.proposer(OP, 'END', c).enSecteur.find(x => x.mar === 'B').creneaux.every(x => x.date < OP));
c = base(); c.aujourdhui = '2026-10-14';
V('une consultation déjà passée n\'est pas proposée',
  C.proposer(OP, 'END', c).enSecteur.every(x => x.creneaux.every(y => y.date >= '2026-10-14')));
c = base(); c.rang = {};
V('sans rang, l\'ordre reste stable (alphabétique)', ids(C.proposer(OP, 'END', c).enSecteur) === 'A,B');
c = base(); c.absences = { A: [OP], B: [OP] };
r = C.proposer(OP, 'END', c);
V('toute l\'équipe du secteur absente → seuls les autres secteurs restent', r.enSecteur.length === 0 && ids(r.autresSecteurs) === 'V,P', r);
r = C.proposer('2026-11-30', 'END', base());
V('intervention hors de la fenêtre connue → refus motivé, jamais « disponible »',
  r.erreur === 'hors_horizon' && r.dernier === '2026-10-23' && !r.enSecteur, r);
/* Délai médico-légal (07/10/2026) : au moins 48 h, au plus 1 mois avant. */
const B = C.bornes(OP);
V('bornes : au plus tard l\'avant-veille, au plus tôt un mois avant',
  B.auPlusTard === '2026-10-19' && B.auPlusTot === '2026-09-21', B);
V('1 mois avant un 31 mars = dernier jour de février (pas de 3 mars)', C.bornes('2027-03-31').auPlusTot === '2027-02-28');
V('1 mois avant un 15 janvier = 15 décembre de l\'année précédente', C.bornes('2027-01-15').auPlusTot === '2026-12-15');
c = base(); c.consultations.push({ date: '2026-10-20', per: 'am', cs: 'CS-END', mar: 'B' });
V('consultation la veille (moins de 48 h) → écartée',
  C.proposer(OP, 'END', c).enSecteur.find(x => x.mar === 'B').creneaux.every(x => x.date !== '2026-10-20'));
c = base(); c.consultations.push({ date: '2026-10-19', per: 'pm', cs: 'CS-END', mar: 'B' });
V('consultation l\'avant-veille (48 h) → acceptée',
  C.proposer(OP, 'END', c).enSecteur.find(x => x.mar === 'B').creneaux.some(x => x.date === '2026-10-19'));
const LOIN = '2026-11-16';
c = base(); c.aujourdhui = '2026-10-12'; c.jours = J.concat(['2026-11-16']);
c.consultations = [{ date: '2026-10-15', per: 'am', cs: 'CS-END', mar: 'A' },
                   { date: '2026-10-16', per: 'am', cs: 'CS-END', mar: 'A' },
                   { date: '2026-10-19', per: 'am', cs: 'CS-END', mar: 'B' }];
r = C.proposer(LOIN, 'END', c);
V('consultation plus d\'un mois avant → écartée ; pile un mois avant → acceptée',
  C.bornes(LOIN).auPlusTot === '2026-10-16' &&
  r.enSecteur.find(x => x.mar === 'A').creneaux.map(y => y.date).join() === '2026-10-16' &&
  r.enSecteur.find(x => x.mar === 'B').creneaux.map(y => y.date).join() === '2026-10-19', r);
c = base(); c.consultations.push({ date: '2026-10-16', per: 'am', cs: 'CS-END', mar: 'B' });
r = C.proposer(LOIN, 'END', Object.assign(c, { jours: J.concat([LOIN]) }));
V('… le 16/10 (pile un mois avant le 16/11) est bien dans la fenêtre',
  r.enSecteur.some(x => x.creneaux.some(y => y.date === '2026-10-16')), r);
c = base(); c.aujourdhui = '2026-10-20';
r = C.proposer(OP, 'END', c);
V('intervention dans moins de 48 h → refus « délai trop court »', r.erreur === 'delai_court', r);
c = base(); c.aujourdhui = '2026-10-19'; c.consultations.push({ date: '2026-10-19', per: 'pm', cs: 'CS-END', mar: 'A' });
r = C.proposer(OP, 'END', c);
V('à 48 h pile, la consultation du jour même reste possible', !r.erreur && r.enSecteur.length === 1, r);
V('date mal formée → refus', C.proposer('21/10/2026', 'END', base()).erreur === 'format');
V('secteur inconnu → refus', C.proposer(OP, 'XYZ', base()).erreur === 'secteur');
V('la sortie ne contient aucun rang ni chiffre libéral',
  !/rang|marge|%/.test(JSON.stringify(C.proposer(OP, 'END', base()))));

/* (10/12/2026) Secteur DU JOUR plutôt que secteur habituel, et 3 recommandés. */
console.log('\n[1 bis] Secteur du jour, recommandés, vue par date');
const PL = { A: { [OP]: 'VIS' }, V: { [OP]: 'END', '2026-10-15': 'END' }, B: { [OP]: ['END', 'VIS'] } };
c = base(); c.secteurLe = (m, d) => (PL[m] && PL[m][d]) || c.secteurDe[m];
r = C.proposer(OP, 'END', c);
V('placé ailleurs le jour du bloc (A, affecté END, en VIS le 21) → passe dans les autres', ids(r.enSecteur).indexOf('A') < 0 && ids(r.autresSecteurs).indexOf('A') > -1, r);
V('placé dans le secteur le jour du bloc (V, affecté VIS, en END le 21) → passe en tête de liste', ids(r.enSecteur) === 'B,V', r);
V('deux secteurs le même jour (B : END + VIS) → compte comme dans le secteur', r.enSecteur.some(x => x.mar === 'B') && r.enSecteur.find(x => x.mar === 'B').secteurBloc.join() === 'END,VIS', r);
V('créneau du jour où le médecin est aussi dans le secteur → marqué', r.enSecteur.find(x => x.mar === 'V').creneaux[0].secteurConsult === true, r);
c = base(); c.secteurLe = () => '';
r = C.proposer(OP, 'END', c);
V('placement inconnu ce jour-là (volant, vide) → jamais compté dans le secteur', r.enSecteur.length === 0 && r.autresSecteurs.length === 4, r);
// Recommandés : priorité aux deux jours dans le secteur, puis rang ; médecins et jours tous différents.
c = base();
c.consultations = [
  { date: '2026-10-13', per: 'am', cs: 'CS-END', mar: 'B' }, { date: '2026-10-13', per: 'pm', cs: 'CS-END', mar: 'A' },
  { date: '2026-10-14', per: 'am', cs: 'CS-END', mar: 'B' }, { date: '2026-10-15', per: 'am', cs: 'CS-END', mar: 'A' },
  { date: '2026-10-16', per: 'am', cs: 'CS-END', mar: 'E' }, { date: '2026-10-19', per: 'am', cs: 'CS-END', mar: 'F' },
];
c.groupement = { A: 1, B: 1, E: 1, F: 1 }; c.secteurDe = { A: 'END', B: 'END', E: 'END', F: 'END' }; c.rang = { B: 1, A: 2, E: 3, F: 4 };
c.secteurLe = (m, d) => (m === 'B' && d !== OP) ? 'VIS' : 'END';   // B : en END le jour du bloc seulement
r = C.proposer(OP, 'END', c);
const rk = r.recommandes.map(x => x.mar + '@' + x.date.slice(8));
V('recommandés : au plus 3, médecins tous différents', r.recommandes.length === 3 && new Set(r.recommandes.map(x => x.mar)).size === 3, rk);
V('recommandés : jours tous différents', new Set(r.recommandes.map(x => x.date)).size === 3, rk);
V('recommandés : « dans le secteur les deux jours » passe avant le rang (A avant B, pourtant rang 1)', rk[0] === 'A@13', rk);
V('recommandés : le rang départage ensuite (E rang 3 avant F rang 4, B placé hors secteur le jour de consultation en dernier)', rk.join() === 'A@13,E@16,F@19', rk);
V('vue par date : tous les créneaux, du plus tôt au plus tard, matin avant après-midi',
  r.parDate.enSecteur.map(x => x.date.slice(8) + x.per).join() === '13am,13pm,14am,15am,16am,19am', r.parDate);
c = base(); c.absences = { B: [OP] };
r = C.proposer(OP, 'END', c);
V('un seul médecin du secteur le jour du bloc → un seul recommandé, jamais complété par les autres secteurs',
  r.recommandes.length === 1 && r.recommandes[0].mar === 'A', r.recommandes);
c = base(); c.absences = { A: [OP], B: [OP] };
r = C.proposer(OP, 'END', c);
V('personne du secteur le jour du bloc → les recommandés viennent des autres', r.recommandes.length > 0 && r.recommandes.every(x => ['V', 'P'].indexOf(x.mar) > -1), r);
V('la sortie ne contient toujours aucun rang ni chiffre libéral',
  !/rang|marge|%/.test(JSON.stringify(C.proposer(OP, 'END', base()))));

/* ── 2. PAGE DE DÉMONSTRATION ───────────────────────────────────────────── */
console.log('\n[2] Page de démonstration');
const PAGE = fs.readFileSync(racine('demo-secretariat.html'), 'utf8');
V('la page charge version.js et porte un emplacement data-version',
  /<script src="version\.js"><\/script>/.test(PAGE) && /data-version/.test(PAGE));
V('la page annonce des données fictives', /fictifs/.test(PAGE));
V('la page explique le délai de 48 heures à 1 mois', /au moins 48 heures/.test(PAGE) && /au plus 1 mois/.test(PAGE));
V('aucune mention de la règle des 30 % ni d\'un montant', !/30\s*%|marge|€|euro/i.test(PAGE.replace(/<!--[\s\S]*?-->/g, '')));
V('aucun appel serveur dans la page', !/fetch\(|XMLHttpRequest|script\.google|workers\.dev/.test(PAGE));
/* (14/12/2026) Téléphone : le rappel « À noter » reste collé en bas de l'écran,
   le bouton Choisir est assez grand pour le doigt, et le bloc ne vaut que sur petit écran. */
const blocMobile = (PAGE.match(/@media\(max-width:640px\)\{([\s\S]*?)\n\}/) || [])[1] || '';
V('téléphone : le rappel « À noter » est collé en bas de l\'écran',
  /\.choix\{[^}]*position:sticky[^}]*bottom:0/.test(blocMobile), blocMobile.slice(0, 80));
V('téléphone : bouton Choisir d\'au moins 40 px de haut', /\.ln \.slot\{[^}]*min-height:(4\d|[5-9]\d)px/.test(blocMobile));
V('contre-épreuve : hors du bloc téléphone, le rappel n\'est pas collé (vue PC inchangée)',
  !/\.choix\{[^}]*position:sticky/.test(PAGE.replace(blocMobile, '')));

const T0 = new Date(2026, 9, 7, 15, 0, 0).getTime();   // mercredi 7 octobre 2026
const vc = new VirtualConsole(); const erreurs = []; const reseau = [];
vc.on('jsdomError', e => erreurs.push(e.message));
const fichiers = { 'version.js': fs.readFileSync(racine('version.js'), 'utf8'),
                   'partage/creneaux_secretariat.js': fs.readFileSync(racine('partage/creneaux_secretariat.js'), 'utf8') };
const html = PAGE.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => fichiers[f] ? '<script>' + fichiers[f] + '</script>' : m);
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
  url: 'https://planningmedic.github.io/demo-secretariat.html',
  beforeParse(w) {
    const D = w.Date; w.Date = class extends D { constructor(...a) { super(...(a.length ? a : [T0])); } static now() { return T0; } };
    w.fetch = u => { reseau.push(String(u)); return Promise.reject(new Error('interdit')); };
    w.XMLHttpRequest = function () { reseau.push('xhr'); this.open = () => {}; this.send = () => {}; };
  },
});
const w = dom.window, $ = id => w.document.getElementById(id);
(async () => {
await new Promise(res => w.addEventListener('load', res));   // DOMContentLoaded passé : version.js a posé son numéro
const txt = () => $('res').textContent;
V('la page s\'ouvre sans erreur', erreurs.length === 0, erreurs);
V('le numéro de version s\'affiche', /^v\d+\.\d+/.test(w.document.querySelector('[data-version]').textContent));
V('six secteurs proposés, Endoscopie choisi par défaut',
  w.document.querySelectorAll('.chip').length === 6 &&
  w.document.querySelector('.chip[aria-checked="true"]').dataset.s === 'END');

$('ex1').click();
const grp1 = [...$('res').querySelectorAll('.grp-t')].map(e => e.textContent);
const recos = [...$('res').querySelectorAll('.rc')];
V('exemple 1 : 3 créneaux à proposer en premier, médecins et jours différents',
  recos.length === 3 && new Set(recos.map(e => e.dataset.m)).size === 3 && new Set(recos.map(e => e.dataset.d)).size === 3, recos.map(e => e.dataset.m + e.dataset.d));
V('exemple 1 : les recommandés sont rangés par date', recos.map(e => e.dataset.d).join() === recos.map(e => e.dataset.d).sort().join());
V('exemple 1 : puis tous les créneaux, jour par jour', /Tous les créneaux possibles, par date/.test(grp1.join('|')) &&
  $('res').querySelectorAll('.jour:not(.autre)').length >= 2, grp1);
const datesJ = [...$('res').querySelectorAll('.jour:not(.autre) .slot')].map(e => e.dataset.d + e.dataset.p);
V('… dans l\'ordre des dates', datesJ.join() === datesJ.slice().sort().join(), datesJ);
V('chaque créneau dit pourquoi le médecin est proposé (« En Endoscopie le … »)',
  [...$('res').querySelectorAll('.jour:not(.autre) .ln')].every(l => /En Endoscopie le \d+/.test(l.textContent)));
V('exemple 1 : un médecin hors groupement n\'apparaît jamais', !/Givre|Houle/.test(txt()));
V('exemple 1 : les médecins placés ailleurs sont repliés derrière un bouton', !!$('btnAutres') && $('res').querySelectorAll('.jour.autre').length === 0);
$('btnAutres').click();
V('… et s\'affichent au clic, avec leur secteur du jour', $('res').querySelectorAll('.jour.autre').length >= 1 &&
  [...$('res').querySelectorAll('.jour.autre .tag')].every(t => t.classList.contains('ailleurs')));
const s0 = $('res').querySelector('.jour .slot'); const nom0 = s0.closest('.ln').querySelector('.doc').textContent;
s0.click();
V('le clic sur un créneau affiche le rappel à noter', /À noter dans l'agenda/.test(txt()) && txt().includes(nom0), txt());
V('le créneau choisi est marqué', $('res').querySelectorAll('.slot[aria-pressed="true"]').length === 1);
const rc0 = $('res').querySelector('.rc[aria-pressed="false"]'), cle0 = rc0.dataset.m + rc0.dataset.d + rc0.dataset.p;
rc0.click();
V('un toucher sur un recommandé le choisit aussi', [...$('res').querySelectorAll('.rc[aria-pressed="true"]')].some(e => e.dataset.m + e.dataset.d + e.dataset.p === cle0) && /À noter dans l'agenda/.test(txt()));
V('le rappel parle du docteur au masculin', !/présent\(e\)|présente /.test(txt()), txt());

$('ex2').click();
V('exemple 2 : équipe d\'endoscopie absente → message et médecins d\'autres secteurs',
  /Aucun médecin ne sera en Endoscopie/.test(txt()) && $('res').querySelectorAll('.jour.autre').length >= 1 &&
  $('res').querySelectorAll('.jour:not(.autre)').length === 0, txt());
V('exemple 2 : aucun membre de l\'équipe d\'endoscopie absente n\'est proposé', !/Ambre|Bruyère|Cèdre/.test(txt()));

$('ex3').click();
V('exemple 3 : date trop lointaine → « pas encore connu », aucun créneau',
  /pas encore connu/.test(txt()) && $('res').querySelectorAll('.slot').length === 0, txt());

$('ex4').click();
V('exemple 4 : intervention demain → « délai trop court », aucun créneau',
  /Délai trop court/.test(txt()) && $('res').querySelectorAll('.slot').length === 0, txt());
$('ex1').click();
V('la fenêtre de consultation (1 mois → 48 h) est affichée', /Consultation possible du .+ au /.test(txt()));
$('dt').value = '2026-10-10'; $('dt').dispatchEvent(new w.Event('change'));
V('un samedi est refusé', /pas un jour d'intervention/.test(txt()));
V('aucun appel réseau pendant toute la séance', reseau.length === 0, reseau);

console.log(`\n${ok} ✓   ${ko} ✗`);
if (ko) process.exit(1);
})();
