// What a pack of the catalogue and its pieces have to be like. It has no dependencies because the web uses it too, to read a pack before sending it.
import { shapeFaults } from './shape.mjs';

/** The pack that comes with the program. Only its pieces go without the name of the pack in front: saved designs already use those ids. */
export const BASE = 'dollhaus';
/** Names of packs and of pieces */
export const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const PICTURE = /^[\w-]{1,80}\.jpg$/;
/** They go inside the page, and everybody who opens a home downloads them */
export const MAX_PICTURE = 500_000;
/** What says where a piece is and what has been done to it, which is of each design */
export const NOT_OF_A_PIECE = ['id', 'room', 'center', 'turn', 'locked', 'group', 'removed', 'cluster', 'like'];

/** What can be told about a piece, and how long it may be. Nothing is drawn from it. */
export const DETAILS = { description: 600, maker: 80, web: 300 };

const MAX_PRICE = 10_000_000;

export const isText = (x) => typeof x === 'string' && x.trim() !== '';
export const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** What is wrong in a piece, whatever the program knows how to draw. Nothing if it is right. */
export function faults(p) {
  if (!isObject(p)) return ['has to be an object'];
  const r = [];
  for (const k of ['name', 'type', ...(p.type === 'picture' ? [] : ['category'])]) if (!isText(p[k])) r.push(`“${k}” has to be a text`);
  if (!Array.isArray(p.size) || p.size.length !== 3 || !p.size.every((n) => Number.isFinite(n) && n > 0 && n < 5)) r.push('“size” has to be [width, depth, height] in metres, each of less than 5');
  for (const [k, most] of Object.entries(DETAILS)) if (p[k] !== undefined && (!isText(p[k]) || p[k].length > most)) r.push(`“${k}” has to be a text of up to ${most} letters`);
  if (isText(p.web) && !/^https?:\/\/\S+$/.test(p.web)) r.push('“web” has to be a link');
  if (p.price !== undefined && !(Number.isFinite(p.price) && p.price >= 0 && p.price < MAX_PRICE)) r.push('“price” has to be a number, from 0 to 10 million');
  if ((p.price === undefined) !== (p.currency === undefined) || (p.currency !== undefined && !/^[A-Z]{3}$/.test(p.currency))) r.push('“price” goes with “currency”, in three capital letters: EUR');
  for (const k of NOT_OF_A_PIECE) if (p[k] !== undefined) r.push(k === 'id' ? 'its id is the name of the file: remove “id”' : `“${k}” belongs to a design, not to a piece of the catalogue`);
  if (p.image !== undefined) {
    if (p.type !== 'picture') r.push('only a “picture” can have “image”');
    else if (typeof p.image !== 'string' || !PICTURE.test(p.image)) r.push('“image” has to be the name of a .jpg of the folder “pictures”');
    if (!isText(p.credit)) r.push('“image” needs “credit”: whose it is and under which license');
  }
  // Its measurements are worked out from its size, which has to be right first
  if (p.shape !== undefined && !r.some((w) => w.startsWith('“size”'))) r.push(...shapeFaults(p));
  return r;
}

/** What is wrong in the card of a pack: without knowing whose it is, nobody else could use it */
export const cardFaults = (card) => (isObject(card) ? ['name', 'author', 'license'].filter((k) => !isText(card[k])).map((k) => `“${k}” has to be a text`) : ['has to be an object']);

const inLine = (x) => (Array.isArray(x) ? `[${x.map(inLine).join(', ')}]` : isObject(x) ? `{ ${Object.entries(x).map(([k, v]) => `${JSON.stringify(k)}: ${inLine(v)}`).join(', ')} }` : JSON.stringify(x));
/** A shape is long: each of its parts in its own line */
const byParts = (parts) => `[\n${parts.map((q) => `    ${inLine(q)}`).join(',\n')}\n  ]`;
/** A file of a pack as it is written, with one field in each line */
export const written = (x) => `{\n${Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => `  ${JSON.stringify(k)}: ${k === 'shape' && Array.isArray(v) ? byParts(v) : inLine(v)}`).join(',\n')}\n}\n`;
