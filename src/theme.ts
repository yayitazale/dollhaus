export type Theme = 'light' | 'dark' | 'auto';
const KEY = 'dollhaus:theme';
const ATTRIBUTE = { light: 'light', dark: 'dark' } as const;
const root = document.documentElement;

/** Light or dark appearance, or that of the device. Remembered in this browser. */
export function setUpTheme(onChange: (t: Theme) => void, signal: AbortSignal) {
  const valid = (x: string | null): Theme => (x === 'light' || x === 'dark' ? x : 'auto');
  let theme: Theme = 'auto';
  // Wherever the page is hosted a theme may already be set: that is the one automatic goes back to
  let fromOutside = root.dataset.theme;
  try {
    theme = valid(localStorage.getItem(KEY));
  } catch { /* Without storage, the appearance lasts as long as the page */ }
  function apply() {
    const v = theme === 'auto' ? fromOutside : ATTRIBUTE[theme];
    if (root.dataset.theme === v) return;
    if (v) root.dataset.theme = v;
    else delete root.dataset.theme;
  }
  const observer = new MutationObserver(() => {
    if (theme !== 'auto' && root.dataset.theme === ATTRIBUTE[theme]) return;
    fromOutside = root.dataset.theme;
    apply();
  });
  observer.observe(root, { attributeFilter: ['data-theme'] });
  signal.addEventListener('abort', () => observer.disconnect());
  const show = (t: Theme) => {
    theme = t;
    apply();
    onChange(t);
  };
  const set = (t: Theme) => {
    show(t);
    try {
      localStorage.setItem(KEY, t);
    } catch { /* Same as when reading */ }
  };
  // Changed in another tab, or in another page before coming back to this one
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) show(valid(e.newValue)); }, { signal });
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    try {
      show(valid(localStorage.getItem(KEY)));
    } catch { /* Same as when reading */ }
  }, { signal });
  show(theme);
  return set;
}
