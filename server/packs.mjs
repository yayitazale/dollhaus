// The catalogue: packs of pieces, one file each, that add up. The server, Vite, the checker and the tests use it.
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE, cardFaults, faults, ID, isObject, MAX_PICTURE, PICTURE, written } from './pieces.mjs';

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
  const { name, author, license, version } = card;
  return { id, card: { name, author, license, version }, pieces: named || id === BASE ? sorted : [], mistakes };
}

/** All the packs of some libraries, the one of the program first */
export async function readPacks(libraries) {
  const found = await Promise.all(libraries.map((l) => readdir(join(l, 'packs'), { withFileTypes: true }).catch(() => [])));
  const names = found.flat().filter((d) => (d.isDirectory() || d.isSymbolicLink()) && !d.name.startsWith('.')).map((d) => d.name);
  const ids = [...new Set([BASE, ...names.sort()])];
  return Promise.all(ids.map((id) => (ID.test(id) ? readPack(id, libraries) : { id, card: {}, pieces: [], mistakes: [{ file: `packs/${id}`, what: 'the name of a pack can only have lowercase letters, numbers and hyphens, up to 40' }] })));
}

/** The catalogue as the web wants it. `leaveOut` hears what is wrong with each piece that does not come. */
export async function readCatalog(libraries, leaveOut) {
  const packs = await readPacks(libraries);
  for (const m of packs.flatMap((p) => p.mistakes)) leaveOut(m);
  const all = packs.flatMap((p) => p.pieces);
  return {
    furniture: all.filter((p) => p.type !== 'picture'), pictures: all.filter((p) => p.type === 'picture'),
    // Whose the pieces of the others are. The one of the program is in the credits.
    packs: packs.filter((p) => p.id !== BASE && p.pieces.length).map(({ id, card }) => ({ id, ...card })),
  };
}

/** What cannot be written in the catalogue, said for whoever sent it */
export class BadPack extends Error {}
const MOST_PIECES = 1000;

/**
 * Writes pieces in a pack of `library`, on top of those of the same name; the rest of the pack stays. Nothing is written if anything is wrong.
 * `card` is its `pack.json`, needed if the pack is new. `pictures` are the images, in base64, by the name of their file.
 */
export async function writePack(library, libraries, id, { card, pieces, pictures = {} } = {}) {
  const wrong = (what) => {
    throw new BadPack(what);
  };
  if (!ID.test(id) || id === BASE) wrong(`a pack cannot be called “${id}”`);
  if (!isObject(pieces) || !Object.keys(pieces).length || !isObject(pictures)) wrong('there are no pieces');
  if (Object.keys(pieces).length > MOST_PIECES) wrong(`there are more than ${MOST_PIECES} pieces`);
  for (const [key, p] of Object.entries(pieces)) {
    const [what] = ID.test(key) ? faults(p) : ['the name can only have lowercase letters, numbers and hyphens, up to 40'];
    if (what) wrong(`${key}: ${what}`);
  }
  const folders = libraries.map((l) => join(l, 'packs', id));
  if (card !== undefined) cardFaults(card).forEach(wrong);
  else if (!(await Promise.all(folders.map(list))).flat().includes('pack.json')) wrong('“pack.json” missing: it says the name of the pack, its author and its license');
  const images = [...new Set(Object.values(pieces).flatMap((p) => p.image ?? []))].map((name) => {
    const data = Object.hasOwn(pictures, name) && typeof pictures[name] === 'string' ? Buffer.from(pictures[name], 'base64') : wrong(`there is no “${name}” in its folder “pictures”`);
    if (data.length > MAX_PICTURE) wrong(`“${name}” takes up ${Math.round(data.length / 1000)} kB, and the most is ${MAX_PICTURE / 1000}`);
    // How every JPEG starts
    if (!PICTURE.test(name) || data[0] !== 0xff || data[1] !== 0xd8) wrong(`“${name}” is not a JPEG`);
    return [name, data];
  });

  const folder = join(library, 'packs', id);
  for (const f of ['pieces', 'pictures']) await mkdir(join(folder, f), { recursive: true });
  const put = async (file, data) => {
    const temporary = join(folder, `.${randomUUID()}.tmp`);
    await writeFile(temporary, data);
    await rename(temporary, join(folder, file));
  };
  // The images first: that way no piece is ever without its own
  for (const [name, data] of images) await put(`pictures/${name}`, data);
  for (const [key, p] of Object.entries(pieces)) await put(`pieces/${key}.json`, written(p));
  if (card !== undefined) {
    const { name, author, license, version, order } = card;
    const there = new Set([...Object.keys(pieces), ...(await Promise.all(folders.map((f) => list(join(f, 'pieces'))))).flat().map((n) => n.slice(0, -5))]);
    // A few pieces of a pack bring only their order: the rest stay behind them, in the one they had
    const had = (await readJson(join(folder, 'pack.json')).catch(() => null))?.order;
    const sorted = [...new Set([order, had].filter(Array.isArray).flat())].filter((k) => there.has(k));
    await put('pack.json', written({ name, author, license, version, order: sorted.length ? sorted : undefined }));
  }
}
