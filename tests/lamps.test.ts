import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { problems } from '../src/fitting';
import { FLOOR_LAMPS, PENDANTS, TABLE_LAMPS } from '../src/lamps';
import { isLamp, lightsOf } from '../src/lights';
import { nudged, tryOut } from '../src/move';
import { DESKS, DRAWER_UNITS, WORK_CHAIRS } from '../src/office';
import { resize } from '../src/resize';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { sanitize } from '../src/variant';
import { findSpot } from '../src/wall';

const first = SPACES.home.data.rooms.find((r) => r.id === 'living-room')!;
/** Two empty rooms side by side, one higher than the other, and a terrace */
const room = { ...first, ceiling: 2.5, polygon: [[0, 0], [5, 0], [5, 5], [0, 5]] as Point[] };
const high = { ...first, id: 'high', ceiling: 3, polygon: [[5, 0], [9, 0], [9, 5], [5, 5]] as Point[] };
const terrace = { ...SPACES.home.data.terraces[0], id: 'outside', polygon: [[0, 5], [5, 5], [5, 9], [0, 9]] as Point[] };
const v = { ...SPACES.home.data, rooms: [room, high], terraces: [terrace], fixtures: [], walls: [] } as Home;
const piece = (id: string, center: Point = [2.5, 2.5], turn = 0) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: room.id, center, turn }) as unknown as Furniture;

describe('desks and lamps', () => {
  it('every design is in the catalogue, and every lamp gives light', () => {
    for (const [type, all] of [['desk', DESKS], ['office-chair', WORK_CHAIRS], ['drawer-unit', DRAWER_UNITS], ['table-lamp', TABLE_LAMPS], ['floor-lamp', FLOOR_LAMPS], ['pendant', PENDANTS]] as const)
      expect(catalog.furniture.filter((p) => p.type === type && p.design).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
    for (const p of catalog.furniture.filter((p) => p.category === 'Lamps')) expect(isLamp(p as unknown as Furniture), p.id).toBe(true);
  });
  it('a pendant is put over the table, up to the ceiling', () => {
    const table = piece('oval-table', [1.6, 3.2]);
    const lamp = findSpot(piece('bell-pendant'), room.id, [4, 1], [table], v)!;
    expect(lamp.center).toEqual(table.center);
    expect(lamp.y! + lamp.size[2]).toBeCloseTo(room.ceiling);
    // The second one goes elsewhere, and none fits where there is no ceiling
    expect(findSpot(piece('globe-pendant'), room.id, [4, 1], [table, lamp], v)!.center).not.toEqual(table.center);
    expect(findSpot(piece('bell-pendant'), 'outside', [2, 7], [], v)).toBeNull();
  });
  it('it keeps hanging from the ceiling in another room and with another cable', () => {
    const lamp = findSpot(piece('bell-pendant'), room.id, [4, 1], [], v)!;
    const moved = tryOut(lamp, { ...lamp, center: [7, 2], room: 'high' }, [lamp], v);
    expect(moved.problems).toEqual([]);
    expect(moved.movedOnes[0].y).toBeCloseTo(high.ceiling - lamp.size[2]);
    const longer = resize(lamp, [lamp.size[0], lamp.size[1], 1.4], [lamp], v).movedOnes[0];
    expect(longer.center).toEqual(lamp.center);
    expect(longer.y).toBeCloseTo(room.ceiling - 1.4);
    const light = lightsOf(v, { furniture: [longer] } as unknown as Parameters<typeof lightsOf>[1]).find((l) => l.id === lamp.id)!;
    expect(light.spotlights[0].at[1]).toBeCloseTo(longer.y!);
  });
  it('a saved design keeps where a pendant hangs', () => {
    const { data, layout } = SPACES.home;
    const saved = { id: 'x', name: 'x', style: 'current', proposals: [], rooms: {}, furniture: { 'n-1': { size: [0.42, 0.42, 1.2], y: 1.3 } }, added: [{ id: 'n-1', from: 'bell-pendant', room: first.id, center: [3, 6], turn: 0, y: 1.55 }] };
    expect(sanitize(saved, data, layout)!.furniture['n-1']).toMatchObject({ y: 1.3, size: [0.42, 0.42, 1.2] });
  });
  it('with the arrow keys, low drawers go under a desk and a pendant moves along the ceiling', () => {
    const desk = piece('plain-desk');
    const beside = piece('mobile-drawers', [2.5, 3.2]);
    const under = nudged(beside, beside, [0, -0.6], 0, [desk, beside], v).trial!.movedOnes[0];
    expect(under.center).toEqual([2.5, 2.6]);
    const lamp = findSpot(piece('bell-pendant'), room.id, [4, 1], [], v)!;
    const moved = nudged(lamp, lamp, [0.1, 0], 0, [lamp], v).trial!.movedOnes[0];
    expect(moved.center[0]).toBeCloseTo(lamp.center[0] + 0.1);
    expect(moved.y).toBe(lamp.y);
  });
  it('low drawers and a chair go under a desk, but not into its own drawers', () => {
    const desk = piece('drawer-desk');
    const under = piece('mobile-drawers', [2.3, 2.5]);
    expect(problems(under, [desk, under], v)).toEqual([]);
    expect(problems({ ...under, center: [3, 2.5] }, [desk, under], v)).not.toEqual([]);
    // For the other side, its drawers are on the left
    const other = { ...desk, mirror: true };
    expect(problems({ ...under, center: [2.95, 2.5] }, [other, under], v)).toEqual([]);
    expect(problems({ ...under, center: [2, 2.5] }, [other, under], v)).not.toEqual([]);
    const tall = piece('filing-cabinet', [2.3, 2.5]);
    expect(problems(tall, [desk, tall], v)).not.toEqual([]);
  });
  it('an arc lamp reaches over a sofa, but not through a wall', () => {
    const lamp = piece('arc-lamp', [2.5, 2.5]);
    const sofa = piece('nordic-sofa-2', [3.1, 2.5]);
    expect(isSided(lamp)).toBe(true);
    expect(problems(lamp, [lamp, sofa], v)).toEqual([]);
    const walled: Home = { ...v, walls: [{ id: 'between', type: 'partition', rect: [4.95, 0, 5.05, 5] }] };
    expect(problems({ ...lamp, center: [4.6, 2.5] }, [lamp], walled)).not.toEqual([]);
  });
});
