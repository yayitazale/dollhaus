import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { verticalFaces } from '../src/geometry';
import { buildHouse } from '../src/house';
import { MATERIAL, MATERIALS, materialsFor } from '../src/material-catalog';
import { SPACES } from '../src/spaces';
import { joineryDef, skirtingOf, SKIRTING, wallAt, wallBehind, wallKeys, wallSides } from '../src/surfaces';
import type { Style } from '../src/types';
import { apply, CEMENT, inWhite, sameDesign, sanitize, type Variant } from '../src/variant';

const { data: v, style: e, layout: d, derived, proposals } = SPACES.home;
const design = (more: Partial<Variant>) => apply(e, derived, d, { ...inWhite(), ...more });
const opening = (id: string) => v.walls.flatMap((m) => m.openings ?? []).find((h) => h.id === id)!;
const read = (more: object) => sanitize({ id: 'a', name: 'A', ...more }, v, d, proposals)!;
/** Bounding boxes and colours of what is drawn, without the furniture */
const drawn = (from: Style) => {
  // Patterns need a browser: only the colour matters here
  const style: Style = { ...from, materials: Object.fromEntries(Object.entries(from.materials).map(([id, { color }]) => [id, { type: 'plain', color }])) };
  const r: { material: THREE.MeshStandardMaterial; box: THREE.Box3; owner: string }[] = [];
  const house = buildHouse(v, style, { ...d, furniture: [] });
  house.root.updateMatrixWorld(true);
  house.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    let owner = '';
    for (let q: THREE.Object3D | null = o; q; q = q.parent) owner ||= q.name;
    r.push({ material: o.material, box: new THREE.Box3().setFromObject(o), owner });
  });
  return r;
};
const inColour = (style: Style, color: string) => drawn(style).filter((q) => q.material.color?.getHexString() === color.slice(1));

describe('doors and windows', () => {
  it('without changes they have the colours of the house', () => {
    expect(joineryDef(design({}).style, opening('p-study')).color).toBe(e.joinery.doors);
    expect(joineryDef(design({}).style, opening('v-study')).color).toBe(e.joinery.windows);
    expect(design({}).style).toEqual(e);
  });
  it('each one has its own material and colour, and the rest stay as they are', () => {
    const { style } = design({ openings: { 'p-study': { material: 'oak-veneer' }, 'v-study': { color: '#123456' }, 'v-bedroom': { material: 'oak-veneer', color: '#654321' } } });
    expect(joineryDef(style, opening('p-study'))).toEqual(MATERIAL.get('oak-veneer')!.def);
    expect(joineryDef(style, opening('v-study'))).toMatchObject({ type: 'plain', color: '#123456' });
    expect(joineryDef(style, opening('v-bedroom'))).toMatchObject({ type: 'veneer', color: '#654321' });
    expect(joineryDef(style, opening('p-bedroom')).color).toBe(e.joinery.doors);
  });
  it('are drawn with it: the frame of the window and its leaves, and nothing else', () => {
    const all = inColour(design({ openings: { 'v-study': { color: '#123456' } } }).style, '#123456');
    expect(all.length).toBeGreaterThan(1);
    const { from, to } = opening('v-study');
    for (const { box } of all) {
      expect(box.min.x).toBeGreaterThan(from - 0.06);
      expect(box.max.x).toBeLessThan(to + 0.06);
    }
  });
});

describe('skirting boards', () => {
  it('have their own material, colour and height in each room, and can be put and taken away', () => {
    const { style } = design({ rooms: { study: { skirting: { color: '#123456', height: 0.15 } }, hall: { skirting: { on: false } }, kitchen: { skirting: { on: true } } } });
    expect(skirtingOf(style, 'study').color).toBe('#123456');
    expect(skirtingOf(style, 'bedroom').color).toBe(e.joinery.skirting);
    expect([style.rooms.hall.skirting, style.rooms.kitchen.skirting, style.rooms.bedroom.skirting]).toEqual([false, true, true]);
    const [board, ...more] = inColour(style, '#123456');
    expect(more).toHaveLength(0);
    expect(board.box.max.y).toBeCloseTo(0.15);
    expect(board.box.min.x).toBeCloseTo(6.1);
  });
  it('can go like the floor, except carpets', () => {
    const ids = materialsFor('skirting').map((m) => m.id);
    expect(ids).toContain('light-stoneware');
    expect(ids).toContain('oak-veneer');
    expect(materialsFor('skirting').some((m) => m.def.type === 'carpet')).toBe(false);
    expect(materialsFor('doors').map((m) => m.id)).not.toContain('light-stoneware');
  });
});

describe('a single wall', () => {
  it('every wall of every room has a name of its own', () => {
    const all = wallSides(v);
    expect(new Set(all.map((w) => `${w.room} ${w.key}`)).size).toBe(all.length);
    // An L-shaped room has six
    expect(all.filter((w) => w.room === 'study')).toHaveLength(6);
    for (const w of all) expect(w.length, w.key).toBeGreaterThan(0);
  });
  it('keeps its name when its window is moved', () => {
    const moved = { ...v, walls: v.walls.map((m) => ({ ...m, openings: m.openings?.map((h) => (h.id === 'v-study' ? { ...h, from: 6.4, to: 8 } : h)) })) };
    expect(wallSides(moved).map((w) => w.key)).toEqual(wallSides(v).map((w) => w.key));
  });
  it('is painted on its own, over what the room has', () => {
    const { style } = design({ rooms: { study: { wall: { color: '#aabbcc' }, walls: { 'hall-study:E': { color: '#123456' } } } } });
    expect(style.materials[style.rooms.study.wall!].color).toBe('#aabbcc');
    const [wall, ...more] = inColour(style, '#123456');
    expect(more).toHaveLength(0);
    expect(wall.box.min.x).toBeCloseTo(6.1);
    expect(wall.box.max.x).toBeCloseTo(6.1);
    expect(wall.box.min.z).toBeCloseTo(0.3);
  });
  it('is found where it is tapped, with its skirting board', () => {
    expect(wallAt(v, [6.1, 1.5, 2], e)).toEqual({ room: 'study', key: 'hall-study:E', skirting: false });
    expect(wallAt(v, [6.112, 0.05, 2], e)).toEqual({ room: 'study', key: 'hall-study:E', skirting: true });
    expect(wallAt(v, [6, 1.5, 2], e)).toMatchObject({ room: 'hall', key: 'hall-study:W' });
    expect(wallAt(v, [8, 1.5, 2], e)).toBeNull();
    // From the street
    expect(wallAt(v, [0, 1.5, 2], e)).toBeNull();
  });
  it('is the one an item has behind', () => {
    expect(wallBehind(v, { room: 'study', center: [6.4, 2], size: [1, 0.6, 1], turn: 90 })).toBe('hall-study:E');
    expect(wallBehind(v, { room: 'study', center: [8, 2], size: [1, 0.6, 1], turn: 90 })).toBeUndefined();
  });
  it('all the faces in line are the same wall', () => {
    const faces = verticalFaces(v);
    const keyOf = wallKeys(faces);
    const same = faces.filter((c) => c.finish === 'study' && c.axis === 'x' && c.pos === 0.3);
    expect(same.length).toBeGreaterThan(1);
    expect(new Set(same.map(keyOf)).size).toBe(1);
  });
});

describe('saved designs', () => {
  const good = {
    openings: { 'p-study': { material: 'oak-veneer', color: '#123456' } },
    rooms: { study: { skirting: { on: true, height: 0.12, material: 'light-stoneware' }, walls: { 'hall-study:E': { color: '#123456' } } } },
  };
  it('come back as they were', () => {
    const r = read(good);
    expect(r).toMatchObject(good);
    expect(sameDesign(r, read(structuredClone(r)))).toBe(true);
  });
  it('drop what does not exist or does not suit', () => {
    const r = read({
      openings: { ghost: { color: '#123456' }, 'v-study': { material: 'cut-carpet', color: 'red' }, 'p-study': 7 },
      rooms: { study: { skirting: { height: 3, on: 'yes', material: 'cut-carpet' }, walls: { 'ghost:E': { color: '#123456' }, 'hall-study:W': { color: '#123456' } } }, terrace: { skirting: { on: true } } },
    });
    expect(r.openings).toBeUndefined();
    expect(r.rooms).toEqual({ study: {} });
  });
  it('the empty home starts in cement, and takes changes too', () => {
    const { style } = design({ style: CEMENT, openings: { 'p-study': { color: '#123456' } } });
    expect(joineryDef(style, opening('p-study')).color).toBe('#123456');
    expect(joineryDef(style, opening('p-bedroom')).color).not.toBe(e.joinery.doors);
    expect(style.rooms.study.skirtingHeight ?? SKIRTING).toBe(SKIRTING);
  });
  it('every material offered can be read back', () => {
    for (const m of MATERIALS) if (materialsFor('windows').includes(m)) expect(read({ openings: { 'v-study': { material: m.id } } }).openings).toEqual({ 'v-study': { material: m.id } });
  });
});
