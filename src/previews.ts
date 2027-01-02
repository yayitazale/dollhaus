/*
 * The pictures of the layouts, for their cards. Each one takes a moment to draw, so they are made one by one, only those in sight and
 * when nothing else is being done. One that is drawn is left on the server, and in this browser, and is not drawn again until what it
 * shows changes.
 */
import type { Shelf } from './storage';
import { isVisible, LOOK } from './thumbnails';

/** How long nothing has to have been touched, in milliseconds */
const CALM = 600;
/** Those kept, at most: each change of a design is a new one */
const KEPT = 80;
/** To be changed when the pictures are drawn in another way, so that those left from before are not used */
export const RECIPE = 1;
const done = new Map<string, string>();
/** The last one of each card, which is on show while the new one is made */
const last = new Map<string, string>();
interface Asked {
  img: HTMLImageElement;
  card: string;
  key: string;
  shoot: () => Promise<Blob | null>;
  /** The name it is left under */
  name: () => string;
  /** It is drawn even if it is not in sight: what has just been saved */
  anyway: boolean;
}
let waiting: Asked[] = [];
/** Those being looked for where they are left, and those that were not there */
const looking = new Map<string, Promise<string | undefined>>();
const missing = new Set<string>();
let busy = false;
let touched = 0;
let pressed = false;

for (const [type, down] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['keydown', undefined], ['wheel', undefined], ['input', undefined]] as const) {
  globalThis.addEventListener?.(type, () => {
    touched = performance.now();
    if (down !== undefined) pressed = down;
  }, { capture: true, passive: true });
}

/** Where the pictures are left for everybody: nowhere without a server */
let shelf: Promise<Shelf | undefined> = Promise.resolve(undefined);
export const keptOn = (s: Promise<Shelf | undefined> | undefined) => {
  shelf = Promise.resolve(s).catch(() => undefined);
};

/** 26 hex digits from a text, to tell one picture from another. Also without HTTPS, where there is no `crypto.subtle`. */
export function fingerprint(text: string): string {
  const half = (seed: number) => {
    let [a, b] = [0xdeadbeef ^ seed, 0x41c6ce57 ^ seed];
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0').slice(-13);
  };
  return half(1) + half(2);
}

/** This browser's own, which is all there is without a server. Where there is no such thing, nothing is kept. */
const LOCAL = 'dollhaus:previews';
const address = (name: string) => new URL(`api/previews/${name}`, location.href).href;
const here: Shelf = {
  load: async (name) => (await (await caches.open(LOCAL)).match(address(name)))?.blob() ?? null,
  keep: async (name, jpeg) => {
    const box = await caches.open(LOCAL);
    await box.put(address(name), new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }));
    for (const old of (await box.keys()).slice(0, -KEPT)) await box.delete(old);
  },
};

/** The one that was left, if there is one */
async function left(key: string, name: () => string): Promise<string | undefined> {
  const others = await shelf;
  const called = name();
  const blob = (await here.load(called).catch(() => null)) ?? (await others?.load(called).catch(() => null));
  if (blob && !done.has(key)) done.set(key, URL.createObjectURL(blob));
  return done.get(key);
}
async function leave(name: () => string, jpeg: Blob) {
  const called = name();
  await here.keep(called, jpeg).catch(() => {});
  await (await shelf)?.keep(called, jpeg).catch((err) => console.warn(err));
}
/** The oldest go, but not those on show */
function trim() {
  const shown = new Set(last.values());
  for (const [key, url] of done) {
    if (done.size <= KEPT) break;
    if (shown.has(url)) continue;
    URL.revokeObjectURL(url);
    done.delete(key);
  }
}
function put(x: Asked, url: string) {
  last.set(x.card, url);
  x.img.src = url;
}

async function draw() {
  waiting = waiting.filter((x) => x.img.isConnected);
  busy = !!waiting.length;
  if (!busy) return;
  const calm = !pressed && !document.hidden && performance.now() - touched > CALM;
  const dialog = document.querySelector('dialog[open]');
  const next = calm ? waiting.find((x) => (x.anyway || isVisible(x.img)) && (!dialog || dialog.contains(x.img))) : undefined;
  if (!next) return void setTimeout(draw, LOOK);
  waiting = waiting.filter((x) => x.key !== next.key || x.img !== next.img);
  if (!done.has(next.key)) {
    try {
      const blob = await next.shoot();
      if (blob) {
        done.set(next.key, URL.createObjectURL(blob));
        void leave(next.name, blob);
      }
    } catch (err) {
      console.warn(err);
    }
    trim();
  }
  const url = done.get(next.key);
  if (url) put(next, url);
  setTimeout(draw, 60);
}

/** A picture for a card. `card` is which one, `key` what is on it. */
export function preview({ card, key, name, shoot, anyway = false }: Omit<Asked, 'img' | 'anyway'> & { anyway?: boolean }): HTMLElement {
  const box = document.createElement('picture');
  box.className = 'shot';
  const img = Object.assign(document.createElement('img'), { alt: '' });
  box.append(img);
  const asked = { img, card, key, name, shoot, anyway };
  const url = done.get(key) ?? last.get(card);
  if (url) img.src = url;
  if (done.has(key)) {
    last.set(card, url!);
    return box;
  }
  const toDraw = () => {
    waiting.push(asked);
    if (!busy) {
      busy = true;
      setTimeout(draw, LOOK);
    }
  };
  if (missing.has(key)) {
    toDraw();
    return box;
  }
  const search = looking.get(key) ?? left(key, name).catch(() => undefined);
  looking.set(key, search);
  void search.then((found) => {
    looking.delete(key);
    if (found) {
      put(asked, found);
      return trim();
    }
    missing.add(key);
    toDraw();
  });
  return box;
}
