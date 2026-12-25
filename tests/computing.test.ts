import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { COMPUTERS, MONITORS } from '../src/computing';
import { driving, problems } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE } from '../src/furniture';
import { inside } from '../src/geometry';
import { isSided } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { findSpot, wallFaces } from '../src/wall';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => p.category === 'Computers and security').map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const piece = (id: string) => pieces.find((p) => p.id === id)!;
const desk = findSpot({ ...catalog.furniture.find((p) => p.id === 'plain-desk')!, room: room.id, center: [0, 0], turn: 0 } as unknown as Furniture, room.id, [3, 3], [], v)!;

describe('computers and security', () => {
  it('every design is in the catalogue', () => {
    expect(pieces).toHaveLength(16);
    for (const [type, all] of [['computer', COMPUTERS], ['monitor', MONITORS]] as const) expect(pieces.filter((p) => p.type === type).map((p) => p.design).sort(), type).toEqual(Object.keys(all).sort());
  });
  it('they fill their size', () => {
    for (const p of pieces) {
      const [w, d, h] = p.size;
      const q = new Piece(w, d);
      FURNITURE[p.type](q, p, h);
      const box = new THREE.Box3().setFromObject(q.g);
      const size = box.getSize(new THREE.Vector3());
      expect(box.min.y, p.id).toBeGreaterThan(-0.005);
      for (const [drawn, asked] of [[size.x, w], [size.y, h], [size.z, d]]) expect(Math.abs(drawn - asked), p.id).toBeLessThan(0.025);
    }
  });
  it('each one goes to its place: a desk, the floor, a wall or the ceiling', () => {
    for (const p of pieces) {
      const q = findSpot(p, room.id, desk.center, [desk], v)!;
      expect(q, p.id).toBeTruthy();
      expect(problems(q, [desk, q], v), p.id).toEqual([]);
      expect(driving(q), p.id).toBe(/^ceiling-/.test(p.type) ? 'ceiling' : /^(wall-|network-rack)/.test(p.type) ? 'wall' : 'on');
      if (/^ceiling-/.test(p.type)) expect(q.y! + q.size[2], p.id).toBeCloseTo(room.ceiling);
      if (p.y === 0.74) expect(q.y, p.id).toBeCloseTo(desk.size[2]);
    }
  });
  it('a keyboard goes in front of a monitor, and its mouse on either side', () => {
    const y = desk.size[2];
    const all = [desk, { ...piece('monitor'), center: desk.center, turn: desk.turn, y }];
    const keys = findSpot(piece('keyboard-mouse'), room.id, desk.center, all, v)!;
    expect(keys.y).toBeCloseTo(y);
    expect(isSided(keys)).toBe(true);
  });
  it('a camera goes on the wall of a terrace, and only in front of it', () => {
    const [terrace] = v.terraces;
    const camera = findSpot(piece('wall-camera'), terrace.id, terrace.polygon[0], [], v)!;
    expect(camera.room).toBe(terrace.id);
    expect(problems(camera, [camera], v)).toEqual([]);
    const faces = wallFaces(v).filter((c) => c.finish === terrace.id);
    expect(faces.length).toBeGreaterThan(0);
    for (const c of faces) for (const u of [c.u0 + 0.01, c.u1 - 0.01]) {
      const s = c.pos + c.normal * 0.02;
      expect(inside(c.axis === 'x' ? [u, s] : [s, u], terrace.polygon)).toBe(true);
    }
  });
});
