import { incompatible } from './proposals';
import type { Space } from './spaces';
import type { DerivedLayout } from './types';
import { carry, type HouseVariant, type Setting, type Variant, sanitize, spaceOf, toggleProposal, untouched, WHOLE } from './variant';

/** What is being done to a floor, and the way back and forth */
export interface Doing {
  goes: Variant;
  past: Variant[];
  future: Variant[];
}
/** A design with the part of each floor, by its id */
export type Parts = Map<string, Variant>;

/** How many steps can be undone */
export const STEPS = 50;
const copy = (v: Variant) => structuredClone(v);
export const isWhole = (e: Space, id: string) => e.proposals.some((p) => p.house && p.id === id);
/** The designs of the home that change several floors, and which of them a floor has on */
export const wholeOnes = (e: Space, goes: Variant) => goes.proposals.filter((id) => isWhole(e, id)).sort();
/** What all the floors have to agree on: the design that is open and those of the house that change several floors */
const agreement = (e: Space, goes: Variant) => JSON.stringify([goes.id, wholeOnes(e, goes)]);

/** Why two designs of the whole house, or one of them and a proposal of a floor, do not go together on that floor */
const clash = (e: Space, a: string, b: string) => {
  const [p, q] = [a, b].map((id) => e.proposals.find((x) => x.id === id));
  return p && q ? incompatible(e.data, e.layout, p, q) : null;
};
/** Of some designs of the whole house, those that go together on every floor. If two collide, the first stays. */
export const agreeing = (floors: Space[], ids: string[]) => ids.reduce<string[]>((r, id) => (r.some((o) => floors.some((e) => clash(e, o, id))) ? r : [...r, id]), []);

/** Puts or removes a design of the whole house on one floor. Those that collide with it leave, even if it is on another floor where they do. */
export function toggleWhole(goes: Variant, p: DerivedLayout, e: Space, floors: Space[]): Setting {
  const out = goes.proposals.includes(p.id) ? [] : wholeOnes(e, goes).filter((id) => floors.some((f) => clash(f, id, p.id)));
  const names = out.map((id) => e.proposals.find((x) => x.id === id)!.name);
  const steps = [...out, p.id].map((id) => toggleProposal(goes, id, e.data, e.layout, e.proposals));
  return { replaced: [...names, ...steps.at(-1)!.replaced], returned: steps.reduce((n, s) => n + s.returned, 0), outside: steps.reduce((n, s) => n + s.outside, 0) };
}

/**
 * What a floor has to do so that it agrees with the one that has just changed, or null if it already does. It takes one step, which is
 * undone together with that of the other floor: if the step before or after this one already agrees, it goes there.
 * `saved` are the designs of the floor, where that of the other one is looked for.
 */
export function follow(e: Space, now: Doing, lead: Variant, leader: Space, saved: Variant[]): (Doing & { setting?: Setting }) | null {
  const { goes, past, future } = now;
  const wanted = agreement(leader, lead);
  if (agreement(e, goes) === wanted) return null;
  const agrees = (v?: Variant) => !!v && agreement(e, v) === wanted;
  if (agrees(past.at(-1))) return { goes: past.at(-1)!, past: past.slice(0, -1), future: [...future, copy(goes)] };
  if (agrees(future.at(-1))) return { goes: future.at(-1)!, past: [...past, copy(goes)], future: future.slice(0, -1) };
  const { locked: _, ...next } = copy(goes.id === lead.id ? goes : saved.find((v) => v.id === lead.id) ?? goes);
  Object.assign(next, { id: lead.id, name: lead.name, of: lead.of, base: lead.base });
  const [mine, theirs] = [wholeOnes(e, next), wholeOnes(leader, lead)];
  const setting: Setting = { replaced: [], returned: 0, outside: 0 };
  for (const id of [...mine.filter((x) => !theirs.includes(x)), ...theirs.filter((x) => !mine.includes(x))]) {
    const s = toggleProposal(next, id, e.data, e.layout, e.proposals);
    setting.replaced.push(...s.replaced);
    setting.returned += s.returned;
    setting.outside += s.outside;
  }
  return { goes: next, past: [...past.slice(1 - STEPS), copy(goes)], future: [], setting };
}

/** A design of a house with several floors as it is saved, from the part of each one */
export function joinVariant(id: string, name: string, parts: Iterable<[string, Variant]>, more: Pick<HouseVariant, 'of' | 'adjust' | 'locked'> = {}): HouseVariant {
  return {
    id, name, space: WHOLE, ...more,
    floors: Object.fromEntries([...parts].map(([floor, { id: _, name: _n, locked: _l, space: _s, of: _o, adjust: _a, base: _b, ...v }]) => [floor, structuredClone(v)])),
  };
}

/** The part of each floor in a design of the whole house just read, without what no longer exists. Null if it is not one. */
export function splitVariant(x: unknown, floors: Space[]): Parts | null {
  if (!x || typeof x !== 'object' || spaceOf(x) !== WHOLE) return null;
  const o = x as Partial<HouseVariant>;
  if (!o.floors || typeof o.floors !== 'object') return null;
  carry((x as { pieces?: unknown }).pieces);
  const parts: Parts = new Map();
  /** What changes several floors has to be on all of them, but for those that were not in the file */
  const said: string[][] = [];
  for (const e of floors) {
    const part = o.floors[e.id] as (Partial<Variant> & { follows?: true }) | undefined;
    const v = sanitize({ ...(part?.style === undefined && untouched(e)), ...part, id: o.id, name: o.name, locked: o.locked, of: o.of, adjust: o.adjust, space: e.id }, e.data, e.layout, e.proposals);
    if (!v) return null;
    parts.set(e.id, v);
    if (!part?.follows) said.push(wholeOnes(e, v));
  }
  const agreed = agreeing(floors, (said[0] ?? []).filter((id) => said.every((ids) => ids.includes(id))));
  for (const e of floors) {
    const v = parts.get(e.id)!;
    v.proposals = [...agreed.filter((id) => !v.proposals.includes(id)), ...v.proposals.filter((id) => !isWhole(e, id) || agreed.includes(id))];
  }
  return parts;
}

/** The part of each floor in what was just read: in a house with only one, all of it */
export function partsIn(x: unknown, floors: Space[]): Parts | null {
  // Those of a house that has had more floors are of the whole house
  if (floors.length > 1 || floors[0].house) return splitVariant(x, floors);
  const [e] = floors;
  const v = x && typeof x === 'object' && spaceOf(x) === e.id ? sanitize(x, e.data, e.layout, e.proposals) : null;
  return v && new Map([[e.id, v]]);
}
