import * as THREE from 'three';
import { t } from './i18n';
import type { Home, Point, RailingDesign, RailingLook, Zone } from './types';
import { openRooms } from './voids';

export const RAILING_DESIGNS: { id: RailingDesign; name: () => string }[] = [
  { id: 'bars', name: () => t('Upright bars') },
  { id: 'rails', name: () => t('Horizontal bars') },
  { id: 'cables', name: () => t('Steel cables') },
  { id: 'crossed', name: () => t('Crossed bars') },
  { id: 'glass', name: () => t('Glass between posts') },
  { id: 'frameless', name: () => t('All glass') },
  { id: 'panel', name: () => t('Solid panels') },
  { id: 'balusters', name: () => t('Turned balusters') },
  { id: 'parapet', name: () => t('Low wall') },
];
/** What there is where the home says nothing: solid panels around a terrace, and upright bars on the stairs */
export const usualRailing = (onStairs: boolean): RailingDesign => (onStairs ? 'bars' : 'panel');
export const railingDesign = (x: RailingLook | undefined, onStairs: boolean): RailingDesign => RAILING_DESIGNS.find((d) => d.id === x?.design)?.id ?? usualRailing(onStairs);
/** Its colour if nobody chooses one: that of the metal, or the white of wood and plaster */
export const railingColor = (x: RailingLook | undefined, onStairs: boolean): string =>
  x?.color ?? (['balusters', 'parapet'].includes(railingDesign(x, onStairs)) ? '#eeebe4' : onStairs ? '#7d8084' : '#a9abad');

/** What a saved design says of a railing, without what makes no sense */
export function cleanRailing(x: unknown): RailingLook | undefined {
  const { design, color } = (x ?? {}) as RailingLook;
  const r: RailingLook = { ...(RAILING_DESIGNS.some((d) => d.id === design) && { design }), ...(typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) && { color }) };
  return Object.keys(r).length ? r : undefined;
}

const apart = ([x, z]: Point, [a, b]: [Point, Point]) => {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z);
};
/** The terrace a stretch of railing goes along: the one whose outline is nearest */
export function terraceOf(v: Pick<Home, 'terraces'>, [a, b]: [Point, Point]): Zone | undefined {
  const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const far = (z: Zone) => Math.min(...z.polygon.map((p, i) => apart(mid, [p, z.polygon[(i + 1) % z.polygon.length]])));
  return [...v.terraces].sort((p, q) => far(p) - far(q))[0];
}
/** What has a railing whose type can be chosen: terraces, and stairs with the hole they come out of */
export function withRailing(v: Home): { id: string; room: string; stairs: boolean; look?: RailingLook }[] {
  const around = new Set(v.railings.flatMap((l) => l.slice(1).map((b, i) => terraceOf(v, [l[i], b])?.id)));
  return [
    ...v.terraces.filter((z) => around.has(z.id)).map((z) => ({ id: z.id, room: z.id, stairs: false, look: z.railing })),
    ...openRooms(v).map((z) => ({ id: z.id, room: z.id, stairs: true, look: z.railing })),
    ...v.fixtures.filter((q) => q.type === 'stairs' || q.type === 'stairwell').map((q) => ({ id: q.id, room: q.room, stairs: true, look: q.railing as RailingLook | undefined })),
  ];
}

/** A stretch of railing, with the height of what it stands on at each end */
export interface Run { a: Point; b: Point; ya: number; yb: number }

/** Joins the stretches that go on in a straight line and at the same slope, so that their posts are evenly spaced */
export function joined(runs: Run[]): Run[] {
  const same = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02;
  const slope = ({ a, b, ya, yb }: Run) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (yb - ya) / l];
  };
  const list = runs.filter(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.01).map((r) => ({ ...r }));
  for (let i = 0; i < list.length; i++)
    for (let j = 0; j < list.length; j++) {
      const [p, q] = [list[i], list[j]];
      if (i === j || !same(p.b, q.a) || Math.abs(p.yb - q.ya) > 0.03) continue;
      const [s, u] = [slope(p), slope(q)];
      if (s[0] * u[0] + s[1] * u[1] < 0.999 || Math.abs(s[2] - u[2]) > 0.08) continue;
      Object.assign(p, { b: q.b, yb: q.yb });
      list.splice(j, 1);
      if (j < i) i--;
      j = -1;
    }
  return list;
}

/** Outline of a turned baluster, from the foot up: how far up, from 0 to 1, and how thick */
const TURNED: Point[] = [[0, 0.024], [0.1, 0.024], [0.12, 0.014], [0.16, 0.02], [0.3, 0.027], [0.5, 0.015], [0.72, 0.012], [0.8, 0.019], [0.84, 0.014], [0.88, 0.024], [1, 0.024]];

export interface RailingMaterials { main: THREE.Material; rail: THREE.Material; panel: THREE.Material; glass: THREE.Material; steel: THREE.Material }
/**
 * Draws a railing of a height over its stretches. `foot`: how far below them its posts and what is solid go down.
 * On a slope everything leans with it but the posts, which stay upright.
 */
export function drawRailing(design: RailingDesign, runs: Run[], height: number, m: RailingMaterials, add: (g: THREE.BufferGeometry, m: THREE.Material) => void, { foot = 0, stairs = false } = {}) {
  const placed: [Point, number][] = [];
  const near = (p: Point, y: number, q: Point, yq: number, reach: number) => Math.hypot(p[0] - q[0], p[1] - q[1], y - yq) < reach;
  /** Whether a stretch needs a post at one of its ends. Where it goes on into another one, as round a spiral, only from time to time. */
  const ends = (r: Run, p: Point, y: number) => {
    const way = (q: Run) => {
      const l = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) || 1;
      return [(q.b[0] - q.a[0]) / l, (q.b[1] - q.a[1]) / l];
    };
    const [x, z] = way(r);
    const next = runs.filter((q) => q !== r && (near(p, y, q.a, q.ya, 0.08) || near(p, y, q.b, q.yb, 0.08)));
    const goesOn = next.length > 0 && next.every((q) => Math.abs(way(q)[0] * x + way(q)[1] * z) > 0.7);
    if (goesOn && placed.some(([q, yq]) => near(p, y, q, yq, 0.7))) return false;
    placed.push([p, y]);
    return true;
  };
  for (const run of runs) {
    const { a, b, ya, yb } = run;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 0.01) continue;
    const slope = (yb - ya) / long;
    // From measurements along the stretch, over its slope and across it, to its place in the house
    const place = new THREE.Matrix4().makeBasis(new THREE.Vector3((b[0] - a[0]) / long, slope, (b[1] - a[1]) / long), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-(b[1] - a[1]) / long, 0, (b[0] - a[0]) / long)).setPosition(a[0], ya, a[1]);
    const put = (g: THREE.BufferGeometry, mat: THREE.Material) => {
      g.applyMatrix4(place);
      g.computeVertexNormals();
      add(g, mat);
    };
    const block = (mat: THREE.Material, u0: number, u1: number, y0: number, y1: number, thick: number) => put(new THREE.BoxGeometry(u1 - u0, y1 - y0, thick).translate((u0 + u1) / 2, (y0 + y1) / 2, 0), mat);
    const post = (u: number, y0: number, y1: number, g: number, mat = m.main) => block(mat, u - g / 2, u + g / 2, y0, y1, g);
    const each = (gap: number, f: (u: number, i: number, n: number) => void) => {
      const n = Math.max(1, Math.round(long / gap));
      for (let i = 0; i <= n; i++) f((long * i) / n, i, n);
    };
    const bays = (gap: number, f: (u0: number, u1: number) => void) => each(gap, (u, i, n) => i < n && f(u, u + long / n));
    const [first, last] = [ends(run, a, ya), ends(run, b, yb)];
    const holds = (i: number, n: number) => (i === 0 ? first : i === n ? last : true);
    const posts = (g = 0.035, gap = stairs ? 1 : 1.25) => each(gap, (u, i, n) => holds(i, n) && post(u, foot, height - 0.02, g));
    const handrail = (g = stairs ? 0.04 : 0.05) => block(m.rail, -g / 2, long + g / 2, height - g, height, g);
    switch (design) {
      case 'bars':
        if (!stairs) {
          posts();
          block(m.main, 0, long, 0.07, 0.09, 0.025);
        }
        each(stairs ? 0.13 : 0.11, (u) => post(u, stairs ? foot : 0.08, height - 0.02, 0.014));
        handrail();
        break;
      case 'rails':
        posts();
        for (let k = 0; k < 6; k++) block(m.main, 0, long, 0.1 + (k * (height - 0.18)) / 6, 0.114 + (k * (height - 0.18)) / 6, 0.014);
        handrail();
        break;
      case 'cables':
        posts();
        for (let k = 0; k < 9; k++) block(m.steel, 0, long, 0.08 + (k * (height - 0.14)) / 9, 0.085 + (k * (height - 0.14)) / 9, 0.005);
        handrail();
        break;
      case 'crossed': {
        posts();
        const [low, high] = [0.09, height - 0.12];
        for (const y of [low, high]) block(m.main, 0, long, y, y + 0.02, 0.02);
        bays(stairs ? 0.5 : 0.625, (u0, u1) => {
          for (const [p, q] of [[low + 0.02, high], [high, low + 0.02]]) {
            const l = Math.hypot(u1 - u0, q - p);
            put(new THREE.BoxGeometry(l, 0.014, 0.014).rotateZ(Math.atan2(q - p, u1 - u0)).translate((u0 + u1) / 2, (p + q) / 2, 0), m.main);
          }
        });
        handrail();
        break;
      }
      case 'glass':
        posts();
        bays(stairs ? 1 : 1.25, (u0, u1) => block(m.glass, u0 + Math.min(0.03, long / 20), u1 - Math.min(0.03, long / 20), 0.07, height - 0.1, 0.01));
        handrail();
        break;
      case 'frameless':
        bays(1.25, (u0, u1) => block(m.glass, u0 + 0.004, u1 - 0.004, foot + 0.02, height, 0.017));
        block(m.main, 0, long, foot, foot + 0.12, 0.045);
        break;
      case 'panel':
        if (stairs) {
          posts();
          block(m.panel, 0, long, 0.05, height - 0.1, 0.012);
          handrail();
          break;
        }
        block(m.panel, 0, long, 0.06, 0.88, 0.012);
        block(m.rail, -0.025, long + 0.025, height - 0.05, height, 0.05);
        block(m.main, 0, long, height - 0.16, height - 0.135, 0.025);
        posts(0.04);
        break;
      case 'balusters': {
        const [low, high] = [stairs ? foot : 0.1, height - 0.05];
        if (!stairs) block(m.main, 0, long, 0.05, 0.1, 0.07);
        const g = stairs ? 1 : 1.7;
        each(0.14, (u, i, n) => {
          if ((i === 0 || i === n) && holds(i, n)) return post(u, foot, height - 0.02, 0.07);
          put(new THREE.LatheGeometry(TURNED.map(([k, r]) => new THREE.Vector2(r * g, low + k * (high - low))), 12).translate(u, 0, 0), m.main);
        });
        block(m.rail, -0.035, long + 0.035, height - 0.05, height, 0.075);
        break;
      }
      case 'parapet':
        block(m.main, -0.05, long + 0.05, foot, height - 0.03, 0.1);
        block(m.rail, -0.065, long + 0.065, height - 0.03, height, 0.13);
        break;
    }
  }
}
