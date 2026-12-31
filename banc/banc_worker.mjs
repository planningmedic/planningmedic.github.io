/* ═══ BANC — le VRAI worker.js exécuté, avec un KV simulé ═══ */
import fs from 'fs';
import vm from 'vm';
const src = fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W =');
const ctx = vm.createContext({ globalThis: {}, console, crypto, TextEncoder, Response, Request, URL, JSON, Date, Math, Object, Array, String, Number, Set, Promise, btoa, atob });
ctx.globalThis = ctx; vm.runInContext(src, ctx);
const W = ctx.__W;

let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d) : '')); } };

// KV simulé
const M = new Map();
const KV = {
  get: async k => (M.has(k) ? M.get(k) : null),
  put: async (k, v) => { M.set(k, v); },
  delete: async k => { M.delete(k); },
  list: async ({ prefix, limit }) => ({ keys: [...M.keys()].filter(k => k.startsWith(prefix)).slice(0, limit || 1000).map(name => ({ name })) }),
};
const sha256hex = async t => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
const CODE_ADMIN = 'CODEADMIN99', CODE_MAR = 'CODEMAR11';
M.set('acces', JSON.stringify({ users: [
  { h: await sha256hex(CODE_ADMIN), role: 'admin', id: 'DURAND' },
  { h: await sha256hex(CODE_MAR), role: 'mar', id: 'BOISSY' },
]}));
const env = { KV, PUSH_TOKEN: 'JETON-SECRET' };
const appel = (chemin, corps) => W.fetch(new Request('https://x' + chemin, { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'application/json' } }), env).then(r => r.json().then(j => ({ statut: r.status, j })));

console.log('\n═══ 3. Le VRAI Worker, exécuté ═══');
// dépôt admin
let r = await appel('/ecrire', { code: CODE_ADMIN, intention: { type: 'placements', year: 2027, items: [{ date: '2027-03-03', marId: 'CHAPUIS', morning: 'MAT' }] } });
V('dépôt admin accepté', r.j.success === true && /^j_/.test(r.j.cle), r.j);
const cle1 = r.j.cle;
// refus MAR
r = await appel('/ecrire', { code: CODE_MAR, intention: { type: 'placements', year: 2027, items: [] } });
V('dépôt refusé pour un MAR (403)', r.statut === 403 && r.j.success === false, r);
// refus code inconnu
r = await appel('/ecrire', { code: 'FAUX', intention: { type: 'publier', year: 2027 } });
V('dépôt refusé pour un code inconnu', r.statut === 403);
// type inconnu
r = await appel('/ecrire', { code: CODE_ADMIN, intention: { type: 'bidule' } });
V('type d\'intention inconnu refusé (400)', r.statut === 400, r.j);
// ordre : 2e dépôt
await new Promise(res => setTimeout(res, 5));
r = await appel('/ecrire', { code: CODE_ADMIN, intention: { type: 'publier', year: 2027 } });
const cle2 = r.j.cle;
V('les clés sont croissantes (ordre garanti)', cle1 < cle2, [cle1, cle2]);
// tirer : jeton
r = await appel('/tirer', { token: 'MAUVAIS' });
V('/tirer refuse un mauvais jeton', r.statut === 403);
r = await appel('/tirer', { token: 'JETON-SECRET' });
V('/tirer rend les 2 fiches', r.j.success && r.j.fiches.length === 2, r.j.fiches && r.j.fiches.length);
V('la fiche porte son auteur', r.j.fiches[0].valeur.par === 'DURAND', r.j.fiches[0].valeur);
// état
r = await appel('/journal-etat', { code: CODE_ADMIN });
V('/journal-etat (code admin) : 2 en attente', r.j.enAttente === 2, r.j.enAttente);
// purge avec résultats
r = await appel('/purger', { token: 'JETON-SECRET', resultats: [{ cle: cle1, ok: true, detail: '1 placement' }, { cle: cle2, ok: false, detail: 'erreur test' }] });
V('/purger retire les 2 fiches', r.j.purgees === 2, r.j);
r = await appel('/tirer', { token: 'JETON-SECRET' });
V('la file est vide après purge', r.j.fiches.length === 0);
r = await appel('/journal-etat', { code: CODE_ADMIN });
V('le registre garde les 2 fiches appliquées', r.j.dernieresAppliquees.length === 2, r.j.dernieresAppliquees.length);
V('l\'échec est tracé avec son motif', r.j.dernieresAppliquees.some(f => f.ok === false && f.detail === 'erreur test'));
// non-régression : /read fonctionne toujours
M.set('planning_2027', JSON.stringify({ mois: 'test' }));
r = await appel('/read', { code: CODE_ADMIN, keys: ['planning_2027'] });
V('NON-RÉGRESSION : /read rend bien la valeur demandée', r.j.success === true && !!(r.j.data && r.j.data.planning_2027), r.j);
r = await appel('/read', { code: CODE_MAR, keys: ['config_admin'] });
V('NON-RÉGRESSION : un MAR n\'obtient pas config_admin', !(r.j.data && r.j.data.config_admin), r.j);
// clé mail : admin seul
M.set('mail_nonlus', JSON.stringify({ success: true, nonLus: 4 }));
r = await appel('/read', { code: CODE_ADMIN, keys: ['mail_nonlus'] });
V('compteur courrier lisible par l\'admin', !!(r.j.data && r.j.data.mail_nonlus), r.j.data);
r = await appel('/read', { code: CODE_MAR, keys: ['mail_nonlus'] });
V('compteur courrier REFUSÉ à un MAR', !(r.j.data && r.j.data.mail_nonlus), r.j.data);

console.log('\n═══ 46. Volet libéral : mirrorable, et SANS montants ═══');
{
  M.set('liberal_2027', JSON.stringify({ success: true, annee: 2027, jours: {
    '2027-03-03': [{ marId: 'ALPHA', secteur: 'END', chirurgie: 'cataracte' }] } }));
  let r = await appel('/read', { code: CODE_ADMIN, keys: ['liberal_2027'] });
  V('l\'admin obtient le volet libéral', !!(r.j.data && r.j.data.liberal_2027), Object.keys(r.j.data || {}));
  const brut = JSON.stringify(r.j.data.liberal_2027);
  V('aucun montant ne circule', !/brCcam|brNgap|montant/i.test(brut), brut.slice(0, 120));
  V('les champs sont exactement ceux affichés', /marId/.test(brut) && /secteur/.test(brut) && /chirurgie/.test(brut));
  r = await appel('/read', { code: CODE_MAR, keys: ['liberal_2027'] });
  V('un MAR n\'obtient PAS le volet du comité', !(r.j.data && r.j.data.liberal_2027), r.j.refuses);
}

console.log('\n═══ Lu/★ par MAR : la clé veille_marques, filtrée POUR TOUS ═══');
{
  M.set('veille_marques', JSON.stringify({ parMar: {
    BOISSY:   { lus: ['101', '102'], stars: ['103'] },
    DURAND: { lus: ['201'],        stars: [] },
    CHAPUIS: { lus: ['301'],        stars: ['301'] },
  }, t: Date.now() }));

  // Le MAR ne reçoit que SES marques
  let r = await appel('/read', { code: CODE_MAR, keys: ['veille_marques'] });
  const vmM = r.j.data && r.j.data.veille_marques;
  V('un MAR obtient la clé veille_marques', !!vmM, r.j);
  V('il ne reçoit QUE ses marques (BOISSY seul)', vmM && Object.keys(vmM.parMar).length === 1 && !!vmM.parMar.BOISSY, vmM && Object.keys(vmM.parMar));
  V('ses lus et ses étoiles sont complets', vmM && vmM.parMar.BOISSY.lus.length === 2 && vmM.parMar.BOISSY.stars[0] === '103', vmM && vmM.parMar.BOISSY);
  V('les marques de CHAPUIS ne fuient pas', vmM && !vmM.parMar.CHAPUIS);

  // L'ADMIN AUSSI est filtré — contrairement aux indispos : lire est personnel
  r = await appel('/read', { code: CODE_ADMIN, keys: ['veille_marques'] });
  const vmA = r.j.data && r.j.data.veille_marques;
  V('l\'admin obtient la clé', !!vmA);
  V('l\'admin est filtré LUI AUSSI (DURAND seul, jamais les autres)', vmA && Object.keys(vmA.parMar).length === 1 && !!vmA.parMar.DURAND && !vmA.parMar.BOISSY, vmA && Object.keys(vmA.parMar));

  // Poussée par le GAS : la clé est acceptée à l'écriture /push
  r = await appel('/push', { token: 'JETON-SECRET', items: { veille_marques: JSON.stringify({ parMar: { BOISSY: { lus: ['999'], stars: [] } }, t: 1 }) } });
  V('le GAS peut pousser veille_marques', r.j.success === true, r.j);
  r = await appel('/read', { code: CODE_MAR, keys: ['veille_marques'] });
  V('la nouvelle valeur est servie, toujours filtrée', r.j.data.veille_marques.parMar.BOISSY.lus[0] === '999', r.j.data.veille_marques);
}

console.log('\n═══ Agenda d\'abonnement : gardes et 18h d\'un MAR, qui suivent dons et échanges ═══');
{
  const CODE_SEC = 'CODESEC77', CODE_MAR2 = 'CODEMAR22';
  const acc = JSON.parse(M.get('acces'));
  acc.users.push({ h: await sha256hex(CODE_SEC), role: 'secretariat', id: 'SECR' }, { h: await sha256hex(CODE_MAR2), role: 'mar', id: 'LEROY' });
  M.set('acces', JSON.stringify(acc));
  const jours = ['2026-11-28', '2026-11-29', '2026-11-30'];
  const plan = (boissy, leroy) => JSON.stringify({ months: [{ id: '2026-11', days: jours.map(date => ({ date })),
    doctors: [{ id: 'BOISSY', days: boissy.map(status => ({ status })) }, { id: 'LEROY', days: leroy.map(status => ({ status })) }] }] });
  M.set('annees', JSON.stringify({ active: 2026, annees: [{ annee: 2020 }, { annee: 2026 }] }));
  M.set('planning_2026', plan(['G', 'V', '18'], ['', 'G2', 'G']));
  M.set('planning_2020', JSON.stringify({ months: [{ days: [{ date: '2020-03-03' }], doctors: [{ id: 'BOISSY', days: [{ status: 'G' }] }] }] }));
  const getIcs = chemin => W.fetch(new Request('https://x' + chemin, { method: 'GET' }), env).then(async r => ({ statut: r.status, type: r.headers.get('Content-Type') || '', txt: await r.text() }));

  let r = await appel('/agenda-lien', { code: '' });
  V('agenda : lien refusé sans code', r.statut === 403);
  r = await appel('/agenda-lien', { code: 'FAUX' });
  V('agenda : lien refusé pour un code inconnu', r.statut === 403);
  r = await appel('/agenda-lien', { code: CODE_SEC });
  V('agenda : pas de lien pour le secrétariat', r.statut === 403);
  r = await appel('/agenda-lien', { code: CODE_MAR });
  const ch1 = r.j.chemin;
  V('agenda : un MAR obtient son lien personnel', r.j.success === true && /^\/agenda\/[A-Za-z0-9_-]{32}\.ics$/.test(ch1 || ''), r.j);
  r = await appel('/agenda-lien', { code: CODE_MAR });
  V('agenda : le même lien lui est réaffiché (pas un nouveau à chaque appui)', r.j.chemin === ch1);
  const chL = (await appel('/agenda-lien', { code: CODE_MAR2 })).j.chemin;
  V('agenda : deux MAR, deux liens différents', chL && chL !== ch1);

  let a = await getIcs(ch1);
  V('agenda : servi comme calendrier', a.statut === 200 && /^text\/calendar/.test(a.type), a);
  V('agenda : nom « Mes gardes » et relecture horaire demandée', /X-WR-CALNAME:Mes gardes/.test(a.txt) && /REFRESH-INTERVAL;VALUE=DURATION:PT1H/.test(a.txt));
  V('agenda : la garde réa du 28/11 en journée entière', /DTSTART;VALUE=DATE:20261128\r\nDTEND;VALUE=DATE:20261129\r\nSUMMARY:Garde réa/.test(a.txt), a.txt);
  V('agenda : le 18h du 30/11, fin au 1er décembre', /DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261201\r\nSUMMARY:18h/.test(a.txt));
  V('agenda : les vacances n\'y sont pas', (a.txt.match(/BEGIN:VEVENT/g) || []).length === 2, a.txt);
  V('agenda : rien des gardes d\'un collègue', !/Garde mater/.test(a.txt));
  V('agenda : une vieille année (2020) n\'est pas servie', !/2020/.test(a.txt.replace(/DTSTAMP:\S+/g, '')));
  V('agenda : lignes au format calendrier (CRLF)', a.txt.indexOf('\r\n') > 0 && a.txt.split('\r\n').every(l => l.length <= 75));
  const b = await getIcs(chL);
  V('agenda : celui du collègue ne montre que les siennes', /SUMMARY:Garde mater/.test(b.txt) && (b.txt.match(/BEGIN:VEVENT/g) || []).length === 2);

  // DON : la garde réa du 28 passe de BOISSY à LEROY → les deux agendas suivent.
  M.set('planning_2026', plan(['', 'V', '18'], ['G', 'G2', 'G']));
  a = await getIcs(ch1);
  // (28/11/2026) L'horodatage du fichier (DTSTAMP) porte la date du jour : le 28/11/2026, il contenait « 20261128 » et ce contrôle tombait à tort.
  V('agenda : après un don, la garde quitte l\'agenda du donneur', !/20261128/.test(a.txt.replace(/DTSTAMP:\S+/g, '')) && /SUMMARY:18h/.test(a.txt));
  V('agenda : … et arrive dans celui du receveur', /DTSTART;VALUE=DATE:20261128/.test((await getIcs(chL)).txt));

  // (31/12/2026) Temps partiels, récups de samedi et formations, demandés par les MAR — jamais les vacances ni le reste.
  {
    const js = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01'];
    const codes = ['TP', 'TP', 'TP', 'R', 'V', 'VA', 'F', 'A', 'RG'];
    M.set('planning_2026', JSON.stringify({ months: [{ days: js.map(date => ({ date, isFerie: date === '2026-11-19', isWeekend: date === '2026-11-21' })),
      doctors: [{ id: 'BOISSY', days: codes.map(status => ({ status })).concat([{ status: '18', form: true }]) }] }] }));
    const t = (await getIcs(ch1)).txt;
    V('agenda : le jour de temps partiel du 20/11 y est', /DTSTART;VALUE=DATE:20261120\r\nDTEND;VALUE=DATE:20261121\r\nSUMMARY:Temps partiel/.test(t), t);
    V('agenda : la récup de samedi du 23/11 y est', /DTSTART;VALUE=DATE:20261123\r\nDTEND;VALUE=DATE:20261124\r\nSUMMARY:Récup de samedi/.test(t), t);
    V('agenda : pas de temps partiel un férié ni un week-end', !/DATE:20261119\r/.test(t) && !/DTSTART;VALUE=DATE:20261121/.test(t), t);
    V('agenda : la formation du 26/11 y est', /DTSTART;VALUE=DATE:20261126\r\nDTEND;VALUE=DATE:20261127\r\nSUMMARY:Formation/.test(t), t);
    V('agenda : formation la journée puis 18 h le soir (01/12) → les deux', /UID:2026-12-01-f@[\s\S]*SUMMARY:Formation/.test(t) && /UID:2026-12-01-h18@[\s\S]*SUMMARY:18h/.test(t), t);
    V('agenda : ni vacances, ni absence, ni repos de garde', (t.match(/BEGIN:VEVENT/g) || []).length === 5, t);
    M.set('planning_2026', plan(['', 'V', '18'], ['G', 'G2', 'G']));
  }

  // NOUVEAU LIEN : l'ancien devient muet.
  r = await appel('/agenda-lien', { code: CODE_MAR, nouveau: true });
  V('agenda : « nouveau lien » en tire un autre', r.j.success && r.j.chemin !== ch1);
  V('agenda : l\'ancien lien ne renvoie plus rien (404)', (await getIcs(ch1)).statut === 404);
  V('agenda : le nouveau fonctionne', (await getIcs(r.j.chemin)).statut === 200);
  V('agenda : un lien inventé → 404', (await getIcs('/agenda/' + 'A'.repeat(32) + '.ics')).statut === 404);
  V('agenda : un chemin mal formé reste refusé (405)', (await getIcs('/agenda/court.ics')).statut === 405);

  // Le GAS ne peut ni écrire ni effacer les liens.
  r = await appel('/push', { token: 'JETON-SECRET', items: { agu_BOISSY: null, ['agj_x']: 'X' } });
  V('agenda : le dépôt du serveur ne touche pas aux liens', M.has('agu_BOISSY') && (r.j.refuses || []).length === 2, r.j);
}

console.log('\n═══ Flux du planning des MAR pour un portail voisin : secteurs, gardes, 18 h — initiales seulement ═══');
{
  /* (21/12/2026) Demande du portail des IADE. Dates calculées sur AUJOURD'HUI (heure de Monaco),
     comme le fait le relais : la semaine en cours, la suivante, et une troisième qui ne doit pas sortir. */
  const plus = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Monaco', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const lundi = plus(auj, -((new Date(auj + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const J = n => plus(lundi, n);                       // J(0) = lundi de cette semaine, J(5) = samedi, J(7) = lundi suivant
  const CLE = 'k'.repeat(40), get = chemin => W.fetch(new Request('https://x' + chemin, { method: 'GET' }), env).then(async r => ({ statut: r.status, txt: await r.text() }));
  const avant = new Map(M), ecrits = [];
  const putVrai = KV.put; KV.put = async (k, v) => { ecrits.push(k); return putVrai(k, v); };

  M.set('secteurs', JSON.stringify([
    { ordre: 1, code: 'VIS', label: 'Viscéral', actif: true },
    { ordre: 2, code: 'REA', label: 'Réanimation', actif: true },
    { ordre: 3, code: 'PED', label: 'Pédiatrie', actif: true, optionnel: true },
    { ordre: 4, code: 'OPH', label: 'Ophtalmo', actif: true, optionnel: true },
    { ordre: 5, code: 'CS', label: 'Consultations', actif: true },
    { ordre: 6, code: 'VIEUX', label: 'Secteur fermé', actif: false },
  ]));
  // 15 jours publiés (J0 … J14) + la bascule d'année éventuelle : chaque jour est rangé dans le planning de SON année.
  const jours = []; for (let i = 0; i <= 14; i++) jours.push(J(i));
  const vide = () => jours.map(() => ({ status: '' }));
  const poser = (lignes, n, e) => { lignes[n] = Object.assign({ status: '' }, e); return lignes; };
  const boissy = vide(), leroy = vide(), chapuis = vide(), durand = vide(), sansInit = vide();
  poser(boissy, 0, { morning: 'VIS', afternoon: 'VIS+REA' });                    // lundi : bloc le matin, bloc + réa l'après-midi
  poser(boissy, 1, { status: 'G', morning: '', afternoon: '' });                  // mardi : garde réa
  poser(boissy, 2, { morning: 'CS-VIS', afternoon: 'VIS', cs: 'CS-VIS' });        // mercredi : consultation le matin
  poser(boissy, 7, { morning: 'REA', afternoon: 'REA' });                         // lundi suivant
  poser(boissy, 14, { morning: 'VIS', afternoon: 'VIS' });                        // 3e semaine : ne sort pas
  poser(leroy, 0, { status: 'V', morning: 'VIS', afternoon: 'VIS' });             // en vacances, secteur resté écrit
  poser(leroy, 1, { status: 'G2' });                                              // garde mater
  poser(leroy, 2, { status: 'VM', morning: 'V', afternoon: 'REA' });              // demi-journée de vacances
  poser(leroy, 5, { morning: 'REA', afternoon: '' });                             // samedi matin en réa
  poser(chapuis, 0, { status: '18', morning: 'VIS', afternoon: 'VIS' });          // 18 h : présent au bloc la journée
  poser(chapuis, 3, { morning: 'PED', afternoon: 'INCONNU' });                    // secteur optionnel utilisé + code inconnu
  poser(chapuis, 4, { status: 'CL', morning: 'REA', afternoon: 'REA' });          // absent
  poser(durand, 0, { morning: 'VIEUX', afternoon: 'VIS' });                       // secteur inactif le matin
  poser(sansInit, 0, { morning: 'VIS', afternoon: 'VIS' });                       // MAR sans initiales : ignoré
  const docs = [['BOISSY', 'AB', boissy], ['LEROY', 'LR', leroy], ['CHAPUIS', 'EC', chapuis], ['DURAND', 'FD', durand], ['MARTINEAU', '', sansInit]];
  const parAnnee = {};
  jours.forEach((d, i) => { (parAnnee[d.slice(0, 4)] = parAnnee[d.slice(0, 4)] || []).push(i); });
  Object.keys(parAnnee).forEach(y => {
    const idx = parAnnee[y];
    M.set('planning_' + y, JSON.stringify({ months: [{ id: y + '-xx', days: idx.map(i => ({ date: jours[i] })),
      doctors: docs.map(([id, initials, l]) => ({ id, initials, days: idx.map(i => l[i]) })) }] }));
  });

  // Guichet fermé tant que le secret n'est pas posé.
  let r = await get('/flux-mar/' + CLE + '.json');
  V('flux MAR : fermé (404) tant que le secret n\'est pas posé', r.statut === 404 && JSON.parse(r.txt).erreur === 'refuse', r);
  env.FLUX_MAR_CLE = 'court';
  V('flux MAR : un secret trop court laisse le guichet fermé', (await get('/flux-mar/court.json')).statut !== 200 && (await get('/flux-mar/' + CLE + '.json')).statut === 404);
  env.FLUX_MAR_CLE = CLE;
  V('flux MAR : mauvaise clé → refus, sans rien dire de plus', (r = await get('/flux-mar/' + 'z'.repeat(40) + '.json')).statut === 404 && r.txt === '{"erreur":"refuse"}', r);
  V('flux MAR : chemin mal formé → refusé comme tout autre GET (405)', (await get('/flux-mar/' + CLE)).statut === 405 && (await get('/flux-mar/.json')).statut === 405);
  r = await W.fetch(new Request('https://x/flux-mar/' + CLE + '.json', { method: 'POST', body: '{}' }), env);
  V('flux MAR : rien à écrire par cette adresse (POST sans effet)', r.status !== 200 || (await r.json()).success === false);

  r = await get('/flux-mar/' + CLE + '.json');
  const f = r.statut === 200 ? JSON.parse(r.txt) : {};
  V('flux MAR : la bonne clé ouvre le flux', r.statut === 200 && Array.isArray(f.semaines), r);
  V('flux MAR : deux semaines, la courante puis la suivante, du lundi au dimanche',
    f.semaines.length === 2 && f.semaines[0].du === J(0) && f.semaines[0].au === J(6) && f.semaines[1].du === J(7) && f.semaines[1].au === J(13), f.semaines.map(s => [s.du, s.au]));
  V('flux MAR : titre lisible (SEMAINE n - DU jj au jj/mm/aaaa)', /^SEMAINE \d{1,2} - DU \d\d au \d\d\/\d\d\/\d{4}$/.test(f.semaines[0].titre), f.semaines[0].titre);
  const S = (w, code) => f.semaines[w].secteurs.find(x => x.code === code);
  const L = (w, code, d) => (S(w, code) || { lignes: [] }).lignes.find(l => l.date === d) || { matin: ['?'], apres_midi: ['?'] };
  const eg = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  V('flux MAR : lundi, bloc viscéral — matin AB et EC, après-midi AB, EC et FD',
    eg(L(0, 'VIS', J(0)).matin, ['AB', 'EC']) && eg(L(0, 'VIS', J(0)).apres_midi, ['AB', 'EC', 'FD']), L(0, 'VIS', J(0)));
  V('flux MAR : « VIS+REA » → le MAR est aussi en réa l\'après-midi', eg(L(0, 'REA', J(0)).matin, []) && eg(L(0, 'REA', J(0)).apres_midi, ['AB']), L(0, 'REA', J(0)));
  V('flux MAR : un MAR en vacances n\'apparaît nulle part, même si son secteur est resté écrit', L(0, 'VIS', J(0)).matin.indexOf('LR') < 0 && L(0, 'VIS', J(0)).apres_midi.indexOf('LR') < 0);
  V('flux MAR : un autre absent (CL) non plus', eg(L(0, 'REA', J(4)).matin, []) && eg(L(0, 'REA', J(4)).apres_midi, []), L(0, 'REA', J(4)));
  V('flux MAR : demi-journée de vacances — absent le matin, en réa l\'après-midi', eg(L(0, 'REA', J(2)).matin, []) && eg(L(0, 'REA', J(2)).apres_midi, ['LR']), L(0, 'REA', J(2)));
  V('flux MAR : la consultation du matin ne sort pas, le bloc de l\'après-midi oui', eg(L(0, 'VIS', J(2)).matin, []) && eg(L(0, 'VIS', J(2)).apres_midi, ['AB']), L(0, 'VIS', J(2)));
  V('flux MAR : aucun secteur de consultation dans la liste', !S(0, 'CS') && !/CS-|Consultations/.test(r.txt));
  V('flux MAR : un secteur inactif ne sort pas', !S(0, 'VIEUX') && !/VIEUX|Secteur fermé/.test(r.txt));
  V('flux MAR : un code inconnu des secteurs ne sort pas', !/INCONNU/.test(r.txt));
  V('flux MAR : secteur optionnel — listé la semaine où il sert, pas l\'autre ; jamais s\'il ne sert pas',
    !!S(0, 'PED') && eg(L(0, 'PED', J(3)).matin, ['EC']) && !S(1, 'PED') && !S(0, 'OPH') && !S(1, 'OPH'), f.semaines.map(s => s.secteurs.map(x => x.code)));
  V('flux MAR : les secteurs sortent dans l\'ordre du classeur, avec leur nom', eg(f.semaines[0].secteurs.map(x => x.code), ['VIS', 'REA', 'PED']) && S(0, 'VIS').nom === 'Viscéral');
  V('flux MAR : lundi → vendredi toujours listés ; le samedi seulement là où quelqu\'un est posté',
    S(0, 'VIS').lignes.length === 5 && S(0, 'REA').lignes.length === 6 && eg(L(0, 'REA', J(5)).matin, ['LR']) && S(1, 'REA').lignes.length === 5, [S(0, 'VIS').lignes.length, S(0, 'REA').lignes.length]);
  const G = (w, d) => f.semaines[w].gardes.find(g => g.date === d) || {};
  V('flux MAR : 7 jours de gardes par semaine', f.semaines[0].gardes.length === 7 && f.semaines[1].gardes.length === 7);
  V('flux MAR : garde réa et garde mater du mardi', eg(G(0, J(1)).garde_rea, ['AB']) && eg(G(0, J(1)).garde_mater, ['LR']), G(0, J(1)));
  V('flux MAR : le 18 h du lundi — et le MAR reste dans son bloc la journée', eg(G(0, J(0)).h18, ['EC']) && eg(G(0, J(0)).garde_rea, []), G(0, J(0)));
  V('flux MAR : semaine suivante lue (réa du lundi)', eg(L(1, 'REA', J(7)).matin, ['AB']), L(1, 'REA', J(7)));
  V('flux MAR : la 3e semaine ne sort pas', r.txt.indexOf(J(14)) < 0);
  V('flux MAR : un MAR sans initiales est ignoré — jamais son identifiant à la place', !/MARTINEAU/.test(r.txt) && eg(L(0, 'VIS', J(0)).matin, ['AB', 'EC']));
  V('flux MAR : AUCUN identifiant (nom de famille) dans la réponse', !/BOISSY|LEROY|CHAPUIS|DURAND/.test(r.txt));
  V('flux MAR : aucun code d\'absence dans la réponse', !/"(V|VM|VA|CL|RG|TP|CTP|CP|status|cs)"/.test(r.txt), (r.txt.match(/"(V|VM|VA|CL|RG|TP|CTP|CP|status|cs)"/g) || []));
  const seules = [...new Set(r.txt.match(/"[A-Z]{2,3}"/g) || [])].sort();
  V('flux MAR : les seules initiales servies sont celles des 4 MAR', eg(seules.filter(x => !/^"(VIS|REA|PED)"$/.test(x)), ['"AB"', '"EC"', '"FD"', '"LR"']), seules);
  V('flux MAR : les champs d\'une semaine sont exactement ceux annoncés', eg(Object.keys(f.semaines[0]), ['type', 'titre', 'du', 'au', 'secteurs', 'gardes']) && eg(Object.keys(f), ['source', 'genere', 'semaines']));
  V('flux MAR : aucune écriture au stockage (quota intact)', ecrits.length === 0, ecrits);

  // Contre-preuve : sans la règle d'absence, le vacancier sortirait — le test ci-dessus le verrait.
  const sansRegle = fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W =').replace('if (FLUX_MAR_ABSENTS.has(l.st)) return;', '');
  const ctx2 = vm.createContext({ console, crypto, TextEncoder, Response, Request, URL, btoa, atob }); ctx2.globalThis = ctx2; vm.runInContext(sansRegle, ctx2);
  const r2 = await ctx2.__W.fetch(new Request('https://x/flux-mar/' + CLE + '.json', { method: 'GET' }), env).then(x => x.json());
  V('CONTRE-PREUVE : la règle d\'absence retirée, le vacancier réapparaît au bloc (le contrôle voit bien quelque chose)',
    r2.semaines[0].secteurs.find(x => x.code === 'VIS').lignes[0].matin.indexOf('LR') >= 0);

  // Changer le secret rend l'ancienne adresse muette.
  env.FLUX_MAR_CLE = 'n'.repeat(40);
  V('flux MAR : secret changé → l\'ancienne adresse ne répond plus, la nouvelle oui', (await get('/flux-mar/' + CLE + '.json')).statut === 404 && (await get('/flux-mar/' + 'n'.repeat(40) + '.json')).statut === 200);

  // Bascule d'année : un jour lu dans le planning de SON année, même si l'année voisine en garde une vieille copie.
  const y0 = J(0).slice(0, 4), yAutre = String(Number(y0) + 1);
  if (!M.has('planning_' + yAutre)) {
    M.set('planning_' + yAutre, JSON.stringify({ months: [{ days: [{ date: J(0) }], doctors: [{ id: 'BOISSY', initials: 'AB', days: [{ status: '', morning: 'REA', afternoon: 'REA' }] }] }] }));
  }
  const f3 = JSON.parse((await get('/flux-mar/' + 'n'.repeat(40) + '.json')).txt);
  V('flux MAR : le lundi reste lu dans le planning de son année', eg(f3.semaines[0].secteurs.find(x => x.code === 'VIS').lignes[0].matin, ['AB', 'EC']));

  /* SEMAINE À CHEVAL SUR DEUX ANNÉES — relevé de la copie réelle le 21/12/2026 : le planning 2026 porte
     les jours jusqu'au dimanche 3 janvier 2027 (mois « 2027-01 »), celui de 2027 commence au lundi 4.
     L'horloge du relais est figée au mercredi 30/12/2026 ; mêmes données, rangées comme en vrai. */
  {
    const FIXE = Date.parse('2026-12-30T10:00:00Z');
    class Horloge extends Date { constructor(...a) { if (a.length) super(...a); else super(FIXE); } static now() { return FIXE; } }
    const ctx3 = vm.createContext({ console, crypto, TextEncoder, Response, Request, URL, btoa, atob, Date: Horloge }); ctx3.globalThis = ctx3;
    vm.runInContext(fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W ='), ctx3);
    const M3 = new Map([['secteurs', M.get('secteurs')]]);
    const mois = (id, dates, lignes) => ({ id, days: dates.map(date => ({ date })), doctors: [{ id: 'BOISSY', initials: 'AB', days: lignes }] });
    M3.set('planning_2026', JSON.stringify({ months: [
      mois('2026-12', ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'], [{ morning: 'VIS', afternoon: 'VIS' }, { status: 'G' }, { status: 'RG' }, { morning: 'REA', afternoon: 'REA' }]),
      mois('2027-01', ['2027-01-01', '2027-01-02', '2027-01-03'], [{ status: 'G2' }, {}, { status: '18' }]) ] }));
    M3.set('planning_2027', JSON.stringify({ months: [ mois('2027-01', ['2027-01-04', '2027-01-05'], [{ morning: 'REA', afternoon: 'VIS' }, { status: 'G' }]) ] }));
    const env3 = { KV: { get: async k => (M3.has(k) ? M3.get(k) : null) }, FLUX_MAR_CLE: CLE };
    const x = await ctx3.__W.fetch(new Request('https://x/flux-mar/' + CLE + '.json', { method: 'GET' }), env3).then(y => y.json());
    V('flux MAR, fin d\'année : semaine 53 du 28/12 au 03/01, puis semaine 1 du 04 au 10/01',
      x.semaines[0].titre === 'SEMAINE 53 - DU 28 au 03/01/2027' && x.semaines[1].titre === 'SEMAINE 1 - DU 04 au 10/01/2027', x.semaines.map(s => s.titre));
    const g = (w, d) => x.semaines[w].gardes.find(q => q.date === d);
    V('flux MAR, fin d\'année : la garde du 1er janvier est lue dans le planning 2026, qui porte ce jour', eg(g(0, '2027-01-01').garde_mater, ['AB']) && eg(g(0, '2027-01-03').h18, ['AB']), g(0, '2027-01-01'));
    V('flux MAR, fin d\'année : le lundi 4 janvier est lu dans le planning 2027',
      eg(x.semaines[1].secteurs.find(q => q.code === 'REA').lignes[0], { date: '2027-01-04', matin: ['AB'], apres_midi: [] }) && eg(g(1, '2027-01-05').garde_rea, ['AB']), x.semaines[1].secteurs.find(q => q.code === 'REA').lignes[0]);
    V('flux MAR, fin d\'année : décembre toujours servi (bloc du 28, garde du 29, réa du 31)',
      eg(x.semaines[0].secteurs.find(q => q.code === 'VIS').lignes[0].matin, ['AB']) && eg(g(0, '2026-12-29').garde_rea, ['AB']) && eg(x.semaines[0].secteurs.find(q => q.code === 'REA').lignes[3].matin, ['AB']));
  }

  // Remise en état pour la suite du banc.
  KV.put = putVrai; delete env.FLUX_MAR_CLE;
  [...M.keys()].forEach(k => { if (!avant.has(k)) M.delete(k); }); avant.forEach((v, k) => M.set(k, v));
}

console.log('\n═══ Planning des IADE montré aux MAR : relu une fois par heure, trié, servi aux seuls MAR ═══');
{
  /* (21/12/2026) Le flux a la forme publiée par le portail des IADE (fiche du 20/12/2026). Initiales fictives. */
  const P = (initiales, role, horaire, surlignage) => ({ initiales, role: role || 'IADE', horaire: horaire || null, surlignage: surlignage || null });
  const FLUX = () => ({ source: 'x', genere: new Date().toISOString(), semaines: [{ type: 'semaine', du: '2027-03-01', au: '2027-03-07',
    secteurs: [
      { nom: 'Bloc VISCERAL', lignes: [{ date: '2027-03-01', salles: '2 (1Ado)', postes: [P('ZP', 'IADE', null, 'jaune'), P('ZC', 'IADE', null, 'bleu'), P('ZP')], note: null }] },
      { nom: 'SSPI BOV', lignes: [{ date: '2027-03-01', salles: null, postes: [P('ZR', 'IADE', '8h-17h22'), P('ZS', 'AS', '8h-15h30')], note: null }] },
      { nom: 'RI', lignes: [{ date: '2027-03-01', salles: null, postes: [P('ZE')], note: 'ECT <b>x</b>' }] },
      { nom: 'MIDL', lignes: [{ date: '2027-03-01', salles: null, postes: [P('ZM')], note: null }] },
      { nom: 'Bloc ORTHO', lignes: [{ date: '2027-03-01', salles: '1', postes: [P('ZL'), P('ZJ', 'IADE', '9h / 18h22')], note: null }] },
      { nom: 'Bloc ORL/OPH', lignes: [{ date: '2027-03-01', salles: '2', postes: [P('ZV'), P('ZW', 'IADE', '8H/17H22 9H/16H30')], note: null }] },
      { nom: 'ENDOSCOPIES', lignes: [{ date: '2027-03-01', salles: null, postes: [P('ZX'), P('ZY', 'AS', '8h-15h30'), P('Durand'), P('Z'), P('<i>')], note: null },
                                      { date: '01/03/2027', salles: null, postes: [P('ZQ')], note: null }] },
      { nom: 'MATER', lignes: [{ date: '2027-03-01', salles: null, postes: [P('ZO')], note: null }] },
      { nom: 'CARDIO', lignes: [{ date: '2027-03-02', salles: null, postes: [P('ZT')], note: '♥ 2 AG' }] },
      { nom: 'Interv.', lignes: [{ date: '2027-03-02', salles: null, postes: [P('ZG')], note: 'Salle 3' }] },
      { nom: 'Secteur inconnu', lignes: [{ date: '2027-03-01', salles: null, postes: [P('ZU')], note: null }] },
    ],
    horaires: [{ nom: '11h30/20H52', lignes: [{ date: '2027-03-01', initiales: 'ZD' }] }, { nom: 'Nuit', lignes: [{ date: '2027-03-01', initiales: 'ZN' }] },
               { nom: 'Astreinte', lignes: [{ date: '2027-03-01', initiales: 'ZA' }] }],
    week_end: [{ date: '2027-03-06', garde: 'ZG', nuit: 'ZN', astreinte_jour: 'ZJ', astreinte_nuit: 'ZA' }],
    repos: [{ date: '2027-03-01', initiales: ['ZZ', 'ZH'] }], notes: ['Le 01/03 : remarque du bas de feuille'], mention_jour: [] }] });
  const CODE_SEC = 'CODESEC88';
  const acc = JSON.parse(M.get('acces')); acc.users.push({ h: await sha256hex(CODE_SEC), role: 'secretariat', id: 'SECR2' }); M.set('acces', JSON.stringify(acc));
  const ecrits = [], putVrai = KV.put; KV.put = async (k, v) => { ecrits.push(k); return putVrai(k, v); };
  let lectures = [], flux = FLUX(), panne = false;
  ctx.fetch = async u => { lectures.push(String(u)); if (panne) throw new Error('panne'); return { json: async () => flux }; };
  const heure = m => Date.UTC(2027, 2, 1, 9, m, 0), attente = [];
  const tic = async m => { attente.length = 0; await W.scheduled({ scheduledTime: heure(m) }, env, { waitUntil: p => attente.push(p) }); await Promise.all(attente); };

  // Fermé tant que l'adresse n'est pas posée.
  await tic(7);
  V('IADE : sans adresse secrète, rien n\'est lu ni écrit', lectures.length === 0 && !M.has('iade_jours'));
  let r = await appel('/iade', { code: CODE_MAR });
  V('IADE : sans rien de lu, un MAR reçoit une liste vide (le planning du jour s\'affiche tel quel)', r.j.success === true && JSON.stringify(r.j.jours) === '{}', r.j);
  env.IADE_FLUX_URL = 'https://portail-iade.test/exec?flux=planning&cle=SECRETE';

  await tic(3);
  V('IADE : hors de la minute 7 et des dizaines, aucune lecture', lectures.length === 0);
  await tic(10);
  V('IADE : rien encore lu → essai à la dizaine de minutes', lectures.length === 1 && lectures[0] === env.IADE_FLUX_URL && M.has('iade_jours'));
  await tic(20);
  V('IADE : une fois lu, plus d\'essai aux dizaines', lectures.length === 1);
  await tic(7);
  V('IADE : relu à la minute 7 de chaque heure', lectures.length === 2);
  V('IADE : planning inchangé → AUCUNE écriture de plus (quota intact)', ecrits.filter(k => k === 'iade_jours').length === 1, ecrits);

  r = await appel('/iade', { code: CODE_MAR });
  const J = r.j.jours || {}, L = (J['2027-03-01'] || {}), eg = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  V('IADE : un MAR lit la copie', r.j.success === true && !!J['2027-03-01'], r.j);
  V('IADE : bloc viscéral — journée de 9 h 22 et pédiatrie, sans doublon', eg(L.s.VIS, [{ i: 'ZP', l: 1 }, { i: 'ZC', p: 1 }]) && L.sal.VIS === '2 (1Ado)', L.s.VIS);
  V('IADE : les 7 secteurs sont rangés sous les codes du portail des MAR',
    eg(Object.keys(L.s).sort(), ['END', 'MAT', 'ORL', 'ORT', 'RI', 'VIS']) && eg(J['2027-03-02'].s, { CI: [{ i: 'ZT' }], RI: [{ i: 'ZG' }] }), [Object.keys(L.s), J['2027-03-02']]);
  V('IADE : orthopédie et ORL — le poste à horaire (leur réveil) est écarté', eg(L.s.ORT, [{ i: 'ZL' }]) && eg(L.s.ORL, [{ i: 'ZV' }]), [L.s.ORT, L.s.ORL]);
  const tout = JSON.stringify(J);
  V('IADE : ni salle de réveil, ni mid-lines, ni secteur inconnu', !/ZR|ZM|ZU/.test(tout));
  V('IADE : aucun aide-soignant', !/ZS|ZY/.test(tout));
  V('IADE : ni les repos ni les remarques du bas de feuille', !/ZZ|ZH|remarque/.test(tout));
  V('IADE : ce qui n\'a pas la forme d\'initiales est écarté (nom, lettre seule, balise)', eg(L.s.END, [{ i: 'ZX' }]) && !/Durand|"Z"|<i>/.test(tout), L.s.END);
  V('IADE : une date mal formée est écartée', !/ZQ/.test(tout));
  V('IADE : une remarque de secteur perd ses balises', L.note.RI === 'ECT bx/b' && !/[<>]/.test(tout), L.note);
  V('IADE : soir, nuit, astreinte', eg(L.soir, [{ i: 'ZD', h: '11h30' }]) && eg(L.nuit, ['ZN']) && eg(L.ast, ['ZA']), L);
  V('IADE : week-end — garde, nuit, astreintes de jour et de nuit', eg(J['2027-03-06'], { s: {}, sal: {}, note: {}, soir: [], nuit: ['ZN'], ast: ['ZA'], garde: ['ZG'], astj: ['ZJ'] }), J['2027-03-06']);
  V('IADE : l\'adresse et sa clé ne sortent jamais', !/SECRETE|portail-iade/.test(JSON.stringify(r.j)) && !/SECRETE|portail-iade/.test(M.get('iade_jours')));

  r = await appel('/iade', { code: CODE_ADMIN });
  V('IADE : le comité lit aussi', r.j.success === true && !!r.j.jours['2027-03-01']);
  V('IADE : refusé sans code, avec un faux code, au secrétariat',
    (await appel('/iade', { code: '' })).statut === 403 && (await appel('/iade', { code: 'FAUX' })).statut === 403 && (await appel('/iade', { code: CODE_SEC })).statut === 403);
  V('IADE : pas d\'accès par une simple adresse (GET refusé)', (await W.fetch(new Request('https://x/iade', { method: 'GET' }), env)).status === 405);
  r = await appel('/read', { code: CODE_ADMIN, keys: ['iade_jours'] });
  V('IADE : la copie n\'est pas lisible par le guichet général', !(r.j.data && r.j.data.iade_jours));
  r = await appel('/push', { token: 'JETON-SECRET', items: { iade_jours: '{"jours":{}}' } });
  V('IADE : le serveur ne peut pas l\'écraser', (r.j.refuses || []).indexOf('iade_jours') >= 0 && !!JSON.parse(M.get('iade_jours')).jours['2027-03-01'], r.j);

  // Leur planning change → une écriture, une seule.
  flux = FLUX(); flux.semaines[0].secteurs[0].lignes[0].postes = [P('ZK')];
  await tic(7);
  V('IADE : leur planning change → une écriture, et les MAR voient le nouveau',
    ecrits.filter(k => k === 'iade_jours').length === 2 && eg((await appel('/iade', { code: CODE_MAR })).j.jours['2027-03-01'].s.VIS, [{ i: 'ZK' }]));
  // Panne ou clé refusée : on garde la copie.
  panne = true; await tic(7); panne = false;
  flux = { erreur: 'refuse' }; await tic(7);
  V('IADE : panne ou clé refusée chez eux → la copie précédente est gardée, rien n\'est écrit',
    ecrits.filter(k => k === 'iade_jours').length === 2 && eg(JSON.parse(M.get('iade_jours')).jours['2027-03-01'].s.VIS, [{ i: 'ZK' }]));
  V('IADE : au plus une lecture de leur portail par passage', lectures.length === 5, lectures.length);

  // Contre-preuve : sans le tri des rôles, les aides-soignants sortiraient.
  const sansTri = fs.readFileSync('../cloudflare/worker.js', 'utf8').replace('export default', 'globalThis.__W =').replace("|| String((p && p.role) || '').toUpperCase() !== 'IADE'", '');
  const ctx4 = vm.createContext({ console, crypto, TextEncoder, Response, Request, URL, btoa, atob }); ctx4.globalThis = ctx4; vm.runInContext(sansTri, ctx4);
  V('CONTRE-PREUVE : le tri des rôles retiré, un aide-soignant apparaît en endoscopie (le contrôle voit bien quelque chose)',
    /ZY/.test(JSON.stringify(ctx4.iadeTrier(FLUX()))) && !/ZY/.test(JSON.stringify(ctx.iadeTrier(FLUX()))));

  KV.put = putVrai; delete env.IADE_FLUX_URL; delete ctx.fetch; M.delete('iade_jours');
}

console.log('\n═══ 3 ter. La version du Worker ne vit qu'+"'"+'à un seul endroit ═══');
{
  /* (16/08/2026) Le fichier portait DEUX versions : un commentaire d'en-tête
     figé à « 2026-08-05.7 » et la constante servie, « 2026-08-13.4 » — huit
     versions d'écart. Le commentaire ne trompait personne en production (c'est
     la constante qui est renvoyée), mais il désignait, un jour de panne, une
     dérive de déploiement inexistante. Le commentaire est supprimé ; ce test
     empêche qu'un second numéro réapparaisse. */
  const brut = fs.readFileSync('../cloudflare/worker.js', 'utf8');
  const constante = brut.match(/const VERSION = '(miroir [\d.-]+)';/);
  V('la constante VERSION est lisible', !!constante, constante && constante[1]);

  /* Toute autre écriture d'une version « miroir AAAA-MM-JJ.N » dans le fichier. */
  const toutes = (brut.match(/miroir \d{4}-\d{2}-\d{2}\.\d+/g) || []);
  V('elle est la SEULE version écrite dans le fichier', toutes.length === 1, toutes);

  /* Et c'est bien elle que le Worker annonce à ses trois guichets. */
  const r = await W.fetch(new Request('https://x/', { method: 'GET' }), env).then(x => x.json());
  V('le guichet de santé annonce cette version exacte',
    r.service === constante[1], { annonce: r.service, fichier: constante[1] });
}

console.log(`\n${ok} OK · ${ko} en échec`);
if (ko) process.exit(1);
