/**
 * Split levels: rooms whose floor is higher or lower than the rest of their floor, and the steps between them.
 * Heights of walls, openings, ceilings and lamps are measured from the base of the floor. What stands in a room
 * is measured from the floor of that room. Without Three.js.
 */
import { axisOf, inside, openingRect } from './geometry';
import type { Fixture, Furniture, Home, Opening, Point, Rect, Room, Side, Wall } from './types';

/** A difference in height that is walked over with no steps */
export const ONE_STEP = 0.2;
/** What a person climbs with each step, at most */
const RISER = 0.18;
/** Width of what stops one from walking off an edge */
const EDGE = 0.03;

const mm = (n: number) => Math.round(n * 1000) / 1000;

export const levelOf = (v: Home, room: string | undefined) => v.rooms?.find((e) => e.id === room)?.level ?? 0;
export const lowestLevel = (v: Home) => Math.min(0, ...v.rooms.map((e) => e.level ?? 0));
export const isSteps = (q: { type: string }) => q.type === 'steps';

/** A piece of furniture with its heights from the base of the floor, as walls and windows have them */
export function lifted(v: Home, m: Furniture): Furniture {
  const up = levelOf(v, m.room);
  return up ? { ...m, y: mm((m.y ?? 0) + up), ...(typeof m.end === 'number' && { end: mm(m.end + up) }) } : m;
}

/** The room at another height an opening is in, if it is in one */
export function besideLevel(v: Home, wall: Wall, h: Opening): Room | undefined {
  const [x0, z0, x1, z1] = openingRect(wall, h);
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const beside: Point[] = axisOf(wall) === 'x' ? [[x, z0 - 0.05], [x, z1 + 0.05]] : [[x0 - 0.05, z], [x1 + 0.05, z]];
  return v.rooms.find((r) => r.level && beside.some((p) => inside(p, r.polygon)));
}
/** The room that an opening cannot be in: one at another height only has windows, above its floor */
export function offLevel(v: Home, wall: Wall, h: Opening): Room | undefined {
  const r = besideLevel(v, wall, h);
  return r && (h.type !== 'window' || h.sill < r.level!) ? r : undefined;
}

const seen = new WeakMap<Home, Map<number, Home>>();
/** The home measured from a floor at that height, to work with what stands on it */
export function seenFrom(v: Home, level: number): Home {
  if (!level) return v;
  if (!seen.has(v)) seen.set(v, new Map());
  const known = seen.get(v)!;
  if (!known.has(level)) {
    const down = (n: number) => mm(n - level);
    known.set(level, {
      ...v,
      clearHeight: down(v.clearHeight),
      walls: v.walls.map((m) => (m.openings ? { ...m, openings: m.openings.map((h) => ({ ...h, sill: down(h.sill), lintel: down(h.lintel) })) } : m)),
      rooms: v.rooms.map((e) => ({ ...e, ceiling: down(e.ceiling), level: mm((e.level ?? 0) - level) })),
      bulkheads: v.bulkheads.map((q) => ({ ...q, elevation: down(q.elevation) })),
      lights: v.lights.map((l) => ({ ...l, elevation: down(l.elevation) })),
      ...(v.pitchedRoofs && { pitchedRoofs: v.pitchedRoofs.map((r) => ({ ...r, eaves: down(r.eaves), ...(r.ridge !== undefined && { ridge: down(r.ridge) }) })) }),
    });
  }
  return known.get(level)!;
}

/** Where two rooms at different heights meet with no wall between them */
export interface Edge {
  a: Point;
  b: Point;
  /** Towards the lower side */
  normal: Point;
  low: number;
  high: number;
}

const known = new WeakMap<Home, Edge[]>();
export function levelEdges(v: Home): Edge[] {
  if (known.has(v)) return known.get(v)!;
  const r: Edge[] = [];
  const sides = (p: Point[]) => p.map((a, i): [Point, Point] => [a, p[(i + 1) % p.length]]);
  for (const low of v.rooms)
    for (const high of v.rooms) {
      if ((low.level ?? 0) >= (high.level ?? 0)) continue;
      for (const [a, b] of sides(low.polygon))
        for (const [c, d] of sides(high.polygon)) {
          const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
          const off = (p: Point) => Math.abs((p[0] - a[0]) * uz - (p[1] - a[1]) * ux);
          if (long < 0.01 || off(c) > 0.01 || off(d) > 0.01) continue;
          const [s, e] = [c, d].map((p) => (p[0] - a[0]) * ux + (p[1] - a[1]) * uz).sort((p, q) => p - q);
          const [from, to] = [Math.max(0, s), Math.min(long, e)];
          if (to - from < 0.01) continue;
          const at = (k: number): Point => [mm(a[0] + ux * k), mm(a[1] + uz * k)];
          const m = at((from + to) / 2);
          const towards: Point = inside([m[0] - uz * 0.02, m[1] + ux * 0.02], low.polygon) ? [0 - uz, ux + 0] : [uz + 0, 0 - ux];
          r.push({ a: at(from), b: at(to), normal: towards, low: low.level ?? 0, high: high.level ?? 0 });
        }
    }
  known.set(v, r);
  return r;
}

/** Steps between a room and the higher one behind them. Their front is where one walks on to them, at the bottom. */
export interface Steps {
  rect: Rect;
  front: Side;
  low: number;
  high: number;
  /** One more than the treads: the last one is the floor above */
  risers: number;
  /** How far they go from their front */
  depth: number;
  width: number;
}

/** Outwards from each side */
const OUT: Record<Side, Point> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

export function stepsOf(v: Home, q: Fixture): Steps {
  const [x0, z0, x1, z1] = q.rect;
  const [ox, oz] = OUT[q.front];
  const along = ox !== 0;
  const depth = along ? x1 - x0 : z1 - z0;
  const behind: Point = [(x0 + x1) / 2 - ox * ((x1 - x0) / 2 + 0.05), (z0 + z1) / 2 - oz * ((z1 - z0) / 2 + 0.05)];
  const low = levelOf(v, q.room);
  const high = v.rooms.find((e) => inside(behind, e.polygon))?.level ?? (v.rooms.some((e) => inside(behind, e.polygon)) ? 0 : low);
  return { rect: q.rect, front: q.front, low, high, risers: Math.max(1, Math.ceil((high - low) / RISER - 0.001)), depth, width: along ? z1 - z0 : x1 - x0 };
}

const inRect = ([x, z]: Point, [x0, z0, x1, z1]: Rect) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** Height of the floor under someone, from the base of the floor. On steps it goes up little by little. */
export function floorAt(v: Home, p: Point): number {
  for (const q of v.fixtures) {
    if (!isSteps(q) || !inRect(p, q.rect)) continue;
    const s = stepsOf(v, q);
    const [ox, oz] = OUT[s.front];
    const [x0, z0, x1, z1] = s.rect;
    // From the front towards the back
    const gone = ox ? (ox > 0 ? x1 - p[0] : p[0] - x0) : oz > 0 ? z1 - p[1] : p[1] - z0;
    return s.low + (s.high - s.low) * Math.min(1, Math.max(0, gone / s.depth));
  }
  return v.rooms.find((e) => inside(p, e.polygon))?.level ?? 0;
}

/** What cannot be walked through: the edges too high for one step, where there are no steps, and the sides of the steps */
export function levelBarriers(v: Home): Rect[] {
  const r: Rect[] = [];
  const line = ([ax, az]: Point, [bx, bz]: Point) => r.push([Math.min(ax, bx) - EDGE, Math.min(az, bz) - EDGE, Math.max(ax, bx) + EDGE, Math.max(az, bz) + EDGE]);
  const steps = v.fixtures.filter(isSteps).map((q) => stepsOf(v, q));
  for (const { a, b, low, high } of levelEdges(v)) {
    if (high - low <= ONE_STEP) continue;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    // The stretches where some steps come up to this edge
    const gaps = steps.flatMap((s) => {
      const [x0, z0, x1, z1] = s.rect;
      const back: [Point, Point] = { S: [[x0, z0], [x1, z0]], N: [[x0, z1], [x1, z1]], E: [[x0, z0], [x0, z1]], W: [[x1, z0], [x1, z1]] }[s.front] as [Point, Point];
      if (back.some((p) => Math.abs((p[0] - a[0]) * uz - (p[1] - a[1]) * ux) > 0.02)) return [];
      const [from, to] = back.map((p) => (p[0] - a[0]) * ux + (p[1] - a[1]) * uz).sort((p, q) => p - q);
      return [[from, to]];
    }).sort((p, q) => p[0] - q[0]);
    let done = 0;
    const at = (k: number): Point => [a[0] + ux * k, a[1] + uz * k];
    for (const [from, to] of [...gaps, [long, long]]) {
      if (Math.min(from, long) - done > 0.01) line(at(done), at(Math.min(from, long)));
      done = Math.max(done, to);
    }
  }
  for (const s of steps) {
    if (s.high - s.low <= ONE_STEP) continue;
    const [x0, z0, x1, z1] = s.rect;
    const sides: [Point, Point][] = OUT[s.front][0] ? [[[x0, z0], [x1, z0]], [[x0, z1], [x1, z1]]] : [[[x0, z0], [x0, z1]], [[x1, z0], [x1, z1]]];
    for (const [a, b] of sides) line(a, b);
  }
  return r;
}
