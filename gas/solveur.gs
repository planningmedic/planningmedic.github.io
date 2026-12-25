const GAS_VERSION_SOLVEUR = '2026-12-25.1';   // (25/12/2026) .1 : contrôles faits par le serveur avant de lancer (staff, conflits, parts impossibles ; à confirmer : saisies vides, saisie ouverte) · (27/11/2026) .1 : tout se termine sur la page Maintenance — l'essai à blanc rend le compte rendu par MAR, l'application arme les notifications et note sa date, action solveurRecaps (mails « Vos gardes », une seule fois sauf demande) · (18/11/2026) .1 : SOLVEUR EXACT — lancer le calcul dans le dépôt privé, suivre son état, l'essayer à blanc puis l'appliquer (page Maintenance)

/* ═══ SOLVEUR EXACT DES GARDES (18/11/2026) ═══════════════════════════════
   Le calcul habituel cherche un bon planning en quelques minutes. Le solveur
   exact (OR-Tools, dans le dépôt GitHub PRIVÉ planningmedic-solveur) cherche LE
   meilleur, critère après critère, et prouve qu'il n'y a pas mieux. Il demande
   15 à 60 minutes : trop pour Google (6 min). Le travail se fait donc en trois
   temps, depuis la page Maintenance :
     1. solveurLancer : le générateur s'arrête juste avant les jours critiques et
        rend ses entrées (opts.exportSolveur) ; elles partent, compressées, dans le
        dépôt privé, et le calcul est lancé. Rien n'est écrit dans le classeur.
     2. solveurEtat : en cours / prêt / impossible (nuits sans binôme nommées) /
        échec, avec le bilan des étapes.
     3. solveurAppliquer : le générateur repart du début avec le planning du
        solveur imposé (opts.planSolveur) et fait le reste comme d'habitude
        (18 h, récupérations, statistiques, écriture). En essai à blanc, rien n'est
        écrit. Pour de vrai, la génération reste verrouillée si GARDES_{année}
        existe : on ne régénère jamais une année déjà générée.
   Le jeton (CONFIG, clé SOLVEUR_TOKEN) n'ouvre QUE le dépôt privé. Les données
   nominatives ne vont que dans ce dépôt privé, jamais dans le dépôt public. */
const SOLVEUR_DEPOT = 'planningmedic/planningmedic-solveur';
const SOLVEUR_TIRAGE = 1;              // même tirage à l'export et à l'application : mêmes gardes fixées
const SOLVEUR_TL = '300';              // secondes par critère

function _solveurJeton_() {
  const data = _configRows_();
  for (let r = 1; r < data.length; r++) if (String(data[r][0]).trim() === 'SOLVEUR_TOKEN') return String(data[r][1]).trim();
  return '';
}
function _solveurApi_(chemin, methode, corps) {
  const o = { method: methode || 'get', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + _solveurJeton_(), Accept: 'application/vnd.github+json' } };
  if (corps) { o.contentType = 'application/json'; o.payload = JSON.stringify(corps); }
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + SOLVEUR_DEPOT + chemin, o);
  let j = null; try { j = JSON.parse(r.getContentText() || 'null'); } catch (e) {}
  return { code: r.getResponseCode(), json: j };
}
function _solveurCle_(an) { return 'SOLVEUR_' + an; }
function _solveurSuivi_(an) {
  const v = PropertiesService.getScriptProperties().getProperty(_solveurCle_(an));
  try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function _solveurRepondre_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
// Année acceptée : à partir de 2028, et pas encore générée (2026 et 2027 sont sanctuarisées).
function _solveurAnnee_(payload) {
  const an = Number(payload && payload.year) || 0;
  if (an < 2028 || an > 2100) return { erreur: 'Année refusée : le solveur sert à partir des gardes 2028.' };
  if (SpreadsheetApp.getActiveSpreadsheet().getSheetByName('GARDES_' + an))
    return { erreur: 'GARDES_' + an + ' existe déjà : on ne régénère jamais une année déjà générée.' };
  return { an: an };
}
// Lit un fichier compressé du dépôt privé et le rend en objet (null s'il n'existe pas).
function _solveurLireGz_(chemin) {
  const r = _solveurApi_('/contents/' + chemin);
  if (r.code !== 200 || !r.json || !r.json.content) return null;
  const octets = Utilities.base64Decode(String(r.json.content).replace(/\s/g, ''));
  const texte = Utilities.ungzip(Utilities.newBlob(octets, 'application/x-gzip')).getDataAsString();
  return JSON.parse(texte);
}

/* ═══ CONTRÔLES AVANT DE LANCER (25/12/2026) ══════════════════════════════
   Ils vivaient dans l'assistant 2 de l'admin, que le calcul exact remplace à partir de 2028 :
   « Lancer » ne vérifiait rien. Même règles, faites ici par le serveur, donc incontournables.
   Bloquants : campagne d'une autre année, staff pas terminé, conflit de vacances, part de gardes
   impossible à tenir. À confirmer (le responsable tranche) : MAR n'ayant rien saisi eux-mêmes —
   ce peut être un choix — et saisie encore ouverte.
   marsDansAnnee et tpDesequilibres sont la copie exacte de celles d'admin.html (banc_solveur). */
function marsDansAnnee(mars, annee) {
  const pl = y => { const d = new Date(y, 0, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return d; };
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const debut = iso(pl(annee));
  const fin = iso(new Date(pl(annee + 1).getTime() - 86400000));
  return (mars || []).filter(m => m.actif
    && !(m.dateFin && m.dateFin < debut)
    && !(m.dateDebut && m.dateDebut > fin));
}
function tpDesequilibres(actifs, indisposParMar, feries, annee) {
  const alertes = [];
  if (!Array.isArray(actifs) || !indisposParMar) return alertes;
  const premierLundi = y => { const d = new Date(y, 0, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return d; };
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const jours = [];
  { const d = premierLundi(annee), f = premierLundi(annee + 1);
    while (d < f) { jours.push(iso(d)); d.setDate(d.getDate() + 1); } }
  const estFerie = ds => !!(feries && feries.has && feries.has(ds));
  const dow = ds => new Date(ds + 'T12:00:00').getDay();
  const AXES = [
    { nom: 'samedi',            we: true,  test: ds => dow(ds) === 6 },
    { nom: 'vendredi-dimanche', we: true,  test: ds => dow(ds) === 5 },
    { nom: 'jeudi',             we: false, test: ds => dow(ds) === 4 && !estFerie(ds) },
    { nom: 'férié',             we: true,  test: ds => estFerie(ds) },
  ];
  const lendemain = ds => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + 1); return iso(d); };
  const avant = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const MARGE_PLACE = 1.4;   // même marge que le contrôle des indispos (_MARGE)
  const gardeurs = actifs.filter(m => !m.noGarde);
  const sommePct = gardeurs.reduce((s, m) => s + (Number(m.pctGardes) || 100), 0) || 1;
  gardeurs.forEach(m => {
    const ind = indisposParMar[m.id] || indisposParMar[m.initiales] || {};
    const code = d => String(ind[d] || '').trim().toUpperCase();
    const tp = Object.keys(ind).filter(d => code(d) === 'TP');
    /* Empêchent de prendre une garde ce jour-là — mêmes codes que le générateur
       (generateur_gardes.gs, ABSENT_STRUCT). SOUHAIT en est exclu : c'est une
       demande de garde, pas une absence. */
    const BLOQUANTS = ['TP', 'CTP', 'VAC', 'VM', 'VA', 'FORM', 'INDISPO', 'I', 'CL'];
    const tousOccupes = Object.keys(ind).filter(d => BLOQUANTS.indexOf(code(d)) >= 0);
    if (!tousOccupes.length) return;
    /* (11/10/2026) UN JOUR EST PERDU POUR LA GARDE dans deux cas, comme dans le
       générateur : il porte une absence, OU le lendemain est un temps partiel (le
       repos de garde ne peut pas s'y écrire). Et un week-end vendredi-dimanche est
       perdu dès que l'un de ses deux jours l'est. Sans cela, un 80 % qui posait son
       temps partiel tous les LUNDIS perdait tous ses dimanches sans aucune alerte :
       1 week-end obtenu sur 4 dus (banc_tp §garde-fous). */
    const perdu = ds => BLOQUANTS.indexOf(code(ds)) >= 0 || code(lendemain(ds)) === 'TP';
    const perduAxe = (ax, ds) => ax.nom === 'vendredi-dimanche' ? (perdu(ds) || perdu(avant(ds, 2))) : perdu(ds);
    // 1) TP hors jour ouvré : irrecevable quel que soit le nombre (un TP est un jour travaillé en moins)
    const horsOuvre = tp.filter(d => dow(d) === 0 || dow(d) === 6 || estFerie(d));
    if (horsOuvre.length) alertes.push({ init: m.initiales || m.id, grave: true,
      texte: horsOuvre.length + ' jour(s) de TP posés un week-end ou un férié — un TP se pose sur un jour travaillé',
      detail: horsOuvre.slice(0, 6).map(d => d.slice(8) + '/' + d.slice(5, 7)).join(', ') });
    // 2) part d'un axe bloquée × cible de l'axe = gardes reportées sur les autres
    AXES.forEach(ax => {
      if (ax.we && m.noWeekend) return;                 // déjà hors de cet axe
      const total   = jours.filter(ax.test).length;
      const prisTP  = tp.filter(ax.test).length;
      /* Ce qui coûte aux autres n'est pas la part bloquée, c'est le manque de
         PLACE RESTANTE : tant qu'il lui reste au moins autant de jours de cet axe
         que sa cible, il peut tenir sa part. Vérifié au banc contre le vrai
         générateur : 26 jeudis libres pour 5 gardes dues ne déplacent RIEN,
         0 jeudi libre reporte les 5 gardes sur les autres.
         La place restante compte TOUTES les cases occupées, pas seulement les TP :
         un jeudi de vacances empêche autant de prendre la garde qu'un jeudi de TP.
         Sans cela, un 80 % qui pose ses TP sur tous les jeudis encore libres
         semblait garder 7 jeudis de marge — c'étaient ses vacances. */
      const occupe = jours.filter(ds => ax.test(ds) && perduAxe(ax, ds)).length;
      if (!total || !occupe) return;
      const cible  = 2 * total * ((Number(m.pctGardes) || 100) / sommePct);
      /* (11/10/2026) MÊME MARGE QUE LES INDISPOS (×1,4). Avoir autant de jours libres
         que de gardes dues ne suffit pas : les collègues visent les mêmes dates, et
         deux week-ends ne s'enchaînent pas. Mesuré : 3 week-ends libres pour 3,9 dus
         → 1 seul obtenu, sans alerte avec l'ancien seuil. */
      const libre  = total - occupe, besoin = cible * MARGE_PLACE;
      if (cible < 1 || libre >= besoin) return;   // moins d'une garde due : rien à reporter
      alertes.push({ init: m.initiales || m.id, grave: false,
        texte: (prisTP
                 ? prisTP + ' de ses ' + tp.length + ' jours de TP tombent un ' + ax.nom + ' — avec ses autres absences, '
                 : 'ses absences (congés, indispos, temps partiel et veilles de temps partiel) occupent ' + occupe + ' ' + ax.nom + 's — ')
             + 'il ne lui reste que ' + libre + ' ' + ax.nom + '(s) libre(s) pour '
             + cible.toFixed(1) + ' garde(s) dues',
        detail: 'il en faut au moins ' + Math.ceil(besoin) + ' pour que sa part tienne — sinon ses gardes retombent sur les autres' });
    });
  });
  return alertes;
}
/* Refus trop nombreux : pour chaque type de jour, un MAR doit laisser libres au moins 1,4 fois
   les gardes de sa part. Même calcul que l'assistant 2 (admin.html, _alertes). */
function _solveurRefus_(actifs, indispos, feries, an) {
  const pad = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const J = { sam: [], ven: [], jeu: [], jf: [] };
  for (let d = new Date(an, 0, 1, 12); d <= new Date(an, 11, 31, 12); d.setDate(d.getDate() + 1)) {
    const ds = iso(d), w = d.getDay();
    if (feries.has(ds)) J.jf.push(ds); else if (w === 6) J.sam.push(ds); else if (w === 5) J.ven.push(ds); else if (w === 4) J.jeu.push(ds);
  }
  const pct = m => (Number(m.pctGardes) || 100) / 100;
  const tous = actifs.reduce((s, m) => s + pct(m), 0) || 1, we = actifs.reduce((s, m) => s + (m.noWeekend ? 0 : pct(m)), 0) || 1;
  const NOM = { sam: 'samedis', ven: 'week-ends vendredi-dimanche', jeu: 'jeudis', jf: 'fériés' }, res = [];
  actifs.forEach(m => {
    const ind = indispos[m.id] || {}, ref = d => ind[d] === 'INDISPO';
    ['sam', 'ven', 'jeu', 'jf'].forEach(a => {
      const cible = a === 'jeu' ? J.jeu.length * 2 * pct(m) / tous : (m.noWeekend ? 0 : J[a].length * 2 * pct(m) / we);
      const libres = J[a].filter(d => { if (ref(d)) return false; if (a !== 'ven') return true;
        const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 2); return !ref(iso(x)); }).length;
      if (cible > 0 && libres < cible * 1.4)
        res.push((m.initiales || m.id) + ' : ses indisponibilités ne laissent que ' + libres + ' ' + NOM[a] + ', il en faut au moins ' + Math.ceil(cible * 1.4));
    });
  });
  return res;
}
function _solveurControles_(an) {
  const bloquants = [], aConfirmer = [];
  const camp = _indisposOuverte_() ? getIndisposYear() : null;
  if (Number(camp) !== an) {
    bloquants.push({ titre: 'Aucune campagne de saisie ' + an + ' : commencez par « 1 · Démarrer l\'année suivante ».', lignes: [] });
    return { bloquants, aConfirmer };
  }
  if (!_staffVacancesFait_(an))
    bloquants.push({ titre: 'Le staff vacances ' + an + ' n\'est pas terminé : cliquez sur « Le staff est terminé » dans l\'étape 1.', lignes: [] });
  const R = { e: { parameter: {} }, payload: { year: an }, action: '', code: '', user: { role: 'admin' } };
  const lire = fn => { const j = JSON.parse(fn(R).getContent()); if (!j || !j.success) throw new Error((j && j.error) || 'lecture impossible'); return j; };
  const actifs = marsDansAnnee(lire(_act_getMedecins).medecins, an), indispos = lire(_act_getAllIndispos).data || {};
  const feries = new Set([...getJoursFeries(an), ...getJoursFeries(an + 1)]);
  const init = m => m.initiales || m.id;
  const conf = lire(_act_getConflitsAll).conflits || [];
  if (conf.length) bloquants.push({ titre: 'Conflits de vacances à régler', lignes: conf.map(c => {
    const m = actifs.find(x => x.id === c.id); return (m ? init(m) : c.id) + ' : ' + c.periodesConflits.map(p => p.periode + ' (' + p.joursBloqués.length + ' j)').join(', '); }) });
  const parts = tpDesequilibres(actifs, indispos, feries, an).map(a => a.init + ' : ' + a.texte);
  const part = parts.concat(_solveurRefus_(actifs.filter(m => !m.noGarde), indispos, feries, an));
  if (part.length) bloquants.push({ titre: 'Part de gardes impossible à tenir : trop peu de jours libres', lignes: part });
  /* « Rien saisi » se juge sur les cases du MAR, pas sur les vacances posées par le comité au
     staff : l'assistant 2 comptait celles-ci, et ne signalait donc plus personne après le staff. */
  const vides = actifs.filter(m => !m.noGarde && !Object.keys(indispos[m.id] || {}).some(d => ['INDISPO', 'SOUHAIT', 'TP'].indexOf(String(indispos[m.id][d]).toUpperCase()) >= 0));
  if (vides.length) aConfirmer.push({ titre: vides.length + ' MAR n\'' + (vides.length > 1 ? 'ont' : 'a') + ' rien saisi (ni indisponibilité, ni souhait) : voulu ?', lignes: [vides.map(init).join(', ')] });
  if (!_saisieClose_()) { const f = _finSaisieIndispos_();
    aConfirmer.push({ titre: 'La saisie est encore ouverte' + (f ? ' jusqu\'au ' + _libelleFinSaisie_(f) : '') + ' : ce qui sera saisi après le lancement ne sera pas pris en compte.', lignes: [] }); }
  return { bloquants, aConfirmer };
}

/* (25/12/2026) SAISIES CHANGÉES APRÈS LE CALCUL. Constaté à la répétition : une vacance posée entre
   le calcul et « Appliquer » était recouverte par une garde, sans un mot. L'empreinte des onglets
   lus par le calcul est gardée au lancement et comparée avant l'essai et l'application. */
function _solveurEmpreinte_(an) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const texte = ['INDISPOS_', 'REA1_', 'FETES_'].map(n => { const f = ss.getSheetByName(n + an);
    return n + (f ? JSON.stringify(f.getDataRange().getDisplayValues()) : ''); }).join('|');
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texte, Utilities.Charset.UTF_8));
}

/* ── action "solveurLancer" (maintenance) ── */
function _act_solveurLancer(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();
  const A = _solveurAnnee_(payload); if (A.erreur) return _solveurRepondre_({ success: false, error: A.erreur });
  if (!_solveurJeton_()) return _solveurRepondre_({ success: false, error: 'Jeton SOLVEUR_TOKEN absent de CONFIG.' });
  /* (25/12/2026) Les contrôles d'abord : un refus dit qui et quoi, et rien ne part. */
  let ctl;
  try { ctl = _solveurControles_(A.an); }
  catch (err) { return _solveurRepondre_({ success: false, error: 'Contrôles impossibles : ' + String(err && err.message || err) }); }
  if (ctl.bloquants.length || (ctl.aConfirmer.length && payload.confirme !== true))
    return _solveurRepondre_({ success: false, controles: ctl, error: ctl.bloquants.length ? 'À régler avant de lancer.' : 'À confirmer avant de lancer.' });
  const t0 = Date.now(), empreinte = _solveurEmpreinte_(A.an);   // lue AVANT l'export : un changement pendant la préparation se verra
  let r;
  try { r = generateGardes(A.an, { dryRun: true, tirage: SOLVEUR_TIRAGE, exportSolveur: true }); }
  catch (err) { return _solveurRepondre_({ success: false, error: 'Préparation impossible : ' + String(err && err.message || err) }); }
  if (!r || !r.solveur) return _solveurRepondre_({ success: false, error: 'Le générateur n\'a pas rendu les entrées du solveur.' });
  const base = A.an + '-' + Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMdd-HHmmss');
  const gz = Utilities.gzip(Utilities.newBlob(JSON.stringify(r.solveur), 'application/json', base + '.json'));
  const envoi = _solveurApi_('/contents/entrees/' + base + '.json.gz', 'put',
    { message: 'Entrées ' + base, content: Utilities.base64Encode(gz.getBytes()) });
  if (envoi.code !== 201 && envoi.code !== 200)
    return _solveurRepondre_({ success: false, error: 'Envoi refusé par GitHub (' + envoi.code + ').' });
  const go = _solveurApi_('/actions/workflows/solveur.yml/dispatches', 'post',
    { ref: 'main', inputs: { fichier: base + '.json.gz', tl: SOLVEUR_TL } });
  if (go.code !== 204) return _solveurRepondre_({ success: false, error: 'Lancement refusé par GitHub (' + go.code + ').' });
  const suivi = { base: base, lance: new Date().toISOString(), empreinte: empreinte };
  PropertiesService.getScriptProperties().setProperty(_solveurCle_(A.an), JSON.stringify(suivi));
  logAction('Solveur ' + A.an + ' lancé (' + base + ', ' + Math.round(gz.getBytes().length / 1024) + ' Ko)');
  return _solveurRepondre_({ success: true, base: base, ko: Math.round(gz.getBytes().length / 1024), secondes: Math.round((Date.now() - t0) / 1000) });
}

/* ── action "solveurEtat" (maintenance) ── */
// etat : aucun | en_cours | pret | impossible | echec
function _act_solveurEtat(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();
  const an = Number(payload && payload.year) || 0;
  const s = _solveurSuivi_(an);
  if (!s) return _solveurRepondre_({ success: true, etat: 'aucun' });
  /* (27/11/2026) Gardes déjà créées par « Appliquer » : il ne reste que les récapitulatifs.
     Répondu sans interroger le dépôt privé (le résultat n'a plus à être relu). */
  if (s.applique) return _solveurRepondre_({ success: true, etat: 'applique', base: s.base, applique: s.applique, recaps: s.recaps || null });
  const minutes = Math.round((Date.now() - new Date(s.lance).getTime()) / 60000);
  const res = _solveurLireGz_('sorties/' + s.base + '.json.gz');
  if (res) {
    const etapes = (res.rapport || []).map(x => ({ nom: x.palier, valeur: x.valeur, prouve: !!x.prouve }));
    if (res.echec === 'couverture') return _solveurRepondre_({ success: true, etat: 'impossible', base: s.base, nuits: res.nuits || [], etapes: etapes });
    if (res.echec) return _solveurRepondre_({ success: true, etat: 'echec', base: s.base, error: 'Étape impossible : ' + res.echec, etapes: etapes });
    return _solveurRepondre_({ success: true, etat: 'pret', base: s.base, minutes: minutes, etapes: etapes,
      prouvees: etapes.filter(e => e.prouve).length });
  }
  // Pas encore de résultat : le calcul tourne-t-il encore ?
  const runs = _solveurApi_('/actions/runs?event=workflow_dispatch&per_page=10');
  const liste = (runs.json && runs.json.workflow_runs) || [];
  const run = liste.find(x => new Date(x.created_at).getTime() >= new Date(s.lance).getTime() - 120000);
  if (run && run.status === 'completed' && run.conclusion !== 'success')
    return _solveurRepondre_({ success: true, etat: 'echec', base: s.base, error: 'Le calcul s\'est arrêté (' + run.conclusion + ').' });
  return _solveurRepondre_({ success: true, etat: 'en_cours', base: s.base, minutes: minutes });
}

/* ── action "solveurAppliquer" (maintenance) ── */
// payload.essai = true : essai à blanc (rien n'est écrit), sinon génération réelle.
function _act_solveurAppliquer(R) {
  const { payload, user } = R;
  if (!_droitMaintenance_(user)) return _deny();
  const A = _solveurAnnee_(payload); if (A.erreur) return _solveurRepondre_({ success: false, error: A.erreur });
  const s = _solveurSuivi_(A.an);
  if (!s) return _solveurRepondre_({ success: false, error: 'Aucun calcul lancé pour ' + A.an + '.' });
  const res = _solveurLireGz_('sorties/' + s.base + '.json.gz');
  if (!res || res.echec || !res.plan || !res.plan.gardes)
    return _solveurRepondre_({ success: false, error: 'Résultat du solveur absent ou incomplet.' });
  if (s.empreinte && s.empreinte !== _solveurEmpreinte_(A.an))
    return _solveurRepondre_({ success: false, change: true, error: 'Les saisies ' + A.an + ' ont changé depuis le calcul (absences, Réa 1 ou fêtes) : relancez-le pour en tenir compte. Rien n\'a été écrit.' });
  const plan = res.plan.gardes;
  const essai = !!(payload && payload.essai);
  const t0 = Date.now();
  try {
    if (essai) {
      const r = generateGardes(A.an, { dryRun: true, tirage: SOLVEUR_TIRAGE, planSolveur: plan });
      /* (27/11/2026) Le compte rendu par MAR, lu AVANT d'appliquer : compteurs, cibles et part
         exacte, tels que le générateur les calcule (aucun recalcul ici). */
      return _solveurRepondre_({ success: true, essai: true, secondes: Math.round((Date.now() - t0) / 1000),
        sansBinome: r.sansBinome || 0, jours: r.jours || [], qualite: r.qualite || null, ecarts: r.ecarts || null, souhaits: r.souhaits || null,
        compteurs: r.compteurs || null, cibles: r.cibles || null, partExacte: r.partExacte || null,
        jf: r.jf || null, h18: r.h18 || null, noel: r.noel || null });
    }
    const w = generateGardes(A.an, { tirage: SOLVEUR_TIRAGE, planSolveur: plan }) || { warnings: [], nbWarnings: 0 };
    generatePlanning(A.an);
    /* (27/11/2026) Même publication que l'assistant du comité : les notifications sont armées.
       Isolé : un échec ici ne doit jamais faire échouer l'application. */
    try { if (typeof notifPlanifier === 'function') notifPlanifier(A.an); } catch (e) {}
    s.applique = new Date().toISOString();
    PropertiesService.getScriptProperties().setProperty(_solveurCle_(A.an), JSON.stringify(s));
    logAction('Solveur ' + A.an + ' appliqué (' + s.base + ') — ' + (w.nbWarnings || 0) + ' avertissement(s)');
    return _solveurRepondre_({ success: true, essai: false, secondes: Math.round((Date.now() - t0) / 1000), nbWarnings: w.nbWarnings || 0 });
  } catch (err) {
    return _solveurRepondre_({ success: false, error: String(err && err.message || err) });
  }
}

/* ── action "solveurRecaps" (maintenance) — (27/11/2026) ──
   Dernière étape, sur la même page : le mail « Vos gardes » à chaque MAR. C'est l'envoi de
   l'assistant du comité (_act_envoyerRecapIndispos), appelé tel quel : sa porte « responsable »
   reste fermée au comité seul, et s'ouvre ici avec le code personnel de l'appelant, déjà
   contrôlé (droit Maintenance). Un seul envoi par année, sauf demande explicite (encore). */
function _act_solveurRecaps(R) {
  const { payload, user, code } = R;
  if (!_droitMaintenance_(user)) return _deny();
  const an = Number(payload && payload.year) || 0;
  const s = _solveurSuivi_(an);
  if (!s || !s.applique)
    return _solveurRepondre_({ success: false, error: 'Les gardes ' + an + ' ne sont pas encore créées par le calcul exact : appliquez d\'abord.' });
  if (s.recaps && !(payload && payload.encore === true))
    return _solveurRepondre_({ success: false, deja: true, recaps: s.recaps, error: 'Récapitulatifs ' + an + ' déjà envoyés (' + (s.recaps.envoyes || 0) + ' mails).' });
  let r = null;
  try {
    r = JSON.parse(_act_envoyerRecapIndispos({ e: { parameter: {} }, payload: { year: an, codeResponsable: code },
      action: 'envoyerRecapIndispos', code: code, user: { role: 'admin' } }).getContent());
  } catch (err) { return _solveurRepondre_({ success: false, error: 'Envoi impossible : ' + String(err && err.message || err) }); }
  if (!r || !r.success) return _solveurRepondre_({ success: false, error: (r && r.error) || 'Envoi impossible.' });
  const bilan = { le: new Date().toISOString(), envoyes: r.sent || 0, sansMail: r.skipped || 0, echecs: (r.errors || []).length };
  if (bilan.envoyes > 0) {   // rien de parti : rien n'est noté, l'envoi reste à faire
    s.recaps = bilan;
    PropertiesService.getScriptProperties().setProperty(_solveurCle_(an), JSON.stringify(s));
  }
  logAction('Solveur ' + an + ' : récapitulatifs — ' + bilan.envoyes + ' envoyé(s), ' + bilan.sansMail + ' sans e-mail, ' + bilan.echecs + ' en échec');
  return _solveurRepondre_({ success: true, envoyes: bilan.envoyes, sansMail: bilan.sansMail, echecs: bilan.echecs, pjEchecs: (r.pjEchecs || []).length });
}
