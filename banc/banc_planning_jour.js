/* ═══ BANC — LE PLANNING DU JOUR EN TABLEAU AIMANTÉ (03/11/2026, v1.56) ═══
   POURQUOI CE SCÉNARIO EXISTE. Le planning du jour sur téléphone est redessiné
   (maquette B1 validée par le responsable) : un aimant par MAR, posé dans la
   case de son secteur. Le dessin change, les données non. Ce qui ne doit JAMAIS
   arriver :
     · la garde de maternité affichée avant celle de réanimation ;
     · la consultation libérale séparée de l'aimant du MAR qui la fait
       (constat du responsable sur la maquette : « on dirait que le lib est
       séparé ») ;
     · un absent posé dans un secteur, ou oublié « hors du tableau » ;
     · les vacances de 2026 (code « A ») présentées comme une absence ;
     · un MAR qui ne retrouve pas sa propre journée.
   planning.html est chargé TEL QUEL dans un navigateur simulé, avec un jeu
   fictif. Contre-preuve : la version d'avant (git) mettait la maternité en
   premier et n'avait ni aimants ni « hors du tableau ». */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 220) : '')); } };
const dodo = ms => new Promise(r => setTimeout(r, ms));
const RACINE = path.join(__dirname, '..');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');

function monter(html) {
  const vc = new VirtualConsole(); const erreurs = [];
  vc.on('jsdomError', e => erreurs.push(String(e.message).split('\n')[0]));
  const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/planning.html', pretendToBeVisual: true,
    beforeParse(win) {
      Object.defineProperty(win, 'innerWidth', { value: 390, configurable: true, writable: true });
      win.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      win.Element.prototype.scrollIntoView = function () {};
      win.scrollTo = () => {};
      win.eval(lire('partage/session.js'));
      win.eval(lire('partage/portail.js'));
      win.eval(lire('partage/rendu_equite.js'));
    } });
  const w = dom.window;
  if (!w.navigator.sendBeacon) w.navigator.sendBeacon = () => true;
  w.fetch = async () => ({ ok: true, json: async () => ({ success: false }) });
  return { w, D: w.document, erreurs };
}

/* Jeu fictif : mardi 2 mars 2027 (« aujourd'hui »), mercredi 3, samedi 6. */
const J = (date, day, dow, we) => ({ date, day, dow, isWeekend: !!we, isFerie: false });
const jours = [J('2027-03-02', 2, 2), J('2027-03-03', 3, 3), J('2027-03-06', 6, 6, true), J('2027-03-04', 4, 4)];
const d = (id, initials, days) => ({ id, initials, days });
const MOIS = [{ id: 'm3', year: 2027, month: 3, days: jours, doctors: [
  // QB, garde de MATERNITÉ, listé AVANT le médecin de réanimation
  d('QB', 'QB', [{ status: 'G2', morning: 'MAT' }, {}, {}]),
  d('QA', 'QA', [{ status: 'G', morning: 'REA', afternoon: 'REA' }, {}, {}, { status: 'G' }]),
  d('QC', 'QC', [{ status: '18', morning: 'VIS', afternoon: 'VIS' }, {}, {}]),
  // le MAR connecté : viscéral le matin, consultation libérale d'endoscopie l'après-midi
  d('MOI', 'QM', [{ status: '', morning: 'VIS', afternoon: 'CS-END', lib: true }, { status: 'G', morning: 'REA' }, {}]),
  d('QD', 'QD', [{ status: '', morning: 'ORT', afternoon: 'CS-ORT' }, { status: 'G2' }, {}]),
  d('QE', 'QE', [{ status: 'RG', morning: 'VIS' }, {}, {}]),
  d('QF', 'QF', [{ status: 'A' }, {}, {}]),
  d('QG', 'QG', [{ status: 'TP' }, {}, { status: '18' }]),
] }];
const SECT = [
  { code: 'VIS', label: 'Bloc viscéral', court: 'Viscéral', icon: 'Activity' },
  { code: 'REA', label: 'Réanimation', court: 'Réa', icon: 'HeartPulse' },
  { code: 'ORT', label: 'Orthopédie', court: 'Ortho', icon: 'Bone' },
  { code: 'END', label: 'Endoscopies', court: 'Endo', icon: 'Microscope' },
  { code: 'MAT', label: 'Maternité', court: 'Maternité', icon: 'Baby' },
  { code: 'CS', label: 'Consultation', icon: 'Stethoscope' }];

function jour(w, date, moi, sombre) {
  w.eval(`todayStr = () => '2027-03-02';
    DATA = { months: ${JSON.stringify(MOIS)} };
    SECTORS_DEF = ${JSON.stringify(SECT)};
    MY_ID = ${moi ? "'MOI'" : 'null'};
    ${sombre ? "document.documentElement.setAttribute('data-theme','dark'); IS_DARK = true; SECTOR_COLORS = _themeMap(_SECTOR_BASE);" : ''}
    currentMonthId = 'm3'; buildMobileDayList();
    currentDayIdx = allDaysFlat.findIndex(x => x.date === '${date}');
    renderMobileDay();`);
  return w.document.getElementById('mobileDayContent');
}
const txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
const aimant = (C, init) => [...C.querySelectorAll('.jb-aim')].filter(a => a.firstChild && a.firstChild.textContent === init);

(async () => {
  const { w, erreurs } = monter(lire('planning.html'));
  await dodo(300);

  console.log('\n═══ P1. La garde de la nuit : réanimation d\'abord ═══');
  let C = jour(w, '2027-03-02', true);
  const nuit = C.querySelector('.jb-nuit');
  V('le bandeau de garde est en tête de la journée', !!nuit && C.firstElementChild === nuit);
  V('aujourd\'hui : « De garde ce soir »', /De garde ce soir/.test(txt(nuit)));
  const duo = [...nuit.querySelectorAll('.jb-duo > div')].map(txt);
  V('réanimation AVANT maternité, même si la maternité est listée en premier', duo[0] === 'QARéa' && duo[1] === 'QBMaternité', duo);
  V('« Réa » et « Maternité » avec une majuscule', duo.every(x => /Réa$|Maternité$/.test(x)), duo);
  V('aujourd\'hui : « Demain soir », réanimation puis maternité', /Demain soir : QM et QD/.test(txt(nuit)) && !/lendemain/.test(txt(nuit)), txt(nuit));
  V('le MAR connecté de garde demain n\'est pas dit « c\'est vous » ce soir', !/c’est vous/.test(txt(nuit)));

  console.log('\n═══ P2. Votre journée ═══');
  const vous = C.querySelector('.jb-vous');
  V('la carte « Votre journée » est là', !!vous);
  V('votre aimant est rouge', !!vous && vous.querySelector('.jb-aim.moi') && txt(vous.querySelector('.jb-aim.moi')) === 'QM');
  const demis = [...vous.querySelectorAll('.jb-demi')].map(txt);
  V('matin : libellé court du secteur (onglet SECTEURS)', demis[0] === 'MatinViscéral', demis);
  V('après-midi : « Consult. lib. »', demis[1] === 'Après-midiConsult. lib.', demis);
  V('l\'icône du bloc viscéral est le dessin du service (tube digestif)', !!vous.querySelector('svg.jb-ico mask'));

  console.log('\n═══ P3. Les aimants dans les secteurs ═══');
  const rubans = [...C.querySelectorAll('.jb-ruban')].map(txt);
  V('un secteur occupé = une étiquette, dans l\'ordre de l\'onglet', JSON.stringify(rubans) === JSON.stringify(['Bloc viscéral', 'Réanimation', 'Orthopédie', 'Maternité']), rubans);
  V('le médecin de garde porte « G » dans son secteur de journée', aimant(C.querySelector('.jb-plaques'), 'QA').every(a => /G$/.test(txt(a))) && aimant(C.querySelector('.jb-plaques'), 'QA').length === 2);
  V('le 18 h porte « 18 h »', aimant(C.querySelector('.jb-plaques'), 'QC').every(a => a.querySelector('.jb-ong.h')));
  V('le MAR connecté est rouge dans le tableau aussi', aimant(C.querySelector('.jb-plaques'), 'QM').every(a => a.classList.contains('moi')));
  V('case vide : « Libre »', /Libre/.test(txt(C.querySelector('[aria-label="Maternité"]'))));
  V('icône de l\'onglet SECTEURS pour les autres secteurs', !!C.querySelector('[aria-label="Réanimation"] [data-lucide="HeartPulse"]'));

  console.log('\n═══ P4. Consultations : « lib. » collé à l\'aimant ═══');
  const lignes = [...C.querySelectorAll('.jb-ligne')];
  V('une ligne par spécialité', lignes.map(l => txt(l.querySelector('.jb-lib'))).join(',') === 'Ortho,Endoscopies,Maternité'); // mardi : la maternité tient sa consultation
  const endo = lignes.find(l => /Endoscopies/.test(txt(l)));
  const lib = endo && endo.querySelector('.jb-ong.l');
  V('« lib. » est DANS l\'aimant du MAR qui fait la consultation', !!lib && lib.parentElement.classList.contains('jb-aim') && lib.parentElement.firstChild.textContent === 'QM');
  V('aucune pastille « lib. » isolée', !C.querySelector('.tag-lib, .lib-tag'));
  V('pas de « lib. » sur une consultation ordinaire', !lignes[0].querySelector('.jb-ong.l'));

  console.log('\n═══ P5. Hors du tableau ═══');
  const bacs = [...C.querySelectorAll('.jb-bac')].map(b => ({ t: txt(b.querySelector('.jb-bac-t')), m: [...b.querySelectorAll('.jb-aim')].map(txt) }));
  /* (08/11/2026) « A » s'affiche « Absence » et non plus « Vacances » : c'est désormais
     le statut « absent de jour, garde possible » (ex. période hors contrat). */
  V('une ligne par motif, avec son nombre', JSON.stringify(bacs) === JSON.stringify([{ t: 'Repos de garde1', m: ['QE'] }, { t: 'Temps partiel1', m: ['QG'] }, { t: 'Absence1', m: ['QF'] }]), bacs);
  V('le total est dans le titre', /Hors du tableau 3/.test(txt([...C.querySelectorAll('.jb-h2')].find(h => /Hors/.test(txt(h))))));
  V('un repos de garde n\'est posé dans aucun secteur', aimant(C.querySelector('.jb-plaques'), 'QE').length === 0);
  V('légende : G, 18 h, lib., vous', /de garde le soir.*poste jusqu’à 18 h.*consultation libérale.*QM ?vous/.test(txt(C.querySelector('.jb-legende'))));

  console.log('\n═══ P6. Un autre jour, le week-end, sans connexion MAR, en sombre ═══');
  C = jour(w, '2027-03-03', true);
  V('un autre jour : « De garde la nuit » et « c\'est vous »', /De garde la nuit/.test(txt(C.querySelector('.jb-nuit'))) && /c’est vous/.test(txt(C.querySelector('.jb-nuit'))));
  V('un autre jour : « Le lendemain soir », pas « Demain soir »', /Le lendemain soir : QA/.test(txt(C.querySelector('.jb-nuit'))), txt(C.querySelector('.jb-nuit')));
  V('« garde ce soir » sur votre journée', /garde ce soir/.test(txt(C.querySelector('.jb-vous'))));
  C = jour(w, '2027-03-06', true);
  V('week-end : pas de secteurs, la mention du week-end', !C.querySelector('.jb-plaque') && /pas de programme opératoire/.test(txt(C)));
  V('week-end : votre journée dit « Libre »', /Week-end ?Libre/.test(txt(C.querySelector('.jb-vous'))));
  V('week-end : le poste 18 h est montré', /Poste 18 h/.test(txt(C)) && aimant(C, 'QG').length === 1);
  C = jour(w, '2027-03-02', false);
  V('sans MAR connecté : pas de carte « Votre journée » ni « vous » en légende', !C.querySelector('.jb-vous') && !/QM ?vous/.test(txt(C.querySelector('.jb-legende'))));
  C = jour(w, '2027-03-02', true, true);
  V('mode sombre : la journée se dessine', !!C.querySelector('.jb-plaque'));
  V('aucune erreur JavaScript', erreurs.length === 0, erreurs.slice(0, 3));

  console.log('\n═══ P6 bis. Matin et après-midi ont la même largeur (05/11/2026) ═══');
  /* Constat du responsable : 3 aimants (dont un à trois lettres) tenaient sur une ligne le matin
     et passaient à la ligne l'après-midi. Cause : la case de l'après-midi portait le
     pointillé en bordure + 10 px de retrait, soit 12 px de moins. Le banc n'a pas de
     mise en page : il lit la règle CSS de la seconde case. */
  const regleCase = (h) => { const m = h.match(/\.jb-case\+\.jb-case\{([^}]*)\}/); return m ? m[1] : null; };
  const rc = regleCase(lire('planning.html'));
  V('la case de l\'après-midi n\'a ni bordure ni retrait (même largeur que le matin)', rc !== null && !/border-left|padding-left/.test(rc), rc);
  V('le pointillé entre matin et après-midi existe toujours', /\.jb-case\+\.jb-case::before\{[^}]*border-left:2px dotted/.test(lire('planning.html')));

  console.log('\n═══ P7. Contre-preuve : la version d\'avant ═══');
  let AVANT = null;
  try { AVANT = execSync('git show 61e0e77:planning.html', { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) {}
  if (AVANT) {
    const a = monter(AVANT); await dodo(300);
    const CA = jour(a.w, '2027-03-02', true);
    V('AVANT : la maternité passait en premier (« QB + QA »)', /QB \+ QA/.test(txt(CA.querySelector('.m-tonight'))), txt(CA.querySelector('.m-tonight')));
    V('AVANT : ni aimants ni « hors du tableau »', !CA.querySelector('.jb-aim') && !/Hors du tableau/.test(txt(CA)));
  } else V('historique git disponible pour la contre-preuve (cloner sans --depth 1)', false);
  let AVANT2 = null;
  try { AVANT2 = execSync('git show 525e2cf:planning.html', { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) {}
  if (AVANT2) {
    const r2 = regleCase(AVANT2);
    V('AVANT (v1.56.1) : la case de l\'après-midi avait un retrait (12 px de moins)', !!r2 && /padding-left:10px/.test(r2), r2);
  } else V('historique git disponible pour la contre-preuve (cloner sans --depth 1)', false);

  /* (19/11/2026) Notes du planning publiées : interne de réa, infos du jour. Demande du
     responsable : rien ne s'affiche s'il n'y a pas d'info ; sinon un petit dépliant.
     CONTRE-ÉPREUVE : sans ce code, ni aimant INT ni « ℹ Infos du jour ». */
  console.log('\n═══ P9. Interne de réa et infos du jour ═══');
  {
    MOIS.notes = null;
    const { w: w9 } = monter(lire('planning.html')); await dodo(300);
    w9.__notes = { '2027-03-02': { int: ['am'], info: 'ortho 2 salles\nendo 1 salle' } };
    const avecNotes = (date) => { w9.eval(`todayStr = () => '2027-03-02'; DATA = { months: ${JSON.stringify(MOIS)}, notes: window.__notes };
      SECTORS_DEF = ${JSON.stringify(SECT)}; MY_ID = 'MOI'; currentMonthId = 'm3'; buildMobileDayList();
      currentDayIdx = allDaysFlat.findIndex(x => x.date === '${date}'); renderMobileDay();`); return w9.document.getElementById('mobileDayContent'); };
    let C9 = avecNotes('2027-03-02');
    const inf = C9.querySelector('details.jb-info');
    V('jour avec info : un dépliant « ℹ Infos du jour », fermé', !!inf && !inf.open && /Infos du jour/.test(txt(inf.querySelector('summary'))));
    V('…qui contient le texte saisi par le comité', inf && /ortho 2 salles/.test(inf.textContent) && /endo 1 salle/.test(inf.textContent));
    const rea = [...C9.querySelectorAll('.jb-plaque')].find(p => /Réanimation/.test(txt(p.querySelector('.jb-ruban'))));
    const cases = rea ? rea.querySelectorAll('.jb-case') : [];
    V('interne : aimant INT dans la réanimation le matin', cases[0] && aimant(cases[0], 'INT').length === 1);
    V('…et pas l\'après-midi', cases[1] && aimant(cases[1], 'INT').length === 0);
    C9 = avecNotes('2027-03-03');
    V('jour sans info : rien ne s\'affiche', !C9.querySelector('details.jb-info'));
    const src = lire('planning.html');
    V('vue semaine : l\'info se déplie dans l\'en-tête du jour, seulement s\'il y en a une',
      /\$\{_infoJour\(slot\.date\)\?`<details class="jinfo"><summary>ℹ Infos<\/summary>/.test(src));
    V('vue semaine : la pastille INT entre dans la case de réanimation', /smap\.REA\[dow\]\[h\]\.push\(\{init:'INT',status:'INT'/.test(src));
  }

  console.log('\n═══ P11. Les IADE du jour : une ligne discrète par secteur, le détail dans une feuille (21/12/2026) ═══');
  {
    /* Maquette « option C » validée par le responsable. Ce qui ne doit JAMAIS arriver : un IADE pris pour un MAR
       (mêmes initiales possibles), le tableau des MAR modifié quand il n'y a rien à montrer, un planning du jour
       qui attend la lecture des IADE, un texte de leur feuille interprété comme du code. Initiales fictives. */
    const D = w.document, sansIade = jour(w, '2027-03-02', true).innerHTML;
    V('sans planning IADE : aucune ligne IADE, aucun bouton, le tableau est celui d\'avant',
      !/jb-iade|jb-tete/.test(sansIade) && !D.getElementById('iadeFeuille'));
    const IADE = { '2027-03-02': { s: { VIS: [{ i: 'ZP', l: 1 }, { i: 'ZC', p: 1 }], ORT: [{ i: 'ZL' }, { i: 'QA', h: '9h / 18h22' }], RI: [{ i: 'ZE' }] },
        sal: { VIS: '2 (1Ado)' }, note: { RI: 'ECT' }, soir: [{ i: 'ZD', h: '11h30' }], nuit: ['ZN'], ast: ['ZA'], garde: [], astj: [] },
      '2027-03-06': { s: {}, sal: {}, note: {}, soir: [], nuit: ['ZN'], ast: ['ZA'], garde: ['ZG'], astj: ['ZJ'] } };
    w.eval('IADE_JOURS = ' + JSON.stringify(IADE));
    let C = jour(w, '2027-03-02', true);
    const plaque = lab => [...C.querySelectorAll('.jb-plaque')].find(p => txt(p.querySelector('.jb-ruban')) === lab);
    const bouton = lab => plaque(lab) && plaque(lab).querySelector('button.jb-iade');
    V('bloc viscéral : « IADE : ZP · ZC » à droite du nom du secteur', txt(bouton('Bloc viscéral')) === 'IADE : ZP · ZC', txt(bouton('Bloc viscéral')));
    V('le nom du secteur et l\'ordre des secteurs ne changent pas',
      JSON.stringify([...C.querySelectorAll('.jb-ruban')].map(txt)) === JSON.stringify(['Bloc viscéral', 'Réanimation', 'Orthopédie', 'Maternité']));
    V('un secteur sans IADE garde son étiquette seule', !!plaque('Réanimation') && !bouton('Réanimation') && !plaque('Réanimation').querySelector('.jb-tete'));
    V('un secteur où il n\'y a pas de MAR ce jour-là ne crée pas de plaque', !/Radio|>RI</.test(C.querySelector('.jb-plaques').innerHTML));
    V('un IADE n\'est JAMAIS un aimant — même avec les initiales d\'un MAR (QA)', aimant(C.querySelector('.jb-plaques'), 'ZP').length === 0
      && aimant(plaque('Orthopédie'), 'QA').length === 0 && /IADE : ZL · QA/.test(txt(bouton('Orthopédie'))));
    V('les aimants des MAR sont ceux d\'avant', aimant(plaque('Bloc viscéral'), 'QC').length === 2 && aimant(plaque('Réanimation'), 'QA').length === 2);
    const barre = C.querySelector('.jb-iade-barre');
    V('bouton « Équipe IADE » au-dessus du tableau, la garde de nuit toujours en tête',
      !!barre && txt(barre) === 'Équipe IADE' && C.firstElementChild === C.querySelector('.jb-nuit') && barre.nextElementSibling === C.querySelector('.jb-cols'));
    V('boutons au clavier : de vrais boutons, nommés', bouton('Bloc viscéral').getAttribute('aria-label') === 'IADE du secteur Bloc viscéral' && bouton('Bloc viscéral').type === 'button');

    bouton('Bloc viscéral').click();
    const F = () => D.getElementById('iadeFeuille'), lignes = () => [...F().querySelectorAll('.jb-fl')].map(txt);
    V('toucher la ligne ouvre la feuille du secteur', !!F() && !F().hidden && txt(F().querySelector('h2')) === 'IADE — Bloc viscéral');
    V('feuille du secteur : ses IADE, leur précision, les salles', lignes()[0] === 'Dans ce secteurZPjournée de 9 h 22ZCpédiatriesalles : 2 (1Ado)', lignes());
    V('feuille du secteur : nuit et astreinte, pas les horaires du soir', JSON.stringify(lignes().slice(1)) === JSON.stringify(['NuitZN', 'Astreinte de nuitZA']), lignes());
    V('la feuille dit que c\'est indicatif', /Indicatif : lu sur la feuille de planning des IADE/.test(txt(F())));
    V('c\'est une fenêtre nommée, « Fermer » reçoit le curseur', F().querySelector('[role=dialog]').getAttribute('aria-modal') === 'true' && D.activeElement === D.getElementById('iadeFermer'));
    D.getElementById('iadeFermer').click();
    V('« Fermer » referme', F().hidden === true);
    bouton('Orthopédie').click();
    V('un horaire porté par le poste s\'affiche tel quel', /QA9h \/ 18h22/.test(lignes()[0]), lignes());
    D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
    V('la touche Échap referme', F().hidden === true);
    C.querySelector('.jb-iade-tous').click();
    V('« Équipe IADE » : toute l\'équipe, secteurs dans l\'ordre du portail, puis soir, nuit, astreinte',
      txt(F().querySelector('h2')) === 'Équipe IADE du jour' && JSON.stringify(lignes()) === JSON.stringify(
        ['Viscéralsalles : 2 (1Ado)ZPZCpéd.', 'OrthoZLQA9h / 18h22', 'RIECTZE', 'SoirZD11h30', 'NuitZN', 'Astreinte de nuitZA']), lignes());
    V('le secteur sans MAR n\'apparaît que là', /RIECTZE/.test(lignes().join('|')));
    // (02/01/2027) Capture du responsable : 11 lignes, la feuille dépassait l'écran et les lignes à deux rangs étaient écrasées.
    V('les lignes de la feuille ne rétrécissent jamais (sinon elles se chevauchent)', /\.jb-feuille>\*\{flex-shrink:0\}/.test(lire('planning.html')) && [...F().querySelector('.jb-feuille').children].includes(F().querySelector('.jb-fl')));
    V('toute l\'équipe : présentation allégée, pas celle d\'un secteur', F().querySelector('.jb-feuille').classList.contains('jb-equipe'));
    F().click();
    V('toucher le fond gris referme', F().hidden === true);
    C.querySelector('.jb-iade-tous').click();
    C = jour(w, '2027-03-03', true);
    V('changer de jour referme la feuille', F().hidden === true);
    V('un jour sans planning IADE : rien', !C.querySelector('.jb-iade') && !C.querySelector('.jb-iade-barre'));
    C = jour(w, '2027-03-06', true);
    V('week-end : le bouton « Équipe IADE » sous la mention du week-end', !!C.querySelector('.jb-iade-barre') && !C.querySelector('.jb-plaque'));
    C.querySelector('.jb-iade-tous').click();
    V('week-end : garde de jour, nuit, astreintes', JSON.stringify(lignes()) === JSON.stringify(['Garde de jourZG', 'NuitZN', 'Astreinte de jourZJ', 'Astreinte de nuitZA']), lignes());
    w.eval('fermerIade()');

    // Un texte piégé venu de leur feuille reste du texte.
    w.eval('IADE_JOURS = ' + JSON.stringify({ '2027-03-02': { s: { VIS: [{ i: '<img src=x onerror=1>' }] }, sal: { VIS: '<b>2</b>' }, note: { VIS: '<script>1</script>' }, nuit: ['<i>Z</i>'] } }));
    C = jour(w, '2027-03-02', true);
    C.querySelector('button.jb-iade').click();
    V('un texte piégé reste du texte (ni image, ni balise, ni script)', !C.querySelector('.jb-plaques img') && !F().querySelector('img,b,i,script') && /<img/.test(txt(F())));
    w.eval('fermerIade()');
    // Une copie mal formée ne casse pas le planning du jour.
    w.eval('IADE_JOURS = ' + JSON.stringify({ '2027-03-02': { s: 'x', nuit: 7 }, '2027-03-03': null }));
    C = jour(w, '2027-03-02', true);
    V('une copie mal formée : le planning du jour s\'affiche, sans ligne IADE', !!C.querySelector('.jb-plaque') && !C.querySelector('.jb-iade') && erreurs.length === 0, erreurs.slice(0, 2));

    // La lecture : après l'affichage, au relais, avec le code ; un échec ne change rien.
    const appels = []; let reponse = { success: true, jours: IADE };
    w.fetch = async (u, o) => { appels.push({ u: String(u), b: o && o.body }); return { ok: true, json: async () => reponse }; };
    w.eval("IADE_JOURS = null; _iadeLu = 0; isMobile = true; VIEW_CODE = 'CODEX'; mobilePlanningView = 'planning';");
    C = jour(w, '2027-03-02', true);
    V('avant la lecture, le planning du jour est déjà affiché', !!C.querySelector('.jb-plaque') && !C.querySelector('.jb-iade'));
    await w.eval('chargerIade()');
    V('la lecture va au relais, guichet /iade, avec le code', appels.length === 1 && /workers\.dev\/iade$/.test(appels[0].u) && JSON.parse(appels[0].b).code === 'CODEX', appels);
    V('à l\'arrivée, la ligne IADE apparaît sans rien toucher', /IADE : ZP · ZC/.test(txt(w.document.getElementById('mobileDayContent'))));
    await w.eval('chargerIade()');
    V('pas de seconde lecture dans les 10 minutes', appels.length === 1);
    reponse = { success: false, error: 'Code invalide' };
    await w.eval('chargerIade(true)');
    V('une lecture refusée garde ce qui était affiché', appels.length === 2 && /IADE : ZP · ZC/.test(txt(w.document.getElementById('mobileDayContent'))));
    w.fetch = async () => { throw new Error('réseau'); };
    await w.eval('chargerIade(true)');
    V('une panne de réseau ne casse rien', erreurs.length === 0 && !!w.document.querySelector('.jb-plaque'), erreurs.slice(0, 2));
    w.eval("VIEW_CODE = ''; _iadeLu = 0;"); let sansCode = 0; w.fetch = async () => { sansCode++; return { ok: true, json: async () => ({}) }; };
    await w.eval('chargerIade(true)');
    V('sans code d\'accès, aucune lecture', sansCode === 0);
    const src = lire('planning.html');
    V('le chargement du planning n\'attend pas les IADE (appel sans « await »)', /renderMobileDay\(\); chargerIade\(\);/.test(src) && !/await chargerIade/.test(src));
    V('l\'adresse du portail des IADE n\'est dans aucune page', !/script\.google\.com\/macros\/s\/[^'"]+flux=planning/.test(src));
    const avant = execSync('git show c2def18:planning.html', { cwd: RACINE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    V('CONTRE-PREUVE : la version d\'avant ne montrait aucun IADE', !/ouvrirIade|jb-iade/.test(avant));
  }

  console.log(`\n${ok} réussite(s), ${ko} échec(s)`);
  process.exit(ko ? 1 : 0);
})();
