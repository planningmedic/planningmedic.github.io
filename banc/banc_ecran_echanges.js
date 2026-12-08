/* ═══ BANC — L'ÉCRAN « MES ÉCHANGES » (dashboard réel, piloté au clic) ═══
   Le vrai index.html dans un navigateur simulé, servi par le VRAI
   Worker (interrupteur compris). Trois vérités d'écran :
   1. interrupteur fermé → RIEN n'apparaît (l'invisibilité est côté serveur) ;
   2. pilote → carte avec compteur, liste, Accepter qui écrit et se met à jour ;
   3. proposer → le bon verbe part au serveur avec les bonnes valeurs.
   La clé `echanges` voyage dans l'appel d'OUVERTURE : le banc vérifie
   aussi qu'aucune requête miroir supplémentaire n'est payée au chargement. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), vm = require('vm'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 200) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  console.log('\n═══ 0. Chaque icône demandée par les pages existe dans le fichier maison ═══');
  {
    /* Défaut trouvé en production le 14/08 : data-lucide="repeat" (et "bell",
       et "plus") demandés par index.html, ABSENTS du mini-bundle local —
       carré vide, sans erreur, exactement comme l'avertissement du fichier
       le prédit. Ce garde-fou rend la récidive impossible : tout nouveau nom
       d'icône doit être ajouté au bundle DANS LE MÊME push. */
    const bundle = fs.readFileSync(path.join(__dirname, '..', 'assets', 'vendor', 'lucide-icons.js'), 'utf8');
    for (const page of ['index.html', 'planning.html', 'admin.html', 'staff.html', 'indispos.html', 'absences.html']) {
      let html = '';
      try { html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8'); } catch (e) { continue; }
      if (!/lucide-icons\.js/.test(html)) continue;   // la page n'utilise pas le bundle
      const demandes = [...new Set([...html.matchAll(/data-lucide="([a-z0-9-]+)"/g)].map(m => m[1]))];
      const absentes = demandes.filter(n => bundle.indexOf('"' + n + '":[') === -1);
      V(page + ' : ' + demandes.length + ' icône(s), toutes présentes dans le bundle', absentes.length === 0, absentes);
    }
  }

  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudflare', 'worker.js'), 'utf8').replace('export default', 'globalThis.__W =');
  const sha = async t => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const CODE = 'MARCODE77';

  /* Un planning 2027 minimal mais RÉALISTE : un mois, 6 jours, deux MAR,
     ALPHA tient une garde — la matière du panneau « Proposer ». */
  const jours = ['2027-03-08','2027-03-09','2027-03-10','2027-03-11','2027-03-12','2027-03-13'];
  const st = (arr) => jours.map((d,i)=>({ status: arr[i]||'' }));
  const planning = { months: [{
    days: jours.map(d => ({ date: d })),
    doctors: [
      { id:'ALPHA', days: st(['','G','RG','','','']) },
      { id:'BRAVO', days: st(['','','','','G','RG']) },
    ],
  }] };
  const demande = { id:'E1', creeLe:new Date().toISOString(), type:'don', annee:2027,
    date:'2027-03-12', date2:'', demandeur:'BRAVO', receveur:'ALPHA', etat:'attente', reponduLe:'', info:'' };

  async function monterPage(kvInitial, surGas, mobile) {
    const wctx = vm.createContext({ globalThis:{}, console, crypto, TextEncoder, Response, Request, URL, JSON, Date, Math, Object, Array, String, Number, Set, Promise });
    wctx.globalThis = wctx; vm.runInContext(src, wctx);
    const WK = wctx.__W, M = new Map();
    Object.keys(kvInitial).forEach(k => M.set(k, kvInitial[k]));
    const KV = { get: async k => (M.has(k)?M.get(k):null), put: async (k,v)=>{M.set(k,v);}, delete: async k=>{M.delete(k);},
      list: async ({prefix,limit}) => ({ keys:[...M.keys()].filter(k=>k.startsWith(prefix)).slice(0,limit||1000).map(name=>({name})) }) };
    const env = { KV, PUSH_TOKEN:'JETON' };
    const contenu = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const vc = new VirtualConsole(); const erreurs = [];
    vc.on('jsdomError', e => erreurs.push(e.message));
    const appelsMiroir = [], appelsGas = [];
    const fauxFetch = async (url, opt) => {
      const u = String(url);
      if (u.includes('workers.dev')) {
        const chemin = u.replace(/^https:\/\/[^/]+/, '');
        if (chemin === '/read') { try { appelsMiroir.push(JSON.parse(opt.body).keys); } catch(e) { appelsMiroir.push(null); } }
        return WK.fetch(new Request('https://worker' + chemin, { method:'POST', body: opt.body }), env);
      }
      let charge = {}; try { charge = JSON.parse(opt.body); } catch(e) {}
      appelsGas.push(charge);
      const rep = surGas ? surGas(charge, M) : null;
      return { ok:true, json: async () => (rep || { success:false, error:'GAS indisponible dans le banc' }) };
    };
    const dom = new JSDOM(contenu, { runScripts:'dangerously', virtualConsole:vc,
      url:'https://planningmedic.github.io/index.html', pretendToBeVisual:true,
      beforeParse(win) {
        win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));   // (14/09/2026) le socle commun, servi comme le vrai site
        /* (17/08/2026) L'appareil compte maintenant : la carte des notifications
           ne se propose plus sur ordinateur. `mobile` simule un téléphone via
           l'écran tactile, comme le fait _appareilMobile() pour les iPad. */
        win.matchMedia = q => ({ matches: !!(mobile && /pointer:\s*coarse/.test(String(q))),
          addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
        win.Element.prototype.scrollIntoView = function () {};
        win.scrollTo = () => {};
        /* Le faux réseau AVANT tout script : l'appel d'ouverture (viewAutoLogin
           → miroirBootDash) part pendant le chargement de la page. */
        win.fetch = fauxFetch;
        if (!win.navigator.sendBeacon) win.navigator.sendBeacon = () => true;
        /* Un navigateur « capable » de notifications : la carte ne dépend
           alors QUE de l'interrupteur côté serveur. */
        Object.defineProperty(win.navigator, 'serviceWorker', { value: { register: async () => ({}) } });
        win.PushManager = function () {};
        win.Notification = { permission: 'default' };
        try { win.sessionStorage.setItem('pmViewCode', CODE); } catch(e) {}
      } });
    const w = dom.window;
    await dodo(900);
    return { w, M, erreurs, appelsMiroir, appelsGas };
  }

  const baseKV = async () => ({
    acces: JSON.stringify({ indisposYear:2027, indisposOuverte:false, users:[
      { h: await sha(CODE), role:'mar', id:'ALPHA', name:'ALPHA', initials:'AL', prenom:'Test' }]}),
    annees: JSON.stringify({ success:true, active:2027, annees:[{annee:2027, statut:'ACTIF'}] }),
    planning_2027: JSON.stringify(planning),
    echanges: JSON.stringify({ success:true, echanges:[demande] }),
  });

  console.log('\n═══ 1. Interrupteur FERMÉ : le dashboard d\'un MAR ne montre RIEN ═══');
  {
    const { w, erreurs, appelsMiroir } = await monterPage(await baseKV(), null); // pas de notif_config → fermé
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    const hero = w.document.getElementById('echangesHero');
    V('la carte « Mes échanges » est INVISIBLE', hero && hero.style.display === 'none');
    V('la carte « Activer les notifications » aussi (même interrupteur)',
      w.document.getElementById('notifCard').style.display === 'none');
    V('la clé a bien été demandée dans l\'appel d\'ouverture (et refusée)',
      appelsMiroir.some(k => Array.isArray(k) && k.indexOf('echanges') > -1), appelsMiroir);
    V('AUCUNE requête miroir dédiée aux échanges (elle voyage avec le reste)',
      !appelsMiroir.some(k => Array.isArray(k) && k.length === 1 && k[0] === 'echanges'), appelsMiroir);
  }

  console.log('\n═══ 2. PILOTE : carte, compteur, liste — et Accepter écrit puis rafraîchit ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:false, pilotes:['ALPHA','BRAVO'] });
    const surGas = (charge, M) => {
      if (charge.action === 'repondreEchange') {
        /* (14/08/2026 — vu en test réel) La copie rapide reste VOLONTAIREMENT
           en retard : la propagation peut prendre quelques secondes en vrai,
           et l'écran affichait « EN ATTENTE » sur une demande acceptée.
           L'écran doit croire la réponse du serveur, pas la relecture. */
        return { success:true, etat:'acceptee' };
      }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs, appelsGas } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    const hero = w.document.getElementById('echangesHero');
    V('la carte est VISIBLE pour le pilote', hero && hero.style.display !== 'none');
    /* (17/08/2026) Ce test exigeait l'inverse : la carte DEVAIT se montrer au
       pilote, quel que soit l'appareil. Le harnais simule un ordinateur — et
       c'est précisément là qu'elle ne doit plus se proposer. Le cas du téléphone
       est repris au bloc 5. */
    V('sur ordinateur, la carte « Activer les notifications » reste cachée',
      w.document.getElementById('notifCard').style.display === 'none');
    V('le compteur annonce la demande en attente', /1 échange attend votre choix/.test(w.document.getElementById('echHeroMain').textContent));

    w.location.hash = '#echanges';
    w.route();
    await dodo(400);
    V('la vue s\'ouvre', w.document.getElementById('echangesView').style.display === 'block');
    const liste = w.document.getElementById('echList').innerHTML;
    V('la demande est affichée dans « À traiter » — don, le donneur, la date (15/11 : deux blocs)', /<h3>À traiter<\/h3>/.test(liste) && /Don de <strong>Dr Bravo<\/strong>/.test(liste) && /<b>12<\/b>/.test(liste), liste.slice(0,300));
    V('le délai d\'expiration est annoncé', /Expire dans \d+ h/.test(liste));
    const btn = [...w.document.querySelectorAll('.ech-accepter')][0];
    V('le receveur a son bouton Accepter', !!btn);

    btn.click();
    await dodo(500);
    const gas = appelsGas.find(c => c.action === 'repondreEchange');
    V('le verbe part au serveur avec l\'identifiant et la réponse', !!gas && gas.id === 'E1' && gas.reponse === 'accepter', gas);
    const apres = w.document.getElementById('echList').innerHTML;
    V('la demande quitte « À traiter » MALGRÉ la copie rapide en retard (défaut du 14/08)', !/À traiter/.test(apres) && !/ech-accepter/.test(apres), apres.slice(0,200));
    V('le compteur de la carte s\'éteint', /Bourse aux gardes/.test(w.document.getElementById('echHeroMain').textContent));
  }

  console.log('\n═══ 3. DÉPOSER (bourse aux gardes, 25/11/2026) : le panneau envoie l\'offre, sans destinataire ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[] });
    let cree = null;
    const surGas = (charge, M) => {
      if (charge.action === 'deposerBourse') { cree = charge; return { success:true, id:'B2', type:'bourse', mode:charge.mode }; }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    V('le bouton Déposer est là (rôle MAR)', w.document.getElementById('echProposerBtn').style.display !== 'none' && /Déposer/.test(w.document.getElementById('echProposerBtn').textContent));
    await w.echOuvrirProposition();
    await dodo(300);
    const selGarde = w.document.getElementById('echSelGarde');
    V('mes gardes à venir sont proposées (celle du 09/03/2027)', selGarde && /09\/03\/2027/.test(selGarde.innerHTML), selGarde && selGarde.innerHTML.slice(0,150));
    V('plus aucune liste de collègues : on ne vise personne', !w.document.getElementById('echSelQui'));
    V('« Les deux » est choisi d\'office', w.document.getElementById('bxM-deux').classList.contains('actif'));
    w.bxModeDepot('echange');
    w.document.getElementById('bxSouhait').value = 'un jour de semaine';
    w.document.getElementById('echEnvoyer').click();
    await dodo(500);
    V('deposerBourse part avec année, date, choix et préférence exacts',
      !!cree && cree.year === 2027 && cree.date === '2027-03-09' && cree.mode === 'echange' && cree.souhait === 'un jour de semaine' && !cree.receveur, cree);
    const liste = w.document.getElementById('echList').innerHTML;
    V('l\'offre apparaît dans « Mes offres » MALGRÉ la copie rapide en retard', /<h3>Mes offres<\/h3>/.test(liste) && /En vitrine/.test(liste) && /<b>9<\/b>/.test(liste), liste.slice(0,500));
    V('le panneau se referme', w.document.getElementById('echProposition').style.display === 'none');
  }

  console.log('\n═══ 4. Noté en vacances : l\'écran pose la question, la confirmation repart (11/11/2026) ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    const reponses = [];
    const surGas = (charge) => {
      if (charge.action === 'repondreEchange') {
        reponses.push(charge);
        return charge.accepteAbsence === true ? { success:true, etat:'acceptee' }
          : { success:false, error:'[ABS] Attention, vous êtes noté en vacances le 12/03/2027. Vous confirmez ? Ce jour sera effacé et remplacé par la garde ou son repos.' };
      }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    const btn = [...w.document.querySelectorAll('.ech-accepter')][0];
    btn.click();
    await dodo(500);
    const msg = w.document.getElementById('echMsg-E1');
    V('la question s\'affiche, sans le préfixe technique', msg.style.display === 'block' && /^Attention, vous êtes noté en vacances le 12\/03\/2027\. Vous confirmez \?/.test(msg.textContent), msg.textContent);
    V('le bouton devient « Confirmer : je prends cette garde »', /Confirmer : je prends cette garde/.test(btn.textContent) && !btn.disabled, btn.textContent);
    V('la première réponse est partie SANS l\'accord', reponses.length === 1 && reponses[0].accepteAbsence !== true, reponses);
    btn.click();
    await dodo(500);
    V('la confirmation repart AVEC l\'accord', reponses.length === 2 && reponses[1].accepteAbsence === true && reponses[1].reponse === 'accepter', reponses);
    V('la demande acceptée quitte « À traiter »', !/ech-accepter/.test(w.document.getElementById('echList').innerHTML));
  }

  console.log('\n═══ 4 sexies. Semaine Réa 1 : la question est posée, en acceptant comme en proposant (12/11/2026) ═══');
  {
    const QUESTION = '[REA1] Attention, la garde du 10/01/2027 tombe dans votre semaine Réa 1 (du 11/01/2027 au 15/01/2027). Vous confirmez ?';
    // a) Le receveur accepte : question, puis confirmation.
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    const reponses = [];
    const surGas = (charge) => {
      if (charge.action === 'repondreEchange') {
        reponses.push(charge);
        return charge.accepteRea1 === true ? { success:true, etat:'acceptee' } : { success:false, error:QUESTION };
      }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    const btn = [...w.document.querySelectorAll('.ech-accepter')][0];
    btn.click();
    await dodo(500);
    const msg = w.document.getElementById('echMsg-E1');
    V('la question s\'affiche, sans le préfixe technique', msg.style.display === 'block' && /^Attention, la garde du 10\/01\/2027 tombe dans votre semaine Réa 1/.test(msg.textContent), msg.textContent);
    V('le bouton devient « Confirmer malgré ma semaine Réa 1 »', /Confirmer malgré ma semaine Réa 1/.test(btn.textContent) && !btn.disabled, btn.textContent);
    V('la première réponse est partie SANS l\'accord', reponses.length === 1 && reponses[0].accepteRea1 !== true, reponses);
    btn.click();
    await dodo(500);
    V('la confirmation repart AVEC l\'accord', reponses.length === 2 && reponses[1].accepteRea1 === true && reponses[1].reponse === 'accepter', reponses);
    V('la demande acceptée quitte « À traiter »', !/ech-accepter/.test(w.document.getElementById('echList').innerHTML));

    // b) Vacances PUIS semaine Réa 1 : les deux accords voyagent ensemble.
    const kv2 = await baseKV();
    kv2.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    const rep2 = [];
    const surGas2 = (charge) => {
      if (charge.action === 'repondreEchange') {
        rep2.push(charge);
        if (charge.accepteAbsence !== true) return { success:false, error:'[ABS] Attention, vous êtes noté en vacances le 10/01/2027. Vous confirmez ? Ce jour sera effacé et remplacé par la garde ou son repos.' };
        return charge.accepteRea1 === true ? { success:true, etat:'acceptee' } : { success:false, error:QUESTION };
      }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const p2 = await monterPage(kv2, surGas2);
    p2.w.location.hash = '#echanges'; p2.w.route();
    await dodo(400);
    const btn2 = [...p2.w.document.querySelectorAll('.ech-accepter')][0];
    btn2.click(); await dodo(500); btn2.click(); await dodo(500); btn2.click(); await dodo(500);
    V('trois touches : la dernière porte les DEUX accords', rep2.length === 3 && rep2[2].accepteAbsence === true && rep2[2].accepteRea1 === true, rep2);
    V('…et la demande quitte « À traiter »', !/ech-accepter/.test(p2.w.document.getElementById('echList').innerHTML));

    /* c) et d) (proposer à un collègue) retirés le 25/11/2026 : la bourse remplace les demandes
       ciblées ; la question posée à celui qui propose un échange est éprouvée dans banc_ecran_bourse.js. */
  }

  console.log('\n═══ 3 bis. Proposer relit le planning du moment, jamais la copie gardée en mémoire (11/11/2026) ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[] });
    const { w, M, erreurs } = await monterPage(kv, (c) => c.action === 'login' ? { success:true, role:'mar', id:'ALPHA', year:2027 } : { success:true });
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    // Pendant que l'appli est ouverte, un échange a lieu : ALPHA n'a plus le 09/03, il a le 11/03.
    const neuf = JSON.parse(JSON.stringify(planning));
    neuf.months[0].doctors[0].days = st(['','','','G','RG','']);
    M.set('planning_2027', JSON.stringify(neuf));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    await w.echOuvrirProposition();
    await dodo(300);
    const sel = w.document.getElementById('echSelGarde');
    V('la garde reçue entre-temps est proposée (11/03)', sel && /11\/03\/2027/.test(sel.innerHTML), sel && sel.innerHTML.slice(0,200));
    V('CONTRE-PREUVE : la garde partie (09/03) n\'est plus proposée', sel && !/09\/03\/2027/.test(sel.innerHTML), sel && sel.innerHTML.slice(0,200));
  }
  console.log('\n═══ 3 quinquies. Rien du planning 2026 ne se propose plus, ni garde ni 18 h (12/11/2026) ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[] });
    kv.annees = JSON.stringify({ success:true, active:2026, annees:[{annee:2026, statut:'ACTIF'}, {annee:2027, statut:'ACTIF'}] });
    // Planning « 2026 » : il court jusqu'au dimanche 3 janvier 2027.
    const j26 = ['2026-12-30', '2026-12-31', '2027-01-02', '2027-01-03'];
    kv.planning_2026 = JSON.stringify({ months: [{ days: j26.map(d => ({ date: d })), doctors: [
      { id:'ALPHA', days: [{ status:'18' }, { status:'G' }, { status:'' }, { status:'G2' }] },
      { id:'BRAVO', days: [{ status:'' }, { status:'' }, { status:'G' }, { status:'RG' }] } ] }] });
    const { w, erreurs } = await monterPage(kv, (c) => (c.action === 'login' || c.action === 'getActiveYear') ? { success:true, role:'mar', id:'ALPHA', year:2026 } : { success:true });
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    await w.echOuvrirProposition();
    await dodo(300);
    const sel = w.document.getElementById('echSelGarde');
    const h = sel ? sel.innerHTML : '';
    V('la garde 2027 est proposée (09/03/2027)', /09\/03\/2027/.test(h), h.slice(0, 300));
    V('les gardes du planning 2026 ne sont plus proposées (31/12/2026, 03/01/2027)', !/31\/12\/2026/.test(h) && !/03\/01\/2027/.test(h), h.slice(0, 300));
    V('le 18 h du planning 2026 n\'est plus proposé non plus (30/12/2026)', !/30\/12\/2026/.test(h), h.slice(0, 300));
    V('la liste ne contient que du 2027', (h.match(/<option/g) || []).length >= 1 && !/\/2026/.test(h), h.slice(0, 300));
    V('l\'ancien avertissement « samedi 2026 » a disparu du code de la page', !/votre récupération ne suivra pas/.test(w.document.documentElement.innerHTML));
  }

  /* 3 ter (donner ou échanger un 18 h à un collègue) retiré le 25/11/2026 : un 18 h se dépose
     à la bourse comme une garde — banc_ecran_bourse.js. */

  console.log('\n═══ 3 quater. Deux 18 h rapprochés : l\'écran pose la question, la confirmation repart (12/11/2026) ═══');
  {
    const Q = '[18H] Attention, avec le 18 h du 12/03/2027 vous ferez deux 18 h de suite (vous êtes déjà de 18 h le 11/03/2027). Vous confirmez ?';
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[Object.assign({}, demande, { id:'E18H', type:'don18' })] });
    const reponses = [];
    const surGas = (charge) => {
      if (charge.action === 'repondreEchange') { reponses.push(charge); return charge.accepte18h === true ? { success:true, etat:'acceptee' } : { success:false, error:Q }; }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    V('la carte dit « 18 h » et « Don de … »', /<b>18 h<\/b><span>Don de <strong>Dr Bravo/.test(w.document.getElementById('echList').innerHTML));
    const btn = [...w.document.querySelectorAll('.ech-accepter')][0];
    btn.click();
    await dodo(500);
    const msg = w.document.getElementById('echMsg-E18H');
    V('la question s\'affiche, sans le préfixe technique', msg.style.display === 'block' && /^Attention, avec le 18 h du 12\/03\/2027 vous ferez deux 18 h de suite/.test(msg.textContent), msg.textContent);
    V('le bouton devient « Confirmer : je prends ce 18 h »', /Confirmer : je prends ce 18 h/.test(btn.textContent) && !btn.disabled, btn.textContent);
    V('la première réponse est partie SANS l\'accord', reponses.length === 1 && reponses[0].accepte18h !== true, reponses);
    btn.click();
    await dodo(500);
    V('la confirmation repart AVEC l\'accord', reponses.length === 2 && reponses[1].accepte18h === true && reponses[1].reponse === 'accepter', reponses);
    V('la demande acceptée quitte « À traiter »', !/ech-accepter/.test(w.document.getElementById('echList').innerHTML));
  }

  V('planning.html : au retour dans l\'appli, le planning se relit après 2 minutes (plus 15)',
    /if \(Date\.now\(\) - _lastFetch < 2\*60\*1000\) return;/.test(fs.readFileSync(path.join(__dirname, '..', 'planning.html'), 'utf8')));

  console.log('\n═══ 4 bis. Annuler sa proposition : deux touches, puis « Annulée » (11/11/2026) ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[Object.assign({}, demande, { id:'E9', demandeur:'ALPHA', receveur:'BRAVO' })] });
    const appels = [];
    const surGas = (charge) => {
      if (charge.action === 'annulerEchange') { appels.push(charge); return { success:true, etat:'annulee' }; }
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    const btn = w.document.querySelector('.ech-annuler');
    V('le demandeur voit « Annuler ma proposition » (et pas Accepter)', !!btn && /Annuler ma proposition/.test(btn.textContent) && !w.document.querySelector('.ech-accepter'));
    btn.click(); await dodo(200);
    V('première touche : on demande confirmation, rien ne part', /Confirmer l'annulation/.test(btn.textContent) && appels.length === 0, btn.textContent);
    btn.click(); await dodo(500);
    V('seconde touche : annulerEchange part avec l\'identifiant', appels.length === 1 && appels[0].id === 'E9', appels);
    V('la proposition annulée quitte l\'écran', !/E9/.test(w.document.getElementById('echList').innerHTML) && !w.document.querySelector('.ech-annuler'));
  }
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    const { w } = await monterPage(kv, (c) => c.action === 'login' ? { success:true, role:'mar', id:'ALPHA', year:2027 } : { success:true });
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    V('le receveur, lui, n\'a pas de bouton Annuler', !w.document.querySelector('.ech-annuler') && !!w.document.querySelector('.ech-accepter'));
  }

  console.log('\n═══ 4 sexies. « Sans objet » : libellé, motif, plus aucun bouton (12/11/2026) ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[
      Object.assign({}, demande, { id:'E20', demandeur:'BRAVO', receveur:'ALPHA', etat:'sansobjet', reponduLe:'2026-11-12T08:00:00.000Z', info:'Le Dr Bravo n\'a plus la garde du 12/01/2027' }),
      Object.assign({}, demande, { id:'E21', demandeur:'BRAVO', receveur:'ALPHA' }) ] });
    const surGas = (charge) => {
      if (charge.action === 'repondreEchange') return { success:true, etat:'sansobjet', error:'La garde du 12/01/2027 est déjà passée' };
      if (charge.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    const html = () => w.document.getElementById('echList').innerHTML;
    V('une demande fermée ne reste pas à l\'écran, jamais le mot interne', !/E20/.test(html()) && !/>sansobjet</.test(html()), html().slice(0, 300));
    V('un seul « Accepter » à l\'écran, celui de la demande en attente', w.document.querySelectorAll('.ech-accepter').length === 1);
    w.document.querySelector('.ech-accepter').click(); await dodo(500);
    V('acceptée trop tard : la carte part et le motif rendu par le serveur s\'affiche en bandeau',
      /Pas fait/.test(html()) && /déjà passée/.test(html()) && !w.document.querySelector('.ech-accepter'), html().slice(0, 400));
  }

  console.log('\n═══ 4 quinquies. Chacun ne voit que SES échanges (11/11/2026) ═══');
  {
    /* Décision du responsable : les échanges des autres ne regardent personne.
       Le serveur filtre (la liste entière partait sur chaque téléphone) et
       le bouton « Tout voir » disparaît pour un MAR. */
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[
      demande,
      Object.assign({}, demande, { id:'E7', demandeur:'CHARLI', receveur:'DELTA' }),
      Object.assign({}, demande, { id:'E8', demandeur:'ALPHA', receveur:'DELTA', etat:'refusee' }) ] });
    const { w } = await monterPage(kv, (c) => c.action === 'login' ? { success:true, role:'mar', id:'ALPHA', year:2027 } : { success:true });
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    const cartes = () => w.document.querySelectorAll('.ech-card').length;
    const html = () => w.document.getElementById('echList').innerHTML;
    V('ALPHA voit sa demande en attente (la refusée est close), rien de CHARLI ↔ DELTA', cartes() === 1 && !/Charli/.test(html()), cartes());
    V('« Tout voir » est caché pour un MAR', w.document.getElementById('echFiltres').style.display === 'none');
    w.echFiltrer(true); await dodo(50);
    V('même « Tout voir » forcé : rien des autres (le serveur ne l\'a pas envoyé)', !/Charli/.test(html()), cartes());
  }
  {
    /* Le filtre du Worker en direct : un MAR, puis l'admin. */
    const wctx = vm.createContext({ globalThis:{}, console, crypto, TextEncoder, Response, Request, URL, JSON, Date, Math, Object, Array, String, Number, Set, Promise });
    wctx.globalThis = wctx; vm.runInContext(src, wctx);
    const WK = wctx.__W, M = new Map();
    const tous = [demande, Object.assign({}, demande, { id:'E7', demandeur:'CHARLI', receveur:'DELTA' })];
    M.set('acces', JSON.stringify({ indisposYear:2027, indisposOuverte:false, users:[
      { h: await sha(CODE), role:'mar', id:'ALPHA', name:'ALPHA', initials:'AL' },
      { h: await sha('ADMINBANC9'), role:'admin', id:'ADMIN', name:'ADMIN', initials:'AD' }]}));
    M.set('notif_config', JSON.stringify({ ouvert:true, pilotes:[] }));
    M.set('echanges', JSON.stringify({ success:true, echanges: tous }));
    const env = { KV:{ get: async k => (M.has(k)?M.get(k):null), put: async ()=>{}, delete: async ()=>{}, list: async ()=>({keys:[]}) }, PUSH_TOKEN:'JETON' };
    const lire = async code => (await (await WK.fetch(new Request('https://worker/read', { method:'POST', body: JSON.stringify({ code, keys:['echanges'] }) }), env)).json());
    const rm = await lire(CODE), ra = await lire('ADMINBANC9');
    const lm = (rm.data && rm.data.echanges && rm.data.echanges.echanges) || [];
    const la = (ra.data && ra.data.echanges && ra.data.echanges.echanges) || [];
    V('Worker : un MAR reçoit 1 demande sur 2 (la sienne)', lm.length === 1 && lm[0].id === 'E1' && rm.data.echanges.success === true, rm);
    V('Worker : l\'admin reçoit les 2', la.length === 2, ra);
  }

  /* 4 ter (l'arrivant en cours d'année proposé comme receveur) retiré le 25/11/2026 : plus de
     liste de collègues, chacun voit toute la bourse. */

  console.log('\n═══ 3 sexies. Choix par carte + panneau : gardes et 18 h jamais mélangés (12/11/2026) ═══');
  {
    const kv = await baseKV();
    kv.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    kv.echanges = JSON.stringify({ success:true, echanges:[] });
    let cree = null;
    const surGas = (c) => {
      if (c.action === 'creerEchange') { cree = c; return { success:true, id:'EP' }; }
      if (c.action === 'login') return { success:true, role:'mar', id:'ALPHA', year:2027 };
      return { success:true };
    };
    const { w, M, erreurs } = await monterPage(kv, surGas);
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0,2));
    const neuf = JSON.parse(JSON.stringify(planning));
    neuf.months[0].doctors[0].days = st(['','G','RG','18','','']);   // ALPHA : garde le 09/03, 18 h le 11/03
    neuf.months[0].doctors[1].days = st(['18','','','','G','RG']);   // BRAVO : 18 h le 08/03, garde le 12/03
    M.set('planning_2027', JSON.stringify(neuf));
    w.Date.now = Date.now;
    w._todayStr = () => '2027-03-01';
    w.location.hash = '#echanges'; w.route();
    await dodo(400);
    await w.echOuvrirProposition();
    await dodo(300);
    const carte = w.document.getElementById('echCarteGarde');
    V('la garde choisie s\'affiche en carte (mardi 9 mars 2027, Garde Réa)', !!carte && /Garde Réa/.test(carte.textContent) && /mardi 9 mars 2027/.test(carte.textContent), carte && carte.textContent);
    V('le titre dit « Ma garde » pour une garde', w.document.getElementById('echLblGarde').textContent === 'Ma garde');
    carte.click(); await dodo(50);
    const voile = () => w.document.getElementById('echVoile');
    V('toucher la carte ouvre le panneau', !!voile());
    const onglets = voile() ? [...voile().querySelectorAll('[data-onglet]')].map(b => b.textContent) : [];
    V('deux onglets : « Mes gardes » et « Mes 18 h », pas de « Tout »', onglets.length === 2 && /Mes gardes/.test(onglets[0]) && /Mes 18 h/.test(onglets[1]) && !/Tout/.test(voile().innerHTML), onglets);
    let lignes = [...voile().querySelectorAll('[data-valeur]')].map(b => b.textContent);
    V('onglet gardes : la garde du 09/03 seule, aucun 18 h', lignes.length === 1 && /Garde Réa/.test(lignes[0]) && !lignes.some(l => /18 h/.test(l)), lignes);
    voile().querySelector('[data-onglet="18"]').click(); await dodo(30);
    lignes = [...voile().querySelectorAll('[data-valeur]')].map(b => b.textContent);
    V('onglet 18 h : le 18 h du 11/03 seul, aucune garde', lignes.length === 1 && /18 h/.test(lignes[0]) && !lignes.some(l => /Garde/.test(l)), lignes);
    V('les lignes sont rangées sous leur mois', /mars 2027/.test(voile().querySelector('.ech-mois').textContent));
    voile().querySelector('[data-valeur]').click(); await dodo(100);
    V('choisir une ligne referme le panneau', !voile());
    V('le 18 h devient la valeur choisie (titre « Mon 18 h », carte 18 h)', w.document.getElementById('echLblGarde').textContent === 'Mon 18 h' && /jeudi 11 mars 2027/.test(carte.textContent), carte.textContent);
    /* La contrepartie choisie chez un collègue (« contre son 18 h ») n'existe plus depuis la bourse
       (25/11/2026) : l'échange se propose sur l'offre d'un collègue. */
  }

  console.log('\n═══ 5. La carte des notifications : téléphone oui, ordinateur non ═══');
  {
    /* (17/08/2026) Vu par le responsable en se connectant depuis son PC : la carte
       s'affichait, avec un texte écrit en dur « sur ce téléphone ». Elle
       apparaissait partout où le navigateur sait recevoir des notifications —
       donc sur les postes du comité. Or l'annonce n'a d'intérêt que sur le
       téléphone qu'on a sur soi, et sur un poste PARTAGÉ elle s'afficherait
       chez le suivant. */
    const kvA = await baseKV(); kvA.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    const surOrdi = await monterPage(kvA, null, false);
    V('ordinateur : la carte ne se propose pas',
      surOrdi.w.document.getElementById('notifCard').style.display === 'none');

    const kvB = await baseKV(); kvB.notif_config = JSON.stringify({ ouvert:true, pilotes:[] });
    const surTel = await monterPage(kvB, null, true);
    V('téléphone : la carte se propose',
      surTel.w.document.getElementById('notifCard').style.display !== 'none');
    V('et son texte parle bien du téléphone',
      /ce téléphone/.test(surTel.w.document.getElementById('notifEtat').textContent));

    /* L'interrupteur serveur reste maître : fermé, même un téléphone ne voit rien. */
    const ferme = await monterPage(await baseKV(), null, true);
    V('canal fermé : même sur téléphone, rien ne se propose',
      ferme.w.document.getElementById('notifCard').style.display === 'none');
  }

  console.log('\n═══ (08/12/2026) Après un geste d\'échange, la page demande la copie SANS la faire attendre ═══');
  {
    const fsM = require('fs'), vm = require('vm');
    const src = fsM.readFileSync(require('path').join(__dirname, '..', 'gas', 'miroir.gs'), 'utf8');
    /* La page : elle demande la poussée APRÈS la réponse, sans l'attendre. */
    {
      const idx = fsM.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
      const bloc = idx.slice(idx.indexOf('const ECH_GESTES_COPIE'), idx.indexOf('async function _apiPostAvecRejeu('));
      const envois = []; let finGeste = null;
      const c3 = vm.createContext({ JSON, Promise, API_URL: 'https://gas', VIEW_CODE: 'C',
        fetch: (u, o) => { envois.push(JSON.parse(o.body)); return new Promise(() => {}); },          // la poussée ne répond JAMAIS
        _apiPostAvecRejeu: (p) => new Promise(r => { finGeste = () => r({ success: true }); }) });
      vm.runInContext(bloc, c3);
      let rendu = null;
      vm.runInContext('apiPost', c3)({ action: 'deposerBourse', year: 2027 }).then(r => { rendu = r; });
      await new Promise(r => setTimeout(r, 5));
      V('pendant le geste : aucune demande de poussée n\'est partie', envois.length === 0 && rendu === null, envois);
      finGeste(); await new Promise(r => setTimeout(r, 5));
      V('le geste rend la main SANS attendre la poussée (qui ne répond jamais ici)', rendu && rendu.success === true, rendu);
      V('…et la demande est partie juste après, avec le code et l\'année', envois.length === 1 && envois[0].action === 'pousserEchanges' && envois[0].code === 'C' && envois[0].year === 2027, envois);
      const c4 = vm.createContext({ JSON, Promise, API_URL: 'x', VIEW_CODE: 'C', fetch: () => { throw new Error('hors ligne'); },
        _apiPostAvecRejeu: async (p) => (p.action === 'annulerEchange' ? { success: false, error: 'refus' } : { success: true }) });
      vm.runInContext(bloc, c4);
      const r5 = await vm.runInContext('apiPost', c4)({ action: 'creerEchange' });
      V('poussée impossible (hors ligne) : le geste réussi reste réussi', r5.success === true);
      const envois6 = []; const c6 = vm.createContext({ JSON, Promise, API_URL: 'x', VIEW_CODE: 'C', fetch: (u, o) => { envois6.push(JSON.parse(o.body)); return Promise.resolve({}); },
        _apiPostAvecRejeu: async (p) => (p.action === 'annulerEchange' ? { success: false, error: 'refus' } : { success: true }) });
      vm.runInContext(bloc, c6);
      await vm.runInContext('apiPost', c6)({ action: 'annulerEchange' });
      await vm.runInContext('apiPost', c6)({ action: 'getPlanningJson', year: 2027 });
      await vm.runInContext('apiPost', c6)({ action: 'saveIndispos' });
      V('geste refusé, ou action qui n\'est pas un échange : aucune demande de poussée', envois6.length === 0, envois6);
      for (const a of ['creerEchange', 'repondreEchange', 'annulerEchange', 'deposerBourse', 'retirerBourse', 'declinerBourse', 'prendreBourse']) {
        if (a !== 'annulerEchange') await vm.runInContext('apiPost', c6)({ action: a });
      }
      V('les gestes d\'échange et de bourse réussis la demandent tous (6 sur 6 ici)', envois6.length === 6 && envois6.every(x => x.action === 'pousserEchanges'), envois6.length);
      V('la liste de la page couvre exactement les actions que le serveur range dans « échanges »',
        JSON.stringify(Object.keys(vm.runInContext('ECH_GESTES_COPIE', c6)).sort()) === JSON.stringify((src.match(/const MIROIR_APRES_ECRITURE = \{[\s\S]*?\n\};/)[0].match(/^\s*(\w+):\s*\[[^\]]*'echanges'/gm) || []).map(l => l.trim().split(':')[0]).sort()),
        [Object.keys(vm.runInContext('ECH_GESTES_COPIE', c6)).sort()]);
      V('sans barre de chargement : la demande ne passe pas par l\'appel habituel de la page', !/_apiPostDirect|_apiBar/.test(bloc.slice(0, bloc.indexOf('async function apiPost('))));
    }
  }

  console.log('\n' + ok + ' OK · ' + ko + ' en échec');
  if (ko) process.exit(1);
})();
