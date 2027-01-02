import { problems } from './fitting';
import { withFixed } from './fixture-changes';
import { inside, envelope, outlines, planRects, openingRect } from './geometry';
import { obstacles, RADIUS } from './walk';
import type { Layout, Furniture, Point, Rect, Spot, Home } from './types';

const STEP = 0.05;

export interface Route {
  name: string;
  /** Metres on foot by the shortest path, or null if it cannot be reached */
  metres: number | null;
  /** Width in cm of the narrowest point, taking the roomiest path */
  width: number | null;
  /** One of its ends is not in this layout */
  missing?: boolean;
}
export interface Report {
  problems: Record<string, string[]>;
  trips: Route[];
  /** Clear depth in cm in front of each piece that has to be opened or used */
  inFront: Record<string, number>;
  /** Walkable floor per room, in m² and in % */
  free: Record<string, { m2: number; pct: number }>;
}

const distance = ([x, z]: Point, [x0, z0, x1, z1]: Rect) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

export class Mound {
  private a: [number, number][] = [];
  get empty() { return !this.a.length; }
  insert(p: number, v: number) {
    const a = this.a;
    let i = a.push([p, v]) - 1;
    for (let j; i && a[(j = (i - 1) >> 1)][0] > a[i][0]; i = j) [a[i], a[j]] = [a[j], a[i]];
  }
  extract(): [number, number] {
    const a = this.a;
    const r = a[0];
    const u = a.pop()!;
    if (a.length) {
      a[0] = u;
      for (let i = 0; ; ) {
        let k = i;
        for (const j of [2 * i + 1, 2 * i + 2]) if (j < a.length && a[j][0] < a[k][0]) k = j;
        if (k === i) break;
        [a[i], a[k]] = [a[k], a[i]];
        i = k;
      }
    }
    return r;
  }
}

/** Measures how a layout works in daily life. All in plan, with the blinds up. */
export function assess(home: Home, d: Layout): Report {
  const v = withFixed(home, d);
  const obs = obstacles(v, d);
  // Doors can be half closed to open a wardrobe
  const withoutLeaves = obstacles(v, d, true, false);
  const zones = [...v.rooms, ...v.terraces];
  const xs = zones.flatMap((z) => z.polygon.map((p) => p[0]));
  const zs = zones.flatMap((z) => z.polygon.map((p) => p[1]));
  const [X, Z] = [Math.min(...xs), Math.min(...zs)];
  const W = Math.ceil((Math.max(...xs) - X) / STEP);
  const H = Math.ceil((Math.max(...zs) - Z) / STEP);
  const pointAt = (i: number): Point => [X + ((i % W) + 0.5) * STEP, Z + (Math.floor(i / W) + 0.5) * STEP];
  // Clearance: distance to the nearest obstacle
  const slack = new Float32Array(W * H);
  for (let i = 0; i < slack.length; i++) {
    const p = pointAt(i);
    let m = 2;
    for (const o of obs) m = Math.min(m, distance(p, o));
    slack[i] = m;
  }
  const neighbours = (i: number) => {
    const x = i % W;
    const r: [number, number][] = [];
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const j = i + dz * W + dx;
        if ((dx || dz) && x + dx >= 0 && x + dx < W && j >= 0 && j < slack.length) r.push([j, Math.hypot(dx, dz) * STEP]);
      }
    return r;
  };

  const item = (id: string) => d.furniture.find((m) => m.id === id);
  const fixture = (id: string) => v.fixtures.find((q) => q.id === id);
  /** Cells from which something can be reached */
  const beside = (rs: Rect[], zone: string, side?: (p: Point) => boolean) => {
    const poly = zones.find((z) => z.id === zone)!.polygon;
    const s: number[] = [];
    for (let i = 0; i < slack.length; i++) {
      if (slack[i] < RADIUS) continue;
      const p = pointAt(i);
      if (inside(p, poly) && (!side || side(p)) && rs.some((r) => distance(p, r) < 0.45)) s.push(i);
    }
    return s;
  };
  const ofFurniture = (id: string, side?: (m: Furniture) => (p: Point) => boolean) => {
    const m = item(id);
    return m ? beside(planRects(m), m.room, side?.(m)) : [];
  };
  /** The pieces in the place of something built in */
  const piecesIn = (id: string) => d.furniture.filter((m) => m.was === id);
  const ofFixed = (id: string) => {
    const q = fixture(id);
    const pieces = piecesIn(id);
    return q ? beside([q.rect], q.room) : pieces.length ? beside(pieces.flatMap((m) => planRects(m)), pieces[0].room) : [];
  };
  function path(name: string, start: number[], end: number[]): Route {
    const goals = new Set(end);
    const search = (cost: (c: number, j: number, l: number) => number, startCost: (i: number) => number) => {
      const best = new Float64Array(slack.length).fill(Infinity);
      const queue = new Mound();
      for (const i of start) queue.insert((best[i] = startCost(i)), i);
      while (!queue.empty) {
        const [c, i] = queue.extract();
        if (c > best[i]) continue;
        if (goals.has(i)) return c;
        for (const [j, l] of neighbours(i)) {
          if (slack[j] < RADIUS) continue;
          const n = cost(c, j, l);
          if (n < best[j]) queue.insert((best[j] = n), j);
        }
      }
      return null;
    };
    const metres = search((c, _, l) => c + l, () => 0);
    // Roomiest path: the tightest squeeze is minimised. At the ends you are against the furniture, so it does not count.
    const narrowest = search((c, j) => Math.max(c, -slack[j]), () => -2);
    return { name, metres: metres === null ? null : Math.round(metres * 10) / 10, width: narrowest === null ? null : Math.round(-narrowest * 200) };
  }

  // Sides of the bed, seen from the foot
  const bedSide = (s: 1 | -1) => (m: Furniture) => {
    const a = (m.turn * Math.PI) / 180;
    const [rx, rz] = [Math.cos(a), -Math.sin(a)];
    return ([x, z]: Point) => s * ((x - m.center[0]) * rx + (z - m.center[1]) * rz) > m.size[0] / 2;
  };
  const balconyDoor = (id: string) => {
    const wall = v.walls.find((m) => m.openings?.some((h) => h.id === id))!;
    const h = wall.openings!.find((q) => q.id === id)!;
    const [x0, z0, x1, z1] = wall.rect;
    const r: Rect = x1 - x0 > z1 - z0 ? [h.from, z0, h.to, z1] : [x0, h.from, x1, h.to];
    const s: number[] = [];
    for (let i = 0; i < slack.length; i++) {
      const p = pointAt(i);
      if (slack[i] >= RADIUS && p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3]) s.push(i);
    }
    return s;
  };
  const { routes = [], fronts = [] } = v.measure ?? {};
  const spot = (q: Spot): number[] => {
    if ('entrance' in q) {
      const wall = v.walls.find((m) => m.openings?.some((h) => h.id === q.entrance))!;
      return beside([openingRect(wall, wall.openings!.find((h) => h.id === q.entrance)!)], v.entrance);
    }
    if ('balconyDoor' in q) return balconyDoor(q.balconyDoor);
    if ('fixture' in q) return ofFixed(q.fixture);
    return ofFurniture(q.item, q.side && bedSide(q.side));
  };
  const isOpen = (id: string) => v.walls.some((m) => m.openings?.some((h) => h.id === id));
  const isThere = (q: Spot) => ('entrance' in q ? isOpen(q.entrance) : 'balconyDoor' in q ? isOpen(q.balconyDoor) : 'fixture' in q ? !!fixture(q.fixture) || !!piecesIn(q.fixture).length : 'item' in q ? !!item(q.item) : true);
  const trips = routes.map((r) => (isThere(r.from) && isThere(r.to) ? path(r.name, spot(r.from), spot(r.to)) : { name: r.name, metres: null, width: null, missing: true }));

  /** How far you can go from the front before bumping, at the worst point of its width */
  const depth = (r: Rect, front: string) => {
    const [dx, dz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[front] as Point;
    let worst = 3;
    for (let t = 0.1; t < 0.95; t += 0.05) {
      const p: Point = dx ? [dx > 0 ? r[2] : r[0], r[1] + (r[3] - r[1]) * t] : [r[0] + (r[2] - r[0]) * t, dz > 0 ? r[3] : r[1]];
      let l = 0.02;
      while (l < 3 && !withoutLeaves.some((o) => distance([p[0] + dx * l, p[1] + dz * l], o) === 0)) l += 0.02;
      worst = Math.min(worst, l);
    }
    return Math.round(worst * 100);
  };
  const inFront: Record<string, number> = {};
  const facing = (turn: number) => ['S', 'E', 'N', 'W'][Math.round(turn / 90) % 4];
  for (const id of fronts) {
    const q = fixture(id);
    // Of what is now pieces, all of them together, facing as the first
    const [first, ...rest] = piecesIn(id).length ? piecesIn(id) : [item(id)].filter((m) => !!m);
    if (q) inFront[id] = depth(q.rect, q.front);
    else if (first) inFront[id] = depth(envelope([first, ...rest].flatMap((m) => outlines(m).flat())), facing(first.turn));
  }
  const tv = item('tv-unit');
  if (tv) inFront['tv-unit'] = depth(envelope(outlines(tv).flat()), facing(tv.turn));

  const free: Report['free'] = {};
  for (const z of zones) {
    let [n, t] = [0, 0];
    for (let i = 0; i < slack.length; i++) {
      if (!inside(pointAt(i), z.polygon)) continue;
      t++;
      if (slack[i] > 0) n++;
    }
    free[z.id] = { m2: Math.round(n * STEP * STEP * 10) / 10, pct: Math.round((n / t) * 100) };
  }
  const badOnes = d.furniture.map((m) => [m.id, problems(m, d.furniture, v)] as const).filter(([, p]) => p.length);
  return { problems: Object.fromEntries(badOnes), trips, inFront, free };
}

