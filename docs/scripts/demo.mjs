// The sample house, as a page of this website: public/demo/index.html. It is the single file that `npm run build` makes, but with `--mode demo`: everything can be changed and nothing saved.
// Always the sample one, whatever HOUSE says: a home of somebody must never end up here.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
execFileSync('npx', ['vite', 'build', '--mode', 'demo', '--outDir', 'docs/public/demo', '--emptyOutDir'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, HOUSE: 'houses/sample' },
});
