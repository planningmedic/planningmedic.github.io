/* ═══ BANC — LE CODE DU COMITÉ N'OUVRE QUE LA PAGE DU COMITÉ (29/11/2026) ════
   Décision du responsable : « Le code du comité ne devrait pouvoir servir que
   sur admin. Il devrait être refusé sur le portail. » Avant, ce code ouvrait
   l'accueil, qui lui proposait « Mes vacances » et la bourse aux gardes — deux
   écrans qui n'ont de sens que pour un médecin.

   Refusé : l'accueil, le planning, les indisponibilités, la pose des vacances,
   la pose du temps partiel, les consultations.
   Gardé : la page du comité, le staff vacances, le planning des absences.

   Ici : les VRAIES pages, le VRAI relais (cloudflare/worker.js), un serveur
   simulé. Chaque page est ouverte trois fois : code du comité reconnu par le
   relais, code du comité reconnu par le serveur seul (relais muet), code d'un
   MAR (qui doit toujours entrer).                                           */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), vm = require('vm'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 260) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const CODE_COMITE = 'CODECOMITE1', CODE_MAR = 'MARCODE77';

(async () => {
  const src = lire('cloudflare/worker.js').replace('export default', 'globalThis.__W =');
  const wctx = vm.createContext({ globalThis: {}, console, crypto, TextEncoder, Response, Request, URL, JSON, Date, Math, Object, Array, String, Number, Set, Promise });
  wctx.globalThis = wctx; vm.runInContext(src, wctx);
  const WK = wctx.__W, M = new Map();
  const KV = { get: async k => (M.has(k) ? M.get(k) : null), put: async (k, v) => { M.set(k, v); }, delete: async k => { M.delete(k); },
    list: async ({ prefix, limit }) => ({ keys: [...M.keys()].filter(k => k.startsWith(prefix)).slice(0, limit || 1000).map(name => ({ name })) }) };
  const sha = async t => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const Y = new Date().getFullYear();
  M.set('acces', JSON.stringify({ indisposYear: Y, indisposOuverte: true, users: [
    { h: await sha(CODE_COMITE), role: 'admin', id: 'ADMIN' },
    { h: await sha(CODE_MAR), role: 'mar', id: 'ALPHA', name: 'ALPHA', initials: 'AL', prenom: 'Test' }] }));
  M.set('annees', JSON.stringify({ success: true, active: Y, annees: [{ annee: Y, statut: 'ACTIF' }] }));
  M.set('planning_' + Y, JSON.stringify({ months: [], equiteInitiale: {} }));
  M.set('indispos_' + Y, JSON.stringify({ parMar: { ALPHA: [] } }));
  const env = { KV, PUSH_TOKEN: 'JETON' };

  /* relais : 'vrai' = le Worker répond ; 'muet' = il échoue, le serveur juge. */
  async function ouvrir(page, code, relais) {
    const fichier = page.split('?')[0];
    const vc = new VirtualConsole(); const erreurs = [];
    vc.on('jsdomError', e => erreurs.push(e.message));
    const appels = [];
    const dom = new JSDOM(lire(fichier), { runScripts: 'dangerously', virtualConsole: vc,
      url: 'https://planningmedic.github.io/' + page, pretendToBeVisual: true,
      beforeParse(win) {
        win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
        win.Element.prototype.scrollIntoView = function () {};
        win.scrollTo = () => {};
        win.eval(lire('partage/session.js'));
        win.eval(lire('partage/portail.js'));
        try { win.eval(lire('partage/rendu_equite.js')); } catch (e) {}
        if (!win.navigator.sendBeacon) win.navigator.sendBeacon = () => true;
        try { win.sessionStorage.setItem('pmViewCode', code); } catch (e) {}
        win.fetch = async (url, opt) => {
          const u = String(url);
          if (u.includes('workers.dev')) {
            appels.push('relais');
            if (relais === 'muet') return { ok: false, status: 503, json: async () => ({ success: false }) };
            return WK.fetch(new Request('https://worker' + u.replace(/^https:\/\/[^/]+/, ''), { method: 'POST', body: opt.body }), env);
          }
          let corps = {}; try { corps = JSON.parse((opt && opt.body) || '{}'); } catch (e) {}
          appels.push('serveur:' + corps.action);
          const comite = String(corps.code || '').toUpperCase() === CODE_COMITE;
          if (corps.action === 'login')
            return { ok: true, json: async () => (comite ? { success: true, role: 'admin', id: 'ADMIN', year: Y }
              : { success: true, role: 'mar', id: 'ALPHA', name: 'ALPHA', initials: 'AL', year: Y, indisposYear: Y }) };
          if (corps.action === 'getConsultAbsences')
            return { ok: true, json: async () => (comite ? { success: true, role: 'admin', motifs: true, jours: [], semaines: [] }
              : { success: true, role: 'mar', moi: 'ALPHA', initials: 'AL', motifs: true, jours: [], semaines: [] }) };
          return { ok: true, json: async () => ({ success: false, error: 'non prévu au banc' }) };
        };
      } });
    await dodo(700);
    const w = dom.window, D = w.document;
    const style = id => { const e = D.getElementById(id); return e ? e.style.display : '(absent)'; };
    const ecran = fichier === 'indispos.html' ? 'loginScreen' : fichier === 'absences.html' ? 'authOverlay' : 'viewAuthOverlay';
    const zone = D.getElementById(fichier === 'indispos.html' ? 'loginError' : fichier === 'absences.html' ? 'authErr' : 'viewAuthErr');
    let session = ''; try { session = w.sessionStorage.getItem('pmViewCode') || ''; } catch (e) {}
    return { w, D, erreurs, appels, session, zone,
      ecranDeCode: style(ecran) !== 'none',
      message: zone ? zone.textContent : '', messageVisible: zone ? zone.style.display === 'block' : false,
      lien: zone ? !!zone.querySelector('a[href="admin.html"]') : false };
  }

  const PAGES = [
    ['index.html', "l'accueil"], ['planning.html', 'le planning'], ['indispos.html', 'les indisponibilités'],
    ['indispos.html?vac=1', 'la pose des vacances'], ['indispos.html?tp=1', 'la pose du temps partiel'],
    ['absences.html', 'les consultations'],
  ];

  for (const [page, nom] of PAGES) {
    console.log('\n═══ CC. ' + nom + ' (' + page + ') ═══');
    const modes = page === 'absences.html' ? ['vrai'] : ['vrai', 'muet'];   // les consultations ne lisent que le serveur
    for (const relais of modes) {
      const p = await ouvrir(page, CODE_COMITE, relais);
      const par = page === 'absences.html' ? 'le serveur' : relais === 'vrai' ? 'la copie rapide' : 'le serveur (relais muet)';
      V('code du comité, reconnu par ' + par + ' : l\'écran de code revient', p.ecranDeCode, p.appels);
      V('  … le motif est affiché et y reste', p.messageVisible && /Ce code ouvre la page du comité, pas le portail/.test(p.message), p.message);
      V('  … avec le lien vers la page du comité', p.lien);
      V('  … la session du portail est effacée', p.session === '', p.session);
      V('  … sans erreur de page', p.erreurs.length === 0, p.erreurs.slice(0, 2));
      if (page === 'index.html') {
        V('  … le portail n\'est pas affiché', p.D.getElementById('portal').style.display === 'none');
        if (relais === 'vrai') V('  … rien n\'est inscrit au registre des connexions (aucun appel au serveur)', !p.appels.some(a => /^serveur:/.test(a)), p.appels);
      }
      if (page.indexOf('indispos.html') === 0) V('  … aucun écran de saisie n\'est monté',
        ['app', 'tpApp', 'vacApp'].every(id => { const e = p.D.getElementById(id); return !e || e.style.display === 'none' || e.style.display === ''; }),
        ['app', 'tpApp', 'vacApp'].map(id => (p.D.getElementById(id) || { style: {} }).style.display));
    }
    const m = await ouvrir(page, CODE_MAR, 'vrai');
    V('code d\'un MAR : il entre comme avant (pas de motif, session gardée)',
      !/page du comité/.test(m.message) && m.session === CODE_MAR, { message: m.message, session: m.session });
  }

  console.log('\n═══ CC7. Le code du comité tapé à la main, puis un autre essai ═══');
  {
    const p = await ouvrir('index.html', '', 'vrai');
    p.D.getElementById('viewAuthInput').value = CODE_COMITE;
    await p.w.viewLogin(); await dodo(100);
    V('accueil : refusé au clic, motif et lien affichés', /page du comité/.test(p.zone.textContent) && !!p.zone.querySelector('a[href="admin.html"]') && p.D.getElementById('portal').style.display === 'none', p.zone.textContent);
    V('accueil : le code n\'est pas mémorisé', (p.w.sessionStorage.getItem('pmViewCode') || '') === '');
    await dodo(4300);
    V('accueil : le motif est toujours là après 4 s (il dit où aller)', p.zone.style.display === 'block');
    p.D.getElementById('viewAuthInput').value = CODE_MAR;
    await p.w.viewLogin(); await dodo(200);
    V('accueil : le code d\'un MAR tapé ensuite ouvre le portail', p.D.getElementById('portal').style.display !== 'none' && p.w.sessionStorage.getItem('pmViewCode') === CODE_MAR);
  }
  {
    const p = await ouvrir('indispos.html', '', 'vrai');
    p.D.getElementById('codeInput').value = CODE_COMITE;
    await p.w.doLogin(); await dodo(100);
    V('indisponibilités : refusé au clic, le bouton redevient utilisable', /page du comité/.test(p.zone.textContent) && p.D.getElementById('loginBtn').disabled === false, p.zone.textContent);
    p.D.getElementById('codeInput').value = 'FAUXCODE9';
    p.w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
    await p.w.doLogin(); await dodo(100);
    V('indisponibilités : un mauvais code ensuite retrouve « Code invalide »', /Code invalide/.test(p.zone.textContent) && !/comité/.test(p.zone.textContent), p.zone.textContent);
  }

  console.log('\n═══ CC8. Ce qui reste ouvert au code du comité ═══');
  {
    for (const f of ['admin.html', 'staff.html', 'paie.html'])
      V(f + ' ne refuse pas le code du comité', !/refusComite/.test(lire(f)));
    V('admin.html et staff.html reconnaissent toujours le rôle du comité', /role === 'admin'/.test(lire('admin.html')) && /role==='admin'/.test(lire('staff.html')));
    V('l\'accueil ne propose plus la carte de notifications au code du comité', !/role === 'admin'\) _notifCarteSiPossible/.test(lire('index.html')));
    V('la règle vit à un seul endroit (partage/session.js)', /function refusComite\(identite, zone\)/.test(lire('partage/session.js'))
      && ['index.html', 'planning.html', 'indispos.html', 'absences.html'].every(f => /SessionPortail\.refusComite/.test(lire(f))));
  }

  console.log('\n' + (ko === 0 ? '✅' : '❌') + ' banc_code_comite : ' + ok + ' vérifications, ' + ko + ' échec(s)');
  process.exit(ko === 0 ? 0 : 1);
})();
