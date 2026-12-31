/* ═══ BANC — L'ÉCRAN DE POSE DES TP, PILOTÉ POUR DE VRAI (23/08/2026) ═══════
   Pourquoi ce scénario existe : le 23 août au matin, l'écran s'ouvrait BLANC
   en production. Tous les tests étaient au vert — parce qu'ils passaient la clé
   à la page DIRECTEMENT, en mémoire. La copie rapide, elle, met tout en TEXTE.
   `getJoursFeries` renvoyant un ENSEMBLE, les fériés arrivaient en {} : la page
   plantait sur `new Set({})`, et le filet de la connexion avalait l'erreur.

   Ici, rien n'est raccourci : la clé est construite par le vrai code serveur,
   écrite dans un stockage simulé, relue à travers le VRAI Worker, et la VRAIE
   page indispos.html?tp=1 est pilotée jusqu'à l'affichage du calendrier.
   Le seul faux-semblant est l'infrastructure (stockage, réseau) — jamais la
   logique.                                                                  */
const fs = require('fs'), vm = require('vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur, extraireFonction, socleMedecins } = require('./stubs');

let ok = 0, ko = 0;
function V(libelle, condition, detail) {
  if (condition) { ok++; console.log('  ✓ ' + libelle); }
  else { ko++; console.log('  ✗ ' + libelle + (detail !== undefined ? ' → ' + JSON.stringify(detail) : '')); }
}

/* Un service d'anesthésie réduit mais complet : 17 MARs, dont un à 90 % sans
   jours fixes (le profil de test), une garde, un repos, une récupération. */
function classeurDeTest() {
  const cl = new Classeur();
  /* Même forme d'onglets que banc_pose_tp.js : les colonnes de MEDECINS sont
     positionnelles (3 ACTIF, 4 QUOTITE, 6 CODE, 14 rythme_2sur2, 16 jours fixes). */
  const ligneMed = function (id, quotite) {
    return [id, 'DR ' + id, id.slice(0, 2), 'O', quotite, 100, 'C' + id, '', '', '', '', '', '', '', '', '', ''];
  };
  const ids = ['POSEUR'];
  for (let i = 1; i <= 16; i++) ids.push('PLEIN' + String(i).padStart(2, '0'));
  const med = [['ID','NOM','INITIALES','ACTIF','QUOTITE','PCT_GARDES','CODE','EMAIL','DECT','date_debut','date_fin','no_garde','only_18','no_weekend','rythme_2sur2','souhait_plafond','tp_jours_fixes']];
  med.push(ligneMed('POSEUR', 90));
  for (let i = 1; i <= 16; i++) med.push(ligneMed('PLEIN' + String(i).padStart(2, '0'), 100));
  cl.ajouter('MEDECINS', med);
  cl.ajouter('CONFIG', [['CLE','VALEUR'], ['ANNEE_ACTIVE', '2026'], ['ADMIN_CODE', 'ADMINTEST']]);
  cl.ajouter('CONFIG_CONGES', [['QUOTITE','VAC','FORM','CTP'], [100,33,10,0], [90,30,9,26], [80,26,8,3]]);

  const dates = [];
  const d = new Date(2027, 0, 4);
  for (let j = 0; j < 60; j++) {
    dates.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    d.setDate(d.getDate() + 1);
  }
  const grille = function (lignes) {
    const t = [['MÉDECIN'].concat(dates.map(function () { return 'Janvier'; })),
               ['JOUR'].concat(dates.map(function (ds) { return 'LMMJVSD'[(new Date(ds + 'T12:00:00').getDay() + 6) % 7]; })),
               ['N°'].concat(dates.map(function (ds) { return Number(ds.slice(8)); }))];
    ids.forEach(function (id) {
      const l = [id].concat(dates.map(function () { return ''; }));
      (lignes[id] || []).forEach(function (p) {
        const i = dates.indexOf(p[0]);
        if (i >= 0) l[i + 1] = p[1];
      });
      t.push(l);
    });
    return t;
  };
  cl.ajouter('GARDES_2027', grille({ POSEUR: [['2027-01-06', 'G'], ['2027-01-07', 'RG'], ['2027-01-08', 'R']] }));
  cl.ajouter('INDISPOS_2027', grille({ POSEUR: [['2027-01-11', 'VAC'], ['2027-01-12', 'TP']] }));
  cl.ajouter('LIENS_R_2027', [['A']]);
  return cl;
}

function construireCle(cl, annee) {
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set, RegExp, parseInt, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: function () { return cl; } }, Logger: { log: function () {} },
    Utilities: { formatDate: function (d) { return d.toISOString().slice(0, 10); } },
    Session: { getScriptTimeZone: function () { return 'Europe/Paris'; } } });
  ctx.globalThis = ctx;
  socleMedecins(ctx);   // (14/09/2026) COL_MED, _medecinsRows_, _medecinsInvalider_ (code.gs)
  require('./stubs').socleReliquats(ctx);   // (26/11/2026) reliquat de vacances de l'année précédente
  vm.runInContext('function logAction(){}', ctx);
  vm.runInContext('function _configRows_(){ return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("CONFIG").getDataRange().getValues(); }', ctx);
  ['getActiveYear', 'getPremierJourPlanning', 'reconstruireDatesHeaders', 'buildDateToCol', 'getJoursFeries', 'seuilsPresence_']
    .forEach(function (n) { vm.runInContext(extraireFonction('../gas/code.gs', n), ctx); });
  vm.runInContext('let _medFlagsCache = null;', ctx);
  vm.runInContext(extraireFonction('../gas/code.gs', 'getMedecinFlags'), ctx);
  vm.runInContext(extraireFonction('../gas/generateur_gardes.gs', 'estSemaineOff'), ctx);
  vm.runInContext('let _quotasCache = null;', ctx);
  ['_phaseTp_', 'getIndisposForDoctor', '_loadQuotasConges', 'getQuotasConges', '_tpFixeDe_', '_quotiteDe_', '_quotiteDatee_', '_quotaTpDe_', '_tpDepuisDe_',
   '_tpFermesEntete_', '_tpFermesSheet_', '_tpFermes_', '_tpDemandesSheet_', '_tpDemandes_',
   '_tpMondePresence_', '_tpRouvrirSiLibere_', '_vacJoursFixes_', '_construirePoseTp_']
    .forEach(function (n) { vm.runInContext(extraireFonction('../gas/Indispos.gs', n), ctx); });
  return vm.runInContext('_construirePoseTp_(' + annee + ')', ctx);
}

/* Monte la vraie page avec le stockage fourni, et rend son état final. */
async function ouvrirLaPage(M, code) {
  const srcW = fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W =');
  const wctx = vm.createContext({ console, JSON, Object, String, Number, Array, Math, Set, RegExp, Date, Promise,
    crypto: require('crypto').webcrypto, TextEncoder, Response, Request, Headers, URL });
  wctx.globalThis = wctx; vm.runInContext(srcW, wctx);
  const WK = wctx.__W;
  const KV = { get: async function (k) { return M.has(k) ? M.get(k) : null; },
               put: async function (k, v) { M.set(k, v); }, delete: async function (k) { M.delete(k); },
               list: async function (o) { return { keys: [...M.keys()].filter(function (k) { return k.startsWith(o.prefix || ''); }).map(function (name) { return { name }; }) }; } };
  const env = { KV, PUSH_TOKEN: 'JETON' };

  const contenu = fs.readFileSync('../indispos.html', 'utf8');
  const vc = new VirtualConsole(); const erreurs = [];
  vc.on('jsdomError', function (e) { erreurs.push(e.message); });
  const dom = new JSDOM(contenu, { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/indispos.html?tp=1', pretendToBeVisual: true,
    beforeParse: function (win) {
      win.matchMedia = function () { return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }; };
      win.Element.prototype.scrollIntoView = function () {};
      win.HTMLElement.prototype.scrollIntoView = function () {};
      win.scrollTo = function () {};
      win.eval(fs.readFileSync('../partage/session.js', 'utf8'));
      win.eval(fs.readFileSync('../partage/portail.js', 'utf8'));   // (14/09/2026) le socle, comme le vrai site
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = function () { return true; };
  w.__appels = [];
  w.fetch = async function (url, opt) {
    const u = String(url);
    w.__appels.push({ t: Date.now(), url: u.includes('workers.dev') ? 'RELAIS' : 'GAS', taille: (opt && opt.body || '').length });
    if (u.includes('workers.dev')) {
      await new Promise(function (r) { setTimeout(r, 40); });   // latence réelle du relais
      return WK.fetch(new Request('https://worker' + u.replace(/^https:\/\/[^/]+/, ''), { method: 'POST', body: opt.body }), env);
    }
    // Apps Script volontairement injoignable : la copie rapide doit suffire.
    return { ok: true, json: async function () { return { success: false, error: 'GAS injoignable (banc)' }; } };
  };
  await new Promise(function (r) { setTimeout(r, 300); });
  /* Le squelette ne vit que le temps de la lecture réseau : on guette en
     continu plutôt qu'à un instant choisi, sinon on mesure sa propre latence. */
  let jete = null, squeletteVuPendant = false;
  const guet = setInterval(function () {
    if (w.document.getElementById('tpxSquelette')) squeletteVuPendant = true;
  }, 1);
  const p = w.doLogin(code, true);   // reconnexion silencieuse : le code est en mémoire
  try { await p; } catch (e) { jete = e; }
  clearInterval(guet);
  await new Promise(function (r) { setTimeout(r, 500); });
  const vis = function (id) { const e = w.document.getElementById(id); return e ? (e.style.display || 'defaut') : 'ABSENT'; };
  const grille = w.document.getElementById('tpxGrid');
  const ferme = w.document.getElementById('tpxFerme');
  return { w, erreurs, jete, appels: w.__appels, squeletteVuPendant: squeletteVuPendant,
           squeletteRestant: !!w.document.getElementById('tpxSquelette'), tpApp: vis('tpApp'), tpxFerme: vis('tpxFerme'),
           cases: grille ? grille.children.length : 0,
           texteFerme: ferme ? ferme.textContent.trim() : '',
           quota: (w.document.getElementById('tpxReste') || {}).textContent || '' };
}


/* Monte admin.html et rend de quoi piloter le bloc comité. */
async function ouvrirAdmin(M, codeAdmin) {
  const srcW = fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W =');
  const wctx = vm.createContext({ console, JSON, Object, String, Number, Array, Math, Set, RegExp, Date, Promise,
    crypto: require('crypto').webcrypto, TextEncoder, Response, Request, Headers, URL });
  wctx.globalThis = wctx; vm.runInContext(srcW, wctx);
  const WK = wctx.__W;
  const KV = { get: async function (k) { return M.has(k) ? M.get(k) : null; },
               put: async function (k, v) { M.set(k, v); }, delete: async function (k) { M.delete(k); },
               list: async function (o) { return { keys: [] }; } };
  const env = { KV, PUSH_TOKEN: 'JETON' };
  const contenu = fs.readFileSync('../admin.html', 'utf8');
  const vc = new VirtualConsole(); const erreurs = [];
  vc.on('jsdomError', function (e) { erreurs.push(e.message); });
  const dom = new JSDOM(contenu, { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
    beforeParse: function (win) {
      win.matchMedia = function () { return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }; };
      win.Element.prototype.scrollIntoView = function () {};
      win.HTMLElement.prototype.scrollIntoView = function () {};
      win.scrollTo = function () {}; win.alert = function () {}; win.confirm = function () { return true; };
      win.eval(fs.readFileSync('../partage/session.js', 'utf8'));
      win.eval(fs.readFileSync('../partage/portail.js', 'utf8'));   // (14/09/2026) le socle, comme le vrai site
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = function () { return true; };
  const envoyes = [];
  w.fetch = async function (url, opt) {
    const u = String(url);
    if (u.includes('workers.dev')) {
      return WK.fetch(new Request('https://worker' + u.replace(/^https:\/\/[^/]+/, ''), { method: 'POST', body: opt.body }), env);
    }
    const p = JSON.parse(opt.body || '{}');
    envoyes.push(p);
    if (p.action === 'deciderJourTpLot') {
      return { ok: true, json: async function () { return { success: true, faits: (p.decisions || []).length, rates: 0,
        detail: (p.decisions || []).map(function (d) { return Object.assign({ success: true }, d); }) }; } };
    }
    if (p.action === 'deciderJourTp') {
      return { ok: true, json: async function () { return { success: true, date: p.date, doctorId: p.doctorId,
        fermes: [], rendues: {}, quota: { valides: 1, total: 26 } }; } };
    }
    return { ok: true, json: async function () { return { success: false, error: 'action non simulée' }; } };
  };
  await new Promise(function (r) { setTimeout(r, 400); });
  /* ADMIN_CODE est un `let` de la page : on l'affecte dans son propre contexte. */
  w.eval('ADMIN_CODE = ' + JSON.stringify(codeAdmin));
  return { w, envoyes, erreurs };
}

(async function () {
  console.log('\n═══ 1. La clé fait le voyage, la page monte le calendrier ═══');
  const cl = classeurDeTest();
  const cle = construireCle(cl, 2027);
  V('le serveur construit une clé ouverte', cle && !cle.ferme && cle.year === 2027, cle && cle.ferme);
  V('les fériés en sortent en LISTE, pas en ensemble (défaut du 23/08)',
    Array.isArray(cle.joursFeries), Object.prototype.toString.call(cle.joursFeries));

  const crypto = require('crypto');
  const CODE = 'CODE1';
  const M = new Map();
  M.set('acces', JSON.stringify({ users: [{ h: crypto.createHash('sha256').update(CODE).digest('hex'),
    id: 'POSEUR', role: 'mar', name: 'DR POSEUR', initials: 'PO', quotite: 90, tpFixe: false }],
    phaseTp: { actif: true, annee: 2027, annees: [2027] }, indisposYear: 2027, indisposOuverte: true }));
  M.set('pose_tp_2027', JSON.stringify(cle));       // ← le VOYAGE : mise en texte

  const r = await ouvrirLaPage(M, CODE);
  V('aucune erreur JavaScript à l\'ouverture', r.erreurs.length === 0 && !r.jete, r.erreurs.slice(0, 2));
  V('l\'écran de pose est AFFICHÉ', r.tpApp === 'block', { tpApp: r.tpApp, ferme: r.tpxFerme });
  V('le calendrier porte ses cases (7 en-têtes + les jours du mois)', r.cases > 30, r.cases);
  V('le quota du MAR à 90 % est affiché', /26/.test(r.quota), r.quota);
  {
    /* (17/12/2026) Le petit chiffre = présents s'il pose (comme la récup), et il colle à la couleur. */
    const cases = [...r.w.document.querySelectorAll('#tpxGrid .tpx-day')].filter(c => c.querySelector('.tpx-eff'));
    const mois = r.w.eval('TPX.annee') + '-' + String(r.w.eval('TPX.mois') + 1).padStart(2, '0');
    const okCases = cases.filter(c => { const n = c.querySelector('.tpx-num').textContent.padStart(2, '0');
      return c.querySelector('.tpx-eff').textContent === String(r.w.eval('TPX.presents["' + mois + '-' + n + '"]') - 1); });
    V('(17/12/2026) le petit chiffre de chaque jour = présents APRÈS la pose', cases.length > 5 && okCases.length === cases.length, [cases.length, okCases.length]);
    const S = r.w.eval('TPX.seuils');
    V('(17/12/2026) un jour vert affiche au moins le seuil de confort', cases.filter(c => c.classList.contains('libre')).every(c => Number(c.querySelector('.tpx-eff').textContent) >= S.confort));
  }
  console.log('    [chrono] appels réseau avant affichage :', r.appels.map(function (a) { return a.url; }).join(' + '));
  V('un seul aller-retour réseau bloque l\'affichage (la copie rapide)',
    r.appels.filter(function (a) { return a.url === 'RELAIS'; }).length === 1, r.appels.map(function (a) { return a.url; }));
  V('pendant cette attente, un squelette occupe l\'écran — jamais du vide', r.squeletteVuPendant);
  V('…et il disparaît dès que le calendrier est là', !r.squeletteRestant);
  V('JAMAIS d\'écran blanc : quelque chose est toujours visible',
    r.tpApp === 'block' || r.tpxFerme === 'block', { tpApp: r.tpApp, ferme: r.tpxFerme });

  console.log('\n═══ 2. Une clé abîmée donne un MESSAGE, jamais du vide ═══');
  /* Exactement le défaut du 23/08 : les fériés arrivent en objet vide, comme
     le ferait un serveur pas encore mis à jour. */
  const abimee = JSON.parse(JSON.stringify(cle));
  abimee.joursFeries = {};
  const M2 = new Map(M);
  M2.set('pose_tp_2027', JSON.stringify(abimee));
  const r2 = await ouvrirLaPage(M2, CODE);
  V('la page tient le coup et affiche quand même le calendrier',
    r2.tpApp === 'block' || r2.tpxFerme === 'block', { tpApp: r2.tpApp, ferme: r2.tpxFerme });
  V('aucune erreur non rattrapée', !r2.jete, r2.jete && r2.jete.message);

  console.log('\n═══ 3. Hors phase : un message clair, pas une page vide ═══');
  const cl3 = classeurDeTest();
  cl3.supprimer ? cl3.supprimer('LIENS_R_2027') : null;
  const M3 = new Map(M);
  M3.set('pose_tp_2027', JSON.stringify({ success: true, ferme: true, year: 2027 }));
  const r3 = await ouvrirLaPage(M3, CODE);
  V('l\'écran « pose fermée » s\'affiche', r3.tpxFerme === 'block', { tpApp: r3.tpApp, ferme: r3.tpxFerme });
  V('et il porte un texte lisible', r3.texteFerme.length > 30, r3.texteFerme.slice(0, 60));


  console.log('\n═══ 3 bis. (16/11/2026) Semaine Réa 1 : grisée, badge, et la pose demande confirmation ═══');
  {
    const cleR = JSON.parse(JSON.stringify(cle));
    cleR.parMar.POSEUR.rea1 = ['2027-01-18', '2027-01-19', '2027-01-20', '2027-01-21', '2027-01-22'];
    const MR = new Map(M);
    MR.set('pose_tp_2027', JSON.stringify(cleR));
    const rr = await ouvrirLaPage(MR, CODE);
    const d = rr.w.document;
    const caseDu = n => [...d.querySelectorAll('#tpxGrid .tpx-day')].find(c => (c.querySelector('.tpx-num') || {}).textContent === String(n));
    V('aucune erreur JavaScript', rr.erreurs.length === 0 && !rr.jete, rr.erreurs.slice(0, 2));
    V('les 5 jours de la semaine Réa 1 portent le badge RÉA 1', [18, 19, 20, 21, 22].every(n => caseDu(n) && caseDu(n).classList.contains('rea1') && /RÉA 1/.test(caseDu(n).textContent)), caseDu(19) && caseDu(19).outerHTML);
    V('…et restent touchables (pas « hors de portée »)', !caseDu(19).classList.contains('hors-portee'));
    V('le jour d\'avant et le samedi, non', !caseDu(15).classList.contains('rea1') && !caseDu(23).classList.contains('rea1'));
    rr.w.tpxClic('2027-01-19');
    const hint = d.getElementById('tpxHint').textContent;
    V('toucher le mardi 19 : la question s\'affiche, rien n\'est posé', /tombe dans votre semaine Réa 1/.test(hint) && !caseDu(19).classList.contains('pose') && !!d.getElementById('tpxOuiRea1'), hint);
    d.getElementById('tpxNonRea1').click();
    V('« Annuler » : rien n\'est posé, la question disparaît', !caseDu(19).classList.contains('pose') && !d.getElementById('tpxOuiRea1'));
    rr.w.tpxClic('2027-01-19');
    d.getElementById('tpxOuiRea1').click();
    V('« Confirmer ce jour » : le jour est posé (à enregistrer)', caseDu(19).classList.contains('pose') && /1 changement/.test(d.getElementById('tpxSaveTxt').textContent), caseDu(19).className);
    rr.w.tpxClic('2027-01-25');
    V('un jour hors semaine Réa 1 se pose sans question', caseDu(25).classList.contains('pose') && !d.getElementById('tpxOuiRea1'));
    { let envoi = null;   // (30/12/2026) la confirmation part avec l'enregistrement (gardée dans HISTORIQUE)
      rr.w.apiCall = async (act, p) => { if (act === 'saveIndispos') envoi = p; return { success: false, error: 'non simulé' }; };
      await rr.w.tpxEnregistrer();
      V('l\'enregistrement transmet le seul jour confirmé en semaine Réa 1', envoi && JSON.stringify(envoi.confirmesRea1) === '["2027-01-19"]' && envoi.indispos['2027-01-25'] === 'TP', envoi);
      V('la question annonce que la réponse est gardée', /Prévenez l'équipe réa\..*gardée dans l'historique/.test(hint), hint); }
    const M0 = new Map(M);
    const r0 = await ouvrirLaPage(M0, CODE);
    const c0 = [...r0.w.document.querySelectorAll('#tpxGrid .tpx-day')].find(c => (c.querySelector('.tpx-num') || {}).textContent === '19');
    V('contre-épreuve — clé sans semaine Réa 1 : aucun badge', c0 && !c0.classList.contains('rea1'));
  }

  console.log('\n═══ 4. Le comité clique « Valider » — et ça part vraiment ═══');
  {
    /* Défaut du 23/08 : le bloc comité appelait `apiCall`, qui n'existe pas
       dans admin.html (cette page parle au serveur par `api({action})`).
       Chaque clic levait une erreur silencieuse : l'alerte s'affichait, les
       boutons ne faisaient RIEN. Ici, le bouton est réellement cliqué. */
    const cleTPA = JSON.parse(JSON.stringify(cle));
    cleTPA.parMar['POSEUR'].jours['2027-02-18'] = 'TPA';
    cleTPA.presents['2027-02-18'] = 14;
    const M4 = new Map();
    M4.set('acces', JSON.stringify({ users: [{ h: require('crypto').createHash('sha256').update('ADMINTEST').digest('hex'),
      id: 'ADMIN', role: 'admin', name: 'Comité', initials: 'ADM' }],
      phaseTp: { actif: true, annee: 2027, annees: [2027] }, indisposYear: 2027, indisposOuverte: true }));
    M4.set('pose_tp_2027', JSON.stringify(cleTPA));
    const A = await ouvrirAdmin(M4, 'ADMINTEST');
    V('admin.html se charge sans erreur', A.erreurs.length === 0, A.erreurs.slice(0, 2));
    V('le bloc comité expose bien ses fonctions', typeof A.w.tpcCharger === 'function' && typeof A.w.tpcDecider === 'function');
    await A.w.tpcCharger();
    await new Promise(function (r) { setTimeout(r, 200); });
    /* TPC est un `let` de la page : il ne vit pas sur window — on le lit
       dans son propre contexte, comme ADMIN_CODE. */
    const demandes = function () { return A.w.eval('JSON.parse(JSON.stringify(TPC ? TPC.demandes : []))'); };
    /* (19/11/2026) Plus d'encart orange : la demande vit dans la tuile Temps
       partiel. Ici les contrôles ne sont pas chargés : la tuile s'affiche seule
       (place de secours), la demande reste tranchable. */
    const doc4 = A.w.document;
    const sec = doc4.getElementById('ctlTpSecours');
    V('la tuile Temps partiel s\'affiche avec la demande en attente',
      sec && /bx-tp/.test(sec.innerHTML) && /1 jour<\/b> à valider/.test(sec.innerHTML) && demandes().length === 1, sec && sec.textContent.slice(0, 160));
    V('…plus aucun encart orange à part', !doc4.getElementById('tpcAlerte') && !doc4.querySelector('.tpc-alerte'));
    V('la fenêtre de validation est fermée au départ', !doc4.getElementById('tpcFond').classList.contains('on'));
    sec.querySelector('.bx-tpv button').click();
    V('« Valider → » ouvre la liste par-dessus l\'onglet', doc4.getElementById('tpcFond').classList.contains('on')
      && doc4.querySelectorAll('#tpcListe .tpc-ligne').length === 1);
    A.envoyes.length = 0;
    let jete = null;
    /* (23/08/2026) Marquer ne parle plus au serveur : le comité marque sa
       liste, puis l'envoie d'un coup. On vérifie les deux temps. */
    try { A.w.tpcDecider(0, 'ok'); } catch (e) { jete = e; }
    V('le clic « Valider » n\'a levé AUCUNE erreur', !jete, jete && jete.message);
    V('…et n\'a RIEN envoyé au serveur : rien n\'est écrit avant le bouton',
      A.envoyes.filter(p => /deciderJourTp/.test(p.action || '')).length === 0, A.envoyes.map(p => p.action));
    V('la ligne passe à « validé » dans l\'écran', demandes()[0].etat === 'ok', demandes()[0]);
    const barre = A.w.document.getElementById('tpcBarre');
    V('la barre d\'envoi apparaît', barre && barre.style.display === 'flex', barre && barre.style.display);
    V('la tuile suit la décision marquée (« à enregistrer »)', /1 jour<\/b> à enregistrer/.test(sec.innerHTML) && /✓ validé/.test(sec.innerHTML), sec.textContent.slice(0, 200));
    try { await A.w.tpcEnvoyer(); } catch (e) { jete = e; }
    const envoi = A.envoyes.filter(p => p.action === 'deciderJourTpLot')[0];
    V('l\'envoi groupé part, en UNE requête', !!envoi && !jete, A.envoyes.map(p => p.action));
    /* (29/11/2026 — vu en réel le 26/11) La fenêtre se referme quand tout est tranché : le
       résultat doit RESTER visible dans la tuile, et la copie rapide pas encore rafraîchie
       ne doit pas remontrer le jour comme en attente. */
    V('après l\'envoi : la fenêtre se referme (plus rien à valider)', !doc4.getElementById('tpcFond').classList.contains('on'));
    V('…mais le résultat reste affiché dans la tuile, avec le jour', /1 décision enregistrée : .*18\/02/.test(sec.textContent), sec.textContent.slice(0, 200));
    V('…jusqu\'à « Compris »', (A.w.eval('tpcBilanFermer()'), !/décision enregistrée/.test(sec.textContent)), sec.textContent.slice(0, 120));
    V('le jour enregistré est retenu sur ce poste (15 min)', !!A.w.eval('_tpcFaitsLire()')['POSEUR|2027-02-18'], A.w.eval('JSON.stringify(_tpcFaitsLire())'));
    const admPg = fs.readFileSync('../admin.html', 'utf8');
    V('…et écarté au rechargement tant que la copie rapide ne le sait pas', /&& !faits\[id \+ '\|' \+ ds\] && !faits\['\*\|' \+ ds\]\)/.test(admPg));
    V('réponse perdue : plus de « rien n\'a été enregistré » (le serveur a pu tout faire)', !/rien n\\'a été enregistré, vous pouvez réessayer/.test(admPg) && /un jour déjà enregistré ne sera pas compté deux fois/.test(admPg));
    /* Tuiles affichées : la bande vit DANS la tuile Temps partiel, pas à côté. */
    A.w.eval(`TPC.presents['2027-02-19'] = 14; TPC.demandes = [{ id: 'POSEUR', jour: '2027-02-19', etat: null }];
      CTL = Object.assign(CTL, { an: 2026, items: [], oks: {}, prevenus: {}, presence: {}, charge: true }); renderControles();`);
    /* (19/12/2026) Onglet réorganisé : la demande n'est plus dans une tuile, elle est dans « À décider ». */
    const aDecider = doc4.querySelector('#ctlContenu #ctlDecider');
    V('contrôles affichés : la demande est dans « À décider », avec ses boutons, et plus à côté', aDecider && /19 février 2027/.test(aDecider.textContent) && !!aDecider.querySelector('.tpc-b-ok')
      && !/bx-tp/.test(doc4.getElementById('ctlTpSecours').innerHTML), aDecider && aDecider.textContent.slice(0, 160));
    V('contre-épreuve — sans demande, le bloc « À décider » disparaît', (A.w.eval('TPC.demandes = []; renderControles();'), !doc4.querySelector('#ctlContenu #ctlDecider')));
    V('…il porte l\'année, le code du comité et la décision',
      envoi && envoi.year === 2027 && !!envoi.code
      && envoi.decisions[0].decision === 'valider' && envoi.decisions[0].doctorId === 'POSEUR'
      && envoi.decisions[0].date === '2027-02-18', envoi && envoi.decisions);
    const adm = fs.readFileSync('../admin.html', 'utf8');
    V('témoin : plus aucun appel à un `apiCall` inexistant dans admin.html', !/apiCall\(/.test(adm));
  }

  
/* ═══ (06/09/2026) REFONTE VISUELLE DE LA TUILE ════════════════════════
   Même direction que la campagne, fonctionnement inchangé. Quatre inconforts :
   la case était haute (62 px) et sa couleur tenait dans un badge de mot ; les
   outils étaient EN HAUT ; l'aide occupait la moitié d'un écran en permanence ;
   et « tendu » (un jour du service, encore ouvert mais serré) portait la même
   couleur que « demandé » (VOTRE jour, en attente du comité).
   Ajouté : l'écran sert TOUTE L'ANNÉE — un jour de temps partiel écoulé garde
   sa couleur en atténué, il reste compté ; aujourd'hui est cerclé. */
{
  const fsx = require('fs');
  const pg = fsx.readFileSync(__dirname + '/../indispos.html', 'utf8');
  const W = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); }
    else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0,200) : '')); } };
  console.log('\n─── La refonte visuelle ───');
  const iOut = pg.indexOf('<div class="vcx-bas" id="tpxLegend">');   // (25/11/2026) lot 3 : habillage des vacances
  const iCal = pg.indexOf('<div class="vcx-grid" id="tpxGrid">');
  W('les outils sont SOUS le calendrier', iOut > iCal, { outils: iOut, calendrier: iCal });
  W('…et collants', /\.vcx-bas\{position:sticky/.test(pg));
  W('la case est carrée et la couleur la remplit',
    /\.tpx-day\{[\s\S]{0,120}aspect-ratio:1/.test(pg)
    && /\.tpx-day\.pose\{background:var\(--tpx-fg\)/.test(pg));
  W('un jour écoulé garde sa couleur, atténué et figé',
    /\.tpx-day\.passe\{opacity:\.45;cursor:default\}/.test(pg)
    && /if \(e\.passe\) cls \+= ' passe';/.test(pg));
  W('aujourd\'hui est cerclé', /\.tpx-day\.auj\{box-shadow/.test(pg)
    && /if \(ds === tpxAujourdhui\(\)\) cls \+= ' auj';/.test(pg));
  W('« demandé » se distingue de « tendu »',
    /\.tpx-day\.reserve\{background:var\(--tpx\);border:1\.5px dashed/.test(pg)
    && /\.tpx-day\.reserve::after\{content:'⏳'/.test(pg));
  W('la légende tient en une ligne sous le calendrier, comme sur les vacances',
    !/<details class="tpx-aide">/.test(pg) && /Demandé au comité/.test(pg) && /sur demande<\/span>/.test(pg));
  W('…et décrit le jour écoulé', /Pâle : jour passé, compté/.test(pg));
  W('la jauge se lit en trois temps',
    /id="tpxJaugePasse"/.test(pg) && /id="tpxJaugeRes"/.test(pg)
    && /function tpxComptePasses\(\)/.test(pg));
  W('l\'outil de pose estompe les jours hors de portée',
    /cls \+= ' hors-portee'/.test(pg) && /\.tpx-day\.hors-portee\{opacity/.test(pg));
  W('changer d\'outil redessine le calendrier', /if \(document\.getElementById\('tpxGrid'\)\) tpxRendre\(\);/.test(pg));
  W('les refus s\'écrivent sous le calendrier', /function tpxRefus\(msg\)/.test(pg)
    && (pg.match(/tpxRefus\(/g) || []).length >= 4);
  W('le motif d\'un refus passe sous le jour', /class="tpx-recap-motif"/.test(pg));
  W('le serveur juge toujours : rien de la logique n\'a bougé',
    /onclick="tpxEnregistrer\(\)"/.test(pg) && /function tpxEtat\(ds\)/.test(pg));
}


/* ═══ (25/11/2026) LOT 3 — LA POSE DES TP PREND L'HABILLAGE DES VACANCES ═══
   Demande du responsable : « aligner la DA des deux sinon ça fait moche ».
   Mêmes blocs, accent violet ; la logique TP (jaune = demande au comité, pas
   de préavis) ne bouge pas — les scénarios plus haut la rejouent au clic. */
{
  const fsx = require('fs');
  const pg = fsx.readFileSync(__dirname + '/../indispos.html', 'utf8');
  const W = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); }
    else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0,200) : '')); } };
  console.log('\n─── Lot 3 : même habillage que les vacances ───');
  const tp = pg.slice(pg.indexOf('<div class="app" id="tpApp"'), pg.indexOf('id="tpxFerme"'));
  const vac = pg.slice(pg.indexOf('<div class="app" id="vacApp"'), pg.indexOf('id="vcxFerme"'));
  ['vcx-phase', 'vcx-jauge', 'month-nav', 'vcx-grid', 'vcx-leg', 'vcx-hint', 'vcx-bas', 'vcx-outils', 'vcx-save'].forEach(function (b) {
    W('bloc « ' + b + ' » présent sur les deux écrans', tp.indexOf('class="' + b) !== -1 && vac.indexOf('class="' + b) !== -1);
  });
  W('les blocs se suivent dans le même ordre',
    ['vcx-phase', 'vcx-jauge', 'month-nav', 'vcx-grid', 'vcx-leg', 'vcx-hint', 'vcx-bas'].every(function (b, i, t) {
      return i === 0 || (tp.indexOf('class="' + t[i - 1]) < tp.indexOf('class="' + b) && vac.indexOf('class="' + t[i - 1]) < vac.indexOf('class="' + b)); }));
  W('l\'accent devient le violet du temps partiel', /#tpApp\{--vcx:var\(--tpx-fg\);--vcx-pale:var\(--tpx\)\}/.test(pg));
  W('les jours de la semaine ont la même en-tête', /h\.className = 'vcx-h'; h\.textContent = d;/.test(pg));
  W('la case TP reste carrée sur téléphone', !/max-width:420px\)\{ \.tpx-day\{min-height/.test(pg));
  W('un jour impossible est sur fond blanc, comme sur les vacances', /#tpApp \.tpx-day\.bloque\{background:var\(--white\)/.test(pg));
  W('« Enregistrer » est grisé tant que rien n\'attend',
    /id="tpxBtnSave" onclick="tpxEnregistrer\(\)" disabled/.test(tp) && /getElementById\('tpxBtnSave'\)\.disabled = !c\.attente/.test(pg));
  W('…et le reste après un enregistrement sans reste', /btn\.disabled = !\(TPX && tpxCompte\(\)\.attente\)/.test(pg));
  W('en-tête « Pose ouverte · année » et jauge « Jours accordés · année »',
    /'Pose ouverte · ' \+ TPX\.annee/.test(pg) && /'Jours accordés · ' \+ TPX\.annee/.test(pg));
  W('la phrase de la jauge suit celle des vacances (déjà pris · à venir · il vous reste)',
    /pris \+ ' déjà pris · ' \+ aVenir \+ ' à venir'/.test(pg));
  W('plus aucun style orphelin de l\'ancien habillage', !/^\.tpx-(legend|tool|savebar|btn-save|aide|stats|phase|pastille)/m.test(pg));
}

console.log(`\n${ko === 0 ? '✅' : '❌'} banc_pose_tp_page : ${ok} vérifications, ${ko} échec(s)`);
  process.exit(ko === 0 ? 0 : 1);
})();
