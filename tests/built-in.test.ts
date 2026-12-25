import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { builtInLimits, doorLimits, doorsOf, fillGap, isBuiltIn, slides, toCeiling } from '../src/built-in';
import { problems } from '../src/fitting';
import { furnish } from '../src/furniture';
import { crossed, leafOf, leavesIn } from '../src/leaves';
import { resize } from '../src/resize';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Layout, Point, Wall } from '../src/types';
import { sanitize, inWhite } from '../src/variant';

/** A room of 4 x 3 m, 2.6 m tall, with a wall on each side */
const wall = (id: string, rect: number[], openings: unknown[] = []) => ({ id, type: 'partition', rect, openings }) as unknown as Wall;
const roomWith = (north: unknown[] = [], west: unknown[] = []) => ({
  ...SPACES.home.data, fixtures: [], bulkheads: [], pitchedRoofs: [], terraces: [], lights: [], clearHeight: 2.6,
  walls: [wall('n', [-0.1, -0.1, 4.1, 0], north), wall('s', [-0.1, 3, 4.1, 3.1]), wall('w', [-0.1, 0, 0, 3], west), wall('e', [4, 0, 4.1, 3])],
  rooms: [{ id: 'a', name: 'A', surface: 12, polygon: [[0, 0], [4, 0], [4, 3], [0, 3]], ceiling: 2.6, view: { pos: [2, 2], lookAt: [2, 0] } }],
}) as unknown as Home;
const pieces = catalog.furniture.filter(isBuiltIn);
const piece = (design: string, x: Partial<Furniture> = {}) => ({ ...pieces.find((p) => p.design === design)!, id: 'wardrobe', room: 'a', center: [2, 0.4] as Point, turn: 0, ...x }) as unknown as Furniture;
const filled = (m: Furniture, v: Home, more: Furniture[] = []) => {
  const all = [m, ...more];
  const r = fillGap(m, all, v);
  expect(r.problems).toEqual([]);
  const a = r.movedOnes.find((q) => q.id === m.id)!;
  expect(problems(a, all.map((q) => r.movedOnes.find((n) => n.id === q.id) ?? q), v)).toEqual([]);
  return a;
};

describe('built-in wardrobes', () => {
  it('there are hinged and sliding ones in the catalogue', () => {
    expect(pieces.map((p) => p.design).sort()).toEqual(['hinged', 'mirror', 'sliding']);
  });
  it('they fill their gap from wall to wall and up to the ceiling, whichever wall they are on', () => {
    for (const { design } of pieces)
      for (const [turn, center, width] of [[0, [2, 0.4], 4], [180, [1.5, 2.6], 4], [90, [0.4, 1.4], 3], [270, [3.6, 1.6], 3]] as [number, Point, number][]) {
        const a = filled(piece(design as string, { turn, center, size: [1.2, 0.6, 2] }), roomWith());
        expect(a.size, `${design} ${turn}`).toEqual([width, 0.6, 2.6]);
        const [along, across] = turn % 180 ? [a.center[1], a.center[0]] : a.center;
        expect(along).toBeCloseTo(width / 2, 2);
        expect(Math.min(across, (turn % 180 ? 4 : 3) - across)).toBeCloseTo(0.3, 2);
      }
  });
  it('they stop at the furniture beside them, at a window behind them and where a door opens', () => {
    const chest = { id: 'chest', name: 'Chest', type: 'dresser', room: 'a', center: [3.6, 0.25], turn: 0, size: [0.8, 0.5, 0.8] } as unknown as Furniture;
    const beside = filled(piece('hinged', { center: [1.5, 0.3], size: [1, 0.6, 2] }), roomWith(), [chest]);
    expect(beside.size[0]).toBeCloseTo(3.2, 2);
    const window = { id: 'win', type: 'window', from: 2.8, to: 3.6, sill: 1, lintel: 2.1 };
    expect(filled(piece('sliding', { center: [1.3, 0.35], size: [1.2, 0.65, 2] }), roomWith([window])).size[0]).toBeCloseTo(2.8, 2);
    // A door on the west wall that opens into the room, 80 cm wide, next to the corner
    const door = { id: 'door', type: 'door', from: 0.7, to: 1.5, sill: 0, lintel: 2.1, hinge: 'to', opens: 1 };
    const a = filled(piece('hinged', { center: [2.5, 0.4], size: [1, 0.8, 2] }), roomWith([], [door]));
    expect(a.center[0] + a.size[0] / 2).toBeCloseTo(4, 2);
    expect(a.size[0]).toBeLessThan(4);
    expect(a.size[0]).toBeGreaterThan(3);
  });
  it('a bulkhead lowers them, and what they carry goes up with them', () => {
    const v = { ...roomWith(), bulkheads: [{ id: 'b', room: 'a', rect: [0, 0, 4, 1], elevation: 2.3 }] } as unknown as Home;
    expect(toCeiling(piece('hinged', { size: [2, 0.6, 2] }), [], v).size[2]).toBe(2.3);
    const m = piece('hinged', { size: [1, 0.6, 2] });
    const box = { id: 'box', name: 'Box', type: 'cardboard-box', room: 'a', center: [2, 0.4], turn: 0, size: [0.3, 0.3, 0.2], y: 2 } as unknown as Furniture;
    expect(fillGap(m, [m, box], v).movedOnes.find((q) => q.id === 'box')!.y).toBeCloseTo(2.3);
  });
  it('the doors follow the width, and the chosen number is kept while it fits', () => {
    for (const { design } of pieces)
      for (let w = builtInLimits(piece(design as string))[0][0]; w <= 4.9; w += 0.05) {
        const m = piece(design as string, { size: [w, 0.6, 2.5] });
        const each = (w - 0.04) / doorsOf(m);
        expect(each, `${design} ${w}`).toBeGreaterThan(slides(m) ? 0.49 : 0.29);
        expect(each, `${design} ${w}`).toBeLessThan(slides(m) ? 1.36 : 0.71);
      }
    const m = piece('hinged', { doors: 6 });
    expect(doorLimits(m)).toEqual([3, 6]);
    expect(doorsOf(m)).toBe(6);
    expect(doorsOf({ ...m, size: [1, 0.6, 2.5] })).toBe(3);
  });
  it('every door opens: hinged ones, also those on top, and sliding ones within the wardrobe', () => {
    const doors = (m: Furniture) => leavesIn(furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture.children[0]);
    expect(doors(piece('hinged', { size: [2, 0.6, 2.2] }))).toHaveLength(4);
    expect(doors(piece('hinged', { size: [2, 0.6, 2.6] }))).toHaveLength(8);
    for (const n of [2, 3, 4]) {
      const drawn = doors(piece('sliding', { doors: n, size: [2.6, 0.65, 2.5] }));
      // Each one has another to slide in front of or behind
      for (const o of drawn) expect(drawn.some((q) => crossed(o, q))).toBe(true);
      const all = drawn.map((o) => ({ x: o.position.x, ...leafOf(o)! }));
      expect(all).toHaveLength(n);
      for (const o of all) {
        const by = o.move === 'slide-right' ? o.full : -o.full;
        expect(o.x + by).toBeGreaterThan(0.01);
        expect(o.x + by + o.w).toBeLessThan(2.59);
      }
    }
  });
  it('one that does not fit in its gap says why when it is made wider', () => {
    const v = roomWith();
    const m = filled(piece('hinged'), v);
    expect(resize(m, [4.3, 0.6, 2.6], [m], v).problems.length).toBeGreaterThan(0);
    expect(resize(m, [3, 0.6, 2.6], [m], v).problems).toEqual([]);
  });
  it('the number of doors is saved with the design, if it is a number of doors', () => {
    const { data, layout } = SPACES.home;
    const saved = (doors: unknown) => sanitize({ ...inWhite(), id: 'x', name: 'x', added: [{ id: 'n-1', from: 'built-in-wardrobe-hinged', room: data.rooms[0].id, center: [1, 1], turn: 0, size: [2.4, 0.6, 2.5] }], furniture: { 'n-1': { doors } } }, data, layout)!;
    expect(saved(5).furniture['n-1'].doors).toBe(5);
    expect(saved(5).added![0].size).toEqual([2.4, 0.6, 2.5]);
    for (const wrong of ['5', -1, 1.5, 900]) expect(saved(wrong).furniture['n-1'].doors).toBeUndefined();
  });
});
