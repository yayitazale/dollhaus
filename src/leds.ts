import { shapeLed } from '../server/shape.mjs';
import { bodiesOf, isBuiltIn } from './wardrobe-parts';
import type { Piece } from './fixtures';
import { gloss } from './paint';
import type { Fixture, Furniture } from './types';

/** Light a piece can have as an option: `under` a wall unit, or `inside` a built-in wardrobe, where it goes on with its doors */
export type Led = 'under' | 'inside';

/** What light an item of furniture can have */
export const ledFor = (m: Pick<Furniture, 'type' | 'shape'> & { integrated?: unknown }): Led | undefined =>
  // A piece with its own shape says where its light goes
  m.shape ? shapeLed(m.shape) : m.type === 'kitchen-wall' || (m.type === 'microwave' && m.integrated) ? 'under' : isBuiltIn(m) ? 'inside' : undefined;
const WARDROBES = new Set(['wardrobe', 'modular-wardrobe', 'door-wardrobe']);
/** And what is built in. A wardrobe with columns that have no door has nothing to turn it on. */
export const ledForFixture = (q: Fixture): Led | undefined =>
  q.type === 'wall-units' ? 'under' : WARDROBES.has(q.type) && !(q.modules as string[] | undefined)?.some((k) => !k.endsWith('-door')) ? 'inside' : undefined;

/** Where the strip goes under a wall unit, from the wall: a third of the depth away from its front edge */
export const LED_DEPTH = 2 / 3;
/** What is left without strip at each end */
export const LED_END = 0.03;
/** Lower side of the fixed wall units */
export const UNDERSIDE = 1.45;

/** The space behind some doors, in the coordinates of its item. `front`: where its boards end. */
export interface Body {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  front: number;
}
const BOARD = 0.018;

/** The spaces of a wardrobe of furniture */
export const insideOf = (m: Furniture): Body[] => bodiesOf(m).map((b) => ({ ...b, x0: b.x0 + BOARD, x1: b.x1 - BOARD, y0: b.y0 + BOARD, y1: b.y1 - BOARD }));
/** And those of a fixed one, `w` wide and `d` deep. They are those `fixtures.ts` draws. */
export function insideFixture(q: Fixture, w: number, d: number): Body[] {
  if (q.type === 'wardrobe') {
    const body = { y0: BOARD, y1: 2.15 - BOARD, front: d - 0.06 };
    return [{ x0: BOARD, x1: w / 2 - BOARD / 2, ...body }, { x0: w / 2 + BOARD / 2, x1: w - BOARD, ...body }];
  }
  if (q.type === 'modular-wardrobe') {
    let end = 0;
    const widths = q.widths as number[];
    return widths.map((a, i) => {
      const from = end;
      end += a;
      return { x0: from + (i ? BOARD / 2 : BOARD), x1: end - (i < widths.length - 1 ? BOARD / 2 : BOARD), y0: 0.06, y1: (q.height as number) - BOARD, front: d - 0.03 };
    });
  }
  const n = q.leaves as number;
  const frame = q.plain ? 0 : 0.05;
  const a = (w - 2 * frame) / n;
  const [low, high] = [frame ? 0.09 : 0.04, ((q.topCupboard as number | undefined) ?? (q.end as number) - BOARD / 2) - BOARD / 2];
  return Array.from({ length: Math.ceil(n / 2) }, (_, k) => ({
    x0: k ? frame + 2 * k * a + BOARD / 2 : BOARD, x1: 2 * k + 2 < n ? frame + (2 * k + 2) * a - BOARD / 2 : w - BOARD, y0: low, y1: high, front: d - 0.024,
  }));
}

/** Name of what glows, which is left apart: tapping it turns it on, and tapping the rest opens the doors */
export const LED = 'led';
export const LED_GLOW = () => gloss('#f6f1e6', 1.6);

/** Strip under a wall unit whose lower side is at `y`, all along it */
export function drawUnder(p: Piece, y: number) {
  const z = p.d * LED_DEPTH;
  const m = p.box(LED_GLOW(), LED_END, p.w - LED_END, y - 0.006, y, z - 0.008, z + 0.008);
  m.name = LED;
  m.castShadow = false;
}
/** Upright strips on both sides of each space, just behind its doors */
export function drawInside(p: Piece, bodies: Body[]) {
  for (const { x0, x1, y0, y1, front } of bodies) for (const x of [x0, x1 - 0.012]) {
    const m = p.box(LED_GLOW(), x, x + 0.012, y0 + 0.02, y1 - 0.02, front - 0.0095, front - 0.001);
    m.name = LED;
    m.castShadow = false;
  }
}
