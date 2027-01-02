import { area, axisOf, doOverlap, inside } from './geometry';
import { arcBlocks, arcPoint, asCurved, bow, chordOf, endIn, endOfArc, inWall, middleOf, wallRects } from './curves';
import { t } from './i18n';
import { isArc } from '../server/curves.mjs';
import { fixtureRects, isStairs } from './stairs';
import type { Home, LimitPlace, Opening, OpeningPlace, PlanChanges, Point, Rect, Room, RoomPlace, Wall, WallPlace, Zone } from './types';

/**
 * Walls that are moved, made longer, added and taken away in the building work, and the rooms that come out of it. The home as its files have it
 * never changes: a plan says where its inner walls are, and everything else is worked out from there. The outside is the same in all the plans.
 */

const EPS = 0.003;
/** What a plan says of the walls, of what is open in them and of the rooms */
export type WallWork = Pick<PlanChanges, 'walls' | 'limits' | 'openings' | 'rooms'>;

/** Between which measurements a wall can be, in metres */
export const THICKNESS: [number, number] = [0.05, 0.5];
export const SHORTEST = 0.1;
/** Below this, in square metres, it is not a room but what is left between two walls */
const SCRAP = 0.05;
/** The smallest room that can be left, in square metres */
const SMALLEST = 0.5;

const mm = (n: number) => Math.round(n * 1000) / 1000;
const near = (a: number, b: number) => Math.abs(a - b) < EPS;
const sameRect = (a: Rect, b: Rect) => a.every((n, i) => near(n, b[i]));
/** Which coordinates of its rectangle go along a wall, and which ones across it: 0 is x, 1 is z */
const along = (m: Wall): 0 | 1 => (axisOf(m) === 'x' ? 0 : 1);
const isSlanted = (z: Zone) => z.polygon.some((p, i) => { const q = z.polygon[(i + 1) % z.polygon.length]; return !near(p[0], q[0]) && !near(p[1], q[1]); });

/** Whether a wall is the same as another one, curved or not */
const sameWall = (a: Wall, b: Wall) => sameRect(a.rect, b.rect) && !a.arc === !b.arc && (!a.arc || (['inner', 'outer', 'from', 'to'] as const).every((k) => near(a.arc![k], b.arc![k])) && a.arc.center.every((n, i) => near(n, b.arc!.center[i])));
/** Points at each side of a wall, this far from its faces and evenly spread */
function beside(m: Wall, off: number, every = 0.1): Point[][] {
  if (m.arc) {
    const { arc: a } = m;
    const n = Math.max(3, Math.ceil(((a.to - a.from) * middleOf(a)) / 57.3 / every));
    return [a.inner - off, a.outer + off].map((r) => Array.from({ length: n }, (_, i) => arcPoint(a, r, a.from + ((i + 0.5) * (a.to - a.from)) / n)));
  }
  const k = along(m);
  const n = Math.max(2, Math.ceil((m.rect[k + 2] - m.rect[k]) / every));
  return [m.rect[1 - k] - off, m.rect[3 - k] + off].map((o) => Array.from({ length: n }, (_, i): Point => {
    const u = m.rect[k] + ((i + 0.5) * (m.rect[k + 2] - m.rect[k])) / n;
    return k === 0 ? [u, o] : [o, u];
  }));
}

/** Why a wall of the home stays where it is: it is part of the outside, or a pillar or a shaft. Nothing if it can be changed. */
export type Fixed = 'outside' | 'building';
const known = new WeakMap<Home, Map<string, Fixed | null>>();
const NOTHING_FIXED: ReadonlyMap<string, Fixed | null> = new Map();
function fixedOnes(v: Home) {
  // While the home is being drawn there is no outside to keep yet
  if (v.drawing) return NOTHING_FIXED;
  if (known.has(v)) return known.get(v)!;
  const why = (m: Wall): Fixed | null => {
    if (m.type === 'pillar' || m.type === 'shaft') return 'building';
    if (m.type !== 'partition') return 'outside';
    const out = beside(m, 0.06, 0.08).flat().some((p) => {
      if (v.walls.some((q) => q !== m && inWall(p, q))) return false;
      const zone = v.rooms.find((z) => inside(p, z.polygon));
      return !zone || !!zone.shared;
    });
    return out ? 'outside' : null;
  };
  known.set(v, new Map(v.walls.map((m) => [m.id, why(m)])));
  return known.get(v)!;
}
/** Why a wall cannot be changed in a plan. `v` is the home as its files have it: the ones it does not have are new. */
export const fixedWall = (v: Home, id: string): Fixed | null => fixedOnes(v).get(id) ?? null;
export const whyFixed = (why: Fixed) =>
  why === 'outside' ? t('It is part of the outside of the home, which is the same in all its plans.') : t('Pillars and shafts belong to the building, and stay where they are.');

// --- The rooms that come out ---

/** Coordinates in order, without those that are the same but for a hair */
const cutsOf = (all: number[]) => [...all].sort((a, b) => a - b).filter((n, i, r) => i === 0 || n - r[i - 1] > EPS);

interface Part {
  polygon: Point[];
  /** Some wall is on its own in the middle */
  holed: boolean;
  /** A point that is in it */
  spot: Point;
  surface: number;
  /** How much it has of each room of the home, in square metres */
  has: Map<string, number>;
  /** All of a room of the home, and nothing else */
  whole?: string;
}

type Limits = Record<string, LimitPlace> | 'none';
/** Whether the line between two points is on another one */
const isOn = ([x0, z0, x1, z1]: Rect, p: Point, q: Point) => [p, q].every(([x, z]) => x > x0 - 0.004 && x < x1 + 0.004 && z > z0 - 0.004 && z < z1 + 0.004);
const lately = new WeakMap<Home, Map<string, Part[]>>();
/** The free space of the home with other walls inside, in the parts the walls leave. While a wall is dragged the same ones are asked for several times. */
function partsOf(v: Home, walls: Wall[], limits: Limits = {}): Part[] {
  const key = JSON.stringify([limits, walls.map((m) => [m.id, m.rect, m.arc])]);
  if (!lately.has(v)) lately.set(v, new Map());
  const made = lately.get(v)!;
  if (!made.has(key)) {
    if (made.size > 8) made.delete(made.keys().next().value!);
    made.set(key, splitUp(v, walls, limits));
  }
  return made.get(key)!;
}

/** Corner of a piece: its number, and where it is */
type Corner = { n: number; p: Point };
/** A convex piece on each side of a line, through corners that already have a number where there are */
function cutBy(poly: Corner[], [a, b]: [Point, Point], cornerAt: (p: Point) => Corner): Corner[][] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const off = poly.map(({ p }) => {
    const d = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l;
    return Math.abs(d) < 1e-6 ? 0 : d;
  });
  if (!off.some((d) => d > 0) || !off.some((d) => d < 0)) return [poly];
  const sides: [Corner[], Corner[]] = [[], []];
  poly.forEach((c, i) => {
    const j = (i + 1) % poly.length;
    const [d, e] = [off[i], off[j]];
    if (d >= 0) sides[0].push(c);
    if (d <= 0) sides[1].push(c);
    if (d * e >= 0) return;
    const k = d / (d - e);
    const q = poly[j].p;
    const x = cornerAt([c.p[0] + (q[0] - c.p[0]) * k, c.p[1] + (q[1] - c.p[1]) * k]);
    sides[0].push(x);
    sides[1].push(x);
  });
  return sides;
}

/**
 * The home is cut into cells by the lines of its walls and its rooms, and those that a curve goes through, into pieces. Each cell or piece is a number:
 * first all the cells, row by row, and then the pieces. They join into parts through the sides they share.
 */
function splitUp(v: Home, walls: Wall[], limits: Limits): Part[] {
  const [lines, noLines] = limits === 'none' ? [[], []] : [false, true].map((gone) => Object.values(limits).filter((l) => !!l.removed === gone).map((l) => l.line));
  const rooms = v.rooms.filter((z) => !z.shared);
  const before = new Map(v.walls.map((m) => [m.id, m]));
  const after = new Map(walls.map((m) => [m.id, m]));
  const fixed = v.walls.filter((m) => after.has(m.id) && sameWall(m, after.get(m.id)!));
  const gone = v.walls.filter((m) => !fixed.includes(m));
  const come = walls.filter((m) => !fixed.some((q) => q.id === m.id));
  // The faces of a room can be a hair away from those of its walls
  const freed = gone.filter((m) => !m.arc).map(({ rect: [a, b, c, d] }): Rect => [a - 0.02, b - 0.02, c + 0.02, d + 0.02]);
  // What is not along the plan: the sides of curves, and of the rooms beside them
  const slanted: [Point, Point][] = [];
  const sidesOf = (poly: Point[]) => poly.forEach((p, i) => slanted.push([p, poly[(i + 1) % poly.length]]));
  for (const m of [...come, ...gone]) if (m.arc) arcBlocks(m.arc).forEach((b, i, all) => {
    slanted.push([b[1], b[2]], [b[3], b[0]]);
    if (!i) slanted.push([b[0], b[1]]);
    if (i === all.length - 1) slanted.push([b[2], b[3]]);
  });
  for (const z of rooms) if (isSlanted(z)) sidesOf(z.polygon);
  // Drawing a home, whatever some walls close is a room: there is a margin all around, which is what is left outside
  const open = !!v.drawing;
  if (open && !walls.length && !rooms.length) return [];
  const [xs, zs] = [0, 1].map((k) => {
    const cuts = cutsOf([...[...v.walls, ...come].filter((m) => !m.arc).flatMap((m) => [m.rect[k], m.rect[k + 2]]), ...[...freed, ...lines, ...noLines].flatMap((r) => [r[k], r[k + 2]]), ...rooms.filter((z) => !isSlanted(z)).flatMap((z) => z.polygon.map((p) => p[k]))]);
    if (open) {
      const all = [...walls.flatMap((m) => [m.rect[k], m.rect[k + 2]]), ...rooms.flatMap((z) => z.polygon.map((p) => p[k]))];
      cuts.unshift(Math.min(...all) - 1);
      cuts.push(Math.max(...all) + 1);
    }
    if (!slanted.length) return cuts;
    const more = slanted.flatMap((s) => s.map((p) => p[k])).sort((a, b) => a - b).filter((n, i, all) => i === 0 || n - all[i - 1] > 1e-9);
    const all = [...cuts];
    for (const n of more) if (Math.abs(all[nearest(all, n)] - n) > 0.0005) all.splice(nearest(all, n) + Number(all[nearest(all, n)] < n), 0, n);
    return all;
  });
  const [W, H] = [xs.length - 1, zs.length - 1];
  const middle = (i: number): Point => [(xs[i % W] + xs[(i % W) + 1]) / 2, (zs[Math.floor(i / W)] + zs[Math.floor(i / W) + 1]) / 2];
  const inR = ([x, z]: Point, r: Rect) => x > r[0] && x < r[2] && z > r[1] && z < r[3];

  // --- The pieces of the cells that some slanted side goes through ---
  const corner = (x: number, z: number): Corner => ({ n: z * (W + 1) + x, p: [xs[x], zs[z]] });
  /** The corners of a cell, going round it */
  const around = (i: number): Corner[] => {
    const [x, z] = [i % W, Math.floor(i / W)];
    return [corner(x, z), corner(x + 1, z), corner(x + 1, z + 1), corner(x, z + 1)];
  };
  const places = new Map<string, Corner>();
  const grid = (W + 1) * (H + 1);
  const where: Point[] = [];
  const cornerAt = (p: Point): Corner => {
    const [x, z] = p.map((n) => Math.round(n * 1e5));
    for (const i of [0, -1, 1]) for (const j of [0, -1, 1]) {
      const c = places.get(`${x + i},${z + j}`);
      if (c) return c;
    }
    const c = { n: grid + where.length, p };
    where.push(p);
    places.set(`${x},${z}`, c);
    return c;
  };
  const through = new Map<number, [Point, Point][]>();
  const done = new Set<string>();
  for (const s of slanted) {
    const [[x0, z0], [x1, z1]] = s.map((p): [number, number] => [nearest(xs, p[0]), nearest(zs, p[1])]).sort((a, b) => a[0] - b[0]);
    if (x0 === x1 || z0 === z1 || done.has([x0, z0, x1, z1].join())) continue;
    done.add([x0, z0, x1, z1].join());
    const line: [Point, Point] = [[xs[x0], zs[z0]], [xs[x1], zs[z1]]];
    const at = (x: number) => line[0][1] + ((line[1][1] - line[0][1]) * (x - line[0][0])) / (line[1][0] - line[0][0]);
    for (let x = x0; x < x1; x++) {
      const [low, high] = [at(xs[x]), at(xs[x + 1])].sort((a, b) => a - b);
      for (let z = Math.min(z0, z1); z < Math.max(z0, z1); z++) if (Math.min(high, zs[z + 1]) - Math.max(low, zs[z]) > 1e-9) through.set(z * W + x, [...(through.get(z * W + x) ?? []), line]);
    }
  }
  const N = W * H;
  const pieces: Corner[][] = [];
  for (const [i, lines] of through) pieces.push(...lines.reduce((all, l) => all.flatMap((c) => cutBy(c, l, cornerAt)), [around(i)]));
  /** Whose each side is, by the corners it goes from and to, where there are pieces */
  const sideOf = new Map<number, number>();
  const side = (a: number, b: number) => a * 2 ** 26 + b;
  const cornersOf = (i: number) => (i < N ? around(i) : pieces[i - N]);
  const sides = (i: number) => cornersOf(i).forEach((c, j, all) => sideOf.set(side(c.n, all[(j + 1) % all.length].n), i));
  for (let i = 0; i < pieces.length; i++) sides(N + i);
  for (const i of through.keys()) for (const [j, yes] of [[i - 1, i % W > 0], [i + 1, (i + 1) % W > 0], [i - W, i >= W], [i + W, i + W < N]] as const) if (yes && !through.has(j)) sides(j);
  const centre = (i: number): Point => (i < N ? middle(i) : [0, 1].map((k) => pieces[i - N].reduce((n, c) => n + c.p[k], 0) / pieces[i - N].length) as Point);
  const size = (i: number) => (i < N ? (xs[(i % W) + 1] - xs[i % W]) * (zs[Math.floor(i / W) + 1] - zs[Math.floor(i / W)]) : area(pieces[i - N].map((c) => c.p)));

  // --- What each one is ---
  const T = N + pieces.length;
  /** The room of the home each one was in: its number, -1 if some wall that is no longer there took it, and -2 if it is not free */
  const was = new Int16Array(T).fill(-2);
  const free = new Uint8Array(T);
  for (let i = 0; i < T; i++) {
    if (through.has(i)) continue;
    const p = centre(i);
    const room = rooms.findIndex((z) => inside(p, z.polygon));
    if (open) {
      was[i] = room >= 0 ? room : v.terraces.some((z) => inside(p, z.polygon)) ? -2 : -1;
      free[i] = Number(was[i] > -2 && !walls.some((m) => inWall(p, m)));
      continue;
    }
    was[i] = room >= 0 ? room : (freed.some((r) => inR(p, r)) || gone.some((m) => m.arc && inWall(p, m, -0.02))) && !fixed.some((m) => inWall(p, m)) && ![...v.terraces, ...v.rooms].some((z) => inside(p, z.polygon)) && gone.some((m) => inWall(p, m, -0.021)) ? -1 : -2;
    free[i] = Number(was[i] > -2 && !come.some((m) => inR(p, m.rect) && (!m.arc || arcBlocks(m.arc).some((b) => inside(p, b)))));
  }
  // Where two rooms of the home open onto each other with no wall there is an edge that still divides them
  const edges = new Set<string>();
  /** The edge of a cell towards the next one, to the right or down */
  const next = (i: number, k: 0 | 1) => (k === 0 ? ((i % W) + 1 < W ? i + 1 : -1) : i + W < N ? i + W : -1);
  for (let i = 0; i < N; i++) for (const k of [0, 1] as const) {
    const j = next(i, k);
    if (j >= 0 && was[i] >= 0 && was[j] >= 0 && was[i] !== was[j]) edges.add(`${i}|${k}`);
  }
  // It follows the wall it ended at, if that one is now further away
  const moved = come.filter((m) => before.has(m.id));
  for (const edge of [...edges]) {
    const [i, k] = edge.split('|').map(Number) as [number, 0 | 1];
    const step = k === 0 ? W : 1;
    for (const s of [step, -step]) {
      const inGrid = (n: number) => n >= 0 && n < N && (k === 0 || Math.floor(n / W) === Math.floor(i / W));
      const more: string[] = [];
      let n = i + s;
      if (edges.has(`${n}|${k}`) || !inGrid(n) || !gone.some((m) => inWall(middle(n), m) || inWall(middle(next(n, k)), m))) continue;
      while (inGrid(n) && free[n] && free[next(n, k)]) {
        more.push(`${n}|${k}`);
        n += s;
      }
      if (more.length && inGrid(n) && moved.some((m) => inWall(middle(n), m) || inWall(middle(next(n, k)), m))) for (const e of more) edges.add(e);
    }
  }
  /** What is at the other side of each side of one, and whether something divides them */
  const beyond = (i: number): { a: number; b: number; j: number; divided: boolean }[] => cornersOf(i).map((c, q, all) => {
    const [a, b] = [c.n, all[(q + 1) % all.length].n];
    let j = i < N ? [i - W, i % W === W - 1 ? -1 : i + 1, i + W < N ? i + W : -1, i % W ? i - 1 : -1][q] : -1;
    if (i >= N || through.has(j)) j = sideOf.get(side(b, a)) ?? -1;
    const edge = i < N && j < N ? [`${j}|1`, `${i}|0`, `${i}|1`, `${j}|0`][q] : '';
    let divided = edge ? edges.has(edge) : j >= 0 && was[i] >= 0 && was[j] >= 0 && was[i] !== was[j];
    if (limits === 'none' || (divided && noLines.some((l) => isOn(l, c.p, all[(q + 1) % all.length].p)))) divided = false;
    if (lines.some((l) => isOn(l, c.p, all[(q + 1) % all.length].p))) divided = true;
    return { a, b, j, divided };
  });

  // --- The parts ---
  const point = (n: number): Point => (n < grid ? [xs[n % (W + 1)], zs[Math.floor(n / (W + 1))]] : where[n - grid]);
  const seen = new Uint8Array(T);
  const parts: Part[] = [];
  const full = rooms.map((_, r) => was.reduce((n, q) => n + Number(q === r), 0));
  for (let start = 0; start < T; start++) {
    if (!free[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (let q = 0; q < cells.length; q++) for (const { j, divided } of beyond(cells[q])) {
      if (j < 0 || !free[j] || seen[j] || divided) continue;
      seen[j] = 1;
      cells.push(j);
    }
    const has = new Map<string, number>();
    for (const i of cells) if (was[i] >= 0) has.set(rooms[was[i]].id, (has.get(rooms[was[i]].id) ?? 0) + size(i));
    const surface = cells.reduce((n, i) => n + size(i), 0);
    // What reaches the margin is outside
    if (surface < SCRAP || (open && cells.some((i) => i < N && (i % W === 0 || i % W === W - 1 || i < W || i >= N - W)))) continue;
    const only = was[start];
    const whole = only >= 0 && cells.length === full[only] && cells.every((i) => was[i] === only) ? rooms[only].id : undefined;
    const own = new Set(cells);
    const loops = whole ? [rooms[only].polygon] : outlineOf(cells.flatMap((i) => beyond(i).filter(({ j }) => !own.has(j)).map(({ a, b }): [number, number] => [a, b])), point);
    parts.push({ polygon: loops[0], holed: loops.length > 1, spot: centre(cells.reduce((a, b) => (size(b) > size(a) ? b : a))), surface, has, whole });
  }
  return parts;
}
/** Which of some numbers in order is the nearest one */
function nearest(all: number[], n: number): number {
  let [a, b] = [0, all.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (all[m] <= n) a = m;
    else b = m;
  }
  return b >= 0 && Math.abs(all[b] - n) < Math.abs(all[a] - n) ? b : a;
}

/** The outlines that some sides make, the outer one first, without points in the middle of a side */
function outlineOf(sides: [number, number][], point: (n: number) => Point): Point[][] {
  const from = new Map<number, number[]>();
  for (const [a, b] of sides) from.set(a, [...(from.get(a) ?? []), b]);
  const loops: Point[][] = [];
  while (from.size) {
    const start = [...from.keys()][0];
    const path: Point[] = [];
    let at = start;
    let way: Point = [0, 0];
    do {
      const ways = from.get(at)!;
      const p = point(at);
      const to = (n: number): Point => { const q = point(n); return [q[0] - p[0], q[1] - p[1]]; };
      // Where two corners touch, it turns to the right, so as to stay in the same part
      const turn = (n: number) => { const d = to(n); return Math.atan2(way[0] * d[1] - way[1] * d[0], way[0] * d[0] + way[1] * d[1]); };
      const b = ways.length > 1 ? ways.reduce((u, w) => (turn(w) > turn(u) ? w : u)) : ways[0];
      if (ways.length > 1) from.set(at, ways.filter((q) => q !== b));
      else from.delete(at);
      way = to(b);
      path.push(p);
      at = b;
    } while (at !== start);
    // A point is in the middle of a side if it is on the line from the last corner to the next point
    const corners: Point[] = [];
    path.forEach((p, i) => {
      const [a, b] = [corners[corners.length - 1] ?? path[path.length - 1], path[(i + 1) % path.length]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > 1e-9 && Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l > 2e-5) corners.push(p);
    });
    const straight = corners.every((p, i) => { const q = corners[(i + 1) % corners.length]; return p[0] === q[0] || p[1] === q[1]; });
    loops.push(corners.map((p) => p.map((n) => (straight ? mm(n) : Math.round(n * 1e5) / 1e5)) as Point));
  }
  return loops.sort((a, b) => area(b) - area(a));
}

/** From a point to the nearest side of an outline */
const slackIn = ([x, z]: Point, poly: Point[]) => Math.min(...poly.map(([ax, az], i) => {
  const [bx, bz] = poly[(i + 1) % poly.length];
  const l = (bx - ax) ** 2 + (bz - az) ** 2;
  const k = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)) : 0;
  return Math.hypot(x - ax - k * (bx - ax), z - az - k * (bz - az));
}));
/** Points of the inside of a room, evenly spread */
function pointsIn(poly: Point[]): Point[] {
  const [xs, zs] = [0, 1].map((k) => poly.map((p) => p[k]));
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const n = (l: number) => Math.min(24, Math.max(3, Math.ceil(l / 0.25)));
  const [nx, nz] = [n(x1 - x0), n(z1 - z0)];
  const r: Point[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const p: Point = [mm(x0 + ((i + 0.5) * (x1 - x0)) / nx), mm(z0 + ((j + 0.5) * (z1 - z0)) / nz)];
    if (inside(p, poly)) r.push(p);
  }
  return r;
}
/** The point of a room with most room around it */
const heartOf = (poly: Point[]): Point => {
  const all = pointsIn(poly);
  return all.length ? all.reduce((a, b) => (slackIn(b, poly) > slackIn(a, poly) + 1e-6 ? b : a)) : poly[0];
};
/** Where a room is looked at from: the furthest place from its middle that sees it */
function viewOf(poly: Point[]): Zone['view'] {
  const lookAt = heartOf(poly);
  const sees = (p: Point) => [0.2, 0.4, 0.6, 0.8].every((k) => inside([p[0] + (lookAt[0] - p[0]) * k, p[1] + (lookAt[1] - p[1]) * k], poly));
  const all = pointsIn(poly).filter((p) => slackIn(p, poly) >= 0.35 && sees(p));
  const far = (p: Point) => Math.hypot(p[0] - lookAt[0], p[1] - lookAt[1]);
  const pos = all.length ? all.reduce((a, b) => (far(b) > far(a) ? b : a)) : lookAt;
  return { pos, lookAt: far(pos) < 0.1 ? [lookAt[0], mm(lookAt[1] + 0.3)] : lookAt };
}

/** An id for a room that comes from no other one */
const freeRoom = (taken: Iterable<string>) => newIn('room', taken);

/** Which room each part is: the one with a point in it, the one of the home that has most of itself there or a new one */
function namesFor(parts: Part[], v: Home, places: Record<string, RoomPlace>): { id: string; from?: string }[] {
  const r: ({ id: string; from?: string } | undefined)[] = parts.map(() => undefined);
  const own = new Set(v.rooms.map((z) => z.id));
  const most = (p: Part) => [...p.has].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0] as [string, number])[0];
  const taken = new Set<string>();
  for (const [id, { at, from }] of Object.entries(places)) {
    if (!at || (!own.has(id) && !(from && own.has(from)) && !v.drawing)) continue;
    const i = parts.findIndex((p, j) => !r[j] && inside(at, p.polygon));
    if (i < 0) continue;
    r[i] = { id, ...(!own.has(id) && from && { from }) };
    taken.add(id);
  }
  // Each of the others stays where it has most of itself. If two of them are there, the largest.
  const wanted = parts.map((): [string, number][] => []);
  for (const { id } of v.rooms) {
    if (taken.has(id)) continue;
    let best = -1;
    parts.forEach((p, i) => {
      if ((p.has.get(id) ?? 0) > (best < 0 ? 0 : parts[best].has.get(id)!)) best = i;
    });
    if (best >= 0) wanted[best].push([id, parts[best].has.get(id)!]);
  }
  wanted.forEach((l, i) => {
    if (r[i] || !l.length) return;
    r[i] = { id: l.reduce((a, b) => (b[1] > a[1] ? b : a))[0] };
    taken.add(r[i]!.id);
  });
  return parts.map((p, i) => {
    if (r[i]) return r[i]!;
    const from = most(p) || (v.drawing ? '' : v.rooms.find((z) => !z.shared)!.id);
    if (!from) {
      const id = freeRoom([...own, ...taken]);
      taken.add(id);
      return { id };
    }
    let n = 2;
    while (own.has(`${from}-${n}`) || taken.has(`${from}-${n}`)) n++;
    taken.add(`${from}-${n}`);
    return { id: `${from}-${n}`, from };
  });
}

/** Rooms that open onto each other with no wall between them */
function openOnto(a: Zone, b: Zone, walls: Wall[]) {
  for (const [i, p] of a.polygon.entries()) {
    const q = a.polygon[(i + 1) % a.polygon.length];
    for (const [j, c] of b.polygon.entries()) {
      const d = b.polygon[(j + 1) % b.polygon.length];
      for (const k of [0, 1] as const) {
        const o = (1 - k) as 0 | 1;
        if (![q, c, d].every((s) => near(s[k], p[k]))) continue;
        const [u, w] = [Math.max(Math.min(p[o], q[o]), Math.min(c[o], d[o])), Math.min(Math.max(p[o], q[o]), Math.max(c[o], d[o]))];
        const middle = (k === 0 ? [p[0], (u + w) / 2] : [(u + w) / 2, p[1]]) as Point;
        if (w - u > 0.05 && !walls.some((m) => inWall(middle, m))) return true;
      }
    }
  }
  return false;
}

/** The rooms of the home with its walls in other places. Those where nothing changes are the same object. */
function roomsOf(v: Home, walls: Wall[], places: Record<string, RoomPlace>, limits?: WallWork['limits']): Room[] {
  const parts = partsOf(v, walls, limits);
  const ids = namesFor(parts, v, places);
  const kept = new Map(v.rooms.map((z) => [z.id, z]));
  const made = parts.map(({ polygon, surface, whole }, i): Room => {
    const { id, from } = ids[i];
    const own = kept.get(from ?? id);
    if (!own) return { id, name: t('Room {0}', id.replace(/^room-/, '')), ceiling: v.clearHeight, polygon, surface: Math.round(surface * 100) / 100, view: viewOf(polygon), label: heartOf(polygon) };
    if (whole === id) return own;
    const { label, view, lightsWith, from: _, ...rest } = own;
    const { pos, lookAt } = view;
    const stays = !from && inside(pos, polygon) && slackIn(pos, polygon) > 0.2 && inside(lookAt, polygon);
    const n = from && id.startsWith(`${from}-`) ? id.slice(from.length + 1) : '2';
    // Its name goes in the middle, if that is inside
    const [xs, zs] = [0, 1].map((k) => polygon.map((p) => p[k]));
    const middle: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    const at = label && !from && inside(label, polygon) ? label : !inside(middle, polygon) || slackIn(middle, polygon) < 0.4 ? heartOf(polygon) : undefined;
    return {
      ...rest, id, ...(from && { from, name: `${own.name} ${n}` }), polygon, surface: Math.round(surface * 100) / 100,
      view: stays ? view : viewOf(polygon), ...(at && { label: at }), ...(lightsWith && { lightsWith }),
    };
  });
  const left = v.rooms.filter((z) => z.shared);
  // In the order of the home, and each new one after the one it was part of
  const order = new Map(v.rooms.map((z, i) => [z.id, i]));
  const at = (z: Room) => order.get(z.from ?? z.id) ?? order.size;
  const rooms = [...left, ...made].sort((a, b) => at(a) - at(b) || Number(!!a.from) - Number(!!b.from) || a.id.localeCompare(b.id, 'en', { numeric: true }));
  // Light is shared only where there is still no wall, and not through a room that also shares that of another
  return rooms.map((z) => {
    const own = kept.get(z.from ?? z.id);
    if (!own?.lightsWith || (z === own && rooms.some((q) => q === kept.get(own.lightsWith!)))) return z;
    const other = rooms.find((q) => q.id === own.lightsWith && q !== z) ?? rooms.find((q) => q !== z && openOnto(z, q, walls));
    const { lightsWith: _, ...rest } = z;
    return other && !other.lightsWith && openOnto(z, other, walls) ? { ...rest, lightsWith: other.id } : rest;
  });
}

/** The room something is in: its own if it is still there, the one that is now where it is or the nearest one */
export function roomFor(v: Home, id: string, p: Point): string {
  const zones = [...v.rooms, ...v.terraces];
  const own = zones.find((z) => z.id === id);
  if (own && inside(p, own.polygon)) return id;
  const here = zones.find((z) => !z.shared && inside(p, z.polygon));
  if (here || own) return (here ?? own)!.id;
  if (!v.rooms.some((z) => !z.shared)) return id;
  return v.rooms.filter((z) => !z.shared).reduce((a, b) => (slackIn(p, b.polygon) < slackIn(p, a.polygon) ? b : a)).id;
}

// --- The home with the walls of a plan ---

/** What an opening that a plan adds is like, before choosing its type */
const NEW: Record<NonNullable<OpeningPlace['type']>, Partial<Opening>> = {
  door: { hinge: 'from', opens: 1 },
  window: { leaves: 2, hinges: ['from', 'to'] },
  'balcony-door': { leaves: 2, hinges: ['from', 'to'] },
};
const addedOpenings = (plan: WallWork, wall: string): Opening[] => Object.entries(plan.openings ?? {}).filter(([, h]) => h?.wall === wall && h.type && !h.removed)
  .map(([id, { type, name, from, to, sill, lintel }]) => ({ ...NEW[type!], id, type: type!, name: name ?? id, from: from!, to: to!, sill: sill!, lintel: lintel! }));

/** Whether a plan changes something of the walls */
const touches = (plan?: WallWork) => Object.keys(plan?.walls ?? {}).length + Object.keys(plan?.limits ?? {}).length > 0;
const opens = (plan?: WallWork) => Object.values(plan?.openings ?? {}).some((h) => h?.wall || h?.removed);

/** A wall where a plan has it, straight or curved */
function placedAt({ arc: _, ...m }: Wall, { rect, arc }: WallPlace): Wall {
  return arc ? asCurved(m, arc) : { ...m, rect: rect! };
}
/** What a plan says of where a wall is */
const placeOf = ({ rect, arc }: Wall): WallPlace => {
  if (!arc) return { rect };
  const { steps: _, ...rest } = arc;
  return { arc: rest };
};
/** The walls of the home where a plan has them, each with its openings */
function wallsOf(v: Home, plan: WallWork): Wall[] {
  const { walls = {}, openings = {} } = plan;
  const own = new Set(v.walls.map((m) => m.id));
  const at = (id: string) => (fixedWall(v, id) ? undefined : walls[id]);
  return [
    ...v.walls.filter((m) => !at(m.id)?.removed).map((m): Wall => (at(m.id) ? placedAt(m, at(m.id)!) : m)),
    ...Object.entries(walls).filter(([id, w]) => !own.has(id) && (w?.rect || w?.arc) && !w.removed).map(([id, w]): Wall => placedAt({ id, type: 'partition', rect: [0, 0, 0, 0] }, w)),
  ].map((m) => {
    const more = addedOpenings(plan, m.id);
    if (!more.length && !m.openings?.some((h) => openings[h.id]?.removed)) return m;
    return { ...m, openings: [...(m.openings ?? []).filter((h) => !openings[h.id]?.removed), ...more].sort((a, b) => a.from - b.from) };
  });
}

const cache = new WeakMap<Home, Map<string, Home>>();
/** The home with the walls, the rooms and the openings that a plan adds and takes away. Where the others are and what they are like goes apart, in `withFixed`. */
export function withWalls(v: Home, plan?: WallWork): Home {
  if (!plan || !(touches(plan) || opens(plan))) return v;
  const key = JSON.stringify([plan.walls, plan.limits, touches(plan) && plan.rooms, Object.entries(plan.openings ?? {}).filter(([, h]) => h?.wall || h?.removed)]);
  if (!cache.has(v)) cache.set(v, new Map());
  const made = cache.get(v)!;
  if (made.has(key)) return made.get(key)!;
  const walls = wallsOf(v, plan);
  const r: Home = { ...v, walls };
  if (touches(plan)) {
    r.rooms = roomsOf(v, walls, plan.rooms ?? {}, plan.limits);
    const middle = ([a, b, c, d]: Rect): Point => [(a + c) / 2, (b + d) / 2];
    r.fixtures = v.fixtures.map((q) => ({ q, room: roomFor(r, q.room, middle(q.rect)) })).map(({ q, room }) => (room === q.room ? q : { ...q, room }));
    r.bulkheads = v.bulkheads.map((b) => ({ ...b, room: roomFor(r, b.room, middle(b.rect)) }));
    r.lights = v.lights.flatMap((l) => {
      const rooms = l.points.map((p) => roomFor(r, l.room, p));
      // The points of a light can now be in two rooms, but it is still one light: that of the room with most of them
      const [room] = [...new Set(rooms)].sort((a, b) => rooms.filter((q) => q === b).length - rooms.filter((q) => q === a).length);
      return !room || room === l.room ? [l] : [{ ...l, room }];
    });
    r.entrance = r.rooms.some((z) => z.id === v.entrance) ? v.entrance : roomFor(r, v.entrance, v.rooms.find((z) => z.id === v.entrance)?.view.pos ?? v.framing.center);
  }
  if (v.drawing) Object.assign(r, shellFrom(r));
  if (made.size > 30) made.delete(made.keys().next().value!);
  made.set(key, r);
  return r;
}

// --- A home that is being drawn ---

/** The rectangles a polygon is made of, in strips. One with slanted sides is only roughly so. */
function stripsOf(poly: Point[]): Rect[] {
  const zs = cutsOf(poly.map((p) => p[1]));
  return zs.slice(1).flatMap((z1, i) => {
    const z = (zs[i] + z1) / 2;
    const xs = poly.flatMap((a, j) => {
      const b = poly[(j + 1) % poly.length];
      return (a[1] > z) === (b[1] > z) ? [] : [mm(a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]))];
    }).sort((a, b) => a - b);
    return Array.from({ length: xs.length / 2 }, (_, j): Rect => [xs[2 * j], zs[i], xs[2 * j + 1], z1]);
  });
}
/** What goes around the walls of a home that is being drawn: which walls are outer ones, the floor and the roof, and how far it all goes */
export function shellFrom(v: Home): Partial<Home> {
  if (!v.walls.length) return { slab: [], roof: [] };
  const outside = (p: Point) => !v.rooms.some((z) => inside(p, z.polygon)) && !v.walls.some((q) => inWall(p, q));
  const walls = v.walls.map((m): Wall => {
    if (m.type !== 'partition' && m.type !== 'facade') return m;
    // A point or two at an end do not make it one
    const type = beside(m, 0.06).some((side) => side.filter(outside).length > 2) ? 'facade' : 'partition';
    return type === m.type ? m : { ...m, type };
  });
  const roof = [...walls.map((m) => m.rect), ...v.rooms.flatMap((z) => stripsOf(z.polygon))];
  // Under the terraces there is floor too, with the sky over them
  const slab = [...roof, ...v.terraces.flatMap((z) => stripsOf(z.polygon))];
  const [x0, z0, x1, z1] = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...slab.map((r) => r[i])));
  return {
    walls, slab, roof,
    framing: { center: [mm((x0 + x1) / 2), mm((z0 + z1) / 2)], outline: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] },
    map: [x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5].map(mm) as Rect,
  };
}

// --- What cannot be ---

/** What is open in a wall and would be left out of it */
const cutOff = (m: Wall) => (m.openings ?? []).filter((h) => m.arc || h.from < m.rect[along(m)] - EPS || h.to > m.rect[along(m) + 2] + EPS).map((h) => t('it bumps into: {0}', (h.name ?? h.id).toLowerCase()));

/** How much of the end of a wall can be inside another one, in metres */
const JOINT = 0.6;
/** Whether a wall, along its length, is inside another one: not at all, only at its ends, or further */
function into(m: Wall, q: Wall): 'no' | 'ends' | 'through' {
  const a = m.arc;
  const length = a ? ((a.to - a.from) * middleOf(a)) / 57.2958 : m.rect[along(m) + 2] - m.rect[along(m)];
  const n = Math.max(4, Math.ceil(length / 0.02));
  const half = a ? (a.outer - a.inner) / 2 : (m.rect[3 - along(m)] - m.rect[1 - along(m)]) / 2;
  const lines = beside(m, -Math.min(0.006, half / 2), length / n);
  const hits = lines[0].map((p, i) => [p, lines[1][i], [(p[0] + lines[1][i][0]) / 2, (p[1] + lines[1][i][1]) / 2] as Point].some((u) => inWall(u, q, 0.001)));
  if (!hits.includes(true)) return 'no';
  const most = JOINT / (length / hits.length);
  const first = hits.indexOf(false);
  const last = hits.lastIndexOf(false);
  if (first < 0 || first > most || hits.length - 1 - last > most) return 'through';
  return hits.slice(first, last + 1).includes(true) ? 'through' : 'ends';
}
/** Whether two walls are one on top of the other. A curve goes a little into those it ends at, and a straight one into the curve where it ends. */
const clashes = (m: Wall, q: Wall) => {
  if (!m.arc && !q.arc) return doOverlap(m.rect, q.rect);
  if (!doOverlap(m.rect, q.rect)) return false;
  const both = [into(m, q), into(q, m)];
  return !both.includes('ends') && both.includes('through');
};
/** The edges at both ends of a wall */
function endsOfWall(m: Wall): Point[][] {
  if (m.arc) return [endOfArc(m.arc, m.arc.from), endOfArc(m.arc, m.arc.to)];
  const k = along(m);
  const [low, high] = [m.rect[1 - k], m.rect[3 - k]];
  return [m.rect[k], m.rect[k + 2]].map((u) => [low + 0.002, (low + high) / 2, high - 0.002].map((o): Point => (k === 0 ? [u, o] : [o, u])));
}

/** Reasons why the walls of a home, changed from `v`, cannot be like that */
function faults(v: Home, plan: WallWork): string[] {
  const walls = wallsOf(v, plan);
  const before = new Map(v.walls.map((m) => [m.id, m]));
  /** The openings of the home, where the plan has them */
  const placed = (m: Wall): Wall => ({ ...m, openings: m.openings?.map((h) => { const { from = h.from, to = h.to } = plan.openings?.[h.id] ?? {}; return { ...h, from, to }; }) });
  const changed = walls.filter((m) => !before.has(m.id) || !sameWall(before.get(m.id)!, m));
  const r: string[] = [];
  const isIn = (p: Point) => v.rooms.some((z) => !z.shared && inside(p, z.polygon)) || v.walls.some((q) => !fixedWall(v, q.id) && inWall(p, q, -0.021));
  for (const m of changed) {
    const others = walls.filter((q) => q !== m);
    if (!m.arc && m.rect[along(m) + 2] - m.rect[along(m)] < SHORTEST - EPS) r.push(t('the wall would be too short'));
    if (others.some((q) => clashes(m, q))) r.push(t('there is another wall there'));
    // Where a curve meets another wall, all of its end goes into it
    for (const edge of endsOfWall(m)) {
      const [some, all] = endIn(edge, m.arc ? others : others.filter((q) => q.arc));
      if (some && !all && !endIn(edge, others, -EPS)[1]) r.push(t('it is too curved to meet the other wall'));
    }
    // All of it inside the home, where there is a room or there was a wall that can be moved
    const wide = m.arc ? m.arc.outer - m.arc.inner : m.rect[3 - along(m)] - m.rect[1 - along(m)];
    const n = Math.max(3, Math.ceil(wide / 0.1));
    const lines = Array.from({ length: n }, (_, i) => beside(m, -((i + 0.5) * wide) / n)[0]);
    if (!v.drawing && lines.flat().some((p) => !isIn(p) && !(m.arc && others.some((q) => inWall(p, q))))) r.push(t('it has to stay inside the home'));
    r.push(...cutOff(placed(m)));
    if (v.fixtures.filter(isStairs).some((q) => fixtureRects(q).some((s) => wallRects(m).some((w) => doOverlap(w, s))))) r.push(t('it bumps into: {0}', t('stairs')));
  }
  if (r.length || !(changed.length || walls.length !== v.walls.length || Object.keys(plan.limits ?? {}).length)) return [...new Set(r)];
  const parts = partsOf(v, walls, plan.limits);
  if (parts.some((p) => p.holed && !p.whole && parts.some((q) => q !== p && inside(q.spot, p.polygon)))) r.push(t('a room would be left in the middle of another one'));
  if (parts.some((p) => !p.whole && p.surface < SMALLEST)) r.push(t('there would be a room that is too small'));
  return [...new Set(r)];
}

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000;
const ID = /^[a-z0-9][\w.-]{0,79}$/i;
/** Of what a file says about walls and rooms, what is right. Those of the outside are not of a plan, wherever they come from, and walls that do not fit go away all together. */
export function cleanWalls(x: WallWork, v: Home, longest: number): WallWork {
  const own = new Map(v.walls.map((m) => [m.id, m]));
  const walls: Record<string, WallPlace> = {};
  for (const [id, w] of Object.entries(x.walls ?? {}).slice(0, 200)) {
    if (!w || !ID.test(id) || fixedWall(v, id)) continue;
    if (w.removed === true) {
      if (own.has(id)) walls[id] = { removed: true };
      continue;
    }
    const m = own.get(id);
    let next: Wall;
    if (w.arc) {
      const { center, inner, outer, from, to } = w.arc;
      if (!isArc(w.arc) || ![...center, inner, outer].every(isNumber) || outer - inner < THICKNESS[0] - EPS || outer - inner > THICKNESS[1] + 0.2) continue;
      next = placedAt(m ?? { id, type: 'partition', rect: [0, 0, 0, 0] }, { arc: { center: [center[0], center[1]], inner, outer, from, to } });
    } else {
      if (!Array.isArray(w.rect) || w.rect.length !== 4 || !w.rect.every(isNumber)) continue;
      const rect = w.rect.map(mm) as Rect;
      const sides = [rect[2] - rect[0], rect[3] - rect[1]];
      if (Math.min(...sides) < (m ? 0.02 : THICKNESS[0] - EPS) || Math.min(...sides) > THICKNESS[1] + 0.2 || (m?.openings?.length && axisOf(m) !== axisOf({ ...m, rect }))) continue;
      next = placedAt(m ?? { id, type: 'partition', rect }, { rect });
    }
    if (!m || !sameWall(m, next)) walls[id] = placeOf(next);
  }
  const limits: Record<string, LimitPlace> = {};
  for (const [id, l] of Object.entries(x.limits ?? {}).slice(0, 200)) {
    if (!l || !ID.test(id) || !Array.isArray(l.line) || l.line.length !== 4 || !l.line.every(isNumber)) continue;
    const line = l.line.map(mm) as Rect;
    const [w, h] = [line[2] - line[0], line[3] - line[1]];
    if (Math.min(w, h) !== 0 || Math.max(w, h) < SHORTEST - EPS) continue;
    limits[id] = { line, ...(l.removed === true && { removed: true }) };
  }
  if (Object.keys(walls).length + Object.keys(limits).length && faults(v, { walls, limits, openings: x.openings }).length) for (const all of [walls, limits]) for (const id of Object.keys(all)) delete all[id];
  const rooms: Record<string, RoomPlace> = {};
  const some = Object.keys(walls).length + Object.keys(limits).length > 0;
  const zones = new Map([...v.rooms, ...v.terraces].filter((z) => !z.shared).map((z) => [z.id, z]));
  for (const [id, p] of Object.entries(x.rooms ?? {}).slice(0, 200)) {
    if (!p || !ID.test(id)) continue;
    const z = zones.get(id);
    const name = typeof p.name === 'string' ? p.name.trim().slice(0, longest) : '';
    const at = some && Array.isArray(p.at) && p.at.length === 2 && p.at.every(isNumber) ? ([p.at[0], p.at[1]] as Point) : undefined;
    const from = !z && typeof p.from === 'string' && v.rooms.some((q) => q.id === p.from && !q.shared) ? p.from : undefined;
    if (!z && !(at && (from || v.drawing))) continue;
    const place = { ...(name && name !== z?.name && { name }), ...(at && (v.drawing || v.rooms.some((q) => q.id === (from ?? id))) && { at }), ...(from && { from }) };
    if (Object.keys(place).length) rooms[id] = place;
  }
  if (!some) return { rooms };
  // Every new room is written, and none that is not there
  const now = withWalls(v, { walls, limits, rooms }).rooms;
  for (const [id, p] of Object.entries(rooms)) if (p.from && !now.some((z) => z.id === id)) delete rooms[id];
  for (const z of now) if (z.from && !rooms[z.id]) rooms[z.id] = { name: z.name, at: heartOf(z.polygon), from: z.from };
  return { walls, limits, rooms };
}

// --- Changing them ---

/** Inner walls in line and one after another, as thick, which are the same wall in several pieces */
function runOf(all: Wall[], m: Wall, free: (q: Wall) => boolean, apart: (q: Wall) => boolean): Wall[] {
  const k = along(m);
  const run = [m];
  if (apart(m)) return run;
  for (let i = 0; i < run.length; i++) for (const q of all) {
    if (run.includes(q) || q.arc || !free(q) || apart(q) || along(q) !== k || !near(q.rect[1 - k], m.rect[1 - k]) || !near(q.rect[3 - k], m.rect[3 - k])) continue;
    if (near(q.rect[k], run[i].rect[k + 2]) || near(q.rect[k + 2], run[i].rect[k])) run.push(q);
  }
  return run;
}

/**
 * The walls once one of them has each face some metres further. Those that end at it, and the corners it makes, go with it. `apart`: the ones that go
 * on their own though they are in line with others, like the pieces of a wall that has been split. Between those a piece of wall fills the gap.
 */
export function pushed(all: Wall[], id: string, [d0, d1]: [number, number], free: (m: Wall) => boolean, apart: (m: Wall) => boolean = () => false): Wall[] {
  const m = all.find((q) => q.id === id)!;
  const run = runOf(all, m, free, apart);
  const k = along(m);
  const o = (1 - k) as 0 | 1;
  const [low, high] = [m.rect[o], m.rect[o + 2]];
  const rects = new Map(all.map((q) => [q, [...q.rect] as Rect]));
  for (const q of run) {
    rects.get(q)![o] = mm(low + d0);
    rects.get(q)![o + 2] = mm(high + d1);
  }
  const ends = [Math.min(...run.map((q) => q.rect[k])), Math.max(...run.map((q) => q.rect[k + 2]))];
  for (const u of all) {
    if (run.includes(u) || u.arc || !free(u)) continue;
    const r = rects.get(u)!;
    const meets = u.rect[k] < ends[1] - EPS && u.rect[k + 2] > ends[0] + EPS;
    // It ends at one of its faces
    if (meets && near(u.rect[o + 2], low)) r[o + 2] = mm(low + d0);
    else if (meets && near(u.rect[o], high)) r[o] = mm(high + d1);
    // Or it is the wall that ends at this one
    else if (near(u.rect[k + 2], ends[0]) || near(u.rect[k], ends[1])) {
      if (along(u) === k || u.rect[o] > high - EPS || u.rect[o + 2] < low + EPS) continue;
      /** Whether another wall needs the stretch it would leave */
      const needed = (a: number, b: number) => all.some((q) => q !== u && !run.includes(q) && !q.arc && q.rect[o] < b - EPS && q.rect[o + 2] > a + EPS && q.rect[k] < u.rect[k + 2] + EPS && q.rect[k + 2] > u.rect[k] - EPS);
      if (near(u.rect[o + 2], high) && (d1 > 0 || !needed(high + d1, high + 0.01))) r[o + 2] = mm(high + d1);
      else if (high + d1 > u.rect[o + 2]) r[o + 2] = mm(high + d1);
      if (near(u.rect[o], low) && (d0 < 0 || !needed(low - 0.01, low + d0))) r[o] = mm(low + d0);
      else if (low + d0 < u.rect[o]) r[o] = mm(low + d0);
    }
  }
  const next = all.map((q) => (q.arc || sameRect(q.rect, rects.get(q)!) ? q : { ...q, rect: rects.get(q)! }));
  // Another one in line with it that stays where it was
  for (const u of all) {
    if (run.includes(u) || u.arc || along(u) !== k || u.rect[o + 2] < low + EPS || u.rect[o] > high - EPS) continue;
    const i = near(u.rect[k], ends[1]) ? 0 : near(u.rect[k + 2], ends[0]) ? 1 : -1;
    const now = next.find((q) => q.id === u.id)!.rect;
    const [a, b] = [mm(low + d0), mm(high + d1)];
    if (i < 0 || (now[o] < b + EPS && now[o + 2] > a - EPS)) continue;
    const thick = now[o + 2] - now[o];
    // In the stretch of the one that stays, flush with its far face
    const [s, e] = i ? [now[k + 2] - thick, now[k + 2]] : [now[k], now[k] + thick];
    const [f, g] = now[o] >= b ? [b, now[o]] : [now[o + 2], a];
    if (i ? s < now[k] : e > now[k + 2]) continue;
    const rect = (k === 0 ? [s, f, e, g] : [f, s, g, e]).map(mm) as Rect;
    // The moved one goes on over the corner
    const mine = next.find((q) => run.some((r) => r.id === q.id) && near(q.rect[i ? k : k + 2], ends[i ? 0 : 1]));
    if (mine) {
      const longer = [...mine.rect] as Rect;
      longer[i ? k : k + 2] = mm(i ? s : e);
      next[next.indexOf(mine)] = { ...mine, rect: longer };
    }
    next.push({ id: newIn('wall', [...next.map((q) => q.id), ...all.map((q) => q.id)]), type: 'partition', rect });
  }
  // And back in line, it ends where the other one starts
  for (const own of run) {
    const i = next.findIndex((q) => q.id === own.id);
    const rect = [...next[i].rect] as Rect;
    for (const u of next) {
      if (u.id === own.id || u.arc || along(u) !== k || !doOverlap(rect, u.rect)) continue;
      const most = u.rect[o + 2] - u.rect[o] + EPS;
      if (rect[k + 2] - u.rect[k] <= most) rect[k + 2] = u.rect[k];
      else if (u.rect[k + 2] - rect[k] <= most) rect[k] = u.rect[k + 2];
    }
    if (!sameRect(rect, next[i].rect)) next[i] = { ...next[i], rect };
  }
  return next.filter((q) => q.arc || (q.rect[2] - q.rect[0] > EPS && q.rect[3] - q.rect[1] > EPS)).map((q) => {
    if (!q.arc || !free(q)) return q;
    // A curve that ends at it is drawn again from where it is now
    const { a, b, depth } = chordOf(q.arc, all.filter((u) => u !== q));
    const ends = [a, b].map((p): Point => {
      const on = run.find((u) => p[k] > u.rect[k] - EPS && p[k] < u.rect[k + 2] + EPS);
      const d = !on ? 0 : Math.abs(p[o] - low) < 0.006 ? d0 : Math.abs(p[o] - high) < 0.006 ? d1 : 0;
      return d ? (k === 0 ? [p[0], p[1] + d] : [p[0] + d, p[1]]) : p;
    });
    if (ends[0] === a && ends[1] === b) return q;
    const arc = bow(ends[0], ends[1], depth, q.arc.outer - q.arc.inner, next.filter((u) => u.id !== q.id));
    return arc ? asCurved(q, arc) : q;
  });
}

/** The walls without one of them. Where others met at it, one of them goes on up to the next, so that no gap is left between them. */
export function without(all: Wall[], id: string, free: (m: Wall) => boolean): Wall[] {
  const gone = all.find((m) => m.id === id)!;
  let rest = all.filter((m) => m !== gone);
  const k = along(gone);
  const o = (1 - k) as 0 | 1;
  const [low, high] = [gone.rect[o], gone.rect[o + 2]];
  for (const u of rest) {
    if (u.arc || !free(u) || along(u) !== o || u.rect[k] < gone.rect[k] - EPS || u.rect[k + 2] > gone.rect[k + 2] + EPS) continue;
    const before = near(u.rect[o + 2], low);
    if (!before && !near(u.rect[o], high)) continue;
    const gap = [...u.rect] as Rect;
    [gap[o], gap[o + 2]] = [low, high];
    const others = rest.filter((q) => q.id !== u.id);
    const wider = gap.map((n, i) => n + (i < 2 ? -0.01 : 0.01)) as Rect;
    if (others.some((q) => doOverlap(gap, q.rect)) || !others.some((q) => doOverlap(wider, q.rect))) continue;
    const rect = [...u.rect] as Rect;
    if (before) rect[o + 2] = high;
    else rect[o] = low;
    rest = rest.map((q) => (q.id === u.id ? { ...q, rect } : q));
  }
  return rest;
}
/** The walls with one that had been taken away. Those that had gone on through its place go back. */
export const withBack = (all: Wall[], own: Wall, original: Wall[]): Wall[] => [...all.map((m) => {
  const was = doOverlap(m.rect, own.rect) && original.find((q) => q.id === m.id);
  return was && !doOverlap(was.rect, own.rect) ? { ...m, rect: was.rect } : m;
}), own];

export interface WallEdit {
  /** What the plan says now of its walls and rooms. The rest of it does not change. */
  plan: Pick<PlanChanges, 'walls' | 'limits' | 'rooms'>;
  /** Reasons why it cannot be */
  problems: string[];
  /** The home with them */
  home: Home;
  /** Rooms that there were not */
  made: string[];
  /** Rooms that are now one, by the one that stays */
  joined: { id: string; gone: Zone[] }[];
}
/**
 * The plan of a home once its walls are other ones. `v` is the home as its files have it, `now` the same with what the plan already said and
 * `walls` those it has to have. Each room goes on being the one it was, as far as it is still there. `stays`: the one that gives its name if two of them join.
 */
export function editWalls(v: Home, now: Home, plan: WallWork | undefined, walls: Wall[], stays?: string): WallEdit {
  const before = new Map(v.walls.map((m) => [m.id, m]));
  const places: Record<string, WallPlace> = {};
  for (const m of walls) if (!before.has(m.id) || (!fixedWall(v, m.id) && !sameWall(before.get(m.id)!, m))) places[m.id] = placeOf(m);
  for (const m of v.walls) if (!walls.some((q) => q.id === m.id)) places[m.id] = { removed: true };
  const openings = plan?.openings;
  const limits = followed(now.walls, walls, plan?.limits);
  const problems = [...new Set([
    // Where its openings are now, which may not be where the home has them
    ...walls.filter((m) => !sameWall(now.walls.find((q) => q.id === m.id) ?? m, m)).flatMap(cutOff),
    ...faults(v, { walls: places, limits, openings }),
  ])];
  if (problems.length) return { plan: { walls: plan?.walls, limits: plan?.limits, rooms: plan?.rooms }, problems, home: now, made: [], joined: [] };
  const parts = partsOf(v, wallsOf(v, { walls: places, openings }), limits);
  const old = now.rooms.filter((z) => !z.shared);
  /** How much of each room there is now in each part, by points */
  const share = old.map((z) => {
    const all = pointsIn(z.polygon);
    return parts.map((p) => (all.filter((q) => inside(q, p.polygon)).length / Math.max(1, all.length)) * z.surface);
  });
  const names: (string | undefined)[] = parts.map(() => undefined);
  const joined: WallEdit['joined'] = [];
  // Each one stays in the part it has most in, and two of them do not go in the same one while there is another for either
  const holder = new Map<number, number>();
  const pairs = share.flatMap((l, j) => l.map((n, i) => ({ n, i, j }))).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const placed = (j: number) => [...holder.values()].includes(j);
  for (const { i, j } of pairs) if (!holder.has(i) && !placed(j)) holder.set(i, j);
  for (const { n, i, j } of pairs) {
    if (placed(j)) continue;
    const q = holder.get(i)!;
    const other = pairs.find((x) => x.j === q && !holder.has(x.i));
    if (!other || other.n + n <= share[q][i]) continue;
    holder.set(other.i, q);
    holder.set(i, j);
  }
  for (const [i, j] of holder) {
    const gone = old.filter((_, q) => !placed(q) && share[q].indexOf(Math.max(...share[q])) === i);
    const first = gone.find((z) => z.id === stays) ?? old[j];
    names[i] = first.id;
    if (gone.length) joined.push({ id: first.id, gone: [old[j], ...gone].filter((z) => z !== first) });
  }
  const used = new Set([...v.rooms, ...v.terraces, ...now.rooms].map((z) => z.id));
  const made: string[] = [];
  const from = new Map<string, string>();
  parts.forEach((p, i) => {
    if (names[i]) return void (now.rooms.find((z) => z.id === names[i])!.from && from.set(names[i]!, now.rooms.find((z) => z.id === names[i])!.from!));
    // One of the home that had gone comes back
    const back = v.rooms.find((z) => !z.shared && !names.includes(z.id) && (p.has.get(z.id) ?? 0) > z.surface * 0.5 && p.has.get(z.id)! > p.surface * 0.5);
    let id = back?.id;
    if (!id) {
      const origin = [...p.has].reduce((a, b) => (b[1] > a[1] ? b : a), [v.drawing ? '' : v.rooms.find((z) => !z.shared)!.id, 0] as [string, number])[0];
      if (origin) {
        let n = 2;
        while (used.has(`${origin}-${n}`)) n++;
        id = `${origin}-${n}`;
        from.set(id, origin);
      } else id = freeRoom(used);
    }
    used.add(id);
    names[i] = id;
    made.push(id);
  });
  const rooms: Record<string, RoomPlace> = {};
  for (const [id, { name, from: f }] of Object.entries(plan?.rooms ?? {})) if (name && (!f || names.includes(id))) rooms[id] = { name };
  const anchored = Object.keys(places).length + Object.keys(limits ?? {}).length > 0;
  // Only if they would not be found on their own is it written where each one is
  const alone = namesFor(parts, v, {});
  // Drawing, there may be nothing in the home to tell them apart by: each one says where it is
  const lost = !!v.drawing || parts.some((_, i) => alone[i].id !== names[i] || !!from.get(names[i]!));
  if (anchored && lost) parts.forEach((p, i) => {
    const id = names[i]!;
    const origin = from.get(id);
    rooms[id] = { ...(origin && { name: `${v.rooms.find((z) => z.id === origin)!.name} ${id.slice(origin.length + 1)}` }), ...rooms[id], at: heartOf(p.polygon), ...(origin && { from: origin }) };
  });
  const next = { walls: places, ...(limits && { limits }), rooms };
  return { plan: next, problems: [], home: withWalls(v, { ...next, openings }), made, joined };
}

// --- Where rooms meet with no wall ---

/** The limits that end at a wall that has moved, up to where it is now */
function followed(before: Wall[], after: Wall[], limits: WallWork['limits']): WallWork['limits'] {
  if (!limits) return limits;
  const now = new Map(after.map((m) => [m.id, m]));
  const gone = before.filter((m) => now.has(m.id) && !sameWall(m, now.get(m.id)!));
  if (!gone.length) return limits;
  return Object.fromEntries(Object.entries(limits).map(([id, l]) => {
    if (l.removed) return [id, l];
    const k = l.line[2] > l.line[0] ? 0 : 1;
    const c = l.line[1 - k];
    const at = (u: number): Point => (k === 0 ? [u, c] : [c, u]);
    const middle = (l.line[k] + l.line[k + 2]) / 2;
    const line = [...l.line] as Rect;
    for (const way of [-1, 1]) {
      const i = way < 0 ? k : k + 2;
      if (!gone.some((m) => inWall(at(l.line[i] + way * 0.01), m))) continue;
      for (let u = middle; Math.abs(u - middle) < 30; u += way * 0.005) {
        const m = after.find((q) => inWall(at(u), q));
        if (!m) continue;
        line[i] = m.arc ? mm(u) : m.rect[way < 0 ? k + 2 : k];
        break;
      }
    }
    return [id, line[k + 2] - line[k] < SHORTEST ? l : { line }];
  }));
}

export interface Limit {
  /** Of the plan. Without it, it is of the home. */
  id?: string;
  line: Rect;
  /** The rooms at its sides, if it divides any */
  rooms: string[];
}
const stretches = (from: number, to: number, taken: [number, number][]): [number, number][] => taken.reduce((all, [a, b]) => all.flatMap(([c, d]): [number, number][] => [[c, Math.min(d, a)], [Math.max(c, b), d]]).filter(([c, d]) => d - c > 0.05), [[from, to]] as [number, number][]);
/** The sides of a room along x (0) or z (1): where they are across, and from where to where they go */
const sidesAlong = (z: Zone, k: 0 | 1) => z.polygon.map((p, i) => [p, z.polygon[(i + 1) % z.polygon.length]]).filter(([p, q]) => near(p[1 - k], q[1 - k]) && !near(p[k], q[k])).map(([p, q]) => ({ c: p[1 - k], a: Math.min(p[k], q[k]), b: Math.max(p[k], q[k]) }));
/** Where the rooms of a home meet with no wall between them, and the limits of its plan that do not divide anything yet */
export function limitsOf(now: Home, limits: WallWork['limits']): Limit[] {
  const rooms = now.rooms.filter((z) => !z.shared);
  const zoneAt = (p: Point) => rooms.find((z) => inside(p, z.polygon))?.id;
  const own = Object.entries(limits ?? {}).filter(([, l]) => !l.removed).map(([id, { line }]): Limit => {
    const k = line[2] > line[0] ? 0 : 1;
    // The two rooms that are longest at its sides
    const pairs = new Map<string, number>();
    for (let u = line[k] + 0.05; u < line[k + 2]; u += 0.1) {
      const [a, b] = [-0.03, 0.03].map((d) => zoneAt(k === 0 ? [u, line[1] + d] : [line[0] + d, u]));
      if (a && b && a !== b) pairs.set(`${a} ${b}`, (pairs.get(`${a} ${b}`) ?? 0) + 1);
    }
    const [most] = [...pairs].sort((a, b) => b[1] - a[1]);
    return { id, line, rooms: most ? most[0].split(' ') : [] };
  });
  const found: Limit[] = [];
  rooms.forEach((z, i) => rooms.slice(i + 1).forEach((q) => {
    for (const k of [0, 1] as const) for (const s of sidesAlong(z, k)) for (const r of sidesAlong(q, k)) {
      const [a, b] = [Math.max(s.a, r.a), Math.min(s.b, r.b)];
      if (!near(s.c, r.c) || b - a < 0.05) continue;
      const rect = (c: number, from: number, to: number) => (k === 0 ? [from, c, to, c] : [c, from, c, to]) as Rect;
      const taken = [...now.walls.filter((m) => !m.arc).map((m) => m.rect), ...own.map((l) => l.line)].filter((w) => w[1 - k] < s.c + EPS && w[3 - k] > s.c - EPS).map((w): [number, number] => [w[k], w[k + 2]]);
      for (const [from, to] of stretches(a, b, taken)) found.push({ line: rect(s.c, from, to), rooms: [z.id, q.id] });
    }
  }));
  return [...own, ...found];
}
/** The limits of a plan without one of them, or with it in another place */
export function withLimit(limits: WallWork['limits'], l: Limit, line?: Rect): Record<string, LimitPlace> {
  const r = { ...limits };
  if (l.id) delete r[l.id];
  else r[newIn('limit', Object.keys(r))] = { line: l.line, removed: true };
  if (line) r[l.id ?? newIn('limit', Object.keys(r))] = { line };
  return r;
}
/** The room with all those that open onto it, as if they were one */
export const openPart = (v: Home, id: string): Point[] | undefined => partsOf(v, v.walls, 'none').find((p) => p.has.has(id))?.polygon;

export interface Opened {
  walls: Wall[];
  limits?: WallWork['limits'];
  /** Doors and windows that were in what has been taken away */
  closed: string[];
}
/** What a plan has without what divides two rooms. Null if nothing that can be taken away does. `v`: the home as its files have it. */
export function openedUp(v: Home, now: Home, limits: WallWork['limits'], a: Zone, b: Zone): Opened | null {
  const free = (m: Wall) => !fixedWall(v, m.id);
  let { walls } = now;
  let some = false;
  const closed: string[] = [];
  for (const m of now.walls) {
    if (!free(m)) continue;
    const all = (m.openings ?? []).map((h) => h.id);
    if (m.arc) {
      const ids = new Set(besideWall(now, m).flat().map((z) => z.id));
      if (ids.size !== 2 || !ids.has(a.id) || !ids.has(b.id)) continue;
      some = true;
      closed.push(...all);
      walls = without(walls, m.id, free);
      continue;
    }
    const k = along(m);
    const faces = (z: Zone) => [m.rect[1 - k], m.rect[3 - k]].map((c) => sidesAlong(z, k).filter((s) => Math.abs(s.c - c) < 0.021));
    const [x, y] = [faces(a), faces(b)];
    const cuts = ([0, 1] as const).flatMap((i) => x[i].flatMap((s) => y[1 - i].map((r): [number, number] => [Math.max(s.a, r.a, m.rect[k]), Math.min(s.b, r.b, m.rect[k + 2])]))).filter(([c, d]) => d - c > 0.05).sort((c, d) => c[0] - d[0]);
    if (!cuts.length) continue;
    some = true;
    // What is left at its ends is only worth keeping if it is the wall of something else
    const others = [...now.rooms, ...now.terraces].filter((z) => z !== a && z !== b).flatMap((z) => faces(z).flat());
    const used = (c: number, d: number) => [...others, ...x.flat(), ...y.flat()].some((s) => Math.min(s.b, d) - Math.max(s.a, c) > 0.05);
    const kept = stretches(m.rect[k], m.rect[k + 2], cuts).filter(([c, d]) => used(c, d));
    if (!kept.length) {
      closed.push(...all);
      walls = without(walls, m.id, free);
      continue;
    }
    const within = ([c, d]: [number, number]) => (m.openings ?? []).filter((h) => h.from > c - EPS && h.to < d + EPS);
    // Only the piece that goes on being this wall can keep what is open in it
    const main = kept.reduce((c, d) => (within(d).length > within(c).length ? d : c));
    const stay = within(main);
    closed.push(...all.filter((id) => !stay.some((h) => h.id === id)));
    const piece = ([c, d]: [number, number]) => (k === 0 ? [c, m.rect[1], d, m.rect[3]] : [m.rect[0], c, m.rect[2], d]) as Rect;
    walls = walls.flatMap((q) => (q.id === m.id ? [{ ...q, rect: piece(main), ...(q.openings && { openings: stay }) }] : [q]));
    for (const s of kept) if (s !== main) walls = [...walls, { id: newIn('wall', [...v.walls, ...walls].map((q) => q.id)), type: 'partition', rect: piece(s) }];
  }
  let rest = limits;
  for (const l of limitsOf(now, limits)) if (l.rooms.includes(a.id) && l.rooms.includes(b.id)) {
    some = true;
    rest = withLimit(rest, l);
  }
  return some ? { walls, limits: rest, closed } : null;
}

/** A name for a new wall or opening */
export const newIn = (kind: string, taken: Iterable<string>) => {
  const all = new Set(taken);
  let n = 1;
  while (all.has(`${kind}-${n}`)) n++;
  return `${kind}-${n}`;
};
/** How far each end of a wall can go until it meets another one */
export function reach(v: Home, m: Wall): [number, number] {
  const k = along(m);
  const o = (1 - k) as 0 | 1;
  const others = v.walls.filter((q) => q !== m && q.rect[o] < m.rect[o + 2] - EPS && q.rect[o + 2] > m.rect[o] + EPS);
  return [Math.max(-Infinity, ...others.filter((q) => q.rect[k + 2] < m.rect[k] + EPS).map((q) => q.rect[k + 2])), Math.min(Infinity, ...others.filter((q) => q.rect[k] > m.rect[k + 2] - EPS).map((q) => q.rect[k]))];
}
/** Whether another wall is at each end of one */
export const heldEnds = (v: Home, m: Wall): [boolean, boolean] => {
  const [a, b] = reach(v, m);
  return [near(a, m.rect[along(m)]), near(b, m.rect[along(m) + 2])];
};

/** The rooms at each side of a wall, the ones that take up most of it first */
export function besideWall(v: Home, m: Wall): Zone[][] {
  return beside(m, 0.06, 0.1).map((points) => {
    const found = new Map<Zone, number>();
    for (const p of points) {
      const z = [...v.rooms, ...v.terraces].find((q) => inside(p, q.polygon));
      if (z) found.set(z, (found.get(z) ?? 0) + 1);
    }
    return [...found].sort((a, b) => b[1] - a[1]).map(([z]) => z);
  });
}
/** The inner wall at each end of a measure that goes from one face to another, across `strip`, if it can be moved */
export function behindMeasure(v: Home, now: Home, { axis, from, a, strip }: { axis: 'x' | 'z'; from: number; a: number; strip: [number, number] }): { from: string | null; to: string | null } {
  const o = axis === 'x' ? 0 : 1;
  const at = (u: number, face: 0 | 2) => now.walls.find((m) => !m.arc && near(m.rect[o + face], u) && m.rect[1 - o] < strip[1] - EPS && m.rect[3 - o] > strip[0] + EPS && along(m) !== o && !fixedWall(v, m.id))?.id ?? null;
  return { from: at(from, 2), to: at(a, 0) };
}
/** Whether an opening is the only way into the home on its floor */
export const onlyWayIn = (v: Home, id: string) => {
  const ways = v.walls.flatMap((m) => (m.openings ?? []).filter((h) => h.type === 'entrance' || h.type === 'gate'));
  return ways.some((h) => h.id === id) && ways.length === 1 && !v.fixtures.some(isStairs);
};
