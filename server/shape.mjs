// The shape a piece describes by itself, part by part. It is only data: nothing in it is ever run. It has no dependencies, because the server
// reads it to say what is wrong and the web to draw it.

export const FORMS = ['box', 'cylinder', 'ball', 'panel', 'tube', 'cabinet', 'door'];
export const OPENS = ['left', 'right', 'up', 'down', 'out', 'slide-left', 'slide-right'];
/** Materials a part can be painted with, besides a colour */
export const MATERIALS = ['steel', 'chrome', 'black', 'white', 'glass', 'mirror', 'wood', 'oak', 'light-oak', 'fabric', 'porcelain', 'wicker'];
export const SURFACES = ['matt', 'satin', 'gloss', 'metal'];
/** Fields of a piece with a colour that people can change in the web */
export const COLOR_FIELDS = ['color', 'cover', 'legs', 'frame', 'mount', 'ceiling', 'top', 'blades'];
const HOLDS = { cabinet: ['nothing', 'crockery', 'boxes'], door: ['nothing', 'crockery', 'clothes', 'bathroom'] };
const HANGS = ['floor', 'on', 'wall', 'ceiling'];

/** So that no file of somebody else can stall whoever opens it */
const MOST_PARTS = 200;
const MOST_DRAWN = 500;
const MOST_REPEATS = 60;
const MOST_POINTS = 40;
const MOST_SHELVES = 12;

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isNumber = (x) => typeof x === 'number' && Number.isFinite(x);
const isColor = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
const mm = (n) => Math.round(n * 1000) / 1000;

const FACTOR = String.raw`(?:\d+(?:\.\d+)?|\.\d+|[wdh])`;
const TERM = `${FACTOR}(?:[*/]${FACTOR})*`;
const SUM = new RegExp(`^[+-]?${TERM}(?:[+-]${TERM})*$`);

/**
 * A measurement: a number of metres, or a text that adds and subtracts from the size of the piece, such as "w - 0.02", "h/2" or "d - 0.03".
 * `w`, `d` and `h` are its width, depth and height. NaN if it is not one.
 */
export function measure(x, [w, d, h]) {
  if (typeof x === 'number') return x;
  if (typeof x !== 'string' || x.length > 60) return NaN;
  const text = x.replaceAll(' ', '');
  if (!SUM.test(text)) return NaN;
  const value = (f) => (f === 'w' ? w : f === 'd' ? d : f === 'h' ? h : Number(f));
  let total = 0;
  for (const [, sign, term] of text.matchAll(/([+-]?)([^+-]+)/g)) {
    const [first, ...rest] = term.split(/(?=[*/])/);
    const n = rest.reduce((a, f) => (f[0] === '*' ? a * value(f.slice(1)) : a / value(f.slice(1))), value(first));
    total += sign === '-' ? -n : n;
  }
  return total;
}

/** What each form takes, besides “form” */
const COMMON = ['paint', 'surface', 'light', 'down', 'led', 'repeat', 'step'];
const BOXED = ['x', 'y', 'z'];
const KEYS = {
  box: [...BOXED, 'round'],
  cylinder: [...BOXED, 'axis', 'taper'],
  ball: BOXED,
  panel: [...BOXED, 'face', 'outline'],
  tube: ['points', 'radius', 'bend'],
  cabinet: [...BOXED, 'shelves', 'holds', 'thick'],
  door: [...BOXED, 'opens', 'parts', 'holds', 'round'],
};

const listed = (all) => all.map((k) => `“${k}”`).join(', ');

/** What is wrong in how a part is written, whatever the size */
function written(q, p, where, inDoor, say) {
  if (!isObject(q)) return say(where, 'has to be an object');
  if (!FORMS.includes(q.form)) return say(where, `“form” has to be one of ${listed(FORMS)}`);
  const at = `${where} (${q.form})`;
  for (const k of Object.keys(q)) if (k !== 'form' && !COMMON.includes(k) && !KEYS[q.form].includes(k)) say(at, `it has no “${k}”. It takes ${listed([...KEYS[q.form], ...COMMON])}`);
  if (q.paint !== undefined && !MATERIALS.includes(q.paint) && !isColor(q.paint)) {
    if (!COLOR_FIELDS.includes(q.paint)) say(at, `“paint” is a colour such as "#5d7052", one of the colours of the piece (${listed(COLOR_FIELDS)}) or a material (${listed(MATERIALS)})`);
    else if (!isColor(p[q.paint])) say(at, `it is painted with “${q.paint}”, which the piece does not have: add "${q.paint}": "#…" to the piece`);
  } else if (q.paint === undefined && !isColor(p.color) && q.led === undefined) say(at, 'it is painted with “color”, which the piece does not have: add "color": "#…" to the piece');
  if (q.surface !== undefined && !SURFACES.includes(q.surface)) say(at, `“surface” has to be one of ${listed(SURFACES)}`);
  for (const k of ['light', 'down']) if (q[k] !== undefined && typeof q[k] !== 'boolean') say(at, `“${k}” has to be true or false`);
  if (q.led !== undefined && q.led !== 'under' && q.led !== 'inside') say(at, '“led” has to be "under" or "inside"');
  if (q.repeat !== undefined && !(Number.isInteger(q.repeat) && q.repeat >= 1 && q.repeat <= MOST_REPEATS)) say(at, `“repeat” has to be a whole number, up to ${MOST_REPEATS}`);
  if (q.repeat > 1 && !(Array.isArray(q.step) && q.step.length === 3)) say(at, '“repeat” goes with “step”: how far each copy is from the one before, as [x, y, z]');
  if (q.form === 'tube') {
    if (!(Array.isArray(q.points) && q.points.length >= 2 && q.points.length <= MOST_POINTS && q.points.every((v) => Array.isArray(v) && v.length === 3))) say(at, `“points” has to be a list of 2 to ${MOST_POINTS} points [x, y, z]`);
    if (!(isNumber(q.radius) && q.radius >= 0.002 && q.radius <= 0.1)) say(at, '“radius” has to be from 0.002 to 0.1');
    if (q.bend !== undefined && !(isNumber(q.bend) && q.bend >= 0 && q.bend <= 1)) say(at, '“bend” has to be from 0 to 1');
  } else for (const k of BOXED) if (!(Array.isArray(q[k]) && q[k].length === 2)) say(at, `“${k}” has to be where it starts and where it ends, such as [0, "w"]`);
  if (q.round !== undefined && !(isNumber(q.round) && q.round >= 0 && q.round <= 1)) say(at, '“round” has to be the radius of the corners, from 0');
  if (q.axis !== undefined && !BOXED.includes(q.axis)) say(at, '“axis” has to be "x", "y" or "z"');
  if (q.taper !== undefined && !(Array.isArray(q.taper) && q.taper.length === 2 && q.taper.every((n) => isNumber(n) && n >= 0 && n <= 1) && (q.taper[0] || q.taper[1]))) say(at, '“taper” has to be [start, end]: how wide each end is, from 0 to 1');
  if (q.form === 'panel') {
    if (!['front', 'top', 'side'].includes(q.face)) say(at, '“face” has to be "front", "top" or "side": where its outline is seen from');
    if (!(Array.isArray(q.outline) && q.outline.length >= 3 && q.outline.length <= MOST_POINTS && q.outline.every((v) => Array.isArray(v) && v.length === 2 && v.every((n) => isNumber(n) && n >= 0 && n <= 1)))) say(at, `“outline” has to be a list of 3 to ${MOST_POINTS} points [across, up], each from 0 to 1 of its box`);
  }
  if (q.shelves !== undefined && !(Number.isInteger(q.shelves) && q.shelves >= 0 && q.shelves <= MOST_SHELVES)) say(at, `“shelves” has to be a whole number, up to ${MOST_SHELVES}`);
  if (q.thick !== undefined && !(isNumber(q.thick) && q.thick >= 0.005 && q.thick <= 0.1)) say(at, '“thick” has to be from 0.005 to 0.1');
  if (q.holds !== undefined && !HOLDS[q.form].includes(q.holds)) say(at, `“holds” has to be one of ${listed(HOLDS[q.form])}`);
  if (q.form === 'door') {
    if (inDoor) return say(at, 'a door cannot go inside another');
    if (!OPENS.includes(q.opens)) say(at, `“opens” has to be one of ${listed(OPENS)}`);
    if (q.holds !== undefined && q.opens !== 'out') say(at, '“holds” is for a drawer, which “opens” "out". What is behind a door goes in a "cabinet"');
    if (q.parts !== undefined && !Array.isArray(q.parts)) say(at, '“parts” has to be a list of what moves with it');
    else q.parts?.forEach((r, i) => written(r, p, `${at}, part ${i + 1}`, true, say));
  }
}

/**
 * The parts of a shape with their measurements worked out for a size, and each repetition apart. Each one comes with `where`, to say which it is.
 * A box goes from `x[0]` to `x[1]` from left to right, `y` from the floor up and `z` from the back to the front.
 */
export function resolved(shape, size) {
  const n = (x) => measure(x, size);
  const one = (q, where) => {
    const step = (q.step ?? [0, 0, 0]).map(n);
    return Array.from({ length: q.repeat ?? 1 }, (_, i) => {
      const moved = (pair, k) => pair.map((v) => n(v) + step[k] * i);
      const r = { ...q, where: `${where} (${q.form})${i ? `, copy ${i + 1}` : ''}` };
      if (q.form === 'tube') r.points = q.points.map((v) => v.map((x, k) => n(x) + step[k] * i));
      else [r.x, r.y, r.z] = [moved(q.x, 0), moved(q.y, 1), moved(q.z, 2)];
      if (q.form === 'door') r.parts = (q.parts ?? []).flatMap((c, j) => one(c, `${where} (door), part ${j + 1}`).map((s) => carried(s, step, i)));
      return r;
    });
  };
  return shape.flatMap((q, i) => one(q, `part ${i + 1}`));
}
/** What is in a repeated door is repeated with it */
const carried = (r, step, i) => (r.form === 'tube' ? { ...r, points: r.points.map((v) => v.map((x, k) => x + step[k] * i)) } : { ...r, x: r.x.map((v) => v + step[0] * i), y: r.y.map((v) => v + step[1] * i), z: r.z.map((v) => v + step[2] * i) });

/** How far a sliding door goes: all it can without leaving the piece */
export const slideRoom = (q, [w]) => Math.min(q.x[1] - q.x[0] - 0.03, q.opens === 'slide-left' ? q.x[0] : w - q.x[1]);

const AXES = [['x', 'width'], ['y', 'height'], ['z', 'depth']];
/** What the box of a part covers. A tube is as thick as its radius across each stretch, and ends flat: a leg stands on its first point. */
function extent(r) {
  if (r.form !== 'tube') return [r.x, r.y, r.z];
  const ends = r.points.flatMap((to, i) => {
    if (!i) return [];
    const from = r.points[i - 1];
    const long = Math.hypot(...to.map((x, k) => x - from[k])) || 1;
    const thick = to.map((x, k) => r.radius * Math.sqrt(Math.max(0, 1 - ((x - from[k]) / long) ** 2)));
    return [from, to].map((v) => v.map((x, k) => [x - thick[k], x + thick[k]]));
  });
  return [0, 1, 2].map((k) => [Math.min(...ends.map((e) => e[k][0])), Math.max(...ends.map((e) => e[k][1]))]);
}
const withParts = (all) => all.flatMap((r) => [r, ...(r.form === 'door' ? r.parts : [])]);

/** What is wrong at one size: parts outside the piece or with nothing to them, and a piece that does not fill its size */
function fits(p, size, say) {
  const [w, d, h] = size;
  const most = [w, h, d];
  const all = withParts(resolved(p.shape, size));
  if (all.length > MOST_DRAWN) return say('“shape”', `with its repetitions it has ${all.length} parts, and the most are ${MOST_DRAWN}`);
  const reach = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
  for (const r of all) {
    const box = extent(r);
    if (!box.flat().every(Number.isFinite)) {
      say(r.where, 'a measurement is a number or a text such as "w - 0.02" or "h/2", with w, d and h for the width, depth and height of the piece');
      continue;
    }
    box.forEach(([a, b], k) => {
      const [axis, name] = AXES[k];
      if (b - a < 0.001) say(r.where, `“${axis}” goes from ${mm(a)} to ${mm(b)}: the end has to be past the start`);
      else if (a < -0.002 || b > most[k] + 0.002) say(r.where, `“${axis}” goes from ${mm(a)} to ${mm(b)}, outside the ${name} of the piece, which is ${mm(most[k])}`);
      reach[k] = [Math.min(reach[k][0], a), Math.max(reach[k][1], b)];
    });
    if (r.form === 'tube' && r.points.some((v, i) => i && v.every((x, k) => Math.abs(x - r.points[i - 1][k]) < 0.001))) say(r.where, 'two points in a row are the same');
    if (r.form === 'door' && r.opens.startsWith('slide') && slideRoom(r, size) < 0.02) say(r.where, `it has no room to slide: there has to be piece left on its ${r.opens.slice(6)}`);
    if (r.form === 'door' && r.opens === 'out' && (r.z[0] < 0.1 || r.x[1] - r.x[0] < 0.1 || r.y[1] - r.y[0] < 0.05)) say(r.where, 'a drawer is at least 0.1 wide and 0.05 high, and its front starts at least 0.1 from the back');
    if (r.form === 'cabinet') {
      const t = r.thick ?? 0.018;
      if (r.x[1] - r.x[0] < 3 * t || r.y[1] - r.y[0] < (r.shelves ?? 0) * (t + 0.03) + 3 * t || r.z[1] - r.z[0] < 2 * t) say(r.where, 'it is too small for its boards and shelves');
    }
  }
  // From the back, from its left end and from the floor, up to its width, height and depth
  reach.forEach(([a, b], k) => {
    const [axis, name] = AXES[k];
    if (Number.isFinite(a) && (a > 0.02 || b < most[k] - 0.02)) say('“shape”', `the piece says a ${name} of ${mm(most[k])}, and its parts go from ${mm(a)} to ${mm(b)} in “${axis}”: they have to fill it`);
  });
}

/** What is wrong in the sizes a piece can be given */
function ranges(p, say) {
  if (p.resize === undefined) return [];
  const ok = Array.isArray(p.resize) && p.resize.length === 3 && p.resize.every((r, i) => r === null || (Array.isArray(r) && r.length === 2 && r.every((n) => isNumber(n) && n > 0 && n < 5) && r[0] <= p.size[i] && p.size[i] <= r[1]));
  if (!ok) {
    say('“resize”', 'has to be [width, depth, height], each one [least, most] with its “size” in between, or null if it does not change');
    return [];
  }
  if (p.resize.every((r) => r === null)) return [];
  // The smallest and the largest of all, and each measurement on its own at both ends
  const at = (end, only) => p.size.map((n, i) => (p.resize[i] && (only === undefined || only === i) ? p.resize[i][end] : n));
  return [0, 1].flatMap((end) => [at(end), ...p.resize.map((_, i) => at(end, i))]);
}

/** What is wrong in the shape of a piece, whose “size” is already right. Nothing if it is right. */
export function shapeFaults(p) {
  const r = [];
  const seen = new Set();
  // The same mistake of a repeated part is said once
  const say = (where, what) => {
    const key = `${where.replace(/, copy \d+/, '')}: ${what.replace(/[\d.]+/g, '')}`;
    if (!seen.has(key)) r.push(`${where}: ${what}`);
    seen.add(key);
  };
  if (!Array.isArray(p.shape) || !p.shape.length || p.shape.length > MOST_PARTS) return [`“shape” has to be a list of 1 to ${MOST_PARTS} parts`];
  if (p.type === 'picture') return ['a “picture” has no “shape”'];
  const count = p.shape.reduce((n, q) => n + 1 + (Array.isArray(q?.parts) ? q.parts.length : 0), 0);
  if (count > MOST_PARTS) return [`“shape” has ${count} parts, and the most are ${MOST_PARTS}`];
  for (const k of COLOR_FIELDS) if (p[k] !== undefined && !isColor(p[k])) say(`“${k}”`, 'has to be a colour, such as "#5d7052"');
  if (p.takes !== undefined && !['item', 'upholstery', 'none'].includes(p.takes)) say('“takes”', 'has to be "item", "upholstery" or "none"');
  if (p.moves !== undefined && !HANGS.includes(p.moves)) say('“moves”', `has to be one of ${listed(HANGS)}`);
  p.shape.forEach((q, i) => written(q, p, `part ${i + 1}`, false, say));
  if (r.length) return r;
  // Repetitions of more parts than can be drawn are not even worked out
  const drawn = p.shape.reduce((n, q) => n + (q.repeat ?? 1) * (1 + (q.parts ?? []).reduce((m, c) => m + (c.repeat ?? 1), 0)), 0);
  if (drawn > MOST_DRAWN) return [`“shape”: with its repetitions it has ${drawn} parts, and the most are ${MOST_DRAWN}`];
  const sizes = ranges(p, say);
  fits(p, p.size, say);
  if (r.length) return r;
  for (const size of sizes) {
    fits(p, size, (where, what) => say(where, `${what} (with a size of [${size.map(mm).join(', ')}], which “resize” allows)`));
    if (r.length) break;
  }
  return r;
}

const kept = new WeakMap();
const OTHER_SIDE = { left: 'right', right: 'left', 'slide-left': 'slide-right', 'slide-right': 'slide-left' };
/** Whether it looks different seen in a mirror, so that it can be chosen for the other side */
export function isLopsided(shape, size) {
  const known = kept.get(shape);
  const key = size.join();
  if (known?.key === key) return known.is;
  const [w] = size;
  const describe = (r, mirrored) => {
    const across = (x) => mm(mirrored ? w - x : x);
    const rest = [r.form, r.paint, r.surface, r.light, r.led, r.axis, r.taper, r.round, r.radius, r.face, r.shelves, mirrored ? OTHER_SIDE[r.opens] ?? r.opens : r.opens];
    if (r.form === 'tube') {
      const way = r.points.map(([x, y, z]) => [across(x), mm(y), mm(z)].join());
      return [...rest, [way.join(';'), [...way].reverse().join(';')].sort()[0]].join('|');
    }
    const outline = r.outline?.map(([u, v]) => [mm(mirrored && r.face !== 'side' ? 1 - u : u), mm(v)].join()).sort().join(';');
    return [...rest, outline, r.x.map(across).sort((a, b) => a - b), r.y.map(mm), r.z.map(mm)].join('|');
  };
  const all = withParts(resolved(shape, size));
  const is = all.map((r) => describe(r, false)).sort().join('\n') !== all.map((r) => describe(r, true)).sort().join('\n');
  kept.set(shape, { key, is });
  return is;
}

/** The light a piece with a shape can have as an option */
export const shapeLed = (shape) => shape.flatMap((q) => [q, ...(q.parts ?? [])]).find((q) => q.led)?.led;
/** Whether some part of it gives light, as a lamp */
export const shines = (shape) => shape.some((q) => q.light || q.parts?.some((c) => c.light));
