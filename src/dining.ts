import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { mat } from './paint';
import type { Constructor } from './furniture';
import type { Furniture, Rect } from './types';

type P3 = [number, number, number];
const legsOf = (m: Furniture, def = m.color!) => (m.legs as string | undefined) ?? def;
const PAIR = [-1, 1];

/** Bent rod that goes smoothly through several points */
function rod(p: Piece, material: THREE.Material, points: P3[], r: number, closed = false) {
  const path = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), closed, 'centripetal');
  return p.add(new THREE.TubeGeometry(path, points.length * 8, r, 10, closed), material);
}

/** Straight stretches of tube with their corners rounded */
function tube(p: Piece, material: THREE.Material, points: P3[], r: number, bend: number) {
  const v = points.map((q) => new THREE.Vector3(...q));
  const towards = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b.clone().sub(a).setLength(Math.min(bend, a.distanceTo(b) / 2)));
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = v[0];
  for (let i = 1; i < v.length; i++) {
    const last = i === v.length - 1;
    const to = last ? v[i] : towards(v[i], v[i - 1]);
    if (from.distanceTo(to) > 1e-4) path.add(new THREE.LineCurve3(from, to));
    if (last) break;
    from = towards(v[i], v[i + 1]);
    path.add(new THREE.QuadraticBezierCurve3(to, v[i], from));
  }
  p.add(new THREE.TubeGeometry(path, points.length * 20, r, 12), material);
}

/** Flat board with the outline of a rounded shape, seen from above. `n` is 2 for an ellipse and more for a squarer one. */
function board(p: Piece, material: THREE.Material, [x0, z0, x1, z1]: Rect, y0: number, y1: number, n: number, edge = 0.006) {
  const s = new THREE.Shape();
  const [a, b] = [(x1 - x0) / 2, (z1 - z0) / 2];
  const at = (k: number, l: number) => Math.sign(k) * Math.abs(k) ** (2 / n) * l;
  for (let i = 0; i < 72; i++) s[i ? 'lineTo' : 'moveTo'](at(Math.cos((i / 36) * Math.PI), a), at(Math.sin((i / 36) * Math.PI), b));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 3 });
  g.rotateX(Math.PI / 2);
  return p.add(g, material, (x0 + x1) / 2, y1 - edge, (z0 + z1) / 2);
}

/** Bent board between two heights, from side to side, with its middle further back */
function bentSlat(p: Piece, material: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number, curve: number, thick = 0.012) {
  const s = new THREE.Shape();
  const c = (x0 + x1) / 2;
  s.moveTo(x0, z);
  s.quadraticCurveTo(c, z - 2 * curve, x1, z);
  s.lineTo(x1, z + thick);
  s.quadraticCurveTo(c, z - 2 * curve + thick, x0, z + thick);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 14 });
  g.rotateX(Math.PI / 2);
  p.add(g, material, 0, y1, 0);
}

/** Clear glass with a little green, thick enough to be seen from above */
const GLASS = new THREE.MeshStandardMaterial({ color: '#c4dad6', roughness: 0.05, transparent: true, opacity: 0.38, depthWrite: false });

const TOP = 0.03;
/** How far in from each end the feet of these tables are */
const trestleAt = (w: number) => Math.min(0.42, w * 0.18);
const columnAt = (w: number) => w * 0.27;

/** Dining tables by design. They fill the size they are given. */
export const TABLES: Record<string, Constructor> = {
  /** Rounded top on four turned legs that get thinner towards the floor */
  tapered(p, m, h) {
    const leg = mat(legsOf(m), 0.55);
    const a = 0.055;
    p.box(mat(m.color!, 0.5), 0, p.w, h - TOP, h, 0, p.d, 0.012);
    for (const x of [a, p.w - a]) for (const z of [a, p.d - a]) bar(p, leg, [x + Math.sign(x - a || -1) * 0.02, 0, z + Math.sign(z - a || -1) * 0.02], [x, h - TOP, z], 0.013, 0.027);
    for (const z of [a, p.d - a]) p.box(leg, a, p.w - a, h - TOP - 0.065, h - TOP, z - 0.011, z + 0.011);
    for (const x of [a, p.w - a]) p.box(leg, x - 0.011, x + 0.011, h - TOP - 0.065, h - TOP, a, p.d - a);
  },
  /** Square legs flush with the corners. `closed` is the length without opening it; the rest is the extension. */
  extending(p, m, h) {
    const leg = mat(legsOf(m), 0.55);
    const a = 0.05;
    p.box(mat(m.color!, 0.5), 0, p.w, h - TOP, h, 0, p.d, 0.004);
    for (const x of [0.004, p.w - a - 0.004]) for (const z of [0.004, p.d - a - 0.004]) p.box(leg, x, x + a, 0, h - TOP, z, z + a, 0.004);
    for (const z of [0.016, p.d - 0.038]) p.box(leg, a, p.w - a, h - TOP - 0.08, h - TOP, z, z + 0.022);
    for (const x of [0.016, p.w - 0.038]) p.box(leg, x, x + 0.022, h - TOP - 0.08, h - TOP, a, p.d - a);
    const joint = m.closed as number;
    if (joint < p.w) p.box(M.black, joint - 0.0012, joint + 0.0012, h - TOP - 0.0005, h + 0.0004, 0.001, p.d - 0.001);
  },
  /** Long rounded top on two fluted columns */
  oval(p, m, h) {
    const c = mat(m.color!, 0.5);
    const leg = mat(legsOf(m), 0.55);
    board(p, c, [0, 0, p.w, p.d], h - TOP, h, 2.5, 0.01);
    const r = Math.min(0.17, p.d * 0.19);
    for (const x of [columnAt(p.w), p.w - columnAt(p.w)]) {
      p.cyl(leg, r - 0.012, h - TOP, x, (h - TOP) / 2, p.d / 2);
      for (let i = 0; i < 20; i++) p.cyl(leg, r * 0.15, h - TOP - 0.03, x + Math.cos((i / 10) * Math.PI) * (r - 0.012), (h - TOP) / 2 + 0.005, p.d / 2 + Math.sin((i / 10) * Math.PI) * (r - 0.012));
    }
  },
  /** A top resting on two trestles */
  trestle(p, m, h) {
    const leg = mat(legsOf(m), 0.55);
    const under = h - TOP;
    p.box(mat(m.color!, 0.5), 0, p.w, under, h, 0, p.d, 0.004);
    for (const side of [0, 1]) {
      const c = side ? p.w - trestleAt(p.w) : trestleAt(p.w);
      p.box(leg, c - 0.03, c + 0.03, under - 0.045, under, 0.06, p.d - 0.06, 0.004);
      for (const z of [0.12, p.d - 0.12]) for (const s of PAIR) bar(p, leg, [c + s * 0.13, 0, z + Math.sign(z - p.d / 2) * 0.05], [c + s * 0.012, under - 0.03, z], 0.015, 0.017);
      const at = 0.013 + 0.117 * 0.72;
      for (const s of PAIR) bar(p, leg, [c + s * at, h * 0.27, 0.085], [c + s * at, h * 0.27, p.d - 0.085], 0.011);
    }
  },
  /** Glass on a frame of steel tube: a rounded arch at each end, joined by two rails */
  tube(p, m, h) {
    const steel = mat(m.color!, 0.22, 0.85);
    const r = 0.016;
    const y = h - 0.012 - r - 0.008;
    const inset = 0.09;
    for (const x of [inset, p.w - inset]) {
      tube(p, steel, [[x, 0.006, 0.07], [x, y, 0.07], [x, y, p.d - 0.07], [x, 0.006, p.d - 0.07]], r, 0.11);
      for (const z of [0.07, p.d - 0.07]) p.cyl(M.black, 0.02, 0.012, x, 0.006, z);
      for (const z of [0.24, p.d - 0.24]) p.cyl(M.black, 0.018, 0.01, x, y + r + 0.004, z);
    }
    for (const z of [0.24, p.d - 0.24]) bar(p, steel, [inset, y, z], [p.w - inset, y, z], 0.012);
    p.box(GLASS, 0, p.w, h - 0.012, h, 0, p.d, 0.005);
  },
};

/** Round top on a turned column with four feet */
export const pedestal: Constructor = (p, m, h) => {
  const r = p.w / 2;
  const leg = mat(legsOf(m), 0.55);
  p.add(new THREE.CylinderGeometry(r, r - 0.012, TOP, 64), mat(m.color!, 0.5), r, h - TOP / 2, r);
  const k = Math.min(1.25, 0.6 + r * 0.8);
  const profile: [number, number][] = [[0, 0.09], [0.062, 0.09], [0.066, 0.2], [0.05, 0.24], [0.062, 0.32], [0.045, 0.46], [0.036, 0.58], [0.05, 0.66], [0.13, 0.715], [0.13, 0.72], [0, 0.72]];
  p.add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * k, (y / 0.72) * (h - TOP))), 32), leg, r, 0, r);
  for (let i = 0; i < 4; i++) {
    const a = (i / 2 + 0.25) * Math.PI;
    const at = (d: number, y: number): P3 => [r + Math.cos(a) * d, y, r + Math.sin(a) * d];
    rod(p, leg, [at(0.03, 0.2), at(r * 0.28, 0.15), at(r * 0.5, 0.05), at(r * 0.62, 0.022)], 0.022);
    p.add(new THREE.SphereGeometry(0.022, 16, 12), leg, ...at(r * 0.62, 0.022));
  }
};

/** What the tables with a design touch the floor with. A chair fits in between. */
export const TABLE_FEET: Record<string, (w: number, d: number) => Rect[]> = {
  oval: (w, d) => [columnAt(w), w - columnAt(w)].map((x) => [x - 0.17, d / 2 - 0.17, x + 0.17, d / 2 + 0.17]),
  trestle: (w, d) => [trestleAt(w), w - trestleAt(w)].flatMap((x) => [0.05, d - 0.15].map((z): Rect => [x - 0.14, z, x + 0.14, z + 0.1])),
  tube: (w, d) => [0.09, w - 0.09].flatMap((x) => [0.05, d - 0.09].map((z): Rect => [x - 0.02, z, x + 0.02, z + 0.04])),
};

/** Height of the seat of a chair, on top */
const SEAT = 0.46;

/** Chairs by design */
export const CHAIRS: Record<string, Constructor> = {
  /** Bentwood café chair, after the No. 14 by Michael Thonet, of 1859 */
  cafe(p, m, h) {
    const c = mat(m.color!, 0.4);
    const x = p.w / 2;
    const r = Math.min(p.w, p.d) / 2 - 0.012;
    const z = p.d - r - 0.012;
    // A single rod makes the back legs and the back
    const hoop = (half: number, top: number, from: P3[]) => {
      const lean = (y: number) => 0.075 - ((y - SEAT) / (h - SEAT)) * 0.06;
      const side = (s: number): P3[] => [...from.map(([a, y, b]): P3 => [x + s * a, y, b]), [x + s * half * 0.98, SEAT + (top - SEAT) * 0.45, lean(SEAT + (top - SEAT) * 0.45)], [x + s * half * 0.87, top - half * 0.48, lean(top - half * 0.48)]];
      const arch: P3 = [x, top, lean(top)];
      const shoulder = (s: number): P3 => [x + s * half * 0.5, top - half * 0.14, lean(top)];
      rod(p, c, [...side(-1), shoulder(-1), arch, shoulder(1), ...side(1).reverse()], 0.0135);
    };
    hoop(0.185, h - 0.014, [[0.195, 0, 0.014], [0.175, 0.25, 0.055], [0.168, SEAT - 0.02, 0.08]]);
    hoop(0.105, h - 0.14, [[0.085, SEAT - 0.02, 0.082]]);
    const ring = (radius: number, y: number, thick: number) => (p.add(new THREE.TorusGeometry(radius, thick, 12, 48), c, x, y, z).rotation.x = Math.PI / 2);
    ring(r - 0.004, SEAT - 0.018, 0.016);
    ring(r * 0.78, 0.27, 0.009);
    p.cyl(mat('#cdaa73', 0.85), r - 0.012, 0.01, x, SEAT - 0.012, z);
    for (const s of PAIR) rod(p, c, [[x + s * 0.165, 0, z + r * 0.86], [x + s * 0.15, 0.24, z + r * 0.76], [x + s * 0.14, SEAT - 0.025, z + r * 0.68]], 0.0145);
  },
  /** Straight square battens, in the manner of the chairs by Erich Dieckmann around 1930 */
  slatted(p, m, h) {
    const c = mat(m.color!, 0.5);
    const a = 0.032;
    for (const x of [0, p.w - a]) {
      p.box(c, x, x + a, 0, h, 0.03, 0.03 + a, 0.003);
      p.box(c, x, x + a, 0, SEAT - 0.015, p.d - a, p.d, 0.003);
      p.box(c, x + 0.003, x + a - 0.003, 0.002, a, 0.03 + a, p.d - a);
      p.box(c, x + 0.003, x + a - 0.003, SEAT - 0.06, SEAT - 0.018, 0.03 + a, p.d - a);
    }
    for (const z of [0.034, p.d - a + 0.004]) p.box(c, a, p.w - a, SEAT - 0.06, SEAT - 0.018, z, z + 0.024);
    const n = 7;
    const [z0, z1] = [0.066, p.d];
    for (let i = 0; i < n; i++) p.box(c, i ? 0 : 0.002, p.w, SEAT - 0.016, SEAT, z0 + ((z1 - z0) * i) / n + 0.005, z0 + ((z1 - z0) * (i + 1)) / n - 0.004, 0.003);
    for (const y of [h - 0.07, h - 0.15, h - 0.23]) p.box(c, a, p.w - a, y, y + 0.055, 0.036, 0.054, 0.003);
  },
  /** Country chair with a ladder of bent slats and a rush seat */
  ladder(p, m, h) {
    const c = mat(m.color!, 0.55);
    const [x0, x1] = [0.02, p.w - 0.02];
    for (const x of [x0, x1]) {
      bar(p, c, [x, 0, 0.045], [x, SEAT, 0.05], 0.014, 0.017);
      bar(p, c, [x, SEAT, 0.05], [x, h - 0.03, 0.03], 0.017, 0.014);
      p.add(new THREE.SphereGeometry(0.018, 16, 12).scale(1, 1.25, 1), c, x, h - 0.022, 0.029);
      bar(p, c, [x, 0, p.d - 0.02], [x, SEAT + 0.012, p.d - 0.02], 0.013, 0.018);
      for (const y of [0.15, 0.28]) bar(p, c, [x, y, 0.045], [x, y, p.d - 0.02], 0.009);
    }
    for (const y of [0.2, 0.33]) bar(p, c, [x0, y, p.d - 0.02], [x1, y, p.d - 0.02], 0.009);
    bar(p, c, [x0, 0.22, 0.045], [x1, 0.22, 0.045], 0.009);
    const n = 4;
    const step = (h - 0.06 - SEAT - 0.06) / n;
    for (let i = 0; i < n; i++) bentSlat(p, c, x0, x1, SEAT + 0.08 + i * step, SEAT + 0.08 + i * step + 0.05, 0.036 - i * 0.004, 0.014);
    // The rush goes round the four rails and meets in the middle
    const rush = mat('#c9a56b', 0.95);
    p.box(rush, 0.01, p.w - 0.01, SEAT - 0.035, SEAT, 0.05, p.d - 0.005, 0.015);
    for (const s of PAIR) bar(p, mat('#a98550', 0.95), [p.w / 2, SEAT, p.d / 2 + 0.02], [p.w / 2 + s * (p.w / 2 - 0.025), SEAT, p.d / 2 + 0.02 + (p.d / 2 - 0.045)], 0.0016);
    for (const s of PAIR) bar(p, mat('#a98550', 0.95), [p.w / 2, SEAT, p.d / 2 + 0.02], [p.w / 2 + s * (p.w / 2 - 0.025), SEAT, 0.07], 0.0016);
  },
  /** Windsor chair: a thick seat into which legs, spindles and hoop are all fitted */
  windsor(p, m, h) {
    const c = mat(m.color!, 0.5);
    const x = p.w / 2;
    const under = SEAT - 0.04;
    board(p, c, [0.015, 0.06, p.w - 0.015, p.d - 0.01], under, SEAT, 2.8, 0.013);
    const at = (s: number, front: number, y: number): P3 => {
      const k = 1 - y / under;
      return [x + s * (0.125 + 0.07 * k), y, front ? p.d - 0.11 + 0.09 * k : 0.16 - 0.14 * k];
    };
    for (const s of PAIR) {
      for (const f of [0, 1]) {
        bar(p, c, at(s, f, 0), at(s, f, 0.2), 0.011, 0.018);
        bar(p, c, at(s, f, 0.2), at(s, f, under + 0.01), 0.018, 0.012);
      }
      bar(p, c, at(s, 0, 0.19), at(s, 1, 0.19), 0.011);
    }
    const middle = (s: number) => at(s, 0, 0.19).map((n, i) => (n + at(s, 1, 0.19)[i]) / 2) as P3;
    bar(p, c, middle(-1), middle(1), 0.011);
    const half = x - 0.05;
    const z = (y: number) => 0.1 - ((y - SEAT) / (h - SEAT)) * 0.082;
    const arch = (t: number): P3 => {
      const y = SEAT - 0.01 + Math.sin(t) ** 0.75 * (h - SEAT - 0.004);
      return [x - Math.cos(t) * half * (1 - 0.1 * (1 - Math.sin(t))), y, z(y)];
    };
    rod(p, c, Array.from({ length: 15 }, (_, i) => arch((i / 14) * Math.PI)), 0.0125);
    for (let i = 1; i < 9; i++) {
      const t = Math.acos(1 - (2 * i) / 9);
      const top = arch(t);
      bar(p, c, [x + (top[0] - x) * 0.72, SEAT - 0.01, 0.1], top, 0.0065, 0.005);
    }
  },
  /** Padded seat and back on slim wooden legs */
  upholstered(p, m, h) {
    const c = mat(m.color!, 0.95);
    const leg = mat(legsOf(m, '#8a6544'), 0.55);
    for (const s of [0, 1]) {
      const x = s ? p.w - 0.05 : 0.05;
      bar(p, leg, [x + (s ? 0.025 : -0.025), 0, p.d - 0.03], [x, SEAT - 0.08, p.d - 0.06], 0.01, 0.018);
      bar(p, leg, [x + (s ? 0.025 : -0.025), 0, 0.015], [x, SEAT - 0.08, 0.08], 0.01, 0.018);
    }
    p.box(c, 0.012, p.w - 0.012, SEAT - 0.095, SEAT, 0.045, p.d, 0.036);
    const back = p.box(c, 0, p.w, SEAT - 0.06, h, 0.025, 0.085, 0.029);
    back.rotation.x = -0.09;
  },
  /** One-piece shell, wider at the back, on four round legs */
  shell(p, m, h) {
    const c = mat(m.color!, 0.6);
    const leg = mat(legsOf(m, '#b08d62'), 0.55);
    const [nu, nv] = [18, 36];
    const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Outline seen from the side: front edge, seat, bend and back
    const side = new THREE.CatmullRomCurve3([v3(0, SEAT - 0.03, p.d), v3(0, SEAT - 0.004, p.d - 0.05), v3(0, SEAT - 0.022, p.d * 0.55), v3(0, SEAT - 0.012, 0.13), v3(0, SEAT + 0.05, 0.075), v3(0, SEAT + 0.2, 0.05), v3(0, h - 0.012, 0.012)], false, 'centripetal');
    const sheet = (offset: number) => {
      const rows: THREE.Vector3[][] = [];
      for (let j = 0; j <= nv; j++) {
        // Closer together at both ends, where the outline is round
        const t = 0.5 - 0.5 * Math.cos((j / nv) * Math.PI);
        const q = side.getPointAt(t);
        const dir = side.getTangentAt(t);
        const normal = v3(0, -dir.z, dir.y);
        const back = THREE.MathUtils.smoothstep(t, 0.42, 0.62);
        // Rounded corners at the front and at the top
        const near = Math.min(t, 1 - t) / 0.16;
        const half = (p.w / 2) * (0.9 + 0.1 * back) * (near < 1 ? 0.72 + 0.28 * Math.sqrt(1 - (1 - near) ** 2) : 1);
        rows.push(Array.from({ length: nu + 1 }, (_, i) => {
          const u = (i / nu) * 2 - 1;
          const raise = Math.abs(u) ** 3 * (0.025 + 0.055 * Math.sin(Math.PI * THREE.MathUtils.clamp((t - 0.1) / 0.8, 0, 1)));
          return v3(p.w / 2 + u * half, q.y, q.z).addScaledVector(normal, raise + offset);
        }));
      }
      return rows;
    };
    const [over, below] = [sheet(0.004), sheet(-0.004)];
    const pos: number[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => pos.push(...[a, b, d, a, d, e].flatMap((q) => q.toArray()));
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        quad(over[j][i], over[j][i + 1], over[j + 1][i + 1], over[j + 1][i]);
        quad(below[j][i + 1], below[j][i], below[j + 1][i], below[j + 1][i + 1]);
      }
      quad(below[j][0], over[j][0], over[j + 1][0], below[j + 1][0]);
      quad(over[j][nu], below[j][nu], below[j + 1][nu], over[j + 1][nu]);
    }
    for (let i = 0; i < nu; i++) {
      quad(below[0][i], below[0][i + 1], over[0][i + 1], over[0][i]);
      quad(over[nv][i], over[nv][i + 1], below[nv][i + 1], below[nv][i]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    p.add(smooth(g), c);
    for (const s of PAIR) {
      const x = p.w / 2 + s * 0.13;
      for (const [z, foot] of [[0.16, 0.03], [p.d - 0.14, p.d - 0.025]]) bar(p, leg, [p.w / 2 + s * (p.w / 2 - 0.02), 0, foot], [x, SEAT - 0.045, z], 0.01, 0.016);
      bar(p, leg, [x, SEAT - 0.045, 0.14], [x, SEAT - 0.045, p.d - 0.12], 0.012);
    }
    for (const z of [0.16, p.d - 0.14]) bar(p, leg, [p.w / 2 - 0.13, SEAT - 0.045, z], [p.w / 2 + 0.13, SEAT - 0.045, z], 0.012);
  },
  /** Steel tube without back legs: the uprights lean forward and the pads stay clear of the tube */
  cantilever(p, m, h) {
    const c = mat(m.color!, 0.95);
    const steel = mat(legsOf(m, '#c9cbcc'), 0.2, 0.9);
    const r = 0.0125;
    const y = SEAT - 0.075;
    const [x0, x1] = [r, p.w - r];
    // On the floor the two sides meet at the back; on top they meet behind the shoulders
    tube(p, steel, [[p.w / 2, h - 0.1, 0.02], [x0 + 0.03, h - 0.1, 0.02], [x0 + 0.015, y, 0.09], [x0, y, p.d - 0.015], [x0, r, p.d - 0.17], [x0, r, 0.05], [p.w / 2, r, 0.05]], r, 0.075);
    tube(p, steel, [[p.w / 2, h - 0.1, 0.02], [x1 - 0.03, h - 0.1, 0.02], [x1 - 0.015, y, 0.09], [x1, y, p.d - 0.015], [x1, r, p.d - 0.17], [x1, r, 0.05], [p.w / 2, r, 0.05]], r, 0.075);
    for (const z of [0.15, p.d - 0.12]) bar(p, steel, [x0 + 0.01, y, z], [x1 - 0.01, y, z], 0.009);
    p.box(c, 0.035, p.w - 0.035, SEAT - 0.062, SEAT, 0.075, p.d - 0.02, 0.026);
    const back = p.box(c, 0.012, p.w - 0.012, h - 0.23, h, 0.035, 0.078, 0.02);
    back.rotation.x = -0.12;
  },
};

/** Joins the repeated corners of a surface so that it is shaded as a curve, except where it turns sharply */
function smooth(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position');
  const faces: THREE.Vector3[] = [];
  const at = new Map<string, number[]>();
  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  const key = (i: number) => point(i).toArray().map((n) => Math.round(n * 1e5)).join();
  for (let i = 0; i < pos.count; i += 3) {
    faces.push(point(i + 1).sub(point(i)).cross(point(i + 2).sub(point(i))));
    for (let k = i; k < i + 3; k++) at.set(key(k), [...(at.get(key(k)) ?? []), i / 3]);
  }
  const normals: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const own = faces[Math.floor(i / 3)];
    const n = new THREE.Vector3();
    for (const f of at.get(key(i))!) if (faces[f].angleTo(own) < 0.9) n.add(faces[f]);
    normals.push(...n.normalize().toArray());
  }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
  return g;
}

/** Up to where the seat of a high stool reaches, out of its whole height */
export const STOOL_SEAT = 0.73;
/** High stool with a low back and a footrest */
export const barStool: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.5);
  const leg = mat(legsOf(m, '#2a2a2b'), 0.45, 0.3);
  const seat = h * STOOL_SEAT;
  const [x, z] = [p.w / 2, p.d / 2];
  const at = (sx: number, sz: number, y: number): P3 => {
    const k = 1 - y / seat;
    return [x + sx * (0.115 + (p.w / 2 - 0.127) * k), y, z + sz * (0.115 + (p.d / 2 - 0.127) * k)];
  };
  for (const sx of PAIR) for (const sz of PAIR) bar(p, leg, at(sx, sz, 0), at(sx, sz, seat - 0.03), 0.011);
  const foot = seat - 0.44;
  const corners = [at(-1, -1, foot), at(1, -1, foot), at(1, 1, foot), at(-1, 1, foot)];
  corners.forEach((q, i) => bar(p, leg, q, corners[(i + 1) % 4], 0.008));
  board(p, c, [0.025, 0.025, p.w - 0.025, p.d - 0.02], seat - 0.035, seat, 2.6, 0.012);
  for (const s of PAIR) bar(p, leg, [x + s * 0.12, seat - 0.02, 0.06], [x + s * 0.13, h - 0.04, 0.03], 0.008);
  bentSlat(p, c, 0.035, p.w - 0.035, h - 0.11, h, 0.045, 0.016, 0.016);
};
