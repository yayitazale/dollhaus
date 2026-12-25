import { M, Piece } from './fixtures';
import { doors, shelved } from './inside';
import { mat } from './paint';
import type { Constructor } from './furniture';
import type { Rect } from './types';

/** How far the top reaches out over the knees of whoever sits at it */
const KNEES = 0.27;
/** Width of the top of a bar */
const ARM = 0.45;
const TOP = 0.04;

type Body = (w: number, d: number) => Rect[];
/** What each one touches the floor with, in its own coordinates. High stools go under the rest. */
export const BAR_FEET: Record<string, Body> = {
  island: (w, d) => [[0.02, 0.02, w - 0.02, d - KNEES]],
  corner: (w, d) => [[0, d - ARM, w - KNEES, d - KNEES], [w - ARM, 0, w - KNEES, d - ARM]],
};

/** What people have breakfast at in a kitchen. The front, where one sits, is +z; whoever cooks is behind. */
export const BARS: Record<string, Constructor> = {
  /** Units with doors on the side of whoever cooks, under a top that reaches out over the stools */
  island(p, m, h) {
    const c = mat(m.color!, 0.55);
    const [[x0, z0, x1, z1]] = BAR_FEET.island(p.w, p.d);
    p.box(M.plinthOf, x0 + 0.03, x1 - 0.03, 0, 0.1, z0 + 0.05, z1 - 0.02);
    // The units look the other way, at whoever cooks
    const units = new Piece(x1 - x0, z1 - z0);
    units.g.rotation.y = Math.PI;
    units.g.position.set(x1, 0, z1);
    const n = Math.max(2, Math.round(units.w / 0.5));
    const a = units.w / n;
    const f = units.d - 0.02;
    for (let i = 0; i < n; i++) {
      shelved(units, c, i * a, (i + 1) * a, 0.1, h - TOP, f, i);
      units.box(c, i * a + 0.018, (i + 1) * a - 0.018, h - TOP - 0.035, h - TOP - 0.018, f - 0.018, f);
      doors(units, c, i * a + 0.002, (i + 1) * a - 0.002, 0.1, h - TOP - 0.03, f + 0.002, units.d, i % 2 ? 'right' : 'left', 0.004);
    }
    p.g.add(units.g);
    p.box(mat(m.top as string, 0.35), 0, p.w, h - TOP, h, 0, p.d, 0.006);
  },
  /** High bar in an L, on two panels, with stools on its two outer sides */
  corner(p, m, h) {
    const c = mat(m.color!, 0.55);
    for (const [x0, z0, x1, z1] of BAR_FEET.corner(p.w, p.d)) p.box(c, x0, x1, 0, h - TOP, z0, z1);
    const top = mat(m.top as string, 0.35);
    p.box(top, 0, p.w, h - TOP, h, p.d - ARM, p.d);
    p.box(top, p.w - ARM, p.w, h - TOP, h, 0, p.d - ARM);
  },
};
