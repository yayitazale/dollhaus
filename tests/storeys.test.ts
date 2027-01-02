import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { wholeFiles } from '../server/floors.mjs';
import { readData } from '../server/house.mjs';
import { spacesAfter } from '../server/outside.mjs';
import { changeFor, restorable } from '../server/storeys.mjs';
import { checkHouse } from '../src/check';
import type { Data } from '../src/data';
import { allOf, floorsOf, linkFloors, type Spaces } from '../src/spaces';
import { planOfNewFloor, stairsAt, wrongStairs } from '../src/storeys';
import type { Fixture } from '../src/types';

const read = async (house: string) => ((await readData({ house: folderOf(house), libraries: [LIBRARY] })) as Data).spaces;
const sample = await read('sample');
const two = await read('two-floors');
const attic = await read('attic');
const villa = ((await readData({ house: resolve('tests/houses/villa-garage'), libraries: [LIBRARY] })) as Data).spaces;

type Change = Record<string, unknown>;
/** The house with one more change, as the server would keep it */
function after(spaces: Spaces, list: Change[], asked: Change) {
  const x = changeFor(spacesAfter(spaces, list) as never, list as never, asked) as Change;
  if (x.why) throw new Error(String(x.why));
  const next = [...list, x];
  return { list: next, spaces: spacesAfter(spaces, next as never) as unknown as Spaces };
}
const asked = (spaces: Spaces, where: 'above' | 'below', name = 'New floor') => {
  const floors = floorsOf(linkFloors(spaces));
  return { floor: 'add', where, name, clearHeight: 2.5, slab: 0.3, data: planOfNewFloor((where === 'above' ? floors.at(-1)! : floors[0]).data, where, name) };
};
/** What the checker says of a house that it did not say before, besides that nothing gets to a floor with no stairs */
const newFaults = (before: Spaces, now: Spaces) => {
  const of = (spaces: Spaces) => checkHouse({ spaces, catalog: { furniture: [], pictures: [] } } as never, Object.fromEntries(Object.keys(spaces).map((id) => [id, { data: `${id}.json`, style: 'style', layout: 'layout' }]))).map((p) => p.what);
  const old = new Set(of(before));
  return of(now).filter((p) => !old.has(p) && !p.startsWith('there is no way in'));
};

describe('a floor that is added', () => {
  it('goes over the last one, with its outer walls, its windows and one room', () => {
    const { spaces } = after(sample, [], asked(sample, 'above'));
    const e = spaces['floor-1'];
    expect(e.elevation).toBe(sample.home.data.clearHeight + 0.3);
    expect(e.data.rooms.map((z) => [z.id, z.name, z.ceiling])).toEqual([['floor-1-room-1', 'New floor', 2.5]]);
    expect(e.data.walls.every((m) => m.id.startsWith('floor-1-') && m.type !== 'partition')).toBe(true);
    const openings = e.data.walls.flatMap((m) => m.openings ?? []);
    expect(openings.length).toBeGreaterThan(0);
    expect(openings.every((h) => h.type === 'window' && h.lintel <= 2.45)).toBe(true);
    expect(e.data.fixtures).toEqual([]);
    expect(floorsOf(spaces).map((x) => x.id)).toEqual(['home', 'floor-1']);
    // The garage on its own is no floor, and the home is now of several
    expect(allOf(linkFloors(spaces)).every((x) => x.house)).toBe(true);
    expect(newFaults(sample, spaces)).toEqual([]);
  }, 60_000);
  it('has one room where the one beside it had several', () => {
    // An inner wall that ends right at the face of another one is no outer wall
    expect(after(villa, [], asked(villa, 'above')).spaces['floor-1'].data.rooms.length).toBe(1);
  });
  it('under the first one is under the ground, with nothing to open', () => {
    const { spaces } = after(sample, [], asked(sample, 'below', 'Basement'));
    const e = spaces['floor-1'];
    expect([e.elevation, e.data.underground, e.data.walls.flatMap((m) => m.openings ?? []).length]).toEqual([-2.8, true, 0]);
    expect(floorsOf(spaces).map((x) => x.id)).toEqual(['floor-1', 'home']);
    expect(newFaults(sample, spaces)).toEqual([]);
  }, 60_000);
  it('has the designs of before as they were, with the new floor empty', () => {
    const { spaces } = after(sample, [], asked(sample, 'above'));
    const files = wholeFiles([{ id: 'current', name: 'Current', style: 'current', proposals: [], rooms: {}, furniture: { desk: { center: [1, 1] } } }], allOf(linkFloors(spaces)));
    expect(files).toMatchObject([{ id: 'current-whole', space: 'whole', floors: { home: { furniture: { desk: { center: [1, 1] } } } } }]);
  });
  it('takes the roof up with it', () => {
    const { spaces } = after(attic, [], asked(attic, 'above'));
    const [old, e] = [spaces.attic, spaces['floor-1']];
    expect(old.data.pitchedRoofs).toBeUndefined();
    // The rooms under the slope are now the new ones, and those below have a flat ceiling
    expect(old.data.clearHeight).toBeLessThan(attic.attic.data.clearHeight);
    expect(e.data.pitchedRoofs).toEqual(attic.attic.data.pitchedRoofs);
    expect(e.data.clearHeight).toBe(attic.attic.data.pitchedRoofs![0].ridge);
    expect(e.elevation).toBeCloseTo(attic.attic.elevation! + old.data.clearHeight + 0.3);
  });
  it('has to be of some height, and have a name', () => {
    const x = asked(sample, 'above');
    for (const [more, why] of [[{ name: ' ' }, 'name'], [{ clearHeight: 1 }, 'height'], [{ slab: 2 }, 'height'], [{ data: { rooms: [] } }, 'plan']] as const) {
      expect(changeFor(sample as never, [], { ...x, ...more })).toEqual({ why });
    }
  });
});

describe('a floor that is taken away', () => {
  it('takes the stairs that got to it, and the roof comes down', () => {
    const { spaces } = after(two, [], { floor: 'remove', id: 'first-floor' });
    expect(Object.keys(spaces)).toEqual(['home']);
    expect(spaces.home.data.fixtures.filter((q) => q.type === 'stairs')).toEqual([]);
    expect(spaces.home.proposals.flatMap((p) => p.fixtures?.added ?? []).filter((q) => q.type === 'stairs')).toEqual([]);
    const roofed = after(attic, [], { floor: 'remove', id: 'attic' }).spaces.home.data;
    expect(roofed.pitchedRoofs![0].eaves).toBe(roofed.clearHeight);
    expect(roofed.pitchedRoofs![0].skylights).toBeUndefined();
  });
  it('cannot be the one you arrive at', () => {
    expect(changeFor(two as never, [], { floor: 'remove', id: 'home' })).toEqual({ why: 'home' });
  });
  it('from between two brings the one over it down', () => {
    const one = after(two, [], asked(two, 'above'));
    const { spaces } = after(two, one.list, { floor: 'remove', id: 'first-floor' });
    // It takes the place of the one that is gone
    expect(spaces['floor-1'].elevation).toBeCloseTo(two['first-floor'].elevation!);
  });
  it('can be put back while nothing else has changed', () => {
    const gone = after(two, [], { floor: 'remove', id: 'first-floor' });
    const back = after(two, gone.list, { floor: 'restore' });
    expect(back.spaces).toEqual(two);
    expect(restorable(back.list as never)).toBe(-1);
    const renamed = after(two, gone.list, { floor: 'rename', id: 'home', name: 'Downstairs' });
    expect(restorable(renamed.list as never)).toBe(0);
    const more = after(two, gone.list, asked(gone.spaces, 'above'));
    expect(changeFor(more.spaces as never, more.list as never, { floor: 'restore' })).toEqual({ why: 'late' });
    // Its name is not given to another one
    expect(changeFor(more.spaces as never, more.list as never, asked(more.spaces, 'above'))).toMatchObject({ id: 'floor-2' });
  });
});

describe('stairs between two floors', () => {
  it('go where they fit, and open their hole above', () => {
    const added = after(sample, [], asked(sample, 'above'));
    const linked = linkFloors(added.spaces);
    const rise = linked['floor-1'].elevation!;
    const zone = linked.home.data.rooms.reduce((a, b) => (b.surface > a.surface ? b : a));
    const [x0, z0] = zone.polygon[0];
    let found: Fixture | null = null;
    for (let x = x0 + 0.5; x < x0 + 6 && !found; x += 0.25) {
      for (let z = z0 + 1; z < z0 + 6 && !found; z += 0.25) {
        for (const front of ['S', 'N', 'E', 'W'] as const) {
          const q = { id: 'stairs', type: 'stairs', room: '', rect: stairsAt(linked.home, [x, z], 'u', front, rise), front, rise, shape: 'u' } as Fixture;
          if (!wrongStairs(linked.home, linked['floor-1'], q)) found = q;
        }
      }
    }
    expect(found).not.toBeNull();
    const done = after(sample, added.list, { floor: 'stairs', id: 'home', stairs: found });
    const now = linkFloors(done.spaces);
    expect(now.home.data.fixtures.find((q) => q.type === 'stairs')).toMatchObject({ id: 'stairs-1', rise, shape: 'u' });
    expect(now['floor-1'].data.fixtures.map((q) => q.type)).toEqual(['stairwell']);
  });
  it('have to be in a room, and go up to some floor', () => {
    const stairs = { rect: [20, 20, 21, 24], front: 'S' };
    const { spaces, list } = after(sample, [], asked(sample, 'above'));
    expect(changeFor(spaces as never, list as never, { floor: 'stairs', id: 'home', stairs })).toEqual({ why: 'stairs' });
    expect(changeFor(spaces as never, list as never, { floor: 'stairs', id: 'floor-1', stairs })).toEqual({ why: 'floor' });
  });
});
