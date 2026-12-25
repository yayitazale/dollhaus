import type * as THREE from 'three';
import { doorsOf, FRAME, slides } from './built-in';
import { M, type Piece } from './fixtures';
import type { Constructor } from './furniture';
import { hollow, storage, wardrobeInside } from './inside';
import { mat } from './paint';

/** Built-in wardrobes: a frame that closes the gap with walls and ceiling, bodies with their inside, and as many doors as fit */

const PLINTH = 0.07;
/** Thickness of a door */
const T = 0.02;
/** From this height on, the hinged ones have cupboards on top. The doors below end at `LOW`, or lower if there is little left. */
const TALL = 2.35;
const LOW = 2.08;
/** Highest sliding door. What is left up to the ceiling is closed with a panel. */
const SLIDING = 2.7;
/** What a sliding door covers of the next one */
const OVERLAP = 0.03;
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

function hinged(p: Piece, c: THREE.Material, h: number, n: number) {
  frame(p, c, h);
  const top = h - FRAME;
  const cut = h > TALL ? Math.min(LOW, top - 0.36) : top;
  const a = (p.w - 2 * FRAME) / n;
  const back = p.d - T - 0.002;
  // One body for each pair of doors, and another for the one that is left
  for (let i = 0; i < n; i += 2) {
    const [x0, x1] = [FRAME + i * a, FRAME + Math.min(i + 2, n) * a];
    body(p, x0, x1, PLINTH, cut, back, i / 2, n > 1 && i === n - 1 ? 'shelves' : 'rail');
    if (cut < top) body(p, x0, x1, cut, top, back, i / 2, 'boxes');
  }
  for (const [y0, y1] of cut < top ? [[PLINTH, cut], [cut, top]] : [[PLINTH, top]])
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [FRAME + i * a + 0.0015, FRAME + (i + 1) * a - 0.0015];
      const [b0, b1] = [y0 + 0.002, y1 - 0.002];
      const left = i % 2 === 0;
      p.leaf(left ? 'left' : 'right', [x0, x1, b0, b1], p.d, () => {
        p.box(c, x0, x1, b0, b1, p.d - T, p.d, 0.002);
        const x = left ? x1 - 0.04 : x0 + 0.04;
        if (y0 === PLINTH) handle(p, x, 0.92, 1.22);
        else handle(p, x, b0 + 0.05, b0 + 0.17);
      });
    }
}

function sliding(p: Piece, c: THREE.Material, h: number, n: number, mirror: boolean) {
  const top = Math.min(h - FRAME, SLIDING);
  frame(p, c, h, h - top);
  const [x0, x1] = [FRAME, p.w - FRAME];
  // Two tracks, one behind the other
  const track = T + 0.006;
  const back = p.d - 2 * track - 0.004;
  p.box(EDGE, x0, x1, PLINTH, PLINTH + 0.008, back, p.d - 0.002);
  p.box(EDGE, x0, x1, top - 0.03, top, back, p.d - 0.002);
  const a = (x1 - x0 + (n - 1) * OVERLAP) / n;
  const step = a - OVERLAP;
  // A body behind each door, divided where two of them meet
  const at = (i: number) => (i === 0 ? x0 : i === n ? x1 : x0 + i * step + OVERLAP / 2);
  for (let i = 0; i < n; i++) body(p, at(i), at(i + 1), PLINTH, top, back, i, i % 3 === 2 ? 'shelves' : 'rail');
  for (let i = 0; i < n; i++) {
    const [b0, b1] = [x0 + i * step, x0 + i * step + a];
    const [y0, y1] = [PLINTH + 0.01, top - 0.012];
    const z = p.d - (i % 2 ? 0 : track);
    // Towards the next one, except the last
    const right = i % 2 === 0 && i < n - 1;
    p.leaf(right ? 'slide-right' : 'slide-left', [b0, b1, y0, y1], z, () => {
      const e = 0.022;
      for (const x of [b0, b1 - e]) p.box(EDGE, x, x + e, y0, y1, z - T, z);
      for (const y of [y0, y1 - e]) p.box(EDGE, b0 + e, b1 - e, y, y + e, z - T, z);
      p.box(mirror ? M.moon : c, b0 + e, b1 - e, y0 + e, y1 - e, z - T + 0.004, z - 0.003);
    }, step);
  }
}

export const fittedWardrobe: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.5);
  const n = doorsOf({ ...m, size: [p.w, p.d, h] });
  if (slides(m)) sliding(p, c, h, n, m.design === 'mirror');
  else hinged(p, c, h, n);
};
