import * as THREE from 'three';
import { bar, cushion } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { mat } from './paint';
import { rod, tube, type P3 } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const legsOf = (m: Furniture, def = m.color!) => (m.legs as string | undefined) ?? def;

/** Slats side by side from `a` to `b`, with a gap between them: where each one starts and ends */
function slats(a: number, b: number, width: number, gap = 0.011): [number, number][] {
  const n = Math.max(1, Math.round((b - a + gap) / (width + gap)));
  const each = (b - a + gap) / n;
  return Array.from({ length: n }, (_, i) => [a + i * each, a + (i + 1) * each - gap]);
}

/** Top of slats inside a frame */
function slattedTop(p: Piece, wood: THREE.Material, h: number, edge: number) {
  const thick = 0.026;
  for (const z of [0, p.d - edge]) p.box(wood, 0, p.w, h - thick, h, z, z + edge, 0.004);
  for (const x of [0, p.w - edge]) p.box(wood, x, x + edge, h - thick, h - 0.0005, edge, p.d - edge, 0.004);
  for (const [z0, z1] of slats(edge + 0.008, p.d - edge - 0.008, 0.07)) p.box(wood, edge, p.w - edge, h - thick + 0.002, h - 0.001, z0, z1, 0.003);
  // What holds the slats from below, so the floor is not seen through them all along
  for (const x of [p.w * 0.33, p.w * 0.67]) p.box(wood, x - 0.025, x + 0.025, h - thick - 0.022, h - thick + 0.002, edge, p.d - edge);
}

/** Tables for the terrace. They fill the size they are given. */
export const outdoorTable: Constructor = (p, m, h) => {
  const leg = mat(legsOf(m), 0.6);
  slattedTop(p, mat(m.color!, 0.65), h, 0.075);
  const a = 0.065;
  for (const x of [0.006, p.w - a - 0.006]) for (const z of [0.006, p.d - a - 0.006]) p.box(leg, x, x + a, 0, h - 0.026, z, z + a, 0.006);
  for (const z of [0.02, p.d - 0.045]) p.box(leg, a, p.w - a, h - 0.095, h - 0.026, z, z + 0.025);
  for (const x of [0.02, p.w - 0.045]) p.box(leg, x, x + 0.025, h - 0.095, h - 0.026, a, p.d - a);
};

export const outdoorLowTable: Constructor = (p, m, h) => {
  const leg = mat(legsOf(m), 0.45, 0.3);
  slattedTop(p, mat(m.color!, 0.65), h, 0.055);
  const r = 0.012;
  // A closed loop of tube on each side
  for (const x of [0.09, p.w - 0.09]) {
    tube(p, leg, [[x, h - 0.04, 0.05], [x, r, 0.05], [x, r, p.d - 0.05], [x, h - 0.04, p.d - 0.05]], r, 0.06);
    bar(p, leg, [x, h - 0.038, 0.05], [x, h - 0.038, p.d - 0.05], r);
  }
};

/** Small round table of painted steel: a tray on four bent rods tied by a ring */
export const bistroTable: Constructor = (p, m, h) => {
  const r = p.w / 2;
  const c = mat(m.color!, 0.5, 0.15);
  const leg = mat(legsOf(m), 0.5, 0.15);
  p.cyl(c, r - 0.006, 0.008, r, h - 0.012, r);
  p.add(new THREE.TorusGeometry(r - 0.009, 0.009, 10, 64), c, r, h - 0.009, r).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 2 + 0.25) * Math.PI;
    const at = (d: number, y: number): P3 => [r + Math.cos(a) * d, y, r + Math.sin(a) * d];
    rod(p, leg, [at(r * 0.72, 0.004), at(r * 0.45, h * 0.28), at(r * 0.24, h * 0.55), at(r * 0.4, h * 0.82), at(r * 0.7, h - 0.018)], 0.0095);
  }
  p.add(new THREE.TorusGeometry(r * 0.24 + 0.006, 0.008, 10, 40), leg, r, h * 0.55, r).rotation.x = Math.PI / 2;
};

const SEAT = 0.45;

/** Chairs for the terrace, by design */
export const OUTDOOR_CHAIRS: Record<string, Constructor> = {
  /** Two crossed frames of flat steel with wooden slats */
  folding(p, m, h) {
    const wood = mat(m.color!, 0.6);
    const steel = mat(legsOf(m, '#2a2a2b'), 0.45, 0.4);
    const front = p.d - 0.02;
    // The long frame goes from the front feet to the top of the back
    const long = (y: number) => front - (y / h) * (front - 0.02);
    const short = (y: number) => 0.045 + (y / SEAT) * (front - 0.07);
    // They turn on a pin where they cross
    const cross = (front - 0.045) / ((front - 0.02) / h + (front - 0.07) / SEAT);
    for (const s of [0, 1]) {
      const at = (inset: number) => (s ? p.w - inset : inset);
      bar(p, steel, [at(0.012), 0, long(0)], [at(0.012), h - 0.01, long(h - 0.01)], 0.0105);
      bar(p, steel, [at(0.034), 0, short(0)], [at(0.034), SEAT - 0.012, short(SEAT - 0.012)], 0.0105);
      p.cyl(steel, 0.014, 0.03, at(0.022), cross, long(cross)).rotation.z = Math.PI / 2;
      p.box(steel, at(0.012) - 0.006, at(0.012) + 0.006, SEAT - 0.028, SEAT - 0.014, 0.1, front - 0.01, 0.003);
    }
    bar(p, steel, [0.012, 0.09, long(0.09)], [p.w - 0.012, 0.09, long(0.09)], 0.008);
    bar(p, steel, [0.034, 0.07, short(0.07)], [p.w - 0.034, 0.07, short(0.07)], 0.008);
    for (const [z0, z1] of slats(0.1, front, 0.045, 0.012)) p.box(wood, 0.006, p.w - 0.006, SEAT - 0.014, SEAT + 0.004, z0, z1, 0.005);
    const lean = Math.atan2(front - 0.02, h);
    for (const y of [h - 0.055, h - 0.145]) {
      const o = p.box(wood, 0.006, p.w - 0.006, -0.036, 0.036, -0.008, 0.008, 0.005);
      o.position.set(p.w / 2, y, long(y) + 0.016);
      o.rotation.x = -lean;
    }
  },
  /** Painted steel rods that are seat and back at once, between two bent tubes */
  stacking(p, m, h) {
    const c = mat(m.color!, 0.45, 0.1);
    const r = 0.011;
    const front = p.d - 0.03;
    for (const s of [0, 1]) {
      const at = (inset: number) => (s ? p.w - inset : inset);
      tube(p, c, [[at(r + 0.002), 0, p.d - r - 0.002], [at(0.03), SEAT - 0.012, front - 0.03], [at(0.03), SEAT - 0.03, 0.12], [at(0.045), h - 0.012, 0.014], [p.w / 2, h - 0.012, 0.014]], r, 0.07);
      bar(p, c, [at(r + 0.002), 0, 0.014], [at(0.03), SEAT - 0.03, 0.15], r);
    }
    bar(p, c, [0.026, SEAT - 0.06, front - 0.022], [p.w - 0.026, SEAT - 0.06, front - 0.022], 0.009);
    bar(p, c, [0.03, SEAT - 0.032, 0.14], [p.w - 0.03, SEAT - 0.032, 0.14], 0.009);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const x = 0.06 + ((p.w - 0.12) * i) / (n - 1);
      tube(p, c, [[x, SEAT - 0.06, front - 0.018], [x, SEAT - 0.004, front - 0.012], [x, SEAT - 0.02, 0.125], [x, h - 0.012, 0.016]], 0.0055, 0.06);
    }
  },
};

/** Deep armchair for outside: a frame with cords at the sides and thick cushions */
export const outdoorArmchair: Constructor = (p, m, h) => {
  const fabric = mat(m.color!, 0.95);
  const wood = mat(legsOf(m, '#a9845a'), 0.6);
  const cord = mat('#d9d2c3', 0.95);
  const a = 0.045;
  const arm = 0.56;
  for (const x of [0.012, p.w - a - 0.012]) {
    for (const z of [0.03, p.d - a - 0.01]) p.box(wood, x, x + a, 0, arm - 0.026, z, z + a, 0.006);
    p.box(wood, x - 0.012, x + a + 0.012, arm - 0.028, arm, 0, p.d, 0.008);
    p.box(wood, x + 0.006, x + a - 0.006, 0.2, 0.25, 0.03 + a, p.d - a - 0.01, 0.004);
    for (let z = 0.105; z < p.d - a - 0.03; z += 0.032) bar(p, cord, [x + a / 2, 0.225, z], [x + a / 2, arm - 0.02, z], 0.0045);
  }
  for (const z of [0.036, p.d - a - 0.004]) p.box(wood, a, p.w - a, 0.2, 0.25, z, z + 0.032, 0.004);
  p.box(wood, a, p.w - a, h - 0.13, h - 0.08, 0.012, 0.044, 0.006);
  for (const x of [0.07, p.w - 0.07 - 0.032]) p.box(wood, x, x + 0.032, 0.2, h - 0.08, 0.012, 0.044, 0.006);
  for (const [z0, z1] of slats(0.07, p.d - 0.06, 0.06, 0.03)) p.box(wood, a, p.w - a, 0.24, 0.258, z0, z1);
  p.box(fabric, 0.068, p.w - 0.068, 0.258, 0.4, 0.06, p.d - 0.012, 0.045);
  const back = p.box(fabric, 0.072, p.w - 0.072, 0.385, h, 0.055, 0.19, 0.05);
  back.rotation.x = -0.12;
  back.position.z += 0.025;
};

/** Cloth that follows a line seen from the side, as [z, y], between two x */
function sling(p: Piece, material: THREE.Material, line: [number, number][], x0: number, x1: number, thick = 0.006) {
  const path = new THREE.CatmullRomCurve3(line.map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'centripetal').getPoints(36);
  const s = new THREE.Shape();
  path.forEach((q, i) => s[i ? 'lineTo' : 'moveTo'](q.x, q.y));
  path.reverse().forEach((q) => s.lineTo(q.x, q.y - thick));
  // Drawn in z and y, and pulled along x
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false });
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  return p.add(g, material);
}

/** Loungers by design. The head is at the back. */
export const LOUNGERS: Record<string, Constructor> = {
  /** Slatted wood with its back raised, two wheels at the head and a thin mattress */
  wheels(p, m, h) {
    const fabric = mat(m.color!, 0.95);
    const wood = mat(legsOf(m, '#a9845a'), 0.6);
    const bed = 0.31;
    const hinge = p.d * 0.4;
    for (const x of [0.02, p.w - 0.055]) {
      p.box(wood, x, x + 0.035, bed - 0.075, bed, 0.04, p.d, 0.006);
      p.box(wood, x, x + 0.035, 0, bed - 0.07, p.d - 0.16, p.d - 0.1, 0.006);
      p.box(wood, x, x + 0.035, 0.09, bed - 0.07, 0.13, 0.19, 0.006);
    }
    for (const x of [0.008, p.w - 0.008]) {
      const wheel = p.cyl(wood, 0.115, 0.024, x + Math.sign(p.w / 2 - x) * 0.006, 0.115, 0.16);
      wheel.rotation.z = Math.PI / 2;
      p.cyl(M.steel, 0.022, 0.03, x + Math.sign(p.w / 2 - x) * 0.006, 0.115, 0.16).rotation.z = Math.PI / 2;
    }
    bar(p, M.steel, [0.02, 0.115, 0.16], [p.w - 0.02, 0.115, 0.16], 0.009);
    for (const [z0, z1] of slats(hinge, p.d - 0.005, 0.065, 0.016)) p.box(wood, 0.055, p.w - 0.055, bed - 0.022, bed - 0.002, z0, z1, 0.003);
    p.box(wood, 0.055, p.w - 0.055, bed - 0.07, bed - 0.022, p.d - 0.03, p.d - 0.005);
    // The back turns on the hinge: everything in it is placed lying down and then raised
    const rise = h - bed - 0.05;
    const length = Math.hypot(hinge - 0.05, rise);
    const tilt = Math.atan2(rise, hinge - 0.05);
    const raised = (material: THREE.Material, x0: number, x1: number, u0: number, u1: number, v0: number, v1: number, r: number) => {
      const o = p.box(material, x0, x1, v0, v1, -u1, -u0, r);
      const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
      o.position.set((x0 + x1) / 2, bed + u * Math.sin(tilt) + v * Math.cos(tilt), hinge - u * Math.cos(tilt) + v * Math.sin(tilt));
      o.rotation.x = tilt;
    };
    for (const x of [0.06, p.w - 0.09]) raised(wood, x, x + 0.03, 0, length, -0.045, -0.018, 0.004);
    for (const [u0, u1] of slats(0.03, length, 0.065, 0.016)) raised(wood, 0.06, p.w - 0.06, u0, u1, -0.02, 0, 0.003);
    for (const x of [0.09, p.w - 0.09]) bar(p, wood, [x, bed - 0.04, hinge - 0.1 - (hinge - 0.2) * 0.75], [x, bed + rise * 0.55, hinge - (hinge - 0.05) * 0.55], 0.011);
    raised(fabric, 0.065, p.w - 0.065, 0.02, length - 0.005, 0, 0.055, 0.025);
    p.box(fabric, 0.065, p.w - 0.065, bed, bed + 0.055, hinge - 0.02, hinge + (p.d - hinge) * 0.5 - 0.004, 0.025);
    p.box(fabric, 0.065, p.w - 0.065, bed, bed + 0.055, hinge + (p.d - hinge) * 0.5 + 0.004, p.d - 0.02, 0.025);
  },
  /** Folding deckchair: two crossed wooden frames and a striped canvas that hangs between them */
  canvas(p, m, h) {
    const wood = mat(legsOf(m, '#b08d62'), 0.6);
    const white = mat('#f1ece1', 0.95);
    const cloth = mat(m.color!, 0.95);
    const low = 0.37;
    const [top, end]: [P3, P3] = [[0, h - 0.018, 0.03], [0, low, p.d - 0.03]];
    for (const s of [0, 1]) {
      const at = (inset: number) => (s ? p.w - inset : inset);
      bar(p, wood, [at(0.016), 0.012, p.d - 0.13], [at(0.016), top[1], top[2]], 0.0155);
      bar(p, wood, [at(0.05), 0.012, 0.2], [at(0.05), end[1], end[2]], 0.0155);
      // The strut that sets how far it lies back
      bar(p, wood, [at(0.034), 0.06, 0.235], [at(0.034), h * 0.6, 0.03 + (p.d - 0.16) * 0.4], 0.01);
    }
    bar(p, wood, [0.016, top[1], top[2]], [p.w - 0.016, top[1], top[2]], 0.0165);
    bar(p, wood, [0.05, end[1], end[2]], [p.w - 0.05, end[1], end[2]], 0.0165);
    bar(p, wood, [0.016, 0.06, p.d - 0.16], [p.w - 0.016, 0.06, p.d - 0.16], 0.012);
    bar(p, wood, [0.034, 0.06, 0.235], [p.w - 0.034, 0.06, 0.235], 0.012);
    const line: [number, number][] = [[top[2] - 0.016, top[1] - 0.02], [top[2], top[1] + 0.018], [p.d * 0.3, h * 0.62], [p.d * 0.56, 0.27], [p.d * 0.78, 0.25], [end[2], end[1] + 0.018], [end[2] + 0.017, end[1] - 0.016]];
    const n = 7;
    const [x0, x1] = [0.075, p.w - 0.075];
    for (let i = 0; i < n; i++) sling(p, i % 2 ? white : cloth, line, x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n);
    cushion(p, cloth, p.w / 2, h - 0.23, 0.15, p.w - 0.22, 0.17, -0.72);
  },
};
