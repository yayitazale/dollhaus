import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { asPieces, becomesPieces, builtInOf } from '../src/as-pieces';
import { assess } from '../src/evaluate';
import { existing } from '../src/existing';
import { isFixedElement, problems } from '../src/fitting';
import { withFixed } from '../src/fixture-changes';
import { Piece } from '../src/fixtures';
import { FURNITURE, furnish } from '../src/furniture';
import { isLamp } from '../src/lights';
import { SPACES } from '../src/spaces';
import type { DerivedLayout, Fixture, Furniture, Layout } from '../src/types';
import { apply, inWhite, sanitize, type Variant } from '../src/variant';
import { WRITTEN } from './written';

const space = SPACES.home;
const v = space.data;
const written = WRITTEN.home.data;
const of = (id: string, all = space.layout.furniture) => all.filter((m) => m.was === id);
const shown = (goes: Variant) => apply(space.style, space.derived, space.layout, goes, space.proposals, v).layout.furniture;
const saved = (goes: Partial<Variant>) => sanitize(JSON.parse(JSON.stringify({ ...inWhite(), id: 'x', name: 'x', ...goes })), v, space.layout, space.proposals)!;
const fixture = (id: string) => written.fixtures.find((q) => q.id === id)!;

/** Where a fixed element, or what has taken its place, is in plan and in height */
const boxOf = (all: Furniture[]) => new THREE.Box3().setFromObject(furnish({ furniture: all } as Layout, () => 0).furniture, true);

describe('what is built in, shown as pieces', () => {
  it('is no longer a fixed element of the home, and its pieces are in the layout', () => {
    const gone = written.fixtures.filter(becomesPieces);
    expect(gone.length).toBeGreaterThan(4);
    expect(v.fixtures.filter(becomesPieces)).toEqual([]);
    expect(builtInOf(v).map((q) => q.id).sort()).toEqual(written.fixtures.map((q) => q.id).sort());
    for (const q of gone) {
      const pieces = of(q.id);
      expect(pieces.length, q.id).toBeGreaterThan(0);
      for (const m of pieces) {
        expect(m.locked, m.id).toBe(true);
        expect(isFixedElement(m), m.id).toBe(true);
        expect(FURNITURE[m.type], m.id).toBeDefined();
        expect(m.room, m.id).toBe(q.room);
      }
    }
    expect(new Set(space.layout.furniture.map((m) => m.id)).size).toBe(space.layout.furniture.length);
  });
  it('each one takes the place of what it was', () => {
    for (const q of written.fixtures.filter(becomesPieces)) {
      const [x0, z0, x1, z1] = q.rect;
      const box = boxOf(of(q.id));
      expect(box.min.x, q.id).toBeGreaterThan(x0 - 0.06);
      expect(box.max.x, q.id).toBeLessThan(x1 + 0.06);
      expect(box.min.z, q.id).toBeGreaterThan(z0 - 0.06);
      expect(box.max.z, q.id).toBeLessThan(z1 + 0.06);
    }
  });
  it('the home has no new problems for it', () => {
    const all = space.layout.furniture;
    for (const m of all.filter((q) => q.was)) expect(problems(m, all, v).filter((p) => !p.includes('window')), m.id).toEqual([]);
  });
  it('follows the fronts and the worktop chosen for its room, unless it has a colour of its own', () => {
    const red = new THREE.MeshStandardMaterial({ color: '#ff0000' });
    const uses = (m: Furniture) => {
      const p = new Piece(m.size[0], m.size[1], { fronts: red });
      FURNITURE[m.type](p, m, m.size[2]);
      let found = false;
      p.g.traverse((o) => (found ||= (o as THREE.Mesh).material === red));
      return found;
    };
    const unit = space.layout.furniture.find((m) => m.type === 'kitchen-base' && m.was)!;
    expect(uses(unit)).toBe(true);
    expect(uses({ ...unit, color: '#00ff00' })).toBe(false);
  });
  it('a mirror keeps the light it had, once', () => {
    const lit = written.lights.find((l) => l.fixture && becomesPieces(fixture(l.fixture)))!;
    expect(v.lights.some((l) => l.id === lit.id)).toBe(false);
    const mirror = space.layout.furniture.find((m) => m.id === lit.id)!;
    expect(isLamp(mirror)).toBe(true);
    expect(saved({ lights: { [lit.id]: { color: '#3366ff' } } }).lights).toEqual({ [lit.id]: { color: '#3366ff' } });
  });
  it('is taken away with the empty home', () => {
    expect(shown({ ...inWhite(), empty: true }).filter((m) => m.was)).toEqual([]);
  });
  it('is not held by a copy of one of its pieces, kept as a piece of what is in the house', () => {
    const own = existing(SPACES, []).filter((p) => p.id.startsWith('home-worktop') || p.id.startsWith('home-sink-worktop'));
    expect(own.length).toBeGreaterThan(0);
    for (const p of own) expect([p.locked, p.group, p.was], p.id).toEqual([undefined, undefined, undefined]);
  });
  it('is measured as it was', () => {
    const now = assess(v, space.layout);
    for (const trip of now.trips) expect((trip as { missing?: boolean }).missing, trip.name).toBeUndefined();
    const before = assess(written, WRITTEN.home.layout);
    expect(Object.keys(before.inFront).length).toBeGreaterThan(0);
    expect(now.inFront).toEqual(before.inFront);
  });
});

describe('what was saved when it was built in', () => {
  const unit = written.fixtures.find((q) => q.type === 'base-units')!;
  const moved = { rect: [unit.rect[0] + 0.5, unit.rect[1], unit.rect[2] + 0.5, unit.rect[3]] as Fixture['rect'], front: unit.front, room: unit.room };
  it('where it was moved, it goes', () => {
    const goes = saved({ plan: { fixtures: { [unit.id]: moved } } });
    expect(goes.plan?.fixtures?.[unit.id]).toEqual(moved);
    const now = of(unit.id, shown(goes));
    of(unit.id).forEach((m, i) => expect([now[i].center[0], now[i].center[1]]).toEqual([expect.closeTo(m.center[0] + 0.5, 2), m.center[1]]));
    // Also what the plan of the design says, for those who read the home with it
    expect(withFixed(v, { fixtures: { changes: goes.plan!.fixtures } }).fixtures.some((q) => q.id === unit.id)).toBe(false);
  });
  it('if it was taken away or was waiting for a place, so are its pieces', () => {
    expect(of(unit.id, shown(saved({ plan: { fixtures: { [unit.id]: { removed: true } } } })))).toEqual([]);
    expect(of(unit.id, shown(saved({ plan: { fixtures: { [unit.id]: { waiting: true } } } })))).toEqual([]);
  });
  it('the light under its units, and its colour, are those of each of them', () => {
    const units = written.fixtures.find((q) => q.type === 'wall-units')!;
    const on = of(units.id, shown(saved({ plan: { leds: { [units.id]: false } } })));
    expect(on.map((m) => m.led)).toEqual(on.map(() => false));
    const colour = saved({ lights: { [units.id]: { color: '#3366ff' } } }).lights!;
    expect(Object.keys(colour).sort()).toEqual(of(units.id).map((m) => m.id).sort());
  });
});

describe('a proposal that changes what is built in', () => {
  const pantry: Fixture = { id: 'larder', type: 'pantry', room: 'kitchen', rect: [1, 1, 1.9, 1.4], front: 'S' };
  const wardrobe = { type: 'modular-wardrobe', modules: ['left-door', 'bar', 'shelves'], widths: [0.3, 0.3, 0.3], height: 2.3, color: '#d3c8b5' };
  const proposal: DerivedLayout = { id: 'p', name: 'P', base: 'current', reason: '', fixtures: { changes: { larder: wardrobe }, added: [{ ...pantry, id: 'another', rect: [2, 1, 2.6, 1.4] }] } };
  const at = { ...WRITTEN.home, data: { ...written, fixtures: [pantry], lights: [] }, proposals: [proposal] };
  const now = asPieces(at, catalog.furniture);
  const [changed] = now.proposals;
  it('changes the pieces, takes away those left over and adds the new ones', () => {
    expect(changed.fixtures).toEqual({ changes: {}, leds: {}, added: [] });
    expect(changed.furniture!.larder).toMatchObject({ type: 'wardrobe', design: 'column', usual: '#d3c8b5' });
    expect(changed.added!.map((m) => m.id).sort()).toEqual(['another', 'larder.2', 'larder.3']);
  });
});
