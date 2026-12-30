import { describe, expect, it } from 'vitest';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { readData } from '../server/house.mjs';
import { checkHouse } from '../src/check';
import { envelope, fromRect, inRect } from '../src/geometry';
import { problems } from '../src/fitting';
import { allOf, floorsOf, linkFloors, type Spaces } from '../src/spaces';
import { along, fixtureRects, holes, landing, pathLength, stairsOf } from '../src/stairs';
import { dayAt, blendDay, dayMap } from '../src/lights';
import { obstacles } from '../src/walk';
import { withFixed } from '../src/fixture-changes';
import { builtIn } from '../src/variant';
import type { Data } from '../src/data';
import type { Fixture, Rect } from '../src/types';

const read = async (house: string) => (await readData({ house: folderOf(house), libraries: [LIBRARY] })) as Data;
const two = await read('two-floors');
const sample = await read('sample');
const files = Object.fromEntries(Object.keys(two.spaces).map((id) => [id, { data: `${id}.json`, style: 'style', layout: 'layout' }]));
const stairsIn = (s: Spaces) => s.home.data.fixtures.find((q) => q.type === 'stairs')!;
/** What the checker says of the two-floor house once something in it is broken */
const broken = (how: (s: Spaces) => void) => {
  const d = structuredClone(two);
  how(d.spaces);
  return checkHouse(d, files).map((p) => p.what).join('\n');
};

describe('floors', () => {
  it('go from the lowest to the highest, without the garage that is on its own', () => {
    const s = { home: two.spaces.home, attic: { ...two.spaces.home, id: 'attic', elevation: 5.8 }, garage: { ...two.spaces.home, id: 'garage' }, cellar: { ...two.spaces.home, id: 'cellar', elevation: -2.9 } } as Spaces;
    expect(floorsOf(s).map((e) => e.id)).toEqual(['cellar', 'home', 'attic']);
  });
  it('a home and a garage on its own keep their plans, and share their designs', () => {
    const linked = linkFloors(sample.spaces);
    for (const id of ['home', 'garage']) expect(linked[id].data).toEqual(sample.spaces[id].data);
    expect(allOf(linked).map((e) => [e.id, e.house?.current])).toEqual([['home', 'Current house'], ['garage', 'Current house']]);
    expect(linkFloors({ home: sample.spaces.home }).home.house).toBeUndefined();
  });
  it('the stairs learn how high they climb and open a hole in the floor above', () => {
    const linked = linkFloors(two.spaces);
    const q = stairsIn(linked);
    expect(q.rise).toBe(two.spaces['first-floor'].elevation);
    const well = linked['first-floor'].data.fixtures.find((x) => x.type === 'stairwell')!;
    expect(well).toMatchObject({ id: `well-${q.id}`, stairs: q.id, rect: q.rect, room: 'landing' });
    expect(holes(linked['first-floor'].data, 'stairwell')).toEqual(holes(linked.home.data, 'stairs'));
    // The files are not touched
    expect(stairsIn(two.spaces).rise).toBeUndefined();
  });
  it('light comes down the stairs', () => {
    const light = (s: Spaces) => { const m = dayMap(s.home.data); return dayAt(m, blendDay(m, m.windows.map(() => 0)), [4, 2.8]); };
    expect(light(two.spaces)).toBe(0);
    expect(light(linkFloors(two.spaces))).toBeGreaterThan(0.05);
  });
});

const shapes: [string, Rect, Partial<Fixture>][] = [
  ['straight', [1, 1, 2, 4.4], {}],
  ['l', [1, 1, 3.6, 3.8], { width: 0.9 }],
  ['u', [1, 1, 3, 3.8], {}],
  ['spiral', [1, 1, 3, 3], { angle: 360 }],
];
describe.each(shapes)('%s stairs', (shape, rect, more) => {
  const all = (['S', 'N', 'E', 'W'] as const).flatMap((front) => (['left', 'right'] as const).map((toward) => ({ id: 's', type: 'stairs', room: 'r', rect, shape, front, toward, rise: 2.8, ...more }) as Fixture));
  it('climb from the floor to the next one, step by step, without leaving their place', () => {
    for (const q of all) {
      const { treads, path, rise } = stairsOf(q);
      treads.forEach((t, i) => expect(t.y, `${q.front} ${q.toward}`).toBeCloseTo(((i + 1) * rise) / (treads.length + 1), 6));
      for (const t of treads) {
        const [x0, z0, x1, z1] = envelope(t.outline);
        for (const p of fromRect([x0 + 0.001, z0 + 0.001, x1 - 0.001, z1 - 0.001])) expect(inRect(p, [rect[0] - 0.01, rect[1] - 0.01, rect[2] + 0.01, rect[3] + 0.01])).toBe(true);
      }
      expect([path[0].y, path[path.length - 1].y]).toEqual([0, rise]);
    }
  });
  it('the way up never goes down nor jumps', () => {
    for (const q of all) {
      const { path } = stairsOf(q);
      const long = pathLength(path);
      let before = along(path, 0);
      for (let s = 0.05; s <= long; s += 0.05) {
        const now = along(path, s);
        expect(now.y).toBeGreaterThanOrEqual(before.y - 1e-9);
        expect(Math.hypot(now.at[0] - before.at[0], now.at[1] - before.at[1])).toBeLessThan(0.051);
        before = now;
      }
    }
  });
  it('they start on the side of “front”, and you get on and off outside them', () => {
    for (const q of all) {
      const s = stairsOf(q);
      const [x, z] = landing(s, 'foot');
      expect({ S: z > rect[3], N: z < rect[1], E: x > rect[2], W: x < rect[0] }[q.front]).toBe(true);
      for (const end of ['foot', 'top'] as const) expect(fixtureRects(q).some((r) => inRect(landing(s, end), r))).toBe(false);
    }
  });
});

describe('walking and furnishing around stairs', () => {
  const { home, 'first-floor': first } = linkFloors(two.spaces);
  it('nobody walks through them, nor falls down the hole', () => {
    for (const e of [home, first]) {
      const [[x0, z0, x1, z1]] = fixtureRects(e.data.fixtures.find((q) => q.type === 'stairs' || q.type === 'stairwell')!);
      expect(obstacles(e.data, e.layout, true).some((o) => inRect([(x0 + x1) / 2, (z0 + z1) / 2], o))).toBe(true);
    }
  });
  it('nothing is put over the hole', () => {
    const [x0, z0, x1, z1] = first.data.fixtures.find((q) => q.type === 'stairwell')!.rect;
    const m = { ...first.layout.furniture.find((q) => q.id === 'dresser')!, center: [(x0 + x1) / 2, (z0 + z1) / 2] as [number, number], room: 'landing' };
    expect(problems(m, first.layout.furniture, first.data).length).toBeGreaterThan(0);
  });
});

describe('the checker, with floors', () => {
  it('has nothing to say of the example', () => expect(broken(() => {})).toBe(''));
  it('floors that are too close', () => expect(broken((s) => { s['first-floor'].elevation = 2.2; })).toMatch(/floor to floor/));
  it('stairs that go nowhere', () => expect(broken((s) => { delete (s as Partial<Spaces>)['first-floor']; })).toMatch(/no floor above/));
  it('stairs whose first step is against a wall', () => expect(broken((s) => { stairsIn(s).front = 'E'; })).toMatch(/about to climb/));
  it('stairs that come out where there is no room', () => expect(broken((s) => { s['first-floor'].data.rooms = s['first-floor'].data.rooms.filter((r) => r.id !== 'landing'); })).toMatch(/come out/));
  it('a shape that does not exist', () => expect(broken((s) => { stairsIn(s).shape = 'zigzag'; })).toMatch(/zigzag/));
  it('steps that are too high', () => expect(broken((s) => { stairsIn(s).steps = 8; })).toMatch(/each step/));
});

describe('designs of a house with floors', () => {
  it('each floor keeps today’s design under its own name', () => {
    const ids = floorsOf(two.spaces).map((e) => builtIn(e)[0]).map(({ id, space }) => [id, space]);
    expect(ids).toEqual([['current', undefined], ['current-first-floor', 'first-floor']]);
  });
  it('the empty house keeps its stairs, and the hole above them', () => {
    const { home, 'first-floor': first } = linkFloors(two.spaces);
    const empty = (e: typeof home) => withFixed(e.data, { ...e.layout, fixtures: { none: true } }).fixtures.map((q) => q.type);
    expect([empty(home), empty(first)]).toEqual([['stairs'], ['stairwell']]);
  });
});
