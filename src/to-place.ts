import { clashes, everyOne, inWhite, layoutOf, placedOnes, type Variant } from './variant';
import { hasBack, isPoint, withLoad } from './fitting';
import { withFixed } from './fixture-changes';
import { fixtureFaults, fixtureSpot, isPart, isWork, partsOf, type Part } from './parts';
import type { Space } from './spaces';
import type { Furniture, Home } from './types';
import { roomFor } from './walls';

/*
 * What is waiting for another place. Building work does not stop because of the furniture: what no longer fits is taken from where it was
 * and kept in a tray, `waiting`, with everything that was chosen on it. It knows where it was, so that it goes back there if the wall does.
 */
type Floor = Pick<Space, 'data' | 'layout' | 'proposals'>;

const area = (m: Furniture) => m.size[0] * m.size[1];
/** Marks a piece of the furniture as waiting, or as placed again */
export function wait(goes: Variant, id: string, yes: boolean) {
  const { waiting: _, ...rest } = goes.furniture[id] ?? {};
  if (yes || Object.keys(rest).length) goes.furniture[id] = yes ? { ...rest, waiting: true } : rest;
  else delete goes.furniture[id];
}
/** The same with what is built in, which may also have been taken away */
export function waitFixture(goes: Variant, id: string, yes: boolean) {
  const { [id]: own, ...others } = goes.plan?.fixtures ?? {};
  const { waiting: _, removed: _r, ...rest } = own ?? {};
  goes.plan = { ...goes.plan, fixtures: yes ? { ...others, [id]: { ...rest, waiting: true } } : Object.keys(rest).length ? { ...others, [id]: rest } : others };
}

/** Takes away something that is built in. It keeps where it was. */
export function removeFixture(goes: Variant, id: string) {
  waitFixture(goes, id, false);
  goes.plan = { ...goes.plan, fixtures: { ...goes.plan?.fixtures, [id]: { ...goes.plan?.fixtures?.[id], removed: true } } };
}

/** The furniture that is waiting, where it was */
export const waitingFurniture = (goes: Variant, { data, layout, proposals }: Floor): Furniture[] =>
  (Object.values(goes.furniture).some((c) => c.waiting) ? everyOne(goes, layoutOf(layout, goes, proposals, data), data).filter((m) => m.waiting && !isPoint(m)) : []);
/** The home of a design with one of the fixtures that are waiting, or that were taken away, back in it */
export function withWaiting(goes: Variant, id: string, { data, layout, proposals }: Floor): Home {
  const own = structuredClone(goes);
  waitFixture(own, id, false);
  return withFixed(data, layoutOf(layout, own, proposals, data));
}
/** What is built in and is waiting, where it was */
export const waitingFixtures = (goes: Variant, floor: Floor): Part[] =>
  Object.entries(goes.plan?.fixtures ?? {}).filter(([, c]) => c.waiting).flatMap(([id]) => partsOf(withWaiting(goes, id, floor)).filter((m) => m.id === id && !isWork(m)));

/** What is wrong with a fixture as the home came */
function known(id: string, goes: Variant, { data, layout, proposals }: Floor): string[] {
  const own = layoutOf(layout, { ...inWhite(), proposals: goes.proposals }, proposals, data);
  const home = withFixed(data, own);
  const m = partsOf(home).find((q) => q.id === id);
  return m ? fixtureFaults(m, own.furniture, home) : [];
}
/** A place for a fixture that is waiting or was taken away: where it was, if it fits, or another one in `room`. Without a room, only where it was. */
export function placeOf(goes: Variant, id: string, floor: Floor, room?: string): Part | null {
  const home = withWaiting(goes, id, floor);
  const m = partsOf(home).find((q) => q.id === id);
  if (!m) return null;
  const now = roomFor(home, m.room, m.center);
  const own: Part = { ...m, room: now, rooms: [now] };
  const all = placedOnes(goes, layoutOf(floor.layout, goes, floor.proposals, floor.data), floor.data);
  const was = known(id, goes, floor);
  return room ? fixtureSpot(own, all, home, room, was) : fixtureFaults(own, all, home).every((p) => was.includes(p)) && (own.moves !== 'along' || hasBack(home, own)) ? own : null;
}

/** What is waiting, each set as one thing: a table goes with its chairs and with what is on it */
export function sets(all: Furniture[]): { m: Furniture; others: Furniture[] }[] {
  const taken = new Set<string>();
  const r: { m: Furniture; others: Furniture[] }[] = [];
  for (const m of [...all].sort((a, b) => Number(isPart(b)) - Number(isPart(a)) || (a.y ?? 0) - (b.y ?? 0) || area(b) - area(a))) {
    if (taken.has(m.id)) continue;
    const others = withLoad(m, all).filter((q) => q.id !== m.id && !taken.has(q.id) && !isPart(q));
    for (const q of [m, ...others]) taken.add(q.id);
    r.push({ m, others });
  }
  return r;
}

/** Takes aside what collides in a design and did not in the `known` ones, with what it carries. The smallest first: what it was against may then stay. */
export function setAside(goes: Variant, known: Variant[], floor: Floor): string[] {
  const { data, layout, proposals } = floor;
  const gone: string[] = [];
  for (;;) {
    const wrong = clashes(goes, known, data, layout, proposals);
    if (!wrong.size) return gone;
    const all = placedOnes(goes, layoutOf(layout, goes, proposals, data), data);
    const [m] = all.filter((q) => wrong.has(q.id) && !isPoint(q)).sort((a, b) => area(a) - area(b));
    if (!m) return gone;
    for (const q of withLoad(m, all)) if (!isPoint(q)) {
      wait(goes, q.id, true);
      gone.push(q.id);
    }
  }
}

/** Puts back what was waiting and fits again where it was. Their ids. */
export function bringBack(goes: Variant, known: Variant[], floor: Floor): string[] {
  const { data, layout, proposals } = floor;
  const back: string[] = [];
  const count = () => clashes(goes, known, data, layout, proposals).size;
  let wrong = -1;
  /** Undone if it makes anything collide */
  const attempt = (ids: string[], put: (id: string, yes: boolean) => void) => {
    if (wrong < 0) wrong = count();
    for (const id of ids) put(id, false);
    if (count() > wrong) for (const id of ids) put(id, true);
    else back.push(...ids);
  };
  for (const { id } of waitingFixtures(goes, floor)) {
    if (placeOf(goes, id, floor)) attempt([id], (x, yes) => waitFixture(goes, x, yes));
  }
  for (const { m, others } of sets(waitingFurniture(goes, floor))) attempt([m, ...others].map((q) => q.id), (x, yes) => wait(goes, x, yes));
  return back;
}
