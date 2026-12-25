import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOUSES, LIBRARY, folderOf, houses } from '../scripts/folders.mjs';
import { bareStyle } from '../server/bare.mjs';
import { readData } from '../server/house.mjs';
import { checkHouse } from '../src/check';
import { CATALOG } from '../src/fixtures';
import { FURNITURE } from '../src/furniture';
import { MODELS } from '../src/models';
import { route } from '../src/route';
import { obstacles } from '../src/walk';
import type { Data } from '../src/data';

const read = async (house: string) => (await readData({ house: folderOf(house), libraries: [LIBRARY] })) as Data;
const filesOf = (house: string) => Object.fromEntries((JSON.parse(readFileSync(`${folderOf(house)}/house.json`, 'utf8')) as { spaces: { id: string; data: string; style: string; layout: string }[] }).spaces.map((s) => [s.id, s]));
const problems = (d: Data) => checkHouse(d, filesOf('sample')).map((p) => p.what);
const sample = await read('sample');
// Each proposal is checked whole, so two are enough to see what the checker says, and it takes half the time
sample.spaces.home.proposals = sample.spaces.home.proposals.filter((p) => ['living-room-window', 'study-guests'].includes(p.id));
/** The problems of the sample house once something in it is broken */
const broken = (how: (home: Data['spaces']['home']) => void) => {
  const d = structuredClone(sample);
  how(d.spaces.home);
  return problems(d).join('\n');
};

describe('the houses of the repository', () => {
  it.each(houses(HOUSES.slice(1)))('%s: everything fits', async (house) => {
    expect(checkHouse(await read(house), filesOf(house))).toEqual([]);
  }, 60000);
  it('in the sample one, you can walk from any room to any other', () => {
    const { data, layout } = sample.spaces.home;
    const [first, ...others] = [...data.rooms, ...data.terraces];
    for (const z of others) expect(route(first.view.pos, z.view.pos, obstacles(data, layout, true), data), z.id).not.toBeNull();
  });
  it('each file of the library is valid and its ids are not repeated', () => {
    for (const f of readdirSync(LIBRARY).filter((n) => n.endsWith('.json'))) {
      const d = JSON.parse(readFileSync(`${LIBRARY}/${f}`, 'utf8'));
      for (const list of Array.isArray(d) ? [d] : (Object.values(d).filter(Array.isArray) as { id?: string }[][])) {
        const ids = list.map((x) => x.id).filter(Boolean);
        expect(new Set(ids).size, f).toBe(ids.length);
      }
    }
    // Meshes of others are not part of the program
    expect(existsSync(`${LIBRARY}/models`)).toBe(false);
  });
});

describe('docs/house-format.md', () => {
  const page = readFileSync(new URL('../docs/house-format.md', import.meta.url), 'utf8');
  it('names every kind of furniture, fixture and model', () => {
    for (const id of [...Object.keys(FURNITURE), ...Object.keys(CATALOG), ...Object.keys(MODELS)]) expect(page).toContain(`\`${id}\``);
  });
});

describe('the checker tells what is wrong', () => {
  it('nothing, if the home is only a plan so far', () => {
    const d = structuredClone(sample);
    delete d.spaces.garage;
    const { home } = d.spaces;
    Object.assign(home, { bare: true, layout: { id: 'current', name: '', furniture: [] }, style: bareStyle(home.data.rooms.map((z) => z.id), home.data.terraces.map((z) => z.id)), derived: [], proposals: [] });
    expect(problems(d)).toEqual([]);
  });
  it('a date that is not a day', () => {
    expect(broken((h) => { h.date = 'today'; })).toMatch(/2026-12-24/);
  });
  it('a piece of furniture that is on top of another', () => {
    expect(broken((h) => { h.layout.furniture.find((m) => m.id === 'study-table')!.center = [...h.layout.furniture.find((m) => m.id === 'desk')!.center]; })).toMatch(/study-table/i);
  });
  it('a room that is not closed', () => {
    expect(broken((h) => { h.data.walls = h.data.walls.filter((w) => w.id !== 'hall-study'); })).toMatch(/study/i);
  });
  it('an opening that sticks out of its wall', () => {
    expect(broken((h) => { h.data.walls.flatMap((w) => w.openings ?? []).find((o) => o.id === 'v-bedroom')!.to = 20; })).toMatch(/v-bedroom/);
  });
  it('a floor area that does not match what is drawn', () => {
    expect(broken((h) => { h.data.rooms.find((r) => r.id === 'bedroom')!.surface = 30; })).toMatch(/bedroom/i);
  });
  it('a type of furniture or a material that does not exist', () => {
    expect(broken((h) => { h.layout.furniture[0].type = 'spaceship'; })).toMatch(/spaceship/);
    expect(broken((h) => { h.style.rooms.bedroom.floor = 'lava'; })).toMatch(/lava/);
  });
  it('a door that cannot be walked through', () => {
    expect(broken((h) => { h.data.walls.find((w) => w.id === 'hallway-bathroom')!.openings = []; })).toMatch(/bathroom/i);
  });
});
