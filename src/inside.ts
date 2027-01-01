import * as THREE from 'three';
import type { Piece } from './fixtures';
import { mat } from './paint';

/** What is seen when a cupboard or an appliance is opened: hollow bodies, shelves and what is kept on them */

/** Walls of an appliance, bright as if they had their own light */
const COLD = Object.assign(mat('#f3f6f6', 0.35).clone(), { emissive: new THREE.Color('#eef6f8'), emissiveIntensity: 0.22 });
export const TUB = mat('#b6babc', 0.35, 0.55);
export const SOOT = mat('#2a2724', 0.8);
const DRUM = Object.assign(mat('#a9adaf', 0.35, 0.6).clone(), { side: THREE.DoubleSide });
const WIRE = mat('#c4c8ca', 0.35, 0.6);
const SHELF_GLASS = new THREE.MeshStandardMaterial({ color: '#cfe3e6', roughness: 0.08, transparent: true, opacity: 0.35, depthWrite: false });
const TRAY = mat('#dfe8ea', 0.4);
const BOARD = 0.018;

/** Box open at the front, with walls `t` thick. `lining`: another material on the inside. */
export function hollow(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t = BOARD, lining?: THREE.Material) {
  for (const x of [x0, x1 - t]) p.box(m, x, x + t, y0, y1, z0, z1);
  for (const y of [y0, y1 - t]) p.box(m, x0 + t, x1 - t, y, y + t, z0, z1);
  p.box(m, x0 + t, x1 - t, y0 + t, y1 - t, z0, z0 + Math.min(t, 0.03));
  if (lining) hollow(p, lining, x0 + t, x1 - t, y0 + t, y1 - t, z0 + Math.min(t, 0.03), z1 - 0.002, 0.002);
}

const CHINA = [mat('#f2efe8', 0.3), mat('#8fa6a3', 0.4), mat('#c98f5a', 0.45), mat('#ddd6c6', 0.35)];
const POT = [mat('#3b3e41', 0.4, 0.3), mat('#a5392f', 0.35), mat('#9da1a3', 0.3, 0.6)];
const GLASSES = mat('#c9dcdf', 0.1);
const lathe = (p: Piece, m: THREE.Material, x: number, y: number, z: number, line: [number, number][]) =>
  p.add(new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(r, h)), 20), m, x, y, z);
const bowl = (p: Piece, m: THREE.Material, x: number, y: number, z: number, r: number) =>
  lathe(p, m, x, y, z, [[0, 0], [r * 0.45, 0], [r * 0.85, r * 0.35], [r, r * 0.7], [r * 0.94, r * 0.7], [r * 0.78, r * 0.38], [0, r * 0.1]]);
/** Pot with its lid and its knob */
function pot(p: Piece, m: THREE.Material, x: number, y: number, z: number, r: number, h: number) {
  p.cyl(m, r, h, x, y + h / 2, z);
  p.cyl(m, r * 1.04, 0.01, x, y + h + 0.005, z);
  p.cyl(POT[0], 0.014, 0.022, x, y + h + 0.02, z);
}

/** Crockery and jars in a row on a shelf, no taller than `room`. `seed` makes each shelf different. */
export function crockery(p: Piece, x0: number, x1: number, y: number, z0: number, z1: number, room: number, seed: number) {
  const n = Math.max(1, Math.floor((x1 - x0) / 0.19));
  const z = (z0 + z1) / 2;
  const a = (x1 - x0) / n;
  const r = Math.min(a * 0.42, (z1 - z0) * 0.4, 0.105);
  p.kept(() => {
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * a;
      const china = CHINA[(i + seed) % CHINA.length];
      const what = (i * 3 + seed) % 5;
      if (what === 0) for (let k = 0; k < 6; k++) p.cyl(china, r, 0.005, x, y + 0.004 + k * 0.009, z);
      else if (what === 1) for (let k = 0; k < 3; k++) bowl(p, china, x, y + k * r * 0.34, z, r * 0.85);
      else if (what === 2) for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) p.cyl(GLASSES, r * 0.36, Math.min(0.12, room * 0.6), x + dx * r, y + Math.min(0.06, room * 0.3), z + dz * r);
      else if (what === 3) for (const dx of [-0.5, 0.5]) {
        const h = Math.min(0.17, room * 0.65);
        p.cyl(CHINA[(i + 3) % 4], r * 0.42, h, x + dx * r, y + h / 2, z);
        p.cyl(POT[0], r * 0.44, 0.012, x + dx * r, y + h + 0.006, z);
      } else pot(p, POT[(i + seed) % 3], x, y, z, r * 0.85, Math.min(0.12, room * 0.5));
    }
  });
}

const CARD = mat('#b39a78', 0.9);
/** Cardboard boxes in a row, for cupboards that are not in a kitchen. Same arguments as `crockery`. */
export const boxes: typeof crockery = (p, x0, x1, y, z0, z1, room, seed) => {
  const n = Math.max(1, Math.floor((x1 - x0) / 0.3));
  const a = (x1 - x0) / n;
  p.kept(() => {
    for (let i = 0; i < n; i++) p.box(CARD, x0 + i * a + 0.012, x0 + (i + 1) * a - 0.012, y, y + room * (0.55 + ((i + seed) % 3) * 0.12), z0, z1 - 0.02, 0.008);
  });
};

/** Cupboard with its shelves: only the body, open at the front. `fill`: what goes on each one. */
export function shelved(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z1: number, seed: number, shelves = Math.max(0, Math.round((y1 - y0) / 0.36) - 1), fill = crockery) {
  hollow(p, m, x0, x1, y0, y1, 0, z1);
  const step = (y1 - y0 - BOARD) / (shelves + 1);
  for (let i = 0; i <= shelves; i++) {
    const y = y0 + i * step;
    // Set back, so that the door does not touch them
    if (i) p.box(m, x0 + BOARD, x1 - BOARD, y, y + BOARD, BOARD, z1 - 0.03);
    fill(p, x0 + 0.04, x1 - 0.04, y + BOARD, 0.03, z1 - 0.04, step - BOARD, seed + i);
  }
}

/** Doors of a cupboard, one or a pair according to its width. `first`: side of the hinge if there is only one. */
export function doors(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, first: 'left' | 'right' = 'left', gap = 0.003) {
  const c = (x0 + x1) / 2;
  const all = x1 - x0 > 0.66 ? ([[x0, c - gap / 2, 'left'], [c + gap / 2, x1, 'right']] as const) : ([[x0, x1, first]] as const);
  for (const [a, b, hinge] of all) p.leaf(hinge, [a, b, y0, y1], z1, () => p.box(m, a, b, y0, y1, z0, z1));
}

/** Drawer behind a front: `draw` paints the front, and its box and what it keeps come out with it */
export function drawer(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, draw: () => void, deep = z0 - 0.05, what: 'crockery' | 'clothes' | 'bathroom' | 'nothing' | 'boxes' = 'crockery') {
  p.leaf('out', [x0, x1, y0, y1], z1, () => {
    draw();
    const [a, b] = [x0 + 0.028, x1 - 0.028];
    const [low, high] = [y0 + 0.02, Math.max(y0 + 0.05, y1 - Math.max(0.035, (y1 - y0) * 0.25))];
    const back = z0 - deep;
    for (const x of [a, b - 0.012]) p.box(m, x, x + 0.012, low, high, back, z0);
    p.box(m, a + 0.012, b - 0.012, low, low + 0.01, back, z0);
    p.box(m, a + 0.012, b - 0.012, low + 0.01, high, back, back + 0.012);
    const [y, room] = [low + 0.01, high - low - 0.01];
    if (what === 'nothing') return;
    p.kept(() => {
      if (what === 'clothes') {
        const n = Math.max(1, Math.floor((b - a) / 0.27));
        for (let i = 0; i < n; i++) for (const k of [0, 1]) folded(p, a + ((i + 0.5) * (b - a)) / n, y, back + deep * (0.27 + k * 0.46), Math.min(0.24, (b - a) / n - 0.02), deep * 0.4, room * 0.8, i * 2 + k);
      } else if (what === 'bathroom') bathroom(p, a + 0.02, b - 0.02, y, back + 0.03, z0 - 0.03, room, Math.round(y0 * 10));
      else if (room < 0.15) {
        // Cutlery in its tray
        const n = Math.max(3, Math.floor((b - a - 0.06) / 0.085));
        const each = (b - a - 0.06) / n;
        for (let i = 0; i <= n; i++) p.box(TRAY, a + 0.03 + i * each - 0.003, a + 0.03 + i * each + 0.003, y, y + 0.04, back + 0.04, z0 - 0.03);
        for (let i = 0; i < n; i++) for (const k of [-1, 0, 1]) p.box(WIRE, a + 0.03 + (i + 0.5) * each + k * 0.016 - 0.005, a + 0.03 + (i + 0.5) * each + k * 0.016 + 0.005, y + 0.004, y + 0.012, back + 0.08, z0 - 0.08);
      } else {
        const n = Math.max(1, Math.floor((b - a) / 0.26));
        for (let i = 0; i < n; i++) pot(p, POT[i % 3], a + ((i + 0.5) * (b - a)) / n, y, z0 - deep * 0.3, Math.min(0.1, ((b - a) / n) * 0.42), room * 0.6);
        for (let k = 0; k < 6; k++) p.cyl(CHINA[0], Math.min(0.11, (b - a) * 0.3), 0.005, a + (b - a) * 0.4, y + 0.004 + k * 0.009, z0 - deep * 0.72);
      }
    });
  }, deep * 0.8);
}

const CLOTH = ['#e9e6df', '#8f939b', '#45464d', '#b59a88', '#565b41', '#d8cfbe', '#2d4c6b', '#a4553f'].map((c) => mat(c, 0.95));
/** Pile of folded clothes, up to `room` tall */
function folded(p: Piece, x: number, y: number, z: number, w: number, d: number, room: number, seed: number) {
  const each = 0.034;
  const n = Math.max(1, Math.min(3 + (seed % 3), Math.floor(room / each)));
  for (let i = 0; i < n; i++) p.box(CLOTH[(seed * 3 + i * 5) % CLOTH.length], x - w / 2, x + w / 2 - (i % 2) * 0.012, y + i * each, y + (i + 1) * each - 0.002, z - d / 2, z + d / 2 - (i % 3) * 0.01, 0.014);
}
const TOWELS = ['#f2efe8', '#a9bdb9', '#d9c7ad', '#6f8a93'].map((c) => mat(c, 1));
const BOTTLES = ['#f1efe9', '#c98f5a', '#7d9a8c', '#3f4a52'].map((c) => mat(c, 0.3));
/** Folded towels on one side and bottles on the other, no taller than `room`. Same arguments as `crockery`. */
export const bathroom: typeof crockery = (p, x0, x1, y, z0, z1, room, seed) => {
  const [w, d] = [x1 - x0, z1 - z0];
  const n = Math.max(1, Math.floor((w * 0.55) / 0.24));
  const a = (w * 0.55) / n;
  p.kept(() => {
    for (let i = 0; i < n; i++) for (let k = 0; k < Math.max(1, Math.min(4, Math.floor((room * 0.85) / 0.04))); k++)
      p.box(TOWELS[(i + k + seed) % 4], x0 + i * a + 0.01, x0 + (i + 1) * a - 0.01, y + k * 0.04, y + k * 0.04 + 0.037, z0 + d * 0.08, z1 - d * 0.08, 0.015);
    const m = Math.max(2, Math.floor((w * 0.42) / 0.075));
    const rows = Math.max(1, Math.floor(d / 0.11));
    for (let i = 0; i < m; i++) for (let k = 0; k < rows; k++) if ((i * 2 + k + seed) % 4) {
      const [x, z] = [x1 - ((i + 0.5) * w * 0.42) / m, z0 + ((k + 0.5) * d) / rows];
      const h = Math.min(room * 0.7, 0.1 + ((i * 3 + k + seed) % 3) * 0.03);
      p.cyl(BOTTLES[(i + k * 3 + seed) % 4], 0.025, h, x, y + h / 2, z);
      p.cyl(WIRE, 0.012, 0.018, x, y + h + 0.009, z);
    }
  });
};
/** Something on a hanger: its shoulders go from front to back of the wardrobe */
function hung(p: Piece, m: THREE.Material, x: number, rail: number, z: number, half: number, long: number) {
  const s = new THREE.Shape(([[-0.03, 0], [-half, -0.075], [-half * 0.9, -long], [half * 0.9, -long], [half, -0.075], [0.03, 0]] as const).map(([a, b]) => new THREE.Vector2(a, b)));
  p.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), m, x - 0.015, rail - 0.055, z).rotation.y = Math.PI / 2;
  p.box(WIRE, x - 0.002, x + 0.002, rail - 0.055, rail + 0.014, z - 0.002, z + 0.002);
}
/** Boxes in a row on the high shelf of a wardrobe, which goes from y0 to y1 */
export function storage(p: Piece, x0: number, x1: number, y0: number, y1: number, z1: number, seed: number) {
  const n = Math.max(1, Math.floor((x1 - x0) / 0.36));
  const a = (x1 - x0) / n;
  const h = Math.min(0.24, (y1 - y0) * 0.75);
  p.kept(() => {
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * a;
      if ((i + seed) % 3 === 2) folded(p, x, y0, z1 * 0.55, Math.min(0.28, a - 0.04), z1 * 0.6, h, i + seed);
      else p.box(CARD, x - a * 0.44, x + a * 0.44, y0, y0 + h, 0.1, z1 - 0.03, 0.012);
    }
  });
}
/**
 * One compartment of a wardrobe, between its boards: `x0` to `x1`, `y0` to `y1` and from the back to `z1`, just behind the door.
 * With a rail it has a shelf above and, depending on `seed`, drawers or long clothes below; without it, shelves. It adapts to any size.
 */
export function wardrobeInside(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z1: number, seed: number, rail = true) {
  const w = x1 - x0;
  const back = BOARD;
  if (!rail || y1 - y0 < 0.9 || z1 < 0.3) {
    const n = Math.max(1, Math.round((y1 - y0) / 0.36));
    const step = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const y = y0 + i * step;
      if (i) p.box(m, x0, x1, y - BOARD, y, back, z1);
      if ((i + seed) % 3 === 2 || i === n - 1) storage(p, x0, x1, y, y + step - BOARD, z1, seed);
      else p.kept(() => {
        const k = Math.max(1, Math.floor(w / 0.29));
        for (let j = 0; j < k; j++) folded(p, x0 + ((j + 0.5) * w) / k, y, back + (z1 - back) * 0.52, Math.min(0.25, w / k - 0.03), Math.min(0.34, (z1 - back) * 0.8), step * 0.7, seed + i * 2 + j);
      });
    }
    return;
  }
  let [low, high] = [y0, y1];
  if (y1 - y0 > 1.7) {
    high = y1 - 0.34;
    p.box(m, x0, x1, high - BOARD, high, back, z1);
    storage(p, x0, x1, high, y1, z1, seed);
    high -= BOARD;
  }
  const drawers = seed % 2 === 0 && high - low > 1.35;
  if (drawers) {
    // Two drawers behind the door, with a gap to pull them by
    for (const y of [low, low + 0.2]) p.box(m, x0 + 0.004, x1 - 0.004, y + 0.004, y + 0.178, z1 - 0.06, z1 - 0.042);
    low += 0.4;
    p.box(m, x0, x1, low, low + BOARD, back, z1 - 0.02);
    low += BOARD;
  }
  const y = high - 0.06;
  const z = back + (z1 - back) / 2;
  const half = Math.min(0.23, (z1 - back) / 2 - 0.02);
  p.cyl(WIRE, 0.011, w, (x0 + x1) / 2, y, z).rotation.z = Math.PI / 2;
  p.kept(() => {
    const n = Math.max(2, Math.floor((w - 0.08) / 0.062));
    const room = y - low - 0.1;
    // Some of the rail is left free
    for (let i = 0; i < n; i++) if ((i * 5 + seed * 3) % 9 !== 4)
      hung(p, CLOTH[(i * 3 + seed) % CLOTH.length], x0 + 0.05 + (i * (w - 0.1)) / (n - 1), y, z, half * (0.88 + ((i + seed) % 3) * 0.06), Math.min(room, (drawers ? 0.62 : 0.8) + ((i * 7 + seed) % 5) * 0.08));
    if (!drawers) for (let i = 0; i < Math.floor((w - 0.04) / 0.27); i++) for (const s of [-1, 1]) {
      // Shoes, in pairs
      const x = x0 + 0.15 + i * 0.27 + s * 0.052;
      p.box(CLOTH[(i * 2 + 2) % 4 + 1], x - 0.042, x + 0.042, low, low + 0.055, z1 - 0.31, z1 - 0.04, 0.02);
      p.box(CLOTH[(i * 2 + 2) % 4 + 1], x - 0.036, x + 0.036, low + 0.03, low + 0.1, z1 - 0.31, z1 - 0.2, 0.02);
    }
  });
}

/** Bars of a rack that slides in, lying at height y */
function rack(p: Piece, x0: number, x1: number, y: number, z0: number, z1: number) {
  for (const z of [z0, z1]) p.box(WIRE, x0, x1, y - 0.003, y + 0.003, z - 0.003, z + 0.003);
  const n = Math.max(4, Math.round((x1 - x0) / 0.045));
  for (let i = 0; i <= n; i++) p.box(WIRE, x0 + ((x1 - x0) * i) / n - 0.0015, x0 + ((x1 - x0) * i) / n + 0.0015, y - 0.0015, y + 0.0015, z0, z1);
}

/** Cavity of an oven with two racks and a tray, in a front of the given material */
export function ovenCavity(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z1: number) {
  const t = 0.045;
  hollow(p, m, x0, x1, y0, y1, 0.02, z1, t, SOOT);
  const [a, b, h] = [x0 + t + 0.004, x1 - t - 0.004, y1 - y0 - 2 * t];
  p.kept(() => {
    for (const k of h > 0.25 ? [0.3, 0.68] : [0.35]) rack(p, a, b, y0 + t + h * k, 0.08, z1 - 0.03);
    if (h > 0.25) p.box(SOOT, a + 0.01, b - 0.01, y0 + t + h * 0.3 + 0.003, y0 + t + h * 0.3 + 0.02, 0.1, z1 - 0.05, 0.004);
  });
}

/** Cavity of a dishwasher with its two baskets, clean plates and glasses */
export function dishCavity(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z1: number) {
  const t = 0.022;
  hollow(p, m, x0, x1, y0, y1, 0.02, z1, t, TUB);
  const [a, b, back, near] = [x0 + t + 0.02, x1 - t - 0.02, 0.07, z1 - 0.03];
  const h = y1 - y0 - 2 * t;
  p.kept(() => {
    for (const [k, side] of [[0.1, 0.12], [0.58, 0.1]]) {
      const y = y0 + t + h * k;
      rack(p, a, b, y, back, near);
      for (const z of [back, near]) p.box(WIRE, a, b, y + side, y + side + 0.005, z - 0.003, z + 0.003);
      for (const x of [a, b]) p.box(WIRE, x - 0.003, x + 0.003, y + side, y + side + 0.005, back, near);
      for (const x of [a, b]) for (const z of [back, (back + near) / 2, near]) p.box(WIRE, x - 0.002, x + 0.002, y, y + side, z - 0.002, z + 0.002);
    }
    const r = Math.min(0.11, h * 0.18);
    const n = Math.floor((near - back - 0.06) / 0.035);
    for (let i = 0; i < n; i++) p.cyl(CHINA[0], r, 0.005, a + (b - a) * 0.3, y0 + t + h * 0.1 + r + 0.006, back + 0.04 + i * 0.035, true).rotation.x = Math.PI / 2 - 0.2;
    for (const z of [0.3, 0.7]) bowl(p, CHINA[1], a + (b - a) * 0.74, y0 + t + h * 0.1 + 0.006, back + (near - back) * z, 0.075);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) p.cyl(i % 2 ? GLASSES : CHINA[3], 0.032, 0.09, a + ((i + 0.5) * (b - a)) / 4, y0 + t + h * 0.58 + 0.05, back + ((k + 0.5) * (near - back)) / 4);
  });
}

/** Drum of a washing machine, seen through the hole of its front, which goes from z0 to z1 */
export function drum(p: Piece, front: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: [number, number], r: number) {
  const s = new THREE.Shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);
  s.holes.push(new THREE.Path().absarc(c[0], c[1], r, 0, Math.PI * 2, true));
  p.add(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: 24 }), front, 0, 0, z0);
  const deep = Math.max(0.1, z0 - 0.12);
  const tube = p.add(new THREE.CylinderGeometry(r * 1.15, r * 1.15, deep, 32, 1, true), DRUM, c[0], c[1], z0 - deep / 2);
  tube.rotation.x = Math.PI / 2;
  p.add(new THREE.CircleGeometry(r * 1.15, 32), DRUM, c[0], c[1], z0 - deep);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.5;
    const o = p.box(DRUM, -0.02, 0.02, -0.012, 0.012, -deep / 2, deep / 2, 0.008);
    o.position.set(c[0] + Math.cos(a) * r * 1.1, c[1] + Math.sin(a) * r * 1.1, z0 - deep / 2);
    o.rotation.z = a + Math.PI / 2;
  }
}

const FOOD = ['#c8463a', '#e0b23c', '#6f9a4a', '#e9e3d3', '#b9693a', '#7b4a68'].map((c) => mat(c, 0.6));
/** Cold compartment from y0 to y1, with glass shelves, a drawer for vegetables and food. `frozen`: with drawers from top to bottom. */
export function coldRoom(p: Piece, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z1: number, frozen = false) {
  const t = 0.035;
  hollow(p, m, x0, x1, y0, y1, 0, z1, t, COLD);
  const [a, b, low, high, back, near] = [x0 + t + 0.004, x1 - t - 0.004, y0 + t + 0.004, y1 - t - 0.004, 0.05, z1 - 0.05];
  const box = (y: number, h: number) => {
    p.box(TRAY, a + 0.006, b - 0.006, y + 0.006, y + h - 0.008, back, near, 0.008);
    p.box(WIRE, (a + b) / 2 - 0.06, (a + b) / 2 + 0.06, y + h * 0.72, y + h * 0.72 + 0.012, near, near + 0.01);
  };
  p.kept(() => {
    if (frozen) {
      const n = Math.max(1, Math.round((high - low) / 0.2));
      for (let i = 0; i < n; i++) box(low + ((high - low) * i) / n, (high - low) / n);
      return;
    }
    const crisper = Math.min(0.2, (high - low) * 0.28);
    box(low, crisper);
    const n = Math.max(1, Math.round((high - low - crisper) / 0.27));
    const step = (high - low - crisper) / n;
    for (let i = 0; i < n; i++) {
      const y = low + crisper + i * step;
      p.box(SHELF_GLASS, a, b, y, y + 0.006, back, near);
      const k = Math.max(2, Math.floor((b - a) / 0.13));
      for (let j = 0; j < k; j++) {
        const x = a + ((j + 0.5) * (b - a)) / k;
        const [food, z] = [FOOD[(i * 2 + j) % FOOD.length], back + (near - back) * (0.35 + ((i + j) % 3) * 0.17)];
        const h = Math.min(step * 0.6, 0.07 + ((i * 5 + j * 3) % 4) * 0.03);
        if ((i + j) % 3 === 0) p.cyl(food, 0.036, h, x, y + 0.007 + h / 2, z);
        else if ((i + j) % 3 === 1) p.box(food, x - 0.05, x + 0.05, y + 0.007, y + 0.007 + h * 0.7, z - 0.07, z + 0.07, 0.008);
        else bowl(p, CHINA[0], x, y + 0.007, z, 0.055), p.add(new THREE.SphereGeometry(0.038, 14, 10), food, x, y + 0.05, z);
      }
    }
  });
}
/** Inner face of the door of a fridge, that ends at z, with its racks for bottles. It is painted inside the leaf. */
export function coldDoor(p: Piece, x0: number, x1: number, y0: number, y1: number, z: number, frozen = false) {
  const t = 0.042;
  const [a, b] = [x0 + t, x1 - t];
  p.box(COLD, a, b, y0 + t, y1 - t, z - 0.008, z + 0.001);
  if (frozen || b - a < 0.15) return;
  const n = Math.max(1, Math.round((y1 - y0 - 2 * t) / 0.36));
  const step = (y1 - y0 - 2 * t) / n;
  p.kept(() => {
    for (let i = 0; i < n; i++) {
      const y = y0 + t + 0.02 + i * step;
      p.box(TRAY, a + 0.01, b - 0.01, y, y + 0.008, z - 0.042, z - 0.008);
      p.box(TRAY, a + 0.01, b - 0.01, y, y + 0.06, z - 0.044, z - 0.04);
      const k = Math.floor((b - a - 0.02) / 0.075);
      for (let j = 0; j < k; j++) {
        if ((i + j) % 4 === 3) continue;
        const h = Math.min(step * 0.62, i ? 0.13 : 0.24) * (0.8 + ((i + j) % 3) * 0.1);
        const x = a + 0.01 + ((j + 0.5) * (b - a - 0.02)) / k;
        p.cyl(FOOD[(i * 3 + j) % FOOD.length], 0.014, h, x, y + 0.008 + h / 2, z - 0.025);
      }
    }
  });
}
