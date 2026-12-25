import * as THREE from 'three';
import { bar } from './fitted-furniture';
import type { Piece } from './fixtures';
import { mat } from './paint';
import { curved, rod, tube } from './shapes';
import type { Constructor } from './furniture';

const DARK = mat('#23272a', 0.45);
const STEEL = mat('#c6c9ca', 0.25, 0.8);
const BLADE = mat('#4a5054', 0.5);
const LED = mat('#8fd0c4', 0.4);
const castor = (p: Piece, x: number, z: number, r = 0.02) => {
  const o = p.cyl(DARK, r, 0.018, x, r, z);
  o.rotation.z = Math.PI / 2;
};

/** Blades and guard of a fan that faces the front, centred there and with its motor behind */
function head(p: Piece, c: THREE.Material, x: number, y: number, r: number, z0: number, z1: number) {
  const mid = (z0 + z1) / 2 + 0.01;
  const deep = (z1 - mid) * 0.95;
  p.cyl(c, r * 0.3, mid - z0 - 0.02, x, y, (z0 + mid - 0.02) / 2, true);
  p.add(new THREE.TorusGeometry(r - 0.006, 0.006, 10, 56), c, x, y, mid);
  for (const s of [-1, 1]) {
    const reach = s > 0 ? deep : Math.min(deep, mid - z0) * 0.7;
    for (const [k, q] of [[0.68, 0.75], [0.38, 0.97]]) p.add(new THREE.TorusGeometry(r * k, 0.0022, 6, 44), STEEL, x, y, mid + s * reach * q);
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10;
      const at = (k: number, q: number): [number, number, number] => [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, mid + s * reach * q];
      rod(p, STEEL, [at(0.97, 0), at(0.68, 0.75), at(0.38, 0.97), at(0.16, 1)], 0.0016);
    }
  }
  p.cyl(c, r * 0.2, 0.01, x, y, z1 - 0.005, true);
  p.cyl(DARK, r * 0.14, deep * 1.2, x, y, mid + 0.004, true);
  const blade = new THREE.Shape();
  blade.moveTo(r * 0.1, -r * 0.06).bezierCurveTo(r * 0.4, -r * 0.34, r * 0.86, -r * 0.3, r * 0.88, r * 0.02).bezierCurveTo(r * 0.8, r * 0.26, r * 0.4, r * 0.18, r * 0.1, r * 0.08).closePath();
  for (let i = 0; i < 4; i++) {
    const o = p.add(new THREE.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false, curveSegments: 14 }).rotateX(0.25), DARK, x, y, mid);
    o.rotation.z = (i * Math.PI) / 2 + 0.3;
  }
}
const foot = (p: Piece, c: THREE.Material, r: number, z: number, h: number) =>
  p.add(new THREE.LatheGeometry(curved([[r, 0], [r, h * 0.35], [r * 0.7, h * 0.7], [0.03, h]], 16).concat([[0, h]]).map(([a, b]) => new THREE.Vector2(a, b)), 48), c, p.w / 2, 0, z);

export const standingFan: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.35);
  const [x, z, r] = [p.w / 2, p.d / 2, p.w / 2];
  foot(p, c, p.d / 2, z, 0.05);
  const y = h - r;
  p.cyl(c, 0.017, y * 0.55, x, y * 0.275 + 0.03, z);
  p.cyl(STEEL, 0.011, y * 0.5, x, y * 0.72, z);
  p.cyl(c, 0.022, 0.04, x, y * 0.58, z);
  p.box(c, x - 0.03, x + 0.03, y - 0.09, y + 0.02, z - 0.07, z - 0.01, 0.014);
  head(p, c, x, y, r, z - 0.14, z + 0.12);
};
export const tableFan: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.35);
  const [x, r] = [p.w / 2, p.w / 2];
  foot(p, c, Math.min(p.d, p.w) * 0.42, p.d * 0.46, 0.035);
  p.box(c, x - 0.017, x + 0.017, 0.02, h - r, 0.05, 0.085, 0.01);
  p.cyl(DARK, 0.012, 0.014, x, 0.034, p.d * 0.46 + 0.065);
  head(p, c, x, h - r, r, 0, p.d);
};
/** Fan with wooden blades that hangs from the ceiling */
export const ceilingFan: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.35);
  const wood = mat((m.blades as string | undefined) ?? '#a9845a', 0.55);
  const r = p.w / 2;
  p.cyl(c, 0.07, 0.05, r, h - 0.025, r);
  p.cyl(c, 0.012, h - 0.12, r, (h + 0.08) / 2, r);
  p.cyl(c, 0.1, 0.07, r, 0.075, r);
  p.cyl(c, 0.075, 0.04, r, 0.02, r);
  const s = new THREE.Shape();
  s.moveTo(0.17, -0.045).lineTo(r - 0.05, -0.068).quadraticCurveTo(r, -0.068, r, 0).quadraticCurveTo(r, 0.068, r - 0.05, 0.068).lineTo(0.17, 0.045).closePath();
  // Four, so that they reach the four sides
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: false, curveSegments: 10 }), wood);
    blade.rotation.x = -Math.PI / 2 + 0.2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.006, 0.03), c);
    arm.position.x = 0.15;
    for (const o of [blade, arm]) {
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
    g.position.set(r, 0.075, r);
    g.rotation.y = (i * Math.PI) / 2;
    p.g.add(g);
  }
};

/** Portable air conditioner, with its hose coming out behind */
export const portableAc: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.4);
  const back = 0.1;
  for (const x of [0.06, p.w - 0.06]) for (const z of [back + 0.06, p.d - 0.06]) castor(p, x, z);
  p.box(c, 0, p.w, 0.035, h, back, p.d, 0.04);
  // Outlet at the top, with its flap half open
  p.box(DARK, 0.05, p.w - 0.05, h * 0.8, h * 0.9, p.d - 0.004, p.d + 0.0008);
  for (const k of [0.825, 0.85, 0.875]) p.box(c, 0.055, p.w - 0.055, h * k - 0.002, h * k + 0.002, p.d - 0.002, p.d + 0.003);
  for (let i = 0; i < 9; i++) p.box(DARK, 0.06, p.w - 0.06, h * 0.12 + i * 0.022, h * 0.12 + i * 0.022 + 0.007, p.d - 0.004, p.d + 0.0008);
  p.box(DARK, p.w / 2 - 0.07, p.w / 2 + 0.07, h - 0.002, h + 0.001, p.d - 0.14, p.d - 0.08);
  p.box(LED, p.w / 2 - 0.018, p.w / 2 + 0.018, h + 0.001, h + 0.0016, p.d - 0.118, p.d - 0.102);
  for (const x of [0.001, p.w - 0.004]) p.box(DARK, x, x + 0.003, h * 0.72, h * 0.76, back + 0.1, p.d - 0.1);
  // Ribbed hose, up behind the body
  const [r, x] = [0.05, p.w * 0.5];
  const hose = mat('#dcdcd8', 0.7);
  p.cyl(hose, r * 0.92, 0.06, x, h * 0.45, back - 0.02, true);
  p.cyl(hose, r * 0.86, h * 0.45, x, h * 0.45 + h * 0.225, r);
  for (let y = h * 0.42; y < h * 0.9; y += 0.022) p.add(new THREE.TorusGeometry(r * 0.88, r * 0.12, 6, 28).rotateX(Math.PI / 2), hose, x, y, r);
};

/** Round tower that takes the air in all around and lets it out above */
export const airPurifier: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.5);
  const r = Math.min(p.w, p.d) / 2;
  const [x, z] = [p.w / 2, p.d / 2];
  const line = [[0, 0], [r * 0.9, 0], [r * 0.92, 0.012], [r * 0.92, 0.02], [r, 0.024], [r, h - 0.03], [r * 0.95, h - 0.008], [r * 0.84, h], [r * 0.8, h - 0.012], [0, h - 0.02]] as const;
  p.add(new THREE.LatheGeometry(line.map(([a, b]) => new THREE.Vector2(a, b)), 56), c, x, 0, z);
  // Slits of the lower half
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    const o = p.box(DARK, -0.0022, 0.0022, h * 0.08, h * 0.52, -0.001, 0.001);
    o.position.x = x + Math.sin(a) * (r + 0.0002);
    o.position.z = z + Math.cos(a) * (r + 0.0002);
    o.rotation.y = a;
  }
  for (const k of [0.72, 0.56, 0.4, 0.24]) p.add(new THREE.TorusGeometry(r * k, 0.004, 6, 40).rotateX(Math.PI / 2), DARK, x, h - 0.012, z);
  p.cyl(DARK, r * 0.16, 0.012, x, h - 0.012, z);
  p.cyl(LED, 0.009, 0.0012, x, h * 0.86, z + r, true);
};

/** With its water tank in sight, below */
export const dehumidifier: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.4);
  for (const x of [0.04, p.w - 0.04]) for (const z of [0.045, p.d - 0.045]) castor(p, x, z, 0.016);
  p.box(c, 0, p.w, 0.026, h - 0.012, 0, p.d - 0.003, 0.025);
  for (let i = 0; i < 8; i++) p.box(DARK, 0.045, p.w - 0.045, h * 0.52 + i * 0.022, h * 0.52 + i * 0.022 + 0.008, p.d - 0.006, p.d - 0.002);
  p.box(mat('#8ea9b0', 0.12), 0.03, p.w - 0.03, h * 0.12, h * 0.42, p.d - 0.01, p.d, 0.004);
  p.box(mat('#6d8f9a', 0.1), 0.034, p.w - 0.034, h * 0.125, h * 0.26, p.d - 0.002, p.d + 0.0006);
  p.box(DARK, 0.05, p.w - 0.05, h - 0.0125, h - 0.011, p.d - 0.09, p.d - 0.04);
  p.box(LED, 0.07, 0.1, h - 0.011, h - 0.0104, p.d - 0.072, p.d - 0.058);
  tube(p, DARK, [[p.w * 0.2, h - 0.02, p.d * 0.35], [p.w * 0.2, h - 0.006, p.d * 0.35], [p.w * 0.8, h - 0.006, p.d * 0.35], [p.w * 0.8, h - 0.02, p.d * 0.35]], 0.006, 0.01);
};

/** Oil radiator on wheels, with its controls at the right end */
export const electricRadiator: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.35);
  const [low, z, box] = [0.075, p.d / 2, 0.075];
  const half = p.d * 0.3;
  const end = p.w - box;
  const n = Math.max(4, Math.round((end - 0.01) / 0.062));
  const each = end / n;
  const s = new THREE.Shape();
  const [k, q, top] = [half, 0.045, h - 0.01];
  s.moveTo(-k + q, low).lineTo(k - q, low).quadraticCurveTo(k, low, k, low + q).lineTo(k, top - q).quadraticCurveTo(k, top, k - q, top).lineTo(-k + q, top).quadraticCurveTo(-k, top, -k, top - q).lineTo(-k, low + q).quadraticCurveTo(-k, low, -k + q, low);
  // Two long holes in each fin
  for (const a of [-0.36, 0.36]) {
    const [u, r] = [a * half, half * 0.13];
    s.holes.push(new THREE.Path().moveTo(u - r, low + 0.1).lineTo(u - r, top - 0.1).absarc(u, top - 0.1, r, Math.PI, 0, true).lineTo(u + r, low + 0.1).absarc(u, low + 0.1, r, 0, Math.PI, true) as THREE.Path);
  }
  const fin = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelThickness: 0.005, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 2, curveSegments: 6 }).rotateY(Math.PI / 2);
  for (let i = 0; i < n; i++) p.add(fin, c, each * i + 0.005, 0, z);
  for (const y of [low + 0.05, top - 0.05]) bar(p, c, [0.01, y, z], [end, y, z], 0.018);
  // Controls
  p.box(c, end - 0.004, p.w, low + 0.01, h, z - half * 0.92, z + half * 0.92, 0.014);
  for (const y of [h * 0.78, h * 0.62]) {
    const o = p.cyl(DARK, 0.019, 0.006, p.w + 0.001, y, z);
    o.rotation.z = Math.PI / 2;
  }
  // Feet with their wheels
  for (const x of [each * 0.5 + 0.01, end - each * 0.5]) {
    p.box(DARK, x - 0.012, x + 0.012, 0.045, low + 0.012, 0.012, p.d - 0.012, 0.005);
    for (const w of [0.026, p.d - 0.026]) castor(p, x, w, 0.026);
  }
};

/** A profile seen from the side, as [depth, height], carried from `x0` to `x1` */
function carried(p: Piece, m: THREE.Material, line: THREE.Shape | [number, number][], x0: number, x1: number) {
  const shape = line instanceof THREE.Shape ? line : new THREE.Shape(line.map(([z, y]) => new THREE.Vector2(z, y)));
  p.add(new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, curveSegments: 14 }).rotateY(-Math.PI / 2), m, x1, 0, 0);
}
const digits = (p: Piece, x: number, y: number, z: number) => {
  for (const k of [-1, 1]) p.box(LED, x + k * 0.008 - 0.005, x + k * 0.008 + 0.005, y, y + 0.016, z, z + 0.0008);
};
/** Indoor units by design: `split` hangs from the wall and `split:flat` has a straight front */
export const split: Constructor = (p, m, h) => {
  const c = mat(m.color ?? '#f4f3ef', 0.35);
  const d = p.d - 0.002;
  if (m.design === 'flat') {
    p.box(c, 0, p.w, 0.03, h, 0, d - 0.016, 0.012);
    // The front stands clear of the body, so that a dark line goes round it
    p.box(DARK, 0.012, p.w - 0.012, 0.012, h - 0.012, 0.01, d - 0.008);
    p.box(c, 0, p.w, 0.034, h, d - 0.011, d, 0.004);
    p.box(c, 0.02, p.w - 0.02, 0, 0.006, d * 0.35, d - 0.012, 0.002);
    digits(p, p.w - 0.08, 0.055, d);
    return;
  }
  const body = new THREE.Shape();
  body.moveTo(0, 0.004).lineTo(0, h).lineTo(d * 0.62, h).quadraticCurveTo(d * 0.97, h * 0.99, d, h * 0.66).lineTo(d, h * 0.34).quadraticCurveTo(d * 0.98, h * 0.24, d * 0.9, h * 0.2).lineTo(d * 0.42, 0.004).closePath();
  const end = 0.012;
  carried(p, c, body, end, p.w - end);
  // The ends stand out a little less, as separate covers
  const cover = new THREE.Shape();
  cover.moveTo(0, 0.008).lineTo(0, h - 0.004).lineTo(d * 0.61, h - 0.004).quadraticCurveTo(d * 0.95, h * 0.97, d - 0.004, h * 0.66).lineTo(d - 0.004, h * 0.34).quadraticCurveTo(d * 0.96, h * 0.25, d * 0.88, h * 0.21).lineTo(d * 0.41, 0.008).closePath();
  for (const x of [0, p.w - end]) carried(p, c, cover, x, x + end);
  // The mouth, on the slope below, with its flap half open
  const at = (k: number, out: number): [number, number] => [d * (0.42 + 0.48 * k) + out * 0.35, 0.004 + (h * 0.2 - 0.004) * k - out * 0.94];
  carried(p, DARK, [at(0.12, 0.0008), at(0.12, -0.004), at(0.95, -0.004), at(0.95, 0.0008)], 0.05, p.w - 0.05);
  carried(p, c, [[d * 0.66, 0.002], [d * 0.665, 0.0], [d * 0.97, h * 0.155], [d * 0.965, h * 0.17]], 0.052, p.w - 0.052);
  // Join between the lid and the lower part, and the grille where the air goes in
  carried(p, DARK, [[d - 0.002, h * 0.36], [d + 0.0008, h * 0.36], [d + 0.0008, h * 0.368], [d - 0.002, h * 0.368]], end, p.w - end);
  for (let z = 0.03; z < d * 0.58; z += 0.016) p.box(DARK, 0.04, p.w - 0.04, h - 0.002, h + 0.0006, z, z + 0.007);
  digits(p, p.w - 0.09, h * 0.42, d);
};

/** Indoor unit that stands on the floor, against the wall */
export const consoleAc: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.35);
  const d = p.d - 0.002;
  p.box(DARK, 0.03, p.w - 0.03, 0, 0.03, 0.02, d - 0.03);
  p.box(c, 0, p.w, 0.022, h, 0, d - 0.012, 0.02);
  p.box(c, 0.015, p.w - 0.015, 0.075, h - 0.13, d - 0.02, d, 0.008);
  // Air goes out above and below
  p.box(DARK, 0.05, p.w - 0.05, h - 0.105, h - 0.035, d - 0.02, d - 0.0112);
  for (const k of [0.052, 0.07, 0.088]) p.box(c, 0.052, p.w - 0.052, h - k - 0.003, h - k + 0.003, d - 0.016, d - 0.006);
  p.box(DARK, 0.05, p.w - 0.05, 0.038, 0.062, d - 0.02, d - 0.0112);
  digits(p, p.w - 0.09, h - 0.16, d);
};

/** Outdoor unit, with one fan or with two, on its feet or, if it has a height, on brackets from the wall */
export const outdoorUnit: Constructor = (p, m, h) => {
  const c = mat(m.color ?? '#efeeea', 0.45);
  const front = p.d - 0.012;
  const low = 0.045;
  const legs = [p.w * 0.17, p.w * 0.83];
  if (m.y) {
    for (const x of legs) {
      p.box(STEEL, x - 0.018, x + 0.018, 0, h * 0.55, 0, 0.006);
      p.box(STEEL, x - 0.018, x + 0.018, 0.0, 0.03, 0, p.d - 0.02, 0.002);
      p.box(DARK, x - 0.02, x + 0.02, 0.028, low, 0.07, 0.11);
      p.box(DARK, x - 0.02, x + 0.02, 0.028, low, front - 0.07, front - 0.03);
    }
  } else for (const x of legs) p.box(DARK, x - 0.03, x + 0.03, 0, low, 0.02, front, 0.004);
  const back = m.y ? 0.04 : 0.006;
  p.box(c, 0, p.w, low, h, back, front, 0.012);
  // Slits of the coil behind and on one side
  const slits = Math.floor((h - low - 0.1) / 0.03);
  for (let i = 0; i < slits; i++) {
    const y = low + 0.05 + i * 0.03;
    p.box(DARK, -0.0006, 0.002, y, y + 0.012, back + 0.05, front - 0.04);
    p.box(DARK, 0.05, p.w * 0.72, y, y + 0.012, back - 0.0006, back + 0.002);
  }
  const fans = m.design === 'twin' ? 2 : 1;
  const tall = (h - low) / fans;
  const r = Math.min(tall * 0.44, p.w * 0.36);
  const x = Math.max(p.w * 0.4, r + 0.03);
  for (let n = 0; n < fans; n++) {
    const y = low + tall * (n + 0.5);
    p.cyl(DARK, r, 0.004, x, y, front - 0.0012, true);
    const blade = new THREE.Shape();
    blade.moveTo(r * 0.12, -r * 0.1).bezierCurveTo(r * 0.4, -r * 0.4, r * 0.8, -r * 0.5, r * 0.92, -r * 0.2).bezierCurveTo(r * 0.94, r * 0.2, r * 0.5, r * 0.2, r * 0.12, r * 0.12).closePath();
    for (let i = 0; i < 3; i++) {
      const o = p.add(new THREE.ExtrudeGeometry(blade, { depth: 0.002, bevelEnabled: false, curveSegments: 12 }), BLADE, x, y, front + 0.001);
      o.rotation.z = (i * Math.PI * 2) / 3 + 0.4;
    }
    // Guard
    p.add(new THREE.TorusGeometry(r, 0.006, 8, 56), c, x, y, front + 0.002);
    for (const k of [0.8, 0.6, 0.4]) p.add(new THREE.TorusGeometry(r * k, 0.002, 6, 48), c, x, y, front + 0.007);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      rod(p, c, [[x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16, front + 0.007], [x + Math.cos(a) * r, y + Math.sin(a) * r, front + 0.004]], 0.002);
    }
    p.cyl(c, r * 0.17, 0.006, x, y, front + 0.007, true);
  }
  // Cover of the pipes and its join
  const join = Math.min(x + r + 0.03, p.w - 0.08);
  p.box(DARK, join, join + 0.002, low + 0.012, h - 0.012, front - 0.002, front + 0.0005);
  p.box(DARK, p.w - 0.002, p.w + 0.0006, low + 0.06, low + 0.2, back + 0.05, back + 0.13);
};
