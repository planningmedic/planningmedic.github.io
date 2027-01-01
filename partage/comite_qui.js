/* ═══ QUI, AU COMITÉ ? (25/12/2026 — décision du responsable) ═══════════════
   Le code du comité est commun à ses membres : TRACES disait « comité », jamais lequel.
   Après le code, la page demande « Qui êtes-vous ? » ; les initiales choisies partent avec
   chaque geste et TRACES note « comité (AB) ».
   C'est une DÉCLARATION, pas une preuve d'identité : rien n'empêche de toucher les
   initiales d'un autre. Le serveur n'accepte que des initiales de la liste.
   La liste vit dans le classeur (CONFIG / COMITE_MEMBRES), jamais ici : le dépôt est
   public. Liste vide ou absente = pas de question, tout marche comme avant.
   Le choix est gardé dans l'onglet (sessionStorage) : recharger ne redemande pas,
   retaper le code redemande. Pages : admin.html et staff.html. */
(function (w) {
  'use strict';
  var CLE = 'comiteQui', liste = [], choix = '', avant = null, apres = null, pastille = null;
  function propre(l) {
    return (Array.isArray(l) ? l : []).map(function (x) { return String(x == null ? '' : x).trim().toUpperCase(); })
      .filter(function (x, i, t) { return /^[A-Z]{2,4}$/.test(x) && t.indexOf(x) === i; });
  }
  function lu() { try { return sessionStorage.getItem(CLE) || ''; } catch (e) { return ''; } }
  function poser(v) { choix = v; try { sessionStorage.setItem(CLE, v); } catch (e) {} peindre(); }
  function actuel() { return liste.indexOf(choix) >= 0 ? choix : ''; }

  function styles() {
    if (document.getElementById('cqStyles')) return;
    var s = document.createElement('style'); s.id = 'cqStyles';
    s.textContent =
      '.cq-fond{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px;background:linear-gradient(135deg,#0F172A 0%,#1a0508 100%)}'
      + '.cq-boite{background:var(--white,#fff);color:var(--ink,#0F172A);border-radius:20px;padding:44px 40px;width:470px;max-width:100%;box-sizing:border-box;text-align:center;font-family:"DM Sans",sans-serif;box-shadow:0 8px 32px rgba(0,0,0,.12)}'
      + '.cq-logo{width:48px;height:48px;border-radius:12px;display:block;margin:0 auto 20px;box-shadow:0 4px 12px rgba(206,17,38,.3)}'
      + '.cq-titre{font-size:22px;font-weight:700;margin-bottom:4px}.cq-sous{font-size:14px;color:var(--ink-3,#475569);margin-bottom:26px}'
      + '.cq-grille{display:grid;grid-template-columns:1fr 1fr;gap:12px}'
      + '.cq-b{border:2px solid var(--line,#E2E8F0);background:var(--white,#fff);color:var(--ink,#0F172A);border-radius:14px;padding:24px 0;font:inherit;font-size:27px;font-weight:700;letter-spacing:.02em;cursor:pointer}'
      + '.cq-b:hover,.cq-b:focus-visible{border-color:var(--red,#CE1126);color:var(--red,#CE1126);outline:none}'
      + '.cq-choix{position:relative;order:9;flex:none}'
      + '.cq-pil{height:34px;padding:0 12px;border:1px solid var(--red,#CE1126);border-radius:999px;background:var(--white,#fff);color:var(--red,#CE1126);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;white-space:nowrap}'
      + '.cq-menu{position:absolute;top:calc(100% + 6px);right:0;min-width:190px;z-index:400;background:var(--white,#fff);border:1px solid var(--line,#E2E8F0);border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.16);padding:5px}'
      + '.cq-menu[hidden]{display:none}.cq-tete{font-size:11px;font-weight:700;color:var(--ink-3,#475569);padding:6px 9px 4px;text-align:left}'
      + '.cq-item{display:flex;justify-content:space-between;width:100%;border:0;background:none;color:var(--ink,#0F172A);font:inherit;font-size:14px;font-weight:700;padding:8px 9px;border-radius:8px;cursor:pointer}'
      + '.cq-item:hover,.cq-item:focus-visible{background:var(--line-light,#F1F5F9);outline:none}';
    document.head.appendChild(s);
  }

  /* L'écran « Qui êtes-vous ? ». La promesse se résout au choix ; il n'y a pas d'autre sortie. */
  function demander() {
    styles();
    return new Promise(function (ok) {
      var f = document.createElement('div'); f.className = 'cq-fond'; f.id = 'cqFond';
      f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true'); f.setAttribute('aria-labelledby', 'cqTitre');
      f.innerHTML = '<div class="cq-boite"><img class="cq-logo" src="assets/logo.png" alt=""><div class="cq-titre" id="cqTitre">Qui êtes-vous ?</div>'
        + '<div class="cq-sous">Vos initiales seront notées avec chaque modification.</div><div class="cq-grille"></div></div>';
      var g = f.querySelector('.cq-grille');
      liste.forEach(function (m) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'cq-b'; b.textContent = m;
        b.addEventListener('click', function () { f.remove(); poser(m); ok(m); });
        g.appendChild(b);
      });
      f.addEventListener('keydown', function (e) {   // le clavier reste dans l'écran : la page est déjà chargée derrière
        if (e.key !== 'Tab') return;
        var bs = g.querySelectorAll('.cq-b'), a = bs[0], z = bs[bs.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      });
      document.body.appendChild(f);
      g.firstChild.focus();
    });
  }

  /* Les initiales en haut à droite ; un clic ouvre la liste. */
  function monter() {
    var h = document.querySelector('.header .header-right');
    if (!h || pastille) return;
    styles();
    pastille = document.createElement('div'); pastille.className = 'cq-choix'; pastille.id = 'cqChoix';
    pastille.innerHTML = '<button type="button" class="cq-pil" id="cqPil" aria-haspopup="true" aria-expanded="false" title="Changer de personne"></button><div class="cq-menu" id="cqMenu" hidden></div>';
    h.appendChild(pastille);
    pastille.querySelector('.cq-pil').addEventListener('click', function () { ouvrirMenu(pastille.querySelector('.cq-menu').hidden); });
    document.addEventListener('click', function (e) { if (!pastille.contains(e.target)) ouvrirMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ouvrirMenu(false); });
  }
  function ouvrirMenu(oui) {
    pastille.querySelector('.cq-menu').hidden = !oui;
    pastille.querySelector('.cq-pil').setAttribute('aria-expanded', oui ? 'true' : 'false');
  }
  function peindre() {
    monter();
    if (!pastille) return;
    var q = actuel(), menu = pastille.querySelector('.cq-menu');
    pastille.style.display = q ? '' : 'none';
    pastille.querySelector('.cq-pil').textContent = q + ' ▾';
    menu.innerHTML = '<div class="cq-tete">Changer de personne</div>';
    liste.forEach(function (m) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cq-item'; b.textContent = m;
      if (m === q) { var c = document.createElement('span'); c.textContent = '✓'; b.appendChild(c); }
      b.addEventListener('click', function () { changer(m); });
      menu.appendChild(b);
    });
  }
  /* Ce qui attend encore d'être enregistré appartient à la personne d'AVANT : `avant` l'envoie
     d'abord, et le changement n'a lieu que si tout est parti. */
  async function changer(m) {
    ouvrirMenu(false);
    if (m === actuel()) return true;
    if (avant) { var pret = false; try { pret = await avant(); } catch (e) {} if (pret === false) return false; }
    poser(m);
    if (apres) { try { apres(m); } catch (e) {} }
    return true;
  }

  w.ComiteQui = {
    /* l : la liste du serveur. o.redemander : code retapé → on repose la question.
       o.avant : fonction (async) appelée avant un changement ; false = on ne change pas.
       o.apres : fonction appelée après un changement (01/01/2027, statistiques d'usage). */
    ouvrir: function (l, o) {
      o = o || {}; liste = propre(l); avant = o.avant || null; apres = o.apres || null;
      choix = o.redemander ? '' : lu();
      if (!liste.length) return Promise.resolve('');
      if (actuel()) { peindre(); return Promise.resolve(actuel()); }
      return demander();
    },
    actuel: actuel,
    changer: changer,
  };
})(window);
