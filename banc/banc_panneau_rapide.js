/* ═══ BANC — LE PANNEAU DES DISPONIBLES RESTE INSTANTANÉ EN SÉANCE ═══
   Défaut signalé le 01/11/2026 : « le panneau latéral met parfois du temps à
   s'ouvrir ». Mesuré dans la vraie page (Google ralenti à 3 s) : 0,08 s au
   premier clic, puis 4,6 s et 3,0 s sur les jours suivants, dès qu'un
   placement avait été enregistré.

   Cause : le calcul local du panneau (_dispoLocale) se coupait pendant 90 s
   après TOUTE écriture planning — placements compris. Or le panneau ne lit que
   les statuts (GARDES), les affectations du mois et MEDECINS : un placement ne
   change aucun de ces trois éléments. En séance, chaque nouveau jour ouvert
   partait donc chez Google.

   Correctif : garde propre au panneau (_tsEcritureDispo), armée seulement par
   une écriture qui change les disponibles (statut, échange, affectations,
   absence longue, temps partiel, fiche MAR, génération, archivage).

   (01/11/2026, second temps) Les statuts du calcul local n'étaient chargés qu'à
   l'ouverture : 90 s après une pose de statut, le panneau repartait des
   statuts d'avant. Ils sont désormais recopiés à chaque pose, et relus sur la
   copie rapide après les autres écritures qui les changent.

   CONTRE-ÉPREUVE : la version v1.54.3 d'admin.html (commit 27233d4) est rejouée ; elle
   doit couper le calcul local après un placement. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const RACINE = path.join(__dirname, '..');

async function monter(html, session) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', virtualConsole: new VirtualConsole(),
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true,
    beforeParse(win) {
      Object.keys(session || {}).forEach(k => win.sessionStorage.setItem(k, session[k]));   // (08/12/2026) l'onglet avant rechargement
      win.eval(fs.readFileSync(path.join(RACINE, 'partage', 'portail.js'), 'utf8'));
      win.eval(fs.readFileSync(path.join(RACINE, 'partage', 'rendu_equite.js'), 'utf8'));
    },
  });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = function () {};
  w.eval(fs.readFileSync(path.join(RACINE, 'partage', 'dispo_jour.js'), 'utf8'));
  await dodo(300);
  // Tout appel réseau est compté ; le journal et Google répondent « accepté ».
  w.__appels = [];
  w.fetch = async (url, opt) => {
    let action = '?';
    try { const b = String((opt && opt.body) || ''); const j = JSON.parse(new URLSearchParams(b).get('payload') || b); action = j.action || (j.intention && 'journal:' + j.intention.type) || '?'; } catch (e) {}
    w.__appels.push(action);
    return { ok: true, status: 200, json: async () => ({ success: true, enAttente: 0, dispo: [], jours: {}, liberal: {} }), text: async () => '{"success":true}' };
  };
  // Un service minimal : deux MAR présents le mardi 02/03/2027.
  w.eval(`
    ADMIN_CODE = 'X'; ADMIN_YEAR = 2027;
    _ETAGE2 = { annee: 2027, gardes: { '2027-03-02': {} }, joursFeries: [],
      flags: { tpJoursFixes: {}, dateDebut: {}, dateFin: {}, rythme2sur2: [] },
      actifs: ['AAA', 'BBB'], initiales: { AAA: 'AA', BBB: 'BB' },
      affectations: { AAA: { 3: 'VOLANT' }, BBB: { 3: 'VIS' } }, codesValides: ['VIS'] };
  `);
  return w;
}
const raz = w => w.eval(`_tsEcriturePlanning = 0; if (typeof _tsEcritureDispo !== 'undefined') _tsEcritureDispo = 0; if (typeof _etage2Perime !== 'undefined') _etage2Perime = false;`);
const local = w => w.eval(`(function(){ const r = _dispoLocale('2027-03-02'); return r ? r.length : null; })()`);

(async () => {
  console.log('\n═══ PANNEAU DES DISPONIBLES — calcul local après un placement ═══');
  const w = await monter(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'));

  raz(w);
  V('sans écriture : le panneau se calcule sur la page (2 MAR)', local(w) === 2, local(w));

  // Le vrai chemin d'un placement : dépôt au journal, type « placements ».
  raz(w);
  await w.eval(`_journalDeposer({ type: 'placements', year: 2027, items: [] })`);
  V('après un placement : la garde générale est bien armée (lectures Statuts/Équité protégées)',
    w.eval('Date.now() - _tsEcriturePlanning < 90000'));
  V('après un placement : le panneau reste calculé sur la page', local(w) === 2, local(w));

  raz(w);
  await w.eval(`_journalDeposer({ type: 'publier', year: 2027 })`);
  V('après une publication : le panneau reste calculé sur la page', local(w) === 2, local(w));

  raz(w);
  w.eval(`api({ action: 'savePlanningOverridesBatch', year: 2027, items: [] })`);
  V('placement par le circuit de secours : le panneau reste calculé sur la page', local(w) === 2, local(w));

  raz(w);
  await w.eval(`_journalDeposer({ type: 'statut', year: 2027, marId: 'AAA', statut: 'V', dates: ['2027-03-02'] })`);
  V('après un changement de STATUT : le panneau repasse par le serveur', local(w) === null, local(w));

  ['setDailyStatus', 'applyModification', 'generateGardes', 'archiveYear', 'initYear', 'saveAffectations',
   'saveAffectationsMar', 'poserAbsenceLongue', 'annulerAbsenceLongue', 'deciderJourTpLot', 'saveMedecin'].forEach(a => {
    raz(w);
    w.eval(`api({ action: '${a}', year: 2027 })`);
    V(`après « ${a} » : le panneau repasse par le serveur`, local(w) === null, local(w));
  });

  // Le geste réel : placer, puis ouvrir la case d'un autre jour.
  raz(w);
  await w.eval(`_journalDeposer({ type: 'placements', year: 2027, items: [] })`);
  w.__appels = [];
  w.eval(`openSidePanel('VIS', '2027-03-02', 'Bloc viscéral', 'am')`);
  await dodo(200);
  const appelsPanneau = w.__appels.filter(a => a === 'getMARsDispoJour' || a === 'getPanneauSemaine');
  V('placer puis ouvrir un autre jour : AUCUN appel Google pour le panneau', appelsPanneau.length === 0, w.__appels);
  const contenu = w.document.getElementById('pspContent').textContent;
  V('… et le panneau affiche aussitôt les disponibles', /AAA/.test(contenu) && /BBB/.test(contenu), contenu.slice(0, 120));

  console.log('\n═══ STATUTS DU CALCUL LOCAL — tenus à jour pendant la session ═══');
  // Le geste réel de l'onglet Statuts : AAA en vacances le mardi 02/03.
  const poserVacance = async (w2) => {
    w2.eval(`
      renderStatuts = function () {}; toast = function () {};
      STAT.year = 2027; STAT.marId = 'AAA'; STAT.gardes = {}; STAT.selected = new Set(['2027-03-02']);
    `);
    await w2.eval(`statApply('V')`);
    await dodo(50);   // le dépôt au journal se termine (il réarme la garde)
    // La garde des 90 s est passée (la pose remonte à plus d'1 min 30).
    w2.eval(`_tsEcriturePlanning = Date.now() - 91000; if (typeof _tsEcritureDispo !== 'undefined') _tsEcritureDispo = Date.now() - 91000;`);
  };
  const proposes = w2 => JSON.parse(w2.eval(`JSON.stringify((_dispoLocale('2027-03-02') || []).map(m => m.id))`));
  raz(w);
  await poserVacance(w);
  V('vacance posée dans Statuts, 90 s plus tard : AAA n\'est plus proposé', !proposes(w).includes('AAA'), proposes(w));
  V('… BBB l\'est toujours', proposes(w).includes('BBB'), proposes(w));
  V('… et l\'onglet Statuts relirait la même chose (copie à jour)', w.eval(`_ETAGE2.gardes['2027-03-02'].AAA`) === 'V');

  // Statut effacé (pose annulée) : AAA redevient proposé.
  w.eval(`STAT.selected = new Set(['2027-03-02'])`);
  await w.eval(`statApply('')`);
  await dodo(50);
  w.eval(`_tsEcritureDispo = Date.now() - 91000`);
  V('statut effacé : AAA est de nouveau proposé', proposes(w).includes('AAA'), proposes(w));

  // Autre écriture qui change les statuts (absence longue) : relecture de la copie rapide.
  let lectures = 0;
  w.miroirRead = async (cles) => { lectures++; return { success: true, data: { ['gardes_2027']: { success: true, data: { '2027-03-02': { BBB: 'F' } } } } }; };
  raz(w);
  w.eval(`api({ action: 'poserAbsenceLongue', year: 2027 })`);
  await dodo(50);
  V('absence longue : le panneau passe par le serveur pendant 90 s', local(w) === null);
  w.eval(`_tsEcritureDispo = Date.now() - 91000`);
  V('… puis, la garde passée, il attend la relecture des statuts', local(w) === null);
  await dodo(50);
  V('… relus UNE fois sur la copie rapide', lectures === 1, lectures);
  V('… et le panneau repart des statuts relus (BBB en formation, plus proposé)',
    JSON.stringify(proposes(w)) === JSON.stringify(['AAA']), proposes(w));
  V('… l\'onglet Statuts ne recopie plus une mémoire périmée', w.eval(`_etage2Perime`) === false);

  console.log('\n═══ (08/12/2026) LA RELECTURE DES STATUTS SE CONFIRME — la copie rapide peut suivre après 90 s ═══');
  {
    /* Mesuré le 08/12 : la copie rapide suit un geste en 1 à 3 min 30. À 90 s, la relecture du
       panneau pouvait donc rapporter les statuts d'AVANT — et les garder toute la séance. */
    const AVANT = { '2027-03-02': {} }, APRES = { '2027-03-02': { BBB: 'F' } };
    const scenario = async (page, copie) => {
      const x = await monter(page);
      x.__minuteries = [];
      x.eval('window.setTimeout = function (f, ms) { window.__minuteries.push({ f: f, ms: ms }); return 1; };');
      let lect = 0;
      x.miroirRead = async () => { lect++; return { success: true, data: { gardes_2027: { success: true, data: JSON.parse(JSON.stringify(copie.etat)) } } }; };
      raz(x);
      x.eval(`api({ action: 'poserAbsenceLongue', year: 2027 })`);         // BBB part en absence : la copie ne le sait pas encore
      await dodo(50);
      x.eval(`_tsEcritureDispo = Date.now() - 91000`);
      local(x); await dodo(50);                                             // relecture à 90 s : copie en retard
      return { x, lectures: () => lect };
    };
    const copie = { etat: AVANT };
    const s = await scenario(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'), copie);
    V('90 s après, copie en retard : le panneau repart tout de suite (aucun ralentissement)', local(s.x) === 2 && s.lectures() === 1, [local(s.x), s.lectures()]);
    V('…mais BBB, absent, est encore proposé à ce moment-là (état d\'avant)', proposes(s.x).includes('BBB'), proposes(s.x));
    const minut = s.x.__minuteries.filter(m => m.ms > 60000);
    V('une seconde relecture est programmée, ~4 min après l\'écriture', minut.length === 1 && minut[0].ms > 100000 && minut[0].ms <= 241000, s.x.__minuteries.map(m => m.ms));
    copie.etat = APRES;                                                     // la copie rapide a suivi
    s.x.eval(`_tsEcritureDispo = Date.now() - 241000`);
    minut[0].f(); await dodo(50);
    V('à 4 min : les statuts sont relus (2e lecture) et BBB n\'est plus proposé', s.lectures() === 2 && JSON.stringify(proposes(s.x)) === JSON.stringify(['AAA']), [s.lectures(), proposes(s.x)]);

    /* Une écriture plus récente : la confirmation attend, elle n'efface pas ce que le panneau vient de recopier. */
    const copie2 = { etat: AVANT };
    const s2 = await scenario(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'), copie2);
    const m2 = s2.x.__minuteries.filter(m => m.ms > 60000)[0];
    s2.x.eval(`_ETAGE2.gardes['2027-03-02'].AAA = 'V'; _tsEcritureDispo = Date.now() - 30000;`);   // statut posé il y a 30 s, recopié par le panneau
    s2.x.__minuteries.length = 0;
    m2.f(); await dodo(50);
    V('statut posé depuis : la confirmation ne relit pas (elle effacerait ce statut)', s2.lectures() === 1 && s2.x.eval(`_ETAGE2.gardes['2027-03-02'].AAA`) === 'V', [s2.lectures()]);
    V('…elle se reprogramme pour quand cette écriture aura 4 min', s2.x.__minuteries.filter(m => m.ms > 60000).length === 1, s2.x.__minuteries.map(m => m.ms));

    let avant = null;
    try { avant = execSync('git show 862fb7b:admin.html', { cwd: RACINE, encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
    if (avant) {
      const c0 = { etat: AVANT };
      const s0 = await scenario(avant, c0);
      c0.etat = APRES;
      s0.x.eval(`_tsEcritureDispo = Date.now() - 241000`);
      s0.x.__minuteries.filter(m => m.ms > 60000).forEach(m => m.f()); await dodo(50);
      V('CONTRE-ÉPREUVE — page d\'avant (v2.26.13) : aucune seconde relecture, BBB reste proposé toute la séance', s0.lectures() === 1 && proposes(s0.x).includes('BBB'), [s0.lectures(), proposes(s0.x)]);
    } else V('la version v2.26.13 est lisible dans l\'historique', false);
  }

  console.log('\n═══ (08/12/2026) LA GARDE COMPTE DEPUIS LA FIN DE L\'ÉCRITURE, ET SURVIT À UN RECHARGEMENT ═══');
  {
    const x = await monter(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'));
    let lacher = null;
    x.fetch = () => new Promise(r => { lacher = () => r({ ok: true, status: 200, json: async () => ({ success: true }), text: async () => '{"success":true}' }); });
    raz(x);
    const p = x.eval(`api({ action: 'poserAbsenceLongue', year: 2027 })`);
    await dodo(30);
    x.eval(`_tsEcritureDispo = Date.now() - 60000`);                       // l'écriture traîne : une minute déjà
    lacher(); await p; await dodo(30);
    V('écriture lente : à sa réponse, la garde repart de maintenant', x.eval(`Date.now() - _tsEcritureDispo`) < 2000, x.eval(`Date.now() - _tsEcritureDispo`));
    x.eval(`_tsEcriturePlanning = Date.now() - 20000; _tsEcritureAnnee = 2027; _tsEcritureVacances = Date.now() - 10000;`);
    x.dispatchEvent(new x.Event('pagehide'));
    const garde = x.sessionStorage.getItem('pmGardesFraicheur');
    V('à la fermeture de la page, les gardes sont rangées dans l\'onglet', !!garde && JSON.parse(garde).a === 2027, garde);
    const y = await monter(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'), { pmGardesFraicheur: garde });
    V('page rechargée : la garde du planning est reprise (année comprise)', y.eval(`_ecritureRecentePour_(2027)`) === true && y.eval(`_ecritureRecentePour_(2026)`) === false);
    V('…celle des vacances aussi', y.eval(`Date.now() - _tsEcritureVacances`) < 90000);
    V('…et les statuts du panneau sont marqués « à relire » : pas de calcul sur une copie d\'avant', y.eval(`_etage2Perime`) === true && local(y) === null);
    const vieux = JSON.stringify({ p: Date.now() - 600000, a: 2027, d: Date.now() - 600000, v: Date.now() - 600000 });
    const z = await monter(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'), { pmGardesFraicheur: vieux });
    V('gardes de plus de 5 min : ignorées, la page s\'ouvre comme d\'habitude', z.eval(`_tsEcriturePlanning`) === 0 && z.eval(`_etage2Perime`) === false && local(z) === 2, local(z));
    const k = await monter(fs.readFileSync(path.join(RACINE, 'admin.html'), 'utf8'), { pmGardesFraicheur: 'illisible{' });
    V('rangement illisible : sans effet', k.eval(`_tsEcriturePlanning`) === 0 && local(k) === 2);
  }

  console.log('\n═══ CONTRE-ÉPREUVE — version v1.54.3 (27233d4) ═══');
  let ancien = null;
  try { ancien = execSync('git show 27233d4:admin.html', { cwd: RACINE, encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) {}
  V('la version v1.54.3 est lisible dans l\'historique (cloner SANS --depth)', !!ancien && !/_tsEcritureDispo/.test(ancien));
  if (ancien && !/_tsEcritureDispo/.test(ancien)) {
    const w0 = await monter(ancien);
    raz(w0);
    await w0.eval(`_journalDeposer({ type: 'placements', year: 2027, items: [] })`);
    V('CONTRE-ÉPREUVE : l\'ancienne page coupait bien le calcul local après un placement', local(w0) === null, local(w0));
    raz(w0);
    await poserVacance(w0);
    V('CONTRE-ÉPREUVE : l\'ancienne page reproposait AAA en vacances 90 s après la pose', proposes(w0).includes('AAA'), proposes(w0));
  }

  console.log(`\n  ${ok} ✓  ${ko} ✗`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
