import { arcCrossings, arcPoint, asCurved, bow, chordOf, inWall, middleOf, SHALLOW } from './curves';
import { axisOf } from './geometry';
import { newIn, type Limit } from './walls';
import type { Home, Point, Rect, Wall } from './types';

/**
 * Walls as they are drawn on the plan: from one point to another, held by the walls and the lines that are near. Nothing here draws: it says where
 * each thing would be, and `walls.ts` whether it can be.
 */

/** How thick a new wall is, in metres */
export const NEW_WALL = 0.1;
/** That of the outer walls of a home that is being drawn */
export const OUTER_WALL = 0.3;
const EPS = 0.003;
const mm = (n: number) => Math.round(n * 1000) / 1000;
const cm = (n: number) => Math.round(n * 100) / 100;
type Axis = 0 | 1;
const point = (k: Axis, u: number, o: number): Point => (k === 0 ? [u, o] : [o, u]);
const alongOf = (m: Wall): Axis => (axisOf(m) === 'x' ? 0 : 1);

/** How it is drawn: how thick, how near something has to be to hold it, in metres, and whether nothing but the walls does */
export interface Hold {
  thickness: number;
  slack: number;
  loose?: boolean;
}
/** A line that something has been put in line with */
export type Guide = [Point, Point];
export interface Tip {
  p: Point;
  /** The wall it is on */
  wall?: string;
  guides: Guide[];
}

/** The nearest line of another wall that a wall with its middle at `n` could be flush with. `k`: 0 for a place along x, 1 along z. */
function inLine(v: Home, k: Axis, n: number, half: number, reach: number): { at: number; face: number; wall: Wall } | null {
  // From afar a few pixels are a lot of wall
  const slack = Math.min(reach, 0.15);
  let best: { at: number; face: number; wall: Wall } | null = null;
  for (const m of v.walls) if (!m.arc) for (const face of [m.rect[k], m.rect[k + 2]]) for (const at of half ? [face - half, face + half] : [face]) {
    const d = Math.abs(at - n);
    if (d <= slack && (!best || d < Math.abs(best.at - n) - 1e-6)) best = { at: mm(at), face, wall: m };
  }
  return best;
}
/** A line from the wall that something is in line with, to it */
function guideTo(k: Axis, line: { face: number; wall: Wall }, p: Point): Guide {
  const { rect } = line.wall;
  const o = (1 - k) as Axis;
  const from = Math.abs(rect[o] - p[o]) < Math.abs(rect[o + 2] - p[o]) ? rect[o] : rect[o + 2];
  return [point(k, line.face, from), point(k, line.face, p[o])];
}

/** How far a point is from a wall. Nothing if it is inside. */
export function farFrom(m: Wall, p: Point): number {
  if (m.arc) {
    if (inWall(p, m)) return 0;
    const { arc: a } = m;
    const r = Math.hypot(p[0] - a.center[0], p[1] - a.center[1]);
    const g = (Math.atan2(p[0] - a.center[0], p[1] - a.center[1]) * 180) / Math.PI;
    const on = [0, 1, 2, -1].some((n) => g + 360 * n >= a.from && g + 360 * n <= a.to);
    if (on) return Math.max(0, a.inner - r, r - a.outer);
    return Math.min(...[a.from, a.to].map((e) => { const q = arcPoint(a, middleOf(a), e); return Math.hypot(p[0] - q[0], p[1] - q[1]); }));
  }
  return Math.hypot(Math.max(0, m.rect[0] - p[0], p[0] - m.rect[2]), Math.max(0, m.rect[1] - p[1], p[1] - m.rect[3]));
}
/** The wall at a point, or the nearest one */
export const wallNear = (v: Home, p: Point, slack: number): Wall | null =>
  v.walls.map((m) => ({ m, d: farFrom(m, p) })).filter((x) => x.d <= slack).sort((a, b) => a.d - b.d)[0]?.m ?? null;

/** Where a point of the plan is once what is near holds it: in the middle of a wall, in line with others or on a whole centimetre */
export function tipAt(v: Home, p: Point, { thickness, slack, loose }: Hold): Tip {
  const wall = wallNear(v, p, slack);
  if (wall?.arc) {
    const g = (Math.atan2(p[0] - wall.arc.center[0], p[1] - wall.arc.center[1]) * 180) / Math.PI;
    return { p: arcPoint(wall.arc, middleOf(wall.arc), g).map(mm) as Point, wall: wall.id, guides: [] };
  }
  const q: Point = [...p];
  const lines: { k: Axis; line: NonNullable<ReturnType<typeof inLine>> }[] = [];
  for (const k of [0, 1] as const) {
    if (wall && k !== alongOf(wall)) {
      q[k] = mm((wall.rect[k] + wall.rect[k + 2]) / 2);
      continue;
    }
    const line = loose ? null : inLine(v, k, p[k], thickness / 2, slack);
    q[k] = line ? line.at : cm(p[k]);
    if (wall) q[k] = mm(Math.max(wall.rect[k], Math.min(wall.rect[k + 2], q[k])));
    if (line && line.wall !== wall) lines.push({ k, line });
  }
  return { p: q, ...(wall && { wall: wall.id }), guides: lines.map(({ k, line }) => guideTo(k, line, q)) };
}

export interface Stretch {
  rect: Rect;
  length: number;
  guides: Guide[];
  /** Whether it ends at another wall */
  met: boolean;
  /** Where the next one would start */
  next: Point;
}
/** Points across the end of a wall */
const edge = (k: Axis, u: number, low: number, high: number) => [low + 0.002, (low + high) / 2, high - 0.002].map((o) => point(k, u, o));
/** Whether a wall is in the way of a strip that goes along `k` */
const inStrip = (m: Wall, k: Axis, low: number, high: number) => m.rect[1 - k] < high - EPS && m.rect[3 - k] > low + EPS;
/** How far a strip that starts at `from` goes until it meets a wall. Into a curve it goes until no gap is left. */
function until(v: Home, k: Axis, from: number, way: 1 | -1, low: number, high: number, but?: Wall): number {
  let best = Infinity * way;
  const sooner = (u: number) => { if ((u - best) * way < 0) best = u; };
  for (const m of v.walls) {
    if (m === but || !inStrip(m, k, low, high)) continue;
    const near = way > 0 ? m.rect[k] : m.rect[k + 2];
    const far = way > 0 ? m.rect[k + 2] : m.rect[k];
    if (!m.arc) {
      if ((near - from) * way > -EPS) sooner(near);
      continue;
    }
    for (let u = Math.max(from * way, near * way) * way; (far - u) * way > 0; u += 0.002 * way) if (edge(k, u, low, high).every((p) => inWall(p, m, 0.0005))) {
      if ((u - from) * way > 0.02) sooner(mm(u));
      break;
    }
  }
  return best;
}
/** The straight wall from a point towards another one, along x or z, whichever it is nearer to. `length`: the one that has been written. */
export function straight(v: Home, start: Point, to: Point, hold: Hold, length?: number): Stretch | null {
  const k: Axis = Math.abs(to[0] - start[0]) >= Math.abs(to[1] - start[1]) ? 0 : 1;
  const o = (1 - k) as Axis;
  const way = to[k] >= start[k] ? 1 : -1;
  const [low, high] = [mm(start[o] - hold.thickness / 2), mm(start[o] + hold.thickness / 2)];
  // It starts at the face of the wall it comes out of
  let from = start[k];
  for (let i = 0; i < 12; i++) {
    const own = v.walls.find((m) => {
      if (!inStrip(m, k, low, high)) return false;
      if (m.arc) return edge(k, from + 0.002 * way, low, high).every((p) => inWall(p, m, 0.0005));
      return m.rect[k] < from + EPS && m.rect[k + 2] > from - EPS && Math.abs((way > 0 ? m.rect[k + 2] : m.rect[k]) - from) > 1e-6;
    });
    if (!own) break;
    if (!own.arc) from = way > 0 ? own.rect[k + 2] : own.rect[k];
    else while (edge(k, from + 0.002 * way, low, high).every((p) => inWall(p, own, 0.0005))) from = mm(from + 0.002 * way);
  }
  const end = endOf(v, k, from, way, low, high, length === undefined ? to[k] : from + way * length, { ...hold, loose: hold.loose || length !== undefined });
  if ((end.u - from) * way < EPS) return null;
  const rect = (k === 0 ? [Math.min(from, end.u), low, Math.max(from, end.u), high] : [low, Math.min(from, end.u), high, Math.max(from, end.u)]).map(mm) as Rect;
  return { rect, length: mm(Math.abs(end.u - from)), guides: end.guides, met: end.met, next: point(k, end.met ? end.u : mm(end.u - (way * hold.thickness) / 2), start[o]) };
}
/** Where a wall that goes along `k` ends, if it is asked to get to `u` */
function endOf(v: Home, k: Axis, from: number, way: 1 | -1, low: number, high: number, u: number, { slack, loose }: Hold, but?: Wall): { u: number; met: boolean; guides: Guide[] } {
  const most = until(v, k, from, way, low, high, but);
  if ((u - most) * way > -(loose ? EPS : slack)) return { u: most, met: true, guides: [] };
  const line = loose ? null : inLine(v, k, u, 0, slack);
  if (line && line.wall !== but && (line.at - from) * way > EPS) return { u: line.at, met: false, guides: [guideTo(k, line, point(k, line.at, (low + high) / 2))] };
  return { u: loose ? mm(u) : mm(from + cm(Math.abs(u - from)) * way), met: false, guides: [] };
}
/** A straight wall with one of its ends somewhere else. `end`: 0 for the first one, 1 for the last one. */
export function lengthened(v: Home, m: Wall, end: 0 | 1, to: Point, hold: Hold): { rect: Rect; guides: Guide[] } {
  const k = alongOf(m);
  const way = end ? 1 : -1;
  const from = end ? m.rect[k] : m.rect[k + 2];
  const r = endOf(v, k, from, way, m.rect[1 - k], m.rect[3 - k], way * Math.max(way * to[k], way * from + 0.1), hold, m);
  const rect = [...m.rect] as Rect;
  rect[end ? k + 2 : k] = r.u;
  return { rect, guides: r.guides };
}

// --- Limits with no wall ---

/** The home with its limits as if they were walls with no thickness, which is what holds and stops another limit */
export const withLines = (v: Home, limits: Limit[], but?: Limit): Home => ({ ...v, walls: [...v.walls, ...limits.filter((l) => l !== but).map((l, i): Wall => ({ id: `limit ${i}`, type: 'partition', rect: l.line }))] });
/** A limit moved across, so that it is at `c`. Its ends go on up to what they were at, and the limits that ended at it go with it. Null where there is no room for it. */
export function limitAt(v: Home, limits: Limit[], l: Limit, c: number): { limit: Limit; line: Rect }[] | null {
  const k: Axis = l.line[2] > l.line[0] ? 0 : 1;
  const o = (1 - k) as Axis;
  const was = l.line[o];
  const ends = (q: Limit) => q !== l && Math.abs(q.line[k] - q.line[k + 2]) < EPS && q.line[k] > l.line[k] - EPS && q.line[k] < l.line[k + 2] + EPS;
  const carried = limits.filter((q) => ends(q) && (Math.abs(q.line[o] - was) < EPS || Math.abs(q.line[o + 2] - was) < EPS));
  const around = { ...withLines(v, limits.filter((q) => q !== l && !carried.includes(q))) };
  const middle = (l.line[k] + l.line[k + 2]) / 2;
  if (v.walls.some((m) => farFrom(m, point(k, middle, c)) === 0)) return null;
  const line = [...l.line] as Rect;
  line[o] = line[o + 2] = mm(c);
  for (const [i, way] of [[k, -1], [k + 2, 1]] as const) {
    const held = withLines(v, limits, l).walls.some((m) => farFrom(m, point(k, l.line[i], was)) < 0.006) && !carried.some((q) => Math.abs(q.line[k] - l.line[i]) < EPS);
    const most = until(around, k, middle, way, c, c);
    if (held && Number.isFinite(most)) line[i] = mm(most);
    else if ((line[i] - most) * way > 0) line[i] = mm(most);
  }
  const moved = carried.map((q) => {
    const r = [...q.line] as Rect;
    r[Math.abs(r[o] - was) < EPS ? o : o + 2] = mm(c);
    return { limit: q, line: (r[o] > r[o + 2] ? [r[2], r[3], r[0], r[1]] : r) as Rect };
  });
  return line[k + 2] - line[k] < 0.1 || moved.some((q) => Math.abs(q.line[o + 2] - q.line[o]) < 0.1) ? null : [{ limit: l, line }, ...moved];
}

// --- Curves ---

/** A point of a wall, taken to the face that looks at another point */
function onFace(v: Home, tip: Tip, to: Point): Point {
  const m = v.walls.find((q) => q.id === tip.wall);
  if (!m) return tip.p;
  if (m.arc) {
    const g = (Math.atan2(tip.p[0] - m.arc.center[0], tip.p[1] - m.arc.center[1]) * 180) / Math.PI;
    return arcPoint(m.arc, Math.hypot(to[0] - m.arc.center[0], to[1] - m.arc.center[1]) < middleOf(m.arc) ? m.arc.inner : m.arc.outer, g);
  }
  const k = alongOf(m);
  const o = (1 - k) as Axis;
  const p: Point = [...tip.p];
  if (to[o] > m.rect[o + 2]) p[o] = m.rect[o + 2];
  else if (to[o] < m.rect[o]) p[o] = m.rect[o];
  else p[k] = to[k] > p[k] ? m.rect[k + 2] : m.rect[k];
  return p;
}
/** How deep a curve starts being, for how far its ends are */
export const firstDepth = (a: Point, b: Point) => cm(Math.min(1, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.2));
/** How far a point is from the straight line between two, to its left or, if it is negative, to its right: the depth of the curve that goes by it */
export function depthAt(a: Point, b: Point, p: Point): number {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l;
}
/** A wall between two points with some depth. Without it, and if they are in line, it is straight. Null if it cannot be. */
export function curved(v: Home, own: Wall, [from, to]: [Tip, Tip], depth: number, thickness: number): Wall | null {
  const a = onFace(v, from, to.p);
  const b = onFace(v, to, a);
  if (Math.abs(depth) < SHALLOW) {
    const k: Axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1;
    if (Math.abs(a[1 - k] - b[1 - k]) > 0.02) return null;
    const c = (a[1 - k] + b[1 - k]) / 2;
    const [u, w] = [Math.min(a[k], b[k]), Math.max(a[k], b[k])];
    const { arc: _, ...rest } = own;
    return { ...rest, rect: (k === 0 ? [u, c - thickness / 2, w, c + thickness / 2] : [c - thickness / 2, u, c + thickness / 2, w]).map(mm) as Rect };
  }
  const arc = bow(a, b, depth, thickness, v.walls.filter((m) => m.id !== own.id));
  return arc && asCurved(own, arc);
}
/** What a wall would be drawn with: its two ends, its depth and how thick it is */
export function drawnWith(v: Home, m: Wall): { a: Point; b: Point; depth: number; thickness: number } {
  if (m.arc) return { ...chordOf(m.arc, v.walls.filter((q) => q.id !== m.id)), thickness: mm(m.arc.outer - m.arc.inner) };
  const k = alongOf(m);
  const c = (m.rect[1 - k] + m.rect[3 - k]) / 2;
  return { a: point(k, m.rect[k], c), b: point(k, m.rect[k + 2], c), depth: 0, thickness: mm(m.rect[3 - k] - m.rect[1 - k]) };
}

// --- What is around a wall ---

/** From the middle of a straight wall, how far the next one is at each side */
export function roomBeside(v: Home, m: Wall): { a: Point; b: Point; length: number }[] {
  if (m.arc) return [];
  const k = alongOf(m);
  const o = (1 - k) as Axis;
  const u = (m.rect[k] + m.rect[k + 2]) / 2;
  return ([-1, 1] as const).flatMap((way) => {
    const face = way < 0 ? m.rect[o] : m.rect[o + 2];
    const ahead = v.walls.filter((q) => q.id !== m.id && q.rect[k] < u && q.rect[k + 2] > u).flatMap((q) => (q.arc ? arcCrossings(q.arc, k === 0 ? 'z' : 'x', u) : [q.rect[o], q.rect[o + 2]]))
      .filter((w) => (w - face) * way > -EPS).sort((a, b) => (a - b) * way)[0];
    return ahead === undefined || Math.abs(ahead - face) < 0.02 ? [] : [{ a: point(k, u, face), b: point(k, u, ahead), length: mm(Math.abs(ahead - face)) }];
  });
}

/** The walls with one of them in two pieces, which are moved each on its own. Null on a door or a window, between two of them or too near an end. */
export function inTwo(all: Wall[], id: string, at: Point, taken: Iterable<string>): { walls: Wall[]; id: string } | null {
  const m = all.find((q) => q.id === id)!;
  const other = newIn('wall', taken);
  if (m.arc) return null;
  const k = alongOf(m);
  const u = cm(at[k]);
  if (u < m.rect[k] + 0.1 || u > m.rect[k + 2] - 0.1 || m.openings?.some((h) => h.from < u + 0.02 && h.to > u - 0.02)) return null;
  const [one, two] = [[...m.rect], [...m.rect]] as [Rect, Rect];
  one[k + 2] = u;
  two[k] = u;
  // What is open stays in the piece that goes on being this wall, so it cannot be in both
  const [first, last] = [m.openings?.some((h) => h.to <= u), m.openings?.some((h) => h.from >= u)];
  if (first && last) return null;
  const [own, loose] = last ? [two, one] : [one, two];
  return { walls: all.flatMap((q) => (q === m ? [{ ...m, rect: own }, { id: other, type: 'partition' as const, rect: loose }] : [q])), id: other };
}
