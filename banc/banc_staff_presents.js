/* ═══ BANC — STAFF VACANCES : PRÉSENTS PRÉVUS ET FERMETURE (09/12/2026) ══════
   Défaut trouvé en production sur le planning 2027 : 21 jours sous le vert hors
   vacances scolaires, jusqu'à 11 présents le vendredi d'un pont de janvier,
   tous posés au staff sans aucun signal. Hors périodes scolaires, la grille
   n'avait aucune couleur, et son chiffre ne comptait ni les temps partiels ni
   les deux sorties de garde.
   Second défaut, trouvé en relisant : le staff s'ouvre à toute date par son
   adresse, et « Valider » réécrivait INDISPOS d'une année déjà générée.
   Ce banc rejoue le pont de janvier (chiffres fictifs, mêmes proportions) et
   les deux fermetures (page, serveur). Fonctions EXTRAITES, jamais recopiées. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const stubs = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 200) : '')); } };
const src = fs.readFileSync(path.join(__dirname, '..', 'staff.html'), 'utf8');
function extraire(nom) {
  const i = src.indexOf('function ' + nom + '(');
  if (i < 0) throw new Error(nom + ' introuvable');
  let p = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') p++; else if (src[j] === '}') { p--; if (!p) break; } }
  return src.slice(i, j + 1);
}
function ligne(debut) { const i = src.indexOf(debut); if (i < 0) throw new Error(debut + ' introuvable'); return src.slice(i, src.indexOf('\n', i)); }

/* 23 médecins comptés + 1 hors effectif, comme le service. */
function page(opts) {
  opts = opts || {};
  const elements = {};
  const ctx = vm.createContext({ Date, Set, String, Object, Number, Math, Array, RegExp, JSON, console,
    document: { getElementById: id => elements[id] || (elements[id] = { style: {}, innerHTML: '', textContent: '' }) } });
  ctx.elements = elements;
  ctx.medecins = [];
  for (let i = 1; i <= 23; i++) ctx.medecins.push({ id: 'M' + String(i).padStart(2, '0') });
  ctx.medecins.push({ id: 'CHEF', horsEffectif: true });
  ctx.medecins[6].tpJoursFixes = 'JEU,VEN';              // M07 : temps partiel fixe jeudi et vendredi
  ctx.medecins[21].dateFin = '2028-03-01';               // M22 : fin de contrat au 1er mars
  ctx.medecins[22].dateDebut = '2028-06-01';             // M23 : arrive en juin
  ctx.currentYear = 2028; ctx.currentType = 'VAC'; ctx.vacHS = true;
  ctx.saisies = {}; ctx.locked = {}; ctx.congesLongs = {}; ctx.demiVac = {}; ctx.autresAbs = {};
  ctx.medecins.forEach(m => { ctx.saisies[m.id] = {}; ctx.locked[m.id] = {}; ctx.autresAbs[m.id] = {}; });
  ctx.joursFeries = new Set(['2028-01-27']);             // jeudi férié : le vendredi 28 fait le pont
  ctx.periodes = [{ nom: 'Hiver', debut: '2028-02-19', fin: '2028-03-05', seuil: 8 }];
  ctx.toasts = []; ctx.showToast = m => ctx.toasts.push(m);
  ctx.questions = []; ctx.reponse = true; ctx.confirm = q => { ctx.questions.push(q); return ctx.reponse; };
  ctx.horsAnneePlanning = d => d < '2028-01-03' || d > '2028-12-31';
  ctx.updateStatsBar = () => {}; ctx.renderCurrent = () => {}; ctx.majBandeauVerrou = () => {}; ctx.brouillonNoter = () => {};
  ctx.estJsStaff = () => false;
  ctx.JOURS_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  vm.runInContext('var JS_STAFF=null; var STAFF_FERME=' + (opts.ferme ? 'true' : 'false') + '; var SEUILS_PRESENCE={alerte:13,confort:15}; var jourDetail=null;', ctx);
  [ligne('const estDemiVac='), ligne('const estCL='), ligne('const JOURS_CODE='), ligne('const ANCRE_2SUR2 ='), ligne('const SORTIES_DE_GARDE='), ligne('const ABSENCES_AUTRES=')]
    .forEach(l => vm.runInContext(l, ctx));
  ['isWeekend', 'estChome', 'isScolaire', 'formatDay', 'estJourFixe', 'semaineOff2sur2', 'sousContrat', 'presentsDetail', 'presentsPrevus',
    'niveauPresence', 'jourSousSeuilPresence', 'voirDetailJour', 'majDetailJour', 'majStaffFerme', 'toggleDay']
    .forEach(f => vm.runInContext(extraire(f), ctx));
  return ctx;
}
const poser = (c, ids, date, code) => ids.forEach(n => { c.saisies['M' + String(n).padStart(2, '0')][date] = code || 'VAC'; });

console.log('\n— 1. Le compte d\'un jour ordinaire —');
let c = page();
c.congesLongs.M15 = { '2028-01-10': true, '2028-01-13': true, '2028-01-26': true, '2028-01-28': true };
let d = c.presentsDetail('2028-01-10');   // lundi
V('lundi : 22 sous contrat (23 moins celui qui arrive en juin), hors effectif jamais compté', d.effectif === 22, d);
V('lundi : 22 − 1 congé long − 2 sorties de garde = 19 présents', d.presents === 19 && d.cl === 1 && d.gardes === 2, d);
d = c.presentsDetail('2028-01-13');       // jeudi
V('jeudi : le temps partiel fixe retire un présent de plus (18)', d.presents === 18 && d.fixe === 1, d);
V('après la fin de contrat du 1er mars : un médecin de moins sous contrat', c.presentsDetail('2028-03-06').effectif === 21, c.presentsDetail('2028-03-06'));
V('en juin, l\'arrivant est compté', c.presentsDetail('2028-06-05').effectif === 22, c.presentsDetail('2028-06-05'));

console.log('\n— 2. Ce que le staff ne comptait pas —');
c.autresAbs.M03['2028-01-10'] = 'TP'; c.autresAbs.M04['2028-01-10'] = 'CP';
V('un temps partiel et un congé posés pendant la campagne comptent absents (17)', c.presentsPrevus('2028-01-10') === 17, c.presentsDetail('2028-01-10'));
c.demiVac.M05 = { '2028-01-10': 'VM' };
V('une demi-journée de vacances reste présente, comme au portail', c.presentsPrevus('2028-01-10') === 17);
poser(c, [7], '2028-01-13');
V('des vacances posées sur un jour fixe de temps partiel ne retirent personne en plus', c.presentsPrevus('2028-01-13') === 18, c.presentsDetail('2028-01-13'));
poser(c, [8], '2028-01-13', 'FORM');
V('une formation retire un présent, comme une vacance', c.presentsPrevus('2028-01-13') === 17);

console.log('\n— 3. Les couleurs —');
V('15 et plus : vert', c.niveauPresence(15) === 'ok' && c.niveauPresence(19) === 'ok');
V('13 et 14 : orange', c.niveauPresence(13) === 'warn' && c.niveauPresence(14) === 'warn');
V('moins de 13 : rouge', c.niveauPresence(12) === 'hot');
vm.runInContext('SEUILS_PRESENCE={alerte:12,confort:16};', c);
V('les seuils suivent ceux reçus du serveur (12 et 16)', c.niveauPresence(15) === 'warn' && c.niveauPresence(12) === 'warn' && c.niveauPresence(11) === 'hot');
vm.runInContext('SEUILS_PRESENCE={alerte:13,confort:15};', c);
V('un jour travaillé hors période scolaire reçoit la couleur', c.jourSousSeuilPresence('2028-01-10') === true);
V('un jour de période scolaire garde le seuil de sa période', c.jourSousSeuilPresence('2028-02-21') === false);
V('un férié et un week-end n\'ont pas de couleur de présence', c.jourSousSeuilPresence('2028-01-27') === false && c.jourSousSeuilPresence('2028-01-15') === false);

console.log('\n— 4. Le pont de janvier, rejoué —');
/* Vendredi 28 : 22 − 1 CL − 2 gardes − 1 fixe = 18. Cinq vacances → 13 (orange). */
poser(c, [1, 2, 3, 4, 5], '2028-01-28');
V('5 vacances sur le pont : 13 présents, orange, aucune question posée jusque-là', c.presentsPrevus('2028-01-28') === 13 && c.niveauPresence(13) === 'warn' && c.questions.length === 0);
c.reponse = false;
c.toggleDay('M06', '2028-01-28');
V('la 6e ferait 12 : la page demande confirmation', c.questions.length === 1 && /passerait à 12 présents/.test(c.questions[0]) && /sous 13/.test(c.questions[0]), c.questions);
V('« Annuler » : rien n\'est posé', !c.saisies.M06['2028-01-28'] && c.presentsPrevus('2028-01-28') === 13, c.saisies.M06);
c.reponse = true;
c.toggleDay('M06', '2028-01-28');
V('« Poser quand même » : la vacance est posée, 12 présents, rouge', c.saisies.M06['2028-01-28'] === 'VAC' && c.presentsPrevus('2028-01-28') === 12 && c.niveauPresence(12) === 'hot');
const nq = c.questions.length;
c.toggleDay('M06', '2028-01-28');
V('retirer une absence ne pose aucune question', c.questions.length === nq && !c.saisies.M06['2028-01-28']);
c.toggleDay('M07', '2028-01-28');
V('poser sur un jour fixe de temps partiel : aucune question, personne de retiré', c.questions.length === nq && c.presentsPrevus('2028-01-28') === 13, c.questions.slice(nq));
c.toggleDay('M09', '2028-01-10');
V('un jour qui reste au-dessus de l\'alerte : aucune question', c.questions.length === nq && c.saisies.M09['2028-01-10'] === 'VAC');
/* Contre-preuve : l'ancien chiffre du staff ne voyait rien. */
vm.runInContext(extraire('countForDay'), c);
V('contre-preuve : l\'ancien compte n\'affichait que les absents saisis, sans seuil hors période', c.countForDay('2028-01-28') === 7 && /const ten=isFormMode\?\(presCouleur/.test(src), c.countForDay('2028-01-28'));

console.log('\n— 5. Le détail du compte —');
c.voirDetailJour('2028-01-28'); c.majDetailJour(true);
const h = c.elements.detailJour.innerHTML;
V('le détail décompose le chiffre', /22 médecins sous contrat/.test(h) && /1 congé long/.test(h) && /2 sorties de garde réservées/.test(h) && /6 vacances/.test(h) && !/temps partiel fixe/.test(h) && /13 présents prévus/.test(h), h);   // le médecin à jour fixe a une vacance ce jour-là : compté une seule fois
V('le détail rappelle la règle', /vert à partir de 15, alerte sous 13/.test(h));
c.majDetailJour(false);
V('hors des écrans concernés, le détail est masqué', c.elements.detailJour.style.display === 'none');

console.log('\n— 6. Staff fermé : la page —');
let f = page({ ferme: true });
f.toggleDay('M01', '2028-01-10');
V('aucun clic ne pose quoi que ce soit', !f.saisies.M01['2028-01-10'] && /consultation seule/.test(f.toasts.join(' ')), f.toasts);
f.majStaffFerme();
V('le bandeau explique pourquoi', f.elements.staffFerme.style.display === 'block' && /gardes 2028 sont générées/.test(f.elements.staffFerme.innerHTML), f.elements.staffFerme);
V('le bouton « Valider » disparaît', f.elements.btnValidate.style.display === 'none');
let o = page(); o.majStaffFerme();
V('staff ouvert : pas de bandeau, bouton visible', o.elements.staffFerme.style.display === 'none' && o.elements.btnValidate.style.display === '');
V('la validation est refusée par la page elle-même', /async function doValidate\(\)\{\s*if\(STAFF_FERME\)\{[^}]*return;\}/.test(src));
V('fermé seulement pour l\'année concernée', src.includes('STAFF_FERME=!!pRes.staffFerme && Number(pRes.anneeIndispos)===currentYear;'));
V('une copie rapide d\'avant le nouveau serveur est redemandée une fois', /if\(pRes\.staffFerme===undefined && pRes\.quotasConges!==undefined\)\{[\s\S]{0,160}apiCall\(\{action:'getVacancesConfig'\}\)/.test(src));

console.log('\n— 7. Staff fermé : le serveur (second rideau) —');
const GAS = path.join(__dirname, '..', 'gas', 'indisponibilites.gs');
function serveur(avecGardes) {
  const cl = new stubs.Classeur();
  cl.ajouter('INDISPOS_2028', [['MEDECIN', 'x', 'y'], ['JOUR', 'L', 'M'], ['N°', '10', '11'], ['M01', 'VAC', ''], ['M02', '', '']]);
  if (avecGardes) cl.ajouter('GARDES_2028', [['MEDECIN']]);
  const logs = [];
  const ctx = vm.createContext({ String, Object, Number, JSON, Set, Array, console,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ texte: t, setMimeType() { return this; } }) },
    getIndisposYear: () => 2028,
    reconstruireDatesHeaders: () => ['2028-01-10', '2028-01-11'],
    _fusionIndispos_: (existant, envoi) => Object.assign({}, envoi),
    _janvierSuivantDuComite_: () => 0, _tpRepublier_: () => {},
    logAction: m => logs.push(m),
    _deny: () => ({ texte: JSON.stringify({ success: false, error: 'refus' }) }),
    _error: m => ({ texte: JSON.stringify({ success: false, error: m }) }) });
  vm.runInContext(stubs.extraireFonction(GAS, '_act_saveIndisposBatch'), ctx);
  const rep = JSON.parse(ctx._act_saveIndisposBatch({ payload: { indispos: { M02: { '2028-01-11': 'VAC' } } }, user: { role: 'admin', id: 'X' } }).texte);
  return { rep, feuille: cl.getSheetByName('INDISPOS_2028').lignes, logs };
}
let s1 = serveur(false);
V('campagne ouverte (pas de GARDES_2028) : la validation écrit', s1.rep.success === true && s1.feuille[4][2] === 'VAC', s1);
let s2 = serveur(true);
V('gardes générées : la validation est refusée, avec la raison', s2.rep.success === false && /gardes 2028 sont générées/.test(s2.rep.error), s2.rep);
V('gardes générées : INDISPOS n\'a pas bougé d\'une case', s2.feuille[4][2] === '' && s2.feuille[3][1] === 'VAC' && s2.logs.length === 0, s2);
const srcGas = fs.readFileSync(GAS, 'utf8');
V('getVacancesConfig sert les seuils, l\'année et l\'état du staff', /seuilsPresence:seuilsPresence_\(\), anneeIndispos:anneeStaff, staffFerme:!!ss\.getSheetByName\(`GARDES_\$\{anneeStaff\}`\)/.test(srcGas));
/* (09/12/2026, soir) La fiche de la copie rapide est bâtie dans miroir.gs, pas par l'action :
   les champs ajoutés à l'action seule n'y étaient pas, et le staff redemandait la config au
   serveur à chaque ouverture (constaté dans la fiche en ligne, 7 champs, aucun des trois). */
const srcMiroir = fs.readFileSync(path.join(__dirname, '..', 'gas', 'miroir.gs'), 'utf8');
V('la fiche de la copie rapide porte aussi les trois champs du staff', /fiche\.seuilsPresence = seuilsStaff; fiche\.anneeIndispos = anneeStaff; fiche\.staffFerme = staffFerme;/.test(srcMiroir)
  && /staffFerme = !!ss\.getSheetByName\('GARDES_' \+ anneeStaff\);/.test(srcMiroir));
V('en cas d\'erreur de lecture, le champ reste absent : la page redemande au serveur', /staffFerme = undefined; \}/.test(srcMiroir) && /if \(staffFerme !== undefined\)/.test(srcMiroir));
V('un non-comité est toujours refusé avant tout', /function _act_saveIndisposBatch\(R\) \{\s*const \{[^}]*\} = R;\s*if \(user\.role !== 'admin'\) return _deny\(\);/.test(srcGas));

console.log('\n— 8. Branchements dans la page —');
V('l\'en-tête affiche les présents sur les écrans par mois, jours travaillés', src.includes("const pres=(isFormMode&&!we&&!estChome(date))?presentsPrevus(date):null;"));
V('l\'écran des périodes scolaires garde sa couleur d\'origine', src.includes("(' tension-'+(we?vivierClasse(viv):tension(date,seuil)))"));
V('les absences de campagne (TP, CTP, CP, A) sont lues au chargement', src.includes("if(ABSENCES_AUTRES[String(val).toUpperCase()]){autresAbs[m.id][date]=String(val).toUpperCase();return;}"));
V('les seuils viennent de la config, avec un repli égal à celui du serveur', src.includes('let SEUILS_PRESENCE={alerte:13,confort:15};') && /SEUILS_PRESENCE=\{alerte:Number\(pRes\.seuilsPresence\.alerte\)/.test(src));
V('le détail a sa place sous la grille', src.includes('id="detailJour"') && src.includes('majDetailJour(isFormMode);'));
V('staff fermé : le brouillon n\'est pas proposé', /if\(STAFF_FERME\)\{brouillonFermerBandeau\(\);majBrouillon\(\);\}/.test(src));

console.log('\nbanc_staff_presents : ' + ok + ' ✓, ' + ko + ' ✗');
process.exit(ko ? 1 : 0);
