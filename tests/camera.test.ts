import { describe, expect, it } from 'vitest';
import { zoomOut, boxesOf, SLACK, type Point3 } from '../src/camera';
import { SPACES } from '../src/spaces';
import { planRects, openingRect } from '../src/geometry';
import { setAside, obstacles, zoneAt } from '../src/walk';
import { body } from '../src/person';
import type { Furniture } from '../src/types';

describe.each(Object.values(SPACES))('third-person camera: $title', ({ data: v, layout: d }) => {
  const ceiling = (x: number, z: number) => v.rooms.find((e) => e.id === zoneAt([x, z], v)?.id)?.ceiling ?? Infinity;
  const boxes = boxesOf(v, d, []);
  it('the walk starts in the room next to the street', () => {
    const z = v.rooms.find((e) => e.id === v.entrance)!;
    const openings = v.walls.flatMap((m) => (m.openings ?? []).filter((h) => h.type === 'entrance' || h.type === 'gate').map((h) => openingRect(m, h)));
    const [x, y] = z.view.pos;
    expect(Math.min(...openings.map(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - y, 0, y - z1))))).toBeLessThan(0.6);
  });
  it.each([...v.rooms, ...v.terraces])('from $id it does not go through walls, ceiling or furniture', ({ view }) => {
    const [px, pz] = setAside(view.pos, obstacles(v, d));
    const eye: Point3 = [px, 1.4, pz];
    let inside = 0;
    for (let g = 0; g < 48; g++) for (const c of [-0.9, -0.36, 0, 0.4]) {
      const a = (g / 48) * Math.PI * 2;
      const dir: Point3 = [Math.sin(a) * Math.cos(c), -Math.sin(c), Math.cos(a) * Math.cos(c)];
      const l = zoomOut(eye, dir, 4, boxes, ceiling);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThanOrEqual(4);
      for (let t = 0; t <= l; t += 0.02) {
        const [x, y, z] = eye.map((o, i) => o + dir[i] * t);
        if (y >= ceiling(x, z) || boxes.some(({ rect, y0, y1 }) => x > rect[0] && x < rect[2] && z > rect[1] && z < rect[3] && y > y0 && y < y1)) inside++;
      }
    }
    expect(inside).toBe(0);
  });
});

describe('camera and doors', () => {
  const { data: v } = SPACES.home;
  const wall = v.walls.find((m) => m.openings?.some((h) => h.type === 'door'))!;
  const door = wall.openings!.find((h) => h.type === 'door')!;
  const [x0, z0, x1, z1] = wall.rect;
  const alongX = x1 - x0 > z1 - z0;
  const middle = (door.from + door.to) / 2;
  const start: Point3 = alongX ? [middle, 1.4, z1 + 0.5] : [x1 + 0.5, 1.4, middle];
  const dir: Point3 = alongX ? [0, 0, -1] : [-1, 0, 0];
  it('goes through an open door and not through a closed one', () => {
    const l = (closedOnes: string[]) => zoomOut(start, dir, 1.2, boxesOf(v, null, [], new Set(closedOnes)), () => Infinity);
    expect(l([])).toBe(1.2);
    expect(l([door.id])).toBeCloseTo(0.5 - SLACK);
  });
  it('does not count the blinds, which go up and down on their own', () => {
    const d = SPACES.home.layout;
    const blind = { id: 'b', name: 'B', type: 'blind', room: 'living-room', center: [1, 7.6], size: [1, 0.1, 2], turn: 180, y: 0.2 } as Furniture;
    expect(boxesOf(v, { ...d, furniture: [blind] }, []).length).toBe(boxesOf(v, null, []).length);
    expect(planRects(blind).length).toBe(1);
  });
});

describe('person', () => {
  const g = body();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  it('is as tall as a person and has its feet on the floor', () => {
    expect(max.y).toBeGreaterThan(1.68);
    expect(max.y).toBeLessThan(1.78);
    expect(Math.abs(min.y)).toBeLessThan(0.01);
  });
  it('every vertex follows some bone and none is lost', () => {
    const w = g.getAttribute('skinWeight');
    for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4);
    for (const n of ['position', 'normal']) expect([...g.getAttribute(n).array].every(Number.isFinite)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(80000);
  });
});
