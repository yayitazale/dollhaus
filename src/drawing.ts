// A home drawn in the web: what is kept of it, which takes the place of what its files say. See `server/drawn.mjs`.
import { CEILINGS } from '../server/drawn.mjs';
import { DATA } from './data';
import { asWork, withFixed } from './fixture-changes';
import { t } from './i18n';
import { NotAllowed } from './storage';
import type { Home, PlanChanges } from './types';

export { CEILINGS };

/** Only whoever manages a home that is on a server can draw it: it changes it for everyone */
export const DRAWS = DATA.session?.permission === 'admin' && !!DATA.session.id;

/** Which rooms to keep of the home as it has been drawn, with its walls and what goes around them */
export function drawingOf(home: Home, plan: PlanChanges | undefined, clearHeight: number) {
  const baked = withFixed(home, { fixtures: asWork(plan ?? {}) });
  // Rooms with a ceiling of their own keep it
  const rooms = baked.rooms.map((z) => (z.ceiling === home.clearHeight ? { ...z, ceiling: clearHeight } : z));
  const { walls, slab, roof, framing, map, entrance } = baked;
  // What is fixed to the home and is now in another room, with other walls around
  const moved = Object.fromEntries((['fixtures', 'bulkheads', 'lights'] as const).flatMap((k) => {
    const before = new Map(home[k].map((q) => [q.id, q.room]));
    return baked[k].filter((q) => before.has(q.id) && before.get(q.id) !== q.room).map((q) => [q.id, q.room]);
  }));
  return { walls, rooms, slab, roof, framing, map, entrance, clearHeight, moved };
}

/** Keeps it for everyone. What goes wrong is said by whoever asked. */
export async function saveDrawing(space: string, home: Home, plan: PlanChanges | undefined, clearHeight: number) {
  const r = await fetch('api/drawing', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ space, plan: drawingOf(home, plan, clearHeight), known: DATA.session?.outside?.length ?? 0 }),
  });
  if (r.ok) return;
  const why = r.status === 412 ? t('Someone has changed the home in the meantime. Reload the page.')
    : r.status === 409 ? t('This home has other plans: its outside can only be drawn while there is just one.')
      : r.status === 423 ? t('The plan of this home is locked.')
        : r.status === 401 || r.status === 403 ? t('You can no longer save changes in this house.') : t('The server answered {0}', r.status);
  throw new NotAllowed(why);
}
