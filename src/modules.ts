import { withLoad, problems } from './fitting';
import { outlines, outlinesOverlap } from './geometry';
import type { Furniture, Home, Point } from './types';

/** A side where another module of the sofa can go: its end at the back, from the centre, and how much its back is turned. An `R` side joins an `L` side. */
interface Joint {
  at: Point;
  side: 'L' | 'R';
  turn: number;
}

const mm = (n: number) => Math.round(n * 1000) / 1000;
const angle = (g: number) => ((g % 360) + 360) % 360;
export const isModule = (m: Pick<Furniture, 'type'>) => m.type === 'sofa-module';
const isPouf = (m: Furniture) => m.module === 'pouf';

/** From the coordinates of a piece, measured from its centre, to those of the plan */
function toPlan([x, z]: Point, turn: number): Point {
  const r = (turn * Math.PI) / 180;
  return [x * Math.cos(r) + z * Math.sin(r), -x * Math.sin(r) + z * Math.cos(r)];
}

/** The open sides of a module. Those with an arm take nobody. */
function jointsOf(m: Furniture): Joint[] {
  const [w, d] = [m.size[0] / 2, m.size[1] / 2];
  const [left, right]: Joint[] = [{ at: [-w, -d], side: 'L', turn: 0 }, { at: [w, -d], side: 'R', turn: 0 }];
  switch (m.module) {
    case 'left-arm':
    case 'chaise': return [m.mirror ? left : right];
    case 'right-arm': return [m.mirror ? right : left];
    // The next one goes in front of it, with its back in line with the side of the corner
    case 'corner': return [right, { at: [-w, d], side: 'L', turn: 90 }];
    case 'pouf': return [];
    default: return [right, left];
  }
}

/** Every place where `m` joins `other` */
function placesBeside(m: Furniture, other: Furniture): Furniture[] {
  if (isPouf(m) || isPouf(other)) {
    // A pouf has no back: it goes flush with any side, in front first
    const turn = angle(m.turn - other.turn) % 90 ? other.turn : m.turn;
    const across = angle(turn - other.turn) % 180 !== 0;
    const [w, d] = across ? [m.size[1], m.size[0]] : m.size;
    const [x, z] = [(other.size[0] + w) / 2, (other.size[1] + d) / 2];
    const [dx, dz] = [(other.size[0] - w) / 2, (other.size[1] - d) / 2];
    const spots: Point[] = [[0, z], [-dx, z], [dx, z], ...[x, -x].flatMap((a): Point[] => [[a, -dz], [a, dz], [a, 0]])];
    return spots.map((p) => {
      const [a, b] = toPlan(p, other.turn);
      return { ...m, room: other.room, turn, center: [mm(other.center[0] + a), mm(other.center[1] + b)] };
    });
  }
  if (m.design !== other.design) return [];
  return jointsOf(other).flatMap((theirs) => jointsOf(m).filter((mine) => mine.side !== theirs.side).map((mine) => {
    const turn = angle(other.turn + theirs.turn - mine.turn);
    const [a, b] = [toPlan(theirs.at, other.turn), toPlan(mine.at, turn)];
    return { ...m, room: other.room, turn, center: [mm(other.center[0] + a[0] - b[0]), mm(other.center[1] + a[1] - b[1])] as Point };
  }));
}

/** How near a module has to be left for it to join another one */
const PULL = 0.25;
/** The module joined to the nearest one it fits beside, or as it was if there is none near */
export function attracted(m: Furniture, all: Furniture[], v: Home): Furniture {
  if (!isModule(m)) return m;
  // Turning to fit counts as being a little further away
  const farOff = (q: Furniture) => Math.hypot(q.center[0] - m.center[0], q.center[1] - m.center[1]) + (angle(q.turn - m.turn) ? 0.05 : 0);
  return all.filter((q) => isModule(q) && q.id !== m.id && q.room === m.room).flatMap((q) => placesBeside(m, q))
    .filter((q) => farOff(q) < PULL).sort((a, b) => farOff(a) - farOff(b)).find((q) => !problems(q, all, v).length) ?? m;
}

/** All the modules joined to this one, itself first */
export function sofaOf(m: Furniture, all: Furniture[]): Furniture[] {
  const r = [m];
  if (!isModule(m)) return r;
  const wider = (q: Furniture) => outlines({ ...q, size: [q.size[0] + 0.04, q.size[1] + 0.04, q.size[2]] });
  for (const q of r)
    for (const o of all)
      if (isModule(o) && o.room === q.room && !r.some((x) => x.id === o.id) && outlinesOverlap(wider(q)[0], outlines(o)[0])) r.push(o);
  return r;
}

/** Where a new module goes in the sofa of `other`, or null if it does not fit at any of its ends */
export function joinedTo(m: Furniture, other: Furniture, all: Furniture[], v: Home): Furniture | null {
  return sofaOf(other, all).flatMap((q) => placesBeside(m, q)).find((q) => !problems(q, all, v).length) ?? null;
}

/** Looks for a place for the first module of a sofa with room for more at its open side. `find` gives the free place of a piece. */
export function firstPlace(m: Furniture, find: (m: Furniture) => Furniture | null): Furniture | null {
  const sides = jointsOf(m).map((j) => (j.side === 'R' ? 1 : -1));
  if (sides.length)
    for (const more of [1.8, 0.9]) {
      const s = find({ ...m, size: [m.size[0] + more, m.size[1], m.size[2]] });
      if (!s) continue;
      const [x, z] = toPlan([sides.length > 1 ? 0 : (-sides[0] * more) / 2, 0], s.turn);
      return { ...s, size: m.size, center: [mm(s.center[0] + x), mm(s.center[1] + z)] };
    }
  return find(m);
}

/** What moves as one with an item: the rest of its sofa, if `whole`, and what the person has grouped it with */
export function unitOf(m: Furniture, all: Furniture[], whole = false): Furniture[] {
  const base = whole ? sofaOf(m, all) : [m];
  const groups = new Set(base.map((q) => q.group).filter(Boolean));
  return groups.size ? [...base, ...all.filter((q) => groups.has(q.group) && q.room === m.room && !base.some((o) => o.id === q.id))] : base;
}
/** What moves with an item: what is one with it, and what all of that carries */
export const goesWith = (m: Furniture, all: Furniture[], whole: boolean) => [...new Set(unitOf(m, all, whole).flatMap((q) => withLoad(q, all)))];
