// Putting right a measure of the outside of a home: an outer wall goes some centimetres further in or out, in the home and in all that has been
// drawn on it. The server and the web use it, so that what is announced before is what is done.
import { drawnHome, drawnSpace, isDrawing } from './drawn.mjs';

/** How far something can be from a wall and still be against it, in metres */
const AGAINST = 0.06;
/** The faces of a room can be a hair away from those of its walls */
const HAIR = 0.02;
/** What is further than this over the floor and inside something that moves is on top of it */
const ON_TOP = 0.3;
/** A terrace goes with its wall with what is up to this far around it: its railing and its own walls */
const AROUND = 0.3;
/** The most that can be put right in one go, in metres */
export const MOST = 1;
const SMALLEST_ROOM = 0.5;

const mm = (n) => Math.round(n * 1000) / 1000;
const near = (a, b, slack = 0.003) => Math.abs(a - b) < slack;
const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isRect = (r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite);
const mapped = (x, f) => (isObject(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, f(y, k)])) : x);

/** Which coordinate goes along a wall: 0 is x, 1 is z */
const along = ({ rect: [a, b, c, d] }) => (c - a >= d - b ? 0 : 1);
function inside([x, z], poly) {
  let r = false;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (p[1] > z !== q[1] > z && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0]) r = !r;
  });
  return r;
}
const area = (poly) => Math.abs(poly.reduce((n, p, i) => { const q = poly[(i + 1) % poly.length]; return n + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const boxOf = (poly) => [Math.min(...poly.map((p) => p[0])), Math.min(...poly.map((p) => p[1])), Math.max(...poly.map((p) => p[0])), Math.max(...poly.map((p) => p[1]))];
const grown = (r, n) => [r[0] - n, r[1] - n, r[2] + n, r[3] + n];
const within = (r, s) => r[0] >= s[0] && r[1] >= s[1] && r[2] <= s[2] && r[3] <= s[3];
const overlap = (r, s, k) => Math.min(r[k + 2], s[k + 2]) - Math.max(r[k], s[k]);

/** Which side of an outer wall is outside: 1 if it is the one with the greater coordinates, -1 if it is the other one, or 0 if it is not an outer wall */
function outerSide(v, m) {
  if (m.arc || m.type === 'pillar' || m.type === 'shaft') return 0;
  const k = along(m);
  const o = 1 - k;
  const rooms = v.rooms.filter((z) => !z.shared);
  const [low, high] = [m.rect[o] - 0.06, m.rect[o + 2] + 0.06].map((c) => {
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const u = m.rect[k] + ((i + 0.5) * (m.rect[k + 2] - m.rect[k])) / 40;
      const p = k ? [c, u] : [u, c];
      if (rooms.some((z) => inside(p, z.polygon))) n++;
    }
    return n;
  });
  return low && !high ? 1 : high && !low ? -1 : 0;
}

/** The pieces of outer wall in line with one, one after another */
function runOf(v, m, side) {
  const k = along(m);
  const o = 1 - k;
  const run = [m];
  for (let i = 0; i < run.length; i++) for (const q of v.walls) {
    if (run.includes(q) || q.arc || along(q) !== k || !near(q.rect[o], m.rect[o]) || !near(q.rect[o + 2], m.rect[o + 2]) || outerSide(v, q) !== side) continue;
    if (near(q.rect[k], run[i].rect[k + 2]) || near(q.rect[k + 2], run[i].rect[k])) run.push(q);
  }
  return run;
}

/** What moves on a floor if that wall does: the stretch of wall, with the corners it makes, and the terraces that go with it */
function stretchOf(v, m, side) {
  const k = along(m);
  const o = 1 - k;
  const run = runOf(v, m, side);
  const [low, high] = [m.rect[o], m.rect[o + 2]];
  const outer = side > 0 ? high : low;
  const rect = [...m.rect];
  rect[k] = Math.min(...run.map((q) => q.rect[k]));
  rect[k + 2] = Math.max(...run.map((q) => q.rect[k + 2]));
  const ends = [rect[k], rect[k + 2]];
  for (const u of v.walls) {
    if (run.includes(u) || u.arc || along(u) === k) continue;
    if (!near(u.rect[o], low) && !near(u.rect[o + 2], high)) continue;
    if (near(u.rect[k + 2], ends[0])) rect[k] = Math.min(rect[k], u.rect[k]);
    if (near(u.rect[k], ends[1])) rect[k + 2] = Math.max(rect[k + 2], u.rect[k + 2]);
  }
  const beyond = (r) => (side > 0 ? r[o] > outer - HAIR : r[o + 2] < outer + HAIR);
  const carries = v.terraces.map((z) => boxOf(z.polygon)).filter((r) => beyond(r) && near(side > 0 ? r[o] : r[o + 2], outer, AROUND) && overlap(r, rect, k) > HAIR)
    .map((r) => {
      const all = grown(r, AROUND);
      all[side > 0 ? o : o + 2] = outer;
      return all;
      // One that is also against another part of the home stays, and is that much longer or shorter
    }).filter((r) => !v.walls.some((q) => !run.includes(q) && overlap(q.rect, r, 0) > HAIR && overlap(q.rect, r, 1) > HAIR && !within(q.rect, grown(r, HAIR))));
  return { rect: rect.map(mm), ...(carries.length && { carries: carries.map((r) => r.map(mm)) }) };
}

/** The floors drawn one over another, whose outer walls go up together. A garage on its own has its own. */
const isApart = (e) => e.id !== 'home' && e.elevation === undefined;

/**
 * What it is to put an outer wall some metres further out, or in if `out` is negative. `spaces` are those of the house, by id. Null if it
 * is not one of its outer walls, or is curved. The same wall on other floors goes with it.
 */
export function correctionOf(spaces, space, wall, out) {
  const own = spaces[space];
  const m = own?.data.walls.find((q) => q.id === wall);
  const side = m ? outerSide(own.data, m) : 0;
  if (!side || !Number.isFinite(out) || Math.abs(out) > MOST || near(out, 0, 0.0005)) return null;
  const k = along(m);
  const o = 1 - k;
  const first = stretchOf(own.data, m, side);
  const floors = { [space]: first };
  if (!isApart(own)) for (const e of Object.values(spaces)) {
    if (e.id === space || isApart(e)) continue;
    const face = side > 0 ? o + 2 : o;
    const q = e.data.walls.find((w) => !w.arc && along(w) === k && near(w.rect[face], m.rect[face], HAIR) && overlap(w.rect, first.rect, k) > 0.1 && outerSide(e.data, w) === side);
    if (q) floors[e.id] = stretchOf(e.data, q, side);
  }
  return { axis: o, side, by: mm(out * side), floors };
}

/** How each kind of thing moves with a stretch of wall */
function movesOf({ axis: o, side, by }, { rect, carries = [] }) {
  const k = 1 - o;
  const [low, high] = [rect[o], rect[o + 2]];
  const inner = side > 0 ? low : high;
  /** How far inside the wall gets to */
  const swept = Math.max(0, -by * side);
  const isCarried = (p) => carries.some((r) => p[0] >= r[0] - HAIR && p[0] <= r[2] + HAIR && p[1] >= r[1] - HAIR && p[1] <= r[3] + HAIR);
  const moved = (p) => {
    const q = [...p];
    q[o] = mm(q[o] + by);
    return q;
  };
  const inBand = (c) => c > low - HAIR && c < high + HAIR;
  const beside = (u) => u > rect[k] - HAIR && u < rect[k + 2] + HAIR;
  /** A corner of an outline */
  const vertex = (p) => (isPoint(p) && (isCarried(p) || (inBand(p[o]) && beside(p[k]))) ? moved(p) : p);
  /** Whether a side of an outline is on the wall, along it. One that only touches its corner is not. */
  const onWall = (p, q) => {
    const [a, b] = [Math.min(p[k], q[k]), Math.max(p[k], q[k])];
    return near(p[o], q[o], HAIR) && inBand(p[o]) && b - a > HAIR && Math.min(b, rect[k + 2]) - Math.max(a, rect[k]) > (b - a) / 2;
  };
  /** An outline, or a line that is not closed, with the sides that are on the wall further on */
  const outline = (all, closed = true) => all.map((p, i) => {
    if (isCarried(p)) return moved(p);
    const beside = [all[i - 1] ?? (closed ? all.at(-1) : undefined), all[i + 1] ?? (closed ? all[0] : undefined)];
    if (beside.some((q) => q && onWall(p, q))) return moved(p);
    // The end of a railing at the middle of the wall
    return !closed && inBand(p[o]) && p[k] > rect[k] + HAIR && p[k] < rect[k + 2] - HAIR ? moved(p) : p;
  });
  /** What is in a place, and only moves if the wall gets to it */
  const spot = (p) => {
    if (!isPoint(p)) return p;
    if (isCarried(p)) return moved(p);
    const reach = swept + AGAINST;
    const hit = beside(p[k]) && (side > 0 ? p[o] > inner - reach && p[o] < high + AGAINST : p[o] < inner + reach && p[o] > low - AGAINST);
    return hit ? moved(p) : p;
  };
  /** What reaches the wall with one of its sides, and is that much longer or shorter */
  const edges = (r) => {
    if (!isRect(r)) return r;
    if (carries.some((c) => within(r, grown(c, HAIR)))) return shifted(r);
    const long = r[k + 2] - r[k];
    const common = Math.min(r[k + 2], rect[k + 2]) - Math.max(r[k], rect[k]);
    if (long > HAIR ? common < Math.min(long / 2, long - HAIR) : !beside(r[k])) return r;
    const q = [...r];
    for (const i of [o, o + 2]) if (inBand(r[i])) q[i] = mm(r[i] + by);
    return q;
  };
  const shifted = (r) => {
    const q = [...r];
    q[o] = mm(q[o] + by);
    q[o + 2] = mm(q[o + 2] + by);
    return q;
  };
  /** Whether what takes up that rectangle goes with the wall without changing size */
  const goes = (r) => {
    if (isCarried([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2])) return true;
    if (overlap(r, rect, k) < HAIR && !(r[k + 2] - r[k] < HAIR && beside(r[k]))) return false;
    return side > 0 ? r[o + 2] > inner - swept - AGAINST && r[o] < high + AGAINST : r[o] < inner + swept + AGAINST && r[o + 2] > low - AGAINST;
  };
  return { vertex, outline, spot, edges, goes, moved, shifted };
}

/** What a piece of furniture takes up, straight or not */
function plotOf({ center: [x, z], size, turn = 0 }) {
  const [w, d] = Array.isArray(size) ? size : [0.08, 0.08];
  const a = (turn * Math.PI) / 180;
  const [s, c] = [Math.abs(Math.sin(a)), Math.abs(Math.cos(a))];
  const [x1, z1] = [(w * c + d * s) / 2, (w * s + d * c) / 2];
  return [x - x1, z - z1, x + x1, z + z1];
}
const isOn = ({ center: [x, z], y }, r) => y > ON_TOP && x > r[0] && x < r[2] && z > r[1] && z < r[3];

const FLAT = ['slab', 'roof', 'excluded'];
const LINES = ['railings', 'dividers'];

/** The home with its wall in another place, and what is fixed to it */
function homeWith(v, c, floor) {
  const at = movesOf(c, floor);
  const { axis: o, by, side } = c;
  const zone = (z) => {
    const polygon = at.outline(z.polygon);
    if (polygon.every((p, i) => p === z.polygon[i])) return z;
    const more = area(polygon) - area(z.polygon);
    const view = z.view && { ...z.view, pos: at.spot(z.view.pos), lookAt: at.spot(z.view.lookAt) };
    return { ...z, polygon, ...(Number.isFinite(z.surface) && { surface: Math.round((z.surface + more) * 100) / 100 }), ...(view && { view }), ...(z.label && { label: at.spot(z.label) }) };
  };
  const walls = v.walls.map((m) => {
    if (m.arc) return m;
    const rect = at.edges(m.rect);
    // One of a terrace that goes along takes its openings with it
    const all = by !== 0 && along(m) === o && near(rect[o] - m.rect[o], by) && near(rect[o + 2] - m.rect[o + 2], by);
    return { ...m, rect, ...(all && m.openings && { openings: m.openings.map((h) => ({ ...h, from: mm(h.from + by), to: mm(h.to + by) })) }) };
  });
  const gone = new Set();
  const fixtures = v.fixtures.map((q) => {
    if (!isRect(q.rect) || !at.goes(q.rect)) return q;
    gone.add(q.id);
    return { ...q, rect: at.shifted(q.rect) };
  });
  // What was built in and is now pieces, as the web has it, goes as the fixtures do
  const converted = v.converted?.map((q) => (at.goes(q.rect) ? { ...q, rect: at.shifted(q.rect) } : q));
  // A strip of a few centimetres along the wall goes with it. One that crosses the room gets to it.
  const body = (r) => (r[o + 2] - r[o] < 1 ? (at.goes(r) ? at.shifted(r) : r) : at.edges(r));
  const map = v.map && [...v.map];
  if (map && by * side > 0) map[side > 0 ? o + 2 : o] = mm(map[side > 0 ? o + 2 : o] + by);
  return {
    ...v, walls, fixtures, ...(converted && { converted }), ...(map && { map }),
    rooms: v.rooms.map(zone), terraces: v.terraces.map(zone),
    ...(v.framing && { framing: { ...v.framing, outline: v.framing.outline.map(at.vertex) } }),
    ...Object.fromEntries(FLAT.filter((k) => v[k]).map((k) => [k, v[k].map(at.edges)])),
    ...Object.fromEntries(LINES.filter((k) => v[k]).map((k) => [k, v[k].map((l) => at.outline(l, false))])),
    ...(v.bounds && { bounds: v.bounds.map((l) => at.outline(l)) }),
    ...(v.bulkheads && { bulkheads: v.bulkheads.map((q) => ({ ...q, rect: body(q.rect) })) }),
    ...(v.pitchedRoofs && { pitchedRoofs: v.pitchedRoofs.map((q) => ({ ...q, rect: at.edges(q.rect) })) }),
    ...(v.lights && { lights: v.lights.map((l) => ({ ...l, points: l.fixture ? (gone.has(l.fixture) ? l.points.map(at.moved) : l.points) : l.points.map(at.spot) })) }),
  };
}

/** What a plan or a proposal changes in the home. `fixtures`: those of the home, for what it does not say of them. */
function planWith(plan, at, { walls = [] } = {}) {
  if (!isObject(plan)) return plan;
  const r = { ...plan };
  if (r.walls) r.walls = mapped(r.walls, (m) => (m?.rect ? { ...m, rect: at.edges(m.rect) } : m));
  if (r.limits) r.limits = mapped(r.limits, (l) => (l?.line ? { ...l, line: at.edges(l.line) } : l));
  if (r.openings) r.openings = mapped(r.openings, (h, id) => {
    const wall = walls.find((m) => m.id === h?.wall || m.openings?.some((x) => x.id === id));
    const to = wall && !wall.arc && at.edges(wall.rect);
    const k = wall && along(wall);
    const d = to ? to[k] - wall.rect[k] : 0;
    if (!d || !near(d, to[k + 2] - wall.rect[k + 2])) return h;
    return { ...h, ...(Number.isFinite(h.from) && { from: mm(h.from + d) }), ...(Number.isFinite(h.to) && { to: mm(h.to + d) }) };
  });
  for (const k of ['fixtures', 'changes']) if (r[k]) r[k] = mapped(r[k], (q) => (isRect(q?.rect) && at.goes(q.rect) ? { ...q, rect: at.shifted(q.rect) } : q));
  if (Array.isArray(r.added)) r.added = r.added.map((q) => (isRect(q?.rect) && at.goes(q.rect) ? { ...q, rect: at.shifted(q.rect) } : q));
  if (r.lights) r.lights = mapped(r.lights, (l) => mapped(l, at.spot));
  if (r.points) r.points = mapped(r.points, (p) => (isPoint(p?.center) ? { ...p, center: at.goes(plotOf(p)) ? at.moved(p.center) : p.center } : p));
  if (r.rooms) r.rooms = mapped(r.rooms, (z) => (z?.at ? { ...z, at: at.spot(z.at) } : z));
  return r;
}

/** Which pieces go with the wall, with what is on top of them. Those of an element that was built in, in `whole`, go all together or not at all. */
function carried(pieces, fixtures, at, whole = []) {
  const plots = pieces.map((m) => [m, plotOf(m)]);
  const built = new Map(whole.map((q) => [q.id, at.goes(q.rect)]));
  const going = new Set(plots.filter(([m, r]) => built.get(m.was) ?? at.goes(r)).map(([m]) => m));
  const under = [...fixtures.filter((q) => isRect(q.rect) && at.goes(q.rect)).map((q) => q.rect), ...plots.filter(([m]) => going.has(m)).map(([, r]) => r)];
  for (const m of pieces) if (!going.has(m) && !built.has(m.was) && under.some((r) => isOn(m, r))) going.add(m);
  return going;
}
const placedOf = (list, sizeOf) => list.filter((m) => isPoint(m?.center)).map((m) => ({ ...m, size: m.size ?? sizeOf(m.from) }));

/**
 * The part of a design that is of one floor. `e` is that floor as it was: its home, its layout and its proposals. `sizeOf` says how big a piece of the
 * catalogue is, by its id.
 */
function partWith(x, c, e, sizeOf) {
  const floor = c.floors[e.id];
  if (!floor || !isObject(x)) return x;
  const at = movesOf(c, floor);
  const r = { ...x };
  if (r.plan) r.plan = planWith(r.plan, at, e.data);
  const own = new Map([...e.layout.furniture, ...e.proposals.flatMap((p) => p.added ?? []), ...['added', 'lost'].flatMap((k) => (Array.isArray(r[k]) ? r[k] : []))].map((m) => [m?.id, m]));
  const changes = Object.entries(isObject(r.furniture) ? r.furniture : {}).filter(([, q]) => isPoint(q?.center)).map(([id, q]) => ({ ...own.get(id), ...q, id }));
  const added = ['added', 'lost'].flatMap((k) => (Array.isArray(r[k]) ? r[k] : []));
  // What stands on a worktop does so where the design has it
  const fixtures = e.data.fixtures.map((q) => ({ ...q, ...x.plan?.fixtures?.[q.id] }));
  const moved = new Map(added.map((m) => [m?.id, x.furniture?.[m?.id]]));
  const pieces = placedOf([...changes, ...added.filter((m) => !isPoint(moved.get(m?.id)?.center)), ...e.layout.furniture.filter((m) => !changes.some((q) => q.id === m.id))], sizeOf);
  const going = new Set([...carried(pieces, fixtures, at)].map((m) => m.id));
  if (isObject(r.furniture)) r.furniture = mapped(r.furniture, (q, id) => (isPoint(q?.center) && going.has(id) ? { ...q, center: at.moved(q.center) } : q));
  for (const k of ['added', 'lost']) if (Array.isArray(r[k])) r[k] = r[k].map((m) => (isPoint(m?.center) && going.has(m.id) ? { ...m, center: at.moved(m.center) } : m));
  return r;
}

/** Whether the files of the home still have that wall where it was. If they have been prepared again with the right measure, there is nothing to put right. */
const isStillThere = (v, c, { rect }) => v.walls.some((m) => !m.arc && along(m) === 1 - c.axis && near(m.rect[c.axis], rect[c.axis]) && near(m.rect[c.axis + 2], rect[c.axis + 2]) && overlap(m.rect, rect, 1 - c.axis) > HAIR);

/** A space of the house, with its plan, its layout and its proposals, once a measure has been put right */
export function spaceWith(e, c) {
  if (isDrawing(c)) return c.space === e.id ? drawnSpace(e, c) : e;
  const floor = c.floors[e.id];
  if (!floor || !isStillThere(e.data, c, floor)) return e;
  const at = movesOf(c, floor);
  const going = new Set([...carried(placedOf(e.layout.furniture, () => undefined), [...e.data.fixtures, ...(e.data.converted ?? [])], at, e.data.converted)].map((m) => m.id));
  const own = new Map(e.layout.furniture.map((m) => [m.id, m]));
  const withPieces = (d) => {
    const added = placedOf(d.added ?? [], () => undefined);
    const changed = d.base ? Object.entries(d.furniture ?? {}).filter(([, q]) => isPoint(q?.center)).map(([id, q]) => ({ ...own.get(id), ...q, id })) : [];
    const go = new Set([...carried([...added, ...changed], e.data.fixtures, at)].map((m) => m.id));
    return {
      ...d, ...(d.fixtures && { fixtures: planWith(d.fixtures, at, e.data) }),
      ...(d.added && { added: d.added.map((m) => (go.has(m.id) ? { ...m, center: at.moved(m.center) } : m)) }),
      ...(d.base && d.furniture && { furniture: mapped(d.furniture, (q, id) => (go.has(id) && isPoint(q?.center) ? { ...q, center: at.moved(q.center) } : q)) }),
    };
  };
  const layout = { ...withPieces(e.layout), furniture: e.layout.furniture.map((m) => (going.has(m.id) ? { ...m, center: at.moved(m.center) } : m)) };
  return { ...e, data: homeWith(e.data, c, floor), layout, proposals: e.proposals.map(withPieces) };
}
/** Only the home of a space, with all that has been put right */
export const homeAs = (id, data, list) => list.reduce((v, c) => {
  if (isDrawing(c)) return c.space === id ? drawnHome(v, c) : v;
  return c.floors[id] && isStillThere(v, c, c.floors[id]) ? homeWith(v, c, c.floors[id]) : v;
}, data);
/** All the spaces of a house */
export const spacesWith = (spaces, c) => Object.fromEntries(Object.entries(spaces).map(([id, e]) => [id, spaceWith(e, c)]));

/** A saved design or plan once a measure has been put right. `spaces` are those of the house before. */
export function savedWith(x, c, spaces, sizeOf) {
  // Drawing the home again does not move what is saved
  if (!isObject(x) || isDrawing(c)) return x;
  if (isObject(x.floors)) return { ...x, floors: mapped(x.floors, (part, id) => (!spaces[id] ? part : x.kind === 'plan' ? partWith({ plan: part }, c, spaces[id], sizeOf).plan : partWith(part, c, spaces[id], sizeOf))) };
  const e = spaces[typeof x.space === 'string' ? x.space : 'home'];
  return e ? partWith(x, c, e, sizeOf) : x;
}

/** Whether a wall that ends at the one of an opening is in front of it */
const covered = (m, h, k, walls) => walls.some((q) => q !== m && !q.arc && along(q) !== k && q.rect[k] < h.to - HAIR && q.rect[k + 2] > h.from + HAIR && overlap(grown(q.rect, HAIR), m.rect, 1 - k) > 0);
/** Why a home cannot have its wall there: `openings` that are left out of their wall, `rooms` with no space left, or `walls` one on top of another. Nothing if it can. */
export function wrongWith(spaces, c) {
  for (const [id, before] of Object.entries(spaces)) {
    if (!c.floors[id]) continue;
    const e = spaceWith(before, c);
    const { walls, rooms } = e.data;
    for (const m of walls) {
      const k = along(m);
      if (!m.arc && (m.rect[2] - m.rect[0] < 0.01 || m.rect[3] - m.rect[1] < 0.01)) return { why: 'walls' };
      for (const h of m.openings ?? []) if (!m.arc && (h.from < m.rect[k] - 0.003 || h.to > m.rect[k + 2] + 0.003 || covered(m, h, k, walls))) return { why: 'openings', name: h.name ?? h.id };
    }
    const on = (list) => list.flatMap((m, i) => list.slice(i + 1).filter((q) => !m.arc && !q.arc && overlap(m.rect, q.rect, 0) > HAIR && overlap(m.rect, q.rect, 1) > HAIR).map((q) => `${m.id} ${q.id}`));
    const was = new Set(on(before.data.walls));
    if (on(walls).some((x) => !was.has(x))) return { why: 'walls' };
    const curve = before.data.walls.some((m) => m.arc && overlap(grown(m.rect, HAIR), c.floors[id].rect, 0) > 0 && overlap(grown(m.rect, HAIR), c.floors[id].rect, 1) > 0);
    if (curve) return { why: 'curve' };
    for (const z of rooms) if (!z.shared && area(z.polygon) < SMALLEST_ROOM) return { why: 'rooms', name: z.name };
  }
  return null;
}
