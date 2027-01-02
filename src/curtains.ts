import { levelOf, seenFrom } from './levels';
import * as THREE from 'three';
import { problems } from './fitting';
import { M, type Piece } from './fixtures';
import { axisOf, inside } from './geometry';
import { cache } from './paint';
import type { Constructor } from './furniture';
import type { Furniture, Home, Point } from './types';
import { isGlazed } from './windows';

const mm = (n: number) => Math.round(n * 1000) / 1000;
/** From the wall to the middle of the rod */
const ROD = 0.105;
/** What a long curtain leaves free above the floor */
const FLOOR = 0.02;

/** Curtains and blinds: they are hung on a window and made to measure for it */
export const onGlass = (m: Pick<Furniture, 'type'>) => m.type === 'curtain' || m.type === 'blind';

/** Fabric with folds, from `x0` to `x1` */
function cloth(p: Piece, material: THREE.Material, x0: number, x1: number, h: number, fold: number, depth: number) {
  const folds = Math.max(2, Math.round((x1 - x0) / fold));
  const g = new THREE.PlaneGeometry(x1 - x0, h, folds * 8, 6);
  const q = g.getAttribute('position');
  for (let i = 0; i < q.count; i++) {
    const a = ((q.getX(i) - (x0 - x1) / 2) / (x1 - x0)) * folds * Math.PI * 2;
    // The folds open a little towards the floor
    const low = 0.5 - q.getY(i) / h;
    q.setZ(i, Math.sin(a) * depth * (0.7 + 0.3 * low) + Math.sin(a * 0.37 + 1) * depth * 0.2 * low);
  }
  g.computeVertexNormals();
  return p.add(g, material, (x0 + x1) / 2, h / 2, ROD);
}
function fabric(color: string, sheer: boolean) {
  const k = `${color}|${sheer ? 'sheer' : 'curtain'}`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide, ...(sheer && { transparent: true, opacity: 0.5, depthWrite: false }) }));
  return cache.get(k)!;
}

/** Curtains on a rod. `design`: `pair`, gathered at both sides, or `sheer`, which covers the window and lets the light through. */
export const curtain: Constructor = (p, m, h) => {
  const y = h - 0.02;
  p.cyl(M.black, 0.01, p.w - 0.03, p.w / 2, y, ROD).rotation.z = Math.PI / 2;
  for (const x of [0.018, p.w - 0.018]) p.add(new THREE.SphereGeometry(0.018, 18, 12), M.black, x, y, ROD);
  for (const x of [0.06, p.w - 0.06]) p.box(M.black, x - 0.006, x + 0.006, y - 0.006, y + 0.006, 0, ROD);
  const sheer = m.design === 'sheer';
  const c = fabric(m.color!, sheer);
  const ends = [0.035, p.w - 0.035];
  if (sheer) cloth(p, c, ends[0], ends[1], h - 0.03, 0.11, 0.022);
  else {
    const w = Math.min(0.42, p.w * 0.24);
    cloth(p, c, ends[0], ends[0] + w, h - 0.03, 0.085, 0.038);
    cloth(p, c, ends[1] - w, ends[1], h - 0.03, 0.085, 0.038);
  }
};

interface Pane {
  id: string;
  room: string;
  /** Point of the wall face in the middle of the window */
  at: Point;
  turn: number;
  width: number;
  sill: number;
  lintel: number;
}
const known = new WeakMap<Home, Pane[]>();
/** Every window and balcony door, once for each room that has it */
export function panesOf(v: Home): Pane[] {
  if (known.has(v)) return known.get(v)!;
  const r: Pane[] = [];
  for (const wall of v.walls)
    for (const h of (wall.openings ?? []).filter(isGlazed)) {
      const alongX = axisOf(wall) === 'x';
      const middle = (h.from + h.to) / 2;
      for (const s of [1, -1] as const) {
        const face = alongX ? wall.rect[s > 0 ? 3 : 1] : wall.rect[s > 0 ? 2 : 0];
        const point = (n: number): Point => (alongX ? [middle, n] : [n, middle]);
        const room = v.rooms.find((e) => !e.shared && inside(point(face + s * 0.05), e.polygon));
        if (room) r.push({ id: h.id, room: room.id, at: point(face), turn: alongX ? (s > 0 ? 0 : 180) : s > 0 ? 90 : 270, width: h.to - h.from, sill: mm(h.sill - (room.level ?? 0)), lintel: mm(h.lintel - (room.level ?? 0)) });
      }
    }
  known.set(v, r);
  return r;
}
/** Which window a curtain or a blind is on */
export function paneOf(m: Furniture, v: Home): Pane | undefined {
  const far = (w: Pane) => Math.hypot(w.at[0] - m.center[0], w.at[1] - m.center[1]);
  return panesOf(v).filter((w) => w.room === m.room && w.turn === m.turn && far(w) < w.width / 2 + 0.1).sort((a, b) => far(a) - far(b))[0];
}

/** The curtain or blind made to measure for a window. A curtain goes down to the floor or, if there is something under it such as a radiator, a little below the sill */
export function hungOn(m: Furniture, w: Pane, all: Furniture[], v: Home): Furniture {
  const r = (w.turn * Math.PI) / 180;
  const ceiling = seenFrom(v, levelOf(v, w.room)).rooms.find((e) => e.id === w.room)!.ceiling;
  const top = Math.min(w.lintel + 0.12, ceiling - 0.02);
  const out = m.size[1] / 2 + 0.002;
  const center: Point = [mm(w.at[0] + Math.sin(r) * out), mm(w.at[1] + Math.cos(r) * out)];
  if (m.type === 'blind') {
    // Its case goes just over the window, and its fabric comes down to a little below the sill
    const y = mm(Math.min(w.lintel + 0.02, ceiling - m.size[2] - 0.005));
    const end = mm(Math.max(FLOOR, w.sill - 0.05));
    const wide = [0.05, 0].map((side): Furniture => ({ ...m, room: w.room, center, turn: w.turn, y, end, size: [mm(w.width + 2 * side), m.size[1], m.size[2]] }));
    return wide.find((q) => !problems(q, all, v).length) ?? wide[0];
  }
  const tries = [FLOOR, ...(w.sill > 0.3 ? [mm(w.sill - 0.1)] : [])].flatMap((y) =>
    [0.2, 0.12, 0.05, 0].map((side): Furniture => ({ ...m, room: w.room, center, turn: w.turn, y, size: [mm(w.width + 2 * side), m.size[1], mm(top - y)] })));
  return tries.find((q) => !problems(q, all, v).length) ?? tries[0];
}

/** A curtain or blind that is dragged goes from one window to another. Over its own, it stays as it is. */
export function onWindow(m: Furniture, a: Furniture, all: Furniture[], v: Home): Furniture {
  const [x, z] = a.center;
  const far = (w: Pane) => {
    const r = (w.turn * Math.PI) / 180;
    const [dx, dz] = [x - w.at[0], z - w.at[1]];
    const out = dx * Math.sin(r) + dz * Math.cos(r);
    // The other side of the wall is always further away than this one
    return Math.hypot(Math.max(0, Math.abs(dx * Math.cos(r) - dz * Math.sin(r)) - w.width / 2), out < 0 ? out * 2 - 0.1 : out);
  };
  const [near] = panesOf(v).sort((p, q) => far(p) - far(q));
  const own = paneOf(m, v);
  if (!near || (own && near.id === own.id && near.room === own.room)) return m;
  return hungOn(m, near, all, v);
}

/** The window that is chosen, or the one of the curtain or blind that is, for something else to be hung there. From `room`, if it gives to two. */
export function chosenPane(m: Furniture, chosen: Furniture | null, room: string, v: Home): Pane | undefined {
  if (!chosen) return undefined;
  if (chosen.part === 'opening') {
    const both = panesOf(v).filter((w) => w.id === chosen.id);
    return both.find((w) => w.room === room) ?? both[0];
  }
  return onGlass(chosen) && chosen.type !== m.type ? paneOf(chosen, v) : undefined;
}
/** Whether a window already has one of its kind */
export const isTaken = (w: Pane, m: Furniture, all: Furniture[], v: Home) => all.some((q) => q.type === m.type && q.id !== m.id && ((p) => p?.id === w.id && p.room === w.room)(paneOf(q, v)));

/** The nearest window of a room without another of its kind, with this one on it */
export function freeWindow(m: Furniture, room: string, [x, z]: Point, all: Furniture[], v: Home): Furniture | null {
  return panesOf(v)
    .filter((w) => w.room === room && !isTaken(w, m, all, v))
    .sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z))
    .map((w) => hungOn(m, w, all, v))
    .find((q) => !problems(q, all, v).length) ?? null;
}
