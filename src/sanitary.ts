import * as THREE from 'three';
import { M, Piece } from './fixtures';
import type { Constructor } from './furniture';
import { tap } from './kitchen-units';
import { mat } from './paint';
import { rod, turnedShape } from './shapes';
import { SKIRTING } from './surfaces';
import type { Furniture } from './types';
import { bathRadius } from './wet-shapes';

/** Toilets, bidets and baths */

/** One of the outlines a rounded body goes through, seen from above: from x0 to x1 and from the wall, z0, to its front, z1 */
interface Ring {
  y: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** How square its front and its back are, if they are not like the rest */
  shape?: { front: number; back: number };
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
  for (const { y, x0, x1, z0, z1, shape } of rings) {
    const [cx, a] = [(x0 + x1) / 2, (x1 - x0) / 2];
    const cz = (z0 + z1) / 2;
    for (let i = 0; i < POINTS; i++) {
      const t = (i / POINTS) * Math.PI * 2;
      const n = Math.sin(t) >= 0 ? (shape?.front ?? front) : (shape?.back ?? back);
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
const inner = (r: Ring, n: number, y = r.y): Ring => ({ ...r, y, x0: r.x0 + n, x1: r.x1 - n, z0: r.z0 + n, z1: r.z1 - n });

/** A little darker, so that the inside can be told from the edge */
const INSIDE = mat('#e3e6e5', 0.15);
const WATER = mat('#cddde0', 0.05);
const SEAT = mat('#fafaf8', 0.25);
/** Seen from above, with nearly straight sides and a flat back */
const SHAPE = { front: 2.7, back: 12 };
const BOWL = { front: 2.4, back: 3.5 };
const GLASS = mat('#1d1f22', 0.08);

const wide = (p: Piece, half: number, y: number, z0: number, z1: number): Ring => ({ y, x0: p.w / 2 - half, x1: p.w / 2 + half, z0, z1 });
/** Closed slab with soft edges, from y0 to y1 */
function slab(p: Piece, c: THREE.Material, r: Ring, y0: number, y1: number, shape = SHAPE) {
  const half = (r.z0 + r.z1) / 2;
  body(p, c, [wide(p, 0.001, y0, half - 0.001, half + 0.001), inner(r, 0.006, y0), { ...r, y: y0 + 0.004 }, { ...r, y: y1 - 0.006 }, inner(r, 0.006, y1)], { ...shape, end: true });
}

/** Height of the seat and its lid, and of the seat that washes */
const SEATS = { plain: 0.026, washes: 0.062 };
/** Whether a toilet can have a Japanese seat, which washes, instead of a plain one */
export const canWash = (m: Pick<Furniture, 'type' | 'shape'>) => m.type === 'toilet' && !m.shape;

/** Pan with a thin edge, on the outlines of its outside, the last one at its top. With its seat and its lid if it is a toilet. `behind`: what the cistern takes up on it. */
function pan(p: Piece, m: Furniture, outside: Ring[], seat: boolean, behind = 0) {
  const c = mat(m.type === 'toilet' && m.design === 'panel' ? '#f3f3f0' : m.color!, 0.12);
  const edge = outside[outside.length - 1];
  body(p, c, [...outside.slice(0, -1), { ...edge, y: edge.y - 0.006 }, inner(edge, 0.006)], SHAPE);
  // The bowl starts in front of where the seat, or the tap, is fixed
  const free = { ...edge, z0: edge.z0 + behind };
  const mouth: Ring = { ...inner(edge, 0.028), shape: BOWL, z0: free.z0 + (seat ? 0.11 : 0.13) };
  body(p, c, [inner(edge, 0.006), mouth], SHAPE);
  body(p, INSIDE, [mouth, inner(mouth, 0.01, edge.y - 0.06), { ...inner(mouth, 0.065, edge.y - 0.16), z0: mouth.z0 + 0.08 }], { ...BOWL, end: !seat });
  if (!seat) return p.cyl(M.steel, 0.02, 0.004, p.w / 2, edge.y - 0.157, (mouth.z0 + 0.08 + mouth.z1 - 0.065) / 2);
  body(p, WATER, [{ ...inner(mouth, 0.055, edge.y - 0.14), z0: mouth.z0 + 0.07 }, { ...inner(mouth, 0.065, edge.y - 0.14), z0: mouth.z0 + 0.08 }], { ...BOWL, end: true });
  if (m.washes) washingSeat(p, free);
  else plainSeat(p, free);
}
/** Ring of a seat from y0 to y1 */
function ringOf(p: Piece, r: Ring, y0: number, y1: number) {
  const hole = { ...inner(r, 0.062), z0: r.z0 + 0.075 };
  body(p, SEAT, [{ ...r, y: y0 }, { ...r, y: y1 - 0.003 }, inner(r, 0.004, y1), inner(hole, -0.006, y1), { ...hole, y: y1 - 0.005 }, { ...hole, y: y0 }], SHAPE);
}
function plainSeat(p: Piece, edge: Ring) {
  const [y, hinge] = [edge.y + 0.002, edge.z0 + 0.035];
  ringOf(p, { ...edge, z0: hinge + 0.004 }, y, y + 0.011);
  p.box(M.steel, p.w / 2 - 0.1, p.w / 2 + 0.1, y, y + 0.011, hinge - 0.016, hinge + 0.002, 0.004);
  p.leaf('up', [edge.x0, edge.x1, y + 0.012, edge.y + SEATS.plain], hinge, () => slab(p, SEAT, { ...edge, z0: hinge }, y + 0.012, edge.y + SEATS.plain));
}
/** Japanese seat: its machine behind, with its buttons and its light, and the arm that washes under it */
function washingSeat(p: Piece, edge: Ring) {
  const [y, top] = [edge.y + 0.002, edge.y + SEATS.washes];
  const [back, front] = [edge.z0 + 0.005, edge.z0 + 0.125];
  slab(p, SEAT, { ...edge, z0: back, z1: front }, y, top, { front: 12, back: 12 });
  ringOf(p, { ...edge, z0: front - 0.02 }, y, y + 0.024);
  // Buttons on its right, a sensor in the middle and a light below
  const right = edge.x1 - 0.03;
  p.box(GLASS, right - 0.1, right, top - 0.001, top + 0.0015, back + 0.02, front - 0.02, 0.001);
  for (const k of [0, 1, 2]) p.cyl(mat('#dfe6e8', 0.3), 0.009, 0.002, right - 0.018 - k * 0.032, top + 0.002, (back + front) / 2);
  p.box(mat('#6fc3e8', 0.2), edge.x0 + 0.04, edge.x0 + 0.1, top - 0.001, top + 0.0012, front - 0.02, front - 0.016);
  p.cyl(M.steel, 0.008, 0.07, p.w / 2, edge.y - 0.03, front + 0.025).rotation.x = 1.25;
  p.leaf('up', [edge.x0, edge.x1, y + 0.026, top - 0.012], front + 0.002, () => slab(p, SEAT, { ...edge, z0: front + 0.002 }, y + 0.026, top - 0.012));
}

/** Two buttons on something flat */
const button = (p: Piece, y: number, z: number) => {
  for (const [a, b] of [[-0.036, 0.008], [0.012, 0.036]]) p.box(M.steel, p.w / 2 + a, p.w / 2 + b, y - 0.001, y + 0.003, z - 0.018, z + 0.018, 0.001);
};
/** Glass plate on the wall, with two buttons */
function plate(p: Piece, y: number, z: number) {
  const c = p.w / 2;
  p.box(M.white, c - 0.12, c + 0.12, y - 0.075, y + 0.075, z, z + 0.007, 0.002);
  for (const [a, b] of [[c - 0.1, c + 0.02], [c + 0.03, c + 0.1]]) p.box(M.steel, a, b, y - 0.022, y + 0.022, z + 0.006, z + 0.01, 0.002);
}
/** Pan that hangs from what is at z, with its top at y */
const hanging = (p: Piece, z: number, y: number): Ring[] => [
  wide(p, 0.09, y - 0.315, z, p.d - 0.2), wide(p, 0.145, y - 0.3, z, p.d - 0.11), wide(p, 0.168, y - 0.24, z, p.d - 0.045), wide(p, 0.177, y - 0.15, z, p.d - 0.01), wide(p, 0.18, y, z, p.d),
];
/** Pan closed down to the floor, with nothing in sight on its sides */
const standing = (p: Piece, z: number, y: number): Ring[] => [
  wide(p, 0.158, 0.001, z, p.d - 0.075), wide(p, 0.164, 0.03, z, p.d - 0.065), wide(p, 0.175, y * 0.6, z, p.d - 0.02), wide(p, 0.18, y, z, p.d),
];
/** Top of a pan */
const PAN = 0.394;

/** Toilets by design. Of the ones with their cistern in the wall, the size goes up to the lid. */
export const TOILETS: Record<string, Constructor> = {
  /** With a thin cistern on the pan, as wide as it */
  classic(p, m, h) {
    pan(p, m, standing(p, 0, PAN), true, 0.15);
    const c = mat(m.color!, 0.12);
    slab(p, c, wide(p, 0.18, 0, 0, 0.16), PAN - 0.012, h - 0.026, { front: 12, back: 40 });
    slab(p, c, wide(p, 0.183, 0, 0, 0.163), h - 0.024, h - 0.003, { front: 12, back: 40 });
    button(p, h - 0.003, 0.08);
  },
  /** In one piece, with a low cistern */
  'one-piece'(p, m, h) {
    pan(p, m, standing(p, 0, PAN), true, 0.17);
    const c = mat(m.color!, 0.12);
    body(p, c, [wide(p, 0.179, PAN - 0.02, 0, 0.21), wide(p, 0.179, PAN + 0.01, 0, 0.19), wide(p, 0.178, h - 0.03, 0, 0.175), wide(p, 0.176, h - 0.012, 0, 0.172), wide(p, 0.166, h - 0.003, 0.008, 0.162)], { front: 7, back: 40, end: true });
    button(p, h - 0.003, 0.09);
  },
  /** On the floor and against the wall, with its cistern inside it */
  'back-to-wall'(p, m, h) {
    pan(p, m, standing(p, 0, h - SEATS.plain), true);
    plate(p, 1, 0);
  },
  /** Hung from the wall, with its cistern inside it */
  hung(p, m, h) {
    pan(p, m, hanging(p, 0, h - SEATS.plain), true);
    plate(p, 1, 0);
  },
  /** The same, on a low wall built in front of the one there is, with its own colour or the finish of that wall */
  panel(p, m, h) {
    const c = mat(m.color!, 0.45);
    if (m.likeWall) p.box(c, 0, p.w, 0, h, 0, 0.15).userData.wall = true;
    else {
      p.box(c, 0, p.w, 0, h - 0.02, 0, 0.15);
      p.box(c, -0.004, p.w + 0.004, h - 0.018, h, 0, 0.156, 0.002);
    }
    pan(p, m, hanging(p, 0.15, PAN), true);
    plate(p, h - 0.17, 0.15);
  },
};
/** Whether it has a part that can be finished like the wall behind it */
export const canBeLikeWall = (m: Pick<Furniture, 'type' | 'shape'> & { design?: unknown }) => m.type === 'toilet' && m.design === 'panel' && !m.shape;

/** What a wall is finished with, and the skirting board of its room if it has one */
export interface WallFinish {
  wall: THREE.Material;
  skirting?: THREE.Material;
  /** Height of the skirting board */
  height?: number;
}
/** Puts the finish of the wall, with its pattern where it would be on it, on the parts of a piece that go like it. `g` is the piece, already in its place. */
export function dressAsWall(g: THREE.Object3D, { wall, skirting, height = SKIRTING }: WallFinish) {
  g.updateMatrixWorld(true);
  const parts: THREE.Mesh[] = [];
  g.traverse((o) => void (o instanceof THREE.Mesh && o.userData.wall && parts.push(o)));
  for (const o of parts) {
    o.material = wall;
    const [at, n] = [o.geometry.getAttribute('position'), o.geometry.getAttribute('normal')];
    const uv = new Float32Array(at.count * 2);
    const [q, k] = [new THREE.Vector3(), new THREE.Vector3()];
    const turned = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < at.count; i++) {
      q.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
      k.fromBufferAttribute(n, i).applyMatrix3(turned);
      const up = Math.abs(k.y) > 0.7;
      uv.set([up || Math.abs(k.z) > Math.abs(k.x) ? q.x : q.z, up ? q.z : q.y], 2 * i);
    }
    o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!skirting) continue;
    // As the one of the wall, in front of it and on its sides
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox!.clone().translate(o.position);
    const board = new THREE.Mesh(new THREE.BoxGeometry(max.x - min.x + 0.024, height, max.z - min.z + 0.012), skirting);
    board.position.set((min.x + max.x) / 2, min.y + height / 2, (min.z + max.z + 0.012) / 2);
    board.castShadow = board.receiveShadow = true;
    o.parent!.add(board);
  }
}

/** Bidets by design */
export const BIDETS: Record<string, Constructor> = {
  floor(p, m, h) {
    pan(p, m, standing(p, 0, h), false);
    tap(p, M.steel, p.w / 2, h, 0.07, 0.09, 0.11);
  },
  hung(p, m, h) {
    pan(p, m, hanging(p, 0, h), false);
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
