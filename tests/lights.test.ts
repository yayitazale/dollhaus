import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { onShow, problems } from '../src/fitting';
import { fitsIn, outlines } from '../src/geometry';
import { cleanLook, shine } from '../src/glow';
import { lightsOf, type Spotlight } from '../src/lights';
import { resize } from '../src/resize';
import { gathered, MAXIMUM } from '../src/shading';
import { SPACES } from '../src/spaces';
import type { Furniture, Layout, Point } from '../src/types';
import { apply, inWhite, sameDesign, sanitize } from '../src/variant';
import { findSpot } from '../src/wall';

const { data, layout, style } = SPACES.home;
const room = data.rooms.find((r) => r.id === 'living-room')!;
const piece = (id: string, more: Partial<Furniture> = {}) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: room.id, center: [0, 0], turn: 0, ...more }) as unknown as Furniture;
const spot = (id: string, all: Furniture[] = []) => findSpot(piece(id), room.id, room.view.pos as Point, all, data)!;
const lightOf = (m: Furniture, glow?: Layout['glow']) => lightsOf(data, { furniture: [m], glow } as Layout).find((l) => l.id === m.id)!;

describe('what is hidden in “What is shown”', () => {
  it('goes by what each piece is, also when it comes from the catalogue', () => {
    const types = ['toilet', 'shower-tray', 'kitchen-base', 'refrigerator', 'fitted-wardrobe', 'electric-radiator', 'sofa', 'wardrobe', 'floor-lamp', 'socket', 'switch', 'ceiling-fitting', 'pendant'];
    const all = types.map((type, i) => ({ ...spot('round-downlight'), id: `p-${i}`, type }));
    const hidden = (furniture: boolean, fixed: boolean) => {
      const left = onShow({ ...layout, furniture: all }, furniture, fixed).furniture.map((m) => m.type);
      return types.filter((q) => !left.includes(q));
    };
    expect(hidden(true, false)).toEqual(['toilet', 'shower-tray', 'kitchen-base', 'refrigerator', 'fitted-wardrobe', 'electric-radiator']);
    expect(hidden(false, true)).toEqual(['sofa', 'wardrobe', 'floor-lamp']);
  });
});

describe('what is set into the ceiling and the walls', () => {
  it('downlights are spread over the ceiling', () => {
    const all: Furniture[] = [];
    for (let i = 0; i < 4; i++) all.push({ ...spot('round-downlight', all), id: `d-${i}` });
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1])).toBeGreaterThan(0.8);
    expect(all[0].y! + all[0].size[2]).toBeCloseTo(room.ceiling);
  });
  it('a strip on the ceiling shines all along, whatever its length and its turn', () => {
    const m = { ...spot('ceiling-led-strip'), turn: 90, size: [4, 0.03, 0.006] as Furniture['size'] };
    const { spotlights } = lightOf(m);
    expect(spotlights).toHaveLength(2);
    expect(spotlights.reduce((t, s) => t + 2 * Math.hypot(...s.half!), 0)).toBeCloseTo(4);
    for (const s of spotlights) expect(s.half![0]).toBeCloseTo(0);
    expect(spotlights[0].at[2]).not.toBeCloseTo(spotlights[1].at[2]);
  });
  it('one on a wall shines from in front of it, and furniture can go before it', () => {
    for (const id of ['wall-led-strip', 'upright-led-strip']) {
      const m = spot(id);
      expect(problems(m, [m], data), id).toEqual([]);
      const [s] = lightOf(m).spotlights;
      expect(Math.hypot(s.at[0] - m.center[0], s.at[2] - m.center[1]), id).toBeCloseTo(0.06);
      expect(s.half![1] > 0, id).toBe(id === 'upright-led-strip');
      expect(problems(m, [m, { ...piece('plain-desk'), id: 'desk', center: m.center, size: [1, 1, 2.4] }], data)).toEqual([]);
    }
  });
  it('one so thin fits against every wall of the room', () => {
    const { polygon } = room;
    const m = piece('wall-led-strip', { size: [0.3, 0.008, 0.03] });
    polygon.forEach(([x0, z0], i) => {
      const [x1, z1] = polygon[(i + 1) % polygon.length];
      const l = Math.hypot(x1 - x0, z1 - z0);
      const [ux, uz] = [(x1 - x0) / l, (z1 - z0) / l];
      const center: Point = [(x0 + x1) / 2 - uz * 0.006, (z0 + z1) / 2 + ux * 0.006];
      expect(fitsIn(outlines({ ...m, center, turn: uz ? 90 : 0 })[0], polygon), `wall ${i}`).toBe(true);
    });
  });
  it('strips are cut to measure from their middle', () => {
    const m = spot('ceiling-led-strip');
    const { movedOnes, problems: wrong } = resize(m, [1, 0.03, 0.006], [m], data);
    expect(wrong).toEqual([]);
    expect(movedOnes[0]).toMatchObject({ center: m.center, size: [1, 0.03, 0.006] });
  });
});

describe('colour and brightness', () => {
  const fixed = data.lights[0].id;
  const lamp = layout.furniture.find((m) => lightsOf(data, layout).some((l) => l.id === m.id))!.id;
  it('a design changes them on lamps and on the lights of the home, and nothing else', () => {
    const goes = { ...inWhite(), lights: { [fixed]: { color: '#3366ff', level: 0.5 }, [lamp]: { level: 2 } } };
    const [before, after] = [layout, apply(style, [], layout, goes).layout].map((d) => lightsOf(data, d));
    const of = (list: typeof before, id: string) => list.find((l) => l.id === id)!.spotlights[0];
    expect(of(after, fixed)).toMatchObject({ color: '#3366ff', strength: of(before, fixed).strength / 2 });
    expect(of(after, lamp)).toMatchObject({ color: of(before, lamp).color, strength: of(before, lamp).strength * 2 });
    for (const l of before) if (l.id !== fixed && l.id !== lamp) expect(after.find((q) => q.id === l.id)).toEqual(l);
    expect(sameDesign(goes, inWhite())).toBe(false);
  });
  it('the files of a home can say them too, and the design goes on top', () => {
    const m = { ...spot('round-downlight'), glow: { color: '#ffb876', level: 0.4 } };
    expect(lightOf(m)).toMatchObject({ ownColor: '#ffb876', look: { color: '#ffb876', level: 0.4 } });
    expect(lightOf(m, { [m.id]: { level: 1 } }).look).toEqual({ color: '#ffb876', level: 1 });
  });
  it('a saved design keeps only what makes sense', () => {
    const saved = { ...inWhite(), id: 'x', name: 'x', added: [{ id: 'n-1', from: 'round-downlight', room: room.id, center: [3, 6] as Point, turn: 0 }], lights: { [fixed]: { color: '#3366FF', level: 9 }, 'n-1': { level: 0.3 }, [lamp]: { color: 'red' }, gone: { level: 1 } } };
    expect(sanitize(saved, data, layout)!.lights).toEqual({ [fixed]: { color: '#3366ff' }, 'n-1': { level: 0.3 } });
    expect(sanitize({ ...saved, lights: null }, data, layout)!.lights).toBeUndefined();
    expect(cleanLook('blue')).toBeUndefined();
  });
  it('what glows takes the colour, and gets its own back', () => {
    const m = new THREE.MeshStandardMaterial({ emissive: '#fff0d8' });
    m.userData.brightness = 1.4;
    shine([m], true, {});
    expect([m.emissive.getHexString(), m.emissiveIntensity]).toEqual(['fff0d8', 1.4]);
    shine([m], true, { color: '#0000ff', level: 0.5 });
    expect([m.emissive.r, m.emissive.g]).toEqual([0, 0]);
    expect(m.emissiveIntensity).toBeLessThan(1.4);
    shine([m.clone()], false, {});
    shine([m], true, {});
    expect(m.emissive.getHexString()).toBe('fff0d8');
  });
});

describe('many lights at once', () => {
  const at = (x: number, z: number, more: Partial<Spotlight> = {}): Spotlight => ({ at: [x, 2.4, z], color: '#ffffff', strength: 1, below: 1, ...more });
  const sum = (list: ReturnType<typeof gathered>) => list.reduce((t, l) => t + l.rgb.r, 0);
  it('the nearest ones of a room are put together, so that none gets dark', () => {
    const list = Array.from({ length: 60 }, (_, i) => ({ spotlight: at(i % 10, Math.floor(i / 10)), row: i, zone: 1 + (i % 2) }));
    const r = gathered(list, MAXIMUM);
    expect(r).toHaveLength(MAXIMUM);
    expect(sum(r)).toBeCloseTo(60);
    for (const zone of [1, 2]) expect(sum(r.filter((l) => l.zone === zone))).toBeCloseTo(30);
    expect(new Set(r.map((l) => l.row)).size).toBe(MAXIMUM);
  });
  it('with room for all, each stays as it is; strips are never put together', () => {
    const list = [at(0, 0), at(0.1, 0), at(0, 0, { half: [1, 0, 0] })].map((spotlight, row) => ({ spotlight, row, zone: 1 }));
    expect(gathered(list, 3).map((l) => l.row)).toEqual([0, 1, 2]);
    expect(gathered(list, 2).map((l) => !!l.spotlight.half)).toEqual([false, true]);
  });
});
