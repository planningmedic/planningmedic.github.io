/* ═══ BANC — TUILE RÉSERVÉE « FICHES MÉMO RÉA » (19/12/2026) ═══
   Des fiches mémo de réanimation, à l'essai chez un seul ayant droit. Le
   contenu ne vit pas dans le dépôt (public) : un fichier unique, rangé dans un
   dossier Drive à part, rendu par le serveur au seul détenteur de la clé
   `fichesmemo` (CONFIG / TUILES_PRIVEES).
   1. Serveur : le VRAI getFichesMemo de portail.gs sur un faux Drive — refus
      sans droit, fichier rendu avec le droit, dossier ou fichier absent dit
      clairement, et RIEN n'est créé sur le Drive.
   2. Routeur : l'action passe par portailRoute avec l'identité.
   3. Page : la tuile est réservée, la vue est branchée (route, masquage),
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

console.log('\n═══ FICHES MÉMO RÉA — 1. le serveur ferme la porte ═══');
const DRIVE = { 'Planning-Med-Fiches-Memo': { 'fiches-memo.html': CONTENU } };
const DROITS = { M01: ['fichesmemo'], M02: ['stats'], M03: [] };
let s = serveur(DRIVE, DROITS);
let r = s.getFichesMemo({ id: 'M01', role: 'mar' });
V('l\'ayant droit reçoit le fichier', r.success === true && r.html === CONTENU, r);
V('les accents arrivent intacts', /é à ç/.test(r.html || ''));
r = s.getFichesMemo({ id: 'M02', role: 'mar' });
V('une autre clé réservée n\'ouvre pas les fiches', r.success === false && !r.html, r);
r = s.getFichesMemo({ id: 'M03', role: 'mar' });
V('un MAR sans clé est refusé, sans contenu', r.success === false && !r.html && /réservé/i.test(r.error), r);
r = s.getFichesMemo({ id: 'ADMIN', role: 'admin' });
V('le code du comité n\'ouvre pas les fiches (accès nominatif)', r.success === false && !r.html, r);
r = s.getFichesMemo(null);
V('sans identité : refus', r.success === false && !r.html, r);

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
V('le contrôle porte sur la clé `fichesmemo`', /_aDroitTuile_\(user\.id, 'fichesmemo'\)/.test(extraireFonction(PORTAIL, 'getFichesMemo')));
V('le dossier lu n\'est pas celui des fiches pratiques', !/Planning-Med-Recommandations/.test(gs.match(/const FICHES_MEMO_FOLDER *=[^;]+;/)[0]));

console.log('\n═══ FICHES MÉMO RÉA — 3. la page ═══');
const tuile = (page.match(/\{ key:'fichesmemo'[^\n]*\}/) || [''])[0];
V('la tuile existe', !!tuile);
V('la tuile est réservée (prive:true, bloc réservé)', /prive:true/.test(tuile) && /bloc:'reserve'/.test(tuile), tuile);
V('la tuile ouvre la vue interne (pas de page à part)', /view:'fichesmemo'/.test(tuile) && !/href:/.test(tuile), tuile);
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
