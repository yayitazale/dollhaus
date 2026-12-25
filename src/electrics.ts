import * as THREE from 'three';
import { M, type Piece } from './fixtures';
import type { Constructor } from './furniture';
import { gloss, mat } from './paint';
import { turnedShape } from './shapes';
import type { Furniture } from './types';

/** Width of each mechanism in its frame */
const GANG = 0.071;
const gangsOf = (m: Furniture) => (m.gangs as number | undefined) ?? 1;
const LIT = '#fff0d8';

/** Frame on the wall, and where the middle of each mechanism is */
function plate(p: Piece, m: Furniture, h: number): number[] {
  const n = gangsOf(m);
  p.box(mat(m.color!, 0.35), 0, p.w, 0, h, 0, p.d * 0.6, 0.003);
  return Array.from({ length: n }, (_, i) => p.w / 2 + (i - (n - 1) / 2) * GANG);
}
const disc = (p: Piece, c: THREE.Material, r: number, x: number, y: number, z: number, thick = 0.002) => p.cyl(c, r, thick, x, y, z, true);

/** Round earthed socket, with two holes and the clips */
function outlet(p: Piece, m: Furniture, x: number, y: number) {
  const z = p.d * 0.6;
  p.box(mat(m.color!, 0.35), x - 0.0275, x + 0.0275, y - 0.0275, y + 0.0275, 0, p.d, 0.002);
  disc(p, mat('#c9c7c1', 0.6), 0.0195, x, y, p.d - 0.0004);
  for (const s of [-1, 1]) {
    disc(p, M.black, 0.0026, x + s * 0.0095, y, p.d + 0.0004);
    p.box(M.steel, x - 0.002, x + 0.002, y + s * 0.0175 - 0.002, y + s * 0.0175 + 0.002, z, p.d + 0.001);
  }
}

export const ELECTRICS: Record<string, Constructor> = {
  /** `gangs`: how many. `design`: `usb` with two chargers in the last one, `data` for network and television */
  socket(p, m, h) {
    const middles = plate(p, m, h);
    middles.forEach((x, i) => {
      if (m.design !== 'data' && !(m.design === 'usb' && i === middles.length - 1)) return outlet(p, m, x, h / 2);
      p.box(mat(m.color!, 0.35), x - 0.0275, x + 0.0275, h / 2 - 0.0275, h / 2 + 0.0275, 0, p.d, 0.002);
      if (m.design === 'usb') for (const s of [-1, 1]) p.box(M.black, x - 0.0065, x + 0.0065, h / 2 + s * 0.011 - 0.0025, h / 2 + s * 0.011 + 0.0025, 0, p.d + 0.0006);
      else if (i) disc(p, M.steel, 0.006, x, h / 2, p.d, 0.004);
      else p.box(M.black, x - 0.007, x + 0.007, h / 2 - 0.006, h / 2 + 0.006, 0, p.d + 0.0006);
    });
  },
  /** `gangs`: how many keys. `design`: `dimmer`, with a round knob */
  switch(p, m, h) {
    for (const x of plate(p, m, h)) {
      if (m.design === 'dimmer') {
        disc(p, mat(m.color!, 0.35), 0.019, x, h / 2, p.d * 0.8, p.d * 0.8);
        p.box(M.black, x - 0.0008, x + 0.0008, h / 2 + 0.008, h / 2 + 0.017, 0, p.d * 1.21);
        continue;
      }
      const key = p.box(mat(m.color!, 0.3), x - 0.0275, x + 0.0275, h / 2 - 0.0275, h / 2 + 0.0275, p.d * 0.3, p.d * 0.85, 0.002);
      key.rotation.x = 0.05;
    }
  },
  /** Strip of light set into a wall, lying or upright */
  'wall-strip'(p, m, h) {
    const e = Math.min(p.w, h) * 0.2;
    p.box(mat(m.color!, 0.45), 0, p.w, 0, h, 0, p.d - 0.002);
    p.box(gloss(LIT, 1.4), e, p.w - e, e, h - e, 0, p.d);
  },
  /** Light on the ceiling, by `design` */
  'ceiling-fitting'(p, m, h) {
    const c = mat(m.color!, 0.45);
    const [x, z] = [p.w / 2, p.d / 2];
    const lit = gloss(LIT, 1.4);
    if (m.design === 'downlight') {
      // A thin ring, and the light at the bottom of a deep reflector
      turnedShape(p, c, x, z, [[x * 0.8, h - 0.001], [x * 0.84, 0], [x * 0.96, 0], [x, 0.004], [x, h]]);
      p.cyl(lit, x * 0.81, 0.002, x, h - 0.002, z);
    } else if (m.design === 'square') {
      const rim = p.w * 0.09;
      for (const [x0, x1, z0, z1] of [[0, p.w, 0, rim], [0, p.w, p.d - rim, p.d], [0, rim, rim, p.d - rim], [p.w - rim, p.w, rim, p.d - rim]]) p.box(c, x0, x1, 0, h, z0, z1);
      p.box(lit, rim, p.w - rim, h - 0.003, h - 0.001, rim, p.d - rim);
    } else if (m.design === 'strip') {
      p.box(c, 0, p.w, 0.002, h, 0, p.d);
      p.box(lit, 0.004, p.w - 0.004, 0, h, p.d * 0.2, p.d * 0.8);
    } else if (m.design === 'recessed') {
      p.cyl(c, x, 0.006, x, h - 0.003, z);
      p.cyl(lit, x * 0.72, 0.004, x, h - 0.007, z);
    } else if (m.design === 'surface') {
      p.cyl(c, x, h, x, h / 2, z);
      p.cyl(lit, x * 0.8, 0.003, x, 0.0005, z);
    } else if (m.design === 'panel') {
      p.box(c, 0, p.w, 0.006, h, 0, p.d, 0.004);
      p.box(lit, 0.012, p.w - 0.012, 0, 0.008, 0.012, p.d - 0.012);
    } else if (m.design === 'rail') {
      p.box(c, 0, p.w, h - 0.02, h, z - 0.018, z + 0.018);
      const n = Math.max(2, Math.round(p.w / 0.35));
      for (let i = 0; i < n; i++) {
        const at = ((i + 0.5) * p.w) / n;
        p.cyl(c, 0.006, 0.05, at, h - 0.04, z);
        const [head, mouth] = [p.cyl(c, 0.028, 0.09, at, 0.047, z), p.cyl(lit, 0.022, 0.092, at, 0.0455, z)];
        head.rotation.z = mouth.rotation.z = ((i % 2) - 0.5) * 0.3;
      }
    } else {
      // Flat round light, with a metal ring
      p.cyl(c, x, h * 0.45, x, h * 0.775, z);
      p.cyl(gloss('#fff6ea', 1), x * 0.95, h * 0.6, x, h * 0.3, z);
    }
  },
};
