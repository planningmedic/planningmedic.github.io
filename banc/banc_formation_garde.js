/* ═══ BANC — FORMATION LA JOURNÉE, 18 H OU GARDE GARDÉS (12/12/2026) ═══
   POURQUOI CE SCÉNARIO EXISTE.
   Un MAR peut être en formation la journée ET faire le 18 h (ou la garde) le
   soir. Jusqu'ici la règle « F + 18 → on garde 18 » le laissait présent au
   bloc toute la journée. Décision du responsable : il apparaît EN FORMATION,
   avec son petit 18 (ou G) à côté.
   Choix technique : la case de GARDES garde 18 / G / G2 (le poste du soir,
   compté par les échanges, les compteurs, l'équité) ; la formation s'inscrit à
   part, dans l'onglet FORMATIONS_GARDE, et le planning publié porte `form`.

   CE QUE CES VÉRIFICATIONS TIENNENT.
   1. Le geste du comité (setFormationGarde) : réservé au comité, refusé sur un
      jour sans 18 h ni garde, écrit/retire une ligne, tracé, sans doublon.
   2. La publication : statut gardé + `form`, retiré de son secteur ; si le 18 h
      est parti chez un collègue → statut F ; sur une autre absence → rien.
      Contre-preuve : sans la ligne, le MAR reste au bloc.
   3. La paie (18 h + formation → F), l'effectif (heatmap/TP), les consultations.
   4. Les écrans : admin, tuile Planning, accueil lisent `form`.
   Effectif synthétique (monde.js) : aucun nom réel. Le vrai code est exécuté. */
const vm = require('vm'), fs = require('fs'), path = require('path');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const RACINE = path.join(__dirname, '..');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
process.chdir(__dirname);
const monde = require('./monde');
const YEAR = 2027, JOUR = '2027-03-09', JOUR2 = '2027-03-10';   // un mardi, un mercredi ordinaires

function monter() {
  const W = monde.monter(YEAR);
  const hist = [], retraits = [];
  vm.runInContext(lire('gas/gardes.gs'), W.ctx);
  Object.assign(W.ctx, {   // après gardes.gs : on écoute la trace et le retrait des placements
    historiser_: l => hist.push(...l),
    retirerPlacementsPourDates: (id, ds) => retraits.push([id, ds]),
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return JSON.parse(this.s); } }), MimeType: { JSON: 'json' } },
    /* Le vrai Sheets change '2027-03-09' en date ; le vrai formatDate la relit à l'heure de Paris
       (la doublure de monde.js passe par l'UTC et reculerait d'un jour). */
    Utilities: Object.assign({}, W.ctx.Utilities, { formatDate: d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }),
    _error: m => ({ success: false, error: m }), _deny: () => ({ success: false, error: 'Accès refusé' }),
  });
  const sh = W.cl.getSheetByName(`GARDES_${YEAR}`), data = sh.getDataRange().getValues();
  const d2c = vm.runInContext(`buildDateToCol(${JSON.stringify(data)}, ${YEAR})`, W.ctx);
  const ligne = {}; for (let r = 3; r < data.length; r++) if (String(data[r][0]).trim()) ligne[String(data[r][0]).trim()] = r;
  const poser = (id, ds, code) => sh.getRange(ligne[id] + 1, d2c[ds] + 1).setValue(code);
  // Libres ce jour-là (aucun code) : on choisit nos acteurs parmi eux.
  const libres = Object.keys(ligne).filter(id => !String(data[ligne[id]][d2c[JOUR]] || '').trim() && !String(data[ligne[id]][d2c[JOUR2]] || '').trim());
  return { W, hist, retraits, poser, libres, act: (user, p) => W.ctx._act_setFormationGarde({ user, payload: p }) };
}
const ADM = { role: 'admin', id: 'ADMIN' };

/* ═══ 1. Le geste du comité ═══ */
console.log('\n═══ 1. setFormationGarde : le geste du comité ═══');
{
  const M = monter(), [H18, HG, HV] = M.libres;
  M.poser(H18, JOUR, '18'); M.poser(HG, JOUR, 'G'); M.poser(HV, JOUR, 'V');
  V('refusé à un MAR', M.act({ role: 'mar', id: H18 }, { year: YEAR, marId: H18, date: JOUR, on: true }).error === 'Accès refusé');
  const r0 = M.act(ADM, { year: YEAR, marId: HV, date: JOUR, on: true });
  V('jour sans 18 h ni garde (vacances) : refusé, « posez une formation simple »', !r0.success && /formation simple/.test(r0.error), r0);
  V('jour d\'une autre année : refusé', !M.act(ADM, { year: YEAR, marId: H18, date: '2028-03-07', on: true }).success);
  const r1 = M.act(ADM, { year: YEAR, marId: H18, date: JOUR, on: true });
  const sh = M.W.cl.getSheetByName('FORMATIONS_GARDE');
  V('18 h : ligne écrite dans FORMATIONS_GARDE (onglet créé avec son en-tête)', r1.success && r1.code === '18' && sh
    && sh.getDataRange().getValues()[0].join() === 'DATE,MAR,PAR,HORODATAGE' && sh.getDataRange().getValues().length === 2, r1);
  V('… la réponse rend la liste de l\'année', JSON.stringify(r1.formations) === JSON.stringify([JOUR + '|' + H18]), r1.formations);
  V('… ses placements du jour sont retirés', M.retraits.length === 1 && M.retraits[0][0] === H18 && M.retraits[0][1][0] === JOUR);
  V('… tracé (qui, quel jour, quel poste)', M.hist.length === 1 && M.hist[0].mar === H18 && M.hist[0].jour === JOUR && M.hist[0].detail === '18');
  M.act(ADM, { year: YEAR, marId: H18, date: JOUR, on: true });
  V('reposer deux fois : pas de doublon, pas de trace en plus', sh.getDataRange().getValues().length === 2 && M.hist.length === 1);
  const r2 = M.act(ADM, { year: YEAR, marId: HG, date: JOUR, on: true });
  V('garde (G) : acceptée aussi', r2.success && r2.code === 'G' && r2.formations.length === 2);
  const r3 = M.act(ADM, { year: YEAR, marId: H18, date: JOUR, on: false });
  V('retirer : la ligne part, le 18 h reste dans GARDES, tracé', r3.success && r3.formations.length === 1 && sh.getDataRange().getValues().length === 2
    && M.hist.length === 3 && /retirée/.test(M.hist[2].quoi), r3);
  const IND = lire('gas/Indispos.gs');
  V('routeur : action du comité, sous verrou d\'écriture', /"setFormationGarde"\s*:\s*\{\s*role: 'admin'\s*,\s*fn: _act_setFormationGarde \}/.test(IND)
    && /'setFormationGarde'/.test(IND.slice(IND.indexOf('WRITE_ACTIONS_LOCK'), IND.indexOf(']);', IND.indexOf('WRITE_ACTIONS_LOCK')))));
  V('la copie rapide des gardes suit le geste', /setFormationGarde:\s*\['gardes'\]/.test(lire('gas/miroir.gs')));
  V('getGardes et la copie rapide rendent la liste', /formations: _formationsGardeAnnee_\(gYear\)/.test(lire('gas/gardes.gs')) && /formations/.test(lire('gas/miroir.gs').slice(lire('gas/miroir.gs').indexOf('function _miroirConstruireGardes_'))));
  V('onglet rangé et archivé à la clôture', (lire('gas/setup_annee.gs').match(/FORMATIONS_GARDE/g) || []).length >= 2);
}

/* ═══ 2. La publication ═══ */
console.log('\n═══ 2. Publication : en formation, le poste du soir gardé ═══');
function publier(avecLignes) {
  const M = monter(), [H18, HG, LIBRE, HV] = M.libres;
  M.poser(H18, JOUR, '18'); M.poser(HG, JOUR2, 'G'); M.poser(HV, JOUR, 'V');
  if (avecLignes) M.W.cl.ajouter('FORMATIONS_GARDE', [['DATE', 'MAR', 'PAR', 'HORODATAGE'],
    [JOUR, H18, 'comité', ''], [JOUR2, HG, 'comité', ''], [JOUR, LIBRE, 'comité', ''], [JOUR, HV, 'comité', '']]);
  const months = vm.runInContext(`_FORMGARDE_MEMO_ = null; generatePlanningFromGardes(${YEAR})`, M.W.ctx);
  const e = (id, ds) => { const m = months.find(x => x.days.some(d => d.date === ds)); const i = m.days.findIndex(d => d.date === ds); return m.doctors.find(d => d.id === id).days[i]; };
  return { e, H18, HG, LIBRE, HV, months, M };
}
{
  const P = publier(true);
  const a = P.e(P.H18, JOUR), g = P.e(P.HG, JOUR2), l = P.e(P.LIBRE, JOUR), v = P.e(P.HV, JOUR);
  V('18 h + formation : statut 18 gardé, `form` posé', a.status === '18' && a.form === true, a);
  V('… retiré de son secteur toute la journée (ni matin, ni après-midi, ni consultation)', !a.morning && !a.afternoon && !a.cs, a);
  V('garde + formation : statut G gardé, `form`, hors bloc', g.status === 'G' && g.form === true && !g.morning && !g.afternoon, g);
  V('18 h parti chez un collègue (case vide) : il reste en formation → statut F', l.status === 'F' && !l.form && !l.morning, l);
  V('sur une autre absence (V) : la ligne ne change rien', v.status === 'V' && !v.form, v);
  const C = publier(false), a0 = C.e(C.H18, JOUR);
  V('CONTRE-PREUVE : sans la ligne, le MAR du 18 h reste au bloc', a0.status === '18' && !a0.form && !!(a0.morning || a0.afternoon), a0);

  /* ═══ 3. Paie, effectif, consultations ═══ */
  console.log('\n═══ 3. Paie, effectif, consultations ═══');
  const run = s => vm.runInContext(s, P.M.W.ctx);
  const jours = [{ date: JOUR, isWeekend: false, isFerie: false }, { date: JOUR2, isWeekend: false, isFerie: false }];
  const plat = run(`_paieAplatir_(${JSON.stringify({ months: [{ id: '2027-03', label: 'Mars', days: jours,
    doctors: [{ id: 'M1', days: [{ status: '18', form: true }, { status: '18' }] }, { id: 'M2', days: [{ status: 'G', form: true }, {}] }] }] })})`);
  V('paie : formation + 18 h se saisit F (journée de formation)', plat.cases.M1 && plat.cases.M1[JOUR] === 'F', plat.cases);
  V('paie : un 18 h simple reste ce qu\'il était', (plat.cases.M1 || {})[JOUR2] === run(`_paieCodeJour_('M1','${JOUR2}','18',{we:false,fe:false})`) || !(plat.cases.M1 || {})[JOUR2]);
  V('paie : formation + garde garde la garde (un seul code par jour)', (plat.cases.M2 || {})[JOUR] === run(`_paieCodeJour_('M2','${JOUR}','G',{we:false,fe:false})`) || !(plat.cases.M2 || {})[JOUR], plat.cases);
  const TP = lire('gas/temps_partiel.gs');
  V('effectif (heatmap, TP, vacances, récups) : la formation compte comme une F', /_formationsGarde_\(\)\.forEach[\s\S]{0,300}= 'FORM';/.test(TP) && TP.indexOf("_formationsGarde_().forEach") < TP.indexOf('function presents(ds)'));
  const MET = lire('gas/indisponibilites.gs');
  V('consultations (absences, secteurs) : formation = absent', /_formationsGarde_\(\)\.has\(ds \+ '\|' \+ String\(id\)\.toUpperCase\(\)\)\) code = 'F'/.test(MET) && /e\.form \? 'F' : st/.test(MET));
}

/* ═══ 4. Les écrans ═══ */
console.log('\n═══ 4. Écrans ═══');
{
  const AD = lire('admin.html'), PL = lire('planning.html'), IX = lire('index.html');
  V('admin, Statuts : la liste est chargée, la case montre F + le poste du soir', /STAT\.form=new Set\(\(g && g\.formations\) \|\| \[\]\)/.test(AD) && /statFormMini\(code\)/.test(AD) && /statFormMini\(code0\)/.test(AD));
  V('admin, Statuts : un toucher sur 18/G/G2 ouvre le menu, qui appelle setFormationGarde', /statFormMenu\(event,/.test(AD) && /action:'setFormationGarde'/.test(AD));
  V('admin, Statuts : échec → la case revient comme avant + message', /if\(avant\) STAT\.form\.add\(k\); else STAT\.form\.delete\(k\);/.test(AD));
  V('admin, Statuts : le jour en formation ne compte pas dans les présents', (AD.match(/!statForm\(m\.id, ?d(ate|\.date)\)/g) || []).length >= 2);
  V('admin, grille : en formation = absent, étiquette « ·18 »', /entry\.form \? 'F' : st/.test(AD) || /stP = entry\.form/.test(AD));
  V('tuile Planning : bac Formation, aimant avec sa pastille du soir', /code==='F' \? \(\(x\.status\|\|''\)==='F'\|\|x\.form\)/.test(PL) && /duty:enForm\.has\(i\)/.test(PL));
  V('tuile Planning : « Votre journée » = Formation, puis poste 18 h / garde ce soir', /if \(e\.form\) corps=/.test(PL) && /_puis\+'poste 18 h/.test(PL));
  V('tuile Planning : panneau 18 h « · en formation », absents, compteurs, vue année', /' · en formation'/.test(PL) && /ann-mini/.test(PL) && (PL.match(/&&!entry\.form\)counts\.presents/g) || []).length === 2);
  V('accueil : Mes gardes (F dans le coin) et carte « après votre formation »', /S\['f:'\+m\.days\[i\]\.date\]=1/.test(IX) && /après votre formation/.test(IX));
}

console.log(`\n${ko ? '✗' : '✓'} formation + garde : ${ok} ✓, ${ko} ✗`);
process.exit(ko ? 1 : 0);
