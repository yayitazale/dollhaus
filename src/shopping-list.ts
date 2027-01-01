import { DATA } from './data';
import { deliver, forFile } from './downloads';
import { t } from './i18n';
import { notify } from './notices';
import { asCsv, type Line, listOf, money, sizeOf, type Stocked, totalOf, unpricedText } from './shopping';
import { thumbnailOf } from './thumbnails';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const create = <K extends keyof HTMLElementTagNameMap>(type: K, kind = '', text = '') => Object.assign(document.createElement(type), { className: kind, textContent: text });

function rowOf({ item, count, places, price, resized, web }: Line) {
  const tr = create('tr');
  const photo = create('td', 'photo');
  photo.append(thumbnailOf(item));
  const what = create('th');
  what.scope = 'row';
  what.append(web ? Object.assign(create('a', '', item.name), { href: web, target: '_blank', rel: 'noopener' }) : create('strong', '', item.name), create('small', '', `${places} · ${sizeOf(item)}`));
  if (price && resized) what.append(create('small', 'warn', t('It has another size here: the price is that of the one in the catalogue.')));
  tr.append(photo, what, create('td', 'count', `× ${count}`), create('td', 'each', price ? money(price) : ''), create('td', price ? 'sum' : 'sum none', price ? money({ ...price, amount: price.amount * count }) : t('No price')));
  return tr;
}

/** The window with what a design has and what it costs. `now` gives what is on show when it is opened. */
export function setUpShoppingList(now: () => { name: string; floors: Stocked[] }) {
  const list = $<HTMLDialogElement>('shopping');
  const onlyNew = $<HTMLInputElement>('shopping-new');
  let shown = now();
  let lines: Line[] = [];
  function fill() {
    lines = listOf(shown.floors, onlyNew.checked);
    const body = $('shopping-items');
    body.replaceChildren();
    let kind: string | undefined;
    for (const l of lines) {
      if (l.kind !== kind) {
        const title = create('tr', 'kind');
        title.append(Object.assign(create('th', '', l.kind), { colSpan: 5, scope: 'colgroup' }));
        body.append(title);
        kind = l.kind;
      }
      body.append(rowOf(l));
    }
    const { sums, unpriced } = totalOf(lines);
    $('shopping-empty').hidden = lines.length > 0;
    $('shopping-foot').hidden = !lines.length;
    $('shopping-total').textContent = sums.length ? sums.map(money).join(' + ') : t('No price');
    $('shopping-unpriced').textContent = unpriced ? unpricedText(unpriced) : '';
    $('shopping-how').hidden = !unpriced || !DATA.session?.me?.admin;
    $<HTMLButtonElement>('shopping-save').disabled = !lines.length;
  }
  onlyNew.addEventListener('change', fill);
  $('shopping-save').addEventListener('click', async () => {
    if (await deliver(`house-${forFile(shown.name)}-list.csv`, new Blob([asCsv(lines)], { type: 'text/csv;charset=utf-8' }))) notify(t('List saved.'));
  });
  return () => {
    shown = now();
    $('shopping-title').textContent = shown.name;
    // There is only something to choose if some of it is new and some is not
    const all = listOf(shown.floors);
    const some = all.some((l) => l.added) && all.some((l) => l.added < l.count);
    $('shopping-which').hidden = !some;
    if (!some) onlyNew.checked = false;
    fill();
    list.showModal();
  };
}
