/** Images of one's own, in the pictures of a design. With a server each one is a file, and the design only has its name. Without it, they go inside the design, very small. */
export const IMAGES = 'api/pictures';
/** The name the server gives: what the image has inside. The same in `server/server.mjs`. */
export const isFile = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{64}\.jpg$/.test(x);
/** Where to ask for it, from the page of a home or from that of a link */
export const urlOf = (image: string) => (isFile(image) ? `${IMAGES}/${image}` : image);

type Keep = (jpeg: Blob) => Promise<string>;
/** Pixels on its long side, quality and most bytes. In a file, enough to come close; inside a design, many have to fit. */
const IN_FILE = { side: 1600, quality: 0.86, most: 1_000_000 };
const INSIDE = { side: 520, quality: 0.8, most: 56_000 };

/** What was chosen is not an image, or not one this browser knows */
export class Unreadable extends Error {}

async function shrink(b: ImageBitmap, { side, quality, most }: typeof IN_FILE): Promise<Blob> {
  const long = Math.max(b.width, b.height);
  for (let px = Math.min(side, long); ; px *= 0.8, quality = Math.max(0.4, quality - 0.05)) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((b.width * px) / long));
    c.height = Math.max(1, Math.round((b.height * px) / long));
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(b, 0, 0, c.width, c.height);
    const r = await new Promise<Blob | null>((ready) => c.toBlob(ready, 'image/jpeg', quality));
    if (!r) throw new Unreadable();
    if (r.size <= most || px < 16) return r;
  }
}
const read = (f: Blob) => createImageBitmap(f).catch(() => Promise.reject(new Unreadable()));

const toUrl = (b: Blob) => new Promise<string>((done, no) => {
  const r = new FileReader();
  r.onload = () => done(r.result as string);
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
const EMBEDDED = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/;
/** Without `fetch`, which some pages do not allow for this */
function toBlob(url: string): Blob | null {
  const [, type, data] = EMBEDDED.exec(url) ?? [];
  if (!type) return null;
  try {
    return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type });
  } catch {
    return null;
  }
}

/** Image chosen by the person, kept where it goes, with the size it would have on the wall */
export async function fromFile(f: Blob, keep?: Keep): Promise<{ image: string; size: [number, number, number] }> {
  const b = await read(f);
  const m = (n: number) => Math.max(0.1, Math.round((n / Math.max(b.width, b.height)) * 70) / 100);
  return { image: keep ? await keep(await shrink(b, IN_FILE)) : await toUrl(await shrink(b, INSIDE)), size: [m(b.width), 0.03, m(b.height)] };
}

/** The file of an image, or null if it is no longer there */
async function ask(image: string): Promise<Blob | null> {
  const r = await fetch(urlOf(image));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${r.status}`);
  return r.blob();
}
/** An image as it goes inside a file, whether or not it was already, with at most those bytes */
export async function inside(image: string, most: number): Promise<string> {
  if (!isFile(image)) return image;
  const b = await ask(image);
  if (!b) throw new Error('The image is no longer there');
  return toUrl(b.size <= most ? b : await shrink(await read(b), { ...IN_FILE, most }));
}

/** The same design with each image changed by `f`, wherever it is. The pieces it brings from a pack have theirs, which are not touched. */
export async function changeImages<T>(x: T, f: (image: string) => Promise<string>): Promise<T> {
  if (!x || typeof x !== 'object') return x;
  if (Array.isArray(x)) return Promise.all(x.map((q) => changeImages(q, f))) as Promise<T>;
  return Object.fromEntries(await Promise.all(Object.entries(x).map(async ([k, v]) => [k, k === 'pieces' ? v : k === 'image' && typeof v === 'string' ? await f(v) : await changeImages(v, f)]))) as T;
}
/** The same image is only dealt with once */
const once = (f: (image: string) => Promise<string>) => {
  const done = new Map<string, Promise<string>>();
  return (image: string) => done.get(image) ?? done.set(image, f(image)).get(image)!;
};
/** A design with its images inside, to take it elsewhere */
export const withImages = <T>(design: T): Promise<T> => changeImages(design, once(async (image) => {
  const b = isFile(image) ? await ask(image) : null;
  return b ? toUrl(b) : image;
}));
/** The way back: a design from a file, with its images kept where they go here. What is not an image stays as it is, and is left out on reading the design. */
export const keepImages = <T>(design: T, keep?: Keep): Promise<T> => changeImages(design, once(async (image) => {
  const b = toBlob(image);
  if (!b || (!keep && b.size <= INSIDE.most)) return image;
  // As it came, if it can be: the same image goes on being the same file
  if (keep && b.type === 'image/jpeg' && b.size <= IN_FILE.most) return keep(b);
  const bitmap = await read(b).catch(() => null);
  if (!bitmap) return image;
  return keep ? keep(await shrink(bitmap, IN_FILE)) : toUrl(await shrink(bitmap, INSIDE));
}));
