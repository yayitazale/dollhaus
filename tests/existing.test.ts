import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { onGlass } from '../src/curtains';
import { PINNED, driving, problems } from '../src/fitting';
import { SPACES, type Space } from '../src/spaces';
import { existing } from '../src/existing';
import { findSpot } from '../src/wall';
import type { Furniture, CatalogPiece } from '../src/types';

const series = [...catalog.furniture, ...catalog.pictures] as unknown as CatalogPiece[];

describe('what is in the house is in its catalogue', () => {
  const house = SPACES;
  const theirs = existing(house, series);
  const all = [...theirs, ...series];
  const spaces = Object.values(house) as Space[];

  it('everything is there but what is built in', () => {
    for (const e of spaces)
      for (const m of e.layout.furniture) {
        const here = all.some((p) => p.type === m.type && p.color === m.color && (onGlass(m) || String(p.size) === String(m.size)) && String(p.colors) === String(m.colors) && p.leaf === m.leaf);
        expect(here, m.id).toBe(!PINNED.has(m.type));
      }
  });
  it('each piece has its id and a name that tells it apart', () => {
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    const names = theirs.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const p of series) expect(names).not.toContain(p.name);
  });
  it('a retired item is still in the catalogue', () => {
    const e = house.home;
    const [m, ...furniture] = e.layout.furniture;
    const without = { ...house, home: { ...e, layout: { ...e.layout, furniture, retired: [...(e.layout.retired ?? []), m] } } };
    expect(existing(without, series).map((p) => p.id).sort()).toEqual(theirs.map((p) => p.id).sort());
  });
  it.each(theirs.map((p) => [p.id, p] as const))('can be added to an empty room: %s', (id, p) => {
    const { data: v } = id.startsWith('garage-') ? house.garage! : house.home;
    const m = { ...p, room: v.rooms[0].id, center: [0, 0], turn: 0 } as unknown as Furniture;
    const s = findSpot(m, m.room, v.rooms[0].view.lookAt, [], v)!;
    expect(s).toBeTruthy();
    expect(problems(s, [], v)).toEqual([]);
    if (driving(s) === 'wall') expect(s.y).toBeGreaterThan(0);
  });
});
