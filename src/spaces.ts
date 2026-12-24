import { DATA } from './data';
import { inside } from './geometry';
import { landing, stairsOf } from './stairs';
import type { Layout, DerivedLayout, Fixture, Style, DerivedStyle, Home } from './types';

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

/**
 * The spaces with their floors joined by the stairs. Stairs are written once, on the floor they start from: here they learn how
 * high they climb, and the floor above gets the hole they come out of, as one more fixture.
 */
export function linkFloors(spaces: Spaces): Spaces {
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
