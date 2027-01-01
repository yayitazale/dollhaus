import { Window } from 'happy-dom';
import { afterEach, beforeEach, expect, it } from 'vitest';

// The page of a browser, only for this file: see lists.test.mjs
const window = new Window();
const { document, localStorage, matchMedia, MutationObserver, AbortController } = window;
Object.assign(globalThis, { document, localStorage, matchMedia, MutationObserver, addEventListener: window.addEventListener.bind(window) });
const { languageChoice, setUpTheme, themeChoice } = await import('../server/choices.mjs');

const root = document.documentElement;
const t = (x) => x;
const KEY = 'dollhaus:theme';
let page;
/** What is applied, and the button that says it is pressed */
const now = () => [root.dataset.theme, document.querySelector('[aria-pressed="true"]').value];
const open = () => {
  setUpTheme(page.signal);
  document.body.replaceChildren(themeChoice(t));
};
beforeEach(() => {
  page = new AbortController();
  localStorage.clear();
  delete root.dataset.theme;
});
afterEach(() => page.abort());
const inAnotherTab = (newValue, key = KEY) => window.dispatchEvent(Object.assign(new window.Event('storage'), { key, newValue }));

it('starts with the appearance saved on any page, and remembers the one chosen', () => {
  localStorage.setItem(KEY, 'dark');
  root.dataset.early = 'dark';
  open();
  expect([...now(), root.dataset.early]).toEqual(['dark', 'dark', undefined]);
  document.querySelector('[aria-label="Light"]').click();
  expect([...now(), localStorage.getItem(KEY)]).toEqual(['light', 'light', 'light']);
  document.querySelector('[aria-label="Automatic"]').click();
  expect([...now(), localStorage.getItem(KEY)]).toEqual([undefined, 'auto', 'auto']);
});
it('follows what is chosen in another tab', () => {
  open();
  inAnotherTab('dark');
  expect(now()).toEqual(['dark', 'dark']);
  inAnotherTab('es', 'dollhaus:language');
  expect(now()).toEqual(['dark', 'dark']);
  inAnotherTab('auto');
  expect(now()).toEqual([undefined, 'auto']);
});
it('offers the languages there are, only if there is something to choose', () => {
  expect(languageChoice(t, {}, 'en')).toBe(null);
  const row = languageChoice(t, { es: { name: 'Español' } }, 'es');
  expect([[...row.querySelectorAll('option')].map((o) => o.textContent), row.querySelector('select').value]).toEqual([['English', 'Español'], 'es']);
});
