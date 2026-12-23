// Prepares the garage car from the original model (see docs/credits.md):
// npm i --no-save meshoptimizer && node scripts/prepare-car.mjs highland.glb
// Removes what is not seen from outside, reduces triangles and stores 16-bit integers in the library.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const LENGTH = 4.72;
const b = readFileSync(process.argv[2]);
const nJson = b.readUInt32LE(12);
const j = JSON.parse(b.subarray(20, 20 + nJson).toString());
const bin = b.subarray(28 + nJson);
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = j.accessors[i];
  const v = j.bufferViews[a.bufferView];
  const T = TYPES[a.componentType];
  const n = N[a.type];
  const step = v.byteStride ?? n * T.BYTES_PER_ELEMENT;
  const r = new T(a.count * n);
  for (let k = 0; k < a.count; k++) {
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + k * step;
    r.set(new T(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + n * T.BYTES_PER_ELEMENT)), k * n);
  }
  return r;
}

/** What each material of the original is */
const PART = { 0: 'black', 1: 'black', 2: 'black', 3: 'black', 4: 'black', 5: 'glass', 6: 'black', 7: 'glass', 8: 'glass', 9: 'paint', 10: 'chrome', 11: 'black', 12: 'rim', 13: 'tailLight', 14: 'amber', 15: 'headlight', 16: 'tyre' };
const OUTSIDE = /seat|dashboard|touchscreen|steering/;
const meshList = j.meshes.flatMap((m) => m.primitives.map((p) => ({ m, p }))).filter(({ m }) => !OUTSIDE.test(m.name));
// Box of the bodywork to centre and scale it: x along, y across, z up
const paint = meshList.filter(({ p }) => p.material === 9).map(({ p }) => read(p.attributes.POSITION));
const lim = [[Infinity, -Infinity], [Infinity, -Infinity]];
for (const a of paint) for (let i = 0; i < a.length; i += 3) for (const e of [0, 1]) lim[e] = [Math.min(lim[e][0], a[i + e]), Math.max(lim[e][1], a[i + e])];
const k = LENGTH / (lim[0][1] - lim[0][0]);
const middle = lim.map(([a, c]) => (a + c) / 2);

const triangles = []; // per triangle: nine coordinates, nine of normal, part
for (const { m, p } of meshList) {
  const [pos, nor] = [read(p.attributes.POSITION), read(p.attributes.NORMAL)];
  const idx = p.indices === undefined ? Uint32Array.from({ length: pos.length / 3 }, (_, i) => i) : read(p.indices);
  const headlightCover = p.material === 7 && /headlights/.test(m.name);
  for (let t = 0; t < idx.length; t += 3) {
    const [P, Q] = [[], []];
    for (const v of [idx[t], idx[t + 1], idx[t + 2]]) {
      P.push((pos[v * 3 + 1] - middle[1]) * k, pos[v * 3 + 2] * k, (pos[v * 3] - middle[0]) * k);
      Q.push(nor[v * 3 + 1], nor[v * 3 + 2], nor[v * 3]);
    }
    triangles.push({ P, Q, part: headlightCover ? 'lid' : PART[p.material], seen: false });
  }
}

// --- What is seen from outside: depth map from many directions ---
const R = 1500;
const M = R / 5.6;
const DIRECTIONS = 160;
const z = new Float32Array(R * R);
for (let d = 0; d < DIRECTIONS; d++) {
  // Spiral distribution, from the zenith to slightly below the horizon
  const y = 1 - (d / (DIRECTIONS - 1)) * 1.12;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const f = d * Math.PI * (3 - Math.sqrt(5));
  const D = [Math.cos(f) * r, y, Math.sin(f) * r];
  const ref = Math.abs(y) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const crossShape = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const unis = (a) => a.map((x) => x / Math.hypot(...a));
  const U = unis(crossShape(ref, D));
  const V = crossShape(D, U);
  const view = (P, i) => {
    const q = [P[i], P[i + 1] - 0.7, P[i + 2]];
    const e = (A) => q[0] * A[0] + q[1] * A[1] + q[2] * A[2];
    return [R / 2 + e(U) * M, R / 2 + e(V) * M, e(D)];
  };
  z.fill(-1e9);
  for (const t of triangles) {
    if (t.part === 'lid') continue;
    const [A, B, C] = [view(t.P, 0), view(t.P, 3), view(t.P, 6)];
    const s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(s) < 1e-9) continue;
    const [x0, x1] = [Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5), Math.floor(Math.max(A[0], B[0], C[0]) - 0.5)];
    const [y0, y1] = [Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5), Math.floor(Math.max(A[1], B[1], C[1]) - 0.5)];
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const [X, Y] = [px + 0.5, py + 0.5];
      const b1 = ((X - A[0]) * (C[1] - A[1]) - (Y - A[1]) * (C[0] - A[0])) / s;
      const b2 = ((B[0] - A[0]) * (Y - A[1]) - (B[1] - A[1]) * (X - A[0])) / s;
      if (b1 < 0 || b2 < 0 || b1 + b2 > 1) continue;
      const w = A[2] + b1 * (B[2] - A[2]) + b2 * (C[2] - A[2]);
      if (w > z[py * R + px]) z[py * R + px] = w;
    }
  }
  for (const t of triangles) {
    if (t.seen) continue;
    const [A, B, C] = [view(t.P, 0), view(t.P, 3), view(t.P, 6)];
    for (const [a, c, e] of [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]) {
      const [X, Y, W] = [0, 1, 2].map((i) => a * A[i] + c * B[i] + e * C[i]);
      if (W >= z[Math.floor(Y) * R + Math.floor(X)] - (t.part === 'black' ? 0.0006 : 0.003)) {
        t.seen = true;
        break;
      }
    }
  }
}
const seenOnes = triangles.filter((t) => t.seen);
console.log('triangles', triangles.length, 'in view', seenOnes.length);

// --- Reduce each part ---
await MeshoptSimplifier.ready;
const TARGET = { paint: 0.5, black: 0.4, glass: 0.8, tyre: 0.09, rim: 0.6, chrome: 0.6, headlight: 0.5, tailLight: 0.4, amber: 0.5, lid: 0.6 };
const chunks = [];
const parts = {};
let at = 0;
const note = (a) => {
  const o = at;
  chunks.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  at += a.byteLength;
  if (at % 2) {
    chunks.push(Buffer.alloc(1));
    at++;
  }
  return o;
};
let total = 0;
for (const part of Object.keys(TARGET)) {
  const map = new Map();
  const [pos, nor, idx] = [[], [], []];
  for (const t of seenOnes) if (t.part === part) for (let v = 0; v < 3; v++) {
    const P = t.P.slice(v * 3, v * 3 + 3).map((x) => Math.round(x * 10000));
    const Q = t.Q.slice(v * 3, v * 3 + 3).map((x) => Math.round(x * 40));
    const c = [...P, ...Q].join();
    if (!map.has(c)) {
      map.set(c, pos.length / 3);
      pos.push(...P.map((x) => x / 10000));
      nor.push(...t.Q.slice(v * 3, v * 3 + 3));
    }
    idx.push(map.get(c));
  }
  if (!idx.length) continue;
  const [fp, fn] = [new Float32Array(pos), new Float32Array(nor)];
  const [short, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), fp, 3, fn, 3, [0.4, 0.4, 0.4], null, Math.floor((idx.length * TARGET[part]) / 3) * 3, 0.0008, []);
  // Vertices used, in the order in which they appear
  const newItem = new Map();
  const I = new Uint16Array(short.length);
  short.forEach((v, i) => {
    if (!newItem.has(v)) newItem.set(v, newItem.size);
    I[i] = newItem.get(v);
  });
  if (newItem.size > 65535) throw new Error(`${part}: too many vertices`);
  const [VP, VN] = [new Int16Array(newItem.size * 3), new Int8Array(newItem.size * 3)];
  for (const [v, i] of newItem) for (let e = 0; e < 3; e++) {
    VP[i * 3 + e] = Math.round(fp[v * 3 + e] * 10000);
    VN[i * 3 + e] = Math.round(fn[v * 3 + e] * 127);
  }
  parts[part] = { vertices: newItem.size, indices: I.length, pos: note(VP), nor: note(VN), idx: note(I) };
  total += I.length / 3;
  console.log(part.padEnd(10), idx.length / 3, '->', I.length / 3, 'error', error.toFixed(4));
}
mkdirSync('library/models', { recursive: true });
const data = Buffer.concat(chunks).toString('base64');
writeFileSync('library/models/car.json', JSON.stringify({ credit: '2024 Tesla Model 3, by RBLXSupercars, uploaded by brandonleong28 to Sketchfab. CC BY 4.0. Modified: see docs/credits.md', unit: 0.0001, parts, data }));
console.log('total', total, 'KB', Math.round(data.length / 1024));
