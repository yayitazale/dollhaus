// Curved walls: works out what the files of a home leave unsaid about them, before anyone uses its plan.

/** How far the straight pieces a curve is drawn with may be from it, in metres */
const SAG = 0.0015;
/** How far from a face of the wall the ends of a curve in an outline may be */
const NEAR = 0.012;
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const round = (n) => Math.round(n * 1e5) / 1e5;

/** Whether an arc says all it has to */
export const isArc = (a) => !!a && isPoint(a.center) && [a.inner, a.outer, a.from, a.to].every(Number.isFinite) && a.inner > 0.05 && a.outer > a.inner && a.to > a.from && a.to - a.from <= 360;

const rad = (degrees) => (degrees * Math.PI) / 180;
/** Angles are like the turn of an item: 0 is down the plan, 90 to the right */
const at = ({ center: [x, z] }, r, degrees) => [round(x + r * Math.sin(rad(degrees))), round(z + r * Math.cos(rad(degrees)))];

/** Rectangle a curved wall fits in */
export function envelope(a) {
  const angles = [a.from, a.to];
  for (let g = Math.ceil(a.from / 90) * 90; g < a.to; g += 90) angles.push(g);
  const points = angles.flatMap((g) => [at(a, a.inner, g), at(a, a.outer, g)]);
  const [xs, zs] = [points.map((p) => p[0]), points.map((p) => p[1])];
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

/** Angle of a point on an arc, or null if the arc does not reach it */
function angleOn(a, [x, z], slack) {
  const g = (Math.atan2(x - a.center[0], z - a.center[1]) * 180) / Math.PI;
  for (let k = Math.floor((a.from - g) / 360); k <= Math.ceil((a.to - g) / 360); k++) {
    const h = g + 360 * k;
    if (h >= a.from - slack && h <= a.to + slack) return Math.min(a.to, Math.max(a.from, h));
  }
  return null;
}

/** The points between two that follow a curved wall */
function between(p, q, wall, where) {
  const a = wall.arc;
  const off = (point, r) => Math.abs(Math.hypot(point[0] - a.center[0], point[1] - a.center[1]) - r);
  const r = [a.inner, a.outer].find((k) => off(p, k) < NEAR && off(q, k) < NEAR);
  if (!r) throw new Error(`${where} follows the wall “${wall.id}” from [${p}] to [${q}], and both have to be on the same face of it: ${a.inner} m or ${a.outer} m from its centre, [${a.center}]`);
  const slack = (NEAR / r) * 60;
  let [from, to] = [angleOn(a, p, slack), angleOn(a, q, slack)];
  if (from === null || to === null) throw new Error(`${where} follows the wall “${wall.id}” from [${p}] to [${q}], and that wall does not reach one of them: it goes from ${a.from} to ${a.to} degrees`);
  // On a whole circle there are two ways to go: the angles always grow
  if (a.to - a.from === 360 && to <= from + 1e-6) to += 360;
  const step = (a.to - a.from) / a.steps;
  const marks = [];
  for (let i = 0; i <= 2 * a.steps; i++) {
    const g = a.from + i * step;
    // One that is almost on an end would only leave a tiny piece
    if (g > Math.min(from, to) + step * 0.02 && g < Math.max(from, to) - step * 0.02) marks.push(g);
  }
  if (from > to) marks.reverse();
  return marks.map((g) => at(a, r, g));
}

/** An outline with the points of the curves it names: `[[0, 0], [2, 0], "bow", [0, 2]]` follows the wall `bow` from the second point to the third */
function followed(polygon, curved, where) {
  if (!Array.isArray(polygon) || !polygon.some((p) => typeof p === 'string')) return polygon;
  return polygon.flatMap((p, i) => {
    if (typeof p !== 'string') return [p];
    const [a, b] = [polygon[(i + polygon.length - 1) % polygon.length], polygon[(i + 1) % polygon.length]];
    const wall = curved.get(p);
    if (!wall) throw new Error(`${where} follows “${p}”, which is not a wall with “arc”`);
    if (!isPoint(a) || !isPoint(b)) throw new Error(`${where}: “${p}” has to go between two points`);
    return between(a, b, wall, where);
  });
}

/** An arc with how many straight pieces it is drawn with */
export function stepped({ center, inner, outer, from, to }) {
  const step = (2 * Math.acos(Math.max(0.9, 1 - SAG / outer)) * 180) / Math.PI;
  return { center, inner, outer, from, to, steps: Math.max(2, Math.ceil((to - from) / step)) };
}

/** The plan with the rectangle of each curved wall, how many straight pieces it is drawn with, and its curves in the outlines of rooms and terraces */
export function bend(home) {
  if (!Array.isArray(home.walls) || !home.walls.some((m) => m?.arc)) {
    for (const k of ['rooms', 'terraces']) if (Array.isArray(home[k])) for (const z of home[k]) followed(z?.polygon, new Map(), `the outline of “${z?.id}”`);
    return home;
  }
  const walls = home.walls.map((m) => {
    if (!m?.arc) return m;
    if (!isArc(m.arc)) throw new Error(`the wall “${m.id}”: “arc” has to be { "center": [x, z], "inner", "outer", "from", "to" }, with the distances from its centre to its two faces, in metres, and the angles where it starts and ends, in degrees, with “to” after “from” and no more than a whole circle`);
    if (m.openings?.length) throw new Error(`the wall “${m.id}” is curved, and curved walls cannot have “openings” yet. Put them in a straight stretch of wall, with a curve at each side`);
    const arc = stepped(m.arc);
    return { ...m, arc, rect: envelope(arc) };
  });
  const curved = new Map(walls.filter((m) => m.arc).map((m) => [m.id, m]));
  const zones = (list) => (Array.isArray(list) ? list.map((z) => (z ? { ...z, polygon: followed(z.polygon, curved, `the outline of “${z.id}”`) } : z)) : list);
  return { ...home, walls, rooms: zones(home.rooms), terraces: zones(home.terraces) };
}

/** Outline of a curved wall */
export function outlineOf({ arc: a }) {
  const angles = Array.from({ length: a.steps + 1 }, (_, i) => a.from + ((a.to - a.from) * i) / a.steps);
  return [...angles.map((g) => at(a, a.outer, g)), ...angles.reverse().map((g) => at(a, a.inner, g))];
}
