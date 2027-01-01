import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { basinsOf } from '../src/basins';
import { BATHROOM_CABINETS, BATHROOM_MIRRORS, VANITIES, WALL_VANITIES } from '../src/bathroom';
import { driving, lids, problems } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE, furnish } from '../src/furniture';
import { outlines } from '../src/geometry';
import { CORNER_FEET, KITCHEN_BASES, KITCHEN_TALLS, KITCHEN_WALLS } from '../src/kitchen-units';
import { leafOf, leavesIn, setLeaf } from '../src/leaves';
import { isLamp } from '../src/lights';
import { inRow, snapped } from '../src/move';
import { measuresOf, resize } from '../src/resize';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Layout, Point } from '../src/types';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Kitchen units' || p.category === 'Bathroom').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const get = (id: string) => pieces.find((p) => p.id === id)!;
const placed = (id: string, all: Furniture[] = []) => findSpot(get(id), room.id, [3, 3], all, v)!;
const sized = (m: Furniture, which: 0 | 1): Furniture => {
  const limits = measuresOf(m)?.limits ?? [null, null, null];
  return { ...m, size: m.size.map((n, i) => limits[i]?.[which] ?? n) as Furniture['size'] };
};
const drawn = (m: Furniture) => furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture.children[0];
/** Doors and drawers of each one at its size in the catalogue */
const FRONTS: Record<string, number> = {
  'base-unit-doors': 2, 'base-unit-drawers': 3, 'sink-unit': 2, 'corner-unit': 2, 'blind-corner-unit': 1, 'open-base-unit': 0, 'bottle-rack-unit': 1,
  'wall-unit-doors': 2, 'wall-unit-glass': 2, 'wall-unit-lift': 1, 'open-wall-unit': 0, 'larder-unit': 2, 'pull-out-larder': 1, 'oven-column': 5, 'broom-cupboard': 1, 'kitchen-trolley': 1,
  'wall-unit-microwave': 2, 'base-unit-three-drawers': 3, 'base-unit-washing-machine': 1, 'base-unit-dishwasher': 1, 'base-unit-robot-vacuum': 1, 'inset-sink': 0, splashback: 0, 'larder-drawers': 8,
  'wall-vanity-drawers': 2, 'double-vanity': 4, 'small-vanity': 1, 'board-vanity': 0, 'vanity-doors': 2, 'open-vanity': 0, 'round-lit-mirror': 0, 'rectangular-lit-mirror': 0,
  'mirror-cabinet': 2, 'tall-bathroom-cabinet': 2, 'wall-bathroom-cabinet': 2, 'laundry-cabinet': 2, 'over-toilet-shelves': 0, 'towel-ladder': 0, 'laundry-basket': 0,
  'wall-basin': 0, 'flat-basin-vanity': 2, 'wall-tap-vanity': 2, 'plain-mirror': 0, 'capsule-lit-mirror': 0,
};

describe('kitchen and bathroom furniture', () => {
  it('every design is in the catalogue', () => {
    for (const [type, all] of Object.entries({ 'kitchen-base': KITCHEN_BASES, 'kitchen-wall': KITCHEN_WALLS, 'kitchen-tall': KITCHEN_TALLS, vanity: VANITIES, 'wall-vanity': WALL_VANITIES, 'bathroom-mirror': BATHROOM_MIRRORS, 'bathroom-cabinet': BATHROOM_CABINETS }))
      expect(pieces.filter((p) => p.type === type).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
    expect(pieces.map((p) => p.id).sort()).toEqual(Object.keys(FRONTS).sort());
  });
  it('they fill their size, from the smallest to the largest', () => {
    for (const p of pieces)
      for (const which of [0, 1] as const) {
        const m = sized(p, which);
        const [w, d, h] = m.size;
        const q = new Piece(w, d);
        FURNITURE[p.type](q, m, h);
        const box = new THREE.Box3().setFromObject(q.g, true);
        // A tap, and a basin that stands on the top, are above it
        const above = /vanity|basin/.test(p.type) || p.design === 'sink' ? 0.4 : 0.02;
        const label = `${p.id} ${w} x ${d} x ${h}`;
        for (const [k, n] of [['x', w], ['z', d]] as const) {
          expect(box.min[k], label).toBeGreaterThan(-0.015);
          expect(Math.abs(box.max[k] - n), label).toBeLessThan(0.025);
        }
        expect(box.min.y, label).toBeGreaterThan(-0.005);
        expect(box.max.y, label).toBeGreaterThan(h - 0.02);
        expect(box.max.y, label).toBeLessThan(h + above);
      }
  });
  it('their fronts open, at any size, and shut again as they were', () => {
    for (const p of pieces) {
      expect(leavesIn(drawn(p)), p.id).toHaveLength(FRONTS[p.id]);
      for (const which of [0, 1] as const) {
        const g = drawn(sized(p, which));
        const closed = new THREE.Box3().setFromObject(g, true);
        for (const o of leavesIn(g)) {
          expect(leafOf(o)!.w, p.id).toBeGreaterThan(0.09);
          expect(leafOf(o)!.h, p.id).toBeGreaterThan(0.09);
          const shut = new THREE.Box3().setFromObject(o, true);
          setLeaf(o, leafOf(o)!.full);
          expect(new THREE.Box3().setFromObject(o, true).equals(shut), p.id).toBe(false);
          setLeaf(o, 0);
        }
        expect(new THREE.Box3().setFromObject(g, true).equals(closed), p.id).toBe(true);
      }
    }
  });
  it('each one finds its place, on the floor or on the wall', () => {
    for (const p of pieces) {
      const q = placed(p.id);
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [q], v), p.id).toEqual([]);
      expect(driving(q), p.id).toBe(p.type === 'inset-sink' ? 'on' : p.y ? 'wall' : 'floor');
    }
  });
  it('a corner unit goes into a corner, and leaves room in front of it', () => {
    const q = placed('corner-unit');
    expect(get('corner-unit').footprint).toEqual(CORNER_FEET);
    const touches = [...room.polygon].some(([x, z]) => outlines(q).some((o) => o.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.2)));
    expect(touches).toBe(true);
  });
  it('base units go side by side, with their worktops level', () => {
    const one = placed('base-unit-doors');
    const i = Math.round(one.turn / 90) % 2 ? 1 : 0;
    const beside = [1, -1].map((s) => {
      const center = [...one.center] as Point;
      center[i] += s * (0.8 / 2 + 0.6 / 2 + 0.05);
      const near = { ...get('base-unit-drawers'), center, turn: one.turn };
      return { near, q: snapped(near, near, [one, near], v) };
    }).filter(({ near }) => !problems(near, [one, near], v).length);
    expect(beside.length).toBeGreaterThan(0);
    for (const { q } of beside) expect(Math.abs(q.center[i] - one.center[i])).toBeCloseTo(0.702, 3);
    expect(one.size[2]).toBe(get('base-unit-drawers').size[2]);
  });
  it('wall units go in a row, level with the one beside them', () => {
    const one = placed('wall-unit-doors');
    const i = Math.round(one.turn / 90) % 2 ? 1 : 0;
    for (const [id, y] of [['open-wall-unit', 1.45], ['wall-unit-lift', 1.8]] as const) {
      const m = get(id);
      const rows = [1, -1].map((s) => {
        const center = [...one.center] as Point;
        center[i] += s * (0.4 + m.size[0] / 2 + 0.04);
        const near = { ...m, center, turn: one.turn, y: y + 0.03 };
        return { near, q: inRow(near, near, [one, near], v) };
      }).filter(({ near }) => !problems(near, [one, near], v).length);
      expect(rows.length, id).toBeGreaterThan(0);
      for (const { q } of rows) {
        expect(q.y, id).toBeCloseTo(y);
        expect(Math.abs(q.center[i] - one.center[i]), id).toBeCloseTo(0.4 + m.size[0] / 2 + 0.002, 3);
      }
      // Moved from above, it goes against its neighbour and keeps its height
      for (const { near } of rows) expect(inRow(near, near, [one, near], v, true).y, id).toBe(near.y);
    }
  });
  it('something can be left on a worktop, and it goes up with it', () => {
    const unit = placed('base-unit-drawers');
    expect(lids([unit], v).map((l) => l.height)).toContain(0.89);
    const toaster = { ...unit, id: 't', type: 'toaster', design: undefined, size: [0.3, 0.2, 0.2], y: 0.89 } as unknown as Furniture;
    const { movedOnes, problems: wrong } = resize(unit, [0.6, 0.6, 0.94], [unit, toaster], v);
    expect(wrong).toEqual([]);
    expect(movedOnes.find((q) => q.id === 't')!.y).toBeCloseTo(0.94);
  });
  it('nothing is left on a basin or its tap, whichever way it faces', () => {
    const cup = (center: Point, y: number) => ({ id: 'cup', type: 'cup', room: room.id, center, turn: 0, size: [0.06, 0.06, 0.1], y }) as unknown as Furniture;
    const withBasin = pieces.filter((p) => /vanity|^inset-sink$|^wall-basin$/.test(p.type) || p.design === 'sink');
    expect(pieces.filter((p) => basinsOf(p).rects.length)).toEqual(withBasin);
    for (const p of withBasin) for (const turn of [0, 90, 180, 270]) for (const mirror of [false, true]) {
      const unit = { ...p, turn, mirror, center: placed(p.id).center };
      const top = (unit.y ?? 0) + unit.size[2];
      const message = p.type === 'kitchen-base' || p.type === 'inset-sink' ? 'it would be on top of the sink' : 'it would be on top of the washbasin';
      // Without the walls: only what one does to the other
      const between = (q: Furniture, m: Furniture) => problems(q, [q, m], v).filter((x) => /on top of|bumps/.test(x));
      const { rects } = basinsOf(unit);
      for (const basin of outlines({ ...unit, footprint: rects })) {
        const c = cup([(basin[0][0] + basin[2][0]) / 2, (basin[0][1] + basin[2][1]) / 2], top);
        expect(between(c, unit), p.id).toEqual([message]);
        expect(between(unit, c), p.id).toEqual([message]);
        expect(between({ ...c, y: top + 0.6 }, unit), p.id).toEqual([]);
      }
      // Beside the basin, where there is room
      if (rects[0][0] > 0.075) {
        const [corner] = outlines({ ...unit, footprint: [[0, 0.1, rects[0][0], 0.2]] });
        expect(between(cup([(corner[0][0] + corner[2][0]) / 2, (corner[0][1] + corner[2][1]) / 2], top), unit), p.id).toEqual([]);
      }
    }
  });
  it('what is brought from the catalogue goes beside the sink, not on it', () => {
    const unit = placed('sink-unit');
    const toaster = { ...unit, id: 't', type: 'toaster', design: undefined, againstWall: undefined, size: [0.1, 0.25, 0.2], y: 0.9 } as unknown as Furniture;
    const q = findSpot(toaster, room.id, unit.center, [unit], v)!;
    expect(q.y).toBeCloseTo(0.89);
    expect(problems(q, [unit, q], v)).toEqual([]);
  });
  it('what is above the top is what a basin keeps free', () => {
    for (const p of pieces.filter((q) => basinsOf(q).rects.length)) for (const which of [0, 1] as const) {
      const m = sized(p, which);
      const [w, d, h] = m.size;
      const q = new Piece(w, d);
      FURNITURE[p.type](q, m, h);
      q.g.updateMatrixWorld(true);
      const { rects, tall } = basinsOf(m);
      q.g.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const b = new THREE.Box3().setFromObject(o, true);
        if (b.max.y < h + 0.004) return;
        expect(b.max.y - h, p.id).toBeLessThan(tall + 0.005);
        expect(rects.some(([x0, z0, x1, z1]) => b.min.x > x0 - 0.01 && b.max.x < x1 + 0.01 && b.min.z > z0 - 0.01 && b.max.z < z1 + 0.01), `${p.id} ${JSON.stringify(b)}`).toBe(true);
      });
    }
  });
  it('one door can be hung on the other side, a pair cannot', () => {
    expect(isSided(get('larder-unit'))).toBe(true);
    expect(isSided(get('base-unit-doors'))).toBe(false);
    expect(isSided({ ...get('base-unit-doors'), size: [0.6, 0.6, 0.89] })).toBe(true);
    for (const id of ['blind-corner-unit', 'small-vanity', 'broom-cupboard']) expect(isSided(get(id)), id).toBe(true);
    // What says it has sides has an odd one out
    for (const p of pieces) if (isSided(p)) expect(leavesIn(drawn(p)).some((o) => /left|right/.test(leafOf(o)!.move)), p.id).toBe(true);
  });
  it('a lit mirror is one more lamp', () => {
    expect(pieces.filter(isLamp).map((p) => p.type)).toEqual(['bathroom-mirror', 'bathroom-mirror', 'bathroom-mirror']);
  });
});
