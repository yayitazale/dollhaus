import * as THREE from 'three';
import { Bodywork, type Drawing, type Level, opening, print, soft, stain, step, stripe, TONES, type Tones, wheel } from './bodywork';
import type { Constructor } from './furniture';
import { mat } from './paint';

/** A five-door car of no brand, drawn to the size it is given. `ceiling` is the colour of the roof. */
export const car: Constructor = (p, m, h) => {
  const { w, d } = p;
  const c = w / 2;
  const tones: Tones = { ...TONES, paint: m.color!, ceiling: (m.ceiling as string | undefined) ?? '#17181a' };
  const WHEEL = 0.325;
  const axles = [0.19 * d, 0.81 * d];
  // Heights of the drawing, for a car 1.48 m high; the cabin stretches with the roof
  const k = (y: number) => (y <= 0.9 ? y : 0.9 + ((y - 0.9) * (h - 0.9)) / 0.58);
  const levels = ([
    [0.18, 0.16, 0.18, 0.1], [0.25, 0.06, 0.08, 0.05], [0.36, 0.02, 0.03, 0.02], [0.5, 0, 0.01, 0.005], [0.62, 0.02, 0, 0], [0.72, 0.07, 0.015, 0.008],
    [0.79, 0.2, 0.035, 0.025], [0.85, 0.48, 0.05, 0.045], [0.9, 0.82, 0.065, 0.07], [0.945, 1.08, 0.085, 0.1], [1.0, 1.23, 0.12, 0.125],
    [1.12, 1.44, 0.21, 0.17], [1.25, 1.67, 0.32, 0.225], [1.36, 1.9, 0.43, 0.28], [1.42, 2.08, 0.52, 0.335], [1.46, 2.32, 0.7, 0.45], [1.476, 2.6, 0.98, 0.62], [1.48, 2.99, 1.3, 0.89],
  ] as const).map(([y, front, back, side]): Level => [k(y), d - (front * d) / 4.3, (back * d) / 4.3, Math.max(0.01, c - side)]);
  const far = (z: number, y: number) => Math.min(...axles.map((e) => Math.hypot(z - e, y - WHEEL)));
  const body = new Bodywork(p, {
    levels, corner: (y) => 0.24 + 0.1 * soft(0.6, 0.9, y), waist: k(0.93), cut: [50, 42],
    // Fenders that stand out a little and a crease along the doors
    relief: (z, y) => (y > 0.9 ? 0 : 0.014 * Math.exp(-(((far(z, y) - 0.37) / 0.12) ** 2)) - 0.028 * Math.exp(-(((z - d / 2) / 0.8) ** 2) - ((y - 0.44) / 0.16) ** 2)),
  });
  // Lengths measured from the front, as on the levels
  const f = (z: number) => d - (z * d) / 4.3;
  const flank: Drawing = (g, t) => {
    g.fillStyle = t.paint;
    g.fillRect(0, 0, d, h);
    stain(g, t.black, [[0, 0], [0, 0.23], [axles[0], 0.25], [axles[1], 0.25], [d, 0.23], [d, 0]]);
    stain(g, t.ceiling, [[f(4.3), k(1.41)], [f(3.2), k(1.425)], [f(1.95), k(1.41)], [f(1.95), 2], [f(4.3), 2]]);
    // One long window, split by the pillars
    stain(g, t.joint, [[f(1.27), k(0.955)], [f(1.95), k(1.385), 0.12], [f(2.6), k(1.42)], [f(3.35), k(1.4), 0.1], [f(3.85), k(1.05), 0.05], [f(3.75), k(0.985)]], 0.03);
    stain(g, t.glass, [[f(1.37), k(0.975)], [f(1.98), k(1.362), 0.1], [f(2.6), k(1.395)], [f(3.32), k(1.375), 0.1], [f(3.79), k(1.055), 0.05], [f(3.72), k(1.005)]], 0.025);
    stripe(g, t.joint, 0.05, [[f(2.43), k(0.97)], [f(2.47), k(1.41)]]);
    stripe(g, t.joint, 0.035, [[f(3.3), k(0.99)], [f(3.4), k(1.38)]]);
    // Doors, handles, crease and fuel flap
    stripe(g, t.joint, 0.007, [[f(1.4), k(0.95)], [f(1.38), 0.75], [f(1.42), 0.45], [f(1.5), 0.26]]);
    stripe(g, t.joint, 0.007, [[f(2.42), k(0.96)], [f(2.42), 0.6], [f(2.42), 0.26]]);
    stripe(g, t.joint, 0.007, [[f(3.42), k(0.98)], [f(3.38), 0.8], [f(3.12), 0.62], [f(3.02), 0.4], [f(3.0), 0.26]]);
    stripe(g, t.joint, 0.006, [[f(1.5), 0.265], [f(3.0), 0.265]]);
    for (const z of [2.25, 3.2]) {
      stripe(g, t.joint, 0.036, [[f(z), 0.8], [f(z - 0.16), 0.8]]);
      stripe(g, t.paint, 0.022, [[f(z), 0.806], [f(z - 0.16), 0.806]]);
    }
    for (const e of axles) opening(g, e, WHEEL, WHEEL + 0.045);
  };
  const front: Drawing = (g, t) => {
    g.fillStyle = t.paint;
    g.fillRect(0, 0, w, h);
    stain(g, t.black, [[0, 0], [w, 0], [w, 0.22], [0, 0.22]]);
    stain(g, t.joint, [[c - 0.68, k(0.945)], [c + 0.68, k(0.945)], [c + 0.55, k(1.42)], [c - 0.55, k(1.42)]], 0.05);
    stain(g, t.glass, [[c - 0.65, k(0.965)], [c + 0.65, k(0.965)], [c + 0.53, k(1.4)], [c - 0.53, k(1.4)]], 0.045);
    stain(g, t.ceiling, [[0, k(1.425)], [w, k(1.425)], [w, 2], [0, 2]]);
    // Bonnet, thin upper grille and wide lower intake
    stripe(g, t.joint, 0.007, [[c - 0.7, k(0.93)], [c - 0.6, 0.76], [c, 0.745], [c + 0.6, 0.76], [c + 0.7, k(0.93)]]);
    stain(g, t.black, [[c - 0.42, 0.625], [c + 0.42, 0.625], [c + 0.4, 0.675], [c - 0.4, 0.675]], 0.015);
    stain(g, t.black, [[c - 0.58, 0.27], [c + 0.58, 0.27], [c + 0.5, 0.4], [c - 0.5, 0.4]], 0.04);
    for (const y of [0.31, 0.355]) stripe(g, t.joint, 0.012, [[c - 0.5, y], [c + 0.5, y]]);
  };
  const back: Drawing = (g, t) => {
    g.fillStyle = t.paint;
    g.fillRect(0, 0, w, h);
    stain(g, t.black, [[0, 0], [w, 0], [w, 0.24], [c + 0.6, 0.24], [c + 0.52, 0.34], [c - 0.52, 0.34], [c - 0.6, 0.24], [0, 0.24]], 0.03);
    stain(g, t.joint, [[c - 0.62, k(0.985)], [c + 0.62, k(0.985)], [c + 0.52, k(1.38)], [c - 0.52, k(1.38)]], 0.06);
    stain(g, t.glass, [[c - 0.59, k(1.005)], [c + 0.59, k(1.005)], [c + 0.5, k(1.36)], [c - 0.5, k(1.36)]], 0.055);
    stain(g, t.ceiling, [[0, k(1.42)], [w, k(1.42)], [w, 2], [0, 2]]);
    stripe(g, t.joint, 0.03, [[c - 0.06, k(1.0)], [c + 0.26, k(1.05)]]);
    // Tailgate
    stripe(g, t.joint, 0.008, [[c - 0.68, k(1.0)], [c - 0.6, 0.8], [c - 0.58, 0.5], [c, 0.47], [c + 0.58, 0.5], [c + 0.6, 0.8], [c + 0.68, k(1.0)]]);
    stripe(g, t.joint, 0.02, [[c - 0.12, 0.715], [c + 0.12, 0.715]]);
  };
  body.dressUp(print('car-flank', d, h, flank, tones), print('car-front', w, h, front, tones), print('car-back', w, h, back, tones));

  const dark = Object.assign(mat('#0d0e0f', 0.95).clone(), { side: THREE.DoubleSide });
  p.box(dark, 0.32, w - 0.32, 0.17, 0.7, 0.14, d - 0.2, 0.04);
  p.box(dark, 0.08, w - 0.08, 0.175, 0.5, axles[0] + 0.36, axles[1] - 0.36, 0.03);
  const face = print('car-rim', 0.48, 0.48, (g, t) => {
    const r = 0.24;
    const disc = (radius: number, tone: string) => { g.fillStyle = tone; g.beginPath(); g.arc(r, r, radius, 0, Math.PI * 2); g.fill(); };
    disc(0.238, t.black);
    disc(0.224, t.pale);
    // Ten windows in a plain disc
    for (let i = 0; i < 10; i++) {
      const a = (i * 2 * Math.PI) / 10;
      const q = (radius: number, da: number): [number, number] => [r + Math.cos(a + da) * radius, r + Math.sin(a + da) * radius];
      stain(g, t.joint, [q(0.2, -0.2), q(0.2, 0.2), q(0.1, 0.17), q(0.1, -0.17)], 0.012);
    }
    disc(0.045, t.black);
    disc(0.036, t.pale);
  }, { ...tones, pale: '#aeb3b6' }, 900);
  const rubber = mat('#1b1c1d', 0.92);
  const black = mat('#1a1b1d', 0.6);
  for (const s of [-1, 1]) {
    for (const z of axles) {
      wheel(p, c + s * (c - 0.13), z, s, WHEEL, 0.205, face, rubber);
      step(p, z, s, WHEEL + 0.048, 0.3, dark, 0.04);
    }
    // Round light in a rounded housing, and an upright one behind
    body.patch(s, [82, 40], [0.6, 0.77], 0.01, (a, b) => print(`car-headlight${s}`, a, b, (g, t) => {
      if (s < 0) { g.translate(a, 0); g.scale(-1, 1); }
      stain(g, t.black, [[0.004, 0.004], [a - 0.004, 0.004], [a - 0.004, b - 0.004], [0.004, b - 0.004]], b * 0.42);
      const round = (x: number, radius: number, tone: string) => { g.fillStyle = tone; g.beginPath(); g.arc(a * x, b / 2, b * radius, 0, Math.PI * 2); g.fill(); };
      for (const [x, big] of [[0.27, 0.36], [0.62, 0.36]]) { round(x, big, t.light); round(x, big * 0.72, t.headlight); round(x, big * 0.4, t.pale); }
      stripe(g, t.light, 0.014, [[a * 0.82, b * 0.3], [a * 0.82, b * 0.7]]);
    }, tones, 1000));
    body.patch(s, [-72, -34], [0.6, 0.88], 0.01, (a, b) => print('car-tail-light', a, b, (g, t) => {
      stain(g, t.black, [[0.004, 0.004], [a - 0.004, 0.004], [a - 0.004, b - 0.004], [0.004, b - 0.004]], 0.05);
      stain(g, t.red, [[0.018, 0.018], [a - 0.018, 0.018], [a - 0.018, b - 0.018], [0.018, b - 0.018]], 0.04);
      stain(g, t.pale, [[0.03, b * 0.42], [a - 0.03, b * 0.42], [a - 0.03, b * 0.58], [0.03, b * 0.58]], 0.01);
    }, tones, 900));
    const x = c + s * (c - 0.15);
    const z = f(1.5);
    p.box(black, Math.min(x, x + s * 0.09), Math.max(x, x + s * 0.09), k(0.955), k(0.985), z - 0.03, z + 0.03, 0.008);
    p.add(new THREE.SphereGeometry(0.1, 28, 18).scale(0.85, 0.62, 0.5), mat(tones.ceiling, 0.25), x + s * 0.03, k(1.02), z);
    p.add(new THREE.CircleGeometry(0.07, 28).scale(1, 0.62, 1), mat('#9fb0b8', 0.05, 0.9), x + s * 0.03, k(1.02), z - 0.042).rotation.y = Math.PI;
  }
  // Blank number plates
  const plate = mat('#e9eaea', 0.5);
  p.box(plate, c - 0.26, c + 0.26, 0.45, 0.56, d - 0.012, d + 0.004, 0.003);
  p.box(plate, c - 0.26, c + 0.26, 0.54, 0.65, 0.0, 0.02, 0.003);
};
