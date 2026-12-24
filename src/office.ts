import * as THREE from 'three';
import { TABLES } from './dining';
import { bar } from './fitted-furniture';
import { M, type Piece } from './fixtures';
import { backrest, star } from './models';
import { mat } from './paint';
import { rod } from './shapes';
import type { Constructor } from './furniture';
import type { Furniture, Rect } from './types';

const legsOf = (m: Furniture, def = m.color!) => (m.legs as string | undefined) ?? def;
const TOP = 0.028;
/** Width of the drawers of a desk */
const DRAWERS = 0.4;
/** Height of the writing top of a secretary */
const WRITING = 0.74;

/** Drawer fronts from `y0` to `y1`, one above the other, each with a slot to pull it */
export function fronts(p: Piece, c: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number, shares: number[]) {
  const whole = shares.reduce((a, b) => a + b, 0);
  let y = y1;
  for (const s of shares) {
    const height = ((y1 - y0) * s) / whole;
    p.box(c, x0 + 0.002, x1 - 0.002, y - height + 0.002, y - 0.002, z - 0.018, z, 0.002);
    const w = Math.min(0.12, (x1 - x0) * 0.4);
    const x = (x0 + x1) / 2;
    p.box(M.black, x - w / 2, x + w / 2, y - 0.034, y - 0.022, z - 0.004, z + 0.001);
    y -= height;
  }
}

/** Desks by design. They fill the size they are given. */
export const DESKS: Record<string, Constructor> = {
  /** Thin top with a shallow frame on slim legs */
  simple(p, m, h) {
    const leg = mat(legsOf(m), 0.5);
    p.box(mat(m.color!, 0.5), 0, p.w, h - TOP, h, 0, p.d, 0.006);
    for (const x of [0.035, p.w - 0.035]) for (const z of [0.035, p.d - 0.035]) bar(p, leg, [x, 0, z], [x, h - TOP, z], 0.012, 0.016);
    for (const z of [0.035, p.d - 0.035]) p.box(leg, 0.035, p.w - 0.035, h - TOP - 0.03, h - TOP, z - 0.009, z + 0.009);
    for (const x of [0.035, p.w - 0.035]) p.box(leg, x - 0.009, x + 0.009, h - TOP - 0.03, h - TOP, 0.035, p.d - 0.035);
  },
  /** A block of three drawers on one side and a panel on the other */
  drawers(p, m, h) {
    const c = mat(m.color!, 0.5);
    const leg = mat(legsOf(m), 0.5);
    p.box(c, 0, p.w, h - TOP, h, 0, p.d, 0.004);
    const x0 = p.w - DRAWERS;
    p.box(leg, x0, p.w - 0.004, 0.05, h - TOP, 0.01, p.d - 0.03);
    p.box(M.black, x0 + 0.02, p.w - 0.024, 0, 0.05, 0.03, p.d - 0.05);
    fronts(p, c, x0, p.w - 0.004, 0.05, h - TOP - 0.004, p.d - 0.012, [1, 1, 1.9]);
    p.box(leg, 0.004, 0.026, 0, h - TOP, 0.01, p.d - 0.02);
    p.box(leg, 0.026, x0, h - TOP - 0.3, h - TOP, 0.02, 0.036);
  },
  trestle: TABLES.trestle,
  /** Top on two columns that go up and down, with the control under the edge */
  standing(p, m, h) {
    const leg = mat(legsOf(m, '#efeeea'), 0.45);
    const z = p.d / 2;
    p.box(mat(m.color!, 0.5), 0, p.w, h - TOP, h, 0, p.d, 0.006);
    for (const x of [p.w * 0.17, p.w * 0.83]) {
      p.box(leg, x - 0.035, x + 0.035, 0.028, 0.58, z - 0.03, z + 0.03, 0.006);
      p.box(leg, x - 0.028, x + 0.028, 0.58, h - TOP - 0.03, z - 0.023, z + 0.023);
      p.box(leg, x - 0.035, x + 0.035, 0, 0.028, 0.05, p.d - 0.03, 0.01);
      p.box(leg, x - 0.03, x + 0.03, h - TOP - 0.03, h - TOP, 0.06, p.d - 0.06);
    }
    p.box(leg, p.w * 0.17, p.w * 0.83, h - TOP - 0.045, h - TOP - 0.005, z - 0.02, z + 0.02);
    p.box(M.black, p.w * 0.72, p.w * 0.72 + 0.1, h - TOP - 0.018, h - TOP, p.d - 0.045, p.d - 0.002, 0.004);
  },
  /** Writing top on tapered legs, with pigeonholes and small drawers above */
  secretary(p, m, h) {
    const c = mat(m.color!, 0.5);
    const leg = mat(legsOf(m), 0.5);
    const g = 0.014;
    const z = Math.min(0.24, p.d * 0.52);
    p.box(c, 0, p.w, WRITING - TOP, WRITING, 0, p.d, 0.004);
    p.box(leg, 0.02, p.w - 0.02, WRITING - 0.13, WRITING - TOP, 0.012, p.d - 0.02);
    fronts(p, c, 0.02, p.w / 2, WRITING - 0.13, WRITING - TOP - 0.002, p.d - 0.008, [1]);
    fronts(p, c, p.w / 2, p.w - 0.02, WRITING - 0.13, WRITING - TOP - 0.002, p.d - 0.008, [1]);
    for (const x of [0.035, p.w - 0.035]) for (const s of [0.035, p.d - 0.035]) bar(p, leg, [x, 0, s], [x, WRITING - 0.12, s], 0.011, 0.018);
    p.box(c, 0, p.w, h - g, h, 0, z, 0.003);
    p.box(c, 0, p.w, WRITING, h - g, 0, 0.01);
    for (const x of [0, p.w - g]) p.box(c, x, x + g, WRITING, h - g, 0.01, z);
    const small = WRITING + 0.11;
    p.box(c, g, p.w - g, small, small + 0.01, 0.01, z - 0.004);
    const third = (p.w - 2 * g) / 3;
    for (let i = 0; i < 3; i++) fronts(p, c, g + i * third, g + (i + 1) * third, WRITING + 0.002, small, z - 0.004, [1]);
    const n = Math.max(3, Math.round(p.w / 0.18));
    for (let i = 1; i < n; i++) {
      const x = g + ((p.w - 2 * g) * i) / n;
      p.box(c, x - 0.004, x + 0.004, small + 0.01, h - g, 0.01, z - 0.01);
    }
  },
};
/** What the desks with a design touch the floor with. A chair fits in between. */
export const DESK_FEET: Record<string, (w: number, d: number) => Rect[]> = {
  drawers: (w, d) => [[0, 0, 0.03, d], [w - DRAWERS, 0, w, d]],
};

/** Desk chairs by design */
export const WORK_CHAIRS: Record<string, Constructor> = {
  /** High back with a headrest, and arms */
  high(p, m, h) {
    const t = mat(m.color!, 0.95);
    const [c, s] = [p.w / 2, 0.49];
    star(p, s - 0.06, p.w / 2 - 0.045);
    p.box(t, c - 0.25, c + 0.25, s - 0.075, s, 0.1, p.d - 0.05, 0.036);
    backrest(p, t, 0.47, h - s - 0.26, s + 0.05 + (h - s - 0.26) / 2, 0.085, 0.05, 0.08, 0.05);
    backrest(p, t, 0.3, 0.15, h - 0.085, 0.045, 0.025, 0.02, 0.045);
    p.box(M.black, c - 0.03, c + 0.03, s - 0.04, h - 0.08, 0.035, 0.052, 0.006);
    for (const l of [-1, 1]) {
      const x = c + l * (p.w / 2 - 0.035);
      rod(p, M.black, [[c + l * 0.2, s - 0.06, 0.3], [x - l * 0.02, s - 0.03, 0.3], [x, s + 0.03, 0.3], [x, s + 0.19, 0.29]], 0.014);
      p.box(M.black, x - 0.035, x + 0.035, s + 0.185, s + 0.212, 0.17, 0.42, 0.012);
    }
  },
  /** Low back, no arms */
  low(p, m, h) {
    const t = mat(m.color!, 0.95);
    const [c, s] = [p.w / 2, 0.47];
    star(p, s - 0.06, p.w / 2 - 0.045);
    p.box(t, c - 0.225, c + 0.225, s - 0.07, s, 0.1, p.d - 0.06, 0.034);
    backrest(p, t, 0.42, 0.25, h - 0.13, 0.07, 0.045, 0.1, 0.045);
    rod(p, M.black, [[c, s - 0.06, 0.24], [c, s - 0.05, 0.08], [c, s + 0.04, 0.03], [c, h - 0.14, 0.045]], 0.014);
  },
};

/** Drawer units by design. `mobile` and `fixed` go under a desk. */
export const DRAWER_UNITS: Record<string, Constructor> = {
  /** Three drawers on castors */
  mobile(p, m, h) {
    const c = mat(m.color!, 0.5);
    p.box(c, 0, p.w, 0.06, h, 0, p.d - 0.019, 0.006);
    for (const x of [0.05, p.w - 0.05])
      for (const z of [0.06, p.d - 0.08]) {
        p.cyl(M.black, 0.026, 0.02, x, 0.026, z).rotation.z = Math.PI / 2;
        p.box(M.black, x - 0.014, x + 0.014, 0.03, 0.06, z - 0.014, z + 0.014);
      }
    fronts(p, c, 0, p.w, 0.062, h - 0.012, p.d, [1, 1, 1.8]);
  },
  /** Four drawers on a plinth, as tall as the gap under a desk */
  fixed(p, m, h) {
    const c = mat(m.color!, 0.5);
    p.box(M.black, 0.015, p.w - 0.015, 0, 0.05, 0.015, p.d - 0.05);
    p.box(c, 0, p.w, 0.05, h, 0, p.d - 0.019, 0.003);
    fronts(p, c, 0, p.w, 0.052, h - 0.012, p.d, [1, 1, 1, 1.4]);
  },
  /** Filing cabinet with label holders and handles */
  filing(p, m, h) {
    const c = mat(m.color!, 0.45);
    p.box(M.black, 0.01, p.w - 0.01, 0, 0.04, 0.01, p.d - 0.04);
    p.box(c, 0, p.w, 0.04, h, 0, p.d - 0.02, 0.004);
    const n = Math.max(2, Math.round((h - 0.06) / 0.32));
    const height = (h - 0.06) / n;
    for (let i = 0; i < n; i++) {
      const y = 0.05 + i * height;
      p.box(c, 0.012, p.w - 0.012, y + 0.004, y + height - 0.004, p.d - 0.022, p.d - 0.012, 0.004);
      const x = p.w / 2;
      p.box(M.steel, x - 0.045, x + 0.045, y + height * 0.72, y + height * 0.72 + 0.034, p.d - 0.012, p.d - 0.009);
      p.box(M.white, x - 0.038, x + 0.038, y + height * 0.72 + 0.005, y + height * 0.72 + 0.029, p.d - 0.01, p.d - 0.008);
      p.box(M.steel, x - 0.055, x + 0.055, y + height * 0.52, y + height * 0.52 + 0.014, p.d - 0.012, p.d, 0.004);
    }
  },
};
