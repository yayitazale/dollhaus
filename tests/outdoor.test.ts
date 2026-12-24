import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { COTS } from '../src/children';
import { finishOf } from '../src/finish';
import { driving, problems, withLoad } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE } from '../src/furniture';
import { LOUNGERS } from '../src/outdoor';
import { measuresOf } from '../src/resize';
import { isSided, swapped } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const terrace = v.terraces[0].id;
const pieces = catalog.furniture.filter((p) => p.category === 'Terrace' || p.category === 'Children').map((p) => ({ ...p, room: 'living-room', center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const piece = (id: string, x: Partial<Furniture> = {}) => ({ ...pieces.find((p) => p.id === id)!, ...x }) as Furniture;

describe('terrace and children', () => {
  it('every design is in the catalogue', () => {
    expect(pieces).toHaveLength(14);
    for (const [type, all] of [['lounger', LOUNGERS], ['cot', COTS]] as const) expect(pieces.filter((p) => p.type === type).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
  });
  it('they fill their size, from the smallest to the largest', () => {
    for (const p of pieces) {
      const { limits, round } = measuresOf(p) ?? { limits: [null, null, null], round: false };
      for (const which of [0, 1]) {
        const [w, deep, h] = p.size.map((n, i) => limits[i]?.[which] ?? n);
        const d = round ? w : deep;
        const q = new Piece(w, d);
        FURNITURE[p.type](q, { ...p, size: [w, d, h] }, h);
        const box = new THREE.Box3().setFromObject(q.g);
        const size = box.getSize(new THREE.Vector3());
        expect(box.min.y, p.id).toBeGreaterThan(-0.02);
        for (const [drawn, asked] of [[size.x, w], [size.y, h], [size.z, d]]) {
          expect(drawn, `${p.id} ${w} x ${d} x ${h}`).toBeLessThan(asked + 0.03);
          expect(drawn, `${p.id} ${w} x ${d} x ${h}`).toBeGreaterThan(asked - 0.04);
        }
      }
    }
  });
  it('there is a place for each one, on the terrace too', () => {
    for (const p of pieces)
      for (const room of ['living-room', terrace]) {
        const q = findSpot(p, room, [3, 3], [], v)!;
        expect(q, `${p.id} ${room}`).toBeTruthy();
        expect(problems(q, [q], v), `${p.id} ${room}`).toEqual([]);
        expect(driving(q), p.id).toBe('floor');
      }
  });
  it('a folding chair goes a little under an outdoor table, but not through its legs', () => {
    const t = v.terraces[0].polygon;
    const middle: Point = [(t[0][0] + t[2][0]) / 2, t[0][1] + 0.7];
    const table = piece('outdoor-table', { room: terrace, center: middle });
    const chair = (x: number) => piece('folding-chair', { room: terrace, center: [x, middle[1] + 0.45 + 0.12], turn: 180 });
    expect(problems(chair(middle[0]), [table, chair(middle[0])], v)).toEqual([]);
    expect(problems(chair(middle[0] + 0.85), [table, chair(middle[0] + 0.85)], v)).not.toEqual([]);
  });
  it('those that are not symmetrical can be chosen for the other side', () => {
    expect(pieces.filter(isSided).map((p) => p.id).sort()).toEqual(['bar-cot', 'bedside-cot', 'play-cupboard']);
    const q = findSpot(piece('play-cupboard'), 'living-room', [3, 3], [], v)!;
    const { movedOnes, problems: wrong } = swapped(q, [q], v);
    expect(wrong).toEqual([]);
    expect(movedOnes[0]).toMatchObject({ mirror: true, center: q.center });
  });
  it('painted steel only changes colour, and fabric and wood take a material', () => {
    const finish = (id: string) => finishOf(piece(id));
    expect([finish('bistro-table'), finish('stacking-chair'), finish('play-cupboard')]).toEqual([null, null, null]);
    expect([finish('outdoor-table'), finish('folding-chair'), finish('bar-cot'), finish('toy-chest'), finish('changing-unit')]).toEqual(['item', 'item', 'item', 'item', 'item']);
    expect([finish('outdoor-armchair'), finish('wheeled-lounger'), finish('canvas-lounger')]).toEqual(['upholstery', 'upholstery', 'upholstery']);
  });
  it('what stands on a table goes with it', () => {
    const table = piece('outdoor-low-table');
    const lamp = { ...catalog.furniture.find((p) => p.id === 'globe-table-lamp')!, room: table.room, center: [0, 0], turn: 0, y: table.size[2] } as unknown as Furniture;
    expect(withLoad(table, [table, lamp])).toHaveLength(2);
  });
});
