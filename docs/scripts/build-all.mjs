// Builds the website with the documentation of the last releases, so that whoever stays on an older one can read theirs:
//   site/                latest release (before the first one, what there is here)
//   site/vX.Y.Z/         the previous ones, DOCS_KEEP in all (5)
//   site/versions.json   the list the version selector reads
// GitHub Pages replaces everything each time, so each version is built again from its tag: it needs the whole history.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Where the website is served: /dollhaus/ in GitHub Pages */
const ROOT = process.env.DOCS_ROOT ?? '/';
const KEEP = Math.max(1, Number.parseInt(process.env.DOCS_KEEP ?? '5', 10) || 5);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const repo = git('rev-parse', '--show-toplevel');
const output = join(repo, 'site');
const run = (cwd, command, args, env = {}) =>
  execFileSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });

const hasDocs = (tag) => {
  try {
    execFileSync('git', ['cat-file', '-e', `${tag}:docs/package.json`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

/** Installs what is missing and builds the documentation of the copy of the repository in `folder` */
function build(folder, base, version, to) {
  for (const f of [folder, join(folder, 'docs')]) if (!existsSync(join(f, 'node_modules'))) run(f, 'npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund']);
  console.log(`\n${version}: ${base}`);
  run(join(folder, 'docs'), 'npm', ['run', 'build', '--', '--outDir', to], { DOCS_BASE: base, DOCS_VERSION: version, DOCS_ROOT: ROOT });
}

const tags = git('tag', '--list', 'v*', '--sort=-v:refname').split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t) && hasDocs(t)).slice(0, KEEP);
const versions = [];
const copies = [];
rmSync(output, { recursive: true, force: true });
try {
  if (!tags.length) {
    build(repo, ROOT, 'main', output);
    versions.push({ version: 'main', path: ROOT, latest: true });
  }
  for (const [i, tag] of tags.entries()) {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), 'dollhaus-docs-')));
    git('worktree', 'add', '--detach', folder, tag);
    copies.push(folder);
    const path = i ? `${ROOT}${tag}/` : ROOT;
    build(folder, path, tag, join(folder, 'site'));
    cpSync(join(folder, 'site'), i ? join(output, tag) : output, { recursive: true });
    versions.push({ version: tag, path, latest: !i });
  }
  writeFileSync(join(output, 'versions.json'), JSON.stringify(versions, null, 2));
} finally {
  for (const folder of copies) git('worktree', 'remove', '--force', folder);
}
