import { inWall, wallRects } from './curves';
import { driving, fixtureName, heights, heldOnes, problems, stepsOnLeaf, withLoad } from './fitting';
import { fixedHeights } from './fixture-heights';
import { asWork, joinPlans, withFixed } from './fixture-changes';
import { axisOf, doOverlap, fitsIn, inside, openingRect, outlines, envelope, fromRect } from './geometry';
import { t } from './i18n';
import { ledForFixture } from './leds';
import { covers } from './lights';
import { carry, turning, type Trial } from './move';
import { cleanRadiator, isRadiator, RADIATOR_WHITE, radiatorDesign, radiatorLimits, type RadiatorLook } from './radiators';
import { cleanRailing, withRailing } from './railings';
import { roofAt } from './roofs';
import type { Fixture, FixedLight, FixturePlace, Furniture, Home, Opening, OpeningChange, PlanChanges, Point, Rect, Side, Wall } from './types';
import { onNearbyWall } from './wall';
import { isStairs } from './stairs';
import { cleanDoor, openLeaves, slideOf, sweepsOf } from './doors';
import { cleanType, typeChange, type WindowType } from './window-types';
import { zoneAt } from './walk';

/**
 * Parts of the plan that can be moved: windows, doors, radiators, kitchen units, ceiling lights… They are handled as if they were furniture,
 * so that they are chosen and dragged the same way, and what comes out is a change in the plan.
 */
export interface Part extends Furniture {
  part: 'opening' | 'fixture' | 'light';
  /** Along its wall, also up and down, freely over the floor or under the ceiling, or not at all: it can only be taken away */
  moves: 'along' | 'wall' | 'floor' | 'ceiling' | 'still';
  /** Rooms it is seen from */
  rooms: string[];
}
export const isPart = (m: Furniture): m is Part => 'part' in m;

const SIDES: Side[] = ['S', 'E', 'N', 'W'];
const mm = (n: number) => Math.round(n * 1000) / 1000;
/** What belongs to the building and is not moved in a design. All of it can be taken away except the stairs, which are of two floors. */
const OF_BUILDING = new Set(['stripes', 'downpipe', 'duct', 'light-tube', 'gate-motor', 'sensor', 'stairs', 'stairwell']);
const isStill = (q: Pick<Fixture, 'type' | 'onCeiling'>) => !!q.onCeiling || OF_BUILDING.has(q.type);
/** Fixtures that hang on a wall */
const ON_WALL = new Set(['radiator', 'vertical-radiator', 'towel-rail', 'wall-units', 'pantry-cupboard', 'boiler', 'wall-basin', 'wall-hung-basin', 'folding-table', 'shelf-panel', 'charging-cable', 'car-charger', 'alarm']);
/** Longest name of a room */
export const NAME = 40;
/** Smallest opening, in metres */
const MIN_OPENING = 0.3;

const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

function openingPart(v: Home, m: Wall, h: Opening): Part {
  const [x0, z0, x1, z1] = openingRect(m, h);
  const alongX = axisOf(m) === 'x';
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const sides: Point[] = alongX ? [[x, z1 + 0.05], [x, z0 - 0.05]] : [[x1 + 0.05, z], [x0 - 0.05, z]];
  const rooms = sides.flatMap((p) => zoneAt(p, v)?.id ?? []);
  return {
    id: h.id, name: h.name ?? h.id, type: h.type, part: 'opening', moves: h.type === 'window' ? 'wall' : 'along',
    rooms, room: rooms.find((id) => v.rooms.some((r) => r.id === id)) ?? v.rooms[0].id,
    center: [mm(x), mm(z)], size: [mm(h.to - h.from), mm(alongX ? z1 - z0 : x1 - x0), mm(h.lintel - h.sill)], turn: alongX ? 0 : 90, y: h.sill,
  };
}

function fixturePart(v: Home, q: Fixture): Part {
  const [x0, z0, x1, z1] = q.rect;
  const [y0, y1] = fixedHeights(q);
  const across = q.front === 'E' || q.front === 'W';
  return {
    id: q.id, name: capital(fixtureName(v.fixtures, q.id)), type: q.type, part: 'fixture', moves: isStill(q) ? 'still' : ON_WALL.has(q.type) ? 'along' : 'floor',
    rooms: [q.room], room: q.room, center: [mm((x0 + x1) / 2), mm((z0 + z1) / 2)],
    size: across ? [mm(z1 - z0), mm(x1 - x0), mm(y1 - y0)] : [mm(x1 - x0), mm(z1 - z0), mm(y1 - y0)], turn: SIDES.indexOf(q.front) * 90, y: y0,
    ...(q.led && { led: true }),
    ...(isRadiator(q) && { design: radiatorDesign(q), color: (q.color as string | undefined) ?? RADIATOR_WHITE }),
  };
}

/** One point of a fixed light. The light of a fixture goes with it. */
function lightParts(l: FixedLight): Part[] {
  if (l.fixture) return [];
  const size: Furniture['size'] = l.strip ? [0.7, 0.02, 0.02] : [0.09, 0.09, 0.02];
  return l.points.map((p, i) => {
    const key = l.keys?.[i] ?? i;
    return { id: `${l.id}#${key}`, name: l.points.length > 1 ? `${l.name} ${i + 1}` : l.name, type: l.strip ? 'strip' : 'spotlight', part: 'light', moves: 'ceiling', rooms: [l.room], room: l.room, center: p, size, turn: 0, y: mm(l.elevation - size[2]) };
  });
}

/** Everything in the plan that can be moved or taken away */
export const partsOf = (v: Home): Part[] => [
  ...v.walls.flatMap((m) => (m.openings ?? []).map((h) => openingPart(v, m, h))),
  ...v.fixtures.filter((q) => !isStairs(q)).map((q) => fixturePart(v, q)),
  ...v.lights.flatMap(lightParts),
];

/** What has to be written in the plan for a part to be like that */
export function changeOf(m: Part): PlanChanges {
  if (m.part === 'light') return pointChange(m.id, m.center);
  const [x0, z0, x1, z1] = envelope(outlines(m)[0]).map(mm);
  if (m.part === 'fixture') {
    const look: RadiatorLook = isRadiator(m) ? { design: m.design as RadiatorLook['design'], color: m.color, height: mm(m.y! + m.size[2]) } : {};
    return { fixtures: { [m.id]: { rect: [x0, z0, x1, z1], front: SIDES[turning(m.turn) / 90], room: m.room, ...look } } };
  }
  const [from, to] = m.turn ? [z0, z1] : [x0, x1];
  return { openings: { [m.id]: { from, to, sill: m.y!, lintel: mm(m.y! + m.size[2]) } } };
}

/** Whether it can be the name of a piece of the catalogue, even if it is not in this one */
export const isSource = (x: unknown): x is string => typeof x === 'string' && /^[\w.-]{1,80}(\/[\w-]{1,40})?$/.test(x);
/** Whether a part belongs to the building work. The units of kitchens and bathrooms are placed when decorating. */
export const isWork = (m: Part) => m.part !== 'fixture' || isRadiator(m) || m.moves === 'still';
/** Whether a part can be taken away in a design: everything that is built in, however it got there, and the light points */
export const canRemove = (m: Part) => m.part !== 'opening';
/** The point of a fixed light of the home that an id stands for, `light#point`, where the home has it */
export function spotlightAt(v: Home, id: string): { light: string; key: string; room: string; center: Point } | undefined {
  const [light, key] = [id.slice(0, id.lastIndexOf('#')), id.slice(id.lastIndexOf('#') + 1)];
  const l = v.lights.find((x) => x.id === light && !x.fixture);
  const center = l?.points.find((_, i) => String(l.keys?.[i] ?? i) === key);
  return l && center && { light, key, room: l.room, center };
}

/** A point of a fixed light in another place, or taken away */
export function pointChange(id: string, to: Point | null): PlanChanges {
  const [light, key] = [id.slice(0, id.lastIndexOf('#')), id.slice(id.lastIndexOf('#') + 1)];
  return { lights: { [light]: { [key]: to } } };
}

const wallOf = (v: Home, id: string) => {
  const wall = v.walls.find((m) => m.openings?.some((h) => h.id === id))!;
  return { wall, h: wall.openings!.find((h) => h.id === id)! };
};
const ends = (m: Wall): [number, number] => (axisOf(m) === 'x' ? [m.rect[0], m.rect[2]] : [m.rect[1], m.rect[3]]);

/** Further along the same wall, if there is wall behind it and it stays in its room. This way it does not jump to another one while it is near its own. */
function slidOnWall(v: Home, m: Part, to: Point): Part | null {
  const i = m.turn % 180 ? 1 : 0;
  if (Math.abs(to[1 - i] - m.center[1 - i]) > 0.3) return null;
  const center: Point = [...m.center];
  center[i] = mm(to[i]);
  const slid = { ...m, center };
  const zone = v.rooms.find((e) => e.id === m.room);
  const [x0, z0, x1, z1] = envelope(outlines(slid)[0]);
  const back = [[(x0 + x1) / 2, z0 - 0.05], [x0 - 0.05, (z0 + z1) / 2], [(x0 + x1) / 2, z1 + 0.05], [x1 + 0.05, (z0 + z1) / 2]][turning(m.turn) / 90];
  const backed = v.walls.some((q) => !q.arc && inWall(back as Point, q));
  return zone && backed && outlines(slid).every((c) => fitsIn(c, zone.polygon)) ? slid : null;
}

/** The nearest place to `a` a part can take: an opening stays in its wall, and what hangs, on one */
function settled(v: Home, m: Part, a: Part): Part {
  if (isRadiator(m)) m = { ...m, size: [mm(a.size[0]), m.size[1], mm(a.size[2])] };
  if (m.part === 'opening') {
    const { wall } = wallOf(v, m.id);
    const [start, end] = ends(wall);
    const width = mm(Math.min(Math.max(a.size[0], MIN_OPENING), end - start));
    const height = mm(Math.min(Math.max(a.size[2], MIN_OPENING), v.clearHeight));
    const u = mm(Math.min(Math.max(a.center[m.turn ? 1 : 0], start + width / 2), end - width / 2));
    const y = m.moves === 'wall' ? mm(Math.min(Math.max(a.y!, 0), v.clearHeight - height)) : m.y!;
    return { ...m, size: [width, m.size[1], height], center: m.turn ? [m.center[0], u] : [u, m.center[1]], y };
  }
  if (m.moves === 'along') {
    const slid = slidOnWall(v, m, a.center);
    if (slid) return slid;
    const q = onNearbyWall(m, a.center, v, Infinity);
    if (!q) return m;
    // Flush with the wall, with no gap
    const back = turning(q.turn) * (Math.PI / 180);
    const center: Point = [mm(q.center[0] - Math.sin(back) * 0.002), mm(q.center[1] - Math.cos(back) * 0.002)];
    return { ...m, center, turn: q.turn, room: q.room, rooms: [q.room] };
  }
  if (m.part === 'light') return { ...m, center: a.center };
  const room = zoneAt(a.center, v)?.id ?? a.room;
  return { ...m, center: a.center, turn: turning(Math.round(a.turn / 90) * 90), room, rooms: [room] };
}

/** Whether something against the wall is in front of an opening */
function inFront(rect: Rect, [y0, y1]: [number, number], wall: Wall, h: Opening): boolean {
  if (Math.min(y1, h.lintel) - Math.max(y0, h.sill) < 0.01) return false;
  const [x0, z0, x1, z1] = openingRect(wall, h);
  const near = 0.06;
  return doOverlap(rect, axisOf(wall) === 'x' ? [x0, z0 - near, x1, z1 + near] : [x0 - near, z0, x1 + near, z1]);
}
/** What is fixed to the wall in front of an opening */
const coveredBy = (v: Home, all: Furniture[], wall: Wall, h: Opening) => [
  ...v.fixtures.filter((q) => !q.onCeiling && !OF_BUILDING.has(q.type) && inFront(q.rect, fixedHeights(q), wall, h)).map((q) => q.id),
  ...all.filter((q) => driving({ ...q, locked: false }) === 'wall' && inFront(envelope(outlines(q).flat()), heights(q), wall, h)).map((q) => q.id),
];

/** Reasons why a part cannot be where `v` has it */
function reasons(v: Home, m: Part, all: Furniture[], name: (id: string) => string): string[] {
  const bumps = (id: string) => t('it bumps into: {0}', name(id));
  if (m.part === 'fixture') {
    const covers = v.walls.flatMap((wall) => (wall.openings ?? []).filter((h) => inFront(envelope(outlines(m)[0]), heights(m), wall, h)).map((h) => bumps(h.id)));
    return [...problems(m, all, { ...v, fixtures: v.fixtures.filter((q) => q.id !== m.id) }, name), ...covers];
  }
  if (m.part === 'light') {
    const own = [...v.rooms, ...v.terraces].some((e) => (e.id === m.room || ('lightsWith' in e && e.lightsWith === m.room)) && inside(m.center, e.polygon));
    return own ? [] : [t('it sticks out of the room')];
  }
  const { wall, h } = wallOf(v, m.id);
  const r = wall.openings!.filter((o) => o !== h && o.from < h.to + 0.02 && o.to > h.from - 0.02).map((o) => bumps(o.id));
  // Another wall that ends against this one
  const [x0, z0, x1, z1] = openingRect(wall, h);
  const faces: Rect[] = axisOf(wall) === 'x' ? [[x0, z0 - 0.02, x1, z0], [x0, z1, x1, z1 + 0.02]] : [[x0 - 0.02, z0, x0, z1], [x1, z0, x1 + 0.02, z1]];
  if (v.walls.some((q) => q !== wall && faces.some((f) => wallRects(q).some((r) => doOverlap(f, r))))) r.push(t('there is another wall there'));
  if (h.lintel > Math.min(...fromRect([x0, z0, x1, z1]).map((p) => roofAt(v, p))) + 0.001) r.push(t('it is too tall'));
  // Where its leaves go: into the wall, along it or over the floor
  const slide = slideOf(wall, h);
  if (slide) {
    const alongX = axisOf(wall) === 'x';
    const [a, b] = alongX ? [slide[0], slide[2]] : [slide[1], slide[3]];
    const [t0, t1] = alongX ? [wall.rect[1], wall.rect[3]] : [wall.rect[0], wall.rect[2]];
    const middle = (t0 + t1) / 2;
    // The wall can go on in another one, in line with it
    const inLine = (u: number) => v.walls.some((q) => inWall(alongX ? [u, middle] : [middle, u], q));
    if (Array.from({ length: 21 }, (_, i) => a + 0.005 + ((b - a - 0.01) * i) / 20).some((u) => !inLine(u))) r.push(t('there is not enough wall for it to slide'));
    const band: Rect = alongX ? [a, t0, b, t1] : [t0, a, t1, b];
    r.push(...v.walls.flatMap((q) => (q.openings ?? []).filter((o) => o !== h && doOverlap(band, openingRect(q, o)))).map((o) => bumps(o.id)));
    r.push(...v.fixtures.filter((q) => !q.onCeiling && !OF_BUILDING.has(q.type) && fixedHeights(q)[0] < h.lintel && doOverlap(slide, q.rect)).map((q) => bumps(q.id)));
  }
  for (const { axis, radius, sweeps } of sweepsOf(wall, h)) r.push(...v.fixtures.filter((q) => !q.onCeiling && !OF_BUILDING.has(q.type) && fixedHeights(q)[0] < h.lintel && stepsOnLeaf({ axis, radius: radius - 0.03, sweeps }, q.rect)).map((q) => bumps(q.id)));
  if (h.type === 'door' && openLeaves(wall, h).some((leaf) => v.walls.some((q) => q !== wall && wallRects(q).some((r) => doOverlap(leaf, r))))) r.push(t('there is another wall there'));
  return [...r, ...coveredBy(v, all, wall, h).map(bumps)];
}

/** The blinds and curtains of a window follow it, in place and in size */
function withBlinds(v: Home, m: Part, a: Part, all: Furniture[]): Furniture[] {
  if (m.part !== 'opening') return [];
  const { wall, h } = wallOf(v, m.id);
  const i = m.turn ? 1 : 0;
  const k = a.size[0] / m.size[0];
  const rect = openingRect(wall, h);
  return all.filter((q) => (q.type === 'blind' || q.type === 'curtain') && covers(rect, q) > 0.02).map((q) => {
    const center: Point = [...q.center];
    center[i] = mm(a.center[i] + (q.center[i] - m.center[i]) * k);
    if (q.type === 'curtain') {
      // Its top follows the lintel, and its bottom the sill unless it reaches the floor
      const top = q.y! + q.size[2] + a.y! + a.size[2] - m.y! - m.size[2];
      const y = q.y! < 0.1 ? q.y! : Math.max(0, q.y! + a.y! - m.y!);
      return { ...q, center, size: [mm(q.size[0] * k), q.size[1], mm(top - y)], y: mm(y) };
    }
    return { ...q, center, size: [mm(q.size[0] * k), q.size[1], q.size[2]], y: mm(q.y! + a.y! + a.size[2] - m.y! - m.size[2]), end: mm((q.end as number) + a.y! - m.y!) };
  });
}

/** Tries a part of the plan in another place or, an opening, with another `type`. What it carries, or its blinds, go with it. */
export function tryPart(m: Part, wanted: Furniture, all: Furniture[], v: Home, name: (id: string) => string = (id) => id, type?: OpeningChange): Trial {
  const a = settled(v, m, wanted as Part);
  const next = withFixed(v, { fixtures: asWork(type ? joinPlans(changeOf(a), { openings: { [m.id]: type } }) : changeOf(a)) });
  const load = m.part === 'fixture' ? withLoad(m, all).filter((q) => q.id !== m.id) : [];
  const movedOnes = [...(load.length ? carry(m, a, [...load, m]) : [a]), ...withBlinds(v, m, a, all)];
  const after = all.map((q) => movedOnes.find((n) => n.id === q.id) ?? q);
  // What was already wrong does not keep it from moving, except being out of the room
  const already = new Set(reasons(v, m, all, name));
  const wrong = reasons(next, a, after, name).filter((p) => !already.has(p) || p === t('it sticks out of the room'));
  wrong.push(...heldOnes(movedOnes.filter((q) => load.some((o) => o.id === q.id)), all, m.id, name));
  // Furniture that no longer fits, such as what is in the way of a door
  if (m.part !== 'light') after.forEach((q, i) => {
    if (q.type === 'blind') return;
    const now = problems(q, after, next, name);
    if (!now.length) return;
    const before = problems(all[i], all, v, name);
    if (now.some((p) => !before.includes(p))) wrong.push(t('it bumps into: {0}', name(q.id)));
  });
  return { movedOnes, problems: [...new Set(wrong)] };
}

/** A fixture taken away, and the plan with it back where it was or, if it no longer fits there, where the home has it. `own`: the furniture the home came with, whose collisions are nobody's fault. */
export const removal = (id: string): PlanChanges => ({ fixtures: { [id]: { removed: true } } });
export function broughtBack(v: Home, id: string, plan: PlanChanges | undefined, all: Furniture[], own: Furniture[], name: (id: string) => string = (x) => x): { plan: PlanChanges; problems: string[] } {
  const { [id]: gone, ...others } = plan?.fixtures ?? {};
  const { removed: _, ...place } = gone ?? {};
  const back = (at?: FixturePlace) => {
    const next: PlanChanges = { ...plan, fixtures: at ? { ...others, [id]: at } : others };
    const home = withFixed(v, { fixtures: asWork(next) });
    const m = partsOf(home).find((q) => q.id === id);
    const first = partsOf(v).find((q) => q.id === id);
    if (!m || !first || m.moves === 'still') return { plan: next, problems: [] };
    const known = reasons(v, first, own, name);
    return { plan: next, problems: [...new Set(reasons(home, m, all, name))].filter((p) => !known.includes(p)) };
  };
  const there = Object.keys(place).length ? back(place) : null;
  return there && !there.problems.length ? there : back();
}

/** The opening a part stands for, as it is now */
export const openingOf = (v: Home, id: string): Opening => wallOf(v, id).h;

/** A window with another type in the same place, or going down to the floor. `plan` is what has to be written, apart from what moves. */
export function tryType(m: Part, k: WindowType, all: Furniture[], v: Home, name?: (id: string) => string): Trial & { plan: PlanChanges } {
  const { sill, ...type } = typeChange(k, openingOf(v, m.id));
  const y = sill ?? m.y!;
  const r = tryPart(m, { ...m, y, size: [m.size[0], m.size[1], mm(m.y! + m.size[2] - y)] }, all, v, name, type);
  return { ...r, plan: { openings: { [m.id]: type } } };
}

/** A door that opens in another way or looks different, in the same place */
export const tryDoor = (m: Part, change: OpeningChange, all: Furniture[], v: Home, name?: (id: string) => string): Trial => tryPart(m, m, all, v, name, change);

/** Between which heights the bottom of a window can be */
export const sillMargin = (m: Part, v: Home): [number, number] => (m.moves === 'wall' ? [0, Math.max(0, mm(v.clearHeight - m.size[2]))] : [m.y ?? 0, m.y ?? 0]);
/** Between which measurements an opening or a radiator can change: width and height */
export function partLimits(m: Part, v: Home): [[number, number], [number, number]] | null {
  if (isRadiator(m)) {
    const [width, height] = radiatorLimits(m);
    return [width, [height[0], Math.min(height[1], mm(v.clearHeight - m.y! - 0.05))]];
  }
  if (m.part !== 'opening') return null;
  const [start, end] = ends(wallOf(v, m.id).wall);
  return [[MIN_OPENING, Math.min(5, end - start)], [m.type === 'window' ? MIN_OPENING : 1.8, mm(v.clearHeight - m.y!)]];
}

/** Which movable part is at a point of the plan inside a wall, for what is tapped through it */
export const openingAt = (v: Home, [x, z]: Point, slack = 0.03): string | null =>
  v.walls.flatMap((m) => (m.openings ?? []).filter((h) => {
    const [x0, z0, x1, z1] = openingRect(m, h);
    return inside([x, z], [[x0 - slack, z0 - slack], [x1 + slack, z0 - slack], [x1 + slack, z1 + slack], [x0 - slack, z1 + slack]]);
  }))[0]?.id ?? null;

/** Drops from a saved design the parts that no longer exist or no longer fit in the plan */
export function cleanPlan(x: unknown, v: Home): PlanChanges | undefined {
  const { openings, fixtures, lights, leds, railings, points, rooms } = (x ?? {}) as PlanChanges;
  const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  const r: Required<PlanChanges> = { openings: {}, fixtures: {}, lights: {}, leds: {}, railings: {}, points: {}, rooms: {} };
  /** Where a fixture is, if it is a place for it */
  const cleanPlace = (c: FixturePlace, m: Part): FixturePlace | undefined => {
    if (!Array.isArray(c.rect) || c.rect.length !== 4 || !c.rect.every(isNumber) || !SIDES.includes(c.front!)) return undefined;
    const [x0, z0, x1, z1] = c.rect;
    const [w, d] = c.front === 'E' || c.front === 'W' ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
    const zone = [...v.rooms, ...v.terraces].find((e) => e.id === c.room && !e.shared);
    const look = isRadiator(m) ? cleanRadiator(m, c) : {};
    if (look.height !== undefined) {
      const [[w0, w1], [h0, h1]] = partLimits(m, v)!;
      const [now, tall] = [m.size[0], look.height - m.y!];
      // Beyond the limits only as the home has it
      if (w < Math.min(w0, now) - 0.001 || w > Math.max(w1, now) + 0.001 || tall < Math.min(h0, m.size[2]) - 0.001 || tall > Math.max(h1, m.size[2]) + 0.001) return undefined;
    }
    if (!zone || (look.height === undefined && Math.abs(w - m.size[0]) > 0.01) || Math.abs(d - m.size[1]) > 0.01 || !inside([(x0 + x1) / 2, (z0 + z1) / 2], zone.polygon)) return undefined;
    return { rect: [x0, z0, x1, z1], front: c.front, room: c.room, ...look };
  };
  for (const m of partsOf(v)) {
    if (m.part === 'opening') {
      const c = openings?.[m.id];
      if (!c || ![c.from, c.to, c.sill, c.lintel].every(isNumber)) continue;
      const { from, to, sill, lintel } = c as Record<'from' | 'to' | 'sill' | 'lintel', number>;
      const [start, end] = ends(wallOf(v, m.id).wall);
      if (from < start - 0.001 || to > end + 0.001 || to - from < MIN_OPENING - 0.001 || lintel > v.clearHeight + 0.001 || lintel - sill < MIN_OPENING - 0.001 || (m.moves === 'wall' ? sill < 0 : sill !== m.y)) continue;
      r.openings[m.id] = { from, to, sill, lintel, ...((m.type === 'window' || m.type === 'balcony-door') && cleanType(c)), ...((m.type === 'door' || m.type === 'entrance') && cleanDoor(c, m as Pick<Opening, 'type'>)) };
    } else if (m.part === 'light') {
      const [light, key] = [m.id.slice(0, m.id.lastIndexOf('#')), m.id.slice(m.id.lastIndexOf('#') + 1)];
      const p = lights?.[light]?.[key];
      if (p === undefined || (p !== null && !(Array.isArray(p) && p.length === 2 && p.every(isNumber)))) continue;
      const center = p && ([p[0], p[1]] as Point);
      if (center && reasons(v, { ...m, center }, [], (id) => id).length) continue;
      r.lights[light] = { ...r.lights[light], [key]: center };
    } else {
      const c = fixtures?.[m.id];
      const place = c && m.moves !== 'still' && cleanPlace(c, m);
      if (place || c?.removed === true) r.fixtures[m.id] = { ...place, ...(c!.removed === true && { removed: true }) };
    }
  }
  for (const q of v.fixtures) if (ledForFixture(q)) {
    // When it was a light of the home, it could be taken away point by point
    const strips = v.strips?.filter((s) => s.fixture === q.id) ?? [];
    const gone = strips.length > 0 && strips.every((s) => lights?.[s.light]?.[s.key] === null);
    if (typeof leds?.[q.id] === 'boolean') r.leds[q.id] = leds[q.id];
    else if (gone) r.leds[q.id] = false;
  }
  for (const { id } of withRailing(v)) {
    const look = cleanRailing(railings?.[id]);
    if (look) r.railings[id] = look;
  }
  const zones = [...v.rooms, ...v.terraces].filter((z) => !z.shared);
  for (const [id, p] of Object.entries(points ?? {}).slice(0, 500)) {
    if (!p || !/^[\w.#-]{1,80}$/.test(id)) continue;
    if (p.removed === true) {
      r.points[id] = { removed: true };
      continue;
    }
    const zone = zones.find((z) => z.id === p.room);
    if (!zone || !Array.isArray(p.center) || p.center.length !== 2 || !p.center.every(isNumber) || !isNumber(p.turn)) continue;
    const size = Array.isArray(p.size) && p.size.length === 3 && p.size.every((n) => isNumber(n) && n > 0 && n < 10) && p.size;
    r.points[id] = {
      ...(isSource(p.from) && { from: p.from }), room: zone.id, center: [p.center[0], p.center[1]], turn: turning(p.turn),
      ...(isNumber(p.y) && p.y >= 0 && p.y < v.clearHeight && { y: p.y }), ...(size && { size: [size[0], size[1], size[2]] }),
    };
  }
  for (const z of zones) {
    const name = rooms?.[z.id]?.name;
    if (typeof name === 'string' && name.trim() && name.trim() !== z.name) r.rooms[z.id] = { name: name.trim().slice(0, NAME) };
  }
  // Two openings that overlap would leave a wall with no sense
  for (const m of v.walls) {
    const list = (m.openings ?? []).map((h) => ({ ...h, ...r.openings[h.id] })).sort((a, b) => a.from - b.from);
    if (list.some((h, i) => i && h.from < list[i - 1].to - 0.001)) for (const h of list) delete r.openings[h.id];
  }
  const plan: PlanChanges = Object.fromEntries(Object.entries(r).filter(([, all]) => Object.keys(all).length));
  return Object.keys(plan).length ? plan : undefined;
}
