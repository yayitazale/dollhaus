import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { fixedHeights } from '../src/fitting';
import { equip } from '../src/fixtures';
import { furnish } from '../src/furniture';
import { LEAF, leafOf, leavesIn, setLeaf } from '../src/leaves';
import { mergeMeshes } from '../src/merge';
import { freeOpening, obstaclesFor, sweptBy } from '../src/room-to-open';
import { SPACES } from '../src/spaces';
import type { Fixture, Furniture, Home, Layout, Point } from '../src/types';

const empty = { ...SPACES.home.data, walls: [], fixtures: [] } as Home;
const fixed = (type: string, w: number, d: number, more = {}, rect = [0, 0, w, d], front = 'S') => ({ id: type, type, room: 'kitchen', rect, front, ...more }) as unknown as Fixture;
const KITCHEN: [Fixture, number][] = [
  [fixed('base-units', 3.6, 0.6, { modules: ['robot', 'washer', 'oven', 'drawers', 'plain', 'dishwasher'] }), 9],
  [fixed('base-units', 0.9, 0.6, { modules: ['plain'] }), 2],
  [fixed('wall-units', 1.8, 0.35, { modules: 3, microwave: true }), 4],
  [fixed('fridge', 0.66, 0.66), 3],
  [fixed('fridge', 0.66, 0.7, { item: 0.6, end: 2.3 }), 3],
  [fixed('built-in-fridge', 0.6, 0.6), 3],
  [fixed('pantry-cupboard', 0.9, 0.4), 4],
  [fixed('pantry', 0.9, 0.6), 8],
  [fixed('oven-tower', 0.95, 0.6), 7],
  [fixed('washer', 0.6, 0.6), 1],
];
const APPLIANCES: Record<string, number> = { combi: 2, american: 2, retro: 1, low: 1, wine: 1, dishwasher: 1, single: 2, wide: 1, island: 3 };
const piece = (p: (typeof catalog.furniture)[number], more = {}) => ({ ...p, id: p.id, room: 'kitchen', center: [2, 2] as Point, turn: 0, ...more }) as unknown as Furniture;
const drawn = (m: Furniture) => furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture.children[0];
const boxOf = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g, true);

describe('fronts that open', () => {
  it('every kitchen unit and large appliance has its doors and drawers', () => {
    for (const [e, n] of KITCHEN) expect(leavesIn(equip([e])), e.type).toHaveLength(n);
    for (const p of catalog.furniture) {
      const n = APPLIANCES[p.design ?? p.type];
      if (/^(refrigerator|dishwasher|cooker|bar)$/.test(p.type) && n) expect(leavesIn(drawn(piece(p))), p.id).toHaveLength(n);
    }
  });
  it('closed they fit in their place, open they come out to the front and shut again as they were', () => {
    for (const [e] of KITCHEN) {
      const g = equip([e]);
      const closed = boxOf(g);
      const [, , w, d] = e.rect;
      expect(closed.max.z, e.type).toBeLessThan(d + 0.045);
      expect(closed.min.x, e.type).toBeGreaterThan(-0.01);
      expect(closed.max.x, e.type).toBeLessThan(w + 0.01);
      for (const o of leavesIn(g)) {
        setLeaf(o, leafOf(o)!.full);
        const open = boxOf(o);
        expect(open.max.z, e.type).toBeGreaterThan(leafOf(o)!.rest + 0.1);
        // Within its own width: it does not go into the next unit
        expect(open.min.x, e.type).toBeGreaterThan(-0.05);
        expect(open.max.x, e.type).toBeLessThan(w + 0.05);
        setLeaf(o, 0);
      }
      expect(boxOf(g).equals(closed), e.type).toBe(true);
    }
  });
  it('merging leaves each front on its own', () => {
    const g = equip([KITCHEN[0][0]]).children[0];
    const n = leavesIn(g).length;
    mergeMeshes(g);
    leavesIn(g).forEach(mergeMeshes);
    expect(leavesIn(g)).toHaveLength(n);
    expect(leavesIn(g).every((o) => o.name === LEAF && o.children.length > 0)).toBe(true);
  });
  it('what is in front stops them, whichever way they look', () => {
    for (const [front, wall] of [['S', [-1, 0.95, 2, 1.05]], ['N', [-1, -0.45, 2, -0.35]], ['E', [0.95, -1, 1.05, 2]], ['W', [-0.45, -1, -0.35, 2]]] as const) {
      const e = fixed('base-units', 0.6, 0.6, { modules: ['dishwasher'] }, [0, 0, 0.6, 0.6], front);
      const g = equip([e]);
      const [o] = leavesIn(g);
      const v = { ...empty, fixtures: [e] } as Home;
      expect(freeOpening(o, obstaclesFor(e.id, v, null)), front).toBeCloseTo(Math.PI / 2);
      const walled = { ...v, walls: [{ id: 'w', type: 'partition', rect: wall }] } as unknown as Home;
      const free = freeOpening(o, obstaclesFor(e.id, walled, null));
      expect(free, front).toBeGreaterThan(0.2);
      expect(free, front).toBeLessThan(0.7);
    }
  });
  it('what is higher or lower is not in the way, and another open front is', () => {
    const e = fixed('base-units', 0.6, 0.6, { modules: ['drawers'] });
    const [o] = leavesIn(equip([e]));
    const chest = piece(catalog.furniture[0], { type: 'dresser', center: [0.3, 1], size: [0.6, 0.6, 0.8], y: 0 });
    const v = { ...empty, fixtures: [e] } as Home;
    const free = (y: number) => freeOpening(o, obstaclesFor(e.id, v, { furniture: [{ ...chest, y }] } as Layout));
    expect(free(0)).toBeLessThan(leafOf(o)!.full / 2);
    expect(free(1)).toBe(leafOf(o)!.full);
    const facing = fixed('base-units', 0.6, 0.6, { modules: ['dishwasher'] }, [0, 1.3, 0.6, 1.9], 'N');
    const [flap] = leavesIn(equip([facing]));
    const alone = freeOpening(o, obstaclesFor(e.id, { ...v, fixtures: [e, facing] }, null));
    const both = freeOpening(o, [...obstaclesFor(e.id, v, null), sweptBy(flap, Math.PI / 2)]);
    expect(alone).toBe(leafOf(o)!.full);
    expect(both).toBeLessThan(alone);
    expect(fixedHeights(e)[0]).toBe(0);
  });
  it('a mirrored fridge opens to the other side', () => {
    const p = catalog.furniture.find((q) => q.type === 'refrigerator' && q.design === 'combi')!;
    const where = (mirror: boolean) => {
      const [o] = leavesIn(drawn(piece(p, { mirror })));
      const s = sweptBy(o, Math.PI / 2);
      return s.outline.reduce((t, q) => t + q[0], 0) / 4 - 2;
    };
    expect(where(false)).toBeLessThan(-0.2);
    expect(where(true)).toBeCloseTo(-where(false));
  });
});
