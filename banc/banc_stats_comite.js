/* ═══ BANC — STATISTIQUES D'USAGE : QUI, AU COMITÉ (01/01/2027) ═══
   Le code d'administration est commun : la page n'avait qu'une ligne « ADM ». Sur le VRAI code :
     C1. l'ouverture porte les initiales, ou les reçoit après coup (comiteAnnonce) ;
     C2. elles ne gonflent ni les actifs de la semaine, ni aucun compteur ;
     C3. getStatsUsage rend des JOURS par membre, et TRACES comble l'avant ;
     C4. la page : une ligne par membre, « pas encore vu », jours sans initiales à part ;
     C5. admin.html : ce qui part, quand, et une seule fois. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { Classeur, extraireFonction, socleMedecins } = require('./stubs');
const { JSDOM, VirtualConsole } = require('jsdom');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const F = (f, n) => extraireFonction(path.join(__dirname, '..', 'gas', f), n);
const dodo = ms => new Promise(r => setTimeout(r, ms));
const il = (n, h) => { const d = new Date(); d.setHours(h === undefined ? 9 : h, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const iso = n => { const d = il(n, 12); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const TETE = ['HORODATAGE', 'NOM', 'INITIALES', 'ROLE'];
const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => { const o = { getContent: () => t, setMimeType: () => o }; return o; } };

function serveur(connexions, traces, liste, retouche) {
  const cl = new Classeur();
  cl.ajouter('MEDECINS', [['ID', 'NOM', 'INITIALES', 'ACTIF', 'DERNIERE_CONNEXION'], ['MAR01', 'MAR01', 'XA', 'O', '']]);
  cl.ajouter('CONNEXIONS', [TETE].concat(connexions || []));
  if (traces) cl.ajouter('TRACES', [['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL']].concat(traces.map(t => [t[0], 2027, 'x', '', '', '', '', t[1], ''])));
  const ctx = vm.createContext({ SpreadsheetApp: { getActiveSpreadsheet: () => cl }, Logger: { log() {} }, ContentService, console, Date,
    _comiteMembres_: () => liste || ['AB', 'CD', 'EF'], _deny: () => ContentService.createTextOutput('{"success":false}') });
  socleMedecins(ctx);
  vm.runInContext("const CONNEXIONS_PLAFOND=10000; const STATS_ORIGINE='2020-01-01';", ctx);
  ['_statsJour_', '_statsLundi_', '_statsFeuille_', '_statsHeureIncr_', '_statsDerniereConnexion_', '_statsActionIncr_', 'statsRecalculer', 'logConnexion', '_act_comiteAnnonce']
    .forEach(n => { let s = F('Indispos.gs', n); if (retouche) s = retouche(n, s); vm.runInContext(s, ctx); });
  vm.runInContext(F('portail.gs', 'getStatsUsage'), ctx);
  const lignes = () => cl.getSheetByName('CONNEXIONS').lignes.slice(1);
  const annonce = (m, role) => JSON.parse(ctx._act_comiteAnnonce({ user: { role: role || 'admin', id: 'ADMIN', membre: m } }).getContent());
  return { cl, ctx, lignes, annonce, stats: () => ctx.getStatsUsage({ role: 'admin', id: 'ADMIN' }) };
}

console.log('\n═══ C1. L\'ouverture dit qui ═══');
{
  const s = serveur();
  s.ctx.logConnexion({ role: 'admin', id: 'AB', membre: 'AB' });
  s.ctx.logConnexion({ role: 'mar', id: 'MAR01', name: 'MAR01', initials: 'XA' });
  V('initiales déjà choisies : notées avec l\'ouverture ; un MAR inchangé', s.lignes().map(l => l[2] + '/' + l[3]).join() === 'AB/admin,XA/mar', s.lignes());
  const t = serveur();
  t.ctx.logConnexion({ role: 'admin', id: 'ADMIN' }); t.ctx.logConnexion({ role: 'mar', id: 'MAR01', initials: 'XA' });
  const r = t.annonce('CD');
  V('choisies ensuite : la ligne est complétée, aucune ligne de plus', r.success && t.lignes().map(l => l[2]).join() === 'CD,XA', t.lignes());
  t.annonce('CD');
  V('rejouer ne change rien', t.lignes().length === 2);
  t.annonce('AB');
  V('changement de personne : une ligne pour la nouvelle', t.lignes().length === 3 && t.lignes()[2][2] === 'AB' && t.lignes()[2][3] === 'admin', t.lignes());
  const u = serveur([[il(1), '', '', 'admin']]); u.annonce('AB');
  V('une ouverture de la veille n\'est jamais attribuée', u.lignes()[0][2] === '' && u.lignes()[1][2] === 'AB', u.lignes());
  const w = serveur([[il(0, 0), '', '', 'admin']]); w.annonce(undefined);
  V('sans initiales valables : rien n\'est écrit', w.lignes().length === 1 && w.lignes()[0][2] === '');
  V('un autre rôle est refusé', w.annonce('AB', 'mar').success === false && w.lignes()[0][2] === '');
}

console.log('\n═══ C2. Aucun compteur gonflé ═══');
{
  const C = [[il(0, 0), 'MAR01', 'XA', 'mar'], [il(0, 0), '', 'AB', 'admin'], [il(0, 0), '', 'CD', 'admin']];
  const sem = s => { s.ctx.statsRecalculer(); return s.cl.getSheetByName('STATS_SEMAINE').lignes[1].slice(1, 3).join('/'); };
  V('semaine : 1 connexion, 1 actif (le comité reste dehors)', sem(serveur(C)) === '1/1', sem(serveur(C)));
  const c = sem(serveur(C, null, null, (n, x) => n === 'statsRecalculer' ? x.replace(/=== 'admin'\) continue;/, "=== 'jamais') continue;") : x));
  V('contre-épreuve : sans la garde, le comité compterait (3/3)', c === '3/3', c);
  const s = serveur([[il(0, 0), '', '', 'admin']]); s.annonce('AB');
  V('annoncer ses initiales n\'est pas une connexion de plus', !s.cl.getSheetByName('STATS_ACTIONS') && !s.cl.getSheetByName('STATS_HEURES'));
}

console.log('\n═══ C3. Ce que rend le serveur ═══');
{
  const C = [[il(40), '', 'EF', 'admin'], [il(20), '', '', 'admin'], [il(8), '', '', 'admin'], [il(2), '', 'AB', 'admin'], [il(2), '', 'AB', 'admin'], [il(1), '', 'CD', 'admin'], [il(0, 0), '', '', 'admin']];
  const r = serveur(C.slice(1), [[il(8), 'comité (AB)'], [iso(7) + ' 10:00:00', 'comité (CD)'], [il(6), 'comité'], [il(5), 'comité (ADMIN)'], [il(4), 'MAR01'], [il(1), 'comité (AB)']]).stats();
  const de = m => r.comite.find(x => x.i === m);
  V('des jours par membre, sans doublon', JSON.stringify(de('AB').j) === JSON.stringify([iso(8), iso(2)]), r.comite);
  V('l\'avant vient des modifications signées (date ou texte)', JSON.stringify(de('CD').j) === JSON.stringify([iso(7), iso(1)]), de('CD'));
  V('après la première ouverture signée, une modification n\'ajoute pas de jour', de('AB').j.indexOf(iso(1)) < 0);
  V('jamais vu : aucune date', de('EF').d === '' && de('EF').j.length === 0, de('EF'));
  V('des dates seulement, jamais un nombre', r.comite.every(m => Object.keys(m).sort().join() === 'd,i,j'));
  V('début connu = le premier jour signé', r.comite_depuis === iso(8), r.comite_depuis);
  V('la ligne du code reste rendue telle quelle', r.admin.j.length === 5, r.admin);
  const s = serveur(C, null); const lu = []; const g = s.cl.getSheetByName.bind(s.cl); s.cl.getSheetByName = n => { lu.push(n); return g(n); };
  const q = s.stats();
  V('identifié depuis plus de 28 jours : TRACES n\'est plus lu, la dernière date reste', lu.indexOf('TRACES') < 0 && q.comite.find(x => x.i === 'EF').d === iso(40) && q.comite.find(x => x.i === 'EF').j.length === 0, lu);
  V('liste vide dans le classeur : aucun membre', serveur(C, null, []).stats().comite.length === 0);
}

console.log('\n═══ C4. La page ═══');
function page(don) {
  const PAGE = lire('docs/stats-usage.html');
  const src = PAGE.slice(PAGE.indexOf("/* ── Qui s'est connecté"), PAGE.indexOf('charger();')), aux = PAGE.slice(PAGE.indexOf('const MOIS ='), PAGE.indexOf('/* ── Compteurs'));
  let sortie = '';
  const document = { getElementById: id => id === 'qui' ? { set innerHTML(v) { sortie = v; } } : null };
  new Function('document', 'D', aux + src + ';tableau();')(document, Object.assign({ medecins: [{ i: 'XA', d: iso(0), j: [iso(0)] }], frise_depuis: iso(60) }, don));
  return new JSDOM('<div>' + sortie + '</div>').window.document;
}
{
  const d = page({ admin: { d: iso(0), j: [iso(20), iso(8), iso(2), iso(1)] }, comite_depuis: iso(8),
    comite: [{ i: 'EF', d: '', j: [] }, { i: 'AB', d: iso(2), j: [iso(8), iso(2)] }, { i: 'CD', d: iso(1), j: [iso(1)] }] });
  const L = [...d.querySelectorAll('.lig')].slice(1), nom = l => l.querySelector('.av').textContent, viol = l => [...l.querySelectorAll('.fr i')].map((c, i) => /--viol/.test(c.getAttribute('style') || '') ? 27 - i : -1).filter(x => x >= 0);
  V('une ligne par membre, du plus récent au plus ancien, jamais vu en dernier', L.map(nom).join() === 'CD,AB,EF', L.map(nom));
  V('les bons jours allumés', viol(L[0]).join() === '1' && viol(L[1]).join() === '8,2', [viol(L[0]), viol(L[1])]);
  V('avant le premier jour connu : pointillés, pas une absence', L[1].querySelectorAll('.hors').length === 19, L[1].querySelectorAll('.hors').length);
  V('« pas encore vu »', /pas encore vu/.test(L[2].textContent) && !L[2].querySelector('.fr'));
  V('les jours d\'avant le premier jour signé ne donnent aucune ligne ADM', !/ADM|sans initiales/.test(d.body.textContent));
  const e = page({ admin: { d: iso(1), j: [iso(1)] }, comite_depuis: iso(1), comite: [{ i: 'AB', d: iso(1), j: [iso(1)] }] });
  V('tous les jours identifiés : la ligne ADM disparaît', !/ADM/.test(e.body.textContent));
  const f = page({ admin: { d: iso(0), j: [iso(3), iso(0)] }, comite_depuis: iso(3), comite: [{ i: 'AB', d: iso(3), j: [iso(3)] }] });
  V('ouverture récente sans initiales : ADM revient, pour ce seul jour', /sans initiales$/.test([...f.querySelectorAll('.lig')].pop().textContent.trim()) && [...f.querySelectorAll('.lig')].pop().querySelectorAll('i[style]').length === 1);
  const g = page({ admin: { d: iso(1), j: [iso(1)] }, comite: [] });
  V('ancien serveur ou liste vide : la ligne unique, comme avant', /Code d'administration/.test(g.body.textContent) && /ADM/.test(g.body.textContent));
}

(async () => {
  console.log('\n═══ C5. Ce que la page admin envoie ═══');
  async function admin(stocke) {
    const balises = [], v = new VirtualConsole();
    const dom = new JSDOM(lire('admin.html'), { runScripts: 'dangerously', virtualConsole: v, url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.Element.prototype.scrollIntoView = () => {}; w.scrollTo = () => {};
      w.Blob = function (p) { this.t = p.join(''); };
      w.navigator.sendBeacon = (u, b) => { balises.push(JSON.parse(b.t)); return true; };
      w.fetch = async () => ({ ok: true, json: async () => ({ success: true, role: 'admin', id: 'ADMIN', year: 2027, comite: ['AB', 'CD'], medecins: [], mailNonLus: 0 }) });
      if (stocke) w.sessionStorage.setItem('comiteQui', stocke);
      ['partage/portail.js', 'partage/comite_qui.js', 'partage/rendu_equite.js', 'partage/dispo_jour.js', 'version.js'].forEach(f => { try { w.eval(lire(f)); } catch (e) {} });
    } });
    const w = dom.window; await dodo(300);
    w.eval("ADMIN_CODE='code'; initDashboard=async function(){}; _batchRestore=function(){}; majCompteurMail=function(){}; _ouvrirAssistantDemande=function(){};");
    return { w, D: w.document, balises };
  }
  {
    const { w, D, balises } = await admin();
    D.getElementById('authInput').value = 'code'; w.eval('authenticate()'); await dodo(300);
    const n = b => b.filter(x => x.action === 'comiteAnnonce').map(x => x.membre + ':' + x.code).join();
    V('avant le choix : rien n\'est annoncé', n(balises) === '');
    D.querySelector('#cqFond .cq-b').click(); await dodo(50);
    V('ouverture déjà notée : le choix part aussitôt, une fois', n(balises) === 'AB:CODE', balises);
    D.querySelectorAll('.cq-item')[1].click(); await dodo(50);
    V('changement de personne : annoncé aussi', n(balises) === 'AB:CODE,CD:CODE', balises);
    w.close();
  }
  {   // ouverture par la copie rapide : le journal part 20 s plus tard
    const { w, D, balises } = await admin();
    w.eval("window.__t=[]; const __st=window.setTimeout; window.setTimeout=function(f,ms){ if(ms===20000){ __t.push(f); return 0; } return __st.apply(window,arguments); }; miroirBootAdmin=async function(){ return { boot:{ success:true, role:'admin', id:'ADMIN', year:2027, comite:['AB','CD'] } }; };");
    D.getElementById('authInput').value = 'code'; w.eval('authenticate()'); await dodo(300);
    D.querySelector('#cqFond .cq-b').click(); await dodo(30);
    V('choix avant le journal : rien de plus à envoyer', balises.length === 0, balises);
    w.eval('__t.forEach(function(f){ f(); })');
    V('le journal part avec les initiales, seul', balises.length === 1 && balises[0].action === 'login' && balises[0].membre === 'AB', balises);
    w.close();
  }
  {
    const { w, D, balises } = await admin();
    w.eval("window.__t=[]; const __st=window.setTimeout; window.setTimeout=function(f,ms){ if(ms===20000){ __t.push(f); return 0; } return __st.apply(window,arguments); }; miroirBootAdmin=async function(){ return { boot:{ success:true, role:'admin', id:'ADMIN', year:2027, comite:['AB','CD'] } }; };");
    D.getElementById('authInput').value = 'code'; w.eval('authenticate()'); await dodo(300);
    w.eval('__t.forEach(function(f){ f(); })');
    D.querySelector('#cqFond .cq-b').click(); await dodo(30);
    V('choix après le journal : journal sans initiales, puis annonce', balises.map(b => b.action + ':' + (b.membre || '')).join() === 'login:,comiteAnnonce:AB', balises);
    w.close();
  }
  console.log(`\n${ok} OK · ${ko} en échec`);
  process.exit(ko ? 1 : 0);
})();
