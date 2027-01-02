import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bathroom, crockery, dishCavity, doors, drawer, drum, coldDoor, coldRoom, hollow, ovenCavity, shelved, storage, wardrobeInside } from './inside';
import { KEPT, LEAF, leafDefinition, leafOf, type Motion } from './leaves';
import { drawInside, drawUnder, insideFixture, ledForFixture, UNDERSIDE } from './leds';
import { mat } from './paint';
import { projectOnto } from './project-uv';
import { fixedHeights } from './fixture-heights';
import { radiatorDesign } from './radiators';
import { drawRailing, joined, railingColor, railingDesign, type Run } from './railings';
import { FLIGHT, localStairs } from './stairs';
import type { Fixture, Furniture, Point, RailingLook, Side } from './types';

const std = (color: string, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const M = {
  white: std('#f2f2ef', 0.25),
  porcelain: std('#fbfbfa', 0.12),
  worktop: std('#39332f', 0.35),
  steel: std('#a8aaab', 0.32, 0.75),
  black: std('#17181a', 0.25),
  oak: std('#a08361', 0.6),
  lightOak: std('#d3c2a6', 0.6),
  lightWood: std('#c9c3b8', 0.55),
  wicker: std('#a08c70', 0.9),
  fabric: std('#e9e5dc', 0.95),
  terracotta: std('#7d5746', 0.6),
  /** Dark wood of the wall-hung basin */
  wood: std('#4b423d', 0.75),
  graphite: std('#7d8084', 0.5, 0.4),
  plinthOf: std('#c9c9c6', 0.5),
  mirror: std('#dfe6e8', 0.04, 1),
  /** Large flat mirror: with a pure reflection it looks black at night */
  moon: std('#dfe6e8', 0.04, 0.55),
  light: Object.assign(std('#dfe9ec'), { emissive: new THREE.Color('#eefcff'), emissiveIntensity: 0, userData: { brightness: 1.2 } }),
  tube: Object.assign(std('#f4f8fa'), { emissive: new THREE.Color('#f2f8ff'), emissiveIntensity: 0, userData: { brightness: 1.6 } }),
  veneer: std('#b4b8bb', 0.38, 0.65),
  glazing: new THREE.MeshStandardMaterial({ color: '#d5e2e3', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }),
};

/** Turn that takes the local front (+z) to the given side */
const TURN: Record<Side, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

/** Materials chosen for the fixtures of a room */
export interface Dressed {
  /** The one the floor of the room is made of */
  floor?: THREE.Material;
  worktop?: THREE.Material;
  fronts?: THREE.Material;
}

/** The colour of a piece of the catalogue or, without one, that of the fronts of its room and else its usual one */
export const ownColor = (p: Piece, m: Furniture, roughness: number, always: THREE.Material = M.white) =>
  m.color ? mat(m.color, roughness) : p.front(m.usual ? mat(m.usual, roughness) : always);
/** The same with its worktop */
export const ownTop = (p: Piece, m: Furniture, always: THREE.Material) =>
  m.top ? mat(m.top as string, 0.35) : p.worktop(m.usualTop ? mat(m.usualTop, 0.35) : always);

/** Piece in local coordinates: x from 0 to w (left to right seen from the front), z from 0 (wall) to d (front). */
export class Piece {
  g = new THREE.Group();
  constructor(public w: number, public d: number, private changedOnes: Dressed = {}) {}
  /** Material of the fronts or the worktop: the chosen one or, failing that, the usual one */
  front = (always: THREE.Material) => this.changedOnes.fronts ?? always;
  floor = (always: THREE.Material) => this.changedOnes.floor ?? always;
  worktop = (always: THREE.Material) => this.changedOnes.worktop ?? always;
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = !mat.transparent;
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  box(mat: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = 0) {
    const t: [number, number, number] = [x1 - x0, y1 - y0, z1 - z0];
    return this.add(r ? new RoundedBoxGeometry(...t, 3, r) : new THREE.BoxGeometry(...t), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }
  cyl(mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, lying = false) {
    const m = this.add(new THREE.CylinderGeometry(r, r, h, 28), mat, x, y, z);
    if (lying) m.rotation.x = Math.PI / 2;
    return m;
  }
  /**
   * A front that opens: what `draw` paints, in the usual coordinates, moves together. `z`: where the front ends, which is
   * where it turns, so that open it stays within its own width. `reach`: how far it goes, if it is a drawer or a sliding door.
   */
  leaf(move: Motion, [x0, x1, y0, y1]: [number, number, number, number], z: number, draw: () => void, reach = 0.4) {
    const whole = this.g;
    const g = (this.g = new THREE.Group());
    draw();
    this.g = whole;
    g.name = LEAF;
    g.userData.leaf = leafDefinition(move, x1 - x0, y1 - y0, y0, x0, z, reach);
    g.position.set(move === 'right' || move === 'gather-right' ? x1 : x0, move === 'up' ? y1 : y0, z);
    for (const o of g.children) o.position.sub(g.position);
    whole.add(g);
  }
  /** What is kept inside: with everything closed it is not drawn */
  kept(draw: () => void) {
    const whole = this.g;
    const g = (this.g = new THREE.Group());
    draw();
    this.g = whole;
    g.name = KEPT;
    whole.add(g);
  }
}

const painted = (color: unknown) => (typeof color === 'string' ? std(color, 0.35) : M.white);

/** A radiator of any design, in the space it takes and up to its height */
function heater(p: Piece, e: Fixture) {
  const mat = painted(e.color);
  const [y0, y1] = fixedHeights(e);
  const [z0, z1] = [0.02, Math.max(p.d, 0.06)];
  const across = (step: number, f: (x0: number, x1: number) => void) => {
    const n = Math.max(2, Math.round(p.w / step));
    for (let i = 0; i < n; i++) f((i * p.w) / n, ((i + 1) * p.w) / n);
  };
  // What holds it on the wall
  const brackets = () => {
    for (const x of [p.w * 0.2, p.w * 0.8]) for (const y of [y0 + (y1 - y0) * 0.2, y0 + (y1 - y0) * 0.8]) p.box(mat, x - 0.012, x + 0.012, y - 0.012, y + 0.012, 0, z1 - 0.03);
  };
  switch (radiatorDesign(e)) {
    case 'panel':
      p.box(mat, 0, p.w, y0, y1 - 0.012, z0, z1 - 0.008);
      across(0.034, (a, b) => p.box(mat, a + 0.007, b - 0.007, y0 + 0.035, y1 - 0.045, z1 - 0.012, z1, 0.0035));
      across(0.02, (a, b) => p.box(M.plinthOf, a + 0.004, b - 0.004, y1 - 0.012, y1 - 0.004, z0 + 0.008, z1 - 0.016));
      for (const [a, b] of [[z0, z0 + 0.006], [z1 - 0.014, z1 - 0.008]]) p.box(mat, 0, p.w, y1 - 0.012, y1, a, b);
      break;
    case 'flat':
      p.box(mat, 0, p.w, y0, y1, z1 - 0.018, z1, 0.006);
      p.box(mat, 0.03, p.w - 0.03, y0 + 0.03, y1 - 0.03, z0, z1 - 0.018);
      break;
    case 'columns': {
      const r = 0.0125;
      const rows = [z0 + r, (z0 + z1) / 2, z1 - r];
      across(0.046, (a, b) => {
        const x = (a + b) / 2;
        for (const z of rows) p.cyl(mat, r, y1 - y0 - 0.05, x, (y0 + y1) / 2, z);
        for (const y of [y0 + 0.018, y1 - 0.018]) p.box(mat, x - 0.02, x + 0.02, y - 0.018, y + 0.018, z0, z1, 0.014);
      });
      for (const y of [y0 + 0.018, y1 - 0.018]) p.cyl(mat, 0.011, p.w - 0.03, p.w / 2, y, (z0 + z1) / 2).rotation.z = Math.PI / 2;
      break;
    }
    case 'cast-iron': {
      const n = Math.max(2, Math.round(p.w / 0.062));
      const foot = 0.07;
      const low = Math.min(y0, foot);
      across(p.w / n, (a, b) => {
        const x = (a + b) / 2;
        for (const z of [z0 + 0.016, z1 - 0.016]) p.cyl(mat, 0.016, y1 - low - 0.08, x, (low + y1) / 2, z);
        for (const y of [low + 0.045, (low + y1) / 2, y1 - 0.045]) p.box(mat, a + 0.003, b - 0.003, y - 0.045, y + 0.045, z0, z1, 0.02);
      });
      for (const x of [p.w / n / 2, p.w - p.w / n / 2]) for (const z of [z0 + 0.018, z1 - 0.018]) p.add(new THREE.CylinderGeometry(0.014, 0.022, low + 0.02, 12), mat, x, (low + 0.02) / 2, z);
      break;
    }
    case 'slats':
      brackets();
      across(0.07, (a, b) => p.box(mat, a + 0.012, b - 0.012, y0, y1, z1 - 0.022, z1, 0.004));
      for (const y of [y0 + (y1 - y0) * 0.1, y0 + (y1 - y0) * 0.9]) p.box(mat, 0.012, p.w - 0.012, y - 0.015, y + 0.015, z1 - 0.045, z1 - 0.022);
      break;
    case 'horizontal': {
      brackets();
      const n = Math.max(2, Math.round((y1 - y0) / 0.075));
      const h = (y1 - y0) / n;
      for (let i = 0; i < n; i++) p.box(mat, 0, p.w, y0 + i * h + 0.004, y0 + (i + 1) * h - 0.004, z1 - 0.02, z1, 0.004);
      for (const x of [0.05, p.w - 0.05]) p.box(mat, x - 0.02, x + 0.02, y0 + 0.02, y1 - 0.02, z1 - 0.045, z1 - 0.02);
      break;
    }
    case 'convector':
      p.box(mat, 0, p.w, y0, y1 - 0.015, 0, z1, 0.004);
      p.box(M.black, 0.02, p.w - 0.02, y1 - 0.016, y1 - 0.012, 0.012, z1 - 0.012);
      across(0.018, (a, b) => p.box(mat, a + 0.005, b - 0.005, y1 - 0.015, y1, 0.008, z1 - 0.008));
      for (const [a, b] of [[0, 0.008], [z1 - 0.008, z1]]) p.box(mat, 0, p.w, y1 - 0.016, y1, a, b);
      break;
    default:
      across(0.08, (a, b) => p.box(mat, a + 0.006, b - 0.006, y0, y1, z0, z1, 0.012));
  }
}

/** Horizontal bar handle with its two feet, on a front that ends at z */
function pull(p: Piece, x0: number, x1: number, y: number, z: number) {
  p.box(M.steel, x0, x1, y, y + 0.012, z + 0.018, z + 0.03);
  for (const x of [x0, x1 - 0.012]) p.box(M.steel, x, x + 0.012, y, y + 0.012, z, z + 0.018);
}

/** Clear height under the door of the robot's cupboard */
const ROBOT_STEP = 0.13;
/** Base unit without floor or plinth for the robot vacuum's dock; it comes and goes under the door */
function robotWardrobe(p: Piece, x0: number, x1: number) {
  const front = p.front(M.white);
  const g = 0.018;
  p.box(front, x0, x0 + g, 0, 0.86, 0, p.d - 0.03);
  p.box(front, x1 - g, x1, 0, 0.86, 0, p.d - 0.03);
  p.box(front, x0 + g, x1 - g, 0.8, 0.86, 0, p.d - 0.03);
  doors(p, front, x0 + 0.003, x1 - 0.003, ROBOT_STEP, 0.83, p.d - 0.03, p.d - 0.01);
  p.box(M.plinthOf, x0 + g, x1 - g, 0, 0.8, 0, 0.01);
  const c = (x0 + x1) / 2;
  p.box(M.porcelain, c - 0.17, c + 0.17, 0.12, 0.5, 0.03, 0.25, 0.03);
  p.box(M.porcelain, c - 0.17, c + 0.17, 0, 0.02, 0.03, 0.45);
  p.cyl(M.porcelain, 0.17, 0.08, c, 0.06, 0.36);
  p.cyl(M.graphite, 0.04, 0.02, c, 0.11, 0.36);
}

/** Open section of a modular wardrobe: drawers below and, above, a rail with clothes or shelves with boxes and books */
export function openGap(p: Piece, mat: THREE.Material, x0: number, x1: number, y0: number, y1: number, bar: boolean) {
  const g = 0.018;
  const f0 = p.d - 0.03;
  const c = (x0 + x1) / 2;
  // Two outer drawers of 28
  for (let i = 0; i < 2; i++) {
    const [a, b, low, high] = [x0 + 0.002, x1 - 0.002, y0 + i * 0.28 + 0.002, y0 + (i + 1) * 0.28 - 0.002];
    drawer(p, mat, a, b, low, high, f0 - g, f0, () => p.box(mat, a, b, low, high, f0 - g, f0), f0 - 0.08, 'clothes');
  }
  let y = y0 + 0.56;
  const shelf = () => p.box(mat, x0, x1, y, (y += g), 0.01, f0);
  shelf();
  if (!bar) {
    const height = (y1 - y) / 4;
    for (let i = 0; i < 4; i++) {
      if (i % 2) p.box(std('#b39a78', 0.9), x0 + 0.05, x1 - 0.05, y, y + 0.24, 0.12, f0 - 0.06, 0.015);
      else ['#6f7f8d', '#d8cfbe', '#565b41', '#b0765a', '#3f434a'].forEach((t, k) => p.box(std(t, 0.8), x0 + 0.03 + k * 0.04, x0 + 0.066 + k * 0.04, y, y + 0.2 + (k % 3) * 0.025, 0.3, 0.48));
      if (i < 3) {
        y = y0 + 0.56 + g + (i + 1) * height - g;
        shelf();
      }
    }
    return;
  }
  // High shelf of 38 for boxes and a rail below
  y = y1 - 0.38 - g;
  shelf();
  for (const x of [x0 + 0.04, c + 0.02]) p.box(std('#b39a78', 0.9), x, c - x0 - 0.06 + x, y, y + 0.24, 0.12, f0 - 0.08, 0.015);
  const b = y - g - 0.07;
  p.cyl(M.black, 0.012, x1 - x0, c, b, p.d / 2).rotation.z = Math.PI / 2;
  ['#e9e6df', '#8f939b', '#45464d', '#b59a88', '#565b41', '#d8cfbe', '#2d4c6b'].forEach((t, k) => {
    const x = x0 + 0.1 + k * 0.075;
    if (x + 0.04 > x1) return;
    p.box(std(t, 0.95), x, x + 0.03, b - 0.72 - (k % 3) * 0.06, b - 0.05, 0.09, p.d - 0.11, 0.012);
    p.box(M.black, x + 0.012, x + 0.018, b - 0.05, b + 0.012, p.d / 2 - 0.004, p.d / 2 + 0.004);
  });
}

/** Side on which a fixed fridge has its hinges, seen from the front */
const hingeOf = (e: Fixture) => (e.hinge === 'right' ? 'right' : 'left');
/** Compartment of a fridge with its door, which ends at `front` */
function coldFront(p: Piece, e: Fixture, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, front: number) {
  const z = front - 0.055;
  const frozen = y1 - y0 < 0.8;
  coldRoom(p, m, x0, x1, y0, y1, z - 0.004, frozen);
  p.leaf(hingeOf(e), [x0, x1, y0, y1], front, () => {
    p.box(m, x0, x1, y0, y1, z, front, 0.012);
    coldDoor(p, x0, x1, y0, y1, z, frozen);
  });
}

type Constructor = (p: Piece, e: Fixture) => void;

/** Catalogue of what is fixed in the house. Furniture is in furniture.ts. */
export const CATALOG: Record<string, Constructor> = {
  'base-units'(p, e) {
    const front = p.front(M.white);
    const mods = e.modules as string[];
    // Without `widths`, all modules measure the same
    const widths = (e.widths as number[] | undefined) ?? mods.map(() => p.w / mods.length);
    p.box(p.worktop(e.worktop === 'white' ? M.porcelain : M.worktop), -0.005, p.w + 0.005, 0.86, 0.89, 0, p.d);
    let end = 0;
    mods.forEach((mod, i) => {
      const a = widths[i];
      const startPos = end;
      end += a;
      if (mod === 'robot') return robotWardrobe(p, startPos, end);
      p.box(M.plinthOf, startPos, end, 0, 0.1, 0, p.d - 0.06);
      const [x0, x1] = [startPos + 0.003, end - 0.003];
      const f0 = p.d - 0.03;
      const f1 = p.d - 0.01;
      const c = (x0 + x1) / 2;
      if (mod === 'washer') {
        hollow(p, front, startPos, end, 0.1, 0.86, 0, f0);
        drum(p, M.graphite, x0, x1, 0.02, 0.85, f0, f1, [c, 0.43], a * 0.29);
        const r = a * 0.36;
        p.leaf('left', [c - r, c + r, 0.43 - r, 0.43 + r], f1 + 0.025, () => {
          p.cyl(M.steel, r, 0.025, c, 0.43, f1 + 0.0125, true);
          p.cyl(M.black, a * 0.27, 0.029, c, 0.43, f1 + 0.0145, true);
        });
        p.box(M.black, c - 0.05, c + 0.12, 0.76, 0.81, f1, f1 + 0.004);
        return;
      }
      if (mod === 'dishwasher') {
        dishCavity(p, front, startPos, end, 0.1, 0.86, f0);
        return p.leaf('down', [x0, x1, 0.1, 0.83], f1, () => {
          p.box(M.steel, x0, x1, 0.1, 0.83, f0, f1);
          p.box(M.black, x0, x1, 0.77, 0.83, f1, f1 + 0.003);
        });
      }
      // Strip behind the gap to pull the fronts by
      p.box(front, startPos + 0.018, end - 0.018, 0.825, 0.842, f0 - 0.018, f0);
      if (mod === 'oven') {
        hollow(p, front, startPos, end, 0.1, 0.24, 0, f0);
        p.box(front, startPos, end, 0.72, 0.86, 0, f0);
        ovenCavity(p, M.black, startPos, end, 0.24, 0.72, f0);
        p.box(M.black, x0, x1, 0.72, 0.83, f0, f1);
        p.leaf('down', [x0, x1, 0.24, 0.717], f1, () => {
          p.box(M.black, x0, x1, 0.24, 0.717, f0, f1);
          p.box(M.steel, x0 + 0.05, x1 - 0.05, 0.69, 0.705, f1, f1 + 0.03);
        });
        drawer(p, front, x0, x1, 0.1, 0.235, f0, f1, () => p.box(front, x0, x1, 0.1, 0.235, f0, f1));
      } else if (mod === 'drawers') {
        hollow(p, front, startPos, end, 0.1, 0.86, 0, f0);
        for (const [y0, y1] of [[0.1, 0.36], [0.365, 0.62], [0.625, 0.83]]) drawer(p, front, x0, x1, y0, y1, f0, f1, () => p.box(front, x0, x1, y0, y1, f0, f1));
      } else {
        const sink = e.sink === true ? p.w * 0.5 : ((e.sink as number | undefined) ?? -1);
        // Under the sink there is no room for a shelf
        if (sink + 0.25 > startPos && sink - 0.25 < end) {
          hollow(p, front, startPos, end, 0.1, 0.86, 0, f0);
          crockery(p, x0 + 0.04, x1 - 0.04, 0.118, 0.1, f0 - 0.06, 0.4, 3);
        } else shelved(p, front, startPos, end, 0.1, 0.86, f0, i);
        doors(p, front, x0, x1, 0.1, 0.83, f0, f1, i % 2 ? 'right' : 'left', 0.006);
      }
    });
    if (e.splashback) p.box(M.plinthOf, 0, p.w, 0.89, 1.45, 0, 0.008);
    // `plate` and `sink`: true, in their usual place, or how many metres from the left end they start or are centred
    const plate = e.plate === true ? p.w * 0.36 : (e.plate as number);
    if (e.plate) p.box(M.black, plate, plate + 0.58, 0.89, 0.897, 0.07, 0.55);
    if (e.sink) {
      const x = e.sink === true ? p.w * 0.5 : (e.sink as number);
      p.box(M.steel, x - 0.25, x + 0.25, 0.885, 0.893, 0.1, 0.5);
      p.box(M.black, x - 0.21, x + 0.21, 0.8, 0.8945, 0.14, 0.46);
      p.cyl(M.steel, 0.014, 0.28, x, 1.03, 0.06);
      p.box(M.steel, x - 0.012, x + 0.012, 1.15, 1.174, 0.06, 0.24);
    }
  },
  'wall-units'(p, e) {
    const front = p.front(M.white);
    const n = e.modules as number;
    const a = p.w / n;
    const [y0, y1] = [1.45, (e.end as number | undefined) ?? 2.2];
    const f = p.d - 0.02;
    // The microwave takes the lower part of the first units
    const over = e.microwave ? Math.min(n, Math.ceil(0.59 / a)) : 0;
    const niche = y0 + 0.39;
    for (let i = 0; i < n; i++) {
      const base = i < over ? niche : y0;
      shelved(p, front, i * a, (i + 1) * a, base, y1, f, i);
      doors(p, front, i * a + 0.002, (i + 1) * a - 0.002, base, y1, f, p.d, i % 2 ? 'right' : 'left', 0.004);
    }
    if (!over) return;
    ovenCavity(p, front, 0, 0.6, y0, niche - 0.002, f);
    if (over * a > 0.6) p.box(front, 0.6, over * a, y0, niche - 0.002, 0, p.d);
    // Its front stands out a little, on a frame like the units
    for (const [x0, x1, b0, b1] of [[0.002, 0.01, y0, niche - 0.002], [0.59, 0.6, y0, niche - 0.002], [0.01, 0.59, y0, y0 + 0.02], [0.01, 0.59, y0 + 0.37, niche - 0.002]]) p.box(front, x0, x1, b0, b1, f, p.d);
    p.leaf('left', [0.01, 0.59, y0 + 0.02, y0 + 0.37], p.d + 0.015, () => p.box(M.black, 0.01, 0.59, y0 + 0.02, y0 + 0.37, f + 0.002, p.d + 0.015));
  },
  fridge(p, e) {
    const front = p.front(M.white);
    const m = e.white ? M.porcelain : M.steel;
    if (e.item) {
      // Set in a column `item` deep: the body stands out, the top cupboard is flush with the units and a white panel closes the right side
      const f = e.item as number;
      const end = e.end as number;
      const c = p.w - 0.02;
      p.box(front, c, p.w, 0, end, 0, f);
      for (const [y0, y1] of [[0.04, 0.72], [0.73, 1.96]]) coldFront(p, e, m, 0.008, c - 0.008, y0, y1, p.d);
      shelved(p, front, 0, c, 1.98, end, f - 0.02, 1);
      p.leaf('up', [0.002, c - 0.002, 1.98, end - 0.002], f, () => {
        p.box(front, 0.002, c - 0.002, 1.98, end - 0.002, f - 0.02, f);
        pull(p, c / 2 - 0.11, c / 2 + 0.11, 2.03, f);
      });
      return;
    }
    for (const [y0, y1] of [[0.05, 0.62], [0.63, 1.85]]) coldFront(p, e, m, 0.01, p.w - 0.01, y0, y1, p.d);
    shelved(p, front, 0, p.w, 1.86, 2.2, p.d - 0.07, 1);
    p.leaf('up', [0, p.w, 1.86, 2.2], p.d - 0.05, () => p.box(front, 0, p.w, 1.86, 2.2, p.d - 0.07, p.d - 0.05));
  },
  'built-in-fridge'(p, e) {
    const front = p.front(M.white);
    // 60 cm column with the fridge-freezer behind two doors like those of the units, and a top cupboard
    const f0 = p.d - 0.02;
    p.box(M.plinthOf, 0, p.w, 0, 0.1, 0, p.d - 0.06);
    coldRoom(p, front, 0, p.w, 0.1, 0.803, f0 - 0.004, true);
    coldRoom(p, front, 0, p.w, 0.803, 1.903, f0 - 0.004);
    shelved(p, front, 0, p.w, 1.903, 2.2, f0 - 0.004, 1);
    for (const [y0, y1] of [[0.1, 0.8], [0.806, 1.9], [1.906, 2.2]]) p.leaf(hingeOf(e), [0.003, p.w - 0.003, y0, y1], p.d, () => p.box(front, 0.003, p.w - 0.003, y0, y1, f0, p.d));
  },
  'pantry-cupboard'(p, e) {
    const front = p.front(M.white);
    // Made-to-measure cupboard on the worktop, white and handleless like the rest. If it does not reach it, it leaves a niche.
    const [base, height] = [0.89, 2.39];
    const y = (e.start as number | undefined) ?? 1.35;
    const f0 = p.d - 0.02;
    const c = p.w / 2;
    shelved(p, front, 0, p.w, y, 1.952, f0, 0);
    shelved(p, front, 0, p.w, 1.952, height, f0, 2);
    if (y > base + 0.1) {
      p.box(front, 0, p.w, base, y, 0, 0.012);
      for (const x of [0, p.w - 0.018]) p.box(front, x, x + 0.018, base, y, 0.012, p.d);
    }
    for (const [x0, x1, hinge] of [[0.002, c - 0.0015, 'left'], [c + 0.0015, p.w - 0.002, 'right']] as const)
      for (const [y0, y1] of [[y + 0.01, 1.95], [1.953, height]]) p.leaf(hinge, [x0, x1, y0, y1], p.d, () => p.box(front, x0, x1, y0, y1, f0, p.d));
  },
  pantry(p) {
    const front = p.front(M.lightOak);
    // Floor-to-ceiling oak column: two doors above and four drawers below
    const f0 = p.d - 0.02;
    const height = 2.39;
    const pull = (x0: number, x1: number, y0: number, y1: number) => p.box(M.black, x0, x1, y0, y1, p.d, p.d + 0.02);
    hollow(p, front, 0, p.w, 0.05, 1.048, 0, f0);
    shelved(p, front, 0, p.w, 1.048, 1.952, f0, 0);
    shelved(p, front, 0, p.w, 1.952, height, f0, 2);
    p.box(M.plinthOf, 0, p.w, 0, 0.05, 0, f0 - 0.04);
    const c = p.w / 2;
    for (const [x0, x1, hinge, knob] of [[0.002, c - 0.0015, 'left', c - 0.05], [c + 0.0015, p.w - 0.002, 'right', c + 0.035]] as const) {
      p.leaf(hinge, [x0, x1, 1.05, 1.95], p.d, () => {
        p.box(front, x0, x1, 1.05, 1.95, f0, p.d);
        pull(knob, knob + 0.015, 1.1, 1.22);
      });
      p.leaf(hinge, [x0, x1, 1.953, height], p.d, () => p.box(front, x0, x1, 1.953, height, f0, p.d));
    }
    for (const [y0, y1] of [[0.05, 0.33], [0.333, 0.62], [0.623, 0.84], [0.843, 1.047]])
      drawer(p, front, 0.002, p.w - 0.002, y0, y1, f0, p.d, () => {
        p.box(front, 0.002, p.w - 0.002, y0, y1, f0, p.d);
        pull(c - 0.07, c + 0.07, y1 - 0.06, y1 - 0.045);
      });
  },
  wardrobe(p) {
    const front = p.front(M.white);
    // Two-leaf sliding front flush with the opening
    const height = 2.15;
    const c = p.w / 2;
    const [g, back] = [0.018, p.d - 0.06];
    hollow(p, front, 0, p.w, 0, 2.449, 0, back);
    p.box(front, g, p.w - g, height - g, height, g, back);
    p.box(front, c - g / 2, c + g / 2, g, height - g, g, back);
    wardrobeInside(p, front, g, c - g / 2, g, height - g, back - 0.01, 0);
    wardrobeInside(p, front, c + g / 2, p.w - g, g, height - g, back - 0.01, 1);
    p.box(front, 0, p.w, height, 2.5, p.d - 0.05, p.d);
    p.leaf('slide-right', [0.02, c + 0.045, 0.02, height - 0.02], p.d - 0.01, () => {
      p.box(front, 0.02, c + 0.03, 0.02, height - 0.02, p.d - 0.03, p.d - 0.01);
      p.box(M.steel, c + 0.03, c + 0.045, 0.02, height - 0.02, p.d - 0.03, p.d - 0.005);
    }, c - 0.065);
    p.leaf('slide-left', [c - 0.03, p.w - 0.02, 0.02, height - 0.02], p.d - 0.035, () => p.box(front, c - 0.03, p.w - 0.02, 0.02, height - 0.02, p.d - 0.055, p.d - 0.035), c - 0.05);
    p.box(M.steel, 0, p.w, 0, 0.02, p.d - 0.06, p.d);
    p.box(M.steel, 0, p.w, height - 0.02, height, p.d - 0.06, p.d);
    p.box(front, 0, 0.02, 0, height, p.d - 0.06, p.d);
    p.box(front, p.w - 0.02, p.w, 0, height, p.d - 0.06, p.d);
    p.box(M.plinthOf, 0, p.w, 2.45, 2.499, 0, p.d - 0.05);
  },
  'modular-wardrobe'(p, e) {
    // Free-standing wardrobe by columns, with hinged leaves or open. The uprights stand out between columns.
    const mods = e.modules as string[];
    const widths = e.widths as number[];
    const height = e.height as number;
    const m = p.front(mat(e.color as string, 0.55));
    const g = 0.018;
    const [y0, y1, f0] = [0.06, height - g, p.d - 0.03];
    p.box(M.plinthOf, 0, p.w, 0, y0 - g, 0, p.d - 0.06);
    p.box(m, 0, p.w, y0 - g, y0, 0, p.d);
    p.box(m, 0, p.w, y1, height, 0, p.d);
    p.box(m, 0, p.w, y0, y1, 0, 0.01);
    let end = 0;
    mods.forEach((mod, i) => {
      const startPos = end;
      end += widths[i];
      // Inner uprights are shared by both columns
      const x0 = startPos + (i ? g / 2 : g);
      const x1 = end - (i < mods.length - 1 ? g / 2 : g);
      if (!i) p.box(m, 0, g, y0, y1, 0.01, p.d);
      p.box(m, x1, x1 + g, y0, y1, 0.01, p.d);
      if (!mod.endsWith('-door')) return openGap(p, m, x0, x1, y0, y1, mod === 'bar');
      wardrobeInside(p, m, x0, x1, y0, y1, f0 - 0.01, i);
      p.leaf(mod === 'left-door' ? 'left' : 'right', [x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002], p.d - 0.01, () => {
        p.box(m, x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002, f0, p.d - 0.01);
        // Handle on the side opposite the hinge
        const x = mod === 'left-door' ? x1 - 0.045 : x0 + 0.03;
        p.box(m, x, x + 0.015, 0.95, 1.25, p.d - 0.01, p.d + 0.012);
      });
    });
  },
  washbasin(p, e) {
    const item = p.front(M[e.item as 'oak' | 'terracotta']);
    const basin = e.basin === 'black' ? M.black : M.porcelain;
    // With a side module, the basin takes only the rest of the depth
    const x0 = (e.sideShelf as number | undefined) ?? 0;
    const [f, z] = [p.d - 0.028, p.d - 0.01];
    if (x0) {
      shelved(p, item, 0, x0 - 0.003, 0.32, 0.86, f, 0, 1, bathroom);
      p.leaf('left', [0, x0 - 0.003, 0.32, 0.86], z, () => p.box(item, 0, x0 - 0.003, 0.32, 0.86, f, z));
    }
    hollow(p, item, x0, p.w, 0.32, 0.83, 0, f);
    for (const [y0, y1] of [[0.32, 0.58], [0.585, 0.83]]) drawer(p, item, x0, p.w, y0, y1, f, z, () => p.box(item, x0, p.w, y0, y1, f, z), f - 0.05, 'bathroom');
    p.box(basin, x0 - 0.002, p.w + 0.005, 0.83, 0.865, 0, p.d);
    const cx = (x0 + p.w) / 2;
    p.box(e.basin === 'black' ? M.graphite : M.plinthOf, cx - 0.22, cx + 0.22, 0.855, 0.8665, 0.13, p.d - 0.05);
    p.cyl(M.black, 0.014, 0.16, cx, 0.94, 0.07);
    p.box(M.black, cx - 0.01, cx + 0.01, 1.0, 1.02, 0.06, 0.19);
    if (e.mirror === 'round') {
      p.cyl(M.light, 0.4, 0.02, p.w / 2, 1.55, 0.015, true);
      p.cyl(M.mirror, 0.375, 0.03, p.w / 2, 1.55, 0.02, true);
    } else {
      const caps = (r: number, z: number, mat: THREE.Material) => {
        const s = new THREE.Shape();
        s.absarc(0, 0.25, r, 0, Math.PI, false);
        s.absarc(0, -0.25, r, Math.PI, 2 * Math.PI, false);
        p.add(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 24 }), mat, p.w / 2, 1.55, z);
      };
      caps(0.27, 0.005, M.light);
      caps(0.25, 0.012, M.mirror);
    }
  },
  toilet(p) {
    const c = p.w / 2;
    p.box(M.porcelain, c - 0.18, c + 0.18, 0.38, 0.8, 0.01, 0.18, 0.03);
    const s = new THREE.Shape();
    s.moveTo(-0.18, 0);
    s.lineTo(-0.18, -0.28);
    s.absarc(0, -0.28, 0.18, Math.PI, 2 * Math.PI, false);
    s.lineTo(0.18, 0);
    const cup = p.add(new THREE.ExtrudeGeometry(s, { depth: 0.38, bevelEnabled: false, curveSegments: 20 }), M.porcelain, c, 0, 0.18);
    cup.rotation.x = -Math.PI / 2;
    const lid = p.add(new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 20 }), M.white, c, 0.39, 0.185);
    lid.rotation.x = -Math.PI / 2;
    lid.scale.set(1.02, 1.02, 1);
  },
  bathtub(p) {
    const b = 0.07;
    p.box(M.porcelain, 0, p.w, 0, 0.12, 0, p.d);
    p.box(M.porcelain, 0, p.w, 0.12, 0.55, 0, b);
    p.box(M.porcelain, 0, p.w, 0.12, 0.55, p.d - b, p.d);
    p.box(M.porcelain, 0, b, 0.12, 0.55, b, p.d - b);
    p.box(M.porcelain, p.w - b, p.w, 0.12, 0.55, b, p.d - b);
  },
  /** Chimneypiece: a tiled surround under a shelf, with its hearth in front */
  fireplace(p, e) {
    const wood = mat((e.color as string | undefined) ?? '#f2f2ef', 0.55);
    const tiles = mat((e.tiles as string | undefined) ?? '#4f6b5c', 0.3);
    const hearth = Math.min(0.35, p.d * 0.6);
    const f = p.d - hearth;
    const [post, c, mouth] = [Math.min(0.14, p.w * 0.1), p.w / 2, Math.min(0.29, p.w * 0.22)];
    p.box(tiles, 0, p.w, 0, 0.03, f, p.d);
    for (const x of [0, p.w - post]) p.box(wood, x, x + post, 0, 1.12, 0, f);
    p.box(wood, post, p.w - post, 0.98, 1.12, 0, f);
    p.box(wood, -0.03, p.w + 0.03, 1.12, 1.17, 0, f + 0.08);
    for (const [a, b] of [[post, c - mouth], [c + mouth, p.w - post]]) p.box(tiles, a, b, 0, 0.98, 0, f - 0.03);
    p.box(tiles, c - mouth, c + mouth, 0.72, 0.98, 0, f - 0.03);
    // The mouth, black with soot, with its grate and some logs
    p.box(M.black, c - mouth, c + mouth, 0, 0.72, 0, 0.02);
    for (let i = 0; i < 7; i++) p.box(M.graphite, c - 0.2 + i * 0.063, c - 0.18 + i * 0.063, 0.1, 0.24, f - 0.05, f - 0.035);
    p.box(M.graphite, c - 0.22, c + 0.22, 0.09, 0.105, 0.03, f - 0.035);
    for (const [y, z] of [[0.15, 0.3], [0.15, 0.7], [0.23, 0.5]]) p.cyl(M.terracotta, 0.04, 0.36, c, y, 0.03 + (f - 0.07) * z).rotation.z = Math.PI / 2;
  },
  shower(p, e) {
    if (e.glass) {
      // Floor-level tray and glass screen hanging from a bar
      p.box(M.graphite, 0, p.w, 0, 0.012, 0, p.d);
      p.cyl(M.steel, 0.055, 0.006, p.w / 2, 0.015, p.d / 2);
      p.box(M.glazing, 0, p.w * 0.52, 0.012, 1.95, p.d - 0.02, p.d - 0.012);
      p.box(M.glazing, p.w * 0.48, p.w, 0.03, 1.95, p.d - 0.04, p.d - 0.032);
      p.cyl(M.steel, 0.012, p.w, p.w / 2, 1.98, p.d - 0.03).rotation.z = Math.PI / 2;
      p.cyl(M.steel, 0.01, 1.15, 0.05, 1.5, p.d * 0.5);
      p.box(M.steel, 0.04, 0.38, 2.06, 2.08, p.d * 0.5 - 0.01, p.d * 0.5 + 0.01);
      p.cyl(M.steel, 0.12, 0.012, 0.38, 2.05, p.d * 0.5);
      return;
    }
    p.box(M.porcelain, 0, p.w, 0, 0.03, 0, p.d);
    p.cyl(M.black, 0.04, 0.006, p.w / 2, 0.033, p.d / 2);
    // Black-framed screen with a sliding leaf
    p.box(M.black, 0, p.w, 1.95, 1.99, p.d - 0.04, p.d);
    for (const x of [0, p.w / 2, p.w - 0.025]) p.box(M.black, x, x + 0.025, 0.03, 1.95, p.d - 0.035, p.d - 0.005);
    p.box(M.glazing, 0.025, p.w - 0.025, 0.03, 1.95, p.d - 0.024, p.d - 0.016);
    p.cyl(M.black, 0.01, 1.1, 0.03, 1.55, p.d * 0.4);
    p.box(M.black, 0.03, 0.4, 2.09, 2.11, p.d * 0.4 - 0.01, p.d * 0.4 + 0.01);
    p.cyl(M.black, 0.12, 0.012, 0.4, 2.08, p.d * 0.4);
  },
  'towel-rail'(p, e) {
    const mat = painted(e.color);
    const [y0, y1] = fixedHeights(e);
    const design = radiatorDesign(e);
    if (design === 'bent') {
      const n = 2 * Math.max(2, Math.round((y1 - y0) / 0.26));
      const step = (y1 - y0 - 0.04) / n;
      const line = new THREE.CurvePath<THREE.Vector3>();
      const at = (x: number, y: number) => new THREE.Vector3(x, y, 0.05);
      const r = step / 2;
      for (let i = 0; i <= n; i++) {
        const y = y0 + 0.02 + i * step;
        const [from, to] = i % 2 ? [p.w - r - 0.02, r + 0.02] : [r + 0.02, p.w - r - 0.02];
        line.add(new THREE.LineCurve3(at(from, y), at(to, y)));
        const s = i % 2 ? -1 : 1;
        if (i < n) line.add(new THREE.CubicBezierCurve3(at(to, y), at(to + s * r * 1.33, y), at(to + s * r * 1.33, y + step), at(to, y + step)));
      }
      p.add(new THREE.TubeGeometry(line as unknown as THREE.Curve<THREE.Vector3>, n * 30, 0.013, 8), mat);
      for (const x of [p.w * 0.25, p.w * 0.75]) for (const k of [1, n - 1]) p.cyl(mat, 0.008, 0.05, x, y0 + 0.02 + k * step, 0.025, true);
      return;
    }
    const bottom = y0 + (y1 - y0) / 6;
    p.box(mat, 0, 0.025, bottom, y1 + 0.05, 0.03, 0.055);
    p.box(mat, p.w - 0.025, p.w, bottom, y1 + 0.05, 0.03, 0.055);
    const flat = design === 'flat-rungs';
    const gap = flat ? 0.1 : 0.055;
    const n = Math.floor((y1 + 0.05 - bottom - 0.03) / gap);
    for (let i = 0; i < n; i++) if (flat || i % 5 !== 4) p.box(mat, 0, p.w, bottom + 0.03 + i * gap, bottom + 0.055 + i * gap + (flat ? 0.04 : 0), flat ? 0.055 : 0.03, flat ? 0.065 : 0.05);
  },
  radiator: heater,
  'vertical-radiator': heater,
  'door-wardrobe'(p, e) {
    const front = p.front(M.white);
    // Hinged doors, with moulding unless `plain`, and a top cupboard from `topCupboard`
    const n = e.leaves as number;
    const height = e.end as number;
    const plinth = 0.09;
    const frame = e.plain ? 0 : 0.05;
    const f = p.d - 0.02;
    const [g, back] = [0.018, f - 0.004];
    hollow(p, front, 0, p.w, 0, height, 0, back);
    p.box(M.plinthOf, 0, p.w, 0, 0.004, f - 0.004, f);
    if (frame) {
      p.box(front, 0, p.w, 0, plinth, f - 0.004, p.d);
      p.box(front, 0, p.w, height - frame, height, f - 0.004, p.d);
      for (const x of [0, p.w - frame]) p.box(front, x, x + frame, plinth, height - frame, f - 0.004, p.d);
    }
    const a = (p.w - 2 * frame) / n;
    const cut = e.topCupboard as number | undefined;
    const rows: [number, number][] = cut ? [[frame ? plinth : 0.04, cut], [cut, height - frame]] : [[0.04, height]];
    const floor = frame ? plinth : 0.04;
    p.box(front, g, p.w - g, floor - g, floor, g, back);
    if (cut) p.box(front, g, p.w - g, cut - g / 2, cut + g / 2, g, back);
    // One compartment for each pair of doors
    for (let i = 0; i < n; i += 2) {
      const [x0, x1] = [i ? frame + i * a + g / 2 : g, i + 2 < n ? frame + (i + 2) * a - g / 2 : p.w - g];
      if (i) p.box(front, x0 - g, x0, floor, height - g, g, back);
      wardrobeInside(p, front, x0, x1, floor, (cut ?? height - g / 2) - g / 2, back - 0.01, i / 2);
      if (cut) storage(p, x0, x1, cut + g / 2, height - g, back - 0.01, i / 2);
    }
    for (const [k, [y0, y1]] of rows.entries())
      for (let i = 0; i < n; i++) p.leaf(i % 2 ? 'right' : 'left', [frame + i * a + 0.003, frame + (i + 1) * a - 0.003, y0 + 0.003, y1 - 0.003], p.d, () => {
        const [x0, x1] = [frame + i * a + 0.003, frame + (i + 1) * a - 0.003];
        p.box(front, x0, x1, y0 + 0.003, y1 - 0.003, f, p.d);
        if (!e.plain) for (const [b, c, q, r] of [[x0 + 0.06, x1 - 0.06, y0 + 0.07, y0 + 0.085], [x0 + 0.06, x1 - 0.06, y1 - 0.085, y1 - 0.07], [x0 + 0.06, x0 + 0.075, y0 + 0.07, y1 - 0.07], [x1 - 0.075, x1 - 0.06, y0 + 0.07, y1 - 0.07]]) p.box(M.plinthOf, b, c, q, r, p.d, p.d + 0.004);
        // Handles, next to the neighbouring leaf
        const x = i % 2 ? x0 + 0.03 : x1 - 0.03;
        const y = k ? y0 + 0.12 : 1.05;
        if (!e.plain) p.box(M.steel, x - 0.007, x + 0.007, y - 0.06, y + 0.06, p.d, p.d + 0.022);
        else if (cut) p.cyl(M.porcelain, 0.016, 0.025, x, y, p.d + 0.012, true);
      });
  },
  'oven-tower'(p) {
    const front = p.front(M.white);
    // Narrow column and, to its right, drawer, oven, microwave and a tall door up to the ceiling
    const s = p.w / 3;
    const f = p.d - 0.02;
    p.box(M.plinthOf, 0, p.w, 0, 0.1, 0, f - 0.04);
    const c = (s + p.w) / 2;
    /** Front with what goes on it */
    const front2 = (x0: number, x1: number, y0: number, y1: number, more = () => {}) => () => {
      p.box(front, x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.002, f, p.d);
      more();
    };
    shelved(p, front, 0, s, 0.1, 0.85, f, 0);
    shelved(p, front, 0, s, 0.85, 1.98, f, 2);
    shelved(p, front, 0, s, 1.98, 2.34, f, 1);
    p.leaf('left', [0.002, s - 0.002, 0.102, 0.848], p.d, front2(0, s, 0.1, 0.85, () => {
      p.box(M.steel, s - 0.05, s - 0.038, 0.55, 0.77, p.d + 0.018, p.d + 0.03);
      for (const y of [0.55, 0.758]) p.box(M.steel, s - 0.05, s - 0.038, y, y + 0.012, p.d, p.d + 0.018);
    }));
    p.leaf('left', [0.002, s - 0.002, 0.852, 1.978], p.d, front2(0, s, 0.85, 1.98));
    p.leaf('up', [0.002, s - 0.002, 1.982, 2.338], p.d, front2(0, s, 1.98, 2.34, () => pull(p, s / 2 - 0.08, s / 2 + 0.08, 2.03, p.d)));
    hollow(p, front, s, p.w, 0.1, 0.555, 0, f);
    drawer(p, front, s + 0.002, p.w - 0.002, 0.102, 0.548, f, p.d, front2(s, p.w, 0.1, 0.55, () => pull(p, c - 0.11, c + 0.11, 0.47, p.d)));
    shelved(p, front, s, p.w, 1.61, 2.34, f, 1);
    p.leaf('left', [s + 0.002, p.w - 0.002, 1.622, 2.338], p.d, front2(s, p.w, 1.62, 2.34, () => pull(p, c - 0.11, c + 0.11, 1.68, p.d)));
    // The microwave opens to the side and the oven, downwards
    for (const [y0, y1, move] of [[0.56, 1.15, 'down'], [1.17, 1.6, 'left']] as const) {
      ovenCavity(p, front, s, p.w, y0 - 0.005, y1 + 0.01 + (move === 'down' ? 0.005 : 0), f);
      p.leaf(move, [s + 0.003, p.w - 0.003, y0, y1], p.d, () => {
        p.box(M.steel, s + 0.003, p.w - 0.003, y0, y1, f, p.d);
        p.box(M.black, s + 0.04, p.w - 0.04, y0 + 0.05, y1 - 0.12, p.d, p.d + 0.004);
        if (move === 'down') p.box(M.steel, s + 0.05, p.w - 0.05, 1.045, 1.06, p.d, p.d + 0.035);
      });
    }
  },
  'folding-table'(p) {
    p.box(M.lightWood, 0, p.w, 0.72, 0.76, 0, p.d);
  },
  'shelf-panel'(p, e) {
    // Wooden panel on the wall, from the table up, and a continuous shelf above that may stick out further
    const [y, g] = [1.26, 0.03];
    p.box(M.lightWood, 0, (e.panel as number | undefined) ?? p.w, 0.7, y, 0, 0.012);
    p.box(M.lightWood, 0, p.w, y, y + g, 0, p.d);
    for (let i = 0; i < ((e.baskets as number | undefined) ?? 0); i++) {
      const x = 0.03 + i * 0.32;
      p.box(M.wicker, x, x + 0.29, y + g, y + g + 0.09, 0.025, p.d - 0.015, 0.01);
      p.box(M.fabric, x - 0.004, x + 0.294, y + g + 0.075, y + g + 0.12, 0.021, p.d - 0.011, 0.01);
    }
  },
  washer(p) {
    const [c, f] = [p.w / 2, p.d - 0.02];
    hollow(p, M.porcelain, 0.005, p.w - 0.005, 0.02, 0.85, 0, f - 0.02);
    drum(p, M.porcelain, 0.005, p.w - 0.005, 0.02, 0.85, f - 0.02, f, [c, 0.42], 0.16);
    p.leaf('left', [c - 0.2, c + 0.2, 0.22, 0.62], p.d + 0.005, () => {
      p.cyl(M.plinthOf, 0.2, 0.025, c, 0.42, f + 0.0125, true);
      p.cyl(M.black, 0.145, 0.029, c, 0.42, f + 0.0145, true);
    });
    p.box(M.black, p.w * 0.55, p.w - 0.06, 0.74, 0.81, p.d - 0.02, p.d - 0.016);
  },
  boiler(p) {
    p.box(M.white, 0, p.w, 1.35, 2.1, 0.02, p.d, 0.015);
    p.cyl(M.white, 0.05, 0.24, p.w / 2, 2.21, p.d / 2);
    for (const x of [0.12, 0.2, 0.28]) p.cyl(M.steel, 0.009, 0.45, x, 1.13, 0.05);
  },
  'wall-hung-basin'(p) {
    const dark = p.front(M.wood);
    hollow(p, M.porcelain, 0, p.w, 0.35, 0.85, 0, p.d - 0.02);
    for (const [y0, y1] of [[0.365, 0.6], [0.605, 0.83]])
      drawer(p, M.porcelain, 0.015, p.w - 0.015, y0, y1, p.d - 0.02, p.d - 0.005, () => p.box(dark, 0.015, p.w - 0.015, y0, y1, p.d - 0.02, p.d - 0.005), p.d - 0.07, 'bathroom');
    p.box(M.porcelain, 0, p.w, 0.835, 0.86, 0, p.d);
    const c = p.w * 0.6;
    p.box(M.plinthOf, c - 0.28, c + 0.28, 0.855, 0.8615, 0.14, p.d - 0.06);
    p.box(M.steel, c - 0.1, c + 0.1, 1.0, 1.06, 0, 0.012);
    p.box(M.steel, c - 0.012, c + 0.012, 1.02, 1.04, 0, 0.18);
    p.box(M.moon, 0.04, p.w - 0.04, 1.2, 1.85, 0.005, 0.02);
  },
  'wall-basin'(p) {
    const s = new THREE.Shape();
    s.moveTo(-p.w / 2, 0);
    s.lineTo(-p.w / 2, -p.d * 0.5);
    s.bezierCurveTo(-p.w / 2, -p.d * 1.15, p.w / 2, -p.d * 1.15, p.w / 2, -p.d * 0.5);
    s.lineTo(p.w / 2, 0);
    p.add(new THREE.ExtrudeGeometry(s, { depth: 0.17, bevelEnabled: false, curveSegments: 20 }), M.porcelain, p.w / 2, 0.68, 0).rotation.x = -Math.PI / 2;
    p.cyl(M.plinthOf, p.w * 0.34, 0.004, p.w / 2, 0.852, p.d * 0.52).scale.z = 0.7;
    p.cyl(M.steel, 0.018, 0.1, p.w / 2, 0.9, 0.08);
    p.box(M.steel, p.w / 2 - 0.01, p.w / 2 + 0.01, 0.92, 0.94, 0.08, 0.2);
    p.cyl(M.steel, 0.02, 0.2, p.w / 2, 0.58, 0.14);
    p.box(M.moon, p.w / 2 - 0.23, p.w / 2 + 0.23, 1.15, 1.8, 0.005, 0.02);
  },
  lattice(p, e) {
    if (e.vertical) {
      // Upright slats from the floor to `end`, such as those that close a staircase
      const slat = mat((e.color as string | undefined) ?? '#a08361', 0.6);
      const [end, n] = [(e.end as number | undefined) ?? 2.3, Math.max(2, Math.round(p.w / 0.11))];
      for (let i = 0; i < n; i++) p.box(slat, ((p.w - 0.035) * i) / (n - 1), ((p.w - 0.035) * i) / (n - 1) + 0.035, 0, end, 0, p.d);
      return;
    }
    for (const x of [0, p.w - 0.05]) p.box(M.graphite, x, x + 0.05, -0.05, 2.45, 0, p.d);
    for (let y = 0.1; y < 2.42; y += 0.075) {
      const l = p.box(M.graphite, 0.05, p.w - 0.05, y, y + 0.055, p.d / 2 - 0.006, p.d / 2 + 0.006);
      l.rotation.x = -0.5;
    }
  },
  // --- Garage ---
  duct(p, e) {
    const [y0, y1] = [2.5, 2.83];
    p.box(M.veneer, 0, p.w, y0, y1, 0.02, p.d);
    // Joints between stretches
    for (let x = 0.03; x < p.w; x += 1.15) p.box(M.veneer, x, x + 0.03, y0 - 0.02, y1, 0, p.d + 0.02);
    const c = e.lattice as number | undefined;
    if (!c) return;
    p.box(M.steel, c - 0.25, c + 0.25, y0 + 0.06, y1 - 0.05, p.d, p.d + 0.012);
    for (let i = 0; i < 9; i++) p.box(M.black, c - 0.22 + i * 0.05, c - 0.2 + i * 0.05, y0 + 0.08, y1 - 0.07, p.d + 0.012, p.d + 0.014);
  },
  'light-tube'(p) {
    p.box(M.white, 0, p.w, 2.8, 2.85, 0.02, p.d - 0.02);
    p.cyl(M.tube, 0.018, p.w - 0.06, p.w / 2, 2.78, p.d / 2).rotation.z = Math.PI / 2;
    for (const x of [0, p.w - 0.03]) p.box(M.white, x, x + 0.03, 2.755, 2.82, p.d / 2 - 0.02, p.d / 2 + 0.02);
  },
  'gate-motor'(p) {
    const c = p.w / 2;
    p.box(M.graphite, c - 0.02, c + 0.02, 2.56, 2.6, 0.2, p.d);
    p.box(M.white, c - 0.12, c + 0.12, 2.52, 2.65, 0, 0.42, 0.04);
    p.box(std('#b8322c'), c - 0.1, c + 0.1, 2.505, 2.525, 0.05, 0.36, 0.008);
    for (const z of [0.25, 1.6, 3]) p.box(M.graphite, c - 0.015, c + 0.015, 2.6, 2.85, z, z + 0.03);
    // Emergency pull
    p.cyl(std('#c0392b'), 0.004, 0.35, c, 2.38, 1.7);
    p.cyl(std('#c0392b'), 0.016, 0.05, c, 2.19, 1.7);
  },
  sensor(p) {
    p.cyl(M.white, 0.06, 0.05, p.w / 2, 2.825, p.d / 2);
    p.cyl(M.plinthOf, 0.035, 0.02, p.w / 2, 2.79, p.d / 2);
  },
  downpipe(p) {
    p.cyl(M.graphite, 0.05, p.w, p.w / 2, 2.72, p.d / 2).rotation.z = Math.PI / 2;
    for (const x of [0.05, p.w * 0.6]) p.cyl(M.graphite, 0.062, 0.12, x, 2.79, p.d / 2);
  },
  stripes(p) {
    const g = 0.08;
    const b = std('#d8d7d2', 0.9);
    for (const x of [0, p.w - g]) p.box(b, x, x + g, 0.001, 0.003, 0, p.d);
    p.box(b, g, p.w - g, 0.001, 0.003, 0, g);
  },
  'charging-cable'(p) {
    const c = p.w / 2;
    for (let i = 0; i < 4; i++) p.add(new THREE.TorusGeometry(0.19 - i * 0.008, 0.009, 8, 40), M.black, c + (i % 2) * 0.01, 1.12 - i * 0.006, 0.02 + i * 0.013);
    p.box(M.black, c - 0.05, c + 0.05, 1.29, 1.33, 0, 0.08, 0.01);
    p.box(M.graphite, c - 0.03, c + 0.03, 1.08, 1.28, 0.05, 0.1, 0.02);
  },
  'car-charger'(p) {
    p.box(M.white, 0, 0.18, 1.3, 1.5, 0, 0.09, 0.03);
    p.box(M.plinthOf, 0.26, 0.48, 1.36, 1.58, 0, 0.11, 0.015);
    p.box(std('#4a86b8', 0.2), 0.28, 0.46, 1.42, 1.53, 0.11, 0.114);
    p.box(M.graphite, 0.35, 0.375, 1.58, 2.5, 0, 0.025);
    p.box(M.graphite, 0.35, 0.375, 0.05, 1.36, 0, 0.025);
  },
  stairs(p, e) {
    flights(p, e);
    railing(p, e);
  },
  /** Between two levels of a floor: solid treads, from its front up to its back */
  steps(p, e) {
    const [rise, risers] = [e.rise as number, e.risers as number];
    const [tread, r, body] = [p.d / Math.max(1, risers - 1), rise / risers, std(typeof e.color === 'string' ? e.color : '#efece4', 0.8)];
    const top = p.floor(M.oak);
    for (let i = 0; i < risers - 1; i++) {
      const [far, near, y] = [p.d - (i + 1) * tread, p.d - i * tread, (i + 1) * r];
      p.box(body, 0, p.w, 0, y - 0.03, far, near);
      p.box(top, 0, p.w, y - 0.03, y, far, near);
    }
  },
  stairwell(p, e) {
    // The thickness of the floor, seen from the hole
    const gap = (e.gap as number | undefined) ?? 0.3;
    const { outline } = localStairs(e);
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      p.add(new THREE.BoxGeometry(l, gap + 0.01, 0.012), M.white, (a[0] + b[0]) / 2, -gap / 2 - 0.006, (a[1] + b[1]) / 2).rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
    // The first steps down, for when the floor below is not on show
    const below = new Piece(p.w, p.d);
    below.g.name = BELOW;
    below.g.position.y = -localStairs(e).rise;
    flights(below, e, localStairs(e).rise * 0.55);
    p.g.add(below.g);
    railing(p, e);
  },
  alarm(p) {
    p.box(std('#8e2a22'), 0, p.w, 1.85, 1.97, 0, p.d, 0.008);
    p.box(M.black, 0.025, p.w - 0.025, 1.875, 1.945, p.d, p.d + 0.003);
  },
};

/** Part of a stairwell that is only drawn when its floor is on its own */
export const BELOW = 'below';

/** Steps of a staircase and what holds them; `from`: only those within that distance of the top */
function flights(p: Piece, e: Fixture, from = Infinity) {
  const s = localStairs(e);
  const body = std(typeof e.color === 'string' ? e.color : '#efece4', 0.8);
  const steps = p.floor(M.oak);
  const flat = (outline: Point[], y0: number, y1: number, mat: THREE.Material) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false });
    p.add(g.rotateX(-Math.PI / 2).translate(0, y0, 0), mat);
  };
  const r = s.rise / (s.treads.length + 1);
  for (const { outline, y } of s.treads) {
    if (y < s.rise - from) continue;
    flat(outline, y - 0.03, y, steps);
    // Under a spiral one, only the riser; the others are a solid flight that leaves the floor free below
    flat(outline, Math.max(0, y - (e.shape === 'spiral' ? 0.07 : r + FLIGHT)), y - 0.03, body);
  }
  if (e.shape !== 'spiral') return;
  const [foot, end] = [Math.max(0, s.rise - from), s.rise + 0.9];
  p.cyl(M.steel, 0.05, end - foot, p.w / 2, (foot + end) / 2, p.d / 2);
}

/** Railing along the sides in the air, of the design chosen for these stairs */
function railing(p: Piece, e: Fixture) {
  const look = e.railing as RailingLook | undefined;
  const design = railingDesign(look, true);
  const main = std(railingColor(look, true), look?.color || design === 'balusters' || design === 'parapet' ? 0.6 : 0.5, !look?.color && design !== 'balusters' && design !== 'parapet' ? 0.4 : 0);
  drawRailing(design, joined((e.sides ?? []) as Run[]), 0.95, { main, rail: M.oak, panel: main, glass: M.glazing, steel: M.steel }, (g, mat) => p.add(g, mat), { stairs: true });
}

/** `dressed`: the materials chosen for each room */
export function equip(list: Fixture[], dress: (room: string) => Dressed = () => ({}), floor?: (room: string) => THREE.Material): THREE.Group {
  const group = new THREE.Group();
  for (const e of list) {
    const [x0, z0, x1, z1] = e.rect;
    const side = e.front === 'E' || e.front === 'W';
    const w = side ? z1 - z0 : x1 - x0;
    const d = side ? x1 - x0 : z1 - z0;
    const create = CATALOG[e.type];
    if (!create) throw new Error(`Unknown type of fixture: ${e.type}`);
    const selected: Dressed = { ...dress(e.room), ...((e.type === 'stairs' || e.type === 'steps') && floor && { floor: floor(e.room) }) };
    const p = new Piece(w, d, selected);
    create(p, e);
    const led = e.led ? ledForFixture(e) : undefined;
    if (led === 'under') drawUnder(p, UNDERSIDE);
    else if (led) drawInside(p, insideFixture(e, w, d));
    for (const o of p.g.children.flatMap((q) => (leafOf(q) ? q.children : q))) if (o instanceof THREE.Mesh && o.material.map && Object.values(selected).includes(o.material)) projectOnto(o);
    p.g.name = e.id;
    p.g.rotation.y = TURN[e.front];
    const [px, pz] = { S: [x0, z0], N: [x1, z1], E: [x0, z1], W: [x1, z0] }[e.front];
    p.g.position.set(px, 0, pz);
    group.add(p.g);
  }
  return group;
}
