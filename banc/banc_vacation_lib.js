/* ═══ BANC — VACATION LIB D'ENDO DANS L'ADMIN (30/12/2026) ═══
   Demande du responsable : rien ne disait, dans l'onglet Planning, qui fait la vacation lib d'endo.
   Règle : lundi après-midi ← consultation LIB du mardi précédent ; mardi ← celle du jeudi précédent.
   Violet = il y est ; pointillés = à placer d'un clic ; rouge = absent ou ailleurs, on choisit un
   remplaçant, qui porte alors l'étiquette LIB.
   Ce qui ne doit JAMAIS arriver : un MAR désigné sans consultation LIB ; une étiquette LIB effacée
   parce qu'on place ensuite le matin ; la vacation montrée comme une consultation lib.
   La VRAIE page, dans un navigateur simulé. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const MARS = [['ALPHA', 'AL'], ['BRAVO', 'BR'], ['CHARLI', 'CH'], ['DELTA', 'DE']];
function mois(y, m, de, a) {
  const days = [];
  for (let d = de || 1; d <= (a || new Date(y, m, 0).getDate()); d++) { const j = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    days.push({ date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d, weekday: j, dow: j, isWeekend: j === 0 || j === 6, isFerie: false }); }
  return { id: `${y}-${String(m).padStart(2, '0')}`, label: 'm', year: y, month: m, days, weeks: [],
    doctors: MARS.map(([id, initials]) => ({ id, initials, days: days.map(() => ({ status: '', morning: '', afternoon: '', cs: '' })) })) };
}
const poser = (mo, date, id, e) => Object.assign(mo.doctors.find(d => d.id === id).days[mo.days.findIndex(d => d.date === date)], e);
const sec = (code, label, cs, i) => ({ code, label, court: code, aff: label, icon: '', bg: null, fg: null, cs, actif: true, xlLabel: label, xlBg: 'F2F2F2', xlRows: 2, ordre: i });

(async () => {
  const vc = new VirtualConsole(), erreurs = []; vc.on('jsdomError', e => erreurs.push(e.message));
  const dom = new JSDOM(fs.readFileSync('../admin.html', 'utf8'), {
    runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(win) { win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8')); }   /* (14/09/2026) le socle, comme le vrai site */,
  });

  const w = dom.window; await dodo(500); w.Element.prototype.scrollIntoView = () => {};
  // Semaine du lundi 11/01/2027 : consultations du mardi 05 et du jeudi 07.
  const monde = (poses, opt) => {
    opt = opt || {}; const M = opt.mois || [mois(2027, 1, 4)];
    Object.keys(poses).forEach(d => Object.keys(poses[d]).forEach(id => { const p = poses[d][id]; M.forEach(m => { if (m.days.some(x => x.date === d)) poser(m, d, id, { status: p.st || '', morning: p.am || '', afternoon: p.pm || '', lib: !!p.lib }); }); }));
    w.eval(`DATA = ${JSON.stringify({ months: M })}; ADMIN_YEAR = 2027; marsData = ${JSON.stringify(MARS.map(([id, initiales]) => ({ id, initiales, actif: true })))}; _localOverrides = ${JSON.stringify(opt.ov || {})}; _localLib = {}; _localVides = {};
      ${(opt.lib || []).map(([d, c]) => `_localLib['${d}'] = new Set(['${c}']);`).join('')}
      delete _MOIS_AVANT[2026]; delete _MOIS_AVANT_LECT[2026]; todayStr = () => '${opt.jour || '2027-01-04'}';
      SECTEURS_CFG = ${JSON.stringify([sec('VIS', 'Viscéral', 'CS-VIS', 1), sec('REA', 'Réa', null, 2), sec('END', 'Endoscopies', 'CS-END', 3)])}; rebuildSecteursDerivations();
      CS_TYPES = ${JSON.stringify([{ code: 'CS-VIS', label: 'CS Viscérale', ouvrable: true }, { code: 'CS-END', label: 'CS Endoscopies', ouvrable: true }])}; CS_REQUIRED = {}; _csOuvert = true;
      window._q = []; window._panneau = []; queueOverride0 = window.queueOverride0 || queueOverride; _batchPending = {}; flushBatch = async () => true;
      toast = () => {}; api = async () => ({}); miroirRead = async c => { (window._lu = window._lu || []).push(c.join()); return ${opt.avant ? `({ success: true, data: { planning_2026: ${JSON.stringify({ months: [opt.avant] })} } })` : 'null'}; };
      currentWeekIdx = getAllWeeks().findIndex(x => x.lundi === '${opt.lundi || '2027-01-11'}'); renderWeek();`);
  };
  // Case des endos : dow 0 = lundi ; demi 0 = matin.
  const cas = (dow, demi) => { const tr = [...w.document.querySelectorAll('#planTable tr.sector-row')].find(t => !t.classList.contains('cs-sub-row') && /Endoscopies/.test(t.textContent));
    return tr.querySelectorAll('td.td-day')[dow].querySelectorAll('.slot')[demi]; };
  const lire = (dow, demi) => [...cas(dow, demi).querySelectorAll('.slot-name')].map(x => x.textContent.trim() + (x.classList.contains('prop') ? '~' : x.classList.contains('non') ? '!' : x.classList.contains('vac-lib') ? '*' : '')).join(' ');
  const E = { am: 'END', pm: 'END' }, L = { am: 'END', pm: 'CS-END', lib: 1 };

  console.log('\n═══ 1. Qui fait la vacation ═══');
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-07': { ALPHA: L }, '2027-01-11': { ALPHA: E, BRAVO: E }, '2027-01-12': { ALPHA: E, BRAVO: E }, '2027-01-13': { BRAVO: E } });
  V('lundi après-midi : celui de la consultation LIB du mardi, en premier', lire(0, 1) === 'LIBBR* AL', lire(0, 1));
  V('mardi après-midi : celui du jeudi', lire(1, 1) === 'LIBAL* BR', lire(1, 1));
  V('ni le matin, ni les autres jours', lire(0, 0) === 'AL BR' && lire(2, 1) === 'BR', [lire(0, 0), lire(2, 1)]);
  V('même chose sur téléphone', (w.eval('mjJour(0)'), /vac-lib/.test(w.document.getElementById('mjDay').innerHTML)));
  monde({ '2027-01-05': { BRAVO: { pm: 'CS-END' } }, '2027-01-11': { ALPHA: E, BRAVO: E } });
  V('consultation sans étiquette LIB : personne', lire(0, 1) === 'AL BR', lire(0, 1));

  console.log('\n═══ 2. Pas encore placé : pointillés, un clic ═══');
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { ALPHA: E } });
  V('son nom est proposé', lire(0, 1) === 'LIBBRà placer~ AL', lire(0, 1));
  cas(0, 1).querySelector('.prop').click();
  V('un clic : il est aux endos l\'après-midi, en violet', lire(0, 1) === 'LIBBR* AL', lire(0, 1));
  V('et son placement part au serveur', w.eval(`(_batchPending['2027-01-11|BRAVO'] || {}).afternoon`) === 'END' && w.eval(`(_batchPending['2027-01-11|BRAVO'] || {}).morning`) === null);
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { ALPHA: E } }, { jour: '2027-01-20' });
  V('jour passé : plus de proposition', lire(0, 1) === 'AL', lire(0, 1));

  console.log('\n═══ 3. Absent ou ailleurs : rouge, on choisit un remplaçant ═══');
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { BRAVO: { st: 'V' }, ALPHA: E } });
  V('absent : dit en rouge', lire(0, 1) === 'LIBBRabsent! AL', lire(0, 1));
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { BRAVO: { am: 'END', pm: 'V' } } });
  V('absent l\'après-midi seulement : absent aussi', lire(0, 1) === 'LIBBRabsent!', lire(0, 1));
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { BRAVO: { am: 'REA', pm: 'REA' }, ALPHA: E } });
  V('placé ailleurs : on dit où', lire(0, 1) === 'LIBBRen REA! AL', lire(0, 1));
  cas(0, 1).querySelector('.non').click();
  V('un clic ouvre la liste, en mode LIB', w.eval('window._sideCtx.sector === "END" && window._sideCtx.slotKey === "pm" && window._sideCtx.lib === true'));
  w.eval(`placeMAR('DELTA', 'DE')`);
  V('le remplaçant passe en violet, plus de rouge', lire(0, 1) === 'LIBDE* AL', lire(0, 1));
  V('il part au serveur avec l\'étiquette LIB', w.eval(`_batchPending['2027-01-11|DELTA'].comment`) === 'LIB');
  w.eval(`window._sideCtx = { sector: 'END', date: '2027-01-11', slotKey: 'am' }; placeMAR('DELTA', 'DE')`);
  V('puis on place son matin : l\'étiquette LIB reste', w.eval(`_batchPending['2027-01-11|DELTA'].comment`) === 'LIB' && w.eval(`_batchPending['2027-01-11|DELTA'].morning`) === 'END' && /LIBDE\*/.test(lire(0, 1)), lire(0, 1));
  w.eval(`window._sideCtx = { sector: 'VIS', date: '2027-01-11', slotKey: 'pm' }; placeMAR('DELTA', 'DE')`);
  V('on le change d\'après-midi : l\'étiquette part, le rouge revient', w.eval(`_batchPending['2027-01-11|DELTA'].comment`) !== 'LIB' && lire(0, 1) === 'LIBBRen REA! AL', lire(0, 1));

  console.log('\n═══ 4. Déjà aux endos, désigné remplaçant ═══');
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { BRAVO: { st: 'RG' }, ALPHA: E } });
  w.eval(`openSidePanel('END', '2027-01-11', 'Endoscopies', 'pm', true); placeMAR('ALPHA', 'AL')`);
  V('il prend l\'étiquette sans changer de poste', lire(0, 1) === 'LIBAL*', lire(0, 1));
  w.eval('reconcileOverrides(); renderWeek()');
  V('…et la garde tant que le planning publié ne la porte pas', lire(0, 1) === 'LIBAL*', lire(0, 1));
  V('le voyant dit qu\'il reste à publier', w.eval('_ecartsPublication().some(x => x.id === "ALPHA" && x.date === "2027-01-11")'));
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { BRAVO: { st: 'RG' }, ALPHA: { am: 'END', pm: 'END', lib: 1 } } }, { ov: { '2027-01-11': { ALPHA: { am: null, pm: 'END' } } }, lib: [['2027-01-11', 'ALPHA|pm']] });
  w.eval('reconcileOverrides(); renderWeek()');
  V('une fois publiée : plus rien en attente, toujours violet', w.eval('!_localOverrides["2027-01-11"]') && lire(0, 1) === 'LIBAL*', lire(0, 1));

  console.log('\n═══ 5. L\'étiquette ne déborde pas ═══');
  monde({ '2027-01-05': { BRAVO: L }, '2027-01-11': { ALPHA: { am: 'CS-VIS', pm: 'END', lib: 1 } } });
  V('la consultation du matin du remplaçant n\'est pas montrée LIB', !/cs-chip-lib/.test(w.document.getElementById('planTable').innerHTML) && lire(0, 1).startsWith('LIBAL*'), lire(0, 1));
  monde({ '2027-01-19': { BRAVO: L } });
  w.eval(`window._sideCtx = { sector: 'VIS', date: '2027-01-19', slotKey: 'am' }; placeMAR('BRAVO', 'BR')`);
  V('consultation LIB déjà publiée, matin changé après : l\'étiquette reste (défaut trouvé le 30/12)', w.eval(`_batchPending['2027-01-19|BRAVO'].comment`) === 'LIB');
  w.eval(`window._sideCtx = { sector: 'VIS', date: '2027-01-19', slotKey: 'am' }; placeMAR('ALPHA', 'AL')`);
  V('les autres MAR n\'en héritent pas', w.eval(`_batchPending['2027-01-19|ALPHA'].comment`) !== 'LIB');

  console.log('\n═══ 6. Première semaine de l\'année ═══');
  const dec = mois(2026, 12); poser(dec, '2026-12-29', 'BRAVO', { morning: 'END', afternoon: 'CS-END', lib: true });
  w.eval('window._lu = []');
  monde({ '2027-01-04': { ALPHA: E, BRAVO: E } }, { lundi: '2027-01-04', avant: dec });
  await dodo(50);
  V('la consultation est retrouvée dans l\'année d\'avant', lire(0, 1) === 'LIBBR* AL', lire(0, 1));
  w.eval('renderWeek(); renderWeek()'); await dodo(20);
  V('elle n\'est lue qu\'une fois', w.eval('_lu.filter(x => x === "planning_2026").length') === 1, w.eval('_lu.join()'));
  w.eval('window._lu = []');
  monde({ '2027-01-04': { ALPHA: E } }, { lundi: '2027-01-04' }); await dodo(50); w.eval('renderWeek()'); await dodo(20);
  V('année d\'avant illisible : rien d\'affiché, et pas de lecture en boucle', lire(0, 1) === 'AL' && w.eval('_lu.length') === 1, w.eval('_lu.join()'));
  V('à l\'écran, le serveur n\'est pas réveillé pour ça', /if \(!p && relire\) \{ try \{ const r = await api\(\{ action: 'getPlanningJson'/.test(fs.readFileSync('../admin.html', 'utf8')));

  /* Le serveur garde l'étiquette sur le poste, et la vue des MAR ne montre « lib. » que sur la consultation. */
  const gas = fs.readFileSync('../gas/code.gs', 'utf8'), pl = fs.readFileSync('../planning.html', 'utf8');
  V('serveur : l\'étiquette LIB du classeur est publiée quel que soit le poste', /if \(ov\.tag === 'LIB'\) result\[docId\]\[dayIdx\]\.lib = true;/.test(gas));
  V('vue des MAR : « lib. » seulement sur la consultation d\'endo', /lib:!!\(entry\.lib && _sp==='END' && half==='pm'\)/.test(pl) && /const libPm = !!\(e\.lib && String\(e\.afternoon\|\|''\)\.indexOf\('CS-END'\)>=0\)/.test(pl));
  V('aucune erreur dans la page', !erreurs.length, erreurs);
  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ERREUR', e); process.exit(1); });
