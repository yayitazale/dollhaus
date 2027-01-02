import { describe, expect, it } from 'vitest';
import { checkHouse } from '../src/check';
import type { Data } from '../src/data';
import { withFixed } from '../src/fixture-changes';
import { problems } from '../src/fitting';
import { area, fromRect } from '../src/geometry';
import { ceilingAt } from '../src/roofs';
import { linkFloors, type Spaces } from '../src/spaces';
import type { Furniture, Home } from '../src/types';
import { openRooms, voidRects } from '../src/voids';
import { obstacles } from '../src/walk';
import { readData } from '../server/house.mjs';
import { folderOf, LIBRARY } from '../scripts/folders.mjs';

const data = (await readData({ house: folderOf('double-height'), libraries: [LIBRARY] })) as Data;
const spaces = linkFloors(data.spaces as Spaces);
const [ground, upper] = [spaces.home.data as Home, spaces['first-floor'].data as Home];
const files = { home: { data: 'ground-floor.json' }, 'first-floor': { data: 'first-floor.json' } };
/** What the checker says of the house with a change in one of its plans */
const wrong = (floor: 'home' | 'first-floor', change: (v: Home) => void) => {
  const copy = structuredClone(data.spaces) as Spaces;
  change(copy[floor].data);
  return checkHouse({ spaces: copy }, files).map((m) => m.what);
};

describe('double heights', () => {
  it('leave a hole in the floor above, and take the ceiling off the one below', () => {
    expect(openRooms(upper).map((z) => z.id)).toEqual(['living-void']);
    expect(voidRects(upper).reduce((t, q) => t + area(fromRect(q)), 0)).toBeCloseTo(21.06);
    expect(upper.below).toMatchObject({ rise: 2.8 });
    expect(upper.below!.walls).toBeCloseTo(0.3);
    expect(ground.openAbove).toEqual([{ rect: [3.8, 0.3, 7.7, 5.7], ceiling: 5.3 }]);
    expect(ceilingAt(ground, 'living-room', [5.6, 3])).toBeCloseTo(5.3);
    expect(ceilingAt(ground, 'living-room', [2, 3])).toBeCloseTo(2.5);
  });

  it('cannot be walked into, and only take what hangs or goes on a wall', () => {
    expect(obstacles(upper, null)).toEqual(expect.arrayContaining(voidRects(upper)));
    const item = (q: Partial<Furniture>): Furniture => ({ id: 'x', name: 'x', type: 'armchair', room: 'living-void', center: [5.6, 3], size: [0.7, 0.7, 0.8], turn: 0, ...q });
    expect(problems(item({}), [], upper)).toContain('there is no floor there');
    expect(problems(item({ type: 'picture', center: [7.685, 3], size: [1, 0.03, 0.7], turn: 270, y: 1 }), [], upper)).toEqual([]);
  });

  it('stay open when the building work of the floor changes its walls', () => {
    const more = withFixed(upper, { fixtures: { walls: { new: { rect: [0.3, 3, 3.8, 3.1] } } } });
    expect(openRooms(more).map((z) => z.id)).toEqual(['living-void']);
    expect(more.rooms.length).toBe(upper.rooms.length + 1);
  });

  it('are checked: they need rooms under all of them, and nobody comes in through one', () => {
    expect(wrong('home', (v) => (v.rooms[0].openBelow = true))).toContainEqual(expect.stringContaining('needs a floor below'));
    expect(wrong('first-floor', (v) => (v.rooms[1].polygon = [[3.8, 0.3], [9, 0.3], [9, 5.7], [3.8, 5.7]]))).toContainEqual(expect.stringContaining('over rooms of “home”'));
    expect(wrong('first-floor', (v) => (v.entrance = 'living-void'))).toContainEqual(expect.stringContaining('has no floor'));
  });
});
