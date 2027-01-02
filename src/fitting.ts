import { basinsOf } from './basins';
import { arcPoint, arcSteps, inWall } from './curves';
import { actionOf, slideOf, sweepsOf } from './doors';
import { fixedHeights } from './fixture-heights';
import { BAR_FEET } from './kitchen-bar';
import { STOOL_SEAT, TABLE_FEET } from './dining';
import { DESK_FEET } from './office';
import { t } from './i18n';
import { fitsIn, outlines, type Outline, inside, fromRect, distanceOf, axisOf, envelope, trimTo, openingRect, outlinesOverlap } from './geometry';
import { FLIGHT, fixtureRects, isStairs, stairsOf } from './stairs';
import { levelOf, lifted, seenFrom } from './levels';
import { ceilingAt, ceilingOver } from './roofs';
import { encloses, isEnclosure, sharePlace } from './wet-room';
import { hasSupport, hasWallBehind, isLeaning } from './pictures';
import { openPart } from './walls';
import type { Layout, Fixture, Furniture, Point, Rect, Home, Wall } from './types';

/** Floor swept by each hinged leaf of a modular wardrobe when opening: hinge, radius and the square that contains it */
export function wardrobeLeaves(q: Fixture): { axis: Point; radius: number; sweeps: Rect }[] {
  if (q.type !== 'modular-wardrobe') return [];
  const [x0, z0, x1, z1] = q.rect;
  let end = 0;
  return (q.modules as string[]).flatMap((mod, i) => {
    const a = (q.widths as number[])[i];
    const startPos = end;
    end += a;
    if (!mod.endsWith('-door')) return [];
    const u = mod === 'left-door' ? startPos : end;
    // As in `equip`: local x from left to right seen from the front
    const { axis, sweeps } = {
      S: { axis: [x0 + u, z1] as Point, sweeps: [x0 + startPos, z1, x0 + end, z1 + a] as Rect },
      N: { axis: [x1 - u, z0] as Point, sweeps: [x1 - end, z0 - a, x1 - startPos, z0] as Rect },
      E: { axis: [x1, z1 - u] as Point, sweeps: [x1, z1 - end, x1 + a, z1 - startPos] as Rect },
      W: { axis: [x0, z0 + u] as Point, sweeps: [x0 - a, z0 + startPos, x0, z0 + end] as Rect },
    }[q.front];
    return [{ axis, radius: a, sweeps }];
  });
}
/** Whether the leaf bumps into something when opening */
export function stepsOnLeaf({ axis, radius, sweeps }: { axis: Point; radius: number; sweeps: Rect }, [x0, z0, x1, z1]: Rect): boolean {
  const c = [Math.max(x0, sweeps[0]), Math.max(z0, sweeps[1]), Math.min(x1, sweeps[2]), Math.min(z1, sweeps[3])];
  if (c[2] - c[0] < 0.005 || c[3] - c[1] < 0.005) return false;
  return Math.hypot(Math.max(c[0] - axis[0], 0, axis[0] - c[2]), Math.max(c[1] - axis[1], 0, axis[1] - c[3])) < radius;
}
export const flatShape = (m: Furniture) => /(^|-)rug$/.test(m.type);
export const heights = (m: Furniture): [number, number] => [m.y ?? 0, (m.y ?? 0) + m.size[2]];
const matchAll = (a: number[], b: number[]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.005;

/** Small things against the ceiling, seen only when the ceiling is */
export const ON_CEILING = new Set(['ceiling-antenna', 'ceiling-camera']);
/** What is built in or hangs from the ceiling, and is not moved from the web */
export const PINNED = new Set(['pergola', 'booth', 'shower-curtain', 'ceiling-light', 'spotlights', 'linear-lamp']);
/** What is fixed to the wall: it slides along it and goes up and down */
const WALL_TYPES = new Set(['picture', 'television', 'wall-shelving', 'tall-cabinet', 'pegboard', 'tool-panel', 'workshop-shelf', 'workshop-shelves', 'cover', 'router', 'wall-light', 'wall-shelves', 'wall-nightstand', 'wall-glass-cabinet', 'wall-tv-unit', 'wall-coat-rack', 'wall-hood', 'wall-antenna', 'network-rack', 'wall-camera', 'split', 'kitchen-wall', 'wall-vanity', 'bathroom-mirror', 'mirror-cabinet', 'wall-bathroom-cabinet', 'wall-speaker', 'shower-fitting', 'splashback', 'boiler', 'folding-table', 'shelf-panel', 'wall-basin']);
/** Small enough to go on a table, even if it is on the floor now */
const TABLETOP = new Set(['table-lamp', 'ellipse-lamp', 'leaning-frame', 'toaster', 'coffee-maker', 'cardboard-box', 'top-case', 'bag', '3d-printer', 'welder', 'soundbar', 'hob', 'microwave', 'mini-oven', 'air-fryer', 'portable-hob', 'espresso-machine', 'filter-coffee', 'kettle', 'blender', 'stand-mixer', 'juicer', 'table-fan', 'computer', 'monitor', 'keyboard', 'printer', 'wifi-router', 'table-antenna', 'nas', 'table-camera', 'turntable', 'projector', 'console', 'inset-sink']);
/** Furniture and fixtures with a flat top, on which something can be left */
const WITH_LID = /(^|-)table$|^drawer-unit$|desk$|nightstand$|^dresser$|^sideboard$|bookcase$|^panelled-unit$|tv-unit$|cabinet$|wardrobe$|-shelving$|^(refrigerator|dishwasher|oven|washing-machine|dryer|workbench|base-units|bar|kitchen-base|kitchen-trolley|(wall-)?vanity)$/;

/** What is set into the wall, sockets, switches and strips of light: so thin that furniture goes in front of it */
export const isOutlet = (m: Pick<Furniture, 'type'>) => m.type === 'socket' || m.type === 'switch' || m.type === 'wall-strip';
/** Lamps that come with the home, held in place until they are unlocked */
export const isFixedLamp = (m: Pick<Furniture, 'type'>) => m.type === 'ceiling-light' || m.type === 'spotlights' || m.type === 'linear-lamp';
/** What needs a wire in the wall or in the ceiling: a socket, a switch or a light. Where it is belongs to the building work, and what it looks like does not. */
export const isPoint = (m: Pick<Furniture, 'type'>) => isOutlet(m) || isFixedLamp(m) || m.type === 'ceiling-fitting' || m.type === 'pendant' || m.type === 'wall-light';
/** What is fixed flat to the ceiling: from outside it is hidden with it */
export const isFlush = (m: Pick<Furniture, 'type'>) => m.type === 'ceiling-light' || m.type === 'spotlights' || m.type === 'ceiling-fitting' || ON_CEILING.has(m.type);
/** Kitchen, bathroom, their appliances, built-in wardrobes and radiators, for what they are: those of the home are fixtures, and these come from the catalogue */
const FIXED = /^(kitchen-(base|wall|tall)|toilet|bidet|shower-.+|bathtub|bath-filler|(wall-)?vanity|(wall-)?bathroom-cabinet|mirror-cabinet|bathroom-mirror|over-toilet-shelves|towel-ladder|refrigerator|dishwasher|cooker|oven|hob|(island|wall)-hood|washing-machine|dryer|laundry-tower|top-loader|microwave|mini-oven|air-fryer|portable-hob|espresso-machine|filter-coffee|coffee-maker|toaster|kettle|blender|stand-mixer|juicer|fitted-wardrobe|electric-radiator|inset-sink|splashback|boiler|wall-basin|folding-table|shelf-panel)$/;
export const isFixedElement = (m: Pick<Furniture, 'type' | 'was'>) => !!m.was || FIXED.test(m.type);
/** Whether it is seen with the furniture or the fixed elements hidden. Sockets, switches and the lights of ceilings and walls always are, as doors and windows. */
export const isShown = (m: Pick<Furniture, 'type' | 'was'>, furniture: boolean, fixed: boolean) => isPoint(m) || (isFixedElement(m) ? fixed : furniture);
/** A layout without what is hidden */
export const onShow = (d: Layout, furniture: boolean, fixed: boolean): Layout => (furniture && fixed ? d : { ...d, furniture: d.furniture.filter((m) => isShown(m, furniture, fixed)) });
/** Whether it is held where it is */
export const isLocked = (m: Furniture) => m.locked ?? isFixedLamp(m);
/** Reasons not to move what is locked and would go with something else */
export const heldOnes = (movedOnes: Furniture[], all: Furniture[], id: string, name: (id: string) => string = (x) => x): string[] =>
  movedOnes.filter((q) => {
    const before = all.find((o) => o.id === q.id);
    return q.id !== id && before && isLocked(before) && (q.turn !== before.turn || (q.y ?? 0) !== (before.y ?? 0) || q.center.some((n, i) => Math.abs(n - before.center[i]) > 0.0005));
  }).map((q) => t('{0} is locked', name(q.id)));

/** How an item moves: over the floor, from one surface to another, along the wall, under the ceiling, or not at all. A part of the plan says so itself: `along` is on a wall and always at the same height. */
export function driving(m: Furniture): 'floor' | 'on' | 'wall' | 'along' | 'ceiling' | 'across' | null {
  if (isLocked(m)) return null;
  // On its tray or its bath, which may be high
  if (isEnclosure(m)) return 'floor';
  if (m.moves) return m.moves === 'still' ? null : m.moves as 'floor' | 'wall' | 'along' | 'ceiling' | 'across';
  if (m.type === 'pendant' || m.type === 'ceiling-fitting' || m.type === 'island-hood' || m.type === 'ceiling-fan' || m.type === 'projection-screen' || ON_CEILING.has(m.type) || isFixedLamp(m)) return 'ceiling';
  if (isOutlet(m)) return 'wall';
  if (m.type === 'curtain' || m.type === 'blind') return 'along';
  if (PINNED.has(m.type)) return null;
  if (m.type === 'television' && m.design === 'tripod') return 'floor';
  // Built in, it hangs like the wall units of a kitchen
  if (m.type === 'microwave' && m.integrated) return 'wall';
  // On brackets from the wall, or standing on the floor
  if (m.type === 'outdoor-unit') return m.y ? 'wall' : 'floor';
  // A television with feet stands on something
  if (WALL_TYPES.has(m.type)) return m.feet ? 'on' : 'wall';
  if (m.type === 'floor-mirror') return 'floor';
  return m.y || TABLETOP.has(m.type) || (m.type === 'plant' && m.size[2] <= 0.6) ? 'on' : 'floor';
}

/** Whether there is a wall right behind something */
export const hasBack = (v: Home, m: Furniture) => {
  const [a, d] = [(m.turn * Math.PI) / 180, m.size[1] / 2 + 0.03];
  return v.walls.some((q) => inWall([m.center[0] - Math.sin(a) * d, m.center[1] - Math.cos(a) * d], q));
};
/** The pipe of a shower that was built in goes where its tray goes, against a wall or not */
const withItsTray = (m: Furniture) => !!m.was && m.type === 'shower-fitting';
/** Why what goes on a wall cannot be where it is, once a plan has other walls */
export const wallMissing = (m: Furniture, v: Home): string[] => (driving({ ...m, locked: false }) !== 'wall' || withItsTray(m) || hasBack(v, m) ? [] : [t('there is no wall behind it any more')]);

/** What hangs from the ceiling, with its top on that of its room. Everything else stays as it is. */
export const underCeiling = (m: Furniture, home: Home): Furniture => {
  if (driving(m) !== 'ceiling' || isFixedLamp(m)) return m;
  const v = seenFrom(home, levelOf(home, m.room));
  return { ...m, y: Math.round((Math.min(v.rooms.some((e) => e.id === m.room) ? Infinity : v.clearHeight, ceilingAt(v, m.room, m.center)) - m.size[2]) * 1000) / 1000 };
};

/** Surfaces on which something can be left, with their height */
export function lids(all: Furniture[], v: Home): { height: number; outlines: Outline[] }[] {
  return [
    ...all.filter((m) => WITH_LID.test(m.type)).map((m) => ({ height: heights(m)[1], outlines: outlines(m) })),
    // The worktop finishes one centimetre above the unit
    ...v.fixtures.filter((q) => WITH_LID.test(q.type) && fixedHeights(q)[1] < 1.3).map((q) => ({ height: fixedHeights(q)[1] + (q.type === 'base-units' ? 0.01 : 0), outlines: [fromRect(q.rect)] })),
  ];
}

/** The other pieces of a table with chairs, unless the person has grouped them in another way */
export const setOf = (m: Furniture, all: Furniture[]) =>
  (m.type === 'table' || m.type === 'round-table') && m.cluster && m.group === undefined ? all.filter((q) => q.id !== m.id && q.cluster === m.cluster && q.group === undefined) : [];

/** The item with what it carries and, if it is a table, its chairs. What stands on a rug does not go with it. */
export function withLoad(m: Furniture, all: Furniture[]): Furniture[] {
  if (flatShape(m)) return [m];
  const height = heights(m)[1];
  const chairs = new Set(setOf(m, all));
  return all.filter((q) => {
    if (q.id === m.id || chairs.has(q) || encloses(q, m)) return true;
    return Math.abs((q.y ?? 0) - height) < 0.03 && outlines(m).some((c) => inside(q.center, c));
  });
}

export const isChair = (m: Furniture) => m.type === 'chair' || m.type === 'office-chair' || m.type === 'bar-stool';
/** Low drawers, which are kept under a desk */
export const isLow = (m: Furniture) => m.type === 'drawer-unit' && m.size[2] < 0.75;
/** How tall a table has to be for this to go under it */
const roomFor = (chair: Furniture) => (isLow(chair) ? chair.size[2] + 0.03 : chair.type === 'bar-stool' ? chair.size[2] * STOOL_SEAT + 0.12 : 0.65);
/** What each table touches the floor with, in its own coordinates. A chair fits in between. */
const LEGS: Record<string, (w: number, d: number) => Rect[]> = {
  table: (w, d) => [0, w - 0.05].flatMap((x) => [0, d - 0.05].map((z): Rect => [x, z, x + 0.05, z + 0.05])),
  desk: (w, d) => [w * 0.17, w * 0.83].map((x) => [x - 0.04, 0.05, x + 0.04, d - 0.03]),
  'round-table': (w) => [[w * 0.22, w * 0.22, w * 0.78, w * 0.78]],
};
/** Desks with a leg on each corner */
const CORNERS = new Set(['simple', 'secretary']);
const overlap = (p: Outline[], q: Outline[]) => p.some((x) => q.some((y) => outlinesOverlap(x, y)));
const backrest = (chair: Furniture) => outlines({ ...chair, footprint: [[0, 0, chair.size[0], 0.1]] });
/** A chair goes under a table until its backrest or a leg stops it */
function planOverlap(a: Furniture, b: Furniture): boolean {
  const farOff = (Math.hypot(a.size[0], a.size[1]) + Math.hypot(b.size[0], b.size[1])) / 2;
  if (Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]) > farOff) return false;
  const [chair, table] = isChair(a) || (isLow(a) && !isChair(b)) ? [a, b] : [b, a];
  // What stands on a table can only touch the backrest of a chair pushed under it
  if (isChair(chair) && (table.y ?? 0) >= 0.6) return overlap(backrest(chair), outlines(table));
  const legs = (table.type === 'bar' ? (BAR_FEET[table.design as string] ?? BAR_FEET.island) : table.type === 'desk' ? DESK_FEET[table.design as string] : undefined) ?? TABLE_FEET[table.design as string] ?? (table.type === 'desk' && CORNERS.has(table.design as string) ? LEGS.table : LEGS[table.type]);
  if (!(isChair(chair) || isLow(chair)) || !legs || table.size[2] < roomFor(chair)) return overlap(outlines(a), outlines(b));
  return (isChair(chair) && overlap(backrest(chair), outlines(table))) || overlap(outlines(chair), outlines({ ...table, footprint: legs(table.size[0], table.size[1]) }));
}

/** From the worktop to the top of the tap */
const SINK: [number, number] = [0.885, 1.174];
/** What the sink of a worktop takes up on it, with its tap, as it is drawn in `fixtures.ts` */
export function sinkRect(q: Fixture): Rect | null {
  if (q.type !== 'base-units' || !q.sink) return null;
  const [x0, z0, x1, z1] = q.rect;
  const u = q.sink === true ? (q.front === 'E' || q.front === 'W' ? z1 - z0 : x1 - x0) / 2 : (q.sink as number);
  const [a, b, near, far] = [u - 0.25, u + 0.25, 0.046, 0.5];
  return {
    S: [x0 + a, z0 + near, x0 + b, z0 + far] as Rect,
    N: [x1 - b, z1 - far, x1 - a, z1 - near] as Rect,
    E: [x0 + near, z1 - b, x0 + far, z1 - a] as Rect,
    W: [x1 - far, z0 + a, x1 - near, z0 + b] as Rect,
  }[q.front];
}
/** Whether something is on the basin of a unit, or in the way of its tap. What hangs on the window behind does not count. */
function onBasin(m: Furniture, unit: Furniture): boolean {
  if (m.type === 'blind' || m.type === 'curtain') return false;
  const { rects, tall } = basinsOf(unit);
  const top = heights(unit)[1];
  return rects.length > 0 && matchAll(heights(m), [top - 0.005, top + tall]) && overlap(outlines(m), outlines({ ...unit, footprint: rects }));
}

/** What a wall takes up on the floor, in convex pieces */
function bodyOf(w: Wall): Outline[] {
  if (!w.arc) return [fromRect(w.rect)];
  const { arc } = w;
  const steps = arcSteps(arc);
  return steps.slice(1).map((b, i) => [arcPoint(arc, arc.inner, steps[i]), arcPoint(arc, arc.outer, steps[i]), arcPoint(arc, arc.outer, b), arcPoint(arc, arc.inner, b)]);
}

/** Reasons why an item cannot be where it is. Empty if it fits. */
export function problems(m: Furniture, all: Furniture[], v: Home, name: (id: string) => string = (id) => id): string[] {
  // In a room at another height, everything is measured from its floor
  const up = levelOf(v, m.room);
  if (up) {
    all = all.map((q) => {
      const p = lifted(v, q);
      return { ...p, y: (p.y ?? 0) - up, ...(typeof p.end === 'number' && { end: p.end - up }) };
    });
    v = seenFrom(v, up);
  }
  const r: string[] = [];
  const mine = outlines(m);
  // What reaches out in the air from a small base does not go through walls either
  const whole = m.overhang ? outlines({ ...m, footprint: [[0, 0, m.size[0], m.size[1]]] }) : mine;
  const zone = [...v.rooms, ...v.terraces].find((z) => z.id === m.room);
  // Where two rooms meet with no wall, things can be in both
  let openRoom: Point[] | undefined;
  if (!zone || ('shared' in zone && zone.shared) || whole.some((c) => !fitsIn(c, zone.polygon) && !(openRoom ??= openPart(v, zone.id) ?? zone.polygon, fitsIn(c, openRoom)))) r.push(t('it sticks out of the room'));
  else if (v.walls.some((w) => w.type === 'partition' && bodyOf(w).some((q) => whole.some((c) => outlinesOverlap(c, q, 0.012))))) r.push(t('there is a wall there'));
  else if ('ceiling' in zone && heights(m)[1] > (driving(m) === 'ceiling' ? ceilingAt(v, m.room, m.center) : ceilingOver(v, m.room, whole)) + 0.001) r.push(t('it is too tall'));
  if (driving(m) === 'ceiling' && zone && !('ceiling' in zone)) r.push(t('there is no ceiling there'));
  // In a room open to the floor below, only what hangs or goes on a wall
  if (v.below && zone && 'openBelow' in zone && zone.openBelow && (m.y ?? 0) < 0.3) r.push(t('there is no floor there'));
  if (isLeaning(m)) {
    if (!hasSupport(m, all, v)) r.push(t('there is nothing under it there'));
    if (!hasWallBehind(m, v)) r.push(t('it has no wall to lean against'));
  }
  if (flatShape(m) || m.type === 'pergola') return r;
  const overlaps = (q: Rect) => overlap(mine, [fromRect(q)]);
  const outlet = isOutlet(m);
  for (const q of all) {
    if (outlet !== isOutlet(q)) continue;
    // The blind stays between the curtain and the window
    if ((m.type === 'curtain' && q.type === 'blind') || (m.type === 'blind' && q.type === 'curtain')) continue;
    if (q.id === m.id || flatShape(q) || q.type === 'pergola' || (m.cluster && m.cluster === q.cluster) || sharePlace(m, q)) continue;
    if (matchAll(heights(m), heights(q)) && planOverlap(m, q)) r.push(t('it bumps into: {0}', name(q.id)));
    else if (onBasin(m, q) || onBasin(q, m)) r.push([m, q].some((u) => u.type === 'inset-sink' || (u.type === 'kitchen-base' && u.design === 'sink')) ? t('it would be on top of the sink') : t('it would be on top of the washbasin'));
  }
  if (outlet) {
    // In the wall, there is only something in the way if the wall is missing
    for (const wall of v.walls)
      for (const h of wall.openings ?? []) {
        const [x0, z0, x1, z1] = openingRect(wall, h);
        const near: Rect = axisOf(wall) === 'x' ? [x0, z0 - 0.03, x1, z1 + 0.03] : [x0 - 0.03, z0, x1 + 0.03, z1];
        if (matchAll(heights(m), [h.sill, h.lintel]) && overlaps(near)) r.push(t('it bumps into: {0}', name(h.id)));
      }
    return r;
  }
  /** Stairs leave room under their steps, and one that turns, also in its corner */
  const underStairs = (q: Fixture) => {
    const s = stairsOf(q);
    return s.treads.every((step) => heights(m)[1] <= step.y - FLIGHT + 0.005 || heights(m)[0] >= step.y + 1.9 || !overlap(mine, [step.outline]));
  };
  // What hangs on the window behind the tap does not get in its way
  if (m.type !== 'blind' && m.type !== 'curtain' && matchAll(heights(m), SINK) && v.fixtures.map(sinkRect).some((q) => q && overlaps(q))) r.push(t('it would be on top of the sink'));
  if (m.type !== 'shower-curtain' || m.design) for (const q of v.fixtures) if (isEnclosure(m) && q.type === 'bathtub') continue;
  else if (isStairs(q)) {
    if (q.type === 'stairs' ? !underStairs(q) : matchAll(heights(m), fixedHeights(q)) && fixtureRects(q).some(overlaps)) r.push(t('it bumps into: {0}', name(q.id)));
  } else if (matchAll(heights(m), fixedHeights(q)) && (q.type === 'folding-table' && isChair(m) ? overlap(backrest(m), [fromRect(q.rect)]) : overlaps(q.rect))) r.push(t('it bumps into: {0}', name(q.id)));
  for (const wall of v.walls)
    for (const h of wall.openings ?? []) {
      if ((m.y ?? 0) > h.lintel) continue;
      const slide = actionOf(h) === 'barn' && slideOf(wall, h);
      const blocks = (slide && overlaps(slide)) || sweepsOf(wall, h).some(({ axis, radius, sweeps }) => mine.some((q) => {
        const c = trimTo(q, sweeps);
        if (!c.length) return false;
        const [cx0, cz0, cx1, cz1] = envelope(c);
        return cx1 - cx0 >= 0.01 && cz1 - cz0 >= 0.01 && distanceOf(axis, c) < radius - 0.03;
      }));
      if (blocks) r.push(t('it does not let the door open'));
    }
  return r;
}

const FIXTURE_NAMES: Record<string, string> = {
  'base-units': 'worktop', 'built-in-fridge': 'fridge', 'door-wardrobe': 'wardrobe', 'modular-wardrobe': 'wardrobe', 'pantry-cupboard': 'pantry cupboard',
  'wall-basin': 'washbasin', 'wall-hung-basin': 'washbasin', 'shelf-panel': 'shelf', 'vertical-radiator': 'radiator', duct: 'duct', stairwell: 'stairs',
};
/** What a fixture is called in the messages */
export function fixtureName(fixtures: Fixture[], id: string) {
  const type = fixtures.find((q) => q.id === id)?.type;
  return type ? t(FIXTURE_NAMES[type] ?? type.replace(/-/g, ' ')) : id;
}
