/* ═══ BANC — LE VOYANT « VUE ÉQUIPE » DIT VRAI (25/12/2026) ═══
   Défaut vu par le responsable : « À publier » presque à chaque ouverture de l'admin.
   Trois causes, rejouées ici sur le vrai admin.html :
     1. un placement gardé par le navigateur, devenu caduc ou changé ailleurs, n'était jamais oublié ;
     2. après une publication, changer de semaine rallumait l'orange ;
     3. à l'inverse, une modification faite sur un autre poste ne l'allumait pas.
   Règle : rien de ce qui attend encore d'arriver au classeur n'est jamais oublié. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const jour = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

console.log('\n═══ 1. Ce que le serveur envoie ═══');
{
  const cl = new Classeur(), CODE = path.join(__dirname, '..', 'gas', 'code.gs');
  cl.ajouter('PLANNING_OVERRIDES', [['DATE', 'MAR_ID', 'MATIN', 'APREM', 'COMMENTAIRE'], [jour(-30), 'A', 'VIS', 'VIS', ''], [jour(2), 'A', 'VIS', '', 'Comité'], [jour(2), 'B', 'END', 'CS-END', 'LIB'], [jour(3), 'C', '', '', '']]);
  const ctx = vm.createContext({ SpreadsheetApp: { getActiveSpreadsheet: () => cl }, String, Date, Object });
  vm.runInContext(extraireFonction(CODE, 'loadPlanningOverrides') + extraireFonction(path.join(__dirname, '..', 'gas', 'miroir.gs'), '_placementsEnregistres_'), ctx);
  const p = ctx._placementsEnregistres_();
  V('les placements à partir d\'il y a 14 jours, les lignes vides en moins, LIB signalé', p.depuis === jour(-14) && JSON.stringify(p.jours) === JSON.stringify({ [jour(2)]: { A: ['VIS', ''], B: ['END', 'CS-END', 1] } }), p);
  V('portés par la fiche du comité de la copie rapide', /out\.placements = _placementsEnregistres_\(\)/.test(extraireFonction(path.join(__dirname, '..', 'gas', 'miroir.gs'), '_miroirConstruireConfigAdmin_')));
}

(async () => {
  console.log('\n═══ 2. L\'écran ═══');
  const dom = new JSDOM(lire('admin.html'), { runScripts: 'dangerously', virtualConsole: new VirtualConsole(), url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
    ['partage/portail.js', 'partage/comite_qui.js', 'partage/rendu_equite.js', 'partage/dispo_jour.js', 'version.js'].forEach(f => { try { w.eval(lire(f)); } catch (e) {} }); } });
  const w = dom.window, D = w.document; await new Promise(r => setTimeout(r, 300));
  const MIN = 60000, J = jour(5), HIER = jour(-1), VIEUX = jour(-20);
  /* publie : { MAR: entrée du planning publié } ; serveur : placements du classeur ; local : mémoire du navigateur */
  const scene = o => {
    w.__o = Object.assign({ publie: {}, serveur: null, local: {}, attente: {}, date: J, pub: 0, lu: Date.now(), t: Date.now(), modifs: 0 }, o);
    w.eval(`(function(o){
      localStorage.clear(); ADMIN_YEAR = 2027; ADMIN_YEAR_READONLY = false; marsData = [{id:'A',initiales:'AA'},{id:'B',initiales:'BB'}];
      DATA = { months: [{ days: [{ date: o.date }], doctors: Object.keys(o.publie).map(id => ({ id, days: [o.publie[id]] })) }] };
      _MIROIR_CFG = o.serveur ? { placements: { t: o.t, depuis: '${jour(-14)}', jours: { [o.date]: o.serveur } } } : {};
      _localOverrides = Object.keys(o.local).length ? { [o.date]: JSON.parse(JSON.stringify(o.local)) } : {}; _localLib = {};
      _batchPending = JSON.parse(JSON.stringify(o.attente)); _batchInFlight = null; _pendingChanges = o.modifs; _dataA = o.lu;
      if (o.pub) localStorage.setItem('pm_pubA_2027', String(o.pub));
      reconcileOverrides(); pubRecompute();
    })(__o)`);
    return { texte: D.getElementById('statusPub').textContent, orange: /orange/.test(D.getElementById('dotPub').className), local: JSON.parse(w.eval('JSON.stringify(_localOverrides)')) };
  };
  const vide = r => Object.keys(r.local).length === 0;
  const vieux = Date.now() - 3 * 86400000;
  let r;
  r = scene({ publie: { A: { morning: 'VIS', afternoon: 'VIS' } }, serveur: { A: ['VIS', 'VIS'] }, local: { A: { am: 'VIS', pm: 'VIS', h: vieux } } });
  V('publié à l\'identique : vert', !r.orange && r.texte === 'À jour ✓' && vide(r), r);
  r = scene({ publie: { A: { status: 'V' } }, serveur: { A: ['DVI', 'ORT'] }, local: { A: { am: 'DVI', pm: 'ORT' } } });
  V('MAR placé puis absent, placement resté au classeur : vert, reste oublié', !r.orange && vide(r), r);
  r = scene({ publie: { A: { status: 'V' } }, serveur: {}, local: { A: { am: 'DVI', pm: 'ORT', h: vieux } } });
  V('…placement retiré du classeur : vert, reste oublié', !r.orange && vide(r), r);
  r = scene({ publie: { A: { morning: 'REA', afternoon: 'REA' } }, serveur: { A: ['REA', 'REA'] }, local: { A: { am: 'VIS', pm: 'VIS', h: vieux } } });
  V('changé ailleurs et publié : vert, l\'ancien placement ne cache plus le vrai', !r.orange && vide(r), r);
  r = scene({ date: VIEUX, publie: { A: { morning: '', afternoon: '' } }, serveur: {}, local: { A: { am: 'VIS', pm: null } } });
  V('un reste d\'il y a 20 jours : oublié', !r.orange && vide(r), r);
  r = scene({ publie: { A: { morning: 'END', afternoon: 'END' } }, serveur: { A: ['VOLANT', 'VOLANT'] } });
  V('modifié sur un AUTRE poste, pas publié : orange, « 1 à publier »', r.orange && /^1 à publier/.test(r.texte), r);
  D.getElementById('pubIndicator').click();
  V('un clic dit quoi : le MAR, le jour, le poste', /AA, .*\d\d\/\d\d : volant/.test(D.getElementById('pubListe').textContent), D.getElementById('pubListe') && D.getElementById('pubListe').textContent);
  D.body.click(); V('un clic ailleurs referme', !D.getElementById('pubListe'));
  r = scene({ publie: { A: { morning: 'END', afternoon: 'END' } }, serveur: { A: ['VIS', 'END'] }, local: { A: { am: 'VIS', pm: null, h: vieux } } });
  V('posé ici, enregistré, pas publié : orange, gardé à l\'écran, compté une fois', r.orange && /^1 à/.test(r.texte) && r.local[J].A.am === 'VIS', r);
  r = scene({ publie: { A: { morning: 'END', afternoon: 'V', status: 'VA' } }, serveur: { A: ['END', 'VIS'] } });
  V('demi-journée de vacances, formation la journée : jamais à publier', !r.orange && !scene({ publie: { A: { morning: '', afternoon: '', status: '18', form: true } }, serveur: { A: ['END', 'VIS'] } }).orange, r);
  r = scene({ publie: { A: { morning: '', afternoon: 'CS-END' } }, serveur: { A: ['', 'CS-END', 1] } });
  V('consultation passée en libérale, pas publiée : orange', r.orange, r);

  console.log('\n═══ 3. Rien en route n\'est oublié ═══');
  r = scene({ publie: { A: { morning: 'END' } }, serveur: { A: ['END', ''] }, local: { A: { am: 'VIS', pm: null, h: Date.now() - 2 * MIN } } });
  V('posé il y a 2 min, pas encore au classeur : gardé, orange', r.orange && r.local[J].A.am === 'VIS', r);
  r = scene({ publie: { A: { morning: 'END' } }, serveur: { A: ['END', ''] }, local: { A: { am: 'VIS', pm: null, h: vieux } }, attente: { [J + '|A']: { date: J, marId: 'A', morning: 'VIS', afternoon: null } } });
  V('envoi en échec depuis 3 jours : toujours gardé, orange', r.orange && r.local[J].A.am === 'VIS', r);
  r = scene({ publie: { A: { morning: 'END' } }, serveur: { A: ['END', ''] }, local: { A: { am: 'VIS', pm: null, h: vieux } }, t: vieux - MIN });
  V('copie du classeur plus ancienne que le geste : gardé', r.local[J] && r.local[J].A.am === 'VIS', r);
  r = scene({ publie: { A: { morning: 'END' } }, local: { A: { am: 'VIS', pm: null } } });
  V('serveur pas encore à jour (rien reçu) : comme avant, rien n\'est oublié', r.orange && r.local[J].A.am === 'VIS', r);

  console.log('\n═══ 4. Après une publication ═══');
  r = scene({ publie: { A: { morning: 'END' }, B: { morning: 'REA' } }, serveur: { A: ['END', ''], B: ['VIS', ''] }, local: { A: { am: 'VIS', pm: null, h: Date.now() - MIN } }, modifs: 2 });
  V('avant : orange, les deux comptés', r.orange && /^2 à/.test(r.texte), r);
  w.eval('showPublishReassurance("journal"); pubRecompute();');
  V('publié, puis on change de semaine : reste vert (avant : orange)', D.getElementById('statusPub').textContent === 'À jour ✓', D.getElementById('statusPub').textContent);
  w.eval(`_localOverrides['${J}'].A = { am: 'ORL', pm: null, h: Date.now() + 5 }; markPending(); pubRecompute();`);
  V('une modification APRÈS la publication rallume l\'orange', /^1 à/.test(D.getElementById('statusPub').textContent), D.getElementById('statusPub').textContent);
  r = scene({ publie: { A: { morning: 'END' } }, serveur: { A: ['VIS', ''] }, pub: Date.now() - 60 * MIN, lu: Date.now() });
  V('publication d\'il y a 1 h jamais arrivée : l\'orange revient', r.orange, r);
  r = scene({ publie: { A: { morning: 'END' } }, serveur: { A: ['END', ''] }, modifs: 1 });
  V('un statut posé (hors placement) reste signalé en changeant de semaine (avant : vert)', r.orange && /^À publier/.test(r.texte), r);

  // CONTRE-ÉPREUVE : sans l'oubli des restes périmés, le défaut revient.
  w.eval('_oublierPerimes = function(){ return false; }');
  r = scene({ publie: { A: { morning: 'REA', afternoon: 'REA' } }, serveur: { A: ['REA', 'REA'] }, local: { A: { am: 'VIS', pm: 'VIS', h: vieux } } });
  V('contre-épreuve : sans l\'oubli, orange à tort (le banc voit le défaut)', r.orange && !vide(r), r);
  console.log(`\n${ok} OK · ${ko} en échec`);
  process.exit(ko ? 1 : 0);
})();
