import { Mound } from './evaluate';
import { RADIUS, zoneAt } from './walk';
import type { Point, Rect, Home } from './types';

const STEP = 0.1;
const SLACK = RADIUS + 0.015;
const farFrom = ([x, z]: Point, obs: Rect[]) => {
  let d = 9;
  for (const [x0, z0, x1, z1] of obs) d = Math.min(d, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
  return d;
};

/** Walking path from one point to another without touching anything, as a list of points, or null if it cannot be reached. */
export function route(start: Point, end: Point, obs: Rect[], v: Home): Point[] | null {
  const pts = [...v.rooms, ...v.terraces].flatMap((z) => z.polygon);
  const [X, Z] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
  const W = Math.ceil((Math.max(...pts.map((p) => p[0])) - X) / STEP);
  const H = Math.ceil((Math.max(...pts.map((p) => p[1])) - Z) / STEP);
  const pointAt = (i: number): Point => [X + ((i % W) + 0.5) * STEP, Z + (Math.floor(i / W) + 0.5) * STEP];
  const slack = new Float32Array(W * H).fill(-1);
  const free = (i: number) => {
    if (slack[i] < 0) slack[i] = farFrom(pointAt(i), obs);
    return slack[i] >= SLACK;
  };
  /** Nearest free cell, and in the same zone if asked */
  const nearby = (p: Point, limit: number, zone?: string) => {
    let [best, d] = [-1, limit];
    for (let i = 0; i < W * H; i++) {
      const q = pointAt(i);
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < d && free(i) && (!zone || zoneAt(q, v)?.id === zone)) [best, d] = [i, l];
    }
    return best;
  };
  const [a, b] = [nearby(start, 0.6), nearby(end, 0.9, zoneAt(end, v)?.id)];
  if (a < 0 || b < 0) return null;
  const [fx, fz] = pointAt(b);
  const cost = new Float64Array(W * H).fill(Infinity);
  const prior = new Int32Array(W * H).fill(-1);
  const queue = new Mound();
  cost[a] = 0;
  queue.insert(0, a);
  while (!queue.empty) {
    const [, i] = queue.extract();
    if (i === b) break;
    const x = i % W;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const j = i + dz * W + dx;
        if ((!dx && !dz) || x + dx < 0 || x + dx >= W || j < 0 || j >= W * H || !free(j)) continue;
        // It is preferred not to go right against the furniture
        const n = cost[i] + Math.hypot(dx, dz) * STEP * (1 + Math.max(0, 0.4 - slack[j]) * 2);
        if (n >= cost[j]) continue;
        cost[j] = n;
        prior[j] = i;
        const [qx, qz] = pointAt(j);
        queue.insert(n + Math.hypot(qx - fx, qz - fz), j);
      }
  }
  if (cost[b] === Infinity) return null;
  const all: Point[] = [];
  for (let i = b; i >= 0; i = prior[i]) all.unshift(pointAt(i));
  // Intermediate points are removed where a straight line is possible
  const straightOne = (p: Point, q: Point) => {
    const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.05);
    for (let k = 1; k < n; k++) if (farFrom([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n], obs) < SLACK) return false;
    return true;
  };
  const r: Point[] = [];
  for (let i = 0; i < all.length - 1; ) {
    let j = Math.min(all.length - 1, i + 60);
    while (j > i + 1 && !straightOne(all[i], all[j])) j--;
    r.push(all[j]);
    i = j;
  }
  return r.length ? r : [all[0]];
}
