import { t } from './i18n';
import { heights, withLoad, problems } from './fitting';
import { carry } from './move';
import type { Furniture, Point, Home } from './types';

/** Table that opens: `closed` and `open` are its two lengths. The extension comes out of the right end, seen from the front. */
export type Extendable = Furniture & { closed: number; open: number };
export const isExtendable = (m: Furniture): m is Extendable => typeof m.closed === 'number' && typeof m.open === 'number';
export const isItOpen = (m: Extendable) => m.size[0] > m.closed + 0.001;

/** What the corner leg takes up */
const LEG = 0.05;
const mm = (n: number) => Math.round(n * 1000) / 1000;
/** Axes of the item on the plan: along it and from back to front */
function axes(turn: number): { u: Point; w: Point } {
  const r = (turn * Math.PI) / 180;
  return { u: [Math.cos(r), -Math.sin(r)], w: [Math.sin(r), Math.cos(r)] };
}
const more = (p: Point, e: Point, n: number): Point => [mm(p[0] + e[0] * n), mm(p[1] + e[1] * n)];
const pointAt = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];

export interface Extension {
  /** The table with its new length, and what has moved with it */
  movedOnes: Furniture[];
  /** Chairs for the extension: a copy of another one at the table, or a removed one that returns */
  chairs: Furniture[];
  /** Chairs left with no table in front when closing it */
  leftOver: string[];
  /** Reasons why it cannot be done. Empty if it fits. */
  problems: string[];
}

/**
 * Opens or closes a table without moving the end that does not extend. If it does not fit, it slides along just enough, with
 * its chairs and what it carries. `removedSet`: chairs of the table not in place now. `house`: the table in the starting layout.
 */
export function extend(m: Extendable, all: Furniture[], v: Home, removedSet: Furniture[] = [], house?: Furniture, name?: (id: string) => string): Extension {
  const open = !isItOpen(m);
  const { u, w } = axes(m.turn);
  const leaf = m.open - m.closed;
  const long = open ? m.open : m.closed;
  const theirs = (q: Furniture) => q.type === 'chair' && !!m.cluster && q.cluster === m.cluster;
  /** Distance from the end that does not move */
  const start = (q: Furniture) => pointAt([q.center[0] - m.center[0], q.center[1] - m.center[1]], u) + m.size[0] / 2;
  const sideways = (q: Furniture) => pointAt([q.center[0] - m.center[0], q.center[1] - m.center[1]], w);
  const leftOver = open ? [] : all.filter((q) => theirs(q) && start(q) > m.closed).map((q) => q.id);
  const remaining = all.filter((q) => !leftOver.includes(q.id));
  const height = heights(m)[1];
  if (!open && withLoad(m, remaining).some((q) => q.id !== m.id && Math.abs((q.y ?? 0) - height) < 0.03 && start(q) > m.closed)) return { movedOnes: [], chairs: [], leftOver: [], problems: [t('there is something on top of the extension')] };

  // On each side with chairs one more fits, centred between the last one and the leg
  const freeOnes = [...removedSet];
  const chairs = !open ? [] : [-1, 1].flatMap((side) => {
    const neighbour = all.filter((q) => theirs(q) && Math.sign(sideways(q)) === side && Math.abs(sideways(q)) > m.size[1] / 4 && start(q) > 0 && start(q) < m.closed).sort((a, b) => start(b) - start(a))[0];
    if (!neighbour) return [];
    return [{ ...(freeOnes.shift() ?? { ...neighbour, id: `${m.id}-diner-${side}`, like: neighbour.like ?? neighbour.id }), room: m.room, turn: neighbour.turn, center: more(neighbour.center, u, (start(neighbour) + neighbour.size[0] / 2 + m.open - LEG) / 2 - start(neighbour)) }];
  });

  /** Everything as it ends up when sliding the table `s` metres along */
  const slide = (s: number, withX: Furniture[]) => {
    const movedOnes = carry(m, { ...m, center: more(m.center, u, s) }, remaining).map((q) => (q.id === m.id ? { ...q, size: [long, m.size[1], m.size[2]] as Furniture['size'], center: more(m.center, u, s + (long - m.size[0]) / 2) } : q));
    const placedSet = withX.map((q) => ({ ...q, center: more(q.center, u, s) }));
    const added = [...remaining.map((q) => movedOnes.find((x) => x.id === q.id) ?? q), ...placedSet];
    return { movedOnes, chairs: placedSet, leftOver, problems: [...new Set([...movedOnes, ...placedSet].flatMap((q) => problems(q, added, v, name)))] };
  };
  const steps = [0];
  for (let s = 0.05; s <= leaf * 1.5; s += 0.05) steps.push(mm(s), -mm(s));
  // If it slid when opened, it goes back to its place when closed
  if (!open && house && house.turn === m.turn && house.room === m.room && house.size[0] === long) {
    const d: Point = [house.center[0] - m.center[0], house.center[1] - m.center[1]];
    const s = mm(pointAt(d, u) + (m.size[0] - long) / 2);
    if (Math.abs(pointAt(d, w)) < 0.002 && Math.abs(s) <= leaf * 1.5) steps.unshift(s);
  }
  for (const withX of chairs.length ? [chairs, []] : [[]])
    for (const s of steps) {
      const r = slide(s, withX);
      if (!r.problems.length) return r;
    }
  return slide(0, []);
}
