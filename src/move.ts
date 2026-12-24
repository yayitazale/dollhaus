import { driving, problems, underCeiling } from './fitting';
import { verticalFaces, type Face } from './geometry';
import { goesWith } from './modules';
import type { Furniture, Point, Home } from './types';

export interface Trial {
  /** The item and what goes with it, already in its new place */
  movedOnes: Furniture[];
  /** Reasons why it cannot stay like that */
  problems: string[];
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

/** Takes an item to its new place with what it carries and, if it is a table, its chairs. `whole`: with the rest of its modular sofa. */
export function carry(m: Furniture, a: Furniture, all: Furniture[], whole = false): Furniture[] {
  const turn = a.turn - m.turn;
  const r = (turn * Math.PI) / 180;
  const straightOne = Math.abs(turn % 90) < 1e-6;
  const [sine, cos] = straightOne ? [Math.round(Math.sin(r)), Math.round(Math.cos(r))] : [Math.sin(r), Math.cos(r)];
  const up = (a.y ?? 0) - (m.y ?? 0);
  return goesWith(m, all, whole).map((q) => {
    if (q.id === m.id) return a;
    const [x, z] = [q.center[0] - m.center[0], q.center[1] - m.center[1]];
    return { ...q, center: [mm(a.center[0] + x * cos + z * sine), mm(a.center[1] - x * sine + z * cos)] as Point, turn: turning(q.turn + turn), room: a.room, ...(up && { y: mm((q.y ?? 0) + up) }) };
  });
}

/** Tries an item in another place, turn or height */
export function tryOut(m: Furniture, a: Furniture, all: Furniture[], v: Home, name?: (id: string) => string, whole = false): Trial {
  const movedOnes = carry(m, underCeiling(a, v), all, whole);
  const added = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
  return { movedOnes, problems: [...new Set(movedOnes.flatMap((q) => problems(q, added, v, name)))] };
}

const faces = new WeakMap<Home, Face[]>();
/** The item is touching a wall below this distance */
const TOUCHES = 0.03;
/** Where the centre goes after one or more quarter turns so that each side that was against a wall still is. Null if none was. */
function stillAgainst(m: Furniture, turn: number, v: Home): { center: Point; free: Point[] } | null {
  if (m.turn % 90 || turn % 90) return null;
  if (!faces.has(v)) faces.set(v, verticalFaces(v).filter((c) => c.y0 === 0));
  const half = (g: number): Point => (g % 180 ? [m.size[1] / 2, m.size[0] / 2] : [m.size[0] / 2, m.size[1] / 2]);
  const [before, after] = [half(m.turn), half(turn)];
  const center: Point = [...m.center];
  const free: Point[] = [];
  for (const i of [0, 1] as const) {
    const j = 1 - i;
    // A wall along x is touched moving in z, and the other way round
    const wall = faces.get(v)!.find((c) => {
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
