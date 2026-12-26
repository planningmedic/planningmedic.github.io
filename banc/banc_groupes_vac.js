/* ═══ BANC — GROUPES DE PRIORITÉ DES VACANCES, ÉCRAN DU COMITÉ (26/12/2026) ═══
   L'écran montrait l'ordre de 2026 sans le dire, alors que le portail le fait
   tourner chaque année : ranger la liste en pensant à 2027 donnait un ordre
   décalé, un arrivant posé dernier devenait premier l'année suivante, un MAR parti
   gardait sa place et un MAR créé n'avait pas de groupe. Ici : le vrai code de la
   page, piloté au clavier, au glisser et au clic, et comparé au vrai serveur. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { JSDOM } = require('jsdom');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 220) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ad = lire('admin.html'), srv = lire('gas/indisponibilites.gs');
function fonction(src, nom) {
  let i = src.indexOf('function ' + nom + '('); if (i < 0) throw new Error(nom + ' introuvable');
  if (src.slice(i - 6, i) === 'async ') i -= 6;
  return src.slice(i, src.indexOf('\n}', i) + 2);
}
const carte = ad.slice(ad.indexOf('<div class="card" id="vgCarte">'), ad.indexOf('<div id="vgMsg"')) + '<div id="vgMsg"></div></div></div>';
const bloc = ad.slice(ad.indexOf('let vgAn = null'), ad.indexOf('/* (18/08/2026) previewCodes/sendCodes'));

const G = { A: ['A1','A2','A3','A4','A5','A6','A7'], B: ['B1','B2','B3','B4','B5','B6','B7'], C: ['C1','C2','C3','C4','C5','C6','C7'] };
function monde(plus) {
  const w = new JSDOM('<body>' + carte + '</body>', { runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.__envois = [];
  w.eval('var YEAR = 2026, ADMIN_CODE = "x", _tsEcritureVacances = 0, marData = [], groupesData = {A:[],B:[],C:[]};'
    + 'function toast(){} async function api(p){ __envois.push(JSON.parse(JSON.stringify(p))); return {success:true}; } async function loadVacances(){}\n'
    + bloc.replace(/^let /gm, 'var '));
  const mars = [].concat(G.A, G.B, G.C).map(id => ({ id, actif: true })).concat(plus || []);
  w.eval('marData = ' + JSON.stringify(mars) + '; groupesData = ' + JSON.stringify({ A: G.A.map(id => ({ id })), B: G.B.map(id => ({ id })), C: G.C.map(id => ({ id })) }) + '; vgLus = true; vgStaff = 2028; renderGroupes();');
  w.ordre = g => [...w.document.querySelectorAll('.vg-liste[data-g="' + g + '"] .vg-mar')].map(x => x.dataset.id);
  w.mar = id => w.document.querySelector('.vg-mar[data-id="' + id + '"]');
  w.touche = (id, key) => w.mar(id).dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }));
  w.txt = id => w.document.getElementById(id).textContent;
  return w;
}
/* L'ordre du VRAI serveur à partir de ce que la page enregistre. */
function serveur(groupes, an) {
  const L = [['GROUPE', 'MEDECIN_ID', 'ORDRE_2026']];
  ['A','B','C'].forEach(g => groupes[g].forEach((m, i) => L.push([g, m.id, i + 1])));
  const c = vm.createContext({ SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => ({ getDataRange: () => ({ getValues: () => L }) }) }) } });
  vm.runInContext(fonction(srv, 'getOrdreVacances'), c);
  return JSON.parse(JSON.stringify(vm.runInContext('getOrdreVacances(null, [' + an + '])', c))).annees[0].groupes;
}
const eg = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  console.log('\n═══ 1. L\'année affichée ═══');
  let w = monde();
  V('le titre dit l\'année en cours', w.txt('vgTitre') === 'Groupes de priorité : ordre 2026' && w.txt('vgSous') === 'Année en cours', w.txt('vgTitre'));
  V('trois années au choix', eg([...w.document.querySelectorAll('#vgAns button')].map(b => b.textContent), ['2026','2027','2028']));
  w.eval('vgAnnee(2027)');
  V('2027 : le dernier passe premier', eg(w.ordre('A'), ['A7','A1','A2','A3','A4','A5','A6']), w.ordre('A'));
  V('2027 est dit « Utilisé au staff vacances 2027 »', w.txt('vgSous') === 'Utilisé au staff vacances 2027');
  w.eval('vgAnnee(2028)');
  V('2028 est dit « Prochain staff vacances »', w.txt('vgSous') === 'Prochain staff vacances');
  const memes = [2026,2027,2028,2029,2030,2033,2034].every(an => { w.eval('vgAn=' + an + ';renderGroupes()'); const s = serveur(w.groupesData, an); return ['A','B','C'].every(g => eg(w.ordre(g), s[g])); });
  V('l\'écran et le serveur donnent le même ordre, de 2026 à 2034', memes);
  let allerRetour = true;
  for (let n = 0; n <= 9; n++) for (let an = 2026; an <= 2045; an++) { const l = Array.from({ length: n }, (_, i) => 'M' + i); if (!eg(w.eval('vgBase(vgOrdre(' + JSON.stringify(l) + ',' + an + '),' + an + ')'), l)) allerRetour = false; }
  V('aller-retour année → base 2026 exact, de 0 à 9 MAR, 2026 à 2045', allerRetour);

  console.log('\n═══ 2. Ce qu\'on voit est ce qu\'on enregistre ═══');
  w = monde(); w.eval('vgAnnee(2028)');
  w.touche('B6', 'ArrowLeft');
  V('un MAR change de groupe : dernier de l\'année affichée', w.ordre('A').indexOf('B6') === 7 && w.ordre('B').length === 6, w.ordre('A'));
  V('la phrase le dit', /B6 : 8e du groupe A en 2028\. Pas encore enregistré\./.test(w.txt('vgMsg')), w.txt('vgMsg'));
  V('rien n\'est parti au serveur', w.__envois.length === 0);
  const vu = { A: w.ordre('A'), B: w.ordre('B'), C: w.ordre('C') };
  await w.eval('saveGroupes()');
  V('l\'enregistrement part une fois', w.__envois.length === 1 && w.__envois[0].action === 'saveGroupes');
  V('le serveur rend pour 2028 exactement l\'écran', eg(serveur(w.__envois[0].groupes, 2028), vu));
  V('contre-preuve : la liste écrite telle quelle (avant) donnerait un autre ordre', !eg(serveur({ A: vu.A.map(id => ({ id })), B: vu.B.map(id => ({ id })), C: vu.C.map(id => ({ id })) }, 2028), vu));
  w.touche('A7', 'ArrowDown');
  V('monter / descendre d\'un rang au clavier', w.ordre('A').indexOf('A7') === 2, w.ordre('A'));

  console.log('\n═══ 3. Glisser ═══');
  w = monde();
  const rect = (l, t, r, b) => () => ({ left: l, top: t, right: r, bottom: b, height: b - t, width: r - l });
  const placer = () => { [...w.document.querySelectorAll('.vg-col')].forEach((c, k) => { c.getBoundingClientRect = rect(k * 200, 0, k * 200 + 190, 400); [...c.querySelectorAll('.vg-mar')].forEach(m => { m.getBoundingClientRect = function () { const i = [...m.parentNode.children].indexOf(m); return { left: 0, right: 0, top: 40 + i * 40, bottom: 80 + i * 40, height: 40 }; }; }); }); };
  const pt = (type, el, x, y, p) => { const e = new w.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }); Object.defineProperty(e, 'pointerType', { value: p || 'mouse' }); Object.defineProperty(e, 'pointerId', { value: 1 }); el.dispatchEvent(e); };
  placer(); const cc = w.document.getElementById('vgCarte');
  pt('pointerdown', w.mar('A1'), 10, 60); pt('pointermove', cc, 250, 45); pt('pointerup', cc, 250, 45);
  V('A1 glissé en tête du groupe B', eg(w.ordre('B').slice(0, 2), ['A1','B1']) && w.ordre('A').length === 6, w.ordre('B'));
  placer(); pt('pointerdown', w.mar('A2'), 10, 60, 'touch'); pt('pointermove', cc, 250, 45, 'touch'); pt('pointerup', cc, 250, 45, 'touch');
  V('au doigt, hors de la poignée : rien ne bouge (la page défile)', w.ordre('A')[0] === 'A2');
  pt('pointerdown', w.mar('A2').querySelector('.vg-poignee'), 10, 60, 'touch'); pt('pointermove', cc, 250, 45, 'touch'); pt('pointerup', cc, 250, 45, 'touch');
  V('au doigt, par la poignée : le MAR se déplace', w.ordre('B')[0] === 'A2', w.ordre('B'));

  console.log('\n═══ 4. Un départ ═══');
  w = monde(); w.eval('marData.find(m => m.id === "A3").actif = false; marData.find(m => m.id === "C2").dateFin = "2027-06-30"; renderGroupes()');
  V('le MAR parti est barré, avec « Retirer »', w.mar('A3').classList.contains('parti') && !!w.mar('A3').querySelector('.vg-retirer'));
  V('celui qui part en 2027 ne l\'est pas encore en 2027…', (w.eval('vgAnnee(2027)'), !w.mar('C2').classList.contains('parti')));
  V('…mais l\'est en 2028', (w.eval('vgAnnee(2028)'), w.mar('C2').classList.contains('parti')));
  const avant = w.ordre('A').filter(x => x !== 'A3');
  w.eval('vgRetirer("A3")');
  V('retiré : les autres gardent leur ordre en 2028', eg(w.ordre('A'), avant), w.ordre('A'));
  V('un MAR parti ne revient pas dans « Sans groupe »', !w.mar('A3'));

  console.log('\n═══ 5. Une arrivée ═══');
  w = monde([{ id: 'NEUF', actif: true }, { id: 'VIEUX', actif: false }]);
  V('le MAR sans groupe est montré, l\'inactif non', eg(w.ordre(''), ['NEUF']), w.ordre(''));
  await w.eval('vgAccueillir("NEUF")');
  V('après création : ordre du prochain staff, nouveau mis en avant', w.txt('vgTitre').endsWith('2028') && w.mar('NEUF').classList.contains('nouveau'));
  w.eval('marData.find(m => m.id === "A3").actif = false; renderGroupes()');
  const rang = w.ordre('A').indexOf('A3'), autres = w.ordre('A').filter(x => x !== 'A3');
  w.touche('NEUF', 'ArrowUp'); while (w.ordre('A').indexOf('NEUF') > rang) w.touche('NEUF', 'ArrowUp');
  w.eval('vgRetirer("A3")');
  V('le remplaçant prend exactement la place du partant, les autres ne bougent pas', w.ordre('A').indexOf('NEUF') === rang && eg(w.ordre('A').filter(x => x !== 'NEUF'), autres), w.ordre('A'));
  V('« Sans groupe » disparaît quand tout le monde est placé', w.document.getElementById('vgSans').innerHTML === '');
  V('la fiche créée mène aux groupes', /if \(data\.created && medecin\.actif\) await vgAccueillir\(medecin\.id\);/.test(fonction(ad, 'saveMAR')));
  V('la liste de l\'équipe relue redessine les groupes', /renderGroupes\(\);/.test(fonction(ad, 'renderEquipe')));

  console.log('\n═══ 6. L\'année du prochain staff ═══');
  const st = (y, d, a) => w.eval('YEAR=' + y + ';vgAnneeStaff(' + JSON.stringify(d) + ',' + JSON.stringify(a || null) + ')');
  const an = (...l) => ({ annees: l.map(y => ({ annee: y })) });
  V('gardes 2027 générées, campagne 2027 encore ouverte → 2028', st(2026, { anneeIndispos: 2027, staffFerme: true }, an(2026, 2027)) === 2028);
  V('campagne 2027 refermée, toujours en 2026 → 2028', st(2026, { anneeIndispos: 2026, staffFerme: true }, an(2026, 2027)) === 2028);
  V('campagne 2028 ouverte, gardes pas générées → 2028', st(2027, { anneeIndispos: 2028, staffFerme: false }, an(2026, 2027)) === 2028);
  V('gardes 2028 générées → 2029', st(2027, { anneeIndispos: 2028, staffFerme: true }, an(2027, 2028)) === 2029);
  w = monde(); w.eval('vgLus = false'); await w.eval('saveGroupes()');
  V('groupes pas chargés : l\'enregistrement est refusé', w.__envois.length === 0);
  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.log('  ✗ ' + e.stack); process.exit(1); });
