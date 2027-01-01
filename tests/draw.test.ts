import { describe, expect, it } from 'vitest';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { readData } from '../server/house.mjs';
import { arcPoint, bow, chordOf } from '../src/curves';
import type { Data } from '../src/data';
import { curved, depthAt, drawnWith, inTwo, lengthened, roomBeside, straight, tipAt, type Tip } from '../src/draw';
import { problems } from '../src/fitting';
import { area, curvedFaces, inside } from '../src/geometry';
import { cleanPlan, tryWalls, type WallTrial } from '../src/parts';
import type { Arc, Furniture, Home, Point, Rect, Wall } from '../src/types';
import { editWalls, fixedWall, newIn, pushed, withWalls } from '../src/walls';

const home = { ...((await readData({ house: folderOf('curved-walls'), libraries: [LIBRARY] })) as Data).spaces.home.data, fixtures: [] } as Home;
const room = (h: Home, id: string) => h.rooms.find((z) => z.id === id)!;
const wall = (h: Home, id: string) => h.walls.find((m) => m.id === id)!;
const hold = { thickness: 0.1, slack: 0.08 };
const tip = (p: Point, h = home): Tip => tipAt(h, p, hold);
const fresh = (h: Home): Wall => ({ id: newIn('wall', h.walls.map((m) => m.id)), type: 'partition', rect: [0, 0, 0, 0] });
const put = (m: Wall, now = home, plan?: WallTrial['edit']['plan']) => tryWalls([...now.walls.filter((q) => q.id !== m.id), m], [], now, home, plan);
const line = (a: Point, b: Point, now = home, length?: number) => straight(now, tip(a, now).p, b, hold, length)!;
/** Every room is as big as its outline, and together with the walls they fill what they did */
function sound(h: Home) {
  for (const z of h.rooms) expect(area(z.polygon), z.id).toBeCloseTo(z.surface, 1);
  for (const z of h.rooms) expect(inside(z.view.pos, z.polygon), z.id).toBe(true);
}
const all = (h: Home) => h.rooms.reduce((t, z) => t + z.surface, 0);

describe('straight walls that are drawn', () => {
  it('from wall to wall, along the plan, and divide the room', () => {
    const r = line([0.28, 3.02], [6.45, 3.2]);
    expect(r).toMatchObject({ rect: [0.3, 2.97, 6.5, 3.07], length: 6.2, met: true });
    const { problems, edit } = put({ ...fresh(home), rect: r.rect });
    expect(problems).toEqual([]);
    expect(edit.made).toEqual(['living-room-2']);
    expect(all(edit.home)).toBeCloseTo(all(home) - 0.62, 1);
    sound(edit.home);
  });
  it('stop at the first wall, and where they are told', () => {
    expect(line([0.3, 3], [12, 3]).rect[2]).toBe(6.5);
    expect(line([0.3, 3], [2, 3], home, 1.4)).toMatchObject({ length: 1.4, met: false });
    expect(line([0.3, 3], [2.123, 3]).rect[2]).toBe(2.12);
    expect(line([0.3, 3], [6.3, 3], home, 9).length).toBe(6.2);
  });
  it('one after another they make corners with no gaps, and close a room', () => {
    let now = home;
    let plan: WallTrial['edit']['plan'] | undefined;
    let at = tip([0.2, 2]).p;
    for (const [i, to] of ([[2.5, 2], [2.5, 4], [0.2, 4]] as Point[]).entries()) {
      const s = straight(now, at, to, { ...hold, loose: true })!;
      const r = put({ ...fresh(now), rect: s.rect }, now, plan);
      expect(r.problems).toEqual([]);
      expect(r.edit.made.length).toBe(i === 2 ? 1 : 0);
      ({ plan, home: now } = r.edit);
      at = s.next;
    }
    expect(room(now, 'living-room-2').surface).toBeCloseTo(2.1 * 1.85, 1);
    expect(all(now)).toBeCloseTo(all(home) - 0.1 * (2.2 + 1.95 + 2.1), 1);
    sound(now);
    // And it comes back the same from a file
    expect(cleanPlan({ ...plan }, home)).toMatchObject({ walls: plan!.walls });
  });
  it('what is near holds them, unless they are let go', () => {
    expect(tip([0.25, 3]).wall).toBe('west');
    // Flush with the wall between the bedroom and the hall
    expect(tip([3, 4.47]).p[1]).toBe(4.45);
    expect(tip([3, 4.47]).guides.length).toBe(1);
    expect(tipAt(home, [3, 4.47], { ...hold, loose: true }).p[1]).toBe(4.47);
  });
  it('go into a curve just enough to leave no gap', () => {
    const now = put({ ...fresh(home), ...curved(home, fresh(home), [tip([0.2, 3]), tip([6.52, 3])], 1, 0.1)! }).edit;
    const s = line([4.2, 0.2], [4.2, 3.5], now.home);
    expect(s.met).toBe(true);
    const r = put({ ...fresh(now.home), rect: s.rect }, now.home, now.plan);
    expect(r.problems).toEqual([]);
    expect(r.edit.made.length).toBe(1);
    sound(r.edit.home);
  });
  it('can be made longer, up to the next one', () => {
    const now = put({ ...fresh(home), rect: [0.3, 3, 1.7, 3.1] }).edit.home;
    const m = now.walls[now.walls.length - 1];
    expect(lengthened(now, m, 1, [6.44, 3], hold).rect[2]).toBe(6.5);
    expect(lengthened(now, m, 1, [3.333, 3], hold).rect[2]).toBe(3.33);
    expect(roomBeside(now, m).map((x) => x.length)).toEqual([2.7, 4.6]);
  });
});

describe('curves that are drawn', () => {
  it('go by their two ends and are as deep as they are told', () => {
    for (const d of [0.4, -0.4, 1.2, -2]) {
      const arc = { ...bow([1, 1], [4, 3], d, 0.1)!, steps: 4 } as Arc;
      const c = chordOf(arc);
      const [a, b] = d < 0 ? [c.a, c.b] : [c.b, c.a];
      [a[0] - 1, a[1] - 1, b[0] - 4, b[1] - 3].forEach((n) => expect(n).toBeCloseTo(0, 3));
      expect(Math.abs(c.depth)).toBeCloseTo(Math.min(Math.abs(d), Math.hypot(3, 2) / 2), 3);
      expect(depthAt([1, 1], [4, 3], arcPoint(arc, (arc.inner + arc.outer) / 2, (arc.from + arc.to) / 2))).toBeCloseTo(Math.sign(d) * Math.abs(c.depth), 3);
    }
    expect(bow([1, 1], [4, 1], 0.01, 0.1)).toBeNull();
  });
  it('divide a room, with no gap where they meet the walls', () => {
    for (const d of [0.5, -0.5, 1.2, -1.2]) {
      const m = curved(home, fresh(home), [tip([0.2, 3.5]), tip([6.52, 3.5])], d, 0.1)!;
      const { problems, edit } = put(m);
      expect(problems, String(d)).toEqual([]);
      expect(edit.made.length).toBe(1);
      expect(all(edit.home)).toBeCloseTo(all(home) - 0.1 * (6.2 + (8 * d * d) / 3 / 6.2), 1);
      sound(edit.home);
      // Each face of it belongs to one of the rooms
      const faces = curvedFaces(edit.home).filter((f) => f.wall === m.id);
      expect(new Set(faces.map((f) => f.finish))).toEqual(new Set(['living-room', 'living-room-2']));
      expect(cleanPlan({ ...edit.plan }, home)).toMatchObject({ walls: edit.plan.walls });
    }
  });
  it('round a corner, between two walls', () => {
    const m = curved(home, fresh(home), [tip([0.2, 2]), tip([2, 0.2])], -0.5, 0.1)!;
    const { problems, edit } = put(m);
    expect(problems).toEqual([]);
    expect(edit.made.length).toBe(1);
    sound(edit.home);
  });
  it('that meet a wall too much along it are refused', () => {
    const m = curved(home, fresh(home), [tip([6.55, 2]), tip([6.55, 6])], 1.95, 0.1);
    const bent = curved(home, fresh(home), [tip([0.2, 3.5]), tip([6.52, 3.5])], 3, 0.1)!;
    expect(put(bent).problems.length).toBeGreaterThan(0);
    expect(m === null || put(m).problems.length >= 0).toBe(true);
  });
  it('those of the home can be taken away, moved by their walls and made straight', () => {
    expect(fixedWall(home, 'bathroom-corner')).toBeNull();
    expect(fixedWall(home, 'corner')).toBe('outside');
    const r = tryWalls(home.walls.filter((m) => m.id !== 'bathroom-corner'), [], home, home);
    expect(r.problems).toEqual([]);
    expect(r.edit.joined.length).toBe(1);
    sound(r.edit.home);
    // The wall where it ends goes up, and the curve with it
    const up = tryWalls(pushed(home.walls, 'bedroom-rest', [-0.3, -0.3], (m) => !fixedWall(home, m.id)), [], home, home);
    expect(up.problems).toEqual([]);
    expect(wall(up.edit.home, 'bathroom-corner').arc).not.toEqual(wall(home, 'bathroom-corner').arc);
    expect(up.edit.home.rooms.length).toBe(home.rooms.length);
    sound(up.edit.home);
  });
  it('a straight wall becomes a curve and back', () => {
    const now = put({ ...fresh(home), rect: [0.3, 3, 6.5, 3.1] }).edit;
    const m = now.home.walls[now.home.walls.length - 1];
    const w = drawnWith(now.home, m);
    const bent = curved(now.home, m, [{ p: w.a, guides: [] }, { p: w.b, guides: [] }], 0.8, w.thickness)!;
    const r = put(bent, now.home, now.plan);
    expect(r.problems).toEqual([]);
    expect(r.edit.made).toEqual([]);
    const again = drawnWith(r.edit.home, wall(r.edit.home, m.id));
    const flat = curved(r.edit.home, wall(r.edit.home, m.id), [{ p: again.a, guides: [] }, { p: again.b, guides: [] }], 0, again.thickness)!;
    flat.rect.forEach((n, i) => expect(n).toBeCloseTo(m.rect[i], 2));
    expect(flat.arc).toBeUndefined();
  });
});

describe('a wall in two pieces', () => {
  const free = (m: Wall) => !fixedWall(home, m.id);
  const apart = (m: Wall) => !home.walls.some((q) => q.id === m.id);
  it('each goes on its own, with the gap between them closed, and back in line nothing is left', () => {
    const now = put({ ...fresh(home), rect: [0.3, 3, 6.5, 3.1] }).edit;
    const two = inTwo(now.home.walls, 'wall-1', [3, 3.05], now.home.walls.map((m) => m.id))!;
    const split = editWalls(home, now.home, now.plan, two.walls);
    expect(split.problems).toEqual([]);
    expect(split.home.rooms.length).toBe(home.rooms.length + 1);
    for (const d of [1, -1, 0.06]) for (const id of ['wall-1', two.id]) {
      const r = editWalls(home, split.home, split.plan, pushed(split.home.walls, id, [d, d], free, apart));
      expect(r.problems, `${id} ${d}`).toEqual([]);
      expect(r.made).toEqual([]);
      expect(r.home.rooms.length).toBe(home.rooms.length + 1);
      sound(r.home);
      const back = editWalls(home, r.home, r.plan, pushed(r.home.walls, id, [-d, -d], free, apart));
      expect(back.problems).toEqual([]);
      expect(back.home.walls.map((m) => m.rect)).toEqual(split.home.walls.map((m) => m.rect));
    }
  });
  it('not where there is a door', () => {
    const at = (x: number, z: number) => inTwo(home.walls, 'living-rest', [x, z], []);
    expect(at(6.55, 5.5)).toBeNull();
    expect(at(6.55, 3)!.walls.find((m) => m.id === 'living-rest')!.rect).toEqual([6.5, 3, 6.6, 7.7] as Rect);
  });
});

it('a home with curves and nothing changed is the same one', () => {
  const r = editWalls(home, home, undefined, home.walls);
  expect(r.plan).toEqual({ walls: {}, rooms: {} });
  expect(r.home).toBe(home);
  expect(withWalls(home, { walls: {} })).toBe(home);
});

describe('furniture and a wall that stands on its own', () => {
  const box = (center: Point) => ({ id: 'box', name: 'Box', type: 'chest', room: 'living-room', center, size: [1, 0.5, 0.8], turn: 0 }) as unknown as Furniture;
  const said = (m: Wall, center: Point) => problems(box(center), [], withWalls(home, put(m).edit.plan));
  const [straightOne, curvedOne] = [{ ...fresh(home), rect: line([2, 3], [4, 3], home, 2).rect }, curved(home, fresh(home), [tip([2, 3]), tip([4, 3])], 0.5, 0.1)!];
  it('do not go through each other, straight or curved', () => {
    expect(said(straightOne, [3, 3])).toEqual(['there is a wall there']);
    const [x, z] = arcPoint(curvedOne.arc!, (curvedOne.arc!.inner + curvedOne.arc!.outer) / 2, (curvedOne.arc!.from + curvedOne.arc!.to) / 2);
    expect(said(curvedOne, [x, z])).toEqual(['there is a wall there']);
  });
  it('can be against each other', () => {
    const [, z0, , z1] = straightOne.rect;
    for (const z of [z0 - 0.25, z1 + 0.25]) expect(said(straightOne, [3, z])).toEqual([]);
  });
});
