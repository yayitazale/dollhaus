import { inEnglish, SEARCH_WORDS } from './i18n';
import { searcher } from './search';
import { portray, turntable } from './thumbnails';
import type { CatalogPiece, Furniture } from './types';

/** What the administration asks for, and what it gets back: `url` is missing if this version cannot draw it */
interface Order { n: number; piece: Furniture; scale: number }

const orders: Order[] = [];
let busy = false;
function next() {
  const o = orders.shift();
  busy = !!o;
  if (!o) return;
  let url: string | undefined;
  try {
    url = portray(o.piece, o.scale).url;
  } catch (err) {
    console.warn(err);
  }
  parent.postMessage({ n: o.n, url }, location.origin);
  setTimeout(next, 4);
}
addEventListener('message', (e: MessageEvent<Order>) => {
  if (e.origin !== location.origin || e.source !== parent) return;
  orders.push(e.data);
  if (!busy) next();
});
// It is a page of the same server, so the administration also uses these two directly: the search of “Add”, and the piece that is turned
Object.assign(window, { turntable, searcher: (pieces: CatalogPiece[]) => searcher(pieces, SEARCH_WORDS, inEnglish) });
parent.postMessage({ ready: true }, location.origin);
