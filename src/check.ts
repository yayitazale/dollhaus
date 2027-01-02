import { isSteps, levelOf, offLevel, ONE_STEP, stepsOf } from './levels';
import { shapeFaults } from '../server/shape.mjs';
import * as THREE from 'three';
import { DOOR_ACTIONS, DOOR_DESIGNS } from './doors';
import { wallSides } from './surfaces';
import { cleanRailing, RAILING_DESIGNS } from './railings';
import { isRadiator, radiatorDesigns } from './radiators';
import { LEAF_WAYS, stuckLeaves } from './windows';
import type { Data } from './data';
import { assess } from './evaluate';
import { withFixed } from './fixture-changes';
import { CATALOG } from './fixtures';
import { builderOf, furnish, FURNITURE } from './furniture';
import { finishOf } from './finish';
import { FROM_HOUSE, MATERIAL } from './material-catalog';
import { inWall } from './curves';
import { cellsOf, area, axisOf, curvedFaces, tilesOf, doOverlap, fitsIn, fromRect, inRect, inside, openingRect, planRects, verticalFaces } from './geometry';
import { flatShape, heights } from './fitting';
import { fixedHeights } from './fixture-heights';
import { unfold } from './proposals';
import { ledForFixture } from './leds';
import { ceilingAt, ceilingOver, crestOf, lowParts, on, roofAt, skylightsOf, slopes } from './roofs';
import { floorsOf, linkFloors, MAX_GAP, withDesign, type Space, type Spaces } from './spaces';
import { isStairs, landing, stairsOf } from './stairs';
import { cleanLook, LEVELS } from './glow';
import type { CatalogPiece, Fixture, Furniture, Home, Layout, LightLook, Point, Zone, Rect, Room } from './types';
import { apply, inWhite } from './variant';
import { obstacles, RADIUS, setAside, STEP_HEIGHT, zoneAt } from './walk';

/** What is wrong in the files of a house, said so that whoever has written them, a person or an AI, can put it right */
export interface Mistake {
  file: string;
  what: string;
}

type Shape = 'number' | 'string' | 'point' | 'rect' | 'polygon' | 'points' | 'size' | 'view';
const isNumbers = (x: unknown, n: number) => Array.isArray(x) && x.length === n && x.every((v) => typeof v === 'number' && Number.isFinite(v));
const IS: Record<Shape, [(x: unknown) => boolean, string]> = {
  number: [(x) => typeof x === 'number' && Number.isFinite(x), 'a number'],
  string: [(x) => typeof x === 'string' && x !== '', 'a text'],
  point: [(x) => isNumbers(x, 2), 'a point, [x, z]'],
  rect: [(x) => isNumbers(x, 4) && (x as number[])[0] < (x as number[])[2] && (x as number[])[1] < (x as number[])[3], '[x0, z0, x1, z1] in metres, with x0 < x1 and z0 < z1'],
  polygon: [(x) => Array.isArray(x) && x.length >= 3 && x.every((p) => isNumbers(p, 2)), 'a list of three or more points, [x, z]'],
  points: [(x) => Array.isArray(x) && x.length > 0 && x.every((p) => isNumbers(p, 2)), 'a list of points, [x, z]'],
  size: [(x) => isNumbers(x, 3) && (x as number[]).every((v) => v > 0), '[width, depth, height] in metres'],
  view: [(x) => isNumbers((x as Zone['view'])?.pos, 2) && isNumbers((x as Zone['view'])?.lookAt, 2), '{ "pos": [x, z], "lookAt": [x, z] }'],
};
const WALL: Record<string, Shape> = { id: 'string', type: 'string', rect: 'rect' };
const OPENING: Record<string, Shape> = { id: 'string', type: 'string', from: 'number', to: 'number', sill: 'number', lintel: 'number' };
const ZONE: Record<string, Shape> = { id: 'string', name: 'string', surface: 'number', polygon: 'polygon', view: 'view' };
/** How much higher or lower than the rest a room can be */
const MAX_LEVEL = 1.5;
/** What a room needs from floor to ceiling */
const HEADROOM = 2;
const FIXTURE: Record<string, Shape> = { id: 'string', type: 'string', room: 'string', rect: 'rect' };
const ROOF: Record<string, Shape> = { id: 'string', shape: 'string', rect: 'rect', eaves: 'number' };
const CHIMNEY: Record<string, Shape> = { id: 'string', rect: 'rect', top: 'number' };
const SKYLIGHT: Record<string, Shape> = { id: 'string', name: 'string', rect: 'rect' };
const LIGHT: Record<string, Shape> = { id: 'string', name: 'string', room: 'string', points: 'points', elevation: 'number', strength: 'number' };
const ITEM: Record<string, Shape> = { id: 'string', name: 'string', type: 'string', room: 'string', center: 'point', size: 'size', turn: 'number' };
const WALL_TYPES = ['facade', 'partition', 'pillar', 'shaft', 'party-wall'];
const OPENING_TYPES = ['window', 'balcony-door', 'door', 'entrance', 'gate'];
/** The lists the engine goes through without asking whether they are there */
const LISTS = ['walls', 'rooms', 'terraces', 'bulkheads', 'fixtures', 'lights', 'neighbours', 'railings', 'dividers', 'roof', 'slab'] as const;

const cm = (m: number) => `${Math.round(m * 100)} cm`;
const at = ([x, z]: Point) => `[${x.toFixed(2)}, ${z.toFixed(2)}]`;
const edges = (p: Point[]) => p.map((a, i) => [a, p[(i + 1) % p.length]] as const);
const perimeter = (p: Point[]) => edges(p).reduce((t, [a, b]) => t + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);

/** Shape of what is written: what is missing or is not what it should be */
function checkShape(home: Home, layout: Layout, say: (file: 'data' | 'layout', what: string) => void) {
  const look = (file: 'data' | 'layout', where: string, x: unknown, shape: Record<string, Shape>) => {
    for (const [k, s] of Object.entries(shape)) if (!IS[s][0]((x as Record<string, unknown>)?.[k])) say(file, `${where}: “${k}” has to be ${IS[s][1]}`);
  };
  const nameOf = (list: string, x: { id?: string }, i: number) => (x?.id ? `${list} “${x.id}”` : `${list}[${i}]`);
  const oneOf = (where: string, k: string, x: unknown, valid: string[]) => { if (!valid.includes(x as string)) say('data', `${where}: “${k}” is “${x}” and has to be one of ${valid.join(', ')}`); };
  for (const k of LISTS) if (!Array.isArray(home[k])) say('data', `“${k}” has to be a list, even if it is empty`);
  if (!IS.rect[0](home.map)) say('data', `“map” has to be ${IS.rect[1]}: the house with some margin`);
  if (!IS.point[0](home.framing?.center) || !IS.polygon[0](home.framing?.outline)) say('data', '“framing” has to be { "center": [x, z], "outline": [[x, z], …] }');
  const s = home.site;
  if (!s || !IS.number[0](s.latitude) || !IS.number[0](s.longitude) || !IS.number[0](s.planUpAzimuth) || Math.abs(s.latitude) > 90 || Math.abs(s.longitude) > 180) say('data', '“site” needs “latitude”, “longitude” and “planUpAzimuth”, in degrees');
  home.walls?.forEach((m, i) => {
    const where = nameOf('walls', m, i);
    look('data', where, m, WALL);
    oneOf(where, 'type', m.type, WALL_TYPES);
    m.openings?.forEach((h, j) => {
      look('data', `${where}, ${nameOf('openings', h, j)}`, h, OPENING);
      oneOf(`${where}, ${nameOf('openings', h, j)}`, 'type', h.type, OPENING_TYPES);
    });
  });
  home.rooms?.forEach((z, i) => {
    look('data', nameOf('rooms', z, i), z, { ...ZONE, ceiling: 'number' });
    if (z?.openBelow !== undefined && typeof z.openBelow !== 'boolean') say('data', `${nameOf('rooms', z, i)}: “openBelow” has to be true or false`);
    if (z?.level !== undefined && !(IS.number[0](z.level) && Math.abs(z.level) <= MAX_LEVEL)) say('data', `${nameOf('rooms', z, i)}: “level” is the height of its floor above that of the rest, in metres, from -${MAX_LEVEL} to ${MAX_LEVEL}`);
  });
  home.terraces?.forEach((z, i) => look('data', nameOf('terraces', z, i), z, ZONE));
  home.fixtures?.forEach((q, i) => {
    look('data', nameOf('fixtures', q, i), q, FIXTURE);
    oneOf(nameOf('fixtures', q, i), 'front', q.front, ['N', 'S', 'E', 'W']);
  });
  if (home.pitchedRoofs !== undefined && !Array.isArray(home.pitchedRoofs)) say('data', '“pitchedRoofs” has to be a list');
  else home.pitchedRoofs?.forEach((r, i) => {
    const where = nameOf('pitchedRoofs', r, i);
    look('data', where, r, ROOF);
    oneOf(where, 'shape', r.shape, ['gable', 'hip', 'shed', 'flat']);
    if (r.shape !== 'flat' && !IS.number[0](r.ridge)) say('data', `${where}: “ridge” has to be a number`);
    if (r.parapet !== undefined && !(IS.number[0](r.parapet) && r.parapet >= 0)) say('data', `${where}: “parapet” has to be a height, or 0 for none`);
    if (r.shape === 'shed') oneOf(where, 'high', r.high, ['N', 'S', 'E', 'W']);
    else if (r.along !== undefined) oneOf(where, 'along', r.along, ['x', 'z']);
    if (r.ridgeAt !== undefined && !IS.number[0](r.ridgeAt)) say('data', `${where}: “ridgeAt” has to be a number`);
    r.skylights?.forEach((s, j) => look('data', `${where}, ${nameOf('skylights', s, j)}`, s, SKYLIGHT));
  });
  if (home.chimneys !== undefined && !Array.isArray(home.chimneys)) say('data', '“chimneys” has to be a list');
  else home.chimneys?.forEach((c, i) => look('data', nameOf('chimneys', c, i), c, CHIMNEY));
  const glows = (file: 'data' | 'layout', where: string, x?: LightLook) => {
    if (x !== undefined && Object.keys(cleanLook(x) ?? {}).length !== Object.keys(x ?? {}).length) say(file, `${where}: “glow” has to be { "color": "#rrggbb", "level": from ${LEVELS.join(' to ')} }, or only one of them`);
  };
  home.lights?.forEach((l, i) => {
    look('data', nameOf('lights', l, i), l, LIGHT);
    glows('data', nameOf('lights', l, i), l?.glow);
  });
  layout.furniture?.forEach((m, i) => {
    look('layout', nameOf('furniture', m, i), m, ITEM);
    glows('layout', nameOf('furniture', m, i), m?.glow);
  });
}

/** Walls, openings and rooms fit together as in a real house */
function checkPlan(v: Home, say: (what: string) => void) {
  const zones: Zone[] = [...v.rooms, ...v.terraces];
  const ids = [...v.walls, ...v.walls.flatMap((m) => m.openings ?? []), ...zones, ...v.fixtures, ...v.lights, ...(v.pitchedRoofs ?? []), ...(v.chimneys ?? []), ...skylightsOf(v)].map((x) => x.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) say(`the id “${id}” is used more than once`);

  for (const m of v.walls) {
    if (m.arc) continue;
    const [from, to] = axisOf(m) === 'x' ? [m.rect[0], m.rect[2]] : [m.rect[1], m.rect[3]];
    let end = from;
    for (const h of [...(m.openings ?? [])].sort((a, b) => a.from - b.from)) {
      const where = `opening “${h.id}” of wall “${m.id}”`;
      if (h.from < from || h.to > to) say(`${where} goes from ${h.from} to ${h.to}, outside the wall, which goes from ${from} to ${to}. “from” and “to” are coordinates of the plan, not distances along the wall`);
      if (h.to <= h.from) say(`${where}: “to” has to be greater than “from”`);
      if (h.from < end && end > from) say(`${where} overlaps the previous one`);
      if (h.lintel <= h.sill || h.lintel > v.clearHeight) say(`${where}: “lintel” (${h.lintel}) has to be above “sill” (${h.sill}) and not above “clearHeight” (${v.clearHeight})`);
      if (!h.name) say(`${where} has no “name”, and it is shown in the list of doors and windows`);
      if (h.hinges && h.leaves && h.hinges.length !== h.leaves) say(`${where}: “hinges” needs one value per leaf (${h.leaves})`);
      for (const b of h.hinges ?? []) if (!LEAF_WAYS.includes(b)) say(`${where}: “hinges” has “${b}”, and each one has to be one of ${LEAF_WAYS.join(', ')}`);
      if (h.hinges && stuckLeaves(h.hinges).length) say(`${where}: a leaf that slides needs a “fixed” one beside it, on the side it slides to`);
      if (h.action !== undefined && !DOOR_ACTIONS.some((a) => a.id === h.action)) say(`${where}: “action” is “${h.action}” and has to be one of ${DOOR_ACTIONS.map((a) => a.id).join(', ')}`);
      if (h.design !== undefined && !DOOR_DESIGNS.some((a) => a.id === h.design)) say(`${where}: “design” is “${h.design}” and has to be one of ${DOOR_DESIGNS.map((a) => a.id).join(', ')}`);
      if (h.bars && !(h.bars.length === 2 && h.bars.every((n) => Number.isInteger(n) && n > 0))) say(`${where}: “bars” has to be [panes across, panes up]`);
      end = h.to;
    }
  }

  for (const z of zones) {
    const real = area(z.polygon);
    // Tiles take up to 2.5 cm of each wall, and what a plan says rarely counts them. On terraces it may count the railing or not
    const slack = v.rooms.includes(z as never) ? Math.max(real * 0.02, perimeter(z.polygon) * 0.025) : real * 0.08;
    if (Math.abs(real - z.surface) > slack) say(`“${z.id}”: its polygon measures ${real.toFixed(2)} m² and “surface” says ${z.surface}. One of the two is wrong`);
    // Nobody stands in a room with no floor
    if (!(z as Room).openBelow && !inside(z.view.pos, z.polygon)) say(`“${z.id}”: “view.pos” ${at(z.view.pos)} is outside the room`);
  }

  // Each room, closed by walls all around, except where it opens onto another one
  const faces = verticalFaces(v);
  const curves = curvedFaces(v);
  for (const r of v.rooms) {
    const long = faces.filter((c) => c.finish === r.id && c.y1 === v.clearHeight).reduce((t, c) => t + c.u1 - c.u0, 0) + curves.filter((c) => c.finish === r.id).reduce((t, c) => t + Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]), 0);
    let shared = 0;
    for (const o of zones) if (o !== r) for (const [a, b] of edges(r.polygon)) for (const [c, d] of edges(o.polygon)) for (const k of [0, 1] as const) {
      const j = (1 - k) as 0 | 1;
      if (Math.abs(a[k] - b[k]) < 0.01 && Math.abs(c[k] - d[k]) < 0.01 && Math.abs(a[k] - c[k]) < 0.01) shared += Math.max(0, Math.min(Math.max(a[j], b[j]), Math.max(c[j], d[j])) - Math.max(Math.min(a[j], b[j]), Math.min(c[j], d[j])));
    }
    const open = perimeter(r.polygon) - shared - long;
    if (Math.abs(open) > 0.05) say(open > 0 ? `“${r.id}” has ${cm(open)} of its outline with no wall. Its polygon has to follow the faces of the walls exactly, and corners need a wall too` : `“${r.id}” has ${cm(-open)} of wall more than its outline: two walls overlap or its polygon does not follow them`);
  }

  // A room that goes into a wall or into another room
  const [X0, Z0, X1, Z1] = v.map;
  const seen = new Set<string>();
  for (let x = X0; x < X1; x += 0.05) for (let z = Z0; z < Z1; z += 0.05) {
    const p: Point = [x + 0.0123, z + 0.0123];
    const here = zones.filter((q) => inside(p, q.polygon));
    if (here.length > 1 && !seen.has(here[0].id + here[1].id)) {
      seen.add(here[0].id + here[1].id);
      say(`“${here[0].id}” and “${here[1].id}” overlap around ${at(p)}`);
    }
    const wall = here.length && v.walls.find((m) => inWall(p, m, 0.015));
    if (wall && !seen.has(here[0].id + wall.id)) {
      seen.add(here[0].id + wall.id);
      say(`“${here[0].id}” goes into the wall “${wall.id}” around ${at(p)}`);
    }
  }

  const railings = [...v.terraces.map((z) => ({ where: `terrace “${z.id}”`, look: z.railing })), ...v.fixtures.map((q) => ({ where: `fixture “${q.id}”`, look: q.railing }))];
  for (const { where, look } of railings) {
    if (look === undefined) continue;
    const written = Object.keys(look ?? {}).length;
    if (!written || Object.keys(cleanRailing(look) ?? {}).length !== written) say(`${where}: “railing” has to be { "design", "color" }, with a colour such as “#26292c” and a design that is one of ${RAILING_DESIGNS.map((d) => d.id).join(', ')}`);
  }
  for (const q of v.fixtures) {
    if (isRadiator(q) && q.design !== undefined && !radiatorDesigns(q).some((d) => d.id === q.design)) say(`fixture “${q.id}”: “design” is “${q.design}” and has to be one of ${radiatorDesigns(q).map((d) => d.id).join(', ')}`);
    if (q.led && !ledForFixture(q)) say(`fixture “${q.id}”: “led” is only for wall units and wardrobes with doors`);
    if (!CATALOG[q.type]) say(`fixture “${q.id}”: there is no type “${q.type}”. There are: ${Object.keys(CATALOG).join(', ')}`);
    const zone = zones.find((z) => z.id === q.room);
    if (!zone) say(`fixture “${q.id}”: there is no room “${q.room}”`);
    else if (!inside([(q.rect[0] + q.rect[2]) / 2, (q.rect[1] + q.rect[3]) / 2], zone.polygon)) say(`fixture “${q.id}” is outside “${q.room}”`);
  }
  for (const l of v.lights) {
    const zone = zones.find((z) => z.id === l.room);
    if (!zone) say(`light “${l.id}”: there is no room “${l.room}”`);
    else for (const p of l.points) if (!inside(p, zone.polygon) && !v.rooms.some((r) => r.lightsWith === l.room && inside(p, r.polygon))) say(`light “${l.id}”: the point ${at(p)} is outside “${l.room}”`);
  }
  if (!v.rooms.some((r) => r.id === v.entrance)) say(`“entrance” says “${v.entrance}”, which is not a room`);
  if (v.rooms.some((r) => r.id === v.entrance && r.openBelow)) say(`“entrance” says “${v.entrance}”, which has no floor`);
  if (!v.fixtures.some(isStairs) && !v.walls.some((m) => m.openings?.some((h) => h.type === 'entrance' || h.type === 'gate'))) say('there is no way in: some wall needs an opening of type “entrance” (or “gate” in a garage), or, on another floor, stairs have to reach it');
}

/** Sloping roofs rest on the walls, and what is under them fits */
function checkRoofs(v: Home, say: (what: string) => void) {
  for (const r of v.pitchedRoofs ?? []) {
    const where = `roof “${r.id}”`;
    const [x0, z0, x1, z1] = r.rect;
    if (r.shape !== 'flat' && crestOf(r) <= r.eaves) { say(`${where}: “ridge” (${r.ridge}) has to be above “eaves” (${r.eaves})`); continue; }
    const [from, to] = r.along === 'z' ? [x0, x1] : [z0, z1];
    if (r.ridgeAt !== undefined && r.shape !== 'shed' && r.shape !== 'flat' && (r.ridgeAt <= from || r.ridgeAt >= to)) { say(`${where}: “ridgeAt” (${r.ridgeAt}) has to be between ${from} and ${to}: it is a coordinate of the plan`); continue; }
    if (r.shape === 'hip' && r.ridgeAt === undefined && (r.along === 'z' ? z1 - z0 < x1 - x0 : x1 - x0 < z1 - z0)) say(`${where}: the ridge of a hip roof runs along its longest side. Look at “along”`);
    if (!v.walls.some((m) => (m.type === 'facade' || m.type === 'pillar') && [0, 1].some((k) => Math.abs(m.rect[k] - r.rect[k]) < 0.02))) say(`${where}: “rect” does not start at the outer face of any “facade” wall or “pillar”. The eaves go apart, in “overhang”`);
    // Between a flat ceiling and the slope there is always some room
    if (r.shape === 'flat' && r.eaves < v.clearHeight - 0.01) say(`${where}: “eaves” (${r.eaves}) of a flat roof cannot be below “clearHeight” (${v.clearHeight})`);
    if (crestOf(r) > v.clearHeight + 0.01 && r.eaves < v.clearHeight - 0.01) say(`${where}: with rooms under the slope, “clearHeight” (${v.clearHeight}) has to reach the ridge (${r.ridge}). The height of a flat ceiling goes in each room, in “ceiling”`);
    for (const s of r.skylights ?? []) {
      const own = `roof window “${s.id}”`;
      const [a, b, c, d] = s.rect;
      if (a < x0 || b < z0 || c > x1 || d > z1) say(`${own} is outside “rect” of its roof`);
      else {
        // Each corner is on the lowest slope there: some slope has to be the lowest at all four
        const all = slopes(r);
        if (!all.some((q) => fromRect(s.rect).every((p) => on(q, p) < Math.min(...all.map((k) => on(k, p))) + 0.001))) say(`${own} crosses the ridge or an edge: each one goes on a single slope`);
      }
      if (!v.rooms.some((e) => fitsIn(fromRect(s.rect), e.polygon))) say(`${own} is not over a single room`);
    }
  }
  for (const c of v.chimneys ?? []) {
    const highest = Math.max(...fromRect(c.rect).map((p) => roofAt(v, p)));
    if (!Number.isFinite(highest)) say(`chimney “${c.id}” does not come out of any of the “pitchedRoofs”`);
    else if (c.top < highest + 0.3) say(`chimney “${c.id}”: “top” (${c.top}) hardly comes out of the roof, which is ${highest.toFixed(2)} high there`);
  }
  checkLevels(v, say);
  if (!v.pitchedRoofs?.length) return;
  for (const m of v.walls) for (const h of m.openings ?? []) {
    const free = Math.min(...fromRect(openingRect(m, h)).map((p) => roofAt(v, p)));
    if (h.lintel > free + 0.001) say(`opening “${h.id}” of wall “${m.id}” goes through the roof, which is ${free.toFixed(2)} high there`);
  }
  for (const q of v.fixtures) {
    if (q.type === 'stairs' || q.type === 'stairwell') continue;
    const free = ceilingOver(v, q.room, [fromRect(q.rect)]);
    if (fixedHeights(q)[1] > free + 0.01) say(`fixture “${q.id}” goes through the ceiling, which is ${free.toFixed(2)} high there`);
  }
  for (const l of v.lights) if (!l.fixture) for (const p of l.points) if (l.elevation > ceilingAt(v, l.room, p) + 0.01) say(`light “${l.id}”: at ${at(p)} the ceiling is ${ceilingAt(v, l.room, p).toFixed(2)} high, below its “elevation”`);
}

/** Split levels: rooms higher or lower than the rest of their floor, and the steps between them */
function checkLevels(v: Home, say: (what: string) => void) {
  for (const r of v.rooms.filter((z) => z.level)) {
    if (r.openBelow) say(`“${r.id}”: a room with no floor has no “level”`);
    if (r.ceiling - r.level! < HEADROOM) say(`“${r.id}”: between its floor and its ceiling there are ${cm(r.ceiling - r.level!)}, and a room needs ${cm(HEADROOM)}`);
    if (r.polygon.some((p) => roofAt(v, p) < r.ceiling - 0.001)) say(`“${r.id}”: a room at another height cannot be under a sloping ceiling`);
  }
  for (const m of v.walls)
    for (const h of m.openings ?? []) {
      const r = !m.arc && offLevel(v, m, h);
      if (!r) continue;
      if (h.type !== 'window') say(`opening “${h.id}” of wall “${m.id}”: a room at another height, such as “${r.id}”, can only have windows. Doors go between rooms at the height of the floor`);
      else say(`opening “${h.id}” of wall “${m.id}”: its “sill” (${h.sill}) is below the floor of “${r.id}”, at ${r.level}. Sills are measured from the base of the floor`);
    }
  for (const q of v.fixtures.filter(isSteps)) {
    const where = `steps “${q.id}”`;
    const s = stepsOf(v, q);
    if (s.high - s.low <= ONE_STEP / 2) say(`${where}: the room behind them is not higher than “${q.room}”. They go in the lower room, and “front” is the side of the first step`);
    else if (s.risers < 2) say(`${where}: there are only ${cm(s.high - s.low)} to climb, which needs no steps`);
    else if (s.depth / (s.risers - 1) < 0.22) say(`${where}: to climb ${cm(s.high - s.low)} they need to be at least ${cm(0.22 * (s.risers - 1))} deep`);
    const room = v.rooms.find((e) => e.id === q.room);
    if (room && !fitsIn(fromRect(q.rect), room.polygon)) say(`${where}: they stick out of “${q.room}”`);
  }
}

/** Floors fit on top of each other, and stairs go from one to the next */
function checkFloors(spaces: Spaces, say: (what: string) => void) {
  const floors = floorsOf(spaces);
  if (spaces.home.elevation) say('“home” is the floor the others are measured from: its “elevation” is 0, or nothing');
  floors.forEach((e, i) => {
    const under = floors[i - 1];
    for (const z of e.data.rooms.filter((q) => (q.level ?? 0) < 0)) if (under) say(`“${z.id}” of “${e.id}”: only the lowest floor can have sunken rooms`);
    for (const z of e.data.rooms.filter((q) => q.openBelow)) {
      const where = `“${z.id}” of “${e.id}”`;
      if (!under) { say(`${where}: “openBelow” needs a floor below`); continue; }
      if (cellsOf(z.polygon, []).some((cell) => !covered(cell, under.data))) say(`${where}: with “openBelow”, all of it has to be over rooms of “${under.id}”`);
    }
    const above = floors[i + 1];
    if (!above) return;
    if ((above.elevation ?? 0) === (e.elevation ?? 0)) return say(`“${e.id}” and “${above.id}” are at the same height: draw them in one plan or, if one is a garage on its own, take out its “elevation”`);
    const gap = (above.elevation ?? 0) - (e.elevation ?? 0) - e.data.clearHeight;
    if (gap < 0.1 || gap > MAX_GAP) say(`between “${e.id}” and “${above.id}” there are ${cm(gap)}: “elevation” is the height from floor to floor, that is, “clearHeight” (${e.data.clearHeight}) plus the thickness of the floor, from 0.2 to 0.4`);
  });
}

/** Whether all of a rectangle is over rooms or walls of a floor, looked at every 10 cm */
function covered([x0, z0, x1, z1]: Rect, v: Home) {
  for (let x = x0 + 0.05; x < x1; x += 0.1)
    for (let z = z0 + 0.05; z < z1; z += 0.1) if (!v.rooms.some((q) => inside([x, z], q.polygon)) && !v.walls.some((m) => inWall([x, z], m))) return false;
  return true;
}

/** The stairs of a floor. The space has already been linked with the one above. */
function checkStairs({ data: v }: Space, above: Space | undefined, say: (what: string) => void) {
  for (const q of v.fixtures.filter((x) => x.type === 'stairs')) {
    const where = `stairs “${q.id}”`;
    if (q.shape !== undefined && !['straight', 'l', 'u', 'spiral'].includes(q.shape as string)) { say(`${where}: “shape” is “${q.shape}” and has to be straight, l, u or spiral`); continue; }
    if (q.toward !== undefined && !['left', 'right'].includes(q.toward as string)) say(`${where}: “toward” has to be left or right`);
    if (!above) { say(`${where}: there is no floor above. Add it to “spaces” with its “elevation”`); continue; }
    const levelled = [v, above.data].flatMap((home, i) => home.fixtures.filter((x) => (i ? x.stairs === q.id : x.id === q.id)).map((x) => levelOf(home, x.room)));
    if (levelled.some((n) => n !== 0)) say(`${where}: stairs go from and to rooms at the height of their floor, not sunken or raised ones`);
    const s = stairsOf(q);
    const riser = s.rise / (s.treads.length + 1);
    if (riser < 0.12 || riser > 0.24) say(`${where}: each step is ${cm(riser)} high, and it is usually between 16 and 20. Look at “steps”`);
    if (q.shape !== 'spiral') {
      const deep = Math.min(...s.treads.flatMap(({ outline: [a, b, c] }) => [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])]));
      if (deep < 0.17) say(`${where}: the steps are ${cm(deep)} deep and a foot does not fit. “rect” is too short, or there are too many “steps”`);
    }
    if (!inside(landing(s, 'foot'), v.rooms.find((r) => r.id === q.room)?.polygon ?? [])) say(`${where}: whoever is about to climb would be at ${at(landing(s, 'foot'))}, outside “${q.room}”. “front” is the side of the first step`);
    for (const [floor, home] of [['', v], [` of “${above.id}”`, above.data]] as const) {
      const wall = home.walls.find((m) => s.parts.some((p) => doOverlap(p, m.rect, 0.015)));
      if (wall) say(`${where}: they go through the wall “${wall.id}”${floor}`);
    }
    if (![...above.data.rooms, ...above.data.terraces].some((z) => inside(landing(s, 'top'), z.polygon))) say(`${where}: they come out at ${at(landing(s, 'top'))}, where “${above.id}” has no room. Both floors have the same origin`);
  }
}

/** `shared`: rooms and furniture of the other floors that use the same style */
function checkStyle(space: Space, shared: { rooms: Set<string>; items: Set<string> }, say: (what: string) => void) {
  const { style, data: v, layout } = space;
  const zones = [...v.rooms, ...v.terraces];
  if (style.roof && !style.materials[style.roof]) say(`“roof” says “${style.roof}”, which is not in “materials”`);
  if (!style.materials[style.facade]) say(`“facade” says “${style.facade}”, which is not in “materials”`);
  for (const k of ['doors', 'windows', 'skirting'] as const) if (!style.joinery?.[k]) say(`“joinery” needs the colour of “${k}”`);
  for (const z of zones) {
    const r = style.rooms[z.id];
    if (!r) say(`“rooms” needs “${z.id}”`);
    else for (const [k, id] of Object.entries({ floor: r.floor, ...(v.rooms.includes(z as never) && { wall: r.wall, ceiling: r.ceiling }) })) if (!style.materials[id ?? '']) say(`“rooms”, “${z.id}”: “${k}” says “${id}”, which is not in “materials”`);
  }
  const sides = wallSides(v);
  const inIt = (where: string, id: string) => { if (!style.materials[id]) say(`${where} says “${id}”, which is not in “materials”`); };
  for (const z of v.rooms) {
    const { walls = {}, skirtingMaterial, skirtingHeight } = style.rooms[z.id] ?? {};
    if (skirtingMaterial) inIt(`“rooms”, “${z.id}”: “skirtingMaterial”`, skirtingMaterial);
    if (skirtingHeight !== undefined && !(IS.number[0](skirtingHeight) && skirtingHeight > 0 && skirtingHeight < z.ceiling)) say(`“rooms”, “${z.id}”: “skirtingHeight” has to be a height in metres`);
    for (const [key, id] of Object.entries(walls)) {
      inIt(`“rooms”, “${z.id}”, “walls”, “${key}”`, id);
      const own = sides.filter((w) => w.room === z.id).map((w) => w.key);
      if (!own.includes(key)) say(`“rooms”, “${z.id}”, “walls”: there is no “${key}”. There are: ${own.join(', ')}`);
    }
  }
  for (const [key, id] of Object.entries(style.openings ?? {})) inIt(`“openings”, “${key}”`, id);
  for (const id of Object.keys(style.rooms)) if (!shared.rooms.has(id)) say(`“rooms” has “${id}”, which is not in the plan`);
  for (const x of space.derived) {
    const known = new Set(['painted', 'wood', 'all', ...shared.rooms]);
    for (const k of ['walls', 'floors', 'worktops', 'fronts'] as const) for (const id of Object.keys(x[k] ?? {})) if (!known.has(id)) say(`style “${x.id}”, “${k}”: there is no room “${id}”`);
    for (const id of Object.keys(x.furniture ?? {})) if (!shared.items.has(id)) say(`style “${x.id}”: there is no item “${id}”`);
    const { style: made } = apply(style, space.derived, layout, inWhite(x.id));
    for (const [id, z] of Object.entries(made.rooms)) for (const m of [z.floor, z.wall, z.worktop, z.fronts]) if (m && !made.materials[m]) say(`style “${x.id}”, “${id}”: there is no material “${m}” in the library`);
  }
}

/** The type of a piece with its own shape that is none of the others */
const CUSTOM = 'custom';
const ownShapeFaults = (m: Furniture): string[] => (m.shape === undefined ? [] : shapeFaults(m));

/** The furniture fits, doors open and every room can be walked to */
function checkLayout(v0: Home, d: Layout, say: (what: string) => void, own = false, bare = false) {
  const zones = [...v0.rooms, ...v0.terraces];
  const ids = d.furniture.map((m) => m.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) say(`the id “${id}” is used more than once`);
  let known = true;
  for (const m of d.furniture) {
    for (const what of ownShapeFaults(m)) { known = false; say(`“${m.id}”: ${what}`); }
    if (!FURNITURE[m.type] && !(m.shape && m.type === CUSTOM)) { known = false; say(`“${m.id}”: there is no type “${m.type}”. There are: ${Object.keys(FURNITURE).join(', ')}`); }
    if (!zones.some((z) => z.id === m.room)) { known = false; say(`“${m.id}”: there is no room “${m.room}”`); }
  }
  if (!known) return;
  const report = assess(v0, d);
  for (const [id, why] of Object.entries(report.problems)) say(`“${id}”: ${why.join(', ')}`);
  // Without furniture yet, the trips to it wait
  for (const r of report.trips) if (r.metres === null && !(bare && r.missing)) say(`there is no way on foot for “${r.name}”. If the item or fixture it names exists, something is in the way`);

  const v = withFixed(v0, d);
  // A proposal may put something there: whoever walks in is set aside
  if (own) for (const z of zones) for (const m of d.furniture) if (!flatShape(m) && heights(m)[0] < 1.7 && m.type !== 'pergola' && planRects(m).some((r) => inRect(z.view.pos, r))) say(`the view of “${z.id}” is inside “${m.id}”: move “view.pos”`);
  // The floor a person fits on, in 5 cm squares, filled from where the walk starts
  const obs = obstacles(v, d);
  const step = 0.05;
  const fits = ([x, z]: Point) => !obs.some(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < RADIUS - 0.001);
  const start = setAside((v.rooms.find((r) => r.id === v.entrance) ?? v.rooms[0]).view.pos, obs);
  const corners = zones.flatMap((z) => z.polygon);
  const [left, top, right, bottom] = [Math.min(...corners.map((p) => p[0])), Math.min(...corners.map((p) => p[1])), Math.max(...corners.map((p) => p[0])), Math.max(...corners.map((p) => p[1]))];
  const seen = new Set<string>();
  const arrives = new Set<string>();
  const queue: [number, number][] = [[0, 0]];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    const p: Point = [start[0] + i * step, start[1] + j * step];
    if (seen.has(`${i},${j}`) || p[0] < left || p[0] > right || p[1] < top || p[1] > bottom) continue;
    seen.add(`${i},${j}`);
    if (!fits(p)) continue;
    const zone = zoneAt(p, v);
    if (zone) arrives.add(zone.id);
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  for (const q of v.fixtures) if (q.type === 'stairs' || q.type === 'stairwell') {
    const p = landing(stairsOf(q), q.type === 'stairs' ? 'foot' : 'top');
    if (zones.some((z) => inside(p, z.polygon)) && !fits(p)) say(`something is in the way of the stairs “${q.stairs ?? q.id}”, at ${at(p)}`);
  }
  // One stoops into a store room under the roof
  const low = lowParts(v, STEP_HEIGHT);
  for (const z of zones) if (!(z as Room).openBelow && !arrives.has(z.id) && tilesOf(z.polygon, low).length) say(`“${z.id}” cannot be walked to from “${v.entrance}”: a door is missing or something is in front of it`);
}

/** Everything that is wrong in a house. Empty if it is ready to be opened. */
export function checkHouse(data: Pick<Data, 'spaces'>, files: Record<string, { data: string; style?: string; layout?: string }>): Mistake[] {
  const r: Mistake[] = [];
  const attempt = (file: string, f: (say: (what: string) => void) => void) => {
    try {
      f((what) => r.push({ file, what }));
    } catch (err) {
      r.push({ file, what: `it could not be checked to the end: ${(err as Error).message}` });
    }
  };
  /** Without a style or a layout, what is wrong with them comes from the plan */
  const filesOf = (space: Space) => {
    const { data: plan, style = plan, layout = plan } = files[space.id];
    return { data: plan, style, layout };
  };
  const bad = new Set<string>();
  for (const space of Object.values(data.spaces) as Space[]) {
    checkShape(space.data, space.layout, (file, what) => {
      bad.add(space.id);
      r.push({ file: filesOf(space)[file], what });
    });
    if (space.date !== undefined && (!/^\d{4}-\d\d-\d\d$/.test(space.date) || Number.isNaN(Date.parse(space.date)))) r.push({ file: 'house.json', what: `“date” is “${space.date}” and has to be a day such as 2026-12-24` });
  }
  // With something badly written, the rest would only say the same in a more confusing way
  let spaces = data.spaces;
  if (!bad.size) attempt('house.json', (say) => {
    checkFloors(spaces, say);
    spaces = linkFloors(spaces);
  });
  const floors = floorsOf(spaces);
  const all = Object.values(spaces) as Space[];
  if (!bad.size) for (const { id } of floors[0].proposals.filter((p) => p.house)) attempt(`layouts, “${id}”`, (say) => {
    if (floors.length < 2) say('“floors” is for houses with several floors. With only one, use “base”');
    const changed = floorsOf(withDesign(spaces, id));
    changed.forEach((e, i) => {
      const parts = floors[i].proposals.find((p) => p.house && p.id === id)!;
      for (const q of Object.keys(parts.fixtures?.changes ?? {})) if (!floors[i].data.fixtures.some((x) => x.id === q)) say(`there is no fixture “${q}” in “${e.id}”`);
      // Those that stay as they were have already been checked
      if (parts.fixtures?.changes || parts.fixtures?.added) checkStairs(e, changed[i + 1], say);
    });
  });
  for (const space of all) {
    if (bad.has(space.id)) continue;
    const f = filesOf(space);
    const twin = all.find((e) => e !== space && !e.bare && !space.bare && e.layout.id === space.layout.id);
    if (twin) r.push({ file: f.layout, what: `its “id”, “${space.layout.id}”, is also that of the layout of “${twin.id}”, and proposals would not know which of the two they are for` });
    if (!bad.size && floors.includes(space)) attempt(f.data, (say) => checkStairs(space, floors[floors.indexOf(space) + 1], say));
    attempt(f.data, (say) => checkPlan(space.data, say));
    attempt(f.data, (say) => checkRoofs(space.data, say));
    const sharing = all.filter((e) => e.style.id === space.style.id && !bad.has(e.id));
    const shared = { rooms: new Set(sharing.flatMap((e) => [...e.data.rooms, ...e.data.terraces].map((z) => z.id))), items: new Set(sharing.flatMap((e) => e.layout.furniture.map((m) => m.id))) };
    attempt(f.style, (say) => checkStyle(space, shared, say));
    attempt(f.layout, (say) => checkLayout(space.data, space.layout, say, true, space.bare));
    for (const p of space.proposals) attempt(p.house ? `layouts, “${p.id}”, “${space.id}”` : `layouts, “${p.id}”`, (say) => {
      for (const id of Object.keys(p.furniture ?? {})) if (!space.layout.furniture.some((m) => m.id === id)) say(`there is no item “${id}”`);
      const stairs = (q: Partial<Fixture> & { id?: string }) => space.data.fixtures.some((x) => x.id === q.id && x.type.startsWith('stair')) || q.type === 'stairs';
      if ([...Object.keys(p.fixtures?.changes ?? {}).map((id) => ({ id })), ...(p.fixtures?.added ?? [])].some(stairs) && !p.house) say('a proposal of one floor cannot change the stairs, because the other floor would not know. Use “floors” instead of “base”, and it changes the whole house');
      if (!p.reason && !(p.house && space !== floors[0])) say('“reason” is missing: what is gained and what is lost, in one or two sentences');
      checkLayout(space.data, unfold(space.layout, p), say);
    });
  }
  return r;
}

/** Outside a browser there is nowhere to paint fabrics and grains: here they are painted on nothing, since only the shape is looked at */
function offScreen<T>(f: () => T): T {
  if (typeof document !== 'undefined') return f();
  const blank = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const answers: Record<string, unknown> = { createImageData: blank, getImageData: (_x: number, _y: number, w: number, h: number) => blank(w, h), measureText: () => ({ width: 0 }) };
  const brush = new Proxy({}, { get: (_, k) => answers[String(k)] ?? (() => ({ addColorStop() {} })), set: () => true });
  const element = () => ({ width: 1, height: 1, style: {}, getContext: () => brush, addEventListener() {}, removeEventListener() {} });
  const world = globalThis as { document?: unknown };
  world.document = { createElement: element, createElementNS: element };
  try {
    return f();
  } finally {
    delete world.document;
  }
}
/** What is wrong in the pieces of a pack for the program to draw them. Their shape is already checked by `server/packs.mjs`. */
export function checkPieces(pieces: CatalogPiece[]): Mistake[] {
  return pieces.flatMap((p) => {
    const file = `piece “${p.id.split('/').at(-1)}”`;
    const m = { ...p, room: '', center: [0, 0], turn: 0 } as unknown as Furniture;
    if (!builderOf(m) || (m.shape && !FURNITURE[m.type] && m.type !== CUSTOM)) return [{ file, what: `there is no type “${p.type}”. There are: ${Object.keys(FURNITURE).join(', ')}${m.shape ? `, and “${CUSTOM}” for what is none of them` : ''}` }];
    const r: Mistake[] = [];
    for (const k of ['color', 'cover', 'frame']) if (p[k] !== undefined && !/^#[0-9a-f]{6}$/i.test(String(p[k]))) r.push({ file, what: `“${k}” has to be a colour, such as "#5d7052"` });
    const kind = finishOf(m);
    const finish = MATERIAL.get(String(p.finish));
    if (p.finish !== undefined && !(kind && finish?.appliesTo.includes(kind) && finish.kind !== FROM_HOUSE)) r.push({ file, what: kind ? `“finish” is “${p.finish}”, which is not a material of the library for it (“appliesTo” with “${kind}”)` : 'this type takes no “finish”' });
    try {
      const { furniture, hanging } = offScreen(() => furnish({ id: '', name: '', furniture: [m] }, () => 0));
      const box = new THREE.Box3().setFromObject(furniture).union(new THREE.Box3().setFromObject(hanging));
      if (![...box.min, ...box.max].every(Number.isFinite)) r.push({ file, what: `it cannot be drawn: a type “${p.type}” needs some other field. Look at another piece of that type` });
    } catch (err) {
      r.push({ file, what: `it cannot be drawn (${(err as Error).message}): a type “${p.type}” needs some other field. Look at another piece of that type` });
    }
    return r;
  });
}
