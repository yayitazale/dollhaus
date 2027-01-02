import { arcPoint, arcSteps } from './curves';
import { builtIn, sameDesign } from './variant';
import { area, doOverlap, fromRect, inside, type Outline } from './geometry';
import { t } from './i18n';
import { isStairs, landing, stairsOf } from './stairs';
import { fixedWall, openPart } from './walls';
import type { Space } from './spaces';
import type { Fixture, Home, Point, Rect, Side, Wall } from './types';
import type { KnownPlan } from './works';
import type { Parts } from './whole';

export type StairsShape = 'straight' | 'l' | 'u' | 'spiral';
/** Depth of a step, to work out how much room some stairs take */
const TREAD = 0.27;
const mm = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The plan a new floor starts from: the outer walls of the one beside it, with its windows, and all that is inside them as one room. Over
 * it there is no front door, and under the ground there is nothing to open.
 */
export function planOfNewFloor(beside: Home, where: 'above' | 'below', name: string): Home {
  const outer = (m: Wall) => m.type === 'facade' || m.type === 'party-wall' || fixedWall(beside, m.id) === 'outside';
  /** A flue or a pillar that is in the middle of nothing would be a hole in the room */
  const touches = (m: Wall) => beside.walls.some((q) => outer(q) && !q.arc && doOverlap([m.rect[0] - 0.02, m.rect[1] - 0.02, m.rect[2] + 0.02, m.rect[3] + 0.02], q.rect, 0));
  const drop = beside.walls.filter((m) => !outer(m) && (m.type === 'partition' || (!m.arc && !touches(m))));
  const kept = beside.walls.filter((m) => !drop.includes(m));
  const own = beside.rooms.filter((z) => !z.shared);
  // What the inner walls take counts as one more room, and then everything that touches with no wall is one
  const inner: Home = { ...beside, walls: kept, rooms: [...own, ...drop.map((m) => ({ ...own[0], id: `gap-${m.id}`, polygon: shapeOf(m) }))] };
  const outlines = new Map<string, Point[]>();
  for (const z of own) {
    const polygon = openPart(inner, z.id) ?? z.polygon;
    outlines.set(JSON.stringify(polygon), polygon);
  }
  // A ring around a courtyard cannot be one outline: then the floor keeps the inner walls, without their doors
  const holed = [...outlines.values()].some((p) => own.filter((z) => inside(z.view.pos, p)).reduce((n, z) => n + area(z.polygon), 0) * 1.3 + 3 < area(p));
  const parts = holed ? own.map((z) => z.polygon) : [...outlines.values()];
  const rooms = parts.map((polygon, i, all) => {
    const from = own.find((z) => inside(z.view.pos, polygon)) ?? own[0];
    const [xs, zs] = [0, 1].map((k) => polygon.map((p) => p[k]));
    const middle: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    return {
      id: `room-${i + 1}`, name: all.length > 1 ? `${name} ${i + 1}` : name, surface: Math.round(area(polygon) * 100) / 100, ceiling: beside.clearHeight,
      polygon, view: from.view, ...(!inside(middle, polygon) && { label: from.view.pos }),
    };
  });
  let windows = 0;
  const walls = (holed ? beside.walls : kept).map((m): Wall => {
    const openings = where === 'below' || !outer(m) ? [] : (m.openings ?? []).filter((h) => h.type === 'window' || h.type === 'balcony-door').map((h) => {
      const { name: _, ...rest } = h;
      // With no terrace to go out to, a balcony door is a window
      return { ...rest, id: `window-${++windows}`, name: t('Window {0}', windows), type: 'window' as const, sill: h.type === 'balcony-door' ? 0.9 : h.sill };
    });
    return { ...m, openings };
  });
  const over = beside.roof.length ? beside.roof : beside.slab;
  const { map, site, framing, neighbours } = beside;
  return {
    clearHeight: beside.clearHeight, map, site, framing, neighbours, slab: where === 'above' ? over : beside.slab, roof: where === 'above' ? over : beside.slab,
    entrance: 'room-1', rooms, walls, terraces: [], fixtures: [], bulkheads: [], railings: [], dividers: [],
    lights: rooms.map((z, i) => ({ id: `light-${i + 1}`, name: t('Ceiling light'), room: z.id, points: [z.label ?? middleOf(z.polygon)], elevation: beside.clearHeight, strength: 1.5 })),
  };
}
const shapeOf = (m: Wall): Point[] => {
  if (!m.arc) return fromRect(m.rect);
  const steps = arcSteps(m.arc);
  return [...steps.map((g) => arcPoint(m.arc!, m.arc!.outer, g)), ...[...steps].reverse().map((g) => arcPoint(m.arc!, m.arc!.inner, g))];
};
const middleOf = (polygon: Outline): Point => {
  const [xs, zs] = [0, 1].map((k) => polygon.map((p) => p[k]));
  return [mm((Math.min(...xs) + Math.max(...xs)) / 2), mm((Math.min(...zs) + Math.max(...zs)) / 2)];
};

// --- What is lost with a floor ---

export interface Lost {
  rooms: number;
  furniture: number;
  fittings: number;
  /** Staircases that are there, or get there */
  stairs: number;
  /** Per plan, how many of its layouts have something of their own on that floor, and whether it has building work there */
  plans: { name: string; layouts: number; works: boolean }[];
}

export function lostWith(e: Space, below: Space | undefined, plans: KnownPlan[], layouts: Parts[]): Lost {
  const today = builtIn(e)[0];
  const stairs = e.data.fixtures.filter((q) => q.type === 'stairs' || q.type === 'stairwell').length
    // One that starts below and does not show as a hole up here, because it does not get there, goes too
    + (below?.data.fixtures.filter((q) => q.type === 'stairs' && !e.data.fixtures.some((w) => w.stairs === q.id)).length ?? 0);
  return {
    rooms: e.data.rooms.filter((z) => !z.shared).length,
    furniture: e.layout.furniture.length,
    fittings: e.data.fixtures.filter((q) => !isStairs(q)).length,
    stairs,
    plans: plans.map((p) => ({
      name: p.name,
      works: Object.keys(p.works.floors?.[e.id] ?? {}).length > 0,
      layouts: layouts.filter((parts) => {
        const v = parts.get(e.id);
        return v && v.of === p.id && !sameDesign(v, today);
      }).length,
    })).filter((p) => p.layouts || p.works),
  };
}

// --- Stairs that are being placed ---

/** What some stairs take to climb that much, across and along the way one steps onto them */
export function stairsSize(shape: StairsShape, rise: number): [number, number] {
  const steps = Math.max(3, Math.round(rise / 0.18));
  if (shape === 'spiral') return [1.8, 1.8];
  const half = mm(Math.ceil((steps - 2) / 2) * TREAD);
  if (shape === 'l') return [mm(0.9 + half), mm(0.9 + half)];
  if (shape === 'u') return [1.9, mm(0.9 + half)];
  return [0.9, mm((steps - 1) * TREAD)];
}

/** The rectangle of some stairs whose middle is at a point, against the walls that are near */
export function stairsAt(e: Space, [x, z]: Point, shape: StairsShape, front: Side, rise: number): Rect {
  const [w, d] = stairsSize(shape, rise);
  const [sx, sz] = front === 'E' || front === 'W' ? [d, w] : [w, d];
  const grain = (n: number) => Math.round(n * 20) / 20;
  const rect: Rect = [grain(x - sx / 2), grain(z - sz / 2), 0, 0];
  rect[2] = mm(rect[0] + sx);
  rect[3] = mm(rect[1] + sz);
  for (const k of [0, 1] as const) {
    let best: number | null = null;
    for (const m of e.data.walls) {
      // Only walls beside it: those it would run into or along
      if (m.arc || Math.min(rect[3 - k], m.rect[3 - k]) - Math.max(rect[1 - k], m.rect[1 - k]) < 0.1) continue;
      for (const by of [m.rect[k + 2] - rect[k], m.rect[k] - rect[k + 2]]) if (Math.abs(by) < 0.3 && (best === null || Math.abs(by) < Math.abs(best))) best = by;
    }
    if (best !== null) {
      rect[k] = mm(rect[k] + best);
      rect[k + 2] = mm(rect[k + 2] + best);
    }
  }
  return rect;
}

const shrunk = ([a, b, c, d]: Rect): Point[] => [[a + 0.02, b + 0.02], [c - 0.02, b + 0.02], [c - 0.02, d - 0.02], [a + 0.02, d - 0.02]];
/** Why some stairs cannot be there: `walls` if they are not inside a room and clear of them, or `top` if they come out where there is no floor. Null if they can. */
export function wrongStairs(e: Space, above: Space, q: Fixture): 'walls' | 'top' | null {
  const s = stairsOf(q);
  const zones = [...e.data.rooms, ...e.data.terraces].filter((z) => !z.shared);
  const clear = s.parts.every((part) => shrunk(part).every((p) => zones.some((z) => inside(p, z.polygon)))
    && !e.data.walls.some((m) => !m.arc && Math.min(part[2], m.rect[2]) - Math.max(part[0], m.rect[0]) > 0.02 && Math.min(part[3], m.rect[3]) - Math.max(part[1], m.rect[1]) > 0.02));
  if (!clear || !zones.some((z) => inside(landing(s, 'foot'), z.polygon))) return 'walls';
  const out = landing(s, 'top');
  return [...above.data.rooms, ...above.data.terraces].some((z) => inside(out, z.polygon)) ? null : 'top';
}
