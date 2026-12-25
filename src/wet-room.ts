import { problems } from './fitting';
import { inside, outlines, outlinesOverlap } from './geometry';
import { measuresOf } from './resize';
import type { Fixture, Furniture, Home, Point, Side } from './types';

/** Which screens and curtains go on which shower trays and baths, and where. They are made to measure for what they close. */

const mm = (n: number) => Math.round(n * 1000) / 1000;
const angle = (g: number) => ((g % 360) + 360) % 360;
const FRONT: Record<Side, number> = { S: 0, E: 90, N: 180, W: 270 };
/** Top of the glass: a screen on a bath is shorter by as much as the bath is high */
const TOP = 2;
/** From the floor to the hem of a curtain that hangs outside a bath */
const HEM = 0.15;

/** A shower tray or a bath, of the catalogue or of the house */
interface Base {
  id: string;
  room: string;
  center: Point;
  size: Furniture['size'];
  turn: number;
  mirror?: boolean;
  tub: boolean;
  /** With a round corner */
  round: boolean;
  /** A bath that stands away from the walls */
  free: boolean;
}
const ofFixture = (q: Fixture): Base => {
  const [x0, z0, x1, z1] = q.rect;
  const [a, b] = [x1 - x0, z1 - z0];
  const across = q.front === 'E' || q.front === 'W';
  return { id: q.id, room: q.room, center: [(x0 + x1) / 2, (z0 + z1) / 2], size: across ? [b, a, 0.55] : [a, b, 0.55], turn: FRONT[q.front], tub: true, round: false, free: false };
};
const ofPiece = (m: Furniture): Base => ({
  id: m.id, room: m.room, center: m.center, size: m.size, turn: m.turn, mirror: !!m.mirror, tub: m.type === 'bathtub',
  round: m.design === 'quadrant' || m.design === 'corner', free: m.design === 'oval' || m.design === 'clawfoot',
});
export const isBase = (m: Pick<Furniture, 'type'>) => m.type === 'shower-tray' || m.type === 'bathtub';
const basesIn = (room: string, all: Furniture[], v: Home): Base[] => [
  ...all.filter((m) => isBase(m) && m.room === room).map(ofPiece),
  ...v.fixtures.filter((q) => q.type === 'bathtub' && q.room === room).map(ofFixture),
];

/** Which way of the plan something turned `a` degrees faces, and which one is its right */
const ahead = (a: number): Point => [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
const along = (a: number): Point => [Math.cos((a * Math.PI) / 180), -Math.sin((a * Math.PI) / 180)];
/** A side of a tray, as something that closes it would be: which way it faces, how long it is and how far from the middle */
function sideOf(b: Base, a: number, v: Home) {
  const long = angle(a - b.turn) % 180 === 0;
  const [length, out] = long ? [b.size[0], b.size[1] / 2] : [b.size[1], b.size[0] / 2];
  const room = v.rooms.find((e) => e.id === b.room);
  const [n, u] = [ahead(a), along(a)];
  const walled = !!room && [-0.35, 0, 0.35].every((k) => !inside([b.center[0] + n[0] * (out + 0.06) + u[0] * k * length, b.center[1] + n[1] * (out + 0.06) + u[1] * k * length], room.polygon));
  return { a, length, out, walled };
}

/** A place for a screen on a tray. `key`: which of its sides, to find it again after the tray changes. */
interface Seat {
  key: string;
  q: Furniture;
}
/** Every place of a screen or a curtain on a tray or a bath, with the size it takes there. The longest open side first. */
function seatsOn(m: Furniture, b: Base, v: Home): Seat[] {
  const [wide, deep] = measuresOf(m)?.limits ?? [null, null];
  const fits = (n: number, l: typeof wide) => !l || (n >= l[0] - 1e-6 && n <= l[1] + 1e-6);
  const curtain = m.type === 'shower-curtain';
  const design = m.design as string;
  // Back on a tray, one that was cut for a bath is whole again
  const [y, h] = curtain ? [b.tub ? HEM : b.size[2], m.size[2]] : [b.size[2], design === 'bath' ? m.size[2] : b.tub ? mm(TOP - b.size[2]) : m.size[2] < 1.7 ? mm(TOP - b.size[2]) : m.size[2]];
  const at = (a: number, out: number, slide: number, w: number, d: number, more: Partial<Furniture> = {}): Furniture => {
    const [n, u] = [ahead(a), along(a)];
    return { ...m, room: b.room, turn: angle(a), y: mm(y), size: [mm(w), mm(d), h], center: [mm(b.center[0] + n[0] * out + u[0] * slide), mm(b.center[1] + n[1] * out + u[1] * slide)], ...more };
  };
  const sides = [0, 90, 180, 270].map((k) => ({ k, ...sideOf(b, b.turn + k, v) }));
  const side = (k: number) => sides[angle(k) / 90];
  const [w, d] = b.size;

  if (design === 'hoop') return b.free ? [{ key: 'around', q: at(b.turn, 0, 0, w + 0.16, d + 0.16) }] : [];
  if (b.free) return [];
  if (design === 'quadrant') return b.round && !b.tub && fits(w, wide) && fits(d, deep) ? [{ key: 'around', q: at(b.turn, 0, 0, w, d, { mirror: b.mirror }) }] : [];
  if (b.round) return [];
  if (design === 'corner' || design === 'sides') {
    if (b.tub && !curtain) return [];
    const all = sides.filter((s) => {
      // Behind it and on its left there are walls
      const [back, left, right] = [side(s.k + 180), side(s.k + 270), side(s.k + 90)].map((q) => q.walled);
      return design === 'corner' ? back && left && !right && !s.walled : back && !left && !right && !s.walled;
    });
    return all.flatMap((s) => {
      const [sw, sd] = s.k % 180 ? [d, w] : [w, d];
      return fits(sw, wide) && fits(sd, deep) ? [{ key: String(s.k), q: at(s.a, 0, 0, sw, sd) }] : [];
    });
  }
  if ((design === 'bath') !== b.tub && !(b.tub && (curtain || design === 'sliding'))) return [];
  const t = m.size[1];
  return sides.filter((s) => !s.walled).sort((p, q) => q.length - p.length).flatMap((s): Seat[] => {
    // A curtain hangs outside a bath; everything else, on its edge
    const out = curtain && b.tub ? s.out + t / 2 + 0.002 : s.out - t / 2;
    if (design !== 'fixed' && design !== 'grid' && design !== 'bath') return fits(s.length, wide) ? [{ key: String(s.k), q: at(s.a, out, 0, s.length, t) }] : [];
    const width = Math.min(m.size[0], s.length);
    if (!fits(width, wide)) return [];
    // A single pane goes from a wall, whichever end it is at
    const ends = [-1, 1].filter((e) => side(s.k + 90 * e).walled);
    return (ends.length ? ends : [-1, 1]).map((e) => ({ key: `${s.k}|${e}`, q: at(s.a, out, (e * (s.length - width)) / 2, width, t, { mirror: e > 0 }) }));
  });
}

const whole = (m: Pick<Furniture, 'center' | 'size' | 'turn'>, more = 0) => outlines({ ...m, size: [m.size[0] + more, m.size[1] + more, m.size[2]], footprint: [[0, 0, m.size[0] + more, m.size[1] + more]] } as unknown as Furniture)[0];
/** Whether a screen or a curtain is on a tray or a bath */
const isOn = (m: Furniture, b: Pick<Base, 'center' | 'size' | 'turn' | 'room'>) => m.room === b.room && (m.y ?? 0) > 0.005 && outlinesOverlap(whole(m), whole(b, 0.05));
export const encloses = (m: Furniture, base: Furniture) => isEnclosure(m) && isBase(base) && isOn(m, base);

/** A screen, or a curtain of the catalogue. The curtains that come with a home stay where they are. */
export const isEnclosure = (m: Pick<Furniture, 'type'> & { design?: unknown }) => m.type === 'shower-screen' || (m.type === 'shower-curtain' && !!m.design);
/** Whether a screen or a curtain is on any tray or bath, of the catalogue or of the house */
export const isOnBase = (m: Furniture, all: Furniture[], v: Home) => basesIn(m.room, all, v).some((b) => isOn(m, b));
/** What can be in the same place: a screen on its tray, or a stool in the shower */
export function sharePlace(a: Furniture, b: Furniture): boolean {
  const one = (m: Furniture, q: Furniture) => (isEnclosure(m) && isBase(q)) || (m.type === 'shower-tray' && q.type === 'stool');
  return one(a, b) || one(b, a);
}

/** How near a tray a screen has to be left for it to go on it */
const PULL = 0.4;
/** A screen on its way to `a`, on the tray or the bath it is near. Null if there is none, or it does not fit there. */
export function seated(m: Furniture, a: Furniture, all: Furniture[], v: Home): Furniture | null {
  if (!isEnclosure(m)) return null;
  const others = all.filter((q) => q.id !== m.id);
  const far = (q: Furniture) => Math.hypot(q.center[0] - a.center[0], q.center[1] - a.center[1]);
  return basesIn(a.room, others, v).flatMap((b) => seatsOn(m, b, v)).map(({ q }) => q).filter((q) => far(q) < PULL)
    .sort((p, q) => far(p) - far(q)).find((q) => !problems(q, others, v).length) ?? null;
}
/** The first place for a new screen, on the nearest tray or bath that has none */
export function freeSeat(m: Furniture, room: string, [x, z]: Point, all: Furniture[], v: Home): Furniture | null {
  const far = (b: Base) => Math.hypot(b.center[0] - x, b.center[1] - z);
  return basesIn(room, all, v).filter((b) => !all.some((q) => isEnclosure(q) && isOn(q, b))).sort((a, b) => far(a) - far(b))
    .flatMap((b) => seatsOn(m, b, v)).map(({ q }) => q).find((q) => !problems(q, all, v).length) ?? null;
}
/** A screen after its tray has changed from `before` to `now`: on the same side, to its new measure */
export function reseated(m: Furniture, before: Furniture, now: Furniture, v: Home): Furniture | null {
  const far = (q: Furniture) => Math.hypot(q.center[0] - m.center[0], q.center[1] - m.center[1]);
  const was = seatsOn(m, ofPiece(before), v).filter(({ q }) => q.turn === angle(m.turn) && !!q.mirror === !!m.mirror && far(q) < 0.05).sort((p, q) => far(p.q) - far(q.q))[0];
  return (was && seatsOn(m, ofPiece(now), v).find((s) => s.key === was.key)?.q) ?? null;
}
/** On the walls around the trays and baths of a room, where a shower goes: the middle of each side, the short ones first */
export function showerWalls(m: Furniture, room: string, all: Furniture[], v: Home): Point[] {
  return basesIn(room, all, v).filter((b) => b.tub || m.design !== 'mixer').flatMap((b) =>
    [0, 90, 180, 270].map((k) => ({ b, ...sideOf(b, b.turn + k, v) })).filter((s) => s.walled).sort((p, q) => p.length - q.length)
      .map((s): Point => [mm(b.center[0] + ahead(s.a)[0] * s.out), mm(b.center[1] + ahead(s.a)[1] * s.out)]));
}
