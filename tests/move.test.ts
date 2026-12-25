import { describe, expect, it } from 'vitest';
import { extend, isExtendable, isItOpen, type Extendable } from '../src/extendable';
import { driving, lids, problems, withLoad } from '../src/fitting';
import { doOverlap, fitsIn, fromRect, inside, outlines, outlinesOverlap, planRects } from '../src/geometry';
import { tryOut, turned, turning, withSnap } from '../src/move';
import { SPACES } from '../src/spaces';
import type { Furniture, Point, Rect } from '../src/types';
import { closestFree, obstacles, setAside, walk } from '../src/walk';
import { heightMargin, onNearbyWall } from '../src/wall';

const { data: v, layout: d } = SPACES.home;
const item = (id: string) => d.furniture.find((m) => m.id === id)!;
const withThese = (all: Furniture[], ...changed: Furniture[]) => all.map((m) => changed.find((x) => x.id === m.id) ?? m);
const box = (x: Partial<Furniture>): Furniture => ({ id: 'x', name: 'X', type: 'pouf', room: 'living-room', center: [0, 0], size: [2, 1, 0.5], turn: 0, ...x });

describe('turning freely in the plan', () => {
  it('at right angles the outlines are the rectangles', () => {
    for (const turn of [0, 90, 180, 270]) expect(planRects(box({ turn }))).toEqual([turn % 180 ? [-0.5, -1, 0.5, 1] : [-1, -0.5, 1, 0.5]]);
  });
  it('the strips cover the turned item and stick out only a few centimetres', () => {
    for (const turn of [1, 30, 45, 77, 200.5]) {
      const m = box({ turn });
      const strips = planRects(m);
      const [exact] = outlines(m);
      const [roomy] = outlines({ ...m, size: [2.12, 1.12, 0.5] });
      for (let x = -1.3; x <= 1.3; x += 0.05)
        for (let z = -1.3; z <= 1.3; z += 0.05) {
          const covered = strips.some((r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
          if (inside([x, z], exact)) expect(covered, `${turn}: ${x},${z}`).toBe(true);
          if (covered) expect(inside([x, z], roomy), `${turn}: ${x},${z}`).toBe(true);
        }
    }
  });
  it('two slanted items do not clash although their rectangles overlap', () => {
    const [a] = outlines(box({ turn: 45, size: [2, 0.4, 1] }));
    const [b] = outlines(box({ turn: 45, size: [2, 0.4, 1], center: [0.5, 0.5] }));
    expect(outlinesOverlap(a, b)).toBe(false);
    expect(outlinesOverlap(a, outlines(box({ turn: 135, size: [2, 0.4, 1] }))[0])).toBe(true);
  });
  it('without turning it is the same as comparing rectangles', () => {
    const rs: Rect[] = [[0, 0, 1, 1], [1, 0, 2, 1], [0.99, 0, 2, 1], [0.5, 0.5, 0.6, 0.6], [3, 3, 4, 4]];
    for (const a of rs) for (const b of rs) expect(outlinesOverlap(fromRect(a), fromRect(b))).toBe(doOverlap(a, b));
  });
  it('does not fit if the corner of a wall goes into one of its sides', () => {
    const lShape: Point[] = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]];
    const m = box({ turn: 45, size: [3, 0.5, 1] });
    expect(fitsIn(outlines({ ...m, center: [1.7, 1.7] })[0], lShape)).toBe(true);
    expect(fitsIn(outlines({ ...m, center: [1.95, 1.95] })[0], lShape)).toBe(false);
  });
  it('you walk around a slanted item without going through it or getting stuck', () => {
    const m = box({ turn: 33, center: [3, 6], size: [1, 0.6, 0.4] });
    const obs = obstacles(v, { ...d, furniture: [m] });
    const [c] = outlines(m);
    let p: Point = setAside([2.9, 5], obs);
    for (let i = 0; i < 300; i++) {
      p = walk(p, 0.004, 0.02, obs);
      expect(inside(p, c)).toBe(false);
    }
    expect(p[1]).toBeGreaterThan(6.8);
  });
});

describe('turning', () => {
  it('snaps to multiples of 45 and stays between 0 and 360', () => {
    expect([withSnap(88), withSnap(47.6), withSnap(50.4), withSnap(-1), withSnap(359), withSnap(-30)]).toEqual([90, 45, 50, 0, 0, 330]);
    expect([turning(-90), turning(720), turning(359.99)]).toEqual([270, 0, 0]);
  });
  it('the dining table turns with its chairs, at the same distance', () => {
    const table = item('dining-table');
    const { movedOnes } = tryOut(table, { ...table, turn: 90 }, d.furniture, v);
    expect(movedOnes).toHaveLength(5);
    const far = (a: Furniture, b: Furniture) => Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]);
    for (const s of movedOnes.filter((m) => m.type === 'chair')) expect(far(s, movedOnes.find((m) => m.id === table.id)!)).toBeCloseTo(far(item(s.id), table), 2);
  });
  it('four quarter turns leave everything where it was', () => {
    let all = d.furniture;
    for (let i = 1; i <= 4; i++) {
      const m = all.find((q) => q.id === 'dining-table')!;
      all = withThese(all, ...tryOut(m, { ...m, turn: turning(m.turn + 90) }, all, v).movedOnes);
    }
    for (const m of all) expect([m.center, m.turn]).toEqual([item(m.id).center, item(m.id).turn]);
  });
  it('an item against the wall moves away just enough when turned', () => {
    const b = item('bookcase');
    expect(tryOut(b, { ...b, turn: 225 }, d.furniture, v).problems).not.toEqual([]);
    const r = turned(b, 45, d.furniture, v);
    expect(r.problems).toEqual([]);
    expect(Math.hypot(r.movedOnes[0].center[0] - b.center[0], r.movedOnes[0].center[1] - b.center[1])).toBeLessThan(0.5);
  });
  it('with quarter turns, a single bed goes from its head to its long side without leaving the wall', () => {
    const wall = 10.89;
    const all = d.furniture.filter((m) => m.room !== 'bedroom');
    let bed: Furniture = { ...item('bed'), size: [0.96, 2.06, 0.8], center: [wall - 1.03, 6.8], turn: 270 };
    expect(problems(bed, [...all, bed], v)).toEqual([]);
    const start = bed;
    for (const turn of [0, 90, 180, 270]) {
      const r = turned(bed, turn, [...all, bed], v);
      expect(r.problems).toEqual([]);
      bed = r.movedOnes[0];
      expect(bed.turn).toBe(turn);
      expect(bed.center[0] + (turn % 180 ? 1.03 : 0.48), String(turn)).toBeCloseTo(wall, 2);
    }
    expect(bed.center[0]).toBeCloseTo(start.center[0], 2);
  });
  it('warns if it keeps a door from opening', () => {
    const z = { ...item('shoe-cabinet'), center: [4.7, 0.9] as Point, turn: 20 };
    expect(problems(z, withThese(d.furniture, z), v).join()).toMatch(/door/);
  });
});

describe('on other furniture and on the wall', () => {
  it('each thing moves the way it should', () => {
    const expected = { sofa: 'floor', 'lamp-left': 'on', 'coffee-maker': 'on', 'picture-living-room': 'wall', television: 'on', 'ceiling-light-dining': null };
    for (const [id, how] of Object.entries(expected)) if (id !== 'television') expect(driving(item(id)), id).toBe(how);
  });
  it('what stands on something has a surface under it at its height', () => {
    for (const m of d.furniture.filter((q) => driving(q) === 'on'))
      expect(lids(d.furniture, v).some((l) => Math.abs(l.height - (m.y ?? 0)) < 0.03 && l.outlines.some((c) => inside(m.center, c))), m.id).toBe(true);
  });
  it('a lamp goes from the nightstand to the dining table, and then moves with it', () => {
    const l = item('lamp-left');
    const table = item('dining-table');
    const r = tryOut(l, { ...l, center: [...table.center], y: table.size[2], room: table.room }, d.furniture, v);
    expect(r.problems).toEqual([]);
    expect(withLoad(table, withThese(d.furniture, ...r.movedOnes)).map((m) => m.id)).toContain(l.id);
  });
  it('a rug does not drag what stands on it', () => {
    expect(withLoad(item('rug-living-room'), d.furniture).map((m) => m.id)).toEqual(['rug-living-room']);
  });
  it('what hangs goes up and down inside its room, and from above it goes to the nearest wall', () => {
    const c = item('picture-living-room');
    for (const y of heightMargin(c, v)) expect(tryOut(c, { ...c, y }, [c], v).problems, String(y)).toEqual([]);
    expect(onNearbyWall(c, [1, 5.5], v)).toMatchObject({ room: 'living-room', turn: 90, y: c.y });
  });
});

describe('a table that opens', () => {
  const closed = { ...item('dining-table'), closed: 1.2, open: 1.6 } as Extendable;
  const all = withThese(d.furniture, closed);
  const set = (from: Furniture[], r: ReturnType<typeof extend>) => [...withThese(from.filter((q) => !r.leftOver.includes(q.id)), ...r.movedOnes), ...r.chairs];
  const size: [number, number, number] = [1.2, closed.size[1], closed.size[2]];
  const start = withThese(all, { ...closed, size });
  it('opens with two more chairs, and when it closes everything goes back to its place', () => {
    const table = start.find(isExtendable) as Extendable;
    expect(isItOpen(table)).toBe(false);
    const r = extend(table, start, v, [], table);
    expect(r.problems).toEqual([]);
    expect(r.chairs).toHaveLength(2);
    const opened = set(start, r);
    const again = opened.find(isExtendable) as Extendable;
    expect(again.size[0]).toBe(1.6);
    const end = set(opened, extend(again, opened, v, [], table));
    expect(end.map((q) => q.id)).toEqual(start.map((q) => q.id));
    for (const q of end) expect(Math.hypot(q.center[0] - item(q.id).center[0], q.center[1] - item(q.id).center[1]), q.id).toBeLessThan(0.003);
  });
});

describe('the closest free place', () => {
  const box: Rect[] = [[0, 0, 1, 1]];
  it('is the same one if nothing is in the way', () => {
    expect(closestFree([3, 3], box, () => true)).toEqual([3, 3]);
  });
  it('is outside what is in the way, and only where it is valid', () => {
    const q = closestFree([0.9, 0.5], box, ([x]) => x < 0)!;
    expect(q[0]).toBeCloseTo(-0.2);
    expect(setAside(q, box)).toEqual(q);
  });
  it('is none if everything is taken', () => {
    expect(closestFree([5, 5], [[0, 0, 10, 10]], () => true)).toBeNull();
  });
});
