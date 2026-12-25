import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { problems, withLoad } from '../src/fitting';
import { Piece } from '../src/fixtures';
import { FURNITURE, furnish } from '../src/furniture';
import { outlines } from '../src/geometry';
import { leafOf, leavesIn, setLeaf } from '../src/leaves';
import { tryOut } from '../src/move';
import { obstaclesFor, freeOpening } from '../src/room-to-open';
import { measuresOf, resize } from '../src/resize';
import { BATHTUBS, BIDETS, TOILETS } from '../src/sanitary';
import { SHOWER_CURTAINS, SHOWER_FITTINGS, SHOWER_SCREENS, SHOWER_TRAYS } from '../src/showers';
import { swapped } from '../src/sides';
import { sanitize } from '../src/variant';
import { SPACES } from '../src/spaces';
import type { Fixture, Furniture, Home, Layout, Point } from '../src/types';
import { obstacles } from '../src/walk';
import { findSpot } from '../src/wall';
import { encloses, isEnclosure, seated } from '../src/wet-room';

const { data: home } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = v.rooms.find((r) => r.id === 'living-room')!;
const pieces = catalog.furniture.filter((p) => ['Toilets and bidets', 'Showers', 'Baths'].includes(p.category)).map((p) => ({ ...p, room: room.id, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture);
const get = (id: string) => pieces.find((p) => p.id === id)!;
const placed = (id: string, all: Furniture[] = [], h = v) => findSpot(get(id), room.id, [3, 3], all, h)!;
const on = (screen: string, base: string) => {
  const b = placed(base);
  return { b, s: placed(screen, [b]) };
};
const sized = (m: Furniture, which: 0 | 1): Furniture => {
  const limits = measuresOf(m)?.limits ?? [null, null, null];
  return { ...m, size: m.size.map((n, i) => limits[i]?.[which] ?? n) as Furniture['size'] };
};
const drawn = (m: Furniture) => furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture.children[0];
/** What opens in each one, for the ones that have something */
const FRONTS: Record<string, number> = {
  'close-coupled-toilet': 1, 'one-piece-toilet': 1, 'back-to-wall-toilet': 1, 'wall-hung-toilet': 1, 'panel-toilet': 1,
  'hinged-screen': 1, 'sliding-screen': 1, 'corner-screen': 2, 'three-sided-screen': 1, 'quadrant-screen': 2, 'bath-screen': 1, 'shower-curtain': 1, 'corner-shower-curtain': 2,
};
/** Each screen and curtain, with what it goes on */
const PAIRS: [string, string][] = [
  ['fixed-screen', 'shower-tray'], ['grid-screen', 'stone-shower-tray'], ['hinged-screen', 'square-shower-tray'], ['sliding-screen', 'shower-tray'], ['corner-screen', 'slatted-shower-tray'],
  ['quadrant-screen', 'quadrant-shower-tray'], ['shower-curtain', 'shower-tray'], ['corner-shower-curtain', 'square-shower-tray'],
  ['bath-screen', 'panel-bath'], ['sliding-screen', 'panel-bath'], ['shower-curtain', 'panel-bath'], ['hoop-shower-curtain', 'oval-bath'], ['hoop-shower-curtain', 'clawfoot-bath'],
];

describe('toilets, showers and baths', () => {
  it('every design is in the catalogue', () => {
    for (const [type, all] of Object.entries({ toilet: TOILETS, bidet: BIDETS, bathtub: BATHTUBS, 'shower-tray': SHOWER_TRAYS, 'shower-screen': SHOWER_SCREENS, 'shower-curtain': SHOWER_CURTAINS, 'shower-fitting': SHOWER_FITTINGS }))
      expect([...new Set(pieces.filter((p) => p.type === type).map((p) => p.design))].sort(), type).toEqual(Object.keys(all).sort());
  });
  it('they fill their size, from the smallest to the largest', () => {
    for (const p of pieces)
      for (const which of [0, 1] as const) {
        const m = sized(p, which);
        const [w, d, h] = m.size;
        const q = new Piece(w, d);
        FURNITURE[p.type](q, m, h);
        const box = new THREE.Box3().setFromObject(q.g, true);
        const label = `${p.id} ${w} x ${d} x ${h}`;
        expect(box.min.x, label).toBeGreaterThan(-0.015);
        expect(box.max.x, label).toBeLessThan(w + 0.03);
        expect(box.min.z, label).toBeGreaterThan(-0.02);
        expect(Math.abs(box.max.z - d), label).toBeLessThan(0.045);
        // A hose hangs below what it comes from
        expect(box.min.y, label).toBeGreaterThan(p.type === 'shower-fitting' ? -0.3 : -0.005);
        expect(box.max.y, label).toBeGreaterThan(h - 0.03);
        // The plate of a wall-hung toilet and the tap of a bidet are above them
        if (p.type !== 'bidet' && !/^(wall-hung|back-to-wall)-toilet$/.test(p.id)) expect(box.max.y, label).toBeLessThan(h + 0.03);
        else expect(box.max.y, label).toBeLessThan(1.1);
        q.g.traverse((o) => {
          const at = (o as THREE.Mesh).geometry?.getAttribute('position');
          if (at) expect([...at.array].every(Number.isFinite), label).toBe(true);
        });
      }
  });
  it('lids, doors and curtains open, at any size, and shut again as they were', () => {
    for (const p of pieces) {
      expect(leavesIn(drawn(p)), p.id).toHaveLength(FRONTS[p.id] ?? 0);
      for (const which of [0, 1] as const) {
        const g = drawn(sized(p, which));
        const closed = new THREE.Box3().setFromObject(g, true);
        for (const o of leavesIn(g)) {
          const shut = new THREE.Box3().setFromObject(o, true);
          setLeaf(o, leafOf(o)!.full);
          expect(new THREE.Box3().setFromObject(o, true).equals(shut), p.id).toBe(false);
          // What runs along its place does not leave it
          if (!/^(left|right|up)$/.test(leafOf(o)!.move)) expect(closed.clone().expandByScalar(0.01).containsBox(new THREE.Box3().setFromObject(g, true)), p.id).toBe(true);
          setLeaf(o, 0);
        }
        expect(new THREE.Box3().setFromObject(g, true).equals(closed), p.id).toBe(true);
      }
    }
  });
  it('each one finds its place in a room with nothing in it, the trays and the baths of a wall in a corner', () => {
    for (const p of pieces) {
      const m = placed(p.id);
      expect(m, p.id).toBeTruthy();
      expect(problems(m, [], v), p.id).toEqual([]);
      if (/^(shower-tray|bathtub)$/.test(p.type) && p.againstWall) {
        const walls = [[m.size[0] / 2 + 0.06, 0], [-m.size[0] / 2 - 0.06, 0]].filter(([x]) => {
          const r = (m.turn * Math.PI) / 180;
          const [px, pz] = [m.center[0] + Math.cos(r) * x, m.center[1] - Math.sin(r) * x];
          return v.walls.some((q) => 'rect' in q && px > (q.rect as number[])[0] && px < (q.rect as number[])[2] && pz > (q.rect as number[])[1] && pz < (q.rect as number[])[3]);
        });
        expect(walls.length, p.id).toBe(1);
      }
    }
  });
});

describe('toilets', () => {
  it('any of them can have a Japanese seat, whose lid opens too', () => {
    for (const p of pieces.filter((q) => q.type === 'toilet')) {
      const [plain, washes] = [p, { ...p, washes: true }].map(drawn);
      expect(leavesIn(washes), p.id).toHaveLength(1);
      const count = (g: THREE.Object3D) => {
        let n = 0;
        g.traverse((o) => void (o instanceof THREE.Mesh && n++));
        return n;
      };
      expect(count(washes), p.id).toBeGreaterThan(count(plain));
    }
  });
  it('the low wall takes the finish of the wall of its room, with its pattern where it goes on it', () => {
    const wall = new THREE.MeshStandardMaterial();
    const walls = (m: Furniture) => {
      const all: THREE.Mesh[] = [];
      furnish({ furniture: [m] } as unknown as Layout, () => 0, () => ({ wall })).furniture.traverse((o) => void (o instanceof THREE.Mesh && o.material === wall && all.push(o)));
      return all;
    };
    const m = { ...get('panel-toilet'), center: [3, 5] as Point };
    const [one] = walls(m);
    const uv = one.geometry.getAttribute('uv');
    const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.min(...us)).toBeCloseTo(2.7);
    expect(walls({ ...m, likeWall: false })).toHaveLength(0);
    expect(walls({ ...get('wall-hung-toilet'), likeWall: true })).toHaveLength(0);
  });
  it('both choices are kept in a design, only where they mean something', () => {
    const at = (id: string, from: string) => ({ id, from, room: room.id, center: [3, 5], turn: 0 });
    const both = { washes: true, likeWall: false };
    const saved = sanitize({ id: 'x', name: 'x', style: 'current', rooms: {}, added: [at('n-1', 'panel-toilet'), at('n-2', 'floor-bidet')], furniture: { 'n-1': both, 'n-2': both } }, home, SPACES.home.layout)!;
    expect(saved.furniture['n-1']).toMatchObject(both);
    expect(saved.furniture['n-2']).toEqual({});
  });
});

describe('screens and curtains', () => {
  it('a new one goes on the tray or the bath that has none, to its measure', () => {
    for (const [screen, base] of PAIRS) {
      const { b, s } = on(screen, base);
      expect(s && encloses(s, b), `${screen} on ${base}`).toBe(true);
      expect(problems(s, [b, s], v), `${screen} on ${base}`).toEqual([]);
      expect(problems(b, [b, s], v), `${screen} on ${base}`).toEqual([]);
      if (/corner|quadrant/.test(s.design as string)) expect([...s.size.slice(0, 2)].sort(), screen).toEqual([...b.size.slice(0, 2)].sort());
      // A second one does not go in the same place
      const other = placed(screen, [b, s]);
      expect(!other || !encloses(other, b), screen).toBe(true);
    }
  });
  it('a tray against a single wall takes one with three sides', () => {
    const b = findSpot(get('shower-tray'), room.id, [1, 8], [], v)!;
    const n: Point = [Math.sin((b.turn * Math.PI) / 180), Math.cos((b.turn * Math.PI) / 180)];
    const free = [0.6, 0.9, 1.2, 1.5, 1.8].flatMap((k) => [-k, k]).map((k) => ({ ...b, center: [b.center[0] + n[1] * k, b.center[1] - n[0] * k] as Point })).filter((q) => !problems(q, [], v).length);
    const all = free.map((q) => ({ q, s: placed('three-sided-screen', [q]) }));
    expect(all.some(({ q, s }) => s && encloses(s, q) && s.size[0] === q.size[0])).toBe(true);
  });
  it('the glass on a bath ends as high as the one of a shower', () => {
    const { b, s } = on('sliding-screen', 'panel-bath');
    expect(s.y).toBe(b.size[2]);
    expect(s.y! + s.size[2]).toBeCloseTo(2);
    // Taken to a tray, it is whole again
    const tray = { ...placed('shower-tray', [b, s]), id: 'other' };
    expect(tray.center).not.toEqual(b.center);
    const there = seated(s, { ...s, center: tray.center }, [b, s, tray], v)!;
    expect(encloses(there, tray)).toBe(true);
    expect(there.size[2]).toBeCloseTo(1.95);
  });
  it('dragged near a tray it goes on it, and far from it, it is left where it is', () => {
    const { b, s } = on('corner-screen', 'shower-tray');
    const near = seated(s, { ...s, center: [s.center[0] + 0.2, s.center[1] + 0.15] }, [b, s], v)!;
    expect(near.center).toEqual(s.center);
    expect(seated(s, { ...s, center: [s.center[0] + 1, s.center[1] + 1] }, [b, s], v)).toBeNull();
    // Taken off a bath, it stands on the floor
    const bath = on('bath-screen', 'panel-bath');
    expect(tryOut(bath.s, { ...bath.s, center: [3, 6.5] }, [bath.b, bath.s], v).movedOnes[0].y).toBe(0);
    expect(seated(get('panel-bath'), get('panel-bath'), [b], v)).toBeNull();
  });
  it('the ones of a house with a bath of its own go on it', () => {
    const bath = placed('panel-bath');
    const [p, q] = [outlines(bath)[0].map(([x]) => x), outlines(bath)[0].map(([, z]) => z)];
    const front = ({ 0: 'S', 90: 'E', 180: 'N', 270: 'W' } as const)[bath.turn as 0]!;
    const fixed = { id: 'bath', type: 'bathtub', room: room.id, rect: [Math.min(...p), Math.min(...q), Math.max(...p), Math.max(...q)], front } as unknown as Fixture;
    const h = { ...v, fixtures: [fixed] } as Home;
    const s = placed('bath-screen', [], h);
    expect(s.y).toBeGreaterThan(0.4);
    expect(problems(s, [s], h)).toEqual([]);
  });
  it('they go with their tray when it is moved, and are remade when it is resized', () => {
    for (const [screen, base] of PAIRS) {
      const { b, s } = on(screen, base);
      expect(withLoad(b, [b, s]), screen).toContain(s);
      const limits = measuresOf(b)!.limits[0]!;
      const size: Furniture['size'] = [Math.min(limits[1], Math.max(limits[0], b.size[0] - 0.1)), b.size[1], b.size[2]];
      if (b.design === 'quadrant') size[1] = size[0];
      const r = resize(b, size, [b, s], v);
      expect(r.problems, `${screen} on ${base}`).toEqual([]);
      const [nb, ns] = [b, s].map((q) => r.movedOnes.find((n) => n.id === q.id) ?? q);
      expect(encloses(ns, nb), `${screen} on ${base}`).toBe(true);
      if (!/^(fixed|grid|bath)$/.test(s.design as string)) expect(ns.size[0] !== s.size[0] || ns.size[1] !== s.size[1], `${screen} on ${base}`).toBe(true);
    }
  });
  it('doors open towards the room, and one walks in through them but not through the glass', () => {
    const { b, s } = on('hinged-screen', 'shower-tray');
    const g = drawn(s);
    g.updateMatrixWorld(true);
    expect(freeOpening(leavesIn(g)[0], obstaclesFor(s.id, v, { furniture: [b, s] } as unknown as Layout))).toBeGreaterThan(1.2);
    const taken = (m: Furniture) => obstacles(v, { furniture: [m] } as unknown as Layout).length - obstacles(v, { furniture: [] } as unknown as Layout).length;
    expect(taken(s)).toBe(1);
    expect(taken(on('shower-curtain', 'shower-tray').s)).toBe(0);
    expect(taken(on('fixed-screen', 'shower-tray').s)).toBe(1);
  });
  it('a curtain that comes with a home is still where it was', () => {
    expect(isEnclosure({ type: 'shower-curtain' })).toBe(false);
    expect(isEnclosure({ type: 'shower-curtain', design: 'straight' })).toBe(true);
  });
  it('a door can open to the other side', () => {
    const { b, s } = on('sliding-screen', 'shower-tray');
    const r = swapped(s, [b, s], v);
    expect(r.problems).toEqual([]);
    expect(r.movedOnes[0].mirror).toBe(true);
  });
  it('shower taps go on a wall of the shower', () => {
    for (const [id, base] of [['shower-column', 'shower-tray'], ['shower-rail', 'square-shower-tray'], ['concealed-shower', 'stone-shower-tray'], ['bath-mixer', 'panel-bath']]) {
      const { b, s } = on(id, base);
      const half = [b.size[0] / 2, b.size[1] / 2];
      expect(Math.hypot(s.center[0] - b.center[0], s.center[1] - b.center[1]), id).toBeLessThan(Math.max(...half));
      expect(problems(s, [b, s], v), id).toEqual([]);
    }
  });
});
