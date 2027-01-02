import { levelOf, lifted, lowestLevel } from './levels';
import { resolved, shines } from '../server/shape.mjs';
import { arcBlocks, inWall } from './curves';
import { letsLight } from './doors';
import { cleanLook } from './glow';
import { inside, axisOf, inRect, planRects, openingRect, stretches } from './geometry';
import { insideFixture, insideOf, LED_DEPTH, LED_END, ledFor, ledForFixture, UNDERSIDE, type Body, type Led } from './leds';
import { t } from './i18n';
import { roofAt, skylightsOf } from './roofs';
import { holes } from './stairs';
import type { Fixture, Layout, LightLook, Opening, Outline, Furniture, Point, Rect, Home, Side } from './types';

/** A point light comes from */
export interface Spotlight {
  at: [number, number, number];
  color: string;
  strength: number;
  /** 1 if it only shines downwards */
  below: number;
  /** A strip shines all along: from its middle to one end */
  half?: [number, number, number];
  /** How far it reaches, in metres. Without it, `REACHES`. */
  reach?: number;
  /** Of the light inside a wardrobe, the stretch of its front it is behind, from its left end: it only shines while a door is open there */
  behind?: [number, number];
}
/** How far a light reaches */
export const REACHES = 8;
/** What a switch turns on */
export interface Light {
  id: string;
  name: string;
  room: string;
  spotlights: Spotlight[];
  /** The colour it comes with */
  ownColor: string;
  look: LightLook;
  /** It is an option of a wall unit or of a wardrobe. Those `inside` go on and off with the doors. */
  led?: Led;
}

const WARM = '#ffd5a3';
const NEUTRAL = '#ffe6c9';

/** What light each type of lamp gives: points in proportion to its size, colour, strength and whether it only goes down */
const LAMPS: Record<string, { points: [number, number][]; color: string; strength: number; below: number; reach?: number }> = {
  'ceiling-light': { points: [[0, -0.6]], color: WARM, strength: 5, below: 0 },
  'linear-lamp': { points: [[-0.3, -0.5], [0.3, -0.5]], color: WARM, strength: 1.6, below: 1 },
  'ellipse-lamp': { points: [[0, 1.4]], color: '#ff9a3d', strength: 0.7, below: 0 },
  'floor-lamp': { points: [[0, 0.6]], color: WARM, strength: 1.4, below: 0 },
  'shade-lamp': { points: [[0, 0.88]], color: WARM, strength: 2.2, below: 0 },
  'table-lamp': { points: [[0, 1.1]], color: WARM, strength: 0.9, below: 0 },
  'reading-lamp': { points: [[0.3, 0.86]], color: WARM, strength: 1.1, below: 0 },
  'ceiling-lamp': { points: [[0, 1]], color: WARM, strength: 1.8, below: 0 },
  // From its lower half, in front of whoever looks at it
  'bathroom-mirror': { points: [[0, 0.4]], color: NEUTRAL, strength: 0.8, below: 0 },
  'wall-light': { points: [[0, 0]], color: WARM, strength: 0.6, below: 0 },
  spotlights: { points: [[0, -0.2]], color: NEUTRAL, strength: 5, below: 1 },
};
/** Those with a design, in the same way */
const DESIGNS: typeof LAMPS = {
  'table-lamp:globe': { points: [[0, 0.6]], color: WARM, strength: 0.9, below: 0 },
  'table-lamp:articulated': { points: [[0.32, 0.68]], color: WARM, strength: 0.9, below: 1 },
  'table-lamp:mushroom': { points: [[0, 0.6]], color: WARM, strength: 0.9, below: 0 },
  'floor-lamp:tripod': { points: [[0, 0.88]], color: WARM, strength: 2.2, below: 0 },
  'floor-lamp:arc': { points: [[0.36, 0.8]], color: WARM, strength: 2.6, below: 1 },
  'floor-lamp:reading': { points: [[0.24, 0.85]], color: WARM, strength: 1.3, below: 1 },
  'floor-lamp:paper': { points: [[0, 0.6]], color: WARM, strength: 1.6, below: 0 },
  'pendant:dome': { points: [[0, 0]], color: WARM, strength: 4, below: 1 },
  'pendant:linear': { points: [[-0.3, 0], [0.3, 0]], color: WARM, strength: 1.8, below: 1 },
  'pendant:cluster': { points: [[0, 0]], color: WARM, strength: 3.4, below: 1 },
  pendant: { points: [[0, 0]], color: WARM, strength: 4, below: 0 },
  'ceiling-fitting:recessed': { points: [[0, -1]], color: NEUTRAL, strength: 1.5, below: 1 },
  'ceiling-fitting:downlight': { points: [[0, -1]], color: NEUTRAL, strength: 2.6, below: 1, reach: 6 },
  'ceiling-fitting:square': { points: [[0, -1]], color: NEUTRAL, strength: 2.6, below: 1, reach: 6 },
  'ceiling-fitting:surface': { points: [[0, -0.3]], color: NEUTRAL, strength: 1.7, below: 1 },
  'ceiling-fitting:panel': { points: [[0, -1]], color: NEUTRAL, strength: 4.5, below: 1 },
  'ceiling-fitting:rail': { points: [[-0.33, -0.2], [0.33, -0.2]], color: NEUTRAL, strength: 2, below: 1 },
  'ceiling-fitting': { points: [[0, -0.6]], color: WARM, strength: 4.5, below: 0 },
};
/** What a metre of strip gives, how far and whether only downwards */
const STRIPS: Record<string, { strength: number; below: number }> = {
  'ceiling-fitting:strip': { strength: 1.4, below: 1 },
  'wall-strip': { strength: 0.8, below: 0 },
};
const stripOf = (m: Furniture) => STRIPS[`${m.type}:${m.design}`] ?? STRIPS[m.type];
/** A longer strip is reckoned in several stretches, so that it also gets round corners */
const STRETCH = 2.5;
/** How far from its wall or its ceiling a strip shines from, so that they are lit too */
const OFF = 0.06;
function stripLights(m: Furniture): Spotlight[] {
  const { strength, below } = stripOf(m);
  const a = (m.turn * Math.PI) / 180;
  const [w, , h] = m.size;
  const [long, up] = [Math.max(w, h), h > w];
  const n = Math.ceil(long / STRETCH);
  const along = up ? [0, 1, 0] : [Math.cos(a), 0, -Math.sin(a)];
  const wall = m.type === 'wall-strip';
  const middle = [m.center[0] + (wall ? Math.sin(a) * OFF : 0), (m.y ?? 0) + (wall ? h / 2 : h - OFF), m.center[1] + (wall ? Math.cos(a) * OFF : 0)];
  return Array.from({ length: n }, (_, i): Spotlight => {
    const s = ((i + 0.5) / n - 0.5) * long;
    const put = (f: (k: number) => number) => [0, 1, 2].map(f) as [number, number, number];
    return { at: put((k) => middle[k] + along[k] * s), half: put((k) => (along[k] * long) / n / 2), color: WARM, strength: (strength * long) / n, below, reach: 6 };
  });
}
/** A mirror without a light of its own is no lamp */
const lampOf = (m: Furniture) => m.type === 'bathroom-mirror' && m.design === 'plain' ? undefined : DESIGNS[`${m.type}:${m.design}`] ?? DESIGNS[m.type] ?? LAMPS[m.type];
/** What light it has as an option, if it has it */
const ledOf = (m: Furniture) => (m.led ? ledFor(m) : undefined);
export const isLamp = (m: Furniture) => (m.shape ? shines(m.shape) : !!lampOf(m) || !!stripOf(m)) || !!ledOf(m);

/** What a lamp with its own shape gives: as much as one of its type, from each of the parts that give light */
function shapeLights(m: Furniture): Spotlight[] {
  const lamp = DESIGNS[m.type] ?? LAMPS[m.type];
  const parts = resolved(m.shape, m.size).flatMap((q) => [q, ...(q.parts ?? [])]).filter((q) => q.light);
  // Many small parts that glow are a few lights, not one each
  const some = parts.filter((_, i) => i % Math.ceil(parts.length / 4) === 0);
  const at = placeIn(m);
  return some.map((q): Spotlight => {
    const middle = [0, 1, 2].map((k) => (q.points ? q.points.reduce((t, v) => t + v[k], 0) / q.points.length : ([q.x, q.y, q.z][k]![0] + [q.x, q.y, q.z][k]![1]) / 2));
    const [x, z] = at(middle[0], middle[2]);
    return { at: [x, (m.y ?? 0) + middle[1], z], color: lamp?.color ?? WARM, strength: (lamp?.strength ?? 1) / some.length, below: q.down ? 1 : 0, ...(lamp?.reach && { reach: lamp.reach }) };
  });
}
/** Puts in the home a point of a piece, from its left end and from the wall */
function placeIn(m: Furniture) {
  const [w, d] = m.size;
  const [sine, cos] = [Math.sin((m.turn * Math.PI) / 180), Math.cos((m.turn * Math.PI) / 180)];
  return (x: number, z: number): Point => {
    const [u, f] = [(x - w / 2) * (m.mirror ? -1 : 1), z - d / 2];
    return [m.center[0] + u * cos + f * sine, m.center[1] - u * sine + f * cos];
  };
}
/** The light a piece with its own shape has as an option: along each of the parts that are it */
function shapeLed(m: Furniture, kind: Led): Spotlight[] {
  const all = resolved(m.shape, m.size);
  const doors = all.filter((q) => q.form === 'door');
  const at = placeIn(m);
  const turn = (m.turn * Math.PI) / 180;
  return all.flatMap((q) => [q, ...(q.parts ?? [])]).filter((q) => q.led && q.x).slice(0, 8).map((q): Spotlight => {
    const [[x0, x1], [y0, y1], [z0, z1]] = [q.x!, q.y!, q.z!];
    const upright = y1 - y0 > x1 - x0;
    const long = Math.max(x1 - x0, y1 - y0);
    const [x, z] = at((x0 + x1) / 2, (z0 + z1) / 2);
    // Inside, it only shines while the door in front of it is open
    const door = kind === 'inside' ? doors.find((o) => o.x![0] <= (x0 + x1) / 2 && (x0 + x1) / 2 <= o.x![1]) : undefined;
    return {
      at: [x, (m.y ?? 0) + (upright ? (y0 + y1) / 2 : y0 - 0.005), z],
      half: upright ? [0, long / 2, 0] : [(Math.cos(turn) * long) / 2, 0, (-Math.sin(turn) * long) / 2],
      color: WARM, strength: (kind === 'under' ? UNDER : INSIDE) * long, below: kind === 'under' ? 1 : 0, reach: kind === 'under' ? 4 : 2, ...(door && { behind: door.x! }),
    };
  });
}

/** What a metre of the light of a piece gives */
const UNDER = 0.45;
const INSIDE = 0.35;
/** The light of a wall unit or of a wardrobe, seen from its front: `at` puts in the home a point of the piece, from its left end and from the wall */
function ledLights(kind: Led, w: number, d: number, y: number, bodies: () => Body[], turn: number, at: (x: number, z: number) => Point): Spotlight[] {
  const a = (turn * Math.PI) / 180;
  if (kind === 'under') {
    const long = Math.max(0.05, w - 2 * LED_END);
    const n = Math.ceil(long / STRETCH);
    return Array.from({ length: n }, (_, i): Spotlight => {
      const [x, z] = at(LED_END + ((i + 0.5) * long) / n, d * LED_DEPTH);
      return { at: [x, y - 0.01, z], half: [(Math.cos(a) * long) / n / 2, 0, (-Math.sin(a) * long) / n / 2], color: WARM, strength: (UNDER * long) / n, below: 1, reach: 4 };
    });
  }
  return bodies().map((b): Spotlight => {
    const [x, z] = at((b.x0 + b.x1) / 2, b.front - 0.04);
    return { at: [x, y + (b.y0 + b.y1) / 2, z], half: [0, (b.y1 - b.y0) / 2, 0], color: WARM, strength: INSIDE * (b.y1 - b.y0), below: 0, reach: 2, behind: [b.x0, b.x1] };
  });
}
const TURNS = { S: 0, E: 90, N: 180, W: 270 };
/** The light of what is built in */
function fixtureLed(q: Fixture, kind: Led): Spotlight[] {
  const [x0, z0, x1, z1] = q.rect;
  const [w, d] = q.front === 'E' || q.front === 'W' ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const at = (x: number, z: number): Point => ({ S: [x0 + x, z0 + z], N: [x1 - x, z1 - z], E: [x0 + z, z1 - x], W: [x1 - z, z0 + x] } as Record<Side, Point>)[q.front];
  return ledLights(kind, w, d, kind === 'under' ? UNDERSIDE : 0, () => insideFixture(q, w, d), TURNS[q.front], at);
}
function furnitureLed(m: Furniture, kind: Led): Spotlight[] {
  if (m.shape) return shapeLed(m, kind);
  const [w, d] = m.size;
  return ledLights(kind, w, d, m.y ?? 0, () => insideOf(m), m.turn, placeIn(m));
}

/** All the lights: the fixed ones of the house and the lamps of a layout */
/** Those of what is built in are measured from the floor of its room */
const raised = (all: Spotlight[], up: number) => (up ? all.map((s) => ({ ...s, at: [s.at[0], s.at[1] + up, s.at[2]] as Spotlight['at'] })) : all);

export function lightsOf(v: Home, d: Layout): Light[] {
  /** With the colour and the brightness it has been given */
  const looking = (id: string, name: string, room: string, own: LightLook | undefined, spotlights: Spotlight[], led?: Led): Light => {
    const look: LightLook = { ...cleanLook(own), ...cleanLook(d.glow?.[id]) };
    return { id, name, room, look, ...(led && { led }), ownColor: cleanLook(own)?.color ?? spotlights[0]?.color ?? NEUTRAL, spotlights: spotlights.map((s) => ({ ...s, color: look.color ?? s.color, strength: s.strength * (look.level ?? 1) })) };
  };
  const fixedOnes = v.lights.map((l) => looking(l.id, l.name, l.room, l.glow, l.points.map(([x, z]): Spotlight => ({ at: [x, l.elevation - 0.04, z], color: l.cool ? '#e6f3ff' : NEUTRAL, strength: l.strength, below: l.downward === false ? 0 : 1 }))));
  // Those of several units of a room are told apart by a number
  const built = v.fixtures.flatMap((q) => {
    const led = q.led ? ledForFixture(q) : undefined;
    return led ? [{ q, led }] : [];
  });
  const fixtures = built.map(({ q, led }) => {
    const same = built.filter((o) => o.led === led && o.q.room === q.room);
    const name = led === 'under' ? t('Light under the wall units') : t('Light inside the wardrobe');
    return looking(q.id, same.length > 1 ? `${name} ${same.findIndex((o) => o.q === q) + 1}` : name, q.room, q.glow, raised(fixtureLed(q, led), levelOf(v, q.room)), led);
  });
  const furniture = d.furniture.filter(isLamp).map((q) => lifted(v, q)).map((m) => {
    const led = ledOf(m);
    if (led) return looking(m.id, t('Light of: {0}', m.name), m.room, m.glow, furnitureLed(m, led), led);
    if (m.shape) return looking(m.id, m.name, m.room, m.glow, shapeLights(m));
    if (stripOf(m)) return looking(m.id, m.name, m.room, m.glow, stripLights(m));
    const lamp = lampOf(m)!;
    const side = m.mirror ? -1 : 1;
    const [sine, cos] = [Math.sin((m.turn * Math.PI) / 180), Math.cos((m.turn * Math.PI) / 180)];
    const spotlights = lamp.points.map(([across, h]) => [across * side, h]).map(([u, h]): Spotlight => ({
      at: [m.center[0] + u * m.size[0] * cos, (m.y ?? 0) + Math.max(-0.1, h * m.size[2]), m.center[1] - u * m.size[0] * sine],
      color: lamp.color, strength: lamp.strength, below: lamp.below, ...(lamp.reach && { reach: lamp.reach }),
    }));
    return looking(m.id, m.name, m.room, m.glow, spotlights);
  });
  return [...furniture, ...fixtures, ...fixedOnes];
}

/** What stops the light in plan: a rectangle or, from a curved wall, a convex outline */
type Block = Rect | Outline;
const isOutline = (q: Block): q is Outline => typeof q[0] !== 'number';
/** Blocks that stop the light in plan. Doors are open and balcony doors are made of glass. */
function solids(v: Home): Block[] {
  const r: Block[] = [];
  for (const m of v.walls) {
    if (m.arc) {
      r.push(...arcBlocks(m.arc));
      continue;
    }
    for (const t of stretches(m, v.clearHeight)) if (t.y0 === 0 && t.y1 === v.clearHeight) r.push(t.rect);
    for (const h of m.openings ?? []) if (h.type === 'entrance') r.push(openingRect(m, h));
  }
  return r;
}

/** Those that stop the light when closed. Those with glass and windows let it through, and none comes from the landing. */
export const blocksLight = (h: Opening) => (h.type === 'door' || h.type === 'gate') && !letsLight(h);
/** The house with those doors closed, as far as light goes */
export const withDoorsClosed = (v: Home, closedOnes: ReadonlySet<string>): Home => ({
  ...v,
  walls: v.walls.map((m) => (m.openings?.some((h) => closedOnes.has(h.id) && blocksLight(h)) ? { ...m, openings: m.openings.filter((h) => !closedOnes.has(h.id) || !blocksLight(h)) } : m)),
});

/** Distance at which a ray enters a block, or Infinity */
function collision(x: number, z: number, dx: number, dz: number, block: Block) {
  if (isOutline(block)) {
    let [enters, leaves] = [Infinity, -Infinity];
    for (let i = 0; i < block.length; i++) {
      const [[ax, az], [bx, bz]] = [block[i], block[(i + 1) % block.length]];
      const d = dx * (bz - az) - dz * (bx - ax);
      if (Math.abs(d) < 1e-12) continue;
      const t = ((ax - x) * (bz - az) - (az - z) * (bx - ax)) / d;
      const s = ((ax - x) * dz - (az - z) * dx) / d;
      if (s >= -1e-9 && s <= 1 + 1e-9) [enters, leaves] = [Math.min(enters, t), Math.max(leaves, t)];
    }
    return leaves > Math.max(enters, 0) ? Math.max(enters, 0) : Infinity;
  }
  const [x0, z0, x1, z1] = block;
  const [ax, bx] = dx ? [(x0 - x) / dx, (x1 - x) / dx] : x > x0 && x < x1 ? [-Infinity, Infinity] : [Infinity, Infinity];
  const [az, bz] = dz ? [(z0 - z) / dz, (z1 - z) / dz] : z > z0 && z < z1 ? [-Infinity, Infinity] : [Infinity, Infinity];
  const a = Math.max(Math.min(ax, bx), Math.min(az, bz));
  const b = Math.min(Math.max(ax, bx), Math.max(az, bz));
  return b > Math.max(a, 0) ? Math.max(a, 0) : Infinity;
}

export const ANGLES = 1024;
/** For each spotlight, the inverse of the distance to the first wall in each direction. With the inverse, a straight wall interpolates without steps. */
export function silhouettes(v: Home, spotlights: Spotlight[]): Float32Array {
  const walls = [...solids(v), ...v.walls.flatMap((m) => (m.openings ?? []).filter((h) => h.type === 'window').map((h) => openingRect(m, h)))];
  const r = new Float32Array(ANGLES * spotlights.length);
  spotlights.forEach(({ at: [x, , z] }, f) => {
    // A spotlight can be against the wall or within its thickness: that wall does not block it
    const m = walls.filter((q) => !(isOutline(q) ? inside([x, z], q) : inRect([x, z], q)));
    for (let i = 0; i < ANGLES; i++) {
      const a = ((i + 0.5) / ANGLES) * 2 * Math.PI - Math.PI;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      let l = 50;
      for (const q of m) l = Math.min(l, collision(x, z, dx, dz, q));
      r[f * ANGLES + i] = 1 / Math.max(l, 0.02);
    }
  });
  return r;
}

/** Rooms with no wall between them share their light: `lightsWith` says with which one */
export const zoneNumber = (v: Home) => (id: string) => {
  const as = v.rooms.find((e) => e.id === id)?.lightsWith ?? id;
  return 1 + v.rooms.findIndex((e) => e.id === as);
};

export const CELL = 0.1;
/** Light that comes down the stairs, against that of a window of the same size */
const WELL_LIGHT = 0.3;
/** That of a window in the roof, which faces the sky and not the horizon */
const SKYLIGHT = 1.6;
export interface DayMap {
  x0: number;
  z0: number;
  width: number;
  height: number;
  windows: (Span & { layer: Float32Array })[];
  /** Room number of each cell, with rooms that share light together; 0 in walls and outside */
  zones: Uint8Array;
  /** What there is with every window covered: 1 where it is open air, and what comes down the stairs from the floor above or through the roof windows, which have no blinds */
  base: Float32Array;
  /** How the light of each room is carried on into its walls and what is behind them, by zone number. Not underground. */
  beyond?: Beyond[];
  /** How far under the floor it is still indoors: the walls of a double height go down past it */
  foot?: number;
}
/** Cells to fill, one after another, each with the average of the four in `from`. The first ones are those of the room. */
interface Beyond {
  zone: number;
  own: number[];
  cells: number[];
  from: number[][];
}
/** How many cells the light of a room is carried on. The shading looks at most half a metre away. */
const REACH = 10;

/** How much skylight reaches each point of the house through each window, counting the bounce in its room. */
export function dayMap(v: Home): DayMap {
  const [x0, z0, x1, z1] = v.map;
  const [width, height] = [Math.round((x1 - x0) / CELL), Math.round((z1 - z0) / CELL)];
  const n = width * height;
  const walls = solids(v);
  const pointAt = (i: number): Point => [x0 + ((i % width) + 0.5) * CELL, z0 + (Math.floor(i / width) + 0.5) * CELL];
  // A partition thinner than a cell could slip between two: it is treated as if it filled it
  const fineOnes = v.walls.filter((m) => !m.arc).map((m) => m.rect).flatMap(([a, b, c, d]): Rect[] => {
    const [gx, gz] = [c - a, d - b].map((g) => Math.max(0, CELL + 1e-6 - g) / 2);
    return Math.min(c - a, d - b) < CELL - 1e-6 ? [[a - gx, b - gz, c + gx, d + gz]] : [];
  });
  // On a curve the thickness can cross the cells at an angle, so it takes half as much again
  const fineArcs = v.walls.filter((m) => m.arc && m.arc.outer - m.arc.inner < CELL * 1.45).map((m) => {
    const g = (CELL * 1.45 - m.arc!.outer + m.arc!.inner) / 2;
    return { ...m, rect: [m.rect[0] - g, m.rect[1] - g, m.rect[2] + g, m.rect[3] + g] as Rect, arc: { ...m.arc!, inner: m.arc!.inner - g, outer: m.arc!.outer + g } };
  });
  const steps = v.walls.flatMap((m) => (m.openings ?? []).filter((h) => h.type === 'door').map((h) => openingRect(m, h)));
  if (v.underground) {
    const zones = Uint8Array.from({ length: n }, (_, i) => 1 + v.rooms.findIndex((e) => inside(pointAt(i), e.polygon)));
    return { x0, z0, width, height, windows: [], zones, base: new Float32Array(n) };
  }
  /** -2 open air, -1 wall, -3 doorway, or the index of the room */
  const zone = Int16Array.from({ length: n }, (_, i) => {
    const p = pointAt(i);
    const e = v.rooms.findIndex((q) => inside(p, q.polygon));
    if (steps.some((r) => inRect(p, r))) return -3;
    if (fineOnes.some((r) => inRect(p, r)) || fineArcs.some((m) => inWall(p, m))) return -1;
    return e >= 0 ? e : v.walls.some((m) => inWall(p, m)) || v.excluded?.some((r) => inRect(p, r)) ? -1 : -2;
  });
  const free = (i: number) => zone[i] >= 0 || zone[i] === -3;
  const neighbours = (i: number) => [i % width ? i - 1 : i, (i + 1) % width ? i + 1 : i, i >= width ? i - width : i, i < n - width ? i + width : i];
  // Free cells and their four neighbours; where there is a wall, the cell itself
  // Where a curve meets another wall there is more of it to go through
  const curved = v.walls.some((m) => m.arc);
  const freeOnes = Int32Array.from({ length: n }, (_, i) => i).filter(free);
  const sides = new Int32Array(freeOnes.length * 4);
  freeOnes.forEach((i, k) => neighbours(i).forEach((j, q) => (sides[4 * k + q] = free(j) ? j : i)));
  const soften = (a: Float32Array<ArrayBuffer>, timesOver: number) => {
    for (; timesOver; timesOver--) {
      const s = new Float32Array(n);
      for (let k = 0, q = 0; k < freeOnes.length; k++, q += 4) s[freeOnes[k]] = (a[freeOnes[k]] * 2 + a[sides[q]] + a[sides[q + 1]] + a[sides[q + 2]] + a[sides[q + 3]]) / 6;
      a = s;
    }
    return a;
  };
  const layerOf = (rect: Rect, h: Opening, alongX: boolean) => {
    const direct = new Float32Array(n);
    const M = 5;
    const long = (h.to - h.from) / M;
    const middle = alongX ? (rect[1] + rect[3]) / 2 : (rect[0] + rect[2]) / 2;
    for (let i = 0; i < n; i++) {
      if (!free(i)) continue;
      const [x, z] = pointAt(i);
      for (let k = 0; k < M; k++) {
        const u = h.from + (k + 0.5) * long;
        const [dx, dz] = alongX ? [u - x, middle - z] : [middle - x, u - z];
        const l = Math.hypot(dx, dz);
        if (walls.some((q) => collision(x, z, dx / l, dz / l, q) < l - 0.01)) continue;
        direct[i] += ((h.lintel - h.sill) * long * Math.abs(alongX ? dz : dx)) / l / (l * l + 0.8);
      }
    }
    return spread(direct);
  };
  const spread = (direct: Float32Array<ArrayBuffer>) => {
    // Bounce: each room spreads part of what it gets, and it slips through the doors
    const plus = v.rooms.map(() => [0, 0]);
    for (let i = 0; i < n; i++) if (zone[i] >= 0) (plus[zone[i]][0] += direct[i]), plus[zone[i]][1]++;
    const bounce = soften(Float32Array.from({ length: n }, (_, i) => (zone[i] >= 0 ? plus[zone[i]][0] / plus[zone[i]][1] : 0)), 60);
    const soft = soften(direct, 14);
    let layer = Float32Array.from({ length: n }, (_, i) => (free(i) ? soft[i] * 0.45 + bounce[i] * 0.85 : 0));
    // Walls take the value of the next cell so that filtering does not darken the corners
    for (let k = 0; k < (curved ? 5 : 2); k++) {
      const s = layer.slice();
      for (let i = 0; i < n; i++)
        if (zone[i] === -1 && !layer[i]) {
          const q = neighbours(i).map((j) => layer[j]).filter(Boolean);
          if (q.length) s[i] = q.reduce((a, b) => a + b) / q.length;
        }
      layer = s;
    }
    return layer;
  };
  const windows = v.walls.flatMap((m) =>
    (m.openings ?? []).filter((h) => h.type === 'window' || h.type === 'balcony-door').map((h) => ({ rect: openingRect(m, h), y0: h.sill, y1: h.lintel, layer: layerOf(openingRect(m, h), h, axisOf(m) === 'x') })));
  const base = Float32Array.from(zone, (z) => (z === -2 ? 1 : 0));
  // Stairs that go up to another floor let its light down
  const wells = v.fixtures.some((q) => q.type === 'stairs' && q.rise !== undefined) ? holes(v, 'stairs') : [];
  const open = (v.openAbove ?? []).map((o) => o.rect);
  const fromAbove = [...[...wells, ...open].map((rect) => ({ rect, strength: WELL_LIGHT, high: v.clearHeight })), ...skylightsOf(v).map(({ rect, middle }) => ({ rect, strength: SKYLIGHT, high: Math.max(0.8, roofAt(v, middle) - 0.8) }))];
  for (const { rect: [a, b, c, d], strength, high } of fromAbove) {
    const direct = new Float32Array(n);
    const M = 3;
    const area = ((c - a) * (d - b)) / (M * M);
    for (const i of freeOnes) {
      const [x, z] = pointAt(i);
      for (let k = 0; k < M * M; k++) {
        const [dx, dz] = [a + ((c - a) * ((k % M) + 0.5)) / M - x, b + ((d - b) * (Math.floor(k / M) + 0.5)) / M - z];
        const l = Math.hypot(dx, dz) || 1e-3;
        if (!walls.some((q) => collision(x, z, dx / l, dz / l, q) < l - 0.01)) direct[i] += (strength * area) / (l * l + high ** 2);
      }
    }
    spread(direct).forEach((l, i) => (base[i] += l));
  }
  const numbers = zoneNumber(v);
  const zones = Uint8Array.from(zone, (z) => (z >= 0 ? numbers(v.rooms[z].id) : 0));
  return { x0, z0, width, height, windows, zones, base, beyond: beyondRooms(zones, neighbours), ...(Math.max(v.below?.walls ?? 0, -lowestLevel(v)) > 0 && { foot: Math.max(v.below?.walls ?? 0, -lowestLevel(v)) }) };
}

/**
 * The map has wide cells: on a wall that runs across them, light from the other side would get in by patches.
 * So each room gets a map of its own, where its light goes on past its walls.
 */
function beyondRooms(zones: Uint8Array, neighbours: (i: number) => number[]): Beyond[] {
  return [...new Set(zones)].filter(Boolean).sort((a, b) => a - b).map((zone) => {
    const own = [...zones.keys()].filter((i) => zones[i] === zone);
    const known = new Set(own);
    const [cells, from]: [number[], number[][]] = [[], []];
    let edge = own;
    for (let k = 0; k < REACH; k++) {
      const next = [...new Set(edge.flatMap(neighbours))].filter((i) => !known.has(i));
      next.forEach((i) => (cells.push(i), from.push(neighbours(i).filter((j) => known.has(j)))));
      next.forEach((i) => known.add(i));
      edge = next;
    }
    return { zone, own, cells, from };
  });
}
/** The light of a room, and what it would be past its walls */
export function lightBeyond({ own, cells, from }: Beyond, values: Float32Array): Float32Array {
  const r = new Float32Array(values.length);
  for (const i of own) r[i] = values[i];
  cells.forEach((i, k) => (r[i] = from[k].reduce((t, j) => t + r[j], 0) / from[k].length));
  return r;
}

/** Opening of a window: its plan and the heights where it starts and ends */
export interface Span {
  rect: Rect;
  y0: number;
  y1: number;
}
/** What share of the width [a, b] of a window a blind covers, if it is one of its own */
export function covers(rect: Rect, m: Furniture, stretch?: [number, number]): number {
  const alongX = rect[2] - rect[0] > rect[3] - rect[1];
  const [a, b] = stretch ?? (alongX ? [rect[0], rect[2]] : [rect[1], rect[3]]);
  const [q] = planRects(m);
  const farOff = alongX ? Math.max(rect[1] - q[3], q[1] - rect[3]) : Math.max(rect[0] - q[2], q[0] - rect[2]);
  if (farOff > 0.3) return 0;
  const [c, d] = alongX ? [q[0], q[2]] : [q[1], q[3]];
  return Math.max(0, Math.min(b, d) - Math.max(a, c)) / (b - a);
}

/** Share of the light each window lets through according to its blinds */
export function aperture({ rect, y0, y1 }: Span, blinds: { m: Furniture; value: number }[]): number {
  let covered = 0;
  for (const { m, value } of blinds) {
    const part = covers(rect, m);
    if (!part) continue;
    // The fabric may not reach the bottom, and light still comes in there
    const low = (m.y ?? 0) - value * ((m.y ?? 0) - (m.end as number));
    const height = Math.min(1, Math.max(0, y1 - low) / (y1 - y0));
    covered += part * height * (m.opaque ? 0.98 : 0.5);
  }
  return 1 - Math.min(1, covered);
}

/** Merges the windows into one map, from 0 (no light) to 1.5 */
export function blendDay(map: DayMap, apertures: number[], destination = new Float32Array(map.base.length)): Float32Array<ArrayBuffer> {
  destination.set(map.base);
  map.windows.forEach(({ layer }, k) => {
    for (let i = 0; i < layer.length; i++) destination[i] += layer[i] * apertures[k];
  });
  return destination;
}
export function dayAt(map: DayMap, values: Float32Array, [x, z]: Point): number {
  const [i, j] = [Math.floor((x - map.x0) / CELL), Math.floor((z - map.z0) / CELL)];
  return i < 0 || j < 0 || i >= map.width || j >= map.height ? 1 : values[j * map.width + i];
}
