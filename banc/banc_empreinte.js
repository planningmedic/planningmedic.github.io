/* ═══ BANC — ON NE RELANCE QUE CE QUI PEUT AVOIR CHANGÉ (25/12/2026) ═══
   Les 49 scénarios de génération des gardes font l'essentiel de la durée du banc. Ils se
   relançaient à la moindre retouche de gardes.gs, parce que ce nom était « trouvé » dans
   « generateur_gardes.gs ». On vérifie sur une copie du dépôt, dans les deux sens : ce qui
   ne les concerne pas ne les relance plus, ce qui les concerne les relance TOUJOURS. */
const fs = require('fs'), path = require('path'), os = require('os');
const { execSync, execFileSync } = require('child_process');
let ok = 0, ko = 0;
const V = (t, c, d) => { if (c) { ok++; console.log('  ✓ ' + t); } else { ko++; console.log('  ✗ ' + t + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const RACINE = path.join(__dirname, '..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'emp-'));
execSync('git ls-files', { cwd: RACINE, encoding: 'utf8' }).split('\n').filter(f => /^(banc|gas|simulateur|partage)\/|^[^/]+\.(js|gs|html)$/.test(f) && fs.existsSync(path.join(RACINE, f)))
  .forEach(f => { fs.mkdirSync(path.dirname(path.join(T, f)), { recursive: true }); fs.copyFileSync(path.join(RACINE, f), path.join(T, f)); });
execSync('git init -q && git add -A && git -c user.name=b -c user.email=b@b commit -qm x', { cwd: T });
const LOURDS = fs.readdirSync(__dirname).filter(f => /\.js$/.test(f) && /simulateur', ?'harness/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
const emp = () => { const o = {}; execFileSync('node', ['empreinte.js', ...LOURDS], { cwd: path.join(T, 'banc'), encoding: 'utf8' }).trim().split('\n').forEach(l => { const [f, e] = l.split(' '); o[f] = e; }); return o; };
const base = emp();
const touche = (f, modif) => { const p = path.join(T, f), t = fs.readFileSync(p, 'utf8'), u = modif(t); fs.writeFileSync(p, u); const e = emp(); fs.writeFileSync(p, t); return u === t ? -1 : LOURDS.filter(s => e[s] !== base[s] || e[s] === '-').length; };
const dans = nom => t => t.replace('\nfunction ' + nom + '(', '\nfunction ' + nom + '(/* x */');
const N = LOURDS.length;
V('même contenu, mêmes empreintes', JSON.stringify(emp()) === JSON.stringify(base) && N > 0, N);
let n = touche('gas/generateur_gardes.gs', t => t + '\n// x'); V('générateur touché : tous relancés', n === N, [n, N]);
n = touche('simulateur/harness.js', t => t + '\n// x'); V('harnais touché : tous relancés', n === N, [n, N]);
n = touche('gas/code.gs', dans('getMedecinFlags')); V('code.gs, fonction dont le générateur se sert : tous relancés', n === N, [n, N]);
n = touche('gas/code.gs', dans('_paieModeEmploiHtml_')); V('code.gs, fonction de mail : la plupart ne bougent pas', n >= 0 && n < N / 2, [n, N]);
n = touche('gas/gardes.gs', t => t + '\n// x'); V('gardes.gs touché : seuls ceux qui le lisent (avant : tous)', n > 0 && n < N / 2, [n, N]);
n = touche('admin.html', t => t + '\n'); V('page admin touchée : seuls ceux qui la lisent', n > 0 && n < N / 4, [n, N]);
fs.rmSync(T, { recursive: true, force: true });
console.log(`\n${ok} OK · ${ko} en échec`);
process.exit(ko ? 1 : 0);
