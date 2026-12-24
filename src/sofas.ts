import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { mat } from './paint';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const seatsOf = (m: Furniture) => Math.max(1, (m.seats as number | undefined) ?? 1);
const legsOf = (m: Furniture, def: string) => (m.legs as string | undefined) ?? def;

/** Seat and back cushions, one of each per person, between `x0` and `x1` */
function cushions(p: Piece, c: THREE.Material, n: number, [x0, x1]: [number, number], seat: { y: number; thick: number; z0: number; z1: number }, back: { top: number; thick: number; lean: number }) {
  const a = (x1 - x0) / n;
  const top = seat.y + seat.thick;
  for (let i = 0; i < n; i++) {
    const [l, r] = [x0 + i * a + 0.004, x0 + (i + 1) * a - 0.004];
    p.box(c, l, r, seat.y, top, seat.z0, seat.z1, Math.min(0.05, seat.thick * 0.4));
    const o = p.box(c, l + 0.006, r - 0.006, top - 0.03, back.top, seat.z0, seat.z0 + back.thick, Math.min(0.06, back.thick * 0.42));
    o.rotation.x = -back.lean;
    o.position.z += 0.02;
  }
}

/** Shape seen from above, given as [x, z], raised between two heights with its edges rounded */
function raised(p: Piece, c: THREE.Material, draw: (s: THREE.Shape) => void, y0: number, y1: number, edge: number) {
  const s = new THREE.Shape();
  draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 5, curveSegments: 20 });
  g.rotateX(Math.PI / 2);
  p.add(g, c, 0, y1 - edge, 0);
}

/** Closed loop of steel tube on one side, seen as [z, y] */
function loop(p: Piece, material: THREE.Material, x: number, z0: number, z1: number, y0: number, y1: number, r: number, bend: number) {
  const v = (z: number, y: number) => new THREE.Vector3(x, y, z);
  const path = new THREE.CurvePath<THREE.Vector3>();
  const corners: [number, number][] = [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
  corners.forEach((k, i) => {
    const [before, after] = [corners[(i + 3) % 4], corners[(i + 1) % 4]];
    const near = (q: [number, number]) => {
      const l = Math.hypot(q[0] - k[0], q[1] - k[1]);
      return v(k[0] + ((q[0] - k[0]) * bend) / l, k[1] + ((q[1] - k[1]) * bend) / l);
    };
    path.add(new THREE.QuadraticBezierCurve3(near(before), v(...k), near(after)));
    const l = Math.hypot(after[0] - k[0], after[1] - k[1]);
    path.add(new THREE.LineCurve3(near(after), v(after[0] + ((k[0] - after[0]) * bend) / l, after[1] + ((k[1] - after[1]) * bend) / l)));
  });
  p.add(new THREE.TubeGeometry(path, 120, r, 12, true), material);
}

/** Sofas and their armchairs by design. `seats`: how many people; with one it is an armchair. */
export const SOFAS: Record<string, Constructor> = {
  /** Slim arms and a wooden frame in sight, on tapered legs */
  nordic(p, m, h) {
    const c = mat(m.color!, 0.95);
    const wood = mat(legsOf(m, '#a9845a'), 0.55);
    const arm = 0.075;
    const xs = p.w > 2 ? [0.1, p.w / 2, p.w - 0.1] : [0.1, p.w - 0.1];
    for (const x of xs) for (const z of [0.12, p.d - 0.12]) bar(p, wood, [x + Math.sign(x - p.w / 2) * 0.03, 0, z + Math.sign(z - p.d / 2) * 0.03], [x, 0.2, z], 0.011, 0.019);
    p.box(wood, 0.03, p.w - 0.03, 0.19, 0.225, 0.05, p.d - 0.04, 0.008);
    p.box(c, 0.01, p.w - 0.01, 0.225, 0.3, 0.03, p.d - 0.03, 0.025);
    for (const x of [0, p.w - arm]) p.box(c, x, x + arm, 0.225, 0.6, 0.04, p.d - 0.02, 0.035);
    const shell = p.box(c, 0.02, p.w - 0.02, 0.24, h - 0.05, 0, 0.1, 0.04);
    shell.rotation.x = -0.08;
    shell.position.z += 0.02;
    cushions(p, c, seatsOf(m), [arm, p.w - arm], { y: 0.3, thick: 0.15, z0: 0.12, z1: p.d }, { top: h - 0.012, thick: 0.16, lean: 0.14 });
  },
  /** Low and wide, with thick arms and a base down to a recessed plinth */
  straight(p, m, h) {
    const c = mat(m.color!, 0.95);
    const arm = 0.2;
    p.box(M.black, 0.06, p.w - 0.06, 0, 0.06, 0.06, p.d - 0.08);
    p.box(c, 0.01, p.w - 0.01, 0.05, 0.27, 0.01, p.d - 0.015, 0.02);
    for (const x of [0, p.w - arm]) p.box(c, x, x + arm, 0.05, 0.56, 0, p.d, 0.035);
    p.box(c, 0.02, p.w - 0.02, 0.05, h - 0.1, 0, 0.2, 0.035);
    cushions(p, c, seatsOf(m), [arm, p.w - arm], { y: 0.265, thick: 0.17, z0: 0.18, z1: p.d - 0.005 }, { top: h - 0.012, thick: 0.2, lean: 0.12 });
  },
  /** Back and arms in one rounded piece that wraps the seat */
  curved(p, m, h) {
    const c = mat(m.color!, 0.95);
    const thick = 0.19;
    const big = Math.min(0.42, p.w * 0.42);
    const inner = big - thick;
    const front = p.d * 0.8;
    p.box(M.black, 0.26, p.w - 0.26, 0, 0.05, 0.26, p.d - 0.26);
    raised(p, c, (s) => {
      s.moveTo(0, front);
      s.lineTo(0, big);
      s.quadraticCurveTo(0, 0, big, 0);
      s.lineTo(p.w - big, 0);
      s.quadraticCurveTo(p.w, 0, p.w, big);
      s.lineTo(p.w, front);
      s.quadraticCurveTo(p.w, front + 0.09, p.w - thick / 2, front + 0.09);
      s.quadraticCurveTo(p.w - thick, front + 0.09, p.w - thick, front);
      s.lineTo(p.w - thick, thick + inner);
      s.quadraticCurveTo(p.w - thick, thick, p.w - big, thick);
      s.lineTo(big, thick);
      s.quadraticCurveTo(thick, thick, thick, thick + inner);
      s.lineTo(thick, front);
      s.quadraticCurveTo(thick, front + 0.09, thick / 2, front + 0.09);
      s.quadraticCurveTo(0, front + 0.09, 0, front);
    }, 0.04, h, 0.065);
    const n = seatsOf(m);
    const [x0, x1] = [thick - 0.03, p.w - thick + 0.03];
    /** Seat from `a` to `b`, round only at the two ends of the sofa */
    const seat = (a: number, b: number, y0: number, y1: number, z0: number, edge: number, ends: [boolean, boolean]) => {
      const [l, r] = ends.map((e) => (e ? 0.24 : 0.02));
      raised(p, c, (s) => {
        s.moveTo(a, z0);
        s.lineTo(b, z0);
        s.lineTo(b, p.d - r);
        s.quadraticCurveTo(b, p.d, b - r, p.d);
        s.lineTo(a + l, p.d);
        s.quadraticCurveTo(a, p.d, a, p.d - l);
        s.lineTo(a, z0);
      }, y0, y1, edge);
    };
    seat(x0, x1, 0.05, 0.27, 0.1, 0.02, [true, true]);
    const a = (x1 - x0) / n;
    for (let i = 0; i < n; i++) seat(x0 + i * a + 0.003, x0 + (i + 1) * a - 0.003, 0.265, 0.43, 0.12, 0.05, [i === 0, i === n - 1]);
  },
  /** A loop of steel tube on each side, with the cushions resting between them */
  tube(p, m, h) {
    const c = mat(m.color!, 0.95);
    const steel = mat(legsOf(m, '#c9cbcc'), 0.2, 0.9);
    const r = 0.014;
    for (const x of [r, p.w - r]) {
      loop(p, steel, x, 0.05, p.d - 0.03, r, 0.58, r, 0.09);
      // Arm pad on the upper stretch
      const pad = p.box(c, x - 0.022, x + 0.022, 0.565, 0.61, 0.2, p.d - 0.17, 0.018);
      pad.position.x = x < p.w / 2 ? 0.022 : p.w - 0.022;
    }
    for (const [y, z] of [[0.23, 0.12], [0.23, p.d - 0.1]]) bar(p, steel, [r, y, z], [p.w - r, y, z], 0.012);
    for (const x of [r, p.w - r]) bar(p, steel, [x, 0.23, 0.06], [x, 0.23, p.d - 0.03], 0.01);
    for (const x of [0.12, p.w - 0.12]) bar(p, steel, [x, 0.23, 0.12], [x, h - 0.16, 0.012], 0.011);
    bar(p, steel, [0.12, h - 0.16, 0.012], [p.w - 0.12, h - 0.16, 0.012], 0.011);
    p.box(M.black, 0.05, p.w - 0.05, 0.236, 0.25, 0.1, p.d - 0.08);
    cushions(p, c, seatsOf(m), [0.05, p.w - 0.05], { y: 0.25, thick: 0.18, z0: 0.06, z1: p.d }, { top: h - 0.012, thick: 0.17, lean: 0.16 });
  },
};

/** Up to where the arm of a chaise longue reaches */
const CHAISE_ARM: Record<string, number> = { plush: 0.98, raised: 0.9 };

/** One module of a sofa, `plush` or `raised` on legs. `module`: `seat`, `left-arm`, `right-arm`, `corner`, `chaise` or `pouf`; left and right are those of whoever looks at it. */
export const sofaModule: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.95);
  const what = (m.module as string | undefined) ?? 'seat';
  const plush = m.design !== 'raised';
  const [w, d] = [p.w, p.d];
  const withArm = what === 'left-arm' || what === 'right-arm' || what === 'chaise';
  const armEnd = what === 'chaise' ? CHAISE_ARM[plush ? 'plush' : 'raised'] : d;
  const pouf = what === 'pouf';
  const lean = (o: THREE.Object3D) => {
    o.rotation.x = -0.1;
    o.position.z += 0.015;
  };
  const right = what === 'right-arm';
  /** The arm goes from the edge inwards, on its side */
  const armBox = (width: number, y0: number, y1: number, r: number) => p.box(c, right ? w - width : 0, right ? w : width, y0, y1, 0, armEnd, r);
  if (plush) {
    const arm = withArm ? 0.24 : 0;
    const side = what === 'corner' ? 0.24 : arm;
    for (const x of [0.12, w - 0.12]) for (const z of [0.12, d - 0.12]) p.cyl(M.black, 0.03, 0.05, x, 0.025, z);
    p.box(c, 0.004, w - 0.004, 0.04, 0.27, 0.004, d - 0.01, 0.035);
    if (pouf) return void p.box(c, 0, w, 0.24, h, 0, d, 0.08);
    // Past the arm, the seat of the chaise longue takes the whole width
    if (what === 'chaise') p.box(c, 0.004, side + 0.12, 0.25, 0.44, armEnd + 0.004, d, 0.07);
    const [x0, x1] = right ? [0, w - side] : [side, w];
    p.box(c, x0 + 0.004, x1 - 0.004, 0.25, 0.44, 0.2, d, 0.07);
    p.box(c, 0, w, 0.2, h - 0.1, 0, 0.24, 0.08);
    lean(p.box(c, x0 + 0.012, x1 - 0.012, 0.4, h - 0.012, 0.13, 0.36, 0.1));
    if (arm) armBox(arm, 0.04, 0.57, 0.08);
    if (what === 'corner') {
      p.box(c, 0, 0.24, 0.2, h - 0.1, 0, d, 0.08);
      p.box(c, 0.13, 0.35, 0.4, h - 0.02, 0.36, d - 0.012, 0.1);
    }
    return;
  }
  const legs = mat(legsOf(m, '#2b2b2b'), 0.5);
  const arm = withArm ? 0.1 : 0;
  const side = what === 'corner' ? 0.1 : arm;
  for (const x of [0.07, w - 0.07]) for (const z of [0.07, d - 0.07]) bar(p, legs, [x, 0, z], [x, 0.17, z], 0.012);
  p.box(c, 0, w, 0.16, 0.27, 0, d - 0.01, 0.02);
  if (pouf) return void p.box(c, 0.004, w - 0.004, 0.26, h, 0.004, d, 0.045);
  if (what === 'chaise') p.box(c, 0.004, side + 0.06, 0.265, 0.43, armEnd + 0.004, d, 0.045);
  const [x0, x1] = right ? [0, w - side] : [side, w];
  p.box(c, x0 + 0.004, x1 - 0.004, 0.265, 0.43, 0.1, d, 0.045);
  p.box(c, 0, w, 0.2, h - 0.08, 0, 0.1, 0.03);
  lean(p.box(c, x0 + 0.008, x1 - 0.008, 0.41, h - 0.01, 0.09, 0.25, 0.05));
  if (arm) armBox(arm, 0.16, 0.6, 0.03);
  if (what === 'corner') {
    p.box(c, 0, 0.1, 0.2, h - 0.08, 0, d, 0.03);
    p.box(c, 0.09, 0.24, 0.41, h - 0.02, 0.25, d - 0.008, 0.05);
  }
};
