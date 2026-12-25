import { DATA } from './data';
import { withFixed } from './fixture-changes';
import { inside } from './geometry';
import { isStairs, landing, stairsOf } from './stairs';
import type { Layout, DerivedLayout, Fixture, FixtureChanges, Style, DerivedStyle, Home } from './types';

/** `home`, `garage` or the name the house gives to another floor */
export type SpaceId = string;

/** Each space has its own model, finishes, furniture and variants */
export interface Space {
  id: SpaceId;
  name: string;
  /** What the web is called while in it */
  title: string;
  /** What today's state is called, unchanged */
  current: string;
  /** Day today's state is from, as 2026-12-24 */
  date?: string;
  /** It has no layout of its own yet: only the empty home can be opened */
  bare?: boolean;
  /** All of it, seen from outside */
  whole: string;
  /** Height of its floor over that of `home`. All but the garage have one, and those that do are drawn on top of each other. */
  elevation?: number;
  data: Home;
  style: Style;
  layout: Layout;
  derived: DerivedStyle[];
  proposals: DerivedLayout[];
}

/** Every house has a home; the garage and other floors are optional */
export type Spaces = { home: Space; garage?: Space } & Record<SpaceId, Space>;

/** The floors of a house, from the lowest to the highest. One, if it only has the home. */
export const floorsOf = (spaces: Spaces): Space[] =>
  Object.values(spaces).filter((e) => e.id === 'home' || (e.id !== 'garage' && e.elevation !== undefined)).sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0));

/** The most there can be between the ceiling of a floor and the next one */
export const MAX_GAP = 1;

/** The house as a design of the whole house leaves it: its stairs, and whatever else it changes in the plan of each floor */
export const withDesign = (spaces: Spaces, id: string): Spaces => ({
  ...spaces,
  ...Object.fromEntries(floorsOf(spaces).map((e) => [e.id, { ...e, data: withFixed(e.data, { fixtures: e.proposals.find((p) => p.house && p.id === id)?.fixtures }) }])),
});

/** What a fixture has to change to become another one, including what it no longer has */
const turnedInto = (from: Fixture, to: Fixture): Partial<Fixture> => ({ ...Object.fromEntries(Object.keys(from).filter((k) => !(k in to)).map((k) => [k, undefined])), ...to });

/**
 * The spaces with their floors joined by the stairs, today's and those of each design of the whole house. A design changes the stairs
 * on the floor they start from, as the plan does: here the floor above learns where the hole is now.
 */
export function linkFloors(spaces: Spaces): Spaces {
  const r = joined(spaces);
  const floors = floorsOf(spaces);
  for (const { id } of floors[0].proposals.filter((p) => p.house)) {
    const changed = joined(withDesign(spaces, id));
    for (const e of floors) {
      const [today, then] = [r[e.id], changed[e.id]].map((x) => x.data.fixtures.filter(isStairs));
      const work: FixtureChanges = {
        changes: Object.fromEntries([
          ...then.flatMap((q) => today.filter((o) => o.id === q.id && JSON.stringify(o) !== JSON.stringify(q)).map((o) => [q.id, turnedInto(o, q)] as const)),
          ...today.filter((o) => !then.some((q) => q.id === o.id)).map((o) => [o.id, { removed: true }] as const),
        ]),
        added: then.filter((q) => !today.some((o) => o.id === q.id)),
      };
      if (!Object.keys(work.changes!).length && !work.added!.length) continue;
      r[e.id].proposals = r[e.id].proposals.map((p) => (p.house && p.id === id
        ? { ...p, fixtures: { ...p.fixtures, changes: { ...p.fixtures?.changes, ...work.changes }, added: [...(p.fixtures?.added ?? []).filter((q) => !isStairs(q)), ...work.added!] } } : p));
    }
  }
  return r;
}

/**
 * The spaces with their floors joined by today's stairs. Stairs are written once, on the floor they start from: here they learn how
 * high they climb, and the floor above gets the hole they come out of, as one more fixture.
 */
function joined(spaces: Spaces): Spaces {
  const r = { ...spaces };
  const floors = floorsOf(spaces);
  const fixtures = new Map(floors.map((e) => [e.id, [...e.data.fixtures]]));
  floors.forEach((e, i) => {
    const above = floors[i + 1];
    if (!above) return;
    const rise = (above.elevation ?? 0) - (e.elevation ?? 0);
    // With a link that does not show the floor in between, the stairs do not get there
    if (rise - e.data.clearHeight > MAX_GAP) return;
    for (const q of e.data.fixtures) {
      if (q.type !== 'stairs') continue;
      const linked: Fixture = { ...q, rise };
      const list = fixtures.get(e.id)!;
      list[list.indexOf(q)] = linked;
      const out = landing(stairsOf(linked), 'top');
      const room = [...above.data.rooms, ...above.data.terraces].find((z) => inside(out, z.polygon));
      if (room) fixtures.get(above.id)!.push({ ...linked, id: `well-${q.id}`, type: 'stairwell', room: room.id, stairs: q.id, gap: rise - e.data.clearHeight });
    }
  });
  floors.forEach((e, i) => {
    const above = floors[i + 1];
    const gapAbove = above && (above.elevation ?? 0) - (e.elevation ?? 0) - e.data.clearHeight;
    r[e.id] = { ...e, data: { ...e.data, fixtures: fixtures.get(e.id)!, ...(above && { gapAbove }) } };
  });
  return r;
}

/** The spaces of the house on show */
export const SPACES: Spaces = linkFloors(DATA.spaces);
export const FLOORS = floorsOf(SPACES);
