/* ═══ BANC — CLÔTURE D'ANNÉE EN UN SEUL GESTE (15/11/2026, lot A) ═══
   Jusqu'ici le banc ne vérifiait que le refus de date et l'ouverture du
   wizard : la clôture elle-même (bilan, déplacement des onglets, bascule)
   n'avait jamais été exécutée. Ici, le VRAI code serveur tourne de bout en
   bout sur un classeur principal et un classeur d'archive simulés :
     A. la clôture normale du lundi 04/01/2027, et ce qu'elle laisse derrière
     B. la relancer : rien n'est refait, rien n'est doublé
     C. D. le refus de date, y compris depuis l'éditeur (l'ancien TEST_W3_reel)
     E. ligne ANNEE_ACTIVE absente : refus, et setActiveYear ne ment plus
     F. onglet déjà présent dans l'archive : rien n'est écrasé
     G. copie de sécurité impossible : rien n'est touché
     H. coupure au milieu du déplacement, puis reprise
     I. J. archive inaccessible, année suivante pas générée
     K. répétition à blanc : contrôles et bilan, RIEN n'est écrit
     L. l'écran actuel (trois appels) passe par la même clôture
     M. le code ne contient plus les lanceurs d'essai ni l'ancien déplacement
   Contre-preuves : l'ancien code (commit 4fec50a) rejoué sur deux de ces cas. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const { Classeur, extraireFonction } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); }
                         else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };

const GAS = path.join(__dirname, '..', 'gas');
const lire = f => fs.readFileSync(path.join(GAS, f), 'utf8');
const SRC_SETUP = lire('setup_annee.gs');
const MARQUE = 'CLÔTURE D\'ANNÉE EN UN SEUL GESTE';

const MARS = ['MAR01', 'MAR02', 'MAR03', 'MAR04', 'MAR05', 'MAR06'];
function datesPlanning(y) {   // du premier lundi de y au dimanche qui précède celui de y+1
  const pl = a => { const j1 = new Date(a, 0, 1), dow = j1.getDay(); const off = dow === 1 ? 7 : dow === 0 ? 1 : 8 - dow; return new Date(a, 0, 1 + off, 12); };
  const out = []; for (let d = pl(y); d < pl(y + 1); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12))
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  return out;
}
function grilleGardes(y) {
  const dates = datesPlanning(y);
  const lignes = [['GARDES ' + y], ['ID'].concat(dates.map(() => '')), ['ID'].concat(dates)];
  MARS.forEach((id, k) => lignes.push([id].concat(dates.map((dt, i) => i % MARS.length === k ? 'G' : (i + 1) % MARS.length === k ? 'G2' : ''))));
  /* (lot C) MAR02 : 3 jours de temps partiel accordés dans la grille */
  const r2 = lignes[3 + 1]; let posés = 0;
  for (let c = 1; c < r2.length && posés < 3; c++) if (r2[c] === '' && c % 7 === 3) { r2[c] = 'TP'; posés++; }
  return lignes;
}
function monde(opts) {
  opts = opts || {};
  const M = new Classeur(), A = new Classeur();
  M.getName = () => 'Classeur maître (banc)'; M.getId = () => 'id-maitre';
  M.ajouter('CONFIG', [['CLE', 'VALEUR']]
    .concat(opts.sansAnneeActive ? [] : [['ANNEE_ACTIVE', 2026]])
    .concat([['INDISPOS_ACTIVE', 2027], ['ARCHIVE_DRIVE_ID', 'id-archive'], ['DIAG_EMAIL', 'responsable@exemple.test']]));
  M.ajouter('GARDES_2026', grilleGardes(2026));
  M.ajouter('INDISPOS_2026', [['I'], ['I'], ['ID'].concat(datesPlanning(2026))].concat(MARS.map(id => [id])));
  M.ajouter('AFFECTATIONS_2026', [['ID', 'SECTEUR']].concat(MARS.map(id => [id, 'BLOC'])));
  M.ajouter('STATS_GARDES_2026', [['MEDECIN', 'TOTAL G', 'NOEL/AN', 'PART EXACTE']].concat(MARS.map((id, k) => [id, 60, 0, k === 1 ? 54.4 : 60.7])));
  /* (lot C, 15/11/2026) Ce que le classeur maître ne doit plus garder après la clôture */
  M.ajouter('REA1_2026', [['Du', 'REA 1'], ['2026-03-02', 'MAR01']]);
  M.ajouter('FETES_2026', [['DATE', 'MAR'], ['2026-12-24', 'MAR03']]);
  M.ajouter('LIBERAL_2025', [['ID', 'DATE_CONSULT', 'DATE_BLOC', 'MAR_ID'], ['L1', '2025-11-02', '2025-11-04', 'MAR01']]);
  M.ajouter('LIBERAL_CA_2025', [['MOIS', 'MAR_ID'], ['2025-12', 'MAR01']]);
  M.ajouter('LIBERAL_2026', [['ID', 'DATE_CONSULT', 'DATE_BLOC', 'MAR_ID'], ['L2', '2026-12-20', '2026-12-28', 'MAR01']]);
  M.ajouter('ECHANGES', [['ID', 'CREE_LE', 'TYPE', 'ANNEE', 'DATE', 'DATE2', 'DEMANDEUR', 'RECEVEUR', 'ETAT', 'REPONDU_LE', 'RAPPEL_LE', 'INFO'],
    ['E1', '2026-05-01T10:00', 'don', '2026', '2026-05-10', '', 'MAR01', 'MAR02', 'acceptee', '2026-05-01T11:00', '', ''],
    ['E2', '2026-12-28T10:00', 'don', '2026', '2027-01-02', '', 'MAR03', 'MAR04', 'attente', '', '', ''],
    ['E3', '2026-11-20T10:00', 'echange', '2027', '2027-02-01', '2027-02-08', 'MAR05', 'MAR06', 'refusee', '2026-11-20T12:00', '', '']]);
  M.ajouter('TP_DEMANDES', [['ANNEE', 'DATE', 'MAR', 'QUAND'], [2026, '2026-06-01', 'MAR02', 'x'], [2027, '2027-03-01', 'MAR02', 'y']]);
  M.ajouter('TP_FERMES', [['ANNEE', 'DATE', 'PAR', 'QUAND'], [2026, '2026-07-14', 'COMITE', 'x']]);
  M.ajouter('ABSENCES_LONGUES', [['MAR_ID', 'DATE_DEBUT', 'DATE_FIN', 'POSE_LE', 'CIBLE_PLEINE'],
    ['MAR04', '2026-02-01', '2026-04-30', 'x', ''],
    ['MAR05', '2026-11-01', '2027-02-07', 'x', ''],
    ['MAR06', '2027-03-01', '2027-04-01', 'x', 'OUI']]);
  /* (27/11/2026) Les cinq onglets nés après la clôture du 15/11. Premier lundi de 2027 : 04/01/2027. */
  if (!opts.sansRecents) {
    M.ajouter('PLANNING_NOTES', [['DATE', 'TYPE', 'DEMI', 'TEXTE'], ['2026-12-30', 'jour', '', 'note de 2026'], ['2027-01-03', 'jour', '', 'dimanche encore dans 2026'], ['2027-01-04', 'jour', '', 'premier lundi 2027']]);
    M.ajouter('CPA_SALLES', [['DATE', 'PER', 'MAR', 'SALLE', 'MAJ'], ['2026-12-10', 'M', 'MAR01', 'S1', 'x'], ['2027-01-12', 'M', 'MAR02', 'S2', 'y']]);
    M.ajouter('PATIENTS_LIB', [['ID', 'MAR', 'DATE_CONSULT', 'PER', 'DATE_BLOC', 'NB', 'CONFIE_A', 'MAJ'],
      ['P1', 'MAR01', '2026-11-02', 'M', '2026-11-20', 1, '', 'x'],
      ['P2', 'MAR01', '2026-12-18', 'M', '2027-01-11', 2, '', 'x'],      // vu en décembre, opéré en janvier : reste
      ['P3', 'MAR02', '2026-12-20', 'A', '', 1, '', 'x'],                // pas de date opératoire : la consultation décide
      ['P4', 'MAR02', '2027-01-08', 'M', '2027-01-15', 1, '', 'x'],
      ['P5', 'MAR03', '', 'M', '', 1, '', 'x']]);                        // aucune date lisible : reste
    M.ajouter('CPA_EXPORT', [['DATE_CONSULT', 'PER', 'SALLE', 'SECTEUR', 'DATE_BLOC', 'NB', 'IMPORT'],
      ['2026-12-01', 'M', 'S1', 'BLOC', '2026-12-15', 1, 'i1'], ['2026-12-22', 'M', 'S1', 'BLOC', '2027-01-06', 1, 'i1'], ['2027-01-05', 'A', 'S2', 'BLOC', '2027-01-19', 1, 'i2']]);
    M.ajouter('VERIF_PREVENUS', [['CLE', 'LE', 'PAR'], ['tp_tendu|MAR01|2026-06-01', '2026-05-20', 'COMITE'], ['sans_g|EQUIPE|2027-01-02', '2026-12-30', 'COMITE'],
      ['recup|MAR02|2026', '2026-11-01', 'COMITE'], ['tp_tendu|MAR03|2027-02-01', '2026-11-20', 'COMITE'], ['recup|MAR04|2027', '2026-11-21', 'COMITE']]);
  }
  if (!opts.pasDe2027) {
    M.ajouter('INDISPOS_2027', [['I'], ['I'], ['ID'].concat(datesPlanning(2027))].concat(MARS.map(id => [id])));
    M.ajouter('GARDES_2027', grilleGardes(2027));
    M.ajouter('STATS_GARDES_2027', [['MEDECIN', 'TOTAL G']].concat(MARS.map(id => [id, 61])));
    M.ajouter('LIENS_R_2027', [['SAMEDI', 'MAR', 'R']]);
  }
  M.ajouter('HISTORIQUE', [['ID', 'ANNEE', 'TOTAL']]);
  M.ajouter('PLANNING_OVERRIDES', [['DATE', 'MAR', 'SECTEUR'], ['2026-03-02', 'MAR01', 'REA'], ['2027-01-02', 'MAR03', 'REA'], ['2027-02-01', 'MAR02', 'BLOC']]);
  /* (09/12/2026) Ce que la clôture range en plus. Premier lundi de 2027 : 04/01/2027 ; les traces des 14 derniers jours (depuis le 21/12/2026) restent. */
  if (!opts.sansLot0912) {
    M.ajouter('TRACES', [['QUAND', 'ANNEE', 'QUOI', 'MAR', 'JOUR', 'JOUR2', 'AUTRE_MAR', 'PAR', 'DETAIL'],
      ['2026-11-10 19:15:25', 2026, 'vacances posées', 'MAR01', '2026-12-24', '', '', 'MAR01', 't1'],
      ['2026-12-20 23:59:00', 2027, 'vacances posées', 'MAR02', '2027-02-15', '', '', 'MAR02', 't2'],
      ['2026-12-21 08:00:00', 2027, 'vacances retirées', 'MAR02', '2027-02-15', '', '', 'MAR02', 't3'],
      ['2027-01-04 00:10:00', 2027, 'TP posé', 'MAR03', '2027-01-20', '', '', 'comité', 't4']]);
    M.ajouter('STAFFS', [['DATE', 'HEURE', 'THÈME', 'INTERVENANT', 'LIEU'],
      ['18/12/2026', '8h', 'Staff de décembre', 'MAR01', ''], [new Date(2026, 5, 4), '', 'Staff de juin', 'MAR02', ''],
      ['08/01/2027', '8h', 'Staff de janvier', 'MAR03', ''], ['', '', 'Staff sans date', '', '']]);
    M.ajouter('RELIQUATS', [['MAR', 'ANNEE', 'JOURS', 'ORIGINE'], ['MAR01', 2024, 3, 'ancien'], ['MAR02', 2025, 2, 'sert encore au décompte 2026'], ['MAR03', 2026, 1, 'saisi']]);
    M.ajouter('VEILLE_ARCHIVE', [['PMID', 'DATE_PUB', 'TITRE'], ['701', '2026-02-16', 'Article A'], ['702', '2026-04-03', 'Article B']]);
  }
  if (opts.homonyme) A.ajouter('GARDES_2026', [['ancienne copie d\'essai']]);

  const journal = { copies: [], drive: [], mails: [], miroir: [], logs: [] };
  const dossier = { getFiles: () => { let i = 0; const f = journal.copies.map(c => ({ getDateCreated: () => c.quand })); return { hasNext: () => i < f.length, next: () => f[i++] }; } };
  const ctx = {
    console, JSON, Date: opts.Date || Date, Math, Number, String, Object, Array, Set, Error, isNaN, parseInt,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => M,
      openById: id => { if (opts.archiveKO) throw new Error('accès refusé (simulation)'); if (id !== 'id-archive') throw new Error('id inconnu'); return A; },
      flush: () => {},
      getUi: () => { throw new Error('pas d\'interface'); },
    },
    DriveApp: {
      getFoldersByName: () => { let pris = false; return { hasNext: () => !pris, next: () => { pris = true; return dossier; } }; },
      createFolder: () => dossier,
      getFileById: () => ({ makeCopy: (nom) => {
        if (opts.copieKO) throw new Error('quota Drive dépassé (simulation)');
        journal.copies.push({ nom, quand: new Date(), maitre: Object.keys(M.feuilles).sort() }); return { getName: () => nom };
      } }),
    },
    MailApp: { sendEmail: (dest, sujet, corps) => journal.mails.push({ dest, sujet, corps }) },
    Utilities: { formatDate: (d, tz, f) => (d instanceof Date ? d.toISOString().slice(0, 16) : String(d)) },
    Logger: { log: () => {} },
    ContentService: { createTextOutput: t => ({ texte: t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    logAction: m => journal.logs.push(m),
    savePlanningToDrive: (nom) => journal.drive.push(nom),
    _jsonFilesByName_: nom => (nom === 'planning_2026.json' ? ['f'] : []),
    _miroirNoterPoussee_: (f, a) => journal.miroir.push(a),
    viderCacheConfig: () => {}, _configReset_: () => {},
    getActiveYear: () => { const l = M.getSheetByName('CONFIG').lignes.find(r => r[0] === 'ANNEE_ACTIVE'); return l ? Number(l[1]) : 2026; },
    buildDateToCol: (data) => { const m = {}; (data[2] || []).forEach((v, c) => { if (c && v) m[String(v)] = c; }); return m; },
    reconstruireDatesHeaders: (data) => (data[2] || []).slice(1),
    BACKUP_FOLDER_NAME: 'Planning-Med-Backups',
    ARCHIVE_SS_ID: opts.sansArchiveId ? '' : 'id-archive',
    _deny: () => ({ texte: '{"success":false,"error":"Accès refusé"}' }),
    /* La vraie porte (_droitMaintenance_, equipe.gs) a son banc (banc_maintenance.js) :
       ici, seul le responsable (MAR « RESP ») l'a. */
    _droitMaintenance_: u => !!u && u.role === 'mar' && u.id === 'RESP',
    _error: m => ({ texte: JSON.stringify({ success: false, error: m }) }),
  };
  /* computeStatsLive (code.gs) a son propre banc ; ici, un comptage simple des G / G2
     de la grille, où qu'elle soit (classeur principal ou archive). */
  ctx.computeStatsLive = function (year) {
    const ss = ctx._ssWithSheet('GARDES_' + year); if (!ss) throw new Error('GARDES_' + year + ' introuvable');
    const d = ss.getSheetByName('GARDES_' + year).getDataRange().getValues();
    return d.slice(3).map(r => { const v = r.slice(1); const n = x => v.filter(c => c === x).length;
      return { medecin: r[0], total: n('G') + n('G2'), g: n('G'), g2: n('G2'), lun: 0, mar: 0, mer: 0, jeu: 0, ven: 0, sat: 3, dim: 2, vd: 0, vjf: 0, jf: 1, recupR: 0, h18: 0 }; });
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const code = [
    extraireFonction(path.join(GAS, 'code.gs'), 'getPremierJourPlanning'),
    extraireFonction(path.join(GAS, 'code.gs'), '_ssWithSheet'),
    extraireFonction(path.join(GAS, 'generateur_gardes.gs'), 'archiveMoveTabs_'),
    extraireFonction(path.join(GAS, 'setup_annee.gs'), '_clotureBilan_'),
    SRC_SETUP.slice(SRC_SETUP.indexOf(MARQUE) - 80),
    extraireFonction(path.join(GAS, 'Indispos.gs'), '_act_archiveYear'),
    extraireFonction(path.join(GAS, 'Indispos.gs'), '_act_cloturerAnnee'),
    extraireFonction(path.join(GAS, 'Indispos.gs'), '_act_clotureVerifier'),
    extraireFonction(path.join(GAS, 'Indispos.gs'), '_act_setActiveYear'),
    extraireFonction(path.join(GAS, 'indisponibilites.gs'), '_act_clearIndisposYear'),
  ].join('\n');
  vm.runInContext(code, ctx);
  require('./stubs').socleReliquats(ctx);   // (26/11/2026) la clôture fige le reliquat de vacances (2026 : saisi à la main, rien à calculer)
  const jour = opts.jour || new Date(2027, 0, 4, 9, 0);
  ctx._clotureMaintenant_ = () => new Date(jour.getTime());
  const photo = () => JSON.stringify([M.feuilles, A.feuilles].map(c => Object.keys(c).sort().map(n => [n, c[n].lignes])));
  const cfg = cle => (M.getSheetByName('CONFIG').lignes.find(r => r[0] === cle) || [])[1];
  return { M, A, ctx, journal, photo, cfg };
}
const RESP = { role: 'mar', id: 'RESP' };      // le responsable, page Maintenance
const COMITE = { role: 'admin' };              // le code partagé du comité
const action = (w, nom, payload, user) => JSON.parse(w.ctx['_act_' + nom]({ payload: payload || {}, user: user || RESP, action: nom }).texte);

console.log('═══ A. Clôture normale, lundi 04/01/2027 ═══');
{
  const w = monde();
  const r = w.ctx.cloturerAnnee_(2026);
  V('la clôture réussit', r.success === true, r.message);
  V('année active : 2027, relue dans CONFIG', w.cfg('ANNEE_ACTIVE') === 2027, w.cfg('ANNEE_ACTIVE'));
  V('les 4 onglets 2026 ont quitté le classeur principal',
    ['GARDES_2026', 'INDISPOS_2026', 'AFFECTATIONS_2026', 'STATS_GARDES_2026'].every(n => !w.M.getSheetByName(n)));
  V('…et sont dans l\'archive, sous leur nom, avec toutes leurs lignes',
    ['GARDES_2026', 'INDISPOS_2026', 'AFFECTATIONS_2026', 'STATS_GARDES_2026'].every(n => w.A.getSheetByName(n))
    && w.A.getSheetByName('GARDES_2026').lignes.length === 3 + MARS.length);
  V('2027 n\'a pas bougé (gardes, statistiques, récupérations)',
    ['GARDES_2027', 'STATS_GARDES_2027', 'INDISPOS_2027', 'LIENS_R_2027'].every(n => w.M.getSheetByName(n)) && !w.A.getSheetByName('GARDES_2027'));
  const h = w.M.getSheetByName('HISTORIQUE').lignes.filter(l => l[1] === 2026);
  V('HISTORIQUE : une ligne 2026 par MAR', h.length === MARS.length, h.length);
  V('campagne d\'indisponibilités fermée', w.cfg('INDISPOS_ACTIVE') === undefined);
  V('UNE copie de sécurité, faite AVANT toute modification',
    w.journal.copies.length === 1 && w.journal.copies[0].maitre.includes('GARDES_2026'), w.journal.copies.map(c => c.nom));
  V('elle ne porte pas le nom « Backup… » (la rotation hebdomadaire ne l\'effacera pas)', !/^Backup/.test(w.journal.copies[0].nom));
  V('sauvegardes Drive : bilan, grille et indisponibilités 2026',
    ['archives_stats_2026.json', 'archives_gardes_2026.json', 'archives_indispos_2026.json'].every(n => w.journal.drive.includes(n)), w.journal.drive);
  const an = v => (v instanceof Date ? v.getFullYear() : Number(String(v).slice(0, 4)));
  const po = w.M.getSheetByName('PLANNING_OVERRIDES').lignes.slice(1).filter(l => l[0]);
  V('retouches quotidiennes : celles de 2026 ont quitté le classeur principal, 2027 gardée', po.length === 1 && an(po[0][0]) === 2027, po);
  V('contrôle d\'après : tout au vert', Array.isArray(r.apres) && r.apres.length >= 7 && r.apres.every(c => c.niveau === 'ok'), r.apres);
  V('il vérifie que les statistiques 2026 restent trouvables pour les gardes 2028',
    r.apres.some(c => /Statistiques 2026 retrouvables pour les gardes 2028/.test(c.texte)));
  V('un mail de compte rendu part au responsable', w.journal.mails.length === 1 && /✅ Clôture 2026/.test(w.journal.mails[0].sujet), w.journal.mails.map(m => m.sujet));
  V('la copie rapide des écrans est prévenue pour 2026 ET 2027', w.journal.miroir.includes(2026) && w.journal.miroir.includes(2027), w.journal.miroir);
  V('le compte rendu ne contient aucune initiale de MAR', !/MAR0\d/.test(r.message), r.message);

  console.log('═══ B. Relancer une clôture faite ═══');
  const avant = w.photo();
  const r2 = w.ctx.cloturerAnnee_(2026);
  V('réponse : succès, « déjà clôturée »', r2.success === true && r2.dejaFaite === true, r2.message);
  V('rien n\'a changé dans les deux classeurs', w.photo() === avant);
  V('pas de seconde copie de sécurité, pas de second mail', w.journal.copies.length === 1 && w.journal.mails.length === 1);
}

console.log('═══ C. Trop tôt : le dimanche 03/01/2027 ═══');
{
  const w = monde({ jour: new Date(2027, 0, 3, 22, 0) });
  const avant = w.photo();
  const r = w.ctx.cloturerAnnee_(2026);
  V('refusée', r.success === false && /n'a pas encore commencé/.test(r.error), r.error);
  V('le refus donne la date et dit que rien n\'a été fait', /sera possible à partir du/.test(r.error) && /Aucune modification n'a été faite/.test(r.error));
  V('la date est écrite en français : « lundi 4 janvier 2027 »', /à partir du lundi 4 janvier 2027 \(dans 1 jour/.test(r.error), r.error);
  V('rien n\'a changé, aucune copie, aucun mail', w.photo() === avant && !w.journal.copies.length && !w.journal.mails.length);
}

console.log('═══ D. Depuis l\'éditeur Apps Script : archiveYear(2027) le 15/11/2026 ═══');
{
  const w = monde({ jour: new Date(2026, 10, 15, 12, 0) });
  w.M.ajouter('INDISPOS_2028', [['I']]); w.M.ajouter('GARDES_2028', [['G']]); w.M.ajouter('STATS_GARDES_2028', [['M'], ['MAR01']]);
  const avant = w.photo();
  const t = w.ctx.archiveYear(2027);
  V('refusée par les mêmes garde-fous que le portail', /n'a pas encore commencé/.test(t), t.slice(0, 120));
  V('GARDES_2027 est toujours dans le classeur principal, rien n\'a bougé', w.M.getSheetByName('GARDES_2027') && w.photo() === avant);
}

console.log('═══ E. Ligne ANNEE_ACTIVE absente de CONFIG ═══');
{
  const w = monde({ sansAnneeActive: true });
  const avant = w.photo();
  const r = w.ctx.cloturerAnnee_(2026);
  V('refusée avant d\'agir', r.success === false && /ANNEE_ACTIVE manque/.test(r.error), r.error);
  V('rien n\'a changé, aucune copie', w.photo() === avant && !w.journal.copies.length);
  const s = action(w, 'setActiveYear', { year: 2027 });
  V('setActiveYear ne répond plus « succès » sans avoir rien écrit', s.success === false && /ANNEE_ACTIVE/.test(s.error), s);
}

console.log('═══ F. Un onglet GARDES_2026 existe déjà dans l\'archive ═══');
{
  const w = monde({ homonyme: true });
  const avant = w.photo();
  const r = w.ctx.cloturerAnnee_(2026);
  V('refusée, l\'onglet est nommé', r.success === false && /GARDES_2026/.test(r.error) && /Rien ne sera écrasé/.test(r.error), r.error);
  V('l\'onglet de l\'archive est intact, rien n\'a bougé', w.A.getSheetByName('GARDES_2026').lignes[0][0] === 'ancienne copie d\'essai' && w.photo() === avant);
}

console.log('═══ G. Copie de sécurité impossible ═══');
{
  const w = monde({ copieKO: true });
  const avant = w.photo();
  const r = w.ctx.cloturerAnnee_(2026);
  V('la clôture s\'arrête', r.success === false && /Copie de sécurité impossible/.test(r.error), r.error);
  V('rien n\'a été touché', w.photo() === avant && w.cfg('ANNEE_ACTIVE') === 2026);
}

console.log('═══ H. Coupure au milieu du déplacement, puis reprise ═══');
{
  const w = monde();
  const vrai = w.M.getSheetByName('STATS_GARDES_2026').copyTo;
  let panne = true;
  w.M.getSheetByName('STATS_GARDES_2026').copyTo = function (dest) { if (panne) throw new Error('délai dépassé (simulation)'); return vrai.call(this, dest); };
  let r = null, leve = '';
  try { r = w.ctx.cloturerAnnee_(2026); } catch (e) { leve = e.message; }
  V('la panne est rapportée (pas de faux succès)', !leve && r && r.success === false, leve || (r && r.message));
  V('l\'année active n\'a PAS basculé', w.cfg('ANNEE_ACTIVE') === 2026);
  V('le message dit quoi faire : relancer', r && /relancer la clôture/.test(r.error), r && r.error);
  V('STATS_GARDES_2026 est toujours dans le classeur principal', !!w.M.getSheetByName('STATS_GARDES_2026'));
  panne = false;
  const r2 = w.ctx.cloturerAnnee_(2026);
  V('la relance termine la clôture', r2.success === true && w.cfg('ANNEE_ACTIVE') === 2027, r2.message);
  V('HISTORIQUE n\'est pas doublé', w.M.getSheetByName('HISTORIQUE').lignes.filter(l => l[1] === 2026).length === MARS.length);
  V('tout est à l\'archive', ['GARDES_2026', 'STATS_GARDES_2026'].every(n => w.A.getSheetByName(n) && !w.M.getSheetByName(n)));
}

console.log('═══ I. J. Archive inaccessible · 2027 pas générée ═══');
{
  const w = monde({ archiveKO: true }); const avant = w.photo();
  const r = w.ctx.cloturerAnnee_(2026);
  V('archive inaccessible : refusée, rien touché', r.success === false && /archive inaccessible/i.test(r.error) && w.photo() === avant, r.error);
  const w2 = monde({ pasDe2027: true }); const avant2 = w2.photo();
  const r2 = w2.ctx.cloturerAnnee_(2026);
  V('2027 pas générée : refusée, rien touché', r2.success === false && /2027 pas prête/.test(r2.error) && w2.photo() === avant2, r2.error);
}

console.log('═══ K. Répétition à blanc ═══');
{
  const w = monde({ jour: new Date(2026, 11, 15, 10, 0) });   // en décembre : la répétition marche, la clôture non
  const avant = w.photo();
  const v = action(w, 'clotureVerifier', { year: 2026 });
  V('elle répond, et dit que la date bloque encore', v.success === true && v.peutClore === false
    && v.controles.some(c => c.niveau === 'bloquant' && /n'a pas encore commencé/.test(c.texte)), v.controles);
  V('les autres contrôles sont au vert', v.controles.filter(c => c.niveau === 'bloquant').length === 1);
  V('le bilan 2026 : une ligne par MAR, total, week-ends, fériés, Noël/An',
    v.bilan && v.bilan.mars.length === MARS.length && v.bilan.mars.every(m => 'total' in m && 'weekends' in m && 'feries' in m && 'noelAn' in m), v.bilan);
  const f = v.bilan.fetes;
  V('qui était de garde les 24/12, 25/12, 31/12 et 01/01', ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01'].every(d => f[d] && f[d].length === 2), f);
  V('RIEN n\'a été écrit, aucune copie, aucun mail', w.photo() === avant && !w.journal.copies.length && !w.journal.mails.length);
  const w2 = monde(); const v2 = action(w2, 'clotureVerifier', { year: 2026 });
  V('le 04/01/2027, la répétition donne le feu vert', v2.peutClore === true, v2.controles);
}

console.log('═══ L. L\'écran actuel (trois appels) passe par la même clôture ═══');
{
  const w = monde();
  const a = action(w, 'archiveYear', { year: 2026 });
  const b = action(w, 'setActiveYear', { year: 2027 });
  const c = action(w, 'clearIndisposYear', {});
  V('archiveYear : succès, et l\'année a DÉJÀ basculé dans ce même appel', a.success === true && a.etapes.length >= 5, a.message);
  V('setActiveYear puis clearIndisposYear : succès, rien de plus à faire', b.success === true && c.success === true, [b, c]);
  V('état final identique à la clôture en un geste', w.cfg('ANNEE_ACTIVE') === 2027 && !w.M.getSheetByName('GARDES_2026') && w.cfg('INDISPOS_ACTIVE') === undefined);
}

console.log('═══ O. Lot C : le classeur maître ne garde que l\'année en cours et la suivante ═══');
{
  const w = monde();
  const v = action(w, 'clotureVerifier', { year: 2026 });
  V('répétition : elle annonce les lignes qui partiront, onglets récents (27/11/2026) et lot du 09/12/2026 compris', v.controles.some(c => /Lignes 2026 qui partiront à l'archive : ECHANGES \(1\), TP_DEMANDES \(1\), TP_FERMES \(1\), ABSENCES_LONGUES \(1\), PLANNING_NOTES \(2\), CPA_SALLES \(1\), PATIENTS_LIB \(2\), CPA_EXPORT \(1\), VERIF_PREVENUS \(3\), TRACES \(2\), PLANNING_OVERRIDES \(2\), STAFFS \(2\), RELIQUATS \(1\), VEILLE_ARCHIVE \(2\)/.test(c.texte)), v.controles.map(c => c.texte));
  V('…et la répétition n\'a rien déplacé', w.M.getSheetByName('PLANNING_NOTES').lignes.length === 4 && !w.A.getSheetByName('PLANNING_NOTES'));
  V('répétition : le bilan donne la part et les jours de TP', v.bilan.mars.find(m => m.id === 'MAR02').part === 54.4 && v.bilan.mars.find(m => m.id === 'MAR02').joursTp === 3, v.bilan.mars.find(m => m.id === 'MAR02'));
  const r = w.ctx.cloturerAnnee_(2026);
  V('la clôture réussit', r.success === true, r.message);
  V('REA1_2026 et FETES_2026 sont partis à l\'archive', !w.M.getSheetByName('REA1_2026') && !w.M.getSheetByName('FETES_2026') && w.A.getSheetByName('REA1_2026') && w.A.getSheetByName('FETES_2026'));
  V('le libéral de l\'année PRÉCÉDENTE part (2025)…', !w.M.getSheetByName('LIBERAL_2025') && !w.M.getSheetByName('LIBERAL_CA_2025') && !!w.A.getSheetByName('LIBERAL_2025'));
  V('…celui de 2026 reste (relevé de décembre encore à saisir)', !!w.M.getSheetByName('LIBERAL_2026') && !w.A.getSheetByName('LIBERAL_2026'));
  const ids = n => w.M.getSheetByName(n).lignes.slice(1).filter(l => String(l[0]).trim()).map(l => String(l[0]));
  const idsA = n => (w.A.getSheetByName(n) ? w.A.getSheetByName(n).lignes.slice(1).filter(l => String(l[0]).trim()).map(l => String(l[0])) : []);
  V('ECHANGES : l\'échange 2026 terminé est parti, la demande en attente et 2027 restent', JSON.stringify(ids('ECHANGES')) === '["E2","E3"]' && JSON.stringify(idsA('ECHANGES')) === '["E1"]', [ids('ECHANGES'), idsA('ECHANGES')]);
  V('…l\'onglet d\'archive a le même en-tête', w.A.getSheetByName('ECHANGES').lignes[0].join() === w.M.getSheetByName('ECHANGES').lignes[0].join());
  V('TP_DEMANDES : 2026 partie, 2027 reste', ids('TP_DEMANDES').length === 1 && Number(ids('TP_DEMANDES')[0]) === 2027 && idsA('TP_DEMANDES').length === 1);
  V('TP_FERMES : 2026 partie', ids('TP_FERMES').length === 0 && idsA('TP_FERMES').length === 1);
  V('ABSENCES_LONGUES : la terminée part, celle à cheval et la future restent', JSON.stringify(ids('ABSENCES_LONGUES')) === '["MAR05","MAR06"]' && JSON.stringify(idsA('ABSENCES_LONGUES')) === '["MAR04"]', [ids('ABSENCES_LONGUES'), idsA('ABSENCES_LONGUES')]);
  /* (27/11/2026) Les cinq onglets récents : même règle, « avant le premier lundi de 2027 » (04/01/2027). */
  const iso = x => (x instanceof Date ? x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') : String(x));   // la feuille simulée rend parfois une date
  const col = (cl, n, k) => (cl.getSheetByName(n) ? cl.getSheetByName(n).lignes.slice(1).filter(l => l.some(x => String(x).trim())).map(l => iso(l[k])) : []);
  V('PLANNING_NOTES : les notes de 2026 partent, dimanche 03/01 compris ; celle du lundi 04/01/2027 reste',
    JSON.stringify(col(w.M, 'PLANNING_NOTES', 3)) === '["premier lundi 2027"]' && col(w.A, 'PLANNING_NOTES', 3).length === 2, [col(w.M, 'PLANNING_NOTES', 3), col(w.A, 'PLANNING_NOTES', 3)]);
  V('CPA_SALLES : le rattachement de décembre part, celui de janvier reste', JSON.stringify(col(w.M, 'CPA_SALLES', 2)) === '["MAR02"]' && JSON.stringify(col(w.A, 'CPA_SALLES', 2)) === '["MAR01"]');
  V('PATIENTS_LIB : vu ET opéré en 2026, ou vu en 2026 sans date opératoire → partent',  JSON.stringify(col(w.A, 'PATIENTS_LIB', 0)) === '["P1","P3"]', col(w.A, 'PATIENTS_LIB', 0));
  V('…vu en décembre et opéré en janvier, tout 2027, ou sans aucune date lisible → restent', JSON.stringify(col(w.M, 'PATIENTS_LIB', 0)) === '["P2","P4","P5"]', col(w.M, 'PATIENTS_LIB', 0));
  V('CPA_EXPORT : même règle (la plus tardive des deux dates)', col(w.M, 'CPA_EXPORT', 0).join() === '2026-12-22,2027-01-05' && col(w.A, 'CPA_EXPORT', 0).join() === '2026-12-01', [col(w.M, 'CPA_EXPORT', 0), col(w.A, 'CPA_EXPORT', 0)]);
  V('VERIF_PREVENUS : les cases « Prévenu » de 2026 partent (date avant le 04/01/2027, ou année 2026)',
    JSON.stringify(col(w.A, 'VERIF_PREVENUS', 0)) === '["tp_tendu|MAR01|2026-06-01","sans_g|EQUIPE|2027-01-02","recup|MAR02|2026"]', col(w.A, 'VERIF_PREVENUS', 0));
  V('…celles de 2027 restent', JSON.stringify(col(w.M, 'VERIF_PREVENUS', 0)) === '["tp_tendu|MAR03|2027-02-01","recup|MAR04|2027"]', col(w.M, 'VERIF_PREVENUS', 0));
  V('les onglets d\'archive ont le même en-tête que l\'original', ['PLANNING_NOTES', 'CPA_SALLES', 'PATIENTS_LIB', 'CPA_EXPORT', 'VERIF_PREVENUS'].every(n => w.A.getSheetByName(n).lignes[0].join() === w.M.getSheetByName(n).lignes[0].join()));
  {
    const w0 = monde({ sansRecents: true });
    const r0 = w0.ctx.cloturerAnnee_(2026);
    V('classeur sans ces cinq onglets (jamais créés) : la clôture réussit quand même, sans les créer', r0.success === true && ['PLANNING_NOTES', 'CPA_SALLES', 'PATIENTS_LIB', 'CPA_EXPORT', 'VERIF_PREVENUS'].every(n => !w0.M.getSheetByName(n) && !w0.A.getSheetByName(n)), r0.message);
  }
  const H = w.M.getSheetByName('HISTORIQUE').lignes;
  V('HISTORIQUE : colonnes PART EXACTE et JOURS TP', H[0][18] === 'PART EXACTE' && H[0][19] === 'JOURS TP', H[0]);
  const h2 = H.find(l => l[0] === 'MAR02' && l[1] === 2026);
  V('…remplies pour l\'année : MAR02 part 54,4 et 3 jours de TP', h2 && h2[18] === 54.4 && h2[19] === 3, h2);
  V('le contrôle d\'après est vert, et vérifie aussi les nouveaux onglets', r.apres.every(c => c.niveau === 'ok'), r.apres);
  const avant = w.photo();
  const r2 = w.ctx.cloturerAnnee_(2026);
  V('relancer : « déjà clôturée », rien ne bouge', r2.success && r2.dejaFaite && w.photo() === avant);
}
{
  /* Coupure APRÈS l'ajout dans l'archive, AVANT la réécriture du maître : la relance ne double rien. */
  const w = monde();
  const sh = w.M.getSheetByName('TP_DEMANDES');
  const vraiGR = sh.getRange.bind(sh); let panne = true;
  sh.getRange = function (r, c, nr, nc) { const g = vraiGR(r, c, nr, nc); if (panne && r === 2) { const cc = g.clearContent; g.clearContent = function () { panne = false; throw new Error('coupure (simulation)'); }; } return g; };
  const r = w.ctx.cloturerAnnee_(2026);
  V('coupure au milieu des lignes : arrêt, l\'année active ne bascule pas', r.success === false && /rien ne sera doublé/.test(r.error) && w.cfg('ANNEE_ACTIVE') === 2026, r.error);
  const r2 = w.ctx.cloturerAnnee_(2026);
  const nA = w.A.getSheetByName('TP_DEMANDES').lignes.slice(1).filter(l => String(l[0]).trim()).length;
  V('relance : la clôture se termine et la ligne n\'est pas doublée dans l\'archive', r2.success === true && nA === 1, [r2.success, nA, r2.error, w.A.getSheetByName('TP_DEMANDES').lignes]);
}
{
  /* Le libéral d'une année close se lit dans l'archive (vrai code de portail.gs). */
  const w = monde();
  w.ctx.cloturerAnnee_(2026);
  const src = ['listLiberal', '_libSheetName', '_isoDate', '_libMoney_', '_libYearOf', '_todayISO_']
    .map(f => { try { return extraireFonction(path.join(GAS, 'portail.gs'), f); } catch (e) { return ''; } }).join('\n');
  vm.runInContext(src, w.ctx);
  const res = w.ctx.listLiberal({ year: 2025 }, { role: 'mar', id: 'MAR01' });
  V('« Mes patients lib » 2025, après archivage : les déclarations sont lues dans l\'archive', res.success && res.items.length === 1 && res.items[0].id === 'L1', res);
}

{
  /* Vu en production le 15/11/2026 : les statistiques 2026 n'ont pas PART EXACTE,
     seulement CIBLE ; la colonne Part restait vide. Et la répétition se taisait
     quand aucune ligne n'était à déplacer. */
  const w = monde();
  const st = w.M.getSheetByName('STATS_GARDES_2026');
  st.lignes = [['MEDECIN', 'CIBLE', 'TOTAL G', 'NOEL/AN']].concat(MARS.map((id, k) => [id, k === 1 ? 32.4 : 36, 60, 0]));
  ['ECHANGES', 'TP_DEMANDES', 'TP_FERMES', 'ABSENCES_LONGUES', 'PLANNING_NOTES', 'CPA_SALLES', 'PATIENTS_LIB', 'CPA_EXPORT', 'VERIF_PREVENUS', 'TRACES', 'PLANNING_OVERRIDES', 'STAFFS', 'RELIQUATS', 'VEILLE_ARCHIVE'].forEach(n => { const sh = w.M.getSheetByName(n); sh.lignes = [sh.lignes[0]]; });
  const v = action(w, 'clotureVerifier', { year: 2026 });
  V('sans PART EXACTE : la part du bilan vient de CIBLE (MAR02 : 32,4)', v.bilan.mars.find(m => m.id === 'MAR02').part === 32.4, v.bilan.mars.find(m => m.id === 'MAR02'));
  V('rien à déplacer : la répétition le dit', v.controles.some(c => /aucune à déplacer/.test(c.texte)), v.controles.map(c => c.texte));
  w.ctx.cloturerAnnee_(2026);
  const h2 = w.M.getSheetByName('HISTORIQUE').lignes.find(l => l[0] === 'MAR02' && l[1] === 2026);
  V('…et HISTORIQUE reçoit la même part', h2 && h2[18] === 32.4, h2);
}

console.log('═══ P. Lot du 09/12/2026 : traces, retouches archivées, staffs, reliquats, archive de la veille ═══');
{
  const w = monde();
  const iso = x => (x instanceof Date ? x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') : String(x));
  const col = (cl, n, k) => (cl.getSheetByName(n) ? cl.getSheetByName(n).lignes.slice(1).filter(l => l.some(x => String(x).trim())).map(l => iso(l[k])) : []);
  const r = w.ctx.cloturerAnnee_(2026);
  V('la clôture réussit, contrôle d\'après au vert', r.success === true && r.apres.every(c => c.niveau === 'ok'), r.message);
  V('TRACES : les lignes d\'avant le 21/12/2026 partent à l\'archive (même celle qui parle d\'un jour de 2027)', col(w.A, 'TRACES', 8).join() === 't1,t2', col(w.A, 'TRACES', 8));
  V('…les 14 derniers jours et le 04/01/2027 restent (le récap de la semaine les lit)', col(w.M, 'TRACES', 8).join() === 't3,t4', col(w.M, 'TRACES', 8));
  V('…l\'onglet d\'archive a le même en-tête', w.A.getSheetByName('TRACES').lignes[0].join() === 'QUAND,ANNEE,QUOI,MAR,JOUR,JOUR2,AUTRE_MAR,PAR,DETAIL');
  V('retouches quotidiennes : ARCHIVÉES, plus effacées — mars 2026 et le samedi 02/01/2027 (planning 2026)', col(w.A, 'PLANNING_OVERRIDES', 0).join() === '2026-03-02,2027-01-02' && col(w.A, 'PLANNING_OVERRIDES', 1).join() === 'MAR01,MAR03', col(w.A, 'PLANNING_OVERRIDES', 0));
  V('…celle de février 2027 reste au classeur principal', col(w.M, 'PLANNING_OVERRIDES', 0).join() === '2027-02-01', col(w.M, 'PLANNING_OVERRIDES', 0));
  V('…le compte rendu ne parle plus de retouches effacées', !/effacées|purgée/.test(r.message), r.message);
  V('STAFFS : les staffs passés partent (date « jj/mm/aaaa » ou cellule date)', col(w.A, 'STAFFS', 2).join() === 'Staff de décembre,Staff de juin', col(w.A, 'STAFFS', 2));
  V('…le staff de janvier 2027 et la ligne sans date restent', col(w.M, 'STAFFS', 2).join() === 'Staff de janvier,Staff sans date', col(w.M, 'STAFFS', 2));
  V('RELIQUATS : seule la ligne de plus d\'un an part (2024)', col(w.A, 'RELIQUATS', 0).join() === 'MAR01', col(w.A, 'RELIQUATS', 0));
  V('…2025 (décompte de 2026) et 2026 (janvier 2027) restent', col(w.M, 'RELIQUATS', 0).join() === 'MAR02,MAR03', col(w.M, 'RELIQUATS', 0));
  V('VEILLE_ARCHIVE : tous les articles sont dans le classeur d\'archive, en-tête compris', !!w.A.getSheetByName('VEILLE_ARCHIVE') && w.A.getSheetByName('VEILLE_ARCHIVE').lignes.map(l => l[0]).join() === 'PMID,701,702');
  V('…et l\'onglet a quitté le classeur principal', !w.M.getSheetByName('VEILLE_ARCHIVE'));
  // Relance : rien ne bouge
  const avant = JSON.stringify(['TRACES', 'PLANNING_OVERRIDES', 'STAFFS', 'RELIQUATS', 'VEILLE_ARCHIVE'].map(n => w.A.getSheetByName(n).lignes.length));
  const r2 = w.ctx.cloturerAnnee_(2026);
  V('relancer la clôture : rien n\'est doublé dans l\'archive', r2.success === true && JSON.stringify(['TRACES', 'PLANNING_OVERRIDES', 'STAFFS', 'RELIQUATS', 'VEILLE_ARCHIVE'].map(n => w.A.getSheetByName(n).lignes.length)) === avant, r2.message);
  // L'onglet de la veille renaît au classeur principal (archive inaccessible un lundi) : le rangement suivant le reverse sans doublon
  w.M.ajouter('VEILLE_ARCHIVE', [['PMID', 'DATE_PUB', 'TITRE'], ['702', '2026-04-03', 'Article B'], ['703', '2026-09-01', 'Article C']]);
  const rl = w.ctx._clotureLignes_(w.M, w.A, 2026, false).find(x => x.onglet === 'VEILLE_ARCHIVE');
  V('onglet de la veille revenu au classeur principal : reversé dans l\'archive sans doublon, puis retiré',
    rl.n === 2 && w.A.getSheetByName('VEILLE_ARCHIVE').lignes.map(l => l[0]).join() === 'PMID,701,702,703' && !w.M.getSheetByName('VEILLE_ARCHIVE'), [rl, w.A.getSheetByName('VEILLE_ARCHIVE').lignes.map(l => l[0])]);
  // Coupure après l'écriture dans l'archive, avant le retrait : rien n'est perdu, rien n'est doublé
  const w3 = monde();
  const vraie = w3.M.deleteSheet.bind(w3.M);
  w3.M.deleteSheet = sh => { if (sh.nom === 'VEILLE_ARCHIVE') throw new Error('coupure (simulation)'); return vraie(sh); };
  const c1 = w3.ctx.cloturerAnnee_(2026);
  V('coupure au retrait de l\'onglet de la veille : arrêt, l\'année active ne bascule pas, les articles sont déjà dans l\'archive',
    c1.success === false && w3.cfg('ANNEE_ACTIVE') === 2026 && w3.A.getSheetByName('VEILLE_ARCHIVE').lignes.length === 3, c1.message);
  w3.M.deleteSheet = vraie;
  const c2 = w3.ctx.cloturerAnnee_(2026);
  V('relance : la clôture se termine, 2 articles dans l\'archive (pas 4), onglet retiré', c2.success === true && w3.A.getSheetByName('VEILLE_ARCHIVE').lignes.length === 3 && !w3.M.getSheetByName('VEILLE_ARCHIVE'), c2.message);
  // Classeur sans ces onglets : la clôture passe comme avant
  const w4 = monde({ sansLot0912: true });
  V('sans TRACES, STAFFS, RELIQUATS ni VEILLE_ARCHIVE : la clôture réussit quand même', w4.ctx.cloturerAnnee_(2026).success === true);
}

console.log('═══ N. Le code du comité est refusé (15/11/2026 : page Maintenance seulement) ═══');
{
  const w = monde();
  const avant = w.photo();
  const refus = ['clotureVerifier', 'cloturerAnnee', 'archiveYear', 'setActiveYear', 'clearIndisposYear']
    .map(n => [n, action(w, n, { year: n === 'setActiveYear' ? 2027 : 2026 }, COMITE)]);
  V('les cinq actions refusent le code comité', refus.every(([, r]) => r.success === false && r.error === 'Accès refusé'), refus.map(([n, r]) => n + ':' + r.success));
  V('…et rien n\'a bougé, aucune copie, aucun mail', w.photo() === avant && !w.journal.copies.length && !w.journal.mails.length);
  V('un autre MAR (sans le droit Maintenance) est refusé aussi', action(w, 'cloturerAnnee', { year: 2026 }, { role: 'mar', id: 'AUTRE' }).success === false && w.photo() === avant);
  V('le responsable, lui, passe', action(w, 'cloturerAnnee', { year: 2026 }).success === true && w.cfg('ANNEE_ACTIVE') === 2027);
}

console.log('═══ M. Le code ═══');
{
  const tout = fs.readdirSync(GAS).filter(f => f.endsWith('.gs') && f !== 'dev.gs').map(lire).join('\n');
  V('plus aucun lanceur d\'essai (TEST_W3_reel, TEST_W3_safe, TEST_W2, W2_2026, W1_2028, TEST_run)',
    !/function (TEST_W3_reel|TEST_W3_safe|TEST_W2|W2_2026|W1_2028|TEST_run|TEST_remplirIndispos)\s*\(/.test(tout));
  V('setup_annee.gs n\'efface plus jamais un onglet de l\'archive', !/arch\.deleteSheet/.test(SRC_SETUP));
  V('archiveYear (éditeur) passe par cloturerAnnee_', /function archiveYear\(year\) \{[\s\S]{0,120}cloturerAnnee_\(year\)/.test(SRC_SETUP));
  V('l\'action archiveYear aussi', /cloturerAnnee_\(yearToArchive\)/.test(lire('Indispos.gs')));
  V('cloturerAnnee est une écriture sous verrou', /WRITE_ACTIONS_LOCK = new Set\(\[[\s\S]*'cloturerAnnee'[\s\S]*?\]\)/.test(lire('Indispos.gs')));
}

console.log('═══ Contre-preuves : l\'ancien code (4fec50a) rejoué ═══');
{
  let ancien = null;
  try { ancien = { ind: execSync('git show 4fec50a:gas/Indispos.gs', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString(),
                   set: execSync('git show 4fec50a:gas/setup_annee.gs', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString() }; } catch (e) { ancien = null; }
  V('l\'historique du dépôt est disponible (clone complet)', !!ancien);
  if (ancien) {
    const tmp = (nom, src) => { const f = path.join(require('os').tmpdir(), 'cloture_' + process.pid + '_' + nom); fs.writeFileSync(f, src); return f; };
    const fInd = tmp('Indispos.gs', ancien.ind), fSet = tmp('setup_annee.gs', ancien.set);
    // 1. L'ancien setActiveYear, ligne absente : il répondait succès
    {
      const w = monde({ sansAnneeActive: true });
      vm.runInContext(extraireFonction(fInd, '_act_setActiveYear'), w.ctx);
      const s = action(w, 'setActiveYear', { year: 2027 }, COMITE);
      V('ANCIEN setActiveYear : « succès » sans rien écrire — le test sait le voir', s.success === true && w.cfg('ANNEE_ACTIVE') === undefined, s);
    }
    // 2. L'ancien archiveYear lancé depuis l'éditeur en novembre 2026 : il archivait 2027
    {
      const w = monde({ jour: new Date(2026, 10, 15, 12, 0) });
      vm.runInContext(extraireFonction(fSet, 'archiveYear'), w.ctx);
      try { w.ctx.archiveYear(2027, true); } catch (e) {}
      V('ANCIEN archiveYear(2027) depuis l\'éditeur : GARDES_2027 sortait du classeur — le test sait le voir',
        !w.M.getSheetByName('GARDES_2027') && !!w.A.getSheetByName('GARDES_2027'));
    }
    // 3. L'ancien refus de date, le lundi 04/01/2027 à 9 h : il refusait (comparé à midi)
    {
      const VraiDate = Date, t0 = new VraiDate(2027, 0, 4, 9, 0).getTime();
      function DateFigee(...a) { return a.length ? new VraiDate(...a) : new VraiDate(t0); }
      DateFigee.now = () => t0;
      const w = monde({ Date: DateFigee });
      w.ctx.getSpreadsheetTimeZone = () => 'Europe/Paris';
      w.M.getSpreadsheetTimeZone = () => 'Europe/Paris';
      vm.runInContext(extraireFonction(fInd, '_act_archiveYear'), w.ctx);
      const r = action(w, 'archiveYear', { year: 2026 }, COMITE);
      V('ANCIEN serveur, lundi 04/01/2027 à 9 h : clôture refusée — le test sait le voir', r.success === false && /n'a pas encore commencé/.test(r.error || ''), r);
      const w2 = monde({ jour: new Date(2027, 0, 4, 9, 0) });
      V('NOUVEAU serveur, même heure : acceptée', w2.ctx.cloturerAnnee_(2026).success === true);
    }
    // 4. L'ancien archiveYear, le 04/01/2027 à 13 h, avec le code du COMITÉ : il clôturait
    {
      const VraiDate = Date, t0 = new VraiDate(2027, 0, 4, 13, 0).getTime();
      function DateFigee(...a) { return a.length ? new VraiDate(...a) : new VraiDate(t0); }
      DateFigee.now = () => t0;
      const w = monde({ Date: DateFigee, jour: new Date(t0) });
      w.M.getSpreadsheetTimeZone = () => 'Europe/Paris';
      vm.runInContext(extraireFonction(fInd, '_act_archiveYear'), w.ctx);
      const r = action(w, 'archiveYear', { year: 2026 }, COMITE);
      V('ANCIEN serveur : le code du comité clôturait l\'année — le test sait le voir', r.success === true && !w.M.getSheetByName('GARDES_2026'), r);
    }
    // 5. La clôture d'avant le lot C (8ad9263) : REA1, FETES, libéral et lignes de l'année restaient au maître
    {
      let src = '';
      try { src = execSync('git show 8ad9263:gas/setup_annee.gs', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) {}
      V('historique : la version d\'avant le lot C est lisible', !!src);
      if (src) {
        const w = monde();
        const fB = tmp('setup_avant_lotC.gs', src);
        vm.runInContext(extraireFonction(fB, '_clotureBilan_') + '\n' + src.slice(src.indexOf(MARQUE) - 80), w.ctx);
        w.ctx._clotureMaintenant_ = () => new Date(2027, 0, 4, 9, 0);
        const r = w.ctx.cloturerAnnee_(2026);
        V('ANCIENNE clôture : REA1_2026, FETES_2026, LIBERAL_2025 et les lignes 2026 restaient au maître — le test sait le voir',
          r.success === true && !!w.M.getSheetByName('REA1_2026') && !!w.M.getSheetByName('LIBERAL_2025')
          && w.M.getSheetByName('ECHANGES').lignes.some(l => l[0] === 'E1'), r.message);
        try { fs.unlinkSync(fB); } catch (e) {}
      }
    }
    // 6. La clôture d'avant le lot du 09/12/2026 (ce0b1cd) : traces, staffs et archive de la veille restaient, les retouches étaient effacées
    {
      let src = '';
      try { src = execSync('git show ce0b1cd:gas/setup_annee.gs', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) {}
      V('historique : la version d\'avant le lot du 09/12 est lisible', !!src);
      if (src) {
        const w = monde();
        const fB = tmp('setup_avant_0912.gs', src);
        vm.runInContext(extraireFonction(fB, '_clotureBilan_') + '\n' + src.slice(src.indexOf(MARQUE) - 80), w.ctx);
        w.ctx._clotureMaintenant_ = () => new Date(2027, 0, 4, 9, 0);
        const r = w.ctx.cloturerAnnee_(2026);
        V('ANCIENNE clôture : TRACES, STAFFS et VEILLE_ARCHIVE restaient entiers au classeur principal — le test sait le voir',
          r.success === true && w.M.getSheetByName('TRACES').lignes.length === 5 && w.M.getSheetByName('STAFFS').lignes.length === 5
          && !!w.M.getSheetByName('VEILLE_ARCHIVE') && !w.A.getSheetByName('TRACES') && !w.A.getSheetByName('VEILLE_ARCHIVE'), r.message);
        V('ANCIENNE clôture : la retouche de mars 2026 était effacée sans être archivée — le test sait le voir',
          !w.A.getSheetByName('PLANNING_OVERRIDES') && !w.M.getSheetByName('PLANNING_OVERRIDES').lignes.some(l => String(l[0]).slice(0, 7) === '2026-03'), w.M.getSheetByName('PLANNING_OVERRIDES').lignes);
        try { fs.unlinkSync(fB); } catch (e) {}
      }
    }
    try { fs.unlinkSync(fInd); fs.unlinkSync(fSet); } catch (e) {}
  }
}

console.log(`\n${ok} OK · ${ko} en échec`);
if (ko) process.exit(1);
