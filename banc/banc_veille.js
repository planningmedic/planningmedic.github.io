/* ═══ BANC — VEILLE BIBLIOGRAPHIQUE ═══
   Défaut trouvé à la PREMIÈRE collecte réelle (08/08/2026) : la suppression
   de la liste blanche de types, justifiée pour les 23 revues d'anesthésie-
   réanimation, avait aussi été appliquée aux 18 généralistes. Résultat :
   axe croisé 1 040 articles/180 j au lieu de ~31/90 j, total 114/semaine
   pour une cible de 50-80.
   Ici on exécute le VRAI gas/veille.gs et on lit les requêtes envoyées à
   PubMed : la liste blanche doit figurer dans l'axe croisé, et SEULEMENT là. */
const vm = require('vm'), fs = require('fs');
const { Classeur } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };

const BLANCHE = '"Randomized Controlled Trial"[Publication Type]';
const NOIRE   = '"editorial"[Publication Type]';

/* Monte un monde où UrlFetchApp répond à esearch/esummary selon `plan`,
   en gardant la trace de chaque requête. */

/* (15/09/2026) Une fiche PubMed au format efetch XML, comme le vrai PubMed la rend. */
function ficheXml(pmid, o) {
  o = o || {};
  const auteurs = (o.auteurs || []).map(a => '<Author><LastName>' + a.split(' ')[0] + '</LastName><Initials>' + (a.split(' ')[1] || '') + '</Initials></Author>').join('');
  const types = (o.pubtypes || ['Journal Article']).map(t => '<PublicationType UI="D016428">' + t + '</PublicationType>').join('');
  const mesh = (o.mesh || []).map(m => '<MeshHeading><DescriptorName>' + m + '</DescriptorName></MeshHeading>').join('');
  const kw = (o.motscles || []).map(k => '<Keyword>' + k + '</Keyword>').join('');
  const d = (o.date || '2026-09-01').split('-');
  return '<PubmedArticle><MedlineCitation><PMID Version="1">' + pmid + '</PMID><Article PubModel="Print">'
    + '<Journal><ISOAbbreviation>' + (o.revue || 'Anesthesiology') + '</ISOAbbreviation><Title>' + (o.revue || 'Anesthesiology') + '</Title>'
    + '<JournalIssue><PubDate><Year>' + d[0] + '</Year><Month>' + d[1] + '</Month><Day>' + d[2] + '</Day></PubDate></JournalIssue></Journal>'
    + '<ArticleTitle>' + (o.titre || 'Article ' + pmid) + '</ArticleTitle>'
    + (o.resume ? '<Abstract><AbstractText Label="RESULTS">' + o.resume + '</AbstractText></Abstract>' : '')
    + '<AuthorList>' + auteurs + '</AuthorList><PublicationTypeList>' + types + '</PublicationTypeList></Article>'
    + '<MeshHeadingList>' + mesh + '</MeshHeadingList><KeywordList>' + kw + '</KeywordList></MedlineCitation>'
    + '<PubmedData><ArticleIdList><ArticleId IdType="pubmed">' + pmid + '</ArticleId>' + (o.doi ? '<ArticleId IdType="doi">' + o.doi + '</ArticleId>' : '') + '</ArticleIdList></PubmedData></PubmedArticle>';
}
function efetchXml(params, fabrique) {
  return '<?xml version="1.0"?><PubmedArticleSet>' + (params.get('id') || '').split(',').filter(Boolean).map(id => ficheXml(id, fabrique ? fabrique(id) : {})).join('') + '</PubmedArticleSet>';
}
function monde(plan) {
  const props = {};   // (15/09) propriétés du script (VEILLE_DERNIER_SUCCES)
  const requetes = [];
  const journal = [];
  const ctx = vm.createContext({
    console, JSON, Date, Number, String, Object, Array, Math, Error, isNaN, parseInt, encodeURIComponent,
    SpreadsheetApp: { getActiveSpreadsheet: () => monde.cl },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ onWeekDay: () => ({ atHour: () => ({ create: () => {} }) }) }) }), WeekDay: { MONDAY: 1 }, deleteTrigger: () => {} },
    Utilities: { sleep: ms => pauses.push(ms), formatDate: () => new Date().toISOString().slice(0, 10) },   // (15/09) la vraie date : la fenêtre des résumés en dépend
    Logger: { log: m => journal.push(String(m)) },
    _isoDate: v => String(v || ''),
    _bat_: nom => battements.push(nom),
    logAction: m => logs.push(String(m)),
    _configRows_: () => [['CLE', 'VALEUR']],
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = String(v); } }) },
    getAnthropicToken: () => monde.jetonIA === undefined ? 'sk-test' : monde.jetonIA,   // (15/09) passe 4
    UrlFetchApp: { fetch: (url, opt) => {
      if (/api\.anthropic\.com/.test(String(url))) {   // (15/09) l'API de résumé : réponse programmable
        const body = JSON.parse(opt.payload); appelsIA.push(body);
        const rep = monde.ia ? monde.ia(body) : { code: 200, texte: 'Résumé de test en deux phrases. Seconde phrase.' };
        return { getResponseCode: () => rep.code || 200, getContentText: () => JSON.stringify({ content: [{ type: 'text', text: rep.texte || '' }] }) };
      }
      const params = new URLSearchParams(opt.payload);
      const endpoint = url.split('/').pop();
      requetes.push({ endpoint, term: params.get('term') || '', id: params.get('id') || '' });
      // (15/09) codes HTTP programmables : monde.codes est une file de codes à servir avant les 200
      const code = (monde.codes && monde.codes.length) ? monde.codes.shift() : 200;
      // (15/09) efetch rend du XML brut : le plan peut rendre une chaîne, servie telle quelle
      const rep = code === 200 ? plan(endpoint, params) : null;
      return { getResponseCode: () => code, getContentText: () => code === 200 ? (typeof rep === 'string' ? rep : JSON.stringify(rep)) : 'Too Many Requests' };
    } },
  });
  const pauses = [], battements = [], logs = [], appelsIA = []; ctx.__pauses = pauses; ctx.__props = props; ctx.__battements = battements; ctx.__logs = logs;
  ctx.globalThis = ctx;
  monde.cl = new Classeur();
  vm.runInContext(fs.readFileSync('../gas/veille.gs', 'utf8'), ctx);
  return { ctx, requetes, journal, cl: monde.cl, pauses, battements, logs, props, appelsIA };
}

(async () => {
  console.log('\n═══ 1. La configuration par défaut porte la liste blanche ═══');
  {
    const { ctx } = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', ctx);
    const cfg = vm.runInContext('_readVeilleCfg()', ctx);
    V('les lignes PUBTYPE sont relues (5 types)', cfg.pubtypes.length === 5, cfg.pubtypes);
    V('essai randomisé, méta-analyse, revue systématique, recommandations',
      ['Randomized Controlled Trial', 'Meta-Analysis', 'Systematic Review', 'Practice Guideline', 'Guideline']
        .every(t => cfg.pubtypes.indexOf(t) !== -1), cfg.pubtypes);
    const clause = vm.runInContext('_veilleListeBlanche(_readVeilleCfg())', ctx);
    V('la clause assemble les 5 types en OU', (clause.match(/\[Publication Type\]/g) || []).length === 5 && clause.indexOf(BLANCHE) !== -1, clause);
    V('les 24 revues directes (Chest comprise depuis le 22/12) et 17 croisées sont là', cfg.revues.length === 24 && cfg.general.length === 17 && cfg.revues.indexOf('Chest') !== -1, [cfg.revues.length, cfg.general.length]);
  }

  console.log('\n═══ 2. Le défaut du 08/08 : la liste blanche ne bride QUE l\'axe croisé ═══');
  {
    /* PubMed simulé : l'axe croisé SANS liste blanche rendrait 1 040 articles
       (le chiffre mesuré en production). Avec, il en rend 12. */
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const term = params.get('term') || '';
        const direct  = term.indexOf('"Anesthesiology"[Journal]') !== -1;
        const general = term.indexOf('"N Engl J Med"[Journal]') !== -1;
        if (direct && general) return { esearchresult: { count: '0', idlist: [] } };       // étiquetage par thème
        if (direct)  return { esearchresult: { count: '3', idlist: ['101', '102', '103'] } };
        if (general) {
          if (term.indexOf(BLANCHE) === -1) {                                              // RÉGRESSION : sans bride
            const ids = []; for (let i = 0; i < 1000; i++) ids.push(String(2000 + i));
            return { esearchresult: { count: '1040', idlist: ids } };
          }
          return { esearchresult: { count: '1', idlist: ['201'] } };
        }
        return { esearchresult: { count: '0', idlist: [] } };
      }
      if (endpoint === 'efetch.fcgi') return efetchXml(params, id => ({ titre: 'Article ' + id, revue: 'Rev' }));   // (15/09) fiches en XML
      return {};
    };
    const { ctx, requetes, journal } = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', ctx);
    const res = vm.runInContext('runVeille()', ctx);

    const qDirect  = requetes.filter(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"Anesthesiology"[Journal]') !== -1 && q.term.indexOf('"N Engl J Med"[Journal]') === -1);
    const qGeneral = requetes.filter(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"N Engl J Med"[Journal]') !== -1 && q.term.indexOf('"Anesthesiology"[Journal]') === -1);
    V('une requête par axe est bien partie', qDirect.length === 1 && qGeneral.length === 1, [qDirect.length, qGeneral.length]);
    V('l\'axe croisé PORTE la liste blanche', qGeneral.length && qGeneral[0].term.indexOf(BLANCHE) !== -1);
    V('l\'axe direct N\'EN porte AUCUNE', qDirect.length && qDirect[0].term.indexOf(BLANCHE) === -1, qDirect.length && qDirect[0].term.slice(0, 200));
    V('la liste NOIRE reste sur les deux axes', qDirect.length && qGeneral.length && qDirect[0].term.indexOf(NOIRE) !== -1 && qGeneral[0].term.indexOf(NOIRE) !== -1);
    V('résultat : axe croisé bridé (1 article, pas 1 040)', res.axeCroise === 1, res.axeCroise);
    V('le total en articles/semaine est calculé et rendu', typeof res.parSemaine === 'number' && res.parSemaine < 80, res.parSemaine);
    V('le journal annonce le total par semaine et la cible', journal.some(l => l.indexOf('articles/semaine') !== -1 && l.indexOf('cible 50-80') !== -1), journal.slice(-3));
    V('le journal détaille chaque axe en /sem', journal.some(l => l.indexOf('/sem') !== -1 && l.indexOf('axe direct') !== -1), journal.slice(-3));
  }

  console.log('\n═══ 3. Liste blanche vidée : l\'axe croisé tourne mais le journal prévient ═══');
  {
    const { ctx, requetes, journal, cl } = monde(() => ({ esearchresult: { count: '0', idlist: [] }, result: {} }));
    vm.runInContext('getOrCreateVeilleTabs()', ctx);
    const feuille = cl.getSheetByName('VEILLE_CFG');
    feuille.lignes = feuille.lignes.filter(l => String(l[0]).toUpperCase() !== 'PUBTYPE');
    const cfg = vm.runInContext('_readVeilleCfg()', ctx);
    V('plus aucune ligne PUBTYPE lue', cfg.pubtypes.length === 0, cfg.pubtypes);
    vm.runInContext('runVeille()', ctx);
    const qGeneral = requetes.filter(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"N Engl J Med"[Journal]') !== -1 && q.term.indexOf('"Anesthesiology"[Journal]') === -1);
    V('l\'axe croisé part quand même, sans bride', qGeneral.length === 1 && qGeneral[0].term.indexOf(BLANCHE) === -1, qGeneral.length);
    V('mais le journal crie', journal.some(l => l.indexOf('PUBTYPE') !== -1 && l.indexOf('⚠️') !== -1), journal.slice(0, 3));
  }

  console.log('\n═══ 4. veilleReinitConfig réécrit bien les lignes PUBTYPE ═══');
  {
    const { ctx, cl } = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', ctx);
    const feuille = cl.getSheetByName('VEILLE_CFG');
    feuille.lignes = feuille.lignes.filter(l => String(l[0]).toUpperCase() !== 'PUBTYPE');   // ancienne config
    vm.runInContext('veilleReinitConfig()', ctx);
    const cfg = vm.runInContext('_readVeilleCfg()', ctx);
    V('après réécriture, les 5 types sont revenus', cfg.pubtypes.length === 5, cfg.pubtypes);
  }

  console.log('\n═══ 5. Contrat SOURCE : les codes que index.html filtre, rien d\'autre ═══');
  {
    /* Défaut du 08/08 (15 h 44) : la refonte écrivait 'Revue'/'Généraliste',
       le filtre source de l'écran compare à 'REVUE'/'GENERAL'/'THEME' →
       aucun article affiché hors « Toutes sources ». Ici on lit le VRAI
       index.html pour extraire les codes du filtre, et on exige que
       getVeille ne serve QUE ces codes-là. */
    const html = fs.readFileSync('../index.html', 'utf8');
    const bloc = html.slice(html.indexOf('onVSource'), html.indexOf('vThemeSel'));
    const codes = [];
    (html.match(/onchange="onVSource[\s\S]{0,400}?<\/select>/) || [''])[0]
      .replace(/<option value="([^"]+)"/g, (m, v) => { codes.push(v); return m; });
    V('le filtre de l\'écran expose bien des codes', codes.length >= 2 && codes.indexOf('REVUE') !== -1 && codes.indexOf('GENERAL') !== -1, codes);

    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const term = params.get('term') || '';
        const direct  = term.indexOf('"Anesthesiology"[Journal]') !== -1;
        const general = term.indexOf('"N Engl J Med"[Journal]') !== -1;
        if (direct && general) return { esearchresult: { count: '0', idlist: [] } };
        if (direct)  return { esearchresult: { count: '2', idlist: ['301', '302'] } };
        if (general) return { esearchresult: { count: '1', idlist: ['401'] } };
        return { esearchresult: { count: '0', idlist: [] } };
      }
      if (endpoint === 'efetch.fcgi') return efetchXml(params, id => ({ titre: 'A' + id, revue: 'Rev', resume: 'Résumé.' }));   // (15/09) fiches en XML · (20/10) avec résumé : un généraliste sans résumé n'entre plus
      return {};
    };
    const { ctx, cl } = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', ctx);
    vm.runInContext('runVeille()', ctx);
    const feuille = cl.getSheetByName('VEILLE');
    const colSrc = feuille.lignes.slice(1).map(l => l[6]);
    V('runVeille écrit les codes (REVUE×2, GENERAL×1)', colSrc.filter(v => v === 'REVUE').length === 2 && colSrc.filter(v => v === 'GENERAL').length === 1, colSrc);
    // Lignes héritées du réglage fautif (les 2 044 du 08/08) : normalisées à la lecture
    feuille.appendRow(['500', '2026-07-01', 'Hérité 1', '', 'NEJM', '', 'Généraliste', '', '', 'N', 'N', '2026-08-08', '', '']);
    feuille.appendRow(['501', '2026-07-02', 'Hérité 2', '', 'BJA',  '', 'Revue',       '', '', 'N', 'N', '2026-08-08', '', '']);
    const g = vm.runInContext('getVeille()', ctx);
    const sources = g.items.map(i => i.source);
    V('getVeille traduit les libellés hérités en codes', sources.indexOf('Généraliste') === -1 && sources.indexOf('Revue') === -1, sources);
    V('chaque source servie est un code que l\'écran sait filtrer', sources.every(v => codes.indexOf(v) !== -1), sources);
    const h1 = g.items.find(i => i.pmid === '500'), h2 = g.items.find(i => i.pmid === '501');
    V('Généraliste → GENERAL, Revue → REVUE', h1 && h1.source === 'GENERAL' && h2 && h2.source === 'REVUE', [h1 && h1.source, h2 && h2.source]);
  }

  console.log('\n═══ 6. Dates : epubdate au jour près prime, sinon repli (défaut des blocs par revue) ═══');
  {
    /* Mesuré le 08/08 : 925/2 044 articles datés au « 01 » par sortpubdate
       → blocs par revue à l'écran. epubdate au jour près pour 27/30. */
    const { ctx } = monde(() => ({}));
    const d = o => vm.runInContext('_veilleDatePub(' + JSON.stringify(o) + ')', ctx);
    V('epubdate "2026 Feb 7" prime sur le sortpubdate au 01',
      d({ epubdate: '2026 Feb 7', sortpubdate: '2026/06/01 00:00' }) === '2026-02-07',
      d({ epubdate: '2026 Feb 7', sortpubdate: '2026/06/01 00:00' }));
    V('jour sur un chiffre → zéro devant', d({ epubdate: '2026 Jun 1' }) === '2026-06-01', d({ epubdate: '2026 Jun 1' }));
    V('epubdate vide → repli sortpubdate', d({ epubdate: '', sortpubdate: '2026/04/01 00:00' }) === '2026-04-01');
    V('epubdate au mois seul ("2026 Feb") → repli', d({ epubdate: '2026 Feb', sortpubdate: '2026/05/01 00:00' }) === '2026-05-01');
    V('epubdate exotique ("2026 Jan-Feb") → repli', d({ epubdate: '2026 Jan-Feb', sortpubdate: '2026/05/01 00:00' }) === '2026-05-01');
    V('rien du tout → chaîne vide', d({}) === '');
  }

  console.log('\n═══ 7. Filtre par revues cochées (v1.29) — piloté au clic dans la vraie page ═══');
  {
    const { JSDOM, VirtualConsole } = require('jsdom');
    const vcons = new VirtualConsole(); const erreurs = [];
    vcons.on('jsdomError', e => erreurs.push(e.message));
    const dom = new JSDOM(fs.readFileSync('../index.html', 'utf8'), {
      runScripts: 'dangerously', virtualConsole: vcons,
      url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
      beforeParse(win) {
        win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));   // (14/09/2026) le socle commun, servi comme le vrai site
        win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
        win.Element.prototype.scrollIntoView = function () {};
        win.scrollTo = () => {};
      } });
    const w = dom.window;
    w.fetch = async () => ({ ok:true, json: async () => ({ success:false }) });
    await new Promise(r => setTimeout(r, 400));
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 2));

    /* Trois articles, deux revues. VEILLE_ITEMS est un `let` de page,
       invisible depuis w.* : on passe par le chemin PUBLIC — miroirRead
       remplacée (déclaration `function`, donc propriété de window),
       puis le vrai openVeille(). (v1.30 : openVeille lit DEUX clés miroir.) */
    w.miroirRead = async () => ({ success:true, data: {
      veille: { success:true, count:3, enrich:false, items: [
        { pmid:'1', date:'2026-08-01', titre:'Un',    auteurs:'', revue:'Anesthesiology', doi:'', source:'REVUE', score:null, resume:'', lu:false, star:false, ajoute:'', pubtype:'', themes:[] },
        { pmid:'2', date:'2026-08-02', titre:'Deux',  auteurs:'', revue:'Crit Care',      doi:'', source:'REVUE', score:null, resume:'', lu:false, star:false, ajoute:'', pubtype:'', themes:[] },
        { pmid:'3', date:'2026-08-03', titre:'Trois', auteurs:'', revue:'Anesthesiology', doi:'', source:'REVUE', score:null, resume:'', lu:false, star:false, ajoute:'', pubtype:'', themes:['NVPO'] },
      ] },
      veille_marques: { parMar: {} },
    } });
    await w.openVeille();
    const panneau = w.document.getElementById('vRevPanel');
    const cases = panneau.querySelectorAll('input[type=checkbox]');
    V('le panneau liste les 2 revues présentes', cases.length === 2, cases.length);
    V('rien de coché → 3 cartes affichées', w.document.querySelectorAll('.veille-card').length === 3);
    V('le bouton dit simplement « Revues » quand rien n\'est coché (v1.29)', w.document.getElementById('vRevBtn').textContent === 'Revues' && !w.document.getElementById('vRevBtn').classList.contains('actif'), w.document.getElementById('vRevBtn').textContent);

    // On coche Anesthesiology, AU CLIC.
    const caseAnesth = [...cases].find(c => c.value === 'Anesthesiology');
    caseAnesth.click();
    V('cocher une revue → 2 cartes, la bonne revue', w.document.querySelectorAll('.veille-card').length === 2
      && [...w.document.querySelectorAll('.vc-journal')].every(el => el.textContent === 'Anesthesiology'));
    V('le bouton annonce le compte et passe en couleur', w.document.getElementById('vRevBtn').textContent === '1 revue' && w.document.getElementById('vRevBtn').classList.contains('actif'), w.document.getElementById('vRevBtn').textContent);
    V('le choix est mémorisé sur l\'appareil', w.localStorage.getItem('pmVeilleRevues') === '["Anesthesiology"]', w.localStorage.getItem('pmVeilleRevues'));

    // « Toutes les revues » remet tout.
    panneau.querySelector('.vrev-clear').click();
    V('« Toutes les revues » → 3 cartes et mémoire vidée', w.document.querySelectorAll('.veille-card').length === 3
      && w.localStorage.getItem('pmVeilleRevues') === '[]');

    // Cumul avec le filtre thème : Anesthesiology cochée ET thème NVPO
    // → seul l'article 3 (Anesthesiology + NVPO) reste.
    [...panneau.querySelectorAll('input[type=checkbox]')].find(c => c.value === 'Anesthesiology').click();
    w.onVTheme('NVPO');
    V('cumul revue + thème → seule la carte qui a les deux', w.document.querySelectorAll('.veille-card').length === 1
      && /Trois/.test(w.document.querySelector('.vc-title').textContent));
  }

  console.log('\n═══ 8. Lu/★ PAR MAR (GAS) : deux collègues ne se marchent plus dessus ═══');
  {
    const plan = () => ({ esearchresult: { count: '0', idlist: [] }, result: {} });
    const { ctx, cl } = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', ctx);
    const feuille = cl.getSheetByName('VEILLE');
    feuille.appendRow(['700', '2026-08-01', 'Article commun', '', 'BJA', '', 'REVUE', '', '', 'N', 'N', '2026-08-08', '', '']);
    ctx.__A = { id: 'BOISSY' }; ctx.__B = { id: 'SUBLET' };

    // Sans identité : refus.
    let r = vm.runInContext("markVeille('700','lu',true)", ctx);
    V('markVeille SANS identité est refusé', r.success === false && /identité/.test(r.error), r);

    // A marque lu, B marque ★ — même article.
    r = vm.runInContext("markVeille('700','lu',true, __A)", ctx);
    V('BOISSY marque « lu »', r.success === true, r);
    r = vm.runInContext("markVeille('700','star',true, __B)", ctx);
    V('SUBLET marque « ★ »', r.success === true, r);

    const parMar = vm.runInContext('_veilleMarquesParMar()', ctx);
    V('chacun sa ligne : BOISSY lu, pas ★', parMar.BOISSY && parMar.BOISSY.lus[0] === '700' && parMar.BOISSY.stars.length === 0, parMar.BOISSY);
    V('SUBLET ★, pas lu', parMar.SUBLET && parMar.SUBLET.stars[0] === '700' && parMar.SUBLET.lus.length === 0, parMar.SUBLET);

    // getVeille fusionne les marques DU MAR passé (repli GAS du dashboard).
    let g = vm.runInContext('getVeille(__A)', ctx);
    let it = g.items.find(i => i.pmid === '700');
    V('getVeille(BOISSY) : lu=vrai, ★=faux', it && it.lu === true && it.star === false, it && [it.lu, it.star]);
    g = vm.runInContext('getVeille(__B)', ctx);
    it = g.items.find(i => i.pmid === '700');
    V('getVeille(SUBLET) : lu=faux, ★=vrai — la marque de BOISSY ne déteint pas', it && it.lu === false && it.star === true, it && [it.lu, it.star]);
    g = vm.runInContext('getVeille()', ctx);
    it = g.items.find(i => i.pmid === '700');
    V('getVeille() SANS user (instantané miroir) : marques neutres', it && it.lu === false && it.star === false);

    // Idempotence + repentir.
    vm.runInContext("markVeille('700','lu',true, __A)", ctx);
    vm.runInContext("markVeille('700','lu',false, __A)", ctx);
    const pm2 = vm.runInContext('_veilleMarquesParMar()', ctx);
    V('re-poser puis retirer : plus de « lu », pas de ligne dupliquée', (!pm2.BOISSY || pm2.BOISSY.lus.length === 0)
      && cl.getSheetByName('VEILLE_MARQUES').lignes.filter(l => l[0] === 'BOISSY' && String(l[1]) === '700').length === 1, pm2.BOISSY);

    r = vm.runInContext("markVeille('999999','lu',true, __A)", ctx);
    V('PMID inconnu : refusé (article introuvable)', r.success === false && /introuvable/.test(r.error), r);

    // Les colonnes LU/STAR partagées de VEILLE sont mortes : getVeille les ignore.
    feuille.lignes[1][9] = 'O'; feuille.lignes[1][10] = 'O';
    g = vm.runInContext('getVeille()', ctx);
    it = g.items.find(i => i.pmid === '700');
    V('les anciennes colonnes partagées ne sont PLUS lues', it && it.lu === false && it.star === false);
  }

  console.log('\n═══ 9. File locale des marques (v1.30) : rien ne se perd, même téléphone verrouillé ═══');
  {
    const { JSDOM, VirtualConsole } = require('jsdom');
    const faireDom = (transportOk, envois, graine) => {
      const vcons = new VirtualConsole();
      const dom = new JSDOM(fs.readFileSync('../index.html', 'utf8'), {
        runScripts: 'dangerously', virtualConsole: vcons,
        url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
        beforeParse(win) {
          win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));   // (14/09/2026) le socle commun, servi comme le vrai site
          win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
          win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = () => {};
        } });
      const w = dom.window;
      if (graine) Object.keys(graine).forEach(k => w.localStorage.setItem(k, graine[k]));
      w.fetch = async () => ({ ok:true, json: async () => ({ success:false }) });   // pas de miroir
      // apiPost remplacée : capture des envois, succès selon transportOk.
      w.apiPost = async (p) => {
        if (p.action === 'getVeille') return { success:true, count:1, enrich:false, items:[
          { pmid:'800', date:'2026-08-01', titre:'Art', auteurs:'', revue:'BJA', doi:'', source:'REVUE', score:null, resume:'', lu:false, star:false, ajoute:'', pubtype:'', themes:[] }] };
        if (p.action === 'markVeille') { if (!transportOk()) throw new Error('transport mort'); envois.push(p); return { success:true }; }
        return { success:true };
      };
      return w;
    };

    // Acte 1 : transport MORT — on marque, la file retient, l'écran est à jour.
    let envois1 = [];
    const w1 = faireDom(() => false, envois1, null);
    await new Promise(r => setTimeout(r, 350));
    await w1.openVeille();
    w1.toggleV('800', 'lu'); w1.toggleV('800', 'star');
    await new Promise(r => setTimeout(r, 50));
    V('transport mort : rien ne part', envois1.length === 0);
    const file1 = JSON.parse(w1.localStorage.getItem('pmVeilleFile') || '[]');
    V('mais la file locale retient les 2 marques', file1.length === 2, file1);
    const compteur1 = w1.document.getElementById('veilleCount').textContent;
    V('l\'écran montre déjà « 0 non lus » (optimisme, transport mort compris)', /0 non lus/.test(compteur1), compteur1);

    // Acte 2 : « téléphone rouvert » — nouvelle page, MÊME localStorage, transport VIVANT.
    let envois2 = [];
    const w2 = faireDom(() => true, envois2, { pmVeilleFile: w1.localStorage.getItem('pmVeilleFile') });
    await new Promise(r => setTimeout(r, 350));
    await w2.openVeille();
    await new Promise(r => setTimeout(r, 80));
    V('à la réouverture, les 2 marques PARTENT au serveur', envois2.filter(e => e.action === 'markVeille').length === 2, envois2);
    V('et la file locale se vide', JSON.parse(w2.localStorage.getItem('pmVeilleFile') || '[]').length === 0);
    V('la marque rejouée porte les bons champs', envois2.some(e => e.pmid === '800' && e.field === 'lu' && e.value === true), envois2);

    // Deux gestes contraires sur le même champ : une seule entrée, le dernier gagne.
    w2.toggleV('800', 'lu');   // false (était true après rejeu... l'écran : true → false)
    w2.toggleV('800', 'lu');   // true
    const f2 = JSON.parse(w2.localStorage.getItem('pmVeilleFile') || '[]');
    V('même champ retouché : une seule entrée en file (le dernier geste)', f2.filter(m => m.pmid === '800' && m.field === 'lu').length <= 1, f2);

    // L'option morte « Thèmes » a quitté le menu sources.
    const opts = [...w2.document.querySelectorAll('select.vsel option')].map(o => o.value);
    V('l\'option « THEME » du menu sources est retirée', opts.indexOf('THEME') === -1, opts);
    V('REVUE et GENERAL, elles, restent', opts.indexOf('REVUE') !== -1 && opts.indexOf('GENERAL') !== -1);
  }

    console.log('\n═══ Le lundi 6 h de PubMed : HTTP 429 (production, 31/08, 07/09, 14/09) ═══');
  /* Le passage plantait au 23e appel — un par thème — sur « Too Many Requests », et
     n'écrivait rien ; le battement de cœur, écrit en tête de fonction, restait vert. */
  {
    const plan = (endpoint, params) => endpoint === 'esearch.fcgi' ? { esearchresult: { count: '1', idlist: ['99999001'] } }
      : efetchXml(params, () => ({ titre: 'Essai', date: '2026-09-10', revue: 'Anesthesiology' }));
    const m = monde(plan); monde.codes = [429, 429];   // les deux premiers appels : refusés, puis tout passe
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const r = vm.runInContext('runVeille()', m.ctx);
    V('deux 429 successifs : la veille réessaie et aboutit', r && r.success === true, r);
    V('…après des pauses croissantes (3 s puis 8 s), pas immédiatement', m.pauses.includes(3000) && m.pauses.includes(8000), m.pauses.slice(0, 4));
    V('le battement de cœur est écrit UNE fois, à la fin, après le succès', m.battements.length === 1 && m.battements[0] === 'runVeille');
    V('une ligne est laissée dans LOGS avec le bilan', m.logs.some(l => /^veille — \d+ nouveaux, \d+ écrits/.test(l)), m.logs);
    const m2 = monde(plan); monde.codes = [429, 429, 429, 429];   // quatre refus : on renonce
    vm.runInContext('getOrCreateVeilleTabs()', m2.ctx);
    let err = null; try { vm.runInContext('runVeille()', m2.ctx); } catch (e) { err = e.message; }
    V('quatre 429 : l\'erreur remonte (Google la montre dans Exécutions), avec le nombre d\'essais', /HTTP 429 après 4 essais/.test(err || ''), err);
    V('…et AUCUN battement : le Diagnostic verra la veille en retard', m2.battements.length === 0, m2.battements);
    V('…mais une ligne LOGS dit l\'échec', m2.logs.some(l => /^veille — ÉCHEC : PubMed/.test(l)), m2.logs);
    V('une erreur non passagère (HTTP 400) ne fait pas réessayer', (() => { const m3 = monde(plan); monde.codes = [400]; vm.runInContext('getOrCreateVeilleTabs()', m3.ctx); try { vm.runInContext('runVeille()', m3.ctx); } catch (e) { return /HTTP 400$/.test(e.message) && !m3.pauses.includes(3000); } return false; })());
    monde.codes = [];
  }

  console.log('\n═══ Frugal et pertinent (15/09/2026) : fiches en un appel, thèmes locaux, note expliquée ═══');
  {
    const fabrique = id => ({
      '701': { titre: 'Prone Positioning in <i>ARDS</i>: a Randomized Trial', resume: 'Mechanical ventilation and prone positioning in acute respiratory distress syndrome. Norepinephrine dose was recorded.', pubtypes: ['Journal Article', 'Randomized Controlled Trial', 'Multicenter Study'], auteurs: ['Guerin C', 'Reignier J', 'Richard JC', 'Beuret P'], doi: '10.1000/x701', date: '2026-09-10', revue: 'Anesthesiology' },
      '702': { titre: 'Letter to the editor on airway management', pubtypes: ['Letter'], date: '2026-08-01', revue: 'Anesthesiology' },
      '703': { titre: 'Study protocol for a trial of sepsis bundles', resume: 'sepsis and septic shock', pubtypes: ['Journal Article'], date: '2026-09-01', revue: 'Anesthesiology' },
      '801': { titre: 'Delirium after surgery: systematic review', resume: 'postoperative cognitive outcomes', pubtypes: ['Systematic Review'], mesh: ['Delirium'], date: '2026-09-05', revue: 'N Engl J Med' },
    }[id] || {});
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const term = params.get('term') || '';
        if (term.indexOf('"Anesthesiology"[Journal]') !== -1 && term.indexOf('"N Engl J Med"[Journal]') === -1) return { esearchresult: { count: '3', idlist: ['701', '702', '703'] } };
        if (term.indexOf('"N Engl J Med"[Journal]') !== -1) return { esearchresult: { count: '1', idlist: ['801'] } };
        return { esearchresult: { count: '0', idlist: [] } };
      }
      return efetchXml(params, fabrique);
    };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const res = vm.runInContext('runVeille()', m.ctx);
    const esearch = m.requetes.filter(q => q.endpoint === 'esearch.fcgi').length, efetch = m.requetes.filter(q => q.endpoint === 'efetch.fcgi').length;
    V('DEUX requêtes esearch (une par axe), plus AUCUNE par thème', esearch === 2, esearch);
    V('les fiches viennent d\'efetch, en un lot', efetch === 1 && m.requetes.every(q => q.endpoint !== 'esummary.fcgi'), efetch);
    const f = m.cl.getSheetByName('VEILLE'); const L = f.lignes.slice(1); const par = {}; L.forEach(l => { par[String(l[0])] = l; });
    V('15 colonnes écrites, la 15e est MOTIF', f.lignes[0][14] === 'MOTIF' && L.every(l => l.length === 15), f.lignes[0]);
    V('le titre est débarrassé des balises (<i>ARDS</i>)', par['701'][2] === 'Prone Positioning in ARDS: a Randomized Trial', par['701'][2]);
    V('quatre auteurs → trois puis « et al. »', /^Guerin C, Reignier J, Richard JC et al\.$/.test(par['701'][3]), par['701'][3]);
    const d701 = par['701'][1];   // date LOCALE (minuit de la machine) : toISOString() la décalerait d'un jour hors UTC (Europe/Paris → la veille à 22:00Z)
    const jour701 = d701 instanceof Date ? d701.getFullYear() + '-' + String(d701.getMonth() + 1).padStart(2, '0') + '-' + String(d701.getDate()).padStart(2, '0') : String(d701).slice(0, 10);
    V('DOI, revue et date lus dans la fiche', par['701'][5] === '10.1000/x701' && par['701'][4] === 'Anesthesiology' && jour701 === '2026-09-10', [par['701'][5], par['701'][4], jour701]);
    // (21/10/2026) thèmes AFFICHÉS = ceux du titre quand il y en a : « Norepinephrine dose was recorded » (résumé) ne range plus l'essai en Hémodynamique
    V('thèmes posés LOCALEMENT : ceux du titre quand il y en a (Ventilation et SDRA), pas ceux cités en passant dans le résumé', par['701'][13] === 'Ventilation et SDRA', par['701'][13]);
    V('…et depuis les descripteurs MeSH (Delirium → Neurologie et délire)', /Neurologie et délire/.test(par['801'][13]), par['801'][13]);
    V('le type retenu est le plus fort (ECR devant Multicenter)', par['701'][12] === 'Randomized Controlled Trial', par['701'][12]);
    const n = id => Number(par[id][7]);
    // (20/10 23 h) barème « plus fin » : 100 est rare ; un ECR spécialisé à thème au titre reste au-dessus de 75
    V('un ECR de revue spécialisée avec résumé et thème au titre est haut (≥ 60 sur l\'échelle fine du 23/10)', n('701') >= 60, n('701'));
    V('une lettre sans résumé est tout en bas (< 30)', n('702') < 30, n('702'));
    V('un protocole d\'essai est pénalisé (< 60)', n('703') < 60, n('703'));
    // (20/10/2026) Règle du responsable : une grande revue généraliste compte le plus — sa revue systématique rejoint l'ECR spécialisé en tête.
    V('une revue systématique de grande revue généraliste est haute (≥ 60), loin devant le protocole', n('801') >= 60 && n('801') > n('703') + 30, [n('801'), n('703'), n('701')]);
    V('le motif dit pourquoi, en clair', /ECR/.test(par['701'][14]) && /thème/.test(par['701'][14]) && /au titre/.test(par['701'][14]) && /revue spécialisée/.test(par['701'][14]), par['701'][14]);
    V('…et pour la lettre aussi', /lettre\/éditorial/.test(par['702'][14]) && /sans résumé/.test(par['702'][14]), par['702'][14]);
    const g = vm.runInContext('getVeille()', m.ctx);
    V('getVeille expose la note et le motif, et trie par note', g.items[0].pmid === '701' && g.items[0].motif.length > 0 && g.items[g.items.length - 1].pmid === '702', g.items.map(i => i.pmid + ':' + i.score));
    V('le passage réussi pose VEILLE_DERNIER_SUCCES', !!m.props.VEILLE_DERNIER_SUCCES, m.props);
  }
  console.log('\n═══ La fenêtre : depuis le dernier passage réussi, pas 180 jours ═══');
  {
    const plan = () => ({ esearchresult: { count: '0', idlist: [] } });
    const jours = (depuis) => { const m = monde(plan); if (depuis) m.props.VEILLE_DERNIER_SUCCES = new Date(Date.now() - depuis * 86400000).toISOString(); vm.runInContext('getOrCreateVeilleTabs()', m.ctx); vm.runInContext('runVeille()', m.ctx); const q = m.requetes.find(r => r.endpoint === 'esearch.fcgi'); return q ? Number(new URLSearchParams(m.requetes[0].raw || '').get('reldate')) || m.journalFenetre : null; };
    // + 60 s : _veilleFenetreJours arrondit l'âge au jour SUPÉRIEUR ; pile N jours, la moindre milliseconde écoulée avant sa lecture de l'horloge donnait N+1 (banc instable)
    const fen = (depuis) => { const m = monde(plan); if (depuis) m.props.VEILLE_DERNIER_SUCCES = new Date(Date.now() - depuis * 86400000 + 60000).toISOString(); return vm.runInContext('_veilleFenetreJours(180)', m.ctx); };
    V('premier passage (aucun marqueur) : la fenêtre entière, 180 j', fen(null) === 180);
    V('passage 7 jours après un succès : 21 j (7 + 14 de marge, plancher 21)', fen(7) === 21, fen(7));
    V('40 jours après : 54 j', fen(40) === 54, fen(40));
    V('un an après : borné à 180 j', fen(400) === 180);
  }

  console.log('\n═══ Le type d\'étude lu dans le titre (13/10/2026) — défaut constaté en production ═══');
  {
    // Le 12/10, trois ECR (Anesth Analg, J Clin Anesth) arrivaient en « Journal Article » :
    // PubMed n'étiquette le type qu'à l'indexation. Notés 66-72 au lieu de 100.
    const m0 = monde(() => ({ esearchresult: { count: '0', idlist: [] } }));
    const tt = t => vm.runInContext('_veilleTypeTitre(' + JSON.stringify(t) + ')', m0.ctx);
    V('« … : A Randomized Clinical Trial » → ECR', tt('Effect of Deep Versus Moderate Neuromuscular Block on Chronic Postsurgical Pain: A Randomized Clinical Trial') === 'ECR');
    V('« randomised » (orthographe britannique) → ECR', tt('Remimazolam versus propofol: a randomised controlled trial') === 'ECR');
    V('« … of randomized trials: a meta-analysis » → méta-analyse, pas ECR', tt('Tranexamic acid in hip surgery: a meta-analysis of randomized trials') === 'META');
    V('« Systematic Review and Meta-Analysis » → méta-analyse', tt('Hypoalbuminaemia and complications: A Systematic Review and Meta-Analysis') === 'META');
    V('« A Scoping Review » → rien (pas une revue systématique)', tt('Intravenous Immunoglobulin in Cardiac Surgery: A Scoping Review') === '');
    V('analyse secondaire d\'un ECR → PAS un ECR', tt('Delirium after surgery: a secondary analysis of a randomized trial') === '');
    V('analyse post hoc d\'un ECR → PAS un ECR', tt('Post hoc analysis of a randomized controlled trial of ketamine') === '');
    V('protocole d\'essai randomisé → PAS un ECR', tt('Study protocol for a randomised trial of goal-directed therapy') === '');
    V('« randomized » sans « trial » → rien', tt('Randomized allocation in observational cohorts') === '');
    V('cohorte rétrospective → rien', tt('Impact of an Enhanced Recovery Framework on Opioid Use: A Retrospective Cohort Study') === '');

    const fabrique = id => ({
      '901': { titre: 'Fluid responsiveness-guided preinduction volume optimization and postinduction hypotension: A randomized clinical trial', resume: 'Intraoperative hypotension and fluid responsiveness in frailty.', pubtypes: ['Journal Article'], date: '2026-10-09', revue: 'Anesthesiology' },
      '902': { titre: 'Hypoalbuminaemia and postoperative complications: A Systematic Review and Meta-Analysis', resume: 'postoperative complications and nutrition', pubtypes: ['Journal Article', 'Review'], date: '2026-10-06', revue: 'Anesthesiology' },
      '903': { titre: 'Sepsis bundles: a secondary analysis of a randomized trial', resume: 'sepsis and septic shock', pubtypes: ['Journal Article'], date: '2026-10-06', revue: 'Anesthesiology' },
    }[id] || {});
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const term = params.get('term') || '';
        if (term.indexOf('"Anesthesiology"[Journal]') !== -1 && term.indexOf('"N Engl J Med"[Journal]') === -1) return { esearchresult: { count: '3', idlist: ['901', '902', '903'] } };
        return { esearchresult: { count: '0', idlist: [] } };
      }
      return efetchXml(params, fabrique);
    };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    vm.runInContext('runVeille()', m.ctx);
    const L = m.cl.getSheetByName('VEILLE').lignes.slice(1); const par = {}; L.forEach(l => { par[String(l[0])] = l; });
    V('un ECR encore étiqueté « Journal Article » prend le bonus ECR (≥ 60)', Number(par['901'][7]) >= 60 && /^ECR/.test(par['901'][14]), [par['901'][7], par['901'][14]]);
    V('une méta-analyse étiquetée « Review » est notée méta-analyse, pas revue', /^méta-analyse/.test(par['902'][14]) && Number(par['902'][7]) >= 58, [par['902'][7], par['902'][14]]);
    V('une analyse secondaire reste sans bonus ECR (< 90)', Number(par['903'][7]) < 90 && !/ECR/.test(par['903'][14]), [par['903'][7], par['903'][14]]);

    const rl = (t, s, mo) => vm.runInContext('_veilleRenoterLigne_(' + JSON.stringify(t) + ',' + JSON.stringify(s) + ',' + JSON.stringify(mo) + ')', m0.ctx);
    const a = rl('X: a randomized controlled trial', 60, 'étude · revue spécialisée · 1 thème');
    V('rattrapage : « étude » (+8) devient ECR (+35) → 60 − 8 + 35 = 87', a && a.note === 87 && a.motif === 'ECR · revue spécialisée · 1 thème', a);
    const b = rl('X: a systematic review and meta-analysis', 62, 'revue · revue spécialisée · 2 thèmes');
    V('rattrapage : « revue » (+10) devient méta-analyse (+30) → 82, le « revue spécialisée » reste', b && b.note === 82 && b.motif === 'méta-analyse · revue spécialisée · 2 thèmes', b);
    const c = rl('X: a randomized trial', 66, 'revue spécialisée · 1 thème · récent');
    V('rattrapage : aucun type (+0) devient ECR → 66 + 35 = 101, plafonné à 100', c && c.note === 100 && /^ECR · revue spécialisée/.test(c.motif), c);
    V('rattrapage : un article déjà noté ECR n\'est pas touché', rl('X: a randomized trial', 90, 'ECR · revue spécialisée') === null);
    V('rattrapage : une revue systématique déjà notée ne devient pas méta-analyse', rl('X: systematic review and meta-analysis', 80, 'revue systématique · revue spécialisée') === null);
    V('rattrapage : un article d\'avant la note (SCORE vide) n\'est pas touché', rl('X: a randomized trial', '', '') === null);
    V('rattrapage : un titre sans type n\'est pas touché', rl('Retrospective cohort of 49,394 patients', 70, 'revue spécialisée') === null);

    const f = m.cl.getSheetByName('VEILLE'); const iS = f.lignes[0].indexOf('SCORE'), iM = f.lignes[0].indexOf('MOTIF');
    const r901 = f.lignes.findIndex(l => String(l[0]) === '901'), r903 = f.lignes.findIndex(l => String(l[0]) === '903');
    f.lignes[r901][iS] = 66; f.lignes[r901][iM] = 'revue spécialisée · 2 thèmes · récent';   // l'état d'avant le correctif
    const avant903 = [f.lignes[r903][iS], f.lignes[r903][iM]];
    const res = vm.runInContext('veilleRenoterParTitre()', m.ctx);
    V('veilleRenoterParTitre corrige l\'ECR sous-noté (66 → 100)', Number(f.lignes[r901][iS]) === 100 && /^ECR/.test(f.lignes[r901][iM]), [f.lignes[r901][iS], f.lignes[r901][iM]]);
    V('…ne touche pas l\'analyse secondaire', f.lignes[r903][iS] === avant903[0] && f.lignes[r903][iM] === avant903[1]);
    V('…et ne compte qu\'une correction (la méta-analyse était déjà juste)', res.corriges === 1, res);
    V('…relancé, ne change plus rien', vm.runInContext('veilleRenoterParTitre()', m.ctx).corriges === 0);
  }

  console.log('\n═══ Nouvel habillage v1.22 (13/10/2026) — thèmes en rangée, sections, cartes à anneau — piloté au clic ═══');
  {
    const { JSDOM, VirtualConsole } = require('jsdom');
    const vcons = new VirtualConsole(); const erreurs = [];
    vcons.on('jsdomError', e => erreurs.push(e.message));
    const page = fs.readFileSync('../index.html', 'utf8');
    const dom = new JSDOM(page, {
      runScripts: 'dangerously', virtualConsole: vcons,
      url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
      beforeParse(win) {
        win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
        win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
        win.Element.prototype.scrollIntoView = function () {};
        win.scrollTo = () => {};
      } });
    const w = dom.window, d = w.document;
    const envois = [];
    w.fetch = async (u, o) => { try { envois.push(JSON.parse(o && o.body || '{}')); } catch (e) {} return { ok:true, json: async () => ({ success:true }) }; };
    await new Promise(r => setTimeout(r, 400));
    const it = (pmid, titre, revue, score, themes, motif, extra) => Object.assign({ pmid:String(pmid), date:'2026-10-0' + (pmid % 9 + 1), titre, auteurs:'Dupont A', revue, doi:'', source:'REVUE', score, resume:'', lu:false, star:false, ajoute:'', pubtype:'', themes, motif }, extra || {});
    w.miroirRead = async () => ({ success:true, data: {
      veille: { success:true, items: [
        it(10, 'Essai A', 'Anesth Analg', 100, ['Hémodynamique', 'Douleur périopératoire'], 'ECR · revue spécialisée · 2 thèmes', { resume:'Moins de douleur à 3 mois.', pubtype:'Journal Article', ajoute:new Date().toISOString().slice(0, 10) }),
        it(11, 'Méta B', 'BJA', 90, ['Hémodynamique'], 'méta-analyse · revue spécialisée'),
        it(12, 'Cohorte C', 'Anaesthesia', 80, ['Hémodynamique'], 'étude · revue spécialisée'),
        it(13, 'Article D', 'Anesthesiology', 70, ['Hémodynamique'], 'revue spécialisée'),
        it(14, 'Article E', 'BJA', 60, ['Douleur périopératoire'], 'revue spécialisée'),
        it(15, 'Revue F', 'Crit Care', null, [], '', { pubtype:'Systematic Review' }),
      ] },
      veille_marques: { parMar: {} },
    } });
    try { w.localStorage.removeItem('pmVeilleRevues'); w.localStorage.removeItem('pmVeilleFile'); } catch (e) {}
    await w.openVeille();
    const cartes = () => [...d.querySelectorAll('#veilleList .veille-card')];
    const titres = () => cartes().map(c => c.querySelector('.vc-title').textContent);
    const chips = () => [...d.querySelectorAll('#vThemeRail .vt-chip')].map(c => c.textContent.replace(/\s+/g, ' ').trim());
    V('la page se charge sans erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 2));
    V('le menu déroulant des thèmes a disparu, la rangée de pastilles le remplace', !d.getElementById('vThemeSel') && !!d.getElementById('vThemeRail'));
    V('la rangée : « Tous les thèmes » puis chaque thème avec son compte, « Autres » en dernier', JSON.stringify(chips()) === JSON.stringify(['Tous les thèmes', 'Hémodynamique 4', 'Douleur périopératoire 2', 'Autres 1']), chips());
    const secs = [...d.querySelectorAll('#veilleList .vt-sec')].map(sct => sct.querySelector('h3').textContent + ':' + sct.querySelectorAll('.veille-card').length);
    V('vue rangée : 3 meilleurs par thème, un article une seule fois', JSON.stringify(secs) === JSON.stringify(['Hémodynamique:3', 'Douleur périopératoire:1', 'Autres:1']), secs);
    const plus = [...d.querySelectorAll('#veilleList .vt-sec')].map(sct => (sct.querySelector('.vt-more') || { textContent:'' }).textContent.trim());
    V('« Voir les N → » dès qu\'un thème a plus d\'articles que ses cartes ; rien sous « Autres », complet', JSON.stringify(plus) === JSON.stringify(['Voir les 4 →', 'Voir les 2 →', '']), plus);
    const cA = cartes()[0];
    V('carte : anneau avec la note, étiquette du type d\'après la note (ECR → Essai randomisé)', cA.querySelector('.vc-ring b').textContent === '100' && cA.querySelector('.vc-type').textContent === 'Essai randomisé', [cA.querySelector('.vc-ring b').textContent, cA.querySelector('.vc-type').textContent]);
    V('…méta-analyse et étude reconnues aussi', /Méta-analyse/.test(cartes()[1].querySelector('.vc-type').textContent) && /Étude/.test(cartes()[2].querySelector('.vc-type').textContent));
    const cF = cartes().find(c => /Revue F/.test(c.textContent));
    V('sans note ni motif : « – » dans l\'anneau, type pris dans PubMed (Revue systématique)', cF.querySelector('.vc-ring b').textContent === '–' && cF.querySelector('.vc-type').textContent === 'Revue systématique');
    V('le résumé garde son étiquette « En deux lignes », le pourquoi de la note reste sous le titre', /En deux lignes/.test(cA.querySelector('.vc-resume').textContent) && /ECR · revue spécialisée/.test(cA.querySelector('.vc-motif').textContent));
    V('la revue est dans la ligne du type', cA.querySelector('.vc-journal').textContent === 'Anesth Analg');
    V('« Cette semaine » et la légende des couleurs restent en tête', !!d.querySelector('#veilleList .vt-legend'));
    V('« Cette semaine » compte par le type de la carte (l\'ECR d\'après la note, pas « étude »)', /1 essai randomisé/.test((d.querySelector('#veilleList .vs-semaine') || { textContent:'' }).textContent), (d.querySelector('#veilleList .vs-semaine') || {}).textContent);

    d.querySelector('.vt-more').click();
    V('« Voir les 4 » ouvre le thème : 4 cartes, triées par note', JSON.stringify(titres()) === JSON.stringify(['Essai A', 'Méta B', 'Cohorte C', 'Article D']), titres());
    V('…la pastille du thème s\'allume, un bouton « ← Tous les thèmes » apparaît', /Hémodynamique/.test(d.querySelector('#vThemeRail .vt-chip.on').textContent) && !!d.querySelector('#veilleList .vt-back'));
    w.onVSort('journal');
    V('tri « Par revue » : ordre alphabétique des revues', JSON.stringify(cartes().map(c => c.querySelector('.vc-journal').textContent)) === JSON.stringify(['Anaesthesia', 'Anesth Analg', 'Anesthesiology', 'BJA']), cartes().map(c => c.querySelector('.vc-journal').textContent));
    V('« Par revue » figure dans le menu de tri', [...d.querySelectorAll('select.vsel option')].some(o => o.value === 'journal'));
    w.onVSort('relevance');
    d.querySelector('#veilleList .vt-back').click();
    V('« ← Tous les thèmes » revient à la vue rangée', d.querySelectorAll('#veilleList .vt-sec').length === 3);

    [...d.querySelectorAll('#veilleList .vc-th')].find(b => b.textContent === 'Douleur périopératoire').click();
    V('toucher le thème d\'une carte ouvre ce thème (2 articles)', JSON.stringify(titres()) === JSON.stringify(['Essai A', 'Article E']), titres());
    [...d.querySelectorAll('#vThemeRail .vt-chip')][0].click();

    w.onVSearch('cohorte');
    V('une recherche donne la liste à plat, sans sections', cartes().length === 1 && d.querySelectorAll('#veilleList .vt-sec').length === 0);
    w.onVSearch('');

    cartes()[0].querySelector('.vc-act').click();
    await new Promise(r => setTimeout(r, 30));
    V('« Marquer lu » : la carte quitte les non lus…', !titres().includes('Essai A'), titres());
    V('…et la marque part au serveur (file locale inchangée)', envois.some(e => e.action === 'markVeille' && e.pmid === '10' && e.field === 'lu' && e.value === true), envois);
    V('la rangée recompte sans l\'article lu', chips()[1] === 'Hémodynamique 3', chips());

    const sombre = (page.match(/html\[data-theme="dark"\] \{[\s\S]*?\}/) || [''])[0];
    V('les 5 couleurs de type existent aussi en mode sombre', ['ecr', 'meta', 'rs', 'reco', 'aut'].every(k => sombre.indexOf('--vt-' + k + ':') !== -1 && sombre.indexOf('--vt-' + k + '-bg:') !== -1));
    V('aucune erreur JavaScript pendant toute la navigation', erreurs.length === 0, erreurs.slice(0, 2));
    // (20/10/2026, v1.29) La recherche n'était pas assez visible (le responsable) : en tête, pleine largeur ; puis les marques ; puis Sources | Revues | Tri.
    const barre = d.getElementById('veilleToolbar');
    const enfants = [...barre.children].map(e => e.className.split(' ')[0]);
    V('v1.29 : la barre se lit dans l\'ordre recherche, marques, puis 3 menus', JSON.stringify(enfants) === JSON.stringify(['vsearch-big', 'vfilter', 'vsel', 'vrev-wrap', 'vsel']), enfants);
    const champ = barre.querySelector('.vsearch-big input');
    V('…la recherche a sa loupe et une invite claire', !!barre.querySelector('.vsearch-big svg') && champ.placeholder === 'Chercher un article, un auteur…');
    const cssBarre = (page.match(/\.vsearch-big input\{[^}]*\}/) || [''])[0];
    V('…texte de 16 px : l\'iPhone ne zoome pas la page en touchant la recherche', /font:500 16px/.test(cssBarre), cssBarre);
    V('…recherche et marques sur toute la largeur, les 3 menus de même largeur, libellé centré', /\.veille-toolbar\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/.test(page) && /\.veille-toolbar \.vsearch-big,\.veille-toolbar \.vfilter\{grid-column:1\/-1\}/.test(page) && /\.veille-toolbar \.vsel\{[^}]*text-align-last:center/.test(page));
    const menus = [...barre.querySelectorAll('select.vsel')];
    V('…libellés courts : « Sources » et « Tri »', menus[0].options[menus[0].selectedIndex].text === 'Sources' && menus[1].options[menus[1].selectedIndex].text === 'Tri', menus.map(m => m.options[m.selectedIndex].text));
    menus[0].value = 'GENERAL'; menus[0].dispatchEvent(new w.Event('change'));
    V('…un menu changé passe en couleur, revenu au défaut il redevient neutre', menus[0].classList.contains('actif') && (menus[0].value = '', menus[0].dispatchEvent(new w.Event('change')), !menus[0].classList.contains('actif')));
    champ.value = 'Méta B'; champ.dispatchEvent(new w.Event('input'));
    V('…taper dans la nouvelle recherche filtre bien la liste', titres().length === 1 && titres()[0] === 'Méta B', titres());
    champ.value = ''; champ.dispatchEvent(new w.Event('input'));
    V('…et l\'écran ne lui impose plus « flex » en dur (sinon la grille serait écrasée)', d.getElementById('veilleToolbar').style.display === '' && !/getElementById\('veilleToolbar'\)\.style\.display = VEILLE_ITEMS\.length \? 'flex'/.test(page), d.getElementById('veilleToolbar').style.display);
  }

  console.log('\n═══ Essai récent d\'une revue généraliste, pas encore étiqueté par PubMed (20/10/2026) — défaut constaté en production ═══');
  {
    /* Production, 20/10 : VASSPR et l'essai dobutamine + noradrénaline (JAMA)
       absents de la veille ; aucun article JAMA entré depuis le 19/09. L'axe
       croisé exigeait l'étiquette « Randomized Controlled Trial », posée par
       PubMed des semaines après la parution. PubMed simulé : l'essai n'a QUE
       « Journal Article » ; il ne répond qu'à une requête qui lit le titre. */
    const TYPE_TITRE = '("randomized"[Title] OR "randomised"[Title]) AND "trial"[Title]';
    const TITRE = 'Effect of Vasopressin Initiation Threshold on Septic Shock Mortality: A Cluster Crossover Randomized Strategy Trial';
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const term = params.get('term') || '';
        const general = term.indexOf('"JAMA"[Journal]') !== -1 && term.indexOf('"Anesthesiology"[Journal]') === -1;
        // le marqueur exact de la clause « titre » (« randomized »/« trial » figurent déjà dans la liste noire des protocoles)
        if (general && term.indexOf(TYPE_TITRE) !== -1)
          return { esearchresult: { count: '1', idlist: ['301'] } };
        return { esearchresult: { count: '0', idlist: [] } };
      }
      if (endpoint === 'efetch.fcgi') return efetchXml(params, () => ({ titre: TITRE, revue: 'JAMA', pubtypes: ['Journal Article'], resume: 'In septic shock, early vasopressin did not reduce mortality.', date: new Date().toISOString().slice(0, 10) }));
      return {};
    };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const res = vm.runInContext('runVeille()', m.ctx);
    const qG = m.requetes.filter(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"JAMA"[Journal]') !== -1 && q.term.indexOf('"Anesthesiology"[Journal]') === -1);
    const qD = m.requetes.filter(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"Anesthesiology"[Journal]') !== -1);
    const lignes = m.cl.getSheetByName('VEILLE').lignes.slice(1);
    V('l\'essai JAMA non étiqueté entre dans la veille', res.axeCroise === 1 && lignes.some(l => String(l[0]) === '301'), [res.axeCroise, lignes.length]);
    const l = lignes.find(x => String(x[0]) === '301') || [];
    V('…comme article de revue généraliste, noté en essai randomisé', l[6] === 'GENERAL' && /ECR/.test(String(l[14])) && Number(l[7]) >= 70, [l[6], l[7], l[14]]);
    V('l\'étiquette PubMed reste acceptée (la liste blanche n\'est pas remplacée)', qG.length === 1 && qG[0].term.indexOf(BLANCHE) !== -1);
    V('le titre écarte analyses secondaires, post hoc et protocoles', qG.length === 1 && ['"secondary"[Title]', '"post hoc"[Title]', '"protocol"[Title]'].every(x => qG[0].term.indexOf(x) !== -1));
    V('l\'axe direct n\'est pas touché (aucune restriction de type)', qD.length >= 1 && qD.every(q => q.term.indexOf(TYPE_TITRE) === -1 && q.term.indexOf(BLANCHE) === -1), qD.map(q => q.term.slice(0, 120)));
    const t = qG.length ? qG[0].term : ''; let prof = 0, mini = 0; for (const ch of t) { if (ch === '(') prof++; if (ch === ')') prof--; mini = Math.min(mini, prof); }
    V('la requête envoyée à PubMed a ses parenthèses équilibrées', t && prof === 0 && mini === 0, prof);
    const mots = /"[^"]*\b(of|for|the|a|and|after|in|on|to|with)\b[^"]*"\[Title\]/i;
    V('aucune expression de titre ne contient de mot vide (PubMed les ignorerait)', t && !mots.test(t), (t.match(mots) || [])[0]);
  }

  console.log('\n═══ Archivage (20/10/2026) : plus de 3 mois → hors de l\'écran, sauf pour qui l\'a étoilé ═══');
  {
    /* Production, 20/10 : 2 820 articles, ~75 de plus chaque semaine, rien jamais retiré.
       Règle du responsable : un ancien quitte l'écran sauf pour le MAR qui l'a étoilé. */
    const jour = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    const ligne = (pmid, pub, ajoute, titre) => [pmid, pub, titre || 'Article ' + pmid, 'Dupont A', 'Anesthesiology', '', 'REVUE', 70, '', 'N', 'N', ajoute, '', 'Hémodynamique', 'revue spécialisée'];
    const remplir = (m, lignes, marques) => {
      vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
      const v = m.cl.getSheetByName('VEILLE'); lignes.forEach(l => v.lignes.push(l.map(x => x)));
      v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
      const mq = m.cl.getSheetByName('VEILLE_MARQUES'); (marques || []).forEach(x => mq.lignes.push(x));
      // la doublure coerce comme le vrai Sheets : les dates texte deviennent des objets Date
      v.lignes.slice(1).forEach(l => { [1, 11].forEach(c => { if (/^\d{4}-\d{2}-\d{2}$/.test(String(l[c]))) l[c] = new Date(l[c] + 'T00:00:00'); }); });
    };
    const lignes = [
      ligne('501', jour(180), jour(60), 'Ancien sans étoile'),
      ligne('502', jour(180), jour(60), 'Ancien étoilé par le MAR 7'),
      ligne('503', jour(180), jour(10), 'Parution ancienne, entré il y a 10 jours'),
      ligne('504', jour(30),  jour(30), 'Récent'),
      ligne('505', jour(180), '',       'Sans date d\'entrée'),
      ligne('506', jour(150), jour(100), 'Ancien, étoile RETIRÉE'),
    ];
    const marques = [['7', '502', 'N', 'O', new Date()], ['9', '501', 'O', 'N', new Date()], ['7', '506', 'N', 'N', new Date()]];
    const m = monde(() => ({ esearchresult: { count: '0', idlist: [] } }));
    remplir(m, lignes, marques);
    const r1 = vm.runInContext('veilleArchiver()', m.ctx);
    const restent = () => m.cl.getSheetByName('VEILLE').lignes.slice(1).map(l => String(l[0] || '')).filter(Boolean);
    const arch = () => (m.cl.getSheetByName('VEILLE_ARCHIVE') || { lignes: [] }).lignes;
    V('2 anciens sans étoile partent (une marque « lu » ou une étoile retirée ne protège pas)', r1.archives === 2 && JSON.stringify(restent()) === JSON.stringify(['502', '503', '504', '505']), [r1, restent()]);
    V('ils sont DÉPLACÉS dans VEILLE_ARCHIVE, en-tête compris, rien n\'est effacé', arch().length === 3 && arch()[0][0] === 'PMID' && arch().slice(1).map(l => l[0]).join() === '501,506' && arch()[1][2] === 'Ancien sans étoile', arch().map(l => l[0]));
    V('l\'ancien étoilé par un collègue reste dans VEILLE', restent().indexOf('502') !== -1);
    V('une parution ancienne entrée il y a 10 jours reste (au moins 4 semaines à l\'écran)', restent().indexOf('503') !== -1);
    V('sans date d\'entrée : prudence, on garde', restent().indexOf('505') !== -1);
    const r2 = vm.runInContext('veilleArchiver()', m.ctx);
    V('un second passage n\'archive rien et ne duplique rien', r2.archives === 0 && arch().length === 3, [r2, arch().length]);

    const g = vm.runInContext('getVeille()', m.ctx);
    const vx = {}; g.items.forEach(i => { vx[i.pmid] = i.vieux; });
    V('getVeille marque « vieux » l\'ancien étoilé, pas les autres', vx['502'] === true && vx['503'] === false && vx['504'] === false && vx['505'] === false, vx);

    // Un article archivé ne revient pas, même sur la fenêtre pleine de 180 jours (marqueur perdu)
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const t = params.get('term') || '';
        return t.indexOf('"Anesthesiology"[Journal]') !== -1 ? { esearchresult: { count: '2', idlist: ['501', '507'] } } : { esearchresult: { count: '0', idlist: [] } };
      }
      if (endpoint === 'efetch.fcgi') return efetchXml(params, id => ({ titre: 'Article ' + id, revue: 'Anesthesiology' }));
      return {};
    };
    const m2 = monde(plan); remplir(m2, lignes, marques);
    vm.runInContext('veilleArchiver()', m2.ctx);
    const rr = vm.runInContext('runVeille()', m2.ctx);
    const ids2 = m2.cl.getSheetByName('VEILLE').lignes.slice(1).map(l => String(l[0] || '')).filter(Boolean);
    V('runVeille : un article archivé n\'est pas recollecté, le nouveau entre', ids2.indexOf('501') === -1 && ids2.indexOf('507') !== -1 && rr.trouves === 1, [ids2, rr.trouves]);
    V('runVeille archive en fin de passage et le rapporte', typeof rr.archives === 'number' && m2.logs.some(l => /archivés/.test(l)), m2.logs.slice(-1));

    // Le seuil vit dans VEILLE_CFG (ARCHIVE_MOIS) ; absent → 3 mois
    const m3 = monde(() => ({})); remplir(m3, [ligne('601', jour(150), jour(60))]);
    const cfg3 = m3.cl.getSheetByName('VEILLE_CFG');
    V('la configuration par défaut porte ARCHIVE_MOIS = 3', cfg3.lignes.some(l => l[0] === 'PARAM' && l[1] === 'ARCHIVE_MOIS' && String(l[2]) === '3'));
    cfg3.lignes = cfg3.lignes.map(l => (l[1] === 'ARCHIVE_MOIS' ? ['PARAM', 'ARCHIVE_MOIS', '6', 'O'] : l));
    V('ARCHIVE_MOIS = 6 : un article de 5 mois reste', vm.runInContext('veilleArchiver()', m3.ctx).archives === 0);
    cfg3.lignes = cfg3.lignes.filter(l => l[1] !== 'ARCHIVE_MOIS');
    V('ligne ARCHIVE_MOIS absente du classeur : 3 mois par défaut', vm.runInContext('veilleArchiver()', m3.ctx).archives === 1);

    // L'écran : l'ancien n'est montré qu'à qui l'a étoilé — piloté dans la vraie page
    const { JSDOM, VirtualConsole } = require('jsdom');
    const vcons = new VirtualConsole(); const erreurs = []; vcons.on('jsdomError', e => erreurs.push(e.message));
    const ouvrir = async (mesEtoiles) => {
      const dom = new JSDOM(fs.readFileSync('../index.html', 'utf8'), {
        runScripts: 'dangerously', virtualConsole: vcons, url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
        beforeParse(win) {
          win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
          win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
          win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = () => {};
        } });
      const w = dom.window;
      w.fetch = async () => ({ ok:true, json: async () => ({ success:true }) });
      await new Promise(r => setTimeout(r, 300));
      const art = (pmid, titre, vieux) => ({ pmid, date:'2026-06-01', titre, auteurs:'', revue:'BJA', doi:'', source:'REVUE', score:70, resume:'', lu:false, star:false, ajoute:'2026-07-01', pubtype:'', themes:['Hémodynamique'], motif:'', vieux });
      w.miroirRead = async () => ({ success:true, data: {
        veille: { success:true, items: [art('1', 'Récent R', false), art('2', 'Ancien étoilé', true), art('3', 'Ancien libre', true)] },
        veille_marques: { parMar: { '7': { lus: [], stars: mesEtoiles } } } } });
      try { w.localStorage.removeItem('pmVeilleFile'); w.localStorage.removeItem('pmVeilleRevues'); } catch (e) {}
      await w.openVeille();
      return w.eval('VEILLE_ITEMS').map(i => i.titre);
    };
    const avec = await ouvrir(['2']), sans = await ouvrir([]);
    V('MAR qui a étoilé : il voit le récent et SON ancien, pas l\'ancien libre', JSON.stringify(avec) === JSON.stringify(['Récent R', 'Ancien étoilé']), avec);
    V('collègue sans étoile : il ne voit que le récent', JSON.stringify(sans) === JSON.stringify(['Récent R']), sans);
    V('aucune erreur JavaScript à l\'ouverture', erreurs.length === 0, erreurs.slice(0, 2));
    const guide = fs.readFileSync('../docs/guide-mar.html', 'utf8');
    V('le guide MAR explique la règle (3 mois, ★ favori) et le geste « garder un article »', /Je veux garder un article/.test(guide) && /3 mois/.test(guide) && /★ Favoris/.test(guide));
  }

  console.log('\n═══ Recherche dans les archives (20/10/2026, v1.31) — consultation seule ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const vide = vm.runInContext('chercherVeilleArchive("vasopressine")', m.ctx);
    V('pas encore d\'onglet VEILLE_ARCHIVE : réponse vide, pas d\'erreur', vide.success === true && vide.total === 0 && vide.items.length === 0, vide);
    const a = m.cl.insertSheet('VEILLE_ARCHIVE');
    a.lignes.push(['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF']);
    a.lignes.push(['701', '2026-02-16', 'Attenuated hemodynamic response to adjunct vasopressin in obese septic shock', 'Melchers M', 'Crit Care', '', 'REVUE', 60, '', 'N', 'N', '2026-08-08', 'Multicenter Study', 'Hémodynamique; Sepsis et infection', '']);
    a.lignes.push(['702', '2026-04-03', 'Vasopressin analogues for hemorrhagic shock resuscitation', 'Jiang S', 'Shock', '', 'REVUE', 50, '', 'N', 'N', '2026-08-08', '', 'Hémorragie et transfusion', '']);
    a.lignes.push(['703', '2026-03-01', 'Prone positioning in ARDS', 'Bélanger É', 'Intensive Care Med', '', 'REVUE', 70, '', 'N', 'N', '2026-08-08', '', 'Ventilation et SDRA', '']);
    for (let i = 0; i < 60; i++) a.lignes.push([String(800 + i), '2026-01-' + String(1 + (i % 28)).padStart(2, '0'), 'Sugammadex study ' + i, 'Auteur X', 'Anesth Analg', '', 'REVUE', 40, '', 'N', 'N', '2026-07-01', '', '', '']);
    const ch = q => vm.runInContext('chercherVeilleArchive(' + JSON.stringify(q) + ')', m.ctx);
    const r1 = ch('vasopressin');
    V('un mot du titre : les 2 articles, le plus récent d\'abord', r1.success && r1.total === 2 && r1.items.map(i => i.pmid).join() === '702,701', r1.items && r1.items.map(i => i.pmid));
    V('chaque mot doit figurer (« vasopressin obese » → 1)', ch('vasopressin obese').total === 1 && ch('vasopressin obese').items[0].pmid === '701');
    V('accents et majuscules ignorés (« BELANGER » trouve « Bélanger »)', ch('BELANGER').total === 1);
    V('la revue compte aussi (« shock » trouve le titre ET la revue Shock)', ch('shock').total === 2);
    V('moins de 3 lettres : refus poli, rien n\'est lu', ch('ab').success === false && /3 lettres/.test(ch('ab').error));
    const r60 = ch('sugammadex');
    V('au plus 50 renvoyés, le total exact annoncé (60)', r60.items.length === 50 && r60.total === 60, [r60.items.length, r60.total]);
    V('consultation seule : ni « lu » ni étoile dans la réponse', r1.items.every(i => !('lu' in i) && !('star' in i)));
    const portail = fs.readFileSync('../gas/portail.gs', 'utf8');
    V('le routeur du portail sert chercherVeilleArchive (lecture, hors verrou d\'écriture)', /case 'chercherVeilleArchive': return _portailJson\(chercherVeilleArchive\(payload && payload\.q\)\)/.test(portail) && !/'chercherVeilleArchive'/.test(fs.readFileSync('../gas/Indispos.gs', 'utf8')));

    // L'écran, piloté au clic
    const { JSDOM, VirtualConsole } = require('jsdom');
    const vcons = new VirtualConsole(); const erreurs = []; vcons.on('jsdomError', e => erreurs.push(e.message));
    const dom = new JSDOM(fs.readFileSync('../index.html', 'utf8'), {
      runScripts: 'dangerously', virtualConsole: vcons, url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
      beforeParse(win) {
        win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
        win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
        win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = () => {};
      } });
    const w = dom.window, d = w.document;
    const demandes = [];
    w.fetch = async (u, o) => { let b = {}; try { b = JSON.parse(o && o.body || '{}'); } catch (e) {} demandes.push(b);
      if (b.action === 'chercherVeilleArchive') return { ok:true, json: async () => ({ success:true, total: 1, items: [{ pmid:'701', date:'2026-02-16', titre:'Attenuated hemodynamic response to adjunct vasopressin', auteurs:'Melchers M', revue:'Crit Care', doi:'' }] }), text: async () => JSON.stringify({ success:true, total:1, items:[{ pmid:'701', date:'2026-02-16', titre:'Attenuated hemodynamic response to adjunct vasopressin', auteurs:'Melchers M', revue:'Crit Care', doi:'' }] }) };
      return { ok:true, json: async () => ({ success:true }), text: async () => '{"success":true}' }; };
    await new Promise(r => setTimeout(r, 300));
    const art = (pmid, titre) => ({ pmid, date:'2026-10-01', titre, auteurs:'', revue:'JAMA', doi:'', source:'GENERAL', score:90, resume:'', lu:false, star:false, ajoute:'2026-10-19', pubtype:'', themes:['Hémodynamique'], motif:'', vieux:false });
    w.miroirRead = async () => ({ success:true, data: { veille: { success:true, items: [art('1', 'Vasopressin initiation threshold in septic shock'), art('2', 'Dobutamine plus norepinephrine')] }, veille_marques: { parMar: { '7': { lus: [], stars: [] } } } } });
    try { w.localStorage.removeItem('pmVeilleFile'); w.localStorage.removeItem('pmVeilleRevues'); } catch (e) {}
    await w.openVeille();
    const champ = d.querySelector('.vsearch-big input');
    const taper = v => { champ.value = v; champ.dispatchEvent(new w.Event('input')); };
    V('sans recherche : aucun bouton archives', !d.querySelector('.varch-btn'));
    taper('va');
    V('moins de 3 lettres : pas de bouton', !d.querySelector('.varch-btn'));
    taper('vasopressin');
    const btn = d.querySelector('.varch-btn');
    V('recherche « vasopressin » : le résultat actuel, puis le bouton « Chercher dans les archives »', [...d.querySelectorAll('#veilleList .veille-card:not(.varch-card) .vc-title')].length === 1 && btn && btn.textContent === 'Chercher dans les archives');
    V('rien n\'est demandé au serveur tant qu\'on n\'a pas touché le bouton', !demandes.some(b => b.action === 'chercherVeilleArchive'));
    btn.click();
    await new Promise(r => setTimeout(r, 50));
    const q = demandes.find(b => b.action === 'chercherVeilleArchive');
    V('le bouton interroge les archives avec le texte tapé', q && q.q === 'vasopressin', q);
    const ac = [...d.querySelectorAll('.varch-card')];
    V('le résultat archivé s\'affiche avec son badge « Archivé » et l\'en-tête « 1 résultat dans les archives »', ac.length === 1 && ac[0].querySelector('.varch-badge').textContent === 'Archivé' && /1 résultat dans les archives/.test(d.querySelector('.varch-h').textContent));
    V('consultation seule : ni « Marquer lu » ni étoile sur une carte archivée, le titre ouvre PubMed', !ac[0].querySelector('button.vc-act') && !!ac[0].querySelector('a.vc-act[href*="pubmed"]') && /pubmed\.ncbi\.nlm\.nih\.gov\/701\//.test(ac[0].querySelector('.vc-title').href));
    taper('dobutamine');
    V('changer la recherche efface les résultats archivés et repropose le bouton', !d.querySelector('.varch-card') && !!d.querySelector('.varch-btn'));
    taper('zzzz');
    V('aucun résultat actuel : le bouton archives reste proposé', /Rien à afficher/.test(d.getElementById('veilleList').textContent) && !!d.querySelector('.varch-btn'));
    V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 2));
    const guide = fs.readFileSync('../docs/guide-mar.html', 'utf8');
    V('le guide MAR explique « Chercher dans les archives »', /Chercher dans les archives/.test(guide));
  }

  console.log('\n═══ ICRAKI (NEJM, 14/10/2026) : essai dont seul le RÉSUMÉ dit la randomisation — défaut constaté en production ═══');
  {
    const TITRE = 'Intermittent or Continuous Renal-Replacement Therapy in Acute Kidney Injury';
    const RESUME = 'In this multicenter, open-label, noninferiority trial, we randomly assigned critically ill adults with acute kidney injury to intermittent hemodialysis or continuous renal-replacement therapy.';
    const MARQUEUR = '"randomly assigned"[tiab]';
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const t = params.get('term') || '';
        const general = t.indexOf('"N Engl J Med"[Journal]') !== -1 && t.indexOf('"Anesthesiology"[Journal]') === -1;
        return (general && t.indexOf(MARQUEUR) !== -1) ? { esearchresult: { count: '1', idlist: ['901'] } } : { esearchresult: { count: '0', idlist: [] } };
      }
      if (endpoint === 'efetch.fcgi') return efetchXml(params, () => ({ titre: TITRE, revue: 'N Engl J Med', pubtypes: ['Journal Article'], resume: RESUME, date: new Date().toISOString().slice(0, 10) }));
      return {};
    };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const r = vm.runInContext('runVeille()', m.ctx);
    const l = m.cl.getSheetByName('VEILLE').lignes.find(x => String(x[0]) === '901') || [];
    V('ICRAKI, sans étiquette PubMed ni type dans le titre, entre dans la veille', r.axeCroise === 1 && l[2] === TITRE, [r.axeCroise, l[2]]);
    V('…noté en essai randomisé (au moins 80), pas en simple article', /^ECR/.test(String(l[14])) && Number(l[7]) >= 80, [l[7], l[14]]);
    const qG = m.requetes.find(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"N Engl J Med"[Journal]') !== -1 && q.term.indexOf('"Anesthesiology"[Journal]') === -1);
    let prof = 0, mini = 0; for (const ch of (qG ? qG.term : '')) { if (ch === '(') prof++; if (ch === ')') prof--; mini = Math.min(mini, prof); }
    V('la requête des généralistes reste équilibrée en parenthèses', qG && prof === 0 && mini === 0);
    const vide = /"[^"]*\b(of|for|the|a|and|after|in|on|to|with)\b[^"]*"\[(Title|tiab)\]/i;
    V('aucune expression titre/résumé ne contient de mot vide', qG && !vide.test(qG.term), qG && (qG.term.match(vide) || [])[0]);
    const tr = (t, rs) => vm.runInContext('_veilleTypeResume(' + JSON.stringify(t) + ',' + JSON.stringify(rs) + ')', m.ctx);
    V('analyse secondaire d\'un essai : pas notée en ECR, même si le résumé dit « randomly assigned »', tr('Long-term outcomes: a secondary analysis of the X trial', 'patients were randomly assigned') === '');
    V('méta-analyse : pas notée en ECR par le résumé', tr('Vasopressors in septic shock: a meta-analysis', 'trials in which patients were randomly assigned') === '');
    V('résumé sans randomisation : rien', tr('Cohort study of AKI', 'we included 3 000 patients') === '');
  }

  console.log('\n═══ Règle du responsable (20/10/2026) : revue généraliste + thème dans le TITRE = l\'article entre, quel que soit son type ═══');
  {
    const plan = (endpoint, params) => {
      if (endpoint === 'esearch.fcgi') {
        const t = params.get('term') || '';
        const general = t.indexOf('"N Engl J Med"[Journal]') !== -1 && t.indexOf('"Anesthesiology"[Journal]') === -1;
        return (general && t.indexOf('"acute kidney injury"[Title]') !== -1) ? { esearchresult: { count: '1', idlist: ['951'] } } : { esearchresult: { count: '0', idlist: [] } };
      }
      if (endpoint === 'efetch.fcgi') return efetchXml(params, () => ({ titre: 'Acute Kidney Injury in the ICU: a narrative review', revue: 'N Engl J Med', pubtypes: ['Journal Article'], resume: 'We review the management of acute kidney injury.', date: new Date().toISOString().slice(0, 10) }));
      return {};
    };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const r = vm.runInContext('runVeille()', m.ctx);
    V('NEJM, « acute kidney injury » dans le titre, simple article : il entre', r.axeCroise === 1 && m.cl.getSheetByName('VEILLE').lignes.some(l => String(l[0]) === '951'), r.axeCroise);
    const qG = m.requetes.find(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"N Engl J Med"[Journal]') !== -1 && q.term.indexOf('"Anesthesiology"[Journal]') === -1);
    const qD = m.requetes.find(q => q.endpoint === 'esearch.fcgi' && q.term.indexOf('"Anesthesiology"[Journal]') !== -1);
    V('généralistes : (8 grandes revues ET thème dans le titre) OU (17 revues ET thème ET type d\'étude), avec résumé', qG && /^\(\(\(\("N Engl J Med"\[Journal\] OR "JAMA"\[Journal\] OR "Lancet"\[Journal\] OR "BMJ"\[Journal\] OR "Ann Intern Med"\[Journal\] OR "JAMA Intern Med"\[Journal\] OR "JAMA Surg"\[Journal\] OR "Lancet Respir Med"\[Journal\]\) AND \(\("intubation"\[Title\]/.test(qG.term) && /[\s\S]*\) OR \(\([\s\S]*"Circulation"\[Journal\][\s\S]*\) AND \(\("intubation"\[tiab\][\s\S]*\) AND \("Randomized Controlled Trial"\[Publication Type\]/.test(qG.term) && /AND hasabstract\) AND /.test(qG.term), qG && qG.term.slice(0, 300));
    V('Circulation, Clin Infect Dis, J Thromb Haemost… ne profitent PAS de la règle du titre', qG && !/"Circulation"\[Journal\][^(]*\) AND \(\("intubation"\[Title\]/.test(qG.term) && qG.term.split('"intubation"[Title]').length === 2);
    V('le thème vu seulement dans le résumé exige toujours un type (la liste blanche est conservée)', qG && qG.term.indexOf(BLANCHE) !== -1);
    V('revues spécialisées inchangées : thème en titre/résumé, sans restriction de type', qD && qD.term.indexOf('"intubation"[Title]') === -1 && qD.term.indexOf(BLANCHE) === -1);
    let prof = 0, mini = 0; for (const ch of (qG ? qG.term : '')) { if (ch === '(') prof++; if (ch === ')') prof--; mini = Math.min(mini, prof); }
    V('parenthèses équilibrées', qG && prof === 0 && mini === 0);
  }

  console.log('\n═══ Règle du responsable (20/10/2026) : un article d\'une grande revue généraliste est très bien noté ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);   // (23 h) la note lit les thèmes du TITRE dans VEILLE_CFG
    const jour = new Date().toISOString().slice(0, 10);
    const note = (fiche, source, themes) => vm.runInContext('_veilleNote(' + JSON.stringify(Object.assign({ pubtypes: ['Journal Article'], titre: '', resume: 'x', date: jour }, fiche)) + ',' + JSON.stringify(source) + ',' + JSON.stringify(themes) + ',' + JSON.stringify(jour) + ')', m.ctx);
    const synth = note({ titre: 'Acute Kidney Injury in Critical Care', revue: 'N Engl J Med' }, 'GENERAL', { 'Insuffisance rénale': true });
    V('synthèse du NEJM pas encore étiquetée « Review », 1 thème : au moins 60 (≈56 avant ; échelle fine du 23/10)', synth.note >= 60 && /grande revue/.test(synth.motif), synth);
    // (24/11/2026, défaut trouvé en production) « Acute Respiratory Distress Syndrome », NEJM 19/11 : 68, hors du mail
    const ards = note({ titre: 'Acute Respiratory Distress Syndrome.', revue: 'N Engl J Med', pubtypes: ['Journal Article', 'Review'], doi: '10.1056/NEJMra0000000' }, 'GENERAL', { 'Ventilation et SDRA': true });
    V('synthèse du NEJM sur un thème au titre (SDRA) : très bien notée (≥ 80), motif « revue · grande revue »', ards.note >= 80 && /^revue · grande revue/.test(ards.motif), ards);
    const ardsDoi = note({ titre: 'Acute Respiratory Distress Syndrome.', revue: 'N Engl J Med', doi: '10.1056/NEJMra0000000' }, 'GENERAL', { 'Ventilation et SDRA': true });
    V('…reconnue par son DOI « NEJMra » avant l\'étiquette « Review »', ardsDoi.note === ards.note, [ardsDoi, ards]);
    const essaiSpe = note({ titre: 'Opioid-free vs. opioid-inclusive anaesthesia in laparoscopic cholecystectomy: a multicentre randomised controlled trial', revue: 'Anaesthesia', resume: 'We randomly assigned 600 patients.' }, 'REVUE', { 'Douleur périopératoire': true });
    const grandEssai = note({ titre: 'Intermittent or Continuous Renal-Replacement Therapy in Acute Kidney Injury', revue: 'N Engl J Med', resume: 'In this multicenter trial, we randomly assigned critically ill adults; a total of 554 patients underwent randomization.' }, 'GENERAL', { 'Insuffisance rénale': true });
    V('…au-dessus d\'un bon essai de revue spécialisée, sous l\'ICRAKI du NEJM', ards.note > essaiSpe.note && ards.note < grandEssai.note, [ards.note, essaiSpe.note, grandEssai.note]);
    const horsTheme = note({ titre: 'Mucormycosis.', revue: 'N Engl J Med', pubtypes: ['Journal Article', 'Review'], doi: '10.1056/NEJMra0000001' }, 'GENERAL', {});
    V('contre-épreuve : synthèse du NEJM SANS thème au titre → pas de bonus de synthèse (sous 60)', horsTheme.note < 60, horsTheme);
    const etude = note({ titre: 'Outcomes of Mechanical Ventilation in Older Adults', revue: 'N Engl J Med', doi: '10.1056/NEJMoa0000002' }, 'GENERAL', { 'Ventilation et SDRA': true });
    V('contre-épreuve : article original (non synthèse) du NEJM → barème inchangé (« article »)', /^article · grande revue/.test(etude.motif) && etude.note < ards.note, etude);
    const icraki = note({ titre: 'Intermittent or Continuous Renal-Replacement Therapy in Acute Kidney Injury', resume: 'we randomly assigned critically ill adults', revue: 'N Engl J Med' }, 'GENERAL', { 'Insuffisance rénale': true });
    V('ICRAKI (essai lu dans le résumé, NEJM) : au moins 75, motif « ECR · grande revue »', icraki.note >= 75 && /^ECR · grande revue/.test(icraki.motif), icraki);
    const spe = note({ titre: 'Some observational study' }, 'REVUE', { 'Hémodynamique': true });
    V('un article ordinaire de revue spécialisée reste en dessous d\'une synthèse du NEJM', spe.note < synth.note, [spe.note, synth.note]);
    const edito = note({ pubtypes: ['Editorial'], titre: 'Kidney injury: time to act', revue: 'JAMA' }, 'GENERAL', { 'Insuffisance rénale': true });
    const cid = note({ titre: 'Antimicrobial Resistance Surveillance: Ten Years On', revue: 'Clin Infect Dis' }, 'GENERAL', { 'Sepsis et infection': true });
    V('(21 h) Clin Infect Dis n\'est pas une « grande revue » : pas de bonus, sous 70', !/grande revue/.test(cid.motif) && cid.note < 70, cid);
    V('un éditorial de grande revue reste pénalisé (sous 60)', edito.note < 60, edito);
  }

  console.log('\n═══ Rattrapage du 20/10 : veilleNettoyerGeneralistes puis veilleRenoterTout ═══');
  {
    const FICHES = {
      '1001': { titre: 'The Fleming Fund: Key Features of Antimicrobial Resistance Surveillance', revue: 'Clin Infect Dis', resume: 'We describe the antibiotic programme.' },
      '1002': { titre: 'Treating In-Hospital Cardiac Arrest With Sodium Bicarbonate-Reply', revue: 'JAMA', resume: '' },
      '1003': { titre: 'Intermittent or Continuous Renal-Replacement Therapy in Acute Kidney Injury', revue: 'N Engl J Med', resume: 'In this trial, we randomly assigned critically ill adults with acute kidney injury.' },
      '1004': { titre: 'Endotracheal Cuff Pressure Monitoring to Prevent Pneumonia', revue: 'Chest', resume: 'Patients were included.', pubtypes: ['Journal Article', 'Randomized Controlled Trial'] },
      '1005': { titre: 'Fluid Therapy in Mechanically Ventilated Critically Ill Adult Patients', revue: 'JAMA', resume: 'This review summarizes fluid therapy.' },
      '1006': { titre: 'Budget impact of Plasmodium screening in blood transfusion', revue: 'Transfusion', resume: 'A cost model.' },
      '1007': { titre: 'Prone positioning in ARDS: a cohort', revue: 'Crit Care', resume: 'We studied mechanical ventilation.' },
    };   // 1008 : volontairement ABSENT de PubMed (fiche introuvable)
    const plan = (endpoint, params) => {
      if (endpoint === 'efetch.fcgi') {
        const ids = (params.get('id') || '').split(',').filter(id => FICHES[id]);
        return '<?xml version="1.0"?><PubmedArticleSet>' + ids.map(id => ficheXml(id, Object.assign({ date: '2026-10-10', pubtypes: ['Journal Article'] }, FICHES[id]))).join('') + '</PubmedArticleSet>';
      }
      return { esearchresult: { count: '0', idlist: [] } };
    };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    const L = (id, src, score, resumeFr) => [id, new Date('2026-10-10T00:00:00'), (FICHES[id] || { titre: 'Article ' + id }).titre, 'X', (FICHES[id] || { revue: 'Chest' }).revue, '', src, score, resumeFr || '', 'N', 'N', new Date('2026-10-20T00:00:00'), '', 'Sepsis et infection', 'ancien motif'];
    [L('1001', 'GENERAL', 81), L('1002', 'GENERAL', 66), L('1003', 'GENERAL', 56, 'Résumé FR à garder'), L('1004', 'GENERAL', 97), L('1005', 'GENERAL', 93), L('1006', 'GENERAL', 81), L('1007', 'REVUE', 61), L('1008', 'GENERAL', 70)].forEach(l => v.lignes.push(l));
    m.cl.getSheetByName('VEILLE_MARQUES').lignes.push(['7', '1006', 'N', 'O', new Date()]);
    const r1 = vm.runInContext('veilleNettoyerGeneralistes()', m.ctx);
    const reste = () => v.lignes.slice(1).map(l => String(l[0] || '')).filter(Boolean);
    V('nettoyage : le Fleming Fund (pas grande revue, pas un essai) et la réponse sans résumé partent', r1.deplaces === 2 && reste().indexOf('1001') === -1 && reste().indexOf('1002') === -1, [r1, reste()]);
    V('…ICRAKI (essai lu dans le résumé), l\'ECR de Chest et la synthèse JAMA au thème dans le titre restent', ['1003', '1004', '1005'].every(id => reste().indexOf(id) !== -1), reste());
    V('…l\'article étoilé par un MAR reste, même hors règle', reste().indexOf('1006') !== -1);
    V('…une revue spécialisée n\'est pas concernée, une fiche introuvable reste (prudence)', reste().indexOf('1007') !== -1 && reste().indexOf('1008') !== -1);
    const arch = m.cl.getSheetByName('VEILLE_ARCHIVE').lignes;
    V('les 2 partent DANS l\'archive, ligne entière, rien n\'est effacé', arch.length === 3 && arch.slice(1).map(l => l[0]).sort().join() === '1001,1002' && arch[0][0] === 'PMID', arch.map(l => l[0]));
    V('relancé : rien ne bouge, rien n\'est dupliqué', vm.runInContext('veilleNettoyerGeneralistes()', m.ctx).deplaces === 0 && m.cl.getSheetByName('VEILLE_ARCHIVE').lignes.length === 3);

    /* (12/11/2026) La doublure par défaut rend la date DU JOUR quelle que soit la date demandée : la
       date d'arrivée (20/10) était lue « aujourd'hui », et « récent » (30 jours après le 10/10) a
       disparu tout seul le 9 novembre — le scénario était rouge depuis, à code inchangé. La doublure
       rend désormais la date qu'on lui donne, comme dans les sections voisines. */
    m.ctx.Utilities.formatDate = (d, tz, f) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const r2 = vm.runInContext('veilleRenoterTout()', m.ctx);
    const ligne = id => v.lignes.find(l => String(l[0]) === id);
    V('renotation : ICRAKI passe de 56 à au moins 75, motif « ECR · grande revue · 1 thème au titre … »', Number(ligne('1003')[7]) >= 75 && /^ECR · grande revue · 1 thème au titre/.test(ligne('1003')[14]), [ligne('1003')[7], ligne('1003')[14]]);
    V('…la synthèse JAMA garde le bonus des grandes revues, l\'ECR de Chest n\'en a pas', /grande revue/.test(ligne('1005')[14]) && /^ECR/.test(ligne('1004')[14]) && !/grande revue/.test(ligne('1004')[14]), [ligne('1005')[14], ligne('1004')[14]]);
    V('…fiche introuvable : l\'ancienne note et l\'ancien motif restent', Number(ligne('1008')[7]) === 70 && ligne('1008')[14] === 'ancien motif', [ligne('1008')[7], ligne('1008')[14]]);
    V('…le résumé en français est intact ; les THÈMES sont recalculés (Sepsis → Insuffisance rénale)', ligne('1003')[8] === 'Résumé FR à garder' && /Insuffisance rénale/.test(ligne('1003')[13]) && !/Sepsis/.test(ligne('1003')[13]), ligne('1003')[13]);
    V('…« récent » compté à la date d\'arrivée (20/10, article du 10/10)', /récent/.test(ligne('1003')[14]), ligne('1003')[14]);
    V('…le journal annonce le compte (5 renotés ; la doublure garde 2 lignes vidées que le vrai Sheets ne compte pas)', r2.renotes === 5 && r2.total >= 6 && r2.montes >= 1, r2);
  }

  console.log('\n═══ Barème « plus fin » et vocabulaire des thèmes (20/10/2026, 23 h) ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const jour = new Date().toISOString().slice(0, 10);
    const cfgT = vm.runInContext('_readVeilleCfg().themes', m.ctx);
    const note = (fiche, source) => { const f = Object.assign({ pubtypes: ['Journal Article'], titre: '', resume: '', date: jour, motscles: [], mesh: [] }, fiche);
      m.ctx.__f = f; m.ctx.__s = source; return vm.runInContext('_veilleNote(__f, __s, _veilleThemesLocaux(__f, _readVeilleCfg().themes), ' + JSON.stringify(jour) + ')', m.ctx); };
    const icraki = note({ revue: 'N Engl J Med', titre: 'Intermittent or Continuous Renal-Replacement Therapy in Acute Kidney Injury', resume: 'In this multicenter trial, we randomly assigned critically ill adults; a total of 554 patients underwent randomization.' }, 'GENERAL');
    const obes = note({ revue: 'JAMA', pubtypes: ['Journal Article', 'Randomized Controlled Trial'], titre: 'Treatment With 9-mg Mazdutide for Weight Reduction in Adults With Obesity', resume: 'We randomly assigned 600 adults; nausea and vomiting were common.' }, 'GENERAL');
    const sec = note({ revue: 'Am J Respir Crit Care Med', pubtypes: ['Journal Article', 'Randomized Controlled Trial'], titre: 'Rocuronium dose and first-attempt intubation success in the critically ill: secondary analysis of a randomized trial', resume: 'Patients undergoing intubation.' }, 'REVUE');
    const synth = note({ revue: 'JAMA', titre: 'Fluid Therapy in Mechanically Ventilated Critically Ill Adult Patients', resume: 'This review summarizes fluid therapy in mechanical ventilation.' }, 'GENERAL');
    V('ICRAKI : essai, grande revue, thème au titre, multicentrique, n=554 → 85 et plus (échelle fine)', icraki.note >= 85 && /multicentrique/.test(icraki.motif) && /n=554/.test(icraki.motif), icraki);
    V('essai du JAMA sur l\'obésité, thème seulement dans le résumé → sous 65 (était 100)', obes.note < 65 && /thème au résumé seul/.test(obes.motif), obes);
    V('analyse secondaire étiquetée « essai » par PubMed → « analyse secondaire », loin sous l\'essai', /^analyse secondaire/.test(sec.motif) && sec.note < icraki.note - 20, sec);
    V('synthèse d\'une grande revue au thème dans le titre → bien notée (≥ 70)', synth.note >= 70, synth);
    V('effectif lu dans le résumé (« a total of 554 patients », « 1,234 participants »)', vm.runInContext('_veilleEffectif("a total of 554 patients were included")', m.ctx) === 554 && vm.runInContext('_veilleEffectif("1,234 participants")', m.ctx) === 1234);

    // Vocabulaire
    const th = t => { m.ctx.__t = t; return Object.keys(vm.runInContext('_veilleThemesLocaux({ titre: __t, resume: "", motscles: [], mesh: [] }, _readVeilleCfg().themes)', m.ctx)); };
    V('défaut : PELICAN (réanimation hémodynamique) n\'est plus en « Arrêt cardiaque »', th('Hemodynamic resuscitation in high-risk surgery: the PELICAN trial').indexOf('Arrêt cardiaque') === -1);
    V('…un vrai arrêt cardiaque y reste, et « chest compression » y entre', th('In-hospital cardiac arrest outcomes').indexOf('Arrêt cardiaque') !== -1 && th('Where to place chest compression').indexOf('Arrêt cardiaque') !== -1);
    V('…l\'essai isoflurane a ses thèmes au titre (Ventilation, Agents)', th('Isoflurane-Based Inhaled Sedation in Mechanically Ventilated Adults').join() === 'Ventilation et SDRA,Agents et pharmacologie', th('Isoflurane-Based Inhaled Sedation in Mechanically Ventilated Adults'));
    // veilleMajVocabulaire sur un classeur à l'ANCIEN vocabulaire
    const m2 = monde(() => ({})); vm.runInContext('getOrCreateVeilleTabs()', m2.ctx);
    const c2 = m2.cl.getSheetByName('VEILLE_CFG');
    c2.lignes.forEach(l => { if (l[1] === 'Arrêt cardiaque') l[2] = '"cardiac arrest"[tiab] OR "cardiopulmonary resuscitation"[tiab] OR "resuscitation"[tiab] OR "defibrillation"[tiab]'; if (l[1] === 'Agents et pharmacologie') l[2] = '"propofol"[tiab]'; });
    const avantVent = c2.lignes.find(l => l[1] === 'Ventilation et SDRA')[2].replace(/ OR "(mechanically ventilated|acute respiratory failure|hypox[a]?emic respiratory failure)"\[tiab\]/g, '');
    c2.lignes.find(l => l[1] === 'Ventilation et SDRA')[2] = avantVent;
    const avantDouleur = c2.lignes.find(l => l[1] === 'Douleur périopératoire')[2];
    const r1 = vm.runInContext('veilleMajVocabulaire()', m2.ctx);
    const val = t => c2.lignes.find(l => l[1] === t)[2];
    V('veilleMajVocabulaire : « resuscitation » seul retiré, « cardiopulmonary resuscitation » gardé, « chest compression » ajouté', val('Arrêt cardiaque').indexOf('"resuscitation"[tiab]') === -1 && val('Arrêt cardiaque').indexOf('"cardiopulmonary resuscitation"[tiab]') !== -1 && /"chest compression"\[tiab\]$/.test(val('Arrêt cardiaque')), val('Arrêt cardiaque'));
    V('…les ajouts de Ventilation et d\'Agents sont là', /"mechanically ventilated"\[tiab\]/.test(val('Ventilation et SDRA')) && val('Agents et pharmacologie') === '"propofol"[tiab] OR "isoflurane"[tiab] OR "inhaled sedation"[tiab] OR "esketamine"[tiab]', val('Agents et pharmacologie'));
    V('…les autres thèmes ne bougent pas, 3 thèmes modifiés annoncés', val('Douleur périopératoire') === avantDouleur && r1.changes.length === 3, r1);
    V('…relancée, ne change plus rien', vm.runInContext('veilleMajVocabulaire()', m2.ctx).changes.length === 0);
    V('le type « analyse secondaire » a son libellé à l\'écran', /'analyse secondaire':\['Analyse secondaire','aut'\]/.test(fs.readFileSync('../index.html', 'utf8')));
  }

  console.log('\n═══ Thèmes affichés = thèmes du TITRE quand il y en a (21/10/2026) — PELICAN ═══');
  {
    const FICHES = {
      '1101': { titre: 'Individualized Cardiac Index-Guided Hemodynamic Therapy in High-Risk Patients Undergoing Elective Major Abdominal Surgery', revue: 'JAMA', resume: 'In this multicenter randomized trial of 1128 patients, postoperative complications included cardiac arrest and acute kidney injury.', pubtypes: ['Journal Article', 'Randomized Controlled Trial'] },
      '1102': { titre: 'Treatment With Mazdutide for Weight Reduction', revue: 'JAMA', resume: 'Nausea and vomiting were frequent; nutrition counselling was given.', pubtypes: ['Journal Article', 'Randomized Controlled Trial'] },
    };
    const plan = (endpoint, params) => endpoint === 'efetch.fcgi'
      ? '<?xml version="1.0"?><PubmedArticleSet>' + (params.get('id') || '').split(',').filter(id => FICHES[id]).map(id => ficheXml(id, Object.assign({ date: '2026-10-14' }, FICHES[id]))).join('') + '</PubmedArticleSet>'
      : { esearchresult: { count: '0', idlist: [] } };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    v.lignes.push(['1101', new Date('2026-10-14T00:00:00'), FICHES['1101'].titre, 'X', 'JAMA', '', 'GENERAL', 100, '', 'N', 'N', new Date('2026-10-20T00:00:00'), '', 'Hémodynamique; Arrêt cardiaque; Médecine périopératoire; Insuffisance rénale', 'ancien']);
    v.lignes.push(['1102', new Date('2026-10-14T00:00:00'), FICHES['1102'].titre, 'X', 'JAMA', '', 'GENERAL', 66, '', 'N', 'N', new Date('2026-10-20T00:00:00'), '', 'NVPO; Nutrition', 'ancien']);
    vm.runInContext('veilleRenoterTout()', m.ctx);
    const l = id => v.lignes.find(x => String(x[0]) === id);
    V('PELICAN : seulement Hémodynamique (titre) — plus d\'« Arrêt cardiaque » ni de rein venus du résumé', l('1101')[13] === 'Hémodynamique', l('1101')[13]);
    V('…sa note voit toujours le résumé (multicentrique, n=1128)', /multicentrique/.test(l('1101')[14]) && /n=1128/.test(l('1101')[14]), l('1101')[14]);
    V('aucun thème au titre : les thèmes du résumé sont gardés (l\'article ne sort d\'aucune rubrique)', /NVPO/.test(l('1102')[13]) && /Nutrition/.test(l('1102')[13]), l('1102')[13]);
  }

  console.log('\n═══ Mail de la semaine, étape 1 (21/10/2026) : 10 articles, 5 réa / 5 anesthésie, à l\'administrateur seul ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const envois = [];
    let quota = 100;
    m.ctx.MailApp = { getRemainingDailyQuota: () => quota, sendEmail: o => envois.push(o) };
    m.ctx._isoDate = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v || '').slice(0, 10);
    m.ctx.Utilities.formatDate = (d, tz, f) => f === 'yyyy-MM-dd' ? m.ctx._isoDate(d) : 'd MMM';
    const cfg = m.cl.insertSheet('CONFIG'); cfg.lignes.push(['CLE', 'VALEUR'], ['DIAG_EMAIL', 'admin@exemple.mc']);
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    const auj = new Date(); const il = n => new Date(auj.getTime() - n * 86400000);
    const A = (id, titre, revue, score, themes, ajoute) => v.lignes.push([id, il(10), titre, 'X', revue, '', 'REVUE', score, 'Résumé de ' + id + '.', 'N', 'N', ajoute || il(2), '', themes, 'ECR · revue spécialisée']);
    // Réa (titre « patient critique »)
    A('r1', 'Isoflurane Sedation in Mechanically Ventilated Adults', 'JAMA', 100, 'Ventilation et SDRA; Agents et pharmacologie');
    A('r2', 'Vasopressin Threshold in Septic Shock', 'JAMA', 96, 'Sepsis et infection');
    A('r3', 'Renal-Replacement Therapy in Acute Kidney Injury', 'N Engl J Med', 96, 'Insuffisance rénale');
    A('r4', 'High-Flow Nasal Cannula Weaning in Critically Ill Adults', 'Crit Care Med', 84, 'Ventilation et SDRA');
    A('r5', 'Bag-valve ventilation during cardiopulmonary resuscitation in cardiac arrest', 'Resuscitation', 80, 'Arrêt cardiaque');
    A('r6', 'Another trial in critically ill adults with sepsis', 'Crit Care', 79, 'Sepsis et infection');   // 6e réa : côté plein
    // Anesthésie (titre « opératoire »)
    A('a1', 'Intraoperative Dobutamine to Prevent Postoperative Acute Kidney Injury in Septic Shock', 'JAMA', 100, 'Hémodynamique; Sepsis et infection; Insuffisance rénale');
    A('a2', 'Cardiac Index-Guided Hemodynamic Therapy in Major Abdominal Surgery', 'JAMA', 100, 'Hémodynamique');
    A('a3', 'Ketamine and Postoperative Delirium after General Anesthesia', 'Anesth Analg', 94, 'Douleur périopératoire; Neurologie et délire');
    A('a4', 'Intercostal plane block after liver surgery', 'J Clin Anesth', 84, 'Anesthésie locorégionale');
    A('a5', 'Fibrinogen concentrate and blood products in surgery', 'Br J Anaesth', 58, 'Hémorragie et transfusion');   // ne passe qu'en abaissant le seuil (échelle fine : 66 → 62 → 57)
    A('vieux', 'Old surgical trial', 'Anesth Analg', 99, 'Médecine périopératoire', il(12));   // hors des 7 jours
    A('bas', 'Low-scored surgical study', 'Anesth Analg', 55, 'Médecine périopératoire');      // sous le plancher de 60
    const r = vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    const e = envois[0] || {};
    V('un seul mail, à l\'adresse DIAG_EMAIL de CONFIG', envois.length === 1 && e.to === 'admin@exemple.mc', envois.map(x => x.to));
    V('11 articles : 6 réa, 5 anesthésie — plus de moitié-moitié, jusqu\'à 10 par côté (22/12)', r.envoye && r.n === 11 && r.rea === 6 && r.anesth === 5, r);
    V('sans note d\'IA, 57 suffit (fibrinogène noté 58 retenu)', r.seuil === 'normal' && /a5\//.test(e.htmlBody), r.seuil);
    V('le 6e article de réa entre aussi : il ne prend la place de personne', /pubmed\.ncbi\.nlm\.nih\.gov\/r6\//.test(e.htmlBody));
    V('hors des 7 derniers jours, ou sous 60 : jamais dans le mail', !/\/vieux\//.test(e.htmlBody) && !/\/bas\//.test(e.htmlBody));
    V('chaque titre est un lien vers PubMed : 3 + 3 cartes avec résumé, 5 lignes « À lire aussi »', (e.htmlBody.match(/href="https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/[a-z0-9]+\/" style="font:700 16px/g) || []).length === 6 && (e.htmlBody.match(/gov\/[a-z0-9]+\/" style="font:700 14px/g) || []).length === 5 && (e.htmlBody.match(/À lire aussi/g) || []).length === 2 && /Résumé de r1\./.test(e.htmlBody));
    V('rubriques Réanimation puis Anesthésie, bouton vers la veille du portail', e.htmlBody.indexOf('Réanimation · 6') < e.htmlBody.indexOf('Anesthésie · 5') && /planningmedic\.github\.io\/#veille/.test(e.htmlBody));
    V('objet clair, version texte jointe', /^Veille biblio — les 11 articles de la semaine/.test(e.subject) && /RÉANIMATION/.test(e.body) && /https:\/\/pubmed/.test(e.body));
    // L'envoi du lundi : une fois par semaine
    const h1 = vm.runInContext('_veilleMailHebdo_()', m.ctx);
    const h2 = vm.runInContext('_veilleMailHebdo_()', m.ctx);
    V('lundi : envoyé une fois ; relancé dans la semaine, il ne repart pas', h1.envoye === true && h2.envoye === false && /déjà envoyé/.test(h2.raison) && envois.length === 2, [h1.envoye, h2.raison]);
    V('…l\'envoi de test, lui, repart toujours', vm.runInContext('veilleEnvoyerMailTest()', m.ctx).envoye === true && envois.length === 3);
    cfg.lignes = [['CLE', 'VALEUR']];
    const sans = vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    V('sans DIAG_EMAIL : rien n\'est envoyé, la raison est dite', !sans.envoye && /DIAG_EMAIL/.test(sans.raison) && envois.length === 3);
    cfg.lignes.push(['DIAG_EMAIL', 'admin@exemple.mc']); quota = 0;
    V('quota épuisé : rien n\'est envoyé, la raison est dite', /quota/.test(vm.runInContext('veilleEnvoyerMailTest()', m.ctx).raison) && envois.length === 3);
    // Le mail ne fait jamais échouer la collecte
    quota = 100; m.ctx.MailApp.sendEmail = () => { throw new Error('serveur de mail indisponible'); };
    m.ctx.__props.VEILLE_MAIL_DERNIER = '';
    delete m.ctx.__props.VEILLE_MAIL_DERNIER; delete m.ctx.__props.VEILLE_MAIL_ENVOYES;
    const rv = vm.runInContext('runVeille()', m.ctx);
    V('mail en panne : la collecte réussit quand même, l\'échec est noté dans LOGS', rv.success === true && m.logs.some(l => /mail : (ÉCHEC|non envoyé — aucun envoi n'a abouti)/.test(l)), m.logs.slice(-2));
    // seule adresse du fichier : le contact technique du projet déclaré à PubMed (EUTILS_EMAIL), qui n'est pas celle d'une personne
    V('le code n\'écrit l\'adresse de personne : elle vient du classeur', (fs.readFileSync('../gas/veille.gs', 'utf8').match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).every(a => a === 'planningmedic@gmail.com'));
  }

  console.log('\n═══ Mail de la semaine (09/11/2026) : une ligne d\'auteurs, le 1er et le dernier puis « et al. » ═══');
  {
    let pubmedEnPanne = false;
    const AUT = { r1: ['Dupont A', 'Bernard C', 'Petit D', 'Roux E', 'Martin B'], a1: ['Leroy F', 'Moreau G'], a2: ['Seul H'] };
    const m = monde((endpoint, params) => {
      if (endpoint !== 'efetch.fcgi') return {};
      if (pubmedEnPanne) throw new Error('PubMed injoignable');
      return efetchXml(params, id => ({ titre: 'T' + id, revue: 'JAMA', auteurs: AUT[id] || [] }));
    });
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const envois = [];
    m.ctx.MailApp = { getRemainingDailyQuota: () => 100, sendEmail: o => envois.push(o) };
    m.ctx._isoDate = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v || '').slice(0, 10);
    m.ctx.Utilities.formatDate = (d, tz, f) => f === 'yyyy-MM-dd' ? m.ctx._isoDate(d) : 'd MMM';
    const cfg = m.cl.insertSheet('CONFIG'); cfg.lignes.push(['CLE', 'VALEUR'], ['DIAG_EMAIL', 'admin@exemple.mc']);
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    const auj = new Date(); const il = n => new Date(auj.getTime() - n * 86400000);
    const A = (id, titre, aut, score) => v.lignes.push([id, il(10), titre, aut, 'JAMA', '', 'REVUE', score, 'Résumé de ' + id + '.', 'N', 'N', il(2), '', '', 'ECR · revue spécialisée']);
    A('r1', 'Vasopressin Threshold in Septic Shock', 'Dupont A, Bernard C, Petit D et al.', 96);
    A('a1', 'Cardiac Index-Guided Hemodynamic Therapy in Major Abdominal Surgery', 'Leroy F, Moreau G', 94);
    A('a2', 'Ketamine and Postoperative Delirium after General Anesthesia', 'Seul H', 90);
    vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    const e = envois[0] || { htmlBody: '', body: '' };
    V('plus de 2 auteurs : le 1er et le DERNIER (relu sur PubMed), puis « et al. »', /Dupont A, Martin B et al\./.test(e.htmlBody) && !/Bernard C/.test(e.htmlBody), e.htmlBody.match(/Dupont[^<]*/));
    V('2 auteurs : les deux, sans « et al. » ; 1 auteur : lui seul', /Leroy F, Moreau G</.test(e.htmlBody) && /Seul H</.test(e.htmlBody) && !/Moreau G et al/.test(e.htmlBody));
    V('la version texte porte aussi la ligne d\'auteurs', /\n  Dupont A, Martin B et al\.\n/.test(e.body));
    V('PubMed relu en UN seul appel pour tout le mail', m.requetes.filter(q => q.endpoint === 'efetch.fcgi').length === 1);
    pubmedEnPanne = true;
    vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    const e2 = envois[1] || { htmlBody: '' };
    V('PubMed en panne : le mail part quand même, 1er auteur de la colonne + « et al. »', envois.length === 2 && /Dupont A et al\./.test(e2.htmlBody) && /Leroy F et al\./.test(e2.htmlBody) && /Seul H</.test(e2.htmlBody));
  }

  console.log('\n═══ Mail de la semaine (17/11/2026) : « les 2 articles de la semaine », pour l\'administrateur seul ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const envois = [], unpaywall = [];
    let unpaywallEnPanne = false;
    m.ctx.MailApp = { getRemainingDailyQuota: () => 100, sendEmail: o => envois.push(o) };
    m.ctx._isoDate = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v || '').slice(0, 10);
    m.ctx.Utilities.formatDate = (d, tz, f) => f === 'yyyy-MM-dd' ? m.ctx._isoDate(d) : 'd MMM';
    const fetchPubmed = m.ctx.UrlFetchApp.fetch;
    m.ctx.UrlFetchApp.fetch = (url, opt) => {
      if (!/api\.unpaywall\.org/.test(String(url))) return fetchPubmed(url, opt);
      unpaywall.push(String(url));
      if (unpaywallEnPanne) throw new Error('Unpaywall injoignable');
      const libre = /10\.1%2Fr1/.test(url)
        ? { is_oa: true, best_oa_location: { url_for_pdf: 'https://europepmc.org/r1.pdf', url: 'https://europepmc.org/r1' } }
        : { is_oa: false, best_oa_location: null };
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify(libre) };
    };
    const cfg = m.cl.insertSheet('CONFIG'); cfg.lignes.push(['CLE', 'VALEUR'], ['DIAG_EMAIL', 'admin@exemple.mc']);
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    const auj = new Date(); const il = n => new Date(auj.getTime() - n * 86400000);
    const A = (id, titre, score, doi) => v.lignes.push([id, il(10), titre, 'X', 'JAMA', doi, 'REVUE', score, 'Résumé de ' + id + '.', 'N', 'N', il(2), '', '', 'ECR · revue spécialisée']);
    A('r1', 'Vasopressin Threshold in Septic Shock', 92, '10.1/r1');
    A('r2', 'High-Flow Nasal Cannula Weaning in Critically Ill Adults', 80, '10.1/r2');
    A('a1', 'Cardiac Index-Guided Hemodynamic Therapy in Major Abdominal Surgery', 90, '10.1/a1');
    A('a2', 'Ketamine and Postoperative Delirium after General Anesthesia', 85, '');
    const ab = m.cl.insertSheet('VEILLE_ABONNES'); ab.lignes.push(['MAR_ID', 'ACTIF', 'EMAIL'], ['9', 'O', 'mar9@exemple.mc']);
    const h = vm.runInContext('_veilleMailHebdo_()', m.ctx);
    const eA = envois.find(e => e.to === 'admin@exemple.mc') || { htmlBody: '', body: '' };
    const eM = envois.find(e => e.to === 'mar9@exemple.mc') || { htmlBody: '', body: '' };
    V('lundi : administrateur et abonné reçoivent chacun le mail', h.envoye && envois.length === 2 && eA.htmlBody && eM.htmlBody, envois.map(e => e.to));
    V('l\'administrateur a l\'encadré « Les 2 articles de la semaine », en tête', /Les 2 articles de la semaine/.test(eA.htmlBody) && eA.htmlBody.indexOf('Les 2 articles de la semaine') < eA.htmlBody.indexOf('Réanimation · '));
    V('…l\'abonné NE l\'a PAS (mail habituel inchangé)', !/2 articles de la semaine/i.test(eM.htmlBody) && !/2 ARTICLES DE LA SEMAINE/.test(eM.body) && !/unpaywall|europepmc/i.test(eM.htmlBody));
    const bloc = eA.htmlBody.slice(eA.htmlBody.indexOf('Les 2 articles'), eA.htmlBody.indexOf('Réanimation · '));
    V('le meilleur de réa (r1, 92) et le meilleur d\'anesthésie (a1, 90), et eux seuls', /Vasopressin Threshold/.test(bloc) && /Cardiac Index-Guided/.test(bloc) && !/High-Flow/.test(bloc) && !/Ketamine/.test(bloc), bloc.length);
    V('version libre trouvée : lien PDF en accès libre', /href="https:\/\/europepmc\.org\/r1\.pdf"[^>]*>PDF en accès libre/.test(bloc));
    V('pas de version libre : dit clairement, lien vers l\'éditeur par le DOI', /Pas de version libre trouvée/.test(bloc) && /href="https:\/\/doi\.org\/10\.1\/a1"/.test(bloc));
    V('Unpaywall interrogé pour les 2 articles seulement, une fois chacun', unpaywall.length === 2, unpaywall);
    V('la version texte de l\'administrateur porte aussi les 2 articles', /LES 2 ARTICLES DE LA SEMAINE/.test(eA.body) && /PDF en accès libre : https:\/\/europepmc\.org\/r1\.pdf/.test(eA.body) && /éditeur : https:\/\/doi\.org\/10\.1\/a1/.test(eA.body));
    unpaywallEnPanne = true; envois.length = 0;
    vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    const eT = envois[0] || { htmlBody: '' };
    V('Unpaywall en panne : le mail part quand même, encadré avec les liens éditeur', envois.length === 1 && /Les 2 articles de la semaine/.test(eT.htmlBody) && (eT.htmlBody.match(/Pas de version libre trouvée/g) || []).length === 2);
    V('aucune source pirate dans le code de la veille', !/sci-?hub|libgen|z-library/i.test(fs.readFileSync('../gas/veille.gs', 'utf8')));
  }

  console.log('\n═══ Abonnement au mail du lundi, étape 2 (21/10/2026) : chacun s\'abonne et tape son adresse ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const envois = [];
    m.ctx.MailApp = { getRemainingDailyQuota: () => 100, sendEmail: o => envois.push(o) };
    m.ctx._isoDate = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v || '').slice(0, 10);
    m.ctx.Utilities.formatDate = (d, tz, f) => f === 'yyyy-MM-dd' ? m.ctx._isoDate(d) : 'd MMM';
    const cfg = m.cl.insertSheet('CONFIG'); cfg.lignes.push(['CLE', 'VALEUR'], ['DIAG_EMAIL', 'admin@exemple.mc']);
    const med = m.cl.insertSheet('MEDECINS'); med.lignes.push(['ID', 'NOM', 'INI', 'ACTIF', 'Q', 'P', 'CODE', 'EMAIL'], ['7', 'A', 'A', 'O', 1, 1, 'x', 'fiche7@exemple.mc'], ['9', 'B', 'B', 'O', 1, 1, 'y', '']);
    // le vrai memo et les vraies colonnes de code.gs
    const codeGs = fs.readFileSync('../gas/code.gs', 'utf8');
    vm.runInContext((codeGs.match(/const COL_MED = Object\.freeze\(\{[^}]*\}\);/) || [''])[0].replace('const COL_MED', 'var COL_MED'), m.ctx);
    vm.runInContext((codeGs.match(/function _medecinsRows_\(\) \{[\s\S]*?\n\}/) || [''])[0], m.ctx);
    const set = (payload, user) => { m.ctx.__p = payload; m.ctx.__u = user; return vm.runInContext('setVeilleAbo(__p, __u)', m.ctx); };
    V('sans identité : refusé', set({ actif: true, email: 'a@b.mc' }, null).success === false);
    V('adresse incomplète : refusée, rien n\'est écrit, aucun mail', /incomplète/.test(set({ actif: true, email: 'nom@domaine' }, { id: '9' }).error) && !m.cl.getSheetByName('VEILLE_ABONNES') && envois.length === 0);
    const r9 = set({ actif: true, email: 'mar9@exemple.mc' }, { id: '9' });
    const ab = () => m.cl.getSheetByName('VEILLE_ABONNES').lignes;
    V('abonnement : une ligne (id, O, adresse) dans VEILLE_ABONNES, mail de confirmation À cette adresse', r9.success && r9.confirme && ab().length === 2 && ab()[1][0] === '9' && ab()[1][1] === 'O' && ab()[1][2] === 'mar9@exemple.mc' && envois.length === 1 && envois[0].to === 'mar9@exemple.mc', [r9, ab()]);
    V('…MEDECINS n\'est PAS touché (l\'adresse y déclencherait les mails de planning)', med.lignes[2][7] === '');
    V('l\'identité vient de la connexion : le contenu envoyé ne peut pas viser un collègue', set({ actif: true, email: 'pirate@exemple.mc', id: '7' }, { id: '9' }).success && ab().length === 2 && ab()[1][2] === 'pirate@exemple.mc' && !ab().some(l => l[0] === '7'));
    set({ actif: true, email: 'mar9@exemple.mc' }, { id: '9' });
    const off = set({ actif: false }, { id: '9' });
    V('désabonnement : la même ligne passe à N, l\'adresse reste pour être reproposée', off.success && ab().length === 2 && ab()[1][1] === 'N' && off.abo.email === 'mar9@exemple.mc');
    set({ actif: true, email: 'mar9@exemple.mc' }, { id: '9' });
    const pm = vm.runInContext('_veilleMarquesParMar()', m.ctx);
    V('les marques portent l\'abonnement de chacun et l\'adresse du fichier (pré-remplissage)', pm['9'].abo.actif === true && pm['9'].abo.email === 'mar9@exemple.mc' && pm['7'].mailFichier === 'fiche7@exemple.mc' && !pm['9'].mailFichier);
    m.ctx.__u = { id: '7' };
    const g7 = vm.runInContext('getVeille(__u)', m.ctx);
    V('repli GAS : getVeille rend MON abonnement (et rien de celui des autres)', g7.abonnement && g7.abonnement.mailFichier === 'fiche7@exemple.mc' && !g7.abonnement.abo && JSON.stringify(g7).indexOf('mar9@') === -1);

    // Le lundi : l'administrateur + les abonnés actifs, un mail chacun, sans doublon
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    v.lignes.push(['p1', new Date(), 'Trial in critically ill adults with septic shock', 'X', 'JAMA', '', 'GENERAL', 90, 'Résumé.', 'N', 'N', new Date(), '', 'Sepsis et infection', 'ECR']);
    set({ actif: true, email: 'ADMIN@exemple.mc' }, { id: '12' });     // l'admin abonné aussi : un seul mail
    set({ actif: true, email: 'ancien@exemple.mc' }, { id: '15' }); set({ actif: false }, { id: '15' });   // désabonné
    envois.length = 0;
    const h = vm.runInContext('_veilleMailHebdo_()', m.ctx);
    const tos = envois.map(e => e.to.toLowerCase()).sort();
    V('lundi : administrateur + abonnés actifs, un mail chacun, adresse en double envoyée une fois, désabonné exclu', h.envoye && JSON.stringify(tos) === JSON.stringify(['admin@exemple.mc', 'mar9@exemple.mc']) && h.destinataires === 2, tos);
    V('…un mail par personne : personne ne voit l\'adresse d\'un autre', envois.every(e => !/,/.test(e.to) && !e.cc && !e.bcc));
    envois.length = 0;
    vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    V('l\'envoi de test ne part qu\'à l\'administrateur', envois.length === 1 && envois[0].to === 'admin@exemple.mc', envois.map(e => e.to));
    envois.length = 0; delete m.ctx.__props.VEILLE_MAIL_DERNIER; delete m.ctx.__props.VEILLE_MAIL_ENVOYES; m.ctx.__props.NOTIF_EMAIL_TEST = 'test@exemple.mc';   // (23/10) l'article a déjà été envoyé : on oublie la mémoire pour ce test
    vm.runInContext('_veilleMailHebdo_()', m.ctx);
    V('NOTIF_EMAIL_TEST renseignée : tout part vers elle, une seule fois', envois.length === 1 && envois[0].to === 'test@exemple.mc');
    delete m.ctx.__props.NOTIF_EMAIL_TEST;
    V('le routeur du portail sert setVeilleAbo, et le miroir repousse les marques après', /case 'setVeilleAbo': return _portailJson\(setVeilleAbo\(payload, user\)\)/.test(fs.readFileSync('../gas/portail.gs', 'utf8')) && /setVeilleAbo:\s+\['veille_marques'\]/.test(fs.readFileSync('../gas/miroir.gs', 'utf8')));

    // L'écran, piloté au clic
    const { JSDOM, VirtualConsole } = require('jsdom');
    const vcons = new VirtualConsole(); const erreurs = []; vcons.on('jsdomError', e => erreurs.push(e.message));
    const dom = new JSDOM(fs.readFileSync('../index.html', 'utf8'), {
      runScripts: 'dangerously', virtualConsole: vcons, url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
      beforeParse(win) {
        win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
        win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
        win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = () => {};
      } });
    const w = dom.window, d = w.document;
    const demandes = []; let reponse = { success:true, abo:{ actif:true, email:'' }, confirme:true };
    w.fetch = async (u, o) => { let b = {}; try { b = JSON.parse(o && o.body || '{}'); } catch (e) {} demandes.push(b);
      const rep = b.action === 'setVeilleAbo' ? Object.assign({}, reponse, { abo: { actif: !!b.actif, email: b.email || 'mar7@exemple.mc' } }) : { success:true };
      return { ok:true, json: async () => rep, text: async () => JSON.stringify(rep) }; };
    await new Promise(r => setTimeout(r, 300));
    w.eval("MY_ID='7'");
    w.miroirRead = async () => ({ success:true, data: { veille: { success:true, items: [] }, veille_marques: { parMar: { '7': { lus:[], stars:[], mailFichier:'fiche7@exemple.mc' } } } } });
    await w.openVeille();
    const carte = () => d.querySelector('#vAbo .vabo');
    V('état 1 : la carte est là, éteinte, « Jusqu\'à 20 articles choisis, chaque lundi matin »', carte() && !carte().classList.contains('on') && /Jusqu'à 20 articles choisis/.test(carte().textContent) && d.querySelector('#vAbo .vabo-sw').getAttribute('aria-checked') === 'false');
    d.querySelector('#vAbo .vabo-sw').click();
    const champ = () => d.getElementById('vAboMail');
    V('état 2 : toucher l\'interrupteur ouvre la saisie, pré-remplie par l\'adresse du fichier ; rien n\'est encore envoyé', champ() && champ().value === 'fiche7@exemple.mc' && !demandes.some(b => b.action === 'setVeilleAbo'));
    champ().value = 'nom@incomplet'; d.querySelector('#vAbo .vabo-in button').click();
    await new Promise(r => setTimeout(r, 30));
    V('adresse incomplète : refusée à l\'écran, rien n\'est envoyé', /Adresse incomplète/.test(d.getElementById('vAbo').textContent) && !demandes.some(b => b.action === 'setVeilleAbo'));
    champ().value = 'mar7@exemple.mc'; d.querySelector('#vAbo .vabo-in button').click();
    await new Promise(r => setTimeout(r, 50));
    const q = demandes.find(b => b.action === 'setVeilleAbo');
    V('Valider envoie { actif: true, email } au serveur', q && q.actif === true && q.email === 'mar7@exemple.mc', q);
    V('état 3 : carte bleue, « Activée → adresse », confirmation et « Changer d\'adresse »', carte().classList.contains('on') && /Activée → mar7@exemple\.mc/.test(carte().textContent) && /Mail de confirmation envoyé/.test(carte().textContent) && /Changer d'adresse/.test(carte().textContent));
    d.querySelector('#vAbo .vabo-sw').click();
    await new Promise(r => setTimeout(r, 50));
    V('éteindre : { actif: false } part, la carte redevient grise', demandes.some(b => b.action === 'setVeilleAbo' && b.actif === false) && !carte().classList.contains('on'));
    // (22/12/2026) la carte d'un article trié par l'IA
    const carteV = o => w.eval('_vtCarte(' + JSON.stringify(Object.assign({ pmid: '1', titre: 'T', score: 80, motif: 'ECR · revue spécialisée', themes: [] }, o)) + ')');
    V('carte triée par l\'IA : sa phrase, sans la ligne de l\'ancien barème ; le type d\'étude reste', /Moins de pneumopathies/.test(carteV({ raison: 'Moins de pneumopathies.' })) && !/vc-motif/.test(carteV({ raison: 'Moins de pneumopathies.' })) && /Essai randomisé/.test(carteV({ raison: 'x' })));
    V('…avec un résumé, la phrase ne le double pas ; sans tri, la ligne du barème reste', !/Moins de/.test(carteV({ raison: 'Moins de.', resume: 'R.' }).replace(/title="[^"]*"/, '')) && /vc-motif/.test(carteV({})));
    w.eval("MY_ID=null"); w.renderVAbo();
    V('sans identité de MAR (code du comité) : pas de carte', !d.querySelector('#vAbo .vabo'));
    V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 2));
    V('le guide MAR explique le geste', /Je veux recevoir la veille par mail/.test(fs.readFileSync('../docs/guide-mar.html', 'utf8')));
  }

  console.log('\n═══ Correctifs du 21/10 : abonnement gardé pendant le délai de la copie rapide, pluriels de « Cette semaine » ═══');
  {
    const { JSDOM, VirtualConsole } = require('jsdom');
    const vcons = new VirtualConsole(); const erreurs = []; vcons.on('jsdomError', e => erreurs.push(e.message));
    const dom = new JSDOM(fs.readFileSync('../index.html', 'utf8'), {
      runScripts: 'dangerously', virtualConsole: vcons, url: 'https://planningmedic.github.io/index.html', pretendToBeVisual: true,
      beforeParse(win) {
        win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(fs.readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8'));
        win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
        win.Element.prototype.scrollIntoView = function () {}; win.scrollTo = () => {};
      } });
    const w = dom.window, d = w.document;
    w.fetch = async (u, o) => { let b = {}; try { b = JSON.parse(o && o.body || '{}'); } catch (e) {}
      const rep = b.action === 'setVeilleAbo' ? { success:true, abo:{ actif:!!b.actif, email:b.email || '' }, confirme:true } : { success:true };
      return { ok:true, json: async () => rep, text: async () => JSON.stringify(rep) }; };
    await new Promise(r => setTimeout(r, 300));
    w.eval("MY_ID='7'");
    const auj = new Date().toISOString().slice(0, 10);
    const it = (p, motif) => ({ pmid:p, date:auj, titre:'T'+p, auteurs:'', revue:'JAMA', doi:'', source:'GENERAL', score:90, resume:'Résumé.', lu:false, star:false, ajoute:auj, pubtype:'', themes:['Hémodynamique'], motif, vieux:false });
    // la copie rapide est EN RETARD : elle ne connaît pas encore l'abonnement
    w.miroirRead = async () => ({ success:true, data: { veille: { success:true, items: [it('1','revue'), it('2','revue'), it('3','ECR'), it('4','ECR'), it('5','revue systématique'), it('6','revue systématique'), it('7','article'), it('8','article')] }, veille_marques: { parMar: { '7': { lus:[], stars:[] } } } } });
    try { w.localStorage.removeItem('pmVeilleAbo'); w.localStorage.removeItem('pmVeilleFile'); w.localStorage.removeItem('pmVeilleRevues'); } catch (e) {}
    await w.openVeille();
    d.querySelector('#vAbo .vabo-sw').click();
    d.getElementById('vAboMail').value = 'mar7@exemple.mc'; d.querySelector('#vAbo .vabo-in button').click();
    await new Promise(r => setTimeout(r, 50));
    await w.openVeille();   // on rouvre la veille AVANT que la copie rapide ait rattrapé
    const carte = () => d.querySelector('#vAbo .vabo');
    V('rouvrir la veille dans les minutes qui suivent : la carte reste « Activée » (défaut constaté le 21/10 à 11:36)', carte().classList.contains('on') && /Activée → mar7@exemple\.mc/.test(carte().textContent), carte().textContent);
    const loc = JSON.parse(w.localStorage.getItem('pmVeilleAbo'));
    loc.t = Date.now() - 16 * 60000; w.localStorage.setItem('pmVeilleAbo', JSON.stringify(loc));
    await w.openVeille();
    V('au-delà de 15 min, c\'est la copie rapide qui fait foi', !carte().classList.contains('on'));
    loc.t = Date.now(); loc.id = '9'; w.localStorage.setItem('pmVeilleAbo', JSON.stringify(loc));
    await w.openVeille();
    V('la mémoire d\'un autre MAR sur le même appareil n\'est pas reprise', !carte().classList.contains('on'));
    const pills = [...d.querySelectorAll('.vs-pill')].map(x => x.textContent);
    V('« Cette semaine » : pluriels justes (mises au point, essais randomisés, revues systématiques, articles)', ['2 mises au point', '2 essais randomisés', '2 revues systématiques', '2 articles'].every(t => pills.indexOf(t) !== -1) && !pills.some(t => /mise au points|essai randomisés|revue systématiques/.test(t)), pills);
    V('…et le singulier reste au singulier', w.eval("_vPluriel('mise au point',1)") === 'mise au point');
    V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 2));
  }

  console.log('\n═══ 23/10/2026 — défauts constatés en production : le mail du vendredi, l\'essai de gynécologie du Lancet ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const envois = [];
    m.ctx.MailApp = { getRemainingDailyQuota: () => 100, sendEmail: o => envois.push(o) };
    m.ctx._isoDate = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v || '').slice(0, 10);
    m.ctx.Utilities.formatDate = (d, tz, f) => f === 'yyyy-MM-dd' ? m.ctx._isoDate(d) : 'd MMM';
    m.cl.insertSheet('CONFIG').lignes.push(['CLE', 'VALEUR'], ['DIAG_EMAIL', 'admin@exemple.mc']);
    const v = m.cl.getSheetByName('VEILLE');
    v.lignes[0] = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    const il = n => new Date(Date.now() - n * 86400000);
    const A = (id, titre, score) => v.lignes.push([id, il(5), titre, 'X', 'JAMA', '', 'GENERAL', score, 'Résumé.', 'N', 'N', il(1), '', 'Hémodynamique', 'ECR']);
    A('gyn', 'Endometrial ablation plus levonorgestrel intrauterine system in women with heavy menstrual bleeding: a randomised trial', 96);
    A('thal', 'Efficacy and safety of mitapivat in adults with transfusion-dependent thalassaemia', 96);
    for (let i = 1; i <= 12; i++) A('ok' + i, (i % 2 ? 'Vasopressin trial ' + i + ' in septic shock' : 'Postoperative delirium trial ' + i + ' after cardiac surgery'), 95 - i);
    const cfgT = vm.runInContext('_readVeilleCfg().themes', m.ctx);
    const tt = t => { m.ctx.__t = t; m.ctx.__c = cfgT; return Object.keys(vm.runInContext('_veilleThemesTitre(__t, __c)', m.ctx)); };
    V('« heavy menstrual bleeding » seul ne range plus un article en Hémorragie', tt('Endometrial ablation in women with heavy menstrual bleeding').length === 0);
    V('…« bleeding » avec un contexte chirurgical, si (« Perioperative Bleeding », « bleeding after cardiac surgery »)', tt('Management of Perioperative Bleeding').indexOf('Hémorragie et transfusion') !== -1 && tt('Major bleeding after cardiac surgery').indexOf('Hémorragie et transfusion') !== -1);
    V('…« anaemia before cardiac surgery » garde son thème, « transfusion-dependent thalassaemia » le perd', tt('Intravenous iron to treat anaemia before cardiac surgery').length > 0 && tt('Mitapivat in transfusion-dependent thalassaemia').length === 0);
    V('…les mots du métier restent pleins (Delirium, weaning, obstetric)', tt('Delirium').length > 0 && tt('Weaning program in high-risk patients').length > 0);
    // La note : plus de bonus de thème au titre pour l'essai de gynécologie
    const note = (titre, src, revue) => { m.ctx.__f = { titre, revue, resume: 'In this multicentre trial, 715 women were randomly assigned.', pubtypes: ['Journal Article', 'Randomized Controlled Trial'], motscles: [], mesh: [], date: m.ctx._isoDate(new Date()) };
      return vm.runInContext('_veilleNote(__f, "GENERAL", _veilleThemesLocaux(__f, _readVeilleCfg().themes), "' + m.ctx._isoDate(new Date()) + '")', m.ctx); };
    const ng = note('Endometrial ablation plus levonorgestrel intrauterine system in women with heavy menstrual bleeding (MIRA2): a multicentre randomised trial', 'GENERAL', 'Lancet');
    V('l\'essai de gynécologie du Lancet passe de 96 à moins de 75 (plus de « thème au titre »)', ng.note < 75 && !/au titre/.test(ng.motif), ng);
    // (30/11/2026) PEAChY-M (JAMA) : « droperidol » seul au titre le rangeait en NVPO, côté anesthésie, noté 84
    const peachy = 'Intramuscular Olanzapine or Droperidol for Acute Behavioral Disturbance in Children and Adolescents: The PEAChY-M Randomized Clinical Trial';
    V('« droperidol » sans contexte opératoire ne range plus un article en NVPO', tt(peachy).indexOf('NVPO') === -1, tt(peachy));
    V('…« Droperidol for Postoperative Nausea » garde son thème NVPO', tt('Droperidol for Postoperative Nausea and Vomiting After Laparoscopic Surgery').indexOf('NVPO') !== -1);
    // (30/11/2026) même famille, relevée sur le stock : un thème au titre seulement avec un contexte de notre métier
    V('…diabète (« glycaemic control »), MINOCA (« myocardial injury »), AOD pédiatriques, neurofeedback : plus de thème au titre',
      tt('Orforglipron compared with dapagliflozin in adults with type 2 diabetes and inadequate glycaemic control with metformin').length === 0
      && tt('Myocardial injury with non-obstructive coronary arteries: diagnostic pathways and stratified treatment').length === 0
      && tt('Systematic review on the design of the pediatric direct oral anticoagulant clinical trials for thrombosis').length === 0
      && tt('Neurofeedback of somatosensory alpha oscillations modulates pain through dissociable neurocognitive mechanisms').length === 0);
    V('…avec un contexte, ils gardent leur thème (MINS, glycémie en réa, AOD périopératoires, troubles neurocognitifs postopératoires)',
      tt('Myocardial injury after noncardiac surgery').indexOf('Médecine périopératoire') !== -1
      && tt('Glycemic control in critically ill adults').indexOf('Nutrition') !== -1
      && tt('Perioperative management of direct oral anticoagulant therapy').indexOf('Thrombose et anticoagulation') !== -1
      && tt('Perioperative neurocognitive disorder in older adults').indexOf('Neurologie et délire') !== -1);
    const np = note(peachy, 'GENERAL', 'JAMA');
    V('…et PEAChY-M perd son bonus de thème au titre (84 → moins de 66, sous le seuil d\'entrée du mail)', np.note < 66 && !/au titre/.test(np.motif), np);
    // Le mail : ni hors sujet, ni doublon, et un envoi un vendredi ne bloque pas le lundi
    const r1 = vm.runInContext('_veilleEnvoyerMail_(false)', m.ctx);
    const html1 = envois[0] ? envois[0].htmlBody : '';
    V('le mail n\'envoie jamais un article sans thème de notre métier dans le titre (gynécologie, thalassémie)', r1.envoye && !/\/gyn\//.test(html1) && !/\/thal\//.test(html1), r1);
    const env1 = JSON.parse(m.ctx.__props.VEILLE_MAIL_ENVOYES || '[]');
    V('les articles envoyés sont retenus, tous et seulement eux', env1.length === r1.n && env1.every(p => html1.indexOf('/' + p + '/') !== -1), [env1.length, r1.n]);
    const vendredi = new Date(); vendredi.setDate(vendredi.getDate() - ((vendredi.getDay() + 6) % 7) - 3); vendredi.setHours(15, 22, 0, 0);   // vendredi de la semaine PRÉCÉDENTE
    m.ctx.__props.VEILLE_MAIL_DERNIER = vendredi.toISOString();
    envois.length = 0;
    const r2 = vm.runInContext('_veilleEnvoyerMail_(false)', m.ctx);
    V('un envoi le vendredi ne bloque pas le lundi suivant (défaut du 23/10)', r2.envoye === true || /aucun article/.test(r2.raison), r2);
    V('…et le mail suivant ne reprend AUCUN article déjà envoyé', !envois.length || env1.every(p => envois[0].htmlBody.indexOf('/' + p + '/') === -1));
    m.ctx.__props.VEILLE_MAIL_DERNIER = new Date().toISOString();
    V('deux envois dans la même semaine (lundi → dimanche) : le second ne part pas', /déjà envoyé cette semaine/.test(vm.runInContext('_veilleEnvoyerMail_(false)', m.ctx).raison));
    envois.length = 0; m.ctx.__props.VEILLE_MAIL_ENVOYES = JSON.stringify(['ok1', 'ok2']);
    vm.runInContext('veilleEnvoyerMailTest()', m.ctx);
    V('l\'envoi de TEST ignore la mémoire et ne la modifie pas', envois.length === 1 && /\/ok1\//.test(envois[0].htmlBody) && m.ctx.__props.VEILLE_MAIL_ENVOYES === JSON.stringify(['ok1', 'ok2']));
  }

  console.log('\n═══ 23/10/2026 (soir) — les mots du métier : « Critically Ill… and Shock » (NEJM) n\'avait aucun thème au titre ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const cfgT = vm.runInContext('_readVeilleCfg().themes', m.ctx);
    const tt = t => { m.ctx.__t = t; m.ctx.__c = cfgT; return Object.keys(vm.runInContext('_veilleThemesTitre(__t, __c)', m.ctx)); };
    V('NEJM « Sodium Bicarbonate for Critically Ill Adults with Metabolic Acidosis and Shock » → Réanimation au titre', tt('Sodium Bicarbonate for Critically Ill Adults with Metabolic Acidosis and Shock').join() === 'Réanimation');
    V('PRESSURE (« Pediatric Critical Care »), GASTRIC-PICU, VICTORY (« Burn Injury ») → Réanimation', ['Permissive Blood Pressure Targets in Pediatric Critical Care', 'Gastric Residual Volume Assessment in Critically Ill Children: The GASTRIC-PICU Trial', 'High-Dose Vitamin C in Severe Burn Injury'].every(x => tt(x).join() === 'Réanimation'));
    V('recommandation AHA « Perioperative Cardiovascular Management », ORACLE (« Operating Room ») → Anesthésie', tt('2026 Guideline for Perioperative Cardiovascular Management for Noncardiac Surgery').join() === 'Anesthésie' && tt('Operating Room Air Filtration and Surgical Infections').join() === 'Anesthésie');
    V('un thème précis l\'emporte : « septic shock » reste Sepsis, sans « Réanimation » en plus', tt('Vasopressin in Septic Shock').join() === 'Sepsis et infection');
    V('hors métier, toujours rien (gynécologie, oncologie)', tt('Endometrial ablation in women with heavy menstrual bleeding').length === 0 && tt('Giredestrant plus Everolimus in Advanced Breast Cancer').length === 0);
    // La note : un thème « métier » vaut UN thème au titre, et lève la pénalité d'un quart
    const jour = m.ctx.Utilities.formatDate(new Date(), '', 'yyyy-MM-dd');
    const note = titre => { m.ctx.__f = { titre, revue: 'N Engl J Med', resume: 'In this multicenter trial, 640 patients were randomly assigned.', pubtypes: ['Journal Article', 'Randomized Controlled Trial'], motscles: [], mesh: [], date: jour };
      return vm.runInContext('_veilleNote(__f, "GENERAL", {}, "' + jour + '")', m.ctx); };
    const nb = note('Sodium Bicarbonate for Critically Ill Adults with Metabolic Acidosis and Shock');
    V('le bicarbonate du NEJM : au moins 85, motif « réanimation au titre »', nb.note >= 85 && /réanimation au titre/.test(nb.motif), nb);
    const deux = note('Postoperative delirium in critically ill adults after cardiac surgery in the ICU');
    V('…les deux mots du métier ensemble ne comptent pas double (il a ici un thème précis : Neurologie)', !/réanimation \/ anesthésie/.test(deux.motif));
    // Affichage : pas de rubrique « Réanimation » / « Anesthésie »
    m.ctx.__a = { 'Sepsis et infection': true }; m.ctx.__b = { 'Réanimation': true };
    V('les mots du métier ne deviennent pas des rubriques : on affiche alors les thèmes du résumé', JSON.stringify(Object.keys(vm.runInContext('_veilleThemesAffiches(__a, __b)', m.ctx))) === '["Sepsis et infection"]');
    // Le mail : trois essais « Réanimation » génériques ne se bloquent pas entre eux
    m.ctx.__it = ['a', 'b', 'c'].map((p, i) => ({ pmid: p, titre: 'Trial ' + p + ' in critically ill adults', revue: 'JAMA', score: 95 - i, resume: 'R.', themes: ['Réanimation'], ajoute: '2026-10-25', motif: 'ECR' }));
    const sel = vm.runInContext('_veilleSelectionMail_(__it, "2026-10-20")', m.ctx);
    V('mail : pas de plafond « 2 par thème » sur les mots du métier (3 essais de réa génériques retenus)', sel.rea.length === 3, sel.rea.map(x => x.pmid));
    V('la collecte PubMed n\'utilise PAS ces mots (sinon tout le contenu des revues de réa entrerait)', !/critically ill"\[tiab\]|"shock"\[tiab\]|"perioperative"\[tiab\]/i.test(JSON.stringify(vm.runInContext('VEILLE_DEFAULT_CFG', m.ctx))));
  }

  console.log('\n═══ 23/10/2026 (nuit) — échelle fine : 100 reste théorique, moins d\'ex æquo ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const jour = m.ctx._isoDate = v => v instanceof Date ? v.toISOString().slice(0, 10) : String(v || '').slice(0, 10);
    const auj = new Date().toISOString().slice(0, 10);
    const ilya = j => new Date(Date.now() - j * 86400000).toISOString().slice(0, 10);
    const note = (eff, date, titre) => { m.ctx.__f = { titre: titre || 'Sodium Bicarbonate for Critically Ill Adults with Metabolic Acidosis and Shock', revue: 'N Engl J Med',
        resume: 'In this multicenter trial, ' + eff + ' patients were randomly assigned.', pubtypes: ['Journal Article', 'Randomized Controlled Trial'], motscles: [], mesh: [], date: date || auj };
      return vm.runInContext('_veilleNote(__f, "GENERAL", {}, "' + auj + '")', m.ctx).note; };
    const top = note(4700);
    V('le meilleur essai possible du jour (NEJM, multicentrique, 4 700 patients, publié aujourd\'hui) n\'atteint pas 100', top < 100 && top >= 85, top);
    V('la note est un entier', Number.isInteger(top), top);
    const effs = [238, 500, 1128, 4700].map(e => note(e));
    V('238 / 500 / 1 128 / 4 700 patients : quatre notes différentes et croissantes', effs.every((x, i) => i === 0 || x > effs[i - 1]), effs);
    const ages = [0, 10, 20, 29].map(a => note(640, ilya(a)));
    V('l\'ancienneté baisse la note progressivement (0 / 10 / 20 / 29 jours), sans marche brutale', ages.every((x, i) => i === 0 || x <= ages[i - 1]) && ages[0] - ages[3] <= 5 && ages[0] > ages[3], ages);
    V('seuils du mail sans note d\'IA : 57, complété jusqu\'à 53', vm.runInContext('VEILLE_SEUILS_BAREME.bon + "/" + VEILLE_SEUILS_BAREME.plancher', m.ctx) === '57/53');
    // un lot PubMed refusé : on le coupe en deux jusqu'à l'identifiant fautif
    const appels = [];
    m.ctx._efetch = lot => { appels.push(lot.length); if (lot.indexOf('bad') !== -1) throw new Error('efetch HTTP 400'); return lot; };
    m.ctx._veilleFichesEfetch = lot => { const o = {}; lot.forEach(k => { o[k] = { titre: k }; }); return o; };
    m.ctx.__ids = Array.from({ length: 200 }, (_, i) => i === 137 ? 'bad' : String(1000 + i));
    const out = vm.runInContext('_veilleFichesPour_(__ids)', m.ctx);
    V('un lot de 200 refusé : 199 fiches récupérées, seul l\'identifiant fautif est sauté', Object.keys(out).length === 199 && !out.bad, Object.keys(out).length);
    V('…en une vingtaine d\'appels au plus (découpage par moitiés)', appels.length <= 20, appels.length);
  }

  console.log('\n═══ 27/10/2026 — une recommandation se reconnaît aussi à son titre ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const rt = t => { m.ctx.__t = t; return vm.runInContext('_veilleRecoTitre(__t)', m.ctx); };
    const oui = ['Guidelines for the management of atrial fibrillation in adult patients admitted to an intensive care unit.',
      'Pain management after total shoulder arthroplasty: a systematic review and procedure-specific postoperative pain management (PROSPECT) recommendations',
      'Peri-operative management of patients having day surgery: a consensus statement from the Association of Anaesthetists',
      'Use of landiolol in septic shock patients with new onset of atrial fibrillation: a European Delphi consensus.',
      'Clinical practice guidelines: management of non-post-operative supra-ventricular tachycardia in neonates and children',
      'Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock 2026.',
      'Expert Consensus Statement on Anesthesia Care for Advanced Diagnostic Bronchoscopy'];
    const non = ['Reply to: 2025 ESAIC and ESPA guidelines on neuromuscular block in children',
      'Revisiting Diastolic Arterial Pressure in the 2026 Surviving Sepsis Campaign Guidelines',
      'ARDS management beyond the guidelines: a practical physiology-based approach',
      'Real-Time Evaluation of a Large Language Model for Clinical Practice Guideline Development.',
      'The Impact of the "2023 American Society of Anesthesiologists Practice Guidelines for Monitoring and Antagonism"',
      'Preoxygenation Recommendations in the 2026 ATS Guideline: Concerns about Trial Characterization',
      'Music Therapy During Weaning From Invasive Mechanical Ventilation in the ICU: A Randomized Controlled Trial'];
    const okOui = oui.filter(rt), okNon = non.filter(t => !rt(t));
    V('titres de recommandation reconnus (FA en réa, PROSPECT, consensus, Delphi, Surviving Sepsis…) : ' + oui.length + '/' + oui.length, okOui.length === oui.length, oui.filter(t => !rt(t)));
    V('réponses, commentaires et études SUR des recommandations non comptés comme recommandation : ' + non.length + '/' + non.length, okNon.length === non.length, non.filter(rt));
    const jour = new Date().toISOString().slice(0, 10);
    const note = (titre, pt) => { m.ctx.__f = { titre, revue: 'Ann Intensive Care', resume: 'Eighteen recommendations were formulated.', pubtypes: pt || ['Journal Article'], motscles: [], mesh: [], date: jour };
      return vm.runInContext('_veilleNote(__f, "REVUE", _veilleThemesLocaux(__f, _readVeilleCfg().themes), "' + jour + '")', m.ctx); };
    const fa = note('Guidelines for the management of atrial fibrillation in adult patients admitted to an intensive care unit.');
    const fa0 = note('The management of atrial fibrillation in adult patients admitted to an intensive care unit.');
    V('les recommandations FA en réa (non étiquetées par PubMed) : motif « recommandation », au moins 15 points de plus qu\'un article ordinaire', /recommandation/.test(fa.motif) && fa.note - fa0.note >= 15, [fa.note, fa0.note, fa.motif]);
    const cs = note('Landiolol in septic shock: a European view.', ['Journal Article', 'Consensus Statement']);
    V('l\'étiquette PubMed « Consensus Statement » compte comme recommandation', /recommandation/.test(cs.motif), cs.motif);
    const ecr = note('Guidelines-based versus usual care for atrial fibrillation in the ICU: a randomized trial', ['Randomized Controlled Trial']);
    V('un essai randomisé reste un ECR même si son titre parle de recommandations', /^ECR/.test(ecr.motif), ecr.motif);
  }

  console.log('\n═══ 03/11/2026 — trois « recommandations » de la veille externe : allergie, décision partagée, consensus périprocédural ═══');
  {
    const m = monde(() => ({}));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const jour = new Date().toISOString().slice(0, 10);
    const thT = t => { m.ctx.__t = t; return Object.keys(vm.runInContext('_veilleThemesTitre(__t, _readVeilleCfg().themes)', m.ctx)); };
    const godier = 'Procedure-specific bleeding risk assessment: a multidisciplinary expert consensus companion to the 2026 periprocedural anticoagulant management guidelines.';
    const webster = 'Use of perioperative allergy labels appears to be harming, not helping, patients: risks, systems, and research opportunities';
    const hughes = 'Conceptual model of multidisciplinary shared decision-making for high-risk surgical patients: a Delphi study';
    V('consensus GIHP/SFAR « periprocedural » : bleeding et anticoagulant comptent au titre (Hémorragie, Thrombose)', thT(godier).indexOf('Hémorragie et transfusion') !== -1 && thT(godier).indexOf('Thrombose et anticoagulation') !== -1, thT(godier));
    m.ctx.__f = { titre: godier, revue: 'Anaesth Crit Care Pain Med', resume: 'This multidisciplinary expert consensus proposes a classification of bleeding risk for anticoagulant management.', pubtypes: ['Journal Article'], motscles: [], mesh: [], date: jour };
    const ng = vm.runInContext('_veilleNote(__f, "REVUE", _veilleThemesLocaux(__f, _readVeilleCfg().themes), "' + jour + '")', m.ctx);
    V('…noté au-dessus du premier seuil du mail (66), motif « recommandation » (était 43)', ng.note >= 66 && /recommandation/.test(ng.motif) && /thèmes au titre/.test(ng.motif), ng);
    V('Webster (BJA) : « perioperative allergy labels » → thème Allergie au titre', thT(webster).indexOf('Allergie et anaphylaxie') !== -1, thT(webster));
    V('…et rangé côté anesthésie pour le mail', vm.runInContext('_veilleCote(' + JSON.stringify('Allergy labels and drug choice') + ', ["Allergie et anaphylaxie"])', m.ctx) === 'anesth');
    V('Delphi de Hughes (BJA) : décision partagée chez l\'opéré à haut risque → Médecine périopératoire au titre', thT(hughes).indexOf('Médecine périopératoire') !== -1, thT(hughes));
    V('allergie alimentaire sans contexte (« Oral Immunotherapy for Peanut Allergy in Toddlers », NEJM) : pas de thème Allergie au titre', thT('Oral Immunotherapy for Peanut Allergy in Toddlers').indexOf('Allergie et anaphylaxie') === -1, thT('Oral Immunotherapy for Peanut Allergy in Toddlers'));
    V('« procedure » seul ne donne pas de contexte (« Bleeding after dental procedures in haemophilia ») : pas d\'Hémorragie au titre', thT('Bleeding after dental procedures in haemophilia').indexOf('Hémorragie et transfusion') === -1);
    V('la collecte cherche aussi l\'allergie et la décision partagée (requête PubMed)', /"anaphylaxis"\[tiab\]/.test(vm.runInContext('_veilleOrThemes(_readVeilleCfg().themes)', m.ctx)) && /"shared decision making"\[tiab\]/.test(vm.runInContext('_veilleOrThemes(_readVeilleCfg().themes)', m.ctx)));
    // migration d'un classeur à 21 thèmes
    const m2 = monde(() => ({})); vm.runInContext('getOrCreateVeilleTabs()', m2.ctx);
    const c2 = m2.cl.getSheetByName('VEILLE_CFG');
    c2.lignes = c2.lignes.filter(l => l[1] !== 'Allergie et anaphylaxie');
    const peri = c2.lignes.find(l => l[1] === 'Médecine périopératoire');
    peri[2] = peri[2].replace(/ OR "(shared decision making|high risk surgical|high risk surgery)"\[tiab\]/g, '');
    const nAvant = c2.lignes.length;
    const r1 = vm.runInContext('veilleMajVocabulaire()', m2.ctx);
    const allerg = c2.lignes.find(l => l[1] === 'Allergie et anaphylaxie');
    V('veilleMajVocabulaire sur un classeur à 21 thèmes : la ligne Allergie est créée, active, une seule', !!allerg && allerg[0] === 'THEME' && allerg[3] === 'O' && /"anaphylaxis"\[tiab\]/.test(allerg[2]) && c2.lignes.length === nAvant + 1, allerg);
    V('…Médecine périopératoire reçoit la décision partagée, 2 changements annoncés', /"shared decision making"\[tiab\]/.test(c2.lignes.find(l => l[1] === 'Médecine périopératoire')[2]) && r1.changes.length === 2, r1);
    V('…relancée, ne change plus rien (pas de doublon)', vm.runInContext('veilleMajVocabulaire()', m2.ctx).changes.length === 0 && c2.lignes.length === nAvant + 1);
    V('la configuration lue compte 23 thèmes', vm.runInContext('_readVeilleCfg().themes.length', m2.ctx) === 23);
  }

  console.log('\n═══ Le tri par l\'IA (22/12/2026) — les bons articles étaient collectés mais classés 45e, 69e, 110e ═══');
  {
    const T = {
      '9001': ['Neuraxial vs general anaesthesia for hip fracture surgery: recommendations', 'Anaesthesia', 'Randomised comparison of 9000 patients.', ['Journal Article']],
      '9002': ['Awake Tracheal Intubation: A Narrative Review', 'Anesthesiology', 'We review awake tracheal intubation.', ['Review']],
      '9003': ['Reduced-dose intravenous thrombolysis for pulmonary embolism (PEITHO-3): a randomised trial', 'Lancet', 'We randomly assigned 800 patients.', ['Journal Article']],
      '9004': ['Mosunetuzumab for follicular lymphoma: a randomised trial in intensive care units', 'Lancet', 'We randomly assigned 1200 patients.', ['Journal Article']],
      '9005': ['The Effect of Ratio-Flex Versus Pre-Fixed Pharmacist Staffing in Critical Care: Rationale, Study Design, and Methods for a Cluster-Randomized Trial', 'Crit Care Explor', 'Multicenter.', ['Journal Article']],
      '9006': ['Oseltamivir for critically ill patients with influenza: a randomised trial', 'Lancet', 'We randomly assigned 2000 patients.', ['Journal Article']],
    };
    const ids = Object.keys(T);
    const fabrique = id => ({ titre: T[id][0], revue: T[id][1], resume: T[id][2], pubtypes: T[id][3], date: new Date().toISOString().slice(0, 10), auteurs: ['Un A'] });
    const nouveau = () => {
      const m = monde((ep, params) => {
        if (ep === 'efetch.fcgi') return efetchXml(params, fabrique);
        const t = params.get('term') || '';
        return { esearchresult: t.indexOf('"Anesthesiology"[Journal]') !== -1 ? { count: String(ids.length), idlist: ids } : { count: '0', idlist: [] } };
      });
      m.ctx.__lots = 0;
      m.ctx.UrlFetchApp.fetchAll = reqs => { m.ctx.__lots += reqs.length; return reqs.map(q => m.ctx.UrlFetchApp.fetch(q.url, q)); };
      m.envois = []; m.ctx.MailApp = { getRemainingDailyQuota: () => 100, sendEmail: o => m.envois.push(o) };
      m.ctx._isoDate = v => v instanceof Date ? v.toISOString().slice(0, 10) : String(v || '').slice(0, 10);
      m.ctx.Utilities.formatDate = (d, tz, f) => f === 'yyyy-MM-dd' ? m.ctx._isoDate(d) : 'd MMM';
      m.cl.insertSheet('CONFIG').lignes.push(['CLE', 'VALEUR'], ['DIAG_EMAIL', 'admin@exemple.mc']);
      return m;
    };
    const estTri = b => /N\|DEBUT\|NOTE\|COTE\|PHRASE/.test(b.system);
    const LIGNES = { '9001': '91|anesth|La neuraxiale est associée à moins de complications.', '9002': '80|anesth|Aucune technique de sédation ne domine.', '9003': '88|rea|Pas de bénéfice, plus de saignements.',
      '9004': '12|hors|Lymphome.', '9005': '5|rea|Protocole sans résultat.', '9006': '93|rea|Pas de survie améliorée à 90 jours.' };
    const six = t => t.split(' ').slice(0, 6).join(' ');
    /* L'IA simulée lit les titres dans la demande, comme la vraie ; `f` déforme sa réponse. */
    const repondre = (b, f) => { const l = [...b.messages[0].content.matchAll(/ARTICLE (\d+)\nTitre : (.*)/g)].map(x => ({ n: x[1], titre: x[2], id: ids.find(i => T[i][0] === x[2]) }));
      return { code: 200, texte: (f || (z => z.map(a => a.n + '|' + six(a.titre) + '|' + LIGNES[a.id])))(l).concat('77|Article jamais demandé du tout|99|rea|Rien.').join('\n') }; };
    monde.ia = b => estTri(b) ? repondre(b) : { code: 200, texte: 'Résumé de test.' };
    const m = nouveau();
    vm.runInContext('runVeille()', m.ctx);
    const v = m.cl.getSheetByName('VEILLE'), h = v.lignes[0], l = id => v.lignes.find(x => String(x[0]) === id), c = n => h.indexOf(n);
    V('les colonnes NOTE_BAREME, COTE et RAISON sont créées EN FIN d\'onglet', c('NOTE_BAREME') === 15 && c('COTE') === 16 && c('RAISON') === 17, h);
    V('SCORE prend l\'intérêt, l\'ancienne note est gardée à part', l('9001')[7] === 91 && l('9001')[15] > 0 && l('9001')[15] !== 91 && l('9001')[16] === 'anesth', l('9001'));
    V('un numéro jamais demandé est ignoré', v.lignes.length === 7);
    const html = (m.envois[0] || {}).htmlBody || '';
    V('le mail retient la revue narrative et PEITHO-3 (classées 69e et exclue avant)', /\/9002\//.test(html) && /\/9003\//.test(html), m.logs);
    V('…jamais un article hors spécialité ni un protocole', html && !/\/9004\//.test(html) && !/\/9005\//.test(html));
    V('…chaque article du côté dit par l\'IA', html.indexOf('/9006/') < html.indexOf('Anesthésie · ') && html.lastIndexOf('/9001/') > html.indexOf('Anesthésie · '));
    const tris = m.appelsIA.filter(estTri);
    V('ce qui part : titre, revue, type, résumé — ni adresse, ni rien du classeur', tris.length === 1 && !/admin@|DIAG_EMAIL|MAR/.test(tris[0].messages[0].content), tris.length);
    const gv = vm.runInContext('getVeille()', m.ctx).items.find(i => i.pmid === '9003');
    V('l\'écran reçoit le côté et la phrase', gv.cote === 'rea' && /plus de saignements/.test(gv.raison) && gv.score === 88, gv);
    const avant = m.appelsIA.filter(estTri).length;
    V('relancé : rien n\'est redemandé', vm.runInContext('veilleTrierSemaine()', m.ctx).demandes === 0 && m.appelsIA.filter(estTri).length === avant);
    vm.runInContext('veilleRenoterTout()', m.ctx);
    V('veilleRenoterTout n\'écrase jamais une note de l\'IA', l('9001')[7] === 91 && l('9003')[7] === 88);

    monde.ia = b => estTri(b) ? { code: 529, texte: '' } : { code: 200, texte: 'Résumé de test.' };
    const p = nouveau(); const rp = vm.runInContext('runVeille()', p.ctx);
    const lp = p.cl.getSheetByName('VEILLE').lignes;
    V('IA en panne : deux nouvelles tentatives, puis la note habituelle ; la collecte réussit et le mail part', rp.success === true && p.ctx.__lots === 3 && lp.slice(1).every(x => !x[16] && x[7] >= 0) && p.envois.length === 1, [p.ctx.__lots, p.envois.length]);
    V('…LOGS le dit', p.logs.some(x => /tri par l'IA : 0\/6 .*gardent la note habituelle/.test(x)), p.logs);
    monde.ia = b => estTri(b) ? repondre(b, z => z.map(a => a.id === '9003' ? a.n + '|Reduced-dose intra' : a.n + '|' + six(a.titre) + '|' + LIGNES[a.id])) : { code: 200, texte: 'R.' };
    const q = nouveau(); vm.runInContext('runVeille()', q.ctx);
    const lq = q.cl.getSheetByName('VEILLE').lignes;
    V('réponse coupée : les lignes complètes comptent, la ligne amputée est ignorée', lq.find(x => x[0] === '9002')[16] === 'anesth' && !lq.find(x => x[0] === '9003')[16]);

    /* DÉFAUT RÉEL du 22/12 : décalage d'une ligne (8 articles sur 113 avec la phrase d'un voisin) */
    let tour = 0;
    const decale = z => z.map((a, i) => i === 0 ? a.n + '|' + six(a.titre) + '|' + LIGNES[a.id] : a.n + '|' + six(z[i - 1].titre) + '|' + LIGNES[z[i - 1].id]);
    monde.ia = b => estTri(b) ? repondre(b, tour++ === 0 ? decale : null) : { code: 200, texte: 'R.' };
    const d = nouveau(); vm.runInContext('runVeille()', d.ctx);
    const ld = d.cl.getSheetByName('VEILLE').lignes.slice(1);
    V('réponse décalée d\'une ligne : refusée puis redemandée, chaque article finit avec SA phrase', tour === 2 && ld.every(x => x[17] === LIGNES[x[0]].split('|')[2] && x[7] === Number(LIGNES[x[0]].split('|')[0])), [tour, ld.map(x => [x[0], x[7], x[17]])]);
    monde.ia = b => estTri(b) ? repondre(b, decale) : { code: 200, texte: 'R.' };
    const e = nouveau(); vm.runInContext('runVeille()', e.ctx);
    const le = e.cl.getSheetByName('VEILLE').lignes.slice(1);
    V('…décalée à chaque fois : jamais une phrase fausse, l\'ancienne note reste', le.every(x => !x[17] || x[17] === LIGNES[x[0]].split('|')[2]) && le.some(x => !x[16]));
    const lot2 = [{ pmid: 'a', titre: 'Preoperative Anemia Management: A Practice Advisory' }, { pmid: 'b', titre: 'CO&#x2082; monitoring in <i>shock</i> patients' }];
    d.ctx.__l = lot2; const lire = t => { d.ctx.__t = t; return vm.runInContext('_veilleTriLire_(__t, __l)', d.ctx); };
    V('un numéro rendu deux fois est refusé ; ponctuation et casse du titre recopié sont tolérées', !lire('1|Preoperative Anemia Management|70|anesth|x\n1|Preoperative Anemia Management|20|anesth|y').a && lire('1|preoperative anemia management - a|70|anesth|x').a.note === 70);
    V('note hors échelle ou titre trop court : refusés', !lire('1|Preoperative Anemia Management|250|anesth|x').a && !lire('1|Pre|70|anesth|x').a);

    // Tout refaire : une phrase fausse disparaît, même si l'IA ne répond plus
    monde.cl = d.cl; const fd = d.cl.getSheetByName('VEILLE').lignes, x1 = fd.find(x => x[0] === '9001'); const bar = x1[15]; x1[17] = 'Phrase d\'un voisin.'; x1[7] = 40;
    monde.ia = b => estTri(b) ? repondre(b) : { code: 200, texte: 'R.' };
    vm.runInContext('veilleRetrierSemaine()', d.ctx);
    const y1 = d.cl.getSheetByName('VEILLE').lignes.find(x => x[0] === '9001');
    V('veilleRetrierSemaine : note et phrase refaites, l\'ancienne note reste la vraie', y1[7] === 91 && /neuraxiale/.test(y1[17]) && y1[15] === bar, y1);
    monde.ia = b => estTri(b) ? { code: 529 } : { code: 200, texte: 'R.' };
    vm.runInContext('veilleRetrierSemaine()', d.ctx);
    const z1 = d.cl.getSheetByName('VEILLE').lignes.find(x => x[0] === '9001');
    V('…IA en panne : la phrase est effacée et l\'ancienne note revient', z1[7] === bar && !z1[16] && !z1[17], z1);
    monde.ia = null;

    // La sélection
    const it = (n, o) => Array.from({ length: n }, (_, i) => Object.assign({ pmid: (o.k || 'x') + i, titre: 'T', revue: 'R', score: 90 - i, themes: [], ajoute: '2026-12-21', motif: '', cote: 'rea' }, o));
    const sel = l => { m.ctx.__it = l; return vm.runInContext('_veilleSelectionMail_(__it, "2026-12-14")', m.ctx); };
    let s1 = sel(it(14, { k: 'r' }).concat(it(13, { k: 'a', cote: 'anesth' })));
    V('jamais plus de 10 par côté', s1.rea.length === 10 && s1.anesth.length === 10);
    s1 = sel(it(3, { k: 'r' }).concat(it(9, { k: 'a', cote: 'anesth' }), it(6, { k: 'b', score: 50 })));
    V('semaine creuse : 3 réa et 9 anesthésie, sans remplir avec des articles moyens', s1.rea.length === 3 && s1.anesth.length === 9, [s1.rea.length, s1.anesth.length]);
    s1 = sel(it(2, { k: 'r' }).concat(it(3, { k: 'a', cote: 'anesth' }), it(8, { k: 'b', score: 50 }), it(4, { k: 'c', score: 30 })));
    V('moins de 10 au total : complété jusqu\'à 10, jamais sous 40', s1.rea.length + s1.anesth.length === 10 && s1.rea.every(x => x.score >= 40), [s1.rea.length, s1.anesth.length]);
    s1 = sel(it(6, { k: 'v', themes: ['Ventilation et SDRA'] }).concat(it(3, { k: 'w', cote: 'anesth', themes: ['Ventilation et SDRA'] })));
    V('au plus 3 articles d\'un même thème par côté', s1.rea.length === 3 && s1.anesth.length === 3);

    s1 = sel(it(9, { k: 'r', score: 60 }).concat(it(3, { k: 'a', cote: 'anesth', score: 70 }), it(1, { k: 'n', cote: '', titre: 'Propofol in anesthesia', themes: ['Anesthésie'], score: 78 })));
    V('semaine triée : un article sans note d\'IA ne passe pas devant (3e d\'anesthésie le 22/12)', s1.anesth.length === 3 && s1.anesth.every(x => x.cote === 'anesth'), s1.anesth.map(x => x.pmid));
    // Collecte : protocole, Chest, grandes revues, diabète
    const note = t => { m.ctx.__f = { titre: t, resume: 'x', pubtypes: [], date: '' }; return vm.runInContext('_veilleNote(__f, "REVUE", {}, null)', m.ctx); };
    V('un protocole sans le mot « protocol » n\'est plus pris pour un essai (noté 69 le 21/12)', !/^ECR/.test(note(T['9005'][0]).motif) && note(T['9005'][0]).note < 30, note(T['9005'][0]));
    V('…contre-preuve : un vrai essai garde son type', /^ECR/.test(note('Bolus epinephrine in critically ill children: a randomized trial').motif));
    const qs = m.requetes.filter(x => x.endpoint === 'esearch.fcgi'), qD = qs.find(x => x.term.indexOf('"Anesthesiology"[Journal]') !== -1).term, qG = qs.find(x => x.term.indexOf('"N Engl J Med"[Journal]') !== -1 && x.term.indexOf('"Anesthesiology"[Journal]') === -1).term;
    V('Chest est en accès direct', qD.indexOf('"Chest"[Journal]') !== -1 && qG.indexOf('"Chest"[Journal]') === -1);
    V('« critically ill » au titre suffit pour les 8 grandes revues, et n\'élargit pas les revues de réa', qG.indexOf('"critically ill"[Title]') !== -1 && qD.indexOf('"critically ill"') === -1);
    V('le diabète n\'est cherché que dans les revues de la spécialité', qD.indexOf('"ketoacidosis"[tiab]') !== -1 && !/ketoacidosis|SGLT2|GLP-1/.test(qG));
    const m3 = monde(() => ({})); vm.runInContext('getOrCreateVeilleTabs()', m3.ctx);
    const cf = m3.cl.getSheetByName('VEILLE_CFG'); cf.lignes.find(x => x[2] === 'Chest')[0] = 'GENERAL'; cf.lignes = cf.lignes.filter(x => x[1] !== 'Métabolisme et diabète');
    const ch = vm.runInContext('veilleMajVocabulaire()', m3.ctx).changes;
    V('veilleMajVocabulaire : Chest passe en accès direct, le thème est créé ; relancée, rien ne bouge', cf.lignes.find(x => x[2] === 'Chest')[0] === 'REVUE' && cf.lignes.some(x => x[1] === 'Métabolisme et diabète') && ch.length === 2 && vm.runInContext('veilleMajVocabulaire()', m3.ctx).changes.length === 0, ch);
  }

  console.log('\n═══ 22/12/2026 (.3) — lettres en clair, cartes avec résumé, dernier auteur ═══');
  {
    const m = monde(() => ({ esearchresult: { count: '0', idlist: [] } }));
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const net = t => { m.ctx.__t = t; return vm.runInContext('_xNettoie(__t)', m.ctx); };
    V('lettres codées par PubMed remises en clair (hexa, décimal, double codage)', net('Ram&#xed;rez') === 'Ramírez' && net('48&#x202f;h') === '48 h' && net('Garc&#237;a') === 'García' && net('CO&amp;#x2082;') === 'CO₂', [net('Ram&#xed;rez'), net('48&#x202f;h'), net('CO&amp;#x2082;')]);
    V('…apostrophe, « < » et code aberrant : rien ne casse', net('O&#39;Brien') === "O'Brien" && net('P &lt; 0.05') === 'P < 0.05' && net('a&#x110000;b') === 'a b');
    m.ctx.__lot = [{ pmid: '1', titre: 'CO&#x2082; gap in septic shock at 48&#x202f;h' }];
    V('contrôle du titre par le tri : « CO2 » recopié pour « CO₂ » est accepté', Object.keys(vm.runInContext("_veilleTriLire_('1|CO2 gap in septic shock at|80|rea|Phrase.', __lot)", m.ctx)).length === 1);
    // déjà rangé avec les codes : lu en clair, classeur intact
    const lg = (p, t, a) => [p, '2026-12-20', t, a, 'Chest', '', 'REVUE', 70, '', 'N', 'N', new Date().toISOString().slice(0, 10), '', '', '', '', '', ''];
    const f = m.cl.getSheetByName('VEILLE'); f.lignes.push(lg('77', 'Kidney status at 48&#x202f;h', 'Ram&#xed;rez J'));
    const g = vm.runInContext('getVeille()', m.ctx).items.find(x => x.pmid === '77');
    V('article déjà enregistré : affiché en clair, case du classeur inchangée', /^Kidney status at 48\sh$/.test(g.titre) && g.auteurs === 'Ramírez J' && f.lignes.some(l => l[2] === 'Kidney status at 48&#x202f;h'), g);
    m.cl.ajouter('VEILLE_ARCHIVE', [f.lignes[0].slice(), lg('78', 'Old trial', 'Ram&#xed;rez J')]);
    const ar = vm.runInContext('chercherVeilleArchive("ramirez")', m.ctx);
    V('recherche dans l\'archive : « ramirez » trouve « Ram&#xed;rez », affiché en clair', ar.total === 1 && ar.items[0].auteurs === 'Ramírez J', ar);
    // les 3 cartes
    m.ctx.__l = ['a', '', 'b', 'c', 'd'].map((r, i) => ({ pmid: 'p' + i, titre: 'Titre ' + i, revue: 'R', score: 90 - i, resume: r && 'Résumé ' + r + '.', raison: 'Phrase ' + i + '.', motif: '' }));
    const ord = () => vm.runInContext('_veilleOrdreMail_(__l)', m.ctx).map(x => x.pmid).join();
    V('un article sans résumé laisse sa carte au suivant et ouvre « À lire aussi »', ord() === 'p0,p2,p3,p1,p4', ord());
    const h = vm.runInContext('_veilleSectionMail_("Réanimation", __l, "#000")', m.ctx), tx = vm.runInContext('_veilleTexteMail_({ rea: __l, anesth: [] })', m.ctx);
    V('…dans le mail et dans sa version texte', h.indexOf('Titre 1') > h.indexOf('À lire aussi') && h.indexOf('Titre 3') < h.indexOf('À lire aussi') && h.indexOf('Phrase 1.') !== -1 && tx.indexOf('Titre 1') > tx.indexOf('Titre 3'));
    m.ctx.__l = m.ctx.__l.map(x => Object.assign({}, x, { resume: '' }));
    V('…aucun résumé (panne) : ordre des notes, aucun article perdu', ord() === 'p0,p1,p2,p3,p4', ord());
    // les auteurs, sur du vrai XML
    const aut = x => { m.ctx.__x = '<PubmedArticle><PMID>5</PMID><Article><ArticleTitle>T</ArticleTitle><AuthorList>' + x + '</AuthorList></Article></PubmedArticle>'; return vm.runInContext('(function () { const f = _veilleFichesEfetch(__x)["5"]; return _veilleAuteursCourts(f.auteurs, f.groupes); })()', m.ctx); };
    const P = (n, i) => '<Author><LastName>' + n + '</LastName><Initials>' + i + '</Initials></Author>', G = n => '<Author><CollectiveName>' + n + '</CollectiveName></Author>';
    V('dernier auteur : la dernière personne, pas le groupe de travail', aut(P('Sanchez', 'O') + P('Durand', 'A') + P('Meyer', 'G') + G('PEITHO-3 Investigators')) === 'Sanchez O, Meyer G et al.', aut(P('Sanchez', 'O') + P('Durand', 'A') + P('Meyer', 'G') + G('PEITHO-3 Investigators')));
    V('…sans groupe, ou signé seulement par des groupes : inchangé', aut(P('A', 'A') + P('B', 'B') + P('C', 'C')) === 'A A, C C et al.' && aut(G('G1') + G('G2') + G('G3')) === 'G1, G3 et al.');
  }

  console.log('\n═══ Archive de la veille dans le classeur d\'archive (09/12/2026) ═══');
  {
    /* La clôture d'année retire l'onglet VEILLE_ARCHIVE du classeur principal. Dès lors le
       rangement, la collecte et la recherche travaillent dans le classeur d'archive. */
    const jour = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    const ENT = ['PMID', 'DATE_PUB', 'TITRE', 'AUTEURS', 'REVUE', 'DOI', 'SOURCE', 'SCORE', 'RESUME', 'LU', 'STAR', 'AJOUTE_LE', 'PUBTYPE', 'THEMES', 'MOTIF'];
    const ligne = (pmid, pub, ajoute, titre) => [pmid, new Date(pub + 'T00:00:00'), titre, 'Dupont A', 'Anesthesiology', '', 'REVUE', 70, '', 'N', 'N', new Date(ajoute + 'T00:00:00'), '', 'Hémodynamique', 'revue spécialisée'];
    const monter = (opts) => {
      opts = opts || {};
      const m = monde(() => ({ esearchresult: { count: '0', idlist: [] } }));
      vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
      const v = m.cl.getSheetByName('VEILLE'); v.lignes[0] = ENT.slice();
      v.lignes.push(ligne('801', jour(180), jour(60), 'Vasopressin in septic shock'), ligne('802', jour(20), jour(20), 'Article récent'));
      const A = new Classeur(); let ouvertures = 0;
      if (opts.archiveGarnie) A.ajouter('VEILLE_ARCHIVE', [ENT.slice(), ligne('790', jour(300), jour(200), 'Vasopressin analogues, ancien')]);
      m.ctx.SpreadsheetApp.openById = id => { ouvertures++; if (opts.archiveKO) throw new Error('accès refusé (simulation)'); if (id !== 'id-archive') throw new Error('id inconnu'); return A; };
      if (!opts.sansId) m.ctx.ARCHIVE_SS_ID = 'id-archive';
      return { m, A, ouvertures: () => ouvertures };
    };
    const pm = (cl) => (cl.getSheetByName('VEILLE_ARCHIVE') ? cl.getSheetByName('VEILLE_ARCHIVE').lignes.slice(1).map(l => String(l[0])) : null);
    // 1. Onglet encore au classeur principal (avant la clôture) : rien ne change
    {
      const w = monter({ archiveGarnie: true });
      w.m.cl.ajouter('VEILLE_ARCHIVE', [ENT.slice()]);
      const r = vm.runInContext('veilleArchiver()', w.m.ctx);
      V('avant la clôture (onglet au classeur principal) : l\'ancien article y est rangé, comme avant', r.archives === 1 && pm(w.m.cl).join() === '801' && pm(w.A).join() === '790', [pm(w.m.cl), pm(w.A)]);
      V('…et le classeur d\'archive n\'est même pas ouvert', w.ouvertures() === 0, w.ouvertures());
    }
    // 2. Onglet retiré par la clôture : tout passe par le classeur d'archive
    {
      const w = monter({ archiveGarnie: true });
      const r = vm.runInContext('veilleArchiver()', w.m.ctx);
      V('après la clôture : l\'ancien article part dans le classeur d\'archive, à la suite', r.archives === 1 && pm(w.A).join() === '790,801', pm(w.A));
      V('…aucun onglet VEILLE_ARCHIVE ne renaît au classeur principal', !w.m.cl.getSheetByName('VEILLE_ARCHIVE'));
      V('…l\'article récent reste à l\'écran', w.m.cl.getSheetByName('VEILLE').lignes.slice(1).map(l => String(l[0] || '')).filter(Boolean).join() === '802');
      const c = vm.runInContext('chercherVeilleArchive("vasopressin")', w.m.ctx);
      V('la recherche du portail lit le classeur d\'archive (2 articles trouvés)', c.success === true && c.total === 2 && c.items.map(i => i.pmid).sort().join() === '790,801', c);
      const connus = vm.runInContext('_veillePmidArchives_()', w.m.ctx);
      V('la collecte connaît les articles archivés là-bas (ils ne reviennent pas)', connus['790'] === true && connus['801'] === true, connus);
      V('relancé : rien n\'est doublé', vm.runInContext('veilleArchiver()', w.m.ctx).archives === 0 && pm(w.A).join() === '790,801', pm(w.A));
    }
    // 3. Classeur d'archive vierge : l'onglet y est créé avec son en-tête
    {
      const w = monter();
      vm.runInContext('veilleArchiver()', w.m.ctx);
      V('classeur d\'archive sans onglet : il y est créé, en-tête compris', !!w.A.getSheetByName('VEILLE_ARCHIVE') && w.A.getSheetByName('VEILLE_ARCHIVE').lignes[0][0] === 'PMID' && pm(w.A).join() === '801' && !w.m.cl.getSheetByName('VEILLE_ARCHIVE'), pm(w.A));
    }
    // 4. Classeur d'archive inaccessible, ou identifiant absent : repli sur le classeur principal, rien n'est perdu
    {
      const w = monter({ archiveKO: true });
      const r = vm.runInContext('veilleArchiver()', w.m.ctx);
      V('classeur d\'archive inaccessible : l\'article est rangé au classeur principal, pas d\'erreur, rien de perdu', r.success === true && r.archives === 1 && pm(w.m.cl).join() === '801', [r, pm(w.m.cl)]);
      const c = vm.runInContext('chercherVeilleArchive("vasopressin")', w.m.ctx);
      V('…et la recherche répond quand même', c.success === true && c.total === 1, c);
      const w2 = monter({ sansId: true });
      vm.runInContext('veilleArchiver()', w2.m.ctx);
      V('sans identifiant du classeur d\'archive : comme avant, au classeur principal', pm(w2.m.cl).join() === '801' && w2.ouvertures() === 0, pm(w2.m.cl));
    }
    // 5. Contre-preuve : l'ancien fichier (ce0b1cd) recréait l'onglet au classeur principal
    {
      let src = '';
      try { src = require('child_process').execSync('git show ce0b1cd:gas/veille.gs', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) {}
      V('historique : la veille d\'avant le lot du 09/12 est lisible', !!src);
      if (src) {
        const w = monter({ archiveGarnie: true });
        vm.runInContext(['_veillePmidArchives_', 'veilleArchiver', 'chercherVeilleArchive'].map(n => {
          const f = require('path').join(require('os').tmpdir(), 'veille_' + process.pid + '.gs'); fs.writeFileSync(f, src);
          const x = require('./stubs').extraireFonction(f, n); try { fs.unlinkSync(f); } catch (e) {} return x; }).join('\n'), w.m.ctx);
        vm.runInContext('veilleArchiver()', w.m.ctx);
        V('ANCIENNE veille : l\'onglet renaissait au classeur principal et l\'archive n\'était pas lue — le test sait le voir',
          !!w.m.cl.getSheetByName('VEILLE_ARCHIVE') && pm(w.A).join() === '790' && vm.runInContext('chercherVeilleArchive("vasopressin")', w.m.ctx).total === 1, [pm(w.m.cl), pm(w.A)]);
      }
    }
  }

console.log(`\n${ok} OK · ${ko} en échec`);
  process.exit(ko ? 1 : 0);
})();  console.log('\n═══ Passe 4 : le résumé en deux lignes (15/09/2026) ═══');
  {
    const fabrique = id => ({
      '901': { titre: 'Trial A', resume: 'Population 1200 patients. Mortality unchanged.', pubtypes: ['Randomized Controlled Trial'], date: '2026-09-15', revue: 'Anesthesiology' },
      '902': { titre: 'Trial B', resume: 'Cohort of 300.', pubtypes: ['Observational Study'], date: '2026-09-14', revue: 'Anesthesiology' },
      '903': { titre: 'Letter about C', pubtypes: ['Letter'], date: '2026-09-13', revue: 'Anesthesiology' },
    }[id] || {});
    const plan = (endpoint, params) => endpoint === 'esearch.fcgi'
      ? ((params.get('term') || '').indexOf('"N Engl J Med"[Journal]') !== -1 ? { esearchresult: { count: '0', idlist: [] } } : { esearchresult: { count: '3', idlist: ['901', '902', '903'] } })
      : efetchXml(params, fabrique);
    monde.jetonIA = undefined;
    monde.ia = body => /Letter about C/.test(body.messages[0].content) ? { code: 200, texte: 'SANS_RESUME' } : { code: 200, texte: 'Voici le résumé : Chez 1 200 patients, la mortalité est inchangée. Le critère secondaire baisse.' };
    const m = monde(plan);
    vm.runInContext('getOrCreateVeilleTabs()', m.ctx);
    const r = vm.runInContext('runVeille()', m.ctx);
    const f = m.cl.getSheetByName('VEILLE'); const par = {}; f.lignes.slice(1).forEach(l => { par[String(l[0])] = l; });
    V('les articles du passage reçoivent un résumé, du mieux noté au moins bien noté', m.appelsIA.length === 3 && /Trial A/.test(m.appelsIA[0].messages[0].content), { appels: m.appelsIA.length, journal: m.journal.filter(l => /sum|Anthropic|token|efetch/i.test(l)), retour: r });
    V('la consigne impose deux phrases, du factuel, et rien qui ne soit dans le texte', /DEUX phrases/.test(m.appelsIA[0].system) && /aucun chiffre absent du texte/.test(m.appelsIA[0].system) && /SANS_RESUME/.test(m.appelsIA[0].system));
    V('ce qui part à l\'API : titre + résumé PubMed, rien d\'autre', m.appelsIA.every(a => a.messages.length === 1 && !/MAR|CODE|CONFIG/.test(a.messages[0].content)));
    V('le préambule « Voici le résumé : » est retiré', par['901'][8] === 'Chez 1 200 patients, la mortalité est inchangée. Le critère secondaire baisse.', par['901'][8]);
    V('une lettre est marquée SANS_RESUME dans la feuille…', par['903'][8] === 'SANS_RESUME');
    const g = vm.runInContext('getVeille()', m.ctx);
    V('…et l\'écran ne montre rien pour elle, le résumé pour les autres', g.items.find(i => i.pmid === '903').resume === '' && /Chez 1 200/.test(g.items.find(i => i.pmid === '901').resume));
    V('le bilan LOGS compte les résumés', m.logs.some(l => /2 résumés/.test(l)) && r.resumes === 2, m.logs);
    // second passage : rien de nouveau → aucun appel IA (un résumé est définitif)
    m.appelsIA.length = 0; vm.runInContext('runVeille()', m.ctx);
    V('au passage suivant, aucun article ne repasse à l\'API (résumé définitif, SANS_RESUME compris)', m.appelsIA.length === 0, m.appelsIA.length);
    /* (20/09/2026) Un résumé long n'est plus coupé à 420 caractères (le bicarbonate finissait par « ;… ») */
    monde.ia = () => ({ code: 200, texte: 'X'.repeat(300) + ' fin de première phrase. ' + 'Y'.repeat(300) + ' fin.' });
    const mL = monde(plan); vm.runInContext('getOrCreateVeilleTabs()', mL.ctx); vm.runInContext('runVeille()', mL.ctx);
    const long = mL.cl.getSheetByName('VEILLE').lignes.slice(1).map(l => String(l[8] || '')).find(v => v.length > 500) || '';
    V('un résumé long est gardé entier, jamais amputé d\'un « … »', long.length > 600 && !/…$/.test(long), long.length);
    monde.ia = null;
    /* (20/09/2026) Une recommandation / revue reçoit une consigne adaptée (question + messages
       pratiques), pas celle des études chiffrées ; SANS_RESUME ne vise plus que lettre, éditorial,
       erratum, protocole. */
    const fabriqueReco = id => ({ '911': { titre: 'Peri-operative management of day surgery: a consensus statement', resume: 'Guidance on selection, fasting and discharge.', pubtypes: ['Journal Article', 'Consensus Development Conference'], date: '2026-09-15', revue: 'Anaesthesia' },
                                  '912': { titre: 'Individualising glucose control in ICU: evidence and practice', resume: 'Narrative review.', pubtypes: ['Review'], date: '2026-09-14', revue: 'Anaesthesia' } }[id] || {});
    const planReco = (endpoint, params) => endpoint === 'esearch.fcgi'
      ? ((params.get('term') || '').indexOf('"N Engl J Med"[Journal]') !== -1 ? { esearchresult: { count: '0', idlist: [] } } : { esearchresult: { count: '2', idlist: ['911', '912'] } })
      : efetchXml(params, fabriqueReco);
    monde.ia = () => ({ code: 200, texte: 'Le texte traite de la chirurgie ambulatoire. Messages : sélection, jeûne, sortie.' });
    const mR = monde(planReco); vm.runInContext('getOrCreateVeilleTabs()', mR.ctx); vm.runInContext('runVeille()', mR.ctx);
    V('un consensus et une revue reçoivent la consigne « question + messages pratiques »', mR.appelsIA.length === 2 && mR.appelsIA.every(a => /messages pratiques principaux/.test(a.system) && !/critère principal/.test(a.system)), mR.appelsIA.map(a => a.system.slice(0, 40)));
    V('…et un essai garde la consigne chiffrée (critère principal, chiffres du texte)', /VEILLE_RESUME_CONSIGNE =[\s\S]{0,400}critère principal/.test(fs.readFileSync(require('path').join(__dirname, '..', 'gas', 'veille.gs'), 'utf8')));
    const src = fs.readFileSync(require('path').join(__dirname, '..', 'gas', 'veille.gs'), 'utf8');
    V('veilleRepasserRefuses efface les SANS_RESUME et les résumés coupés des 7 jours puis résume', /function veilleRepasserRefuses\(\)/.test(src) && /v === 'SANS_RESUME' \|\| \/…\$\/\.test\(v\)\)\) \{ f\.getRange\(r \+ 1, iRes \+ 1\)\.setValue\(''\)/.test(src));
    V('l\'accueil trie par pertinence d\'emblée', /let V_SORT   = 'relevance'/.test(fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8')) && /<option value="relevance" selected>/.test(fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8')));
    // panne de l'API : la case reste vide, le passage réussit
    monde.ia = () => ({ code: 529, texte: '' });
    const m2 = monde(plan); vm.runInContext('getOrCreateVeilleTabs()', m2.ctx);
    const r2 = vm.runInContext('runVeille()', m2.ctx);
    const f2 = m2.cl.getSheetByName('VEILLE');
    V('API en panne : le passage réussit quand même, aucun résumé écrit, cases vides (on réessaiera lundi)', r2.success === true && r2.resumes === 0 && f2.lignes.slice(1).every(l => !l[8]) && m2.battements.length === 1);
    // sans clé : rien ne part
    monde.ia = null; monde.jetonIA = '';
    const m3 = monde(plan); vm.runInContext('getOrCreateVeilleTabs()', m3.ctx); vm.runInContext('runVeille()', m3.ctx);
    V('sans ANTHROPIC_TOKEN : aucun appel, le passage réussit', m3.appelsIA.length === 0 && m3.battements.length === 1);
    monde.jetonIA = undefined; monde.ia = null;
    const page = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
    V('l\'accueil : bloc « Cette semaine » (résumés des 7 jours) et encadré « En deux lignes »', /function _vSemaine\(\)/.test(page) && /Cette semaine/.test(page) && /En deux lignes/.test(page) && /_semaine\+/.test(page));
  }


