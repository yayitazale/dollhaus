// Says what is wrong in the files of a house or of a pack of the catalogue: npm run check -- [name or path of a house, or name of a pack]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';
import { BadData, readData } from '../server/house.mjs';
import { readPacks } from '../server/packs.mjs';
import { LIBRARIES, folderOf, houses } from './folders.mjs';

const packs = await readPacks(LIBRARIES);
const asked = process.argv.slice(2);
const names = asked.length ? asked : [...houses(), ...packs.map((p) => p.id)];
const isHouse = (name) => existsSync(join(name, 'house.json')) || houses().includes(name);
let failed = false;
const tell = (name, mistakes, fine) => {
  if (mistakes.length) failed = true;
  console.log(mistakes.length ? `✗ ${name}: ${mistakes.length} to fix` : `✓ ${name}: ${fine}`);
  for (const { file, what } of mistakes) console.log(`  ${file && `${file}: `}${what}`);
};
for (const name of names) {
  const mistakes = [];
  const pack = !isHouse(name) && packs.find((p) => p.id === name);
  try {
    // The packs have their own check: here they do not get in the way
    const data = await readData({ house: folderOf(pack ? undefined : name), libraries: LIBRARIES, leaveOut: () => {} });
    // The engine looks for the house and the library where the web leaves them
    globalThis.houseData = data;
    const { module: { checkHouse, checkPieces } } = await runnerImport('./src/check.ts');
    if (pack) {
      tell(`pack ${name}`, [...pack.mistakes, ...checkPieces(pack.pieces)], `${pack.pieces.length} pieces, and all of them can be drawn`);
      continue;
    }
    const files = Object.fromEntries(JSON.parse(readFileSync(join(folderOf(name), 'house.json'), 'utf8')).spaces.map((e) => [e.id, e]));
    mistakes.push(...checkHouse(data, files));
  } catch (err) {
    if (!(err instanceof BadData) && !/^There is no house/.test(err.message)) throw err;
    mistakes.push({ file: '', what: err.message });
  }
  tell(name, mistakes, 'everything fits');
}
if (failed) process.exit(1);
