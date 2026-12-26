import { pickLanguage, translateData, translatePage, translator } from '../server/i18n.mjs';
import type { Data } from './data';
import { ENGLISH, type SearchWords } from './search';

const KEY = 'dollhaus:language';

/** They come inside the page: put there by the server when serving it, or by Vite when building it. In the tests, by `tests/setup.ts`. */
export const DATA: Data = (globalThis as { houseData?: Data }).houseData ?? JSON.parse(document.getElementById('data')!.textContent!);
const LOCALES = DATA.locales ?? {};

function chosen() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
const inBrowser = typeof document !== 'undefined';
export const LANG: string = inBrowser ? pickLanguage(LOCALES, chosen(), navigator.languages) : 'en';
/** The text in the language of the visitor. `{0}`, `{1}`… are replaced by the values that follow. */
export const t: (text: string, ...args: (string | number)[]) => string = translator(LOCALES[LANG]?.texts);

/** What the catalogue is searched with. A language without its own words finds what the names say. */
export const SEARCH_WORDS: SearchWords = LANG === 'en' ? ENGLISH : { skip: [], words: {}, ...LOCALES[LANG]?.search };
const originals = new Map(Object.entries(LOCALES[LANG]?.texts ?? {}).map(([en, other]) => [other, en]));
/** The English text a translated one comes from */
export const inEnglish = (text: string) => originals.get(text);

export const LANGUAGES: [string, string][] = [['en', 'English'], ...Object.entries(LOCALES).map(([id, l]): [string, string] => [id, l.name])];
/** The page is loaded again: the texts are written while it is being built */
export function setLanguage(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch { /* Without storage, the one of the browser */ }
  location.reload();
}

/** The pieces of the packs as their files say, before being translated: that is how they are shared */
export const ORIGINALS = new Map([...DATA.catalog.furniture, ...DATA.catalog.pictures].filter((p) => p.id.includes('/')).map((p) => [p.id, { ...p }]));
translateData(DATA, t);
if (inBrowser) {
  document.documentElement.lang = LANG;
  translatePage(document.body, t);
}
