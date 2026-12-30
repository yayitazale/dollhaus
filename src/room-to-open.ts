import * as THREE from 'three';
import { heights, isOutlet } from './fitting';
import { isStairs } from './stairs';
import { fixedHeights } from './fixture-heights';
import { fromRect, outlines, outlinesOverlap, stretches, type Outline } from './geometry';
import { leafOf, QUARTER, staysIn } from './leaves';
import type { Home, Layout, Point } from './types';

/** What takes up room in plan, between two heights */
export interface Obstacle {
  outline: Outline;
  y0: number;
  y1: number;
}

/** What a front could bump into, apart from its own item */
export function obstaclesFor(id: string, v: Home, d: Layout | null, withFixtures = true): Obstacle[] {
  return [
    ...v.walls.flatMap((q) => stretches(q, v.clearHeight)).map((t) => ({ outline: fromRect(t.rect), y0: t.y0, y1: t.y1 })),
    ...v.fixtures.filter((q) => (withFixtures || isStairs(q)) && q.id !== id && !q.onCeiling).map((q) => {
      const [y0, y1] = fixedHeights(q);
      return { outline: fromRect(q.rect), y0, y1 };
    }),
    ...(d?.furniture ?? []).filter((q) => q.id !== id && !/^(blind|curtain|pergola|shower-curtain)$|rug$/.test(q.type) && !isOutlet(q)).flatMap((q) => {
      const [y0, y1] = heights(q);
      return outlines(q).map((outline) => ({ outline, y0, y1 }));
    }),
  ];
}

const THICK = 0.02;
/** Room that a front takes when it is `by` open, in the plan of the home */
export function sweptBy(o: THREE.Object3D, by: number): Obstacle {
  const { move, w, h, y0, rest } = leafOf(o)!;
  const parent = o.parent!;
  parent.updateWorldMatrix(true, false);
  const base = parent.getWorldPosition(new THREE.Vector3()).y;
  const at = (x: number, z: number): Point => {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(parent.matrixWorld);
    return [p.x, p.z];
  };
  // A sliding door stays within its own item
  if (staysIn(move)) {
    const [x, z] = [o.position.x - (move === 'gather-right' ? w : 0), o.position.z];
    return { outline: [at(x, z - THICK), at(x + w, z - THICK), at(x + w, z), at(x, z)], y0: base + y0, y1: base + y0 + h };
  }
  const hinged = move === 'left' || move === 'right';
  if (hinged) {
    const s = move === 'left' ? 1 : -1;
    const [cos, sine] = [Math.cos(by), Math.sin(by)];
    // Length from the hinge and thickness towards the inside
    const q = (l: number, g: number) => at(o.position.x + s * (l * cos + g * sine), rest + l * sine - g * cos);
    return { outline: [q(0.02, 0), q(w, 0), q(w, THICK), q(0.02, THICK)], y0: base + y0, y1: base + y0 + h };
  }
  const out = move === 'out' ? by : h * Math.sin(by);
  const x = o.position.x;
  return { outline: [at(x, rest), at(x + w, rest), at(x + w, rest + out), at(x, rest + out)], y0: base + y0, y1: base + y0 + h };
}

/** How far a front opens before it bumps into something; 0 if it is not worth it */
export function freeOpening(o: THREE.Object3D, things: Obstacle[]): number {
  const { full, move } = leafOf(o)!;
  if (staysIn(move)) return full;
  const steps = 18;
  let free = 0;
  for (let i = 1; i <= steps; i++) {
    const by = (full * i) / steps;
    const s = sweptBy(o, by);
    if (things.some((q) => q.y0 < s.y1 - 0.01 && q.y1 > s.y0 + 0.01 && outlinesOverlap(s.outline, q.outline))) break;
    free = by;
  }
  return free < (move === 'out' ? 0.08 : QUARTER / 5) ? 0 : free;
}
