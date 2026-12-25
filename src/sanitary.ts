import * as THREE from 'three';
import { M, Piece } from './fixtures';
import type { Constructor } from './furniture';
import { tap } from './kitchen-units';
import { mat } from './paint';
import { rod, tube, turnedShape } from './shapes';
import { bathRadius } from './wet-shapes';

/** Toilets, bidets and baths */

/** One of the outlines a rounded body goes through, seen from above: from x0 to x1 and from the wall, z0, to its front, z1 */
interface Ring {
  y: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
const POINTS = 56;
/**
 * Smooth body through several outlines. Going up, it is seen from outside; going down, from inside. `front` and `back` are how square
 * its ends are: 2 is an ellipse. `end` closes it at the last outline. `lift` raises each point by how far along the piece it is, from 0 to 1.
 */
function body(p: Piece, material: THREE.Material, rings: Ring[], { front = 2, back = 2, end = false, lift }: { front?: number; back?: number; end?: boolean; lift?: (along: number, y: number) => number } = {}) {
  const at: number[] = [];
  const faces: number[] = [];
  const bend = (c: number, n: number) => Math.sign(c) * Math.abs(c) ** (2 / n);
  for (const { y, x0, x1, z0, z1 } of rings) {
    const [cx, a] = [(x0 + x1) / 2, (x1 - x0) / 2];
    const cz = (z0 + z1) / 2;
    for (let i = 0; i < POINTS; i++) {
      const t = (i / POINTS) * Math.PI * 2;
      const n = Math.sin(t) >= 0 ? front : back;
      const x = cx + bend(Math.cos(t), n) * a;
      at.push(x, y + (lift?.(x / p.w, y) ?? 0), cz + bend(Math.sin(t), n) * ((z1 - z0) / 2));
    }
  }
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < POINTS; i++) {
      const [a, b] = [k * POINTS + i, k * POINTS + ((i + 1) % POINTS)];
      faces.push(a, a + POINTS, b, b, a + POINTS, b + POINTS);
    }
  if (end) {
    const last = rings[rings.length - 1];
    const first = (rings.length - 1) * POINTS;
    at.push((last.x0 + last.x1) / 2, last.y, (last.z0 + last.z1) / 2);
    for (let i = 0; i < POINTS; i++) faces.push(first + i, rings.length * POINTS, first + ((i + 1) % POINTS));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return p.add(g, material);
}
/** The same outline, `n` further in */
const inner = (r: Ring, n: number, y = r.y): Ring => ({ y, x0: r.x0 + n, x1: r.x1 - n, z0: r.z0 + n, z1: r.z1 - n });

const CERAMIC = mat('#f3f3f0', 0.12);
/** A little darker, so that the inside can be told from the edge */
const INSIDE = mat('#e3e6e5', 0.15);
const WATER = mat('#cddde0', 0.05);
const SEAT = mat('#fafaf8', 0.25);
/** How square the back of a pan is: it goes against a wall or its cistern */
const SHAPE = { front: 2.3, back: 5 };

/** Pan with its bowl, and its seat and lid if it is a toilet. `low` is the narrow outline it starts from. */
function pan(p: Piece, low: Ring, edge: Ring, lid: boolean) {
  const middle: Ring = { y: low.y + (edge.y - low.y) * 0.62, x0: edge.x0 + (low.x0 - edge.x0) * 0.35, x1: edge.x1 + (low.x1 - edge.x1) * 0.35, z0: edge.z0, z1: edge.z1 + (low.z1 - edge.z1) * 0.35 };
  body(p, CERAMIC, [{ ...low, y: low.y + 0.001 }, middle, { ...edge, y: edge.y - 0.05 }, { ...edge, y: edge.y - 0.008 }, inner(edge, 0.008)], SHAPE);
  // The bowl starts in front of where the seat is fixed
  const mouth = { ...inner(edge, 0.045), z0: edge.z0 + (lid ? 0.1 : 0.13) };
  body(p, CERAMIC, [inner(edge, 0.008), mouth], SHAPE);
  body(p, INSIDE, [mouth, inner(mouth, 0.012, edge.y - 0.05), { ...inner(mouth, 0.055, edge.y - 0.15), z0: mouth.z0 + 0.09 }], { ...SHAPE, back: 3, end: !lid });
  if (!lid) return p.cyl(M.steel, 0.02, 0.004, p.w / 2, edge.y - 0.147, (mouth.z0 + 0.09 + mouth.z1 - 0.055) / 2);
  body(p, WATER, [{ ...inner(mouth, 0.045, edge.y - 0.13), z0: mouth.z0 + 0.07 }, { ...inner(mouth, 0.055, edge.y - 0.13), z0: mouth.z0 + 0.08 }], { ...SHAPE, back: 3, end: true });
  // Seat, and lid on its hinges
  const hinge = edge.z0 + 0.05;
  const [y0, y1, top] = [edge.y + 0.002, edge.y + 0.016, edge.y + 0.034];
  const ring: Ring = { ...edge, z0: hinge + 0.02, y: y0 };
  const hole = { ...inner(ring, 0.06), z0: ring.z0 + 0.075 };
  body(p, SEAT, [ring, { ...ring, y: y1 }, { ...hole, y: y1 }, { ...hole, y: y0 }], SHAPE);
  p.box(SEAT, p.w / 2 - 0.09, p.w / 2 + 0.09, y0, top, hinge - 0.02, hinge + 0.012, 0.006);
  const cover: Ring = { ...edge, z0: hinge, y: y1 + 0.002 };
  // Closed underneath too, which is what is seen with it up
  const half = (cover.z0 + cover.z1) / 2;
  const under = wide(p, 0.001, cover.y, half - 0.001, half + 0.001);
  p.leaf('up', [cover.x0, cover.x1, y1, top], hinge, () => body(p, SEAT, [under, inner(cover, 0.012), cover, { ...cover, y: top - 0.006 }, inner(cover, 0.008, top)], { ...SHAPE, end: true }));
}
const wide = (p: Piece, half: number, y: number, z0: number, z1: number): Ring => ({ y, x0: p.w / 2 - half, x1: p.w / 2 + half, z0, z1 });
/** Two buttons in one: on the lid of a cistern, or on the wall */
const button = (p: Piece, y: number, z: number) => {
  p.cyl(M.steel, 0.024, 0.006, p.w / 2, y + 0.003, z);
  p.box(M.graphite, p.w / 2 - 0.001, p.w / 2 + 0.001, y + 0.0055, y + 0.007, z - 0.022, z + 0.022);
};
function plate(p: Piece, y: number, z: number) {
  const c = p.w / 2;
  p.box(M.white, c - 0.12, c + 0.12, y - 0.08, y + 0.08, z, z + 0.008, 0.003);
  for (const [a, b] of [[c - 0.105, c + 0.015], [c + 0.02, c + 0.105]]) p.box(M.steel, a, b, y - 0.06, y + 0.06, z + 0.006, z + 0.012, 0.003);
}
/** Pan that hangs from what is at z */
function hung(p: Piece, z: number, lid: boolean, h = 0.42) {
  const top = h - (lid ? 0.034 : 0);
  pan(p, wide(p, 0.1, 0.09, z, z + (p.d - z) * 0.62), wide(p, 0.18, top, z, p.d), lid);
}

/** Toilets by design. Of the ones with their cistern in the wall, the size goes up to the lid. */
export const TOILETS: Record<string, Constructor> = {
  /** With its cistern on the pan */
  classic(p, _m, h) {
    pan(p, wide(p, 0.11, 0, 0.12, p.d - 0.16), wide(p, 0.18, 0.4, 0.13, p.d), true);
    p.box(CERAMIC, 0.005, p.w - 0.005, 0.38, h - 0.03, 0.01, 0.165, 0.025);
    p.box(CERAMIC, 0, p.w, h - 0.034, h - 0.007, 0.005, 0.172, 0.01);
    button(p, h - 0.007, 0.09);
  },
  /** Short and closed down to the floor, against the wall */
  compact(p, _m, h) {
    pan(p, wide(p, 0.165, 0, 0, p.d - 0.06), wide(p, 0.175, 0.4, 0.1, p.d), true);
    p.box(CERAMIC, 0, p.w, 0.36, h - 0.007, 0, 0.14, 0.008);
    p.box(M.plinthOf, 0.004, p.w - 0.004, h - 0.04, h - 0.037, 0.1, 0.1405);
    button(p, h - 0.007, 0.07);
  },
  /** With its cistern high on the wall, and a chain */
  high(p, m, h) {
    const metal = mat(m.legs as string, 0.3, 0.7);
    const c = p.w / 2;
    pan(p, wide(p, 0.115, 0, 0.08, p.d - 0.17), wide(p, 0.18, 0.4, 0.09, p.d), true);
    p.box(CERAMIC, 0, p.w, h - 0.32, h - 0.03, 0.005, 0.19, 0.02);
    p.box(CERAMIC, -0.008, p.w + 0.008, h - 0.034, h, 0, 0.2, 0.01);
    for (const x of [0.06, p.w - 0.06]) tube(p, metal, [[x, h - 0.44, 0.006], [x, h - 0.33, 0.012], [x, h - 0.33, 0.17]], 0.008, 0.03);
    tube(p, metal, [[c, h - 0.32, 0.06], [c, 0.36, 0.06], [c, 0.36, 0.13]], 0.018, 0.05);
    for (const y of [0.8, 1.35]) p.box(metal, c - 0.03, c + 0.03, y, y + 0.015, 0, 0.075);
    const x = p.w - 0.03;
    p.box(metal, x - 0.004, x + 0.05, h - 0.02, h - 0.012, 0.09, 0.1);
    p.cyl(metal, 0.0025, 0.75, x + 0.04, h - 0.39, 0.095);
    p.cyl(mat('#7a5230', 0.5), 0.013, 0.1, x + 0.04, h - 0.8, 0.095);
  },
  /** Hung from the wall, with its cistern inside it */
  hung(p, _m, h) {
    hung(p, 0, true, h);
    plate(p, 1, 0);
  },
  /** The same, on a low wall built in front of the one there is */
  panel(p, m, h) {
    const c = mat(m.color!, 0.45);
    p.box(c, 0, p.w, 0, h - 0.025, 0, 0.15);
    p.box(mat((m.top as string | undefined) ?? m.color!, 0.4), -0.005, p.w + 0.005, h - 0.025, h, 0, 0.16, 0.003);
    hung(p, 0.15, true);
    plate(p, h - 0.17, 0.15);
  },
};

/** Bidets by design */
export const BIDETS: Record<string, Constructor> = {
  floor(p, _m, h) {
    pan(p, wide(p, 0.12, 0, 0.02, p.d - 0.13), wide(p, 0.18, h, 0, p.d), false);
    tap(p, M.steel, p.w / 2, h, 0.07, 0.09, 0.11);
  },
  hung(p, _m, h) {
    hung(p, 0, false, h);
    tap(p, M.steel, p.w / 2, h, 0.07, 0.09, 0.11);
  },
};

const ENAMEL = mat('#f6f6f3', 0.12);
/** Drain at the bottom, and the overflow is up to the tap */
const drain = (p: Piece, x: number, y: number, z: number) => p.cyl(M.steel, 0.03, 0.005, x, y + 0.0025, z);
/** Inside of a bath, from its edge down to a floor with its corners rounded */
function hollowOut(p: Piece, edge: Ring, floor: number, slope: [number, number], square: number, lift?: (along: number, y: number) => number) {
  const deep = edge.y - floor;
  const at = (k: number, y: number, more = 0): Ring => ({ y, x0: edge.x0 + slope[0] * k + more, x1: edge.x1 - slope[1] * k - more, z0: edge.z0 + 0.06 * k + more, z1: edge.z1 - 0.06 * k - more });
  body(p, INSIDE, [edge, at(0.1, edge.y - deep * 0.12), at(0.75, floor + deep * 0.28), at(0.95, floor + deep * 0.08, 0.01), at(1, floor, 0.06)], { front: square, back: square, end: true, lift });
}

/** Baths by design. Their taps are apart. */
export const BATHTUBS: Record<string, Constructor> = {
  /** Between walls, with a panel on the sides that are seen */
  panel(p, m, h) {
    const side = mat(m.color!, 0.35);
    const [t, lip] = [0.018, 0.035];
    p.box(side, 0.004, p.w - 0.004, 0.05, h - lip, p.d - t - 0.006, p.d - 0.006);
    for (const x of [0.004, p.w - 0.004 - t]) p.box(side, x, x + t, 0.05, h - lip, 0, p.d - t - 0.006);
    p.box(side, 0.004, p.w - 0.004, 0.05, h - lip, 0, t);
    p.box(M.plinthOf, 0.02, p.w - 0.02, 0, 0.05, 0.01, p.d - 0.03);
    const out: Ring = { y: h, x0: 0, x1: p.w, z0: 0, z1: p.d };
    const edge: Ring = { y: h, x0: 0.07, x1: p.w - 0.07, z0: 0.065, z1: p.d - 0.065 };
    body(p, ENAMEL, [{ ...out, y: h - lip }, { ...out, y: h - 0.006 }, inner(out, 0.006)], { front: 40, back: 40 });
    body(p, ENAMEL, [inner(out, 0.006), edge], { front: 14, back: 14 });
    // What the rounded edge leaves at the corners of the box
    for (const x of [0.005, p.w - 0.065]) for (const z of [0.005, p.d - 0.065]) p.box(ENAMEL, x, x + 0.06, h - lip, h - 0.0005, z, z + 0.06);
    const floor = Math.max(0.09, h - 0.44);
    hollowOut(p, edge, floor, [0.05, 0.24], 7);
    drain(p, 0.27, floor, p.d / 2);
  },
  /** Oval, away from the walls */
  oval(p, m, h) {
    const out: Ring = { y: h, x0: 0, x1: p.w, z0: 0, z1: p.d };
    const c = mat(m.color!, 0.3);
    body(p, c, [{ ...inner(out, 0.09), y: 0 }, { ...inner(out, 0.075), y: 0.06 }, { ...inner(out, 0.035), y: h * 0.55 }, { ...out, y: h - 0.025 }, { ...out, y: h - 0.01 }], { front: 2.5, back: 2.5 });
    const edge = inner(out, 0.03, h - 0.004);
    body(p, ENAMEL, [{ ...out, y: h - 0.01 }, inner(out, 0.008), inner(out, 0.022), edge], { front: 2.5, back: 2.5 });
    hollowOut(p, edge, 0.13, [0.13, 0.13], 2.6);
    drain(p, p.w / 2, 0.13, p.d / 2);
  },
  /** On four feet, with one end higher than the other */
  clawfoot(p, m, h) {
    const metal = mat(m.legs as string, 0.3, 0.7);
    const [y0, low] = [0.13, h - 0.15];
    const lift = (x: number, y: number) => 0.15 * Math.max(0, Math.min(1, (y - y0) / (low - y0))) * Math.max(0, Math.min(1, x)) ** 2.4;
    const out: Ring = { y: low, x0: 0, x1: p.w, z0: 0, z1: p.d };
    const wall = inner(out, 0.035);
    const shape = { front: 2.4, back: 2.4, lift };
    body(p, mat(m.color!, 0.3), [{ ...inner(out, 0.2), y: y0 }, { ...inner(out, 0.13), y: y0 + 0.03 }, { ...inner(out, 0.07), y: y0 + 0.17 }, { ...wall, y: low - 0.03 }], shape);
    const edge = inner(out, 0.045);
    body(p, ENAMEL, [{ ...wall, y: low - 0.03 }, { ...inner(out, 0.006), y: low - 0.026 }, { ...out, y: low - 0.014 }, inner(out, 0.006, low - 0.002), inner(out, 0.022), edge], shape);
    hollowOut(p, edge, y0 + 0.03, [0.13, 0.26], 2.5, lift);
    drain(p, 0.36, y0 + 0.03, p.d / 2);
    for (const x of [0.24, p.w - 0.3]) for (const s of [-1, 1]) {
      const z = p.d / 2 + s * p.d * 0.3;
      p.add(new THREE.SphereGeometry(0.03, 20, 14), metal, x, 0.03, z);
      rod(p, metal, [[x, 0.05, z], [x, 0.1, z + s * 0.012], [x, 0.17, z - s * 0.015], [x, 0.25, z + s * 0.02]], 0.017);
    }
  },
  /** For a corner, with its front in a curve */
  corner(p, m, h) {
    const r = bathRadius(p.w, p.d);
    const shape = (n: number) => {
      const s = new THREE.Shape();
      s.moveTo(n, n).lineTo(p.w - n, n);
      s.lineTo(p.w - n, p.d - r).absarc(p.w - r, p.d - r, r - n, 0, Math.PI / 2, false).lineTo(n, p.d - n);
      s.closePath();
      return s;
    };
    const solid = (s: THREE.Shape, y0: number, y1: number, c: THREE.Material, bevel = 0) => {
      const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel / 2, bevelSegments: 2, curveSegments: 40 });
      g.rotateX(Math.PI / 2);
      p.add(g, c, 0, y1 - bevel / 2, 0);
    };
    const [c, q, floor] = [Math.min(p.w, p.d) * 0.47, Math.min(p.w, p.d) * 0.4, h - 0.42];
    const holed = (n: number, hole: number) => {
      const s = shape(n);
      s.holes.push(new THREE.Path().absarc(c, c, hole, 0, Math.PI * 2, true));
      return s;
    };
    solid(holed(0.02, q + 0.012), 0.05, h - 0.035, mat(m.color!, 0.35));
    solid(shape(0.05), 0, 0.05, M.plinthOf);
    solid(holed(0, q), h - 0.035, h, ENAMEL, 0.008);
    // A seat goes all around, halfway down
    turnedShape(p, INSIDE, c, c, [[q, h - 0.004], [q - 0.012, h - 0.05], [q - 0.03, h - 0.18], [q - 0.05, h - 0.2], [q - 0.15, h - 0.205], [q - 0.17, h - 0.22], [q - 0.2, floor + 0.05], [q - 0.23, floor], [0, floor]]);
    drain(p, c, floor, c);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const jet = p.cyl(M.steel, 0.018, 0.012, c + Math.cos(a) * (q - 0.022), h - 0.12, c + Math.sin(a) * (q - 0.022));
      jet.rotation.set(0, -a, Math.PI / 2, 'YXZ');
    }
  },
};
