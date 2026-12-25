import { describe, expect, it } from 'vitest';
import { readData } from '../server/house.mjs';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import type { Data } from '../src/data';
import { verticalFaces } from '../src/geometry';
import { blendDay, dayMap, lightBeyond } from '../src/lights';

const homeOf = async (name: string) => ((await readData({ house: folderOf(name), libraries: [LIBRARY] })) as Data).spaces.home.data;

describe.each(['sample', 'curved-walls'])('the walls of %s', async (name) => {
  const home = await homeOf(name);
  it('no light of the other rooms gets into the walls of a room', () => {
    const map = dayMap(home);
    const day = blendDay(map, map.windows.map(() => 1));
    for (const b of map.beyond!) {
      const own = b.own.map((i) => day[i]);
      const [low, high] = [Math.min(...own), Math.max(...own)];
      const light = lightBeyond(b, day);
      for (const i of b.cells) {
        expect(light[i]).toBeGreaterThanOrEqual(low - 1e-5);
        expect(light[i]).toBeLessThanOrEqual(high + 1e-5);
      }
    }
  });
  it('have no hidden side of an opening behind what is over it or under it', () => {
    const jambs = verticalFaces(home).filter((f) => f.finish === 'jamb');
    expect(jambs.length).toBeGreaterThan(0);
    const openings = home.walls.flatMap((m) => m.openings ?? []);
    for (const f of jambs) expect(openings.some((h) => [h.from, h.to].some((u) => Math.abs(u - f.pos) < 0.001) && f.y0 === h.sill && f.y1 === h.lintel)).toBe(true);
  });
});
