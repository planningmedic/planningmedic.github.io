/* ═══════════════════════════════════════════════════════════════════════
   EXPORT CPA — lecture de l'export hebdomadaire des salles de CPA (26/11/2026)
   Logique PURE, sans page ni réseau : reçoit les lignes du tableur (tableau
   de tableaux, 1re ligne = titres) et rend ce qui part au serveur.

   GARDÉ, pour chaque rendez-vous au régime Libéral : jour et demi-journée de
   consultation, numéro de salle, secteur, date opératoire. RIEN D'AUTRE : ni
   nom, ni heure, ni type d'intervention ne sortent de cette fonction.
   Les colonnes sont trouvées par leur TITRE, jamais par leur position.

   Secteur = agenda du CPA → secteur du planning (validé le 26/11/2026) :
     Endoscopie, Pneumo → END · Viscérale, Urologie → VIS · Ortho, Rachis et
     prothèses → ORT · ORL/Ophtalmo → ORL · Radio et Cardio interventionnelle
     → INTER · Maternité → MAT.
   (27/11/2026) Agenda sans secteur (ex. « Consultation UB Pré-anesthésie ») : on prend
   le secteur de la salle cette demi-journée-là, d'après TOUS ses rendez-vous (publics
   compris), s'il n'y en a qu'un. Sinon (salle mixte ou vide), compté à part.
   (02/12/2026) Matin = rendez-vous AVANT 12 h (et non plus 13 h) : les consultations d'endo
   de l'après-midi commencent à 12 h 45 ; un patient de 12 h 45 partait avec le matin de la
   salle. Dans l'export réel, aucun rendez-vous entre 11 h 50 et 12 h 40.
   (13/12/2026, responsable) Bascule à 12 h 30 (et non plus 12 h) : un rendez-vous de 12 h 00
   (ORL, salle 1, ven. 18/12) partait avec l'après-midi, alors qu'il n'y avait de consultation
   que le matin. Matin = avant 12 h 30 ; 12 h 30 et après = après-midi.
   (09/12/2026) Export PAR SALLE (une salle à la fois) : pas de colonne d'agenda. Le secteur
   est alors deviné d'après le type d'intervention et le service prévu (choix du responsable :
   devinette automatique seule) — un seul secteur reconnu, sinon repli sur la salle, sinon
   compté à part. Date opératoire sur 2 chiffres (« 21/12/26 ») comprise.
   `couvert` : chaque jour|salle présent dans le fichier (rendez-vous publics compris) — le
   serveur ne remplace que ceux-là, pour qu'un import salle par salle n'efface pas les autres. */
(function (racine) {
  const SECTEURS = [[/endo|pneumo/i, 'END'], [/visc|urolog/i, 'VIS'], [/ortho|rachis/i, 'ORT'],
                    [/orl|ophtalmo/i, 'ORL'], [/radio|cardio/i, 'INTER'], [/mat[eé]rnit/i, 'MAT']];
  // (09/12/2026) Sans agenda : mots du type d'intervention et du service prévu.
  const TYPES = [[/\bcolo(?!st)|gastro|fibro|endosc|\bogd\b|\bfogd\b|oeso|œso|\bcpre\b|bronchosc|\bebus\b|\bhge\b|\bendo\b/i, 'END'],
                 [/visc|urolog|chol[ée]cyst|hernie|sleeve|by-?pass|colectomie|prostat|\brtu|vessie|n[ée]phr/i, 'VIS'],
                 [/ortho|rachis|proth[èe]s|\bpt[hg]\b|\blca\b|arthros|m[ée]nisc|canal carpien/i, 'ORT'],
                 [/\borl\b|ophtalm|cataracte|amygdal|v[ée]g[ée]tations|strabism/i, 'ORL'],
                 [/\bradio|cardio|coronar|angioplast|pace-?maker|\btavi\b|ablation/i, 'INTER'],
                 [/mat[eé]rnit|accouch|c[ée]sar/i, 'MAT']];
  const BASCULE = 12 * 60 + 30;   // (13/12/2026) 12 h 30 : bascule matin → après-midi, en minutes
  // Demi-journée d'une heure « 12:00 », « 12h00 », « 9:10:00 » : '' si illisible.
  const perDe = v => { const m = net(v).match(/^(\d{1,2})(?:\s*[:hH.]\s*(\d{2}))?/);
    return m ? (Number(m[1]) * 60 + Number(m[2] || 0) < BASCULE ? 'am' : 'pm') : ''; };
  const net = v => String(v == null ? '' : v).replace(/ /g, ' ').trim();
  /* (14/12/2026, responsable) Une date doit exister : « 12/21/2026 » (mois en premier) donnait
     « 2026-21-12 », gardée sans rattacher le patient à aucun jour de bloc. Mois > 12 avec un jour
     ≤ 12 : les deux sont inversés ; une date encore impossible est illisible (''). */
  const valide = (a, m, j) => {
    if (Number(m) > 12 && Number(j) <= 12) { const t = m; m = j; j = t; }
    const d = new Date(Number(a), Number(m) - 1, Number(j));
    return d.getFullYear() === Number(a) && d.getMonth() === Number(m) - 1 && d.getDate() === Number(j) ? a + '-' + m + '-' + j : '';
  };
  const jour = v => {
    if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    const m = net(v).match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return valide(m[1], m[2], m[3]);
    const f = net(v).match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (f) return valide(f[3], f[2], f[1]);
    const g = net(v).match(/^(\d{2})\/(\d{2})\/(\d{2})(?!\d)/); return g ? valide('20' + g[3], g[2], g[1]) : '';   // (09/12/2026) « 21/12/26 »
  };
  function lireExportCpa(lignes) {
    const tete = (lignes[0] || []).map(t => net(t).toUpperCase());
    const col = n => tete.indexOf(n);
    const c = { salle: col('SALLE'), date: col('DATE_RDV'), heure: col('HEURE_RDV'), agenda: tete.findIndex(t => /LIBELLE/.test(t)),
                bloc: col('DATE_INTERVENTION'), regime: col('REGIME') };
    const parType = c.agenda < 0;           // (09/12/2026) export par salle : pas d'agenda
    if (parType) { delete c.agenda; c.type = col('TYPE_INTERVENTION'); c.service = col('SERVICE_PREVU'); }
    const manque = Object.keys(c).filter(k => c[k] < 0);
    if (manque.length) return { erreur: 'Colonnes introuvables : ' + manque.join(', ') + '. Est-ce bien l\'export du CPA ?' };
    const out = [], inconnus = {}, deduits = {}, devines = {}, parSalle = {}, couvert = {};
    let rdv = 0, lib = 0, sansDate = 0;
    const blocIllisible = [];               // (14/12/2026) date opératoire écrite mais impossible à lire
    const blocFaux = [];                    // (10/12/2026) opéré le jour de la consultation (ou avant) : impossible
    const cle = l => net(l[c.salle]) + '|' + jour(l[c.date]) + '|' + (perDe(l[c.heure]) || 'pm');
    const secteurDe = l => {
      if (!parType) return SECTEURS.find(x => x[0].test(net(l[c.agenda])));
      const vus = TYPES.filter(x => x[0].test(net(l[c.type]) + ' ' + net(l[c.service]))).map(x => x[1]);
      return vus.length === 1 ? [null, vus[0]] : undefined;   // aucun ou plusieurs secteurs : non deviné
    };
    lignes.slice(1).forEach(l => {          // 1er passage : secteurs de chaque salle, demi-journée
      if (!net(l[c.date])) return;
      const sn = (net(l[c.salle]).match(/(\d+)\s*$/) || [])[1];
      if (sn && jour(l[c.date])) couvert[jour(l[c.date]) + '|' + sn] = true;
      const s = secteurDe(l);
      if (s) (parSalle[cle(l)] = parSalle[cle(l)] || {})[s[1]] = true;
    });
    lignes.slice(1).forEach(l => {
      if (!net(l[c.date])) return;
      rdv++;
      if (!/^lib/i.test(net(l[c.regime]))) return;
      lib++;
      const agenda = parType ? net(l[c.type]) : net(l[c.agenda]);
      let s = secteurDe(l);
      if (s && parType) devines[s[1]] = (devines[s[1]] || 0) + 1;
      if (!s) {
        const secs = Object.keys(parSalle[cle(l)] || {});
        if (secs.length === 1) { s = [null, secs[0]]; deduits[agenda || '(sans agenda)'] = (deduits[agenda || '(sans agenda)'] || 0) + 1; }
      }
      const consult = jour(l[c.date]), bloc = jour(l[c.bloc]);
      const salle = (net(l[c.salle]).match(/(\d+)\s*$/) || [])[1] || '';
      const h = perDe(l[c.heure]);
      if (!s) { inconnus[agenda || '(sans agenda)'] = (inconnus[agenda || '(sans agenda)'] || 0) + 1; return; }
      if (consult && !bloc && salle && h && net(l[c.bloc])) { blocIllisible.push({ consult, per: h, salle, secteur: s[1], brut: net(l[c.bloc]).split(/\s+/)[0].slice(0, 12) }); return; }
      if (!consult || !bloc || !salle || !h) { sansDate++; return; }
      /* (10/12/2026, responsable) Un patient ne peut pas être opéré le jour de sa consultation
         (la consultation précède toujours le bloc) : date opératoire fausse dans l'export, ligne
         écartée et montrée au bilan pour vérification dans Hôpital Manager.
         (13/12/2026) Le secteur part avec : la page propose de taper la vraie date (corrigerCpa). */
      if (bloc <= consult) { blocFaux.push({ consult, per: h, salle, secteur: s[1], bloc }); return; }
      out.push({ consult, per: h, salle, secteur: s[1], bloc, nb: 1 });
    });
    return { lignes: out, rdv, lib, sansDate, blocFaux, blocIllisible, inconnus, deduits, devines, parType, couvert: Object.keys(couvert).sort() };
  }
  racine.lireExportCpa = lireExportCpa;
  if (typeof module !== 'undefined') module.exports = { lireExportCpa };
})(typeof window !== 'undefined' ? window : globalThis);
