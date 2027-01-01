/*
 * The pictures of the layouts, for their cards. Each one takes a moment to draw, so they are made one by one, only those in sight and
 * when nothing else is being done. One that is already made is not made again until what it shows changes.
 */
import { isVisible, LOOK } from './thumbnails';

/** How long nothing has to have been touched, in milliseconds */
const CALM = 600;
/** Those kept, at most: each change of a design is a new one */
const KEPT = 80;
const done = new Map<string, string>();
/** The last one of each card, which is on show while the new one is made */
const last = new Map<string, string>();
let waiting: { img: HTMLImageElement; card: string; key: string; shoot: () => Promise<Blob | null> }[] = [];
let busy = false;
let touched = 0;
let pressed = false;

for (const [type, down] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['keydown', undefined], ['wheel', undefined], ['input', undefined]] as const) {
  globalThis.addEventListener?.(type, () => {
    touched = performance.now();
    if (down !== undefined) pressed = down;
  }, { capture: true, passive: true });
}

async function draw() {
  waiting = waiting.filter((x) => x.img.isConnected);
  busy = !!waiting.length;
  if (!busy) return;
  const calm = !pressed && !document.hidden && performance.now() - touched > CALM;
  const dialog = document.querySelector('dialog[open]');
  const next = calm ? waiting.find((x) => isVisible(x.img) && (!dialog || dialog.contains(x.img))) : undefined;
  if (!next) return void setTimeout(draw, LOOK);
  waiting = waiting.filter((x) => x.key !== next.key || x.img !== next.img);
  if (!done.has(next.key)) {
    try {
      const blob = await next.shoot();
      if (blob) done.set(next.key, URL.createObjectURL(blob));
    } catch (err) {
      console.warn(err);
    }
    // The oldest go, but not those on show
    const shown = new Set(last.values());
    for (const [key, url] of done) {
      if (done.size <= KEPT) break;
      if (shown.has(url)) continue;
      URL.revokeObjectURL(url);
      done.delete(key);
    }
  }
  const url = done.get(next.key);
  if (url) {
    last.set(next.card, url);
    next.img.src = url;
  }
  setTimeout(draw, 60);
}

/** A picture for a card. `card` is which one, `key` what is on it. */
export function preview(card: string, key: string, shoot: () => Promise<Blob | null>): HTMLElement {
  const box = document.createElement('picture');
  box.className = 'shot';
  const img = Object.assign(document.createElement('img'), { alt: '' });
  box.append(img);
  const url = done.get(key) ?? last.get(card);
  if (url) img.src = url;
  if (done.has(key)) last.set(card, url!);
  else {
    waiting.push({ img, card, key, shoot });
    if (!busy) {
      busy = true;
      setTimeout(draw, LOOK);
    }
  }
  return box;
}
