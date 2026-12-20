/* ═══ BANC — FICHES MÉMO DE RÉANIMATION (19/12/2026, ouvertes à tous le 20/12) ═══
   Des fiches mémo de réanimation : troisième choix de la tuile « Fiches
   pratiques ». Le contenu ne vit pas dans le dépôt (public) : un fichier
   unique, rangé dans un dossier Drive à part, rendu par le serveur à tout
   utilisateur connecté (il était réservé à un seul ayant droit le 19/12).
   1. Serveur : le VRAI getFichesMemo de portail.gs sur un faux Drive — refus
      sans identité, fichier rendu sinon, dossier ou fichier absent dit
      clairement, et RIEN n'est créé sur le Drive.
   2. Routeur : l'action passe par portailRoute avec l'identité.
   3. Page : plus de tuile à part, la vue est branchée (route, masquage),
      le cadre est isolé du portail, et aucune fiche n'est dans le dépôt. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };

const RACINE = path.join(__dirname, '..');
const PORTAIL = path.join(RACINE, 'gas', 'portail.gs');
const gs = fs.readFileSync(PORTAIL, 'utf8');
const page = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');

const iter = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
const CONTENU = '<!DOCTYPE html><html><body><h1>Fiches</h1><p>é à ç — accents gardés</p></body></html>';

function serveur(dossiers, droits) {
  let crees = 0;
  const c = vm.createContext({
    console, JSON, String, Object, Array,
    _aDroitTuile_: (id, cle) => (droits[id] || []).indexOf(cle) > -1,
    DriveApp: {
      getFoldersByName: n => iter(dossiers[n] ? [{
        getFilesByName: f => iter(dossiers[n][f] !== undefined ? [{ getBlob: () => ({ getDataAsString: () => dossiers[n][f] }) }] : []),
      }] : []),
      createFolder: () => { crees++; return {}; },
    },
  });
  vm.runInContext(gs.match(/const FICHES_MEMO_FOLDER *=[^;]+;/)[0], c);
  vm.runInContext(gs.match(/const FICHES_MEMO_FILE *=[^;]+;/)[0], c);
  vm.runInContext(extraireFonction(PORTAIL, 'getFichesMemo'), c);
  c.creations = () => crees;
  return c;
}

console.log('\n═══ FICHES MÉMO RÉA — 1. le serveur ═══');
const DRIVE = { 'Planning-Med-Fiches-Memo': { 'fiches-memo.html': CONTENU } };
const DROITS = {};   // plus aucune clé réservée : le contrôle de droit ne doit plus être consulté
let s = serveur(DRIVE, DROITS);
let r = s.getFichesMemo({ id: 'M01', role: 'mar' });
V('un MAR connecté reçoit le fichier, sans clé réservée', r.success === true && r.html === CONTENU, r);
V('les accents arrivent intacts', /é à ç/.test(r.html || ''));
r = s.getFichesMemo(null);
V('sans identité : refus, sans contenu', r.success === false && !r.html, r);
V('le serveur ne lit plus la clé réservée `fichesmemo`', !/_aDroitTuile_/.test(extraireFonction(PORTAIL, 'getFichesMemo')));

s = serveur({}, DROITS);
r = s.getFichesMemo({ id: 'M01', role: 'mar' });
V('dossier absent : message clair', r.success === false && /dossier/i.test(r.error), r);
V('dossier absent : rien n\'est créé sur le Drive', s.creations() === 0);
s = serveur({ 'Planning-Med-Fiches-Memo': {} }, DROITS);
r = s.getFichesMemo({ id: 'M01', role: 'mar' });
V('fichier absent : message clair', r.success === false && /fichier/i.test(r.error), r);
s = serveur({ 'Planning-Med-Recommandations': { 'fiches-memo.html': CONTENU } }, DROITS);
r = s.getFichesMemo({ id: 'M01', role: 'mar' });
V('le dossier des fiches pratiques (ouvert à tous) n\'est pas lu', r.success === false, r);

console.log('\n═══ FICHES MÉMO RÉA — 2. le routeur ═══');
V('l\'action est routée avec l\'identité', /case 'getFichesMemo':\s*return _portailJson\(getFichesMemo\(user\)\);/.test(gs));
V('le dossier lu n\'est pas celui des fiches pratiques', !/Planning-Med-Recommandations/.test(gs.match(/const FICHES_MEMO_FOLDER *=[^;]+;/)[0]));

console.log('\n═══ FICHES MÉMO RÉA — 3. la page ═══');
V('plus de tuile à part : les fiches sont un choix de « Fiches pratiques »', !/\{ key:'fichesmemo'/.test(page));
V('le choix « Situations cliniques de réa » ouvre la vue interne', /\{t:'Situations cliniques de réa',[^\n]*href:'#fichesmemo'\}/.test(page));
V('la vue est branchée sur la route', /'fichesmemo':openFichesMemo/.test(page));
V('la vue est masquée avec les autres au retour', /_hideAllViews[\s\S]{0,400}'fichesMemoView'/.test(page));
V('la vue existe dans la page', /id="fichesMemoView"/.test(page) && /id="fichesMemoBox"/.test(page));
const ouvrir = extraireFonction(path.join(RACINE, 'index.html'), 'openFichesMemo');
V('la vue appelle le serveur, pas la copie rapide', /apiPost\(\{ action:'getFichesMemo' \}\)/.test(ouvrir) && !/miroirTuile/.test(ouvrir));
V('le cadre est isolé : scripts oui, même origine non', /sandbox="allow-scripts"/.test(ouvrir) && !/allow-same-origin/.test(ouvrir));
V('un refus du serveur s\'affiche (pas d\'écran vide)', /topos-empty/.test(ouvrir) && /r&&r\.error/.test(ouvrir));
V('le fichier n\'est chargé qu\'une fois par visite', /_fichesMemoUrl && box\.querySelector\('iframe'\)/.test(ouvrir));
const suivis = require('child_process').execSync('git ls-files', { cwd: RACINE, encoding: 'utf8' }).split('\n');
V('aucune fiche dans le dépôt (le contenu reste sur le Drive)', !suivis.some(f => /fiches-memo\.html$/.test(f)), suivis.filter(f => /fiches-memo/.test(f)));

console.log(`\n  ${ok} ✓  ${ko} ✗`);
process.exit(ko ? 1 : 0);
