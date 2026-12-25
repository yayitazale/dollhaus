import { arcAngle, arcBlocks, arcCrossings, arcPoint, arcRects, arcSteps, inWall, STRIP } from './curves';
import type { Arc, Opening, Furniture, Outline, Wall, Point, Rect, Home } from './types';
import { wetFootprint } from './wet-shapes';

const EPS = 0.004;
/** Distance at which to look for what is in front of a wall face */
const PROBE = 0.02;
/** The same where a curve meets a straight wall at a narrow angle, and what is seen is next to the corner */
const NEARBY = 0.004;
/** A face that is as good as inside another wall, or flush with it, is not seen */
const FLUSH = 0.0005;

export interface Face {
  axis: 'x' | 'z';
  /** Position of the face on the other axis */
  pos: number;
  normal: 1 | -1;
  u0: number;
  u1: number;
  y0: number;
  y1: number;
  /** room id, 'facade', 'exterior' or 'jamb' */
  finish: string;
  /** Id of its wall or, if several go on in line, of the first */
  wall: string;
}

export function area(p: Point[]): number {
  let s = 0;
  p.forEach(([x, z], i) => {
    const [x2, z2] = p[(i + 1) % p.length];
    s += x * z2 - x2 * z;
  });
  return Math.abs(s) / 2;
}

export function inside([x, z]: Point, poly: Point[]): boolean {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) d = !d;
  }
  return d;
}

export const inRect = ([x, z]: Point, [x0, z0, x1, z1]: Rect) => x > x0 && x < x1 && z > z0 && z < z1;

export const axisOf = (m: Wall): 'x' | 'z' => (m.rect[2] - m.rect[0] >= m.rect[3] - m.rect[1] ? 'x' : 'z');

export function openingRect(m: Wall, h: Opening): Rect {
  const [x0, z0, x1, z1] = m.rect;
  return axisOf(m) === 'x' ? [h.from, z0, h.to, z1] : [x0, h.from, x1, h.to];
}

export interface Stretch {
  rect: Rect;
  y0: number;
  y1: number;
}

/** Splits a wall into solid blocks around its openings. A curved one, into narrow ones that cover it. */
export function stretches(m: Wall, height: number): Stretch[] {
  if (m.arc) return arcRects(m.arc).map((rect) => ({ rect, y0: 0, y1: height }));
  const axis = axisOf(m);
  const [x0, z0, x1, z1] = m.rect;
  const chunk = (a: number, b: number): Rect => (axis === 'x' ? [a, z0, b, z1] : [x0, a, x1, b]);
  const r: Stretch[] = [];
  let u = axis === 'x' ? x0 : z0;
  const end = axis === 'x' ? x1 : z1;
  for (const h of [...(m.openings ?? [])].sort((p, q) => p.from - q.from)) {
    if (h.from - u > EPS) r.push({ rect: chunk(u, h.from), y0: 0, y1: height });
    if (h.sill > 0) r.push({ rect: chunk(h.from, h.to), y0: 0, y1: h.sill });
    if (h.lintel < height) r.push({ rect: chunk(h.from, h.to), y0: h.lintel, y1: height });
    u = h.to;
  }
  if (end - u > EPS) r.push({ rect: chunk(u, end), y0: 0, y1: height });
  return r;
}

/** The same with its real shape, to draw it */
export const wallBlocks = (m: Wall, height: number): { outline: Outline; y0: number; y1: number }[] =>
  m.arc ? arcBlocks(m.arc).map((outline) => ({ outline, y0: 0, y1: height })) : stretches(m, height).map(({ rect, y0, y1 }) => ({ outline: fromRect(rect), y0, y1 }));

/** Visible vertical faces of the straight walls, each assigned to the room that sees it. */
export function verticalFaces(v: Home): Face[] {
  const height = v.clearHeight;
  const curved = v.walls.filter((m) => m.arc);
  const blocks = v.walls.filter((m) => !m.arc).map((m) => ({ m, t: stretches(m, height) }));
  const solids = blocks.flatMap((b) => b.t).filter((t) => t.y0 === 0 && t.y1 === height);
  // What is under a window or over a door hides the side of the opening behind it
  const partial = blocks.flatMap((b) => b.t).filter((t) => t.y0 > 0 || t.y1 < height);
  const openings = v.walls.flatMap((m) => (m.openings ?? []).map((h) => openingRect(m, h)));
  const cuts = {
    x: [...v.walls.flatMap((m) => [m.rect[0], m.rect[2]]), ...v.rooms.flatMap((e) => e.polygon.map((p) => p[0])), ...openings.flatMap((h) => [h[0], h[2]])],
    z: [...v.walls.flatMap((m) => [m.rect[1], m.rect[3]]), ...v.rooms.flatMap((e) => e.polygon.map((p) => p[1])), ...openings.flatMap((h) => [h[1], h[3]])],
  };
  const faces: Face[] = [];
  for (const { m, t } of blocks)
    for (const { rect, y0, y1 } of t) {
      const [x0, z0, x1, z1] = rect;
      const sides: [Face['axis'], number, 1 | -1, number, number][] = [
        ['x', z0, -1, x0, x1],
        ['x', z1, 1, x0, x1],
        ['z', x0, -1, z0, z1],
        ['z', x1, 1, z0, z1],
      ];
      for (const [axis, pos, normal, a, b] of sides) {
        const pts = [a, ...[...cuts[axis], ...curved.flatMap((q) => arcCrossings(q.arc!, axis, pos))].filter((c) => c > a + EPS && c < b - EPS), b].sort((p, q) => p - q);
        for (let i = 0; i < pts.length - 1; i++) {
          const [u0, u1] = [pts[i], pts[i + 1]];
          if (u1 - u0 < EPS) continue;
          const u = (u0 + u1) / 2;
          const p: Point = axis === 'x' ? [u, pos + normal * PROBE] : [pos + normal * PROBE, u];
          if (solids.some((s) => inRect(p, s.rect))) continue;
          const off = (d: number): Point => (axis === 'x' ? [u, pos + normal * d] : [pos + normal * d, u]);
          // Where a curve only gets to be flush with it, this is the face that is drawn
          if (curved.some((q) => inWall(off(FLUSH), q))) continue;
          const styleX = v.rooms.find((e) => inside(p, e.polygon)) ?? (curved.length ? [NEARBY, FLUSH].map((d) => v.rooms.find((e) => inside(off(d), e.polygon))).find(Boolean) : undefined);
          const finish = styleX?.id ?? (openings.some((h) => inRect(p, h)) ? 'jamb' : m.type === 'facade' ? 'facade' : 'exterior');
          const seen = partial.filter((s) => inRect(p, s.rect)).reduce((r, s) => r.flatMap(([a, b]) => [[a, Math.min(b, s.y0)], [Math.max(a, s.y1), b]].filter(([c, d]) => d - c > EPS)), [[y0, y1]]);
          for (const [y0, y1] of seen) {
            const lastPos = faces[faces.length - 1];
            if (lastPos && lastPos.axis === axis && lastPos.pos === pos && lastPos.normal === normal && lastPos.finish === finish && lastPos.y0 === y0 && lastPos.y1 === y1 && Math.abs(lastPos.u1 - u0) < EPS) lastPos.u1 = u1;
            else faces.push({ axis, pos, normal, u0, u1, y0, y1, finish, wall: m.id });
          }
        }
      }
    }
  return faces;
}

/** Flat piece of a curved face, from floor to ceiling. `na` and `nb`: which way it faces at each end. */
export interface Facet {
  a: Point;
  b: Point;
  na: Point;
  nb: Point;
  /** Where it starts and ends along the curve, in metres */
  u0: number;
  u1: number;
  y0: number;
  y1: number;
  finish: string;
  wall: string;
  /** Which side of the curve it is on. Its ends have none. */
  side?: 'in' | 'out';
}
/** Visible faces of the curved walls, in narrow flat pieces, each assigned to the room that sees it */
export function curvedFaces(v: Home): Facet[] {
  const r: Facet[] = [];
  const straight = v.walls.filter((m) => !m.arc);
  const hidden = (p: Point, own: Wall) => v.walls.some((m) => m !== own && inWall(p, m, -2 * FLUSH));
  for (const m of v.walls) {
    if (!m.arc) continue;
    const arc: Arc = m.arc;
    const finishAt = (off: (d: number) => Point) => [PROBE, NEARBY].map((d) => v.rooms.find((e) => inside(off(d), e.polygon))?.id).find(Boolean) ?? (m.type === 'facade' ? 'facade' : 'exterior');
    const [y0, y1] = [0, v.clearHeight];
    for (const [k, s] of [[arc.inner, -1], [arc.outer, 1]] as const) {
      // Where straight walls end against it, and where one room gives way to another
      const points: Point[] = [
        ...straight.flatMap(({ rect: [x0, z0, x1, z1] }) => [
          ...[z0, z1].flatMap((z) => arcCrossings(arc, 'x', z).map((x): Point => [x, z])),
          ...[x0, x1].flatMap((x) => arcCrossings(arc, 'z', x).map((z): Point => [x, z])),
        ]),
        ...v.rooms.flatMap((e) => e.polygon),
      ].filter((p) => Math.abs(Math.hypot(p[0] - arc.center[0], p[1] - arc.center[1]) - k) < 0.012);
      const slack = (EPS / k) * 57.3;
      const angles = [...arcSteps(arc), ...points.flatMap((p) => arcAngle(arc, p) ?? [])].sort((p, q) => p - q).filter((g, i, l) => !i || g - l[i - 1] > slack || g === arc.to);
      const facing = (g: number): Point => arcPoint({ ...arc, center: [0, 0] }, s, g);
      for (let i = 1; i < angles.length; i++) {
        const [g0, g1] = [angles[i - 1], angles[i]];
        if (g1 - g0 < slack / 4) continue;
        const off = (d: number) => arcPoint(arc, k + s * d, (g0 + g1) / 2);
        if (hidden(off(FLUSH), m)) continue;
        const u = (g: number) => ((g - arc.from) * Math.PI * k) / 180;
        r.push({ a: arcPoint(arc, k, g0), b: arcPoint(arc, k, g1), na: facing(g0), nb: facing(g1), u0: u(g0), u1: u(g1), y0, y1, finish: finishAt(off), wall: m.id, side: s === -1 ? 'in' : 'out' });
      }
    }
    // Its two ends, if nothing is against them
    if (arc.to - arc.from < 360) for (const [g, s] of [[arc.from, -1], [arc.to, 1]] as const) {
      const normal = arcPoint({ ...arc, center: [0, 0] }, s, g + 90);
      const middle = arcPoint(arc, (arc.inner + arc.outer) / 2, g);
      const off = (d: number): Point => [middle[0] + normal[0] * d, middle[1] + normal[1] * d];
      if (hidden(off(FLUSH), m)) continue;
      r.push({ a: arcPoint(arc, arc.inner, g), b: arcPoint(arc, arc.outer, g), na: normal, nb: normal, u0: 0, u1: arc.outer - arc.inner, y0, y1, finish: finishAt(off), wall: m.id });
    }
  }
  return r;
}

/** The part of a zone with straight corners that is left after making holes in it, as rectangles */
export function cellsOf(poly: Point[], gaps: Rect[]): Rect[] {
  const cuts = ([0, 1] as const).map((k) => [...new Set([...poly.map((p) => p[k]), ...gaps.flatMap((g) => [g[k], g[k + 2]])])].sort((a, b) => a - b));
  const r: Rect[] = [];
  for (let j = 1; j < cuts[1].length; j++) {
    const [z0, z1] = [cuts[1][j - 1], cuts[1][j]];
    let last: Rect | null = null;
    for (let i = 1; i < cuts[0].length; i++) {
      const [x0, x1] = [cuts[0][i - 1], cuts[0][i]];
      const mid: Point = [(x0 + x1) / 2, (z0 + z1) / 2];
      if (!inside(mid, poly) || gaps.some((g) => inRect(mid, g))) last = null;
      else if (last) last[2] = x1;
      else r.push((last = [x0, z0, x1, z1]));
    }
  }
  return r;
}

/** Whether some side of a zone does not follow `x` or `z` */
const isSlanted = (poly: Point[]) => poly.some(([x, z], i) => { const [a, b] = poly[(i + 1) % poly.length]; return Math.abs(x - a) > 1e-6 && Math.abs(z - b) > 1e-6; });
const FAR = 1e4;
/** The same as `cellsOf` for a zone of any shape, as convex outlines */
export function tilesOf(poly: Point[], gaps: Rect[]): Outline[] {
  if (!isSlanted(poly)) return cellsOf(poly, gaps).map(fromRect);
  const cuts = [...new Set([...poly.map((p) => p[1]), ...gaps.flatMap((g) => [g[1], g[3]])])].sort((a, b) => a - b);
  const r: Outline[] = [];
  for (let j = 1; j < cuts.length; j++) {
    const [z0, z1] = [cuts[j - 1], cuts[j]];
    if (z1 - z0 < 1e-6) continue;
    const middle = (z0 + z1) / 2;
    // No side starts or ends within the strip, so each one crosses it whole
    const sides = poly.flatMap(([x, z], i) => {
      const [a, b] = poly[(i + 1) % poly.length];
      if (z > middle === b > middle) return [];
      const at = (q: number) => x + ((a - x) * (q - z)) / (b - z);
      return [{ top: at(z0), low: at(z1), u: at(middle) }];
    }).sort((p, q) => p.u - q.u);
    for (let i = 1; i < sides.length; i += 2) {
      let parts: Outline[] = [[[sides[i - 1].top, z0], [sides[i].top, z0], [sides[i].low, z1], [sides[i - 1].low, z1]]];
      for (const g of gaps) if (g[1] < middle && g[3] > middle) parts = parts.flatMap((p) => [trimTo(p, [-FAR, -FAR, g[0], FAR]), trimTo(p, [g[2], -FAR, FAR, FAR])]);
      r.push(...parts.filter((p) => p.length > 2 && area(p) > 1e-7));
    }
  }
  return r;
}

export type { Outline };
export const fromRect = ([x0, z0, x1, z1]: Rect): Outline => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
export const isStraight = (turn: number) => Math.abs(turn - Math.round(turn / 90) * 90) < 1e-6;

/** Outlines an item takes up in plan, with whatever turn it has */
export function outlines(m: Furniture): Outline[] {
  const [w, d] = m.size;
  const quarters = ((Math.round(m.turn / 90) % 4) + 4) % 4;
  const a = (m.turn * Math.PI) / 180;
  const [sine, cos] = isStraight(m.turn) ? [[0, 1, 0, -1][quarters], [1, 0, -1, 0][quarters]] : [Math.sin(a), Math.cos(a)];
  const toHouse = ([x, z]: Point): Point => [m.center[0] + (x - w / 2) * cos + (z - d / 2) * sine, m.center[1] - (x - w / 2) * sine + (z - d / 2) * cos];
  return (m.footprint ?? wetFootprint(m) ?? [[0, 0, w, d] as Rect]).map(([x0, z0, x1, z1]) => fromRect(m.mirror ? [w - x1, z0, w - x0, z1] : [x0, z0, x1, z1]).map(toHouse));
}

/** Rectangle that contains some points */
export function envelope(p: Point[]): Rect {
  const [xs, zs] = [p.map((q) => q[0]), p.map((q) => q[1])];
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

/** Clips a convex polygon with a rectangle. Empty if they do not touch. */
export function trimTo(p: Outline, [x0, z0, x1, z1]: Rect): Outline {
  const sides: [0 | 1, number, 1 | -1][] = [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]];
  for (const [k, limit, s] of sides) {
    const q: Outline = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      const [da, db] = [(a[k] - limit) * s, (b[k] - limit) * s];
      if (da >= 0) q.push(a);
      if (da * db < 0) q.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)]);
    });
    p = q;
  }
  return p;
}

/** Distance from a point to a polygon; 0 if inside */
export function distanceOf(p: Point, poly: Outline): number {
  if (inside(p, poly)) return 0;
  return Math.min(...poly.map(([ax, az], i) => {
    const [bx, bz] = poly[(i + 1) % poly.length];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t);
  }));
}

/**
 * Rectangles an item takes up in plan, for what only understands rectangles: walking, the camera and measuring trips.
 * If it is turned at an arbitrary angle, they are strips that cover it. To know whether it collides, use `outlines`.
 */
export function planRects(m: Furniture): Rect[] {
  if (isStraight(m.turn)) return outlines(m).map(envelope);
  return outlines(m).flatMap((c) => {
    const [x0, z0, x1, z1] = envelope(c);
    const n = Math.ceil((z1 - z0) / STRIP);
    return Array.from({ length: n }, (_, i): Rect => {
      const [a, b] = [z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n];
      const [q0, , q1] = envelope(trimTo(c, [x0, a, x1, b]));
      return [q0, a, q1, b];
    });
  });
}

/** Whether two convex outlines overlap by more than the slack */
export function outlinesOverlap(a: Outline, b: Outline, slack = 0.005): boolean {
  for (const p of [a, b])
    for (let i = 0; i < p.length; i++) {
      const [q, r] = [p[i], p[(i + 1) % p.length]];
      const l = Math.hypot(r[0] - q[0], r[1] - q[1]);
      if (l < 1e-9) continue;
      const [nx, nz] = [(r[1] - q[1]) / l, (q[0] - r[0]) / l];
      let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, z] of a) [a0, a1] = [Math.min(a0, x * nx + z * nz), Math.max(a1, x * nx + z * nz)];
      for (const [x, z] of b) [b0, b1] = [Math.min(b0, x * nx + z * nz), Math.max(b1, x * nx + z * nz)];
      if (Math.min(a1, b1) - Math.max(a0, b0) <= slack) return false;
    }
  return true;
}

/** Whether an outline, shrunk by `margin` on each side, fits whole in a zone, with no corner of the zone poking into it */
export function fitsIn(c: Outline, poly: Point[], marginBox = 0.01): boolean {
  const n = c.length;
  const towards = (p: Point, q: Point): Point => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    // Something thinner than its margins shrinks to a line, and does not come out on the other side
    const k = Math.min(marginBox, l / 2) / l;
    return [(q[0] - p[0]) * k, (q[1] - p[1]) * k];
  };
  const e = c.map((p, i): Point => {
    const [u, w] = [towards(p, c[(i + 1) % n]), towards(p, c[(i + n - 1) % n])];
    return [p[0] + u[0] + w[0], p[1] + u[1] + w[1]];
  });
  if (e.some((p) => !inside(p, poly))) return false;
  const side = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  return !e.some((a, i) => {
    const b = e[(i + 1) % n];
    return poly.some((p, j) => {
      const q = poly[(j + 1) % poly.length];
      return side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0;
    });
  });
}

export const doOverlap = (a: Rect, b: Rect, slack = 0.005) =>
  Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > slack && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > slack;
