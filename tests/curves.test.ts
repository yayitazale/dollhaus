import { describe, expect, it } from 'vitest';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { bend } from '../server/curves.mjs';
import { planOf, readData } from '../server/house.mjs';
import { arcPoint, arcRects, inWall, minus, trimmed } from '../src/curves';
import type { Data } from '../src/data';
import { lights, facadeDimensions } from '../src/dimensions';
import { problems } from '../src/fitting';
import { area, curvedFaces, fromRect, inRect, inside, tilesOf, verticalFaces } from '../src/geometry';
import { blendDay, dayMap, lightBeyond, silhouettes } from '../src/lights';
import type { Arc, Furniture, Home, Outline, Point } from '../src/types';
import { obstacles, walk } from '../src/walk';

const home = ((await readData({ house: folderOf('curved-walls'), libraries: [LIBRARY] })) as Data).spaces.home.data;
const room = (id: string) => home.rooms.find((r) => r.id === id)!;
const wall = (id: string) => home.walls.find((m) => m.id === id)!;
const total = (all: Outline[]) => all.reduce((t, p) => t + area(p), 0);

/** A round room, 2 m in radius, alone */
const round = (polygon: unknown[], arc: Partial<Arc> = {}) =>
  bend({ walls: [{ id: 'ring', type: 'facade', arc: { center: [3, 3], inner: 2, outer: 2.3, from: 0, to: 360, ...arc } }], rooms: [{ id: 'round', polygon }], terraces: [] }) as unknown as Home;

describe('the files of a home with curved walls', () => {
  it('gives each curve its rectangle', () => {
    expect(wall('corner').rect).toEqual([8.5, 0, 11, 2.5]);
    expect(round([[5, 3], 'ring']).walls[0].rect).toEqual([0.7, 0.7, 5.3, 5.3]);
  });
  it('follows them in the outlines of the rooms', () => {
    expect(area(room('bedroom').polygon)).toBeCloseTo(4.1 * 4.1 - 2.2 ** 2 * (1 - Math.PI / 4), 2);
    expect(area(room('bathroom').polygon)).toBeCloseTo(2.6 * 3.2 - (1 - Math.PI / 4), 2);
  });
  it('makes a whole circle from one point, or from two', () => {
    for (const p of [[[5, 3], 'ring'], [[5, 3], 'ring', [1, 3], 'ring']]) expect(area(round(p).rooms[0].polygon)).toBeCloseTo(4 * Math.PI, 1);
  });
  it('says what is wrong', () => {
    expect(() => round([[5, 3], 'ring', [0, 0]])).toThrow(/same face/);
    expect(() => round([[5, 3], 'other', [1, 3]])).toThrow(/not a wall with “arc”/);
    expect(() => round([[5, 3], 'ring', [3, 1]], { from: 0, to: 120 })).toThrow(/does not reach/);
    expect(() => round([[5, 3], 'ring'], { to: 400 })).toThrow(/“arc” has to be/);
    expect(() => bend({ walls: [{ id: 'a', arc: { center: [0, 0], inner: 1, outer: 2, from: 0, to: 90 }, openings: [{}] }], rooms: [], terraces: [] })).toThrow(/openings/);
  });
  it('leaves the others as they are', () => {
    const straight = { walls: [{ id: 'a', rect: [0, 0, 1, 1] }], rooms: [], terraces: [] };
    expect(bend(straight)).toBe(straight);
  });
  it('sends them for the small plan of the list of homes', async () => {
    const plan = (await planOf(folderOf('curved-walls')))!;
    expect(plan.curves).toHaveLength(4);
    expect(plan.walls).toHaveLength(home.walls.length - 4);
  });
});

describe('a curved wall', () => {
  it('is covered by its rectangles, which hardly stick out', () => {
    for (const m of home.walls.filter((q) => q.arc)) {
      const a = m.arc!;
      for (let g = a.from + 0.5; g < a.to; g += 1.7) for (const r of [a.inner + 0.01, a.outer - 0.01]) expect(arcRects(a).some((q) => inRect(arcPoint(a, r, g), q))).toBe(true);
      for (const [x0, z0, x1, z1] of arcRects(a)) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
        const d = Math.hypot(x - a.center[0], z - a.center[1]);
        expect(d).toBeGreaterThan(a.inner - 0.035);
        expect(d).toBeLessThan(a.outer + 0.035);
      }
    }
  });
  it('is seen from the room at each side of it', () => {
    const seen = new Set(curvedFaces(home).map((c) => c.finish));
    expect([...seen].sort()).toEqual(['bathroom', 'bedroom', 'facade', 'hall', 'living-room']);
  });
  it('is not walked through, and one slides along it', () => {
    const a = wall('corner').arc!;
    const obs = obstacles(home, null);
    let p: Point = [10.4, 2.4];
    for (let i = 0; i < 220; i++) {
      const [nx, nz] = [p[0] - a.center[0], p[1] - a.center[1]].map((n) => n / Math.hypot(p[0] - a.center[0], p[1] - a.center[1]));
      p = walk(p, nx * 0.02 + nz * 0.02, nz * 0.02 - nx * 0.02, obs);
      expect(Math.hypot(p[0] - a.center[0], p[1] - a.center[1])).toBeLessThan(a.inner - 0.19 + (p[0] < a.center[0] ? 1 : 0));
    }
    // It has gone all the way round the corner
    expect(p[0]).toBeLessThan(a.center[0]);
  });
  it('stops furniture', () => {
    const box = (center: Point): Furniture => ({ id: 'box', name: 'Box', type: 'dresser', room: 'bedroom', center, size: [0.6, 0.6, 0.8], turn: 0 });
    expect(problems(box([9.6, 1.4]), [], home)).toEqual([]);
    expect(problems(box([10.3, 0.7]), [], home)).not.toEqual([]);
  });
  it('stops the light of the lamps at its real distance', () => {
    const v = { ...round([[5, 3], 'ring']), clearHeight: 2.5 };
    const r = silhouettes(v, [{ at: [3, 2.4, 3], color: '#fff', strength: 1, below: 1 }]);
    for (const n of r) expect(1 / n).toBeCloseTo(2, 2);
  });
  it('has its end inside another wall, which hides that part', () => {
    expect(inWall([8.9, 4.45], wall('bathroom-corner'))).toBe(true);
    expect(curvedFaces(home).filter((c) => c.finish === 'hall').every((c) => c.a[1] > 4.499 && c.b[1] > 4.499)).toBe(true);
  });
});

describe('where a curve meets a straight wall', () => {
  it('the straight one has no gap, on the side the curve only touches', () => {
    const faces = verticalFaces(home).filter((f) => f.axis === 'x' && f.pos === 4.4 && f.normal === -1 && f.y1 === 2.5 && f.finish === 'bedroom').sort((a, b) => a.u0 - b.u0);
    expect([faces[0].u0, faces.at(-1)!.u1]).toEqual([6.6, 10.7]);
    faces.slice(1).forEach((f, i) => expect(f.u0).toBeCloseTo(faces[i].u1, 6));
  });
  it('on the other side it is of the room up to the very corner', () => {
    const faces = verticalFaces(home).filter((f) => f.axis === 'x' && f.pos === 4.5 && f.normal === 1);
    expect(new Set(faces.map((f) => f.finish))).toEqual(new Set(['hall', 'bathroom']));
  });
  it('no light of the other rooms gets into the walls of a room', () => {
    const map = dayMap(home);
    const day = blendDay(map, map.windows.map(() => 1));
    for (const b of map.beyond!) {
      const own = b.own.map((i) => day[i]);
      const [low, high] = [Math.min(...own), Math.max(...own)];
      const light = lightBeyond(b, day);
      for (const i of b.cells) {
        expect(light[i]).toBeGreaterThanOrEqual(low - 1e-5);
        expect(light[i]).toBeLessThanOrEqual(high + 1e-5);
      }
    }
  });
});

describe('what goes with a curve', () => {
  const indoors = (p: Point) => home.rooms.some((e) => inside(p, e.polygon));
  it('the slab ends where the façade does', () => {
    const parts = trimmed([0, 0, 11, 8], home.walls, indoors);
    expect(total(parts)).toBeCloseTo(88 - 2.5 ** 2 * (1 - Math.PI / 4), 1);
    expect(parts.some((p) => inside([10.8, 0.2], p))).toBe(false);
  });
  it('outlines are taken from others', () => {
    const left = minus([fromRect([0, 0, 4, 4])], [fromRect([1, 1, 2, 2]), fromRect([5, 5, 6, 6])]);
    expect(total(left)).toBeCloseTo(15, 6);
  });
  it('a room is split into tiles, with holes in it', () => {
    const { polygon } = room('bedroom');
    expect(total(tilesOf(polygon, []))).toBeCloseTo(area(polygon), 6);
    expect(total(tilesOf(polygon, [[7, 1, 8, 2]]))).toBeCloseTo(area(polygon) - 1, 6);
  });
  it('the plan gives the widest measurement of the room, once', () => {
    expect(lights(room('bedroom')).map((l) => [l.axis, Number((l.a - l.from).toFixed(2))])).toEqual([['x', 4.1], ['z', 4.1]]);
    const above = facadeDimensions(home).find((f) => f.side === 'above')!.chains[1].points.map((p) => p.t);
    expect(above).toEqual([0, 0.3, 6.5, 6.6, 10.7, 11]);
  });
});
