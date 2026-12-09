/* ═══ BANC — STAFF VACANCES : DEUX MEMBRES DU COMITÉ EN MÊME TEMPS (09/12/2026) ═
   Défaut trouvé en relisant saveIndisposBatch : la page envoie la grille
   ENTIÈRE telle qu'elle l'a chargée ; pour les codes du comité, une date absente
   vaut retrait. Deux écrans ouverts : celui qui valide en second efface, sans
   message, ce que le premier vient d'enregistrer.
   Ce banc fait tourner le VRAI _act_saveIndisposBatch et le VRAI
   _fusionIndispos_ sur un onglet simulé, avec deux écrans. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const stubs = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 220) : '')); } };
const GAS = path.join(__dirname, '..', 'gas', 'indisponibilites.gs');
const ROUTEUR = fs.readFileSync(path.join(__dirname, '..', 'gas', 'Indispos.gs'), 'utf8');
const constante = nom => { const m = ROUTEUR.match(new RegExp('const ' + nom + ' = new Set\\([^;]*;')); if (!m) throw new Error(nom + ' introuvable'); return m[0]; };
const JOURS = ['2028-03-06', '2028-03-07', '2028-03-08', '2028-03-09', '2028-03-10'];

function service(sansPhotoCoteServeur) {
  const cl = new stubs.Classeur();
  cl.ajouter('INDISPOS_2028', [['MEDECIN'], ['JOUR'], ['N°'],
    ['A', 'VAC', '', '', 'INDISPO', ''],        // A : VAC le 06, une indispo perso le 09
    ['B', '', '', 'VM', '', ''],                // B : une demi-journée posée à la main le 08
    ['C', '', '', '', '', '']]);
  const logs = [];
  const ctx = vm.createContext({ String, Object, Number, JSON, Set, Array, console,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ texte: t, setMimeType() { return this; } }) },
    getIndisposYear: () => 2028, reconstruireDatesHeaders: () => JOURS.slice(),
    _janvierSuivantDuComite_: () => 0, _tpRepublier_: () => {}, logAction: m => logs.push(m),
    _deny: () => ({ texte: JSON.stringify({ success: false }) }), _error: m => ({ texte: JSON.stringify({ success: false, error: m }) }) });
  vm.runInContext(constante('CODES_COMITE') + constante('CODES_DEMI_VAC'), ctx);
  vm.runInContext(stubs.extraireFonction(GAS, '_fusionIndispos_'), ctx);
  let corps = stubs.extraireFonction(GAS, '_act_saveIndisposBatch');
  if (sansPhotoCoteServeur) corps = corps.replace("(payload.connus && typeof payload.connus === 'object') ? payload.connus : null", 'null');   // contre-preuve : l'ancien serveur
  vm.runInContext(corps, ctx);
  const feuille = () => { const o = {}; cl.getSheetByName('INDISPOS_2028').lignes.slice(3).forEach(l => { o[l[0]] = {}; JOURS.forEach((d, i) => { if (l[i + 1]) o[l[0]][d] = l[i + 1]; }); }); return o; };
  /* Un écran : ce que staff.html charge (VAC/FORM seulement), puis ce qu'il envoie. */
  const ouvrir = () => { const f = feuille(), photo = {}; Object.keys(f).forEach(id => { photo[id] = {}; Object.keys(f[id]).forEach(d => { if (f[id][d] === 'VAC' || f[id][d] === 'FORM') photo[id][d] = f[id][d]; }); });
    return { photo, saisies: JSON.parse(JSON.stringify(photo)) }; };
  const valider = (ecran, avecPhoto) => JSON.parse(ctx._act_saveIndisposBatch({ payload: Object.assign({ indispos: ecran.saisies }, avecPhoto === false ? {} : { connus: ecran.photo }), user: { role: 'admin', id: 'X' } }).texte);
  return { feuille, ouvrir, valider, logs };
}

console.log('\n— 1. Le défaut, rejoué sur l\'ancien serveur (contre-preuve) —');
{
  const s = service(true);
  const salle = s.ouvrir(), portable = s.ouvrir();          // deux écrans ouverts sur le même état
  portable.saisies.C['2028-03-07'] = 'VAC'; portable.saisies.C['2028-03-08'] = 'VAC'; portable.saisies.B['2028-03-10'] = 'FORM';
  s.valider(portable);
  salle.saisies.A['2028-03-07'] = 'VAC';
  s.valider(salle);
  const f = s.feuille();
  V('l\'ancien serveur efface les 3 cases du premier écran', !f.C['2028-03-07'] && !f.C['2028-03-08'] && !f.B['2028-03-10'], f);
}

console.log('\n— 2. Avec la photo : chacun garde ses cases —');
{
  const s = service();
  const salle = s.ouvrir(), portable = s.ouvrir();
  portable.saisies.C['2028-03-07'] = 'VAC'; portable.saisies.C['2028-03-08'] = 'VAC'; portable.saisies.B['2028-03-10'] = 'FORM';
  const r1 = s.valider(portable);
  V('le premier écran enregistre, rien à signaler', r1.success && r1.conserves === 0, r1);
  salle.saisies.A['2028-03-07'] = 'VAC';
  const r2 = s.valider(salle);
  const f = s.feuille();
  V('les 3 cases du premier écran sont toujours là', f.C['2028-03-07'] === 'VAC' && f.C['2028-03-08'] === 'VAC' && f.B['2028-03-10'] === 'FORM', f);
  V('la case du second écran est posée', f.A['2028-03-07'] === 'VAC', f.A);
  V('le serveur annonce 3 cases changées ailleurs', r2.conserves === 3, r2);
  V('et le note dans le journal du serveur', /3 case\(s\) changée\(s\) ailleurs/.test(s.logs.join(' | ')), s.logs);
  V('l\'indispo personnelle et la demi-journée n\'ont pas bougé', f.A['2028-03-09'] === 'INDISPO' && f.B['2028-03-08'] === 'VM', f);
}

console.log('\n— 3. L\'autre sens : un retrait fait ailleurs ne revient pas —');
{
  const s = service();
  const salle = s.ouvrir(), portable = s.ouvrir();
  delete portable.saisies.A['2028-03-06'];                  // le portable retire la VAC de A
  s.valider(portable);
  salle.saisies.C['2028-03-10'] = 'FORM';                   // la salle, qui « voit » encore cette VAC, valide autre chose
  const r = s.valider(salle);
  const f = s.feuille();
  V('la VAC retirée par le premier écran ne réapparaît pas', !f.A['2028-03-06'], f.A);
  V('la case du second écran est posée', f.C['2028-03-10'] === 'FORM');
  V('une case comptée comme changée ailleurs', r.conserves === 1, r);
}

console.log('\n— 4. Un seul écran : rien ne change —');
{
  const s = service();
  const e = s.ouvrir();
  e.saisies.B['2028-03-07'] = 'VAC'; delete e.saisies.A['2028-03-06']; e.saisies.A['2028-03-09'] = 'FORM';
  const r = s.valider(e);
  const f = s.feuille();
  V('poser, retirer, et poser par-dessus une indispo : tout s\'applique', f.B['2028-03-07'] === 'VAC' && !f.A['2028-03-06'] && f.A['2028-03-09'] === 'FORM' && r.conserves === 0, { f, r });
  const e2 = s.ouvrir(); const r2 = s.valider(e2);
  V('valider sans rien changer n\'écrit rien de différent', JSON.stringify(s.feuille()) === JSON.stringify(f) && r2.conserves === 0);
}

console.log('\n— 5. Même case changée des deux côtés : le dernier qui valide l\'emporte —');
{
  const s = service();
  const salle = s.ouvrir(), portable = s.ouvrir();
  portable.saisies.C['2028-03-07'] = 'VAC'; s.valider(portable);
  salle.saisies.C['2028-03-07'] = 'FORM'; s.valider(salle);
  V('la case prend la valeur du second écran', s.feuille().C['2028-03-07'] === 'FORM', s.feuille().C);
}

console.log('\n— 6. Une page d\'avant la mise à jour (sans photo) garde l\'ancien comportement —');
{
  const s = service();
  const e = s.ouvrir(); e.saisies.B['2028-03-07'] = 'VAC';
  const r = s.valider(e, false);
  V('l\'enregistrement passe, sans compter de case conservée', r.success && r.conserves === 0 && s.feuille().B['2028-03-07'] === 'VAC', r);
}

console.log('\n— 7. La page —');
const STAFF = fs.readFileSync(path.join(__dirname, '..', 'staff.html'), 'utf8');
V('la validation joint la photo de ce que la page a chargé', STAFF.includes("apiCall({action:'saveIndisposBatch',indispos:envoi,connus:baseSaisies})"));
V('si des cases ont changé ailleurs, la grille est rechargée et le dit', /if\(Number\(res\.conserves\)>0\)\{[\s\S]{0,420}await loadData\(\);[\s\S]{0,260}sur un autre appareil/.test(STAFF));
V('la photo est refaite après chaque chargement et chaque validation', (STAFF.match(/brouillonFiger\(\);/g) || []).length >= 3);

console.log('\nbanc_staff_deux_ecrans : ' + ok + ' ✓, ' + ko + ' ✗');
process.exit(ko ? 1 : 0);
