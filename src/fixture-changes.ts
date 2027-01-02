import { asMoved } from './as-pieces';
import { isStairs } from './stairs';
import { isSteps } from './levels';
import { withWalls } from './walls';
import type { Layout, Fixture, FixtureChanges, FixedLight, Home, Opening, OpeningPlace, PlanChanges, Point, RailingLook, Rect, Side, Zone } from './types';

const QUARTERS: Record<Side, number> = { S: 0, E: 1, N: 2, W: 3 };
const mm = (n: number) => Math.round(n * 1000) / 1000;
const middle = ([x0, z0, x1, z1]: Rect): Point => [(x0 + x1) / 2, (z0 + z1) / 2];

/** The light of a mirror or a hood goes with it */
function lightWith(l: FixedLight, before: Fixture, after: Fixture): FixedLight {
  const [a, b] = [middle(before.rect), middle(after.rect)];
  const quarters = (QUARTERS[after.front] - QUARTERS[before.front] + 4) % 4;
  const points = l.points.map((p): Point => {
    let [x, z] = [p[0] - a[0], p[1] - a[1]];
    for (let i = 0; i < quarters; i++) [x, z] = [z, -x];
    return [mm(b[0] + x), mm(b[1] + z)];
  });
  return { ...l, points, room: after.room };
}

/** A fixed light with some of its points in another place, or taken away */
function withPoints(l: FixedLight, moved: Record<string, Point | null>): FixedLight {
  const left = l.points.map((p, i) => ({ key: l.keys?.[i] ?? i, p })).map(({ key, p }) => ({ key, p: key in moved ? moved[key] : p })).filter((x) => x.p !== null);
  return { ...l, keys: left.map((x) => x.key), points: left.map((x) => x.p!) };
}

/** An opening with its changes. Another type of window leaves nothing of the one it had. */
function changedOpening(h: Opening, place?: OpeningPlace): Opening {
  if (!place) return h;
  const { wall: _, removed: _r, type: _t, name: _n, ...c } = place;
  const { doorHandle, ...rest } = h;
  return { ...(c.hinges ? rest : h), ...c };
}
/** The home with other openings in its walls */
const withOpenings = (v: Home, openings: Record<string, OpeningPlace>): Home => ({
  ...v,
  walls: v.walls.map((m) => (m.openings?.some((h) => openings[h.id]) ? { ...m, openings: m.openings.map((h) => changedOpening(h, openings[h.id])) } : m)),
});

/** The home with other railings around its terraces and around the rooms open to the floor below */
function withRailings(v: Home, looks: NonNullable<PlanChanges['railings']>): Home {
  const dressed = <T extends Zone>(z: T): T => (looks[z.id] ? { ...z, railing: { ...z.railing, ...looks[z.id] } } : z);
  return { ...v, rooms: v.rooms.map(dressed), terraces: v.terraces.map(dressed) };
}

/** The home with other names for its rooms and terraces */
function withNames(v: Home, names: NonNullable<PlanChanges['rooms']>): Home {
  const called = <T extends Zone>(z: T): T => (names[z.id]?.name ? { ...z, name: names[z.id].name! } : z);
  return { ...v, rooms: v.rooms.map(called), terraces: v.terraces.map(called) };
}

/** The home with what a layout changes in it: kitchen, bathrooms and wardrobes, and the windows, doors and radiators that were moved */
export function withFixed(v: Home, d: Pick<Layout, 'fixtures'> | null): Home {
  if (!d?.fixtures) return v;
  const { walls, limits, openings, rooms } = d.fixtures;
  v = withWalls(v, { walls, limits, openings, rooms });
  const { changes = {}, added = [], lights: moved, leds, railings, none } = d.fixtures;
  const before = [...(none ? v.fixtures.filter((q) => isStairs(q) || isSteps(q)) : v.fixtures), ...added];
  const fixtures = before.map((q) => (changes[q.id] ? ({ ...q, ...changes[q.id] } as Fixture) : q)).filter((q) => !q.removed && !q.waiting)
    .map((q) => (railings?.[q.id] && isStairs(q) ? { ...q, railing: { ...(q.railing as RailingLook), ...railings[q.id] } } : q));
  const dressed = leds ? fixtures.map((q) => (leds[q.id] === undefined ? q : { ...q, led: leds[q.id] })) : fixtures;
  const lights = v.lights.map((l) => {
    const [a, b] = [before, fixtures].map((list) => list.find((q) => q.id === l.fixture));
    return a && b && a !== b ? lightWith(l, a, b) : moved?.[l.id] ? withPoints(l, moved[l.id]) : l;
    // The light of a mirror or a wall unit goes away with it, and strips are under something
  }).filter((l) => l.points.length && !(none && l.strip) && (!l.fixture || fixtures.some((q) => q.id === l.fixture)));
  const walled = openings ? withOpenings(v, openings) : v;
  const railed = railings ? withRailings(walled, railings) : walled;
  return { ...(rooms ? withNames(railed, rooms) : railed), fixtures: dressed, lights };
}

const over = <T extends object>(a: Record<string, T> = {}, b: Record<string, T> = {}): Record<string, T> => ({ ...a, ...Object.fromEntries(Object.entries(b).map(([id, x]) => [id, { ...a[id], ...x }])) });
/** What one change in the plan leaves on top of another */
export const joinPlans = (a: PlanChanges = {}, b: PlanChanges = {}): PlanChanges => ({ walls: over(a.walls, b.walls), limits: over(a.limits, b.limits), openings: over(a.openings, b.openings), fixtures: over(a.fixtures, b.fixtures), lights: over(a.lights, b.lights), leds: { ...a.leds, ...b.leds }, railings: over(a.railings, b.railings), points: over(a.points, b.points), rooms: over(a.rooms, b.rooms) });
/** The same, as a layout keeps it. The `points` are furniture: `layoutOf` puts them in their place. */
export const asWork = ({ walls, limits, openings, fixtures, lights, leds, railings, rooms }: PlanChanges): FixtureChanges => ({ walls, limits, openings, changes: fixtures, lights, leds, railings, rooms });

/** A layout with the parts of the plan a design has moved, on top of what its proposals change */
export function withPlan(d: Layout, plan?: PlanChanges): Layout {
  if (!plan) return d;
  const { changes, walls, limits, openings, lights, leds, railings, rooms, ...rest } = d.fixtures ?? {};
  return asMoved({ ...d, fixtures: { ...rest, ...asWork(joinPlans({ fixtures: changes as PlanChanges['fixtures'], walls, limits, openings, lights, leds, railings, rooms }, plan)) } });
}
