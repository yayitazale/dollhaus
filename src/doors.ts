import { axisOf } from './geometry';
import { t } from './i18n';
import type { DoorAction, DoorDesign, Opening, OpeningChange, Point, Rect, Wall } from './types';

/** What shows of an open sliding door, to see it and be able to close it */
export const EDGE = 0.06;
/** Width of the fixed frame around the leaves */
export const SURROUND = 0.03;
/** How far a door that slides along the wall stands out from it */
export const BARN_DEPTH = 0.07;

export const actionOf = (h: Opening): DoorAction => h.action ?? (h.sliding ? 'pocket' : 'swing');
export const designOf = (h: Opening): DoorDesign => h.design ?? (h.stainedGlass ? 'glazed' : 'flush');
/** Whether light goes through it when it is closed */
export const letsLight = (h: Opening) => ['glazed', 'half-glazed', 'panes', 'steel', 'glass'].includes(designOf(h));

export const DOOR_ACTIONS: { id: DoorAction; name: () => string }[] = [
  { id: 'swing', name: () => t('One leaf') },
  { id: 'double', name: () => t('Two leaves') },
  { id: 'pocket', name: () => t('Sliding, inside the wall') },
  { id: 'barn', name: () => t('Sliding, along the wall') },
  { id: 'folding', name: () => t('Folding') },
  { id: 'none', name: () => t('Without a door') },
];
export const DOOR_DESIGNS: { id: DoorDesign; name: () => string }[] = [
  { id: 'flush', name: () => t('Smooth') },
  { id: 'panels', name: () => t('With panels') },
  { id: 'grooved', name: () => t('Grooved') },
  { id: 'louvred', name: () => t('Louvred') },
  { id: 'glazed', name: () => t('With frosted glass') },
  { id: 'half-glazed', name: () => t('With glass in the upper half') },
  { id: 'panes', name: () => t('With small panes') },
  { id: 'steel', name: () => t('Steel and glass') },
  { id: 'glass', name: () => t('All glass') },
];
/** The front door only turns */
export const actionsFor = (h: Pick<Opening, 'type'>) => DOOR_ACTIONS.filter((a) => h.type === 'door' || a.id === 'swing');

/** Rectangle from its measurements along the wall and across it */
const across = (m: Wall, [u0, u1]: [number, number], [t0, t1]: [number, number]): Rect => (axisOf(m) === 'x' ? [u0, t0, u1, t1] : [t0, u0, t1, u1]);
const sides = ({ rect: [x0, z0, x1, z1] }: Wall, alongX: boolean) => (alongX ? [z0, z1] : [x0, x1]);
/** What there is on the side it opens to, up to a depth */
const outwards = (m: Wall, h: Opening, depth: number): [number, number] => {
  const [t0, t1] = sides(m, axisOf(m) === 'x');
  return (h.opens ?? 1) === 1 ? [t1, t1 + depth] : [t0 - depth, t0];
};

/** Floor each leaf sweeps when opening: its hinge, how far it reaches and the square that contains it */
export function sweepsOf(m: Wall, h: Opening): { axis: Point; radius: number; sweeps: Rect }[] {
  const action = h.type === 'entrance' ? 'swing' : actionOf(h);
  if ((h.type !== 'door' && h.type !== 'entrance') || !['swing', 'double', 'folding'].includes(action)) return [];
  const alongX = axisOf(m) === 'x';
  const long = h.to - h.from;
  const radius = action === 'swing' ? long : long / 2;
  const [t0, t1] = sides(m, alongX);
  const face = (h.opens ?? 1) === 1 ? t1 : t0;
  const ends = action === 'double' ? (['from', 'to'] as const) : [h.hinge ?? ('from' as const)];
  return ends.map((end) => {
    const u = h[end];
    // A folding one goes all along its opening, half as deep
    const span: [number, number] = action === 'folding' ? [h.from, h.to] : end === 'from' ? [u, u + radius] : [u - radius, u];
    return { axis: (alongX ? [u, face] : [face, u]) as Point, radius: action === 'folding' ? long : radius, sweeps: across(m, span, outwards(m, h, radius)) };
  });
}

/** Where a leaf that slides goes when it is open: inside the wall or along its face */
export function slideOf(m: Wall, h: Opening): Rect | null {
  const action = actionOf(h);
  if (h.type !== 'door' || (action !== 'pocket' && action !== 'barn')) return null;
  const long = h.to - h.from;
  const span: [number, number] = h.hinge === 'to' ? [h.to, h.to + long] : [h.from - long, h.from];
  const [t0, t1] = sides(m, axisOf(m) === 'x');
  return across(m, span, action === 'barn' ? outwards(m, h, BARN_DEPTH) : [t0, t1]);
}

/** What the leaves of an open door take: at a right angle to the wall or, if it slides, what shows of it */
export function openLeaves(m: Wall, h: Opening): Rect[] {
  const action = h.type === 'entrance' ? 'swing' : actionOf(h);
  const [t0, t1] = sides(m, axisOf(m) === 'x');
  const atEnd = h.hinge === 'to';
  if (action === 'none') return [];
  if (action === 'pocket') return [across(m, atEnd ? [h.to - SURROUND - EDGE, h.to] : [h.from, h.from + SURROUND + EDGE], [t0, t1])];
  if (action === 'barn') return [slideOf(m, h)!];
  const long = h.to - h.from - 2 * SURROUND;
  const leaf = (end: 'from' | 'to', reach: number, thick = 0.04) => across(m, end === 'to' ? [h.to - SURROUND - thick, h.to - SURROUND] : [h.from + SURROUND, h.from + SURROUND + thick], outwards(m, h, reach));
  if (action === 'double') return [leaf('from', long / 2), leaf('to', long / 2)];
  if (action === 'folding') return [leaf(h.hinge ?? 'from', long / 2, 0.16)];
  return [leaf(h.hinge ?? 'from', long)];
}

/** What a saved design says of a door, if it makes sense */
export function cleanDoor(c: OpeningChange, h: Pick<Opening, 'type'>): OpeningChange {
  return {
    ...(actionsFor(h).some((a) => a.id === c.action) && { action: c.action }),
    ...(DOOR_DESIGNS.some((a) => a.id === c.design) && { design: c.design }),
    ...((c.hinge === 'from' || c.hinge === 'to') && { hinge: c.hinge }),
    // The landing is on the other side of the front door
    ...(h.type === 'door' && (c.opens === 1 || c.opens === -1) && { opens: c.opens }),
  };
}
