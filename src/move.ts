import { onGlass, onWindow } from './curtains';
import { driving, flatShape, heights, heldOnes, isChair, isLow, lids, problems, underCeiling } from './fitting';
import { fixedHeights } from './fixture-heights';
import { envelope, inside, isStraight, outlines, verticalFaces, type Face } from './geometry';
import { t } from './i18n';
import { goesWith, unitOf } from './modules';
import { isLeaning, leaned } from './pictures';
import type { Furniture, Point, Home } from './types';
import { heightMargin, panePieces, VEHICLE } from './wall';
import { zoneAt } from './walk';
import { isEnclosure, isOnBase, sharePlace } from './wet-room';

export interface Trial {
  /** The item and what goes with it, already in its new place */
  movedOnes: Furniture[];
  /** Reasons why it cannot stay like that */
  problems: string[];
  /** It would take something locked with it, so it cannot even be left there to be put right later */
  held?: boolean;
}

const mm = (n: number) => Math.round(n * 1000) / 1000;
/** Any turn, between 0 and 360 */
export const turning = (g: number) => {
  const r = Math.round((((g % 360) + 360) % 360) * 10) / 10;
  return r === 360 ? 0 : r;
};
/** Near multiples of 45 degrees, the turn sticks to them */
export const withSnap = (g: number, snap = 3) => {
  const straightOne = Math.round(g / 45) * 45;
  return turning(Math.abs(g - straightOne) <= snap ? straightOne : Math.round(g));
};

/** Takes an item to its new place with what it carries and, if it is a table, its chairs, and whatever it is grouped with. `whole`: with the rest of its modular sofa. */
export function carry(m: Furniture, a: Furniture, all: Furniture[], whole = false): Furniture[] {
  const turn = a.turn - m.turn;
  const r = (turn * Math.PI) / 180;
  const straightOne = Math.abs(turn % 90) < 1e-6;
  const [sine, cos] = straightOne ? [Math.round(Math.sin(r)), Math.round(Math.cos(r))] : [Math.sin(r), Math.cos(r)];
  // A group stays on the floor whichever of its pieces is dragged
  const up = m.group ? 0 : (a.y ?? 0) - (m.y ?? 0);
  return goesWith(m, all, whole).map((q) => {
    if (q.id === m.id) return a;
    const [x, z] = [q.center[0] - m.center[0], q.center[1] - m.center[1]];
    return { ...q, center: [mm(a.center[0] + x * cos + z * sine), mm(a.center[1] - x * sine + z * cos)] as Point, turn: turning(q.turn + turn), room: a.room, ...(up && { y: mm((q.y ?? 0) + up) }) };
  });
}

/** Tries an item in another place, turn or height */
export function tryOut(m: Furniture, a: Furniture, all: Furniture[], v: Home, name?: (id: string) => string, whole = false): Trial {
  // Taken off its tray or its bath, a screen stands on the floor
  if (a.y && isEnclosure(a) && !isOnBase(a, all, v)) a = { ...a, y: 0 };
  // A leaning picture goes along its wall, up onto the furniture and down to the floor
  if (isLeaning(a)) a = leaned(a, all, v);
  const movedOnes = carry(m, onGlass(m) ? onWindow(m, a, all, v) : underCeiling(a, v), all, whole).map((q) => (q.id === m.id ? q : underCeiling(q, v)));
  const added = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
  const held = heldOnes(movedOnes, all, m.id, name);
  return { movedOnes, problems: [...new Set([...held, ...movedOnes.flatMap((q) => problems(q, added, v, name))])], ...(held.length && { held: true }) };
}

const faces = new WeakMap<Home, Face[]>();
/** Stretches of wall that reach the floor */
function floorFaces(v: Home): Face[] {
  if (!faces.has(v)) faces.set(v, verticalFaces(v).filter((c) => c.y0 === 0));
  return faces.get(v)!;
}
/** The item is touching a wall below this distance */
const TOUCHES = 0.03;
/** Where the centre goes after one or more quarter turns so that each side that was against a wall still is. Null if none was. */
function stillAgainst(m: Furniture, turn: number, v: Home): { center: Point; free: Point[] } | null {
  if (m.turn % 90 || turn % 90) return null;
  const half = (g: number): Point => (g % 180 ? [m.size[1] / 2, m.size[0] / 2] : [m.size[0] / 2, m.size[1] / 2]);
  const [before, after] = [half(m.turn), half(turn)];
  const center: Point = [...m.center];
  const free: Point[] = [];
  for (const i of [0, 1] as const) {
    const j = 1 - i;
    // A wall along x is touched moving in z, and the other way round
    const wall = floorFaces(v).find((c) => {
      const gap = (m.center[i] - c.pos) * c.normal - before[i];
      return c.axis === (i ? 'x' : 'z') && c.finish === m.room && Math.abs(gap) < TOUCHES && c.u0 < m.center[j] + before[j] - TOUCHES && c.u1 > m.center[j] - before[j] + TOUCHES;
    });
    if (wall) center[i] = mm(m.center[i] + wall.normal * (after[i] - before[i]));
    else free.push(i ? [0, 1] : [1, 0]);
  }
  return free.length < 2 ? { center, free } : null;
}

/** How far an item moves away from what is in its way when turned */
const APART = 0.6;
/** Turns an item. With quarter turns it stays against its wall. If it is on the floor and bumps into the wall or another one, it moves away just enough to fit. */
export function turned(m: Furniture, turn: number, all: Furniture[], v: Home, name?: (id: string) => string, whole = false): Trial {
  const a = { ...m, turn: turning(turn) };
  const r = tryOut(m, a, all, v, name, whole);
  if (driving(m) !== 'floor') return r;
  const wall = stillAgainst(m, a.turn, v);
  if (wall)
    for (let d = 0; d <= APART; d += 0.05)
      for (const [x, z] of d ? wall.free.flatMap(([x, z]) => [[x * d, z * d], [-x * d, -z * d]]) : [[0, 0]]) {
        const q = tryOut(m, { ...a, center: [mm(wall.center[0] + x), mm(wall.center[1] + z)] }, all, v, name, whole);
        if (!q.problems.length) return q;
      }
  if (!r.problems.length) return r;
  for (let d = 0.03; d <= APART; d += 0.03)
    for (let i = 0; i < 16; i++) {
      const w = (i * Math.PI) / 8;
      const b = { ...a, center: [mm(m.center[0] + Math.cos(w) * d), mm(m.center[1] + Math.sin(w) * d)] as Point };
      // First the item alone, which is what almost always fails
      if (goesWith(m, all, whole).length === 1 && problems(b, all, v).length) continue;
      const q = tryOut(m, b, all, v, name, whole);
      if (!q.problems.length) return q;
    }
  return r;
}

/** Something in front of one side of an item: how far it is, negative if the item goes into it, and which way it faces */
interface Gap {
  gap: number;
  normal: 1 | -1;
  /** The other item, or nothing if it is a wall */
  id?: string;
}
/** What the item has in front of its sides moving in x (0) or in z (1): the walls of its room and what stands there, except `moving`, which goes with it */
export function gapsOf(m: Furniture, i: 0 | 1, all: Furniture[], moving: Set<string>, v: Home): Gap[] {
  if (!isStraight(m.turn)) return [];
  const isRoom = (id: string) => v.rooms.some((e) => e.id === id);
  const j = 1 - i;
  const [y0, y1] = heights(m);
  const sameHeight = ([a, b]: [number, number]) => Math.min(b, y1) - Math.max(a, y0) > 0.005;
  const isTable = (q: Furniture) => q.type === 'desk' || q.type === 'table' || q.type === 'round-table';
  const goesUnder = (q: Furniture) => (isLow(m) && isTable(q)) || (isLow(q) && isTable(m));
  // A chair goes under the table, low drawers under the desk, and anything goes on a rug
  const free = (q: Furniture) => goesUnder(q) || sharePlace(m, q) || moving.has(q.id) || q.room !== m.room || flatShape(q) || isChair(q) || !isStraight(q.turn) || !sameHeight(heights(q));
  const others = flatShape(m) || isChair(m) ? [] : [
    ...all.filter((q) => !free(q)).flatMap((q) => outlines(q).map((o) => ({ id: q.id, rect: envelope(o) }))),
    ...v.fixtures.filter((q) => sameHeight(fixedHeights(q))).map(({ id, rect }) => ({ id, rect })),
  ];
  return outlines(m).flatMap((o) => {
    const r = envelope(o);
    const middle = (r[i] + r[i + 2]) / 2;
    const beside = (from: number, to: number) => from < r[j + 2] - TOUCHES && to > r[j] + TOUCHES;
    const gap = (pos: number, normal: 1 | -1) => (normal > 0 ? r[i] - pos : pos - r[i + 2]);
    return [
      ...floorFaces(v)
        .filter((c) => c.axis === (i ? 'x' : 'z') && (isRoom(m.room) ? c.finish === m.room : !isRoom(c.finish)) && c.y1 > y0 && beside(c.u0, c.u1) && (middle - c.pos) * c.normal > 0)
        .map((c): Gap => ({ gap: gap(c.pos, c.normal), normal: c.normal })),
      ...others.filter(({ rect }) => beside(rect[j], rect[j + 2])).flatMap(({ id, rect }): Gap[] =>
        middle > rect[i + 2] ? [{ gap: gap(rect[i + 2], 1), normal: 1, id }] : middle < rect[i] ? [{ gap: gap(rect[i], -1), normal: -1, id }] : []),
    ];
  });
}

/** Whether what stands on something still has it under its centre */
const isHeld = (m: Furniture, all: Furniture[], v: Home) =>
  !m.y || isEnclosure(m) || driving(m) === 'wall' || lids(all.filter((q) => q.id !== m.id), v).some((l) => Math.abs(l.height - m.y!) < 0.03 && l.outlines.some((c) => inside(m.center, c)));

/** All the furniture with what goes with a grouped item already in its new place, since it may stand on something of its group */
const after = (m: Furniture, a: Furniture, all: Furniture[], whole: boolean) => {
  if (!m.group) return all;
  const moved = new Map(carry(m, a, all, whole).map((q) => [q.id, q]));
  return all.map((q) => moved.get(q.id) ?? q);
};

/** How near a wall, or another item, something has to be left for it to go against it. On a table everything is near, so it has to be nearer. */
const PULL = { floor: { wall: 0.12, item: 0.08 }, on: { wall: 0.04, item: 0.03 } };
/** The gap left between them, as with what is hung */
const BEHIND = 0.002;
/** An item on its way to `a`, against the walls and the furniture it is near. `a` itself if there is nothing near or it does not fit there. */
export function snapped(m: Furniture, a: Furniture, all: Furniture[], v: Home, whole = false): Furniture {
  if (driving(m) === 'wall' || VEHICLE.has(m.type)) return a;
  const pull = a.y && !isEnclosure(a) ? PULL.on : PULL.floor;
  const unit = new Set(unitOf(m, all, whole).map((q) => q.id));
  const moving = new Set(goesWith(m, all, whole).map((q) => q.id));
  /** Shorter ones first, and staying as it is at the end */
  const shifts = (p: Furniture, i: 0 | 1) => {
    const near = (unit.size > 1 ? carry(m, p, all, whole).filter((q) => unit.has(q.id)) : [p]).flatMap((q) => gapsOf(q, i, all, moving, v))
      // It can be pushed into a wall, but another item is gone past
      .filter((c) => (c.id ? Math.abs(c.gap) < pull.item : c.gap < pull.wall));
    return [...new Set(near.sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap)).map((c) => mm(c.normal * (BEHIND - c.gap))))].slice(0, 2);
  };
  const shift = (p: Furniture, i: 0 | 1, n: number): Furniture => ({ ...p, center: p.center.map((c, k) => (k === i ? mm(c + n) : c)) as Point });
  const [x, z] = [shifts(a, 0), shifts(a, 1)];
  // The nearest side first: once there, the other one may no longer be in front of anything
  const first = !z.length || (x.length && Math.abs(x[0]) <= Math.abs(z[0])) ? 0 : 1;
  const once = (first ? z : x).map((n) => shift(a, first, n));
  const twice = once.flatMap((p) => shifts(p, first ? 0 : 1).map((n) => shift(p, first ? 0 : 1, n)));
  const other = (first ? x : z).map((n) => shift(a, first ? 0 : 1, n));
  return [...twice, ...once, ...other].find((q) => isHeld(q, after(m, q, all, whole), v) && !tryOut(m, q, all, v, undefined, whole).problems.length) ?? a;
}

/** What is hung in a row with others: it goes against the one beside it, level with it */
const IN_ROW = new Set(['kitchen-wall', 'wall-vanity', 'mirror-cabinet', 'wall-bathroom-cabinet']);
/** Something hung on its way to `a`, against what is beside it on its wall. `a` itself if there is nothing near or it does not fit there. */
export function inRow(m: Furniture, a: Furniture, all: Furniture[], v: Home, sameHeight = false): Furniture {
  if (!IN_ROW.has(m.type) || !isStraight(a.turn)) return a;
  const i: 0 | 1 = Math.round(a.turn / 90) % 2 ? 1 : 0;
  const near = gapsOf(a, i, all, new Set([m.id]), v)
    .filter((c) => (c.id ? Math.abs(c.gap) < PULL.floor.item : c.gap < PULL.floor.item))
    .sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap));
  const spots = near.flatMap((c) => {
    const beside: Furniture = { ...a, center: a.center.map((n, k) => (k === i ? mm(n + c.normal * (BEHIND - c.gap)) : n)) as Point };
    const other = all.find((q) => q.id === c.id && IN_ROW.has(q.type));
    // By its lower edge or by its upper one, whichever is nearer
    const [low, high] = other ? [other.y! - a.y!, other.y! + other.size[2] - a.y! - a.size[2]] : [0, 0];
    const up = Math.abs(low) <= Math.abs(high) ? low : high;
    return other && !sameHeight && Math.abs(up) < PULL.floor.item ? [{ ...beside, y: mm(a.y! + up) }, beside] : [beside];
  });
  return spots.find((q) => !tryOut(m, q, all, v).problems.length) ?? a;
}

/** Which way of the plan is the right of something hung, seen from its front */
export const alongWall = (m: Furniture): Point => {
  const r = (m.turn * Math.PI) / 180;
  return [Math.round(Math.cos(r)), -Math.round(Math.sin(r))];
};

/**
 * Moves an item a little: `[x, z]` in the plan, or `up`. If something is in the way it stops just before it.
 * `now` is where it is, if it has already been moved from `m` without settling it. Without `trial`, it cannot move at all.
 */
export function nudged(m: Furniture, now: Furniture, [x, z]: Point, up: number, all: Furniture[], v: Home, name?: (id: string) => string, whole = false): { trial: Trial | null; why: string[] } {
  const hung = driving(m) === 'wall';
  const already = tryOut(m, now, all, v, name, whole).problems;
  const held = isHeld(now, after(m, now, all, whole), v);
  const length = Math.round((Math.abs(x) + Math.abs(z) + Math.abs(up)) * 1000);
  const [min, max] = heightMargin(now, v);
  // What hangs does not leave its stretch of wall
  const pane = hung && !up ? panePieces(v).find((c) => {
    const [u, s] = c.axis === 'x' ? now.center : [now.center[1], now.center[0]];
    return c.finish === now.room && Math.abs((s - c.pos) * c.normal - now.size[1] / 2) < TOUCHES && u >= c.u0 && u <= c.u1;
  }) : undefined;
  const leavesWall = (a: Furniture) => {
    if (up) return up > 0 ? a.y! > max : a.y! < min;
    if (!pane) return false;
    const u = a.center[pane.axis === 'x' ? 0 : 1];
    return u - a.size[0] / 2 < pane.u0 - 0.001 || u + a.size[0] / 2 > pane.u1 + 0.001;
  };
  /** The item `n` millimetres further, with what stops it there */
  const at = (n: number): Trial => {
    const k = n / length;
    const center: Point = [mm(now.center[0] + x * k), mm(now.center[1] + z * k)];
    const a = { ...now, center, room: hung ? now.room : (zoneAt(center, v)?.id ?? now.room), ...(up && { y: mm((now.y ?? 0) + up * k) }) };
    const r = tryOut(m, a, all, v, name, whole);
    // One that was already in the way does not keep it from getting out
    const wrong = r.problems.filter((p) => !already.includes(p));
    if (leavesWall(a)) wrong.push(t('the wall ends there'));
    if (held && !isHeld(a, after(m, a, all, whole), v)) wrong.push(t('there is nothing under it there'));
    return { ...r, problems: wrong };
  };
  // The rules forgive a centimetre inside the wall or another item, which would show when going little by little
  let free = length;
  let stop: Gap | null = null;
  const moving = new Set(goesWith(m, all, whole).map((q) => q.id));
  if (!hung)
    for (const q of carry(m, now, all, whole))
      for (const i of [0, 1] as const)
        for (const c of gapsOf(q, i, all, moving, v)) {
          const n = Math.max(0, Math.floor(c.gap * 1000 + 1e-6));
          if ([x, z][i] * c.normal < 0 && n < free) [free, stop] = [n, c];
        }
  if (!free) return { trial: null, why: [stop?.id ? t('it bumps into: {0}', name?.(stop.id) ?? stop.id) : t('it is against the wall')] };
  const full = at(free);
  if (!full.problems.length) return { trial: full, why: [] };
  let [fits, not] = [0, free];
  while (not - fits > 1) {
    const n = (fits + not) >> 1;
    if (at(n).problems.length) not = n;
    else fits = n;
  }
  return fits ? { trial: at(fits), why: [] } : { trial: null, why: full.problems };
}
