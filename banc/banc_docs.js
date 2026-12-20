/* ═══════════════════════════════════════════════════════════════════════
   BANC DOCUMENTAIRE — 2026-08-10
   Reprend à la machine des vérifications que le cahier de tests demandait
   À LA MAIN, et qui sont fastidieuses autant qu'automatisables :
     · T150 — concordance des numéros de version entre les pages et les guides
     · T151 — tous les liens internes des guides pointent vers quelque chose
   Plus deux règles du projet qui n'étaient contrôlées par rien :
     · le vocabulaire technique interdit dans les guides destinés aux MARs
       et au comité (règle : « toujours le geste, jamais le mécanisme ») ;
     · la présence du bloc « En 2 minutes » que ces guides doivent porter.

   POURQUOI CE FICHIER. Le cahier comptait 179 tests dont 144 à faire à la
   main. Chaque test repris ici est du temps rendu — et surtout une
   vérification qui, faite par la machine, ne sera plus jamais oubliée.
   ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

let ok = 0, ko = 0;
function V(nom, cond, detail) {
  if (cond) { ok++; console.log('  ✓ ' + nom); }
  else { ko++; console.log('  ✗ ' + nom + (detail !== undefined ? '  → ' + JSON.stringify(detail).slice(0, 240) : '')); }
}
const lire = (f) => fs.readFileSync(path.join('..', f), 'utf8');
const texte = (h) => h.replace(/<!--[\s\S]*?-->/g, ' ')
                      .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
                      .replace(/<[^>]+>/g, ' ')
                      .replace(/\s+/g, ' ');

const GUIDES = ['docs/guide-mar.html', 'docs/guide-comite.html'];
const PAGES  = ['planning.html', 'index.html', 'admin.html', 'indispos.html', 'staff.html'];
const DOCS   = fs.readdirSync('../docs').filter(f => f.endsWith('.html')).map(f => 'docs/' + f);

console.log('\n═══ 1. Concordance des numéros de version (remplace T150) ═══');
{
  /* (14/08/2026) Le marqueur vivait dans 5 fichiers, recopié à la main : ce
     test comparait les 5 copies entre elles. Il n'y a plus de copies — le
     numéro vit dans version.js. Ce qui doit être vérifié a changé : que
     chaque page AFFICHEUSE se branche sur la source, et qu'aucune ne
     réintroduise un numéro en dur (l'erreur reviendrait sans bruit). */
  const AFFICHEUSES = ['admin.html', 'index.html', 'maintenance.html',
                       'docs/guide-comite.html', 'docs/guide-mar.html', 'docs/roadmap.html'];
  const vjs = lire('version.js');
  const src = vjs.match(/window\.SITE_VERSION = '(v[\d.]+)'/);
  V('version.js est la source unique', !!src, src && src[1]);
  /* (03/09/2026) Le troisième chiffre est ADMIS. La règle de nommage le prévoit
     depuis toujours — petit correctif = 3e chiffre — mais ce contrôle ne
     tolérait que deux composants : livrer un v10.7.1 faisait tomber le banc
     pour un motif de forme, sur un numéro conforme à la règle. Ce qui doit
     rester vrai : un numéro lisible, deux ou trois nombres, rien d'autre. */
  V('la version a la forme vX.Y ou vX.Y.Z', !!src && /^v\d+\.\d+(\.\d+)?$/.test(src[1]), src && src[1]);
  V('un numéro mal formé serait refusé',
    !/^v\d+\.\d+(\.\d+)?$/.test('v10.7.1.2') && !/^v\d+\.\d+(\.\d+)?$/.test('10.7'));
  AFFICHEUSES.forEach(f => {
    const h = lire(f);
    V(`${f} charge version.js`, /src="\.?\.?\/?version\.js"/.test(h));
    V(`${f} a un emplacement data-version`, /data-version/.test(h));
    /* Un numéro EN DUR se reconnaît à sa présence dans du texte affiché :
       > v1.35 < ou 'v1.35'. Les mentions en commentaire d'historique
       (« (12/08/2026, v1.31.4) ») restent légitimes et ne comptent pas. */
    const enDur = (h.match(/>\s*v\d+\.\d+[^<]*</g) || [])
      .concat(h.match(/(?:const|let|var)\s+SITE_VERSION\s*=\s*'v[\d.]+'/g) || []);
    V(`${f} n'écrit aucun numéro en dur`, enDur.length === 0, enDur.slice(0, 3));
  });
  console.log('    version courante : ' + (src && src[1]));

  /* Le test ci-dessus lit du texte. Il ne prouve PAS que le numero s'affiche :
     une page peut charger version.js et n'avoir aucun emplacement atteint (id
     mal place, element cree apres coup). On execute donc reellement la source
     unique dans chaque page et on regarde ce que l'utilisateur verrait. */
  AFFICHEUSES.forEach(f => {
    const vc = new VirtualConsole();
    const dom = new JSDOM(lire(f), { runScripts: 'outside-only', virtualConsole: vc });
    dom.window.eval(vjs);                      // ce que fait la balise <script src="version.js">
    /* Dans un navigateur, la source s'execute PENDANT l'analyse de la page :
       les emplacements situes plus bas n'existent pas encore, d'ou l'attente
       de la fin du chargement. On la simule, sinon le test mesurerait autre
       chose que ce que voit l'utilisateur. */
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    const cibles = [...dom.window.document.querySelectorAll('[data-version]')];
    V(`${f} : le numero s'affiche vraiment (${cibles.length} emplacement(s))`,
      cibles.length > 0 && cibles.every(e => e.textContent === src[1]),
      cibles.map(e => e.textContent));
  });
}

console.log('\n═══ 2. Liens internes et liens de page (remplace T151) ═══');
{
  const casses = [];
  const ancresManquantes = [];
  DOCS.concat(PAGES).forEach(f => {
    let h; try { h = lire(f); } catch (e) { return; }
    const ids = new Set([...h.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
    const noms = new Set([...h.matchAll(/name="([^"]+)"/g)].map(m => m[1]));
    [...h.matchAll(/href="#([^"]+)"/g)].forEach(m => {
      if (m[1] && m[1] !== 'top' && !ids.has(m[1]) && !noms.has(m[1])) ancresManquantes.push(f + ' → #' + m[1]);
    });
    [...h.matchAll(/href="([A-Za-z0-9_\-./]+\.html)"/g)].forEach(m => {
      const rel = m[1];
      if (/^https?:/.test(rel)) return;
      const depuis = path.dirname(path.join('..', f));
      if (!fs.existsSync(path.join(depuis, rel)) && !fs.existsSync(path.join('..', rel))) casses.push(f + ' → ' + rel);
    });
  });
  V('aucun lien vers une page inexistante', casses.length === 0, casses.slice(0, 10));
  V('aucune ancre interne pointant dans le vide', ancresManquantes.length === 0, ancresManquantes.slice(0, 10));
  console.log('    ' + (DOCS.length + PAGES.length) + ' fichiers inspectés');
}

console.log('\n═══ 3. Vocabulaire technique interdit dans les guides ═══');
{
  /* Règle du projet : les guides destinés aux MARs et au comité expliquent
     LE GESTE, jamais le mécanisme. Les mots ci-dessous n'ont rien à y faire.

     EXCEPTIONS ASSUMÉES (guide-comité) : le Diagnostic système affiche
     littéralement les intitulés « Miroir », « Journal d'intentions » et
     « Worker » à l'écran. Le guide DOIT les nommer pour être utilisable —
     interdire le mot rendrait le tableau de lecture incompréhensible.
     La vraie correction serait de renommer ces lignes DANS le Diagnostic ;
     tant que ce n'est pas fait, l'exception est ici, visible et datée. */
  const INTERDITS = ['miroir', 'cloudflare', 'apps script', 'worker',
                     'journal d\'intentions', 'base64', 'endpoint', 'payload'];
  const EXCEPTIONS = {
    'docs/guide-comite.html': ['miroir', 'worker', 'journal d\'intentions'],
  };
  GUIDES.forEach(f => {
    const t = texte(lire(f)).toLowerCase();
    const trouves = INTERDITS.filter(m => {
      if ((EXCEPTIONS[f] || []).includes(m)) return false;
      /* limites de mot : « GAS » ne doit pas matcher « monégasques » */
      const re = new RegExp('(^|[^a-zà-ÿ])' + m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-zà-ÿ])', 'i');
      return re.test(t);
    });
    V(f.replace('docs/', '') + ' : aucun terme technique interdit', trouves.length === 0, trouves);
  });
  V('les exceptions sont limitées au guide comité et au vocabulaire du Diagnostic',
    Object.keys(EXCEPTIONS).length === 1 && EXCEPTIONS['docs/guide-comite.html'].length === 3);
}

console.log('\n═══ 4. Forme des guides ═══');
{
  GUIDES.forEach(f => {
    const t = texte(lire(f));
    V(f.replace('docs/', '') + ' : dépasse 3 000 caractères (pas une coquille vide)', t.length > 3000, t.length);
  });
  /* (06/09/2026) Le bloc « En 2 minutes » n'est plus exigé du guide MAR
     (décision du responsable) : la page est entièrement repliée, les 24 titres
     tiennent sur un écran et demi et remplacent le résumé. Le guide comité,
     lui, reste une page qui se déroule : son bloc d'accroche est maintenu. */
  {
    const mar = lire('docs/guide-mar.html');
    V('guide-mar.html : toutes les sections sont repliées par défaut',
      /details class="sec"/.test(mar) && !/<details class="sec"[^>]*\sopen/.test(mar));
    V('guide-mar.html : porte une recherche pour ouvrir la bonne section',
      /id="q"/.test(mar) && /type="search"/.test(mar));
    V('guide-comite.html : porte un bloc « En 2 minutes »',
      /En 2 minutes/i.test(texte(lire('docs/guide-comite.html'))));
  }
}

console.log('\n═══ 5. Le cahier de tests ne décrit pas de fonctions disparues ═══');
{
  const cahier = texte(lire('docs/cahier-de-tests.html'));
  const admin = lire('admin.html');
  /* Piège du 09/08 et du 10/08 : la documentation décrivait des chantiers
     que la production avait refermés, et un écran qui n'existait plus. */
  V('le cahier ne renvoie pas vers l\'écran « Paramètres » (supprimé)',
    !/onglet Param[eè]tres/i.test(cahier));
  V('l\'écran « Paramètres » a bien disparu d\'admin.html',
    !/id="parametresView"/.test(admin) && !/function viewParametres/.test(admin));
}

console.log('\n═══ 6. L\'ordre de passage des vacances : une seule règle, plusieurs copies ═══');
{
  /* (12/08/2026) La table de référence des groupes et le SENS de la rotation
     sont recopiés dans plusieurs endroits : trois fois dans Indispos.gs
     (getVacConfig, getVacValidation et une fonction de diagnostic),
     staff.html, admin.html, et depuis aujourd'hui docs/guide-mar.html,
     qui affiche le tableau aux MARs.
     Une divergence est invisible à l'œil et fait mentir le guide : c'est
     exactement le défaut du 30/07 (serveur tournant à gauche, écrans à
     droite), qui n'avait été vu qu'en réel, sur l'hiver 2027. */
  const PORTEURS = ['gas/indisponibilites.gs', 'staff.html', 'admin.html', 'docs/guide-mar.html'];   // (15/09) la table serveur vit dans indisponibilites.gs depuis le découpage
  const tables = [];
  PORTEURS.forEach(f => {
    const h = lire(f);
    /* Toute table qui associe les cinq périodes à un ordre de trois lettres. */
    [...h.matchAll(/HIVER\s*:\s*'([ABC]{3})'[\s\S]{0,200}?PRINTEMPS\s*:\s*'([ABC]{3})'[\s\S]{0,200}?ETE\s*:\s*'([ABC]{3})'[\s\S]{0,200}?TOUSSAINT\s*:\s*'([ABC]{3})'[\s\S]{0,200}?NOEL\s*:\s*'([ABC]{3})'/g)]
      .forEach(m => tables.push({ f, ordre: m.slice(1, 6).join('|') }));
  });
  /* Pas de compte figé : un porteur de plus n'est pas un défaut, une
     divergence en est un. On exige seulement que chaque fichier en porte
     au moins une. */
  PORTEURS.forEach(f => V(f.replace('docs/', '') + ' : porte la table de référence',
    tables.some(t => t.f === f), tables.map(t => t.f)));
  const distinctes = [...new Set(tables.map(t => t.ordre))];
  V('elles disent toutes la même chose', distinctes.length === 1, tables);
  V('la table est bien celle de référence (CAB / ABC / ABC / BCA / CAB)',
    distinctes[0] === 'CAB|ABC|ABC|BCA|CAB', distinctes);

  /* Le sens : rotation à DROITE, le dernier groupe devient premier. */
  const sensDroite = /\(\s*3\s*-\s*(?:\(\s*[A-Za-z_$][\w$]*\s*%\s*3\s*\)|[A-Za-z_$][\w$]*)\s*\)\s*%\s*3/;
  PORTEURS.forEach(f => {
    V(f.replace('docs/', '') + ' : rotation à droite (le dernier repasse premier)',
      sensDroite.test(lire(f)));
  });

  /* (06/09/2026) Le tableau du guide était ÉCRIT EN DUR pour 2026 et 2027 :
     il aurait menti dès 2028, en silence. Il est maintenant calculé par la même
     table de référence et le même sens de rotation que le serveur. On n'éprouve
     donc plus des lignes recopiées, on éprouve la fonction — sur dix ans. */
  {
    const guide = lire('docs/guide-mar.html');
    const m = guide.match(/var ORDRE_REF[\s\S]*?\n  \}/);
    V('le guide calcule l\'ordre au lieu de le recopier', !!m);
    if (m) {
      const ctxG = vm.createContext({});
      vm.runInContext(m[0], ctxG);
      const REF = { HIVER:'CAB', PRINTEMPS:'ABC', ETE:'ABC', TOUSSAINT:'BCA', NOEL:'CAB' };
      const attendu = (cle, annee) => {
        const b = REF[cle];
        const pas = (3 - ((((annee - 2026) % 3) + 3) % 3)) % 3;
        return b.slice(pas) + b.slice(0, pas);
      };
      const ecarts = [];
      for (let an = 2026; an <= 2036; an++) {
        Object.keys(REF).forEach(cle => {
          const lu = vm.runInContext(`ordreGroupes('${cle}', ${an})`, ctxG);
          if (lu !== attendu(cle, an)) ecarts.push(`${cle} ${an} : ${lu} ≠ ${attendu(cle, an)}`);
        });
      }
      V('sur onze années, le guide dit la même chose que le serveur', ecarts.length === 0, ecarts);
      V('l\'ordre tourne bien (2027 ≠ 2026)',
        vm.runInContext("ordreGroupes('HIVER',2027)", ctxG) !== vm.runInContext("ordreGroupes('HIVER',2026)", ctxG));
      V('et revient au point de départ tous les trois ans',
        vm.runInContext("ordreGroupes('HIVER',2029)", ctxG) === vm.runInContext("ordreGroupes('HIVER',2026)", ctxG));
    }
  }
}


/* (11/09/2026) La presentation du staff a ete supprimee du depot : le staff a eu
   lieu le 4 septembre 2026, le deck avait servi. Les sept verifications qui
   gardaient son CSS et sa couverture partent avec elle. */

console.log('\n═══ 9. Le bandeau du haut ne peut pas deborder de sa hauteur ═══');
{
  /* (14/08/2026) DEFAUT VU EN PRODUCTION sur iPhone (absences.html) : le titre
     « Planning-Med » et son sous-titre s'enroulaient sur trois lignes ;
     la hauteur du bandeau etant figee par `height`, le debordement partait
     AU-DESSUS du bord de l'ecran et le titre etait coupe.
     Trois regles evitent ce cas, et il en faut les trois :
       1. le titre tient sur une ligne, coupee par « … » si besoin ;
       2. la zone du titre accepte de retrecir (min-width:0) — sans quoi
          l'ellipsis ne se declenche jamais dans un conteneur flex ;
       3. la hauteur est un minimum, pas une valeur figee.
     jsdom ne calcule aucune largeur : ce test prouve la REGLE, pas le rendu. */
  const BANDEAUX = ['absences.html', 'suivi-liberal.html', 'indispos.html',
                    'staff.html', 'planning.html', 'index.html', 'paie.html'];
  const bloc = (css, sel) => {
    const i = css.indexOf(sel + '{') > -1 ? css.indexOf(sel + '{') : css.indexOf(sel + ' {');
    if (i < 0) return '';
    return css.slice(i, css.indexOf('}', i));
  };
  BANDEAUX.forEach(f => {
    const css = lire(f).replace(/\s*\n\s*/g, ' ');
    const h = bloc(css, '.header');
    V(`${f} · la hauteur du bandeau est un minimum, pas une valeur figee`,
      /min-height:\s*\d/.test(h) && !/[^-]height:\s*\d+px/.test(h), h.slice(0, 160));
    const t = bloc(css, '.header-title');
    V(`${f} · le titre tient sur une ligne et se coupe par « … »`,
      /white-space:\s*nowrap/.test(t) && /text-overflow:\s*ellipsis/.test(t), t.slice(0, 160));
    V(`${f} · la zone du titre accepte de retrecir`,
      /min-width:\s*0/.test(bloc(css, '.header-brand')) ||
      /min-width:\s*0/.test(bloc(css, '.header-left')), f);
  });
  /* Les boutons de droite ne doivent jamais ecraser le titre a leur place. */
  ['absences.html', 'suivi-liberal.html', 'staff.html', 'paie.html'].forEach(f => {
    const css = lire(f).replace(/\s*\n\s*/g, ' ');
    V(`${f} · les boutons de droite ne s'ecrasent pas`,
      /flex-shrink:\s*0/.test(bloc(css, '.header-right')), f);
  });
  /* Sur telephone, le sous-titre s'efface plutot que de forcer une 2e ligne. */
  ['absences.html', 'suivi-liberal.html', 'paie.html'].forEach(f => {
    V(`${f} · sous 640px le sous-titre s'efface`,
      /@media\(max-width:640px\)[\s\S]{0,400}\.header-sub\{display:none\}/.test(lire(f)), f);
  });
  /* La page libérale porte TROIS boutons a droite : son retour raccourcit. */
  {
    const c = lire('suivi-liberal.html');
    /* (28/11/2026) en-tête commun : le retour n'est plus un bouton à libellé (long ou court)
       mais la flèche de toutes les pages, en haut à gauche. */
    V('suivi-liberal · le retour est la flèche commune, en tête de l\'en-tête',
      /<a class="hbtn pm-retour" id="lnkBack" href="index\.html"/.test(c) && !/lbl-long">Retour au portail/.test(c));
  }
}

console.log('\n═══ 10. La fiche d\'un MAR tient dans l\'ecran du telephone ═══');
{
  /* (14/08/2026) DEFAUT VU EN PRODUCTION sur iPhone : la fiche s'ouvrait
     avec une largeur figee de 480px (l'ecran en fait 390) — l'avatar sortait
     a gauche — et une hauteur de 100vh collee EN BAS de son enveloppe : tout
     depassement partait vers le haut et coupait le nom, le secteur et la
     croix de fermeture.
     jsdom ne calcule aucune largeur : ce test prouve la REGLE, pas le rendu. */
  const css = lire('planning.html').replace(/\s*\n\s*/g, ' ');
  const bloc = (sel) => {
    const i = css.indexOf(sel + ' {') > -1 ? css.indexOf(sel + ' {') : css.indexOf(sel + '{');
    return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
  };
  const env = bloc('.doc-panel-overlay'), pan = bloc('.doc-panel');
  V('l\'enveloppe couvre exactement la zone visible',
    /position:\s*fixed/.test(env) && /inset:\s*0/.test(env), env.slice(0, 120));
  V('la fiche s\'etire dans l\'enveloppe au lieu d\'etre collee en bas',
    /align-items:\s*stretch/.test(env) && !/align-items:\s*flex-end/.test(env), env.slice(0, 160));
  V('la largeur ne peut pas depasser l\'ecran',
    /width:\s*min\(\s*480px\s*,\s*100%\s*\)/.test(pan), pan.slice(0, 160));
  V('la hauteur suit l\'enveloppe, pas 100vh',
    /height:\s*100%/.test(pan) && !/height:\s*100vh/.test(pan), pan.slice(0, 160));
  V('l\'en-tete reserve la place de la barre d\'etat du telephone',
    /padding:\s*calc\(20px \+ env\(safe-area-inset-top\)\)/.test(bloc('.doc-panel-header')),
    bloc('.doc-panel-header').slice(0, 160));
  V('le bas de la fiche reste atteignable au pouce',
    /env\(safe-area-inset-bottom\)/.test(bloc('.doc-panel-body')), bloc('.doc-panel-body'));
}

console.log('\n═══ 11. Le guide du comité décrit l\'interface RÉELLE ═══');
{
  /* (16/08/2026) Le guide affirmait qu'on pouvait poser une « absence » et
     décrivait cinq onglets sur six. Un guide envoyé avec un code d'accès ne
     peut pas se tromper de bouton : on relit donc admin.html, et on exige que
     chaque libellé qui y est CLIQUABLE soit nommé dans le guide.
     Ce test ne juge pas la prose — seulement qu'aucun libellé ne manque. */
  const admin = lire('admin.html');
  const guide = texte(lire('docs/guide-comite.html'));
  const sansAccent = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const G = sansAccent(guide);

  /* Les six onglets, lus dans la barre de navigation. */
  const onglets = [...admin.matchAll(/class="nav-tab[^"]*" onclick="showTab\('([a-z]+)'\)/g)].map(m => m[1]);
  /* (01/11/2026) Cinq : l'onglet Maintenance a quitté l'écran du comité (maintenance.html).
     (17/11/2026) Six : l'onglet Contrôles, le tableau de bord des soucis du planning.
     (09/12/2026) Sept : l'onglet Consultations, le pilotage d'après l'export CPA. */
  V('admin.html porte bien sept onglets', onglets.length === 7, onglets);
  V('l\'onglet Maintenance n\'est plus dans l\'écran du comité', !onglets.includes('maintenance'), onglets);
  const NOM = { planning:'Planning', equipe:'Équipe', affectations:'Secteurs',   // (29/11/2026) l'onglet s'appelle « Secteurs », comme côté MAR
                equite:'Équité', statuts:'Statuts', controles:'Contrôles', maintenance:'Maintenance', consult:'Consultations' };
  /* Dans les TITRES de section, pas dans le sommaire : renommer une section
     sans toucher au sommaire passerait sinon inaperçu. */
  const titres = sansAccent([...lire('docs/guide-comite.html').matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)]
    .map(m => m[1].replace(/<[^>]+>/g, ' ')).join(' | '));
  const oubliés = onglets.filter(o => !titres.includes(sansAccent('Onglet ' + (NOM[o] || o))));
  V('le guide consacre une section à chacun', oubliés.length === 0, oubliés);

  /* Les statuts réellement posables — la liste que voit le comité. */
  const pos = (admin.match(/const STAT_POSABLES = \[([^\]]+)\]/) || [])[1];
  V('STAT_POSABLES est lisible dans admin.html', !!pos, pos);
  const codes = (pos || '').split(',').map(c => c.trim().replace(/'/g, ''));
  const meta = (admin.match(/const STAT_META = \{[\s\S]*?\n\};/) || [''])[0];
  const libellé = c => { const i = meta.indexOf("'" + c + "'"); if (i < 0) return null; return (meta.slice(i).match(/label:'([^']+)'/) || [])[1]; };
  /* On cherche dans la SECTION des statuts, pas dans tout le guide : « formation »
     apparaît ailleurs (liste des absents), ce qui suffirait à masquer un libellé
     disparu du tableau. */
  const secStatuts = (lire('docs/guide-comite.html').match(/<section id="b5">[\s\S]*?<\/section>/) || [''])[0];
  const S = sansAccent(texte(secStatuts));
  const manquants = [];
  codes.forEach(c => {
    const l = libellé(c);
    if (!l) { manquants.push(c + ' (libellé introuvable)'); return; }
    /* « 8h–18h » s'écrit avec des espaces dans le guide : on compare sans espaces. */
    const cherché = sansAccent(l).replace(/[\s\u2013\u2014-]/g, '');
    if (!S.replace(/[\s\u2013\u2014-]/g, '').includes(cherché)) manquants.push(l);
  });
  V('le guide nomme les ' + codes.length + ' statuts posables, et eux seuls', manquants.length === 0, manquants);
  V('le guide n\'invente pas un statut « absence » posable',
    !/poser[^.]{0,40}\babsence\b/i.test(guide) || /absence longue/i.test(guide));
  V('le guide dit que les gardes y sont verrouillées', /verrouill/i.test(guide));
}

console.log('\n═══ 12. Le Diagnostic dit la vérité sur la version du site ═══');
{
  /* (16/08/2026) DÉFAUT VU EN PRODUCTION : le rapport annonçait « (absente) →
     réaligner » sur les quatre pages, alors que la chaîne était parfaitement
     alignée — il cherchait encore les numéros écrits en dur, supprimés par la
     centralisation du 14/08. Quatre ❌ imaginaires dans un rapport que le guide
     du comité demande de lire.
     On exécute ici la VRAIE fonction du serveur, sur les VRAIS fichiers du
     dépôt, puis sur des fichiers fabriqués fautifs. */
  const vm = require('vm');
  const { extraireFonction } = require('./stubs');
  const ctx = vm.createContext({});
  vm.runInContext(extraireFonction('../gas/Indispos.gs', '_versionSiteAnomalies_'), ctx);
  const anomalies = vm.runInContext('_versionSiteAnomalies_', ctx);

  const AFFICHEUSES = ['index.html', 'admin.html', 'docs/guide-mar.html',
                       'docs/guide-comite.html', 'docs/roadmap.html'];
  const vjs = lire('version.js');
  const pages = {};
  AFFICHEUSES.forEach(f => { pages[f] = lire(f); });

  const r = anomalies(vjs, pages);
  V('le contrôle lit la version dans la source unique', /^v\d+\.\d+(\.\d+)?$/.test(r.version || ''), r.version);
  V('sur le dépôt réel, il ne signale RIEN', r.anomalies.length === 0, r.anomalies);

  /* Contre-épreuves : chaque faute possible doit être vue, et une seule fois. */
  const seul = (f, txt) => anomalies(vjs, Object.assign({}, pages, { [f]: txt })).anomalies;
  V('une page qui ne charge plus la source unique est signalée',
    seul('admin.html', pages['admin.html'].replace(/<script src="version\.js"><\/script>/, '')).length === 1);
  V('une page sans emplacement d\'affichage est signalée',
    seul('index.html', pages['index.html'].replace(/data-version/g, 'data-ancien')).length === 1);
  V('un numéro réécrit en dur est signalé',
    seul('admin.html', pages['admin.html'] + '<div>v9.9</div>').length === 1);
  V('un fichier injoignable est signalé, mais comme un simple avertissement',
    seul('docs/roadmap.html', null).length === 1 &&
    /injoignable/.test(seul('docs/roadmap.html', null)[0].motif));
  V('une source unique illisible arrête le contrôle proprement',
    anomalies('', pages).version === null && anomalies('', pages).anomalies.length === 1);
}

console.log('\n═══ 13. Chaque scénario du banc est lancé par lancer.sh ═══');
{
  /* (18/08/2026) Défaut trouvé lors d'un diagnostic du dépôt : banc_ptr.js
     (tirer-pour-rafraîchir, 14 vérifications, 05/08) existait mais n'avait
     jamais rejoint lancer.sh — ses vérifications ne tournaient donc JAMAIS,
     alors que la règle du projet dit « tout scénario s'ajoute explicitement
     au lanceur ». Un test écrit puis jamais lancé est pire qu'un test
     absent : il rassure. Cette section rend l'oubli impossible. */
  const scenariosManquants = (fichiers, lanceur) =>
    fichiers.filter(f => lanceur.indexOf(f) === -1);
  const lanceur  = fs.readFileSync('lancer.sh', 'utf8');
  const fichiers = fs.readdirSync('.')
    .filter(f => /^(banc\S*|e2e|interface)\.(js|mjs)$/.test(f));
  V('au moins 25 scénarios trouvés dans banc/ (le listage fonctionne)',
    fichiers.length >= 25, fichiers.length);
  V('chaque scénario présent dans banc/ figure dans lancer.sh',
    scenariosManquants(fichiers, lanceur).length === 0,
    scenariosManquants(fichiers, lanceur));
  V('un scénario oublié serait signalé',
    scenariosManquants(fichiers.concat(['banc_fictif.js']), lanceur).length === 1);
}


/* (06/09/2026) FUSION — le guide de l'algorithme a été replié dans le guide du
   MAR : deux pages séparées faisaient un cul-de-sac (le guide algo n'avait
   aucun lien de sortie et n'était atteignable que par une ligne en bas d'une
   section). Les vérifications d'alors portent maintenant sur le guide unique.
   Un guide qui décrit l'ancien comportement est pire que pas de guide : il fait
   croire au lecteur qu'il a compris. */
{
  const mar = lire('docs/guide-mar.html');
  V('le guide de l\'algorithme a bien été replié dans le guide MAR',
    !fs.existsSync('../docs/guide-algo-gardes.html'));
  V('aucun lien ne pointe plus vers la page supprimée',
    !/guide-algo-gardes\.html/.test(mar) && !/guide-algo-gardes\.html/.test(lire('docs/README.md')));
  /* (14/11/2026) LA FOURCHETTE (générateur 2026-11-14.1) : la part n'est plus arrondie en une cible
     entière propre à chacun ; le guide doit l'expliquer, et ne plus promettre « pile sa cible ». */
  V('le guide explique la part et sa fourchette, sans plus annoncer de cible entière',
    /Votre part, et sa fourchette/.test(mar) && /Tous les MAR de même part ont la même fourchette/.test(mar)
    && /jamais à plus d'une garde l'un de l'autre/.test(mar) && !/Votre cible est un nombre entier/.test(mar) && !/[Ff]aire pile sa cible/.test(mar));
  /* (11/09/2026) Deux week-ends d'affilée ne sont PAS un interdit absolu : le
     calcul se l'autorise quand une journée resterait sans personne. Le guide les
     listait parmi les interdits tout en décrivant la tolérance quatre paragraphes
     plus bas — il se contredisait. Idem pour le combo jeudi↔samedi. */
  V('…et place les deux week-ends d\'affilée parmi les ÉVITÉS, pas les interdits',
    /deux week-ends d'affilée, sont évités/.test(mar) && !/Jamais deux week-ends/.test(mar));
  V('…et dit que la tolérance existe quand la journée resterait sans personne',
    /jeudi puis samedi la même semaine/.test(mar) && /sans personne/.test(mar));
  V('…et n\'annonce plus qu\'on ne tombe jamais pile',
    !/Personne ne tombe jamais exactement pile/.test(mar));
  /* (11/09/2026) Le guide décrit l'algorithme ACTUEL, sans raconter ce qu'il
     faisait avant. La mention de l'ancien départage par la position dans le
     tableau des médecins est retirée : elle n'apprend rien à qui lit aujourd'hui. */
  /* (14/10/2026) « numéro de tirage » → « numéro de départage » dans le guide MAR : le
     même guide affirme que le calcul « ne tire pas au sort », les deux mots se contredisaient. */
  V('…et explique le numéro de départage sans raconter l\'ancien fonctionnement',
    /num[ée]ro de départage/.test(mar) && !/autrefois/.test(mar) && !/position dans le tableau/.test(mar));
  V('…et donne la vraie règle d\'arrêt du multi-départ',
    /une garde d'écart au plus/.test(mar) && /huit fois au maximum/.test(mar));
  V('…et donne la mesure d\'après le changement', /44 années sur 45/.test(mar));
  V('…liste les six compteurs surveillés',
    /samedis<\/b>/.test(mar) && /jeudis<\/b>/.test(mar) && /veilles de férié<\/b>/.test(mar)
      && /fériés<\/b>/.test(mar) && /week-ends<\/b>/.test(mar) && /total<\/b>/.test(mar));
  V('…décrit la vue Équité en une ligne par MAR', /[Cc]haque MAR tient sur une ligne/.test(mar));
  V('…et prévient que 2026 n\'est pas comparable',
    /2026 fait exception/.test(mar) && /extérieur au service/.test(mar));
  /* (06/09/2026) L'année de planning fait 364 ou 371 jours, jamais 365 : le
     guide l'écrivait dans un sens au début et dans l'autre à la fin. */
  V('…et ne parle plus de 365 jours', !/365 jours/.test(mar) && /364 jours/.test(mar));
  /* (03/11/2026, v1.56) La journée sur téléphone est un tableau aimanté. */
  V('…décrit la vue téléphone du planning, pas celle de l\'ordinateur',
    /une journée<\/b>/.test(mar) && /tableau aimanté<\/b>/.test(mar) && /Hors du tableau<\/b>/.test(mar));
  V('…décrit la saisie par outil puis glissement, et non « le premier puis le dernier »',
    /glissez le doigt<\/b>/.test(mar) && !/touchez le premier puis le dernier/.test(mar));
  V('…affiche les codes réels du planning (V et F, pas VAC et FORM)',
    /pc-V">V</.test(mar) && /pc-F">F</.test(mar));
}


/* (06/09/2026) Le guide technique décrivait un algorithme et des écrans qui
   n'existent plus. Un guide périmé est pire qu'aucun guide : il fait croire au
   lecteur qu'il a compris. On tient ici ce qui a été confronté au code. */
{
  const gt = lire('docs/guide-technique.html');
  /* (15/09/2026) Après le découpage d'Indispos.gs : quinze fichiers (14 dans gas/ + sauvegarde.gs),
     et le guide nomme les cinq fichiers métier nouveaux. */
  V('le guide technique compte les quinze fichiers du serveur et nomme les cinq fichiers métier',
    !/dix fichiers/.test(gt) && /quinze fichiers/.test(gt) && /gardes\.gs/.test(gt) && /indisponibilites\.gs/.test(gt) && /temps_partiel\.gs/.test(gt) && /equipe\.gs/.test(gt) && /diagnostic\.gs/.test(gt));
  V('…décrit les cibles ENTIÈRES et les plus forts restes',
    /nombre entier<\/b> : 5 ou 6 samedis/.test(gt) && /plus forts restes<\/b>/.test(gt));
  V('…le numéro de tirage et le multi-départ',
    /Numéro de tirage/.test(gt) && /MULTI_DEPART_MAX/.test(gt));
  V('…l\'objectif lexicographique de l\'optimiseur',
    /objectif lexicographique/i.test(gt) && /LEX_POIDS/.test(gt));
  V('…l\'interdiction de deux week-ends d\'affilée',
    /jamais deux week-ends de\s*garde d'affilée<\/b>/.test(gt));
  V('…et l\'interrupteur de retour arrière', /NOUVEL_ALGO_GLOBAL/.test(gt));
  V('le contrat de non-régression porte les mesures d\'après le changement',
    /44 années sur 45/.test(gt) && /trois médecins disponibles sur vingt/.test(gt));
  V('le sixième axe et la correction des cibles 2026 sont documentés',
    /jours fériés<\/b>, ce dernier servi depuis/.test(gt) && /730,8 gardes pour 707 posées/.test(gt));
  V('la tuile temps partiel annonce ses six états',
    /Côté MAR : six états, un plafond/.test(gt) && /violet pâle en\s*pointillés/.test(gt));
  V('le retour de la numérotation à v1.0 est expliqué',
    /la numérotation est repartie à v1\.0/.test(gt)
    && /un numéro ne peut plus dater une fonctionnalité/.test(gt));
  /* (10/09/2026) L'assertion visait la PHRASE (« l'envoi des codes de W1… »),
     pas l'exigence. L'envoi des codes de W1 ayant été supprimé, elle serait
     tombée en rouge pour un texte pourtant devenu plus juste. Elle vise
     désormais ce qui doit rester vrai : le guide dit que les AUTRES envois
     échappent à la redirection d'essai. */
  V('le piège de la redirection d\'essai est levé',
    /ne concerne que <em>ce<\/em> module/.test(gt)
    && /appellent <code>MailApp\.sendEmail<\/code> directement/.test(gt)
    && /ne\s*\nsont <b>pas<\/b> détournés/.test(gt));
  V('…et le point d\'arrêt de W1 pour un essai est écrit',
    /Où s'arrêter pour un essai/.test(gt) && /clearIndisposYear/.test(gt));
  V('la cloche dit ce que le registre écarte vraiment',
    /Une cible visant le <b>comité<\/b> n'y entre pas \(il n'a pas\s*\nde cloche\)/.test(gt));
}


/* (06/09/2026) roadmap.html est la page « où on en est » — celle qu'le responsable ouvre
   pour voir ce qu'il reste à faire. Elle annonçait encore le staff du 4 septembre
   comme jalon chaud, un banc à 2 531 vérifications, et un déséquilibre structurel
   des week-ends résolu depuis. Une roadmap périmée fait rater des échéances. */
{
  const rm = lire('docs/roadmap.html');
  V('la roadmap compte le banc à jour', /2764 <small>vérifs/.test(rm) && !/2531/.test(rm));
  V('…et compte 728 gardes, pas ~730', /728 gardes/.test(rm) && !/~730/.test(rm));
  V('le compte à rebours vise la campagne, plus le staff passé',
    /new Date\(2026, 9, 10, 8, 0, 0\)/.test(rm));
  V('l\'échéancier part du staff vacances du 9 octobre',
    /data-d="2026-10-09"/.test(rm) && /Staff vacances/.test(rm));
  V('…et va jusqu\'à la première année avec report de dette',
    /data-d="2027-11-01"/.test(rm) && /Première année avec report de dette/.test(rm));
  V('les jalons passés ont disparu',
    !/data-d="2026-09-04"/.test(rm) && !/Butoir dur du ménage post-démo/.test(rm));
  V('le nouvel algorithme est annoncé',
    /cibles entières/.test(rm) && /44 années simulées sur 45/.test(rm));
  V('…et le calcul faux de l\'écran d\'équité',
    /730,8 gardes pour 707 posées/.test(rm));
  V('le déséquilibre des week-ends n\'est plus listé comme chantier ouvert',
    !/102 années simulées sur 400/.test(rm));
  V('les urgences sont en tête, avec ce qu\'elles cassent',
    /Tout de suite — ça casse quelque chose/.test(rm)
    && /Renouveler le jeton GitHub/.test(rm) && /NOTIF_EMAIL_TEST/.test(rm));
  V('la dette cumulative et le résidu des petits axes sont inscrits',
    /La dette cumulative/.test(rm) && /veilles de férié et jours fériés/.test(rm));
  V('les lanceurs temporaires sont inscrits au ménage',
    /Retirer les lanceurs temporaires/.test(rm) && /W2_2026/.test(rm));
}

console.log('\n═══ 14. Le guide MAR liste toutes les tuiles ouvertes à tous, dans l\'ordre du portail ═══');
{
  /* (27/09/2026) Défaut signalé par le responsable : la tuile Recommandations
     (v1.13.0, 26/09) n'était jamais entrée dans la liste « Ensuite : les
     tuiles » du guide, et ACR y avait été ajoutée en fin de liste. Une tuile
     ouverte à tous qui manque au guide, c'est une fonction que personne ne
     découvre. La liste attendue est lue dans le VRAI tableau TILES de
     index.html : toute tuile nouvelle, non réservée, fait tomber ce contrôle
     tant que le guide ne la cite pas. Les tuiles réservées (prive, liberal)
     n'ont pas leur place dans le guide de tous. */
  const src = lire('index.html');
  const mTiles = src.match(/const TILES = \[[\s\S]*?\n\];/);
  V('le tableau des tuiles est lisible dans index.html', !!mTiles);
  const bac = vm.createContext({});
  vm.runInContext(mTiles[0] + '\n;this.T = TILES;', bac);
  const attendues = bac.T.filter(t => !t.prive && !t.liberal).map(t => t.title);
  const mar = lire('docs/guide-mar.html');
  /* (11/10/2026, v1.21) Accueil en blocs : la liste est découpée en plusieurs
     paragraphes (raccourcis, Moi, Le service, Ressources) sous « Les rubriques ».
     On lit tout ce qui va de ce titre au suivant, dans l'ordre. */
  const bloc = (mar.match(/<h3>Les rubriques<\/h3>([\s\S]*?)<h3>/) || [, ''])[1];
  const guide = [...bloc.matchAll(/<div><b>([^<]+)<\/b>/g)].map(m => m[1]);
  V('la liste des tuiles du guide est lisible', guide.length >= 5, guide.length);
  const manquantes = attendues.filter(t => !guide.includes(t));
  /* (01/10/2026) La tuile Recommandations s'appelle désormais « Fiches pratiques ». */
  V('chaque tuile ouverte à tous figure dans le guide (dont Fiches pratiques et ACR)',
    manquantes.length === 0 && guide.includes('Fiches pratiques') && guide.includes('ACR'), manquantes);
  V('le guide ne décrit plus d\'ancienne tuile « Recommandations »', !guide.includes('Recommandations'), guide);
  /* (20/12/2026) Trois choix au toucher : les deux rayons, plus les fiches mémo de réanimation. */
  V('le guide décrit les trois choix de Fiches pratiques',
    /<b>Fiches pratiques<\/b><span>[^\n]*<b>Recommandations<\/b>[^\n]*<b>Chirurgie lourde<\/b>[^\n]*<b>Situations cliniques de réa<\/b>/.test(mar));
  const enTrop = guide.filter(t => !attendues.includes(t));
  V('le guide ne décrit aucune tuile qui n\'existe pas (ou réservée)', enTrop.length === 0, enTrop);
  V('même ordre que sur le portail', JSON.stringify(guide) === JSON.stringify(attendues.filter(t => guide.includes(t))),
    { guide, portail: attendues });
  V('une tuile ajoutée sans le guide serait signalée',
    attendues.concat(['Tuile fictive']).filter(t => !guide.includes(t)).length === 1);
}

console.log('\n═══ VOC. Un seul mot par chose (29/11/2026, revue de fond) ═══');
/* Décisions du responsable : « Mater/Bloc » (y compris côté secrétaires), « 18 h », « Vacances »
   pour les jours V, « Comité », « MAR » invariable, « Cliquez » dans l'admin (page PC), vouvoiement,
   onglet « Secteurs » des deux côtés. Les anciennes écritures ne doivent pas revenir. */
{
  const PAGES_VOC = ['index.html', 'planning.html', 'admin.html', 'indispos.html', 'paie.html', 'absences.html', 'staff.html', 'maintenance.html'];
  const GAS_VOC = ['gas/code.gs', 'gas/gardes.gs', 'gas/indisponibilites.gs', 'gas/temps_partiel.gs', 'gas/echanges.gs'];
  const sansCom = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');
  const trouve = (fichiers, re) => fichiers.filter(f => re.test(sansCom(lire(f))));
  V('garde de maternité : plus de « Garde MAT », « garde maternité », « garde mater » ni « Garde Mater » seul',
    trouve(PAGES_VOC.concat(GAS_VOC), /Garde MAT\b|[Gg]arde maternité|[Gg]arde mater |Garde Mater'|Garde Mater-Bloc/).length === 0, trouve(PAGES_VOC.concat(GAS_VOC), /Garde MAT\b|[Gg]arde maternité|[Gg]arde mater |Garde Mater'|Garde Mater-Bloc/));
  V('…les secrétaires lisent « garde Mater/Bloc » (page et mail)', /G2:'garde Mater\/Bloc'/.test(lire('paie.html')) && /G2: 'garde Mater\/Bloc'/.test(lire('gas/code.gs')));
  V('18 h : plus de « 8h–18h », « 8h – 18h », « 18 H » ni « 18h » affichés dans les pages',
    trouve(PAGES_VOC, /8 ?h ?[–-] ?18 ?h|'18 H'|>18h<|[> ]18h<\/|Seulement 18h|garde de 18h/).length === 0, trouve(PAGES_VOC, /8 ?h ?[–-] ?18 ?h|'18 H'|>18h<|[> ]18h<\/|Seulement 18h|garde de 18h/));
  V('vacances : la jauge de la campagne et la tuile des Contrôles disent « Vacances »', /jauge\('Vacances', vacOuvres/.test(lire('indispos.html')) && /conges:\['Vacances'/.test(lire('admin.html')) && !/<span class="bx-nom">Congés<\/span>/.test(lire('admin.html')));
  V('comité : plus de « aux admins », la page du comité ne s\'appelle plus « Administration »',
    trouve(PAGES_VOC.concat(GAS_VOC, ['docs/guide-mar.html', 'docs/guide-comite.html']), /aux admins/).length === 0 && /<div class="header-title">Comité<\/div>/.test(lire('admin.html')) && !/Administration/.test(sansCom(lire('admin.html'))));
  V('« MAR » est invariable dans les pages et les deux guides',
    trouve(['index.html', 'admin.html', 'staff.html', 'maintenance.html', 'docs/guide-mar.html', 'docs/guide-comite.html'], /(^|[^A-Za-z_])MARs(?![A-Za-z_])/).length === 0, trouve(['index.html', 'admin.html', 'staff.html', 'maintenance.html', 'docs/guide-mar.html', 'docs/guide-comite.html'], /(^|[^A-Za-z_])MARs(?![A-Za-z_])/));
  V('admin (page PC) : « Cliquez », plus de « Tap »', !/\bTap (une|fin|début)|tap un nom/.test(lire('admin.html')) && /Cliquez une case/.test(lire('admin.html')));
  V('la carte de version vouvoie', !/\b(tu|tes|ton|toi)\b/.test(sansCom(lire('partage/annonce_version.js')).replace(/[a-zA-Z_$]+\s*[=(:]/g, '')) && /vous posez vos vacances/.test(lire('partage/annonce_version.js')));
  V('la tuile de la campagne dit ce qu\'on y déclare : indisponibilités et souhaits (les vacances viennent du staff)',
    /sub:'Déclarez vos indisponibilités et vos souhaits \{AN\}\.'/.test(lire('index.html')) && !/vos souhaits et vos congés \{AN\}/.test(lire('index.html')));
  V('…et le mail du code d\'accès dit la même chose, dans ses deux versions (habillée et texte)',
    (lire('gas/equipe.gs').match(/déclarer vos indisponibilités et vos souhaits/g) || []).length === 2 && !/déclarer vos souhaits et vos congés/.test(lire('gas/equipe.gs')));
  V('l\'onglet du comité s\'appelle « Secteurs », comme côté MAR', /id="tab-affectations">📋 Secteurs </.test(lire('admin.html')) && /id="btnAffect">🔄 Secteurs</.test(lire('planning.html')));
}

console.log(`\n${ok} OK · ${ko} en échec`);
if (ko) process.exit(1);
