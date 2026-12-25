import { t } from './i18n';
import type { LeafWay, Opening, OpeningChange } from './types';
import { FRAME, LEAF_WAYS, stuckLeaves } from './windows';

/** Types of window offered in the web. What they write in the plan are the same fields a home has in its files. */
export interface WindowType {
  id: string;
  name: () => string;
  hinges: (width: number) => LeafWay[];
  ratios?: number[];
  slim?: boolean;
  /** It comes down to the floor */
  toFloor?: boolean;
  /** Only for windows, or also for balcony doors, which have to let people through */
  doors?: boolean;
}

/** Widest pane of glass in one piece */
const WIDEST = 2.5;
const glass = (width: number): LeafWay[] => Array.from({ length: Math.max(1, Math.ceil((width - 2 * FRAME) / WIDEST)) }, () => 'fixed');

export const WINDOW_TYPES: WindowType[] = [
  { id: 'fixed', name: () => t('Fixed'), hinges: glass, slim: true, doors: true },
  { id: 'to-floor', name: () => t('Fixed, down to the floor'), hinges: glass, slim: true, toFloor: true },
  { id: 'one-leaf', name: () => t('One leaf'), hinges: () => ['from'], doors: true },
  { id: 'two-leaves', name: () => t('Two leaves'), hinges: () => ['from', 'to'], doors: true },
  { id: 'fixed-and-leaves', name: () => t('Fixed, with a leaf on each side'), hinges: () => ['from', 'fixed', 'to'], ratios: [0.25, 0.5, 0.25], slim: true },
  { id: 'fixed-and-leaf', name: () => t('Fixed, with a leaf on one side'), hinges: () => ['from', 'fixed'], ratios: [0.35, 0.65], slim: true, doors: true },
  { id: 'tilt-one', name: () => t('Tilt and turn, one leaf'), hinges: () => ['tilt-from'], doors: true },
  { id: 'tilt-two', name: () => t('Tilt and turn, two leaves'), hinges: () => ['from', 'tilt-to'], doors: true },
  { id: 'sliding', name: () => t('Sliding'), hinges: () => ['slide-to', 'fixed'], doors: true },
  { id: 'sliding-four', name: () => t('Sliding, opens in the middle'), hinges: () => ['fixed', 'slide-from', 'slide-to', 'fixed'], doors: true },
  { id: 'sash', name: () => t('Sash, slides up'), hinges: () => ['sash'] },
  { id: 'top', name: () => t('Hung from the top'), hinges: () => ['top'] },
  { id: 'bottom', name: () => t('Tilting'), hinges: () => ['bottom'] },
];

/** Glazing bars offered: panes across and up, in each leaf */
export const BARS: [number, number][] = [[1, 1], [1, 2], [1, 3], [2, 2], [2, 3], [2, 4], [3, 3], [3, 4]];

const MIRRORED: Partial<Record<LeafWay, LeafWay>> = { from: 'to', to: 'from', 'tilt-from': 'tilt-to', 'tilt-to': 'tilt-from', 'slide-from': 'slide-to', 'slide-to': 'slide-from' };
const mirror = (w: LeafWay[]) => [...w].reverse().map((b) => MIRRORED[b] ?? b);
const waysOf = (h: Opening): LeafWay[] => h.hinges ?? Array.from({ length: h.leaves ?? 1 }, () => 'fixed');
const ratiosOf = (h: Opening) => h.paneRatios ?? waysOf(h).map((_, i, all) => 1 / all.length);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const typesFor = (h: Pick<Opening, 'type'>) => WINDOW_TYPES.filter((k) => h.type === 'window' || k.doors);

/** What a type writes in the plan. Everything it depends on is written, so that nothing is left of the one before. */
export function typeChange(k: WindowType, h: Opening): OpeningChange {
  const hinges = k.hinges(h.to - h.from);
  return {
    leaves: hinges.length, hinges, paneRatios: k.ratios ?? hinges.map(() => 1 / hinges.length), fixedBottom: 0, slim: !!k.slim,
    ...(k.toFloor && { sill: 0 }),
  };
}

/** The type a window is of, if it is one of those offered */
export function typeOf(h: Opening): WindowType | undefined {
  if (h.fixedBottom) return undefined;
  const [ways, ratios] = [waysOf(h), ratiosOf(h)];
  return typesFor(h).find((k) => {
    if (!!k.toFloor !== (h.type === 'window' && h.sill === 0 && ways.every((w) => w === 'fixed'))) return false;
    // A window that was made wider or narrower keeps its panes
    if (ways.every((w) => w === 'fixed')) return k.hinges(1)[0] === 'fixed' && k.hinges(1).length === 1;
    const wanted = k.hinges(h.to - h.from);
    const parts = k.ratios ?? wanted.map(() => 1 / wanted.length);
    const alike = (w: LeafWay[], p: number[]) => same(w, ways) && p.every((r, i) => Math.abs(r - ratios[i]) < 0.01);
    return alike(wanted, parts) || alike(mirror(wanted), [...parts].reverse());
  });
}

/** The same window, opening on the other side. Null if it is the same on both. */
export function otherSide(h: Opening): OpeningChange | null {
  const [ways, ratios] = [waysOf(h), ratiosOf(h)];
  const [w, r] = [mirror(ways), [...ratios].reverse()];
  if (same(w, ways) && r.every((n, i) => Math.abs(n - ratios[i]) < 0.001)) return null;
  return { leaves: w.length, hinges: w, paneRatios: r, fixedBottom: h.fixedBottom ?? 0, slim: !!h.slim };
}

/** What a saved design says of the type of a window, if it makes sense */
export function cleanType(c: OpeningChange): OpeningChange {
  const r: OpeningChange = {};
  const { bars, hinges, paneRatios } = c;
  if (Array.isArray(bars) && bars.length === 2 && bars.every((n) => Number.isInteger(n) && n >= 1 && n <= 8)) r.bars = [bars[0], bars[1]];
  if (!Array.isArray(hinges) || !hinges.length || hinges.length > 12 || !hinges.every((b) => LEAF_WAYS.includes(b)) || stuckLeaves(hinges).length) return r;
  const even = hinges.map(() => 1 / hinges.length);
  const good = Array.isArray(paneRatios) && paneRatios.length === hinges.length && paneRatios.every((n) => typeof n === 'number' && n > 0.02) && Math.abs(paneRatios.reduce((a, b) => a + b, 0) - 1) < 0.01;
  const low = c.fixedBottom;
  return { ...r, leaves: hinges.length, hinges: [...hinges], paneRatios: good ? [...paneRatios] : even, fixedBottom: typeof low === 'number' && low > 0 && low < 3 ? low : 0, slim: c.slim === true };
}
