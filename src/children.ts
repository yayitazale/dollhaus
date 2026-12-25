import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { mat } from './paint';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const legsOf = (m: Furniture, def = m.color!) => (m.legs as string | undefined) ?? def;
const RED = '#c4452f';
const BLUE = '#2f5d8a';
const YELLOW = '#e3b23c';
const GREEN = '#5d7f5a';

/** Round bars between two points of the floor, no further apart than a child's head allows */
function bars(p: Piece, material: THREE.Material, [x0, z0]: [number, number], [x1, z1]: [number, number], y0: number, y1: number) {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.068);
  for (let i = 1; i < n; i++) {
    const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
    p.cyl(material, 0.0075, y1 - y0, x, (y0 + y1) / 2, z);
  }
}

/** Cots by design */
export const COTS: Record<string, Constructor> = {
  /** Bars on the four sides. Its long side goes against the wall. */
  bars(p, m, h) {
    const c = mat(m.color!, 0.5);
    const a = 0.042;
    const base = 0.27;
    for (const x of [0, p.w - a]) for (const z of [0, p.d - a]) p.box(c, x, x + a, 0, h, z, z + a, 0.012);
    for (const [y0, y1] of [[base - 0.05, base], [h - 0.055, h - 0.015]]) {
      for (const z of [0.008, p.d - 0.034]) p.box(c, a, p.w - a, y0, y1, z, z + 0.026, 0.006);
      for (const x of [0.008, p.w - 0.034]) p.box(c, x, x + 0.026, y0, y1, a, p.d - a, 0.006);
    }
    for (const z of [0.021, p.d - 0.021]) bars(p, c, [a, z], [p.w - a, z], base, h - 0.055);
    for (const x of [0.021, p.w - 0.021]) bars(p, c, [x, a], [x, p.d - a], base, h - 0.055);
    p.box(c, 0.03, p.w - 0.03, base - 0.02, base, 0.03, p.d - 0.03);
    p.box(mat('#f4f1ea', 0.95), 0.038, p.w - 0.038, base, base + 0.12, 0.038, p.d - 0.038, 0.03);
    // A blanket at the foot, tucked in at the sides
    p.box(mat((m.cover as string | undefined) ?? '#c9d0cb', 0.95), p.w * 0.56, p.w - 0.036, base + 0.06, base + 0.137, 0.036, p.d - 0.036, 0.03);
  },
  /** Goes beside a bed with its head to the wall, open on the right down to the mattress */
  bedside(p, m, h) {
    const c = mat(m.color!, 0.5);
    const a = 0.036;
    const base = 0.38;
    const open = base + 0.09;
    for (const z of [0, p.d - a]) {
      p.box(c, 0, a, 0, h, z, z + a, 0.01);
      p.box(c, p.w - a, p.w, 0, h, z, z + a, 0.01);
      for (const [y0, y1] of [[base - 0.05, base], [h - 0.05, h - 0.012]]) p.box(c, a, p.w - a, y0, y1, z + 0.006, z + 0.03, 0.006);
      bars(p, c, [a, z + 0.018], [p.w - a, z + 0.018], base, h - 0.05);
    }
    for (const [y0, y1] of [[base - 0.05, base], [h - 0.05, h - 0.012]]) p.box(c, 0.006, 0.03, y0, y1, a, p.d - a, 0.006);
    bars(p, c, [0.018, a], [0.018, p.d - a], base, h - 0.05);
    p.box(c, p.w - 0.03, p.w - 0.006, base - 0.05, open, a, p.d - a, 0.008);
    p.box(c, a, p.w - a, 0.12, 0.138, a / 2, p.d - a / 2, 0.004);
    p.box(c, 0.028, p.w - 0.028, base - 0.02, base, 0.028, p.d - 0.028);
    p.box(mat('#f4f1ea', 0.95), 0.034, p.w - 0.034, base, base + 0.085, 0.034, p.d - 0.034, 0.028);
    p.box(mat((m.cover as string | undefined) ?? '#d9c9ac', 0.95), 0.032, p.w - 0.032, base + 0.04, base + 0.102, p.d * 0.56, p.d - 0.032, 0.028);
  },
};

/**
 * Play cupboard in the manner of the one by Alma Siedhoff-Buscher for the children's room of the Haus am Horn, of 1923:
 * a tall cupboard whose door has an opening for puppets, open shelves, and loose painted boxes to sit on, stack and ride.
 */
export const toyCupboard: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.55);
  const inside = mat('#e9e2d3', 0.7);
  const paint = (color: string) => mat(color, 0.5);
  const g = 0.018;
  const tall = p.w * 0.36;
  const shelves = p.w * 0.7;
  /** Hollow body, open at the front */
  const body = (x0: number, x1: number, y0: number, y1: number) => {
    for (const x of [x0, x1 - g]) p.box(c, x, x + g, y0, y1, 0, p.d - 0.02);
    for (const y of [y0, y1 - g]) p.box(c, x0 + g, x1 - g, y, y + g, 0, p.d - 0.02);
    p.box(inside, x0 + g, x1 - g, y0 + g, y1 - g, 0, 0.008);
  };
  body(0, tall, 0, h);
  // The door, around the opening of the theatre
  const front = p.d - 0.02;
  const [ox0, ox1, oy0, oy1] = [0.075, tall - 0.075, h * 0.57, h * 0.87];
  p.leaf('left', [0.002, tall - 0.002, 0.03, h - 0.002], p.d, () => {
    p.box(paint(BLUE), 0.002, tall - 0.002, 0.03, oy0, front, p.d);
    p.box(paint(BLUE), 0.002, tall - 0.002, oy1, h - 0.002, front, p.d);
    p.box(paint(BLUE), 0.002, ox0, oy0, oy1, front, p.d);
    p.box(paint(BLUE), ox1, tall - 0.002, oy0, oy1, front, p.d);
    // Curtains gathered to the sides
    bar(p, M.steel, [ox0 - 0.02, oy1 - 0.012, front - 0.03], [ox1 + 0.02, oy1 - 0.012, front - 0.03], 0.005);
    for (let i = 0; i < 4; i++) for (const x of [ox0 + 0.006 + i * 0.024, ox1 - 0.006 - i * 0.024]) p.cyl(paint(RED), 0.014, oy1 - oy0 - 0.01, x, (oy0 + oy1) / 2, front - 0.03);
    p.box(paint(YELLOW), ox0 - 0.02, ox1 + 0.02, oy0 - 0.018, oy0, front, p.d + 0.012, 0.003);
    p.cyl(M.black, 0.013, 0.02, tall - 0.04, h * 0.4, p.d + 0.008, true);
  });

  // Open shelves, lower
  const top = h * 0.72;
  body(tall, shelves, 0, top);
  for (const [k, color] of [[0.36, YELLOW], [0.69, RED]] as const) p.box(paint(color), tall + g, shelves - g, top * k, top * k + g, 0.008, p.d - 0.03);
  const things: [number, number, number, number, string][] = [[0.05, 0.13, 0.69, 0.15, BLUE], [0.15, 0.2, 0.69, 0.11, YELLOW], [0.22, 0.3, 0.69, 0.18, GREEN], [0.06, 0.24, 0.36, 0.1, GREEN], [0.09, 0.19, 0.46, 0.08, RED]];
  for (const [x0, x1, y, high, color] of things) if (tall + x1 < shelves - g) p.box(paint(color), tall + x0, tall + x1, top * y + g, top * y + g + high, 0.08, 0.24, 0.004);
  p.box(paint(RED), tall + g + 0.006, shelves - g - 0.006, g + 0.004, top * 0.31, 0.05, p.d - 0.03, 0.004);
  p.cyl(M.black, 0.022, 0.004, (tall + shelves) / 2, top * 0.21, p.d - 0.029, true);

  // Loose boxes: the one below is on wheels, and the one on top is a seat
  const [bx0, bx1] = [shelves + 0.012, p.w];
  const box = (x0: number, x1: number, y0: number, y1: number, z1: number, color: string, side: string) => {
    p.box(paint(color), x0, x1, y0, y1, 0.01, z1 - 0.012, 0.004);
    p.box(paint(side), x0, x1, y0, y1, z1 - 0.012, z1, 0.004);
    p.box(M.black, (x0 + x1) / 2 - 0.05, (x0 + x1) / 2 + 0.05, y1 - 0.075, y1 - 0.05, z1 - 0.001, z1 + 0.0015);
  };
  for (const x of [bx0 + 0.05, bx1 - 0.05]) for (const z of [0.07, p.d - 0.07]) p.cyl(M.black, 0.025, 0.02, x, 0.025, z).rotation.z = Math.PI / 2;
  box(bx0, bx1, 0.05, h * 0.3, p.d, YELLOW, YELLOW);
  box(bx0 + 0.03, bx1 - 0.09, h * 0.3, h * 0.51, p.d - 0.05, GREEN, RED);
};

/** Drawers and an open shelf with baskets, with a padded mat on top inside a raised edge */
export const changingUnit: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.5);
  const basket = mat('#c9a677', 0.95);
  const g = 0.02;
  const foot = 0.09;
  // The mat lies on `top`, and the edge goes up to the height of the piece
  const top = h - 0.1;
  const front = p.d - 0.02;
  for (const x of [0, p.w - g]) p.box(c, x, x + g, foot, h, 0, front, 0.004);
  p.box(c, g, p.w - g, foot, h, 0, 0.018, 0.004);
  p.box(c, g, p.w - g, top - g, top, 0.018, front);
  p.box(c, g, p.w - g, foot, foot + g, 0.018, front);
  p.box(c, g, p.w - g, top - g, top + 0.035, front, p.d, 0.004);
  for (const x of [0.035, p.w - 0.035]) for (const z of [0.035, p.d - 0.045]) p.cyl(mat(legsOf(m), 0.55), 0.017, foot, x, foot / 2, z);
  // The shelf takes the lower part and two drawers the rest
  const shelf = foot + (top - foot) * 0.42;
  p.box(c, g, p.w - g, shelf - g, shelf, 0.018, front);
  const each = (top - g - shelf) / 2;
  for (const i of [0, 1]) {
    const [y0, y1] = [shelf + i * each + 0.002, shelf + (i + 1) * each - 0.002];
    p.box(c, 0.003, p.w - 0.003, y0, y1, front, p.d - 0.002, 0.004);
    for (const x of [p.w * 0.25, p.w * 0.75]) p.cyl(mat(legsOf(m), 0.55), 0.014, 0.022, x, (y0 + y1) / 2, p.d + 0.008, true);
  }
  const half = (p.w - 2 * g) / 2;
  for (const i of [0, 1]) {
    const [x0, x1] = [g + i * half + 0.015, g + (i + 1) * half - 0.015];
    const high = foot + g + (shelf - foot - 2 * g) * 0.78;
    p.box(basket, x0, x1, foot + g, high, 0.05, front - 0.015, 0.018);
    p.box(M.black, (x0 + x1) / 2 - 0.045, (x0 + x1) / 2 + 0.045, high - 0.06, high - 0.038, front - 0.016, front - 0.013);
  }
  // The mat is higher at the sides
  const pad = mat((m.cover as string | undefined) ?? '#f1ece1', 0.9);
  const [x0, x1] = [g + 0.012, p.w - g - 0.012];
  p.box(pad, x0, x1, top, top + 0.045, 0.03, front - 0.006, 0.02);
  for (const [z0, z1] of [[0.03, 0.12], [front - 0.096, front - 0.006]]) p.box(pad, x0, x1, top, top + 0.075, z0, z1, 0.03);
};

/** Low table with a chair on each side */
export const playSet: Constructor = (p, m, h) => {
  const top = mat(m.color!, 0.5);
  const leg = mat(legsOf(m, YELLOW), 0.5);
  const table = h * 0.92;
  const [z0, z1] = [p.d * 0.23, p.d * 0.77];
  p.box(top, 0, p.w, table - 0.022, table, z0, z1, 0.01);
  for (const x of [0.05, p.w - 0.05]) for (const z of [z0 + 0.05, z1 - 0.05]) bar(p, leg, [x + (x > p.w / 2 ? 0.02 : -0.02), 0, z], [x, table - 0.02, z], 0.013, 0.019);
  const seat = h * 0.52;
  const half = 0.14;
  for (const s of [-1, 1]) {
    // From the back of each chair towards the table
    const at = (u: number) => (s < 0 ? u : p.d - u);
    const box = (material: THREE.Material, x0: number, x1: number, y0: number, y1: number, u0: number, u1: number, r: number) => p.box(material, x0, x1, y0, y1, Math.min(at(u0), at(u1)), Math.max(at(u0), at(u1)), r);
    const c = p.w / 2;
    box(top, c - half, c + half, seat - 0.018, seat, 0.02, 0.29, 0.008);
    box(top, c - half, c + half, h - 0.1, h, 0.006, 0.022, 0.007);
    for (const x of [c - half + 0.025, c + half - 0.025]) {
      bar(p, leg, [x, 0, at(0.014)], [x, h - 0.03, at(0.022)], 0.011);
      bar(p, leg, [x, 0, at(0.28)], [x, seat - 0.015, at(0.262)], 0.011);
    }
  }
};

/** Open box on castors, with rope handles and some toys that stick out */
export const toyChest: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.55);
  const rope = mat('#d9d2c3', 0.95);
  const g = 0.016;
  const y = 0.055;
  for (const x of [0.06, p.w - 0.06]) for (const z of [0.06, p.d - 0.06]) p.cyl(M.black, 0.026, 0.022, x, 0.026, z).rotation.z = Math.PI / 2;
  for (const z of [0, p.d - g]) p.box(c, 0, p.w, y, h, z, z + g, 0.004);
  for (const x of [0.001, p.w - g - 0.001]) p.box(c, x, x + g, y, h, g, p.d - g, 0.004);
  p.box(c, g, p.w - g, y, y + g, g, p.d - g);
  for (const x of [p.w * 0.3, p.w * 0.7]) p.cyl(M.black, 0.009, 0.003, x, h - 0.07, p.d, true);
  const handle = p.add(new THREE.TorusGeometry(p.w * 0.2, 0.007, 8, 28, Math.PI), rope, p.w / 2, h - 0.07, p.d + 0.004);
  handle.scale.y = 0.45;
  handle.rotation.z = Math.PI;
  // They lie on a bed of toys that does not need drawing
  const level = h - 0.13;
  p.box(mat(BLUE, 0.8), g, p.w - g, level - 0.02, level, g, p.d - g);
  const ball = Math.min(0.085, p.d * 0.22);
  p.add(new THREE.SphereGeometry(ball, 28, 20), mat(RED, 0.45), p.w * 0.24, level + ball * 0.6, p.d * 0.45);
  const block = (x: number, z: number, s: number, color: string, turn: number) => {
    p.box(mat(color, 0.55), -s / 2, s / 2, -s / 2, s / 2, -s / 2, s / 2, 0.004).position.set(p.w * x, level + s / 2, p.d * z);
    p.g.children.at(-1)!.rotation.y = turn;
  };
  block(0.5, 0.36, 0.085, YELLOW, 0.5);
  block(0.62, 0.62, 0.07, GREEN, -0.3);
  block(0.45, 0.72, 0.06, '#efeee9', 0.9);
  p.add(new THREE.CylinderGeometry(0.035, 0.035, 0.15, 24), mat(YELLOW, 0.55), p.w * 0.78, level + 0.035, p.d * 0.4).rotation.set(Math.PI / 2, 0, 0.6);
  p.add(new THREE.ConeGeometry(0.045, 0.1, 24), mat(BLUE, 0.55), p.w * 0.84, level + 0.05, p.d * 0.7);
};
