/* ═══ BANC — PATIENTS LIB HORS SECTEUR SIGNALÉS AU COMITÉ (30/12/2026) ═══
   Demande du responsable : un volant, ou un MAR affecté à un autre secteur, signale un patient lib vu
   en consultation ; le comité le voit en plaçant ce jour-là.
   Ce qui ne doit JAMAIS arriver : un MAR qui touche au signalement d'un autre ; un nom de patient ; un
   signalement qui place quelqu'un ; une étiquette LIB dans les cases (confusion avec la vacation lib
   d'endo, refusée par le responsable) ; un signalement de décembre pour janvier envoyé sur la mauvaise année.
   1. Serveur (vrai code, classeur simulé)  2. Page du MAR  3. Page du comité (vraies pages, navigateur simulé). */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ouvre = n => { const d = new Date(); d.setHours(12, 0, 0, 0); while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n--; } return iso(d); };   // n-ième jour ouvré à venir
const samedi = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 1); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); return iso(d); })();
const J1 = ouvre(5), J2 = ouvre(6), JABS = ouvre(7);

/* ══ 1. SERVEUR ══ */
function serveur() {
  const cl = new Classeur();
  cl.ajouter('CONFIG', [['PARAMETRE', 'VALEUR'], ['TUILES_PRIVEES', '']]);
  let u = 0;
  const ctx = vm.createContext({ console, JSON, Date, Number, String, Object, Array, Set, Math, Error, isNaN, RegExp,
    SpreadsheetApp: { getActiveSpreadsheet: () => cl, flush() {} },
    ContentService: { createTextOutput: t => ({ setMimeType() { return this; }, getContent: () => t }), MimeType: { JSON: 'json' } },
    Utilities: { getUuid: () => 'u' + (++u) }, _aDroitTuile_: () => false,
    anneePlanning: d => (d < '2027-01-04' ? 2026 : Number(d.slice(0, 4))) });
  const src = lire('gas/indisponibilites.gs');
  for (const c of ['LIBHS_ONGLET', 'LIBHS_ENTETE', 'LIBHS_SECTEURS', 'LIBHS_MAX_JOURS']) vm.runInContext(src.match(new RegExp('const ' + c + ' = [^;]+;'))[0], ctx);
  for (const [f, n] of [['Indispos', '_deny'], ['Indispos', '_error'], ['indisponibilites', '_patlibJour_'], ['indisponibilites', '_patlibDroit_'], ['indisponibilites', '_libhsLire_'],
    ['indisponibilites', '_libhsMiens_'], ['indisponibilites', '_libhsItems_'], ['indisponibilites', '_act_libHorsSecteur'], ['indisponibilites', '_libhsPlaces_'], ['indisponibilites', '_libhsMonSecteur_'], ['miroir', '_miroirConstruireLiberal_'], ['miroir', '_miroirAnneeDuPayload_']])
    vm.runInContext(extraireFonction('../gas/' + f + '.gs', n), ctx);
  const appel = (id, p, o) => JSON.parse(ctx._act_libHorsSecteur({ payload: p, user: Object.assign({ id, role: 'mar', liberal: true }, o) }).getContent());
  return { cl, ctx, appel, f: () => cl.getSheetByName('LIB_HORS_SECTEUR') };
}
console.log('\n═══ 1. Serveur ═══');
{
  const { cl, ctx, appel, f } = serveur(), A = o => Object.assign({ op: 'ajouter', date: J1, per: 'am', secteur: 'ORL', nb: 1 }, o);
  V('hors groupement libéral : refusé', appel('GOLF', A(), { liberal: false }).error === 'Accès refusé');
  V('code du comité : refusé', appel('X', A(), { role: 'admin' }).error === 'Accès refusé');
  V('… et rien n\'est créé dans le classeur', !f());
  [['week-end', { date: samedi }, /week-end/], ['date passée', { date: '2026-01-05' }, /passée/], ['date trop lointaine', { date: '2099-01-05' }, /lointaine/], ['date inventée', { date: '2027-02-31' }, /illisible/],
    ['réanimation', { secteur: 'REA' }, /Secteur/], ['maternité', { secteur: 'MAT' }, /Secteur/], ['interventionnel sans dire cardio ou radio', { secteur: 'INTER' }, /Secteur/], ['texte à la place du secteur', { secteur: '<b>' }, /Secteur/], ['nombre nul', { nb: 0 }, /Nombre/], ['nombre 10', { nb: 10 }, /Nombre/]]
    .forEach(([t, o, re]) => { const r = appel('ALPHA', A(o)); V('refusé : ' + t, !r.success && re.test(r.error), r); });
  V('… toujours rien de créé', !f());
  let r = appel('ALPHA', A({ mar: 'BRAVO', nom: 'Dupont' }));
  V('signalé : accepté, la réponse est sa liste', r.success && r.horsSecteur.length === 1 && r.horsSecteur[0].date === J1 && r.horsSecteur[0].secteur === 'ORL', r);
  V('onglet créé avec son en-tête ; le MAR est celui du code ; aucun nom recopié', f().lignes[0][0] === 'ID' && f().lignes[1][1] === 'ALPHA' && f().lignes[1].length === 7 && !JSON.stringify(f().lignes).includes('Dupont'));
  V('le même deux fois (double toucher) : refusé', /Déjà signalé/.test(appel('ALPHA', A()).error) && f().lignes.length === 2);
  V('même jour, autre secteur : accepté', appel('ALPHA', A({ secteur: 'VIS', per: 'zzz', nb: 2 })).horsSecteur.length === 2);
  V('demi-journée inconnue : notée vide', f().lignes[2][3] === '');
  const id = r.horsSecteur[0].id;
  { const c = serveur(); V('cardio et radio interventionnelles : deux secteurs distincts, même jour accepté', c.appel('ALPHA', A({ secteur: 'CI' })).success && c.appel('ALPHA', A({ secteur: 'RI' })).horsSecteur.map(x => x.secteur).join() === 'CI,RI'); }
  V('un autre MAR ne voit rien, ne modifie rien, ne supprime rien', ctx._libhsMiens_('BRAVO').length === 0 && !appel('BRAVO', A({ op: 'modifier', id })).success && !appel('BRAVO', { op: 'supprimer', id }).success && f().lignes.length === 3);
  r = appel('ALPHA', A({ op: 'modifier', id, date: J2, nb: 3 }));
  V('modifier : même ligne, nouvelle date et nombre', r.success && f().lignes.length === 3 && r.horsSecteur.some(x => x.id === id && x.date === J2 && x.nb === 3), r);
  V('modifier vers une ligne déjà signalée : refusé', !appel('ALPHA', A({ op: 'modifier', id, date: J1, secteur: 'VIS', per: '' })).success);
  V('modifier sans rien changer : accepté', appel('ALPHA', A({ op: 'modifier', id, date: J2, nb: 3 })).success);
  V('opération inconnue : refusée', !appel('ALPHA', { op: 'vider' }).success);

  const an = ctx.anneePlanning(J2);
  let vol = ctx._miroirConstruireLiberal_(an);
  V('volet du comité : servi même sans onglet LIBERAL de l\'année', vol.success && JSON.stringify(vol.jours[J2]) === JSON.stringify([{ marId: 'ALPHA', secteur: 'ORL', chirurgie: '', nb: 3, per: 'am' }]), vol);
  cl.ajouter('LIBERAL_' + an, [['ID', 'DATE_CONSULT', 'DATE_BLOC', 'MAR_ID', 'SECTEUR', 'CHIRURGIE'], ['J-1', J1, J2, 'BRAVO', 'END', 'Coloscopie']]);
  vol = ctx._miroirConstruireLiberal_(an);
  V('… avec les déclarations de la page de cotation', vol.jours[J2].length === 2 && vol.jours[J2][1].chirurgie === 'Coloscopie', vol.jours[J2]);
  V('une autre année ne les porte pas', !Object.keys(ctx._miroirConstruireLiberal_(an + 5).jours).length);
  V('signalé en décembre pour janvier : la copie de l\'année du jour opératoire est rafraîchie', ctx._miroirAnneeDuPayload_({ action: 'libHorsSecteur', date: '2027-01-14' }) === 2027 && ctx._miroirAnneeDuPayload_({ action: 'libHorsSecteur', date: '2026-12-31' }) === 2026);
  V('supprimer : la ligne part, l\'autre reste', appel('ALPHA', { op: 'supprimer', id, date: J2 }).horsSecteur.length === 1 && f().lignes.length === 2);
  f().lignes.push(['v', 'ALPHA', '2020-01-06', 'am', 'ORL', 1, '']);
  V('un jour passé n\'est plus servi au MAR', ctx._libhsMiens_('ALPHA').length === 1);

  const l3 = [{ date: J1, per: 'am', secteur: 'ORL' }, { date: J1, per: 'pm', secteur: 'ORL' }, { date: J1, per: '', secteur: 'VIS' }, { date: J2, per: '', secteur: 'ORL' }];
  ctx._libhsPlaces_(l3, 'ALPHA', [{ months: [{ days: [{ date: J1 }], doctors: [{ id: 'BRAVO', days: [{ morning: 'ORT' }] }, { id: 'ALPHA', days: [{ morning: 'ORL+CS-ORL', afternoon: 'VIS' }] }] }] }]);
  V('déjà placé : lu dans le planning, à la bonne demi-journée', JSON.stringify(l3.map(x => !!x.place)) === '[true,false,true,false]', l3);
  cl.ajouter('AFFECTATIONS_2027', [['MÉDECIN', 'JAN 2027', 'FEV 2027'], ['BRAVO', 'VIS', 'VIS'], ['ALPHA', 'orl', 'VOLANT']]);
  const ms = ctx._libhsMonSecteur_('ALPHA', ['2027', '2031']);
  V('son secteur, mois par mois ; année sans onglet ignorée', ms['2027-01'] === 'ORL' && ms['2027-02'] === 'VOLANT' && !ms['2031-01'], ms);
  const src2 = lire('gas/indisponibilites.gs'), bl = src2.slice(src2.indexOf('let horsSecteur = []'), src2.indexOf('confort : jamais bloquant */ }'));
  V('la page ne relit aucun fichier de plus pour ça (ouverture pas ralentie)', bl.length > 100 && !/readPlanningFromDrive|_cpaPlacements_/.test(bl));

  // listLiberalJour (chargement à la demande) : mêmes données
  Object.assign(ctx, { _isoDate: v => ctx._patlibJour_(v), _libYearOf: d => Number(d.slice(0, 4)), _libSheetName: y => 'LIBERAL_' + y, _ssWithSheet: n => (cl.getSheetByName(n) ? cl : null) });
  vm.runInContext(extraireFonction('../gas/portail.gs', 'listLiberalJour'), ctx);
  const lj = ctx.listLiberalJour({ date: J1 }, { role: 'admin' });
  V('chargement à la demande : le signalement y est aussi', lj.success && lj.items.length === 1 && lj.items[0].nb === 2 && lj.items[0].secteur === 'VIS', lj);
  V('… refusé à un MAR', !ctx.listLiberalJour({ date: J1 }, { role: 'mar', id: 'ALPHA' }).success);

  const ind = lire('gas/Indispos.gs'), g = lire('gas/gardes.gs'), se = lire('gas/setup_annee.gs');
  V('écriture sous verrou, tracée, rangée et archivée à la clôture d\'après le jour opératoire', /'libHorsSecteur',  /.test(ind) && /libHorsSecteur: 'patient lib hors secteur/.test(g) && /'FORMATIONS_GARDE', 'LIB_HORS_SECTEUR'\]/.test(se) && /onglet: 'LIB_HORS_SECTEUR', part: \(r, c\) => \{ const d = jour\(r\[c\.DATE\]\)/.test(se));
  V('la semaine du panneau les porte aussi', /_libhsItems_\(function \(d\) \{ return liberal\.hasOwnProperty\(d\); \}\)/.test(g));
}

(async () => {
  /* ══ 2. PAGE DU MAR ══ */
  console.log('\n═══ 2. Mes consultations ═══');
  const erreurs = [];
  async function page(opt) {
    opt = opt || {}; const envois = []; let hs = opt.hs || [];
    const vc = new VirtualConsole(); vc.on('jsdomError', e => erreurs.push(String(e.message).split('\n')[0]));
    const secteurs = {}; [J1, J2, JABS].forEach(d => { secteurs[d.slice(0, 7)] = opt.secteur || 'VOLANT'; });
    const dom = new JSDOM(lire('absences.html'), { runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, url: 'https://planningmedic.github.io/absences.html',
      beforeParse(w) {
        w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} }); w.sessionStorage.setItem('pmViewCode', 'C');
        w.fetch = async (url, o) => { const p = JSON.parse(o.body); envois.push(p);
          if (p.action === 'getConsultAbsences') { const d = { success: true, role: 'mar', moi: 'ALPHA', motifs: true, patlib: opt.patlib !== false, noms: { ALPHA: 'Dr Alpha' }, groupement: { ALPHA: true }, consultations: [], absences: { ALPHA: [{ d: JABS, c: 'V' }] }, patients: [], monSecteur: secteurs };
            if (!opt.ancien) d.horsSecteur = hs; return { ok: true, status: 200, json: async () => d }; }
          if (opt.refus) return { ok: true, status: 200, json: async () => ({ success: false, error: 'Signalement introuvable.' }) };
          if (p.op === 'ajouter') hs = hs.concat([{ id: 'n1', date: p.date, per: p.per, secteur: p.secteur, nb: p.nb }]);
          if (p.op === 'modifier') hs = hs.map(x => x.id === p.id ? { id: x.id, date: p.date, per: p.per, secteur: p.secteur, nb: p.nb } : x);
          if (p.op === 'supprimer') hs = hs.filter(x => x.id !== p.id);
          return { ok: true, status: 200, json: async () => ({ success: true, horsSecteur: hs.map(x => ({ id: x.id, date: x.date, per: x.per, secteur: x.secteur, nb: x.nb })) }) }; };
        w.eval(lire('partage/session.js'));
      } });
    await dodo(350);
    const w = dom.window, q = s => w.document.querySelector(s), t = s => { const e = q(s); if (e) e.click(); return !!e; };
    const date = v => { const i = q('#lhDate'); i.value = v; i.dispatchEvent(new w.Event('change', { bubbles: true })); return i; };
    return { w, q, t, date, envois, zone: () => q('#zone').textContent };
  }
  let P = await page();
  V('un volant sans aucune consultation à son nom peut signaler', /Patients lib hors secteur/.test(P.zone()) && P.t('[data-lh="ouvrir"]') && P.q('#mcFeuille').classList.contains('open'));
  V('rien de rempli : bouton fermé', P.q('#lhGo').disabled);
  P.date(JABS); V('absent ce jour-là : refusé, avec la raison', /en vacances/.test(P.q('#lhV').textContent) && P.q('#lhGo').disabled, P.q('#lhV').textContent);
  P.date(samedi); V('week-end : refusé', /week-end/.test(P.q('#lhV').textContent) && P.q('#lhGo').disabled);
  const champ = P.date(J1); V('changer la date ne redessine pas le champ (calendrier de l\'iPhone)', P.q('#lhDate') === champ);
  V('sans secteur : bouton toujours fermé', P.q('#lhGo').disabled);
  P.t('[data-lh="secteur"][data-v="ORL"]'); P.t('[data-lh="nb"][data-v="1"]'); P.t('[data-lh="per"][data-v="am"]');
  V('la date et les choix tiennent', P.q('#lhDate').value === J1 && P.q('.lh-b.on').textContent === 'ORL' && /✓ Vous êtes là/.test(P.q('#lhV').textContent) && !P.q('#lhGo').disabled);
  P.t('#lhGo'); await dodo(60);
  const env = P.envois[P.envois.length - 1];
  V('envoyé : jour, secteur, demi-journée, nombre, rien d\'autre', env.op === 'ajouter' && env.date === J1 && env.secteur === 'ORL' && env.per === 'am' && env.nb === 2 && Object.keys(env).sort().join() === 'action,code,date,id,nb,op,per,secteur', env);
  V('la ligne apparaît, « signalé », feuille refermée', /ORL2 patients · matinsignalé/.test(P.zone()) && !P.q('#mcFeuille').classList.contains('open'), P.zone());
  P.t('[data-lh="ouvrir"]:not([data-i])'); P.date(J1); P.t('[data-lh="secteur"][data-v="ORL"]'); P.t('[data-lh="per"][data-v="am"]');
  V('le même une 2e fois : refusé avant l\'envoi', /Déjà signalé/.test(P.q('#lhV').textContent) && P.q('#lhGo').disabled);
  P.w.document.dispatchEvent(new P.w.KeyboardEvent('keydown', { key: 'Escape' })); V('Échap referme', !P.q('#mcFeuille').classList.contains('open'));
  P.t('[data-i="n1"]'); P.t('[data-lh="nb"][data-v="-1"]'); P.t('#lhGo'); await dodo(60);
  V('modifier : même ligne', P.envois[P.envois.length - 1].op === 'modifier' && /ORL1 patient ·/.test(P.zone()));
  P.t('[data-i="n1"]'); let n = P.envois.length; P.t('[data-lh="suppr"]'); await dodo(30);
  V('supprimer demande confirmation', P.envois.length === n && /Confirmer/.test(P.q('.lh-del').textContent));
  P.t('[data-lh="suppr"]'); await dodo(60); V('… puis supprime', P.envois[P.envois.length - 1].op === 'supprimer' && !/signalé$/.test(P.zone()) && !P.q('[data-i="n1"]'));

  P.t('[data-lh="ouvrir"]'); P.date(J1);
  V('cinq boutons de secteur, pas de maternité ; cardio / radio pas encore demandé', !P.q('[data-v="MAT"]') && !P.q('[data-v="RI"]') && P.w.document.querySelectorAll('[data-lh="secteur"]').length === 5);
  P.t('[data-v="INTER"]'); V('Interventionnel : demande cardio ou radio, bouton fermé tant que ce n\'est pas dit', !!P.q('[data-v="CI"]') && !!P.q('[data-v="RI"]') && P.q('#lhGo').disabled);
  P.t('[data-v="RI"]'); V('Radio choisi : Interventionnel reste allumé, on peut envoyer', P.q('[data-v="INTER"]').classList.contains('on') && P.q('[data-v="RI"]').classList.contains('on') && !P.q('#lhGo').disabled);
  P.t('#lhGo'); await dodo(60); V('envoyé en radio, ligne « Radio interventionnelle »', P.envois[P.envois.length - 1].secteur === 'RI' && /Radio interventionnelle/.test(P.zone()));
  P.t('[data-i="n1"]'); V('rouvert : radio est retrouvé', P.q('[data-v="RI"]').classList.contains('on'));
  P.t('[data-lh="secteur"][data-v="ORT"]'); V('autre secteur : la question cardio / radio disparaît', !P.q('[data-v="RI"]') && !P.q('[data-v="INTER"]').classList.contains('on'));
  P = await page({ secteur: 'CI' }); P.t('[data-lh="ouvrir"]'); P.date(J1); P.t('[data-v="INTER"]'); P.t('[data-v="CI"]'); const siCardio = P.q('#lhGo').disabled; P.t('[data-v="RI"]');
  V('affecté en cardio : cardio refusé (son secteur), radio accepté', siCardio && !P.q('#lhGo').disabled);

  P = await page({ secteur: 'ORL' }); P.t('[data-lh="ouvrir"]'); P.date(J1); P.t('[data-lh="secteur"][data-v="ORL"]');
  V('son propre secteur du mois : rien à signaler', /est votre secteur/.test(P.q('#lhV').textContent) && P.q('#lhGo').disabled);
  P.t('[data-lh="secteur"][data-v="VIS"]'); V('… un autre secteur : accepté', !P.q('#lhGo').disabled);
  P = await page({ hs: [{ id: 'a', date: J1, per: '', secteur: 'ORT', nb: 1, place: true }, { id: 'b', date: JABS, per: 'am', secteur: 'VIS', nb: 1 }], refus: true });
  V('déjà placé dans ce secteur / devenu absent : dit sur la ligne', /moment non précisé✓ vous y êtes placé/.test(P.zone()) && /vous êtes absent/.test(P.zone()), P.zone());
  P.t('[data-i="a"]'); P.t('#lhGo'); await dodo(60); V('refus du serveur : dit dans la feuille, qui reste ouverte', /introuvable/.test(P.q('#mcErr').textContent) && P.q('#mcFeuille').classList.contains('open'));
  P = await page({ ancien: true }); V('serveur pas encore mis à jour : le bloc ne s\'affiche pas, la page marche', !/hors secteur/.test(P.zone()) && /Mes consultations/.test(P.zone()));
  P = await page({ patlib: false }); V('hors groupement libéral : pas de bloc', !/hors secteur/.test(P.zone()));
  V('aucune erreur JavaScript', !erreurs.length, erreurs);
  { const ab = lire('absences.html'), champs = ab.match(/<input type="date"/g) || [], cadres = ab.match(/<div class="mc-date"><input type="date"/g) || [];   // vu sur iPhone le 30/12/2026
    V('iPhone : chaque champ date est dans son cadre, sans bord ni marge à lui (il passait sous le nombre de patients)', champs.length === 2 && cadres.length === 2 && /\.mc-date\{[^}]*overflow:hidden/.test(ab) && /\.mc-date input\{[^}]*min-width:0[^}]*border:0;padding:0/.test(ab), [champs.length, cadres.length]); }

  /* ══ 3. PAGE DU COMITÉ ══ */
  console.log('\n═══ 3. Comité ═══');
  const vc = new VirtualConsole(), errA = []; vc.on('jsdomError', e => errA.push(e.message));
  const dom = new JSDOM(fs.readFileSync('../admin.html', 'utf8'), { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(win) { win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8')); }   /* (14/09/2026) le socle, comme le vrai site */,
  });
  const w = dom.window; await dodo(500); w.Element.prototype.scrollIntoView = () => {};
  const MARS = [['ALPHA', 'AL'], ['BRAVO', 'BR']], days = [];
  for (let d = 11; d <= 17; d++) days.push({ date: '2027-01-' + d, day: d, weekday: (d - 10) % 7, dow: (d - 10) % 7, isWeekend: d > 15, isFerie: false });
  const mo = { id: '2027-01', label: 'm', year: 2027, month: 1, days, weeks: [], doctors: MARS.map(([id, initials]) => ({ id, initials, days: days.map(() => ({ status: '', morning: id === 'BRAVO' ? 'VIS' : '', afternoon: id === 'BRAVO' ? 'VIS' : '', cs: '' })) })) };
  const sec = (code, label, cs, i) => ({ code, label, court: label, aff: label, icon: '', bg: null, fg: null, cs, actif: true, xlLabel: label, xlBg: 'F2F2F2', xlRows: 2, ordre: i });
  const S = { '2027-01-12': [{ marId: 'ALPHA', secteur: 'ORL', chirurgie: '', nb: 2, per: 'pm' }, { marId: 'BRAVO', secteur: 'VIS', chirurgie: 'Hernie' }, { marId: 'BRAVO', secteur: 'VIS', chirurgie: 'Hernie' }] };
  const dessiner = s => w.eval(`Object.keys(_libJourCache).forEach(k => { delete _libJourCache[k]; }); Object.assign(_libJourCache, ${JSON.stringify(s)}); renderWeek();`);
  w.eval(`DATA = ${JSON.stringify({ months: [mo] })}; ADMIN_YEAR = 2027; marsData = ${JSON.stringify(MARS.map(([id, initiales]) => ({ id, initiales, actif: true })))}; todayStr = () => '2027-01-04';
    SECTEURS_CFG = ${JSON.stringify([sec('VIS', 'Viscéral', 'CS-VIS', 1), sec('ORL', 'ORL', 'CS-ORL', 2)])}; rebuildSecteursDerivations(); CS_TYPES = []; CS_REQUIRED = {};
    toast = () => {}; api = async () => ({}); miroirRead = async () => null; flushBatch = async () => true; currentWeekIdx = 0;
    ['2027-01-12','2027-01-13'].forEach(d => { _dispoCache[d] = [{ id: 'ALPHA', init: 'AL', role: 'VOLANT', secteur: 'VOLANT' }]; });`);
  dessiner({}); const grille = () => w.document.querySelector('#planTable tbody').innerHTML, sans = grille();
  const puce = d => w.document.querySelector(`#planTable .jlib[data-lib="${d}"]`), carte = w.document.getElementById('liberalCard'), vu = () => carte.style.display === 'block';
  V('aucun signalement : aucune mention sous les dates', [...w.document.querySelectorAll('#planTable .jlib')].every(e => e.textContent === ''));
  dessiner(S);
  V('« ◆ 4 lib » sous la date, ce jour-là seulement', puce('2027-01-12').textContent === '◆ 4 lib' && puce('2027-01-13').textContent === '', puce('2027-01-12').textContent);
  V('les cases de la grille ne changent pas d\'un signe', grille() === sans);
  puce('2027-01-12').click();
  const txt = () => w.document.getElementById('libBody').textContent;
  V('un clic ouvre le volet seul : qui, secteur, nombre, moment', vu() && /ORL2 patients · après-midi/.test(txt()) && /Viscéral2 patients — Hernie/.test(txt()) && w.document.getElementById('dispoCard').style.display === 'none', txt());
  w.document.querySelector('#liberalCard .lib-x').click(); V('la croix le ferme', !vu());
  w.eval(`openSidePanel('ORL','2027-01-12','ORL','am')`); V('ouvrir une case de ce jour : le volet s\'ouvre à côté de la liste', vu() && !carte.classList.contains('dans'));
  w.eval(`openSidePanel('ORL','2027-01-13','ORL','am')`); V('ouvrir une case d\'un autre jour : il disparaît', !vu());
  w.eval(`openSidePanel('ORL','2027-01-12','ORL','am'); placeMAR('ALPHA','AL')`); V('placer referme tout ; la mention reste sous la date', !vu() && puce('2027-01-12').textContent === '◆ 4 lib');
  w.innerWidth = 390; w.eval(`openSidePanel('ORL','2027-01-12','ORL','am')`);
  V('téléphone : le volet est DANS le tiroir, au-dessus des MAR (il était caché derrière)', vu() && carte.classList.contains('dans') && carte.nextElementSibling === w.document.getElementById('pspContent'));
  w.eval(`ouvrirVoletLib('2027-01-12')`); V('… ouvert seul, il ressort du tiroir', vu() && !w.document.getElementById('dispoCard').contains(carte) && !carte.classList.contains('dans'));
  w.eval('mjJour(1)'); let mj = w.document.getElementById('mjDay').textContent;
  V('téléphone, vue Jour : « 4 patients lib signalés », à déplier', /◆ 4 patients lib signalés/.test(mj) && /ORL · 2 patients · après-midi/.test(mj));
  w.eval('mjJour(2)'); V('… rien les autres jours', !/lib signalé/.test(w.document.getElementById('mjDay').textContent));
  w.innerWidth = 1200;
  dessiner({ '2027-01-12': [{ marId: '<img src=x>', secteur: '<script>', chirurgie: '<b>x</b>', nb: 1 }] }); w.eval(`ouvrirVoletLib('2027-01-12'); mjJour(1)`);
  V('rien d\'exécutable n\'entre dans la page', !carte.querySelector('img,script,b') && !w.document.querySelector('#mjDay img, #mjDay script'));
  w.eval(`_appliquerReponsePanneau_({ success: true, jours: {}, liberal: { '2027-01-13': [{ marId: 'ALPHA', secteur: 'ORL', nb: 1 }] } }, ['2027-01-13'])`);
  V('la réponse du serveur met la mention à jour sans redessiner', puce('2027-01-13').textContent === '◆ 1 lib');
  /* (31/12/2026) DÉFAUT DE PRODUCTION — passer sur l'année suivante laissait les mentions vides jusqu'au clic sur une case. */
  { const copie = { success: true, identite: { role: 'admin' }, data: { annees: { active: 2026 }, config_admin: {}, planning_2027: { months: [mo] }, liberal_2027: { success: true, jours: S } } };
    const remettre = `Object.keys(_libJourCache).forEach(k => { delete _libJourCache[k]; }); window.__cles = []; ADMIN_CODE = 'C'; _etage2ChargerGardes_ = () => {};
      miroirRead = async c => { window.__cles.push(c); const s = ${JSON.stringify(copie)}, d = {}; c.forEach(k => { if (s.data[k]) d[k] = s.data[k]; }); return Object.assign({}, s, { data: d }); };`;
    w.eval(remettre + `renderWeek();`);
    V('contre-épreuve : avant le changement d\'année, aucune mention', puce('2027-01-12').textContent === '');
    await w.eval(`reloadForYear(2027)`); await dodo(80);
    V('changement d\'année : la mention est là d\'emblée, sans ouvrir de case', puce('2027-01-12') && puce('2027-01-12').textContent === '◆ 4 lib', w.eval('JSON.stringify(window.__cles)'));
    w.eval('mjJour(1)'); V('… et sur téléphone, en vue Jour', /◆ 4 patients lib signalés/.test(w.document.getElementById('mjDay').textContent));
    w.eval(remettre + `ADMIN_YEAR = 2027; DATA = null;`); await w.eval(`loadPlanningData()`); await dodo(80);
    V('rechargement du planning : mention là aussi', puce('2027-01-12') && puce('2027-01-12').textContent === '◆ 4 lib');
    /* du 1er janvier à la clôture : l'année civile a tourné, l'année active est encore la précédente */
    w.eval(remettre.replace('active":2026', 'active":2025').replace('planning_2027":', 'planning_2025":').replace('liberal_2027":', 'liberal_2025":'));
    await w.eval(`miroirBootAdmin(null, 'C')`);
    V('ouverture quand l\'année active n\'est pas l\'année civile : signalements de l\'année active lus', w.eval(`_nbLib('2027-01-12')`) === 4, w.eval('JSON.stringify(window.__cles)')); }
  V('aucune erreur JavaScript', !errA.length, errA.slice(0, 2));

  console.log('\n═══ 4. Guides ═══');
  const gm = lire('docs/guide-mar.html'), gc = lire('docs/guide-comite.html');
  V('guide MAR : le geste et ses deux refus', /Signaler un patient lib/.test(gm) && /le portail refuse le signalement/.test(gm));
  V('guide du comité : le volet et la mention sous la date', /Patients lib signalés/.test(gc) && /◆ 2 lib/.test(gc));
  console.log(`\n  ${ok} ✓  ${ko} ✗`); process.exit(ko ? 1 : 0);
})();
