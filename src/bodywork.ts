import * as THREE from 'three';
import type { Piece } from './fixtures';
import { drawing } from './paint';

/** Height, front, back (along the length) and half width of the bodywork, from bottom to top */
export type Level = [y: number, inFront: number, behind: number, width: number];
/** Colours of each part. The same names are used to draw how matte each one is. */
export type Tones = Record<'paint' | 'ceiling' | 'glass' | 'black' | 'joint' | 'pale' | 'headlight' | 'light' | 'red' | 'metal' | 'accent' | 'second', string>;
type Canvas = CanvasRenderingContext2D;
export type Drawing = (g: Canvas, t: Tones) => void;

export const TONES: Omit<Tones, 'paint' | 'ceiling'> = { glass: '#1b2226', black: '#17181a', joint: '#0b0c0d', pale: '#c9cfd2', headlight: '#5b666c', light: '#ffffff', red: '#b3141c', metal: '#a9977c', accent: '#e8492e', second: '#f6efe2' };
const grey = (n: number) => `rgb(0,${Math.round(n * 255)},0)`;
const MATTE: Tones = { paint: grey(0.28), ceiling: grey(0.22), glass: grey(0.06), black: grey(0.55), joint: grey(0.9), pale: grey(0.2), headlight: grey(0.15), light: grey(0.15), red: grey(0.12), metal: grey(0.4), accent: grey(0.28), second: grey(0.28) };

const done = new Map<string, THREE.Material>();
/** Material drawn in metres on a w x h rectangle, with the origin at the bottom left. What is not drawn is a hole. */
export function print(key: string, w: number, h: number, paints: Drawing, tones: Tones, px = 380) {
  const k = `${key}|${w.toFixed(3)}|${h.toFixed(3)}|${JSON.stringify(tones)}`;
  let m = done.get(k);
  if (!m) {
    const layer = (t: Tones) => drawing(Math.round(w * px), Math.round(h * px), (g) => {
      g.setTransform(px, 0, 0, -px, 0, h * px);
      paints(g, t);
    });
    const matte = layer(MATTE);
    matte.colorSpace = THREE.NoColorSpace;
    m = new THREE.MeshStandardMaterial({ map: layer(tones), roughnessMap: matte, alphaTest: 0.5, side: THREE.DoubleSide });
    done.set(k, m);
  }
  return m;
}

const power = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;
export const soft = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Joins the levels with a curve that never overshoots them */
function refine(levels: Level[], steps: number): Level[] {
  const n = levels.length;
  const pending = (k: number, i: number) => {
    if (i === 0 || i === n - 1) return 0.5 * (i ? levels[i][k] - levels[i - 1][k] : levels[1][k] - levels[0][k]);
    const [a, b] = [levels[i][k] - levels[i - 1][k], levels[i + 1][k] - levels[i][k]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const r: Level[] = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < steps + (i === n - 2 ? 1 : 0); j++) {
    const t = j / steps;
    const [t2, t3] = [t * t, t * t * t];
    r.push([0, 1, 2, 3].map((k) => (2 * t3 - 3 * t2 + 1) * levels[i][k] + (t3 - 2 * t2 + t) * pending(k, i) + (3 * t2 - 2 * t3) * levels[i + 1][k] + (t3 - t2) * pending(k, i + 1)) as Level);
  }
  return r;
}

export interface Form {
  levels: Level[];
  /** How rounded the corners are seen from above, by height: 0 is a box and 1 an oval */
  corner: (y: number) => number;
  /** Height at which the cabin starts */
  waist: number;
  /** Where the side drawing gives way to the front and back ones, in degrees: on the bodywork and on the cabin */
  cut: [number, number];
  /** How much the side bulges or sinks at each point */
  relief?: (z: number, y: number) => number;
}

/** One-piece bodywork: a continuous skin with the side, front and back drawings projected onto it. */
export class Bodywork {
  private levels: Level[];
  constructor(private p: Piece, private f: Form) {
    this.levels = refine(f.levels, 7);
  }
  private level(y: number): Level {
    const i = Math.max(1, this.levels.findIndex((q) => q[0] >= y));
    const [a, b] = [this.levels[i - 1], this.levels[i]];
    const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0] || 1)));
    return a.map((v, k) => v + (b[k] - v) * t) as Level;
  }
  /** Point of the skin: `v` goes from 0 (side) to 90 (front), and from 0 to -90 towards the back */
  private pointAt([y, d, t, a]: Level, v: number, side: number) {
    const r = (v * Math.PI) / 180;
    const e = this.f.corner(y);
    const z = (d + t) / 2 + ((d - t) / 2) * power(Math.sin(r), e);
    const c = power(Math.max(0, Math.cos(r)), e);
    return new THREE.Vector3(this.p.w / 2 + side * c * (a + (this.f.relief?.(z, y) ?? 0) * Math.min(1, c * 1.2)), y, z);
  }
  /** Builds the skin with its three drawings; the side one is used on both sides */
  dressUp(flank: THREE.Material, front: THREE.Material, backPanel: THREE.Material) {
    const { cut: [lowUnit, height], waist } = this.f;
    const { w, d } = this.p;
    const heights = this.levels;
    const h = heights[heights.length - 1][0];
    const N = 22;
    const leaf = (from: (c: number) => number, a: (c: number) => number, side: number, uv: (q: THREE.Vector3) => number, m: THREE.Material) => {
      const [pos, uvs, idx]: number[][] = [[], [], []];
      // One extra row along each edge, only so that the light does not mark the seam
      const M = N + 2;
      for (const n of heights) {
        const c = lowUnit + (height - lowUnit) * soft(waist - 0.06, waist + 0.03, n[0]);
        const [v0, v1] = [from(c), a(c)];
        for (let j = -1; j <= N + 1; j++) {
          let v = v0 + ((v1 - v0) * j) / N;
          let l = side;
          if (Math.abs(v) > 90) [v, l] = [Math.sign(v) * 180 - v, -side];
          const q = this.pointAt(n, v, l);
          pos.push(q.x, q.y, q.z);
          uvs.push(uv(q), q.y / h);
        }
      }
      const turn = (v: number) => (side > 0) === (v > 0);
      for (let i = 0; i < heights.length - 1; i++) for (let j = 0; j < M; j++) {
        const q = i * (M + 1) + j;
        const t = [q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2];
        idx.push(...(turn(a(lowUnit) - from(lowUnit)) ? t : t.reverse()));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.setIndex(idx.filter((_, k) => ![0, M - 1].includes(Math.floor(k / 6) % M)));
      this.p.add(g, m);
    };
    for (const l of [-1, 1]) leaf((c) => -c, (c) => c, l, (q) => q.z / d, flank);
    leaf((c) => c, (c) => 180 - c, 1, (q) => q.x / w, front);
    leaf((c) => -c, (c) => c - 180, 1, (q) => q.x / w, backPanel);
  }
  /** Height of the roof at a point seen from above */
  private ceiling(x: number, z: number) {
    const inside = ([y, d, t, a]: Level) => {
      const e = 2 / this.f.corner(y);
      return Math.abs((x - this.p.w / 2) / a) ** e + Math.abs((2 * z - d - t) / (d - t)) ** e;
    };
    const n = this.levels;
    for (let i = n.length - 2; i >= 0; i--) {
      const [k, k1] = [inside(n[i]), inside(n[i + 1])];
      if (k <= 1) return n[i][0] + (n[i + 1][0] - n[i][0]) * (k1 > 1 ? (1 - k) / (k1 - k) : 1);
    }
    return n[0][0];
  }
  /** Canvas or another panel laid over the roof, within those measurements */
  canvasCloth(m: THREE.Material, x0: number, x1: number, z0: number, z1: number, thick: number) {
    const g = new THREE.BoxGeometry(x1 - x0, thick, z1 - z0, 16, 1, 16).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const q = g.getAttribute('position');
    for (let i = 0; i < q.count; i++) q.setY(i, this.ceiling(q.getX(i), q.getZ(i)) + q.getY(i) + thick * 0.3);
    g.computeVertexNormals();
    return this.p.add(g, m);
  }
  /** Part that follows the skin (a headlight, an air intake) and stands out by `lift`. Gives its size to whoever draws it. */
  patch(side: number, [v0, v1]: [number, number], [y0, y1]: [number, number], lift: number, m: (w: number, h: number) => THREE.Material) {
    const N = 18;
    const meshData = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => this.pointAt(this.level(y0 + ((y1 - y0) * i) / N), v0 + ((v1 - v0) * j) / N, side)));
    const long = (l: THREE.Vector3[]) => l.slice(1).reduce((s, q, i) => s + q.distanceTo(l[i]), 0);
    const [w, h] = [long(meshData[N / 2]), long(meshData.map((f) => f[N / 2]))];
    const [pos, uvs, idx]: number[][] = [[], [], []];
    for (let i = 0; i <= N; i++) {
      const total = long(meshData[i]) || 1;
      let goes = 0;
      for (let j = 0; j <= N; j++) {
        if (j) goes += meshData[i][j].distanceTo(meshData[i][j - 1]);
        const q = meshData[i][j];
        const du = meshData[i][Math.min(N, j + 1)].clone().sub(meshData[i][Math.max(0, j - 1)]);
        const dv = meshData[Math.min(N, i + 1)][j].clone().sub(meshData[Math.max(0, i - 1)][j]);
        const n = du.cross(dv).normalize();
        if (n.x * side + n.z * Math.sign(v0) < 0) n.negate();
        // Bulged: it stands out in the middle and fades at the edge
        const s = Math.sqrt(Math.max(0, 1 - Math.max(Math.abs((2 * i) / N - 1), Math.abs((2 * j) / N - 1)) ** 4));
        q.addScaledVector(n, 0.003 + lift * s);
        pos.push(q.x, q.y, q.z);
        uvs.push(goes / total, i / N);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const q = i * (N + 1) + j;
      const t = [q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1];
      idx.push(...(side * v0 > 0 ? t.reverse() : t));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return this.p.add(g, m(w, h));
  }
}

/** Point of an outline and, if the common radius does not suit it, its own */
type Corner = [x: number, y: number, r?: number];
/** Fills an outline of points with rounded corners */
export function stain(g: Canvas, tone: string, pts: Corner[], r = 0) {
  g.fillStyle = tone;
  g.beginPath();
  trace(g, pts, r);
  g.fill();
}
function trace(g: Canvas, pts: Corner[], r = 0) {
  const n = pts.length;
  const [a, b] = [pts[n - 1], pts[0]];
  g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  for (let i = 0; i < n; i++) g.arcTo(pts[i][0], pts[i][1], pts[(i + 1) % n][0], pts[(i + 1) % n][1], pts[i][2] ?? r);
  g.closePath();
}
/** Line that passes near those points without corners, or a closed outline */
export function stripe(g: Canvas, tone: string, width: number, pts: Corner[], closed = false, r = 0) {
  g.strokeStyle = tone;
  g.lineWidth = width;
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  if (closed) trace(g, pts, r);
  else {
    const middle = (i: number) => [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2] as const;
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], ...(i < pts.length - 2 ? middle(i) : ([pts[i + 1][0], pts[i + 1][1]] as const)));
    if (pts.length === 2) g.lineTo(pts[1][0], pts[1][1]);
  }
  g.stroke();
}
/** Leaves a round hole: a wheel arch */
export function opening(g: Canvas, x: number, y: number, r: number) {
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';
}

/** Leaves a hole with that shape */
export function clearOut(g: Canvas, pts: Corner[]) {
  g.globalCompositeOperation = 'destination-out';
  stain(g, '#000', pts);
  g.globalCompositeOperation = 'source-over';
}

/** Full wheel, with the face of the rim drawn on a disc of radius `r` */
export function wheel(p: Piece, x: number, z: number, side: number, r: number, width: number, face: THREE.Material, rubber: THREE.Material) {
  // Tyre profile: flat tread and rounded shoulders
  const profile = [[r * 0.6, -width / 2 + 0.012], [r * 0.7, -width / 2], [r * 0.9, -width / 2 + 0.004], [r * 0.985, -width / 2 + 0.03], [r, -width / 4], [r, width / 4], [r * 0.985, width / 2 - 0.03], [r * 0.9, width / 2 - 0.004], [r * 0.7, width / 2], [r * 0.6, width / 2 - 0.012]].map(([a, b]) => new THREE.Vector2(a, b));
  p.add(new THREE.LatheGeometry(profile, 48), rubber, x, r, z).rotation.z = -Math.PI / 2;
  const disc = p.add(new THREE.CircleGeometry(r * 0.75, 48), face, x + side * (width / 2 - 0.006), r, z);
  disc.rotation.y = (side * Math.PI) / 2;
  const inside = p.add(new THREE.CircleGeometry(r * 0.72, 32), rubber, x - side * (width / 2 - 0.02), r, z);
  inside.rotation.y = (-side * Math.PI) / 2;
}

/** Dark inside of a wheel arch, so that the other side is not seen through the hole */
export function step(p: Piece, z: number, side: number, r: number, depth: number, m: THREE.Material, insert = 0.05) {
  const x = p.w / 2 + side * (p.w / 2 - insert - depth / 2);
  const tunnel = p.add(new THREE.CylinderGeometry(r, r, depth, 40, 1, true, 0, Math.PI), m, x, 0, z);
  tunnel.rotation.z = Math.PI / 2;
  const lid = p.add(new THREE.CircleGeometry(r, 40, 0, Math.PI), m, x - (side * depth) / 2, 0, z);
  lid.rotation.y = Math.PI / 2;
  for (const o of [tunnel, lid]) o.position.y = r - 0.045;
}
