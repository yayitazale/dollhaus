import { describe, expect, it } from 'vitest';
import { correctionOf, savedWith, spacesWith, wrongWith } from '../server/outside.mjs';
import { readData } from '../server/house.mjs';
import { LIBRARIES, folderOf } from '../scripts/folders.mjs';
import { outerWalls, tryOutside } from '../src/outside';
import { allAsPieces } from '../src/as-pieces';
import catalog from './catalog';
import { SPACES, type Space, type Spaces } from '../src/spaces';
import { WRITTEN } from './written';
import { clashes, inWhite, pieceById, sanitize } from '../src/variant';

const all = Object.values(SPACES);
const home = SPACES.home;
const sizeOf = (id: string) => pieceById(id)?.size;
const wallOf = (e: Space, id: string) => e.data.walls.find((m) => m.id === id)!;
const roomOf = (e: Space, id: string) => e.data.rooms.find((z) => z.id === id)!;
const itemOf = (e: Space, id: string) => e.layout.furniture.find((m) => m.id === id)!;
const right = (wall: string, out: number, spaces: Spaces = SPACES) => {
  const c = correctionOf(spaces, 'home', wall, out)!;
  return { c, next: spacesWith(spaces, c) as Spaces };
};

describe('a measure of the outside that is put right', () => {
  it('moves the wall with its corners, the rooms and the inner walls that end at it', () => {
    const { next } = right('facade-east', 0.1);
    expect(wallOf(next.home, 'facade-east').rect).toEqual([11, 0.3, 11.3, 8.5]);
    expect(wallOf(next.home, 'facade-north').rect).toEqual([0, 0, 11.3, 0.3]);
    expect(wallOf(next.home, 'facade-south').rect[2]).toBe(11.3);
    expect(wallOf(next.home, 'facade-west')).toEqual(wallOf(home, 'facade-west'));
    const [was, now] = [home, next.home].map((e) => Math.max(...roomOf(e, 'bedroom').polygon.map((p) => p[0])));
    expect(now - was).toBeCloseTo(0.1, 5);
    expect(roomOf(next.home, 'living-room')).toEqual(roomOf(home, 'living-room'));
    // No inner wall is left short
    for (const m of home.data.walls) if (Math.abs(m.rect[2] - 10.9) < 0.02) expect(wallOf(next.home, m.id).rect[2], m.id).toBeCloseTo(11, 5);
  });
  it('takes what is against it, with what is on top, and leaves the rest', () => {
    const { next } = right('facade-east', 0.1);
    for (const id of ['bed', 'nightstand-left', 'lamp-left']) expect(itemOf(next.home, id).center[0] - itemOf(home, id).center[0], id).toBeCloseTo(0.1, 5);
    expect(itemOf(next.home, 'sofa')).toEqual(itemOf(home, 'sofa'));
    expect(next.home.data.fixtures.find((q) => q.id === 'fridge')).toEqual(home.data.fixtures.find((q) => q.id === 'fridge'));
  });
  it('takes a terrace with it, as big as it was', () => {
    const { next } = right('facade-south', 0.2);
    const [a, b] = [home, next.home].map((e) => e.data.terraces[0]);
    expect(b.polygon).toEqual(a.polygon.map(([x, z]) => [x, expect.closeTo(z + 0.2, 5)]));
    expect(itemOf(next.home, 'terrace-table').center[1]).toBeCloseTo(itemOf(home, 'terrace-table').center[1] + 0.2, 5);
  });
  it('leaves every outline as straight as it was, also that of a terrace at its corner', () => {
    for (const wall of ['facade-north', 'facade-east', 'facade-south', 'facade-west']) {
      const { data } = right(wall, -0.2).next.home;
      for (const z of [...data.rooms, ...data.terraces]) z.polygon.forEach((p, i) => {
        const q = z.polygon[(i + 1) % z.polygon.length];
        expect(p[0] === q[0] || p[1] === q[1], `${wall} ${z.id}`).toBe(true);
      });
    }
    expect(right('facade-west', -0.2).next.home.data.terraces).toEqual(home.data.terraces);
  });
  it('and back leaves everything as it was', () => {
    for (const wall of ['facade-north', 'facade-east', 'facade-south', 'facade-west']) for (const out of [0.1, -0.1]) {
      const { next } = right(wall, out);
      const back = right(wall, -out, next).next;
      expect(back.home.data.walls.map((m) => m.rect), wall).toEqual(home.data.walls.map((m) => m.rect));
      expect(back.home.data.fixtures.map((q) => q.rect), wall).toEqual(home.data.fixtures.map((q) => q.rect));
    }
  });
  it('changes nothing once the files of the home have the right measure', () => {
    const { c, next } = right('facade-east', 0.1);
    expect(spacesWith(next, c)).toEqual(next);
  });
  it('is only of outer walls, and of a metre at most', () => {
    for (const m of home.data.walls.filter((q) => q.type === 'partition')) expect(correctionOf(SPACES, 'home', m.id, 0.1), m.id).toBeNull();
    for (const out of [0, 1.5, NaN]) expect(correctionOf(SPACES, 'home', 'facade-east', out)).toBeNull();
  });
  it('says why it cannot be', () => {
    const spaces = structuredClone(SPACES);
    Object.assign(wallOf(spaces.home, 'facade-north').openings!.find((h) => h.id === 'v-study')!, { from: 9, to: 10.6 });
    expect(wrongWith(spaces, correctionOf(spaces, 'home', 'facade-east', -0.5)!)).toMatchObject({ why: 'openings' });
    expect(wrongWith(SPACES, correctionOf(SPACES, 'home', 'facade-east', 0.1)!)).toBeNull();
  });
  it('goes through all the floors that have the wall', async () => {
    const { spaces } = await readData({ house: folderOf('two-floors'), libraries: LIBRARIES }) as { spaces: Spaces };
    const { c, next } = right('facade-east', 0.1, spaces);
    expect(Object.keys(c.floors).sort()).toEqual(['first-floor', 'home']);
    for (const [id, wall] of [['home', 'facade-east'], ['first-floor', 'upper-east']]) expect(wallOf(next[id], wall).rect[2] - wallOf(spaces[id], wall).rect[2], id).toBeCloseTo(0.1, 5);
  });
});

describe('what is saved', () => {
  const plan = { kind: 'plan', id: 'plan-x', name: 'Other walls', plan: { walls: { 'wall-1': { rect: [8, 6, 10.9, 6.1] } } } };
  const { c, next } = right('facade-east', 0.1);
  it('follows the wall too: inner walls, and furniture placed by hand or from the catalogue', () => {
    expect((savedWith(plan, c, SPACES, sizeOf) as typeof plan).plan.walls['wall-1'].rect).toEqual([8, 6, 11, 6.1]);
    const size = sizeOf('bookcase-white') ?? [...[] as never];
    const from = size.length ? 'bookcase-white' : home.layout.furniture[0].id;
    const d = { ...inWhite(), id: 'd', name: 'D', furniture: { desk: { center: [10.5, 1.5] }, sofa: { center: [2, 6] }, bed: { color: '#aabbcc' } }, added: [{ id: 'n-1', from, room: 'bedroom', center: [10.8, 8], turn: 270, size: [0.4, 0.2, 1] }] };
    const r = savedWith(d, c, SPACES, sizeOf) as typeof d;
    expect(r.furniture.desk.center[0]).toBeCloseTo(10.6, 5);
    expect(r.furniture.sofa).toEqual(d.furniture.sofa);
    expect(r.furniture.bed).toEqual(d.furniture.bed);
    expect(r.added[0].center[0]).toBeCloseTo(10.9, 5);
  });
  it('still fits the home', () => {
    const v = sanitize({ ...inWhite(), id: 'd', name: 'D' }, next.home.data, next.home.layout, next.home.proposals)!;
    const [was, now] = [clashes(inWhite(), [], home.data, home.layout, home.proposals), clashes(v, [], next.home.data, next.home.layout, next.home.proposals)];
    expect([...now.keys()]).toEqual([...was.keys()]);
  });
  it('is announced before: how much there is, what no longer fits and the plans that would be broken', () => {
    const files = [plan, { ...inWhite(), id: 'd', name: 'Mine', of: 'plan-x' }];
    const r = tryOutside(all, files, 'home', 'facade-east', 0.1)!;
    expect(r).toMatchObject({ wrong: null, broken: [], plans: 2, layouts: 2, adjust: [], names: [] });
    // A table of its own in the way of the wall that comes in
    const full = { ...inWhite(), id: 'e', name: 'Tight', furniture: { sofa: { center: [1.6, 6.9] }, armchair: { center: [3, 6.9] } } };
    expect(() => tryOutside(all, [full], 'home', 'facade-west', -0.5)).not.toThrow();
  });
});

it('the walls at the ends of a measure are found from inside and from outside', () => {
  const inside = { axis: 'x' as const, from: 0.3, a: 10.9, strip: [0.3, 8.5] as [number, number] };
  expect(outerWalls(all, 'home', home.data, inside, false)).toEqual({ from: 'facade-west', to: 'facade-east' });
  expect(outerWalls(all, 'home', home.data, { ...inside, from: 0, a: 11.2 }, true)).toEqual({ from: 'facade-west', to: 'facade-east' });
  expect(outerWalls(all, 'home', home.data, { ...inside, from: 4, a: 5 }, false)).toEqual({ from: null, to: null });
});

it('what was built in goes with the wall as it did, now that it is pieces', () => {
  for (const wall of ['facade-north', 'facade-east', 'facade-south', 'facade-west']) for (const out of [0.1, -0.1]) {
    // The server corrects the files of the home, and then the web makes the pieces
    const after = allAsPieces(spacesWith(WRITTEN, correctionOf(WRITTEN, 'home', wall, out)!) as Spaces, catalog.furniture);
    const { next } = right(wall, out);
    const built = (e: Space) => e.layout.furniture.filter((m) => m.was).map((m) => [m.id, m.center]);
    expect(built(next.home), `${wall} ${out}`).toEqual(built(after.home));
    expect(next.home.data.converted?.map((q) => q.rect), `${wall} ${out}`).toEqual(after.home.data.converted?.map((q) => q.rect));
  }
});
