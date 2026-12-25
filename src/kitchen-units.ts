import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, Piece } from './fixtures';
import type { Constructor } from './furniture';
import { crockery, doors, drawer, hollow, ovenCavity, shelved } from './inside';
import { mat } from './paint';
import { tube } from './shapes';
import type { Furniture, Rect } from './types';

/** Kitchen units of the catalogue. They have the plinth, the worktop and the fronts of the fixed ones, so that both can go together. */

const PLINTH = 0.1;
const TOP = 0.03;
/** How far the fronts end behind the edge of the worktop, and their thickness */
const LIP = 0.01;
const T = 0.02;
/** Gap over the fronts, to pull them by */
const GRIP = 0.03;
const G = 0.018;
const WIRE = mat('#c4c8ca', 0.35, 0.6);
const JARS = ['#c98f5a', '#8fa6a3', '#d9d2c3', '#a4553f', '#6f7f5a', '#e0b23c'].map((c) => mat(c, 0.5));
const BOTTLES = ['#3f4a3a', '#5a2f2a', '#8a6b2e', '#2f4a5b'].map((c) => mat(c, 0.2));

const bodyOf = (m: Furniture) => mat(m.color!, 0.3);
const topOf = (m: Furniture) => mat((m.top as string | undefined) ?? '#39332f', 0.35);

/** Top from `y - thick` to `y` with a basin sunk in it: `hole` is what is open, in plan */
export function sunk(p: Piece, top: THREE.Material, basin: THREE.Material, [x0, z0, x1, z1]: Rect, y: number, thick: number, hole: Rect, deep: number) {
  const [a, c, b, d] = hole;
  const t = 0.012;
  const low = y - thick;
  p.box(top, x0, x1, low, y, z0, c);
  p.box(top, x0, x1, low, y, d, z1);
  p.box(top, x0, a, low, y, c, d);
  p.box(top, b, x1, low, y, c, d);
  // Its walls line the hole, just below the surface
  const rim = y - 0.002;
  for (const x of [a, b - t]) p.box(basin, x, x + t, y - deep, rim, c, d);
  for (const z of [c, d - t]) p.box(basin, a + t, b - t, y - deep, rim, z, z + t);
  p.box(basin, a, b, y - deep - t, y - deep, c, d);
  p.cyl(M.steel, 0.022, 0.004, (a + b) / 2, y - deep + 0.002, (c + d) / 2);
}
/** Body of a unit without a front or a top, for a basin to go in it */
export function openAbove(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, z1: number) {
  for (const x of [x0, x1 - G]) p.box(c, x, x + G, y0, y1, 0, z1);
  p.box(c, x0 + G, x1 - G, y0, y0 + G, 0, z1);
  p.box(c, x0 + G, x1 - G, y0 + G, y1, 0, G);
}
/** Tap whose spout rises to `tall` and reaches `out` towards the front */
export function tap(p: Piece, m: THREE.Material, x: number, y: number, z: number, tall: number, out: number) {
  p.cyl(m, 0.022, 0.012, x, y + 0.006, z);
  tube(p, m, [[x, y, z], [x, y + tall, z], [x, y + tall, z + out], [x, y + tall - Math.min(0.07, tall * 0.25), z + out]], 0.011, Math.min(0.08, out / 2));
  p.box(m, x + 0.016, x + 0.06, y + 0.045, y + 0.055, z - 0.005, z + 0.005, 0.003);
}

/** The body of a base unit, without its fronts. Returns between which heights and up to which depth they go. */
function base(p: Piece, m: Furniture, h: number, sides: [number, number] = [0, p.w]) {
  const c = bodyOf(m);
  p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, p.d - 0.06);
  const high = h - TOP;
  const f1 = p.d - LIP;
  const f0 = f1 - T;
  // Strip behind the gap to pull the fronts by
  p.box(c, sides[0] + G, sides[1] - G, high - 0.035, high - G, f0 - G, f0);
  return { c, high, f0, f1, y1: high - GRIP };
}
const worktop = (p: Piece, m: Furniture, h: number) => p.box(topOf(m), 0, p.w, h - TOP, h, 0, p.d);

/** Basket of wire from side to side, with what it keeps standing in it */
function basket(p: Piece, x0: number, x1: number, y: number, z0: number, z1: number, tall: number, bottles: boolean) {
  for (const x of [x0, x1]) for (const k of [0.004, 0.06]) p.box(WIRE, x - 0.002, x + 0.002, y + k - 0.002, y + k + 0.002, z0, z1);
  for (const z of [z0, z1]) for (const k of [0.004, 0.06]) p.box(WIRE, x0, x1, y + k - 0.002, y + k + 0.002, z - 0.002, z + 0.002);
  p.box(WIRE, x0, x1, y, y + 0.004, z0, z1);
  p.kept(() => {
    const across = Math.max(1, Math.floor((x1 - x0) / 0.1));
    const deep = Math.floor((z1 - z0) / 0.1);
    for (let i = 0; i < across; i++) for (let k = 0; k < deep; k++) {
      const [x, z] = [x0 + ((i + 0.5) * (x1 - x0)) / across, z0 + ((k + 0.5) * (z1 - z0)) / deep];
      const s = (i * 3 + k * 5 + Math.round(y * 10)) % 6;
      const r = Math.min(0.038, (x1 - x0) / across / 2 - 0.004);
      if (bottles && s % 3) {
        const long = Math.min(0.3, tall * 0.9);
        p.cyl(BOTTLES[s % 4], r, long * 0.65, x, y + 0.004 + long * 0.325, z);
        p.cyl(BOTTLES[s % 4], r * 0.36, long * 0.35, x, y + 0.004 + long * 0.825, z);
      } else {
        const long = Math.min(0.17, tall * 0.7) * (0.75 + (s % 3) * 0.12);
        p.cyl(JARS[s], r, long, x, y + 0.004 + long / 2, z);
        p.cyl(M.steel, r * 1.03, 0.012, x, y + 0.01 + long, z);
      }
    }
  });
}
/** Baskets one over the other that come out with their front, in a unit from `y0` to `y1` */
function pullOut(p: Piece, c: THREE.Material, y0: number, y1: number, top: number, f0: number, f1: number, apart: number) {
  hollow(p, c, 0, p.w, y0, top, 0, f0);
  p.leaf('out', [0.003, p.w - 0.003, y0, y1], f1, () => {
    p.box(c, 0.003, p.w - 0.003, y0, y1, f0, f1);
    const [a, b, back, near] = [G + 0.012, p.w - G - 0.012, 0.05, f0 - 0.012];
    for (const z of [back, near]) p.box(WIRE, p.w / 2 - 0.006, p.w / 2 + 0.006, y0 + 0.03, y1 - 0.03, z - 0.004, z + 0.004);
    const n = Math.max(2, Math.round((y1 - y0 - 0.04) / apart));
    const step = (y1 - y0 - 0.05) / n;
    for (let i = 0; i < n; i++) basket(p, a, b, y0 + 0.03 + i * step, back, near, step, i % 2 === 0);
  }, f0 * 0.85);
}

/** Side of the corner unit, and how deep its two arms are */
export const CORNER = 0.9;
const ARM = 0.6;
/** What a corner unit takes up, in its own coordinates */
export const CORNER_FEET: Rect[] = [[0, 0, CORNER, ARM], [0, ARM, ARM, CORNER]];

/** Base units by design. They fill the size they are given, with the worktop included. */
export const KITCHEN_BASES: Record<string, Constructor> = {
  /** One door, or a pair from 66 cm on */
  doors(p, m, h) {
    const { c, high, f0, f1, y1 } = base(p, m, h);
    shelved(p, c, 0, p.w, PLINTH, high, f0, 0);
    doors(p, c, 0.003, p.w - 0.003, PLINTH, y1, f0, f1, 'left', 0.006);
    worktop(p, m, h);
  },
  /** A shallow drawer for cutlery over two deep ones */
  drawers(p, m, h) {
    const { c, high, f0, f1, y1 } = base(p, m, h);
    hollow(p, c, 0, p.w, PLINTH, high, 0, f0);
    const shallow = y1 - 0.15;
    const middle = (PLINTH + shallow) / 2;
    const [x0, x1] = [0.003, p.w - 0.003];
    // A dark groove between them
    for (const y of [middle, shallow]) p.box(M.graphite, G, p.w - G, y - 0.02, y + 0.012, f0 - 0.012, f0 - 0.002);
    for (const [a, b] of [[PLINTH, middle - 0.008], [middle, shallow - 0.008], [shallow, y1]]) drawer(p, c, x0, x1, a, b, f0, f1, () => p.box(c, x0, x1, a, b, f0, f1));
    worktop(p, m, h);
  },
  /** With its sink and its tap. Under it there is no shelf. */
  sink(p, m, h) {
    const { c, high, f0, f1, y1 } = base(p, m, h);
    openAbove(p, c, 0, p.w, PLINTH, high, f0);
    const half = Math.min(0.27, p.w / 2 - 0.06);
    const middle = p.w / 2;
    sunk(p, topOf(m), M.steel, [0, 0, p.w, p.d], h, TOP, [middle - half, 0.12, middle + half, p.d - 0.08], 0.19);
    tap(p, M.steel, middle, h, 0.065, 0.32, 0.19);
    crockery(p, 0.05, p.w - 0.05, PLINTH + G, 0.08, f0 - 0.05, 0.35, 3);
    doors(p, c, 0.003, p.w - 0.003, PLINTH, y1, f0, f1, 'left', 0.006);
  },
  /** For a corner where the units of the other wall go in front of its blind side, on the left */
  blind(p, m, h) {
    // What the other units and their fronts cover
    const hidden = Math.min(p.d + 0.03, p.w - 0.3);
    const { c, high, f0, f1, y1 } = base(p, m, h, [hidden, p.w]);
    shelved(p, c, 0, p.w, PLINTH, high, f0, 1);
    p.box(c, G, hidden - 0.003, PLINTH + G, high - G, f0 - G, f0);
    p.box(c, 0, hidden - 0.003, PLINTH, high, f0, f1);
    p.leaf('right', [hidden, p.w - 0.003, PLINTH, y1], f1, () => p.box(c, hidden, p.w - 0.003, PLINTH, y1, f0, f1));
    worktop(p, m, h);
  },
  /** In an L, with a carousel behind two doors that meet at the inner corner */
  corner(p, m, h) {
    const c = bodyOf(m);
    const [high, f1] = [h - TOP, ARM - LIP];
    const f0 = f1 - T;
    const y1 = high - GRIP;
    p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, ARM - 0.06);
    p.box(M.plinthOf, 0, ARM - 0.06, 0, PLINTH, ARM - 0.06, p.d);
    p.box(topOf(m), 0, p.w, high, h, 0, ARM);
    p.box(topOf(m), 0, ARM, high, h, ARM, p.d);
    for (const y of [PLINTH, high - G]) {
      p.box(c, 0, p.w, y, y + G, 0, f0);
      p.box(c, 0, f0, y, y + G, f0, p.d);
    }
    const [low, up] = [PLINTH + G, high - G];
    p.box(c, 0, p.w, low, up, 0, G);
    p.box(c, 0, G, low, up, G, p.d);
    p.box(c, p.w - G, p.w, low, up, G, f0);
    p.box(c, G, f0, low, up, p.d - G, p.d);
    // Strips to pull the doors by, and the post where they meet
    p.box(c, f0 - G, p.w - G, high - 0.035, up, f0 - G, f0);
    p.box(c, f0 - G, f0, high - 0.035, up, f0, p.d - G);
    p.box(c, f0, f1, PLINTH, high, f0, f1);
    const [at, r] = [0.36, 0.27];
    p.cyl(M.steel, 0.014, up - low, at, (low + up) / 2, at);
    for (const [i, y] of [low + 0.06, (low + up) / 2 + 0.02].entries()) {
      p.cyl(c, r, 0.016, at, y, at);
      p.add(new THREE.TorusGeometry(r - 0.004, 0.003, 6, 40), WIRE, at, y + 0.055, at).rotation.x = Math.PI / 2;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + i * 0.5;
        const long = 0.1 + ((k + i) % 3) * 0.03;
        p.cyl(JARS[(k + i * 2) % 6], 0.055, long, at + Math.cos(a) * 0.17, y + 0.008 + long / 2, at + Math.sin(a) * 0.17);
      }
    }
    // The arm on the left is seen from its own front
    const side = new Piece(p.d, ARM);
    side.g.rotation.y = Math.PI / 2;
    side.g.position.z = p.d;
    side.leaf('left', [0.003, p.d - f1 - 0.003, PLINTH, y1], f1, () => side.box(c, 0.003, p.d - f1 - 0.003, PLINTH, y1, f0, f1));
    p.g.add(side.g);
    p.leaf('right', [f1 + 0.003, p.w - 0.003, PLINTH, y1], f1, () => p.box(c, f1 + 0.003, p.w - 0.003, PLINTH, y1, f0, f1));
  },
  /** Open shelves, for the end of a row */
  open(p, m, h) {
    const c = bodyOf(m);
    p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, p.d - 0.06);
    openShelves(p, c, PLINTH, h - TOP, p.d - LIP);
    worktop(p, m, h);
  },
  /** Narrow, with two baskets that come out with its front */
  bottles(p, m, h) {
    const { c, high, f0, f1, y1 } = base(p, m, h);
    pullOut(p, c, PLINTH, y1, high, f0, f1, 0.36);
    worktop(p, m, h);
  },
};

/** The same piece, but what is kept in it is seen all the time: it is open, or behind glass */
export function onShow(p: Piece) {
  const q = new Piece(p.w, p.d);
  q.g = p.g;
  q.kept = (draw) => draw();
  return q;
}
const openShelves = (p: Piece, c: THREE.Material, y0: number, y1: number, front: number) => shelved(onShow(p), c, 0, p.w, y0, y1, front, 1);

/** Door with a pane in a frame, that ends at z */
function glassDoor(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number, hinge: 'left' | 'right') {
  const e = 0.045;
  p.leaf(hinge, [x0, x1, y0, y1], z, () => {
    for (const x of [x0, x1 - e]) p.box(c, x, x + e, y0, y1, z - T, z);
    for (const y of [y0, y1 - e]) p.box(c, x0 + e, x1 - e, y, y + e, z - T, z);
    p.box(M.glazing, x0 + e, x1 - e, y0 + e, y1 - e, z - 0.012, z - 0.008);
  });
}

/** Wall units by design */
export const KITCHEN_WALLS: Record<string, Constructor> = {
  doors(p, m, h) {
    const c = bodyOf(m);
    shelved(p, c, 0, p.w, 0, h, p.d - T, 2);
    doors(p, c, 0.002, p.w - 0.002, 0, h, p.d - T, p.d, 'left', 0.004);
  },
  glass(p, m, h) {
    const c = bodyOf(m);
    shelved(onShow(p), c, 0, p.w, 0, h, p.d - T, 0);
    const x = p.w / 2;
    for (const [a, b, hinge] of p.w > 0.66 ? ([[0.002, x - 0.002, 'left'], [x + 0.002, p.w - 0.002, 'right']] as const) : ([[0.002, p.w - 0.002, 'left']] as const)) glassDoor(p, c, a, b, 0, h, p.d, hinge);
  },
  /** A single front that goes up */
  lift(p, m, h) {
    const c = bodyOf(m);
    shelved(p, c, 0, p.w, 0, h, p.d - T, 1);
    p.leaf('up', [0.002, p.w - 0.002, 0, h], p.d, () => p.box(c, 0.002, p.w - 0.002, 0, h, p.d - T, p.d));
  },
  open: (p, m, h) => openShelves(p, bodyOf(m), 0, h, p.d),
};

/** Where a tall unit is divided, in line with the wall units when there is height enough */
const split = (h: number) => Math.min(1.45, PLINTH + (h - PLINTH) * 0.62);
/** Tall units by design, from the floor up. They have no worktop. */
export const KITCHEN_TALLS: Record<string, Constructor> = {
  larder(p, m, h) {
    const c = bodyOf(m);
    const [f0, y] = [p.d - T, split(h)];
    p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, p.d - 0.05);
    for (const [i, [a, b]] of [[PLINTH, y], [y, h]].entries()) {
      shelved(p, c, 0, p.w, a, b, f0, i);
      doors(p, c, 0.003, p.w - 0.003, a + (i ? 0.002 : 0), b - (i ? 0 : 0.002), f0, p.d, 'left', 0.004);
    }
  },
  /** Narrow, with baskets that come out with its front */
  'pull-out'(p, m, h) {
    p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, p.d - 0.05);
    pullOut(p, bodyOf(m), PLINTH, h, h, p.d - T, p.d, 0.38);
  },
  /** An oven and a microwave at eye level, between a drawer and a cupboard */
  ovens(p, m, h) {
    const c = bodyOf(m);
    const f0 = p.d - T;
    const [x0, x1] = [0.003, p.w - 0.003];
    p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, p.d - 0.05);
    const [oven, micro, over] = [0.62, 1.22, 1.62];
    hollow(p, c, 0, p.w, PLINTH, oven, 0, f0);
    const middle = (PLINTH + oven) / 2;
    p.box(M.graphite, G, p.w - G, middle - 0.016, middle + 0.016, f0 - 0.012, f0 - 0.002);
    for (const [a, b] of [[PLINTH, middle - 0.004], [middle + 0.004, oven - 0.003]]) drawer(p, c, x0, x1, a, b, f0, p.d, () => p.box(c, x0, x1, a, b, f0, p.d));
    // The microwave opens to the side and the oven, downwards
    for (const [a, b, move] of [[oven, micro, 'down'], [micro, over, 'left']] as const) {
      ovenCavity(p, c, 0, p.w, a, b, f0);
      const [y0, y1] = [a + 0.003, b - 0.003];
      const panel = move === 'down' ? y1 - 0.09 : y1;
      if (move === 'down') {
        p.box(M.black, x0, x1, panel + 0.002, y1, f0, p.d);
        for (const x of [0.2, 0.8]) p.cyl(M.steel, 0.018, 0.012, p.w * x, (panel + y1) / 2, p.d + 0.004, true);
      }
      p.leaf(move, [x0, x1, y0, panel], p.d, () => {
        p.box(M.steel, x0, x1, y0, panel, f0, p.d);
        p.box(M.black, x0 + 0.03, x1 - (move === 'down' ? 0.03 : 0.12), y0 + 0.03, panel - (move === 'down' ? 0.08 : 0.03), p.d, p.d + 0.002);
        if (move === 'down') p.box(M.steel, x0 + 0.04, x1 - 0.04, panel - 0.045, panel - 0.03, p.d, p.d + 0.018, 0.004);
        else p.box(M.steel, x1 - 0.07, x1 - 0.055, y0 + 0.06, panel - 0.06, p.d, p.d + 0.018, 0.004);
      });
    }
    shelved(p, c, 0, p.w, over, h, f0, 1);
    doors(p, c, x0, x1, over + 0.002, h, f0, p.d);
  },
  /** One tall door, with room for a broom and a bucket under a shelf */
  brooms(p, m, h) {
    const c = bodyOf(m);
    const f0 = p.d - T;
    p.box(M.plinthOf, 0, p.w, 0, PLINTH, 0, p.d - 0.05);
    const y = Math.max(1.5, h - 0.4);
    hollow(p, c, 0, p.w, PLINTH, y, 0, f0);
    shelved(p, c, 0, p.w, y, h, f0, 1, 0);
    const floor = PLINTH + G;
    p.kept(() => {
      const [x, z] = [p.w * 0.3, 0.1];
      bar(p, M.lightOak, [x, floor + 0.09, z], [x, floor + 1.3, z - 0.05], 0.012);
      p.box(JARS[3], x - Math.min(0.13, x - 0.03), x + 0.1, floor, floor + 0.1, z - 0.03, z + 0.03, 0.01);
      p.add(new THREE.CylinderGeometry(0.13, 0.1, 0.24, 28), JARS[1], p.w - 0.17, floor + 0.12, f0 - 0.19);
    });
    p.leaf('left', [0.003, p.w - 0.003, PLINTH, h], p.d, () => p.box(c, 0.003, p.w - 0.003, PLINTH, h, f0, p.d));
  },
};

/** Trolley on wheels: a top to work on, a drawer and two shelves */
export const kitchenTrolley: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.5);
  const top = topOf(m);
  const [leg, wheel] = [0.035, 0.06];
  p.box(top, 0, p.w, h - 0.035, h, 0, p.d, 0.005);
  for (const x of [0.03, p.w - 0.03 - leg]) for (const z of [0.02, p.d - 0.03 - leg]) {
    p.box(c, x, x + leg, wheel, h - 0.035, z, z + leg);
    p.cyl(M.black, wheel / 2, 0.022, x + leg / 2, wheel / 2, z + leg / 2).rotation.z = Math.PI / 2;
  }
  const [x0, x1, z0, z1] = [0.03 + leg, p.w - 0.03 - leg, 0.02, p.d - 0.03];
  const [y0, y1] = [h - 0.2, h - 0.04];
  for (const x of [x0, x1 - G]) p.box(c, x, x + G, y0, y1, z0, z1 - T);
  p.box(c, x0, x1, y0, y1, z0, z0 + G);
  drawer(p, c, x0 + 0.002, x1 - 0.002, y0, y1, z1 - T, z1, () => {
    p.box(c, x0 + 0.002, x1 - 0.002, y0, y1, z1 - T, z1);
    p.cyl(M.steel, 0.012, 0.024, p.w / 2, (y0 + y1) / 2, z1 + 0.01, true);
  }, z1 - T - z0 - 0.03);
  const low = 0.14;
  for (const [i, y] of [low, (low + y0) / 2].entries()) {
    p.box(c, 0.03, p.w - 0.03, y, y + G, z0, z1);
    crockery(onShow(p), 0.08, p.w - 0.08, y + G, z0 + 0.02, z1 - 0.02, (y0 - low) / 2 - G, i * 2);
  }
};
