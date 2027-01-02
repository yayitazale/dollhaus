import { describe, expect, it } from 'vitest';
import { problems } from '../src/fitting';
import { area, fromRect } from '../src/geometry';
import { blendDay, dayAt, dayMap } from '../src/lights';
import { breaksWell, ceilingAt, ceilingSpan, lowParts, pieces, profile, reachOf, roofAt, shellOf, skylightsOf, slopes, topOf, usefulArea } from '../src/roofs';
import type { Data } from '../src/data';
import type { Furniture, Home, PitchedRoof, Rect } from '../src/types';
import { checkHouse } from '../src/check';
import { obstacles, walk } from '../src/walk';
import { readData } from '../server/house.mjs';
import { folderOf, LIBRARY } from '../scripts/folders.mjs';

const data = (await readData({ house: folderOf('attic'), libraries: [LIBRARY] })) as Data;
const attic = data.spaces.attic.data as Home;
const withRoofs = (...list: Partial<PitchedRoof>[]) => ({ ...attic, pitchedRoofs: list.map((r, i) => ({ id: `r${i}`, rect: [0, 0, 10, 6] as Rect, shape: 'gable' as const, eaves: 1, ridge: 4, ...r })) });
const total = (all: { outline: [number, number][] }[]) => all.reduce((t, p) => t + area(p.outline), 0);

describe('sloping roofs', () => {
  it('have the height of their lowest slope, and the highest roof wins where two meet', () => {
    const gable = withRoofs({});
    expect(roofAt(gable, [5, 3])).toBeCloseTo(4);
    expect(roofAt(gable, [5, 0])).toBeCloseTo(1);
    expect(roofAt(gable, [0, 1.5])).toBeCloseTo(2.5);
    expect(roofAt(gable, [12, 3])).toBe(Infinity);
    expect(roofAt(withRoofs({ shape: 'hip' }), [1, 3])).toBeCloseTo(2);
    expect(roofAt(withRoofs({ shape: 'shed', high: 'N' }), [1, 0])).toBeCloseTo(4);
    expect(roofAt(withRoofs({ shape: 'shed', high: 'E' }), [5, 0])).toBeCloseTo(2.5);
    expect(roofAt(withRoofs({ ridgeAt: 1 }), [5, 1])).toBeCloseTo(4);
    const cross = withRoofs({}, { rect: [3, 0, 7, 9], along: 'z' });
    expect(roofAt(cross, [5, 0])).toBeCloseTo(4);
    expect(roofAt(cross, [1, 3])).toBeCloseTo(4);
    expect(slopes(cross.pitchedRoofs[0])).toHaveLength(2);
  });

  it('can be flat, with a parapet and without eaves', () => {
    const flat: PitchedRoof = { id: 'f', rect: [0, 0, 10, 6], shape: 'flat', eaves: 2.6 };
    const v = withRoofs({ ...flat, ridge: undefined });
    expect(roofAt(v, [5, 3])).toBeCloseTo(2.6);
    expect(slopes(flat)).toHaveLength(1);
    expect(reachOf(flat)).toEqual([0, 0, 10, 6]);
    const top = (parapet?: number) => topOf(withRoofs({ ...flat, ridge: undefined, eaves: 9, parapet }));
    expect(top() - top(0)).toBeCloseTo(0.3);
  });

  it('cover the plan once, without gaps, whatever their shape', () => {
    for (const v of [withRoofs({}), withRoofs({ shape: 'hip' }), withRoofs({ shape: 'shed', high: 'W' }), withRoofs({}, { rect: [3, 0, 7, 9], along: 'z' }), withRoofs({}, { rect: [2, 0, 6, 9], along: 'z', ridge: 3 })])
      for (const top of [2.4, 9]) {
        const all = pieces(v, fromRect([-1, -1, 11, 10]), top);
        expect(total(all)).toBeCloseTo(132, 3);
        for (const { outline, slope } of all) for (const [x, z] of outline) expect(slope.y + slope.dx * x + slope.dz * z).toBeLessThan(top + 1e-6);
      }
  });

  it('leave the hole of their windows, and stick out of the walls', () => {
    const [r] = attic.pitchedRoofs!;
    const [x0, z0, x1, z1] = reachOf(r);
    expect(x0).toBeCloseTo(-0.4);
    const windows = skylightsOf(attic).reduce((t, s) => t + area(fromRect(s.rect)), 0);
    expect(total(shellOf(attic, r))).toBeCloseTo((x1 - x0) * (z1 - z0) - windows, 3);
  });

  it('cut the walls: a gable goes up to the ridge and down again', () => {
    const p = profile(withRoofs({}), 'z', 0, 0, 6, 3.5);
    expect(p.map(([a, b]) => [a, b].map((n) => Math.round(n * 100) / 100))).toEqual([[0, 2.5], [2.5, 3], [3, 3.5], [3.5, 6]]);
    expect(p[0][2]).toBeCloseTo(1, 3);
    expect(p[1][2]).toBeCloseTo(3.5, 3);
  });
});

describe('an attic', () => {
  it('has a flat ceiling where the slope is higher, and says from where to where it goes', () => {
    expect(ceilingAt(attic, 'dressing-room', [8, 3.7])).toBe(2.4);
    expect(ceilingAt(attic, 'dressing-room', [8, 0.4])).toBeLessThan(1.3);
    expect(ceilingSpan(attic, attic.rooms.find((r) => r.id === 'dressing-room')!)![1]).toBeCloseTo(2.4);
  });

  it('counts apart the area where one can stand', () => {
    const slope = 3 / 3.7;
    const strip = 0.6 / slope - 0.3;
    expect(usefulArea(attic, 'bedroom')).toBeCloseTo(3.4 * (6.8 - 2 * strip), 1);
    expect(usefulArea(data.spaces.home.data as Home, 'kitchen')).toBeNull();
    expect(lowParts(attic, 0.5)).toEqual([]);
  });

  it('is not walked where the roof is low', () => {
    const obs = obstacles(attic, null);
    let p: [number, number] = [2, 3.7];
    for (let i = 0; i < 100; i++) p = walk(p, 0, -0.05, obs);
    expect(p[1]).toBeGreaterThan(1.1);
    expect(p[1]).toBeLessThan(1.35);
  });

  it('has no room for a tall piece under the slope', () => {
    const m = { id: 'x', name: 'x', type: 'bookcase', room: 'studio', center: [5, 0.46], size: [1, 0.3, 1.9], turn: 0 } as Furniture;
    expect(problems(m, [], attic)).toContain('it is too tall');
    expect(problems({ ...m, center: [5, 2] }, [], attic)).toEqual([]);
  });

  it('gets daylight through the roof windows', () => {
    const light = (v: Home) => { const map = dayMap(v); return dayAt(map, blendDay(map, map.windows.map(() => 0)), [5.4, 1.6]); };
    expect(light(attic)).toBeGreaterThan(0.2);
    expect(light({ ...attic, pitchedRoofs: attic.pitchedRoofs!.map((r) => ({ ...r, skylights: [] })) })).toBe(0);
  });
});

describe('the checker', () => {
  const files = Object.fromEntries(Object.keys(data.spaces).map((id) => [id, { data: `${id}.json`, style: 'style', layout: 'layout' }]));
  const wrong = (change: (r: PitchedRoof, v: Home) => void) => {
    const d = structuredClone(data);
    const v = d.spaces.attic.data as Home;
    change(v.pitchedRoofs![0], v);
    return checkHouse(d, files).map((p) => p.what).join('\n');
  };
  it('is happy with the example', () => expect(wrong(() => {})).toBe(''));
  it('finds a roof that does not rest on the walls', () => {
    expect(wrong((r) => (r.rect = [-0.4, -0.4, 10, 7.8]))).toContain('outer face');
    expect(wrong((r) => (r.ridge = 0.5))).toContain('has to be above “eaves”');
    expect(wrong((_, v) => (v.clearHeight = 2.5))).toContain('has to reach the ridge');
    expect(wrong((r) => (r.shape = 'dome' as 'gable'))).toContain('gable, hip, shed, flat');
    expect(wrong((r) => delete r.ridge)).toContain('“ridge” has to be a number');
    expect(wrong((r) => Object.assign(r, { shape: 'flat', eaves: 2 }))).toContain('cannot be below “clearHeight”');
  });
  it('finds a chimney with no roof around it, or that hardly comes out', () => {
    const [x, z] = [(attic.pitchedRoofs![0].rect[0] + attic.pitchedRoofs![0].rect[2]) / 2, (attic.pitchedRoofs![0].rect[1] + attic.pitchedRoofs![0].rect[3]) / 2];
    const chimney = (rect: Rect, top: number) => wrong((_, v) => { v.chimneys = [{ id: 'stack', rect, top }]; });
    expect(chimney([x - 0.3, z - 0.3, x + 0.3, z + 0.3], topOf(attic) + 1)).toBe('');
    expect(chimney([x - 0.3, z - 0.3, x + 0.3, z + 0.3], 1)).toMatch(/hardly comes out/);
    expect(chimney([50, 50, 51, 51], 9)).toMatch(/does not come out of any/);
  });
  it('finds windows out of their place', () => {
    expect(wrong((r) => (r.skylights![0].rect = [5, 3.2, 5.8, 4.2]))).toContain('crosses the ridge');
    expect(wrong((r) => (r.skylights![0].rect = [3.4, 1.1, 4.2, 2]))).toContain('not over a single room');
    expect(wrong((_, v) => Object.assign(v.walls.find((m) => m.id === 'attic-west')!.openings![0], { from: 0.8, to: 2.4 }))).toContain('goes through the roof');
  });
  it('finds what does not fit under the slope', () => {
    expect(wrong((_, v) => (v.lights[0].points = [[8.2, 0.6]]))).toContain('below its “elevation”');
    expect(wrong((_, v) => v.fixtures.push({ id: 'w', type: 'wardrobe', room: 'bedroom', rect: [1, 0.3, 2, 0.9], front: 'S' }))).toContain('goes through the ceiling');
  });
});

describe('mansard roofs', () => {
  it('have two slopes on each side, steeper below, and meet where they break', () => {
    const mansard = withRoofs({ shape: 'hip', break: { height: 3, inset: 1 } });
    const [r] = mansard.pitchedRoofs;
    expect(slopes(r)).toHaveLength(8);
    expect(roofAt(mansard, [5, 0])).toBeCloseTo(1);
    expect(roofAt(mansard, [5, 0.5])).toBeCloseTo(2);
    expect(roofAt(mansard, [5, 1])).toBeCloseTo(3);
    expect(roofAt(mansard, [5, 2])).toBeCloseTo(3.5);
    expect(roofAt(mansard, [5, 3])).toBeCloseTo(4);
    expect(roofAt(mansard, [0.5, 3])).toBeCloseTo(2);
    expect(slopes(withRoofs({ break: { height: 3, inset: 1 } }).pitchedRoofs[0])).toHaveLength(4);
    const shed = withRoofs({ shape: 'shed', high: 'N', break: { height: 3, inset: 1 } });
    expect(roofAt(shed, [5, 5])).toBeCloseTo(3);
    expect(roofAt(shed, [5, 0])).toBeCloseTo(4);
  });

  it('can have a flat top, cover the plan once and stick out only a little', () => {
    const flat = withRoofs({ shape: 'hip', ridge: 3, break: { height: 3, inset: 1 } });
    expect(roofAt(flat, [5, 3])).toBeCloseTo(3);
    for (const v of [flat, withRoofs({ shape: 'hip', break: { height: 3, inset: 1 } }), withRoofs({ break: { height: 3, inset: 1 } })]) {
      const all = pieces(v, fromRect([-1, -1, 11, 10]), 9);
      expect(total(all)).toBeCloseTo(132, 3);
      expect(reachOf(v.pitchedRoofs[0])).toEqual([-0.1, -0.1, 10.1, 6.1]);
    }
  });

  it('are only right if they are steeper below than above', () => {
    const r = (q: Partial<PitchedRoof>) => breaksWell(withRoofs(q).pitchedRoofs[0]);
    expect(r({ break: { height: 3, inset: 1 } })).toBe(true);
    expect(r({ break: { height: 1.5, inset: 1 } })).toBe(false);
    expect(r({ break: { height: 4.5, inset: 1 } })).toBe(false);
    expect(r({ break: { height: 3, inset: 3 } })).toBe(false);
    expect(r({ shape: 'hip', rect: [0, 0, 10, 6], ridgeAt: 1, break: { height: 3, inset: 1 } })).toBe(false);
  });

  it('leave room to stand near the walls', () => {
    expect(lowParts(withRoofs({ eaves: 1, break: { height: 3, inset: 1 } }), 1.7).map((q) => q[3] - q[1]).reduce((a, b) => a + b)).toBeCloseTo(0.7);
  });
});
