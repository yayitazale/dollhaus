import { describe, expect, it } from 'vitest';
import { problems } from '../src/fitting';
import { inside } from '../src/geometry';
import { cleanPlan, tryWalls } from '../src/parts';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, PlanChanges, Rect, Wall } from '../src/types';
import { editWalls, fixedWall, limitsOf, newIn, openedUp, pushed, withLimit, withWalls } from '../src/walls';

// In the sample house the kitchen opens onto the living room with no wall
const home: Home = { ...SPACES.home.data, fixtures: [] };
const room = (v: Home, id: string) => v.rooms.find((z) => z.id === id)!;
const between = (v: Home, a: string, b: string, plan?: PlanChanges) => limitsOf(v, plan?.limits).find((l) => l.rooms.includes(a) && l.rooms.includes(b));
const edit = (limits: PlanChanges['limits'], now = home, plan: PlanChanges = {}, stays?: string) => editWalls(home, now, { ...plan, limits }, now.walls, stays);
const open = between(home, 'kitchen', 'living-room')!;

describe('rooms that meet with no wall between them', () => {
  it('have a limit, from wall to wall', () => {
    expect(open).toEqual({ line: [0.3, 4.2, 4.5, 4.2], rooms: ['living-room', 'kitchen'] });
    expect(limitsOf(home, undefined)).toHaveLength(limitsOf(withWalls(home), {}).length);
  });
  it('become one without it, and two again with another', () => {
    const one = edit(withLimit({}, open), home, {}, 'kitchen');
    expect(one.problems).toEqual([]);
    expect(one.joined).toMatchObject([{ id: 'kitchen', gone: [{ id: 'living-room' }] }]);
    expect(room(one.home, 'kitchen').surface).toBeCloseTo(room(home, 'kitchen').surface + room(home, 'living-room').surface, 1);
    const two = edit({ ...one.plan.limits, 'limit-9': { line: [0.3, 4, 4.5, 4] } }, one.home, one.plan);
    expect(two.joined).toEqual([]);
    expect(two.made).toHaveLength(1);
    expect(room(two.home, 'kitchen').surface + two.home.rooms.find((z) => z.id === two.made[0])!.surface).toBeCloseTo(room(one.home, 'kitchen').surface, 1);
  });
  it('change their size when it moves', () => {
    const r = edit(withLimit({}, open, [0.3, 4.7, 4.5, 4.7]));
    expect(r).toMatchObject({ problems: [], joined: [], made: [] });
    expect(room(r.home, 'kitchen').surface).toBeCloseTo(room(home, 'kitchen').surface + 2.1, 1);
    expect(limitsOf(r.home, r.plan.limits).filter((l) => l.rooms.includes('kitchen'))).toHaveLength(1);
    // And back to where it was
    expect(cleanPlan(r.plan, home)).toMatchObject({ limits: r.plan.limits });
  });
  it('can be drawn in the middle of a room, and then it divides nothing', () => {
    const r = edit({ one: { line: [6.2, 7, 8, 7] } });
    expect(r).toMatchObject({ problems: [], joined: [], made: [] });
    expect(limitsOf(r.home, r.plan.limits)[0]).toMatchObject({ id: 'one', rooms: ['bedroom', 'bedroom'].slice(2) });
    expect(edit({ one: { line: [6.2, 7, 10.9, 7] } }).made).toEqual(['bedroom-2']);
  });
  it('follow the walls they end at', () => {
    const r = edit({ one: { line: [6.2, 7, 10.9, 7] } });
    const moved = pushed(r.home.walls, 'living-room-bedroom', [-0.5, -0.5], (m) => !fixedWall(home, m.id));
    const after = editWalls(home, r.home, r.plan, moved);
    expect(after.problems).toEqual([]);
    expect(after.plan.limits!.one.line).toEqual([5.7, 7, 10.9, 7]);
    expect(after.joined).toEqual([]);
  });
  it('let furniture be in both', () => {
    const table = { id: 'table', name: 'Table', type: 'chest', room: 'living-room', center: [2, 4.2], size: [1, 0.6, 0.7], turn: 0 } as unknown as Furniture;
    expect(problems(table, [], home)).toEqual([]);
    expect(problems({ ...table, center: [4.5, 4.9] }, [], home).length).toBeGreaterThan(0);
  });
  it('are left out of a file if they are not right', () => {
    const limits = { a: { line: [0, 0, 1, 1] }, b: { line: [1, 1, 1, 1] }, c: { line: ['x', 0, 1, 0] }, d: { line: [6.2, 7, 10.9, 7] } } as unknown as PlanChanges['limits'];
    expect(Object.keys(cleanPlan({ limits }, home)?.limits ?? {})).toEqual(['d']);
  });
});

describe('joining two rooms', () => {
  const join = (a: string, b: string, now = home, plan: PlanChanges = {}) => {
    const r = openedUp(home, now, plan.limits, room(now, a), room(now, b));
    if (!r) return null;
    const openings = { ...plan.openings, ...Object.fromEntries(r.closed.map((id) => [id, { removed: true as const }])) };
    return { ...r, trial: tryWalls(r.walls, [], now, home, { ...plan, limits: r.limits, openings }, undefined, a) };
  };
  it('takes the limit away where there is no wall', () => {
    const r = join('kitchen', 'living-room')!;
    expect(r.trial.problems).toEqual([]);
    expect(r.trial.edit.home.rooms.some((z) => z.id === 'living-room')).toBe(false);
  });
  it('takes away only the stretch of wall that is between them', () => {
    // The wall below the hallway is of the living room at one end and of the bedroom at the other
    const wall: Wall = { id: newIn('wall', []), type: 'partition', rect: [9.3, 5.4, 9.4, 8.5] as Rect };
    const split = tryWalls([...home.walls, wall], [], home, home);
    expect(split.problems).toEqual([]);
    const [other] = split.edit.made;
    const now = split.edit.home;
    const r = join('hall', 'bedroom', now, split.edit.plan)!;
    expect(r.trial.problems).toEqual([]);
    const after = r.trial.edit.home;
    expect(after.rooms.map((z) => z.id)).toContain(other);
    expect(after.rooms.map((z) => z.id)).not.toContain('bedroom');
    const left = after.walls.find((m) => m.id === 'hallway-bedroom')!;
    expect(left.rect[2] - left.rect[0]).toBeLessThan(4.7);
    for (const z of after.rooms) expect(inside(z.view.pos, z.polygon)).toBe(true);
  });
  it('is not for rooms that are not together', () => expect(join('kitchen', 'bathroom')).toBeNull());
});
