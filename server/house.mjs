// Reads a house and the library from their files, and puts them in the web. Used by the server, Vite and the tests.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bareStyle } from './bare.mjs';
import { bend, outlineOf } from './curves.mjs';
import { currentId, WHOLE } from './floors.mjs';
import { spacesAfter } from './outside.mjs';
import { goneFloors, namesAfter } from './storeys.mjs';
import { readCatalog } from './packs.mjs';
import { unitLights } from './strips.mjs';

/** A house or library file that is missing or badly written. The message says which one and why. */
export class BadData extends Error {}

const wrong = (file, why) => {
  throw new BadData(`${file}: ${why}`);
};
/** Besides these two, a house can have more floors, with whatever name it gives them */
const HOME = 'home';
/** A garage is one more floor, but it can also be on its own, with no `elevation`. One called like this needs not say what it is. */
const GARAGE = 'garage';
const isGarage = (e) => e.id === GARAGE || e.garage === true;
const FLOOR = /^[a-z][a-z0-9-]{0,31}$/;
/** Whether a space can have that name. `whole` is how the web calls all of them together. */
export const isSpace = (id) => typeof id === 'string' && FLOOR.test(id) && id !== WHOLE;
/** Whether a design is for that space. Those of the whole house are for all of them. */
export const isFor = (design, space) => design.space === space || design.space === WHOLE;
/** Path inside the folder of the house, without leaving it */
const PATH = /^(?!.*\.\.)[\w-][\w./-]*\.json$/;
/** What each file has to bring for the web to start */
const BRINGS = {
  data: ['rooms', 'terraces', 'walls', 'fixtures', 'entrance', 'clearHeight'],
  style: ['id', 'name', 'materials', 'rooms'],
  layout: ['id', 'name', 'furniture'],
};
/** A home that is only a plan does without these: it opens empty and in the colour of cement */
const OPTIONAL = ['style', 'layout'];
const LIBRARY = {
  finishes: ['walls', 'woods', 'stones'],
  materials: null,
  palettes: null,
};

async function readJson(file) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    wrong(file, err.code === 'ENOENT' ? 'does not exist' : `cannot be read (${err.code})`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    wrong(file, `is not valid JSON. ${err.message}`);
  }
}
/** `keys`: those it must have, or null if it is a list */
function requireId(x, keys, file) {
  if (!keys) return Array.isArray(x) ? x : wrong(file, 'has to be a list');
  if (!x || typeof x !== 'object' || Array.isArray(x)) wrong(file, 'has to be an object');
  const missing = keys.filter((k) => x[k] === undefined);
  return missing.length ? wrong(file, `${missing.map((k) => `“${k}”`).join(', ')} missing`) : x;
}
/** Those that start from another, or that change several floors at once, in name order */
async function derivedFrom(folder) {
  const names = await readdir(folder).catch((err) => (err.code === 'ENOENT' ? [] : wrong(folder, `cannot be read (${err.code})`)));
  const all = await Promise.all(names.filter((n) => n.endsWith('.json')).sort().map(async (n) => requireId(await readJson(join(folder, n)), ['id', 'name'], join(folder, n))));
  return all.filter((x) => x.base || x.floors);
}
/** The part each floor has in the designs of the whole house, even if nothing changes on it: that way all of them know which one is on */
function partsOf(designs, { id }, layout, floors) {
  return designs.map(({ floors: parts, id: design, name, reason }) => {
    const unknown = Object.keys(requireId(parts, [], `layouts, “${design}”, “floors”`)).filter((x) => !floors.includes(x));
    if (unknown.length) wrong(`layouts, “${design}”`, `“floors” has “${unknown[0]}”, which is not a floor of the house. There are: ${floors.join(', ')}`);
    return { ...parts[id], id: design, name, reason, base: layout.id, house: true };
  });
}

/** The files `house.json` names, with their path inside the folder */
async function readCard(folder) {
  const file = join(folder, 'house.json');
  const card = requireId(await readJson(file), ['spaces'], file);
  requireId(card.spaces, null, `${file}, “spaces”`);
  for (const e of card.spaces) {
    requireId(e, ['id', 'name', 'title', 'current', 'whole', 'data'], `${file}, “spaces”`);
    if (!isSpace(e.id)) wrong(file, `the space “${e.id}” cannot have that name; use ${HOME}, ${GARAGE} or, for another floor, lowercase letters, numbers and hyphens`);
    if (e.elevation === undefined ? e.id !== HOME && !isGarage(e) : !Number.isFinite(e.elevation)) wrong(file, `the space “${e.id}” needs “elevation”: how many metres its floor is above that of “home”. Only a garage on its own, with “garage”: true, does without it`);
    for (const k of Object.keys(BRINGS)) if (!(OPTIONAL.includes(k) && e[k] === undefined) && !PATH.test(e[k])) wrong(file, `“${k}” is not a path inside the folder: ${e[k]}`);
  }
  const ids = card.spaces.map((e) => e.id);
  if (!ids.includes('home')) wrong(file, 'the “home” space is missing');
  if (new Set(ids).size < ids.length) wrong(file, 'a space is repeated');
  return card;
}

/** The plan of a floor, with its curved walls worked out and the light of its wall units in them */
const bent = (home, file) => {
  try {
    return unitLights(bend(home));
  } catch (err) {
    return wrong(file, err.message);
  }
};

/** A space as the web wants it. Derived styles and layouts go with the space they start from. */
async function readSpace(folder, card, derived, proposals, floors) {
  const e = { ...card, ...(isGarage(card) && { garage: true }) };
  for (const [k, keys] of Object.entries(BRINGS)) if (card[k] !== undefined) e[k] = requireId(await readJson(join(folder, card[k])), keys, join(folder, card[k]));
  e.data = bent(e.data, join(folder, card.data));
  e.style ??= bareStyle(e.data.rooms.map((z) => z.id), e.data.terraces.map((z) => z.id));
  if (!e.layout) Object.assign(e, { bare: true, layout: { id: 'current', name: '', furniture: [] } });
  return { ...e, derived: derived.filter((x) => x.base === e.style.id), proposals: [...partsOf(proposals.filter((x) => x.floors), e, e.layout, floors), ...proposals.filter((x) => !x.floors && x.base === e.layout.id)] };
}

/**
 * Everything the web needs from a house.
 * `house`: folder with its `house.json`. `libraries`: folders with the shared files; for each one, the first found is used. Packs add up.
 * `outside`: the measures of the outside that have been put right, and the floors that have been added, taken away or renamed, in order.
 * `leaveOut` hears about each piece of the catalogue that is wrong and the house opens without it. If it is not given, the house does not open.
 */
export async function readData({ house, libraries, outside = [], leaveOut = ({ file, what }) => wrong(file, what) }) {
  const card = await readCard(house);
  const [derived, proposals] = await Promise.all([derivedFrom(join(house, 'styles')), derivedFrom(join(house, 'layouts'))]);
  const floors = card.spaces.map((e) => e.id);
  const spaces = spacesAfter(Object.fromEntries(await Promise.all(card.spaces.map(async (e) => [e.id, await readSpace(house, e, derived, proposals, floors)]))), outside);
  // With a floor taken away, what is saved is still of the whole house, even if only one is left
  if (goneFloors(outside).length) spaces.home = { ...spaces.home, several: true };
  if (typeof card.current === 'string') spaces.home.houseNow = card.current;

  const library = await readLibrary(libraries);
  library.catalog = await readCatalog(libraries, leaveOut);
  if (!library.catalog.furniture.length) wrong(join(libraries.at(-1), 'packs'), 'there is no catalogue');

  // Meshes are heavy: only those of the furniture in the house are sent
  const furniture = Object.values(spaces).flatMap((e) => [e.layout, ...e.proposals].flatMap((d) => [...(d.base ? [] : d.furniture), ...(d.added ?? []), ...(d.retired ?? [])]));
  return { spaces, ...library, models: await readModels(libraries, [...furniture, ...library.catalog.furniture]) };
}

/** What the web needs to take the pictures of some pieces, without any house */
export async function readStudio(libraries, pieces, locales) {
  const home = { id: 'home', data: { rooms: [], terraces: [], fixtures: [], lights: [], clearHeight: 2.5 }, style: { materials: {} }, layout: { furniture: [] }, derived: [], proposals: [] };
  return { studio: true, locales, spaces: { home }, ...(await readLibrary(libraries)), catalog: { furniture: [], pictures: [] }, models: await readModels(libraries, pieces) };
}

/** The first of some libraries that has a file */
async function firstIn(libraries, name) {
  for (const b of libraries) if ((await readdir(join(b, name, '..')).catch(() => [])).includes(name.split('/').at(-1))) return join(b, name);
  return null;
}
async function readLibrary(libraries) {
  return Object.fromEntries(await Promise.all(Object.entries(LIBRARY).map(async ([k, keys]) => {
    const file = (await firstIn(libraries, `${k}.json`)) ?? join(libraries.at(-1), `${k}.json`);
    return [k, requireId(await readJson(file), keys, file)];
  })));
}
async function readModels(libraries, pieces) {
  const models = {};
  for (const type of new Set(pieces.map((m) => m.type))) {
    const file = /^[\w-]+$/.test(type) && (await firstIn(libraries, `models/${type}.json`));
    if (file) models[type] = requireId(await readJson(file), ['data', 'unit', 'parts'], file);
  }
  return models;
}

/**
 * The houses in some folders, each in its own, which gives its id. If one is in several, the first is used, whole.
 * The name is that of its house.json; if it cannot be read, the id, so that it is seen to exist and opening it says what is wrong.
 */
export async function listHouses(folders) {
  const houses = new Map();
  for (const c of folders)
    for (const d of await readdir(c, { withFileTypes: true }).catch(() => []))
      if ((d.isDirectory() || d.isSymbolicLink()) && /^[a-z0-9][a-z0-9-]{0,31}$/.test(d.name) && !houses.has(d.name)) houses.set(d.name, join(c, d.name));
  const list = await Promise.all([...houses].map(async ([id, folder]) => {
    const { name, description } = (await readJson(join(folder, 'house.json')).catch(() => null)) ?? {};
    return { id, folder, name: typeof name === 'string' && name ? name : id, description: typeof description === 'string' ? description : '' };
  }));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** The languages of the web besides English, each in `<code>.json`. For each one, the first found is used. */
export async function readLocales(folders) {
  const locales = {};
  for (const c of folders)
    for (const n of (await readdir(c).catch(() => [])).filter((x) => /^[a-z]{2,3}(-[A-Z]{2})?\.json$/.test(x)).sort())
      locales[n.slice(0, -5)] ??= requireId(await readJson(join(c, n)), ['name', 'texts'], join(c, n));
  return locales;
}

/** Just enough to draw the small plan of a house and say how big it is, garage apart, or null if it cannot be read */
export async function planOf(folder, outside = []) {
  try {
    const { spaces } = await readCard(folder);
    const read = await Promise.all(spaces.map(async (e) => [e.id, { ...e, ...(isGarage(e) && { garage: true }), data: await readJson(join(folder, e.data)), layout: { furniture: [] }, proposals: [] }]));
    const floors = Object.values(spacesAfter(Object.fromEntries(read), outside)).filter((e) => !isGarage(e));
    const rooms = floors.flatMap((e) => e.data.rooms);
    const v = bend(floors.find((e) => e.id === 'home').data);
    return { floors: floors.length, rooms: rooms.length, surface: rooms.reduce((n, z) => n + (z.surface || 0), 0), zones: v.rooms.map((z) => z.polygon), air: v.terraces.map((z) => z.polygon), walls: v.walls.filter((m) => !m.arc).map((m) => m.rect), curves: v.walls.filter((m) => m.arc).map(outlineOf) };
  } catch {
    return null;
  }
}

/** The floors of a house and its garages, `{ id, name }`, as `wholeFiles` wants them, after its changes. None if it cannot be read. */
export const spacesOf = async (folder, outside = []) => namesAfter((await readCard(folder).catch(() => ({ spaces: [] }))).spaces, outside);

/** The designs that every house has without anyone giving them a name, as `builtIn` in `src/variant.ts`. None if the house cannot be read. */
export async function designNames(folder, outside = []) {
  const { spaces, current } = await readCard(folder).catch(() => ({ spaces: [] }));
  if (!spaces.length) return [];
  const home = spaces.find((e) => e.id === HOME);
  const [space, name] = namesAfter(spaces, outside).length > 1 ? [WHOLE, current ?? 'Current house'] : [HOME, home.current];
  return [
    ...(spaces.every((e) => e.layout === undefined) ? [] : [{ space, id: currentId(space), name, ...(home.date && { date: home.date }) }]),
    { space, id: 'empty', name: 'Empty, in cement' },
  ];
}

const GAP = /(<script type="application\/json" id="data">)[^<]*(<\/script>)/;
/** The web with that data inside. Without "<", nothing in it can close the tag. */
export function withData(html, data) {
  if (!GAP.test(html)) throw new Error('The web has no place for the data of the house');
  return html.replace(GAP, (_, opens, closes) => opens + JSON.stringify(data).replaceAll('<', '\\u003c') + closes);
}
