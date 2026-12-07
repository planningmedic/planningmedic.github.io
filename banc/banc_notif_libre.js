/* ═══ BANC — NOTIFICATION LIBRE DEPUIS LA PAGE MAINTENANCE (07/12/2026) ═══
   Demande du responsable : après une retouche faite à la main dans le classeur,
   prévenir les MAR concernés comme le ferait l'appli (bannière, chiffre sur
   l'icône, message dans la cloche).
   Ce banc exécute le VRAI code :
     N1. le serveur (_act_envoyerNotif, equipe.gs) avec le VRAI notifierPush_ et la
         VRAIE inscription dans la cloche (miroir.gs) : porte maintenance, contrôles
         du titre, du message, de la page et des destinataires, une ligne de cloche
         par MAR (ou une seule « à tous »), bannière / cloche seule / relais en panne ;
     N2. la trace centrale (gardes.gs) : destinataires et titre, jamais le message ;
     N3. la page (maintenance.html) cliquée : liste, aperçu, deux appuis, payload,
         résultat par MAR.
   CONTRE-ÉPREUVES : une page hors liste n'est jamais envoyée ; le code comité est
   refusé ; un MAR inactif est refusé. */
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { Classeur, extraireFonction } = require('./stubs');

let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const G = f => path.join(__dirname, '..', 'gas', f);
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => t, _t: t, getContent: () => t }) };

/* ── Le serveur : les vraies fonctions sur un classeur simulé ── */
function monter(opts) {
  opts = opts || {};
  const cl = new Classeur();
  const fetchs = [];
  const MED = [
    ['ID', 'NOM', 'INITIALES', 'ACTIF'],
    ['MAR01', 'Dr Un', 'M1', 'O'],
    ['MAR02', 'Dr Deux', 'M2', 'O'],
    ['MAR03', 'Dr Trois', 'M3', 'O'],
    ['MAR09', 'Dr Parti', 'M9', 'N'],
  ];
  const abonnes = opts.abonnes || { MAR01: true };
  const ctx = vm.createContext({
    console, JSON, Date, Number, String, Object, Array, Math, Error, isNaN,
    ContentService, Logger: { log: () => {} },
    _deny: () => JSON.stringify({ success: false, error: 'Accès refusé' }),
    _error: m => JSON.stringify({ success: false, error: m }),
    _droitMaintenance_: u => !!u && u.role === 'mar' && u.id === 'MOI',
    _medecinsRows_: () => MED,
    COL_MED: { ID: 0, NOM: 1, INITIALES: 2, ACTIF: 3 },
    SpreadsheetApp: { getActiveSpreadsheet: () => cl },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'JETON-BANC' }) },
    UrlFetchApp: { fetch: (url, o) => {
      const c = JSON.parse(o.payload); fetchs.push(c);
      if (opts.relaisKo) throw new Error('relais injoignable');
      const vise = c.cible && c.cible.id ? (abonnes[c.cible.id] ? 1 : 0) : Object.keys(abonnes).length;
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ success: true, envoyees: vise, abonnes: vise }) };
    } },
    _miroirNoterPoussee_: () => {}, getActiveYear: () => 2026, MIROIR_URL: 'https://miroir.test',
  });
  const srcMiroir = lire('gas/miroir.gs'), srcEquipe = lire('gas/equipe.gs');
  ['NOTIF_JOURNAL_ONGLET', 'NOTIF_JOURNAL_JOURS'].forEach(n => vm.runInContext(srcMiroir.match(new RegExp('const ' + n + '\\s*=\\s*[^;]+;'))[0], ctx));
  ['NOTIF_LIBRE_PAGES', 'NOTIF_LIBRE_TITRE_MAX'].forEach(n => vm.runInContext(srcEquipe.match(new RegExp('const ' + n + '\\s*=[\\s\\S]*?;\\n'))[0], ctx));
  ['_notifJournalNoter_', 'notifierPush_'].forEach(n => vm.runInContext(extraireFonction(G('miroir.gs'), n), ctx));
  vm.runInContext(extraireFonction(G('equipe.gs'), '_act_envoyerNotif'), ctx);
  const appel = (user, payload) => JSON.parse(ctx._act_envoyerNotif({ user, payload }));
  const cloche = () => { const sh = cl.getSheetByName('NOTIFS_JOURNAL'); return sh ? sh.getDataRange().getValues().slice(1) : []; };
  return { appel, fetchs, cloche };
}
const MOI = { role: 'mar', id: 'MOI' }, COMITE = { role: 'admin' }, AUTRE = { role: 'mar', id: 'MAR02' };
const BASE = { titre: 'Échange de gardes', corps: 'Votre garde du lundi 8 mars passe au Dr Deux.', page: 'gardes' };

console.log('\n═══ N1. Le serveur : porte, contrôles, envoi ═══');
{
  const b = monter();
  V('le code comité est refusé', b.appel(COMITE, Object.assign({ ids: ['MAR01'] }, BASE)).error === 'Accès refusé');
  V('un MAR sans la clé maintenance est refusé', b.appel(AUTRE, Object.assign({ ids: ['MAR01'] }, BASE)).error === 'Accès refusé');
  V('rien n\'est parti ni noté après ces refus', b.fetchs.length === 0 && b.cloche().length === 0);
  V('titre vide refusé', /Titre obligatoire/.test(b.appel(MOI, { ids: ['MAR01'], titre: ' ', corps: 'x', page: 'accueil' }).error));
  V('titre de 41 caractères refusé', /40 caractères/.test(b.appel(MOI, { ids: ['MAR01'], titre: 'x'.repeat(41), corps: 'x', page: 'accueil' }).error));
  V('message de 301 caractères refusé', /300 caractères/.test(b.appel(MOI, { ids: ['MAR01'], titre: 't', corps: 'x'.repeat(301), page: 'accueil' }).error));
  V('contre-épreuve : une page hors liste (adresse libre) est refusée', b.appel(MOI, Object.assign({}, BASE, { ids: ['MAR01'], page: 'https://ailleurs.example' })).error === 'Page inconnue');
  V('aucun destinataire refusé', b.appel(MOI, Object.assign({ ids: [] }, BASE)).error === 'Aucun destinataire');
  V('contre-épreuve : un MAR inactif est refusé, rien ne part', /MAR09/.test(b.appel(MOI, Object.assign({ ids: ['MAR01', 'MAR09'] }, BASE)).error) && b.fetchs.length === 0);
  V('un identifiant inconnu est refusé', /XYZ/.test(b.appel(MOI, Object.assign({ ids: ['XYZ'] }, BASE)).error));

  const r = b.appel(MOI, Object.assign({ ids: ['MAR01', 'MAR03', 'MAR01'] }, BASE));
  V('envoi à deux MAR : succès, doublon retiré', r.success === true && JSON.stringify(r.ids) === '["MAR01","MAR03"]', r);
  V('un envoi au relais par MAR, ciblé sur son identifiant', b.fetchs.length === 2 && b.fetchs[0].cible.id === 'MAR01' && b.fetchs[1].cible.id === 'MAR03', b.fetchs.map(f => f.cible));
  V('titre, message et page de « Mes gardes » transmis au relais', b.fetchs[0].titre === BASE.titre && b.fetchs[0].corps === BASE.corps && b.fetchs[0].url === './index.html#mes-gardes', b.fetchs[0]);
  V('le jeton du relais part, jamais dans la réponse', b.fetchs[0].token === 'JETON-BANC' && !/JETON/.test(JSON.stringify(r)));
  const c = b.cloche();
  V('une ligne de cloche par MAR, avec le message entier', c.length === 2 && c[0][1] === 'MAR01' && c[1][1] === 'MAR03' && c[0][3] === BASE.corps, c);
  V('bannière partie chez l\'abonné, cloche seule chez l\'autre', JSON.stringify(r.banniere) === '["MAR01"]' && JSON.stringify(r.cloche) === '["MAR03"]' && r.relaisKo.length === 0, r);

  const t = b.appel(MOI, Object.assign({ tous: true }, BASE, { page: 'accueil' }));
  V('tout le service : un seul envoi au relais, cible MAR', t.success && t.tous && b.fetchs.length === 3 && b.fetchs[2].cible.role === 'mar', b.fetchs[2]);
  V('tout le service : une seule ligne « à tous » dans la cloche', b.cloche().length === 3 && b.cloche()[2][1] === '*' && b.cloche()[2][4] === './index.html');
  V('tout le service : le nombre de bannières parties est rendu', t.envoyees === 1 && t.relais === true, t);
}
{
  const b = monter({ relaisKo: true });
  const r = b.appel(MOI, Object.assign({ ids: ['MAR02'] }, BASE));
  V('relais en panne : le geste réussit, le MAR est signalé « bannière non partie »', r.success === true && JSON.stringify(r.relaisKo) === '["MAR02"]', r);
  V('relais en panne : le message est quand même dans la cloche', b.cloche().length === 1 && b.cloche()[0][1] === 'MAR02');
}

console.log('\n═══ N2. La trace centrale : destinataires et titre, jamais le message ═══');
{
  const src = lire('gas/gardes.gs');
  V('envoyerNotif figure dans la trace centrale', /envoyerNotif: 'notification envoyée'/.test(src));
  const ctx = vm.createContext({ String, Array, Object, JSON });
  vm.runInContext(extraireFonction(G('gardes.gs'), '_traceDetail_'), ctx);
  const d1 = ctx._traceDetail_('envoyerNotif', { ids: ['MAR01', 'MAR03'], titre: 'Échange de gardes', corps: 'TEXTE-SECRET' }, null);
  V('détail : « à MAR01, MAR03 · « titre » »', /à MAR01, MAR03/.test(d1) && /Échange de gardes/.test(d1), d1);
  V('le message n\'est jamais recopié dans la trace', !/TEXTE-SECRET/.test(d1), d1);
  const d2 = ctx._traceDetail_('envoyerNotif', { tous: true, titre: 'Info', corps: 'x' }, null);
  V('détail « à tout le service »', /à tout le service/.test(d2), d2);
  V('routeur : envoyerNotif réservé au rôle maintenance', /"envoyerNotif"\s*:\s*\{ role: 'maintenance'\s*, fn: _act_envoyerNotif \}/.test(lire('gas/Indispos.gs')));
}

/* ═══ N3. La page ═══ */
(async () => {
  const { JSDOM, VirtualConsole } = require('jsdom');
  const HTML = lire('maintenance.html');
  const dodo = ms => new Promise(r => setTimeout(r, ms));
  const MEDS = [
    { id: 'MAR01', nom: 'Dr Un', initiales: 'M1', actif: true },
    { id: 'MAR02', nom: 'Dr Deux', initiales: 'M2', actif: true },
    { id: 'MAR03', nom: 'Dr Trois', initiales: 'M3', actif: true },
    { id: 'MAR04', nom: 'Dr Parti', initiales: 'M4', actif: false },
  ];
  const appels = [], erreurs = [];
  const vc = new VirtualConsole(); vc.on('jsdomError', e => erreurs.push(e.message));
  const servir = c => {
    if (c.action === 'getMedecins') return { success: true, medecins: MEDS, maintenance: true };
    if (c.action === 'envoyerNotif') return c.tous ? { success: true, tous: true, relais: true, envoyees: 2, abonnes: 2 }
      : { success: true, tous: false, ids: c.ids, banniere: [c.ids[0]], cloche: c.ids.slice(1), relaisKo: [] };
    return { success: false, error: 'Action non autorisée pour ce code' };
  };
  const dom = new JSDOM(HTML, { runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true,
    url: 'https://planningmedic.github.io/maintenance.html',
    beforeParse(win) {
      win.fetch = async (u, opt) => {
        if (typeof u === 'string' && u.indexOf('ccam_actes.json') > -1) return { ok: true, status: 206, text: async () => '{}' };
        if (!opt || !opt.body) return { ok: true, json: async () => ({}) };
        const c = JSON.parse(opt.body); appels.push(c); return { ok: true, json: async () => servir(c) };
      };
      try { win.sessionStorage.setItem('pmViewCode', 'MOI'); } catch (e) {}
    } });
  await dodo(250);
  const d = dom.window.document, w = dom.window;
  const taper = (id, v) => { const el = d.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input')); };

  console.log('\n═══ N3. La page Maintenance : carte « Envoyer une notification » ═══');
  V('la carte existe, juste après « Republier le planning »', !!d.getElementById('cNotif') && d.getElementById('cRepub').nextElementSibling.id === 'cNotif');
  const lignes = [...d.querySelectorAll('#ntListe label')];
  V('seuls les MAR actifs sont listés, aucun coché au départ', lignes.length === 3 && lignes.every(l => !l.querySelector('input').checked), lignes.length);
  const btn = d.getElementById('btnNotif');
  V('bouton grisé tant qu\'il manque destinataire, titre ou message', btn.disabled);
  lignes[0].querySelector('input').click(); lignes[2].querySelector('input').click();
  taper('ntTitre', 'Échange de gardes');
  V('toujours grisé sans message', btn.disabled);
  taper('ntMsg', 'Votre garde du lundi 8 mars passe au Dr Trois.');
  V('prêt : 2 MAR, titre et message', !btn.disabled && /2 MAR/.test(d.getElementById('ntNb').textContent), d.getElementById('ntNb').textContent);
  V('l\'aperçu suit la saisie', d.getElementById('ntApT').textContent === 'Échange de gardes' && /8 mars/.test(d.getElementById('ntApM').textContent));
  V('les compteurs de caractères suivent', d.getElementById('ntNbT').textContent === '17/40', d.getElementById('ntNbT').textContent);
  V('le titre et le message sont bornés dans la page (40 / 300)', d.getElementById('ntTitre').maxLength === 40 && d.getElementById('ntMsg').maxLength === 300);
  d.getElementById('ntPage').value = 'vacances';

  btn.click(); await dodo(30);
  V('premier appui : le bouton s\'arme et nomme les destinataires, rien ne part', btn.classList.contains('arm') && /Confirmer : envoyer à M1, M3/.test(btn.textContent) && !appels.some(a => a.action === 'envoyerNotif'), btn.textContent);
  btn.click(); await dodo(120);
  const env = appels.filter(a => a.action === 'envoyerNotif');
  V('second appui : un seul envoi', env.length === 1, env.length);
  V('l\'envoi porte le code, les destinataires, le titre, le message et la page', env[0] && env[0].code === 'MOI' && JSON.stringify(env[0].ids) === '["MAR01","MAR03"]'
    && env[0].titre === 'Échange de gardes' && /8 mars/.test(env[0].corps) && env[0].page === 'vacances' && env[0].tous === undefined, env[0]);
  const res = d.getElementById('ntRes').textContent;
  V('le résultat dit qui a la bannière et qui n\'a que la cloche', /Envoyé à 2 MAR/.test(res) && /Bannière partie : M1/.test(res) && /Cloche seule.*M3/.test(res), res);
  V('le bouton revient prêt', !btn.disabled && btn.textContent === 'Envoyer', btn.textContent);

  d.getElementById('ntTous').click(); await dodo(20);
  V('« Tout le service » : toutes les cases cochées et figées', [...d.querySelectorAll('#ntListe input')].every(c => c.checked && c.disabled) && /tout le service/.test(d.getElementById('ntNb').textContent));
  btn.click(); await dodo(20);
  V('tout le service : la confirmation le dit', /Confirmer : envoyer à tout le service/.test(btn.textContent), btn.textContent);
  btn.click(); await dodo(120);
  const env2 = appels.filter(a => a.action === 'envoyerNotif')[1];
  V('tout le service : l\'envoi porte tous:true, sans liste', env2 && env2.tous === true && env2.ids === undefined, env2);
  V('tout le service : résultat affiché', /Envoyé à tout le service/.test(d.getElementById('ntRes').textContent) && /2 bannières parties/.test(d.getElementById('ntRes').textContent), d.getElementById('ntRes').textContent);
  d.getElementById('ntCertains').click(); await dodo(20);
  V('retour à « Certains MAR » : cases à nouveau libres', [...d.querySelectorAll('#ntListe input')].every(c => !c.disabled));
  V('aucune erreur JavaScript sur la page', erreurs.length === 0, erreurs);

  console.log(`\nbanc_notif_libre : ${ok} ✓ / ${ko} ✗`);
  if (ko) process.exit(1);
})().catch(e => { console.log('  ✗ exception : ' + e.message); process.exit(1); });
