import { describe, expect, it } from 'vitest';
import { checkHouse } from '../src/check';
import type { Data } from '../src/data';
import { underCeiling, problems } from '../src/fitting';
import { floorAt, levelEdges, lifted, seenFrom } from '../src/levels';
import { linkFloors, type Spaces } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { obstacles, walk } from '../src/walk';
import { editWalls } from '../src/walls';
import { readData } from '../server/house.mjs';
import { folderOf, LIBRARY } from '../scripts/folders.mjs';

const data = (await readData({ house: folderOf('split-level'), libraries: [LIBRARY] })) as Data;
const home = linkFloors(data.spaces as Spaces).home.data as Home;
/** What the checker says of the house with a change in its plan */
const wrong = (change: (v: Home) => void) => {
  const spaces = structuredClone(data.spaces) as Spaces;
  change(spaces.home.data);
  return checkHouse({ spaces: linkFloors(spaces) }, { home: { data: 'home.json' } }).map((m) => m.what).join('\n');
};
const piece = (room: string, center: Point, y = 0, height = 1): Furniture => ({ id: 'new', name: 'New', type: 'side-table', room, center, size: [0.4, 0.4, height], turn: 0, y });
/** Walks in a straight line, a little at a time */
const from = (p: Point, to: Point) => {
  const taken = obstacles(home, null);
  const [dx, dz] = [(to[0] - p[0]) / 100, (to[1] - p[1]) / 100];
  for (let i = 0; i < 100; i++) p = walk(p, dx, dz, taken);
  return p;
};

describe('split levels', () => {
  it('finds where a floor ends in the air', () => {
    expect(levelEdges(home).map((e) => [e.low, e.high, e.normal])).toEqual([
      [-0.36, 0, [-1, 0]],
      [0, 0.54, [0, 1]],
    ]);
  });

  it('lets one walk from one level to another only by the steps', () => {
    // Into the sunken living room, by its steps and not across the edge
    expect(from([4.4, 4.1], [2.5, 4.1])[0]).toBeCloseTo(2.5, 1);
    expect(from([4.4, 2.8], [2.5, 2.8])[0]).toBeGreaterThan(4);
    // Up to the raised study
    expect(from([6.8, 3.4], [6.8, 1.4])[1]).toBeCloseTo(1.4, 1);
    expect(from([5.2, 3.0], [5.2, 1.4])[1]).toBeGreaterThan(2.4);
  });

  it('knows the height of the floor, also on the steps', () => {
    expect(floorAt(home, [2, 2])).toBe(-0.36);
    expect(floorAt(home, [5, 5])).toBe(0);
    expect(floorAt(home, [5, 1])).toBe(0.54);
    expect(floorAt(home, [3.75, 4])).toBeCloseTo(-0.18);
    expect(floorAt(home, [6.8, 2.58])).toBeCloseTo(0.27);
  });

  it('measures what stands in a room from its floor', () => {
    expect(lifted(home, piece('study', [5, 1])).y).toBe(0.54);
    expect(seenFrom(home, -0.36).rooms[0]).toMatchObject({ ceiling: 3.16, level: 0 });
    // From the floor to the ceiling: 2.26 in the study and 3.16 in the living room
    expect(problems(piece('study', [5, 1], 0, 2.4), [], home)).toContain('it is too tall');
    expect(problems(piece('living-room', [2, 4], 0, 3.1), [], home)).toEqual([]);
    const lamp = { ...piece('study', [5, 1]), type: 'pendant', size: [0.4, 0.4, 0.5] as [number, number, number] };
    expect(underCeiling(lamp, home).y).toBeCloseTo(1.76);
  });

  it('accepts the example house', () => {
    expect(wrong(() => {})).toBe('');
  });

  it('only has windows in a room at another height', () => {
    expect(wrong((v) => (v.rooms[0].level = -0.36) && v.walls[3].openings!.push({ id: 'd', name: 'D', type: 'balcony-door', from: 1, to: 2, sill: 0, lintel: 2.1 }))).toContain('can only have windows');
    expect(wrong((v) => (v.walls[0].openings![1].sill = 0.3))).toContain('is below the floor of “study”');
  });

  it('says what is wrong with steps and heights', () => {
    expect(wrong((v) => (v.fixtures[1].rect = [6.2, 2.3, 7.4, 2.45]))).toContain('at least');
    expect(wrong((v) => (v.fixtures[1].front = 'N'))).toContain('is not higher than');
    expect(wrong((v) => (v.rooms[2].level = 0.9))).toContain('a room needs');
    expect(wrong((v) => v.fixtures.splice(1, 1))).toContain('“study” cannot be walked to');
  });

  it('does not make one room out of two at different heights', () => {
    const walls = home.walls.filter((m) => m.id !== 'study-side');
    expect(editWalls(home, home, undefined, walls).problems).toContain('rooms at different heights cannot become one');
  });
});
