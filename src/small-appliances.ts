import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { hollow, ovenCavity, SOOT } from './inside';
import { mat } from './paint';
import { curved, tube } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture, MicrowaveFace } from './types';

const coat = (m: Furniture) => (m.steel ? mat(m.color!, 0.32, 0.6) : mat(m.color!, 0.3));
const DARK = mat('#1f2224', 0.4);
const RUBBER = mat('#2c2e30', 0.85);
const SMOKED = mat('#15181a', 0.08);
const STEEL = mat('#c6c9ca', 0.25, 0.8);
const LED = mat('#8fd0c4', 0.4);
const WOOD = mat('#a9845a', 0.6);
const CLEAR = new THREE.MeshStandardMaterial({ color: '#d5e4e6', roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
const COFFEE = mat('#2b1a10', 0.2);

/** Turned piece from its outline, as [radius, height] */
const turned = (p: Piece, m: THREE.Material, x: number, y: number, z: number, line: [number, number][]) =>
  p.add(new THREE.LatheGeometry(line.map(([r, k]) => new THREE.Vector2(r, k)), 36), m, x, y, z);
/** Four rubber feet, as tall as `h` */
const feet = (p: Piece, h: number, front = p.d, x = 0.035, z = 0.035) => {
  for (const a of [x, p.w - x]) for (const b of [z, front - z]) p.cyl(RUBBER, 0.011, h, a, h / 2, b);
};

/** Cavity with its turntable, and the door with its controls on the right, from x0 to x1 */
function microwaveFront(p: Piece, c: THREE.Material, [x0, x1, y0, y1]: [number, number, number, number], z0: number, z1: number) {
  const panel = x1 - Math.min(0.11, (x1 - x0) * 0.22);
  hollow(p, mat('#e4e5e2', 0.4), x0 + 0.012, panel - 0.004, y0 + 0.012, y1 - 0.012, 0.03, z0 - 0.002, 0.014);
  const [x, z] = [(x0 + panel) / 2, z0 / 2 + 0.01];
  p.kept(() => p.cyl(mat('#cfdcdc', 0.12), Math.min((panel - x0) / 2 - 0.045, z0 / 2 - 0.04), 0.006, x, y0 + 0.036, z));
  p.box(DARK, panel, x1, y0, y1, z0, z1, 0.003);
  p.box(LED, panel + 0.02, x1 - 0.02, y1 - 0.055, y1 - 0.038, z1, z1 + 0.0008);
  for (let i = 0; i < 9; i++) p.box(M.graphite, panel + 0.02 + (i % 3) * ((x1 - panel - 0.04) / 3) + 0.002, panel + 0.02 + ((i % 3) + 1) * ((x1 - panel - 0.04) / 3) - 0.002, y1 - 0.1 - Math.floor(i / 3) * 0.024, y1 - 0.085 - Math.floor(i / 3) * 0.024, z1, z1 + 0.0008);
  p.box(STEEL, panel + 0.018, x1 - 0.018, y0 + 0.02, y0 + 0.045, z1 - 0.001, z1 + 0.0015, 0.001);
  p.leaf('left', [x0, panel - 0.002, y0, y1], z1, () => {
    p.box(c, x0, panel - 0.002, y0, y1, z0, z1, 0.003);
    p.box(SMOKED, x0 + 0.035, panel - 0.045, y0 + 0.04, y1 - 0.04, z1 - 0.001, z1 + 0.001);
    p.box(SMOKED, x0 + 0.035, panel - 0.045, y0 + 0.04, y1 - 0.04, z0 - 0.0015, z0 + 0.001);
    bar(p, STEEL, [panel - 0.022, y0 + 0.045, z1 + 0.012], [panel - 0.022, y1 - 0.045, z1 + 0.012], 0.005);
    for (const y of [y0 + 0.06, y1 - 0.06]) bar(p, STEEL, [panel - 0.022, y, z1 - 0.001], [panel - 0.022, y, z1 + 0.012], 0.004);
  });
}
export const microwave: Constructor = (p, m, h) => {
  const c = coat(m);
  const [low, z1] = [0.012, p.d - 0.017];
  feet(p, low + 0.002);
  hollow(p, c, 0, p.w, low, h, 0, z1 - 0.024, 0.01);
  microwaveFront(p, c, [0, p.w, low, h], z1 - 0.022, z1);
};
/** Glass or metal of each front, and what is written on it */
const FACES: Record<MicrowaveFace, [body: THREE.Material, marks: THREE.Material]> = {
  black: [mat('#111315', 0.1), mat('#787d80', 0.5)],
  steel: [mat('#b9bdbe', 0.3, 0.6), mat('#3b3f42', 0.5)],
  white: [mat('#f6f7f6', 0.15), mat('#55595c', 0.5)],
};
/** Front of a microwave to be built into a cupboard 60 cm wide, as it is sold */
const FRONT = { w: 0.594, h: 0.382, thick: 0.02, body: 0.317 };
/**
 * A microwave built into a unit, with its front level with the doors beside it and no frame around it: a steel strip at the top, the glass
 * door with its window and, on the right, the controls. `x` and `y` are its lower left corner, and `room` what there is from side to side.
 */
export function builtInMicrowave(p: Piece, m: Furniture, x: number, y: number, room: number) {
  const [body, marks] = FACES[m.face ?? 'black'] ?? FACES.black;
  const w = Math.min(FRONT.w, room - 0.006);
  const [x0, x1] = [x + (room - w) / 2, x + (room + w) / 2];
  const [y0, y1] = [y, y + FRONT.h];
  const [z0, z1] = [p.d - FRONT.thick, p.d];
  const strip = y1 - 0.016;
  const panel = x1 - Math.min(0.125, w * 0.24);
  const back = Math.max(0.005, z0 - FRONT.body);
  p.box(DARK, x0 + 0.017, x1 - 0.017, y0 + 0.004, y1 - 0.012, back, back + 0.02);
  hollow(p, mat('#e4e5e2', 0.4), x0 + 0.022, panel - 0.008, y0 + 0.018, strip - 0.012, back + 0.02, z0 - 0.002, 0.014);
  const deep = z0 - back;
  p.kept(() => p.cyl(mat('#cfdcdc', 0.12), Math.min((panel - x0) / 2 - 0.05, deep / 2 - 0.03), 0.006, (x0 + panel) / 2, y0 + 0.042, back + deep / 2 + 0.01));
  p.box(STEEL, x0, x1, strip, y1, z0, z1, 0.001);
  // Controls: the clock, what is picked and the button that opens it
  p.box(body, panel, x1, y0, strip - 0.002, z0, z1, 0.002);
  const [c0, c1] = [panel + 0.018, x1 - 0.018];
  p.box(SOOT, c0, c1, strip - 0.07, strip - 0.035, z1, z1 + 0.0006);
  p.box(LED, c0 + (c1 - c0) * 0.25, c1 - (c1 - c0) * 0.25, strip - 0.058, strip - 0.047, z1 + 0.0006, z1 + 0.001);
  const wide = (c1 - c0) / 3;
  for (let i = 0; i < 9; i++) {
    const [a, k] = [c0 + (i % 3) * wide, strip - 0.11 - Math.floor(i / 3) * 0.032];
    p.box(marks, a + wide * 0.32, a + wide * 0.68, k, k + 0.007, z1, z1 + 0.0006);
  }
  p.box(marks, c0, c1, y0 + 0.032, y0 + 0.068, z1, z1 + 0.0006);
  p.box(body, c0 + 0.002, c1 - 0.002, y0 + 0.034, y0 + 0.066, z1 + 0.0006, z1 + 0.001);
  p.leaf('left', [x0, panel - 0.002, y0, strip - 0.002], z1, () => {
    const [a, b, c, d] = [x0, panel - 0.002, y0, strip - 0.002];
    p.box(body, a, b, c, d, z0, z1, 0.002);
    // The window, with a thin line around it
    p.box(marks, a + 0.038, b - 0.022, c + 0.052, d - 0.05, z1, z1 + 0.0004);
    p.box(SMOKED, a + 0.041, b - 0.025, c + 0.055, d - 0.053, z1 + 0.0002, z1 + 0.001);
    p.box(SMOKED, a + 0.041, b - 0.025, c + 0.055, d - 0.053, z0 - 0.0015, z0 + 0.001);
  });
}
/**
 * Kitchen wall unit with a microwave below and a cupboard above, as `Build in` used to make it, with a steel frame around a smaller one.
 * Designs saved like that stay as they were: those made now have a `face`.
 */
export const microwaveUnit: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.3);
  const [f0, f1] = [p.d - 0.036, p.d - 0.017];
  const split = Math.min(0.4, h * 0.6);
  hollow(p, c, 0, p.w, 0, split, 0, f0 - 0.002);
  hollow(p, c, 0, p.w, split, h, 0, f0 - 0.002);
  // Frame around the microwave
  const [g, e] = [0.022, 0.003];
  for (const x of [e, p.w - g]) p.box(STEEL, x, x + g - e, 0, split - e, f0, f1);
  for (const y of [0, split - g]) p.box(STEEL, g, p.w - g, y, y + g - e, f0, f1);
  microwaveFront(p, mat('#c6c9ca', 0.32, 0.6), [g + 0.001, p.w - g - 0.001, g, split - g - 0.001], f0, f1);
  p.leaf('up', [e, p.w - e, split, h], f1, () => p.box(c, e, p.w - e, split, h, f0, f1));
};

export const miniOven: Constructor = (p, m, h) => {
  const c = coat(m);
  const [low, f0, f1] = [0.018, p.d - 0.05, p.d - 0.034];
  const panel = p.w - 0.1;
  feet(p, low + 0.002, f1);
  ovenCavity(p, c, 0, panel, low, h, f0 - 0.002);
  p.box(c, 0, panel, low, h, 0, 0.02);
  p.box(c, panel, p.w, low, h, 0, f1, 0.004);
  p.leaf('down', [0.004, panel - 0.004, low + 0.004, h - 0.004], f1, () => {
    const [x0, x1, y0, y1] = [0.004, panel - 0.004, low + 0.004, h - 0.004];
    const g = 0.028;
    for (const y of [y0, y1 - g]) p.box(c, x0, x1, y, y + g, f0, f1, 0.002);
    for (const x of [x0, x1 - g]) p.box(c, x, x + g, y0 + g, y1 - g, f0, f1);
    p.box(M.glazing, x0 + g, x1 - g, y0 + g, y1 - g, f0 + 0.004, f1 - 0.003);
    bar(p, STEEL, [x0 + 0.05, y1 - 0.016, p.d - 0.007], [x1 - 0.05, y1 - 0.016, p.d - 0.007], 0.006);
    for (const x of [x0 + 0.07, x1 - 0.07]) bar(p, STEEL, [x, y1 - 0.016, f1 - 0.001], [x, y1 - 0.016, p.d - 0.007], 0.005);
  });
  for (const k of [0.8, 0.5, 0.2]) {
    const y = low + (h - low) * k;
    p.cyl(DARK, 0.022, 0.018, p.w - 0.05, y, f1 + 0.009, true);
    p.box(STEEL, p.w - 0.0515, p.w - 0.0485, y + 0.004, y + 0.02, f1 + 0.018, f1 + 0.019);
  }
};

/** Rounded, with the basket as a drawer */
export const airFryer: Constructor = (p, m, h) => {
  const c = coat(m);
  const front = p.d - 0.05;
  const [low, mid] = [0.01, h * 0.56];
  feet(p, low + 0.004, front, 0.06, 0.06);
  // Body: three sides and a top around the basket
  for (const x of [0, p.w - 0.024]) p.box(c, x, x + 0.024, low, mid + 0.02, 0.004, front - 0.012, 0.01);
  p.box(c, 0.012, p.w - 0.012, low, mid + 0.03, 0, 0.024, 0.01);
  p.box(SOOT, 0.02, p.w - 0.02, low, low + 0.012, 0.02, front - 0.02);
  p.box(c, 0, p.w, mid - 0.04, h, 0, front - 0.006, 0.045);
  p.box(SMOKED, p.w * 0.2, p.w * 0.8, h - 0.09, h - 0.045, front - 0.008, front - 0.005);
  for (let i = 0; i < 4; i++) p.box(LED, p.w * (0.28 + i * 0.13), p.w * (0.28 + i * 0.13) + 0.012, h - 0.072, h - 0.062, front - 0.005, front - 0.0044);
  p.leaf('out', [0.026, p.w - 0.026, low + 0.014, mid], front, () => {
    const [x0, x1, y0, y1] = [0.028, p.w - 0.028, low + 0.014, mid];
    p.box(c, 0.004, p.w - 0.004, low + 0.004, y1, front - 0.006, front, 0.003);
    for (const x of [x0, x1 - 0.004]) p.box(DARK, x, x + 0.004, y0, y1 - 0.045, 0.04, front - 0.006);
    p.box(DARK, x0, x1, y0, y0 + 0.004, 0.04, front - 0.006);
    p.box(DARK, x0, x1, y0, y1 - 0.045, 0.036, 0.04);
    p.box(DARK, p.w / 2 - 0.017, p.w / 2 + 0.017, mid - 0.075, mid - 0.03, front - 0.002, p.d, 0.008);
    p.kept(() => {
      for (let i = 0; i < 16; i++) {
        const o = p.box(mat('#d9a441', 0.8), -0.03, 0.03, -0.005, 0.005, -0.005, 0.005);
        o.position.set(x0 + 0.05 + ((i * 5) % 7) * ((x1 - x0 - 0.1) / 6), y0 + 0.012 + (i % 3) * 0.009, 0.08 + ((i * 3) % 8) * ((front - 0.17) / 7));
        o.rotation.y = i * 1.3;
      }
    });
  }, p.d * 0.65);
};

/** Induction plate for one pan */
export const portableHob: Constructor = (p, m, h) => {
  feet(p, 0.012);
  p.box(coat(m), 0, p.w, 0.01, h - 0.006, 0, p.d, 0.012);
  p.box(SMOKED, 0.004, p.w - 0.004, h - 0.008, h, 0.004, p.d - 0.004, 0.003);
  const mark = mat('#b9bdbe', 0.5);
  const [x, z] = [p.w / 2, (p.d - 0.07) / 2 + 0.005];
  for (const r of [0.1, 0.06]) p.add(new THREE.RingGeometry(r - 0.0015, r, 48).rotateX(-Math.PI / 2), mark, x, h + 0.0005, z);
  for (const k of [-2, -1, 1, 2]) p.cyl(mark, 0.006, 0.0008, x + k * 0.032, h + 0.0002, p.d - 0.035);
  p.box(LED, x - 0.012, x + 0.012, h, h + 0.0006, p.d - 0.04, p.d - 0.03);
};

/** Pump machine, with its portafilter, a cup below and the steam wand on the right */
export const espressoMachine: Constructor = (p, m, h) => {
  const c = coat(m);
  const [back, front] = [p.d * 0.52, p.d - 0.055];
  const x = p.w * 0.45;
  feet(p, 0.014, front);
  p.box(c, 0, p.w, 0.012, h - 0.012, 0, back, 0.012);
  p.box(c, 0, p.w, h * 0.64, h - 0.012, 0.01, front, 0.012);
  p.box(c, 0, p.w, 0.012, 0.055, 0.01, front, 0.008);
  // Tray with its grille, and the cup warmer above
  p.box(DARK, 0.02, p.w - 0.02, 0.054, 0.0565, back + 0.004, front - 0.012);
  for (let i = 0; i < 9; i++) p.box(STEEL, 0.028 + i * ((p.w - 0.06) / 8) - 0.002, 0.03 + i * ((p.w - 0.06) / 8), 0.056, 0.0585, back + 0.008, front - 0.016);
  for (const z of [0.03, front - 0.03]) bar(p, STEEL, [0.02, h - 0.004, z], [p.w - 0.02, h - 0.004, z], 0.004);
  for (const a of [0.02, p.w - 0.02]) bar(p, STEEL, [a, h - 0.004, 0.03], [a, h - 0.004, front - 0.03], 0.004);
  const z = back + (front - back) * 0.5;
  p.cyl(STEEL, 0.036, 0.03, x, h * 0.64 - 0.014, z);
  p.cyl(STEEL, 0.032, 0.026, x, h * 0.64 - 0.04, z);
  bar(p, DARK, [x, h * 0.64 - 0.04, z + 0.03], [x, h * 0.64 - 0.05, p.d - 0.003], 0.012);
  for (const k of [-1, 1]) bar(p, STEEL, [x, h * 0.64 - 0.05, z], [x + k * 0.012, h * 0.64 - 0.07, z], 0.004);
  turned(p, mat('#efeeea', 0.3), x, 0.0585, z, [[0, 0], [0.018, 0], [0.03, 0.02], [0.032, 0.05], [0.029, 0.05], [0.027, 0.022], [0, 0.006]]);
  p.cyl(COFFEE, 0.027, 0.002, x, 0.095, z);
  tube(p, STEEL, [[p.w - 0.035, h * 0.66, z], [p.w - 0.035, h * 0.5, z + 0.01], [p.w - 0.03, h * 0.27, z + 0.03]], 0.0045, 0.03);
  // Pressure gauge and controls
  p.cyl(STEEL, 0.022, 0.006, x, h * 0.82, front + 0.002, true);
  p.cyl(mat('#f4f3ef', 0.4), 0.018, 0.007, x, h * 0.82, front + 0.0025, true);
  p.box(DARK, x - 0.001, x + 0.001, h * 0.82, h * 0.82 + 0.014, front + 0.006, front + 0.0068);
  for (const a of [0.14, 0.24]) p.cyl(STEEL, 0.009, 0.008, p.w * a, h * 0.82, front + 0.003, true);
  p.cyl(DARK, 0.018, 0.022, p.w - 0.045, h * 0.82, front + 0.01, true);
};

/** Drip machine with its glass jug */
export const filterCoffee: Constructor = (p, m, h) => {
  const c = coat(m);
  const [x, z, back] = [p.w / 2, p.d * 0.62, p.d * 0.3];
  const r = Math.min(p.w * 0.38, p.d * 0.27);
  p.box(c, 0, p.w, 0, 0.035, 0, p.d - 0.02, 0.012);
  p.box(c, 0, p.w, 0.02, h, 0, back, 0.012);
  p.box(c, 0, p.w, h * 0.68, h, 0, p.d - 0.04, 0.018);
  p.cyl(STEEL, r * 0.9, 0.004, x, 0.036, z);
  p.cyl(DARK, r * 0.5, 0.02, x, h * 0.67, z);
  const tall = h * 0.62 - 0.04;
  const jug = curved([[r * 0.86, 0], [r, tall * 0.3], [r * 0.9, tall * 0.7], [r * 0.62, tall * 0.92]], 16);
  turned(p, CLEAR, x, 0.04, z, jug);
  turned(p, COFFEE, x, 0.041, z, [[0, 0], [r * 0.84, 0], [r * 0.97, tall * 0.3], [r * 0.93, tall * 0.5], [0, tall * 0.5]]);
  p.cyl(DARK, r * 0.66, 0.014, x, 0.04 + tall * 0.94, z);
  // The handle towards the front
  tube(p, DARK, [[x, 0.04 + tall * 0.93, z + r * 0.6], [x, 0.04 + tall * 0.93, p.d - 0.008], [x, 0.04 + tall * 0.3, p.d - 0.008], [x, 0.04 + tall * 0.25, z + r * 0.96]], 0.007, 0.02);
  p.box(LED, x - 0.01, x + 0.01, 0.014, 0.02, p.d - 0.0205, p.d - 0.0195);
  p.box(CLEAR, p.w * 0.12, p.w * 0.2, h * 0.75, h * 0.92, p.d - 0.041, p.d - 0.039);
};

/** Two slots, with the bread showing and the lever at the right end */
export const slotToaster: Constructor = (p, m, h) => {
  const c = coat(m);
  const [body, end, deep] = [h - 0.03, p.w - 0.025, p.d - 0.008];
  p.box(DARK, 0.012, end - 0.012, 0, 0.022, 0.012, deep - 0.012, 0.006);
  p.box(c, 0, end, 0.014, body, 0, deep, 0.032);
  p.box(STEEL, 0.035, end - 0.035, body - 0.002, body + 0.001, 0.025, deep - 0.025);
  for (const z of [deep * 0.34, deep * 0.66]) {
    p.box(SOOT, 0.045, end - 0.045, body - 0.001, body + 0.0018, z - 0.014, z + 0.014);
    const x = (z < deep / 2 ? 0.42 : 0.58) * end;
    p.box(mat('#c98d4e', 0.9), x - 0.05, x + 0.05, body - 0.05, h, z - 0.007, z + 0.007, 0.006);
  }
  p.box(SOOT, end - 0.001, end + 0.0008, body * 0.35, body * 0.85, deep / 2 - 0.004, deep / 2 + 0.004);
  p.box(DARK, end - 0.002, p.w, body * 0.68, body * 0.8, deep / 2 - 0.022, deep / 2 + 0.022, 0.005);
  p.cyl(DARK, 0.013, 0.012, end - 0.05, body * 0.35, deep + 0.001, true);
};

/** Kettle on its base, with the handle on the right */
export const kettle: Constructor = (p, m, h) => {
  const c = coat(m);
  const r = Math.min(p.d / 2, p.w * 0.36);
  const [x, z] = [r + 0.022, p.d / 2];
  p.cyl(DARK, r * 0.96, 0.018, x, 0.009, z);
  const body = h - 0.04;
  turned(p, c, x, 0.02, z, curved([[r * 0.98, 0], [r, body * 0.12], [r * 0.86, body * 0.55], [r * 0.68, body - 0.02]], 20));
  turned(p, c, x, 0.02, z, [[0, 0], [r * 0.98, 0]]);
  turned(p, c, x, body, z, [[r * 0.68, 0], [r * 0.6, 0.012], [0, 0.018]]);
  p.cyl(DARK, 0.011, 0.024, x, h - 0.012, z);
  // Spout
  const s = new THREE.Shape();
  const top = body - 0.004;
  s.moveTo(x - r * 0.6, top).lineTo(0, top).lineTo(x - r * 0.8, body * 0.66).closePath();
  p.add(new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelThickness: 0.004, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 2 }), c, 0, 0, z - 0.013);
  tube(p, DARK, [[x + r * 0.6, body - 0.01, z], [p.w - 0.009, body - 0.01, z], [p.w - 0.009, body * 0.3, z], [x + r * 0.9, body * 0.25, z]], 0.009, 0.035);
};

export const blender: Constructor = (p, m, h) => {
  const c = coat(m);
  const [x, z] = [p.w / 2, (p.d - 0.03) / 2];
  const r = Math.min(p.w / 2, z);
  const low = h * 0.32;
  turned(p, c, x, 0, z, [[0, 0], [r * 0.98, 0], [r, 0.012], [r * 0.72, low], [0, low]]);
  p.cyl(DARK, 0.018, 0.016, x, low * 0.45, z + r * 0.88, true);
  p.cyl(DARK, r * 0.62, 0.022, x, low + 0.01, z);
  const [y, tall] = [low + 0.02, h - low - 0.055];
  turned(p, CLEAR, x, y, z, [[r * 0.56, 0], [r * 0.62, 0.01], [r * 0.86, tall]]);
  turned(p, mat('#d98a9b', 0.5), x, y + 0.001, z, [[0, 0], [r * 0.54, 0], [r * 0.6, 0.01], [r * 0.71, tall * 0.5], [0, tall * 0.5]]);
  p.cyl(DARK, r * 0.88, 0.02, x, y + tall + 0.008, z);
  p.cyl(DARK, r * 0.4, h - y - tall - 0.016, x, (h + y + tall + 0.016) / 2, z);
  // Handle towards the front
  tube(p, DARK, [[x, y + tall * 0.9, z + r * 0.8], [x, y + tall * 0.9, p.d - 0.008], [x, y + tall * 0.2, p.d - 0.008], [x, y + tall * 0.15, z + r * 0.62]], 0.008, 0.025);
};

/** Stand mixer seen from its side: the bowl on the left and the column on the right */
export const standMixer: Constructor = (p, m, h) => {
  const c = coat(m);
  const z = p.d / 2;
  const r = Math.min(p.d / 2, p.w * 0.32);
  const x = r + 0.004;
  p.box(c, r * 0.5, p.w, 0, 0.035, z - p.d * 0.34, z + p.d * 0.34, 0.014);
  p.cyl(c, r * 0.66, 0.034, x, 0.018, z);
  p.box(c, p.w * 0.74, p.w - 0.012, 0.02, h * 0.72, z - 0.042, z + 0.042, 0.022);
  // The head, rounded, with a steel ring at its end
  const head = p.add(new THREE.CapsuleGeometry(0.052, p.w - 0.02 - 0.104, 10, 24), c, p.w / 2 + 0.002, h - 0.062, z);
  head.rotation.z = Math.PI / 2;
  head.scale.set(1.19, 1, 1.05);
  p.cyl(STEEL, 0.03, 0.03, x, h - 0.128, z);
  const [y, tall] = [0.036, h * 0.42];
  turned(p, mat('#c6c9ca', 0.25, 0.8), x, y, z, [[0, 0], [r * 0.5, 0], [r * 0.55, 0.012], [r * 0.9, tall * 0.45], [r * 0.99, tall], [r * 0.95, tall], [r * 0.86, tall * 0.48], [0, 0.014]]);
  p.cyl(mat('#efe3c8', 0.9), r * 0.8, 0.004, x, y + tall * 0.42, z);
  // Whisk
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    const at = (k: number, q: number): [number, number, number] => [x + Math.cos(a) * k, q, z + Math.sin(a) * k];
    tube(p, STEEL, [at(0.006, h - 0.14), at(0.04, y + tall * 0.75), at(0.03, y + tall * 0.4), at(-0.03, y + tall * 0.4), at(-0.04, y + tall * 0.75), at(-0.006, h - 0.14)], 0.0016, 0.03);
  }
  p.cyl(STEEL, 0.014, 0.012, p.w * 0.68, h - 0.062, z + 0.058, true);
};

/** Citrus squeezer: cone, bowl and spout over a glass */
export const juicer: Constructor = (p, m, h) => {
  const c = coat(m);
  const r = Math.min(p.w / 2, p.d * 0.45);
  const [x, z] = [p.w / 2, r];
  const mid = h * 0.62;
  turned(p, c, x, 0, z, [[0, 0], [r * 0.8, 0], [r * 0.82, 0.01], [r * 0.62, 0.03], [r * 0.6, mid], [0, mid]]);
  turned(p, STEEL, x, mid - 0.01, z, [[0, 0], [r * 0.7, 0], [r, 0.045], [r * 0.96, 0.045], [r * 0.68, 0.008], [0, 0.008]]);
  const cone = h - mid;
  turned(p, WOOD, x, mid, z, curved([[r * 0.52, 0], [r * 0.46, cone * 0.45], [r * 0.24, cone * 0.85], [0, cone]], 18));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    bar(p, WOOD, [x + Math.cos(a) * r * 0.52, mid + 0.006, z + Math.sin(a) * r * 0.52], [x + Math.cos(a) * r * 0.22, mid + cone * 0.86, z + Math.sin(a) * r * 0.22], 0.004);
  }
  const g = [p.d - 0.031, h * 0.36] as const;
  bar(p, STEEL, [x, mid - 0.012, z + r * 0.55], [x, mid - 0.03, g[0]], 0.009);
  turned(p, CLEAR, x, 0, g[0], [[0, 0.002], [0.024, 0], [0.03, g[1]]]);
  p.cyl(mat('#f0a13a', 0.4), 0.024, g[1] * 0.6, x, g[1] * 0.3 + 0.004, g[0]);
};
