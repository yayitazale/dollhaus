import { portray } from './thumbnails';
import type { Furniture } from './types';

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
parent.postMessage({ ready: true }, location.origin);
