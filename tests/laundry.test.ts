import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { canIntegrate } from '../src/appliances';
import { driving, problems, withLoad } from '../src/fitting';
import { furnish } from '../src/furniture';
import { leafOf, leavesIn, setLeaf } from '../src/leaves';
import { measuresOf, resize } from '../src/resize';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Layout, Point } from '../src/types';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Laundry and cleaning').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const piece = (id: string) => pieces.find((p) => p.id === id)!;
const drawn = (m: Furniture) => furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture.children[0];
const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true);

describe('laundry and cleaning', () => {
  it('they fill their size, from the smallest to the largest', () => {
    expect(pieces).toHaveLength(9);
    for (const p of pieces) for (const which of [0, 1]) {
      const limits = measuresOf(p)?.limits ?? [null, null, null];
      const size = p.size.map((n, i) => limits[i]?.[which] ?? n) as Furniture['size'];
      for (const integrated of canIntegrate(p) ? [false, true] : [false]) {
        const box = boxOf(drawn({ ...p, size, integrated }));
        const real = box.getSize(new THREE.Vector3());
        expect(box.min.y, p.id).toBeGreaterThan(-0.005);
        for (const [a, b] of [[real.x, size[0]], [real.y, size[2]], [real.z, size[1]]]) expect(Math.abs(a - b), `${p.id} ${size}`).toBeLessThan(0.025);
      }
    }
  });
  it('each one goes on the floor, and a basket on a machine goes with it', () => {
    for (const p of pieces) {
      const q = findSpot(p, room.id, [3, 3], [], v)!;
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [q], v), p.id).toEqual([]);
      expect(driving(q), p.id).toBe('floor');
    }
    const machine = findSpot(piece('washing-machine'), room.id, [3, 3], [], v)!;
    const on = { ...piece('canvas-laundry-basket'), center: machine.center, turn: machine.turn, y: machine.size[2], size: [0.4, 0.3, 0.5] } as Furniture;
    expect(withLoad(machine, [machine, on])).toHaveLength(2);
    expect(resize(machine, [0.6, 0.6, 0.89], [machine, on], v).movedOnes.find((q) => q.id === on.id)!.y).toBeCloseTo(0.89);
  });
  it('the machines open, alone and built in, and shut as they were', () => {
    const doors = { 'washing-machine': 1, dryer: 1, 'laundry-tower': 2, 'top-loader': 1 };
    for (const p of pieces) for (const integrated of canIntegrate(p) ? [false, true] : [false]) {
      const g = drawn({ ...p, integrated });
      expect(leavesIn(g), p.id).toHaveLength(doors[p.id as keyof typeof doors] ?? 0);
      const closed = boxOf(g);
      for (const o of leavesIn(g)) {
        const before = boxOf(o);
        setLeaf(o, leafOf(o)!.full);
        const open = boxOf(o);
        // The lid goes up and the doors come out
        if (p.id === 'top-loader') expect(open.max.y).toBeGreaterThan(before.max.y + 0.3);
        else expect(open.max.z, p.id).toBeGreaterThan(before.max.z + 0.2);
        setLeaf(o, 0);
      }
      expect(boxOf(g).equals(closed), p.id).toBe(true);
    }
  });
  it('those that are not the same on both sides can be swapped', () => {
    expect(pieces.filter(isSided).map((p) => p.id).sort()).toEqual(['dryer', 'ironing-board', 'laundry-tower', 'washing-machine']);
  });
});
