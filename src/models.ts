import * as THREE from 'three';
import { M, type Piece } from './fixtures';
import type { Constructor } from './furniture';
import { gloss, mat } from './paint';

type Point3 = [number, number, number];

/** Tube through several points */
function tube(p: Piece, points: Point3[], r: number, m: THREE.Material) {
  const c = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.2);
  return p.add(new THREE.TubeGeometry(c, points.length * 8, r, 10), m);
}

/** Back cushion, curved towards the sides. `y` and `z` are the centre; `curve`, how far the edges come forward. */
export function backrest(p: Piece, m: THREE.Material, width: number, height: number, y: number, z: number, curve: number, drop: number, thick = 0.03) {
  const [a, b, r] = [width / 2, height / 2, Math.min(width, height) * 0.24];
  // Cut into strips so that it can be curved
  const g = new THREE.BoxGeometry(width, height, thick, 24, 16, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = b * Math.sin((pos.getY(i) / b) * (Math.PI / 2));
    // Round corners: each height has its width, with more strips near the edges
    const d = Math.max(0, Math.abs(v) - (b - r));
    const x = pos.getX(i) * ((a - r + Math.sqrt(Math.max(0, r * r - d * d))) / a);
    pos.setXYZ(i, x, v, pos.getZ(i) + curve * (x / a) ** 2);
  }
  g.computeVertexNormals();
  const o = p.add(g, m, p.w / 2, y, z);
  o.rotation.x = -drop;
  return o;
}

/** Swivel chair base: five spokes with castors and the column, up to height `y` */
export function star(p: Piece, y: number, r: number) {
  const [cx, cz] = [p.w / 2, p.d / 2];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    tube(p, [[cx, 0.115, cz], [cx + s * r * 0.55, 0.095, cz + c * r * 0.55], [cx + s * r, 0.07, cz + c * r]], 0.017, M.black);
    p.add(new THREE.SphereGeometry(0.018, 12, 8), M.black, cx + s * r, 0.07, cz + c * r);
    for (const l of [-0.014, 0.014]) {
      const o = p.cyl(M.black, 0.028, 0.018, cx + s * r + c * l, 0.028, cz + c * r - s * l);
      o.rotation.set(0, a, Math.PI / 2);
    }
  }
  p.cyl(M.black, 0.028, y - 0.1, cx, 0.1 + (y - 0.1) / 2, cz);
  p.box(M.black, cx - 0.09, cx + 0.09, y - 0.04, y, cz - 0.12, cz + 0.12, 0.012);
}

/** Specific shop models. They replace the generic drawing of their type when the item has `model`. */
export const MODELS: Record<string, Constructor> = {
  /** VIKHAMMER nightstand: drawer, open gap and metal legs */
  vikhammer(p, m, h) {
    const c = mat(m.color!, 0.55);
    const [g, floor] = [0.018, 0.3];
    const [z0, z1] = [0.004, p.d];
    p.box(c, 0, p.w, h - g, h, 0, z1);
    p.box(c, 0, p.w, floor, floor + g, z0, z1);
    p.box(c, g, p.w - g, h - 0.14, h - 0.128, z0, z1 - 0.02);
    for (const x of [0, p.w - g]) p.box(c, x, x + g, floor + g, h - g, z0, z1);
    p.box(c, g, p.w - g, floor + g, h - g, z0, z0 + 0.006);
    // Flush drawer: the handle is the slot above
    p.box(c, g + 0.002, p.w - g - 0.002, h - 0.128, h - g - 0.012, z1 - 0.02, z1 - 0.004);
    for (const x of [0.012, p.w - 0.034]) for (const z of [0.012, p.d - 0.034]) p.box(M.black, x, x + 0.022, 0, floor, z, z + 0.022);
  },
  /** NYMÅNE table lamp: low shade with glass above and below, and a round base */
  'nymane-table'(p, _m, h) {
    const c = p.w / 2;
    p.cyl(M.white, 0.09, 0.02, c, 0.01, c);
    p.cyl(M.white, 0.0085, h - 0.12, c, 0.02 + (h - 0.12) / 2, c);
    p.cyl(M.white, c, 0.092, c, h - 0.054, c);
    const glazing = gloss('#fff0d8', 0.7);
    p.cyl(glazing, c - 0.008, 0.004, c, h - 0.004, c);
    p.cyl(glazing, c - 0.008, 0.004, c, h - 0.102, c);
  },
  /** VIHALS chair: upholstered seat and back on steel tube */
  vihals(p, m, h) {
    const t = mat(m.color!, 0.95);
    const [c, s] = [p.w / 2, 0.48];
    p.box(t, c - 0.225, c + 0.225, s - 0.045, s, 0.1, p.d - 0.02, 0.022);
    backrest(p, t, 0.43, 0.27, h - 0.135, 0.05, 0.035, 0.14);
    for (const l of [-1, 1]) {
      // The back leg goes up to the backrest
      tube(p, [[c + l * (p.w / 2 - 0.012), 0, 0.012], [c + l * 0.2, s - 0.06, 0.13], [c + l * 0.17, s + 0.04, 0.075], [c + l * 0.16, h - 0.12, 0.045]], 0.0095, M.black);
      tube(p, [[c + l * (p.w / 2 - 0.012), 0, p.d - 0.012], [c + l * 0.2, s - 0.05, p.d - 0.1]], 0.0095, M.black);
      tube(p, [[c + l * 0.2, s - 0.052, 0.13], [c + l * 0.2, s - 0.052, p.d - 0.1]], 0.0095, M.black);
    }
    tube(p, [[c - 0.2, s - 0.055, 0.14], [c + 0.2, s - 0.055, 0.14]], 0.0095, M.black);
  },
  /** MARKUS office chair: high mesh back, headrest and loop arms */
  markus(p, m, h) {
    const t = mat(m.color!, 0.85);
    const [c, s] = [p.w / 2, 0.5];
    star(p, s - 0.06, 0.27);
    p.box(t, c - 0.255, c + 0.255, s - 0.07, s, 0.1, p.d - 0.02, 0.034);
    backrest(p, mat(m.color!, 0.7), 0.46, h - s - 0.24, s + 0.04 + (h - s - 0.24) / 2, 0.075, 0.045, 0.06, 0.014);
    backrest(p, t, 0.36, 0.18, h - 0.1, 0.06, 0.03, 0.02, 0.05);
    for (const l of [-1, 1]) {
      tube(p, [[c + l * 0.17, s - 0.05, 0.12], [c + l * 0.17, s + 0.15, 0.075], [c + l * 0.14, h - 0.12, 0.04]], 0.011, M.black);
      const x = c + l * (p.w / 2 - 0.028);
      tube(p, [[c + l * 0.24, s - 0.03, 0.4], [x, s + 0.02, 0.41], [x, s + 0.17, 0.4], [x, s + 0.2, 0.34], [x, s + 0.2, 0.16], [c + l * 0.22, s + 0.18, 0.07]], 0.012, M.black);
      p.box(M.black, x - 0.026, x + 0.026, s + 0.195, s + 0.222, 0.14, 0.37, 0.012);
    }
  },
  /** SPELBREDD chair with arms: upholstered seat and back, rounded and without headrest */
  spelbredd(p, m, h) {
    const t = mat(m.color!, 0.98);
    const [c, s] = [p.w / 2, 0.48];
    star(p, s - 0.08, 0.3);
    p.box(t, c - 0.255, c + 0.255, s - 0.08, s, 0.13, p.d - 0.06, 0.038);
    backrest(p, t, 0.47, h - s + 0.02, (h + s) / 2 - 0.01, 0.1, 0.07, 0.12, 0.045);
    for (const l of [-1, 1]) {
      const x = c + l * 0.29;
      tube(p, [[c + l * 0.23, s - 0.05, 0.42], [x, s, 0.43], [x, s + 0.17, 0.41], [x, s + 0.2, 0.34], [x, s + 0.2, 0.2], [c + l * 0.23, s + 0.18, 0.11]], 0.012, M.black);
    }
  },
};
