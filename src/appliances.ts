import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { coldDoor, coldRoom, dishCavity, drawer, drum, hollow, ovenCavity, SOOT } from './inside';
import { M, ownColor, ownTop, type Piece } from './fixtures';
import { mat } from './paint';
import type { Constructor } from './furniture';
import type { Furniture, MicrowaveFace } from './types';

/** Painted sheet, or brushed steel if the piece says `steel` */
const coat = (m: Furniture) => (m.steel ? mat(m.color!, 0.34, 0.55) : mat(m.color!, 0.3));
/** Edge of the opening of a rounded fridge */
const RIM = 0.06;
const DARK_GLASS = mat('#1c1f22', 0.08);
const SEAL = mat('#3a3c3f', 0.8);

/** Where the body ends and the doors start. The plinth stands back. */
function base(p: Piece, plinth = 0.05) {
  const door = p.d - 0.055;
  p.box(M.black, 0.02, p.w - 0.02, 0, plinth + 0.002, 0.02, door - 0.03);
  return door;
}
/** Dark line around an opening, behind its door */
function seal(p: Piece, x0: number, x1: number, y0: number, y1: number, door: number) {
  const [t, z0, z1] = [0.014, door - 0.007, door + 0.001];
  // Set back from the sides, and up to the edge between two doors
  const [a, b] = [x0 ? x0 : 0.006, x1 < p.w ? x1 : p.w - 0.006];
  for (const x of [a, b - t]) p.box(SEAL, x, x + t, y0 + 0.001, y1 - 0.001, z0, z1);
  for (const y of [y0 + 0.001, y1 - t - 0.001]) p.box(SEAL, a + t, b - t, y, y + t, z0, z1);
}
/** Compartment of a fridge between those limits, with its door and what `more` adds to it */
function cold(p: Piece, c: THREE.Material, [x0, x1, y0, y1]: [number, number, number, number], [door, front]: [number, number], hinge: 'left' | 'right', frozen: boolean, more: () => void) {
  coldRoom(p, c, x0, x1, y0, y1, door - 0.006, frozen);
  seal(p, x0, x1, y0, y1, door);
  const [a, b, low, high] = [x0 + 0.002, x1 - 0.002, y0 + 0.002, y1 - 0.003];
  p.leaf(hinge, [a, b, low, high], front, () => {
    p.box(c, a, b, low, high, door, front, 0.008);
    coldDoor(p, a, b, low, high, door + 0.001, frozen);
    more();
  });
}

/** Upright bar handle standing off a door that ends at z */
function handle(p: Piece, x: number, y0: number, y1: number, z: number) {
  bar(p, M.steel, [x, y0, z + 0.028], [x, y1, z + 0.028], 0.008);
  for (const y of [y0 + 0.04, y1 - 0.04]) bar(p, M.steel, [x, y, z], [x, y, z + 0.028], 0.006);
}
/** The same, lying */
function rail(p: Piece, x0: number, x1: number, y: number, z: number) {
  bar(p, M.steel, [x0, y, z + 0.028], [x1, y, z + 0.028], 0.008);
  for (const x of [x0 + 0.04, x1 - 0.04]) bar(p, M.steel, [x, y, z], [x, y, z + 0.028], 0.006);
}
const knob = (p: Piece, x: number, y: number, z: number, r = 0.018) => {
  p.cyl(M.steel, r, 0.024, x, y, z + 0.012, true);
  p.box(M.black, x - 0.002, x + 0.002, y, y + r * 0.8, z + 0.024, z + 0.0255);
};

/** Refrigerators by design. They open with the hinges on the left; the other side is chosen with `mirror`. The handles stand out within the depth. */
export const REFRIGERATORS: Record<string, Constructor> = {
  /** Freezer below and fridge above */
  combi(p, m, h) {
    const c = coat(m);
    const door = base(p);
    const front = p.d - 0.036;
    const split = 0.05 + (h - 0.05) * 0.35;
    cold(p, c, [0, p.w, 0.05, split], [door, front], 'left', true, () => handle(p, p.w - 0.05, split - 0.42, split - 0.06, front));
    cold(p, c, [0, p.w, split, h], [door, front], 'left', false, () => handle(p, p.w - 0.05, split + 0.06, split + 0.62, front));
  },
  /** Two tall doors, with ice and water in the narrow one */
  american(p, m, h) {
    const c = coat(m);
    const door = base(p);
    const front = p.d - 0.036;
    const split = p.w * 0.43;
    cold(p, c, [split, p.w, 0.05, h], [door, front], 'right', false, () => handle(p, split + 0.04, h * 0.32, h * 0.86, front));
    cold(p, c, [0, split, 0.05, h], [door, front], 'left', true, () => {
      handle(p, split - 0.04, h * 0.32, h * 0.86, front);
      const [x0, x1] = [split * 0.2, split * 0.2 + 0.19];
      p.box(M.black, x0, x1, h * 0.53, h * 0.73, front - 0.002, front + 0.003, 0.002);
      p.box(mat('#4a4d50', 0.6), x0 + 0.02, x1 - 0.02, h * 0.54, h * 0.65, front, front + 0.0045);
      p.box(M.steel, (x0 + x1) / 2 - 0.015, (x0 + x1) / 2 + 0.015, h * 0.61, h * 0.65, front, front + 0.012, 0.002);
      p.box(mat('#9fc4d4', 0.3), x0 + 0.05, x1 - 0.05, h * 0.68, h * 0.705, front, front + 0.004);
    });
  },
  /** Rounded corners, bulging door and chromed details, as in the fifties */
  retro(p, m, h) {
    const c = coat(m);
    const chrome = mat('#d5d8d9', 0.16, 0.85);
    const feet = 0.07;
    const door = p.d - 0.12;
    const front = p.d - 0.036;
    const r = 0.075;
    for (const x of [0.07, p.w - 0.07]) for (const z of [0.08, door - 0.05]) p.cyl(chrome, 0.018, feet, x, feet / 2, z);
    // Rounded seen from the front, and a little on the edges of the door
    const slab = (y0: number, y1: number, z0: number, z1: number, edge: number, material: THREE.Material, inset = 0, open = false) => {
      const [w, k] = [p.w / 2 - inset, (y1 - y0) / 2];
      const q = Math.min(r, w, k) - inset;
      const s = new THREE.Shape();
      s.moveTo(-w + q, -k).lineTo(w - q, -k).quadraticCurveTo(w, -k, w, -k + q).lineTo(w, k - q).quadraticCurveTo(w, k, w - q, k).lineTo(-w + q, k).quadraticCurveTo(-w, k, -w, k - q).lineTo(-w, -k + q).quadraticCurveTo(-w, -k, -w + q, -k);
      if (open) s.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => new THREE.Vector2(a * (p.w / 2 - RIM), b * ((h - feet) / 2 - RIM)))));
      const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 5, curveSegments: 10 });
      return p.add(g, material, p.w / 2, (y0 + y1) / 2, z0 + edge);
    };
    slab(feet, h, 0, 0.028, 0.012, c);
    slab(feet, h, 0.014, door - 0.004, 0.012, c, 0, true);
    slab(feet + 0.006, h - 0.006, door - 0.006, door + 0.004, 0.001, SEAL, 0.01, true);
    // It goes inside the hole of the body
    const [x0, x1, y0, y1] = [RIM + 0.001 - 0.035, p.w - RIM - 0.001 + 0.035, feet + RIM + 0.001 - 0.035, h - RIM - 0.001 + 0.035];
    coldRoom(p, c, x0, x1, y0, y1, door - 0.012);
    p.leaf('left', [0, p.w, feet, h], front, () => {
      slab(feet, h, door + 0.002, front, 0.032, c);
      coldDoor(p, 0.03, p.w - 0.03, feet + 0.03, h - 0.03, door + 0.002);
      rail(p, p.w - 0.2, p.w - 0.05, h * 0.62, front - 0.008);
      p.box(chrome, p.w * 0.12, p.w * 0.42, h * 0.845, h * 0.845 + 0.012, front - 0.002, front + 0.004, 0.003);
    });
  },
  /** To go under a worktop, or on its own with things on top */
  low(p, m, h) {
    const c = coat(m);
    const door = base(p, 0.045);
    const front = p.d - 0.02;
    p.box(c, 0, p.w, h - 0.025, h, 0, p.d - 0.01, 0.006);
    // A finger grip instead of a handle
    cold(p, c, [0, p.w, 0.045, h - 0.026], [door, front], 'left', false, () => p.box(M.black, p.w * 0.6, p.w - 0.04, h - 0.062, h - 0.046, front - 0.004, front + 0.001));
  },
  /** Glass door and bottles lying on their racks */
  wine(p, m, h) {
    const c = coat(m);
    const feet = 0.05;
    const door = p.d - 0.055;
    const front = p.d - 0.036;
    const g = 0.03;
    p.box(M.black, 0.02, p.w - 0.02, 0, feet, 0.02, door - 0.03);
    for (const x of [0, p.w - g]) p.box(c, x, x + g, feet, h, 0, door - 0.004);
    for (const y of [feet, h - g]) p.box(c, g, p.w - g, y, y + g, 0, door - 0.004);
    p.box(SOOT, g, p.w - g, feet + g, h - g, 0, 0.02);
    const e = 0.035;
    p.leaf('left', [0.002, p.w - 0.002, feet, h], front, () => {
      for (const x of [0.002, p.w - e - 0.002]) p.box(c, x, x + e, feet, h, door, front, 0.004);
      for (const y of [feet, h - e]) p.box(c, e, p.w - e, y, y + e, door, front, 0.004);
      p.box(M.glazing, e, p.w - e, feet + e, h - e, door + 0.006, door + 0.012);
      handle(p, p.w - 0.022, h * 0.42, h * 0.72, front);
    });
    const racks = Math.max(3, Math.round((h - 0.2) / 0.16));
    const step = (h - feet - 2 * g) / racks;
    const across = Math.max(2, Math.floor((p.w - 2 * g - 0.02) / 0.098));
    const glass = [mat('#2f3b2c', 0.25), mat('#40201f', 0.25), mat('#7d7a4a', 0.25)];
    const wood = mat('#a9845a', 0.6);
    for (let i = 0; i < racks; i++) {
      const y = feet + g + i * step;
      p.box(wood, g, p.w - g, y + 0.012, y + 0.03, door - 0.05, door - 0.03);
      for (let k = 0; k < across; k++) {
        const x = g + ((k + 0.5) * (p.w - 2 * g)) / across;
        const which = glass[i < racks * 0.6 ? (i * 3 + k) % 5 === 0 ? 1 : 0 : 2];
        p.cyl(which, 0.036, 0.2, x, y + 0.068, door - 0.2, true);
        p.cyl(which, 0.014, 0.09, x, y + 0.068, door - 0.06, true);
      }
    }
  },
};

export const dishwasher: Constructor = (p, m, h) => {
  const c = coat(m);
  const door = base(p, 0.08);
  dishCavity(p, c, 0, p.w, 0.08, h - 0.022, door - 0.006);
  seal(p, 0, p.w, 0.08, h - 0.022, door);
  const front = p.d - 0.036;
  p.box(c, 0, p.w, h - 0.021, h, 0, front + 0.004, 0.005);
  const panel = h - 0.13;
  p.leaf('down', [0.002, p.w - 0.002, 0.084, h - 0.025], front, () => {
    p.box(c, 0.002, p.w - 0.002, 0.084, panel - 0.003, door, front, 0.006);
    p.box(c, 0.002, p.w - 0.002, panel, h - 0.025, door, front, 0.006);
    p.box(M.black, p.w / 2 - 0.05, p.w / 2 + 0.05, panel + 0.03, panel + 0.07, front - 0.001, front + 0.002);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.cyl(M.steel, 0.007, 0.004, p.w / 2 + s * (0.1 + i * 0.035), panel + 0.05, front + 0.001, true);
    rail(p, p.w * 0.14, p.w * 0.86, panel - 0.05, front);
  });
};

/** Oven with its glass door, which opens downwards */
function oven(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number) {
  const front = p.d - 0.036;
  ovenCavity(p, c, 0, p.w, y0 - 0.002, y1 + 0.002, z - 0.006);
  seal(p, 0, p.w, y0 - 0.002, y1 + 0.002, z);
  p.leaf('down', [x0, x1, y0, y1], front, () => {
    p.box(c, x0, x1, y0, y1, z, front, 0.006);
    // The glass is seen from both sides
    for (const [a, b] of [[z - 0.0015, z + 0.002], [front - 0.002, front + 0.0015]]) p.box(DARK_GLASS, x0 + 0.05, x1 - 0.05, y0 + 0.07, y1 - 0.11, a, b, 0.001);
    rail(p, x0 + 0.05, x1 - 0.05, y1 - 0.045, front);
  });
}

/** Outlines of the four rings of a glass hob of depth `d` */
function rings(p: Piece, y: number, d: number) {
  const ring = mat('#8b8f92', 0.5);
  const fits = Math.min(1, p.w / 0.56, d / 0.52);
  for (const [x, z, r] of [[0.27, 0.27, 0.075], [0.73, 0.27, 0.095], [0.27, 0.7, 0.095], [0.73, 0.7, 0.075]]) {
    const o = p.add(new THREE.RingGeometry(r * fits - 0.004, r * fits, 40), ring, p.w * x, y + 0.0008, d * z);
    o.rotation.x = -Math.PI / 2;
  }
}

/** Gas burners on a top of depth `d`, under two or three iron grates side by side. With three, a large one in the middle. */
function gas(p: Piece, top: number, h: number, d: number, grates: 2 | 3) {
  const iron = mat('#232425', 0.7);
  const burner = (x: number, z: number, r: number) => {
    p.cyl(M.steel, r * 1.25, 0.008, x, top + 0.004, z);
    p.cyl(iron, r, 0.012, x, top + 0.014, z);
  };
  const [back, near] = [d * 0.28, d * 0.72];
  const each = (p.w - 0.04) / grates;
  for (let i = 0; i < grates; i++) {
    const [x0, x1] = [0.02 + i * each + 0.005, 0.02 + (i + 1) * each - 0.005];
    const [z0, z1] = [0.05, d - 0.045];
    const [y0, y1] = [top + 0.028, h];
    const middle = grates === 3 && i === 1;
    if (middle) burner(p.w / 2, d / 2, 0.06);
    else for (const z of [back, near]) burner((x0 + x1) / 2, z, 0.036);
    for (const z of [z0, z1 - 0.012]) p.box(iron, x0, x1, y0, y1, z, z + 0.012);
    for (const x of [x0, (x0 + x1) / 2 - 0.006, x1 - 0.012]) p.box(iron, x, x + 0.012, y0, y1, z0, z1);
    for (const z of middle ? [d / 2 - 0.006] : [back - 0.006, near - 0.006]) p.box(iron, x0, x1, y0, y1, z, z + 0.012);
    for (const x of [x0, x1 - 0.012]) for (const z of [z0, z1 - 0.012]) p.box(iron, x, x + 0.012, top, y0, z, z + 0.012);
  }
}

/** Cookers with their oven, by design */
export const COOKERS: Record<string, Constructor> = {
  /** Glass hob with four rings */
  single(p, m, h) {
    const c = coat(m);
    const door = base(p, 0.06);
    const front = p.d - 0.036;
    p.box(DARK_GLASS, 0, p.w, h - 0.012, h, 0, front + 0.006, 0.004);
    rings(p, h, front);
    const panel = h - 0.115;
    p.box(c, 0, p.w, panel - 0.002, h - 0.012, 0, door);
    p.box(c, 0.002, p.w - 0.002, panel, h - 0.014, door, front, 0.005);
    for (const x of [0.12, 0.24, 0.76, 0.88]) knob(p, p.w * x, panel + 0.05, front);
    p.box(M.black, p.w / 2 - 0.045, p.w / 2 + 0.045, panel + 0.032, panel + 0.068, front - 0.001, front + 0.002);
    const low = 0.2;
    hollow(p, c, 0, p.w, 0.06, low + 0.003, 0, door - 0.006);
    drawer(p, c, 0.002, p.w - 0.002, 0.064, low, door, front, () => p.box(c, 0.002, p.w - 0.002, 0.064, low, door, front, 0.006));
    oven(p, c, 0.002, p.w - 0.002, low + 0.005, panel - 0.004, door);
  },
  /** Wide, with five gas burners under iron grates and a wide oven */
  wide(p, m, h) {
    const c = coat(m);
    const top = h - 0.042;
    const door = base(p, 0.1);
    const front = p.d - 0.036;
    for (const x of [0.05, p.w - 0.05]) p.cyl(M.steel, 0.02, 0.1, x, 0.05, door - 0.04);
    p.box(M.steel, 0, p.w, top - 0.02, top, 0, front + 0.006, 0.004);
    gas(p, top, h, front, 3);
    const panel = top - 0.125;
    p.box(c, 0, p.w, panel - 0.002, top - 0.002, 0, door);
    p.box(c, 0.002, p.w - 0.002, panel, top - 0.022, door, front, 0.005);
    for (let i = 0; i < 7; i++) knob(p, p.w * (0.11 + i * 0.13), panel + 0.052, front, 0.021);
    oven(p, c, 0.002, p.w - 0.002, 0.104, panel - 0.004, door);
  },
};

/** Appliances that can also go behind the fronts of a kitchen: they say so with `integrated`, and `top` is the colour of their worktop */
const INTEGRABLE = new Set(['refrigerator:combi', 'refrigerator:low', 'dishwasher', 'washing-machine', 'dryer', 'microwave']);
export const canIntegrate = (m: Furniture) => !m.shape && INTEGRABLE.has(m.design ? `${m.type}:${m.design}` : m.type);
/** The colours there are for the front of a built-in microwave */
export const FACES: MicrowaveFace[] = ['black', 'steel', 'white'];
/** Whether it is a built-in microwave whose front can be chosen. Those built in before there was a choice have none. */
export const hasFace = (m: Furniture) => !m.shape && ((m.type === 'kitchen-wall' && m.design === 'microwave') || (m.type === 'microwave' && !!m.integrated && !!m.face));

/** Plinth and, if it has one, worktop of a kitchen unit of the same make as the fixed ones. Returns where its body and its fronts end. */
function unit(p: Piece, m: Furniture, h: number, worktop: boolean) {
  p.box(M.plinthOf, 0, p.w, 0, 0.1, 0, p.d - 0.06);
  if (worktop) p.box(ownTop(p, m, mat('#39332f', 0.35)), 0, p.w, h - 0.03, h, 0, p.d);
  const body = worktop ? h - 0.03 : h;
  return { c: ownColor(p, m, 0.3), f0: p.d - 0.03, f1: p.d - 0.01, body, top: worktop ? body - 0.03 : h };
}
/** What is seen of an appliance behind the fronts of a kitchen */
export const integrated: Constructor = (p, m, h) => {
  const tall = m.design === 'combi';
  const { c, f0, f1, body, top } = unit(p, m, h, !tall);
  const [x0, x1] = [0.003, p.w - 0.003];
  if (m.type === 'dishwasher') {
    dishCavity(p, c, 0, p.w, 0.1, body, f0 - 0.002);
    return p.leaf('down', [x0, x1, 0.1, top], f1, () => {
      p.box(c, x0, x1, 0.1, top, f0, f1);
      p.box(M.steel, x0 + 0.02, x1 - 0.02, 0.12, top - 0.02, f0 - 0.0015, f0);
    });
  }
  if (m.type === 'washing-machine' || m.type === 'dryer') {
    // The machine stands back behind the front
    hollow(p, c, 0, p.w, 0.1, body, 0, f0 - 0.002);
    const y = (0.1 + body) / 2;
    drum(p, M.porcelain, 0.02, p.w - 0.02, 0.12, body - 0.02, f0 - 0.07, f0 - 0.055, [p.w / 2, y], Math.min(0.165, p.w * 0.28));
    p.box(M.black, p.w * 0.6, p.w - 0.06, body - 0.09, body - 0.05, f0 - 0.055, f0 - 0.053);
    return p.leaf('left', [x0, x1, 0.1, top], f1, () => p.box(c, x0, x1, 0.1, top, f0, f1));
  }
  const split = 0.1 + (h - 0.1) * 0.35;
  const rooms: [number, number, number, boolean][] = tall ? [[0.1, split, split - 0.003, true], [split, h, h, false]] : [[0.1, body, top, false]];
  for (const [y0, y1, high, frozen] of rooms) {
    coldRoom(p, c, 0, p.w, y0, y1, f0 - 0.002, frozen);
    p.leaf('left', [x0, x1, y0, high], f1, () => {
      p.box(c, x0, x1, y0, high, f0, f1);
      coldDoor(p, x0, x1, y0, high, f0, frozen);
    });
  }
};

/** Oven in a kitchen unit, with a drawer below and a worktop where a hob can go */
export const ovenUnit: Constructor = (p, m, h) => {
  const { c, f0, f1: z, body, top } = unit(p, m, h, true);
  const [x0, x1] = [0.004, p.w - 0.004];
  const [low, panel] = [0.235, top - 0.1];
  hollow(p, c, 0, p.w, 0.1, low + 0.003, 0, f0 - 0.002);
  drawer(p, c, x0, x1, 0.1, low, f0, z, () => p.box(c, x0, x1, 0.1, low, f0, z));
  ovenCavity(p, c, 0, p.w, low + 0.003, panel, f0 - 0.002);
  p.leaf('down', [x0, x1, low + 0.005, panel - 0.003], z, () => {
    p.box(DARK_GLASS, x0, x1, low + 0.005, panel - 0.003, f0, z, 0.003);
    p.box(mat('#0f1113', 0.3), x0 + 0.07, x1 - 0.07, 0.31, panel - 0.1, z - 0.001, z + 0.0008);
    p.box(M.steel, x0 + 0.05, x1 - 0.05, panel - 0.05, panel - 0.037, z, z + 0.01, 0.003);
  });
  p.box(c, 0, p.w, panel, body, 0, f0);
  p.box(M.steel, x0, x1, panel, top, f0, z, 0.003);
  p.box(M.black, p.w / 2 - 0.055, p.w / 2 + 0.055, panel + 0.03, panel + 0.07, z - 0.001, z + 0.001);
  for (const x of [0.17, 0.83]) p.cyl(M.steel, 0.019, 0.01, p.w * x, panel + 0.05, z + 0.005, true);
};

/** Hobs that rest on a worktop, by design */
export const HOBS: Record<string, Constructor> = {
  glass(p, m, h) {
    p.box(mat(m.color!, 0.08), 0, p.w, 0, h, 0, p.d, 0.003);
    rings(p, h, p.d - 0.03);
    // Touch controls at the front edge
    const mark = mat('#c9cccd', 0.5);
    for (let i = -3; i <= 3; i++) p.box(mark, p.w / 2 + i * 0.03 - 0.004, p.w / 2 + i * 0.03 + 0.004, h, h + 0.0006, p.d - 0.03, p.d - 0.022);
  },
  gas(p, m, h) {
    const top = Math.min(0.012, h / 3);
    p.box(coat(m), 0, p.w, 0, top, 0, p.d, 0.003);
    const wide = p.w > 0.7;
    gas(p, top, h, p.d - 0.06, wide ? 3 : 2);
    const n = wide ? 5 : 4;
    for (let i = 0; i < n; i++) p.cyl(M.black, 0.016, 0.02, p.w / 2 + (i - (n - 1) / 2) * 0.06, top + 0.01, p.d - 0.045);
  },
};

/** Canopy of a hood that slopes from `y1` to a duct, and the lip with its filters below */
function canopy(p: Piece, c: THREE.Material, h: number, z: number, duct: [number, number]) {
  const lip = 0.05;
  const slope = Math.min(0.2, h * 0.3);
  p.box(c, 0, p.w, 0, lip, 0, p.d, 0.003);
  for (const i of [0, 1]) p.box(M.graphite, 0.04 + i * (p.w / 2 - 0.03), p.w / 2 - 0.01 + i * (p.w / 2 - 0.03), -0.0015, 0.004, 0.05, p.d - 0.09);
  // Four slopes from the lip to the duct
  const [a, b] = [[0.004, 0.004, p.w - 0.004, p.d - 0.004], [p.w / 2 - duct[0] / 2, z - duct[1] / 2, p.w / 2 + duct[0] / 2, z + duct[1] / 2]];
  const corners = ([x0, z0, x1, z1]: number[], y: number) => [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
  const [low, high] = [corners(a, lip), corners(b, lip + slope)];
  const points: number[] = [];
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    points.push(...low[i], ...low[k], ...high[k], ...low[i], ...high[k], ...high[i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((points.length / 3) * 2).fill(0), 2));
  g.computeVertexNormals();
  p.add(g, c);
  p.box(c, b[0], b[2], lip + slope - 0.002, h, b[1], b[3], 0.002);
  for (let i = 0; i < 4; i++) p.cyl(M.black, 0.006, 0.004, p.w / 2 - 0.045 + i * 0.03, lip / 2, p.d + 0.0005, true);
}

/** Hood with a chimney against the wall */
export const wallHood: Constructor = (p, m, h) => canopy(p, coat(m), h, 0.14, [0.26, 0.28]);
/** Flat hood that hangs from the ceiling over an island */
export const islandHood: Constructor = (p, m, h) => {
  const c = coat(m);
  const [x, z] = [p.w / 2, p.d / 2];
  p.box(c, 0, p.w, 0, 0.055, 0, p.d, 0.004);
  p.box(M.graphite, 0.06, p.w - 0.06, -0.0015, 0.004, 0.06, p.d - 0.06);
  p.box(c, x - p.w * 0.29, x + p.w * 0.29, 0.054, 0.14, z - p.d * 0.29, z + p.d * 0.29, 0.004);
  p.cyl(c, 0.095, h - 0.139, x, (h + 0.139) / 2, z);
  p.cyl(c, 0.125, 0.025, x, h - 0.0125, z);
  for (let i = 0; i < 4; i++) p.cyl(M.black, 0.006, 0.004, x - 0.045 + i * 0.03, 0.0275, p.d + 0.0005, true);
};
