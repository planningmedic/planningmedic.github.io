/* ═══════════════════════════════════════════════════════════════════════
   MIROIR — Worker Cloudflare
   Version : voir la constante VERSION plus bas — elle est la SEULE.
   (16/08/2026) Un numéro vivait ici en commentaire : il annonçait
   « 2026-08-05.7 » quand la constante servie disait « 2026-08-13.4 »,
   huit versions de retard. Personne ne le lisait sauf nous, un jour de
   panne — et il désignait alors une dérive de déploiement inexistante.
   Une version qu'il faut tenir à jour à deux endroits finit toujours
   par mentir à l'un des deux. Ne pas la réintroduire ici.

   RÔLE. Servir en ~150 ms les données de lecture du portail (planning,
   affectations, secteurs, années, config admin, indispos), déposées ici
   par le Google Apps Script à chaque écriture. Le Worker ne calcule
   rien : il authentifie, filtre, et sert.

   DEUX GUICHETS :
     POST /push  — réservé au GAS, sur présentation du jeton PUSH_TOKEN
                   (secret Cloudflare, jamais dans ce fichier ni dans le
                   dépôt). Dépose ou supprime des clés dans le KV.
     POST /read  — réservé aux codes d'accès valides. Authentifie par
                   EMPREINTE SHA-256 (les codes en clair ne sont jamais
                   stockés chez Cloudflare), applique les règles de rôle,
                   renvoie identité + données demandées.
     GET /flux-mar/<clé>.json — (21/12/2026) lecture seule pour un portail
                   voisin (IADE) : qui est dans quel secteur cette semaine et la
                   suivante, gardes et 18 h. Initiales seulement. Voir fluxMar.
     POST /iade  — (21/12/2026) le planning des IADE, pour les MAR connectés
                   (pas le secrétariat). Voir iadeLire.

   RÈGLES DE RÔLE (reprises de _routeRequete_ dans Indispos.gs) :
     - secrétariat : AUCUNE lecture miroir (le planning contient les
       codes d'absence bruts ; règle du GAS conservée à l'identique).
     - MAR   : annees, secteurs, planning_{Y}, affectations_{Y},
               indispos_{Y} FILTRÉES à ses propres lignes.
     - admin : tout, indispos complètes.

   SÉCURITÉ :
     - Aucun code d'accès en clair : acces.json ne contient que des
       empreintes SHA-256, calculées et déposées par le GAS.
     - Aucun secret dans ce fichier : PUSH_TOKEN vit dans les secrets
       du Worker (Settings → Variables and Secrets).
     - LISTE ROUGE, révisée le 17/08/2026 : PARAMETRES, Gmail et les
       journaux ne transitent JAMAIS ici. Le RELEVÉ LIBÉRAL, lui, y est
       désormais admis (clé releve_liberal_{Y}) — décision du responsable, prise
       à froid, motif ci-dessous.
       Pourquoi c'est acceptable : la clé est réservée aux MEMBRES DU
       GROUPEMENT (role mar + liberal), exactement la même règle que
       l'action getReleveLiberal côté Apps Script. Le relais n'ouvre donc
       AUCUN accès nouveau : il sert les mêmes données aux mêmes personnes,
       derrière le même code. Ce qui change est le lieu de stockage, pas la
       porte. Motif du changement : la page tombait par intermittence et
       affichait « aucun relevé » au lieu de le dire.
       ⚠️ Ce qui reste vrai : ni le comité, ni le secrétariat, ni un MAR
       hors groupement n'y accèdent. Une seule clé, une seule règle.
     - Cache-Control: no-store — rien n'est mis en cache par les
       navigateurs ou proxys intermédiaires.

   CONTRAT DES CLÉS KV (le GAS est seul écrivain, il fait foi) :
     acces               {"users":[{"h":"<sha256>","id","role","name",
                          "initials","prenom","liberal","rpps","ordreMc"}],
                          "indisposYear":N,"indisposOuverte":bool,"t":ms}
     annees              {"active":2026,"annees":[{"annee","archivee"}]}
     secteurs            (sortie de getSecteurs, telle quelle)
     config_admin        {"medecins":[...],"overrides":...,"seuils":...,
                          "csTemplate":...,"anneeStatsFiables":N,
                          "anneeSuivante":bool}          — admin seul
     planning_{Y}        (contenu de planning_{Y}.json du Drive)
     affectations_{Y}    (contenu de affectations_{Y}.json du Drive)
     indispos_{Y}        {"parMar":{"ID":[...] }}        — filtré par rôle
   Clés internes au Worker, jamais déposées par le GAS :
     j_{ts}_{aléa}       une fiche en attente (journal d'intentions)
     jfait_{…}           registre d'audit, 90 jours
     jsignal             drapeau « la file n'est pas vide » (2026-08-20.1)
     pbw_{id}            boîte CHIFFRÉE du widget « Patients lib » (2026-10-30.1)
     pbu_{idMar}         la boîte de ce MAR (une seule par personne)
     iade_jours          le planning des IADE, déjà trié (21/12/2026)
   Chaque valeur est une chaîne JSON. Clé absente = donnée pas encore
   poussée : le client se replie sur le circuit GAS.
   ═══════════════════════════════════════════════════════════════════ */

const VERSION = 'miroir 2026-12-31.1';   // (31/12/2026) agenda d'abonnement : les jours de temps partiel, les récups de samedi et les formations en plus des gardes et des 18 h (jamais les vacances) ; aucune écriture en plus · (21/12/2026) .2 : planning des IADE montré aux MAR — le relais relit une fois par heure le flux du portail des IADE (secret IADE_FLUX_URL), n'en garde que les initiales des IADE par secteur, le soir, la nuit et l'astreinte, et le sert aux MAR connectés (POST /iade) ; une écriture seulement quand leur planning change · (21/12/2026) flux du planning des MAR pour un portail voisin : GET /flux-mar/<clé>.json — semaine en cours et suivante, secteurs de bloc et de réa (matin, après-midi), gardes et 18 h, INITIALES seulement ; ni consultations, ni absences, ni noms ; fermé tant que le secret FLUX_MAR_CLE n'est pas posé ; aucune écriture · (08/12/2026) /tirer accepte les NOMS des fiches que la page vient de déposer : lues par leur nom, sans attendre le drapeau ni le listage (placement appliqué en quelques secondes au lieu du filet de 5 min) ; aucune écriture en plus · (07/12/2026) pastille de l'icône comptée par le téléphone : /notif-envoyer n'écrit plus de compteur (2 écritures de moins par notification) ; /notif-vu reste pour les pages d'avant · (27/11/2026) bourse : une offre RÉSERVÉE à un collègue (receveur renseigné) n'est servie qu'au donneur et à ce collègue · (25/11/2026) bourse aux gardes : les offres en vitrine sont servies à tous les MAR (filtreEchanges) · (18/11/2026) fin du dépôt : deux notifications À LA MINUTE (1 h avant l'heure des réponses, puis à l'heure) par la tâche planifiée du Worker (scheduled) · (15/11/2026) dépôt sans course : heure des réponses (notif_config.reponses) servie à la page · (15/11/2026) annonce sans date (« prochainement ») · (14/11/2026) ouverture programmée des échanges (notif_config.ouverture), instant servi à la page

// Clés admissibles — tout le reste est refusé à l'écriture comme à la
// lecture. Garde-fou contre une faute de frappe côté GAS qui créerait
// une clé orpheline invisible.
const CLE_VALIDE = /^(acces|annees|secteurs|specialites|cotations_type|etablissement|config_admin|topos|staffs|veille|protocoles|recommandations|annuaire|vacances_admin|planning_\d{4}|affectations_\d{4}|indispos_\d{4}|pose_tp_\d{4}|gardes_\d{4}|joursferies_\d{4}|stats_\d{4}|mail_nonlus|liberal_\d{4}|liberal_mar_\d{4}|releve_liberal_\d{4}|veille_marques|ordre_vac|echanges|notifs|notif_config|equite_live_\d{4}|doc_[A-Za-z0-9_-]{10,80})$/;
/* (2026-08-10.1) `doc_<idDrive>` — récit : docs/JOURNAL-Planning-Med.md §160 */

// En-têtes communs. Origin * : la protection est le code d'accès, pas
// l'origine (les pages GitHub Pages n'ont pas d'origine secrète).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
};

export default {
  /* (18/11/2026 — décision du responsable) Tâche planifiée, chaque minute :
     les rappels de fin du dépôt partent À L'HEURE, pas au passage horaire du
     serveur Google (qui pouvait tomber 59 min plus tard). Voir rappelsReponses. */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(rappelsReponses(env, event && event.scheduledTime));
    ctx.waitUntil(iadeHorloge(env, event && event.scheduledTime));   // (21/12/2026) planning des IADE, relu une fois par heure
  },
  async fetch(request, env) {
    const url = new URL(request.url);

    // Préambule CORS (le navigateur le demande parfois avant un POST).
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...CORS,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      }});
    }

    // GET — signe de vie UNIQUEMENT sur la racine. Tout autre chemin en
    // GET est refusé : /push et /read ne parlent qu'en POST, et un refus
    // explicite vaut mieux qu'un « ok » ambigu dans un navigateur.
    if (request.method === 'GET') {
      if (url.pathname === '/') {
        return new Response(JSON.stringify({ ok: true, service: VERSION }),
                            { status: 200, headers: CORS });
      }
      /* (11/11/2026) Agenda d'abonnement : le calendrier du téléphone relit
         cette adresse tout seul. Seul autre GET admis. */
      const ag = AGENDA_CHEMIN.exec(url.pathname);
      if (ag) return agendaIcs(ag[1], env);
      /* (21/12/2026) Flux du planning des MAR, lu par un portail voisin. */
      const fm = FLUX_MAR_CHEMIN.exec(url.pathname);
      if (fm) return fluxMar(fm[1], env);
      return reponse({ success: false, error: 'Méthode non autorisée — POST uniquement' }, 405);
    }

    if (request.method !== 'POST') {
      return reponse({ success: false, error: 'Méthode non autorisée' }, 405);
    }

    let corps;
    try { corps = await request.json(); }
    catch (e) { return reponse({ success: false, error: 'JSON invalide' }, 400); }

    if (url.pathname === '/push') return push(corps, env);
    if (url.pathname === '/read') return lire(corps, env);
    // ── Journal d'intentions (05/08/2026) ──
    if (url.pathname === '/ecrire') return jEcrire(corps, env);
    if (url.pathname === '/tirer') return jTirer(corps, env);
    if (url.pathname === '/purger') return jPurger(corps, env);
    if (url.pathname === '/journal-etat') return jEtat(corps, env);
    // ── Notifications push (12/08/2026, phase 1) ──
    if (url.pathname === '/notif-cle') return notifCle(env);
    if (url.pathname === '/notif-abonner') return notifAbonner(corps, env);
    if (url.pathname === '/notif-vu') return notifVu(corps, env);
    if (url.pathname === '/notif-envoyer') return notifEnvoyer(corps, env);
    // ── Widget « Patients lib » : boîte chiffrée (30/10/2026) ──
    if (url.pathname === '/agenda-lien') return agendaLien(corps, env);
    if (url.pathname === '/iade') return iadeLire(corps, env);
    if (url.pathname === '/pb-ouvrir') return pbOuvrir(corps, env);
    if (url.pathname === '/pb-depot') return pbDepot(corps, env);
    if (url.pathname === '/pb-lire') return pbLire(corps, env);
    if (url.pathname === '/pb-fermer') return pbFermer(corps, env);
    return reponse({ success: false, error: 'Chemin inconnu' }, 404);
  }
};

/* ── /push — dépôt par le GAS ─────────────────────────────────────────
   corps : { token, items: { cle: chaineJSON | null } }
   null = suppression de la clé. 20 clés maximum par appel. */
async function push(corps, env) {
  if (!env.PUSH_TOKEN || corps.token !== env.PUSH_TOKEN) {
    return reponse({ success: false, error: 'Jeton invalide' }, 403);
  }
  const items = corps.items && typeof corps.items === 'object' ? corps.items : null;
  if (!items) return reponse({ success: false, error: 'items manquant' }, 400);
  const cles = Object.keys(items);
  if (!cles.length) return reponse({ success: false, error: 'items vide' }, 400);
  if (cles.length > 20) return reponse({ success: false, error: '20 clés maximum' }, 400);

  const ecrits = [], supprimes = [], refuses = [];
  for (const cle of cles) {
    if (!CLE_VALIDE.test(cle)) { refuses.push(cle); continue; }
    const val = items[cle];
    if (val === null) { await env.KV.delete(cle); supprimes.push(cle); continue; }
    if (typeof val !== 'string') { refuses.push(cle); continue; }
    // Contrôle : la valeur doit être du JSON analysable. Une valeur
    // corrompue déposée ici servirait une page cassée à 23 MARs.
    try { JSON.parse(val); } catch (e) { refuses.push(cle); continue; }
    await env.KV.put(cle, val);
    ecrits.push(cle);
  }
  return reponse({ success: true, ecrits, supprimes, refuses, version: VERSION });
}

/* ── /read — lecture par les pages ────────────────────────────────────
   corps : { code, keys: [cle, …] }
   Réponse : { success, identite, data:{cle:objet}, manquants:[],
               refuses:[] }
   manquants = clé jamais poussée (le client se replie sur le GAS pour
   CETTE donnée) ; refuses = rôle insuffisant (le client ne doit PAS
   réessayer). Les deux cas sont distingués exprès : un repli sur refus
   masquerait un défaut de droits derrière un détour par le GAS. */
async function lire(corps, env) {
  const code = String(corps.code == null ? '' : corps.code).trim().toUpperCase();
  if (!code) return reponse({ success: false, error: 'Code absent de la requête' });

  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) {
    // Miroir jamais alimenté : message distinct d'un code invalide,
    // pour que le diagnostic reste possible depuis la console.
    return reponse({ success: false, error: 'Miroir vide — utiliser le circuit GAS' });
  }
  let acces;
  try { acces = JSON.parse(accesBrut); }
  catch (e) { return reponse({ success: false, error: 'acces illisible — utiliser le circuit GAS' }); }

  const empreinte = await sha256hex(code);
  const user = (acces.users || []).find(u => u && u.h === empreinte);
  if (!user) return reponse({ success: false, error: 'Code invalide' });

  // Règle GAS conservée : le rôle secrétariat ne lit RIEN au miroir.
  if (user.role === 'secretariat') {
    return reponse({ success: false, error: 'Accès non autorisé pour ce rôle' });
  }

  const demandes = Array.isArray(corps.keys) ? corps.keys.slice(0, 12) : [];
  const data = {}, manquants = [], refuses = [];

  // Lectures KV en parallèle (interne au Worker : pas de file d'attente,
  // contrairement à Apps Script).
  /* (13/08 — interrupteur) L'etat d'ouverture des echanges, lu UNE fois par
     requete s'il est demande. La cle `echanges` n'est servie qu'a ceux que
     l'interrupteur autorise : avant la mise en service, un dashboard MAR
     recoit un refus et n'affiche RIEN — l'invisibilite est cote serveur. */
  let etatEchanges = null;
  const chargerEtatEchanges = async () => {
    if (etatEchanges === null) {
      try { etatEchanges = JSON.parse((await env.KV.get('notif_config')) || 'null') || {}; }
      catch (e) { etatEchanges = {}; }
    }
    return etatEchanges;
  };
  const echangesAutorise = async (u) => {
    const cfg = await chargerEtatEchanges();   // lue aussi pour l'admin : l'instant d'ouverture lui est servi comme à tous
    if (u.role === 'admin') return true;
    if (echangesOuvertsCfg(cfg)) return true;
    return Array.isArray(cfg.pilotes) && cfg.pilotes.indexOf(String(u.id).toUpperCase()) > -1;
  };
  const taches = demandes.map(async (cle) => {
    cle = String(cle || '');
    if (!CLE_VALIDE.test(cle) || cle === 'acces' || cle === 'notif_config') { refuses.push(cle); return; }
    if (!autorise(user, cle)) { refuses.push(cle); return; }
    if (cle === 'echanges' && !(await echangesAutorise(user))) { refuses.push(cle); return; }
    const brut = await env.KV.get(cle);
    if (brut == null) { manquants.push(cle); return; }
    let valeur;
    try { valeur = JSON.parse(brut); } catch (e) { manquants.push(cle); return; }
    if (/^indispos_\d{4}$/.test(cle) && user.role !== 'admin') {
      valeur = filtreIndispos(valeur, user.id);
    }
    /* (LOT 3) pose_tp : parMar filtre a l'identite, effectifs et feries
       conserves — filtreIndispos ne garde que parMar, d'ou le filtre dedie. */
    if (/^pose_tp_\d{4}$/.test(cle) && user.role !== 'admin') {
      valeur = filtrePoseTp(valeur, user.id);
    }
    /* Filtre pour TOUS : personne n'a l'usage des lignes d'un autre ici, et une
       liste « Mes interventions » qui en contiendrait serait inutilisable — la
       corbeille designerait la ligne de quelqu'un d'autre. Le serveur refuse de
       toute facon la suppression d'une ligne dont on n'est pas proprietaire. */
    if (/^liberal_mar_\d{4}$/.test(cle)) {
      valeur = filtreIndispos(valeur, user.id);
    }
    if (cle === 'veille_marques') {
      // (08/08) Ce qu'un collègue lit est PERSONNEL : filtré pour TOUS les
      // rôles, admin compris — contrairement aux indispos.
      valeur = filtreIndispos(valeur, user.id);
    }
    if (cle === 'echanges' && user.role !== 'admin') {
      /* (11/11/2026 — décision du responsable) Chacun ne voit QUE ses échanges :
         ceux qu'il a proposés ou reçus. Filtré ici, côté serveur — masquer
         un bouton ne suffit pas, la liste entière partait sur chaque
         téléphone. L'admin garde la vue complète. */
      valeur = filtreEchanges(valeur, user.id);
    }
    if (cle === 'notifs') {
      /* (23/08 — cloche) Une notification est personnelle : chacun ne reçoit
         que les SIENNES et celles adressées à tous ('*'). Pour TOUS les
         rôles, comité compris. */
      valeur = filtreNotifs(valeur, user.id);
    }
    data[cle] = valeur;
  });
  await Promise.all(taches);

  // Identité renvoyée SANS l'empreinte : le client n'en a pas l'usage,
  // et une empreinte qui circule est une empreinte qu'on peut comparer.
  const identite = {
    id: user.id, role: user.role, name: user.name,
    initials: user.initials, prenom: user.prenom || '',
    liberal: !!user.liberal, rpps: user.rpps || '', ordreMc: user.ordreMc || '',
    libAdmin: !!user.libAdmin,          // (17/08) gere la bibliotheque de cotations types
    indisposYear: acces.indisposYear, indisposOuverte: !!acces.indisposOuverte,
    /* (CORRECTIF 22/08/2026) Le portail s'ouvre par le relais, pas par la
       connexion au serveur : sans ces trois champs, la tuile des temps
       partiels ne peut jamais s'afficher. Valeurs sures si la cle `acces`
       est encore l'ancienne : plein temps, phase fermee -> tuile cachee. */
    phaseTp: acces.phaseTp || { actif: false, annee: null, annees: [] },
    quotite: Number(user.quotite) || 100,
    tpFixe: !!user.tpFixe,
    /* (26/08/2026) Campagne figée : planning de l'année de campagne déjà généré →
       tuile indispos en consultation seule. Vieille clé `acces` : false, tuile normale. */
    indisposFigees: !!acces.indisposFigees,
    /* (11/10/2026) Date limite de saisie (CONFIG / INDISPOS_FIN) — la tuile indispos
       passe au cadenas une fois passée. Vieille clé `acces` : null, tuile normale. */
    finSaisie: (typeof acces.finSaisie === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(acces.finSaisie)) ? acces.finSaisie : null,
    /* (08/09/2026) Tuiles reservees (CONFIG / TUILES_PRIVEES, deposees dans — récit : docs/JOURNAL-Planning-Med.md §161 */
    tuiles: Array.isArray(user.tuiles) ? user.tuiles : [],
    /* (08/09/2026) Titre affiche et regime de souhaits garantis : deux listes
       GLOBALES (pas par utilisateur), deduites de MEDECINS par miroir.gs. Elles
       remplacent des noms ecrits en dur dans les pages. Le Worker transmet. */
    titresPr: Array.isArray(acces.titresPr) ? acces.titresPr : [],
    souhaitsPlafond: Array.isArray(acces.souhaitsPlafond) ? acces.souhaitsPlafond : [],
  };
  /* (14/11/2026) Ouverture programmée : l'instant voyage avec la réponse dès
     que `echanges` est demandée, servie ou refusée. Avant : la tuile s'affiche
     verrouillée avec son compte à rebours. Après : la page joue une fois
     l'animation du cadenas. Pas d'instant : rien ne change. */
  const reponseLue = { success: true, identite, data, manquants, refuses, version: VERSION };
  if (etatEchanges && ouvertureEchangesIso(etatEchanges)) reponseLue.echangesOuverture = ouvertureEchangesIso(etatEchanges);
  else if (etatEchanges && etatEchanges.annonce === true && !echangesOuvertsCfg(etatEchanges)) reponseLue.echangesOuverture = 'prochainement';   // (15/11/2026) annoncée, date pas encore connue
  /* (15/11/2026) Dépôt sans course : l'heure à partir de laquelle on peut
     accepter voyage avec la réponse. La page grise « Accepter » jusque-là ;
     le GAS, lui, refuse toute acceptation avant (la page n'est qu'un habillage). */
  if (etatEchanges && ouvertureEchangesIso({ ouverture: etatEchanges.reponses })) reponseLue.echangesReponses = ouvertureEchangesIso({ ouverture: etatEchanges.reponses });
  return reponse(reponseLue);
}

/* (14/11/2026) Ouvert à tous MAINTENANT : interrupteur levé, ou instant
   programmé atteint. Même règle que _echangesOuvertsMaintenant_ du GAS.
   L'heure est celle de CE serveur : celle du téléphone n'y change rien. */
function ouvertureEchangesIso(cfg) {
  const t = Date.parse(String((cfg && cfg.ouverture) || ''));
  return isNaN(t) ? null : new Date(t).toISOString();
}
function echangesOuvertsCfg(cfg, maintenant) {
  if (!cfg) return false;
  if (cfg.ouvert) return true;
  const iso = ouvertureEchangesIso(cfg);
  return !!iso && (maintenant == null ? Date.now() : maintenant) >= Date.parse(iso);
}

/* Droits de lecture par clé et par rôle. Toute clé inconnue est refusée
   par CLE_VALIDE en amont : ici, on ne traite que le connu. */
/* ═══ JOURNAL D'INTENTIONS (05/08/2026) ══════════════════════════════
   Le comité DÉPOSE ses gestes ici (~150 ms, durable) au lieu de parler à
   Google ; le GAS les tire chaque minute et les applique dans l'ordre.
   /ecrire : comité (code admin, même empreinte que /read).
   /tirer, /purger : GAS (jeton PUSH_TOKEN).
   /journal-etat : comité OU GAS.
   Ordre = horodatage de CE Worker (source unique) dans la clé j_{ts}_{aléa}.
   Registre d'audit jfait_* conservé 90 jours. */

async function jAuthAdmin(corps, env) {
  const code = String(corps && corps.code == null ? '' : corps.code).trim().toUpperCase();
  if (!code) return null;
  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) return null;
  let acces;
  try { acces = JSON.parse(accesBrut); } catch (e) { return null; }
  const empreinte = await sha256hex(code);
  const user = (acces.users || []).find(u => u && u.h === empreinte);
  return (user && user.role === 'admin') ? user : null;
}

async function jEcrire(corps, env) {
  const user = await jAuthAdmin(corps, env);
  if (!user) return reponse({ success: false, error: 'Code invalide' }, 403);
  const it = corps.intention || {};
  if (['placements', 'statut', 'publier'].indexOf(it.type) === -1) {
    return reponse({ success: false, error: 'type inconnu : ' + it.type }, 400);
  }
  if (JSON.stringify(it).length > 100000) {
    return reponse({ success: false, error: 'fiche trop volumineuse' }, 400);
  }
  const ts = Date.now();
  const cle = 'j_' + String(ts).padStart(14, '0') + '_' + Math.random().toString(36).slice(2, 6);
  it.par = user.id || 'admin';
  it.depose = new Date(ts).toISOString();
  /* (2026-08-20.1) Le DRAPEAU part avec la fiche, dans le même aller-retour :
     Promise.all, donc aucune milliseconde ajoutée au geste du comité. C'est
     lui qui dira à /tirer qu'il y a quelque chose à venir chercher. */
  await Promise.all([
    env.KV.put(cle, JSON.stringify(it)),
    env.KV.put(J_CLE_SIGNAL, String(ts)),
  ]);
  return reponse({ success: true, cle: cle, depose: it.depose });
}

/* ═══ LE DRAPEAU DE LA FILE (2026-08-20.1) ═══════════════════════════════
   POURQUOI. L'applicateur passe CHAQUE MINUTE ouvrir la file. Ouvrir une
   file, chez Cloudflare, est une opération comptée même quand elle est
   vide : 1 440 par jour, pour un plafond gratuit de 1 000. Relevé du 20/08
   à 09h38 : 640 déjà consommées. Le plafond tombait donc vers 17 h, tous
   les jours — et une fois tombé, plus rien n'était relevé jusqu'à minuit
   UTC. Le comité publiait, l'écran disait « publication en route », et la
   fiche dormait dans la file jusqu'à 2 h du matin.

   PRINCIPE. Déposer une fiche lève un drapeau. L'applicateur regarde
   d'abord le drapeau — une LECTURE, dont le plafond est cent fois plus
   large — et n'ouvre la file que s'il est levé.

   ⚠️ LE DRAPEAU N'EST PAS FIABLE À LUI SEUL, ET C'EST VOULU. Cloudflare
   recopie ses données de proche en proche : une lecture peut servir une
   valeur vieille d'une minute, y compris « absent » alors que le drapeau
   vient d'être levé ailleurs. Un drapeau raté signifierait une fiche qui
   dort. D'où le FILET : une minute sur trois, la file est ouverte sans
   condition. Le cas normal reste à 1 minute ; le pire cas devient
   3 minutes. Coût : ~480 ouvertures par jour au lieu de 1 440.

   ORDRE DES GESTES. Le drapeau est baissé AVANT d'ouvrir la file, jamais
   après. Une fiche déposée pendant l'ouverture relève donc le drapeau et
   sera vue au passage suivant. L'inverse — baisser après — perdrait
   exactement cette fiche-là. Une fiche vue deux fois est sans conséquence
   (les fiches sont idempotentes par construction, cf. journal.gs) ; une
   fiche jamais vue serait une publication perdue.

   CE QUI NE CHANGE PAS. Aucune modification côté Apps Script : la réponse
   de /tirer garde exactement la même forme. Un applicateur ancien face à
   ce Worker fonctionne à l'identique. */
const J_CLE_SIGNAL = 'jsignal';     // hors préfixe 'j_' : jamais listée avec les fiches
const J_FILET_MINUTES = 3;          // ouverture inconditionnelle 1 minute sur 3

async function jTirer(corps, env) {
  if (!env.PUSH_TOKEN || corps.token !== env.PUSH_TOKEN) {
    return reponse({ success: false, error: 'Jeton invalide' }, 403);
  }
  /* (2026-12-08.1) FICHES NOMMÉES. Constaté le 08/12 : un placement déposé à 9 h 54 n'a été
     appliqué qu'à 10 h 00, par le filet. L'appel de la page, parti aussitôt, n'avait rien
     trouvé : le drapeau et le listage de la file se recopient de proche en proche, et le
     serveur ne lit pas au même endroit que le téléphone qui vient d'écrire. Désormais la
     page donne les NOMS des fiches qu'elle vient de déposer (/ecrire les lui rend) : une
     fiche se lit par son nom sans attendre cette recopie — son nom n'a jamais été demandé
     auparavant, rien de périmé ne peut être servi. Aucune écriture ni listage en plus : des
     lectures seulement. Le drapeau et le filet restent tels quels, pour tout le reste. */
  const nommees = (Array.isArray(corps.cles) ? corps.cles : [])
    .filter((c) => typeof c === 'string' && /^j_\d{14}_[a-z0-9]{0,8}$/.test(c)).slice(0, 200);
  const signal = await env.KV.get(J_CLE_SIGNAL);
  /* `forcer` permet aussi de déclencher une ouverture à la main depuis le
     diagnostic, sans attendre le filet. */
  const filet = (new Date().getUTCMinutes() % J_FILET_MINUTES) === 0;
  const ouvrir = !!signal || filet || corps.forcer === true;
  if (!ouvrir && !nommees.length) {
    return reponse({ success: true, fiches: [], survole: true, version: VERSION });
  }
  let noms = [];
  if (ouvrir) {
    if (signal) await env.KV.delete(J_CLE_SIGNAL);   // baissé AVANT l'ouverture
    const liste = await env.KV.list({ prefix: 'j_', limit: 200 });
    noms = liste.keys.map((k) => k.name);
  }
  nommees.forEach((c) => { if (noms.indexOf(c) === -1) noms.push(c); });
  const fiches = await Promise.all(noms.map(async (nom) => {
    const v = await env.KV.get(nom);
    if (!v) return null;
    try { return { cle: nom, valeur: JSON.parse(v) }; } catch (e) { return null; }
  }));
  return reponse({ success: true, fiches: fiches.filter(Boolean),
                   ouverte: signal ? 'drapeau' : (ouvrir ? 'filet' : 'nommees'), version: VERSION });
}

async function jPurger(corps, env) {
  if (!env.PUSH_TOKEN || corps.token !== env.PUSH_TOKEN) {
    return reponse({ success: false, error: 'Jeton invalide' }, 403);
  }
  const resultats = Array.isArray(corps.resultats) ? corps.resultats : [];
  let purgees = 0;
  for (const r of resultats) {
    if (!r || typeof r.cle !== 'string' || r.cle.indexOf('j_') !== 0) continue;
    const v = await env.KV.get(r.cle);
    if (v == null) continue;
    let fiche;
    try { fiche = JSON.parse(v); } catch (e) { fiche = { brut: v }; }
    fiche.applique = new Date().toISOString();
    fiche.ok = !!r.ok;
    fiche.detail = String(r.detail || '');
    await env.KV.put('jfait_' + r.cle.slice(2), JSON.stringify(fiche), { expirationTtl: 7776000 });
    await env.KV.delete(r.cle);
    purgees++;
  }
  return reponse({ success: true, purgees: purgees });
}

async function jEtat(corps, env) {
  let ok = !!(env.PUSH_TOKEN && corps.token === env.PUSH_TOKEN);
  if (!ok) ok = !!(await jAuthAdmin(corps, env));
  if (!ok) return reponse({ success: false, error: 'refus' }, 403);
  const attente = await env.KV.list({ prefix: 'j_', limit: 100 });
  const clesAttente = attente.keys.map(k => k.name).sort();
  const fiches = (await Promise.all(clesAttente.map(async (n) => {
    const v = await env.KV.get(n);
    if (!v) return null;
    try { const f = JSON.parse(v); f.cle = n; return f; } catch (e) { return null; }
  }))).filter(Boolean);
  const faits = await env.KV.list({ prefix: 'jfait_', limit: 1000 });
  const nomsFaits = faits.keys.map(k => k.name).sort().slice(-8);
  const dernieres = (await Promise.all(nomsFaits.map(async (n) => {
    const v = await env.KV.get(n);
    if (!v) return null;
    try { return JSON.parse(v); } catch (e) { return null; }
  }))).filter(Boolean);
  return reponse({ success: true, enAttente: clesAttente.length, fiches: fiches, dernieresAppliquees: dernieres });
}

function autorise(user, cle) {
  if (cle === 'annees' || cle === 'secteurs') return true;              // MAR + admin
  /* (17/08/2026) Listes de la page de cotation : codes de specialites et
     cotations types (codes CCAM + roles). Aucune donnee nominative, aucun
     montant — meme niveau que 'secteurs'. Elles etaient demandees a Apps
     Script a chaque ouverture, en meme temps que trois autres appels : les
     dernieres tombaient par intermittence (« portail injoignable »). */
  if (cle === 'specialites' || cle === 'cotations_type') return true;   // MAR + admin
  /* (20/10/2026) Nom et adresse de l'etablissement, imprimes sur le devis :
     information publique, aucune donnee nominative — meme niveau que les listes. */
  if (cle === 'etablissement') return true;                            // MAR + admin
  if (cle === 'topos' || cle === 'staffs' || cle === 'veille' ||
      cle === 'protocoles' || cle === 'annuaire' || cle === 'recommandations') return true;          // tuiles dashboard : MAR + admin
  if (/^doc_/.test(cle)) return true;                                  // (10/08) PDF topo/protocole : MEME niveau que les listes ci-dessus, ni plus ni moins
  if (cle === 'vacances_admin' || /^(gardes|joursferies)_\d{4}$/.test(cle))
    return user.role === 'admin';                                       // lot B : outils comite (roles GAS repliques)
  /* (13/08) stats_{annee} passe aux MAR. Ce n'est pas un elargissement : la vue
     Equite d'planning.html affiche deja ces compteurs nominatifs a tout MAR, par
     l'action getStatsLive — qui, verifie dans Indispos.gs, ne porte AUCUN
     controle de role. La copie rapide sert donc ce que le portail donnait deja,
     mais sans faire attendre l'ecran. */
  if (/^stats_\d{4}$/.test(cle)) return true;                          // MAR + admin
  /* (13/08) Instantane d'equite : le meme contenu que stats_{annee}, mais
     recompte sur la grille reelle. Meme niveau d'acces, pour la meme raison. */
  if (/^equite_live_\d{4}$/.test(cle)) return true;                    // MAR + admin
  if (/^(planning|affectations)_\d{4}$/.test(cle)) return true;        // MAR + admin
  if (/^indispos_\d{4}$/.test(cle)) return true;                       // filtré plus loin
  /* (LOT 3 · 22/08/2026) Ecran de pose des temps partiels. `presents` = des
     NOMBRES par jour, aucun nom ; `parMar` = les blocages et le quota de
     CHAQUE MAR, donc filtre a l'identite plus loin (admin : non filtre,
     l'ecran comite du lot 4 lira la meme cle). */
  if (/^pose_tp_\d{4}$/.test(cle)) return true;                        // filtré plus loin
  if (cle === 'veille_marques') return true;                           // (08/08) MAR + admin — filtré plus loin, POUR TOUS
  /* (13/08) Ordre de passage des vacances : composition ORDONNEE des trois
     groupes et ordre des groupes par periode, pour deux annees. Meme niveau que
     le planning — c'est ce que le comite projette a l'ecran au staff. Aucun
     rang personnel dedans : la page cherche son identifiant dans les listes. */
  if (cle === 'ordre_vac') return true;                                // MAR + admin
  /* (13/08 — phase 3) Demandes d'echange/don entre MAR. (11/11/2026) Servie
     FILTREE plus loin : un MAR ne recoit que les demandes dont il est
     demandeur ou receveur (filtreEchanges) ; l'admin recoit tout. Le
     secretariat, lui, n'atteint jamais /read. */
  if (cle === 'echanges') return true;                                 // MAR + admin
  if (cle === 'notifs') return true;                                   // (23/08 — cloche) filtré plus loin, POUR TOUS
  if (cle === 'config_admin') return user.role === 'admin';            // admin seul
  if (cle === 'mail_nonlus') return user.role === 'admin';             // (05/08) compteur de non-lus : un NOMBRE, jamais de contenu
  if (/^liberal_\d{4}$/.test(cle)) return user.role === 'admin';       // (05/08) volet du panneau : qui opere, ou — jamais de montant
  /* (17/08/2026) « Mes interventions declarees » : MEMBRES DU GROUPEMENT,
     FILTREES a leurs propres lignes plus bas (meme mecanique que les indispos).
     Le comite n'y a pas acces : il a sa propre cle, allegee. */
  if (/^liberal_mar_\d{4}$/.test(cle)) return user.role === 'mar' && !!user.liberal;
  /* (17/08/2026) Releve financier du groupement. MEMBRES SEULS — meme regle
     que getReleveLiberal (portail.gs) : masquer la page ne suffit pas, seul
     le serveur ferme la porte. Le comite n'y a PAS acces : la gestion du
     liberal n'est pas de son ressort. */
  if (/^releve_liberal_\d{4}$/.test(cle)) return user.role === 'mar' && !!user.liberal;
  return false;
}

/* Un MAR ne reçoit que SES indispos. Structure poussée par le GAS :
   {"parMar":{"ID":[...]}} — le GAS est seul écrivain, ce format fait foi. */
function filtrePoseTp(valeur, id) {
  const out = Object.assign({}, valeur || {});
  out.parMar = filtreIndispos(valeur, id).parMar;
  return out;
}

function filtreIndispos(valeur, id) {
  const parMar = (valeur && valeur.parMar) || {};
  const mien = {};
  if (id && parMar[id] !== undefined) mien[id] = parMar[id];
  return { parMar: mien };
}

/* (23/08/2026 — cloche) Chacun ne reçoit que ses notifications, plus celles
   adressées à tous ('*'). Structure poussée par le GAS :
   {"success":true,"notifs":{"ID":[…],"*":[…]}} — ce format fait foi. */
function filtreNotifs(valeur, id) {
  const tous = (valeur && valeur.notifs) || {};
  const mien = {};
  if (id && tous[id] !== undefined) mien[id] = tous[id];
  if (tous['*'] !== undefined) mien['*'] = tous['*'];
  return { success: true, notifs: mien };
}

/* (11/11/2026) Un MAR ne reçoit que SES demandes d'échange (proposées ou
   reçues). Structure poussée par le GAS : {"success":true,"echanges":[…]}. */
function filtreEchanges(valeur, id) {
  const moi = String(id || '').toUpperCase();
  const liste = (valeur && Array.isArray(valeur.echanges)) ? valeur.echanges : [];
  return { success: !!(valeur && valeur.success), echanges: moi ? liste.filter(function (e) {
    if (!e) return false;
    /* (25/11/2026 — bourse aux gardes) Une offre EN VITRINE se voit de tous : c'est son
       principe. Conclue, retirée ou sans objet, elle redevient l'affaire du seul donneur. */
    /* (27/11/2026) Réservée à un collègue (receveur renseigné) : le donneur et lui seuls la voient. */
    if ((e.type === 'bourse' || e.type === 'bourse18') && e.etat === 'attente' && !String(e.receveur || '').trim()) return true;
    return String(e.demandeur || '').toUpperCase() === moi || String(e.receveur || '').toUpperCase() === moi;
  }) : [] };
}

async function sha256hex(texte) {
  const donnees = new TextEncoder().encode(texte);
  const hash = await crypto.subtle.digest('SHA-256', donnees);
  return [...new Uint8Array(hash)].map(o => o.toString(16).padStart(2, '0')).join('');
}

function reponse(objet, statut) {
  return new Response(JSON.stringify(objet), { status: statut || 200, headers: CORS });
}


/* ═══ NOTIFICATIONS PUSH (12/08/2026 — phase 1 échanges de gardes) ═══════

   Trois routes :
   - /notif-cle      : publique. Livre la clé VAPID publique au navigateur
                       (nécessaire à l'abonnement). Une clé publique est
                       publique : la servir n'expose rien.
   - /notif-abonner  : authentifiée par CODE utilisateur (même circuit que
                       /read). Phase 1 : rôle admin SEUL — personne d'autre
                       ne peut s'abonner, verrouillé ici, côté serveur.
                       Abonnement rangé en KV sous notif_sub_<id> : préfixe
                       ABSENT de CLE_VALIDE, donc illisible par /read et
                       inatteignable par /push. Seule cette route y écrit.
   - /notif-envoyer  : réservée au GAS (jeton PUSH_TOKEN). Chiffre et envoie
                       la notification à chaque abonné (norme Web Push :
                       VAPID + aes128gcm — exigence d'iOS). Un abonnement
                       mort (410/404) est supprimé au passage.

   Secrets attendus côté Worker (Settings → Variables and Secrets) :
   VAPID_PUBLIC (clé publique, base64url, 87 caractères) et
   VAPID_PRIVATE (clé privée, base64url, 43 caractères).
   JAMAIS dans ce fichier ni dans le dépôt. */

const NOTIF_SUJET = 'mailto:planningmedic@gmail.com';

function b64uVersOctets(s) {
  s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function octetsVersB64u(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concatOctets() {
  let n = 0; for (const a of arguments) n += a.length;
  const r = new Uint8Array(n); let o = 0;
  for (const a of arguments) { r.set(a, o); o += a.length; }
  return r;
}

function notifCle(env) {
  if (!env.VAPID_PUBLIC) return reponse({ success: false, error: 'VAPID_PUBLIC absent des secrets du Worker' }, 500);
  return reponse({ success: true, cle: env.VAPID_PUBLIC });
}

/* corps : { code, subscription: { endpoint, keys: { p256dh, auth } } } */
async function notifAbonner(corps, env) {
  const code = String(corps.code == null ? '' : corps.code).trim().toUpperCase();
  if (!code) return reponse({ success: false, error: 'Code absent' });
  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) return reponse({ success: false, error: 'Miroir vide' });
  let acces; try { acces = JSON.parse(accesBrut); } catch (e) { return reponse({ success: false, error: 'acces illisible' }); }
  const empreinte = await sha256hex(code);
  const user = (acces.users || []).find(u => u && u.h === empreinte);
  if (!user) return reponse({ success: false, error: 'Code invalide' });
  /* Phase 1 : role admin seul. (13/08 — interrupteur) L'elargissement prevu
     « ICI et nulle part ailleurs » est branche : notif_config (poussee par le
     GAS) ouvre l'abonnement aux pilotes du test, puis a tous a la mise en
     service — sans redeploiement du Worker. Cle absente = ferme. */
  if (user.role !== 'admin') {
    let cfg = {};
    try { cfg = JSON.parse((await env.KV.get('notif_config')) || 'null') || {}; } catch (e) {}
    const pilote = Array.isArray(cfg.pilotes) && cfg.pilotes.indexOf(String(user.id).toUpperCase()) > -1;
    if (!echangesOuvertsCfg(cfg) && !pilote) return reponse({ success: false, error: 'Réservé au comité pour le moment' }, 403);   // (14/11/2026) l'ouverture programmée ouvre aussi l'abonnement
  }

  const sub = corps.subscription;
  if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.indexOf('https://') !== 0 ||
      !sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
    return reponse({ success: false, error: 'Abonnement incomplet' });
  }
  await env.KV.put('notif_sub_' + user.id, JSON.stringify({
    endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    depuis: new Date().toISOString(),
  }));
  return reponse({ success: true, id: user.id, version: VERSION });
}

/* corps : { code } — le MAR vient d'ouvrir son dashboard : le compteur de
   la pastille repart de zéro. Lecture d'abord, écriture SEULEMENT si le
   compteur n'était pas déjà à zéro (le quota d'écritures KV est compté).
   Même authentification que /read : l'empreinte du code.
   (07/12/2026) Plus appelé par les pages à jour (le téléphone compte lui-même) ;
   gardé pour les pages d'avant, où il n'écrit plus qu'une fois par ancien compteur. */
async function notifVu(corps, env) {
  const code = String(corps && corps.code == null ? '' : corps.code).trim().toUpperCase();
  if (!code) return reponse({ success: false, error: 'Code requis' }, 403);
  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) return reponse({ success: false, error: 'Miroir vide — rien à remettre à zéro' });
  let acces;
  try { acces = JSON.parse(accesBrut); } catch (e) { return reponse({ success: false, error: 'acces illisible' }); }
  const empreinte = await sha256hex(code);
  const user = (acces.users || []).find(u => u && u.h === empreinte);
  if (!user) return reponse({ success: false, error: 'Code invalide' }, 403);
  const cle = 'notif_cpt_' + user.id;
  const actuel = Number((await env.KV.get(cle)) || 0);
  if (actuel > 0) await env.KV.put(cle, '0');
  return reponse({ success: true, id: user.id, version: VERSION });
}

/* corps : { token, titre, corps, url, cible? } — GAS uniquement.
   (13/08 — phase 3) `cible` optionnelle : { id } notifie UNE personne,
   { role } notifie tous les abonnés de ce rôle (le comité, en pratique).
   Absente : tous les abonnés — comportement de la phase 1, inchangé. */
/* ═══ RAPPELS DE FIN DU DÉPÔT (18/11/2026 — décision du responsable) ═══
   À l'ouverture des réponses, le premier qui accepte une garde proposée à
   plusieurs la prend : chacun doit être prévenu À L'HEURE. Deux envois, à
   chaque MAR qui a des demandes en attente (avec leur nombre) :
     - 1 h avant l'heure des réponses ;
     - à l'heure des réponses.
   L'heure est celle de notif_config.reponses (posée par le GAS). Lancé chaque
   minute par la tâche planifiée ; une fenêtre de 10 min rattrape une minute
   manquée, jamais plus (un rappel en retard d'une heure ne sert à rien). Un
   envoi n'a lieu qu'une fois : drapeau rappel_reponses_<heure>_<étape> en KV.
   Le serveur Google ne fait plus que les noter dans la cloche. */
const RAPPEL_FENETRE_MS = 10 * 60 * 1000;
async function rappelsReponses(env, quand) {
  let cfg = null;
  try { cfg = JSON.parse((await env.KV.get('notif_config')) || 'null'); } catch (e) {}
  const iso = ouvertureEchangesIso({ ouverture: cfg && cfg.reponses });
  if (!iso) return { envoyes: 0, raison: 'pas d\'heure des réponses' };
  const r = Date.parse(iso);
  const t = (quand == null || isNaN(Number(quand))) ? Date.now() : Number(quand);
  const etapes = [
    { cle: 'h1', a: r - 3600 * 1000, titre: 'Échanges : réponses dans 1 h' },
    { cle: 'h0', a: r,               titre: 'Échanges : vous pouvez répondre' },
  ];
  const etape = etapes.find(e => t >= e.a && t < e.a + RAPPEL_FENETRE_MS);
  if (!etape) return { envoyes: 0, raison: 'hors fenêtre' };
  const drapeau = 'rappel_reponses_' + iso + '_' + etape.cle;
  if (await env.KV.get(drapeau)) return { envoyes: 0, raison: 'déjà envoyé' };
  await env.KV.put(drapeau, new Date(t).toISOString(), { expirationTtl: 30 * 86400 });   // posé AVANT l'envoi : jamais deux fois

  let liste = [];
  try { const v = JSON.parse((await env.KV.get('echanges')) || 'null'); liste = (v && Array.isArray(v.echanges)) ? v.echanges : []; } catch (e) {}
  const parMar = {};
  liste.forEach(e => {
    if (e && e.etat === 'attente' && e.receveur) parMar[String(e.receveur)] = (parMar[String(e.receveur)] || 0) + 1;
  });
  const heure = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit' })
    .format(new Date(r)).replace(':00', ' h').replace(':', ' h ');
  let envoyes = 0;
  for (const id of Object.keys(parMar)) {
    const n = parMar[id], dem = n > 1 ? n + ' demandes vous attendent' : 'une demande vous attend';
    const corps = etape.cle === 'h1'
      ? 'À ' + heure + ', vous pourrez accepter : ' + dem + '. Une garde proposée à plusieurs va au premier qui accepte.'
      : 'C\'est ouvert : ' + dem + ', 48 h pour répondre. Une garde proposée à plusieurs va au premier qui accepte.';
    const rep = await notifEnvoyer({ token: env.PUSH_TOKEN, titre: etape.titre, corps: corps, url: './index.html', cible: { id: id } }, env);
    try { const j = await rep.json(); envoyes += Number(j && j.envoyees) || 0; } catch (e) {}
  }
  return { envoyes: envoyes, etape: etape.cle, mar: Object.keys(parMar).length };
}

async function notifEnvoyer(corps, env) {
  if (!env.PUSH_TOKEN || corps.token !== env.PUSH_TOKEN) {
    return reponse({ success: false, error: 'Jeton invalide' }, 403);
  }
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) {
    return reponse({ success: false, error: 'Clés VAPID absentes des secrets du Worker' }, 500);
  }
  const base = {
    titre: String(corps.titre || 'Planning-Med').slice(0, 120),
    corps: String(corps.corps || '').slice(0, 300),
    url: String(corps.url || './index.html').slice(0, 300),
  };
  /* (pastille, 23/08/2026 — UNIFIÉE) Une seule logique — récit : docs/JOURNAL-Planning-Med.md §162 · (07/12/2026) comptée par le téléphone, voir plus bas */

  /* Quelles clés d'abonnement viser ? Les clés étant nominatives
     (notif_sub_<id>), une cible par id est un accès direct ; une cible par
     rôle passe par `acces` (la même table que l'authentification). */
  let clesVisees = null; // null = tous
  const cible = corps.cible;
  if (cible && cible.id) {
    clesVisees = ['notif_sub_' + String(cible.id).trim()];
  } else if (cible && cible.role) {
    const accesBrut = await env.KV.get('acces');
    let acces = null; try { acces = JSON.parse(accesBrut || 'null'); } catch (e) {}
    if (!acces || !acces.users) return reponse({ success: false, error: 'Miroir vide — cible par rôle impossible' });
    const roleVise = String(cible.role).trim();
    clesVisees = acces.users.filter(u => u && u.role === roleVise).map(u => 'notif_sub_' + u.id);
  }

  const resultats = [];
  let nbVises = 0;
  const traiter = async (nom) => {
    const brut = await env.KV.get(nom);
    if (!brut) return; // pas abonné : rien à envoyer, rien à signaler
    nbVises++;
    let sub; try { sub = JSON.parse(brut); } catch (e) { return; }
    /* (07/12/2026) LA PASTILLE N'EST PLUS COMPTÉE ICI. Le compteur notif_cpt_<id> coûtait
       une écriture à chaque notification et une autre à l'ouverture suivante (/notif-vu) :
       ~170 notifications le 11/11/2026, soit jusqu'à ~340 écritures sur un quota gratuit
       de 1 000 par jour. Le téléphone compte lui-même (sw.js, copie locale) : la charge
       ne porte plus de nombre, et un envoi n'écrit plus rien. */
    const message = JSON.stringify(base);
    try {
      const statut = await notifExpedier(sub, message, env);
      if (statut === 404 || statut === 410) {
        await env.KV.delete(nom); // abonnement mort : purgé au passage
        resultats.push({ id: nom.slice(10), statut: statut, purge: true });
      } else {
        resultats.push({ id: nom.slice(10), statut: statut });
      }
    } catch (err) {
      resultats.push({ id: nom.slice(10), erreur: String(err && err.message || err).slice(0, 120) });
    }
  };
  if (clesVisees) {
    for (const nom of clesVisees) await traiter(nom);
  } else {
    const liste = await env.KV.list({ prefix: 'notif_sub_' });
    for (const k of liste.keys) await traiter(k.name);
  }
  const envoyees = resultats.filter(r => r.statut >= 200 && r.statut < 300).length;
  return reponse({ success: true, envoyees: envoyees, abonnes: nbVises, resultats: resultats, version: VERSION });
}

/* Web Push complet : JWT VAPID (ES256) + charge chiffrée RFC 8291
   (aes128gcm). iOS n'affiche RIEN sans charge chiffrée : pas de raccourci. */
async function notifExpedier(sub, message, env) {
  // — 1. JWT VAPID, signé avec la clé privée du service —
  const origine = new URL(sub.endpoint).origin;
  const maintenant = Math.floor(Date.now() / 1000);
  const tete = octetsVersB64u(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const charge = octetsVersB64u(new TextEncoder().encode(JSON.stringify({
    aud: origine, exp: maintenant + 12 * 3600, sub: NOTIF_SUJET,
  })));
  const aSigner = tete + '.' + charge;
  const pubOctets = b64uVersOctets(env.VAPID_PUBLIC); // 65 octets : 0x04 || x || y
  const jwk = {
    kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE,
    x: octetsVersB64u(pubOctets.slice(1, 33)), y: octetsVersB64u(pubOctets.slice(33, 65)),
  };
  const clePrivee = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clePrivee, new TextEncoder().encode(aSigner));
  const jwt = aSigner + '.' + octetsVersB64u(signature);

  // — 2. Chiffrement de la charge (RFC 8291, aes128gcm) —
  const uaPub = b64uVersOctets(sub.keys.p256dh);      // clé publique du navigateur (65)
  const authSecret = b64uVersOctets(sub.keys.auth);   // secret partagé (16)
  const paire = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', paire.publicKey)); // 65
  const cleUA = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secretECDH = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: cleUA }, paire.privateKey, 256));

  const hkdf = async (sel, ikm, info, longueur) => {
    const cle = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sel, info: info }, cle, longueur * 8));
  };
  const te = (s) => new TextEncoder().encode(s);

  const ikm = await hkdf(authSecret, secretECDH, concatOctets(te('WebPush: info\0'), uaPub, asPub), 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, te('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sel, ikm, te('Content-Encoding: nonce\0'), 12);

  const clair = concatOctets(te2octets(message), new Uint8Array([2])); // 0x02 : dernier bloc
  const cleAES = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, cleAES, clair));

  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  const entete = concatOctets(sel, rs, new Uint8Array([asPub.length]), asPub);
  const corpsHTTP = concatOctets(entete, chiffre);

  // — 3. Envoi au service de push (Apple, Google, Mozilla — même norme) —
  const rep = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      'Authorization': 'vapid t=' + jwt + ', k=' + env.VAPID_PUBLIC,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'TTL': '86400',
      'Urgency': 'high',
    },
    body: corpsHTTP,
  });
  return rep.status;

  function te2octets(s) { return new TextEncoder().encode(s); }
}


/* ═══ WIDGET « PATIENTS LIB » — BOÎTE CHIFFRÉE (30/10/2026) ══════════════

   Le pense-bête (pense-bete/) chiffre SUR LE TÉLÉPHONE la liste des patients
   des 7 prochains jours, puis la dépose ici ; le widget (Scriptable) vient la
   relire et la déchiffre lui-même. La clé ne quitte jamais le téléphone et le
   widget : ce Worker ne stocke qu'une suite de caractères illisible.

   Quatre routes, toutes en POST :
   - /pb-ouvrir  { code, id, jeton } : crée la boîte. Exige un CODE du portail
                  valide (personne d'autre ne peut créer de boîte). Une seule
                  boîte par personne : l'ancienne est effacée.
   - /pb-depot   { id, jeton, c }    : remplace le contenu chiffré. Le jeton
                  d'écriture n'est connu que du téléphone ; on n'en garde ici
                  que l'empreinte SHA-256.
   - /pb-lire    { id }              : rend { c, t }. L'identifiant (128 bits
                  tirés au hasard) ne sert à rien sans la clé.
   - /pb-fermer  { id, jeton }       : efface la boîte.
   Préfixes pbw_ / pbu_ ABSENTS de CLE_VALIDE : ni /read ni /push n'y touchent. */

const PB_ID = /^[A-Za-z0-9_-]{22}$/;           // 16 octets en base64url
const PB_JETON = /^[A-Za-z0-9_-]{43}$/;        // 32 octets en base64url
const PB_MAX = 30000;                          // ~ 300 patients : large marge

async function pbBoite(corps, env) {
  const id = String(corps && corps.id || '');
  if (!PB_ID.test(id)) return { err: reponse({ success: false, error: 'Identifiant de boîte invalide' }, 400) };
  const brut = await env.KV.get('pbw_' + id);
  if (!brut) return { err: reponse({ success: false, error: 'Boîte inconnue' }, 404) };
  let b; try { b = JSON.parse(brut); } catch (e) { return { err: reponse({ success: false, error: 'Boîte illisible' }, 500) }; }
  return { id, b };
}
async function pbJetonOk(corps, b) {
  const jeton = String(corps && corps.jeton || '');
  return PB_JETON.test(jeton) && (await sha256hex(jeton)) === b.h;
}

async function pbOuvrir(corps, env) {
  const code = String(corps && corps.code == null ? '' : corps.code).trim().toUpperCase();
  const id = String(corps && corps.id || ''), jeton = String(corps && corps.jeton || '');
  if (!code) return reponse({ success: false, error: 'Code requis' }, 403);
  if (!PB_ID.test(id) || !PB_JETON.test(jeton)) return reponse({ success: false, error: 'Boîte mal formée' }, 400);
  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) return reponse({ success: false, error: 'Miroir vide' }, 503);
  let acces; try { acces = JSON.parse(accesBrut); } catch (e) { return reponse({ success: false, error: 'acces illisible' }, 500); }
  const h = await sha256hex(code);
  const u = (acces.users || []).find(x => x && x.h === h);
  if (!u) return reponse({ success: false, error: 'Code invalide' }, 403);
  const avant = await env.KV.get('pbu_' + u.id);
  if (avant && avant !== id) await env.KV.delete('pbw_' + avant);
  await env.KV.put('pbw_' + id, JSON.stringify({ h: await sha256hex(jeton), uid: u.id, c: '', t: 0 }));
  await env.KV.put('pbu_' + u.id, id);
  return reponse({ success: true, version: VERSION });
}

async function pbDepot(corps, env) {
  const { id, b, err } = await pbBoite(corps, env); if (err) return err;
  if (!(await pbJetonOk(corps, b))) return reponse({ success: false, error: 'Jeton invalide' }, 403);
  const c = String(corps.c || '');
  if (!c || c.length > PB_MAX || !/^[A-Za-z0-9_-]+$/.test(c)) return reponse({ success: false, error: 'Contenu refusé' }, 400);
  const t = Date.now();
  await env.KV.put('pbw_' + id, JSON.stringify({ h: b.h, uid: b.uid, c, t }));
  return reponse({ success: true, t, version: VERSION });
}

async function pbLire(corps, env) {
  const { b, err } = await pbBoite(corps, env); if (err) return err;
  return reponse({ success: true, c: b.c || '', t: b.t || 0, version: VERSION });
}

async function pbFermer(corps, env) {
  const { id, b, err } = await pbBoite(corps, env); if (err) return err;
  if (!(await pbJetonOk(corps, b))) return reponse({ success: false, error: 'Jeton invalide' }, 403);
  await env.KV.delete('pbw_' + id);
  if ((await env.KV.get('pbu_' + b.uid)) === id) await env.KV.delete('pbu_' + b.uid);
  return reponse({ success: true, version: VERSION });
}

/* ═══ AGENDA D'ABONNEMENT (11/11/2026) ════════════════════════════════
   POURQUOI. Chaque MAR s'abonne une fois, depuis « Mes gardes », à un
   agenda qui ne contient que SES gardes (réa, mater), ses 18h et, depuis
   le 31/12/2026 (demande des MAR), ses jours de temps partiel, ses
   récups de samedi et ses formations, en journée entière. Jamais les vacances. Le calendrier du téléphone relit l'adresse tout seul :
   un don ou un échange accepté republie le planning ici, l'agenda suit.

   LE LIEN. Le calendrier ne tape pas de code : il lit une adresse. La
   suite tirée au hasard au bout (32 caractères, 192 bits) tient lieu de
   mot de passe. Qui détient le lien voit ces jours-là de ce MAR, rien
   d'autre, et ne peut rien modifier. « Nouveau lien » rend l'ancien muet.

   CLÉS (jamais déposées par le GAS : hors CLE_VALIDE, le /push les refuse)
     agu_<ID>              le jeton du MAR, pour pouvoir lui réafficher son lien
     agj_<sha256(jeton)>   l'identité du MAR à qui appartient ce jeton

   AUCUNE donnée inventée : l'agenda est lu dans planning_{année}, tel que
   publié. Années servies : celles de `annees`, à partir de l'an dernier. */
const AGENDA_CHEMIN = /^\/agenda\/([A-Za-z0-9_-]{32})\.ics$/;
const AGENDA_LIB = { G: 'Garde réa', G2: 'Garde mater', '18': '18h', TP: 'Temps partiel', CTP: 'Temps partiel', R: 'Récup de samedi', F: 'Formation' };

function agendaJetonNeuf() {
  const o = new Uint8Array(24); crypto.getRandomValues(o);
  let b = ''; for (let i = 0; i < o.length; i++) b += String.fromCharCode(o[i]);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function agendaLien(corps, env) {
  const code = String(corps && corps.code == null ? '' : corps.code).trim().toUpperCase();
  if (!code) return reponse({ success: false, error: 'Code requis' }, 403);
  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) return reponse({ success: false, error: 'Miroir vide' }, 503);
  let acces; try { acces = JSON.parse(accesBrut); } catch (e) { return reponse({ success: false, error: 'acces illisible' }, 500); }
  const h = await sha256hex(code);
  const u = (acces.users || []).find(x => x && x.h === h);
  if (!u) return reponse({ success: false, error: 'Code invalide' }, 403);
  if (u.role === 'secretariat' || !u.id) return reponse({ success: false, error: 'Accès non autorisé pour ce rôle' }, 403);
  const id = String(u.id).toUpperCase();
  let jeton = await env.KV.get('agu_' + id);
  if (corps.nouveau === true || !jeton) {
    if (jeton) await env.KV.delete('agj_' + await sha256hex(jeton));
    jeton = agendaJetonNeuf();
    await env.KV.put('agj_' + await sha256hex(jeton), id);
    await env.KV.put('agu_' + id, jeton);
  }
  return reponse({ success: true, chemin: '/agenda/' + jeton + '.ics', version: VERSION });
}

function agendaDateIcs(iso) { return iso.replace(/-/g, ''); }
function agendaLendemain(iso) {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

async function agendaIcs(jeton, env) {
  const id = await env.KV.get('agj_' + await sha256hex(jeton));
  // Lien inconnu ou remplacé : 404, le calendrier garde ce qu'il avait sans rien ajouter.
  if (!id) return new Response('Lien inconnu', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const anDernier = new Date().getUTCFullYear() - 1;
  let annees = [];
  try {
    const a = JSON.parse((await env.KV.get('annees')) || 'null') || {};
    annees = (a.annees || []).map(x => Number(x && x.annee)).filter(y => y >= anDernier);
  } catch (e) { annees = []; }
  const evts = [];
  for (const y of annees) {
    let pl; try { pl = JSON.parse((await env.KV.get('planning_' + y)) || 'null'); } catch (e) { pl = null; }
    ((pl && pl.months) || []).forEach(m => {
      const doc = (m.doctors || []).find(d => d && String(d.id).toUpperCase() === id);
      if (!doc || !doc.days) return;
      doc.days.forEach((j, i) => {
        const jr = (m.days && m.days[i]) || {}, st = String((j && j.status) || ''), date = jr.date;
        // Un temps partiel ne se compte qu'un jour ouvré (même règle que la vue paie).
        if ((st === 'TP' || st === 'CTP') && (jr.isWeekend || jr.isFerie)) return;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return;
        // Formation la journée PUIS garde ou 18 h le soir (`form`) : les deux événements.
        if (j && j.form && st !== 'F') evts.push({ date, st: 'F' });
        if (AGENDA_LIB[st]) evts.push({ date, st });
      });
    });
  }
  const tampon = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Planning-Med//Mes gardes//FR', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', 'X-WR-CALNAME:Mes gardes', 'X-WR-TIMEZONE:Europe/Monaco',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  evts.forEach(e => {
    L.push('BEGIN:VEVENT', 'UID:' + e.date + '-' + (e.st === '18' ? 'h18' : e.st.toLowerCase()) + '@planningmedic.github.io',
      'DTSTAMP:' + tampon, 'DTSTART;VALUE=DATE:' + agendaDateIcs(e.date), 'DTEND;VALUE=DATE:' + agendaLendemain(e.date),
      'SUMMARY:' + AGENDA_LIB[e.st], 'TRANSP:TRANSPARENT', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return new Response(L.join('\r\n') + '\r\n', { status: 200, headers: {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="mes-gardes.ics"',
    'Cache-Control': 'no-cache, max-age=0',
  } });
}


/* ═══ FLUX DU PLANNING DES MAR (21/12/2026) ═════════════════════════════
   Demande d'un portail voisin (celui des IADE) : savoir quel MAR est dans
   quel secteur, sans intervention de personne. Une adresse en lecture
   seule, relue par leur portail : GET /flux-mar/<clé>.json

   CE QUI SORT — décidé par le responsable le 21/12/2026 :
     - la semaine en cours et la suivante (lundi → dimanche, heure de Monaco) ;
     - par secteur de bloc ou de réa : les INITIALES du matin et de l'après-midi ;
     - les gardes (réa, maternité) et les 18 h.
   CE QUI NE SORT JAMAIS :
     - un nom ou un identifiant : un MAR sans initiales est ignoré, jamais
       remplacé par son identifiant (qui est un nom de famille) ;
     - les consultations (CS-…, cs, cs2, cs3) ;
     - les absences et leur motif : un absent n'apparaît simplement nulle part ;
     - un code que la liste des secteurs ne connaît pas (liste blanche : seuls
       les secteurs actifs de la clé `secteurs` sortent — un code d'absence
       posé dans une demi-journée, 'V' par exemple, ne peut donc pas fuir).
   AUCUNE donnée inventée : tout est lu dans planning_{année}, tel que publié
   aux MAR, avec la même règle d'absence que planning.html (ABSENT_STATUSES).

   LA CLÉ vit dans les secrets du Worker (FLUX_MAR_CLE, 32 caractères au
   moins), jamais dans ce fichier ni dans le dépôt. Secret absent = guichet
   FERMÉ (404) : mettre ce code en ligne n'ouvre rien tant que le secret
   n'est pas posé. Changer le secret rend l'ancienne adresse muette.
   Aucune écriture au KV : le quota journalier n'est pas touché. */
const FLUX_MAR_CHEMIN = /^\/flux-mar\/([A-Za-z0-9_-]{32,64})\.json$/;
const FLUX_MAR_SEMAINES = 2;
const FLUX_MAR_ABSENTS = new Set(['RG', 'A', 'V', 'F', 'R', 'CP', 'TP', 'CTP', 'CL']);   // = ABSENT_STATUSES de planning.html
const FLUX_MAR_GARDES = { G: 'garde_rea', G2: 'garde_mater', '18': 'h18' };

function fluxPlus(iso, n) {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function fluxJourSemaine(iso) { return (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7; }   // 0 = lundi
function fluxAujourdhui(maintenant) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Monaco', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(maintenant || new Date());
}
function fluxSemaineIso(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));        // jeudi de la semaine
  const janv4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4, 12));
  return 1 + Math.round(((d - janv4) / 86400000 - 3 + ((janv4.getUTCDay() + 6) % 7)) / 7);
}
function fluxFr(iso, avecAnnee) { return iso.slice(8, 10) + (avecAnnee ? '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''); }

async function fluxMar(cle, env) {
  const refus = () => reponse({ erreur: 'refuse' }, 404);
  const attendue = String(env.FLUX_MAR_CLE || '');
  if (attendue.length < 32) return refus();                       // secret absent ou trop court : guichet fermé
  if (await sha256hex(cle) !== await sha256hex(attendue)) return refus();

  const lundi0 = fluxPlus(fluxAujourdhui(), -fluxJourSemaine(fluxAujourdhui()));
  const dates = [];
  for (let i = 0; i < 7 * FLUX_MAR_SEMAINES; i++) dates.push(fluxPlus(lundi0, i));
  const voulues = new Set(dates);

  // Secteurs : liste blanche, dans l'ordre du classeur, sans les consultations.
  let secteurs = [];
  try {
    const s = JSON.parse((await env.KV.get('secteurs')) || 'null');
    secteurs = (Array.isArray(s) ? s : (s && s.secteurs) || [])
      .filter(x => x && x.code && x.actif !== false && !/^CS(-|$)/i.test(String(x.code)));
  } catch (e) { secteurs = []; }

  // Planning : par date, les lignes de l'année de cette date ; à défaut, celles d'une année voisine.
  const parDate = {};   // date → { annee, lignes: [{ init, st, am, pm }] }
  const annees = [...new Set(dates.map(d => Number(d.slice(0, 4))))];
  for (const y of annees) {
    let pl; try { pl = JSON.parse((await env.KV.get('planning_' + y)) || 'null'); } catch (e) { pl = null; }
    ((pl && pl.months) || []).forEach(m => {
      (m.days || []).forEach((j, i) => {
        const date = String((j && j.date) || '');
        if (!voulues.has(date)) return;
        const propre = Number(date.slice(0, 4)) === y;
        if (parDate[date] && (parDate[date].propre || !propre)) return;   // déjà lue dans une meilleure source
        const lignes = [];
        (m.doctors || []).forEach(doc => {
          const init = String((doc && doc.initials) || '').trim();
          const e = doc && doc.days && doc.days[i];
          if (!init || !e) return;                                // jamais l'identifiant à la place des initiales
          lignes.push({ init, st: String(e.status || '').trim().toUpperCase(), am: String(e.morning || ''), pm: String(e.afternoon || '') });
        });
        parDate[date] = { propre, lignes };
      });
    });
  }

  const codes = new Set(secteurs.map(x => String(x.code)));
  const semaines = [];
  for (let w = 0; w < FLUX_MAR_SEMAINES; w++) {
    const jours = dates.slice(7 * w, 7 * w + 7), du = jours[0], au = jours[6];
    const grille = {};   // code → date → { matin: [], apres_midi: [] }
    secteurs.forEach(x => { grille[x.code] = {}; jours.forEach(d => { grille[x.code][d] = { matin: [], apres_midi: [] }; }); });
    const gardes = [];
    jours.forEach(d => {
      const g = { date: d, garde_rea: [], garde_mater: [], h18: [] };
      ((parDate[d] && parDate[d].lignes) || []).forEach(l => {
        if (FLUX_MAR_GARDES[l.st] && g[FLUX_MAR_GARDES[l.st]].indexOf(l.init) < 0) g[FLUX_MAR_GARDES[l.st]].push(l.init);
        if (FLUX_MAR_ABSENTS.has(l.st)) return;
        [['matin', l.am], ['apres_midi', l.pm]].forEach(([demi, val]) => {
          val.split('+').forEach(brut => {
            const code = brut.trim();
            if (!codes.has(code)) return;                         // consultation, absence, code inconnu : rien
            const caseDemi = grille[code][d][demi];
            if (caseDemi.indexOf(l.init) < 0) caseDemi.push(l.init);
          });
        });
      });
      gardes.push(g);
    });
    const occupe = (code, d) => grille[code][d].matin.length + grille[code][d].apres_midi.length > 0;
    semaines.push({
      type: 'semaine',
      titre: 'SEMAINE ' + fluxSemaineIso(du) + ' - DU ' + fluxFr(du) + ' au ' + fluxFr(au, true),
      du, au,
      secteurs: secteurs
        .filter(x => !x.optionnel || jours.some(d => occupe(x.code, d)))     // secteur optionnel : seulement s'il sert
        .map(x => ({
          code: String(x.code), nom: String(x.label || x.court || x.code),
          lignes: jours.filter(d => fluxJourSemaine(d) < 5 || occupe(x.code, d))
            .map(d => ({ date: d, matin: grille[x.code][d].matin, apres_midi: grille[x.code][d].apres_midi })),
        })),
      gardes,
    });
  }
  return reponse({ source: 'Planning des MAR (Planning-Med)', genere: new Date().toISOString(), semaines });
}


/* ═══ PLANNING DES IADE, MONTRÉ AUX MAR (21/12/2026) ════════════════════
   Le portail des IADE publie son planning de la semaine à une adresse en
   lecture seule. Le planning du jour des MAR en montre l'essentiel : quels
   IADE sont dans quel secteur, qui est du soir, de nuit, d'astreinte.

   L'ADRESSE (avec sa clé) vit dans les secrets du Worker : IADE_FLUX_URL.
   Jamais dans ce fichier, ni dans le dépôt, ni dans une page. Secret absent =
   rien n'est lu, rien n'est servi.

   UNE LECTURE PAR HEURE, pas une par MAR : la tâche planifiée relit le flux à
   la minute 7 de chaque heure (et toutes les 10 min tant que rien n'a encore
   été lu). Le résultat TRIÉ est rangé dans la clé interne `iade_jours` ; les
   pages lisent cette copie. ÉCRITURE SEULEMENT SI LE PLANNING A CHANGÉ
   (empreinte comparée) : leur feuille paraît une fois par semaine, le quota
   journalier n'est donc pas touché.

   CE QUI EST GARDÉ — décidé par le responsable le 21/12/2026 :
     - les IADE (rôle IADE) des blocs, par secteur du portail des MAR ;
     - les horaires du soir, la nuit, l'astreinte ; le week-end, la garde.
   CE QUI N'EST PAS GARDÉ : les aides-soignants, la salle de réveil (secteur
   SSPI, et dans les blocs d'orthopédie et d'ORL le poste qui porte un
   horaire : c'est leur réveil), les IADE des mid-lines, les repos, les
   remarques du bas de feuille, tout secteur inconnu.
   Leur feuille est lue sur une photo : tout ce qui n'a pas la forme attendue
   (initiales de 2 à 4 majuscules, date AAAA-MM-JJ) est écarté. */
const IADE_CLE = 'iade_jours';
const IADE_SECTEURS = [[/VISC/, 'VIS'], [/ORTHO/, 'ORT'], [/ORL/, 'ORL'], [/ENDO/, 'END'], [/MATER/, 'MAT'], [/CARDIO/, 'CI'], [/^RI$|^INTERV/, 'RI']];
const IADE_REVEIL = { ORT: true, ORL: true };

function iadeSecteur(nom) {
  const n = String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  if (/SSPI|MIDL/.test(n)) return '';
  for (const [motif, code] of IADE_SECTEURS) if (motif.test(n)) return code;
  return '';
}
function iadeInit(x) { const i = String(x == null ? '' : x).trim(); return /^[A-Z]{2,4}$/.test(i) ? i : ''; }
function iadeDate(x) { const d = String(x == null ? '' : x); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
function iadeTexte(x, max) { return String(x == null ? '' : x).replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); }

/* Du flux des IADE (tel que publié) à ce que les pages affichent. Fonction pure. */
function iadeTrier(flux) {
  const jours = {};
  const jour = d => (jours[d] = jours[d] || { s: {}, sal: {}, note: {}, soir: [], nuit: [], ast: [], garde: [], astj: [] });
  const ajoute = (liste, i) => { if (i && liste.indexOf(i) < 0) liste.push(i); };
  ((flux && flux.semaines) || []).forEach(sem => {
    ((sem && sem.secteurs) || []).forEach(sec => {
      const code = iadeSecteur(sec && sec.nom);
      if (!code) return;
      ((sec && sec.lignes) || []).forEach(l => {
        const d = iadeDate(l && l.date); if (!d) return;
        const J = jour(d);
        ((l && l.postes) || []).forEach(p => {
          const i = iadeInit(p && p.initiales);
          if (!i || String((p && p.role) || '').toUpperCase() !== 'IADE') return;
          const h = iadeTexte(p.horaire, 24);
          if (h && IADE_REVEIL[code]) return;                       // poste à horaire de ces blocs = leur salle de réveil
          const liste = (J.s[code] = J.s[code] || []);
          if (liste.some(x => x.i === i)) return;
          const o = { i };
          if (p.surlignage === 'bleu') o.p = 1;                      // s'occupe de la pédiatrie
          if (p.surlignage === 'jaune') o.l = 1;                     // journée de 9 h 22
          if (h) o.h = h;
          liste.push(o);
        });
        const sal = iadeTexte(l.salles, 16), note = iadeTexte(l.note, 60);
        if (sal) J.sal[code] = sal;
        if (note) J.note[code] = note;
      });
    });
    ((sem && sem.horaires) || []).forEach(h => {
      const nom = iadeTexte(h && h.nom, 24);
      ((h && h.lignes) || []).forEach(l => {
        const d = iadeDate(l && l.date), i = iadeInit(l && l.initiales); if (!d || !i) return;
        const J = jour(d);
        if (/^nuit/i.test(nom)) ajoute(J.nuit, i);
        else if (/^astreinte/i.test(nom)) ajoute(J.ast, i);
        else if (/^\d/.test(nom) && !J.soir.some(x => x.i === i)) J.soir.push({ i, h: nom.split('/')[0].toLowerCase() });
      });
    });
    ((sem && sem.week_end) || []).forEach(w => {
      const d = iadeDate(w && w.date); if (!d) return;
      const J = jour(d);
      ajoute(J.garde, iadeInit(w.garde)); ajoute(J.nuit, iadeInit(w.nuit));
      ajoute(J.astj, iadeInit(w.astreinte_jour)); ajoute(J.ast, iadeInit(w.astreinte_nuit));
    });
  });
  // Un jour sans personne n'est pas gardé.
  Object.keys(jours).forEach(d => { const J = jours[d];
    if (!Object.keys(J.s).some(c => J.s[c].length) && !(J.soir.length + J.nuit.length + J.ast.length + J.garde.length + J.astj.length)) delete jours[d]; });
  return jours;
}

/* Relit le flux et range la copie triée — une écriture seulement si elle a changé. */
async function iadeRafraichir(env) {
  const adresse = String(env.IADE_FLUX_URL || '');
  if (!/^https:\/\//.test(adresse)) return 'ferme';
  let flux;
  try {
    const options = (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? { signal: AbortSignal.timeout(15000) } : {};
    const r = await fetch(adresse, options);
    flux = await r.json();
  } catch (e) { return 'echec'; }
  if (!flux || !Array.isArray(flux.semaines)) return 'echec';       // clé refusée, panne : on garde la copie précédente
  const jours = iadeTrier(flux);
  const e = await sha256hex(JSON.stringify(jours));
  let ancien = null; try { ancien = JSON.parse((await env.KV.get(IADE_CLE)) || 'null'); } catch (x) { ancien = null; }
  if (ancien && ancien.e === e) return 'inchange';
  await env.KV.put(IADE_CLE, JSON.stringify({ e, t: Date.now(), jours }));
  return 'ecrit';
}

async function iadeHorloge(env, quand) {
  if (!env.IADE_FLUX_URL) return 'ferme';
  const minute = new Date(quand || Date.now()).getUTCMinutes();
  if (minute === 7) return iadeRafraichir(env);
  if (minute % 10 === 0 && !(await env.KV.get(IADE_CLE))) return iadeRafraichir(env);   // rien encore lu : nouvel essai
  return 'attente';
}

async function iadeLire(corps, env) {
  const code = String(corps && corps.code == null ? '' : corps.code).trim().toUpperCase();
  if (!code) return reponse({ success: false, error: 'Code requis' }, 403);
  const accesBrut = await env.KV.get('acces');
  if (!accesBrut) return reponse({ success: false, error: 'Miroir vide' }, 503);
  let acces; try { acces = JSON.parse(accesBrut); } catch (e) { return reponse({ success: false, error: 'acces illisible' }, 500); }
  const h = await sha256hex(code);
  const u = (acces.users || []).find(x => x && x.h === h);
  if (!u) return reponse({ success: false, error: 'Code invalide' }, 403);
  if (u.role === 'secretariat') return reponse({ success: false, error: 'Accès non autorisé pour ce rôle' }, 403);
  let v = null; try { v = JSON.parse((await env.KV.get(IADE_CLE)) || 'null'); } catch (e) { v = null; }
  return reponse({ success: true, jours: (v && v.jours) || {}, t: (v && v.t) || 0, version: VERSION });
}
