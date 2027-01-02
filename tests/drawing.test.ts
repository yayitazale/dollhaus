// A home that is drawn from nothing: nothing is fixed, and whatever the walls close is a room
import { describe, expect, it } from 'vitest';
import { straight, tipAt } from '../src/draw';
import { area } from '../src/geometry';
import { cleanPlan, tryWalls } from '../src/parts';
import type { Home, Point, Wall } from '../src/types';
import { newIn, withWalls } from '../src/walls';

const blank: Home = {
  drawing: true, entrance: '', clearHeight: 2.5, map: [-0.5, -0.5, 10.5, 8.5], site: { latitude: 40, longitude: -4, planUpAzimuth: 0 }, framing: { center: [5, 4], outline: [[0, 0], [10, 0], [10, 8], [0, 8]] },
  slab: [], roof: [], walls: [], rooms: [], terraces: [], fixtures: [], lights: [], neighbours: [], railings: [], dividers: [], bulkheads: [],
};

/** Draws walls one after another, as in the web, through some points */
function draw(points: Point[], thickness = 0.3, from: Home = blank, plan = {} as Parameters<typeof tryWalls>[4]) {
  let now = withWalls(from, plan);
  let start = tipAt(now, points[0], { thickness, slack: 0.1 }).p;
  for (const p of points.slice(1)) {
    const s = straight(now, start, p, { thickness, slack: 0.1 })!;
    const m: Wall = { id: newIn('wall', now.walls.map((q) => q.id)), type: 'partition', rect: s.rect };
    const r = tryWalls([...now.walls, m], [], now, from, plan);
    expect(r.problems).toEqual([]);
    plan = r.edit.plan;
    now = r.edit.home;
    start = s.next;
  }
  return { home: now, plan: plan! };
}
const outline: Point[] = [[0, 0], [6, 0], [6, 4], [0, 4], [0, 0]];

describe('a home drawn from nothing', () => {
  it('has no rooms until the walls close one', () => {
    const { home } = draw(outline.slice(0, 4));
    expect(home.rooms).toEqual([]);
  });
  it('makes a room out of an outline, with its area, outer walls and floor', () => {
    const { home } = draw(outline);
    expect(home.rooms.map((z) => z.id)).toEqual(['room-1']);
    expect(home.rooms[0].surface).toBeCloseTo(area(home.rooms[0].polygon), 1);
    expect(home.rooms[0].surface).toBeCloseTo(5.4 * 3.55, 1);
    expect(home.walls.map((m) => m.type)).toEqual(['facade', 'facade', 'facade', 'facade']);
    expect(home.framing.outline).toEqual([[0, -0.15], [6, -0.15], [6, 4], [0, 4]]);
    expect(home.slab.length).toBeGreaterThan(0);
  });
  it('divides it with an inner wall, and each room keeps its id', () => {
    const first = draw(outline);
    const { home, plan } = draw([[3, 0.1], [3, 3.75]], 0.1, blank, first.plan);
    expect(home.rooms.map((z) => z.id).sort()).toEqual(['room-1', 'room-2']);
    expect(home.walls.map((m) => m.type)).toEqual(['facade', 'facade', 'facade', 'facade', 'partition']);
    // What is saved of it says the same rooms when it is read again
    expect(withWalls(blank, cleanPlan(plan, blank)).rooms.map((z) => z.id).sort()).toEqual(['room-1', 'room-2']);
  });
  it('lets any of its outer walls go', () => {
    const { home, plan } = draw(outline);
    const r = tryWalls(home.walls.slice(1), [], home, blank, plan);
    expect(r.problems).toEqual([]);
    expect(r.edit.home.rooms).toEqual([]);
  });
});
