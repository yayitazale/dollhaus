import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import finishes from '../library/finishes.json';
import { DATA } from '../src/data';
import { assess } from '../src/evaluate';
import { FINISHABLE, reface } from '../src/finish';
import { CATALOG, equip } from '../src/fixtures';
import { FURNITURE } from '../src/furniture';
import { blendDay, dayAt, dayMap } from '../src/lights';
import { colorsOf, MATERIAL, MATERIALS, turnList, withHerringbone, withPiece } from '../src/material-catalog';
import { mat } from '../src/paint';
import { projectOnto } from '../src/project-uv';
import { combinable, unfold } from '../src/proposals';
import { withFixed } from '../src/fixture-changes';
import { SPACES } from '../src/spaces';
import { route } from '../src/route';
import { inHouse, seasonDay } from '../src/sun';
import type { Furniture, Point } from '../src/types';
import { asToday, oldLook, FURNITURE_CATALOG, PALETTES, PICTURE_CATALOG, apply, builtIn, CEMENT, clashes, inWhite, mount, sameDesign, sanitize, toggleProposal, withoutProposals, type Variant } from '../src/variant';
import { findSpot } from '../src/wall';
import { obstacles } from '../src/walk';

const { data: v, style: e, layout: d, derived, proposals } = SPACES.home;
const design = (rooms: Variant['rooms'], more: Partial<Variant> = {}) => apply(e, derived, d, { ...inWhite(), rooms, ...more });
const defAt = (r: ReturnType<typeof design>, id: string, s: 'floor' | 'wall' | 'worktop' | 'fronts') => r.style.materials[r.style.rooms[id][s]!];

describe('library', () => {
  it('each material has its own id, what it is for and its measurements with the long side first', () => {
    expect(new Set(MATERIALS.map((m) => m.id)).size).toBe(MATERIALS.length);
    for (const m of MATERIALS) {
      expect(m.id).toMatch(/^[a-z0-9-]+$/);
      expect(m.appliesTo.length, m.id).toBeGreaterThan(0);
      expect(m.def.color, m.id).toMatch(/^#[0-9a-f]{6}$/);
      if (['tile', 'brick', 'terrazzo'].includes(m.def.type)) expect(m.def.piece, m.id).toBeDefined();
      for (const [long, width] of [m.def.piece, m.def.plank].filter((x) => x !== undefined)) expect(long, m.id).toBeGreaterThanOrEqual(width);
      if (m.link) expect(m.link, m.id).toMatch(/^https:\/\//);
    }
    for (const c of Object.values(finishes).flat()) expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
    for (const p of PALETTES) expect(p.colors, p.id).toHaveLength(6);
  });
  it('each piece of the catalogue can be drawn', () => {
    const all = [...FURNITURE_CATALOG, ...PICTURE_CATALOG];
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const p of all) expect(FURNITURE[p.type], p.id).toBeDefined();
    for (const q of v.fixtures) expect(CATALOG[q.type], q.type).toBeDefined();
  });
  it('herringbone is for floors of long pieces, and only what has a direction turns', () => {
    const can = (id: string, s: 'floor' | 'wall' = 'floor') => withHerringbone(MATERIAL.get(id)!.def, s);
    for (const id of ['light-oak', 'wood-look-stoneware', 'rectangular-stoneware']) expect(can(id), id).toBe(true);
    for (const id of ['light-stoneware', 'microcement', 'terrazzo']) expect(can(id), id).toBe(false);
    expect(can('wood-look-stoneware', 'wall')).toBe(false);
    const turns = (id: string) => turnList(MATERIAL.get(id)!.def, 'floor');
    expect([turns('light-oak'), turns('light-stoneware'), turns('microcement')]).toEqual([[0, 90, 45], [0, 45], []]);
  });
  it('a carpet has its own colours, and only ribs and tiles have a direction', () => {
    const carpets = MATERIALS.filter((m) => m.def.type === 'carpet');
    expect(carpets.length).toBeGreaterThan(0);
    for (const { id, def, appliesTo } of carpets) {
      expect(appliesTo, id).toEqual(['floor']);
      expect(colorsOf(def, 'floor'), id).toBe(DATA.finishes.carpets);
      expect(withHerringbone(def, 'floor'), id).toBe(false);
    }
    const turns = (id: string) => turnList(MATERIAL.get(id)!.def, 'floor');
    expect([turns('cut-carpet'), turns('ribbed-carpet'), turns('carpet-tiles')]).toEqual([[], [0, 90, 45], [0, 45]]);
  });
});

describe('designs', () => {
  it('without changes the house stays as it is', () => {
    const r = design({});
    expect(r.layout.furniture).toEqual(d.furniture);
    expect(r.style.rooms).toEqual(e.rooms);
  });
  it('each room has its own material, with its colour and its turn', () => {
    const r = design({ 'living-room': { floor: { material: 'walnut', turn: 90 } }, kitchen: { worktop: { material: 'marble' }, fronts: { color: '#4f5f50' } } });
    expect(defAt(r, 'living-room', 'floor')).toEqual({ ...MATERIAL.get('walnut')!.def, turn: 90 });
    expect(r.style.rooms.hall).toEqual(e.rooms.hall);
    expect(defAt(r, 'kitchen', 'worktop').type).toBe('marble');
    expect(defAt(r, 'kitchen', 'fronts')).toMatchObject({ type: 'plain', color: '#4f5f50' });
  });
  it('on terraces only the floor changes', () => {
    expect(design({ terrace: { floor: { material: 'wood-look-stoneware' }, wall: { color: '#ffffff' } } }).style.rooms.terrace).toEqual({ floor: 'wood-look-stoneware' });
  });
  it('when it is read, what is not valid is dropped, and reading it again changes nothing', () => {
    const r = sanitize({
      id: 'a', name: 'A', palette: 'nope', style: 'dusk',
      rooms: { 'living-room': { wall: { color: 'red' }, floor: { material: 'walnut', turn: 30 } }, kitchen: { floor: { material: 'marble' }, fronts: 7 }, attic: {} },
      furniture: { sofa: { turn: 37, y: 1, color: '#112233', size: [99, 1, 1] }, 'coffee-table': { turn: -45 }, ghost: { turn: 3 }, bed: { finish: 'constructor' } },
      added: [{ id: 'n-1', from: 'pouf', room: 'attic', center: [0, 0], turn: 0 }, { id: 'n-2', from: 'spaceship', room: 'study', center: [0, 0], turn: 0 }],
    }, v, d, proposals)!;
    expect(r.rooms).toEqual({ 'living-room': { floor: { material: 'walnut' } }, kitchen: {} });
    expect(r.furniture).toEqual({ sofa: { turn: 37, color: '#112233' }, 'coffee-table': { turn: 315 }, bed: {} });
    expect([r.added, r.palette, r.style]).toEqual([undefined, undefined, 'dusk']);
    expect(r.lost).toEqual([{ id: 'n-2', from: 'spaceship', room: 'study', center: [0, 0], turn: 0 }]);
    expect(sanitize(structuredClone(r), v, d, proposals)).toEqual(r);
    for (const bad of [null, 7, {}, { id: 'a' }]) expect(sanitize(bad, v, d, proposals)).toBeNull();
  });
  it('a piece that is not in the catalogue is kept with its changes, and comes back when it is there again', () => {
    const at = { id: 'n-1', room: 'study', center: [7, 2] as Point, turn: 0 };
    const goes = { id: 'a', name: 'A', added: [{ ...at, from: 'my-pack/pouf' }], furniture: { 'n-1': { color: '#112233', locked: true } }, lights: { 'n-1': { level: 0.3 } } };
    const without = sanitize(goes, v, d, proposals)!;
    expect(without.added).toBeUndefined();
    expect(without.lost).toEqual([{ ...at, from: 'my-pack/pouf', changes: { color: '#112233', locked: true } }]);
    expect(apply(e, derived, d, without, proposals).layout.furniture).toEqual(apply(e, derived, d, inWhite(), proposals).layout.furniture);
    expect(sanitize(structuredClone(without), v, d, proposals)).toEqual(without);
    // With the pack back, or one of the same id
    const again = sanitize({ ...without, lost: [{ ...without.lost![0], from: 'pouf' }] }, v, d, proposals)!;
    expect([again.lost, again.added, again.furniture['n-1'], again.lights]).toEqual([undefined, [{ ...at, from: 'pouf' }], { color: '#112233', locked: true }, { 'n-1': { level: 0.3 } }]);
  });
  it('a pouf and a picture find room in the living room', () => {
    for (const id of ['pouf', PICTURE_CATALOG[0].id]) {
      const from = [...FURNITURE_CATALOG, ...PICTURE_CATALOG].find((q) => q.id === id)!.id;
      expect(findSpot(mount({ id: 'n-1', from, room: 'living-room', center: [0, 0], turn: 0 }), 'living-room', [2, 5], d.furniture, v), id).toBeTruthy();
    }
  });
  it('a style is written with just what changes', () => {
    const r = apply(e, [{ id: 'x', name: 'X', base: 'current', worktops: { all: 'marble' }, fronts: { kitchen: 'walnut-veneer' } }], d, inWhite('x'));
    expect(r.style.rooms.kitchen).toMatchObject({ worktop: 'marble', fronts: 'walnut-veneer' });
    expect(r.style.rooms.bedroom.floor).toBe(e.rooms.bedroom.floor);
  });
});

describe('the designs every home has', () => {
  const [current, empty] = builtIn(SPACES.home);
  const seen = (goes: Variant) => apply(e, derived, d, goes, proposals);
  it('today’s says its day, and shows the home as it is', () => {
    expect([current.id, empty.id]).toEqual(['current-whole', 'empty']);
    expect(current.name).toMatch(/2026/);
    // It is the same of the garage, and each floor has a part
    expect(builtIn(SPACES.garage!).map((x) => [x.id, x.name])).toEqual([current, empty].map((x) => [x.id, x.name]));
    const alone = { ...SPACES.home, house: undefined };
    expect(builtIn(alone)[0].id).toBe('current');
    expect(builtIn({ ...alone, date: undefined })[0].name).toBe('Current house');
    expect(seen(current)).toEqual({ style: e, layout: d });
  });
  it('the empty one has nothing in it and all of it is cement', () => {
    const { style, layout } = seen(empty);
    const home = withFixed(v, layout);
    expect([layout.furniture, home.fixtures, home.lights.filter((l) => l.fixture)]).toEqual([[], [], []]);
    expect(home.walls).toEqual(v.walls);
    for (const [id, r] of Object.entries(style.rooms)) for (const m of [r.floor, r.wall, r.ceiling]) if (m) expect(m, id).toMatch(/^~cement/);
    expect(style.facade).toMatch(/^~cement/);
  });
  it('the empty one can be furnished and painted, and is still empty when it is read again', () => {
    const goes = sanitize({ ...empty, id: 'a', name: 'A', rooms: { study: { style: 'current' }, bedroom: { floor: { material: 'walnut' } } }, added: [{ id: 'n-1', from: 'pouf', room: 'study', center: [7, 2], turn: 0 }] }, v, d, proposals)!;
    const { style, layout } = seen(goes);
    expect(layout.furniture.map((m) => m.id)).toEqual(['n-1']);
    expect(style.rooms.study).toEqual(e.rooms.study);
    expect([style.rooms.bedroom.floor, style.rooms.bedroom.wall]).toEqual(['walnut', '~cement']);
    expect(sanitize(structuredClone(goes), v, d, proposals)).toEqual(goes);
  });
  it('a proposal, or today’s layout, brings the furniture back', () => {
    for (const f of [(g: Variant) => withoutProposals(g, v, d, proposals), (g: Variant) => toggleProposal(g, 'study-guests', v, d, proposals)]) {
      const goes = structuredClone(empty);
      f(goes);
      expect(seen(goes).layout.furniture.length).toBeGreaterThan(5);
    }
  });
  it('cement in one room leaves the others alone', () => {
    const { style } = seen({ ...inWhite('dusk'), rooms: { study: { style: CEMENT } } });
    expect(style.rooms.study.wall).toBe('~cement');
    const { study: _, ...others } = style.rooms;
    const { study: _s, ...before } = seen(inWhite('dusk')).style.rooms;
    expect(others).toEqual(before);
  });
  it('goes back to today’s finishes, with what was chosen one by one', () => {
    const palette = PALETTES[0].id;
    const chosen = { bedroom: { floor: { material: 'walnut' } } };
    for (const [goes, look] of [[inWhite('dusk'), 'style'], [{ ...inWhite(), palette }, 'style'], [inWhite(CEMENT), 'cement'], [{ ...inWhite(), rooms: { study: { style: 'dusk' } } }, 'style']] as const) {
      const v: Variant = structuredClone({ ...goes, rooms: { ...goes.rooms, ...chosen }, furniture: { sofa: { color: '#112233' } } });
      expect(oldLook(v, derived)).toBe(look);
      asToday(v);
      expect(oldLook(v, derived)).toBeUndefined();
      expect(seen(v)).toEqual(seen({ ...inWhite(), rooms: chosen, furniture: { sofa: { color: '#112233' } } }));
    }
    expect(oldLook(inWhite(), derived)).toBeUndefined();
    // One that is no longer in the files of the home changes nothing
    expect(oldLook(inWhite('gone'), derived)).toBeUndefined();
  });
  it('goes back to today’s finishes in one room only', () => {
    for (const goes of [inWhite('dusk'), { ...inWhite(), palette: PALETTES[0].id }, { ...inWhite(), rooms: { study: { style: CEMENT }, bedroom: { style: 'dusk' } } }] as Variant[]) {
      const before = seen(goes).style.rooms;
      expect(oldLook(goes, derived, 'study')).toBeTruthy();
      asToday(goes, 'study');
      expect(oldLook(goes, derived, 'study')).toBeUndefined();
      expect(oldLook(goes, derived)).toBe('style');
      expect(seen(goes).style.rooms).toEqual({ ...before, study: e.rooms.study });
    }
  });
  it('a design is the same whatever its name or the order it was written in', () => {
    const a: Variant = { ...inWhite(), rooms: { study: {} }, furniture: { bed: { color: '#112233', turn: 90 } } };
    expect(sameDesign(a, { ...inWhite(), id: 'x', name: 'X', locked: true, furniture: { bed: { turn: 90, color: '#112233' }, sofa: {} } })).toBe(true);
    expect(sameDesign(a, inWhite())).toBe(false);
    expect(sameDesign(current, empty)).toBe(false);
  });
});

describe('proposals', () => {
  it('fit alone and together, and everywhere can be reached', () => {
    const ids = proposals.map((p) => p.id);
    const together = [ids, [...ids].reverse()].map((list) => combinable(list, v, d, proposals));
    expect(together.map((list) => list.length)).toEqual([3, 3]);
    for (const x of [d, ...proposals.map((p) => unfold(d, p)), ...together.map((list) => unfold(d, ...proposals.filter((p) => list.includes(p.id))))]) {
      const r = assess(v, x);
      expect(r.problems, x.id).toEqual({});
      for (const q of r.trips) expect(q.metres, `${x.id}: ${q.name}`).not.toBeNull();
    }
  }, 20000);
  it('of two for the same room, the last one chosen replaces the other', () => {
    const goes: Variant = { ...inWhite(), id: 'a', name: 'b' };
    for (const [first, second] of [['kitchen-bar', 'kitchen-island'], ['study-guests', 'study-bedroom']]) {
      goes.proposals = [];
      toggleProposal(goes, first, v, d, proposals);
      toggleProposal(goes, second, v, d, proposals);
      expect(goes.proposals).toEqual([second]);
    }
  });
  it('one is put in and taken out, and what was moved and is not in the way stays', () => {
    const goes: Variant = { ...inWhite(), id: 'a', name: 'b', furniture: { bed: { color: '#112233' } } };
    toggleProposal(goes, 'study-guests', v, d, proposals);
    expect(goes.proposals).toEqual(['study-guests']);
    toggleProposal(goes, 'study-guests', v, d, proposals);
    expect(goes.proposals).toEqual([]);
    expect(goes.furniture.bed).toEqual({ color: '#112233' });
  });
});

describe('finishes on the pieces', () => {
  const chosen = new THREE.MeshStandardMaterial({ color: '#123456' });
  const uses = (g: THREE.Object3D) => {
    let n = 0;
    g.traverse((o) => void (o instanceof THREE.Mesh && o.material === chosen && n++));
    return n;
  };
  it.each(['fronts', 'worktop'] as const)('everything that says it has %s changes them', (s) => {
    for (const q of v.fixtures) expect(uses(equip([q], () => ({ [s]: chosen }))) > 0, q.id).toBe(withPiece(s, [q]).length > 0);
  });
  it('furniture that takes a material is refaced, and only in its main colour', () => {
    for (const t of FINISHABLE) expect(FURNITURE[t], t).toBeDefined();
    const g = new THREE.Group();
    const [own, other] = [new THREE.Mesh(new THREE.BoxGeometry(), mat('#abcdef')), new THREE.Mesh(new THREE.BoxGeometry(), mat('#1d1e20'))];
    g.add(own, other);
    reface(g, { id: 'm', name: 'M', type: 'table', room: 'living-room', center: [0, 0], size: [1, 1, 1], turn: 0, color: '#abcdef', finish: 'matte-lacquer' } as Furniture);
    expect(own.material.roughness).toBe(0.75);
    expect(other.material).toBe(mat('#1d1e20'));
  });
  it('the grain runs along the long side of each board', () => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2, 0.02));
    projectOnto(o);
    const uv = o.geometry.getAttribute('uv');
    const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(2);
  });
});

describe('doors and light', () => {
  const door = v.walls.flatMap((w) => w.openings ?? []).find((o) => o.id === 'p-study')!;
  it('an open door lets you through and a closed one does not', () => {
    const goes = (closed: string[]) => route([8.4, 3.3], [8.4, 4.8], obstacles(v, d, true, true, new Set(closed)), v) !== null;
    expect([goes([]), goes([door.id])]).toEqual([true, false]);
  });
  it('the living room gets far more daylight than the hallway, and outside it is full', () => {
    const map = dayMap(v);
    const light = blendDay(map, map.windows.map(() => 1));
    expect(dayAt(map, light, [2, 6.8])).toBeGreaterThan(2 * dayAt(map, light, [7.6, 4.8]));
    expect(dayAt(map, light, [2, 9.8])).toBe(1);
  });
  it('the seasons are those of its hemisphere, and the time is that of the house', () => {
    const north = seasonDay({ ...v.site, latitude: 45 }, 'summer');
    const south = seasonDay({ ...v.site, latitude: -35 }, 'summer');
    expect(JSON.stringify(north)).not.toBe(JSON.stringify(south));
    expect(JSON.stringify(inHouse({ ...v.site, timeZone: 'Asia/Tokyo' }, new Date('2026-01-01T00:00:00Z')))).not.toBe(JSON.stringify(inHouse({ ...v.site, timeZone: 'America/New_York' }, new Date('2026-01-01T00:00:00Z'))));
  });
});

describe('what collides', () => {
  const [now] = builtIn(SPACES.home);
  const on = (goes: Variant, known: Variant[] = [now]) => clashes(goes, known, v, d, proposals);
  const a = d.furniture.find((m) => m.type === 'round-table' && m.room !== 'terrace')!;
  const b = d.furniture.find((m) => m.type === 'bed')!;
  const over: Variant = { ...structuredClone(now), furniture: { ...now.furniture, [a.id]: { ...now.furniture[a.id], center: b.center, room: b.room } } };
  it('nothing in the home as it is', () => expect(on(now).size).toBe(0));
  it('says both things that are one on another', () => {
    expect([...on(over).keys()]).toEqual(expect.arrayContaining([a.id, b.id]));
  });
  it('what was already like that does not count', () => expect(on(over, [now, over]).size).toBe(0));
});
