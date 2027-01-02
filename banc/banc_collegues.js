/* ═══ BANC — À PLUSIEURS SUR LA PAGE DU COMITÉ (02/01/2027) ═══
   Défaut signalé à l'usage : un membre du comité place un MAR, un autre ne le voit pas.
   Rejoué sur le vrai admin.html, avec une copie rapide simulée que le « collègue » modifie :
     1. enregistré mais pas publié → visible, sans être pris pour un geste d'ici ;
     2. la page déjà ouverte se met à jour seule, en lectures seulement ;
     3. rien de ce qui est en cours ici n'est perdu ni ne clignote. */
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 500) : '')); } };
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const MIN = 60000, copie = x => JSON.parse(JSON.stringify(x));

(async () => {
  const L = new Date(); L.setHours(12, 0, 0, 0); L.setDate(L.getDate() - ((L.getDay() + 6) % 7) + 7);   // lundi prochain
  const jours = [...Array(7)].map((_, i) => { const d = new Date(L); d.setDate(d.getDate() + i); return { date: iso(d), day: d.getDate(), isWeekend: i > 4 }; });
  const J = jours[1].date, AN = 2027, dep = new Date(); dep.setDate(dep.getDate() - 14);
  const plan = (a, b) => ({ months: [{ month: 1, days: jours, doctors: [['A', 'AA', a], ['B', 'BB', b]].map(x => ({ id: x[0], initials: x[1], days: jours.map((_, i) => i === 1 ? x[2] : {}) })) }] });
  const poste = (am, pm, x) => Object.assign({ morning: am, afternoon: pm }, x);
  const relais = { cfg: null, plan: null }, appels = [];
  const dom = new JSDOM(lire('admin.html'), { runScripts: 'dangerously', virtualConsole: new VirtualConsole(), url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.fetch = async (u, o) => {
      let c = {}; try { c = JSON.parse(o.body); } catch (e) {}
      appels.push({ u: String(u), c });
      if (/\/read$/.test(u)) { const data = {}; (c.keys || []).forEach(k => { if (k === 'config_admin' && relais.cfg) data[k] = copie(relais.cfg); if (k === 'planning_' + AN && relais.plan) data[k] = copie(relais.plan); }); return { ok: true, json: async () => ({ success: true, data }) }; }
      return { ok: true, json: async () => ({ success: false }) };
    };
    ['partage/portail.js', 'partage/comite_qui.js', 'partage/rendu_equite.js', 'partage/dispo_jour.js', 'version.js'].forEach(f => { try { w.eval(lire(f)); } catch (e) {} }); } });
  const w = dom.window, D = w.document; await new Promise(r => setTimeout(r, 300));
  const cfg = (placements, t, x) => Object.assign({ t: t || Date.now(), placements: { t: t || Date.now(), depuis: iso(dep), jours: { [J]: placements } }, notes: {} }, x);
  const ouvrir = (p, c) => { relais.plan = copie(p); relais.cfg = copie(c); w.__p = copie(p); w.__c = copie(c); appels.length = 0;
    w.eval(`localStorage.clear(); ADMIN_CODE='CODE99'; ADMIN_YEAR=${AN}; ADMIN_YEAR_READONLY=false; marsData=[{id:'A',initiales:'AA',actif:true},{id:'B',initiales:'BB',actif:true}];
      SECTEURS_CFG=['VIS','ORT','END','REA'].map(c=>({code:c,label:c,court:c,aff:c,actif:true})); rebuildSecteursDerivations();
      CS_TYPES=[{code:'CS-END',label:'CS Endo'}]; DATA=__p; _MIROIR_CFG=__c; window._PLAN_NOTES=__c.notes; _localOverrides={}; _localLib={}; _localVides={}; _batchPending={}; _batchInFlight=null; _pendingChanges=0;
      _dataA=Date.now(); _colleguesVus=false; _tsEcriturePlanning=0; _tsNotes=0; _majRelire=0; _majPlanning=Date.now(); currentWeekIdx=0; window._editsLoaded=true; renderWeek();`); };
  const ou = (id, k) => (w.eval('JSON.stringify(window._marPlaces||{})'), (JSON.parse(w.eval('JSON.stringify(window._marPlaces||{})'))[J + '|' + id + '|' + (k || 'am')] || []).join('+'));
  const voyant = () => D.getElementById('statusPub').textContent, garde = () => (w.eval('saveLocalEdits()'), JSON.parse(w.eval('localStorage.getItem(_editsKey())')).overrides);
  const placer = (id, sec, k) => { w.__x = [id, sec, k || 'am']; w.eval(`window._sideCtx={sector:__x[1],date:'${J}',slotKey:__x[2]}; placeMAR(__x[0], __x[0]+__x[0]); clearTimeout(_batchTimer); clearTimeout(_batchMaxTimer);`); };
  const maj = () => w.eval('majCollegues()');
  const VIS = poste('VIS', 'VIS'), END = poste('END', 'END'), P0 = plan(VIS, END);

  console.log('\n═══ 1. Un placement enregistré, pas publié, se voit chez le collègue ═══');
  ouvrir(P0, cfg({ A: ['ORT', 'ORT'] }));
  V('la grille montre ortho, plus viscéral', ou('A') === 'ORT' && ou('A', 'pm') === 'ORT', ou('A'));
  V('la case le montre vraiment, le voyant le compte une fois', /AA/.test(D.getElementById('planTable').innerHTML) && /^1 à publier/.test(voyant()), voyant());
  V('ce navigateur ne le garde pas comme un geste d\'ici', !garde()[J], garde());
  V('les semaines du collègue ne passent pas pour modifiées ici', w.eval('_semainesModifiees().size') === 0);
  ouvrir(plan({ status: 'V' }, END), cfg({ A: ['ORT', 'ORT'] }));
  V('MAR devenu absent : rien d\'affiché, voyant vert', !ou('A') && voyant() === 'À jour ✓', [ou('A'), voyant()]);
  ouvrir(plan(VIS, poste('', 'CS-END')), cfg({ B: ['', 'CS-END', 1] }));
  V('consultation passée en libérale par un collègue : étiquette LIB visible', w.eval(`_localLib['${J}'] && _localLib['${J}'].has('B|pm')`) === true && /^1 à/.test(voyant()), voyant());

  console.log('\n═══ 2. La page ouverte suit, sans recharger ═══');
  ouvrir(P0, cfg({}));
  V('au départ : viscéral, voyant vert', ou('A') === 'VIS' && voyant() === 'À jour ✓');
  relais.cfg = cfg({ A: ['ORT', ''] }, Date.now() + 1); await maj();
  V('le collègue place : la case suit', ou('A') === 'ORT' && ou('A', 'pm') === 'VIS' && /^1 à/.test(voyant()), [ou('A'), voyant()]);
  relais.cfg = cfg({ A: ['REA', ''] }, Date.now() + 2); await maj();
  V('il change d\'avis : la case suit encore, tout de suite', ou('A') === 'REA', ou('A'));
  relais.cfg = cfg({ A: ['REA', ''] }, Date.now() + 3); relais.plan = plan(poste('REA', 'VIS'), END); await maj(); 
  V('il publie : même poste, voyant vert, plus rien en attente', ou('A') === 'REA' && voyant() === 'À jour ✓' && w.eval('Object.keys(_localOverrides).length') === 0, voyant());
  V('lectures seulement : ni écriture au relais, ni appel à Apps Script', appels.length > 0 && appels.every(a => /\/read$/.test(a.u)), appels.map(a => a.u));
  await maj(); await maj(); await maj(); appels.length = 0; w.eval('window.__n=0; window.__rw=renderWeek; renderWeek=function(){ window.__n++; return window.__rw(); }'); await maj();
  V('rien de neuf : une seule lecture, la grille n\'est pas redessinée', appels.length === 1 && w.__n === 0, [appels.length, w.__n]);
  w.eval('renderWeek=window.__rw');
  relais.cfg = cfg({}, Date.now() + 9, { notes: { [J]: { info: 'Réunion' } } }); await maj();
  V('une info du jour ou une fermeture notée par un collègue arrive aussi', /Réunion/.test(D.getElementById('planTable').innerHTML));
  Object.defineProperty(D, 'visibilityState', { value: 'hidden', configurable: true }); appels.length = 0; await maj();
  V('page cachée : aucune lecture', appels.length === 0);
  Object.defineProperty(D, 'visibilityState', { value: 'visible', configurable: true }); w.eval('_majVu=0'); D.dispatchEvent(new w.Event('visibilitychange')); await new Promise(r => setTimeout(r, 50));
  V('retour sur la page : lecture aussitôt', appels.length >= 1, appels.length);
  relais.cfg = null; const avant = ou('A'); await maj();
  V('relais muet : rien ne bouge', ou('A') === avant);

  console.log('\n═══ 3. Ce qui est en cours ici n\'est pas touché ═══');
  ouvrir(P0, cfg({})); placer('A', 'END');
  w.eval('window.__card=document.getElementById("dispoCard"); __card.style.display="block"');
  relais.cfg = cfg({ A: ['ORT', ''], B: ['REA', ''] }, Date.now() + 5); await maj();
  V('mon geste en attente gagne à l\'écran, celui du collègue sur un autre MAR arrive', ou('A') === 'END' && ou('B') === 'REA', [ou('A'), ou('B')]);
  V('le panneau ouvert reste ouvert, la semaine ne change pas', w.__card.style.display === 'block' && w.eval('currentWeekIdx') === 0);
  V('seul mon geste est gardé ici', JSON.stringify(Object.keys(garde()[J])) === '["A"]', garde());
  w.eval('_batchPending={}; _batchInFlight=null;');
  relais.cfg = cfg({ A: ['END', ''], B: ['REA', ''] }, Date.now() + 6); await maj();
  relais.cfg = cfg({ A: ['REA', ''], B: ['REA', ''] }, Date.now() + 7); await maj();
  V('mon geste arrivé au classeur, puis changé par le collègue : je vois le sien sans attendre', ou('A') === 'REA', ou('A'));
  ouvrir(P0, cfg({ A: ['ORT', ''] })); placer('A', 'VIS'); w.eval('_batchPending={}; _batchInFlight=null; renderWeek()');
  V('je remets le MAR comme au publié : le placement du collègue ne revient pas à l\'écran', ou('A') === 'VIS', ou('A'));
  relais.cfg = cfg({ A: ['VIS', ''] }, Date.now() + 8); await maj();
  V('…et c\'est réglé une fois mon geste au classeur', ou('A') === 'VIS' && voyant() === 'À jour ✓' && w.eval('Object.keys(_localOverrides).length') === 0, voyant());
  ouvrir(P0, cfg({})); w.eval('_tsEcriturePlanning=Date.now()'); relais.plan = plan(END, END); relais.cfg = cfg({}, Date.now() + 9, { notes: { x: 1 } }); await maj();
  V('juste après un geste d\'ici, le planning en retard n\'est pas relu', ou('A') === 'VIS', ou('A'));
  ouvrir(P0, cfg({})); w.eval('_tsNotes=Date.now()'); relais.cfg = cfg({}, Date.now() + 9, { notes: { [J]: { info: 'Vieux' } } }); await maj();
  V('une note que je viens d\'écrire n\'est pas écrasée par une copie en retard', !/Vieux/.test(D.getElementById('planTable').innerHTML));
  ouvrir(P0, cfg({})); w.eval(`localStorage.setItem(_pubCle(), String(Date.now()-${5 * MIN})); _dataA=Date.now()-${4 * MIN}`); relais.cfg = cfg({ A: ['ORT', ''] }, Date.now() + 9); w.eval('_majRelire=0'); await maj();
  V('placé par un collègue APRÈS ma publication : voyant orange', /^1 à/.test(voyant()), voyant());
  ouvrir(P0, cfg({ A: ['ORT', ''] })); placer('A', 'REA', 'pm');
  V('le matin au collègue, l\'après-midi à moi : les deux, et seul le mien est gardé', ou('A') === 'ORT' && ou('A', 'pm') === 'REA' && garde()[J].A.am === null && garde()[J].A.pm === 'REA', garde());

  V('la minuterie ne démarre qu\'à la fin de l\'ouverture, une seule fois', w.eval('_majMinuteur') === null && /await mainLoads;\s*if \(!_majMinuteur\) _majMinuteur = setInterval\(majCollegues, MAJ_AUTO_MS\)/.test(lire('admin.html')));

  // CONTRE-ÉPREUVE
  w.eval('window.__ad=_adopterCollegues; _adopterCollegues=function(){}');
  ouvrir(P0, cfg({ A: ['ORT', 'ORT'] }));
  V('contre-épreuve : sans la reprise, le collègue voit encore viscéral (le défaut signalé)', ou('A') === 'VIS' && /^1 à/.test(voyant()), ou('A'));
  console.log(`\n${ok} OK · ${ko} en échec`);
  process.exit(ko ? 1 : 0);
})();
