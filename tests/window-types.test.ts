import { describe, expect, it } from 'vitest';
import { asWork, joinPlans, withFixed } from '../src/fixture-changes';
import { changeOf, cleanPlan, partsOf, tryType, type Part } from '../src/parts';
import { SPACES } from '../src/spaces';
import type { Home, LeafWay, Opening, PlanChanges, Wall } from '../src/types';
import { obstacles } from '../src/walk';
import { cleanType, otherSide, typeChange, typeOf, typesFor, WINDOW_TYPES } from '../src/window-types';
import { canOpen, canTilt, freeTurns, panels, stuckLeaves } from '../src/windows';

const base = SPACES.home.data;
const wall = { id: 'w', type: 'facade', rect: [0, -0.3, 9, 0], openings: [
  { id: 'v', name: 'Window', type: 'window', from: 1, to: 3, sill: 1, lintel: 2.1, leaves: 3, hinges: ['from', 'fixed', 'to'], paneRatios: [0.2, 0.6, 0.2], doorHandle: 0, fixedBottom: 0.3 },
  { id: 'b', name: 'Balcony door', type: 'balcony-door', from: 5, to: 7, sill: 0, lintel: 2.1, leaves: 2, hinges: ['from', 'to'] },
] } as Wall;
const room = { ...base.rooms[0], id: 'a', ceiling: 2.5, polygon: [[0, 0], [9, 0], [9, 4], [0, 4]] as [number, number][] };
const v: Home = { ...base, clearHeight: 2.5, rooms: [room], terraces: [], walls: [wall], fixtures: [], lights: [], bulkheads: [], railings: [], dividers: [], bounds: undefined, pitchedRoofs: undefined };
const type = (id: string) => WINDOW_TYPES.find((k) => k.id === id)!;
const part = (id: string, home = v) => partsOf(home).find((m) => m.id === id)!;
const get = (home: Home, id: string) => home.walls[0].openings!.find((h) => h.id === id)!;
/** The plan a type leaves, as the web saves it */
const planWith = (id: string, k: string): PlanChanges => {
  const r = tryType(part(id), type(k), [], v);
  expect(r.problems).toEqual([]);
  return joinPlans(changeOf(r.movedOnes[0] as Part), r.plan);
};
const after = (plan: PlanChanges) => withFixed(v, { fixtures: asWork(plan) });

describe('types of window', () => {
  it('each one is recognised once placed, also seen from the other side, and survives being saved', () => {
    for (const id of ['v', 'b']) for (const k of typesFor(get(v, id))) {
      const plan = planWith(id, k.id);
      const h = get(after(plan), id);
      expect(typeOf(h)?.id, k.id).toBe(k.id);
      expect(stuckLeaves(h.hinges!), k.id).toEqual([]);
      const other = otherSide(h);
      if (other) expect(typeOf({ ...h, ...other })?.id, k.id).toBe(k.id);
      expect(cleanPlan(JSON.parse(JSON.stringify(plan)), v), k.id).toEqual({ openings: plan.openings });
    }
  });
  it('nothing is left of the window there was', () => {
    const h = get(after(planWith('v', 'two-leaves')), 'v');
    expect(h).toMatchObject({ leaves: 2, hinges: ['from', 'to'], paneRatios: [0.5, 0.5], fixedBottom: 0 });
    expect(h.doorHandle).toBeUndefined();
    expect(get(v, 'v').doorHandle).toBe(0);
  });
  it('a wide fixed one is made of several panes', () => {
    expect(typeChange(type('fixed'), { ...get(v, 'v'), to: 2 }).leaves).toBe(1);
    expect(typeChange(type('fixed'), { ...get(v, 'v'), to: 6 }).leaves).toBe(2);
  });
  it('one that is fixed does not open, and one that tilts can', () => {
    const [fixed, tilt] = ['fixed', 'tilt-two'].map((k) => get(after(planWith('v', k)), 'v'));
    expect([canOpen(fixed), canOpen(tilt), canTilt(fixed), canTilt(tilt)]).toEqual([false, true, false, true]);
    expect(freeTurns(v, null, false, wall, fixed)).toEqual([0]);
  });
  it('what slides has room even with furniture against it', () => {
    const h = get(after(planWith('v', 'sliding')), 'v');
    expect(freeTurns(v, { id: 'l', name: '', furniture: [{ id: 'x', name: 'x', type: 'bookcase', room: 'a', center: [2, 0.2], size: [2, 0.4, 2], turn: 0 }] }, false, wall, h)).toEqual([90, 0]);
    expect(panels(h).map((p) => p.slides)).toEqual([1, 0]);
  });
  it('down to the floor it is glass, and nobody walks through it', () => {
    const home = after(planWith('v', 'to-floor'));
    expect(get(home, 'v')).toMatchObject({ sill: 0, lintel: 2.1 });
    expect(obstacles(home, null)).toContainEqual([1, -0.3, 3, 0]);
  });
  it('a radiator is in the way of a window down to the floor', () => {
    const home = { ...v, fixtures: [{ id: 'r', type: 'radiator', room: 'a', rect: [1.2, 0, 2, 0.1], front: 'S' }] } as Home;
    expect(tryType(part('v', home), type('to-floor'), [], home).problems.length).toBeGreaterThan(0);
  });
  it('of a sliding balcony door, one half can be crossed', () => {
    const crossed = obstacles(after(planWith('b', 'sliding')), null).filter((r) => r[0] >= 5 && r[2] <= 7);
    expect(crossed).toHaveLength(1);
    expect(crossed[0][0]).toBeCloseTo(6);
  });
  it('a design with a type that makes no sense loses it, not its place', () => {
    const wrong = [['slide-to'], ['nonsense'], [], 'from'] as unknown as LeafWay[][];
    for (const hinges of wrong) expect(cleanType({ hinges })).toEqual({});
    expect(cleanType({ hinges: ['from', 'to'], paneRatios: [0.9, 0.9], bars: [0, 2] } as Partial<Opening>)).toEqual({ leaves: 2, hinges: ['from', 'to'], paneRatios: [0.5, 0.5], fixedBottom: 0, slim: false });
  });
});
