// Floors added to a home, taken away and renamed, and the stairs put between them, without touching its files. The server keeps each change in the
// same list as the measures of the outside that have been put right, in order (`outside` in `homes.json`), and applies them on reading the
// house. The web uses this too.
import { bareStyle } from './bare.mjs';

/** What can be asked for: the floor to ceiling height of a new floor, and what there is between it and the one beside it */
export const HEIGHTS = { clear: [2, 6], slab: [0.1, 0.8] };
export const LONGEST_NAME = 30;

const FRONTS = ['N', 'S', 'E', 'W'];
const SHAPES = ['straight', 'l', 'u', 'spiral'];
const WALLS = ['facade', 'partition', 'pillar', 'shaft', 'party-wall'];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

const mm = (n) => Math.round(n * 1000) / 1000;
const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isName = (x) => typeof x === 'string' && !!x.trim() && x.trim().length <= LONGEST_NAME;
const isNumbers = (x, n) => Array.isArray(x) && x.length === n && x.every(Number.isFinite);
const isStairs = (q) => q?.type === 'stairs';

/** Whether a change of a house is one of these, and not a measure of the outside */
export const isStorey = (c) => typeof c?.floor === 'string';
/** Whether it is on its own, neither over nor under the home */
const isApart = (e) => e.id !== 'home' && e.elevation === undefined;
/** The floors of a house, from the lowest to the highest */
export const storeys = (spaces) => Object.values(spaces).filter((e) => !isApart(e)).sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0));

/** The changes that count: a removal that has been undone does not, nor the one that undoes it */
export function standing(list) {
  const undone = new Set(list.filter((c) => c.floor === 'restore').map((c) => c.of));
  return list.filter((c, i) => c.floor !== 'restore' && !undone.has(i));
}
/** The floors that have been taken away and not put back: what is saved of them is kept */
export const goneFloors = (list) => standing(list).filter((c) => c.floor === 'remove').map((c) => c.id);

/** A floor without its stairs, and without what its proposals do with them */
function withoutStairs(e) {
  const ids = new Set(e.data.fixtures.filter(isStairs).map((q) => q.id));
  if (!ids.size && !e.proposals.some((p) => p.fixtures?.added?.some(isStairs))) return e;
  const reaches = (spot) => ids.has(spot?.fixture);
  const { measure } = e.data;
  return {
    ...e,
    data: { ...e.data, fixtures: e.data.fixtures.filter((q) => !isStairs(q)), ...(measure?.routes && { measure: { ...measure, routes: measure.routes.filter((r) => !reaches(r.from) && !reaches(r.to)) } }) },
    proposals: e.proposals.map((p) => (!p.fixtures ? p : {
      ...p,
      fixtures: {
        ...p.fixtures,
        ...(p.fixtures.added && { added: p.fixtures.added.filter((q) => !isStairs(q)) }),
        ...(p.fixtures.changes && { changes: Object.fromEntries(Object.entries(p.fixtures.changes).filter(([id]) => !ids.has(id))) }),
      },
    })),
  };
}

/** Whether a roof is over rooms of a floor, and not mostly over a porch or a wing below */
function covers({ rect: [a, b, c, d] }, data) {
  let n = 0;
  for (let i = 0; i < 25; i++) {
    const [x, z] = [a + ((c - a) * ((i % 5) + 0.5)) / 5, b + ((d - b) * (Math.floor(i / 5) + 0.5)) / 5];
    if (data.rooms.some((q) => isInside([x, z], q.polygon))) n++;
  }
  return n >= 10;
}
const isInside = ([px, pz], poly) => poly.reduce((n, p, i) => { const q = poly[(i + 1) % poly.length]; return p[1] > pz !== q[1] > pz && px < ((q[0] - p[0]) * (pz - p[1])) / (q[1] - p[1]) + p[0] ? !n : n; }, false);
/** Whether the rooms of a floor are under the slope of its roof, which is then as high as its ridge */
const isUnder = (data) => (data.pitchedRoofs ?? []).some((r) => r.shape !== 'flat' && r.eaves < data.clearHeight - 0.05 && r.ridge <= data.clearHeight + 0.05 && covers(r, data));
/** How high the ceilings of a floor are once there is another one over it */
export function flatHeight(data) {
  if (!isUnder(data)) return data.clearHeight;
  const flat = data.rooms.map((z) => z.ceiling).filter((h) => h < data.clearHeight - 0.05);
  return flat.length ? Math.max(...flat) : 2.5;
}
/** A roof that now rests over flat ceilings of another height, at least as high as them */
function lifted({ skylights, ...r }, by, ceiling, wasUnder) {
  const eaves = mm(Math.max(r.eaves + by, ceiling));
  return { ...r, eaves, ...(r.ridge !== undefined && { ridge: mm(r.ridge + eaves - r.eaves) }), ...(!wasUnder && skylights && { skylights }) };
}
/** The plan of a floor with some more of roofs and chimneys */
const roofed = (data, roofs, chimneys) => {
  const { pitchedRoofs: _, chimneys: _c, ...rest } = data;
  return { ...rest, ...(roofs.length && { pitchedRoofs: roofs }), ...(chimneys.length && { chimneys }) };
};
/** The roof of the floor that was the last one goes over the new one. What covers no room of it, such as that of a wing, stays. */
function roofUp(from, to) {
  const all = from.pitchedRoofs ?? [];
  // One that rests on no outer wall of the new floor stays too
  const goes = all.filter((r) => covers(r, to) && to.walls.some((m) => (m.type === 'facade' || m.type === 'pillar') && [0, 1].some((k) => Math.abs(m.rect[k] - r.rect[k]) < 0.02)));
  if (!goes.length) return { from, to };
  const stays = all.filter((r) => !goes.includes(r));
  const chimneys = from.chimneys ?? [];
  // Rooms under the slope: now they are those of the new floor, and those below get a flat ceiling
  if (isUnder(from)) {
    const flat = flatHeight(from);
    const ridge = Math.max(...goes.map((r) => r.ridge ?? r.eaves), to.clearHeight);
    return {
      from: roofed({
        ...from, clearHeight: flat, rooms: from.rooms.map((z) => (z.ceiling > flat ? { ...z, ceiling: flat } : z)),
        lights: from.lights.map((l) => (l.elevation > flat ? { ...l, elevation: mm(flat - 0.02) } : l)),
      }, stays, []),
      to: roofed({ ...to, clearHeight: mm(ridge) }, [...(to.pitchedRoofs ?? []), ...goes], chimneys),
    };
  }
  const by = to.clearHeight - from.clearHeight;
  const roofs = goes.map((r) => lifted(r, by, to.clearHeight, false));
  const shift = Math.max(...roofs.map((r, i) => r.eaves - goes[i].eaves));
  return { from: roofed(from, stays, []), to: roofed(to, [...(to.pitchedRoofs ?? []), ...roofs], chimneys.map((c) => ({ ...c, top: mm(c.top + shift) }))) };
}
/** And that of a floor that is taken away comes down over the one below */
function roofDown(from, to) {
  const all = from.pitchedRoofs ?? [];
  if (!all.length) return to;
  const by = to.clearHeight - from.clearHeight;
  const roofs = all.map((r) => lifted(r, by, to.clearHeight, isUnder(from)));
  const shift = roofs[0].eaves - all[0].eaves;
  return roofed(to, [...(to.pitchedRoofs ?? []), ...roofs], [...(to.chimneys ?? []), ...(from.chimneys ?? []).map((c) => ({ ...c, top: mm(c.top + shift) }))]);
}

const APPLY = {
  rename(spaces, { id, name }) {
    const e = spaces[id];
    if (!e) return spaces;
    return { ...spaces, [id]: { ...e, name, ...(storeys(spaces).length > 1 && !isApart(e) && { whole: name }) } };
  },
  add(spaces, { id, name, elevation, garage, data }) {
    const { home } = spaces;
    const top = storeys(spaces).at(-1);
    const r = { ...spaces };
    let its = data;
    // The roof goes over the new last floor
    if (elevation > (top.elevation ?? 0)) {
      const { from, to } = roofUp(top.data, data);
      r[top.id] = { ...top, data: from };
      its = to;
    }
    const bare = bareStyle(data.rooms.map((z) => z.id), data.terraces.map((z) => z.id));
    const { style } = home;
    r[id] = {
      id, name, title: home.title, current: home.current, whole: name, elevation, ...(garage && { garage: true }), data: its,
      // Empty inside, in cement, and outside as the rest of the home
      style: { ...bare, ...(style && { joinery: style.joinery, facade: style.facade, ...(style.roof && { roof: style.roof }), materials: { ...style.materials, ...bare.materials } }) },
      layout: { id, name: '', furniture: [] }, derived: [],
      // The designs of the whole house say which one is on in every floor
      proposals: (home.proposals ?? []).filter((p) => p.house).map(({ id: design, name: called, reason }) => ({ id: design, name: called, reason, base: id, house: true })),
    };
    return r;
  },
  remove(spaces, { id }) {
    const e = spaces[id];
    if (!e || id === 'home') return spaces;
    const { [id]: _, ...r } = spaces;
    if (isApart(e)) return r;
    const all = storeys(spaces);
    const i = all.indexOf(e);
    const [below, above] = [all[i - 1], all[i + 1]];
    const at = e.elevation ?? 0;
    // The stairs that got to it go with it
    if (below) r[below.id] = withoutStairs(r[below.id]);
    // The roof comes down to the floor that is now the last one
    if (!above && below) r[below.id] = { ...r[below.id], data: roofDown(e.data, r[below.id].data) };
    // Those further from the floor you arrive at come that much closer
    if (above && at > 0) for (const q of all.slice(i + 1)) r[q.id] = { ...r[q.id], elevation: mm(q.elevation - (above.elevation - at)) };
    if (below && at < 0) for (const q of all.slice(0, i)) r[q.id] = { ...r[q.id], elevation: mm(q.elevation + ((above?.elevation ?? 0) - at)) };
    return r;
  },
  stairs(spaces, { id, stairs }) {
    const e = spaces[id];
    return e ? { ...spaces, [id]: { ...e, data: { ...e.data, fixtures: [...e.data.fixtures, stairs] } } } : spaces;
  },
};

/** The spaces after one change. Putting a floor back is not one of them: it is in `standing`. */
export const storeyWith = (spaces, c) => (Object.hasOwn(APPLY, c.floor) ? APPLY[c.floor](spaces, c) : spaces);

/** Whether a change read from `homes.json` can be applied */
export const isStoreyChange = (c) => c?.floor === 'restore' ? Number.isInteger(c.of)
  : c?.floor === 'add' ? ID.test(c.id) && isName(c.name) && Number.isFinite(c.elevation) && isObject(c.data) && Array.isArray(c.data.rooms) && Array.isArray(c.data.walls)
    : c?.floor === 'rename' ? ID.test(c.id) && isName(c.name)
      : c?.floor === 'stairs' ? ID.test(c.id) && isObject(c.stairs)
        : c?.floor === 'remove' && ID.test(c.id);

/** The names of the floors and garages of a house after its changes, `{ id, name }`, with those taken away marked as `gone` */
export function namesAfter(spaces, list) {
  const r = new Map(spaces.map(({ id, name }) => [id, { id, name }]));
  for (const c of standing(list)) {
    if (c.floor === 'add') r.set(c.id, { id: c.id, name: c.name });
    else if (c.floor === 'rename' && r.has(c.id)) r.set(c.id, { ...r.get(c.id), name: c.name });
    else if (c.floor === 'remove' && r.has(c.id)) r.set(c.id, { ...r.get(c.id), gone: true });
  }
  return [...r.values()];
}

/**
 * Which removal can be undone: the last one, while nothing else has changed the outside of the home since, besides names. Its place in the
 * list, or -1.
 */
export function restorable(list) {
  const left = standing(list);
  for (let i = left.length - 1; i >= 0; i--) {
    if (left[i].floor === 'remove') return list.indexOf(left[i]);
    if (left[i].floor !== 'rename') break;
  }
  return -1;
}

/** A name for something new that nothing is called, nor has been */
const unused = (prefix, taken) => {
  let n = 1;
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
};

/**
 * The plan of a new floor, as the web has drawn it from the one beside it, with only what is of a plan and with names of its own. Null if
 * something in it is not right.
 */
function planOfNew(data, id, clearHeight, underground) {
  if (!isObject(data)) return null;
  const { rooms, walls, lights = [], framing, map, slab, roof, site, neighbours = [] } = data;
  if (![rooms, walls, lights, slab, roof, neighbours].every(Array.isArray) || !rooms.length || !isObject(framing) || !isObject(site) || !isNumbers(map, 4)) return null;
  if (![...slab, ...roof].every((r) => isNumbers(r, 4))) return null;
  const called = (x) => `${id}-${x}`.slice(0, 64);
  const isZone = (z) => isObject(z) && ID.test(z.id) && typeof z.name === 'string' && Number.isFinite(z.surface) && Array.isArray(z.polygon) && z.polygon.length > 2 && z.polygon.every((p) => isNumbers(p, 2)) && isNumbers(z.view?.pos, 2) && isNumbers(z.view?.lookAt, 2);
  const isHole = (h) => isObject(h) && ID.test(h.id) && typeof h.type === 'string' && [h.from, h.to, h.sill, h.lintel].every(Number.isFinite);
  if (!rooms.every(isZone) || !walls.every((m) => isObject(m) && ID.test(m.id) && WALLS.includes(m.type) && isNumbers(m.rect, 4) && (m.openings ?? []).every(isHole))) return null;
  if (!lights.every((l) => isObject(l) && ID.test(l.id) && Array.isArray(l.points) && l.points.every((p) => isNumbers(p, 2)))) return null;
  const names = new Map(rooms.map((z) => [z.id, called(z.id)]));
  return {
    ...(underground && { underground: true }), clearHeight, map, site, framing, slab, roof, neighbours, entrance: names.get(data.entrance) ?? names.values().next().value,
    rooms: rooms.map(({ from: _, lightsWith, ...z }) => ({ ...z, id: names.get(z.id), ceiling: clearHeight, ...(names.has(lightsWith) && { lightsWith: names.get(lightsWith) }) })),
    // The curve goes with its name, which a room can have in its outline
    // What was higher up than the new ceiling is lowered, and what does not fit is left out
    walls: walls.map((m) => ({
      ...m, id: called(m.id),
      ...(m.openings && { openings: m.openings.map((h) => ({ ...h, id: called(h.id), lintel: mm(Math.min(h.lintel, clearHeight - 0.05)) })).filter((h) => h.lintel - h.sill > 0.25) }),
    })),
    lights: lights.map((l) => ({ ...l, id: called(l.id), room: names.get(l.room) ?? names.values().next().value, elevation: mm(clearHeight - 0.02) })),
    terraces: [], fixtures: [], bulkheads: [], railings: [], dividers: [],
  };
}

/** The staircase asked for, with only what says what it is like. Null if it is not one. */
function stairsAsked(x, e, taken) {
  if (!isObject(x) || !isNumbers(x.rect, 4) || !FRONTS.includes(x.front) || !SHAPES.includes(x.shape ?? 'straight')) return null;
  const [a, b, c, d] = x.rect.map(mm);
  if (!(c - a >= 0.5 && d - b >= 0.5 && c - a <= 20 && d - b <= 20)) return null;
  const middle = [(a + c) / 2, (b + d) / 2];
  const room = [...e.data.rooms, ...e.data.terraces].find((z) => isInside(middle, z.polygon));
  if (!room) return null;
  return { id: unused('stairs', taken), type: 'stairs', room: room.id, rect: [a, b, c, d], front: x.front, ...(x.shape && x.shape !== 'straight' && { shape: x.shape }), ...(x.toward === 'left' && { toward: 'left' }) };
}

/**
 * The change to add to the list for what is asked, in a house that has `spaces` after `list`. `{ why }` if it cannot be: `floor` (there is no
 * such floor), `home` (the one you arrive at stays), `name`, `height`, `plan` (the new one is not right), `stairs` or `late` (something else
 * has changed since that floor was taken away).
 */
export function changeFor(spaces, list, asked) {
  if (!isObject(asked)) return { why: 'floor' };
  const no = (why) => ({ why });
  const everUsed = new Set([...Object.keys(spaces), ...list.map((c) => c.id).filter(Boolean), 'whole', 'home', 'garage']);
  if (asked.floor === 'restore') {
    const of = restorable(list);
    return of < 0 ? no('late') : { floor: 'restore', of };
  }
  if (asked.floor === 'add') {
    const { where, name, clearHeight, slab, garage, data } = asked;
    if (!['above', 'below'].includes(where)) return no('floor');
    if (!isName(name)) return no('name');
    const within = (n, [least, most]) => Number.isFinite(n) && n >= least && n <= most;
    if (!within(clearHeight, HEIGHTS.clear) || !within(slab, HEIGHTS.slab)) return no('height');
    const all = storeys(spaces);
    const beside = where === 'above' ? all.at(-1) : all[0];
    const elevation = mm((beside.elevation ?? 0) + (where === 'above' ? flatHeight(beside.data) + slab : -(clearHeight + slab)));
    const id = unused('floor', everUsed);
    const plan = planOfNew(data, id, mm(clearHeight), elevation < 0);
    return plan ? { floor: 'add', id, name: name.trim(), elevation, ...(garage === true && { garage: true }), data: plan } : no('plan');
  }
  const e = Object.hasOwn(spaces, asked.id) ? spaces[asked.id] : null;
  if (!e) return no('floor');
  if (asked.floor === 'rename') return isName(asked.name) ? { floor: 'rename', id: e.id, name: asked.name.trim() } : no('name');
  // Its name, to offer to put it back
  if (asked.floor === 'remove') return e.id === 'home' ? no('home') : { floor: 'remove', id: e.id, name: e.name };
  if (asked.floor === 'stairs') {
    const all = storeys(spaces);
    if (!all[all.indexOf(e) + 1] || isApart(e)) return no('floor');
    const taken = new Set([...Object.values(spaces).flatMap((q) => q.data.fixtures.map((x) => x.id)), ...list.flatMap((c) => c.stairs?.id ?? [])]);
    const stairs = stairsAsked(asked.stairs, e, taken);
    return stairs ? { floor: 'stairs', id: e.id, stairs } : no('stairs');
  }
  return no('floor');
}
