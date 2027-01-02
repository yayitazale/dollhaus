import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BELOW, equip } from './fixtures';
import { KEPT, leavesIn } from './leaves';
import { mergeMeshes } from './merge';
import { trimmed } from './curves';
import { cellsOf, curvedFaces, inside, fromRect, outlinesOverlap, tilesOf, verticalFaces, axisOf, wallBlocks, type Facet } from './geometry';
import { outOf, pieces, profile, shellOf, skylightsOf, on, parapetOf, reachOf, roofAt, POT, THICKNESS, type Piece } from './roofs';
import { drawRailing, railingColor, railingDesign, terraceOf } from './railings';
import { holes, openSides, sidePieces, toLocal, wellRailings } from './stairs';
import { openRooms, voidRects, wider } from './voids';
import { isSteps, levelEdges, levelOf, stepsOf } from './levels';
import { ledForFixture } from './leds';
import { isLamp, zoneNumber } from './lights';
import { createMaterial, floorOf } from './materials';
import { furnish } from './furniture';
import { actionOf, BARN_DEPTH, designOf, EDGE, SURROUND } from './doors';
import { leafHeights, isGlazed, innerSide, FRAME, panels, HIGHLIGHT } from './windows';
import { curveKey, SKIRTING, SKIRTING_DEPTH, skirtingOf, wallBehind, wallKeys } from './surfaces';
import type { Fixture, Layout, MaterialDef, Style, Opening, Outline, Wall, Point, Rect, Home } from './types';

export interface Leaf {
  group: THREE.Group;
  /** Places the leaf between closed (0) and open (1). On a window, `step` says how far its blind lets each pane open, and `tilted` that it leans instead of turning. */
  set(open: number, step?: number[], tilted?: boolean): void;
  /** On a window, how many degrees each pane turns at most */
  limits?: number[];
  /** When open, it would cover the dollhouse view */
  blocks?: boolean;
  /** What is seen on the other side: only from inside and with the door open */
  behind?: THREE.Group;
}

export interface House {
  root: THREE.Group;
  /** Ceilings and roof: only shown from inside */
  ceilings: THREE.Group;
  /** Sloping roofs, seen from outside */
  roof: THREE.Group;
  fixtures: THREE.Group;
  furniture: THREE.Group;
  hanging: THREE.Group;
  /** Fixed lights of the ceiling */
  points: THREE.Group;
  /** Doors and windows that open and close */
  doors: Map<string, Leaf>;
  /** What glows when each light is on */
  glosses: Map<string, THREE.MeshStandardMaterial[]>;
}

/** Bounce a ceiling gets in full light */
export const CEILING_GLOW = 0.3;
/** Terraces are slightly lower than the home; the garage lane is level with it */
/** Height of the terrace floor */
export const outsideLevel = (v: Home) => (v.underground ? 0 : -0.05);
const RAILING_HEIGHT = 1.1;

/** Groups geometry by material so as to draw each finish in one go. */
/** For zones that are tapped but not seen */
const INVISIBLE = new THREE.MeshBasicMaterial({ visible: false });

const boxOf = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** UVs in metres for a box, with the grain along the longer side of each face */
function grained(g: THREE.BoxGeometry) {
  const { width, height, depth } = g.parameters;
  const long = [width, height, depth];
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)];
    const across = [n.getX(i), n.getY(i), n.getZ(i)].findIndex((k) => Math.abs(k) > 0.5);
    const [a, b] = [0, 1, 2].filter((k) => k !== across).sort((q, r) => long[r] - long[q]);
    uv.set([at[a], at[b]], 2 * i);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

class Batch {
  private byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** `asBoards`: each box is a piece of wood or metal, with its grain along it */
  constructor(private readonly asBoards = false) {}
  add(mat: THREE.Material, geo: THREE.BufferGeometry) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    this.byMaterial.set(mat, [...(this.byMaterial.get(mat) ?? []), g]);
  }
  box(mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const g = boxOf(x0, y0, z0, x1, y1, z1);
    this.add(mat, this.asBoards && (mat as THREE.MeshStandardMaterial).map ? grained(g) : g);
  }
  dump(destination: THREE.Group, shadow = true) {
    for (const [mat, geos] of this.byMaterial) {
      const m = new THREE.Mesh(mergeGeometries(geos), mat);
      m.castShadow = shadow && !mat.transparent;
      m.receiveShadow = true;
      destination.add(m);
    }
  }
}

/** Rectangle from its four corners (counterclockwise seen from the normal) with its UVs in metres. */
function picture(p: [number, number, number][], n: [number, number, number], uv: [number, number][]) {
  const g = new THREE.BufferGeometry();
  const o = [0, 1, 2, 0, 2, 3];
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap((i) => p[i]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.flatMap(() => n), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.flatMap((i) => uv[i]), 2));
  return g;
}

function vertical(axis: 'x' | 'z', pos: number, n: 1 | -1, u0: number, u1: number, y0: number, y1: number) {
  const P = (u: number, y: number): [number, number, number] => (axis === 'x' ? [u, y, pos] : [pos, y, u]);
  // Seen from the normal, u grows to the right in (x,+z) and (z,-x)
  const directLight = (axis === 'x') === (n === 1);
  const [a, b] = directLight ? [u0, u1] : [u1, u0];
  return picture([P(a, y0), P(b, y0), P(b, y1), P(a, y1)], axis === 'x' ? [0, 0, n] : [n, 0, 0], [[a, y0], [b, y0], [b, y1], [a, y1]]);
}

/** The same with a top that slopes, from `ya` at the start to `yb` at the end, clipped where it goes under its foot */
function gableEnd(axis: 'x' | 'z', pos: number, n: 1 | -1, u0: number, u1: number, y0: number, ya: number, yb: number) {
  if (ya < y0 && yb < y0) return null;
  if (ya < y0) [u0, ya] = [u0 + ((u1 - u0) * (y0 - ya)) / (yb - ya), y0];
  if (yb < y0) [u1, yb] = [u0 + ((u1 - u0) * (ya - y0)) / (ya - yb), y0];
  if (u1 - u0 < 1e-4) return null;
  const P = (u: number, y: number): [number, number, number] => (axis === 'x' ? [u, y, pos] : [pos, y, u]);
  const [a, b, ta, tb] = (axis === 'x') === (n === 1) ? [u0, u1, ya, yb] : [u1, u0, yb, ya];
  return picture([P(a, y0), P(b, y0), P(b, tb), P(a, ta)], axis === 'x' ? [0, 0, n] : [n, 0, 0], [[a, y0], [b, y0], [b, tb], [a, ta]]);
}

/** Piece of a curved face, from `y0` up to `ya` at its start and `yb` at its end, shaded as part of the curve */
function facet({ a, b, na, nb, u0, u1 }: Facet, y0: number, ya: number, yb: number) {
  if (ya <= y0 && yb <= y0) return null;
  const p = [[...a, u0, ya], [...b, u1, yb]].map(([x, z, u, y]) => ({ low: [x, y0, z], top: [x, Math.max(y, y0), z], u, y: Math.max(y, y0) }));
  // Counterclockwise seen from the side it faces, and with the texture growing to the right
  const right = (b[0] - a[0]) * na[1] - (b[1] - a[1]) * na[0] > 0;
  const [l, r, nl, nr, s] = right ? [p[0], p[1], na, nb, 1] : [p[1], p[0], nb, na, -1];
  const g = new THREE.BufferGeometry();
  const o = [[l.low, nl, [l.u * s, y0]], [r.low, nr, [r.u * s, y0]], [r.top, nr, [r.u * s, r.y]], [l.low, nl, [l.u * s, y0]], [r.top, nr, [r.u * s, r.y]], [l.top, nl, [l.u * s, l.y]]] as const;
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap((q) => q[0]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.flatMap(([, n]) => [n[0], 0, n[1]]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.flatMap((q) => q[2]), 2));
  return g;
}
/** The same soft darkening as `contact`, along a piece of a curve */
function contactOn({ a, b, na, nb }: Facet, y: number, above: boolean) {
  const at = (p: Point, n: Point, d: number): Point => [p[0] + n[0] * d, p[1] + n[1] * d];
  const strips = [[0, 0.1], [0.1, 0.4]].map(([d, e]) => {
    const g = horizontal([at(a, na, d), at(b, nb, d), at(b, nb, e), at(a, na, e)], y, above).toNonIndexed();
    const p = g.getAttribute('position');
    const [l, dx, dz] = [Math.hypot(b[0] - a[0], b[1] - a[1]), b[0] - a[0], b[1] - a[1]];
    const color: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const far = Math.abs((p.getX(i) - a[0]) * dz - (p.getZ(i) - a[1]) * dx) / l;
      color.push(0, 0, 0, (above ? 1 : 0.6) * (far < 0.01 ? 0.28 : far < 0.2 ? 0.1 : 0));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    return g;
  });
  return mergeGeometries(strips);
}
/** Block with a convex outline, from one height to another. `has`: which of its sides it has, when others go against it. */
export function prism(outline: Outline, y0: number, y1: number, has: (a: Point, b: Point) => boolean = () => true) {
  const turn = outline.reduce((t, [x, z], i) => { const [a, b] = outline[(i + 1) % outline.length]; return t + x * b - a * z; }, 0);
  const p = turn > 0 ? outline : [...outline].reverse();
  const sides = p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length];
    if (!has(a, b)) return [];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return picture([[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]], [(b[1] - a[1]) / l, 0, (a[0] - b[0]) / l], [[0, y0], [l, y0], [l, y1], [0, y1]]);
  });
  return mergeGeometries([horizontal(p, y1, true).toNonIndexed(), horizontal(p, y0, false).toNonIndexed(), ...sides]);
}

/** Pieces of ceiling or roof, each on its slope, raised by `up`. The texture runs down the slope, in metres. */
function sloping(all: Piece[], up: number, above: boolean) {
  const [position, normal, uv]: number[][] = [[], [], []];
  for (const { outline, slope } of all) {
    const l = Math.hypot(slope.dx, 1, slope.dz) * (above ? 1 : -1);
    const n = [-slope.dx / l, 1 / l, -slope.dz / l];
    const alongX = Math.abs(slope.dz) >= Math.abs(slope.dx);
    // Counterclockwise seen from the side it shows
    const turn = outline.reduce((t, [x, z], i) => { const [x2, z2] = outline[(i + 1) % outline.length]; return t + x * z2 - x2 * z; }, 0);
    const p = turn > 0 === above ? [...outline].reverse() : outline;
    for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) {
      position.push(q[0], on(slope, q) + up, q[1]);
      normal.push(...n);
      const down = Math.sign((alongX ? slope.dz : slope.dx) || 1) * Math.abs(l);
      uv.push(alongX ? q[0] : q[1], (alongX ? q[1] : q[0]) * down);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function horizontal(poly: Point[], y: number, above: boolean) {
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, above ? -z : z)));
  return new THREE.ShapeGeometry(s).rotateX(above ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0);
}
/** Soft darkening where a wall meets the floor or the ceiling. */
function contact(c: { axis: 'x' | 'z'; pos: number; normal: 1 | -1; u0: number; u1: number }, y: number, above: boolean) {
  // Two strips so that the gradient fades in a curve, not in a straight line
  const strip = (a: number, b: number) => {
    const [t0, t1] = [c.pos + c.normal * a, c.pos + c.normal * b].sort((p, q) => p - q);
    return horizontal(corners(c.axis === 'x' ? [c.u0, t0, c.u1, t1] : [t0, c.u0, t1, c.u1]), y, above);
  };
  const g = mergeGeometries([strip(0, 0.1), strip(0.1, 0.4)]).toNonIndexed();
  const p = g.getAttribute('position');
  const color: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const t = c.axis === 'x' ? p.getZ(i) : p.getX(i);
    const d = Math.abs(t - c.pos);
    color.push(0, 0, 0, (above ? 1 : 0.6) * (d < 0.01 ? 0.28 : d < 0.2 ? 0.1 : 0));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  return g;
}
/** What is left of a rectangle after taking another away */
function subtract(r: Rect, q: Rect): Rect[] {
  const [x0, z0, x1, z1] = [Math.max(r[0], q[0]), Math.max(r[1], q[1]), Math.min(r[2], q[2]), Math.min(r[3], q[3])];
  if (x0 >= x1 || z0 >= z1) return [r];
  return ([[r[0], r[1], r[2], z0], [r[0], z1, r[2], r[3]], [r[0], z0, x0, z1], [x1, z0, r[2], z1]] as Rect[]).filter((c) => c[2] - c[0] > 0.001 && c[3] - c[1] > 0.001);
}
const corners = ([x0, z0, x1, z1]: number[]): Point[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** A floor or a ceiling, with the gaps stairs go through */
const withGaps = (poly: Point[], gaps: Rect[], y: number, above: boolean) => {
  const own = gaps.filter((g) => tilesOf(poly, []).some((c) => outlinesOverlap(c, fromRect(g), 0.01)));
  if (!own.length) return horizontal(poly, y, above);
  return mergeGeometries(tilesOf(poly, own).map((c) => horizontal(c, y, above)));
};
/** What covers a flat roof nobody walks on */
const GRAVEL: MaterialDef = { type: 'terrazzo', color: '#a9a59b', roughness: 1 };
/** Clay tiles, for a style that does not say which ones */
const TILES: MaterialDef = { type: 'brick', color: '#874e3e', joint: '#603628', piece: [0.24, 0.32], staggered: true, variation: 0.12, roughness: 0.95 };
const without = (r: Rect, gaps: Rect[]) => gaps.reduce((q, g) => q.flatMap((c) => subtract(c, g)), [r]);
/** Stairs know which of their sides are in the air: there go the railings. Steps between two levels, how much they climb. */
function withRailings(q: Fixture, v: Home): Fixture {
  if (isSteps(q)) {
    const { low, high, risers } = stepsOf(v, q);
    return { ...q, rise: high - low, risers };
  }
  if (q.type !== 'stairs' && q.type !== 'stairwell') return q;
  const p = toLocal(q);
  return { ...q, sides: q.type === 'stairs' ? openSides(q, v).map((s) => ({ ...s, a: p(s.a), b: p(s.b) })) : wellRailings(q, v).map(([a, b]) => ({ a: p(a), b: p(b), ya: 0, yb: 0 })) };
}

export function buildHouse(v: Home, style: Style, layout: Layout, cutHeight = v.clearHeight): House {
  const TERRACE_LEVEL = outsideLevel(v);
  const root = new THREE.Group();
  const ceilings = new THREE.Group();
  const roof = new THREE.Group();
  const sloped = !!v.pitchedRoofs?.length;
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (id: string) => {
    if (!style.materials[id]) throw new Error(`Style “${style.id}” does not define the material “${id}”`);
    if (!cache.has(id)) cache.set(id, createMaterial(style.materials[id]));
    return cache.get(id)!;
  };
  // A ceiling gets mostly bounced light, not computed here: it is made up for with some emission
  const ofCeiling = new Map<string, THREE.MeshStandardMaterial>();
  const ceilingMat = (id = 'white') => {
    if (!ofCeiling.has(id)) {
      const t = mat(id).clone();
      t.emissive.copy(t.color);
      t.emissiveMap = t.map;
      t.emissiveIntensity = CEILING_GLOW;
      t.userData = { ceiling: true };
      ofCeiling.set(id, t);
    }
    return ofCeiling.get(id)!;
  };
  const plain = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
  const m = {
    cut: plain('#6b6660', 1),
    exterior: plain('#c9c5bd', 1),
    jamb: plain('#e9e7e1', 0.9),
    door: plain(style.joinery.doors, 0.45),
    window: plain(style.joinery.windows, 0.4),
    metal: new THREE.MeshStandardMaterial({ color: '#a9abad', roughness: 0.35, metalness: 0.7 }),
    glazing: new THREE.MeshStandardMaterial({ color: '#cfe0e6', roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false }),
    matte: new THREE.MeshStandardMaterial({ color: '#dfe7e8', roughness: 0.7, transparent: true, opacity: 0.72, depthWrite: false }),
    panel: plain('#98a0ab', 0.6),
    steel: plain('#26292c', 0.45),
    concrete: plain('#b9b6af', 1),
    contact: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  };

  // --- Walls ---
  const walls = new Batch();
  const above = new Batch();
  // Each face says which room it is seen from, so that it only gets the light of that room. Underground there is no daylight to tell apart.
  const marked = !v.underground;
  const zone = zoneNumber(v);
  const ownLight = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  const face = (material: THREE.MeshStandardMaterial, finish: string, g: THREE.BufferGeometry) => {
    if (!marked) return walls.add(material, g);
    if (!ownLight.has(material)) {
      const own = material.clone();
      own.userData = { ...own.userData, ownLight: true };
      ownLight.set(material, own);
    }
    const number = finish === 'facade' ? -1 : zone(finish);
    g.setAttribute('room', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(number), 1));
    walls.add(ownLight.get(material)!, g);
  };
  const ceilingOf = new Map(v.rooms.map((e) => [e.id, e.ceiling]));
  const skirtings = new Map<string, THREE.MeshStandardMaterial>();
  const skirtingMat = (room: string) => {
    if (!skirtings.has(room)) skirtings.set(room, createMaterial(skirtingOf(style, room)));
    return skirtings.get(room)!;
  };
  const faces = verticalFaces(v);
  const keyOf = wallKeys(faces);
  /** Rooms with no floor: their walls go on down to the ceiling of the floor below */
  const open = new Set(openRooms(v).map((z) => z.id));
  /** And those of a room at another height start at its floor */
  const footOf = (room: string, y0: number) => (y0 !== 0 ? y0 : open.has(room) ? -v.below!.walls : levelOf(v, room));
  /** Where this floor has no ceiling, because the floor above is open to it */
  const openAbove = (v.openAbove ?? []).map((o) => o.rect);
  /** The stretches of a face with a ceiling over them */
  const ceiled = (c: { axis: 'x' | 'z'; pos: number; normal: 1 | -1; u0: number; u1: number }): [number, number][] => {
    const k = c.axis === 'x' ? 0 : 1;
    const at = c.pos + c.normal * 0.02;
    return openAbove.filter((r) => at > r[1 - k] && at < r[3 - k]).reduce<[number, number][]>((all, r) => all.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, r[k])], [Math.max(a, r[k + 2]), b]]).filter(([a, b]) => b - a > 0.001), [[c.u0, c.u1]]);
  };
  for (const c of faces) {
    const y1 = Math.min(c.y1, cutHeight);
    if (y1 <= c.y0) continue;
    const styleX = style.rooms[c.finish];
    const material = styleX?.wall ? mat(styleX.walls?.[keyOf(c)] ?? styleX.wall) : c.finish === 'facade' ? mat(style.facade) : c.finish === 'jamb' ? m.jamb : m.exterior;
    const y0 = c.finish === 'facade' && c.y0 === 0 ? TERRACE_LEVEL : footOf(c.finish, c.y0);
    if (y1 <= y0) continue;
    const up = levelOf(v, c.finish);
    if (!sloped) face(material, c.finish, vertical(c.axis, c.pos, c.normal, c.u0, c.u1, y0, y1));
    else for (const [a, b, ya, yb] of profile(v, c.axis, c.pos, c.u0, c.u1, y1)) {
      const g = gableEnd(c.axis, c.pos, c.normal, a, b, y0, ya, yb);
      if (g) face(material, c.finish, g);
    }
    const ceiling = ceilingOf.get(c.finish);
    if (ceiling && c.y0 === 0 && !open.has(c.finish)) walls.add(m.contact, contact(c, up + 0.003, true));
    if (ceiling && c.y1 === v.clearHeight) for (const [from, to] of ceiled(c)) {
      if (!sloped) above.add(m.contact, contact({ ...c, u0: from, u1: to }, ceiling - 0.003, false));
      else for (const [u0, u1, ya, yb] of profile(v, c.axis, c.pos, from, to, ceiling)) if (Math.min(ya, yb) > ceiling - 0.001) above.add(m.contact, contact({ ...c, u0, u1 }, ceiling - 0.003, false));
    }
    if (styleX?.skirting && c.y0 === 0 && !open.has(c.finish)) {
      const [p0, p1] = [c.pos, c.pos + c.normal * SKIRTING_DEPTH].sort((a, b) => a - b);
      // Under a low window it does not go over its sill
      const h = Math.min(up + (styleX.skirtingHeight ?? SKIRTING), c.y1);
      face(skirtingMat(c.finish), c.finish, grained(c.axis === 'x' ? boxOf(c.u0, up, p0, c.u1, h, p1) : boxOf(p0, up, c.u0, p1, h, c.u1)));
    }
  }
  for (const c of curvedFaces(v)) {
    const y1 = Math.min(c.y1, cutHeight);
    const styleX = style.rooms[c.finish];
    const material = styleX?.wall ? mat(styleX.walls?.[curveKey(c)] ?? styleX.wall) : c.finish === 'facade' ? mat(style.facade) : m.exterior;
    // A little inside the wall: on its very face, where the roof ends, there would be none
    const under = (p: Point, n: Point) => (sloped ? roofAt(v, [p[0] - n[0] * 1e-4, p[1] - n[1] * 1e-4]) : Infinity);
    const [ra, rb] = [under(c.a, c.na), under(c.b, c.nb)];
    const g = facet(c, c.finish === 'facade' ? TERRACE_LEVEL : footOf(c.finish, c.y0), Math.min(y1, ra), Math.min(y1, rb));
    if (g) face(material, c.finish, g);
    const ceiling = ceilingOf.get(c.finish);
    const up = levelOf(v, c.finish);
    if (ceiling) {
      if (!open.has(c.finish)) walls.add(m.contact, contactOn(c, up + 0.003, true));
      if (Math.min(ra, rb) > ceiling - 0.001) above.add(m.contact, contactOn(c, ceiling - 0.003, false));
    }
    if (styleX?.skirting && !open.has(c.finish)) {
      const out = (p: Point, n: Point): Point => [p[0] + n[0] * SKIRTING_DEPTH, p[1] + n[1] * SKIRTING_DEPTH];
      const h = up + (styleX.skirtingHeight ?? SKIRTING);
      face(skirtingMat(c.finish), c.finish, facet({ ...c, a: out(c.a, c.na), b: out(c.b, c.nb) }, up, h, h)!);
      face(skirtingMat(c.finish), c.finish, horizontal([c.a, c.b, out(c.b, c.nb), out(c.a, c.na)], h, true).toNonIndexed());
    }
  }
  for (const wall of v.walls)
    for (const t of wallBlocks(wall, v.clearHeight)) {
      if (t.y0 >= cutHeight) continue;
      const summit = Math.min(t.y1, cutHeight);
      const [lid, seen] = summit === cutHeight ? [m.cut, 'facade'] : [m.jamb, 'jamb'];
      if (sloped) {
        const top = pieces(v, t.outline, summit).filter((p) => p.outline.some((q) => on(p.slope, q) > t.y0));
        if (top.length) face(lid, seen, sloping(top, 0, true));
      } else face(lid, seen, horizontal(t.outline, summit, true).toNonIndexed());
      if (t.y0 > 0) walls.add(m.jamb, horizontal(t.outline, t.y0, false));
    }

  // --- Joinery ---
  const wood = new Batch(true);
  /** What a door or a window is made of, if it is not like the others */
  const ownFinish = (id: string) => (style.openings?.[id] ? mat(style.openings[id]) : undefined);
  const doors: House['doors'] = new Map();
  const landings: Rect[] = [];
  for (const wall of v.walls) for (const h of wall.openings ?? []) joinery(wood, wall, h);

  function joinery(l: Batch, wall: Wall, h: Opening) {
    const axis = axisOf(wall);
    const [x0, z0, x1, z1] = wall.rect;
    const [t0, t1] = axis === 'x' ? [z0, z1] : [x0, x1];
    const own = ownFinish(h.id);
    const door = own ?? m.door;
    // Box in opening coordinates: u along the wall, t across its thickness
    let batch = l;
    const box = (material: THREE.Material, ua: number, ub: number, ya: number, yb: number, ta: number, tb: number) => {
      const top = Math.min(yb, cutHeight);
      if (top <= ya) return;
      const [a, b] = [ta, tb].sort((p, q) => p - q);
      if (axis === 'x') batch.box(material, ua, ya, a, ub, top, b);
      else batch.box(material, a, ya, ua, b, top, ub);
    };

    if (isGlazed(h)) {
      const ofLeaf = own ?? (h.color ? plain(h.color, 0.4) : m.window);
      const asTrim = h.architrave ? plain(h.architrave, 0.5) : ofLeaf;
      const s = innerSide(v, wall, h);
      const face = s === 1 ? t1 : t0;
      const T = (d: number) => face - s * d;
      const { headboard: cab, base, limit } = leafHeights(h);
      if (cab < h.lintel) box(ofLeaf, h.from, h.to, cab, h.lintel, T(-0.015), T(0.2));
      const frame = (a: number, b: number, ya: number, yb: number, g: number, d0: number, d1: number) => {
        box(ofLeaf, a, a + g, ya, yb, T(d0), T(d1));
        box(ofLeaf, b - g, b, ya, yb, T(d0), T(d1));
        box(ofLeaf, a + g, b - g, ya, ya + g, T(d0), T(d1));
        box(ofLeaf, a + g, b - g, yb - g, yb, T(d0), T(d1));
      };
      // Inner architrave
      const tj = 0.05;
      box(asTrim, h.from - tj, h.from, Math.max(0, h.sill - tj), h.lintel, T(-0.012), T(0));
      box(asTrim, h.to, h.to + tj, Math.max(0, h.sill - tj), h.lintel, T(-0.012), T(0));
      if (h.sill > 0) {
        box(asTrim, h.from, h.to, h.sill - tj, h.sill, T(-0.012), T(0));
        box(m.concrete, h.from - 0.03, h.to + 0.03, h.sill - 0.03, h.sill + 0.005, T(0.08), T(t1 - t0 + 0.04));
      }
      // Frame, fixed panes and leaves go together, to open them by tapping any part
      const group = new THREE.Group();
      group.name = h.id;
      root.add(group);
      const vine = h.translucent ? m.matte : m.glazing;
      const stillOne = (batch = new Batch(true));
      frame(h.from, h.to, h.sill, cab, FRAME, 0, 0.08);
      if (h.fixedBottom) {
        const height = base - 0.06;
        box(ofLeaf, h.from + FRAME, h.to - FRAME, height, base, T(0), T(0.08));
        box(vine, h.from + FRAME, h.to - FRAME, h.sill + FRAME, height, T(0.045), T(0.05));
      }
      const list = panels(h);
      const limits = list.map((p) => (p.way ? 90 : 0));
      // What slides goes on the inner track, and the rest on the outer one
      const tracks = list.some((p) => p.slides);
      const pane = (a: number, b: number, ya: number, yb: number, g: number, d0: number, d1: number) => {
        frame(a, b, ya, yb, g, d0, d1);
        const middle = (d0 + d1) / 2;
        box(vine, a + g, b - g, ya + g, yb - g, T(middle), T(middle + 0.005));
        const [across, up] = h.bars ?? [1, 1];
        const [w, tall, e] = [b - a - 2 * g, yb - ya - 2 * g, 0.011];
        for (let k = 1; k < across; k++) box(ofLeaf, a + g + (w * k) / across - e, a + g + (w * k) / across + e, ya + g, yb - g, T(middle - 0.012), T(middle + 0.017));
        for (let k = 1; k < up; k++) box(ofLeaf, a + g, b - g, ya + g + (tall * k) / up - e, ya + g + (tall * k) / up + e, T(middle - 0.012), T(middle + 0.017));
      };
      const swivel = list.map((p, i) => {
        const leaf = p.way ? new Batch(true) : stillOne;
        batch = leaf;
        const middle = (base + limit) / 2;
        if (p.way === 'sash') {
          batch = stillOne;
          pane(p.u0, p.u1, middle - 0.025, limit, 0.05, 0.036, 0.076);
          batch = leaf;
          pane(p.u0, p.u1, base, middle + 0.025, 0.05, -HIGHLIGHT, 0.03);
        } else if (p.slides) pane(p.u0, p.u1, base, limit, 0.06, -HIGHLIGHT, 0.03);
        else if (tracks) pane(p.u0, p.u1, base, limit, 0.06, 0.036, 0.076);
        else pane(p.u0, p.u1, base, limit, p.way ? 0.07 : h.slim ? 0.02 : 0.07, h.slim && !p.way ? 0.01 : -HIGHLIGHT, 0.06);
        if (!p.way) return null;
        const inner = T(-HIGHLIGHT);
        /** The leaf as a group with its origin where it turns */
        const turning = (u: number, y: number, t: number) => {
          const [px, pz] = axis === 'x' ? [u, t] : [t, u];
          const body = new THREE.Group();
          leaf.dump(body);
          body.position.set(-px, -y, -pz);
          const g = new THREE.Group();
          g.position.set(px, y, pz);
          g.add(body);
          group.add(g);
          return g;
        };
        /** Leans over its horizontal edge: its top inwards or, hanging, its bottom outwards */
        const lean = (g: THREE.Group, degrees: number) => {
          const angle = THREE.MathUtils.degToRad(degrees) * s;
          if (axis === 'x') g.rotation.x = angle;
          else g.rotation.z = -angle;
        };
        if (p.way !== 'turn') {
          // A pull on the edge that goes first, or a small handle in the middle of the rail
          const [c, y] = [(p.u0 + p.u1) / 2, base + (limit - base) * 0.42];
          if (p.slides) {
            const u = p.slides > 0 ? p.u0 + 0.03 : p.u1 - 0.03;
            box(m.metal, u - 0.009, u + 0.009, (h.type === 'balcony-door' ? 1.05 : y) - 0.1, (h.type === 'balcony-door' ? 1.05 : y) + 0.1, inner, T(-HIGHLIGHT - 0.012));
          } else {
            const at = p.way === 'bottom' ? limit - 0.035 : base + 0.03;
            box(m.metal, c - 0.05, c + 0.05, at - 0.01, at + 0.01, inner, T(-HIGHLIGHT - 0.02));
          }
          if (p.way === 'top') {
            const g = turning(c, limit, T(0.06));
            return (k: number) => lean(g, 40 * k);
          }
          if (p.way === 'bottom') {
            const g = turning(c, base, inner);
            return (k: number) => lean(g, 20 * k);
          }
          const g = turning(c, base, inner);
          if (p.way === 'sash') return (k: number) => void (g.position.y = base + (middle - base - 0.06) * k);
          const beside = list[i + p.slides];
          const travel = p.slides * Math.min(p.u1 - p.u0, beside ? beside.u1 - beside.u0 : 0);
          return (k: number) => void (g.position[axis] = c + travel * k);
        }
        // Of two leaves that meet, only one has a handle, unless `doorHandle` says otherwise
        const partner = p.hinge === 'from' ? (list[i + 1]?.hinge === 'to' ? i + 1 : -1) : list[i - 1]?.hinge === 'from' ? i - 1 : -1;
        if (partner < 0 || h.doorHandle === 'all' || (h.doorHandle === undefined ? i > partner : h.doorHandle === i)) {
          const u = p.hinge === 'from' ? p.u1 - 0.035 : p.u0 + 0.035;
          const y = h.type === 'balcony-door' ? 1.05 : base + (limit - base) * 0.42;
          // Between two rooms it is handled from both faces
          for (const [d, f] of h.opens ? [[-HIGHLIGHT, -1], [0.06, 1]] : [[-HIGHLIGHT, -1]]) {
            box(ofLeaf, u - 0.014, u + 0.014, y - 0.035, y + 0.035, T(d), T(d + f * 0.01));
            box(ofLeaf, u - 0.01, u + 0.01, y - 0.12, y + 0.012, T(d + f * 0.02), T(d + f * 0.035));
            box(ofLeaf, u - 0.008, u + 0.008, y - 0.008, y + 0.008, T(d + f * 0.01), T(d + f * 0.02));
          }
        }
        // Turns on its inner edge, into the house
        const [u, du] = p.hinge === 'from' ? [p.u0, 1] : [p.u1, -1];
        const g = turning(u, base, inner);
        const direction = axis === 'x' ? -s * du : s * du;
        return (k: number, tilted?: boolean) => {
          const tilt = !!tilted && p.tilts;
          g.rotation.set(0, tilted ? 0 : direction * THREE.MathUtils.degToRad(limits[i]) * k, 0);
          if (tilt) lean(g, 9 * k);
        };
      });
      stillOne.dump(group);
      doors.set(h.id, {
        group, limits,
        set(k, step, tilted) {
          swivel.forEach((move, i) => move?.(k * (step?.[i] ?? 1), tilted));
        },
      });
      return;
    }

    if (h.type === 'gate') {
      // Up-and-over metal gate: on opening, its top edge runs inwards and the bottom one rises outwards
      for (const [a, b, ya, yb] of [[h.from, h.from + 0.08, 0, h.lintel], [h.to - 0.08, h.to, 0, h.lintel], [h.from, h.to, h.lintel - 0.08, h.lintel]] as const) box(door, a, b, ya, yb, t0 - 0.02, t1 + 0.002);
      const [w, height, thick] = [h.to - h.from - 0.18, h.lintel - 0.1, 0.04];
      const leaf = new Batch(true);
      leaf.box(door, 0, -height, 0, w, 0, thick);
      // Ribs outside and frame inside
      for (let u = 0.06; u < w - 0.05; u += 0.12) leaf.box(door, u, -height + 0.03, thick, u + 0.05, -0.03, thick + 0.012);
      for (const y of [-0.06, -height / 2, -height]) leaf.box(m.metal, 0, y, -0.03, w, y + 0.06, 0);
      for (const u of [0, w / 3, (2 * w) / 3, w - 0.05]) leaf.box(m.metal, u, -height, -0.03, u + 0.05, 0, 0);
      const g = new THREE.Group();
      g.name = h.id;
      leaf.dump(g);
      root.add(g);
      doors.set(h.id, {
        group: g, blocks: true,
        set(k) {
          g.position.set(h.from + 0.09, h.lintel - 0.09, t0 - 0.05 - 1.25 * k);
          g.rotation.x = (-Math.PI / 2) * k;
        },
      });
      return;
    }

    // Doors: frame, architraves and open leaf
    const surround = SURROUND;
    const tj = 0.07;
    for (const [a, b, ya, yb] of [
      [h.from, h.from + surround, 0, h.lintel],
      [h.to - surround, h.to, 0, h.lintel],
      [h.from + surround, h.to - surround, h.lintel - surround, h.lintel],
    ] as const)
      box(door, a, b, ya, yb, t0 - 0.002, t1 + 0.002);
    for (const [ta, tb] of [[t0 - 0.012, t0], [t1, t1 + 0.012]]) {
      box(door, h.from - tj, h.from, 0, h.lintel + tj, ta, tb);
      box(door, h.to, h.to + tj, 0, h.lintel + tj, ta, tb);
      box(door, h.from, h.to, h.lintel, h.lintel + tj, ta, tb);
    }
    const action = h.type === 'entrance' ? 'swing' : actionOf(h);
    const g = new THREE.Group();
    g.name = h.id;
    if (action === 'none') {
      root.add(g);
      doors.set(h.id, { group: g, set: () => {} });
      return;
    }
    const w = h.to - h.from - 2 * surround;
    const whole = action === 'barn' ? h.lintel + 0.03 : h.lintel - surround - 0.005;
    const height = Math.min(whole, cutHeight);
    const e = 0.04;
    /** A leaf `w` wide, from its hinge (x = 0) and `e` thick */
    const drawLeaf = (leaf: Batch, w: number) => {
      const part = (material: THREE.Material, x0: number, y0: number, x1: number, y1: number, inset = 0) => {
        if (Math.min(y1, height) > y0 && x1 > x0) leaf.box(material, x0, y0, inset, x1, Math.min(y1, height), e - inset);
      };
      const design = designOf(h);
      /** Upright at each side, and a rail at the bottom and at the top */
      const outline = (material: THREE.Material, side: number, low: number, top: number) => {
        part(material, 0, 0.005, side, whole);
        part(material, w - side, 0.005, w, whole);
        part(material, side, 0.005, w - side, low);
        part(material, side, top, w - side, whole);
      };
      /** Bars that split the glass in so many across and up */
      const grid = (material: THREE.Material, x0: number, y0: number, x1: number, y1: number, across: number, up: number, thick: number) => {
        for (let i = 1; i < across; i++) part(material, x0 + ((x1 - x0) * i) / across - thick / 2, y0, x0 + ((x1 - x0) * i) / across + thick / 2, y1, 0.006);
        for (let i = 1; i < up; i++) part(material, x0, y0 + ((y1 - y0) * i) / up - thick / 2, x1, y0 + ((y1 - y0) * i) / up + thick / 2, 0.006);
      };
      const narrow = w < 0.55;
      const side = narrow ? 0.08 : 0.12;
      if (design === 'glazed') {
        const [plinth, top] = [0.35, h.lintel - 0.17];
        outline(door, side, plinth, top);
        const n = h.panes ?? 1;
        for (let i = 1; i < n; i++) {
          const y = plinth + ((top - plinth) * i) / n;
          part(door, side, y - side / 2, w - side, y + side / 2);
        }
        part(m.matte, side, plinth, w - side, top, e / 2 - 0.004);
      } else if (design === 'half-glazed') {
        const [middle, top] = [1, whole - side];
        outline(door, side, 0.2, top);
        part(door, side, middle - side, w - side, middle);
        part(door, side, 0.2, w - side, middle - side, 0.01);
        part(door, side + 0.05, 0.25, w - side - 0.05, middle - side - 0.05, 0.004);
        part(m.matte, side, middle, w - side, top, e / 2 - 0.004);
      } else if (design === 'panes') {
        const top = whole - side;
        outline(door, side, 0.22, top);
        grid(door, side, 0.22, w - side, top, narrow ? 1 : 2, 5, 0.025);
        part(m.glazing, side, 0.22, w - side, top, e / 2 - 0.004);
      } else if (design === 'steel') {
        const top = whole - 0.035;
        const steel = own ?? m.steel;
        outline(steel, 0.035, 0.3, top);
        grid(steel, 0.035, 0.3, w - 0.035, top, narrow ? 1 : 2, 4, 0.022);
        part(m.glazing, 0.035, 0.3, w - 0.035, top, e / 2 - 0.004);
      } else if (design === 'glass') {
        part(m.glazing, 0, 0.005, w, whole, e / 2 - 0.005);
        // Its hinges, or what holds it, and a strip that shows its edge
        for (const y of [0.2, whole - 0.28]) part(m.metal, 0, y, 0.06, y + 0.08, 0.004);
        for (const x of [0, w - 0.004]) part(m.matte, x, 0.005, x + 0.004, whole, e / 2 - 0.005);
      } else if (design === 'panels') {
        const top = whole - side;
        outline(door, side, 0.2, top);
        part(door, side, 0.9, w - side, 1.04);
        if (!narrow) part(door, w / 2 - 0.045, 0.2, w / 2 + 0.045, top);
        for (const [x0, x1] of narrow ? [[side, w - side]] : [[side, w / 2 - 0.045], [w / 2 + 0.045, w - side]])
          for (const [y0, y1] of [[0.2, 0.9], [1.04, top]]) {
            part(door, x0, y0, x1, y1, 0.013);
            part(door, x0 + 0.035, y0 + 0.035, x1 - 0.035, y1 - 0.035, 0.005);
          }
      } else if (design === 'louvred') {
        const top = whole - 0.1;
        outline(door, 0.07, 0.16, top);
        part(door, 0.07, 0.94, w - 0.07, 1.1);
        for (let y = 0.17; y < Math.min(top, height) - 0.03; y += 0.045) {
          if (y > 0.92 && y < 1.08) continue;
          leaf.add(door, grained(new THREE.BoxGeometry(w - 0.14, 0.008, 0.045)).rotateX(0.75).translate(w / 2, y + 0.022, e / 2));
        }
      } else if (design === 'grooved') {
        const n = Math.max(2, Math.round(w / 0.13));
        part(door, 0.002, 0.005, w - 0.002, whole, 0.006);
        for (let i = 0; i < n; i++) part(door, (w * i) / n + (i ? 0.004 : 0), 0.005, (w * (i + 1)) / n - (i < n - 1 ? 0.004 : 0), whole);
      } else part(door, 0, 0.005, w, whole);
    };
    /** Lever on both faces, near the free edge */
    const handle = (leaf: Batch, w: number) => {
      for (const z of [-0.05, e + 0.035]) leaf.box(m.metal, w - 0.18, 1.02, z, w - 0.05, 1.04, z + 0.015);
      leaf.box(m.metal, w - 0.065, 1.02, -0.05, w - 0.05, 1.04, e + 0.05);
    };
    /** Hangs a leaf from its hinge, open to `angle` degrees, and gives how to turn it between closed (0) and open (1) */
    const hang = (g: THREE.Group, facingA: boolean, angle: number) => {
      const opens = h.opens ?? 1;
      const u = facingA ? h.from + surround : h.to - surround;
      const t = opens === 1 ? t1 : t0;
      const s = facingA ? 1 : -1;
      const ang = THREE.MathUtils.degToRad(angle);
      const [du, dt] = [s * Math.cos(ang), opens * Math.sin(ang)];
      const [dx, dz] = axis === 'x' ? [du, dt] : [dt, du];
      g.position.set(axis === 'x' ? u : t, 0, axis === 'x' ? t : u);
      const open = Math.atan2(-dz, dx);
      const straight = axis === 'x' ? Math.atan2(0, s) : Math.atan2(-s, 0);
      const closed = open + Math.atan2(Math.sin(straight - open), Math.cos(straight - open));
      // The thickness of the leaf (local z) goes into the wall when it is closed
      const into = axis === 'x' ? Math.cos(closed) * -opens : Math.sin(closed) * -opens;
      g.userData.back = into < 0;
      return { closed, open };
    };
    if (action === 'double' || action === 'folding') {
      const half = w / 2;
      const moves: ((k: number) => void)[] = [];
      if (action === 'double') {
        for (const facingA of [true, false]) {
          const [side, leaf, body] = [new THREE.Group(), new Batch(true), new THREE.Group()];
          drawLeaf(leaf, half - 0.002);
          if (!facingA || h.hinge === 'to') handle(leaf, half);
          leaf.dump(body);
          side.add(body);
          const { closed, open } = hang(side, facingA, 86);
          if (side.userData.back) body.position.z = -e;
          moves.push((k) => (side.rotation.y = THREE.MathUtils.lerp(closed, open, k)));
          g.add(side);
        }
      } else {
        // Two halves: the second one folds back against the first, and its end follows the wall
        const [first, second] = [new THREE.Group(), new THREE.Group()];
        const bodies = [first, second].map((where) => {
          const [leaf, body] = [new Batch(true), new THREE.Group()];
          drawLeaf(leaf, half - 0.002);
          if (where === second) leaf.box(m.metal, half - 0.05, 0.98, -0.012, half - 0.035, 1.12, e + 0.012);
          leaf.dump(body);
          where.add(body);
          return body;
        });
        const { closed, open } = hang(first, h.hinge !== 'to', 80);
        if (first.userData.back) for (const b of bodies) b.position.z = -e;
        second.position.x = half;
        first.add(second);
        moves.push((k) => {
          first.rotation.y = THREE.MathUtils.lerp(closed, open, k);
          second.rotation.y = -2 * (open - closed) * k;
        });
        g.add(first);
      }
      root.add(g);
      doors.set(h.id, { group: g, set: (k) => moves.forEach((move) => move(k)) });
      return;
    }
    const leaf = new Batch(true);
    if (action === 'barn') {
      // It hangs from a rail over the opening, on the side it opens to
      const wide = h.to - h.from + 0.06;
      drawLeaf(leaf, wide);
      const [atEnd, opens] = [h.hinge === 'to', h.opens ?? 1];
      // Seen from some sides, its local x runs against that of the wall
      const mirrored = (axis === 'x') !== (opens === 1);
      const pull = atEnd !== mirrored ? 0.07 : wide - 0.07;
      leaf.box(m.steel, pull - 0.012, 0.95, e, pull + 0.012, 1.2, e + 0.02);
      const face = opens === 1 ? t1 : t0;
      const off = BARN_DEPTH - e - 0.02;
      const y = h.lintel + 0.1;
      const [r0, r1] = atEnd ? [h.from - 0.03, h.to + wide] : [h.from - wide, h.to + 0.03];
      box(m.steel, r0, r1, y, y + 0.035, face + opens * (off + 0.01), face + opens * (off + 0.022));
      for (const x of [0.12, wide - 0.12]) if (y < cutHeight) leaf.box(m.steel, x - 0.018, whole - 0.1, e, x + 0.018, Math.min(y + 0.05, cutHeight), e + 0.008);
      leaf.dump(g);
      root.add(g);
      const [closed, open] = [h.from - 0.03, h.from - 0.03 + (atEnd ? wide : -wide)];
      // The front of the leaf looks away from the wall
      const at = (u: number) => {
        const start = mirrored ? u + wide : u;
        if (axis === 'x') g.position.set(start, 0, face + opens * off);
        else g.position.set(face + opens * off, 0, start);
      };
      g.rotation.y = axis === 'x' ? (opens === 1 ? 0 : Math.PI) : opens === 1 ? Math.PI / 2 : -Math.PI / 2;
      doors.set(h.id, { group: g, set: (k) => at(THREE.MathUtils.lerp(closed, open, k)) });
      return;
    }
    drawLeaf(leaf, w);
    if (action === 'pocket') {
      // It hides in the wall, along the middle of its thickness. The edge shows, with the round recessed pull
      const atEnd = h.hinge === 'to';
      for (const z of [0, e]) leaf.add(m.metal, new THREE.CylinderGeometry(0.022, 0.022, 0.004, 24).rotateX(Math.PI / 2).translate(atEnd ? 0.032 : w - 0.032, 1.02, z));
      leaf.dump(g);
      const [closed, open] = [h.from + surround, atEnd ? h.to - surround - EDGE : h.from + surround + EDGE - w];
      const middle = (t0 + t1) / 2;
      g.name = h.id;
      if (axis === 'z') g.rotation.y = -Math.PI / 2;
      root.add(g);
      // The edge is narrow for a finger: tapping the frame on that side works too
      const zone = new THREE.Group();
      zone.name = h.id;
      const [za, zb] = atEnd ? [h.to - 0.16, h.to + tj] : [h.from - tj, h.from + 0.16];
      const tap = new Batch(true);
      if (axis === 'x') tap.box(INVISIBLE, za, 0, t0 - 0.03, zb, Math.min(h.lintel, cutHeight), t1 + 0.03);
      else tap.box(INVISIBLE, t0 - 0.03, 0, za, t1 + 0.03, Math.min(h.lintel, cutHeight), zb);
      tap.dump(zone, false);
      root.add(zone);
      doors.set(h.id, {
        group: g,
        set(k) {
          const u = THREE.MathUtils.lerp(closed, open, k);
          if (axis === 'x') g.position.set(u, 0, middle - e / 2);
          else g.position.set(middle + e / 2, 0, u);
        },
      });
      return;
    }
    handle(leaf, w);
    leaf.dump(g);
    // Local x axis = leaf. Closed, it points to the other end of the opening; open, it turns towards `opens`.
    const opens = h.opens ?? 1;
    const facingA = h.hinge !== 'to';
    const u = facingA ? h.from + surround : h.to - surround;
    const t = opens === 1 ? t1 : t0;
    const closed = new THREE.Vector2(facingA ? 1 : -1, 0);
    const ang = THREE.MathUtils.degToRad(h.type === 'entrance' ? 0 : 86);
    const du = closed.x * Math.cos(ang);
    const dt = opens * Math.sin(ang);
    const [dx, dz] = axis === 'x' ? [du, dt] : [dt, du];
    g.position.set(axis === 'x' ? u : t, 0, axis === 'x' ? t : u);
    g.rotation.y = Math.atan2(-dz, dx);
    // The thickness of the leaf (local z) must stay on the opening's side
    const zx = Math.sin(g.rotation.y);
    const zz = Math.cos(g.rotation.y);
    const [ox, oz] = h.type === 'entrance' ? (axis === 'x' ? [0, -opens] : [-opens, 0]) : axis === 'x' ? [closed.x, 0] : [0, closed.x];
    if (zx * ox + zz * oz < 0) g.children.forEach((c) => (c.position.z = -e));
    root.add(g);
    if (h.type === 'entrance') {
      g.name = h.id;
      const closed = g.rotation.y;
      const turn = THREE.MathUtils.degToRad(86) * (axis === 'x' ? -opens : opens) * (facingA ? 1 : -1);
      const { rect, group: behind } = landing(wall, h, opens);
      landings.push([rect[0] - 0.01, rect[1] - 0.01, rect[2] + 0.01, rect[3] + 0.01]);
      root.add(behind);
      doors.set(h.id, { group: g, behind, set: (k) => (g.rotation.y = closed + turn * k) });
    }
    if (h.type === 'door') {
      g.name = h.id;
      const open = g.rotation.y;
      // When closing it turns the short way until it lies along the wall
      const straight = axis === 'x' ? Math.atan2(0, closed.x) : Math.atan2(-closed.x, 0);
      const turnedOne = open + Math.atan2(Math.sin(straight - open), Math.cos(straight - open));
      doors.set(h.id, { group: g, set: (k) => (g.rotation.y = THREE.MathUtils.lerp(turnedOne, open, k)) });
    }
  }

  /** The sloping roofs from outside, with their windows */
  function pitchedRoofs() {
    if (!sloped && !v.chimneys?.length) return;
    const batch = new Batch();
    const outdoors = (q: THREE.Material) => Object.assign(q, { userData: { outdoors: true } });
    const [tiles, gravel, edge, wall] = [createMaterial(style.materials[style.roof ?? ''] ?? TILES).clone(), createMaterial(GRAVEL).clone(), plain('#e4dfd5', 0.9), mat(style.facade).clone()].map(outdoors);
    for (const r of v.pitchedRoofs ?? []) {
      const shell = shellOf(v, r);
      batch.add(r.shape === 'flat' ? gravel : tiles, sloping(shell, THICKNESS, true));
      batch.add(edge, sloping(shell, 0.012, false));
      const [x0, z0, x1, z1] = reachOf(r);
      const up = parapetOf(r);
      if (up) {
        const [foot, top, g] = [r.eaves + 0.012, r.eaves + THICKNESS + up, 0.2];
        for (const [a, b, c, d] of [[x0, z0, x1, z0 + g], [x0, z1 - g, x1, z1], [x0, z0 + g, x0 + g, z1 - g], [x1 - g, z0 + g, x1, z1 - g]]) {
          batch.box(wall, a, foot, b, c, top, d);
          batch.box(edge, a - 0.02, top, b - 0.02, c + 0.02, top + 0.04, d + 0.02);
        }
      }
      // The edge all around, where it ends in the air. A parapet already covers it.
      else for (const [axis, pos, n] of [['x', z0, -1], ['x', z1, 1], ['z', x0, -1], ['z', x1, 1]] as const)
        for (const { outline, slope } of shell) outline.forEach((a, i) => {
          const b = outline[(i + 1) % outline.length];
          const [k, u] = axis === 'x' ? [1, 0] : [0, 1];
          if (Math.abs(a[k] - pos) > 1e-4 || Math.abs(b[k] - pos) > 1e-4 || Math.abs(a[u] - b[u]) < 1e-4) return;
          const [p, q] = a[u] < b[u] ? [a, b] : [b, a];
          const P = (c: Point, up: number): [number, number, number] => [c[0], on(slope, c) + up, c[1]];
          const [f, g] = (axis === 'x') === (n === 1) ? [p, q] : [q, p];
          batch.add(edge, picture([P(f, 0.012), P(g, 0.012), P(g, THICKNESS), P(f, THICKNESS)], axis === 'x' ? [0, 0, n] : [n, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]));
        });
      // Over a flat ceiling, the wall goes on up to the slope
      const [a, b, c, d] = r.rect;
      for (const [axis, pos, n, u0, u1] of [['x', b, -1, a, c], ['x', d, 1, a, c], ['z', a, -1, b, d], ['z', c, 1, b, d]] as const)
        for (const [s, e, ya, yb] of profile(v, axis, pos, u0, u1, Infinity, r)) for (const side of [n, -n as 1 | -1]) {
          const g = gableEnd(axis, pos, side, s, e, v.clearHeight, ya + 0.012, yb + 0.012);
          if (g) batch.add(mat(style.facade), g);
        }
    }
    for (const s of skylights) skylight(batch, s);
    const [clay, soot] = [plain('#a8654a', 0.85), plain('#1f1d1c', 1)].map(outdoors);
    for (const { rect: [x0, z0, x1, z1], top, color, pots = 1 } of v.chimneys ?? []) {
      // From the lowest slope under it, so that it does not hang in the air
      const foot = Math.min(...corners([x0, z0, x1, z1]).map((p) => roofAt(v, p)));
      const stack = color ? outdoors(plain(color, 0.9)) : wall;
      batch.box(stack, x0, Number.isFinite(foot) ? foot + 0.02 : v.clearHeight, z0, x1, top - 0.08, z1);
      batch.box(stack, x0 - 0.05, top - 0.08, z0 - 0.05, x1 + 0.05, top, z1 + 0.05);
      const [w, d] = [x1 - x0, z1 - z0];
      const r = Math.min(0.13, w / 3, d / 3, Math.max(w, d) / pots / 2.4);
      for (let i = 0; i < pots; i++) {
        const [x, z] = w > d ? [x0 + ((i + 0.5) * w) / pots, (z0 + z1) / 2] : [(x0 + x1) / 2, z0 + ((i + 0.5) * d) / pots];
        batch.add(clay, new THREE.CylinderGeometry(r * 0.85, r, POT, 20).translate(x, top + POT / 2, z));
        batch.add(soot, new THREE.CylinderGeometry(r * 0.65, r * 0.65, 0.01, 20).translate(x, top + POT, z));
      }
    }
    batch.dump(roof);
  }

  /** Window in a slope: the hole down to the ceiling and a leaf that turns on its top edge, outwards */
  function skylight(batch: Batch, { id, rect: [x0, z0, x1, z1], slope, fixed, middle }: (typeof skylights)[number]) {
    const room = v.rooms.find((e) => inside(middle, e.polygon));
    const foot = (p: Point) => Math.min(room?.ceiling ?? Infinity, on(slope, p));
    for (const [axis, pos, n, a, b] of [['x', z0, 1, x0, x1], ['x', z1, -1, x0, x1], ['z', x0, 1, z0, z1], ['z', x1, -1, z0, z1]] as const) {
      const [p, q] = ((axis === 'x') === (n === 1) ? [a, b] : [b, a]).map((u): Point => (axis === 'x' ? [u, pos] : [pos, u]));
      const up = (c: Point): [number, number, number] => [c[0], on(slope, c) + THICKNESS, c[1]];
      batch.add(ceilingMat(), picture([[p[0], foot(p), p[1]], [q[0], foot(q), q[1]], up(q), up(p)], axis === 'x' ? [0, 0, n] : [n, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]));
    }
    // From the middle of its top edge: x along it, y down the slope and z out of the roof
    const alongX = Math.abs(slope.dz) >= Math.abs(slope.dx);
    const down = -Math.sign(alongX ? slope.dz : slope.dx) || 1;
    const top: Point = alongX ? [middle[0], down > 0 ? z0 : z1] : [down > 0 ? x0 : x1, middle[1]];
    const y = (alongX ? new THREE.Vector3(0, slope.dz * down, down) : new THREE.Vector3(down, slope.dx * down, 0)).normalize();
    const z = new THREE.Vector3(-slope.dx, 1, -slope.dz).normalize();
    const [w, l] = alongX ? [x1 - x0, (z1 - z0) / Math.hypot(y.x, y.z)] : [z1 - z0, (x1 - x0) / Math.hypot(y.x, y.z)];
    const base = new THREE.Group();
    base.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    base.position.set(top[0], on(slope, top) + THICKNESS, top[1]);
    const ring = (b: Batch, material: THREE.Material, out: number, thick: number, za: number, zb: number) => {
      const h = w / 2 + out;
      b.box(material, -h, -out, za, h, thick - out, zb);
      b.box(material, -h, l + out - thick, za, h, l + out, zb);
      b.box(material, -h, thick - out, za, thick - h, l + out - thick, zb);
      b.box(material, h - thick, thick - out, za, h, l + out - thick, zb);
    };
    const still = new Batch();
    ring(still, m.panel, 0.07, 0.075, -0.05, 0.05);
    still.dump(base);
    const g = new THREE.Group();
    g.name = id;
    const leaf = new Batch(true);
    ring(leaf, ownFinish(id) ?? m.window, 0, 0.06, -0.03, 0.03);
    ring(leaf, m.panel, 0.04, 0.09, 0.03, 0.06);
    leaf.box(m.glazing, 0.06 - w / 2, 0.06, 0, w / 2 - 0.06, l - 0.06, 0.008);
    if (!fixed) leaf.box(m.metal, -0.06, l - 0.045, -0.05, 0.06, l - 0.025, -0.03);
    leaf.dump(g);
    base.add(g);
    roof.add(base);
    if (!fixed) doors.set(id, { group: g, set: (k) => (g.rotation.x = THREE.MathUtils.degToRad(32) * k) });
  }

  /** Simple landing behind the entrance door, so that the sky is not seen when opening it */
  function landing(wall: Wall, h: Opening, opens: 1 | -1) {
    const [x0, z0, x1, z1] = wall.rect;
    const [a, b] = [h.from - 0.4, h.to + 0.4];
    const outside = (t0: number, t1: number) => (opens === 1 ? [t0 - 1.6, t0] : [t1, t1 + 1.6]);
    const [p, q] = axisOf(wall) === 'x' ? outside(z0, z1) : outside(x0, x1);
    const rect: Rect = axisOf(wall) === 'x' ? [a, p, b, q] : [p, a, q, b];
    // With its own light, independent of the sun: it is a windowless shared area
    const panel = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    const [front, side] = [panel('#a39c90'), panel('#8c857a')];
    const [alongX, alongZ] = axisOf(wall) === 'x' ? [side, front] : [front, side];
    const box = new THREE.Mesh(new THREE.BoxGeometry(rect[2] - rect[0], v.clearHeight, rect[3] - rect[1]), [alongX, alongX, panel('#b5afa4'), panel('#5f5953'), alongZ, alongZ]);
    box.position.set((rect[0] + rect[2]) / 2, v.clearHeight / 2, (rect[1] + rect[3]) / 2);
    const behind = new THREE.Group();
    behind.visible = false;
    behind.add(box);
    // Skirting and the door across
    const l = new Batch();
    const depth = opens === 1 ? p : q;
    const piece = (color: string, u0: number, u1: number, y0: number, y1: number, g: number) => {
      const [f0, f1] = [depth, depth + opens * g].sort((i, j) => i - j);
      const plain = new THREE.MeshBasicMaterial({ color });
      if (axisOf(wall) === 'x') l.box(plain, u0, y0, f0, u1, y1, f1);
      else l.box(plain, f0, y0, u0, f1, y1, u1);
    };
    piece('#6f685f', a, b, 0, 0.08, 0.012);
    piece('#7d6a56', h.from - 0.06, h.to + 0.06, 0, h.lintel + 0.03, 0.02);
    piece('#8f7a63', h.from, h.to, 0.005, h.lintel - 0.03, 0.03);
    piece('#c4c2bd', h.from + 0.06, h.from + 0.18, 1.02, 1.04, 0.07);
    l.dump(behind, false);
    return { rect, group: behind };
  }

  // --- Floors ---
  const floors = new Batch();
  const voids = voidRects(v);
  const [wells, climbs] = [[...holes(v, 'stairwell'), ...voids], holes(v, 'stairs')];
  /** Where there is no ceiling: over the stairs, and where the floor above is open */
  const skyward = [...climbs, ...openAbove];
  for (const e of v.rooms) if (!open.has(e.id)) floors.add(createMaterial(floorOf(style, e.id)), withGaps(e.polygon, wells, e.level ?? 0, true));
  // The riser where a floor ends in the air
  for (const { a, b, normal: [nx, nz], low, high } of levelEdges(v)) {
    // Counterclockwise seen from the lower side
    const [p, q] = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx > 0 ? [a, b] : [b, a];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    floors.add(m.jamb, picture([[p[0], low, p[1]], [q[0], low, q[1]], [q[0], high, q[1]], [p[0], high, p[1]]], [nx, 0, nz], [[0, low], [long, low], [long, high], [0, high]]));
  }
  /** Sunken rooms: the slab makes way for them and goes under their floor */
  const sunken = v.rooms.filter((e) => (e.level ?? 0) < 0).flatMap((e) => cellsOf(e.polygon, []).map((rect) => ({ rect, level: e.level! })));
  for (const { rect: [x0, z0, x1, z1], level } of sunken) floors.add(m.concrete, boxOf(x0 - 0.01, level - 0.24, z0 - 0.01, x1 + 0.01, level - 0.01, z1 + 0.01));
  for (const t of v.terraces) floors.add(createMaterial(floorOf(style, t.id)), withGaps(t.polygon, wells, TERRACE_LEVEL, true));
  const threshold = createMaterial(floorOf(style, v.rooms[0].id));
  for (const wall of v.walls)
    for (const h of wall.openings ?? [])
      if (h.sill === 0) {
        const [x0, z0, x1, z1] = wall.rect;
        const r = axisOf(wall) === 'x' ? [h.from, z0, h.to, z1] : [x0, h.from, x1, h.to];
        floors.add(h.type === 'balcony-door' ? m.concrete : threshold, horizontal(corners(r), 0, true));
      }
  for (const t of v.terraces) {
    if (wells.length) {
      for (const c of tilesOf(t.polygon, wells)) floors.add(m.concrete, prism(c, TERRACE_LEVEL - 0.245, TERRACE_LEVEL - 0.005));
      continue;
    }
    const s = new THREE.Shape(t.polygon.map(([x, z]) => new THREE.Vector2(x, -z)));
    floors.add(m.concrete, new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, TERRACE_LEVEL - 0.245, 0));
  }
  slabs(v, v.slab.flatMap((q) => without(q, [...wells, ...voids.map(wider), ...sunken.map((s) => wider(s.rect))])), floors, m.concrete, TERRACE_LEVEL - 0.24, -0.01);

  // --- Railings and dividers ---
  const outside = new Batch();
  const bar = (l: Batch, material: THREE.Material, a: Point, b: Point, y0: number, y1: number, g: number) => {
    const [x0, x1] = [a[0], b[0]].sort((p, q) => p - q);
    const [z0, z1] = [a[1], b[1]].sort((p, q) => p - q);
    const h = g / 2;
    l.box(material, x0 - h, y0, z0 - h, x1 + h, y1, z1 + h);
  };
  for (const line of v.railings)
    line.slice(1).forEach((b, i) => {
      const look = terraceOf(v, [line[i], b])?.railing;
      const painted = look?.color ? plain(look.color, 0.45) : undefined;
      const design = railingDesign(look, false);
      const main = painted ?? (design === 'balusters' || design === 'parapet' ? plain(railingColor(look, false), 0.8) : m.metal);
      drawRailing(design, [{ a: line[i], b, ya: 0, yb: 0 }], RAILING_HEIGHT, { main, rail: main, panel: painted ?? m.panel, glass: m.glazing, steel: m.metal }, (g, mat) => outside.add(mat, g), { foot: TERRACE_LEVEL });
    });
  // The foot of a divider is made of the same as the terrace floor
  const dividerMat = v.terraces[0] ? createMaterial(floorOf(style, v.terraces[0].id)) : m.concrete;
  for (const [a, b] of v.dividers) {
    bar(outside, dividerMat, a, b, TERRACE_LEVEL, 0.8, 0.12);
    bar(outside, m.matte, a, b, 0.8, 1.7, 0.012);
    bar(outside, m.metal, a, a, 0.8, 1.72, 0.04);
    bar(outside, m.metal, b, b, 0.8, 1.72, 0.04);
  }

  // --- Rooms open to the floor below: the edge of the floor and its railing, where there is no wall ---
  const walkable = [...v.rooms.filter((z) => !open.has(z.id)), ...v.terraces];
  for (const z of openRooms(v)) {
    const sides = sidePieces(z.polygon, ([x, y], [dx, dz]) => walkable.some((o) => inside([x + dx * 0.02, y + dz * 0.02], o.polygon)));
    if (!sides.length) continue;
    for (const [a, b] of sides) bar(floors, m.jamb, a, b, -v.below!.edge, -0.005, 0.012);
    const look = z.railing;
    const painted = look?.color ? plain(look.color, 0.45) : undefined;
    const design = railingDesign(look, true);
    const main = painted ?? (design === 'balusters' || design === 'parapet' ? plain(railingColor(look, true), 0.8) : m.metal);
    drawRailing(design, sides.map(([a, b]) => ({ a, b, ya: 0, yb: 0 })), RAILING_HEIGHT, { main, rail: main, panel: painted ?? m.panel, glass: m.glazing, steel: m.metal }, (g, mat) => outside.add(mat, g), { foot: 0 });
  }

  // --- Ceilings ---
  const skylights = skylightsOf(v);
  for (const e of v.rooms) {
    const material = ceilingMat(style.rooms[e.id].ceiling);
    // A room that is open all over has no ceiling left
    if (!tilesOf(e.polygon, skyward).length) continue;
    if (!sloped) above.add(material, withGaps(e.polygon, skyward, e.ceiling, false));
    else above.add(material, sloping(tilesOf(e.polygon, skyward).flatMap((c) => outOf(c, skylights.map((s) => s.rect))).flatMap((p) => pieces(v, p, e.ceiling)), 0, false));
  }
  for (const d of v.bulkheads) {
    const e = v.rooms.find((x) => x.id === d.room)!;
    above.box(d.color ? plain(d.color, 0.7) : ceilingMat(style.rooms[d.room].ceiling), d.rect[0], d.elevation, d.rect[1], d.rect[2], e.ceiling, d.rect[3]);
  }
  // Under another floor, without showing through it
  const roofTop = v.clearHeight + Math.min(0.26, (v.gapAbove ?? 1) - 0.05);
  slabs(v, v.roof.flatMap((q) => without(q, [...skyward, ...openAbove.map(wider), ...underSlopes(v)])), above, m.concrete, v.clearHeight + 0.01, roofTop);
  // The building next door makes room for the landing
  for (const { rect, start = TERRACE_LEVEL, height, color } of v.neighbours) for (const [x0, z0, x1, z1] of landings.reduce((q, r) => q.flatMap((c) => subtract(c, r)), [rect])) above.box(color ? plain(color, 0.9) : mat(style.facade), x0, start, z0, x1, height, z1);
  above.dump(ceilings);
  pitchedRoofs();
  root.add(lightCap(v, cutHeight));

  // --- Fixed lights ---
  const glosses: House['glosses'] = new Map();
  const points = new THREE.Group();
  for (const l of v.lights) {
    if (l.fixture) continue;
    const g = new THREE.Group();
    g.name = l.id;
    const light = new THREE.MeshStandardMaterial({ color: '#f4f1ea', emissive: '#fff0d8', emissiveIntensity: 0 });
    glosses.set(l.id, [light]);
    l.points.forEach(([x, z], i) => {
      const point = new THREE.Mesh(l.strip ? new THREE.BoxGeometry(0.7, 0.012, 0.02) : new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), light);
      point.name = `${l.id}#${l.keys?.[i] ?? i}`;
      point.position.set(x, l.elevation - 0.008, z);
      g.add(point);
    });
    (l.strip && !v.underground ? root : points).add(g);
  }

  walls.dump(root);
  wood.dump(root);
  floors.dump(root, false);
  outside.dump(root);
  const dress = dressedIn(style);
  const fixtures = equip(v.fixtures.filter((e) => !e.onCeiling).map((e) => withRailings(e, v)), dress, (room) => createMaterial(floorOf(style, room)));
  for (const q of v.fixtures) {
    const g = !q.onCeiling && fixtures.getObjectByName(q.id);
    if (g) g.position.y += levelOf(v, q.room);
  }
  const onCeiling = equip(v.fixtures.filter((e) => e.onCeiling));
  ceilings.add(onCeiling);
  for (const l of v.lights) if (l.fixture) glosses.set(l.id, takeOwnership((fixtures.getObjectByName(l.fixture) ?? ceilings.getObjectByName(l.fixture))!));
  for (const q of v.fixtures) if (q.led && ledForFixture(q)) glosses.set(q.id, takeOwnership(fixtures.getObjectByName(q.id)!));
  for (const e of [...fixtures.children, ...onCeiling.children]) mergeItem(e);
  // Seen on its own, a floor with a hole shows that of the floor below at the bottom of it
  if (voids.length) {
    const [group, below] = [new THREE.Group(), new THREE.Group()];
    below.name = BELOW;
    for (const q of voids) below.add(new THREE.Mesh(horizontal(corners(q), -v.below!.rise, true), m.concrete));
    group.add(below);
    fixtures.add(group);
  }
  // With the walls cut, what stands out is clipped at the same height
  trimTo(fixtures, cutHeight, v);
  root.add(fixtures, ceilings, roof, points);
  const house: House = { root, ceilings, roof, fixtures, furniture: new THREE.Group(), hanging: new THREE.Group(), points, doors, glosses };
  putFurniture(house, v, layout, cutHeight, style);
  return house;
}

/** Slabs of floor or roof, that follow the curved walls of the façade */
function slabs(v: Home, all: Rect[], batch: Batch, mat: THREE.Material, y0: number, y1: number) {
  const bent = v.walls.some((m) => m.arc);
  if (!bent) return all.forEach((r) => batch.box(mat, r[0], y0, r[1], r[2], y1, r[3]));
  const parts = all.flatMap((r) => trimmed(r, v.walls, (q) => v.rooms.some((e) => inside(q, e.polygon))));
  for (const p of parts) {
    const middle: Point = [p.reduce((t, q) => t + q[0], 0) / p.length, p.reduce((t, q) => t + q[1], 0) / p.length];
    // With no sides where one part goes on into another: they would cast a shadow of their own
    const open = (a: Point, b: Point) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n: Point = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
      const s = 0.001 * Math.sign((a[0] - middle[0]) * n[0] + (a[1] - middle[1]) * n[1]);
      return [0.02, 0.25, 0.5, 0.75, 0.98].some((t) => {
        const q: Point = [a[0] + (b[0] - a[0]) * t + n[0] * s, a[1] + (b[1] - a[1]) * t + n[1] * s];
        return !parts.some((o) => o !== p && inside(q, o));
      });
    };
    batch.add(mat, prism(p, y0, y1, open));
  }
}

/** Where the sloping roofs are: a flat one would go through them */
const underSlopes = (v: Home) => (v.pitchedRoofs ?? []).map((r) => r.rect);

/** Full walls, ceilings and neighbouring buildings that are not seen but still block the sun */
function lightCap(v: Home, cutHeight: number) {
  const TERRACE_LEVEL = outsideLevel(v);
  const l = new Batch();
  const nothing = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  slabs(v, v.roof.flatMap((q) => without(q, [...underSlopes(v), ...(v.openAbove ?? []).map((o) => o.rect)])), l, nothing, v.clearHeight + 0.01, v.clearHeight + 0.26);
  for (const { rect: [x0, z0, x1, z1], height } of v.neighbours) l.box(nothing, x0, TERRACE_LEVEL, z0, x1, height, z1);
  if (cutHeight < v.clearHeight)
    for (const m of v.walls) for (const t of wallBlocks(m, v.clearHeight + 0.02)) {
      // The blocks of a curve have no side between them, nor at its ends: it would cast a shadow on the wall they go against
      const far = ([x, z]: Point) => (m.arc ? Math.hypot(x - m.arc.center[0], z - m.arc.center[1]) : 0);
      const along = (a: Point, b: Point) => Math.abs(far(a) - far(b)) < 0.001;
      const top = Math.min(t.y1, ...t.outline.map((p) => roofAt(v, p)));
      if (top > Math.max(t.y0, cutHeight)) l.add(nothing, prism(t.outline, Math.max(t.y0, cutHeight), top, along));
    }
  for (const r of v.pitchedRoofs ?? []) l.add(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), sloping(shellOf(v, r), 0.04, true));
  const g = new THREE.Group();
  l.dump(g);
  for (const o of g.children) o.raycast = () => {};
  return g;
}

/** Gives an object its own glowing materials, to light it without touching the others */
function takeOwnership(g: THREE.Object3D) {
  const ownOnes = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.material.userData.brightness) return;
    if (!ownOnes.has(o.material)) ownOnes.set(o.material, o.material.clone());
    o.material = ownOnes.get(o.material)!;
  });
  return [...ownOnes.values()];
}

/** Merges what is still and, apart, each front that opens */
function mergeItem(g: THREE.Object3D) {
  mergeMeshes(g);
  leavesIn(g).forEach(mergeMeshes);
  g.traverse((o) => {
    if (o.name !== KEPT) return;
    mergeMeshes(o);
    o.visible = false;
  });
}

function trimTo(g: THREE.Object3D, cutHeight: number, v: Home) {
  const plans = cutHeight < v.clearHeight ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), cutHeight)] : null;
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) for (const x of [o.material].flat()) x.clippingPlanes = plans;
  });
}

/** What worktops and fronts have been chosen for each room */
function dressedIn(style: Style) {
  const ofPiece = (id?: string) => (id ? createMaterial(style.materials[id], 'piece') : undefined);
  return (room: string) => ({ worktop: ofPiece(style.rooms[room]?.worktop), fronts: ofPiece(style.rooms[room]?.fronts) });
}

/** Replaces the furniture of a house already built */
export function putFurniture(house: House, v: Home, d: Layout, cutHeight: number, style: Style) {
  for (const g of [house.furniture, house.hanging]) {
    g.removeFromParent();
    g.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  }
  const { furniture, hanging } = furnish(d, (id) => (v.terraces.some((t) => t.id === id) ? outsideLevel(v) : levelOf(v, id)), (item) => {
    const e = style.rooms[item.room];
    const wall = style.materials[(e?.walls && e.walls[wallBehind(v, item) ?? '']) ?? e?.wall ?? ''];
    const skirting = e?.skirting ? createMaterial(skirtingOf(style, item.room), 'piece') : undefined;
    return wall && { wall: createMaterial(wall, 'piece'), skirting, height: e?.skirtingHeight };
  }, dressedIn(style));
  trimTo(furniture, cutHeight, v);
  for (const m of d.furniture) if (isLamp(m)) house.glosses.set(m.id, takeOwnership((furniture.getObjectByName(m.id) ?? hanging.getObjectByName(m.id))!));
  for (const g of [...furniture.children, ...hanging.children]) mergeItem(g);
  house.root.add(hanging);
  house.root.add(furniture);
  house.furniture = furniture;
  house.hanging = hanging;
}
