import { isDraft, isPlan, nowPlan, wholeFiles } from '../server/floors.mjs';
import { joinPlans } from './fixture-changes';
import { withWalls } from './walls';
import { cleanPlan, isWork, partsOf } from './parts';
import { combinable } from './proposals';
import type { Space } from './spaces';
import type { FixedLight, Home, OpeningChange, OpeningPlace, PlanChanges, Point } from './types';
import type { Stamp } from './storage';
import { carry, clashes, builtIn, currentId, type HouseVariant, inOrder, spaceOf, savedUnder, type Variant, WHOLE } from './variant';
import { agreeing, isWhole, joinVariant, type Parts, partsIn, wholeOnes } from './whole';

export { isPlan, nowPlan };

/** The building work of a whole house */
export interface Works {
  /** Designs of the home that change several floors, such as other stairs */
  designs?: string[];
  /** What is changed on each floor */
  floors?: Record<string, PlanChanges>;
}
/**
 * A plan is the building work: where inner walls, doors, windows, radiators, sockets and light points are, what the rooms are called, and which stairs there are. What it looks like inside
 * is a layout, and each layout belongs to a plan. Both cover all the floors of the house, and its garages. The web handles a layout with its
 * plan already in it, in `plan` and `proposals`; when saved, each one goes in its own file.
 */
export interface Plan extends Works {
  kind: 'plan';
  id: string;
  name: string;
  /** `whole` in a house with several floors. Those of a home with one do not have it, and keep their work in `plan`. */
  space?: string;
  plan?: PlanChanges;
  /** Only whoever does building work sees it. Written by the server, as the next one. */
  draft?: boolean;
  /** The one that opens on entering the home. With none, today's. */
  main?: boolean;
  /** Neither its building work nor its name changes, and it is not deleted. Its layouts can still be. */
  locked?: boolean;
}
/** A plan as the web knows it */
export interface KnownPlan {
  id: string;
  name: string;
  works: Works;
  /** It has a file. Without it, it comes from the designs saved before there were plans, or it is the home as it is. */
  filed: boolean;
  draft?: boolean;
  main?: boolean;
  locked?: boolean;
}
/** The file of a plan */
export const planFile = ({ id, name, works }: Pick<KnownPlan, 'id' | 'name' | 'works'>, all: Space[]): Plan => {
  const { designs, floors } = works;
  const [e] = all;
  const own = floors?.[e.id];
  return savedUnder(e) === WHOLE ? { kind: 'plan', id, name, space: WHOLE, ...(designs?.length && { designs }), floors: floors ?? {} }
    : { kind: 'plan', id, name, ...(e.id !== 'home' && { space: e.id }), ...(own && { plan: own }) };
};

const GEOMETRY = ['from', 'to', 'sill', 'lintel'] as const;
const PLACE = ['rect', 'front', 'room', 'height'] as const;
const pick = <T extends object, K extends keyof T>(x: T, keys: readonly K[]) => Object.fromEntries(keys.filter((k) => x[k] !== undefined).map((k) => [k, x[k]])) as Pick<T, K>;
const near = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => near(x, b[i])) : typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.0015 : a === b);
const full = (p: PlanChanges): PlanChanges | undefined => {
  const kept = Object.entries(p).filter(([, x]) => Object.keys(x ?? {}).length);
  return kept.length ? Object.fromEntries(kept) : undefined;
};

/** What a design changes in the plan, split into the building work and the looks: another kind of window in the same opening, the kitchen, the colour of a radiator */
export function split(plan: PlanChanges | undefined, v: Home): { works?: PlanChanges; looks?: PlanChanges } {
  const names = new Map([...v.rooms, ...v.terraces].map((z) => [z.id, z.name]));
  const rooms = Object.fromEntries(Object.entries(plan?.rooms ?? {}).filter(([id, x]) => x.at || (x.name && x.name !== names.get(id))));
  const works: Required<PlanChanges> = { walls: { ...plan?.walls }, limits: { ...plan?.limits }, openings: {}, fixtures: {}, lights: {}, leds: {}, railings: {}, points: { ...plan?.points }, rooms };
  const looks: Required<PlanChanges> = { walls: {}, limits: {}, openings: {}, fixtures: {}, lights: {}, leds: { ...plan?.leds }, railings: { ...plan?.railings }, points: {}, rooms: {} };
  v = withWalls(v, plan);
  const openings = new Map(v.walls.flatMap((m) => (m.openings ?? []).map((h) => [h.id, h] as const)));
  for (const [id, c] of Object.entries(plan?.openings ?? {})) {
    if (!c) continue;
    if (c.removed) {
      works.openings[id] = { removed: true };
      continue;
    }
    const h = openings.get(id);
    const { from, to, sill, lintel, wall, type: kind, name, ...type } = c;
    const where: OpeningPlace = pick(c, GEOMETRY);
    if (wall) works.openings[id] = { ...where, wall, type: kind, name };
    else if (!h || GEOMETRY.some((k) => c[k] !== undefined && !near(c[k], h[k]))) works.openings[id] = where;
    if (Object.keys(type).length) looks.openings[id] = { ...(h ? pick(h as OpeningChange, GEOMETRY) : where), ...type };
  }
  const building = new Map(partsOf(v).filter((m) => m.part === 'fixture' && isWork(m)).map((m) => [m.id, m]));
  for (const [id, c] of Object.entries(plan?.fixtures ?? {})) {
    if (!c) continue;
    const m = building.get(id);
    const q = v.fixtures.find((x) => x.id === id);
    // Kitchen and bathroom units are placed when decorating
    if (!m || !q) {
      looks.fixtures[id] = c;
      continue;
    }
    // One that has been taken away has no looks
    if (c.removed) {
      works.fixtures[id] = pick(c, [...PLACE, 'removed']);
      continue;
    }
    const tall = m.y! + m.size[2];
    if (!near(c.rect, q.rect) || c.front !== q.front || c.room !== q.room || (c.height !== undefined && !near(c.height, tall))) works.fixtures[id] = pick(c, PLACE);
    if ((c.design && c.design !== m.design) || (c.color && c.color !== m.color)) looks.fixtures[id] = { ...c, rect: q.rect, front: q.front, room: q.room, ...(c.height !== undefined && { height: tall }) };
  }
  for (const [id, points] of Object.entries(plan?.lights ?? {})) {
    const l: FixedLight | undefined = v.lights.find((x) => x.id === id);
    const was = (key: string): Point | undefined => l?.points.find((_, i) => String(l.keys?.[i] ?? i) === key);
    const moved = Object.entries(points ?? {}).filter(([key, p]) => !near(p, was(key)));
    if (moved.length) works.lights[id] = Object.fromEntries(moved);
  }
  return { works: full(works), looks: full(looks) };
}

/** The changes of a layout on top of those of its plan */
export const together = (looks?: PlanChanges, works?: PlanChanges): PlanChanges | undefined => full(joinPlans(looks, works));

const inSpace = (w?: Works): Works => ({ designs: [...(w?.designs ?? [])].sort(), floors: w?.floors ?? {} });
export const sameWorks = (a?: Works, b?: Works) => JSON.stringify(inOrder(inSpace(a))) === JSON.stringify(inOrder(inSpace(b)));

const worksIn = (designs: string[], floors: (readonly [string, PlanChanges | undefined])[]): Works => {
  const some = floors.filter(([, w]) => w);
  return { ...(designs.length && { designs }), ...(some.length && { floors: Object.fromEntries(some) as Record<string, PlanChanges> }) };
};
/** The building work of a design */
export const worksOf = (parts: Parts, all: Space[]): Works => worksIn(wholeOnes(all[0], parts.get(all[0].id)!), all.map((e) => [e.id, split(parts.get(e.id)!.plan, e.data).works]));

/** The part of a floor, with other building work */
export const withWorks = (v: Variant, works: Works, e: Space): Variant => {
  const { plan, ...rest } = v;
  const both = together(split(plan, e.data).looks, works.floors?.[e.id]);
  const designs = works.designs ?? [];
  const proposals = JSON.stringify(wholeOnes(e, v)) === JSON.stringify([...designs].sort()) ? v.proposals
    : combinable([...designs, ...v.proposals.filter((id) => !isWhole(e, id))], e.data, e.layout, e.proposals);
  return { ...rest, proposals, ...(both && { plan: both }) };
};

/** A layout as it is saved: its building work is in the file of its plan */
export function layoutFile(parts: Parts, all: Space[], { id, name, of, adjust }: Pick<Variant, 'id' | 'name' | 'of' | 'adjust'>): Variant | HouseVariant {
  const own = all.map((e): [string, Variant] => {
    const { plan, locked: _, adjust: _a, base: _b, of: _o, ...v } = structuredClone(parts.get(e.id)!);
    const { looks } = split(plan, e.data);
    return [e.id, { ...v, proposals: v.proposals.filter((x) => !isWhole(e, x)), ...(looks && { plan: looks }) }];
  });
  const more = { ...(of && { of }), ...(adjust && { adjust }) };
  return savedUnder(all[0]) === WHOLE ? joinVariant(id, name, own, more) : { ...own[0][1], id, name, ...(all[0].id !== 'home' && { space: all[0].id }), ...more };
}

/** What today's design and its plan are called */
const nowName = (e: Space) => (e.house ?? e).current;

/**
 * The plans of a house and its layouts, from the files. Designs saved before there were plans carry their building work inside: those
 * with the same as a plan go in it, and the others make one of their own, called like them. Those saved floor by floor become of the whole
 * house. Nothing is written for any of that. `all` are its floors and garages.
 */
export function readPlans(files: unknown[], all: Space[]): { plans: KnownPlan[]; layouts: Parts[] } {
  const [e] = all;
  const unit = savedUnder(e);
  const now = nowPlan(unit);
  const today: KnownPlan = { id: now, name: nowName(e), works: {}, filed: false };
  const read = (wholeFiles(files, all) as unknown[]).filter((x) => spaceOf(x) === unit);
  const written = new Set(files.map((x) => (x as Partial<Plan> | null)?.id));
  const plans = (read as Plan[]).filter((x) => isPlan(x) && typeof x.id === 'string' && typeof x.name === 'string').map((x): KnownPlan => {
    carry((x as { pieces?: unknown }).pieces);
    const on = (f: Space) => (unit === WHOLE ? x.floors?.[f.id] : x.plan);
    const designs = Array.isArray(x.designs) ? agreeing(all, x.designs.filter((id) => isWhole(e, id))) : [];
    return { id: x.id, name: x.id === now ? today.name : x.name.slice(0, 40), works: worksIn(designs, all.map((f) => [f.id, split(cleanPlan(on(f), f.data), f.data).works])), filed: written.has(x.id), ...(isDraft(x) && { draft: true }), ...(x.main === true && { main: true }), ...(x.locked === true && { locked: true }) };
  });
  const known = new Map(plans.map((p) => [p.id, p]));
  /** Lights under the wall units that a plan took away when they were building work. Now each layout says it. */
  const unlit = new Map((read as Plan[]).filter((x) => known.has(x.id) && isPlan(x)).map((x) => [x.id, new Map(all.map((f) => [f.id, cleanPlan(all.length > 1 ? x.floors?.[f.id] : x.plan, f.data)?.leds]))]));
  /** A part as it is in its file, with the building work of its plan */
  const put = (part: Partial<Variant> = {}, f: Space, { id, works: { designs = [], floors } }: KnownPlan): Partial<Variant> => {
    const plan = together(joinPlans({ leds: unlit.get(id)?.get(f.id) }, split(part.plan, f.data).looks), floors?.[f.id]);
    return { ...part, proposals: [...designs, ...(part.proposals ?? []).filter((id) => !designs.includes(id) && !isWhole(f, id))], plan };
  };
  const layouts: Parts[] = [];
  const before: Parts[] = [];
  for (const x of read as (Variant & HouseVariant)[]) {
    if (isPlan(x)) continue;
    const p = x.of ? known.get(x.of) : undefined;
    const parts = partsIn(!p ? x : unit === WHOLE ? { ...x, floors: Object.fromEntries(all.map((f) => [f.id, put(x.floors?.[f.id], f, p)])) } : put(x, e, p), all);
    if (!parts) continue;
    layouts.push(parts);
    if (!p && x.of !== now) before.push(parts);
  }
  const idOf = (parts: Parts) => parts.get(e.id)!.id;
  const works = new Map(before.map((v) => [v, worksOf(v, all)]));
  if (!known.has(now)) plans.unshift({ ...today, works: works.get(before.find((v) => idOf(v) === currentId(unit))!) ?? {} });
  for (const v of before.sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1))) {
    const w = works.get(v)!;
    // Not in a draft, where whoever sees it now would stop seeing it
    let p = plans.find((q) => !q.draft && sameWorks(q.works, w));
    if (!p) plans.push((p = { id: `plan-${idOf(v)}`, name: v.get(e.id)!.name, works: w, filed: false }));
    for (const part of v.values()) part.of = p.id;
  }
  const versions = new Map(read.map((x) => [(x as Variant).id, (x as Stamp).version]));
  for (const v of layouts) {
    const own = versions.get(idOf(v));
    const w = plans.find((p) => p.id === v.get(e.id)!.of)?.works;
    if (own || (w && !sameWorks(w))) for (const part of v.values()) part.base = { ...(own && { own }), ...(w && !sameWorks(w) && { works: w }) };
  }
  // Today's first, and the others by name
  const order = (p: KnownPlan) => (p.id === now ? 0 : 1);
  return { plans: plans.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)), layouts };
}

/**
 * What to do with the building work of a layout, `mine`, when someone may have changed that of its plan since it was opened: nothing, take
 * what the plan says now because here nobody has touched it, or ask because both have.
 */
export const overtakenWorks = (mine?: Works, base?: Works, theirs?: Works): 'same' | 'take' | 'ask' =>
  sameWorks(theirs, base) || sameWorks(theirs, mine) ? 'same' : sameWorks(mine, base) ? 'take' : 'ask';

/** Whether a layout that goes to other building work has something that now collides, on any of its floors */
export const needsAdjusting = (before: Parts, after: Parts, all: Space[]) =>
  all.some((e) => clashes(after.get(e.id)!, [...builtIn(e), before.get(e.id)!], e.data, e.layout, e.proposals).size > 0);
