import { describe, expect, it } from 'vitest';
import { asPiece, idFrom, parcelOf, piecesIn } from '../src/packs';
import { SPACES } from '../src/spaces';
import type { CatalogPiece, Point } from '../src/types';
import { addToCatalog, apply, FURNITURE_CATALOG, mount, originalOf, sanitize, withPieces } from '../src/variant';

const { data: v, layout, style, derived, proposals } = SPACES.home;
const pouf = { id: 'theirs/pouf', name: 'Their pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4], color: '#112233' } as CatalogPiece;
const sheet = { id: 'theirs/sheet', name: 'Sheet', type: 'picture', size: [0.5, 0.03, 0.7], frame: '#1b1b1b', image: 'data:image/jpeg;base64,/9gB', credit: 'Eva (CC0-1.0)' } as CatalogPiece;
const at = { room: 'study', center: [7, 2] as Point, turn: 0 };

describe('pieces to write in a pack', () => {
  it('take their images apart, and come back as they went', () => {
    const parcel = parcelOf([pouf, sheet]);
    expect([Object.keys(parcel.pieces), parcel.pieces.sheet.image, parcel.pictures]).toEqual([['pouf', 'sheet'], 'sheet.jpg', { 'sheet.jpg': '/9gB' }]);
    expect(piecesIn('theirs', parcel)).toEqual([pouf, sheet]);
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
