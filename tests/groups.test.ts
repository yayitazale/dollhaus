import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { setOf } from '../src/fitting';
import { goesWith, unitOf } from '../src/modules';
import { nudged, snapped, tryOut, turned } from '../src/move';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { apply, inWhite, sanitize } from '../src/variant';

const { data, layout, style } = SPACES.home;
/** An empty room of 10 x 10 metres */
const room = { ...data.rooms.find((r) => r.id === 'living-room')!, polygon: [[0, 0], [10, 0], [10, 10], [0, 10]] as Point[] };
const v = { ...data, rooms: [room], terraces: [], fixtures: [], walls: [] } as Home;
const piece = (id: string, center: Point, x: Partial<Furniture> = {}) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: room.id, center, turn: 0, ...x }) as unknown as Furniture;
const ids = (all: Furniture[]) => all.map((q) => q.id).sort();

describe('groups', () => {
  const bench = piece('low-open-shelves', [3, 3], { group: 'g-1' });
  const seat = piece('pouf', [3, 5], { group: 'g-1' });
  const lamp = piece('bell-pendant', [4, 5], { group: 'g-1', y: 1.55 });
  const alone = piece('three-drawer-chest', [8, 8]);
  const all = [bench, seat, lamp, alone];

  it('any of its pieces takes the others, as they were', () => {
    for (const m of [bench, seat, lamp]) {
      const { movedOnes, problems } = tryOut(m, { ...m, center: [m.center[0] + 1, m.center[1] + 2] }, all, v);
      expect(problems).toEqual([]);
      expect(ids(movedOnes)).toEqual(ids([bench, seat, lamp]));
      for (const q of movedOnes) {
        const before = all.find((o) => o.id === q.id)!;
        expect(q.center[0] - before.center[0]).toBeCloseTo(1);
        expect(q.center[1] - before.center[1]).toBeCloseTo(2);
        expect(q.y ?? 0).toBeCloseTo(before.y ?? 0);
      }
    }
  });
  it('it turns around the one that is turned', () => {
    const { movedOnes, problems } = turned(bench, 90, all, v);
    expect(problems).toEqual([]);
    const q = movedOnes.find((o) => o.id === seat.id)!;
    expect(q.turn).toBe(90);
    expect(Math.hypot(q.center[0] - movedOnes[0].center[0], q.center[1] - movedOnes[0].center[1])).toBeCloseTo(2);
  });
  it('it stops where the first of its pieces does, and goes against the wall by any of them', () => {
    const { trial } = nudged(seat, seat, [-5, 0], 0, all, v);
    // The shelves, wider, reach the wall before
    expect(trial!.movedOnes.find((q) => q.id === bench.id)!.center[0]).toBeGreaterThanOrEqual(bench.size[0] / 2 - 0.01);
    expect(trial!.movedOnes.find((q) => q.id === seat.id)!.center[0]).toBeGreaterThan(seat.size[0] / 2 + 0.05);
    const a = { ...seat, center: [seat.center[0] + 1, seat.center[1]] as Point };
    expect(snapped(seat, a, all, v)).toEqual(a);
  });
  it('one that stands on another goes on the move with it', () => {
    const table = piece('drawer-desk', [5, 5], { group: 'g-2' });
    const small = piece('night-lamp', [5, 5], { id: 'small', type: 'table-lamp', size: [0.2, 0.2, 0.3], y: table.size[2], group: 'g-2' });
    const { trial, why } = nudged(small, small, [0.1, 0], 0, [table, small], v);
    expect(why).toEqual([]);
    expect(trial!.movedOnes.find((q) => q.id === table.id)!.center[0]).toBeCloseTo(5.1);
  });
  it('a locked piece holds the group', () => {
    expect(tryOut(bench, { ...bench, center: [4, 4] }, [bench, { ...seat, locked: true }, lamp], v).problems.length).toBeGreaterThan(0);
  });
  it('a table stops taking its chairs once they are apart', () => {
    const table = layout.furniture.find((m) => m.type === 'table' && m.cluster)!;
    const chairs = layout.furniture.filter((m) => m.cluster === table.cluster && m.id !== table.id);
    expect(ids(setOf(table, layout.furniture))).toEqual(ids(chairs));
    const apart = layout.furniture.map((m) => (m.cluster === table.cluster ? { ...m, group: '' } : m));
    expect(goesWith(apart.find((m) => m.id === table.id)!, apart, false).some((q) => chairs.some((c) => c.id === q.id))).toBe(false);
  });
  it('it is saved with the design', () => {
    const [a, b] = layout.furniture.filter((m) => m.room === 'living-room' && !m.cluster);
    const goes = { ...inWhite(), id: 'x', name: 'x', furniture: { [a.id]: { group: 'g-abc' }, [b.id]: { group: 'g-abc' } } };
    const saved = sanitize(JSON.parse(JSON.stringify(goes)), data, layout)!;
    const { furniture } = apply(style, [], layout, saved).layout;
    expect(ids(unitOf(furniture.find((m) => m.id === a.id)!, furniture))).toEqual([a.id, b.id].sort());
    expect(sanitize({ ...goes, furniture: { [a.id]: { group: '<b>' } } }, data, layout)!.furniture[a.id].group).toBeUndefined();
  });
});
