import * as THREE from 'three';
import { M, type Piece } from './fixtures';
import { boxes, shelved } from './inside';
import type { Constructor } from './furniture';
import { mat } from './paint';

const WHITE = '#e9e8e3';
const SKY_BLUE = '#9cc3cd';
const bar = (p: Piece, a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material) => {
  const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const o = p.add(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 10), m);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return o;
};
/** Storage box with its lid */
function box(p: Piece, color: string, x0: number, x1: number, y: number, h: number, z0: number, z1: number) {
  const c = mat(color, 0.6);
  p.box(c, x0 + 0.012, x1 - 0.012, y, y + h - 0.02, z0 + 0.01, z1 - 0.01, 0.015);
  p.box(c, x0, x1, y + h - 0.025, y + h, z0, z1, 0.01);
}
/** Clear box with something inside */
function displayCase(p: Piece, inside: string, x0: number, x1: number, y: number, h: number, z0: number, z1: number) {
  p.box(mat(inside, 0.9), x0 + 0.03, x1 - 0.03, y + 0.01, y + h * 0.6, z0 + 0.03, z1 - 0.03, 0.02);
  p.box(M.glazing, x0, x1, y, y + h - 0.02, z0, z1);
  p.box(mat('#dfe5e6', 0.3), x0 - 0.004, x1 + 0.004, y + h - 0.022, y + h, z0 - 0.004, z1 + 0.004);
}
/** Motorbike side case, in black aluminium */
function motorbikeCase(p: Piece, x0: number, x1: number, y: number, h: number, z1: number) {
  p.box(mat('#1d1e20', 0.45, 0.3), x0, x1, y, y + h, 0.03, z1, 0.025);
  p.box(mat('#121314', 0.5), x0 - 0.003, x1 + 0.003, y + h * 0.78, y + h * 0.8, 0.03, z1 + 0.003);
  for (const x of [x0 + 0.09, x1 - 0.14]) p.box(M.steel, x, x + 0.05, y + h * 0.7, y + h * 0.9, z1, z1 + 0.012);
}

/** BROR steel shelf with a folded edge and a bracket at each end */
function brorShelf(p: Piece, y: number) {
  const n = M.black;
  p.box(n, 0.006, p.w - 0.006, y + 0.018, y + 0.025, 0.012, p.d);
  p.box(n, 0.006, p.w - 0.006, y - 0.01, y + 0.025, p.d - 0.006, p.d);
  const f = new THREE.Shape().moveTo(0.012, y + 0.018).lineTo(p.d - 0.006, y + 0.018).lineTo(p.d - 0.006, y - 0.008).lineTo(0.012, y - 0.055);
  // The profile is in the (z, y) plane and is turned to place it on the sides
  for (const x of [0.003, p.w - 0.003]) p.add(new THREE.ExtrudeGeometry(f, { depth: 0.004, bevelEnabled: false }), n, x + 0.002, 0, 0).rotation.y = -Math.PI / 2;
}

/** Heights of the IVAR shelves, in metres: the last one is 7 cm below the tip */
const SHELVES = [0.18, 0.66, 1.08, 1.5, 1.92, 2.19];
/** Thickness of the side units. Two consecutive stretches share theirs. */
const SIDE = 0.03;

export const WORKSHOP: Record<string, Constructor> = {
  /** IVAR shelving section: 226 cm side units and 42 or 83 cm shelves */
  'pine-shelving'(p, m, h) {
    const pine = mat(m.color!, 0.65);
    const g = SIDE;
    for (const x of [0, p.w - g]) {
      for (const z of [0, p.d - 0.044]) p.box(pine, x, x + g, 0, h, z, z + 0.044);
      for (const y of [0.1, 0.62, 1.14, 1.66, h - 0.09]) p.box(pine, x + 0.006, x + g - 0.006, y, y + 0.045, 0.044, p.d - 0.044);
    }
    const below = m.contents === 'helmets' || m.contents === 'doors' ? 1 : 0;
    for (const y of SHELVES.slice(below)) p.box(pine, g, p.w - g, y - 0.018, y, 0.003, p.d - 0.003);
    const [a, b, f] = [g + 0.015, p.w - g - 0.015, p.d - 0.02];
    const c = (a + b) / 2;
    /** Boxes stacked on a shelf */
    const stack = (i: number, x0: number, x1: number, colors: string[], height: number) => colors.forEach((k, n) => box(p, k, x0, x1, SHELVES[i] + n * height, height, 0.03, f));
    switch (m.contents) {
      case 'narrow':
        stack(1, a, b, [WHITE], 0.17);
        stack(2, a, c - 0.01, [WHITE, SKY_BLUE], 0.15);
        stack(3, a, c - 0.04, ['#5c3a5e'], 0.2);
        stack(4, a + 0.04, b, ['#b08a5e', '#b08a5e'], 0.1);
        break;
      case 'motorbike-cases':
        for (const y of [0, 0.15]) displayCase(p, '#8d9aa0', a, a + 0.38, SHELVES[1] + y, 0.15, 0.03, f);
        p.box(mat('#1b1c1e', 0.9), a + 0.42, b - 0.02, SHELVES[1], SHELVES[1] + 0.27, 0.04, f, 0.04);
        motorbikeCase(p, a, a + 0.5, SHELVES[2], 0.36, f);
        motorbikeCase(p, a, a + 0.5, SHELVES[3], 0.36, f);
        stack(2, b - 0.2, b, [SKY_BLUE, WHITE], 0.15);
        stack(3, b - 0.2, b, [WHITE, SKY_BLUE], 0.15);
        stack(4, a, a + 0.38, [WHITE], 0.15);
        stack(4, a + 0.4, a + 0.78, [WHITE], 0.15);
        break;
      case 'boxes': {
        // One box fits across the 42 cm section; two in the 83 cm one
        const n = Math.max(1, Math.floor((b - a) / 0.38));
        for (let k = 0; k < n; k++) {
          const x0 = a + (k * (b - a)) / n + ((b - a) / n - 0.38) / 2;
          for (const y of [0, 0.16]) displayCase(p, '#5d6f94', x0, x0 + 0.38, SHELVES[1] + y, 0.16, 0.03, f);
          stack(2, x0, x0 + 0.38, [WHITE, WHITE], 0.15);
          stack(3, x0, x0 + 0.38, [WHITE, WHITE], 0.15);
          stack(4, x0, x0 + 0.38, [WHITE], 0.15);
        }
        break;
      }
      case 'helmets':
        p.box(mat('#6b6d70', 0.9), a, b, 0.03, 0.56, 0.03, f, 0.03);
        p.box(mat('#c8e03a', 0.9), a + 0.02, b - 0.02, SHELVES[1], SHELVES[1] + 0.12, 0.04, f, 0.05);
        for (const [i, k] of [[2, '#e6e3da'], [3, '#17181a']] as const) {
          p.add(new THREE.SphereGeometry(0.13, 28, 20), mat(k, 0.3), c, SHELVES[i] + 0.13, p.d / 2 + 0.01);
          p.add(new THREE.SphereGeometry(0.132, 28, 10, 0.5, 2.15, 1.15, 0.6), mat('#0c0d10', 0.1), c, SHELVES[i] + 0.13, p.d / 2 + 0.012);
        }
        stack(4, a, a + 0.38, [SKY_BLUE], 0.15);
        break;
      default: {
        // Drawer below, boxes in sight and a pair of 42 x 83 cm doors with bamboo lattice
        p.box(pine, g, p.w - g, 0.42, SHELVES[1] - 0.02, p.d - 0.02, p.d);
        p.box(pine, g, p.w - g, 0.05, 0.38, p.d - 0.02, p.d);
        p.box(pine, g, p.w - g, 0.05, 0.07, 0.02, p.d - 0.02);
        for (const [i, k] of [[0, WHITE], [1, SKY_BLUE]] as const) {
          const x0 = a + i * 0.4;
          box(p, k, x0, x0 + 0.38, SHELVES[1], 0.15, 0.03, f);
          for (const x of [x0, x0 + 0.195]) box(p, WHITE, x, x + 0.185, SHELVES[1] + 0.15, 0.13, 0.03, f);
          box(p, i ? SKY_BLUE : WHITE, x0, x0 + 0.38, SHELVES[4], 0.15, 0.03, f);
        }
        const lattice = mat('#cdb083', 0.95);
        const weave = mat('#9b7f56', 0.95);
        const [y1, z, z2] = [SHELVES[4] - 0.005, p.d - 0.002, p.d + 0.018];
        const y0 = y1 - 0.83;
        for (const i of [2, 3]) boxes(p, a, b, SHELVES[i], 0.03, p.d - 0.03, 0.34, i);
        for (const [x0, x1, hinge] of [[p.w / 2 - 0.42, p.w / 2 - 0.002, 'left'], [p.w / 2 + 0.002, p.w / 2 + 0.42, 'right']] as const) p.leaf(hinge, [x0, x1, y0, y1], z2, () => {
          for (const x of [x0, x1 - 0.045]) p.box(pine, x, x + 0.045, y0, y1, z, z2);
          for (const y of [y0, (y0 + y1) / 2 - 0.022, y1 - 0.045]) p.box(pine, x0 + 0.045, x1 - 0.045, y, y + 0.045, z, z2);
          p.box(lattice, x0 + 0.045, x1 - 0.045, y0 + 0.045, y1 - 0.045, z + 0.004, z + 0.008);
          for (let x = x0 + 0.07; x < x1 - 0.05; x += 0.028) p.box(weave, x, x + 0.005, y0 + 0.045, y1 - 0.045, z + 0.008, z + 0.0095);
          for (let y = y0 + 0.07; y < y1 - 0.05; y += 0.028) p.box(weave, x0 + 0.045, x1 - 0.045, y, y + 0.005, z + 0.008, z + 0.0095);
        });
      }
    }
  },
  /** Pine IVAR cabinet with two boarded doors */
  'pine-cabinet'(p, m, h) {
    const c = mat(m.color!, 0.65);
    shelved(p, c, 0, p.w, 0, h, p.d - 0.02, 0, undefined, boxes);
    for (const [x0, x1, hinge, s] of [[0.002, p.w / 2 - 0.002, 'left', -1], [p.w / 2 + 0.002, p.w - 0.002, 'right', 1]] as const) p.leaf(hinge, [x0, x1, 0.003, h - 0.02], p.d, () => {
      const n = 4;
      for (let i = 0; i < n; i++) p.box(c, x0 + (i * (x1 - x0)) / n + 0.001, x0 + ((i + 1) * (x1 - x0)) / n - 0.001, 0.003, h - 0.02, p.d - 0.018, p.d);
      p.cyl(c, 0.015, 0.02, p.w / 2 + s * 0.04, h * 0.6, p.d + 0.008).rotation.x = Math.PI / 2;
    });
  },
  'cardboard-box'(p, m, h) {
    p.box(mat(m.color!, 0.95), 0, p.w, 0, h, 0, p.d);
    p.box(mat('#c9ab80', 0.7), p.w / 2 - 0.03, p.w / 2 + 0.03, h, h + 0.001, 0, p.d);
    p.box(mat('#c9ab80', 0.7), p.w / 2 - 0.03, p.w / 2 + 0.03, h - 0.12, h, p.d, p.d + 0.001);
  },
  'top-case'(p, m, h) {
    // Edge-on: wheels on the left and handle on the right
    const c = mat(m.color!, 0.45);
    p.box(c, 0.03, p.w - 0.02, 0.01, h, 0.01, p.d - 0.01, 0.05);
    for (let y = 0.06; y < h - 0.05; y += 0.055) p.box(c, 0.06, p.w - 0.05, y, y + 0.022, 0, p.d, 0.008);
    p.box(M.black, p.w / 2 - 0.09, p.w / 2 + 0.09, h, h + 0.02, p.d / 2 - 0.015, p.d / 2 + 0.015, 0.007);
    for (const y of [0.05, h - 0.05]) for (const z of [0.06, p.d - 0.06]) p.add(new THREE.SphereGeometry(0.026, 14, 10), M.black, 0.02, y, z);
  },
  'cabin-cases'(p, m, h) {
    const n = 3;
    const w = p.w / n;
    [m.color!, '#33425f', '#3a3f4a'].forEach((k, i) => {
      const x = i * w;
      p.box(mat(k, 0.45), x + 0.008, x + w - 0.008, 0.05, h - 0.04, 0.02, p.d, 0.03);
      for (let z = 0.06; z < p.d - 0.05; z += 0.06) p.box(mat(k, 0.45), x + 0.004, x + w - 0.004, 0.08, h - 0.07, z, z + 0.025, 0.004);
      p.box(M.black, x + w * 0.3, x + w * 0.7, h - 0.04, h, p.d - 0.12, p.d - 0.09, 0.008);
      for (const z of [0.06, p.d - 0.06]) for (const q of [x + 0.04, x + w - 0.04]) p.add(new THREE.SphereGeometry(0.025, 12, 8), M.black, q, 0.026, z);
    });
  },
  bag(p, m, h) {
    const c = mat(m.color!, 0.8);
    p.box(c, 0, p.w, 0, h, 0, p.d, Math.min(h, p.d) * 0.42);
    p.box(mat('#e0703a', 0.8), 0.06, p.w - 0.06, h * 0.62, h * 0.66, p.d - 0.03, p.d + 0.001);
  },
  /** BROR bench: steel frame, plywood top and two shelves. With `wheels` it is the trolley. */
  'workbench'(p, m, h) {
    const n = M.black;
    const g = 0.035;
    const height = h - 0.02;
    p.box(mat(m.color!, 0.6), g * 0.5, p.w - g * 0.5, height, h, 0, p.d);
    const foot = m.wheels ? 0.1 : 0;
    for (const x of [0, p.w - g])
      for (const z of [0, p.d - g]) {
        p.box(n, x, x + g, foot, height, z, z + g);
        if (!m.wheels) continue;
        const c = z ? z - 0.01 : z + g + 0.01;
        p.cyl(M.graphite, 0.04, 0.028, x + g / 2, 0.04, c).rotation.z = Math.PI / 2;
        p.box(n, x + 0.002, x + g - 0.002, 0.075, foot, Math.min(c, z), Math.max(c, z + g));
      }
    for (const z of [0, p.d - 0.02]) p.box(n, g, p.w - g, height - 0.04, height, z, z + 0.02);
    const [low, high] = [0.17, h - 0.27];
    for (const y of [low, high]) p.box(n, 0.004, p.w - 0.004, y - 0.035, y, 0.006, p.d - 0.006);
    // Filament spools in their clear boxes, on the lower shelf
    const spots = Math.floor((p.w - 2 * g) / 0.3);
    const step = (p.w - 2 * g) / spots;
    for (let i = 0; i < spots; i++) {
      const x = g + step * (i + 0.5);
      displayCase(p, '#d6d8d8', x - 0.13, x + 0.13, low, 0.28, 0.16, p.d - 0.05);
      p.cyl(mat(['#d8d9d6', '#3c4146', '#c9785a', '#7f8a90'][i % 4], 0.6), 0.1, 0.06, x, low + 0.125, p.d - 0.085, true).renderOrder = -1;
      p.cyl(M.plinthOf, 0.035, 0.062, x, low + 0.125, p.d - 0.084, true);
    }
  },
  '3d-printer'(p, _m, h) {
    const grey = mat('#d9dbda', 0.4);
    const [am, c] = [mat('#e8c22e', 0.5), p.w / 2];
    p.box(grey, 0.04, p.w - 0.04, 0, 0.07, 0.06, p.d - 0.02, 0.015);
    p.box(M.black, 0.07, p.w - 0.07, 0.09, 0.1, 0.05, p.d - 0.07);
    for (const x of [0.03, p.w - 0.06]) p.box(grey, x, x + 0.03, 0.03, h, 0.13, 0.17);
    p.box(grey, 0.03, p.w - 0.03, h - 0.03, h, 0.13, 0.17);
    p.box(am, 0.03, 0.06, 0.12, 0.3, 0.17, 0.174);
    p.box(M.graphite, 0.05, p.w - 0.05, 0.27, 0.3, 0.14, 0.17);
    p.box(grey, c - 0.04, c + 0.04, 0.2, 0.33, 0.17, 0.23, 0.01);
    p.box(am, c - 0.02, c + 0.02, 0.17, 0.2, 0.18, 0.21);
    const pan = p.box(M.black, p.w - 0.13, p.w - 0.02, 0.06, 0.14, p.d - 0.03, p.d - 0.02, 0.004);
    pan.rotation.x = -0.4;
  },
  welder(p, _m, h) {
    p.box(mat('#e2c22b', 0.5), 0, p.w * 0.65, 0, h, 0, p.d * 0.85, 0.012);
    p.box(M.black, 0.015, p.w * 0.65 - 0.015, 0.03, h - 0.02, p.d * 0.85, p.d * 0.85 + 0.004);
    p.cyl(M.black, 0.03, 0.02, p.w * 0.83, 0.01, p.d * 0.6);
    bar(p, [p.w * 0.83, 0.02, p.d * 0.6], [p.w * 0.75, h * 1.1, p.d * 0.35], 0.009, M.steel);
  },
  'tool-panel'(p, _m, h) {
    p.box(mat('#1b1c1e', 0.8), 0, p.w, 0, h, 0, 0.012, 0.005);
    const cutouts = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.005, 0.014), mat('#050506', 1), 17 * 12);
    for (let i = 0; i < 17 * 12; i++) cutouts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0.05 + (i % 17) * 0.041, 0.05 + Math.floor(i / 17) * 0.042, 0.0128));
    p.g.add(cutouts);
    const z = 0.024;
    // Screwdrivers, pliers, spanners and scissors
    ['#d8483a', '#e2a02c', '#3f86b5', '#d8483a'].forEach((k, i) => {
      bar(p, [0.07 + i * 0.05, 0.34, z], [0.07 + i * 0.05, 0.42, z], 0.012, mat(k, 0.5));
      bar(p, [0.07 + i * 0.05, 0.22, z], [0.07 + i * 0.05, 0.34, z], 0.004, M.steel);
    });
    [['#d8483a', 0.33], ['#e07b2c', 0.44], ['#3f86b5', 0.55]].forEach(([k, x]) => {
      for (const s of [-1, 1]) {
        bar(p, [(x as number) + s * 0.008, 0.36, z], [(x as number) + s * 0.034, 0.22, z], 0.008, mat(k as string, 0.5));
        bar(p, [(x as number) + s * 0.01, 0.36, z], [x as number, 0.43, z], 0.008, M.steel);
      }
    });
    [0.64, 0.68, 0.72].forEach((x, i) => {
      bar(p, [x, 0.2 + i * 0.03, z], [x, 0.44, z], 0.006, M.steel);
      p.add(new THREE.TorusGeometry(0.012, 0.005, 8, 18), M.steel, x, 0.45, z);
    });
    for (const [x, k] of [[0.1, '#d9d4c8'], [0.21, '#caa86a']] as const) p.add(new THREE.TorusGeometry(0.036, 0.013, 10, 26), mat(k, 0.7), x, 0.11, z);
    p.box(M.black, 0.4, 0.7, 0.05, 0.13, 0.012, 0.03, 0.006);
  },
  'workshop-shelf'(p, m, h) {
    brorShelf(p, 0);
    for (const x of [0.02, p.w - 0.02]) p.box(M.black, x - 0.0125, x + 0.0125, -0.05, 0.05, 0, 0.012);
    if (m.on !== 'tractor') return;
    // Remote-controlled car
    const [y, c] = [0.025, p.w * 0.42];
    p.box(mat('#c2342b', 0.5), c - 0.14, c + 0.12, y + 0.07, y + 0.13, 0.05, 0.17, 0.02);
    p.box(M.black, c - 0.05, c + 0.08, y + 0.13, Math.min(h, y + 0.19), 0.06, 0.16, 0.015);
    for (const x of [c - 0.11, c + 0.1]) for (const z of [0.035, 0.185]) p.cyl(mat('#1d1e20', 0.95), 0.048, 0.035, x, y + 0.048, z, true);
  },
  'workshop-shelves'(p, _m, h) {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const y = (i * (h - 0.22)) / (n - 1);
      brorShelf(p, y);
    }
    for (const x of [0, p.w - 0.025]) p.box(M.black, x, x + 0.025, -0.06, h - 0.16, 0, 0.012);
    const y = (i: number) => (i * (h - 0.22)) / (n - 1) + 0.025;
    // What stands on it: spools, caps, figures and two printed parts
    p.cyl(mat('#5d6a63', 0.9), 0.09, 0.07, 0.17, y(0) + 0.035, 0.11);
    p.cyl(mat('#6d7480', 0.9), 0.09, 0.07, 0.42, y(0) + 0.035, 0.11);
    for (const [x, k] of [[0.1, '#7b8289'], [0.22, '#c98a5a'], [0.33, '#8fb08a']] as const) p.box(mat(k, 0.7), x, x + 0.07, y(1), y(1) + 0.1, 0.06, 0.13, 0.015);
    p.box(mat('#cfdc3c', 0.6), p.w - 0.16, p.w - 0.05, y(1), y(1) + 0.14, 0.05, 0.14, 0.015);
    const axis = (i: number, k: string) => {
      const [m, r] = [mat(k, 0.5), [0.03, 0.055, 0.04, 0.06, 0.045, 0.055, 0.03, 0.05, 0.025]];
      r.forEach((q, j) => (p.cyl(m, q, 0.036, 0.14 + j * 0.045, y(i) + 0.075, 0.11).rotation.z = Math.PI / 2));
      for (const x of [0.13, 0.5]) p.box(m, x, x + 0.02, y(i), y(i) + 0.06, 0.07, 0.15);
    };
    axis(2, '#e9e9e6');
    axis(3, '#8f9498');
  },
  router(p, _m, h) {
    p.box(M.black, 0, p.w, 0, h * 0.45, 0, p.d, 0.012);
    for (const x of [0.02, p.w - 0.02]) p.cyl(M.black, 0.007, h, x, h / 2, p.d / 2);
  },
  stool(p, m, h) {
    const c = mat(m.color!, 0.5);
    p.cyl(c, p.w * 0.45, 0.035, p.w / 2, h - 0.0175, p.d / 2);
    const e = 0.02;
    for (const x of [0, 1]) for (const z of [0, 1]) {
      const [a, b] = [x ? p.w - e : e, z ? p.d - e : e];
      bar(p, [a, 0, b], [x ? p.w * 0.68 : p.w * 0.32, h - 0.03, z ? p.d * 0.68 : p.d * 0.32], 0.015, c);
    }
    for (const z of [0.06, p.d - 0.06]) bar(p, [0.06, 0.24, z], [p.w - 0.06, 0.24, z], 0.01, c);
    for (const x of [0.05, p.w - 0.05]) bar(p, [x, 0.2, 0.06], [x, 0.2, p.d - 0.06], 0.01, c);
  },
  ladder(p, m, h) {
    const c = mat(m.color!, 0.6);
    const g = 0.035;
    p.box(c, 0, p.w, h - 0.025, h, 0, p.d * 0.55, 0.006);
    p.box(c, 0, p.w, h * 0.48, h * 0.48 + 0.025, p.d * 0.45, p.d, 0.006);
    for (const x of [0.02, p.w - g - 0.02]) {
      p.box(c, x, x + g, 0, h - 0.025, 0.02, 0.02 + g);
      p.box(c, x, x + g, 0, h - 0.025, p.d * 0.5 - g, p.d * 0.5);
      p.box(c, x, x + g, 0, h * 0.48, p.d - g - 0.01, p.d - 0.01);
      p.box(c, x + 0.006, x + g - 0.006, 0.1, 0.14, 0.05, p.d - 0.04);
    }
  },
  cover(p, m, h) {
    // Canvas rolled up and strapped to two hooks
    const c = mat(m.color!, 0.95);
    const r = Math.min(h, p.d) / 2;
    const o = p.add(new THREE.CapsuleGeometry(r * 0.8, p.w - r * 1.8, 6, 18), c, p.w / 2, h / 2, p.d / 2);
    o.rotation.z = Math.PI / 2;
    for (const x of [p.w * 0.22, p.w * 0.5, p.w * 0.8]) {
      p.add(new THREE.SphereGeometry(r * 0.95, 18, 12).scale(1.9, 1, 1), c, x - p.w * 0.1, h / 2 - 0.01, p.d / 2);
      const t = p.add(new THREE.TorusGeometry(r * 0.86, 0.01, 8, 24), M.black, x, h / 2, p.d / 2);
      t.rotation.y = Math.PI / 2;
      p.box(M.graphite, x - 0.01, x + 0.01, h * 0.5, h, 0, 0.02);
    }
  },
};
