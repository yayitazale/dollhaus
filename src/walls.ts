import { area, axisOf, doOverlap, inside } from './geometry';
import { inWall } from './curves';
import { t } from './i18n';
import { fixtureRects, isStairs } from './stairs';
import type { Home, Opening, OpeningPlace, PlanChanges, Point, Rect, Room, RoomPlace, Wall, WallPlace, Zone } from './types';

/**
 * Walls that are moved, made longer, added and taken away in the building work, and the rooms that come out of it. The home as its files have it
 * never changes: a plan says where its inner walls are, and everything else is worked out from there. The outside is the same in all the plans.
 */

const EPS = 0.003;
/** What a plan says of the walls, of what is open in them and of the rooms */
export type WallWork = Pick<PlanChanges, 'walls' | 'openings' | 'rooms'>;

/** Between which measurements a wall can be, in metres */
export const THICKNESS: [number, number] = [0.05, 0.5];
export const SHORTEST = 0.1;
/** What a new wall is made with */
const NEW_WALL = 0.1;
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

/** Why a wall of the home stays where it is: it is part of the outside, a pillar or a shaft, or it is beside a curve. Nothing if it can be changed. */
export type Fixed = 'outside' | 'building' | 'curved';
const known = new WeakMap<Home, Map<string, Fixed | null>>();
function fixedOnes(v: Home) {
  if (known.has(v)) return known.get(v)!;
  const why = (m: Wall): Fixed | null => {
    if (m.type === 'pillar' || m.type === 'shaft') return 'building';
    if (m.type !== 'partition') return 'outside';
    if (m.arc) return 'curved';
    const k = along(m);
    const [from, to] = [m.rect[k], m.rect[k + 2]];
    let r: Fixed | null = null;
    for (let u = from + 0.02; u < to; u += Math.min(0.1, Math.max(0.02, to - from - 0.04)))
      for (const o of [m.rect[1 - k] - 0.06, m.rect[3 - k] + 0.06]) {
        const p: Point = k === 0 ? [u, o] : [o, u];
        if (v.walls.some((q) => q !== m && inWall(p, q))) continue;
        const zone = v.rooms.find((z) => inside(p, z.polygon));
        if (!zone || zone.shared) return 'outside';
        if (isSlanted(zone)) r = 'curved';
      }
    return r;
  };
  known.set(v, new Map(v.walls.map((m) => [m.id, why(m)])));
  return known.get(v)!;
}
/** Why a wall cannot be changed in a plan. `v` is the home as its files have it: the ones it does not have are new. */
export const fixedWall = (v: Home, id: string): Fixed | null => fixedOnes(v).get(id) ?? null;
export const whyFixed = (why: Fixed) =>
  why === 'outside' ? t('It is part of the outside of the home, which is the same in all its plans.')
    : why === 'building' ? t('Pillars and shafts belong to the building, and stay where they are.')
      : t('It is beside a curved wall, and the web does not know yet how to work out that room again.');

// --- The rooms that come out ---

/** Coordinates in order, without those that are the same but for a hair */
const cutsOf = (all: number[]) => [...all].sort((a, b) => a - b).filter((n, i, r) => i === 0 || n - r[i - 1] > EPS);

interface Part {
  /** Which cells it has */
  cells: number[];
  polygon: Point[];
  /** Some wall is on its own in the middle */
  holed: boolean;
  surface: number;
  /** How much it has of each room of the home, in square metres */
  has: Map<string, number>;
  /** All of a room of the home, and nothing else */
  whole?: string;
}

/** The free space of the home with other walls inside, in the parts the walls leave */
function partsOf(v: Home, walls: Wall[]): Part[] {
  const rooms = v.rooms.filter((z) => !z.shared && !isSlanted(z));
  const before = new Map(v.walls.map((m) => [m.id, m]));
  const after = new Map(walls.map((m) => [m.id, m]));
  const fixed = v.walls.filter((m) => after.has(m.id) && sameRect(m.rect, after.get(m.id)!.rect));
  const gone = v.walls.filter((m) => !fixed.includes(m));
  const come = walls.filter((m) => !fixed.some((q) => q.id === m.id));
  // The faces of a room can be a hair away from those of its walls
  const freed = gone.map(({ rect: [a, b, c, d] }): Rect => [a - 0.02, b - 0.02, c + 0.02, d + 0.02]);
  const [xs, zs] = [0, 1].map((k) => cutsOf([...[...v.walls, ...come].filter((m) => !m.arc).flatMap((m) => [m.rect[k], m.rect[k + 2]]), ...freed.flatMap((r) => [r[k], r[k + 2]]), ...rooms.flatMap((z) => z.polygon.map((p) => p[k]))]));
  const [W, H] = [xs.length - 1, zs.length - 1];
  const middle = (i: number): Point => [(xs[i % W] + xs[(i % W) + 1]) / 2, (zs[Math.floor(i / W)] + zs[Math.floor(i / W) + 1]) / 2];
  const size = (i: number) => (xs[(i % W) + 1] - xs[i % W]) * (zs[Math.floor(i / W) + 1] - zs[Math.floor(i / W)]);
  const inR = ([x, z]: Point, r: Rect) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
  /** The room of the home each cell was in: its number, -1 if some wall that is no longer there took it, and -2 if it is not free */
  const was = new Int16Array(W * H);
  const free = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = middle(i);
    const room = rooms.findIndex((z) => inside(p, z.polygon));
    was[i] = room >= 0 ? room : freed.some((r) => inR(p, r)) && !fixed.some((m) => inWall(p, m)) && ![...v.terraces, ...v.rooms].some((z) => inside(p, z.polygon)) && gone.some((m) => inWall(p, m, -0.021)) ? -1 : -2;
    free[i] = Number(was[i] > -2 && !come.some((m) => inR(p, m.rect)));
  }
  // Where two rooms of the home open onto each other with no wall there is an edge that still divides them
  const edges = new Set<string>();
  /** The edge of a cell towards the next one, to the right or down */
  const next = (i: number, k: 0 | 1) => (k === 0 ? ((i % W) + 1 < W ? i + 1 : -1) : i + W < W * H ? i + W : -1);
  for (let i = 0; i < W * H; i++) for (const k of [0, 1] as const) {
    const j = next(i, k);
    if (j >= 0 && was[i] >= 0 && was[j] >= 0 && was[i] !== was[j]) edges.add(`${i}|${k}`);
  }
  // It follows the wall it ended at, if that one is now further away
  const moved = come.filter((m) => before.has(m.id));
  for (const edge of [...edges]) {
    const [i, k] = edge.split('|').map(Number) as [number, 0 | 1];
    const step = k === 0 ? W : 1;
    for (const s of [step, -step]) {
      const inGrid = (n: number) => n >= 0 && n < W * H && (k === 0 || Math.floor(n / W) === Math.floor(i / W));
      const more: string[] = [];
      let n = i + s;
      if (edges.has(`${n}|${k}`) || !inGrid(n) || !gone.some((m) => inWall(middle(n), m) || inWall(middle(next(n, k)), m))) continue;
      while (inGrid(n) && free[n] && free[next(n, k)]) {
        more.push(`${n}|${k}`);
        n += s;
      }
      if (more.length && inGrid(n) && moved.some((m) => inR(middle(n), m.rect) || inR(middle(next(n, k)), m.rect))) for (const e of more) edges.add(e);
    }
  }
  const seen = new Uint8Array(W * H);
  const parts: Part[] = [];
  const full = rooms.map((_, r) => was.reduce((n, q) => n + Number(q === r), 0));
  for (let start = 0; start < W * H; start++) {
    if (!free[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (let q = 0; q < cells.length; q++) {
      const i = cells[q];
      for (const [j, e] of [[next(i, 0), `${i}|0`], [next(i, 1), `${i}|1`], [i % W ? i - 1 : -1, `${i - 1}|0`], [i - W, `${i - W}|1`]] as [number, string][]) {
        if (j < 0 || !free[j] || seen[j] || edges.has(e)) continue;
        seen[j] = 1;
        cells.push(j);
      }
    }
    const has = new Map<string, number>();
    for (const i of cells) if (was[i] >= 0) has.set(rooms[was[i]].id, (has.get(rooms[was[i]].id) ?? 0) + size(i));
    const surface = cells.reduce((n, i) => n + size(i), 0);
    if (surface < SCRAP) continue;
    const only = was[start];
    const whole = only >= 0 && cells.length === full[only] && cells.every((i) => was[i] === only) ? rooms[only].id : undefined;
    const loops = whole ? [rooms[only].polygon] : outlineOf(cells, W, xs, zs);
    parts.push({ cells, polygon: loops[0], holed: loops.length > 1, surface, has, whole });
  }
  return parts;
}

/** The outline of some cells, the outer one first, without points in the middle of a side */
function outlineOf(cells: number[], W: number, xs: number[], zs: number[]): Point[][] {
  const own = new Set(cells);
  const from = new Map<string, [number, number][]>();
  const side = (a: [number, number], b: [number, number]) => from.set(a.join(), [...(from.get(a.join()) ?? []), b]);
  for (const i of cells) {
    const [x, z] = [i % W, Math.floor(i / W)];
    if (!own.has(i - W)) side([x, z], [x + 1, z]);
    if (x === W - 1 || !own.has(i + 1)) side([x + 1, z], [x + 1, z + 1]);
    if (!own.has(i + W)) side([x + 1, z + 1], [x, z + 1]);
    if (x === 0 || !own.has(i - 1)) side([x, z + 1], [x, z]);
  }
  const loops: Point[][] = [];
  while (from.size) {
    const start = [...from.keys()][0];
    const path: [number, number][] = [];
    let at = start.split(',').map(Number) as [number, number];
    let way: [number, number] = [0, 0];
    do {
      const ways = from.get(at.join())!;
      // Where two corners touch, it turns to the right, so as to stay in the same part
      const turn = (b: [number, number]) => way[0] * Math.sign(b[1] - at[1]) - way[1] * Math.sign(b[0] - at[0]);
      const b = ways.length > 1 ? ways.reduce((p, q) => (turn(q) > turn(p) ? q : p)) : ways[0];
      if (ways.length > 1) from.set(at.join(), ways.filter((q) => q !== b));
      else from.delete(at.join());
      way = [Math.sign(b[0] - at[0]), Math.sign(b[1] - at[1])];
      path.push(at);
      at = b;
    } while (at.join() !== start);
    const corners = path.filter((p, i) => {
      const [a, b] = [path[(i + path.length - 1) % path.length], path[(i + 1) % path.length]];
      return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
    });
    loops.push(corners.map(([x, z]): Point => [mm(xs[x]), mm(zs[z])]));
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

/** Which room each part is: the one with a point in it, the one of the home that has most of itself there or a new one */
function namesFor(parts: Part[], v: Home, places: Record<string, RoomPlace>): { id: string; from?: string }[] {
  const r: ({ id: string; from?: string } | undefined)[] = parts.map(() => undefined);
  const own = new Set(v.rooms.map((z) => z.id));
  const most = (p: Part) => [...p.has].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0] as [string, number])[0];
  const taken = new Set<string>();
  for (const [id, { at, from }] of Object.entries(places)) {
    if (!at || (!own.has(id) && !(from && own.has(from)))) continue;
    const i = parts.findIndex((p, j) => !r[j] && inside(at, p.polygon));
    if (i < 0) continue;
    r[i] = { id, ...(!own.has(id) && { from }) };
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
    const from = most(p) || v.rooms.find((z) => !z.shared)!.id;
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
function roomsOf(v: Home, walls: Wall[], places: Record<string, RoomPlace>): Room[] {
  const parts = partsOf(v, walls);
  const ids = namesFor(parts, v, places);
  const kept = new Map(v.rooms.map((z) => [z.id, z]));
  const made = parts.map(({ polygon, surface, whole }, i): Room => {
    const { id, from } = ids[i];
    const own = kept.get(from ?? id)!;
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
  const left = v.rooms.filter((z) => z.shared || isSlanted(z));
  // In the order of the home, and each new one after the one it was part of
  const order = new Map(v.rooms.map((z, i) => [z.id, i]));
  const rooms = [...left, ...made].sort((a, b) => order.get(a.from ?? a.id)! - order.get(b.from ?? b.id)! || Number(!!a.from) - Number(!!b.from) || (a.id < b.id ? -1 : 1));
  // Light is shared only where there is still no wall, and not through a room that also shares that of another
  return rooms.map((z) => {
    const own = kept.get(z.from ?? z.id)!;
    if (!own.lightsWith || (z === own && rooms.some((q) => q === kept.get(own.lightsWith!)))) return z;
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
const touches = (plan?: WallWork) => Object.keys(plan?.walls ?? {}).length > 0;
const opens = (plan?: WallWork) => Object.values(plan?.openings ?? {}).some((h) => h?.wall || h?.removed);

/** The walls of the home where a plan has them, each with its openings */
function wallsOf(v: Home, plan: WallWork): Wall[] {
  const { walls = {}, openings = {} } = plan;
  const own = new Set(v.walls.map((m) => m.id));
  const at = (id: string) => (fixedWall(v, id) ? undefined : walls[id]);
  return [
    ...v.walls.filter((m) => !at(m.id)?.removed).map((m): Wall => (at(m.id)?.rect ? { ...m, rect: at(m.id)!.rect! } : m)),
    ...Object.entries(walls).filter(([id, w]) => !own.has(id) && w?.rect && !w.removed).map(([id, w]): Wall => ({ id, type: 'partition', rect: w.rect! })),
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
  const key = JSON.stringify([plan.walls, touches(plan) && plan.rooms, Object.entries(plan.openings ?? {}).filter(([, h]) => h?.wall || h?.removed)]);
  if (!cache.has(v)) cache.set(v, new Map());
  const made = cache.get(v)!;
  if (made.has(key)) return made.get(key)!;
  const walls = wallsOf(v, plan);
  const r: Home = { ...v, walls };
  if (touches(plan)) {
    r.rooms = roomsOf(v, walls, plan.rooms ?? {});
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
  if (made.size > 30) made.delete(made.keys().next().value!);
  made.set(key, r);
  return r;
}

// --- What cannot be ---

/** What is open in a wall and would be left out of it */
const cutOff = (m: Wall) => (m.openings ?? []).filter((h) => h.from < m.rect[along(m)] - EPS || h.to > m.rect[along(m) + 2] + EPS).map((h) => t('it bumps into: {0}', (h.name ?? h.id).toLowerCase()));

/** Reasons why the walls of a home, changed from `v`, cannot be like that */
function faults(v: Home, plan: WallWork): string[] {
  const walls = wallsOf(v, plan);
  const before = new Map(v.walls.map((m) => [m.id, m]));
  /** The openings of the home, where the plan has them */
  const placed = (m: Wall): Wall => ({ ...m, openings: m.openings?.map((h) => { const { from = h.from, to = h.to } = plan.openings?.[h.id] ?? {}; return { ...h, from, to }; }) });
  const changed = walls.filter((m) => !before.has(m.id) || !sameRect(before.get(m.id)!.rect, m.rect));
  const r: string[] = [];
  const there = t('there is another wall there');
  for (const m of changed) {
    const k = along(m);
    const [a, b, c, d] = m.rect;
    if (m.rect[k + 2] - m.rect[k] < SHORTEST - EPS) r.push(t('the wall would be too short'));
    if (walls.some((q) => q !== m && (q.arc ? [[a, b], [c, b], [c, d], [a, d], [(a + c) / 2, (b + d) / 2]].some((p) => inWall(p as Point, q, 0.005)) : doOverlap(m.rect, q.rect)))) r.push(there);
    // All of it inside the home, where there is a room or there was a wall that can be moved
    const steps = (from: number, to: number) => {
      const n = Math.max(2, Math.ceil((to - from) / 0.1));
      return Array.from({ length: n }, (_, i) => from + ((i + 0.5) * (to - from)) / n);
    };
    const isIn = (p: Point) => v.rooms.some((z) => !z.shared && !isSlanted(z) && inside(p, z.polygon)) || v.walls.some((q) => !fixedWall(v, q.id) && inWall(p, q, -0.021));
    if (steps(a, c).some((x) => steps(b, d).some((z) => !isIn([x, z])))) r.push(t('it has to stay inside the home'));
    r.push(...cutOff(placed(m)));
    if (v.fixtures.filter(isStairs).some((q) => fixtureRects(q).some((s) => doOverlap(m.rect, s)))) r.push(t('it bumps into: {0}', t('stairs')));
  }
  if (r.length || !(changed.length || walls.length !== v.walls.length)) return [...new Set(r)];
  const parts = partsOf(v, walls);
  const holed = (l: Part[]) => l.filter((p) => p.holed).length;
  if (holed(parts) > holed(partsOf(v, v.walls))) r.push(t('a wall would be left on its own, without touching any other'));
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
    if (!Array.isArray(w.rect) || w.rect.length !== 4 || !w.rect.every(isNumber)) continue;
    const rect = w.rect.map(mm) as Rect;
    const sides = [rect[2] - rect[0], rect[3] - rect[1]];
    const m = own.get(id);
    if (Math.min(...sides) < (m ? 0.02 : THICKNESS[0] - EPS) || Math.min(...sides) > THICKNESS[1] + 0.2 || (m && axisOf(m) !== axisOf({ ...m, rect }))) continue;
    if (!m || !sameRect(m.rect, rect)) walls[id] = { rect };
  }
  if (Object.keys(walls).length && faults(v, { walls, openings: x.openings }).length) for (const id of Object.keys(walls)) delete walls[id];
  const rooms: Record<string, RoomPlace> = {};
  const some = Object.keys(walls).length > 0;
  const zones = new Map([...v.rooms, ...v.terraces].filter((z) => !z.shared).map((z) => [z.id, z]));
  for (const [id, p] of Object.entries(x.rooms ?? {}).slice(0, 200)) {
    if (!p || !ID.test(id)) continue;
    const z = zones.get(id);
    const name = typeof p.name === 'string' ? p.name.trim().slice(0, longest) : '';
    const at = some && Array.isArray(p.at) && p.at.length === 2 && p.at.every(isNumber) ? ([p.at[0], p.at[1]] as Point) : undefined;
    const from = !z && typeof p.from === 'string' && v.rooms.some((q) => q.id === p.from && !q.shared) ? p.from : undefined;
    if (!z && !(at && from)) continue;
    const place = { ...(name && name !== z?.name && { name }), ...(at && v.rooms.some((q) => q.id === (from ?? id)) && { at }), ...(from && { from }) };
    if (Object.keys(place).length) rooms[id] = place;
  }
  if (!some) return { rooms };
  // Every new room is written, and none that is not there
  const now = withWalls(v, { walls, rooms }).rooms;
  for (const [id, p] of Object.entries(rooms)) if (p.from && !now.some((z) => z.id === id)) delete rooms[id];
  for (const z of now) if (z.from && !rooms[z.id]) rooms[z.id] = { name: z.name, at: heartOf(z.polygon), from: z.from };
  return { walls, rooms };
}

// --- Changing them ---

/** Inner walls in line and one after another, as thick, which are the same wall in several pieces */
function runOf(all: Wall[], m: Wall, free: (q: Wall) => boolean): Wall[] {
  const k = along(m);
  const run = [m];
  for (let i = 0; i < run.length; i++) for (const q of all) {
    if (run.includes(q) || !free(q) || along(q) !== k || !near(q.rect[1 - k], m.rect[1 - k]) || !near(q.rect[3 - k], m.rect[3 - k])) continue;
    if (near(q.rect[k], run[i].rect[k + 2]) || near(q.rect[k + 2], run[i].rect[k])) run.push(q);
  }
  return run;
}

/** The walls once one of them has each face some metres further. Those that end at it, and the corners it makes, go with it. */
export function pushed(all: Wall[], id: string, [d0, d1]: [number, number], free: (m: Wall) => boolean): Wall[] {
  const m = all.find((q) => q.id === id)!;
  const run = runOf(all, m, free);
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
    if (run.includes(u) || !free(u)) continue;
    const r = rects.get(u)!;
    const meets = u.rect[k] < ends[1] - EPS && u.rect[k + 2] > ends[0] + EPS;
    // It ends at one of its faces
    if (meets && near(u.rect[o + 2], low)) r[o + 2] = mm(low + d0);
    else if (meets && near(u.rect[o], high)) r[o] = mm(high + d1);
    // Or it is the wall that ends at this one
    else if (near(u.rect[k + 2], ends[0]) || near(u.rect[k], ends[1])) {
      if (u.rect[o] > high - EPS || u.rect[o + 2] < low + EPS) continue;
      /** Whether another wall needs the stretch it would leave */
      const needed = (a: number, b: number) => all.some((q) => q !== u && !run.includes(q) && !q.arc && q.rect[o] < b - EPS && q.rect[o + 2] > a + EPS && q.rect[k] < u.rect[k + 2] + EPS && q.rect[k + 2] > u.rect[k] - EPS);
      if (near(u.rect[o + 2], high) && (d1 > 0 || !needed(high + d1, high + 0.01))) r[o + 2] = mm(high + d1);
      else if (high + d1 > u.rect[o + 2]) r[o + 2] = mm(high + d1);
      if (near(u.rect[o], low) && (d0 < 0 || !needed(low - 0.01, low + d0))) r[o] = mm(low + d0);
      else if (low + d0 < u.rect[o]) r[o] = mm(low + d0);
    }
  }
  return all.map((q) => (sameRect(q.rect, rects.get(q)!) ? q : { ...q, rect: rects.get(q)! }));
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
  plan: Pick<PlanChanges, 'walls' | 'rooms'>;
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
  for (const m of walls) if (!before.has(m.id) || (!fixedWall(v, m.id) && !sameRect(before.get(m.id)!.rect, m.rect))) places[m.id] = { rect: m.rect };
  for (const m of v.walls) if (!walls.some((q) => q.id === m.id)) places[m.id] = { removed: true };
  const openings = plan?.openings;
  const problems = [...new Set([
    // Where its openings are now, which may not be where the home has them
    ...walls.filter((m) => !sameRect((now.walls.find((q) => q.id === m.id) ?? m).rect, m.rect)).flatMap(cutOff),
    ...faults(v, { walls: places, openings }),
  ])];
  if (problems.length) return { plan: { walls: plan?.walls, rooms: plan?.rooms }, problems, home: now, made: [], joined: [] };
  const parts = partsOf(v, wallsOf(v, { walls: places, openings }));
  const old = now.rooms.filter((z) => !z.shared && !isSlanted(z));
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
      const origin = [...p.has].reduce((a, b) => (b[1] > a[1] ? b : a), [v.rooms.find((z) => !z.shared)!.id, 0] as [string, number])[0];
      let n = 2;
      while (used.has(`${origin}-${n}`)) n++;
      id = `${origin}-${n}`;
      from.set(id, origin);
    }
    used.add(id);
    names[i] = id;
    made.push(id);
  });
  const rooms: Record<string, RoomPlace> = {};
  for (const [id, { name, from: f }] of Object.entries(plan?.rooms ?? {})) if (name && (!f || names.includes(id))) rooms[id] = { name };
  const anchored = Object.keys(places).length > 0;
  // Only if they would not be found on their own is it written where each one is
  const alone = namesFor(parts, v, {});
  const lost = parts.some((_, i) => alone[i].id !== names[i] || !!from.get(names[i]!));
  if (anchored && lost) parts.forEach((p, i) => {
    const id = names[i]!;
    const origin = from.get(id);
    rooms[id] = { ...(origin && { name: `${v.rooms.find((z) => z.id === origin)!.name} ${id.slice(origin.length + 1)}` }), ...rooms[id], at: heartOf(p.polygon), ...(origin && { from: origin }) };
  });
  const next = { walls: places, rooms };
  return { plan: next, problems: [], home: withWalls(v, { ...next, openings }), made, joined };
}

/** A name for a new wall or opening */
export const newIn = (kind: string, taken: Iterable<string>) => {
  const all = new Set(taken);
  let n = 1;
  while (all.has(`${kind}-${n}`)) n++;
  return `${kind}-${n}`;
};
const NOT_OF = (rect: Rect, k: 0 | 1, u: number): Rect => (k === 0 ? [u, rect[1], u + NEW_WALL, rect[3]] : [rect[0], u, rect[2], u + NEW_WALL]);
/** Places for a new wall that goes across a room, from wall to wall, the most central ones first. `k`: 0 if it goes across the plan, from side to side, and 1 from top to bottom. */
export function acrossRoom(z: Zone, k: 0 | 1): Rect[] {
  const o = (1 - k) as 0 | 1;
  const cuts = cutsOf(z.polygon.map((p) => p[o]));
  const [start, end] = [cuts[0], cuts[cuts.length - 1]];
  const all: { rect: Rect; far: number }[] = [];
  for (let u = start + 0.4; u + NEW_WALL <= end - 0.4 + EPS; u += 0.05) {
    // Where the room goes on, on that line
    const lines = [u + 0.001, u + NEW_WALL - 0.001].map((q) => z.polygon.flatMap((p, i) => {
      const n = z.polygon[(i + 1) % z.polygon.length];
      return p[o] > q !== n[o] > q ? [p[k]] : [];
    }).sort((a, b) => a - b));
    for (let i = 0; i + 1 < lines[0].length; i += 2) {
      const [a, b] = [lines[0][i], lines[0][i + 1]];
      if (!lines[1].some((q, j) => j % 2 === 0 && near(q, a) && near(lines[1][j + 1], b))) continue;
      const rect = NOT_OF(k === 0 ? [a, 0, b, 0] : [0, a, 0, b], o, mm(u)).map(mm) as Rect;
      all.push({ rect, far: Math.abs(u + NEW_WALL / 2 - (start + end) / 2) - (b - a) * 0.2 });
    }
  }
  return all.sort((a, b) => a.far - b.far).map((x) => x.rect);
}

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
  const k = along(m);
  const r: Zone[][] = [];
  for (const o of [m.rect[1 - k] - 0.06, m.rect[3 - k] + 0.06]) {
    const found = new Map<Zone, number>();
    for (let i = 0; i < 40; i++) {
      const u = m.rect[k] + ((i + 0.5) * (m.rect[k + 2] - m.rect[k])) / 40;
      const p: Point = k === 0 ? [u, o] : [o, u];
      const z = [...v.rooms, ...v.terraces].find((q) => inside(p, q.polygon));
      if (z) found.set(z, (found.get(z) ?? 0) + 1);
    }
    r.push([...found].sort((a, b) => b[1] - a[1]).map(([z]) => z));
  }
  return r;
}
/** Which inner wall a measure can move, and which way: from one face to another, across `strip`. The one that is chosen goes first, and then the furthest one. */
export function behindMeasure(v: Home, now: Home, { axis, from, a, strip }: { axis: 'x' | 'z'; from: number; a: number; strip: [number, number] }, chosen?: string): { id: string; way: 1 | -1 } | null {
  const o = axis === 'x' ? 0 : 1;
  const at = (u: number, face: 0 | 2) => now.walls.filter((m) => !m.arc && near(m.rect[o + face], u) && m.rect[1 - o] < strip[1] - EPS && m.rect[3 - o] > strip[0] + EPS && along(m) !== o);
  const all = [...at(a, 0).map((m) => ({ id: m.id, way: 1 as const })), ...at(from, 2).map((m) => ({ id: m.id, way: -1 as const }))].filter((x) => !fixedWall(v, x.id));
  return all.find((x) => x.id === chosen) ?? all[0] ?? null;
}
/** Whether an opening is the only way into the home on its floor */
export const onlyWayIn = (v: Home, id: string) => {
  const ways = v.walls.flatMap((m) => (m.openings ?? []).filter((h) => h.type === 'entrance' || h.type === 'gate'));
  return ways.some((h) => h.id === id) && ways.length === 1 && !v.fixtures.some(isStairs);
};
