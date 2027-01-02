// The appearance, the language and the units: the same controls on every page, in the homes (`src/main.ts`) and in `account.html`.
// They bring their own style, so that they look the same in both. What is chosen is remembered in this browser.
import { el, icon } from './lists.mjs';
import { UNITS_KEY } from './units.mjs';

const THEME = 'dollhaus:theme';
const LANGUAGE = 'dollhaus:language';
const root = document.documentElement;
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, x) => { try { localStorage.setItem(key, x); } catch { /* Without storage, it lasts as long as the page */ } };
const valid = (x) => (x === 'light' || x === 'dark' ? x : 'auto');

const STYLE = `
.appearance { flex: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5px; border: var(--border); border-radius: 8px; overflow: hidden; background: var(--edge); }
.appearance.appearance button { width: auto; min-width: 38px; min-height: 38px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 0; background: var(--panel); color: inherit; }
.appearance.appearance button:hover { background: var(--tint); }
.appearance.appearance button[aria-pressed='true'] { background: var(--ink); color: var(--panel); }
.appearance.appearance button:focus-visible { outline-offset: -4px; }
.language { display: flex; align-items: center; gap: 13px; min-height: 48px; padding: 4px 10px; font-weight: 500; cursor: pointer; }
.language span { flex: 1; }
.language.language select { flex: none; width: auto; min-height: 40px; padding: 0 10px; font: inherit; font-size: 16px; color: var(--ink); background: var(--panel); border: var(--border); border-radius: 8px; }
:is(.appearance, .language) svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
`;
const style = el('style', { textContent: STYLE });

let theme = 'auto';
/** The one of wherever the page is hosted, if it has one: that is the one automatic goes back to */
let fromOutside;
function apply() {
  const now = theme === 'auto' ? fromOutside : theme;
  if (root.dataset.theme !== now) {
    if (now) root.dataset.theme = now;
    else delete root.dataset.theme;
  }
  for (const b of document.querySelectorAll('.appearance button')) b.setAttribute('aria-pressed', String(b.value === theme));
}
function show(x) {
  theme = valid(x);
  apply();
}
/** Puts the appearance that was chosen, and follows what is chosen in other tabs. Until then, a script in the head of each page has it in `data-early`. */
export function setUpTheme(signal) {
  document.head.append(style);
  fromOutside = root.dataset.theme;
  const observer = new MutationObserver(() => {
    if (theme !== 'auto' && root.dataset.theme === theme) return;
    fromOutside = root.dataset.theme;
    apply();
  });
  observer.observe(root, { attributeFilter: ['data-theme'] });
  signal?.addEventListener('abort', () => observer.disconnect());
  addEventListener('storage', (e) => { if (e.key === THEME || e.key === null) show(e.newValue); }, { signal });
  // Coming back to a page the browser had kept
  addEventListener('pageshow', (e) => { if (e.persisted) show(read(THEME)); }, { signal });
  show(read(THEME));
  delete root.dataset.early;
}
/** Light, dark or that of the device, only with icons */
export const themeChoice = (t, where = '') => el('div', { className: `appearance ${where}`, role: 'group', 'aria-label': t('Appearance') },
  [['light', 'sun', t('Light')], ['dark', 'moon', t('Dark')], ['auto', 'contrast', t('Automatic')]].map(([id, stroke, name]) => el('button', { type: 'button', value: id, title: name, 'aria-label': name, 'aria-pressed': String(id === theme), onclick: () => {
    show(id);
    write(THEME, id);
  } }, icon(stroke))));

export const savedLanguage = () => read(LANGUAGE);
/** The language, if there is more than one. The page is loaded again: the texts are written while it is being built. */
export function languageChoice(t, locales, now) {
  const all = [['en', 'English'], ...Object.entries(locales).map(([id, l]) => [id, l.name])];
  if (all.length < 2) return null;
  return el('label', { className: 'language' }, icon('globe'), el('span', { textContent: t('Language') }), el('select', { onchange: (e) => {
    write(LANGUAGE, e.target.value);
    location.reload();
  } }, all.map(([value, textContent]) => el('option', { value, textContent, selected: value === now }))));
}
/**
 * Metres or feet and inches, and the page is loaded again, as with the language. `keep`: saves it in the account of whoever has one,
 * so that it is the same on any device.
 */
export function unitsChoice(t, now, keep) {
  const select = el('select', { onchange: async () => {
    try {
      await keep?.(select.value);
    } catch (err) {
      // It stays as it was
      console.error(err);
      select.value = now;
      return;
    }
    write(UNITS_KEY, select.value);
    location.reload();
  } }, [['metric', 'm, cm'], ['imperial', 'ft, in']].map(([value, textContent]) => el('option', { value, textContent, selected: value === now })));
  return el('label', { className: 'language' }, icon('ruler'), el('span', { textContent: t('Units') }), select);
}
