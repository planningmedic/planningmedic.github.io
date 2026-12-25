/* ═══ BANC — CONTRÔLES AVANT LE CALCUL EXACT, UN SEUL CHEMIN (25/12/2026) ═══

   POURQUOI CE SCÉNARIO EXISTE.
   Deux boutons généraient les gardes. Le nouveau (« Lancer », page Maintenance) ne vérifiait
   rien ; seul l'ancien assistant de l'admin le faisait. Demande du responsable : un seul chemin,
   deux possibilités étant deux erreurs possibles.

   CE QU'IL VÉRIFIE (VRAI solveur.gs, VRAIE page Maintenance pilotée au clic).
   1. chaque cas bloquant refuse, nomme le MAR, et RIEN ne part vers GitHub ;
   2. chaque cas à confirmer attend « Lancer quand même » ;
   3. les règles sont les mêmes que celles de l'admin (copies exactes) ;
   4. l'ancien chemin est refusé par le serveur à partir de 2028, et l'admin renvoie à Maintenance ;
   5. la saisie des MAR ne s'ouvre qu'après le staff (tuile, écran). Effectif fictif. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { JSDOM } = require('jsdom');
const R0 = path.join(__dirname, '..'), lire = f => fs.readFileSync(path.join(R0, f), 'utf8');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const SOLV = lire('gas/solveur.gs'), ADM = lire('admin.html'), MNT = lire('maintenance.html');
const brut = (s, n) => { const i = s.indexOf('function ' + n + '('); return i < 0 ? '' : s.slice(i, s.indexOf('\n}\n', i) + 3); };   // texte exact, sans interpréter
const an = 2028, iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const jours = w => { const l = []; for (let d = new Date(an, 0, 3, 12); d.getFullYear() === an; d.setDate(d.getDate() + 1)) if (d.getDay() === w) l.push(iso(d)); return l; };
const IDS = 'ABCDEFGHIJKLMNOPQRST'.split('').map(c => c + c);
const MARS = () => IDS.map(id => ({ id, initiales: id, actif: true, pctGardes: 100, noWeekend: false, noGarde: false, dateDebut: '', dateFin: '' }));
const IND = () => Object.fromEntries(IDS.map(id => [id, { '2028-03-01': 'INDISPO' }]));

function serveur(o) {
  o = Object.assign({ mars: MARS(), ind: IND(), conflits: [], campagne: an, staff: true, close: true }, o || {});
  const envois = [], gens = [], props = {}, rep = x => ({ getContent: () => JSON.stringify(x) });
  const ctx = vm.createContext({ JSON, String, Object, Array, Number, Math, Date, Set, console,
    ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => t }) }, _deny: () => '{"success":false,"error":"Accès refusé"}',
    _droitMaintenance_: () => true, _configRows_: () => [['C', 'V'], ['SOLVEUR_TOKEN', 'x']], logAction() {},
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => null }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    Utilities: { DigestAlgorithm: {}, Charset: {}, computeDigest: () => 'x', gzip: () => ({ getBytes: () => [1] }), newBlob: x => x, base64Encode: () => 'x', formatDate: () => 'd' },
    UrlFetchApp: { fetch: (u, p) => { envois.push(p.method); return { getResponseCode: () => p.method === 'put' ? 201 : 204, getContentText: () => '' }; } },
    generateGardes: (a, op) => { gens.push(op); return { solveur: {} }; },
    _indisposOuverte_: () => o.campagne !== null, getIndisposYear: () => o.campagne, _staffVacancesFait_: () => o.staff, _saisieClose_: () => o.close,
    _finSaisieIndispos_: () => '2027-10-29', _libelleFinSaisie_: () => 'vendredi 29 octobre', getJoursFeries: () => new Set(['2028-04-17', '2028-05-01', '2028-05-25', '2028-07-14', '2028-08-15', '2028-11-01', '2028-12-08', '2028-12-25']),
    _act_getMedecins: () => rep({ success: true, medecins: o.mars }), _act_getAllIndispos: () => o.indIllisible ? rep({ success: false, error: 'onglet introuvable' }) : rep({ success: true, data: o.ind }), _act_getConflitsAll: () => rep({ success: true, conflits: o.conflits }) });
  vm.runInContext(SOLV, ctx);
  const lancer = p => JSON.parse(ctx._act_solveurLancer({ payload: Object.assign({ year: an }, p), user: {} }));
  return { lancer, envois, gens };
}
const bloque = (nom, o, re) => { const s = serveur(o), r = s.lancer({ confirme: true });
  V(nom + ' : refusé même en confirmant, rien ne part', r.success === false && r.controles && r.controles.bloquants.some(b => re.test(b.titre + ' ' + b.lignes.join(' '))) && !s.envois.length && !s.gens.length, r); };

console.log('\n═══ 1. Bloquants ═══');
{ const s = serveur(), r = s.lancer({}); V('tout est en ordre : le calcul part (envoi puis lancement)', r.success && s.envois.join() === 'put,post', r); }
bloque('campagne d\'une autre année', { campagne: 2027 }, /Aucune campagne de saisie 2028/);
bloque('aucune campagne', { campagne: null }, /Aucune campagne/);
bloque('staff vacances pas terminé', { staff: false }, /staff vacances 2028 n'est pas terminé/);
bloque('conflit de vacances', { conflits: [{ id: 'CC', nom: 'x', periodesConflits: [{ periode: 'Hiver', joursBloqués: [1, 2] }] }] }, /CC : Hiver \(2 j\)/);
{ const ind = IND(); jours(6).forEach(d => { ind.DD[d] = 'INDISPO'; }); bloque('tous les samedis refusés', { ind }, /DD : .*samedi/); }
{ const ind = IND(); jours(1).forEach(d => { ind.EE[d] = 'TP'; }); bloque('temps partiel tous les lundis (plus un dimanche de garde possible)', { ind }, /EE : .*vendredi-dimanche/); }
{ const mars = MARS(); mars[3].noGarde = true; const ind = IND(); jours(6).forEach(d => { ind.DD[d] = 'INDISPO'; });
  V('le même profil sans garde ne bloque pas', serveur({ mars, ind }).lancer({}).success === true); }
{ const s = serveur({ indIllisible: true }), r = s.lancer({ confirme: true }); V('saisies illisibles : refus, jamais un lancement à l\'aveugle', !r.success && /Contrôles impossibles/.test(r.error) && !s.envois.length, r); }

console.log('\n═══ 2. À confirmer ═══');
{ const ind = IND(); ind.FF = { '2028-02-14': 'VAC', '2028-02-15': 'FORM' };
  const s = serveur({ ind }), r = s.lancer({});
  V('un MAR n\'a que des vacances posées par le comité : signalé « rien saisi », rien ne part', !r.success && !r.controles.bloquants.length && /FF/.test(r.controles.aConfirmer[0].lignes[0]) && !s.envois.length, r);
  V('…et « Lancer quand même » lance', s.lancer({ confirme: true }).success === true && s.envois.length === 2); }
{ const r = serveur({ close: false }).lancer({}); V('saisie encore ouverte : signalée avec sa date', !r.success && /encore ouverte jusqu'au vendredi 29 octobre/.test(r.controles.aConfirmer[0].titre), r); }

console.log('\n═══ 3. Mêmes règles que l\'admin ═══');
['marsDansAnnee', 'tpDesequilibres'].forEach(n => V(n + ' : copie exacte de celle d\'admin.html', brut(SOLV, n).length > 100 && brut(SOLV, n) === brut(ADM, n)));

console.log('\n═══ 4. Un seul chemin ═══');
{ const g = lire('gas/gardes.gs'), ctx = vm.createContext({ Number, String, _droitResponsable_: () => true, _deny: () => 'refus', _error: m => m, logAction() {}, TEST_YEAR: 2027, SpreadsheetApp: { getActiveSpreadsheet: () => { throw new Error('va plus loin'); } } });
  vm.runInContext(brut(g, '_act_generateGardes'), ctx);
  const ap = y => { try { return ctx._act_generateGardes({ payload: { year: y }, user: { role: 'admin' } }); } catch (e) { return e.message; } };
  V('le serveur refuse l\'ancien calcul dès 2028', /À partir de 2028.*Maintenance/.test(ap(2028)) && /Maintenance/.test(ap(2031)), ap(2028));
  V('contre-épreuve : 2027 n\'est pas concernée par ce refus', ap(2027) === 'va plus loin', ap(2027)); }
V('Maintenance : l\'étape 2 mène à la carte du calcul exact, plus à l\'assistant', /id="lienW2" href="#cSolveur"/.test(MNT) && !/wizard=gardes/.test(MNT));
V('admin : l\'assistant 2 renvoie à Maintenance dès 2028, sauf année déjà générée', /if \(genYear >= 2028 && lockReason !== 'generated'\) lockReason = 'maintenance';/.test(ADM) && /href="maintenance\.html#cSolveur"/.test(ADM));

(async () => {
  console.log('\n═══ 5. La carte, au clic ═══');
  const a = MNT.indexOf('/* (25/12/2026) LES CONTRÔLES AVANT DE LANCER'), z = MNT.indexOf("$('btnSolvEtat').addEventListener", a);
  const carte = MNT.match(/<section class="card" id="cSolveur">[\s\S]*?<\/section>/)[0];
  const dom = new JSDOM('<body>' + carte + '</body>', { runScripts: 'outside-only' }), w = dom.window, env = [];
  w.eval(`const $=i=>document.getElementById(i), esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'), refus=()=>false, MSG_RESERVE='x';
    $('solvAn').innerHTML='<option>2028</option>'; window.reps=[]; window.vus=[]; const api=async p=>{ window.vus.push(p); return window.reps.shift(); };`
    + brut(MNT, 'deuxAppuis') + MNT.slice(a, z));
  const $ = i => w.document.getElementById(i), pause = () => new Promise(r => setTimeout(r, 20));
  const deux = async i => { $(i).click(); $(i).click(); await pause(); };
  w.reps.push({ success: false, controles: { bloquants: [{ titre: 'Conflits', lignes: ['CC : Hiver <b>'] }], aConfirmer: [] } }); await deux('btnSolvLancer');
  V('bloquant : la liste s\'affiche, pas de « Lancer quand même »', /Pas lancé.*Conflits.*CC : Hiver <b>/.test($('solvRes').textContent) && $('solvQuand').hidden, $('solvRes').innerHTML);
  w.reps.push({ success: false, controles: { bloquants: [], aConfirmer: [{ titre: '1 MAR n\'a rien saisi', lignes: ['FF'] }] } }); await deux('btnSolvLancer');
  V('à confirmer : le bouton « Lancer quand même » apparaît', /Pas encore lancé.*FF/.test($('solvRes').textContent) && !$('solvQuand').hidden);
  $('btnSolvQuand').click(); await pause(); V('un seul appui ne lance rien', w.vus.length === 2);
  w.reps.push({ success: true }); $('btnSolvQuand').click(); await pause();
  V('deux appuis : lancé, avec la confirmation', w.vus.length === 3 && w.vus[2].confirme === true && w.vus[0].confirme === false && /Calcul lancé/.test($('solvRes').textContent) && $('solvQuand').hidden, w.vus);

  console.log('\n═══ 6. La saisie des MAR ouvre après le staff ═══');
  const IG = lire('gas/indisponibilites.gs');
  const etat = (ouverte, staff, fig) => { const c = vm.createContext({ _indisposOuverte_: () => ouverte, _staffVacancesFait_: () => staff, _indisposFigees_: () => fig, getIndisposYear: () => 2028 }); vm.runInContext(brut(IG, '_saisieOuverteMar_'), c); return c._saisieOuverteMar_(); };
  V('tuile : cachée avant le staff, montrée après, gardée en consultation une fois l\'année générée', !etat(true, false, false) && etat(true, true, false) && etat(true, false, true) && !etat(false, true, false));
  V('connexion, démarrage et copie rapide lisent la même règle', (lire('gas/equipe.gs').match(/_saisieOuverteMar_\(\)/g) || []).length === 3 && /acces\.indisposOuverte = _saisieOuverteMar_\(\)/.test(lire('gas/miroir.gs')));
  V('« Le staff est terminé » rafraîchit la copie rapide', /staffTermine:\s+\['indispos', 'acces'\]/.test(lire('gas/miroir.gs')));
  const IND_P = lire('indispos.html');
  const d2 = new JSDOM('<body><div class="container"><div class="legend" id="legend"></div><button id="saveBtn"></button></div></body>', { runScripts: 'outside-only' });
  d2.window.eval("let ECRAN_FIGE=false, ECRAN_MOTIF='', VERDICT_ATTENDU=false, vacConfig=null, FIN_SAISIE_MIROIR=null; function libelleFinSaisie(){return 'x';}" + brut(IND_P, 'verrouillerEcran') + "; verrouillerEcran(2028,'avant'); window.m=ECRAN_MOTIF; window.f=ECRAN_FIGE;");
  V('écran ouvert avant le staff : verrouillé, et il dit pourquoi', d2.window.f && d2.window.m === 'avant' && /ouvrira après le staff vacances/.test(d2.window.document.body.textContent) && d2.window.document.getElementById('saveBtn').disabled);
  V('une réponse d\'avant la mise à jour (champ absent) ne verrouille rien', /else if \(vacConfig\.staffVacancesFait === false\) verrouillerEcran/.test(IND_P));
  console.log(`\nbanc_solveur_controles : ${ok} ✓, ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
