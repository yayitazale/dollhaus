import * as THREE from 'three';
import { DATA } from './data';
import { M, type Piece } from './fixtures';
import type { Constructor } from './furniture';
import { mat } from './paint';

/** Value at t of a smooth curve through those points */
const curve = (pts: [number, number][]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const n = pts.length;
  const d = pts.slice(1).map((_, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  // Slopes that do not overshoot the points
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i] + (t ** 3 - 2 * t ** 2 + t) * h * m[i] + (-2 * t ** 3 + 3 * t ** 2) * ys[i + 1] + (t ** 3 - t ** 2) * h * m[i + 1];
  };
};

/** Skin that joins sections along the z axis. `f(u, v)`: u from back to front, v around. */
function skin(f: (u: number, v: number) => [number, number, number], nu: number, nv: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...f(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j;
    idx.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const bar = (p: Piece, a: number[], b: number[], r: number, m: THREE.Material, r2 = r) => {
  const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const o = p.add(new THREE.CylinderGeometry(r2, r, A.distanceTo(B), 14), m);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return o;
};
/** Side silhouette, as points [z, y], with a thickness across centred on x and bevelled edges */
export function profile(p: Piece, m: THREE.Material, points: [number, number][], x: number, width: number, edge = 0.01) {
  const formShape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(formShape, { depth: width - 2 * edge, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge, bevelSegments: 2 });
  g.translate(0, 0, edge - width / 2);
  g.rotateY(-Math.PI / 2);
  return p.add(g, m, x);
}
/** Tube through those points */
const tube = (p: Piece, m: THREE.Material, r: number, ...pts: number[][]) =>
  p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'centripetal'), pts.length * 8, r, 8), m);

/** Meshes of the car, stored as integers by scripts/prepare-car.mjs. Decoded the first time they are needed. */
let meshData: Map<string, THREE.BufferGeometry> | null = null;
function carMesh() {
  if (meshData) return meshData;
  const model = DATA.models.car;
  // A house without the mesh is left with the wheels and number plates, without failing
  if (!model) return (meshData = new Map());
  const raw = atob(model.data);
  const b = new Uint8Array(raw.length);
  for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i);
  meshData = new Map();
  for (const [part, q] of Object.entries(model.parts)) {
    const pos = Float32Array.from(new Int16Array(b.buffer, q.pos, q.vertices * 3), (n) => n * model.unit);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(b.buffer, q.nor, q.vertices * 3), (n) => n / 127), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.vertices * 2), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.buffer, q.idx, q.indices), 1));
    meshData.set(part, g);
  }
  return meshData;
}

export const VEHICLES: Record<string, Constructor> = {
  /** Tesla Model 3 Highland, based on the model by RBLXSupercars under a CC BY 4.0 licence (docs/credits.md). Blank number plates. */
  car(p, m) {
    const c = p.w / 2;
    const lid = mat('#aeb6ba', 0.05).clone();
    lid.transparent = true;
    lid.opacity = 0.22;
    const from: Record<string, THREE.Material> = {
      paint: mat(m.color!, 0.2, 0.05), glass: mat((m.ceiling as string) ?? '#15171a', 0.05, 0.1), black: mat('#17181a', 0.55), tyre: mat('#1b1c1d', 0.95),
      rim: mat('#2b2d30', 0.5, 0.3), chrome: mat('#9da2a6', 0.25, 0.6), headlight: mat('#e6ebee', 0.2), tailLight: mat('#8c1318', 0.2), amber: mat('#b8672a', 0.3), lid,
    };
    for (const [part, g] of carMesh()) {
      const material = from[part].clone();
      material.side = THREE.DoubleSide;
      // The mesh is shared: each car has its copy, discarded with it
      p.add(g.clone(), material, c, 0, p.d / 2);
    }
    // Dark aerodynamic wheel covers, with their seven slots
    const slot = new THREE.Shape([[0.085, -0.014], [0.198, -0.045], [0.208, 0], [0.198, 0.03], [0.09, 0.006]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const s of [-1, 1]) for (const z of [1.482, -1.391]) {
      const o = p.add(new THREE.SphereGeometry(0.236, 44, 10, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.12, 1), mat('#303236', 0.5, 0.15), c + s * 0.888, 0.345, p.d / 2 + z);
      o.rotation.z = (-s * Math.PI) / 2;
      for (let i = 0; i < 7; i++) {
        const g = new THREE.ExtrudeGeometry(slot, { depth: 0.012, bevelEnabled: false }).rotateZ((i * 2 * Math.PI) / 7);
        p.add(g, mat('#0c0d0e', 0.8), c + s * 0.9, 0.345, p.d / 2 + z).rotation.y = (s * Math.PI) / 2;
      }
    }
    const white = mat('#e9eaea', 0.5);
    p.box(mat('#17181a', 0.5), c - 0.275, c + 0.275, 0.375, 0.505, p.d - 0.06, p.d + 0.002, 0.008);
    p.box(white, c - 0.26, c + 0.26, 0.39, 0.49, p.d, p.d + 0.005);
    p.box(white, c - 0.26, c + 0.26, 0.59, 0.7, 0.056, 0.09, 0.002);
  },
  /** Second-generation Zero DS: 1,427 mm wheelbase, seat at 843 mm, 100/90-19 and 130/80-17 wheels */
  motorbike(p, m) {
    const c = p.w / 2;
    const sand = mat(m.color!, 0.32, 0.15);
    const black = mat('#1a1b1d', 0.55);
    const rubber = mat('#151617', 0.95);
    const seat = mat('#202123', 0.85);
    const iron = mat('#26282b', 0.45, 0.4);
    const silver = mat('#b9bcbe', 0.3, 0.6);
    const [rt, rd] = [0.32, 0.331];
    const zd = p.d - rd;
    const zt = zd - 1.427;
    // Wheels: tyre, rim, five pairs of spokes and discs
    for (const [z, r, a, ll] of [[zt, rt, 0.13, 0.216], [zd, rd, 0.1, 0.241]] as const) {
      const g = r - ll;
      const n = p.add(new THREE.TorusGeometry(r - g / 2, g / 2, 16, 56).scale(1, 1, a / g), rubber, c, r, z);
      n.rotation.y = Math.PI / 2;
      const ring = p.add(new THREE.CylinderGeometry(ll + 0.006, ll + 0.006, a * 0.8, 44, 1, true), Object.assign(iron.clone(), { side: THREE.DoubleSide }), c, r, z);
      ring.rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) p.add(new THREE.TorusGeometry(ll - 0.004, 0.012, 8, 44), iron, c + s * a * 0.36, r, z).rotation.y = Math.PI / 2;
      p.cyl(iron, 0.045, 0.14, c, r, z).rotation.z = Math.PI / 2;
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
        const [b0, b1] = [(i * 2 * Math.PI) / 5 + s * 0.12, (i * 2 * Math.PI) / 5 + s * 0.24];
        bar(p, [c, r + Math.sin(b0) * 0.04, z + Math.cos(b0) * 0.04], [c, r + Math.sin(b1) * (ll - 0.005), z + Math.cos(b1) * (ll - 0.005)], 0.013, iron, 0.01);
      }
      const rr = r === rd ? 0.16 : 0.12;
      const disc = p.add(new THREE.RingGeometry(rr - 0.035, rr, 40), Object.assign(silver.clone(), { side: THREE.DoubleSide }), c - 0.075, r, z);
      disc.rotation.y = Math.PI / 2;
    }
    // Upside-down fork, with a 26.5° rake
    const inc = Math.tan((26.5 * Math.PI) / 180);
    const axis = (y: number) => zd - 0.035 - (y - rd) * inc;
    for (const s of [-1, 1]) {
      const x = c + s * 0.105;
      bar(p, [x, 0.6, axis(0.6)], [x, 1.0, axis(1.0)], 0.027, silver);
      bar(p, [x, 0.42, axis(0.42)], [x, 0.62, axis(0.62)], 0.021, silver);
      profile(p, black, [[axis(0.36) - 0.03, 0.34], [axis(0.36) + 0.045, 0.36], [axis(0.6) + 0.04, 0.6], [axis(0.6) + 0.018, 0.6], [axis(0.45), 0.44]], x + s * 0.012, 0.045, 0.006);
      p.box(silver, x - 0.02, x + 0.02, rd - 0.045, rd + 0.05, zd - 0.045, zd + 0.03, 0.012);
      p.box(mat('#c8792b', 0.35), x + s * 0.024 - 0.004, x + s * 0.024 + 0.004, 0.62, 0.69, axis(0.655) - 0.012, axis(0.655) + 0.012, 0.003);
    }
    for (const y of [0.8, 0.97]) p.box(black, c - 0.145, c + 0.145, y, y + 0.035, axis(y) - 0.045, axis(y) + 0.035, 0.012);
    // Handlebar, grips, levers, instruments and mirrors
    const zm = axis(1.06) - 0.01;
    tube(p, black, 0.013, [0.03, 1.11, zm - 0.13], [c - 0.2, 1.12, zm - 0.05], [c - 0.07, 1.055, zm], [c + 0.07, 1.055, zm], [c + 0.2, 1.12, zm - 0.05], [p.w - 0.03, 1.11, zm - 0.13]);
    for (const s of [-1, 1]) {
      const x = (d: number) => c + s * (c - d);
      bar(p, [x(0.15), 1.115, zm - 0.09], [x(0.02), 1.11, zm - 0.135], 0.019, rubber);
      bar(p, [x(0.17), 1.115, zm - 0.03], [x(0.04), 1.105, zm - 0.07], 0.006, iron);
      p.box(black, x(0.19) - 0.022, x(0.19) + 0.022, 1.09, 1.145, zm - 0.1, zm - 0.045, 0.008);
      tube(p, black, 0.006, [x(0.19), 1.14, zm - 0.07], [x(0.18), 1.22, zm - 0.05], [x(0.15), 1.27, zm - 0.03]);
      const thick = p.add(new THREE.SphereGeometry(0.065, 22, 14).scale(1.15, 0.8, 0.28), black, x(0.13), 1.305, zm - 0.03);
      thick.rotation.z = s * -0.15;
      p.add(new THREE.CircleGeometry(0.052, 24).scale(1.15, 0.8, 1), mat('#8d979c', 0.1, 0.5), x(0.13), 1.305, zm - 0.05).rotation.set(0, Math.PI, 0);
    }
    p.box(black, c - 0.07, c + 0.07, 1.08, 1.16, zm + 0.03, zm + 0.06, 0.012).rotation.x = -0.5;
    // Front mask with the headlight, smoked screen and beak
    const zf = axis(0.9) + 0.07;
    profile(p, black, [[zf - 0.03, 0.8], [zf + 0.07, 0.78], [zf + 0.115, 0.86], [zf + 0.085, 1.0], [zf + 0.02, 1.08], [zf - 0.03, 1.05]], c, 0.2, 0.03);
    const headlight = p.add(new THREE.SphereGeometry(0.068, 26, 18).scale(1.05, 1.15, 0.45), mat('#aeb8bd', 0.06, 0.2), c, 0.885, zf + 0.088);
    headlight.rotation.x = 0.2;
    const smoked = mat('#3a3436', 0.08).clone();
    Object.assign(smoked, { transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    p.add(skin((u, v) => {
      const w = 0.135 * (1 - 0.35 * u ** 2);
      const q = 2 * v - 1;
      return [c + q * w, 0.97 + u * 0.36, zf + 0.085 - u * 0.17 - q * q * 0.075];
    }, 12, 14), smoked);
    p.add(skin((u, v) => {
      // High beaked mudguard, from the foot of the mask forwards
      const q = 2 * v - 1;
      const w = u < 0.55 ? 0.075 : 0.075 * (1 - ((u - 0.55) / 0.45) ** 1.6 * 0.85);
      return [c + q * w, 0.79 - 0.03 * u - 0.13 * u ** 2.2 - q * q * 0.022, zd - 0.24 + u * 0.56];
    }, 22, 8), Object.assign(black.clone(), { side: THREE.DoubleSide }));
    // Battery, belly pan, motor and belt
    const bz = zt + 0.45;
    profile(p, black, [[bz, 0.34], [bz + 0.04, 0.28], [bz + 0.4, 0.25], [bz + 0.53, 0.36], [bz + 0.49, 0.6], [bz + 0.4, 0.78], [bz + 0.02, 0.76], [bz - 0.02, 0.55]], c, 0.25, 0.018);
    for (let i = 0; i < 7; i++) p.box(iron, c - 0.13, c + 0.13, 0.36 + i * 0.05, 0.372 + i * 0.05, bz + 0.05, bz + 0.44);
    for (const s of [-1, 1]) {
      profile(p, iron, [[bz - 0.05, 0.5], [bz + 0.02, 0.36], [bz + 0.1, 0.36], [bz + 0.13, 0.55], [bz + 0.07, 0.68], [bz - 0.03, 0.66]], c + s * 0.137, 0.035, 0.01);
      tube(p, iron, 0.02, [c + s * 0.05, 0.95, axis(0.95) - 0.06], [c + s * 0.14, 0.84, bz + 0.3], [c + s * 0.145, 0.72, bz + 0.06], [c + s * 0.13, 0.5, bz - 0.02]);
      // Swingarm, subframe, footrests and side case mounts
      profile(p, iron, [[bz + 0.02, 0.4], [bz + 0.02, 0.47], [zt + 0.02, rt + 0.035], [zt - 0.05, rt + 0.02], [zt - 0.05, rt - 0.025]], c + s * 0.1, 0.032, 0.006);
      tube(p, iron, 0.012, [c + s * 0.13, 0.7, bz + 0.05], [c + s * 0.12, 0.78, zt + 0.12], [c + s * 0.09, 0.86, zt - 0.18]);
      bar(p, [c + s * 0.13, 0.33, bz + 0.03], [c + s * 0.25, 0.33, bz + 0.03], 0.012, iron);
      bar(p, [c + s * 0.12, 0.42, zt + 0.2], [c + s * 0.23, 0.44, zt + 0.17], 0.011, silver);
      tube(p, iron, 0.009, [c + s * 0.12, 0.8, zt + 0.16], [c + s * 0.21, 0.77, zt + 0.1], [c + s * 0.21, 0.6, zt + 0.08], [c + s * 0.21, 0.55, zt - 0.08], [c + s * 0.21, 0.6, zt - 0.22], [c + s * 0.21, 0.77, zt - 0.22], [c + s * 0.1, 0.82, zt - 0.2]);
    }
    p.cyl(M.graphite, 0.105, 0.2, c, 0.44, bz - 0.06).rotation.z = Math.PI / 2;
    p.cyl(rubber, 0.1, 0.018, c + 0.085, rt, zt).rotation.z = Math.PI / 2;
    for (const [y0, y1] of [[0.48, rt + 0.095], [0.4, rt - 0.095]]) bar(p, [c + 0.085, y0, bz - 0.06], [c + 0.085, y1, zt], 0.007, rubber);
    bar(p, [c, 0.42, bz - 0.12], [c, 0.72, bz - 0.02], 0.028, mat('#8a2b20', 0.5));
    // Dummy tank: black spine and pointed sides in the colour of the motorbike
    const zq = axis(1.0) - 0.05;
    p.add(skin((u, v) => {
      const a = Math.PI * (1 - v);
      const [w, y0, y1] = [curve([[0, 0.09], [0.3, 0.13], [0.75, 0.165], [1, 0.12]])(u), 0.8, curve([[0, 0.86], [0.3, 0.95], [0.7, 1.03], [1, 1.0]])(u)];
      return [c + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5 * w, y0 + (y1 - y0) * Math.sin(a) ** 0.6, bz - 0.01 + (zq - bz + 0.02) * u];
    }, 24, 22), black);
    for (const s of [-1, 1]) {
      profile(p, sand, [[bz + 0.02, 0.86], [bz + 0.12, 0.945], [zq - 0.09, 1.0], [zq + 0.015, 0.985], [zq + 0.055, 0.88], [zq + 0.045, 0.72], [zq - 0.005, 0.62], [zq - 0.06, 0.6], [zq - 0.09, 0.72], [bz + 0.14, 0.81]], c + s * 0.155, 0.045, 0.014);
      profile(p, mat('#3a3c3f', 0.5), [[zq - 0.045, 0.74], [zq + 0.02, 0.74], [zq - 0.01, 0.66], [zq - 0.045, 0.64]], c + s * 0.177, 0.006, 0.002);
      // Tail
      profile(p, sand, [[zt - 0.17, 0.875], [zt - 0.13, 0.9], [zt + 0.14, 0.835], [zt + 0.12, 0.8], [zt - 0.08, 0.82]], c + s * 0.095, 0.03, 0.008);
    }
    // Two-level seat, the rider's at 843 mm
    const long = bz + 0.06 - (zt - 0.14);
    p.add(skin((u, v) => {
      const a = Math.PI * (1 - v);
      const w = curve([[0, 0.085], [0.3, 0.12], [0.6, 0.15], [0.85, 0.12], [1, 0.08]])(u);
      const y1 = curve([[0, 0.925], [0.12, 0.945], [0.38, 0.925], [0.52, 0.86], [0.7, 0.843], [0.88, 0.87], [1, 0.91]])(u);
      const y0 = y1 - 0.085;
      return [c + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.45 * w, y0 + (y1 - y0) * Math.sin(a) ** 0.5, zt - 0.14 + long * u];
    }, 40, 22), seat);
    p.box(black, c - 0.085, c + 0.085, 0.77, 0.86, zt - 0.1, bz + 0.04, 0.02);
    // Rack, top box with bevelled edges, tail light and blank number plate
    for (const s of [-1, 1]) tube(p, iron, 0.011, [c + s * 0.12, 0.84, zt + 0.1], [c + s * 0.13, 0.95, zt + 0.02], [c + s * 0.12, 0.985, zt - 0.12], [c + s * 0.12, 0.985, zt - 0.33]);
    p.box(iron, c - 0.13, c + 0.13, 0.985, 1.0, zt - 0.36, zt - 0.03, 0.006);
    const [b0, b1] = [0.004, 0.36];
    const bonnet = mat('#1c1d1f', 0.5, 0.25);
    p.box(bonnet, c - 0.21, c + 0.21, 1.0, 1.2, b0, b1, 0.03);
    const closing = new THREE.Shape([[-0.212, 0], [0.212, 0], [0.212, 0.06], [0.16, 0.115], [-0.16, 0.115], [-0.212, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)));
    p.add(new THREE.ExtrudeGeometry(closing, { depth: b1 - b0 - 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.01, bevelOffset: -0.006, bevelSegments: 2 }), bonnet, c, 1.205, b0 + 0.01);
    for (const [y0, y1] of [[1.16, 1.27], [1.03, 1.09]]) p.box(silver, c - 0.02, c + 0.02, y0, y1, b0 - 0.012, b0 + 0.004, 0.005);
    p.box(mat('#8c1a1c', 0.25), c - 0.06, c + 0.06, 0.835, 0.87, zt - 0.2, zt - 0.17, 0.008);
    profile(p, black, [[zt - 0.1, 0.82], [zt - 0.17, 0.82], [zt - 0.335, 0.53], [zt - 0.32, 0.52]], c, 0.13, 0.004);
    const plate = p.box(mat('#e9eaea', 0.5), c - 0.11, c + 0.11, 0.51, 0.67, zt - 0.33, zt - 0.325);
    plate.rotation.x = 0.35;
    plate.position.z = zt - 0.31;
    // Rear mudguard close to the wheel, and side stand
    p.add(skin((u, v) => {
      const a = 0.5 + u * 1.9;
      return [c + (v - 0.5) * 0.14, rt + Math.sin(a) * (rt + 0.02 + 0.012 * (1 - (2 * v - 1) ** 2)), zt + Math.cos(a) * (rt + 0.02)];
    }, 20, 6), Object.assign(black.clone(), { side: THREE.DoubleSide }));
    bar(p, [c + 0.12, 0.3, bz + 0.06], [c + 0.26, 0.012, bz - 0.02], 0.013, silver);
    p.box(silver, c + 0.235, c + 0.29, 0, 0.014, bz - 0.05, bz + 0.01, 0.004);
  },
};
