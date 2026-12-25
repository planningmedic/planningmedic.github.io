/* ═══ BANC — LE W1 SE TERMINE SUR LE STAFF, SANS ENVOI DE CODES ═══
   Retrait du 10/09/2026. Le W1 finissait par un mail à chaque MAR portant
   trois choses : le code d'accès, le récap des congés posés au staff, et
   l'annonce de l'ouverture de la saisie. Les trois ont perdu leur objet — le
   code des indispos est celui du portail, les VAC/FORM verrouillés se
   relisent dans « Mes indispos », et l'annonce se fait de vive voix puisque
   le staff est en séance à ce moment précis.

   Ce que ce scénario protège, c'est la confusion qui a failli se produire en
   décidant : croire que c'était l'envoi qui OUVRAIT la saisie. Il ne l'a
   jamais fait. L'ouverture est écrite deux étapes plus tôt, par
   setIndisposYear. Le premier bloc l'exécute pour de vrai sur un classeur
   simulé : si un jour quelqu'un déplace cette écriture, le banc tombe ici
   AVANT la mise en ligne, et pas en octobre devant 23 MAR qui ne voient
   pas la tuile s'ouvrir. */
const vm = require('vm'), fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const { Classeur } = require('./stubs');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 190) : '')); } };

const GAS = require('./stubs').sourceGasTout() /* (15/09) Indispos.gs découpé : tout le code serveur métier */;
const ADMIN = fs.readFileSync('../admin.html', 'utf8');

/* Découpe d'un bloc routeur par appariement d'accolades — même procédé que
   banc_codes_acces.js : rien n'est recopié, c'est le fichier livré qui parle. */
/* (15/09/2026) Le bloc routeur est devenu une fonction _act_<nom> : on rend sa source. */
function extraireBloc(marque) { return require('./stubs').blocAction(marque); }

console.log('\n═══ 1. L\'ouverture de la saisie ne dépend d\'AUCUN mail ═══');
{
  const cl = new Classeur();
  cl.ajouter('CONFIG', [['CLE', 'VALEUR'], ['ANNEE_ACTIVE', 2026]]);
  const bloc = extraireBloc("if (action === 'setIndisposYear')");
  const sortie = [];
  const ctx = vm.createContext({
    action: 'setIndisposYear', user: { role: 'admin' }, payload: { year: 2027 },
    SpreadsheetApp: { getActiveSpreadsheet: () => cl },
    ContentService: { createTextOutput: t => ({ setMimeType: () => sortie.push(JSON.parse(t)) }), MimeType: { JSON: 'json' } },
    _droitResponsable_: () => true, /* (20/11/2026) porte du responsable : ouverte ici (banc_annuel_responsable.js la teste) */ 
    _deny: () => sortie.push({ deny: true }), _error: m => sortie.push({ error: m }),
    _configReset_: () => {}, logAction: () => {},
    Number, String, Error, Date,
    /* (11/10/2026) l'ouverture pose aussi la date limite de saisie (banc_fin_saisie.js) */
    Utilities: { formatDate: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') },
  });
  ctx.globalThis = ctx;
  vm.runInContext(require('./stubs').extraireFonction(require('path').join(__dirname, '..', 'gas', 'indisponibilites.gs'), '_dernierVendrediOctobre_'), ctx);
  /* (15/09/2026) Le bloc est une fonction _act_setIndisposYear(R) : on la définit puis on l'appelle avec la requête. */
  vm.runInContext(bloc + "\n_act_setIndisposYear({ e: { parameter: {} }, payload, action, code: payload.code, user });", ctx);

  const config = cl.getSheetByName('CONFIG').lignes;
  const ligne = config.find(l => String(l[0]).trim() === 'INDISPOS_ACTIVE');
  V('setIndisposYear existe toujours et répond', sortie.length === 1 && sortie[0].success === true, sortie);
  V('INDISPOS_ACTIVE est écrite au classeur', !!ligne, config);
  V('elle porte bien 2027', ligne && Number(ligne[1]) === 2027, ligne);
  V('ANNEE_ACTIVE n\'a pas bougé', Number(config.find(l => l[0] === 'ANNEE_ACTIVE')[1]) === 2026);
}

console.log('\n═══ 2. Le serveur ne sait plus envoyer de codes en fin de W1 ═══');
{
  V('aucun routeur sendCodesWithRecap dans le fichier livré',
    !/if\s*\(\s*action\s*===\s*'sendCodesWithRecap'\s*\)/.test(GAS));
  V('renderRecapMailBlocks_ est partie avec (plus aucun appelant)',
    !/function\s+renderRecapMailBlocks_/.test(GAS));
  /* Les envois qui RESTENT légitimes ne doivent pas avoir été emportés. */
  V('resetCodeMar est toujours là (outil de Maintenance)',
    /"resetCodeMar"\s*:\s*\{ role:/.test(GAS));   // (15/09) le routeur est une table
  V('sendCodesMar est toujours là (arrivée d\'un nouveau MAR)',
    /"sendCodesMar"\s*:\s*\{ role:/.test(GAS));   // (15/09) le routeur est une table
}

console.log('\n═══ 3. L\'écran : cinq étapes, la dernière est le staff ═══');
(async () => {
  const vc = new VirtualConsole();
  const dom = new JSDOM(ADMIN, { runScripts: 'dangerously', virtualConsole: vc,
    url: 'https://planningmedic.github.io/admin.html', pretendToBeVisual: true, beforeParse(win) { win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'portail.js'), 'utf8')); win.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'partage', 'rendu_equite.js'), 'utf8')); }   /* (14/09/2026) le socle, comme le vrai site */ });
  const w = dom.window;
  await new Promise(r => setTimeout(r, 500));

  const pastilles = w.document.querySelectorAll('#wizardOverlay .wizard-step');
  V('cinq pastilles d\'étapes, plus six', pastilles.length === 5, pastilles.length);
  V('plus de pastille « Codes »', !/wizStep5|>Codes</.test(ADMIN));

  /* Le geste : on se place sur l'étape du staff et on clique « Le staff est
     terminé ». Aucun appel réseau ne doit partir, et l'écran de fin doit
     s'afficher — c'est lui qui vivait dans la fonction d'envoi. */
  let appels = 0;
  w.fetch = async () => { appels++; return { ok: true, json: async () => ({ success: true }) }; };
  w.eval('YEAR = 2026; wizCurrentStep = 4; window._wizStaffConfirmed = false; renderWizStep(); updateWizNav();');

  const suivant = w.document.getElementById('wizNextBtn');
  V('le bouton Suivant est masqué sur la dernière étape', suivant.style.display === 'none', suivant.style.display);

  /* (25/12/2026) ASSISTANT FERMÉ AVANT LA FIN DU STAFF, PUIS ROUVERT. Il se verrouillait dès l'onglet
     INDISPOS créé : le bouton « Le staff est terminé » devenait introuvable, donc la saisie ne s'ouvrait jamais. */
  const rouvrir = async status => {
    w.__status = status; w.eval('closeWizard(); api = async function (p) { return p.action === "getStatus" ? { success: true, status: __status } : { success: true, periodes: [], groupes: { A: [], B: [], C: [] } }; }; _assistantAutorise = function(){ return true; };');
    await w.eval('openWizard()'); return w.document.getElementById('wizBody').textContent; };
  const repris = await rouvrir({ indisposN1Exists: true, staffN1Fait: false, gardesN1Generated: false });
  V('rouvert avant la fin du staff : l\'assistant revient au staff, bouton « Le staff est terminé » compris', /Le staff est terminé/.test(repris) && /saisie des MAR est encore fermée/.test(repris), repris.slice(0, 200));
  V('…sans pouvoir revenir sur les étapes déjà faites', w.document.getElementById('wizBackBtn').style.visibility === 'hidden');
  V('rouvert après la fin du staff : verrouillé', /déjà démarrée/.test(await rouvrir({ indisposN1Exists: true, staffN1Fait: true })));
  V('serveur d\'avant la mise à jour (champ absent) : verrouillé comme avant', /déjà démarrée/.test(await rouvrir({ indisposN1Exists: true })));
  w.eval('wizCurrentStep = 4; window._wizStaffConfirmed = false; renderWizStep(); updateWizNav();');

  /* (09/12/2026) Le bouton déclare désormais le staff tenu au serveur (action staffTermine) :
     c'est ce qui ouvre les temps partiels de la campagne. UN appel, et un seul. */
  const corpsEnvoyes = [];
  w.__staffRep = { success: true, annee: 2027 };
  w.__staffAppels = corpsEnvoyes;
  w.eval('api = async function (p) { __staffAppels.push(p.action); return __staffRep; };');   // la file d'appels de la page a son propre banc
  await w.eval('wizConfirmStaff()');
  const corps = w.document.getElementById('wizBody').innerHTML;
  V('l\'écran de fin s\'affiche', /Année 2027 initialisée/.test(corps), corps.slice(0, 120));
  V('il rappelle que INDISPOS_ACTIVE est passée à 2027', /INDISPOS_ACTIVE\s*→\s*2027/.test(corps));
  V('il ne parle plus de codes envoyés', !/code\(s\) envoyés|codes? par email/i.test(corps));
  V('il rappelle d\'annoncer l\'ouverture de vive voix', /annoncez-le au staff/i.test(corps));
  V('UN seul appel part : la déclaration du staff tenu', corpsEnvoyes.length === 1 && corpsEnvoyes[0] === 'staffTermine' && appels === 0, { appels, corpsEnvoyes });
  V('l\'écran de fin annonce l\'ouverture de la saisie, temps partiels compris', /La saisie est ouverte : indisponibilités, souhaits et jours de temps partiel \(sur les jours qui restent verts\)/.test(corps));
  /* Contre-épreuve : le serveur ne confirme pas → pas d'écran de fin, le comité n'est pas trompé. */
  w.eval('wizCurrentStep = 4; window._wizStaffConfirmed = false; renderWizStep(); updateWizNav();');
  w.__staffRep = { success: false, error: 'Aucune campagne ouverte' };
  await w.eval('wizConfirmStaff()');
  V('serveur en refus : l\'écran de fin ne s\'affiche pas', !/initialisée/.test(w.document.getElementById('wizBody').innerHTML) && w.eval('window._wizStaffConfirmed') === false);
  w.eval('window._wizStaffConfirmed = true; clearTimeout(_wizStaffPollTimer);');   // l'étape rejouée a réarmé son suivi : on l'éteint
  V('le staff reste confirmé', w.eval('window._wizStaffConfirmed') === true);

  console.log('\n═══ 4. Plus aucune trace de l\'envoi dans la page ═══');
  V('aucun appel à l\'action sendCodesWithRecap', !ADMIN.includes("action:'sendCodesWithRecap'"));
  V('la tuile ne promet plus d\'envoyer les codes', !/configurer les vacances et envoyer les codes/.test(ADMIN));
  V('la promesse fausse de verrouillage a disparu',
    !/seront <strong>verrouillés<\/strong>/.test(ADMIN));

  console.log(`\n  ${ok} vérifications OK, ${ko} en échec`);
  if (ko) process.exit(1);
  process.exit(0);   // (09/12/2026) l'étape du staff rejouée réarme son suivi de 30 s : on ne l'attend pas
})();
