import { looksOf, pieceOf } from './existing';
import { isExtendable } from './extendable';
import { LANG, t } from './i18n';
import { MATERIAL } from './material-catalog';
import type { Space } from './spaces';
import type { CatalogPiece, Furniture, Layout } from './types';
import { allPieces, pieceById } from './variant';
import { at, type Cell, inSheet, type Sheet, sheetNames } from './xlsx';

/** What a floor has in a design, and what its rooms are called in it */
export interface Stocked {
  space: Space;
  layout: Layout;
  zones: { id: string; name: string }[];
}
export interface Price {
  amount: number;
  currency: string;
}
/** Items that are the same, with how many there are. What their card in the catalogue does not say is missing. */
export interface Line {
  /** What tells it from the others */
  id: string;
  item: Furniture;
  kind: string;
  count: number;
  /** How many of them the home does not have today */
  added: number;
  /** Where they are, and on which floor if there are several */
  places: string;
  price?: Price;
  /** Its size is not that of its card, which is the one the price is for */
  resized: boolean;
  /** Who makes or sells it */
  maker?: string;
  web?: string;
}

const priceOf = (p?: Partial<Furniture>): Price | undefined =>
  (typeof p?.price === 'number' && Number.isFinite(p.price) && p.price >= 0 && typeof p.currency === 'string' && /^[A-Z]{3}$/.test(p.currency) ? { amount: p.price, currency: p.currency } : undefined);

/** What makes two items different to whoever buys them: not where they are, nor what has been done to them in the design */
function sameness(m: Furniture, card?: Partial<Furniture>) {
  const { from: _f, locked: _l, group: _g, glow: _w, leans: _s, end: _e, ...rest } = m;
  return JSON.stringify([m.name, m.size, looksOf(rest), priceOf(card), card?.maker, card?.web]);
}

/** Everything in a design, floor by floor, with the same items together. With `onlyNew`, without what is in the home today. */
export function listOf(floors: Stocked[], onlyNew = false): Line[] {
  // An item of the home is not said to come from a piece, but one that looks the same is that piece
  const priced = new Map<string, CatalogPiece>();
  for (const p of allPieces()) if (priceOf(p)) priced.set(looksOf(p), p);
  const lines = new Map<string, Line & { rooms: Map<string, Set<string>> }>();
  for (const { space, layout, zones } of floors) {
    const today = new Map(space.layout.furniture.map((m) => [m.id, m]));
    for (const m of layout.furniture) {
      const own = typeof m.from === 'string' ? pieceById(m.from) : undefined;
      const added = !!own || !today.has(m.id);
      if (onlyNew && !added) continue;
      const before = own ?? today.get(m.id) ?? m;
      const card = priceOf(before) ? before : priced.get(looksOf(before)) ?? before;
      const key = sameness(m, card);
      let line = lines.get(key);
      if (!line) {
        line = {
          id: key, item: m, kind: m.type === 'picture' ? t('Pictures') : own?.category ?? pieceOf(m, space).category ?? '', count: 0, added: 0, places: '', rooms: new Map(),
          price: priceOf(card), resized: !isExtendable(m) && m.size.some((n, i) => Math.abs(n - card.size![i]) > 0.001),
          ...(typeof card.maker === 'string' && { maker: card.maker }), ...(typeof card.web === 'string' && /^https?:\/\//.test(card.web) && { web: card.web }),
        };
        lines.set(key, line);
      }
      line.count++;
      if (added) line.added++;
      const rooms = line.rooms.get(space.name) ?? new Set();
      rooms.add(zones.find((z) => z.id === m.room)?.name ?? '');
      line.rooms.set(space.name, rooms);
    }
  }
  const order = new Intl.Collator(LANG, { numeric: true });
  return [...lines.values()]
    .map(({ rooms, ...l }) => ({ ...l, places: [...rooms].map(([floor, all]) => `${floors.length > 1 ? `${floor}: ` : ''}${[...all].filter(Boolean).join(', ')}`).join('; ') }))
    .sort((a, b) => order.compare(a.kind, b.kind) || order.compare(a.item.name, b.item.name));
}
/** The two ways to put the list in groups */
export type By = 'kind' | 'supplier';
/** The group of a line, which is also what the sheet of the Excel file is called */
export const groupOf = (l: Line, by: By) => (by === 'kind' ? l.kind : l.maker ?? t('No supplier'));

const round = (n: number) => Math.round(n * 100) / 100;
/** What it all costs, in each currency, and how many items are left out because their price is not known */
export function totalOf(lines: Line[]): { sums: Price[]; unpriced: number } {
  const sums = new Map<string, number>();
  let unpriced = 0;
  for (const { price, count } of lines) {
    if (price) sums.set(price.currency, (sums.get(price.currency) ?? 0) + price.amount * count);
    else unpriced += count;
  }
  return { sums: [...sums].map(([currency, amount]) => ({ amount: round(amount), currency })), unpriced };
}

export const money = ({ amount, currency }: Price) => amount.toLocaleString(LANG, { style: 'currency', currency });
/** Width, depth and height */
export const sizeOf = (m: Furniture) => `${m.size.map((n) => (n * 100).toLocaleString(LANG, { maximumFractionDigits: 1 })).join(' × ')} cm`;
export const unpricedText = (n: number) => (n === 1 ? t('One item has no price and is not in the total.') : t('{0} items have no price and are not in the total.', n));

export function grouped(lines: Line[], f: (l: Line) => string): [string, Line[]][] {
  const r = new Map<string, Line[]>();
  for (const l of lines) r.set(f(l), [...(r.get(f(l)) ?? []), l]);
  return [...r];
}

/** What a group costs, and whether something in it is left out */
export function subtotal(lines: Line[]): string {
  const { sums, unpriced } = totalOf(lines);
  if (!sums.length) return t('No price');
  return [sums.map(money).join(' + '), ...(unpriced ? [t('{0} without a price', unpriced)] : [])].join(' · ');
}

/** The list as an Excel file: a summary, and a sheet for each kind or each supplier. Its totals are formulas, so a price can be changed there. */
export function sheetsOf(name: string, lines: Line[], by: By): Sheet[] {
  const order = new Intl.Collator(LANG, { numeric: true });
  const none = t('No supplier');
  const groups = grouped(lines, (l) => groupOf(l, by)).sort(([a], [b]) => (by === 'supplier' ? Number(a === none) - Number(b === none) : 0) || order.compare(a, b));
  const currencies = totalOf(lines).sums.map((s) => s.currency);
  const bold = (value: string): Cell => ({ value, bold: true });
  const [summary, ...names] = sheetNames([t('Summary'), ...groups.map(([g]) => g)]);
  const head = [t('Name'), t('Kind'), t('Supplier'), t('Where it is'), t('Size'), t('Material'), t('Colour'), t('Quantity'), t('Price of each'), t('Total'), t('Currency'), t('Link')];
  const [COUNT, EACH, SUM, CURRENCY] = [7, 8, 9, 10];
  const sheets = groups.map(([, all], i): Sheet => {
    const last = all.length;
    const range = (col: number) => `${at(col, 1)}:${at(col, last)}`;
    const { sums } = totalOf(all);
    return {
      name: names[i], fixed: 1, widths: [34, 20, 20, 34, 22, 18, 11, 10, 14, 14, 10, 40],
      rows: [
        head.map(bold),
        ...all.map(({ item: m, kind, maker, places, count, price, web }, r): Cell[] => [
          m.name, kind, maker ?? null, places, sizeOf(m), MATERIAL.get(m.finish ?? '')?.name ?? null, m.color ?? null, count,
          ...(price ? [{ value: price.amount, currency: price.currency }, { value: round(price.amount * count), formula: `${at(COUNT, r + 1)}*${at(EACH, r + 1)}`, currency: price.currency }, price.currency] : [t('No price'), null, null]),
          web ? { value: web, link: web } : null,
        ]),
        [],
        ...sums.map(({ currency, amount }, k): Cell[] => [bold(t('Subtotal')), ...Array(COUNT - 1).fill(null), k ? null : { value: all.reduce((n, l) => n + l.count, 0), formula: `SUM(${range(COUNT)})`, bold: true }, null,
          { value: amount, formula: `SUMIF(${range(CURRENCY)},"${currency}",${range(SUM)})`, currency, bold: true }, currency]),
      ],
    };
  });
  /** Where the first group is in the summary */
  const first = 4;
  const end = first + groups.length - 1;
  const column = (col: number) => `SUM(${at(col, first)}:${at(col, end)})`;
  const { sums, unpriced } = totalOf(lines);
  return [{
    name: summary, widths: [34, 12, 14, ...currencies.map(() => 18)],
    rows: [
      [bold(name)],
      [new Date().toLocaleDateString(LANG, { dateStyle: 'long' })],
      [],
      [bold(by === 'kind' ? t('Kind') : t('Supplier')), bold(t('Quantity')), bold(t('No price')), ...currencies.map((c) => bold(currencies.length > 1 ? `${t('Total')} (${c})` : t('Total')))],
      ...groups.map(([g, all], i): Cell[] => {
        const own = totalOf(all);
        return [g, { value: all.reduce((n, l) => n + l.count, 0), formula: `SUM(${inSheet(names[i], `${at(COUNT, 1)}:${at(COUNT, all.length)}`)})` }, own.unpriced || null,
          ...currencies.map((currency): Cell => {
            const k = own.sums.findIndex((x) => x.currency === currency);
            return k < 0 ? null : { value: own.sums[k].amount, formula: inSheet(names[i], at(SUM, all.length + 2 + k)), currency };
          })];
      }),
      [bold(t('Total')), { value: lines.reduce((n, l) => n + l.count, 0), formula: column(1), bold: true }, unpriced ? { value: unpriced, formula: column(2), bold: true } : null, ...sums.map(({ amount, currency }, i): Cell => ({ value: amount, formula: column(3 + i), currency, bold: true }))],
      ...(unpriced ? [[], [unpricedText(unpriced)]] : []),
    ],
  }, ...sheets];
}
