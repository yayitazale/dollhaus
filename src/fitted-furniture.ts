import { soundbar } from './media';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, type Piece } from './fixtures';
import type { Constructor } from './furniture';
import { gloss, cache, drawing, mat } from './paint';
import type { Furniture } from './types';

const text = (m: Furniture, k: string, def: string) => (m[k] as string | undefined) ?? def;

/** Material with a pattern, one per key. */
function withDrawing(key: string, side: number, paint: (g: CanvasRenderingContext2D) => void, roughness: number) {
  if (!cache.has(key)) {
    const t = drawing(side, side, paint);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    cache.set(key, new THREE.MeshStandardMaterial({ map: t, roughness }));
  }
  return cache.get(key)!;
}

/** Series of numbers between 0 and 1 that always comes out the same */
function random(seed: number) {
  let n = seed;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

/** Dark stone with light veins */
export const stone = (color: string) =>
  withDrawing(`${color}|stone`, 512, (g) => {
    const r = random(7);
    g.fillStyle = color;
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#d8d6d0';
    for (let i = 0; i < 16; i++) {
      let [x, y] = [r() * 512, r() * 512];
      g.globalAlpha = 0.12 + r() * 0.3;
      g.lineWidth = 0.6 + r() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 7; k++) g.lineTo((x += 20 + r() * 50), (y += (r() - 0.35) * 60));
      g.stroke();
    }
    g.globalAlpha = 1;
  }, 0.4);

/** Fabric with loose branches and leaves: the first colour is the background */
const printed = (c: string[]) =>
  withDrawing(`${c.join()}|branches`, 1024, (g) => {
    const r = random(23);
    g.fillStyle = c[0];
    g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 80; i++) {
      const color = c[1 + (i % (c.length - 1))];
      g.save();
      g.translate(((i % 9) + 0.2 + r() * 0.6) * 114, (Math.floor(i / 9) + 0.2 + r() * 0.6) * 114);
      g.rotate(r() * 6.3);
      g.strokeStyle = g.fillStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, 50);
      g.quadraticCurveTo(12, 0, 0, -50);
      g.stroke();
      for (let k = 0; k < 5; k++)
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(6 + s * 14, 36 - k * 19, 13, 5.5, s * -0.6, 0, 7);
          g.fill();
        }
      g.restore();
    }
  }, 0.95);

const GRID = () =>
  withDrawing('lattice', 256, (g) => {
    g.fillStyle = '#c2a279';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 8) {
      g.fillStyle = i % 16 ? '#d3b890' : '#a0835c';
      g.fillRect(i, 0, 4, 256);
      g.globalAlpha = 0.6;
      g.fillRect(0, i, 256, 4);
      g.globalAlpha = 1;
    }
  }, 0.8);

export function bar(p: Piece, m: THREE.Material, a: [number, number, number], b: [number, number, number], r: number, r2 = r) {
  const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const o = p.add(new THREE.CylinderGeometry(r2, r, A.distanceTo(B), 12), m);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return o;
}

/** Straight batten between two points of the side, given as [y, z]. `width` goes in x and `edge` across. */
function batten(p: Piece, m: THREE.Material, x: number, a: [number, number], b: [number, number], width: number, edge: number) {
  const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dy, dz);
  const o = p.box(m, -width / 2, width / 2, -l / 2, l / 2, -edge / 2, edge / 2, Math.min(width, edge) * 0.3);
  o.position.set(x, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  o.rotation.x = Math.atan2(dz, dy);
  return o;
}

/** Fabric with threads of several tones */
const mottled = (color: string) =>
  withDrawing(`${color}|mottled`, 256, (g) => {
    const r = random(23);
    g.fillStyle = color;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1100; i++) {
      g.globalAlpha = 0.02 + r() * 0.05;
      g.fillStyle = r() < 0.5 ? '#ffffff' : '#20242a';
      const [x, y, l] = [r() * 256, r() * 256, 14 + r() * 60];
      if (i % 3) g.fillRect(x, y, 1.2, l);
      else g.fillRect(x, y, l, 1.2);
    }
  }, 0.95);

/** Cushion leaning on the backrest */
export function cushion(p: Piece, m: THREE.Material, x: number, y: number, z: number, side: number, height = side, tilted = -0.35, turn = 0) {
  const o = p.box(m, -side / 2, side / 2, -height / 2, height / 2, -0.06, 0.06, 0.055);
  o.position.set(x, y + height / 2, z);
  o.rotation.set(tilted, turn, 0, 'YXZ');
}

/** One-piece chair, with arms if it has them, on thin legs */
export function shellChair(p: Piece, m: Furniture, h: number) {
  const t = mat(m.color!, 0.7);
  const leg = mat(text(m, 'legs', '#8f9296'), 0.4, 0.3);
  const c = p.w / 2;
  p.box(t, 0.05, p.w - 0.05, 0.42, 0.46, 0.06, p.d - 0.02, 0.02);
  // Curved backrest that drops at the sides to become an arm
  const arch = m.arms ? 1.75 : 1.05;
  const r = c - 0.012;
  const n = 24;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2 * arch;
    const side = Math.abs(a) / arch;
    const height = m.arms ? h - (h - 0.64) * THREE.MathUtils.smoothstep(side, 0.35, 0.9) : h - 0.05 * side ** 2;
    const [x, z] = [c + Math.sin(a) * r, 0.012 + (p.d * 0.62) * (1 - Math.cos(a))];
    pos.push(c + (x - c) * 0.9, 0.44, z * 0.9 + 0.05, x, height, z);
    if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const k = `${m.color}|shell`;
  if (!cache.has(k)) cache.set(k, Object.assign(t.clone(), { side: THREE.DoubleSide }));
  p.add(g, cache.get(k)!);
  for (const x of [0, 1]) for (const z of [0, 1]) bar(p, leg, [x ? p.w - 0.03 : 0.03, 0, z ? p.d - 0.03 : 0.03], [x ? p.w - 0.13 : 0.13, 0.43, z ? p.d - 0.12 : 0.14], 0.009, 0.011);
}

/** Ready-made and joinery furniture that fits given measurements */
export const FITTED: Record<string, Constructor> = {
  /** Straight-armed sofa. `seat`: height; `seats`: cushions; `cushions`: colours of the loose ones; `tufted`: one-piece backrest with buttons */
  'straight-sofa'(p, m, h) {
    const t = mat(m.color!, 0.95);
    const leg = mat(text(m, 'legs', '#4a3224'), 0.5);
    const seat = m.seat as number;
    const b = m.tufted ? 0.13 : 0.16;
    const n = m.seats as number;
    const arm = m.tufted ? seat + 0.17 : seat + 0.2;
    p.box(t, b * 0.6, p.w - b * 0.6, 0.13, seat - 0.12, 0.04, p.d - 0.03, 0.03);
    for (const x of [0, p.w - b]) {
      const o = p.box(t, x, x + b, 0.13, arm, 0.05, p.d - 0.01, 0.055);
      if (m.tufted) o.rotation.z = (x ? -1 : 1) * 0.12;
    }
    p.box(t, 0.03, p.w - 0.03, 0.13, m.tufted ? h : h - 0.12, 0, 0.2, 0.07);
    const a = (p.w - 2 * b) / n;
    for (let i = 0; i < n; i++) {
      p.box(t, b + i * a + 0.004, b + (i + 1) * a - 0.004, seat - 0.13, seat, 0.17, p.d, 0.05);
      if (m.tufted) continue;
      const o = p.box(t, b + i * a + 0.01, b + (i + 1) * a - 0.01, seat - 0.02, h, 0.17, 0.36, 0.08);
      o.rotation.x = -0.16;
    }
    if (m.tufted) for (let i = 1; i < 5; i++) p.add(new THREE.SphereGeometry(0.014, 10, 8), mat('#b9b1a2', 0.9), (i * p.w) / 5, h - 0.14, 0.2);
    const looseSet = (m.cushions as string[] | undefined) ?? [];
    looseSet.forEach((c, i) => {
      const leftX = i < Math.ceil(looseSet.length / 2);
      const k = leftX ? i : looseSet.length - 1 - i;
      cushion(p, mat(c, 0.95), leftX ? b + 0.2 + k * 0.24 : p.w - b - 0.2 - k * 0.24, seat - 0.01, 0.38 + k * 0.07, 0.42, 0.4, -0.35, leftX ? 0.25 : -0.25);
    });
    for (const x of [0.1, p.w - 0.1]) for (const z of [0.09, p.d - 0.09]) p.cyl(leg, 0.02, 0.14, x, 0.07, z);
  },
  /** Panelled unit: `rows` from bottom to top, each with its share of the height and how many fronts it has */
  'panelled-unit'(p, m, h) {
    const c = mat(m.color!, 0.5);
    const leg = mat(text(m, 'legs', m.color!), 0.5);
    const y0 = (m.lift as number | undefined) ?? 0.06;
    const g = 0.018;
    const f = p.d - 0.02;
    const rows = m.rows as { part: number; n: number; open?: boolean }[];
    const total = rows.reduce((t, q) => t + q.part, 0);
    const front = m.front === 'lattice' ? GRID() : m.front === 'mirror' ? M.moon : c;
    const opened = rows.some((q) => q.open);
    if (opened) {
      for (const x of [0, p.w - g]) p.box(c, x, x + g, y0, h, 0, f);
      p.box(c, 0, p.w, y0, h, 0, 0.01);
    } else p.box(mat(text(m, 'joint', '#3a3a3a'), 0.8), 0.004, p.w - 0.004, y0 + 0.004, h - 0.01, 0, f - 0.002);
    p.box(c, 0, p.w, h - g, h, 0, p.d);
    p.box(c, 0, p.w, y0, y0 + g, 0, p.d);
    if (!opened) for (const x of [0, p.w - g]) p.box(c, x, x + g, y0, h, 0, p.d);
    let y = y0 + g;
    const useful = h - y0 - 2 * g;
    for (const q of rows) {
      const height = (useful * q.part) / total;
      const a = (p.w - 2 * g) / q.n;
      if (q.open) {
        p.box(c, g, p.w - g, y, y + 0.014, 0, f);
        for (let i = 0; i < q.n; i++) {
          // Storage basket in each gap
          if (m.baskets) p.box(mat(m.baskets as string, 0.95), g + i * a + 0.015, g + (i + 1) * a - 0.015, y + 0.016, y + height * 0.86, 0.03, f - 0.01, 0.012);
          if (i && i % 2 === 0) p.box(c, g + i * a - 0.008, g + i * a + 0.008, y, y + height, 0, f);
        }
        y += height;
        continue;
      }
      for (let i = 0; i < q.n; i++) {
        const [x0, x1] = [g + i * a + 0.002, g + (i + 1) * a - 0.002];
        const [b0, b1] = [y + 0.002, y + height - 0.002];
        p.box(c, x0, x1, b0, b1, f, p.d - 0.001);
        if (front !== c) {
          const e = m.front === 'mirror' ? 0.004 : 0.03;
          p.box(front, x0 + e, x1 - e, b0 + e, b1 - e, p.d - 0.001, p.d + 0.001);
        }
        const puller = m.pull as string | undefined;
        if (!puller) continue;
        const metal = mat(puller, 0.4, 0.4);
        const cx = (x0 + x1) / 2;
        // On a pair of doors, next to the other leaf; on a drawer, centred
        if (q.n > 1 && height > 0.35) {
          const x = i % 2 ? x0 + 0.03 : x1 - 0.03;
          p.box(metal, x - 0.006, x + 0.006, (b0 + b1) / 2 - 0.06, (b0 + b1) / 2 + 0.06, p.d, p.d + 0.018);
        } else p.box(metal, cx - 0.05, cx + 0.05, b1 - Math.min(0.05, height / 2) - 0.006, b1 - Math.min(0.05, height / 2) + 0.006, p.d, p.d + 0.018);
      }
      y += height;
    }
    if (m.chassis) {
      // Wooden legs joined by a rail, set inwards
      for (const x of [p.w * 0.12, p.w * 0.88]) for (const z of [0.03, p.d - 0.07]) p.box(leg, x - 0.018, x + 0.018, 0, y0, z, z + 0.036);
      for (const z of [0.035, p.d - 0.065]) p.box(leg, p.w * 0.12, p.w * 0.88, y0 - 0.025, y0, z, z + 0.026);
    } else if (y0 > 0.08) for (const x of [0.012, p.w - 0.037]) for (const z of [0.012, p.d - 0.037]) p.box(leg, x, x + 0.025, 0, y0, z, z + 0.025);
    else if (y0) p.box(c, 0.01, p.w - 0.01, 0, y0, 0.01, p.d - 0.03);
  },
  /** Light table: drawer under the top, tapered legs, shelf, monitor or writing-desk hutch */
  'drawer-table'(p, m, h) {
    const c = mat(m.color!, 0.45);
    const leg = mat(text(m, 'legs', m.color!), 0.5);
    const y = (m.tabletop as number | undefined) ?? h;
    p.box(c, 0, p.w, y - 0.022, y, 0, p.d, 0.006);
    for (const x of [0.03, p.w - 0.03]) for (const z of [0.03, p.d - 0.03]) p.add(new THREE.CylinderGeometry(0.019, 0.011, y - 0.02, 14), leg, x, (y - 0.02) / 2, z);
    if (!m.noDrawer) {
      p.box(leg, 0.02, p.w - 0.02, y - 0.13, y - 0.022, 0.02, p.d - 0.02);
      p.box(c, 0.05, p.w - 0.05, y - 0.12, y - 0.03, p.d - 0.02, p.d - 0.012);
      p.cyl(mat('#b08d57', 0.35, 0.6), 0.01, 0.018, p.w / 2, y - 0.075, p.d - 0.004, true);
    }
    if (m.shelf) p.box(c, 0.02, p.w - 0.02, 0.14, 0.158, 0.02, p.d - 0.02);
    if (m.monitor) {
      const [x, a] = [p.w / 2, 0.31];
      p.box(M.black, x - a, x + a, y + 0.11, y + 0.47, 0.1, 0.125, 0.004);
      p.box(mat('#0b0c0f', 0.12), x - a + 0.008, x + a - 0.008, y + 0.12, y + 0.462, 0.125, 0.127);
      p.box(M.black, x - 0.02, x + 0.02, y, y + 0.2, 0.08, 0.1);
      p.box(M.black, x - 0.11, x + 0.11, y, y + 0.01, 0.04, 0.2);
      p.box(M.black, x - 0.2, x + 0.2, y, y + 0.018, 0.27, 0.39, 0.006);
    }
    if (h > y + 0.05) {
      // Writing-desk hutch: two small drawers and pigeonholes
      const z = p.d * 0.42;
      p.box(c, 0, p.w, h - 0.014, h, 0, z);
      p.box(c, 0, p.w, y, h, 0, 0.012);
      for (const x of [0, p.w * 0.33, p.w * 0.67, p.w - 0.014]) p.box(c, x, x + 0.014, y, h, 0, z);
      p.box(c, p.w * 0.33, p.w * 0.67, h - 0.075, h - 0.014, z - 0.02, z - 0.004);
      p.cyl(mat('#b08d57', 0.35, 0.6), 0.007, 0.014, p.w / 2, h - 0.045, z, true);
      for (const x of [0, p.w - 0.014]) p.box(c, x, x + 0.014, y, y + 0.07, z, p.d - 0.06, 0.004);
    }
  },
  /** Upholstered, made bed. `bed`: height up to the mattress; with `headboard`, its colour; `cover` and `clothes`: background and colours of the print */
  'made-bed'(p, m, h) {
    const height = m.bed as number;
    const z0 = m.headboard ? 0.09 : 0.01;
    const fabric = printed([text(m, 'cover', '#e9e6df'), ...(m.clothes as string[])]);
    const base = mat(text(m, 'color', '#d9d3c8'), 0.9);
    if (m.headboard) p.box(mat(m.headboard as string, 0.95), 0, p.w, 0.08, h, 0, 0.08, 0.03);
    p.box(base, 0.03, p.w - 0.03, 0.14, height - 0.24, z0, p.d - 0.03, 0.015);
    for (const x of [0.12, p.w - 0.12]) for (const z of [z0 + 0.15, p.d - 0.18]) p.box(M.black, x - 0.02, x + 0.02, 0, 0.15, z, z + 0.04);
    p.box(mat('#f1efea', 0.95), 0.025, p.w - 0.025, height - 0.25, height - 0.03, z0, p.d - 0.03, 0.05);
    const falls = m.bedspread ? 0.08 : height - 0.36;
    p.box(fabric, 0.004, p.w - 0.004, falls, height, z0 + (m.bedspread ? 0.02 : 0.42), p.d, 0.045);
    const pillows = m.pillows as string[];
    const q = p.w / 4;
    for (const s of [1, 3]) {
      if (!m.bedspread) cushion(p, fabric, s * q, height - 0.01, z0 + 0.36, 0.62, 0.36, -0.75);
      cushion(p, mat(pillows[0], 0.95), s * q, height - 0.02, z0 + 0.15, 0.6, 0.4, -0.3);
      if (pillows[1]) cushion(p, mat(pillows[1], 0.95), s * q, height - 0.01, z0 + 0.36, 0.5, 0.28, -0.6);
    }
  },
  /** Wall-to-wall bookcase: glass cabinet in the first unit, shelves with books in the others and cupboards below */
  'built-in-bookcase'(p, m, h) {
    const mad = mat(m.color!, 0.45);
    const depth = mat(text(m, 'bg', '#5a2c17'), 0.7);
    const n = m.units as number;
    const g = 0.028;
    const a = (p.w - g) / n;
    const lowUnit = 0.62;
    const plinth = 0.07;
    const ceiling = h - 0.09;
    const backward = Math.min(0.05, p.d * 0.1);
    p.box(depth, 0, p.w, plinth, ceiling, 0, 0.012);
    p.box(mad, 0, p.w, 0, plinth, 0, p.d - 0.03);
    p.box(mad, 0, p.w, ceiling, h, 0, p.d, 0.006);
    const books = new Map<string, THREE.BufferGeometry[]>();
    const tones = ['#74403a', '#cfc8b8', '#4a5b68', '#a98a5c', '#525a4c', '#e2ded4', '#37373a', '#8c8579', '#b7ab96', '#d9d6cf'];
    const r = random(91);
    const book = (color: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      if (!books.has(color)) books.set(color, []);
      books.get(color)!.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    };
    for (let i = 0; i <= n; i++) p.box(mad, i * a, i * a + g, plinth, ceiling, 0.012, p.d - 0.01);
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [i * a + g, (i + 1) * a];
      const cabinet = i === 0;
      const start = cabinet ? plinth : lowUnit;
      const rows = cabinet ? 6 : 5;
      const height = (ceiling - start) / rows;
      for (let k = 0; k < rows; k++) {
        const y = start + k * height;
        p.box(cabinet && k ? M.glazing : mad, x0, x1, y, y + 0.02, 0.012, p.d - 0.03);
        let x = x0 + 0.015;
        // Some gaps left empty, so that it does not look like a wall of books
        const end = x1 - 0.02 - (r() < 0.35 ? a * 0.35 : r() * 0.06);
        while (x < end) {
          const w = 0.018 + r() * 0.026;
          if (x + w > end) break;
          book(tones[Math.floor(r() * tones.length)], x, x + w - 0.0015, y + 0.02, y + 0.02 + height * (0.52 + r() * 0.24), backward, backward + Math.min(0.2, p.d - 0.045 - backward) * (0.75 + r() * 0.25));
          x += w;
        }
      }
      if (cabinet) {
        p.box(M.glazing, x0, x1, plinth + 0.005, ceiling - 0.005, p.d - 0.022, p.d - 0.016);
        for (const [b0, b1, c0, c1] of [[x0, x0 + 0.03, plinth, ceiling], [x1 - 0.03, x1, plinth, ceiling], [x0, x1, plinth, plinth + 0.03], [x0, x1, ceiling - 0.03, ceiling]]) p.box(mad, b0, b1, c0, c1, p.d - 0.024, p.d - 0.006);
      } else {
        const c = (x0 + x1) / 2;
        p.box(mad, x0 + 0.002, c - 0.0015, plinth + 0.003, lowUnit - 0.003, p.d - 0.026, p.d - 0.006);
        p.box(mad, c + 0.0015, x1 - 0.002, plinth + 0.003, lowUnit - 0.003, p.d - 0.026, p.d - 0.006);
        for (const x of [c - 0.03, c + 0.03]) p.cyl(mat('#b08d57', 0.35, 0.6), 0.009, 0.016, x, lowUnit - 0.09, p.d + 0.001, true);
      }
    }
    for (const [color, geos] of books) p.add(mergeGeometries(geos), mat(color, 0.85));
  },
  /** Diamond rug: background and pattern colours */
  'diamond-rug'(p, m, h) {
    const [light, dark] = [m.color!, text(m, 'drawing', '#3b3d42')];
    const t = withDrawing(`${light}${dark}|diamonds${p.w}x${p.d}`, 256, (g) => {
      g.fillStyle = light;
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = dark;
      for (let k = 0; k < 3; k++) {
        g.lineWidth = 16;
        const e = 128 - k * 40;
        g.beginPath();
        g.moveTo(128, 128 - e);
        g.lineTo(128 + e, 128);
        g.lineTo(128, 128 + e);
        g.lineTo(128 - e, 128);
        g.closePath();
        g.stroke();
      }
    }, 1);
    t.map!.repeat.set(Math.round(p.w / 0.14), Math.round(p.d / 0.14));
    const edge = mat(light, 1);
    const meshData: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]> = p.add(new THREE.BoxGeometry(p.w, h, p.d), edge, p.w / 2, h / 2, p.d / 2);
    meshData.material = [edge, edge, t, edge, edge, edge];
  },
  /** Wooden chair with a slatted back and a rush seat */
  'rush-chair'(p, m, h) {
    const mad = mat(m.color!, 0.55);
    for (const x of [0.02, p.w - 0.02]) {
      bar(p, mad, [x, 0, 0.03], [x, h, 0.005], 0.017, 0.013);
      bar(p, mad, [x, 0, p.d - 0.03], [x, 0.46, p.d - 0.03], 0.013, 0.018);
      for (const y of [0.15, 0.27]) bar(p, mad, [x, y, 0.03], [x, y, p.d - 0.03], 0.009);
    }
    for (const y of [0.6, 0.71, 0.82]) p.box(mad, 0.02, p.w - 0.02, y, y + 0.045, 0.008, 0.022, 0.006);
    for (const z of [0.03, p.d - 0.03]) bar(p, mad, [0.02, 0.22, z], [p.w - 0.02, 0.22, z], 0.009);
    p.box(mat('#c9a56b', 0.95), 0, p.w, 0.43, 0.47, 0.02, p.d, 0.018);
  },
  /** Floor reading lamp: the arm goes to the right */
  'reading-lamp'(p, m, h) {
    const c = mat(m.color!, 0.35, 0.5);
    const z = p.d / 2;
    p.cyl(c, z, 0.025, z, 0.0125, z);
    bar(p, c, [z, 0, z], [z, h * 0.68, z], 0.009);
    bar(p, c, [z, h * 0.68, z], [z + 0.12, h - 0.03, z], 0.008);
    bar(p, c, [z + 0.12, h - 0.03, z], [p.w - 0.09, h - 0.1, z], 0.008);
    const o = p.add(new THREE.CylinderGeometry(0.03, 0.08, 0.13, 24, 1, true), mat(m.color!, 0.45), p.w - 0.08, h - 0.15, z);
    o.rotation.z = 0.25;
    p.add(new THREE.SphereGeometry(0.03, 14, 10), gloss('#fff0d8', 1.1), p.w - 0.075, h - 0.17, z);
  },
  /** Floor lamp that lights the ceiling from a disc */
  'ceiling-lamp'(p, m, h) {
    const c = mat(m.color!, 0.3, 0.6);
    const r = p.d / 2;
    p.cyl(c, r, 0.02, r, 0.01, r);
    p.cyl(c, 0.009, h - 0.03, r, (h - 0.03) / 2, r);
    p.cyl(c, r * 0.9, 0.022, p.w - r, h - 0.02, r);
    bar(p, c, [r, h - 0.12, r], [p.w - r, h - 0.03, r], 0.007);
    p.cyl(gloss('#fff0d8', 1.1), r * 0.78, 0.006, p.w - r, h - 0.005, r);
  },
  'soundbar'(p, m, h) {
    if (m.design) return soundbar(p, m, h);
    p.box(mat(m.color!, 0.85), 0, p.w, 0, h, 0, p.d, 0.025);
  },
  /** Wall shelves on brackets, with boxes, towels and jars in order */
  'wall-shelves'(p, m, h) {
    const c = mat(m.color!, 0.6);
    const n = (m.n as number | undefined) ?? 3;
    const [g, foot, opening] = [0.02, 0.1, 0.22];
    const step = n > 1 ? (h - foot - g - opening) / (n - 1) : 0;
    const free = Math.min(opening, step || opening) - g - 0.03;
    const colors = (m.things as string[] | undefined) ?? ['#e6e2d8', '#8fb0ad', '#c9b48f', '#dfe6e6'];
    const r = random(n * 31 + Math.round(p.w * 100));
    for (let i = 0; i < n; i++) {
      const y = foot + i * step;
      p.box(c, 0, p.w, y, y + g, 0, p.d);
      for (const x of [0.1, p.w - 0.12]) {
        p.box(M.plinthOf, x, x + 0.02, y - foot, y, 0, 0.004);
        p.box(M.plinthOf, x, x + 0.02, y - 0.004, y, 0, p.d * 0.75);
      }
      if (m.empty) continue;
      const [y0, depth] = [y + g, p.d - 0.03];
      for (let x = 0.03, k = i; x < p.w - 0.1; k++) {
        const color = mat(colors[k % colors.length], 0.8);
        const whichOne = p.d < 0.2 ? 2 : k % 3;
        if (whichOne === 0) {
          // Box with a lid
          const a = Math.min(0.26, p.w - 0.03 - x);
          p.box(color, x, x + a, y0, y0 + free * 0.7, 0.02, depth, 0.008);
          p.box(c, x - 0.004, x + a + 0.004, y0 + free * 0.7, y0 + free * 0.8, 0.016, depth + 0.004, 0.004);
          x += a + 0.04;
        } else if (whichOne === 1) {
          // Folded towels
          const a = Math.min(0.22, p.w - 0.03 - x);
          for (let q = 0; q < 3; q++) p.box(q % 2 ? c : color, x, x + a, y0 + q * 0.04, y0 + q * 0.04 + 0.038, 0.03, depth, 0.012);
          x += a + 0.04;
        } else {
          const q = 0.02 + r() * 0.012;
          const height = free * (0.55 + r() * 0.4);
          p.cyl(color, q, height, x + q, y0 + height / 2, p.d / 2);
          p.cyl(M.plinthOf, q * 0.55, 0.02, x + q, y0 + height + 0.01, p.d / 2);
          x += 2 * q + 0.025;
        }
      }
    }
  },
  /** Low wooden armchair: splayed legs, thin arms that rise towards the front, and tilted seat and back */
  'reclined-armchair'(p, m, h) {
    const mad = mat(text(m, 'legs', '#6a4128'), 0.45);
    const fabric = mottled(m.color!);
    // Proportions of an armchair 78 deep and 76 high
    const [ky, kz] = [h / 0.76, p.d / 0.78];
    const q = (y: number, z: number): [number, number] => [y * ky, z * kz];
    for (const x of [0.027, p.w - 0.027]) {
      batten(p, mad, x, q(0.004, 0.035), q(0.585, 0.2), 0.028, 0.048);
      batten(p, mad, x, q(0.004, 0.7), q(0.612, 0.585), 0.028, 0.046);
      batten(p, mad, x, q(0.572, 0.075), q(0.62, 0.66), 0.052, 0.02);
      batten(p, mad, x, q(0.21, 0.095), q(0.275, 0.65), 0.024, 0.055);
    }
    p.box(mad, 0.03, p.w - 0.03, 0.235 * ky, 0.285 * ky, 0.635 * kz, 0.66 * kz, 0.005);
    p.box(mad, 0.03, p.w - 0.03, 0.2 * ky, 0.25 * ky, 0.1 * kz, 0.125 * kz, 0.005);
    const cushion = (y: number, z: number, height: number, depth: number, turn: number) => {
      const o = p.box(fabric, 0.043, p.w - 0.043, -height / 2, height / 2, -depth / 2, depth / 2, 0.045);
      o.position.y = y * ky;
      o.position.z = z * kz;
      o.rotation.x = turn;
    };
    cushion(0.335, 0.49, 0.14 * ky, 0.55 * kz, -0.16);
    cushion(0.512, 0.172, 0.5 * ky, 0.13 * kz, -0.36);
  },
  /** Reading wall light with an arm */
  'wall-light'(p, m, h) {
    const c = mat(m.color!, 0.3, 0.6);
    p.box(c, p.w / 2 - 0.03, p.w / 2 + 0.03, h - 0.08, h, 0, 0.02, 0.004);
    p.box(c, p.w / 2 - 0.006, p.w / 2 + 0.006, h - 0.05, h - 0.03, 0.02, p.d - 0.05);
    p.cyl(c, 0.05, 0.035, p.w / 2, h - 0.05, p.d - 0.05);
    p.cyl(gloss('#fff0d8', 1.1), 0.042, 0.006, p.w / 2, h - 0.069, p.d - 0.05);
  },
};
