import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { COOKERS, HOBS, REFRIGERATORS, canIntegrate } from '../src/appliances';
import { finishOf } from '../src/finish';
import { driving, problems, withLoad } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE, furnish } from '../src/furniture';
import { measuresOf, resize } from '../src/resize';
import { isSided, swapped } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Layout, Point } from '../src/types';
import { sanitize } from '../src/variant';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Appliances').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const placed = (id: string) => findSpot(pieces.find((p) => p.id === id)!, room.id, [3, 3], [], v)!;

describe('appliances', () => {
  it('every design is in the catalogue, and only changes colour', () => {
    for (const [type, all] of [['refrigerator', REFRIGERATORS], ['cooker', COOKERS], ['hob', HOBS]] as const) expect(pieces.filter((p) => p.type === type).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
    for (const p of pieces) expect(finishOf(p), p.id).toBe(p.type === 'oven' || p.type === 'kitchen-wall' ? 'item' : null);
  });
  it('they fill their size, from the smallest to the largest', () => {
    for (const p of pieces)
      for (const which of [0, 1]) {
        const limits = measuresOf(p)?.limits ?? [null, null, null];
        const [w, d, h] = p.size.map((n, i) => limits[i]?.[which] ?? n);
        const q = new Piece(w, d);
        FURNITURE[p.type](q, { ...p, size: [w, d, h] }, h);
        const box = new THREE.Box3().setFromObject(q.g);
        const size = box.getSize(new THREE.Vector3());
        expect(box.min.y, p.id).toBeGreaterThan(-0.005);
        for (const [drawn, asked] of [[size.x, w], [size.y, h], [size.z, d]]) expect(Math.abs(drawn - asked), `${p.id} ${w} x ${d} x ${h}`).toBeLessThan(0.02);
      }
  });
  it('each one goes to its place: the floor, the wall or the ceiling', () => {
    for (const p of pieces) {
      const oven = placed('built-in-oven');
      const under = p.type === 'hob' ? [oven] : [];
      const q = findSpot(p, room.id, p.type === 'hob' ? oven.center : [3, 3], under, v)!;
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [...under, q], v), p.id).toEqual([]);
      expect(driving(q), p.id).toBe(p.type === 'hob' ? 'on' : p.type === 'wall-hood' || p.type === 'boiler' || p.type === 'kitchen-wall' ? 'wall' : p.type === 'island-hood' ? 'ceiling' : 'floor');
    }
  });
  it('a hood goes over a cooker, and the one for an island keeps its top on the ceiling', () => {
    const cooker = placed('wide-cooker');
    const hood = { ...placed('chimney-hood'), center: cooker.center, turn: cooker.turn };
    expect(problems(hood, [cooker, hood], v)).toEqual([]);
    const island = placed('island-hood');
    expect(island.y! + island.size[2]).toBeCloseTo(room.ceiling);
    const [longer] = resize(island, [0.9, 0.6, 1.1], [island], v).movedOnes;
    expect(longer.y! + longer.size[2]).toBeCloseTo(room.ceiling);
  });
  it('the doors of a fridge can open to the other side', () => {
    expect(pieces.filter(isSided).every((p) => p.type === 'refrigerator')).toBe(true);
    expect(pieces.filter(isSided)).toHaveLength(5);
    const q = placed('retro-fridge');
    const { movedOnes, problems: wrong } = swapped(q, [q], v);
    expect(wrong).toEqual([]);
    expect(movedOnes[0]).toMatchObject({ mirror: true, center: q.center });
  });
  it('a hob rests on the unit of the oven and goes with it', () => {
    const oven = placed('built-in-oven');
    const hob = findSpot(pieces.find((p) => p.id === 'glass-hob')!, room.id, oven.center, [oven], v)!;
    expect(hob.y).toBeCloseTo(oven.size[2]);
    expect(withLoad(oven, [oven, hob])).toHaveLength(2);
  });
  it('some can go behind the fronts of a kitchen, with the same size and other materials', () => {
    const able = pieces.filter(canIntegrate);
    expect(able.map((p) => p.id).sort()).toEqual(['combi-fridge', 'dishwasher', 'low-fridge']);
    for (const p of able) {
      const m = { ...p, integrated: true };
      expect(finishOf(m)).toBe('item');
      const { furniture } = furnish({ furniture: [m] } as unknown as Layout, () => 0);
      const size = new THREE.Box3().setFromObject(furniture).getSize(new THREE.Vector3());
      for (const [drawn, asked] of [[size.x, p.size[0]], [size.y, p.size[2]], [size.z, p.size[1]]]) expect(Math.abs(drawn - asked), p.id).toBeLessThan(0.02);
    }
  });
  it('what is built in is kept when a design is saved', () => {
    const at = (id: string, from: string) => ({ id, from, room: room.id, center: [3, 3], turn: 0 });
    const saved = sanitize({ id: 'x', name: 'x', style: 'current', rooms: {}, added: [at('n-1', 'dishwasher'), at('n-2', 'wine-fridge')], furniture: { 'n-1': { integrated: true, color: '#aabbcc', top: '#112233', finish: 'oak-veneer' }, 'n-2': { integrated: true, finish: 'oak-veneer' } } }, home, SPACES.home.layout)!;
    expect(saved.furniture['n-1']).toMatchObject({ integrated: true, color: '#aabbcc', top: '#112233', finish: 'oak-veneer' });
    expect(saved.furniture['n-2']).toEqual({});
  });
  it('what stands on a low one goes with it', () => {
    const low = placed('low-fridge');
    const lamp = { ...catalog.furniture.find((p) => p.id === 'globe-table-lamp')!, room: room.id, center: low.center, turn: 0, y: low.size[2] } as unknown as Furniture;
    expect(problems(lamp, [low, lamp], v)).toEqual([]);
    expect(withLoad(low, [low, lamp])).toHaveLength(2);
  });
});
