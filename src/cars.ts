import * as THREE from 'three';
import { Bodywork, type Drawing, type Level, opening, print, soft, stain, step, stripe, TONES, type Tones, wheel } from './bodywork';
import type { Constructor } from './furniture';
import { mat } from './paint';

type Shape = [number, number, number?][];

/** A car of no brand. In metres for the size it is designed at, with lengths measured from the front; it stretches to the size asked for. */
interface Design {
  /** Width, length and height it is designed at */
  size: [number, number, number];
  /** Radius of the wheels and distance from the front to each axle */
  wheel: number;
  axles: [front: number, back: number];
  /** From bottom to top: height, and how far the skin is from the front, from the back and from the side */
  levels: [y: number, front: number, back: number, side: number][];
  /** How rounded it is seen from above: 0 is a box and 1 an oval */
  corner: number;
  waist: number;
  colors: { ceiling: string; accent: string; second: string };
  /** In the side one, x goes from the front (0) to the back. In the other two, from the middle to each side. */
  flank: Drawing;
  front: Drawing;
  back: Drawing;
  face: Drawing;
  /** Height and distance from the front of the mirrors, and how far in they start */
  mirror: [y: number, front: number, side: number];
  /** How far in the inside of the arches starts, if the skin closes in soon over the wheels */
  arch?: number;
  /** Height of the number plates: front and back */
  plates: [number, number];
}

export const disc = (g: CanvasRenderingContext2D, tone: string, x: number, y: number, r: number) => {
  g.fillStyle = tone;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
const band = (g: CanvasRenderingContext2D, tone: string, x0: number, x1: number, y0: number, y1: number, r = 0) => stain(g, tone, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], r);
/** Window with its dark frame around it */
const pane = (g: CanvasRenderingContext2D, t: Tones, outline: Shape, r: number) => {
  stain(g, t.glass, outline, r);
  stripe(g, t.joint, 0.022, outline, true, r);
};
const seam = (g: CanvasRenderingContext2D, t: Tones, ...points: Shape) => stripe(g, t.joint, 0.007, points);
/** The same on both sides of the middle */
const both = (g: CanvasRenderingContext2D, paint: () => void) => {
  paint();
  g.save();
  g.scale(-1, 1);
  paint();
  g.restore();
};

/** Drawings of the rims, centred, for a radius of 1 */
export const FACES = {
  /** Flat disc with rings, like a record */
  rings: (g, t) => { for (const [tone, r] of [[t.black, 1], [t.second, 0.93], [t.accent, 0.62], [t.second, 0.5], [t.black, 0.2], [t.second, 0.13]] as const) disc(g, tone, 0, 0, r); },
  /** Turbine of ten blades */
  turbine: (g, t) => {
    disc(g, t.black, 0, 0, 1);
    disc(g, t.second, 0, 0, 0.93);
    for (let i = 0; i < 10; i++) {
      const at = (r: number, a: number): [number, number] => [Math.cos((i * Math.PI) / 5 + a) * r, Math.sin((i * Math.PI) / 5 + a) * r];
      stain(g, t.joint, [at(0.84, -0.05), at(0.84, 0.3), at(0.36, 0.2), at(0.36, -0.12)], 0.05);
    }
    disc(g, t.accent, 0, 0, 0.2);
  },
  /** Two quarters of each colour */
  quarters: (g, t) => {
    disc(g, t.black, 0, 0, 1);
    disc(g, t.second, 0, 0, 0.93);
    g.fillStyle = t.accent;
    for (const a of [0, Math.PI]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 0.8, a, a + Math.PI / 2);
      g.fill();
    }
    disc(g, t.black, 0, 0, 0.22);
    disc(g, t.second, 0, 0, 0.12);
  },
  /** Six round holes */
  holes: (g, t) => {
    disc(g, t.black, 0, 0, 1);
    disc(g, t.second, 0, 0, 0.93);
    for (let i = 0; i < 6; i++) disc(g, t.joint, Math.cos((i * Math.PI) / 3) * 0.57, Math.sin((i * Math.PI) / 3) * 0.57, 0.2);
    disc(g, t.accent, 0, 0, 0.22);
  },
} satisfies Record<string, Drawing>;

/** Two-door sports car: a wedge with a glass tail, three stripes and a light from side to side */
const COUPE: Design = {
  size: [1.84, 4.25, 1.22], wheel: 0.325, axles: [0.83, 3.36], corner: 0.22, waist: 0.8,
  colors: { ceiling: '#17181a', accent: '#f7a823', second: '#f6efe2' },
  levels: [
    [0.15, 0.22, 0.2, 0.1], [0.21, 0.07, 0.08, 0.05], [0.32, 0.01, 0.02, 0.015], [0.44, 0, 0, 0], [0.56, 0.04, 0, 0.002], [0.64, 0.2, 0.01, 0.01], [0.7, 0.55, 0.03, 0.025], [0.76, 1.05, 0.06, 0.055],
    [0.8, 1.38, 0.13, 0.1], [0.87, 1.56, 0.36, 0.16], [0.96, 1.76, 0.7, 0.225], [1.06, 1.99, 1.06, 0.3], [1.14, 2.2, 1.36, 0.38], [1.19, 2.39, 1.56, 0.5], [1.213, 2.52, 1.66, 0.67], [1.22, 2.58, 1.67, 0.91],
  ],
  flank: (g, t) => {
    band(g, t.black, 0, 4.25, 0, 0.235);
    band(g, t.ceiling, 1.4, 4.25, 1.12, 2);
    pane(g, t, [[1.5, 0.83], [2.22, 1.12, 0.15], [2.7, 1.13, 0.2], [3.0, 1.0], [3.0, 0.83]], 0.03);
    // Three stripes that climb towards the tail
    [t.accent, t.second, t.black].forEach((tone, i) => stripe(g, tone, 0.042, [[1.2, 0.36 + i * 0.05], [2.3, 0.36 + i * 0.05], [2.75, 0.4 + i * 0.05], [3.3, 0.74 + i * 0.045], [4.25, 0.76 + i * 0.03]]));
    for (let i = 0; i < 5; i++) stripe(g, t.joint, 0.02, [[3.1 + i * 0.07, 0.85], [3.1 + i * 0.07, 0.95 - i * 0.02]]);
    seam(g, t, [1.45, 0.8], [1.4, 0.6], [1.42, 0.4], [1.5, 0.25]);
    seam(g, t, [2.85, 0.83], [2.88, 0.6], [2.8, 0.4], [2.72, 0.25]);
    band(g, t.joint, 2.58, 2.76, 0.71, 0.745, 0.015);
    band(g, t.light, 0, 0.28, 0.475, 0.515, 0.01);
    band(g, t.red, 4.02, 4.25, 0.57, 0.64, 0.01);
  },
  front: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.2);
    band(g, t.accent, -0.2, 0.2, 0.54, 0.79);
    band(g, t.second, -0.12, 0.12, 0.54, 0.79);
    pane(g, t, [[-0.72, 0.815], [0.72, 0.815], [0.5, 1.155], [-0.5, 1.155]], 0.05);
    band(g, t.ceiling, -1, 1, 1.175, 2);
    band(g, t.black, -1, 1, 0.45, 0.535);
    band(g, t.light, -1, 1, 0.475, 0.512);
    band(g, t.black, -0.6, 0.6, 0.235, 0.32, 0.03);
  },
  back: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.27);
    pane(g, t, [[-0.66, 0.86], [0.66, 0.86], [0.5, 1.15], [-0.5, 1.15]], 0.04);
    band(g, t.ceiling, -1, 1, 1.17, 2);
    // Slats over the glass
    for (let i = 0; i < 6; i++) band(g, t.black, -0.64 + i * 0.022, 0.64 - i * 0.022, 0.875 + i * 0.045, 0.9 + i * 0.045);
    band(g, t.black, -1, 1, 0.54, 0.67);
    band(g, t.red, -1, 1, 0.57, 0.64);
    for (const s of [-1, 1]) { disc(g, t.joint, s * 0.4, 0.2, 0.05); disc(g, t.metal, s * 0.4, 0.2, 0.035); }
  },
  face: FACES.turbine, arch: 0.09, mirror: [0.86, 1.62, 0.16], plates: [0.34, 0.36],
};

/** Four-door saloon: three clear volumes, a pale roof and round lights in a dark front */
const SEDAN: Design = {
  size: [1.84, 4.62, 1.42], wheel: 0.325, axles: [0.86, 3.6], corner: 0.17, waist: 0.95,
  colors: { ceiling: '#f6efe2', accent: '#f7a823', second: '#f6efe2' },
  levels: [
    [0.17, 0.14, 0.14, 0.09], [0.24, 0.04, 0.05, 0.035], [0.36, 0, 0, 0.006], [0.58, 0.01, 0.01, 0], [0.72, 0.03, 0.025, 0.004], [0.81, 0.09, 0.06, 0.018], [0.87, 0.42, 0.2, 0.035], [0.91, 0.95, 0.5, 0.055], [0.95, 1.27, 0.76, 0.08],
    [1.05, 1.44, 0.92, 0.13], [1.18, 1.64, 1.09, 0.185], [1.3, 1.83, 1.25, 0.24], [1.37, 2.0, 1.4, 0.32], [1.405, 2.25, 1.65, 0.52], [1.417, 2.5, 1.95, 0.75], [1.42, 2.6, 2.02, 0.91],
  ],
  flank: (g, t) => {
    band(g, t.black, 0, 4.62, 0, 0.23);
    band(g, t.ceiling, 1.4, 3.9, 1.3, 2);
    pane(g, t, [[1.45, 0.985], [1.92, 1.29, 0.06], [3.24, 1.29, 0.06], [3.6, 0.985]], 0.035);
    for (const [x, w] of [[2.38, 0.055], [3.25, 0.04]]) band(g, t.black, x - w / 2, x + w / 2, 0.985, 1.3);
    // A pale strip along the whole side, with a thin one of colour
    band(g, t.second, 0, 4.62, 0.52, 0.6);
    band(g, t.accent, 0, 4.62, 0.5, 0.52);
    seam(g, t, [1.4, 0.95], [1.36, 0.7], [1.38, 0.4], [1.42, 0.24]);
    seam(g, t, [2.38, 0.98], [2.38, 0.6], [2.38, 0.24]);
    seam(g, t, [3.36, 0.96], [3.32, 0.8], [3.12, 0.6], [3.04, 0.4], [3.02, 0.24]);
    for (const x of [2.12, 3.02]) band(g, t.metal, x, x + 0.17, 0.8, 0.83, 0.013);
    band(g, t.black, 0, 0.16, 0.6, 0.78);
    band(g, t.red, 4.42, 4.62, 0.63, 0.76, 0.02);
  },
  front: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.21);
    band(g, t.second, -1, 1, 0.52, 0.6);
    pane(g, t, [[-0.72, 0.975], [0.72, 0.975], [0.58, 1.31], [-0.58, 1.31]], 0.05);
    band(g, t.ceiling, -1, 1, 1.34, 2);
    band(g, t.black, -1, 1, 0.6, 0.785);
    both(g, () => {
      for (const x of [0.76, 0.57]) for (const [tone, r] of [[t.metal, 0.082], [t.light, 0.072], [t.headlight, 0.042], [t.light, 0.024]] as const) disc(g, tone, x, 0.692, r);
      for (let i = 0; i < 9; i++) band(g, t.metal, 0.03 + i * 0.05, 0.042 + i * 0.05, 0.625, 0.76);
    });
    band(g, t.black, -0.55, 0.55, 0.27, 0.35, 0.03);
  },
  back: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.23);
    band(g, t.second, -1, 1, 0.52, 0.6);
    pane(g, t, [[-0.7, 0.985], [0.7, 0.985], [0.57, 1.3], [-0.57, 1.3]], 0.05);
    band(g, t.ceiling, -1, 1, 1.34, 2);
    both(g, () => {
      band(g, t.black, 0.36, 1, 0.615, 0.775);
      for (const x of [0.78, 0.62, 0.46]) { disc(g, t.red, x, 0.695, 0.065); disc(g, t.black, x, 0.695, 0.03); }
      seam(g, t, [0.72, 0.95], [0.7, 0.85], [0.68, 0.82]);
    });
  },
  face: FACES.rings, mirror: [1.0, 1.5, 0.15], plates: [0.37, 0.64],
};

/** Five-door off-roader: a tall box over dark arches, with a stepped waist and square lights */
const SUV: Design = {
  size: [1.92, 4.5, 1.74], wheel: 0.375, axles: [0.86, 3.6], corner: 0.155, waist: 1.08,
  colors: { ceiling: '#f6efe2', accent: '#e8492e', second: '#f6efe2' },
  levels: [
    [0.25, 0.14, 0.14, 0.09], [0.32, 0.04, 0.05, 0.035], [0.46, 0, 0, 0.004], [0.8, 0.005, 0, 0], [0.92, 0.03, 0.01, 0.006], [0.99, 0.12, 0.025, 0.018], [1.03, 0.55, 0.035, 0.03], [1.07, 0.98, 0.05, 0.05], [1.12, 1.16, 0.075, 0.075],
    [1.3, 1.33, 0.14, 0.12], [1.5, 1.53, 0.22, 0.17], [1.63, 1.68, 0.29, 0.21], [1.69, 1.84, 0.38, 0.29], [1.725, 2.1, 0.7, 0.5], [1.737, 2.55, 1.3, 0.76], [1.74, 2.7, 1.79, 0.95],
  ],
  flank: (g, t) => {
    // Dark skirt with straight arches
    band(g, t.black, 0, 4.5, 0, 0.5);
    for (const x of [0.86, 3.6]) stain(g, t.black, [[x - 0.56, 0.4], [x - 0.4, 0.89], [x + 0.4, 0.89], [x + 0.56, 0.4]], 0.05);
    band(g, t.ceiling, 1.2, 4.5, 1.62, 2);
    pane(g, t, [[1.42, 1.13], [1.72, 1.6, 0.05], [3.02, 1.6], [3.02, 1.13]], 0.03);
    pane(g, t, [[3.14, 1.24], [3.14, 1.6], [4.12, 1.6, 0.06], [4.2, 1.24, 0.06]], 0.03);
    for (const x of [2.28]) band(g, t.black, x - 0.035, x + 0.035, 1.13, 1.61);
    // Vents of colour behind the back door
    [t.accent, t.black, t.accent].forEach((tone, i) => stain(g, tone, [[3.3 + i * 0.13, 1.0], [3.38 + i * 0.13, 1.0], [3.46 + i * 0.13, 1.17], [3.38 + i * 0.13, 1.17]]));
    seam(g, t, [1.36, 1.1], [1.36, 0.8], [1.42, 0.5]);
    seam(g, t, [2.28, 1.12], [2.28, 0.8], [2.28, 0.4]);
    seam(g, t, [3.1, 1.2], [3.1, 1.0], [3.06, 0.8], [3.0, 0.5]);
    for (const x of [2.0, 2.82]) band(g, t.black, x, x + 0.18, 0.97, 1.01, 0.015);
    band(g, t.red, 4.36, 4.5, 0.82, 1.06, 0.02);
    band(g, t.black, 0, 0.13, 0.72, 0.93);
  },
  front: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.5);
    band(g, t.metal, -0.42, 0.42, 0.3, 0.39, 0.03);
    pane(g, t, [[-0.79, 1.13], [0.79, 1.13], [0.66, 1.62], [-0.66, 1.62]], 0.05);
    band(g, t.ceiling, -1, 1, 1.65, 2);
    band(g, t.black, -1, 1, 0.72, 0.935);
    both(g, () => {
      // Lights made of squares
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) band(g, i === 2 ? t.accent : t.light, 0.78 - i * 0.1, 0.86 - i * 0.1, 0.745 + j * 0.09, 0.82 + j * 0.09, 0.008);
      for (let i = 0; i < 3; i++) band(g, t.second, 0.02, 0.44, 0.76 + i * 0.056, 0.785 + i * 0.056);
    });
  },
  back: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.5);
    band(g, t.metal, -0.42, 0.42, 0.3, 0.38, 0.03);
    pane(g, t, [[-0.77, 1.17], [0.77, 1.17], [0.67, 1.6], [-0.67, 1.6]], 0.06);
    band(g, t.ceiling, -1, 1, 1.65, 2);
    both(g, () => {
      for (let i = 0; i < 3; i++) band(g, i === 1 ? t.second : t.red, 0.8, 0.89, 0.8 + i * 0.09, 0.875 + i * 0.09, 0.008);
      seam(g, t, [0.76, 1.12], [0.74, 0.8], [0.74, 0.52]);
    });
    band(g, t.accent, -0.74, 0.74, 1.05, 1.09);
  },
  face: FACES.holes, mirror: [1.2, 1.4, 0.13], plates: [0.55, 0.68],
};

/** Van: a single volume in two colours, split by a wave, with portholes */
const VAN: Design = {
  size: [1.94, 4.9, 1.98], wheel: 0.34, axles: [0.92, 3.78], corner: 0.21, waist: 1.9,
  colors: { ceiling: '#f6efe2', accent: '#f7a823', second: '#f6efe2' },
  levels: [
    [0.2, 0.14, 0.12, 0.09], [0.28, 0.04, 0.04, 0.035], [0.44, 0, 0, 0.006], [0.75, 0.02, 0, 0], [0.98, 0.09, 0.005, 0.006], [1.15, 0.2, 0.015, 0.018], [1.35, 0.38, 0.03, 0.04], [1.55, 0.58, 0.055, 0.07], [1.72, 0.78, 0.1, 0.11],
    [1.83, 0.96, 0.17, 0.165], [1.91, 1.2, 0.32, 0.27], [1.955, 1.55, 0.65, 0.45], [1.975, 2.0, 1.3, 0.7], [1.98, 2.5, 2.39, 0.96],
  ],
  flank: (g, t) => {
    band(g, t.black, 0, 4.9, 0, 0.235);
    stain(g, t.ceiling, [[-0.1, 0.62], [0.5, 0.62], [1.7, 1.12, 0.6], [5.1, 1.12], [5.1, 2.1], [-0.1, 2.1]]);
    stripe(g, t.accent, 0.05, [[0, 0.6], [0.45, 0.6], [1.0, 0.82], [1.6, 1.09], [2.2, 1.095], [4.9, 1.095]]);
    pane(g, t, [[0.52, 1.14], [0.94, 1.64, 0.1], [1.56, 1.64], [1.56, 1.24], [1.3, 1.14]], 0.05);
    for (const x of [2.2, 3.05, 3.9]) { disc(g, t.joint, x, 1.44, 0.215); disc(g, t.metal, x, 1.44, 0.205); disc(g, t.glass, x, 1.44, 0.18); }
    seam(g, t, [0.62, 1.12], [0.62, 0.95], [0.72, 0.8]);
    seam(g, t, [1.66, 1.72], [1.66, 1.0], [1.66, 0.24]);
    seam(g, t, [2.64, 1.72], [2.64, 1.0], [2.64, 0.24]);
    band(g, t.joint, 2.64, 4.4, 0.93, 0.945);
    for (const x of [1.42, 1.76]) band(g, t.metal, x - 0.02, x + 0.15, 0.98, 1.012, 0.013);
    band(g, t.red, 4.76, 4.9, 0.66, 0.98, 0.03);
  },
  front: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.24);
    stain(g, t.ceiling, [[-1, 0.62], [1, 0.62], [1, 2.1], [-1, 2.1]]);
    band(g, t.accent, -1, 1, 0.585, 0.635);
    pane(g, t, [[-0.84, 1.08, 0.12], [0.84, 1.08, 0.12], [0.75, 1.72, 0.14], [-0.75, 1.72, 0.14]], 0.12);
    // Two large round lights and a smile between them
    both(g, () => { for (const [tone, r] of [[t.black, 0.15], [t.metal, 0.135], [t.light, 0.12], [t.headlight, 0.075], [t.light, 0.045]] as const) disc(g, tone, 0.62, 0.78, r); });
    band(g, t.black, -0.4, 0.4, 0.745, 0.815, 0.034);
    for (let i = 0; i < 5; i++) disc(g, t.accent, (i - 2) * 0.14, 0.78, 0.018);
    band(g, t.black, -0.5, 0.5, 0.29, 0.35, 0.025);
  },
  back: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.24);
    band(g, t.ceiling, -1, 1, 1.12, 2.1);
    band(g, t.accent, -1, 1, 1.07, 1.12);
    pane(g, t, [[-0.76, 1.24], [0.76, 1.24], [0.7, 1.68], [-0.7, 1.68]], 0.11);
    seam(g, t, [0, 1.74], [0, 1.0], [0, 0.3]);
    band(g, t.metal, 0.05, 0.08, 0.9, 1.04, 0.01);
    both(g, () => {
      band(g, t.black, 0.74, 0.92, 0.64, 1.0, 0.08);
      for (const [y, tone] of [[0.92, t.red], [0.82, t.accent], [0.72, t.red]] as const) disc(g, tone, 0.83, y, 0.045);
    });
  },
  face: FACES.quarters, mirror: [1.16, 0.66, 0.12], plates: [0.44, 0.5],
};

/** Five-door hatchback: the everyday one, with a long window and oval lights */
const HATCHBACK: Design = {
  size: [1.8, 4.3, 1.48], wheel: 0.325, axles: [0.82, 3.48], corner: 0.22, waist: 0.93,
  colors: { ceiling: '#17181a', accent: '#e8492e', second: '#f6efe2' },
  levels: [
    [0.18, 0.16, 0.18, 0.1], [0.25, 0.06, 0.08, 0.05], [0.36, 0.02, 0.03, 0.02], [0.5, 0, 0.01, 0.005], [0.62, 0.02, 0, 0], [0.72, 0.07, 0.015, 0.008], [0.79, 0.2, 0.035, 0.025], [0.85, 0.48, 0.05, 0.045], [0.9, 0.82, 0.065, 0.07], [0.945, 1.08, 0.085, 0.1],
    [1.0, 1.23, 0.12, 0.125], [1.12, 1.44, 0.21, 0.17], [1.25, 1.67, 0.32, 0.225], [1.36, 1.9, 0.43, 0.28], [1.42, 2.08, 0.52, 0.335], [1.46, 2.32, 0.7, 0.45], [1.476, 2.6, 0.98, 0.62], [1.48, 2.99, 1.3, 0.89],
  ],
  flank: (g, t) => {
    band(g, t.black, 0, 4.3, 0, 0.24);
    band(g, t.ceiling, 1.9, 4.3, 1.4, 2);
    pane(g, t, [[1.37, 0.975], [1.98, 1.362, 0.1], [2.6, 1.395], [3.32, 1.375, 0.1], [3.79, 1.055, 0.05], [3.72, 1.005]], 0.025);
    band(g, t.joint, 2.42, 2.47, 0.98, 1.4);
    stripe(g, t.joint, 0.035, [[3.3, 1.0], [3.4, 1.37]]);
    seam(g, t, [1.4, 0.95], [1.38, 0.75], [1.42, 0.45], [1.5, 0.26]);
    seam(g, t, [2.42, 0.96], [2.42, 0.6], [2.42, 0.26]);
    seam(g, t, [3.42, 0.98], [3.38, 0.8], [3.12, 0.62], [3.02, 0.4], [3.0, 0.26]);
    for (const x of [2.1, 3.04]) band(g, t.black, x, x + 0.17, 0.79, 0.82, 0.013);
    band(g, t.black, 0, 0.2, 0.6, 0.755, 0.02);
    band(g, t.red, 4.08, 4.3, 0.64, 0.86, 0.02);
  },
  front: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.22);
    pane(g, t, [[-0.65, 0.965], [0.65, 0.965], [0.53, 1.4], [-0.53, 1.4]], 0.045);
    band(g, t.ceiling, -1, 1, 1.425, 2);
    band(g, t.black, -1, 1, 0.6, 0.755);
    both(g, () => {
      seam(g, t, [0.7, 0.93], [0.6, 0.8], [0.5, 0.775], [0, 0.77]);
      band(g, t.light, 0.44, 0.84, 0.63, 0.725, 0.047);
      disc(g, t.headlight, 0.74, 0.677, 0.034);
      disc(g, t.headlight, 0.54, 0.677, 0.034);
    });
    band(g, t.black, -0.58, 0.58, 0.27, 0.4, 0.04);
  },
  back: (g, t) => {
    band(g, t.black, -1, 1, 0, 0.24);
    pane(g, t, [[-0.59, 1.005], [0.59, 1.005], [0.5, 1.36], [-0.5, 1.36]], 0.055);
    band(g, t.ceiling, -1, 1, 1.42, 2);
    both(g, () => {
      seam(g, t, [0.68, 1.0], [0.6, 0.8], [0.58, 0.5], [0, 0.47]);
      band(g, t.red, 0.62, 1, 0.64, 0.86, 0.05);
      band(g, t.second, 0.66, 1, 0.73, 0.77);
    });
  },
  face: FACES.holes, mirror: [1.02, 1.5, 0.15], plates: [0.46, 0.55],
};

const drawn = (name: string, design: Design): Constructor => (p, m, h) => {
  const { w, d } = p;
  const c = w / 2;
  const [W, L, H] = design.size;
  const [kx, kz, ky] = [w / W, d / L, h / H];
  const tones: Tones = { ...TONES, ...design.colors, paint: m.color!, ...(m.ceiling ? { ceiling: m.ceiling as string } : {}) };
  const r = design.wheel * ky;
  const axles = design.axles.map((z) => d - z * kz);
  const far = (z: number, y: number) => Math.min(...axles.map((e) => Math.hypot(z - e, y - r)));
  const body = new Bodywork(p, {
    levels: design.levels.map(([y, front, back, side]): Level => [y * ky, d - front * kz, back * kz, Math.max(0.01, c - side * kx)]),
    corner: (y) => design.corner + 0.1 * soft(0.55 * h, 0.8 * h, y), waist: design.waist * ky, cut: [50, 42],
    // Fenders that stand out a little
    relief: (z, y) => (y > design.waist * ky ? 0 : 0.012 * Math.exp(-(((far(z, y) - r - 0.05) / 0.12) ** 2))),
  });
  const flank: Drawing = (g, t) => {
    g.fillStyle = t.paint;
    g.fillRect(0, 0, d, h);
    g.save();
    g.translate(d, 0);
    g.scale(-kz, ky);
    design.flank(g, t);
    g.restore();
    for (const e of axles) opening(g, e, r, r + 0.045);
  };
  const end = (paint: Drawing): Drawing => (g, t) => {
    g.fillStyle = t.paint;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(c, 0);
    g.scale(kx, ky);
    paint(g, t);
    g.restore();
  };
  body.dressUp(print(`${name}-flank`, d, h, flank, tones), print(`${name}-front`, w, h, end(design.front), tones), print(`${name}-back`, w, h, end(design.back), tones));

  // Dark base, seen through the arches and from below
  const dark = Object.assign(mat('#0d0e0f', 0.95).clone(), { side: THREE.DoubleSide });
  const [low, high] = [design.levels[0][0] * ky, Math.min(0.75, design.waist * 0.72) * ky];
  p.box(dark, 0.34, w - 0.34, low, high, 0.2, d - 0.3, 0.04);
  p.box(dark, 0.1, w - 0.1, low, r + 0.12, axles[1] + r + 0.05, axles[0] - r - 0.05, 0.03);
  const size = r * 1.5;
  const face = print(`${name}-rim`, size, size, (g, t) => {
    g.translate(size / 2, size / 2);
    g.scale(size / 2, size / 2);
    design.face(g, t);
  }, tones, 900);
  const rubber = mat('#1b1c1d', 0.92);
  const black = mat('#1a1b1d', 0.5);
  const [my, mz, mx] = design.mirror;
  for (const s of [-1, 1]) {
    for (const z of axles) {
      wheel(p, c + s * (c - 0.13), z, s, r, 0.205, face, rubber);
      step(p, z, s, r + 0.048, 0.3, dark, design.arch ?? 0.04);
    }
    // Round mirror, facing back
    const [x, y, z] = [c + s * (c - mx * kx), my * ky, d - mz * kz];
    p.box(black, Math.min(x - s * 0.05, x + s * 0.06), Math.max(x - s * 0.05, x + s * 0.06), y - 0.012, y + 0.012, z - 0.02, z + 0.02, 0.006);
    p.cyl(black, 0.075, 0.06, x + s * 0.05, y + 0.03, z, true);
    p.add(new THREE.CircleGeometry(0.063, 28), mat('#9fb0b8', 0.05, 0.9), x + s * 0.05, y + 0.03, z - 0.0315).rotation.y = Math.PI;
  }
  // Blank number plates
  const plate = mat('#e9eaea', 0.5);
  const [front, back] = design.plates.map((y) => y * ky);
  p.box(plate, c - 0.25, c + 0.25, front, front + 0.1, d - 0.03, d + 0.004, 0.003);
  p.box(plate, c - 0.25, c + 0.25, back, back + 0.1, -0.004, 0.04, 0.003);
};

export const CARS = {
  car: drawn('hatchback', HATCHBACK),
  coupe: drawn('coupe', COUPE),
  sedan: drawn('sedan', SEDAN),
  suv: drawn('suv', SUV),
  van: drawn('van', VAN),
} satisfies Record<string, Constructor>;
