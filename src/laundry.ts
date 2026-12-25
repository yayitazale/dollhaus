import * as THREE from 'three';
import { bar } from './fitted-furniture';
import type { Piece } from './fixtures';
import { drum, hollow } from './inside';
import { mat } from './paint';
import { rod, tube } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const DARK = mat('#1c1f22', 0.35);
const RUBBER = mat('#3a3c3f', 0.8);
const CHROME = mat('#c9cccd', 0.25, 0.8);
const LED = mat('#8fd0c4', 0.4);
const legs = (m: Furniture, always: string) => (m.legs as string | undefined) ?? always;
const CLOTHES = ['#e9e6df', '#8fa6a3', '#c98f5a', '#45586b', '#d8cfbe', '#b0584a'].map((c) => mat(c, 0.95));

/** Machine with a round door, from y0 to y1. The dryer has a glass that lets you see inside and no drawer for the powder. */
function machine(p: Piece, m: Furniture, y0: number, y1: number, dryer: boolean) {
  const c = mat(m.color!, 0.3);
  const [f0, f1] = [p.d - 0.052, p.d - 0.036];
  const foot = y0 + 0.018;
  for (const x of [0.05, p.w - 0.05]) for (const z of [0.06, f0 - 0.05]) p.cyl(RUBBER, 0.02, 0.02, x, y0 + 0.01, z);
  hollow(p, c, 0, p.w, foot, y1, 0, f0);
  const panel = y1 - 0.135;
  const r = Math.min(p.w * 0.27, (panel - y0) * 0.3);
  const y = foot + (panel - foot) * 0.53;
  const x = p.w / 2;
  drum(p, c, 0, p.w, foot, panel - 0.002, f0, f1, [x, y], r);
  const R = r + 0.055;
  p.leaf('left', [x - R, x + R, y - R, y + R], f1, () => {
    p.add(new THREE.TorusGeometry(R - 0.026, 0.026, 14, 48).scale(1, 1, 0.9), dryer ? c : CHROME, x, y, f1 + 0.01);
    p.cyl(DARK, R - 0.03, 0.016, x, y, f1 + 0.01, true);
    p.add(new THREE.SphereGeometry(r * 0.86, 32, 16).scale(1, 1, 0.12), mat('#33424c', 0.08), x, y, f1 + 0.016);
    p.box(dryer ? CHROME : DARK, x + R - 0.034, x + R - 0.018, y - 0.045, y + 0.045, f1 + 0.026, f1 + 0.034, 0.003);
  });
  p.box(c, 0, p.w, panel, y1, f0, f1, 0.004);
  if (!dryer) p.box(c, 0.025, p.w * 0.32, panel + 0.03, y1 - 0.028, f1 - 0.004, f1 + 0.004, 0.003);
  p.cyl(CHROME, 0.03, 0.022, x, panel + 0.067, f1 + 0.009, true);
  p.cyl(c, 0.023, 0.026, x, panel + 0.067, f1 + 0.011, true);
  p.box(DARK, p.w * 0.64, p.w - 0.035, panel + 0.042, y1 - 0.042, f1 - 0.001, f1 + 0.002);
  p.box(LED, p.w * 0.68, p.w * 0.78, panel + 0.06, panel + 0.074, f1 + 0.002, f1 + 0.0028);
}
export const washingMachine: Constructor = (p, m, h) => machine(p, m, 0, h, false);
export const dryer: Constructor = (p, m, h) => machine(p, m, 0, h, true);
/** The dryer on top of the washing machine, with the strip that joins them */
export const laundryTower: Constructor = (p, m, h) => {
  const half = h / 2;
  machine(p, m, 0, half - 0.006, false);
  p.box(CHROME, 0.004, p.w - 0.004, half - 0.006, half + 0.014, 0.01, p.d - 0.045);
  machine(p, m, half, h, true);
};

/** Narrow, loaded through the lid */
export const topLoader: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.3);
  const [g, top, back] = [0.025, h - 0.045, 0.13];
  for (const x of [0.05, p.w - 0.05]) for (const z of [0.05, p.d - 0.05]) p.cyl(RUBBER, 0.02, 0.02, x, 0.01, z);
  p.box(c, 0, p.w, 0.018, h - 0.34, 0, p.d, 0.006);
  for (const x of [0, p.w - g]) p.box(c, x, x + g, h - 0.35, top, 0, p.d, 0.003);
  p.box(c, g, p.w - g, h - 0.35, top, 0, back);
  p.box(c, g, p.w - g, h - 0.35, top, p.d - g, p.d, 0.003);
  // The top of the drum, with its flaps
  const lying = p.cyl(CHROME, Math.min(0.17, (p.d - back) / 2 - 0.05), p.w - 2 * g - 0.03, p.w / 2, h - 0.3, (back + p.d) / 2);
  lying.rotation.z = Math.PI / 2;
  p.box(DARK, g, p.w - g, h - 0.345, h - 0.34, back, p.d - g);
  // Controls at the back, always in sight
  p.box(c, 0, p.w, top, h, 0, back, 0.005);
  p.box(DARK, 0.03, p.w - 0.13, h - 0.001, h + 0.0008, 0.035, back - 0.03);
  p.cyl(CHROME, 0.026, 0.012, p.w - 0.07, h - 0.004, back / 2);
  p.leaf('up', [0, p.w, top + 0.002, h], back + 0.002, () => {
    p.box(c, 0, p.w, top + 0.002, h, back + 0.002, p.d, 0.006);
    p.box(DARK, p.w / 2 - 0.06, p.w / 2 + 0.06, h - 0.025, h - 0.015, p.d - 0.002, p.d + 0.0008);
  });
};

/** Round robot in front of its dock */
export const robotVacuum: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.4);
  const r = Math.min(p.w / 2, 0.175);
  const x = p.w / 2;
  p.box(c, x - p.w * 0.42, x + p.w * 0.42, 0.1, h, 0, 0.19, 0.025);
  p.box(c, x - p.w * 0.42, x + p.w * 0.42, 0, 0.03, 0, 0.22, 0.008);
  p.box(DARK, x - p.w * 0.38, x + p.w * 0.38, 0.02, 0.11, 0.004, 0.09);
  p.box(DARK, x - p.w * 0.42, x + p.w * 0.42, h * 0.62, h * 0.63, 0.1892, 0.191);
  p.box(LED, x - 0.015, x + 0.015, h * 0.8, h * 0.81, 0.19, 0.1912);
  const z = p.d - r;
  p.cyl(DARK, r - 0.01, 0.02, x, 0.018, z);
  p.cyl(c, r, 0.055, x, 0.053, z);
  p.cyl(c, r - 0.008, 0.006, x, 0.083, z);
  p.cyl(DARK, 0.045, 0.02, x, 0.094, z - 0.03);
  p.cyl(CHROME, 0.036, 0.003, x, 0.105, z - 0.03);
  p.cyl(LED, 0.009, 0.002, x, 0.087, z + r * 0.55);
};

/** Upright vacuum cleaner hanging on its stand */
export const stickVacuum: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.4);
  const x = p.w / 2;
  const post = 0.045;
  const tubeZ = 0.13;
  p.box(DARK, 0.03, p.w - 0.03, 0, 0.014, 0, p.d - 0.02, 0.006);
  p.box(DARK, x - 0.022, x + 0.022, 0.012, h * 0.8, post - 0.012, post + 0.012, 0.004);
  p.box(DARK, x - 0.035, x + 0.035, h * 0.72, h * 0.82, post, tubeZ - 0.03, 0.006);
  // Head, tube and body, one over the other
  p.box(DARK, 0, p.w, 0.016, 0.07, tubeZ - 0.035, p.d, 0.018);
  p.box(c, 0.02, p.w - 0.02, 0.055, 0.082, tubeZ - 0.02, p.d - 0.03, 0.012);
  p.cyl(RUBBER, 0.024, 0.07, x, 0.1, tubeZ);
  p.cyl(CHROME, 0.017, h * 0.55, x, 0.12 + h * 0.275, tubeZ);
  const y = 0.12 + h * 0.55;
  p.cyl(c, 0.027, 0.05, x, y, tubeZ);
  p.cyl(mat('#7f9299', 0.12), 0.05, h * 0.13, x, y + h * 0.09, tubeZ + 0.03);
  p.cyl(c, 0.056, 0.045, x, y + h * 0.17, tubeZ + 0.03);
  p.cyl(DARK, 0.045, 0.006, x, y + h * 0.17 + 0.025, tubeZ + 0.03);
  const low = y + h * 0.13;
  tube(p, c, [[x, low, tubeZ - 0.015], [x, h - 0.018, tubeZ - 0.02], [x, h - 0.018, tubeZ + 0.09], [x, low + 0.045, tubeZ + 0.075]], 0.016, 0.05);
};

/** Ironing board open, with its iron on the rest. The point is on the left. */
export const ironingBoard: Constructor = (p, m, h) => {
  const steel = mat(legs(m, '#c9cbcc'), 0.3, 0.6);
  const [y, half, c] = [h - 0.13, p.d / 2, p.d / 2];
  const s = new THREE.Shape();
  const end = p.w - 0.24;
  s.moveTo(0, 0).bezierCurveTo(0, -half * 0.75, p.w * 0.2, -half, p.w * 0.42, -half).lineTo(end - 0.03, -half).quadraticCurveTo(end, -half, end, -half + 0.03).lineTo(end, half - 0.03).quadraticCurveTo(end, half, end - 0.03, half).lineTo(p.w * 0.42, half).bezierCurveTo(p.w * 0.2, half, 0, half * 0.75, 0, 0);
  const top = p.add(new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelThickness: 0.005, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 2, curveSegments: 20 }), mat(m.color!, 0.95), 0, y - 0.005, c);
  top.rotation.x = -Math.PI / 2;
  // Rest for the iron, of wire
  for (const z of [c - 0.1, c, c + 0.1]) bar(p, steel, [end - 0.04, y - 0.012, z], [p.w - 0.006, y - 0.012, z], 0.005);
  for (const x of [end + 0.05, p.w - 0.006]) bar(p, steel, [x, y - 0.012, c - 0.12], [x, y - 0.012, c + 0.12], 0.005);
  // Two crossed legs, one narrower than the other
  for (const [x0, x1, w] of [[p.w * 0.2, p.w * 0.74, half - 0.03], [p.w * 0.74, p.w * 0.24, half - 0.075]]) {
    for (const k of [-1, 1]) bar(p, steel, [x0, 0.014, c + k * w], [x1, y - 0.014, c + k * w * 0.55], 0.011);
    bar(p, steel, [x0, 0.014, c - half + 0.012], [x0, 0.014, c + half - 0.012], 0.013);
    bar(p, steel, [x1, y - 0.014, c - w * 0.55], [x1, y - 0.014, c + w * 0.55], 0.009);
  }
  // The iron, lying on the rest with its point to the board
  const [x, base] = [p.w - 0.012, y - 0.006];
  const sole = new THREE.Shape();
  sole.moveTo(0, -0.052).lineTo(-0.1, -0.052).quadraticCurveTo(-0.18, -0.045, -0.215, 0).quadraticCurveTo(-0.18, 0.045, -0.1, 0.052).lineTo(0, 0.052).closePath();
  const flat = (material: THREE.Material, y0: number, deep: number, k: number) => {
    const o = p.add(new THREE.ExtrudeGeometry(sole, { depth: deep, bevelEnabled: false, curveSegments: 12 }), material, x - (1 - k) * 0.1, y0, c);
    o.scale.set(k, k, 1);
    o.rotation.x = -Math.PI / 2;
  };
  const accent = mat('#2f8f86', 0.4);
  flat(CHROME, base, 0.008, 1);
  flat(accent, base + 0.008, 0.032, 0.94);
  flat(mat('#efeeea', 0.4), base + 0.04, 0.022, 0.78);
  tube(p, accent, [[x - 0.035, base + 0.05, c], [x - 0.03, h - 0.013, c], [x - 0.15, h - 0.013, c], [x - 0.165, base + 0.055, c]], 0.012, 0.03);
};

/** Folding clothes horse with its two wings open and some washing */
export const clothesHorse: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.4);
  const [r, y] = [0.009, h - 0.12];
  const wing = p.w * 0.29;
  const [x0, x1] = [wing, p.w - wing];
  const [a, b] = [r, p.d - r];
  const frame = (points: [number, number][]) => {
    for (const z of [a, b]) for (let i = 1; i < points.length; i++) bar(p, c, [...points[i - 1], z], [...points[i], z], r);
    for (const [x, q] of points) bar(p, c, [x, q, a], [x, q, b], r);
  };
  const [left, right] = [[r, h - r], [p.w - r, h - r]] as [number, number][];
  frame([left, [x0, y], [x1, y], right]);
  // Wires between the two sides
  const wires: [number, number][] = [];
  for (let i = 1; i < 5; i++) wires.push([r + (x0 - r) * (i / 5), h - r + (y - h + r) * (i / 5)], [p.w - r + (x1 - p.w + r) * (i / 5), h - r + (y - h + r) * (i / 5)]);
  for (let i = 1; i < 7; i++) wires.push([x0 + ((x1 - x0) * i) / 7, y]);
  for (const [x, q] of wires) bar(p, c, [x, q, a], [x, q, b], 0.003);
  // Crossed legs
  for (const [from, to, k] of [[x0 + 0.02, x1 - 0.03, 0], [x1 - 0.02, x0 + 0.03, 0.02]]) {
    for (const z of [a + k, b - k]) bar(p, c, [to, r, z], [from, y, z], r);
    bar(p, c, [to, r, a], [to, r, b], r);
  }
  for (const [x, low] of [[x0 * 0.45, 0.4], [x1 + wing * 0.6, 0.3]]) bar(p, c, [x, h - 0.055, a], [(x + (x < p.w / 2 ? x0 : x1)) / 2 + (x < p.w / 2 ? 0.06 : -0.06), y - low * 0.4, a], 0.005);
  /** A cloth over a wire, hanging on both sides */
  const hang = (x: number, q: number, z0: number, z1: number, front: number, back: number, which: number) => {
    const s = [[-0.004, -back], [-0.006, 0.002], [0, 0.0065], [0.006, 0.002], [0.004, -front], [0.0005, -front], [0.002, -0.001], [-0.002, -0.001], [-0.0005, -back]].map(([u, k]) => new THREE.Vector2(u, k));
    p.add(new THREE.ExtrudeGeometry(new THREE.Shape(s), { depth: z1 - z0, bevelEnabled: false }), CLOTHES[which], x, q, z0);
  };
  const each = (x1 - x0) / 7;
  hang(x0 + each, y, 0.05, p.d * 0.62, 0.36, 0.3, 0);
  hang(x0 + each * 3, y, p.d * 0.2, p.d - 0.06, 0.42, 0.34, 1);
  hang(x0 + each * 5, y, 0.06, p.d * 0.5, 0.26, 0.22, 2);
  hang(x0 + each * 5, y, p.d * 0.56, p.d - 0.06, 0.2, 0.24, 5);
  hang(...(wires[2] as [number, number]), 0.08, p.d - 0.1, 0.3, 0.26, 3);
  hang(...(wires[3] as [number, number]), 0.1, p.d * 0.55, 0.22, 0.24, 4);
};

/** Canvas bag on a wooden frame, half full */
export const laundryBasket: Constructor = (p, m, h) => {
  const wood = mat(legs(m, '#a9845a'), 0.6);
  const bag = mat(m.color!, 0.95);
  const [r, rim, low, g] = [0.012, h - 0.012, h * 0.16, 0.012];
  const [x0, x1, z0, z1] = [0.02, p.w - 0.02, 0.03, p.d - 0.03];
  for (const z of [r, p.d - r]) {
    // Crossed at each end, as folding stools are
    bar(p, wood, [r, 0.012, z], [p.w - r, rim, z], r);
    bar(p, wood, [p.w - r, 0.012, z], [r, rim, z], r);
  }
  for (const x of [r, p.w - r]) for (const y of [0.012, rim]) bar(p, wood, [x, y, r], [x, y, p.d - r], r);
  for (const x of [x0, x1 - g]) p.box(bag, x, x + g, low, rim - 0.004, z0, z1, 0.004);
  for (const z of [z0, z1 - g]) p.box(bag, x0, x1, low, rim - 0.03, z, z + g, 0.004);
  p.box(bag, x0, x1, low, low + g, z0, z1, 0.004);
  const [w, d] = [x1 - x0 - 2 * g, z1 - z0 - 2 * g];
  const pile = Math.min(w, d * 1.7);
  for (let i = 0; i < 7; i++) {
    const o = p.add(new THREE.SphereGeometry(1, 16, 10).scale(pile * 0.27, 0.05, pile * 0.22), CLOTHES[i % 6], x0 + g + w * (0.28 + ((i * 3) % 7) * 0.073), rim - 0.1 + (i % 3) * 0.017, z0 + g + pile * 0.27 + (d - pile * 0.54) * (((i * 2) % 5) / 4));
    o.rotation.y = i * 0.9;
  }
  rod(p, bag, [[p.w / 2 - 0.07, rim - 0.03, z1 - 0.002], [p.w / 2 - 0.05, rim - 0.09, z1 + 0.006], [p.w / 2 + 0.05, rim - 0.09, z1 + 0.006], [p.w / 2 + 0.07, rim - 0.03, z1 - 0.002]], 0.006);
};
