// The outside of a home, drawn in the web. It is one more entry of the `outside` list of `homes.json`: what was drawn takes the place of
// those fields of that floor when its files are read, and the files are not touched. The server and the web read it.
import { bareStyle } from './bare.mjs';

export const isDrawing = (c) => c?.floor === 'draw';

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isRect = (r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite);
/** A list of at most `most`, all of them right */
const listOf = (x, most, ok) => Array.isArray(x) && x.length <= most && x.every(ok);
const isIdentified = (x) => isObject(x) && typeof x.id === 'string' && /^[\w~.-]{1,64}$/.test(x.id);
const noRepeats = (list) => new Set(list.map((x) => x.id)).size === list.length;

const isWall = (w) => isIdentified(w) && typeof w.type === 'string' && isRect(w.rect) && (w.openings === undefined || listOf(w.openings, 30, (h) => isIdentified(h) && Number.isFinite(h.from) && Number.isFinite(h.to)));
const isRoom = (z) => isIdentified(z) && typeof z.name === 'string' && z.name.length > 0 && z.name.length <= 80 && listOf(z.polygon, 500, isPoint) && z.polygon.length > 2 && isObject(z.view);

/** How high the ceiling of a drawn home can be, in metres
 * @type {[number, number]} */
export const CEILINGS = [2, 6];

/** What was drawn as it is kept, with nothing that it should not have. Null if it cannot be a home. */
export function drawingFrom(x) {
  const { space, plan } = isObject(x) ? x : {};
  if (typeof space !== 'string' || !isObject(plan)) return null;
  const { walls, rooms, slab, roof, framing, map, entrance, clearHeight, moved = {} } = plan;
  const ok = listOf(walls, 500, isWall) && noRepeats(walls) && listOf(rooms, 200, isRoom) && rooms.length > 0 && noRepeats(rooms)
    && listOf(slab, 5000, isRect) && listOf(roof, 5000, isRect) && isRect(map) && isObject(framing) && isPoint(framing.center) && listOf(framing.outline, 100, isPoint)
    && rooms.some((z) => z.id === entrance) && clearHeight >= CEILINGS[0] && clearHeight <= CEILINGS[1]
    && isObject(moved) && Object.values(moved).every((id) => rooms.some((z) => z.id === id));
  return ok ? { floor: 'draw', space, plan: { walls, rooms, slab, roof, framing: { center: framing.center, outline: framing.outline }, map, entrance, clearHeight, moved } } : null;
}

/** The home of a floor as it was drawn. `moved` says in which room what was fixed to it is now. */
export function drawnHome(data, { plan }) {
  const { moved = {}, ...drawn } = plan;
  const to = (list) => list.map((q) => (Object.hasOwn(moved, q.id) ? { ...q, room: moved[q.id] } : q));
  const kept = ['fixtures', 'bulkheads', 'lights'].flatMap((k) => (Array.isArray(data[k]) ? [[k, to(data[k])]] : []));
  return { ...data, ...drawn, ...Object.fromEntries(kept) };
}

/** A space as the server reads it, with its home drawn. The rooms that are new to it have no finishes yet: they are in cement. */
export function drawnSpace(e, c) {
  const data = drawnHome(e.data, c);
  if (!e.style) return { ...e, data };
  const bare = bareStyle(data.rooms.map((z) => z.id).filter((id) => !Object.hasOwn(e.style.rooms, id)), []);
  if (!Object.keys(bare.rooms).length) return { ...e, data };
  const style = { ...e.style, materials: { ...bare.materials, ...e.style.materials }, rooms: { ...e.style.rooms, ...bare.rooms } };
  return { ...e, data, style };
}

/** What of a plan is in the walls: once they are part of the drawing, what was saved on them is not applied again */
const clean = (plan) => {
  if (!isObject(plan)) return plan;
  const { walls: _, limits: _l, openings: _o, rooms: _r, ...rest } = plan;
  return rest;
};
/** A saved plan or design of today's without the walls of a floor, which are now in its drawing */
export function withoutWalls(x, space) {
  const part = (p) => (x.kind === 'plan' ? clean(p) : { ...p, ...(p.plan && { plan: clean(p.plan) }) });
  if (isObject(x.floors)) return Object.hasOwn(x.floors, space) ? { ...x, floors: { ...x.floors, [space]: part(x.floors[space]) } } : x;
  return (x.space ?? 'home') === space && x.plan ? { ...x, plan: clean(x.plan) } : x;
}

/** A home with nothing in it yet, as its two files: what is needed to open it and draw it */
export function emptyHome(name, { floor = 'Home', current = 'Current house', whole = 'The whole house' } = {}) {
  return {
    'house.json': { name, spaces: [{ id: 'home', name: floor, title: name, current, whole, data: 'home.json' }] },
    'home.json': {
      clearHeight: 2.5, entrance: '', site: { latitude: 45, longitude: 0, planUpAzimuth: 0 },
      framing: { center: [5, 4], outline: [[0, 0], [10, 0], [10, 8], [0, 8]] }, map: [-0.5, -0.5, 10.5, 8.5],
      walls: [], rooms: [], terraces: [], slab: [], roof: [], fixtures: [], bulkheads: [], lights: [], neighbours: [], railings: [], dividers: [],
    },
  };
}
/** The folder of a new home, from its name: `base`, or that followed by a number if it is taken */
export function folderFor(name, isTaken) {
  const base = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 28).replace(/-+$/, '') || 'home';
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!isTaken(id)) return id;
  }
}
