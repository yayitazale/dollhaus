import { describe, expect, it } from 'vitest';
import { problems } from '../src/fitting';
import { withFixed, asWork } from '../src/fixture-changes';
import { area, inside, verticalFaces } from '../src/geometry';
import { cleanPlan, newOpening, partsOf, tryMeasure, tryWall, tryWalls, wallParts, type WallTrial } from '../src/parts';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, PlanChanges, Point, Rect } from '../src/types';
import { apply, inWhite, sanitize } from '../src/variant';
import { editWalls, fixedWall, newIn, withBack, withWalls, without as wallsWithout } from '../src/walls';
import { split } from '../src/works';
import { WRITTEN } from './written';

const space = SPACES.home;
const v = space.data;
const room = (h: Home, id: string) => h.rooms.find((z) => z.id === id)!;
const wall = (h: Home, id: string) => h.walls.find((m) => m.id === id)!;
const bare = { ...v, fixtures: [] } as Home;
/** Moves a wall across, in metres */
const push = (id: string, d: number, now: Home = bare, plan?: PlanChanges, all: Furniture[] = [], original = bare): WallTrial => {
  const m = wallParts(now, original).find((q) => q.id === id)!;
  return tryWall(m, { ...m, center: m.center.map((n, i) => (i === (m.turn ? 0 : 1) ? n + d : n)) as Point }, all, now, original, plan);
};
const without = (id: string, now: Home = bare, plan?: PlanChanges, stays?: string) => tryWalls(wallsWithout(now.walls, id, (m) => !fixedWall(bare, m.id)), [], now, bare, plan, undefined, stays);
const adding = (rect: Rect, now: Home = bare) => tryWalls([...now.walls, { id: newIn('wall', now.walls.map((m) => m.id)), type: 'partition', rect }], [], now, now);
/** Every room has the faces of its walls all around, and measures what it says */
function sound(h: Home) {
  for (const z of h.rooms) {
    expect(area(z.polygon)).toBeCloseTo(z.surface, 1);
    expect(inside(z.view.pos, z.polygon), z.id).toBe(true);
    expect(z.polygon.every((p, i) => { const q = z.polygon[(i + 1) % z.polygon.length]; return p[0] === q[0] || p[1] === q[1]; })).toBe(true);
    const long = verticalFaces(h).filter((c) => c.finish === z.id && c.y1 === h.clearHeight).reduce((t, c) => t + c.u1 - c.u0, 0);
    const around = z.polygon.reduce((t, p, i) => { const q = z.polygon[(i + 1) % z.polygon.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
    // The kitchen opens onto the living room
    if (!['living-room', 'kitchen'].includes(z.id)) expect(long, z.id).toBeCloseTo(around, 1);
  }
}

describe('walls of a plan', () => {
  it('only those inside can be changed', () => {
    expect(v.walls.filter((m) => fixedWall(v, m.id)).map((m) => m.id)).toEqual(['facade-north', 'facade-west', 'facade-east', 'facade-south']);
    const r = push('facade-north', 0.2);
    expect(r.problems[0]).toMatch(/outside of the home/);
  });
  it('a home with no changes is the same one, and a change that says nothing new too', () => {
    expect(withWalls(v, undefined)).toBe(v);
    expect(withWalls(v, { walls: {}, rooms: { hall: { name: 'Way in' } } })).toBe(v);
    expect(editWalls(v, v, undefined, v.walls).plan).toEqual({ walls: {}, rooms: {} });
  });
  it('moving one changes both rooms, and the walls that end at it follow', () => {
    const { problems: none, edit } = push('hall-study', 0.4);
    expect(none).toEqual([]);
    const h = edit.home;
    expect(wall(h, 'hall-study').rect).toEqual([6.4, 0.3, 6.5, 4.2]);
    expect(wall(h, 'hallway-study').rect).toEqual([6.5, 4.1, 9, 4.2]);
    expect(room(h, 'hall').surface).toBeCloseTo(10.3 + 0.4 * 3.8 + 0.04 - 0.04, 1);
    expect(room(h, 'study').surface).toBeCloseTo(15.39 - 0.4 * 3.8, 1);
    expect(room(h, 'bedroom')).toBe(room(bare, 'bedroom'));
    expect(edit.made).toEqual([]);
    sound(h);
    // And back, nothing is left
    const back = push('hall-study', -0.4, h, edit.plan);
    expect(back.edit.plan).toEqual({ walls: {}, rooms: {} });
    expect(back.edit.home).toBe(bare);
  });
  it('taking one away leaves no gap where others met at it, and it can be put back', () => {
    const { problems: none, edit } = without('living-room-bedroom');
    expect(none).toEqual([]);
    expect(edit.joined.map((x) => x.gone.length)).toEqual([1]);
    expect(edit.home.rooms.map((z) => z.id)).toContain('hall');
    sound(edit.home);
    const back = tryWalls(withBack(edit.home.walls, wall(bare, 'living-room-bedroom'), bare.walls), [], edit.home, bare, edit.plan);
    expect(back.problems).toEqual([]);
    expect(back.edit.plan.walls).toEqual({});
    expect(back.edit.home.rooms.map((z) => z.id).sort()).toEqual(bare.rooms.map((z) => z.id).sort());
  });
  it('a corner goes with the wall that makes it, both ways', () => {
    for (const d of [0.15, -0.3]) {
      const { problems: none, edit } = push('hallway-study', d);
      expect(none).toEqual([]);
      expect(wall(edit.home, 'hall-study').rect[3]).toBeCloseTo(4.2 + d);
      sound(edit.home);
    }
  });
  it('one between two others in line makes one longer and the other shorter', () => {
    const { problems: none, edit } = push('living-room-bedroom', 0.5);
    expect(none).toEqual([]);
    expect(wall(edit.home, 'living-room-hallway').rect[2]).toBeCloseTo(6.6);
    expect(wall(edit.home, 'hallway-bedroom').rect[0]).toBeCloseTo(6.7);
    sound(edit.home);
  });
  it('pieces in line are one wall, and rooms that open onto each other stay two', () => {
    const { problems: none, edit } = push('kitchen-hall', 0.15);
    expect(none).toEqual([]);
    expect(wall(edit.home, 'living-room-hall').rect[0]).toBeCloseTo(4.65);
    expect(edit.home.rooms.map((z) => z.id)).toEqual(v.rooms.map((z) => z.id));
    expect(room(edit.home, 'kitchen').surface).toBeCloseTo(16.38 + 0.15 * 3.9, 1);
    expect(room(edit.home, 'kitchen').lightsWith).toBe('living-room');
    sound(edit.home);
  });
  it('it stops at other walls, at doors and at rooms that would be too small', () => {
    expect(push('hall-study', -1.6).problems.length).toBeGreaterThan(0);
    expect(push('hall-study', 2.5).problems.join()).toMatch(/study door/i);
    expect(push('study-bathroom', 2.4).problems.length).toBeGreaterThan(0);
  });
  it('a new wall divides a room, which begins like the one it was part of', () => {
    const { problems: none, edit } = adding([9.6, 5.4, 9.7, 8.5]);
    expect(none).toEqual([]);
    expect(edit.made).toEqual(['bedroom-2']);
    expect(edit.home.rooms.map((z) => z.id)).toContain('bedroom');
    const made = room(edit.home, 'bedroom-2');
    expect(made).toMatchObject({ from: 'bedroom', name: 'Bedroom 2', ceiling: 2.5 });
    expect(made.surface).toBeCloseTo(1.2 * 3.1, 2);
    sound(edit.home);
    const { style, layout } = apply(space.style, [], space.layout, { ...inWhite(), plan: edit.plan }, [], v);
    expect(style.rooms['bedroom-2']).toEqual(style.rooms.bedroom);
    expect(withFixed(v, layout).rooms.map((z) => z.id)).toContain('bedroom-2');
    // Moving the new one keeps which room is which, even past where the larger one was
    expect(push('wall-1', -1, edit.home, edit.plan).problems.join()).toMatch(/v-bedroom/);
    const blind = { ...bare, walls: bare.walls.map(({ openings: _, ...m }) => m) } as Home;
    const plan = adding([9.6, 5.4, 9.7, 8.5], blind).edit.plan;
    const moved = push('wall-1', -2, withWalls(blind, plan), plan, [], blind);
    expect(moved.problems).toEqual([]);
    expect(room(moved.edit.home, 'bedroom-2').surface).toBeCloseTo(3.2 * 3.1, 2);
    expect(moved.edit.made).toEqual([]);
  });
  it('taking away the one between two rooms joins them, with the name that is chosen', () => {
    const one = without('hall-study');
    expect(one.problems).toEqual([]);
    expect(one.edit.joined).toHaveLength(1);
    expect(one.edit.joined[0].id).toBe('study');
    const other = without('hall-study', bare, undefined, 'hall');
    expect(other.edit.home.rooms.map((z) => z.id)).toEqual(['living-room', 'kitchen', 'hall', 'bathroom', 'bedroom']);
    expect(room(other.edit.home, 'hall').surface).toBeCloseTo(10.3 + 15.39 + 0.1 * 3.8, 1);
    // What was in the study is now in the hall
    expect(other.edit.home.lights.find((l) => l.id === 'spotlights-study')!.room).toBe('hall');
    // With the wall back, the study comes back too
    const back = tryWalls(bare.walls, [], other.edit.home, bare, other.edit.plan);
    expect(back.edit.home.rooms.map((z) => z.id)).toEqual(v.rooms.map((z) => z.id));
  });
  it('a wall can be on its own in a room, and not outside', () => {
    const { problems: none, edit } = adding([7, 6, 8, 6.1]);
    expect(none).toEqual([]);
    expect(edit.made).toEqual([]);
    expect(room(edit.home, 'bedroom').surface).toBeCloseTo(room(v, 'bedroom').surface - 0.1, 2);
    expect(adding([7, -1, 7.1, 2]).problems.length).toBeGreaterThan(0);
  });
  it('a measure of a room moves the inner wall at one of its ends', () => {
    const measure = { axis: 'x' as const, from: 6.1, a: 10.9, strip: [0.3, 2.6] as [number, number] };
    const r = tryMeasure(measure, 4.6, 'from', [], bare, bare)!;
    expect(r.id).toBe('hall-study');
    expect(wall(r.edit.home, 'hall-study').rect[2]).toBeCloseTo(6.3);
    expect(tryMeasure({ axis: 'x', from: 0.3, a: 10.9, strip: [6, 7] }, 10, 'to', [], bare, bare)).toBeNull();
  });
  it('what has its back to a wall goes with it, and what is in the way stops being right', () => {
    const shelf = { id: 's', name: 'Shelf', type: 'bookcase', room: 'study', center: [6.25, 2], size: [1, 0.3, 2], turn: 90 } as unknown as Furniture;
    const r = push('hall-study', 0.3, bare, undefined, [shelf]);
    expect(r.movedOnes.find((m) => m.id === 's')!.center[0]).toBeCloseTo(6.55);
    const other = { ...shelf, center: [5.8, 2], turn: 0 } as Furniture;
    const s = push('hall-study', -0.3, bare, undefined, [other]);
    expect(s.movedOnes.some((m) => m.id === 's')).toBe(false);
    expect(problems(other, [other], s.edit.home).length).toBeGreaterThan(0);
  });
  it('what it goes through in a kitchen needs another place, and radiators go along', () => {
    const own = WRITTEN.home.data;
    const k = push('kitchen-hall', -0.3, own, undefined, [], own);
    expect([k.problems, k.aside]).toEqual([[], ['fridge']]);
    const r = { id: 'r', type: 'radiator', room: 'study', rect: [6.1, 1, 6.2, 2], front: 'E' } as Home['fixtures'][number];
    const h = { ...bare, fixtures: [r] } as Home;
    const t = push('hall-study', 0.2, h, undefined, [], h);
    expect(t.movedOnes.find((m) => m.id === 'r')!.center[0]).toBeCloseTo(6.35);
  });
});

describe('openings of a plan', () => {
  it('a door and a window are added where they fit, also outside', () => {
    const door = newOpening('door', wall(v, 'hall-study'), 'opening-1', [], v)!;
    const h = withFixed(v, { fixtures: asWork(door) });
    expect(wall(h, 'hall-study').openings![0]).toMatchObject({ id: 'opening-1', type: 'door', sill: 0 });
    expect(wall(h, 'hall-study').openings![0]).not.toHaveProperty('wall');
    expect(partsOf(h).some((m) => m.id === 'opening-1')).toBe(true);
    expect(cleanPlan(door, v)!.openings!['opening-1']).toMatchObject(door.openings['opening-1']);
    expect(newOpening('window', wall(v, 'facade-east'), 'opening-1', [], v)).not.toBeNull();
  });
  it('one that is closed up is wall again, but for the only way in', () => {
    const plan = cleanPlan({ openings: { 'p-study': { removed: true }, 'p-entrance': { removed: true } } }, v)!;
    expect(plan.openings).toEqual({ 'p-study': { removed: true } });
    expect(wall(withFixed(v, { fixtures: asWork(plan) }), 'hallway-study').openings).toEqual([]);
  });
});

describe('what is saved', () => {
  const { edit } = adding([9.6, 5.4, 9.7, 8.5]);
  it('walls, rooms and new openings are building work, and come back the same', () => {
    const plan = { ...edit.plan, openings: { 'opening-1': { wall: 'wall-1', type: 'door' as const, name: 'New door', from: 6, to: 6.8, sill: 0, lintel: 2.05, design: 'glazed' as never } } };
    const { works, looks } = split(plan, v);
    expect(works).toMatchObject({ walls: plan.walls, rooms: plan.rooms, openings: { 'opening-1': { wall: 'wall-1', type: 'door' } } });
    expect(looks!.walls).toBeUndefined();
    expect(cleanPlan(JSON.parse(JSON.stringify(works)), v)).toEqual(works);
  });
  it('a file cannot change the outside, nor bring walls that do not fit', () => {
    expect(cleanPlan({ walls: { 'facade-north': { removed: true } } }, v)).toBeUndefined();
    expect(cleanPlan({ walls: { 'facade-north': { rect: [0, 0, 11.2, 0.5] } } }, v)).toBeUndefined();
    expect(cleanPlan({ walls: { far: { rect: [20, 0, 20.1, 3] } } }, v)).toBeUndefined();
    expect(cleanPlan({ walls: { x: { rect: ['a', 0, 1, 2] }, y: null } }, v)).toBeUndefined();
    // A new room with no name in the file gets one
    expect(cleanPlan({ walls: edit.plan.walls }, v)!.rooms!['bedroom-2']).toMatchObject({ from: 'bedroom', name: 'Bedroom 2' });
  });
  it('a layout made before its plan changed has its things in the rooms there are now', () => {
    const joined = without('hall-study', bare, undefined, 'hall').edit.plan;
    const { layout } = apply(space.style, [], space.layout, { ...inWhite(), plan: joined }, [], v);
    expect(layout.furniture.some((m) => m.room === 'study')).toBe(false);
    expect(layout.furniture.some((m) => space.layout.furniture.find((q) => q.id === m.id)?.room === 'study' && m.room === 'hall')).toBe(true);
    const made = sanitize({ ...inWhite(), id: 'a', name: 'A', plan: edit.plan, rooms: { 'bedroom-2': { floor: { turn: 90 } } } }, v, space.layout)!;
    expect(made.rooms['bedroom-2']).toEqual({ floor: { turn: 90 } });
  });
});
