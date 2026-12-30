// Languages. The code is written in English and each file in `locales/` gives the texts of another language, with the English one as key.
// It has no dependencies because the web and the account page both use it in the browser.

/** What this is called in the web. The domain of the page, the image and the repository are apart. */
export const NAME = 'Dollhaus';

/** The logo: a D that is the plan of a home. The black room takes the colour of the text. `npm run icons` makes the image files from it. */
export const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 4 52 56" aria-hidden="true"><path fill="#e8492e" d="M8 6H29V20A11 11 0 0 0 18 31H8Z"/><path fill="#f7a823" d="M8 33H29V58H8V51H16V42H8Z"/><path fill="#0b6e78" fill-rule="evenodd" d="M31 6A26 26 0 0 1 56 31H31ZM40 15.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2Z"/><path fill="currentColor" d="M42 33H56A26 26 0 0 1 31 58V44A11 11 0 0 0 42 33Z"/></svg>';

/**
 * The language of the visitor: the one they chose, the one of their browser or English.
 * @param {Record<string, { name: string, texts: Record<string, string> }>} locales
 * @param {string | null} chosen
 * @param {readonly string[]} wanted
 * @returns {string}
 */
export function pickLanguage(locales, chosen, wanted = []) {
  const there = ['en', ...Object.keys(locales)];
  return [chosen, ...wanted, 'en'].map((l) => there.find((x) => x === l) ?? there.find((x) => x === l?.split('-')[0])).find(Boolean) ?? 'en';
}

/**
 * `t('Hello, {0}', name)`. A text without translation stays as it is: in English if it comes from the code,
 * or in the language each person has written it in if it comes from their house.
 */
export const translator = (texts = {}) => (text, ...args) => {
  const found = Object.hasOwn(texts, text) ? texts[text] : text;
  return args.length ? found.replace(/\{(\d)\}/g, (_, i) => args[i]) : found;
};

/** What the server answers arrives with its values already in place: the text it comes from is looked for */
export function translateAnswer(t, texts, answer) {
  if (Object.hasOwn(texts, answer)) return t(answer);
  for (const key of Object.keys(texts).filter((k) => k.includes('{0}') && !k.startsWith('{0}'))) {
    const parts = new RegExp(`^${key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+)')}$`).exec(answer);
    if (parts) return t(key, ...parts.slice(1));
  }
  return answer;
}

/** Names and explanations in the files of a house and the library */
const VISIBLE = new Set(['name', 'title', 'current', 'houseNow', 'whole', 'reason', 'category', 'kind']);
export function translateData(x, t) {
  if (!x || typeof x !== 'object') return x;
  for (const [k, v] of Object.entries(x)) if (typeof v === 'string' && VISIBLE.has(k)) x[k] = t(v); else translateData(v, t);
  return x;
}

/** The texts written in the HTML */
export function translatePage(root, t) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.data.trim();
    if (text && !['SCRIPT', 'STYLE'].includes(n.parentElement.tagName)) n.data = n.data.replace(text, () => t(text));
  }
  for (const a of ['title', 'aria-label', 'placeholder']) for (const e of root.querySelectorAll(`[${a}]`)) e.setAttribute(a, t(e.getAttribute(a)));
}
