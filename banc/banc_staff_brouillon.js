/* ═══ BANC — STAFF VACANCES : LE BROUILLON (09/12/2026) ══════════════════════
   Défaut vécu par le responsable : des cases cliquées au staff, un geste qui
   recharge la page, tout est perdu — les clics ne vivaient qu'en mémoire
   jusqu'à « Valider et verrouiller ».
   Ce banc rejoue le geste : cliquer, recharger (nouvelle page, même appareil),
   reprendre. Il vérifie aussi ce que le brouillon ne doit JAMAIS faire :
   écraser ce que le serveur a reçu entre-temps, ou ressortir une autre année.
   Les fonctions sont EXTRAITES de staff.html, jamais recopiées. */
const fs = require('fs'), vm = require('vm'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 190) : '')); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'staff.html'), 'utf8');
function extraire(nom) {
  const i = src.indexOf('function ' + nom + '(');
  if (i < 0) throw new Error(nom + ' introuvable');
  let p = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') p++; else if (src[j] === '}') { p--; if (!p) break; } }
  return src.slice(i, j + 1);
}
function ligne(debut) {
  const i = src.indexOf(debut);
  if (i < 0) throw new Error(debut + ' introuvable');
  return src.slice(i, src.indexOf('\n', i));
}
const FONCTIONS = ['brouillonFiger', 'estNonEnregistre', 'brouillonCases', 'brouillonLire', 'brouillonOublier', 'majBrouillon',
  'brouillonNoter', 'brouillonUtile', 'brouillonProposer', 'brouillonFermerBandeau', 'brouillonReprendre', 'brouillonAbandonner',
  'brouillonAvantDepart', 'estJsStaff', 'toggleDay'];

/* L'appareil : son stockage survit aux rechargements, pas la mémoire de la page. */
const appareil = { donnees: {}, getItem(k) { return k in this.donnees ? this.donnees[k] : null; }, setItem(k, v) { this.donnees[k] = String(v); }, removeItem(k) { delete this.donnees[k]; } };

/* Une « page » = un contexte neuf, chargé avec ce que le serveur livre. */
function ouvrirPage(serveur, opts) {
  opts = opts || {};
  const elements = {};
  const el = id => elements[id] || (elements[id] = { style: {}, textContent: '' });
  const ctx = vm.createContext({ Date, Set, String, Object, Number, Math, Array, RegExp, JSON, console,
    localStorage: opts.stockage === undefined ? appareil : opts.stockage,
    document: { getElementById: el } });
  ctx.elements = elements;
  ctx.medecins = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];
  ctx.currentYear = opts.annee || 2028;
  ctx.saisies = JSON.parse(JSON.stringify(serveur));
  ['A', 'B', 'C'].forEach(id => { if (!ctx.saisies[id]) ctx.saisies[id] = {}; });
  ctx.locked = {}; ['A', 'B', 'C'].forEach(id => { ctx.locked[id] = {}; Object.keys(ctx.saisies[id]).forEach(d => { ctx.locked[id][d] = true; }); });
  ctx.congesLongs = opts.cl || {}; ctx.demiVac = {};
  ctx.toasts = []; ctx.showToast = m => ctx.toasts.push(m);
  ctx.horsAnneePlanning = d => d < '2028-01-03' || d > '2028-12-31';
  ctx.isScolaire = () => false; ctx.estChome = () => false; ctx.vacHS = false; ctx.currentType = 'VAC';
  ctx.updateStatsBar = () => {}; ctx.renderCurrent = () => {}; ctx.majBandeauVerrou = () => {};
  ctx.confirm = () => true; ctx.formatDay = d => d;
  ctx.STAFF_FERME = false; ctx.jourSousSeuilPresence = () => false;   // (09/12/2026) fermeture et présents prévus : banc_staff_presents.js
  vm.runInContext('var JS_STAFF = null;', ctx);
  vm.runInContext(ligne('const estDemiVac='), ctx);
  vm.runInContext(ligne('const estCL='), ctx);
  vm.runInContext(ligne('let baseSaisies='), ctx);
  vm.runInContext(ligne('let brouillonEnAttente='), ctx);
  vm.runInContext(ligne('const BROUILLON_CLE='), ctx);
  vm.runInContext(ligne('const BROUILLON_VIE_MS='), ctx);
  FONCTIONS.forEach(f => vm.runInContext(extraire(f), ctx));
  // ce que fait la fin du chargement de la page
  vm.runInContext('brouillonFiger();brouillonProposer();majBrouillon();', ctx);
  return ctx;
}
const bandeau = c => c.elements.brouillonBandeau && c.elements.brouillonBandeau.style.display === 'flex';
const pastille = c => (c.elements.brouillonPill && c.elements.brouillonPill.style.display === 'inline-flex') ? c.elements.brouillonPill.textContent : '';

console.log('\n— 1. Cliquer, recharger, reprendre —');
const SERVEUR = { A: { '2028-03-06': 'VAC' }, B: {}, C: {} };
let p1 = ouvrirPage(SERVEUR);
V('page neuve : ni bandeau ni pastille', !bandeau(p1) && pastille(p1) === '');
p1.toggleDay('B', '2028-03-07');
p1.toggleDay('C', '2028-03-08');
V('deux clics : la pastille annonce 2 cases non enregistrées', pastille(p1) === '2 cases non enregistrées', pastille(p1));
V('les deux cases sont notées sur l\'appareil', Object.keys(JSON.parse(appareil.donnees.pmStaffBrouillon).cases).length === 2, appareil.donnees);
V('seules les cases changées sont notées, pas la grille (la VAC de A n\'y est pas)', !/2028-03-06/.test(appareil.donnees.pmStaffBrouillon));
V('la case cliquée est reconnue non enregistrée, la VAC du serveur ne l\'est pas', p1.estNonEnregistre('B', '2028-03-07') && !p1.estNonEnregistre('A', '2028-03-06'));

let p2 = ouvrirPage(SERVEUR);   // rechargement : mémoire vide, même appareil
V('après rechargement : la grille est celle du serveur', !p2.saisies.B['2028-03-07'] && !p2.saisies.C['2028-03-08']);
V('après rechargement : le bandeau propose les 2 cases', bandeau(p2) && p2.elements.brouillonN.textContent === '2 cases non enregistrées retrouvées', p2.elements.brouillonN);
p2.brouillonReprendre();
V('Reprendre : les 2 cases reviennent', p2.saisies.B['2028-03-07'] === 'VAC' && p2.saisies.C['2028-03-08'] === 'VAC', p2.saisies);
V('Reprendre : bandeau fermé, pastille à 2', !bandeau(p2) && pastille(p2) === '2 cases non enregistrées', pastille(p2));
V('Reprendre : un message dit de valider', /pensez à valider/.test(p2.toasts.join(' ')), p2.toasts);

console.log('\n— 2. Retirer une case enregistrée se note aussi —');
p2.toggleDay('A', '2028-03-06');   // case verrouillée : confirm() = oui
V('la VAC de A retirée compte comme case non enregistrée (3)', pastille(p2) === '3 cases non enregistrées', pastille(p2));
let p3 = ouvrirPage(SERVEUR);
p3.brouillonReprendre();
V('après rechargement et reprise : la VAC de A est de nouveau retirée', !p3.saisies.A['2028-03-06'] && p3.estNonEnregistre('A', '2028-03-06'), p3.saisies.A);
V('la case reprise n\'est plus verrouillée', p3.locked.A['2028-03-06'] === false, p3.locked.A);

console.log('\n— 3. Valider vide le brouillon —');
vm.runInContext('brouillonFiger();brouillonNoter();', p3);   // ce que fait la validation réussie
V('après validation : rien sur l\'appareil', !('pmStaffBrouillon' in appareil.donnees), appareil.donnees);
V('après validation : pastille éteinte', pastille(p3) === '', pastille(p3));
V('une page neuve ne propose plus rien', !bandeau(ouvrirPage(SERVEUR)));

console.log('\n— 4. Le brouillon n\'écrase pas ce que le serveur a reçu entre-temps —');
let p4 = ouvrirPage(SERVEUR);
p4.toggleDay('B', '2028-04-03'); p4.toggleDay('B', '2028-04-04');
const SERVEUR2 = { A: { '2028-03-06': 'VAC' }, B: { '2028-04-03': 'VAC', '2028-04-10': 'FORM' }, C: {} };   // un autre a enregistré le 03/04 et posé le 10/04
let p5 = ouvrirPage(SERVEUR2);
V('une case devenue identique au serveur n\'est plus proposée (1 case, pas 2)', bandeau(p5) && /^1 case /.test(p5.elements.brouillonN.textContent), p5.elements.brouillonN);
p5.brouillonReprendre();
V('la FORM posée par un autre entre-temps est toujours là', p5.saisies.B['2028-04-10'] === 'FORM', p5.saisies.B);
V('la case du brouillon est reposée par-dessus', p5.saisies.B['2028-04-04'] === 'VAC', p5.saisies.B);
vm.runInContext('brouillonFiger();brouillonNoter();', p5);

console.log('\n— 5. Ce qui ne doit pas ressortir —');
let p6 = ouvrirPage(SERVEUR); p6.toggleDay('C', '2028-05-09');
V('une autre année ne voit pas ce brouillon', !bandeau(ouvrirPage(SERVEUR, { annee: 2029 })));
V('un congé long arrivé entre-temps : la case n\'est pas reposée', !bandeau(ouvrirPage(SERVEUR, { cl: { C: { '2028-05-09': true } } })));
appareil.donnees.pmStaffBrouillon = JSON.stringify({ annee: 2028, t: Date.now() - 31 * 86400000, cases: { 'C|2028-05-09': 'VAC' } });
V('un brouillon de plus de 30 jours est ignoré', !bandeau(ouvrirPage(SERVEUR)));
appareil.donnees.pmStaffBrouillon = JSON.stringify({ annee: 2028, t: Date.now(), cases: { 'Z|2028-05-09': 'VAC', 'C|2028-05-10': 'TP', 'C|2027-12-30': 'VAC', 'C': 'VAC' } });
V('médecin inconnu, code étranger, jour hors année, clé abîmée : rien n\'est proposé', !bandeau(ouvrirPage(SERVEUR)));
appareil.donnees.pmStaffBrouillon = '{abîmé';
V('un stockage illisible ne casse pas la page', !bandeau(ouvrirPage(SERVEUR)));
delete appareil.donnees.pmStaffBrouillon;

console.log('\n— 6. Un clic avant de répondre au bandeau ne perd pas les cases retrouvées —');
let p7 = ouvrirPage(SERVEUR); p7.toggleDay('B', '2028-06-05');
let p8 = ouvrirPage(SERVEUR);
p8.toggleDay('C', '2028-06-06');   // clic alors que le bandeau attend
V('la case retrouvée est toujours notée sur l\'appareil', /B\|2028-06-05/.test(appareil.donnees.pmStaffBrouillon) && /C\|2028-06-06/.test(appareil.donnees.pmStaffBrouillon), appareil.donnees);
p8.brouillonReprendre();
V('Reprendre après ce clic : les deux cases sont là', p8.saisies.B['2028-06-05'] === 'VAC' && p8.saisies.C['2028-06-06'] === 'VAC', p8.saisies);
let p9 = ouvrirPage(SERVEUR);
p9.brouillonAbandonner();
V('Abandonner : bandeau fermé, plus rien sur l\'appareil', !bandeau(p9) && !('pmStaffBrouillon' in appareil.donnees), appareil.donnees);
V('Abandonner : la grille reste celle du serveur', !p9.saisies.B['2028-06-05'] && !p9.saisies.C['2028-06-06']);

console.log('\n— 7. Quitter la page —');
let p10 = ouvrirPage(SERVEUR);
let ev = { arrete: false, preventDefault() { this.arrete = true; } };
p10.brouillonAvantDepart(ev);
V('rien en attente : le départ n\'est pas retenu', !ev.arrete && ev.returnValue === undefined);
p10.toggleDay('B', '2028-07-03');
ev = { arrete: false, preventDefault() { this.arrete = true; } };
p10.brouillonAvantDepart(ev);
V('une case en attente : le navigateur demande confirmation', ev.arrete && ev.returnValue === '');
delete appareil.donnees.pmStaffBrouillon;

console.log('\n— 8. Appareil sans stockage —');
const casse = { getItem() { throw new Error('interdit'); }, setItem() { throw new Error('interdit'); }, removeItem() { throw new Error('interdit'); } };
let p11 = ouvrirPage(SERVEUR, { stockage: casse });
let leve = false; try { p11.toggleDay('B', '2028-08-01'); } catch (e) { leve = true; }
V('le clic se pose quand même, sans erreur', !leve && p11.saisies.B['2028-08-01'] === 'VAC');
V('la pastille compte quand même la case', pastille(p11) === '1 case non enregistrée', pastille(p11));

console.log('\n— 9. Branchements dans la page —');
V('toggleDay note le brouillon après chaque changement', /else saisies\[marId\]\[date\]=currentType;\s*brouillonNoter\(\);/.test(src));
V('le chargement fige la base puis propose le brouillon', /brouillonFiger\(\);\s*if\(STAFF_FERME\)\{brouillonFermerBandeau\(\);majBrouillon\(\);\}\s*else\{brouillonProposer\(\);majBrouillon\(\);\}/.test(src));
V('la validation réussie fige la base et vide le brouillon', /locked\[m\.id\]\[date\]=true;\}\);\s*\}\);\s*brouillonFiger\(\);brouillonNoter\(\);/.test(src));
V('le bandeau et la pastille existent dans la page', src.includes('id="brouillonBandeau"') && src.includes('id="brouillonPill"') && src.includes('onclick="brouillonReprendre()"') && src.includes('onclick="brouillonAbandonner()"'));
V('le départ de la page est surveillé', src.includes("addEventListener('beforeunload',brouillonAvantDepart)"));
V('la grille marque les cases non enregistrées', /estNonEnregistre\(m\.id,date\)/.test(src) && /estNonEnregistre\(m\.id,p\.date\)/.test(src));
V('le brouillon n\'appelle jamais le serveur', !/apiCall|fetch\(/.test(FONCTIONS.filter(f => /^brouillon|^maj/.test(f)).map(extraire).join('\n')));

console.log('\nbanc_staff_brouillon : ' + ok + ' ✓, ' + ko + ' ✗');
process.exit(ko ? 1 : 0);
