/* ═══ BANC — LE RÉCAP PDF DES STATUTS DES MAR (01/12/2026 ; chaque jour ouvré depuis le 17/12) ═══
   (17/12/2026) J. les jours : rien le week-end ni un férié, envoi un jour ouvré ;
      nom du fichier et objet portent la date de mise à jour ; D. déclencheur
      quotidien à 7 h, l'ancien du vendredi retiré.
   Demande du responsable : le PDF « Statuts des MAR » (janvier N → janvier N+1,
   un mois par page) part par mail le vendredi vers 10 h, et rien ne part si le
   planning n'a pas bougé depuis le dernier envoi. On charge le VRAI code
   (diagnostic.gs, code.gs, temps_partiel.gs, generateur_gardes.gs) dans un
   Google simulé, avec un effectif FICTIF. Contrats éprouvés :
   M. le modèle : 1er–3 janvier lus dans GARDES_{N-1} ; janvier N+1 non généré =
      vacances de JANVIER_SUIVANT, sans totaux ; jour fixe de TP affiché TP (même
      sur un V) ; hors contrat retiré ; hors effectif à part ; postables = le
      compte du serveur (_tpMondePresence_) ; présents = postables + repos de garde ;
   F. les fériés nommés (reportés, journée mobile) ;
   E. l'envoi : premier vendredi → mail + PDF ; planning inchangé → rien ;
      une case change → mail ; envoi forcé → mail ; pas d'adresse → rien et pas
      d'empreinte ; mail en échec → empreinte non posée (le vendredi suivant réessaie) ;
   P. le PDF : 15 pages, dimensions des tableaux cohérentes, classeur temporaire
      supprimé même si l'export échoue ;
   D. le déclencheur : posé une fois par la sentinelle, jamais en double. */
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
process.chdir(__dirname);
const S = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };

const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
function ongletGardes(premierLundi, nCols, ids, cases) {
  const e1 = ['MEDECIN'], e2 = ['JOUR'], e3 = ['N°'], col = {};
  for (let c = 0; c < nCols; c++) {
    const d = new Date(premierLundi + 'T12:00:00'); d.setDate(d.getDate() + c);
    e1.push(d.getDate() === 1 || c === 0 ? MOIS[d.getMonth()] : ''); e2.push('LMMJVSD'[(d.getDay() + 6) % 7]); e3.push(String(d.getDate()));
    col[iso(d)] = c + 1;
  }
  const lignes = ids.map(id => [id].concat(new Array(nCols).fill('')));
  (cases || []).forEach(([id, ds, code]) => { const r = ids.indexOf(id), c = col[ds]; if (r >= 0 && c) lignes[r][c] = code; });
  return [e1, e2, e3].concat(lignes);
}
const IDS = ['AAA', 'BBB', 'CCC', 'DDD', 'HHH'];
const CASES27 = [
  ['AAA', '2027-01-04', 'RG'], ['AAA', '2027-01-06', 'G'], ['AAA', '2027-01-07', 'RG'], ['AAA', '2027-01-12', '18'],
  ['BBB', '2027-01-05', 'G2'], ['BBB', '2027-01-06', 'RG'], ['BBB', '2027-01-11', 'V'], ['BBB', '2027-01-12', 'V'], ['BBB', '2027-01-13', 'VM'],
  ['CCC', '2027-01-07', 'V'], ['CCC', '2027-01-06', 'V'], ['CCC', '2027-01-09', 'G'], ['CCC', '2027-01-10', 'RG'],
  ['DDD', '2027-02-26', 'F'], ['DDD', '2027-03-02', 'V'],
  ['HHH', '2027-01-06', 'G2'], ['HHH', '2027-01-07', 'RG'],
  ['AAA', '2028-01-01', 'G'], ['AAA', '2028-01-02', 'RG'],
];
function monde(o) {
  o = o || {};
  const cl = new S.Classeur();
  const H = ['ID','NOM','INITIALES','ACTIF','QUOTITE','PCT_GARDES','CODE_ACCES','EMAIL','DECT','date_debut','date_fin','no_garde','only_18','no_weekend','rythme_2sur2','souhait_plafond','tp_jours_fixes','LIBERAL','RPPS','PRENOM','ORDRE_MC','DERNIERE_CONNEXION','HORS_EFFECTIF'];
  const L = (id, x) => { const r = new Array(H.length).fill(''); r[0] = id; r[1] = 'NOM-' + id; r[2] = id.slice(0, 2); r[3] = 'O'; r[4] = 100; r[5] = 100; Object.entries(x || {}).forEach(([k, v]) => r[+k] = v); return r; };
  cl.ajouter('MEDECINS', [H, L('AAA'), L('BBB'), L('CCC', { 16: 'JEU, VEN' }), L('DDD', { 10: '2027-03-01' }), L('HHH', { 22: 'O' }), L('ZZZ', { 3: 'N' })]);
  const conf = [['CLE', 'VALEUR'], ['ANNEE_ACTIVE', o.active || '2027']];
  if (o.dest !== null) conf.push(['RECAP_STATUTS_EMAILS', o.dest || 'responsable@exemple.test']);
  cl.ajouter('CONFIG', conf);
  cl.ajouter('GARDES_2026', ongletGardes('2026-01-05', 364, IDS, [['AAA', '2027-01-01', 'G'], ['AAA', '2027-01-02', 'RG'], ['BBB', '2027-01-03', 'G2']]));
  cl.ajouter('GARDES_2027', ongletGardes('2027-01-04', 364, IDS, (o.cases || CASES27)));
  cl.ajouter('JANVIER_SUIVANT', [['MAR', 'DATE', 'CODE', 'ANNEE', 'POSE_LE', 'PAR'], ['BBB', '2028-01-03', 'V', 2027, '2026-12-01', 'x'], ['AAA', '2027-06-01', 'V', 2026, '', '']]);
  const mails = [], props = new Map(), fetchs = [], declencheurs = [], crees = [];
  const feuilleFausse = nom => {
    const f = { nom, mc: 26, mr: 1000, largeurs: {}, hauteurs: {}, fusions: 0, valeurs: null, erreurs: [] };
    f.getMaxColumns = () => f.mc; f.getMaxRows = () => f.mr;
    f.insertColumnsAfter = (a, n) => { f.mc += n; }; f.insertRowsAfter = (a, n) => { f.mr += n; };
    f.deleteColumns = (a, n) => { f.mc -= n; }; f.deleteRows = (a, n) => { f.mr -= n; };
    f.setName = n => { f.nom = n; return f; }; f.setHiddenGridlines = () => f;
    f.setColumnWidth = (c, px) => { f.largeurs[c] = px; }; f.setRowHeight = (r, px) => { f.hauteurs[r] = px; };
    f.getRange = (r, c, nr, nc) => {
      nr = nr || 1; nc = nc || 1;
      if (r + nr - 1 > f.mr || c + nc - 1 > f.mc) f.erreurs.push('hors feuille ' + [r, c, nr, nc].join(','));
      const dims = a => { if (!Array.isArray(a) || a.length !== nr || a.some(l => l.length !== nc)) f.erreurs.push('dimensions'); };
      const g = {};
      ['setNumberFormat', 'setVerticalAlignment', 'setFontFamily', 'setWrap', 'setBorder'].forEach(k => g[k] = () => g);
      ['setBackgrounds', 'setFontColors', 'setFontWeights', 'setFontSizes', 'setHorizontalAlignments'].forEach(k => g[k] = a => { dims(a); return g; });
      g.setValues = a => { dims(a); f.valeurs = a; return g; };
      g.merge = () => { f.fusions++; return g; };
      return g;
    };
    return f;
  };
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Math, Set, Map, RegExp, parseInt, isNaN, Buffer,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush() {}, BorderStyle: { SOLID: 1, SOLID_MEDIUM: 2 },
      create: n => { const fs0 = [feuilleFausse('Feuille 1')]; const c = { nom: n, id: 'TEMP' + (crees.length + 1), feuilles: fs0,
        getId: () => c.id, getSheets: () => fs0, insertSheet: (nom, i) => { const f = feuilleFausse(nom); fs0.push(f); return f; } }; crees.push(c); return c; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.has(k) ? props.get(k) : null, setProperty: (k, v) => props.set(k, String(v)) }) },
    MailApp: { sendEmail: m => { if (o.mailEnPanne) throw new Error('quota'); mails.push(m); } },
    UrlFetchApp: { fetch: (url, opt) => { fetchs.push({ url: String(url), method: (opt || {}).method || 'get' });
      if (/\/export\?/.test(url)) { const c = o.exportCode || 200; return { getResponseCode: () => c, getBlob: () => ({ nom: '', setName(n) { this.nom = n; return this; } }) }; }
      return { getResponseCode: () => 204 }; } },
    ScriptApp: { getOAuthToken: () => 'jeton', getProjectTriggers: () => declencheurs.map(d => ({ getHandlerFunction: () => d.fn, _d: d })),
      deleteTrigger: t => { const i = declencheurs.indexOf(t._d); if (i >= 0) declencheurs.splice(i, 1); },
      WeekDay: { FRIDAY: 'FRIDAY' },
      newTrigger: fn => ({ timeBased: () => ({
        onWeekDay: j => ({ atHour: h => ({ nearMinute: () => ({ create: () => declencheurs.push({ fn, j, h }) }) }) }),
        everyDays: n => ({ atHour: h => ({ nearMinute: () => ({ create: () => declencheurs.push({ fn, j: 'TOUS', n, h }) }) }) }) }) }) },
    Utilities: { formatDate: d => iso(d), DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(String(s), 'utf8').digest()).map(b => b > 127 ? b - 256 : b) },
    Logger: { log() {} }, Session: { getScriptTimeZone: () => 'Europe/Paris' } });
  ctx.globalThis = ctx;
  S.socleMedecins(ctx);
  vm.runInContext('function _configRows_(){ return SpreadsheetApp.getActiveSpreadsheet().getSheetByName("CONFIG").getDataRange().getValues(); } let _medFlagsCache = null; function _cacheLire_(){ return null; } function _cacheEcrire_(){} function getSeuils(){ return {}; } var __log = []; function logAction(m){ __log.push(m); }', ctx);
  ['getActiveYear', 'getPremierJourPlanning', 'buildDateToCol', 'getJoursFeries', 'getMedecinFlags', 'seuilsPresence_'].forEach(n => vm.runInContext(S.extraireFonction('../gas/code.gs', n), ctx));
  vm.runInContext(S.extraireFonction('../gas/generateur_gardes.gs', 'estSemaineOff'), ctx);
  vm.runInContext(S.extraireFonction('../gas/temps_partiel.gs', '_tpMondePresence_'), ctx);
  const src = fs.readFileSync('../gas/diagnostic.gs', 'utf8');
  const a = src.indexOf('/* ══ RÉCAP PDF DES STATUTS DES MAR'), b = src.indexOf('/* ══ FIN DU RÉCAP PDF DES STATUTS ══ */');
  if (a < 0 || b < a) throw new Error('bloc du récap des statuts introuvable dans diagnostic.gs');
  vm.runInContext(src.slice(a, b), ctx);
  /* « Aujourd'hui » fixé : un jour ouvré (vendredi 18/12/2026), réglable par o.aujourdhui. */
  ctx.__aujourdhui = o.aujourdhui || '2026-12-18';
  vm.runInContext('_recapStatutsAujourdhui_ = function () { return new Date(__aujourdhui + "T08:00:00"); };', ctx);
  return { cl, ctx, mails, props, fetchs, declencheurs, crees, log: () => ctx.__log };
}
const J = (m, ds) => m.jours.findIndex(j => j.ds === ds);
const code = (m, id, ds) => m.lignes.find(l => l.id === id).codes[J(m, ds)];

console.log('\n═══ M · le modèle ═══');
{
  const w = monde();
  const m = JSON.parse(JSON.stringify(vm.runInContext('_recapStatutsModele_(2027)', w.ctx)));
  V('M1 la période va du 1er janvier 2027 au 31 janvier 2028', m.jours[0].ds === '2027-01-01' && m.jours[m.jours.length - 1].ds === '2028-01-31', [m.jours[0].ds, m.jours[m.jours.length - 1].ds]);
  V('M2 1er–3 janvier lus dans GARDES_2026', code(m, 'AAA', '2027-01-01') === 'G' && code(m, 'AAA', '2027-01-02') === 'RG' && code(m, 'BBB', '2027-01-03') === 'G2');
  V('M3 jour fixe de TP vide → TP (jeudi 14/01, vendredi 15/01)', code(m, 'CCC', '2027-01-14') === 'TP' && code(m, 'CCC', '2027-01-15') === 'TP');
  V('M4 jour fixe de TP portant V → TP ; mercredi en V reste V', code(m, 'CCC', '2027-01-07') === 'TP' && code(m, 'CCC', '2027-01-06') === 'V');
  V('M5 garde du samedi d\'un MAR à jours fixes intacte', code(m, 'CCC', '2027-01-09') === 'G' && code(m, 'CCC', '2027-01-10') === 'RG');
  V('M6 jour fixe férié : pas de TP (vendredi 01/01/2027)', code(m, 'CCC', '2027-01-01') === '');
  V('M7 hors contrat : rien après la date de fin', code(m, 'DDD', '2027-02-26') === 'F' && code(m, 'DDD', '2027-03-02') === 'HC');
  V('M8 hors effectif marqué, inactif absent', m.lignes.find(l => l.id === 'HHH').horsEffectif && !m.lignes.some(l => l.id === 'ZZZ'));
  V('M9 ordre des lignes = ordre de GARDES', m.lignes.map(l => l.id).join() === IDS.join());
  V('M10 2 janvier 2028 encore dans le planning 2027 ; 3 janvier : vacances de JANVIER_SUIVANT, non généré',
    code(m, 'AAA', '2028-01-01') === 'G' && code(m, 'BBB', '2028-01-03') === 'V' && m.jours[J(m, '2028-01-02')].genere && !m.jours[J(m, '2028-01-03')].genere);
  V('M11 pas de totaux sur un jour non généré ni un week-end ou férié', m.jours[J(m, '2028-01-04')].p === null && m.jours[J(m, '2027-01-09')].p === null && m.jours[J(m, '2027-01-01')].p === null);
  /* Postables = compte du serveur, jour par jour */
  const M = vm.runInContext('_tpMondePresence_(2027)', w.ctx);
  const ecarts = m.jours.filter(j => j.p != null && j.ds >= '2027-01-04' && j.ds <= '2028-01-02' && j.p !== M.presents(j.ds)).map(j => j.ds);
  V('M12 postables = _tpMondePresence_ sur tous les jours ouvrés 2027', ecarts.length === 0 && m.jours.filter(j => j.p != null).length > 200, ecarts.slice(0, 5));
  /* 06/01 : AAA G (présent), BBB RG, CCC V, DDD présent, HHH hors effectif → postables 2, présents 3 */
  const j6 = m.jours[J(m, '2027-01-06')], j7 = m.jours[J(m, '2027-01-07')];
  V('M13 mercredi 06/01 : 2 postables, 3 présents (repos de garde compté)', j6.p === 2 && j6.total === 3, [j6.p, j6.total]);
  V('M14 jeudi 07/01 : AAA en repos, CCC jour fixe → 2 postables, 3 présents', j7.p === 2 && j7.total === 3, [j7.p, j7.total]);
  const j8m = m.jours[J(m, '2027-03-02')];
  V('M15 après le départ de DDD, il ne compte plus', j8m.p === 3, j8m.p);
  V('M16 seuils lus par seuilsPresence_ (13 / 15 par défaut)', m.seuils.alerte === 13 && m.seuils.confort === 15);
  const c = JSON.parse(JSON.stringify(vm.runInContext('_recapStatutsComptes_(_recapStatutsModele_(2027))', w.ctx)));
  const cb = c.find(x => x.id === 'BBB').c, cc = c.find(x => x.id === 'CCC').c;
  V('M17 récap : V 2,5 pour BBB (deux V + un VM) ; CCC compte ses jours fixes en TP, son V du jeudi en TP', cb.V === 2.5 && cc.V === 1 && cc.TP >= 100, [cb.V, cc.V, cc.TP]);
  V('M18 récap : la garde du samedi comptée « WE / fériés »', cc.G === 1 && cc.WE === 1);
}

console.log('\n═══ F · les fériés nommés ═══');
{
  const w = monde();
  const f = JSON.parse(JSON.stringify(vm.runInContext('_rsFeriesNommes_(2027)', w.ctx)));
  V('F1 16/08/2027 : Assomption reportée (15/08 un dimanche)', f['2027-08-16'] === 'Assomption (reporté)', f['2027-08-16']);
  V('F2 07/06/2027 : journée mobile', f['2027-06-07'] === 'Journée mobile');
  V('F3 01/05/2027 (samedi) : 1er mai, non reporté ; 27/01 Sainte-Dévote', f['2027-05-01'] === '1er mai' && f['2027-01-27'] === 'Sainte-Dévote');
  V('F4 lundi de Pâques, Ascension, Pentecôte, Fête-Dieu 2027', f['2027-03-29'] === 'Lundi de Pâques' && f['2027-05-06'] === 'Ascension' && f['2027-05-17'] === 'Lundi de Pentecôte' && f['2027-05-27'] === 'Fête-Dieu');
}

console.log('\n═══ A · quelles années partent (04/12/2026) ═══');
/* Défaut vu en production le 04/12/2026 : année active 2026 → le PDF est parti
   pour 2026. Décision du responsable : 2026 hors jeu ; ensuite l'année active +
   l'année suivante quand elle existe, chacune seulement si elle a changé.
   Contre-épreuve : avec getActiveYear() seul, A1 tombe ; sans empreinte par
   année, A5 tombe. */
{
  const annees = w => JSON.parse(JSON.stringify(vm.runInContext('_recapStatutsAnnees_()', w.ctx)));
  const w = monde({ active: '2026' });
  const r = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w.ctx)));
  V('A1 année active 2026, gardes 2027 générées : un seul PDF, 2027 → 2028 (2026 hors jeu)',
    r.envoye && w.mails.length === 1 && w.mails[0].attachments.length === 1
      && /janvier 2027 → janvier 2028/.test(w.mails[0].subject) && w.mails[0].attachments[0].nom === 'Statuts MAR 2027 - MAJ du 18-12-2026.pdf',
    w.mails[0] && w.mails[0].subject);
  V('A2 année active 2027, pas de GARDES_2028 : [2027]', JSON.stringify(annees(monde())) === '[2027]');
  const w3 = monde();
  w3.cl.ajouter('GARDES_2028', ongletGardes('2028-01-03', 364, IDS, [['AAA', '2028-03-01', 'V']]));
  V('A3 gardes 2028 générées : [2027, 2028]', JSON.stringify(annees(w3)) === '[2027,2028]', annees(w3));
  const r3 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w3.ctx)));
  V('A4 premier vendredi : un mail, deux PDF (2027 et 2028)',
    r3.envoye && w3.mails.length === 1 && w3.mails[0].attachments.map(a => a.nom).join('|') === 'Statuts MAR 2027 - MAJ du 18-12-2026.pdf|Statuts MAR 2028 - MAJ du 18-12-2026.pdf'
      && /2027 et 2028/.test(w3.mails[0].subject), w3.mails[0] && w3.mails[0].subject);
  w3.cl.getSheetByName('GARDES_2028').getRange(5, 70).setValue('V');   // BBB, mi-mars 2028
  vm.runInContext('_medecinsInvalider_()', w3.ctx);
  const r4 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w3.ctx)));
  V('A5 seule 2028 a changé : un mail avec le seul PDF 2028',
    r4.envoye && w3.mails.length === 2 && w3.mails[1].attachments.length === 1
      && w3.mails[1].attachments[0].nom === 'Statuts MAR 2028 - MAJ du 18-12-2026.pdf' && /janvier 2028 → janvier 2029/.test(w3.mails[1].subject), r4);
  const r5 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w3.ctx)));
  V('A6 rien n\'a bougé dans aucune des deux : pas de mail', !r5.envoye && r5.raison === 'inchangé' && w3.mails.length === 2);
  const w6 = monde({ active: '2026' });
  w6.cl.supprimer ? w6.cl.supprimer('GARDES_2027') : w6.cl.deleteSheet(w6.cl.getSheetByName('GARDES_2027'));
  const r6 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w6.ctx)));
  V('A7 2026 seule disponible : rien n\'est envoyé (hors jeu)', !r6.envoye && r6.raison === 'aucune année' && !w6.mails.length && !w6.crees.length, r6);
}

console.log('\n═══ E · l\'envoi ═══');
{
  const w = monde();
  const r1 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w.ctx)));
  V('E1 premier vendredi : un mail, le PDF joint, à l\'adresse de CONFIG', r1.envoye && w.mails.length === 1 && w.mails[0].to === 'responsable@exemple.test' && w.mails[0].attachments.length === 1);
  V('E2 objet et nom du PDF portent la période', /janvier 2027 → janvier 2028/.test(w.mails[0].subject) && w.mails[0].attachments[0].nom === 'Statuts MAR 2027 - MAJ du 18-12-2026.pdf');
  V('E3 empreinte posée après l\'envoi', /^[0-9a-f]{64}$/.test(w.props.get('RECAP_STATUTS_EMPREINTE_2027') || ''));
  const r2 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w.ctx)));
  V('E4 planning inchangé : pas de mail, pas de PDF fabriqué', !r2.envoye && r2.raison === 'inchangé' && w.mails.length === 1 && w.crees.length === 1);
  w.cl.getSheetByName('GARDES_2027').getRange(4, 40).setValue('V');   // une case de la semaine
  vm.runInContext('_medecinsInvalider_()', w.ctx);
  const r3 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w.ctx)));
  V('E5 une case change : le mail repart', r3.envoye && w.mails.length === 2);
  const r4 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsEnvoyerMaintenant()', w.ctx)));
  V('E6 envoi forcé : part même sans changement', r4.envoye && w.mails.length === 3);
  V('E7 aucun identifiant ni nom de MAR dans le corps du mail', !/AAA|BBB|CCC|NOM-/.test(w.mails[0].body + w.mails[0].htmlBody));
}
{
  const w = monde({ dest: null });
  const r = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w.ctx)));
  V('E8 pas d\'adresse dans CONFIG : rien n\'est fabriqué ni envoyé, pas d\'empreinte', !r.envoye && !w.mails.length && !w.crees.length && !w.props.has('RECAP_STATUTS_EMPREINTE_2027'));
  V('E9 …et la raison est dans les logs', w.log().some(l => /RECAP_STATUTS_EMAILS absent/.test(l)));
}
{
  const w = monde({ mailEnPanne: true });
  let err = '';
  try { vm.runInContext('recapStatutsQuotidien()', w.ctx); } catch (e) { err = e.message; }
  V('E10 mail en échec : l\'erreur remonte et l\'empreinte n\'est PAS posée (le vendredi suivant réessaie)', err === 'quota' && !w.props.has('RECAP_STATUTS_EMPREINTE_2027'));
}
{
  const w = monde({ dest: 'un@exemple.test; deux@exemple.test' });
  vm.runInContext('recapStatutsQuotidien()', w.ctx);
  V('E11 plusieurs adresses séparées par point-virgule', w.mails[0].to === 'un@exemple.test,deux@exemple.test');
}

console.log('\n═══ J · chaque jour ouvré (17/12/2026) ═══');
/* Contre-épreuve : sans le filtre des jours ouvrés, J1–J3 tombent ; avec l'ancien
   nom de fichier, J5 tombe. */
{
  const essai = ds => { const w = monde({ aujourdhui: ds }); const r = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', w.ctx))); return { w, r }; };
  const sam = essai('2026-12-19'), dim = essai('2026-12-20'), fer = essai('2027-01-27'), lun = essai('2026-12-21'), mer = essai('2027-01-28');
  V('J1 samedi : rien (ni PDF, ni mail, ni empreinte)', !sam.r.envoye && sam.r.raison === 'jour non ouvré' && !sam.w.mails.length && !sam.w.crees.length && !sam.w.props.has('RECAP_STATUTS_EMPREINTE_2027'), sam.r);
  V('J2 dimanche : rien', !dim.r.envoye && dim.r.raison === 'jour non ouvré' && !dim.w.mails.length, dim.r);
  V('J3 férié en semaine (Sainte-Dévote, mercredi 27/01/2027) : rien', !fer.r.envoye && fer.r.raison === 'jour non ouvré' && !fer.w.mails.length, fer.r);
  V('J4 lundi et jeudi ordinaires : le mail part', lun.r.envoye && lun.w.mails.length === 1 && mer.r.envoye && mer.w.mails.length === 1);
  V('J5 nom du PDF = année + date de mise à jour', lun.w.mails[0].attachments[0].nom === 'Statuts MAR 2027 - MAJ du 21-12-2026.pdf', lun.w.mails[0].attachments[0].nom);
  V('J6 objet du mail = période + date de mise à jour', /janvier 2027 → janvier 2028 — MAJ du 21\/12\/2026$/.test(lun.w.mails[0].subject), lun.w.mails[0].subject);
  V('J7 le texte du mail ne parle plus du vendredi', !/vendredi/i.test(lun.w.mails[0].body + lun.w.mails[0].htmlBody));
  const r2 = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsQuotidien()', lun.w.ctx)));
  V('J8 le lendemain sans changement : pas de mail', !r2.envoye && r2.raison === 'inchangé' && lun.w.mails.length === 1);
  const h = JSON.parse(JSON.stringify(vm.runInContext('recapStatutsHebdo()', sam.w.ctx)));
  V('J9 l\'ancien nom (déclencheur du vendredi pas encore retiré) obéit aux mêmes jours', !h.envoye && h.raison === 'jour non ouvré');
}

console.log('\n═══ P · le PDF ═══');
{
  const w = monde();
  vm.runInContext('recapStatutsQuotidien()', w.ctx);
  const c = w.crees[0];
  V('P1 15 pages : l\'année, 13 mois, le récapitulatif', c.feuilles.length === 15 && c.feuilles[0].nom === 'Année' && c.feuilles[1].nom === 'Janvier 2027' && c.feuilles[13].nom === 'Janvier 2028' && c.feuilles[14].nom === 'Récapitulatif 2027', c.feuilles.map(f => f.nom));
  const erreurs = [].concat(...c.feuilles.map(f => f.erreurs.map(e => f.nom + ' : ' + e)));
  V('P2 aucune écriture hors feuille, tableaux aux bonnes dimensions', erreurs.length === 0, erreurs.slice(0, 3));
  const jan = c.feuilles[1].valeurs, mar = c.feuilles[3].valeurs;
  const ligne = (v, nom) => v.find(l => l[0] === nom) || [];
  V('P3 janvier : une ligne par MAR, codes affichés (G, RG, TP, ½)', ligne(jan, 'Nom-Aaa')[6] === 'G' && ligne(jan, 'Nom-Ccc')[14] === 'TP' && ligne(jan, 'Nom-Bbb')[13] === '½', [ligne(jan, 'Nom-Aaa')[6], ligne(jan, 'Nom-Ccc')[14], ligne(jan, 'Nom-Bbb')[13]]);
  V('P4 mars : le MAR parti n\'a plus de ligne ; hors effectif sous son titre', !mar.some(l => l[0] === 'Nom-Ddd') && mar.some(l => l[0] === 'HORS EFFECTIF'));
  V('P5 janvier 2028 : bandeau « gardes 2028 pas encore générées »', c.feuilles[13].valeurs.some(l => /gardes 2028 ne sont pas encore générées/.test(l[0])));
  V('P6 lignes Présents / Postables présentes', jan.some(l => /^Présents/.test(l[0])) && jan.some(l => /^Postables/.test(l[0])));
  const exp = w.fetchs.find(f => /\/export\?/.test(f.url)) || { url: '' };
  V('P7 export A4 paysage, ajusté à la largeur, sans quadrillage', /size=A4/.test(exp.url) && /portrait=false/.test(exp.url) && /fitw=true/.test(exp.url) && /gridlines=false/.test(exp.url));
  V('P8 classeur temporaire supprimé après l\'export', w.fetchs.some(f => f.method === 'delete' && /files\/TEMP1$/.test(f.url)));
}
{
  const w = monde({ exportCode: 500 });
  let err = '';
  try { vm.runInContext('recapStatutsQuotidien()', w.ctx); } catch (e) { err = e.message; }
  V('P9 export en échec : erreur claire, classeur temporaire supprimé quand même, pas de mail ni d\'empreinte',
    /export PDF : HTTP 500/.test(err) && w.fetchs.some(f => f.method === 'delete') && !w.mails.length && !w.props.has('RECAP_STATUTS_EMPREINTE_2027'));
}

console.log('\n═══ D · le déclencheur ═══');
{
  const w = monde();
  const a = vm.runInContext('_recapStatutsAssurerDeclencheur_()', w.ctx), b = vm.runInContext('_recapStatutsAssurerDeclencheur_()', w.ctx);
  V('D1 posé une fois : tous les jours, 7 h, sur recapStatutsQuotidien', a === true && b === false && w.declencheurs.length === 1 && w.declencheurs[0].j === 'TOUS' && w.declencheurs[0].n === 1 && w.declencheurs[0].h === 7 && w.declencheurs[0].fn === 'recapStatutsQuotidien', w.declencheurs);
  const w2 = monde();
  w2.declencheurs.push({ fn: 'recapStatutsHebdo', j: 'FRIDAY', h: 10 }, { fn: 'diagSentinelle', j: 'TOUS', h: 6 });
  vm.runInContext('_recapStatutsAssurerDeclencheur_()', w2.ctx);
  V('D1b l\'ancien déclencheur du vendredi est retiré, le quotidien posé, les autres intacts',
    !w2.declencheurs.some(d => d.fn === 'recapStatutsHebdo') && w2.declencheurs.filter(d => d.fn === 'recapStatutsQuotidien').length === 1 && w2.declencheurs.some(d => d.fn === 'diagSentinelle'), w2.declencheurs);
  const srcD = fs.readFileSync('../gas/diagnostic.gs', 'utf8');
  const sent = S.extraireFonction('../gas/diagnostic.gs', 'diagSentinelle');
  V('D2 la sentinelle du matin le repose s\'il manque, sans pouvoir planter', /try \{ _recapStatutsAssurerDeclencheur_\(\); \} catch/.test(sent));
  V('D3 aucune adresse mail écrite dans le code', !/[A-Za-z0-9._-]+@[A-Za-z0-9-]+\.[a-z]{2,}/.test(srcD.slice(srcD.indexOf('/* ══ RÉCAP PDF DES STATUTS'), srcD.indexOf('/* ══ FIN DU RÉCAP PDF'))));
}

console.log(`\n${ok} ✓  ${ko} ✗`);
process.exit(ko ? 1 : 0);
