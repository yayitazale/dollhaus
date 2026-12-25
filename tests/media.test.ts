import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { driving, problems, withLoad } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE } from '../src/furniture';
import { CONSOLES, SPEAKERS, TELEVISIONS, diagonal, inchesOf, screenSize } from '../src/media';
import { measuresOf, resize } from '../src/resize';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { findSpot } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Television, sound and games').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const piece = (id: string) => pieces.find((p) => p.id === id)!;
const unit = findSpot({ ...catalog.furniture.find((p) => p.id === 'legged-tv-unit')!, room: room.id, center: [0, 0], turn: 0 } as unknown as Furniture, room.id, [3, 3], [], v)!;

describe('television, sound and games', () => {
  it('every design is in the catalogue', () => {
    expect(pieces).toHaveLength(16);
    for (const [type, all] of [['television', TELEVISIONS], ['speaker', SPEAKERS], ['console', CONSOLES]] as const) expect(pieces.filter((p) => p.type === type).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
    expect(pieces.filter(isSided).map((p) => p.id)).toEqual(['turntable']);
  });
  it('they fill their size, whatever the inches', () => {
    for (const p of pieces) for (const size of [p.size, ...(inchesOf(p) ?? []).map((n) => screenSize(p, n))]) {
      const [w, d, h] = size;
      const q = new Piece(w, d);
      FURNITURE[p.type](q, { ...p, size }, h);
      const box = new THREE.Box3().setFromObject(q.g);
      const drawn = box.getSize(new THREE.Vector3());
      expect(box.min.y, p.id).toBeGreaterThan(-0.005);
      for (const [a, b] of [[drawn.x, w], [drawn.y, h], [drawn.z, d]]) expect(Math.abs(a - b), `${p.id} ${size}`).toBeLessThan(0.025);
    }
  });
  it('each one goes to its place: a unit, the floor, a wall or the ceiling', () => {
    for (const p of pieces) {
      const q = findSpot(p, room.id, unit.center, [unit], v)!;
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [unit, q], v), p.id).toEqual([]);
      expect(driving(q), p.id).toBe(p.id === 'projection-screen' ? 'ceiling' : /^wall-/.test(p.id) ? 'wall' : /tripod|floor|subwoofer|standing-satellite/.test(p.id) ? 'floor' : 'on');
    }
    const tv = findSpot(piece('standing-television'), room.id, unit.center, [unit], v)!;
    expect(tv.y).toBeCloseTo(unit.size[2]);
    expect(withLoad(unit, [unit, tv])).toHaveLength(2);
  });
  it('a screen is chosen by its inches', () => {
    for (const p of pieces.filter(inchesOf)) {
      expect(measuresOf(p)!.inches).toEqual(inchesOf(p));
      expect(inchesOf(p)).toContain(diagonal(p));
      expect(screenSize(p, diagonal(p)).map((n) => n.toFixed(2))).toEqual(p.size.map((n) => n.toFixed(2)));
      for (const n of inchesOf(p)!) expect(diagonal({ ...p, size: screenSize(p, n) }), p.id).toBe(n);
    }
  });
  it('another size keeps the middle of a television on the wall, and the roller of a screen on the ceiling', () => {
    const tv = findSpot(piece('wall-television'), room.id, [3, 3], [], v)!;
    const [more] = resize(tv, screenSize(tv, 65), [tv], v).movedOnes;
    expect(more.y! + more.size[2] / 2).toBeCloseTo(tv.y! + tv.size[2] / 2);
    const screen = findSpot(piece('projection-screen'), room.id, [3, 3], [], v)!;
    const [less] = resize(screen, screenSize(screen, 80), [screen], v).movedOnes;
    expect(less.y! + less.size[2]).toBeCloseTo(room.ceiling);
  });
});
