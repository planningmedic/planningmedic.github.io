/* ═══ BANC — EXCEL « MAR RÉFÉRENTS » (30/12/2026) ═══
   Fichier envoyé chaque semaine aux services : un MAR à appeler par secteur et par jour.
   Règle du responsable : pas en consultation, pas à la vacation lib d'endo (lundi, mardi après-midi) ;
   si personne n'est libre toute la journée, celui qui ne consulte pas l'après-midi ; si le MAR est seul,
   lui quand même. Ce qui ne doit JAMAIS arriver : un absent désigné ; une case vide sans le dire ;
   un numéro ou un nom écrit en dur dans la page. La VRAIE page, dans un navigateur simulé. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const MARS = [['ALPHA', 'AL'], ['BRAVO', 'BR'], ['CHARLI', 'CH'], ['DELTA', 'DE']];
const mois = (y, m, de) => { const days = [];
  for (let d = de || 1; d <= new Date(y, m, 0).getDate(); d++) { const j = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); days.push({ date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, dow: j, isWeekend: j === 0 || j === 6, isFerie: false }); }
  return { id: `${y}-${String(m).padStart(2, '0')}`, year: y, month: m, days, weeks: [], doctors: MARS.map(([id, initials]) => ({ id, initials, days: days.map(() => ({ status: '', morning: '', afternoon: '', cs: '' })) })) }; };
const sec = (code, label, cs, plus) => Object.assign({ code, label, court: code, aff: label, icon: '', bg: null, fg: null, cs, actif: true, xlLabel: label, xlBg: 'F2F2F2', xlRows: 2 }, plus);
const SECTEURS = [sec('VIS', 'Viscéral', 'CS-VIS'), sec('REA', 'Réa', null), sec('ORT', 'Ortho', 'CS-ORT'), sec('DVI', 'DVI', null), sec('END', 'Endo', 'CS-END'), sec('CI', 'Cardio', 'CS-INTER'), sec('RI', 'Radio', null), sec('PED', 'Pédiatrie', null, { optionnel: true })];

(async () => {
  const vc = new VirtualConsole(), erreurs = []; vc.on('jsdomError', e => { if (!/navigation/i.test(e.message)) erreurs.push(e.message); });
  const html = fs.readFileSync('../admin.html', 'utf8');
  const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: vc, url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
    beforeParse(win) { ['portail.js', 'rendu_equite.js'].forEach(f => win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', f), 'utf8'))); } });
  const w = dom.window; await dodo(500);
  const sortie = {};
  w.ExcelJS = { Workbook: class { constructor() { this.xlsx = { writeBuffer: async () => new Uint8Array([1]) }; }
    addWorksheet(nom) { const c = new Map(); return sortie.ws = { nom, pageSetup: {}, c, getCell: (r, k) => { const i = r + ':' + k; if (!c.has(i)) c.set(i, {}); return c.get(i); }, getRow: () => ({}), getColumn: () => ({}), mergeCells() {} }; } } };
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { sortie.nom = this.download; };
  // Semaine du lundi 11/01/2027. poses : { date: { MAR: [matin, après-midi, statut, lib] } }
  const monde = (poses, opt) => { opt = opt || {}; const M = mois(2027, 1, 4);
    Object.keys(poses).forEach(d => Object.keys(poses[d]).forEach(id => { const p = poses[d][id]; Object.assign(M.doctors.find(x => x.id === id).days[M.days.findIndex(x => x.date === d)], { morning: p[0] || '', afternoon: p[1] || '', status: p[2] || '', lib: !!p[3], form: !!p[4] }); }));
    (opt.feries || []).forEach(d => { M.days.find(x => x.date === d).isFerie = true; });
    w.eval(`DATA = ${JSON.stringify({ months: [M], rea1: opt.rea1 || {} })}; ADMIN_YEAR = 2027; CONFIG_KO = { secteurs: false, cs: false }; _localOverrides = ${JSON.stringify(opt.ov || {})}; _localLib = {};
      delete _MOIS_AVANT[2026]; delete _MOIS_AVANT_LECT[2026]; window.AFFM = ${JSON.stringify(opt.aff || {})};
      marsData = ${JSON.stringify(MARS.map(([id, initiales], i) => ({ id, initiales, actif: true, nom: (i === 3 ? 'PR ' : 'DR ') + id, dect: '8000' + i })).concat(opt.plus || []))};
      SECTEURS_CFG = ${JSON.stringify(SECTEURS.concat(opt.secteurs || []))}; rebuildSecteursDerivations();
      CS_TYPES = []; window._dits = []; toast = t => _dits.push(t);
      api = async p => (window._apis = window._apis || []).push(p.action) && ${JSON.stringify(opt.api || { success: false })};
      miroirRead = async c => ${opt.muet ? 'null' : `({ success: true, data: { annuaire: { success: true, categories: [{ categorie: 'Divers', entries: [{ libelle: 'Standard', numero: '1' }] }, { categorie: "Service d’anesthésie", entries: [{ libelle: 'Accueil', numero: '70000' }] }] } } })`};
      currentWeekIdx = getAllWeeks().findIndex(x => x.lundi === '${opt.lundi || '2027-01-11'}');`); };
  const L = '2027-01-11', Ma = '2027-01-12', Me = '2027-01-13', J = '2027-01-14', Ve = '2027-01-15';
  const ref = (label, jour) => JSON.parse(w.eval(`JSON.stringify(referentsSemaine(getWeekDays(getAllWeeks()[currentWeekIdx].lundi)))`)).find(x => x.label.startsWith(label)).ids[jour];

  console.log('\n═══ 1. Qui est choisi ═══');
  monde({ [L]: { ALPHA: ['VIS', 'CS-VIS'], BRAVO: ['VIS', 'VIS'] } });
  V('celui qui est au bloc toute la journée, pas celui qui consulte', ref('Visc', 0) === 'BRAVO', ref('Visc', 0));
  monde({ [Me]: { ALPHA: ['ORT', 'CS-ORT'], BRAVO: ['ORT', 'CS-VIS'], CHARLI: ['CS-ORT', 'ORT'] } }, { aff: { ALPHA: { 1: 'ORT' } } });
  V('personne toute la journée : celui qui ne consulte pas l\'après-midi, même s\'il n\'est pas l\'affecté du mois', ref('Ortho', 2) === 'CHARLI', ref('Ortho', 2));
  monde({ [Me]: { ALPHA: ['ORT', 'CS-ORT'], BRAVO: ['ORT', ''] } });
  V('au bloc le matin et sans consultation l\'après-midi passe avant celui qui consulte', ref('Ortho', 2) === 'BRAVO', ref('Ortho', 2));
  monde({ [J]: { ALPHA: ['CI', 'CS-INTER'] } });
  V('seul dans le secteur : lui, même s\'il consulte l\'après-midi', ref('Cardio', 3) === 'ALPHA', ref('Cardio', 3));
  monde({ [J]: { ALPHA: ['RI', 'CI'], BRAVO: ['CI', 'CS-INTER'] } });
  V('cardio et radio comptent comme un seul secteur', ref('Cardio', 3) === 'ALPHA', ref('Cardio', 3));
  monde({ [J]: { ALPHA: ['CS-VIS', ''] } });
  V('personne au bloc : celui qui tient la consultation du secteur', ref('Visc', 3) === 'ALPHA', ref('Visc', 3));
  monde({ [J]: { ALPHA: ['VIS', 'V'], BRAVO: ['VIS', 'CS-VIS'] } });
  V('absent l\'après-midi : après celui qui consulte mais est là', ref('Visc', 3) === 'BRAVO', ref('Visc', 3));

  console.log('\n═══ 2. Jamais un absent ═══');
  for (const st of ['RG', 'V', 'F', 'TP', 'A', 'R', 'CL', 'CP', 'CTP']) { monde({ [L]: { ALPHA: ['VIS', 'VIS', st] } }); V(`statut ${st} : pas désigné, même posté`, ref('Visc', 0) === '', ref('Visc', 0)); }
  monde({ [L]: { ALPHA: ['VIS', 'VIS', '18', false, true] } }); V('en formation la journée avec un 18 h : pas désigné', ref('Visc', 0) === '');
  monde({ [L]: { ALPHA: ['VIS', 'VIS', 'G'] } }); V('de garde le soir : présent, donc désigné', ref('Visc', 0) === 'ALPHA');

  console.log('\n═══ 3. Vacation lib d\'endo ═══');
  const cons = { '2027-01-05': { ALPHA: ['END', 'CS-END', '', true] }, '2027-01-07': { BRAVO: ['END', 'CS-END', '', true] } }, deux = { ALPHA: ['END', 'END'], BRAVO: ['END', 'END'] };
  monde({ ...cons, [L]: deux, [Ma]: deux, [Me]: deux }, { aff: { ALPHA: { 1: 'END' } } });
  V('lundi : pas celui de la consultation LIB du mardi', ref('Endo', 0) === 'BRAVO', ref('Endo', 0));
  V('mardi : pas celui du jeudi', ref('Endo', 1) === 'ALPHA', ref('Endo', 1));
  V('mercredi : pas de vacation, l\'affecté du mois', ref('Endo', 2) === 'ALPHA', ref('Endo', 2));
  monde({ ...cons, [L]: { ALPHA: ['END', 'END'], BRAVO: ['END', 'END', '', true] } });
  V('vacation confiée à un remplaçant : c\'est lui qu\'on évite', ref('Endo', 0) === 'ALPHA', ref('Endo', 0));
  monde({ ...cons, [L]: { ALPHA: ['END', 'END'] } });
  V('seul aux endos : lui quand même', ref('Endo', 0) === 'ALPHA');

  console.log('\n═══ 4. À égalité ═══');
  const dP = c => ({ ALPHA: [c, c], BRAVO: [c, c] });
  monde({ [L]: dP('REA'), [Ma]: dP('REA') }, { rea1: { [L]: 'BRAVO', [Ma]: 'BRAVO' }, aff: { ALPHA: { 1: 'REA' } } });
  V('réanimation : le Réa 1 d\'abord', ref('Réa', 0) === 'BRAVO' && ref('Réa', 1) === 'BRAVO');
  monde({ [L]: { BRAVO: ['VIS', 'VIS'] }, [Ma]: dP('VIS'), [Me]: dP('VIS') });
  V('sans affecté : le même nom que la veille', ref('Visc', 1) === 'BRAVO' && ref('Visc', 2) === 'BRAVO', ref('Visc', 1));
  monde({ [L]: { ALPHA: ['VIS', 'VIS'] } }, { ov: { [L]: { ALPHA: { am: 'REA', pm: 'REA' }, CHARLI: { am: 'VIS', pm: 'VIS' } } } });
  V('placement tout juste modifié, pas encore publié : pris en compte', ref('Visc', 0) === 'CHARLI' && ref('Réa', 0) === 'ALPHA');

  console.log('\n═══ 5. Le fichier ═══');
  const val = (r, c) => { const x = sortie.ws.c.get(r + ':' + c); return x && x.value != null ? String(x.value) : ''; };
  const textes = () => [...sortie.ws.c.values()].map(x => String(x.value == null ? '' : x.value));
  monde({ [L]: { DELTA: ['VIS', 'VIS'], ALPHA: ['ORT', 'ORT'] } }, { feries: [Ve], plus: [{ id: 'PARTI', nom: 'DR PARTI', initiales: 'PA', actif: true, dateFin: '2027-01-01', dect: '1' }] });
  await w.exportReferentsExcel();
  V('nom du fichier et jours', sortie.nom === 'MAR_Référents_Semaine_2.xlsx' && val(3, 2) === 'Lun 11/01' && val(3, 6) === 'Ven 15/01', [sortie.nom, val(3, 2), val(3, 6)]);
  V('sept lignes de secteurs moins ceux qui ne sont pas ouverts, ni DVI ni pédiatrie', [4, 5, 6, 7, 8].map(r => val(r, 1)).join('|') === 'Viscéral / Urologie / Gynéco|Orthopédie|Endoscopie|Cardio / Rx interventionnelle|Réanimation', [4, 5, 6, 7, 8].map(r => val(r, 1)));
  V('« Pr » et « Dr » lus dans le classeur', val(4, 2) === 'Pr DELTA' && val(5, 2) === 'Dr ALPHA', [val(4, 2), val(5, 2)]);
  V('jour férié écrit', val(4, 6) === 'Férié');
  V('case sans personne : vide dans le fichier, et dite à l\'écran', val(6, 2) === '' && /Endoscopie lundi/.test(w.eval('_dits.join("|")')) && !/vendredi/.test(w.eval('_dits.join("|")')), w.eval('_dits.join("|")'));
  V('chef de service en tête des numéros, MAR parti absent', val(11, 2) === 'PR DELTA' && !textes().some(t => /PARTI/.test(t)), val(11, 2));
  V('numéros du service sous les MAR, pas le reste de l\'annuaire', val(15, 2) === 'ACCUEIL' && val(15, 4) === '70000' && !textes().includes('STANDARD'), [val(15, 2), val(15, 4)]);
  monde({}, { muet: 1 }); await w.exportReferentsExcel();
  V('annuaire illisible : fichier quand même, et c\'est dit', /numéros du service non lus/.test(w.eval('_dits.join("|")')));
  monde({}, { muet: 1, api: { success: true, categories: [{ categorie: "Service d'anesthésie", entries: [{ libelle: 'Accueil', numero: '7' }] }] } }); await w.exportReferentsExcel();
  V('copie rapide muette : l\'autre lecture prend le relais', textes().includes('ACCUEIL'));
  monde({ [L]: deux }, { lundi: '2027-01-04' }); await w.exportReferentsExcel();
  V('consultation de l\'année d\'avant illisible : à vérifier, dit à l\'écran', /vacation lib d'endo non lue/.test(w.eval('_dits.join("|")')), w.eval('_dits.join("|")'));
  monde({ [L]: { ALPHA: ['NEO', 'NEO'] } }, { secteurs: [sec('NEO', 'Nouveau secteur', null)] });
  V('secteur créé dans le classeur : sa ligne apparaît seule', ref('Nouveau', 0) === 'ALPHA');
  w.eval('marsData = []; _dits = []'); sortie.nom = ''; await w.exportReferentsExcel();
  V('liste des MAR pas encore chargée : aucun fichier', sortie.nom === '' && /pas encore chargée/.test(w.eval('_dits.join()')));
  w.eval('CONFIG_KO.secteurs = true'); await w.exportReferentsExcel(); V('configuration non lue : aucun fichier', sortie.nom === '');

  const bout = html.slice(html.indexOf('const REF_LIGNES'), html.indexOf('// ── WIZARD DÉMARRER ANNÉE N+1'));
  V('aucun numéro de poste dans la page', !/\b8\d{4}\b/.test(bout));
  V('un bouton à côté de l\'export Excel', /exportWeekExcel\(\)">↓ Excel<\/button>\s*<button[^>]*exportReferentsExcel\(\)/.test(html));
  V('aucune erreur dans la page', !erreurs.length, erreurs);
  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ERREUR', e); process.exit(1); });
