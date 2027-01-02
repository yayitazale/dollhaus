import { allAsPieces } from './as-pieces';
import { DATA } from './data';
import { withFixed } from './fixture-changes';
import { cellsOf, doOverlap, inside } from './geometry';
import { t } from './i18n';
import { isStairs, landing, stairsOf } from './stairs';
import type { Layout, DerivedLayout, Fixture, FixtureChanges, Style, DerivedStyle, Home } from './types';

/** `home`, `garage` or the name the house gives to another floor, or to another garage */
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
  /** Height of its floor over that of `home`. Those that have one are drawn on top of each other. Only a garage on its own does without it. */
  elevation?: number;
  /** It is a garage: under the house, as one more floor, or on its own */
  garage?: boolean;
  /** What today's state of the whole house is called, if its files say. Only `home` has it. */
  houseNow?: string;
  /** In a house with other floors or garages, whose designs are of all of them: what today's is called, its day and whether there is only a plan */
  house?: { current: string; date?: string; bare: boolean };
  data: Home;
  style: Style;
  layout: Layout;
  derived: DerivedStyle[];
  proposals: DerivedLayout[];
}

/** Every house has a home; garages and other floors are optional */
export type Spaces = { home: Space; garage?: Space } & Record<SpaceId, Space>;

/** Whether it is on its own, neither over nor under the home */
export const isApart = (e: Space) => e.id !== 'home' && e.elevation === undefined;
/** The floors of a house, from the lowest to the highest, with the garages that are one of them. One, if it only has the home. */
export const floorsOf = (spaces: Spaces): Space[] =>
  Object.values(spaces).filter((e) => !isApart(e)).sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0));

/** All that a design covers: the floors, and then the garages on their own */
export const allOf = (spaces: Spaces): Space[] => [...floorsOf(spaces), ...Object.values(spaces).filter(isApart)];

/** The most there can be between the ceiling of a floor and the next one */
export const MAX_GAP = 1;

/** The house as a design of the whole house leaves it: its stairs, and whatever else it changes in the plan of each floor */
export const withDesign = (spaces: Spaces, id: string): Spaces => ({
  ...spaces,
  ...Object.fromEntries(allOf(spaces).map((e) => [e.id, { ...e, data: withFixed(e.data, { fixtures: e.proposals.find((p) => p.house && p.id === id)?.fixtures }) }])),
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
  const all = Object.values(r);
  if (all.length < 2) return r;
  const { houseNow, date } = r.home;
  const house = { current: houseNow ?? t('Current house'), ...(date && { date }), bare: all.every((e) => e.bare) };
  return Object.fromEntries(Object.entries(r).map(([id, e]) => [id, { ...e, house }])) as Spaces;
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
  const open = (x: Space) => x.data.rooms.filter((z) => z.openBelow);
  const cells = (x: Space) => open(x).flatMap((z) => cellsOf(z.polygon, []));
  floors.forEach((e, i) => {
    const [under, above] = [floors[i - 1], floors[i + 1]];
    const rise = above && (above.elevation ?? 0) - (e.elevation ?? 0);
    const gapAbove = above && rise - e.data.clearHeight;
    // The rooms above that are open to this floor, and what this floor is open to
    const openAbove = above && gapAbove <= MAX_GAP ? open(above).flatMap((z) => cellsOf(z.polygon, []).map((rect) => ({ rect, ceiling: rise + z.ceiling }))) : [];
    let below: Home['below'];
    if (under && open(e).length) {
      const down = (e.elevation ?? 0) - (under.elevation ?? 0);
      const walls = down - under.data.clearHeight;
      const ceilings = under.data.rooms.filter((q) => cellsOf(q.polygon, []).some((a) => cells(e).some((b) => doOverlap(a, b)))).map((q) => q.ceiling);
      if (walls <= MAX_GAP) below = { rise: down, walls, edge: down - Math.min(under.data.clearHeight, ...ceilings) };
    }
    r[e.id] = { ...e, data: { ...e.data, fixtures: fixtures.get(e.id)!, ...(above && { gapAbove }), ...(openAbove.length && { openAbove }), ...(below && { below }) } };
  });
  return r;
}

/** The spaces of the house on show */
export const SPACES: Spaces = linkFloors(allAsPieces(DATA.spaces, DATA.catalog.furniture));
export const FLOORS = floorsOf(SPACES);
/** Its floors and its garages: what each design covers */
export const ALL = allOf(SPACES);
