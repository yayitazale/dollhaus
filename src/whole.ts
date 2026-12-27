import { incompatible } from './proposals';
import type { Space } from './spaces';
import type { DerivedLayout } from './types';
import { carry, type HouseVariant, type Setting, type Variant, inWhite, sanitize, spaceOf, toggleProposal, WHOLE } from './variant';

/** What is being done to a floor, and the way back and forth */
export interface Doing {
  goes: Variant;
  past: Variant[];
  future: Variant[];
}

/** How many steps can be undone */
export const STEPS = 50;
const copy = (v: Variant) => structuredClone(v);
const isWhole = (e: Space, id: string) => e.proposals.some((p) => p.house && p.id === id);
/** The designs of the whole house that a floor has on */
export const wholeOnes = (e: Space, goes: Variant) => goes.proposals.filter((id) => isWhole(e, id)).sort();
/** Whether a design of a floor goes with those of the others: it is saved with them, and not on its own */
export const isShared = (e: Space, goes: Variant) => !!goes.house || wholeOnes(e, goes).length > 0;
/** What all the floors have to agree on: the variant of the whole house that is open and the designs that change several floors */
const agreement = (e: Space, goes: Variant) => JSON.stringify([goes.house ? goes.id : null, wholeOnes(e, goes)]);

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
 * `start` is the design the floor opens with.
 */
export function follow(e: Space, now: Doing, lead: Variant, leader: Space, saved: Variant[], start: Variant): (Doing & { setting?: Setting }) | null {
  const { goes, past, future } = now;
  const wanted = agreement(leader, lead);
  if (agreement(e, goes) === wanted) return null;
  // Going from one variant to another is not a step of a design
  const agrees = (v?: Variant) => !!v && agreement(e, v) === wanted && (v.id === goes.id || !!v.house || !!goes.house);
  if (agrees(past.at(-1))) return { goes: past.at(-1)!, past: past.slice(0, -1), future: [...future, copy(goes)] };
  if (agrees(future.at(-1))) return { goes: future.at(-1)!, past: [...past, copy(goes)], future: future.slice(0, -1) };
  const from = lead.house ? (goes.house && goes.id === lead.id ? goes : saved.find((v) => v.house && v.id === lead.id) ?? goes) : goes.house ? start : goes;
  const next = copy(from);
  if (lead.house) Object.assign(next, { id: lead.id, name: lead.name, house: true, base: lead.base });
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

/** A variant of the whole house as it is saved, from the design of each floor */
export const joinVariant = (id: string, name: string, designs: [string, Variant][], locked?: boolean): HouseVariant => ({
  id, name, space: WHOLE, ...(locked && { locked }),
  floors: Object.fromEntries(designs.map(([floor, { id: _, name: _n, locked: _l, space: _s, house: _h, of: _o, adjust: _a, base: _b, ...v }]) => [floor, structuredClone(v)])),
});

/** The design of each floor in a variant of the whole house just read, without what no longer exists. Null if it is not one. */
export function splitVariant(x: unknown, floors: Space[]): Map<string, Variant> | null {
  if (!x || typeof x !== 'object' || spaceOf(x) !== WHOLE) return null;
  const o = x as Partial<HouseVariant>;
  if (!o.floors || typeof o.floors !== 'object') return null;
  carry((x as { pieces?: unknown }).pieces);
  const parts = floors.map((e) => [e, sanitize({ ...(o.floors![e.id] ?? inWhite()), id: o.id, name: o.name, locked: o.locked, space: e.id }, e.data, e.layout, e.proposals, true)] as const);
  if (parts.some(([, v]) => !v)) return null;
  const all = parts.map(([e, v]) => wholeOnes(e, v!));
  const agreed = agreeing(floors, all[0].filter((id) => all.every((ids) => ids.includes(id))));
  return new Map(parts.map(([e, v]) => [e.id, { ...v!, proposals: v!.proposals.filter((id) => !isWhole(e, id) || agreed.includes(id)) }]));
}

/** The design a floor takes from a saved variant, whether it is its own or of the whole house. Null if it is of another space. */
export function designIn(x: unknown, e: Space, floors: Space[]): Variant | null {
  if (spaceOf(x) === e.id) return sanitize(x, e.data, e.layout, e.proposals);
  return floors.some((f) => f.id === e.id) ? splitVariant(x, floors)?.get(e.id) ?? null : null;
}
