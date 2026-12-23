import { pickLanguage, translateData, translatePage, translator } from '../server/i18n.mjs';
import type { Data } from './data';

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

export const LANGUAGES: [string, string][] = [['en', 'English'], ...Object.entries(LOCALES).map(([id, l]): [string, string] => [id, l.name])];
/** The page is loaded again: the texts are written while it is being built */
export function setLanguage(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch { /* Without storage, the one of the browser */ }
  location.reload();
}

translateData(DATA, t);
if (inBrowser) {
  document.documentElement.lang = LANG;
  translatePage(document.body, t);
}
