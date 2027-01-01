import { Window } from 'happy-dom';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Theme } from '../src/theme';

const window = new Window();
for (const k of ['document', 'localStorage', 'MutationObserver', 'AbortController'] as const) vi.stubGlobal(k, window[k]);
vi.stubGlobal('addEventListener', window.addEventListener.bind(window));
const { setUpTheme } = await import('../src/theme');
const root = document.documentElement;
afterAll(() => vi.unstubAllGlobals());
let page: AbortController;
beforeEach(() => {
  page = new AbortController();
  localStorage.clear();
  delete root.dataset.theme;
});
afterEach(() => page.abort());
const inAnotherTab = (newValue: string | null, key: string | null = 'dollhaus:theme') => window.dispatchEvent(Object.assign(new window.Event('storage'), { key, newValue }));

it('starts with the one saved on any page, and remembers the one chosen', () => {
  localStorage.setItem('dollhaus:theme', 'dark');
  const seen = vi.fn<(t: Theme) => void>();
  const set = setUpTheme(seen, page.signal);
  expect([root.dataset.theme, seen.mock.lastCall]).toEqual(['dark', ['dark']]);
  set('light');
  expect([root.dataset.theme, localStorage.getItem('dollhaus:theme'), seen.mock.lastCall]).toEqual(['light', 'light', ['light']]);
});
it('follows what is chosen in another tab', () => {
  const seen = vi.fn<(t: Theme) => void>();
  setUpTheme(seen, page.signal);
  inAnotherTab('dark');
  expect([root.dataset.theme, seen.mock.lastCall]).toEqual(['dark', ['dark']]);
  inAnotherTab('light', 'dollhaus:language');
  expect(root.dataset.theme).toBe('dark');
  inAnotherTab('auto');
  expect([root.dataset.theme, seen.mock.lastCall]).toEqual([undefined, ['auto']]);
});
