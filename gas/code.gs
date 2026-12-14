// ⚠️ RÈGLE (détecteur de dérive dépôt↔Apps Script) : incrémenter cette version
// à CHAQUE push de ce fichier. Le diagnostic (admin → Maintenance) compare la
// version déployée ici avec celle du dépôt et signale toute recopie oubliée.
const GAS_VERSION_CODE = '2026-12-14.1';   // (14/12/2026) .1 : planning publié — Réa 1 de chaque jour ouvré (rea1, onglet REA1_{année}) · (12/12/2026) .1 : planning publié — formation la journée, 18 h ou garde gardés (FORMATIONS_GARDE) : jour marqué `form`, MAR hors de son secteur, F si le 18 h ou la garde est parti ; paie : F pour un 18 h en formation · (03/12/2026) .1 : traçabilité — chaque case du planning changée a sa ligne TRACES, ancienne → nouvelle valeur · (01/12/2026) .1 : planning publié — un jour fixe de temps partiel affiche TP même s'il porte V, VM ou VA dans GARDES (semaine de vacances posée en entier) : la vue paie n'y lit plus des vacances à décompter · (29/11/2026) .1 : vocabulaire — « garde Mater/Bloc » dans les mails (plus « garde maternité » ni « garde mater ») · (26/11/2026) .1 : mail « mode d'emploi » aux secrétaires (paieEnvoyerModeEmploi_, bouton de la page Maintenance) · (25/11/2026) .4 : V de week-end et de férié retirés du planning (décision du responsable) — ni le mail des absences ni le mail aux MAR ne les annoncent, la page des absences ne les affiche plus · (25/11/2026) .3 : mail des absences — plus le mot « paie » ; au-delà de 40 changements, forme courte par médecin ; mail trop gros → mail minimal (plus de blocage, défaut du 20/11 : ~500 changements 2027 refusés en boucle) · (25/11/2026) .2 : mail paie — objet « À saisir : quoi · qui », aperçu de la boîte de réception = résumé des changements (_paieApercu_) · (25/11/2026) .1 : mail paie — vacances, TP et formation toujours, gardes seulement jusqu'au dimanche de la semaine prochaine (passé compris) ; formation (F) servie à la page paie · (19/11/2026) .1 : planning_{Y}.json porte les notes du planning (interne en réa, infos du jour) · (17/11/2026) .2 : seuilsPresence_() — LES seuils d'effectif de tout le portail, lus dans l'onglet SEUILS (alerte, confort) · (17/11/2026) colonne HORS_EFFECTIF de MEDECINS (repérée par son titre) : MAR jamais compté dans l'effectif présent (getMedecinFlags().horsEffectif) · (15/11/2026) instantané d'équité : un jeudi férié compte comme férié, plus comme jeudi (même règle que le calcul) · (15/11/2026) instantané d'équité : à partir de 2028, Noël et le Jour de l'An (et leur jour couplé) restent dans le total mais sortent des compteurs fins, comme dans le calcul · (14/11/2026) écran d'équité : la part de chaque compteur (PART VISEE) et le nombre de week-ends servis à l'écran, pour afficher la fourchette (champsWeStats_, computeStatsLive) · (12/11/2026) week-ends : V (vendredis), WE = samedis + dimanches et sa part, lus dans l'onglet de statistiques (champsWeStats_) · (11/11/2026) vue paie : jours de TP (TP, CTP, semaine off du rythme 2/2) affichés, sans mail · (11/11/2026) mail paie lisible sur téléphone (une carte par changement) · (02/11/2026) commentaire sans initiales réelles · (27/10/2026) demi-journées de vacances VM/VA (planning, paie, notifications) · (27/10/2026) journée mobile 2027 (lundi 7 juin) ajoutée aux fériés · (18/10/2026) vue paie : tri G/G2/V (_planningPaie_) et mail aux secrétaires de paie (_paieEnvoyerAnnee_)

// ── Reconstruire STATS_GARDES_2026 depuis GARDES_2026 (année reconstruite) ──
// Renvoie le classeur contenant l'onglet demandé : classeur actif si présent,
// sinon le classeur d'archive (année clôturée dont les onglets ont été déplacés).
function _ssWithSheet(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(sheetName)) return ss;
  try { const arch = SpreadsheetApp.openById(ARCHIVE_SS_ID); if (arch.getSheetByName(sheetName)) return arch; } catch (e) {}
  return null;
}

/* (12/11/2026) VENDREDIS, SAMEDIS, DIMANCHES ET WEEK-ENDS — LUS DANS CE QUE LE
   GÉNÉRATEUR A ÉCRIT. Vu le 12/11/2026 sur les gardes 2027 attribuées : un MAR à
   13 samedis + dimanches, d'autres à 10, même quotité, sans que l'écran d'équité
   le montre. Sa case « week-ends » lisait la colonne VD de l'onglet de
   statistiques, fausse (92 pour 104 vendredis de garde : le compteur du
   générateur perdait ceux que ses dernières passes déplacent).
   Décision du responsable : quatre compteurs, V, S, D et WE = S + D.
   - V = les vendredis de garde (colonne VEN, écrite par le générateur) : c'est
     ainsi que le générateur répartit ses vendredis-dimanches ;
   - WE = samedis + dimanches (colonnes SAM et DIM) ;
   - part de WE = les samedis + dimanches de l'année, au prorata des parts
     exactes de samedis et de vendredis-dimanches que le générateur a écrites ;
     la cible affichée est la part ARRONDIE AU PLUS PRÈS, la même pour deux MAR
     de même part : aucun départage, donc aucun ordre qui avantage les mêmes.
   Rien n'est recalculé à partir des échanges : tout vient de l'onglet tel que la
   génération l'a écrit. Colonnes de part absentes (années d'avant) → pas de
   cible : la case reste neutre plutôt qu'une part à zéro inventée.
   data : getValues() de STATS_GARDES_{année} ; r : la ligne du MAR.
   Renvoie { vd, we, cWe } (vd = vendredis ; cWe absent sans parts). */
function champsWeStats_(data, r) {
  const h = (data && data[0] || []).map(function (x) { return String(x).trim().toUpperCase(); });
  const n = function (v) { const x = Number(String(v == null ? '' : v).replace(/^'/, '').replace(',', '.')); return isFinite(x) ? x : 0; };
  const iV = h.indexOf('VEN'), iS = h.indexOf('SAM'), iD = h.indexOf('DIM');
  const iPS = h.indexOf('PART EXACTE SAM'), iPV = h.indexOf('PART EXACTE VD');
  const o = {};
  const row = data[r] || [];
  if (iV >= 0) o.vd = n(row[iV]);
  if (iS >= 0 && iD >= 0) o.we = n(row[iS]) + n(row[iD]);
  if (iS >= 0 && iD >= 0 && iPS >= 0 && iPV >= 0) {
    let tot = 0, sp = 0;
    for (let k = 1; k < data.length; k++) {
      if (!data[k] || !data[k][0]) continue;
      tot += n(data[k][iS]) + n(data[k][iD]);
      sp += n(data[k][iPS]) + n(data[k][iPV]);
    }
    if (sp > 0) o.cWe = Math.round(tot * (n(row[iPS]) + n(row[iPV])) / sp);
  }
  /* (14/11/2026) LA FOURCHETTE À L'ÉCRAN — décision du responsable. Le générateur
     ne vise plus une cible entière tirée entre collègues de même part : chacun doit
     tomber entre l'arrondi inférieur et supérieur de sa part, sur chaque compteur.
     L'écran d'équité affichait encore la colonne CIBLE (37 pour l'un, 36 pour son
     collègue de même quotité) et des « −1 tot » sur des MAR parfaitement dans leur
     fourchette. On sert donc la part elle-même, telle que le générateur l'a visée
     (PART VISEE = part exacte moins le report des années passées ; à défaut, la
     part exacte), et le nombre de week-ends, entier et égal à part égale (CIBLE WE).
     Colonne absente ou vide → champ absent : l'écran garde son ancien affichage. */
  const pv = function (k) { const i = h.indexOf('PART VISEE' + k), j = h.indexOf('PART EXACTE' + k);
    const raw = (i >= 0 && row[i] !== '' && row[i] != null) ? row[i] : ((j >= 0) ? row[j] : '');
    if (raw === '' || raw == null) return undefined;
    const x = Number(String(raw).replace(/^'/, '').replace(',', '.')); return isFinite(x) ? x : undefined; };
  [['pTot', ''], ['pSa', ' SAM'], ['pJe', ' JEU'], ['pVd', ' VD'], ['pVjf', ' VJF'], ['pJf', ' JF']].forEach(function (p) {
    const v = pv(p[1]); if (v !== undefined) o[p[0]] = v; });
  const iCW = h.indexOf('CIBLE WE'), iPW = h.indexOf('PART EXACTE WE');
  if (iCW >= 0 && iPW >= 0 && row[iCW] !== '' && row[iCW] != null && row[iPW] !== '' && row[iPW] != null) o.pWe = n(row[iCW]);
  return o;
}

// ── Stats LIVE : recalcule depuis GARDES_YYYY (échanges/dons inclus), cibles lues dans STATS_GARDES ──
function computeStatsLive(year) {
  const ss = _ssWithSheet(`GARDES_${year}`) || SpreadsheetApp.getActiveSpreadsheet();
  const gardes = ss.getSheetByName(`GARDES_${year}`);
  if (!gardes) throw new Error(`GARDES_${year} introuvable`);
  const data = gardes.getDataRange().getValues();
  const dateToCol = buildDateToCol(data, year);
  const colToDate = {};
  Object.keys(dateToCol).forEach(d => { colToDate[dateToCol[d]] = d; });
  const jf = getJoursFeries(year), jfn = getJoursFeries(year + 1);
  const isF = d => jf.has(d) || jfn.has(d);
  const NOEL = new Set([`${year}-12-24`,`${year}-12-25`,`${year}-12-31`,`${year+1}-01-01`]);
  /* (15/11/2026) À partir de 2028, le calcul sort Noël et le Jour de l'An (et leur jour couplé)
     des compteurs fins : l'instantané fait pareil, sinon il afficherait un samedi ou un férié
     « en trop » à qui a tenu une fête. Règle et date de bascule : generateur_gardes.gs. */
  const HORS = (typeof rotationEquiteActive_ === 'function' && rotationEquiteActive_(year)) ? joursFetesHorsComptage_(year) : new Set();
  const KEYS = ['dim','lun','mar','mer','jeu','ven','sam'];
  const nextDay = d => {
    const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 1);
    return Utilities.formatDate(x, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  };
  const cibById = {};
  const stSheet = ss.getSheetByName(`STATS_GARDES_${year}`);
  if (stSheet) {
    const sd = stSheet.getDataRange().getValues();
    for (let r = 1; r < sd.length; r++) {
      const id = String(sd[r][0]).trim(); if (!id) continue;
      /* (05/09/2026) cJf : colonne 22 de STATS_GARDES, écrite par le générateur
         depuis toujours mais jamais lue. L'écran d'équité mesurait donc CINQ axes
         quand le générateur en surveille SIX — et le sixième, les jours fériés,
         est justement celui où le résidu se concentre (11 fériés dans l'année,
         part individuelle ~1,4 : l'arrondi n'a que 1 ou 2 à proposer). */
      cibById[id] = { cible:Number(sd[r][1])||0, cSat:Number(sd[r][17])||0,
        cJeu:Number(sd[r][18])||0, cVd:Number(sd[r][19])||0, cVjf:Number(sd[r][21])||0,
        cJf:Number(sd[r][22])||0 };
      const _we = champsWeStats_(sd, r);   // (12/11/2026) part de week-ends (samedis + dimanches)
      if (_we.cWe !== undefined) cibById[id].cWe = _we.cWe;
      ['pTot','pSa','pJe','pVd','pVjf','pJf','pWe'].forEach(function (k) { if (_we[k] !== undefined) cibById[id][k] = _we[k]; });   // (14/11/2026) fourchette
    }
  }
  const stats = [];
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (!id) continue;
    const c = {total:0,g:0,g2:0,lun:0,mar:0,mer:0,jeu:0,ven:0,sam:0,dim:0,recupR:0,h18:0,jf:0,vjf:0,vd:0,noelAn:0};
    Object.keys(colToDate).forEach(col => {
      const date = colToDate[col];
      const val = String(data[r][Number(col)] || '').trim().toUpperCase();
      if (val === 'R')  c.recupR++;
      if (val === '18') c.h18++;
      if (val !== 'G' && val !== 'G2') return;
      const dow = new Date(date + 'T12:00:00').getDay();
      c.total++;
      if (val === 'G') c.g++; else c.g2++;
      if (HORS.has(date)) { if (NOEL.has(date)) c.noelAn++; return; }   // (15/11/2026) fêtes : dans le total, hors des compteurs fins
      /* (15/11/2026) Jeudi férié = férié seulement, pas un jeudi : même règle que le
         générateur (assign, generateur_gardes.gs). Sans elle, l'Ascension et la
         Fête-Dieu sortaient un « +1 jeu » en Instantané, échanges ou pas. */
      if (!(dow === 4 && isF(date))) c[KEYS[dow]]++;
      if (isF(date)) c.jf++;
      if (!isF(date) && isF(nextDay(date)) && dow >= 1 && dow <= 4) c.vjf++;
      if (NOEL.has(date)) c.noelAn++;
    });
    /* (12/11/2026) V = vendredis de garde (comme le générateur répartit ses
       vendredis-dimanches), WE = samedis + dimanches (champsWeStats_). */
    c.vd = c.ven;
    const cb = cibById[id] || {cible:0,cSat:0,cJeu:0,cVd:0,cVjf:0,cJf:0};
    stats.push({medecin:id, cible:cb.cible, total:c.total, g:c.g, g2:c.g2,
      lun:c.lun, mar:c.mar, mer:c.mer, jeu:c.jeu, ven:c.ven, sat:c.sam, dim:c.dim,
      recupR:c.recupR, h18:c.h18, jf:c.jf, vjf:c.vjf, vd:c.vd,
      cSat:cb.cSat, cJeu:cb.cJeu, cVd:cb.cVd, cVjf:cb.cVjf, cJf:cb.cJf,
      we:c.sam + c.dim, cWe:cb.cWe,
      pTot:cb.pTot, pSa:cb.pSa, pJe:cb.pJe, pVd:cb.pVd, pVjf:cb.pVjf, pJf:cb.pJf, pWe:cb.pWe});   // (14/11/2026) fourchette
  }
  return stats;
}
// ── CONFIG ─────────────────────────────────────────────────────────────
const GITHUB_USER = 'planningmedic';

/* ── MEMO DE CONFIG (28/07/2026) ───────────────────────────────────────
   L'onglet CONFIG etait relu jusqu'a QUATRE fois dans une seule execution :
   TEST_YEAR (ligne 9 d'Indispos.gs, code global -> joue a CHAQUE appel),
   checkCode, getIndisposYear, _indisposOuverte_. Chaque getValues() est un
   aller-retour vers les serveurs Sheets, le geste le plus lent d'Apps Script.
   Mesure du 28/07 : doPost median 3,3 s.
   Ce memo ne vit QUE le temps d'une execution : Apps Script repart d'un
   contexte neuf a chaque appel, rien ne survit d'une requete a l'autre.
   ⚠️ Toute action qui ECRIT dans CONFIG doit appeler _configReset_() juste
   apres son ecriture, sinon la suite de la MEME execution relirait l'ancienne
   valeur. Concernees a ce jour : saveConfig, setActiveYear, setIndisposYear,
   clearIndisposYear (Indispos.gs).
   Le memo est porte par la fonction elle-meme (et non par une variable
   globale) : l'ordre d'execution des fichiers .gs n'est pas garanti, une
   variable declaree en let/const dans un autre fichier serait inaccessible. */
/* ══════════════════════════════════════════════════════════════════════
   CACHE DES ONGLETS DE CONFIGURATION (01/08/2026)
   ══════════════════════════════════════════════════════════════════════
   POURQUOI. Mesure du 01/08, deux ouvertures d'admin a trois minutes
   d'ecart, code identique :

       onglets SEUILS + CS_TEMPLATE :   702 ms  puis  6 956 ms   (x10)
       onglet  SECTEURS             :   432 ms  puis  1 291 ms   (x3)
       fichiers Drive (planning)    :   548 ms  puis    542 ms   (x1,0)

   Les lectures Drive sont stables ; les lectures d'ONGLETS explosent.
   L'instabilite d'une ouverture vient donc du service Sheets, et chaque
   aller-retour vers lui est une occasion de tomber sur un mauvais moment.
   Le bootstrap en faisait SIX. Ce cache en supprime TROIS, dont celui qui
   a coute 7 secondes.

   CE QUI EST MIS EN CACHE : uniquement des onglets de CONFIGURATION, qui
   changent deux ou trois fois par an — CONFIG, SECTEURS, CS_TEMPLATE,
   SEUILS. JAMAIS de donnees de planning, JAMAIS MEDECINS (reecrit par les
   formulaires : 1 s ne vaut pas ce risque).

   PEREMPTION. Trois filets, du plus rapide au plus lent :
     1. toute action d'ECRITURE vide le cache (voir _routeRequete_) ;
     2. le bouton « Vider le cache » de l'onglet Maintenance ;
     3. une duree de vie de 10 minutes.
   Consequence a connaitre : une modification faite A LA MAIN dans le
   classeur (un seuil, un secteur, un code d'acces) met jusqu'a 10 minutes
   a prendre effet — ou est visible tout de suite avec le bouton.

   ⚠️ CONFIG porte ADMIN_CODE et SECRETARIAT_CODE. Un code revoque a la
   main reste donc valable jusqu'a 10 minutes. En cas de revocation
   urgente : utiliser le bouton « Vider le cache ».
   ══════════════════════════════════════════════════════════════════════ */
const CACHE_CONFIG_TTL = 600;                       // 10 minutes
const CACHE_CONFIG_CLES = ['cfg:CONFIG', 'cfg:SECTEURS', 'cfg:CS_TEMPLATE', 'cfg:SEUILS'];

// Les cellules d'un onglet peuvent contenir des Date, que JSON ne sait pas
// restituer (elle reviendrait en chaine, et String(date) ne donnerait pas la
// meme chose). On les marque a l'aller et on les reconstruit au retour.
function _serDate_(v)   { return (v instanceof Date) ? { __d: v.getTime() } : v; }
function _deserDate_(v) { return (v && typeof v === 'object' && typeof v.__d === 'number') ? new Date(v.__d) : v; }

function _cacheLire_(cle) {
  try { const t = CacheService.getScriptCache().get(cle); return t ? JSON.parse(t) : null; }
  catch (e) { return null; }          // cache indisponible : on relira l'onglet
}
function _cacheEcrire_(cle, valeur) {
  try {
    const t = JSON.stringify(valeur);
    if (t.length < 95000) CacheService.getScriptCache().put(cle, t, CACHE_CONFIG_TTL);
  } catch (e) { /* jamais bloquant */ }
}
function viderCacheConfig() {
  try { CacheService.getScriptCache().removeAll(CACHE_CONFIG_CLES); } catch (e) {}
  try { _configRows_._v = null; } catch (e) {}
  try { _pairesEviteesCache = null; } catch (e) {}   // dérivé de CONFIG : même durée de vie
}

function _configRows_() {
  if (_configRows_._v) return _configRows_._v;
  const _c = _cacheLire_('cfg:CONFIG');
  if (_c) { _configRows_._v = _c.map(function (l) { return l.map(_deserDate_); }); return _configRows_._v; }
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG');
  _configRows_._v = sh ? sh.getDataRange().getValues() : [];
  _cacheEcrire_('cfg:CONFIG', _configRows_._v.map(function (l) { return l.map(_serDate_); }));
  return _configRows_._v;
}
function _configReset_() { _configRows_._v = null; _pairesEviteesCache = null; }

/* ═══ MEDECINS — UNE lecture par requête, des colonnes NOMMÉES (14/09/2026, chantier 8)
   Avant : 37 endroits ouvraient l'onglet et le relisaient en entier, chacun
   avec ses numéros de colonnes (`data[r][7]` = email, ×13). Une colonne insérée
   dans le classeur cassait 13 endroits en silence, et une requête relisait
   l'onglet deux ou trois fois (checkCode, puis l'action). Désormais :
     · COL_MED nomme chaque colonne — l'ordre du classeur est ICI et nulle part
       ailleurs ; le banc (banc_medecins_memo.js) le compare à l'en-tête réel ;
     · _medecinsRows_() lit l'onglet une fois par exécution et le garde en
       mémoire. PAS de CacheService (la colonne CODE est un secret) ;
     · toute écriture dans MEDECINS appelle _medecinsInvalider_() derrière elle.
   Les trois fonctions qui ÉCRIVENT dans l'onglet gardent leur lecture directe. */
const COL_MED = Object.freeze({ ID:0, NOM:1, INITIALES:2, ACTIF:3, QUOTITE:4, PCT_GARDES:5, CODE:6, EMAIL:7, DECT:8, DATE_DEBUT:9, DATE_FIN:10, NO_GARDE:11, ONLY_18:12, NO_WEEKEND:13, RYTHME_2_2:14, SOUHAIT_PLAFOND:15, TP_JOURS:16 });
function _medecinsRows_() {
  if (_medecinsRows_._v) return _medecinsRows_._v;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('MEDECINS');
  _medecinsRows_._v = sh ? sh.getDataRange().getValues() : [];
  return _medecinsRows_._v;
}
function _medecinsInvalider_() { _medecinsRows_._v = null; }

let _ghTokenCache = null;
function getGithubToken() {
  if (_ghTokenCache !== null) return _ghTokenCache;
  _ghTokenCache = '';
  {
    const data = _configRows_();
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === 'GITHUB_TOKEN') { _ghTokenCache = String(data[r][1]).trim(); break; }
    }
  }
  return _ghTokenCache;
}
const GITHUB_REPO = 'planningmedic.github.io';
const GITHUB_BRANCH = 'main';

// ── MÉDECINS ───────────────────────────────────────────────────────────
// NOTE : sera chargé dynamiquement depuis l'onglet MEDECINS à terme (P-backlog)
/* (08/09/2026) LA LISTE NOMINATIVE A ETE SUPPRIMEE — récit : docs/JOURNAL-Planning-Med.md §78 */
// ── C1 : roster dynamique depuis l'onglet MEDECINS ────────────────────
// La publication lit l'effectif réel (MAR actifs) au lieu de la liste en dur.
// Repli sur DOCTORS si MEDECINS absent/vide (sécurité).
function getDoctorsFromMedecins() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('MEDECINS');
  if (!sheet) throw new Error("Onglet MEDECINS introuvable — effectif indisponible, rien n'est publié.");
  const data = _medecinsRows_();
  const list = [];
  for (let r = 1; r < data.length; r++) {
    const id = String(data[r][COL_MED.ID]).trim();
    if (!id) continue;
    if (String(data[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue; // ACTIF = O
    list.push({ id, name: String(data[r][COL_MED.NOM]).trim(), initials: String(data[r][COL_MED.INITIALES]).trim() });
  }
  if (!list.length) {
    throw new Error("Aucun MAR actif dans MEDECINS — effectif vide, rien n'est publié.");
  }
  return list;
}

// ── C2 : flags par médecin externalisés dans l'onglet MEDECINS ─────────
// Colonnes (après dect=8) : 9 date_debut, 10 date_fin, 11 no_garde,
// 12 only_18, 13 no_weekend, 14 rythme_2sur2, 15 souhait_plafond,
// 16 tp_jours_fixes. Lit MEDECINS une seule fois ; repli vide si absent.
// Jours tp_jours_fixes : LUN=1 MAR=2 MER=3 JEU=4 VEN=5 SAM=6 DIM=0.
let _medFlagsCache = null;
function getMedecinFlags() {
  if (_medFlagsCache !== null) return _medFlagsCache; // (C2-D3) lecture unique de MEDECINS
  const flags = {
    noGarde: new Set(), only18: new Set(), noWeekend: new Set(),
    rythme2sur2: new Set(), souhaitPlafond: new Set(),
    dateDebut: {}, dateFin: {}, tpJoursFixes: {},
    horsEffectif: new Set(),
  };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('MEDECINS');
  if (!sheet) return flags;
  const data = _medecinsRows_();
  const JOUR_NUM = { LUN:1, MAR:2, MER:3, JEU:4, VEN:5, SAM:6, DIM:0 };
  const isO = v => String(v).trim().toUpperCase() === 'O';
  const toDate = v => {
    if (!v) return '';
    if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
    return String(v).trim();
  };
  /* (17/11/2026) HORS_EFFECTIF — colonne repérée par son TITRE, pas par sa place :
     elle n'existe pas forcément (absente = personne n'est hors effectif). Un MAR
     marqué O n'est jamais compté dans l'effectif présent : pose des temps
     partiels et points à vérifier (décision du responsable : le chef de service
     reste en joker, il ne compte pas parmi les postables). Aucun nom ici. */
  let colHorsEff = -1;
  (data[0] || []).forEach((t, c) => { if (String(t).trim().toUpperCase() === 'HORS_EFFECTIF') colHorsEff = c; });
  for (let r = 1; r < data.length; r++) {
    const id = String(data[r][COL_MED.ID]).trim();
    if (!id) continue;
    if (colHorsEff >= 0 && isO(data[r][colHorsEff])) flags.horsEffectif.add(id);
    if (isO(data[r][COL_MED.NO_GARDE])) flags.noGarde.add(id);
    if (isO(data[r][COL_MED.ONLY_18])) flags.only18.add(id);
    if (isO(data[r][COL_MED.NO_WEEKEND])) flags.noWeekend.add(id);
    if (isO(data[r][COL_MED.RYTHME_2_2])) flags.rythme2sur2.add(id);
    if (isO(data[r][COL_MED.SOUHAIT_PLAFOND])) flags.souhaitPlafond.add(id);
    const dd = toDate(data[r][COL_MED.DATE_DEBUT]);  if (dd) flags.dateDebut[id] = dd;
    const df = toDate(data[r][COL_MED.DATE_FIN]); if (df) flags.dateFin[id]   = df;
    const tp = String(data[r][COL_MED.TP_JOURS] || '').trim().toUpperCase();
    if (tp) {
      const jours = new Set();
      tp.split(/[,;\s]+/).forEach(tok => {
        const t = tok.trim();
        if (t && JOUR_NUM[t] !== undefined) jours.add(JOUR_NUM[t]);
      });
      if (jours.size) flags.tpJoursFixes[id] = jours;
    }
  }
  _medFlagsCache = flags;
  return flags;
}

/* (17/11/2026) LES SEUILS D'EFFECTIF — une seule source pour tout le portail,
   l'onglet SEUILS du classeur (décision du responsable : « s'assurer que les
   seuils de présence sont tous les mêmes »). Le compte est celui de
   _tpMondePresence_ : MAR postables, sans les repos de garde ni les MAR hors
   effectif. Sous `alerte`, le jour est TENDU : TP refusé à la pose, point
   signalé dans l'onglet Contrôles, récupération jamais posée. De `alerte` à
   `confort` − 1 : TP sur demande au comité. À partir de `confort` : vert.
   Repli 13 / 15 (les valeurs du classeur au 17/11/2026) si l'onglet manque. */
function seuilsPresence_() {
  let s = {};
  try { if (typeof getSeuils === 'function') s = getSeuils() || {}; } catch (e) { s = {}; }
  const a = Number(s.SEUIL_PRESENCE_ALERTE), c = Number(s.SEUIL_PRESENCE_CONFORT);
  const alerte = (isFinite(a) && a > 0) ? a : 13;
  let confort = (isFinite(c) && c > 0) ? c : 15;
  if (confort <= alerte) confort = alerte + 2;
  return { alerte: alerte, confort: confort };
}

// ── PAIRES À ÉVITER ────────────────────────────────────────────────────
/* Deux MAR qui ne doivent jamais se retrouver de garde LA MÊME NUIT : ni tous
   les deux de garde, ni l'un de garde et l'autre de 18h. Deux jours d'affilée
   restent autorisés : ce qui compte est qu'il y ait quelqu'un à la maison
   chaque nuit. Les dates de Noël / Jour de l'An sont exemptées (cf. le
   générateur) : le tour de Noël se joue sur la seule ancienneté.
   SOURCE : onglet CONFIG, ligne PAIRES_A_EVITER, valeur « ID1+ID2 » (plusieurs
   paires séparées par ';'). JAMAIS dans le code : le dépôt est public, et la
   raison d'être d'une paire relève de la vie privée des personnes.
   Absente de CONFIG → aucune contrainte, planning strictement identique à
   avant l'existence de ce mécanisme (vérifié sur 42 années simulées).
   Les échanges de gardes entre médecins ne sont PAS bloqués : si les deux
   acceptent, c'est leur choix. */
let _pairesEviteesCache = null;
function getPairesEvitees() {
  if (_pairesEviteesCache !== null) return _pairesEviteesCache;
  const m = {};
  const data = _configRows_();
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim().toUpperCase() !== 'PAIRES_A_EVITER') continue;
    String(data[r][1] == null ? '' : data[r][1]).split(';').forEach(function (tok) {
      const p = String(tok).split('+').map(function (x) { return String(x).trim().toUpperCase(); })
                           .filter(function (x) { return !!x; });
      if (p.length !== 2 || p[0] === p[1]) return;
      (m[p[0]] || (m[p[0]] = new Set())).add(p[1]);
      (m[p[1]] || (m[p[1]] = new Set())).add(p[0]);
    });
  }
  _pairesEviteesCache = m;
  return m;
}
// Vrai si a et b ne doivent pas partager la même nuit. Symétrique par construction.
function estPaireEvitee(a, b) {
  if (!a || !b || a === b) return false;
  const m = getPairesEvitees();
  return !!(m[a] && m[a].has(b));
}

// ── CODES ABSENTS EN JOURNÉE ───────────────────────────────────────────
// G, G2 = de garde (absent du planning journalier)
// RG = repos de garde
// V = vacances, F = formation, CTP = CTP, R = récup samedi
// A = absent cycle TESSIER
// NB : I (indispo garde) → MAR PRÉSENT en journée dans son secteur
const ABSENT_CODES = new Set(['RG','V','F','CTP','CP','R','A','TP','CL']);
/* (05/08/2026) Codes rendant un PLACEMENT caduc — volontairement PLUS ÉTROIT
   qu'ABSENT_CODES, et identique à DISPO_ABSENT_CODES du module partagé
   (partage/dispo_jour.js) : le panneau propose les TP et les récups (R) en
   dernier recours, donc un placement qui les vise doit tenir. Toute
   modification ici doit être répercutée dans dispo_jour.js, et inversement. */
const CADUC_ABSENT_CODES = new Set(['RG','V','CP','F','CTP','A','CL']);
// (C2-D3) Les gates nominatives d'arrivée/départ ont été retirées — pilotées par
// date_debut/date_fin (MEDECINS), dans generatePlanningFromGardes + getMARsDispoJour.
// ── MAR HABILITÉS DVI (mardi matin uniquement) ─────────────────────────
/* (08/09/2026) Les trois noms vivaient ici, dans un depot public. Ils sont
   desormais dans CONFIG / DVI_HABILITES — identifiants MEDECINS separes par
   des virgules. Cle absente ou vide : personne n'est habilite, donc aucune
   pose de DVI n'est attribuee. Le defaut est FERME : mieux vaut une vacation
   non pourvue, que le comite voit, qu'une pose confiee a un MAR non habilite. */
function _dviHabilites_() {
  try {
    const rows = _configRows_();
    for (let r = 1; r < rows.length; r++) {
      if (String(rows[r][0]).trim() !== 'DVI_HABILITES') continue;
      return String(rows[r][1] == null ? '' : rows[r][1]).split(',')
        .map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean);
    }
  } catch (e) { /* classeur illisible : personne */ }
  return [];
}

// ── CS PAR JOUR (après-midi) ───────────────────────────────────────────
// Format : jour_semaine → [ [secteur_affilié, code_cs], ... ]
// Consultations : FALSE = créneaux vides par défaut, placés à la main par le comité
// (les placements comité passent par les overrides). TRUE = auto-affectation.
const GENERER_CONSULTATIONS = false;
const CS_RULES = {
  1: { am: [],                                      pm: [['VIS','CS-VIS'],['VIS','CS-VIS'],['END','CS-END'],['END','CS-END']] },
  2: { am: [['ORL','CS-ORL'],['MAT','CS-MAT']],     pm: [['VIS','CS-VIS'],['END','CS-END'],['ORT','CS-ORT']] },                       // ← CHOIX: 'MAT' ou 'VOLANT'
  3: { am: [['ORL','CS-ORL'],['VOLANT','CS-POLY']], pm: [['VIS','CS-VIS'],['END','CS-END'],['ORT','CS-ORT'],['CI','CS-INTER']] },
  4: { am: [['ORL','CS-ORL'],['MAT','CS-MAT']],     pm: [['VIS','CS-VIS'],['END','CS-END'],['END','CS-END'],['CI','CS-INTER']] },    // ← CHOIX: 'MAT' ou 'VOLANT'
  5: { am: [['ORT','CS-ORT'],['ORL','CS-ORL']],     pm: [] },
};

// ── LIRE L'ANNÉE ACTIVE ───────────────────────────────────────────────
function getActiveYear() {
  const data = _configRows_();   // memo : CONFIG lu une seule fois par execution
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === 'ANNEE_ACTIVE') {
      const year = parseInt(String(data[r][1]).trim());
      if (!isNaN(year)) return year;
    }
  }
  return 2026;
}

// ── PREMIER JOUR DE L'ANNÉE PLANNING ─────────────────────────────────
function getPremierJourPlanning(year) {
  const jan1 = new Date(year, 0, 1);
  const dow = jan1.getDay();
  const offset = dow === 1 ? 7 : dow === 0 ? 1 : 8 - dow;
  return new Date(year, 0, 1 + offset, 12, 0, 0);
}

/* ── ANNEE DE PLANNING D'UNE DATE (29/07/2026) ───────────────────────────
   L'annee d'une date n'est PAS ses 4 premiers chiffres. L'annee de planning
   2026 court du 05/01/2026 au 03/01/2027 : le 1er janvier 2027 appartient donc
   au planning 2026, ses gardes sont dans GARDES_2026 et dans planning_2026.json.
   Mesure du 29/07/2026 en rejouant 2025 a 2046 : 1 jour ouvre concerne au
   passage 2026→2027, mais 5 en 2028→2029, 4 en 2029→2030, 3 en 2030→2031.
   Chercher ces jours dans l'onglet de l'annee civile ne renvoie RIEN, donc
   « aucune absence », donc un faux « disponible » — exactement ce que l'ecran
   des consultations doit eviter.
   ⚠️ Toute lecture d'un GARDES_{Y} ou d'un planning_{Y}.json faite A PARTIR
   D'UNE DATE doit passer par ici, jamais par ds.slice(0,4).
   (N'est PAS valable pour les onglets LIBERAL_{Y}, ranges par annee CIVILE de
   la date de bloc — voir _libYearOf dans portail.gs.) */
function anneePlanning(dateISO) {
  const ds = String(dateISO || '').slice(0, 10);
  const y  = Number(ds.slice(0, 4));
  if (!y) return y;
  return (new Date(ds + 'T12:00:00') < getPremierJourPlanning(y)) ? y - 1 : y;
}

// ── SEMAINE ISO ───────────────────────────────────────────────────────
function getISOWeek(dateStr) {
  const dt = new Date(dateStr + 'T12:00:00');
  const tmp = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
  const ys = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil((((tmp - ys) / 86400000) + 1) / 7);
}

// (C3) getISOWeekTran supprimé — alias inutile de getISOWeek.

// ── JOURS FÉRIÉS LOCAUX ───────────────────────────────────────────────
function getJoursFeries(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19*a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2*e + 2*i - h - k) % 7;
  const m = Math.floor((a + 11*h + 22*l) / 451);
  const month = Math.floor((h + l - 7*m + 114) / 31);
  const day = ((h + l - 7*m + 114) % 31) + 1;
  const paques = new Date(year, month-1, day, 12, 0, 0);
  function addDays(date, days) {
    const d = new Date(date); d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  function dateStr(m, d) {
    return `${year}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  }
  const feteDieu = addDays(paques, 60);
  // Report au lundi si le férié tombe un dimanche (loi n°798) :
  // 1er janv., 1er mai, Assomption, Toussaint, Fête du Prince,
  // Immaculée Conception (08/12) et Noël.
  // PAS la Sainte Dévote (27/01).
  function reporte(mo, da) {
    const dt = new Date(year, mo - 1, da, 12, 0, 0);
    if (dt.getDay() === 0) dt.setDate(dt.getDate() + 1);
    return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
  }
  // JOURNÉE MOBILE : jour chômé fixé CHAQUE ANNÉE par la note de service DRH
  // « Liste des jours fériés » (remplace les après-midi de mardi gras et de la
  // mi-carême). Impossible à calculer : une date par année, à ajouter ici à
  // réception de la note. Année absente = pas de journée mobile connue.
  const JOURNEE_MOBILE = {
    2027: '2027-06-07',   // note DRH du 26/10/2026 — lundi 7 juin
  };
  const jours = [
    reporte(1,1), dateStr(1,27), reporte(5,1), reporte(8,15),
    reporte(11,1), reporte(11,19), reporte(12,8), reporte(12,25),
    addDays(paques,1), addDays(paques,39), addDays(paques,50),
    feteDieu,
  ];
  if (JOURNEE_MOBILE[year]) jours.push(JOURNEE_MOBILE[year]);
  return new Set(jours);
}

// ── EN-TÊTES DE MOIS « ANTI-SCROLL » (GARDES / INDISPOS) ─────────────────
// Problème : un mois fusionné en un seul bloc n'affiche son libellé qu'à sa
// première colonne → dès qu'on scrolle horizontalement, l'en-tête paraît vide.
// Solution : fusion par TRANCHES hebdomadaires (coupure à chaque lundi et à
// chaque changement de mois) ; chaque tranche répète le NOM COMPLET du mois.
// ⚠️ Nom complet OBLIGATOIRE : reconstruireDatesHeaders() parse la ligne 1
// par inclusion du nom de mois — une abréviation casserait la lecture des dates.
// Deux teintes alternées par mois pour matérialiser les frontières au scroll.
// `jours` = [{month:1-12, dow:0-6}, …] dans l'ordre des colonnes (col 2 = jours[0]).
function ecrireEntetesMois(sheet, jours) {
  const MOIS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const T1 = '#C0392B', T2 = '#922B21';
  const chunks = [];
  let cs = 0;
  for (let i = 1; i <= jours.length; i++) {
    if (i === jours.length || jours[i].month !== jours[cs].month || jours[i].dow === 1) {
      chunks.push({ from: cs, to: i - 1, month: jours[cs].month });
      cs = i;
    }
  }
  // Libellés écrits en UN appel (le libellé au début de chaque tranche), puis fusions.
  const row1vals = new Array(jours.length).fill('');
  chunks.forEach(ch => { row1vals[ch.from] = MOIS_FR[ch.month - 1]; });
  sheet.getRange(1, 2, 1, jours.length).setValues([row1vals]);
  sheet.getRange(1, 2, 1, jours.length).setBackgrounds([jours.map(j => (j.month % 2 ? T1 : T2))]);
  chunks.forEach(ch => {
    const n = ch.to - ch.from + 1;
    if (n > 1) sheet.getRange(1, ch.from + 2, 1, n).merge();
  });
  sheet.getRange(1, 2, 1, jours.length)
    .setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(9)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
}

// Reformate les en-têtes de mois d'un onglet EXISTANT (GARDES_{Y} / INDISPOS_{Y})
// sans toucher aux données. Garde-fou : le nombre de colonnes de jours doit
// correspondre exactement au calendrier de l'année, sinon reformatage annulé.
function reformatEntetesMois_(sheetName, year, labelA1) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  if (!sh) { Logger.log('⏭️ ' + sheetName + ' absent'); return '⏭️ ' + sheetName + ' absent'; }
  const start = getPremierJourPlanning(year);
  const end = new Date(getPremierJourPlanning(year + 1).getTime() - 86400000);
  const jours = [];
  for (const dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1))
    jours.push({ month: dt.getMonth() + 1, dow: dt.getDay() });
  if (sh.getLastColumn() - 1 !== jours.length) {
    const msg = '⚠️ ' + sheetName + ' : ' + (sh.getLastColumn() - 1) + ' colonnes de jours ≠ ' + jours.length + ' attendues — reformatage ANNULÉ';
    Logger.log(msg); return msg;
  }
  sh.getRange(1, 1, 1, sh.getLastColumn()).breakApart();
  sh.getRange(1, 1).setValue(labelA1).setFontWeight('bold').setBackground('#C0392B').setFontColor('#FFFFFF');
  ecrireEntetesMois(sh, jours);
  const msg = '✅ ' + sheetName + ' : en-têtes de mois reformatés (' + jours.length + ' jours)';
  Logger.log(msg); return msg;
}

// Lanceur manuel (éditeur Apps Script → Exécuter) : reformate l'année active
// et, s'ils existent déjà, les onglets de l'année suivante.
function reformatEntetesAnneeActive() {
  const Y = getActiveYear();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const out = [];
  out.push(reformatEntetesMois_('GARDES_' + Y, Y, 'MEDECIN'));
  out.push(reformatEntetesMois_('INDISPOS_' + Y, Y, 'MÉDECIN'));
  if (ss.getSheetByName('GARDES_' + (Y + 1)))   out.push(reformatEntetesMois_('GARDES_' + (Y + 1), Y + 1, 'MEDECIN'));
  if (ss.getSheetByName('INDISPOS_' + (Y + 1))) out.push(reformatEntetesMois_('INDISPOS_' + (Y + 1), Y + 1, 'MÉDECIN'));
  try { SpreadsheetApp.getUi().alert('Reformatage des en-têtes\n\n' + out.join('\n')); } catch (e) {}
}

// ── LIRE LES AFFECTATIONS SECTEUR ─────────────────────────────────────
function loadAffectations(yearArg) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const year = yearArg || getActiveYear();
  const DOCTORS = getDoctorsFromMedecins(); // C1 : effectif réel (MEDECINS) au lieu de la liste en dur
  const sheetName = `AFFECTATIONS_${year}`;
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error(`Onglet ${sheetName} introuvable`);

  const data = sheet.getDataRange().getValues();
  const monthHeaders = data[0].slice(1);

  const MONTH_NAMES = ['JAN','FEV','MARS','AVRIL','MAI','JUIN','JUILLET','AOUT','SEPT','OCT','NOV','DEC'];
  const MONTH_MAP = {};
  for (let m = 1; m <= 12; m++) {
    const variants = [
      `${MONTH_NAMES[m-1]} ${year}`,
      `${MONTH_NAMES[m-1].toLowerCase()} ${year}`,
      `${MONTH_NAMES[m-1].charAt(0)+MONTH_NAMES[m-1].slice(1).toLowerCase()} ${year}`,
    ];
    variants.forEach(v => { MONTH_MAP[v] = m; });
  }
  MONTH_MAP[`SEPTEMBRE  ${year}`] = 9;
  MONTH_MAP[`OCTOBRE ${year}`] = 10;

  const getMonthNum = (hdr) => {
    if (!hdr) return null;
    if (hdr instanceof Date) return hdr.getMonth() + 1;
    return MONTH_MAP[String(hdr).trim()] || null;
  };

  const affectations = {};
  DOCTORS.forEach(d => { affectations[d.id] = {}; });

  for (let r = 1; r < data.length; r++) {
    const rawName = String(data[r][0] || '').trim().toUpperCase()
      .replace('DR ','').replace('PR ','').replace('  ',' ').trim();
    if (!rawName) continue;
    const doctor = DOCTORS.find(d =>
      d.name.toUpperCase().replace('DR ','').replace('PR ','').trim() === rawName ||
      d.id === rawName
    );
    if (!doctor) continue;
    monthHeaders.forEach((hdr, ci) => {
      const monthNum = getMonthNum(hdr);
      if (!monthNum) return;
      const secteur = String(data[r][ci+1] || '').trim().toUpperCase();
      if (secteur) affectations[doctor.id][monthNum] = secteur;
    });
  }

  return affectations;
}

// ── NORMALISER SECTEUR ────────────────────────────────────────────────
// (07/2026) Cette fonction ne connaissait QUE 9 codes en dur : tout autre code
// devenait 'VOLANT' **en silence**. Conséquence : un secteur créé dans l'onglet
// SECTEURS était affectable et coloré à l'écran, puis effacé à la publication.
// Elle accepte désormais TOUT code actif de l'onglet. Les alias historiques
// (VISCERAL→VIS…) restent gérés pour les anciennes saisies libres.
// Un code vraiment inconnu tombe toujours sur VOLANT — mais il est JOURNALISÉ.

// Alias hérités des saisies manuelles d'avant l'onglet SECTEURS.
const _AFF_ALIAS = {
  'VISC':'VIS','VISCERAL':'VIS',
  'ENDO':'END','ENDOSCOPIES':'END',
  'REANIMATION':'REA',
  'ORTH':'ORT','ORTHO':'ORT',
  'CARDIO/INTER':'CI','CARDIO':'CI',
  'RADIO/INTER':'RI',
  'MATER':'MAT','MATERNITE':'MAT',
};

// Codes AFFECTABLES au mois = secteurs de l'onglet SECTEURS qui sont ACTIFS **et
// qui portent un libellé dans la colonne AFF**, + VOLANT.
// La colonne AFF est le discriminant : elle donne le libellé de la vue Affectations.
// Un secteur SANS AFF n'est pas une affectation mensuelle — c'est le cas de DVI,
// qui est une VACATION du mardi matin réservée aux MAR habilités (CONFIG / DVI_HABILITES),
// posée directement par la génération et non via l'affectation du mois.
// Cache par exécution : getSecteurs() lit l'onglet, on ne le fait qu'une fois.
// Repli sur les 8 codes historiques si l'onglet est illisible → jamais bloquant.
var _AFF_CODES_CACHE = null;
function _affCodesValides_() {
  if (_AFF_CODES_CACHE) return _AFF_CODES_CACHE;
  var codes = {};
  try {
    (getSecteurs() || []).forEach(function (s) {
      if (s && s.actif && s.code && String(s.aff || '').trim()) {
        codes[String(s.code).trim().toUpperCase()] = true;
      }
    });
  } catch (e) { /* onglet illisible → repli ci-dessous */ }
  if (!Object.keys(codes).length) {
    ['VIS','REA','ORT','ORL','END','CI','RI','MAT'].forEach(function (c) { codes[c] = true; });
  }
  codes['VOLANT'] = true;   // pseudo-secteur, jamais dans l'onglet
  _AFF_CODES_CACHE = codes;
  return codes;
}

var _AFF_INCONNUS_VUS = {};   // pour ne journaliser qu'une fois par code
function normalizeAffectation(aff) {
  if (!aff) return 'VOLANT';
  var v = String(aff).trim().toUpperCase();
  if (_AFF_ALIAS[v]) v = _AFF_ALIAS[v];
  if (_affCodesValides_()[v]) return v;
  // Code inconnu : on retombe sur VOLANT (comportement inchangé) MAIS on le dit.
  if (!_AFF_INCONNUS_VUS[v]) {
    _AFF_INCONNUS_VUS[v] = true;
    var msg = 'normalizeAffectation — code secteur inconnu « ' + v + ' » → VOLANT. '
            + 'Ajouter ce code dans l\'onglet SECTEURS (ACTIF=O), ou corriger la saisie.';
    Logger.log('⚠️ ' + msg);
    try { logAction('⚠️ ' + msg); } catch (e) {}
  }
  return 'VOLANT';
}

// ── LIRE LES PLANNING OVERRIDES ───────────────────────────────────────
// Onglet PLANNING_OVERRIDES : DATE | MAR_ID | SECTEUR_MATIN | SECTEUR_AM | COMMENTAIRE
// Écrit par le comité via l'interface quand il comble une case flashante
function loadPlanningOverrides() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('PLANNING_OVERRIDES');
  if (!sheet) return {};
  const data = sheet.getDataRange().getValues();
  const overrides = {};
  for (let r = 1; r < data.length; r++) {
    const raw = data[r][0];
    if (!raw) continue;
    const date = raw instanceof Date
      ? `${raw.getFullYear()}-${String(raw.getMonth()+1).padStart(2,'0')}-${String(raw.getDate()).padStart(2,'0')}`
      : String(raw).trim();
    const docId  = String(data[r][1] || '').trim().toUpperCase();
    const matin  = String(data[r][2] || '').trim().toUpperCase();
    const aprem  = String(data[r][3] || '').trim().toUpperCase();
    if (!date || !docId) continue;
    if (!overrides[date]) overrides[date] = {};
    overrides[date][docId] = { morning: matin, afternoon: aprem, tag: String(data[r][4] || '').trim().toUpperCase() };
  }
  return overrides;
}

// (29/07/2026) VALIDATION DE SEMAINE : RETIREE DU SYSTEME.
// L'horizon glissant l'avait deja privee d'objet ; le 29/07 le reste a ete
// retire (action, verrou d'ecriture, branche onEdit, liste des onglets, doc).
// L'onglet SEMAINES_VALIDEES a ete supprime du classeur : plus une seule ligne
// de code ne le lit ni ne l'ecrit.

// ── CONSTRUIRE dateToCol DEPUIS L'ONGLET GARDES ───────────────────────
// Mappe date→colonne par POSITION : colonne 1 = premier lundi de l'année
// planning, +1 jour par colonne. Robuste aux en-têtes texte ("Janvier"…)
// que new Date() ne sait pas parser (cause du bug post-reconstruction).
// ── HISTORIQUE NOËL / JOUR DE L'AN (source unique : rotation ET banderole) ──
// Dernière année (< beforeYear) où chaque MAR a fait Noël/An. Fusionne :
//  - l'onglet HISTORIQUE (années archivées, colonne NOEL/AN) ;
//  - les onglets GARDES_{Y} encore présents (années générées mais PAS encore
//    archivées : ex. 2027 quand on prépare 2028 — l'assignation existe déjà
//    mais n'est pas dans HISTORIQUE).
// Corrige le décalage d'un an : sans ça, générer N ré-attribuerait Noël à la
// personne qui fait déjà Noël N-1. On ne compte QUE les années < beforeYear
// (sinon régénérer une année compterait sa propre assignation) et on garde la
// plus récente par MAR.
/* (01/09/2026) TOUTES les années où chacun a tenu Noël ou le Jour de l'An, — récit : docs/JOURNAL-Planning-Med.md §79 */
function getNoelHistoryDetail(beforeYear) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lim = Number(beforeYear) || Infinity;
  const detail = {};
  const add = (id, y) => {
    if (!id || !(y < lim) || !y) return;
    const l = detail[id] || (detail[id] = []);
    if (l.indexOf(y) < 0) l.push(y);
  };

  // 1) HISTORIQUE (années archivées)
  const h = ss.getSheetByName('HISTORIQUE');
  if (h) {
    const hd = h.getDataRange().getValues();
    const H = hd[0].map(x => String(x).trim());
    const cId = H.indexOf('ID'), cAn = H.indexOf('ANNEE'), cNa = H.indexOf('NOEL/AN');
    if (cId >= 0 && cAn >= 0 && cNa >= 0) {
      for (let r = 1; r < hd.length; r++) {
        const id = String(hd[r][cId]).trim(); if (!id) continue;
        if ((Number(hd[r][cNa]) || 0) <= 0) continue;
        add(id, Number(hd[r][cAn]) || 0);
      }
    }
  }

  // 2) Onglets GARDES_{Y} présents (années générées, pas encore archivées)
  ss.getSheets().forEach(sh => {
    const m = sh.getName().match(/^GARDES_(\d{4})$/);
    if (!m) return;
    const y = Number(m[1]);
    if (y >= lim) return;                       // on ne regarde que les années passées
    const data = sh.getDataRange().getValues();
    const dateToCol = buildDateToCol(data, y);
    const noelCols = [`${y}-12-24`, `${y}-12-25`, `${y}-12-31`, `${y + 1}-01-01`]
      .map(d => dateToCol[d]).filter(c => c != null);
    if (!noelCols.length) return;
    for (let r = 3; r < data.length; r++) {
      const id = String(data[r][0]).trim(); if (!id) continue;
      const did = noelCols.some(col => {
        const v = String(data[r][Number(col)] || '').trim().toUpperCase();
        return v === 'G' || v === 'G2';
      });
      if (did) add(id, y);
    }
  });

  Object.keys(detail).forEach(id => detail[id].sort((a, b) => a - b));
  return detail;
}

function getNoelHistory(beforeYear) {
  /* (01/09/2026) N'est plus qu'une vue de getNoelHistoryDetail : la dernière
     année de chacun. Le comportement rendu est identique à l'octet près, les
     appelants (générateur, éligibles) n'ont pas bougé. */
  const detail = getNoelHistoryDetail(beforeYear);
  const hist = {};
  Object.keys(detail).forEach(id => {
    if (detail[id].length) hist[id] = detail[id][detail[id].length - 1];
  });
  return hist;
}

function buildDateToCol(data, year) {
  const dateToCol = {};
  if (year) {
    const start = getPremierJourPlanning(year);
    for (let c = 1; c < data[0].length; c++) {
      const dt = new Date(start);
      dt.setDate(dt.getDate() + (c - 1));
      const ds = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
      dateToCol[ds] = c;
    }
    return dateToCol;
  }
  // Fallback historique (en-têtes Date) si year non fourni
  let currentYear = null, currentMonth = null;
  for (let c = 1; c < data[0].length; c++) {
    const cell = data[0][c];
    if (cell) {
      const dt = new Date(cell);
      if (!isNaN(dt)) { currentYear = dt.getFullYear(); currentMonth = dt.getMonth() + 1; }
    }
    const dayNum = data[2][c];
    if (!dayNum || !currentYear || !currentMonth) continue;
    dateToCol[`${currentYear}-${String(currentMonth).padStart(2,'0')}-${String(Number(dayNum)).padStart(2,'0')}`] = c;
  }
  return dateToCol;
}
// ── (C3b) Reconstruction de dates depuis les en-têtes INDISPOS/GARDES ──
// Ligne 1 = mois/année ("Janvier 2026" texte ou Date), ligne 3 = numéros.
// dates[i] ↔ colonne i+1 (colonne 0 = libellés MAR) ; null si pas un jour valide.
function reconstruireDatesHeaders(data, yearFallback) {
  const MOIS_MAP = {
    'janvier':1,'février':2,'mars':3,'avril':4,'mai':5,'juin':6,
    'juillet':7,'août':8,'septembre':9,'octobre':10,'novembre':11,'décembre':12
  };
  const dates = [];
  let curY = yearFallback || null, curM = null;
  for (let c = 1; c < data[0].length; c++) {
    const cell = data[0][c];
    if (cell) {
      if (cell instanceof Date) { curY = cell.getFullYear(); curM = cell.getMonth() + 1; }
      else {
        const lower = String(cell).toLowerCase();
        const match = String(cell).match(/(\d{4})/);
        let moisLu = null;
        Object.entries(MOIS_MAP).forEach(([nom, num]) => { if (lower.includes(nom)) moisLu = num; });
        if (match) {
          curY = parseInt(match[1]);            // année écrite : elle fait foi
          if (moisLu) curM = moisLu;
        } else if (moisLu) {
          // (31/07/2026) FRONTIÈRE D'ANNÉE. Un onglet annuel court du 1er lundi de
          // janvier N jusqu'au dimanche précédant le 1er lundi de N+1 : il se termine
          // donc par une QUEUE de janvier N+1. Les libellés ne portent que le mois
          // (« Janvier »), sans année. Sans cette règle, ces colonnes étaient datées
          // en année N : les absences du 1er janvier N+1 devenaient INVISIBLES pour
          // le générateur (gardes attribuées à des MAR en congés, constaté sur la
          // première génération réelle 2027), et les vraies colonnes du 1er janvier N
          // étaient écrasées par elles.
          // Règle : si le mois RECULE, on a franchi le 31 décembre.
          if (curM !== null && moisLu < curM) curY = (curY || 0) + 1;
          curM = moisLu;
        }
      }
    }
    const dayNum = data[2][c];
    if (!dayNum || !curY || !curM) { dates.push(null); continue; }
    dates.push(`${curY}-${String(curM).padStart(2,'0')}-${String(Number(dayNum)).padStart(2,'0')}`);
  }
  return dates;
}
// ── GÉNÉRER LE PLANNING JSON ──────────────────────────────────────────
function generatePlanning(yearOverride) {
  const year = yearOverride || getActiveYear();
  const months = generatePlanningFromGardes(year);
  if (!months) return;

  // ── Mettre à jour CONFIG_TRANSITION ──────────────────────────────────
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const gardesSheet = ss.getSheetByName(`GARDES_${year}`);
  if (gardesSheet) {
    const nextStart = getPremierJourPlanning(year + 1);
    const dernierJour = new Date(nextStart);
    dernierJour.setDate(dernierJour.getDate() - 1);
    const dernierJourStr = `${dernierJour.getFullYear()}-${String(dernierJour.getMonth()+1).padStart(2,'0')}-${String(dernierJour.getDate()).padStart(2,'0')}`;

    const gardesData = gardesSheet.getDataRange().getValues();
    const dateToCol = buildDateToCol(gardesData, year);
    const colIdx = dateToCol[dernierJourStr];
    let gardeG = '', gardeG2 = '';
    if (colIdx !== undefined) {
      for (let r = 3; r < gardesData.length; r++) {
        const id = String(gardesData[r][0]).trim();
        const val = String(gardesData[r][colIdx] || '').trim();
        if (val === 'G') gardeG = id;
        if (val === 'G2') gardeG2 = id;
      }
    }
    if (gardeG || gardeG2) {
      const transSheet = ss.getSheetByName('CONFIG_TRANSITION');
      if (transSheet) {
        const transData = transSheet.getDataRange().getValues();
        const nextYear = year + 1;
        let found = false;
        for (let r = 1; r < transData.length; r++) {
          if (Number(transData[r][0]) === nextYear) {
            transSheet.getRange(r + 1, 2).setValue(gardeG);
            transSheet.getRange(r + 1, 3).setValue(gardeG2);
            found = true; break;
          }
        }
        if (!found) transSheet.appendRow([nextYear, gardeG, gardeG2]);
      }
    }
  }

  // ── Snapshot d'équité figé à la génération (lu depuis STATS_GARDES) ──
  let equiteInitiale = null;
  try {
    const stSheet = ss.getSheetByName(`STATS_GARDES_${year}`);
    if (stSheet && stSheet.getLastRow() > 1) {
      const sd = stSheet.getDataRange().getValues();
      // colonnes : 0 MEDECIN · 2 TOTAL G · 5 LUN · 6 MAR · 7 MER · 8 JEU · 9 VEN · 10 SAM · 11 DIM · 14 JF · 15 VEILLE JF · 20 VD
      equiteInitiale = sd.slice(1).filter(r => r[0]).map(r => Object.assign({
        id: String(r[0]).trim(),
        total: Number(r[2]) || 0,
        lu: Number(r[5]) || 0, ma: Number(r[6]) || 0, me: Number(r[7]) || 0,
        je: Number(r[8]) || 0, ve: Number(r[9]) || 0, sa: Number(r[10]) || 0, di: Number(r[11]) || 0,
        vd: Number(r[20]) || 0, jf: Number(r[14]) || 0, vjf: Number(r[15]) || 0,
        cible: Number(r[1]) || 0, cSa: Number(r[17]) || 0, cJe: Number(r[18]) || 0, cVd: Number(r[19]) || 0, cVjf: Number(r[21]) || 0,
        cJf: Number(r[22]) || 0,   // (05/09/2026) 6e axe : jours fériés
      }, champsWeStats_(sd, sd.indexOf(r))));   // (12/11/2026) V = vendredis, WE = samedis + dimanches, et sa part
    }
  } catch(e) { Logger.log('equiteInitiale: ' + e.message); }

  // ── Push planning_YYYY.json ──────────────────────────────────────────
  const monthsMin = months.map(m => Object.assign({}, m, {
    doctors: (m.doctors || []).map(d => Object.assign({}, d, {
      days: (d.days || []).map(e => {
        if (!e || typeof e !== 'object') return e;
        const o = {};
        for (const k in e) { const v = e[k]; if (v !== '' && v != null) o[k] = v; }
        return o;
      })
    }))
  }));
  /* (19/11/2026) Notes du planning (interne en réa, infos du jour) : publiées avec le planning,
     les MAR les voient après « Publier ». Échec de lecture → planning publié sans notes. */
  let notes = {};
  try { notes = loadPlanningNotes(); } catch (e) { Logger.log('notes du planning : ' + e.message); }
  /* (14/12/2026) Réa 1 de chaque jour ouvré, lu dans l'onglet REA1_{année} par la même
     fonction que les échanges et les contrôles (_rea1Jours_) : { 'AAAA-MM-JJ': id }.
     Les pages l'affichent (étiquette « R1 »). Onglet absent ou illisible → {} : rien ne s'affiche. */
  let rea1 = {};
  try {
    const r1 = (typeof _rea1Jours_ === 'function') ? _rea1Jours_(year) : {};
    Object.keys(r1).forEach(function (id) { Object.keys(r1[id]).forEach(function (ds) { rea1[ds] = id; }); });
  } catch (e) { Logger.log('Réa 1 du planning : ' + e.message); }
  const _planningJson = JSON.stringify({months: monthsMin, equiteInitiale, notes, rea1});
  // (Étape 3 confidentialité) Le Drive privé est le stockage UNIQUE du
  // planning — plus aucune copie publique sur GitHub. Un échec Drive
  // bloque la publication avec un message clair (même logique que le 401).
  try { savePlanningToDrive(`planning_${year}.json`, _planningJson); }
  catch(e) { throw new Error(`Publication échouée : enregistrement Drive impossible pour planning_${year}.json (${e.message}).`); }
  // ── Affectations_YYYY.json (Drive) ────────────────────────────────────
  try {
    const affectations = loadAffectations(year);
    savePlanningToDrive(`affectations_${year}.json`, JSON.stringify({year, affectations}));
  } catch(e) {
    Logger.log(`⚠️ Drive affectations échoué : ${e.message}`);
    logAction(`⚠️ Drive affectations_${year}.json : ${e.message}`);
  }
}

// ── NOUVEAU MOTEUR PLANNING V2 ────────────────────────────────────────
// Principe : MAR présent (pas dans ABSENT_CODES) → dans son secteur AFFECTATIONS_YYYY
// Plus de règles auto complexes. Le comité comble les cases vides via l'interface.
function generatePlanningFromGardes(year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(`GARDES_${year}`);
  if (!sheet) { Logger.log(`❌ Onglet GARDES_${year} introuvable`); return null; }
  const DOCTORS = getDoctorsFromMedecins(); // C1 : effectif réel (MEDECINS) au lieu de la liste en dur
  const FLAGS = getMedecinFlags(); // (C2-D3) flags/dates externalisés (cache → lecture unique)

  const data = sheet.getDataRange().getValues();
  const MOIS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin',
                   'Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const JOURS_WD = ['D','L','M','M','J','V','S'];

  const startDate = getPremierJourPlanning(year);
  const nextStart = getPremierJourPlanning(year + 1);
  const endDate = new Date(nextStart);
  endDate.setDate(nextStart.getDate() - 1);

  const jfYear = getJoursFeries(year);
  const jfNextYear = getJoursFeries(year + 1);

  // ── Construire la liste de tous les jours ────────────────────────────
  const allDays = [];
  const dtLoop = new Date(startDate);
  while (dtLoop <= endDate) {
    const dow = dtLoop.getDay();
    const m = dtLoop.getMonth() + 1;
    const d = dtLoop.getDate();
    const y = dtLoop.getFullYear();
    const ds = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    allDays.push({
      date: ds, day: d, weekday: JOURS_WD[dow], month: m, year: y, dow,
      isWeekend: dow === 0 || dow === 6,
      isFerie: jfYear.has(ds) || jfNextYear.has(ds),
    });
    dtLoop.setDate(dtLoop.getDate() + 1);
  }

  const dateToCol = buildDateToCol(data, year);

  // ── Lire les codes GARDES_YYYY par MAR ───────────────────────────────
  const doctorRows = {};
  for (let r = 3; r < data.length; r++) {
    const id = String(data[r][0]).trim();
    if (id) doctorRows[id] = data[r];
  }

  // ── Charger les données annexes ──────────────────────────────────────
  const affectations = loadAffectations(year);
  const planningOverrides = loadPlanningOverrides();

  // ── Grouper par mois ─────────────────────────────────────────────────
  const monthsSet = [];
  const seenMonths = new Set();
  allDays.forEach(d => {
    const key = `${d.year}-${d.month}`;
    if (!seenMonths.has(key)) { seenMonths.add(key); monthsSet.push({year: d.year, month: d.month}); }
  });

  const months = [];

  monthsSet.forEach(({year: y, month: m}) => {
    const monthDays = allDays.filter(d => d.year === y && d.month === m);

    // ── Codes GARDES pour ce mois ──────────────────────────────────────
    const gardesCodes = {}; // gardesCodes[marId][dayIndex] = code
    DOCTORS.forEach(doc => {
      gardesCodes[doc.id] = monthDays.map(day => {
        const colIdx = dateToCol[day.date];
        if (colIdx === undefined) return '';
        // (C2-D3) hors période d'activité (date_debut/date_fin) → ni présence ni rythme.
        // Empêche le 'A' du rythme 2/2 avant l'arrivée (ex. une arrivée le 28/09) / après le départ.
        const _dd0 = FLAGS.dateDebut[doc.id], _df0 = FLAGS.dateFin[doc.id];
        if ((_dd0 && day.date < _dd0) || (_df0 && day.date >= _df0)) return '';
        let code = String(doctorRows[doc.id]?.[colIdx] || '').trim();
        // Rythme 2/2 généralisé : case vide en semaine "off" → A
        if (!code && estSemaineOff(doc.id, day.date)) code = 'A';
        // (C2-D3) jours fixes non travaillés (ex. jeudi/vendredi) → TP, lus depuis MEDECINS
        const _tp = FLAGS.tpJoursFixes[doc.id];
        if (!code && !day.isFerie && _tp && _tp.has(day.dow)) code = 'TP';
        /* (01/12/2026) …et le TP passe devant les vacances : une semaine de vacances
           posée en entier écrit V sur les jours fixes, qui ne sont pas des jours
           travaillés. Affiché V, le jour partait vers la vue paie comme un jour de
           congé à décompter. GARDES n'est pas touché ; aucun compteur ne le compte. */
        if ((code === 'V' || code === 'VM' || code === 'VA') && !day.isFerie && _tp && _tp.has(day.dow)) code = 'TP';
        return code;
      });
    });

    // ── Construire le planning journalier ─────────────────────────────
    const days = monthDays.map(d => ({
      date: d.date, day: d.day, weekday: d.weekday, dow: d.dow,
      isWeekend: d.isWeekend, isFerie: d.isFerie,
    }));

    // (05/08/2026) Placements devenus caducs (MAR absent) — recensés, jamais appliqués.
    const planningCaducs = [];

    // result[marId][dayIdx] = {status, morning, afternoon, cs}
    const result = {};
    DOCTORS.forEach(doc => {
      result[doc.id] = days.map(() => ({status:'', morning:'', afternoon:'', cs:''}));
    });

    days.forEach((day, dayIdx) => {
      const isJourOuvre = !day.isWeekend && !day.isFerie;
      const dow = day.dow;

      // ── 1. Statuts depuis GARDES_YYYY ──────────────────────────────
      DOCTORS.forEach(doc => {
        const code = gardesCodes[doc.id][dayIdx];
        result[doc.id][dayIdx].status = code;
      });

      // ── 2. Weekend / férié : gardes uniquement ─────────────────────
      if (!isJourOuvre) {
        DOCTORS.forEach(doc => {
          const st = result[doc.id][dayIdx].status;
          if (st === 'G') { result[doc.id][dayIdx].morning = 'REA'; result[doc.id][dayIdx].afternoon = 'REA'; }
          if (st === 'G2') { result[doc.id][dayIdx].morning = 'MAT'; result[doc.id][dayIdx].afternoon = 'MAT'; }
        });
        // Appliquer overrides weekend aussi
        const dayOv = planningOverrides[day.date] || {};
        Object.entries(dayOv).forEach(([docId, ov]) => {
          if (!DOCTORS.find(d => d.id === docId)) return;
          /* (05/08/2026) Même règle qu'en semaine (§4) : le statut prime.
             presentsPool n'est pas construit ici → critère identique appliqué
             directement (ABSENT_CODES + fenêtre d'activité). Les gardes G/G2
             posées juste au-dessus ne sont PAS dans ABSENT_CODES : un MAR de
             garde reste plaçable, comme avant. */
          const _stW = gardesCodes[docId] ? gardesCodes[docId][dayIdx] : '';
          const _ddW = FLAGS.dateDebut[docId], _dfW = FLAGS.dateFin[docId];
          if (CADUC_ABSENT_CODES.has(_stW) || (_ddW && day.date < _ddW) || (_dfW && day.date >= _dfW)) {
            planningCaducs.push({ date: day.date, marId: docId, statut: _stW || '(hors activité)' });
            return;
          }
          if (ov.morning)   result[docId][dayIdx].morning   = ov.morning;
          if (ov.afternoon) result[docId][dayIdx].afternoon = ov.afternoon;
        });
        return;
      }

      // ── 3. Jour ouvré : affectation secteur ────────────────────────
      // Déterminer qui est présent en journée
      // Absent = code dans ABSENT_CODES (G, G2, RG, V, F, CTP, R, A)
      // I = indispo garde MAIS présent en journée → inclus
      const presentsPool = DOCTORS.filter(doc => {
        const code = gardesCodes[doc.id][dayIdx];
        if (ABSENT_CODES.has(code)) return false;
        // (C2-D3) gates nominatives → génériques date_debut/date_fin (MEDECINS)
        const _dd = FLAGS.dateDebut[doc.id], _df = FLAGS.dateFin[doc.id];
        if (_dd && day.date < _dd) return false; // pas encore actif
        if (_df && day.date >= _df) return false; // n'est plus actif
        return true;
      });

      const getSecteur = (docId) => normalizeAffectation(affectations[docId]?.[m]);

      // ── 3a. Affecter chaque MAR présent à son secteur ──────────────
      presentsPool.forEach(doc => {
        const secteur = getSecteur(doc.id);
        result[doc.id][dayIdx].morning   = secteur;
        result[doc.id][dayIdx].afternoon = secteur;
      });
// ── 3a-bis. Secteur interventionnel, le JEUDI ────────────────────
      // MATIN  : le MAR affecté CI bascule en RI (jeudi = radio interventionnelle).
      // APRÈS-MIDI : il n'y a JAMAIS de bloc cardio le jeudi. Le code le laissait
      // pourtant en 'CI' « pour justifier la consult CS-INTER » — ce qui affichait
      // quelqu'un dans un bloc fermé (corrigé 07/2026). Il fait sa consultation,
      // il ne peut pas être au bloc en même temps : on vide le secteur de ce
      // demi-jour. Une valeur vide est ignorée au rendu → aucune ligne de bloc.
      if (dow === 4) {
        presentsPool.forEach(doc => {
          if (getSecteur(doc.id) !== 'CI') return;
          if (result[doc.id][dayIdx].morning === 'CI') {
            result[doc.id][dayIdx].morning = 'RI';
          }
          if (result[doc.id][dayIdx].afternoon === 'CI') {
            result[doc.id][dayIdx].afternoon = '';
          }
        });
      }
      // ── 3b. DVI (mardi matin uniquement) ──────────────────────────
      if (dow === 2) {
        const _dvi = _dviHabilites_();
        const dviDoc = presentsPool.find(doc => _dvi.includes(String(doc.id).toUpperCase()));
        if (dviDoc) {
          result[dviDoc.id][dayIdx].morning = 'DVI';
          // L'après-midi reste sur son secteur d'affectation
        }
      }
// ── 3b-bis + 3c. Auto-affectation des consultations ─────────────
      // DÉSACTIVÉE par défaut (GENERER_CONSULTATIONS=false) : le comité place chaque
      // MAR à la main sur des créneaux vides « à pourvoir ». Les placements comité
      // (dont la consult libérale endo, tag LIB) arrivent via les overrides (§4 ci-dessous).
      if (GENERER_CONSULTATIONS) {
      const csAmRules = (CS_RULES[dow] || {am: []}).am || [];
      const csAmUsed = new Set();
      csAmRules.forEach(([secteurAffil, csCode]) => {
        // MAR affilié à ce secteur, posté là le matin, pas déjà pris
        let candidate = presentsPool.find(doc =>
          !csAmUsed.has(doc.id) &&
          getSecteur(doc.id) === secteurAffil &&
          result[doc.id][dayIdx].morning === secteurAffil
        );
        // Fallback : un VOLANT
        if (!candidate) {
          candidate = presentsPool.find(doc =>
            !csAmUsed.has(doc.id) &&
            getSecteur(doc.id) === 'VOLANT' &&
            result[doc.id][dayIdx].morning === 'VOLANT'
          );
        }
        if (candidate) {
          result[candidate.id][dayIdx].morning = csCode;   // consult le matin
          result[candidate.id][dayIdx].cs = csCode;
          // afternoon reste = secteur d'affiliation (posé en 3a) → retour secteur
          csAmUsed.add(candidate.id);
        }
        // sinon → case flash matin (géré côté frontend)
      });
      // ── 3c. CS après-midi ─────────────────────────────────────────
      const csRules = (CS_RULES[dow] || {pm: []}).pm;
      csRules.forEach(([secteurAffil, csCode]) => {
        // Chercher un MAR présent affecté à ce secteur
        let candidate = presentsPool.find(doc =>
          !String(result[doc.id][dayIdx].morning || '').startsWith('CS-') &&
          getSecteur(doc.id) === secteurAffil &&
          result[doc.id][dayIdx].afternoon === secteurAffil
        );
        // Fallback : un VOLANT
        if (!candidate) {
          candidate = presentsPool.find(doc =>
            !String(result[doc.id][dayIdx].morning || '').startsWith('CS-') &&
            getSecteur(doc.id) === 'VOLANT' &&
            result[doc.id][dayIdx].afternoon === 'VOLANT'
          );
        }
        if (candidate) {
          result[candidate.id][dayIdx].afternoon = csCode;
          result[candidate.id][dayIdx].cs = csCode;
        }
        // Si pas de candidate → case flash (cs reste vide, géré côté frontend)
      });
      } // fin if (GENERER_CONSULTATIONS) — sinon consultations laissées vides

      // ── 3d. CS-ORL → désormais géré en 3b-bis (consultation du matin) ─

      // ── 4. Appliquer PLANNING_OVERRIDES (dernier layer) ────────────
      /* (05/08/2026) PLACEMENT CADUC — récit : docs/JOURNAL-Planning-Med.md §80 */
      const dayOv = planningOverrides[day.date] || {};
      Object.entries(dayOv).forEach(([docId, ov]) => {
        if (!DOCTORS.find(d => d.id === docId)) return;
        /* (05/08/2026, décision du service) Les critères sont ceux du PANNEAU
           de placement (dispo_jour), PAS ceux de presentsPool : un MAR en TP
           ou en récup (R) reste RÉQUISITIONNABLE en dernier recours — le
           panneau le propose, le placement doit donc tenir. Ne sont écartés
           que les vraies absences (congés, formation, RG, absence longue). */
        if (CADUC_ABSENT_CODES.has(gardesCodes[docId] ? gardesCodes[docId][dayIdx] : '')) {
          planningCaducs.push({ date: day.date, marId: docId,
                                statut: result[docId][dayIdx].status || '(hors activité)' });
          return;
        }
        if (ov.morning)   result[docId][dayIdx].morning   = ov.morning;
        if (ov.afternoon) result[docId][dayIdx].afternoon = ov.afternoon;
        if (ov.tag === 'LIB') result[docId][dayIdx].lib = true;   // consult libérale endo (affectation manuelle du comité)
      });

      // ── 5. Demi-journée de vacances (VM matin / VA après-midi) ─────
      /* (27/10/2026) Le MAR travaille l'autre demi-journée : il reste dans
         presentsPool (VM/VA ne sont pas dans ABSENT_CODES), puis la demi-journée
         posée est remplacée par 'V' — en DERNIER, après les overrides, pour
         qu'aucun placement ne l'y fasse réapparaître. 'V' n'est pas un secteur :
         le planning ne l'affiche dans aucune ligne ce demi-jour-là, et l'écran
         du comité le compte absent (contrôle « à placer »). */
      DOCTORS.forEach(doc => {
        const st = result[doc.id][dayIdx].status;
        if (st !== 'VM' && st !== 'VA') return;
        const champ = st === 'VM' ? 'morning' : 'afternoon';
        const e = result[doc.id][dayIdx];
        if (e.cs && e[champ] === e.cs) e.cs = '';
        e[champ] = 'V';
      });

      // ── 6. Formation la journée, 18 h ou garde gardés (12/12/2026, FORMATIONS_GARDE) ──
      /* Le statut reste 18 / G / G2 (le poste du soir, compté partout) ; `form` dit la
         journée. Un jour ouvré, le MAR quitte son secteur (placements compris : dernier
         layer). Si le 18 h ou la garde est parti chez un collègue, il reste en formation :
         statut publié 'F'. Sur toute autre absence, la ligne ne change rien. */
      const _FG = (typeof _formationsGarde_ === 'function') ? _formationsGarde_() : new Set();   // gardes.gs
      if (_FG.size) DOCTORS.forEach(doc => {
        if (!_FG.has(day.date + '|' + String(doc.id).toUpperCase())) return;
        const e = result[doc.id][dayIdx], st = String(e.status || '').toUpperCase();
        if (FORMGARDE_CODES[st]) e.form = true;
        else if (!st) e.status = 'F';
        else return;
        if (isJourOuvre) { e.morning = ''; e.afternoon = ''; e.cs = ''; delete e.lib; }
      });
    });

    // ── Calculer les semaines et leur statut de validation ─────────────
    const weeksInMonth = [];
    const seenWeeks = new Set();
    days.forEach(day => {
      const w = getISOWeek(day.date);
      if (!seenWeeks.has(w)) {
        seenWeeks.add(w);
        weeksInMonth.push({ isoWeek: w });
      }
    });

    // (C2-D3) Exclure du mois publié les MAR dont [date_debut, date_fin] ne recouvre
    // pas (y,m). Reproduit les anciennes gates nominatives et gère tout arrivant/partant
    // (ex. une arrivante : plus de rythme 'A' affiché avant sa prise de fonctions).
    const _firstDay = `${y}-${String(m).padStart(2,'0')}-01`;
    const _lastDom  = new Date(y, m, 0).getDate();
    const _lastDay  = `${y}-${String(m).padStart(2,'0')}-${String(_lastDom).padStart(2,'0')}`;
    const _horsMois = (id) => {
      const dd = FLAGS.dateDebut[id], df = FLAGS.dateFin[id];
      if (df && df <= _firstDay) return true; // parti avant/au 1er du mois (date_fin = 1er jour absent)
      if (dd && dd >  _lastDay)  return true; // arrive après la fin du mois
      return false;
    };
    const doctors = DOCTORS
      .filter(doc => !_horsMois(doc.id))
      .map(doc => ({ id: doc.id, initials: doc.initials, days: result[doc.id] }));

    const label = y === year
      ? `${MOIS_FR[m-1]} ${year}`
      : `${MOIS_FR[m-1]} ${y}`;

    months.push({
      id: `${y}-${String(m).padStart(2,'0')}`,
      label, year: y, month: m,
      days, doctors,
      weeks: weeksInMonth,
    });

    Logger.log(`✅ ${label} généré (${weeksInMonth.length} semaines)`);
    /* (05/08/2026) Trace des placements caducs — récit : docs/JOURNAL-Planning-Med.md §81 */
    if (planningCaducs.length) {
      Logger.log(`⚠️ ${label} : ${planningCaducs.length} placement(s) ignoré(s) — MAR absent ce jour-là : ` +
        planningCaducs.slice(0, 8).map(x => `${x.marId} ${x.date} (${x.statut})`).join(', ') +
        (planningCaducs.length > 8 ? ` … et ${planningCaducs.length - 8} autre(s)` : ''));
    }
    try {
      const _p = PropertiesService.getScriptProperties();
      const _prec = JSON.parse(_p.getProperty('PLANNING_CADUCS') || '[]');
      _p.setProperty('PLANNING_CADUCS', JSON.stringify(_caducsFusionner_(_prec, label, planningCaducs)));
    } catch (e) { /* trace best-effort */ }
  });

  return months;
}

// ── STOCKAGE PRIVÉ DRIVE (Étape 1 confidentialité) ────────────────────
// Les JSON du planning sont aussi rangés dans un dossier Drive PRIVÉ
// ("Planning-Med-JSON") du compte planningmedic. À terme (étape 3), ce
// stockage remplacera la copie publique GitHub. Fichier écrasé à chaque
// publication (une seule version par nom).
const DRIVE_JSON_FOLDER = 'Planning-Med-JSON';

function _getDriveJsonFolder() {
  const it = DriveApp.getFoldersByName(DRIVE_JSON_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(DRIVE_JSON_FOLDER);
}

// Tous les fichiers de ce nom situés dans UN dossier nommé DRIVE_JSON_FOLDER
// (gère les doublons de dossier ET de fichier — Drive les autorise).
function _jsonFilesByName_(fileName) {
  const out = [];
  const it = DriveApp.getFilesByName(fileName);
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed && f.isTrashed()) continue;
    const ps = f.getParents();
    let inFolder = false;
    while (ps.hasNext()) { if (ps.next().getName() === DRIVE_JSON_FOLDER) { inFolder = true; break; } }
    if (inFolder) out.push(f);
  }
  out.sort((a, b) => b.getLastUpdated() - a.getLastUpdated()); // plus récent d'abord
  return out;
}

function savePlanningToDrive(fileName, content) {
  const files = _jsonFilesByName_(fileName);
  if (files.length) {
    files[0].setContent(content);                              // met à jour le plus récent
    for (let i = 1; i < files.length; i++) files[i].setTrashed(true); // dédoublonne les anciens
  } else {
    _getDriveJsonFolder().createFile(fileName, content, 'application/json');
  }
  Logger.log(`✅ ${fileName} rangé dans Drive (${DRIVE_JSON_FOLDER}) — ${files.length} copie(s) préexistante(s)` + (files.length > 1 ? `, ${files.length - 1} ancienne(s) mise(s) à la corbeille` : ''));
}

function readPlanningFromDrive(fileName) {
  const files = _jsonFilesByName_(fileName);
  if (!files.length) return null;
  return files[0].getBlob().getDataAsString();               // lit toujours le plus récent
}





// À exécuter UNE FOIS avant la suppression des JSON publics (étape 3b) :
// copie chaque planning_/affectations_ encore présent sur GitHub vers Drive.
// ── PUSH FICHIER GITHUB ───────────────────────────────────────────────
function pushFileToGitHub(fileName, content) {
  const apiUrl = `https://api.github.com/repos/${GITHUB_USER}/${GITHUB_REPO}/contents/${fileName}`;
  let sha = '';
  try {
    const getResp = UrlFetchApp.fetch(apiUrl, {
      headers: {Authorization: `token ${getGithubToken()}`},
      muteHttpExceptions: true,
    });
    if (getResp.getResponseCode() === 200) sha = JSON.parse(getResp.getContentText()).sha;
  } catch(e) {}

  const body = {
    message: `Update ${fileName} - ${new Date().toISOString()}`,
    content: Utilities.base64Encode(Utilities.newBlob(content).getBytes()),
    branch: GITHUB_BRANCH,
  };
  if (sha) body.sha = sha;

  const resp = UrlFetchApp.fetch(apiUrl, {
    method: 'PUT',
    headers: {Authorization: `token ${getGithubToken()}`, 'Content-Type': 'application/json'},
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  if (code === 200 || code === 201) {
    Logger.log(`✅ ${fileName} mis à jour sur GitHub`);
    return { ok: true, code: code };
  }
  const errBody = resp.getContentText().slice(0, 300);
  Logger.log(`❌ GitHub error ${code} pour ${fileName}: ${errBody}`);
  logAction(`❌ Push échoué ${fileName}: ${errBody.slice(0, 100)}`);
  return { ok: false, code: code, body: errBody };
}

// Message clair (pour l'utilisateur) à partir d'un push GitHub raté.
// (Étape 3) pushToGitHub (rétrocompat) supprimé — aucun appelant.
// pushFileToGitHub est conservé : il sert encore à pousser les pages HTML.

// ── TRIGGERS ─────────────────────────────────────────────────────────
function onEdit(e) {
  const sheetName = e.source.getActiveSheet().getName();
  const year = getActiveYear();
  if (
    sheetName === `AFFECTATIONS_${year}` ||
    sheetName === `GARDES_${year}` ||
    sheetName === 'PLANNING_OVERRIDES'
  ) {
    // Republication auto silencieuse : on log l'échec sans bloquer l'édition de la
    // feuille (c'est le bouton « Publier » qui, lui, remonte les erreurs à l'écran).
    try { generatePlanning(); } catch (err) { Logger.log('onEdit republication échouée : ' + err.message); }
  }
}

// (03/12/2026) TRAÇABILITÉ — une ligne TRACES par case du planning réellement changée,
// avec l'ancienne valeur (« — » = rien de posé, le planning de base s'applique).
// Appelée par les deux écritures ci-dessous, donc quel que soit le chemin : appel
// direct de la page admin ou relais du comité (journal.gs). Jamais bloquant.
function _tracePlacement_(lignes, date, marId, avM, avA, setM, setA, morning, afternoon, par) {
  try {
    const t = function (v) { const x = String(v == null ? '' : v).trim(); return x === '' ? '—' : x; };
    const bouts = [];
    if (setM && t(avM) !== t(morning)) bouts.push('matin : ' + t(avM) + ' → ' + t(morning));
    if (setA && t(avA) !== t(afternoon)) bouts.push('après-midi : ' + t(avA) + ' → ' + t(afternoon));
    if (!bouts.length) return;
    lignes.push({ annee: String(date).slice(0, 4), quoi: 'case du planning', mar: String(marId).toUpperCase(), jour: date,
                  par: par || 'comité', detail: bouts.join(' ; ') });
  } catch (e) {}
}

// ── ÉCRIRE UN PLANNING OVERRIDE (appelé depuis admin.html via API) ────
// Quand le comité place un MAR dans une case flash
function savePlanningOverride(date, marId, morning, afternoon, comment, par) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('PLANNING_OVERRIDES');
  if (!sheet) {
    sheet = ss.insertSheet('PLANNING_OVERRIDES');
    sheet.getRange(1,1,1,5).setValues([['DATE','MAR_ID','MATIN','APREM','COMMENTAIRE']]);
    sheet.getRange(1,1,1,5).setFontWeight('bold');
    sheet.setColumnWidth(1,100); sheet.setColumnWidth(2,100);
    sheet.setColumnWidth(3,80); sheet.setColumnWidth(4,80); sheet.setColumnWidth(5,200);
  }
  // Un demi-jour vaut null OU '' → « non modifié » : on NE touche PAS cette colonne.
  // (Le frontend n'envoie jamais '' comme valeur réelle : un retrait envoie 'VOLANT'.)
  // Plus aucune recopie matin→après-midi : les deux demi-journées sont indépendants.
  const setM = (morning != null && morning !== '');
  const setA = (afternoon != null && afternoon !== '');
  // Verrou : évite que deux poses quasi simultanées créent DEUX lignes pour le même (date, MAR)
  // (cause des doublons type "ORT/REA" + "VOLANT/VOLANT" où la 2e écrasait la 1re à la lecture).
  const lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch(e) { Logger.log('savePlanningOverride : verrou indisponible, on continue'); }
  try {
    const data = sheet.getDataRange().getValues();
    // Toutes les lignes existantes pour ce (date, MAR)
    const rows = [];
    for (let r = 1; r < data.length; r++) {
      const rawDate = data[r][0];
      const existDate = rawDate instanceof Date
        ? `${rawDate.getFullYear()}-${String(rawDate.getMonth()+1).padStart(2,'0')}-${String(rawDate.getDate()).padStart(2,'0')}`
        : String(rawDate).trim();
      if (existDate === date && String(data[r][1]).trim().toUpperCase() === marId.toUpperCase()) rows.push(r);
    }
    const _traces = [];   // (03/12/2026) ancienne → nouvelle valeur
    if (rows.length) {
      const keep = rows[0];                     // on met à jour la 1re ligne
      (typeof _tracePlacement_ === 'function') && _tracePlacement_(_traces, date, marId, data[keep][2], data[keep][3], setM, setA, morning, afternoon, par);
      if (setM) sheet.getRange(keep+1, 3).setValue(morning);
      if (setA) sheet.getRange(keep+1, 4).setValue(afternoon);
      if (comment) sheet.getRange(keep+1, 5).setValue(comment);
      // Déduplication : supprimer les éventuelles lignes en trop (de la fin vers le début)
      for (let i = rows.length - 1; i >= 1; i--) sheet.deleteRow(rows[i] + 1);
      Logger.log(`✅ Override MAJ : ${marId} le ${date}${rows.length>1?` — ${rows.length-1} doublon(s) supprimé(s)`:''}`);
    } else {
      sheet.appendRow([date, marId.toUpperCase(), setM ? morning : '', setA ? afternoon : '', comment || '']);
      Logger.log(`✅ Override ajouté : ${marId} le ${date} → M:${setM?morning:'—'} A:${setA?afternoon:'—'}`);
      (typeof _tracePlacement_ === 'function') && _tracePlacement_(_traces, date, marId, '', '', setM, setA, morning, afternoon, par);
    }
    if (_traces.length && typeof historiser_ === 'function') historiser_(_traces);
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

// ── ENREGISTRER PLUSIEURS OVERRIDES EN UNE EXÉCUTION (batch) ─────────
// (28/07/2026) Le comité place >20 MARs par session : un appel unitaire par clic
// saturait la Web App (mesure du 28/07 : bridage HTTP 404, 10 poses perdues sur 34,
// 3 à 44 s par appel). Un seul appel = un verrou, UNE lecture de l'onglet,
// toutes les lignes écrites d'un coup.
// Sémantique par demi-jour identique à l'unitaire : null ou '' = « ne pas toucher ».
// REJOUABLE sans risque : chaque ligne est visée par le couple (date, MAR) —
// renvoyer le même lot met à jour, ne duplique jamais.
function savePlanningOverridesBatch(items, par) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('PLANNING_OVERRIDES');
  if (!sheet) {
    sheet = ss.insertSheet('PLANNING_OVERRIDES');
    sheet.getRange(1,1,1,5).setValues([['DATE','MAR_ID','MATIN','APREM','COMMENTAIRE']]);
    sheet.getRange(1,1,1,5).setFontWeight('bold');
    sheet.setColumnWidth(1,100); sheet.setColumnWidth(2,100);
    sheet.setColumnWidth(3,80); sheet.setColumnWidth(4,80); sheet.setColumnWidth(5,200);
  }
  // 1. Fusionner les items par (date, MAR) : le comité peut poser le matin PUIS
  //    l'après-midi du même MAR dans la même rafale — le dernier passage gagne,
  //    demi-jour par demi-jour.
  const merged = {};   // 'date|MARID' → {date, marId, morning, afternoon, comment}
  const order = [];
  (items || []).forEach(function(it) {
    const date = String(it.date || '').trim();
    const marId = String(it.marId || '').trim().toUpperCase();
    if (!date || !marId) return;
    const key = date + '|' + marId;
    if (!merged[key]) { merged[key] = {date: date, marId: marId, morning: null, afternoon: null, comment: ''}; order.push(key); }
    if (it.morning != null && it.morning !== '') merged[key].morning = it.morning;
    if (it.afternoon != null && it.afternoon !== '') merged[key].afternoon = it.afternoon;
    if (it.comment) merged[key].comment = it.comment;
  });
  if (!order.length) return {saved: 0};

  const lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch(e) { Logger.log('savePlanningOverridesBatch : verrou indisponible, on continue'); }
  try {
    // 2. UNE lecture, index (date|MAR) → n° de lignes existantes
    //    (même normalisation des dates que l'unitaire : cellule Date ou texte)
    const data = sheet.getDataRange().getValues();
    const rowsByKey = {};
    for (let r = 1; r < data.length; r++) {
      const rawDate = data[r][0];
      const existDate = rawDate instanceof Date
        ? `${rawDate.getFullYear()}-${String(rawDate.getMonth()+1).padStart(2,'0')}-${String(rawDate.getDate()).padStart(2,'0')}`
        : String(rawDate).trim();
      const k = existDate + '|' + String(data[r][1]).trim().toUpperCase();
      (rowsByKey[k] = rowsByKey[k] || []).push(r);
    }
    // 3. Mises à jour des lignes existantes + collecte des ajouts et des doublons
    const toAppend = [];
    const toDelete = [];
    const traces = [];   // (03/12/2026) ancienne → nouvelle valeur, une ligne par case changée
    let updated = 0;
    order.forEach(function(key) {
      const it = merged[key];
      const rows = rowsByKey[key];
      const setM = (it.morning != null && it.morning !== '');
      const setA = (it.afternoon != null && it.afternoon !== '');
      if (rows && rows.length) {
        const keep = rows[0];
        (typeof _tracePlacement_ === 'function') && _tracePlacement_(traces, it.date, it.marId, data[keep][2], data[keep][3], setM, setA, it.morning, it.afternoon, par);
        if (setM) sheet.getRange(keep+1, 3).setValue(it.morning);
        if (setA) sheet.getRange(keep+1, 4).setValue(it.afternoon);
        if (it.comment) sheet.getRange(keep+1, 5).setValue(it.comment);
        for (let i = 1; i < rows.length; i++) toDelete.push(rows[i]);
        updated++;
      } else {
        toAppend.push([it.date, it.marId, setM ? it.morning : '', setA ? it.afternoon : '', it.comment || '']);
        (typeof _tracePlacement_ === 'function') && _tracePlacement_(traces, it.date, it.marId, '', '', setM, setA, it.morning, it.afternoon, par);
      }
    });
    // 4. Doublons : suppression APRÈS toutes les mises à jour, de la FIN vers le
    //    DÉBUT — une suppression ne décale que les lignes situées en dessous.
    toDelete.sort(function(a,b){ return b-a; }).forEach(function(r){ sheet.deleteRow(r+1); });
    // 5. Ajouts en un seul bloc
    if (toAppend.length) sheet.getRange(sheet.getLastRow()+1, 1, toAppend.length, 5).setValues(toAppend);
    Logger.log(`✅ Batch overrides : ${updated} mise(s) à jour, ${toAppend.length} ajout(s), ${toDelete.length} doublon(s) supprimé(s)`);
    if (traces.length && typeof historiser_ === 'function') historiser_(traces);
    return {saved: updated + toAppend.length};
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}



// ═════════════════════════════════════════════════════════════════════
// SAUVEGARDE AUTOMATIQUE DU CLASSEUR (assurance-vie du système)
// Copie hebdomadaire du Google Sheet maître dans un dossier Drive dédié,
// avec rotation (8 copies conservées ≈ 2 mois d'historique).
// Installation (une seule fois) : exécuter installBackupTrigger() ci-dessous.
// ═════════════════════════════════════════════════════════════════════
const BACKUP_FOLDER_NAME = 'Planning-Med-Backups';
const BACKUP_KEEP = 8;

function backupHebdo() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER_NAME);
  const stamp = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  const name = 'Backup ' + stamp + ' — ' + ss.getName();
  DriveApp.getFileById(ss.getId()).makeCopy(name, folder);

  // Rotation : ne garder que les BACKUP_KEEP copies les plus récentes
  const files = [];
  const fit = folder.getFiles();
  while (fit.hasNext()) { const f = fit.next(); if (f.getName().indexOf('Backup ') === 0) files.push(f); }
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  const purged = files.slice(BACKUP_KEEP);
  purged.forEach(f => f.setTrashed(true));

  const msg = `backupHebdo — ${name}` + (purged.length ? ` (${purged.length} ancienne(s) copie(s) purgée(s))` : '');
  Logger.log(msg);
  try { logAction(msg); } catch (e) {}
}

function installBackupTrigger() {
  // Idempotent : supprime les déclencheurs existants puis (ré)installe — lundi ~4 h.
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'backupHebdo') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('backupHebdo').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(4).create();
  Logger.log('✅ Déclencheur backupHebdo installé (lundi ~4 h, rotation ' + BACKUP_KEEP + ' copies)');
}

// ══════════════════════════════════════════════════════════════════════
// NOTIFICATIONS DE CHANGEMENT DE PLANNING
// ══════════════════════════════════════════════════════════════════════
// Principe : on ne surveille PAS les gestes du comité, on compare deux états.
//   - planning_{année}.json          → l'état courant (écrit par generatePlanning)
//   - planning_{année}_notifie.json  → l'état au dernier envoi (écrit ici seulement)
// Un changement posé puis annulé avant l'envoi ne produit donc aucun mail.
//
// Déclenchement : chaque publication arme un minuteur de NOTIF_DELAI_MIN minutes
// et annule le précédent. Les mails ne partent qu'après une accalmie complète.
//
// Ce module ne touche AUCUN chemin d'écriture du planning. S'il échoue, la
// publication reste valide : notifPlanifier() est appelée dans un try/catch.
// ──────────────────────────────────────────────────────────────────────

const NOTIF_DELAI_MIN   = 10;                  // accalmie avant envoi
const NOTIF_PROP_ACTIVE = 'NOTIF_ACTIVE';      // 'O' = système allumé
const NOTIF_PROP_TEST   = 'NOTIF_EMAIL_TEST';  // si renseignée : tout part là
const NOTIF_PROP_YEAR   = 'NOTIF_YEAR';
const NOTIF_SITE        = 'https://planningmedic.github.io/index.html';

// Codes du classeur → français lisible. Un code absent d'ici est traité comme
// un secteur (bloc, consultation…) et non comme un statut.
const NOTIF_STATUTS = {
  'G':   'garde réanimation',
  'G2':  'garde Mater/Bloc',
  'RG':  'repos de garde',
  'R':   'récupération de samedi',
  '18':  '18h',
  'V':   'vacances',
  'VAC': 'vacances',
  'VM':  'vacances le matin',
  'VA':  'vacances l\'après-midi',
  'F':   'formation',
  'FORM':'formation',
  'TP':  'jour de temps partiel',
  'CTP': 'jour de temps partiel',
  'CL':  'congé long',
  'CP':  'congé paternité',
  'A':   'absence',
};

// (28/08/2026) Statuts sous lesquels le MAR travaille QUAND MEME en secteur.
// Pour eux, le secteur fait partie de l'information : une astreinte 18h passee
// de volant a reanimation est un vrai changement. Sans cette table, le mail
// affichait « 18h » des deux cotes de la carte et n'apprenait rien.
// Une garde n'y figure pas : son secteur est deduit (REA / MAT), le repeter
// donnerait « garde reanimation - Reanimation ».
const NOTIF_STATUT_AVEC_SECTEUR = { '18': true };

const NOTIF_JOURS = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const NOTIF_MOIS  = ['janvier','février','mars','avril','mai','juin',
                     'juillet','août','septembre','octobre','novembre','décembre'];

// ── Armer / réarmer le minuteur ───────────────────────────────────────
// Appelée après chaque publication. Supprime le minuteur en attente et en
// repose un neuf : tant que le comité publie, rien ne part.
/* (25/08/2026) La propriété ne portait qu'UNE année et l'écrasait à chaque appel — récit : docs/JOURNAL-Planning-Med.md §82 */
function notifPlanifier(year) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'notifEnvoyer') ScriptApp.deleteTrigger(t);
  });
  const props = PropertiesService.getScriptProperties();
  const y = Number(year || getActiveYear());
  const file = _notifFileAnnees_(props);
  if (file.indexOf(y) < 0) file.push(y);
  props.setProperty(NOTIF_PROP_YEAR, JSON.stringify(file));
  ScriptApp.newTrigger('notifEnvoyer')
    .timeBased().after(NOTIF_DELAI_MIN * 60 * 1000).create();
}

/* Lit la file d'années en attente. Accepte l'ancien format (une année seule, ex.
   « 2027 ») pour ne rien perdre au moment de la bascule. */
function _notifFileAnnees_(props) {
  const brut = String(props.getProperty(NOTIF_PROP_YEAR) || '').trim();
  if (!brut) return [];
  try {
    const v = JSON.parse(brut);
    if (Array.isArray(v)) return v.map(Number).filter(function (x) { return x > 0; });
    if (Number(v) > 0) return [Number(v)];
  } catch (e) {
    if (Number(brut) > 0) return [Number(brut)];   // ancien format
  }
  return [];
}

// ── Recaler la photo de référence sans rien envoyer ───────────────────
// À utiliser après une génération annuelle ou le wizard : envoyerRecapGardes
// fait déjà le travail, le notifieur doit se taire.
function notifRecaler(year) {
  const y = year || getActiveYear();
  const courant = readPlanningFromDrive('planning_' + y + '.json');
  if (!courant) { Logger.log('notifRecaler : planning_' + y + '.json introuvable'); return; }
  savePlanningToDrive('planning_' + y + '_notifie.json', courant);
  savePlanningToDrive('planning_' + y + '_paie.json', courant);   // (18/10/2026) la photo du mail paie aussi
  logAction('notifRecaler ' + y + ' — photos de référence (MAR et paie) remises à jour, aucun envoi');
}

// ── Envoi (cible du minuteur) ─────────────────────────────────────────
function notifEnvoyer() {
  // Le minuteur est à usage unique : il se supprime lui-même.
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'notifEnvoyer') ScriptApp.deleteTrigger(t);
  });

  const props = PropertiesService.getScriptProperties();
  const actif = String(props.getProperty(NOTIF_PROP_ACTIVE) || '').trim().toUpperCase() === 'O';

  /* Toutes les années en attente sont traitées, pas seulement la dernière publiée.
     La file est vidée d'entrée : si une année échoue, sa photo n'est pas recalée et
     ses changements repartiront à la prochaine publication — jamais perdus. */
  const file = _notifFileAnnees_(props);
  props.deleteProperty(NOTIF_PROP_YEAR);
  const annees = file.length ? file : [getActiveYear()];
  annees.forEach(function (an) { _notifEnvoyerAnnee_(an, actif); });
}

function _notifEnvoyerAnnee_(year, actif) {

  const refName = 'planning_' + year + '_notifie.json';
  const courantRaw = readPlanningFromDrive('planning_' + year + '.json');
  if (!courantRaw) { logAction('notifEnvoyer — planning_' + year + '.json introuvable, abandon'); return; }

  /* (18/10/2026) Mail des secrétaires de paie. AVANT le test de l'interrupteur :
     il a sa propre photo et sa propre condition (CONFIG / PAIE_EMAILS). Isolé :
     son échec ne touche jamais les mails aux MAR, et inversement. */
  try {
    const _pa = _paieEnvoyerAnnee_(year, courantRaw);
    if (_pa.nb || _pa.erreur) logAction('mail paie ' + year + ' — ' + _pa.nb + ' changement(s), '
      + (_pa.envoye ? 'envoyé' : 'NON envoyé (' + _pa.erreur + ') → photo paie non recalée'));
    if (_pa.erreur) {   // l'année revient dans la file : nouvel essai au prochain passage
      const _pp = PropertiesService.getScriptProperties(), _pf = _notifFileAnnees_(_pp);
      if (_pf.indexOf(year) < 0) { _pf.push(year); _pp.setProperty(NOTIF_PROP_YEAR, JSON.stringify(_pf)); }
    }
  } catch (e) { logAction('mail paie ' + year + ' — erreur : ' + e.message); }

  const refRaw = readPlanningFromDrive(refName);

  // Système éteint, ou toute première exécution : on prend la photo, on se tait.
  if (!actif || !refRaw) {
    savePlanningToDrive(refName, courantRaw);
    logAction('notifEnvoyer ' + year + ' — ' +
      (actif ? 'première exécution' : 'système éteint') + ', photo prise, aucun envoi');
    return;
  }

  let avant, apres;
  try {
    avant = _notifAplatir(JSON.parse(refRaw));
    apres = _notifAplatir(JSON.parse(courantRaw));
  } catch (e) {
    logAction('notifEnvoyer — JSON illisible (' + e.message + '), abandon SANS recalage');
    return;
  }

  const parMar = _notifDiff(avant, apres);
  const fenetre = _notifSemaineExcel();

  // Filtre : un statut se signale toujours ; un secteur seulement s'il tombe
  // dans la semaine que le dernier Excel couvrait.
  const retenus = {};
  let nbChang = 0;
  Object.keys(parMar).forEach(function (id) {
    const gardes = parMar[id].filter(function (c) {
      if (c.statut) return true;
      return c.date >= fenetre.debut && c.date <= fenetre.fin;
    });
    if (gardes.length) { retenus[id] = gardes; nbChang += gardes.length; }
  });

  if (!Object.keys(retenus).length) {
    savePlanningToDrive(refName, courantRaw);
    logAction('notifEnvoyer ' + year + ' — aucun changement à signaler');
    return;
  }

  const envoi = _notifExpedier(retenus, year);

  // La photo n'est mise à jour QUE si l'envoi s'est déroulé sans erreur : sinon
  // les changements non annoncés seront repris à la publication suivante.
  if (!envoi.errors.length) savePlanningToDrive(refName, courantRaw);
  else {
    // (25/08/2026) L'année revient dans la file : sans cela, un échec d'envoi la
    // faisait sortir de la file (vidée en début de passe) et ses changements
    // n'auraient été repris qu'à la prochaine publication de cette année précise.
    try {
      const _p = PropertiesService.getScriptProperties();
      const _f = _notifFileAnnees_(_p);
      if (_f.indexOf(year) < 0) _f.push(year);
      _p.setProperty(NOTIF_PROP_YEAR, JSON.stringify(_f));
    } catch (e) { /* la photo non recalée suffit à ne rien perdre */ }
  }

  logAction('notifEnvoyer ' + year + ' — ' + nbChang + ' changement(s), ' +
    envoi.sent + ' mail(s), ' + envoi.skipped + ' sans email, ' +
    envoi.errors.length + ' erreur(s)' +
    (envoi.errors.length ? ' → photo NON recalée' : ''));
}

// ── Aplatir le JSON en table { marId: { date: 'statut|matin|aprem' } } ──
// months[i].days[j].date donne la date de doctors[k].days[j] (même index).
// Les valeurs vides sont retirées du JSON publié : d'où les `|| ''`.
function _notifAplatir(json) {
  const out = {};
  (json.months || []).forEach(function (mois) {
    const dates = (mois.days || []).map(function (d) { return d.date; });
    const nonOuvre = (mois.days || []).map(function (d) { return !!(d && (d.isWeekend || d.isFerie)); });
    (mois.doctors || []).forEach(function (doc) {
      if (!doc || !doc.id) return;
      if (!out[doc.id]) out[doc.id] = {};
      (doc.days || []).forEach(function (e, i) {
        const date = dates[i];
        if (!date) return;
        const o = e || {};
        // (25/11/2026) un V de week-end ou de férié ne dit rien au MAR : son retrait n'est pas un changement
        let st = o.status || '';
        if (nonOuvre[i] && (st === 'V' || st === 'VAC')) st = '';
        out[doc.id][date] = st + '|' + (o.morning || '') + '|' + (o.afternoon || '');
      });
    });
  });
  return out;
}

// ── Comparer deux tables aplaties ─────────────────────────────────────
function _notifDiff(avant, apres) {
  const parMar = {};
  Object.keys(apres).forEach(function (id) {
    const a = avant[id] || {}, b = apres[id];
    Object.keys(b).forEach(function (date) {
      const va = a[date], vb = b[date];
      if (va === undefined || va === vb) return;   // inconnu avant, ou identique
      const ca = va.split('|'), cb = vb.split('|');
      const statutChange = ca[0] !== cb[0];
      // (28/08/2026) Rien de visible a dire : meme libelle de statut ET meme
      // secteur des deux cotes. Cela arrive quand deux codes partagent un
      // libelle (V/VAC, F/FORM, TP/CTP). Annoncer « vacances — avant :
      // vacances » n'apprend rien et fait douter de tout le mail.
      if (_notifDecrire(ca) === _notifDecrire(cb) && ca[1] === cb[1] && ca[2] === cb[2]) return;
      if (!parMar[id]) parMar[id] = [];
      parMar[id].push({
        date: date,
        statut: statutChange,
        avant: _notifDecrire(ca),
        apres: _notifDecrire(cb),
        codesAvant: ca,   // conserves pour l'affichage en carte (libelles en clair)
        codesApres: cb,
      });
    });
    if (parMar[id]) parMar[id].sort(function (x, y) { return x.date < y.date ? -1 : 1; });
  });
  return parMar;
}

// ── Décrire une journée en français ───────────────────────────────────
// LIB traduit un code secteur/consultation en libellé lisible ; absent, on garde
// le code brut (jamais d'invention). Voir _notifLibelles().
function _notifSecteurTxt(c, LIB) {
  LIB = LIB || function (x) { return x; };
  const am = String(c[1] || '').trim(), pm = String(c[2] || '').trim();
  if (!am && !pm) return '';
  if (am === pm) return LIB(am);
  return (am ? LIB(am) : '—') + ' le matin, ' + (pm ? LIB(pm) : '—') + ' l\'après-midi';
}

function _notifDecrire(c, LIB) {
  const statut = String(c[0] || '').trim();
  if (statut) {
    const base = NOTIF_STATUTS[statut] || statut;  // code inconnu : brut, pas d'invention
    if (NOTIF_STATUT_AVEC_SECTEUR[statut]) {
      const sect = _notifSecteurTxt(c, LIB);
      if (sect) return base + ' — ' + sect;
    }
    return base;
  }
  const sect = _notifSecteurTxt(c, LIB);
  return sect || 'rien';
}

// Découpe pour l'affichage en carte : une ligne par demi-journée quand elles
// diffèrent, sinon une seule ligne « Journée ».
function _notifLignes(c, LIB) {
  LIB = LIB || function (x) { return x; };
  const statut = String(c[0] || '').trim();
  if (statut) return [{ label: 'Journée', valeur: _notifDecrire(c, LIB) }];
  const am = String(c[1] || '').trim(), pm = String(c[2] || '').trim();
  if (!am && !pm) return [{ label: 'Journée', valeur: 'rien' }];
  if (am === pm)  return [{ label: 'Journée', valeur: LIB(am) }];
  return [{ label: 'Matin',       valeur: am ? LIB(am) : '—' },
          { label: 'Après-midi',  valeur: pm ? LIB(pm) : '—' }];
}

// Table code → libellé, construite UNE fois par envoi. getSecteurs() et
// getCsTemplate() passent par le cache de configuration : aucune lecture de
// feuille supplémentaire dans le cas courant. Config illisible → codes bruts.
function _notifLibelles() {
  const map = { 'VOLANT': 'volant' };
  try {
    (getSecteurs() || []).forEach(function (x) {
      if (x && x.code && x.label) map[String(x.code).trim().toUpperCase()] = x.label;
    });
    const cs = getCsTemplate();
    (((cs || {}).types) || []).forEach(function (t) {
      if (t && t.code && t.label) map[String(t.code).trim().toUpperCase()] = t.label;
    });
  } catch (e) { logAction('notif — libellés secteurs illisibles (' + e.message + '), codes bruts'); }
  return function (code) {
    const k = String(code || '').trim().toUpperCase();
    return map[k] || String(code || '').trim();
  };
}

// Morceaux de date pour la pastille façon agenda.
function _notifDatePieces(iso) {
  const d = new Date(iso + 'T12:00:00'), dow = d.getDay();
  return {
    jour: NOTIF_JOURS[dow].slice(0, 3),
    num:  d.getDate(),
    mois: NOTIF_MOIS[d.getMonth()].slice(0, 4) + '.',
    we:   (dow === 0 || dow === 6),
  };
}

function _notifJourMois(iso) {
  const d = new Date(iso + 'T12:00:00');
  return (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + NOTIF_MOIS[d.getMonth()];
}

// ── Semaine couverte par le dernier Excel ─────────────────────────────
// L'Excel part le vendredi vers 16 h et couvre la semaine SUIVANTE
// (lundi → dimanche). On remonte au dernier vendredi 16 h révolu.
function _notifSemaineExcel(maintenant) {
  const now = maintenant || new Date();
  const v = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 16, 0, 0);
  // Reculer jusqu'au vendredi 16 h le plus récent déjà passé.
  while (v.getDay() !== 5 || v > now) v.setDate(v.getDate() - 1);
  // (01/08/2026) La fenetre court d'un Excel a l'autre, pas sur la seule semaine
  // affichee. Envoi le vendredi V : l'Excel couvre lundi V+3 -> dimanche V+9, mais
  // le samedi V+1 et le dimanche V+2 appartiennent encore a l'Excel PRECEDENT, donc
  // ils sont diffuses eux aussi. On part donc du vendredi et on va jusqu'au dimanche
  // de la semaine couverte. Elargissement pur : aucune date n'est retiree.
  const debut = new Date(v);                                       // le vendredi de l'envoi
  const fin   = new Date(v); fin.setDate(fin.getDate() + 9);       // dimanche de la semaine couverte
  return { debut: _notifISO(debut), fin: _notifISO(fin) };
}

function _notifISO(d) {
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

// ── Expédition ────────────────────────────────────────────────────────
function _notifExpedier(retenus, year) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const med = ss.getSheetByName('MEDECINS');
  if (!med) return { sent: 0, skipped: 0, errors: ['Onglet MEDECINS introuvable'] };
  const data = _medecinsRows_();

  // Colonne NOTIF cherchée par son nom : si elle n'existe pas encore, tout le
  // monde est notifié (pas d'index en dur, la feuille peut bouger).
  const entete = (data[0] || []).map(function (h) { return String(h).trim().toUpperCase(); });
  const colNotif = entete.indexOf('NOTIF');

  const testMail = String(
    PropertiesService.getScriptProperties().getProperty(NOTIF_PROP_TEST) || ''
  ).trim();

  const destinataires = [];
  for (let r = 1; r < data.length; r++) {
    const id = String(data[r][COL_MED.ID]).trim();
    if (!id || !retenus[id]) continue;
    if (String(data[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;           // inactif
    if (colNotif >= 0 && String(data[r][colNotif]).trim().toUpperCase() === 'N') continue;
    destinataires.push({
      id: id,
      nom: String(data[r][COL_MED.NOM]).trim(),
      email: testMail || String(data[r][COL_MED.EMAIL]).trim(),
    });
  }

  const besoin = destinataires.filter(function (d) { return d.email; }).length;
  const quota = MailApp.getRemainingDailyQuota();
  if (quota < besoin) {
    return { sent: 0, skipped: 0,
      errors: ['Quota email insuffisant : ' + quota + ' restants pour ' + besoin + ' destinataires'] };
  }

  // (28/08/2026) Table code → libellé construite une seule fois pour tout l'envoi.
  const LIB = _notifLibelles();

  let sent = 0, skipped = 0;
  const errors = [];
  destinataires.forEach(function (d) {
    if (!d.email) { skipped++; return; }
    const chgs = retenus[d.id];
    try {
      MailApp.sendEmail({
        to: d.email,
        subject: _notifSujet(chgs),
        htmlBody: _notifHtml(d.nom, chgs, year, LIB),
        body: _notifTexte(d.nom, chgs, LIB),
      });
      sent++;
    } catch (err) { errors.push(d.nom + ' : ' + err.message); }
  });
  return { sent: sent, skipped: skipped, errors: errors };
}

// ── Objet du mail : c'est lui qui s'affiche en notification ───────────
function _notifSujet(chgs) {
  if (chgs.length === 1) return 'Votre planning a changé — ' + _notifDateCourte(chgs[0].date);
  return 'Votre planning a changé — ' + chgs.length + ' modifications';
}

function _notifDateCourte(iso) {
  const d = new Date(iso + 'T12:00:00');
  return NOTIF_JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + NOTIF_MOIS[d.getMonth()];
}

// ── Corps texte (repli des clients sans HTML) ─────────────────────────
function _notifTexte(nom, chgs, LIB) {
  let t = 'Bonjour ' + nom + ',\n\nVotre planning a changé :\n\n';
  chgs.forEach(function (c) {
    const ap = c.codesApres ? _notifDecrire(c.codesApres, LIB) : c.apres;
    const av = c.codesAvant ? _notifDecrire(c.codesAvant, LIB) : c.avant;
    t += '  ' + _notifDateCourte(c.date) + ' : ' + ap + ' (avant : ' + av + ')\n';
  });
  t += '\nVous n\'aviez rien demandé, ou ce changement vous pose problème ?\n' +
       'Écrivez à planningmedic@gmail.com\n\n' +
       'Voir votre planning : ' + NOTIF_SITE + '\n\n' +
       'Le Comité Planning — Planning-Med\n';
  return t;
}

// ── Corps HTML ────────────────────────────────────────────────────────
function _notifHtml(nom, chgs, year, LIB) {
  /* (28/08/2026) Carte « agenda » : pastille de date à gauche, matin et
     après-midi sur deux lignes, libellés en clair. Tout en <table> avec des
     styles en ligne : c'est la seule mise en page que Gmail, Outlook et Mail
     iOS rendent pareil. Ni flex, ni grid, ni feuille de style. */
  const ROUGE = '#CE1126', ENCRE = '#0f172a', GRIS = '#64748b', PALE = '#b0bac6';
  const POLICE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

  let cartes = '';
  chgs.forEach(function (c) {
    const p = _notifDatePieces(c.date);
    const acc  = p.we ? '#c2410c' : ROUGE;
    const past = p.we ? '#fff7ed' : '#fef2f4';
    const lignes = _notifLignes(c.codesApres || ['', '', ''], LIB);
    const avant  = c.codesAvant ? _notifDecrire(c.codesAvant, LIB) : c.avant;

    let corps = '';
    lignes.forEach(function (l) {
      corps +=
        '<tr><td style="padding:0 0 3px;font-size:11px;font-weight:700;color:' + PALE +
        ';text-transform:uppercase;letter-spacing:.4px;width:82px;vertical-align:top">' + l.label + '</td>' +
        '<td style="padding:0 0 3px;font-size:14px;font-weight:700;color:' + ENCRE + '">' + l.valeur + '</td></tr>';
    });
    const tagWe = p.we
      ? '<div style="font-size:10px;font-weight:800;color:#c2410c;text-transform:uppercase;' +
        'letter-spacing:.5px;margin-bottom:4px">Week-end</div>'
      : '';

    cartes +=
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
      'style="border-collapse:separate;border-spacing:0;margin-bottom:10px;background:#fff;' +
      'border:1px solid #e8edf3;border-radius:14px"><tr>' +
        '<td width="66" style="padding:14px 0 14px 14px;vertical-align:top">' +
          '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="52" ' +
          'style="background:' + past + ';border-radius:10px">' +
            '<tr><td align="center" style="padding:8px 0 3px;font-size:10px;font-weight:800;color:' + acc +
            ';text-transform:uppercase;letter-spacing:.5px">' + p.jour + '</td></tr>' +
            '<tr><td align="center" style="padding:0 0 3px;font-size:22px;font-weight:800;color:' + acc +
            ';line-height:1">' + p.num + '</td></tr>' +
            '<tr><td align="center" style="padding:0 0 8px;font-size:10px;color:' + PALE + '">' + p.mois + '</td></tr>' +
          '</table>' +
        '</td>' +
        '<td style="padding:14px 16px 14px 12px;vertical-align:top">' + tagWe +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + corps + '</table>' +
          '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #e8edf3;font-size:12.5px;color:' +
          PALE + '">anciennement <span style="color:' + GRIS + '">' + avant + '</span></div>' +
        '</td>' +
      '</tr></table>';
  });

  const resume = (chgs.length === 1)
    ? 'une journée a été modifiée : <b style="color:' + ENCRE + '">' + _notifDateCourte(chgs[0].date) + '</b>.'
    : '<b style="color:' + ENCRE + '">' + chgs.length + ' journées</b> ont été modifiées, du ' +
      _notifJourMois(chgs[0].date) + ' au ' + _notifJourMois(chgs[chgs.length - 1].date) + '.';

  return '' +
  '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
  'style="background:#f4f6f9;font-family:' + POLICE + '">' +
  '<tr><td align="center" style="padding:18px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
    'style="max-width:560px;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e8edf3">' +
      '<tr><td style="background:' + ROUGE + ';height:5px;line-height:5px;font-size:0">&nbsp;</td></tr>' +
      '<tr><td style="padding:24px 24px 0">' +
        '<div style="font-size:11px;font-weight:800;letter-spacing:.9px;text-transform:uppercase;color:' +
        PALE + '">Planning-Med</div>' +
        '<div style="font-size:22px;font-weight:800;color:' + ENCRE + ';margin-top:7px;line-height:1.25">' +
        'Votre planning a changé</div>' +
        '<div style="margin-top:10px;font-size:13.5px;color:' + GRIS + ';line-height:1.5">Bonjour ' +
        nom + ', ' + resume + '</div>' +
      '</td></tr>' +
      '<tr><td style="padding:18px 18px 0">' + cartes + '</td></tr>' +
      '<tr><td style="padding:8px 24px 4px">' +
        '<a href="' + NOTIF_SITE + '" style="display:block;background:' + ENCRE + ';color:#fff;' +
        'text-decoration:none;border-radius:11px;font-size:15px;font-weight:700;padding:14px 20px;' +
        'text-align:center">Voir mon planning</a>' +
      '</td></tr>' +
      '<tr><td style="padding:16px 24px 0">' +
        '<div style="background:#f8fafc;border-radius:12px;padding:13px 15px;font-size:12.5px;color:' +
        GRIS + ';line-height:1.55">Un changement vous pose problème&nbsp;? Écrivez à ' +
        '<a href="mailto:planningmedic@gmail.com" style="color:' + ROUGE + ';font-weight:700;' +
        'text-decoration:none">planningmedic@gmail.com</a></div>' +
      '</td></tr>' +
      '<tr><td style="padding:16px 24px 24px;font-size:11.5px;color:' + PALE + ';line-height:1.6">' +
        'Le Comité Planning — Planning-Med · message automatique</td></tr>' +
    '</table>' +
  '</td></tr></table>';
}

// ══════════════════════════════════════════════════════════════════════
// VUE PAIE — SECRETAIRES QUI SAISISSENT GARDES ET VACANCES DANS CHRONOS
// ══════════════════════════════════════════════════════════════════════
// (18/10/2026) Deux usages, une seule règle de tri :
//   - la page paie.html (action getPlanningPaie, gardes.gs) lit le mois ;
//   - un mail part aux secrétaires de paie à chaque changement (règle ci-dessous).
// Codes de la paie : G (garde réa), G2 (garde maternité), V (vacances ; VAC
// en est l'alias), VM/VA (demi-journées), TP (jour de temps partiel : TP, CTP,
// et la semaine off du rythme 2/2, un jour ouvré seulement — 11/11/2026) et,
// depuis le 25/11/2026, F (formation ; FORM en est l'alias). TOUT AUTRE CODE
// (absence, congé long, repos, 18h…) est écarté ICI, côté serveur : il n'est
// ni envoyé à la page, ni écrit dans le mail.
// (25/11/2026) QUAND PART LE MAIL : tout changement de vacances, de TP ou de
// formation, quelle qu'en soit la date. Une garde (G, G2), seulement si elle
// tombe au plus tard le dimanche de la semaine prochaine (passé compris) : les
// secrétaires saisissent les gardes le vendredi pour la semaine suivante, une
// garde plus lointaine sera lue sur la page le moment venu. Ces gardes
// lointaines restent dans « Derniers changements » de la page (_paieLimiteGardes_).
//
// Le mail a SA PROPRE photo de référence (planning_{année}_paie.json),
// distincte de celle des mails aux MAR : un échec d'un côté ne fait jamais
// rejouer ni taire l'autre. Il est appelé par _notifEnvoyerAnnee_, donc au
// même moment (10 min d'accalmie après une publication), mais il ne dépend
// pas de l'interrupteur NOTIF_ACTIVE : il vit dès que CONFIG / PAIE_EMAILS
// porte au moins une adresse.
// Les adresses ne sont JAMAIS dans le dépôt : CONFIG / PAIE_EMAILS.
// ──────────────────────────────────────────────────────────────────────

const PAIE_LIB = { G: 'garde réanimation', G2: 'garde Mater/Bloc', V: 'vacances',
                   VM: 'demi-journée de vacances (matin)', VA: 'demi-journée de vacances (après-midi)',
                   TP: 'jour de temps partiel', F: 'formation' };
// (25/11/2026) Absences à la journée envoyées par mail : vacances, TP, formation.
// nom : « 2 jours de … » ; ajout / retrait : accord du participe.
const PAIE_ABS = { V:  { nom: 'vacances',      ajout: 'ajoutées', retrait: 'retirées' },
                   TP: { nom: 'temps partiel', ajout: 'ajouté',   retrait: 'retiré' },
                   F:  { nom: 'formation',     ajout: 'ajoutée',  retrait: 'retirée' } };
// (27/10/2026) VM/VA valent une demi-journée : 0,5 dans les totaux de vacances.
const PAIE_DEMI = { VM: 'matin', VA: 'après-midi' };
const PAIE_SITE = 'https://planningmedic.github.io/paie.html';
const PAIE_PROP_RECENTS = 'PAIE_RECENTS';     // derniers changements (14 jours)
const PAIE_RECENTS_JOURS = 14;

// Code du planning → code paie ('G', 'G2', 'V', 'VM', 'VA', 'TP', 'F') ou '' (écarté).
function _paieCode_(st) {
  const c = String(st == null ? '' : st).trim().toUpperCase();
  if (c === 'G' || c === 'G2') return c;
  if (c === 'V' || c === 'VAC') return 'V';
  if (c === 'VM' || c === 'VA') return c;
  if (c === 'TP' || c === 'CTP') return 'TP';
  if (c === 'F' || c === 'FORM') return 'F';
  return '';
}

// (11/11/2026) Jour de TP pour la paie, un jour ouvré seulement : TP/CTP, ou
// « A » posé par la semaine off du rythme 2/2. Un « A » hors rythme 2/2
// (statut A : absent de jour, garde possible) reste écarté.
function _paieCodeJour_(id, date, st, jour) {
  const c = _paieCode_(st);
  const ouvre = !!jour && !jour.we && !jour.fe;
  if (c === 'TP') return ouvre ? 'TP' : '';
  if (c === 'V' && jour && (jour.we || jour.fe)) return '';   // (25/11/2026) un V de week-end ou de férié ne se saisit pas : ni affiché, ni annoncé
  if (c) return c;
  if (ouvre && String(st == null ? '' : st).trim().toUpperCase() === 'A') {
    try { if (typeof estSemaineOff === 'function' && estSemaineOff(id, date)) return 'TP'; } catch (e) {}
  }
  return '';
}

function _paieDr_(id) {
  try { if (typeof _echangesDr_ === 'function') return _echangesDr_(id); } catch (e) {}
  return 'Dr ' + String(id);
}

function _paieNomSession_(user) {
  if (!user) return '';
  if (user.role === 'mar') return _paieDr_(user.id);
  if (user.role === 'admin') return 'Comité';
  return 'Secrétariat';
}

// ── Aplatir le planning publié, en ne gardant QUE les codes paie ───────
// { jours: {date: {we, fe, mois}}, ids: {id: true}, cases: {id: {date: code}},
//   mois: [{id, label, ids: [...]}] }
function _paieAplatir_(json) {
  const out = { jours: {}, ids: {}, cases: {}, mois: [] };
  (json && json.months || []).forEach(function (m) {
    const dates = (m.days || []).map(function (d) {
      if (d && d.date) out.jours[d.date] = { we: !!d.isWeekend, fe: !!d.isFerie, mois: m.id };
      return d && d.date;
    });
    const ids = [];
    (m.doctors || []).forEach(function (doc) {
      if (!doc || !doc.id) return;
      ids.push(doc.id);
      out.ids[doc.id] = true;
      (doc.days || []).forEach(function (e, i) {
        if (!dates[i]) return;
        const c = _paieCodeJour_(doc.id, dates[i], (e && e.form && String(e.status) === '18') ? 'F' : (e && e.status), out.jours[dates[i]]);   // (12/12/2026) formation + 18 h : la journée se saisit en formation
        if (!c) return;
        if (!out.cases[doc.id]) out.cases[doc.id] = {};
        out.cases[doc.id][dates[i]] = c;
      });
    });
    out.mois.push({ id: m.id, label: m.label, ids: ids });
  });
  return out;
}

// ── Ce que reçoit la page paie ─────────────────────────────────────────
function _planningPaie_(json, year, recents) {
  const p = _paieAplatir_(json);
  const noms = {};
  Object.keys(p.ids).forEach(function (id) { noms[id] = _paieDr_(id); });
  const jours = Object.keys(p.jours).sort().map(function (d) {
    return { date: d, we: p.jours[d].we, fe: p.jours[d].fe };
  });
  return { annee: year, mois: p.mois, jours: jours, noms: noms, cases: p.cases, recents: recents || [] };
}

// ── Comparer deux états : la liste des changements pour la paie ────────
// Une date absente de l'ancien état (mois ajouté) ou un MAR absent de l'ancien
// état ne produit rien : même règle que _notifDiff, sinon la première
// apparition d'un mois enverrait toute son année d'un coup.
function _paieDiff_(av, ap) {
  const gardes = {}, vac = {}, demis = [];
  Object.keys(ap.ids).forEach(function (id) {
    if (!av.ids[id]) return;
    const ca = av.cases[id] || {}, cb = ap.cases[id] || {};
    Object.keys(ap.jours).forEach(function (date) {
      if (!av.jours[date]) return;
      const a = ca[date] || '', b = cb[date] || '';
      if (a === b) return;
      if (a === 'G' || a === 'G2') {
        const k = date + '|' + a;
        (gardes[k] = gardes[k] || { type: 'garde', date: date, code: a, de: [], a: [] }).de.push(id);
      }
      if (b === 'G' || b === 'G2') {
        const k = date + '|' + b;
        (gardes[k] = gardes[k] || { type: 'garde', date: date, code: b, de: [], a: [] }).a.push(id);
      }
      // (25/11/2026) Vacances, TP, formation : même traitement, par plages.
      Object.keys(PAIE_ABS).forEach(function (code) {
        const k = id + '|' + code;
        if (a === code && b !== code) ((vac[k] = vac[k] || { id: id, code: code, ajout: [], retrait: [] }).retrait).push(date);
        if (b === code && a !== code) ((vac[k] = vac[k] || { id: id, code: code, ajout: [], retrait: [] }).ajout).push(date);
      });
      // Demi-journée : une ligne à elle, jamais fusionnée dans une plage de jours entiers.
      if (PAIE_DEMI[a]) demis.push({ type: 'vac', code: 'V', id: id, sens: 'retrait', date: date, du: date, au: date, n: 0.5, demi: a });
      if (PAIE_DEMI[b]) demis.push({ type: 'vac', code: 'V', id: id, sens: 'ajout', date: date, du: date, au: date, n: 0.5, demi: b });
    });
  });
  const items = Object.keys(gardes).map(function (k) {
    const g = gardes[k]; g.de.sort(); g.a.sort(); return g;
  });
  Object.keys(vac).sort().forEach(function (k) {
    const v = vac[k];
    ['ajout', 'retrait'].forEach(function (sens) {
      _paiePlages_(v[sens].sort(), ap.jours).forEach(function (pl) {
        items.push({ type: 'vac', code: v.code, id: v.id, sens: sens, date: pl.du, du: pl.du, au: pl.au, n: pl.n });
      });
    });
  });
  demis.forEach(function (d) { items.push(d); });
  items.sort(function (x, y) {
    if (x.date !== y.date) return x.date < y.date ? -1 : 1;
    return x.type < y.type ? -1 : (x.type > y.type ? 1 : 0);
  });
  return items;
}

// Dates triées → plages continues. Un trou fait seulement de week-ends ou de
// jours fériés ne coupe pas la plage (vacances du vendredi au lundi = une plage).
function _paiePlages_(dates, jours) {
  const out = [];
  const lendemain = function (d) {
    const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 1);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  };
  dates.forEach(function (d) {
    const cur = out[out.length - 1];
    if (cur) {
      let t = lendemain(cur.au), bouche = true;
      while (t < d) {
        const j = jours[t];
        if (!(j && (j.we || j.fe))) { bouche = false; break; }
        t = lendemain(t);
      }
      if (bouche) { cur.au = d; cur.n++; return; }
    }
    out.push({ du: d, au: d, n: 1 });
  });
  return out;
}

// ── Totaux du mois, avant / après, pour les médecins concernés ─────────
function _paieTotaux_(av, ap, items) {
  const vus = {}, out = [];
  items.forEach(function (it) {
    const mois = it.date.slice(0, 7);
    const ids = it.type === 'garde' ? it.de.concat(it.a) : [it.id];
    const codes = [it.code || 'V'];
    ids.forEach(function (id) {
      const k = id + '|' + mois;
      if (!vus[k]) { vus[k] = { id: id, mois: mois, codes: {} }; out.push(vus[k]); }
      codes.forEach(function (c) { vus[k].codes[c] = true; });
    });
  });
  const compter = function (etat, id, mois, code) {
    const c = etat.cases[id] || {};
    return Object.keys(c).reduce(function (s, d) {
      if (d.slice(0, 7) !== mois) return s;
      if (c[d] === code) return s + 1;
      if (code === 'V' && PAIE_DEMI[c[d]]) return s + 0.5;   // VM/VA : une demi-journée
      return s;
    }, 0);
  };
  return out.map(function (t) {
    return { id: t.id, mois: t.mois, lignes: ['G', 'G2', 'V', 'TP', 'F'].filter(function (c) { return t.codes[c]; })
      .map(function (c) { return { code: c, avant: compter(av, t.id, t.mois, c), apres: compter(ap, t.id, t.mois, c) }; }) };
  });
}

// 2.5 → « 2,5 » : virgule française pour les demi-journées.
function _paieNb_(x) { return String(x).replace('.', ','); }

// ── D'où vient le changement ? ─────────────────────────────────────────
// Un don ou un échange accepté depuis moins de 24 h qui porte sur cette date
// et ces médecins : on le dit. Sinon : le comité (publication, correction).
function _paieOrigine_(it, echanges, maintenantMs) {
  const COMITE = 'Modification du planning par le comité.';
  if (it.type !== 'garde') return COMITE;
  const qui = it.de.concat(it.a);
  const l = (echanges || []).filter(function (e) {
    if (String(e.ETAT) !== 'acceptee') return false;
    if (String(e.DATE) !== it.date && String(e.DATE2) !== it.date) return false;
    const t = new Date(String(e.REPONDU_LE)).getTime();
    if (!(t > 0) || maintenantMs - t > 24 * 3600 * 1000) return false;
    const deux = [String(e.DEMANDEUR), String(e.RECEVEUR)];
    return qui.every(function (id) { return deux.indexOf(id) > -1; });
  }).pop();
  if (!l) return COMITE;
  const quand = _paieHeure_(String(l.REPONDU_LE));
  return (String(l.TYPE) === 'don' ? 'Don de garde proposé par ' : 'Échange de gardes proposé par ')
    + _paieDr_(l.DEMANDEUR) + ' et accepté par ' + _paieDr_(l.RECEVEUR) + (quand ? ' le ' + quand : '') + '.';
}

function _paieHeure_(iso) {
  try {
    return Utilities.formatDate(new Date(iso), 'Europe/Paris', "dd/MM/yyyy 'à' HH'h'mm");
  } catch (e) { return ''; }
}

function _paieJoli_(iso) {
  const d = new Date(iso + 'T12:00:00');
  return NOTIF_JOURS[d.getDay()] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' '
    + NOTIF_MOIS[d.getMonth()] + ' ' + d.getFullYear();
}

function _paieMoisJoli_(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  return m ? NOTIF_MOIS[Number(m[2]) - 1] + ' ' + m[1] : ym;
}

function _paieTag_(date, jours) {
  const j = jours[date] || {};
  return j.fe ? 'jour férié' : (j.we ? 'week-end' : '');
}

// (25/11/2026) « vacances ajoutées », « temps partiel retiré », « formation ajoutée ».
function _paieAbsLib_(it) {
  const a = PAIE_ABS[it.code || 'V'];
  return a.nom + ' ' + a[it.sens];
}

function _paieListe_(ids) {
  return ids.length ? ids.map(_paieDr_).join(', ') : 'personne';
}

// ── Objet ──────────────────────────────────────────────────────────────
// (25/11/2026) Lisible dans la liste des messages, avant ouverture : « À saisir : »,
// puis quoi et qui. Plusieurs changements : les médecins concernés (3 au plus,
// puis « et N autres »).
function _paieCourt_(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

function _paieQuand_(it) {
  if (it.demi) return _paieCourt_(it.du) + ' ' + PAIE_DEMI[it.demi];
  return it.du === it.au ? _paieCourt_(it.du) : 'du ' + _paieCourt_(it.du) + ' au ' + _paieCourt_(it.au);
}

function _paieSujet_(items) {
  if (items.length === 1) {
    const it = items[0];
    if (it.type === 'garde') {
      return 'À saisir : ' + PAIE_LIB[it.code] + ' du ' + NOTIF_JOURS[new Date(it.date + 'T12:00:00').getDay()] + ' '
        + _paieCourt_(it.date) + ' · ' + _paieListe_(it.de) + ' → ' + _paieListe_(it.a);
    }
    return 'À saisir : ' + _paieAbsLib_(it) + ' · ' + _paieDr_(it.id) + ' · ' + _paieQuand_(it);
  }
  const ids = [];
  items.forEach(function (it) {
    (it.type === 'garde' ? it.de.concat(it.a) : [it.id]).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
  });
  const noms = ids.length <= 3 ? ids.map(_paieDr_).join(', ')
    : ids.slice(0, 2).map(_paieDr_).join(', ') + ' et ' + (ids.length - 2) + ' autres';
  return 'À saisir : ' + items.length + ' changements · ' + noms;
}

// (25/11/2026) Aperçu de la liste des messages (3e ligne, avant ouverture) : le
// résumé des changements. Un seul changement : le geste à faire.
function _paieApercu_(items) {
  if (items.length === 1) return _paieGestes_(items[0]).join(' ');
  return items.map(function (it) {
    if (it.type === 'garde') {
      return (it.code === 'G2' ? 'Garde Mater/Bloc ' : 'Garde Réa ') + _paieCourt_(it.date) + ' : '
        + _paieListe_(it.de) + ' → ' + _paieListe_(it.a);
    }
    const lib = _paieAbsLib_(it);
    return lib.charAt(0).toUpperCase() + lib.slice(1) + ' ' + _paieDr_(it.id) + ' ' + _paieQuand_(it);
  }).join(' · ');
}

// ── Gestes à reporter dans Chronos, un par ligne ───────────────────────
function _paieGestes_(it) {
  if (it.type === 'garde') {
    const lib = PAIE_LIB[it.code], j = _paieJoli_(it.date);
    return it.de.map(function (id) { return 'Retirer la ' + lib + ' du ' + j + ' à ' + _paieDr_(id) + '.'; })
      .concat(it.a.map(function (id) { return 'Ajouter la ' + lib + ' du ' + j + ' à ' + _paieDr_(id) + '.'; }));
  }
  if (it.demi) {
    return [(it.sens === 'ajout' ? 'Saisir ' : 'Retirer ') + 'une demi-journée de vacances (' + PAIE_DEMI[it.demi]
      + ') pour ' + _paieDr_(it.id) + ', le ' + _paieJoli_(it.du) + '.'];
  }
  const nb = it.n + ' jour' + (it.n > 1 ? 's' : '') + ' de ' + PAIE_ABS[it.code || 'V'].nom;
  const per = it.du === it.au ? 'le ' + _paieJoli_(it.du) : 'du ' + _paieJoli_(it.du) + ' au ' + _paieJoli_(it.au) + ' inclus';
  return [(it.sens === 'ajout' ? 'Saisir ' : 'Retirer ') + nb + ' pour ' + _paieDr_(it.id) + ', ' + per + '.'];
}

// ── Corps texte ────────────────────────────────────────────────────────
function _paieTexte_(items, totaux, origines, jours, compact) {
  let t = 'Bonjour,\n\nLe planning d\'anesthésie a changé. Voici les absences et les gardes à saisir.\n\n';
  if (compact) return t + _paieCompactTexte_(items) + _paieTexteFin_(items);
  t += 'CE QUI CHANGE\n';
  items.forEach(function (it) {
    const tag = _paieTag_(it.date, jours);
    if (it.type === 'garde') {
      t += '  ' + _paieJoli_(it.date) + (tag ? ' (' + tag + ')' : '') + ' — ' + PAIE_LIB[it.code]
        + ' : avant ' + _paieListe_(it.de) + ', après ' + _paieListe_(it.a) + '\n';
    } else {
      t += '  ' + _paieDr_(it.id) + ' — ' + _paieAbsLib_(it)
        + ' : ' + (it.du === it.au ? _paieJoli_(it.du) : 'du ' + _paieJoli_(it.du) + ' au ' + _paieJoli_(it.au))
        + ' (' + (it.demi ? 'demi-journée, ' + PAIE_DEMI[it.demi] : it.n + ' jour' + (it.n > 1 ? 's' : '')) + ')\n';
    }
  });
  t += '\nÀ REPORTER DANS CHRONOS\n';
  items.forEach(function (it) { _paieGestes_(it).forEach(function (g) { t += '  - ' + g + '\n'; }); });
  t += '\nNOUVEAUX TOTAUX DU MOIS\n';
  totaux.forEach(function (x) {
    t += '  ' + _paieDr_(x.id) + ', ' + _paieMoisJoli_(x.mois) + ' : ' + x.lignes.map(function (l) {
      return PAIE_LIB[l.code] + ' ' + _paieNb_(l.avant) + ' → ' + _paieNb_(l.apres);
    }).join(' ; ') + '\n';
  });
  t += '\nORIGINE\n';
  origines.forEach(function (o) { t += '  ' + o + '\n'; });
  return t + _paieTexteFin_(items);
}

function _paieTexteFin_(items) {
  const mois = items.length ? items[0].date.slice(0, 7) : '';
  return '\nOuvrir le planning des absences : ' + PAIE_SITE + (mois ? '?m=' + mois : '') + '\n\n'
     + 'Message automatique de Planning-Med, merci de ne pas y répondre.\n'
     + 'Pour une question : planningmedic@gmail.com\n';
}

// ── (25/11/2026) Beaucoup de changements d'un coup : forme courte ──────
// Le 20/11/2026, un mail de ~500 changements (gardes 2027) dépassait la taille
// permise d'un mail : refusé à chaque passage, la photo n'avançait plus et plus
// rien ne partait pour 2027. Au-delà de PAIE_MAX_DETAIL changements, le mail
// regroupe par médecin, une ligne courte par geste, sans totaux.
const PAIE_MAX_DETAIL = 40;

// [[id, '+'|'−', 'temps partiel 05/01'], …] dans l'ordre des dates.
function _paieLignesCourtes_(items) {
  const out = [];
  items.forEach(function (it) {
    if (it.type === 'garde') {
      const lib = (it.code === 'G2' ? 'garde Mater/Bloc ' : 'garde Réa ') + _paieCourt_(it.date);
      it.de.forEach(function (id) { out.push([id, '−', lib]); });
      it.a.forEach(function (id) { out.push([id, '+', lib]); });
    } else {
      out.push([it.id, it.sens === 'ajout' ? '+' : '−', PAIE_ABS[it.code || 'V'].nom + ' ' + _paieQuand_(it)]);
    }
  });
  return out;
}

// { ordre: [id…], lignes: {id: [[signe, libellé]…]} }
function _paieParMedecin_(items) {
  const ordre = [], lignes = {};
  _paieLignesCourtes_(items).forEach(function (l) {
    if (!lignes[l[0]]) { lignes[l[0]] = []; ordre.push(l[0]); }
    lignes[l[0]].push([l[1], l[2]]);
  });
  ordre.sort(function (a, b) { return _paieDr_(a).localeCompare(_paieDr_(b), 'fr'); });
  return { ordre: ordre, lignes: lignes };
}

function _paieCompactTexte_(items) {
  const g = _paieParMedecin_(items);
  let t = items.length + ' CHANGEMENTS À SAISIR (+ ajouter, − retirer)\n';
  g.ordre.forEach(function (id) {
    t += '\n' + _paieDr_(id) + '\n';
    g.lignes[id].forEach(function (l) { t += '  ' + l[0] + ' ' + l[1] + '\n'; });
  });
  return t + '\nLe détail jour par jour et les totaux du mois sont sur le planning des absences.\n';
}

// ── Corps HTML : tableaux et styles en ligne seulement (Gmail, Outlook) ─
// Pensé pour l'écran du téléphone : une carte par changement (date, garde, gestes
// Chronos), totaux sur deux colonnes, jamais plus — pas de colonne écrasée.
function _paieHtml_(items, totaux, origines, jours, compact) {
  const ROUGE = '#CE1126', ENCRE = '#0f172a', GRIS = '#64748b', PALE = '#94a3b8', LIGNE = '#e2e8f0';
  const VERT = '#15803d', RETRAIT = '#b91c1c';
  const POLICE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  // Coupe la détection automatique des dates (soulignement bleu de Mail sur iPhone).
  const sansLien = function (x) { return String(x).replace(/(\d) /g, '$1&zwnj; '); };
  const titre = function (x) {
    return '<div style="font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:'
      + PALE + ';margin:22px 0 8px">' + x + '</div>';
  };
  const badge = function (date) {
    const tg = date ? _paieTag_(date, jours) : '';
    return tg ? ' <span style="display:inline-block;margin-left:4px;padding:2px 7px;border-radius:6px;background:#fff7ed;'
      + 'font-size:10.5px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;color:#c2410c;vertical-align:2px">'
      + tg + '</span>' : '';
  };
  const geste = function (g) {
    const retrait = /^Retirer/.test(g);
    return '<tr><td width="20" style="padding:3px 0;vertical-align:top;font-size:15px;font-weight:800;line-height:1.45;color:'
      + (retrait ? RETRAIT : VERT) + '">' + (retrait ? '−' : '+') + '</td>'
      + '<td style="padding:3px 0;font-size:14px;color:' + ENCRE + ';line-height:1.45">' + sansLien(g) + '</td></tr>';
  };
  const carte = function (entete, sous, gestes) {
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
      + 'style="border:1px solid ' + LIGNE + ';border-left:4px solid ' + ROUGE + ';border-radius:10px;'
      + 'border-collapse:separate;border-spacing:0;margin-bottom:10px">'
      + '<tr><td style="padding:12px 14px">'
      +   '<div style="font-size:15px;font-weight:800;color:' + ENCRE + ';line-height:1.35">' + entete + '</div>'
      +   '<div style="font-size:13px;color:' + GRIS + ';margin:2px 0 8px;line-height:1.4">' + sous + '</div>'
      +   '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
      +     gestes.map(geste).join('') + '</table>'
      + '</td></tr></table>';
  };

  // (25/11/2026) Forme courte : une carte par médecin, une ligne par geste.
  const parMedecin = function () {
    const g = _paieParMedecin_(items);
    return g.ordre.map(function (id) {
      const n = g.lignes[id].length;
      return carte(_paieDr_(id), n + ' changement' + (n > 1 ? 's' : ''),
        g.lignes[id].map(function (l) { return (l[0] === '−' ? 'Retirer ' : 'Ajouter ') + sansLien(l[1]); }));
    }).join('');
  };
  const cartes = compact ? parMedecin() : items.map(function (it) {
    if (it.type === 'garde') {
      const j = _paieJoli_(it.date);
      return carte(sansLien(j.charAt(0).toUpperCase() + j.slice(1)) + badge(it.date),
        PAIE_LIB[it.code].charAt(0).toUpperCase() + PAIE_LIB[it.code].slice(1),
        it.de.map(function (id) { return 'Retirer à ' + _paieDr_(id); })
          .concat(it.a.map(function (id) { return 'Ajouter à <b>' + _paieDr_(id) + '</b>'; })));
    }
    const per = it.du === it.au ? _paieJoli_(it.du) : 'du ' + _paieJoli_(it.du) + ' au ' + _paieJoli_(it.au);
    return carte(_paieDr_(it.id) + ' · ' + _paieAbsLib_(it),
      sansLien(per) + ' · ' + (it.demi ? 'demi-journée (' + PAIE_DEMI[it.demi] + ')' : it.n + ' jour' + (it.n > 1 ? 's' : '')),
      _paieGestes_(it));
  }).join('');

  const tot = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
    + 'style="border:1px solid ' + LIGNE + ';border-radius:10px;border-collapse:separate;border-spacing:0">'
    + totaux.map(function (x, k) {
      const bord = k < totaux.length - 1 ? 'border-bottom:1px solid ' + LIGNE + ';' : '';
      return x.lignes.map(function (l, n) {
        const b = n === x.lignes.length - 1 ? bord : '';
        return '<tr><td style="padding:10px 14px;vertical-align:middle;' + b + '">'
          + (n === 0 ? '<div style="font-size:14px;font-weight:800;color:' + ENCRE + '">' + _paieDr_(x.id) + '</div>' : '')
          + '<div style="font-size:12.5px;color:' + GRIS + ';line-height:1.4">' + PAIE_LIB[l.code] + ' · ' + _paieMoisJoli_(x.mois) + '</div></td>'
          + '<td align="right" style="padding:10px 14px;white-space:nowrap;vertical-align:middle;font-size:15px;color:' + GRIS + ';' + b + '">'
          + _paieNb_(l.avant) + ' → <b style="font-size:18px;color:' + ENCRE + '">' + _paieNb_(l.apres) + '</b></td></tr>';
      }).join('');
    }).join('') + '</table>';

  const orig = origines.map(function (o) {
    return '<div style="font-size:13px;color:' + GRIS + ';line-height:1.5;margin-bottom:4px">' + sansLien(o) + '</div>';
  }).join('');
  const mois = items.length ? items[0].date.slice(0, 7) : '';
  const lien = PAIE_SITE + (mois ? '?m=' + mois : '');

  return ''
  // Texte caché en tête : les messageries l'affichent comme aperçu, jamais dans le mail ouvert.
  + '<div style="display:none;max-height:0;max-width:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f6f9;opacity:0">'
  +   _paieApercu_(items) + new Array(60).join('&#847;&zwnj;&nbsp;') + '</div>'
  + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
  + 'style="background:#f4f6f9;font-family:' + POLICE + '">'
  + '<tr><td align="center" style="padding:10px 6px">'
  +   '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
  +   'style="max-width:620px;background:#fff;border-radius:16px;border:1px solid ' + LIGNE + '">'
  +     '<tr><td style="background:' + ROUGE + ';height:5px;line-height:5px;font-size:0">&nbsp;</td></tr>'
  +     '<tr><td style="padding:20px 16px 4px">'
  +       '<div style="font-size:11px;font-weight:800;letter-spacing:.9px;text-transform:uppercase;color:' + PALE + '">Planning-Med · absences</div>'
  +       '<div style="font-size:21px;font-weight:800;color:' + ENCRE + ';margin-top:7px;line-height:1.25">Le planning a changé</div>'
  +       '<div style="margin-top:8px;font-size:14px;color:' + GRIS + ';line-height:1.55">Bonjour, voici '
  +       (items.length === 1 ? 'le changement' : 'les ' + items.length + ' changements') + ' à reporter dans Chronos.</div>'
  +       titre('À reporter dans Chronos') + cartes
  +       (compact
            ? '<div style="font-size:13px;color:' + GRIS + ';line-height:1.5;margin-top:6px">Beaucoup de changements d\'un coup : '
              + 'le détail jour par jour et les totaux du mois sont sur le planning des absences.</div>'
            : titre('Nouveaux totaux du mois') + tot)
  +       titre('Origine') + orig
  +     '</td></tr>'
  +     '<tr><td style="padding:18px 16px 4px">'
  +       '<a href="' + lien + '" style="display:block;background:' + ENCRE + ';color:#fff;text-decoration:none;'
  +       'border-radius:11px;font-size:15px;font-weight:700;padding:14px 20px;text-align:center">Ouvrir le planning des absences</a>'
  +     '</td></tr>'
  +     '<tr><td style="padding:14px 16px 22px;font-size:11.5px;color:' + PALE + ';line-height:1.6">'
  +       'Message automatique de Planning-Med, merci de ne pas y répondre. Pour une question : planningmedic@gmail.com'
  +     '</td></tr>'
  +   '</table>'
  + '</td></tr></table>';
}

// ── Destinataires : CONFIG / PAIE_EMAILS (séparés par virgule, point-virgule ou espace)
function _paieDestinataires_() {
  try {
    const rows = _configRows_();
    for (let r = 1; r < rows.length; r++) {
      if (String(rows[r][0]).trim() !== 'PAIE_EMAILS') continue;
      return String(rows[r][1] || '').split(/[,;\s]+/)
        .map(function (x) { return x.trim(); }).filter(function (x) { return x.indexOf('@') > 0; });
    }
  } catch (e) {}
  return [];
}

// ── Mémoire des derniers changements (cadre orange de la page) ─────────
function _paieRecentsLire_(maintenantMs) {
  try {
    const brut = PropertiesService.getScriptProperties().getProperty(PAIE_PROP_RECENTS);
    const liste = JSON.parse(brut || '[]');
    const limite = (maintenantMs || Date.now()) - PAIE_RECENTS_JOURS * 24 * 3600 * 1000;
    return (Array.isArray(liste) ? liste : []).filter(function (x) {
      return x && new Date(x.le).getTime() >= limite;
    });
  } catch (e) { return []; }
}

function _paieRecentsAjouter_(items, maintenantMs) {
  try {
    const le = new Date(maintenantMs || Date.now()).toISOString();
    const liste = _paieRecentsLire_(maintenantMs);
    items.forEach(function (it) {
      const cellules = [];
      if (it.type === 'garde') {
        it.de.concat(it.a).forEach(function (id) { cellules.push([id, it.date]); });
      } else {
        cellules.push([it.id, it.du, it.au]);
      }
      liste.push({ le: le, titre: it.type === 'garde'
        ? PAIE_LIB[it.code] + ' du ' + _paieJoli_(it.date) + ' : ' + _paieListe_(it.de) + ' → ' + _paieListe_(it.a)
        : _paieAbsLib_(it) + ' pour ' + _paieDr_(it.id) + ' ('
          + (it.du === it.au ? _paieJoli_(it.du) : 'du ' + _paieJoli_(it.du) + ' au ' + _paieJoli_(it.au)) + ')',
        cellules: cellules });
    });
    // Une propriété de script tient 9 ko : on retire les plus anciennes.
    let json = JSON.stringify(liste);
    while (json.length > 8000 && liste.length) { liste.shift(); json = JSON.stringify(liste); }
    PropertiesService.getScriptProperties().setProperty(PAIE_PROP_RECENTS, json);
  } catch (e) { /* la mémoire est un confort : jamais bloquante */ }
}

// ── (26/11/2026) Mail « mode d'emploi » aux secrétaires ────────────────
// Envoyé à la demande depuis la page Maintenance (bouton, deux clics), aux mêmes
// adresses que les mails des absences (PAIE_EMAILS). Teste l'adresse et explique
// la page et les mails, en langage simple. Pas de code d'accès dans le mail.
const PAIE_MODE_EMPLOI_SUJET = 'Planning des absences de l\'anesthésie : mode d\'emploi';

function _paieModeEmploiTexte_() {
  return 'Bonjour,\n\n'
    + 'Voici le mode d\'emploi du planning des absences des médecins anesthésistes-réanimateurs.\n\n'
    + 'À QUOI ÇA SERT\n'
    + '  Une page en lecture seule qui montre, mois par mois, les gardes, vacances, temps partiels et formations\n'
    + '  de chaque médecin : tout ce qu\'il faut saisir dans Chronos.\n\n'
    + 'POUR Y ACCÉDER\n'
    + '  Adresse : ' + PAIE_SITE + '\n'
    + '  Le code d\'accès est le même pour vous deux ; il vous est transmis par le médecin responsable du planning.\n'
    + '  Ajoutez la page à vos favoris : elle reste ensuite ouverte sur votre ordinateur.\n\n'
    + 'LIRE LA PAGE\n'
    + '  Un médecin par ligne, un jour par colonne. Les flèches à côté du mois changent de mois.\n'
    + '  G = garde réanimation · G2 = garde Mater/Bloc · V = vacances (VM / VA : demi-journée, matin / après-midi)\n'
    + '  TP = temps partiel · F = formation. Les week-ends et jours fériés sont sur fond rose.\n'
    + '  À droite, les totaux du mois pour chaque médecin.\n'
    + '  « Gardes jour par jour » : les deux médecins de garde chaque jour, pratique pour la saisie du vendredi.\n'
    + '  « Télécharger le mois (Excel) » : le mois affiché, en fichier Excel.\n'
    + '  Une case encadrée d\'orange a changé depuis moins de 7 jours (passez la souris dessus pour le détail).\n'
    + '  « Derniers changements », en bas de la page : tout ce qui a bougé ces 14 derniers jours.\n\n'
    + 'LES MAILS QUE VOUS RECEVREZ\n'
    + '  Un mail « À saisir : … » arrive une dizaine de minutes après chaque changement de vacances,\n'
    + '  de temps partiel ou de formation.\n'
    + '  Pour une garde, le mail ne part que si elle tombe d\'ici la fin de la semaine suivante (ou est déjà passée) :\n'
    + '  les autres se lisent sur la page au moment de la saisie du vendredi.\n'
    + '  Le mail dit quoi retirer (−) et quoi ajouter (+), pour quel médecin et quel jour.\n'
    + '  S\'il y a beaucoup de changements d\'un coup, vous recevez un seul mail court, rangé par médecin.\n\n'
    + 'Une question : adressez-vous au médecin responsable du planning.\n\n'
    + 'Ce mail confirme aussi que votre adresse reçoit bien les messages du planning.\n\n'
    + 'Message automatique de Planning-Med, merci de ne pas y répondre.\n';
}

function _paieModeEmploiHtml_() {
  const ENCRE = '#3b1d2e', GRIS = '#7C6475', ROSE = '#B84D82', FOND = '#FFF8FB', LIGNE = '#F2DCE6';
  const POLICE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const titre = function (t) { return '<div style="font-size:12px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:' + ROSE + ';margin:22px 0 8px">' + t + '</div>'; };
  const p = function (t) { return '<div style="font-size:15px;line-height:1.55;color:' + ENCRE + ';margin:0 0 8px">' + t + '</div>'; };
  const code = function (c, bg, fg, lib) {
    return '<tr><td style="padding:4px 10px 4px 0;width:44px"><span style="display:inline-block;min-width:30px;text-align:center;padding:3px 6px;border-radius:7px;'
      + 'font-weight:800;font-size:13px;background:' + bg + ';color:' + fg + '">' + c + '</span></td><td style="font-size:14px;color:' + ENCRE + '">' + lib + '</td></tr>';
  };
  return ''
  + '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:' + FOND + ';opacity:0">'
  +   'Où trouver la page, comment la lire, et ce que disent les mails « À saisir ».' + new Array(60).join('&#847;&zwnj;&nbsp;') + '</div>'
  + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + FOND + ';font-family:' + POLICE + '">'
  + '<tr><td align="center" style="padding:14px 6px">'
  + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;background:#ffffff;border:1px solid ' + LIGNE + ';border-radius:16px">'
  + '<tr><td style="padding:24px 22px 26px">'
  +   '<div style="font-size:11px;font-weight:800;letter-spacing:.9px;text-transform:uppercase;color:#B39AAA">Planning-Med · absences</div>'
  +   '<div style="font-size:24px;font-weight:800;color:' + ENCRE + ';margin:6px 0 10px">Mode d\'emploi</div>'
  +   p('Bonjour,') + p('Voici le mode d\'emploi du planning des absences des médecins anesthésistes-réanimateurs.')
  +   titre('À quoi ça sert')
  +   p('Une page <b>en lecture seule</b> qui montre, mois par mois, les gardes, vacances, temps partiels et formations de chaque médecin : tout ce qu\'il faut saisir dans Chronos.')
  +   titre('Pour y accéder')
  +   p('Le code d\'accès est le même pour vous deux ; il vous est transmis par le médecin responsable du planning.')
  +   p('Ajoutez la page à vos favoris : elle reste ensuite ouverte sur votre ordinateur.')
  +   '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 4px"><tr><td>'
  +   '<a href="' + PAIE_SITE + '" style="display:inline-block;background:' + ROSE + ';color:#ffffff;text-decoration:none;border-radius:11px;font-size:15px;font-weight:700;padding:13px 20px">Ouvrir le planning des absences</a>'
  +   '</td></tr></table>'
  +   '<div style="font-size:12px;color:' + GRIS + '">' + PAIE_SITE + '</div>'
  +   titre('Lire la page')
  +   p('Un médecin par ligne, un jour par colonne. Les flèches à côté du mois changent de mois.')
  +   '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 10px">'
  +     code('G', '#E4ECFF', '#3D5BA9', 'garde réanimation')
  +     code('G2', '#FFE3EE', '#B83C6E', 'garde Mater/Bloc')
  +     code('V', '#DDF4E8', '#2E7553', 'vacances (VM / VA : demi-journée, matin / après-midi)')
  +     code('TP', '#FFEADB', '#A85A26', 'temps partiel')
  +     code('F', '#EFE5FF', '#7A4BB8', 'formation')
  +   '</table>'
  +   p('Les week-ends et jours fériés sont sur fond rose. À droite, les totaux du mois pour chaque médecin.')
  +   p('<b>Gardes jour par jour</b> : les deux médecins de garde chaque jour, pratique pour la saisie du vendredi.')
  +   p('<b>Télécharger le mois (Excel)</b> : le mois affiché, en fichier Excel.')
  +   p('Une case <span style="box-shadow:0 0 0 2px #D97706;border-radius:4px;padding:0 4px">encadrée d\'orange</span> a changé depuis moins de 7 jours : passez la souris dessus pour le détail.')
  +   p('<b>Derniers changements</b>, en bas de la page : tout ce qui a bougé ces 14 derniers jours.')
  +   titre('Les mails que vous recevrez')
  +   p('Un mail <b>« À saisir : … »</b> arrive une dizaine de minutes après chaque changement de vacances, de temps partiel ou de formation.')
  +   p('Pour une garde, le mail ne part que si elle tombe <b>d\'ici la fin de la semaine suivante</b> (ou est déjà passée) : les autres se lisent sur la page au moment de la saisie du vendredi.')
  +   p('Le mail dit quoi <b style="color:#b91c1c">retirer (−)</b> et quoi <b style="color:#15803d">ajouter (+)</b>, pour quel médecin et quel jour. S\'il y a beaucoup de changements d\'un coup, vous recevez un seul mail court, rangé par médecin.')
  +   '<div style="border-top:1px solid ' + LIGNE + ';margin-top:20px;padding-top:14px">'
  +   p('Une question : adressez-vous au médecin responsable du planning.')
  +   '<div style="font-size:13px;color:' + GRIS + ';line-height:1.5">Ce mail confirme aussi que votre adresse reçoit bien les messages du planning.<br>'
  +   'Message automatique de Planning-Med, merci de ne pas y répondre.</div></div>'
  + '</td></tr></table></td></tr></table>';
}

// Envoie le mode d'emploi. → { success, nb } ou { success:false, error }.
function paieEnvoyerModeEmploi_() {
  const dest = _paieDestinataires_();
  if (!dest.length) return { success: false, error: 'Aucune adresse dans PAIE_EMAILS (onglet CONFIG).' };
  const test = String(PropertiesService.getScriptProperties().getProperty(NOTIF_PROP_TEST) || '').trim();
  if (MailApp.getRemainingDailyQuota() < 1) return { success: false, error: 'Quota de mails du jour épuisé.' };
  MailApp.sendEmail({ to: test || dest.join(','), subject: PAIE_MODE_EMPLOI_SUJET,
    htmlBody: _paieModeEmploiHtml_(), body: _paieModeEmploiTexte_(), name: 'Planning-Med' });
  try { logAction('mail mode d\'emploi absences — envoyé à ' + (test ? 1 : dest.length) + ' adresse(s)'); } catch (e) {}
  return { success: true, nb: test ? 1 : dest.length };
}

// ── (25/11/2026) Jusqu'où une garde déclenche un mail ──────────────────
// Le dimanche de la semaine PROCHAINE, à l'heure de Monaco ('AAAA-MM-JJ').
// Mercredi 25/11 → dimanche 06/12 ; samedi 28/11 → dimanche 06/12 ;
// dimanche 29/11 → dimanche 06/12 ; lundi 30/11 → dimanche 13/12.
function _paieLimiteGardes_(maintenantMs) {
  const auj = String(Utilities.formatDate(new Date(maintenantMs), 'Europe/Paris', 'yyyy-MM-dd')).slice(0, 10);
  const d = new Date(auj + 'T12:00:00Z');
  const versDimanche = (7 - d.getUTCDay()) % 7;      // 0 si l'on est dimanche
  d.setUTCDate(d.getUTCDate() + versDimanche + 7);
  return d.toISOString().slice(0, 10);
}

// Une garde passée ou proche part par mail ; vacances, TP et formation, toujours.
function _paieAEnvoyer_(it, limite) {
  return it.type !== 'garde' || it.date <= limite;
}

// ── Envoi pour une année (appelé par _notifEnvoyerAnnee_) ──────────────
// Renvoie { envoye, nb, erreur } — pour le journal et le banc.
function _paieEnvoyerAnnee_(year, courantRaw, maintenantMs) {
  const refName = 'planning_' + year + '_paie.json';
  const dest = _paieDestinataires_();
  const refRaw = readPlanningFromDrive(refName);
  // Pas d'adresse, ou toute première fois : on prend la photo, on se tait.
  // (Sans adresse, la photo suit le planning : le jour où les adresses
  // arrivent, on ne déverse pas des semaines d'historique.)
  if (!dest.length || !refRaw) {
    savePlanningToDrive(refName, courantRaw);
    return { envoye: false, nb: 0, erreur: null, motif: !dest.length ? 'aucune adresse' : 'première photo' };
  }
  const av = _paieAplatir_(JSON.parse(refRaw));
  const ap = _paieAplatir_(JSON.parse(courantRaw));
  const tous = _paieDiff_(av, ap);
  if (!tous.length) {
    savePlanningToDrive(refName, courantRaw);
    return { envoye: false, nb: 0, erreur: null, motif: 'rien pour la paie' };
  }
  const maintenant = maintenantMs || Date.now();
  // (25/11/2026) Les gardes lointaines ne partent pas par mail : elles restent
  // seulement dans « Derniers changements » de la page.
  const limite = _paieLimiteGardes_(maintenant);
  const items = tous.filter(function (it) { return _paieAEnvoyer_(it, limite); });
  const lointaines = tous.filter(function (it) { return !_paieAEnvoyer_(it, limite); });
  if (!items.length) {
    savePlanningToDrive(refName, courantRaw);
    _paieRecentsAjouter_(lointaines, maintenant);
    return { envoye: false, nb: 0, erreur: null, motif: 'gardes lointaines seulement', lointaines: lointaines.length };
  }
  let echanges = [];
  try { if (typeof _echangesLignes_ === 'function') echanges = _echangesLignes_().lignes || []; } catch (e) { echanges = []; }
  const origines = [];
  items.forEach(function (it) {
    const o = _paieOrigine_(it, echanges, maintenant);
    if (origines.indexOf(o) < 0) origines.push(o);
  });
  const compact = items.length > PAIE_MAX_DETAIL;
  const totaux = compact ? [] : _paieTotaux_(av, ap, items);
  const test = String(PropertiesService.getScriptProperties().getProperty(NOTIF_PROP_TEST) || '').trim();
  const envoi = function (htmlBody, body) {
    MailApp.sendEmail({ to: test || dest.join(','), subject: _paieSujet_(items), htmlBody: htmlBody, body: body, name: 'Planning-Med' });
  };
  try {
    if (MailApp.getRemainingDailyQuota() < 1) throw new Error('quota de mails épuisé');
    try {
      envoi(_paieHtml_(items, totaux, origines, ap.jours, compact), _paieTexte_(items, totaux, origines, ap.jours, compact));
    } catch (errTaille) {
      // (25/11/2026) Mail trop gros malgré la forme courte : un mail minimal qui
      // renvoie vers la page, plutôt qu'un refus qui se répète à chaque passage.
      if (!/taille|size|dimensio|limit/i.test(String(errTaille.message))) throw errTaille;
      envoi('<p>' + items.length + ' changements à saisir, trop nombreux pour ce mail.</p><p><a href="' + PAIE_SITE
        + '">Ouvrir le planning des absences</a></p>', items.length + ' changements à saisir, trop nombreux pour ce mail.\n'
        + 'Ouvrir le planning des absences : ' + PAIE_SITE + '\n');
    }
  } catch (err) {
    // Photo NON recalée : les mêmes changements repartiront au prochain passage.
    return { envoye: false, nb: items.length, erreur: String(err.message) };
  }
  savePlanningToDrive(refName, courantRaw);
  _paieRecentsAjouter_(tous, maintenant);
  return { envoye: true, nb: items.length, erreur: null, lointaines: lointaines.length };
}

/* (24/08/2026) Fusion de la mémoire des placements caducs : les entrées du
   mois publié sont TOUTES remplacées par l'état du jour — y compris par
   rien. Pure, testée au banc. Plafond 200, les plus récentes gagnent. */
function _caducsFusionner_(precedents, label, caducsMois) {
  return (precedents || []).filter(function (x) { return x.mois !== label; })
    .concat((caducsMois || []).map(function (x) {
      return { mois: label, marId: x.marId, date: x.date, statut: x.statut };
    }))
    .slice(-200);
}
