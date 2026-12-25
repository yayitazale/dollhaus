import { inside, axisOf, planRects, openingRect, stretches } from './geometry';
import { fixtureRects } from './stairs';
import { lowParts } from './roofs';
import { isOutlet } from './fitting';
import { panels } from './windows';
import type { Layout, Opening, Wall, Point, Rect, Home } from './types';

/** Radius of the walker's body */
export const RADIUS = 0.2;
/** What is above this height is not in the way when walking */
export const STEP_HEIGHT = 1.7;
/** Hung fixtures that do not block the way */
const HUNG = new Set(['wall-units', 'towel-rail', 'stripes', 'charging-cable', 'car-charger', 'alarm', 'boiler', 'shelf-panel']);

/** What shows of an open sliding door, to see it and be able to close it */
export const EDGE = 0.06;

/** Leaf of an open door: at a right angle to its wall or, if sliding, what shows of it */
export function openLeaf(m: Wall, h: Opening): Rect {
  const [x0, z0, x1, z1] = m.rect;
  const alongX = axisOf(m) === 'x';
  if (h.sliding) {
    const [a, b] = h.hinge === 'to' ? [h.to - 0.03 - EDGE, h.to] : [h.from, h.from + 0.03 + EDGE];
    return alongX ? [a, z0, b, z1] : [x0, a, x1, b];
  }
  const u: [number, number] = h.hinge === 'to' ? [h.to - 0.07, h.to - 0.03] : [h.from + 0.03, h.from + 0.07];
  const long = h.to - h.from - 0.06;
  const [t0, t1] = alongX ? [z0, z1] : [x0, x1];
  const t: [number, number] = (h.opens ?? 1) === 1 ? [t1, t1 + long] : [t0 - long, t0];
  return alongX ? [u[0], t[0], u[1], t[1]] : [t[0], u[0], t[1], u[1]];
}

/** Rectangles in plan that cannot be crossed. `closed`: doors that fill their opening. */
export function obstacles(v: Home, d: Layout | null, withFixtures = true, withLeaves = true, closedOnes: ReadonlySet<string> = new Set()): Rect[] {
  const r: Rect[] = [];
  for (const m of v.walls) {
    for (const t of stretches(m, v.clearHeight)) if (t.y0 === 0) r.push(t.rect);
    for (const h of m.openings ?? []) {
      if (h.type === 'entrance' || closedOnes.has(h.id)) r.push(openingRect(m, h));
      // Nor through a window that reaches the floor
      if (h.type === 'window' && h.sill === 0) r.push(openingRect(m, h));
      // You cannot pass through the fixed pane of a balcony door
      if (h.type === 'balcony-door') for (const p of panels(h)) if (p.way !== 'turn' && p.way !== 'slide') r.push(openingRect(m, { ...h, from: p.u0, to: p.u1 }));
      if (h.type !== 'door' || !withLeaves || closedOnes.has(h.id)) continue;
      r.push(openLeaf(m, h));
    }
  }
  const line = (a: Point, b: Point, g: number) => r.push([Math.min(a[0], b[0]) - g, Math.min(a[1], b[1]) - g, Math.max(a[0], b[0]) + g, Math.max(a[1], b[1]) + g]);
  for (const b of v.railings) for (let i = 1; i < b.length; i++) line(b[i - 1], b[i], 0.03);
  for (const b of v.bounds ?? []) for (let i = 1; i < b.length; i++) line(b[i - 1], b[i], 0.03);
  for (const [a, b] of v.dividers) line(a, b, 0.06);
  // Where the roof comes down, one would have to walk bent over
  if (v.pitchedRoofs) r.push(...lowParts(v, STEP_HEIGHT));
  if (withFixtures) for (const q of v.fixtures) if (!q.onCeiling && !HUNG.has(q.type)) r.push(...fixtureRects(q));
  for (const m of d?.furniture ?? []) {
    const y = m.y ?? 0;
    if (m.type === 'blind' || m.type === 'curtain' || isOutlet(m) || y > STEP_HEIGHT || y + m.size[2] < 0.1) continue;
    if (m.type !== 'pergola') r.push(...planRects(m));
    else for (const [x0, z0, x1, z1] of planRects(m)) for (const x of [x0, x1 - 0.1]) for (const z of [z0, z1 - 0.1]) r.push([x, z, x + 0.1, z + 0.1]);
  }
  return r;
}

/** Takes a circle centred on p out of the obstacles, so that it slides along them. */
export function setAside([x, z]: Point, obs: Rect[], radius = RADIUS): Point {
  for (let i = 0; i < 4; i++) {
    let collides = false;
    for (const [x0, z0, x1, z1] of obs) {
      const dx = x - Math.min(Math.max(x, x0), x1);
      const dz = z - Math.min(Math.max(z, z0), z1);
      const l = Math.hypot(dx, dz);
      if (l >= radius - 1e-6) continue;
      collides = true;
      if (l > 1e-6) {
        x += (dx / l) * (radius - l);
        z += (dz / l) * (radius - l);
      } else {
        const s = [x - x0, x1 - x, z - z0, z1 - z];
        const k = s.indexOf(Math.min(...s));
        if (k === 0) x = x0 - radius;
        else if (k === 1) x = x1 + radius;
        else if (k === 2) z = z0 - radius;
        else z = z1 + radius;
      }
    }
    if (!collides) break;
  }
  return [x, z];
}

const free = (p: Point, obs: Rect[]) => {
  const [x, z] = setAside(p, obs);
  return Math.hypot(x - p[0], z - p[1]) < 0.002;
};

/** The free place closest to p, among those that are valid. Null if there is none within a metre and a half. */
export function closestFree(p: Point, obs: Rect[], valid: (q: Point) => boolean): Point | null {
  if (free(p, obs)) return p;
  for (let r = 0.1; r <= 1.5; r += 0.1) for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const q: Point = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r];
    if (valid(q) && free(q, obs)) return q;
  }
  return null;
}

/** Moves on from p; if it does not fit anywhere it stays where it was. */
export function walk(p: Point, dx: number, dz: number, obs: Rect[]): Point {
  const q = setAside([p[0] + dx, p[1] + dz], obs);
  return free(q, obs) ? q : p;
}

export const zoneAt = (p: Point, v: Home) => [...v.rooms, ...v.terraces].find((z) => inside(p, z.polygon)) ?? null;
