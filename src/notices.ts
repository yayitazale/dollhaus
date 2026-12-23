let clock = 0;
/** Short message that goes away by itself */
export function notify(t: string) {
  const e = document.getElementById('warn')!;
  e.textContent = t;
  e.hidden = false;
  clearTimeout(clock);
  clock = window.setTimeout(() => (e.hidden = true), 4500);
}
