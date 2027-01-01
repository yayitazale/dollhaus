import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bar } from './fitted-furniture';
import { M, openGap, type Piece } from './fixtures';
import { crockery as tableware, drawer, hollow, shelved, wardrobeInside } from './inside';
import { fronts } from './office';
import { mat } from './paint';
import { rod, turnedShape, tube } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

/** Thickness of the boards */
const G = 0.02;
const legsOf = (m: Furniture) => mat((m.legs as string | undefined) ?? m.color!, 0.5);
const BRASS = mat('#b08d57', 0.35, 0.6);
const DARK = mat('#2b2724', 0.9);

/** Hollow body for drawers to go in, with its front set back and an upright at each of `posts` */
function chest(p: Piece, c: THREE.Material, y0: number, h: number, posts: number[] = []) {
  hollow(p, c, 0, p.w, y0, h, 0, p.d - 0.019, G);
  for (const x of posts) p.box(c, x - G / 2, x + G / 2, y0 + G, h - G, G, p.d - 0.019);
}
/** A column of drawers that open, as many as `shares`, from top to bottom */
function drawers(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, shares: number[], what: 'crockery' | 'clothes' = 'clothes') {
  const whole = shares.reduce((a, b) => a + b, 0);
  let top = y1;
  for (const s of shares) {
    const [low, high] = [top - ((y1 - y0) * s) / whole, top];
    drawer(p, c, x0 + 0.002, x1 - 0.002, low + 0.002, high - 0.002, p.d - 0.018, p.d, () => fronts(p, c, x0, x1, low, high, p.d, [1]), p.d - 0.06, what);
    top = low;
  }
}
const plinth = (p: Piece, height = 0.05) => p.box(DARK, 0.02, p.w - 0.02, 0, height, 0.01, p.d - 0.05);
/** Four tapered legs that open outwards */
function legs(p: Piece, c: THREE.Material, height: number) {
  for (const [x, s] of [[0.09, 1], [p.w - 0.09, -1]])
    for (const [z, l] of [[0.07, 1], [p.d - 0.07, -1]]) bar(p, c, [x - s * 0.04, 0, z - l * 0.035], [x, height + 0.01, z], 0.01, 0.017);
}
/** Smooth door with a round knob beside its edge. `knob`: which side it is on. */
function door(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, knob: -1 | 1, at = (y0 + y1) / 2) {
  p.box(c, x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002, p.d - 0.018, p.d, 0.002);
  p.cyl(M.steel, 0.011, 0.02, knob < 0 ? x0 + 0.04 : x1 - 0.04, at, p.d + 0.008, true);
}
/** Open box, seen inside: sides, top, bottom and back */
function shell(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, front = p.d, back = true) {
  for (const x of [x0, x1 - G]) p.box(c, x, x + G, y0, y1, 0, front);
  for (const y of [y0, y1 - G]) p.box(c, x0 + G, x1 - G, y, y + G, 0, front);
  if (back) p.box(c, x0 + G, x1 - G, y0 + G, y1 - G, 0, 0.008);
}

const SPINES = ['#7b2f2a', '#d9d2c3', '#2f4a5b', '#c08a3e', '#3f4a3a', '#e8e4db'];
/** A row of books from `x0` to `x1`, no taller than `room`. `seed` makes each row different. */
function books(p: Piece, x0: number, x1: number, y: number, room: number, seed: number) {
  const byColor = new Map<string, THREE.BufferGeometry[]>();
  const deep = Math.min(0.17, p.d - 0.06);
  for (let k = 0, x = x0; ; k++) {
    const a = 0.022 + ((k * 7 + seed) % 4) * 0.007;
    if (x + a > x1) break;
    const height = Math.min(0.29, room * 0.88) * (0.74 + ((k * 5 + seed) % 4) * 0.08);
    const color = SPINES[(k * 5 + seed) % SPINES.length];
    if (!byColor.has(color)) byColor.set(color, []);
    byColor.get(color)!.push(new THREE.BoxGeometry(a, height, deep).translate(x + a / 2, y + height / 2, 0.03 + deep / 2));
    x += a + 0.002;
  }
  for (const [color, parts] of byColor) p.add(mergeGeometries(parts)!, mat(color, 0.8));
}
const vase = (p: Piece, color: string, x: number, y: number, z: number, h: number) =>
  turnedShape(p, mat(color, 0.4), x, z, [[0, y], [h * 0.24, y], [h * 0.36, y + h * 0.35], [h * 0.3, y + h * 0.62], [h * 0.13, y + h * 0.82], [h * 0.17, y + h]]);
const bowl = (p: Piece, color: string, x: number, y: number, z: number, r: number) => {
  turnedShape(p, mat(color, 0.4), x, z, [[0, y], [r * 0.45, y], [r * 0.85, y + r * 0.35], [r, y + r * 0.7], [r * 0.94, y + r * 0.7], [r * 0.78, y + r * 0.38], [0, y + r * 0.1]]);
};
const box = (p: Piece, color: string, x0: number, x1: number, y: number, h: number) => p.box(mat(color, 0.95), x0, x1, y, y + h, 0.03, p.d - 0.02, 0.008);

/** Chests of drawers by design. They fill the size they are given. */
export const DRESSERS: Record<string, Constructor> = {
  /** Three wide drawers on a recessed plinth */
  three(p, m, h) {
    const c = mat(m.color!, 0.5);
    plinth(p);
    chest(p, c, 0.05, h);
    drawers(p, c, 0, p.w, 0.052, h - 0.012, [1, 1.25, 1.25]);
  },
  /** Two columns of three */
  six(p, m, h) {
    const c = mat(m.color!, 0.5);
    plinth(p);
    chest(p, c, 0.05, h, [p.w / 2]);
    for (const x of [0, p.w / 2]) drawers(p, c, x, x + p.w / 2, 0.052, h - 0.012, [1, 1.25, 1.25]);
  },
  /** Narrow, with one drawer for every 20 cm */
  tall(p, m, h) {
    const c = mat(m.color!, 0.5);
    plinth(p);
    chest(p, c, 0.05, h);
    drawers(p, c, 0, p.w, 0.052, h - 0.012, Array(Math.max(4, Math.round((h - 0.06) / 0.2))).fill(1));
  },
  /** Two small drawers over two wide ones, on legs */
  legs(p, m, h) {
    const c = mat(m.color!, 0.5);
    const y = 0.2;
    legs(p, legsOf(m), y);
    chest(p, c, y, h);
    const split = h - 0.012 - (h - y) * 0.27;
    p.box(c, p.w / 2 - G / 2, p.w / 2 + G / 2, split, h - G, G, p.d - 0.02);
    const knobs = (x0: number, x1: number, y0: number, y1: number, at: number[]) => drawer(p, c, x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002, p.d - 0.018, p.d, () => {
      p.box(c, x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002, p.d - 0.018, p.d, 0.002);
      for (const x of at) p.cyl(BRASS, 0.012, 0.022, x, (y0 + y1) / 2, p.d + 0.009, true);
    }, p.d - 0.06, 'clothes');
    for (const x of [0, p.w / 2]) knobs(x, x + p.w / 2, split, h - 0.012, [x + p.w / 4]);
    const middle = (y + split) / 2;
    for (const [a, b] of [[y, middle], [middle, split]]) knobs(0, p.w, a, b, [p.w * 0.25, p.w * 0.75]);
  },
};

/** Sideboards by design */
export const SIDEBOARDS: Record<string, Constructor> = {
  /** Smooth doors, opened by their edge */
  doors(p, m, h) {
    const c = mat(m.color!, 0.5);
    const y = 0.14;
    legs(p, legsOf(m), y);
    // In pairs, so that they always open from the middle
    const n = 2 * Math.max(1, Math.round(p.w / 0.95));
    const a = p.w / n;
    for (let i = 0; i < n; i += 2) shelved(p, c, i * a, (i + 2) * a, y, h, p.d - 0.019, i);
    for (let i = 0; i < n; i++) p.leaf(i % 2 ? 'right' : 'left', [i * a + 0.002, (i + 1) * a - 0.002, y + 0.002, h - 0.012], p.d, () => {
      p.box(c, i * a + 0.002, (i + 1) * a - 0.002, y + 0.002, h - 0.012, p.d - 0.018, p.d, 0.002);
      // Each door has half of the grip
      const x = i % 2 ? i * a : (i + 1) * a;
      p.box(M.black, i % 2 ? x : x - 0.011, i % 2 ? x + 0.011 : x, h - 0.17, h - 0.05, p.d - 0.004, p.d + 0.001);
    });
  },
  /** Two slatted doors that slide one behind the other, on a steel frame */
  sliding(p, m, h) {
    const c = mat(m.color!, 0.5);
    const leg = mat((m.legs as string | undefined) ?? '#1f2022', 0.4);
    const y = 0.16;
    for (const x of [0.03, p.w - 0.03]) tube(p, leg, [[x, y, 0.03], [x, 0.01, 0.03], [x, 0.01, p.d - 0.03], [x, y, p.d - 0.03]], 0.01, 0.02);
    shell(p, c, 0, p.w, y, h);
    // A shelf on each side of an upright
    const [inside, half, middle] = [p.d - 0.065, p.w / 2, (y + h) / 2];
    p.box(c, half - G / 2, half + G / 2, y + G, h - G, 0.008, inside);
    for (const [k, [x0, x1]] of [[G, half - G / 2], [half + G / 2, p.w - G]].entries()) {
      p.box(c, x0, x1, middle - G / 2, middle + G / 2, 0.008, inside);
      for (const [i, z] of [y + G, middle + G / 2].entries()) tableware(p, x0 + 0.02, x1 - 0.02, z, 0.03, inside, (h - y) / 2 - 1.5 * G, k * 2 + i);
    }
    const reach = half - G - 0.022;
    const slats = (move: 'slide-left' | 'slide-right', x0: number, x1: number, z: number) => p.leaf(move, [x0, x1, y + G + 0.002, h - G - 0.002], z, () => {
      p.box(c, x0, x1, y + G + 0.002, h - G - 0.002, z - 0.016, z);
      const n = Math.round((x1 - x0) / 0.032);
      const a = (x1 - x0) / n;
      const parts = Array.from({ length: n }, (_, i) => new THREE.BoxGeometry(a - 0.01, h - y - 2 * G - 0.01, 0.008).translate(x0 + (i + 0.5) * a, (y + h) / 2, z + 0.003));
      p.add(mergeGeometries(parts)!, c);
    }, reach);
    slats('slide-left', p.w / 2 - 0.02, p.w - G - 0.002, p.d - 0.034);
    slats('slide-right', G + 0.002, p.w / 2 + 0.02, p.d - 0.008);
  },
  /** Four drawers in the middle and a door on each side */
  middle(p, m, h) {
    const c = mat(m.color!, 0.5);
    const y = 0.14;
    legs(p, legsOf(m), y);
    const a = p.w / 3;
    hollow(p, c, a, 2 * a, y, h, 0, p.d - 0.019, G);
    for (const [x, hinge, knob] of [[0, 'left', 1], [2 * a, 'right', -1]] as const) {
      shelved(p, c, x, x + a, y, h, p.d - 0.019, knob + 1);
      p.leaf(hinge, [x + 0.002, x + a - 0.002, y + 0.002, h - 0.012], p.d, () => door(p, c, x, x + a, y, h - 0.01, knob));
    }
    drawers(p, c, a, 2 * a, y, h - 0.01, [1, 1, 1.3], 'crockery');
  },
};

/** Two glazed doors from `y0` to `y1`, with their frames */
function glazed(p: Piece, c: THREE.Material, y0: number, y1: number, frame = 0.035) {
  const middle = p.w / 2;
  for (const [x0, x1] of [[0.002, middle - 0.0015], [middle + 0.0015, p.w - 0.002]]) {
    for (const x of [x0, x1 - frame]) p.box(c, x, x + frame, y0, y1, p.d - 0.02, p.d);
    for (const y of [y0, y1 - frame]) p.box(c, x0 + frame, x1 - frame, y, y + frame, p.d - 0.02, p.d);
    p.box(M.glazing, x0 + frame, x1 - frame, y0 + frame, y1 - frame, p.d - 0.012, p.d - 0.008);
  }
  for (const s of [-1, 1]) p.cyl(BRASS, 0.008, 0.02, middle + s * (frame / 2 + 0.002), (y0 + y1) / 2, p.d + 0.008, true);
}
/** Crockery on a shelf: bowls, a vase and a stack of plates, in turn */
function crockery(p: Piece, y: number, room: number, row: number) {
  const n = Math.max(2, Math.floor(p.w / 0.24));
  const z = p.d / 2;
  const colors = ['#f1ece0', '#8fa6a3', '#c98f5a', '#ddd6c6', '#50616b'];
  for (let i = 0; i < n; i++) {
    const x = 0.05 + ((p.w - 0.1) * (i + 0.5)) / n;
    const color = colors[(i * 2 + row) % colors.length];
    const r = Math.min(0.075, p.d * 0.26);
    const what = (i + row) % 3;
    if (what === 0) for (let k = 0; k < 3; k++) bowl(p, color, x, y + k * r * 0.36, z, r);
    else if (what === 1) vase(p, color, x, y, z, Math.min(0.2, room * 0.7));
    else for (let k = 0; k < 5; k++) p.cyl(mat(color, 0.4), r, 0.006, x, y + 0.004 + k * 0.009, z);
  }
}
/** Glazed body: its shelves are also glass */
function showcase(p: Piece, c: THREE.Material, y0: number, h: number, apart: number) {
  shell(p, c, 0, p.w, y0, h, p.d - 0.02);
  const n = Math.max(1, Math.round((h - y0) / apart));
  const step = (h - y0 - G) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + G + i * step;
    if (i) p.box(M.glazing, G, p.w - G, y - 0.006, y, 0.01, p.d - 0.03);
    crockery(p, y, step, i);
  }
  glazed(p, c, y0 + 0.002, h - 0.002);
}

/** Glass cabinets by design: `tall` and `low` stand on the floor, and `wall` is hung */
export const GLASS_CABINETS: Record<string, Constructor> = {
  /** Glazed above two solid doors */
  tall(p, m, h) {
    const c = mat(m.color!, 0.5);
    const low = Math.min(0.7, h * 0.36);
    plinth(p);
    p.box(c, 0, p.w, 0.05, low, 0, p.d - 0.019);
    door(p, c, 0, p.w / 2, 0.05, low - 0.002, 1, low - 0.08);
    door(p, c, p.w / 2, p.w, 0.05, low - 0.002, -1, low - 0.08);
    showcase(p, c, low, h, 0.34);
  },
  low(p, m, h) {
    const c = mat(m.color!, 0.5);
    legs(p, legsOf(m), 0.16);
    showcase(p, c, 0.16, h, 0.34);
  },
  wall: (p, m, h) => showcase(p, mat(m.color!, 0.5), 0, h, 0.32),
};

/** What there is on the shelf of an open bookcase, so that no two look the same */
function filled(p: Piece, x0: number, x1: number, y: number, room: number, i: number) {
  const w = x1 - x0;
  const z = p.d / 2;
  if (i % 4 === 0) books(p, x0 + 0.01, x0 + w * 0.62, y, room, i), vase(p, '#c98f5a', x1 - w * 0.17, y, z, Math.min(0.22, room * 0.75, w * 0.42));
  else if (i % 4 === 1) box(p, '#cdb994', x0 + 0.03, x0 + w * 0.46, y, room * 0.6), box(p, '#cdb994', x0 + w * 0.54, x1 - 0.03, y, room * 0.6);
  else if (i % 4 === 2) bowl(p, '#8fa6a3', x0 + w * 0.2, y, z, Math.min(0.1, p.d * 0.34)), books(p, x0 + w * 0.42, x1 - 0.01, y, room, i);
  else books(p, x0 + 0.01, x1 - w * 0.12, y, room, i);
}

/** Open bookcases by design. They have no back. */
export const BOOKCASES: Record<string, Constructor> = {
  /** Thick sides and shelves */
  tall(p, m, h) {
    const c = mat(m.color!, 0.55);
    shell(p, c, 0, p.w, 0, h, p.d, false);
    const n = Math.max(2, Math.round(h / 0.38));
    const step = (h - G) / n;
    for (let i = 0; i < n; i++) {
      if (i) p.box(c, G, p.w - G, i * step, i * step + G, 0, p.d);
      filled(p, G, p.w - G, i * step + G, step - G, i);
    }
  },
  /** Squares, wider than it is tall */
  low(p, m, h) {
    const c = mat(m.color!, 0.55);
    shell(p, c, 0, p.w, 0, h, p.d, false);
    const rows = Math.max(1, Math.round(h / 0.4));
    const cols = Math.max(2, Math.round(p.w / 0.4));
    const [a, b] = [(p.w - G) / cols, (h - G) / rows];
    for (let i = 1; i < rows; i++) p.box(c, G, p.w - G, i * b, i * b + G, 0, p.d);
    for (let k = 1; k < cols; k++) p.box(c, k * a, k * a + G, G, h - G, 0, p.d);
    for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) if ((i * 3 + k * 2) % 7 !== 4) filled(p, k * a + G, (k + 1) * a, i * b + G, b - G, i * 3 + k);
  },
  /** Shelves held by two hoops of steel tube */
  tube(p, m, h) {
    const steel = m.legs ? mat(m.legs as string, 0.4) : M.steel;
    const c = mat(m.color!, 0.5);
    const r = 0.011;
    for (const x of [r, p.w - r]) {
      tube(p, steel, [[x, 0, r], [x, h - r, r], [x, h - r, p.d - r], [x, 0, p.d - r]], r, 0.07);
      rod(p, steel, [[x, 0.09, r], [x, 0.09, p.d / 2], [x, 0.09, p.d - r]], r * 0.8);
    }
    const n = Math.max(2, Math.round((h - 0.1) / 0.36));
    const step = (h - 0.1 - 0.12) / (n - 1);
    for (let i = 0; i < n; i++) {
      const y = 0.1 + i * step;
      p.box(c, 2 * r, p.w - 2 * r, y, y + 0.018, 0.004, p.d - 0.004, 0.004);
      for (const z of [r, p.d - r]) rod(p, steel, [[r, y - 0.006, z], [p.w / 2, y - 0.006, z], [p.w - r, y - 0.006, z]], 0.006);
      if (i < n - 1) filled(p, 0.04, p.w - 0.04, y + 0.018, step - 0.03, i);
    }
  },
};

/** Set-top box, or a console, on a shelf */
const device = (p: Piece, x: number, y: number) => p.box(M.black, x - 0.14, x + 0.14, y, y + 0.05, p.d * 0.3, p.d - 0.06, 0.008);

/** Units to go under a television, by design. `wall` is hung. */
export const TV_UNITS: Record<string, Constructor> = {
  /** Low and long: a gap for the devices beside two doors */
  legs(p, m, h) {
    const c = mat(m.color!, 0.5);
    const y = Math.min(0.16, h * 0.36);
    legs(p, legsOf(m), y);
    const x = p.w * 0.36;
    shell(p, c, 0, x + G, y, h);
    p.box(c, x, p.w, y, h, 0, p.d - 0.019);
    p.box(c, G, x, (y + h) / 2 - 0.008, (y + h) / 2 + 0.008, 0.008, p.d - 0.02);
    device(p, x / 2 + 0.01, (y + h) / 2 + 0.008);
    const middle = (x + G + p.w) / 2;
    door(p, c, x + G, middle, y, h, 1);
    door(p, c, middle, p.w, y, h, -1);
  },
  /** A single row of flaps, with nothing under it */
  wall(p, m, h) {
    const c = mat(m.color!, 0.5);
    p.box(c, 0, p.w, 0, h, 0, p.d - 0.019, 0.003);
    const n = Math.max(2, Math.round(p.w / 0.6));
    const a = p.w / n;
    for (let i = 0; i < n; i++) {
      p.box(c, i * a + 0.0015, (i + 1) * a - 0.0015, 0.0015, h - 0.022, p.d - 0.018, p.d, 0.002);
      p.box(M.black, i * a + 0.0015, (i + 1) * a - 0.0015, h - 0.022, h - 0.012, p.d - 0.02, p.d - 0.012);
    }
  },
  /** Three open shelves between uprights */
  shelves(p, m, h) {
    const c = mat(m.color!, 0.5);
    const metal = mat((m.legs as string | undefined) ?? '#1f2022', 0.4);
    const heights = [0.07, 0.07 + (h - 0.07 - 0.026) * 0.5, h - 0.026];
    for (const y of heights) p.box(c, 0, p.w, y, y + 0.026, 0, p.d, 0.004);
    for (const x of [0.05, p.w / 2, p.w - 0.05])
      for (const z of [0.04, p.d - 0.04]) p.cyl(metal, 0.01, h - 0.02, x, (h - 0.02) / 2, z);
    device(p, p.w * 0.27, heights[1] + 0.026);
    device(p, p.w * 0.73, heights[1] + 0.026);
    for (const x of [p.w * 0.13, p.w * 0.6]) p.box(mat('#cdb994', 0.95), x, x + p.w * 0.27, 0.096, heights[1] - 0.03, 0.05, p.d - 0.03, 0.01);
  },
};

/** Coat racks: one that stands and one for the wall */
export const COAT_RACKS: Record<string, Constructor> = {
  /** A pole on three feet, with two rounds of pegs */
  standing(p, m, h) {
    const c = mat(m.color!, 0.5);
    const [x, z] = [p.w / 2, p.d / 2];
    const r = Math.min(x, z);
    p.cyl(c, 0.017, h - 0.12, x, h / 2 + 0.05, z);
    p.add(new THREE.SphereGeometry(0.026, 20, 14), c, x, h - 0.02, z);
    const all = (n: number, turn: number, go: (cos: number, sin: number) => void) => {
      for (let i = 0; i < n; i++) go(Math.cos(((i + turn) / n) * Math.PI * 2), Math.sin(((i + turn) / n) * Math.PI * 2));
    };
    // The feet reach the edge of the size it is given
    all(3, 0.25, (a, b) => bar(p, c, [x + a * (r - 0.015), 0, z + b * (r - 0.015)], [x, 0.32, z], 0.012, 0.015));
    for (const [y, turn, long] of [[h - 0.16, 0, 0.8], [h - 0.42, 0.5, 0.62]])
      all(4, turn, (a, b) => {
        bar(p, c, [x, y, z], [x + a * r * long, y + 0.09, z + b * r * long], 0.009, 0.011);
        p.add(new THREE.SphereGeometry(0.017, 14, 10), c, x + a * r * long, y + 0.09, z + b * r * long);
      });
  },
  /** Board with a shelf on top and one peg every 16 cm */
  wall(p, m, h) {
    const c = mat(m.color!, 0.5);
    p.box(c, 0, p.w, 0, h - 0.018, 0, 0.018, 0.004);
    p.box(c, 0, p.w, h - 0.018, h, 0, p.d, 0.004);
    const n = Math.max(2, Math.round(p.w / 0.16));
    const y = Math.min(0.06, h * 0.4);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * p.w) / n;
      bar(p, M.steel, [x, y, 0.016], [x, y + 0.02, 0.075], 0.007);
      p.add(new THREE.SphereGeometry(0.013, 14, 10), M.steel, x, y + 0.021, 0.077);
    }
  },
};

/** Freestanding wardrobes, by their number of doors */
export const WARDROBES: Record<string, Constructor> = {
  one: (p, m, h) => wardrobe(p, m, h, [1]),
  /** With two drawers under the doors */
  two(p, m, h) {
    wardrobe(p, m, h, [1, -1], 0.42);
    const c = mat(m.color!, 0.5);
    for (const x of [0, p.w / 2]) drawer(p, c, x + 0.002, x + p.w / 2 - 0.002, 0.062, 0.418, p.d - 0.018, p.d, () => fronts(p, c, x, x + p.w / 2, 0.06, 0.42, p.d, [1]), p.d - 0.08, 'clothes');
  },
  /** A pair and one on its own */
  three: (p, m, h) => wardrobe(p, m, h, [1, -1, -1]),
  /** One column of a wardrobe made of them, with its door. Several side by side make the wardrobe. */
  column: (p, m, h) => column(p, m, h, 'door'),
  /** The same without a door, with a rail for the clothes over two drawers */
  rail: (p, m, h) => column(p, m, h, 'rail'),
  /** And with shelves over them */
  shelves: (p, m, h) => column(p, m, h, 'shelves'),
};
function column(p: Piece, m: Furniture, h: number, what: 'door' | 'rail' | 'shelves') {
  const c = m.color ? mat(m.color, 0.55) : p.front(M.white);
  const g = 0.018;
  const [y0, y1, f0] = [0.06, h - g, p.d - 0.03];
  p.box(M.plinthOf, 0, p.w, 0, y0 - g, 0, p.d - 0.06);
  p.box(c, 0, p.w, y0 - g, y0, 0, p.d);
  p.box(c, 0, p.w, y1, h, 0, p.d);
  p.box(c, 0, p.w, y0, y1, 0, 0.01);
  for (const x of [0, p.w - g]) p.box(c, x, x + g, y0, y1, 0.01, p.d);
  const [x0, x1] = [g, p.w - g];
  if (what !== 'door') return openGap(p, c, x0, x1, y0, y1, what === 'rail');
  wardrobeInside(p, c, x0, x1, y0, y1, f0 - 0.01, 0);
  p.leaf('left', [x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002], p.d - 0.01, () => {
    p.box(c, x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002, f0, p.d - 0.01);
    // Handle on the side opposite the hinge
    p.box(c, x1 - 0.045, x1 - 0.03, 0.95, 1.25, p.d - 0.01, p.d + 0.012);
  });
}
/** `knobs`: on which side of each door its handle is */
function wardrobe(p: Piece, m: Furniture, h: number, knobs: (1 | -1)[], y0 = 0.06) {
  const c = mat(m.color!, 0.5);
  plinth(p, 0.06);
  const back = p.d - 0.019;
  hollow(p, c, 0, p.w, 0.06, h - 0.02, 0, back, G);
  p.box(c, 0, p.w, h - 0.02, h, 0, p.d, 0.003);
  const a = p.w / knobs.length;
  // With drawers below, the clothes start above them
  const floor = y0 > 0.06 ? y0 : 0.06 + G;
  if (y0 > 0.06) p.box(c, G, p.w - G, y0 - G, y0, G, back);
  // A pair of doors that open from the middle share a compartment
  for (let i = 0, k = 0; i < knobs.length; k++) {
    const n = knobs[i] > 0 && knobs[i + 1] < 0 ? 2 : 1;
    const [x0, x1] = [i ? i * a + G / 2 : G, i + n < knobs.length ? (i + n) * a - G / 2 : p.w - G];
    if (i) p.box(c, x0 - G, x0, floor, h - 0.02 - G, G, back);
    wardrobeInside(p, c, x0, x1, floor, h - 0.02 - G, back - 0.012, y0 > 0.06 ? 1 : k);
    i += n;
  }
  knobs.forEach((s, i) => p.leaf(s > 0 ? 'left' : 'right', [i * a + 0.002, (i + 1) * a - 0.002, y0 + 0.002, h - 0.024], p.d, () => {
    p.box(c, i * a + 0.002, (i + 1) * a - 0.002, y0 + 0.002, h - 0.024, p.d - 0.018, p.d, 0.002);
    const x = s > 0 ? (i + 1) * a - 0.045 : i * a + 0.045;
    p.box(M.steel, x - 0.006, x + 0.006, 0.95, 1.2, p.d + 0.012, p.d + 0.022, 0.003);
    for (const y of [0.97, 1.18]) p.box(M.steel, x - 0.005, x + 0.005, y - 0.005, y + 0.005, p.d, p.d + 0.014);
  }));
}
