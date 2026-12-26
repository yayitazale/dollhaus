// Compares one or several layouts with the current one: npm run evaluate -- [id …]
// Of another floor: --space <id>
// To measure several proposals together, their ids separated by commas
import { runnerImport } from 'vite';
import { readData } from '../server/house.mjs';
import { LIBRARIES, folderOf } from './folders.mjs';

// HOUSE=<name or path> chooses the house. The engine looks for it and for the library where the web leaves them
globalThis.houseData = await readData({ house: folderOf(), libraries: LIBRARIES });
const args = process.argv.slice(2);
const at = args.indexOf('--space');
const [space] = at < 0 ? ['home'] : args.splice(at, 2).slice(1);
const { module: { SPACES } } = await runnerImport('./src/spaces.ts');
if (!SPACES[space]) {
  console.error(`This house has no “${space}” space. There are: ${Object.keys(SPACES).join(', ')}`);
  process.exit(1);
}
const { data: home, layout: current, proposals } = SPACES[space];
const { module: { assess } } = await runnerImport('./src/evaluate.ts');
const { module: { unfold } } = await runnerImport('./src/proposals.ts');
const proposal = (id) => {
  const p = proposals.find((x) => x.id === id);
  if (p) return p;
  console.error(`There is no layout “${id}”. There are: ${proposals.map((x) => x.id).join(', ')}`);
  process.exit(1);
};
const all = [current, ...args.filter((i) => i !== current.id).map((i) => unfold(current, ...i.split(',').map(proposal)))];
const inf = all.map((d) => assess(home, d));

const row = (t, c) => console.log(t.padEnd(36) + c.map((x) => String(x).padStart(24)).join(''));
row('', all.map((d) => d.name.slice(0, 22)));
console.log('\nRoutes: metres / narrowest gap in cm');
inf[0].trips.forEach((r, i) => row(r.name, inf.map(({ trips: q }) => (q[i].metres === null ? 'no way through' : `${q[i].metres} m / ${q[i].width}`))));
console.log('\nFree depth in front, in cm');
for (const k of new Set(inf.flatMap((x) => Object.keys(x.inFront)))) row(k, inf.map((x) => x.inFront[k] ?? '-'));
console.log('\nFree floor');
for (const k of Object.keys(inf[0].free)) row(k, inf.map((x) => `${x.free[k].m2} m² (${x.free[k].pct} %)`));
let wrong = false;
inf.forEach((x, i) => {
  for (const [id, p] of Object.entries(x.problems)) {
    wrong = true;
    console.log(`\n${all[i].name}: ${id} ${p.join(', ')}`);
  }
});
if (wrong) process.exit(1);
