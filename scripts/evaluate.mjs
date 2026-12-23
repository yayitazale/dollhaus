// Compares one or several layouts with the current one: npm run evaluate -- [id …]
// To measure several proposals together, their ids separated by commas
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import { readData } from '../server/house.mjs';
import { LIBRARY, folderOf } from './folders.mjs';

// HOUSE=<name or path> chooses the house
const house = folderOf();
const read = (r) => JSON.parse(readFileSync(r, 'utf8'));
// The engine looks for the house and the library where the web leaves them
globalThis.houseData = await readData({ house, libraries: [LIBRARY] });
const { module: { assess } } = await runnerImport('./src/evaluate.ts');
const { module: { unfold } } = await runnerImport('./src/proposals.ts');
const home = read(`${house}/home.json`);
const current = read(`${house}/layouts/current.json`);
const ids = process.argv.slice(2);
const all = [current, ...ids.filter((i) => i !== 'current').map((i) => unfold(current, ...i.split(',').map((x) => read(`${house}/layouts/${x}.json`))))];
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
