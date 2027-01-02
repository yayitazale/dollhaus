import { cellsOf, fromRect, area, tilesOf, trimTo, type Outline } from './geometry';
import type { Home, PitchedRoof, Point, Rect, Room, Side } from './types';

/** Under this height a room is hard to use: its area is given apart */
export const USEFUL_HEIGHT = 1.5;
/** From the ceiling under the slope to the tiles, measured straight up */
export const THICKNESS = 0.24;
/** How far a chimney pot sticks out of the top */
export const POT = 0.3;
const OVERHANG = 0.4;
/** A slope that breaks is steep at the bottom: with the usual eaves it would hang far down */
const BROKEN_OVERHANG = 0.1;
const PARAPET = 0.3;
const EPS = 1e-6;

/** A slope: its height is `y + x·dx + z·dz` */
export interface Slope {
  y: number;
  dx: number;
  dz: number;
}
export const on = (s: Slope, [x, z]: Point) => s.y + s.dx * x + s.dz * z;
const less = (a: Slope, b: Slope): Slope => ({ y: a.y - b.y, dx: a.dx - b.dx, dz: a.dz - b.dz });
const level = (y: number): Slope => ({ y, dx: 0, dz: 0 });

/** The highest its lower side gets */
export const crestOf = (r: PitchedRoof) => (r.shape === 'flat' ? r.eaves : r.ridge ?? r.eaves);
/** The wall around a flat roof, over its top */
export const parapetOf = (r: PitchedRoof) => (r.shape === 'flat' ? r.parapet ?? PARAPET : 0);

/** Where the ridge of a gable or hip roof is, across it */
const ridgeOf = ({ rect: [x0, z0, x1, z1], along, ridgeAt }: PitchedRoof) => ridgeAt ?? (along === 'z' ? (x0 + x1) / 2 : (z0 + z1) / 2);

/** The slopes of a roof. It is as high as the lowest of them. */
export function slopes(r: PitchedRoof): Slope[] {
  // A flat top is the same slope from every side: counted once
  const same = (a: Slope, b: Slope) => Math.abs(a.y - b.y) < EPS && Math.abs(a.dx - b.dx) < EPS && Math.abs(a.dz - b.dz) < EPS;
  return sidesOf(r).filter((s, i, all) => all.findIndex((q) => same(q, s)) === i);
}
/** Those of each of its sides */
function sidesOf(r: PitchedRoof): Slope[] {
  const [x0, z0, x1, z1] = r.rect;
  if (r.shape === 'flat') return [level(r.eaves)];
  const rise = crestOf(r) - r.eaves;
  /** The slope that rises `k` per metre towards the inside, and is `y` high at `inset` from the wall of a side */
  const from = (side: Side, k: number, y = r.eaves, inset = 0): Slope => {
    if (side === 'N') return { y: y - k * (z0 + inset), dx: 0, dz: k };
    if (side === 'S') return { y: y + k * (z1 - inset), dx: 0, dz: -k };
    if (side === 'W') return { y: y - k * (x0 + inset), dx: k, dz: 0 };
    return { y: y + k * (x1 - inset), dx: -k, dz: 0 };
  };
  /** What rises from the wall of a side to the highest line, `run` metres away: one slope, or two if it breaks */
  const up = (side: Side, run: number): Slope[] => {
    const q = r.break;
    if (!q) return [from(side, rise / run)];
    return [from(side, (q.height - r.eaves) / q.inset), from(side, (crestOf(r) - q.height) / (run - q.inset), q.height, q.inset)];
  };
  if (r.shape === 'shed') {
    const low = ({ N: 'S', S: 'N', E: 'W', W: 'E' } as const)[r.high ?? 'N'];
    return up(low, low === 'N' || low === 'S' ? z1 - z0 : x1 - x0);
  }
  const middle = ridgeOf(r);
  const [a, b, c, d] = r.along === 'z' ? [middle - x0, x1 - middle, 'W', 'E'] as const : [middle - z0, z1 - middle, 'N', 'S'] as const;
  const sides = [...up(c, a), ...up(d, b)];
  if (r.shape === 'gable') return sides;
  // The ends of a hip roof slope as much as its sides
  const run = Math.min(a, b);
  return [...sides, ...(r.along === 'z' ? [...up('N', run), ...up('S', run)] : [...up('W', run), ...up('E', run)])];
}
/** Whether a slope that breaks is steeper below than above, on all its sides: otherwise it would not be a roof */
export function breaksWell(r: PitchedRoof): boolean {
  const q = r.break;
  if (!q) return true;
  const [x0, z0, x1, z1] = r.rect;
  const middle = ridgeOf(r);
  const across = r.shape === 'shed' ? [r.high === 'E' || r.high === 'W' ? x1 - x0 : z1 - z0] : r.along === 'z' ? [middle - x0, x1 - middle] : [middle - z0, z1 - middle];
  return q.inset > 0 && q.height <= crestOf(r) && across.every((run) => q.inset < run && (q.height - r.eaves) * run > (crestOf(r) - r.eaves) * q.inset + EPS);
}

const cache = new WeakMap<PitchedRoof, Slope[]>();
const slopesOf = (r: PitchedRoof) => {
  if (!cache.has(r)) cache.set(r, slopes(r));
  return cache.get(r)!;
};
export const roofsOf = (v: Home) => v.pitchedRoofs ?? [];
const within = ([x, z]: Point, [x0, z0, x1, z1]: Rect, slack = 0.001) => x >= x0 - slack && x <= x1 + slack && z >= z0 - slack && z <= z1 + slack;

/** Height of the sloping roof over a point, from below, or Infinity where there is none */
export function roofAt(v: Home, p: Point): number {
  let y = -Infinity;
  for (const r of roofsOf(v)) if (within(p, r.rect)) y = Math.max(y, Math.min(...slopesOf(r).map((s) => on(s, p))));
  return y === -Infinity ? Infinity : y;
}
/** Free height in a room at a point: that of its ceiling or, if it is lower, the slope */
export const ceilingAt = (v: Home, room: string | undefined, p: Point) => Math.min(v.rooms.find((e) => e.id === room)?.ceiling ?? Infinity, roofAt(v, p));
/** Free height over a whole outline */
export const ceilingOver = (v: Home, room: string | undefined, all: Outline[]) => Math.min(...all.flat().map((p) => ceilingAt(v, room, p)));
/** The highest point of the walls and roofs of a floor */
export const topOf = (v: Home) => Math.max(v.clearHeight, ...roofsOf(v).map((r) => crestOf(r) + THICKNESS + parapetOf(r)), ...(v.chimneys ?? []).map((c) => c.top + POT));

/** The part of a convex outline where a slope is above 0 */
function keep(p: Outline, s: Slope): Outline {
  const r: Outline = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const [da, db] = [on(s, a), on(s, b)];
    if (da >= -EPS) r.push(a);
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) r.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)]);
  });
  return r.length > 2 && area(r) > 1e-5 ? r : [];
}
/** Takes out of an outline what is above 0 in all the slopes. What is left, in convex parts. */
function without(p: Outline, all: Slope[]): Outline[] {
  const r: Outline[] = [];
  for (const s of all) {
    if (!p.length) break;
    const out = keep(p, { y: -s.y, dx: -s.dx, dz: -s.dz });
    if (out.length) r.push(out);
    p = keep(p, s);
  }
  return r;
}
const edgesOf = ([x0, z0, x1, z1]: Rect): Slope[] => [{ y: -x0, dx: 1, dz: 0 }, { y: x1, dx: -1, dz: 0 }, { y: -z0, dx: 0, dz: 1 }, { y: z1, dx: 0, dz: -1 }];
export const outOf = (p: Outline, gaps: Rect[]) => gaps.reduce((all, g) => all.flatMap((q) => without(q, edgesOf(g))), [p]);

export interface Piece {
  outline: Outline;
  slope: Slope;
}
/** Splits an outline where the roof changes slope or goes over `top`, which is the height everywhere else */
export function pieces(v: Home, p: Outline, top: number): Piece[] {
  const all = roofsOf(v);
  const r: Piece[] = [];
  for (const roof of all) {
    const own = edgesOf(roof.rect).reduce(keep, p);
    if (own.length) for (const { outline, slope } of facesOf(all, roof, own, (q) => q.rect)) {
      const [low, high] = [keep(outline, less(level(top), slope)), keep(outline, less(slope, level(top)))];
      if (low.length) r.push({ outline: low, slope });
      if (high.length) r.push({ outline: high, slope: level(top) });
    }
  }
  for (const outline of outOf(p, all.map((q) => q.rect))) r.push({ outline, slope: level(top) });
  return r;
}
/** The slopes of a roof inside an outline, without what goes under another roof */
function facesOf(all: PitchedRoof[], roof: PitchedRoof, p: Outline, reach: (r: PitchedRoof) => Rect): Piece[] {
  const own = slopesOf(roof);
  return own.flatMap((slope) => {
    const face = own.reduce((q, s) => (s === slope || !q.length ? q : keep(q, less(s, slope))), p);
    if (!face.length) return [];
    return all.reduce((parts, s) => (s === roof ? parts : parts.flatMap((q) => without(q, [...edgesOf(reach(s)), ...slopesOf(s).map((k) => less(k, slope))]))), [face]).map((outline) => ({ outline, slope }));
  });
}
/** How far a roof reaches, with its eaves */
export function reachOf(r: PitchedRoof): Rect {
  const usual = r.shape === 'flat' ? 0 : r.break ? BROKEN_OVERHANG : OVERHANG;
  const { rect: [x0, z0, x1, z1], overhang = usual } = r;
  const o = (s: Side) => (typeof overhang === 'number' ? overhang : overhang[s] ?? usual);
  return [x0 - o('W'), z0 - o('N'), x1 + o('E'), z1 + o('S')];
}
/** What is seen of a roof from outside, with holes for its windows */
export const shellOf = (v: Home, r: PitchedRoof): Piece[] =>
  facesOf(roofsOf(v), r, fromRect(reachOf(r)), reachOf).flatMap(({ outline, slope }) => outOf(outline, skylightsOf(v).map((q) => q.rect)).map((o) => ({ outline: o, slope })));

/** Height of the top of a wall along a line of the plan, in stretches: from the first end to the second */
export function profile(v: Home, axis: 'x' | 'z', pos: number, u0: number, u1: number, top: number, only?: PitchedRoof): [number, number, number, number][] {
  const all = only ? [only] : roofsOf(v);
  const at = (u: number): Point => (axis === 'x' ? [u, pos] : [pos, u]);
  const height = (u: number) => Math.min(top, only ? Math.min(...slopesOf(only).map((s) => on(s, at(u)))) : roofAt(v, at(u)));
  if (!all.length) return [[u0, u1, top, top]];
  const lines = [...(Number.isFinite(top) ? [level(top)] : []), ...all.flatMap(slopesOf)];
  const cuts = [u0, u1, ...all.flatMap(({ rect }) => (axis === 'x' ? [rect[0], rect[2]] : [rect[1], rect[3]]))];
  lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => {
    const d = less(a, b);
    const k = axis === 'x' ? d.dx : d.dz;
    if (Math.abs(k) > EPS) cuts.push(-on(d, at(0)) / k);
  }));
  const marks = cuts.filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b).filter((u, i, l) => !i || u - l[i - 1] > 1e-4);
  // A little inside each stretch, so that where two roofs meet each side takes its own
  return marks.slice(1).map((b, i) => [marks[i], b, height(marks[i] + 2e-5), height(b - 2e-5)]);
}

/** Part of the plan under the roof that is lower than `height`, as rectangles */
export function lowParts(v: Home, height: number): Rect[] {
  const high = roofsOf(v).flatMap((r): Rect[] => {
    const q = [...r.rect] as Rect;
    for (const { y, dx, dz } of slopesOf(r)) {
      const k = dx || dz;
      if (!k) {
        if (y < height) return [];
        continue;
      }
      const u = (height - y) / k;
      const i = dx ? 0 : 1;
      if (k > 0) q[i] = Math.max(q[i], u);
      else q[i + 2] = Math.min(q[i + 2], u);
    }
    return q[2] - q[0] > EPS && q[3] - q[1] > EPS ? [q] : [];
  });
  const r: Rect[] = [];
  roofsOf(v).forEach(({ rect }) => r.push(...cellsOf(fromRect(rect), [...high, ...r])));
  return r.filter((q) => q[2] - q[0] > 0.001 && q[3] - q[1] > 0.001);
}
/** The same, only inside the rooms */
export function lowRooms(v: Home, height: number): Outline[] {
  const low = lowParts(v, height);
  return v.rooms.flatMap((e) => tilesOf(e.polygon, [])).flatMap((c) => low.map((q) => trimTo(c, q))).filter((p) => p.length > 2 && area(p) > 0.001);
}
/** Lowest and highest a sloping ceiling gets in a room, or null if none is over it */
export function ceilingSpan(v: Home, { id, polygon, ceiling }: Room): [number, number] | null {
  if (!roofsOf(v).length) return null;
  const heights = tilesOf(polygon, []).flatMap((c) => pieces(v, c, ceiling)).flatMap(({ outline, slope }) => outline.map((p) => on(slope, p)));
  const span: [number, number] = [Math.min(...heights), Math.max(...heights)];
  if (!heights.length) throw new Error(`“${id}” has no floor`);
  return span[1] - span[0] < 0.01 ? null : span;
}
/** Area of a room where a person fits standing or nearly so; the whole of it if it has no slopes */
export function usefulArea(v: Home, id: string): number | null {
  const e = v.rooms.find((q) => q.id === id);
  const low = e && roofsOf(v).length ? lowParts(v, USEFUL_HEIGHT) : [];
  if (!e || !low.length) return null;
  const total = area(e.polygon);
  const high = tilesOf(e.polygon, low).reduce((t, c) => t + area(c), 0);
  return total - high < 0.05 ? null : (high / total) * e.surface;
}

/** The windows in the roofs of a floor, each with the slope it is on */
export const skylightsOf = (v: Home) => roofsOf(v).flatMap((r) => (r.skylights ?? []).map((s) => {
  const middle: Point = [(s.rect[0] + s.rect[2]) / 2, (s.rect[1] + s.rect[3]) / 2];
  return { ...s, roof: r, middle, slope: slopesOf(r).reduce((a, b) => (on(b, middle) < on(a, middle) ? b : a)) };
}));
