import { correctionOf, savedWith, spacesWith, wrongWith } from '../server/outside.mjs';
import { near as sameAs, type Measure } from './dimensions';
import { DATA } from './data';
import { t } from './i18n';
import type { Space, Spaces } from './spaces';
import type { Home } from './types';
import { builtIn, clashes, pieceById, type Variant } from './variant';
import { readPlans } from './works';

/** A measure of the outside that is put right, as the server keeps it */
export type Correction = NonNullable<ReturnType<typeof correctionOf>>;

/** Whoever manages the home can put right a measure of the outside. Only where there is a server, which changes it for everyone at once. */
export const CORRECTS = DATA.session?.permission === 'admin';
/** How many have been put right already */
const DONE: Correction[] = DATA.session?.outside ?? [];

const byId = (all: Space[]) => Object.fromEntries(all.map((e) => [e.id, e])) as Spaces;
const sizeOf = (id: string) => pieceById(id)?.size;

/** The outer wall at each end of a measure. `outer`: it goes from one outer face to the other. */
export function outerWalls(all: Space[], space: string, v: Home, { axis, from, a, strip }: Measure, outer: boolean): { from: string | null; to: string | null } {
  const o = axis === 'x' ? 0 : 1;
  const at = (u: number, face: 0 | 2) => v.walls.filter((m) => sameAs(m.rect[o + face], u) && m.rect[1 - o] < strip[1] - 0.003 && m.rect[3 - o] > strip[0] + 0.003)
    .sort((p, q) => (q.rect[3 - o] - q.rect[1 - o]) - (p.rect[3 - o] - p.rect[1 - o])).find((m) => { const c = correctionOf(byId(all), space, m.id, 0.01); return c?.axis === o && c.side === (face === (outer ? 0 : 2) ? -1 : 1); })?.id ?? null;
  return { from: at(from, outer ? 0 : 2), to: at(a, outer ? 2 : 0) };
}

/** What changes if an outer wall goes that much further out, before doing it. Null if it cannot be. */
export function tryOutside(all: Space[], files: { id: string }[], space: string, wall: string, out: number) {
  const spaces = byId(all);
  const c = correctionOf(spaces, space, wall, out);
  if (!c) return null;
  const wrong = wrongWith(spaces, c);
  const next = all.map((e) => (spacesWith(spaces, c) as Spaces)[e.id]);
  const [was, now] = [readPlans(files, all), readPlans(files.map((x) => savedWith(x, c, spaces, sizeOf)), next)];
  const amount = (w: (typeof was.plans)[number]) => Object.values(w.works.floors ?? {}).reduce((n, p) => n + Object.keys(p.walls ?? {}).length + Object.keys(p.openings ?? {}).length, 0);
  /** Those whose inner walls would no longer fit */
  const broken = was.plans.filter((p) => amount(p) > amount(now.plans.find((q) => q.id === p.id) ?? { ...p, works: {} })).map((p) => p.name);
  const first = all[0].id;
  const worse = (e: number, a: Variant, b: Variant) => {
    const [x, y] = [clashes(a, [], all[e].data, all[e].layout, all[e].proposals), clashes(b, [], next[e].data, next[e].layout, next[e].proposals)];
    return [...y].some(([id, p]) => p.some((q) => !x.get(id)?.includes(q)));
  };
  const adjust = was.layouts.flatMap((parts) => {
    const v = parts.get(first)!;
    const after = now.layouts.find((q) => q.get(first)!.id === v.id);
    if (after && !all.some((e, i) => worse(i, parts.get(e.id)!, after.get(e.id)!))) return [];
    return [{ id: v.id, name: `${was.plans.find((p) => p.id === v.of)?.name ?? ''} › ${v.name}` }];
  });
  const today = builtIn(all[0])[0];
  // Today's, if nobody has changed it, has no file to be marked
  const own = !all[0].bare && !was.layouts.some((p) => p.get(first)!.id === today.id) ? [today.name] : [];
  const names = [...(own.length && all.some((e, i) => worse(i, builtIn(e)[0], builtIn(next[i])[0])) ? own : []), ...adjust.map((x) => x.name)];
  return { wrong, broken, plans: was.plans.length, layouts: was.layouts.length + own.length, adjust: adjust.map((x) => x.id), names };
}
/** Why it cannot be, for whoever is writing the measure */
export const reasonOf = ({ why, name }: { why: string; name?: string }, called = name ?? '') =>
  why === 'openings' ? t('“{0}” would be left out of its wall.', called) : why === 'rooms' ? t('There would be no space left in: {0}.', called)
    : why === 'curve' ? t('There is a curved wall at that one, and its measure is changed in the files of the home.') : t('A wall would be on top of another one.');

/** Changes it for everyone. What goes wrong is said by whoever asked. */
export async function putRight(space: string, wall: string, out: number, adjust: string[]) {
  const r = await fetch('api/outside', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ space, wall, out, adjust, known: DONE.length }) });
  if (r.ok) return;
  throw new Error(r.status === 412 ? t('Someone has changed the home in the meantime. Reload the page.') : t('The server answered {0}', r.status));
}

/** What a design that is exported says, to open it after other measures have been put right */
export const stamped = <T extends object>(x: T): T => (DONE.length ? { ...x, outside: DONE.length } : x);
/** A design from a file, with the measures that have been put right since */
export const caughtUp = <T extends object>({ outside, ...x }: T & { outside?: unknown }, all: Space[]) =>
  DONE.slice(typeof outside === 'number' ? outside : 0).reduce((r, c) => savedWith(r, c, byId(all), sizeOf), x as object) as T;
