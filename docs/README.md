# Planning-Med — carte du dépôt

Système web de gestion pour le service d'anesthésie-réanimation du **un service hospitalier** : planning des gardes (équité annuelle), planning quotidien, consultations, contrôle d'absence, portail/Dashboard, veille bibliographique, comptes rendus, et le **module libéral (en service)**. ~23 MARs.

**Le dépôt (branche `main`) est la seule source de vérité.** Tout — code, pages, documents de travail et de conception — vit ici et se lit/s'édite directement.

---

## Où vit quoi

### Racine — l'application (servie par GitHub Pages, ne pas déplacer)
| Fichier | Rôle |
|---|---|
| `index.html` | **Portail** personnel du MAR — le seul carrefour : toutes les autres pages s'ouvrent depuis ses tuiles |
| `admin.html` | Interface **comité** (PC) : planning, équipe, affectations, équité, statuts |
| `maintenance.html` | Outils de **maintenance** (téléphone d'abord) : diagnostic, cache, renvoi des codes — tuile réservée `maintenance`, le serveur contrôle la même clé |
| `planning.html` | **Planning** de l'équipe (vue MAR) |
| `indispos.html` | Saisie des **indisponibilités** et souhaits de garde |
| `absences.html` | **Mes consultations** — consultations du MAR et ses absences (réservée aux MAR ; le secrétariat passe par `prise-consultation.html`) |
| `staff.html` | **Staff Vacances** : pose des vacances et formations en réunion (groupes A/B/C) |
| `suivi-liberal.html` | **Suivi des 30 %** — position de chacun par axe, à partir du relevé mensuel |
| `crh.html` | Générateur de **comptes rendus de réanimation** (accès nominatif restreint) |
| `sw.js`, `manifest.webmanifest`, `assets/` | PWA (service worker : pages demandées au réseau d'abord, dernière version gardée pour le hors-réseau ; images et polices en copie ; scripts et feuilles de style en copie tant que le numéro de version du site n'a pas changé, redemandés au réseau après une publication, la copie restant le secours — banc : `banc_sw_scripts.js` ; icônes) |
| `acr/` | **Outil ACR** (arrêt cardiaque) — page **autonome**, sans code ni serveur, ouverte à tout médecin : sa propre application installable (`manifest.webmanifest`, périmètre `/acr/`) et son propre service worker (`sw.js`, hors réseau). Valeurs modifiables en tête du script de `index.html`. Banc : `banc_acr.js` |

### docs/ — documentation & documents de travail
| Fichier | Rôle |
|---|---|
| `CONTEXTE-Planning-Med.md` | État actuel, architecture, méthode de travail — **à lire en premier** (court) |
| `roadmap.html` | **Roadmap de pilotage** — vue courte et lisible : échéancier, chantiers en cours, règles à ne jamais casser |
| `ROADMAP-Planning-Med.md` | À faire, pièges, écarté, journal récent |
| `HISTORIQUE-Planning-Med.md` | Archive : le récit daté de tout ce qui a été fait (31/08 → 15/11/2026), pas à lire pour travailler |
| `guide-technique.html` | **La référence interne** : architecture, wizards, déploiement, sécurité, dépannage |
| `guide-fichier-maitre.html` | Les onglets du classeur, famille par famille, colonne par colonne |
| `guide-comite.html` | Aide du comité (page `admin.html`) |
| `guide-mar.html` | Guide du MAR : portail, planning, indispos, consultations |
| `guide-liberal.html` | Mode d'emploi de l'**outil** du module libéral |
| `si-ca-tombe.html` | **Urgence, pour le comité** : l'interface ne répond plus, faire tourner le service sans elle |
| `reprise.html` | **Continuité** : accès, propriété, sauvegardes, réparations — à lire si le responsable n'est plus joignable |
| `annee-suivante.html` | **Le pas à pas annuel du responsable** : campagne, staff, calcul des gardes, clôture (dates de 2028) |
| `sauvegarde-compte-perso.md` | Installation de la sauvegarde hors-compte (dimanche 5 h) |
| `VEILLE_CFG-mode-emploi.md` | Pilotage de la veille biblio (onglet `VEILLE_CFG`) |
| `staff_gardes_demographie.html` | Simulation démographique de la charge de gardes (2026-2050) |
| `maquette-export-excel-secteurs.xlsx` | Maquette de l'export Excel par grand secteur (nouvel établissement) |
| `module-liberal/` | Le **module libéral** (voir ci-dessous) |

#### docs/module-liberal/
| Fichier | Rôle |
|---|---|
| `estimateur-liberal.html` | ⚠️ **Outil de production** malgré son nom : cotation, devis, déclaration d'intervention. C'est la cible de la tuile Libéral du Dashboard. |
| `guide_liberal_MAR.html` | Guide **métier** : comment fonctionne l'activité libérale (cartes, dépassements, règle des 30 %) |
| `module_liberal_conception.md` | Document de conception (règle des 30 % par axe, lots) |
| 
| `ccam_actes.json` | Index CCAM (v84) : libellés officiels et tarifs d'anesthésie, activité 4 |
| `tests/` | Tests JS du module |

### gas/ — backend Google Apps Script
`code.gs`, `Indispos.gs` (le routeur : doGet/doPost, checkCode, la table des actions — leur nombre exact est figé par `banc/banc_contrat_routeur.js`), `gardes.gs`, `indisponibilites.gs`, `temps_partiel.gs`, `equipe.gs`, `diagnostic.gs` (15/09/2026 : les fonctions métier sorties d'Indispos.gs, un fichier par sujet), `generateur_gardes.gs`, `setup_annee.gs`, `portail.gs`, `miroir.gs`, `journal.gs`, `veille.gs`, `echanges.gs` + `appsscript.json`. **`dev.gs` ne se recopie pas** (14/09/2026) : douze fonctions de test manuel sorties des fichiers de production, gardées dans le dépôt pour un développeur, jamais déployées. **Deux fichiers de l'éditeur vivent ailleurs** : `sauvegarde.gs` (racine du dépôt) et `dispo_jour.gs` (= `partage/dispo_jour.js`). La liste exacte des fichiers de l'éditeur (17 fichiers de code au 27/11/2026) est `livreur/carte.json` ; `gas/README.md` en raconte l'origine.
**Le dépôt fait foi à 100 %** : toute modif d'un `.gs` doit exister ici, puis être recopiée dans l'éditeur Apps Script **et redéployée** (sinon perdue à la prochaine recopie, ou sans effet).
⚠️ `portail.gs` porte le portail, **tout le module libéral**, la veille et la configuration des secteurs. `Indispos.gs` porte le routeur d'API, le contrôle d'absence et le verrou d'écriture.

### docs/JOURNAL-Planning-Med.md — le journal des décisions
Les 162 récits datés qui vivaient en commentaires dans le code (pourquoi, mesures, cas réels) sont ici, fichier par fichier, dans l'ordre du code ; chaque emplacement d'origine garde une ligne datée avec le renvoi « récit : §n » (15/09/2026, chantier 10).

### partage/ — ce que les pages ont en commun, écrit une fois
`session.js` (où vit le code d'accès), `dispo_jour.js` (tri des disponibles, même source que le serveur), `portail.js` (14/09/2026 : adresse du miroir et `miroirRead` unique — les pages le rejoignent une par une, `staff.html` la première). Chargés par `<script src>` ; le banc les exécute tels quels.

### simulateur/ — banc d'essai de l'algorithme de gardes
Scripts Node (scénarios, harness, analyses) + expériences. Campagne de référence : **400 années simulées** (20 scénarios × 20 ans).

---

## Architecture (rappel)
Google Sheets (données) → fichiers GAS (`/exec`) → sortie web. Les JSON publiés (`planning_{Y}.json`, `affectations_{Y}.json`) sont servis depuis un dossier Google Drive privé « Planning-Med-JSON », **jamais** depuis GitHub Pages : aucune donnée de planning ne touche le dépôt public.
