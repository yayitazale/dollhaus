import * as THREE from 'three';
import { M, Piece } from './fixtures';
import type { Constructor } from './furniture';
import type { Motion } from './leaves';
import { cache, mat } from './paint';
import { rod, tube, type P3 } from './shapes';
import type { Furniture } from './types';
import { SCREEN, cornerRadius, hingedPane } from './wet-shapes';

/** Shower trays, screens, curtains and taps */

const drain = (p: Piece, x: number, y: number, z: number) => p.cyl(M.steel, 0.045, 0.004, x, y + 0.002, z);
/** Outline with a round corner at (w, d), `n` further in */
function quarter(p: Piece, r: number, n: number) {
  const s = new THREE.Shape();
  s.moveTo(n, n).lineTo(p.w - n, n);
  s.lineTo(p.w - n, p.d - r).absarc(p.w - r, p.d - r, r - n, 0, Math.PI / 2, false).lineTo(n, p.d - n);
  s.closePath();
  return s;
}
function slab(p: Piece, c: THREE.Material, s: THREE.Shape, y0: number, y1: number) {
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 40 });
  g.rotateX(Math.PI / 2);
  p.add(g, c, 0, y1, 0);
}

/** Shower trays by design */
export const SHOWER_TRAYS: Record<string, Constructor> = {
  /** Enamelled, with a raised edge */
  smooth(p, m, h) {
    const c = mat(m.color!, 0.2);
    const e = 0.045;
    p.box(c, e, p.w - e, 0, h * 0.45, e, p.d - e);
    for (const [x0, x1, z0, z1] of [[0, p.w, 0, e], [0, p.w, p.d - e, p.d], [0, e, e, p.d - e], [p.w - e, p.w, e, p.d - e]]) p.box(c, x0, x1, 0, h, z0, z1, Math.min(0.006, h / 3));
    drain(p, p.w / 2, h * 0.45, p.d / 2);
  },
  /** A thin slab with the look of slate, and its drain at one end */
  stone(p, m, h) {
    const c = mat(m.color!, 0.85);
    p.box(c, 0, p.w, 0, h, 0, p.d, 0.004);
    const [x, z] = [Math.min(0.22, p.w * 0.2), p.d / 2];
    p.box(M.black, x - 0.062, x + 0.062, h - 0.002, h + 0.0004, z - 0.062, z + 0.062);
    p.box(c, x - 0.058, x + 0.058, h - 0.002, h + 0.001, z - 0.058, z + 0.058);
  },
  /** Wooden slats over a tray level with the floor */
  slats(p, m, h) {
    const c = mat(m.color!, 0.6);
    p.box(M.black, 0, p.w, 0, h * 0.3, 0, p.d);
    for (const x of [0.06, p.w / 2 - 0.02, p.w - 0.1]) p.box(c, x, x + 0.04, h * 0.3, h * 0.55, 0.01, p.d - 0.01);
    const n = Math.max(4, Math.round(p.d / 0.075));
    for (let i = 0; i < n; i++) p.box(c, 0.004, p.w - 0.004, h * 0.55, h, (i * p.d) / n + 0.004, ((i + 1) * p.d) / n - 0.004, 0.003);
  },
  /** For a corner, with the opposite one round */
  quadrant(p, m, h) {
    const c = mat(m.color!, 0.2);
    const r = cornerRadius(p.w, p.d);
    slab(p, c, quarter(p, r, 0.02), 0, h * 0.45);
    const rim = quarter(p, r, 0);
    rim.holes.push(new THREE.Path(quarter(p, r, 0.045).getPoints(24).reverse()));
    slab(p, c, rim, 0, h);
    drain(p, p.w * 0.45, h * 0.45, p.d * 0.45);
  },
};

/** Glass seen from both sides, for the curved ones */
function bentGlass() {
  if (!cache.has('bent-glass')) cache.set('bent-glass', Object.assign(M.glazing.clone(), { side: THREE.DoubleSide }));
  return cache.get('bent-glass')!;
}
const profile = (m: Furniture) => mat(m.color!, 0.3, m.color === '#17181a' ? 0.2 : 0.6);
/** From where to where the glass goes, across its thickness, for the panes that are still and for the ones that move in front of them */
const STILL = [0.01, 0.018] as const;
const MOVES = [0.024, 0.032] as const;
/** Handle of a door, on both sides of its glass */
const handle = (p: Piece, c: THREE.Material, x: number, y: number, [z0, z1]: readonly [number, number]) => p.box(c, x - 0.007, x + 0.007, y - 0.12, y + 0.12, z0 - 0.02, z1 + 0.02, 0.004);

/** Pane fixed to the wall at x0, with its profiles */
function pane(p: Piece, c: THREE.Material, x0: number, x1: number, h: number, wall = true) {
  p.box(M.glazing, x0 + 0.004, x1, 0.008, h - 0.004, ...STILL);
  if (wall) p.box(c, x0, x0 + 0.018, 0, h, 0.003, 0.028);
  p.box(c, x0, x1, 0, 0.012, 0.004, 0.026);
}
/** A pane and, beside it, a door that slides over it. `flip`: with the pane on the right. */
function slidingFront(p: Piece, c: THREE.Material, w: number, h: number, flip = false, ends: [boolean, boolean] = [true, true]) {
  const x = (n: number) => (flip ? w - n : n);
  const span = (a: number, b: number): [number, number] => (flip ? [w - b, w - a] : [a, b]);
  p.box(M.glazing, ...span(0.004, w / 2 + 0.015), 0.012, h - 0.03, ...STILL);
  p.box(c, 0, w, 0, 0.012, 0.004, SCREEN - 0.004);
  p.box(c, 0, w, h - 0.04, h, 0.002, SCREEN - 0.002);
  if (ends[0]) p.box(c, ...span(0, 0.02), 0, h, 0.002, SCREEN - 0.002);
  if (ends[1]) p.box(c, ...span(w - 0.02, w), 0, h, 0.002, SCREEN - 0.002);
  const [a, b] = span(w / 2 - 0.015, w - (ends[1] ? 0.02 : 0.003));
  p.leaf(flip ? 'slide-right' : 'slide-left', [a, b, 0.014, h - 0.04], SCREEN - 0.004, () => {
    p.box(M.glazing, a, b, 0.014, h - 0.04, ...MOVES);
    p.box(c, ...span(w / 2 - 0.015, w / 2 - 0.007), 0.014, h - 0.04, MOVES[0] - 0.002, MOVES[1] + 0.002);
    handle(p, c, x(w - 0.09), 1.05, MOVES);
  }, w / 2 - 0.1);
}
/** Draws something on the right side of a piece, as if it were a front: from its front corner to the wall */
function onRight(p: Piece, long: number, draw: (o: Piece) => void) {
  const o = new Piece(long, SCREEN);
  draw(o);
  o.g.rotation.y = Math.PI / 2;
  o.g.position.set(p.w - SCREEN, 0, long);
  p.g.add(o.g);
}

/** Shower screens by design. They go from the tray up, and their color is that of their profiles. */
export const SHOWER_SCREENS: Record<string, Constructor> = {
  /** A single pane, which one goes around */
  fixed(p, m, h) {
    const c = profile(m);
    pane(p, c, 0, p.w, h);
    p.box(c, 0, p.w, h - 0.012, h, 0.004, 0.026);
  },
  /** The same in a frame with bars, like a workshop window */
  grid(p, m, h) {
    const c = profile(m);
    const [g, z0, z1] = [0.025, 0.002, 0.03];
    p.box(M.glazing, 0.004, p.w - 0.004, 0.008, h - 0.004, ...STILL);
    for (const x of [0, p.w - g]) p.box(c, x, x + g, 0, h, z0, z1);
    for (const y of [0, h - g]) p.box(c, g, p.w - g, y, y + g, z0, z1);
    const [across, up] = [Math.max(2, Math.round(p.w / 0.4)), Math.max(2, Math.round(h / 0.5))];
    for (let i = 1; i < across; i++) p.box(c, (p.w * i) / across - 0.008, (p.w * i) / across + 0.008, g, h - g, z0 + 0.004, z1 - 0.004);
    for (let i = 1; i < up; i++) p.box(c, g, p.w - g, (h * i) / up - 0.008, (h * i) / up + 0.008, z0 + 0.004, z1 - 0.004);
  },
  /** A door, with a still pane beside it if the opening is wide */
  hinged(p, m, h) {
    const c = profile(m);
    const end = p.w - hingedPane(p.w);
    p.box(c, 0, 0.02, 0, h, 0.003, 0.03);
    if (end < p.w) {
      p.box(M.glazing, end, p.w - 0.004, 0.008, h - 0.004, ...STILL);
      p.box(c, p.w - 0.018, p.w, 0, h, 0.003, 0.028);
      p.box(c, end, p.w, 0, 0.012, 0.004, 0.026);
    } else p.box(c, p.w - 0.012, p.w, 0, h, 0.003, 0.03);
    p.box(c, 0, p.w, h - 0.012, h, 0.004, 0.026);
    const [a, b] = [0.022, end - (end < p.w ? 0.004 : 0.014)];
    p.leaf('left', [a, b, 0.014, h - 0.014], SCREEN - 0.008, () => {
      p.box(M.glazing, a, b, 0.014, h - 0.014, ...MOVES);
      for (const y of [0.25, h - 0.3]) p.box(c, a, a + 0.06, y, y + 0.05, MOVES[0] - 0.003, MOVES[1] + 0.003);
      handle(p, c, b - 0.06, 1.05, MOVES);
    });
  },
  /** From wall to wall, with a door that slides */
  sliding: (p, m, h) => slidingFront(p, profile(m), p.w, h),
  /** In an L: two doors that meet at the corner */
  corner(p, m, h) {
    const c = profile(m);
    const o = new Piece(p.w, SCREEN);
    slidingFront(o, c, p.w, h, false, [true, false]);
    o.g.position.z = p.d - SCREEN;
    p.g.add(o.g);
    onRight(p, p.d - SCREEN, (q) => slidingFront(q, c, q.w, h, true, [true, false]));
  },
  /** Against a single wall: glass at both sides and a door in front */
  sides(p, m, h) {
    const c = profile(m);
    const o = new Piece(p.w, SCREEN);
    slidingFront(o, c, p.w, h);
    o.g.position.z = p.d - SCREEN;
    p.g.add(o.g);
    for (const x of [0.004, p.w - 0.026]) {
      p.box(M.glazing, x + 0.007, x + 0.015, 0.008, h - 0.004, 0.004, p.d - SCREEN);
      p.box(c, x, x + 0.022, 0, h, 0, 0.018);
      for (const y of [0, h - 0.012]) p.box(c, x, x + 0.022, y, y + 0.012, 0, p.d - SCREEN);
    }
  },
  /** Curved, with two doors that run along the curve */
  quadrant(p, m, h) {
    const c = profile(m);
    const r = cornerRadius(p.w, p.d);
    const [cx, cz] = [p.w - r, p.d - r];
    const turn = Math.PI / 2;
    const glass = (radius: number, a: number, b: number, y0: number, y1: number) =>
      p.add(new THREE.CylinderGeometry(radius, radius, y1 - y0, 20, 1, true, a * turn, (b - a) * turn), bentGlass(), cx, (y0 + y1) / 2, cz);
    // Rails, along the two straight stretches and the curve
    const line: P3[] = [[0, 0, p.d - 0.016], ...Array.from({ length: 17 }, (_, i): P3 => [cx + (r - 0.016) * Math.sin((i / 16) * turn), 0, cz + (r - 0.016) * Math.cos((i / 16) * turn)]), [p.w - 0.016, 0, 0]];
    for (const [y, thick] of [[0.008, 0.008], [h - 0.016, 0.016]]) {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        const o = p.add(new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[2] - a[2]) + 0.003, thick * 2, 0.03), c, (a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2);
        o.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]);
      }
    }
    if (cx > 0.02) p.box(M.glazing, 0.004, cx, 0.012, h - 0.03, p.d - 0.024, p.d - 0.016);
    if (cz > 0.02) p.box(M.glazing, p.w - 0.024, p.w - 0.016, 0.012, h - 0.03, 0.004, cz);
    p.box(c, 0, 0.02, 0, h, p.d - 0.034, p.d - 0.004);
    p.box(c, p.w - 0.034, p.w - 0.004, 0, h, 0, 0.02);
    for (const [a, b] of [[0, 0.27], [0.73, 1]]) glass(r - 0.022, a, b, 0.012, h - 0.03);
    const doors: [Motion, number, number][] = [['round-left', 0.25, 0.497], ['round-right', 0.503, 0.75]];
    for (const [move, a, b] of doors)
      // They turn about the middle of the curve
      p.leaf(move, [cx, cx + r * 0.7, 0.014, h - 0.032], cz, () => {
        glass(r - 0.012, a, b, 0.014, h - 0.032);
        const at = (move === 'round-left' ? b - 0.05 : a + 0.05) * turn;
        for (const k of [r + 0.006, r - 0.04]) p.cyl(c, 0.007, 0.24, cx + k * Math.sin(at), 1.05, cz + k * Math.cos(at));
      }, 0.24 * turn);
  },
  /** On the edge of a bath: one pane, which swings */
  bath(p, m, h) {
    const c = profile(m);
    p.box(c, 0, 0.022, 0, h, 0.002, 0.034);
    p.leaf('left', [0.024, p.w, 0.004, h], SCREEN - 0.008, () => {
      const r = Math.min(0.22, p.w / 2);
      const s = new THREE.Shape();
      s.moveTo(0.024, 0.012).lineTo(p.w, 0.012).lineTo(p.w, h - r).absarc(p.w - r, h - r, r, 0, Math.PI / 2, false).lineTo(0.024, h);
      s.closePath();
      p.add(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false, curveSegments: 20 }), M.glazing, 0, 0, MOVES[0]);
      p.box(c, 0.024, p.w, 0.002, 0.014, MOVES[0] - 0.003, MOVES[1] + 0.003);
      for (const y of [0.15, h - 0.2]) p.box(c, 0.022, 0.07, y, y + 0.05, MOVES[0] - 0.003, MOVES[1] + 0.003);
    });
  },
};

function cloth(color: string) {
  const k = `${color}|shower-curtain`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide }));
  return cache.get(k)!;
}
/** Folds of a curtain along a line. `at` gives a point of it, and which way is out of it, from 0 to 1. */
function folds(p: Piece, c: THREE.Material, long: number, h: number, at: (k: number) => { x: number; z: number; nx: number; nz: number }) {
  const n = Math.max(3, Math.round(long / 0.12));
  const g = new THREE.PlaneGeometry(1, h, n * 8, 4);
  const q = g.getAttribute('position');
  for (let i = 0; i < q.count; i++) {
    const k = q.getX(i) + 0.5;
    const low = 0.5 - q.getY(i) / h;
    const wave = Math.sin(k * n * Math.PI * 2) * 0.02 * (0.65 + 0.35 * low);
    const { x, z, nx, nz } = at(k);
    q.setXYZ(i, x + nx * wave, q.getY(i) + h / 2, z + nz * wave);
  }
  g.computeVertexNormals();
  p.add(g, c);
}
/** A rod with a curtain that gathers at one end */
function hanging(p: Piece, m: Furniture, long: number, h: number, side: 'left' | 'right', ends: [boolean, boolean] = [true, true]) {
  const metal = mat((m.legs as string | undefined) ?? '#c9ccce', 0.3, 0.6);
  const z = p.d / 2;
  p.cyl(metal, 0.011, long, long / 2, h - 0.013, z).rotation.z = Math.PI / 2;
  if (ends[0]) p.cyl(metal, 0.026, 0.01, 0.005, h - 0.026, z).rotation.z = Math.PI / 2;
  if (ends[1]) p.cyl(metal, 0.026, 0.01, long - 0.005, h - 0.026, z).rotation.z = Math.PI / 2;
  p.leaf(side === 'left' ? 'gather-left' : 'gather-right', [0.015, long - 0.015, 0, h - 0.03], z, () =>
    folds(p, cloth(m.color!), long, h - 0.03, (k) => ({ x: 0.015 + k * (long - 0.03), z, nx: 0, nz: 1 })), 0.8);
}
/** Shower curtains by design. The one without it comes with a home, and is not moved. */
export const SHOWER_CURTAINS: Record<string, Constructor> = {
  straight: (p, m, h) => hanging(p, m, p.w, h, 'left'),
  /** Around a corner */
  corner(p, m, h) {
    const o = new Piece(p.w, SCREEN);
    hanging(o, m, p.w - SCREEN / 2, h, 'left', [true, false]);
    o.g.position.z = p.d - SCREEN;
    p.g.add(o.g);
    onRight(p, p.d - SCREEN / 2, (q) => hanging(q, m, q.w, h, 'right', [false, true]));
  },
  /** Around a bath that stands away from the walls, open on one side */
  hoop(p, m, h) {
    const metal = mat((m.legs as string | undefined) ?? '#c9ccce', 0.3, 0.6);
    const [a, b, cx, cz] = [p.w / 2 - 0.028, p.d / 2 - 0.028, p.w / 2, p.d / 2];
    // Squarer than an ellipse, as the baths it goes around
    const round = (c: number) => Math.sign(c) * Math.abs(c) ** 0.75;
    const at = (t: number): [number, number] => [cx + a * round(Math.cos(t)), cz + b * round(Math.sin(t))];
    rod(p, metal, Array.from({ length: 48 }, (_, i): P3 => [at((i / 24) * Math.PI)[0], h - 0.013, at((i / 24) * Math.PI)[1]]), 0.011, true);
    const [from, to] = [Math.PI * 0.86, Math.PI * 2.14];
    folds(p, cloth(m.color!), (to - from) * (a + b) * 0.5, h - 0.03, (k) => {
      const t = from + (to - from) * k;
      const [x, z] = at(t);
      return { x, z, nx: Math.cos(t), nz: Math.sin(t) };
    });
  },
};

/** Mixer on the wall: a bar with a handle at each end */
function mixer(p: Piece, c: THREE.Material, y: number, z = 0.045) {
  const [x0, x1] = [p.w / 2 - 0.13, p.w / 2 + 0.13];
  p.cyl(c, 0.019, x1 - x0, p.w / 2, y, z).rotation.z = Math.PI / 2;
  for (const x of [x0 - 0.012, x1 + 0.012]) p.cyl(c, 0.024, 0.045, x, y, z).rotation.z = Math.PI / 2;
  for (const x of [p.w / 2 - 0.075, p.w / 2 + 0.075]) {
    p.cyl(c, 0.03, 0.008, x, y, 0.004, true);
    p.cyl(c, 0.013, z, x, y, z / 2, true);
  }
}
/** Hand shower on its holder, with its hose down to the mixer */
function hand(p: Piece, c: THREE.Material, x: number, y: number, z: number, from: P3) {
  p.box(c, x - 0.014, x + 0.014, y - 0.02, y + 0.02, z - 0.02, z + 0.025, 0.005);
  rod(p, c, [[x, y - 0.1, z + 0.02], [x, y, z + 0.035], [x, y + 0.075, z + 0.055]], 0.009);
  const head = p.cyl(c, 0.045, 0.014, x, y + 0.085, z + 0.068);
  head.rotation.x = 1.1;
  const low = Math.min(from[1], y - 0.1) - 0.22;
  rod(p, M.graphite, [[x, y - 0.1, z + 0.02], [x + 0.02, (y + low) / 2, z + 0.03], [(x + from[0]) / 2 + 0.03, low, z + 0.03], [from[0], from[1] - 0.06, from[2]], from], 0.006);
}
const metalOf = (m: Furniture) => mat(m.color!, 0.25, m.color === '#17181a' ? 0.2 : 0.7);

/** Shower taps on the wall, by design */
export const SHOWER_FITTINGS: Record<string, Constructor> = {
  /** Rain head on a tall pipe, and a hand shower */
  column(p, m, h) {
    const c = metalOf(m);
    const [x, y, z] = [p.w / 2, 0.24, 0.045];
    mixer(p, c, y);
    tube(p, c, [[x, y, z], [x, h - 0.012, z], [x, h - 0.012, p.d - 0.12], [x, h - 0.05, p.d - 0.12]], 0.011, 0.07);
    p.cyl(c, 0.016, z, x, h - 0.2, z / 2, true);
    p.cyl(c, 0.12, 0.01, x, h - 0.057, p.d - 0.12);
    hand(p, c, x, h * 0.62, z, [x + 0.05, y - 0.02, z]);
  },
  /** Hand shower that goes up and down a bar */
  rail(p, m, h) {
    const c = metalOf(m);
    const [x, z] = [p.w / 2, 0.045];
    mixer(p, c, 0.24);
    p.cyl(c, 0.01, h - 0.42, x, 0.42 + (h - 0.42) / 2, z);
    for (const y of [0.45, h - 0.03]) p.cyl(c, 0.013, z, x, y, z / 2, true);
    hand(p, c, x, h - 0.2, z, [x + 0.05, 0.22, z]);
  },
  /** With only its handles and its square head in sight */
  concealed(p, m, h) {
    const c = metalOf(m);
    const x = p.w / 2;
    p.box(c, x - 0.06, x + 0.06, 0, 0.2, 0, 0.008, 0.003);
    for (const y of [0.055, 0.145]) p.cyl(c, 0.024, 0.04, x, y, 0.026, true);
    p.box(c, x - 0.03, x + 0.03, h - 0.05, h + 0.01, 0, 0.008, 0.003);
    p.box(c, x - 0.012, x + 0.012, h - 0.028, h - 0.012, 0, p.d - 0.1, 0.003);
    p.box(c, x - 0.13, x + 0.13, h - 0.044, h - 0.034, p.d - 0.26, p.d, 0.003);
    p.cyl(c, 0.01, 0.02, x, h - 0.03, p.d - 0.13);
  },
  /** For a bath: a spout and a hand shower on its hook */
  mixer(p, m, h) {
    const c = metalOf(m);
    const x = p.w / 2;
    mixer(p, c, 0.1);
    tube(p, c, [[x, 0.1, 0.045], [x, 0.09, p.d - 0.02], [x, 0.045, p.d - 0.02]], 0.014, 0.03);
    hand(p, c, x, h - 0.12, 0.045, [x + 0.05, 0.08, 0.045]);
  },
};
/** Bath tap that stands on the floor */
export const bathFiller: Constructor = (p, m, h) => {
  const c = metalOf(m);
  const [x, z] = [p.w / 2, 0.06];
  p.cyl(c, 0.055, 0.012, x, 0.006, z);
  tube(p, c, [[x, 0, z], [x, h - 0.015, z], [x, h - 0.015, p.d - 0.02], [x, h - 0.09, p.d - 0.02]], 0.016, 0.06);
  p.box(c, x - 0.05, x + 0.05, h - 0.26, h - 0.22, z - 0.02, z + 0.02, 0.008);
  p.cyl(c, 0.012, 0.05, x - 0.055, h - 0.24, z).rotation.z = Math.PI / 2;
  p.cyl(c, 0.011, 0.2, x + 0.055, h - 0.17, z);
  rod(p, M.graphite, [[x + 0.055, h - 0.27, z], [x + 0.075, h - 0.5, z + 0.02], [x + 0.045, h - 0.68, z + 0.02], [x + 0.02, h - 0.5, z + 0.01], [x + 0.015, h - 0.26, z]], 0.006);
};
