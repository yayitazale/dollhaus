// The catalogue: packs of pieces, one file each, that add up. The server, Vite, the checker and the tests use it.
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { BASE, cardFaults, DETAILS, faults, ID, isObject, isText, MAX_PICTURE, PICTURE, written } from './pieces.mjs';
import { BadZip, unzip, zip } from './zip.mjs';

/** Before there were packs, those of a catalog.json could be anything */
const OLD_ID = /^[\w.-]{1,80}$/;
const list = (folder) => readdir(folder).then((names) => names.sort(), () => []);

async function readJson(file) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    throw new Error(err.code === 'ENOENT' ? 'does not exist' : `cannot be read (${err.code})`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`is not valid JSON. ${err.message}`);
  }
}

/**
 * A pack, from the folders that have a part of it: the first one that has a file is the one that counts.
 * `mistakes` says what is wrong and where. A piece with a mistake is left out, and the rest stay. Without knowing whose it is, none do.
 */
async function readPack(id, libraries) {
  const folders = libraries.map((l) => join(l, 'packs', id));
  const mistakes = [];
  const say = (file, what) => void mistakes.push({ file, what });
  const pieces = new Map();
  const put = (file, key, p, valid = ID) => {
    const wrong = valid.test(key) ? faults(p) : ['the name can only have lowercase letters, numbers and hyphens, up to 40'];
    if (wrong.length) wrong.forEach((what) => say(file, what));
    else pieces.set(key, { ...p, id: id === BASE ? key : `${id}/${key}` });
  };

  let card = {};
  const cards = (await Promise.all(folders.map(async (f) => ((await list(f)).includes('pack.json') ? join(f, 'pack.json') : null)))).filter(Boolean);
  if (cards.length) {
    card = await readJson(cards[0]).catch((err) => void say(cards[0], err.message)) ?? {};
    if (!mistakes.length) for (const what of cardFaults(card)) say(cards[0], what);
  } else if (id !== BASE) say(folders[0], '“pack.json” missing: it says the name of the pack, its author and its license');
  const named = cards.length > 0 && !mistakes.length;
  if (card.order !== undefined && !Array.isArray(card.order)) say(cards[0], '“order” has to be a list of pieces');
  const order = Array.isArray(card.order) ? card.order : [];

  // From the last to the first, so that the first one stays
  for (const [i, folder] of [...folders.entries()].reverse()) {
    // Before there were packs, the whole catalogue was in one file. It still counts, on top of the pieces that come with the program.
    const old = join(libraries[i], 'catalog.json');
    if (id === BASE && (await list(libraries[i])).includes('catalog.json')) {
      const all = await readJson(old).catch((err) => void say(old, err.message));
      for (const { id: key, ...p } of [all?.furniture, all?.pictures].filter(Array.isArray).flat().filter(isObject)) put(old, String(key), p, OLD_ID);
    }
    const names = (await list(join(folder, 'pieces'))).filter((n) => n.endsWith('.json'));
    const read = await Promise.all(names.map((n) => readJson(join(folder, 'pieces', n)).then((p) => [n, p], (err) => void say(join(folder, 'pieces', n), err.message))));
    for (const [n, p] of read.filter(Boolean)) put(join(folder, 'pieces', n), n.slice(0, -5), p);
  }
  for (const key of order) if (!pieces.has(key)) say(cards[0], `“order” has “${key}”, which is not one of its pieces`);

  // The photos go inside the page, like everything else
  const shelves = folders.flatMap((f, i) => [join(f, 'pictures'), ...(id === BASE ? [join(libraries[i], 'pictures')] : [])]);
  await Promise.all([...pieces].filter(([, p]) => p.image).map(async ([key, p]) => {
    const where = (await Promise.all(shelves.map(async (s) => stat(join(s, p.image)).then((x) => (x.isFile() ? [join(s, p.image), x.size] : null), () => null)))).find(Boolean);
    const wrong = !where ? `there is no “${p.image}” in its folder “pictures”` : where[1] > MAX_PICTURE ? `“${p.image}” takes up ${Math.round(where[1] / 1000)} kB, and the most is ${MAX_PICTURE / 1000}` : null;
    if (wrong) {
      pieces.delete(key);
      return say(`${folders[0]}, piece “${key}”`, wrong);
    }
    p.image = `data:image/jpeg;base64,${(await readFile(where[0])).toString('base64')}`;
  }));
  // What “order” does not say goes at the end, by its name
  const sorted = [...new Set([...order.filter((k) => pieces.has(k)), ...pieces.keys()])].map((k) => pieces.get(k));
  const { name, author, license, version, source } = card;
  return { id, card: { name, author, license, version }, source, pieces: named || id === BASE ? sorted : [], mistakes };
}

/** What the administration changes without touching the files of the packs: what is turned off, and what is told about the pieces of the program */
const SHELF = 'shelf.json';
async function readShelf(libraries) {
  for (const l of libraries) if ((await list(l)).includes(SHELF)) {
    const x = await readJson(join(l, SHELF)).catch((err) => void console.error(`${join(l, SHELF)}: ${err.message}`));
    const texts = (y) => new Set(Array.isArray(y) ? y.filter(isText) : []);
    return { packs: texts(x?.off?.packs), pieces: texts(x?.off?.pieces), details: isObject(x?.details) ? x.details : {} };
  }
  return { packs: new Set(), pieces: new Set(), details: {} };
}
const isOff = (shelf, pack, piece) => shelf.packs.has(pack) || shelf.pieces.has(piece);
/** What can be said of a piece from the administration */
const SAYS = ['name', 'category', ...Object.keys(DETAILS)];
/** What is said in `x`, ready to be kept. Without a price there is no currency either. */
const sayings = (x) => ({
  ...Object.fromEntries(SAYS.filter((k) => typeof x?.[k] === 'string').map((k) => [k, x[k].trim()])),
  ...(x?.price !== undefined && { price: x.price, currency: x.price === null ? null : x.currency }),
});
/** A piece with some of what it says changed. An empty text removes it, and so does a price of null. */
const told = (p, x) => Object.fromEntries(Object.entries({ ...p, ...sayings(x) }).filter(([k, v]) => v !== undefined && v !== null && (v !== '' || !SAYS.includes(k))));

/** All the packs of some libraries, the one of the program first */
export async function readPacks(libraries) {
  const found = await Promise.all(libraries.map((l) => readdir(join(l, 'packs'), { withFileTypes: true }).catch(() => [])));
  const names = found.flat().filter((d) => (d.isDirectory() || d.isSymbolicLink()) && !d.name.startsWith('.')).map((d) => d.name);
  const ids = [...new Set([BASE, ...names.sort()])];
  const { details } = await readShelf(libraries);
  const packs = await Promise.all(ids.map((id) => (ID.test(id) ? readPack(id, libraries) : { id, card: {}, pieces: [], mistakes: [{ file: `packs/${id}`, what: 'the name of a pack can only have lowercase letters, numbers and hyphens, up to 40' }] })));
  // Those of the program are told with something else on top, so that they are still updated with it
  packs[0].pieces = packs[0].pieces.map((p) => (Object.hasOwn(details, p.id) ? told(p, details[p.id]) : p));
  return packs;
}

/** The catalogue as the web wants it. `leaveOut` hears what is wrong with each piece that does not come. */
export async function readCatalog(libraries, leaveOut) {
  const packs = await readPacks(libraries);
  for (const m of packs.flatMap((p) => p.mistakes)) leaveOut(m);
  const all = packs.flatMap((p) => p.pieces);
  const shelf = await readShelf(libraries);
  const off = packs.flatMap((p) => p.pieces.filter((q) => isOff(shelf, p.id, q.id)).map((q) => q.id));
  return {
    furniture: all.filter((p) => p.type !== 'picture'), pictures: all.filter((p) => p.type === 'picture'),
    // Whose the pieces of the others are. The one of the program is in the credits.
    packs: packs.filter((p) => p.id !== BASE && p.pieces.length).map(({ id, card }) => ({ id, ...card, ...(shelf.packs.has(id) && { off: true }) })),
    ...(off.length && { off }),
  };
}

/** What cannot be written in the catalogue, said for whoever sent it */
export class BadPack extends Error {}
const MOST_PIECES = 1000;

const wrong = (what) => {
  throw new BadPack(what);
};
const foldersOf = (libraries, id) => libraries.map((l) => join(l, 'packs', id));
/** What each file of a pack is replaced with: written separately and renamed, so that a power cut does not leave it half done */
async function put(folder, file, data) {
  const temporary = join(folder, `.${randomUUID()}.tmp`);
  await writeFile(temporary, data);
  await rename(temporary, join(folder, file));
}

/** Checks a pack before writing it, and gives its images. `pictures` has them by the name of their file, in base64 or as they are. */
async function check(libraries, id, { card, pieces, pictures = {} } = {}) {
  if (!ID.test(id) || id === BASE) wrong(`a pack cannot be called “${id}”`);
  if (!isObject(pieces) || !Object.keys(pieces).length || !isObject(pictures)) wrong('there are no pieces');
  if (Object.keys(pieces).length > MOST_PIECES) wrong(`there are more than ${MOST_PIECES} pieces`);
  for (const [key, p] of Object.entries(pieces)) {
    const [what] = ID.test(key) ? faults(p) : ['the name can only have lowercase letters, numbers and hyphens, up to 40'];
    if (what) wrong(`${key}: ${what}`);
  }
  if (card !== undefined) cardFaults(card).forEach(wrong);
  else if (!(await Promise.all(foldersOf(libraries, id).map(list))).flat().includes('pack.json')) wrong('“pack.json” missing: it says the name of the pack, its author and its license');
  return [...new Set(Object.values(pieces).flatMap((p) => p.image ?? []))].map((name) => {
    const x = Object.hasOwn(pictures, name) ? pictures[name] : null;
    const data = Buffer.isBuffer(x) ? x : typeof x === 'string' ? Buffer.from(x, 'base64') : wrong(`there is no “${name}” in its folder “pictures”`);
    if (data.length > MAX_PICTURE) wrong(`“${name}” takes up ${Math.round(data.length / 1000)} kB, and the most is ${MAX_PICTURE / 1000}`);
    // How every JPEG starts
    if (!PICTURE.test(name) || data[0] !== 0xff || data[1] !== 0xd8) wrong(`“${name}” is not a JPEG`);
    return [name, data];
  });
}

/**
 * Writes pieces in a pack of the first library, on top of those of the same name; the rest of the pack stays. Nothing is written if
 * anything is wrong. `card` is its `pack.json`, needed if the pack is new. `source` is the link it comes from.
 */
export async function writePack(libraries, id, parcel, source) {
  const images = await check(libraries, id, parcel);
  const { card, pieces } = parcel;
  const folders = foldersOf(libraries, id);
  const [folder] = folders;
  for (const f of ['pieces', 'pictures']) await mkdir(join(folder, f), { recursive: true });
  // The images first: that way no piece is ever without its own
  for (const [name, data] of images) await put(folder, `pictures/${name}`, data);
  for (const [key, p] of Object.entries(pieces)) await put(folder, `pieces/${key}.json`, written(p));
  if (card !== undefined) {
    const { name, author, license, version, order } = card;
    const there = new Set([...Object.keys(pieces), ...(await Promise.all(folders.map((f) => list(join(f, 'pieces'))))).flat().map((n) => n.slice(0, -5))]);
    // A few pieces of a pack bring only their order: the rest stay behind them, in the one they had
    const had = (await readJson(join(folder, 'pack.json')).catch(() => null))?.order;
    const sorted = [...new Set([order, had].filter(Array.isArray).flat())].filter((k) => there.has(k));
    await put(folder, 'pack.json', written({ name, author, license, version, source, order: sorted.length ? sorted : undefined }));
  }
}

const PART = /^(.*\/)?(?:pack\.json|pieces\/[^/]+\.json|pictures\/[^/]+\.jpg)$/;
/** Name of a pack from any text */
const idFrom = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, 40).replace(/-$/, '');
/**
 * The packs of a .zip, which can be that of a whole repository: each folder with a `pack.json`. `name` is for one that is not in a
 * folder of its own, and `under` leaves out what is not in that folder of the repository. What is wrong with the others is in `mistakes`.
 */
export async function packsIn(file, libraries, { name, under = '', repository = false }) {
  const files = await unzip(file, (n) => PART.test(n) && !n.startsWith('__MACOSX/')).catch((err) => (err instanceof BadZip ? wrong(err.message) : Promise.reject(err)));
  const [packs, mistakes] = [new Map(), []];
  for (const at of [...files.keys()].filter((n) => /(^|\/)pack\.json$/.test(n)).sort()) {
    const root = at.slice(0, -'pack.json'.length);
    // The .zip of a repository has everything inside a folder, called after it and its branch
    const inside = repository ? root.slice(root.indexOf('/') + 1) : root;
    if (under && !inside.startsWith(`${under}/`)) continue;
    const id = inside ? inside.split('/').at(-2) : idFrom(name);
    try {
      if (packs.has(id)) wrong(`there are two packs called “${id}”`);
      const read = (n) => {
        try {
          return JSON.parse(files.get(n).toString('utf8'));
        } catch {
          return wrong(`${n.slice(root.length)} is not valid JSON`);
        }
      };
      const parcel = { card: read(at), pieces: {}, pictures: {} };
      for (const [n, data] of files) {
        if (!n.startsWith(root)) continue;
        const [folder, file, more] = n.slice(root.length).split('/');
        if (more !== undefined) continue;
        if (folder === 'pieces') parcel.pieces[file.slice(0, -5)] = read(n);
        else if (folder === 'pictures') parcel.pictures[file] = data;
      }
      await check(libraries, id, parcel);
      packs.set(id, parcel);
    } catch (err) {
      if (!(err instanceof BadPack)) throw err;
      mistakes.push(`${id}: ${err.message}`);
    }
  }
  if (!packs.size && !mistakes.length) wrong('There is no pack there: “pack.json” is missing');
  return { packs, mistakes };
}

/** A pack, or only some of its pieces, in a .zip like those that are imported */
export async function exportPack(libraries, id, only) {
  const pack = (await readPacks(libraries)).find((p) => p.id === id);
  const pieces = pack?.pieces.filter((p) => !only || only.includes(p.id)) ?? [];
  if (!pieces.length) wrong('there are no pieces');
  // The one of the program cannot be replaced: it goes with another name, to start one from it
  const folder = id === BASE ? `${BASE}-copy` : id;
  const keyOf = (p) => p.id.slice(p.id.indexOf('/') + 1);
  return {
    name: `${pieces.length === 1 ? `${folder}-${keyOf(pieces[0])}` : folder}.zip`,
    data: zip([
      [`${folder}/pack.json`, Buffer.from(written({ ...pack.card, order: pieces.map(keyOf) }))],
      ...pieces.flatMap(({ id: _, ...p }, i) => {
        const key = keyOf(pieces[i]);
        const image = p.image && `${key}.jpg`;
        return [[`${folder}/pieces/${key}.json`, Buffer.from(written({ ...p, image }))], ...(image ? [[`${folder}/pictures/${image}`, Buffer.from(p.image.slice(p.image.indexOf(',') + 1), 'base64')]] : [])];
      }),
    ]),
  };
}

/** Its folder in the first library, which is the only one written in. What comes with the program is not touched. */
async function ownFolder(libraries, id) {
  const [folder] = foldersOf(libraries, id);
  if (!ID.test(id) || id === BASE || !(await list(folder)).includes('pack.json')) wrong('That catalogue cannot be changed');
  return folder;
}
/** Changes what a pack says of itself */
export async function editPack(libraries, id, { name, author, license, version }) {
  const folder = await ownFolder(libraries, id);
  const card = { name, author, license, version: isText(version) ? version : undefined };
  cardFaults(card).forEach(wrong);
  const { source, order } = await readJson(join(folder, 'pack.json')).catch(() => ({}));
  await put(folder, 'pack.json', written({ ...card, source, order }));
}
async function writeShelf([library], { packs, pieces, details }) {
  await mkdir(library, { recursive: true });
  await put(library, SHELF, `${JSON.stringify({ off: { packs: [...packs].sort(), pieces: [...pieces].sort() }, details }, null, 2)}\n`);
}
/** Turns packs and pieces off, or on again. A piece that is turned on takes its pack with it: the rest of the pack stays off. */
export async function turnOff(libraries, { off, packs = [], pieces = [] }) {
  const [shelf, all] = [await readShelf(libraries), await readPacks(libraries)];
  if (typeof off !== 'boolean' || !Array.isArray(packs) || !Array.isArray(pieces)) wrong('there are no pieces');
  for (const p of all) {
    const some = p.pieces.filter((q) => pieces.includes(q.id));
    if (packs.includes(p.id)) {
      if (off) shelf.packs.add(p.id);
      else {
        shelf.packs.delete(p.id);
        // Turning a whole pack on turns on everything in it
        for (const q of p.pieces) shelf.pieces.delete(q.id);
      }
    } else if (!off && some.length && shelf.packs.delete(p.id)) for (const q of p.pieces) shelf.pieces.add(q.id);
    for (const q of some) if (off) shelf.pieces.add(q.id); else shelf.pieces.delete(q.id);
  }
  await writeShelf(libraries, shelf);
}
/** Changes what a piece says of itself: in its file or, if it comes with the program, apart */
export async function editPiece(libraries, id, x) {
  const piece = (await readPacks(libraries)).find((p) => p.id === id)?.pieces.find((p) => p.id === x.piece);
  if (!piece) wrong('That piece is not there');
  const { id: _, image, ...rest } = told(piece, x);
  const [bad] = faults({ ...rest, ...(image && { image: 'a.jpg' }) });
  if (bad) wrong(bad);
  if (id === BASE) {
    const shelf = await readShelf(libraries);
    shelf.details = { ...shelf.details, [piece.id]: { ...shelf.details[piece.id], ...sayings(x) } };
    return writeShelf(libraries, shelf);
  }
  const folder = await ownFolder(libraries, id);
  const file = `pieces/${piece.id.split('/')[1]}.json`;
  await put(folder, file, written(told(await readJson(join(folder, file)), x)));
}
/** The image of a picture, for the administration */
export async function imageOf(libraries, id, key) {
  const image = (await readPacks(libraries)).find((p) => p.id === id)?.pieces.find((p) => p.id === (id === BASE ? key : `${id}/${key}`))?.image;
  return image ? Buffer.from(image.slice(image.indexOf(',') + 1), 'base64') : null;
}

/** Removes a pack, or only some of its pieces with the images nobody else uses */
export async function removePack(libraries, id, only) {
  const folder = await ownFolder(libraries, id);
  if (only && !Array.isArray(only)) wrong('there are no pieces');
  // If they come back some day, they come back on
  const shelf = await readShelf(libraries);
  const forgotten = [...shelf.pieces].filter((p) => (only ? only.includes(p) : p.startsWith(`${id}/`)));
  for (const p of forgotten) shelf.pieces.delete(p);
  if ((!only && shelf.packs.delete(id)) || forgotten.length) await writeShelf(libraries, shelf);
  if (!only) return rm(folder, { recursive: true, force: true });
  const names = (await list(join(folder, 'pieces'))).filter((n) => n.endsWith('.json'));
  const gone = names.filter((n) => only.includes(`${id}/${n.slice(0, -5)}`));
  const card = await readJson(join(folder, 'pack.json')).catch(() => null);
  if (Array.isArray(card?.order)) await put(folder, 'pack.json', written({ ...card, order: card.order.filter((k) => !gone.includes(`${k}.json`)) }));
  const imageOf = async (n) => (await readJson(join(folder, 'pieces', n)).catch(() => null))?.image;
  const images = await Promise.all(gone.map(imageOf));
  for (const n of gone) await rm(join(folder, 'pieces', n), { force: true });
  const used = await Promise.all(names.filter((n) => !gone.includes(n)).map(imageOf));
  for (const image of images) if (typeof image === 'string' && PICTURE.test(image) && !used.includes(image)) await rm(join(folder, 'pictures', image), { force: true });
}

/** Everything there is, for whoever manages it: the images by their link, and with what is wrong */
export async function listPacks(libraries) {
  const [own, shelf] = await Promise.all([list(join(libraries[0], 'packs')), readShelf(libraries)]);
  return (await readPacks(libraries)).map(({ id, card, source, pieces, mistakes }) => ({
    id, ...card, name: isText(card.name) ? card.name : id, own: id !== BASE && own.includes(id), off: shelf.packs.has(id), ...(isText(source) && { source }),
    pieces: pieces.map((p) => ({ ...p, off: isOff(shelf, id, p.id), ...(p.image && { image: `/api/admin/catalogs/${id}/${p.id.split('/').at(-1)}.jpg` }) })),
    mistakes: mistakes.map(({ file, what }) => `${basename(file)}: ${what}`),
  }));
}
