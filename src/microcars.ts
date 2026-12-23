import * as THREE from 'three';
import { Bodywork, type Drawing, opening, print, stain, type Level, step, stripe, wheel, soft, TONES, type Tones, clearOut } from './bodywork';
import type { Piece } from './fixtures';
import type { Constructor } from './furniture';
import { mat } from './paint';
import type { Furniture } from './types';
import { bar, profile } from './vehicles';

const signOf = (n: number, e: number) => Math.sign(n) * Math.abs(n) ** e;
const double = (m: THREE.Material) => Object.assign(m.clone(), { side: THREE.DoubleSide });
type Stretch = number | ((t: number) => number);
const at = (f: Stretch, t: number) => (typeof f === 'number' ? f : f(t));
/** Piecewise linear function with softened elbows, through those points [t, value] */
const line = (...pts: [number, number][]) => (t: number) => {
  let i = 0;
  while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const [[a, goes], [b, vb]] = [pts[i], pts[i + 1]];
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return goes + (vb - goes) * k * k * (3 - 2 * k);
};

interface Bump {
  /** From back to front */
  z: [number, number];
  /** Half width, base and height, fixed or as you move from back (0) to front (1) */
  a: Stretch;
  y0: Stretch;
  y1: Stretch;
  /** How rounded the section and the corners in plan are: 0 is a box and 1 an oval */
  edge?: number;
  corner?: number;
  /** How much the top is set in: towards the middle, at the back and at the front */
  sinks?: number;
  behind?: number;
  inFront?: number;
}
/** Volume with rounded corners, centred across */
function bump(p: Piece, m: THREE.Material, { z: [z0, z1], a, y0, y1, edge = 0.25, corner = 0.25, sinks = 0, behind = 0, inFront = 0 }: Bump) {
  const [nu, nv] = [48, 56];
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const [u, v] = [(i / nu) * Math.PI, (j / nv) * 2 * Math.PI];
    const t = (1 - signOf(Math.cos(u), corner)) / 2;
    const closing = Math.sin(u) ** corner;
    const height = (1 + signOf(Math.sin(v), edge) * closing) / 2;
    const [b0, b1] = [at(y0, t), at(y1, t)];
    pos.push(
      p.w / 2 + signOf(Math.cos(v), edge) * closing * at(a, t) * (1 - sinks * height),
      b0 + (b1 - b0) * height,
      z0 + (z1 - z0) * t + height * (behind * (1 - t) - inFront * t),
    );
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const q = i * (nv + 1) + j;
    idx.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return p.add(g, double(m));
}

const BLACK = () => mat('#1a1b1d', 0.6);
const GLASS = () => mat('#1c2226', 0.08, 0.1);
const HEADLIGHT = () => mat('#eef2f3', 0.15);
const TAIL_LIGHT = () => mat('#a3161b', 0.2);
const PLATE = () => mat('#e9eaea', 0.5);

/** Disc lying towards one side (x axis) */
const slicePiece = (p: Piece, m: THREE.Material, r: number, thick: number, x: number, y: number, z: number) => {
  const o = p.add(new THREE.CylinderGeometry(r, r, thick, 40), m, x, y, z);
  o.rotation.z = Math.PI / 2;
  return o;
};
/** Disc facing forwards or backwards */
const spotlight = (p: Piece, m: THREE.Material, r: number, thick: number, x: number, y: number, z: number) => p.cyl(m, r, thick, x, y, z, true);

/** The two wheels of an axle, with their dark arch. `rim`: radius of the ring. `fin`: material of the flare, if it bulges. */
function axis(p: Piece, z: number, r: number, width: number, rim: number, radii: number, via = p.w / 2, fin?: THREE.Material) {
  const rubber = mat('#18191a', 0.95);
  const ring = mat('#b9bdc0', 0.35, 0.5);
  for (const s of [-1, 1]) {
    const x = (d: number) => p.w / 2 + s * (via - d);
    // The hole in the fender, only above the axle
    p.add(new THREE.CylinderGeometry(r + 0.045, r + 0.045, width, 40, 1, false, 0, Math.PI), double(mat('#0f1011', 0.9)), x(0.012 + width / 2), r, z).rotation.z = Math.PI / 2;
    if (fin) {
      const g = p.add(new THREE.TorusGeometry(r + 0.055, 0.05, 14, 40, Math.PI).scale(1, 1, 1.6), fin, x(0.092), r, z);
      g.rotation.y = Math.PI / 2;
    }
    const t = p.add(new THREE.TorusGeometry(r - 0.045, 0.045, 14, 44).scale(1, 1, width / 0.09), rubber, x(width / 2), r, z);
    t.rotation.y = Math.PI / 2;
    slicePiece(p, mat('#2a2c2f', 0.6), rim + 0.01, width * 0.6, x(width / 2 + 0.01), r, z);
    for (let i = 0; i < radii; i++) {
      const o = p.add(new THREE.BoxGeometry(0.014, rim * 0.92, rim * 0.3), ring, x(0.018));
      const g = (i * 2 * Math.PI) / radii;
      o.position.set(x(0.018), r + Math.cos(g) * rim * 0.5, z + Math.sin(g) * rim * 0.5);
      o.rotation.x = g;
    }
    const edgeLine = p.add(new THREE.TorusGeometry(rim, 0.012, 8, 40), ring, x(0.02), r, z);
    edgeLine.rotation.y = Math.PI / 2;
    slicePiece(p, ring, rim * 0.24, 0.02, x(0.014), r, z);
  }
}
const ceilingOf = (m: Furniture, def: string) => mat((m.ceiling as string | undefined) ?? def, 0.3, 0.05);

export const MICROCARS: Record<string, Constructor> = {
  /** smart #2: two seats, minimal overhangs, teardrop headlights and an arched roof that seems to float */
  'smart-2'(p, m, h) {
    const { w, d } = p;
    const c = w / 2;
    const tones: Tones = { ...TONES, paint: m.color!, ceiling: (m.ceiling as string | undefined) ?? '#17181a' };
    const WHEEL = 0.315;
    const axes = [0.41, 0.41 + 1.875];
    const levels: Level[] = [
      [0.17, d - 0.16, 0.13, c - 0.09], [0.24, d - 0.075, 0.07, c - 0.045], [0.34, d - 0.03, 0.03, c - 0.02], [0.48, d - 0.004, 0.006, c - 0.006], [0.6, d - 0.01, 0.012, c - 0.002], [0.72, d - 0.055, 0.045, c - 0.012],
      [0.81, d - 0.14, 0.095, c - 0.04], [0.88, d - 0.27, 0.13, c - 0.075], [0.935, d - 0.46, 0.155, c - 0.11], [0.975, d - 0.66, 0.175, c - 0.145], [1.02, d - 0.785, 0.19, c - 0.175],
      [1.14, d - 0.96, 0.225, c - 0.215], [1.28, d - 1.17, 0.29, c - 0.265], [1.4, d - 1.38, 0.34, c - 0.32], [h - 0.075, d - 1.55, 0.335, c - 0.375], [h - 0.03, d - 1.72, 0.4, c - 0.46], [h - 0.006, d - 1.92, 0.58, c - 0.62], [h, d - 2.1, 0.75, 0.01],
    ];
    const farOff = (z: number, y: number) => Math.min(...axes.map((e) => Math.hypot(z - e, y - WHEEL)));
    const body = new Bodywork(p, {
      levels, corner: (y) => 0.27 + 0.07 * soft(0.55, 0.85, y) + 0.08 * soft(0.9, 1.1, y), waist: 0.98, cut: [53, 46],
      // Marked fenders around the wheels and a slightly sunken door between them
      relief: (z, y) => (y > 0.95 ? 0 : 0.016 * Math.exp(-(((farOff(z, y) - 0.36) / 0.13) ** 2)) - 0.035 * Math.exp(-(((z - 1.32) / 0.42) ** 2) - ((y - 0.42) / 0.2) ** 2)),
    });
    const flank: Drawing = (g, t) => {
      g.fillStyle = t.paint;
      g.fillRect(0, 0, d, h);
      // Below the waist, dark skirt; above, roof and side window
      stain(g, t.black, [[0.72, 0], [0.72, 0.31], [1.95, 0.24], [2.02, 0]], 0.02);
      stain(g, t.ceiling, [[-0.1, 1.03], [0.3, 1.03], [0.5, 0.985], [1.86, 0.972], [2.3, 0.972], [2.3, 2], [-0.1, 2]], 0.03);
      const moon: [number, number, number?][] = [[0.47, 1.0], [1.79, 0.992], [1.42, 1.385, 0.35], [1.05, 1.47, 0.35], [0.74, 1.42, 0.25], [0.6, 1.24]];
      stain(g, t.joint, moon, 0.08);
      stain(g, t.glass, [[0.52, 1.018], [1.735, 1.01], [1.395, 1.358, 0.33], [1.05, 1.44, 0.33], [0.765, 1.392, 0.22], [0.635, 1.225]], 0.07);
      stripe(g, t.ceiling, 0.035, [[0.77, 1.0], [0.87, 1.42]]);
      stripe(g, t.ceiling, 0.028, [[1.6, 1.0], [1.57, 1.17]]);
      // Door, charging flap and handle
      stripe(g, t.joint, 0.007, [[1.86, 0.98], [1.9, 0.8], [1.88, 0.5], [1.84, 0.24]]);
      stripe(g, t.joint, 0.007, [[0.76, 1.0], [0.79, 0.8], [0.84, 0.62], [0.96, 0.4], [1.0, 0.3]]);
      stripe(g, t.joint, 0.005, [[0.5, 0.68], [0.7, 0.68], [0.7, 0.87], [0.5, 0.87]], true, 0.04);
      stripe(g, t.joint, 0.034, [[0.92, 0.835], [1.08, 0.835]]);
      stripe(g, t.paint, 0.024, [[0.9, 0.845], [1.09, 0.845]]);
      for (const e of axes) opening(g, e, WHEEL, WHEEL + 0.042);
    };
    const front: Drawing = (g, t) => {
      g.fillStyle = t.paint;
      g.fillRect(0, 0, w, h);
      stain(g, t.black, [[0, 0], [w, 0], [w, 0.215], [0, 0.215]]);
      stain(g, t.ceiling, [[0, 0.985], [w, 0.985], [w, 2], [0, 2]]);
      stain(g, t.glass, [[c - 0.63, 1.03], [c + 0.63, 1.03], [c + 0.5, 1.44], [c - 0.5, 1.44]], 0.05);
      // Bonnet and grille with staggered slots
      stripe(g, t.joint, 0.006, [[c - 0.62, 0.9], [c - 0.45, 0.835], [c, 0.815], [c + 0.45, 0.835], [c + 0.62, 0.9]]);
      for (let i = 0; i < 9; i++) {
        const y = 0.29 + i * 0.034;
        const middle = 0.47 - Math.max(0, Math.abs(i - 4) - 2) ** 2 * 0.022;
        for (let x = -middle + (i % 2 ? 0.05 : 0); x < middle - 0.04; x += 0.088) stripe(g, t.joint, 0.017, [[c + x, y], [c + x + 0.05, y]]);
      }
      stripe(g, t.joint, 0.005, [[c - 0.51, 0.265], [c + 0.51, 0.265], [c + 0.54, 0.43], [c + 0.48, 0.595], [c - 0.48, 0.595], [c - 0.54, 0.43]], true, 0.09);
    };
    const backPanel: Drawing = (g, t) => {
      g.fillStyle = t.paint;
      g.fillRect(0, 0, w, h);
      stain(g, t.black, [[0, 0], [w, 0], [w, 0.25], [c + 0.5, 0.25], [c + 0.44, 0.33], [c - 0.44, 0.33], [c - 0.5, 0.25], [0, 0.25]], 0.03);
      stripe(g, t.metal, 0.012, [[c - 0.3, 0.235], [c - 0.24, 0.285], [c + 0.24, 0.285], [c + 0.3, 0.235]]);
      stain(g, t.ceiling, [[0, 1.03], [c - 0.62, 1.0], [c, 0.985], [c + 0.62, 1.0], [w, 1.03], [w, 2], [0, 2]], 0.02);
      stain(g, t.glass, [[c - 0.62, 1.03], [c, 1.012], [c + 0.62, 1.03], [c + 0.49, 1.4], [c - 0.49, 1.4]], 0.05);
      // Tailgate: cut, handle and number plate recess
      stripe(g, t.joint, 0.008, [[c - 0.64, 1.0], [c - 0.52, 0.8], [c - 0.52, 0.56], [c - 0.42, 0.485], [c + 0.42, 0.485], [c + 0.52, 0.56], [c + 0.52, 0.8], [c + 0.64, 1.0]]);
      stripe(g, t.joint, 0.016, [[c - 0.36, 0.825], [c + 0.36, 0.825]]);
    };
    body.dressUp(print('smart-flank', d, h, flank, tones), print('smart-front', w, h, front, tones), print('smart-backPanel', w, h, backPanel, tones));
    const black = BLACK();
    // Dark base seen through the wheel arches and from below
    const dark = double(mat('#0d0e0f', 0.95));
    p.box(dark, 0.3, w - 0.3, 0.16, 0.74, 0.1, d - 0.16, 0.04);
    p.box(dark, 0.07, w - 0.07, 0.165, 0.5, axes[0] + 0.34, axes[1] - 0.34, 0.03);
    const face = print('smart-rim', 0.46, 0.46, (g, t) => {
      const r = 0.23;
      const disc = (radius: number, tone: string) => { g.fillStyle = tone; g.beginPath(); g.arc(r, r, radius, 0, Math.PI * 2); g.fill(); };
      disc(0.226, t.metal);
      disc(0.212, t.black);
      // Five spokes with a light edge
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const q = (radius: number, da: number): [number, number] => [r + Math.cos(a + da) * radius, r + Math.sin(a + da) * radius];
        stain(g, t.metal, [q(0.218, -0.34), q(0.218, 0.34), q(0.15, 0.2), q(0.085, 0.24), q(0.085, -0.24), q(0.15, -0.2)]);
        stain(g, t.black, [q(0.219, -0.27), q(0.225, 0), q(0.219, 0.27), q(0.155, 0.12), q(0.155, -0.12)]);
        stain(g, t.joint, [q(0.19, 0.44), q(0.19, 0.82), q(0.12, 0.76), q(0.12, 0.5)], 0.012);
      }
      disc(0.088, t.black);
      disc(0.03, t.metal);
      disc(0.022, t.joint);
    }, tones, 900);
    const rubber = mat('#1b1c1d', 0.92);
    for (const s of [-1, 1]) {
      for (const [z, width] of [[axes[0], 0.215], [axes[1], 0.195]]) {
        wheel(p, c + s * (c - 0.022 - width / 2), z, s, WHEEL, width, face, rubber);
        step(p, z, s, WHEEL + 0.045, 0.24, dark, 0.1);
      }
      // Teardrop headlights, with the tip towards the middle and the light as a triangle
      body.patch(s, [83, 38], [0.655, 0.895], 0.012, (a, b) => print(`smart-headlight${s}`, a, b, (g, t) => {
        if (s < 0) { g.translate(a, 0); g.scale(-1, 1); }
        // From the inner tip (0) to the outer corner (1)
        const teardrop = (k: number, r: number, tone: string) => stain(g, tone, ([[0.01, 0.46], [0.86, 1.02], [0.98, 0.72], [0.8, -0.02]] as [number, number][]).map(([x, y]) => [a * (0.6 + (x - 0.6) * k), b * (0.55 + (y - 0.55) * k)]), r);
        teardrop(1, 0.045, t.black);
        teardrop(0.8, 0.036, t.light);
        teardrop(0.62, 0.028, t.headlight);
        const round = (x: number, y: number, r: number, tone: string) => { g.fillStyle = tone; g.beginPath(); g.arc(a * x, b * y, r, 0, Math.PI * 2); g.fill(); };
        round(0.68, 0.58, 0.036, t.glass);
        round(0.68, 0.58, 0.024, t.pale);
      }, tones, 1200));
      // Vertical air intakes at the corners
      body.patch(s, [60, 46], [0.27, 0.56], 0.004, (a, b) => print(`smart-intake`, a, b, (g, t) => {
        stain(g, t.black, [[a * 0.1, 0.004], [a * 0.9, 0.004], [a * 0.9, b - 0.004], [a * 0.1, b - 0.004]], a * 0.38);
        stain(g, t.joint, [[a * 0.3, 0.03], [a * 0.72, 0.03], [a * 0.72, b - 0.03], [a * 0.3, b - 0.03]], a * 0.18);
      }, tones, 900));
      // Round tail lights on the rear edge
      body.patch(s, [-79, -36], [0.66, 0.96], 0.014, (a, b) => print('smart-tailLight', a, b, (g, t) => {
        const ovalShape = (k: number, tone: string) => { g.fillStyle = tone; g.beginPath(); g.ellipse(a / 2, b / 2, (a / 2) * k, (b / 2) * k, 0, 0, Math.PI * 2); g.fill(); };
        ovalShape(0.97, t.black);
        ovalShape(0.76, t.red);
        ovalShape(0.66, t.joint);
        g.save();
        g.beginPath();
        g.ellipse(a / 2, b / 2, a * 0.31, b * 0.31, 0, 0, Math.PI * 2);
        g.clip();
        for (let i = 0; i < 12; i++) stripe(g, t.red, 0.006, [[0, b * (0.2 + i * 0.055)], [a, b * (0.2 + i * 0.055)]]);
        g.restore();
        ovalShape(0.26, t.black);
      }, tones, 1000));
      // Mirror: oval shell on a short foot
      const x = c + s * (c - 0.075);
      p.box(black, Math.min(x, x + s * -0.11), Math.max(x, x + s * -0.11), 0.985, 1.015, 1.78, 1.85, 0.01);
      const scallop = p.add(new THREE.SphereGeometry(0.1, 28, 18).scale(0.98, 0.66, 0.5), mat(tones.ceiling, 0.22), x, 1.055, 1.81);
      scallop.rotation.y = s * -0.12;
      p.add(new THREE.CircleGeometry(0.082, 28).scale(1, 0.62, 1), mat('#9fb0b8', 0.05, 0.9), x, 1.055, 1.77).rotation.y = Math.PI;
    }
    p.box(PLATE(), c - 0.24, c + 0.24, 0.365, 0.475, d - 0.04, d - 0.001, 0.004);
    p.box(PLATE(), c - 0.24, c + 0.24, 0.62, 0.73, 0.001, 0.06, 0.004);
  },
  /** Microlino: two-seat bubble that opens at the front, narrow at the back and with headlights in the mirrors */
  microlino(p, m, h) {
    const { w, d } = p;
    const c = w / 2;
    const tones: Tones = { ...TONES, paint: m.color!, ceiling: (m.ceiling as string | undefined) ?? '#f1efe9' };
    const WHEEL = 0.272;
    const [zt, zd] = [0.41, 0.41 + 1.566];
    const levels: Level[] = [
      [0.19, d - 0.19, 0.12, c - 0.07], [0.28, d - 0.075, 0.07, c - 0.025], [0.36, d - 0.02, 0.03, c - 0.008], [0.44, d - 0.002, 0.002, c - 0.004], [0.49, d - 0.028, 0.012, c - 0.006], [0.54, d - 0.06, 0.028, c - 0.012],
      [0.69, d - 0.1, 0.062, c - 0.035], [0.77, d - 0.128, 0.092, c - 0.052], [0.83, d - 0.158, 0.165, c - 0.066], [0.92, d - 0.205, 0.24, c - 0.09], [0.99, d - 0.255, 0.31, c - 0.112], [1.04, d - 0.32, 0.36, c - 0.13],
      [1.2, d - 0.5, 0.51, c - 0.18], [1.34, d - 0.66, 0.655, c - 0.235], [1.42, d - 0.765, 0.735, c - 0.285], [h - 0.035, d - 0.85, 0.85, c - 0.35], [h - 0.016, d - 1.0, 1.02, c - 0.5], [h - 0.01, d - 1.15, 1.2, 0.01],
    ];
    const body = new Bodywork(p, {
      levels, corner: (y) => 0.36 + 0.07 * soft(0.9, 1.1, y), waist: 1.0, cut: [48, 45],
      // It narrows towards the back; at the front, fenders that bulge over the wheels
      relief: (z, y) => -0.19 * Math.max(0, 1 - z / (d * 0.72)) ** 1.5 - 0.022 * soft(0.55, 0.8, y) * soft(1.4, 1.9, z) + (y < 0.9 ? 0.012 * Math.exp(-(((Math.hypot(z - zd, y - WHEEL) - 0.38) / 0.09) ** 2)) : 0),
    });
    const flank: Drawing = (g, t) => {
      g.fillStyle = t.paint;
      g.fillRect(0, 0, d, h);
      g.fillStyle = t.ceiling;
      g.fillRect(0, 0.985, d, h);
      // Arched side window, with its black frame and split glass
      stain(g, t.joint, [[d - 0.5, 1.012, 0.02], [d - 0.86, 1.42, 0.05], [d - 1.5, 1.425, 0.7], [d - 1.82, 1.24, 0.6], [d - 1.99, 1.012, 0.03]]);
      stain(g, t.glass, [[d - 0.6, 1.035, 0.03], [d - 0.88, 1.39, 0.05], [d - 1.48, 1.395, 0.7], [d - 1.78, 1.22, 0.6], [d - 1.94, 1.035, 0.03]]);
      stripe(g, t.joint, 0.018, [[d - 1.15, 1.39], [d - 1.28, 1.03]]);
      // Front door, tailgate and rear cover
      stripe(g, t.joint, 0.007, [[d - 0.47, 1.05], [d - 0.38, 0.88], [d - 0.27, 0.67], [d - 0.15, 0.49]]);
      stripe(g, t.joint, 0.005, [[0, 0.815], [0.24, 0.795], [0.3, 0.755], [0.27, 0.6], [0.2, 0.42]]);
      // Light strip that turns the corner, and tail lights
      stain(g, t.joint, [[d, 0.915], [d - 0.71, 0.915], [d - 0.735, 0.883], [d, 0.883]]);
      stripe(g, t.light, 0.01, [[d, 0.899], [d - 0.34, 0.899]]);
      stain(g, t.joint, [[-0.02, 0.735], [0.19, 0.715], [0.17, 0.668], [-0.02, 0.672]], 0.008);
      stain(g, t.red, [[-0.02, 0.722], [0.172, 0.704], [0.158, 0.68], [-0.02, 0.684]], 0.005);
      stain(g, t.red, [[0.57, 0.445], [0.72, 0.452], [0.72, 0.43], [0.57, 0.423]], 0.005);
      opening(g, zd, WHEEL + 0.012, WHEEL + 0.055);
      // The rear wheel is half covered by a straight cut
      clearOut(g, [[-0.1, -0.1], [0.72, -0.1], [0.72, 0.2], [0.585, 0.385], [0.52, 0.41], [-0.1, 0.41]]);
      clearOut(g, [[-0.1, -0.1], [d - 0.3, -0.1], [d - 0.3, 0.215], [-0.1, 0.215]]);
    };
    const front: Drawing = (g, t) => {
      g.fillStyle = t.paint;
      g.fillRect(0, 0, w, h);
      g.fillStyle = t.ceiling;
      g.fillRect(0, 0.985, w, h);
      stain(g, t.joint, [[c - 0.565, 1.035], [c + 0.565, 1.035], [c + 0.43, 1.425], [c - 0.43, 1.425]], 0.07);
      stain(g, t.glass, [[c - 0.525, 1.06], [c + 0.525, 1.06], [c + 0.405, 1.4], [c - 0.405, 1.4]], 0.06);
      stripe(g, t.joint, 0.012, [[c - 0.38, 1.075], [c - 0.05, 1.085], [c + 0.24, 1.045]]);
      stain(g, t.joint, [[0, 0.915], [w, 0.915], [w, 0.883], [0, 0.883]]);
      stripe(g, t.light, 0.011, [[0, 0.899], [w, 0.899]]);
      stripe(g, t.joint, 0.008, [[c - 0.62, 0.56], [c - 0.57, 0.5], [c - 0.45, 0.468], [c, 0.455], [c + 0.45, 0.468], [c + 0.57, 0.5], [c + 0.62, 0.56]]);
      stain(g, t.joint, [[c - 0.47, 0.19], [c - 0.38, 0.25], [c + 0.38, 0.25], [c + 0.47, 0.19]], 0.015);
    };
    const backPanel: Drawing = (g, t) => {
      g.fillStyle = t.paint;
      g.fillRect(0, 0, w, h);
      g.fillStyle = t.ceiling;
      g.fillRect(0, 0.985, w, h);
      stain(g, t.joint, [[c - 0.42, 1.015], [c + 0.42, 1.015], [c + 0.33, 1.355], [c - 0.33, 1.355]], 0.05);
      stain(g, t.glass, [[c - 0.39, 1.035], [c + 0.39, 1.035], [c + 0.31, 1.335], [c - 0.31, 1.335]], 0.04);
      stripe(g, t.joint, 0.007, [[c - 0.44, 0.985], [c - 0.41, 0.815], [c + 0.41, 0.815], [c + 0.44, 0.985]]);
      stain(g, t.joint, [[0, 0.672], [w, 0.672], [w, 0.735], [0, 0.735]]);
      stain(g, t.red, [[0, 0.684], [w, 0.684], [w, 0.722], [0, 0.722]]);
      for (const x of [-0.12, 0.12]) stripe(g, t.joint, 0.006, [[c + x, 0.68], [c + x, 0.726]]);
      clearOut(g, [[-0.1, -0.1], [w + 0.1, -0.1], [w + 0.1, 0.41], [c + 0.42, 0.37], [c + 0.36, 0.26], [c - 0.36, 0.26], [c - 0.42, 0.37], [-0.1, 0.41]]);
      stain(g, t.black, [[c - 0.4, 0.2], [c - 0.31, 0.385], [c + 0.31, 0.385], [c + 0.4, 0.2]], 0.02);
      for (const s of [-1, 1]) { g.fillStyle = t.red; g.beginPath(); g.arc(c + s * 0.4, 0.42, 0.017, 0, Math.PI * 2); g.fill(); }
    };
    body.dressUp(print('microlino-flank', d, h, flank, tones), print('microlino-front', w, h, front, tones), print('microlino-backPanel', w, h, backPanel, tones));
    // Dark base seen through the wheel arches and from below
    const dark = double(mat('#0d0e0f', 0.95));
    p.box(dark, 0.29, w - 0.29, 0.2, 0.62, 0.1, d - 0.22, 0.04);
    p.box(dark, 0.12, w - 0.12, 0.2, 0.4, zt + 0.33, zd - 0.33, 0.03);
    const face = print('microlino-rim', 0.42, 0.42, (g, t) => {
      const r = 0.21;
      const disc = (radius: number, tone: string) => { g.fillStyle = tone; g.beginPath(); g.arc(r, r, radius, 0, Math.PI * 2); g.fill(); };
      disc(0.209, t.joint);
      disc(0.186, t.pale);
      disc(0.178, '#f3f4f3');
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 3;
        stripe(g, t.joint, 0.013, [[r + Math.cos(a) * 0.07, r + Math.sin(a) * 0.07], [r + Math.cos(a) * 0.15, r + Math.sin(a) * 0.15]]);
      }
      disc(0.062, t.joint);
      disc(0.052, t.black);
    }, tones, 900);
    const rubber = mat('#1b1c1d', 0.92);
    for (const s of [-1, 1]) {
      const via = [0.205, 0.02];
      [zt, zd].forEach((z, i) => {
        wheel(p, c + s * (c - via[i] - 0.0725), z, s, WHEEL, 0.145, face, rubber);
        step(p, z, s, WHEEL + 0.055, 0.2, dark, via[i] + (i ? 0.08 : 0.1));
      });
      // Mirror and headlight in one cylinder, with the arm to the bodywork
      const x = c + s * (c - 0.063);
      const tube = (r0: number, r1: number, z0: number, z1: number, q: THREE.Material) => {
        const o = p.add(new THREE.CylinderGeometry(r1, r0, z1 - z0, 36), q, x, 1.06, (z0 + z1) / 2);
        o.rotation.x = Math.PI / 2;
      };
      const [a, b] = [x, c + s * (c - 0.2)];
      p.box(mat('#17181a', 0.5), Math.min(a, b), Math.max(a, b), 1.015, 1.045, d - 0.66, d - 0.58, 0.01);
      tube(0.06, 0.0625, d - 0.735, d - 0.565, mat(tones.paint, 0.28));
      tube(0.0625, 0.054, d - 0.565, d - 0.51, mat(tones.ceiling, 0.25));
      tube(0.047, 0.047, d - 0.52, d - 0.506, mat('#8d979c', 0.15, 0.6));
      tube(0.036, 0.036, d - 0.52, d - 0.502, HEADLIGHT());
      tube(0.054, 0.054, d - 0.739, d - 0.73, mat('#9fb0b8', 0.05, 0.9));
    }
    // Canvas roof and blank number plates
    body.canvasCloth(mat('#1d1e20', 0.95), c - 0.33, c + 0.33, 0.98, d - 0.92, 0.012);
    p.box(PLATE(), c - 0.24, c + 0.24, 0.3, 0.405, d - 0.09, d - 0.002, 0.004);
    p.box(PLATE(), c - 0.24, c + 0.24, 0.52, 0.625, 0.02, 0.1, 0.004);
  },
  /** Microverdi, by Micro: tiny boxy off-roader, with four round headlights and the spare wheel on the tailgate */
  microverdi(p, m, h) {
    const c = p.w / 2;
    const a = c - 0.07;
    const paint = mat(m.color!, 0.4);
    const ceiling = ceilingOf(m, '#f1efe9');
    const black = BLACK();
    const zr = 0.17;
    const [zt, zd] = [0.605, 0.605 + 1.9];
    const zp = zd - 0.62;
    // Frame, body box and flat bonnet
    p.box(black, c - a + 0.05, c + a - 0.05, 0.27, 0.45, zr + 0.05, p.d - 0.08, 0.02);
    p.box(paint, c - a, c + a, 0.4, 0.9, zr, zp + 0.05, 0.035);
    p.box(paint, c - a + 0.01, c + a - 0.01, 0.45, 0.88, zp - 0.05, p.d - 0.07, 0.04);
    p.box(paint, c - a + 0.16, c + a - 0.16, 0.86, 0.9, zp, p.d - 0.14, 0.018);
    // Cabin: windows, pillars and hard top in another colour
    const [y0, y1] = [0.88, h - 0.07];
    profile(p, GLASS(), [[zr + 0.03, y0 - 0.01], [zr + 0.04, y1 + 0.02], [zp - 0.15, y1 + 0.02], [zp + 0.02, y0 - 0.01]], c, 2 * a - 0.09, 0.012);
    bump(p, ceiling, { z: [zr + 0.02, zp - 0.12], a: a - 0.055, y0: y1 - 0.02, y1: h - 0.02, edge: 0.18, corner: 0.1 });
    for (const s of [-1, 1]) {
      const post = (za: number, zb: number, g: number, q: THREE.Material) => {
        const [A, B] = [new THREE.Vector3(c + s * (a - 0.03), y0 - 0.01, za), new THREE.Vector3(c + s * (a - 0.065), y1 + 0.01, zb)];
        const o = p.add(new THREE.BoxGeometry(0.05, A.distanceTo(B), g), q);
        o.position.copy(A).add(B).multiplyScalar(0.5);
        o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      };
      post(zp + 0.005, zp - 0.155, 0.055, paint);
      post(1.02, 1.02, 0.1, paint);
      // Rear side of the hard top, with its window
      profile(p, ceiling, [[zr + 0.02, y0 - 0.01], [zr + 0.04, y1 + 0.02], [0.96, y1 + 0.02], [0.96, y0 - 0.01]], c + s * (a - 0.045), 0.05, 0.01);
      profile(p, GLASS(), [[zr + 0.2, y0 + 0.1], [zr + 0.21, y1 - 0.07], [0.84, y1 - 0.07], [0.84, y0 + 0.1]], c + s * (a - 0.024), 0.02, 0.008);
      p.box(black, c + s * (a - 0.15) - 0.014, c + s * (a - 0.15) + 0.014, h - 0.03, h - 0.002, 0.45, zp - 0.3, 0.01);
      const l = c + s * a;
      // Black fenders and running board, door and mirror
      for (const z of [zt, zd]) {
        const formShape = new THREE.Shape([[-0.42, 0.33], [-0.34, 0.62], [-0.24, 0.69], [0.24, 0.69], [0.34, 0.62], [0.42, 0.33]].map(([u, v]) => new THREE.Vector2(u, v)));
        const opening = new THREE.Path();
        opening.absarc(0, 0.29, 0.325, -0.1, Math.PI + 0.1);
        formShape.holes.push(opening);
        const g = new THREE.ExtrudeGeometry(formShape, { depth: 0.1, bevelEnabled: false }).rotateY(-Math.PI / 2);
        p.add(g, double(black), s > 0 ? l + 0.055 : l + 0.045, 0, z);
      }
      p.box(black, l - 0.03, l + 0.03, 0.31, 0.41, zt + 0.4, zd - 0.4, 0.015);
      p.box(black, l - 0.004, l + 0.003, 0.43, 0.88, 1.07, 1.076);
      p.box(black, l - 0.004, l + 0.003, 0.43, 0.88, zp - 0.03, zp - 0.024);
      p.box(black, l - 0.01, l + 0.012, 0.77, 0.8, 1.12, 1.26, 0.005);
      p.box(black, l + (s > 0 ? -0.03 : -0.06), l + (s > 0 ? 0.06 : 0.03), 0.94, 1.08, zp - 0.1, zp - 0.04, 0.02);
      // Double headlights, indicators and tail lights
      for (const [d, r] of [[0.13, 0.088], [0.29, 0.056]] as const) {
        spotlight(p, HEADLIGHT(), r, 0.03, c + s * (a - d), 0.68, p.d - 0.062);
        spotlight(p, mat('#3a3f43', 0.3), r * 0.74, 0.034, c + s * (a - d), 0.68, p.d - 0.061);
        spotlight(p, HEADLIGHT(), r * 0.5, 0.038, c + s * (a - d), 0.68, p.d - 0.06);
      }
      p.box(TAIL_LIGHT(), c + s * (a - 0.08) - 0.045, c + s * (a - 0.08) + 0.045, 0.58, 0.78, zr - 0.012, zr + 0.02, 0.008);
    }
    // Black front from side to side with the headlights and slats, and a bumper with its grey guard
    p.box(black, c - a + 0.015, c + a - 0.015, 0.5, 0.82, p.d - 0.12, p.d - 0.064, 0.04);
    for (let i = -7; i <= 7; i++) p.box(mat('#0d0e0f', 0.9), c + i * 0.034 - 0.009, c + i * 0.034 + 0.009, 0.62, 0.75, p.d - 0.066, p.d - 0.06);
    p.box(mat('#a9adb0', 0.45, 0.3), c - 0.32, c + 0.32, 0.29, 0.35, p.d - 0.09, p.d - 0.01, 0.02);
    p.box(mat('#a9adb0', 0.45, 0.3), c - 0.32, c + 0.32, 0.29, 0.35, zr - 0.05, zr + 0.03, 0.02);
    p.box(black, c - a - 0.02, c + a + 0.02, 0.33, 0.48, p.d - 0.12, p.d - 0.008, 0.03);
    p.box(black, c - a - 0.02, c + a + 0.02, 0.33, 0.48, zr - 0.07, zr + 0.06, 0.03);
    // Tailgate joint, rear window and spare wheel
    spotlight(p, mat('#18191a', 0.95), 0.27, 0.13, c + 0.12, 0.74, 0.085);
    spotlight(p, mat('#b9bdc0', 0.35, 0.5), 0.165, 0.01, c + 0.12, 0.74, 0.016);
    spotlight(p, black, 0.05, 0.016, c + 0.12, 0.74, 0.012);
    p.box(black, c - 0.07 + 0.12, c + 0.07 + 0.12, 0.66, 0.82, 0.13, zr + 0.01);
    axis(p, zt, 0.3, 0.165, 0.18, 5, c - 0.008);
    axis(p, zd, 0.3, 0.165, 0.18, 5, c - 0.008);
    p.box(PLATE(), c - 0.26, c + 0.26, 0.35, 0.46, p.d - 0.006, p.d);
    p.box(PLATE(), c - 0.5, c - 0.2, 0.52, 0.66, zr - 0.008, zr + 0.01);
  },
  /** Zero LS3 scooter: 1,330 mm wheelbase, seat at 780 mm and 14 and 13 inch wheels. The top box and the windscreen are asked for with `chest` and `dome`. */
  scooter(p, m, h) {
    const c = p.w / 2;
    const paint = mat(m.color!, 0.25, 0.1);
    const black = BLACK();
    const rubber = mat('#151617', 0.95);
    const iron = mat('#2b2d30', 0.45, 0.4);
    const silver = mat('#b9bcbe', 0.3, 0.6);
    const [rt, rd] = [0.243, 0.266];
    const zd = p.d - rd - 0.002;
    const zt = zd - 1.33;
    for (const [z, r, g, ll] of [[zt, rt, 0.13, 0.165], [zd, rd, 0.11, 0.178]] as const) {
      const e = (r - ll) / 2;
      p.add(new THREE.TorusGeometry(r - e, e, 14, 48).scale(1, 1, g / 2 / e), rubber, c, r, z).rotation.y = Math.PI / 2;
      p.add(new THREE.TorusGeometry(ll, 0.012, 8, 40).scale(1, 1, 3), iron, c, r, z).rotation.y = Math.PI / 2;
      slicePiece(p, iron, 0.05, 0.12, c, r, z);
      for (let i = 0; i < 5; i++) {
        const w = (i * 2 * Math.PI) / 5;
        bar(p, [c, r, z], [c, r + Math.cos(w) * ll, z + Math.sin(w) * ll], 0.014, iron);
      }
      slicePiece(p, silver, 0.11, 0.005, c + 0.07, r, z);
    }
    // Fork with a 25° rake and mudguard
    const tan = Math.tan((25 * Math.PI) / 180);
    const dir = (y: number) => zd - (y - rd) * tan;
    const dark = mat('#35383c', 0.5, 0.2);
    for (const s of [-1, 1]) bar(p, [c + s * 0.085, rd, zd], [c + s * 0.085, 0.62, dir(0.62)], 0.019, iron);
    profile(p, dark, [[zd - 0.23, 0.33], [zd - 0.2, 0.47], [zd - 0.1, 0.56], [zd + 0.08, 0.54], [zd + 0.12, 0.5], [zd - 0.02, 0.5], [zd - 0.12, 0.42], [zd - 0.17, 0.32]], c, 0.15, 0.012);
    // Leg shield that comes down to the footboard in one piece, black inside
    const z = (d: number) => zt + d;
    profile(p, paint, [[z(0.96), 1.0], [z(1.02), 1.02], [z(1.24), 0.83], [z(1.29), 0.74], [z(1.19), 0.54], [z(1.09), 0.29], [z(1.02), 0.18], [z(0.38), 0.18], [z(0.28), 0.3], [z(0.61), 0.34], [z(0.93), 0.34], [z(1.03), 0.6]], c, 0.36, 0.04);
    profile(p, black, [[z(0.9), 0.98], [z(0.99), 1.0], [z(1.06), 0.6], [z(0.96), 0.35], [z(0.9), 0.35], [z(0.96), 0.6]], c, 0.32, 0.02);
    profile(p, black, [[z(0.4), 0.13], [z(0.4), 0.22], [z(1.0), 0.22], [z(0.98), 0.13]], c, 0.38, 0.02);
    p.box(black, c - 0.17, c + 0.17, 0.33, 0.352, z(0.56), z(0.95), 0.008);
    for (const s of [-1, 1]) {
      const f = p.box(HEADLIGHT(), c + s * 0.075 - 0.07, c + s * 0.075 + 0.07, 0.785, 0.83, z(1.225), z(1.255), 0.012);
      f.rotation.set(-0.75, 0, s * 0.25);
      p.box(mat('#c8792b', 0.35), c + s * 0.08 - 0.012, c + s * 0.08 + 0.012, 0.44, 0.48, zd - 0.05, zd - 0.01, 0.006);
      // Swingarm and shock absorber
      bar(p, [c + s * 0.095, rt, zt], [c + s * 0.12, 0.31, z(0.36)], 0.03, silver);
      bar(p, [c + s * 0.12, rt + 0.03, z(0.02)], [c + s * 0.12, 0.6, z(0.03)], 0.022, iron);
      bar(p, [c + s * 0.13, 0.8, z(0.02)], [c + s * 0.12, 0.85, z(-0.2)], 0.012, black);
    }
    // Rear body, black gap under the seat and seat at its height
    profile(p, paint, [[z(-0.16), 0.74], [z(-0.04), 0.52], [z(0.26), 0.3], [z(0.4), 0.28], [z(0.44), 0.62], [z(0.5), 0.72], [z(0.1), 0.79]], c, 0.34, 0.05);
    profile(p, black, [[z(0.36), 0.3], [z(0.36), 0.74], [z(0.6), 0.72], [z(0.54), 0.56], [z(0.6), 0.34]], c, 0.28, 0.03);
    bump(p, mat('#202123', 0.85), { z: [z(-0.14), z(0.64)], a: line([0, 0.12], [0.5, 0.17], [1, 0.12]), y0: line([0, 0.76], [0.6, 0.72], [1, 0.62]), y1: line([0, 0.85], [0.42, 0.86], [0.6, 0.79], [1, 0.76]), edge: 0.5, corner: 0.35 });
    p.box(TAIL_LIGHT(), c - 0.09, c + 0.09, 0.71, 0.75, z(-0.17), z(-0.12), 0.012);
    // Rear mudguard and blank number plate
    profile(p, dark, [[z(-0.02), 0.55], [z(-0.16), 0.53], [z(-0.28), 0.4], [z(-0.305), 0.3], [z(-0.26), 0.36], [z(-0.15), 0.49]], c, 0.14, 0.006);
    p.box(PLATE(), c - 0.1, c + 0.1, 0.42, 0.58, z(-0.262), z(-0.255)).rotation.x = 0.35;
    // Handlebar, grips, screen and mirrors
    const zm = zt + 0.87;
    bump(p, black, { z: [zm - 0.08, zm + 0.1], a: 0.15, y0: 0.96, y1: 1.07, edge: 0.6, corner: 0.6 });
    p.box(mat('#23303d', 0.2), c - 0.06, c + 0.06, 1.05, 1.085, zm - 0.05, zm + 0.02, 0.01).rotation.x = 0.5;
    const height = m.dome ? h - 0.11 : h;
    for (const s of [-1, 1]) {
      bar(p, [c + s * 0.1, 1.02, zm], [c + s * (c - 0.03), 1.035, zm - 0.07], 0.013, iron);
      bar(p, [c + s * (c - 0.14), 1.032, zm - 0.055], [c + s * (c - 0.005), 1.035, zm - 0.075], 0.018, rubber);
      bar(p, [c + s * 0.17, 1.03, zm - 0.01], [c + s * 0.25, height - 0.05, zm - 0.02], 0.006, black);
      p.add(new THREE.SphereGeometry(0.055, 20, 14).scale(1.25, 0.85, 0.3), black, c + s * 0.25, height - 0.047, zm - 0.02);
    }
    if (m.dome) {
      const smoked = mat('#aeb9bd', 0.08).clone();
      Object.assign(smoked, { transparent: true, opacity: 0.4 });
      const o = bump(p, smoked, { z: [-0.006, 0.006], a: 0.17, y0: 0, y1: (h - 1.02) / Math.cos(0.32), edge: 0.5, corner: 0.9, sinks: 0.25 });
      o.position.set(0, 1.02, zm + 0.13);
      o.rotation.x = -0.32;
    }
    if (m.chest) {
      p.box(iron, c - 0.1, c + 0.1, 0.87, 0.89, z(-0.34), z(-0.05), 0.006);
      bump(p, black, { z: [0, 0.42], a: 0.2, y0: 0.89, y1: 1.19, edge: 0.35, corner: 0.35, sinks: 0.1 });
      bump(p, TAIL_LIGHT(), { z: [0, 0.05], a: 0.12, y0: 1.0, y1: 1.04, edge: 0.6, corner: 0.6 });
    }
  },
};
