import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { furnish } from '../src/furniture';
import { problems } from '../src/fitting';
import { outlines } from '../src/geometry';
import { mergeMeshes } from '../src/merge';
import { joinedTo, sofaOf } from '../src/modules';
import { canSwap, isSided, swapped } from '../src/sides';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { apply, inWhite } from '../src/variant';

/** An empty room of 10 x 10 metres */
const room = { ...SPACES.home.data.rooms.find((r) => r.id === 'living-room')!, polygon: [[0, 0], [10, 0], [10, 10], [0, 10]] as Point[] };
const v = { ...SPACES.home.data, rooms: [room], terraces: [], fixtures: [], walls: [] } as Home;
let n = 0;
const piece = (id: string, center: Point = [5, 5], turn = 0) => ({ ...catalog.furniture.find((p) => p.id === id)!, id: `m${n++}`, room: room.id, center, turn }) as unknown as Furniture;
/** Where the volume of a piece leans, from its centre along the plan */
function weight(m: Furniture) {
  // Fabrics are painted on a canvas, which is not there in the tests: the shape is what counts
  const g = furnish({ furniture: [{ ...m, finish: undefined }] } as unknown as Parameters<typeof furnish>[0], () => 0).furniture;
  g.updateMatrixWorld(true);
  let [t, x] = [0, 0];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const b = new THREE.Box3().setFromObject(o);
    const s = b.getSize(new THREE.Vector3());
    t += s.x * s.y * s.z;
    x += s.x * s.y * s.z * (b.getCenter(new THREE.Vector3()).x - m.center[0]);
  });
  return x / t;
}

describe('pieces for either side', () => {
  it('the same piece is drawn for the other side', () => {
    for (const id of ['daybed', 'bunk-bed', 'plush-chaise', 'raised-chaise', 'plush-left-arm', 'raised-right-arm']) {
      const m = piece(id);
      expect(isSided(m), id).toBe(true);
      const [a, b] = [weight(m), weight(swapped(m, [m], v).movedOnes[0])];
      expect(Math.abs(a), id).toBeGreaterThan(0.0002);
      expect(b, id).toBeCloseTo(-a, 5);
    }
    for (const id of ['plush-seat', 'platform-bed', 'nordic-sofa-3']) expect(canSwap(piece(id), []), id).toBe(false);
  });
  it('a swapped end is called by its side', () => {
    const goes = { ...inWhite(), added: [{ id: 'n-1', from: 'plush-left-arm', room: room.id, center: [5, 5] as Point, turn: 0 }], furniture: { 'n-1': { mirror: true } } };
    const { style, layout, derived } = SPACES.home;
    expect(apply(style, derived, layout, goes).layout.furniture.at(-1)!.name).toBe(catalog.furniture.find((p) => p.id === 'plush-right-arm')!.name);
  });
  it('a real outline is swapped too', () => {
    const m = { ...piece('plush-seat'), type: 'modular-sofa', size: [3, 1.6, 0.7], footprint: [[0, 0, 3, 0.9], [0, 0.9, 1, 1.6]] } as Furniture;
    expect(outlines({ ...m, mirror: true })[1].map((p) => p[0]).sort()).toEqual([5.5, 5.5, 6.5, 6.5]);
  });
  it('merged faces still look outwards', () => {
    const root = new THREE.Group();
    for (const x of [0, 2]) root.add(new THREE.Mesh(new THREE.BoxGeometry(), root.userData.m ??= new THREE.MeshBasicMaterial()).translateX(x));
    root.scale.x = -1;
    const all = new THREE.Group().add(root);
    mergeMeshes(all);
    const hit = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1)).intersectObject(all, true)[0];
    expect(hit.point.z).toBeCloseTo(0.5);
  });
  it('a modular sofa is swapped whole and stays in one piece', () => {
    for (const turn of [0, 90, 200]) {
      const a = piece('plush-chaise', [5, 5], turn);
      const all = [a];
      for (const id of ['plush-seat', 'plush-corner', 'plush-right-arm']) all.push(joinedTo(piece(id), all.at(-1)!, all, v)!);
      for (const m of all) {
        const r = swapped(m, all, v);
        expect(r.problems).toEqual([]);
        expect(sofaOf(r.movedOnes[0], r.movedOnes)).toHaveLength(4);
        for (const q of r.movedOnes) expect(problems(q, r.movedOnes, v)).toEqual([]);
        // Twice is back to the start
        const back = swapped(r.movedOnes.find((q) => q.id === m.id)!, r.movedOnes, v).movedOnes;
        for (const q of back) {
          const o = all.find((x) => x.id === q.id)!;
          q.center.forEach((c, i) => expect(c).toBeCloseTo(o.center[i], 2));
          expect(Math.cos(((q.turn - o.turn) * Math.PI) / 180)).toBeCloseTo(1);
        }
      }
    }
  });
});
