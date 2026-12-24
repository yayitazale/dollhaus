import * as THREE from 'three';
import { print, TONES, type Drawing, type Tones } from './bodywork';
import { FACES } from './cars';
import { Piece } from './fixtures';
import type { Constructor } from './furniture';
import { mat } from './paint';
import type { Furniture } from './types';
import { bar, curve, profile, skin, tube } from './vehicles';

type Point = [number, number, number];
/** Distance from the back, lowest and highest points and half width */
type Station = [z: number, low: number, high: number, width: number];

const BLACK = () => mat('#1a1b1d', 0.5);
const RUBBER = () => mat('#151617', 0.95);
const IRON = () => mat('#2b2d30', 0.45, 0.4);
const SILVER = () => mat('#c3c6c7', 0.28, 0.6);
const SEAT = () => mat('#241c22', 0.8);
const both = (m: THREE.Material) => Object.assign(m.clone(), { side: THREE.DoubleSide });

/** Motorbikes of no brand. Each one is drawn at the size it is designed for, from the back to the front, and stretched to the size asked for. */
const drawn = (size: Point, colors: { accent: string; second: string }, draw: (b: Bike) => void): Constructor => (p, m, h) => {
  const [W, L, H] = size;
  const b = new Bike(W, L, { ...TONES, ...colors, paint: m.color!, ceiling: m.color! }, m);
  draw(b);
  b.p.g.scale.set(p.w / W, h / H, p.d / L);
  p.g.add(b.p.g);
};

class Bike {
  p: Piece;
  c: number;
  paint: THREE.Material;
  accent: THREE.Material;
  second: THREE.Material;
  constructor(public w: number, public l: number, public tones: Tones, public m: Furniture) {
    this.p = new Piece(w, l);
    this.c = w / 2;
    this.paint = mat(tones.paint, 0.24, 0.05);
    this.accent = mat(tones.accent, 0.3);
    this.second = mat(tones.second, 0.3);
  }

  /** Smooth volume through several sections, with rounded ends. `square`: 1 is an oval section and close to 0 a box. `part` draws only a stretch, a little larger: a stripe over it. */
  shell(m: THREE.Material, stations: Station[], { square = 0.7, round = 0.06, part, x = 0 }: { square?: number; round?: number; part?: [number, number]; x?: number } = {}) {
    const [low, high, width] = [1, 2, 3].map((k) => curve(stations.map((s) => [s[0], s[k]])));
    const [z0, z1] = [stations[0][0], stations[stations.length - 1][0]];
    const [a0, a1] = part ?? [z0, z1];
    const grow = part ? 0.0025 : 0;
    const e = (n: number) => Math.sign(n) * Math.abs(n) ** square;
    return this.p.add(skin((u, v) => {
      // More sections near the ends, where it closes
      const z = a0 + (a1 - a0) * (part ? u : (1 - Math.cos(Math.PI * u)) / 2);
      const near = Math.min(1, Math.min(z - z0, z1 - z) / round);
      const k = Math.sqrt(Math.max(0, 1 - (1 - near) ** 2));
      const a = Math.PI * (1 - 2 * v);
      const [y0, y1] = [low(z), high(z)];
      return [this.c + x + e(Math.cos(a)) * (width(z) * k + grow), (y0 + y1) / 2 + e(Math.sin(a)) * (((y1 - y0) / 2) * k + grow), z];
    }, part ? 6 : 44, 40), both(m));
  }

  /** Tyre with a flat drawn disc on each side or, without a drawing, with spokes */
  wheel(z: number, r: number, width: number, tyre: number, face?: Drawing) {
    const { p, c } = this;
    const e = tyre / 2;
    p.add(new THREE.TorusGeometry(r - e, e, 16, 60).scale(1, 1, width / tyre), RUBBER(), c, r, z).rotation.y = Math.PI / 2;
    const inside = r - tyre + 0.012;
    if (face) {
      const hub = p.cyl(IRON(), inside, width * 0.6, c, r, z);
      hub.rotation.z = Math.PI / 2;
      this.plate(inside, z, r, width * 0.3 + 0.002, face);
      return;
    }
    p.add(new THREE.CylinderGeometry(inside, inside, width * 0.55, 48, 1, true), both(SILVER()), c, r, z).rotation.z = Math.PI / 2;
    p.cyl(IRON(), 0.035, width + 0.05, c, r, z).rotation.z = Math.PI / 2;
    for (let i = 0; i < 28; i++) {
      const [s, a] = [i % 2 ? 1 : -1, (i * Math.PI) / 14];
      const b = a + (i % 4 < 2 ? 0.45 : -0.45);
      bar(p, [c + s * width * 0.4, r + Math.sin(b) * 0.032, z + Math.cos(b) * 0.032], [c, r + Math.sin(a) * inside, z + Math.cos(a) * inside], 0.0028, SILVER());
    }
  }

  /** The same round drawing on both sides, at that distance from the middle */
  plate(r: number, z: number, y: number, x: number, face: Drawing) {
    const drawing = print(`bike-${Object.entries(FACES).find(([, f]) => f === face)?.[0] ?? 'motor'}`, r * 2, r * 2, (g, t) => {
      g.translate(r, r);
      g.scale(r, r);
      face(g, t);
    }, this.tones, 1000);
    for (const s of [-1, 1]) this.p.add(new THREE.CircleGeometry(r, 48), drawing, this.c + s * x, y, z).rotation.y = (s * Math.PI) / 2;
  }

  /** Electric motor: a drum with rings, like a record */
  motor(z: number, y: number, r: number, x: number) {
    this.p.cyl(IRON(), r, 2 * x, this.c, y, z).rotation.z = Math.PI / 2;
    this.plate(r * 0.97, z, y, x + 0.002, FACES.rings);
  }

  /** Mudguard around a wheel, between two angles measured from the front */
  mudguard(m: THREE.Material, z: number, y: number, r: number, width: number, from: number, to: number) {
    this.p.add(skin((u, v) => {
      const a = from + u * (to - from);
      const q = 2 * v - 1;
      // Rounded tips
      const k = Math.sqrt(Math.max(0, 1 - Math.max(0, Math.abs(2 * u - 1) - 0.8) ** 2 / 0.041));
      const f = r + 0.028 * (1 - Math.abs(q) ** 2.6);
      return [this.c + (q * k * width) / 2, y + Math.sin(a) * f, z + Math.cos(a) * f];
    }, 40, 14), both(m));
  }

  /** Round headlight with its ring, facing forwards */
  headlight(m: THREE.Material, r: number, y: number, z: number, x = 0) {
    this.p.add(new THREE.SphereGeometry(r, 32, 20).scale(1, 1, 0.9), m, this.c + x, y, z);
    this.p.add(new THREE.TorusGeometry(r * 0.86, r * 0.1, 10, 40), SILVER(), this.c + x, y, z + r * 0.6);
    this.p.add(new THREE.SphereGeometry(r * 0.84, 28, 16).scale(1, 1, 0.36), mat('#f4ead2', 0.12), this.c + x, y, z + r * 0.65);
  }

  /** Handlebar through those points of the right side, mirrored, with its grips and round mirrors */
  handlebar(points: Point[], grip: number, mirror?: Point) {
    const { p, c } = this;
    const side = (s: number) => ([x, y, z]: Point): Point => [c + s * x, y, z];
    tube(p, IRON(), 0.012, ...[...points].reverse().map(side(-1)), ...points.map(side(1)));
    const [before, last] = points.slice(-2);
    const long = Math.hypot(...last.map((v, i) => v - before[i]));
    const at = (d: number) => last.map((v, i) => v + ((before[i] - v) * d) / long) as Point;
    for (const s of [-1, 1]) {
      const put = side(s);
      bar(p, put(at(grip)), put(last), 0.019, RUBBER());
      const [a, b] = [at(grip), at(0.02)].map(([x, y, z]): Point => [x, y - 0.004, z + 0.05]);
      bar(p, put(a), put(b), 0.005, SILVER());
      if (!mirror) continue;
      const [x, y, z] = put(mirror);
      bar(p, put(at(grip + 0.03)), [x, y, z], 0.006, IRON());
      p.cyl(BLACK(), 0.058, 0.02, x, y, z, true);
      p.add(new THREE.CircleGeometry(0.05, 28), mat('#9fb0b8', 0.05, 0.9), x, y, z - 0.0115).rotation.y = Math.PI;
    }
  }

  /** Two legs from the axle upwards, on both sides */
  fork(axle: [z: number, y: number], top: [z: number, y: number], x: number, r = 0.022) {
    const at = (t: number): [number, number] => [axle[1] + (top[1] - axle[1]) * t, axle[0] + (top[0] - axle[0]) * t];
    for (const s of [-1, 1]) {
      bar(this.p, [this.c + s * x, ...at(-0.03)], [this.c + s * x, ...at(0.55)], r * 1.25, BLACK());
      bar(this.p, [this.c + s * x, ...at(0.5)], [this.c + s * x, ...at(1)], r, SILVER());
    }
    for (const t of [0.84, 0.99]) {
      const [y, z] = at(t);
      this.p.box(BLACK(), this.c - x - 0.03, this.c + x + 0.03, y - 0.017, y + 0.017, z - 0.035, z + 0.035, 0.01);
    }
    bar(this.p, [this.c - x, axle[1], axle[0]], [this.c + x, axle[1], axle[0]], 0.014, IRON());
  }

  /** Arms that hold the back wheel */
  swingarm(axle: [z: number, y: number], pivot: [z: number, y: number], x: number) {
    for (const s of [-1, 1]) profile(this.p, IRON(), [[pivot[0], pivot[1] - 0.04], [pivot[0], pivot[1] + 0.045], [axle[0], axle[1] + 0.03], [axle[0] - 0.05, axle[1]], [axle[0], axle[1] - 0.03]], this.c + s * x, 0.032, 0.006);
  }

  /** Round tail light and blank number plate, both facing back */
  tail(y: number, z: number, r: number, plate: [y: number, z: number]) {
    this.p.cyl(BLACK(), r * 1.2, 0.03, this.c, y, z + 0.012, true);
    this.p.cyl(mat('#b3141c', 0.2), r, 0.03, this.c, y, z + 0.004, true);
    const [py, pz] = plate;
    this.p.box(mat('#e9eaea', 0.5), this.c - 0.1, this.c + 0.1, py, py + 0.13, pz - 0.006, pz, 0.002);
    this.p.box(BLACK(), this.c - 0.09, this.c + 0.09, py + 0.01, y, pz, pz + 0.012, 0.004);
  }

  stand(z: number, y: number) {
    bar(this.p, [this.c + 0.08, y, z], [this.c + 0.22, 0.01, z - 0.05], 0.011, SILVER());
    for (const s of [-1, 1]) bar(this.p, [this.c + s * 0.1, y + 0.06, z + 0.05], [this.c + s * 0.24, y + 0.06, z + 0.05], 0.012, IRON());
  }

  /** Curved smoked screen from its foot upwards */
  screen(y: number, z: number, height: number, lean: number, width: number) {
    const smoked = both(mat('#3a3436', 0.08));
    Object.assign(smoked, { transparent: true, opacity: 0.5 });
    this.p.add(skin((u, v) => {
      const q = 2 * v - 1;
      return [this.c + q * width * Math.sqrt(1 - 0.72 * u ** 2.4), y + u * height, z - u * lean - q * q * width * 0.7];
    }, 16, 18), smoked);
  }
}

export const MOTORBIKES = {
  /** City scooter: a drop on two discs, a shield for the legs and a single eye */
  moped: drawn([0.72, 1.84, 1.2], { accent: '#f7a823', second: '#f6efe2' }, (b) => {
    const { p, c } = b;
    const [back, front, r] = [0.33, 1.56, 0.245];
    b.wheel(back, r, 0.12, 0.085, FACES.quarters);
    b.wheel(front, r, 0.11, 0.085, FACES.quarters);
    const drop: Station[] = [[0.02, 0.5, 0.64, 0.09], [0.2, 0.42, 0.74, 0.17], [0.42, 0.34, 0.76, 0.2], [0.68, 0.27, 0.74, 0.18], [0.86, 0.22, 0.6, 0.15], [0.98, 0.2, 0.34, 0.13]];
    b.shell(b.paint, drop, { square: 0.8, round: 0.14 });
    b.shell(b.second, drop, { square: 0.8, round: 0.14, part: [0.62, 0.68] });
    b.shell(b.accent, drop, { square: 0.8, round: 0.14, part: [0.7, 0.73] });
    b.shell(BLACK(), [[0.72, 0.19, 0.27, 0.14], [1.0, 0.18, 0.25, 0.17], [1.32, 0.19, 0.27, 0.15]], { square: 0.4, round: 0.03 });
    for (const x of [-0.09, -0.03, 0.03, 0.09]) p.box(b.second, c + x - 0.008, c + x + 0.008, 0.248, 0.256, 0.92, 1.24, 0.003);
    b.motor(back, r, 0.085, 0.105);
    b.shell(SEAT(), [[0.1, 0.62, 0.76, 0.1], [0.34, 0.7, 0.825, 0.145], [0.58, 0.7, 0.805, 0.14], [0.78, 0.66, 0.785, 0.09]], { square: 0.6, round: 0.07 });
    // Shield: paint in front, pale inside and a round badge
    const lean = curve([[0, 1.27], [0.35, 1.335], [0.6, 1.33], [1, 1.24]]);
    const shield = (behind: number, w: number) => skin((u, v) => {
      const q = 2 * v - 1;
      const wide = curve([[0, 0.15], [0.3, 0.2], [0.75, 0.2], [0.93, 0.15], [1, 0.07]])(u) - w;
      return [c + q * wide, 0.22 + u * 0.68, lean(u) - behind - q * q * 0.09];
    }, 34, 24);
    p.add(shield(0, 0), both(b.paint));
    p.add(shield(0.008, 0.012), both(b.second));
    p.box(b.accent, c - 0.015, c + 0.015, 0.47, 0.83, 1.384, 1.402, 0.006).rotation.x = -0.37;
    for (const s of [-1, 1]) bar(p, [c + s * 0.075, r, front], [c + s * 0.07, 0.56, 1.42], 0.018, SILVER());
    bar(p, [c, 0.54, 1.4], [c, 1.0, 1.22], 0.034, b.paint);
    b.mudguard(b.paint, front, r, r + 0.018, 0.15, 0.25, 2.5);
    b.shell(b.paint, [[1.1, 0.96, 1.02, 0.12], [1.2, 0.93, 1.06, 0.15], [1.3, 0.93, 1.06, 0.1]], { round: 0.05 });
    b.headlight(b.paint, 0.085, 0.99, 1.29);
    b.handlebar([[0.1, 1.0, 1.2], [0.2, 1.01, 1.18], [0.34, 1.0, 1.1]], 0.12, [0.27, 1.14, 1.2]);
    b.tail(0.59, 0.015, 0.05, [0.34, 0.06]);
    b.stand(0.72, 0.22);
  }),

  /** Sports bike: a wedge that wraps everything, with the motor showing on the sides */
  'sport-bike': drawn([0.7, 2.02, 1.1], { accent: '#f7a823', second: '#f6efe2' }, (b) => {
    const { p, c } = b;
    const [back, front, r] = [0.35, 1.7, 0.31];
    b.wheel(back, r, 0.18, 0.1, FACES.turbine);
    b.wheel(front, r, 0.12, 0.09, FACES.turbine);
    b.fork([front, r], [1.45, 0.86], 0.09);
    b.swingarm([back, r], [0.8, 0.42], 0.12);
    const wedge: Station[] = [[0.7, 0.36, 0.6, 0.12], [0.86, 0.22, 0.8, 0.165], [1.1, 0.19, 0.87, 0.185], [1.27, 0.26, 0.9, 0.19], [1.4, 0.55, 0.92, 0.185], [1.52, 0.65, 0.91, 0.17], [1.7, 0.68, 0.85, 0.125], [1.86, 0.7, 0.79, 0.07]];
    const shape = { square: 0.62, round: 0.07 };
    b.shell(b.paint, wedge, shape);
    b.shell(b.second, wedge, { ...shape, part: [1.29, 1.37] });
    b.shell(b.accent, wedge, { ...shape, part: [1.39, 1.42] });
    b.shell(BLACK(), wedge, { ...shape, part: [1.44, 1.455] });
    b.motor(0.98, 0.43, 0.165, 0.192);
    b.shell(b.paint, [[0.78, 0.7, 0.83, 0.1], [0.95, 0.7, 0.92, 0.15], [1.15, 0.74, 0.95, 0.15], [1.32, 0.78, 0.92, 0.1]], { square: 0.75, round: 0.08 });
    const tail: Station[] = [[0.06, 0.84, 0.93, 0.05], [0.24, 0.76, 0.96, 0.1], [0.46, 0.7, 0.88, 0.13], [0.72, 0.62, 0.78, 0.12], [0.88, 0.56, 0.74, 0.1]];
    b.shell(b.paint, tail, shape);
    b.shell(b.second, tail, { ...shape, part: [0.2, 0.26] });
    b.shell(b.accent, tail, { ...shape, part: [0.28, 0.305] });
    b.shell(SEAT(), [[0.38, 0.8, 0.9, 0.1], [0.55, 0.74, 0.845, 0.135], [0.78, 0.72, 0.84, 0.11], [0.88, 0.74, 0.86, 0.07]], { round: 0.06 });
    b.screen(0.84, 1.68, 0.25, 0.3, 0.13);
    // A light from side to side
    p.box(BLACK(), c - 0.085, c + 0.085, 0.725, 0.785, 1.8, 1.862, 0.018);
    p.box(mat('#f4ead2', 0.12), c - 0.075, c + 0.075, 0.742, 0.768, 1.84, 1.87, 0.01);
    b.mudguard(b.paint, front, r, r + 0.015, 0.13, 0.7, 2.7);
    b.handlebar([[0.09, 0.93, 1.42], [0.18, 0.93, 1.4], [0.33, 0.9, 1.3]], 0.12);
    for (const s of [-1, 1]) {
      bar(p, [c + s * 0.15, 0.88, 1.52], [c + s * 0.27, 1.0, 1.5], 0.007, BLACK());
      p.cyl(BLACK(), 0.05, 0.03, c + s * 0.28, 1.02, 1.5, true);
      p.add(new THREE.CircleGeometry(0.043, 28), mat('#9fb0b8', 0.05, 0.9), c + s * 0.28, 1.02, 1.484).rotation.y = Math.PI;
    }
    b.tail(0.885, 0.06, 0.035, [0.6, 0.1]);
    b.stand(0.78, 0.3);
  }),

  /** Trail bike: tall, on spokes, with a beak and a square front */
  'trail-bike': drawn([0.86, 2.16, 1.34], { accent: '#e8492e', second: '#f6efe2' }, (b) => {
    const { p, c } = b;
    const [back, front] = [0.38, 1.78];
    b.wheel(back, 0.325, 0.14, 0.095);
    b.wheel(front, 0.35, 0.1, 0.08);
    b.fork([front, 0.35], [1.46, 1.0], 0.095, 0.024);
    b.swingarm([back, 0.325], [0.86, 0.48], 0.11);
    // Frame, motor and skid plate
    for (const s of [-1, 1]) {
      tube(p, b.second, 0.017, [c + s * 0.04, 0.93, 1.44], [c + s * 0.12, 0.74, 1.3], [c + s * 0.13, 0.4, 1.2], [c + s * 0.12, 0.31, 1.0], [c + s * 0.12, 0.42, 0.84], [c + s * 0.11, 0.78, 0.78]);
      tube(p, b.second, 0.014, [c + s * 0.11, 0.76, 0.86], [c + s * 0.1, 0.8, 0.5], [c + s * 0.08, 0.86, 0.16]);
    }
    p.box(BLACK(), c - 0.1, c + 0.1, 0.4, 0.78, 0.88, 1.24, 0.03);
    for (let i = 0; i < 6; i++) p.box(IRON(), c - 0.108, c + 0.108, 0.6 + i * 0.03, 0.612 + i * 0.03, 0.9, 1.22);
    b.motor(1.03, 0.46, 0.14, 0.145);
    p.box(SILVER(), c - 0.12, c + 0.12, 0.27, 0.29, 0.88, 1.2, 0.008);
    const tank: Station[] = [[0.84, 0.8, 0.92, 0.08], [1.0, 0.76, 1.0, 0.14], [1.2, 0.7, 1.06, 0.175], [1.36, 0.7, 1.05, 0.16], [1.47, 0.78, 0.98, 0.1]];
    b.shell(b.paint, tank, { square: 0.6 });
    b.shell(b.accent, tank, { square: 0.6, part: [1.08, 1.13] });
    b.shell(b.second, tank, { square: 0.6, part: [1.15, 1.18] });
    b.shell(BLACK(), tank, { square: 0.6, part: [1.2, 1.215] });
    b.shell(SEAT(), [[0.18, 0.88, 0.97, 0.1], [0.42, 0.86, 0.95, 0.125], [0.7, 0.83, 0.92, 0.13], [0.95, 0.85, 0.96, 0.09], [1.02, 0.9, 0.99, 0.07]], { square: 0.55, round: 0.05 });
    b.shell(b.paint, [[0.04, 0.86, 0.9, 0.07], [0.2, 0.82, 0.89, 0.1], [0.5, 0.78, 0.86, 0.11], [0.8, 0.74, 0.86, 0.1]], { square: 0.55 });
    // Beak and square front with its light
    p.add(skin((u, v) => {
      const q = 2 * v - 1;
      const w = 0.085 * Math.sqrt(1 - 0.85 * u ** 3);
      return [c + q * w, 0.79 + 0.03 * Math.sin(u * 2.6) - 0.09 * u ** 2 - q * q * 0.02, 1.46 + u * 0.56];
    }, 26, 10), both(b.paint));
    b.mudguard(b.paint, back, 0.325, 0.36, 0.15, 1.3, 2.7);
    for (const s of [-1, 1]) for (const z of [0.18, 0.34]) bar(p, [c + s * 0.06, 0.67, z], [c + s * 0.07, 0.84, z + 0.02], 0.009, BLACK());
    p.box(b.paint, c - 0.115, c + 0.115, 0.84, 1.07, 1.52, 1.6, 0.03).rotation.x = -0.2;
    b.headlight(BLACK(), 0.078, 0.95, 1.57);
    b.screen(1.05, 1.59, 0.22, 0.09, 0.105);
    b.handlebar([[0.06, 1.05, 1.44], [0.2, 1.13, 1.42], [0.41, 1.12, 1.33]], 0.13, [0.3, 1.27, 1.42]);
    for (const s of [-1, 1]) p.box(b.accent, c + s * 0.35 - 0.055, c + s * 0.35 + 0.055, 1.07, 1.15, 1.415, 1.43, 0.007).rotation.y = s * 0.25;
    b.tail(0.875, 0.035, 0.035, [0.62, 0.08]);
    b.stand(0.92, 0.32);
  }),

  /** Custom bike: long and low, with a teardrop tank, a solid back wheel and high bars */
  'custom-bike': drawn([0.86, 2.36, 1.16], { accent: '#e8492e', second: '#f6efe2' }, (b) => {
    const { p, c } = b;
    const [back, front] = [0.37, 1.99];
    b.wheel(back, 0.33, 0.2, 0.12, FACES.rings);
    b.wheel(front, 0.35, 0.1, 0.075);
    b.fork([front, 0.35], [1.55, 0.92], 0.1, 0.022);
    b.swingarm([back, 0.33], [0.9, 0.36], 0.135);
    for (const s of [-1, 1]) {
      tube(p, BLACK(), 0.018, [c + s * 0.03, 0.8, 1.56], [c + s * 0.09, 0.62, 1.5], [c + s * 0.12, 0.26, 1.4], [c + s * 0.12, 0.2, 1.2], [c + s * 0.12, 0.2, 0.96], [c + s * 0.12, 0.34, 0.84], [c + s * 0.1, 0.56, 0.76]);
      // Two polished tubes along the lower side, as the exhausts would be
      tube(p, SILVER(), 0.026, [c + s * 0.14, 0.42, 1.24], [c + s * 0.18, 0.3, 1.12], [c + s * 0.185, 0.25, 0.9], [c + s * 0.185, 0.25, 0.3]);
      bar(p, [c + s * 0.12, 0.28, 1.36], [c + s * 0.28, 0.28, 1.38], 0.013, IRON());
    }
    p.box(BLACK(), c - 0.11, c + 0.11, 0.22, 0.56, 0.92, 1.36, 0.04);
    b.motor(1.13, 0.42, 0.185, 0.15);
    const tank: Station[] = [[0.86, 0.6, 0.65, 0.04], [1.02, 0.58, 0.73, 0.1], [1.24, 0.59, 0.82, 0.155], [1.42, 0.64, 0.86, 0.15], [1.55, 0.71, 0.83, 0.09]];
    b.shell(b.paint, tank, { square: 0.85, round: 0.09 });
    b.shell(b.second, tank, { square: 0.85, round: 0.09, part: [1.22, 1.29] });
    b.shell(b.accent, tank, { square: 0.85, round: 0.09, part: [1.31, 1.34] });
    b.shell(SEAT(), [[0.42, 0.7, 0.82, 0.09], [0.52, 0.62, 0.73, 0.14], [0.7, 0.57, 0.655, 0.17], [0.88, 0.57, 0.665, 0.11], [0.98, 0.6, 0.69, 0.06]], { square: 0.7, round: 0.06 });
    b.mudguard(b.paint, back, 0.33, 0.355, 0.23, 0.85, 3.0);
    b.mudguard(b.second, back, 0.33, 0.359, 0.05, 0.85, 3.0);
    b.mudguard(b.paint, front, 0.35, 0.366, 0.13, 0.9, 2.6);
    b.headlight(BLACK(), 0.09, 0.8, 1.71);
    b.handlebar([[0.06, 0.93, 1.54], [0.12, 1.06, 1.52], [0.28, 1.09, 1.42], [0.41, 1.03, 1.22]], 0.13, [0.33, 1.095, 1.46]);
    b.tail(0.5, 0.01, 0.04, [0.25, 0.0]);
    b.stand(1.0, 0.24);
  }),
} satisfies Record<string, Constructor>;
