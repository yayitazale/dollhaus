import * as THREE from 'three';
import { lightUp } from './shading';

/**
 * Who walks in third person. It is not a downloaded model: the body is defined with volumes blended
 * together, turned into a mesh at start-up and moved with bones.
 * It is 1.74 m tall with the hair, faces −z and has its feet at y = 0.
 */
type V = [number, number, number];
type Field = (x: number, y: number, z: number) => number;

const COLOR = { skin: '#c99474', hair: '#33231b', jersey: '#94492f', trousers: '#2c3b4d', shoe: '#e9e6df', sole: '#b9b2a6', eye: '#1d1512', lip: '#a8695a' };

// --- Volumes ---
/** Capsule from a to b whose radius goes from ra to rb */
const capsule = (a: V, b: V, ra: number, rb: number): Field => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2));
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - ra - (rb - ra) * t;
  };
};
const oval = (c: V, r: V): Field => (x, y, z) => {
  const [u, v, w] = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]];
  const k = Math.hypot(u, v, w);
  return k < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / Math.hypot(u / r[0], v / r[1], w / r[2]);
};
/** Joins volumes with a smooth transition of size k */
const joinUp = (k: number, ...c: Field[]): Field => (x, y, z) => {
  let d = c[0](x, y, z);
  for (let i = 1; i < c.length; i++) {
    const e = c[i](x, y, z);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
};
const subtract = (k: number, a: Field, b: Field): Field => {
  const u = joinUp(k, (x, y, z) => -a(x, y, z), b);
  return (x, y, z) => -u(x, y, z);
};
/** The same volume on both sides of the body */
const double = (c: Field): Field => (x, y, z) => c(Math.abs(x), y, z);
/** Everything below a height */
const lowUnit = (y0: number): Field => (_x, y) => y - y0;

/** Mesh of the surface of a volume within a box, with one vertex per cell */
function meshFrom(f: Field, min: V, max: V, step: number) {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / step) + 1);
  const [X, Y] = [n[0], n[0] * n[1]];
  const value = new Float32Array(Y * n[2]);
  for (let k = 0, i = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let h = 0; h < n[0]; h++) value[i++] = f(min[0] + h * step, min[1] + j * step, min[2] + k * step);
  const vertex = new Int32Array(value.length).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const jumps = [1, X, Y];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let h = 0; h < n[0] - 1; h++) {
    const i = h + j * X + k * Y;
    const s = [0, 0, 0];
    let cuts = 0;
    for (let e = 0; e < 3; e++) for (let q = 0; q < 4; q++) {
      const [o1, o2] = [(e + 1) % 3, (e + 2) % 3];
      const corner = [0, 0, 0];
      corner[o1] = q & 1;
      corner[o2] = q >> 1;
      const a = i + corner[0] + corner[1] * X + corner[2] * Y;
      const [goes, vb] = [value[a], value[a + jumps[e]]];
      if (goes < 0 === vb < 0) continue;
      corner[e] = goes / (goes - vb);
      for (let c = 0; c < 3; c++) s[c] += corner[c];
      cuts++;
    }
    if (!cuts) continue;
    vertex[i] = pos.length / 3;
    const p = [min[0] + (h + s[0] / cuts) * step, min[1] + (j + s[1] / cuts) * step, min[2] + (k + s[2] / cuts) * step];
    const g = [0, 0, 0];
    const E = 0.004;
    for (let c = 0; c < 3; c++) {
      const [a, b] = [[...p], [...p]];
      a[c] += E;
      b[c] -= E;
      g[c] = f(a[0], a[1], a[2]) - f(b[0], b[1], b[2]);
    }
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    const d = Math.max(-step, Math.min(step, f(p[0], p[1], p[2])));
    for (let c = 0; c < 3; c++) {
      nor.push(g[c] / l);
      pos.push(p[c] - (g[c] / l) * d);
    }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let h = 1; h < n[0] - 1; h++) {
    const i = h + j * X + k * Y;
    for (let e = 0; e < 3; e++) {
      const inside = value[i] < 0;
      if (inside === value[i + jumps[e]] < 0) continue;
      const [u, v] = [jumps[(e + 1) % 3], jumps[(e + 2) % 3]];
      const [a, b, c, d] = [vertex[i - u - v], vertex[i - v], vertex[i], vertex[i - u]];
      if (inside) idx.push(a, b, c, a, c, d);
      else idx.push(a, c, b, a, d, c);
    }
  }
  return { pos, nor, idx };
}

// --- Bones, in the modelling pose: arms 24° away from the body ---
const OPENS = 0.42;
const onArm = (l: number): V => [0.158 + Math.sin(OPENS) * l, 1.395 - Math.cos(OPENS) * l, 0];
const SHOULDER = onArm(0);
const ELBOW = onArm(0.275);
const WRIST = onArm(0.515);
const GROIN: V = [0.088, 0.9, 0];
const KNEE: V = [0.095, 0.49, -0.006];
const ANKLE: V = [0.1, 0.09, 0.014];
const HEEL: V = [0.1, 0, 0.055];
const TIP: V = [0.108, 0, -0.17];

type Bone = 'hip' | 'torso' | 'head' | 'arm' | 'forearm' | 'thigh' | 'shin' | 'foot';
/** Where each bone turns, what it hangs from, and the axis and thickness with which it drags the mesh */
const BONES: Record<Bone, { parentPiece?: Bone; at: V; axis: [V, V, number]; pair?: boolean }> = {
  hip: { at: [0, 0.95, 0], axis: [[0, 0.93, 0], [0, 1.0, 0], 0.13] },
  torso: { parentPiece: 'hip', at: [0, 1.06, 0], axis: [[0, 1.12, 0], [0, 1.36, 0], 0.14] },
  head: { parentPiece: 'torso', at: [0, 1.48, 0.005], axis: [[0, 1.52, 0], [0, 1.64, 0], 0.09] },
  arm: { parentPiece: 'torso', at: SHOULDER, axis: [onArm(0.03), ELBOW, 0.05], pair: true },
  forearm: { parentPiece: 'arm', at: ELBOW, axis: [ELBOW, WRIST, 0.045], pair: true },
  thigh: { parentPiece: 'hip', at: GROIN, axis: [[0.088, 0.82, 0], KNEE, 0.075], pair: true },
  shin: { parentPiece: 'thigh', at: KNEE, axis: [KNEE, ANKLE, 0.055], pair: true },
  foot: { parentPiece: 'shin', at: ANKLE, axis: [ANKLE, TIP, 0.04], pair: true },
};
/** Name and side of each bone, in skeleton order */
const LIST = (Object.keys(BONES) as Bone[]).flatMap((h) => (BONES[h].pair ? ([1, -1] as const) : ([0] as const)).map((side) => ({ h, side })));
const whichOne = (h: Bone, side: number) => LIST.findIndex((q) => q.h === h && (q.side === 0 || q.side === side));

/** Clothes and parts: their volume, their colour and the bones that move them */
function parts(): { f: Field; min: V; max: V; step: number; color: (y: number) => string; bones: Bone[] }[] {
  const pleats = (f: Field, k: number): Field => (x, y, z) => f(x, y, z) + k * Math.sin(y * 62 + x * 21 + 2 * Math.sin(z * 24 + y * 9)) * Math.sin(x * 25 - z * 17 + 1.1);
  const jersey = pleats(subtract(0.02, subtract(0.02, joinUp(0.03,
    joinUp(0.07,
      oval([0, 1.285, 0.004], [0.156, 0.18, 0.1]),
      oval([0, 1.06, 0], [0.147, 0.2, 0.108]),
      double(capsule([0.04, 1.42, 0.008], [0.135, 1.392, 0.002], 0.045, 0.046)),
    ),
    double(capsule(SHOULDER, ELBOW, 0.05, 0.043)),
    double(capsule(ELBOW, onArm(0.505), 0.043, 0.035)),
  ), lowUnit(0.915)), capsule([0, 1.46, -0.004], [0, 1.7, -0.02], 0.054, 0.1)), 0.0022);
  const trousers = pleats(subtract(0.01, joinUp(0.045,
    oval([0, 0.945, 0.004], [0.142, 0.115, 0.103]),
    double(oval([0.066, 0.9, 0.036], [0.08, 0.095, 0.08])),
    double(capsule(GROIN, KNEE, 0.082, 0.058)),
    double(capsule(KNEE, [0.1, 0.1, 0.014], 0.058, 0.049)),
  ), lowUnit(0.07)), 0.0018);
  const shoe = subtract(0.012, joinUp(0.03,
    double(capsule([0.1, 0.042, 0.03], [0.107, 0.03, -0.125], 0.044, 0.042)),
    double(capsule([0.1, 0.05, 0.016], [0.1, 0.1, 0.014], 0.036, 0.03)),
  ), lowUnit(0));
  const hand = double(joinUp(0.018,
    capsule(onArm(0.48), onArm(0.53), 0.026, 0.024),
    capsule(onArm(0.55), onArm(0.59), 0.028, 0.026),
    ...[-0.024, -0.008, 0.008, 0.023].map((z, i) => capsule([onArm(0.6)[0], onArm(0.6)[1], z], [onArm(0.665 - Math.abs(i - 1.3) * 0.007)[0] - 0.012, onArm(0.665 - Math.abs(i - 1.3) * 0.007)[1], z * 1.05 - 0.004], 0.0095, 0.008)),
    capsule([onArm(0.55)[0], onArm(0.55)[1], -0.02], [onArm(0.605)[0] - 0.01, onArm(0.605)[1], -0.047], 0.012, 0.0095),
  ));
  const head = joinUp(0.02,
    joinUp(0.05, oval([0, 1.622, 0.004], [0.074, 0.098, 0.092]), oval([0, 1.553, -0.03], [0.05, 0.05, 0.056])),
    capsule([0, 1.42, 0.014], [0, 1.55, 0.008], 0.053, 0.048),
    double(oval([0.077, 1.607, 0.01], [0.011, 0.031, 0.019])),
    capsule([0, 1.622, -0.086], [0, 1.588, -0.099], 0.007, 0.0125),
  );
  const tufts: Field = (x, y, z) => 0.0022 * Math.sin(Math.atan2(x, z + 0.02) * 26 + y * 34);
  const helmet = joinUp(0.03, oval([0, 1.64, 0.014], [0.09, 0.1, 0.104]), oval([0, 1.572, 0.048], [0.066, 0.062, 0.056]));
  const hair = subtract(0.022, (x, y, z) => helmet(x, y, z) + tufts(x, y, z), joinUp(0.03,
    oval([0, 1.585, -0.082], [0.07, 0.092, 0.075]),
    double(oval([0.09, 1.585, -0.004], [0.03, 0.042, 0.036])),
  ));
  return [
    { f: jersey, min: [-0.5, 0.88, -0.17], max: [0.5, 1.53, 0.17], step: 0.0125, color: () => COLOR.jersey, bones: ['hip', 'torso', 'arm', 'forearm'] },
    { f: trousers, min: [-0.24, 0.03, -0.16], max: [0.24, 1.1, 0.17], step: 0.0125, color: () => COLOR.trousers, bones: ['hip', 'thigh', 'shin'] },
    { f: shoe, min: [-0.18, -0.03, -0.2], max: [0.18, 0.17, 0.11], step: 0.01, color: (y) => (y < 0.02 ? COLOR.sole : COLOR.shoe), bones: ['foot'] },
    { f: hand, min: [-0.6, 0.76, -0.09], max: [0.6, 1.02, 0.07], step: 0.0075, color: () => COLOR.skin, bones: ['forearm'] },
    { f: head, min: [-0.12, 1.34, -0.14], max: [0.12, 1.75, 0.13], step: 0.009, color: () => COLOR.skin, bones: ['head', 'torso'] },
    { f: hair, min: [-0.12, 1.47, -0.13], max: [0.12, 1.77, 0.15], step: 0.008, color: () => COLOR.hair, bones: ['head'] },
    { f: joinUp(0.001, double(oval([0.028, 1.612, -0.0825], [0.0105, 0.0065, 0.006])), double(capsule([0.017, 1.6375, -0.085], [0.041, 1.635, -0.077], 0.0035, 0.0025))), min: [-0.06, 1.59, -0.1], max: [0.06, 1.65, -0.06], step: 0.003, color: () => COLOR.eye, bones: ['head'] },
    { f: oval([0, 1.556, -0.084], [0.02, 0.0045, 0.006]), min: [-0.03, 1.54, -0.1], max: [0.03, 1.57, -0.07], step: 0.003, color: () => COLOR.lip, bones: ['head'] },
  ];
}

/** Mesh of the whole body, with the colour and bones of each vertex */
export function body(): THREE.BufferGeometry {
  const [pos, nor, col, what, howMuch, idx]: number[][] = [[], [], [], [], [], []];
  const c = new THREE.Color();
  for (const p of parts()) {
    const m = meshFrom(p.f, p.min, p.max, p.step);
    const base = pos.length / 3;
    for (const i of m.idx) idx.push(base + i);
    for (let i = 0; i < m.pos.length; i += 3) {
      const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
      pos.push(x, y, z);
      nor.push(m.nor[i], m.nor[i + 1], m.nor[i + 2]);
      c.set(p.color(y));
      col.push(c.r, c.g, c.b);
      // Each vertex follows the nearest bones on its side
      const d = p.bones.map((h) => {
        const [a, b, r] = BONES[h].axis;
        return { i: whichOne(h, x < 0 ? -1 : 1), d: capsule(a, b, r, r)(BONES[h].pair ? Math.abs(x) : x, y, z) };
      }).sort((a, b) => a.d - b.d).slice(0, 4);
      const w = d.map((q) => Math.exp((d[0].d - q.d) / 0.018));
      const total = w.reduce((a, b) => a + b);
      for (let k = 0; k < 4; k++) {
        what.push(d[k]?.i ?? 0);
        howMuch.push((w[k] ?? 0) / total);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(what, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(howMuch, 4));
  g.setIndex(idx);
  return g;
}

/** Shadow patch under the feet */
function shadow() {
  const N = 64;
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const r = Math.hypot(((i % N) + 0.5) / N - 0.5, (Math.floor(i / N) + 0.5) / N - 0.5) * 2;
    data[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 1.6;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.position.y = 0.022;
  return m;
}

/** Metres covered in a cycle of two steps */
const STRIDE = 1.22;
const WALK = 1.3;

export class Person {
  readonly group = new THREE.Group();
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, transparent: true });
  private stain = shadow();
  private bones = LIST.map(() => new THREE.Bone());
  private phase = 0;
  /** 0 at rest, 1 walking */
  private vividness = 0;
  private vigour = 1;
  private meshData: THREE.SkinnedMesh;

  constructor() {
    LIST.forEach(({ h, side }, i) => {
      const { parentPiece, at } = BONES[h];
      const mirror = (p: V, s: number): V => [p[0] * (s || 1), p[1], p[2]];
      const a = mirror(at, side);
      const p = parentPiece ? mirror(BONES[parentPiece].at, BONES[parentPiece].pair ? side : 0) : ([0, 0, 0] as V);
      this.bones[i].position.set(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
      if (parentPiece) this.bones[whichOne(parentPiece, side)].add(this.bones[i]);
    });
    this.meshData = new THREE.SkinnedMesh(body(), this.material);
    this.meshData.add(this.bones[0]);
    this.meshData.bind(new THREE.Skeleton(this.bones));
    this.meshData.frustumCulled = false;
    this.meshData.receiveShadow = true;
    lightUp(this.material);
    this.group.add(this.meshData, this.stain);
    this.pose();
  }

  /** From 0 (not seen) to 1; it fades when the camera gets too close */
  opacity(k: number) {
    this.group.visible = k > 0.02;
    this.material.opacity = k;
    (this.stain.material as THREE.Material).opacity = 0.42 * k;
  }

  /** Stops at once, when appearing somewhere else */
  setDown() {
    this.phase = this.vividness = 0;
    this.pose();
  }

  /** Moves the legs by the distance covered. Returns true while there is something to move. */
  walk(advance: number, dt: number): boolean {
    const walks = advance > dt * 0.15;
    if (!walks && !this.vividness) return false;
    if (walks) this.vigour += (THREE.MathUtils.clamp(Math.sqrt(advance / dt / WALK), 0.6, 1.4) - this.vigour) * Math.min(1, dt * 8);
    this.vividness += (Number(walks) - this.vividness) * Math.min(1, dt * 9);
    if (!walks && this.vividness < 0.01) this.phase = this.vividness = 0;
    this.phase = (this.phase + (advance / (STRIDE * this.vigour)) * Math.PI * 2) % (Math.PI * 2);
    this.pose();
    return true;
  }

  private pose() {
    const k = this.vividness;
    const ample = 0.36 * this.vigour * k;
    const bone = (h: Bone, side = 0) => this.bones[whichOne(h, side)];
    let sole = Infinity;
    for (const side of [1, -1]) {
      const f = this.phase + (side === 1 ? 0 : Math.PI);
      const s = Math.sin(f);
      const thigh = ample * s + 0.06 * k;
      const knee = -(0.04 + 0.08 * k + 0.95 * k * this.vigour * Math.max(0, Math.cos(f + 0.45)) ** 2);
      // The foot is flat while it bears weight, lifts from the heel and lands on the heel
      const floor = k * (s > 0 ? 0.24 * s ** 4 : -0.5 * (-s) ** 3);
      bone('thigh', side).rotation.x = thigh;
      bone('thigh', side).rotation.z = 0.015 * side;
      bone('shin', side).rotation.x = knee;
      bone('foot', side).rotation.x = floor - thigh - knee;
      bone('arm', side).rotation.set(-0.8 * ample * s + 0.03, 0, -side * (OPENS - 0.12));
      bone('forearm', side).rotation.set(0.2 + k * (0.12 - 0.18 * s), 0, 0);
      // Height of the sole, so that the lowest foot always touches the floor
      const [a, b] = [GROIN[1] - KNEE[1], KNEE[1] - ANKLE[1]];
      const ankle = GROIN[1] - a * Math.cos(thigh) - b * Math.cos(thigh + knee);
      for (const q of [HEEL, TIP]) sole = Math.min(sole, ankle + (q[1] - ANKLE[1]) * Math.cos(floor) - (q[2] - ANKLE[2]) * Math.sin(floor));
    }
    const s = Math.sin(this.phase);
    bone('hip').position.y = BONES.hip.at[1] - sole;
    bone('hip').rotation.y = 0.07 * k * s;
    bone('torso').rotation.set(-0.035 * k * this.vigour, -0.15 * k * s, 0);
    bone('head').rotation.set(0.02 * k, 0.08 * k * s, 0);
  }

  release() {
    this.meshData.geometry.dispose();
    this.meshData.skeleton.dispose();
    this.material.dispose();
  }
}
