import { describe, expect, it } from 'vitest';
import { asCsv, listOf, totalOf } from '../src/shopping';
import { asPiece } from '../src/packs';
import { SPACES } from '../src/spaces';
import type { CatalogPiece, Furniture, Point } from '../src/types';
import { addToCatalog, apply, inWhite, type New, type Variant } from '../src/variant';

const { home } = SPACES;
const piece = (id: string, more: object) => ({ id: `shop/${id}`, name: id, category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4], color: '#112233', ...more }) as CatalogPiece;
addToCatalog([piece('pouf', { price: 49.95, currency: 'EUR', maker: 'Ada', web: 'https://example.com/pouf' }), piece('stool', { color: '#445566', price: 10, currency: 'USD' }), piece('=free', { color: '#778899' })]);

const at = { room: 'study', center: [7, 2] as Point, turn: 0 };
const added = (...from: string[]) => from.map((f, i): New => ({ id: `n-${i}`, from: `shop/${f}`, ...at }));
const list = (v: Partial<Variant>, onlyNew = false) => {
  const goes = { ...inWhite(), ...v };
  return listOf([{ space: home, layout: apply(home.style, home.derived, home.layout, goes, home.proposals, home.data).layout, zones: [...home.data.rooms, ...home.data.terraces] }], onlyNew);
};
const named = (lines: ReturnType<typeof list>, name: string) => lines.filter((l) => l.item.name === name);

describe('the list of a design', () => {
  it('has everything in it, and the same items together', () => {
    const lines = list({ added: added('pouf', 'pouf', 'stool') });
    expect(lines.reduce((n, l) => n + l.count, 0)).toBe(home.layout.furniture.length + 3);
    expect(named(lines, 'pouf')).toMatchObject([{ count: 2, added: 2, kind: 'Seating', places: 'Study', price: { amount: 49.95, currency: 'EUR' }, resized: false, maker: 'Ada', web: 'https://example.com/pouf' }]);
  });
  it('can have only what the home does not have today', () => {
    expect(list({ added: added('pouf') }, true).map((l) => l.item.name)).toEqual(['pouf']);
    expect(list({}, true)).toEqual([]);
  });
  it('keeps apart those of another colour or size, and says which price is not for that size', () => {
    const lines = named(list({ added: added('pouf', 'pouf', 'pouf'), furniture: { 'n-1': { color: '#ffffff' }, 'n-2': { size: [0.6, 0.5, 0.4] } } }), 'pouf');
    expect(lines.map((l) => [l.count, l.resized, l.price?.amount])).toEqual([[1, false, 49.95], [1, false, 49.95], [1, true, 49.95]]);
  });
  it('does not keep apart those that are locked, moved or in a group', () => {
    expect(named(list({ added: added('pouf', 'pouf'), furniture: { 'n-1': { locked: true, group: 'g', center: [6, 2], turn: 90 } } }), 'pouf')).toMatchObject([{ count: 2 }]);
  });
  it('gives an item of the home the price of the piece it was saved as', () => {
    const own = home.layout.furniture.find((m) => m.type.endsWith('sofa'))!;
    expect(list({}).find((l) => l.item.id === own.id)!.price).toBeUndefined();
    addToCatalog([{ ...asPiece({ ...own, category: 'Sofas' } as unknown as CatalogPiece, 'shop/own', 'Ours', 'Me'), price: 900, currency: 'EUR' } as CatalogPiece]);
    for (const furniture of [{}, { [own.id]: { color: '#00ff00' } as Partial<Furniture> }]) expect(list({ furniture }).find((l) => l.item.id === own.id)).toMatchObject({ price: { amount: 900, currency: 'EUR' }, added: 0 });
  });
});

describe('what it costs', () => {
  const lines = list({ added: added('pouf', 'pouf', 'stool', '=free') }, true);
  it('adds up each currency, and counts what has no price', () =>
    expect(totalOf(lines)).toEqual({ sums: expect.arrayContaining([{ amount: 99.9, currency: 'EUR' }, { amount: 10, currency: 'USD' }]), unpriced: 1 }));
  it('a price of zero is a price', () => expect(totalOf([{ ...lines[0], count: 2, price: { amount: 0, currency: 'EUR' } }])).toEqual({ sums: [{ amount: 0, currency: 'EUR' }], unpriced: 0 }));
  it('is downloaded as a spreadsheet reads it in each language, without formulas', () => {
    const [en, es] = ['en', 'es'].map((l) => asCsv(lines, l));
    expect(en).toContain('"2","49.95","99.9","EUR","Ada","https://example.com/pouf"');
    expect(es).toContain('"2";"49,95";"99,9";"EUR"');
    expect(en).toContain(`"'=free"`);
    expect(en).toContain('One item has no price');
  });
});
