import { withLoad, driving, problems } from './fitting';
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

/** Takes an item to its new place with what it carries and, if it is a table, its chairs */
export function carry(m: Furniture, a: Furniture, all: Furniture[]): Furniture[] {
  const turn = a.turn - m.turn;
  const r = (turn * Math.PI) / 180;
  const straightOne = Math.abs(turn % 90) < 1e-6;
  const [sine, cos] = straightOne ? [Math.round(Math.sin(r)), Math.round(Math.cos(r))] : [Math.sin(r), Math.cos(r)];
  const up = (a.y ?? 0) - (m.y ?? 0);
  return withLoad(m, all).map((q) => {
    if (q.id === m.id) return a;
    const [x, z] = [q.center[0] - m.center[0], q.center[1] - m.center[1]];
    return { ...q, center: [mm(a.center[0] + x * cos + z * sine), mm(a.center[1] - x * sine + z * cos)] as Point, turn: turning(q.turn + turn), room: a.room, ...(up && { y: mm((q.y ?? 0) + up) }) };
  });
}

/** Tries an item in another place, turn or height */
export function tryOut(m: Furniture, a: Furniture, all: Furniture[], v: Home, name?: (id: string) => string): Trial {
  const movedOnes = carry(m, a, all);
  const added = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
  return { movedOnes, problems: [...new Set(movedOnes.flatMap((q) => problems(q, added, v, name)))] };
}

/** How far an item moves away from what is in its way when turned */
const APART = 0.6;
/** Turns an item. If it is on the floor and bumps into the wall or another one, it moves away just enough to fit. */
export function turned(m: Furniture, turn: number, all: Furniture[], v: Home, name?: (id: string) => string): Trial {
  const a = { ...m, turn: turning(turn) };
  const r = tryOut(m, a, all, v, name);
  if (!r.problems.length || driving(m) !== 'floor') return r;
  for (let d = 0.03; d <= APART; d += 0.03)
    for (let i = 0; i < 16; i++) {
      const w = (i * Math.PI) / 8;
      const b = { ...a, center: [mm(m.center[0] + Math.cos(w) * d), mm(m.center[1] + Math.sin(w) * d)] as Point };
      // First the item alone, which is what almost always fails
      if (problems(b, all, v).length && withLoad(m, all).length === 1) continue;
      const q = tryOut(m, b, all, v, name);
      if (!q.problems.length) return q;
    }
  return r;
}
