/* ═══════════════════════════════════════════════════════════════════════
   DIAGNOSTIC — Diagnostic complet, hebdo, sentinelle, battements et sondes
   (15/09/2026, chantier 9 — étape 1) Fonctions sorties d'Indispos.gs telles
   quelles : aucune ligne de logique modifiée, seulement déplacée. Le routeur et
   ses aides (checkCode, _deny, _error, doGet/doPost) restent dans Indispos.gs.
   Un seul espace global dans Apps Script : rien à importer. */
const GAS_VERSION_DIAG = '2026-12-25.1';   // (25/12/2026) .1 : le jeton du calcul des gardes est surveillé (30 j orange, 10 j rouge) · (17/12/2026) .1 : PDF des statuts chaque jour ouvré vers 7 h (plus seulement le vendredi), toujours seulement si le planning a changé ; nom du fichier et objet du mail portent la date de mise à jour · (06/12/2026) .1 : la sonde « le site sert-il le dernier dépôt ? » lit la liste non filtrée des déploiements (le filtre « réussis » de GitHub est servi avec des heures de retard → fausse alerte du 06/12) · (04/12/2026) .1 : PDF des statuts du vendredi = année active + année suivante si ses gardes existent, 2026 exclu ; un PDF par année, seulement l'année qui a changé · (01/12/2026) .1 : récap PDF des statuts des MAR (janvier N → janvier N+1) envoyé le vendredi vers 10 h à CONFIG ▸ RECAP_STATUTS_EMAILS, seulement si le planning a changé depuis le dernier envoi (recapStatutsHebdo) ; déclencheur posé par la sentinelle du matin · (30/11/2026) .2 : mail du lundi mis en page (état, points à traiter, tuiles d'activité avec la semaine d'avant, nouveautés, diagnostic résumé) + version texte · .1 : le mail du lundi porte, sous le diagnostic, le récap de la semaine (nouvelles versions du site, activité des MAR en totaux) · (18/11/2026) solveur.gs entre au contrôle de déploiement · (12/11/2026) les lectures du dépôt partent ensemble (21 allers-retours à la file → 2 envois groupés), et le rapport dit quelles étapes ont pris le plus de temps · (12/11/2026) contrôles nouveaux : code inconnu dans une case, MAR actif sans ligne dans les gardes (sentinelle et lundi), sans ligne dans les indisponibilités (vigilance) ; jour ouvré sans 18 h, trois gardes en six jours, demandes d'échange sans objet (lundi) · (12/11/2026) la sentinelle de 6 h contrôle aussi les données (jours à venir, chaque année suivie) ; récupérations et intégrité des gardes pour chaque année suivie ; placements de l'année suivante plus comptés en reliquat · (01/11/2026) diagnostic réservé à la tuile `maintenance` · (24/10/2026) applicateur : filet toutes les 5 min

// ── LOG ───────────────────────────────────────────────────────────────
/* ─────────────────────────────────────────────────────────────────────────────
   diagnosticComplet() — (02/08/2026) extrait du routeur doPost pour pouvoir etre
   lance aussi par un declencheur hebdomadaire. Le corps est INCHANGE : meme
   controles, meme ordre, meme libelles. Seules l'indentation et l'enveloppe de
   sortie changent (objet au lieu de reponse HTTP).
   Retourne { ok, results, nbErr, nbWarn }.
   ───────────────────────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────────────────────
   _versionSiteAnomalies_(sourceJs, pages) — le contrôle de version, sans réseau.
   Reçoit le contenu de version.js et celui de chaque page qui affiche le numéro.
   Rend { version, anomalies:[{fichier, motif}] }. Aucune anomalie = la chaîne
   est alignée sur la source unique.
   Séparée du diagnostic pour une seule raison : ainsi elle se teste au banc avec
   des fichiers fabriqués, y compris les cas fautifs qu'on ne peut pas provoquer
   en production.
   ───────────────────────────────────────────────────────────────────────────── */
function _versionSiteAnomalies_(sourceJs, pages) {
  const m = String(sourceJs || '').match(/window\.SITE_VERSION\s*=\s*'(v[\d.]+)'/);
  if (!m) return { version: null, anomalies: [{ fichier: 'version.js', motif: 'source unique illisible' }] };
  const anomalies = [];
  Object.keys(pages || {}).forEach(fn => {
    const txt = pages[fn];
    if (txt === null || txt === undefined) { anomalies.push({ fichier: fn, motif: 'illisible (dépôt injoignable)' }); return; }
    if (!/src="\.?\.?\/?version\.js"/.test(txt)) anomalies.push({ fichier: fn, motif: 'ne charge pas la source unique → réaligner' });
    if (!/data-version/.test(txt)) anomalies.push({ fichier: fn, motif: 'aucun emplacement où afficher le numéro → réaligner' });
    /* Un numéro EN DUR se reconnaît à sa présence dans du texte affiché ou dans
       une constante. Les mentions d'historique en commentaire restent légitimes. */
    const enDur = (txt.match(/>\s*v\d+\.\d+[^<]*</g) || [])
      .concat(txt.match(/(?:const|let|var)\s+SITE_VERSION\s*=\s*'v[\d.]+'/g) || []);
    if (enDur.length) anomalies.push({ fichier: fn, motif: `numéro écrit en dur (${String(enDur[0]).trim().slice(0, 24)}) → réaligner` });
  });
  return { version: m[1], anomalies: anomalies };
}

// ── Battements de cœur : chaque tâche périodique horodate son passage. ──
/* ═══ (12/11/2026) LE DIAGNOSTIC PLUS RAPIDE, SANS RIEN RETIRER ═══
   34 s mesurées le 12/11 au soir. Le rapport lisait le dépôt fichier par
   fichier : 15 lectures pour « Code déployé vs dépôt », 6 pour « Version du
   site », chacune attendant la précédente.
   - _diagLireDepot_ : les lectures partent ENSEMBLE (fetchAll). Même adresse,
     même clé, même réponse attendue : le rapport ne change pas d'une ligne.
     Si l'envoi groupé échoue en bloc, on retombe sur l'ancienne lecture à la
     file — plus lente, jamais muette. Rend { chemin : texte | null }.
   - _diagTempsParEtape_ : une ligne en fin de rapport nomme les étapes les
     plus longues. On optimise ce qu'on a mesuré, pas ce qu'on devine. */
function _diagLireDepot_(chemins, token) {
  const H = { Authorization: 'token ' + token, Accept: 'application/vnd.github.raw' };
  const reqs = chemins.map(function (c) {
    return { url: 'https://api.github.com/repos/' + GITHUB_USER + '/' + GITHUB_REPO + '/contents/' + c + '?ref=' + GITHUB_BRANCH, headers: H, muteHttpExceptions: true };
  });
  let reps = null;
  try { reps = UrlFetchApp.fetchAll(reqs); } catch (e) { reps = null; }
  const out = {};
  chemins.forEach(function (c, i) {
    let r = reps ? reps[i] : null;
    if (!reps) { try { r = UrlFetchApp.fetch(reqs[i].url, { headers: H, muteHttpExceptions: true }); } catch (e) { r = null; } }
    let texte = null;
    try { if (r && r.getResponseCode() === 200) texte = r.getContentText(); } catch (e) {}
    out[c] = texte;
  });
  return out;
}
function _diagTempsParEtape_(etapes, fin) {
  const d = etapes.map(function (e, i) { return { nom: e[0], ms: (i + 1 < etapes.length ? etapes[i + 1][1] : fin) - e[1] }; })
    .filter(function (x) { return x.ms >= 1000; })
    .sort(function (a, b) { return b.ms - a.ms; })
    .slice(0, 6);
  if (!d.length) return null;
  return 'ℹ️ Étapes les plus longues : ' + d.map(function (x) { return x.nom + ' ' + (x.ms / 1000).toFixed(1) + ' s'; }).join(' · ');
}

function _bat_(nom) {
  try { PropertiesService.getScriptProperties().setProperty('BAT_' + nom, String(Date.now())); } catch (e) {}
}

function _batAge_(nom) {           // minutes depuis le dernier battement, ou null
  try {
    const v = PropertiesService.getScriptProperties().getProperty('BAT_' + nom);
    return v ? Math.round((Date.now() - Number(v)) / 60000) : null;
  } catch (e) { return null; }
}

// Cadences attendues (minutes) et seuil d'alerte — large pour éviter les faux ❌.
function _batAttendus_() {
  return [
    { nom:'journalAppliquer', label:'Journal d\'intentions (les enregistrements des MARs)', alerte:15 },
    { nom:'miroirSyncComplet', label:'Synchronisation horaire de la copie rapide', alerte:180 },
    { nom:'miroirDocuments',  label:'Miroir des documents', alerte:26*60 },
    { nom:'expirerEchanges',  label:'Expiration des échanges', alerte:180 },
    { nom:'runVeille',        label:'Veille bibliographique (dernier passage RÉUSSI — depuis le 15/09, un passage planté sur PubMed ne bat plus)', alerte:8*24*60 },
    { nom:'diagSentinelle',   label:'La sentinelle quotidienne elle-même', alerte:26*60 }
  ];
}

function _batVerifs_(check, R) {
  let jamais = 0;
  _batAttendus_().forEach(b => {
    const age = _batAge_(b.nom);
    if (age === null) { jamais++; return; }        // pas encore instrumenté / premier tour
    if (age <= b.alerte) check(`${b.label} — dernier battement il y a ${age < 60 ? age + ' min' : Math.round(age/60) + ' h'}`, R.OK);
    else {
      check(`${b.label} NE BAT PLUS — dernier passage il y a ${Math.round(age/60)} h (attendu : < ${b.alerte < 60 ? b.alerte + ' min' : Math.round(b.alerte/60) + ' h'})`, R.ERR);
      check(`   → LE GESTE : Apps Script → Déclencheurs → vérifier « ${b.nom} », le recréer s'il a disparu, puis l'exécuter une fois à la main.`, R.OK);
    }
  });
  if (jamais) check(`${jamais} battement(s) pas encore enregistré(s) — normal juste après le déploiement, chaque tâche s'horodate à son prochain passage`, R.WARN);
}

// ── Sonde : le jeton du calcul des gardes (25/12/2026) ──
/* Il ne sert qu'une fois par an, en novembre : expiré, personne ne le verrait avant de toucher
   « Lancer ». Mêmes paliers que le jeton de publication (30 j orange, 10 j rouge). Lecture seule. */
function _sondeJetonSolveur_(check, R, info) {
  try {
    const jeton = _solveurJeton_();
    const geste = '   → LE GESTE : page « Préparer l\'année suivante, pas à pas », étape 1.';
    if (!jeton) { check('Jeton du calcul des gardes absent (CONFIG, ligne SOLVEUR_TOKEN) — « Lancer » ne marcherait pas', R.WARN); check(geste, R.OK); return; }
    const r = UrlFetchApp.fetch('https://api.github.com/repos/' + SOLVEUR_DEPOT, { method: 'get', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + jeton, Accept: 'application/vnd.github+json' } });
    const code = r.getResponseCode();
    if (code === 401) { check('Jeton du calcul des gardes EXPIRÉ ou révoqué — « Lancer » ne marchera pas', R.ERR); check(geste, R.OK); return; }
    if (code === 403 || code === 404) { check('Jeton du calcul des gardes : dépôt du calcul inaccessible (' + code + ') — « Lancer » ne marchera pas', R.ERR); check(geste, R.OK); return; }
    if (code !== 200) { check('Jeton du calcul des gardes : réponse GitHub inattendue (' + code + '), réessayer plus tard', R.WARN); return; }
    const h = r.getAllHeaders() || {}, cle = Object.keys(h).find(k => k.toLowerCase() === 'github-authentication-token-expiration');
    if (!cle) { info('Jeton du calcul des gardes valide, sans date d\'expiration'); return; }
    const j = Math.round((new Date(String(h[cle])) - new Date()) / 86400000);
    if (!isFinite(j)) { info('Jeton du calcul des gardes valide, date d\'expiration illisible'); return; }
    const texte = 'Jeton du calcul des gardes valide, expire dans ' + j + ' j';
    if (j <= 10) { check(texte + ' — À RENOUVELER MAINTENANT', R.ERR); check(geste, R.OK); }
    else if (j <= 30) { check(texte + ' — prévoir son renouvellement', R.WARN); check(geste, R.OK); }
    else info(texte);
  } catch (e) { check('Jeton du calcul des gardes : contrôle impossible (' + e.message + ')', R.WARN); }
}

// ── Sonde : le site sert-il le dernier dépôt ? (l'événement perdu du 26/08) ──
function _sondePagesDeployee_(check, R, info) {
  try {
    const token = getGithubToken();   // (27/08 soir) même accesseur que le test Publication — _githubToken_ n'existait pas
    if (!token) { info('Site déployé : jeton GitHub absent, sonde sautée'); return; }
    const H = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
    const refR = UrlFetchApp.fetch('https://api.github.com/repos/planningmedic/planningmedic.github.io/git/ref/heads/main', { headers: H, muteHttpExceptions: true });
    /* (06/12/2026) Fausse alerte du 06/12 : le commit 4f88f02 était déployé avec
       succès depuis 11 h 18, mais la liste FILTRÉE « ?status=success » de GitHub
       renvoyait encore, 8 h après, le déploiement du 04/12 — ce filtre est servi
       avec retard. On lit la liste NON filtrée (la plus récente, toujours à jour)
       et on y cherche le déploiement du dernier commit. */
    const runR = UrlFetchApp.fetch('https://api.github.com/repos/planningmedic/planningmedic.github.io/actions/runs?per_page=10', { headers: H, muteHttpExceptions: true });
    if (refR.getResponseCode() !== 200 || runR.getResponseCode() !== 200) { check('Site déployé : GitHub injoignable pour la sonde (réessayer plus tard)', R.WARN); return; }
    const head = JSON.parse(refR.getContentText()).object.sha;
    const runs = JSON.parse(runR.getContentText()).workflow_runs || [];
    if (!runs.length) { check('Site déployé : aucun déploiement trouvé', R.WARN); return; }
    const duHead = runs.filter(r => r.head_sha === head);
    if (duHead.some(r => r.conclusion === 'success')) { check('Le site sert le dernier dépôt (déploiement ' + head.slice(0, 7) + ' réussi)', R.OK); return; }
    if (duHead.some(r => r.status && r.status !== 'completed')) { check('Déploiement du commit ' + head.slice(0, 7) + ' en cours', R.WARN); return; }
    if (duHead.length) {
      check('Le déploiement du commit ' + head.slice(0, 7) + ' a ÉCHOUÉ chez GitHub (' + (duHead[0].conclusion || '?') + ') — le site sert la version d\'avant', R.ERR);
      check('   → LE GESTE : pousser un commit vide (« redéclencher la publication ») — le dépôt, lui, est juste.', R.OK);
      return;
    }
    // HEAD ≠ dernier déploiement : tolérer un déploiement EN COURS (< 15 min)
    const cR = UrlFetchApp.fetch('https://api.github.com/repos/planningmedic/planningmedic.github.io/commits/' + head, { headers: H, muteHttpExceptions: true });
    const age = cR.getResponseCode() === 200 ? (Date.now() - new Date(JSON.parse(cR.getContentText()).commit.committer.date).getTime()) / 60000 : 999;
    if (age < 15) check('Dernier commit poussé il y a ' + Math.round(age) + ' min — déploiement probablement en cours', R.WARN);
    else {
      check('Le site NE SERT PAS le dernier dépôt : commit ' + head.slice(0, 7) + ' (il y a ' + Math.round(age / 60) + ' h) jamais déployé — événement de publication perdu chez GitHub', R.ERR);
      check('   → LE GESTE : pousser un commit vide (« redéclencher la publication ») ou attendre la reprise du service GitHub — le dépôt, lui, est juste.', R.OK);
    }
  } catch (e) { check('Site déployé : sonde en échec (' + e.message + ')', R.WARN); }
}

// ── Sonde : PERIODES_VAC vs calendrier officiel (aurait attrapé Toussaint 2027) ──
function _sondePeriodesOfficiel_(check, R, info, annee) {
  try {
    // Cache 24 h : l'API du ministère n'est interrogée qu'une fois par jour.
    const P = PropertiesService.getScriptProperties();
    const cleCache = 'DIAG_VACAPI_' + annee;
    let officiel = null;
    try {
      const c = JSON.parse(P.getProperty(cleCache) || 'null');
      if (c && Date.now() - c.t < 24 * 3600 * 1000) officiel = c.p;
    } catch (e) {}
    if (!officiel) {
      officiel = proposerVacances(annee).filter(p => !p.estime);
      P.setProperty(cleCache, JSON.stringify({ t: Date.now(), p: officiel }));
    }
    if (!officiel.length) { info('Périodes ' + annee + ' : arrêté pas encore publié (ou API muette) — rien à comparer'); return; }
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('PERIODES_VAC');
    if (!sh) return;
    const data = sh.getDataRange().getValues();
    const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    const dstr = v => (v instanceof Date) ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v).trim().slice(0, 10);
    let compares = 0, ecarts = [];
    officiel.forEach(o => {
      // (27/08 soir) le concept se DÉRIVE du nom : les périodes issues de l'API
      // n'ont pas de champ concept — comparer dessus rendait la sonde muette.
      const oc = conceptDe(String(o.nom));
      if (!oc) return;
      for (let r = 1; r < data.length; r++) {
        if (conceptDe(String(data[r][0])) === oc && dstr(data[r][1]).startsWith(String(annee))) {
          compares++;
          if (dstr(data[r][1]) !== o.debut || (oc !== 'ete' && dstr(data[r][2]) !== o.fin))
            ecarts.push(`${data[r][0]} : classeur ${dstr(data[r][1])}→${dstr(data[r][2])} · officiel ${o.debut}→${o.fin}`);
          break;
        }
      }
    });
    if (ecarts.length) {
      check(`Périodes ${annee} : ${ecarts.length} écart(s) avec le calendrier officiel — ${ecarts.join(' · ')}`, R.ERR);
      check('   → LE GESTE : corriger la ou les lignes À LA MAIN dans PERIODES_VAC (l\'import n\'écrase pas une ligne existante).', R.OK);
    } else if (compares) check(`Périodes ${annee} : ${compares} période(s) comparée(s) au calendrier officiel — dates exactes`, R.OK);
    else info(`Périodes ${annee} : le calendrier officiel est publié mais aucune ligne du classeur ne correspond — vérifier PERIODES_VAC`);
  } catch (e) { check('Périodes vs officiel : sonde en échec (' + e.message + ')', R.WARN); }
}

// ── Regroupement en trois questions — PUR AFFICHAGE, aucun contrôle déplacé. ──
function _regrouperEnChapitres_(lignes) {
  const CHAP = {
    'Publication (test réel)':1, 'Site déployé':1, 'Miroir Cloudflare':1,
    'Publication JSON (Drive)':1, 'Version du site':1,
    'Environnement':2, 'Battements de cœur':2, 'Journal d\'intentions':2,
    'Sauvegarde automatique':2, 'Code déployé vs dépôt':2
  };
  const TITRES = { 1:'══ 1 · Ce que les MARs voient est-il juste et à jour ? ══',
                   2:'══ 2 · Les automatismes tournent-ils ? ══',
                   3:'══ 3 · Les données sont-elles saines ? ══' };
  const blocs = { 1:[], 2:[], 3:[] }; let courant = null; const queue = [];
  lignes.forEach(l => {
    if (l.startsWith('── ')) {
      const nom = l.slice(3).replace(/─+\s*$/, '').trim();
      let ch = 3;
      Object.keys(CHAP).forEach(k => { if (nom.indexOf(k) === 0) ch = CHAP[k]; });
      courant = blocs[ch]; courant.push(l);
    } else if (l.startsWith('────')) { courant = null; queue.push(l); }
    else if (courant) courant.push(l);
    else queue.push(l);                       // résumé final + chrono, après les chapitres
  });
  const out = [];
  [1, 2, 3].forEach(c => { if (blocs[c].length) { out.push(TITRES[c]); out.push.apply(out, blocs[c]); } });
  return out.concat(queue);
}

/* ═══ (12/11/2026) CONTRÔLES DE DONNÉES PARTAGÉS : rapport du lundi ET sentinelle du matin ═══
   Diagnostic du 11/11 : le rapport ne contrôlait les données que le lundi, et
   les récupérations de samedi pour AUCUNE année (le contrôle portait sur
   l'année active, 2026, et ne s'applique qu'à partir de 2027). Les récupérations
   écrasées par des dons, en 2027, n'ont donc été vues par personne.
   Ces deux fonctions sortent de diagnosticComplet pour servir aussi la
   sentinelle. Elles ne font que LIRE.
   - _diagIntegriteGardes_ : une garde réa et une garde mater par jour, repos
     présents, pas de repos orphelin, pas de gardes consécutives. `aVenirSeul`
     (sentinelle) : seuls les jours à venir comptent — le passé ne se corrige plus.
   - _diagRecups_ : ce que le bouton « Réparer » de la page Maintenance
     proposerait (samedi tenu sans récupération, récupération restée chez un
     MAR qui n'a plus le samedi, lien à recoller). Sans objet pour une année
     sans suivi des récupérations. `niveau` : gravité d'un écart (⚠️ dans le
     rapport, ❌ dans la sentinelle, qui envoie alors son mail). */
function _diagAnneesSuivies_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const Y = getActiveYear(), out = [];
  [Y, Y + 1].forEach(function (y) { const sh = ss.getSheetByName('GARDES_' + y); if (sh && sh.getLastRow() > 3) out.push(y); });
  return out;
}
function _diagIntegriteGardes_(y, check, info, R, tousIds, aVenirSeul) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  tousIds = tousIds || new Set();
  try {
    const gSheet = ss.getSheetByName(`GARDES_${y}`);
    if (!gSheet || gSheet.getLastRow() <= 3) { info('Onglet absent ou vide — contrôle sans objet'); return; }
    const gd = gSheet.getDataRange().getValues();
    const orphelins = new Set();
    for (let r = 3; r < gd.length; r++) {
      const id = String(gd[r][0]).trim();
      if (id && tousIds.size && !tousIds.has(id)) orphelins.add(id);
    }
    check(`Lignes avec identifiant inconnu de MEDECINS : ${orphelins.size || 'aucune'}${orphelins.size ? ' (' + [...orphelins].join(', ') + ') — leurs gardes sont IGNORÉES à la publication' : ''}`, orphelins.size ? R.WARN : R.OK);
    const d2c = buildDateToCol(gd, y);
    // Passé vs futur : un trou PASSÉ est de l'histoire (redistribution manuelle
    // non reportée, ex. départ d'un MAR) → ⚠️ ; un trou FUTUR = jour sans
    // médecin de garde → ❌ à traiter immédiatement.
    const aujd = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    const sansGFut = [], sansGPas = [], multiG = [], g2KO = [];
    Object.keys(d2c).sort().forEach(ds => {
      const c = d2c[ds];
      let nG = 0, nG2 = 0;
      for (let r = 3; r < gd.length; r++) {
        const v = String(gd[r][c] || '').trim().toUpperCase();
        if (v === 'G') nG++; else if (v === 'G2') nG2++;
      }
      if (nG === 0) (ds >= aujd ? sansGFut : sansGPas).push(ds);
      else if (nG > 1) multiG.push(`${ds} (×${nG})`);
      if (nG2 === 0) g2KO.push(ds); else if (nG2 > 1) g2KO.push(`${ds} (×${nG2})`);
    });
    const liste = arr => arr.slice(0, 10).join(', ') + (arr.length > 10 ? ` … et ${arr.length - 10} autre(s)` : '');
    check(`Jours FUTURS sans garde G : ${sansGFut.length || 'aucun'}${sansGFut.length ? ' → ' + liste(sansGFut) + ' — À TRAITER IMMÉDIATEMENT' : ''}`, sansGFut.length ? R.ERR : R.OK);
    if (!aVenirSeul) check(`Jours passés sans garde G (historique, tableau non tenu à jour) : ${sansGPas.length || 'aucun'}${sansGPas.length ? ' → ' + liste(sansGPas) : ''}`, sansGPas.length ? R.WARN : R.OK);
    check(`Jours avec PLUSIEURS gardes G : ${multiG.length || 'aucun'}${multiG.length ? ' → ' + liste(multiG) : ''}`, multiG.length ? R.WARN : R.OK);
    check(`Jours sans exactement une G2 : ${g2KO.length || 'aucun'}${g2KO.length ? ' → ' + liste(g2KO) : ''}`, g2KO.length ? R.WARN : R.OK);
    /* (03/08/2026) Les repos de garde n'etaient jamais controles : le diagnostic
       voyait le symptome (jour sans G) mais jamais la cause. Un repos orphelin —
       un RG sans garde la veille — designe la garde effacee ET son porteur, ce qui
       a permis d'identifier DURAND sur le 26/03/2027. */
    const dates = Object.keys(d2c).sort();
    const estG = x => x === 'G' || x === 'G2';
    const rgOrph = [], consec = [], sansRepos = [];
    for (let r = 3; r < gd.length; r++) {
      const id = String(gd[r][0]).trim(); if (!id) continue;
      for (let i = 0; i < dates.length; i++) {
        const v  = String(gd[r][d2c[dates[i]]] || '').trim().toUpperCase();
        const av = i > 0 ? String(gd[r][d2c[dates[i-1]]] || '').trim().toUpperCase() : null;
        const ap = i < dates.length - 1 ? String(gd[r][d2c[dates[i+1]]] || '').trim().toUpperCase() : null;
        if (aVenirSeul && dates[i] < aujd) continue;      // la sentinelle ne juge que ce qui reste à venir
        if (v === 'RG' && av !== null && !estG(av))   rgOrph.push(`${id} ${dates[i]}`);
        if (estG(v)   && av !== null && estG(av))     consec.push(`${id} ${dates[i]}`);
        if (estG(v)   && ap !== null && ap !== 'RG')  sansRepos.push(`${id} ${dates[i]}`);
      }
    }
    check(`Repos orphelins (RG sans garde la veille) : ${rgOrph.length || 'aucun'}${rgOrph.length ? ' → ' + liste(rgOrph) + ' — une garde a probablement ete ecrasee' : ''}`, rgOrph.length ? R.ERR : R.OK);
    check(`Gardes consecutives : ${consec.length || 'aucune'}${consec.length ? ' → ' + liste(consec) : ''}`, consec.length ? R.ERR : R.OK);
    check(`Gardes sans repos le lendemain : ${sansRepos.length || 'aucune'}${sansRepos.length ? ' → ' + liste(sansRepos) : ''}`, sansRepos.length ? R.WARN : R.OK);
  } catch (e) { check(`Contrôle GARDES_${y} impossible : ` + e.message, R.WARN); }
}
function _diagRecups_(y, check, info, R, niveau, avecDecompte) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss.getSheetByName('LIENS_R_' + y)) { info('Récupérations de samedi ' + y + ' : année sans suivi des récupérations — contrôle sans objet'); avecDecompte = false; return; }
    if (typeof recupsReparer !== 'function') { info('Récupérations de samedi ' + y + ' : contrôle indisponible'); return; }
    const actions = (recupsReparer(y, false) || {}).actions || [];   // aperçu : n'écrit rien
    if (!actions.length) { check('Récupérations de samedi ' + y + ' : une par samedi tenu à venir, liens à jour', R.OK); return; }
    const LIB = { pose: 'à poser', retrait: 'à retirer', relien: 'lien à recoller', sansDate: 'aucune date possible' };
    const detail = actions.slice(0, 8).map(function (a) {
      return a.med + ' (samedi ' + a.samedi + ' : ' + (LIB[a.quoi] || a.quoi) + ')';
    }).join(' · ') + (actions.length > 8 ? ' … et ' + (actions.length - 8) + ' autre(s)' : '');
    /* Ce qui prive un MAR de sa récupération (à poser, ou aucune date possible) prend le
       niveau demandé ; un surplus ou un lien à recoller reste un point de vigilance. */
    const manque = actions.some(function (a) { return a.quoi === 'pose' || a.quoi === 'sansDate'; });
    check('Récupérations de samedi ' + y + ' : ' + actions.length + ' écart(s) — ' + detail, manque ? (niveau || R.WARN) : R.WARN);
    check('   → LE GESTE : page Maintenance → Récupérations de samedi → Vérifier, puis Réparer.', R.OK);
  } catch (e) { check('Récupérations de samedi ' + y + ' non vérifiables : ' + e.message, R.WARN); }
  finally {
    /* Le décompte de l'année entière (passé compris) : un samedi tenu = une récupération.
       Rapport du lundi seulement — un écart du passé ne doit pas réveiller la sentinelle chaque matin. */
    if (avecDecompte) {
      try {
        if (y >= PREMIERE_ANNEE_STATS_FIABLES && typeof computeStatsLive === 'function') {
          const ecarts = computeStatsLive(y)
            .map(function (x) { return { id: x.medecin, d: (Number(x.sat) || 0) - (Number(x.recupR) || 0) }; })
            .filter(function (x) { return x.d !== 0; })
            .map(function (x) { return x.d > 0
              ? x.id + ' : ' + x.d + ' récup' + (x.d > 1 ? 's' : '') + ' manquante' + (x.d > 1 ? 's' : '')
              : x.id + ' : ' + (-x.d) + ' récup' + (-x.d > 1 ? 's' : '') + ' en trop'; });
          check('Décompte ' + y + ' des récupérations : ' + (ecarts.length ? ecarts.join(' · ') : 'une par samedi tenu, pour tous'), ecarts.length ? R.WARN : R.OK);
        }
      } catch (e) { check('Décompte ' + y + ' des récupérations non vérifiable : ' + e.message, R.WARN); }
    }
  }
}

/* ═══ (12/11/2026 — lot 3, morceau 3) CE QUE PERSONNE NE REGARDAIT ═══════════════
   Cinq défauts qui se découvraient par un signalement : une case au code que le
   portail ne comprend pas (il l'ignore sans rien dire — le MAR paraît présent),
   un MAR actif sans ligne dans un onglet de l'année, un jour ouvré sans 18 h, trois
   gardes en six jours, une demande d'échange restée en attente alors qu'elle n'a
   plus d'objet. Toujours les jours À VENIR : le passé est de l'histoire.
   Les codes connus ne sont PAS une nouvelle liste : ce sont ceux que le serveur
   lit déjà (ABSENT_CODES, NOTIF_STATUTS) — un code ajouté là est connu ici. */
function _diagCodesConnus_() {
  const g = new Set(['G', 'G2', '18', 'VM', 'VA']);
  try { ABSENT_CODES.forEach(function (c) { g.add(c); }); } catch (e) {}
  const i = new Set(['INDISPO', 'SOUHAIT', 'TPA']);
  try { Object.keys(NOTIF_STATUTS).forEach(function (c) { i.add(c); }); } catch (e) {}
  return { gardes: g, indispos: i };
}
function _diagJour_(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function _diagCodesEtLignes_(y, check, info, R, niveau) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const aujd = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    const connus = _diagCodesConnus_();
    const liste = function (arr) { return arr.slice(0, 10).join(' · ') + (arr.length > 10 ? ' … et ' + (arr.length - 10) + ' autre(s)' : ''); };
    const debut = getPremierJourPlanning(y), fin = new Date(debut); fin.setDate(fin.getDate() + 363);
    const dDebut = _diagJour_(debut), dFin = _diagJour_(fin);
    /* Qui DOIT avoir une ligne : actif, et encore là sur ce qui reste du planning. */
    const attendus = [];
    const md = _medecinsRows_();
    const jour = function (v) { return !v ? '' : (v instanceof Date ? _diagJour_(v) : String(v).trim().slice(0, 10)); };
    for (let r = 1; r < md.length; r++) {
      const id = String(md[r][COL_MED.ID]).trim(); if (!id) continue;
      if (String(md[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
      const dd = jour(md[r][COL_MED.DATE_DEBUT]), df = jour(md[r][COL_MED.DATE_FIN]);
      if (dd && dd > dFin) continue;                       // pas encore arrivé cette année-là
      if (df && (df < dDebut || df < aujd)) continue;      // parti avant, ou déjà parti
      attendus.push(id);
    }
    const inconnus = [], sansLigne = [], sansLigneInd = [];
    const lire = function (onglet, datesDe, codes, nom) {
      const sh = ss.getSheetByName(onglet + '_' + y);
      if (!sh || sh.getLastRow() <= 3) { info(onglet + '_' + y + ' absent ou vide — codes et lignes non contrôlés'); return; }
      const data = sh.getDataRange().getValues();
      const cols = datesDe(data);                           // [{ date, c }]
      const ids = new Set();
      for (let r = 3; r < data.length; r++) {
        const id = String(data[r][0]).trim(); if (!id) continue;
        ids.add(id);
        cols.forEach(function (k) {
          if (k.date < aujd) return;
          const v = String(data[r][k.c] || '').trim().toUpperCase();
          if (v && !codes.has(v)) inconnus.push(id + ' ' + k.date + ' « ' + v + ' » (' + nom + ')');
        });
      }
      attendus.forEach(function (id) { if (!ids.has(id)) (onglet === 'GARDES' ? sansLigne : sansLigneInd).push(id); });
    };
    lire('GARDES', function (data) { const m = buildDateToCol(data, y); return Object.keys(m).sort().map(function (d) { return { date: d, c: m[d] }; }); }, connus.gardes, 'gardes');
    lire('INDISPOS', function (data) { return reconstruireDatesHeaders(data, y).map(function (d, i) { return { date: d || '', c: i + 1 }; }).filter(function (k) { return k.date; }); }, connus.indispos, 'indisponibilités');
    check('Cases à venir de ' + y + ' au code inconnu du portail : ' + (inconnus.length ? inconnus.length + ' → ' + liste(inconnus) + ' — le portail IGNORE ces cases' : 'aucune'), inconnus.length ? (niveau || R.WARN) : R.OK);
    if (inconnus.length) check('   → LE GESTE : corriger la case dans le classeur (codes des gardes : G, G2, RG, R, 18, V, VM, VA, F, TP, CL, CP, A).', R.OK);
    check('MARs actifs sans ligne dans les gardes ' + y + ' : ' + (sansLigne.length ? liste(sansLigne) + ' — rien ne peut leur être attribué ni échangé' : 'aucun'), sansLigne.length ? (niveau || R.WARN) : R.OK);
    if (sansLigne.length) check('   → LE GESTE : ajouter la ligne du MAR dans GARDES_' + y + ' (même identifiant que dans MEDECINS).', R.OK);
    /* (décision du responsable, 12/11/2026) Pas de ligne dans les indisponibilités : normal pour un
       MAR arrivé en cours d'année. Un point de vigilance, jamais une alerte. */
    check('MARs actifs sans ligne dans les indisponibilités ' + y + ' : ' + (sansLigneInd.length ? liste(sansLigneInd) + ' — normal pour une arrivée en cours d\'année' : 'aucun'), sansLigneInd.length ? R.WARN : R.OK);
  } catch (e) { check('Codes et lignes ' + y + ' non vérifiables : ' + e.message, R.WARN); }
}
/* Rapport du lundi seulement : des points de vigilance, pas des alertes. */
function _diagRythme_(y, check, info, R) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName('GARDES_' + y);
    if (!sh || sh.getLastRow() <= 3) return;
    const aujd = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    const data = sh.getDataRange().getValues();
    const d2c = buildDateToCol(data, y), dates = Object.keys(d2c).sort();
    const feries = new Set();
    [y, y + 1].forEach(function (a) { try { getJoursFeries(a).forEach(function (d) { feries.add(d); }); } catch (e) {} });
    const liste = function (arr) { return arr.slice(0, 8).join(' · ') + (arr.length > 8 ? ' … et ' + (arr.length - 8) + ' autre(s)' : ''); };
    const sans18 = [];
    dates.forEach(function (ds) {
      if (ds < aujd || feries.has(ds)) return;
      const dow = new Date(ds + 'T12:00:00').getDay();
      if (dow === 0 || dow === 6) return;
      for (let r = 3; r < data.length; r++) if (String(data[r][d2c[ds]] || '').trim() === '18') return;
      sans18.push(ds);
    });
    check('Jours ouvrés à venir de ' + y + ' sans 18 h : ' + (sans18.length ? sans18.length + ' → ' + liste(sans18) : 'aucun'), sans18.length ? R.WARN : R.OK);
    const serres = [];
    for (let r = 3; r < data.length; r++) {
      const id = String(data[r][0]).trim(); if (!id) continue;
      const g = dates.filter(function (ds) { const v = String(data[r][d2c[ds]] || '').trim().toUpperCase(); return v === 'G' || v === 'G2'; });
      for (let k = 2; k < g.length; k++) {
        if (g[k] < aujd) continue;
        const ecart = Math.round((new Date(g[k] + 'T12:00:00') - new Date(g[k - 2] + 'T12:00:00')) / 86400000);
        if (ecart <= 5) serres.push(id + ' ' + g[k - 2].slice(5) + ', ' + g[k - 1].slice(5) + ', ' + g[k].slice(5));
      }
    }
    check('Trois gardes en six jours, à venir en ' + y + ' : ' + (serres.length ? serres.length + ' → ' + liste(serres) : 'aucune'), serres.length ? R.WARN : R.OK);
  } catch (e) { check('Rythme des gardes ' + y + ' non vérifiable : ' + e.message, R.WARN); }
}
/* Les demandes d'échange se ferment seules chaque heure quand elles n'ont plus
   d'objet. S'il en reste, c'est ce nettoyage qui est en panne. Lecture seule. */
function _diagDemandes_(check, info, R) {
  try {
    if (typeof _echangesLignes_ !== 'function' || typeof _echangesMotifSansObjet_ !== 'function') { info('Demandes d\'échange : contrôle indisponible'); return; }
    const attente = (_echangesLignes_().lignes || []).filter(function (d) { return String(d.ETAT) === 'attente'; });
    const auj = _recupsAujourdhui_(), grilles = {};
    const grille = function (a) { if (!(a in grilles)) { try { grilles[a] = _recupsContexte_(a); } catch (e) { grilles[a] = null; } } return grilles[a]; };
    const ko = [];
    attente.forEach(function (d) { const m = _echangesMotifSansObjet_(d, grille(Number(d.ANNEE)), auj); if (m) ko.push(d.ID + ' (' + m + ')'); });
    check('Demandes d\'échange en attente : ' + attente.length + (ko.length ? ' — dont ' + ko.length + ' sans objet, que le nettoyage horaire aurait dû fermer → ' + ko.slice(0, 5).join(' · ') : ', toutes cohérentes'), ko.length ? R.WARN : R.OK);
  } catch (e) { check('Demandes d\'échange non vérifiables : ' + e.message, R.WARN); }
}

function diagnosticComplet() {
    const results = [];
    let ok = true;
    const R = { OK:1, WARN:2, ERR:3 };
    function check(label, level) {
      if (level === true || level === R.OK) results.push(`✅ ${label}`);
      else if (level === R.WARN) results.push(`⚠️ ${label}`);
      else { results.push(`❌ ${label}`); ok = false; }
    }
    const info = t => results.push(`ℹ️ ${t}`);
    const etapes = [];   // (12/11/2026) [nom, heure de début] — voir _diagTempsParEtape_
    const hdr  = t => { etapes.push([t, Date.now()]); results.push(`── ${t} ${'─'.repeat(Math.max(0,32-t.length))}`); };
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const has = n => !!ss.getSheetByName(n);
    const rows = n => { const sh = ss.getSheetByName(n); return sh ? sh.getLastRow() : 0; };
    const Y  = getActiveYear();
    const N1 = Y + 1;
    const t0 = Date.now();

    // ── 0. Environnement d'exécution ──
    hdr('Environnement');
    try {
      const tzS = Session.getScriptTimeZone(), tzC = ss.getSpreadsheetTimeZone();
      if (tzS === tzC) check(`Fuseau horaire cohérent (${tzS})`, R.OK);
      else check(`Fuseaux DIFFÉRENTS : script « ${tzS} » vs classeur « ${tzC} » — risque de décalage de dates (à aligner dans les paramètres)`, R.ERR);
    } catch (e) { check('Fuseau horaire illisible : ' + e.message, R.WARN); }
    try {
      const q = MailApp.getRemainingDailyQuota();
      // Seuil calé sur l'effectif RÉEL (compte gratuit = 100 emails/jour) :
      // en dessous d'un envoi complet, un groupé serait refusé.
      const besoin = _marsAvecEmail_();
      if (q >= besoin * 2) check(`Quota email : ${q} envois restants aujourd'hui (un envoi groupé en demande ${besoin})`, R.OK);
      else if (q >= besoin) check(`Quota email : ${q} restants — de quoi faire UN seul envoi groupé (${besoin}) aujourd'hui`, R.WARN);
      else check(`Quota email insuffisant : ${q} restants pour ${besoin} destinataires — tout envoi groupé sera refusé jusqu'à demain`, R.ERR);
    } catch (e) { info('Quota email non consultable : ' + e.message); }
    try {
      const lk = LockService.getScriptLock();
      if (lk.tryLock(3000)) { lk.releaseLock(); check('Verrou de script disponible (enregistrements protégés)', R.OK); }
      else check('Verrou de script occupé — une exécution longue est en cours, relancer dans une minute', R.WARN);
    } catch (e) { check('Verrou de script indisponible : ' + e.message, R.WARN); }
    try {
      const trigs = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
      info(`Déclencheur(s) installé(s) : ${trigs.length ? trigs.join(', ') : 'aucun'}`);
    } catch (e) {}

    // ── 1. Onglets de base (toujours requis) ──
    hdr('Onglets de base');
    ['CONFIG','MEDECINS','HISTORIQUE','PERIODES_VAC','GROUPES_VAC'].forEach(n =>
      check(`Onglet ${n}`, has(n) ? R.OK : R.ERR));
    // Onglets créés à l'usage : absence = simple info
    ['PLANNING_OVERRIDES','LOGS','CONNEXIONS'].forEach(n =>
      has(n) ? check(`Onglet ${n}`, R.OK) : info(`Onglet ${n} pas encore créé (normal tant qu'inutilisé)`));

    // ── 2. Configuration ──
    hdr('Configuration');
    const cfgSheet = ss.getSheetByName('CONFIG');
    const cfg = {};
    if (cfgSheet) {
      const cd = cfgSheet.getDataRange().getValues();
      for (let r = 1; r < cd.length; r++) cfg[String(cd[r][0]).trim()] = String(cd[r][1]).trim();
    }
    check('ANNEE_ACTIVE présente', cfg['ANNEE_ACTIVE'] ? R.OK : R.ERR);
    check(`ANNEE_ACTIVE cohérente (= ${Y})`, String(cfg['ANNEE_ACTIVE']) === String(Y) ? R.OK : R.WARN);
    // ── Fenetre de cloture ────────────────────────────────────────────────
    // Une annee de planning commence le PREMIER LUNDI. Cloturer AVANT ferait
    // disparaitre du portail les gardes des tout premiers jours de janvier, qui
    // appartiennent encore a l'annee ecoulee. Cloturer en retard n'est qu'un
    // inconfort d'affichage : on informe, on n'alerte pas.
    (function () {
      const _lundi = getPremierJourPlanning(Y + 1);
      const _lundiTxt = Utilities.formatDate(_lundi, ss.getSpreadsheetTimeZone(), 'EEEE d MMMM yyyy');
      // getPremierJourPlanning renvoie MIDI (protection changement d'heure) : comparer
      // l'instant courant a midi masquerait la bascule toute la matinee du jour J.
      const _lundi0 = new Date(_lundi.getFullYear(), _lundi.getMonth(), _lundi.getDate(), 0, 0, 0);
      if (new Date() < _lundi0) {
        info(`Clôture de ${Y} : à faire à partir du ${_lundiTxt} — surtout pas avant`);
      } else {
        check(`Clôture de ${Y} attendue depuis le ${_lundiTxt}`, R.WARN);
      }
    })();
    check('ADMIN_CODE présent', cfg['ADMIN_CODE'] ? R.OK : R.ERR);
    check('Clé de publication GITHUB_TOKEN présente', cfg['GITHUB_TOKEN'] ? R.OK : R.ERR);

    // ── 3. Publication GitHub (test réel de la clé) ──
    hdr('Publication (test réel)');
    try {
      const tok = getGithubToken();
      if (!tok) {
        check('Clé de publication lisible', R.ERR);
      } else {
        const url = `https://api.github.com/repos/${GITHUB_USER}/${GITHUB_REPO}/branches/${GITHUB_BRANCH}`;
        const resp = UrlFetchApp.fetch(url, {
          method: 'get',
          headers: { Authorization: 'token ' + tok, Accept: 'application/vnd.github+json' },
          muteHttpExceptions: true
        });
        const code = resp.getResponseCode();
        if (code === 200) {
          check('Connexion GitHub OK (le planning peut être publié)', R.OK);
          const exp = (resp.getAllHeaders() || {})['github-authentication-token-expiration'];
          if (exp) {
            const days = Math.round((new Date(String(exp)) - new Date()) / 86400000);
            /* (2026-08-05.13) Le jour où ce jeton expire, la PUBLICATION
               s'arrête net : les MAR ne voient plus aucune mise à jour, et
               rien ne le dit à l'écran du comité. Un simple « ℹ️ » à 14 jours
               se noie dans un diagnostic de 90 lignes. Trois paliers, avec un
               ROUGE franc quand il reste moins de deux semaines de marge. */
            const _tk = _diagNiveauToken_(days);
            if (_tk.niveau === 'ERR') check(_tk.message, R.ERR);
            else if (_tk.niveau === 'WARN') check(_tk.message, R.WARN);
            else info(_tk.message);
          } else info('Token GitHub sans date d\'expiration');
        } else if (code === 401) {
          check('Token GitHub invalide/expiré (401) — publications impossibles', R.ERR);
        } else if (code === 404) {
          check(`Dépôt/branche introuvable (404) — vérifier ${GITHUB_USER}/${GITHUB_REPO}@${GITHUB_BRANCH}`, R.ERR);
        } else {
          check(`Réponse GitHub inattendue (${code})`, R.WARN);
        }
      }
    } catch (e) {
      check('Connexion GitHub impossible : ' + e.message, R.WARN);
    }

    // ── 3bis. Synchronisation dépôt ↔ Apps Script (détecteur de dérive) ──
    // Compare la version des constantes GAS_VERSION_* déployées ici avec
    // celles du dépôt GitHub : toute recopie oubliée est signalée.
    hdr('Calcul des gardes (jeton)');
    _sondeJetonSolveur_(check, R, info);

    hdr('Site déployé (le dépôt est-il en ligne ?)');
    _sondePagesDeployee_(check, R, info);

    hdr('Battements de cœur');
    _batVerifs_(check, R);

    hdr('Interrupteurs des mails');
    _sondeInterrupteursMails_(check, R, info);

    hdr('Code déployé vs dépôt');
    try {
      const deployed = {};
      try { deployed['code.gs'] = GAS_VERSION_CODE; } catch (e) { deployed['code.gs'] = null; }
      try { deployed['Indispos.gs'] = GAS_VERSION_INDISPOS; } catch (e) { deployed['Indispos.gs'] = null; }
      try { deployed['generateur_gardes.gs'] = GAS_VERSION_GENERATEUR; } catch (e) { deployed['generateur_gardes.gs'] = null; }
      try { deployed['setup_annee.gs'] = GAS_VERSION_SETUP; } catch (e) { deployed['setup_annee.gs'] = null; }
      try { deployed['portail.gs'] = GAS_VERSION_PORTAIL; } catch (e) { deployed['portail.gs'] = null; }
      try { deployed['miroir.gs'] = GAS_VERSION_MIROIR; } catch (e) { deployed['miroir.gs'] = null; }   // (04/08/2026) le 6e fichier entre au controle de derive
      try { deployed['partage/dispo_jour.js'] = GAS_VERSION_DISPO; } catch (e) { deployed['partage/dispo_jour.js'] = null; }   // (etage 2) module partage serveur/frontend
      try { deployed['journal.gs'] = GAS_VERSION_JOURNAL; } catch (e) { deployed['journal.gs'] = null; }   // (05/08/2026) applicateur du journal d'intentions
      try { deployed['veille.gs'] = GAS_VERSION_VEILLE; } catch (e) { deployed['veille.gs'] = null; }   // (08/08/2026) veille biblio sortie de portail.gs
      try { deployed['echanges.gs'] = GAS_VERSION_ECHANGES; } catch (e) { deployed['echanges.gs'] = null; }   // (13/08/2026) échanges de gardes pair-à-pair
      // (15/09/2026) chantier 9 : cinq fichiers sortis d'Indispos.gs entrent au contrôle de déploiement
      try { deployed['gardes.gs'] = GAS_VERSION_GARDES; } catch (e) { deployed['gardes.gs'] = null; }
      try { deployed['indisponibilites.gs'] = GAS_VERSION_INDISPOS_METIER; } catch (e) { deployed['indisponibilites.gs'] = null; }
      try { deployed['temps_partiel.gs'] = GAS_VERSION_TP; } catch (e) { deployed['temps_partiel.gs'] = null; }
      try { deployed['equipe.gs'] = GAS_VERSION_EQUIPE; } catch (e) { deployed['equipe.gs'] = null; }
      try { deployed['diagnostic.gs'] = GAS_VERSION_DIAG; } catch (e) { deployed['diagnostic.gs'] = null; }
      try { deployed['solveur.gs'] = GAS_VERSION_SOLVEUR; } catch (e) { deployed['solveur.gs'] = null; }   // (18/11/2026) solveur exact des gardes
      const tokSync = getGithubToken();
      const cheminDe = fn => fn.indexOf('/') !== -1 ? fn : 'gas/' + fn;   // chemin complet si fourni (module partage)
      const depotGas = _diagLireDepot_(Object.keys(deployed).map(cheminDe), tokSync);   // (12/11/2026) 15 lectures en un envoi
      Object.keys(deployed).forEach(fn => {
        let repoV = null;
        const txt = depotGas[cheminDe(fn)];
        if (txt !== null && txt !== undefined) {
          const m = txt.match(/GAS_VERSION_\w+\s*=\s*'([^']+)'/);
          repoV = m ? m[1] : '(sans version)';
        }
        if (repoV === null) check(`${fn} : dépôt illisible (réseau/clé)`, R.WARN);
        else if (!deployed[fn]) check(`${fn} : version déployée absente — recopier le fichier depuis le dépôt`, R.WARN);
        else if (repoV === deployed[fn]) check(`${fn} : à jour (v${repoV})`, R.OK);
        else check(`${fn} : DÉRIVE — dépôt v${repoV}, déployé v${deployed[fn]} → recopier + redéployer`, R.ERR);
      });
    } catch (e) { check('Contrôle de synchronisation impossible : ' + e.message, R.WARN); }

    // ── 3bis-c. Placements caducs (05/08/2026, trié passé/futur le 24/08) ──
    try {
      const _cad = JSON.parse(PropertiesService.getScriptProperties().getProperty('PLANNING_CADUCS') || '[]');
      const _auj = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      const _tri = _caducsTrier_(_cad, _auj);
      if (_tri.futurs.length) {
        check(`${_tri.futurs.length} placement(s) À VENIR ignoré(s) à la publication — MAR absent ce jour-là : ` +
              _tri.futurs.slice(0, 6).map(x => `${x.marId} ${x.date} (${x.statut})`).join(', ') +
              (_tri.futurs.length > 6 ? ` … et ${_tri.futurs.length - 6} autre(s)` : '') +
              ' — la ligne reste dans PLANNING_OVERRIDES et redeviendra active si le statut est retiré', R.WARN);
      } else {
        check('Aucun placement à venir ignoré à la publication', R.OK);
      }
      if (_tri.passes.length) {
        info(`${_tri.passes.length} placement(s) passé(s) ignoré(s) — historique, aucun geste attendu`);
      }
    } catch (e) { /* trace absente : sans objet */ }

    // ── 3bis-j. Journal d'intentions (05/08/2026) ──
    hdr('Journal d\'intentions');
    try {
      const _trigJ = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'journalAppliquer'; });
      if (_trigJ) check('Applicateur installé (journalAppliquer, filet toutes les 5 minutes + appel de la page admin)', R.OK);
      else check('Applicateur ABSENT — exécuter journalInstallerDeclencheur() : les intentions du comité ne s\'appliquent pas', R.ERR);
      try {
        const _ej = journalEtat_();
        check('File chez Cloudflare : ' + _ej.enAttente + ' intention(s) en attente', _ej.enAttente > 20 ? R.WARN : R.OK);
      } catch (eJ) { check('File injoignable (' + eJ.message + ')', R.WARN); }
    } catch (eJt) { check('Contrôle du journal impossible : ' + eJt.message, R.WARN); }

    // ── 3bis-m. Miroir Cloudflare (04/08/2026) ──
    hdr('Miroir Cloudflare');
    try {
      const _jeton = PropertiesService.getScriptProperties().getProperty('MIROIR_PUSH_TOKEN');
      if (_jeton) check('Jeton d\'écriture présent (propriétés du script)', R.OK);
      else check('MIROIR_PUSH_TOKEN ABSENT — le miroir ne reçoit plus rien, pages en repli GAS', R.ERR);
      try {
        const _rw = UrlFetchApp.fetch(MIROIR_URL + '/', { muteHttpExceptions: true });
        if (_rw.getResponseCode() === 200) {
          const _o = JSON.parse(_rw.getContentText());
          check('Worker joignable — ' + (_o.service || 'version inconnue'), _o.ok ? R.OK : R.WARN);
        } else check('Worker injoignable (HTTP ' + _rw.getResponseCode() + ') — repli GAS actif partout', R.WARN);
      } catch (eW) { check('Worker injoignable (' + eW.message + ') — repli GAS actif partout', R.WARN); }
      const _trigM = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'miroirSyncComplet'; });
      if (_trigM) check('Synchro horaire installée (miroirSyncComplet)', R.OK);
      else check('Synchro horaire ABSENTE — exécuter miroirInstallerDeclencheur()', R.WARN);
    } catch (eM) { check('Contrôle du miroir impossible : ' + eM.message, R.WARN); }

    // ── 3ter. Sauvegarde automatique du classeur ──
    hdr('Sauvegarde automatique');
    try {
      const trigOk = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'backupHebdo');
      if (trigOk) check('Déclencheur hebdomadaire installé (lundi ~4 h)', R.OK);
      else check("Déclencheur hebdomadaire absent — exécuter installBackupTrigger() dans Apps Script", R.WARN);
      let last = null;
      const bIt = DriveApp.getFoldersByName('Planning-Med-Backups');
      if (bIt.hasNext()) {
        const bFiles = bIt.next().getFiles();
        while (bFiles.hasNext()) { const bf = bFiles.next(); const dc = bf.getDateCreated(); if (!last || dc > last) last = dc; }
      }
      if (!last) info('Aucune copie de sauvegarde encore créée' + (trigOk ? ' (la première viendra lundi)' : ''));
      else {
        const bDays = Math.round((new Date() - last) / 86400000);
        check(`Dernière sauvegarde il y a ${bDays} j`, bDays <= 10 ? R.OK : R.WARN);
      }
    } catch (e) { check('Contrôle de sauvegarde impossible : ' + e.message, R.WARN); }

    // ── 3quater. Cohérence de la version du site ──
    // (Corrigé 16/08/2026) Ce contrôle cherchait des numéros ÉCRITS EN DUR dans
    // quatre fichiers (constante JS, badge HTML, ligne d'en-tête des guides).
    // Le 14/08, le numéro a été centralisé dans version.js et ces écritures ont
    // disparu : le contrôle ne trouvait donc plus rien et annonçait « (absente)
    // → réaligner » sur les quatre — quatre ❌ pour une chaîne parfaitement
    // alignée. Un rapport qui crie au rouge sans motif finit par ne plus être lu.
    // Ce qui doit être vérifié a changé avec la centralisation : que chaque page
    // afficheuse se BRANCHE sur la source unique, et qu'aucune ne réintroduise un
    // numéro en dur (l'erreur reviendrait alors sans bruit). La comparaison
    // elle-même vit dans _versionSiteAnomalies_, sans réseau, donc vérifiable au banc.
    hdr('Version du site');
    try {
      const tokV = getGithubToken();
      const nomsPages = ['index.html', 'admin.html', 'docs/guide-mar.html', 'docs/guide-comite.html', 'docs/roadmap.html'];
      const depotSite = _diagLireDepot_(nomsPages.concat(['version.js']), tokV);   // (12/11/2026) 6 lectures en un envoi
      const pages = {};
      nomsPages.forEach(fn => { pages[fn] = depotSite[fn]; });
      const v = _versionSiteAnomalies_(depotSite['version.js'], pages);
      if (!v.version) check('version.js illisible — version du site non vérifiable', R.WARN);
      else if (!v.anomalies.length) {
        check(`Les ${Object.keys(pages).length} pages affichent la version du dépôt (${v.version})`, R.OK);
      } else {
        info(`Version publiée : ${v.version}`);
        v.anomalies.forEach(a => check(`${a.fichier} : ${a.motif}`,
          a.motif === 'illisible (dépôt injoignable)' ? R.WARN : R.ERR));
      }
    } catch (e) { check('Contrôle de version impossible : ' + e.message, R.WARN); }

    // ── 4. Équipe (MEDECINS) ──
    hdr('Équipe');
    let actifs = [];
    const tousIds = new Set();
    const medSheet = ss.getSheetByName('MEDECINS');
    if (medSheet) {
      const md = _medecinsRows_();
      const sansEmail = [], sansCode = [], quotiteKO = [], datesKO = [], partis = [];
      const _auj = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      const idDup = [], codeMap = {}, emailKO = [];
      for (let r = 1; r < md.length; r++) {
        const id = String(md[r][COL_MED.ID]).trim(); if (!id) continue;
        if (tousIds.has(id)) idDup.push(id); else tousIds.add(id);
        if (String(md[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue; // ACTIF = O
        actifs.push(id);
        const cAcc = String(md[r][COL_MED.CODE]).trim();
        if (cAcc) (codeMap[cAcc] = codeMap[cAcc] || []).push(id);
        const em = String(md[r][COL_MED.EMAIL]).trim();
        if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) emailKO.push(id);
        if (!String(md[r][COL_MED.EMAIL]).trim()) sansEmail.push(id);            // email col 7
        if (!String(md[r][COL_MED.CODE]).trim()) sansCode.push(id);             // code col 6
        // Quotité col 4 et PCT_GARDES col 5 (mêmes colonnes que generateGardes).
        // Cellule vide tolérée : le générateur applique 100 par défaut.
        // NO_GARDE (col 11) posé → PCT_GARDES non contrôlé : le MAR est exclu de
        // gardeDoctors, son pct n'est jamais lu (un « 0 » y est expressif, pas une erreur).
        const estNoGarde = String(md[r][COL_MED.NO_GARDE]).trim().toUpperCase() === 'O';
        const rawQ = String(md[r][COL_MED.QUOTITE]).trim(), rawP = String(md[r][COL_MED.PCT_GARDES]).trim();
        const q = Number(rawQ), p = Number(rawP);
        if (rawQ && !(q > 0 && q <= 100)) quotiteKO.push(`${id} (quotité « ${rawQ} »)`);
        else if (!estNoGarde && rawP && !(p > 0 && p <= 100)) quotiteKO.push(`${id} (PCT_GARDES « ${rawP} »)`);
        const dd = md[r][COL_MED.DATE_DEBUT], df = md[r][COL_MED.DATE_FIN];                         // arrivée / départ
        if (dd && df) {
          const a = dd instanceof Date ? dd : new Date(String(dd) + 'T00:00:00');
          const b = df instanceof Date ? df : new Date(String(df) + 'T00:00:00');
          if (a.getTime() && b.getTime() && b < a) datesKO.push(id);
        }
        if (df) {
          const _f = df instanceof Date
            ? Utilities.formatDate(df, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd')
            : String(df).trim().slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(_f) && _f < _auj) partis.push(`${id} (depuis le ${_f})`);
        }
      }
      check(`${actifs.length} MARs actifs`, actifs.length > 0 ? R.OK : R.ERR);
      check(`MARs actifs sans email : ${sansEmail.length || 'aucun'}${sansEmail.length ? ' (' + sansEmail.join(', ') + ')' : ''}`, sansEmail.length ? R.WARN : R.OK);
      check(`MARs actifs sans code d'accès : ${sansCode.length || 'aucun'}${sansCode.length ? ' (' + sansCode.join(', ') + ')' : ''}`, sansCode.length ? R.WARN : R.OK);
      check(`Quotité manquante ou hors bornes : ${quotiteKO.length || 'aucun'}${quotiteKO.length ? ' (' + quotiteKO.join(', ') + ')' : ''}`, quotiteKO.length ? R.WARN : R.OK);
      check(`Dates arrivée/départ incohérentes : ${datesKO.length || 'aucun'}${datesKO.length ? ' (' + datesKO.join(', ') + ')' : ''}`, datesKO.length ? R.WARN : R.OK);
      /* (03/08/2026) Le controle ci-dessus verifie seulement que le depart ne precede pas
         l'arrivee ; aucune date n'est comparee a aujourd'hui. Un MAR parti mais reste
         ACTIF=O continue d'apparaitre partout ou seul ce drapeau est consulte : relances,
         selecteurs, completude des indispos de l'annee suivante. */
      check(`MARs ACTIF=O dont la date de départ est passée : ${partis.length || 'aucun'}${partis.length ? ' (' + partis.join(', ') + ') — à passer en ACTIF=N' : ''}`, partis.length ? R.WARN : R.OK);
      check(`Identifiants en double dans MEDECINS : ${idDup.length || 'aucun'}${idDup.length ? ' (' + idDup.join(', ') + ') — CORROMPT tout le système' : ''}`, idDup.length ? R.ERR : R.OK);
      const codeDup = Object.keys(codeMap).filter(c => codeMap[c].length > 1).map(c => codeMap[c].join('+'));
      check(`Codes d'accès partagés par plusieurs MARs actifs : ${codeDup.length || 'aucun'}${codeDup.length ? ' (' + codeDup.join(', ') + ') — connexions ambiguës' : ''}`, codeDup.length ? R.ERR : R.OK);
      check(`Emails au format douteux : ${emailKO.length || 'aucun'}${emailKO.length ? ' (' + emailKO.join(', ') + ')' : ''}`, emailKO.length ? R.WARN : R.OK);
    } else {
      check('Onglet MEDECINS', R.ERR);
    }

    // ── 5. Année active {Y} ──
    hdr('Année active ' + Y);
    check(`INDISPOS_${Y} présent`, has(`INDISPOS_${Y}`) ? R.OK : R.WARN);
    check(`GARDES_${Y} avec données`, rows(`GARDES_${Y}`) > 3 ? R.OK : R.WARN);
    check(`STATS_GARDES_${Y} (référence équité/dette)`, rows(`STATS_GARDES_${Y}`) > 1 ? R.OK : R.WARN);
    // (12/11/2026) Récups de samedi : contrôlées plus bas pour CHAQUE année suivie (_diagRecups_).
    const affSheet = ss.getSheetByName(`AFFECTATIONS_${Y}`);
    if (affSheet && actifs.length) {
      const affIds = new Set();
      const ad = affSheet.getDataRange().getValues();
      for (let r = 1; r < ad.length; r++) { const id = String(ad[r][0]).trim(); if (id) affIds.add(id); }
      const sansAff = actifs.filter(id => !affIds.has(id));
      check(`MARs actifs sans affectation : ${sansAff.length || 'aucun'}${sansAff.length ? ' (' + sansAff.join(', ') + ')' : ''}`, sansAff.length ? R.WARN : R.OK);

      // ── Affectations pointant vers un secteur qui n'existe plus ──
      // (07/2026) Supprimer une ligne de l'onglet SECTEURS — ou la passer à
      // ACTIF=N, ou vider sa colonne AFF — ne touche PAS les affectations déjà
      // saisies : elles gardent l'ancien code. À la publication, ce code devient
      // VOLANT (normalizeAffectation). Le MAR n'est pas perdu, mais il quitte
      // silencieusement son secteur. Ce contrôle le dit AVANT qu'on le découvre
      // sur le planning. Rappel : préférer ACTIF=N à la suppression d'une ligne.
      try {
        const codesOk = new Set(['VOLANT']);
        (getSecteurs() || []).forEach(sec => {
          if (sec && sec.actif && String(sec.aff || '').trim()) {
            codesOk.add(String(sec.code).trim().toUpperCase());
          }
        });
        const orphelinsSect = {};   // code inconnu -> Set(MAR)
        for (let r = 1; r < ad.length; r++) {
          const id = String(ad[r][0]).trim();
          if (!id) continue;
          for (let c = 1; c < ad[r].length; c++) {
            const v = String(ad[r][c] || '').trim().toUpperCase();
            if (!v || codesOk.has(v)) continue;
            if (!orphelinsSect[v]) orphelinsSect[v] = new Set();
            orphelinsSect[v].add(id);
          }
        }
        const codesKo = Object.keys(orphelinsSect);
        if (!codesKo.length) {
          check('Affectations pointant toutes vers un secteur valide', R.OK);
        } else {
          codesKo.forEach(code => {
            const qui = Array.from(orphelinsSect[code]);
            check(`Secteur « ${code} » absent de l'onglet SECTEURS (ou inactif / sans AFF) `
                + `— ${qui.length} MAR concerné(s) : ${qui.join(', ')} → passeront en VOLANT à la publication`,
                R.ERR);
          });
        }
      } catch (e) {
        info('Contrôle des secteurs affectés impossible : ' + e.message);
      }
    } else {
      check(`AFFECTATIONS_${Y} présent`, affSheet ? R.OK : R.WARN);
    }

    // ── 5bis. Intégrité GARDES (couverture 1 G + 1 G2 par jour, IDs orphelins) ──
    const auditGardesIntegrite = y => {
      hdr(`Intégrité GARDES_${y}`);
      _diagIntegriteGardes_(y, check, info, R, tousIds, false);
      /* (12/11/2026) Les récupérations de samedi, pour CHAQUE année suivie : avant, le
         contrôle portait sur la seule année active et ne tournait pour aucune. */
      _diagRecups_(y, check, info, R, R.WARN, true);
      _diagCodesEtLignes_(y, check, info, R, R.ERR);
      _diagRythme_(y, check, info, R);
    };
    auditGardesIntegrite(Y);
    if (rows(`GARDES_${N1}`) > 3) auditGardesIntegrite(N1);
    _diagDemandes_(check, info, R);

    // ── 5ter. Indisponibilités : lignes orphelines ──
    hdr(`Indisponibilités ${Y}`);
    try {
      const indS = ss.getSheetByName(`INDISPOS_${Y}`);
      if (!indS || indS.getLastRow() <= 3) info('Onglet absent ou vide — contrôle sans objet');
      else {
        const idd = indS.getDataRange().getValues();
        const inc = new Set();
        for (let r = 3; r < idd.length; r++) {
          const id = String(idd[r][0]).trim();
          if (id && tousIds.size && !tousIds.has(id)) inc.add(id);
        }
        check(`Lignes avec identifiant inconnu de MEDECINS : ${inc.size || 'aucune'}${inc.size ? ' (' + [...inc].join(', ') + ') — leurs indispos sont IGNORÉES' : ''}`, inc.size ? R.WARN : R.OK);
      }
    } catch (e) { check('Contrôle INDISPOS impossible : ' + e.message, R.WARN); }

    // ── 6. Année en préparation {N+1} (état du cycle) ──
    hdr('Préparation ' + N1);
    if (has(`INDISPOS_${N1}`)) {
      info(`INDISPOS_${N1} créé → assistant 1 (octobre) lancé`);
      if (rows(`GARDES_${N1}`) > 3) info(`GARDES_${N1} généré → assistant 2 (novembre) fait`);
      else info(`GARDES_${N1} pas encore généré → assistant 2 à venir`);
    } else {
      info(`Aucun onglet ${N1} : préparation non commencée (normal hors période octobre→décembre)`);
    }

    // ── 6ter. HISTORIQUE : coherence avec les gardes reellement faites ──
    /* (03/08/2026) HISTORIQUE n'etait verifie que par sa presence. C'est pourtant la
       memoire longue du service : une fois GARDES_{annee} deplace vers les archives,
       c'est la seule trace qui reste dans le maitre. Ses 25 lignes 2026 ne
       correspondaient ni au planning genere ni au planning reel. */
    hdr('Historique');
    try {
      const hSheet = ss.getSheetByName('HISTORIQUE');
      if (!hSheet || hSheet.getLastRow() < 2) info('Onglet vide — contrôle sans objet');
      else {
        const hd = hSheet.getDataRange().getValues();
        const annees = [...new Set(hd.slice(1).map(l => Number(l[1])).filter(y => y > 2000))].sort();
        info(`${hd.length - 1} ligne(s), année(s) ${annees.join(', ')}`);
        let controlees = 0;
        annees.forEach(y => {
          if (!(rows(`GARDES_${y}`) > 3)) return;      // grille archivée : rien à comparer
          controlees++;
          let live; try { live = computeStatsLive(y); } catch (e) { return; }
          const reel = {}; live.forEach(x => reel[x.medecin] = x);
          const ecarts = [], absents = [];
          hd.slice(1).filter(l => Number(l[1]) === y).forEach(l => {
            const id = String(l[0]).trim(); if (!id) return;
            const r = reel[id];
            if (!r) { absents.push(id); return; }
            if (Number(l[2] || 0) !== r.total || Number(l[3] || 0) !== r.g || Number(l[4] || 0) !== r.g2)
              ecarts.push(`${id} (${l[2]}/${l[3]}/${l[4]} vs ${r.total}/${r.g}/${r.g2})`);
          });
          const manquants = Object.keys(reel).filter(id =>
            !hd.slice(1).some(l => Number(l[1]) === y && String(l[0]).trim() === id));
          check(`HISTORIQUE ${y} vs gardes réellement faites : ${ecarts.length || 'aucun'} écart${ecarts.length ? ' → ' + ecarts.slice(0, 6).join(', ') + (ecarts.length > 6 ? ` … et ${ecarts.length - 6} autre(s)` : '') : ''}`, ecarts.length ? R.WARN : R.OK);
          if (absents.length)   check(`HISTORIQUE ${y} : ${absents.length} MAR absent(s) de la grille (${absents.join(', ')})`, R.WARN);
          if (manquants.length) check(`HISTORIQUE ${y} : ${manquants.length} MAR de la grille sans ligne (${manquants.join(', ')})`, R.WARN);
        });
        if (!controlees) info('Aucune année comparable (grilles archivées) — contrôle sans objet');
      }
    } catch (e) { check('Contrôle HISTORIQUE impossible : ' + e.message, R.WARN); }

    // ── 7. Vacances & groupes ──
    hdr('Vacances & groupes');
    check(`${Math.max(0, rows('PERIODES_VAC') - 1)} période(s) de vacances configurée(s)`, rows('PERIODES_VAC') > 1 ? R.OK : R.WARN);
    const grpSheet = ss.getSheetByName('GROUPES_VAC');
    if (grpSheet) {
      const gd = grpSheet.getDataRange().getValues();
      const c = { A:0, B:0, C:0 };
      for (let r = 1; r < gd.length; r++) { const g = String(gd[r][0]).trim(); if (c[g] !== undefined) c[g]++; }
      check(`Groupes A/B/C peuplés (${c.A}/${c.B}/${c.C})`, (c.A && c.B && c.C) ? R.OK : R.WARN);
      /* (03/08/2026) On ne comptait que la TAILLE des groupes, jamais leur completude.
         Un MAR absent de GROUPES_VAC n'est pas dans la liste ordonnee : son rang vaut 0
         et la condition de blocage n'est jamais vraie. Il echappe a l'arbitrage des
         vacances dans les deux sens — jamais bloque, jamais compte contre les autres. */
      const idsGV = new Set();
      for (let r = 1; r < gd.length; r++) { const m = String(gd[r][1]).trim(); if (m) idsGV.add(m); }
      const horsGroupe = actifs.filter(id => !idsGV.has(id));
      check(`MARs actifs absents de GROUPES_VAC : ${horsGroupe.length || 'aucun'}${horsGroupe.length ? ' (' + horsGroupe.join(', ') + ') — hors arbitrage des vacances' : ''}`, horsGroupe.length ? R.WARN : R.OK);
    }

    // ── 8. Overrides planning (PLANNING_OVERRIDES) ──
    hdr('Overrides planning');
    const ov = ss.getSheetByName('PLANNING_OVERRIDES');
    if (ov && ov.getLastRow() > 1) {
      const od = ov.getDataRange().getValues();
      const seen = new Set(), dup = [];
      const ovIdKO = new Set(); let ovHorsAnnee = 0, ovDateKO = 0;
      const fmtOv = v => {
        if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
        return String(v || '').trim();
      };
      for (let r = 1; r < od.length; r++) {
        const ds = fmtOv(od[r][0]), id = String(od[r][1] || '').trim();
        const key = `${ds}_${id}`;
        if (seen.has(key)) dup.push(key); else seen.add(key);
        if (id && tousIds.size && !tousIds.has(id)) ovIdKO.add(id);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) ovDateKO++;
        else if (Number(ds.slice(0, 4)) < Y) ovHorsAnnee++;   // (12/11/2026) seuls les placements d'une année ANTÉRIEURE sont un reliquat : ceux de l'année suivante étaient comptés à tort
      }
      info(`${od.length - 1} placement(s) manuel(s) enregistré(s)`);
      check(`Doublons (même date + MAR) : ${dup.length || 'aucun'}`, dup.length ? R.WARN : R.OK);
      check(`Placements sur MAR inconnu de MEDECINS : ${ovIdKO.size || 'aucun'}${ovIdKO.size ? ' (' + [...ovIdKO].join(', ') + ')' : ''}`, ovIdKO.size ? R.WARN : R.OK);
      check(`Placements avec date illisible : ${ovDateKO || 'aucun'}`, ovDateKO ? R.WARN : R.OK);
      check(`Placements d'une année antérieure à ${Y} : ${ovHorsAnnee || 'aucun'}${ovHorsAnnee ? ' — reliquat à purger (clôture W3)' : ''}`, ovHorsAnnee ? R.WARN : R.OK);
    } else {
      info('Aucun placement manuel enregistré');
    }

    // ── 9. Publication JSON (Drive) ──
    hdr('Publication JSON (Drive)');
    try {
      let nbFolders = 0;
      const fit = DriveApp.getFoldersByName(DRIVE_JSON_FOLDER);
      while (fit.hasNext()) { fit.next(); nbFolders++; }
      if (nbFolders === 0) check(`Dossier Drive « ${DRIVE_JSON_FOLDER} » introuvable`, R.ERR);
      else if (nbFolders > 1) check(`Doublon : ${nbFolders} dossiers « ${DRIVE_JSON_FOLDER} »`, R.WARN);
      else check(`Dossier Drive « ${DRIVE_JSON_FOLDER} » présent`, R.OK);

      const countGardesJson = txt => {
        let n = 0;
        const j = JSON.parse(txt);
        (j.months || []).forEach(mo => (mo.doctors || []).forEach(dc => (dc.days || []).forEach(day => {
          if (day && (day.status === 'G' || day.status === 'G2')) n++;
        })));
        return n;
      };
      const countGardesSheet = name => {
        const sh = ss.getSheetByName(name);
        if (!sh) return null;
        const dd = sh.getDataRange().getValues();
        let n = 0;
        for (let r = 3; r < dd.length; r++) for (let c = 1; c < dd[r].length; c++) {
          const v = String(dd[r][c] || '').trim().toUpperCase();
          if (v === 'G' || v === 'G2') n++;
        }
        return n;
      };
      const auditPlanning = (y, critique) => {
        const name = `planning_${y}.json`;
        const files = _jsonFilesByName_(name);
        if (!files.length) { check(`${name} absent du Drive — planning ${y} invisible aux MARs`, critique ? R.ERR : R.WARN); return; }
        if (files.length > 1) check(`Doublon : ${files.length} × ${name}`, R.WARN);
        const f = files[0];
        const ageJ = Math.round((Date.now() - f.getLastUpdated().getTime()) / 86400000);
        let njson = null;
        try { njson = countGardesJson(f.getBlob().getDataAsString()); } catch (e) {}
        if (!njson) { check(`${name} vide ou illisible — republier`, R.ERR); return; }
        const nsheet = countGardesSheet(`GARDES_${y}`);
        if (nsheet === null) info(`${name} publié (${njson} gardes, il y a ${ageJ} j) — onglet GARDES_${y} absent, cohérence non vérifiable`);
        else if (njson === nsheet) check(`${name} à jour, cohérent avec GARDES_${y} (${njson} gardes, publié il y a ${ageJ} j)`, R.OK);
        else {
          check(`${name} DÉSYNCHRONISÉ : ${njson} gardes publiées vs ${nsheet} dans l'onglet`, R.WARN);
          let ph = [];
          try { ph = _findPhantomGardes_(y); } catch (e) { info(`Détail des gardes en écart indisponible : ${e.message}`); }
          if (ph.length) {
            info(`${ph.length} garde(s) présente(s) dans GARDES_${y} mais exclue(s) du planning publié :`);
            ph.slice(0, 15).forEach(p => info(`   • ${p.id} — ${p.date} (${p.code}, ${p.cell}) → ${p.reason}`));
            if (ph.length > 15) info(`   … et ${ph.length - 15} autre(s), voir le journal d'exécution.`);
            info(`Si ces gardes sont légitimes : rien à faire, le planning publié est correct. Sinon, corrigez GARDES_${y} puis republiez.`);
            Logger.log(`[diag] ${name} désync ${njson} vs ${nsheet} — ${ph.length} garde(s) fantôme :\n` +
                       ph.map(p => `   ${p.id} | ${p.date} | ${p.code} | ${p.cell} | ${p.reason}`).join('\n'));
          } else {
            info(`Écart de ${nsheet - njson} garde(s) non localisé (override de statut ou cas particulier) — republiez ; si l'écart persiste, signalez-le.`);
            Logger.log(`[diag] ${name} désync ${njson} vs ${nsheet} — aucune garde fantôme localisée`);
          }
        }
      };
      const auditAff = y => {
        const name = `affectations_${y}.json`;
        const files = _jsonFilesByName_(name);
        if (!files.length) { info(`${name} absent du Drive`); return; }
        if (files.length > 1) check(`Doublon : ${files.length} × ${name}`, R.WARN);
        const ageJ = Math.round((Date.now() - files[0].getLastUpdated().getTime()) / 86400000);
        info(`${name} présent (publié il y a ${ageJ} j)`);
      };
      auditPlanning(Y, true);
      auditAff(Y);
      if (rows(`GARDES_${N1}`) > 3) { auditPlanning(N1, false); auditAff(N1); }
    } catch (e) {
      check('Audit Drive impossible : ' + e.message, R.WARN);
    }

    // ── 10. Santé du classeur ──
    hdr('Périodes vs calendrier officiel');
    try { _sondePeriodesOfficiel_(check, R, info, getIndisposYear() || N1); } catch (e) { info('Périodes vs officiel : ' + e.message); }

    hdr('STATS — positions lues par le code');
    _sondeStatsEntetes_(check, R, Y);

    hdr('Santé du classeur');
    try {
      const shts = ss.getSheets();
      let cells = 0; shts.forEach(sh => cells += sh.getMaxRows() * sh.getMaxColumns());
      check(`${shts.length} onglets, ~${Math.round(cells / 1000)} k cellules (limite Google : 10 000 k)`, cells > 8000000 ? R.WARN : R.OK);
      ['LOGS', 'CONNEXIONS'].forEach(n => {
        const nr = rows(n);
        if (nr > 20000) check(`Onglet ${n} volumineux (${nr} lignes) — purge des anciennes lignes conseillée`, R.WARN);
        else if (nr > 1) info(`Onglet ${n} : ${nr - 1} ligne(s)`);
      });
    } catch (e) { check('Contrôle du classeur impossible : ' + e.message, R.WARN); }

    // (27/08/2026) Trois questions au lieu de dix-huit sections — pur réagencement.
    const regroupes = _regrouperEnChapitres_(results.splice(0));
    regroupes.forEach(l => results.push(l));
    results.push('────────────────────────────────────');
    const nbErr = results.filter(l => l.startsWith('❌')).length;
    const nbWarn = results.filter(l => l.startsWith('⚠️')).length;
    results.push(ok ? `✅ Tout est en ordre${nbWarn ? ` (${nbWarn} point(s) de vigilance)` : ''}` : `❌ ${nbErr} problème(s) à corriger${nbWarn ? `, ${nbWarn} avertissement(s)` : ''}`);
    results.push(`ℹ️ Diagnostic exécuté en ${((Date.now() - t0) / 1000).toFixed(1)} s — ${Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm')} (v${GAS_VERSION_INDISPOS})`);
    const _tps = _diagTempsParEtape_(etapes, Date.now());   // (12/11/2026) après les compteurs : une ligne d'information, jamais un constat
    if (_tps) results.push(_tps);
    logAction(`diagComplet — ${ok ? 'OK' : 'ERREURS'} (${nbErr} err, ${nbWarn} warn)`);
  return { ok, results, nbErr, nbWarn };
}

/* ─────────────────────────────────────────────────────────────────────────────
   DIAGNOSTIC AUTOMATIQUE (03/08/2026)
   Le trou du 26/03/2027 etait detectable par le diagnostic depuis le 01/08 : il
   affichait « Jours FUTURS sans garde G : 1 — A TRAITER IMMEDIATEMENT ». Personne
   ne l'a lance. Ajouter des controles a un rapport que personne n'ouvre ne sert a
   rien : on l'envoie donc tout seul, chaque lundi a 2 h.
   L'adresse est lue dans CONFIG / DIAG_EMAIL — jamais ecrite dans le code, le
   depot etant public. Absente : on ne fait rien plutot que d'echouer.
   ───────────────────────────────────────────────────────────────────────────── */
function diagHebdo() {
  try { _bat_('diagHebdo'); } catch (e) {}
  let dest = '';
  try {
    /* Lecture DIRECTE de l'onglet. _configRows_() sert un cache de 10 minutes, et une
       tache hebdomadaire ne doit pas dependre de sa fraicheur. Constate le 03/08/2026 :
       DIAG_EMAIL venait d'etre ajoute, le cache tenait encore la version d'avant,
       diagHebdo a conclu « adresse absente » et n'a rien envoye — sans que la cause
       soit lisible dans le journal. */
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG');
    const data = sh ? sh.getDataRange().getValues() : [];
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === 'DIAG_EMAIL') { dest = String(data[r][1]).trim(); break; }
    }
  } catch (e) { /* CONFIG illisible : on sortira sans envoi */ }
  if (!dest) { logAction('diagHebdo — annule : DIAG_EMAIL absent ou vide dans l\'onglet CONFIG (lecture directe)'); return; }

  let d;
  try { d = diagnosticComplet(); }
  catch (e) {
    try {
      MailApp.sendEmail(dest, '❌ Diagnostic Planning-Med en echec',
        'Le diagnostic hebdomadaire n\'a pas pu s\'executer.\n\n' + e.message + '\n\n' + (e.stack || ''));
    } catch (e2) { /* rien de plus a tenter */ }
    logAction('diagHebdo — ECHEC : ' + e.message);
    return;
  }

  /* (30/11/2026) Le mail porte le diagnostic ET le récap de la semaine, mis en
     page (HTML) avec une version texte. Le récap ne retarde ni n'empêche
     jamais l'envoi : en échec, on retombe sur le diagnostic seul, en texte. */
  let sujet = d.nbErr
    ? `❌ ${d.nbErr} problème(s) — Planning-Med`
    : `✅ RAS${d.nbWarn ? ` (${d.nbWarn} point(s) de vigilance)` : ''} — Planning-Med`;
  let corps = d.results.join('\n'), html = '';
  try {
    const R = recapSemaine(new Date());
    sujet = _recapSujet_(d, R);
    corps = _recapTexte_(d, R).join('\n');
    html = _recapHtml_(d, R);
  } catch (e) { corps += '\n\nRécap de la semaine indisponible : ' + e.message; }
  try {
    const envoi = { to: dest, subject: sujet, name: 'Planning-Med',
                    body: corps + '\n\n— Mail automatique du lundi. Repondre a ce mail ne sert a rien.' };
    if (html) envoi.htmlBody = html;
    MailApp.sendEmail(envoi);
  } catch (e) { logAction('diagHebdo — envoi impossible : ' + e.message); return; }
  logAction(`diagHebdo — envoye (${d.nbErr} err, ${d.nbWarn} warn)`);
}

/* ── (30/11/2026) RÉCAP DE LA SEMAINE — demandé par le responsable ─────────
   Le mail du lundi porte, avec le diagnostic, ce qui s'est passé pendant les
   7 jours écoulés. Refondu le même jour en mail mis en page (maquette validée
   par le responsable : « visuellement c'est mieux », « un peu plus précis ») :
   1. En tête : l'état général (pastille), puis les seuls points ❌ et ⚠️ du
      diagnostic, chacun avec son geste.
   2. L'activité des MAR en TOTAUX seulement (décision du 30/11), avec la
      semaine d'avant en comparaison : échanges, dons et bourse (ECHANGES),
      vacances, TP, récupérations, indispos, gestes du comité (TRACES),
      connexions (CONNEXIONS, MEDECINS).
   3. Les nouveautés du site : titres des envois « vX.Y… » du dépôt public.
   4. Le diagnostic résumé : par question, contrôles en ordre et points.
   Aucun nom, aucune initiale. Chaque partie est indépendante : une source
   illisible le dit à sa place, jamais un mail perdu. Lecture seule. Une
   version texte accompagne le HTML (messageries qui n'affichent pas la mise
   en forme). */
function _recapInstant_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const s = String(v == null ? '' : v).trim();
  if (!s) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(s) ? s.replace(' ', 'T') : s);
  return isNaN(d.getTime()) ? null : d;
}
function _recapJour_(d) {
  const p = function (n) { return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1);
}
const _RECAP_MOIS_ = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const _RECAP_JOURS_ = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
function _recapEsc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function _recapPl_(n, un, plusieurs) { return n + ' ' + (n > 1 ? (plusieurs || un + 's') : un); }
function _recapListe_(paires) {   // [[n, 'un', 'plusieurs'], …] → « 3 posés · 1 retiré », zéros omis
  return paires.filter(function (p) { return p[0] > 0; })
    .map(function (p) { return _recapPl_(p[0], p[1], p[2]); }).join(' · ');
}

/* Titre d'une version, en clair : « v2.18.3 · GAS diagnostic …, … : le mail » → « Le mail » */
function _recapTitreVersion_(t) {
  t = String(t || '').replace(/^\s*[—·:–-]\s*/, '').replace(/^GAS [^:]*:\s*/, '').trim();
  if (t.length > 140) t = t.slice(0, 137) + '…';
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
function _recapVersions_(debut, fin) {
  const R = { versions: [], autres: 0, erreur: '' };
  try {
    let token = '';
    try { token = (typeof getGithubToken === 'function') ? getGithubToken() : ''; } catch (e) {}
    const H = { Accept: 'application/vnd.github+json' };
    if (token) H.Authorization = 'Bearer ' + token;
    const envois = [];
    for (let page = 1; page <= 3; page++) {
      const r = UrlFetchApp.fetch('https://api.github.com/repos/planningmedic/planningmedic.github.io/commits?sha=main&per_page=100&page=' + page
        + '&since=' + encodeURIComponent(debut.toISOString()) + '&until=' + encodeURIComponent(fin.toISOString()),
        { headers: H, muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error('GitHub a répondu ' + r.getResponseCode());
      const lot = JSON.parse(r.getContentText()) || [];
      lot.forEach(function (c) { envois.push(String((c.commit && c.commit.message) || '').split('\n')[0]); });
      if (lot.length < 100) break;
    }
    envois.reverse();   // GitHub rend le plus récent d'abord : on lit dans l'ordre
    const vues = {};
    envois.forEach(function (t) {
      const m = t.match(/^v(\d+\.\d+(?:\.\d+)?)\b(.*)$/);
      if (!m) { R.autres++; return; }
      const titre = _recapTitreVersion_(m[2]);
      if (vues[m[1]] !== undefined) { R.versions[vues[m[1]]].t = titre || R.versions[vues[m[1]]].t; R.autres++; return; }
      vues[m[1]] = R.versions.length;
      R.versions.push({ v: m[1], t: titre });
    });
  } catch (e) { R.erreur = e.message; }
  return R;
}

function _recapLire_(ss, nom) {
  const sh = ss.getSheetByName(nom);
  if (!sh) return null;
  const d = sh.getDataRange().getValues();
  const col = {};
  (d[0] || []).forEach(function (h, i) { col[String(h).trim().toUpperCase()] = i; });
  return { col: col, lignes: d.slice(1) };
}

/* Les totaux d'une fenêtre [debut, fin). `maintenant` sert aux valeurs « aujourd'hui »
   (demandes en attente, offres en vitrine, absents depuis 15 jours). */
function _recapActivite_(ss, debut, fin, maintenant) {
  const A = { erreurs: {} };
  const dans = function (v) { const d = _recapInstant_(v); return !!d && d >= debut && d < fin; };

  // 1. Échanges, dons, bourse — onglet ECHANGES
  try {
    const ech = { don: 0, echange: 0, acceptee: 0, refusee: 0, expiree: 0, annulee: 0, impossible: 0, sansobjet: 0, attente: 0, plusAncienJ: 0 };
    const bou = { garde: 0, h18: 0, prises: 0, retirees: 0, vitrine: 0 };
    const E = _recapLire_(ss, 'ECHANGES');
    if (E) {
      const c = E.col, get = function (l, h) { return c[h] === undefined ? '' : l[c[h]]; };
      const DONS = { don: 1, don18: 1 }, ECH = { echange: 1, echange18: 1, inversion: 1 };
      E.lignes.forEach(function (l) {
        if (!String(l[0] || '').trim()) return;
        const type = String(get(l, 'TYPE')).trim(), etat = String(get(l, 'ETAT')).trim();
        if (type === 'bourse' || type === 'bourse18') {
          if (dans(get(l, 'CREE_LE'))) bou[type === 'bourse' ? 'garde' : 'h18']++;
          if (dans(get(l, 'REPONDU_LE'))) { if (etat === 'acceptee') bou.prises++; else if (etat === 'annulee') bou.retirees++; }
          if (etat === 'attente') bou.vitrine++;
          return;
        }
        if (dans(get(l, 'CREE_LE'))) { if (DONS[type]) ech.don++; else if (ECH[type]) ech.echange++; }
        if (etat === 'attente') {
          ech.attente++;
          const cr = _recapInstant_(get(l, 'CREE_LE'));
          if (cr) ech.plusAncienJ = Math.max(ech.plusAncienJ, Math.floor((maintenant - cr) / 864e5));
        } else if (ech[etat] !== undefined && dans(get(l, 'REPONDU_LE'))) ech[etat]++;
      });
    }
    A.ech = ech; A.bourse = bou;
  } catch (e) { A.erreurs.ech = e.message; }

  // 2. Vacances, TP, récupérations, indispos, comité — onglet TRACES (une ligne par jour qui change)
  try {
    const n = {}, mars = {};
    const plus = function (k, mar) { n[k] = (n[k] || 0) + 1; if (mar) { const g = k.split(':')[0]; (mars[g] = mars[g] || {})[mar] = 1; } };
    const T = _recapLire_(ss, 'TRACES');
    if (T) {
      const c = T.col;
      T.lignes.forEach(function (l) {
        if (!dans(l[c.QUAND === undefined ? 0 : c.QUAND])) return;
        const quoi = String(l[c.QUOI] || '').trim(), mar = String(l[c.MAR] || '').trim(), par = String(l[c.PAR] || '').trim();
        const comite = /^comité/.test(par);
        if (quoi === 'vacances posées') plus('vac:pose', mar);
        else if (/^demi-journée de vacances posée/.test(quoi)) plus('vac:demi', mar);
        else if (quoi === 'vacances retirées') plus('vac:retire', mar);
        else if (quoi === 'TP posé') plus('tp:pose', mar);
        else if (quoi === 'TP demandé (sous réserve du comité)') plus('tp:demande', mar);
        else if (quoi === 'TP validé par le comité') plus('tp:valide', mar);
        else if (/^TP refusé/.test(quoi)) plus('tp:refuse', mar);
        else if (/^(TP retiré|demande de TP retirée|Demande de TP retirée)/.test(quoi)) plus('tp:retire', mar);
        else if (quoi === 'jour fermé au TP par le comité') plus('com:jtpFerme');
        else if (quoi === 'jour rouvert au TP par le comité') plus('com:jtpRouvert');
        else if (/^jour rouvert au TP automatiquement/.test(quoi)) plus('auto:jtpRouvert');
        else if (quoi === 'récupération posée') plus('auto:rPose');
        else if (/^récupération déplacée/.test(quoi)) plus('auto:rDeplace');
        else if (quoi === 'récupération retirée') plus('auto:rRetire');
        else if (quoi === 'indispos enregistrées' && !comite) plus('ind:n', mar);
        else if (/^modification : /.test(quoi) && comite) plus('com:modif');
      });
    }
    const v = function (k) { return n[k] || 0; };
    const nm = function (g) { return mars[g] ? Object.keys(mars[g]).length : 0; };
    A.vac = { pose: v('vac:pose'), demi: v('vac:demi'), retire: v('vac:retire'), mars: nm('vac') };
    A.tp = { pose: v('tp:pose'), demande: v('tp:demande'), valide: v('tp:valide'), refuse: v('tp:refuse'), retire: v('tp:retire'), mars: nm('tp') };
    A.ind = { n: v('ind:n'), mars: nm('ind') };
    A.auto = { rPose: v('auto:rPose'), rDeplace: v('auto:rDeplace'), rRetire: v('auto:rRetire'), jtpRouvert: v('auto:jtpRouvert') };
    A.comite = { modif: v('com:modif'), jtpFerme: v('com:jtpFerme'), jtpRouvert: v('com:jtpRouvert') };
  } catch (e) { A.erreurs.traces = e.message; }

  // 3. Connexions — CONNEXIONS (détail brut, ~3 mois) et MEDECINS (actifs, dernière connexion)
  try {
    const cnx = { n: 0, mars: 0, actifs: 0, absents15: 0, pic: '' };
    const parJour = [0, 0, 0, 0, 0, 0, 0], vus = {};
    const C = _recapLire_(ss, 'CONNEXIONS');
    if (C) C.lignes.forEach(function (l) {
      if (String(l[3] || '').trim().toLowerCase() !== 'mar' || !dans(l[0])) return;
      cnx.n++; parJour[_recapInstant_(l[0]).getDay()]++;
      const ini = String(l[2] || '').trim(); if (ini) vus[ini] = 1;
    });
    cnx.mars = Object.keys(vus).length;
    if (cnx.n) { let m = 0; for (let j = 1; j < 7; j++) if (parJour[j] > parJour[m]) m = j; cnx.pic = _RECAP_JOURS_[m]; }
    const M = (typeof _medecinsRows_ === 'function') ? _medecinsRows_() : [];
    if (M.length && typeof COL_MED !== 'undefined') {
      let col = -1;
      for (let i = 0; i < M[0].length; i++) if (String(M[0][i]).trim().toUpperCase() === 'DERNIERE_CONNEXION') { col = i; break; }
      const seuil15 = new Date(maintenant.getTime() - 15 * 864e5);
      for (let r = 1; r < M.length; r++) {
        if (!String(M[r][COL_MED.ID]).trim() || String(M[r][COL_MED.ACTIF]).trim().toUpperCase() !== 'O') continue;
        cnx.actifs++;
        const d = col >= 0 ? _recapInstant_(M[r][col]) : null;
        if (!d || d < seuil15) cnx.absents15++;
      }
    }
    A.cnx = cnx;
  } catch (e) { A.erreurs.cnx = e.message; }
  return A;
}

/* Les données du récap : la semaine écoulée et celle d'avant. `fin` : l'instant
   de l'envoi (lundi ~2 h). */
function recapSemaine(fin) {
  fin = fin || new Date();
  const debut = new Date(fin.getTime() - 7 * 864e5), avant = new Date(fin.getTime() - 14 * 864e5);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return { debut: debut, fin: fin, veille: new Date(fin.getTime() - 864e5),
           site: _recapVersions_(debut, fin),
           cur: _recapActivite_(ss, debut, fin, fin),
           prev: _recapActivite_(ss, avant, debut, fin) };
}

/* Le diagnostic, lu ligne à ligne : par chapitre (══ N · question ══), les
   sections sans point (── nom ──), le nombre de ✅, et les points ⚠️ / ❌ avec
   leur geste (ligne « ✅    → … » qui suit). */
function _recapLireDiag_(lignes) {
  const chap = [], points = [];
  let c = null, sec = null, dernier = null;
  (lignes || []).forEach(function (l) {
    l = String(l);
    if (/^══/.test(l)) {
      c = { titre: l.replace(/^══\s*\d+\s*·\s*/, '').replace(/\s*══\s*$/, '').replace(/\bMARs\b/g, 'MAR'), ok: 0, sections: [], points: [] };
      chap.push(c); sec = null; dernier = null; return;
    }
    if (/^────/.test(l)) { c = null; sec = null; return; }
    if (!c) return;                                   // résumé final, chrono : hors chapitres
    if (/^── /.test(l)) {
      sec = { nom: l.slice(3).replace(/─+\s*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim(), pb: false };
      c.sections.push(sec); dernier = null; return;
    }
    const geste = l.match(/^✅\s+→\s*(.*)$/);
    if (geste) { if (dernier) dernier.geste = (dernier.geste ? dernier.geste + ' ' : '') + geste[1].replace(/^LE GESTE\s*:\s*/, ''); return; }
    const m = l.match(/^(✅|⚠️|❌)\s*(.*)$/);
    if (!m) return;
    if (m[1] === '✅') { c.ok++; dernier = null; return; }
    dernier = { niv: m[1] === '❌' ? 'err' : 'warn', texte: m[2], geste: '' };
    c.points.push(dernier); points.push(dernier);
    if (sec) sec.pb = true;
  });
  return { chapitres: chap, points: points };
}

function _recapSujet_(d, R) {
  const s = 'Semaine du ' + _recapJour_(R.debut);
  if (d.nbErr) return '❌ ' + s + ' — ' + _recapPl_(d.nbErr, 'problème') + ' à traiter — Planning-Med';
  if (d.nbWarn) return '⚠️ ' + s + ' — tout fonctionne, ' + _recapPl_(d.nbWarn, 'point') + ' à surveiller — Planning-Med';
  return '✅ ' + s + ' — tout fonctionne — Planning-Med';
}

/* Version texte (messageries sans mise en forme) : mêmes chiffres, sans la semaine d'avant. */
function _recapTexte_(d, R) {
  const L = ['══════ LA SEMAINE DU ' + _recapJour_(R.debut) + ' AU ' + _recapJour_(R.veille) + ' ══════', ''];
  const A = R.cur;
  L.push('── Activité des MAR (totaux) ──');
  if (A.ech) {
    L.push('Échanges et dons : ' + ((A.ech.don + A.ech.echange) ? _recapListe_([[A.ech.don, 'don'], [A.ech.echange, 'échange']]) + ' proposé(s)' : 'aucun proposé'));
    const s = _recapListe_([[A.ech.acceptee, 'accepté'], [A.ech.refusee, 'refusé'], [A.ech.expiree, 'expiré'], [A.ech.annulee, 'annulé'], [A.ech.impossible, 'devenu impossible', 'devenus impossibles'], [A.ech.sansobjet, 'sans objet', 'sans objet']]);
    if (s) L.push('  Suites : ' + s);
    L.push('  En attente aujourd\'hui : ' + A.ech.attente + (A.ech.attente ? ' (la plus ancienne depuis ' + A.ech.plusAncienJ + ' j)' : ''));
    L.push('Bourse aux gardes : ' + ((A.bourse.garde + A.bourse.h18) ? _recapPl_(A.bourse.garde + A.bourse.h18, 'offre déposée', 'offres déposées') : 'aucune offre déposée')
      + (A.bourse.prises ? ' · ' + _recapPl_(A.bourse.prises, 'prise') : '') + ' · ' + A.bourse.vitrine + ' en vitrine');
  } else L.push('Échanges et dons : illisible (' + A.erreurs.ech + ')');
  if (A.vac) {
    L.push('Vacances : ' + (_recapListe_([[A.vac.pose, 'jour posé', 'jours posés'], [A.vac.demi, 'demi-journée posée', 'demi-journées posées'], [A.vac.retire, 'jour retiré', 'jours retirés']]) || 'rien de posé ni de retiré'));
    L.push('Temps partiel : ' + (_recapListe_([[A.tp.pose, 'jour posé', 'jours posés'], [A.tp.demande, 'demandé au comité', 'demandés au comité'], [A.tp.valide, 'validé'], [A.tp.refuse, 'refusé'], [A.tp.retire, 'retiré']]) || 'aucun mouvement'));
    L.push('Indispos : ' + (A.ind.n ? _recapPl_(A.ind.n, 'enregistrement') + ' par ' + A.ind.mars + ' MAR' : 'aucun enregistrement'));
    const au = _recapListe_([[A.auto.rPose, 'récupération posée', 'récupérations posées'], [A.auto.rDeplace, 'récupération déplacée', 'récupérations déplacées'], [A.auto.rRetire, 'récupération retirée', 'récupérations retirées'], [A.auto.jtpRouvert, 'jour de TP rouvert', 'jours de TP rouverts']]);
    if (au) L.push('Automatique : ' + au);
    const co = _recapListe_([[A.comite.modif, 'modification du planning', 'modifications du planning'], [A.comite.jtpFerme, 'jour fermé au TP', 'jours fermés au TP'], [A.comite.jtpRouvert, 'jour rouvert au TP', 'jours rouverts au TP']]);
    if (co) L.push('Comité : ' + co);
  } else L.push('Vacances, TP, indispos : illisible (' + A.erreurs.traces + ')');
  if (A.cnx) L.push('Connexions : ' + A.cnx.mars + (A.cnx.actifs ? '/' + A.cnx.actifs : '') + ' MAR venus, ' + _recapPl_(A.cnx.n, 'connexion')
    + (A.cnx.actifs ? ' · ' + A.cnx.absents15 + ' sans connexion depuis 15 jours' : ''));
  else L.push('Connexions : illisible (' + A.erreurs.cnx + ')');
  L.push('', '── Nouveautés du site ──');
  if (R.site.erreur) L.push('Liste des versions illisible (' + R.site.erreur + ').');
  else if (!R.site.versions.length) L.push('Aucune nouvelle version cette semaine.');
  R.site.versions.forEach(function (x) { L.push('  • v' + x.v + (x.t ? ' — ' + x.t : '')); });
  if (R.site.autres) L.push('  + ' + _recapPl_(R.site.autres, 'correction ou réglage interne', 'corrections et réglages internes'));
  return L.concat(['', '── Diagnostic complet ──'], d.results || []);
}

/* ── Le mail mis en page (maquette validée le 30/11/2026) ── */
function _recapHtml_(d, R) {
  const e = _recapEsc_, A = R.cur, P = R.prev;
  const ORANGE = '#b45309';
  const titreSec = function (t) { return '<div style="font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#64748b;margin:0 0 10px;">' + e(t) + '</div>'; };
  const cmp = function (a, b, lib) {
    if (a === undefined || b === undefined) return '';
    return 'semaine d\'avant : ' + lib(b) + ' ' + (a > b ? '▲' : a < b ? '▼' : '=');
  };
  const tuile = function (titre, gros, unite, lignes, avant) {
    return '<div style="background:#f1f5f9;border-radius:10px;padding:12px;">'
      + '<div style="font-size:13px;color:#475569;">' + e(titre) + '</div>'
      + '<div style="font-size:28px;font-weight:700;line-height:1.2;">' + gros + ' <span style="font-size:14px;font-weight:500;color:#475569;">' + e(unite) + '</span></div>'
      + '<div style="font-size:13px;color:#334155;line-height:1.5;">' + lignes.filter(String).join('<br>') + '</div>'
      + (avant ? '<div style="font-size:12px;color:#94a3b8;margin-top:6px;border-top:1px solid #e2e8f0;padding-top:5px;">' + e(avant) + '</div>' : '')
      + '</div>';
  };
  const illisible = function (titre, msg) { return tuile(titre, '—', '', ['Lecture impossible : ' + e(msg)], ''); };
  const orange = function (t) { return '<b style="color:' + ORANGE + ';">' + e(t) + '</b>'; };

  // ── en-tête : l'état général
  const pastille = d.nbErr ? ['#fee2e2', '#991b1b', '✕ ' + _recapPl_(d.nbErr, 'problème') + ' à traiter']
    : d.nbWarn ? ['#fef3c7', '#92400e', '✓ Tout fonctionne · ' + _recapPl_(d.nbWarn, 'point') + ' à surveiller']
    : ['#dcfce7', '#166534', '✓ Tout fonctionne'];
  const titre = 'Semaine du ' + R.debut.getDate() + (R.debut.getMonth() !== R.veille.getMonth() ? ' ' + _RECAP_MOIS_[R.debut.getMonth()] : '')
    + ' au ' + R.veille.getDate() + ' ' + _RECAP_MOIS_[R.veille.getMonth()];
  let h = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#eef1f6;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f6;"><tr><td align="center" style="padding:16px 8px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a;">'
    + '<tr><td style="background:#0f1e3d;border-radius:14px 14px 0 0;padding:22px 22px 18px;">'
    + '<div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#93a4c7;">Planning-Med · mail du lundi</div>'
    + '<div style="font-size:22px;font-weight:700;color:#fff;margin-top:4px;">' + e(titre) + '</div>'
    + '<div style="margin-top:14px;display:inline-block;background:' + pastille[0] + ';color:' + pastille[1] + ';font-size:14px;font-weight:600;padding:7px 12px;border-radius:999px;">' + e(pastille[2]) + '</div>'
    + '</td></tr><tr><td style="background:#fff;padding:20px 22px 6px;border-radius:0 0 14px 14px;">';

  // ── à traiter / à surveiller
  const diag = _recapLireDiag_(d.results);
  const pts = diag.points.filter(function (p) { return p.niv === 'err'; }).concat(diag.points.filter(function (p) { return p.niv === 'warn'; }));
  if (pts.length) {
    h += titreSec(d.nbErr ? 'À traiter' : 'À surveiller');
    pts.forEach(function (p) {
      const rouge = p.niv === 'err';
      h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;"><tr>'
        + '<td style="border-left:4px solid ' + (rouge ? '#dc2626' : '#f59e0b') + ';background:' + (rouge ? '#fef2f2' : '#fffbeb') + ';border-radius:8px;padding:10px 12px;font-size:14px;line-height:1.45;">'
        + e(p.texte)
        + (p.geste ? '<div style="font-size:13px;color:' + (rouge ? '#991b1b' : '#92400e') + ';margin-top:4px;">→ ' + e(p.geste) + '</div>' : '')
        + '</td></tr></table>';
    });
    h += '<div style="height:14px;"></div>';
  }

  // ── l'activité des MAR
  h += titreSec('L\'activité des MAR');
  const T = [];
  if (A.ech) {
    const suites = _recapListe_([[A.ech.acceptee, 'accepté'], [A.ech.refusee, 'refusé'], [A.ech.expiree, 'expiré'], [A.ech.annulee, 'annulé'],
                                 [A.ech.impossible, 'devenu impossible', 'devenus impossibles'], [A.ech.sansobjet, 'sans objet', 'sans objet']]);
    T.push(tuile('Échanges et dons', A.ech.don + A.ech.echange, (A.ech.don + A.ech.echange) > 1 ? 'proposés' : 'proposé', [
      e(_recapListe_([[A.ech.don, 'don'], [A.ech.echange, 'échange']]) || 'Aucune proposition'),
      suites ? 'Suites : ' + e(suites) : '',
      A.ech.attente ? orange(A.ech.attente + ' en attente') + ', la plus ancienne depuis ' + A.ech.plusAncienJ + ' j' : 'Aucune demande en attente'
    ], P.ech ? cmp(A.ech.don + A.ech.echange, P.ech.don + P.ech.echange, function (x) { return _recapPl_(x, 'proposé'); }) : ''));
    const dep = A.bourse.garde + A.bourse.h18;
    T.push(tuile('Bourse aux gardes', dep, dep > 1 ? 'offres déposées' : 'offre déposée', [
      dep ? e([A.bourse.garde ? 'Gardes : ' + A.bourse.garde : '', A.bourse.h18 ? '18 h : ' + A.bourse.h18 : ''].filter(String).join(' · ')) : 'Aucune nouvelle offre',
      e(_recapPl_(A.bourse.prises, 'prise') + ' · ' + _recapPl_(A.bourse.retirees, 'retirée')),
      A.bourse.vitrine + ' en vitrine aujourd\'hui'
    ], P.bourse ? cmp(dep, P.bourse.garde + P.bourse.h18, function (x) { return _recapPl_(x, 'déposée'); }) : ''));
  } else { T.push(illisible('Échanges et dons', A.erreurs.ech)); T.push(illisible('Bourse aux gardes', A.erreurs.ech)); }
  if (A.vac) {
    T.push(tuile('Vacances', A.vac.pose, A.vac.pose > 1 ? 'jours posés' : 'jour posé', [
      A.vac.demi ? '+ ' + _recapPl_(A.vac.demi, 'demi-journée') : '',
      _recapPl_(A.vac.retire, 'jour retiré', 'jours retirés'),
      A.vac.mars ? 'par ' + A.vac.mars + ' MAR' : ''
    ], P.vac ? cmp(A.vac.pose, P.vac.pose, function (x) { return _recapPl_(x, 'jour'); }) : ''));
    T.push(tuile('Temps partiel', A.tp.pose, A.tp.pose > 1 ? 'jours posés' : 'jour posé', [
      A.tp.demande ? _recapPl_(A.tp.demande, 'demandé au comité', 'demandés au comité') : '',
      e(_recapListe_([[A.tp.valide, 'validé'], [A.tp.refuse, 'refusé'], [A.tp.retire, 'retiré']])),
      A.tp.mars ? 'par ' + A.tp.mars + ' MAR' : ''
    ], P.tp ? cmp(A.tp.pose, P.tp.pose, function (x) { return _recapPl_(x, 'posé'); }) : ''));
    T.push(tuile('Indispos', A.ind.n, A.ind.n > 1 ? 'enregistrements' : 'enregistrement', [A.ind.mars ? 'par ' + A.ind.mars + ' MAR' : ''],
      P.ind ? cmp(A.ind.n, P.ind.n, String) : ''));
  } else { ['Vacances', 'Temps partiel', 'Indispos'].forEach(function (t) { T.push(illisible(t, A.erreurs.traces)); }); }
  if (A.cnx) {
    T.push(tuile('Connexions', A.cnx.mars + (A.cnx.actifs ? '<span style="font-size:18px;color:#64748b;">/' + A.cnx.actifs + '</span>' : ''), 'MAR venus', [
      _recapPl_(A.cnx.n, 'connexion') + (A.cnx.pic ? ' · pic le ' + A.cnx.pic : ''),
      A.cnx.actifs ? (A.cnx.absents15 ? orange(_recapPl_(A.cnx.absents15, 'absent', 'absents') + ' depuis 15 j') : 'Aucun absent depuis 15 j') : ''
    ], P.cnx ? cmp(A.cnx.mars, P.cnx.mars, function (x) { return x + (A.cnx.actifs ? '/' + A.cnx.actifs : '') + ' MAR'; }) : ''));
  } else T.push(illisible('Connexions', A.erreurs.cnx));
  h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
  for (let i = 0; i < T.length; i += 2) {
    h += '<tr><td width="50%" style="padding:0 5px 10px 0;vertical-align:top;">' + T[i] + '</td>'
      + '<td width="50%" style="padding:0 0 10px 5px;vertical-align:top;">' + (T[i + 1] || '') + '</td></tr>';
  }
  h += '</table>';
  if (A.auto) {
    const au = _recapListe_([[A.auto.rPose, 'récupération posée', 'récupérations posées'], [A.auto.rDeplace, 'déplacée', 'déplacées'],
                             [A.auto.rRetire, 'retirée', 'retirées'], [A.auto.jtpRouvert, 'jour de TP rouvert (équipe redevenue suffisante)', 'jours de TP rouverts (équipe redevenue suffisante)']]);
    const co = _recapListe_([[A.comite.modif, 'modification du planning des gardes', 'modifications du planning des gardes'],
                             [A.comite.jtpFerme, 'jour fermé au TP', 'jours fermés au TP'], [A.comite.jtpRouvert, 'jour rouvert au TP', 'jours rouverts au TP']]);
    h += '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:13px;color:#334155;line-height:1.6;margin:2px 0 22px;">'
      + '<b>Automatique</b> : ' + e(au || 'rien') + '<br><b>Comité</b> : ' + e(co || 'aucun geste') + '</div>';
  } else h += '<div style="height:12px;"></div>';

  // ── nouveautés du site
  h += titreSec('Nouveautés du site');
  if (R.site.erreur) h += '<div style="font-size:14px;color:#64748b;margin-bottom:22px;">Liste illisible (' + e(R.site.erreur) + ').</div>';
  else {
    if (!R.site.versions.length) h += '<div style="font-size:14px;color:#334155;margin-bottom:8px;">Aucune nouvelle version cette semaine.</div>';
    else {
      h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.45;">';
      R.site.versions.forEach(function (x) {
        h += '<tr><td width="70" style="vertical-align:top;padding:0 0 8px;"><span style="background:#e0e7ff;color:#3730a3;font-size:12px;font-weight:700;padding:3px 7px;border-radius:6px;white-space:nowrap;">v' + e(x.v) + '</span></td>'
          + '<td style="padding:0 0 8px;">' + e(x.t) + '</td></tr>';
      });
      h += '</table>';
    }
    h += '<div style="font-size:13px;color:#64748b;margin:0 0 22px;">' + (R.site.autres ? '+ ' + e(_recapPl_(R.site.autres, 'correction ou réglage interne', 'corrections et réglages internes')) : '') + '</div>';
  }

  // ── diagnostic résumé
  h += titreSec('Diagnostic');
  diag.chapitres.forEach(function (c, i) {
    const nW = c.points.filter(function (p) { return p.niv === 'warn'; }).length, nE = c.points.length - nW;
    const enOrdre = c.sections.filter(function (s) { return !s.pb; }).map(function (s) { return s.nom; });
    h += '<div style="padding:10px 0;' + (i < diag.chapitres.length - 1 ? 'border-bottom:1px solid #e2e8f0;' : '') + '">'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:14px;font-weight:600;">' + e(c.titre) + '</td>'
      + '<td align="right" style="font-size:14px;color:#166534;font-weight:600;white-space:nowrap;padding-left:8px;">✓ ' + c.ok
      + (nE ? ' <span style="color:#dc2626;">· ✕ ' + nE + '</span>' : '') + (nW ? ' <span style="color:' + ORANGE + ';">· ! ' + nW + '</span>' : '') + '</td></tr></table>'
      + c.points.map(function (p) { return '<div style="font-size:13px;color:' + (p.niv === 'err' ? '#991b1b' : '#92400e') + ';margin-top:4px;">' + (p.niv === 'err' ? '✕ ' : '! ') + e(p.texte) + '</div>'; }).join('')
      + (enOrdre.length ? '<div style="font-size:12px;color:#64748b;line-height:1.5;margin-top:4px;">En ordre : ' + e(enOrdre.join(' · ')) + '</div>' : '')
      + '</div>';
  });
  if (!diag.chapitres.length) h += '<div style="font-size:14px;color:#64748b;">Diagnostic sans chapitres : voir la version texte.</div>';
  h += '<div style="text-align:center;margin:18px 0;"><a href="https://planningmedic.github.io/maintenance.html" style="display:inline-block;background:#0f1e3d;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:10px;">Voir le détail dans Maintenance</a></div>'
    + '</td></tr><tr><td style="padding:12px 8px;text-align:center;font-size:12px;color:#94a3b8;">Envoyé automatiquement chaque lundi vers 2 h · inutile de répondre</td></tr>'
    + '</table></td></tr></table></body></html>';
  return h;
}

// A lancer UNE fois depuis l'editeur Apps Script. Idempotent : les declencheurs
// existants sur diagHebdo sont retires avant d'en reposer un.
function installDiagTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'diagHebdo')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('diagHebdo').timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(2).nearMinute(0).create();
  return 'Declencheur diagHebdo installe : tous les lundis vers 2 h.';
}

/* ── SENTINELLE QUOTIDIENNE (27/08/2026) — le mail qui n'arrive que quand ça compte.
   Sous-ensemble rapide (< 10 s) des sondes de bout en bout, chaque matin :
   site = dépôt, interrupteurs des mails, battements de cœur, relais joignable,
   quota email. AUCUN mail si tout est vert — l'absence de bruit est le contrat.
   Elle pose son propre battement : le rapport hebdo vérifie le surveillant. */
function diagSentinelle() {
  _bat_('diagSentinelle');
  /* (01/12/2026) Le récap PDF des statuts : son déclencheur est reposé s'il manque (17/12 : quotidien, remplace celui du vendredi). */
  try { _recapStatutsAssurerDeclencheur_(); } catch (e) { logAction('recapStatuts — déclencheur non posé : ' + e.message); }
  const R = { OK:1, WARN:2, ERR:3 };
  const lignes = []; let nbErr = 0;
  function check(label, level) {
    if (level === true || level === R.OK) lignes.push('✅ ' + label);
    else if (level === R.WARN) lignes.push('⚠️ ' + label);
    else { lignes.push('❌ ' + label); nbErr++; }
  }
  const info = t => lignes.push('ℹ️ ' + t);
  const t0 = Date.now();
  _sondePagesDeployee_(check, R, info);
  _sondeInterrupteursMails_(check, R, info);
  _batVerifs_(check, R);
  try {
    // (28/08/2026) La santé du Worker se lit sur « / » (il n'a PAS de route /health —
    // URL écrite de mémoire le 27/08, fausse alerte au premier passage réel).
    // Même sonde que le rapport complet : code 200 ET { ok:true } dans la réponse.
    const _base = (typeof MIROIR_URL !== 'undefined') ? MIROIR_URL : 'https://miroir.planningmedic.workers.dev';
    const r = UrlFetchApp.fetch(_base + '/', { muteHttpExceptions: true });
    let o = null; try { o = JSON.parse(r.getContentText()); } catch (e2) {}
    if (r.getResponseCode() === 200 && o && o.ok) check('Relais de lecture en service (' + (o.service || 'version inconnue') + ')', R.OK);
    else {
      check('Relais de lecture EN PANNE (code ' + r.getResponseCode() + ') — les pages se replient sur le serveur lent', R.ERR);
      check('   → LE GESTE : tableau de bord Cloudflare → worker miroir → vérifier le déploiement et les journaux.', R.OK);
    }
  } catch (e) { check('Relais de lecture injoignable : ' + e.message, R.WARN); }
  try {
    const q = MailApp.getRemainingDailyQuota();
    check('Quota email : ' + q + ' restants', q > 10 ? R.OK : R.WARN);
  } catch (e) {}
  /* (12/11/2026 — décision du responsable) LES DONNÉES AUSSI, CHAQUE MATIN. La
     sentinelle ne regardait que la mécanique ; le planning n'était contrôlé que le
     lundi. Pour chaque année suivie (l'active et la suivante si elle est générée),
     sur les jours À VENIR seulement : une garde réa par jour, repos présents, pas de
     gardes consécutives ; et les récupérations de samedi. Un jour sans garde ou une
     récupération manquante est un ❌ : le mail part. Le contrat ne change pas —
     tout va bien, pas de mail. */
  try {
    _diagAnneesSuivies_().forEach(function (y) {
      lignes.push('── Planning ' + y + ' (jours à venir) ──');
      _diagIntegriteGardes_(y, check, info, R, null, true);
      _diagRecups_(y, check, info, R, R.ERR, false);
      _diagCodesEtLignes_(y, check, info, R, R.ERR);
    });
  } catch (e) { check('Contrôle des données impossible : ' + e.message, R.WARN); }
  logAction('diagSentinelle — ' + (nbErr ? nbErr + ' ERREUR(S)' : 'RAS') + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  if (!nbErr) return;                                  // silence : le contrat
  let dest = '';
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG');
    const data = sh ? sh.getDataRange().getValues() : [];
    for (let r = 1; r < data.length; r++)
      if (String(data[r][0]).trim() === 'DIAG_EMAIL') { dest = String(data[r][1]).trim(); break; }
  } catch (e) {}
  if (!dest) return;
  try {
    MailApp.sendEmail(dest, '❌ SENTINELLE — ' + nbErr + ' problème(s) — Planning-Med',
      lignes.map(function (l) { return l.replace(/^✅ +(?=→ LE GESTE)/, ''); }).join('\n') + '\n\nLes jours où tout va bien, ce mail n\'existe pas.');
  } catch (e) { logAction('diagSentinelle — envoi impossible : ' + e.message); }
}

function installerSentinelle() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'diagSentinelle') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('diagSentinelle').timeBased().everyDays(1).atHour(6).create();
  logAction('Sentinelle quotidienne installée (6 h)');
}

/* (2026-08-05.9) Corps de l'action setDailyStatus, EXTRAIT VERBATIM du
   routage (transformation mecanique verifiee : 4 _error → throw, reponse
   → objet). Une seule source pour le routage ET l'applicateur du journal
   (journal.gs) — meme principe que dispo_jour. */
/* (2026-08-05.13) Paliers d'alerte du jeton GitHub, isolés pour être — récit : docs/JOURNAL-Planning-Med.md §83 */
function _diagNiveauToken_(jours) {
  const j = Number(jours);
  if (!isFinite(j)) return { niveau: 'INFO', message: 'Token GitHub : date d\'expiration illisible' };
  if (j < 0)   return { niveau: 'ERR',  message: `Token GitHub EXPIRÉ depuis ${Math.abs(j)} j — PUBLICATION IMPOSSIBLE : les MAR ne voient plus les mises à jour. Renouveler immédiatement.` };
  if (j <= 10) return { niveau: 'ERR',  message: `Token GitHub expire dans ${j} j — À RENOUVELER MAINTENANT : passé cette date, plus aucune publication ne partira.` };
  if (j <= 30) return { niveau: 'WARN', message: `Token GitHub expire dans ${j} j — prévoir son renouvellement (sans lui, la publication s'arrête).` };
  return { niveau: 'INFO', message: `Token GitHub valide, expire dans ${j} j` };
}

/* ═══ ACTIONS DU ROUTEUR (15/09/2026, chantier 9 — étape 2) ═══
   Chaque bloc « if (action === …) » de _routeRequete_ est devenu une fonction
   _act_<nom>(R), corps mot pour mot, R = { e, payload, action, code, user }.
   Le contrôle de rôle reste dans le corps, là où il était ; la table ACTIONS
   (Indispos.gs) le déclare aussi, et le banc vérifie que les deux disent la
   même chose. */

/* ── action "diagComplet" ── */
function _act_diagComplet(R) {
  const { e, payload, action, code, user } = R;
  if (!_droitMaintenance_(user)) return _deny();   // (01/11/2026) page Maintenance seulement (equipe.gs)
  const _d = diagnosticComplet();
  return ContentService.createTextOutput(JSON.stringify({ success:true, ok:_d.ok, results:_d.results }))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ══ RÉCAP PDF DES STATUTS DES MAR, CHAQUE JOUR OUVRÉ (01/12/2026, quotidien depuis le 17/12) ══
   (17/12/2026) Demande du responsable : le planning bouge souvent, le vendredi
   ne suffit plus. Le PDF part chaque jour ouvré (lundi → vendredi, hors fériés)
   vers 7 h, toujours seulement si le planning a changé depuis le dernier envoi.
   Le nom du fichier et l'objet du mail portent la date de mise à jour.
   Demande du responsable : le PDF « Statuts des MAR » (janvier N → janvier N+1,
   un mois par page, sur le modèle du planning papier du service) lui arrive par
   mail chaque vendredi vers 10 h, pour le déposer dans le dossier partagé du
   réseau de l'hôpital — et RIEN n'arrive si le planning n'a pas bougé depuis le
   dernier envoi.
   - Destinataires : CONFIG ▸ RECAP_STATUTS_EMAILS (jamais dans le dépôt).
   - Données : GARDES_{N} (fait foi), GARDES_{N-1} pour les jours de janvier
     d'avant le premier lundi, GARDES_{N+1} si générée, sinon les vacances déjà
     posées dans JANVIER_SUIVANT. Affichage = celui du planning publié
     (generatePlanningFromGardes) : jour fixe de temps partiel → TP (même s'il
     porte V/VM/VA), semaine off du rythme 2/2 → A, hors contrat → rien.
   - Présents : _tpMondePresence_ tel quel — le compte de la heatmap des
     Contrôles et de la pose des TP. Couleurs : seuilsPresence_ (onglet SEUILS).
   - « Pas de modif » : empreinte SHA-256 de tout ce que montre le PDF, gardée
     dans les propriétés du script (RECAP_STATUTS_EMPREINTE), posée seulement
     APRÈS un envoi réussi. Une année active qui change change l'empreinte.
   - PDF : classeur Google temporaire (une feuille par page) exporté en A4
     paysage, puis supprimé définitivement, même en cas d'échec. Autorisations
     déjà accordées : spreadsheets, drive, script.external_request, send_mail.
   - Déclencheur : posé par la sentinelle du matin s'il manque
     (_recapStatutsAssurerDeclencheur_) — rien à lancer à la main. */
const RECAP_STATUTS_CLE_DEST = 'RECAP_STATUTS_EMAILS';
const RECAP_STATUTS_CLE_EMPREINTE = 'RECAP_STATUTS_EMPREINTE';
const RECAP_STATUTS_FN = 'recapStatutsQuotidien';
const RECAP_STATUTS_FN_ANCIEN = 'recapStatutsHebdo';   // déclencheur du vendredi, retiré par la sentinelle
const RECAP_STATUTS_HEURE = 7;

function _rsIso_(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function _rsDate_(ds) { return new Date(ds + 'T12:00:00'); }

function _rsLireGardes_(ss, y) {
  const sh = ss.getSheetByName('GARDES_' + y);
  if (!sh) return null;
  const d = sh.getDataRange().getValues();
  if (d.length < 4) return null;
  const d2c = buildDateToCol(d, y), c2d = {};
  Object.keys(d2c).forEach(function (ds) { c2d[d2c[ds]] = ds; });
  const ids = [], codes = {};
  for (let r = 3; r < d.length; r++) {
    const id = String(d[r][0] == null ? '' : d[r][0]).trim();
    if (!id) continue;
    ids.push(id); codes[id] = {};
    for (let c = 1; c < d[r].length; c++) {
      const ds = c2d[c]; if (!ds) continue;
      const v = String(d[r][c] == null ? '' : d[r][c]).trim().toUpperCase();
      if (v) codes[id][ds] = v;
    }
  }
  const dates = Object.keys(d2c).sort();
  return { ids: ids, codes: codes, premier: dates[0], dernier: dates[dates.length - 1] };
}

/* Les fériés de l'année, nommés. getJoursFeries rend un Set dans l'ordre de sa
   liste : 1/1, 27/1, 1/5, 15/8, 1/11, 19/11, 8/12, 25/12 (reportés au lundi
   s'ils tombent un dimanche, sauf la Sainte-Dévote), lundi de Pâques,
   Ascension, Pentecôte, Fête-Dieu, puis la journée mobile si elle est connue. */
function _rsFeriesNommes_(y) {
  const NOMS = ['Jour de l\'An', 'Sainte-Dévote', '1er mai', 'Assomption', 'Toussaint', 'Fête du Prince',
                'Immaculée Conception', 'Noël', 'Lundi de Pâques', 'Ascension', 'Lundi de Pentecôte', 'Fête-Dieu', 'Journée mobile'];
  const BASE = ['01-01', '01-27', '05-01', '08-15', '11-01', '11-19', '12-08', '12-25'];
  const out = {};
  Array.from(getJoursFeries(y)).forEach(function (ds, i) {
    let nom = NOMS[i] || 'Férié';
    if (i < BASE.length && ds.slice(5) !== BASE[i]) nom += ' (reporté)';
    out[ds] = nom;
  });
  return out;
}

function _recapStatutsModele_(annee) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const G = _rsLireGardes_(ss, annee);
  if (!G) throw new Error('Le planning GARDES_' + annee + ' n\'existe pas.');
  const Gp = _rsLireGardes_(ss, annee - 1), Gn = _rsLireGardes_(ss, annee + 1);
  const FLAGS = getMedecinFlags();
  const med = _medecinsRows_();
  const nom = {}, actif = {};
  for (let r = 1; r < med.length; r++) {
    const id = String(med[r][COL_MED.ID] == null ? '' : med[r][COL_MED.ID]).trim();
    if (!id) continue;
    nom[id] = String(med[r][COL_MED.NOM] || id).trim();
    actif[id] = String(med[r][COL_MED.ACTIF]).trim().toUpperCase() === 'O';
  }
  const feries = Object.assign({}, _rsFeriesNommes_(annee - 1), _rsFeriesNommes_(annee), _rsFeriesNommes_(annee + 1));
  /* Janvier N+1 quand N+1 n'est pas générée : les vacances déjà posées (JANVIER_SUIVANT). */
  const attente = {};
  if (!Gn) {
    const sj = ss.getSheetByName('JANVIER_SUIVANT');
    const dj = sj ? sj.getDataRange().getValues() : [];
    for (let r = 1; r < dj.length; r++) {
      const id = String(dj[r][0] == null ? '' : dj[r][0]).trim();
      const v = dj[r][1], ds = v instanceof Date ? _rsIso_(v) : String(v || '').slice(0, 10);
      const code = String(dj[r][2] == null ? '' : dj[r][2]).trim().toUpperCase();
      if (id && code && ds.slice(0, 7) === (annee + 1) + '-01') (attente[id] = attente[id] || {})[ds] = code;
    }
  }
  const debut = annee + '-01-01', fin = (annee + 1) + '-01-31';
  /* Quel planning porte une date (null = pas encore généré). */
  const porteur = function (ds) {
    if (ds < G.premier) return (Gp && ds <= Gp.dernier) ? { y: annee - 1, g: Gp } : null;
    if (ds <= G.dernier) return { y: annee, g: G };
    return (Gn && ds >= Gn.premier) ? { y: annee + 1, g: Gn } : null;
  };
  const jours = [];
  for (let d = _rsDate_(debut); _rsIso_(d) <= fin; d.setDate(d.getDate() + 1)) {
    const ds = _rsIso_(d), dow = d.getDay();
    const ferie = feries[ds] || '';
    jours.push({ ds: ds, dow: dow, ferie: ferie, ouvre: dow !== 0 && dow !== 6 && !ferie, genere: !!porteur(ds), p: null, total: null });
  }
  const horsContrat = function (id, ds) {
    const dd = FLAGS.dateDebut[id], df = FLAGS.dateFin[id];
    return !!((dd && ds < dd) || (df && ds >= df));
  };
  const tpFixe = function (id, j) { const s = FLAGS.tpJoursFixes[id]; return !!(s && s.has(j.dow)); };
  const off = function (id, ds) { try { return estSemaineOff(id, ds); } catch (e) { return false; } };
  const brut = function (id, j) {
    const p = porteur(j.ds);
    if (p) return (p.g.codes[id] || {})[j.ds] || '';
    return (attente[id] || {})[j.ds] || '';
  };
  /* Le code affiché : la règle du planning publié (generatePlanningFromGardes). */
  const affiche = function (id, j) {
    if (horsContrat(id, j.ds)) return 'HC';
    let c = brut(id, j);
    if (j.ouvre) {
      if (!c && off(id, j.ds)) c = 'A';
      if ((!c || c === 'V' || c === 'VM' || c === 'VA') && tpFixe(id, j)) c = 'TP';
    }
    return c;
  };
  const lignes = G.ids.filter(function (id) { return actif[id] !== false; }).map(function (id) {
    return { id: id, nom: nom[id] || id, horsEffectif: !!(FLAGS.horsEffectif && FLAGS.horsEffectif.has(id)),
             codes: jours.map(function (j) { return affiche(id, j); }) };
  }).filter(function (l) { return l.codes.some(function (c) { return c !== 'HC'; }); });
  /* Les présents : le compte du serveur (heatmap, pose des TP), plus les repos de garde. */
  const mondes = {};
  const monde = function (y) { return mondes[y] || (mondes[y] = _tpMondePresence_(y)); };
  jours.forEach(function (j) {
    if (!j.ouvre) return;
    const p = porteur(j.ds); if (!p) return;
    const M = monde(p.y);
    j.p = M.presents(j.ds);
    let rg = 0;
    M.ids.forEach(function (id) {
      if (((p.g.codes[id] || {})[j.ds] || '') !== 'RG') return;
      if (horsContrat(id, j.ds) || tpFixe(id, j) || off(id, j.ds)) return;
      rg++;
    });
    j.total = j.p + rg;
  });
  return { annee: annee, jours: jours, lignes: lignes, seuils: seuilsPresence_(), suivanteGeneree: !!Gn };
}

function _recapStatutsEmpreinte_(m) {
  const s = JSON.stringify({ a: m.annee, s: m.seuils,
    l: m.lignes.map(function (l) { return [l.id, l.nom, l.horsEffectif ? 1 : 0, l.codes.join(',')]; }),
    j: m.jours.map(function (j) { return [j.ferie, j.p, j.total]; }) });
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* Comptes de l'année civile N, par ligne — la page récapitulative. */
function _recapStatutsComptes_(m) {
  const debut = m.annee + '-01-01', fin = m.annee + '-12-31';
  return m.lignes.map(function (l) {
    const c = { V: 0, TP: 0, F: 0, R: 0, CL: 0, A: 0, G: 0, G2: 0, WE: 0, H: 0 };
    m.jours.forEach(function (j, i) {
      if (j.ds < debut || j.ds > fin) return;
      const x = l.codes[i];
      if (x === 'V') c.V += 1;
      else if (x === 'VM' || x === 'VA') c.V += 0.5;
      else if (x === 'TP' || x === 'F' || x === 'R' || x === 'A') c[x] += 1;
      else if (x === 'CL') { if (j.ouvre) c.CL += 1; }
      else if (x === 'G' || x === 'G2') { c[x] += 1; if (!j.ouvre) c.WE += 1; }
      else if (x === '18') c.H += 1;
    });
    return { id: l.id, nom: l.nom, horsEffectif: l.horsEffectif, c: c };
  });
}

/* ── LA MISE EN PAGE, sans Google : une liste de feuilles décrites cellule par
   cellule (valeur, fond, encre, gras, taille, alignement), largeurs, hauteurs,
   fusions et bordures. _rsAppliquer_ la recopie telle quelle. ── */
const RS_STYLES = {
  G: ['G', '#1D6FB8', '#FFFFFF'], G2: ['G', '#BE123C', '#FFFFFF'], RG: ['RG', '#EEF2F6', '#475569'],
  '18': ['18', '#C2560C', '#FFFFFF'], V: ['V', '#DBEAFE', '#1D4ED8'], VM: ['½', '#DBEAFE', '#1D4ED8'],
  VA: ['½', '#DBEAFE', '#1D4ED8'], TP: ['TP', '#F3E8FF', '#6D28D9'], F: ['F', '#FEF9C3', '#854D0E'],
  R: ['R', '#DCFCE7', '#166534'], CL: ['CL', '#CBD5E1', '#334155'], A: ['A', '#F8FAFC', '#94A3B8']
};
const RS_NIVEAUX = { ok: ['#DCFCE7', '#166534'], mini: ['#FEF3C7', '#92400E'], bas: ['#DC2626', '#FFFFFF'] };
const RS_WE = '#F1F4F8', RS_FERIE = '#E2E7EE', RS_ENCRE = '#0F172A', RS_GRIS = '#64748B';
const RS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const RS_JL = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

function _rsNiveau_(m, x) { return x >= m.seuils.confort ? 'ok' : (x >= m.seuils.alerte ? 'mini' : 'bas'); }
function _rsCap_(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function _rsNom_(s) { return String(s).toLowerCase().replace(/(^|[\s-])(\S)/g, function (a, b, c) { return b + c.toUpperCase(); }); }

function _rsFeuille_(nom, nc) {
  return { nom: nom, nc: nc, lignes: [], hauteurs: [], largeurs: [], fusions: [], bordures: [] };
}
function _rsLigne_(f, h) { const l = new Array(f.nc).fill(null); f.lignes.push(l); f.hauteurs.push(h); return l; }
function _rsC_(v, o) { return Object.assign({ v: v == null ? '' : String(v) }, o || {}); }

function _rsLegende_(f, m) {
  const items = [['G', 'Garde réa'], ['G2', 'Garde Mater/Bloc'], ['RG', 'Repos de garde'], ['18', 'Poste jusqu\'à 18 h'],
    ['V', 'Vacances'], ['VM', '½ journée de vacances'], ['TP', 'Temps partiel'], ['F', 'Formation'],
    ['R', 'Récup de samedi'], ['CL', 'Congé long'], ['A', 'Absent, garde possible']];
  const s = m.seuils;
  const niv = [['ok', s.confort, s.confort + ' ou plus'], ['mini', s.alerte, s.alerte + ' à ' + (s.confort - 1)],
               ['bas', s.alerte - 1, (s.alerte - 1) + ' ou moins : tendu']];
  const par = Math.floor((f.nc - 1) / 5);       // un repère = 1 case + 4 cases de texte
  const poser = function (l, k, code, bg, fg, txt) {
    const c0 = 1 + k * 5;
    l[c0] = _rsC_(code, { bg: bg, fg: fg, b: true, s: 7, h: 'center' });
    l[c0 + 1] = _rsC_(txt, { fg: '#475569', s: 7 });
    f.fusions.push([f.lignes.length - 1, c0 + 1, 1, 4]);
  };
  let l = null, k = 0;
  items.forEach(function (it) {
    if (!l || k >= par) { l = _rsLigne_(f, 15); k = 0; }
    const st = RS_STYLES[it[0]]; poser(l, k++, st[0], st[1], st[2], it[1]);
  });
  l = _rsLigne_(f, 15); k = 0;
  l[0] = _rsC_('Postables :', { b: true, s: 7, fg: RS_ENCRE, h: 'right' });
  niv.forEach(function (n) { poser(l, k++, String(n[1]), RS_NIVEAUX[n[0]][0], RS_NIVEAUX[n[0]][1], n[2]); });
}

function _rsPageMois_(m, y, mo) {
  const js = m.jours.map(function (j, i) { return { j: j, i: i }; })
    .filter(function (x) { return Number(x.j.ds.slice(0, 4)) === y && Number(x.j.ds.slice(5, 7)) === mo + 1; });
  const f = _rsFeuille_(_rsCap_(RS_MOIS[mo]) + ' ' + y, 32);
  f.largeurs = [150].concat(new Array(31).fill(26));
  const fond = function (j) { return j.ferie ? RS_FERIE : (j.dow === 0 || j.dow === 6 ? RS_WE : null); };
  const tendus = js.filter(function (x) { return x.j.p != null && x.j.p < m.seuils.alerte; }).length;
  const ouvres = js.filter(function (x) { return x.j.ouvre; }).length;
  const fer = js.filter(function (x) { return x.j.ferie; }).map(function (x) { return Number(x.j.ds.slice(8)) + ' ' + x.j.ferie; });
  let l = _rsLigne_(f, 14);
  l[0] = _rsC_('STATUTS DES MAR', { s: 7, b: true, fg: RS_GRIS });
  l = _rsLigne_(f, 30);
  l[0] = _rsC_(_rsCap_(RS_MOIS[mo]) + ' ' + y, { s: 20, b: true, fg: RS_ENCRE }); f.fusions.push([f.lignes.length - 1, 0, 1, 8]);
  const kpi = ouvres + ' jours ouvrés'
    + (js.some(function (x) { return x.j.p != null; }) ? '   ·   ' + tendus + ' jour' + (tendus > 1 ? 's' : '') + ' tendu' + (tendus > 1 ? 's' : '') : '')
    + (fer.length ? '   ·   Férié' + (fer.length > 1 ? 's' : '') + ' : ' + fer.join(', ') : '');
  l[9] = _rsC_(kpi, { s: 8, fg: '#334155', h: 'right' }); f.fusions.push([f.lignes.length - 1, 9, 1, 23]);
  if (js.some(function (x) { return !x.j.genere; })) {
    l = _rsLigne_(f, 18);
    l[0] = _rsC_('Les gardes ' + (m.annee + 1) + ' ne sont pas encore générées : seuls les jours déjà planifiés et les vacances déjà posées figurent sur cette page.',
                 { s: 8, fg: '#9A3412', bg: '#FFF7ED' });
    f.fusions.push([f.lignes.length - 1, 0, 1, 32]);
  }
  _rsLigne_(f, 6);
  const l1 = _rsLigne_(f, 12), l2 = _rsLigne_(f, 16);
  js.forEach(function (x, k) {
    const bg = fond(x.j);
    l1[k + 1] = _rsC_(RS_JL[x.j.dow], { s: 6, fg: x.j.ferie ? '#334155' : '#94A3B8', b: !!x.j.ferie, h: 'center', bg: bg });
    l2[k + 1] = _rsC_(Number(x.j.ds.slice(8)), { s: 8, b: true, fg: bg ? '#94A3B8' : RS_ENCRE, h: 'center', bg: bg });
  });
  const premiere = f.lignes.length;
  const ligneMar = function (ln, gris) {
    const r = _rsLigne_(f, 17);
    r[0] = _rsC_(_rsNom_(ln.nom), { s: 8, b: !gris, fg: gris ? RS_GRIS : '#1E293B' });
    js.forEach(function (x, k) {
      const c = ln.codes[x.i], st = RS_STYLES[c];
      if (c === 'HC' || !c) r[k + 1] = _rsC_('', { bg: fond(x.j) });
      else if (st) r[k + 1] = _rsC_(st[0], { bg: st[1], fg: st[2], b: true, s: 7, h: 'center' });
      else r[k + 1] = _rsC_(c, { fg: '#334155', b: true, s: 7, h: 'center', bg: fond(x.j) });
    });
  };
  const visibles = function (ln) { return js.some(function (x) { return ln.codes[x.i] !== 'HC'; }); };
  m.lignes.filter(function (ln) { return !ln.horsEffectif && visibles(ln); }).forEach(function (ln) { ligneMar(ln, false); });
  const t1 = _rsLigne_(f, 16), t2 = _rsLigne_(f, 18);
  t1[0] = _rsC_('Présents (repos de garde compris)', { s: 7, b: true, fg: RS_ENCRE });
  t2[0] = _rsC_('Postables (sans repos de garde)', { s: 7, b: true, fg: RS_ENCRE });
  js.forEach(function (x, k) {
    const bg = fond(x.j);
    if (x.j.p == null) { t1[k + 1] = _rsC_('', { bg: bg }); t2[k + 1] = _rsC_('', { bg: bg }); return; }
    const n = RS_NIVEAUX[_rsNiveau_(m, x.j.p)];
    t1[k + 1] = _rsC_(x.j.total, { s: 7, fg: '#475569', h: 'center' });
    t2[k + 1] = _rsC_(x.j.p, { s: 8, b: true, bg: n[0], fg: n[1], h: 'center' });
  });
  f.bordures.push([premiere, 1, f.lignes.length - premiere, 31, '#FFFFFF']);
  f.bordures.push([f.lignes.length - 2, 0, 1, 32, null, 'top']);
  const hors = m.lignes.filter(function (ln) { return ln.horsEffectif && visibles(ln); });
  if (hors.length) {
    _rsLigne_(f, 6);
    l = _rsLigne_(f, 13);
    l[0] = _rsC_('HORS EFFECTIF', { s: 6, b: true, fg: '#94A3B8' });
    const h0 = f.lignes.length;
    hors.forEach(function (ln) { ligneMar(ln, true); });
    f.bordures.push([h0, 1, f.lignes.length - h0, 31, '#FFFFFF']);
  }
  _rsLigne_(f, 10);
  _rsLegende_(f, m);
  return f;
}

function _rsPageAnnee_(m) {
  const f = _rsFeuille_('Année', 56);
  for (let b = 0; b < 7; b++) { for (let k = 0; k < 7; k++) f.largeurs.push(19); f.largeurs.push(b < 6 ? 12 : 4); }
  f.largeurs = f.largeurs.slice(0, 56);
  let l = _rsLigne_(f, 14);
  l[0] = _rsC_('STATUTS DES MAR', { s: 7, b: true, fg: RS_GRIS }); f.fusions.push([0, 0, 1, 20]);
  l = _rsLigne_(f, 36);
  l[0] = _rsC_('Statuts des MAR', { s: 26, b: true, fg: RS_ENCRE }); f.fusions.push([1, 0, 1, 30]);
  l = _rsLigne_(f, 20);
  l[0] = _rsC_('Janvier ' + m.annee + ' → janvier ' + (m.annee + 1), { s: 12, fg: RS_GRIS }); f.fusions.push([2, 0, 1, 30]);
  _rsLigne_(f, 12);
  const parDs = {}; m.jours.forEach(function (j) { parDs[j.ds] = j; });
  const blocs = [];
  for (let k = 0; k < 13; k++) blocs.push([m.annee + Math.floor(k / 12), k % 12]);
  [blocs.slice(0, 7), blocs.slice(7)].forEach(function (bande, bi) {
    const r0 = f.lignes.length;
    _rsLigne_(f, 16); _rsLigne_(f, 12);
    for (let w = 0; w < 6; w++) _rsLigne_(f, 16);
    bande.forEach(function (bm, b) {
      const y = bm[0], mo = bm[1], c0 = b * 8;
      f.lignes[r0][c0] = _rsC_(_rsCap_(RS_MOIS[mo]) + (mo === 0 ? ' ' + y : ''), { s: 8, b: true, fg: RS_ENCRE });
      f.fusions.push([r0, c0, 1, 7]);
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(function (t, k) { f.lignes[r0 + 1][c0 + k] = _rsC_(t, { s: 5, fg: '#94A3B8', h: 'center' }); });
      const premier = new Date(y, mo, 1, 12), nb = new Date(y, mo + 1, 0).getDate();
      const dec = (premier.getDay() + 6) % 7;
      for (let d = 1; d <= nb; d++) {
        const pos = dec + d - 1, row = r0 + 2 + Math.floor(pos / 7), col = c0 + pos % 7;
        const ds = y + '-' + String(mo + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), j = parDs[ds];
        let bg = '#FFFFFF', fg = '#CBD5E1';
        if (j.dow === 0 || j.dow === 6) { bg = RS_WE; fg = '#CBD5E1'; }
        else if (j.ferie) { bg = RS_FERIE; fg = RS_GRIS; }
        else if (j.p != null) { const n = RS_NIVEAUX[_rsNiveau_(m, j.p)]; bg = n[0]; fg = n[1]; }
        f.lignes[row][col] = _rsC_(d, { s: 6, b: true, bg: bg, fg: fg, h: 'center' });
      }
      f.bordures.push([r0 + 2, c0, 6, 7, '#FFFFFF']);
    });
    if (bi === 1) {
      const c0 = 6 * 8, s = m.seuils;
      f.lignes[r0][c0] = _rsC_('Lecture', { s: 8, b: true, fg: RS_ENCRE }); f.fusions.push([r0, c0, 1, 7]);
      [[RS_NIVEAUX.ok, s.confort + ' postables ou plus'], [RS_NIVEAUX.mini, s.alerte + ' à ' + (s.confort - 1) + ' postables'],
       [RS_NIVEAUX.bas, (s.alerte - 1) + ' ou moins : tendu'], [[RS_FERIE, RS_GRIS], 'Férié'], [[RS_WE, '#CBD5E1'], 'Week-end'],
       [['#FFFFFF', '#CBD5E1'], 'Pas encore généré']].forEach(function (it, k) {
        f.lignes[r0 + 2 + k][c0] = _rsC_('8', { s: 6, b: true, bg: it[0][0], fg: it[0][1], h: 'center' });
        f.lignes[r0 + 2 + k][c0 + 1] = _rsC_(it[1], { s: 6, fg: '#475569' }); f.fusions.push([r0 + 2 + k, c0 + 1, 1, 6]);
      });
    }
    _rsLigne_(f, 12);
  });
  const an = m.jours.filter(function (j) { return j.ds.slice(0, 4) === String(m.annee); });
  const nO = an.filter(function (j) { return j.ouvre; }).length;
  const nM = an.filter(function (j) { return j.p != null && j.p >= m.seuils.alerte && j.p < m.seuils.confort; }).length;
  const nT = an.filter(function (j) { return j.p != null && j.p < m.seuils.alerte; }).length;
  _rsLigne_(f, 16);
  l = _rsLigne_(f, 22);
  l[0] = _rsC_(nO + ' jours ouvrés en ' + m.annee + '   ·   ' + nM + ' jours entre ' + m.seuils.alerte + ' et ' + (m.seuils.confort - 1)
               + '   ·   ' + nT + ' jours tendus', { s: 10, b: true, fg: RS_ENCRE });
  f.fusions.push([f.lignes.length - 1, 0, 1, 40]);
  l = _rsLigne_(f, 14);
  l[0] = _rsC_('Postables = MAR présents de jour, repos de garde retirés, MAR hors effectif non comptés (même compte que la heatmap des Contrôles). '
               + 'Planning des gardes à jour au ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy') + ', échanges et dons inclus.', { s: 7, fg: RS_GRIS });
  f.fusions.push([f.lignes.length - 1, 0, 1, 56]);
  return f;
}

function _rsPageRecap_(m) {
  const T = ['Médecin', 'Vacances', 'Temps partiel', 'Formation', 'Récup', 'Congé long (j. ouvrés)', 'Absent (A)',
             'Gardes réa', 'Gardes Mater/Bloc', 'Total gardes', 'dont WE / fériés', '18 h'];
  const f = _rsFeuille_('Récapitulatif ' + m.annee, T.length);
  f.largeurs = [170, 70, 80, 70, 60, 95, 75, 75, 95, 80, 90, 55];
  let l = _rsLigne_(f, 14); l[0] = _rsC_('RÉCAPITULATIF ANNUEL', { s: 7, b: true, fg: RS_GRIS });
  l = _rsLigne_(f, 30); l[0] = _rsC_('Année ' + m.annee, { s: 20, b: true, fg: RS_ENCRE }); f.fusions.push([1, 0, 1, 4]);
  _rsLigne_(f, 8);
  l = _rsLigne_(f, 26);
  T.forEach(function (t, k) { l[k] = _rsC_(t, { s: 7, b: true, fg: '#475569', h: k ? 'center' : 'left', bg: '#F1F5F9', wrap: true }); });
  const fmt = function (x) { return x ? String(x).replace('.', ',') : '–'; };
  const cs = _recapStatutsComptes_(m);
  cs.filter(function (c) { return !c.horsEffectif; }).concat(cs.filter(function (c) { return c.horsEffectif; })).forEach(function (r) {
    const c = r.c, gris = r.horsEffectif;
    l = _rsLigne_(f, 17);
    const vals = [_rsNom_(r.nom), fmt(c.V), fmt(c.TP), fmt(c.F), fmt(c.R), fmt(c.CL), fmt(c.A), fmt(c.G), fmt(c.G2), fmt(c.G + c.G2), fmt(c.WE), fmt(c.H)];
    vals.forEach(function (v, k) {
      l[k] = _rsC_(v, { s: 8, h: k ? 'center' : 'left', b: k === 0 || k === 9, fg: gris ? RS_GRIS : (v === '–' ? '#CBD5E1' : '#1E293B'),
                        bg: (k >= 7 && k <= 10) ? '#F8FAFC' : null });
    });
  });
  f.bordures.push([4, 0, f.lignes.length - 4, T.length, '#E2E8F0', 'lignes']);
  _rsLigne_(f, 8);
  l = _rsLigne_(f, 14);
  l[0] = _rsC_('Du 1er janvier au 31 décembre ' + m.annee + '. Une demi-journée de vacances compte 0,5 ; un jour fixe de temps partiel compte en temps partiel. '
               + '« dont WE / fériés » : gardes un samedi, un dimanche ou un jour férié.', { s: 7, fg: RS_GRIS });
  f.fusions.push([f.lignes.length - 1, 0, 1, T.length]);
  return f;
}

function _recapStatutsFeuilles_(m) {
  const pages = [_rsPageAnnee_(m)];
  for (let mo = 0; mo < 12; mo++) pages.push(_rsPageMois_(m, m.annee, mo));
  pages.push(_rsPageMois_(m, m.annee + 1, 0));
  pages.push(_rsPageRecap_(m));
  return pages;
}

function _rsAppliquer_(sh, f) {
  const nr = f.lignes.length, nc = f.nc;
  if (sh.getMaxColumns() < nc) sh.insertColumnsAfter(sh.getMaxColumns(), nc - sh.getMaxColumns());
  if (sh.getMaxRows() < nr) sh.insertRowsAfter(sh.getMaxRows(), nr - sh.getMaxRows());
  if (sh.getMaxColumns() > nc) sh.deleteColumns(nc + 1, sh.getMaxColumns() - nc);
  if (sh.getMaxRows() > nr) sh.deleteRows(nr + 1, sh.getMaxRows() - nr);
  const V = [], B = [], C = [], W = [], S = [], H = [];
  f.lignes.forEach(function (l) {
    const v = [], b = [], c = [], w = [], s = [], h = [];
    for (let k = 0; k < nc; k++) {
      const x = l[k] || {};
      v.push(x.v || ''); b.push(x.bg || null); c.push(x.fg || '#1E293B');
      w.push(x.b ? 'bold' : 'normal'); s.push(x.s || 8); h.push(x.h || 'left');
    }
    V.push(v); B.push(b); C.push(c); W.push(w); S.push(s); H.push(h);
  });
  const rg = sh.getRange(1, 1, nr, nc);
  rg.setNumberFormat('@').setValues(V).setBackgrounds(B).setFontColors(C).setFontWeights(W).setFontSizes(S)
    .setHorizontalAlignments(H).setVerticalAlignment('middle').setFontFamily('Roboto').setWrap(false);
  f.lignes.forEach(function (l, r) {
    for (let k = 0; k < nc; k++) if (l[k] && l[k].wrap) sh.getRange(r + 1, k + 1).setWrap(true);
  });
  f.largeurs.forEach(function (px, k) { if (k < nc) sh.setColumnWidth(k + 1, px); });
  f.hauteurs.forEach(function (px, r) { sh.setRowHeight(r + 1, px); });
  f.fusions.forEach(function (z) { sh.getRange(z[0] + 1, z[1] + 1, z[2], z[3]).merge(); });
  f.bordures.forEach(function (z) {
    const r = sh.getRange(z[0] + 1, z[1] + 1, z[2], z[3]);
    if (z[5] === 'top') r.setBorder(true, null, null, null, null, null, RS_ENCRE, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    else if (z[5] === 'lignes') r.setBorder(null, null, true, null, null, true, z[4], SpreadsheetApp.BorderStyle.SOLID);
    else r.setBorder(true, true, true, true, true, true, z[4], SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  });
  sh.setHiddenGridlines(true);
}

/* Le PDF : classeur temporaire → export A4 paysage → classeur supprimé (toujours). */
function _recapStatutsPdf_(m) {
  const feuilles = _recapStatutsFeuilles_(m);
  const ss = SpreadsheetApp.create('planning-med-statuts-temporaire');
  const id = ss.getId(), ent = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  try {
    const base = ss.getSheets()[0];
    feuilles.forEach(function (f, i) { _rsAppliquer_(i === 0 ? base.setName(f.nom) : ss.insertSheet(f.nom, i), f); });
    SpreadsheetApp.flush();
    const url = 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=pdf&size=A4&portrait=false&fitw=true'
      + '&gridlines=false&printtitle=false&sheetnames=false&pagenum=UNDEFINED&fzr=false&fzc=false'
      + '&top_margin=0.35&bottom_margin=0.35&left_margin=0.35&right_margin=0.35&horizontal_alignment=CENTER&vertical_alignment=TOP';
    const r = UrlFetchApp.fetch(url, { headers: ent, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('export PDF : HTTP ' + r.getResponseCode());
    return r.getBlob().setName('Statuts MAR ' + m.annee + ' - MAJ du ' + _rsDateFr_(_recapStatutsAujourdhui_(), '-') + '.pdf');
  } finally {
    try { UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id, { method: 'delete', headers: ent, muteHttpExceptions: true }); }
    catch (e) { logAction('recapStatuts — classeur temporaire non supprimé : ' + id); }
  }
}

function _recapStatutsDestinataires_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG');   // lecture directe (leçon du 03/08 : pas de mémoire tampon)
  const data = sh ? sh.getDataRange().getValues() : [];
  for (let r = 1; r < data.length; r++)
    if (String(data[r][0]).trim() === RECAP_STATUTS_CLE_DEST)
      return String(data[r][1] || '').split(/[,;\s]+/).map(function (s) { return s.trim(); }).filter(function (s) { return /@/.test(s); });
  return [];
}

/* Le déclencheur quotidien des jours ouvrés (et l'envoi forcé : recapStatutsEnvoyerMaintenant). */
/* (04/12/2026) Années du PDF, décision du responsable : l'année active, plus
   l'année suivante dès que ses gardes existent (GARDES_N+1). 2026 est hors jeu :
   rien avant RECAP_STATUTS_PREMIERE_ANNEE. Fin 2026 → [2027] ; en 2027 → [2027]
   puis [2027, 2028] quand 2028 est généré. Chaque année a sa propre empreinte :
   seul le PDF d'une année qui a changé part. */
const RECAP_STATUTS_PREMIERE_ANNEE = 2027;
function _recapStatutsAnnees_() {
  const a = getActiveYear(), ss = SpreadsheetApp.getActiveSpreadsheet();
  const l = [a];
  if (ss.getSheetByName('GARDES_' + (a + 1))) l.push(a + 1);
  return l.filter(function (y) { return y >= RECAP_STATUTS_PREMIERE_ANNEE && ss.getSheetByName('GARDES_' + y); });
}

/* (17/12/2026) « Aujourd'hui » en un seul endroit (le banc le fixe). */
function _recapStatutsAujourdhui_() { return new Date(); }
function _rsDateFr_(d, sep) { const p = _rsIso_(d).split('-'); return p[2] + sep + p[1] + sep + p[0]; }
/* Jour ouvré : lundi → vendredi, hors fériés (getJoursFeries). */
function _recapStatutsJourOuvre_(d) {
  const j = d.getDay();
  if (j === 0 || j === 6) return false;
  return !getJoursFeries(d.getFullYear()).has(_rsIso_(d));
}
function recapStatutsQuotidien() {
  const d = _recapStatutsAujourdhui_();
  if (!_recapStatutsJourOuvre_(d)) return { success: true, envoye: false, raison: 'jour non ouvré' };
  return _recapStatutsEnvoyer_(false);
}
/* Ancien nom (déclencheur du vendredi) : s'il tourne encore avant d'être retiré, il fait la même chose. */
function recapStatutsHebdo() { return recapStatutsQuotidien(); }
function recapStatutsEnvoyerMaintenant() { return _recapStatutsEnvoyer_(true); }

function _recapStatutsEnvoyer_(force) {
  const dest = _recapStatutsDestinataires_();
  if (!dest.length) { logAction('recapStatuts — annulé : ' + RECAP_STATUTS_CLE_DEST + ' absent ou vide dans CONFIG'); return { success: false, envoye: false, raison: 'pas de destinataire' }; }
  const annees = _recapStatutsAnnees_();
  if (!annees.length) { logAction('recapStatuts — aucune année à envoyer (avant ' + RECAP_STATUTS_PREMIERE_ANNEE + ')'); return { success: true, envoye: false, raison: 'aucune année' }; }
  const props = PropertiesService.getScriptProperties();
  const aEnvoyer = [];
  annees.forEach(function (annee) {
    const m = _recapStatutsModele_(annee);
    const emp = _recapStatutsEmpreinte_(m), cle = RECAP_STATUTS_CLE_EMPREINTE + '_' + annee;
    if (!force && props.getProperty(cle) === emp) return;
    const nT = m.jours.filter(function (j) { return j.ds.slice(0, 4) === String(annee) && j.p != null && j.p < m.seuils.alerte; }).length;
    aEnvoyer.push({ annee: annee, m: m, emp: emp, cle: cle, nT: nT });
  });
  if (!aEnvoyer.length) {
    logAction('recapStatuts — planning inchangé depuis le dernier envoi (' + annees.join(', ') + ') : pas de mail');
    return { success: true, envoye: false, raison: 'inchangé' };
  }
  const pdfs = aEnvoyer.map(function (x) { return _recapStatutsPdf_(x.m); });
  const seuil = aEnvoyer[0].m.seuils.alerte;
  const per = function (y) { return 'janvier ' + y + ' → janvier ' + (y + 1); };
  const maj = _rsDateFr_(_recapStatutsAujourdhui_(), '/');
  const titre = 'Statuts des MAR — ' + (aEnvoyer.length === 1 ? per(aEnvoyer[0].annee) : aEnvoyer.map(function (x) { return x.annee; }).join(' et ')) + ' — MAJ du ' + maj;
  const phrase = aEnvoyer.length === 1 ? 'voici le PDF des statuts à jour' : 'voici les ' + aEnvoyer.length + ' PDF des statuts à jour';
  const lignesT = aEnvoyer.map(function (x) { return x.nT + ' jour(s) tendu(s) en ' + x.annee; });
  const texte = 'Le planning a changé depuis le dernier envoi : ' + phrase + ' (pièce jointe), à déposer dans le dossier partagé.\n\n'
    + lignesT.join('\n') + ' (moins de ' + seuil + ' MAR postables).\n\n'
    + 'Envoyé automatiquement chaque jour ouvré, seulement pour l\'année dont le planning a bougé depuis le dernier envoi.';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:14px;line-height:1.5">'
    + '<p style="margin:0 0 10px">Le planning a changé depuis le dernier envoi : ' + phrase + ', à déposer dans le dossier partagé.</p>'
    + aEnvoyer.map(function (x) { return '<p style="margin:0 0 6px"><b>' + x.nT + '</b> jour' + (x.nT > 1 ? 's' : '') + ' tendu' + (x.nT > 1 ? 's' : '') + ' en ' + x.annee + '</p>'; }).join('')
    + '<p style="margin:0 0 10px;color:#64748b">(moins de ' + seuil + ' MAR postables)</p>'
    + '<p style="margin:16px 0 0;font-size:12px;color:#94a3b8">Envoyé automatiquement chaque jour ouvré, seulement pour l\'année dont le planning a bougé depuis le dernier envoi · inutile de répondre</p></div>';
  MailApp.sendEmail({ to: dest.join(','), subject: titre, body: texte, htmlBody: html, attachments: pdfs, name: 'Planning-Med' });
  aEnvoyer.forEach(function (x) { props.setProperty(x.cle, x.emp); });   // seulement après un envoi réussi
  logAction('recapStatuts — PDF envoyé (' + aEnvoyer.map(function (x) { return x.annee; }).join(', ') + ' ; ' + dest.length + ' destinataire(s))' + (force ? ' — envoi forcé' : ''));
  return { success: true, envoye: true, annees: aEnvoyer.map(function (x) { return x.annee; }) };
}

/* Posé par la sentinelle du matin s'il manque : tous les jours vers 7 h (la
   fonction ne fait rien le week-end et les fériés). Retire l'ancien déclencheur
   du vendredi (17/12/2026). */
function _recapStatutsAssurerDeclencheur_() {
  const ts = ScriptApp.getProjectTriggers();
  ts.forEach(function (t) {
    if (t.getHandlerFunction() === RECAP_STATUTS_FN_ANCIEN) { ScriptApp.deleteTrigger(t); logAction('recapStatuts — ancien déclencheur du vendredi retiré'); }
  });
  const deja = ts.some(function (t) { return t.getHandlerFunction() === RECAP_STATUTS_FN; });
  if (deja) return false;
  ScriptApp.newTrigger(RECAP_STATUTS_FN).timeBased().everyDays(1).atHour(RECAP_STATUTS_HEURE).nearMinute(0).create();
  logAction('recapStatuts — déclencheur quotidien (' + RECAP_STATUTS_HEURE + ' h, jours ouvrés) installé');
  return true;
}
/* ══ FIN DU RÉCAP PDF DES STATUTS ══ */
