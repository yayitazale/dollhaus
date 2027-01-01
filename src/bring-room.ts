/*
 * “Bring a room”: what another layout of the same plan has in some rooms of a floor is copied to the one on show. The rest of the floor
 * stays as it was, and so does the building work, which is that of the plan.
 */
import { isPoint } from './fitting';
import { withFixed } from './fixture-changes';
import { isWork, partsOf, spotlightAt } from './parts';
import { combinable, zonesOf } from './proposals';
import type { Space } from './spaces';
import type { Fixture, Furniture, Home, PlanChanges, Point } from './types';
import { apply, everyOne, inOrder, layoutOf, PALETTES, painted, startOf, type RoomLook, type Variant } from './variant';
import { isWhole, wholeOnes } from './whole';
import { split, together, withWorks } from './works';

export interface Brought {
  goes: Variant;
  /** What was in another room and has come to one of these: there is only one of each */
  moved: string[];
}

/** The rooms and terraces of a floor that can be chosen */
export const bringable = (home: Home) => [...home.rooms, ...home.terraces].filter((z) => !z.shared).map((z) => z.id);

/**
 * Sockets, switches and fixed lamps are where the plan says, and the plan is the same: they stay. Those that a design added itself, as
 * designs from before did, are furniture like the rest.
 */
const ofPlan = (m: Furniture, ...designs: Variant[]) => isPoint(m) && !designs.some((v) => v.added?.some((n) => n.id === m.id));
/** Everything a design has on a floor, also what it has taken away or set aside, with the room of each thing */
const things = (v: Variant, e: Space): Furniture[] => {
  const furniture = Object.fromEntries(Object.entries(v.furniture).map(([id, { removed: _, waiting: _w, ...c }]) => [id, c]));
  const own = { ...v, furniture };
  return everyOne(own, layoutOf(e.layout, own, e.proposals, e.data), e.data).filter((m) => !ofPlan(m, v));
};
const shown = (v: Variant, e: Space) => apply(e.style, e.derived, e.layout, v, e.proposals, e.data).layout;
const built = (v: Variant, e: Space): Fixture[] => withFixed(e.data, shown(v, e)).fixtures;

/** What is seen of an item: not its name, nor whether it is locked or grouped */
const looks = ({ name: _, locked: _l, group: _g, cluster: _c, ...m }: Furniture & { cluster?: string }) => JSON.stringify(inOrder(m));

/** The rooms and terraces of a floor that do not look the same in two layouts, each with its outline in the second */
export function differingRooms(a: Variant, b: Variant, e: Space): { id: string; polygon: Point[] }[] {
  const [x, y] = [a, b].map((v) => {
    const { style, layout } = apply(e.style, e.derived, e.layout, v, e.proposals, e.data);
    const home = withFixed(e.data, layout);
    /** The finishes of a room, with what each material is rather than what it is called */
    const finishes = (z: string) => JSON.stringify(inOrder(style.rooms[z] ?? {}), (_, q) => (typeof q === 'string' && style.materials[q]) || q);
    const items = new Map<string, { rooms: string[]; is: string }>(layout.furniture.map((m) => [m.id, { rooms: [m.room], is: looks(m) }]));
    for (const m of partsOf(home)) items.set(m.id, { rooms: m.rooms, is: looks(m) });
    return { home, items, finishes, outside: JSON.stringify([style.joinery, style.facade]) };
  });
  const differ = new Set<string>();
  for (const id of new Set([...x.items.keys(), ...y.items.keys()])) {
    const [p, q] = [x.items.get(id), y.items.get(id)];
    if (p?.is !== q?.is) for (const z of [...(p?.rooms ?? []), ...(q?.rooms ?? [])]) differ.add(z);
  }
  // Doors, windows and the front are seen from every room
  const all = x.outside !== y.outside;
  return [...y.home.rooms, ...y.home.terraces]
    .filter((z) => !z.shared && (all || differ.has(z.id) || x.finishes(z.id) !== y.finishes(z.id)))
    .map(({ id, polygon }) => ({ id, polygon }));
}

/** Puts in `to` what `from` says of some ids, and nothing of those ids that it does not say */
function swap<T>(to: Record<string, T> | undefined, from: Record<string, T> | undefined, ids: Iterable<string>): Record<string, T> {
  const r = { ...to };
  for (const id of ids) {
    if (from?.[id] === undefined) delete r[id];
    else r[id] = structuredClone(from[id]);
  }
  return r;
}
const orNothing = <T extends object>(x: T): T | undefined => (Object.keys(x).length ? x : undefined);

/** What of an item can be said by a design, to leave it as in another one */
const SAID = ['center', 'turn', 'room', 'size', 'y', 'color', 'cover', 'legs', 'frame', 'mount', 'ceiling', 'top', 'blades', 'finish', 'end', 'doors', 'mirror', 'led', 'integrated', 'washes', 'likeWall', 'group', 'locked', 'leans', 'frameWidth', 'mountWidth', 'image'];

export function bringRooms(goes: Variant, from: Variant, zones: string[], e: Space): Brought {
  const chosen = new Set(zones.filter((z) => bringable(e.data).includes(z)));
  const works = split(goes.plan, e.data).works;
  const theirs = structuredClone(from);
  /** What says which one the design on show is */
  const { id, name, of, adjust, base, space, locked } = goes;
  const own = { id, name, ...(space && { space }), ...(of && { of }), ...(adjust && { adjust }), ...(base && { base }), ...(locked && { locked }) };
  const house = wholeOnes(e, goes);

  // All the rooms of the floor: as it is there, with the building work of here
  if (bringable(e.data).every((z) => chosen.has(z))) {
    const { id: _, name: _n, of: _o, adjust: _a, base: _b, locked: _l, space: _s, ...all } = withWorks(theirs, { designs: house, ...(works && { floors: { [e.id]: works } }) }, e);
    return { goes: { ...all, ...own }, moved: [] };
  }

  const r = structuredClone(goes);
  if (!theirs.empty) delete r.empty;

  // The designs of the home that change these rooms are those of the other one
  const touches = (pid: string, which: (z: string) => boolean) => {
    const p = e.proposals.find((x) => x.id === pid);
    return !!p && zonesOf(p, e.layout, e.data).some(which);
  };
  const brought = theirs.proposals.filter((x) => !isWhole(e, x) && touches(x, (z) => chosen.has(z)));
  const kept = goes.proposals.filter((x) => !isWhole(e, x) && touches(x, (z) => !chosen.has(z)));
  r.proposals = [...house, ...combinable([...brought, ...kept], e.data, e.layout, e.proposals)];

  // Furniture, lamps and pictures
  const idsIn = (all: Furniture[]) => new Set(all.filter((m) => chosen.has(m.room)).map((m) => m.id));
  const [mine, other] = [things(goes, e), things(theirs, e)];
  const [here, there] = [idsIn(mine), idsIn(other)];
  const touched = new Set([...here, ...there]);
  const theirShown = shown(theirs, e).furniture.filter((m) => !ofPlan(m, theirs));
  const moved = shown(goes, e).furniture.filter((m) => !chosen.has(m.room) && theirShown.some((q) => q.id === m.id && chosen.has(q.room))).map((m) => m.name);
  r.furniture = swap(r.furniture, theirs.furniture, touched);
  r.added = [...(goes.added ?? []).filter((n) => !touched.has(n.id)), ...(theirs.added ?? []).filter((n) => there.has(n.id))];
  r.lost = [...(goes.lost ?? []).filter((n) => !chosen.has(n.room) && !touched.has(n.id)), ...(theirs.lost ?? []).filter((n) => chosen.has(n.room))];

  // Of what is where the plan says, only what it looks like
  for (const m of things({ ...theirs, empty: undefined }, e).concat(everyOne(goes, layoutOf(e.layout, { ...goes, empty: undefined }, e.proposals, e.data), e.data))) {
    if (!chosen.has(m.room) || !ofPlan(m, goes, theirs)) continue;
    const { color: _, finish: _f, ...rest } = r.furniture[m.id] ?? {};
    const { color, finish } = theirs.furniture[m.id] ?? {};
    r.furniture[m.id] = { ...rest, ...(color && { color }), ...(finish && { finish }) };
  }

  // What is built in, doors and windows, and the railings of the terraces
  const homes = [goes, theirs].map((v) => withFixed(e.data, shown(v, e)));
  const parts = [...homes, e.data].flatMap((h) => partsOf(h));
  const openings = new Set(parts.filter((m) => m.part === 'opening' && m.rooms.some((z) => chosen.has(z))).map((m) => m.id));
  const fixtures = [...homes, e.data].flatMap((h) => h.fixtures).filter((q) => chosen.has(q.room));
  const fixtureIds = new Set(fixtures.map((q) => q.id));
  const looks: PlanChanges = { ...split(r.plan, e.data).looks };
  const others = split(theirs.plan, e.data).looks ?? {};
  looks.fixtures = swap(looks.fixtures, others.fixtures, fixtureIds);
  looks.openings = swap(looks.openings, others.openings, openings);
  looks.leds = swap(looks.leds, others.leds, fixtureIds);
  looks.railings = swap(looks.railings, others.railings, [...chosen, ...fixtureIds]);
  r.openings = swap(r.openings, theirs.openings, openings);

  // Lights: which one is in each point, and what it gives
  const lightRooms = new Map<string, string>([...e.data.lights.map((l) => [l.id, l.room] as const), ...fixtures.map((q) => [q.id, q.room] as const)]);
  for (const m of [goes, theirs].flatMap((v) => everyOne(v, layoutOf(e.layout, v, e.proposals, e.data), e.data))) lightRooms.set(m.id, m.room);
  const inside = (keys: Iterable<string>) => [...new Set(keys)].filter((k) => touched.has(k) || chosen.has((spotlightAt(e.data, k)?.room ?? lightRooms.get(k))!));
  r.fittings = swap(r.fittings, theirs.fittings, inside([...Object.keys(goes.fittings ?? {}), ...Object.keys(theirs.fittings ?? {})]));
  r.lights = swap(r.lights, theirs.lights, inside([...Object.keys(goes.lights ?? {}), ...Object.keys(theirs.lights ?? {})]));

  // Finishes. A room says its own style if that of the other design is not that of this one.
  const palette = PALETTES.find((p) => p.id === theirs.palette);
  for (const z of chosen) {
    const their: RoomLook = structuredClone(theirs.rooms[z] ?? {});
    const style = their.style ?? theirs.style;
    const { style: _, ...look } = their;
    // With its own style, the palette of the whole design does not reach it
    const apart = style !== r.style || (!!r.palette && r.palette !== theirs.palette);
    if (palette && palette.id !== r.palette && !their.style && !look.wall && painted(startOf(e.style, theirs)).includes(z)) look.wall = { color: palette.colors[0] };
    const q: RoomLook = { ...look, ...(apart && { style }) };
    if (Object.keys(q).length) r.rooms[z] = q;
    else delete r.rooms[z];
  }

  r.plan = together(looks, works);
  r.openings = orNothing(r.openings);
  r.fittings = orNothing(r.fittings);
  r.lights = orNothing(r.lights);
  for (const k of ['plan', 'openings', 'fittings', 'lights', 'empty'] as const) if (!r[k]) delete r[k];

  /*
   * What is left different from what is wanted is said piece by piece: what a design of the home moves in several rooms, or what an empty
   * design does not have and a full one does.
   */
  const removed = (x: string) => {
    if (r.added!.some((n) => n.id === x)) r.added = r.added!.filter((n) => n.id !== x);
    else r.furniture[x] = { ...r.furniture[x], removed: true };
  };
  const wanted = new Map([...shown(goes, e).furniture.filter((m) => !touched.has(m.id) && !ofPlan(m, goes)), ...theirShown.filter((m) => there.has(m.id))].map((m) => [m.id, m]));
  const now = new Map(shown(r, e).furniture.filter((m) => !ofPlan(m, r)).map((m) => [m.id, m]));
  for (const x of now.keys()) if (!wanted.has(x)) removed(x);
  for (const [x, m] of wanted) {
    const is = now.get(x);
    if (!is) continue;
    for (const k of SAID) if (m[k] !== undefined && JSON.stringify(m[k]) !== JSON.stringify(is[k])) r.furniture[x] = { ...r.furniture[x], [k]: structuredClone(m[k]) };
  }
  // Of what is built in, only what is placed when decorating
  const movable = new Set(parts.filter((m) => m.part === 'fixture' && !isWork(m)).map((m) => m.id));
  const wantedBuilt = new Set([...built(goes, e).filter((q) => !chosen.has(q.room)), ...built(theirs, e).filter((q) => chosen.has(q.room))].map((q) => q.id));
  for (const q of built(r, e).filter((x) => movable.has(x.id) && !wantedBuilt.has(x.id))) r.plan = { ...r.plan, fixtures: { ...r.plan?.fixtures, [q.id]: { ...r.plan?.fixtures?.[q.id], removed: true } } };

  for (const [x, c] of Object.entries(r.furniture)) if (!Object.keys(c).length) delete r.furniture[x];
  if (!r.added!.length) delete r.added;
  if (!r.lost!.length) delete r.lost;
  return { goes: r, moved };
}
