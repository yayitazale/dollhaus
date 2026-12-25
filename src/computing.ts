import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { mat } from './paint';
import { rod } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const body = (m: Furniture, roughness = 0.45) => mat(m.color!, roughness);
const LED = mat('#7fd6a3', 0.4);
const DARK = mat('#17181a', 0.5);
const KEY = mat('#2b2d30', 0.7);

/** A picture on a screen, in the colours of the house of the logo. It looks towards +z from `z`. */
export function picture(p: Piece | THREE.Group, x0: number, x1: number, y0: number, y1: number, z: number) {
  const g = p instanceof THREE.Group ? p : p.g;
  const put = (geometry: THREE.BufferGeometry, color: string, x: number, y: number, k: number) => {
    const o = new THREE.Mesh(geometry, mat(color, 0.35));
    o.position.set(x, y, z + k * 0.0004);
    g.add(o);
  };
  const [w, h] = [x1 - x0, y1 - y0];
  put(new THREE.PlaneGeometry(w, h), '#22384a', (x0 + x1) / 2, (y0 + y1) / 2, 0);
  const r = h * 0.34;
  const [cx, cy] = [(x0 + x1) / 2, y0];
  put(new THREE.CircleGeometry(r * 1.5, 40, 0, Math.PI), '#1f7a72', cx - w * 0.14, cy, 1);
  put(new THREE.CircleGeometry(r, 40, 0, Math.PI), '#e3b23c', cx + w * 0.2, cy, 2);
  put(new THREE.CircleGeometry(r * 0.42, 32), '#c4452f', cx + w * 0.24, y0 + h * 0.72, 1);
}

/** Computers by design */
export const COMPUTERS: Record<string, Constructor> = {
  /** Case with a front grille, two fans and a glass side */
  tower(p, m, h) {
    const c = body(m);
    const g = 0.012;
    for (const x of [0.02, p.w - 0.05]) p.box(DARK, x, x + 0.03, 0, 0.014, 0.03, p.d - 0.03);
    p.box(c, 0, g, 0.014, h, 0, p.d - 0.02, 0.003);
    p.box(c, g, p.w - 0.004, h - g, h, 0, p.d - 0.02);
    p.box(c, g, p.w - 0.004, 0.014, 0.014 + g, 0, p.d - 0.02);
    p.box(c, g, p.w - 0.004, 0.02, h - g, 0, g);
    p.box(mat('#2a3138', 0.15), p.w - 0.005, p.w, 0.016, h - 0.002, 0.002, p.d - 0.022);
    p.box(c, 0, p.w, 0.014, h, p.d - 0.02, p.d - 0.004, 0.006);
    p.box(DARK, 0.022, p.w - 0.022, 0.04, h - 0.06, p.d - 0.005, p.d - 0.002, 0.001);
    const r = Math.min(p.w / 2 - 0.03, (h - 0.12) / 4 - 0.004);
    for (const y of [0.05 + r, h - 0.07 - r]) {
      p.add(new THREE.TorusGeometry(r, 0.0035, 8, 40), mat('#6fb7b0', 0.4), p.w / 2, y, p.d - 0.0035);
      for (let i = 0; i < 7; i++) {
        const blade = p.box(KEY, -r * 0.42, r * 0.42, -r * 0.13, r * 0.13, -0.0005, 0.0005);
        const a = (i / 7) * Math.PI * 2;
        blade.position.set(p.w / 2 + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, p.d - 0.0015);
        blade.rotation.z = a + 0.45;
      }
    }
    p.cyl(M.steel, 0.007, 0.004, p.w / 2, h - 0.032, p.d - 0.003, true);
    p.box(LED, p.w / 2 + 0.02, p.w / 2 + 0.03, h - 0.034, h - 0.03, p.d - 0.005, p.d - 0.0032);
  },
  /** Everything behind the screen, on a foot of bent sheet */
  'all-in-one'(p, m, h) {
    const c = body(m, 0.35);
    const z = p.d * 0.45;
    const low = h * 0.21;
    p.box(c, 0, p.w, low, h, z, z + 0.018, 0.008);
    p.box(DARK, 0.008, p.w - 0.008, low + 0.065, h - 0.008, z + 0.0175, z + 0.0188, 0.0005);
    picture(p, 0.018, p.w - 0.018, low + 0.075, h - 0.018, z + 0.0194);
    p.box(M.steel, p.w / 2 - 0.09, p.w / 2 + 0.09, 0, 0.006, 0, p.d, 0.003);
    const leg = p.box(M.steel, p.w / 2 - 0.06, p.w / 2 + 0.06, 0, h * 0.5, 0, 0.006, 0.002);
    leg.rotation.x = 0.16;
    leg.position.z = 0.045;
  },
  /** Open laptop */
  laptop(p, m, h) {
    const c = body(m, 0.35);
    const depth = p.w * 0.69;
    const back = p.d - depth;
    p.box(c, 0, p.w, 0.002, 0.015, back, p.d, 0.004);
    p.box(DARK, 0.02, p.w - 0.02, 0.0145, 0.0158, back + 0.02, back + depth * 0.56, 0.0004);
    const [rows, across] = [5, 13];
    const [kw, kd] = [(p.w - 0.046) / across, (depth * 0.56 - 0.026) / rows];
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < across; k++) {
        const long = i === rows - 1 && k >= 4 && k <= 8;
        if (long && k > 4) continue;
        p.box(KEY, 0.023 + k * kw + 0.001, 0.023 + (k + (long ? 5 : 1)) * kw - 0.001, 0.0157, 0.0172, back + 0.023 + i * kd + 0.001, back + 0.023 + (i + 1) * kd - 0.001);
      }
    p.box(mat('#8d9194', 0.4), p.w * 0.34, p.w * 0.66, 0.0149, 0.0155, back + depth * 0.62, p.d - 0.012);
    // The lid leans back from the hinge as far as the depth and the height leave it
    const lid = new THREE.Group();
    const length = Math.hypot(h - 0.015, back - 0.003);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(p.w, length, 0.006), c);
    panel.position.set(p.w / 2, length / 2, -0.003);
    panel.castShadow = true;
    lid.add(panel);
    picture(lid, 0.01, p.w - 0.01, 0.018, length - 0.01, 0.0006);
    lid.position.set(0, 0.014, back + 0.002);
    lid.rotation.x = -Math.atan2(back - 0.006, h - 0.015);
    p.g.add(lid);
  },
};

/** Screens by design: they stand on a table */
export const MONITORS: Record<string, Constructor> = {
  standard(p, m, h) {
    const c = body(m);
    const z = p.d * 0.5;
    const low = h * 0.22;
    p.box(c, 0, p.w, low, h, z, z + 0.03, 0.006);
    picture(p, 0.008, p.w - 0.008, low + 0.016, h - 0.008, z + 0.0304);
    p.box(c, p.w / 2 - 0.12, p.w / 2 + 0.12, 0, 0.012, 0.005, p.d, 0.005);
    p.box(c, p.w / 2 - 0.03, p.w / 2 + 0.03, 0.01, h * 0.62, z - 0.045, z - 0.022, 0.006);
    p.box(c, p.w / 2 - 0.05, p.w / 2 + 0.05, h * 0.5, h * 0.72, z - 0.024, z + 0.002, 0.004);
  },
  /** Curved around whoever sits in front */
  ultrawide(p, m, h) {
    const c = body(m);
    const low = h * 0.23;
    const deep = Math.min(0.07, p.d * 0.3);
    const z = p.d * 0.42;
    const half = p.w / 2;
    // Radius of the arc that goes `deep` in from side to side
    const r = (half * half + deep * deep) / (2 * deep);
    const at = (x: number) => z + r - Math.sqrt(r * r - (x - half) ** 2);
    const slab = (x0: number, x1: number, y0: number, y1: number, from: number, to: number, material: THREE.Material) => {
      const s = new THREE.Shape();
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        s[i ? 'lineTo' : 'moveTo'](x, at(x) + from);
      }
      for (let i = n; i >= 0; i--) {
        const x = x0 + ((x1 - x0) * i) / n;
        s.lineTo(x, at(x) + to);
      }
      const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
      g.rotateX(Math.PI / 2);
      p.add(g, material, 0, y1, 0);
    };
    slab(0, p.w, low, h, 0, 0.028, c);
    const [y0, y1] = [low + 0.014, h - 0.008];
    slab(0.008, p.w - 0.008, y0, y1, 0.028, 0.0286, mat('#22384a', 0.35));
    slab(p.w * 0.08, p.w * 0.36, y0, y0 + (y1 - y0) * 0.34, 0.0286, 0.029, mat('#1f7a72', 0.35));
    slab(p.w * 0.36, p.w * 0.5, y0, y0 + (y1 - y0) * 0.62, 0.0286, 0.029, mat('#e3b23c', 0.35));
    slab(p.w * 0.5, p.w * 0.78, y0, y0 + (y1 - y0) * 0.2, 0.0286, 0.029, mat('#c4452f', 0.35));
    p.box(c, half - 0.03, half + 0.03, 0.01, h * 0.62, z - 0.055, z - 0.03, 0.006);
    p.box(c, half - 0.06, half + 0.06, h * 0.48, h * 0.74, z - 0.034, z + 0.006, 0.004);
    // Two feet that open towards the front
    for (const s of [-1, 1]) bar(p, c, [half, 0.009, z - 0.04], [half + s * 0.2, 0.009, p.d - 0.012], 0.009);
    bar(p, c, [half, 0.009, z - 0.04], [half, 0.009, 0.01], 0.009);
  },
};

/** Keyboard with a mouse on its right */
export const keyboard: Constructor = (p, m, h) => {
  const c = body(m);
  const w = p.w * 0.72;
  p.box(c, 0, w, 0, h * 0.6, 0.01, p.d - 0.01, 0.005);
  const [rows, across] = [5, 16];
  const [kw, kd] = [(w - 0.016) / across, (p.d - 0.036) / rows];
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < across; k++) {
      const long = i === rows - 1 && k >= 4 && k <= 9;
      if (long && k > 4) continue;
      const accent = i === 0 && k === 0;
      p.box(accent ? mat('#c4452f', 0.6) : mat('#e4e2dc', 0.7), 0.008 + k * kw + 0.0012, 0.008 + (k + (long ? 6 : 1)) * kw - 0.0012, h * 0.58, h * 0.86, 0.018 + i * kd + 0.0012, 0.018 + (i + 1) * kd - 0.0012, 0.0015);
    }
  const mouse = p.add(new THREE.SphereGeometry(0.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), c, p.w - 0.032, 0, p.d * 0.52);
  mouse.scale.set(0.062, h * 2, 0.11);
  p.box(DARK, p.w - 0.035, p.w - 0.029, h * 0.86, h * 0.97, p.d * 0.52 - 0.036, p.d * 0.52 - 0.018, 0.002);
};

export const printer: Constructor = (p, m, h) => {
  const c = body(m);
  p.box(c, 0, p.w, 0.008, h * 0.86, 0, p.d * 0.86, 0.015);
  p.box(mat('#3a3d40', 0.5), 0.008, p.w - 0.008, h * 0.86 - 0.002, h, 0.004, p.d * 0.82, 0.01);
  for (const x of [0.05, p.w - 0.05]) for (const z of [0.05, p.d * 0.78]) p.cyl(DARK, 0.012, 0.01, x, 0.005, z);
  const front = p.d * 0.86;
  p.box(DARK, p.w * 0.13, p.w * 0.87, h * 0.2, h * 0.46, front - 0.004, front + 0.001);
  // Tray with a printed sheet
  p.box(mat('#3a3d40', 0.5), p.w * 0.15, p.w * 0.85, h * 0.2, h * 0.24, front - 0.02, p.d, 0.004);
  p.box(mat('#fbfaf6', 0.9), p.w * 0.24, p.w * 0.76, h * 0.242, h * 0.25, front - 0.02, p.d - 0.006);
  p.box(mat('#c4452f', 0.9), p.w * 0.3, p.w * 0.45, h * 0.25, h * 0.252, front + 0.004, p.d - 0.02);
  p.box(DARK, p.w * 0.62, p.w * 0.9, h * 0.58, h * 0.77, front - 0.002, front + 0.002);
  p.box(mat('#6fa7bd', 0.35), p.w * 0.65, p.w * 0.76, h * 0.62, h * 0.73, front + 0.001, front + 0.0028);
  p.cyl(LED, 0.005, 0.002, p.w * 0.84, h * 0.675, front + 0.0025, true);
};

export const wifiRouter: Constructor = (p, m, h) => {
  const c = body(m);
  const thick = Math.min(0.035, h * 0.3);
  p.box(c, 0, p.w, 0.004, thick, 0.016, p.d, 0.008);
  p.box(DARK, 0.02, p.w - 0.02, 0, 0.006, 0.03, p.d - 0.02);
  for (let i = 0; i < 5; i++) p.box(LED, p.w * 0.36 + i * p.w * 0.06, p.w * 0.36 + i * p.w * 0.06 + 0.006, thick * 0.45, thick * 0.6, p.d - 0.001, p.d + 0.0006);
  for (let i = 0; i < 9; i++) p.box(DARK, p.w * 0.2, p.w * 0.8, thick - 0.0005, thick + 0.0004, 0.045 + i * (p.d - 0.08) / 9, 0.049 + i * (p.d - 0.08) / 9);
  for (const k of [0.07, 0.36, 0.64, 0.93]) {
    p.cyl(DARK, 0.006, 0.02, p.w * k, thick * 0.6, 0.01, true);
    bar(p, c, [p.w * k, thick * 0.6, 0.007], [p.w * k, h, 0.007], 0.0065, 0.005);
  }
};

/** What gives WiFi, by where it goes. The one for the ceiling hangs from its top. */
export const ceilingAntenna: Constructor = (p, m, h) => {
  const r = p.w / 2;
  const c = body(m, 0.5);
  p.add(new THREE.CylinderGeometry(r * 0.9, r * 0.94, h * 0.35, 48), c, r, h * 0.825, r);
  const shell = p.add(new THREE.SphereGeometry(r, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), c, r, h * 0.68, r);
  shell.scale.y = (h * 0.68) / r;
  const ring = p.add(new THREE.TorusGeometry(r * 0.42, 0.0022, 8, 48), mat('#5aa9d6', 0.4), r, h * 0.068, r);
  ring.rotation.x = Math.PI / 2;
};
export const wallAntenna: Constructor = (p, m, h) => {
  const c = body(m, 0.5);
  p.box(DARK, p.w * 0.25, p.w * 0.75, h * 0.25, h * 0.75, 0, p.d * 0.4);
  p.box(c, 0, p.w, 0, h, p.d * 0.35, p.d, Math.min(p.d * 0.3, 0.014));
  p.box(LED, p.w / 2 - 0.012, p.w / 2 + 0.012, h * 0.12, h * 0.12 + 0.004, p.d - 0.001, p.d + 0.0006);
};
export const tableAntenna: Constructor = (p, m, h) => {
  const r = p.w / 2;
  p.cyl(DARK, r * 0.86, 0.008, r, 0.004, r);
  p.cyl(mat('#5aa9d6', 0.4), r * 0.93, 0.004, r, 0.009, r);
  p.add(new THREE.CylinderGeometry(r * 0.9, r, h - 0.011, 48), body(m, 0.6), r, 0.011 + (h - 0.011) / 2, r);
  p.cyl(DARK, r * 0.72, 0.001, r, h, r);
};

/** Network storage: a box with a drawer for each disk */
export const nas: Constructor = (p, m, h) => {
  const c = body(m);
  p.box(c, 0, p.w, 0.006, h, 0, p.d - 0.012, 0.005);
  for (const x of [0.02, p.w - 0.02]) for (const z of [0.03, p.d - 0.04]) p.cyl(DARK, 0.008, 0.008, x, 0.004, z);
  const n = Math.max(2, Math.round((p.w - 0.04) / 0.036));
  const [x0, x1] = [0.008, p.w - 0.034];
  const each = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    p.box(DARK, x0 + i * each + 0.0015, x0 + (i + 1) * each - 0.0015, 0.018, h - 0.014, p.d - 0.013, p.d, 0.002);
    p.box(M.steel, x0 + (i + 0.5) * each - 0.004, x0 + (i + 0.5) * each + 0.004, 0.03, h * 0.36, p.d - 0.001, p.d + 0.002, 0.001);
  }
  for (let i = 0; i < n; i++) p.box(LED, p.w - 0.02, p.w - 0.014, h - 0.03 - i * 0.012, h - 0.026 - i * 0.012, p.d - 0.013, p.d - 0.0112);
  p.cyl(M.steel, 0.007, 0.003, p.w - 0.017, 0.035, p.d - 0.011, true);
};

/** Small cabinet for the wall, with a glass door: patch panel, switch and what is left over */
export const networkRack: Constructor = (p, m, h) => {
  const c = body(m);
  const g = 0.016;
  const door = p.d - 0.022;
  for (const x of [0, p.w - g]) p.box(c, x, x + g, 0, h, 0, door);
  for (const y of [0, h - g]) p.box(c, g, p.w - g, y, y + g, 0, door);
  p.box(DARK, g, p.w - g, g, h - g, 0, 0.01);
  const e = 0.03;
  for (const x of [0, p.w - e]) p.box(c, x, x + e, 0, h, door + 0.002, p.d, 0.003);
  for (const y of [0, h - e]) p.box(c, e, p.w - e, y, y + e, door + 0.002, p.d, 0.003);
  p.box(M.glazing, e, p.w - e, e, h - e, door + 0.008, door + 0.012);
  const [x0, x1, front] = [0.04, p.w - 0.04, door - 0.05];
  const unit = 0.044;
  const units = Math.floor((h - 2 * e) / (unit + 0.006));
  const steel = mat('#8f9497', 0.45, 0.4);
  const cables = [mat('#5aa9d6', 0.6), mat('#e3b23c', 0.6), mat('#c4452f', 0.6)];
  for (let i = 0; i < units; i++) {
    const y1 = h - e - 0.004 - i * (unit + 0.006);
    const y0 = y1 - unit;
    if (i > 3) break;
    p.box(i === 1 ? steel : KEY, x0, x1, y0, y1, 0.06, front, 0.002);
    if (i < 2)
      for (let k = 0; k < 12; k++) {
        const x = x0 + 0.03 + (k * (x1 - x0 - 0.06)) / 11;
        p.box(i ? DARK : steel, x - 0.007, x + 0.007, y0 + 0.014, y0 + 0.027, front, front + 0.001);
        if (i) p.box(LED, x - 0.003, x + 0.003, y0 + 0.032, y0 + 0.0345, front, front + 0.0008);
        // A short cable from each port to the one below
        if (!i && k % 2 === 0) rod(p, cables[(k / 2) % 3], [[x, y0 + 0.02, front], [x, y0 + 0.008, front + 0.024], [x, y0 - 0.018, front + 0.024], [x, y0 - 0.029, front]], 0.0026);
      }
    else for (let k = 0; k < 3; k++) p.box(k ? DARK : LED, x0 + 0.03 + k * 0.03, x0 + (k ? 0.052 : 0.036) + k * 0.03, y0 + 0.018, y0 + (k ? 0.026 : 0.024), front, front + 0.001);
  }
  p.box(M.steel, p.w - 0.02, p.w - 0.01, h * 0.45, h * 0.55, p.d - 0.001, p.d + 0.004, 0.002);
};

/** Lens looking towards +z of the group it is in */
const lens = (p: Piece, x: number, y: number, z: number, r: number) => {
  p.cyl(DARK, r, 0.004, x, y, z, true);
  p.cyl(mat('#2c4a66', 0.08), r * 0.5, 0.0045, x, y, z + 0.0004, true);
};

/** Security cameras, by where they go */
export const ceilingCamera: Constructor = (p, m, h) => {
  const r = p.w / 2;
  const c = body(m);
  p.add(new THREE.CylinderGeometry(r, r * 0.94, h * 0.45, 48), c, r, h * 0.775, r);
  const dome = p.add(new THREE.SphereGeometry(r * 0.72, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#1b2126', 0.05), r, h * 0.552, r);
  dome.scale.y = (h * 0.552) / (r * 0.72);
};
export const wallCamera: Constructor = (p, m, h) => {
  const c = body(m);
  const x = p.w / 2;
  p.cyl(c, Math.min(x, h * 0.34), 0.016, x, h * 0.36, 0.008, true);
  rod(p, c, [[x, h * 0.36, 0.012], [x, h * 0.36, p.d * 0.22], [x, h * 0.5, p.d * 0.32]], 0.009);
  const r = h * 0.27;
  const tilt = 0.12;
  const [z0, z1] = [p.d * 0.2, p.d - 0.022];
  const shaft = p.cyl(c, r, z1 - z0, x, h * 0.66, (z0 + z1) / 2, true);
  shaft.rotation.x = Math.PI / 2 + tilt;
  // The hood that keeps the rain off
  const hood = p.box(c, x - r * 1.15, x + r * 1.15, -0.004, 0.004, -(p.d - z0 - 0.004) / 2, (p.d - z0 - 0.004) / 2, 0.003);
  hood.position.set(x, h * 0.94, (z0 + p.d) / 2);
  hood.rotation.x = tilt;
  const half = (z1 - z0) / 2;
  const eye = p.cyl(DARK, r * 0.86, 0.004, x, h * 0.66 - Math.sin(tilt) * (half + 0.001), (z0 + z1) / 2 + Math.cos(tilt) * (half + 0.001), true);
  eye.rotation.x = Math.PI / 2 + tilt;
  const glass = p.cyl(mat('#2c4a66', 0.08), r * 0.42, 0.006, eye.position.x, eye.position.y, eye.position.z + 0.0004, true);
  glass.rotation.x = Math.PI / 2 + tilt;
};
export const tableCamera: Constructor = (p, m, h) => {
  const c = body(m);
  const r = p.w / 2;
  p.cyl(c, r * 0.95, 0.01, r, 0.005, r);
  p.cyl(c, 0.008, h * 0.4, r, h * 0.2, r);
  p.box(c, 0.004, p.w - 0.004, h * 0.36, h, r * 0.35, r * 1.6, 0.016);
  lens(p, r, h * 0.72, r * 1.6 + 0.0005, r * 0.62);
  p.cyl(LED, 0.0025, 0.002, r, h * 0.46, r * 1.6 + 0.0005, true);
};
