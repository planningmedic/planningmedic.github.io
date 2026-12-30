/* ═══ BANC — PILOTAGE DES CONSULTATIONS (09/12/2026) ═══
   Onglet Consultations de l'admin, demandé par le responsable : d'après l'export
   CPA, proposer les consultations NOMINATIVES qui évitent d'appeler un confrère
   (MAR présent le jour de la consultation ET le jour du bloc de ses patients lib),
   en gardant l'équité du trimestre ; bouton pour appliquer.
   [1] la logique pure (partage/pilotage_consult.js), règle par règle, chaque
       règle prouvée par un cas qui la viole ;
   [2] le serveur : l'action getPilotageConsult, vrai code dans un classeur simulé
       (réservée au comité, patients à venir seulement, rang sans montant) ;
   [3] la page : admin.html TELLE QUELLE dans un navigateur simulé — l'onglet
       s'affiche, la case décochée n'est pas posée, « Appliquer » pose les
       consultations par la file des placements, retire la consultation « tenue
       par le secteur » et publie.
   Ce que le banc ne prouve PAS : que l'export réel de la semaine donnera de bonnes
   propositions — c'est l'essai du jeudi qui le dira. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const P = require(path.join(__dirname, '..', 'partage/pilotage_consult.js'));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };

/* Un petit service : secteur de chacun, présent tous les jours sauf exceptions. */
function service(lundi, opts) {
  opts = opts || {};
  const SECT = { A: 'VIS', B: 'VIS', C: 'ORT', D: 'ORT', E: 'END', N: 'END', R: 'REA', M: 'MAT' };
  const ids = Object.keys(SECT), cells = {}, jours = [];
  for (let k = -7; k < 14; k++) {
    const d = plus(lundi, k), w = new Date(d + 'T12:00:00').getDay();
    jours.push(d); cells[d] = {};
    ids.forEach(id => { cells[d][id] = (w === 0 || w === 6) ? { am: '', pm: '', status: '' } : { am: SECT[id], pm: SECT[id], status: '' }; });
  }
  const pose = (d, id, per, v) => { cells[d][id][per] = v; };
  (opts.poses || []).forEach(x => pose.apply(null, x));
  (opts.absents || []).forEach(([d, id, st]) => { cells[d][id] = { am: '', pm: '', status: st || 'V' }; });
  const css = opts.css || {};
  const L = {
    mars: ids.map(id => ({ id, init: id + id })),
    cellule: (d, id) => (cells[d] && cells[d][id]) || null,
    jour: d => { const w = new Date(d + 'T12:00:00').getDay(); return cells[d] ? { we: w === 0 || w === 6, ferie: false } : null; },
    actif: () => true,
    css: (d, per) => (css[d + '|' + per] || []),
    baseAff: (d, id) => SECT[id],
    joursTrimestre: cle => jours.filter(d => P.trimestre(d) === cle),
    modifiable: d => opts.modifiable === undefined ? true : opts.modifiable,
    valeur: (d, id, per) => cells[d][id][per],
  };
  return { L, cells, groupement: { A: true, B: true, C: true, D: true, E: true, R: true, M: true } };
}

/* ── 1. LOGIQUE ─────────────────────────────────────────────────────────── */
console.log('\n[1] Logique : règles fixes, couverture, secteur, équité, 30 %');
const LUN = '2027-03-08', MAR = plus(LUN, 1), MER = plus(LUN, 2), JEU = plus(LUN, 3), VEN = plus(LUN, 4);
const B1 = plus(LUN, 7), B2 = plus(LUN, 8), B3 = plus(LUN, 9), B4 = plus(LUN, 10), B5 = plus(LUN, 11);
const lignes = [
  { consult: LUN, per: 'am', salle: '3', secteur: 'VIS', bloc: B2, nb: 1 },
  { consult: LUN, per: 'am', salle: '3', secteur: 'VIS', bloc: B3, nb: 2 },
  { consult: LUN, per: 'pm', salle: '4', secteur: 'ORT', bloc: B1, nb: 2 },
  { consult: MAR, per: 'am', salle: '1', secteur: 'END', bloc: B2, nb: 3 },
  { consult: MAR, per: 'pm', salle: '2', secteur: 'ORL', bloc: B4, nb: 1 },
  { consult: JEU, per: 'am', salle: '9', secteur: 'MAT', bloc: B5, nb: 1 },
  { consult: MER, per: 'am', salle: '3', secteur: 'VIS', bloc: B4, nb: 1 },
  { consult: VEN, per: 'am', salle: '4', secteur: 'ORT', bloc: B5, nb: 1 },
  { consult: LUN, per: 'am', salle: '1', secteur: 'END', bloc: '2027-02-26', nb: 4 },   // bloc passé : ignoré
];
function cas(extra) {
  const S = service(LUN, Object.assign({
    poses: [[LUN, 'A', 'am', 'CS-VIS'], [LUN, 'C', 'pm', 'CS-ORT'], [MAR, 'N', 'am', 'CS-END'], [VEN, 'C', 'am', 'CS-ORT'], [plus(LUN, -7), 'D', 'pm', 'CS-ORT']],
    absents: [[B2, 'A', 'V'], [B4, 'B', 'V']],
    css: { [MAR + '|pm']: ['CS-ORL'] },
  }, extra || {}));
  const res = P.calculerPilotage({ lignes, aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement, rangs: (extra && extra.rangs) || {} });
  return { S, res, l: (d, per, salle) => res.lignes.find(x => x.date === d && x.per === per && (!salle || x.salle === salle)) };
}
let K = cas();
let l = K.l(LUN, 'am', '3');
V('A, titulaire, absent un jour de bloc → B proposé (présent les deux jours, en viscéral)', l.change && l.propose === 'B' && l.couv === 3 && l.sect === 3, l);
V('… et la raison le dit : « AA est absent le 16/03 : 1 patient serait à appeler »', /AA est absent le 16\/03 : 1 patient serait à appeler/.test(l.raison), l.raison);
l = K.l(LUN, 'pm');
V('C couvre tout dans son secteur → pas de changement (« Déjà bien tenue »)', !l.change && l.propose === 'C' && l.raison === 'Déjà bien tenue.', l);
l = K.l(MAR, 'am');
V('titulaire hors groupement libéral → E, du groupement et de l\'endoscopie', l.change && l.propose === 'E' && /NN n'est pas dans le groupement libéral/.test(l.raison), l);
l = K.l(MAR, 'pm');
V('consultation tenue par le secteur, aucun MAR d\'ORL : un MAR présent d\'un autre secteur, rendue nominative',
  l.change && l.actuel.type === 'secteur' && l.propose && l.sect === 0 && /devient nominative/.test(l.raison), l);
V('… jamais le MAR de réa ni celui de mater', !K.res.lignes.some(x => x.change && (x.propose === 'R' || x.propose === 'M')));
l = K.l(JEU, 'am');
V('mater : règle fixe, jamais proposée (le MAR de mater la tient)', l.fixe && !l.change && l.actuel.id === 'M', l);
l = K.l(MER, 'am');
V('viscéral : seul un MAR du viscéral (B absent le jour du bloc → A, pas C ni D pourtant présents)', l.change && l.propose === 'A', l);
V('bloc passé : la ligne n\'apparaît pas', !K.res.lignes.some(x => x.groupes.some(g => g.bloc < '2027-03-01')));
V('synthèse : 12 patients, couverture actuelle et proposée comptées',
  K.res.kpi.patients === 12 && K.res.kpi.couv >= K.res.kpi.couvActuel && K.res.kpi.sans === K.res.kpi.patients - K.res.kpi.couvActuel, K.res.kpi);

// Équité : C a déjà beaucoup de consultations ce trimestre.
const surplus = n => Array.from({ length: n }, (_, i) => [plus(LUN, -6 + i), 'C', 'pm', 'CS-ORT']);
K = cas({ poses: [[LUN, 'A', 'am', 'CS-VIS'], [LUN, 'C', 'pm', 'CS-ORT'], [MAR, 'N', 'am', 'CS-END'], [VEN, 'C', 'am', 'CS-ORT'], [plus(LUN, -7), 'D', 'pm', 'CS-ORT']].concat(surplus(5)) });
l = K.l(VEN, 'am');
V('équité : C (titulaire) très au-dessus de sa cible, D couvre autant → D proposé', l.change && l.propose === 'D' && /pour l'équité/.test(l.raison), l);
K = cas();
l = K.l(VEN, 'am');
V('contre-épreuve : écart de moins de 2 consultations → C garde sa consultation', !l.change && l.propose === 'C', l);
// 30 % : deux candidats identiques en tout, sauf le rang.
{
  const S = service(LUN, { poses: [] });
  const ln = [{ consult: MAR, per: 'am', salle: '2', secteur: 'ORL', bloc: B1, nb: 1 }];
  const g = { C: true, D: true };
  const r1 = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: g, rangs: { C: 2, D: 1 } }).lignes[0];
  const r2 = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: g, rangs: { C: 1, D: 2 } }).lignes[0];
  V('30 % : à égalité, le rang départage (D puis C selon le rang)', r1.propose === 'D' && r2.propose === 'C', [r1.propose, r2.propose]);
  V('… et la raison le dit, sans aucun chiffre', /départagé par la règle des 30 %/.test(r1.raison) && !/\d+ ?%[^ ]|€/.test(r1.raison.replace('30 %', '')), r1.raison);
}
// Opérations
K = cas();
K.res.lignes.forEach(x => { x.coche = x.change; });
K.res.lignes.find(x => x.date === MER).coche = false;
let ops = P.operationsPilotage(K.res.lignes, K.S.L);
const pose = (d, id, per) => ops.poses.find(p => p.date === d && p.id === id && p.per === per);
V('appliquer : B posé en CS-VIS, A rendu à son secteur (viscéral)', pose(LUN, 'B', 'am') && pose(LUN, 'B', 'am').valeur === 'CS-VIS' && pose(LUN, 'A', 'am').valeur === 'VIS', ops.poses);
V('appliquer : N rendu à l\'endoscopie, E posé en CS-END', pose(MAR, 'N', 'am').valeur === 'END' && pose(MAR, 'E', 'am').valeur === 'CS-END');
V('appliquer : la consultation tenue par le secteur est retirée', ops.cssOff.length === 1 && ops.cssOff[0].code === 'CS-ORL' && ops.cssOff[0].date === MAR);
V('une case décochée n\'est pas posée', !ops.poses.some(p => p.date === MER));
V('le MAR placé en double poste garde son autre poste',
  (() => { const S = service(LUN, { poses: [[LUN, 'A', 'am', 'VIS+CS-VIS']], absents: [[B2, 'A', 'V']] });
    const r = P.calculerPilotage({ lignes: lignes.slice(0, 2), aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement });
    r.lignes.forEach(x => { x.coche = true; });
    const o = P.operationsPilotage(r.lignes, S.L); return o.poses.find(p => p.id === 'A').valeur === 'VIS'; })());
{
  const S = service(LUN, {});
  const r = P.calculerPilotage({ lignes: [{ consult: MAR, per: 'pm', salle: '1', secteur: 'END', bloc: B1, nb: 1 }], aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement }).lignes[0];
  r.coche = true;
  V('endoscopie mardi/jeudi après-midi : posée comme consultation libérale (LIB)', r.lib && P.operationsPilotage([r], S.L).poses[0].lib === true, r);
}
// (09/12/2026) La salle aussi : deux salles de viscéral le même matin, chacun avait pris la « mauvaise ».
{
  const S = service(LUN, { poses: [[LUN, 'A', 'am', 'CS-VIS'], [LUN, 'B', 'am', 'CS-VIS']], absents: [[B2, 'A', 'V'], [B3, 'B', 'V']] });
  const ln = [{ consult: LUN, per: 'am', salle: '2', secteur: 'VIS', bloc: B2, nb: 2 }, { consult: LUN, per: 'am', salle: '3', secteur: 'VIS', bloc: B3, nb: 1 }];
  const ch = { [LUN + '|am|A']: '2', [LUN + '|am|B']: '3' };
  const r = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement, choisies: ch });
  const s2 = r.lignes.find(x => x.salle === '2'), s3 = r.lignes.find(x => x.salle === '3');
  V('deux salles : la meilleure répartition est trouvée (B salle 2, A salle 3), 3 patients sur 3',
    s2.propose === 'B' && s3.propose === 'A' && r.kpi.couv === 3, r.lignes.map(x => [x.salle, x.propose, x.couv]));
  V('… sans toucher au planning (mêmes MAR), seulement les salles à enregistrer',
    !s2.change && !s3.change && s2.salleAPoser && s3.salleAPoser && /Salle 2 à enregistrer pour BB/.test(s2.raison), [s2.raison, s3.raison]);
  r.lignes.forEach(x => { x.coche = true; });
  const o = P.operationsPilotage(r.lignes, S.L);
  V('appliquer : aucune pose, deux salles écrites', o.poses.length === 0 && o.salles.length === 2
    && o.salles.some(x => x.mar === 'B' && x.salle === '2') && o.salles.some(x => x.mar === 'A' && x.salle === '3'), o);
  const r2 = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement, choisies: { [LUN + '|am|A']: '3', [LUN + '|am|B']: '2' } });
  V('contre-épreuve : salles déjà bien choisies → rien à appliquer', r2.lignes.every(x => !x.aAppliquer), r2.lignes);
  const S1 = service(LUN, { poses: [[LUN, 'A', 'am', 'CS-VIS']], absents: [[B2, 'A', 'V']] });
  const r3 = P.calculerPilotage({ lignes: [ln[0]], aujourdhui: '2027-03-01', lecture: S1.L, groupement: S1.groupement });
  V('une seule salle, un seul MAR : pas de salle à écrire (le portail la trouve seul)', r3.lignes[0].change && !r3.lignes[0].salleAPoser, r3.lignes[0]);
}
// La disponibilité aux jours de bloc passe avant l'équité.
{
  const S = service(LUN, { poses: [[LUN, 'C', 'pm', 'CS-ORT']].concat(Array.from({ length: 6 }, (_, i) => [plus(LUN, -6 + i), 'C', 'pm', 'CS-ORT'])), absents: [[B1, 'D', 'V']] });
  const r = P.calculerPilotage({ lignes: [{ consult: LUN, per: 'pm', salle: '4', secteur: 'ORT', bloc: B1, nb: 2 }], aujourdhui: '2027-03-01', lecture: S.L, groupement: { C: true, D: true } });
  V('disponibilité avant équité : C, très au-dessus de sa cible, garde la consultation car D est absent le jour du bloc',
    r.lignes[0].propose === 'C' && !r.lignes[0].change, r.lignes[0]);
}
// (09/12/2026) Libéral sur son propre compte (LIBERAL = « P ») : sa consultation n'est jamais une erreur.
{
  const S = service(LUN, { poses: [[MAR, 'N', 'am', 'CS-END']], absents: [[B2, 'N', 'V']] });
  const ln = [{ consult: MAR, per: 'am', salle: '1', secteur: 'END', bloc: B2, nb: 3 }];
  const r = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement, propre: { N: true } });
  const l1 = r.lignes[0];
  V('propre compte : sa consultation reste à lui, ligne grisée, même absent un jour de bloc',
    l1.fixe && l1.propre && l1.propose === 'N' && !l1.aAppliquer && /propre compte/.test(l1.raison), l1);
  const r0 = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement });
  V('contre-épreuve : sans la case « P », le même MAR est remplacé (hors groupement)', r0.lignes[0].change && r0.lignes[0].propose === 'E', r0.lignes[0]);
  const S2 = service(LUN, {});
  const r2 = P.calculerPilotage({ lignes: [{ consult: MAR, per: 'am', salle: '1', secteur: 'END', bloc: B1, nb: 1 }], aujourdhui: '2027-03-01', lecture: S2.L, groupement: { E: true }, propre: { N: true } });
  V('propre compte : jamais proposé pour les patients du groupement', r2.lignes[0].propose === 'E', r2.lignes[0]);
  const S3 = service(LUN, { poses: [[MAR, 'N', 'am', 'CS-END'], [MAR, 'E', 'am', 'CS-END']] });
  const r3 = P.calculerPilotage({ lignes: [{ consult: MAR, per: 'am', salle: '1', secteur: 'END', bloc: B1, nb: 2 }, { consult: MAR, per: 'am', salle: '2', secteur: 'END', bloc: B1, nb: 1 }],
    aujourdhui: '2027-03-01', lecture: S3.L, groupement: S3.groupement, propre: { N: true }, choisies: { [MAR + '|am|N']: '2' } });
  V('deux salles : il garde sa salle, l\'autre se règle sans lui', r3.lignes.find(x => x.salle === '2').propose === 'N' && r3.lignes.find(x => x.salle === '1').propose === 'E'
    && !r3.lignes.some(x => x.remplace && x.remplace.id === 'N'), r3.lignes.map(x => [x.salle, x.propose]));
}
// (10/12/2026) Priorité au MAR du secteur, même s'il laisse plus de patients aux confrères ; et qui peut venir.
{
  // ORT : C et D sont du secteur. C absent le jour du 1er bloc, D absent le jour du 2e. A (viscéral) est là les deux jours.
  const S = service(LUN, { absents: [[B1, 'C', 'V'], [B2, 'D', 'V'], [B2, 'C', 'V']] });
  const ln = [{ consult: LUN, per: 'pm', salle: '4', secteur: 'ORT', bloc: B1, nb: 1 }, { consult: LUN, per: 'pm', salle: '4', secteur: 'ORT', bloc: B2, nb: 2 }];
  const r = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement, rangs: { B: 1, A: 2 } });
  const l2 = r.lignes[0];
  V('secteur d\'abord : D (orthopédie, 1 patient couvert) plutôt que A (viscéral, 3 patients couverts)', l2.propose === 'D' && l2.couv === 1, l2);
  V('… les 2 patients du 16/03 ont leurs confrères proposés (présents les deux jours, rang 30 % d\'abord) : BB, AA…',
    l2.aVoir.length === 1 && l2.aVoir[0].bloc === B2 && l2.aVoir[0].nb === 2 && l2.aVoir[0].qui[0] === 'B' && l2.aVoir[0].qui[1] === 'A' && l2.aVoir[0].qui.indexOf('D') < 0 && l2.aVoir[0].qui.indexOf('C') < 0, l2.aVoir);
  V('… et la raison renvoie vers eux', /2 patients à faire voir par un confrère/.test(l2.raison), l2.raison);
  {
    // C tient l'orthopédie mais est absent le 16/03 ; D, en réa cet après-midi-là (donc pas candidat), est en orthopédie le 16/03.
    const S2 = service(LUN, { absents: [[B2, 'C', 'V']], poses: [[LUN, 'C', 'pm', 'CS-ORT'], [LUN, 'D', 'pm', 'REA']] });
    const x = P.calculerPilotage({ lignes: [{ consult: LUN, per: 'pm', salle: '4', secteur: 'ORT', bloc: B2, nb: 1 }], aujourdhui: '2027-03-01', lecture: S2.L, groupement: S2.groupement, rangs: { A: 1, B: 2, D: 9 } });
    const l = x.lignes[0];
    V('qui peut venir : le MAR du secteur le jour du bloc (DD) passe avant le rang 30 % (AA, BB)', l.propose === 'C' && l.aVoir[0].qui[0] === 'D' && l.aVoir[0].qui[1] === 'A', l);
    V('qui peut venir : TOUS les MAR possibles (D, A, B, E, R, M), pas seulement trois', l.aVoir[0].qui.length === 6 && l.aVoir[0].qui.indexOf('C') < 0, l.aVoir[0].qui);
    V('… ceux du secteur signalés à part (D seul en orthopédie le jour du bloc)', JSON.stringify(l.aVoir[0].duSecteur) === '["D"]', l.aVoir[0].duSecteur);
  }
  const S3 = service(LUN, { absents: [[B1, 'C', 'V'], [B2, 'C', 'V']], poses: [[LUN, 'C', 'pm', 'CS-ORT']] });
  const r3 = P.calculerPilotage({ lignes: ln, aujourdhui: '2027-03-01', lecture: S3.L, groupement: S3.groupement });
  V('titulaire du secteur absent aux deux jours de bloc, D du secteur présent → D (pas A)', r3.lignes[0].propose === 'D', r3.lignes[0]);
}
K = cas({ modifiable: false });
K.res.lignes.forEach(x => { x.coche = true; });
V('jour hors de l\'année affichée : proposé mais rien n\'est posé', K.res.lignes.some(x => x.change) && P.operationsPilotage(K.res.lignes, K.S.L).poses.length === 0);
{
  const S = service(LUN, { absents: [[B1, 'C', 'V'], [B1, 'D', 'V'], [B1, 'A', 'V'], [B1, 'B', 'V'], [B1, 'E', 'V'], [B1, 'M', 'V'], [B1, 'R', 'V']] });
  const r = P.calculerPilotage({ lignes: [{ consult: LUN, per: 'pm', salle: '4', secteur: 'ORT', bloc: B1, nb: 2 }], aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement });
  // (10/12/2026) Priorité au MAR du secteur : la consultation (vide) est tenue par C, du secteur, même sans patient couvert.
  V('personne présent aux deux jours : le MAR du secteur tient la consultation, 2 patients sans personne',
    r.lignes[0].propose === 'C' && r.kpi.sans === 2 && r.kpi.personne === 0 && /aucun confrère n'est présent aux deux jours/.test(r.lignes[0].raison)
    && r.lignes[0].aVoir.length === 1 && r.lignes[0].aVoir[0].qui.length === 0, r.lignes[0]);
}
// (30/12/2026) Cas vu en production : l'écran montre le MAR PLACÉ, pas la situation après proposition.
{
  // E aux endoscopies le matin, en consultation d'endoscopie l'après-midi, secteur du mois : réa. N aux endoscopies toute la journée.
  const cas3 = (matin, base) => { const S = service(LUN, { poses: [[JEU, 'E', 'am', matin], [JEU, 'E', 'pm', 'CS-END']], absents: [[B4, 'E', 'TP'], [B3, 'N', 'V']] });
    S.L.baseAff = (d, id) => id === 'E' ? base : ({ A: 'VIS', B: 'VIS', C: 'ORT', D: 'ORT', N: 'END', R: 'REA', M: 'MAT' })[id];
    return P.calculerPilotage({ lignes: [{ consult: JEU, per: 'pm', salle: '2', secteur: 'END', bloc: B2, nb: 15 }, { consult: JEU, per: 'pm', salle: '2', secteur: 'END', bloc: B3, nb: 3 }, { consult: JEU, per: 'pm', salle: '2', secteur: 'END', bloc: B4, nb: 2 }],
      aujourdhui: '2027-03-01', lecture: S.L, groupement: { A: true, C: true, E: true, N: true } }).lignes[0]; };
  const a = cas3('END', 'VOLANT'), b = cas3('VOLANT', 'REA'), c = cas3('VOLANT', 'VOLANT');
  V('aux endoscopies le matin, en consultation l\'après-midi : il est du secteur, il garde sa consultation (18/20)', a.propose === 'E' && !a.change && a.couvActuel === 18, a);
  V('équipe réa non placée ailleurs : du secteur des endoscopies, elle garde aussi la consultation', b.propose === 'E' && !b.change, b);
  V('contre-épreuve : volant toute la journée, hors équipe réa → la priorité au MAR du secteur joue (N, 17/20)', c.propose === 'N' && c.change && c.couv === 17, c);
  V('… mais l\'écran montre E, le MAR placé : 18/20, orange le seul jour où E manque', c.couvActuel === 18 && JSON.stringify(c.actuelManque) === JSON.stringify([B4]) && /^EE est absent le 18\/03 : 2 patients à faire voir par un confrère\.$/.test(c.constat), c);
  V('… et « qui peut venir » ne propose jamais le MAR déjà en consultation', c.actuelAVoir.length === 1 && c.actuelAVoir[0].qui.indexOf('E') < 0 && c.actuelAVoir[0].qui.indexOf('N') > -1, c.actuelAVoir);
  V('… la phrase de la proposition ne parle plus des patients qu\'elle laisserait', !/à faire voir/.test(c.raisonProposition), c.raisonProposition);
}
// Équité du trimestre : toutes les consultations, publiques comprises, et le miroir mater.
{
  const S = service(LUN, {});
  const r = P.calculerPilotage({ lignes: lignes.slice(0, 2), aujourdhui: '2027-03-01', lecture: S.L, groupement: S.groupement });
  const eq = r.equite['2027-T1'] || [], m = eq.find(e => e.id === 'M');
  V('équité : le MAR de mater compte ses consultations de mater (mardi et jeudi matin)', m && m.avant >= 4, eq);
}

/* ── 2. SERVEUR ─────────────────────────────────────────────────────────── */
console.log('\n[2] Serveur : getPilotageConsult');
{
  const cl = new Classeur();
  const ent = ['ID', 'NOM', 'INITIALES', 'ACTIF'].concat(Array(13).fill('')).concat(['LIBERAL']);
  const med = (id, actif, lib) => [id, 'Dr ' + id, id.slice(0, 2), actif].concat(Array(13).fill('')).concat([lib]);
  cl.ajouter('MEDECINS', [ent, med('ALPHA', 'O', 'O'), med('BRAVO', 'O', 'N'), med('INDIA', 'N', 'O'), med('KILO', 'O', 'P')]);
  const auj = iso(new Date()), futur = plus(auj, 10), passe = plus(auj, -3);
  cl.ajouter('CPA_EXPORT', [['DATE_CONSULT', 'PER', 'SALLE', 'SECTEUR', 'DATE_BLOC', 'NB', 'IMPORT'],
    [futur, 'am', '3', 'VIS', plus(futur, 5), 2, new Date('2026-12-10T09:30:00')],
    [passe, 'pm', '1', 'END', plus(auj, 2), 1, new Date('2026-12-03T09:30:00')],
    [futur, 'pm', '2', 'ORT', plus(auj, -1), 1, new Date('2026-12-10T09:30:00')]]);
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Set, Math, Error, isNaN, RegExp,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush: () => {} },
    ContentService: { createTextOutput: t => ({ texte: t, setMimeType() { return this; }, getContent() { return this.texte; } }), MimeType: { JSON: 'json' } },
    Utilities: { formatDate: (d, tz, f) => iso(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') },
    _cacheLire_: () => null, _cacheEcrire_: () => {},
    getReleveLiberal: () => ({ items: [{ marId: 'ALPHA', mois: '2026-11', tCcam: 1000, pctCcam: 20, tNgap: 500, pctNgap: 10 }] }),
  });
  ctx.globalThis = ctx;
  vm.runInContext('const COL_MED = Object.freeze({ ID:0, NOM:1, INITIALES:2, ACTIF:3 });', ctx);
  const src = lire('gas/indisponibilites.gs');
  for (const c of ['CPA_ONGLET', 'CPA_SALLES_ONGLET', 'CPA_SALLES_ENTETE', 'CSEC_ONGLET']) vm.runInContext(src.match(new RegExp('const ' + c + ' = [^;]+;'))[0], ctx);
  for (const [f, n] of [['../gas/code.gs', '_medecinsRows_'], ['../gas/Indispos.gs', '_deny'], ['../gas/Indispos.gs', '_error'],
    ['../gas/indisponibilites.gs', '_patlibJour_'], ['../gas/indisponibilites.gs', '_rangsMarge_'], ['../gas/indisponibilites.gs', '_act_getPilotageConsult'], ['../gas/indisponibilites.gs', '_pilotageDonnees_'],
    ['../gas/indisponibilites.gs', '_cpaSallesLire_'], ['../gas/indisponibilites.gs', '_cpaSalleEcrire_'], ['../gas/indisponibilites.gs', '_act_poserSallesCpa'],
    ['../gas/indisponibilites.gs', '_csecSuiviLire_'], ['../gas/indisponibilites.gs', '_csecHeure_']])
    vm.runInContext(extraireFonction(f, n), ctx);
  const rep = u => JSON.parse(ctx._act_getPilotageConsult({ payload: {}, user: u }).getContent());
  V('refusé à un MAR (réservé au comité)', rep({ id: 'ALPHA', role: 'mar' }).error === 'Accès refusé');
  const r = rep({ id: 'ADMIN', role: 'admin' });
  V('comité : seuls les patients à venir (consultation ET bloc à venir)', r.success && r.lignes.length === 1 && r.lignes[0].secteur === 'VIS' && r.lignes[0].nb === 2, r);
  V('groupement : membres actifs de la colonne LIBERAL seulement', JSON.stringify(r.groupement) === '{"ALPHA":true}', r.groupement);
  V('« P » : libéral sur son propre compte, servi à part (hors groupement)', JSON.stringify(r.propre) === '{"KILO":true}', r.propre);
  V('règle des 30 % : un rang, jamais un montant', JSON.stringify(r.rangs) === '{"ALPHA":1}' && !/1000|500|pct|tCcam/.test(JSON.stringify(r)), r.rangs);
  V('date du dernier import rendue', r.importe === '2026-12-10T09:30', r.importe);
  // Salles choisies par l'onglet
  const pose = (u, items) => JSON.parse(ctx._act_poserSallesCpa({ payload: { items }, user: u }).getContent());
  V('salles : refusé à un MAR', pose({ id: 'ALPHA', role: 'mar' }, [{ date: futur, per: 'am', mar: 'ALPHA', salle: '3' }]).error === 'Accès refusé');
  const ps = pose({ id: 'ADMIN', role: 'admin' }, [{ date: futur, per: 'am', mar: 'ALPHA', salle: '3' }, { date: futur, per: 'am', mar: 'INCONNU', salle: '2' }, { date: 'x', per: 'am', mar: 'BRAVO', salle: '2' }]);
  V('salles : écrites dans CPA_SALLES comme le choix du MAR, les lignes invalides refusées', ps.success && ps.faites === 1 && ps.refusees === 2 && ps.choisies[futur + '|am|ALPHA'] === '3', ps);
  pose({ id: 'ADMIN', role: 'admin' }, [{ date: futur, per: 'am', mar: 'ALPHA', salle: '4' }]);
  V('salles : un nouveau choix remplace l\'ancien (une ligne par MAR et demi-journée)', cl.getSheetByName('CPA_SALLES').getDataRange().getValues().length === 2 && rep({ id: 'ADMIN', role: 'admin' }).choisies[futur + '|am|ALPHA'] === '4');
  const ind = lire('gas/Indispos.gs');
  V('écriture des salles sous verrou, tracée', /'poserSallesCpa',/.test(ind.slice(ind.indexOf('WRITE_ACTIONS_LOCK'))) && /"poserSallesCpa"\s*:\s*\{ role: 'admin'/.test(ind) && /poserSallesCpa: '/.test(lire('gas/gardes.gs')));
  V('action rangée au routeur, rôle comité, hors des écritures sous verrou',
    /"getPilotageConsult"\s*:\s*\{ role: 'admin'/.test(ind) && !/'getPilotageConsult'/.test(ind.slice(ind.indexOf('WRITE_ACTIONS_LOCK'), ind.indexOf(']);', ind.indexOf('WRITE_ACTIONS_LOCK')))));
  V('getConsultAbsences garde la même règle : rang seulement pour un membre du groupement',
    /const _rm = user\.liberal \? _rangsMarge_\(\) : \{ rangs: \{\}, mois: '' \};/.test(src));
}

/* ── 3. PAGE ────────────────────────────────────────────────────────────── */
console.log('\n[3] Page : admin.html, onglet Consultations');
(async () => {
  // Un lundi à plus de 3 semaines, loin d'une fin d'année de planning.
  let lun = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 21 - ((d.getDay() + 6) % 7)); return iso(d); })();
  while (Number(lun.slice(5, 7)) === 12 || (Number(lun.slice(5, 7)) === 1 && Number(lun.slice(8)) < 12)) lun = plus(lun, 7);
  const an = P.trimestre ? Number(lun.slice(0, 4)) : 0;
  const ids = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA'], SECT = { ALPHA: 'VIS', BRAVO: 'VIS', CHARLIE: 'ORT', DELTA: 'ORL' };
  const days = [], docs = ids.map(id => ({ id, initials: id.slice(0, 2), days: [] }));
  for (let k = -3; k < 21; k++) {
    const d = plus(lun, k), w = new Date(d + 'T12:00:00').getDay();
    days.push({ date: d, isWeekend: w === 0 || w === 6, isFerie: false, dow: w });
    docs.forEach(md => {
      const we = w === 0 || w === 6;
      let c = { morning: we ? '' : SECT[md.id], afternoon: we ? '' : SECT[md.id], status: '' };
      if (md.id === 'ALPHA' && d === lun) c.morning = 'CS-VIS';
      if (md.id === 'ALPHA' && d === plus(lun, 8)) c = { morning: '', afternoon: '', status: 'V' };
      md.days.push(c);
    });
  }
  const planning = { months: [{ days, doctors: docs }], notes: { [plus(lun, 1)]: { css: { am: ['CS-ORL'], pm: [] } } } };
  const reponse = { success: true, importe: '', groupement: { ALPHA: true, BRAVO: true, CHARLIE: true, DELTA: true }, rangs: {},
    lignes: [{ consult: lun, per: 'am', salle: '3', secteur: 'VIS', bloc: plus(lun, 8), nb: 2 },
             { consult: plus(lun, 1), per: 'am', salle: '2', secteur: 'ORL', bloc: plus(lun, 9), nb: 1 }] };
  const vc = new VirtualConsole(), erreurs = [], envois = [];
  vc.on('jsdomError', e => erreurs.push(e.message));
  const dom = new JSDOM(lire('admin.html'), { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
    beforeParse(win) {
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = function () {}; win.alert = function () {}; win.confirm = () => true;
      win.eval(lire('partage/session.js')); win.eval(lire('partage/portail.js'));
      win.fetch = async (url, opt) => {
        const p = JSON.parse((opt && opt.body) || '{}'); envois.push(p);
        if (p.action === 'getPilotageConsult') return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(reponse)) };
        if (p.action === 'savePlanningNotes') return { ok: true, status: 200, json: async () => ({ success: true }) };
        if (p.action === 'fermerArbitrage') return { ok: true, status: 200, json: async () => ({ success: true, suivi: { valides: (w.eval('_pc.donnees.suivi') || {}).valides || {}, arbitrages: [] } }) };   // (13/12/2026)
        if (p.action === 'poserSallesCpa') return { ok: true, status: 200, json: async () => ({ success: true, faites: (p.items || []).length, choisies: {} }) };
        return { ok: true, status: 200, json: async () => ({ success: false, error: 'non simulé' }) };
      };
    } });
  const w = dom.window;
  await new Promise(r => setTimeout(r, 400));
  // Le script de la page charge partage/pilotage_consult.js par une balise : on le donne tel quel.
  if (!w.PilotageConsult) w.eval(lire('partage/pilotage_consult.js'));
  w.eval(`ADMIN_CODE = 'ADMINTEST'; ADMIN_YEAR = ${an}; ADMIN_YEAR_READONLY = false; DATA = ${JSON.stringify(planning)};
    marsData = ${JSON.stringify(ids.map(id => ({ id, actif: true })))}; window.AFFM = ${JSON.stringify(Object.fromEntries(ids.map(id => [id, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, SECT[id]]))])))};
    _localOverrides = {}; renderWeek = function () {}; publishPlanning = async function () { window.__publie = (window.__publie || 0) + 1; };`);
  V('le script du calcul est chargé par la page', /<script src="partage\/pilotage_consult\.js"><\/script>/.test(lire('admin.html')));
  { const ordre = [...lire('admin.html').matchAll(/class="nav-tab[^"]*" onclick="showTab\('([a-z]+)'\)/g)].map(m => m[1]);
    V('l\'onglet vient juste après Contrôles (qui reste 2e)', ordre[1] === 'controles' && ordre[2] === 'consult', ordre); }
  w.showTab('consult');
  await new Promise(r => setTimeout(r, 300));
  const corps = w.document.getElementById('pcCorps'), txt = () => corps.textContent.replace(/\s+/g, ' ');
  V('l\'onglet s\'ouvre sur les tuiles et la semaine', /3\s*patients lib à venir/.test(txt()) && /à faire voir par un confrère/.test(txt()), txt().slice(0, 300));
  V('A absent le jour du bloc → BR proposé à sa place', /ALBR/.test(txt().replace(/[\s→]/g, '')), txt());
  V('consultation ORL tenue par le secteur → DE (seul MAR d\'ORL), nominative', /ORLDE/.test(txt().replace(/[\s→]/g, '')) && /devient nominative/.test(txt()));
  const btn = w.document.getElementById('pcApp');
  V('bouton : « Appliquer la sélection (2) »', btn.textContent === 'Appliquer la sélection (2)' && !btn.disabled, btn.textContent);
  V('équité affichée par trimestre, cible tracée', corps.querySelectorAll('.pc-eqr').length === 4 && corps.querySelectorAll('.pc-barre .cib').length === 4);
  // Décocher la ligne ORL
  const cases = corps.querySelectorAll('input[type=checkbox]');
  cases[1].checked = false; cases[1].dispatchEvent(new w.Event('change'));
  V('décocher une ligne : le bouton passe à (1)', w.document.getElementById('pcApp').textContent === 'Appliquer la sélection (1)');
  w.pcAppliquer();
  const fen = [...w.document.querySelectorAll('h3')].find(h => /Poser 1 consultation dans le planning/.test(h.textContent));
  V('confirmation avant d\'écrire : « Poser 1 consultation dans le planning ? »', !!fen);
  V('… qui nomme le MAR remplacé', /1 MAR remplacé : AL/.test(w.document.body.textContent), w.document.body.textContent.slice(-600));
  w.document.getElementById('pcOui').click();
  await new Promise(r => setTimeout(r, 200));
  const ov = JSON.parse(w.eval('JSON.stringify(_localOverrides)')), lot = JSON.parse(w.eval('JSON.stringify(_batchPending)'));
  V('posé : BR en CS-VIS, AL rendu au viscéral (placements de session)', ov[lun] && ov[lun].BRAVO.am === 'CS-VIS' && ov[lun].ALPHA.am === 'VIS', ov);
  V('… et partis dans la file des placements, comme un placement à la main', lot[lun + '|BRAVO'] && lot[lun + '|BRAVO'].morning === 'CS-VIS' && lot[lun + '|ALPHA'].morning === 'VIS', lot);
  V('la ligne décochée n\'est pas posée (DE intact, consultation du secteur gardée)', !ov[plus(lun, 1)] && !envois.some(e => e.action === 'savePlanningNotes'));
  V('puis le planning est publié', w.eval('window.__publie') === 1);
  // (30/12/2026) La ligne montre le MAR placé (AL, absent le jour du bloc), la proposition vient après, à part.
  w.eval(`_localOverrides = {}; _batchPending = {}; _pc.donnees.lignes = ${JSON.stringify([{ consult: lun, per: 'am', salle: '3', secteur: 'VIS', bloc: plus(lun, 8), nb: 2 }])}; _pc.res = null; _pcCalculer();`);
  {
    const why = w.document.querySelector('#pcCorps .pc-why'), t = why ? why.textContent : '';
    V('la ligne : couverts d\'aujourd\'hui (0/2), jour de bloc en orange', w.document.querySelector('#pcCorps td.pc-cov').textContent === '0/2' && !!w.document.querySelector('#pcCorps td .pc-bloc.ko'), t);
    V('… AL absent, puis « peut venir » (BR), puis la proposition (BR couvrirait 2/2)',
      /^AL est absent le .*2 patients à faire voir par un confrère\..*peut venir : .*BR.*Proposition : BR couvrirait 2\/2\./.test(t), t);
    if (process.env.VUE) fs.writeFileSync(process.env.VUE, '<meta charset=utf8>' + [...w.document.querySelectorAll('style')].map(x => x.outerHTML).join('') + '<div style="padding:20px">' + w.document.getElementById('pcCorps').innerHTML.replace(/<details class="pc-prop"/, '<details open class="pc-prop"') + '</div>');
  }
  // (09/12/2026) Deux salles de viscéral le même matin : la salle est choisie ET enregistrée.
  w.eval(`_localOverrides = {}; _batchPending = {}; _pc.donnees.lignes = ${JSON.stringify([
    { consult: lun, per: 'am', salle: '3', secteur: 'VIS', bloc: plus(lun, 8), nb: 2 },
    { consult: lun, per: 'am', salle: '4', secteur: 'VIS', bloc: plus(lun, 3), nb: 1 }])}; _pc.res = null; _pcCalculer();`);
  V('deux salles : BR (présent le 2e jour de bloc) en salle 3, AL garde la sienne en salle 4',
    /BR/.test(w.document.querySelector('#pcCorps .pc-t').textContent) && /Salle 4 à enregistrer pour AL/.test(txt()) && /Salle 3 à enregistrer pour BR/.test(txt()), txt());
  w.pcAppliquer();
  w.document.getElementById('pcOui').click();
  await new Promise(r => setTimeout(r, 200));
  const ps = envois.filter(e => e.action === 'poserSallesCpa').pop();
  V('appliquer : les deux salles partent au serveur avec les placements', ps && ps.items.length === 2
    && ps.items.some(x => x.mar === 'BRAVO' && x.salle === '3') && ps.items.some(x => x.mar === 'ALPHA' && x.salle === '4'), ps);
  const ov2 = JSON.parse(w.eval('JSON.stringify(_localOverrides)'));
  V('… BR posé en consultation, AL laissé en consultation (aucun MAR retiré)', ov2[lun] && ov2[lun].BRAVO.am === 'CS-VIS' && !ov2[lun].ALPHA, ov2);
  // (12/12/2026) Choix à la main dans l'onglet : la liste du secteur, le choix gardé, effacé après application.
  w.eval(`_localOverrides = {}; _batchPending = {}; _pc.forces = {}; _pc.donnees.lignes = ${JSON.stringify([{ consult: lun, per: 'am', salle: '3', secteur: 'VIS', bloc: plus(lun, 8), nb: 2 }])}; _pc.res = null; _pcCalculer();`);
  const chg = w.document.querySelector('#pcCorps .pc-chg');
  V('choix à la main : les initiales proposées se touchent', !!chg);
  chg.click();
  const optsA = [...w.document.querySelectorAll('.pc-opt[data-id]')].map(b => b.dataset.id).sort();
  V('… la liste ne contient que les MAR du viscéral ce jour-là (AL qui tient la consultation, BR)', JSON.stringify(optsA) === '["ALPHA","BRAVO"]', optsA);
  V('… avec le motif des autres (CH en orthopédie, DE en ORL)', /CH — placé en orthopédie/.test(w.document.body.textContent) && /DE — placé en ORL/.test(w.document.body.textContent));
  w.document.querySelector('.pc-opt[data-id="ALPHA"]').click();
  w.document.querySelector('[data-a=oui]').click();
  V('… AL gardé à la main : ligne « choix manuel », plus rien à poser pour elle', /choix manuel/.test(txt()) && /le calcul proposait BR/.test(txt()) && w.document.getElementById('pcRaz').style.display === '', txt());
  w.document.getElementById('pcRaz').click();
  V('… « Revenir aux propositions » : BR revient', !/choix manuel/.test(txt()) && w.document.getElementById('pcRaz').style.display === 'none');
  /* (13/12/2026, responsable) Chaque secteur s'organise, le comité arbitre : état des secteurs en tête de l'onglet. */
  w.eval(`_localOverrides = {}; _batchPending = {}; _pc.forces = {}; _pc.filtre = ''; _pc.ouvert = false; _pc.donnees.lignes = ${JSON.stringify([
    { consult: lun, per: 'am', salle: '3', secteur: 'VIS', bloc: plus(lun, 8), nb: 2 }, { consult: plus(lun, 1), per: 'am', salle: '2', secteur: 'ORL', bloc: plus(lun, 9), nb: 1 }])};
    _pc.donnees.suivi = ${JSON.stringify({ valides: { ['ORL|' + lun]: { ini: 'DE', h: '2026-12-15T21:40' } }, arbitrages: [{ secteur: 'VIS', date: lun, per: 'am', ini: 'BR', h: '2026-12-17T19:02', msg: 'Il faudrait BR en consultation' }] })};
    _pc.res = null; _pcCalculer();`);
  const et = () => (corps.querySelector('.es-t') || { textContent: '' }).textContent.replace(/\s+/g, ' ');
  V('état des secteurs en tête : date limite, une ligne par secteur', /État des secteurs/.test(txt()) && /12 h/.test(txt()) && corps.querySelectorAll('.es-t tbody tr').length === 2, txt().slice(0, 400));
  V('… viscéral bloqué : le mot du secteur, qui et quand, « Arbitrer » et « Réglé »', /Viscéral\s*⛔ Bloqué/.test(et()) && /Il faudrait BR en consultation/.test(et()) && /BR/.test(et()) && /Arbitrer/.test(et()) && /Réglé/.test(et()), et());
  V('… ORL validé par DE, patients couverts', /ORL\s*✓ Validé/.test(et()) && /validé par DE le mar\. 15\/12 à 21 h 40/.test(et()) && /1\/1/.test(et()), et());
  V('… la proposition complète est repliée sous l\'état', !w.document.getElementById('pcProp').open);
  V('… une semaine validée par son secteur n\'est pas cochée : seul le viscéral partirait', w.document.getElementById('pcApp').textContent === 'Appliquer la sélection (1)', w.document.getElementById('pcApp').textContent);
  V('… la pastille de la semaine compte le secteur à arbitrer', /1/.test((corps.querySelector('.pc-sem.on i') || {}).textContent || ''));
  [...corps.querySelectorAll('.es-acts button')].find(b => /Arbitrer/.test(b.textContent)).click();
  V('« Arbitrer » : la proposition s\'ouvre sur le seul viscéral', w.document.getElementById('pcProp').open && /Secteur : Viscéral/.test(txt())
    && w.document.querySelectorAll('#pcCorps .pc-t tbody tr:not(.pc-jour)').length === 1, txt().slice(0, 500));
  w.eval('_pc.res.lignes.forEach(l => { if (l.aAppliquer && l.modifiable) l.coche = true; }); _pcBouton();');
  V('… même si l\'ORL est cochée, seules les lignes du viscéral sont appliquées', w.document.getElementById('pcApp').textContent === 'Appliquer la sélection (1)', w.document.getElementById('pcApp').textContent);
  w._arbAfficher(w.eval('_pc.donnees.suivi'));
  V('bandeau du planning et pastille de l\'onglet : 1 demande', w.document.getElementById('arbPastille').textContent === '1' && /Un secteur demande un arbitrage/.test(w.document.getElementById('arbBandeau').textContent)
    && /Viscéral/.test(w.document.getElementById('arbBandeau').textContent), w.document.getElementById('arbBandeau').textContent);
  [...corps.querySelectorAll('.es-msg button')].find(b => /Réglé/.test(b.textContent)).click();
  await new Promise(r => setTimeout(r, 150));
  const fa = envois.filter(e => e.action === 'fermerArbitrage').pop();
  V('« Réglé » : la demande est close (secteur, jour, demi-journée), bandeau et pastille s\'éteignent', fa && fa.secteur === 'VIS' && fa.date === lun && fa.per === 'am'
    && w.document.getElementById('arbPastille').style.display === 'none' && w.document.getElementById('arbBandeau').style.display === 'none' && !/Bloqué/.test(et()), { fa, et: et() });
  V('aucune erreur de script', !erreurs.length, erreurs.slice(0, 3));
  console.log(`\n${ok} ✓   ${ko} ✗`);
  if (ko) process.exit(1);
  process.exit(0);
})();
