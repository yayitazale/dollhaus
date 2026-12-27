// The number of the next release: year, month and a third figure that starts again at 0 each month (docs/releases.md).
//   node scripts/next-version.mjs      it is written from the last one, in .release-please-manifest.json, and today's date
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** `last` is the version already published, such as 2027.1.0. The month is that of UTC. */
export function nextVersion(last, today = new Date()) {
  if (!/^\d+\.\d+\.\d+$/.test(last)) throw new Error(`Not a version: ${last}`);
  const [year, month, count] = last.split('.').map(Number);
  const [y, m] = [today.getUTCFullYear(), today.getUTCMonth() + 1];
  // It never goes back, not even with a clock that is behind
  return y > year || (y === year && m > month) ? `${y}.${m}.0` : `${year}.${month}.${count + 1}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(nextVersion(JSON.parse(readFileSync(new URL('../.release-please-manifest.json', import.meta.url), 'utf8'))['.']));
}
