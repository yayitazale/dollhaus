import * as THREE from 'three';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { gloss, mat } from './paint';
import { curved, rod, turnedShape, type P3 } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture } from './types';

const legsOf = (m: Furniture, def: string) => (m.legs as string | undefined) ?? def;
const BULB = '#fff0d8';
const bulb = (p: Piece, x: number, y: number, z: number, r = 0.03) => p.add(new THREE.SphereGeometry(r, 18, 12), gloss(BULB, 1.1), x, y, z);

/** Metal shade seen from both sides: white inside. `outline` goes up, as [radius, y]. */
function shade(p: Piece, c: THREE.Material, x: number, z: number, outline: [number, number][], inside: THREE.Material = mat('#f4f1ea', 0.6)) {
  outline = curved(outline);
  turnedShape(p, c, x, z, outline);
  turnedShape(p, inside, x, z, outline.map(([r, y]): [number, number] => [Math.max(0, r - 0.003), y - 0.002]).reverse());
}
/** Drum of fabric, open at both ends, that lets the light through */
function drum(p: Piece, color: string, x: number, z: number, r0: number, r1: number, y0: number, y1: number) {
  const c = gloss(color, 0.55);
  turnedShape(p, c, x, z, [[r0, y0], [r1, y1]]);
  turnedShape(p, c, x, z, [[r1 - 0.002, y1], [r0 - 0.002, y0]]);
  for (const [r, y] of [[r0, y0], [r1, y1]]) p.add(new THREE.TorusGeometry(r - 0.001, 0.0025, 6, 40), c, x, y, z).rotation.x = Math.PI / 2;
}
/** Paper lantern: a rounded body with its hoops */
function lantern(p: Piece, color: string, x: number, z: number, r: number, y0: number, y1: number, square: number) {
  const n = 28;
  const at = (i: number): [number, number] => {
    const k = (i / n) * 2 - 1;
    return [r * Math.max(0.3, (1 - Math.abs(k) ** square) ** (1 / square)), y0 + ((y1 - y0) * i) / n];
  };
  turnedShape(p, gloss(color, 0.7), x, z, Array.from({ length: n + 1 }, (_, i) => at(i)));
  const hoop = mat('#cdbf9f', 0.9);
  const each = Math.max(1, Math.round(0.035 / ((y1 - y0) / n)));
  for (let i = 0; i <= n; i += each) p.add(new THREE.TorusGeometry(at(i)[0], 0.0014, 5, 40), hoop, x, at(i)[1], z).rotation.x = Math.PI / 2;
}

/** Table lamps by design */
export const TABLE_LAMPS: Record<string, Constructor> = {
  /** Ceramic body with a fabric shade */
  fabric(p, m, h) {
    const c = p.w / 2;
    const body = mat(legsOf(m, '#5d7052'), 0.35);
    const k = h * 0.52;
    turnedShape(p, body, c, c, [[0, 0], ...curved([[c * 0.42, 0], [c * 0.5, k * 0.12], [c * 0.56, k * 0.38], [c * 0.4, k * 0.72], [c * 0.13, k * 0.93], [c * 0.11, k]]), [0, k]]);
    p.cyl(M.steel, 0.006, h * 0.2, c, k + h * 0.08, c);
    bulb(p, c, h * 0.72, c);
    drum(p, m.color!, c, c, c, c * 0.76, h * 0.54, h);
  },
  /** Opal globe on a low metal ring */
  globe(p, m, h) {
    const c = p.w / 2;
    const foot = mat(legsOf(m, '#b08d57'), 0.3, 0.7);
    p.cyl(foot, c * 0.62, 0.014, c, 0.007, c);
    turnedShape(p, foot, c, c, [[c * 0.3, 0.014], [c * 0.3, h - p.w + c * 0.16], [c * 0.5, h - p.w + c * 0.22]]);
    p.add(new THREE.SphereGeometry(c, 40, 28), gloss(m.color!, 0.75), c, h - c, c);
  },
  /** Two jointed arms and a head that points down. It reaches to the right. */
  articulated(p, m, h) {
    const c = mat(m.color!, 0.4, 0.2);
    const z = p.d / 2;
    const x = Math.min(z, 0.09);
    p.cyl(c, x, 0.02, x, 0.01, z);
    const [low, elbow, head]: P3[] = [[x, 0.05, z], [x + 0.03, h * 0.6, z], [p.w - 0.1, h - 0.04, z]];
    p.cyl(c, 0.014, 0.05, x, 0.035, z);
    for (const s of [-0.011, 0.011]) {
      bar(p, c, [low[0], low[1], z + s], [elbow[0], elbow[1], z + s], 0.0045);
      bar(p, c, [elbow[0], elbow[1], z + s], [head[0], head[1], z + s], 0.0045);
    }
    for (const q of [low, elbow, head]) p.cyl(M.steel, 0.012, 0.036, q[0], q[1], q[2], true);
    const g = new THREE.Group();
    const own = p.g;
    p.g = g;
    shade(p, c, 0, 0, [[0.075, -0.13], [0.062, -0.085], [0.034, -0.045], [0.026, -0.005], [0, 0]]);
    bulb(p, 0, -0.09, 0, 0.026);
    p.g = own;
    g.position.set(...head);
    g.rotation.z = 0.22;
    p.g.add(g);
  },
  /** Wide metal cap on a straight stem */
  mushroom(p, m, h) {
    const c = p.w / 2;
    const metal = mat(m.color!, 0.35, 0.25);
    const y = h * 0.62;
    turnedShape(p, metal, c, c, [[0, 0], [c * 0.55, 0], [c * 0.55, 0.012], [c * 0.2, 0.03], [c * 0.16, y + 0.03], [0, y + 0.03]]);
    p.cyl(gloss(BULB, 0.9), c * 0.4, h * 0.2, c, y + h * 0.1, c);
    shade(p, metal, c, c, [[c, y], [c * 0.985, y + h * 0.07], [c * 0.78, y + h * 0.24], [c * 0.4, h - 0.012], [c * 0.1, h], [0, h]]);
  },
};

/** Floor lamps by design */
export const FLOOR_LAMPS: Record<string, Constructor> = {
  /** Three wooden legs with a fabric shade */
  tripod(p, m, h) {
    const wood = mat(legsOf(m, '#a9845a'), 0.55);
    const c = p.w / 2;
    const top = h - 0.3;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const at = (r: number, y: number): P3 => [c + Math.cos(a) * r, y, c + Math.sin(a) * r];
      bar(p, wood, at(c - 0.012, 0), at(0.02, top + 0.02), 0.01, 0.014);
      bar(p, wood, at(c * 0.55, top * 0.45), [c, top * 0.45, c], 0.006);
    }
    p.cyl(wood, 0.036, 0.04, c, top + 0.01, c);
    p.cyl(M.steel, 0.007, 0.16, c, top + 0.1, c);
    bulb(p, c, top + 0.16, c);
    drum(p, m.color!, c, c, c * 0.86, c * 0.68, h - 0.29, h);
  },
  /** A long arc from a heavy base, to hang over a table or a sofa. It reaches to the right. */
  arc(p, m, h) {
    const steel = mat(legsOf(m, '#c9cbcc'), 0.22, 0.85);
    const z = p.d / 2;
    const r = 0.17;
    p.cyl(mat('#33322f', 0.35), r, 0.06, r, 0.03, z);
    p.cyl(steel, 0.02, 0.12, r, 0.12, z);
    const w = p.w - r - r;
    const end: P3 = [p.w - r, h - 0.32, z];
    const at = (k: number): P3 => [r + (w * (1 - Math.cos((k * Math.PI) / 1.6))) / (1 - Math.cos(Math.PI / 1.6)), 0.16 + (h - 0.16 - 0.012) * Math.sin(Math.min(1, k * 1.08) * (Math.PI / 2)) ** 0.8, z];
    rod(p, steel, [[r, 0.1, z], ...Array.from({ length: 9 }, (_, i) => at(0.06 + (i / 8) * 0.86)), [end[0] - 0.03, h - 0.035, z], [end[0], h - 0.09, z], [end[0], end[1] + 0.13, z]], 0.011);
    shade(p, mat(m.color!, 0.35, 0.25), end[0], z, [[r, end[1]], [r * 0.95, end[1] + 0.05], [r * 0.68, end[1] + 0.115], [r * 0.22, end[1] + 0.15], [0, end[1] + 0.152]]);
    bulb(p, end[0], end[1] + 0.06, z, 0.035);
  },
  /** Straight stem and a tilted metal head, for reading beside an armchair. It reaches to the right. */
  reading(p, m, h) {
    const c = mat(m.color!, 0.4, 0.2);
    const z = p.d / 2;
    p.cyl(c, z, 0.018, z, 0.009, z);
    p.cyl(c, 0.009, h - 0.02, z, h / 2, z);
    const y = h - 0.09;
    p.cyl(M.steel, 0.014, 0.04, z, y, z, true);
    bar(p, c, [z - 0.05, y - 0.02, z], [p.w - 0.09, y + 0.045, z], 0.006);
    const g = new THREE.Group();
    const own = p.g;
    p.g = g;
    shade(p, c, 0, 0, [[0.088, -0.12], [0.046, -0.02], [0.03, 0.03], [0, 0.035]]);
    bulb(p, 0, -0.07, 0, 0.028);
    p.g = own;
    g.position.set(p.w - 0.1, y + 0.02, z);
    g.rotation.z = 0.12;
    p.g.add(g);
  },
  /** Tall paper lantern that stands on the floor */
  paper(p, m, h) {
    const c = p.w / 2;
    const foot = mat(legsOf(m, '#2a2a2b'), 0.5);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      bar(p, foot, [c + Math.cos(a) * c * 0.8, 0, c + Math.sin(a) * c * 0.8], [c + Math.cos(a) * c * 0.35, 0.12, c + Math.sin(a) * c * 0.35], 0.005);
    }
    p.add(new THREE.TorusGeometry(c * 0.36, 0.005, 8, 32), foot, c, 0.12, c).rotation.x = Math.PI / 2;
    lantern(p, m.color!, c, c, c, 0.11, h, 5);
  },
};

/** Cable from the lamp up to the ceiling, with its rose */
function cable(p: Piece, x: number, z: number, y: number, h: number, rose = true) {
  p.cyl(M.black, 0.003, h - y, x, (h + y) / 2, z);
  if (rose) p.cyl(M.white, 0.05, 0.022, x, h - 0.011, z);
}

/** What hangs from the ceiling, by design. The height goes from the bottom of the lamp to the ceiling: what is left over is cable. */
export const PENDANTS: Record<string, Constructor> = {
  /** Metal bell, white inside */
  dome(p, m, h) {
    const r = p.w / 2;
    const k = r * 1.15;
    shade(p, mat(m.color!, 0.35, 0.15), r, r, [[r, 0], [r * 0.98, k * 0.14], [r * 0.82, k * 0.48], [r * 0.5, k * 0.74], [r * 0.2, k * 0.86], [r * 0.15, k], [0, k]]);
    bulb(p, r, k * 0.35, r, r * 0.2);
    cable(p, r, r, k, h);
  },
  /** Opal globe with a metal neck */
  globe(p, m, h) {
    const r = p.w / 2;
    p.add(new THREE.SphereGeometry(r, 40, 28), gloss(m.color!, 0.75), r, r, r);
    const metal = mat(legsOf(m, '#b08d57'), 0.3, 0.7);
    p.cyl(metal, r * 0.32, 0.05, r, p.w + 0.005, r);
    cable(p, r, r, p.w + 0.03, h);
  },
  /** Round paper lantern */
  paper(p, m, h) {
    const r = p.w / 2;
    lantern(p, m.color!, r, r, r, 0, p.w * 0.86, 2);
    cable(p, r, r, p.w * 0.5, h);
  },
  /** Long bar with the light underneath */
  linear(p, m, h) {
    const c = mat(m.color!, 0.45);
    p.box(c, 0, p.w, 0.008, 0.06, 0, p.d, 0.006);
    p.box(gloss(BULB, 0.9), 0.012, p.w - 0.012, 0, 0.012, 0.012, p.d - 0.012);
    const x = p.w / 2;
    const s = Math.min(0.45, p.w * 0.36);
    for (const a of [-s, s]) cable(p, x + a, p.d / 2, 0.06, h, false);
    p.box(M.white, x - s - 0.05, x + s + 0.05, h - 0.025, h, 0.005, p.d - 0.005, 0.004);
  },
  /** Three small shades at different heights from one rose */
  cluster(p, m, h) {
    const c = p.w / 2;
    const metal = mat(m.color!, 0.35, 0.2);
    const r = p.w * 0.24;
    p.cyl(M.white, p.w * 0.24, 0.025, c, h - 0.0125, c);
    [0, 0.17, 0.34].forEach((y, i) => {
      const a = (i / 3) * Math.PI * 2 + 0.26;
      const [x, z] = [c + Math.cos(a) * (c - r), c + Math.sin(a) * (c - r)];
      shade(p, metal, x, z, [[r, y], [r * 0.93, y + r * 0.5], [r * 0.3, y + r * 1.25], [r * 0.24, y + r * 1.5], [0, y + r * 1.5]]);
      bulb(p, x, y + r * 0.5, z, r * 0.3);
      const top: P3 = [c + Math.cos(a) * p.w * 0.16, h - 0.02, c + Math.sin(a) * p.w * 0.16];
      bar(p, M.black, [x, y + r * 1.5, z], top, 0.003);
    });
  },
  /** A cone of opal glass inside a flared shade, chromed inside. After the lamp by Adolf Meyer for Zeiss Ikon, of 1929. */
  flared(p, m, h) {
    const r = p.w / 2;
    const chrome = mat('#c9cbcc', 0.16, 0.95);
    const k = p.w * 0.42;
    turnedShape(p, gloss(m.color!, 0.8), r, r, [[0, 0], [r * 0.3, 0.004], [r * 0.4, k * 0.1], [r * 0.24, k * 0.72], [0, k * 0.72]]);
    shade(p, mat(legsOf(m, '#2a2a2b'), 0.35, 0.3), r, r, [[r, k * 0.36], [r * 0.93, k * 0.4], [r * 0.56, k * 0.6], [r * 0.3, k * 0.8], [r * 0.26, k * 0.98], [0, k]], chrome);
    p.cyl(chrome, r * 0.15, k * 0.3, r, k * 1.12, r);
    p.cyl(chrome, 0.007, h - k * 1.25, r, (h + k * 1.25) / 2, r);
    p.cyl(chrome, 0.05, 0.03, r, h - 0.015, r);
  },
};
