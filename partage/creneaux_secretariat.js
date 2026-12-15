/* ═══════════════════════════════════════════════════════════════════════
   CRÉNEAUX SECRÉTARIAT — logique PURE, sans page ni réseau (07/10/2026)
   ═══════════════════════════════════════════════════════════════════════

   LE CIRCUIT. Un patient libéral se présente au secrétariat : « je suis opéré
   le 2 novembre en endoscopie, je viens prendre ma consultation ». La
   secrétaire saisit la date et le secteur ; l'outil propose les créneaux de
   consultation qui conviennent.

   UN CRÉNEAU CONVIENT SI, ET SEULEMENT SI :
     1. c'est une consultation du secteur demandé, ou une consultation
        polyvalente (rare : elles vont en général aux MARs hors libéral) ;
     2. délai médico-légal : AU MOINS 48 h et AU PLUS 1 mois avant le jour de
        l'intervention (07/10/2026, le responsable) — et pas avant aujourd'hui.
        48 h = au plus tard l'avant-veille (l'heure du geste n'est pas connue).
        1 mois = même quantième le mois précédent (31 mars → 28/29 février) ;
     3. le médecin est membre du groupement libéral ;
     4. le médecin est PRÉSENT le jour de la consultation ;
     5. le médecin est PRÉSENT le jour de l'intervention.

   L'ORDRE PROPOSÉ (revu le 10/12/2026, même règle que l'onglet Consultations
   du comité) :
     · d'abord les médecins PLACÉS dans le secteur demandé LE JOUR DE
       L'INTERVENTION (planning du jour, sinon affectation du mois — c'est
       `secteurLe` qui le dit ; à défaut, le secteur d'affectation `secteurDe`) ;
     · ensuite seulement les médecins placés ailleurs ce jour-là ;
     · dans chaque groupe, du plus grand écart à la règle des 30 % au plus
       petit — reçu sous forme de RANG (1 = passe en premier), jamais d'un
       montant : la vue secrétariat ne doit contenir aucun chiffre libéral.

   LES RECOMMANDÉS (10/12/2026). Au plus 3 créneaux à proposer en premier,
   tous de MÉDECINS DIFFÉRENTS et de JOURS DIFFÉRENTS (répartit les patients
   sans rien compter : l'outil oriente, l'agenda reste dans HM). Ordre :
     1. placé dans le secteur le jour de la consultation ET le jour du bloc ;
     2. placé dans le secteur le jour du bloc seulement ;
     3. le rang ; 4. la date la plus proche.
   Une fois choisis, ils sont rendus dans l'ordre des dates.

   HORIZON. Les absences ne sont connues que sur la fenêtre `jours`. Une
   intervention hors de cette fenêtre est REFUSÉE avec un motif : sans
   absences connues, tout le monde paraîtrait présent — le faux « disponible »
   que l'outil doit éviter.

   ENTRÉE (ctx) :
     aujourdhui     'AAAA-MM-JJ'
     jours          ['AAAA-MM-JJ', …]  jours ouvrés dont les absences sont connues
     consultations  [{date, per:'am'|'pm', cs:'CS-END', mar}]
     absences       {mar: ['AAAA-MM-JJ', …]}   (ou [{d:'AAAA-MM-JJ'}])
     groupement     {mar: true}
     secteurDe      {mar: 'END'}       secteur d'affectation du médecin (repli)
     secteurLe      function(mar, date) → 'END' | ['END','VIS'] | ''   (facultatif)
                    secteur(s) du bloc où le médecin est placé ce jour-là
     rang           {mar: 1}           ordre de priorité (absent = en dernier)
   SORTIE :
     {erreur:'format'|'hors_horizon'|'secteur'|'delai_court', …}
     ou {auPlusTot, auPlusTard,
         enSecteur:[{mar, secteurBloc:[…], creneaux:[{date, per, cs, secteurConsult}]}],
         autresSecteurs:[…],
         recommandes:[{mar, date, per, cs, secteurConsult}]   (≤ 3)
         parDate:{enSecteur:[{mar, date, per, cs, secteurConsult}], autresSecteurs:[…],
                  absents:[…]}}   (15/12/2026) médecin absent le jour de l'intervention :
                  conditions 1 à 4 remplies, la 5 non — jamais recommandé, montré à part
                  (« patient à confier à un collègue »)
   ═══════════════════════════════════════════════════════════════════════ */
var CRENEAUX_SECRETARIAT = (function () {
  var SECTEURS = {
    END: { libelle: 'Endoscopie',    cs: 'CS-END' },
    VIS: { libelle: 'Viscéral',      cs: 'CS-VIS' },
    ORL: { libelle: 'ORL',           cs: 'CS-ORL' },
    ORT: { libelle: 'Orthopédie',    cs: 'CS-ORT' },
    MAT: { libelle: 'Maternité',     cs: 'CS-MAT' },
    CI:  { libelle: 'Cardio interv.', cs: 'CS-CI'  }
  };
  var CS_POLY = 'CS-POLY';
  var DELAI_MIN_JOURS = 2;   // 48 h
  var DELAI_MAX_MOIS  = 1;

  function _iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // Bornes de la consultation pour une intervention donnée : [auPlusTot, auPlusTard].
  function bornes(dateIntervention) {
    var p = dateIntervention.split('-').map(Number);
    var tard = new Date(p[0], p[1] - 1, p[2] - DELAI_MIN_JOURS, 12);
    var dernierDuMois = new Date(p[0], p[1] - 1 - DELAI_MAX_MOIS + 1, 0, 12).getDate();
    var tot = new Date(p[0], p[1] - 1 - DELAI_MAX_MOIS, Math.min(p[2], dernierDuMois), 12);
    return { auPlusTot: _iso(tot), auPlusTard: _iso(tard) };
  }

  function _absSet(liste) {
    var s = {};
    (liste || []).forEach(function (a) { s[typeof a === 'string' ? a : (a && a.d)] = true; });
    return s;
  }

  function proposer(dateIntervention, secteur, ctx) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIntervention || ''))) return { erreur: 'format' };
    var sect = SECTEURS[secteur];
    if (!sect) return { erreur: 'secteur' };
    var jours = ctx.jours || [];
    if (jours.indexOf(dateIntervention) < 0) {
      return { erreur: 'hors_horizon', premier: jours[0] || null, dernier: jours[jours.length - 1] || null };
    }
    var b = bornes(dateIntervention);
    if (b.auPlusTard < ctx.aujourdhui) return { erreur: 'delai_court', auPlusTard: b.auPlusTard };
    var csAdmis = {}; csAdmis[sect.cs] = true; csAdmis[CS_POLY] = true;
    var abs = {};
    var absentLe = function (mar, d) {
      if (!abs[mar]) abs[mar] = _absSet((ctx.absences || {})[mar]);
      return !!abs[mar][d];
    };
    var parMar = {}, parAbs = {};
    (ctx.consultations || []).forEach(function (c) {
      if (!c || !csAdmis[c.cs]) return;                                   // 1
      if (c.date > b.auPlusTard || c.date < b.auPlusTot) return;          // 2
      if (c.date < ctx.aujourdhui) return;
      if (!(ctx.groupement || {})[c.mar]) return;                         // 3
      if (absentLe(c.mar, c.date)) return;                                // 4
      if (absentLe(c.mar, dateIntervention)) {                            // 5
        (parAbs[c.mar] = parAbs[c.mar] || []).push({ date: c.date, per: c.per, cs: c.cs });   // à part : patient à confier
        return;
      }
      (parMar[c.mar] = parMar[c.mar] || []).push({ date: c.date, per: c.per, cs: c.cs });
    });
    var rang = ctx.rang || {};
    var r = function (m) { return (typeof rang[m] === 'number') ? rang[m] : 1e9; };
    var liste = Object.keys(parMar).map(function (m) {
      parMar[m].sort(function (a, b) {
        return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.per === 'am' ? -1 : 1);
      });
      return { mar: m, creneaux: parMar[m] };
    }).sort(function (a, b) { return (r(a.mar) - r(b.mar)) || (a.mar < b.mar ? -1 : 1); });
    // Secteur(s) du bloc ce jour-là : planning (secteurLe), sinon affectation.
    var sd = ctx.secteurDe || {};
    var secteursLe = function (m, d) {
      var v = (typeof ctx.secteurLe === 'function') ? ctx.secteurLe(m, d) : sd[m];
      return (Array.isArray(v) ? v : [v]).map(function (x) { return String(x || '').toUpperCase(); }).filter(Boolean);
    };
    var dans = function (m, d) { return secteursLe(m, d).indexOf(secteur) > -1; };
    liste.forEach(function (x) {
      x.secteurBloc = secteursLe(x.mar, dateIntervention);
      x.creneaux.forEach(function (c) { c.secteurConsult = dans(x.mar, c.date); });
    });
    var enSecteur = liste.filter(function (x) { return x.secteurBloc.indexOf(secteur) > -1; });
    var autres    = liste.filter(function (x) { return x.secteurBloc.indexOf(secteur) < 0; });
    var aplat = function (l) {
      var t = [];
      l.forEach(function (x) { x.creneaux.forEach(function (c) {
        t.push({ mar: x.mar, date: c.date, per: c.per, cs: c.cs, secteurConsult: c.secteurConsult });
      }); });
      return t;
    };
    var parDate = function (l) {
      return aplat(l).sort(function (a, b) {
        return a.date < b.date ? -1 : a.date > b.date ? 1 : a.per !== b.per ? (a.per === 'am' ? -1 : 1) : (r(a.mar) - r(b.mar));
      });
    };
    // Recommandés : 3 au plus, médecins différents, jours différents.
    var vivier = aplat(enSecteur.length ? enSecteur : autres).sort(function (a, b) {
      return (b.secteurConsult - a.secteurConsult) || (r(a.mar) - r(b.mar)) ||
             (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.per === 'am' ? -1 : 1));
    });
    var reco = [], vusM = {}, vusD = {};
    vivier.forEach(function (c) {
      if (reco.length >= 3 || vusM[c.mar] || vusD[c.date]) return;
      vusM[c.mar] = vusD[c.date] = true; reco.push(c);
    });
    reco.sort(function (a, b) { return a.date < b.date ? -1 : 1; });   // affichés dans l'ordre des dates
    // (15/12/2026) Médecin ABSENT le jour de l'intervention : jamais recommandé, gardé à part
    // (« patient à confier à un collègue ») pour que la secrétaire voie toutes les consultations.
    var absents = [];
    Object.keys(parAbs).forEach(function (m) { parAbs[m].forEach(function (c) {
      absents.push({ mar: m, date: c.date, per: c.per, cs: c.cs, secteurConsult: dans(m, c.date) });
    }); });
    absents.sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : a.per !== b.per ? (a.per === 'am' ? -1 : 1) : (r(a.mar) - r(b.mar));
    });
    return {
      auPlusTot: b.auPlusTot, auPlusTard: b.auPlusTard,
      enSecteur: enSecteur, autresSecteurs: autres,
      recommandes: reco,
      parDate: { enSecteur: parDate(enSecteur), autresSecteurs: parDate(autres), absents: absents }
    };
  }

  return { SECTEURS: SECTEURS, CS_POLY: CS_POLY, bornes: bornes, proposer: proposer };
})();
if (typeof module !== 'undefined') module.exports = CRENEAUX_SECRETARIAT;
