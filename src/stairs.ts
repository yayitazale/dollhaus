import { inWall } from './curves';
import { envelope, fromRect, inside, type Outline } from './geometry';
import type { Fixture, Home, Point, Rect, Wall } from './types';

/** Height of a step when nobody says how many there are */
const RISER = 0.18;
/** Thickness of the flight under each step */
export const FLIGHT = 0.2;

/** Point of the line someone follows when climbing, with the height they are at */
export interface Rung {
  at: Point;
  y: number;
}
/** A staircase, in local or in plan coordinates */
export interface Stairs {
  /** What it takes on the floor */
  parts: Rect[];
  /** The same as a single outline, in order */
  outline: Outline;
  treads: { outline: Outline; y: number }[];
  /** From the foot to the floor above, along the middle */
  path: Rung[];
  /** Width of the flights */
  width: number;
  rise: number;
}

export const isStairs = (q: Fixture) => q.type === 'stairs' || q.type === 'stairwell';

/** As `equip` places them: from the coordinates of a fixture, with its back at z = 0, to those of the plan */
export function toPlan({ rect: [x0, z0, x1, z1], front }: Pick<Fixture, 'rect' | 'front'>): (p: Point) => Point {
  return { S: ([x, z]: Point): Point => [x0 + x, z0 + z], N: ([x, z]: Point): Point => [x1 - x, z1 - z], E: ([x, z]: Point): Point => [x0 + z, z1 - x], W: ([x, z]: Point): Point => [x1 - z, z0 + x] }[front];
}
/** And back */
export function toLocal({ rect: [x0, z0, x1, z1], front }: Pick<Fixture, 'rect' | 'front'>): (p: Point) => Point {
  return { S: ([x, z]: Point): Point => [x - x0, z - z0], N: ([x, z]: Point): Point => [x1 - x, z1 - z], E: ([x, z]: Point): Point => [z1 - z, x - x0], W: ([x, z]: Point): Point => [z - z0, x1 - x] }[front];
}
export const localSize = ({ rect: [x0, z0, x1, z1], front }: Pick<Fixture, 'rect' | 'front'>): [number, number] => (front === 'E' || front === 'W' ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0]);

/** Quarter or half turn on a landing, so that nobody turns on the spot */
const bend = (c: Point, rx: number, rz: number, from: number, to: number, y: number): Rung[] =>
  Array.from({ length: 9 }, (_, i) => {
    const a = from + ((to - from) * i) / 8;
    return { at: [c[0] + rx * Math.cos(a), c[1] - rz * Math.sin(a)] as Point, y };
  });

/**
 * A staircase in local coordinates: x from left to right as seen by whoever is about to climb, z from the back (0) to the foot.
 * It is drawn turning right; turning left is its mirror image.
 */
export function localStairs(q: Fixture): Stairs {
  const [w, d] = localSize(q);
  const rise = (q.rise as number | undefined) ?? 2.8;
  const n = Math.max(3, (q.steps as number | undefined) ?? Math.round(rise / RISER));
  const r = rise / n;
  const treads: Stairs['treads'] = [];
  /** Steps of a straight flight, from a point and in a direction */
  const flight = (box: (a: number, b: number) => Rect, long: number, count: number, first: number) => {
    for (let i = 0; i < count; i++) treads.push({ outline: fromRect(box((long * i) / count, (long * (i + 1)) / count)), y: first + i * r });
  };
  let s: Omit<Stairs, 'treads' | 'rise'>;
  if (q.shape === 'l') {
    const f = Math.min((q.width as number | undefined) ?? 0.9, w - 0.3, d - 0.3);
    const [one, two] = [d - f, w - f];
    const a = Math.min(n - 3, Math.max(1, Math.round(((n - 2) * one) / (one + two))));
    const landing = (a + 1) * r;
    flight((p, t) => [0, d - t, f, d - p], one, a, r);
    treads.push({ outline: fromRect([0, 0, f, f]), y: landing });
    flight((p, t) => [f + p, 0, f + t, f], two, n - 2 - a, landing + r);
    s = {
      parts: [[0, 0, f, d], [f, 0, w, f]], outline: [[0, 0], [w, 0], [w, f], [f, f], [f, d], [0, d]], width: f,
      path: [{ at: [f / 2, d], y: 0 }, ...bend([f, f], f / 2, f / 2, Math.PI, Math.PI / 2, landing), { at: [w, f / 2], y: rise }],
    };
  } else if (q.shape === 'u') {
    const f = Math.min((q.width as number | undefined) ?? w / 2 - 0.05, w / 2);
    const long = d - f;
    const a = Math.ceil((n - 2) / 2);
    const landing = (a + 1) * r;
    flight((p, t) => [0, d - t, f, d - p], long, a, r);
    treads.push({ outline: fromRect([0, 0, w, f]), y: landing });
    flight((p, t) => [w - f, f + p, w, f + t], long, n - 2 - a, landing + r);
    s = {
      parts: [[0, 0, w, d]], outline: fromRect([0, 0, w, d]), width: f,
      path: [{ at: [f / 2, d], y: 0 }, ...bend([w / 2, f], (w - f) / 2, f / 2, Math.PI, 0, landing), { at: [w - f / 2, d], y: rise }],
    };
  } else if (q.shape === 'spiral') {
    const R = Math.min(w, d) / 2;
    const turn = (((q.angle as number | undefined) ?? 270) * Math.PI) / 180;
    const at = (a: number, l: number): Point => [w / 2 + Math.sin(a) * l, d / 2 + Math.cos(a) * l];
    const post = 0.06;
    for (let i = 0; i < n - 1; i++) {
      const [a, b] = [(turn * i) / (n - 1), (turn * (i + 1)) / (n - 1)];
      treads.push({ outline: [at(a, post), at(a, R), at((a + b) / 2, R), at(b, R), at(b, post)], y: (i + 1) * r });
    }
    const line = R * 0.62;
    const k = 24;
    s = {
      parts: [[0, 0, w, d]], outline: fromRect([0, 0, w, d]), width: R,
      path: [{ at: at(0, R), y: 0 }, ...Array.from({ length: k + 1 }, (_, i) => ({ at: at((turn * i) / k, line), y: (rise * i) / k })), { at: at(turn, R), y: rise }],
    };
  } else {
    flight((p, t) => [0, d - t, w, d - p], d, n - 1, r);
    s = { parts: [[0, 0, w, d]], outline: fromRect([0, 0, w, d]), width: w, path: [{ at: [w / 2, d], y: 0 }, { at: [w / 2, 0], y: rise }] };
  }
  const right: Stairs = { ...s, treads, rise };
  if (q.toward !== 'left') return right;
  const flip = ([x, z]: Point): Point => [w - x, z];
  return {
    ...right,
    parts: right.parts.map(([x0, z0, x1, z1]) => [w - x1, z0, w - x0, z1]),
    outline: right.outline.map(flip),
    treads: right.treads.map((t) => ({ ...t, outline: t.outline.map(flip) })),
    path: right.path.map((p) => ({ ...p, at: flip(p.at) })),
  };
}

/** The same staircase where it is in the house */
export function stairsOf(q: Fixture): Stairs {
  const s = localStairs(q);
  const p = toPlan(q);
  return {
    ...s,
    parts: s.parts.map((r) => envelope(fromRect(r).map(p))),
    outline: s.outline.map(p),
    treads: s.treads.map((t) => ({ ...t, outline: t.outline.map(p) })),
    path: s.path.map((x) => ({ ...x, at: p(x.at) })),
  };
}

/** What a fixture takes on the floor: a staircase that turns leaves its inner corner free */
export const fixtureRects = (q: Fixture): Rect[] => (isStairs(q) ? stairsOf(q).parts : [q.rect]);
/** Holes stairs leave: in the floor of the storey they reach, and in the ceiling of the one they leave from */
export const holes = (v: Home, type: 'stairs' | 'stairwell'): Rect[] => v.fixtures.filter((q) => q.type === type).flatMap(fixtureRects);

/** Where someone stands before the first step, or after the last one */
export function landing({ path }: Stairs, end: 'foot' | 'top', far = 0.35): Point {
  const [a, b] = end === 'foot' ? [path[1].at, path[0].at] : [path[path.length - 2].at, path[path.length - 1].at];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [b[0] + ((b[0] - a[0]) / l) * far, b[1] + ((b[1] - a[1]) / l) * far];
}

export const pathLength = (path: Rung[]) => path.reduce((t, p, i) => (i ? t + Math.hypot(p.at[0] - path[i - 1].at[0], p.at[1] - path[i - 1].at[1]) : 0), 0);
/** Place, height and direction of travel at a distance from the foot */
export function along(path: Rung[], s: number): Rung & { dir: Point } {
  let i = 1;
  for (; ; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const l = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
    if (s > l && i < path.length - 1) {
      s -= l;
      continue;
    }
    // Before the foot and after the top, it goes on straight at the same height
    const k = s / l;
    const up = Math.min(1, Math.max(0, k));
    return { at: [a.at[0] + (b.at[0] - a.at[0]) * k, a.at[1] + (b.at[1] - a.at[1]) * k], y: a.y + (b.y - a.y) * up, dir: [(b.at[0] - a.at[0]) / l, (b.at[1] - a.at[1]) / l] };
  }
}

/** Height of the climb at the point of its line nearest to another one */
function heightAt(path: Rung[], [x, z]: Point): number {
  let best = { d: Infinity, y: 0 };
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const [dx, dz] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
    const k = Math.min(1, Math.max(0, ((x - a.at[0]) * dx + (z - a.at[1]) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(a.at[0] + dx * k - x, a.at[1] + dz * k - z);
    if (d < best.d - 1e-6) best = { d, y: a.y + (b.y - a.y) * k };
  }
  return best.y;
}

/** Splits the sides of an outline into short pieces and leaves those that `keep` accepts. `out` is the direction away from it. */
export function sidePieces(outline: Outline, keep: (middle: Point, out: Point) => boolean, long = 0.1): [Point, Point][] {
  const r: [Point, Point][] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) return;
    const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const side: Point = [dz, -dx];
    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const out: Point = inside([mid[0] + side[0] * 0.01, mid[1] + side[1] * 0.01], outline) ? [-side[0], -side[1]] : side;
    const n = Math.max(1, Math.round(l / long));
    let open: Point | null = null;
    for (let k = 0; k <= n; k++) {
      const at = (t: number): Point => [a[0] + dx * l * t, a[1] + dz * l * t];
      const yes = k < n && keep(at((k + 0.5) / n), out);
      if (yes && !open) open = at(k / n);
      if (!yes && open) {
        r.push([open, at(k / n)]);
        open = null;
      }
    }
  });
  return r;
}
const againstWall = (walls: Wall[], [x, z]: Point, [dx, dz]: Point) => walls.some((m) => inWall([x + dx * 0.08, z + dz * 0.08], m));

/** Sides of a stairwell that need a railing: neither against a wall nor where you step out */
export function wellRailings(q: Fixture, v: Home): [Point, Point][] {
  const s = stairsOf(q);
  const top = s.path[s.path.length - 1].at;
  const way = q.shape === 'spiral' ? 0.45 : s.width / 2;
  const before = landing(s, 'top', 0.1);
  const exit: Point = [(before[0] - top[0]) / 0.1, (before[1] - top[1]) / 0.1];
  // Nor where the stairs to the next floor start, if they are right above these
  const feet = v.fixtures.filter((x) => x.type === 'stairs').map(stairsOf).map(({ path, width }) => ({ at: path[0].at, half: width / 2 }));
  const starts = (p: Point) => feet.some(({ at, half }) => Math.hypot(p[0] - at[0], p[1] - at[1]) < half);
  return sidePieces(s.outline, (p, out) => !starts(p) && !(out[0] * exit[0] + out[1] * exit[1] > 0.9 && Math.hypot(p[0] - top[0], p[1] - top[1]) < way) && !againstWall(v.walls, p, out));
}

/** Sides of the steps in the air, with their height: where the handrail goes */
export function openSides(q: Fixture, v: Home): { a: Point; b: Point; ya: number; yb: number }[] {
  const s = stairsOf(q);
  const within = (p: Point) => s.treads.some((t) => inside(p, t.outline));
  const { path } = s;
  const [foot, top] = [path[0].at, path[path.length - 1].at];
  return s.treads.flatMap(({ outline }) =>
    sidePieces(outline, ([x, z], [dx, dz]) => {
      if (within([x + dx * 0.03, z + dz * 0.03]) || againstWall(v.walls, [x, z], [dx, dz])) return false;
      // The first riser and the way out are left free
      const across = (p: Point, q: Point) => Math.abs((p[0] - q[0]) * dx + (p[1] - q[1]) * dz) < 0.02 && Math.hypot(p[0] - q[0], p[1] - q[1]) < (q === foot || q === top ? s.width / 2 + 0.01 : 0);
      return !across([x, z], foot) && !across([x, z], top);
    }, 0.5)
      .map(([a, b]) => ({ a, b, ya: heightAt(path, a), yb: heightAt(path, b) })));
}
