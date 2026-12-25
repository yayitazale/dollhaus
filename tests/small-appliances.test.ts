import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { canIntegrate } from '../src/appliances';
import { driving, problems } from '../src/fitting';
import { furnish } from '../src/furniture';
import { leafOf, leavesIn, setLeaf } from '../src/leaves';
import { measuresOf } from '../src/resize';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Layout, Point } from '../src/types';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Small appliances').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const piece = (id: string) => pieces.find((p) => p.id === id)!;
const drawn = (m: Furniture) => furnish({ furniture: [{ ...m, y: 0 }] } as unknown as Layout, () => 0).furniture.children[0];
const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true);
const builtIn = { ...piece('microwave'), integrated: true, size: [0.6, 0.4, 0.72], y: 1.4 } as Furniture;

describe('small appliances', () => {
  it('they fill their size, from the smallest to the largest', () => {
    expect(pieces).toHaveLength(11);
    for (const p of [...pieces, builtIn]) for (const which of [0, 1]) {
      const limits = measuresOf(p)?.limits ?? [null, null, null];
      const size = p.size.map((n, i) => limits[i]?.[which] ?? n) as Furniture['size'];
      const box = boxOf(drawn({ ...p, size }));
      const real = box.getSize(new THREE.Vector3());
      expect(box.min.y, p.id).toBeGreaterThan(-0.003);
      for (const [a, b] of [[real.x, size[0]], [real.y, size[2]], [real.z, size[1]]]) expect(Math.abs(a - b), `${p.id} ${size}`).toBeLessThan(0.012);
    }
  });
  it('they are left on a table, and on the floor only if there is none', () => {
    const table = { id: 'table', name: 'Table', type: 'table', room: room.id, center: [3, 6.5], turn: 0, size: [1.4, 0.8, 0.75], color: '#ffffff' } as unknown as Furniture;
    for (const p of pieces) {
      expect(driving(p), p.id).toBe('on');
      const q = findSpot(p, room.id, [3, 6], [table], v)!;
      expect(q.y, p.id).toBeCloseTo(0.75);
      expect(problems(q, [table, q], v), p.id).toEqual([]);
    }
  });
  it('a built-in microwave hangs from the wall in its cupboard', () => {
    expect(pieces.filter(canIntegrate).map((p) => p.id)).toEqual(['microwave']);
    expect(driving(builtIn)).toBe('wall');
    const q = findSpot(builtIn, room.id, [3, 6], [], v)!;
    expect(q.y).toBe(1.4);
    expect(problems(q, [q], v)).toEqual([]);
  });
  it('doors and the basket open towards the front and shut as they were', () => {
    const fronts: Record<string, number> = { microwave: 1, 'mini-oven': 1, 'air-fryer': 1 };
    for (const [p, n] of [...pieces.map((q) => [q, fronts[q.id] ?? 0] as const), [builtIn, 2] as const]) {
      const g = drawn(p);
      expect(leavesIn(g), p.id).toHaveLength(n);
      const closed = boxOf(g);
      for (const o of leavesIn(g)) {
        const before = boxOf(o).max.z;
        setLeaf(o, leafOf(o)!.full);
        expect(boxOf(o).max.z, p.id).toBeGreaterThan(before + 0.12);
        setLeaf(o, 0);
      }
      expect(boxOf(g).equals(closed), p.id).toBe(true);
    }
  });
  it('those that are not the same on both sides can be swapped', () => {
    expect(pieces.filter(isSided).map((p) => p.id).sort()).toEqual(['espresso-machine', 'microwave', 'mini-oven', 'stand-mixer', 'toaster']);
  });
});
