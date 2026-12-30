import { keepImages } from '../src/own-images';
import { describe, expect, it } from 'vitest';
import catalog from './catalog';
import { problems, withLoad } from '../src/fitting';
import { snapped, tryOut } from '../src/move';
import { bordersOf, FRAME, hung, isLeaning, leaned, leanOf, standing } from '../src/pictures';
import { measuresOf, resize } from '../src/resize';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { inWhite, sanitize } from '../src/variant';
import { findSpot } from '../src/wall';

const { data: home, layout } = SPACES.home;
const v = { ...home, fixtures: [] } as Home;
const room = 'living-room';
const of = (id: string) => ({ ...[...catalog.furniture, ...catalog.pictures].find((p) => p.id === id)!, room, center: [0, 0] as Point, turn: 0 }) as unknown as Furniture;
const picture = findSpot(of('hills'), room, [3, 3], [], v)!;
const board = catalog.furniture.find((p) => p.type === 'sideboard')!.id;
/** A sideboard with its back against the wall of the picture, and its middle under it */
const under = (() => {
  const s = findSpot(of(board), room, picture.center, [], v)!;
  return s;
})();
const over = hung({ ...picture, turn: under.turn, center: under.center, y: 1.2 });
const onWall = (m: Furniture, back: Furniture) => {
  // The same wall as the back of the sideboard
  const a = (back.turn * Math.PI) / 180;
  const k = (m.size[1] - back.size[1]) / 2;
  return { ...m, center: [back.center[0] + Math.sin(a) * k, back.center[1] + Math.cos(a) * k] as Point };
};
const above = onWall(over, under);

describe('pictures', () => {
  it('near the floor or the top of the furniture under it, it stands there; higher, it hangs', () => {
    const top = under.size[2];
    const on = standing({ ...above, y: top + 0.05 }, [under], v);
    expect(isLeaning(on)).toBe(true);
    expect(on.y).toBeCloseTo(top);
    expect(problems(on, [under, on], v)).toEqual([]);
    expect(standing({ ...above, y: top + 0.4 }, [under], v)).toMatchObject({ leans: false, y: top + 0.4 });
    expect(standing({ ...above, y: 0.1 }, [], v)).toMatchObject({ leans: true, y: 0 });
  });
  it('leans some degrees, less if it is tall, and its back does not leave the wall', () => {
    const a = leaned(picture, [], v);
    expect((leanOf(a) * 180) / Math.PI).toBeCloseTo(8, 0);
    expect(leanOf(leaned({ ...picture, size: [1, 0.03, 2] }, [], v))).toBeLessThan(leanOf(a));
    expect(hung(a).center[0]).toBeCloseTo(picture.center[0]);
    expect(hung(a).center[1]).toBeCloseTo(picture.center[1]);
  });
  it('goes with the furniture it stands on, and complains without it or without a wall', () => {
    const on = leaned(above, [under], v);
    expect(withLoad(under, [under, on])).toHaveLength(2);
    expect(problems(on, [on], v)).toContain('there is nothing under it there');
    const a = (on.turn * Math.PI) / 180;
    const away = { ...on, y: 0, center: [on.center[0] + Math.sin(a), on.center[1] + Math.cos(a)] as Point };
    expect(problems(away, [away], v)).toContain('it has no wall to lean against');
    // Taken along its wall, it comes down to the floor
    expect(tryOut(on, { ...on, center: picture.center, turn: picture.turn }, [on], v).movedOnes[0].y).toBe(0);
    expect(snapped(on, on, [under, on], v)).toBe(on);
  });
  it('its frame and its mount always leave something to be seen', () => {
    expect(bordersOf(picture)).toEqual({ frame: FRAME.usual, mount: 0 });
    expect(bordersOf({ ...picture, frameWidth: 0, mountWidth: 0.05 })).toEqual({ frame: 0, mount: 0.05 });
    const small = bordersOf({ ...picture, size: [0.1, 0.03, 0.1], frameWidth: 0.1, mountWidth: 0.25 });
    expect(2 * (small.frame + small.mount)).toBeCloseTo(0.06);
  });
  it('it is given a width and a height, and hung it keeps its middle', () => {
    expect(measuresOf(picture)!.limits).toEqual([[0.1, 2.5], null, [0.1, 2.5]]);
    const r = resize(picture, [picture.size[0], 0.03, picture.size[2] + 0.2], [picture], v).movedOnes[0];
    expect(r.y).toBeCloseTo(picture.y! - 0.1);
    const low = leaned(picture, [], v);
    const s = resize(low, [low.size[0], low.size[1], 1.2], [low], v).movedOnes[0];
    expect(s.y).toBe(0);
    expect(s.size[1]).toBeGreaterThan(low.size[1]);
  });
  it('a saved design keeps what is done to one, and nothing strange', () => {
    const m = layout.furniture.find((q) => q.type === 'picture')!;
    const image = 'data:image/jpeg;base64,AAAA';
    const saved = (x: Partial<Furniture>) => sanitize({ ...inWhite(), id: 'x', name: 'x', furniture: { [m.id]: x } }, home, layout)!.furniture[m.id];
    expect(saved({ frameWidth: 0, mountWidth: 0.05, mount: '#ffffff', leans: true, image })).toEqual({ frameWidth: 0, mountWidth: 0.05, mount: '#ffffff', leans: true, image });
    const file = `${'0a'.repeat(32)}.jpg`;
    expect(saved({ image: file })).toEqual({ image: file });
    expect(saved({ image: `../${file}` })).toEqual({});
    expect(saved({ frameWidth: 3, mountWidth: 'x', leans: 1, image: 'https://example.com/a.jpg' } as Partial<Furniture>)).toEqual({});
  });
});

describe('images of their own', () => {
  const image = 'data:image/jpeg;base64,AAAA';
  const file = `${'0a'.repeat(32)}.jpg`;
  const design = { floors: { home: { added: [{ id: 'n-1', image }], furniture: { a: { image }, b: { image: file } } } }, pieces: { 'mine/a': { image } } };
  it('a design from a file leaves its images in the server, each one once, and those of its pieces as they are', async () => {
    const sent: Blob[] = [];
    const r = await keepImages(design, async (b) => (sent.push(b), file));
    expect(sent.map((b) => [b.type, b.size])).toEqual([['image/jpeg', 3]]);
    expect(r).toEqual({ floors: { home: { added: [{ id: 'n-1', image: file }], furniture: { a: { image: file }, b: { image: file } } } }, pieces: { 'mine/a': { image } } });
  });
  it('without a server they go on inside, and what is not a design does not matter', async () => {
    expect(await keepImages(design)).toEqual(design);
    expect(await keepImages(null)).toBe(null);
    expect(await keepImages({ image: 'https://example.com/a.jpg' }, async () => file)).toEqual({ image: 'https://example.com/a.jpg' });
  });
  it('if one cannot be kept, it is known', () => expect(keepImages(design, () => Promise.reject(new Error('No')))).rejects.toThrow('No'));
});
