import { describe, expect, it } from 'vitest';
import { type By, listOf, sheetsOf, subtotal, totalOf } from '../src/shopping';
import { asPiece } from '../src/packs';
import { SPACES } from '../src/spaces';
import type { CatalogPiece, Furniture, Point } from '../src/types';
import { addToCatalog, apply, inWhite, type New, type Variant } from '../src/variant';
import { type Cell, sheetNames, xlsx } from '../src/xlsx';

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
  it('of a group, with what is left out', () => {
    expect(subtotal(named(lines, 'pouf'))).toBe('€99.90');
    expect(subtotal(named(lines, '=free'))).toBe('No price');
    expect(subtotal(lines)).toMatch(/€99\.90.* · 1 without a price$/);
  });
});

describe('the Excel file', () => {
  addToCatalog([piece('bench', { maker: 'Zoe', color: '#010101', price: 20, currency: 'EUR' }), piece('chest', { maker: 'Ada', color: '#020202', category: 'A/B: storage', price: 5, currency: 'EUR' })]);
  const lines = list({ added: added('pouf', 'pouf', 'stool', '=free', 'bench', 'chest') }, true);
  const value = (c: Cell | undefined) => (c && typeof c === 'object' ? c.value : c);
  const book = (by: By) => sheetsOf('Mine', lines, by);
  it('has a summary, and a sheet for each kind or each supplier', () => {
    expect(book('kind').map((s) => s.name)).toEqual(['Summary', 'A B storage', 'Seating']);
    expect(book('supplier').map((s) => s.name)).toEqual(['Summary', 'Ada', 'Zoe', 'No supplier']);
  });
  it('the summary adds up the subtotals of its sheets', () => {
    const [summary, ada] = book('supplier');
    const ofAda = summary.rows.find((r) => r[0] === 'Ada')!;
    const euros = summary.rows[3].findIndex((c) => String(value(c)).includes('EUR'));
    const c = ofAda[euros] as Exclude<Cell, string | number | null>;
    expect([value(ofAda[1]), c.value, c.formula]).toEqual([3, 104.9, `'Ada'!J${ada.rows.length}`]);
    expect(value(ada.rows.at(-1)![9])).toBe(104.9);
    const total = summary.rows.find((r) => value(r[0]) === 'Total')!;
    expect([value(total[1]), value(total[2]), value(total[euros])]).toEqual([6, 1, 124.9]);
  });
  it('the names of its sheets are ones that Excel takes', () =>
    expect(sheetNames(['a/b', 'A?B', 'History', "'x'", '', 'y'.repeat(40), 'y'.repeat(41)])).toEqual(['a b', 'A B 2', 'History 2', 'x', '-', 'y'.repeat(31), `${'y'.repeat(29)} 2`]));
  it('keeps a name that begins like a formula as a text, and the links', async () => {
    const file = new TextDecoder().decode(await (await xlsx(book('kind'))).arrayBuffer());
    expect(file).toContain('<t xml:space="preserve">=free</t>');
    expect(file).toContain('Target="https://example.com/pouf" TargetMode="External"');
  });
});
