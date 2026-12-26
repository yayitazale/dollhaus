import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIBRARY } from '../scripts/folders.mjs';
import { readCatalog, readPacks } from '../server/packs.mjs';
import { BASE } from '../server/pieces.mjs';
import { checkPieces } from '../src/check';
import type { CatalogPiece } from '../src/types';

interface Mistake { file: string; what: string }
const pouf = { name: 'Green pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4], color: '#5d7052' };
const card = { name: 'Mine', author: 'Me', license: 'CC0-1.0' };
let mine: string;
beforeEach(() => (mine = mkdtempSync(join(tmpdir(), 'packs-'))));
afterEach(() => rmSync(mine, { recursive: true }));
const write = (path: string, x: unknown) => {
  mkdirSync(dirname(join(mine, path)), { recursive: true });
  writeFileSync(join(mine, path), typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x));
};
/** The catalogue with what is in the folder of the test on top of the one of the program, and what is wrong in it */
async function read() {
  const mistakes: Mistake[] = [];
  const { furniture, pictures } = await readCatalog([mine, LIBRARY], (m: Mistake) => mistakes.push(m)) as Record<'furniture' | 'pictures', CatalogPiece[]>;
  return { all: [...furniture, ...pictures], ids: [...furniture, ...pictures].map((p) => p.id), said: mistakes.map((m) => `${m.file.replace(mine, '')}: ${m.what}`).join('\n') };
}
const own = await readPacks([LIBRARY]) as { id: string; pieces: CatalogPiece[]; mistakes: Mistake[] }[];

describe('the packs of the program', () => {
  it('have nothing wrong, and every piece can be drawn', () => {
    for (const p of own) expect([...p.mistakes, ...checkPieces(p.pieces)], p.id).toEqual([]);
  });
  it('do not repeat ids, and “order” has every piece of the main one', () => {
    const ids = own.flatMap((p) => p.pieces.map((q) => q.id));
    expect(new Set(ids).size).toBe(ids.length);
    const { order } = JSON.parse(readFileSync(`${LIBRARY}/packs/${BASE}/pack.json`, 'utf8'));
    expect(new Set(order).size).toBe(order.length);
    expect([...order].sort()).toEqual(own[0].pieces.map((p) => p.id).sort());
  });
  it('have a license that lets anyone share them', () => {
    for (const id of readdirSync(`${LIBRARY}/packs`)) expect(['AGPL-3.0-only', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0'], id).toContain(JSON.parse(readFileSync(`${LIBRARY}/packs/${id}/pack.json`, 'utf8')).license);
  });
});

describe('a pack of one’s own', () => {
  it('adds up, with its name in front, in the order it says and then by name', async () => {
    write('packs/mine/pack.json', { ...card, order: ['z'] });
    for (const id of ['z', 'b', 'pouf']) write(`packs/mine/pieces/${id}.json`, pouf);
    const { ids, said } = await read();
    expect(said).toBe('');
    expect(ids.filter((id) => id.startsWith('mine/'))).toEqual(['mine/z', 'mine/b', 'mine/pouf']);
    expect(ids).toEqual(expect.arrayContaining(own[0].pieces.map((p) => p.id)));
  });
  it('brings its pictures', async () => {
    write('packs/mine/pack.json', card);
    write('packs/mine/pieces/sheet.json', { name: 'Sheet', type: 'picture', size: [0.5, 0.03, 0.7], frame: '#1b1b1b', image: 'sheet.jpg', credit: 'Me (CC0)' });
    write('packs/mine/pictures/sheet.jpg', Buffer.from('photo'));
    expect((await read()).all.find((p) => p.id === 'mine/sheet')!.image).toBe(`data:image/jpeg;base64,${Buffer.from('photo').toString('base64')}`);
  });
  it('with a wrong piece, the rest stay', async () => {
    write('packs/mine/pack.json', card);
    write('packs/mine/pieces/good.json', pouf);
    const sheet = { name: 'Sheet', type: 'picture', size: [0.5, 0.03, 0.7], credit: 'Me' };
    const bad: [string, unknown, string][] = [
      ['a', '{', 'JSON'], ['b', [], 'object'], ['c', { ...pouf, name: '' }, '“name”'], ['d', { ...pouf, size: [50, 50, 40] }, 'metres'], ['e', { ...pouf, id: 'x' }, 'name of the file'],
      ['f', { ...pouf, center: [1, 1] }, 'belongs to a design'], ['g', { ...pouf, image: 'https://example.com/a.jpg' }, 'only a “picture”'], ['h', { ...sheet, image: '../../a.jpg' }, '.jpg of the folder'],
      ['i', { ...sheet, image: 'none.jpg' }, 'there is no “none.jpg”'], ['j', { ...sheet, image: 'big.jpg' }, 'the most is 500'], ['K', pouf, 'lowercase'], ['l', { ...sheet, image: 'big.jpg', credit: undefined }, '“credit”'],
    ];
    write('packs/mine/pictures/big.jpg', Buffer.alloc(600_000));
    for (const [id, x] of bad) write(`packs/mine/pieces/${id}.json`, x);
    const { ids, said } = await read();
    expect(ids.filter((id) => id.startsWith('mine/'))).toEqual(['mine/good']);
    for (const [, , why] of bad) expect(said).toContain(why);
  });
  it('does not come without saying whose it is', async () => {
    write('packs/mine/pack.json', { name: 'Mine', author: 'Me' });
    write('packs/other/pieces/pouf.json', pouf);
    write('packs/mine/pieces/pouf.json', pouf);
    write('packs/Bad name/pack.json', card);
    const { ids, said } = await read();
    expect(ids).toEqual(own.flatMap((p) => p.pieces.map((q) => q.id)));
    for (const why of ['“license”', '“pack.json” missing', 'the name of a pack']) expect(said).toContain(why);
  });
  it('the checker says what cannot be drawn', () => {
    const say = (x: object) => checkPieces([{ ...pouf, id: 'mine/x', ...x } as unknown as CatalogPiece]).map((m) => m.what).join('\n');
    expect(say({})).toBe('');
    expect(say({ type: 'spaceship' })).toContain('no type “spaceship”');
    expect(say({ color: 'green' })).toContain('“color”');
    expect(say({ finish: 'nope' })).toContain('“finish”');
    expect(say({ type: 'modular-sofa' })).toContain('cannot be drawn');
  });
});

describe('what is on top of the pack of the program', () => {
  it('a piece with the same name replaces only that one', async () => {
    write(`packs/${BASE}/pieces/pouf.json`, pouf);
    const { all, ids, said } = await read();
    expect([said, ids]).toEqual(['', own[0].pieces.map((p) => p.id)]);
    expect(all.find((p) => p.id === 'pouf')!.name).toBe('Green pouf');
  });
  it('a catalog.json from before there were packs still counts, and no longer hides the new pieces', async () => {
    const photo = JSON.parse(readFileSync(`${LIBRARY}/packs/${BASE}/pieces/great-wave.json`, 'utf8'));
    write('catalog.json', { furniture: [{ id: 'pouf', ...pouf }, { id: 'Old_One', ...pouf }], pictures: [{ id: 'great-wave', ...photo, name: 'Wave' }] });
    const { all, ids, said } = await read();
    expect(said).toBe('');
    expect(ids).toHaveLength(own[0].pieces.length + 1);
    expect(ids).toContain('Old_One');
    expect(all.find((p) => p.id === 'great-wave')).toMatchObject({ name: 'Wave', image: expect.stringMatching(/^data:/) });
  });
});
