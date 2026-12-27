import { joinPlans } from './fixture-changes';
import { cleanPlan, partsOf } from './parts';
import { isRadiator } from './radiators';
import type { Space } from './spaces';
import type { FixedLight, Home, OpeningChange, PlanChanges, Point } from './types';
import type { Stamp } from './storage';
import { clashes, builtIn, currentId, inOrder, sanitize, spaceOf, type Variant } from './variant';

/**
 * A plan is the building work: where doors, windows, radiators and light points are. What it looks like inside is a layout, and each
 * layout belongs to a plan. The web handles a layout with its plan already in it, in `plan`; when saved, each one goes in its own file.
 */
export interface Plan {
  kind: 'plan';
  id: string;
  name: string;
  /** Which space it belongs to. Those of the home do not have it. */
  space?: string;
  plan?: PlanChanges;
}
/** A plan as the web knows it */
export interface KnownPlan extends Plan {
  /** It has a file. Without it, it comes from the designs saved before there were plans, or it is the home as it is. */
  filed: boolean;
}

export const isPlan = (x: unknown): x is Plan => (x as Partial<Plan> | null)?.kind === 'plan';
/** The plan of the home as it is today, which is always there */
export const nowPlan = (space: Space['id']) => `plan-${currentId(space)}`;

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
  const works: Required<PlanChanges> = { openings: {}, fixtures: {}, lights: {}, railings: {} };
  const looks: Required<PlanChanges> = { openings: {}, fixtures: {}, lights: {}, railings: { ...plan?.railings } };
  const openings = new Map(v.walls.flatMap((m) => (m.openings ?? []).map((h) => [h.id, h] as const)));
  for (const [id, c] of Object.entries(plan?.openings ?? {})) {
    const h = openings.get(id);
    const { from, to, sill, lintel, ...type } = c;
    const where = pick(c, GEOMETRY);
    if (!h || GEOMETRY.some((k) => c[k] !== undefined && !near(c[k], h[k]))) works.openings[id] = where;
    if (Object.keys(type).length) looks.openings[id] = { ...(h ? pick(h as OpeningChange, GEOMETRY) : where), ...type };
  }
  const radiators = new Map(partsOf(v).filter((m) => m.part === 'fixture' && isRadiator(m)).map((m) => [m.id, m]));
  for (const [id, c] of Object.entries(plan?.fixtures ?? {})) {
    const m = radiators.get(id);
    const q = v.fixtures.find((x) => x.id === id);
    // Kitchen and bathroom units are placed when decorating
    if (!m || !q) {
      looks.fixtures[id] = c;
      continue;
    }
    const tall = m.y! + m.size[2];
    if (!near(c.rect, q.rect) || c.front !== q.front || c.room !== q.room || (c.height !== undefined && !near(c.height, tall))) works.fixtures[id] = pick(c, PLACE);
    if ((c.design && c.design !== m.design) || (c.color && c.color !== m.color)) looks.fixtures[id] = { ...c, rect: q.rect, front: q.front, room: q.room, ...(c.height !== undefined && { height: tall }) };
  }
  for (const [id, points] of Object.entries(plan?.lights ?? {})) {
    const l: FixedLight | undefined = v.lights.find((x) => x.id === id);
    const was = (key: string): Point | undefined => l?.points.find((_, i) => String(l.keys?.[i] ?? i) === key);
    const moved = Object.entries(points).filter(([key, p]) => !near(p, was(key)));
    if (moved.length) works.lights[id] = Object.fromEntries(moved);
  }
  return { works: full(works), looks: full(looks) };
}

/** The changes of a layout on top of those of its plan */
export const together = (looks?: PlanChanges, works?: PlanChanges): PlanChanges | undefined => full(joinPlans(looks, works));

export const sameWorks = (a?: PlanChanges, b?: PlanChanges) => JSON.stringify(inOrder(a ?? {})) === JSON.stringify(inOrder(b ?? {}));

/** A design with other building work */
export const withWorks = (v: Variant, works: PlanChanges | undefined, home: Home): Variant => {
  const { plan, ...rest } = v;
  const both = together(split(plan, home).looks, works);
  return { ...rest, ...(both && { plan: both }) };
};

/** A layout as it is saved: its building work is in the file of its plan */
export const layoutFile = (v: Variant, home: Home): Variant => {
  const { plan, ...rest } = v;
  const { looks } = split(plan, home);
  return { ...rest, ...(looks && { plan: looks }) };
};

/**
 * The plans of a space and its layouts, from the files. Designs saved before there were plans carry their building work inside: those
 * with the same as a plan go in it, and the others make one of their own, called like them. Nothing is written for that.
 */
export function readPlans(files: unknown[], e: Space): { plans: KnownPlan[]; layouts: Variant[] } {
  const now = nowPlan(e.id);
  const today: KnownPlan = { kind: 'plan', id: now, name: e.current, ...(e.id !== 'home' && { space: e.id }), filed: false };
  const plans: KnownPlan[] = files.filter((x): x is Plan => isPlan(x) && spaceOf(x) === e.id && typeof x.id === 'string' && typeof x.name === 'string').map((x) => {
    const { works } = split(cleanPlan(x.plan, e.data), e.data);
    return { ...today, id: x.id, name: x.id === now ? e.current : x.name.slice(0, 40), ...(works && { plan: works }), filed: true };
  });
  const known = new Map(plans.map((p) => [p.id, p]));
  const layouts: Variant[] = [];
  const before: Variant[] = [];
  for (const x of files) {
    if (!x || typeof x !== 'object' || isPlan(x) || spaceOf(x) !== e.id) continue;
    const { of } = x as Variant;
    const p = of ? known.get(of) : undefined;
    const v = sanitize(p ? { ...(x as Variant), plan: together((x as Variant).plan, p.plan) } : x, e.data, e.layout, e.proposals);
    if (!v) continue;
    layouts.push(v);
    if (!p && of !== now) before.push(v);
  }
  const own = before.find((v) => v.id === currentId(e.id));
  const works = new Map(before.map((v) => [v, split(v.plan, e.data).works]));
  if (!known.has(now)) plans.unshift({ ...today, ...(own && works.get(own) && { plan: works.get(own) }) });
  for (const v of before.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const w = works.get(v);
    let p = plans.find((q) => sameWorks(q.plan, w));
    if (!p) plans.push((p = { ...today, id: `plan-${v.id}`, name: v.name, plan: w }));
    v.of = p.id;
  }
  const versions = new Map(files.map((x) => [(x as Partial<Variant> | null)?.id, (x as Stamp | null)?.version]));
  for (const v of layouts) {
    const own = versions.get(v.id);
    const w = plans.find((p) => p.id === v.of)?.plan;
    if (own || w) v.base = { ...(own && { own }), ...(w && { works: w }) };
  }
  // Today's first, and the others by name
  const order = (p: Plan) => (p.id === now ? 0 : 1);
  return { plans: plans.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)), layouts };
}

/**
 * What to do with the building work of a layout, `mine`, when someone may have changed that of its plan since it was opened: nothing, take
 * what the plan says now because here nobody has touched it, or ask because both have.
 */
export const overtakenWorks = (mine?: PlanChanges, base?: PlanChanges, theirs?: PlanChanges): 'same' | 'take' | 'ask' =>
  sameWorks(theirs, base) || sameWorks(theirs, mine) ? 'same' : sameWorks(mine, base) ? 'take' : 'ask';

/** Whether a layout that goes to other building work has something that now collides */
export const needsAdjusting = (before: Variant, after: Variant, e: Space) => clashes(after, [...builtIn(e), before], e.data, e.layout, e.proposals).size > 0;
