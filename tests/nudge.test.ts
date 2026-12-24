import { describe, expect, it } from 'vitest';
import { problems } from '../src/fitting';
import { planRects } from '../src/geometry';
import { attracted } from '../src/modules';
import { againstWalls, alongWall, nudged } from '../src/move';
import { SPACES } from '../src/spaces';
import type { Furniture, Point } from '../src/types';

const { data: v, layout: d } = SPACES.home;
const item = (id: string) => d.furniture.find((m) => m.id === id)!;
// An empty bedroom: from 5.6 to 10.3 and from 4.6 to 7.7
const box = (x: Partial<Furniture> = {}): Furniture => ({ id: 'x', name: 'X', type: 'pouf', room: 'bedroom', center: [8, 6], size: [1, 0.6, 0.5], turn: 0, ...x });
const to = (m: Furniture, center: Point, others: Furniture[] = [], whole = false) => againstWalls(m, { ...m, center }, [m, ...others], v, whole);
const nudge = (m: Furniture, by: Point, others: Furniture[] = [], now = m) => nudged(m, now, by, 0, [m, ...others], v);

describe('going against the walls', () => {
  it('near a wall it goes against it, and further away it stays where it is left', () => {
    expect(to(box(), [9.7, 6]).center).toEqual([9.798, 6]);
    expect(to(box(), [9.65, 6]).center).toEqual([9.65, 6]);
  });
  it('pushed into the wall it stays against it', () => {
    expect(to(box(), [10.1, 6]).center).toEqual([9.798, 6]);
  });
  it('goes into the corner, and any side counts', () => {
    for (const turn of [0, 90, 180, 270]) {
      const m = to(box({ turn }), turn % 180 ? [9.95, 7.12] : [9.75, 7.35]);
      const [, , x1, z1] = planRects(m)[0];
      expect([x1, z1]).toEqual([expect.closeTo(10.298, 3), expect.closeTo(7.698, 3)]);
      expect(m.turn).toBe(turn);
      expect(problems(m, [m], v)).toEqual([]);
    }
  });
  it('does not go where another item is, but still goes to the other wall', () => {
    const other = box({ id: 'o', center: [5.72, 7.1], size: [0.2, 0.2, 0.5] });
    expect(to(box(), [6.35, 7.33], [other]).center).toEqual([6.35, 7.398]);
  });
  it('slanted, or on the wall already, it is left as it is', () => {
    expect(to(box({ turn: 30 }), [6.2, 6]).center).toEqual([6.2, 6]);
    const p = item('picture-living-room');
    expect(againstWalls(p, p, d.furniture, v)).toBe(p);
  });
  it('a module goes to its sofa rather than to the wall, and the whole sofa goes together', () => {
    const module = (id: string, center: Point): Furniture => box({ id, type: 'sofa-module', module: 'seat', design: 'a', size: [0.8, 0.9, 0.8], center });
    const a = module('a', [7, 6.8]);
    const b = module('b', [9, 6.8]);
    const near = { ...b, center: [7.85, 6.7] as Point };
    expect(attracted(near, [a, b], v).center).toEqual([7.8, 6.8]);
    const joined = { ...b, center: [7.8, 6.8] as Point };
    // Taken by the module on the left, the one on the right is the one that gets to the wall
    expect(to(a, [9, 6.9], [joined], true).center).toEqual([9.098, 6.9]);
  });
});

describe('moving little by little', () => {
  it('moves what it is told, also from where it was not settled yet', () => {
    const m = box();
    const one = nudge(m, [0.01, 0]).trial!.movedOnes[0];
    expect(one.center).toEqual([8.01, 6]);
    expect(nudge(m, [0, -0.1], [], one).trial!.movedOnes[0].center).toEqual([8.01, 5.9]);
  });
  it('stops at the wall and at other furniture without going into them', () => {
    expect(nudge(box({ center: [9.746, 6] }), [0.1, 0]).trial!.movedOnes[0].center).toEqual([9.8, 6]);
    expect(nudge(box({ center: [9.8, 6] }), [0.01, 0])).toEqual({ trial: null, why: [expect.any(String)] });
    expect(nudge(box({ center: [9.8, 6] }), [0, 0.01]).trial!.movedOnes[0].center).toEqual([9.8, 6.01]);
    const other = box({ id: 'o', center: [9.053, 6] });
    const r = nudge(box(), [0.1, 0], [other]).trial!;
    expect(r.problems).toEqual([]);
    expect(r.movedOnes[0].center[0]).toBeGreaterThanOrEqual(8.053);
    expect(r.movedOnes[0].center[0]).toBeLessThan(8.065);
  });
  it('one that was already in the way can get out', () => {
    const other = box({ id: 'o', center: [8.5, 6] });
    expect(nudge(box(), [-0.01, 0], [other]).trial!.movedOnes[0].center).toEqual([7.99, 6]);
  });
  it('the table takes its chairs, and a lamp does not leave its nightstand', () => {
    const table = item('dining-table');
    expect(nudged(table, table, [0.01, 0], 0, d.furniture, v).trial?.movedOnes.length).toBe(5);
    let lamp = item('lamp-left');
    const start = lamp.center[1];
    for (let i = 0; i < 60; i++) lamp = nudged(item('lamp-left'), lamp, [0, 0.01], 0, d.furniture, v).trial?.movedOnes[0] ?? lamp;
    expect(lamp.y).toBe(item('lamp-left').y);
    expect(lamp.center[1] - start).toBeLessThan(0.5);
  });
  it('a picture goes along its wall to its end, and up to the ceiling', () => {
    const p = item('picture-living-room');
    const [ax, az] = alongWall(p);
    let q = p;
    for (let i = 0; i < 100; i++) q = nudged(p, q, [ax * 0.1, az * 0.1], 0, [p], v).trial?.movedOnes[0] ?? q;
    expect(q.center).not.toEqual(p.center);
    expect(problems(q, [q], v)).toEqual([]);
    for (let i = 0; i < 100; i++) q = nudged(p, q, [0, 0], 0.1, [p], v).trial?.movedOnes[0] ?? q;
    expect(q.y! + q.size[2]).toBeCloseTo(2.48, 2);
  });
});
