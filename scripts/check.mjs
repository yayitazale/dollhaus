// Says what is wrong in the files of a house: npm run check -- [name or path]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';
import { BadData, readData } from '../server/house.mjs';
import { LIBRARY, folderOf, houses } from './folders.mjs';

const names = process.argv.slice(2).length ? process.argv.slice(2) : houses();
let failed = false;
for (const name of names) {
  const mistakes = [];
  try {
    const house = folderOf(name);
    const data = await readData({ house, libraries: [LIBRARY] });
    // The engine looks for the house and the library where the web leaves them
    globalThis.houseData = data;
    const { module: { checkHouse } } = await runnerImport('./src/check.ts');
    const files = Object.fromEntries(JSON.parse(readFileSync(join(house, 'house.json'), 'utf8')).spaces.map((e) => [e.id, e]));
    mistakes.push(...checkHouse(data, files));
  } catch (err) {
    if (!(err instanceof BadData) && !/^There is no house/.test(err.message)) throw err;
    mistakes.push({ file: '', what: err.message });
  }
  if (mistakes.length) failed = true;
  console.log(mistakes.length ? `✗ ${name}: ${mistakes.length} to fix` : `✓ ${name}: everything fits`);
  for (const { file, what } of mistakes) console.log(`  ${file && `${file}: `}${what}`);
}
if (failed) process.exit(1);
