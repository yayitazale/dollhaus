import * as THREE from 'three';
import { TAP, VESSEL_TAP, basinHole, smallHole, vesselAt } from './basins';
import { bar } from './fitted-furniture';
import { M, ownColor, Piece } from './fixtures';
import type { Constructor } from './furniture';
import { bathroom, drawer, hollow, shelved } from './inside';
import { onShow, openAbove, sunk, tap } from './kitchen-units';
import { gloss, mat } from './paint';
import { turnedShape } from './shapes';
import type { Furniture, Rect } from './types';

/** Bathroom furniture. Of a vanity unit, the size goes up to its top: the tap and a basin that stands on it are above. */

const T = 0.018;
/** Thickness of a ceramic top */
const CERAMIC = 0.025;
const DEEP = 0.1;
/** A little darker than the top, so that the basin can be told from it in full light */
const BASIN = mat('#dfe2e1', 0.15);
/** Without a colour of their own, that of the fronts of their room, or else white */
const woodOf = (p: Piece, m: Furniture) => ownColor(p, m, 0.5);
const LIGHT = gloss('#fff3df', 1.1);
const TOWELS = ['#e9e6df', '#8fa6a3', '#c9b8a0'].map((c) => mat(c, 0.95));

const JARS = ['#f1efe9', '#c98f5a', '#7d9a8c', '#3f4a52', '#d8b7a6'].map((c) => mat(c, 0.3));
/** Jars and tubes in a row, for a cabinet too shallow for towels. Same arguments as `bathroom`. */
const jars: typeof bathroom = (p, x0, x1, y, z0, z1, room, seed) => p.kept(() => {
  const n = Math.max(2, Math.floor((x1 - x0) / 0.07));
  for (let i = 0; i < n; i++) if ((i * 2 + seed) % 5 !== 3) {
    const [r, h] = [0.018 + ((i + seed) % 3) * 0.005, Math.min(room * 0.7, 0.07 + ((i * 3 + seed) % 4) * 0.025)];
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
    p.cyl(JARS[(i * 2 + seed) % 5], r, h, x, y + h / 2, (z0 + z1) / 2);
    p.cyl(M.steel, r * 0.7, 0.014, x, y + h + 0.007, (z0 + z1) / 2);
  }
});

/** Finger pull: a dark groove along the upper edge of a front */
const groove = (p: Piece, x0: number, x1: number, y: number, z: number) => p.box(M.black, x0, x1, y - 0.008, y, z - T, z - 0.006);
function front(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number) {
  p.box(c, x0, x1, y0, y1 - 0.01, z - T, z, 0.002);
  groove(p, x0, x1, y1, z);
}
/** Doors with a small round knob, one or a pair according to the width */
function knobbed(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number, at = y1 - 0.08) {
  const middle = (x0 + x1) / 2;
  const all = x1 - x0 > 0.5 ? ([[x0, middle - 0.0015, 'left'], [middle + 0.0015, x1, 'right']] as const) : ([[x0, x1, 'left']] as const);
  for (const [a, b, hinge] of all)
    p.leaf(hinge, [a, b, y0, y1], z, () => {
      p.box(c, a, b, y0, y1, z - T, z, 0.002);
      p.cyl(M.steel, 0.009, 0.018, hinge === 'left' ? b - 0.035 : a + 0.035, at, z + 0.008, true);
    });
}
/** Ceramic top with a basin sunk in it and its tap */
function ceramic(p: Piece, x0: number, x1: number, h: number) {
  sunk(p, M.porcelain, BASIN, [x0, 0, x1, p.d], h, CERAMIC, basinHole(x0, x1, p.d), DEEP);
  tap(p, M.steel, (x0 + x1) / 2, h, TAP, 0.13, 0.13);
}
/** Round basin that stands on a top at height y, with a tall tap behind */
function vessel(p: Piece, y: number) {
  const { x, z, r } = vesselAt(p.w, p.d);
  turnedShape(p, M.porcelain, x, z, [[0, y], [r * 0.6, y], [r * 0.93, y + 0.07], [r, y + 0.13], [r - 0.012, y + 0.13], [r * 0.88, y + 0.07], [r * 0.5, y + 0.022], [0, y + 0.018]]);
  p.cyl(M.steel, 0.02, 0.004, x, y + 0.021, z);
  tap(p, M.black, x, y, VESSEL_TAP, 0.25, z - 0.09);
}
/** A column of two drawers. The upper one is shallow, to go under the basin. */
function twoDrawers(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number) {
  openAbove(p, c, x0, x1, y0, y1, p.d - T - 0.002);
  const middle = (y0 + y1) / 2;
  for (const [a, b] of [[y0, middle - 0.002], [middle + 0.002, y1 - 0.003]])
    drawer(p, c, x0 + 0.002, x1 - 0.002, a, b, p.d - T, p.d - 0.001, () => front(p, c, x0 + 0.002, x1 - 0.002, a, b, p.d - 0.001), p.d - T - 0.06, 'bathroom');
}

/** Vanity units that hang from the wall, by design */
export const WALL_VANITIES: Record<string, Constructor> = {
  drawers(p, m, h) {
    twoDrawers(p, woodOf(p, m), 0, p.w, 0, h - CERAMIC);
    ceramic(p, 0, p.w, h);
  },
  /** For two people: two basins and two columns of drawers */
  double(p, m, h) {
    for (const x of [0, p.w / 2]) {
      twoDrawers(p, woodOf(p, m), x, x + p.w / 2, 0, h - CERAMIC);
      ceramic(p, x, x + p.w / 2, h);
    }
  },
  /** Shallow, for a small toilet, with its tap on one side */
  small(p, m, h) {
    const c = woodOf(p, m);
    const top = h - CERAMIC;
    openAbove(p, c, 0, p.w, 0, top, p.d - T - 0.002);
    bathroom(p, 0.04, p.w - 0.04, T, 0.03, p.d - T - 0.03, top - DEEP - 0.05, 0);
    p.leaf('left', [0.002, p.w - 0.002, 0, top - 0.003], p.d - 0.001, () => front(p, c, 0.002, p.w - 0.002, 0, top - 0.003, p.d - 0.001));
    sunk(p, M.porcelain, BASIN, [0, 0, p.w, p.d], h, CERAMIC, smallHole(p.w, p.d), DEEP * 0.8);
    const o = new Piece(p.w, p.d);
    tap(o, M.steel, 0, 0, 0, 0.11, 0.1);
    o.g.rotation.y = -Math.PI / 2;
    o.g.position.set(p.w - 0.06, h, p.d / 2);
    p.g.add(o.g);
  },
  /** Two drawers under a slab with a shallow basin, and a black tap */
  slab(p, m, h) {
    const c = woodOf(p, m);
    const top = (m.top as string | undefined) ?? m.usualTop;
    const black = top === '#17181a';
    const [f, z, y] = [p.d - 0.028, p.d - 0.01, h - 0.035];
    hollow(p, c, 0, p.w, 0, y, 0, f);
    const mid = y / 2;
    for (const [a, b] of [[0, mid + 0.005], [mid + 0.01, y]]) drawer(p, c, 0, p.w, a, b, f, z, () => p.box(c, 0, p.w, a, b, f, z), f - 0.05, 'bathroom');
    p.box(top ? mat(top, black ? 0.25 : 0.12) : M.porcelain, -0.002, p.w + 0.005, y, h, 0, p.d);
    const x = p.w / 2;
    p.box(black ? M.graphite : M.plinthOf, x - 0.22, x + 0.22, h - 0.01, h + 0.0015, 0.13, p.d - 0.05);
    p.cyl(M.black, 0.014, 0.16, x, h + 0.075, 0.07);
    p.box(M.black, x - 0.01, x + 0.01, h + 0.135, h + 0.155, 0.06, 0.19);
  },
  /** Drawers with dark fronts under a porcelain top, and a tap that comes out of the wall */
  'wall-tap'(p, m, h) {
    const dark = woodOf(p, m);
    const top = h - 0.025;
    hollow(p, M.porcelain, 0, p.w, 0, h - 0.01, 0, p.d - 0.02);
    const mid = top / 2;
    for (const [a, b] of [[0.015, mid], [mid + 0.005, top - 0.005]])
      drawer(p, M.porcelain, 0.015, p.w - 0.015, a, b, p.d - 0.02, p.d - 0.005, () => p.box(dark, 0.015, p.w - 0.015, a, b, p.d - 0.02, p.d - 0.005), p.d - 0.07, 'bathroom');
    p.box(M.porcelain, 0, p.w, top, h, 0, p.d);
    // The basin is off centre, as far as the unit is wide enough
    const c = Math.min(p.w * 0.6, p.w - 0.28);
    p.box(M.plinthOf, c - 0.28, c + 0.28, h - 0.005, h + 0.0015, 0.14, p.d - 0.06);
    p.box(M.steel, c - 0.1, c + 0.1, h + 0.14, h + 0.2, 0, 0.012);
    p.box(M.steel, c - 0.012, c + 0.012, h + 0.16, h + 0.18, 0, 0.18);
  },
  /** A thick board with a basin on it, and nothing below */
  board(p, m, h) {
    p.box(woodOf(p, m), 0, p.w, 0, h, 0, p.d, 0.004);
    vessel(p, h);
  },
};

/** Vanity units that stand on the floor, by design */
export const VANITIES: Record<string, Constructor> = {
  /** Two doors on turned legs, under a ceramic top */
  doors(p, m, h) {
    const c = woodOf(p, m);
    const [y, top] = [0.16, h - CERAMIC];
    const leg = mat((m.legs as string | undefined) ?? m.color!, 0.5);
    for (const x of [0.04, p.w - 0.04]) for (const z of [0.04, p.d - 0.05]) p.add(new THREE.CylinderGeometry(0.019, 0.012, y, 20), leg, x, y / 2, z);
    // Without a shelf: the basin and its pipes take the upper half
    openAbove(p, c, 0, p.w, y, top, p.d - T - 0.002);
    bathroom(p, 0.05, p.w - 0.05, y + T, 0.05, p.d - 0.06, (top - y) * 0.6, 1);
    knobbed(p, c, 0.002, p.w - 0.002, y + 0.002, top - 0.003, p.d - 0.001);
    ceramic(p, 0, p.w, h);
  },
  /** Open frame with a slatted shelf for towels, and a basin on its top */
  open(p, m, h) {
    const c = woodOf(p, m);
    const g = 0.04;
    p.box(mat((m.top as string | undefined) ?? m.color!, 0.35), 0, p.w, h - 0.035, h, 0, p.d, 0.004);
    for (const x of [0.01, p.w - 0.01 - g]) for (const z of [0.01, p.d - 0.01 - g]) p.box(c, x, x + g, 0, h - 0.035, z, z + g);
    for (const z of [0.015, p.d - 0.04]) for (const [a, b] of [[h - 0.11, h - 0.035], [0.18, 0.21]]) p.box(c, 0.01 + g, p.w - 0.01 - g, a, b, z, z + 0.025);
    const n = Math.max(4, Math.round((p.d - 0.04) / 0.07));
    const a = (p.d - 0.02) / n;
    for (let i = 0; i < n; i++) p.box(c, 0.012, p.w - 0.012, 0.21, 0.225, 0.01 + i * a + 0.008, 0.01 + (i + 1) * a - 0.008);
    bathroom(onShow(p), 0.07, p.w - 0.07, 0.225, 0.06, p.d - 0.06, 0.32, 0);
    vessel(p, h);
  },
};

/** Ellipse, or rectangle with round corners of radius `r`, centred on the origin */
function outline(w: number, h: number, r: number | null) {
  const s = new THREE.Shape();
  if (r === null) return s.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2, false, 0);
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y).lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  return s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
}
/** Mirror with a strip of light around it. It is turned on like a lamp. */
function lit(p: Piece, h: number, r: number | null) {
  const plate = (w: number, tall: number, z0: number, z1: number, c: THREE.Material) =>
    p.add(new THREE.ExtrudeGeometry(outline(w, tall, r === null ? null : Math.max(0.005, r - (p.w - w) / 2)), { depth: z1 - z0, bevelEnabled: false, curveSegments: 40 }), c, p.w / 2, h / 2, z0);
  plate(p.w - 0.04, h - 0.04, 0, p.d * 0.4, M.black);
  plate(p.w, h, p.d * 0.4, p.d * 0.85, LIGHT);
  plate(p.w - 0.045, h - 0.045, p.d * 0.85, p.d, M.moon);
}
/** Mirrors by design */
export const BATHROOM_MIRRORS: Record<string, Constructor> = {
  /** A plain sheet, without a light */
  plain: (p, _m, h) => p.box(M.moon, 0, p.w, 0, h, 0, p.d),
  /** With round ends */
  capsule: (p, _m, h) => lit(p, h, p.w / 2),
  /** Round, or oval if it is taller than wide */
  round: (p, _m, h) => lit(p, h, null),
  rectangular: (p, _m, h) => lit(p, h, 0.03),
};

/** Shallow cabinet whose doors are mirrors, one for every 40 cm or so */
export const mirrorCabinet: Constructor = (p, m, h) => {
  const c = woodOf(p, m);
  const f = p.d - T - 0.002;
  shelved(p, c, 0, p.w, 0, h, f, 1, Math.max(1, Math.round(h / 0.24) - 1), jars);
  const n = Math.max(1, Math.round(p.w / 0.42));
  const a = p.w / n;
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [i * a + 0.0015, (i + 1) * a - 0.0015];
    p.leaf(i % 2 ? 'right' : 'left', [x0, x1, 0, h], p.d, () => {
      p.box(c, x0, x1, 0, h, p.d - T, p.d - 0.004);
      p.box(M.moon, x0, x1, 0, h, p.d - 0.004, p.d);
    });
  }
};

/** Narrow column of doors: from 1.2 m on it is divided in two */
function column(p: Piece, m: Furniture, y0: number, h: number) {
  const c = woodOf(p, m);
  const f = p.d - T - 0.002;
  const cut = y0 + (h - y0) * 0.45;
  for (const [i, [a, b]] of (h - y0 > 1.2 ? [[y0, cut], [cut, h]] : [[y0, h]]).entries()) {
    shelved(p, c, 0, p.w, a, b, f, i, undefined, bathroom);
    knobbed(p, c, 0.002, p.w - 0.002, a + 0.002, b - 0.002, p.d - 0.001, i ? a + 0.1 : b - 0.1);
  }
}
/** Bathroom cabinets that stand on the floor, by design */
export const BATHROOM_CABINETS: Record<string, Constructor> = {
  tall(p, m, h) {
    p.box(M.black, 0.02, p.w - 0.02, 0, 0.06, 0.01, p.d - 0.04);
    column(p, m, 0.06, h);
  },
  /** A deep front that comes out with the bag for the dirty clothes, and a drawer over it */
  laundry(p, m, h) {
    const c = woodOf(p, m);
    p.box(M.black, 0.02, p.w - 0.02, 0, 0.06, 0.01, p.d - 0.04);
    const f = p.d - T - 0.002;
    const cut = h - 0.18;
    hollow(p, c, 0, p.w, 0.06, h, 0, f);
    const [x0, x1, z] = [0.002, p.w - 0.002, p.d - 0.001];
    p.leaf('out', [x0, x1, 0.062, cut - 0.002], z, () => {
      front(p, c, x0, x1, 0.062, cut - 0.002, z);
      const [a, b, back, near] = [0.035, p.w - 0.035, 0.04, p.d - T - 0.01];
      const [low, high] = [0.09, cut - 0.07];
      for (const x of [a, b - 0.006]) p.box(TOWELS[0], x, x + 0.006, low, high, back, near);
      for (const w of [back, near - 0.006]) p.box(TOWELS[0], a, b, low, high, w, w + 0.006);
      p.box(TOWELS[0], a, b, low, low + 0.006, back, near);
      p.kept(() => {
        for (let i = 0; i < 5; i++) p.add(new THREE.SphereGeometry(0.1, 16, 12).scale((b - a) * 2.6, 0.7, (near - back) * 2.4), TOWELS[(i + 1) % 3], a + (b - a) * (0.36 + (i % 3) * 0.13), high - 0.16 + (i % 2) * 0.05, back + (near - back) * (0.38 + (i % 2) * 0.22));
      });
    }, p.d * 0.75);
    drawer(p, c, x0, x1, cut + 0.002, h - 0.022, p.d - T, z, () => front(p, c, x0, x1, cut + 0.002, h - 0.022, z), p.d - T - 0.04, 'bathroom');
    p.box(c, 0, p.w, h - 0.02, h, 0, p.d, 0.003);
  },
};
export const wallBathroomCabinet: Constructor = (p, m, h) => column(p, m, 0, h);

/** What the shelves over a toilet touch the floor with: a side on each end */
const SIDE = 0.03;
export const OVER_TOILET_FEET = (w: number, d: number): Rect[] => [[0, 0, SIDE, d], [w - SIDE, 0, w, d]];
/** Shelves on two sides that leave room for a toilet below */
export const overToilet: Constructor = (p, m, h) => {
  const c = woodOf(p, m);
  const low = Math.min(1.05, h * 0.62);
  for (const x of [0, p.w - SIDE]) {
    for (const z of [0, p.d - SIDE]) p.box(c, x, x + SIDE, 0, h, z, z + SIDE);
    for (const y of [0.12, low - 0.03]) p.box(c, x + 0.004, x + SIDE - 0.004, y, y + 0.03, SIDE, p.d - SIDE);
  }
  p.box(c, SIDE, p.w - SIDE, low - 0.06, low, 0.004, 0.02);
  const n = 3;
  const step = (h - 0.02 - low) / (n - 1);
  for (let i = 0; i < n; i++) {
    const y = low + i * step;
    p.box(c, SIDE, p.w - SIDE, y, y + 0.018, 0.002, p.d - 0.002);
    if (i < n - 1) bathroom(onShow(p), SIDE + 0.03, p.w - SIDE - 0.03, y + 0.018, 0.02, p.d - 0.02, step - 0.02, i);
  }
};

/** Ladder that leans on the wall, with towels on two of its rungs */
export const towelLadder: Constructor = (p, m, h) => {
  const c = woodOf(p, m);
  const r = 0.014;
  // From the floor, at the front, to the wall
  const at = (k: number): [number, number] => [r + (h - 2 * r) * k, p.d - r - (p.d - 2 * r) * k];
  for (const x of [r, p.w - r]) bar(p, c, [x, ...at(0)], [x, ...at(1)], r);
  const n = Math.max(4, Math.round(h / 0.32));
  for (let i = 0; i < n; i++) {
    const [y, z] = at((i + 0.8) / (n + 0.4));
    bar(p, c, [r, y, z], [p.w - r, y, z], 0.011);
    if (i !== n - 1 && i !== n - 3) continue;
    const cloth = TOWELS[i === n - 1 ? 1 : 0];
    const [a, b, long] = [0.05, p.w - 0.05, 0.38];
    p.box(cloth, a, b, y + 0.008, y + 0.018, z - 0.018, z + 0.018, 0.004);
    p.box(cloth, a, b, y - long, y + 0.014, z + 0.012, z + 0.02, 0.003);
    // The other half hangs behind it, before the wall
    p.box(cloth, a, b, y - long * 0.8, y + 0.014, z - 0.02, z - 0.012, 0.003);
  }
};

/** Round wicker basket with its lid */
export const laundryBasket: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.9);
  const [r, lid] = [p.w / 2, 0.035];
  const s = p.d / p.w;
  const body = p.add(new THREE.CylinderGeometry(r * 0.97, r * 0.82, h - lid, 40), c, r, (h - lid) / 2, p.d / 2);
  const top = p.add(new THREE.CylinderGeometry(r * 0.98, r, lid, 40), c, r, h - lid / 2, p.d / 2);
  for (const o of [body, top]) o.scale.z = s;
  // Rows of wicker that stand out a little
  const n = Math.round((h - lid) / 0.032);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const o = p.add(new THREE.TorusGeometry(r * (0.82 + 0.15 * k) - 0.001, 0.0065, 6, 48), c, r, (h - lid) * k, p.d / 2);
    o.rotation.x = Math.PI / 2;
    o.scale.y = s;
  }
};

/** Small basin of porcelain that hangs on its own, with its tap and the pipe under it. Its height goes up to the rim. */
export const wallBasin: Constructor = (p, _m, h) => {
  const s = new THREE.Shape();
  s.moveTo(-p.w / 2, 0);
  s.lineTo(-p.w / 2, -p.d * 0.5);
  s.bezierCurveTo(-p.w / 2, -p.d * 1.15, p.w / 2, -p.d * 1.15, p.w / 2, -p.d * 0.5);
  s.lineTo(p.w / 2, 0);
  p.add(new THREE.ExtrudeGeometry(s, { depth: 0.17, bevelEnabled: false, curveSegments: 20 }), M.porcelain, p.w / 2, h - 0.17, 0).rotation.x = -Math.PI / 2;
  p.cyl(M.plinthOf, p.w * 0.34, 0.004, p.w / 2, h + 0.002, p.d * 0.52).scale.z = 0.7;
  p.cyl(M.steel, 0.018, 0.1, p.w / 2, h + 0.05, 0.08);
  p.box(M.steel, p.w / 2 - 0.01, p.w / 2 + 0.01, h + 0.07, h + 0.09, 0.08, 0.2);
  p.cyl(M.steel, 0.02, h - 0.17, p.w / 2, (h - 0.17) / 2, 0.14);
};
