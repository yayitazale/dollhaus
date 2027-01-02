import { describe, expect, it } from 'vitest';
import { SPACES } from '../src/spaces';
import { addDimensions, boxOf, facadeDimensions, exterior, lights, readable, wallSides, type Label } from '../src/dimensions';
import { outlines, envelope, doOverlap, inside } from '../src/geometry';
import { labelSpot, roomSize } from '../src/simple-plan';
import type { Point, Zone } from '../src/types';

const spaces = [['home', SPACES.home], ['garage', SPACES.garage!]] as const;
const center = (z: Zone): Point => {
  const [x0, y0, x1, y1] = envelope(z.polygon);
  return z.label ?? [(x0 + x1) / 2, (y0 + y1) / 2];
};
const size = (id: string) => {
  const z = SPACES.home.data.rooms.find((q) => q.id === id)!;
  return lights(z).map((l) => Number((l.a - l.from).toFixed(2)));
};

describe('plan with dimensions', () => {
  it('measures the house from outside, without the terraces', () => {
    expect(exterior(SPACES.home.data)).toEqual([0, 0, 11.2, 8.8]);
  });
  it('a room that is not a rectangle has all its measurements', () => {
    expect(size('living-room').sort()).toEqual([3.1, 4.2, 4.3, 5.8]);
  });
  for (const [name, { data: v, layout: d }] of spaces) {
    const zones = [...v.rooms, ...v.terraces];
    it(`${name}: the dimensions of each facade add up to the total`, () => {
      const [x0, z0, x1, z1] = exterior(v);
      for (const { side, chains } of facadeDimensions(v)) {
        const total = side === 'above' || side === 'below' ? x1 - x0 : z1 - z0;
        for (const { points } of chains) expect(points[points.length - 1].t - points[0].t, side).toBeCloseTo(total, 3);
      }
    });
    it(`${name}: each room has a width and a length`, () => {
      for (const z of v.rooms) expect(new Set(lights(z).map((l) => l.axis)).size, z.id).toBe(2);
    });
    it(`${name}: all the openings are there and no text covers another`, () => {
      const { labels } = addDimensions(v, zones, center, d.furniture.flatMap((m) => outlines(m).map(envelope)));
      const openings = v.walls.flatMap((m) => m.openings ?? []);
      expect(labels.filter((r) => r.text.startsWith('h ') || r.text.includes('×')).length).toBe(openings.length);
      for (const z of zones) expect(labels.filter((r) => r.kind === 'name').map((r) => r.text).join(' ')).toContain(z.name);
      labels.forEach((r, i) => labels.slice(i + 1).forEach((q) => expect(doOverlap(boxOf(r), boxOf(q), 0.015), `${r.text} and ${q.text}`).toBe(false)));
    });
  }
});

describe('labels on a small screen', () => {
  const label = (text: string, kind: Label['kind'], x: number): Label => ({ text, kind, x, y: 0, dims: 0.1, vertical: false });
  const labels = [label('0.10', 'detail', 0.3), label('4.20', 'dimension', 0), label('2.10', 'dimension', 9)];
  it('grow until they can be read, and the least important gives way', () => {
    expect(readable(labels, 0.4).map((l) => l?.dims)).toEqual([undefined, 0.4, 0.4]);
  });
  it('stay as they are if they can be read', () => {
    expect(readable(labels, 0.05)).toEqual(labels);
  });
});

describe('the doors inside, in the plan that is saved', () => {
  const { data: v, layout: d } = SPACES.home;
  const zones = [...v.rooms, ...v.terraces];
  const drawn = (between: boolean) => addDimensions(v, zones, center, d.furniture.flatMap((m) => outlines(m).map(envelope)), between);

  it('are measured from each side of their wall', () => {
    const m = v.walls.find((q) => q.openings?.some((h) => h.id === 'p-kitchen'))!;
    const h = m.openings!.find((x) => x.id === 'p-kitchen')!;
    const sides = wallSides(v, zones, m, h);
    expect(sides.length).toBe(2);
    for (const s of sides) expect(s.openings.filter(Boolean)).toContain(h);
    for (const s of sides) expect(s.points[s.points.length - 1] - s.points[0]).toBeGreaterThan(h.to - h.from);
  });
  it('say how far they are from the corners, and no text covers another', () => {
    const { labels } = drawn(true);
    expect(labels.length).toBeGreaterThan(drawn(false).labels.length);
    labels.forEach((r, i) => labels.slice(i + 1).forEach((q) => expect(doOverlap(boxOf(r), boxOf(q), 0.015), `${r.text} and ${q.text}`).toBe(false)));
  });
});

describe('the simple plan', () => {
  it('says the width and length of the whole of each room, also if it is not a rectangle', () => {
    const z = SPACES.home.data.rooms.find((q) => q.id === 'living-room')!;
    expect(roomSize(z)).toMatchObject({ name: z.name, size: '5.80 × 4.30' });
  });
  it('a hall in an L only has its area, and its label stays inside it', () => {
    const z = SPACES.home.data.rooms.find((q) => q.id === 'hall')!;
    expect(roomSize(z)).toMatchObject({ size: null, area: '10.30 m²' });
    expect(inside(labelSpot(z, center(z)), z.polygon)).toBe(true);
  });
});
