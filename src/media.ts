import * as THREE from 'three';
import { picture } from './computing';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { mat } from './paint';
import { board, rod } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const DARK = mat('#17181a', 0.5);
const CLOTH = mat('#26282b', 0.95);
const LED = mat('#7fd6a3', 0.4);

/** Usual screens, in inches */
export const INCHES = [32, 43, 50, 55, 65, 75, 85];
/** Width and height of a television without its feet */
const panel = (inches: number): [number, number] => [inches * 0.02214 + 0.012, inches * 0.01245 + 0.025];
/** Height of the feet of the one that stands on a unit, and of the middle of the one on a tripod */
const FEET = 0.07;
const EYES = 1.08;
/** Roller of a screen that comes down from the ceiling, and black cloth above the picture */
const [CASE, DROP] = [0.08, 0.3];
const isProjection = (m: Pick<Furniture, 'type'>) => m.type === 'projection-screen';
const PROJECTED = [80, 92, 100, 110, 120];
/** The sizes on offer of what has a screen, or null */
export const inchesOf = (m: Furniture) => (m.model ? null : isProjection(m) ? PROJECTED : m.type === 'television' ? INCHES : null);
export const diagonal = (m: Furniture) => Math.round((m.size[0] - (isProjection(m) ? 0.12 : 0.012)) / 0.02214);
/** What a screen takes up with those inches */
export function screenSize(m: Furniture, inches: number): Furniture['size'] {
  const mm = (n: number) => Math.round(n * 1000) / 1000;
  const [w, h] = panel(inches);
  if (isProjection(m)) return [mm(w + 0.108), m.size[1], mm(inches * 0.01245 + CASE + DROP + 0.04)];
  return [mm(w), m.size[1], mm(m.design === 'tripod' ? EYES + h / 2 : h + (m.feet ? FEET : 0))];
}

/** Flat screen from y0 to y1, with its front at z1 */
function screen(p: Piece, m: Furniture, y0: number, y1: number, z0: number, z1: number) {
  const c = mat(m.color!, 0.45);
  p.box(c, 0, p.w, y0, y1, z1 - 0.022, z1 - 0.001, 0.004);
  // Thicker below, where the electronics are
  p.box(c, p.w * 0.14, p.w * 0.86, y0 + 0.03, y0 + (y1 - y0) * 0.55, z0, z1 - 0.02, 0.006);
  p.box(mat('#0b0c0f', 0.12), 0.005, p.w - 0.005, y0 + 0.014, y1 - 0.005, z1 - 0.0015, z1 - 0.0005);
  picture(p, 0.008, p.w - 0.008, y0 + 0.018, y1 - 0.008, z1);
}

/** Televisions by design */
export const TELEVISIONS: Record<string, Constructor> = {
  wall: (p, m, h) => screen(p, m, 0, h, 0, p.d),
  /** On two feet, for a unit */
  stand(p, m, h) {
    const c = p.d / 2;
    screen(p, m, FEET, h, c - 0.03, c + 0.02);
    for (const x of [p.w * 0.16, p.w * 0.84]) for (const z of [0.006, p.d - 0.006]) bar(p, DARK, [x, 0.006, z], [x, FEET + 0.03, c - 0.005], 0.006);
  },
  /** On three wooden legs, like an easel */
  tripod(p, m, h) {
    const low = 2 * EYES - h;
    const wood = mat((m.legs as string | undefined) ?? '#a9845a', 0.55);
    const c = p.w / 2;
    const top = EYES + 0.12;
    const z = p.d * 0.3;
    // In front of the legs, which open forwards
    screen(p, m, low, h, z + 0.21, z + 0.26);
    const spread = Math.min(p.w / 2 - 0.02, 0.42);
    for (const s of [-1, 1]) bar(p, wood, [c + s * spread, 0.014, p.d - 0.016], [c + s * 0.05, top, z], 0.014);
    bar(p, wood, [c, 0.014, 0.016], [c, top, z - 0.01], 0.014);
    p.box(DARK, c - 0.09, c + 0.09, top - 0.1, top + 0.03, z - 0.02, z + 0.214, 0.006);
    bar(p, DARK, [c - spread * 0.62, 0.42, z + (p.d - z) * 0.6], [c + spread * 0.62, 0.42, z + (p.d - z) * 0.6], 0.006);
  },
};

/** Cone of a loudspeaker, looking towards +z */
function cone(p: Piece, r: number, x: number, y: number, z: number) {
  p.add(new THREE.TorusGeometry(r, r * 0.1, 10, 40), DARK, x, y, z);
  const dish = p.add(new THREE.CylinderGeometry(r * 0.95, r * 0.4, r * 0.3, 36, 1, true), Object.assign(CLOTH.clone(), { side: THREE.DoubleSide }), x, y, z - r * 0.15 + 0.001);
  dish.rotation.x = Math.PI / 2;
  p.add(new THREE.SphereGeometry(r * 0.36, 20, 12).scale(1, 1, 0.45), mat('#3b3e42', 0.4), x, y, z - r * 0.16);
}
/** Wooden case whose front has a hole behind each cone */
function speakerCase(p: Piece, m: Furniture, y0: number, h: number, cones: [number, number][]) {
  const c = mat(m.color!, 0.5);
  const front = p.d - 0.012;
  p.box(c, 0, p.w, y0, h, 0, front - 0.03, 0.004);
  const s = new THREE.Shape([[0, y0], [p.w, y0], [p.w, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [r, y] of cones) s.holes.push(new THREE.Path().absarc(p.w / 2, y, r, 0, Math.PI * 2, true));
  p.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 24 }), c, 0, 0, front - 0.03);
  p.box(DARK, 0.004, p.w - 0.004, y0 + 0.004, h - 0.004, front - 0.0305, front - 0.0295);
  for (const [r, y] of cones) cone(p, r, p.w / 2, y, front);
}

/** Small wireless loudspeaker wrapped in cloth, with its touch controls on top, between those limits */
function satellite(p: Piece, m: Furniture, [x0, x1]: [number, number], y0: number, y1: number, [z0, z1]: [number, number]) {
  const c = mat(m.color!, 0.45);
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const wide = Math.min(x1 - x0, z1 - z0);
  // Wider than deep, or the other way round: always rounded on its four edges
  board(p, c, [x0 + 0.004, z0 + 0.004, x1 - 0.004, z1 - 0.004], y0, y0 + 0.014, 3.2, 0.004);
  board(p, mat(`#${new THREE.Color(m.color!).multiplyScalar(0.72).getHexString()}`, 0.97), [x0, z0, x1, z1], y0 + 0.012, y1 - 0.011, 3.2, 0.002);
  board(p, c, [x0 + 0.001, z0 + 0.001, x1 - 0.001, z1 - 0.001], y1 - 0.013, y1, 3.2, 0.004);
  const mark = mat('#8b8f92', 0.5);
  p.cyl(mark, wide * 0.07, 0.0008, x, y1 + 0.0002, z);
  for (const k of [-1, 1]) p.cyl(mark, 0.003, 0.0008, x + k * wide * 0.2, y1 + 0.0002, z);
  p.box(LED, x - 0.003, x + 0.003, y1, y1 + 0.0006, z + wide * 0.3, z + wide * 0.3 + 0.003);
}

/** On its bracket, a little away from the wall */
export const wallSpeaker: Constructor = (p, m, h) => {
  const y = h * 0.55;
  p.box(DARK, p.w / 2 - 0.022, p.w / 2 + 0.022, y - 0.045, y + 0.045, 0, 0.008, 0.003);
  bar(p, DARK, [p.w / 2, y, 0.006], [p.w / 2, y, 0.07], 0.009);
  satellite(p, m, [0, p.w], 0, h, [0.045, p.d]);
};

/** Loudspeakers by design */
export const SPEAKERS: Record<string, Constructor> = {
  shelf(p, m, h) {
    speakerCase(p, m, 0, h, [[p.w * 0.36, h * 0.33], [p.w * 0.16, h * 0.76]]);
  },
  /** A tall case on a base */
  floor(p, m, h) {
    p.box(DARK, 0, p.w, 0, 0.02, 0, p.d, 0.004);
    p.box(DARK, 0.02, p.w - 0.02, 0.02, 0.035, 0.02, p.d - 0.03);
    speakerCase(p, m, 0.035, h, [[p.w * 0.36, h * 0.3], [p.w * 0.36, h * 0.3 + p.w * 0.84], [p.w * 0.36, h - p.w * 1.05], [p.w * 0.15, h - p.w * 0.38]]);
  },
  satellite: (p, m, h) => satellite(p, m, [0, p.w], 0, h, [0, p.d]),
  /** A satellite on a pole, for the sides of a sofa */
  'satellite-stand'(p, m, h) {
    const [x, z] = [p.w / 2, p.d / 2];
    const leg = mat((m.legs as string | undefined) ?? '#2b2d30', 0.45);
    p.cyl(leg, Math.min(x, z), 0.012, x, 0.006, z);
    p.cyl(leg, 0.011, h - 0.18, x, (h - 0.18) / 2 + 0.01, z);
    p.cyl(leg, 0.035, 0.006, x, h - 0.173, z);
    satellite(p, m, [x - 0.06, x + 0.06], h - 0.17, h, [z - 0.07, z + 0.07]);
  },
  /** A box on short feet, with a large cone behind its cloth */
  subwoofer(p, m, h) {
    const c = mat(m.color!, 0.35);
    const front = p.d - 0.02;
    for (const a of [0.045, p.w - 0.045]) for (const b of [0.045, front - 0.045]) p.cyl(DARK, 0.018, 0.022, a, 0.011, b);
    p.box(c, 0, p.w, 0.02, h, 0, front, 0.022);
    const [x, y, r] = [p.w / 2, (h + 0.02) / 2, Math.min(p.w, h) * 0.39];
    p.add(new THREE.TorusGeometry(r, 0.008, 12, 56), c, x, y, front + 0.002);
    // The cloth bulges out a little over the cone
    p.add(new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.02 / r), CLOTH, x, y, front - 0.0005);
    p.box(LED, x - 0.006, x + 0.006, 0.034, 0.037, front - 0.001, front + 0.0006);
  },
};

/** Long and low, covered with cloth */
export const soundbar: Constructor = (p, m, h) => {
  p.box(mat(m.color!, 0.9), 0, p.w, 0.006, h, 0, p.d, Math.min(h, p.d) * 0.28);
  for (const x of [0.06, p.w - 0.12]) p.box(DARK, x, x + 0.06, 0, 0.01, 0.02, p.d - 0.02);
  for (let i = -1; i <= 1; i++) p.cyl(DARK, 0.007, 0.002, p.w / 2 + i * 0.03, h, p.d / 2);
  p.box(LED, p.w / 2 - 0.012, p.w / 2 + 0.012, h * 0.45, h * 0.45 + 0.003, p.d - 0.001, p.d + 0.0005);
};

/** Record player with its lid open and a record on */
export const turntable: Constructor = (p, m, h) => {
  const box = 0.1;
  const front = p.d - 0.004;
  const c = mat(m.color!, 0.5);
  const metal = mat('#c9cccd', 0.25, 0.8);
  for (const x of [0.05, p.w - 0.05]) for (const z of [0.07, front - 0.05]) p.cyl(DARK, 0.02, 0.014, x, 0.007, z);
  p.box(c, 0, p.w, 0.012, box, 0.03, front, 0.005);
  const r = Math.min(0.15, (p.d - 0.06) * 0.46);
  const [x, z] = [0.03 + r, (0.03 + front) / 2];
  p.cyl(metal, r + 0.004, 0.012, x, box + 0.006, z);
  p.cyl(mat('#111214', 0.25), r, 0.003, x, box + 0.0135, z);
  for (const k of [0.92, 0.76, 0.6]) p.add(new THREE.RingGeometry(r * k - 0.001, r * k, 48), mat('#34373a', 0.3), x, box + 0.0153, z).rotation.x = -Math.PI / 2;
  p.cyl(mat('#c4452f', 0.5), r * 0.33, 0.001, x, box + 0.0156, z);
  p.cyl(metal, 0.003, 0.012, x, box + 0.02, z);
  // Arm from its pivot at the back to the record
  const pivot = [p.w - 0.05, 0.1] as const;
  p.cyl(metal, 0.022, 0.016, pivot[0], box + 0.008, pivot[1]);
  p.cyl(metal, 0.008, 0.03, pivot[0], box + 0.025, pivot[1]);
  const tip = [x + r * 0.7, box + 0.024, z + r * 0.52] as const;
  bar(p, metal, [pivot[0], box + 0.036, pivot[1] - 0.03], [pivot[0] - 0.012, box + 0.036, z + 0.03], 0.0035);
  bar(p, metal, [pivot[0] - 0.012, box + 0.036, z + 0.03], [tip[0], tip[1], tip[2]], 0.0035);
  p.cyl(DARK, 0.012, 0.02, pivot[0], box + 0.036, pivot[1] - 0.035, true);
  for (const k of [0, 1]) p.cyl(metal, 0.011, 0.01, p.w - 0.05, box + 0.005, front - 0.04 - k * 0.04);
  // The lid stands up at the back
  const lid = p.box(M.glazing, 0.004, p.w - 0.004, box + 0.004, h, 0.012, 0.016);
  lid.castShadow = false;
  const edge = mat('#aebcc0', 0.2);
  for (const e of [0.004, p.w - 0.008]) p.box(edge, e, e + 0.004, box + 0.004, h, 0, 0.03);
  p.box(edge, 0.004, p.w - 0.004, h - 0.004, h, 0, 0.03);
};

/** To rest on a table or a shelf */
export const projector: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.45);
  const front = p.d - 0.012;
  for (const x of [0.04, p.w - 0.04]) p.cyl(DARK, 0.012, 0.014, x, 0.007, front - 0.04);
  p.cyl(DARK, 0.012, 0.014, p.w / 2, 0.007, 0.04);
  p.box(c, 0, p.w, 0.012, h, 0, front, 0.018);
  const [x, y, r] = [p.w * 0.7, 0.006 + h / 2, h * 0.33];
  p.cyl(DARK, r, 0.014, x, y, front + 0.003, true);
  p.add(new THREE.TorusGeometry(r, 0.004, 8, 36), mat('#b9bdbf', 0.3, 0.6), x, y, front + 0.008);
  p.add(new THREE.SphereGeometry(r * 0.75, 24, 14).scale(1, 1, 0.12), mat('#3f6a86', 0.08), x, y, front + 0.0095);
  for (let i = 0; i < 7; i++) p.box(DARK, p.w * 0.1 + i * 0.017, p.w * 0.1 + i * 0.017 + 0.008, h * 0.3, h * 0.72, front - 0.002, front + 0.0005);
  for (let i = 0; i < 3; i++) p.cyl(DARK, 0.007, 0.002, p.w * 0.3 + i * 0.025, h, p.d * 0.35);
};

/** Cloth that comes down from a roller on the ceiling */
export const projectionScreen: Constructor = (p, m, h) => {
  const c = mat(m.color!, 0.5);
  const z = p.d / 2;
  p.box(c, 0, p.w, h - CASE, h, 0, p.d, 0.012);
  const [x0, x1] = [0.025, p.w - 0.025];
  p.box(DARK, x0, x1, 0.02, h - CASE + 0.002, z - 0.002, z);
  p.box(mat('#f7f7f4', 0.9), x0 + 0.04, x1 - 0.04, 0.05, h - CASE - DROP + 0.01, z, z + 0.001);
  p.box(c, x0, x1, 0, 0.022, z - 0.011, z + 0.011, 0.005);
  p.box(DARK, p.w / 2 - 0.02, p.w / 2 + 0.02, -0.0005, 0.004, z - 0.006, z + 0.006);
};

/** Game controller lying with its middle at x and z, `s` metres wide */
function pad(p: Piece, c: THREE.Material, x: number, z: number, y: number, s: number) {
  p.box(c, x - s * 0.36, x + s * 0.36, y + s * 0.05, y + s * 0.26, z - s * 0.27, z + s * 0.12, s * 0.09);
  for (const k of [-1, 1]) {
    const grip = p.add(new THREE.CapsuleGeometry(s * 0.115, s * 0.3, 6, 14), c, x + k * s * 0.345, y + s * 0.125, z + s * 0.08);
    grip.rotation.set(Math.PI / 2, 0, -k * 0.3);
    p.cyl(DARK, s * 0.075, s * 0.06, x + k * s * 0.15, y + s * 0.28, z + s * 0.02);
    p.cyl(DARK, s * 0.055, s * 0.02, x + k * s * 0.26, y + s * 0.262, z - s * 0.12);
  }
}
/** Games consoles by design */
export const CONSOLES: Record<string, Constructor> = {
  /** Lying, with its controller in front */
  home(p, m, h) {
    const c = mat(m.color!, 0.4);
    const deep = p.d - 0.13;
    const g = h * 0.2;
    p.box(DARK, 0.012, p.w - 0.012, g * 0.8, h - g * 0.8, 0.008, deep - 0.008, 0.004);
    p.box(c, 0, p.w, 0, g, 0, deep, 0.006);
    p.box(c, 0, p.w, h - g, h, 0, deep, 0.006);
    p.box(mat('#6fb7b0', 0.3), 0.02, p.w - 0.02, h - g - 0.004, h - g - 0.001, deep - 0.0085, deep - 0.007);
    p.box(M.black, p.w * 0.5, p.w * 0.88, h * 0.47, h * 0.51, deep - 0.0085, deep - 0.0075);
    pad(p, c, p.w / 2, p.d - 0.045, 0, 0.155);
  },
  /** Portable, standing in its dock */
  handheld(p, m, h) {
    const c = mat(m.color!, 0.45);
    const z = p.d * 0.5;
    const low = 0.02;
    const grip = p.w * 0.15;
    p.box(DARK, grip + 0.012, p.w - grip - 0.012, 0, h * 0.72, 0, z - 0.012, 0.006);
    p.box(DARK, grip + 0.012, p.w - grip - 0.012, 0, 0.018, 0, p.d, 0.005);
    p.box(DARK, grip, p.w - grip, low, h, z - 0.008, z + 0.006, 0.002);
    picture(p, grip + 0.01, p.w - grip - 0.01, low + 0.008, h - 0.008, z + 0.0064);
    for (const [x0, x1, stick] of [[0, grip, 0.7], [p.w - grip, p.w, 0.7]] as const) {
      p.box(c, x0, x1, low, h, z - 0.01, z + 0.008, 0.007);
      p.cyl(DARK, 0.0085, 0.008, (x0 + x1) / 2, low + (h - low) * stick, z + 0.011, true);
      for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) p.cyl(DARK, 0.003, 0.002, (x0 + x1) / 2 + a * 0.0065, low + (h - low) * (1.14 - stick) + b * 0.0065, z + 0.0088, true);
    }
  },
  /** The box of the eighties, with a cartridge and two controllers on their cables */
  retro(p, m, h) {
    const c = mat(m.color!, 0.6);
    const grey = mat('#4a4c50', 0.6);
    const accent = mat('#d99a2b', 0.5);
    const deep = p.d * 0.56;
    const [x0, x1] = [p.w * 0.18, p.w * 0.82];
    p.box(grey, x0 + 0.004, x1 - 0.004, 0, h * 0.4, 0.004, deep - 0.004, 0.003);
    p.box(c, x0, x1, h * 0.36, h * 0.78, 0, deep, 0.005);
    p.box(DARK, p.w / 2 - 0.065, p.w / 2 + 0.065, h * 0.775, h * 0.79, deep * 0.3, deep * 0.52);
    p.box(mat('#8b8f92', 0.6), p.w / 2 - 0.055, p.w / 2 + 0.055, h * 0.5, h, deep * 0.35, deep * 0.47, 0.003);
    for (const k of [0, 1]) {
      p.box(accent, x0 + 0.025 + k * 0.035, x0 + 0.05 + k * 0.035, h * 0.5, h * 0.6, deep - 0.002, deep + 0.003, 0.001);
      p.box(DARK, x1 - 0.04 - k * 0.04, x1 - 0.015 - k * 0.04, h * 0.12, h * 0.3, deep - 0.005, deep - 0.002);
    }
    for (const [a, port] of [[0, x1 - 0.068], [p.w - 0.125, x1 - 0.028]]) {
      const [z0, z1] = [p.d - 0.055, p.d];
      p.box(c, a, a + 0.125, 0, 0.016, z0, z1, 0.003);
      p.box(grey, a + 0.006, a + 0.119, 0.0155, 0.0168, z0 + 0.007, z1 - 0.006);
      for (const [w, d] of [[0.026, 0.009], [0.009, 0.026]]) p.box(DARK, a + 0.026 - w / 2, a + 0.026 + w / 2, 0.016, 0.02, (z0 + z1) / 2 - d / 2, (z0 + z1) / 2 + d / 2);
      for (const x of [0.085, 0.104]) p.cyl(accent, 0.0068, 0.004, a + x, 0.0185, (z0 + z1) / 2 + 0.006);
      rod(p, DARK, [[port, h * 0.2, deep - 0.004], [port, 0.004, deep + 0.03], [(port + a + 0.06) / 2, 0.003, deep + 0.045], [a + 0.06, 0.004, z0 - 0.02], [a + 0.06, 0.008, z0 + 0.002]], 0.0022);
    }
  },
};
