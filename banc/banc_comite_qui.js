/* ═══ BANC — « QUI ÊTES-VOUS ? » (25/12/2026) ═══
   Le code du comité est commun : TRACES disait « comité », jamais lequel. On prouve, sur le
   VRAI code :
     Q1. le serveur n'accepte que des initiales de CONFIG / COMITE_MEMBRES, et du seul comité ;
     Q2. TRACES note « comité (AB) » par le routeur, « comité » quand la page n'a rien dit ;
     Q3. la file du relais : chaque placement au nom de qui l'a posé, même mélangés ;
     Q4. l'écran : la question après le code, pas au rechargement, liste vide = rien ;
     Q5. admin.html et staff.html exécutées : rien ne part sans les initiales ;
     Q6. changer de personne envoie d'abord ce qui attend. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { Classeur, extraireFonction } = require('./stubs');
const { JSDOM, VirtualConsole } = require('jsdom');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const F = (f, n) => extraireFonction(path.join(__dirname, '..', 'gas', f), n);
const dodo = ms => new Promise(r => setTimeout(r, ms));
const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => { const o = { getContent: () => t, setMimeType: () => o }; return o; } };
const constante = (src, nom) => { const i = src.indexOf('const ' + nom + ' = '), j = src.indexOf('\n};', i), k = src.indexOf(';', i); return (j > 0 && src.indexOf('{', i) < k) ? src.slice(i, j + 3) : src.slice(i, k + 1); };

function serveur(liste) {
  const cl = new Classeur(), poses = [], statuts = [];
  const ctx = vm.createContext({ JSON, String, Number, Set, Object, Array, Date, Math, RegExp, console, ContentService,
    _configRows_: () => [['CLE', 'VALEUR'], ['ANNEE_ACTIVE', '2027']].concat(liste === undefined ? [] : [['COMITE_MEMBRES', liste]]),
    WRITE_ACTIONS_LOCK: new Set(), _statsActionIncr_: () => {}, viderCacheConfig: () => {}, LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => cl }, Utilities: { formatDate: () => '2027-01-04 08:12:40' }, Session: { getScriptTimeZone: () => 'Europe/Paris' },
    logAction: () => {}, Logger: { log: () => {} }, _listeBlancheRole_: () => null, _medecinsRows_: () => [],
    checkCode: c => ({ ADM: { role: 'admin', id: 'ADMIN' }, M1: { role: 'mar', id: 'MAR01' } })[c] || null,
    savePlanningOverridesBatch: (items, par) => { poses.push({ n: items.length, par, ids: items.map(i => i.marId).join() }); return { saved: items.length }; },
    savePlanningOverride: (d, m, a, b, c, par) => { poses.push({ n: 1, par, ids: m }); },
    appliquerStatutJour: (y, m, s, d, par) => { statuts.push({ m, par }); return { applied: d, rejected: [] }; },
    TEST_YEAR: 2027, getActiveYear: () => 2027, generatePlanning: () => {}, notifPlanifier: () => {}, _miroirNoterPoussee_: () => {}, _journalJeton_: () => 'J', MIROIR_URL: 'https://r',
  });
  const G = lire('gas/gardes.gs');
  vm.runInContext(['TRACE_CENTRALE', 'TRACE_MEDECIN_CHAMPS', 'TRACE_MEDECIN_MASQUES', 'HISTORIQUE_ONGLET', 'HISTORIQUE_ENTETE'].map(n => constante(G, n)).join('\n'), ctx);
  vm.runInContext(['historiser_', '_traceTxt_', '_traceAuteur_', '_traceMar_', '_traceAvant_', '_traceDates_', '_traceDatesListes_', '_traceDetail_', '_traceReussie_', '_tracerCentral_',
    '_act_setDailyStatus', '_act_savePlanningOverridesBatch', '_act_savePlanningOverride', '_act_publishPlanning'].map(n => F('gardes.gs', n)).join('\n'), ctx);
  vm.runInContext(['_comiteMembres_', '_comiteMembre_', '_comiteListePour_', '_parComite_', '_routeRequete_', '_deny', '_error'].map(n => F('Indispos.gs', n)).join('\n'), ctx);
  vm.runInContext(['_journalMembre_', '_journalPar_', '_journalEcrireLots_', 'journalAppliquer'].map(n => F('journal.gs', n)).join('\n'), ctx);
  const vus = [];
  ctx._actions_ = () => ({ sansCode: {}, avecCode: {
    marquerPrevenu: { fn: R => { vus.push(R.user); return ContentService.createTextOutput('{"success":true}'); } },
    patientsLib: { fn: R => { vus.push(R.user); return ContentService.createTextOutput('{"success":true}'); } },
    solveurRecaps: { fn: R => ContentService.createTextOutput('{"success":true,"envoyes":3}') },
    setDailyStatus: { fn: ctx._act_setDailyStatus }, savePlanningOverridesBatch: { fn: ctx._act_savePlanningOverridesBatch },
    savePlanningOverride: { fn: ctx._act_savePlanningOverride }, publishPlanning: { fn: ctx._act_publishPlanning } } });
  const appel = (code, action, p) => JSON.parse(ctx._routeRequete_({ parameter: { payload: JSON.stringify(Object.assign({ action, code }, p || {})) } }).getContent());
  const pars = () => { const f = cl.getSheetByName('TRACES'); return f ? f.lignes.slice(1).map(l => l[7]) : []; };
  const file = fiches => { ctx.UrlFetchApp = { fetch: u => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ fiches: /tirer/.test(u) ? fiches.map((v, i) => ({ cle: 'j_' + String(i).padStart(14, '0') + '_a', valeur: v })) : [] }) }) }; return ctx.journalAppliquer({ direct: true }); };
  return { ctx, appel, pars, poses, statuts, vus, file, traces: () => cl.getSheetByName('TRACES').lignes.slice(1) };
}

console.log('\n═══ Q1. La liste du classeur fait foi ═══');
{
  const s = serveur(' ab, CD ;ef  GH, ab, trop-long, X ');
  V('lue sans casse ni doublon, séparateurs libres, le reste écarté', s.ctx._comiteMembres_().join() === 'AB,CD,EF,GH', s.ctx._comiteMembres_());
  V('des initiales de la liste sont acceptées, même en minuscules', s.ctx._comiteMembre_('cd') === 'CD');
  V('des initiales inconnues, un vide, un objet : refusés', s.ctx._comiteMembre_('ZZ') === '' && s.ctx._comiteMembre_('') === '' && s.ctx._comiteMembre_({}) === '');
  V('la connexion rend la liste au comité, jamais à un MAR', s.ctx._comiteListePour_({ role: 'admin' }).length === 4 && s.ctx._comiteListePour_({ role: 'mar' }) === undefined
    && /comite: _comiteListePour_\(user\)/.test(F('equipe.gs', '_act_login')));
  V('clé absente ou vide : aucune liste', serveur().ctx._comiteMembres_().length === 0 && serveur('').ctx._comiteMembres_().length === 0);
}

console.log('\n═══ Q2. TRACES dit qui ═══');
{
  const s = serveur('AB, CD');
  s.appel('ADM', 'marquerPrevenu', { membre: 'CD', cle: 'x' });
  s.appel('ADM', 'marquerPrevenu', { cle: 'x' });
  s.appel('ADM', 'marquerPrevenu', { membre: 'ZZ', cle: 'x' });
  s.appel('M1', 'patientsLib', { membre: 'AB', op: 'salle' });
  s.appel('M1', 'solveurRecaps', { year: 2027 });
  V('« comité (CD) » ; sans initiales ou inconnues « comité » ; un MAR garde son nom', JSON.stringify(s.pars()) === '["comité (CD)","comité","comité","MAR01","MAR01"]', s.pars());
  V('un MAR qui envoie `membre` ne devient pas quelqu\'un d\'autre', s.vus[3].id === 'MAR01' && !s.vus[3].membre && s.vus[3].role === 'mar', s.vus[3]);
  V('le comité garde son rôle ; les lignes « comité (id) » des autres fichiers suivent', s.vus[0].role === 'admin' && s.vus[0].id === 'CD' && s.vus[1].id === 'ADMIN', s.vus);
  V('l\'envoi des récapitulatifs depuis Maintenance laisse sa ligne', s.traces()[4][2] === 'récapitulatifs « Vos gardes » envoyés par mail', s.traces()[4]);
  s.appel('ADM', 'setDailyStatus', { membre: 'AB', marId: 'MAR01', statut: 'V', dates: ['2027-02-01'] });
  s.appel('ADM', 'savePlanningOverride', { membre: 'AB', marId: 'MAR01', date: '2027-02-01', morning: 'REA' });
  s.appel('ADM', 'savePlanningOverridesBatch', { membre: 'CD', items: [{ marId: 'MAR01' }] });
  s.appel('ADM', 'publishPlanning', { membre: 'CD', year: 2027, items: [{ marId: 'MAR02' }] });
  s.appel('ADM', 'savePlanningOverridesBatch', { items: [{ marId: 'MAR03' }] });
  V('statut du jour au nom du membre', s.statuts[0].par === 'comité (AB)', s.statuts);
  V('placements directs, en lot et avec la publication au nom du membre ; sans initiales, comme avant', JSON.stringify(s.poses.map(p => p.par || null)) === '["comité (AB)","comité (CD)","comité (CD)",null]', s.poses);
  // CONTRE-ÉPREUVE : sans le branchement du routeur, le nom se perd.
  const c = serveur('AB, CD');
  const r = F('Indispos.gs', '_routeRequete_'), r2 = r.replace('if (_qui) { user.membre = _qui; user.id = _qui; }', '');
  vm.runInContext(r2, c.ctx); c.appel('ADM', 'marquerPrevenu', { membre: 'CD', cle: 'x' });
  V('contre-épreuve : sans le branchement, « comité » seul (le banc voit la différence)', r2 !== r && c.pars()[0] === 'comité', c.pars());
}

console.log('\n═══ Q3. La file du relais ═══');
{
  const s = serveur('AB, CD'), P = (m, id) => ({ type: 'placements', year: 2027, membre: m, items: [{ date: '2027-02-01', marId: id }] });
  s.file([P('AB', 'M1'), P('AB', 'M2'), P('CD', 'M3'), P(undefined, 'M4'), P('AB', 'M5')]);
  V('une écriture par suite du même membre, dans l\'ordre des dépôts', JSON.stringify(s.poses.map(p => [p.par || '', p.ids])) === '[["comité (AB)","M1,M2"],["comité (CD)","M3"],["","M4"],["comité (AB)","M5"]]', s.poses);
  const u = serveur('AB, CD'); u.file([P('AB', 'M1'), P('AB', 'M2'), P('AB', 'M3')]);
  V('un seul membre : UNE écriture, comme avant', u.poses.length === 1 && u.poses[0].n === 3, u.poses);
  const t = serveur('AB, CD');
  t.file([{ type: 'statut', year: 2027, membre: 'CD', marId: 'MAR01', statut: 'V', dates: ['2027-02-01'] }, { type: 'publier', year: 2027, membre: 'AB' }, { type: 'publier', year: 2027, membre: 'ZZ' }]);
  V('statut et publication au nom du membre ; initiales inconnues → « comité »', t.statuts[0].par === 'comité (CD)' && JSON.stringify(t.pars()) === '["comité (AB)","comité"]', [t.statuts, t.pars()]);
}

const vc = () => { const v = new VirtualConsole(); v.erreurs = []; v.on('jsdomError', e => v.erreurs.push(String(e && e.message))); return v; };
(async () => {
  console.log('\n═══ Q4. L\'écran seul ═══');
  const page = () => { const d = new JSDOM('<div class="header pm-h"><div class="header-right"></div></div>', { runScripts: 'outside-only', url: 'https://planningmedic.github.io/admin.html' }); d.window.eval(lire('partage/comite_qui.js')); return d.window; };
  {
    const w = page(), D = w.document; let fini = null;
    V('liste vide : aucune question, aucune pastille', (await w.ComiteQui.ouvrir([])) === '' && !D.getElementById('cqFond') && !D.getElementById('cqChoix'));
    const p = w.ComiteQui.ouvrir(['AB', 'CD', 'EF', 'GH'], { redemander: true }).then(x => { fini = x; });
    await dodo(5);
    V('la question, un bouton par membre, le premier prêt au clavier', [...D.querySelectorAll('#cqFond .cq-b')].map(b => b.textContent).join() === 'AB,CD,EF,GH' && D.activeElement.textContent === 'AB');
    D.getElementById('cqFond').click(); D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); await dodo(5);
    V('sans choix on n\'entre pas (clic à côté, Échap)', fini === null && !!D.getElementById('cqFond') && w.ComiteQui.actuel() === '');
    D.querySelectorAll('#cqFond .cq-b')[1].click(); await p;
    V('un clic : l\'écran part, les initiales sont en haut', fini === 'CD' && !D.getElementById('cqFond') && /^CD/.test(D.getElementById('cqPil').textContent) && w.ComiteQui.actuel() === 'CD');
    V('rechargement (code non retapé) : pas de question', (await w.ComiteQui.ouvrir(['AB', 'CD'])) === 'CD' && !D.getElementById('cqFond'));
    w.ComiteQui.ouvrir(['AB', 'EF']); await dodo(5);
    V('membre retiré de la liste : la question revient', !!D.getElementById('cqFond') && w.ComiteQui.actuel() === '');
    D.querySelector('#cqFond .cq-b').click(); await dodo(5);
    w.ComiteQui.ouvrir(['AB', 'EF'], { redemander: true }); await dodo(5);
    V('code retapé : la question revient', !!D.getElementById('cqFond'));
    D.querySelector('#cqFond .cq-b').click(); await dodo(5);
    D.getElementById('cqPil').click();
    V('la pastille ouvre la liste, la personne en cours cochée', !D.getElementById('cqMenu').hidden && [...D.querySelectorAll('.cq-item')].map(b => b.textContent).join() === 'AB✓,EF');
    D.querySelectorAll('.cq-item')[1].click(); await dodo(5);
    V('changer de personne sans retaper le code', w.ComiteQui.actuel() === 'EF' && D.getElementById('cqMenu').hidden);
  }

  console.log('\n═══ Q5-Q6. Les vraies pages ═══');
  const COMITE = ['AB', 'CD'];
  async function ouvrirPage(fichier, avantScripts, comite, retouche) {
    const v = vc(), envois = [];
    let html = lire(fichier); if (retouche) html = retouche(html);
    const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: v, url: 'https://planningmedic.github.io/' + fichier, pretendToBeVisual: true, beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.Element.prototype.scrollIntoView = () => {}; w.scrollTo = () => {};
      w.fetch = async (u, o) => { const c = o && o.body ? JSON.parse(o.body) : {}; envois.push({ u: String(u), c });
        if (/\/ecrire$/.test(u)) return { ok: true, json: async () => ({ success: true, cle: 'j_00000000000001_aaaa' }) };
        if (c.action === 'login' || c.action === 'getAdminBootstrap') return { ok: true, json: async () => ({ success: true, role: 'admin', id: 'ADMIN', year: 2027, indisposYear: 2027, comite: comite, medecins: [], mailNonLus: 0 }) };
        if (c.action === 'savePlanningOverridesBatch') return { ok: true, json: async () => ({ success: true, saved: c.items.length }) };
        return { ok: true, json: async () => ({ success: false }) }; };
      ['partage/portail.js', 'partage/comite_qui.js', 'partage/rendu_equite.js', 'partage/dispo_jour.js', 'version.js'].forEach(f => { if (f === 'partage/comite_qui.js' && avantScripts === 'sans') return; try { w.eval(lire(f)); } catch (e) {} });
    } });
    await dodo(300);
    return { w: dom.window, D: dom.window.document, envois };
  }
  {
    const { w, D, envois } = await ouvrirPage('admin.html', '', COMITE);
    w.eval("window.__ordre=[]; initDashboard = async function(){ __ordre.push('charge'); }; _batchRestore = function(){ __ordre.push('reprise'); }; majCompteurMail=function(){}; _ouvrirAssistantDemande=function(){ __ordre.push('assistant'); };");
    D.getElementById('authInput').value = 'code'; w.eval('authenticate()'); await dodo(400);
    V('admin : après le code, « Qui êtes-vous ? » par-dessus la page', !!D.getElementById('cqFond') && D.getElementById('authOverlay').style.display === 'none');
    V('admin : la page charge derrière, mais rien ne reprend avant le choix', w.eval('__ordre.join()') === 'charge', w.eval('__ordre.join()'));
    D.querySelectorAll('#cqFond .cq-b')[0].click(); await dodo(50);
    V('admin : après le choix, les placements en attente et l\'assistant reprennent', w.eval('__ordre.join()') === 'charge,reprise,assistant', w.eval('__ordre.join()'));
    V('admin : les initiales sont dans l\'en-tête', /^AB/.test(D.querySelector('.header-right #cqPil').textContent));
    envois.length = 0;
    await w.eval("api({ action:'marquerPrevenu', cle:'x' })"); await w.eval("_journalDeposer({ type:'publier', year:2027 })");
    V('admin : l\'appel direct et la fiche du relais portent les initiales', envois.find(e => e.c.action === 'marquerPrevenu').c.membre === 'AB' && envois.find(e => /ecrire$/.test(e.u)).c.intention.membre === 'AB', envois);
    // Q6 : un placement attend (3 s) ; AB passe la main à CD
    envois.length = 0;
    w.eval("todayStr = () => '2027-02-01'; markPending=function(){}; ADMIN_YEAR=2027; queueOverride('2027-02-01','MAR01','am','REA')");
    D.querySelectorAll('.cq-item')[1].click(); await dodo(120);
    const f = envois.find(e => /ecrire$/.test(e.u));
    V('le placement en attente part AVANT le changement, au nom de AB', f && f.c.intention.type === 'placements' && f.c.intention.membre === 'AB' && w.eval('ComiteQui.actuel()') === 'CD', [f, w.eval('ComiteQui.actuel()')]);
    // (29/12/2026) même passage de main, placement au-delà de l'horizon des MAR : droit au classeur, au nom de celui qui l'a posé
    envois.length = 0;
    w.eval("queueOverride('2027-06-01','MAR01','am','REA')");
    D.querySelectorAll('.cq-item')[0].click(); await dodo(120);
    const g = envois.find(e => e.c.action === 'savePlanningOverridesBatch');
    V('placement lointain : part AVANT le changement, au nom de CD, sans relais', g && g.c.membre === 'CD' && g.c.items[0].date === '2027-06-01' && !envois.some(e => /ecrire$/.test(e.u)) && w.eval('ComiteQui.actuel()') === 'AB', [g, w.eval('ComiteQui.actuel()')]);
    D.querySelectorAll('.cq-item')[1].click(); await dodo(60);
    w.eval("flushBatch = async function(){ return false; }; queueOverride('2027-02-02','MAR01','am','REA'); clearTimeout(_batchTimer); clearTimeout(_batchMaxTimer);");
    D.querySelectorAll('.cq-item')[0].click(); await dodo(60);
    V('s\'il ne peut pas partir, on ne change pas de personne', w.eval('ComiteQui.actuel()') === 'CD');
    w.close();
  }
  {
    const { w, D } = await ouvrirPage('admin.html', '', undefined);
    w.eval("window.__ordre=[]; initDashboard = async function(){}; _batchRestore = function(){ __ordre.push('reprise'); }; majCompteurMail=function(){}; _ouvrirAssistantDemande=function(){};");
    D.getElementById('authInput').value = 'code'; w.eval('authenticate()'); await dodo(400);
    V('serveur pas encore à jour ou liste vide : l\'admin s\'ouvre comme avant', !D.getElementById('cqFond') && w.eval('__ordre.join()') === 'reprise');
    w.close();
  }
  {
    const { w, D, envois } = await ouvrirPage('admin.html', 'sans', COMITE);
    w.eval("initDashboard = async function(){}; _batchRestore = function(){}; majCompteurMail=function(){}; _ouvrirAssistantDemande=function(){};");
    D.getElementById('authInput').value = 'code'; w.eval('authenticate()'); await dodo(400);
    await w.eval("api({ action:'marquerPrevenu', cle:'x' })");
    V('script non chargé (réseau) : l\'admin s\'ouvre et enregistre quand même', D.getElementById('authOverlay').style.display === 'none' && envois.some(e => e.c.action === 'marquerPrevenu' && !e.c.membre));
    w.close();
  }
  {
    const { w, D, envois } = await ouvrirPage('staff.html', '', COMITE);
    w.eval("window.__c=0; loadData = async function(){ __c++; };");
    D.getElementById('authInput').value = 'code'; w.eval('doLogin()'); await dodo(400);
    V('staff vacances : même question après le code', !!D.getElementById('cqFond') && w.eval('__c') === 1);
    D.querySelectorAll('#cqFond .cq-b')[1].click(); await dodo(30); envois.length = 0;
    await w.eval("apiCall({ action:'saveIndisposBatch', indispos:{} })");
    V('staff vacances : l\'enregistrement porte les initiales, affichées en haut', envois[0].c.membre === 'CD' && /^CD/.test(D.querySelector('.header-right #cqPil').textContent), envois[0]);
    w.close();
  }
  const mir = lire('gas/miroir.gs');
  V('la copie rapide porte la liste, dans la famille servie au seul comité', /function _miroirConstruireConfigAdmin_[\s\S]*?out\.comite = _comiteMembres_\(\)[\s\S]*?\n\}/.test(mir));
  V('les deux pages lisent la liste de la copie rapide', /comite: cfg\.comite \|\| \[\]/.test(lire('admin.html')) && /comite: cfg\.comite \|\| \[\]/.test(lire('staff.html')));
  V('aucune initiale écrite dans le code : la liste vit dans le classeur', !/COMITE_MEMBRES'?\s*[:=]\s*\[/.test(lire('partage/comite_qui.js') + lire('gas/Indispos.gs')));
  console.log(`\n${ok} OK · ${ko} en échec`);
  process.exit(ko ? 1 : 0);
})();
