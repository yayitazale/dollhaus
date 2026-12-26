// Where the houses, the library and the languages are
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url)).replace(/\/$/, '');
/** What all houses share: catalogue, materials, palettes, colours and meshes */
export const LIBRARY = at('library');
/** `my-library` is not in git: it is where each person keeps the packs they make or are given, as in `data/library` of a server */
export const LIBRARIES = [at('my-library'), LIBRARY];
export const LOCALES = at('locales');
/** `my-houses` is not in git: it is where each person keeps theirs. If one has the same name as one of `houses`, it goes first. Those of `tests/houses` try one thing each and do not go in the server. */
export const HOUSES = [at('my-houses'), at('houses'), at('tests/houses')];

/** Folder of a house, by its name or its path. Without either, the one HOUSE says. */
export function folderOf(house = process.env.HOUSE || 'sample') {
  const folder = [...HOUSES.map((h) => `${h}/${house}`), house].find((f) => existsSync(`${f}/house.json`));
  if (!folder) throw new Error(`There is no house “${house}”. There are: ${houses().join(', ')}`);
  return folder;
}

/** The names of all of them */
export const houses = (folders = HOUSES) => [...new Set(folders.flatMap((h) => (existsSync(h) ? readdirSync(h).filter((n) => existsSync(`${h}/${n}/house.json`)) : [])))].sort();
