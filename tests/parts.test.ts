import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { driving, heldOnes, isLocked, problems } from '../src/fitting';
import { asWork, joinPlans, withFixed } from '../src/fixture-changes';
import { lightsOf } from '../src/lights';
import { nudged, tryOut } from '../src/move';
import { changeOf, openingAt, openingLimits, partsOf, pointChange, tryPart, type Part } from '../src/parts';
import { SPACES } from '../src/spaces';
import type { FixedLight, Fixture, Furniture, Home, Point, Wall } from '../src/types';
import { apply, inWhite, sanitize, withoutProposals } from '../src/variant';
import { findSpot } from '../src/wall';

const first = SPACES.home.data.rooms.find((r) => r.id === 'living-room')!;
const room = { ...first, id: 'a', ceiling: 2.5, polygon: [[0, 0], [5, 0], [5, 4], [0, 4]] as Point[] };
const next = { ...first, id: 'b', ceiling: 2.5, polygon: [[5.1, 0], [9, 0], [9, 4], [5.1, 4]] as Point[] };
const walls = [
  { id: 'north', type: 'facade', rect: [-0.3, -0.3, 9.3, 0], openings: [
    { id: 'w1', name: 'Window', type: 'window', from: 1, to: 2.2, sill: 1, lintel: 2.1 },
    { id: 'w2', name: 'Small window', type: 'window', from: 3.5, to: 4.2, sill: 1, lintel: 2.1 },
  ] },
  { id: 'west', type: 'facade', rect: [-0.3, 0, 0, 4] },
  { id: 'south', type: 'facade', rect: [-0.3, 4, 9.3, 4.3] },
  { id: 'middle', type: 'partition', rect: [5, 0, 5.1, 4] },
] as unknown as Wall[];
const radiator = { id: 'r1', type: 'radiator', room: 'a', rect: [1.2, 0.02, 2, 0.12], front: 'S' } as Fixture;
const mirror = { id: 'm1', type: 'washbasin', room: 'b', rect: [6, 0, 6.8, 0.5], front: 'S' } as Fixture;
const lights = [
  { id: 'spots', name: 'Spotlights', room: 'a', points: [[1, 2], [3, 2]], elevation: 2.5, strength: 1 },
  { id: 'over', name: 'Mirror', room: 'b', points: [[6.4, 0.1]], elevation: 2, strength: 1, fixture: 'm1' },
] as FixedLight[];
const v = { ...SPACES.home.data, clearHeight: 2.5, rooms: [room, next], terraces: [], excluded: [], walls, fixtures: [radiator, mirror], lights } as Home;
const part = (id: string, home = v) => partsOf(home).find((m) => m.id === id)!;
const piece = (id: string, center: Point, more: Partial<Furniture> = {}) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: 'a', center, turn: 0, ...more }) as unknown as Furniture;
/** The home once a part has been moved */
const after = (m: Furniture) => withFixed(v, { fixtures: asWork(changeOf(m as Part)) });

describe('parts of the plan', () => {
  it('every window, door, radiator and light point is one, except what goes with something', () => {
    expect(partsOf(v).map((m) => m.id)).toEqual(['w1', 'w2', 'r1', 'm1', 'spots#0', 'spots#1']);
  });
  it('a window slides along its wall and changes its size, and stays in it', () => {
    const m = part('w1');
    const { movedOnes: [a], problems: none } = tryPart(m, { ...m, center: [1.8, 3], y: 0.9 }, [], v);
    expect(none).toEqual([]);
    expect(after(a).walls[0].openings![0]).toMatchObject({ from: 1.2, to: 2.4, sill: 0.9, lintel: 2 });
    const wide = tryPart(m, { ...m, size: [1.6, m.size[1], 1.3] }, [], v).movedOnes[0];
    expect(after(wide).walls[0].openings![0]).toMatchObject({ from: 0.8, to: 2.4, sill: 1, lintel: 2.3 });
    expect(openingLimits(m, v)![1][1]).toBeCloseTo(1.5);
    // The wall as it is stays untouched
    expect(v.walls[0].openings![0].from).toBe(1);
  });
  it('it does not go over another window, a wall that ends there or a picture', () => {
    const m = part('w1');
    const why = (x: number, all: Furniture[] = []) => tryPart(m, { ...m, center: [x, 0] }, all, v).problems;
    expect(why(3.6)).toEqual(['it bumps into: w2']);
    expect(why(5)).toContain('there is another wall there');
    expect(why(1.4, [piece('single-socket', [0.95, 0.01], { y: 1.5 })])).toEqual(['it bumps into: single-socket']);
    expect(why(1.8, [piece('single-socket', [0.95, 0.01], { y: 0.26 })])).toEqual([]);
  });
  it('its blind goes with it', () => {
    const blind = { id: 'blind', name: 'Blind', type: 'blind', room: 'a', center: [1.6, 0.05], turn: 0, size: [1.2, 0.06, 0.08], y: 2.1, end: 1 } as unknown as Furniture;
    const m = part('w1');
    const { movedOnes } = tryPart(m, { ...m, center: [2.2, 0], size: [0.6, m.size[1], m.size[2]], y: 0.8 }, [blind], v);
    expect(movedOnes.find((q) => q.id === 'blind')).toMatchObject({ center: [2.2, 0.05], size: [0.6, 0.06, 0.08], y: 1.9, end: 0.8 });
  });
  it('a radiator goes to another wall, and not in front of a wardrobe', () => {
    const m = part('r1');
    const { movedOnes: [a], problems: none } = tryPart(m, { ...m, center: [0.3, 2.5] }, [], v);
    expect(none).toEqual([]);
    expect(a.turn).toBe(90);
    const [x0, z0, x1, z1] = after(a).fixtures[0].rect;
    expect([x1 - x0, z1 - z0].map((n) => Math.round(n * 100))).toEqual([10, 80]);
    expect(x0).toBeCloseTo(0, 1);
    const wardrobe = { id: 'wardrobe', name: 'Wardrobe', type: 'dresser', room: 'a', center: [0.3, 2.5], turn: 90, size: [1.2, 0.5, 1] } as unknown as Furniture;
    expect(tryPart(m, { ...m, center: [0.3, 2.5] }, [wardrobe], v).problems).toContain('it bumps into: wardrobe');
  });
  it('the light of a fixture goes with it, also when it turns', () => {
    const m = part('m1');
    const { movedOnes: [a] } = tryPart(m, { ...m, center: [8.7, 2], turn: 270 }, [], v);
    const home = after(a);
    expect(home.fixtures[1]).toMatchObject({ front: 'W', rect: [8.45, 1.6, 8.95, 2.4] });
    const [x, z] = home.lights[1].points[0];
    expect([x, z]).toEqual([8.85, 2]);
  });
  it('a light point moves in its room, and the others stay', () => {
    const m = part('spots#1');
    expect(tryPart(m, { ...m, center: [6, 2] }, [], v).problems).toEqual(['it sticks out of the room']);
    const { movedOnes: [a] } = tryPart(m, { ...m, center: [4, 1] }, [], v);
    expect(after(a).lights[0].points).toEqual([[1, 2], [4, 1]]);
  });
  it('a light point that is taken away does not change which one the rest are', () => {
    const plan = joinPlans(pointChange('spots#0', null), pointChange('spots#1', [4, 1]));
    const home = withFixed(v, { fixtures: asWork(plan) });
    expect(partsOf(home).filter((m) => m.part === 'light').map((m) => [m.id, m.center])).toEqual([['spots#1', [4, 1]]]);
    expect(lightsOf(home, { furniture: [] } as never)[0].spotlights).toHaveLength(1);
    const none = withFixed(v, { fixtures: asWork(joinPlans(plan, pointChange('spots#1', null))) });
    expect(none.lights.map((l) => l.id)).toEqual(['over']);
  });
  it('a point of the plan says which window it is in', () => {
    expect(openingAt(v, [1.5, -0.1])).toBe('w1');
    expect(openingAt(v, [3, -0.1])).toBeNull();
  });
});

describe('designs with changes in the plan', () => {
  const { data, layout, style, derived } = SPACES.home;
  const window = partsOf(data).find((m) => m.type === 'window')!;
  const light = partsOf(data).find((m) => m.part === 'light')!;
  const plan = joinPlans(changeOf({ ...window, size: [window.size[0] - 0.1, window.size[1], window.size[2]] }), pointChange(light.id, null));
  it('are read again as they were, and bad ones are dropped', () => {
    const saved = { ...inWhite(), id: 'x', name: 'x', plan };
    expect(sanitize(saved, data, layout)!.plan).toEqual({ openings: plan.openings, lights: plan.lights });
    const bad = { openings: { [window.id]: { from: -5, to: 99, sill: 1, lintel: 2 }, other: { from: 0, to: 1, sill: 0, lintel: 2 } }, fixtures: { nothing: {} }, lights: { [light.id.split('#')[0]]: { 0: ['a', 1] } } };
    expect(sanitize({ ...saved, plan: bad }, data, layout)!.plan).toBeUndefined();
  });
  it('change the home on show and not that of the files', () => {
    const before = JSON.stringify(data);
    const goes = { ...inWhite(), plan };
    const home = withFixed(data, apply(style, derived, layout, goes, []).layout);
    expect(partsOf(home).find((m) => m.id === window.id)!.size[0]).toBeCloseTo(window.size[0] - 0.1);
    withoutProposals(goes, data, layout, []);
    expect(goes.plan).toBeUndefined();
    expect(JSON.stringify(data)).toBe(before);
  });
  it('nothing in the sample home is in the way of its own parts', () => {
    for (const m of partsOf(data)) expect(tryPart(m, m, layout.furniture, data).problems, m.id).toEqual([]);
  });
});

describe('padlocks', () => {
  const table = piece('plain-desk', [2.5, 2]);
  const lamp = { ...piece('bell-pendant', [2.5, 2]), type: 'table-lamp', design: 'globe', id: 'lamp', size: [0.2, 0.2, 0.3], y: table.size[2] } as Furniture;
  it('what is locked is not moved, not even by what carries it', () => {
    expect(driving(table)).toBe('floor');
    expect(driving({ ...table, locked: true })).toBeNull();
    const free = tryOut(table, { ...table, center: [2.5, 2.4] }, [table, lamp], v);
    expect(free.problems).toEqual([]);
    const held = { ...lamp, locked: true };
    expect(tryOut(table, { ...table, center: [2.5, 2.4] }, [table, held], v).problems).toEqual(['lamp is locked']);
    expect(nudged(table, table, [0, 0.01], 0, [table, held], v).why).toEqual(['lamp is locked']);
    expect(heldOnes([held], [table, held], table.id)).toEqual([]);
  });
  it('the lamps of the home come locked, and a design keeps the padlock', () => {
    expect(isLocked({ type: 'ceiling-light' } as Furniture)).toBe(true);
    expect(driving({ type: 'ceiling-light', locked: false } as unknown as Furniture)).toBe('ceiling');
    const { data, layout } = SPACES.home;
    const { id } = layout.furniture[0];
    const goes = sanitize({ ...inWhite(), id: 'x', name: 'x', furniture: { [id]: { locked: true } } }, data, layout)!;
    expect(goes.furniture[id].locked).toBe(true);
    withoutProposals(goes, data, layout, []);
    expect(goes.furniture[id].locked).toBe(true);
  });
});

describe('sockets, switches and ceiling lights', () => {
  it('a socket goes on a wall, also behind furniture, and not on another or in a window', () => {
    const socket = findSpot(piece('double-socket', [0, 0]), 'a', [2, 2], [], v)!;
    expect(problems(socket, [socket], v)).toEqual([]);
    const sofa = { ...piece('plain-desk', [socket.center[0], socket.center[1]]), id: 'desk' };
    expect(problems(socket, [socket, sofa], v)).toEqual([]);
    expect(problems(socket, [socket, { ...socket, id: 'other' }], v)).toEqual(['it bumps into: other']);
    expect(problems(piece('single-switch', [1.6, 0.01], { y: 1.3 }), [], v)).not.toEqual([]);
  });
  it('a ceiling light hangs from the ceiling of its room and gives light', () => {
    for (const p of catalog.furniture.filter((q) => q.type === 'ceiling-fitting')) {
      const m = findSpot(piece(p.id, [0, 0]), 'a', [2, 2], [], v)!;
      expect(m.y! + m.size[2], p.id).toBeCloseTo(2.5);
      expect(lightsOf(v, { furniture: [m] } as never)[0].spotlights.length).toBeGreaterThan(0);
    }
  });
});
