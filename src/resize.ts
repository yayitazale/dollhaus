import { builtInLimits, isBuiltIn } from './built-in';
import { onGlass } from './curtains';
import { envelope, outlines } from './geometry';
import { fitDepth, isPicture, PICTURE_LIMITS } from './pictures';
import { heldOnes, driving, withLoad, problems } from './fitting';
import { inchesOf } from './media';
import type { Trial } from './move';
import { encloses, isBase, reseated } from './wet-room';
import type { Furniture, Home, Point } from './types';

type Limits = [number, number];
type Size = Furniture['size'];

/** What a bed adds around its mattress, in metres: on each side, at the head and at the foot */
export const BED_FRAME: Record<string, { side: number; head: number; foot: number; width?: Limits }> = {
  platform: { side: 0.12, head: 0.05, foot: 0.12 },
  slats: { side: 0.04, head: 0.05, foot: 0.04 },
  upholstered: { side: 0.05, head: 0.12, foot: 0.05 },
  storage: { side: 0.03, head: 0.04, foot: 0.03 },
  steel: { side: 0.04, head: 0.04, foot: 0.04 },
  canopy: { side: 0.06, head: 0.06, foot: 0.06 },
  daybed: { side: 0.03, head: 0.03, foot: 0.03, width: [0.8, 1.05] },
  bunk: { side: 0.05, head: 0.05, foot: 0.05, width: [0.8, 1.2] },
};
const frameOf = (m: Furniture) => (m.type === 'bed' ? BED_FRAME[m.design as string] : undefined);

/** Width and depth of the tables with a design */
const TABLE_LIMITS: Record<string, [Limits, Limits]> = {
  tapered: [[0.7, 2.6], [0.6, 1.1]],
  oval: [[1.2, 2.8], [0.8, 1.3]],
  trestle: [[1.2, 2.4], [0.6, 1]],
  tube: [[0.9, 2.2], [0.6, 1.1]],
  outdoor: [[0.8, 2.6], [0.6, 1.1]],
};

/** Width of the lamps that hang, and the least they come down from the ceiling */
const PENDANT_LIMITS: Record<string, [number, number, number]> = {
  dome: [0.2, 0.7, 0.5], globe: [0.15, 0.5, 0.6], paper: [0.3, 0.8, 0.75], linear: [0.7, 1.8, 0.3], cluster: [0.46, 0.46, 0.65], flared: [0.25, 0.6, 0.4],
};

/** Width, depth and height of the storage and other pieces with a design, or of a type if it has only one */
const STORAGE_LIMITS: Record<string, [Limits, Limits | null, Limits | null]> = {
  'dresser:three': [[0.6, 1.4], [0.35, 0.6], [0.6, 1]], 'dresser:six': [[1, 2], [0.35, 0.6], [0.6, 1]],
  'dresser:tall': [[0.4, 0.8], [0.35, 0.6], [1, 1.5]], 'dresser:legs': [[0.7, 1.4], [0.35, 0.6], [0.7, 1.1]],
  'sideboard:doors': [[0.8, 2.6], [0.35, 0.6], [0.6, 1]], 'sideboard:sliding': [[1.2, 2.6], [0.35, 0.6], [0.6, 1]], 'sideboard:middle': [[1.3, 2.6], [0.35, 0.6], [0.6, 1]],
  'glass-cabinet:tall': [[0.6, 1.3], [0.3, 0.5], [1.5, 2.3]], 'glass-cabinet:low': [[0.6, 1.6], [0.3, 0.5], [0.8, 1.4]], 'wall-glass-cabinet': [[0.5, 1.3], [0.2, 0.4], [0.4, 1.1]],
  'bookcase:tall': [[0.4, 1.4], [0.2, 0.45], [1.4, 2.5]], 'bookcase:low': [[0.7, 2.4], [0.25, 0.45], [0.4, 1.3]], 'bookcase:tube': [[0.5, 1.4], [0.25, 0.45], [0.9, 2.2]],
  'tv-unit:legs': [[1.2, 2.6], [0.3, 0.6], [0.38, 0.7]], 'tv-unit:shelves': [[1, 2.4], [0.3, 0.6], [0.38, 0.7]], 'wall-tv-unit': [[1, 2.8], [0.25, 0.5], [0.2, 0.5]],
  'wall-coat-rack': [[0.3, 1.6], null, null],
  'wardrobe:one': [[0.4, 0.65], [0.4, 0.7], [1.6, 2.4]], 'wardrobe:two': [[0.75, 1.3], [0.4, 0.7], [1.6, 2.4]], 'wardrobe:three': [[1.2, 2], [0.4, 0.7], [1.6, 2.4]],
  'refrigerator:combi': [[0.54, 0.75], [0.55, 0.75], [1.6, 2.1]], 'refrigerator:american': [[0.8, 1], [0.65, 0.8], [1.7, 1.95]], 'refrigerator:retro': [[0.54, 0.75], [0.6, 0.75], [1.2, 1.9]],
  'refrigerator:low': [[0.45, 0.6], [0.5, 0.65], [0.8, 0.9]], 'refrigerator:wine': [[0.3, 0.7], [0.5, 0.7], [0.8, 1.95]], dishwasher: [[0.45, 0.6], [0.55, 0.65], [0.8, 0.9]],
  'electric-radiator': [[0.35, 0.75], null, [0.45, 0.7]],
  microwave: [[0.44, 0.6], [0.32, 0.5], [0.25, 0.4]], 'microwave:unit': [[0.5, 0.7], [0.35, 0.45], [0.6, 1]], 'mini-oven': [[0.38, 0.6], [0.3, 0.45], [0.22, 0.38]],
  'washing-machine': [[0.55, 0.62], [0.45, 0.66], [0.82, 0.9]], dryer: [[0.55, 0.62], [0.45, 0.68], [0.82, 0.9]], 'laundry-tower': [[0.55, 0.62], [0.5, 0.68], [1.65, 1.8]],
  'clothes-horse': [[1.4, 2], [0.45, 0.65], null], 'canvas-laundry-basket': [[0.35, 0.6], [0.28, 0.45], [0.45, 0.7]],
  'cooker:single': [[0.5, 0.6], [0.55, 0.65], [0.85, 0.92]], 'cooker:wide': [[0.8, 1.1], [0.6, 0.7], [0.88, 0.94]], 'oven': [[0.6, 0.9], [0.56, 0.65], [0.85, 0.92]],
  'hob:glass': [[0.3, 0.9], [0.35, 0.53], null], 'hob:gas': [[0.55, 0.9], [0.45, 0.53], null], 'wall-hood': [[0.5, 1.2], [0.4, 0.6], [0.5, 1.2]], 'island-hood': [[0.6, 1.2], [0.45, 0.7], [0.5, 1.4]],
  'kitchen-base:doors': [[0.3, 1.2], [0.35, 0.7], [0.8, 0.96]], 'kitchen-base:drawers': [[0.3, 1.2], [0.4, 0.7], [0.8, 0.96]], 'kitchen-base:sink': [[0.45, 1.2], [0.5, 0.7], [0.8, 0.96]],
  'kitchen-base:blind': [[0.95, 1.3], [0.5, 0.65], [0.8, 0.96]], 'kitchen-base:open': [[0.2, 1.2], [0.35, 0.7], [0.8, 0.96]], 'kitchen-base:bottles': [[0.15, 0.4], [0.5, 0.7], [0.8, 0.96]],
  'kitchen-wall:doors': [[0.3, 1.2], [0.25, 0.45], [0.35, 1.1]], 'kitchen-wall:glass': [[0.3, 1.2], [0.25, 0.45], [0.35, 1.1]], 'kitchen-wall:lift': [[0.4, 1.2], [0.25, 0.6], [0.3, 0.6]], 'kitchen-wall:open': [[0.2, 1.2], [0.2, 0.45], [0.3, 1.1]],
  'kitchen-tall:larder': [[0.3, 1.2], [0.3, 0.7], [1.6, 2.7]], 'kitchen-tall:pull-out': [[0.2, 0.45], [0.5, 0.7], [1.6, 2.7]], 'kitchen-tall:ovens': [[0.56, 0.7], [0.55, 0.7], [1.95, 2.7]], 'kitchen-tall:brooms': [[0.35, 0.65], [0.35, 0.7], [1.8, 2.7]],
  'kitchen-trolley': [[0.6, 1.2], [0.4, 0.6], [0.8, 0.95]],
  'kitchen-base:three': [[0.3, 1.2], [0.4, 0.7], [0.8, 0.96]], 'kitchen-base:washer': [[0.55, 1.2], [0.5, 0.7], [0.8, 0.96]], 'kitchen-base:dishwasher': [[0.4, 1.2], [0.5, 0.7], [0.8, 0.96]], 'kitchen-base:robot': [[0.4, 1.2], [0.45, 0.7], [0.8, 0.96]],
  'kitchen-wall:microwave': [[0.4, 1.2], [0.3, 0.45], [0.55, 1.2]],
  'kitchen-tall:drawers': [[0.4, 1.2], [0.3, 0.7], [1.6, 2.7]],
  'inset-sink': [[0.3, 0.8], [0.35, 0.6], null], splashback: [[0.2, 4.9], null, [0.1, 1]], 'wall-basin': [[0.35, 0.7], [0.25, 0.5], null],
  'folding-table': [[0.5, 1.4], [0.3, 0.8], null], 'shelf-panel': [[0.6, 2.4], [0.12, 0.35], null],
  'wardrobe:column': [[0.35, 0.9], [0.4, 0.7], [1.6, 2.7]], 'wardrobe:rail': [[0.5, 1.2], [0.5, 0.7], [2, 2.7]], 'wardrobe:shelves': [[0.35, 1.2], [0.5, 0.7], [1.7, 2.7]],
  'wall-vanity:slab': [[0.5, 1.6], [0.38, 0.55], [0.4, 0.62]], 'wall-vanity:wall-tap': [[0.6, 1.6], [0.38, 0.55], [0.4, 0.62]],
  'bathroom-mirror:plain': [[0.3, 1.8], null, [0.3, 1.2]], 'bathroom-mirror:capsule': [[0.3, 1], null, [0.5, 1.4]],
  'vanity:doors': [[0.5, 1.2], [0.4, 0.55], [0.75, 0.92]], 'vanity:open': [[0.6, 1.4], [0.42, 0.55], [0.7, 0.9]],
  'wall-vanity:drawers': [[0.5, 1.2], [0.38, 0.55], [0.4, 0.6]], 'wall-vanity:double': [[1.1, 1.8], [0.38, 0.55], [0.4, 0.6]], 'wall-vanity:small': [[0.36, 0.55], [0.2, 0.34], [0.35, 0.6]], 'wall-vanity:board': [[0.5, 1.6], [0.38, 0.55], [0.05, 0.12]],
  'bathroom-mirror:round': [[0.4, 1.2], null, [0.4, 1.2]], 'bathroom-mirror:rectangular': [[0.4, 1.8], null, [0.4, 1.2]], 'mirror-cabinet': [[0.35, 1.6], [0.11, 0.2], [0.45, 0.9]],
  'bathroom-cabinet:tall': [[0.3, 0.8], [0.25, 0.45], [1.3, 2.1]], 'bathroom-cabinet:laundry': [[0.35, 0.7], [0.3, 0.45], [0.75, 0.95]], 'wall-bathroom-cabinet': [[0.25, 0.8], [0.18, 0.4], [0.4, 1.7]],
  'towel-ladder': [[0.4, 0.7], null, [1.4, 2]],
  'toilet:panel': [[0.45, 2.4], null, [1, 1.3]],
  'shower-tray:smooth': [[0.7, 2], [0.7, 1.2], null], 'shower-tray:stone': [[0.7, 2.2], [0.7, 1.4], null], 'shower-tray:slats': [[0.7, 2.2], [0.7, 1.4], null], 'shower-tray:quadrant': [[0.75, 1.3], [0.75, 1.1], null],
  'shower-screen:fixed': [[0.4, 1.6], null, [1.7, 2.2]], 'shower-screen:grid': [[0.4, 1.6], null, [1.7, 2.2]], 'shower-screen:hinged': [[0.6, 1.4], null, [1.7, 2.2]], 'shower-screen:sliding': [[0.95, 2.2], null, [1.3, 2.2]],
  'shower-screen:corner': [[0.7, 2], [0.7, 1.4], [1.7, 2.2]], 'shower-screen:sides': [[0.95, 2.2], [0.7, 1.4], [1.7, 2.2]], 'shower-screen:quadrant': [[0.75, 1.3], [0.75, 1.1], [1.7, 2.2]], 'shower-screen:bath': [[0.6, 1.2], null, [1.3, 1.5]],
  'shower-curtain:straight': [[0.6, 2.4], null, [1.6, 2.3]], 'shower-curtain:corner': [[0.7, 2.2], [0.7, 1.4], [1.6, 2.3]], 'shower-curtain:hoop': [[0.9, 2.1], [0.6, 1.2], [1.6, 2.3]],
  'shower-fitting:column': [[0.32, 0.32], [0.35, 0.55], [1, 1.35]], 'shower-fitting:rail': [[0.32, 0.32], null, [0.7, 1.1]],
  'bathtub:panel': [[1.05, 2], [0.65, 1], [0.45, 0.65]], 'bathtub:oval': [[1.4, 2], [0.65, 1], [0.5, 0.7]], 'bathtub:clawfoot': [[1.4, 1.9], [0.65, 0.9], [0.65, 0.85]], 'bathtub:corner': [[1.2, 1.6], [1.2, 1.6], [0.48, 0.65]],
  'coffee-table:outdoor': [[0.6, 1.5], [0.4, 0.9], [0.28, 0.5]], 'cot:bars': [[1, 1.5], [0.56, 0.85], null], 'changing-unit': [[0.7, 1.3], [0.45, 0.8], [0.8, 1.05]], 'toy-chest': [[0.5, 1.2], [0.32, 0.6], [0.32, 0.6]],
};

export interface Measures {
  /** Width, depth and height, or null for what does not change */
  limits: [Limits | null, Limits | null, Limits | null];
  step: number;
  /** What the piece takes up besides what is being measured: a bed is measured by its mattress */
  extra: [number, number];
  mattress: boolean;
  /** Usual widths, one tap away */
  usual: number[];
  /** Of a screen: the diagonals on offer, in inches. Width and height go together. */
  inches?: number[];
  /** The depth goes with the width */
  round: boolean;
}

/** Between which measurements a piece can change, or null if it is made in only one size */
export function measuresOf(m: Furniture): Measures | null {
  // A piece with its own shape says between which measurements it can change
  if (m.shape) {
    const limits = (m.resize ?? [null, null, null]) as Measures['limits'];
    return limits.some(Boolean) ? { limits, step: 0.01, extra: [0, 0], mattress: false, usual: [], round: false } : null;
  }
  const bed = frameOf(m);
  if (bed) {
    const width = bed.width ?? [0.8, 2];
    return {
      limits: [width, [1.9, 2.1], null], step: 0.05, extra: [bed.side * 2, bed.head + bed.foot], mattress: true, round: false,
      usual: [0.9, 1.05, 1.35, 1.5, 1.6, 1.8, 2].filter((n) => n >= width[0] && n <= width[1]),
    };
  }
  if (isPicture(m)) return { limits: [PICTURE_LIMITS, null, PICTURE_LIMITS], step: 0.01, extra: [0, 0], mattress: false, usual: [], round: false };
  const plain = { step: 0.01, extra: [0, 0] as [number, number], mattress: false, usual: [], round: m.design === 'round' || m.type === 'round-table' };
  const inches = inchesOf(m);
  if (inches) return { ...plain, limits: [null, null, null], inches };
  // A shop model is only sold in its size
  if (m.type === 'nightstand' && !m.model) return { ...plain, limits: [[0.3, 0.7], plain.round ? null : [0.25, 0.6], [0.35, 0.75]] };
  if (m.type === 'wall-nightstand') return { ...plain, limits: [[0.3, 0.9], [0.2, 0.45], [0.1, 0.35]] };
  // Up to the height of a bar, for high stools
  const tall: Limits = [0.68, 1.1];
  if (m.type === 'round-table' && m.design === 'pedestal') return { ...plain, limits: [[0.6, 1.5], null, tall], usual: [0.8, 0.9, 1, 1.1, 1.2, 1.4] };
  if (m.type === 'round-table' && m.design === 'bistro') return { ...plain, limits: [[0.5, 0.9], null, tall], usual: [0.6, 0.7, 0.8] };
  // The length of an extending table is changed by opening it
  if (m.type === 'table' && m.design === 'extending') return { ...plain, limits: [null, [0.7, 1.1], [0.7, 0.8]] };
  const table = m.type === 'table' ? TABLE_LIMITS[m.design as string] : undefined;
  if (table) return { ...plain, limits: [table[0], table[1], tall], usual: [1.2, 1.4, 1.6, 1.8, 2, 2.4].filter((n) => n <= table[0][1]) };
  // Strips of light are cut to measure, and downlights come in several sizes
  const strip = m.type === 'wall-strip' || (m.type === 'ceiling-fitting' && m.design === 'strip');
  if (strip && m.size[2] > m.size[0]) return { ...plain, limits: [null, null, [0.3, 3]] };
  if (strip) return { ...plain, limits: [[0.3, 4.9], null, null], usual: [1, 1.5, 2, 3, 4] };
  if (m.type === 'ceiling-fitting' && (m.design === 'downlight' || m.design === 'square')) return { ...plain, limits: [[0.08, 0.25], null, null], usual: [0.09, 0.12, 0.17, 0.22], round: true };
  if (m.type === 'pendant') {
    const [least, most, drop] = PENDANT_LIMITS[m.design as string] ?? PENDANT_LIMITS.dome;
    return { ...plain, limits: [m.design === 'cluster' ? null : [least, most], null, [drop, 2]], round: m.design !== 'linear' };
  }
  if (m.type === 'desk' && m.design) return { ...plain, limits: m.design === 'secretary' ? [[0.7, 1.3], null, null] : [[m.design === 'drawers' ? 1.05 : 0.9, 2], [0.5, 0.9], null], usual: [1, 1.2, 1.4, 1.6, 1.8].filter((n) => m.design !== 'secretary' || n < 1.3) };
  const storage = m.model ? undefined : STORAGE_LIMITS[m.type === 'microwave' && m.integrated ? (m.face ? 'kitchen-wall:microwave' : 'microwave:unit') : m.design ? `${m.type}:${m.design}` : m.type];
  // Usual widths of a kitchen, to complete a row at a tap
  const units = storage && m.type.startsWith('kitchen-') && storage[0][1] > 0.6 ? [0.3, 0.4, 0.45, 0.6, 0.8, 0.9, 1.2].filter((n) => n >= storage[0][0] && n <= storage[0][1]) : [];
  if (storage && units.length > 1) return { ...plain, limits: storage, usual: units };
  if (storage) return { ...plain, limits: storage };
  if (isBuiltIn(m)) return { ...plain, limits: builtInLimits(m) };
  if (m.type === 'drawer-unit') return { ...plain, limits: [[0.3, 0.6], [0.4, 0.7], m.design === 'filing' ? [0.7, 1.5] : [0.45, 0.72]] };
  if (m.type === 'rug' && m.design) return { ...plain, limits: [[0.6, 4], [0.5, 3], null], usual: [1.2, 1.6, 2, 2.4, 3] };
  if (m.type === 'blind') return { ...plain, limits: [[0.4, 4.9], null, null] };
  // It grows down, as far as the floor
  if (m.type === 'curtain') return { ...plain, limits: [[0.4, 4.9], null, [0.4, mm((m.y ?? 0) + m.size[2])]] };
  if (m.type === 'split') return { ...plain, limits: [[0.7, 1.2], null, null], usual: [0.8, 0.9, 1, 1.1] };
  if (m.type === 'standing-fan') return { ...plain, limits: [null, null, [1, 1.4]] };
  if (m.type === 'ceiling-fan') return { ...plain, limits: [[0.9, 1.5], null, [0.25, 0.8]], round: true };
  if (m.type === 'bar-stool') return { ...plain, limits: [null, null, [0.8, 1.08]] };
  return null;
}

const mm = (n: number) => Math.round(n * 1000) / 1000;
/** How far from the bed a nightstand still belongs to it */
const BESIDE = 0.25;

/**
 * Gives a piece another size. Its back stays where it was, what it carries stays on it, and the nightstands of a bed move aside.
 * If it does not fit growing on both sides, it grows on one only.
 */
export function resize(m: Furniture, size: Size, all: Furniture[], v: Home, name?: (id: string) => string): Trial {
  // The taller a leaning picture is, the further its foot
  if (isPicture(m)) size = fitDepth({ ...m, size }).size;
  const r = (m.turn * Math.PI) / 180;
  const [u, w]: [Point, Point] = [[Math.cos(r), -Math.sin(r)], [Math.sin(r), Math.cos(r)]];
  const local = (q: Furniture): Point => {
    const [x, z] = [q.center[0] - m.center[0], q.center[1] - m.center[1]];
    return [x * u[0] + z * u[1], x * w[0] + z * w[1]];
  };
  const at = (q: Furniture, a: number, b: number, up = 0): Furniture => ({ ...q, center: [mm(q.center[0] + u[0] * a + w[0] * b), mm(q.center[1] + u[1] * a + w[1] * b)], ...(up && { y: mm((q.y ?? 0) + up) }) });
  const [wide, deep, tall] = size.map((n, i) => n - m.size[i]);
  const top = (m.y ?? 0) + m.size[2];

  const load = withLoad(m, all).filter((q) => q.id !== m.id);
  // The outline of each neighbour, from the middle of the bed
  const beside = m.type !== 'bed' ? [] : all.flatMap((q) => {
    if (!/nightstand$/.test(q.type) || q.room !== m.room) return [];
    const [x, z] = local(q);
    const box = envelope(outlines({ ...q, center: [0, 0], turn: q.turn - m.turn })[0]);
    const gap = Math.abs(x) - (box[2] - box[0]) / 2 - m.size[0] / 2;
    return gap > -0.05 && gap < BESIDE && Math.abs(z) < m.size[1] / 2 ? [{ side: Math.sign(x), with: withLoad(q, all) }] : [];
  });

  /** Everything as it ends up when the piece slides `s` metres along */
  const slide = (s: number, aside: boolean): Trial => {
    // What hangs keeps its centre and its top
    const hangs = driving(m) === 'ceiling' || onGlass(m);
    // and a television or a picture on the wall, its middle
    const middle = (m.type === 'television' || (isPicture(m) && !m.leans)) && driving(m) === 'wall';
    const movedOnes = [
      { ...(middle ? at({ ...m, y: mm(Math.max(0.05, (m.y ?? 0) - tall / 2)) }, s, 0) : hangs ? at({ ...m, y: mm((m.y ?? 0) - tall) }, s, 0) : at(m, s, deep / 2)), size },
      ...load.map((q) => {
        const [x, z] = local(q);
        // A screen is made again to the measure of its tray
        const screen = isBase(m) && encloses(q, m) && reseated(q, m, { ...at(m, s, deep / 2), size }, v);
        if (screen) return screen;
        return at(q, s + x * (size[0] / m.size[0] - 1), deep / 2 + z * (size[1] / m.size[1] - 1), Math.abs((q.y ?? 0) - top) < 0.03 ? tall : 0);
      }),
      ...(aside ? beside.flatMap((n) => n.with.map((q) => at(q, s + (n.side * wide) / 2, 0))) : []),
    ];
    const after = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
    const reasons = [...heldOnes(movedOnes, all, m.id, name), ...movedOnes.flatMap((q) => problems(q, after, v, name))];
    return { movedOnes, problems: [...new Set(reasons)] };
  };
  const first = slide(0, true);
  if (!first.problems.length) return first;
  for (const aside of beside.length ? [true, false] : [true])
    for (const s of [0, wide / 2, -wide / 2]) {
      const t = slide(s, aside);
      if (!t.problems.length) return t;
    }
  return first;
}
