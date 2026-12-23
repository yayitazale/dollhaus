import { describe, expect, it } from 'vitest';
import { withDoorsClosed, dayMap, blendDay } from '../src/lights';
import { openingRect } from '../src/geometry';
import { obstacles } from '../src/walk';
import { SPACES } from '../src/spaces';
import type { Furniture, Rect, Home } from '../src/types';
import { isGlazed, MIN_TURN, freeTurns, innerSide, panels } from '../src/windows';

const { data: v, layout: d } = SPACES.home;

describe('windows and outside doors', () => {
  const openings = v.walls.flatMap((m) => (m.openings ?? []).map((h) => ({ m, h })));
  const windows = openings.filter(({ h }) => isGlazed(h));

  it('everything that opens has a name, and each leaf says how', () => {
    for (const { h } of openings) expect(h.name, h.id).toBeTruthy();
    for (const { h } of windows) {
      expect(h.hinges, h.id).toHaveLength(h.leaves ?? 1);
      expect(panels(h).at(-1)!.u1, h.id).toBeCloseTo(h.to - 0.05);
    }
  });
  it('with the current furniture at least one leaf of each opens', () => {
    for (const { m, h } of windows) expect(Math.max(...freeTurns(v, d, true, m, h)), h.id).toBeGreaterThanOrEqual(MIN_TURN);
  });
  it('without furniture they open fully', () => {
    for (const { m, h } of windows) freeTurns(v, null, false, m, h).forEach((g, i) => expect(g, `${h.id} ${i}`).toBe(panels(h)[i].hinge ? 90 : 0));
  });
  it('an item in front stops the leaf', () => {
    const { m, h } = windows.find((q) => q.h.type === 'balcony-door')!;
    const [x0, z0, x1, z1] = openingRect(m, h);
    const s = innerSide(v, m, h);
    const alongX = m.rect[2] - m.rect[0] > m.rect[3] - m.rect[1];
    const center = alongX ? [(x0 + x1) / 2, (s === 1 ? z1 : z0) + s * 0.25] : [(s === 1 ? x1 : x0) + s * 0.25, (z0 + z1) / 2];
    const box = { id: 'box', name: 'Box', type: 'cardboard-box', room: 'x', center, size: [2, 0.4, 1], turn: alongX ? 0 : 90 } as unknown as Furniture;
    expect(Math.max(...freeTurns(v, { ...d, furniture: [box] }, false, m, h))).toBeLessThan(30);
  });
  it('a fixed pane of a balcony door does not let you through, and its leaves do', () => {
    const free = (r: Rect, obs: Rect[]) => !obs.some((q) => q[0] < r[2] - 0.01 && q[2] > r[0] + 0.01 && q[1] < r[3] - 0.01 && q[3] > r[1] + 0.01);
    const obs = obstacles(v, null, false);
    for (const { m, h } of windows.filter((q) => q.h.type === 'balcony-door')) for (const p of panels(h)) expect(free(openingRect(m, { ...h, from: p.u0, to: p.u1 }), obs), h.id).toBe(!!p.hinge);
  });
  it('closing windows and the front door does not take the daylight away', () => {
    const light = (q: Home) => { const map = dayMap(q); return blendDay(map, map.windows.map(() => 1)); };
    const closedOnes = new Set(openings.filter(({ h }) => isGlazed(h) || h.type === 'entrance').map(({ h }) => h.id));
    expect(light(withDoorsClosed(v, closedOnes))).toEqual(light(v));
  });
});
