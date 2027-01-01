import type { Furniture, Rect } from './types';

/** Basins of the kitchen and bathroom furniture: where they are drawn, and what they keep free on the top. Everything in the coordinates of the piece. */

/** From the wall to the middle of the tap */
export const TAP = 0.065;
/** The same for the tall tap of a basin that stands on the top */
export const VESSEL_TAP = 0.045;

/** Hole of a kitchen sink */
export function sinkHole(w: number, d: number): Rect {
  const half = Math.min(0.27, w / 2 - 0.06);
  return [w / 2 - half, 0.12, w / 2 + half, d - 0.08];
}
/** Hole of the basin of a ceramic top that goes from x0 to x1 */
export function basinHole(x0: number, x1: number, d: number): Rect {
  const [c, half] = [(x0 + x1) / 2, Math.min(0.5, x1 - x0 - 0.08) / 2];
  return [c - half, 0.13, c + half, d - 0.05];
}
/** Hole of a small vanity, which leaves room for its tap on one side */
export const smallHole = (w: number, d: number): Rect => [0.035, 0.035, w - 0.13, d - 0.035];
/** Middle and radius of a round basin that stands on the top */
export function vesselAt(w: number, d: number): { x: number; z: number; r: number } {
  const r = Math.min(0.2, w * 0.35, (d - 0.12) / 2);
  return { x: w / 2, z: d - 0.03 - r, r };
}

/** What each basin takes up on the top, with its tap, and how high it reaches over it. Empty if it has none. */
export function basinsOf(m: Furniture): { rects: Rect[]; tall: number } {
  const [w, d] = m.size;
  const withTap = ([x0, , x1, z1]: Rect, tap: number): Rect => [x0, tap - 0.022, x1, z1];
  const vessel = () => {
    const { x, z, r } = vesselAt(w, d);
    return { rects: [withTap([x - r, 0, x + r, z + r], VESSEL_TAP)], tall: 0.26 };
  };
  switch (`${m.type}:${m.design}`) {
    case 'kitchen-base:sink': return { rects: [withTap(sinkHole(w, d), TAP)], tall: 0.33 };
    case 'wall-vanity:drawers':
    case 'vanity:doors': return { rects: [withTap(basinHole(0, w, d), TAP)], tall: 0.14 };
    case 'wall-vanity:double': return { rects: [basinHole(0, w / 2, d), basinHole(w / 2, w, d)].map((q) => withTap(q, TAP)), tall: 0.14 };
    case 'wall-vanity:small': return { rects: [[0.035, 0.035, w - 0.035, d - 0.035]], tall: 0.12 };
    case 'wall-vanity:board':
    case 'vanity:open': return vessel();
    case 'wall-vanity:slab': return { rects: [[w / 2 - 0.22, 0.05, w / 2 + 0.22, d - 0.05]], tall: 0.16 };
    case 'wall-vanity:wall-tap': return { rects: [[Math.min(w * 0.6, w - 0.28) - 0.28, 0, Math.min(w * 0.6, w - 0.28) + 0.28, d - 0.06]], tall: 0.2 };
    case 'wall-basin:undefined': return { rects: [[0, 0, w, d]], tall: 0.1 };
    case 'inset-sink:undefined': return { rects: [[0, 0, w, d]], tall: 0.28 };
    default: return { rects: [], tall: 0 };
  }
}
