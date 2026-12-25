import type { Arc, Outline, Point, Rect, Wall } from './types';

/** Width of the strips a slanted outline is split into, for what only understands rectangles */
export const STRIP = 0.04;

/** A point of a curve. Angles are like the turn of an item: 0 is down the plan, 90 to the right. */
export const arcPoint = ({ center: [x, z] }: Arc, r: number, degrees: number): Point => {
  const a = (degrees * Math.PI) / 180;
  return [x + r * Math.sin(a), z + r * Math.cos(a)];
};
/** Angle at which an arc goes by a point, seen from its centre, or null if it does not get there */
export function arcAngle(a: Arc, [x, z]: Point): number | null {
  const g = (Math.atan2(x - a.center[0], z - a.center[1]) * 180) / Math.PI;
  const h = g + 360 * Math.ceil((a.from - g) / 360 - 1e-9);
  return h <= a.to + 1e-9 ? h : null;
}
/** Whether a point is inside a wall, straight or curved. `inset`: how far from its faces it has to be. */
export function inWall(p: Point, { rect: [x0, z0, x1, z1], arc }: Wall, inset = 0): boolean {
  if (p[0] <= x0 + inset || p[0] >= x1 - inset || p[1] <= z0 + inset || p[1] >= z1 - inset) return false;
  if (!arc) return true;
  const d = Math.hypot(p[0] - arc.center[0], p[1] - arc.center[1]);
  return d > arc.inner + inset && d < arc.outer - inset && arcAngle(arc, p) !== null;
}

/** Angles where the straight pieces of a curve meet */
export const arcSteps = (a: Arc) => Array.from({ length: a.steps + 1 }, (_, i) => a.from + ((a.to - a.from) * i) / a.steps);

const blocks = new WeakMap<Arc, Outline[]>();
/** A curved wall as blocks of four corners, one after another */
export function arcBlocks(a: Arc): Outline[] {
  if (!blocks.has(a)) {
    const angles = arcSteps(a);
    blocks.set(a, angles.slice(1).map((g, i) => [arcPoint(a, a.inner, angles[i]), arcPoint(a, a.outer, angles[i]), arcPoint(a, a.outer, g), arcPoint(a, a.inner, g)]));
  }
  return blocks.get(a)!;
}

const strips = new WeakMap<Arc, Rect[]>();
/** The same as rectangles that cover it, for walking and the camera. Each block is cut across the way it runs. */
export function arcRects(a: Arc): Rect[] {
  if (!strips.has(a)) strips.set(a, arcBlocks(a).flatMap((c) => {
    const [dx, dz] = [Math.abs(c[1][0] - c[2][0]), Math.abs(c[1][1] - c[2][1])];
    const k = dx > dz ? 0 : 1;
    const [u0, u1] = [Math.min(...c.map((p) => p[k])), Math.max(...c.map((p) => p[k]))];
    const n = Math.ceil((u1 - u0) / STRIP);
    return Array.from({ length: n }, (_, i): Rect => {
      const [s, e] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n];
      const [t0, t1] = across(c, k, s, e);
      return k ? [t0, s, t1, e] : [s, t0, e, t1];
    });
  }));
  return strips.get(a)!;
}
/** Between which coordinates an outline is, from `s` to `e` along the other axis */
function across(c: Outline, k: 0 | 1, s: number, e: number): [number, number] {
  const r = c.filter((p) => p[k] >= s && p[k] <= e).map((p) => p[1 - k]);
  c.forEach((p, i) => {
    const q = c[(i + 1) % c.length];
    for (const u of [s, e]) if (p[k] > u !== q[k] > u) r.push(p[1 - k] + ((q[1 - k] - p[1 - k]) * (u - p[k])) / (q[k] - p[k]));
  });
  return [Math.min(...r), Math.max(...r)];
}

/** What a wall takes up in plan, as rectangles */
export const wallRects = (m: Wall): Rect[] => (m.arc ? arcRects(m.arc) : [m.rect]);
/** The same with its real shape, in convex parts */
export const wallOutlines = (m: Wall): Outline[] => (m.arc ? arcBlocks(m.arc) : [[[m.rect[0], m.rect[1]], [m.rect[2], m.rect[1]], [m.rect[2], m.rect[3]], [m.rect[0], m.rect[3]]]]);

/** Whole outline of a wall, as the path of a drawing */
export function wallPath(m: Wall): string {
  const line = (p: Point[]) => p.map((q) => `${q[0].toFixed(4)} ${q[1].toFixed(4)}`).join('L');
  if (!m.arc) return `M${line(wallOutlines(m)[0])}Z`;
  const angles = arcSteps(m.arc);
  const [outer, inner] = [m.arc.outer, m.arc.inner].map((r) => angles.map((g) => arcPoint(m.arc!, r, g)));
  // A whole circle is two outlines, one inside the other and drawn the other way round
  if (m.arc.to - m.arc.from >= 360) return `M${line(outer)}ZM${line(inner.reverse())}Z`;
  return `M${line([...outer, ...inner.reverse()])}Z`;
}

/** Coordinates along a straight line of the plan (`axis` at `pos`) where it goes into or out of a curved wall */
export function arcCrossings({ center: [x, z], inner, outer, from, to, ...a }: Arc, axis: 'x' | 'z', pos: number): number[] {
  const [c, d] = axis === 'x' ? [x, pos - z] : [z, pos - x];
  const r = [inner, outer].flatMap((k) => (k > Math.abs(d) ? [c - Math.sqrt(k * k - d * d), c + Math.sqrt(k * k - d * d)] : []));
  // Its two ends
  for (const g of [from, to]) {
    const [p, q] = [inner, outer].map((k) => arcPoint({ center: [x, z], inner, outer, from, to, ...a }, k, g));
    const [i, j] = axis === 'x' ? [0, 1] : [1, 0];
    if (Math.abs(p[j] - q[j]) < 1e-9) {
      if (Math.abs(p[j] - pos) < 1e-6) r.push(p[i], q[i]);
      continue;
    }
    const t = (pos - p[j]) / (q[j] - p[j]);
    if (t >= 0 && t <= 1) r.push(p[i] + (q[i] - p[i]) * t);
  }
  return r;
}

const PAST = 100;
/** Takes out of some convex outlines the part where all the half-planes [a, b, c] have ax + bz + c > 0. What it does not touch stays whole. */
function takeOut(all: Outline[], planes: [number, number, number][]): Outline[] {
  return all.flatMap((p) => {
    const out: Outline[] = [];
    let left = p;
    for (const [a, b, c] of planes) {
      const over = ([x, z]: Point) => a * x + b * z + c;
      const part = (s: 1 | -1) => {
        const r: Outline = [];
        left.forEach((q, i) => {
          const n = left[(i + 1) % left.length];
          const [d, e] = [over(q) * s, over(n) * s];
          if (d >= -1e-9) r.push(q);
          if ((d > 1e-9 && e < -1e-9) || (d < -1e-9 && e > 1e-9)) r.push([q[0] + ((n[0] - q[0]) * d) / (d - e), q[1] + ((n[1] - q[1]) * d) / (d - e)]);
        });
        return wide(r) ? r : [];
      };
      const [goes, stays] = [part(-1), part(1)];
      if (goes.length) out.push(goes);
      left = stays;
      if (!left.length) return [p];
    }
    return out;
  });
}
/** What is left of some convex outlines after taking others away */
export const minus = (all: Outline[], gaps: Outline[]) => gaps.reduce((r, g) => {
  const inside: Point = [g.reduce((t, p) => t + p[0], 0) / g.length, g.reduce((t, p) => t + p[1], 0) / g.length];
  return takeOut(r, g.flatMap((p, i) => { const q = g[(i + 1) % g.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6 ? [] : [plane(p, q, inside)]; }));
}, all);
/** The side of a line where `inside` is, as a half-plane */
function plane(p: Point, q: Point, inside: Point): [number, number, number] {
  const n: Point = [q[1] - p[1], p[0] - q[0]];
  const c = -n[0] * p[0] - n[1] * p[1];
  const l = Math.hypot(...n) * (n[0] * inside[0] + n[1] * inside[1] + c >= 0 ? 1 : -1);
  return [n[0] / l, n[1] / l, c / l];
}
const wide = (p: Outline) => p.length > 2 && Math.abs(p.reduce((t, [x, z], i) => t + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * z, 0)) > 1e-6;

/** A rectangle of floor or roof without what is on the outer side of the curved walls of the façade. `indoors`: whether there is a room at a point. */
export function trimmed(r: Rect, walls: Wall[], indoors: (p: Point) => boolean): Outline[] {
  let all: Outline[] = [[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]];
  for (const { arc: a, type, rect } of walls) {
    if (!a || (type !== 'facade' && type !== 'party-wall') || rect[0] >= r[2] || rect[2] <= r[0] || rect[1] >= r[3] || rect[3] <= r[1]) continue;
    const middle = (a.from + a.to) / 2;
    const [within, without] = [indoors(arcPoint(a, a.inner - 0.03, middle)), indoors(arcPoint(a, a.outer + 0.03, middle))];
    if (within === without) continue;
    const s = within ? 1 : -1;
    // Just inside the face of the wall, which hides its edge
    const k = within ? a.outer - 0.003 : a.inner + 0.003;
    const angles = arcSteps(a);
    for (let i = 1; i < angles.length; i++) {
      const [p, q] = [arcPoint(a, k, angles[i - 1]), arcPoint(a, k, angles[i])];
      const far = arcPoint(a, within ? k + PAST : 0, (angles[i - 1] + angles[i]) / 2);
      const mid = arcPoint(a, k + s * 0.01, (angles[i - 1] + angles[i]) / 2);
      all = takeOut(all, [plane(p, q, far), plane(a.center, p, mid), plane(a.center, q, mid), [1, 0, -rect[0]], [-1, 0, rect[2]], [0, 1, -rect[1]], [0, -1, rect[3]]]);
    }
  }
  return all;
}
