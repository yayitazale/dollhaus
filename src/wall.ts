import { freeWindow, onGlass } from './curtains';
import { ON_CEILING, heights, isOutlet, driving, flatShape, problems, lids, underCeiling } from './fitting';
import { inside as inPolygon, fitsIn, verticalFaces, outlines, envelope, planRects, type Face } from './geometry';
import { ceilingOver } from './roofs';
import type { Furniture, Point, Home } from './types';
import { zoneAt } from './walk';
import { levelOf, seenFrom } from './levels';
import { freeSeat, isBase, isEnclosure, showerWalls } from './wet-room';
import { wetFootprint } from './wet-shapes';

const inside = new WeakMap<Home, Face[]>();
/** The outer walls as a terrace sees them: only the stretch that is in front of it */
function terraceFaces(v: Home, all: Face[]): Face[] {
  return all.filter((c) => c.finish === 'facade' || c.finish === 'exterior').flatMap((c) =>
    v.terraces.filter((t) => !t.shared).flatMap((t) => {
      const along = t.polygon.map((p) => p[c.axis === 'x' ? 0 : 1]).filter((u) => u > c.u0 && u < c.u1);
      const cuts = [c.u0, ...along, c.u1].sort((a, b) => a - b);
      return cuts.slice(1).flatMap((u1, i): Face[] => {
        const [u, s] = [(cuts[i] + u1) / 2, c.pos + c.normal * 0.02];
        return u1 - cuts[i] > 0.005 && inPolygon(c.axis === 'x' ? [u, s] : [s, u], t.polygon) ? [{ ...c, u0: cuts[i], u1, finish: t.id }] : [];
      });
    }));
}
/** Every face of a wall seen from a room or a terrace, also above and below its openings */
export function wallFaces(v: Home): Face[] {
  if (!inside.has(v)) {
    const all = verticalFaces(v);
    inside.set(v, [...all.filter((c) => v.rooms.some((e) => e.id === c.finish)), ...terraceFaces(v, all)]);
  }
  return inside.get(v)!;
}
const cache = new WeakMap<Home, Face[]>();
/** Whole wall stretches, from floor to ceiling, where something can be hung or placed */
export function panePieces(v: Home): Face[] {
  if (!cache.has(v)) cache.set(v, wallFaces(v).filter((c) => c.y0 === 0 && c.y1 === v.clearHeight));
  return cache.get(v)!;
}

const runs = new WeakMap<Home, Map<string, Face[]>>();
/** Stretches of wall with no gap from one height to another. Under a window there is wall for a radiator or a socket. */
export function runsAt(v: Home, y0: number, y1: number): Face[] {
  if (!runs.has(v)) runs.set(v, new Map());
  const [known, key] = [runs.get(v)!, `${y0}|${y1}`];
  if (known.has(key)) return known.get(key)!;
  const r: Face[] = [];
  for (const c of wallFaces(v).filter((q) => q.y0 <= y0 + 0.005 && q.y1 >= y1 - 0.005).sort((a, b) => a.u0 - b.u0)) {
    const before = r.find((q) => q.axis === c.axis && q.normal === c.normal && q.finish === c.finish && Math.abs(q.pos - c.pos) < 0.001 && Math.abs(q.u1 - c.u0) < 0.005);
    if (before) before.u1 = Math.max(before.u1, c.u1);
    else r.push({ ...c, y0, y1 });
  }
  known.set(key, r);
  return r;
}
/** Where something can go on the wall: the parts of the plan, the outlets, the trays and the baths also fit under a window */
const spotsOf = (m: Furniture, v: Home) => (m.moves || isOutlet(m) || isBase(m) || m.leans ? runsAt(v, ...heights(m)) : panePieces(v));

const TURN = { x: { 1: 0, [-1]: 180 }, z: { 1: 90, [-1]: 270 } } as Record<'x' | 'z', Record<number, number>>;
/** What makes no sense in the middle of a room */
const WALL_ONLY = new Set(['bookcase', 'dresser', 'sideboard', 'glass-cabinet', 'wardrobe', 'fitted-wardrobe', 'kitchen-tall', 'bathroom-cabinet', 'towel-ladder', 'floor-mirror']);
/** What goes head-on into its parking space and never across it */
export const VEHICLE = new Set(['car', 'coupe', 'sedan', 'suv', 'van', 'motorbike', 'smart-2', 'microlino', 'microverdi', 'scooter', 'moped', 'sport-bike', 'trail-bike', 'custom-bike']);
const mm = (n: number) => Math.round(n * 1000) / 1000;

/** The item with its back on a stretch, centred on `u` or as near as it fits. Null if the stretch is narrow. */
export function onPane(m: Furniture, c: Face, u: number, y = m.y): Furniture | null {
  const [w, d] = m.size;
  if (c.u1 - c.u0 < w) return null;
  const t = mm(Math.min(Math.max(u, c.u0 + w / 2), c.u1 - w / 2));
  const s = mm(c.pos + c.normal * (d / 2 + 0.002));
  return { ...m, center: c.axis === 'x' ? [t, s] : [s, t], turn: TURN[c.axis][c.normal], room: c.finish, ...(y !== undefined && { y: mm(y) }) };
}

/** Between which heights something fixed to a room's wall can go */
export function heightMargin(m: Furniture, home: Home): [number, number] {
  const v = seenFrom(home, levelOf(home, m.room));
  const ceiling = Math.min(v.rooms.some((e) => e.id === m.room) ? Infinity : v.clearHeight, ceilingOver(v, m.room, outlines(m)));
  return [m.leans ? 0 : 0.1, Math.max(0.1, mm(ceiling - m.size[2] - 0.02))];
}

/** Which way `u` grows on a stretch, seen from the front */
export const direction = (c: Face) => (c.axis === 'x' ? c.normal : -c.normal) as 1 | -1;

/** From above, the wall place nearest to a point of the floor */
export function onNearbyWall(m: Furniture, [x, z]: Point, v: Home, reach = 0.8): Furniture | null {
  let best: { d: number; q: Furniture } | null = null;
  for (const c of spotsOf(m, v)) {
    const [u, s] = c.axis === 'x' ? [x, z] : [z, x];
    // The other side of the wall is always further away than this one
    const outside = (s - c.pos) * c.normal;
    const d = Math.hypot(Math.max(c.u0 - u, 0, u - c.u1), outside < 0 ? outside * 2 : outside);
    if (best && d >= best.d) continue;
    const q = onPane(m, c, u);
    if (q) best = { d, q };
  }
  return best && best.d < reach ? best.q : null;
}

/** Height of a picture: its centre at eye level unless told otherwise, and always below the ceiling */
export function pictureHeight(m: Furniture, home: Home, room: string, center = 1.5) {
  const v = seenFrom(home, levelOf(home, room));
  const ceiling = v.rooms.find((e) => e.id === room)?.ceiling ?? v.clearHeight;
  return Math.min(Math.max(center - m.size[2] / 2, 0.1), ceiling - m.size[2] - 0.05);
}

/** First free place in a room for something new, as near as possible to a point and without landing on whoever is looking */
export function findSpot(m: Furniture, room: string, nearby: Point, all: Furniture[], v: Home, person?: Point): Furniture | null {
  if (onGlass(m)) return freeWindow(m, room, nearby, all, v);
  if (isEnclosure(m)) {
    const s = freeSeat(m, room, nearby, all, v);
    if (s) return s;
  }
  const farOff = (q: Furniture) => Math.hypot(q.center[0] - nearby[0], q.center[1] - nearby[1]);
  const on = (q: Furniture) => !!person && planRects(q).some(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - person[0], 0, person[0] - x1), Math.max(z0 - person[1], 0, person[1] - z1)) < 0.5);
  const first = (spots: Furniture[]) => spots.sort((a, b) => farOff(a) - farOff(b)).find((q) => !on(q) && !problems(q, all, v).length) ?? null;
  const picture = m.type === 'picture';
  const hung = driving(m) === 'wall';
  if (m.type === 'shower-fitting') for (const p of showerWalls(m, room, all, v)) {
    const q = onNearbyWall(m, p, v, 0.1);
    if (q && q.room === room && !problems(q, all, v).length) return q;
  }
  if (m.y && !hung) {
    // What stands on furniture at home is left on another piece with room for it or, failing that, on the floor
    const spots: Furniture[] = [];
    for (const { height, outlines: lid } of lids(all, v).filter((t) => t.height < 1.35))
      for (const c of lid) {
        const [x0, z0, x1, z1] = envelope(c);
        for (let x = x0; x <= x1; x += 0.05)
          for (let z = z0; z <= z1; z += 0.05)
            for (const turn of [0, 90, 180, 270]) {
              const q = { ...m, room, center: [mm(x), mm(z)] as Point, turn, y: mm(height) };
              if (zoneAt(q.center, v)?.id === room && outlines(q).every((p) => fitsIn(p, c))) spots.push(q);
            }
      }
    const s = first(spots);
    if (s) return s;
    m = { ...m, y: 0 };
  }
  if ((m.type === 'kitchen-base' && m.design === 'corner') || (isBase(m) && m.againstWall)) {
    // Its two backs, against two walls that meet: the end of one that has another across, on its left
    const panes = spotsOf(m, v).filter((q) => q.finish === room);
    const corners = panes.flatMap((c) => {
      // The other wall comes towards the room: a corner that sticks out holds nothing
      const inFront = c.pos + c.normal * 0.1;
      // What is a rectangle fits in either end
      const ends = direction(c) > 0 ? [c.u0, c.u1] : [c.u1, c.u0];
      return ends.slice(0, m.footprint ?? wetFootprint(m) ? 1 : 2).flatMap((end) => {
        const meets = panes.some((q) => q.axis !== c.axis && Math.abs(q.pos - end) < 0.01 && q.u0 < inFront && q.u1 > inFront);
        const q = meets ? onPane(m, c, end) : null;
        return q ? [q] : [];
      });
    });
    const s = first(corners);
    if (s) return s;
  }
  if (hung || m.againstWall) {
    const spots: Furniture[] = [];
    for (const c of spotsOf(m, v).filter((q) => q.finish === room))
      for (let u = c.u0; u <= c.u1; u += 0.1) {
        const q = onPane(m, c, u, picture ? pictureHeight(m, v, room) : undefined);
        // Under a slope it goes lower, if there is wall enough
        const [low, high] = q && picture ? heightMargin(q, v) : [0, 0];
        if (q) spots.push(picture && q.y! > high ? { ...q, y: Math.max(low, high) } : q);
      }
    // A picture is not put behind something that hides it
    const covered = (q: Furniture) => picture && all.some((o) => o.type !== 'picture' && !flatShape(o) && heights(o)[1] > q.y! + 0.1 && heights(o)[0] < heights(q)[1] && Math.hypot(o.center[0] - q.center[0], o.center[1] - q.center[1]) < 0.5);
    const s = first(spots.filter((q) => !covered(q)));
    if (s || hung || WALL_ONLY.has(m.type)) return s;
  }
  const over: Furniture[] = [];
  if (driving(m) === 'ceiling') {
    m = underCeiling({ ...m, room }, v);
    // Over a table that has no lamp yet
    const lampless = m.type === 'island-hood' || m.type === 'ceiling-fan' || m.type === 'projection-screen' || ON_CEILING.has(m.type) ? [] : all.filter((q) => q.room === room && /^(round-)?table$/.test(q.type) && q.size[2] > 0.65 && !q.againstWall && !all.some((l) => /^(pendant|linear-lamp)$/.test(l.type) && Math.hypot(l.center[0] - q.center[0], l.center[1] - q.center[1]) < 0.5));
    for (const q of lampless) over.push({ ...m, center: q.center, turn: m.size[0] > m.size[1] ? q.turn % 180 : 0 });
  }
  const above = first(over);
  if (above) return above;
  /** Spotlights are spread over the ceiling, not one against another */
  const apart = (q: Furniture) => m.type !== 'ceiling-fitting' || !all.some((o) => o.type === 'ceiling-fitting' && Math.hypot(o.center[0] - q.center[0], o.center[1] - q.center[1]) < (m.size[0] + o.size[0]) / 2 + 0.7);
  const poly = [...v.rooms, ...v.terraces].find((z) => z.id === room)!.polygon;
  const [xs, zs] = [poly.map((p) => p[0]), poly.map((p) => p[1])];
  const spots: Furniture[] = [];
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.1)
    for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.1)
      if (zoneAt([x, z], v)?.id === room) for (const turn of m.size[0] === m.size[1] || VEHICLE.has(m.type) ? [0] : [0, 90]) spots.push({ ...m, room, center: [mm(x), mm(z)], turn });
  if (isBase(m) && !m.againstWall) {
    // Away from the walls, with room for a curtain around it
    const roomy = first(spots.map((q) => ({ ...q, size: [m.size[0] + 0.24, m.size[1] + 0.24, m.size[2]] })));
    if (roomy) return { ...roomy, size: m.size };
  }
  return first(spots.filter(apart)) ?? first(spots);
}
