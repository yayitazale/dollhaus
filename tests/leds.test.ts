import { describe, expect, it } from 'vitest';
import { withPlan } from '../server/floors.mjs';
import { unitLights } from '../server/strips.mjs';
import catalog from './catalog';
import { bodiesOf } from '../src/wardrobe-parts';
import { equip } from '../src/fixtures';
import { withFixed } from '../src/fixture-changes';
import { furnish } from '../src/furniture';
import { covered, leavesIn } from '../src/leaves';
import { LED } from '../src/leds';
import { isLamp, lightsOf } from '../src/lights';
import { partsOf } from '../src/parts';
import { SPACES } from '../src/spaces';
import type { Fixture, Furniture, Home, Layout } from '../src/types';
import { apply, inWhite, sanitize } from '../src/variant';
import { readPlans, split } from '../src/works';
import * as THREE from 'three';

const { data, layout, style } = SPACES.home;
const none = { furniture: [] } as unknown as Layout;
const units = data.fixtures.find((q) => q.type === 'wall-units')!;
const ledsIn = (g: THREE.Object3D) => {
  const r: THREE.Box3[] = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => o.name === LED && r.push(new THREE.Box3().setFromObject(o)));
  return r;
};
/** The home as it was written before: the light apart, under the units */
const before = (): Home => ({
  ...data,
  fixtures: data.fixtures.map(({ led: _, ...q }) => q as Fixture),
  lights: [...data.lights, { id: 'strip', name: 'Strip', room: 'kitchen', points: [[0.55, 1.4], [0.55, 2.7]], elevation: 1.4, strength: 0.45, strip: true }],
});

describe('the light under a wall unit', () => {
  it('runs along it, a third of its depth from the front edge, whichever way it faces', () => {
    for (const front of ['S', 'E', 'N', 'W'] as const) {
      const across = front === 'E' || front === 'W';
      const rect: Fixture['rect'] = across ? [1, 1, 1.36, 3] : [1, 1, 3, 1.36];
      const q = { ...units, front, rect, led: true };
      const [l] = lightsOf({ ...data, fixtures: [q], lights: [] }, none);
      expect(l.led).toBe('under');
      const [s] = l.spotlights;
      expect(Math.abs(s.half![across ? 2 : 0])).toBeCloseTo(0.97);
      expect(s.half![across ? 0 : 2]).toBeCloseTo(0);
      const place = { S: 1.24, E: 1.24, N: 1.12, W: 1.12 }[front];
      expect(s.at[across ? 0 : 2]).toBeCloseTo(place);
      // What is drawn is where the light comes from
      const [box] = ledsIn(equip([q]));
      expect(box.getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(...s.at))).toBeLessThan(0.01);
    }
  });
  it('is the same in one of the catalogue, and it follows it', () => {
    const p = catalog.furniture.find((q) => q.type === 'kitchen-wall')!;
    const m = { ...p, room: 'kitchen', center: [2, 2], turn: 90, y: 1.45, led: true } as unknown as Furniture;
    expect(isLamp({ ...m, led: false })).toBe(false);
    for (const q of [m, { ...m, center: [3, 1], turn: 0, size: [1.2, 0.36, 0.7] } as Furniture]) {
      const [{ at, half }] = lightsOf({ ...data, fixtures: [], lights: [] }, { furniture: [q] } as unknown as Layout)[0].spotlights;
      const out = q.turn ? at[0] - q.center[0] : at[2] - q.center[1];
      expect(out).toBeCloseTo(q.size[1] / 6);
      expect(2 * Math.hypot(...half!)).toBeCloseTo(q.size[0] - 0.06);
      const [box] = ledsIn(furnish({ furniture: [q] } as unknown as Layout, () => 0).furniture);
      expect(box.getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(...at))).toBeLessThan(0.01);
    }
  });
  it('is not something of the building work, and each design says whether there is one', () => {
    expect(partsOf(data).some((m) => m.part === 'light' && m.type === 'strip')).toBe(false);
    const goes = { ...inWhite(), id: 'x', name: 'x', plan: { leds: { [units.id]: false } } };
    expect(split(goes.plan, data)).toEqual({ works: undefined, looks: goes.plan });
    expect(sanitize(goes, data, layout)!.plan).toEqual(goes.plan);
    const lit = (g: typeof goes) => lightsOf(withFixed(data, apply(style, [], layout, g).layout), layout).some((l) => l.id === units.id);
    expect([lit(goes), lit({ ...goes, plan: { leds: { [units.id]: true } } })]).toEqual([false, true]);
    expect(sanitize({ ...goes, plan: { leds: { [units.id]: 1, 'sink-worktop': true } } }, data, layout)!.plan).toBeUndefined();
  });
});

describe('homes and designs from before', () => {
  const v = unitLights(before()) as Home;
  const lit = (home: Home) => lightsOf(home, none).filter((l) => l.led).map((l) => l.id);
  it('keep the light, once, now as that of the units', () => {
    expect(v.lights.map((l) => l.id)).toEqual(data.lights.map((l) => l.id));
    expect(lit(v)).toEqual([units.id]);
    expect(unitLights(v)).toBe(v);
  });
  it('a strip somewhere else stays, also when only some of its points were under the units', () => {
    const b = before();
    const far = unitLights({ ...b, lights: [{ ...b.lights.at(-1)!, points: [[0.55, 1.4], [3, 3]] }] }) as Home;
    expect(far.lights).toMatchObject([{ id: 'strip', points: [[3, 3]], keys: [1] }]);
    expect(lit(far)).toEqual([units.id]);
    const high = { ...b, lights: [{ ...b.lights.at(-1)!, elevation: 2.4 }] };
    expect(unitLights(high)).toBe(high);
  });
  it('the colour it was given stays, and so does having taken it away', () => {
    const saved = { ...inWhite(), id: 'x', name: 'x', lights: { strip: { color: '#3366ff' } } };
    expect(sanitize(saved, v, layout)!.lights).toEqual({ [units.id]: { color: '#3366ff' } });
    const gone = { 0: null, 1: null };
    expect(sanitize({ ...saved, plan: { lights: { strip: gone } } }, v, layout)!.plan).toEqual({ leds: { [units.id]: false } });
    expect(sanitize({ ...saved, plan: { lights: { strip: { 0: null } } } }, v, layout)!.plan).toBeUndefined();
  });
  it('also when it was the plan that took it away', () => {
    const e = { ...SPACES.home, data: v, house: undefined };
    const files = [{ kind: 'plan', id: 'plan-a', name: 'A', plan: { lights: { strip: { 0: null, 1: null } } } }, { ...inWhite(), id: 'x', name: 'x', of: 'plan-a' }, { ...inWhite(), id: 'y', name: 'y', of: 'plan-a', plan: { leds: { [units.id]: true } } }];
    const { layouts } = readPlans(files, [e]);
    const of = (id: string) => layouts.map((p) => p.get('home')!).find((g) => g.id === id)!.plan?.leds;
    expect(of('x')).toEqual({ [units.id]: false });
    expect(of('y')).toEqual({ [units.id]: true });
    expect((withPlan(files[2], new Map(files.map((x) => [x.id, x]))) as { plan: unknown }).plan).toMatchObject({ leds: { [units.id]: true } });
  });
});

describe('the light inside a wardrobe', () => {
  const home = (q: Fixture): Home => ({ ...data, fixtures: [q], lights: [] });
  const base = { id: 'w', room: 'bedroom', rect: [6.2, 5.4, 6.8, 7.9], front: 'E', led: true } as const;
  const fixed: Fixture[] = [
    { ...base, type: 'wardrobe' } as unknown as Fixture,
    { ...base, type: 'door-wardrobe', leaves: 5, end: 2.4, topCupboard: 2 } as unknown as Fixture,
    { ...base, type: 'modular-wardrobe', modules: ['left-door', 'right-door', 'left-door'], widths: [0.8, 0.8, 0.9], height: 2.3, color: '#ffffff' } as unknown as Fixture,
  ];
  it('has a strip on each side of every space, inside the wardrobe and behind some door', () => {
    for (const q of fixed) {
      const [l] = lightsOf(home(q), none);
      const g = equip([q]);
      const strips = ledsIn(g);
      expect(strips.length, q.type).toBe(2 * l.spotlights.length);
      for (const b of strips) expect(b.min.x >= 6.2 && b.max.x < 6.8 && b.min.z >= 5.4 && b.max.z <= 7.9 && b.min.y > 0, q.type).toBe(true);
      const doors = leavesIn(g.children[0]).map(covered);
      for (const { behind: [a, b] = [0, 0] } of l.spotlights) expect(doors.some(([c, d]) => Math.min(b, d) - Math.max(a, c) > 0.05), q.type).toBe(true);
    }
    const open = { ...fixed[2], modules: ['left-door', 'bar', 'shelves'] };
    expect(lightsOf(home(open), none)).toEqual([]);
  });
  it('fits in those made to measure, whatever their doors', () => {
    for (const p of catalog.furniture.filter((q) => q.type === 'fitted-wardrobe')) for (const w of [1.2, 2.5, 4.1]) {
      const m = { ...p, room: 'bedroom', center: [0, 0], turn: 0, size: [w, 0.6, 2.5], led: true } as unknown as Furniture;
      const [l] = lightsOf(home(units), { furniture: [m] } as unknown as Layout);
      expect(l.spotlights).toHaveLength(bodiesOf(m).length);
      const g = furnish({ furniture: [m] } as unknown as Layout, () => 0).furniture;
      const strips = ledsIn(g);
      expect(strips).toHaveLength(2 * l.spotlights.length);
      for (const b of strips) expect(b.max.z).toBeLessThan(0.28);
    }
  });
});
