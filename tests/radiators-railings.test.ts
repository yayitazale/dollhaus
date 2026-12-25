import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { asWork, joinPlans, withFixed } from '../src/fixture-changes';
import { equip } from '../src/fixtures';
import { fixedHeights } from '../src/fixture-heights';
import { changeOf, cleanPlan, partLimits, partsOf, tryPart, type Part } from '../src/parts';
import { cleanRailing, drawRailing, joined, RAILING_DESIGNS, railingDesign, terraceOf, withRailing, type Run } from '../src/railings';
import { radiatorDesigns } from '../src/radiators';
import { SPACES } from '../src/spaces';
import type { Fixture, Home, PlanChanges } from '../src/types';

const base = SPACES.home.data;
const zone = (id: string, x: number, z: number, w: number, d: number) => ({ id, name: id, ceiling: 2.5, surface: w * d, polygon: [[x, z], [x + w, z], [x + w, z + d], [x, z + d]] as [number, number][], view: { pos: [x + 1, z + 1] as [number, number], lookAt: [x + 2, z + 1] as [number, number] } });
const radiator: Fixture = { id: 'heat', type: 'radiator', room: 'a', rect: [2, 0, 3, 0.1], front: 'S' };
const rail: Fixture = { id: 'towels', type: 'towel-rail', room: 'a', rect: [4.5, 0, 5, 0.1], front: 'S' };
const v: Home = {
  ...base, clearHeight: 2.5, rooms: [zone('a', 0, 0, 6, 3)], terraces: [zone('t1', 0, 3.1, 3, 2), zone('t2', 4, 3.1, 2, 2)],
  walls: [
    { id: 'top', type: 'facade', rect: [0, -0.1, 6, 0], openings: [{ id: 'w', name: 'Window', type: 'window', from: 2, to: 3, sill: 1, lintel: 2.1 }] },
    { id: 'low', type: 'facade', rect: [0, 3, 6, 3.1] }, { id: 'left', type: 'facade', rect: [-0.1, -0.1, 0, 3.1] }, { id: 'right', type: 'facade', rect: [6, -0.1, 6.1, 3.1] },
  ],
  fixtures: [radiator, rail], lights: [], bulkheads: [], railings: [[[0, 3.1], [0, 5.1], [3, 5.1]], [[4, 5.1], [6, 5.1]]], dividers: [], bounds: undefined, pitchedRoofs: undefined,
};
const part = (home: Home, id = 'heat') => partsOf(home).find((m) => m.id === id) as Part;
const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);

describe('radiators', () => {
  it('draws every design inside the space it takes', () => {
    for (const q of [radiator, rail]) for (const { id } of radiatorDesigns(q)) for (const height of [0.6, 1.9]) {
      const fixture = { ...q, design: id, ...(q === radiator && { height }) };
      const box = boxOf(equip([fixture]));
      expect(box.min.x, id).toBeGreaterThan(q.rect[0] - 0.01);
      expect(box.max.x, id).toBeLessThan(q.rect[2] + 0.01);
      expect(box.min.z, id).toBeGreaterThan(-0.001);
      expect(box.max.z, id).toBeLessThan(0.111);
      expect(box.min.y, id).toBeGreaterThan(-0.001);
      expect(Math.abs(box.max.y - fixedHeights(fixture)[1]), id).toBeLessThan(0.08);
    }
  });

  it('changes design, colour and size, and keeps them when it is moved', () => {
    const m = part(v);
    const plan = changeOf({ ...m, design: 'columns', color: '#26292c' } as Part);
    const home = withFixed(v, { fixtures: asWork(plan) });
    expect(home.fixtures[0]).toMatchObject({ design: 'columns', color: '#26292c', height: 0.75 });
    const now = part(home);
    const r = tryPart(now, { ...now, center: [1.2, 0.05] }, [], home);
    expect(r.problems).toEqual([]);
    expect(changeOf(r.movedOnes[0] as Part).fixtures!.heat).toMatchObject({ design: 'columns', color: '#26292c' });
  });

  it('grows along its wall, and says so if it reaches the window', () => {
    const m = part(v);
    const wide = tryPart(m, { ...m, size: [1.6, 0.1, 0.6] }, [], v);
    expect(wide.problems).toEqual([]);
    expect(changeOf(wide.movedOnes[0] as Part).fixtures!.heat.rect).toEqual([1.7, 0, 3.3, 0.1]);
    expect(tryPart(m, { ...m, size: [1, 0.1, 1.5] }, [], v, (id) => id).problems.join()).toContain('w');
    const [[, w1], [, h1]] = partLimits(m, v)!;
    expect([w1, h1]).toEqual([2.5, 2.1]);
  });

  it('keeps from a saved design only what makes sense', () => {
    const rect = [2, 0, 3, 0.1];
    const c = (x: object) => cleanPlan({ fixtures: { heat: { rect, front: 'S', room: 'a', ...x } } }, v)?.fixtures?.heat;
    expect(c({ design: 'slats', color: '#112233', height: 0.9 })).toEqual({ rect, front: 'S', room: 'a', design: 'slats', color: '#112233', height: 0.9 });
    expect(c({ design: 'rungs', color: 'red' })).toEqual({ rect, front: 'S', room: 'a' });
    expect(c({ height: 9 })).toBeUndefined();
    // Another width only goes with the size of a radiator
    expect(c({ rect: [2, 0, 3.4, 0.1] })).toBeUndefined();
    expect(c({ rect: [2, 0, 3.4, 0.1], height: 0.75 })?.rect).toEqual([2, 0, 3.4, 0.1]);
  });
});

describe('railings', () => {
  const run: Run = { a: [0, 0], b: [3, 0], ya: 0, yb: 0 };
  const drawn = (design: (typeof RAILING_DESIGNS)[number]['id'], runs: Run[], options = {}) => {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial();
    drawRailing(design, runs, 1, { main: m, rail: m, panel: m, glass: m, steel: m }, (geo, mat) => g.add(new THREE.Mesh(geo, mat)), options);
    return g;
  };

  it('draws every design along its stretch, level or climbing, and as tall as it is asked', () => {
    for (const { id } of RAILING_DESIGNS) {
      const level = boxOf(drawn(id, [run]));
      expect([level.min.x, level.max.x].every((x, i) => Math.abs(x - i * 3) < 0.08), id).toBe(true);
      expect(level.max.y, id).toBeCloseTo(1, 2);
      const climbing = boxOf(drawn(id, [{ ...run, yb: 2 }], { stairs: true }));
      expect(Math.abs(climbing.max.y - 3), id).toBeLessThan(0.06);
      expect(climbing.min.y, id).toBeGreaterThan(-0.06);
    }
  });

  it('joins the stretches in line, and not those that turn or change slope', () => {
    const on = (x: number, y: number): Run => ({ a: [x, 0], b: [x + 1, 0], ya: y, yb: y + 0.5 });
    expect(joined([on(1, 0.5), on(0, 0), on(2, 1)])).toEqual([{ a: [0, 0], b: [3, 0], ya: 0, yb: 1.5 }]);
    expect(joined([on(0, 0), { a: [1, 0], b: [1, 1], ya: 0.5, yb: 1 }])).toHaveLength(2);
    expect(joined([on(0, 0), { a: [1, 0], b: [2, 0], ya: 0.5, yb: 0.5 }])).toHaveLength(2);
  });

  it('each stretch belongs to the terrace it goes along', () => {
    expect(terraceOf(v, [[0, 5.1], [3, 5.1]])!.id).toBe('t1');
    expect(terraceOf(v, [[4, 5.1], [6, 5.1]])!.id).toBe('t2');
    expect(withRailing(v).map((r) => r.id)).toEqual(['t1', 't2']);
  });

  it('a design changes that of a terrace or of the stairs, and drops the rest', () => {
    const stairs: Fixture = { id: 'up', type: 'stairs', room: 'a', rect: [0, 1, 2.6, 1.9], front: 'W', railing: { color: '#ffffff' } };
    const home = { ...v, fixtures: [...v.fixtures, stairs] };
    const plan = cleanPlan({ railings: { t1: { design: 'glass', color: 'blue' }, up: { design: 'cables' }, t2: { design: 'gold' }, gone: { design: 'bars' } } } as unknown as PlanChanges, home)!;
    expect(plan).toEqual({ railings: { t1: { design: 'glass' }, up: { design: 'cables' } } });
    const after = withFixed(home, { fixtures: asWork(joinPlans(plan, { railings: { t1: { color: '#000000' } } })) });
    expect(after.terraces.map((t) => t.railing)).toEqual([{ design: 'glass', color: '#000000' }, undefined]);
    expect(after.fixtures.find((q) => q.id === 'up')!.railing).toEqual({ color: '#ffffff', design: 'cables' });
    expect(home.terraces[0].railing).toBeUndefined();
    expect(cleanRailing({})).toBeUndefined();
    expect([railingDesign(undefined, true), railingDesign(undefined, false)]).toEqual(['bars', 'panel']);
  });
});
