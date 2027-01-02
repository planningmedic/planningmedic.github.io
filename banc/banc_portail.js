/* ═══ BANC — partage/portail.js, le socle commun des pages (14/09/2026) ═══
   Le VRAI fichier est exécuté dans une fenêtre simulée (fetch, PERF,
   performance). On vérifie ce que les six copies faisaient chacune de leur
   côté, réuni en une seule fonction — puis que staff.html, première page
   à rejoindre le socle, n'a plus de copie locale. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); }
                         else { ko++; console.log('  ✗ ' + t, d === undefined ? '' : JSON.stringify(d)); } };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'partage', 'portail.js'), 'utf8');

function fenetre(opts) {
  opts = opts || {};
  const appels = [], perf = [];
  const win = { VIEW_CODE: opts.viewCode, PERF: opts.perf ? { appel: (...a) => perf.push(a) } : undefined };
  const ctx = {
    console, JSON, Date, Math, String, Error, Promise, setTimeout, clearTimeout,
    AbortController, performance: { now: () => 42 },
    fetch: (url, o) => {
      appels.push({ url, body: JSON.parse(o.body) });
      if (opts.lent) return new Promise((res, rej) => { o.signal.addEventListener('abort', () => rej(new Error('abandon'))); });
      return Promise.resolve({ status: opts.status || 200, json: async () => opts.reponse || { success: true, data: { x: 1 } } });
    },
  };
  ctx.window = win; win.fetch = ctx.fetch;
  Object.assign(win, ctx);
  vm.createContext(ctx);
  if (opts.avant) vm.runInContext(opts.avant, ctx);
  vm.runInContext(SRC, ctx);
  return { win, appels, perf };
}

(async () => {
  console.log('═══ portail.js — miroirRead unique ═══');
  {
    const f = fenetre({ viewCode: 'CODEPAGE' });
    V('MIROIR_URL est posé par le socle', f.win.MIROIR_URL === 'https://miroir.planningmedic.workers.dev', f.win.MIROIR_URL);
    const r = await f.win.miroirRead(['config_admin', 'indispos_2027'], 'ADMINX');
    V('le code passé en paramètre est celui présenté au relais (staff.html)', f.appels[0].body.code === 'ADMINX', f.appels[0].body);
    V('les clés demandées partent telles quelles', JSON.stringify(f.appels[0].body.keys) === '["config_admin","indispos_2027"]');
    V('l\'adresse appelée est /read du miroir', f.appels[0].url === 'https://miroir.planningmedic.workers.dev/read');
    V('la réponse du relais est rendue telle quelle', r && r.success === true && r.data.x === 1, r);
  }
  {
    const f = fenetre({ viewCode: 'CODEPAGE' });
    await f.win.miroirRead(['planning_2027']);
    V('sans code en paramètre, c\'est le VIEW_CODE de la page (index, planning, indispos…)', f.appels[0].body.code === 'CODEPAGE', f.appels[0].body);
  }
  {
    /* Le cas réel : les pages déclarent `let VIEW_CODE = ''` puis l'assignent au
       login. Un `let` de script n'est PAS window.VIEW_CODE — le socle doit le
       lire par son nom. */
    const f = fenetre({ avant: "let VIEW_CODE = ''; VIEW_CODE = 'LETCODE';" });
    await f.win.miroirRead(['releve_liberal_2026', 'secteurs']);
    V('un VIEW_CODE déclaré par `let` dans la page est bien vu (suivi-liberal, index, planning…)', f.appels[0].body.code === 'LETCODE', f.appels[0].body);
  }
  {
    const f = fenetre({ viewCode: 'C', lent: true, avant: 'window.MIROIR_DELAI = 40;' });
    const t0 = Date.now();
    const r = await f.win.miroirRead(['x']);
    V('le délai se règle PAR PAGE (window.MIROIR_DELAI — admin.html : 10 s)', r === null && Date.now() - t0 < 1000, { r, ms: Date.now() - t0 });
  }
  {
    const f = fenetre({ viewCode: 'C', lent: true });
    const t0 = Date.now();
    const r = await f.win.miroirRead(['x'], null, { delai: 50 });
    V('délai dépassé → null (le repli serveur décide), sans exception', r === null && Date.now() - t0 < 1000, { r, ms: Date.now() - t0 });
  }
  {
    const f = fenetre({ viewCode: 'C', perf: true, reponse: { success: false, error: 'cle refusee' } });
    await f.win.miroirRead(['vacances_admin']);
    V('avec window.PERF, l\'appel est mesuré (index.html)', f.perf.length === 1 && f.perf[0][0] === 'miroir:vacances_admin', f.perf);
    V('…et un échec du relais est noté comme tel', /ECHEC/.test(f.perf[0][4]) && /cle refusee/.test(f.perf[0][4]), f.perf[0]);
  }
  {
    const f = fenetre({ viewCode: 'C' });
    await f.win.miroirRead(['x']);
    V('sans window.PERF, aucune mesure et aucune erreur', f.perf.length === 0 && f.appels.length === 1);
  }
  {
    const f = fenetre({ avant: "window.miroirRead = function () { return 'LOCALE'; }; window.MIROIR_URL = 'https://autre';" });
    V('une copie locale encore présente dans la page garde la main (migration page par page)',
      f.win.miroirRead() === 'LOCALE' && f.win.MIROIR_URL === 'https://autre');
  }

  console.log('\n═══ staff.html a rejoint le socle ═══');
  {
    const page = fs.readFileSync(path.join(__dirname, '..', 'staff.html'), 'utf8');
    V('staff.html charge partage/portail.js', /<script src="partage\/portail\.js"><\/script>/.test(page));
    V('…avant son script principal', page.indexOf('partage/portail.js') < page.indexOf("const API="));
    V('plus de miroirRead locale dans staff.html', !/function miroirRead\(/.test(page));
    V('plus d\'adresse du miroir écrite en dur dans staff.html', !/const MIROIR_URL/.test(page) && !/workers\.dev/.test(page));
    V('staff.html appelle toujours miroirRead (4 lectures)', (page.match(/miroirRead\(/g) || []).length === 4, (page.match(/miroirRead\(/g) || []).length);
  }
  console.log('\n═══ suivi-liberal.html a rejoint le socle ═══');
  {
    const page = fs.readFileSync(path.join(__dirname, '..', 'suivi-liberal.html'), 'utf8');
    V('suivi-liberal.html charge partage/portail.js après session.js', page.indexOf('partage/portail.js') > page.indexOf('partage/session.js') && page.indexOf('partage/portail.js') > 0);
    V('…avant son script principal', page.indexOf('partage/portail.js') < page.indexOf("let VIEW_CODE"));
    V('plus de miroirRead locale ni d\'adresse en dur', !/function miroirRead\(/.test(page) && !/const MIROIR_URL/.test(page) && !/workers\.dev/.test(page));
    V('ses 2 lectures du miroir sont intactes', (page.match(/miroirRead\(/g) || []).length === 2, (page.match(/miroirRead\(/g) || []).length);
  }
  console.log('\n═══ indispos.html a rejoint le socle ═══');
  {
    const page = fs.readFileSync(path.join(__dirname, '..', 'indispos.html'), 'utf8');
    V('indispos.html charge partage/portail.js après session.js', page.indexOf('partage/portail.js') > page.indexOf('partage/session.js') && page.indexOf('partage/portail.js') > 0);
    V('…avant repriseSession (le défaut TDZ du 26/08 devient impossible)', page.indexOf('partage/portail.js') < page.indexOf('async function repriseSession'));
    /* Les <link rel="preconnect"> vers le relais restent : ce sont des indices de
       performance pour le navigateur, pas une copie de l'adresse dans le code. */
    V('plus de miroirRead locale ni de const MIROIR_URL', !/function miroirRead\(/.test(page) && !/const MIROIR_URL/.test(page));
    /* (25/11/2026) 4e lecture : l'écran de pose libre des vacances (?vac=1), même clé pose_tp que les TP. */
    /* (07/12/2026) 5e lecture : « Mes récups de samedi » (?recup=1), même clé pose_tp. */
    V('ses 5 lectures du miroir sont intactes', (page.match(/miroirRead\(/g) || []).length === 5, (page.match(/miroirRead\(/g) || []).length);
  }
  console.log('\n═══ planning.html a rejoint le socle ═══');
  {
    const page = fs.readFileSync(path.join(__dirname, '..', 'planning.html'), 'utf8');
    V('planning.html charge partage/portail.js après session.js', page.indexOf('partage/portail.js') > page.indexOf('partage/session.js') && page.indexOf('partage/portail.js') > 0);
    V('…avant son script principal', page.indexOf('partage/portail.js') < page.indexOf('let VIEW_CODE'));
    V('plus de miroirRead locale ni de const MIROIR_URL', !/function miroirRead\(/.test(page) && !/const MIROIR_URL/.test(page));
    /* (17/12/2026) 7e lecture : la ligne « Postables » de la vue Année (clé pose_tp, à l'ouverture de la vue). */
    V('ses 7 lectures du miroir sont intactes', (page.match(/miroirRead\(/g) || []).length === 7, (page.match(/miroirRead\(/g) || []).length);
  }
  console.log('\n═══ Reprise de session PAR LE MIROIR, jusqu\'au bout (défaut de production du 14/09) ═══');
  /* Le 14/09 au soir, planning.html poussée avec le socle redemandait le code :
     la copie locale avait emporté `const _MIROIR_PRE` en partant. Le miroir
     répondait, puis la page plantait juste après et croyait la connexion
     ratée. Compter les appels ne suffit pas : on rejoue la reprise ENTIÈRE
     dans un navigateur simulé — app installée, code mémorisé, miroir qui
     répond — et l'écran de code doit rester fermé. */
  {
    const { JSDOM } = require('jsdom');
    async function reprise(page) {
      let html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8')
        .replace(/<script src="[^"]*lucide[^"]*"><\/script>/, '').replace(/<script src="version.js"><\/script>/, '');
      const appels = [], erreurs = [];
      const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://planningmedic.github.io/' + page,
        beforeParse(win) {
          win.matchMedia = () => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
          win.Element.prototype.scrollIntoView = function () {};
          win.navigator.sendBeacon = () => true;   // le journal de connexion de l'accueil part à fond perdu
          win.sessionStorage.setItem('pmViewCode', 'CODE1234');
          win.fetch = async (url, o) => {
            let body = null; try { body = JSON.parse(o.body); } catch (e) {}
            appels.push({ url: String(url), code: body && body.code, action: body && body.action });
            const Y = new Date().getFullYear();
            const data = { annees: { active: Y, annees: [Y] }, secteurs: [], config_admin: { medecins: [] } };
            data['planning_' + Y] = { ok: 1 }; data['affectations_' + Y] = { affectations: {} };
            data['indispos_' + Y] = { medecins: [], dates: [], data: {} }; data['indispos_' + (Y + 1)] = { medecins: [], dates: [], data: {} };
            return { ok: true, status: 200, json: async () => ({ success: true, data, identite: { id: 'X', name: 'X', role: 'mar', isAdmin: false } }) };
          };
          win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'session.js'), 'utf8'));
          win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
          win.addEventListener('error', e => erreurs.push(String(e.message)));
        } });
      await new Promise(r => setTimeout(r, 600));
      const w = dom.window;
      const overlay = w.document.getElementById('viewAuthOverlay') || w.document.getElementById('loginScreen');
      const visible = overlay ? (overlay.style.display !== 'none' && w.getComputedStyle(overlay).display !== 'none') : null;
      const portal = w.document.getElementById('portal');
      const portalVisible = portal ? portal.style.display !== 'none' : null;
      let myId = null; try { myId = w.eval('typeof MY_ID !== "undefined" ? MY_ID : null'); } catch (e) {}
      return { appels, erreurs, visible, overlayTrouve: !!overlay, portalVisible, myId };
    }
    const rp = await reprise('planning.html');
    V('planning : le miroir est interrogé avec le code mémorisé', rp.appels.some(a => /workers\.dev\/read/.test(a.url) && a.code === 'CODE1234'), rp.appels);
    V('planning : aucune erreur de script pendant la reprise', rp.erreurs.length === 0, rp.erreurs);
    V('planning : l\'écran de code reste fermé (la page s\'ouvre sans ressaisie)', rp.overlayTrouve && rp.visible === false, rp);
    V('planning : l\'identité livrée par le miroir est bien posée', rp.myId === 'X', rp.myId);
    V('planning : le serveur n\'est pas réveillé quand le miroir répond', !rp.appels.some(a => /script\.google/.test(a.url)), rp.appels.map(a => a.url));
    const ri = await reprise('index.html');
    V('accueil : le miroir est interrogé avec le code mémorisé', ri.appels.some(a => /workers\.dev\/read/.test(a.url) && a.code === 'CODE1234'), ri.appels);
    V('accueil : aucune erreur de script pendant la reprise', ri.erreurs.length === 0, ri.erreurs);
    V('accueil : l\'écran de code reste fermé et le portail est affiché', ri.overlayTrouve && ri.visible === false && ri.portalVisible === true, ri);
    /* L'accueil s'affiche de façon OPTIMISTE avant même la réponse : un écran ouvert
       ne prouve rien. La preuve, c'est l'identité posée par le miroir. */
    V('accueil : l\'identité livrée par le miroir est bien posée (la reprise est allée au bout)', ri.myId === 'X', ri.myId);
    V('accueil : le serveur n\'est pas réveillé (le journal part à fond perdu)', !ri.appels.some(a => /script\.google/.test(a.url)), ri.appels.map(a => a.url));
  }
  console.log('\n═══ index.html a rejoint le socle ═══');
  {
    const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    V('index.html charge partage/portail.js après session.js', page.indexOf('partage/portail.js') > page.indexOf('partage/session.js') && page.indexOf('partage/portail.js') > 0);
    V('plus de miroirRead locale ni de const MIROIR_URL', !/function miroirRead\(/.test(page) && !/const MIROIR_URL/.test(page));
    // (11/11/2026) 7 → 8 : le panneau « Proposer » relit le planning du moment (_echPlanningsFrais).
    V('ses 8 lectures du miroir sont intactes', (page.match(/miroirRead\(/g) || []).length === 8, (page.match(/miroirRead\(/g) || []).length);
  }
  console.log('\n═══ admin.html a rejoint le socle ═══');
  {
    const page = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
    V('admin.html charge partage/portail.js avant dispo_jour.js', page.indexOf('partage/portail.js') > 0 && page.indexOf('partage/portail.js') < page.indexOf('partage/dispo_jour.js'));
    V('plus de miroirRead locale ni de const MIROIR_URL', !/function miroirRead\(/.test(page) && !/const MIROIR_URL/.test(page));
    V('le délai de 10 s du comité est conservé, posé par la page', /window\.MIROIR_DELAI = 10000;/.test(page));
    // (01/11/2026) 11 → 12 : relecture des statuts du panneau après une écriture qui les change (_etage2Rafraichir_, v1.54.5).
    // (08/12/2026) 12 → 13 : seconde relecture des statuts, 4 min après une écriture (_etage2Confirmer_, v2.26.14).
    // (09/12/2026) 13 → 14 : onglet Consultations, planning d'une année voisine (jours de bloc ou trimestre à cheval), lu sans le modifier.
    // (30/12/2026) 14 → 15 : export Excel de la première semaine, consultations LIB d'endo de l'année d'avant (v2.57.2).
    // (30/12/2026) 15 → 16 : export des MAR référents, numéros du service (clé annuaire, v2.60.0).
    // (02/01/2027) 16 → 18 : mise à jour automatique de la page ouverte (fiche du comité, planning publié ; v2.66.0).
    V('ses 18 lectures du miroir sont intactes', (page.match(/miroirRead\(/g) || []).length === 18, (page.match(/miroirRead\(/g) || []).length);
    V('le dépôt au journal (_journalDeposer) utilise toujours MIROIR_URL', /fetch\(MIROIR_URL \+ '\/ecrire'/.test(page));
  }
  console.log('\n═══ Thème et _authErr dans le socle (brique 2) ═══');
  {
    const { JSDOM } = require('jsdom');
    function fenetreTheme(pref, sombreSysteme) {
      const dom = new JSDOM('<!doctype html><html><head><meta name="theme-color" content="#CE1126"></head><body><button id="themeBtn">🌗</button><div id="viewAuthErr" style="display:none"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://planningmedic.github.io/' });
      const w = dom.window; const ecouteurs = [];
      w.matchMedia = () => ({ matches: !!sombreSysteme, addEventListener: (ev, f) => ecouteurs.push(f) });
      if (pref) w.localStorage.setItem('pmTheme', pref);
      w.eval(SRC);
      return { w, ecouteurs };
    }
    const a = fenetreTheme('dark', false);
    a.w.applyTheme();
    V('thème forcé sombre : data-theme=dark, barre du téléphone sombre, icône 🌙',
      a.w.document.documentElement.dataset.theme === 'dark' && a.w.document.querySelector('meta[name="theme-color"]').content === '#0B1220' && a.w.document.getElementById('themeBtn').textContent === '🌙');
    const b = fenetreTheme(null, true);
    b.w.applyTheme();
    V('mode automatique + téléphone en sombre → sombre, icône 🌗', b.w.document.documentElement.dataset.theme === 'dark' && b.w.document.getElementById('themeBtn').textContent === '🌗');
    const ordre = []; const c = fenetreTheme(null, false);
    c.w.onThemeApplied = (t, pref) => ordre.push('applique:' + t + '/' + pref);
    c.w.apresCycleTheme = () => ordre.push('cycle');
    c.w.apresThemeSysteme = () => ordre.push('systeme');
    c.w.cycleTheme(); c.w.cycleTheme();
    V('le bouton enchaîne auto → clair → sombre, mémorisé dans pmTheme', c.w.localStorage.getItem('pmTheme') === 'dark', c.w.localStorage.getItem('pmTheme'));
    V('les crochets de la page sont appelés dans l\'ordre (planning redessine après)', ordre.join(' ') === 'applique:light/light cycle applique:dark/dark cycle', ordre);
    c.w.localStorage.setItem('pmTheme', 'auto'); ordre.length = 0;
    c.ecouteurs.forEach(f => f());
    V('un basculement du réglage du téléphone en mode auto réapplique et prévient la page', ordre.join(' ') === 'applique:light/auto systeme', ordre);
    c.w.localStorage.setItem('pmTheme', 'dark'); ordre.length = 0; c.ecouteurs.forEach(f => f());
    V('…mais pas quand le thème est forcé', ordre.length === 0, ordre);
    const d = fenetreTheme(null, false);
    d.w.eval("window.applyTheme = function () { return 'LOCALE'; };"); d.w.eval(SRC);
    V('une copie locale de applyTheme encore présente garde la main', d.w.applyTheme() === 'LOCALE');
    a.w._authErr('Code incorrect');
    const err = a.w.document.getElementById('viewAuthErr');
    V('_authErr affiche le message dans #viewAuthErr', err.style.display === 'block' && err.textContent === 'Code incorrect');
    await new Promise(r => setTimeout(r, 4100));
    V('…et l\'efface après 4 s', err.style.display === 'none');
    for (const page of ['index.html', 'planning.html', 'crh.html']) {
      const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
      V(page + ' : plus de copie locale du thème ni de _authErr, socle chargé, applyTheme() toujours appelé par la page',
        !/function (getThemePref|resolveTheme|applyTheme|cycleTheme|_authErr)\b/.test(src) && /partage\/portail\.js/.test(src) && /^applyTheme\(\);$/m.test(src));
    }
    const pl = fs.readFileSync(path.join(__dirname, '..', 'planning.html'), 'utf8');
    V('planning garde ses trois compléments par crochet (couleurs de secteurs, redessin)', /window\.onThemeApplied = /.test(pl) && /window\.apresCycleTheme = /.test(pl) && /window\.apresThemeSysteme = /.test(pl));
  }
  console.log('\n═══ partage/theme.css — la palette commune (chantier 6, partie 1) ═══');
  {
    const theme = fs.readFileSync(path.join(__dirname, '..', 'partage', 'theme.css'), 'utf8');
    const clairRoot = (theme.match(/:root\s*\{[^}]*\}/) || [''])[0];
    const socle = {}; (clairRoot.match(/--[a-z0-9-]+\s*:\s*[^;]+;/g) || []).forEach(d => { const m = d.match(/(--[a-z0-9-]+)\s*:\s*([^;]+);/); socle[m[1]] = m[2].trim(); });
    V('la palette commune porte les 11 variables partagées, rouge du portail compris', Object.keys(socle).length === 11 && socle['--red'] === '#CE1126' && socle['--bg'] === '#F8FAFC', socle);
    const norm = v => String(v).replace(/\s+/g, '').toLowerCase().replace(/^#fff$/, '#ffffff');
    /* Références déjà orphelines AVANT ce chantier (admin.html) : le navigateur y
       applique la valeur de repli. Recensées pour ne pas les compter comme un
       défaut du socle ; à nettoyer au chantier 7. */
    const orphelinesConnues = { 'admin.html': ['--accent', '--ll', '--red-2', '--teal'] };
    for (const page of ['index.html', 'planning.html', 'indispos.html', 'absences.html', 'suivi-liberal.html', 'staff.html', 'admin.html', 'crh.html']) {
      const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
      const css = (src.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join('\n');
      const lien = src.indexOf('href="partage/theme.css?r=');   // (28/11/2026) l'adresse porte la révision de la feuille
      V(page + ' : charge theme.css avant sa propre feuille', lien > 0 && lien < src.indexOf('<style'));
      let redite = [];
      (css.match(/:root\s*\{[^{}]*\}/g) || []).forEach(b => (b.match(/--[a-z0-9-]+\s*:\s*[^;]+;/g) || []).forEach(d => {
        const m = d.match(/(--[a-z0-9-]+)\s*:\s*([^;]+);/); if (socle[m[1]] && norm(m[2]) === norm(socle[m[1]])) redite.push(m[1]);
      }));
      V(page + ' : ne redéclare plus une variable du socle à l\'identique', redite.length === 0, redite);
      const definies = new Set([...Object.keys(socle), ...(theme.match(/--st-[a-z0-9-]+(?=\s*:)/g) || []), ...(css.match(/--[a-z0-9-]+(?=\s*:)/g) || []), ...(src.match(/setProperty\(['"](--[a-z0-9-]+)/g) || []).map(x => x.match(/--[a-z0-9-]+/)[0]), ...(src.match(/style="[^"]*--[a-z0-9-]+\s*:/g) || []).flatMap(x => x.match(/--[a-z0-9-]+/g))]);
      const utilisees = new Set((src.match(/var\((--[a-z0-9-]+)/g) || []).map(x => x.slice(4)));
      const manque = [...utilisees].filter(v => !/-$/.test(v) /* nom composé en JS : var(--st-' + k + … */ && !definies.has(v) && !(orphelinesConnues[page] || []).includes(v));
      V(page + ' : toute variable utilisée est définie (socle ou page)', manque.length === 0, manque);
    }
  }
  console.log('\n═══ Un seul code couleur pour les statuts (28/11/2026) ═══');
  /* Demande du responsable : une garde, une absence, la même couleur sur toutes les
     pages. Avant, cinq codes couleur : la Réa était bleue sur l'accueil et noire sur
     le planning, le 18 h orange ici et vert là, la formation orange, violette ou
     turquoise selon l'écran, et TP et formation se confondaient dans Mes gardes.
     Les couleurs vivent dans partage/theme.css (--st-*) ; les pages les lisent. */
  {
    const racine = path.join(__dirname, '..');
    const theme = fs.readFileSync(path.join(racine, 'partage', 'theme.css'), 'utf8');
    const blocs = theme.match(/(:root|html\[data-theme="dark"\])\s*\{[^}]*\}/g) || [];
    const lire = b => { const o = {}; (b.match(/--st-[a-z0-9-]+\s*:\s*#[0-9A-Fa-f]{6}/g) || []).forEach(d => { const m = d.match(/(--st-[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})/); o[m[1]] = m[2].toUpperCase(); }); return o; };
    const clair = lire(blocs.filter(b => /^:root/.test(b) && /--st-/.test(b))[0] || ''), sombre = lire(blocs.filter(b => /^html/.test(b) && /--st-/.test(b))[0] || '');
    const ATTENDU = { '--st-g': '#1D6FB8', '--st-g2': '#BE123C', '--st-18': '#C2560C', '--st-plein': '#FFFFFF', '--st-rg-bg': '#F1F5F9', '--st-rg-fg': '#475569',
      '--st-v-bg': '#DBEAFE', '--st-v-fg': '#1D4ED8', '--st-tp-bg': '#F3E8FF', '--st-tp-fg': '#6D28D9', '--st-f-bg': '#FEF9C3', '--st-f-fg': '#854D0E',
      '--st-r-bg': '#DCFCE7', '--st-r-fg': '#166534', '--st-cl-bg': '#CBD5E1', '--st-cl-fg': '#334155' };
    V('la palette validée est écrite une fois, dans theme.css (16 couleurs)', JSON.stringify(clair) === JSON.stringify(ATTENDU), clair);
    V('chaque couleur a sa version sombre', Object.keys(ATTENDU).every(k => sombre[k]) && Object.keys(sombre).length === 16, sombre);
    const fonds = ['--st-g', '--st-g2', '--st-18', '--st-rg-bg', '--st-v-bg', '--st-tp-bg', '--st-f-bg', '--st-r-bg', '--st-cl-bg'];
    V('aucun statut ne partage sa couleur avec un autre (clair et sombre)', new Set(fonds.map(k => clair[k])).size === fonds.length && new Set(fonds.map(k => sombre[k])).size === fonds.length);
    const src = {}; ['index.html', 'planning.html', 'admin.html', 'paie.html', 'indispos.html'].forEach(p => { src[p] = fs.readFileSync(path.join(racine, p), 'utf8'); });
    V('aucune page ne redéfinit une couleur de statut', Object.keys(src).every(p => !/--st-[a-z0-9-]+\s*:/.test(src[p])), Object.keys(src).filter(p => /--st-[a-z0-9-]+\s*:/.test(src[p])));
    /* Accueil : Mes gardes et Mon récapitulatif */
    const cat = k => (src['index.html'].match(new RegExp('--cat-' + k + '-bg:([^;]+);')) || [])[1];
    V('accueil : vacances, TP, formation, récup et congé long lisent la palette', cat('vac') === 'var(--st-v-bg)' && cat('tp') === 'var(--st-tp-bg)' && cat('form') === 'var(--st-f-bg)' && cat('recup') === 'var(--st-r-bg)' && cat('cl') === 'var(--st-cl-bg)', ['vac', 'tp', 'form', 'recup', 'cl'].map(cat));
    V('accueil : TP et formation ne se confondent plus (ils partageaient un orangé)', cat('tp') !== cat('form') && clair['--st-tp-bg'] !== clair['--st-f-bg']);
    V('accueil : le récapitulatif a la formation en jaune, tuile et calendrier', /\.rc-form \{ background:var\(--st-f-bg\); color:var\(--st-f-fg\); \}/.test(src['index.html']) && /\.mga-d\.rf \{ background:var\(--st-f-bg\)/.test(src['index.html']) && !/#5EEAD4|#CCFBF1/i.test(src['index.html']));
    V('accueil : plus de palette sombre propre aux absences (elle vient de theme.css)', (src['index.html'].match(/--cat-(vac|tp|form|recup|cl)-bg:/g) || []).length === 5);
    /* Planning */
    const pl = src['planning.html'];
    V('planning : Réa, Mater-Bloc, 18 h et sortie de garde ont chacune leur étiquette', /\.name-tag\.guard\s*\{ background: var\(--st-g\)/.test(pl) && /\.name-tag\.guard2\s*\{ background: var\(--st-g2\)/.test(pl) && /\.name-tag\.h18\s*\{ background: var\(--st-18\)/.test(pl) && /\.name-tag\.rg\s*\{ background: var\(--st-rg-bg\)/.test(pl));
    V('planning : la vue Année lit la palette, garde comprise', /'G':_st\('g',1\),'G2':_st\('g2',1\),'18':_st\('18',1\)/.test(pl) && /'V':_st\('v'\)/.test(pl) && /'F':_st\('f'\),'TP':_st\('tp'\),'CL':_st\('cl'\)/.test(pl) && !/'G':\{bg:'#1E293B'/.test(pl));
    V('planning : la vue du jour sur téléphone distingue Réa et Mater sur l\'étiquette G', /guardSt\[init\]==='G2'\?'g2':'g'/.test(pl) && /\.jb-ong\.g2\{background:var\(--st-g2\)/.test(pl));
    /* Admin */
    const ad = src['admin.html'];
    const meta = (ad.match(/const STAT_META = \{[\s\S]*?\n\};/) || [''])[0];
    V('admin : la table des statuts lit la palette (gardes, 18 h, absences)', /'G':\s*\{label:'Garde Réa',\s*bg:'var\(--st-g\)'/.test(meta) && /'G2':\s*\{label:'Garde Mater\/Bloc',\s*bg:'var\(--st-g2\)'/.test(meta) && /'18':\s*\{label:'18 h',\s*bg:'var\(--st-18\)'/.test(meta) && /'F':\s*\{label:'Formation',\s*bg:'var\(--st-f-bg\)'/.test(meta) && /'TP':\s*\{label:'Temps partiel',\s*bg:'var\(--st-tp-bg\)'/.test(meta) && !/#1E293B|#334155'|#FEF3C7/.test(meta), meta.slice(0, 200));
    V('admin : la ligne « Gardes & fonctions » quitte le noir', /#panel-planning \.name-tag\.guard \{ background:var\(--st-g\)/.test(ad) && /#panel-planning \.name-tag\.guard2 \{ background:var\(--st-g2\)/.test(ad) && /#panel-planning \.name-tag\.h18 \{ background:var\(--st-18\)/.test(ad));
    /* Planning des absences et son fichier Excel */
    const pa = src['paie.html'];
    V('planning des absences : gardes pleines, vacances bleu, TP violet, formation jaune', /--g-bg:var\(--st-g\)/.test(pa) && /--g2-bg:var\(--st-g2\)/.test(pa) && /--v-bg:var\(--st-v-bg\)/.test(pa) && /--tp-bg:var\(--st-tp-bg\)/.test(pa) && /--f-bg:var\(--st-f-bg\)/.test(pa));
    V('planning des absences : le férié reste écrit en rouge (il empruntait l\'encre des gardes Mater)', /th\.fe\{color:var\(--red\)/.test(pa) && /td\.jr\.fe\{color:var\(--red\)\}/.test(pa) && !/\.fe\{color:var\(--g2-fg\)/.test(pa));
    const xl = (pa.match(/const XL_FOND = \{[^}]*\}, XL_ENCRE = \{[^}]*\}/) || [''])[0];
    const arg = h => 'FF' + h.slice(1);
    V('planning des absences : le fichier Excel a les couleurs de l\'écran', xl.indexOf("G:'" + arg(clair['--st-g'] || '#') + "'") > 0 && xl.indexOf("G2:'" + arg(clair['--st-g2'] || '#') + "'") > 0 && xl.indexOf("V:'" + arg(clair['--st-v-bg'] || '#') + "'") > 0 && xl.indexOf("TP:'" + arg(clair['--st-tp-bg'] || '#') + "'") > 0 && xl.indexOf("F:'" + arg(clair['--st-f-bg'] || '#') + "'") > 0 && /XL_ENCRE = \{ G:'FFFFFFFF', G2:'FFFFFFFF'/.test(xl), xl);
    /* Indisponibilités : la formation portait le violet du temps partiel */
    V('indisponibilités : la formation est jaune, plus violette comme le temps partiel', /--form:\s*var\(--st-f-bg\); --form-fg:\s*var\(--st-f-fg\)/.test(src['indispos.html']) && !/--form-fg:\s*#6D28D9/.test(src['indispos.html']) && /\.cal-day\.form \.cal-day-num \{ color:var\(--st-f-bg\); \}/.test(src['indispos.html']));
    /* Contre-preuve : la version d'avant échoue sur chacun de ces points. */
    const { execSync } = require('child_process');
    let av = null; try { av = { pl: execSync('git show da20b13:planning.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }), th: execSync('git show da20b13:partage/theme.css', { cwd: racine, encoding: 'utf8' }), idx: execSync('git show da20b13:index.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }) }; } catch (e) {}
    if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
    else V('contre-preuve : avant, pas de palette commune, la Réa et la Mater avaient la même étiquette au planning, et TP et formation le même orangé', !/--st-g:/.test(av.th) && !/name-tag\.guard2/.test(av.pl) && /--cat-form-bg:#FDF3E3/.test(av.idx) && /--cat-tp-bg:#FEF3C7/.test(av.idx));
  }
  console.log('\n═══ Un seul en-tête, un seul retour (28/11/2026) ═══');
  /* Demande du responsable (maquette validée) : quatre en-têtes et cinq façons de revenir
     en arrière (flèche collée au logo, bouton « Retour » dans la page, lien « Retour au
     portail », retour tout en bas de page, ou rien du tout — l'admin). Désormais le même
     en-tête partout : retour en haut à gauche, nom de l'endroit, puis aide, thème, compte. */
  {
    const racine = path.join(__dirname, '..');
    const { execSync } = require('child_process'); const { JSDOM } = require('jsdom');
    const theme = fs.readFileSync(path.join(racine, 'partage', 'theme.css'), 'utf8');
    V('l\'en-tête commun est écrit une fois, dans theme.css', /\.header\.pm-h \{[^}]*min-height: 56px/.test(theme) && /\.header\.pm-h \.pm-retour \{[^}]*width: 36px; height: 36px/.test(theme) && /\.header\.pm-h \.pm-b \{[^}]*width: 36px; height: 36px/.test(theme));
    V('les boutons de droite ont un ordre unique : cloche, aide, thème, compte, déconnexion', /\.pm-cloche \{ order: 1; \}[^\n]*\.pm-aide \{ order: 2; \}[^\n]*\.pm-theme \{ order: 3; \}[^\n]*\.pm-compte \{ order: 4; \}[^\n]*\.pm-sortir \{ order: 5; \}/.test(theme));
    const PAGES = { 'index.html': 'Planning-Med', 'planning.html': 'Planning', 'indispos.html': 'Mes indisponibilités', 'absences.html': 'Mes consultations', 'paie.html': 'Planning des absences',
      'staff.html': 'Staff vacances', 'maintenance.html': 'Maintenance', 'admin.html': 'Comité', 'suivi-liberal.html': 'Suivi libéral', 'crh.html': 'Comptes rendus de réa' };
    const src = {}; Object.keys(PAGES).forEach(p => { src[p] = fs.readFileSync(path.join(racine, p), 'utf8'); });
    /* L'en-tête d'une page : de son ouverture à la fermeture écrite au même retrait. */
    const entete = p => { const m = src[p].match(/\n( *)<(div|header) class="header pm-h"/); if (!m) return ''; const i = src[p].indexOf(m[0]), f = '\n' + m[1] + '</' + m[2] + '>\n', j = src[p].indexOf(f, i + 1); return j < 0 ? '' : src[p].slice(i, j + f.length); };
    for (const p of Object.keys(PAGES)) {
      const h = entete(p);
      V(p + ' : porte l\'en-tête commun, une seule fois', (src[p].match(/class="header pm-h"/g) || []).length === 1 && h.length > 0);
      const retours = h.match(/class="[^"]*\bpm-retour\b[^"]*"/g) || [];
      /* (28/11/2026, décision du responsable) L'admin est une page de PC : pas de bouton retour. */
      if (p === 'admin.html') V(p + ' : page de PC, aucun bouton retour', retours.length === 0 && !/pm-retour/.test(src[p]) && h.indexOf('header-flag') > 0 && h.indexOf('header-flag') < h.indexOf('header-right'));
      else V(p + ' : un seul retour, placé avant le logo', retours.length === 1 && h.indexOf('pm-retour') < h.indexOf('header-flag') && (src[p].match(/\bpm-retour\b[^"]*"/g) || []).length === 1, retours);
      V(p + ' : le titre dit où l\'on est, « Planning-Med » dessous', new RegExp('class="header-title"[^>]*>' + PAGES[p] + '<').test(h) && (p === 'index.html' ? /class="header-sub"[^>]*>Anesthésie-Réa</.test(h) : /class="header-sub"[^>]*>Planning-Med/.test(h)), h.slice(0, 300));
      if (p !== 'index.html' && p !== 'admin.html') V(p + ' : le retour ramène à l\'accueil', /<a [^>]*href="index\.html"[^>]*pm-retour|<a [^>]*pm-retour[^>]*href="index\.html"/.test(h));
      V(p + ' : le bouton clair/sombre n\'existe que si la page a un mode sombre', /pm-theme/.test(h) === /cycleTheme\(\)/.test(src[p]));
    }
    V('accueil : le retour est caché tant qu\'aucune vue n\'est ouverte', /<button type="button" class="pm-retour" id="pmRetour"[^>]* hidden>/.test(src['index.html']));
    V('accueil : le bouton « Retour » et le titre de chaque vue ne s\'affichent plus dans la page', /\.topos-head > \.btn-back, \.topos-head > h2 \{ display:none; \}/.test(src['index.html']) && (src['index.html'].match(/<button class="btn-back"/g) || []).length >= 9);
    V('plus de lien « Retour au portail » posé sous l\'en-tête (consultations, absences, comptes rendus, suivi)', ['absences.html', 'paie.html', 'crh.html', 'suivi-liberal.html'].every(p => !/Retour au portail<\/(a|span)>/.test(src[p]) && !/class="btn-back" href="index\.html"/.test(src[p])));
    V('plus de « Déconnexion » en toutes lettres : c\'est l\'icône du compte', ['absences.html', 'paie.html', 'maintenance.html', 'suivi-liberal.html'].every(p => /class="[^"]*pm-sortir[^"]*" id="btnOut"[^>]*aria-label="Se déconnecter"/.test(src[p])) && /\.pm-sortir \{ font-size: 0;/.test(theme));
    V('la paie n\'a toujours pas de retour (elle n\'a pas de portail) ; les consultations, réservées aux MAR depuis le 20/12/2026, le gardent toujours', /id="lnkBack"/.test(entete('absences.html')) && /id="lnkBack"/.test(entete('paie.html')) && !/ROLE === 'secretariat'/.test(src['absences.html']) && /getElementById\('lnkBack'\)\.style\.display = \(ROLE === 'paie'\) \? 'none' : ''/.test(src['paie.html']));
    V('indisponibilités : plus de bandeau rouge ; pose des vacances et des TP gardent leur titre', !/class="header"/.test(src['indispos.html']) && /ht\.textContent = 'Mon temps partiel'/.test(src['indispos.html']) && /ht\.textContent = 'Mes vacances'/.test(src['indispos.html']));
    V('la pastille du compte montre les initiales, comme sur l\'accueil', (src['indispos.html'].match(/_poserPastilleUser\([a-z.]*initials \|\| /gi) || []).length === 5 && /r\.initials \|\| r\.moi/.test(src['absences.html']));
    V('le chapeau de Noël suit le logo du nouvel en-tête', /\.noel \.header\.pm-h \.noel-chapeau\{/.test(fs.readFileSync(path.join(racine, 'partage', 'noel.js'), 'utf8')) && entete('index.html').indexOf('pm-retour') < entete('index.html').indexOf('header-brand'));
    /* Le comportement, sur l'accueil : le VRAI code de index.html dans une petite page. */
    const fn = n => { const m = src['index.html'].match(new RegExp('function ' + n + '\\(\\)\\{[\\s\\S]*?\\n\\}')); return m ? m[0] : ''; };
    const dom = new JSDOM('<div class="header pm-h"><button id="pmRetour" hidden></button><div id="pmTitre">Planning-Med</div><div id="pmSous">Anesthésie-Réa</div></div>'
      + '<div id="portal"><div id="tilesView"></div>'
      + '<div id="aView" style="display:none"><div class="topos-head"><button class="btn-back" data-v="liste"></button><h2>Mes gardes</h2></div></div>'
      + '<div id="bView" style="display:none"><div class="topos-head"><button class="btn-back" data-v="fiche"></button><h2 id="t2">Fiches pratiques</h2></div></div></div>', { runScripts: 'outside-only' });
    const w = dom.window, d = w.document;
    d.querySelectorAll('.btn-back').forEach(b => b.addEventListener('click', () => { w.__clic = b.getAttribute('data-v'); }));
    w.eval('var __home=0; function backToHome(){ __home++; }\n' + fn('enteteVue') + '\n' + fn('enteteSync') + '\n' + fn('enteteRetour'));
    w.eval('enteteSync()');
    V('accueil, aucune vue ouverte : pas de retour, « Planning-Med · Anesthésie-Réa »', d.getElementById('pmRetour').hidden === true && d.getElementById('pmTitre').textContent === 'Planning-Med' && d.getElementById('pmSous').textContent === 'Anesthésie-Réa');
    d.getElementById('aView').style.display = 'block'; w.eval('enteteSync()');
    V('une vue s\'ouvre : le retour apparaît, l\'en-tête prend le titre de la vue', d.getElementById('pmRetour').hidden === false && d.getElementById('pmTitre').textContent === 'Mes gardes' && d.getElementById('pmSous').textContent === 'Planning-Med');
    w.eval('enteteRetour()');
    V('le retour de l\'en-tête actionne le retour de la vue affichée', w.__clic === 'liste');
    d.getElementById('aView').style.display = 'none'; d.getElementById('bView').style.display = 'block'; d.getElementById('t2').textContent = 'Douleur'; w.eval('enteteSync(); enteteRetour()');
    V('dans une fiche ouverte, l\'en-tête suit le titre et le retour ramène à la liste, pas à l\'accueil', d.getElementById('pmTitre').textContent === 'Douleur' && w.__clic === 'fiche' && w.eval('__home') === 0);
    d.getElementById('bView').style.display = 'none'; w.eval('enteteSync()');
    V('retour à l\'accueil : le retour disparaît, le titre redevient « Planning-Med »', d.getElementById('pmRetour').hidden === true && d.getElementById('pmTitre').textContent === 'Planning-Med');
    d.getElementById('portal').style.display = 'none'; d.getElementById('aView').style.display = 'block'; w.eval('enteteSync()');
    V('portail fermé (écran de connexion) : jamais de retour', d.getElementById('pmRetour').hidden === true);
    V('l\'en-tête suit seul ce qui s\'affiche (aucune vue n\'a à le prévenir)', /new MutationObserver\(plus_tard\)\.observe\(p, \{ subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:\['style'\] \}\)/.test(src['index.html']));
    let av = null; try { av = { ind: execSync('git show 0cec0d3:indispos.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }) }; } catch (e) {}
    if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
    else V('contre-preuve : avant, les indisponibilités n\'avaient aucun retour en haut de page', !/href="index\.html"/.test((av.ind.match(/<header class="header">[\s\S]*?<\/header>/) || [''])[0]) && /<header class="header">/.test(av.ind));
    /* DÉFAUT TROUVÉ EN PRODUCTION (28/11/2026) : la page neuve affichée avec la feuille d'avant
       (retour en lien bleu, logo au milieu). L'adresse de la feuille porte une révision : une
       adresse nouvelle n'a pas de copie en mémoire, la feuille arrive donc avec la page. */
    const rev = (theme.match(/RÉVISION (\d+) \(/) || [])[1];
    const toutes = fs.readdirSync(racine).filter(f => /\.html$/.test(f)).map(f => [f, fs.readFileSync(path.join(racine, f), 'utf8')]).filter(x => /partage\/theme\.css/.test(x[1].replace(/<!--[\s\S]*?-->/g, '')));
    const revs = toutes.map(x => [x[0], (x[1].match(/href="partage\/theme\.css\?r=(\d+)"/) || [])[1]]);
    V('la feuille commune est appelée avec sa révision, la même sur les ' + toutes.length + ' pages et dans la feuille', !!rev && toutes.length >= 11 && revs.every(x => x[1] === rev), { rev, revs: revs.filter(x => x[1] !== rev) });
    V('aucune page n\'appelle plus la feuille sans révision', toutes.every(x => !/href="partage\/theme\.css"/.test(x[1])));
    let avTheme = null; try { avTheme = execSync('git show a9c5d86:admin.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
    if (!avTheme) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
    else V('contre-preuve : le jour de l\'en-tête commun, l\'adresse de la feuille n\'avait pas changé (la copie d\'avant pouvait servir)', /href="partage\/theme\.css"/.test(avTheme));
    /* Deux alignements de couleur décidés par le responsable le 28/11. */
    const stf = fs.readFileSync(path.join(racine, 'staff.html'), 'utf8');
    V('staff vacances : la formation est jaune, « proche du seuil » passe à l\'orange', /--form-bg:var\(--st-f-bg\);--form-fg:var\(--st-f-fg\)/.test(stf) && /--warn-bg:#FFEDD5/.test(stf) && !/--warn-bg:#FEF9C3/.test(stf) && !/--form-fg:#7C3AED/.test(stf));
    V('accueil : le prochain 18 h de la carte « Prochaine garde » est orange, plus vert', /--riv-18:#C2560C/.test(src['index.html']) && /--riv-18:#F5A35C/.test(src['index.html']) && !/--riv-18:#15803D/.test(src['index.html']));
  }
  console.log('\n═══ Deux défauts de lisibilité (28/11/2026) ═══');
  /* Vus sur captures pendant la revue d'interface : (1) en mode sombre, la carte « Cette nuit » du
     planning écrivait en bleu nuit sur fond sombre ; (2) sur un écran de 1 366 px, la flèche ← et
     « réinit. » de l'admin touchaient les bords, rognées. (Le titre coupé du planning des absences
     sur téléphone n'est pas corrigé : décision du responsable, cette page ne sert que sur PC.) */
  {
    const racine = path.join(__dirname, '..'), lire = f => fs.readFileSync(path.join(racine, f), 'utf8');
    const { execSync } = require('child_process');
    const pl = lire('planning.html'), ad = lire('admin.html');
    V('planning, mode sombre : le texte de « Cette nuit » est blanc, quelle que soit la palette', /\.tonight-chip\.hero \.tc-label,\.tonight-chip\.hero \.tc-name\{color:#fff\}/.test(pl) && !/\.tonight-chip\.hero[^{]*\{color:var\(--white\)\}/.test(pl));
    V('admin : la barre de semaine reste dans les marges de la page', /#panel-planning \.plan-toolbar \{[^}]*margin:0 0 18px; \}/.test(ad));
    let av = null; try { av = { pl: execSync('git show a9c5d86:planning.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }), ad: execSync('git show a9c5d86:admin.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }) }; } catch (e) {}
    if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
    else V('contre-preuve : avant, la carte lisait var(--white) (bleu nuit en sombre) et la barre gardait ses marges négatives', /\.tonight-chip\.hero \.tc-name\{color:var\(--white\)\}/.test(av.pl) && /\.plan-toolbar \{[^}]*margin:-24px -32px 20px; \}/.test(av.ad) && !/#panel-planning \.plan-toolbar \{[^}]*margin:0/.test(av.ad));
  }
  console.log('\n═══ Arrivée d\'un MAR : son identifiant est son nom (28/11/2026) ═══');
  /* DÉFAUT VU en rejouant l'arrivée d'un MAR : l'assistant fabriquait un identifiant « initiales +
     suite de chiffres », et le portail fabrique « Dr X » à partir de l'identifiant — l'accueil
     disait « Bonjour Dr Nv_1764364800000 », les notifications et les mails aussi. Les 25 fiches
     existantes ont leur nom de famille pour identifiant : l'assistant fait désormais pareil. */
  {
    const racine = path.join(__dirname, '..'), ad = fs.readFileSync(path.join(racine, 'admin.html'), 'utf8');
    const fn = n => { const m = ad.match(new RegExp('\\nfunction ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}')); return m ? m[0] : ''; };
    const bac = vm.createContext({}); vm.runInContext(fn('wizRIdDepuisNom') + '\n' + fn('wizRRefusId'), bac);
    const id = n => vm.runInContext('wizRIdDepuisNom(' + JSON.stringify(n) + ')', bac);
    const refus = (n, eq) => vm.runInContext('wizRRefusId(' + JSON.stringify(n) + ', ' + JSON.stringify(eq) + ')', bac);
    V('« DR MARTIN » → MARTIN', id('DR MARTIN') === 'MARTIN', id('DR MARTIN'));
    V('titre, accents, minuscules, tiret et espaces retirés', id('  dr. Lefèvre-Dupont ') === 'LEFEVREDUPONT' && id('Pr Müller') === 'MULLER' && id('Docteur d\'Ornano') === 'DORNANO', [id('  dr. Lefèvre-Dupont '), id('Pr Müller'), id('Docteur d\'Ornano')]);
    V('un nom qui commence par « Dr » sans être un titre n\'est pas amputé', id('DRAGON') === 'DRAGON' && id('PRADEL') === 'PRADEL', [id('DRAGON'), id('PRADEL')]);
    V('jamais de chiffre ni de tiret bas dans l\'identifiant', ['DR MARTIN', 'Dr Nv 2', 'DR O\'NEIL'].every(n => /^[A-Z]+$/.test(id(n))));
    V('nom vide ou réduit au titre : création refusée, avec un message clair', /nom de famille/.test(refus('', [])) && /nom de famille/.test(refus('DR', [])));
    V('identifiant déjà pris : création refusée, la fiche existante n\'est pas écrasée', /déjà l'identifiant MARTIN/.test(refus('DR MARTIN', [{ id: 'MARTIN' }])) && /déjà/.test(refus('dr martin', [{ id: 'martin ' }])));
    V('nom libre : rien ne s\'y oppose', refus('DR MARTIN', [{ id: 'DURAND' }]) === '');
    V('l\'assistant crée la fiche sous cet identifiant, après le contrôle', /id: wizRIdDepuisNom\(wizRData\.nom\),/.test(ad) && /async function launchWizardRecrue\(\) \{\n  const _refus = wizRRefusId\(wizRData\.nom, marData\);\n  if \(_refus\) \{ toast\(_refus, 'error'\); return; \}/.test(ad) && !/\+ '_' \+ Date\.now\(\)/.test(ad));
    /* Bout en bout : ce que l'accueil affichera pour cet identifiant (vrai code de index.html). */
    const idx = fs.readFileSync(path.join(racine, 'index.html'), 'utf8');
    const meName = (idx.match(/\nfunction _meName\(id\)\{[^\n]*\}/) || [''])[0];
    const b2 = vm.createContext({}); vm.runInContext('function _tit(){ return "Dr "; }\n' + meName, b2);
    V('accueil : « Bonjour Dr Martin » pour le nouveau venu', vm.runInContext('_meName(' + JSON.stringify(id('DR MARTIN')) + ')', b2) === 'Dr Martin', meName.slice(0, 80));
    const { execSync } = require('child_process'); let av = null; try { av = execSync('git show 86d446d:admin.html', { cwd: racine, encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
    if (!av) V('version d\'avant lisible dans l\'historique (clone complet requis)', false);
    else V('contre-preuve : avant, l\'identifiant était « initiales + date en chiffres », d\'où « Dr Nv_1764… »', /id: wizRData\.initiales\.toUpperCase\(\)\.replace\(\/\[\^A-Z\]\/g,''\) \+ '_' \+ Date\.now\(\),/.test(av) && vm.runInContext('_meName("NV_1764364800000")', b2) === 'Dr Nv_1764364800000');
  }
  console.log('\n═══ Une seule police : DM Sans partout (décision du responsable, 14/09) ═══');
  {
    for (const page of ['index.html', 'planning.html', 'indispos.html', 'absences.html', 'suivi-liberal.html', 'staff.html', 'admin.html', 'crh.html']) {
      const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
      /* (27/11/2026) DM Sans vient désormais du site (assets/fonts/polices.css), plus d'un site extérieur. */
      V(page + ' : DM Sans chargée, aucune autre famille de texte', /<link rel="stylesheet" href="assets\/fonts\/polices\.css">/.test(src) && !/family=/.test(src) && !/font-family:\s*'Inter'/.test(src));
    }
  }
  console.log('\n═══ Mode sombre sur Indispos (décision du responsable, 14/09) ═══');
  {
    const theme = fs.readFileSync(path.join(__dirname, '..', 'partage', 'theme.css'), 'utf8');
    const sombre = (theme.match(/html\[data-theme="dark"\]\s*\{[^}]*\}/) || [''])[0];
    V('theme.css porte la palette sombre des 10 variables communes (valeurs de l\'accueil)', /--bg:\s*#0B1220/.test(sombre) && /--white:\s*#151D2E/.test(sombre) && /--red:\s*#F4586B/.test(sombre) && /color-scheme:\s*dark/.test(sombre));
    const src = fs.readFileSync(path.join(__dirname, '..', 'indispos.html'), 'utf8');
    const css = (src.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join('\n');
    const clair = css.slice(0, css.indexOf('MODE SOMBRE'));
    V('indispos : plus aucun fond blanc écrit en dur dans les règles claires (surfaces via --white)', !/background:\s*(#fff|white)\b/i.test(clair), (clair.match(/background:\s*(#fff|white)\b/gi) || []).length);
    V('indispos : bouton 🌗 dans le bandeau, appel du thème en tête ET en fin de page', /id="themeBtn"/.test(src) && (src.match(/^applyTheme\(\);/gm) || []).length >= 1 && /<script>applyTheme\(\);/.test(src));
    V('indispos : ses fonds de catégories ont une version sombre', /html\[data-theme="dark"\]\s*\{[^}]*--vac:[^}]*--souhait:[^}]*--tpx-garde:/.test(css));
    const { JSDOM } = require('jsdom');
    async function indisposEn(pref) {
      let html = src.replace(/<script src="[^"]*lucide[^"]*"><\/script>/, '').replace(/<script src="version.js"><\/script>/, '');
      const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://planningmedic.github.io/indispos.html',
        beforeParse(win) {
          win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
          win.localStorage.setItem('pmTheme', pref);
          win.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: false }) });
          win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'session.js'), 'utf8'));
          win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(fs.readFileSync(path.join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
        } });
      await new Promise(r => setTimeout(r, 300));
      const w = dom.window;
      return { theme: w.document.documentElement.dataset.theme, btn: w.document.getElementById('themeBtn').textContent, meta: w.document.querySelector('meta[name="theme-color"]').content };
    }
    const d = await indisposEn('dark');
    V('indispos ouverte en sombre : data-theme=dark, icône 🌙, barre du téléphone sombre', d.theme === 'dark' && d.btn === '🌙' && d.meta === '#0B1220', d);
    const l = await indisposEn('light');
    V('indispos ouverte en clair : data-theme=light, icône ☀️, barre rouge', l.theme === 'light' && l.btn === '☀️' && l.meta === '#CE1126', l);
  }
  console.log('\n═══ Mise à jour sans quitter l\'appli (14/10/2026, v1.23.1) ═══');
  {
    const { JSDOM } = require('jsdom');
    async function page(o) {
      const appels = []; let recharges = 0;
      const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'dangerously', url: 'https://planningmedic.github.io/planning.html',
        beforeParse(win) {
          win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
          if (o.version) win.SITE_VERSION = o.version;
          win.fetch = async (u, opt) => { appels.push({ u: String(u), opt }); if (o.panne) throw new Error('hors réseau');
            return { ok: true, text: async () => "window.SITE_VERSION = '" + o.enLigne + "';" }; };
          win.__majRecharger = () => { recharges++; };
          if (o.auto !== undefined) win.__majRechargeAuto = () => o.auto;
          win.eval(SRC);
        } });
      return { w: dom.window, appels, recharges: () => recharges };
    }
    const visible = (w) => { Object.defineProperty(w.document, 'visibilityState', { value: 'visible', configurable: true }); w.document.dispatchEvent(new w.Event('visibilitychange')); };
    const pause = () => new Promise(r => setTimeout(r, 20));

    let p = await page({ version: 'v1.23.1', enLigne: 'v1.24.0' });
    V('rien n\'est lu au chargement de la page', p.appels.length === 0);
    visible(p.w); await pause();
    V('retour au premier plan moins de 30 min après : aucune lecture', p.appels.length === 0, p.appels);
    let r = await p.w.__majVerifier(true);
    V('vérification : lit version.js sans copie (no-store, adresse unique)', p.appels.length === 1 && /^version\.js\?t=\d+$/.test(p.appels[0].u) && p.appels[0].opt.cache === 'no-store', p.appels);
    V('nouvelle version, page sans rechargement auto : bandeau « Mettre à jour », pas de rechargement', r === 'bandeau' && !!p.w.document.getElementById('majBandeau') && p.recharges() === 0
      && /Nouvelle version/.test(p.w.document.getElementById('majBandeau').textContent), r);
    await p.w.__majVerifier(true);
    V('un seul bandeau, même vérifié deux fois', p.w.document.querySelectorAll('#majBandeau').length === 1);
    p.w.document.getElementById('majBouton').click();
    V('« Mettre à jour » recharge la page', p.recharges() === 1);

    p = await page({ version: 'v1.23.1', enLigne: 'v1.24.0', auto: true });
    r = await p.w.__majVerifier(true);
    V('accueil autorisé : rechargement automatique, sans bandeau', r === 'recharge' && p.recharges() === 1 && !p.w.document.getElementById('majBandeau'), r);
    p = await page({ version: 'v1.23.1', enLigne: 'v1.24.0', auto: false });
    r = await p.w.__majVerifier(true);
    V('accueil avec saisie en cours (auto refusé) : bandeau, jamais de rechargement', r === 'bandeau' && p.recharges() === 0, r);
    p = await page({ version: 'v1.23.1', enLigne: 'v1.23.1', auto: true });
    r = await p.w.__majVerifier(true);
    V('déjà à jour : rien ne se passe', r === 'a-jour' && p.recharges() === 0 && !p.w.document.getElementById('majBandeau'), r);
    p = await page({ version: 'v1.23.1', enLigne: 'v1.24.0', panne: true, auto: true });
    r = await p.w.__majVerifier(true);
    V('hors réseau : rien ne se passe, aucune erreur', r === null && p.recharges() === 0 && !p.w.document.getElementById('majBandeau'), r);
    p = await page({ enLigne: 'v1.24.0', auto: true });
    r = await p.w.__majVerifier(true);
    V('page qui ne connaît pas son numéro : vérification inactive, aucune lecture', r === null && p.appels.length === 0);

    // Le service worker ne sert plus version.js depuis sa copie
    const swSrc = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    const ecouteurs = {};
    const swCtx = { self: { location: { origin: 'https://planningmedic.github.io' }, addEventListener: (t, f) => { ecouteurs[t] = f; }, skipWaiting() {}, clients: { claim() {} } },
      caches: { match: async () => null, open: async () => ({ put() {} }), keys: async () => [] }, fetch: async () => ({ ok: true, clone() { return this; } }), URL, Response, console };
    vm.createContext(swCtx); vm.runInContext(swSrc, swCtx);
    const servi = (u) => { let pris = false; ecouteurs.fetch({ request: { method: 'GET', url: u }, respondWith() { pris = true; } }); return pris; };
    V('sw.js : version.js passe toujours par le réseau (jamais la copie)', !servi('https://planningmedic.github.io/version.js') && !servi('https://planningmedic.github.io/version.js?t=123'));
    V('sw.js : les autres scripts restent en copie (rien d\'autre ne change)', servi('https://planningmedic.github.io/partage/portail.js'));
    V('planning.html charge version.js, avant le socle commun', (() => { const pl = fs.readFileSync(path.join(__dirname, '..', 'planning.html'), 'utf8');
      return pl.indexOf('<script src="version.js"></script>') > -1 && pl.indexOf('<script src="version.js"></script>') < pl.indexOf('<script src="partage/portail.js"></script>'); })());
  }
  console.log('\n' + ok + ' OK · ' + ko + ' en échec');
  if (ko) process.exit(1);
})();
