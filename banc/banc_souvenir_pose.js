/* ═══ BANC — LA PAGE SE SOUVIENT DE CE QU'ELLE VIENT D'ÉCRIRE (08/12/2026) ═══
   Le défaut : un MAR pose un jour (temps partiel ou vacances), ferme l'écran,
   le rouvre dans la minute. La copie rapide n'a pas encore suivi : son jour
   n'y est pas. Rien n'est perdu (protection du 07/12), mais l'écran ment
   pendant une à quelques minutes.

   Le remède : la page garde 10 minutes, sur l'appareil, le verdict que le
   serveur vient de lui rendre, et le repose sur la copie tant que celle-ci
   montre encore l'état d'avant. Aucune lecture réseau en plus.

   Ici la VRAIE page indispos.html est pilotée à travers le VRAI relais ; seuls
   le stockage, le réseau et la réponse du serveur à l'enregistrement sont
   simulés. La clé de pose est écrite à la main : c'est la page qu'on juge. */
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const { JSDOM, VirtualConsole } = require('jsdom');
const RACINE = path.join(__dirname, '..');
const lire = function (f) { return fs.readFileSync(path.join(RACINE, f), 'utf8'); };

let ok = 0, ko = 0;
function V(libelle, condition, detail) {
  if (condition) { ok++; console.log('  ✓ ' + libelle); }
  else { ko++; console.log('  ✗ ' + libelle + (detail !== undefined ? ' → ' + JSON.stringify(detail) : '')); }
}

const CODE = 'CODE1', AN = new Date().getFullYear() + 1;
const J = function (jj) { return AN + '-03-' + String(jj).padStart(2, '0'); };
/* Cinq jours ouvrés consécutifs de mars de l'année suivante (du lundi au vendredi). */
const LUNDI = (function () { for (let d = 8; d < 15; d++) if (new Date(J(d) + 'T12:00:00').getDay() === 1) return d; })();
const D1 = J(LUNDI), D2 = J(LUNDI + 1), D3 = J(LUNDI + 2), D4 = J(LUNDI + 3);

function cleDePose(jours, presents) {
  const p = {}; [D1, D2, D3, D4].forEach(function (ds) { p[ds] = 16; });
  return { success: true, year: AN, presents: Object.assign(p, presents || {}), seuils: { alerte: 13, confort: 15 },
    joursFeries: [], fermes: [],
    parMar: { POSEUR: { jours: Object.assign({}, jours || {}), quota: 26, tpFixe: false, quotaVac: 30, joursFixes: [], rea1: [] } } };
}
function stockage(cle) {
  const M = new Map();
  M.set('acces', JSON.stringify({ users: [{ h: crypto.createHash('sha256').update(CODE).digest('hex'),
    id: 'POSEUR', role: 'mar', name: 'DR POSEUR', initials: 'PO', quotite: 90, tpFixe: false }],
    phaseTp: { actif: true, annee: AN, annees: [AN] }, indisposYear: AN, indisposOuverte: true }));
  M.set('pose_tp_' + AN, JSON.stringify(cle));
  return M;
}

/* Ouvre la vraie page. `memoire` = le localStorage de l'appareil (repris d'une ouverture à l'autre). */
async function ouvrir(mode, M, memoire, reponseServeur) {
  const srcW = lire('cloudflare/worker.js').replace('export default', 'globalThis.__W =');
  const wctx = vm.createContext({ console, JSON, Object, String, Number, Array, Math, Set, RegExp, Date, Promise,
    crypto: crypto.webcrypto, TextEncoder, Response, Request, Headers, URL });
  wctx.globalThis = wctx; vm.runInContext(srcW, wctx);
  const KV = { get: async function (k) { return M.has(k) ? M.get(k) : null; }, put: async function (k, v) { M.set(k, v); },
               delete: async function (k) { M.delete(k); }, list: async function () { return { keys: [] }; } };
  const vc = new VirtualConsole(); const erreurs = [];
  vc.on('jsdomError', function (e) { erreurs.push(e.message); });
  const dom = new JSDOM(lire('indispos.html'), { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/indispos.html' + (mode === 'camp' ? '' : '?' + mode + '=1'), pretendToBeVisual: true,
    beforeParse: function (win) {
      win.matchMedia = function () { return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }; };
      win.Element.prototype.scrollIntoView = function () {}; win.HTMLElement.prototype.scrollIntoView = function () {};
      win.scrollTo = function () {}; win.confirm = function () { return true; };
      Object.keys(memoire || {}).forEach(function (k) { win.localStorage.setItem(k, memoire[k]); });
      win.eval(lire('partage/session.js')); win.eval(lire('partage/portail.js'));
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = function () { return true; };
  const appels = [], envoyes = [];
  w.fetch = async function (url, opt) {
    const u = String(url);
    if (u.includes('workers.dev')) {
      appels.push('RELAIS');
      return wctx.__W.fetch(new Request('https://worker' + u.replace(/^https:\/\/[^/]+/, ''), { method: 'POST', body: opt.body }), { KV, PUSH_TOKEN: 'JETON' });
    }
    appels.push('SERVEUR');
    const p = JSON.parse(opt.body || '{}'); envoyes.push(p);
    const rep = ((p.action === 'saveIndispos' && reponseServeur) ? reponseServeur(p) : null) || { success: false, error: 'serveur injoignable (banc)' };
    return { ok: true, json: async function () { return rep; } };
  };
  await new Promise(function (r) { setTimeout(r, 300); });
  let jete = null;
  try { await w.doLogin(CODE, true); } catch (e) { jete = e; }
  await new Promise(function (r) { setTimeout(r, 400); });
  const mem = function () { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
  const souvenir = function () { try { return JSON.parse(w.localStorage.getItem('pmSouvenirPose') || '{}')['POSEUR|' + AN] || {}; } catch (e) { return {}; } };
  return { w, erreurs, jete, appels, envoyes, mem, souvenir,
           etat: function (nom) { return JSON.parse(w.eval('JSON.stringify({ jours: ' + nom + '.jours, presents: ' + nom + '.presents })')); } };
}
const vieillir = function (memoire, minutes) {
  const o = JSON.parse(memoire.pmSouvenirPose);
  Object.keys(o).forEach(function (k) { Object.keys(o[k]).forEach(function (ds) { o[k][ds].t -= minutes * 60000; }); });
  return Object.assign({}, memoire, { pmSouvenirPose: JSON.stringify(o) });
};

(async function () {
  console.log('\n═══ 1. Temps partiel : je pose, je rouvre l\'écran, mon jour est là ═══');
  const avantTP = cleDePose({ [D1]: 'TP' }, { [D1]: 15 });            // la copie rapide : un TP déjà posé le D1
  const serveurTP = function (p) {
    const r = {}; Object.keys(p.indispos).forEach(function (ds) { r[ds] = 'TP'; });   // comme le vrai serveur : un verdict par jour de la photo, jours gardés compris
    return { success: true, resultat: r, quota: { total: 26 }, conserves: [] };
  };
  const a = await ouvrir('tp', stockage(avantTP), {}, serveurTP);
  V('la page s\'ouvre sans erreur', !a.erreurs.length && !a.jete, a.erreurs.slice(0, 2));
  a.w.eval('TPX.pend[' + JSON.stringify(D2) + '] = "TP"; tpxEnregistrer()');
  await new Promise(function (r) { setTimeout(r, 300); });
  V('l\'enregistrement part au serveur avec le nouveau jour', a.envoyes.some(function (p) { return p.action === 'saveIndispos' && p.indispos[D2] === 'TP'; }), a.envoyes);
  V('l\'écran affiche le jour accordé et l\'effectif baisse de 1', a.etat('TPX').jours[D2] === 'TP' && a.etat('TPX').presents[D2] === 15, a.etat('TPX'));
  V('la page retient ce jour sur l\'appareil (avant : rien, après : TP)', JSON.stringify((a.souvenir()[D2] || {}).de) === '[""]' && a.souvenir()[D2].c === 'TP', a.souvenir());
  V('…et rien d\'autre : le jour déjà posé n\'a pas changé', Object.keys(a.souvenir()).length === 1, a.souvenir());
  V('la clé gardée par la page suit : changer d\'année puis revenir ne ramène pas l\'état d\'avant',
    a.w.eval('TPX_CLES[' + AN + '].parMar.POSEUR.jours[' + JSON.stringify(D2) + ']') === 'TP' && a.w.eval('TPX_CLES[' + AN + '].presents[' + JSON.stringify(D2) + ']') === 15);
  const memoire = a.mem();

  const b = await ouvrir('tp', stockage(avantTP), memoire);            // la copie rapide n'a PAS encore suivi
  V('réouverture, copie en retard : le jour posé est affiché', b.etat('TPX').jours[D2] === 'TP', b.etat('TPX').jours);
  V('…l\'effectif du jour compte mon absence (15, pas 16)', b.etat('TPX').presents[D2] === 15, b.etat('TPX').presents);
  V('…le jour déjà posé ne bouge pas', b.etat('TPX').jours[D1] === 'TP' && b.etat('TPX').presents[D1] === 15);
  V('…sans aucune lecture en plus : un seul appel, au relais', b.appels.join('+') === 'RELAIS', b.appels);
  V('…le souvenir reste en place tant que la copie n\'a pas suivi', !!b.souvenir()[D2], b.souvenir());

  const c = await ouvrir('tp', stockage(avantTP), {});
  V('contre-épreuve — sans souvenir, le jour posé n\'apparaît pas (le défaut)', c.etat('TPX').jours[D2] === undefined && c.etat('TPX').presents[D2] === 16, c.etat('TPX'));

  console.log('\n═══ 2. La copie rapide a rattrapé : rien n\'est compté deux fois ═══');
  const apresTP = cleDePose({ [D1]: 'TP', [D2]: 'TP' }, { [D1]: 15, [D2]: 15 });
  const d = await ouvrir('tp', stockage(apresTP), memoire);
  V('le jour est affiché une fois, l\'effectif reste à 15', d.etat('TPX').jours[D2] === 'TP' && d.etat('TPX').presents[D2] === 15, d.etat('TPX'));
  V('le souvenir reste 10 min pour le planning, mais marqué « rattrapé »', (d.souvenir()[D2] || {}).vu === 1, d.souvenir());
  /* …et un jour rattrapé n'est plus jamais reposé : si le comité le retire ensuite, la copie gagne. */
  const d2 = await ouvrir('tp', stockage(avantTP), d.mem());
  V('rattrapé puis retiré par quelqu\'un d\'autre : la copie gagne, le jour ne revient pas', d2.etat('TPX').jours[D2] === undefined && d2.etat('TPX').presents[D2] === 16, d2.etat('TPX'));

  console.log('\n═══ 3. Quelqu\'un a changé le jour depuis : la copie gagne ═══');
  const autre = cleDePose({ [D1]: 'TP', [D2]: 'G' }, { [D1]: 15 });
  const e = await ouvrir('tp', stockage(autre), memoire);
  V('une garde placée entre-temps sur ce jour reste affichée', e.etat('TPX').jours[D2] === 'G' && e.etat('TPX').presents[D2] === 16, e.etat('TPX'));
  V('le souvenir, devenu faux, s\'efface', !e.w.localStorage.getItem('pmSouvenirPose'), e.mem());

  console.log('\n═══ 4. Dix minutes, pas plus ═══');
  const f = await ouvrir('tp', stockage(avantTP), vieillir(memoire, 9));
  V('à 9 minutes : encore appliqué', f.etat('TPX').jours[D2] === 'TP');
  const g = await ouvrir('tp', stockage(avantTP), vieillir(memoire, 11));
  V('à 11 minutes : la copie rapide fait de nouveau seule foi', g.etat('TPX').jours[D2] === undefined && !g.w.localStorage.getItem('pmSouvenirPose'), g.etat('TPX').jours);
  const h = await ouvrir('tp', stockage(avantTP), { pmSouvenirPose: 'illisible{' });
  V('souvenir illisible : la page s\'ouvre quand même', !h.erreurs.length && !h.jete && h.etat('TPX').jours[D1] === 'TP', h.erreurs);

  console.log('\n═══ 5. Un retrait se retient aussi ═══');
  const serveurRetrait = function () { return { success: true, resultat: { [D1]: 'retiré' }, quota: { total: 26 } }; };
  const i = await ouvrir('tp', stockage(avantTP), {}, serveurRetrait);
  i.w.eval('TPX.retire.add(' + JSON.stringify(D1) + '); tpxEnregistrer()');
  await new Promise(function (r) { setTimeout(r, 300); });
  V('le jour retiré disparaît et l\'effectif remonte', i.etat('TPX').jours[D1] === undefined && i.etat('TPX').presents[D1] === 16, i.etat('TPX'));
  const j = await ouvrir('tp', stockage(avantTP), i.mem());
  V('réouverture, copie en retard : le jour retiré ne revient pas, effectif à 16', j.etat('TPX').jours[D1] === undefined && j.etat('TPX').presents[D1] === 16, j.etat('TPX'));

  console.log('\n═══ 6. Vacances : même mémoire, et les autres écrans en profitent ═══');
  const avantV = cleDePose({}, {});
  const serveurVac = function (p) { return { success: true, resultat: Object.assign({}, p.vacances), jours: Object.assign({}, p.vacances), quota: { total: 30 }, conserves: [] }; };
  const k = await ouvrir('vac', stockage(avantV), {}, serveurVac);
  V('l\'écran des vacances s\'ouvre sans erreur', !k.erreurs.length && !k.jete, k.erreurs.slice(0, 2));
  k.w.eval('VCX.pend[' + JSON.stringify(D3) + '] = "V"; VCX.pend[' + JSON.stringify(D4) + '] = "VM"; vcxEnregistrer()');
  await new Promise(function (r) { setTimeout(r, 300); });
  V('journée et demi-journée retenues', (k.souvenir()[D3] || {}).c === 'V' && (k.souvenir()[D4] || {}).c === 'VM', k.souvenir());
  const l = await ouvrir('vac', stockage(avantV), k.mem());
  V('réouverture : la journée est là, l\'effectif baisse de 1', vacEst(l.etat('VCX').jours[D3]) && l.etat('VCX').presents[D3] === 15, l.etat('VCX'));
  V('…la demi-journée est là, l\'effectif ne bouge pas (elle compte présente)', l.etat('VCX').jours[D4] === 'VM' && l.etat('VCX').presents[D4] === 16, l.etat('VCX'));
  const m = await ouvrir('tp', stockage(avantV), k.mem());
  V('l\'écran du temps partiel voit lui aussi ces vacances toutes fraîches', vacEst(m.etat('TPX').jours[D3]) && m.etat('TPX').presents[D3] === 15, m.etat('TPX'));
  function vacEst(c) { return c === 'VAC' || c === 'V'; }

  console.log('\n═══ 7. Deux enregistrements de suite sur le même jour ═══');
  {
    const w = k.w, S = w.SouvenirPose;
    w.localStorage.clear();
    S.noter('POSEUR', AN, { [D1]: { de: '', c: 'TP' } });
    S.noter('POSEUR', AN, { [D1]: { de: 'TP', c: '' } });               // posé puis retiré : retour à l'état de départ
    V('posé puis retiré : plus rien à retenir si la copie en est restée au départ', (function () { const x = cleDePose({}, {}); return S.appliquer(x, 'POSEUR') === 0 && x.parMar.POSEUR.jours[D1] === undefined && x.presents[D1] === 16; })());
    w.localStorage.clear();
    S.noter('POSEUR', AN, { [D1]: { de: '', c: 'TP' } });
    S.noter('POSEUR', AN, { [D1]: { de: 'TP', c: '' } });
    const x2 = cleDePose({ [D1]: 'TP' }, { [D1]: 15 });                 // la copie a suivi le 1er geste, pas le 2e
    V('…et si la copie a suivi le premier geste seulement, le retrait s\'applique (effectif 16)', S.appliquer(x2, 'POSEUR') === 1 && x2.parMar.POSEUR.jours[D1] === undefined && x2.presents[D1] === 16, x2);
    w.localStorage.clear();
    S.noter('POSEUR', AN, { [D1]: { de: '', c: 'V' } });
    S.noter('POSEUR', AN, { [D1]: { de: 'V', c: 'VM' } });              // journée devenue demi-journée
    const x3 = cleDePose({}, {}), x4 = cleDePose({ [D1]: 'VAC' }, { [D1]: 15 });
    V('journée puis demi-journée, copie au départ : demi-journée, effectif 16', S.appliquer(x3, 'POSEUR') === 1 && x3.parMar.POSEUR.jours[D1] === 'VM' && x3.presents[D1] === 16, x3);
    S.noter('POSEUR', AN, { [D1]: { de: 'V', c: 'VM' } });
    V('…copie restée à la journée (écrite VAC) : demi-journée, effectif remonté à 16', S.appliquer(x4, 'POSEUR') === 1 && x4.parMar.POSEUR.jours[D1] === 'VM' && x4.presents[D1] === 16, x4);
    const x5 = cleDePose({}, {});
    S.appliquer(x5, 'POSEUR'); const n2 = S.appliquer(x5, 'POSEUR');
    V('une même clé ne se corrige qu\'une fois', n2 === 0 && x5.presents[D1] === 16, x5);
    w.localStorage.clear();
    S.noter('POSEUR', AN, { [D1]: { de: '', c: 'TP' } });
    const x6 = cleDePose({}, {}); x6.parMar.AUTRE = { jours: {} };
    V('le souvenir d\'un médecin ne touche pas un autre', S.appliquer(x6, 'AUTRE') === 0 && x6.presents[D1] === 16);
    const x7 = cleDePose({}, {}); x7.year = AN + 1;
    V('…ni une autre année', S.appliquer(x7, 'POSEUR') === 0 && x7.parMar.POSEUR.jours[D1] === undefined);
  }

  console.log('\n═══ 7 bis. (v2.26.11) Une récup déplacée se retient aussi ═══');
  {
    const SAM = J(LUNDI - 2);                                              // le samedi travaillé
    const cleR = function (jourR, cedes) {
      const c = cleDePose({ [jourR]: 'R' }, {});
      c.cedes = Object.assign({}, cedes); c.parMar.POSEUR.recups = { [jourR]: { samedi: SAM } };
      return c;
    };
    /* La copie rapide : ma récup le D1, comptée « présente » (cedes 1) — l'écran des récups lit 16 − 1 = 15 ce jour-là. */
    const avantR = cleR(D1, { [D1]: 1 });
    const serveurR = function () { return { success: true, date: D3, samedi: SAM }; };
    const o = await ouvrir('recup', stockage(avantR), {}, function () { return null; });
    V('l\'écran des récups s\'ouvre sans erreur', !o.erreurs.length && !o.jete, o.erreurs.slice(0, 2));
    o.w.fetch = (function (f) { return async function (url, opt) {
      if (String(url).includes('workers.dev')) return f(url, opt);
      o.envoyes.push(JSON.parse(opt.body)); return { ok: true, json: async function () { return serveurR(); } }; }; })(o.w.fetch);
    o.w.eval('RCX.cur = ' + JSON.stringify(D1) + '; RCX.choisi = ' + JSON.stringify(D3) + '; rcxEnregistrer()');
    await new Promise(function (r) { setTimeout(r, 300); });
    const etatR = function (x) { return JSON.parse(x.w.eval('JSON.stringify({ jours: RCX.jours, recups: RCX.recups, raw: RCX.raw })')); };
    V('le déplacement part au serveur', o.envoyes.some(function (p) { return p.action === 'deplacerRecup' && p.avant === D1 && p.date === D3; }), o.envoyes);
    V('l\'écran montre la récup à sa nouvelle date', etatR(o).jours[D3] === 'R' && etatR(o).jours[D1] === undefined, etatR(o).jours);
    const p = await ouvrir('recup', stockage(avantR), o.mem());
    V('réouverture, copie en retard : la récup est à sa nouvelle date', etatR(p).jours[D3] === 'R' && etatR(p).jours[D1] === undefined, etatR(p).jours);
    V('…avec son samedi', (etatR(p).recups[D3] || {}).samedi === SAM && etatR(p).recups[D1] === undefined, etatR(p).recups);
    V('…et le compte des présents suit : +1 sur l\'ancien jour, −1 sur le nouveau', etatR(p).raw[D1] === 16 && etatR(p).raw[D3] === 15, etatR(p).raw);
    V('…identique à ce que l\'écran affichait juste après l\'enregistrement', etatR(p).raw[D1] === etatR(o).raw[D1] && etatR(p).raw[D3] === etatR(o).raw[D3], [etatR(o).raw, etatR(p).raw]);
    const q = await ouvrir('recup', stockage(avantR), {});
    V('contre-épreuve — sans souvenir : la récup est encore à l\'ancienne date (le défaut)', etatR(q).jours[D1] === 'R' && etatR(q).jours[D3] === undefined);
    const apresR = cleR(D3, { [D3]: 1 });
    const r2 = await ouvrir('recup', stockage(apresR), o.mem());
    V('copie rattrapée : rien n\'est compté deux fois', etatR(r2).jours[D3] === 'R' && etatR(r2).raw[D3] === 15 && etatR(r2).raw[D1] === 16, etatR(r2));
    const v = await ouvrir('vac', stockage(avantR), o.mem());
    V('l\'écran des vacances voit la récup à sa nouvelle date (jour pris) et l\'ancien jour libre', v.etat('VCX').jours[D3] === 'R' && v.etat('VCX').jours[D1] === undefined, v.etat('VCX').jours);
    V('…l\'effectif affiché à la pose ne bouge pas (les récups y comptent présentes)', v.etat('VCX').presents[D1] === 16 && v.etat('VCX').presents[D3] === 16, v.etat('VCX').presents);
  }

  console.log('\n═══ 7 ter. (v2.26.11) L\'accueil : « Mes congés » n\'attend pas la republication du planning ═══');
  {
    const w = k.w, S = w.SouvenirPose, idx0 = lire('index.html');
    const planning = { months: [{ days: [{ date: D1 }, { date: D2 }, { date: D3 }, { date: D4 }],
      doctors: [{ id: 'POSEUR', days: [{ status: 'TP' }, { status: '' }, { status: 'V' }, { status: 'G' }] }, { id: 'AUTRE', days: [{}, {}, {}, {}] }] }] };
    const src = function (nom) { const i = idx0.indexOf('function ' + nom + '('); let n = 0, j = idx0.indexOf('{', i); for (let x = j; x < idx0.length; x++) { if (idx0[x] === '{') n++; else if (idx0[x] === '}') { n--; if (!n) return idx0.slice(i, x + 1); } } };
    w.__plan = planning;
    w.eval('var MY_ID = "POSEUR"; var CONGE_CODE_TO_CAT = { A:"vac", V:"vac", F:"form", TP:"tp", R:"recup", CL:"cl" }; function _planDejaLa(){ return window.__plan; }\n'
      + src('_souvenirVivants') + '\n' + src('_extractMyConges') + '\n' + src('_recapStatuts'));
    const recap = function () { return JSON.parse(w.eval('JSON.stringify(_recapStatuts(' + AN + ').S)')); };
    const conges = function () { return JSON.parse(w.eval('JSON.stringify(_extractMyConges(window.__plan, "2000-01-01"))')); };
    w.localStorage.clear();
    V('sans souvenir : le récapitulatif lit le planning tel quel', JSON.stringify(recap()) === JSON.stringify({ [D1]: 'TP', [D3]: 'V', [D4]: 'G' }), recap());
    S.noter('POSEUR', AN, { [D2]: { de: '', c: 'V' }, [D1]: { de: 'TP', c: '' } });       // une journée posée, un TP retiré
    V('jour posé à l\'instant : il est au récapitulatif', recap()[D2] === 'V', recap());
    V('jour retiré à l\'instant : il n\'y est plus', recap()[D1] === undefined, recap());
    V('les autres jours ne bougent pas', recap()[D3] === 'V' && recap()[D4] === 'G', recap());
    V('« prochain congé » de la tuile suit aussi', conges().some(function (x) { return x.date === D2 && x.cat === 'vac'; }) && !conges().some(function (x) { return x.date === D1; }), conges());
    S.noter('POSEUR', AN, { [D4]: { de: '', c: 'V' } });                                  // le planning dit autre chose (garde) sur ce jour
    V('le planning dit autre chose que l\'état d\'avant : il gagne', recap()[D4] === 'G', recap());
    S.noter('POSEUR', AN, { [D2]: { de: 'V', c: 'TPA' } });
    w.localStorage.clear(); S.noter('POSEUR', AN, { [D2]: { de: '', c: 'TPA' } });
    V('une demande de TP en attente n\'est pas au planning : rien n\'est ajouté', recap()[D2] === undefined, recap());
    w.localStorage.clear(); S.noter('POSEUR', AN, { [D2]: { de: '', c: 'V' } });
    const cleRattrapee = cleDePose({ [D2]: 'VAC' }, { [D2]: 15 });
    S.appliquer(cleRattrapee, 'POSEUR');                                                  // la clé de pose a rattrapé…
    V('clé de pose rattrapée, planning pas encore republié : le jour reste au récapitulatif', recap()[D2] === 'V', recap());
    const o = JSON.parse(w.localStorage.getItem('pmSouvenirPose')); Object.keys(o).forEach(function (kk) { Object.keys(o[kk]).forEach(function (ds) { o[kk][ds].t -= 11 * 60000; }); });
    w.localStorage.setItem('pmSouvenirPose', JSON.stringify(o));
    V('au bout de 10 minutes : le planning fait de nouveau seul foi', recap()[D2] === undefined, recap());
    V('lire le souvenir ne l\'efface pas (lecture seule)', !!w.localStorage.getItem('pmSouvenirPose'));
  }

  console.log('\n═══ 7 quater. (v2.26.12) L\'écran de CAMPAGNE des indispos ═══');
  {
    const stockCamp = function (jours) { const M = stockage(cleDePose({}, {})); M.set('indispos_' + AN, JSON.stringify({ success: true, parMar: { POSEUR: Object.assign({}, jours) }, annee: AN })); return M; };
    const etatC = function (x) { return JSON.parse(x.w.eval('JSON.stringify(indispos)')); };
    const pret = function (x) { x.w.eval('VERDICT_ATTENDU = false; if (typeof ECRAN_FIGE !== "undefined") ECRAN_FIGE = false;'); };
    /* Le serveur simulé applique la vraie règle : jours envoyés + jours en base inconnus de l'écran. */
    const base = {};
    const serveurC = function (p) {
      const sait = {}; (p.connus || []).forEach(function (d) { sait[d] = 1; });
      const fin = {}, conserves = [];
      Object.keys(base).forEach(function (d) { if (p.indispos[d] === undefined && !sait[d]) { fin[d] = base[d]; conserves.push(d); } });
      Object.keys(p.indispos).forEach(function (d) { fin[d] = p.indispos[d]; });
      Object.keys(base).forEach(function (d) { delete base[d]; }); Object.assign(base, fin);
      return { success: true, indispos: Object.assign({}, fin), conserves: conserves, refuses: [] };
    };
    const c1 = await ouvrir('camp', stockCamp({}), {}, serveurC);
    V('l\'écran de campagne s\'ouvre sans erreur', !c1.erreurs.length && !c1.jete, c1.erreurs.slice(0, 2));
    pret(c1);
    c1.w.eval('indispos[' + JSON.stringify(D1) + '] = "INDISPO"; indispos[' + JSON.stringify(D2) + '] = "SOUHAIT"; hasChanges = true; saveIndispos()');
    await new Promise(function (r) { setTimeout(r, 400); });
    const env1 = c1.envoyes.filter(function (p) { return p.action === 'saveIndispos'; })[0];
    V('l\'enregistrement envoie la photo ET les jours connus (aucun à l\'ouverture)', env1 && Array.isArray(env1.connus) && env1.connus.length === 0 && env1.indispos[D1] === 'INDISPO', env1);
    V('la page retient les deux jours, dans un rangement à part des poses', JSON.stringify(Object.keys(JSON.parse(c1.w.localStorage.getItem('pmSouvenirPose')))) === JSON.stringify(['camp:POSEUR|' + AN]), c1.mem());

    const c2 = await ouvrir('camp', stockCamp({}), c1.mem(), serveurC);       // copie rapide en retard : elle ne montre rien
    V('réouverture, copie en retard : les deux jours saisis sont affichés', etatC(c2)[D1] === 'INDISPO' && etatC(c2)[D2] === 'SOUHAIT', etatC(c2));
    V('…sans aucune lecture en plus pour les jours (un appel au relais)', c2.appels.filter(function (a) { return a === 'RELAIS'; }).length === 1, c2.appels);
    pret(c2);
    c2.w.eval('indispos[' + JSON.stringify(D3) + '] = "INDISPO"; hasChanges = true; saveIndispos()');
    await new Promise(function (r) { setTimeout(r, 400); });
    const env2 = c2.envoyes.filter(function (p) { return p.action === 'saveIndispos'; })[0];
    V('3e jour ajouté : la photo porte les 3, et l\'écran dit connaître les 2 premiers', Object.keys(env2.indispos).length === 3 && env2.connus.length === 2, env2);
    V('en base : les 3 jours', Object.keys(base).length === 3, base);

    /* Le cas du défaut : téléphone SANS souvenir (autre appareil), copie en retard. */
    const c3 = await ouvrir('camp', stockCamp({}), {}, serveurC);
    V('autre appareil, copie en retard : l\'écran ne montre rien (attendu)', Object.keys(etatC(c3)).length === 0, etatC(c3));
    pret(c3);
    c3.w.eval('indispos[' + JSON.stringify(D4) + '] = "INDISPO"; hasChanges = true; saveIndispos()');
    await new Promise(function (r) { setTimeout(r, 400); });
    V('il ajoute un jour : RIEN n\'est effacé en base (4 jours)', Object.keys(base).length === 4, base);
    V('…l\'écran se recale sur l\'état réel : les 4 jours apparaissent', Object.keys(etatC(c3)).length === 4 && etatC(c3)[D1] === 'INDISPO', etatC(c3));
    V('…et le message dit que 3 jours ont été conservés', /3 jours déjà enregistrés conservés/.test(c3.w.document.body.textContent), (c3.w.document.getElementById('toast') || {}).textContent);
    /* Un retrait voulu reste un retrait. */
    c3.w.eval('delete indispos[' + JSON.stringify(D1) + ']; hasChanges = true; saveIndispos()');
    await new Promise(function (r) { setTimeout(r, 400); });
    V('retirer un jour affiché : il est bien retiré en base', base[D1] === undefined && Object.keys(base).length === 3, base);
    const c4 = await ouvrir('camp', stockCamp({ [D1]: 'INDISPO', [D2]: 'SOUHAIT', [D3]: 'INDISPO', [D4]: 'INDISPO' }), c3.mem(), serveurC);   // copie encore à l'état d'avant le retrait
    V('réouverture, copie encore à l\'état d\'avant : le jour retiré ne revient pas', etatC(c4)[D1] === undefined && Object.keys(etatC(c4)).length === 3, etatC(c4));
    const t1 = await ouvrir('tp', stockage(cleDePose({}, {})), c3.mem());
    V('les saisies de campagne ne débordent pas sur l\'écran du temps partiel', Object.keys(t1.etat('TPX').jours).length === 0, t1.etat('TPX').jours);
    /* Serveur pas encore mis à jour : il ne rend que « réussi ». */
    const c5 = await ouvrir('camp', stockCamp({}), {}, function () { return { success: true }; });
    pret(c5);
    c5.w.eval('indispos[' + JSON.stringify(D1) + '] = "INDISPO"; hasChanges = true; saveIndispos()');
    await new Promise(function (r) { setTimeout(r, 400); });
    V('serveur d\'avant (réponse sans détail) : l\'écran garde sa saisie, sans erreur', !c5.erreurs.length && etatC(c5)[D1] === 'INDISPO', [c5.erreurs, etatC(c5)]);
  }

  console.log('\n═══ 8. L\'accueil et l\'écran des récups lisent la même mémoire ═══');
  const idx = lire('index.html'), ind = lire('indispos.html');
  V('accueil : la pastille « X j à poser » passe par le souvenir, sans appel réseau de plus',
    /POSE_CLES\[yK\] = k; \}\);\s*\/\*[^*]*\*\/\s*if \(m\.identite && window\.SouvenirPose\) Object\.keys\(POSE_CLES\)\.forEach\(function \(yK\) \{ SouvenirPose\.appliquer\(POSE_CLES\[yK\], m\.identite\.id\); \}\);/.test(idx));
  V('les trois écrans de pose (TP, vacances, récups) l\'appliquent à l\'ouverture', (ind.match(/SouvenirPose\.appliquer\(k, identite\.id\)/g) || []).length === 3);
  V('les quatre enregistrements (TP, vacances, récup, campagne) le notent', (ind.match(/SouvenirPose\.noter\(currentUser && currentUser\.id/g) || []).length === 4);
  const anc2 = require('child_process').execSync('git show fe92039:index.html', { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 26 });
  V('contre-épreuve — version d\'avant (v2.26.10) : l\'accueil lisait le planning sans le souvenir', !/_souvenirVivants/.test(anc2) && /_souvenirVivants/.test(idx));
  const anc = require('child_process').execSync('git show cfa5969:partage/portail.js', { cwd: RACINE, encoding: 'utf8' });
  V('contre-épreuve — version d\'avant (v2.26.8) : aucun souvenir', !/SouvenirPose/.test(anc) && /SouvenirPose/.test(lire('partage/portail.js')));

  console.log('\n' + ok + ' OK · ' + ko + ' en échec');
  process.exit(ko ? 1 : 0);
})();
