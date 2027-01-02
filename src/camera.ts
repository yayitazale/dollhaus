import { planRects, openingRect, stretches } from './geometry';
import { openLeaves } from './doors';
import { levelOf } from './levels';
import type { Layout, Rect, Home } from './types';

/** Volume the camera cannot go through */
export interface Box {
  rect: Rect;
  y0: number;
  y1: number;
}
export type Point3 = [number, number, number];

/** Distance the camera keeps from walls, ceiling and furniture, so that it never sees through them */
export const SLACK = 0.16;
const FLOOR = 0.2;

/** What blocks the view when looking at the walker from outside. `closed`: doors that fill their opening. */
export function boxesOf(v: Home, d: Layout | null, fixtureList: Box[], closedOnes: ReadonlySet<string> = new Set()): Box[] {
  const r: Box[] = [...fixtureList];
  for (const m of v.walls) {
    r.push(...stretches(m, v.clearHeight));
    for (const h of m.openings ?? []) {
      // You cannot leave through a window; through a balcony door or an open door, you can
      if (h.type === 'window' || h.type === 'entrance' || closedOnes.has(h.id)) r.push({ rect: openingRect(m, h), y0: h.sill, y1: h.lintel });
      else if (h.type === 'door') for (const rect of openLeaves(m, h)) r.push({ rect, y0: 0, y1: h.lintel });
    }
  }
  // When stepping out to the terrace, the camera does not go over the railing
  for (const b of [...v.railings, ...(v.bounds ?? []), ...v.dividers])
    for (let i = 1; i < b.length; i++) {
      const [[ax, az], [bx, bz]] = [b[i - 1], b[i]];
      r.push({ rect: [Math.min(ax, bx) - 0.03, Math.min(az, bz) - 0.03, Math.max(ax, bx) + 0.03, Math.max(az, bz) + 0.03], y0: 0, y1: 9 });
    }
  for (const q of v.bulkheads) r.push({ rect: q.rect, y0: q.elevation, y1: v.clearHeight });
  for (const m of d?.furniture ?? []) {
    if (m.type === 'blind' || m.type === 'curtain' || m.type === 'pergola') continue;
    const y0 = (m.y ?? 0) + levelOf(v, m.room);
    for (const rect of planRects(m)) r.push({ rect, y0, y1: y0 + m.size[2] });
  }
  return r;
}

/** Between which distances a line is inside an enlarged box; it misses it if the first is greater */
function cut(start: Point3, dir: Point3, { rect: [x0, z0, x1, z1], y0, y1 }: Box, extra: number): [number, number] {
  const min = [x0, y0, z0];
  const max = [x1, y1, z1];
  let [enters, comesOut] = [-Infinity, Infinity];
  for (let k = 0; k < 3; k++) {
    const [a, b] = [min[k] - extra - start[k], max[k] + extra - start[k]];
    if (Math.abs(dir[k]) < 1e-9) {
      if (a >= 0 || b <= 0) return [Infinity, -Infinity];
      continue;
    }
    enters = Math.max(enters, Math.min(a / dir[k], b / dir[k]));
    comesOut = Math.min(comesOut, Math.max(a / dir[k], b / dir[k]));
  }
  return [enters, comesOut];
}

/** How far the camera can move from a point, along a unit direction, without colliding. `ceiling`: height at each spot; `floor`: the one it cannot go under. */
export function zoomOut(start: Point3, dir: Point3, farOff: number, boxes: Box[], ceiling: (x: number, z: number) => number, floor = 0): number {
  let limit = farOff;
  for (const c of boxes) {
    const [enters, comesOut] = cut(start, dir, c, SLACK);
    if (enters >= comesOut || comesOut <= 0) continue;
    // If it is already against something, not going into it is enough
    const t = enters >= 0 ? enters : cut(start, dir, c, 0.02);
    if (typeof t === 'number') limit = Math.min(limit, t);
    else if (t[0] >= 0 && t[0] < t[1]) limit = Math.min(limit, t[0]);
  }
  if (dir[1] < 0 && start[1] > floor + FLOOR) limit = Math.min(limit, (floor + FLOOR - start[1]) / dir[1]);
  // The ceiling height changes from one room to another
  for (let t = 0; t < limit; t += 0.05)
    if (start[1] + dir[1] * t > ceiling(start[0] + dir[0] * t, start[2] + dir[2] * t) - SLACK) return Math.max(0, t - 0.05);
  return Math.max(0, limit);
}
