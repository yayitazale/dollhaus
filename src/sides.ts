import { isLopsided } from '../server/shape.mjs';
import { envelope, outlines } from './geometry';
import { problems, withLoad } from './fitting';
import { sofaOf } from './modules';
import type { Trial } from './move';
import type { Furniture, Home, Point } from './types';

/** Types and designs that are not the same on the left as on the right */
const TYPES = new Set(['modular-sofa', 'tall-cabinet', 'toy-cupboard', 'washing-machine', 'dryer', 'laundry-tower', 'ironing-board', 'microwave', 'mini-oven', 'espresso-machine', 'stand-mixer', 'electric-radiator', 'outdoor-unit', 'keyboard', 'turntable', 'shelf-panel']);
const DESIGNS = new Set(['bed:daybed', 'bed:bunk', 'refrigerator:combi', 'refrigerator:american', 'refrigerator:retro', 'refrigerator:low', 'refrigerator:wine', 'cot:bars', 'cot:bedside', 'desk:drawers', 'bar:corner', 'table-lamp:articulated', 'floor-lamp:arc', 'floor-lamp:reading', 'tv-unit:legs', 'rug:blocks', 'sideboard:sliding', 'toaster:slots', 'wardrobe:one', 'wardrobe:three', 'fitted-wardrobe:hinged', 'fitted-wardrobe:sliding', 'fitted-wardrobe:mirror', 'kitchen-base:blind', 'kitchen-tall:brooms', 'wall-vanity:small', 'shower-tray:stone', 'shower-screen:fixed', 'shower-screen:grid', 'shower-screen:hinged', 'shower-screen:sliding', 'shower-screen:sides', 'shower-screen:bath', 'shower-curtain:straight', 'bathtub:panel', 'bathtub:clawfoot', 'wardrobe:column', 'fitted-wardrobe:panelled']);
const MODULES = new Set(['left-arm', 'right-arm', 'chaise']);
/** With a single door, up to a width of so many metres */
const ONE_DOOR: Record<string, number> = { 'kitchen-base:doors': 0.66, 'kitchen-base:sink': 0.66, 'kitchen-wall:doors': 0.66, 'kitchen-wall:glass': 0.66, 'kitchen-tall:larder': 0.66, 'kitchen-tall:ovens': 0.66, 'bathroom-cabinet:tall': 0.504, 'wall-bathroom-cabinet': 0.504, 'mirror-cabinet': 0.62 };
/** Whether a piece can be chosen for the other side */
export const isSided = (m: Furniture) => (m.shape ? isLopsided(m.shape, m.size) : !m.model && (TYPES.has(m.type) || m.size[0] <= (ONE_DOOR[m.design ? `${m.type}:${m.design}` : m.type] ?? 0) || DESIGNS.has(`${m.type}:${m.design}`) || (m.type === 'sofa-module' && MODULES.has(m.module as string))));
/** The same, or a sofa made of modules where some are not symmetrical */
export const canSwap = (m: Furniture, all: Furniture[]) => sofaOf(m, all).some((q, _, sofa) => isSided(q) || (q.module === 'corner' && sofa.length > 1));

const mm = (n: number) => Math.round(n * 1000) / 1000;

/** Turn of the longest side of a sofa, which is the one that keeps its back where it was */
function mainTurn(sofa: Furniture[]) {
  const long = new Map<number, number>();
  // The corner belongs to both sides, and a pouf to none
  for (const q of sofa) if (q.module !== 'corner' && q.module !== 'pouf') long.set(q.turn, (long.get(q.turn) ?? 0) + q.size[0]);
  return [...long].sort(([a, x], [b, y]) => (Math.abs(x - y) > 0.01 ? y - x : (a % 180) - (b % 180)))[0]?.[0] ?? sofa[0].turn;
}

/** Swaps the sides of a piece where it stands. If it is part of a modular sofa, the whole sofa is swapped, with what it carries. */
export function swapped(m: Furniture, all: Furniture[], v: Home, name?: (id: string) => string): Trial {
  const sofa = sofaOf(m, all);
  const flip = (q: Furniture): Furniture => (isSided(q) ? { ...q, mirror: !q.mirror } : q);
  const tryIt = (movedOnes: Furniture[]): Trial => {
    const after = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
    const had = new Set(movedOnes.flatMap((q) => problems(all.find((o) => o.id === q.id)!, all, v, name)));
    return { movedOnes, problems: [...new Set(movedOnes.flatMap((q) => problems(q, after, v, name)))].filter((p) => !had.has(p)) };
  };
  if (sofa.length === 1) return tryIt([flip(m)]);
  const main = mainTurn(sofa);
  const r = (main * Math.PI) / 180;
  const u: Point = [Math.cos(r), -Math.sin(r)];
  const along = (q: Point) => q[0] * u[0] + q[1] * u[1];
  // The sofa keeps the stretch it took up, seen from its longest side
  const [x0, , x1] = envelope(sofa.flatMap((q) => outlines(q)[0]).map((p): Point => [along(p), 0]));
  const goes = [...new Set(sofa.flatMap((q) => withLoad(q, all)))];
  const at = (slide: number) => tryIt(goes.map((q) => {
    const d = x0 + x1 - 2 * along(q.center) + slide;
    // A corner seen in a mirror is the same corner with a quarter turn
    const turn = 2 * main - q.turn + (q.module === 'corner' ? 270 : 0);
    return { ...flip(q), turn: ((turn % 360) + 360) % 360, center: [mm(q.center[0] + u[0] * d), mm(q.center[1] + u[1] * d)] };
  }));
  const first = at(0);
  for (let d = 0; first.problems.length && d <= 1; d += 0.1)
    for (const s of [d, -d]) {
      const t = at(s);
      if (!t.problems.length) return t;
    }
  return first;
}
