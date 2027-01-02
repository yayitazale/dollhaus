import { sweepsOf } from './doors';
import { t } from './i18n';
import { area as areaOf, bare } from './units';
import { arcCrossings, arcPoint, inWall, wallRects } from './curves';
import { inside, axisOf, envelope, doOverlap } from './geometry';
import { ceilingSpan } from './roofs';
import type { Room, Opening, Wall, Point, Rect, Home, Zone } from './types';

const EPS = 0.004;
/** A wall thicker than this (a shaft, the end of a garden wall) hides the room behind it */
const THICKNESS = 0.5;
/** A strip narrower than this is a pillar or a corner, not a measurement of the room */
const STRIP = 0.3;

const mm = (n: number) => Math.round(n * 1000) / 1000;
export const near = (a: number, b: number) => Math.abs(a - b) < EPS;
const unique = (l: number[]) => [...new Set(l.map(mm))].sort((a, b) => a - b);
/** A length on a plan, without its unit: metres, or feet and inches if that is what whoever looks uses */
export const metres = (n: number) => bare(n);

export type PlanSide = 'above' | 'below' | 'left' | 'right';
export const SIDES: PlanSide[] = ['above', 'below', 'left', 'right'];
/** Axis along which that side's facade runs (0 is x, 1 is z) and which way leads into the house */
const SEEN: Record<PlanSide, { k: 0 | 1; s: 1 | -1 }> = { above: { k: 0, s: 1 }, below: { k: 0, s: -1 }, left: { k: 1, s: 1 }, right: { k: 1, s: -1 } };

interface Stretch {
  from: number;
  a: number;
  room: Room | null;
  /** Where the outer face is */
  face: number;
  wall: Wall | null;
}

/** Between which coordinates a line of the plan goes through a wall: twice, if it is a curve that comes back */
function depths(m: Wall, axis: 'x' | 'z', t: number): [number, number][] {
  if (!m.arc) return [axis === 'z' ? [m.rect[1], m.rect[3]] : [m.rect[0], m.rect[2]]];
  const c = arcCrossings(m.arc, axis, t).sort((a, b) => a - b);
  return c.slice(1).flatMap((b, i): [number, number][] => {
    const middle = (c[i] + b) / 2;
    return inWall(axis === 'x' ? [middle, t] : [t, middle], m) ? [[c[i], b]] : [];
  });
}

/** What you meet when entering the house from one side: the face of the wall and the room right behind it */
function lookTowards(v: Home, side: PlanSide): Stretch[] {
  const { k, s } = SEEN[side];
  const cuts = unique([...v.walls.flatMap((m) => [m.rect[k], m.rect[k + 2]]), ...v.rooms.flatMap((e) => e.polygon.map((p) => p[k]))]);
  const r: Stretch[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const t = (cuts[i] + cuts[i + 1]) / 2;
    const walls = v.walls.filter((m) => m.rect[k] < t && m.rect[k + 2] > t)
      .flatMap((m) => depths(m, k === 0 ? 'z' : 'x', t).map(([b, c]) => ({ m, from: s === 1 ? b : -c, a: s === 1 ? c : -b }))).sort((p, q) => p.from - q.from);
    if (!walls.length) continue;
    let first = 0;
    let room: Room | null = null;
    for (let j = 0; j < walls.length; ) {
      const start = j;
      let end = walls[j].a;
      while (j < walls.length && walls[j].from <= end + EPS) end = Math.max(end, walls[j++].a);
      // Near its ends, a curve is gone through almost lengthwise
      if (end - walls[start].from > THICKNESS && !walls.slice(start, j).some((q) => q.m.arc && q.from - walls[start].from < THICKNESS)) break;
      const p = (k === 0 ? [t, s * (end + 0.02)] : [s * (end + 0.02), t]) as Point;
      room = v.rooms.find((e) => inside(p, e.polygon)) ?? null;
      if (room) {
        first = start;
        break;
      }
      // A garden wall with open air behind: the house starts further in
    }
    const face = s * walls[first].from;
    const lastPos = r[r.length - 1];
    if (lastPos && lastPos.room === room && lastPos.face === face && lastPos.wall === walls[first].m && Math.abs(lastPos.a - cuts[i]) < EPS) lastPos.a = cuts[i + 1];
    else r.push({ from: cuts[i], a: cuts[i + 1], room, face, wall: walls[first].m });
  }
  return r;
}

/** Outer measurements of the house: the rooms with the walls that enclose them, without the terrace walls */
export function exterior(v: Home): Rect {
  const face = (l: PlanSide) => {
    const { k, s } = SEEN[l];
    // The furthest point of a curve is between two of the places where it is looked at
    const c = lookTowards(v, l).filter((t) => t.room).map(({ face, wall }) => {
      if (!wall?.arc) return face;
      const end = wall.rect[s === 1 ? 1 - k : 3 - k];
      return Math.abs(face - end) < 0.03 ? end : face;
    });
    return SEEN[l].s === 1 ? Math.min(...c) : Math.max(...c);
  };
  return [face('left'), face('above'), face('right'), face('below')];
}

/** A line of consecutive dimensions: each point with the next */
export interface Chain {
  points: { t: number; /** where its extension line starts */ face: number }[];
  /** The opening each stretch measures, if it is one */
  openings: (Opening | null)[];
}
export interface Facade {
  side: PlanSide;
  /** From the inside out: openings, rooms and walls, and total */
  chains: Chain[];
}

export function facadeDimensions(v: Home): Facade[] {
  // A home that is being drawn has no front until its walls close a room
  if (!v.rooms.length) return [];
  const ext = exterior(v);
  return SIDES.map((side) => {
    const { k, s } = SEEN[side];
    const [startPos, end] = [ext[k], ext[k + 2]];
    const edgeLine = ext[s === 1 ? 1 - k : 3 - k];
    const seenOnes = lookTowards(v, side);
    const faceAt = (t: number) => {
      const touches = seenOnes.filter((q) => q.from - EPS <= t && q.a + EPS >= t);
      const c = (touches.some((q) => q.room) ? touches.filter((q) => q.room) : touches).map((q) => q.face);
      return c.length ? (s === 1 ? Math.min(...c) : Math.max(...c)) : edgeLine;
    };
    const chain = (ts: number[], openings: Opening[] = []): Chain => {
      const l = unique([startPos, ...ts, end]).filter((t) => t >= startPos - EPS && t <= end + EPS);
      return { points: l.map((t) => ({ t, face: faceAt(t) })), openings: l.slice(1).map((a, i) => openings.find((h) => Math.abs(h.from - l[i]) < EPS && Math.abs(h.to - a) < EPS) ?? null) };
    };
    const openings = v.walls.filter((m) => (axisOf(m) === 'x') === (k === 0)).flatMap((m) => (m.openings ?? []).filter((h) => seenOnes.some((t) => t.wall === m && t.from < (h.from + h.to) / 2 && t.a > (h.from + h.to) / 2)));
    // Consecutive stretches of one room are a single one, and scraps showing round a corner do not count
    const views: { e: Room; from: number; a: number }[] = [];
    for (const t of seenOnes) {
      const u = views[views.length - 1];
      if (!t.room) continue;
      if (u?.e === t.room && Math.abs(u.a - t.from) < EPS) u.a = t.a;
      else views.push({ e: t.room, from: t.from, a: t.a });
    }
    const rooms = views.filter((q) => q.a - q.from >= STRIP).flatMap((q) => {
      // If a pillar or a garden wall hides a corner, the wall of the room is used
      const [from, , a] = k === 0 ? envelope(q.e.polygon) : (([, y0, , y1]) => [y0, 0, y1])(envelope(q.e.polygon));
      return [q.from - from < STRIP ? from : q.from, a - q.a < STRIP ? a : q.a];
    });
    return { side, chains: [...(openings.length ? [chain(openings.flatMap((h) => [h.from, h.to]), openings)] : []), chain(rooms), chain([])] };
  });
}

/** A wall-to-wall measurement: valid anywhere within its strip */
export interface Light {
  zone: string;
  axis: 'x' | 'z';
  from: number;
  a: number;
  strip: [number, number];
}

/** Inner measurements of a zone, across and along; more than one if it is not a rectangle */
export function lights(z: Zone): Light[] {
  return ([0, 1] as const).flatMap((k) => {
    const o = 1 - k;
    const p = z.polygon;
    const cuts = unique(p.map((q) => q[o]));
    const all: Light[] = [];
    /** Those that end at a curve, whose length changes all the time */
    const passing = new Set<Light>();
    for (let i = 0; i < cuts.length - 1; i++) {
      const middle = (cuts[i] + cuts[i + 1]) / 2;
      const crossings = p.flatMap((q, j) => {
        const r = p[(j + 1) % p.length];
        return q[o] > middle !== r[o] > middle ? [{ u: q[k] + ((r[k] - q[k]) * (middle - q[o])) / (r[o] - q[o]), slants: Math.abs(r[k] - q[k]) > 1e-6 }] : [];
      }).sort((a, b) => a.u - b.u);
      for (let j = 0; j + 1 < crossings.length; j += 2) {
        const [from, a] = [mm(crossings[j].u), mm(crossings[j + 1].u)];
        const continues = all.find((l) => l.from === from && l.a === a && Math.abs(l.strip[1] - cuts[i]) < EPS);
        if (continues) continues.strip[1] = cuts[i + 1];
        else all.push({ zone: z.id, axis: k === 0 ? 'x' : 'z', from, a, strip: [cuts[i], cuts[i + 1]] });
        if (!continues && (crossings[j].slants || crossings[j + 1].slants)) passing.add(all[all.length - 1]);
      }
    }
    // Between two curves the width changes all the time: only the widest place counts, with what is around it
    if (p.some((q, i) => { const r = p[(i + 1) % p.length]; return Math.abs(q[0] - r[0]) > 1e-6 && Math.abs(q[1] - r[1]) > 1e-6; })) {
      const long = (l: Light) => l.a - l.from;
      const widest = all.reduce((a, b) => (long(b) > long(a) + 1e-6 ? b : a));
      const near = all.filter((l) => long(l) > long(widest) - 0.02 && Math.abs(l.from - widest.from) < 0.02);
      const [s0, s1] = [Math.min(...near.map((l) => l.strip[0])), Math.max(...near.map((l) => l.strip[1]))];
      const middle = (s0 + s1) / 2;
      widest.strip = [Math.min(s0, middle - 0.15), Math.max(s1, middle + 0.15)];
      return [widest, ...all.filter((l) => l !== widest && !near.includes(l) && !passing.has(l) && l.strip[1] - l.strip[0] >= STRIP - EPS)].filter((l, i, r) => r.findIndex((q) => q.from === l.from && q.a === l.a) === i);
    }
    const thickness = (l: Light) => l.strip[1] - l.strip[0];
    all.sort((a, b) => thickness(b) - thickness(a));
    // The same measurement between the same walls, only once
    return all.filter((l, i) => (i === 0 || thickness(l) >= STRIP - EPS) && all.findIndex((q) => q.from === l.from && q.a === l.a) === i);
  });
}

// --- Placement ---

export interface Label {
  text: string;
  x: number;
  y: number;
  dims: number;
  kind: 'name' | 'datum' | 'dimension' | 'detail';
  /** From bottom to top */
  vertical?: boolean;
  /** What it measures, for whoever changes it by writing another number */
  of?: Measured;
}
/** A distance between two walls */
export type Measure = Pick<Light, 'axis' | 'from' | 'a' | 'strip'>;
/** What a dimension measures: from wall to wall, the width of an opening or the outside of the home */
export type Measured = { measure: Measure } | { opening: string } | { outside: Measure };
export interface Stroke {
  a: Point;
  b: Point;
  kind: 'dimension' | 'extension';
}
export interface Dimensioned {
  strokePaths: Stroke[];
  /** The texts, centred on their point */
  labels: Label[];
  /** Everything the plan takes up with its dimensions */
  box: Rect;
}

/** Size of the dimensions and details, in metres of the plan */
const DIMENSION = 0.17;
const DETAIL = 0.125;
export const boxOf = (r: Label): Rect => {
  const [w, h] = [r.text.length * r.dims * (r.kind === 'name' ? 0.58 : 0.53), r.dims * 0.95];
  const [a, b] = r.vertical ? [h, w] : [w, h];
  return [r.x - a / 2, r.y - b / 2, r.x + a / 2, r.y + b / 2];
};
/** Area in which two rectangles overlap, with some air */
const overlaps = (a: Rect, b: Rect, air = 0.02) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + air) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + air);
const rectOf = (t: Stroke): Rect => envelope([t.a, t.b]);
const best = <T>(l: T[], cost: (x: T) => number): T => {
  let [r, c] = [l[0], Infinity];
  for (const x of l) {
    const n = cost(x);
    if (n < c) [r, c] = [x, n];
  }
  return r;
};

/** A face of an inner wall as a room sees it, from one corner to the other, with what opens in it */
export interface WallSide {
  /** The axis the wall runs along (0 is x), where its face is and which way leads into the room */
  k: 0 | 1;
  face: number;
  dir: 1 | -1;
  /** Both corners and both jambs of each opening, in order */
  points: number[];
  /** The opening each stretch is, if it is one */
  openings: (Opening | null)[];
}

/** The sides an opening can be measured from: one for each room that has it in a wall */
export function wallSides(v: Home, zones: Zone[], m: Wall, h: Opening): WallSide[] {
  const k = axisOf(m) === 'x' ? 0 : 1;
  const o = 1 - k;
  return ([-1, 1] as const).flatMap((dir) => {
    const face = m.rect[dir === 1 ? o + 2 : o];
    for (const z of zones.filter((q) => !q.shared))
      for (let i = 0; i < z.polygon.length; i++) {
        const [p, q] = [z.polygon[i], z.polygon[(i + 1) % z.polygon.length]];
        if (Math.abs(p[o] - face) > 0.02 || Math.abs(q[o] - face) > 0.02) continue;
        const [from, a] = [Math.min(p[k], q[k]), Math.max(p[k], q[k])];
        if (h.from < from - EPS || h.to > a + EPS) continue;
        const middle = (h.from + h.to) / 2;
        if (!inside((k === 0 ? [middle, face + dir * 0.02] : [face + dir * 0.02, middle]) as Point, z.polygon)) continue;
        // The same side of a room may be made of several walls
        const openings = v.walls.filter((w) => !w.arc && axisOf(w) === axisOf(m) && (near(w.rect[o], face) || near(w.rect[o + 2], face)))
          .flatMap((w) => w.openings ?? []).filter((x) => x.from >= from - EPS && x.to <= a + EPS);
        const points = unique([from, ...openings.flatMap((x) => [x.from, x.to]), a]);
        return [{ k, face, dir, points, openings: points.slice(1).map((b, j) => openings.find((x) => x.from < (points[j] + b) / 2 && x.to > (points[j] + b) / 2) ?? null) } as WallSide];
      }
    return [];
  });
}

/** Places every dimension and name so that they do not cover each other. `furniture`: what is drawn below, avoided when possible. `between`: also how far each inner opening is from the corners and from the next one. */
export function addDimensions(v: Home, zones: Zone[], center: (z: Zone) => Point, furniture: Rect[], between = false): Dimensioned {
  const labels: Label[] = [];
  const strokePaths: Stroke[] = [];
  const sweepAreas: Rect[] = [];
  const walls = v.walls.flatMap(wallRects);
  const facades = facadeDimensions(v);
  const onFacade = new Set(facades.flatMap((f) => f.chains.flatMap((c) => c.openings)));
  const plus = (l: Rect[], c: Rect) => l.reduce((t, r) => t + overlaps(r, c), 0);
  const lid = (c: Rect) => plus(labels.map(boxOf), c) * 1000 + plus(strokePaths.filter((t) => t.kind === 'dimension').map(rectOf), c) * 400 + plus(walls, c) * 300;
  const depth = (c: Rect) => plus(furniture, c) * 0.6 + plus(sweepAreas, c) * 2;
  for (const m of v.walls)
    for (const h of m.openings ?? []) {
      sweepAreas.push(...sweepsOf(m, h).map((l) => l.sweeps));
    }

  // Inner openings: width by height and, if asked, how far they are from the corners of the room and from each other
  /** Against one face of the wall or the other, wherever there is most room */
  const against = (m: Wall, h: Opening) => {
    const alongX = axisOf(m) === 'x';
    const [t0, t1] = alongX ? [m.rect[1], m.rect[3]] : [m.rect[0], m.rect[2]];
    const l = [t0 - 0.11, t1 + 0.11].flatMap((t) => [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.45, -0.45].map((slides) => {
      const u = (h.from + h.to) / 2 + slides;
      return { r: { text: `${metres(h.to - h.from)} × ${metres(h.lintel - h.sill)}`, dims: DETAIL, kind: 'detail', x: alongX ? u : t, y: alongX ? t : u, vertical: !alongX, of: { opening: h.id } } as Label, slides };
    }));
    labels.push(best(l, ({ r, slides }) => lid(boxOf(r)) + 10 * depth(boxOf(r)) + Math.abs(slides)).r);
  };
  /** One side of a wall with its openings: a line a little into the room, and the numbers between it and the wall */
  const along = ({ k, face, dir, points, openings }: WallSide) => {
    const P = (u: number, t: number): Point => (k === 0 ? [u, t] : [t, u]);
    const line = face + dir * 0.22;
    const drawn: Stroke[] = [{ a: P(points[0], line), b: P(points[points.length - 1], line), kind: 'dimension' }, ...points.map((u): Stroke => ({ a: P(u, face), b: P(u, line), kind: 'extension' }))];
    const said: Label[] = [];
    let cost = plus(labels.map(boxOf), rectOf(drawn[0])) * 1000 + depth(rectOf(drawn[0]));
    points.slice(1).forEach((b, i) => {
      const a = points[i];
      const h = openings[i];
      // Those of the front have theirs outside, and a hair of wall is not a distance
      if (h ? onFacade.has(h) : b - a < 0.05) return;
      const text = h ? `${metres(h.to - h.from)} × ${metres(h.lintel - h.sill)}` : metres(b - a);
      const fits = text.length * DETAIL * 0.53 <= b - a - 0.02;
      // Where it does not fit between its two marks, it shifts or crosses the line
      const places = (fits ? [0.11] : [0.11, 0.33]).flatMap((d) => (fits && !h ? [0] : [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3]).map((slides) => {
        const [x, y] = P((a + b) / 2 + slides, face + dir * d);
        return { r: { text, dims: DETAIL, kind: 'detail', x, y, vertical: k === 1, ...(h && { of: { opening: h.id } }) } as Label, slides: Math.abs(slides) + d };
      }));
      const taken = (r: Label) => plus([...labels, ...said].map(boxOf), boxOf(r));
      const found = best(places, ({ r, slides }) => taken(r) * 1000 + lid(boxOf(r)) + 10 * depth(boxOf(r)) + slides);
      // A distance that would cover another text is left out: the opening is always said
      if (!h && taken(found.r) > 0) return void (cost += 2);
      cost += lid(boxOf(found.r)) + 10 * depth(boxOf(found.r));
      said.push(found.r);
    });
    return { drawn, said, cost, openings };
  };
  const measured = new Set<Opening>();
  for (const m of v.walls)
    for (const h of m.openings ?? []) {
      if (onFacade.has(h) || measured.has(h)) continue;
      const sides = !between || m.arc ? [] : wallSides(v, zones, m, h).map(along);
      if (!sides.length) {
        against(m, h);
        continue;
      }
      const side = best(sides, (q) => q.cost);
      strokePaths.push(...side.drawn);
      labels.push(...side.said);
      for (const q of side.openings) if (q) measured.add(q);
    }

  // Walls that do not close a room yet say how long they are
  if (!v.rooms.length) for (const m of v.walls) {
    if (m.arc) continue;
    const alongX = axisOf(m) === 'x';
    const [x0, y0, x1, y1] = m.rect;
    labels.push({ text: metres(alongX ? x1 - x0 : y1 - y0), dims: DIMENSION, kind: 'dimension', x: alongX ? (x0 + x1) / 2 : x0 - 0.15, y: alongX ? y0 - 0.15 : (y0 + y1) / 2, vertical: !alongX });
  }

  // The radius of each curve, on the inside of it
  for (const { arc } of v.walls) {
    if (!arc) continue;
    const text = `R ${metres(arc.inner)}`;
    const l = Array.from({ length: 19 }, (_, i) => {
      const [x, y] = arcPoint(arc, Math.max(0, arc.inner - 0.32), arc.from + ((arc.to - arc.from) * (i + 1)) / 20);
      return { r: { text, dims: DETAIL, kind: 'detail', x, y } as Label, slides: Math.abs(i - 9) * 0.05 };
    });
    labels.push(best(l, ({ r, slides }) => lid(boxOf(r)) + 10 * depth(boxOf(r)) + slides).r);
  }

  // Name, area and ceiling
  for (const z of zones) {
    const [x0, y0, x1, y1] = envelope(z.polygon);
    const c = center(z);
    const i = z.name.indexOf(' ');
    const ceiling = 'ceiling' in z ? t('ceiling {0}', (ceilingSpan(v, z as Room) ?? [(z as Room).ceiling]).map(metres).join('–')) : null;
    const block = ([x, y]: Point, k: number, halves: boolean): Label[] => {
      const name = halves && i > 0 ? [z.name.slice(0, i), z.name.slice(i + 1)] : [z.name];
      const area = areaOf(z.surface, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const data = !ceiling ? [area] : halves ? [area, ceiling] : [`${area} · ${ceiling}`];
      const lines = [...name.map((text) => ({ text, dims: 0.24 * k, kind: 'name' as const })), ...data.map((text) => ({ text, dims: 0.17 * k, kind: 'datum' as const }))];
      let height = y - lines.reduce((t, l) => t + l.dims * 1.2, 0) / 2;
      return lines.map((l) => {
        height += l.dims * 1.2;
        return { ...l, x, y: height - l.dims * 0.6 };
      });
    };
    const fits = (b: Label[]) => b.every((r) => {
      const [a0, b0, a1, b1] = boxOf(r);
      return ([[a0, b0], [a1, b0], [a1, b1], [a0, b1], [r.x, b0], [r.x, b1]] as Point[]).every((p) => inside(p, z.polygon));
    });
    const spots: Point[] = [c];
    for (let x = x0 + 0.1; x < x1; x += 0.1) for (let y = y0 + 0.1; y < y1; y += 0.1) spots.push([x, y]);
    let placement: Label[] | null = null;
    for (const k of [1, 0.85, 0.7]) {
      const l = [false, true].flatMap((halves) => spots.map((p) => ({ b: block(p, k, halves), p, halves }))).filter((q) => fits(q.b));
      if (!l.length) continue;
      placement = best(l, ({ b, p, halves }) => b.reduce((t, r) => t + lid(boxOf(r)) + 3 * depth(boxOf(r)), 0) + Math.hypot(p[0] - c[0], p[1] - c[1]) * 0.25 + Number(halves) * 0.05).b;
      break;
    }
    labels.push(...(placement ?? block(c, 0.7, true)));
  }

  // Facades: outside everything drawn
  const drawnOn: Point[] = [...zones.flatMap((z) => z.polygon), ...walls.flatMap(([a, b, c, d]): Point[] => [[a, b], [c, d]])];
  // A home with nothing drawn yet takes up what its map says
  const all = envelope(drawnOn.length ? drawnOn : [[v.map[0], v.map[1]], [v.map[2], v.map[3]]]);
  const box: Rect = [...all];
  for (const { side, chains } of facades) {
    const { k, s } = SEEN[side];
    const horizontal = k === 0;
    const P = (t: number, d: number): Point => (horizontal ? [t, d] : [d, t]);
    let d = s === 1 ? all[1 - k] : all[3 - k];
    let farOff = d;
    chains.forEach((chain, n) => {
      const withOpenings = chain.openings.some(Boolean);
      // Numbers always go above the line, or to its left, and the detail of the openings on the other side
      d -= s * (n === 0 ? (withOpenings ? 0.7 : 0.5) : chains[n - 1].openings.some(Boolean) && s === -1 ? 0.8 : 0.6);
      const points = chain.points;
      strokePaths.push({ a: P(points[0].t, d), b: P(points[points.length - 1].t, d), kind: 'dimension' });
      for (const p of points) strokePaths.push({ a: P(p.t, p.face - s * 0.05), b: P(p.t, d), kind: 'extension' });
      points.slice(1).forEach((p, i) => {
        const [from, a] = [points[i].t, p.t];
        const own = chain.openings[i];
        const behind = n === chains.length - 2 && a - from >= STRIP ? lookTowards(v, side).find((q) => q.room && q.wall && q.from < (from + a) / 2 && q.a > (from + a) / 2) : undefined;
        // Just inside the outer wall
        const inner = behind && (s === 1 ? behind.wall!.rect[3 - k] : behind.wall!.rect[1 - k]);
        const of: Measured | undefined = own ? { opening: own.id } : n === chains.length - 1 ? { outside: { axis: horizontal ? 'x' : 'z', from, a, strip: [all[1 - k], all[3 - k]] } } : inner !== undefined ? { measure: { axis: horizontal ? 'x' : 'z', from, a, strip: s === 1 ? [inner, inner + 0.2] : [inner - 0.2, inner] } } : undefined;
        const set = (text: string, dims: number, kind: Label['kind'], deviation: number, slides = 0): Label => {
          const [x, y] = P((from + a) / 2 + slides, d + deviation);
          return { text, dims, kind, x, y, vertical: !horizontal, ...(of && kind === 'dimension' && { of }) };
        };
        const text = metres(a - from);
        const narrowest = text.length * DIMENSION * 0.53 > a - from - 0.04;
        // Where it does not fit, the number goes up a step or shifts sideways
        const l = narrowest ? [0.27, 0.42].flatMap((e) => [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36].map((slides) => ({ r: set(text, DIMENSION * 0.85, 'dimension', -e, slides), stick: Math.abs(slides) + e }))) : [{ r: set(text, DIMENSION, 'dimension', -0.13), stick: 0 }];
        labels.push(best(l, ({ r, stick }) => plus(labels.map(boxOf), boxOf(r)) * 1000 + stick).r);
        const h = chain.openings[i];
        if (!h) return;
        labels.push(set(`h ${metres(h.lintel - h.sill)}`, DETAIL, 'detail', 0.13));
        if (h.sill > 0) labels.push(set(t('sill {0}', metres(h.sill)), DETAIL, 'detail', 0.27));
      });
      farOff = d;
    });
    box[s === 1 ? 1 - k : 3 - k] = farOff - s * 0.5;
  }

  // Interiors: first those with the least room
  const interiors = zones.filter((z) => !z.shared).flatMap(lights).sort((a, b) => (a.strip[1] - a.strip[0]) - (b.strip[1] - b.strip[0]));
  for (const { axis, from, a, strip, zone } of interiors) {
    const z = zones.find((q) => q.id === zone)!;
    const P = (u: number, t: number): Point => (axis === 'x' ? [u, t] : [t, u]);
    const text = metres(a - from);
    const width = text.length * DIMENSION * 0.53;
    const l: { t: Stroke; r: Label; c: number }[] = [];
    const step = Math.max(0.05, (strip[1] - strip[0]) / 60);
    for (let t = strip[0] + 0.1; t <= strip[1] - 0.08; t += step)
      for (let i = 0; i <= 8; i++) {
        const u = from + width / 2 + 0.08 + ((a - from - width - 0.16) * i) / 8;
        const [x, y] = P(u, t - 0.12);
        const r: Label = { text, dims: DIMENSION, kind: 'dimension', x, y, vertical: axis === 'z', of: { measure: { axis, from, a, strip } } };
        const q: Stroke = { a: P(from, t), b: P(a, t), kind: 'dimension' };
        // Better near a wall, to leave the middle clear
        const wall = Math.min(t - strip[0], strip[1] - t);
        const [x0, y0, x1, y1] = boxOf(r);
        const outside = ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Point[]).filter((p) => !inside(p, z.polygon)).length;
        l.push({ t: q, r, c: Math.max(0, wall - 0.35) * 0.4 + Math.abs(i - 4) * 0.03 + outside * 15 });
      }
    const texts = labels.map(boxOf);
    const lines = strokePaths.filter((t) => t.kind === 'dimension');
    const e = best(l, ({ t, r, c }) => {
      const box = boxOf(r);
      const line = rectOf(t);
      // Two parallel lines close together read as one
      const joints = lines.filter((q) => (q.a[1] === q.b[1]) === (axis === 'x') && overlaps(rectOf(q), line, 0.12) > 0.12 * 0.2).length;
      return c + lid(box) + depth(box) + plus(texts, line) * 1500 + plus(furniture, line) * 0.3 + joints * 5;
    });
    strokePaths.push(e.t);
    labels.push(e.r);
  }
  return { strokePaths, labels, box };
}

/** From what is said first to what is left out first when there is no room */
const ORDER: Label['kind'][] = ['name', 'dimension', 'datum', 'detail'];
/** The labels with none smaller than that, in the same order. Those that have grown and would cover another more important one are left out. */
export function readable(labels: Label[], smallest: number): (Label | null)[] {
  const placed: ReturnType<typeof boxOf>[] = [];
  const all: (Label | null)[] = labels.map((l) => ({ ...l, dims: Math.max(l.dims, smallest) }));
  const byWeight = labels.map((l, i) => ({ l, i })).sort((a, b) => ORDER.indexOf(a.l.kind) - ORDER.indexOf(b.l.kind) || b.l.text.length - a.l.text.length);
  for (const { l, i } of byWeight) {
    const box = boxOf(all[i]!);
    if (l.dims < smallest && placed.some((q) => doOverlap(box, q))) all[i] = null;
    else placed.push(box);
  }
  return all;
}
