// The catalogue: packs of pieces, one file each, that add up. The server, Vite, the checker and the tests use it.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** The pack that comes with the program. Only its pieces go without the name of the pack in front: saved designs already use those ids. */
export const BASE = 'dollhaus';
/** Names of packs and of pieces */
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** Before there were packs, those of a catalog.json could be anything */
const OLD_ID = /^[\w.-]{1,80}$/;
const PICTURE = /^[\w-]+\.jpg$/;
/** They go inside the page, and everybody who opens a home downloads them */
export const MAX_PICTURE = 500_000;
/** What says where a piece is and what has been done to it, which is of each design */
const NOT_OF_A_PIECE = ['id', 'room', 'center', 'turn', 'locked', 'group', 'removed', 'cluster', 'like'];

const isText = (x) => typeof x === 'string' && x.trim() !== '';
const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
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

/** What is wrong in a piece, whatever the program knows how to draw. Nothing if it is right. */
function faults(p) {
  if (!isObject(p)) return ['has to be an object'];
  const r = [];
  for (const k of ['name', 'type', ...(p.type === 'picture' ? [] : ['category'])]) if (!isText(p[k])) r.push(`“${k}” has to be a text`);
  if (!Array.isArray(p.size) || p.size.length !== 3 || !p.size.every((n) => Number.isFinite(n) && n > 0 && n < 5)) r.push('“size” has to be [width, depth, height] in metres, each of less than 5');
  for (const k of NOT_OF_A_PIECE) if (p[k] !== undefined) r.push(k === 'id' ? 'its id is the name of the file: remove “id”' : `“${k}” belongs to a design, not to a piece of the catalogue`);
  if (p.image !== undefined) {
    if (p.type !== 'picture') r.push('only a “picture” can have “image”');
    else if (typeof p.image !== 'string' || !PICTURE.test(p.image)) r.push('“image” has to be the name of a .jpg of the folder “pictures”');
    if (!isText(p.credit)) r.push('“image” needs “credit”: whose it is and under which license');
  }
  return r;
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
    if (!mistakes.length) for (const k of ['name', 'author', 'license']) if (!isText(card[k])) say(cards[0], `“${k}” has to be a text`);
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
  return { id, pieces: named || id === BASE ? sorted : [], mistakes };
}

/** All the packs of some libraries, the one of the program first */
export async function readPacks(libraries) {
  const found = await Promise.all(libraries.map((l) => readdir(join(l, 'packs'), { withFileTypes: true }).catch(() => [])));
  const names = found.flat().filter((d) => (d.isDirectory() || d.isSymbolicLink()) && !d.name.startsWith('.')).map((d) => d.name);
  const ids = [...new Set([BASE, ...names.sort()])];
  return Promise.all(ids.map((id) => (ID.test(id) ? readPack(id, libraries) : { id, pieces: [], mistakes: [{ file: `packs/${id}`, what: 'the name of a pack can only have lowercase letters, numbers and hyphens, up to 40' }] })));
}

/** The catalogue as the web wants it. `leaveOut` hears what is wrong with each piece that does not come. */
export async function readCatalog(libraries, leaveOut) {
  const packs = await readPacks(libraries);
  for (const m of packs.flatMap((p) => p.mistakes)) leaveOut(m);
  const all = packs.flatMap((p) => p.pieces);
  return { furniture: all.filter((p) => p.type !== 'picture'), pictures: all.filter((p) => p.type === 'picture') };
}
