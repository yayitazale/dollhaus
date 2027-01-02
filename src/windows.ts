import { actionOf } from './doors';
import { heights, isOutlet } from './fitting';
import { isStairs } from './stairs';
import { fixedHeights } from './fixture-heights';
import { outlines, inside, fromRect, axisOf, outlinesOverlap, stretches, type Outline } from './geometry';
import type { Layout, LeafWay, Opening, Wall, Point, Home } from './types';

/** Width of the fixed frame around the leaves */
export const FRAME = 0.05;
/** With less turn than this, in degrees, a leaf is not considered to open */
export const MIN_TURN = 10;
/** How far the leaf stands out from the inner face of the wall */
export const HIGHLIGHT = 0.01;
const TURN = 90;

export interface Panel {
  u0: number;
  u1: number;
  /** Side on which it turns, or null if it does not turn */
  hinge: 'from' | 'to' | null;
  /** How it opens, or null for a fixed pane */
  way: 'turn' | 'slide' | 'top' | 'bottom' | 'sash' | null;
  /** It turns and it also tilts */
  tilts: boolean;
  /** Which way it slides */
  slides: 1 | -1 | 0;
}

export const LEAF_WAYS: LeafWay[] = ['from', 'to', 'tilt-from', 'tilt-to', 'slide-from', 'slide-to', 'top', 'bottom', 'sash', 'fixed'];
/** The leaves that slide with no fixed pane to go over */
export const stuckLeaves = (hinges: LeafWay[]): number[] => hinges.flatMap((b, i) => ((b === 'slide-from' && hinges[i - 1] !== 'fixed') || (b === 'slide-to' && hinges[i + 1] !== 'fixed') ? [i] : []));

export const isGlazed = (h: Opening) => h.type === 'window' || h.type === 'balcony-door';

/** On which side of the wall, along its short axis, the house is. Between two rooms, `opens` says so. */
export function innerSide(v: Home, m: Wall, h: Opening): 1 | -1 {
  if (h.opens) return h.opens;
  const [, , x1, z1] = m.rect;
  const middle = (h.from + h.to) / 2;
  const p: Point = axisOf(m) === 'x' ? [middle, z1 + 0.05] : [x1 + 0.05, middle];
  return v.rooms.some((e) => inside(p, e.polygon)) ? 1 : -1;
}

/** Leaves and fixed panes of a window or balcony door, along the wall */
export function panels(h: Opening): Panel[] {
  const n = h.leaves ?? 1;
  const paneRatios = h.paneRatios ?? Array.from({ length: n }, () => 1 / n);
  const width = h.to - h.from - 2 * FRAME;
  let u = h.from + FRAME;
  return paneRatios.map((r, i) => {
    const b = h.hinges?.[i] ?? 'fixed';
    const side = b.endsWith('from') ? 'from' : b.endsWith('to') ? 'to' : null;
    const slides = b.startsWith('slide') ? (side === 'to' ? 1 : -1) : 0;
    const way = b === 'fixed' ? null : slides ? 'slide' : side ? 'turn' : (b as 'top' | 'bottom' | 'sash');
    const p: Panel = { u0: u, u1: u + width * r, hinge: slides ? null : side, way, tilts: b.startsWith('tilt'), slides };
    u = p.u1;
    return p;
  });
}

/** Whether any part of it opens: not a window of fixed panes, nor a doorway with no door */
export const canOpen = (h: Opening) => (isGlazed(h) ? panels(h).some((p) => p.way) : h.type !== 'door' || actionOf(h) !== 'none');
export const canTilt = (h: Opening) => isGlazed(h) && panels(h).some((p) => p.tilts);

/** Height of the shutter box */
const DRAWER = 0.2;
/** Where the leaves start and end in height, and where the shutter box is */
export function leafHeights(h: Opening) {
  const headboard = h.lintel - (h.lintel > 2.2 && !h.slim ? DRAWER : 0);
  const base = h.sill + FRAME + (h.fixedBottom ? h.fixedBottom + 0.06 : 0);
  return { headboard, base, limit: headboard - FRAME };
}

/** Plan of a leaf turned `degrees` inwards */
function turnedLeaf(m: Wall, p: Panel, insideOf: 1 | -1, degrees: number): Outline {
  const [x0, z0, x1, z1] = m.rect;
  const alongX = axisOf(m) === 'x';
  const t = alongX ? (insideOf === 1 ? z1 : z0) : insideOf === 1 ? x1 : x0;
  const [u, s] = p.hinge === 'to' ? [p.u1, -1] : [p.u0, 1];
  const [cos, sine] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  // Length of the leaf and, across, its thickness outwards
  const at = (l: number, g: number): Point => {
    const [a, b] = [u + s * (l * cos + g * sine), t + insideOf * (HIGHLIGHT + l * sine - g * cos)];
    return alongX ? [a, b] : [b, a];
  };
  const l = p.u1 - p.u0;
  return [at(0.02, 0), at(l, 0), at(l, 0.06), at(0.02, 0.06)];
}

/** How many degrees each leaf opens before bumping into an item, a fixture or a wall; 0 on fixed panes. Those that do not turn always have room: 90. */
export function freeTurns(v: Home, d: Layout | null, withFixtures: boolean, m: Wall, h: Opening): number[] {
  const { base, limit } = leafHeights(h);
  const blocks = ([y0, y1]: readonly number[]) => y0 < limit - 0.01 && y1 > base + 0.01;
  const limits: Outline[] = [
    ...v.walls.filter((q) => q !== m).flatMap((q) => stretches(q, v.clearHeight)).filter((t) => blocks([t.y0, t.y1])).map((t) => fromRect(t.rect)),
    ...v.fixtures.filter((q) => (withFixtures || isStairs(q)) && !q.onCeiling && blocks(fixedHeights(q))).map((q) => fromRect(q.rect)),
    ...(d?.furniture ?? []).filter((q) => q.type !== 'blind' && q.type !== 'curtain' && q.type !== 'pergola' && q.type !== 'shower-curtain' && q.type !== 'splashback' && q.type !== 'inset-sink' && !isOutlet(q) && blocks(heights(q))).flatMap(outlines),
  ];
  const side = innerSide(v, m, h);
  return panels(h).map((p) => {
    if (!p.hinge) return p.way ? TURN : 0;
    let free = 0;
    for (let g = 5; g <= TURN; g += 5) {
      const leaf = turnedLeaf(m, p, side, g);
      if (limits.some((q) => outlinesOverlap(leaf, q))) break;
      free = g;
    }
    return free;
  });
}
