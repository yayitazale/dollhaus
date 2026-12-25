import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { driving, problems } from '../src/fitting';
import { furnish } from '../src/furniture';
import { measuresOf, resize } from '../src/resize';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Layout, Point } from '../src/types';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Climate').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const drawn = (m: Furniture) => furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture.children[0];

describe('climate', () => {
  it('they fill their size, from the smallest to the largest', () => {
    expect(pieces).toHaveLength(13);
    for (const p of pieces) for (const which of [0, 1]) {
      const limits = measuresOf(p)?.limits ?? [null, null, null];
      const size = p.size.map((n, i) => limits[i]?.[which] ?? n) as Furniture['size'];
      if (measuresOf(p)?.round) size[1] = size[0];
      const box = new THREE.Box3().setFromObject(drawn({ ...p, size }), true);
      const real = box.getSize(new THREE.Vector3());
      expect(box.min.y - (p.y ?? 0), p.id).toBeGreaterThan(-0.003);
      for (const [a, b] of [[real.x, size[0]], [real.y, size[2]], [real.z, size[1]]]) expect(Math.abs(a - b), `${p.id} ${size}`).toBeLessThan(0.015);
    }
  });
  it('each one finds its place', () => {
    for (const p of pieces) {
      const q = findSpot(p, room.id, [3, 6], [], v)!;
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [q], v), p.id).toEqual([]);
      expect(driving(p), p.id).toBe(({ 'ceiling-fan': 'ceiling', 'table-fan': 'on', 'split-ac': 'wall', 'flat-split-ac': 'wall', 'wall-outdoor-unit': 'wall' } as Record<string, string>)[p.id] ?? 'floor');
    }
  });
  it('the ceiling fan touches the ceiling, also when it comes further down', () => {
    const fan = findSpot(pieces.find((p) => p.id === 'ceiling-fan')!, room.id, [3, 6], [], v)!;
    expect(fan.y! + fan.size[2]).toBeCloseTo(room.ceiling);
    const { movedOnes, problems: why } = resize(fan, [1.4, 1.4, 0.5], [fan], v);
    expect(why).toEqual([]);
    expect(movedOnes[0].y! + 0.5).toBeCloseTo(room.ceiling);
  });
  it('the radiator can have its controls on the other side', () => {
    expect(pieces.filter(isSided).map((p) => p.id)).toEqual(['outdoor-unit', 'wall-outdoor-unit', 'twin-outdoor-unit', 'electric-radiator']);
  });
});
