import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BEDS } from '../src/bedroom';
import { Piece } from '../src/fixtures';
import { builderOf } from '../src/furniture';
import { problems } from '../src/fitting';
import { BED_FRAME, measuresOf, resize } from '../src/resize';
import { SPACES } from '../src/spaces';
import type { Furniture } from '../src/types';
import { FURNITURE_CATALOG } from '../src/variant';

const { data: v, layout: d } = SPACES.home;
const item = (id: string, all = d.furniture) => all.find((m) => m.id === id)!;
const withThese = (all: Furniture[], ...changed: Furniture[]) => all.map((m) => changed.find((x) => x.id === m.id) ?? m);
const sizable = FURNITURE_CATALOG.filter((p) => measuresOf(p as Furniture));

describe('pieces of any size', () => {
  it('every design of bed has its frame', () => {
    expect(Object.keys(BEDS).sort()).toEqual(Object.keys(BED_FRAME).sort());
  });
  it('each one starts within its limits, and fills its smallest and its largest size without sticking out', () => {
    expect(sizable.length).toBeGreaterThanOrEqual(13);
    for (const p of sizable) {
      const { limits, extra, round } = measuresOf(p as Furniture)!;
      for (const end of [0, 1]) {
        const size = p.size.map((n, i) => (limits[i] ? limits[i]![end] + (extra[i] ?? 0) : n)) as Furniture['size'];
        if (round) size[1] = size[0];
        limits.forEach((l, i) => l && expect(p.size[i] - (extra[i] ?? 0), p.id).toBeGreaterThanOrEqual(l[0] - 0.001));
        limits.forEach((l, i) => l && expect(p.size[i] - (extra[i] ?? 0), p.id).toBeLessThanOrEqual(l[1] + 0.001));
        const piece = new Piece(size[0], size[1]);
        builderOf(p as Furniture)!(piece, { ...p, size } as Furniture, size[2]);
        const box = new THREE.Box3().setFromObject(piece.g);
        const near = (a: number, b: number, what: string) => expect(Math.abs(a - b), `${p.id} ${what} ${size}`).toBeLessThan(0.045);
        near(box.min.x, 0, 'left'); near(box.max.x, size[0], 'right');
        near(box.min.y, 0, 'floor'); expect(box.max.y, `${p.id} top`).toBeGreaterThan(size[2] - 0.045);
        near(box.min.z, 0, 'back'); near(box.max.z, size[1], 'front');
      }
    }
  });
});

describe('changing the size', () => {
  const plain = { ...item('bed'), design: 'slats', size: [1.48, 2.09, 1.05] as Furniture['size'] };
  const back = item('bed').center[0] + item('bed').size[1] / 2;
  const bed = { ...plain, center: [back - plain.size[1] / 2, plain.center[1]] as Furniture['center'] };
  const all = withThese(d.furniture, bed);
  it('a wider bed pushes the nightstands and their lamps aside, and keeps its back on the wall', () => {
    expect(problems(bed, all, v)).toEqual([]);
    const r = resize(bed, [1.68, 2.19, 1.05], all, v);
    expect(r.problems).toEqual([]);
    const after = withThese(all, ...r.movedOnes);
    expect(item('bed', after).center[0] + 2.19 / 2).toBeCloseTo(back, 2);
    for (const s of ['left', 'right']) {
      const [n, l] = [`nightstand-${s}`, `lamp-${s}`];
      expect(Math.abs(item(n, after).center[1] - item(n).center[1]), n).toBeCloseTo(0.1, 2);
      expect(item(l, after).center[1] - item(n, after).center[1]).toBeCloseTo(item(l).center[1] - item(n).center[1], 2);
    }
    const again = resize(item('bed', after), bed.size, after, v);
    for (const q of again.movedOnes) expect(Math.hypot(q.center[0] - item(q.id, all).center[0], q.center[1] - item(q.id, all).center[1]), q.id).toBeLessThan(0.003);
  });
  it('a lamp goes up with its nightstand, and stays on it when it shrinks', () => {
    const r = resize(item('nightstand-left'), [0.3, 0.3, 0.6], d.furniture, v);
    expect(r.problems).toEqual([]);
    expect(r.movedOnes.find((q) => q.id === 'lamp-left')!.y).toBeCloseTo(0.6, 3);
  });
  it('says so when it does not fit', () => {
    expect(resize(bed, [5.9, 2.09, 1.05], all, v).problems.length).toBeGreaterThan(0);
  });
  it('a daybed can be made for either hand', () => {
    const p = FURNITURE_CATALOG.find((q) => q.id === 'daybed') as Furniture;
    const middle = (mirror: boolean) => {
      const piece = new Piece(p.size[0], p.size[1]);
      builderOf(p)!(piece, { ...p, mirror }, p.size[2]);
      return piece.g.children.reduce((t, o) => t + o.position.x - p.size[0] / 2, 0);
    };
    expect(middle(true)).toBeCloseTo(-middle(false), 5);
    expect(Math.abs(middle(true))).toBeGreaterThan(0.1);
  });
  it('a shop model has only its own size', () => {
    expect(measuresOf({ ...item('nightstand-left'), model: 'vikhammer' })).toBeNull();
  });
});
