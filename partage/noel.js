/* ═══ HABILLAGE DE NOËL DE L'ACCUEIL (26/11/2026, v2 le 30/11/2026) ═══════════
   Du 1er décembre à la veille de la rentrée, tout seul : il disparaît le premier
   lundi qui suit le 1er janvier (4 janvier 2027, 3 janvier 2028 — décision du
   01/01/2027, avant : le 7 janvier). Le reste de l'année : rien.
   Version du 26/11 : chapeau et neige sur le logo, congère sur « Prochaine
   garde », neige qui tombe. Ajouts validés sur maquette le 30/11/2026 :
   1. neige en trois plans (fond fin et lent, devant gros et rapide), quelques
      cristaux à six branches qui tournent, vent doux qui change de sens ;
   2. neige qui s'accumule sur le haut des tuiles, de plus en plus épaisse du
      1er au 25 décembre, puis stable jusqu'à la fin ;
   3. guirlande lumineuse sous l'en-tête les 24 et 25 décembre ; quelques
      feux d'artifice le 31 décembre à partir de 18 h et le 1er janvier ;
   4. hors de l'accueil ou appli en arrière-plan : l'animation s'arrête
      vraiment (contrôle une fois par seconde au lieu de tourner à vide) ;
   5. ciel d'hiver : halo bleu glacier le jour, ciel étoilé la nuit ;
   6. un sapin à droite de « Bonjour » ; chapeau redessiné, posé sur le coin
      droit du logo.
   L'icône de l'écran d'accueil du téléphone ne change pas : iOS la fige à
   l'installation (décision du 26/11/2026).
   Toujours : inerte au toucher, aucun texte, aucun appel réseau, aucun
   stockage ; immobile si le téléphone demande moins d'animations. */
(function () {
  'use strict';
  function actif(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, j = d.getDate();
    if (m === 12) return true;
    /* Janvier : le dernier lundi passé (aujourd'hui compris) est-il le 2 ou après ? Alors c'est la rentrée. */
    return m === 1 && j - (d.getDay() + 6) % 7 < 2;
  }
  /* Épaisseur de la neige sur les tuiles : 0 le 1er décembre, 1 le 25 et après. */
  function cumul(d) {
    d = d || new Date();
    if (d.getMonth() === 0) return 1;
    return Math.min(1, Math.max(0, (d.getDate() - 1) / 24));
  }
  function guirlande(d) { d = d || new Date(); return d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25); }
  function feux(d) {
    d = d || new Date();
    return (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() >= 18) || (d.getMonth() === 0 && d.getDate() === 1);
  }

  var CSS = ''
    + '.noel .header-brand{position:relative}'
    + '.noel .header-flag{position:relative}'
    + '.noel .noel-neige-logo{position:absolute;left:0;top:0;width:100%;height:42%;pointer-events:none}'
    + '.noel .noel-chapeau{position:absolute;left:10px;top:-13px;width:32px;height:27px;transform:rotate(-10deg);'
    +   'pointer-events:none;filter:drop-shadow(0 0 .7px rgba(255,255,255,.9)) drop-shadow(0 1.5px 1.5px rgba(0,0,0,.3));z-index:2}'
    + '.noel .header.pm-h .noel-chapeau{left:11px;top:-11px;width:26px;height:22px;transform:rotate(36deg) scaleX(-1)}'
    + '.noel #myGardesHero{position:relative;overflow:visible}'
    + '.noel .noel-congere{position:absolute;left:10px;width:calc(100% - 20px);top:-7px;height:20px;pointer-events:none;'
    +   'filter:drop-shadow(0 1px 0 #C9DDF0) drop-shadow(0 3px 4px rgba(30,80,140,.28))}'
    + 'html[data-theme="dark"].noel .noel-congere{filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));opacity:.92}'
    /* 2. neige sur les tuiles */
    + '.noel #tilesView .tile,.noel #tilesView .racc{position:relative}'
    + '.noel .noel-cap{position:absolute;left:9px;width:calc(100% - 18px);pointer-events:none;z-index:1;'
    +   'filter:drop-shadow(0 1px 0 #C9DDF0) drop-shadow(0 2px 3px rgba(30,80,140,.22))}'
    + 'html[data-theme="dark"].noel .noel-cap{filter:drop-shadow(0 1px 2px rgba(0,0,0,.5));opacity:.9}'
    /* 3. guirlande */
    + '.noel .header{overflow:visible}'
    + '.noel .noel-guirlande{position:absolute;left:0;width:100%;bottom:-11px;height:16px;pointer-events:none;z-index:1}'
    + '.noel .noel-guirlande circle{animation:noelBrille 1.8s ease-in-out infinite}'
    + '@keyframes noelBrille{0%,100%{opacity:1}50%{opacity:.35}}'
    + '@media (prefers-reduced-motion:reduce){.noel .noel-guirlande circle{animation:none}}'
    /* 5. ciel d'hiver : halo glacier le jour, ciel étoilé la nuit */
    + 'html.noel:not([data-theme="dark"]){--riv-h1:#9ED3F2;--riv-h2:#E6F4FC}'
    + 'html[data-theme="dark"].noel{--riv-h1:#2A5299;--riv-h2:#102347}'
    + '.noel-ciel{position:fixed;left:0;right:0;top:0;height:60vh;z-index:-1;pointer-events:none;display:none;'
    +   '-webkit-mask-image:linear-gradient(#000 45%,transparent);mask-image:linear-gradient(#000 45%,transparent)}'
    + 'html[data-theme="dark"] .noel-ciel{display:block}'
    + '.noel-ciel svg{width:100%;height:100%}'
    + '.noel-ciel .sc{animation:noelBrille 3.2s ease-in-out infinite}'
    /* 6. sapin à côté de « Bonjour » */
    + '.noel #tilesView{position:relative}'
    + '.noel .noel-sapin{position:absolute;right:2px;top:-10px;width:50px;height:64px;pointer-events:none;'
    +   'filter:drop-shadow(0 4px 5px rgba(15,40,30,.25))}'
    + '.noel .noel-sapin .lu{animation:noelBrille 1.6s ease-in-out infinite}'
    + '.noel .noel-sapin .et{animation:noelEtoile 2.4s ease-in-out infinite;transform-origin:25px 7px;transform-box:view-box}'
    + '@keyframes noelEtoile{0%,100%{filter:drop-shadow(0 0 1.5px #FDE68A)}50%{filter:drop-shadow(0 0 5px #FBBF24)}}'
    + '@media (prefers-reduced-motion:reduce){.noel-ciel .sc,.noel .noel-sapin .lu,.noel .noel-sapin .et{animation:none}}'
    + '.noel-flocons{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:210}';

  /* (30/11/2026) Chapeau redessiné : volume, revers en fourrure, pompon duveteux. */
  var CHAPEAU = '<svg class="noel-chapeau" viewBox="0 0 40 34" aria-hidden="true">'
    + '<defs><linearGradient id="nc-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EF3B4F"/><stop offset=".55" stop-color="#C8102E"/><stop offset="1" stop-color="#8A0A1C"/></linearGradient><radialGradient id="nc-f" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#F1F5F9"/><stop offset="1" stop-color="#CBD8E6"/></radialGradient><linearGradient id="nc-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#EEF3F8"/><stop offset="1" stop-color="#C4D2E2"/></linearGradient></defs><path d="M5 25 C6 16 10 8 18 5 C25 2.5 31 4 34 9 C36 12.5 36.5 17 35 21 C33.5 17.5 31.5 15 29 14.5 C25 14 23 18 22.5 25 Z" fill="url(#nc-r)"/><path d="M29 14.5 C31.5 15 33.5 17.5 35 21 C35.6 18 35.4 15 34.2 12.5 C32.6 12.8 30.6 13.5 29 14.5 Z" fill="#6E0715" opacity=".55"/><path d="M9 21 C10 14 13.5 9 19 6.8" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.4" stroke-linecap="round"/><path d="M22.5 25 C23 19 24.5 15.5 27.5 14.6" fill="none" stroke="#5E0610" stroke-opacity=".35" stroke-width="1.2" stroke-linecap="round"/><path d="M3 23.6 Q14 21.4 26.5 23 L26.5 29 Q14 27.6 3 30 Q1.2 26.8 3 23.6 Z" fill="#000" opacity=".12" transform="translate(0 1)"/><path d="M3 23.6 Q14 21.4 26.5 23 Q28.2 26 26.5 29 Q14 27.6 3 30 Q1.2 26.8 3 23.6 Z" fill="url(#nc-b)"/><g fill="#fff"><circle cx="4" cy="22.6" r="1.7"/><circle cx="6.6" cy="22.950000000000003" r="1.7"/><circle cx="9.2" cy="22.6" r="1.7"/><circle cx="11.8" cy="22.950000000000003" r="1.7"/><circle cx="14.4" cy="22.6" r="1.7"/><circle cx="17" cy="22.950000000000003" r="1.7"/><circle cx="19.6" cy="22.6" r="1.7"/><circle cx="22.2" cy="22.950000000000003" r="1.7"/><circle cx="24.8" cy="22.6" r="1.7"/></g><circle cx="35.2" cy="22.4" r="4.3" fill="url(#nc-f)"/><g fill="#fff"><circle cx="32" cy="20.6" r="1.3"/><circle cx="34.6" cy="18.3" r="1.3"/><circle cx="37.6" cy="19.4" r="1.2"/><circle cx="39" cy="22.6" r="1.1"/></g><g fill="#D6E1EC"><circle cx="37.8" cy="25.6" r="1.1"/><circle cx="35" cy="26.6" r="1.2"/><circle cx="32.2" cy="25" r="1"/></g></svg>';
  var NEIGE_LOGO = '<svg class="noel-neige-logo" viewBox="0 0 34 14" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M0 0 H34 V6 C31 8 29 6 27 7.5 C25 9 24 12 22 11 C20 10 20 7 17 7.5 C14 8 13 10 10 9 C7 8 6 6 3 7 C2 7.5 1 7 0 6.5 Z" fill="#fff"/></svg>';
  var CONGERE = '<svg class="noel-congere" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M0 12 C10 4 30 2 55 5 C80 8 95 3 125 3 C155 3 170 7 200 5 C230 3 255 2 280 5 C292 6 298 9 300 12 '
    + 'L300 13 C290 14 282 13 276 14 C272 15 271 19 268 19 C265 19 265 15 260 14 C220 13 180 14 140 13 '
    + 'C120 13 112 14 108 15 C105 16 105 20 101 20 C97 20 98 16 94 14 C70 13 40 14 20 13 C12 13 4 14 0 13 Z" fill="#fff"/></svg>';

  /* Hasard reproductible : chaque tuile garde la même forme de neige d'un jour à l'autre. */
  function hasard(g) { return function () { g = (g * 9301 + 49297) % 233280; return g / 233280; }; }

  /* Couche de neige sur une tuile : bosses douces au-dessus, une ou deux coulures. */
  function chapeauTuile(i, e) {
    var h = Math.round(4 + 9 * e), r = hasard(17 + i * 31), n = 6, pas = 100 / n, haut = [], k, d = '';
    for (k = 0; k <= n; k++) haut.push(+(20 - (0.45 + 0.55 * r()) * 20 * (k === 0 || k === n ? 0.5 : 1)).toFixed(1));
    d = 'M0 20 L0 ' + haut[0];
    for (k = 1; k <= n; k++) {
      var x0 = (k - 1) * pas, x1 = k * pas;
      d += ' C' + (x0 + pas * 0.3).toFixed(1) + ' ' + (Math.min(haut[k - 1], haut[k]) - 3).toFixed(1) + ' '
        + (x1 - pas * 0.3).toFixed(1) + ' ' + (Math.min(haut[k - 1], haut[k]) - 3).toFixed(1) + ' ' + x1.toFixed(1) + ' ' + haut[k];
      }
    var c1 = 18 + r() * 25, c2 = 58 + r() * 25;
    d += ' L100 20 L' + (c2 + 3).toFixed(1) + ' 20 C' + (c2 + 2).toFixed(1) + ' 27 ' + (c2 - 2).toFixed(1) + ' 27 ' + (c2 - 3).toFixed(1) + ' 20'
      + ' L' + (c1 + 2).toFixed(1) + ' 20 C' + (c1 + 1.5).toFixed(1) + ' 24 ' + (c1 - 1.5).toFixed(1) + ' 24 ' + (c1 - 2).toFixed(1) + ' 20 Z';
    return '<svg class="noel-cap" viewBox="0 0 100 27" preserveAspectRatio="none" aria-hidden="true" style="top:-'
      + Math.round(h * 0.62) + 'px;height:' + Math.round(h * 27 / 20) + 'px"><path d="' + d + '" fill="#fff"/></svg>';
  }


  var SAPIN = '<svg class="noel-sapin" viewBox="0 0 50 64" aria-hidden="true"><defs>'
    + '<linearGradient id="noel-sv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2E9E62"/><stop offset=".55" stop-color="#18784A"/><stop offset="1" stop-color="#0E5233"/></linearGradient></defs>'
    + '<rect x="21.5" y="52" width="7" height="8" rx="1.5" fill="#7C4A26"/>'
    + '<ellipse cx="25" cy="60.5" rx="15" ry="2.2" fill="#fff" opacity=".9"/>'
    + '<path d="M25 30 L44 54 Q25 57 6 54 Z" fill="url(#noel-sv)"/>'
    + '<path d="M25 19 L40 41 Q25 44 10 41 Z" fill="url(#noel-sv)"/>'
    + '<path d="M25 9 L35 28 Q25 31 15 28 Z" fill="url(#noel-sv)"/>'
    + '<path d="M6 54 Q25 57 44 54 Q40 51 36 53 Q31 51 25 53 Q19 51 14 53 Q10 51 6 54 Z" fill="#fff"/>'
    + '<path d="M10 41 Q25 44 40 41 Q37 38.5 33 40.3 Q29 38.5 25 40.3 Q21 38.5 17 40.3 Q13 38.5 10 41 Z" fill="#fff"/>'
    + '<path d="M15 28 Q25 31 35 28 Q32 25.8 29 27.3 Q25 25.8 21 27.3 Q18 25.8 15 28 Z" fill="#fff"/>'
    + '<path d="M12 47 Q25 52 39 46" fill="none" stroke="#FDE68A" stroke-width=".7" opacity=".8"/>'
    + '<path d="M15 34 Q25 38 36 33" fill="none" stroke="#FDE68A" stroke-width=".7" opacity=".8"/>'
    + '<circle class="lu" cx="15" cy="48.6" r="1.9" fill="#E11D48"/><circle class="lu" cx="24" cy="50.6" r="1.9" fill="#F59E0B" style="animation-delay:-.5s"/>'
    + '<circle class="lu" cx="33" cy="48.6" r="1.9" fill="#2563EB" style="animation-delay:-1s"/><circle class="lu" cx="19" cy="35.8" r="1.7" fill="#F59E0B" style="animation-delay:-.3s"/>'
    + '<circle class="lu" cx="30" cy="35.6" r="1.7" fill="#E11D48" style="animation-delay:-1.2s"/><circle class="lu" cx="25" cy="22" r="1.6" fill="#2563EB" style="animation-delay:-.8s"/>'
    + '<path class="et" d="M25 1.5 L26.6 5.3 L30.6 5.5 L27.5 8 L28.6 12 L25 9.8 L21.4 12 L22.5 8 L19.4 5.5 L23.4 5.3 Z" fill="#FBBF24" stroke="#FDE68A" stroke-width=".5"/>'
    + '</svg>';

  /* Ciel étoilé de la nuit : étoiles fixes, une sur trois scintille. */
  function ciel() {
    var W = Math.round(window.innerWidth || 390), H = Math.round((window.innerHeight || 760) * 0.6), r = hasard(7), et = '', k,
      n = Math.min(140, Math.round(W * H / 2600));
    for (k = 0; k < n; k++) {
      var x = (r() * W).toFixed(1), y = (r() * H).toFixed(1), t = (0.6 + r() * 1.1).toFixed(2), sc = k % 3 === 0;
      et += '<circle' + (sc ? ' class="sc" style="animation-delay:-' + (r() * 3.2).toFixed(2) + 's"' : '') + ' cx="' + x + '" cy="' + y + '" r="' + t + '" fill="#fff" opacity="' + (0.55 + r() * 0.45).toFixed(2) + '"/>';
    }
    for (k = 0; k < 4; k++) {   /* quatre étoiles plus brillantes, en croix */
      var bx = r() * W, by = 20 + r() * H * 0.6, L = 5 + r() * 3;
      et += '<g class="sc" style="animation-delay:-' + (k * 0.8) + 's" stroke="#fff" stroke-width=".8" stroke-linecap="round">'
        + '<line x1="' + (bx - L).toFixed(1) + '" y1="' + by.toFixed(1) + '" x2="' + (bx + L).toFixed(1) + '" y2="' + by.toFixed(1) + '"/>'
        + '<line x1="' + bx.toFixed(1) + '" y1="' + (by - L).toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + (by + L).toFixed(1) + '"/>'
        + '<circle cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="1.6" fill="#fff" stroke="none"/></g>';
    }
    return '<div class="noel-ciel" aria-hidden="true"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMin slice">' + et + '</svg></div>';
  }

  var COULEURS = ['#E11D48', '#F59E0B', '#16A34A', '#2563EB'];
  function poserGuirlande(entete) {
    var vieille = entete.querySelector('.noel-guirlande'); if (vieille) vieille.parentNode.removeChild(vieille);
    var L = entete.clientWidth || 390, pas = 26, n = Math.max(6, Math.round(L / pas)), s = L / n, k, fil = 'M0 2', ampoules = '';
    for (k = 0; k < n; k++) fil += ' Q' + (k * s + s / 2).toFixed(1) + ' 9 ' + ((k + 1) * s).toFixed(1) + ' 2';
    for (k = 0; k < n; k++) {
      var x = (k * s + s / 2).toFixed(1);
      ampoules += '<rect x="' + (x - 1.6) + '" y="4.2" width="3.2" height="2.6" rx=".6" fill="#475569"/>'
        + '<circle cx="' + x + '" cy="9.6" r="3.3" fill="' + COULEURS[k % 4] + '" style="animation-delay:-' + ((k * 0.47) % 1.8).toFixed(2)
        + 's;filter:drop-shadow(0 0 3px ' + COULEURS[k % 4] + ')"/>';
    }
    entete.insertAdjacentHTML('beforeend', '<svg class="noel-guirlande" viewBox="0 0 ' + L + ' 16" preserveAspectRatio="none" aria-hidden="true">'
      + '<path d="' + fil + '" fill="none" stroke="#334155" stroke-width="1.1"/>' + ampoules + '</svg>');
    entete.setAttribute('data-noel-l', String(L));
  }

  /* Pose (ou repose) les décors ; sans effet s'ils sont déjà là. */
  function poser() {
    var doc = document, maint = new Date();
    var flag = doc.querySelector('.header-flag');
    if (flag && !flag.querySelector('.noel-neige-logo')) {
      flag.insertAdjacentHTML('beforeend', NEIGE_LOGO);
      flag.insertAdjacentHTML('afterend', CHAPEAU);
    }
    var hero = doc.getElementById('myGardesHero');
    if (hero && !hero.querySelector('.noel-congere')) hero.insertAdjacentHTML('afterbegin', CONGERE);
    if (!doc.querySelector('.noel-ciel') && doc.body) doc.body.insertAdjacentHTML('afterbegin', ciel());
    var tv = doc.getElementById('tilesView');
    if (tv && tv.querySelector('.hello') && !tv.querySelector('.noel-sapin')) tv.insertAdjacentHTML('afterbegin', SAPIN);
    var e = cumul(maint), tuiles = doc.querySelectorAll('#tilesView .tile, #tilesView .racc');
    for (var i = 0; i < tuiles.length; i++) {
      var t = tuiles[i];
      if (t.querySelector('.noel-cap') || /\bverrou\b/.test(t.className)) continue;
      t.insertAdjacentHTML('afterbegin', chapeauTuile(i, e));
    }
    var entete = doc.querySelector('.header');
    if (entete && guirlande(maint)) {
      var g = entete.querySelector('.noel-guirlande');
      if (!g || entete.getAttribute('data-noel-l') !== String(entete.clientWidth || 390)) poserGuirlande(entete);
    }
  }

  function surAccueil() {
    var p = document.getElementById('portal'), t = document.getElementById('tilesView');
    return !!(p && t && p.style.display !== 'none' && t.style.display !== 'none');
  }

  /* 1. Trois plans de neige + 3. feux d'artifice, sur une seule toile. */
  var PLANS = [
    { n: 34, r: [0.6, 1.2], v: [0.18, 0.32], a: [0.35, 0.55], vent: 0.5 },
    { n: 24, r: [1.3, 2.2], v: [0.38, 0.62], a: [0.6, 0.85], vent: 0.9 },
    { n: 9,  r: [2.6, 4.2], v: [0.7, 1.05],  a: [0.85, 1],   vent: 1.4, cristal: 0.6 }
  ];
  function flocons() {
    if (document.querySelector('.noel-flocons')) return;
    var c = document.createElement('canvas');
    c.className = 'noel-flocons'; c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    var x = c.getContext && c.getContext('2d');
    if (!x) return;
    var L = 0, H = 0, r = Math.min(window.devicePixelRatio || 1, 2), F = [], P = [], vide = true, avant = 0, prochain = 0;
    function taille() {
      L = c.clientWidth || window.innerWidth || 390; H = c.clientHeight || window.innerHeight || 760;
      c.width = L * r; c.height = H * r; x.setTransform(r, 0, 0, r, 0, 0);
    }
    taille(); window.addEventListener('resize', taille);
    var echelle = Math.min(1.3, Math.max(0.6, L * H / (390 * 760)));
    PLANS.forEach(function (p, plan) {
      for (var i = 0; i < Math.round(p.n * echelle); i++) {
        F.push({ plan: plan, x: Math.random() * L, y: Math.random() * H,
          t: p.r[0] + Math.random() * (p.r[1] - p.r[0]), v: p.v[0] + Math.random() * (p.v[1] - p.v[0]),
          a: p.a[0] + Math.random() * (p.a[1] - p.a[0]), p: Math.random() * 6.28,
          cr: p.cristal && Math.random() < p.cristal, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.02 });
      }
    });
    var calme = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function cristal(f, co) {
      var R = f.t * 1.9;
      x.save(); x.translate(f.x, f.y); x.rotate(f.rot);
      x.strokeStyle = 'rgba(' + co + ',' + f.a + ')'; x.lineWidth = 0.9; x.lineCap = 'round';
      x.beginPath();
      for (var b = 0; b < 6; b++) {
        var an = b * Math.PI / 3, ca = Math.cos(an), sa = Math.sin(an);
        x.moveTo(0, 0); x.lineTo(ca * R, sa * R);
        var m = R * 0.55, bx = ca * m, by = sa * m, q = R * 0.32;
        x.moveTo(bx, by); x.lineTo(bx + Math.cos(an + 0.7) * q, by + Math.sin(an + 0.7) * q);
        x.moveTo(bx, by); x.lineTo(bx + Math.cos(an - 0.7) * q, by + Math.sin(an - 0.7) * q);
      }
      x.stroke(); x.restore();
    }
    function bouquet() {
      var cx = L * (0.15 + Math.random() * 0.7), cy = H * (0.12 + Math.random() * 0.14),
        teintes = ['255,207,116', '244,88,107', '255,255,255', '124,196,240'], tt = teintes[Math.floor(Math.random() * 4)];
      for (var i = 0; i < 60; i++) {
        var an = Math.random() * 6.283, vi = 1.6 + Math.random() * 2.8;
        P.push({ x: cx, y: cy, vx: Math.cos(an) * vi, vy: Math.sin(an) * vi, vie: 1, co: Math.random() < 0.8 ? tt : '255,255,255' });
      }
    }
    function dessin(bouger, maint) {
      var dt = avant ? Math.min(3, (maint - avant) / 16.7) : 1; avant = maint;
      x.clearRect(0, 0, L, H); vide = false;
      var sombre = document.documentElement.getAttribute('data-theme') === 'dark';
      var vent = Math.sin(maint / 9000) * 0.55 + Math.sin(maint / 2300) * 0.18;
      for (var k = 0; k < F.length; k++) {
        var f = F[k], pl = PLANS[f.plan];
        if (bouger) {
          f.y += f.v * dt; f.p += 0.012 * dt; f.x += (Math.sin(f.p) * 0.3 + vent * pl.vent) * dt; f.rot += f.vr * dt;
          if (f.y > H + 6) { f.y = -6; f.x = Math.random() * L; }
          if (f.x > L + 6) f.x = -6; else if (f.x < -6) f.x = L + 6;
        }
        var co = sombre ? '255,255,255' : (f.plan === 0 ? '170,200,230' : '140,178,216');
        if (f.cr) cristal(f, co);
        else { x.beginPath(); x.arc(f.x, f.y, f.t, 0, 6.283); x.fillStyle = 'rgba(' + co + ',' + f.a + ')'; x.fill(); }
      }
      if (bouger && feux(new Date())) {
        if (maint > prochain) { bouquet(); prochain = maint + 1800 + Math.random() * 1800; }
        for (var j = P.length - 1; j >= 0; j--) {
          var q = P[j];
          q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 0.035 * dt; q.vx *= 0.985; q.vy *= 0.985; q.vie -= 0.012 * dt;
          if (q.vie <= 0) { P.splice(j, 1); continue; }
          x.beginPath(); x.arc(q.x, q.y, 2.2 * (0.5 + q.vie / 2), 0, 6.283); x.fillStyle = 'rgba(' + q.co + ',' + q.vie.toFixed(2) + ')'; x.fill();
        }
      }
    }
    var raf = window.requestAnimationFrame || function (cb) { return setTimeout(cb, 40); };
    var minuteur = 0;
    (function boucle() {
      var maint = Date.now();
      if (document.hidden || !surAccueil()) {
        if (!vide) { x.clearRect(0, 0, L, H); vide = true; }
        avant = 0; setTimeout(boucle, 1000); return;   /* en pause : un coup d'œil par seconde, rien d'autre */
      }
      if (maint - minuteur > 1000) { minuteur = maint; poser(); }   /* tuiles chargées après coup, guirlande après rotation */
      if (calme) { if (vide) dessin(false, maint); setTimeout(boucle, 1000); return; }
      dessin(true, maint);
      raf(boucle);
    })();
  }

  function demarrer(d) {
    if (!actif(d)) return false;
    document.documentElement.classList.add('noel');
    if (!document.getElementById('noel-css')) {
      var st = document.createElement('style'); st.id = 'noel-css'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    poser(); flocons();
    return true;
  }

  window.Noel = { actif: actif, demarrer: demarrer, poser: poser, cumul: cumul, guirlande: guirlande, feux: feux };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { demarrer(); });
  else demarrer();
})();
