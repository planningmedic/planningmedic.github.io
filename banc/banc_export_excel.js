/* ═══ BANC — EXPORT EXCEL D'UNE SEMAINE À CHEVAL SUR DEUX MOIS ═══
   Défaut trouvé en production le 28/08/2026 : le fichier de la semaine 36
   (lundi 31/08 → dimanche 06/09) sortait mardi et mercredi quasi vides, avec
   des gardes fausses à partir du mardi.

   Cause : l'export choisissait UN SEUL bloc « mois » pour les 7 jours, puis
   lisait chaque jour par son numéro d'ordre dans ce bloc. Pour une semaine à
   cheval, les jours de septembre allaient donc chercher les jours d'août de
   même rang — un décalage de 31 jours. L'écran, lui, lit chaque jour dans SON
   mois : il était juste, le fichier était faux, sans le dire.

   Le scénario joue la vraie page avec deux mois et une semaine à cheval, et
   vérifie que le fichier produit contient bien les données de septembre.
   CONTRE-ÉPREUVE : sur la version d'avant le correctif, les vérifications
   « mardi » échouent (case vide ou garde d'août). */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));

// ── Jeu de données : août et septembre 2026 ────────────────────────────────
const MARS = [
  { id: 'ALPHA',  initials: 'AL' },
  { id: 'BRAVO',  initials: 'BR' },
  { id: 'CHARLI', initials: 'CH' },
  { id: 'DELTA',  initials: 'DE' },
];

function moisVide(y, m) {
  const nb = new Date(y, m, 0).getDate();
  const days = [];
  for (let d = 1; d <= nb; d++) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay();
    days.push({
      date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      day: d, weekday: dow, dow,
      isWeekend: dow === 0 || dow === 6, isFerie: false,
    });
  }
  return {
    id: `${y}-${String(m).padStart(2, '0')}`,
    label: `mois ${m} ${y}`, year: y, month: m,
    days,
    doctors: MARS.map(d => ({
      id: d.id, initials: d.initials,
      days: days.map(() => ({ status: '', morning: '', afternoon: '', cs: '' })),
    })),
    weeks: [],
  };
}
const poser = (mois, dateISO, marId, e) => {
  const i = mois.days.findIndex(d => d.date === dateISO);
  const doc = mois.doctors.find(d => d.id === marId);
  Object.assign(doc.days[i], e);
};

const AOUT = moisVide(2026, 8);
const SEPT = moisVide(2026, 9);

// Août : le lundi 31/08 fait bien partie de la semaine testée, il doit rester juste.
poser(AOUT, '2026-08-31', 'ALPHA',  { morning: 'VIS', afternoon: 'VIS' });
poser(AOUT, '2026-08-31', 'BRAVO',  { status: 'G',  morning: 'REA', afternoon: 'REA' });
poser(AOUT, '2026-08-31', 'CHARLI', { status: 'A' });
// Août, début du mois : la donnée « polluante ». Rang 0 et 1 du bloc août,
// c'est-à-dire les rangs qu'occupent mardi 01/09 et mercredi 02/09 en septembre.
poser(AOUT, '2026-08-01', 'DELTA',  { status: 'G',  morning: 'REA', afternoon: 'REA' });
poser(AOUT, '2026-08-02', 'DELTA',  { status: 'G2', morning: 'MAT', afternoon: 'MAT' });

// Septembre : la vérité pour mardi 01/09.
poser(SEPT, '2026-09-01', 'ALPHA',  { morning: 'VIS', afternoon: 'VIS' });
poser(SEPT, '2026-09-01', 'BRAVO',  { status: 'G',  morning: 'REA', afternoon: 'REA' });
poser(SEPT, '2026-09-01', 'CHARLI', { status: 'G2', morning: 'MAT', afternoon: 'MAT' });
poser(SEPT, '2026-09-01', 'DELTA',  { status: 'A' });
// Week-end : samedi les deux gardes, dimanche la seule garde anesth (réa vacante).
poser(SEPT, '2026-09-05', 'ALPHA',  { status: 'G',  morning: 'REA', afternoon: 'REA' });
poser(SEPT, '2026-09-05', 'BRAVO',  { status: 'G2', morning: 'MAT', afternoon: 'MAT' });
poser(SEPT, '2026-09-06', 'CHARLI', { status: 'G2', morning: 'MAT', afternoon: 'MAT' });

const SECTEURS = [
  { code: 'VIS', label: 'Viscéral',  court: 'VIS', aff: 'Viscéral',  icon: '', bg: null, fg: null, cs: 'CS-VIS', actif: true, xlLabel: 'VISCERAL',  xlBg: 'F2F2F2', xlRows: 2, ordre: 1 },
  { code: 'REA', label: 'Réa',       court: 'REA', aff: 'Réa',       icon: '', bg: null, fg: null, cs: null,     actif: true, xlLabel: 'REANIMATION', xlBg: 'F2F2F2', xlRows: 2, ordre: 2 },
  { code: 'MAT', label: 'Maternité', court: 'MAT', aff: 'Maternité', icon: '', bg: null, fg: null, cs: 'CS-MAT', actif: true, xlLabel: 'MATERNITE', xlBg: 'F2F2F2', xlRows: 1, ordre: 3 },
];
const CS = [
  { code: 'CS-VIS',  label: 'CS Viscérale',  xlLabel: ' VISC',  xlBg: 'F2F2F2', ouvrable: true },
  { code: 'CS-MAT',  label: 'CS Maternité',  xlLabel: ' MATER', xlBg: 'F2F2F2', ouvrable: true },
  { code: 'CS-POLY', label: 'CS Polyvalente', xlLabel: ' POLY', xlBg: 'F2F2F2', ouvrable: true },
];

// ── Faux ExcelJS : une grille de cases, rien d'autre ───────────────────────
// `sortie.ws` recevra la feuille produite par l'export.
function fauxExcelJS(sortie) {
  class Workbook {
    constructor() { this.xlsx = { writeBuffer: async () => new Uint8Array([1, 2, 3]) }; }
    addWorksheet(nom) {
      const cases = new Map();
      const ws = {
        name: nom, views: [], pageSetup: {}, _cases: cases,
        getCell(r, c) {
          const k = r + ':' + c;
          if (!cases.has(k)) cases.set(k, { value: null, font: null, fill: null, alignment: null, border: {} });
          return cases.get(k);
        },
        _lignes: new Map(),
        getRow(r) { if (!this._lignes.has(r)) this._lignes.set(r, {}); return this._lignes.get(r); },   // (20/11/2026) garde les hauteurs
        getColumn() { return {}; },
        mergeCells() {},
      };
      sortie.ws = ws;
      return ws;
    }
  }
  return { Workbook };
}

// Lit une case du fichier produit. `val` rend le texte, '' si vide.
const val = (ws, r, c) => {
  const k = r + ':' + c;
  const cel = ws._cases.get(k);
  const v = cel ? cel.value : '';
  return v === null || v === undefined ? '' : String(v);
};
// Numéro de la ligne portant ce libellé en colonne 1.
function ligneDe(ws, libelle) {
  for (const [k, cel] of ws._cases) {
    const [r, c] = k.split(':').map(Number);
    if (c === 1 && String(cel.value || '').trim() === libelle.trim()) return r;
  }
  return -1;
}
// Colonne de gauche d'un jour (lundi = 0) — même convention que l'export.
const colJour = dow => (dow < 5 ? 2 + dow * 4 : 22 + (dow - 5) * 4);

(async () => {
  console.log('\n\u2550\u2550\u2550 EXPORT EXCEL \u2014 semaine \u00e0 cheval sur deux mois \u2550\u2550\u2550');

  const vc = new VirtualConsole();
  const dom = new JSDOM(fs.readFileSync('../admin.html', 'utf8'), {
    runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(win) { win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8')); }   /* (14/09/2026) le socle, comme le vrai site */,
  });
  const w = dom.window;
  await dodo(500);

  const sortie = {};
  w.ExcelJS = fauxExcelJS(sortie);
  w.URL.createObjectURL = () => 'blob:faux';
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () {};

  w.eval(`
    DATA = ${JSON.stringify({ months: [AOUT, SEPT] })};
    marsData = [];
    _localOverrides = {};
    CONFIG_KO = { secteurs:false, cs:false };
    SECTEURS_CFG = ${JSON.stringify(SECTEURS)};
    rebuildSecteursDerivations();
    CS_TYPES = ${JSON.stringify(CS)};
    CS_REQUIRED = {};
    api = async () => ({ staffs: [] });
    toast = () => {};
  `);

  const idx = w.eval("getAllWeeks().findIndex(x => x.lundi === '2026-08-31')");
  V('la semaine du lundi 31/08 existe dans la navigation', idx >= 0, idx);
  w.eval('currentWeekIdx = ' + idx + ';');

  const jours = JSON.parse(w.eval("JSON.stringify(getWeekDays('2026-08-31').map(s => s && s.date))"));
  V('elle couvre bien 31/08 \u2192 06/09',
    jours.join(',') === '2026-08-31,2026-09-01,2026-09-02,2026-09-03,2026-09-04,2026-09-05,2026-09-06', jours);

  await w.exportWeekExcel();
  const ws = sortie.ws;
  V('un fichier a bien \u00e9t\u00e9 produit', !!ws);
  if (!ws) { console.log('\n  ' + ok + ' v\u00e9rifications OK, ' + ko + ' en \u00e9chec'); process.exit(1); }

  const rVIS = ligneDe(ws, 'VISCERAL');
  const rREA = ligneDe(ws, 'REANIMATION');
  const rMAT = ligneDe(ws, 'MATERNITE');
  const rGRE = ligneDe(ws, 'GARDE REA');
  const rGAN = ligneDe(ws, 'GARDE ANESTH');
  const rABS = ligneDe(ws, 'ABSENCES');
  const rCSM = ligneDe(ws, 'MATER');
  V('les lignes attendues sont pr\u00e9sentes', [rVIS, rREA, rMAT, rGRE, rGAN, rABS].every(x => x > 0),
    { rVIS, rREA, rMAT, rGRE, rGAN, rABS });

  const LUN = colJour(0), MAR = colJour(1), MER = colJour(2);

  // ── Le lundi (31/08, dans le mois d'ao\u00fbt) doit rester juste ──
  V('lundi : AL au visc\u00e9ral le matin', val(ws, rVIS, LUN) === 'AL', val(ws, rVIS, LUN));
  V('lundi : garde r\u00e9a = BR', val(ws, rGRE, LUN) === 'BR', val(ws, rGRE, LUN));

  // ── Le mardi (01/09, dans le mois de septembre) : le c\u0153ur du d\u00e9faut ──
  V('mardi : AL au visc\u00e9ral le matin (donn\u00e9e de septembre)', val(ws, rVIS, MAR) === 'AL', val(ws, rVIS, MAR));
  V('mardi : AL ne change pas de poste, l\'apr\u00e8s-midi du visc\u00e9ral reste vide', val(ws, rVIS, MAR + 2) === '', val(ws, rVIS, MAR + 2));
  V('mardi : garde r\u00e9a = BR (et pas DE, du 1er ao\u00fbt)', val(ws, rGRE, MAR) === 'BR', val(ws, rGRE, MAR));
  V('mardi : garde anesth = CH', val(ws, rGAN, MAR) === 'CH', val(ws, rGAN, MAR));
  V('mardi : DE figure dans les absences', val(ws, rABS, MAR) === 'DE', val(ws, rABS, MAR));
  V('mardi : aucune trace du 1er ao\u00fbt en r\u00e9animation',
    val(ws, rREA, MAR) === 'BR', val(ws, rREA, MAR));
  V('mardi matin : la consult maternit\u00e9 suit le MAR de MAT', rCSM < 0 || val(ws, rCSM, MAR) === 'CH',
    val(ws, rCSM, MAR));

  // ── Le mercredi (02/09) doit \u00eatre vide, pas rempli par le 2 ao\u00fbt ──
  V('mercredi : rien en maternit\u00e9 (le 2 ao\u00fbt ne d\u00e9borde pas)', val(ws, rMAT, MER) === '', val(ws, rMAT, MER));
  V('mercredi : aucune garde r\u00e9a', val(ws, rGRE, MER) === '', val(ws, rGRE, MER));

  /* ── Week-end : garde réa et garde anesth séparées (17/11/2026) ──
     Défaut vu sur le planning papier de la semaine 47 : l'export mettait les
     deux gardes du week-end dans une seule case « X / Y », sans dire qui
     tenait la réa. CONTRE-ÉPREUVE : sur l'ancienne version, la case réa du
     samedi vaut « AL / BR » et les en-têtes « GARDE ». */
  {
    const SAM = colJour(5), DIM = colJour(6);
    V('samedi : en-tête « GARDE réa » puis « GARDE anesth »',
      val(ws, 6, SAM) === 'GARDE réa' && val(ws, 6, SAM + 2) === 'GARDE anesth', [val(ws, 6, SAM), val(ws, 6, SAM + 2)]);
    V('samedi : réa = AL seul', val(ws, 7, SAM) === 'AL', val(ws, 7, SAM));
    V('samedi : anesth = BR seul', val(ws, 7, SAM + 2) === 'BR', val(ws, 7, SAM + 2));
    V('dimanche : réa vacante affichée « — »', val(ws, 7, DIM) === '—', val(ws, 7, DIM));
    V('dimanche : anesth = CH', val(ws, 7, DIM + 2) === 'CH', val(ws, 7, DIM + 2));
    V('semaine : les en-têtes M / AM restent intacts', val(ws, 6, LUN) === 'M' && val(ws, 6, LUN + 2) === 'AM',
      [val(ws, 6, LUN), val(ws, 6, LUN + 2)]);
  }

  /* ── Aucun numero interne dans le depot public (11/09/2026) ──
     Consigne du DPO. Une table de secours de 23 DECT et quatre numeros de
     service etaient ecrits dans admin.html, donc publies. Ce scenario garde
     la porte : le DECT ne peut venir que du classeur. */
  {
    const src = fs.readFileSync('../admin.html', 'utf8');
    const numeros = (src.match(/['"]\b8\d{4}\b['"]/g) || []);
    V('aucun numero interne ecrit dans la page', numeros.length === 0, numeros.slice(0, 4));
    V('plus de table de secours des DECT', !/DECTFB/.test(src));
    V('plus de liste de numeros de service', !/const FIXED\s*=/.test(src));
    V('le DECT vient du classeur, et de nulle part ailleurs',
      /const dect\s*=\s*m\.dect\s*\|\|\s*''/.test(src));
  }

  /* ── (19/11/2026) Pédiatrie optionnelle, interne de réa, infos du jour, sorties séparées ──
     Demande du responsable (planning papier S47) : la ligne PEDIATRIE n'existe que la
     semaine où elle sert ; l'interne apparaît en réanimation ; les infos du jour
     remplissent INFORMATIONS ; les sorties de garde sont séparées réa / anesth.
     CONTRE-ÉPREUVE : sur la version d'avant, PEDIATRIE est écrite vide chaque semaine,
     INT et l'info manquent, et il n'existe qu'une ligne « SORTIES DE GARDE ». */
  {
    console.log('\n═══ Pédiatrie optionnelle, interne, infos, sorties séparées ═══');
    w.eval(`
      SECTEURS_CFG = SECTEURS_CFG.concat([{ code:'PED', label:'Pédiatrie', court:'PED', aff:null, icon:'', bg:'#EEF8E6', fg:'#3B7D0E', cs:null, actif:true, xlLabel:'PEDIATRIE', xlBg:'92D050', xlRows:1, ordre:4, optionnel:true }]);
      rebuildSecteursDerivations();
      CS_TYPES = CS_TYPES.concat([{ code:'CS-PED', label:'CS Pédiatrie', xlLabel:' CS PEDIA', xlBg:'92D050', ouvrable:true, optionnel:true }]);
      window._PLAN_NOTES = { '2026-09-01': { int: ['am'], info: 'ortho 2 salles' } };
    `);
    await w.exportWeekExcel();
    const ws2 = sortie.ws;
    V('semaine sans pédiatrie : aucune ligne PEDIATRIE', ligneDe(ws2, 'PEDIATRIE') < 0);
    V('…ni de ligne CS Pédiatrie', ligneDe(ws2, 'CS PEDIA') < 0);
    const rR2 = ligneDe(ws2, 'REANIMATION');
    V('interne : INT en réanimation le mardi matin', [val(ws2, rR2, MAR), val(ws2, rR2 + 1, MAR)].includes('INT'), [val(ws2, rR2, MAR), val(ws2, rR2 + 1, MAR)]);
    V('…et pas l\'après-midi', ![val(ws2, rR2, MAR + 2), val(ws2, rR2, MAR + 3)].includes('INT'));
    V('infos du mardi dans la case INFORMATIONS', val(ws2, ligneDe(ws2, 'INFORMATIONS'), MAR) === 'ortho 2 salles', val(ws2, ligneDe(ws2, 'INFORMATIONS'), MAR));
    V('plus de ligne unique « SORTIES DE GARDE »', ligneDe(ws2, 'SORTIES DE GARDE') < 0);

    w.eval(`(function () {
      const s = DATA.months[1], k = dt => s.days.findIndex(d => d.date === dt), doc = id => s.doctors.find(d => d.id === id);
      doc('BRAVO').days[k('2026-09-02')].status = 'RG';    // garde réa le 01/09
      doc('CHARLI').days[k('2026-09-02')].status = 'RG';   // garde anesth le 01/09
      doc('ALPHA').days[k('2026-09-01')].morning = 'VIS+PED';
    })()`);
    await w.exportWeekExcel();
    const ws3 = sortie.ws;
    const rP = ligneDe(ws3, 'PEDIATRIE');
    V('pédiatrie utilisée : la ligne PEDIATRIE est écrite', rP > 0);
    V('…avec AL le mardi matin', rP > 0 && val(ws3, rP, MAR) === 'AL', rP > 0 && val(ws3, rP, MAR));
    V('sortie de garde réa du mercredi = BR', val(ws3, ligneDe(ws3, 'SORTIE GARDE REA'), MER) === 'BR', val(ws3, ligneDe(ws3, 'SORTIE GARDE REA'), MER));
    V('sortie de garde anesth du mercredi = CH', val(ws3, ligneDe(ws3, 'SORTIE GARDE ANESTH'), MER) === 'CH', val(ws3, ligneDe(ws3, 'SORTIE GARDE ANESTH'), MER));
    V('CS Pédiatrie toujours absente (personne, pas ouverte)', ligneDe(ws3, 'CS PEDIA') < 0);
  }

  /* ── (20/11/2026) Consultation tenue par le secteur, sans nom ──
     Demande du responsable : comme sur l'Excel papier (« VISC », « ORTH »), une consultation
     peut porter le nom du secteur au lieu d'un MAR. CONTRE-ÉPREUVE : sans la lecture des
     notes CSS, la ligne CS Pédiatrie reste absente et la case vide. */
  {
    console.log('\n═══ Consultation au nom du secteur ═══');
    w.eval(`window._PLAN_NOTES = { '2026-09-01': { css: { am: [], pm: ['CS-PED'] } } };`);
    await w.exportWeekExcel();
    const ws4 = sortie.ws;
    const rC = ligneDe(ws4, 'CS PEDIA');
    V('la consultation au nom du secteur fait apparaître sa ligne optionnelle', rC > 0);
    V('…avec « PED » (abréviation choisie) le mardi après-midi, sans nom de MAR', rC > 0 && [val(ws4, rC, MAR + 2), val(ws4, rC, MAR + 3)].includes('PED'), rC > 0 && [val(ws4, rC, MAR + 2), val(ws4, rC, MAR + 3)]);
    V('…et rien le matin', rC > 0 && ![val(ws4, rC, MAR), val(ws4, rC, MAR + 1)].includes('PED'));
    const ab = w.eval(`JSON.stringify(['CS-VIS','CS-ORT','CS-ORL','CS-END','CS-INTER','CS-MAT','CS-POLY','CS-PED','CS-NOUVEAU'].map(_csAbrege))`);
    V('abréviations : VISC ORTH ORL ENDO INTER MAT POLY PED (et 5 lettres au plus pour une nouvelle)', ab === JSON.stringify(['VISC','ORTH','ORL','ENDO','INTER','MAT','POLY','PED','NOUVE']), ab);
    w.eval(`window._PLAN_NOTES = {};`);
  }

  /* ── (20/11/2026) INFORMATIONS : la case grandit avec le texte ──
     Défaut vu en production (S48) : la case fusionnée restait à 3 x 14 pt et coupait une
     info de mardi trop longue. CONTRE-ÉPREUVE : sur la version d'avant, les 3 lignes
     restent à 14 pt quelle que soit la longueur du texte. */
  {
    console.log('\n═══ INFORMATIONS : hauteur qui suit le texte ═══');
    w.eval(`window._PLAN_NOTES = { '2026-09-01': { info: 'court' } };`);
    await w.exportWeekExcel();
    let wsI = sortie.ws, rI = ligneDe(wsI, 'INFORMATIONS');
    const hauteurs = ws => [0,1,2].map(k => ws.getRow(rI + k).height);
    V('info courte : la case garde 3 x 14 pt', hauteurs(wsI).every(h => h === 14), hauteurs(wsI));
    const LONG = 'REA aide CA pendant la consulte. Cardio 2 procédures. Ortho 2 salles le matin, une seule l\'après-midi. Interne en réa toute la journée.';
    w.eval(`window._PLAN_NOTES = { '2026-09-01': { info: ${JSON.stringify(LONG)} } };`);
    await w.exportWeekExcel();
    wsI = sortie.ws; rI = ligneDe(wsI, 'INFORMATIONS');
    const tot = hauteurs(wsI).reduce((a, b) => a + b, 0);
    V('info longue (≈8 lignes) : la case grandit au-delà de 42 pt', tot >= 8 * 13, hauteurs(wsI));
    V('…répartie également sur ses 3 lignes', new Set(hauteurs(wsI)).size === 1, hauteurs(wsI));
    V('…et le texte est entier dans la case', val(wsI, rI, MAR) === LONG);
    V('les lignes au-dessus ne bougent pas (14 pt)', wsI.getRow(rI - 1).height === 14, wsI.getRow(rI - 1).height);
    w.eval(`window._PLAN_NOTES = {};`);
  }

  /* ── (20/11/2026) Case de bloc aidée par un autre secteur, sans nom ──
     Comme « ORL » dans la ligne viscéral de l'Excel papier. CONTRE-ÉPREUVE : sans la note,
     l'abrégé n'est pas dans la case. */
  {
    console.log('\n═══ Aide d\'un autre secteur, sans nom ═══');
    await w.exportWeekExcel();
    const ws0 = sortie.ws, r0 = ligneDe(ws0, 'VISCERAL');
    V('contre-épreuve : sans note, pas de « ORL » dans la ligne viscéral', r0 > 0 && ![MAR, MAR + 1, MAR + 2, MAR + 3].some(c => val(ws0, r0, c) === 'ORL'));
    w.eval(`window._PLAN_NOTES = { '2026-09-01': { aide: { am: [], pm: ['VIS:ORL'] } } };`);
    await w.exportWeekExcel();
    const ws5 = sortie.ws, rV = ligneDe(ws5, 'VISCERAL');
    V('« ORL » dans la ligne viscéral le mardi après-midi', rV > 0 && [val(ws5, rV, MAR + 2), val(ws5, rV, MAR + 3)].includes('ORL'), rV > 0 && [val(ws5, rV, MAR + 2), val(ws5, rV, MAR + 3)]);
    V('…et pas le matin', rV > 0 && ![val(ws5, rV, MAR), val(ws5, rV, MAR + 1)].includes('ORL'));
    w.eval(`window._PLAN_NOTES = {};`);
  }

  /* ── (29/12/2026) APRÈS-MIDI ALLÉGÉ, RÉA 1, REMPLISSAGE VERTICAL ──
     Demande du responsable : comme le planning fait main, l'après-midi ne montre que ce qui
     change, le Réa 1 est en bleu foncé, et deux MAR se lisent l'un sous l'autre.
     CONTRE-ÉPREUVE : sur la version d'avant, l'après-midi recopie le matin, AL et BR sont
     côte à côte, et aucune case n'a sa propre couleur. */
  {
    console.log('\n═══ Après-midi allégé, Réa 1, remplissage vertical ═══');
    const essai = async (postes, rea1) => {
      w.eval(`(function () {
        const s = DATA.months[1], k = s.days.findIndex(d => d.date === '2026-09-03'), P = ${JSON.stringify(postes)};
        s.doctors.forEach(d => Object.assign(d.days[k], { status: '', morning: (P[d.id] || [''])[0], afternoon: (P[d.id] || ['', ''])[1], cs: '' }));
        DATA.rea1 = ${JSON.stringify(rea1 || {})};
      })()`);
      await w.exportWeekExcel();
      const f = sortie.ws, J = colJour(3), r = { VIS: ligneDe(f, 'VISCERAL'), REA: ligneDe(f, 'REANIMATION'), CSV: ligneDe(f, 'VISC') };
      const quatre = (l, c) => [val(f, l, c), val(f, l + 1, c), val(f, l, c + 1), val(f, l + 1, c + 1)].join(',');
      return { am: l => quatre(r[l], J), pm: l => quatre(r[l], J + 2), csAm: val(f, r.CSV, J), csPm: val(f, r.CSV, J + 2),
               fond: (l, dl, dc) => ((f._cases.get((r[l] + dl) + ':' + (J + dc)) || {}).fill || { fgColor: {} }).fgColor.argb };
    };
    let x = await essai({ ALPHA: ['VIS', 'VIS'], BRAVO: ['VIS', 'VIS'], CHARLI: ['REA', 'VIS'], DELTA: ['REA', 'REA'] });
    V('deux MAR au viscéral : l\'un sous l\'autre', x.am('VIS') === 'AL,BR,,', x.am('VIS'));
    V('l\'après-midi, seul celui qui arrive est écrit', x.pm('VIS') === 'CH,,,', x.pm('VIS'));
    V('celui qui est parti dans un autre secteur n\'est pas répété en réa', x.pm('REA') === ',,,', x.pm('REA'));
    x = await essai({ ALPHA: ['VIS', 'CS-VIS'], BRAVO: ['VIS', ''] });
    V('parti en consultation : lu dans la consultation, rien au bloc ; parti nulle part : « -BR »', x.csPm === 'AL' && x.pm('VIS') === '-BR,,,', [x.csPm, x.pm('VIS')]);
    x = await essai({ ALPHA: ['CS-VIS', 'VIS'], BRAVO: ['CS-POLY', 'VIS'] });
    V('consultation de SON secteur le matin : écrit aussi au bloc le matin ; consultation polyvalente : non', x.am('VIS') === 'AL,,,' && x.pm('VIS') === 'BR,,,', [x.am('VIS'), x.pm('VIS')]);
    x = await essai({ ALPHA: ['REA', 'REA'], DELTA: ['REA', 'REA'] }, { '2026-09-03': 'DELTA' });
    V('Réa 1 : première case de la réanimation', x.am('REA') === 'DE,AL,,', x.am('REA'));
    V('…en bleu foncé, lui seul', x.fond('REA', 0, 0) === 'FF1F4E9E' && x.fond('REA', 1, 0) === 'FFF2F2F2' && x.fond('REA', 0, 2) === 'FFF2F2F2', [x.fond('REA', 0, 0), x.fond('REA', 1, 0), x.fond('REA', 0, 2)]);
    x = await essai({ ALPHA: ['REA', 'REA'] }, { '2026-09-03': 'DELTA' });
    V('Réa 1 absent ce jour : aucune case foncée', x.am('REA') === 'AL,,,' && x.fond('REA', 0, 0) === 'FFF2F2F2', x.am('REA'));

    /* L'écran : un MAR en consultation polyvalente le matin n'est pas montré le matin dans son
       secteur d'après-midi. Défaut de production du 29/12 : « Retirer » n'y pouvait rien. */
    w.eval(`(function () {
      const s = DATA.months[1], k = s.days.findIndex(d => d.date === '2026-09-03'), doc = id => s.doctors.find(d => d.id === id).days[k];
      s.doctors.forEach(d => Object.assign(d.days[k], { status: '', morning: '', afternoon: '' }));
      Object.assign(doc('ALPHA'), { morning: 'CS-VIS', afternoon: 'VIS' });
      Object.assign(doc('BRAVO'), { morning: 'CS-POLY', afternoon: 'VIS' });
      DATA.rea1 = {};
      renderWeek();
    })()`);
    const clics = [...w.document.querySelectorAll('[onclick]')].map(e => e.getAttribute('onclick'));
    const montre = (id, demi) => clics.some(c => c.startsWith("openMarMenu('" + id + "'") && c.includes("'VIS','2026-09-03','" + demi + "'"));
    V('écran : CS Polyvalente le matin → pas au viscéral le matin, bien l\'après-midi', !montre('BRAVO', 'am') && montre('BRAVO', 'pm'), [montre('BRAVO', 'am'), montre('BRAVO', 'pm')]);
    V('écran : consultation de son secteur → toujours montré au bloc le matin', montre('ALPHA', 'am'));
  }

  /* ── (30/12/2026) VACATIONS LIB D'ENDO, LUNDI ET MARDI APRÈS-MIDI ──
     Demande du responsable : savoir qui les fait, comme le Réa 1 (initiales sur fond foncé).
     Lundi 31/08 ← consultation LIB du mardi 25/08 ; mardi 01/09 ← celle du jeudi 27/08.
     CONTRE-ÉPREUVE : sur la version d'avant, aucune case foncée et l'après-midi reste vide. */
  {
    console.log('\n═══ Vacations lib d\'endo : qui les fait ═══');
    const essai = async (postes, local) => {
      w.eval(`(function () {
        const P = ${JSON.stringify(postes)};
        DATA.months.forEach(m => m.days.forEach((d, k) => { if (d.date < '2026-08-24' || d.date > '2026-09-04') return;
          m.doctors.forEach(x => { const p = (P[d.date] || {})[x.id] || []; x.days[k] = { status: '', morning: p[0] || '', afternoon: p[1] || '', cs: '', lib: !!p[2] }; }); }));
        _localOverrides = ${JSON.stringify((local || {}).ov || {})}; _localLib = {};
        ${((local || {}).lib || []).map(([d, c]) => `_localLib['${d}'] = new Set(['${c}']);`).join('')}
      })()`);
      w.eval('delete _MOIS_AVANT[ADMIN_YEAR - 1]; delete _MOIS_AVANT_LECT[ADMIN_YEAR - 1];');   // chaque essai relit l'année d'avant
      await w.exportWeekExcel();
      const f = sortie.ws, r = ligneDe(f, 'ENDOSCOPIES');
      const lire = dow => { const J = colJour(dow);
        const c = [[0, 2], [1, 2], [0, 3], [1, 3]].map(([l, k]) => ({ x: val(f, r + l, J + k), vert: ((f._cases.get((r + l) + ':' + (J + k)) || {}).fill || { fgColor: {} }).fgColor.argb === 'FF2E7D32' }));
        return { t: c.map(z => z.x || '').join(','), v: c.filter(z => z.vert).map(z => z.x).join(','), am: [0, 1].some(l => [0, 1].some(k => ((f._cases.get((r + l) + ':' + (J + k)) || {}).fill || { fgColor: {} }).fgColor.argb === 'FF2E7D32')) }; };
      const rc = ligneDe(f, 'ENDO'), cs = dow => [0, 1, 2, 3].map(k => { const c = f._cases.get(rc + ':' + (colJour(dow) + k)) || {};
        return (val(f, rc, colJour(dow) + k) || '') + (((c.fill || { fgColor: {} }).fgColor.argb === 'FF2E7D32') ? '*' : ''); }).join(',');
      return { r, rc, csMar: cs(1), csJeu: cs(3), csMer: cs(2), lun: lire(0), mar: lire(1), mer: lire(2) };
    };
    w.eval(`SECTEURS_CFG = SECTEURS_CFG.concat([{ code:'END', label:'Endoscopies', court:'END', aff:'Endoscopies', icon:'', bg:null, fg:null, cs:'CS-END', actif:true, xlLabel:'ENDOSCOPIES', xlBg:'C6E0B4', xlRows:2, ordre:5 }]);
      rebuildSecteursDerivations();
      CS_TYPES = CS_TYPES.concat([{ code:'CS-END', label:'CS Endoscopies', xlLabel:' ENDO', xlBg:'C6E0B4', ouvrable:true }]);`);
    const E = ['END', 'END'], LIB = ['END', 'CS-END', 1], CS = ['END', 'CS-END'];
    let x = await essai({ '2026-08-25': { BRAVO: LIB, DELTA: CS }, '2026-08-27': { ALPHA: LIB }, '2026-08-31': { ALPHA: E, BRAVO: E }, '2026-09-01': { ALPHA: E, BRAVO: E }, '2026-09-02': { ALPHA: E, BRAVO: E } });
    V('la ligne ENDOSCOPIES existe', x.r > 0);
    V('lundi : le MAR de la consultation LIB du mardi, première case, en vert foncé', x.lun.t === 'BR,,,' && x.lun.v === 'BR', x.lun);
    V('mardi : celui de la consultation LIB du jeudi', x.mar.t === 'AL,,,' && x.mar.v === 'AL', x.mar);
    V('mercredi : rien, l\'après-midi reste allégé', x.mer.t === ',,,' && x.mer.v === '', x.mer);
    V('le matin n\'est jamais en vert foncé', !x.lun.am && !x.mar.am);
    x = await essai({ '2026-09-01': { ALPHA: CS, BRAVO: LIB }, '2026-09-02': { ALPHA: CS }, '2026-09-03': { CHARLI: LIB } });
    V('consultation LIB à deux MAR : celui du lib en premier, seul en vert foncé', x.csMar === ',,BR*,AL', x.csMar);
    V('consultation LIB à un seul MAR : toute la case fusionnée en vert foncé', x.csJeu === ',,CH*,*', x.csJeu);
    V('consultation d\'endo ordinaire : couleur habituelle', x.csMer === ',,AL,', x.csMer);
    x = await essai({ '2026-08-25': { BRAVO: LIB }, '2026-08-31': { ALPHA: E, BRAVO: ['VIS', 'END'], CHARLI: ['VIS', 'END'] } });
    V('avec d\'autres arrivants : lui d\'abord, sans doublon', x.lun.t === 'BR,CH,,' && x.lun.v === 'BR', x.lun);
    x = await essai({ '2026-08-25': { DELTA: LIB }, '2026-08-31': { ALPHA: E, BRAVO: E } });
    V('son MAR n\'est pas aux endos et ils sont deux : personne n\'est désigné au hasard', x.lun.v === '', x.lun);
    x = await essai({ '2026-08-25': { BRAVO: LIB }, '2026-08-31': { ALPHA: E, BRAVO: E, DELTA: ['END', 'END', 1] } });
    V('vacation confiée à un remplaçant (étiquette LIB sur son poste aux endos) : c\'est lui, seul', x.lun.v === 'DE', x.lun);
    x = await essai({ '2026-08-31': { ALPHA: E } });
    V('pas de consultation LIB ce mardi-là : pas de vacation lib, même s\'il est seul aux endos', x.lun.v === '' && x.lun.t === ',,,', x.lun);
    // Première semaine de l'année : le jour de la consultation n'est pas dans le planning chargé
    w.eval(`window._jourCache = DATA.months[0].days.find(d => d.date === '2026-08-25'); _jourCache.date = '2026-08-26';`);   // même semaine : la liste des semaines ne bouge pas
    x = await essai({ '2026-08-31': { ALPHA: E } });
    V('jour de consultation hors du planning chargé, un seul MAR aux endos : c\'est lui', x.lun.v === 'AL', x.lun);
    x = await essai({ '2026-08-31': { ALPHA: E, BRAVO: E } });
    V('…à deux : personne', x.lun.v === '', x.lun);
    /* (30/12/2026) Constaté en production : lundi 04/01 à deux aux endos, consultation LIB du 29/12 dans
       le planning de l'année d'avant → personne en vert. L'export relit maintenant cette année-là. */
    w.eval(`window._mrVrai = miroirRead; window._luAn = []; window._ANT = { months: [{ days: [{ date: '2026-08-25' }], doctors: [{ id: 'BRAVO', initials: 'BR', days: [{ afternoon: 'CS-END', lib: true }] }] }] };
      miroirRead = async cles => { _luAn.push(cles[0]); return { success: true, data: { [cles[0]]: _ANT } }; };`);
    x = await essai({ '2026-08-31': { ALPHA: E, BRAVO: E } });
    V('première semaine, à deux : le MAR de la consultation LIB de l\'année d\'avant', x.lun.v === 'BR' && x.lun.t === 'BR,,,', x.lun);
    V('c\'est bien le planning de l\'année d\'avant qui est relu, une fois', w.eval(`_luAn.join() === 'planning_' + (ADMIN_YEAR - 1)`));
    w.eval(`_ANT.months[0].doctors[0].days[0].lib = false;`);
    x = await essai({ '2026-08-31': { ALPHA: E } });
    V('année d\'avant lue, sans consultation LIB : personne, même seul aux endos', x.lun.v === '', x.lun);
    w.eval(`_ANT.months[0].doctors[0].days[0].lib = true; miroirRead = async () => { throw new Error('muet'); }; window._apiVrai = api;
      api = async p => p.action === 'getPlanningJson' ? { success: true, planning: _ANT } : { staffs: [] };`);
    x = await essai({ '2026-08-31': { ALPHA: E, BRAVO: E } });
    V('copie rapide muette : l\'autre lecture prend le relais', x.lun.v === 'BR', x.lun);
    w.eval(`api = _apiVrai; _luAn = []; miroirRead = async c => { _luAn.push(c[0]); return null; }; _jourCache.date = '2026-08-25';`);
    x = await essai({ '2026-08-25': { BRAVO: LIB }, '2026-08-31': { ALPHA: E, BRAVO: E } });
    V('autres semaines : aucune lecture en plus', x.lun.v === 'BR' && w.eval('_luAn.length') === 0, x.lun);
    w.eval(`miroirRead = _mrVrai;`);
    w.eval(`_jourCache.date = '2026-08-25';`);
    x = await essai({ '2026-08-25': { BRAVO: CS }, '2026-08-31': { ALPHA: E, BRAVO: E } });
    V('consultation sans étiquette LIB : pas désigné', x.lun.v === '', x.lun);
    x = await essai({ '2026-08-25': { BRAVO: LIB }, '2026-08-31': { ALPHA: E, BRAVO: E } }, { ov: { '2026-08-25': { BRAVO: { am: null, pm: 'VOLANT' }, ALPHA: { am: null, pm: 'CS-END' } } }, lib: [['2026-08-25', 'ALPHA|pm']] });
    V('consultation LIB qui vient de changer de MAR (pas encore publiée) : le nouveau', x.lun.v === 'AL', x.lun);
    w.eval('_localOverrides = {}; _localLib = {}; delete _MOIS_AVANT[ADMIN_YEAR - 1]; delete _MOIS_AVANT_LECT[ADMIN_YEAR - 1];');
  }

  console.log('\n  ' + ok + ' v\u00e9rifications OK, ' + ko + ' en \u00e9chec');
  if (ko) process.exit(1);
})();
