/**
 * Publication d'une version : numéro calculé à partir des commits depuis la dernière
 * étiquette (versionnage sémantique, convention « Conventional Commits ») :
 *
 *   fix: …                         → correctif   2.1.0 → 2.1.1
 *   feat: …                        → mineure     2.1.0 → 2.2.0
 *   feat!: … ou « BREAKING CHANGE » → majeure     2.1.0 → 3.0.0
 *
 * Met à jour package.json, CHANGELOG.md, crée le commit et l'étiquette vX.Y.Z.
 *
 *   node scripts/release.js           publier si des changements le justifient
 *   node scripts/release.js --dry     afficher sans rien modifier
 *   node scripts/release.js --auto    comme sans option, mais ignore (sans échouer)
 *                                     un dossier non commité : utilisé par « npm run build »
 *   node scripts/release.js --major   imposer le niveau (--major / --minor / --patch)
 *   --breaking="texte"               décrire un changement important pour l'utilisateur
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const git = (cmd) => execSync(`git ${cmd}`, { cwd: root, encoding: 'utf8' }).trim();
const args = new Set(process.argv.slice(2).filter((a) => !a.startsWith('--breaking=')));
const breakingNotes = process.argv.slice(2).filter((a) => a.startsWith('--breaking=')).map((a) => a.slice(11));

const LEVELS = ['patch', 'minor', 'major'];
const TYPE_LEVEL = { fix: 'patch', perf: 'patch', feat: 'minor' };

function lastTag() {
  try { return git('describe --tags --abbrev=0 --match "v[0-9]*"'); } catch { return null; }
}

/** Commits depuis la dernière étiquette : { type, breaking, description }. */
function commitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : 'HEAD';
  const raw = git(`log ${range} --no-merges --format=%s%x1f%b%x1e`);
  return raw.split('\x1e').map((c) => c.trim()).filter(Boolean).map((c) => {
    const [subject, body = ''] = c.split('\x1f');
    const m = subject.match(/^(\w+)(\([^)]*\))?(!)?:\s*(.+)$/);
    if (!m) return null;
    return { type: m[1], breaking: Boolean(m[3]) || /^BREAKING[ -]CHANGE:/m.test(body), description: m[4] };
  }).filter((c) => c && c.type !== 'chore' || (c && c.breaking));
}

function bumpLevel(commits) {
  for (const l of ['major', 'minor', 'patch']) if (args.has(`--${l}`)) return l;
  let level = null;
  for (const c of commits) {
    const l = c.breaking ? 'major' : TYPE_LEVEL[c.type];
    if (l && (!level || LEVELS.indexOf(l) > LEVELS.indexOf(level))) level = l;
  }
  return level;
}

function bump(version, level) {
  const [maj, min, pat] = version.split('.').map(Number);
  if (level === 'major') return `${maj + 1}.0.0`;
  if (level === 'minor') return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

function changelogSection(version, commits) {
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const list = (items) => items.map((c) => `- ${cap(c.description)}`).join('\n');
  const breaking = commits.filter((c) => c.breaking);
  const feats = commits.filter((c) => c.type === 'feat' && !c.breaking);
  const fixes = commits.filter((c) => (c.type === 'fix' || c.type === 'perf') && !c.breaking);
  const date = new Date().toISOString().slice(0, 10);
  return [
    `## ${version} — ${date}`,
    breaking.length ? `\n### Changements importants\n\n${list(breaking)}` : '',
    feats.length ? `\n### Nouveautés\n\n${list(feats)}` : '',
    fixes.length ? `\n### Corrections\n\n${list(fixes)}` : '',
    '',
  ].filter((s) => s !== '').join('\n') + '\n';
}

function main() {
  const pkgFile = path.join(root, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  const tag = lastTag();
  const commits = commitsSince(tag).concat(breakingNotes.map((description) => ({ type: 'feat', breaking: true, description })));
  const level = bumpLevel(commits);

  if (!level) {
    console.log(`[version] ${pkg.version} : aucun changement à publier depuis ${tag || 'le début'}.`);
    return;
  }
  const next = bump(pkg.version, level);
  console.log(`[version] ${pkg.version} → ${next} (${level}, ${commits.length} changement(s) depuis ${tag || 'le début'})`);
  if (args.has('--dry')) { process.stdout.write(changelogSection(next, commits)); return; }

  if (git('status --porcelain --untracked-files=no')) {
    const msg = '[version] Des modifications ne sont pas commitées : publication ignorée. Commitez, puis relancez.';
    if (args.has('--auto')) { console.warn(msg); return; }
    console.error(msg);
    process.exit(1);
  }

  execSync(`npm version ${next} --no-git-tag-version`, { cwd: root, stdio: 'ignore' });
  const logFile = path.join(root, 'CHANGELOG.md');
  const header = '# Historique des versions — StockFlow\n\n';
  const previous = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').replace(header, '') : '';
  fs.writeFileSync(logFile, header + changelogSection(next, commits) + '\n' + previous);

  git('add package.json package-lock.json CHANGELOG.md');
  git(`commit -m "chore(release): v${next}"`);
  git(`tag -a v${next} -m "StockFlow ${next}"`);
  console.log(`[version] Version ${next} publiée (étiquette v${next}).`);
}

main();
