import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { asPiece, filesOf, idFrom, parcelOf, piecesIn, readParcel } from '../src/packs';
import { SPACES } from '../src/spaces';
import type { CatalogPiece, Point } from '../src/types';
import { addToCatalog, apply, FURNITURE_CATALOG, mount, originalOf, sanitize, withPieces } from '../src/variant';
import { unzip, zip } from '../src/zip';

const { data: v, layout, style, derived, proposals } = SPACES.home;
const pouf = { id: 'theirs/pouf', name: 'Their pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4], color: '#112233' } as CatalogPiece;
const sheet = { id: 'theirs/sheet', name: 'Sheet', type: 'picture', size: [0.5, 0.03, 0.7], frame: '#1b1b1b', image: 'data:image/jpeg;base64,/9gB', credit: 'Eva (CC0-1.0)' } as CatalogPiece;
const pack = { id: 'theirs', name: 'Theirs', author: 'Eva', license: 'CC0-1.0' };
const asFile = async (files: { name: string; data: Blob }[], name = 'theirs.zip') => new File([await zip(files)], name);
const at = { room: 'study', center: [7, 2] as Point, turn: 0 };

describe('a pack in a .zip', () => {
  it('comes back as it went', async () => {
    const files = filesOf(pack, parcelOf([pouf, sheet]));
    expect(files.map((f) => f.name)).toEqual(['theirs/pack.json', 'theirs/pieces/pouf.json', 'theirs/pieces/sheet.json', 'theirs/pictures/sheet.jpg']);
    const { id, parcel } = await readParcel(await asFile(files));
    expect([id, parcel.card]).toEqual(['theirs', { name: 'Theirs', author: 'Eva', license: 'CC0-1.0', order: ['pouf', 'sheet'] }]);
    expect(piecesIn(id, parcel)).toEqual([pouf, sheet]);
  });
  it('can be zipped by hand, with or without its folder', async () => {
    const files = filesOf(pack, parcelOf([pouf]));
    const loose = await readParcel(await asFile(files.map((f) => ({ ...f, name: f.name.replace('theirs/', '') })), 'Their pack (1).zip'));
    expect([loose.id, Object.keys(loose.parcel.pieces)]).toEqual(['their-pack', ['pouf']]);
    const inside = await readParcel(await asFile([{ name: '__MACOSX/theirs/pack.json', data: new Blob(['x']) }, ...files.map((f) => ({ ...f, name: `repo/packs/${f.name}` }))]));
    expect([inside.id, Object.keys(inside.parcel.pieces)]).toEqual(['theirs', ['pouf']]);
  });
  it('is read when it is compressed', async () => {
    // One file, written as any program would
    const [name, raw] = [Buffer.from('a.txt'), Buffer.from('hello '.repeat(50))];
    const packed = deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const index = Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50, 0);
    index.writeUInt16LE(8, 10);
    index.writeUInt32LE(packed.length, 20);
    index.writeUInt16LE(name.length, 28);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(30 + name.length + packed.length, 16);
    const files = await unzip(new Blob([Buffer.concat([local, name, packed, index, name, end])]));
    expect(new TextDecoder().decode(files.get('a.txt'))).toBe(raw.toString());
  });
  it('says what is wrong with it', async () => {
    const files = filesOf(pack, parcelOf([pouf, sheet]));
    const change = (name: string, x: string | null) => files.flatMap((f) => (f.name !== name ? [f] : x === null ? [] : [{ name, data: new Blob([x]) }]));
    for (const [f, why] of [
      [new File(['nothing at all, but long enough'], 'a.zip'), 'not a .zip'], [await asFile(change('theirs/pack.json', null)), 'pack.json'], [await asFile(change('theirs/pack.json', '{}')), 'name'],
      [await asFile(change('theirs/pieces/pouf.json', '{')), 'JSON'], [await asFile(change('theirs/pieces/pouf.json', '{}')), 'pouf.json'], [await asFile(change('theirs/pictures/sheet.jpg', null)), 'sheet.jpg'], [await asFile(files.slice(0, 1)), 'no pieces'],
    ] as [File, string][]) await expect(readParcel(f), why).rejects.toThrow(why);
  });
});

describe('an item as a piece', () => {
  it('keeps what it is, and not where it is', () => {
    const m = { ...mount({ id: 'n-1', from: 'pouf', ...at }), category: 'Seating', color: '#445566', locked: true, group: 'g-1' } as unknown as CatalogPiece;
    const p = asPiece(m, 'mine/x', 'Blue pouf', 'Me');
    expect(p).toMatchObject({ id: 'mine/x', name: 'Blue pouf', category: 'Seating', type: 'pouf', color: '#445566' });
    for (const k of ['from', 'room', 'center', 'turn', 'locked', 'group', 'credit']) expect(p, k).not.toHaveProperty(k);
  });
  it('an image says whose it is', () => {
    const { credit: _, ...own } = sheet;
    expect(asPiece(own as CatalogPiece, 'mine/x', 'X', 'Me (CC0-1.0)').credit).toBe('Me (CC0-1.0)');
    expect(asPiece(sheet, 'mine/x', 'X', 'Me').credit).toBe('Eva (CC0-1.0)');
  });
  it('its name makes the name of its file', () => {
    expect(idFrom('Sofá verde, 3 plazas')).toBe('sofa-verde-3-plazas');
    expect(idFrom('x'.repeat(39) + ' long')).toBe('x'.repeat(39));
  });
});

describe('a design from another server', () => {
  const design = { id: 'a', name: 'A', style: 'current', rooms: {}, furniture: {}, added: [{ id: 'n-1', from: 'theirs/pouf', ...at }, { id: 'n-2', from: 'theirs/evil', ...at }] };
  it('without the pieces inside, they are missing', () => expect(sanitize(design, v, layout, proposals)!.lost).toHaveLength(2));
  it('draws those it brings, keeps them when it is saved, and does not offer them', () => {
    const goes = sanitize({ ...design, pieces: { 'theirs/pouf': pouf, 'theirs/evil': { ...sheet, image: 'https://example.com/x.jpg' }, pouf: { ...pouf, name: 'Not this one' } } }, v, layout, proposals)!;
    expect([goes.added!.map((n) => n.from), goes.lost!.map((n) => n.from)]).toEqual([['theirs/pouf'], ['theirs/evil']]);
    expect(apply(style, derived, layout, goes, proposals).layout.furniture.at(-1)).toMatchObject({ name: 'Their pouf', color: '#112233' });
    expect((withPieces(goes) as { pieces?: unknown }).pieces).toEqual({ 'theirs/pouf': pouf });
    expect(FURNITURE_CATALOG.some((p) => p.id === 'theirs/pouf')).toBe(false);
    expect(FURNITURE_CATALOG.find((p) => p.id === 'pouf')!.name).not.toBe('Not this one');
  });
  it('once they are in the catalogue, they only go in what is exported', () => {
    addToCatalog([pouf]);
    addToCatalog([{ ...pouf, name: 'Changed' }]);
    expect(FURNITURE_CATALOG.filter((p) => p.id === 'theirs/pouf').map((p) => p.name)).toEqual(['Changed']);
    const goes = sanitize(design, v, layout, proposals)!;
    expect(withPieces(goes)).toEqual(goes);
    expect((withPieces(goes, true) as { pieces?: unknown }).pieces).toEqual({ 'theirs/pouf': originalOf('theirs/pouf') });
  });
});
