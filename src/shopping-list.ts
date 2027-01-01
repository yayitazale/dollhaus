import { controls, el, remembered } from '../server/lists.mjs';
import '../server/lists.css';
import { DATA } from './data';
import { deliver, forFile } from './downloads';
import { LANG, t } from './i18n';
import { notify } from './notices';
import { type By, grouped, groupOf, type Line, listOf as linesOf, money, sheetsOf, sizeOf, type Stocked, subtotal, totalOf, unpricedText } from './shopping';
import { thumbnailOf } from './thumbnails';
import { xlsx } from './xlsx';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const { listOf } = controls(t, LANG);
/** With this many or fewer, the groups start open */
const FEW = 12;
const LOOKS = remembered('dollhaus:list', { grid: false, order: 'name', by: 'kind' });
const by = (): By => (LOOKS.now.by === 'supplier' ? 'supplier' : 'kind');
const costOf = (l: Line) => (l.price?.amount ?? -1) * l.count;

/** How many lines there are of each value, by name */
const counted = (lines: Line[], f: (l: Line) => string) =>
  grouped(lines, f).map(([x, all]): [string, number] => [x, all.length]).sort(([a], [b]) => a.localeCompare(b, LANG));

/** The window with what a design has and what it costs. `now` gives what is on show when it is opened. */
export function setUpShoppingList(now: () => { name: string; floors: Stocked[] }) {
  const window = $<HTMLDialogElement>('shopping');
  const onlyNew = $<HTMLInputElement>('shopping-new');
  let shown = now();
  /** Those found, which are the ones that are added up and downloaded */
  let found: Line[] = [];
  const state = {};
  function fill() {
    const lines = linesOf(shown.floors, onlyNew.checked);
    const byName = (a: Line, b: Line) => a.item.name.localeCompare(b.item.name, LANG, { numeric: true });
    const { shelf } = listOf({
      all: () => lines, id: (l: Line) => l.id, name: (l: Line) => l.item.name, none: t('There is no furniture here.'), search: t('Search in the list'), searchId: 'shopping-search', state, looks: LOOKS,
      words: (l: Line) => [l.item.name, l.kind, l.maker ?? '', l.places],
      filters: [
        { id: 'kinds', name: t('Kind'), every: t('Every kind'), several: '{0} kinds', options: counted(lines, (l) => l.kind), passes: (l: Line, some: Set<string>) => some.has(l.kind) },
        lines.some((l) => l.maker) && { id: 'suppliers', name: t('Supplier'), every: t('Every supplier'), several: '{0} suppliers', options: counted(lines, (l) => groupOf(l, 'supplier')), passes: (l: Line, some: Set<string>) => some.has(groupOf(l, 'supplier')) },
        { id: 'price', name: t('Price'), options: [['', t('With and without a price')], ['yes', t('Only those with a price')], ['no', t('Only those without a price')]], passes: (l: Line, x: string) => !!l.price === (x === 'yes') },
      ],
      orders: [['name', t('By name'), byName], ['cost', t('Most expensive first'), (a: Line, b: Line) => costOf(b) - costOf(a) || byName(a, b)], ['count', t('Most units first'), (a: Line, b: Line) => b.count - a.count || byName(a, b)]],
      kinds: { name: t('Group the list'), by: [['kind', t('By kind')], ['supplier', t('By supplier')]], of: (l: Line) => groupOf(l, by()), folds: (n: number) => n <= FEW, total: subtotal,
        get last() { return by() === 'supplier' ? t('No supplier') : undefined; } },
      picture: (l: Line) => el('span', { className: 'photo' }, thumbnailOf(l.item)),
      link: (l: Line) => l.web,
      note: (l: Line) => [l.places, sizeOf(l.item), by() === 'kind' ? l.maker : l.kind].filter(Boolean).join(' · '),
      tags: (l: Line) => [l.price && l.resized && el('span', { className: 'veneer warn', textContent: t('It has another size here: the price is that of the one in the catalogue.') })],
      extra: ({ count, price }: Line) => el('span', { className: 'amounts' }, el('span', { textContent: `× ${count}` }), el('span', { className: 'each', textContent: price ? money(price) : '' }),
        price ? el('strong', { textContent: money({ ...price, amount: price.amount * count }) }) : el('span', { textContent: t('No price') })),
      found: (some: Line[]) => {
        found = some;
        const { sums, unpriced } = totalOf(some);
        $('shopping-foot').hidden = !some.length;
        $('shopping-what').textContent = some.length < lines.length ? t('Total of what is found') : t('Total');
        $('shopping-total').textContent = sums.length ? sums.map(money).join(' + ') : t('No price');
        $('shopping-unpriced').textContent = unpriced ? unpricedText(unpriced) : '';
        $('shopping-how').hidden = !unpriced || !DATA.session?.me?.admin;
        $<HTMLButtonElement>('shopping-save').disabled = !some.length;
      },
    });
    $('shopping-list').replaceChildren(shelf);
  }
  onlyNew.addEventListener('change', fill);
  $('shopping-save').addEventListener('click', async () => {
    if (await deliver(`house-${forFile(shown.name)}-list.xlsx`, await xlsx(sheetsOf(shown.name, found, by())))) notify(t('List saved.'));
  });
  return () => {
    shown = now();
    $('shopping-title').textContent = shown.name;
    // There is only something to choose if some of it is new and some is not
    const all = linesOf(shown.floors);
    const some = all.some((l) => l.added) && all.some((l) => l.added < l.count);
    $('shopping-which').hidden = !some;
    if (!some) onlyNew.checked = false;
    fill();
    window.showModal();
  };
}
