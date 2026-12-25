import { curvedFaces, verticalFaces, type Face, type Facet } from './geometry';
import { roofsOf, skylightsOf } from './roofs';
import type { Furniture, Home, Material, MaterialDef, Opening, Point, Side, Style } from './types';

/** Height of a skirting board when nothing else is said, and between which it can be chosen */
export const SKIRTING = 0.08;
export const SKIRTING_LIMITS: [number, number] = [0.03, 0.25];
/** How far it stands out from the wall */
export const SKIRTING_DEPTH = 0.012;

const lookOf = (c: Face): Side => (c.axis === 'x' ? (c.normal === 1 ? 'S' : 'N') : c.normal === 1 ? 'E' : 'W');
const plane = (c: Face) => [c.finish, c.axis, c.normal, c.pos.toFixed(3)].join('|');

/**
 * What the wall a face belongs to is called, as seen from its room: the id of the wall and the way it looks. Several in line,
 * such as those on either side of a pillar, are only one, called after the first.
 */
export function wallKeys(faces: Face[]): (c: Face) => string {
  const first = new Map<string, string>();
  for (const c of faces) if (!first.has(plane(c))) first.set(plane(c), `${c.wall}:${lookOf(c)}`);
  return (c) => first.get(plane(c)) ?? '';
}
/** The same on a curved wall, with its inner and its outer side. Its ends go like the rest of the room. */
export const curveKey = (c: Facet) => (c.side ? `${c.wall}:${c.side}` : '');

/** One wall of a room */
export interface WallSide {
  key: string;
  room: string;
  /** The way it looks, or null if it is curved */
  look: Side | null;
  length: number;
  /** Middle and size of what a frame around it takes: along the plan, and its height */
  box?: { center: Point; size: [number, number, number] };
}

const known = new WeakMap<Home, WallSide[]>();
/** The walls of each room, one by one */
export function wallSides(v: Home): WallSide[] {
  const before = known.get(v);
  if (before) return before;
  const rooms = new Map(v.rooms.map((e) => [e.id, e]));
  const faces = verticalFaces(v);
  const keyOf = wallKeys(faces);
  const groups = new Map<string, Face[]>();
  for (const c of faces) if (rooms.has(c.finish)) groups.set(plane(c), [...(groups.get(plane(c)) ?? []), c]);
  const r: WallSide[] = [...groups.values()].map((all) => {
    const [c] = all;
    // Under a window and over it there is the same stretch of wall
    let [length, reached] = [0, -Infinity];
    for (const { u0, u1 } of [...all].sort((p, q) => p.u0 - q.u0)) {
      length += Math.max(0, u1 - Math.max(u0, reached));
      reached = Math.max(reached, u1);
    }
    const [a, b] = [Math.min(...all.map((q) => q.u0)), Math.max(...all.map((q) => q.u1))];
    const size: [number, number, number] = [b - a, SKIRTING_DEPTH, rooms.get(c.finish)!.ceiling];
    return { key: keyOf(c), room: c.finish, look: lookOf(c), length, box: { center: c.axis === 'x' ? [(a + b) / 2, c.pos] : [c.pos, (a + b) / 2], size } };
  });
  for (const c of curvedFaces(v)) {
    const key = curveKey(c);
    if (!key || !rooms.has(c.finish)) continue;
    const same = r.find((q) => q.key === key && q.room === c.finish);
    if (same) same.length += c.u1 - c.u0;
    else r.push({ key, room: c.finish, look: null, length: c.u1 - c.u0 });
  }
  known.set(v, r);
  return r;
}

/** The wall of a room at a point of its face, and whether it is its skirting board */
export function wallAt(v: Home, [x, y, z]: [number, number, number], style: Style): { room: string; key: string; skirting: boolean } | null {
  const near = SKIRTING_DEPTH + 0.004;
  const faces = verticalFaces(v);
  const c = faces.find((q) => {
    const [u, t] = q.axis === 'x' ? [x, z] : [z, x];
    return v.rooms.some((e) => e.id === q.finish) && Math.abs(t - q.pos) < near && u > q.u0 - near && u < q.u1 + near && y >= q.y0 && y <= q.y1 + 0.001;
  });
  const found = c ? { room: c.finish, key: wallKeys(faces)(c) } : curveAt(v, [x, z], near);
  if (!found) return null;
  const e = style.rooms[found.room];
  return { ...found, skirting: !!e?.skirting && y <= (e.skirtingHeight ?? SKIRTING) + 0.001 };
}
function curveAt(v: Home, p: Point, near: number) {
  for (const c of curvedFaces(v)) {
    const l = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
    const [dx, dz] = [(c.b[0] - c.a[0]) / l, (c.b[1] - c.a[1]) / l];
    const [ex, ez] = [p[0] - c.a[0], p[1] - c.a[1]];
    const along = ex * dx + ez * dz;
    if (along > -near && along < l + near && Math.abs(ex * dz - ez * dx) < near && v.rooms.some((e) => e.id === c.finish) && curveKey(c)) return { room: c.finish, key: curveKey(c) };
  }
  return null;
}

/** The wall an item has its back against, if it is straight */
export function wallBehind(v: Home, m: Pick<Furniture, 'room' | 'center' | 'size' | 'turn'>): string | undefined {
  const a = (m.turn * Math.PI) / 180;
  const [nx, nz] = [Math.sin(a), Math.cos(a)];
  const back: Point = [m.center[0] - (nx * m.size[1]) / 2, m.center[1] - (nz * m.size[1]) / 2];
  const faces = verticalFaces(v);
  const c = faces.find((q) => {
    const [u, t, n] = q.axis === 'x' ? [back[0], back[1], nz] : [back[1], back[0], nx];
    return q.finish === m.room && n * q.normal > 0.9 && Math.abs(t - q.pos) < 0.1 && u > q.u0 && u < q.u1;
  });
  return c && wallKeys(faces)(c);
}

/** What has the finish of the doors, or of the windows: openings in the walls and windows in the roof, with the rooms they are seen from */
const OF_DOORS = new Set<Opening['type']>(['door', 'entrance', 'gate']);
export const joineryOf = (h: Pick<Opening, 'type'>): 'doors' | 'windows' => (OF_DOORS.has(h.type) ? 'doors' : 'windows');
export const openingIds = (v: Home): string[] => [...v.walls.flatMap((m) => (m.openings ?? []).map((h) => h.id)), ...(roofsOf(v).length ? skylightsOf(v).map((s) => s.id) : [])];

/** Doors, windows and skirting boards are painted in the colour of the house if they have no material */
export const PAINTED: MaterialDef = { type: 'plain', color: '#ffffff', roughness: 0.45 };
/** What the skirting board of a room is made of */
export const skirtingOf = (e: Style, id: string): MaterialDef => e.materials[e.rooms[id]?.skirtingMaterial ?? ''] ?? { ...PAINTED, color: e.joinery.skirting, roughness: 0.5 };
/** What a door or a window is made of */
export const joineryDef = (e: Style, h: Pick<Opening, 'id' | 'type' | 'color'>): MaterialDef => {
  const kind = joineryOf(h);
  return e.materials[e.openings?.[h.id] ?? ''] ?? { ...PAINTED, color: (kind === 'windows' && h.color) || e.joinery[kind] };
};

/** Whether a material of the library can go on doors, windows or skirting boards. These can also go like a floor. */
export const suits = (m: Pick<Material, 'appliesTo' | 'def'>, s: 'doors' | 'windows' | 'skirting') =>
  m.appliesTo.includes('fronts') || (s === 'skirting' && m.appliesTo.includes('floor') && m.def.type !== 'carpet');
