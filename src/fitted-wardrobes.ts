import type * as THREE from 'three';
import { bodiesOf, cutOf, DOOR_THICKNESS, doorsOf, FRAME, OVERLAP, PLINTH, slides, slidingTop, stepOf, TRACK } from './wardrobe-parts';
import { M, type Piece } from './fixtures';
import type { Constructor } from './furniture';
import { hollow, storage, wardrobeInside } from './inside';
import { mat } from './paint';
import type { Furniture } from './types';

/** Built-in wardrobes: a frame that closes the gap with walls and ceiling, bodies with their inside, and as many doors as fit */

const T = DOOR_THICKNESS;
const LINING = mat('#e4dccd', 0.7);
const EDGE = mat('#b9bcbe', 0.35, 0.6);

/** Frame around the doors, which reaches the front, and the plinth */
function frame(p: Piece, c: THREE.Material, h: number, top = FRAME) {
  for (const x of [0, p.w - FRAME]) p.box(c, x, x + FRAME, 0, h, 0, p.d);
  p.box(c, FRAME, p.w - FRAME, h - top, h, 0, p.d);
  p.box(c, FRAME, p.w - FRAME, 0, PLINTH, 0, p.d - 0.03);
}

/** Long handle on a door that ends at the front, on the side away from its hinge */
function handle(p: Piece, x: number, y0: number, y1: number) {
  p.box(M.black, x - 0.006, x + 0.006, y0, y1, p.d + 0.012, p.d + 0.022, 0.003);
  for (const y of [y0 + 0.02, y1 - 0.02]) p.box(M.black, x - 0.004, x + 0.004, y - 0.004, y + 0.004, p.d, p.d + 0.014);
}

/** One body, open at the front, with its inside: a rail or shelves or, in the cupboards on top, boxes */
function body(p: Piece, x0: number, x1: number, y0: number, y1: number, z1: number, seed: number, what: 'rail' | 'shelves' | 'boxes') {
  const g = 0.018;
  hollow(p, LINING, x0, x1, y0, y1, 0, z1, g);
  const inner = [x0 + g, x1 - g, y0 + g, y1 - g, z1 - 0.01] as const;
  if (what === 'boxes') storage(p, ...inner, seed);
  else wardrobeInside(p, LINING, ...inner, seed, what === 'rail');
}

/** Moulding that follows the edge of a door, and its upright steel handle */
function moulding(p: Piece, x0: number, x1: number, y0: number, y1: number) {
  for (const [a, b, c, d] of [[x0 + 0.06, x1 - 0.06, y0 + 0.07, y0 + 0.085], [x0 + 0.06, x1 - 0.06, y1 - 0.085, y1 - 0.07], [x0 + 0.06, x0 + 0.075, y0 + 0.07, y1 - 0.07], [x1 - 0.075, x1 - 0.06, y0 + 0.07, y1 - 0.07]]) p.box(M.plinthOf, a, b, c, d, p.d, p.d + 0.004);
}

function hinged(p: Piece, c: THREE.Material, h: number, n: number, m: Furniture) {
  frame(p, c, h);
  const top = h - FRAME;
  const cut = cutOf(h, m);
  const panelled = m.design === 'panelled';
  const a = (p.w - 2 * FRAME) / n;
  // One body for each pair of doors, and another for the one that is left
  for (const [k, { x0, x1, y0, y1, front }] of bodiesOf(m).entries()) {
    body(p, x0, x1, y0, y1, front, k, n > 1 && 2 * k === n - 1 ? 'shelves' : 'rail');
    if (cut < top) body(p, x0, x1, cut, top, front, k, 'boxes');
  }
  for (const [y0, y1] of cut < top ? [[PLINTH, cut], [cut, top]] : [[PLINTH, top]])
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [FRAME + i * a + 0.0015, FRAME + (i + 1) * a - 0.0015];
      const [b0, b1] = [y0 + 0.002, y1 - 0.002];
      const left = i % 2 === 0;
      p.leaf(left ? 'left' : 'right', [x0, x1, b0, b1], p.d, () => {
        p.box(c, x0, x1, b0, b1, p.d - T, p.d, 0.002);
        const x = left ? x1 - 0.04 : x0 + 0.04;
        if (panelled) {
          moulding(p, x0, x1, b0, b1);
          const y = y0 === PLINTH ? 1.05 : b0 + 0.12;
          p.box(M.steel, x - 0.007, x + 0.007, y - 0.06, y + 0.06, p.d, p.d + 0.022);
        } else if (y0 === PLINTH) handle(p, x, 0.92, 1.22);
        else handle(p, x, b0 + 0.05, b0 + 0.17);
      });
    }
}

function sliding(p: Piece, c: THREE.Material, h: number, n: number, m: Furniture) {
  const top = slidingTop(h, m);
  frame(p, c, h, h - top);
  const [x0, x1] = [FRAME, p.w - FRAME];
  // Two tracks, one behind the other
  const back = p.d - 2 * TRACK - 0.004;
  p.box(EDGE, x0, x1, PLINTH, PLINTH + 0.008, back, p.d - 0.002);
  p.box(EDGE, x0, x1, top - 0.03, top, back, p.d - 0.002);
  const step = stepOf(p.w, n);
  const a = step + OVERLAP;
  for (const [i, b] of bodiesOf(m).entries()) body(p, b.x0, b.x1, b.y0, b.y1, b.front, i, i % 3 === 2 ? 'shelves' : 'rail');
  for (let i = 0; i < n; i++) {
    const [b0, b1] = [x0 + i * step, x0 + i * step + a];
    const [y0, y1] = [PLINTH + 0.01, top - 0.012];
    const z = p.d - (i % 2 ? 0 : TRACK);
    // Towards the next one, except the last
    const right = i % 2 === 0 && i < n - 1;
    p.leaf(right ? 'slide-right' : 'slide-left', [b0, b1, y0, y1], z, () => {
      const e = 0.022;
      for (const x of [b0, b1 - e]) p.box(EDGE, x, x + e, y0, y1, z - T, z);
      for (const y of [y0, y1 - e]) p.box(EDGE, b0 + e, b1 - e, y, y + e, z - T, z);
      p.box(m.design === 'mirror' ? M.moon : c, b0 + e, b1 - e, y0 + e, y1 - e, z - T + 0.004, z - 0.003);
    }, step);
  }
}

export const fittedWardrobe: Constructor = (p, m, h) => {
  // Without a colour of its own, that of the fronts of its room
  const c = m.color ? mat(m.color, 0.5) : p.front(M.white);
  const drawn = { ...m, size: [p.w, p.d, h] as Furniture['size'] };
  (slides(m) ? sliding : hinged)(p, c, h, doorsOf(drawn), drawn);
};
