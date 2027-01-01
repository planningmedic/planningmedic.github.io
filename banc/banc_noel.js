/* ═══ BANC — L'HABILLAGE DE NOËL DE L'ACCUEIL (26/11/2026, v2.1.0) ═══════════
   partage/noel.js : du 1er décembre à la veille de la rentrée, neige qui tombe sur
   l'accueil, chapeau de Noël et neige sur le logo, congère sur la carte
   « Prochaine garde ». Le reste de l'année : rien.

   CE QUI EST PROUVÉ
   1. Les dates : actif du 01/12 à la veille du premier lundi qui suit le
      1er janvier (dernier jour : 03/01/2027), jamais le 30/11 ni la rentrée.
   2. Le module seul : hors période, aucune trace (ni classe, ni style, ni
      décor) ; en période, les trois décors et la neige, posés une seule fois
      même si on relance ; tout est inerte au toucher et caché aux lecteurs
      d'écran, sans texte ; aucun appel réseau, aucun stockage ; une page
      sans en-tête ni carte ne casse rien.
   3. La VRAIE page d'accueil : elle charge le fichier ; le 1er décembre,
      les décors sont là ; la neige ne tombe pas sur l'écran du code, tombe
      sur l'accueil, s'efface quand on ouvre une autre rubrique ; immobile
      si le téléphone demande moins d'animations ; le 26 novembre, rien.
   4. (30/11/2026, v2) Neige sur les tuiles de plus en plus épaisse jusqu'au
      25, jamais sur une tuile verrouillée ; guirlande les 24 et 25 seulement ;
      feux d'artifice le 31 dès 18 h et le 1er janvier ; sapin et ciel posés
      une fois ; hors de l'accueil, l'animation ne tourne plus à chaque image. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 240) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOEL = lire('partage/noel.js');

/* Fige « aujourd'hui » dans une fenêtre jsdom (new Date() sans argument). */
function figerDate(win, iso) {
  const Vrai = win.Date, t = new Vrai(iso.length > 10 ? iso : iso + 'T10:00:00').getTime();
  function D(...a) { return a.length ? new Vrai(...a) : new Vrai(t); }
  D.prototype = Vrai.prototype; D.now = () => t; D.UTC = Vrai.UTC; D.parse = Vrai.parse;
  win.Date = D;
}
/* Faux pinceau : compte les flocons dessinés et les effacements. */
function fauxPinceau(win) {
  const cpt = { arc: 0, efface: 0, der: [] };
  win.HTMLCanvasElement.prototype.getContext = function () {
    return { setTransform() {}, clearRect() { cpt.efface++; cpt.der = []; }, beginPath() {}, arc(x, y) { cpt.arc++; cpt.der.push(x.toFixed(2) + ',' + y.toFixed(2)); }, fill() {}, fillStyle: '',
      save() {}, restore() {}, translate() {}, rotate() {}, moveTo() {}, lineTo() {}, stroke() { cpt.trait = (cpt.trait || 0) + 1; }, strokeStyle: '', lineWidth: 1, lineCap: '' };
  };
  return cpt;
}

(async () => {
  console.log('\n═══ 1. Les dates ═══');
  {
    const w = new JSDOM('<!DOCTYPE html><body></body>', { runScripts: 'outside-only' }).window;
    figerDate(w, '2026-06-15'); w.eval(NOEL);
    const a = s => w.Noel.actif(new w.Date(s + 'T10:00:00'));
    V('30 novembre : non', a('2026-11-30') === false);
    V('1er décembre : oui', a('2026-12-01') === true);
    V('25 et 31 décembre : oui', a('2026-12-25') && a('2026-12-31'));
    V('du 1er au dimanche 3 janvier 2027 : oui', a('2027-01-01') && a('2027-01-02') && a('2027-01-03'));
    V('lundi 4 janvier 2027, rentrée : non, dès minuit et jusqu\'à la fin du mois',
      w.Noel.actif(new w.Date('2027-01-04T00:00:00')) === false
      && Array.from({ length: 28 }, (_, i) => i + 4).every(j => a('2027-01-' + String(j).padStart(2, '0')) === false));
    V('janvier 2028 : oui le dimanche 2, non le lundi 3', a('2028-01-02') && a('2028-01-03') === false);
    V('1er janvier qui tombe un lundi (2029) : encore là, parti le lundi 8', a('2029-01-01') && a('2029-01-07') && a('2029-01-08') === false);
    V('en juin : non', a('2027-06-15') === false);
    const D = (s, h) => new w.Date(s + 'T' + (h || '10') + ':00:00');
    V('neige sur les tuiles : rien le 1er, moitié le 13, pleine le 25 et en janvier',
      w.Noel.cumul(D('2026-12-01')) === 0 && w.Noel.cumul(D('2026-12-13')) === 0.5 && w.Noel.cumul(D('2026-12-25')) === 1
      && w.Noel.cumul(D('2026-12-31')) === 1 && w.Noel.cumul(D('2027-01-04')) === 1);
    V('guirlande : les 24 et 25 décembre seulement',
      !w.Noel.guirlande(D('2026-12-23')) && w.Noel.guirlande(D('2026-12-24')) && w.Noel.guirlande(D('2026-12-25')) && !w.Noel.guirlande(D('2026-12-26')));
    V('feux d\'artifice : le 31 dès 18 h et le 1er janvier, pas avant ni après',
      !w.Noel.feux(D('2026-12-31', '17')) && w.Noel.feux(D('2026-12-31', '18')) && w.Noel.feux(D('2027-01-01', '09')) && !w.Noel.feux(D('2027-01-02')) && !w.Noel.feux(D('2026-12-25', '20')));
  }

  console.log('\n═══ 2. Le module seul ═══');
  const PAGE = '<!DOCTYPE html><html><head></head><body><div id="portal" style="display:block"><div class="header"><div class="header-brand">'
    + '<div class="header-flag"><img alt=""></div><div>Planning-Med</div></div></div><div id="tilesView"><h1 class="hello">Bonjour</h1>'
    + '<div id="myGardesHero" class="mg-hero"><div class="mg-hero-main">Samedi</div></div>'
    + '<a class="tile"><div class="tile-title">Planning</div></a><div class="tile ech-tuile verrou"><div class="tile-title">Bourse</div></div>'
    + '<a class="racc rouge">ACR</a></div></div></body></html>';
  function page(iso, html) {
    const dom = new JSDOM(html || PAGE, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://planningmedic.github.io/' });
    const w = dom.window, reseau = [];
    figerDate(w, iso); const cpt = fauxPinceau(w);
    w.fetch = (...a) => { reseau.push(a); return Promise.resolve({}); };
    w.eval(NOEL);
    return { w, cpt, reseau };
  }
  {
    const { w } = page('2026-11-26');
    await dodo(50);
    const d = w.document;
    V('hors période : pas de classe noel', !d.documentElement.classList.contains('noel'));
    V('hors période : ni style, ni décor, ni neige',
      !d.getElementById('noel-css') && !d.querySelector('.noel-chapeau,.noel-neige-logo,.noel-congere,.noel-flocons'));
    V('hors période : demarrer() répond non', w.Noel.demarrer() === false);
  }
  {
    const { w, cpt, reseau } = page('2026-12-01');
    await dodo(50);   // le module attend que la page soit prête (DOMContentLoaded)
    const d = w.document;
    V('en période : classe noel sur la page', d.documentElement.classList.contains('noel'));
    V('le style est posé une fois', d.querySelectorAll('#noel-css').length === 1);
    V('neige sur le logo (dans le cadre du logo)', !!d.querySelector('.header-flag > .noel-neige-logo'));
    V('chapeau juste après le logo', d.querySelector('.header-flag').nextElementSibling.classList.contains('noel-chapeau'));
    V('congère en tête de la carte Prochaine garde', d.getElementById('myGardesHero').firstElementChild.classList.contains('noel-congere'));
    V('une toile de neige', d.querySelectorAll('canvas.noel-flocons').length === 1);
    w.Noel.demarrer(); w.Noel.demarrer(); w.Noel.poser();
    V('sapin à côté de « Bonjour », ciel étoilé posé', !!d.querySelector('#tilesView > .noel-sapin') && !!d.querySelector('body > .noel-ciel'));
    V('neige sur la tuile et sur le raccourci, jamais sur la tuile verrouillée',
      !!d.querySelector('a.tile > .noel-cap') && !!d.querySelector('.racc > .noel-cap') && !d.querySelector('.verrou .noel-cap'));
    V('le 1er décembre : pas de guirlande', !d.querySelector('.noel-guirlande'));
    V('relancé 3 fois : toujours un seul exemplaire de chaque décor',
      ['#noel-css', '.noel-chapeau', '.noel-neige-logo', '.noel-congere', '.noel-flocons', '.noel-sapin', '.noel-ciel'].every(s => d.querySelectorAll(s).length === 1)
      && d.querySelectorAll('.noel-cap').length === 2);
    V('le texte de la carte est intact', d.querySelector('.mg-hero-main').textContent === 'Samedi');
    const decors = [...d.querySelectorAll('.noel-chapeau,.noel-neige-logo,.noel-congere,.noel-flocons,.noel-cap,.noel-sapin,.noel-ciel')];
    V('tous les décors sont cachés aux lecteurs d\'écran', decors.every(e => e.getAttribute('aria-hidden') === 'true'));
    V('aucun texte dans les décors', decors.every(e => e.textContent.trim() === ''));
    const css = d.getElementById('noel-css').textContent;
    V('tous les décors sont inertes au toucher', ['.noel-neige-logo', '.noel-chapeau', '.noel-congere', '.noel-flocons', '.noel-cap', '.noel-guirlande', '.noel-sapin', '.noel-ciel']
      .every(s => new RegExp(s.replace('.', '\\.') + '\\{[^}]*pointer-events:none').test(css)));
    /* (01/12/2026) Défaut vu en production : un dessin SVG posé avec left + right
       sans largeur garde sa largeur propre (300 px) — la congère s'arrêtait avant
       le bord droit de « Prochaine garde ». Chaque bande doit fixer sa largeur. */
    V('congère, neige des tuiles et guirlande : largeur fixée (vont jusqu\'au bord droit)',
      ['.noel-congere', '.noel-cap', '.noel-guirlande'].every(s => new RegExp(s.replace('.', '\\.') + '\\{[^}]*[;{]width:').test(css)));
    const z = +(/\.noel-flocons\{[^}]*z-index:(\d+)/.exec(css) || [])[1];
    V('la neige passe sous l\'en-tête (300) et sous les panneaux (220)', z > 0 && z < 220, z);
    await dodo(150);
    V('la neige tombe (flocons dessinés)', cpt.arc > 0, cpt);
    V('aucun appel réseau', reseau.length === 0);
    V('aucun stockage local', w.localStorage.length === 0);
    V('rien d\'écrit dans le module qui vienne d\'ailleurs (pas d\'innerHTML, pas de fetch)', !/innerHTML|fetch\(|XMLHttpRequest|localStorage/.test(NOEL));
  }
  {
    const { w } = page('2026-12-24');
    await dodo(50);
    const d = w.document, g = d.querySelectorAll('.header > .noel-guirlande');
    V('24 décembre : une guirlande sous l\'en-tête, cachée et sans texte', g.length === 1 && g[0].getAttribute('aria-hidden') === 'true' && g[0].textContent.trim() === '');
    w.Noel.poser(); w.Noel.poser();
    V('24 décembre : reposée plusieurs fois, toujours une seule guirlande', d.querySelectorAll('.noel-guirlande').length === 1);
    const ep = s => +(/height:(\d+)px/.exec(s.querySelector('.noel-cap').getAttribute('style')) || [])[1];
    const p1 = page('2026-12-01'); await dodo(50);
    V('la neige des tuiles est plus épaisse le 24 que le 1er', ep(d) > ep(p1.w.document), [ep(d), ep(p1.w.document)]);
  }
  {
    let err = null;
    try { page('2026-12-24', '<!DOCTYPE html><html><head></head><body><p>vide</p></body></html>'); } catch (e) { err = e; }
    V('page sans en-tête ni carte : aucune erreur', !err, err && err.message);
  }

  console.log('\n═══ 3. La vraie page d\'accueil ═══');
  const SRC = lire('index.html');
  V('index.html charge partage/noel.js', /<script src="partage\/noel\.js"><\/script>/.test(SRC));
  function accueil(iso, calme) {
    const vc = new VirtualConsole(); const erreurs = [];
    vc.on('jsdomError', e => erreurs.push(String(e.message).split('\n')[0]));
    let cpt;
    const dom = new JSDOM(SRC, { runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true,
      url: 'https://planningmedic.github.io/index.html',
      beforeParse(win) {
        figerDate(win, iso); cpt = fauxPinceau(win);
        const vraiRaf = win.requestAnimationFrame; cpt.raf = 0;
        win.requestAnimationFrame = cb => { cpt.raf++; return vraiRaf.call(win, cb); };
        win.matchMedia = q => ({ matches: !!calme && /reduced-motion/.test(q), addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
        win.Element.prototype.scrollIntoView = function () {};
        win.scrollTo = () => {};
        win.eval(lire('version.js'));
        win.eval(lire('partage/session.js'));
        win.eval(lire('partage/portail.js'));
        win.eval(lire('partage/rendu_equite.js'));
        win.eval(lire('partage/attente_baie.js'));
        win.eval(lire('partage/annonce_version.js'));
        win.eval(NOEL);
      } });
    const w = dom.window;
    if (!w.navigator.sendBeacon) w.navigator.sendBeacon = () => true;
    w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
    return { w, erreurs, cpt: () => cpt };
  }
  {
    const { w, erreurs, cpt } = accueil('2026-12-01');
    await dodo(300);
    const d = w.document;
    V('1er décembre : chapeau et neige sur le logo de l\'en-tête', !!d.querySelector('.header .noel-chapeau') && !!d.querySelector('.header-flag .noel-neige-logo'));
    V('congère sur la carte Prochaine garde', !!d.querySelector('#myGardesHero > .noel-congere'));
    const avant = cpt().arc;
    await dodo(150);
    V('écran du code : aucune neige ne tombe', cpt().arc === avant, cpt());
    w.eval("MY_ID='ALPHA'; MY_ROLE='mar'; MY_TUILES=[]; showPortal();");
    const fond = d.querySelector('.av-fond'); if (fond) fond.remove();   // l'annonce de version, sans rapport ici
    const a1 = cpt().arc; await dodo(1300);   // en pause, la page n'est regardée qu'une fois par seconde
    V('accueil ouvert : la neige tombe', cpt().arc > a1, cpt().arc);
    V('la congère est toujours là après l\'ouverture du portail', !!d.querySelector('#myGardesHero > .noel-congere'));
    d.getElementById('tilesView').style.display = 'none';
    await dodo(80); const a2 = cpt().arc, r2 = cpt().raf; await dodo(1500);
    V('autre rubrique ouverte : plus aucun flocon dessiné', cpt().arc === a2, cpt().arc);
    V('autre rubrique ouverte : l\'animation ne tourne plus à chaque image (batterie)', cpt().raf - r2 <= 1, cpt().raf - r2);
    V('aucune erreur de page liée à Noël', !erreurs.some(e => /noel|Noel/.test(e)), erreurs);
  }
  {
    const { w, cpt } = accueil('2026-12-10', true);
    await dodo(200);
    w.eval("MY_ID='ALPHA'; MY_ROLE='mar'; MY_TUILES=[]; showPortal();");
    await dodo(1300); const p1 = cpt().der.join(' '); await dodo(1200); const p2 = cpt().der.join(' ');
    V('« réduire les animations » : décors posés, flocons visibles mais immobiles',
      !!w.document.querySelector('.noel-chapeau') && p1.length > 0 && p1 === p2, [p1.slice(0, 60), p2.slice(0, 60)]);
  }
  {
    const { w } = accueil('2026-11-26');
    await dodo(200);
    w.eval("MY_ID='ALPHA'; MY_ROLE='mar'; MY_TUILES=[]; showPortal();");
    V('26 novembre : accueil sans aucun décor de Noël', !w.document.querySelector('.noel-chapeau,.noel-congere,.noel-flocons,.noel-cap,.noel-sapin,.noel-ciel,.noel-guirlande') && !w.document.documentElement.classList.contains('noel'));
  }

  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})();
