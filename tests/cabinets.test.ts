import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { BOOKCASES, DRESSERS, GLASS_CABINETS, SIDEBOARDS, TV_UNITS, WARDROBES } from '../src/cabinets';
import { finishOf } from '../src/finish';
import { driving, problems } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE } from '../src/furniture';
import { tryOut } from '../src/move';
import { measuresOf, resize } from '../src/resize';
import { isSided, swapped } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { findSpot } from '../src/wall';
import * as THREE from 'three';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const piece = (id: string, x: Partial<Furniture> = {}) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: room.id, center: [0, 0] as Point, turn: 0, ...x }) as unknown as Furniture;
const NEW = ['dresser', 'sideboard', 'glass-cabinet', 'wall-glass-cabinet', 'bookcase', 'tv-unit', 'wall-tv-unit', 'wall-coat-rack', 'coat-stand', 'wardrobe'];
const pieces = catalog.furniture.filter((p) => NEW.includes(p.type) && (p.design || !['dresser', 'bookcase'].includes(p.type))).map((p) => piece(p.id));

describe('storage', () => {
  it('every design is in the catalogue, and takes wood and lacquer', () => {
    expect(pieces).toHaveLength(24);
    for (const [type, all] of [['dresser', DRESSERS], ['sideboard', SIDEBOARDS], ['bookcase', BOOKCASES], ['wardrobe', WARDROBES]] as const)
      expect(pieces.filter((p) => p.type === type).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
    for (const [type, all] of [['glass-cabinet', GLASS_CABINETS], ['tv-unit', TV_UNITS]] as const)
      expect(pieces.filter((p) => p.type === type).map((p) => p.design as string).concat('wall').sort(), type).toEqual(Object.keys(all).sort());
    for (const p of pieces) expect(finishOf(p), p.id).toBe('item');
  });
  it('they fill their size, from the smallest to the largest', () => {
    for (const p of pieces) {
      const limits = measuresOf(p)?.limits ?? [null, null, null];
      for (const which of [0, 1]) {
        const [w, d, h] = p.size.map((n, i) => limits[i]?.[which] ?? n);
        const q = new Piece(w, d);
        FURNITURE[p.type](q, { ...p, size: [w, d, h] }, h);
        const size = new THREE.Box3().setFromObject(q.g).getSize(new THREE.Vector3());
        for (const [drawn, asked] of [[size.x, w], [size.y, h], [size.z, d]]) {
          expect(drawn, `${p.id} ${w} x ${d} x ${h}`).toBeLessThan(asked + 0.035);
          if (p.type !== 'coat-stand') expect(drawn, `${p.id} ${w} x ${d} x ${h}`).toBeGreaterThan(asked - 0.03);
        }
      }
    }
  });
  it('they are put against a wall, and those for the wall are hung', () => {
    for (const p of pieces) {
      const q = findSpot(p, room.id, [3, 3], [], v)!;
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [q], v), p.id).toEqual([]);
      expect(driving(q), p.id).toBe(p.type.startsWith('wall-') ? 'wall' : 'floor');
    }
  });
  it('those that are not symmetrical can be chosen for the other side', () => {
    expect(pieces.filter(isSided).map((p) => p.id).sort()).toEqual(['legged-tv-unit', 'one-door-wardrobe', 'sliding-sideboard', 'three-door-wardrobe', 'wardrobe-column-door']);
    const q = findSpot(piece('one-door-wardrobe'), room.id, [3, 3], [], v)!;
    const { movedOnes, problems: wrong } = swapped(q, [q], v);
    expect(wrong).toEqual([]);
    expect(movedOnes[0]).toMatchObject({ mirror: true, center: q.center });
  });
  it('what stands on them moves with them and goes up when they are made taller', () => {
    const unit = findSpot(piece('wall-tv-unit'), room.id, [3, 3], [], v)!;
    const lamp = { ...piece('globe-table-lamp'), center: unit.center, y: unit.y! + unit.size[2] };
    const all = [unit, lamp];
    expect(tryOut(unit, { ...unit, y: unit.y! + 0.1 }, all, v).movedOnes.find((m) => m.id === lamp.id)!.y).toBeCloseTo(lamp.y + 0.1);
    const taller = resize(unit, [unit.size[0], unit.size[1], unit.size[2] + 0.1], all, v).movedOnes;
    expect(taller.find((m) => m.id === lamp.id)!.y).toBeCloseTo(lamp.y + 0.1);
  });
});
