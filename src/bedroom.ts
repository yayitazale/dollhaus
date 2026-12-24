import * as THREE from 'three';
import { bar, cushion } from './fitted-furniture';
import { M, Piece } from './fixtures';
import { mat } from './paint';
import { BED_FRAME } from './resize';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

/** Thickness of a mattress */
const MATTRESS = 0.22;
/** From this width on, two people sleep in it */
const FOR_TWO = 1.2;

/** Where the mattress goes inside its frame: x0, x1, z0, z1 */
function hollow(p: Piece, m: Furniture): [number, number, number, number] {
  const { side, head, foot } = BED_FRAME[m.design as string];
  return [side, p.w - side, head, p.d - foot];
}

/** Mattress from `y` up, with its duvet and its pillows */
function bedding(p: Piece, m: Furniture, [x0, x1, z0, z1]: [number, number, number, number], y: number, thick = MATTRESS) {
  const cover = mat((m.cover as string | undefined) ?? '#e6dfd3', 0.95);
  const sheet = mat('#f4f1ea', 0.95);
  const top = y + thick;
  p.box(sheet, x0, x1, y, top, z0, z1, 0.05);
  // The duvet hangs a little over the sides, above the frame
  const fold = z0 + 0.62;
  p.box(cover, x0 - 0.012, x1 + 0.012, y + thick * 0.45, top + 0.045, fold, z1 + 0.012, 0.045);
  p.box(sheet, x0 - 0.008, x1 + 0.008, top - 0.03, top + 0.06, fold - 0.02, fold + 0.24, 0.03);
  const n = x1 - x0 < FOR_TWO ? 1 : 2;
  const each = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const c = x0 + (i + 0.5) * each;
    const width = Math.min(0.72, each - 0.08);
    cushion(p, sheet, c, top - 0.06, z0 + 0.24, width, 0.42, -1.2);
    cushion(p, cover, c, top - 0.005, z0 + 0.36, width * 0.86, 0.34, -1.1);
  }
}

/** Designs with one side different from the other, which can be made for either hand */
export const HANDED = new Set(['daybed', 'bunk', 'chaise']);
/** The same piece seen in a mirror, if it is made for the other hand */
export function handed(p: Piece, m: Furniture): Piece {
  if (!m.mirror) return p;
  const q = new Piece(p.w, p.d);
  q.g = p.g;
  const { box } = q;
  q.box = (material, x0, x1, ...rest) => box.call(q, material, p.w - x1, p.w - x0, ...rest);
  return q;
}

/** Upright pieces spread between two points, both ends included, no further apart than `step` */
const spread = (a: number, b: number, step: number) => {
  const n = Math.max(1, Math.ceil((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};

/** Steel tube that goes up, turns two rounded corners and comes down */
function hoop(p: Piece, material: THREE.Material, x0: number, x1: number, h: number, z: number, r: number) {
  const bend = 0.12;
  const v = (x: number, y: number) => new THREE.Vector3(x, y, z);
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(v(x0, 0), v(x0, h - bend)));
  path.add(new THREE.QuadraticBezierCurve3(v(x0, h - bend), v(x0, h), v(x0 + bend, h)));
  path.add(new THREE.LineCurve3(v(x0 + bend, h), v(x1 - bend, h)));
  path.add(new THREE.QuadraticBezierCurve3(v(x1 - bend, h), v(x1, h), v(x1, h - bend)));
  path.add(new THREE.LineCurve3(v(x1, h - bend), v(x1, 0)));
  p.add(new THREE.TubeGeometry(path, 96, r, 12), material);
}

/** Beds by design. They fill the size they are given: the mattress is what the frame leaves free. */
export const BEDS: Record<string, Constructor> = {
  /** Low deck that sticks out around the mattress, on a plinth that is not seen */
  platform(p, m, h) {
    const c = mat(m.color!, 0.6);
    p.box(mat('#2b2724', 0.9), 0.16, p.w - 0.16, 0, 0.12, 0.05, p.d - 0.2);
    p.box(c, 0, p.w, 0.12, 0.19, 0, p.d, 0.012);
    p.box(c, 0, p.w, 0.19, h, 0, 0.035, 0.01);
    bedding(p, m, hollow(p, m), 0.19);
  },
  /** Four posts, and a headboard of upright slats between two rails */
  slats(p, m, h) {
    const c = mat(m.color!, 0.55);
    const post = 0.045;
    for (const x of [0, p.w - post]) {
      p.box(c, x, x + post, 0, h, 0, post, 0.008);
      p.box(c, x, x + post, 0, 0.4, p.d - post, p.d, 0.008);
      p.box(c, x + 0.008, x + post - 0.008, 0.22, 0.36, post, p.d - post);
    }
    p.box(c, post, p.w - post, 0.22, 0.36, p.d - 0.035, p.d - 0.01);
    p.box(c, post, p.w - post, h - 0.09, h - 0.02, 0.008, 0.037, 0.006);
    p.box(c, post, p.w - post, 0.34, 0.41, 0.008, 0.037, 0.006);
    for (const x of spread(post, p.w - post, 0.1).slice(1, -1)) p.box(c, x - 0.014, x + 0.014, 0.4, h - 0.08, 0.013, 0.032);
    bedding(p, m, hollow(p, m), 0.27);
  },
  /** All in fabric, with a headboard of upright channels */
  upholstered(p, m, h) {
    const c = mat(m.color!, 0.95);
    const n = Math.max(3, Math.round(p.w / 0.22));
    const a = p.w / n;
    p.box(c, 0.005, p.w - 0.005, 0.06, h - 0.015, 0, 0.05, 0.02);
    for (let i = 0; i < n; i++) p.box(c, i * a, (i + 1) * a, 0.08, h, 0.02, 0.115, 0.04);
    p.box(c, 0, p.w, 0.08, 0.34, 0.1, p.d, 0.035);
    for (const x of [0.09, p.w - 0.09]) for (const z of [0.09, p.d - 0.09]) p.cyl(M.black, 0.022, 0.09, x, 0.045, z);
    bedding(p, m, hollow(p, m), 0.27);
  },
  /** Closed base with two drawers on each side */
  storage(p, m, h) {
    const c = mat(m.color!, 0.5);
    const gap = mat('#2b2724', 0.9);
    p.box(c, 0, p.w, 0, h, 0, 0.035, 0.006);
    p.box(gap, 0.05, p.w - 0.05, 0, 0.05, 0.035, p.d - 0.05);
    p.box(gap, 0.018, p.w - 0.018, 0.05, 0.355, 0.035, p.d - 0.018);
    p.box(c, 0, p.w, 0.355, 0.375, 0.035, p.d);
    p.box(c, 0, p.w, 0.05, 0.351, p.d - 0.018, p.d);
    const half = (p.d - 0.018 - 0.035) / 2;
    for (const x of [0, p.w - 0.018])
      for (const i of [0, 1]) {
        const z = 0.035 + i * half;
        p.box(c, x, x + 0.018, 0.055, 0.351, z + 0.003, z + half - 0.003);
        // Hollow to pull from, along the top edge
        const mid = z + half / 2;
        p.box(gap, x ? x + 0.016 : -0.001, x ? p.w + 0.001 : 0.002, 0.318, 0.335, mid - 0.08, mid + 0.08);
      }
    bedding(p, m, hollow(p, m), 0.365);
  },
  /** Two hoops of steel tube, with thin rods at the head */
  steel(p, m, h) {
    const c = mat(m.color!, 0.35, 0.55);
    const r = 0.016;
    const foot = 0.62;
    for (const [z, height] of [[r, h - r], [p.d - r, foot - r]]) {
      hoop(p, c, r, p.w - r, height, z, r);
      bar(p, c, [r, 0.3, z], [p.w - r, 0.3, z], 0.012);
      bar(p, c, [r, height - 0.16, z], [p.w - r, height - 0.16, z], 0.009);
      for (const x of spread(r, p.w - r, 0.16).slice(1, -1)) bar(p, c, [x, 0.3, z], [x, height - 0.16, z], 0.006);
    }
    for (const x of [0.02, p.w - 0.02]) p.box(c, x - 0.012, x + 0.012, 0.27, 0.32, r, p.d - r);
    bedding(p, m, hollow(p, m), 0.3);
  },
  /** Four tall posts joined at the top */
  canopy(p, m, h) {
    const c = mat(m.color!, 0.55);
    const post = 0.055;
    for (const x of [0, p.w - post]) {
      for (const z of [0, p.d - post]) p.box(c, x, x + post, 0, h, z, z + post, 0.006);
      p.box(c, x + 0.005, x + post - 0.005, h - 0.05, h - 0.002, post, p.d - post);
      p.box(c, x + 0.008, x + post - 0.008, 0.2, 0.35, post, p.d - post);
    }
    for (const z of [0, p.d - post]) p.box(c, post, p.w - post, h - 0.05, h - 0.002, z + 0.005, z + post - 0.005);
    p.box(c, post, p.w - post, 0.2, 0.35, p.d - post + 0.008, p.d - 0.008);
    p.box(c, post, p.w - post, 0.2, 1.05, 0.012, 0.042);
    bedding(p, m, hollow(p, m), 0.26);
  },
  /** Closed on three sides, with another bed that comes out from under it */
  daybed(whole, m, h) {
    const p = handed(whole, m);
    const c = mat(m.color!, 0.55);
    const b = 0.028;
    for (const z of [0, p.d - b]) p.box(c, 0, p.w, 0, h, z, z + b, 0.006);
    p.box(c, 0, b, 0.05, h, b, p.d - b);
    p.box(c, b, p.w, 0.31, 0.36, b, p.d - b);
    p.box(mat('#2b2724', 0.9), b, p.w - 0.03, 0.02, 0.31, b, p.d - b);
    p.box(c, p.w - 0.025, p.w - 0.005, 0.03, 0.303, b + 0.006, p.d - b - 0.006, 0.004);
    for (const z of [p.d * 0.3, p.d * 0.7]) p.box(M.black, p.w - 0.006, p.w, 0.2, 0.215, z - 0.07, z + 0.07);
    bedding(whole, m, hollow(whole, m), 0.36, 0.18);
  },
  /** Two beds, one above the other, with a ladder at the foot */
  bunk(whole, m, h) {
    const p = handed(whole, m);
    const c = mat(m.color!, 0.55);
    const post = 0.05;
    const beds = [0.26, h - 0.52];
    for (const x of [0, p.w - post]) for (const z of [0, p.d - post]) p.box(c, x, x + post, 0, h, z, z + post, 0.008);
    for (const y of beds) {
      for (const x of [0.01, p.w - post + 0.01]) p.box(c, x, x + 0.03, y - 0.04, y + 0.08, post, p.d - post);
      for (const z of [0.01, p.d - post + 0.01]) p.box(c, post, p.w - post, y - 0.04, y + 0.08, z, z + 0.03);
      p.box(c, post, p.w - post, y - 0.03, y, post, p.d - post);
      bedding(whole, m, hollow(whole, m), y, 0.15);
    }
    // Rails so as not to fall from the upper one
    for (const y of [h - 0.2, h - 0.08]) {
      for (const x of [0.012, p.w - post + 0.012]) p.box(c, x, x + 0.026, y, y + 0.06, post, p.d - post);
      p.box(c, post, p.w - post, y, y + 0.06, 0.012, 0.038);
    }
    p.box(c, post, p.w - 0.42, h - 0.08, h - 0.02, p.d - 0.038, p.d - 0.012);
    const ladder = [p.w - 0.42, p.w - post];
    p.box(c, ladder[0], ladder[0] + 0.035, 0, h, p.d - 0.035, p.d, 0.006);
    for (const y of spread(0.26, beds[1], 0.26).slice(0, -1)) p.box(c, ladder[0], ladder[1], y - 0.015, y + 0.015, p.d - 0.045, p.d - 0.002, 0.006);
  },
};

/** Drawer fronts one above the other on a body, with a shadow between them */
function drawers(p: Piece, c: THREE.Material, n: number, y0: number, y1: number) {
  const gap = mat('#2b2724', 0.9);
  p.box(c, 0, p.w, y0, y1, 0, p.d - 0.022, 0.004);
  p.box(gap, 0.004, p.w - 0.004, y0 + 0.004, y1 - 0.004, p.d - 0.022, p.d - 0.018);
  const a = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    p.box(c, 0.002, p.w - 0.002, y0 + i * a + 0.002, y0 + (i + 1) * a - 0.002, p.d - 0.018, p.d, 0.003);
    p.add(new THREE.SphereGeometry(0.011, 16, 12), M.black, p.w / 2, y0 + (i + 0.5) * a, p.d + 0.007);
  }
}

/** Nightstands by design */
export const NIGHTSTANDS: Record<string, Constructor> = {
  /** Open cube with a shelf */
  cube(p, m, h) {
    const c = mat(m.color!, 0.55);
    const b = 0.02;
    for (const x of [0, p.w - b]) p.box(c, x, x + b, 0, h, 0, p.d);
    p.box(c, b, p.w - b, 0.03, h, 0, 0.012);
    for (const y of [0.03, h * 0.5, h - b]) p.box(c, b, p.w - b, y, y + b, 0.012, p.d);
  },
  /** One drawer on four legs that open outwards */
  drawer(p, m, h) {
    const c = mat(m.color!, 0.55);
    const low = h - Math.min(0.2, h * 0.42);
    drawers(p, c, 1, low, h);
    for (const [x, sx] of [[0.05, 1], [p.w - 0.05, -1]]) for (const [z, sz] of [[0.05, 1], [p.d - 0.05, -1]]) bar(p, c, [x - sx * 0.03, 0, z - sz * 0.03], [x, low + 0.01, z], 0.01, 0.015);
  },
  /** Two drawers down to a recessed plinth */
  'two-drawers'(p, m, h) {
    p.box(mat('#2b2724', 0.9), 0.02, p.w - 0.02, 0, 0.05, 0, p.d - 0.04);
    drawers(p, mat(m.color!, 0.55), 2, 0.05, h);
  },
  /** Round top on a central leg */
  round(p, m, h) {
    const c = mat(m.color!, 0.5);
    const [x, z] = [p.w / 2, p.d / 2];
    const r = Math.min(x, z);
    p.cyl(c, r, 0.022, x, h - 0.011, z);
    p.cyl(c, 0.02, h - 0.03, x, h / 2, z);
    p.cyl(c, r * 0.62, 0.018, x, 0.009, z);
  },
};

/** Shelf fixed to the wall, with a drawer under it */
export const wallNightstand: Constructor = (p, m, h) => drawers(p, mat(m.color!, 0.55), 1, 0, h);
