/* ═══════════════════════════════════════════════════════════════════════
   PILOTAGE DES CONSULTATIONS — onglet Consultations de l'admin (09/12/2026)
   Logique PURE, sans page ni réseau. Reçoit les patients lib de l'export CPA
   (jour et demi-journée de consultation, salle, secteur, jour de bloc, nombre)
   et la lecture du planning par l'intermédiaire de petites fonctions ; rend,
   consultation par consultation, le MAR proposé et pourquoi.

   Règles décidées par le responsable (09/12/2026) :
   1. Règles fixes : consultation de mater = MAR de mater du jour (jamais
      proposée) ; consultation de viscéral = un MAR du viscéral ce jour-là ;
      une consultation avec du lib = un membre du groupement libéral ; jamais
      un MAR absent, ni un MAR placé en réa ou en mater.
   2. Couvrir le plus de patients lib : le MAR est présent le jour de la
      consultation ET le jour du bloc de chacun de ses patients (garde = présent).
   3. De préférence le MAR du secteur le jour du bloc (planning, sinon son
      affectation du mois).
   4. À égalité : équité du trimestre (toutes les consultations, publiques
      comprises, cible au prorata des demi-journées de présence), puis la règle
      des 30 % (rang seul, aucun montant).
   5. Une consultation déjà bien tenue n'est pas changée ; on ne change pour la
      seule équité que si l'écart gagné atteint 2 consultations.

   Entrée `L` (lecture du planning) :
     L.mars                      [{ id, init }] effectif actif
     L.cellule(date, id)         { am, pm, status } ou null (jour hors planning)
     L.jour(date)                { we, ferie } ou null
     L.actif(id, date)           arrivé et pas encore parti
     L.css(date, per)            consultations tenues par le secteur ['CS-VIS', …]
     L.baseAff(date, id)         secteur du mois ('VIS', 'VOLANT', '')
     L.joursTrimestre(cle)       dates du trimestre connues du planning
     L.modifiable(date)          la page peut poser ce jour-là (année affichée)
   ═══════════════════════════════════════════════════════════════════════ */
(function (racine) {
  const ABSENTS = new Set(['RG', 'V', 'F', 'CTP', 'CP', 'R', 'A', 'TP', 'CL']);
  const CODE_CS = { END: 'CS-END', VIS: 'CS-VIS', ORT: 'CS-ORT', ORL: 'CS-ORL', INTER: 'CS-INTER', MAT: 'CS-MAT' };
  const BLOC = { END: 'END', VIS: 'VIS', ORT: 'ORT', ORL: 'ORL', INTER: 'CI', MAT: 'MAT' };
  const NOM_SEC = { END: 'endoscopie', VIS: 'viscéral', ORT: 'orthopédie', ORL: 'ORL', CI: 'cardio/radio interventionnelle', MAT: 'maternité', REA: 'réa' };
  const INTERDITS = new Set(['REA', 'MAT']);          // jamais retirés pour une consultation

  const toks = v => String(v || '').split('+').map(s => s.trim().toUpperCase()).filter(Boolean);
  function dow(date) { return new Date(date + 'T12:00:00').getDay(); }
  function trimestre(date) { return date.slice(0, 4) + '-T' + (Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1); }
  function lundi(date) {
    const d = new Date(date + 'T12:00:00'), k = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - k);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function jj(date) { return Number(date.slice(8)) + '/' + date.slice(5, 7); }
  function plur(n, s) { return n + ' ' + s + (n > 1 ? 's' : ''); }
  function liste(t) { return t.length < 2 ? t.join('') : t.slice(0, -1).join(', ') + ' et ' + t[t.length - 1]; }

  function calculerPilotage(E) {
    const L = E.lecture, auj = E.aujourdhui, grp = E.groupement || {}, rangs = E.rangs || {};
    const init = {}; (L.mars || []).forEach(m => { init[m.id] = m.init || m.id; });
    const ids = (L.mars || []).map(m => m.id);

    // ── Présences ──
    const cel = (d, id) => L.cellule(d, id) || null;
    function presentJour(d, id) {
      const c = cel(d, id);
      if (!c || !L.actif(id, d) || ABSENTS.has(String(c.status || '').toUpperCase())) return false;
      const a = toks(c.am), p = toks(c.pm);
      return !(a.some(t => ABSENTS.has(t)) && p.some(t => ABSENTS.has(t)));
    }
    function presentDemi(d, per, id) {
      const c = cel(d, id);
      if (!c || !L.actif(id, d) || ABSENTS.has(String(c.status || '').toUpperCase())) return false;
      return !toks(c[per]).some(t => ABSENTS.has(t));
    }
    // Secteur du bloc d'une demi-journée (hors consultations) ; vide → affectation du mois.
    function secteursDemi(d, per, id) {
      const c = cel(d, id), t = c ? toks(c[per]).filter(x => x.indexOf('CS-') !== 0 && x !== 'VOLANT' && !ABSENTS.has(x)) : [];
      if (t.length) return t;
      const b = String(L.baseAff(d, id) || '').toUpperCase(), s = b && b !== 'VOLANT' ? [b] : [];
      /* (30/12/2026, responsable) L'ÉQUIPE RÉA TOURNE AVEC LES ENDOS : un MAR de l'équipe réa qui
         n'est placé nulle part ailleurs est aussi du secteur des endoscopies. */
      if (b === 'REA') s.push('END');
      /* (30/12/2026) EN CONSULTATION, il reste du secteur où il est placé l'autre demi-journée
         (aux endoscopies le matin, consultation d'endoscopie l'après-midi). */
      if (c && toks(c[per]).some(x => x.indexOf('CS-') === 0))
        toks(c[per === 'am' ? 'pm' : 'am']).forEach(x => { if (x.indexOf('CS-') !== 0 && x !== 'VOLANT' && !ABSENTS.has(x) && s.indexOf(x) < 0) s.push(x); });
      return s;
    }
    function secteursJour(d, id) { return secteursDemi(d, 'am', id).concat(secteursDemi(d, 'pm', id)); }
    function libre(d, per, id) { const c = cel(d, id); const t = c ? toks(c[per]) : []; return !t.length || (t.length === 1 && t[0] === 'VOLANT'); }

    // ── Équité du trimestre : toutes les consultations, publiques comprises ──
    const eq = {};
    function equiteDe(cle) {
      if (eq[cle]) return eq[cle];
      const compte = {}, pres = {};
      ids.forEach(id => { compte[id] = 0; pres[id] = 0; });
      (L.joursTrimestre(cle) || []).forEach(d => {
        const j = L.jour(d); if (!j || j.we || j.ferie) return;
        ids.forEach(id => {
          const c = cel(d, id); if (!c) return;
          ['am', 'pm'].forEach(per => {
            if (presentDemi(d, per, id)) pres[id]++;
            const t = toks(c[per]);
            compte[id] += t.filter(x => x.indexOf('CS-') === 0).length;
            // Miroir mater (mardi/jeudi matin) : le MAR de mater tient la consultation de mater.
            if (per === 'am' && (dow(d) === 2 || dow(d) === 4) && t.indexOf('MAT') > -1 && t.indexOf('CS-MAT') < 0) compte[id]++;
          });
        });
      });
      const avant = Object.assign({}, compte);
      return (eq[cle] = { compte, avant, pres });
    }
    function ecart(cle, id) {
      const e = equiteDe(cle), N = ids.reduce((t, x) => t + e.compte[x], 0), P = ids.reduce((t, x) => t + e.pres[x], 0);
      return e.compte[id] - (P ? N * e.pres[id] / P : 0);
    }

    // ── Lignes : une par salle et demi-journée qui a du lib à venir ──
    const parSalle = {};
    (E.lignes || []).forEach(x => {
      if (!x || x.consult < auj || x.bloc < auj || !CODE_CS[x.secteur]) return;
      const k = [x.consult, x.per, x.salle, x.secteur].join('|');
      const o = parSalle[k] = parSalle[k] || { date: x.consult, per: x.per, salle: String(x.salle), secteur: x.secteur, groupes: {} };
      o.groupes[x.bloc] = (o.groupes[x.bloc] || 0) + (Number(x.nb) || 1);
    });
    const salles = Object.keys(parSalle).map(k => {
      const o = parSalle[k];
      o.groupes = Object.keys(o.groupes).sort().map(b => ({ bloc: b, nb: o.groupes[b] }));
      o.nb = o.groupes.reduce((t, g) => t + g.nb, 0);
      o.code = CODE_CS[o.secteur];
      return o;
    }).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.per < b.per ? -1 : a.per > b.per ? 1 : b.nb - a.nb || (a.salle < b.salle ? -1 : 1));

    function couverture(r, id) {
      let c = 0, s = 0; const manque = [];
      r.groupes.forEach(g => {
        if (presentJour(g.bloc, id)) { c += g.nb; if (secteursJour(g.bloc, id).indexOf(BLOC[r.secteur]) > -1) s += g.nb; }
        else manque.push(g);
      });
      return { couv: c, sect: s, manque };
    }

    /* (09/12/2026, décision du responsable) LA SALLE AUSSI. Quand un secteur a plusieurs salles
       avec du lib la même demi-journée, l'onglet choisit quel MAR va dans quelle salle, d'après
       les jours de bloc de leurs patients, et l'enregistre : plus rien à choisir dans « Mes
       consultations ». Le choix se fait pour toute la demi-journée du secteur à la fois (toutes
       les combinaisons sont essayées : quelques salles, une douzaine de MAR) et se juge dans cet
       ordre : patients couverts, puis dans le secteur, puis consultations nominatives, puis
       équité (un titulaire garde sa place sauf écart de 2 consultations), puis MAR libre, puis 30 %.
       La disponibilité aux jours de bloc passe donc TOUJOURS avant l'équité. */
    const choisies = E.choisies || {};
    /* (12/12/2026, décision du responsable) CHOIX À LA MAIN : 'date|per|salle' → MAR imposé pour cette
       salle (page des secteurs). Le calcul garde ce choix et refait le reste autour (autres salles de la
       demi-journée, qui rend sa consultation, équité, qui appeler). Un choix devenu impossible est ignoré
       et la ligne le dit (forceRefus). */
    const forces = E.forces || {};
    const propre = E.propre || {};              // MAR en libéral sur son propre compte (LIBERAL = « P »)          // 'date|per|MAR' -> salle déjà choisie ('-' : aucune)
    const groupesDJ = {};
    salles.forEach(r => {
      const k = r.date + '|' + r.per + '|' + r.code;
      const g = groupesDJ[k] = groupesDJ[k] || { date: r.date, per: r.per, code: r.code, secteur: r.secteur, salles: [], nb: 0 };
      g.salles.push(r); g.nb += r.nb;
    });
    const ordreG = Object.keys(groupesDJ).map(k => groupesDJ[k])
      .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.per < b.per ? -1 : a.per > b.per ? 1 : b.nb - a.nb || (a.code < b.code ? -1 : 1));
    /* (10/12/2026, décision du responsable) QUI PEUT VENIR FAIRE LA CONSULTATION, pour chaque patient
       que le MAR retenu ne pourra pas endormir : même règle que « Mes consultations » — membre du
       groupement, présent le jour de la consultation ET le jour du bloc ; d'abord le MAR placé dans
       le secteur les deux jours, puis le jour du bloc, puis les autres ; dans chaque groupe le rang
       30 % (ordre seul). (10/12/2026) TOUS les MAR possibles, pas seulement trois ; ceux du secteur
       (placés dans le secteur le jour du bloc) sont signalés pour être privilégiés. */
    function quiPeut(G, bloc, sauf) {
      const B = BLOC[G.secteur];
      const niv = x => secteursJour(bloc, x).indexOf(B) < 0 ? 2 : (secteursDemi(G.date, G.per, x).indexOf(B) > -1 ? 0 : 1);
      return ids.filter(x => x !== sauf && grp[x] && presentJour(G.date, x) && presentJour(bloc, x))
        .sort((a, b) => niv(a) - niv(b) || (rangs[a] || 1e9) - (rangs[b] || 1e9) || (a < b ? -1 : 1));
    }
    function duSecteurBloc(G, bloc, x) { return secteursJour(bloc, x).indexOf(BLOC[G.secteur]) > -1; }
    function aVoirDe(G, r, manque, sauf) {
      return (manque || []).map(g => { const qui = quiPeut(G, g.bloc, sauf);
        return { bloc: g.bloc, nb: g.nb, qui, duSecteur: qui.filter(x => duSecteurBloc(G, g.bloc, x)) }; });
    }
    function phraseAVoir(av) {
      const n = av.reduce((t, g) => t + g.nb, 0), sans = av.filter(g => !g.qui.length).reduce((t, g) => t + g.nb, 0);
      if (!sans) return plur(n, 'patient') + ' à faire voir par un confrère.';
      if (sans === n) return plur(n, 'patient') + ' sans solution : aucun confrère n\'est présent aux deux jours.';
      return plur(n - sans, 'patient') + ' à faire voir par un confrère, ' + plur(sans, 'patient') + ' sans personne aux deux jours.';
    }
    /* (30/12/2026, décision du responsable) L'ÉCRAN MONTRE LE PLANNING TEL QU'IL EST : couverts, jours
       en orange et « qui peut venir » sont ceux du MAR placé AUJOURD'HUI, jamais ceux qu'on aurait si
       la proposition était appliquée. constat : la phrase ; actuelManque, actuelAVoir : le détail. */
    function etatActuel(G, r, a, cv) {
      const n = r.nb - cv.couv, id = a.type === 'mar' ? a.id : null, qui = id ? init[id] : '';
      const reste = plur(n, 'patient') + ' à faire voir par un confrère.', jours = liste(cv.manque.map(g => jj(g.bloc)));
      const constat = a.type === 'vide' ? 'Aucune consultation posée dans le planning.'
        : a.type === 'secteur' ? (n ? 'Aucun MAR du secteur ne couvre tout : ' + reste : 'Le secteur peut couvrir tous les patients.')
        : !n ? qui + ' couvre tous les patients.'
        : !grp[id] && !propre[id] ? qui + ' n\'est pas dans le groupement libéral : ' + reste
        : !presentDemi(G.date, G.per, id) ? qui + ' est absent ce jour-là : ' + reste
        : qui + ' est absent le ' + jours + ' : ' + reste;
      return { constat, actuelManque: cv.manque.map(g => g.bloc), actuelAVoir: a.type === 'vide' ? [] : aVoirDe(G, r, cv.manque, id) };
    }
    const lignes = [], prisDemi = {};
    const arr = x => Math.round(x * 2) / 2;
    const fmt = x => (x >= 0 ? '+' : '') + String(Math.round(x * 10) / 10).replace('.', ',');

    ordreG.forEach(G => {
      const kd = G.date + '|' + G.per, pris = prisDemi[kd] = prisDemi[kd] || {};
      const T = trimestre(G.date), mater = G.secteur === 'MAT';
      const lib = G.code === 'CS-END' && G.per === 'pm' && (dow(G.date) === 2 || dow(G.date) === 4);
      let titulaires = ids.filter(id => {
        const c = cel(G.date, id); if (!c || pris[id]) return false;
        const t = toks(c[G.per]);
        return t.indexOf(G.code) > -1 || (mater && G.per === 'am' && (dow(G.date) === 2 || dow(G.date) === 4) && t.indexOf('MAT') > -1);
      });
      const cssN = (L.css(G.date, G.per) || []).indexOf(G.code) > -1 ? 1 : 0;
      let R = G.salles;                                           // déjà rangées : plus de patients d'abord
      /* (09/12/2026, décision du responsable) LIBÉRAL SUR SON PROPRE COMPTE (colonne LIBERAL = « P ») :
         un tel MAR a normalement sa part des consultations libérales de son secteur. Sa consultation
         n'est jamais une erreur : elle est laissée telle quelle (le comité ajuste à la main), et il
         n'est jamais proposé pour les patients du groupement. Aucun nom dans le code : le classeur dit qui. */
      const propres = titulaires.filter(id => propre[id]);
      if (propres.length && !mater) {
        const prises = {};
        propres.forEach(id => {
          let i = R.findIndex((r, j) => !(j in prises) && choisies[kd + '|' + id] === r.salle);
          if (i < 0) {
            const o = R.map((r, j) => ({ j, c: couverture(r, id) })).filter(x => !(x.j in prises)).sort((a, b) => b.c.couv - a.c.couv || b.c.sect - a.c.sect)[0];
            i = o ? o.j : -1;
          }
          if (i > -1) prises[i] = id;
          pris[id] = true;
        });
        Object.keys(prises).forEach(j => {
          const r = R[j], id = prises[j], cv = presentDemi(G.date, G.per, id) ? couverture(r, id) : { couv: 0, sect: 0, manque: r.groupes };
          lignes.push({ constat: '', actuelManque: cv.manque.map(g => g.bloc), actuelAVoir: [], date: G.date, per: G.per, salle: r.salle, secteur: G.secteur, code: G.code, nb: r.nb, groupes: r.groupes,
            actuel: { type: 'mar', id }, couvActuel: cv.couv, sectActuel: cv.sect, propose: id, couv: cv.couv, sect: cv.sect,
            manque: cv.manque.map(g => g.bloc), change: false, salleAPoser: false, remplace: null, fixe: true, propre: true, lib,
            modifiable: !!L.modifiable(G.date), trimestre: T, semaine: lundi(G.date),
            raison: 'Libéral sur son propre compte : consultation laissée telle quelle, à ajuster à la main si besoin.' });
        });
        R = R.filter((r, j) => !(j in prises));
        titulaires = titulaires.filter(id => !propre[id]);
        if (!R.length) return;
      }
      // Titulaire actuel de chaque salle : sa salle choisie, sinon celui qui la couvre le mieux, sinon le secteur.
      const actuels = R.map(() => ({ type: 'vide' }));
      const libres = titulaires.slice();
      R.forEach((r, i) => {
        const h = libres.find(id => choisies[kd + '|' + id] === r.salle);
        if (h) { actuels[i] = { type: 'mar', id: h }; libres.splice(libres.indexOf(h), 1); }
      });
      R.forEach((r, i) => {
        if (actuels[i].type !== 'vide' || !libres.length) return;
        const h = libres.map(id => ({ id, c: couverture(r, id) })).sort((x, y) => y.c.couv - x.c.couv || y.c.sect - x.c.sect)[0];
        actuels[i] = { type: 'mar', id: h.id }; libres.splice(libres.indexOf(h.id), 1);
      });
      let cssLibre = cssN;
      R.forEach((r, i) => { if (actuels[i].type === 'vide' && cssLibre) { actuels[i] = { type: 'secteur' }; cssLibre = 0; } });
      const cA = R.map((r, i) => {
        // Un titulaire hors groupement, ou absent ce jour-là, ne voit aucun de ces patients lib.
        if (actuels[i].type === 'mar') return grp[actuels[i].id] && presentDemi(G.date, G.per, actuels[i].id) ? couverture(r, actuels[i].id) : { couv: 0, sect: 0, manque: r.groupes };
        if (actuels[i].type === 'secteur') {
          const m = ids.filter(id => presentDemi(G.date, G.per, id) && secteursDemi(G.date, G.per, id).indexOf(BLOC[G.secteur]) > -1);
          return m.map(id => couverture(r, id)).sort((x, y) => y.couv - x.couv || y.sect - x.sect)[0] || { couv: 0, sect: 0, manque: r.groupes };
        }
        return { couv: 0, sect: 0, manque: r.groupes };
      });
      const base = (r, i) => Object.assign(etatActuel(G, r, actuels[i], cA[i]), { date: G.date, per: G.per, salle: r.salle, secteur: G.secteur, code: G.code, nb: r.nb, groupes: r.groupes,
        actuel: actuels[i], couvActuel: cA[i].couv, sectActuel: cA[i].sect, propose: null, change: false, salleAPoser: false, remplace: null,
        fixe: false, lib, modifiable: !!L.modifiable(G.date), trimestre: T, semaine: lundi(G.date), raison: '', raisonProposition: '' });

      if (mater) {
        R.forEach((r, i) => {
          const l = base(r, i);
          Object.assign(l, { fixe: true, propose: actuels[i].id || null, couv: cA[i].couv, sect: cA[i].sect, manque: cA[i].manque.map(g => g.bloc),
            aVoir: aVoirDe(G, r, cA[i].manque, actuels[i].id || null),
            raison: 'Règle fixe : la consultation de mater revient au MAR de mater du jour. Rien à changer.' });
          lignes.push(l);
        });
        titulaires.forEach(id => { pris[id] = true; });
        return;
      }

      const eligible = id => {
        if (!grp[id] || !presentDemi(G.date, G.per, id) || pris[id]) return false;
        const t = toks((cel(G.date, id) || {})[G.per]);
        if (t.some(x => INTERDITS.has(x))) return false;
        if (t.some(x => x.indexOf('CS-') === 0) && titulaires.indexOf(id) < 0) return false;
        if (G.secteur === 'VIS' && secteursDemi(G.date, G.per, id).indexOf('VIS') < 0) return false;
        return true;
      };
      /* (10/12/2026, décision du responsable) PRIORITÉ AU MAR DU SECTEUR, même s'il laisse plus de
         patients à faire voir par un confrère : un MAR placé dans le secteur de la consultation ce
         jour-là (planning, sinon affectation du mois) passe avant tout autre ; les patients qu'il ne
         pourra pas endormir reçoivent une liste « qui peut venir faire la consultation ». */
      const duSecteur = id => secteursDemi(G.date, G.per, id).indexOf(BLOC[G.secteur]) > -1 ? 1 : 0;
      const C = ids.filter(eligible).map(id => ({ id, cov: R.map(r => couverture(r, id)), titulaire: titulaires.indexOf(id) > -1,
        secC: duSecteur(id), ec: ecart(T, id), libre: libre(G.date, G.per, id), rang: rangs[id] || 1e9 }));
      // Options d'une salle : un candidat (qui couvre au moins un patient, ou qui est du secteur), ou laisser comme aujourd'hui.
      // Choix à la main : une seule option pour la salle (un même MAR imposé deux fois : le premier compte).
      const vusF = {};
      const forcees = R.map((r, i) => {
        const f = forces[G.date + '|' + G.per + '|' + r.salle];
        if (!f || vusF[f]) return null;
        const a = actuels[i];
        if ((a.type === 'mar' && a.id === f) || C.some(c => c.id === f)) { vusF[f] = true; return f; }
        return null;
      });
      const opts = R.map((r, i) => {
        const f = forcees[i];
        if (f) {
          const a = actuels[i];
          if (a.type === 'mar' && a.id === f) return [{ garder: true, secC: duSecteur(f), couv: cA[i].couv, sect: cA[i].sect, id: f }];
          const c = C.find(x => x.id === f);
          return [{ c, secC: c.secC, couv: c.cov[i].couv, sect: c.cov[i].sect }];
        }
        const o = C.filter(c => !vusF[c.id] && (c.cov[i].couv > 0 || c.secC)).map(c => ({ c, secC: c.secC, couv: c.cov[i].couv, sect: c.cov[i].sect }));
        const a = actuels[i], hOk = a.type === 'mar' && grp[a.id] && presentDemi(G.date, G.per, a.id);
        o.push({ garder: true, secC: hOk ? duSecteur(a.id) : 0, couv: cA[i].couv, sect: cA[i].sect, id: a.type === 'mar' ? a.id : null });
        return o;
      });
      let meilleur = null;
      const score = choix => {
        let secC = 0, couv = 0, sect = 0, nomin = 0, cout = 0, lib2 = 0, rang = 0;
        choix.forEach((o, i) => {
          secC += o.secC; couv += o.couv; sect += o.sect;
          if (o.garder) { if (o.id) { nomin++; const c = C.find(x => x.id === o.id); cout += c ? arr(c.ec) - 2 : 0; } return; }
          nomin++; cout += arr(o.c.ec) - (o.c.titulaire ? 2 : 0); lib2 += o.c.libre ? 1 : 0; rang += o.c.rang;
        });
        return [secC, couv, sect, nomin, -cout, lib2, -rang];
      };
      const mieux = (a, b) => { for (let k = 0; k < a.length; k++) { if (a[k] !== b[k]) return a[k] > b[k]; } return false; };
      (function essai(i, choix, utilises) {
        if (i === R.length) { const s = score(choix); if (!meilleur || mieux(s, meilleur.s)) meilleur = { s, choix: choix.slice() }; return; }
        opts[i].forEach(o => {
          const id = o.garder ? o.id : o.c.id;
          if (id && utilises[id]) return;
          if (id) utilises[id] = true; choix.push(o);
          essai(i + 1, choix, utilises);
          choix.pop(); if (id) delete utilises[id];
        });
      })(0, [], {});

      // Qui garde une consultation, qui la perd : on ne change pas le nombre de consultations du secteur.
      const final = meilleur.choix.map(o => o.garder ? o.id : o.c.id);
      const nouveaux = final.filter(id => id && titulaires.indexOf(id) < 0);
      const postes = Math.max(R.length, titulaires.length + cssN);
      let reste = postes - R.length;                               // consultations sans lib qui continuent
      const nonRetenus = titulaires.filter(id => final.indexOf(id) < 0).sort((a, b) => ecart(T, a) - ecart(T, b));
      const gardes = nonRetenus.slice(0, reste); reste -= gardes.length;
      const perdus = nonRetenus.slice(gardes.length).map(id => ({ type: 'mar', id }));
      const secteurGarde = meilleur.choix.some((o, i) => o.garder && actuels[i].type === 'secteur');
      if (cssN && !secteurGarde && reste <= 0) perdus.push({ type: 'secteur' });
      // Chaque perte est rattachée à une salle reprise par un nouveau (celle qu'il tenait si possible).
      const reprises = R.map((r, i) => final[i] && nouveaux.indexOf(final[i]) > -1 ? i : -1).filter(i => i > -1);
      const rempl = {};
      perdus.forEach(p => {
        let i = reprises.find(j => !rempl[j] && (p.type === 'mar' ? actuels[j].id === p.id : actuels[j].type === 'secteur'));
        if (i === undefined) i = reprises.find(j => !rempl[j]);
        if (i !== undefined) rempl[i] = p;
      });
      // Équité : chaque nouveau gagne une consultation, chaque titulaire remplacé en perd une.
      if (L.modifiable(G.date)) {
        const e = equiteDe(T);
        nouveaux.forEach(id => { if (e.compte[id] !== undefined) e.compte[id]++; });
        Object.keys(rempl).forEach(i => { const p = rempl[i]; if (p.type === 'mar' && e.compte[p.id] !== undefined) e.compte[p.id]--; });
      }
      /* (12/12/2026, décision du responsable) QUI PEUT ÊTRE CHOISI À LA MAIN : seulement les MAR du secteur
         ce demi-jour (placés dans le secteur ; case vide → secteur du mois ; retiré par le comité → toujours
         de son secteur du mois ; un volant n'est d'aucun secteur), plus ceux qui tiennent déjà une
         consultation de ce secteur. Toujours parmi les éligibles (groupement, présent, ni réa ni mater…).
         Les autres membres du groupement reçoivent le motif de leur absence de la liste. */
      const choixListe = C.filter(c => c.secC || c.titulaire);
      const exclus = ids.filter(x => grp[x] && !choixListe.some(c => c.id === x) && !propre[x]).map(x => {
        const t = toks((cel(G.date, x) || {})[G.per]), s = secteursDemi(G.date, G.per, x);
        let pourquoi;
        if (!presentDemi(G.date, G.per, x)) pourquoi = 'absent ce jour-là';
        else if (t.some(y => INTERDITS.has(y))) pourquoi = 'en réa ou en mater ce jour-là';
        else if (pris[x] || t.some(y => y.indexOf('CS-') === 0)) pourquoi = 'tient une autre consultation ce jour-là';
        else if (!s.length) pourquoi = 'volant, d\'aucun secteur ce jour-là';
        else pourquoi = 'placé en ' + s.map(y => NOM_SEC[y] || y.toLowerCase()).join(' + ') + ' ce jour-là';
        return { id: x, pourquoi };
      }).sort((a, b) => (init[a.id] < init[b.id] ? -1 : 1));
      final.forEach(id => { if (id) pris[id] = true; });
      gardes.forEach(id => { pris[id] = true; });
      const plusieurs = R.length > 1 || titulaires.length + cssN > 1;

      R.forEach((r, i) => {
        const l = base(r, i), o = meilleur.choix[i], id = final[i];
        const cv = o.garder ? cA[i] : o.c.cov[i];
        Object.assign(l, { propose: id, couv: o.couv, sect: o.sect, manque: cv.manque.map(g => g.bloc), remplace: rempl[i] || null });
        l.change = !!id && nouveaux.indexOf(id) > -1;
        l.salleAPoser = !!id && plusieurs && choisies[kd + '|' + id] !== r.salle;
        const n = id ? init[id] : '', nomH = actuels[i].type === 'mar' ? init[actuels[i].id] : '';
        const fd = forces[G.date + '|' + G.per + '|' + r.salle];
        l.force = !!forcees[i];
        l.forceRefus = !!fd && !forcees[i];
        l.choix = choixListe.map(c => ({ id: c.id, couv: c.cov[i].couv, sect: c.cov[i].sect, manque: c.cov[i].manque.map(g => g.bloc), titulaire: c.titulaire }));
        l.exclus = exclus;
        const morceaux = [];
        let redite = '';                                           // déjà dit par le constat
        if (l.force) {
          morceaux.push('Choisi à la main.');
          if (l.couv === r.nb) morceaux.push(n + (l.sect === l.couv ? ' couvre tous les patients, dans le secteur.' : ' couvre tous les patients.'));
        } else if (!id) {
          morceaux.push(l.couv ? 'Pas de meilleur choix que le secteur.' : 'Aucun MAR du groupement n\'est présent ce jour-là et un des jours de bloc : ' + plur(r.nb - l.couv, 'patient') + ' à appeler.');
        } else if (!l.change) {
          if (actuels[i].type === 'mar' && actuels[i].id === id) morceaux.push(l.couv === r.nb ? 'Déjà bien tenue.' : 'Déjà au mieux.');
          else morceaux.push(n + ' prend cette salle : ses jours de présence couvrent ' + (l.couv === r.nb ? 'tous ses patients.' : plur(l.couv, 'patient') + '.'));
        } else {
          const a = actuels[i], perdu = rempl[i];
          const t = C.find(x => x.id === a.id), c = o.c;
          if (a.type === 'mar' && t && t.cov[i].couv === c.cov[i].couv && t.cov[i].sect === c.cov[i].sect && perdu && perdu.id === a.id)
            morceaux.push('Les deux couvrent tout. ' + n + ' est proposé pour l\'équité (' + nomH + ' : ' + fmt(t.ec) + ' ce trimestre).');
          else {
            if (a.type === 'mar' && !grp[a.id]) morceaux.push(nomH + ' n\'est pas dans le groupement libéral.');
            else if (a.type === 'mar' && presentDemi(G.date, G.per, a.id) && !duSecteur(a.id) && c.secC) morceaux.push(nomH + ' n\'est pas en ' + NOM_SEC[BLOC[G.secteur]] + ' ce jour-là : priorité au MAR du secteur.');
            else if (a.type === 'mar' && !presentDemi(G.date, G.per, a.id)) morceaux.push(nomH + ' est absent ce jour-là.');
            else if (a.type === 'mar' && cA[i].couv < c.cov[i].couv) {
              const k = r.nb - cA[i].couv;
              morceaux.push(nomH + ' est absent le ' + liste(cA[i].manque.map(g => jj(g.bloc))) + ' : ' + plur(k, 'patient') + ' serai' + (k > 1 ? 'ent' : 't') + ' à appeler.');
            } else if (a.type === 'mar') morceaux.push(nomH + ' n\'est pas dans le secteur le jour du bloc.');
            else if (a.type === 'secteur') morceaux.push('Consultation tenue par le secteur : elle devient nominative.');
            else morceaux.push('Aucune consultation posée dans le planning.');
            if (a.type === 'vide' || (a.type === 'mar' && (!grp[a.id] || !presentDemi(G.date, G.per, a.id) || / serai(en)?t à appeler\.$/.test(morceaux[0])))) redite = morceaux[0];
            const jours = r.groupes.length - cv.manque.length;
            if (l.sect === l.couv) morceaux.push(n + ' est en ' + NOM_SEC[BLOC[G.secteur]] + ' ' + (jours > 1 ? 'les ' + jours + ' jours' : 'le jour') + ' de bloc.');
            else if (l.sect === 0) morceaux.push('Aucun MAR du secteur n\'est présent aux deux jours. ' + n + ' est présent ces jours-là, dans un autre secteur.');
            else morceaux.push(n + ' est présent ' + (jours > 1 ? 'les ' + jours + ' jours' : 'le jour') + ' de bloc, dans le secteur pour ' + plur(l.sect, 'patient') + '.');
            const pareils = C.filter(x => x.id !== c.id && !final.includes(x.id) && x.cov[i].couv === c.cov[i].couv && x.cov[i].sect === c.cov[i].sect && arr(x.ec) === arr(c.ec) && x.libre === c.libre);
            if (pareils.length && c.rang < 1e9 && pareils.some(x => x.rang !== c.rang)) morceaux.push('À égalité, départagé par la règle des 30 %.');
          }
        }
        l.aVoir = aVoirDe(G, r, cv.manque, id);
        const suite = id && l.couv < r.nb ? phraseAVoir(l.aVoir) : '';
        if (suite) morceaux.push(suite);
        if (plusieurs && id && (l.change || l.salleAPoser)) morceaux.push('Salle ' + r.salle + ' à enregistrer pour ' + n + '.');
        if (l.forceRefus) morceaux.unshift('Votre choix (' + (init[fd] || fd) + ') n\'est pas possible ici : proposition du calcul.');
        l.raison = morceaux.join(' ');
        l.raisonProposition = morceaux.filter(x => x !== redite && x !== suite).join(' ');   // la proposition seule, à côté du constat
        lignes.push(l);
      });
    });

    // ── Synthèse ──
    const kpi = { patients: 0, consultations: lignes.length, couvActuel: 0, sectActuel: 0, couv: 0, sect: 0, changements: 0 };
    lignes.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.per < b.per ? -1 : a.per > b.per ? 1 : b.nb - a.nb || (a.salle < b.salle ? -1 : 1));
    lignes.forEach(l => { l.aAppliquer = l.change || l.salleAPoser; kpi.patients += l.nb; kpi.couvActuel += l.couvActuel; kpi.sectActuel += l.sectActuel; kpi.couv += l.couv; kpi.sect += l.sect; if (l.aAppliquer) kpi.changements++; });
    kpi.sans = kpi.patients - kpi.couvActuel;                    // planning tel qu'il est (30/12/2026)
    kpi.personne = lignes.reduce((t, l) => t + (l.actuelAVoir || []).filter(g => !g.qui.length).reduce((u, g) => u + g.nb, 0), 0);
    const equite = {};
    Object.keys(eq).sort().forEach(cle => {
      const e = eq[cle], P = ids.reduce((t, x) => t + e.pres[x], 0), N = ids.reduce((t, x) => t + e.compte[x], 0);
      equite[cle] = ids.filter(id => e.pres[id] > 0).map(id => ({ id, init: init[id], avant: e.avant[id], apres: e.compte[id],
        cible: P ? N * e.pres[id] / P : 0, ecart: e.compte[id] - (P ? N * e.pres[id] / P : 0) }))
        .sort((a, b) => b.ecart - a.ecart || (a.id < b.id ? -1 : 1));
    });
    return { lignes, kpi, equite };
  }

  /* Ce qu'il faut écrire pour appliquer les lignes cochées : placements, consultations
     « tenues par le secteur » à retirer, salles de CPA à enregistrer.
     `L.valeur(date, id, per)` : valeur actuelle de la demi-journée. */
  function operationsPilotage(lignes, L) {
    const poses = [], cssOff = [], salles = [];
    lignes.filter(l => l.aAppliquer && l.coche && l.modifiable && l.propose).forEach(l => {
      if (l.change) poses.push({ date: l.date, id: l.propose, per: l.per, valeur: l.code, lib: l.lib });
      if (l.remplace && l.remplace.type === 'mar') {
        const reste = toks(L.valeur(l.date, l.remplace.id, l.per)).filter(t => t !== l.code);
        let v = reste.join('+');
        if (!v) { const b = String(L.baseAff(l.date, l.remplace.id) || '').toUpperCase(); v = b || 'VOLANT'; }
        poses.push({ date: l.date, id: l.remplace.id, per: l.per, valeur: v, lib: false });
      } else if (l.remplace && l.remplace.type === 'secteur') cssOff.push({ date: l.date, per: l.per, code: l.code });
      if (l.salleAPoser) salles.push({ date: l.date, per: l.per, mar: l.propose, salle: l.salle });
    });
    return { poses, cssOff, salles };
  }

  /* ── (13/12/2026, responsable) CHAQUE SECTEUR S'ORGANISE, LE COMITÉ ARBITRE ─────────
     Les secteurs avec du libéral posent eux-mêmes leurs consultations (consultations.html) ;
     le comité n'intervient que si un secteur est bloqué ou n'a rien validé à la date limite.
     Date limite d'une semaine : le VENDREDI qui la précède, à 12 h (le comité publie l'après-midi).
     Un secteur « valide » sa semaine (bouton, ou en posant) : c'est le seul signal « c'est fait ».
     `suivi` (serveur, onglet CONSULT_SECTEURS) : { valides: { 'SEC|lundi': { ini, h } },
       arbitrages: [{ secteur, date, per, ini, h, msg }] } (demandes encore ouvertes).
     État d'un secteur pour une semaine, dans l'ordre :
       bloque  — une demande d'arbitrage est ouverte ;
       pose    — semaine validée (« aAppeler » : patients que personne ne pourra endormir) ;
       attente — pas encore validée, avant la date limite ;
       retard  — pas validée, date limite passée : le comité reprend la proposition. */
  const SECTEURS_LIB = ['END', 'VIS', 'ORT', 'ORL', 'INTER'];
  function limiteSemaine(lun) {
    const d = new Date(lun + 'T12:00:00'); d.setDate(d.getDate() - 3);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T12:00';
  }
  function etatSecteurs(lignes, suivi, maintenant) {
    suivi = suivi || {}; const val = suivi.valides || {}, arb = suivi.arbitrages || [];
    const g = {};
    (lignes || []).forEach(l => {
      if (SECTEURS_LIB.indexOf(l.secteur) < 0) return;
      const k = l.secteur + '|' + l.semaine;
      const o = g[k] = g[k] || { secteur: l.secteur, semaine: l.semaine, consultations: 0, patients: 0, couvActuel: 0, changements: 0 };
      o.consultations++; o.patients += l.nb; o.couvActuel += l.couvActuel || 0;
      if (l.aAppliquer) o.changements++;
    });
    return Object.keys(g).sort((a, b) => { const x = g[a], y = g[b]; return x.semaine < y.semaine ? -1 : x.semaine > y.semaine ? 1 : SECTEURS_LIB.indexOf(x.secteur) - SECTEURS_LIB.indexOf(y.secteur); })
      .map(k => {
        const o = g[k];
        o.limite = limiteSemaine(o.semaine);
        o.aAppeler = o.patients - o.couvActuel;
        o.valide = val[o.secteur + '|' + o.semaine] || null;
        o.arbitrages = arb.filter(a => a.secteur === o.secteur && lundi(a.date) === o.semaine);
        o.etat = o.arbitrages.length ? 'bloque' : o.valide ? 'pose' : (String(maintenant) < o.limite ? 'attente' : 'retard');
        return o;
      });
  }

  const api = { calculerPilotage, operationsPilotage, trimestre, limiteSemaine, etatSecteurs, SECTEURS_LIB };
  racine.PilotageConsult = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
