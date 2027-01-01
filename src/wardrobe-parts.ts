import type { Furniture } from './types';

/** What a built-in wardrobe is made of: its doors, its frame and its bodies. Without Three.js nor other rules, so that any file can use it. */

export const isBuiltIn = (m: Pick<Furniture, 'type' | 'shape'>) => m.type === 'fitted-wardrobe' && !m.shape;
/** Whether its doors slide: any design but the hinged ones */
export const slides = (m: Furniture) => m.design !== 'hinged' && m.design !== 'panelled';
/** Width of the frame that closes the gap with the walls and the ceiling */
export const FRAME = 0.02;

type Limits = [number, number];
/** Width, depth and height, in metres. A design is not saved with a piece of 5 m or more. */
export const BUILT_IN_LIMITS: Record<'hinged' | 'sliding', [Limits, Limits, Limits]> = {
  hinged: [[0.4, 4.9], [0.35, 0.8], [1.8, 3.2]],
  // Two doors, and room behind them for the hangers
  sliding: [[1.1, 4.9], [0.45, 0.8], [1.8, 3.2]],
};
export const builtInLimits = (m: Furniture) => BUILT_IN_LIMITS[slides(m) ? 'sliding' : 'hinged'];

/** Narrowest, usual and widest door */
const DOOR = { hinged: [0.3, 0.5, 0.7], sliding: [0.5, 0.95, 1.35] };
/** Between how many doors its width can be shared */
export function doorLimits(m: Furniture): Limits {
  const inner = m.size[0] - 2 * FRAME;
  const [narrow, , wide] = DOOR[slides(m) ? 'sliding' : 'hinged'];
  const least = Math.max(slides(m) ? 2 : 1, Math.ceil(inner / wide - 1e-6));
  return [least, Math.max(least, Math.floor(inner / narrow + 1e-6))];
}
/** How many doors it has: the ones chosen, as long as they fit, or the usual ones for its width */
export function doorsOf(m: Furniture): number {
  const [least, most] = doorLimits(m);
  const usual = Math.round((m.size[0] - 2 * FRAME) / DOOR[slides(m) ? 'sliding' : 'hinged'][1]);
  return Math.min(Math.max((m.doors as number | undefined) ?? usual, least), most);
}

/** Height of its plinth */
export const PLINTH = 0.07;
/** From this height on, the hinged ones have cupboards on top. The doors below end at `LOW`, or lower if there is little left. */
const TALL = 2.35;
const LOW = 2.08;
/** Highest sliding door. What is left up to the ceiling is closed with a panel. */
const SLIDING = 2.7;
/** Thickness of a door, and what a sliding one covers of the next */
export const DOOR_THICKNESS = 0.02;
export const OVERLAP = 0.03;
/** Depth of each of the two tracks of the sliding ones */
export const TRACK = DOOR_THICKNESS + 0.006;
/** Where the hinged doors below end, and whether there are others on top. `cut` of the piece says it, if it is its own. */
export const cutOf = (h: number, m?: Furniture) => {
  const own = m?.cut as number | undefined;
  if (own !== undefined && own < h - FRAME - 0.2) return own;
  return h > TALL ? Math.min(LOW, h - FRAME - 0.36) : h - FRAME;
};
/** Where the sliding ones end: with `panel`, lower, and a fixed panel closes the rest */
export const slidingTop = (h: number, m?: Furniture) => Math.min(h - FRAME, SLIDING, (m?.panel as number | undefined) ?? Infinity);
/** What each sliding door moves on to cover the next one */
export const stepOf = (w: number, n: number) => (w - 2 * FRAME + (n - 1) * OVERLAP) / n - OVERLAP;
/** Its bodies, apart from the cupboards on top: one for each pair of hinged doors, or behind each sliding one. `front`: where they end. */
export function bodiesOf(m: Furniture): { x0: number; x1: number; y0: number; y1: number; front: number }[] {
  const [w, d, h] = m.size;
  const n = doorsOf(m);
  if (!slides(m)) {
    const a = (w - 2 * FRAME) / n;
    return Array.from({ length: Math.ceil(n / 2) }, (_, k) => ({ x0: FRAME + 2 * k * a, x1: FRAME + Math.min(2 * k + 2, n) * a, y0: PLINTH, y1: cutOf(h, m), front: d - DOOR_THICKNESS - 0.002 }));
  }
  // Divided where two doors meet
  const at = (i: number) => (i === 0 ? FRAME : i === n ? w - FRAME : FRAME + i * stepOf(w, n) + OVERLAP / 2);
  return Array.from({ length: n }, (_, i) => ({ x0: at(i), x1: at(i + 1), y0: PLINTH, y1: slidingTop(h, m), front: d - 2 * TRACK - 0.004 }));
}
