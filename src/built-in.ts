import { heights, isOutlet, problems, withLoad } from './fitting';
import { axisOf, doOverlap, envelope, isStraight, openingRect, outlines } from './geometry';
import { carry, gapsOf, type Trial } from './move';
import { ceilingOver } from './roofs';
import type { Furniture, Home, Point } from './types';

/** Rules of what is made to measure for a gap: how many doors it has, and how it fills the place it is in. Without Three.js. */

export const isBuiltIn = (m: Pick<Furniture, 'type'>) => m.type === 'fitted-wardrobe';
/** Whether its doors slide: any design but the hinged one */
export const slides = (m: Furniture) => m.design !== 'hinged';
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

const mm = (n: number) => Math.round(n * 1000) / 1000;
/** How far from the wall its back can be for it to go against it */
const NEAR = 0.5;

/** The free height over a piece: that of the ceiling, its slope or the bulkhead that comes down there */
function freeHeight(m: Furniture, v: Home): number {
  const all = outlines(m);
  const over = v.bulkheads.filter((b) => all.some((c) => doOverlap(envelope(c), b.rect))).map((b) => b.elevation);
  return Math.floor(Math.min(ceilingOver(v, m.room, all), ...over) * 1000 + 1e-6) / 1000;
}

/** The piece as tall as the ceiling allows, or as it was if it does not fit any taller. On a terrace there is no ceiling. */
export function toCeiling(m: Furniture, all: Furniture[], v: Home): Furniture {
  const free = freeHeight(m, v);
  if (!Number.isFinite(free)) return m;
  const [least, most] = builtInLimits(m)[2];
  const a: Furniture = { ...m, size: [m.size[0], m.size[1], Math.min(Math.max(free, least), most)] };
  return problems(a, all, v).length ? m : a;
}

/** How far it can grow along the wall towards each side before a window or a door of the wall behind it */
function openingsBeside(m: Furniture, i: 0 | 1, v: Home): Record<1 | -1, number> {
  const r = { 1: Infinity, [-1]: Infinity } as Record<1 | -1, number>;
  const own = envelope(outlines(m)[0]);
  const [y0, y1] = heights(m);
  for (const wall of v.walls) {
    if (axisOf(wall) !== (i ? 'z' : 'x')) continue;
    for (const h of wall.openings ?? []) {
      if (h.lintel <= y0 || h.sill >= y1) continue;
      const q = openingRect(wall, h);
      // Only what is right behind it
      if (q[1 - i] > own[3 - i] + 0.05 || q[3 - i] < own[1 - i] - 0.05) continue;
      if (q[i] >= own[i + 2] - 0.01) r[1] = Math.min(r[1], Math.max(0, q[i] - own[i + 2]));
      if (q[i + 2] <= own[i] + 0.01) r[-1] = Math.min(r[-1], Math.max(0, own[i] - q[i + 2]));
    }
  }
  return r;
}

/**
 * Makes a piece as big as the gap it is in: its back against the wall, up to the ceiling and, on both sides, up to the wall,
 * the furniture or the window that is there. What it carries goes up with it.
 */
export function fillGap(m: Furniture, all: Furniture[], v: Home, name?: (id: string) => string): Trial {
  const had = problems(m, all, v, name);
  if (had.length || !isStraight(m.turn)) return { movedOnes: [], problems: had };
  const load = withLoad(m, all);
  const moving = new Set(load.map((q) => q.id));
  const others = all.filter((q) => !moving.has(q.id));
  const fits = (a: Furniture) => !problems(a, others, v).length;
  const quarter = ((Math.round(m.turn / 90) % 4) + 4) % 4;
  // Along the wall, and towards the front
  const i: 0 | 1 = quarter % 2 ? 1 : 0;
  const j = (1 - i) as 0 | 1;
  const front = quarter < 2 ? 1 : -1;
  const outlets = new Set(all.filter(isOutlet).map((q) => q.id));
  const shift = (a: Furniture, k: 0 | 1, n: number): Point => a.center.map((c, x) => (x === k ? mm(c + n) : c)) as Point;
  const gapTo = (a: Furniture, k: 0 | 1, normal: number) => Math.min(Infinity, ...gapsOf(a, k, all, moving, v).filter((c) => c.normal === normal && !(c.id && outlets.has(c.id))).map((c) => Math.max(0, c.gap)));

  let a = m;
  const behind = gapTo(a, j, front);
  if (behind <= NEAR) {
    const back = { ...a, center: shift(a, j, -front * behind) };
    if (fits(back)) a = back;
  }
  a = toCeiling(a, others, v);
  const most = builtInLimits(m)[0][1];
  const beside = openingsBeside(a, i, v);
  const reach = ([1, -1] as const).map((s) => ({ s, free: Math.min(gapTo(a, i, -s), beside[s]) }));
  // First the nearest side, in case there is not enough for both
  for (const { s, free } of reach.sort((p, q) => p.free - q.free)) {
    const from = a;
    const wider = (n: number): Furniture => ({ ...from, size: [mm(from.size[0] + n / 1000), from.size[1], from.size[2]], center: shift(from, i, (s * n) / 2000) });
    let [yes, no] = [0, Math.floor(Math.min(free, most - from.size[0]) * 1000 + 1e-6)];
    if (no <= 0) continue;
    if (fits(wider(no))) yes = no;
    // Something else is in the way, such as a door that has to open
    else while (no - yes > 1) {
      const n = (yes + no) >> 1;
      if (fits(wider(n))) yes = n;
      else no = n;
    }
    a = wider(yes);
  }
  const up = a.size[2] - m.size[2];
  // Its load only follows it to the wall and up: it does not slide along
  const depth = { ...m, center: shift(m, j, a.center[j] - m.center[j]) };
  const movedOnes = carry(m, depth, all).map((q) => (q.id === m.id ? a : moving.has(q.id) ? { ...q, y: mm((q.y ?? 0) + up) } : q));
  const after = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
  return { movedOnes, problems: [...new Set(movedOnes.flatMap((q) => problems(q, after, v, name)))] };
}
