import { looksOf, pieceOf } from './existing';
import { isExtendable } from './extendable';
import { LANG, t } from './i18n';
import { MATERIAL } from './material-catalog';
import type { Space } from './spaces';
import type { CatalogPiece, Furniture, Layout } from './types';
import { allPieces, pieceById } from './variant';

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
  maker?: string;
  web?: string;
}

const priceOf = (p?: Partial<Furniture>): Price | undefined =>
  (typeof p?.price === 'number' && Number.isFinite(p.price) && p.price >= 0 && typeof p.currency === 'string' && /^[A-Z]{3}$/.test(p.currency) ? { amount: p.price, currency: p.currency } : undefined);

/** What makes two items different to whoever buys them: not where they are, nor what has been done to them in the design */
function sameness(m: Furniture, card?: Partial<Furniture>) {
  const { from: _f, locked: _l, group: _g, glow: _w, leans: _s, end: _e, ...rest } = m;
  return JSON.stringify([m.name, m.size, looksOf(rest), priceOf(card)]);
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
          item: m, kind: m.type === 'picture' ? t('Pictures') : own?.category ?? pieceOf(m, space).category ?? '', count: 0, added: 0, places: '', rooms: new Map(),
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

/** What it all costs, in each currency, and how many items are left out because their price is not known */
export function totalOf(lines: Line[]): { sums: Price[]; unpriced: number } {
  const sums = new Map<string, number>();
  let unpriced = 0;
  for (const { price, count } of lines) {
    if (price) sums.set(price.currency, (sums.get(price.currency) ?? 0) + price.amount * count);
    else unpriced += count;
  }
  return { sums: [...sums].map(([currency, amount]) => ({ amount: Math.round(amount * 100) / 100, currency })), unpriced };
}

export const money = ({ amount, currency }: Price) => amount.toLocaleString(LANG, { style: 'currency', currency });
/** Width, depth and height */
export const sizeOf = (m: Furniture) => `${m.size.map((n) => (n * 100).toLocaleString(LANG, { maximumFractionDigits: 1 })).join(' × ')} cm`;
export const unpricedText = (n: number) => (n === 1 ? t('One item has no price and is not in the total.') : t('{0} items have no price and are not in the total.', n));

/** The list as a file that spreadsheets open, with the separators they expect in the language of the web */
export function asCsv(lines: Line[], lang = LANG): string {
  const decimal = (1.5).toLocaleString(lang).includes(',') ? ',' : '.';
  const number = (n: number) => String(Math.round(n * 100) / 100).replace('.', decimal);
  // A name that begins like a formula is only a name
  const cell = (x: string) => (/^[=+\-@\t\r]/.test(x) ? `'${x}` : x);
  const { sums, unpriced } = totalOf(lines);
  const rows = [
    [t('Name'), t('Kind'), t('Where it is'), t('Size'), t('Material'), t('Colour'), t('Quantity'), t('Price of each'), t('Total'), t('Currency'), t('Whose design it is'), t('Link')],
    ...lines.map(({ item: m, kind, places, count, price, maker, web }) => [
      m.name, kind, places, sizeOf(m), MATERIAL.get(m.finish ?? '')?.name ?? '', m.color ?? '', String(count),
      ...(price ? [number(price.amount), number(price.amount * count), price.currency] : [t('No price'), '', '']), maker ?? '', web ?? '',
    ]),
    [],
    ...sums.map(({ amount, currency }) => [t('Total'), '', '', '', '', '', '', '', number(amount), currency]),
    ...(unpriced ? [[unpricedText(unpriced)]] : []),
  ];
  // With the mark at the beginning, Excel reads the accents
  return `\ufeff${rows.map((r) => r.map((x) => `"${cell(x).replaceAll('"', '""')}"`).join(decimal === ',' ? ';' : ',')).join('\r\n')}\r\n`;
}
