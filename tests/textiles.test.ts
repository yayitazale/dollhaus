import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { chosenPane, hungOn, isTaken, paneOf, panesOf } from '../src/curtains';
import { driving, problems } from '../src/fitting';
import { GEOMETRIC, RUG_DESIGNS } from '../src/motifs';
import { tryOut } from '../src/move';
import { partsOf, tryPart } from '../src/parts';
import { resize } from '../src/resize';
import { SPACES } from '../src/spaces';
import type { Furniture, Point } from '../src/types';
import { sanitize } from '../src/variant';
import { obstacles } from '../src/walk';
import { findSpot } from '../src/wall';

const { data: v, layout } = SPACES.home;
const curtain = (id = 'curtain-pair', x: Partial<Furniture> = {}) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: 'living-room', center: [0, 0] as Point, turn: 0, ...x }) as unknown as Furniture;
const pane = (id: string) => panesOf(v).find((w) => w.id === id)!;
const top = (m: Furniture) => m.y! + m.size[2];

describe('prints and rugs', () => {
  it('every design is in the catalogue', () => {
    const motifs = catalog.pictures.map((p) => 'motif' in p && p.motif);
    for (const id of Object.keys(GEOMETRIC)) expect(motifs).toContain(id);
    expect(catalog.furniture.filter((p) => p.type === 'rug' && p.design).map((p) => p.design).sort()).toEqual(Object.keys(RUG_DESIGNS).sort());
  });
  it('every museum picture has its photo, small, and says whose it is', () => {
    const pack = new URL('../library/packs/dollhaus/', import.meta.url);
    const works = catalog.pictures.filter((p) => 'image' in p).map((p) => JSON.parse(readFileSync(new URL(`pieces/${p.id}.json`, pack), 'utf8')) as { image: string; credit: string });
    expect(works).toHaveLength(8);
    for (const p of works) {
      const file = new URL(`pictures/${p.image}`, pack);
      expect(existsSync(file), p.image).toBe(true);
      expect(statSync(file).size).toBeLessThan(100_000);
      expect(p.credit).toMatch(/, \d{4}.*\(CC0\)$/);
    }
  });
});

describe('curtains', () => {
  it('they are made to measure for a window: long, or short over a radiator', () => {
    const door = hungOn(curtain(), pane('b-living-room'), [], v);
    expect(door).toMatchObject({ y: 0.02, turn: 180, room: 'living-room' });
    expect(door.size[0]).toBeCloseTo(2.2);
    expect(top(door)).toBeCloseTo(2.42);
    const radiator = hungOn(curtain(), pane('v-living-room'), [], v);
    expect(radiator.y).toBeCloseTo(0.8);
    for (const m of [door, radiator]) expect(problems(m, [m], v)).toEqual([]);
  });
  it('each one goes to a window that has none, until there are no more', () => {
    const all: Furniture[] = [];
    for (const id of ['a', 'b']) all.push(findSpot(curtain('sheer-curtain', { id }), 'living-room', [2, 6], all, v)!);
    expect(all.map((m) => paneOf(m, v)!.id).sort()).toEqual(['b-living-room', 'v-living-room']);
    expect(findSpot(curtain(), 'living-room', [2, 6], all, v)).toBeNull();
    expect(findSpot(curtain(), 'hall', [2, 6], [], v)).toBeNull();
  });
  it('dragged, it goes to another window and takes its measurements', () => {
    const m = { ...hungOn(curtain(), pane('b-living-room'), [], v), size: [2, 0.12, 2.4] as Furniture['size'] };
    expect(driving(m)).toBe('along');
    const same = tryOut(m, { ...m, center: [4.2, 7] }, [m], v).movedOnes[0];
    expect(same).toEqual(m);
    const other = tryOut(m, { ...m, center: [0.6, 6.2] }, [m], v);
    expect(other.problems).toEqual([]);
    expect(paneOf(other.movedOnes[0], v)!.id).toBe('v-living-room');
    expect(other.movedOnes[0].size[0]).toBeCloseTo(2.2);
  });
  it('made shorter it keeps its rod where it was', () => {
    const m = hungOn(curtain(), pane('b-living-room'), [], v);
    const short = resize(m, [m.size[0], m.size[1], 1.5], [m], v);
    expect(short.problems).toEqual([]);
    expect(top(short.movedOnes[0])).toBeCloseTo(top(m));
    expect(short.movedOnes[0].center).toEqual(m.center);
  });
  it('it follows its window when it is moved', () => {
    const m = hungOn(curtain('curtain-pair', { room: 'bedroom' }), pane('v-bedroom'), [], v);
    const w = partsOf(v).find((q) => q.id === 'v-bedroom')!;
    const { movedOnes } = tryPart(w, { ...w, center: [w.center[0] - 0.2, w.center[1]], y: w.y! + 0.1 }, [m], v);
    const now = movedOnes.find((q) => q.id === m.id)!;
    expect(now.center[0]).toBeCloseTo(m.center[0] - 0.2);
    expect(top(now)).toBeCloseTo(top(m) + 0.1);
  });
  it('you walk through it, and a saved design keeps its place and its size', () => {
    const m = hungOn(curtain(), pane('b-living-room'), [], v);
    expect(obstacles(v, { ...layout, furniture: [m] }, true)).toEqual(obstacles(v, { ...layout, furniture: [] }, true));
    const saved = { id: 'x', name: 'x', style: 'current', proposals: [], rooms: {}, furniture: { 'n-1': { center: m.center, y: 0.8, size: [1.9, 0.12, 1.62] } }, added: [{ id: 'n-1', from: 'curtain-pair', room: m.room, center: m.center, turn: m.turn, y: m.y, size: m.size }] };
    const r = sanitize(saved, v, layout)!;
    expect(r.furniture['n-1']).toMatchObject({ y: 0.8, size: [1.9, 0.12, 1.62] });
    expect(r.added![0].size).toEqual(m.size);
  });
});

describe('blinds', () => {
  const blind = (id = 'sheer-blind', x: Partial<Furniture> = {}) => curtain(id, x);
  it('its case goes over the window and its fabric comes down to the sill, or to the floor', () => {
    const [w, door] = [pane('v-living-room'), pane('b-living-room')];
    const a = hungOn(blind(), w, [], v);
    expect(a.y).toBeGreaterThanOrEqual(w.lintel);
    expect(a.end).toBeCloseTo(w.sill - 0.05);
    expect(a.size[0]).toBeGreaterThanOrEqual(w.width);
    expect(hungOn(blind(), door, [], v).end).toBeCloseTo(0.02);
    expect(problems(a, [a], v)).toEqual([]);
  });
  it('a window can have a blind and a curtain, but not two blinds', () => {
    const c = [pane('v-living-room'), pane('b-living-room')].map((w, i) => hungOn(curtain('curtain-pair', { id: `c${i}` }), w, [], v));
    const all = [...c];
    for (const id of ['a', 'b']) all.push(findSpot(blind('blackout-blind', { id }), 'living-room', [2, 6], all, v)!);
    expect(all.slice(2).map((m) => paneOf(m, v)!.id).sort()).toEqual(['b-living-room', 'v-living-room']);
    expect(findSpot(blind(), 'living-room', [2, 6], all, v)).toBeNull();
  });
  it('it goes to the window that is chosen, or to the one of the curtain that is', () => {
    const w = partsOf(v).find((q) => q.id === 'v-bedroom')!;
    const m = blind();
    expect(chosenPane(m, w, 'living-room', v)).toMatchObject({ id: 'v-bedroom', room: 'bedroom' });
    const c = hungOn(curtain(), pane('v-living-room'), [], v);
    expect(chosenPane(m, c, 'living-room', v)!.id).toBe('v-living-room');
    // Another one like the chosen one goes to the next window
    expect(chosenPane({ ...c, id: 'other' }, c, 'living-room', v)).toBeUndefined();
    expect(chosenPane(m, partsOf(v).find((q) => q.part === 'light')!, 'living-room', v)).toBeUndefined();
    expect(isTaken(pane('v-living-room'), m, [c], v)).toBe(false);
    expect(isTaken(pane('v-living-room'), { ...c, id: 'other' }, [c], v)).toBe(true);
  });
  it('dragged, it is made again for the other window, and a saved design keeps how far down it comes', () => {
    const m = hungOn(blind(), pane('b-living-room'), [], v);
    const other = tryOut(m, { ...m, center: [0.6, 6.2] }, [m], v);
    expect(other.problems).toEqual([]);
    const [now] = other.movedOnes;
    expect(now.end).toBeCloseTo(pane('v-living-room').sill - 0.05);
    const saved = { id: 'x', name: 'x', style: 'current', proposals: [], rooms: {}, furniture: {}, added: [{ id: 'n-1', from: 'sheer-blind', room: now.room, center: now.center, turn: now.turn, y: now.y, end: now.end, size: now.size }] };
    expect(sanitize(saved, v, layout)!.added![0]).toMatchObject({ y: now.y, end: now.end, size: now.size });
  });
});
