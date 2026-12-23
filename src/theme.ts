export type Theme = 'light' | 'dark' | 'auto';
const KEY = 'dollhaus:theme';
const ATTRIBUTE = { light: 'light', dark: 'dark' } as const;
const root = document.documentElement;

/** Light or dark appearance, or that of the device. Remembered in this browser. */
export function setUpTheme(onChange: (t: Theme) => void, signal: AbortSignal) {
  let theme: Theme = 'auto';
  // Wherever the page is hosted a theme may already be set: that is the one automatic goes back to
  let fromOutside = root.dataset.theme;
  try {
    const g = localStorage.getItem(KEY);
    if (g === 'light' || g === 'dark') theme = g;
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
  const set = (t: Theme) => {
    theme = t;
    apply();
    try {
      localStorage.setItem(KEY, t);
    } catch { /* Same as when reading */ }
    onChange(t);
  };
  apply();
  onChange(theme);
  return set;
}
