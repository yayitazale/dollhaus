import { t } from './i18n';
import { DATA } from './data';
import { IMAGES } from './own-images';
import type { HouseVariant, Variant } from './variant';
import type { Plan } from './works';

/** Where pictures are left by name, to be found later */
export interface Shelf {
  /** null if it is not there */
  load(name: string): Promise<Blob | null>;
  keep(name: string, jpeg: Blob): Promise<void>;
}

/** What is saved: a layout of a space or of the whole house, or a plan */
export type Saved = Variant | HouseVariant | Plan;
/** What the server says of each file: which version it is, and who saved it last and when. Those of before do not say who, and without a server there is neither. */
export interface Stamp { version?: string; saved?: { by: string; at: string }; draft?: boolean; main?: boolean }
export type Filed = Saved & Stamp;

/** Where variants are kept: the database of the claude.ai page, our own server (Docker) or, if there is neither, this browser. */
export interface Store {
  /** false if they only last while the page is open */
  lasting: boolean;
  read(): Promise<unknown[]>;
  /** `known` is the version it starts from, or nothing if there was none: if there is another one now, it is not saved */
  save(v: Saved, known?: string): Promise<Stamp>;
  erase(id: string, known?: string): Promise<void>;
  /** All that is saved, if it is not what it was with that tag. Only where others save too. */
  news?(tag: string): Promise<{ tag: string; list: unknown[] } | null>;
  /** Keeps an image of one's own, in JPEG, and gives the name the designs have for it. Without a server it goes inside the design. */
  keepImage?(jpeg: Blob): Promise<string>;
  /** The pictures of the layouts, which whoever draws one leaves for the others. Only with a server. */
  previews?: Shelf;
  /** Makes a plan a draft, shares it or makes it the main one. Only where others enter too. */
  setPlan?(id: string, to: 'draft' | 'shared' | 'main'): Promise<void>;
  /** What the links that show a layout of a plan are called */
  linksOf?(id: string): Promise<string[]>;
  /** Protects a saved variant, or stops protecting it */
  lock(v: Saved, locked: boolean): Promise<void>;
}

interface Photo { exists: boolean; data(): unknown }
interface Db {
  doc(path: string): { set(d: unknown): Promise<unknown>; delete(): Promise<unknown> };
  collection(path: string): { get(): Promise<{ docs: Photo[] }> };
}
export const withLock = <T extends Saved>(v: T, locked: boolean): T => {
  const { locked: _, ...rest } = v as T & { locked?: boolean };
  return { ...rest, ...(locked && { locked }) } as T;
};
/** What goes in the file: neither what the server says of it nor what it started from */
const bare = (v: Saved): Saved => {
  const { version: _, saved: _s, base: _b, ...rest } = v as Variant & Stamp;
  return rest;
};
const KEY = 'dollhaus:variants';

function inBrowser(): Store {
  let list: Saved[] = [];
  let lasting = true;
  try {
    list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    lasting = false;
  }
  const write = () => {
    if (lasting) localStorage.setItem(KEY, JSON.stringify(list));
  };
  const save = async (v: Saved) => {
    list = [...list.filter((x) => x.id !== v.id), bare(v)];
    write();
    return {};
  };
  return {
    lasting,
    read: async () => list,
    save,
    lock: async (v, locked) => void (await save(withLock(v, locked))),
    erase: async (id) => {
      list = list.filter((x) => x.id !== id);
      write();
    },
  };
}

/** The server refuses: the session has ended or the permission has changed. The message is for whoever is looking at the web. */
export class NotAllowed extends Error {}
/** Someone has locked it in the meantime */
export class Locked extends Error {}
/** Someone has saved or deleted it, or what it goes with, in the meantime */
export class Overtaken extends Error {}
/** A measure of the outside has been put right since the page was opened */
export class Moved extends NotAllowed {}
/** The home has been deleted, or whoever is in it may no longer enter */
export class Gone extends NotAllowed {}
const API = 'api/variants';
/** How many measures of the outside had been put right when the page was opened. What is drawn here is on those. */
const OUTSIDE = String(DATA.session?.outside?.length ?? 0);
const changedOutside = () => new NotAllowed(t('Someone has put right a measure of the outside of the home. Export the design if you do not want to lose it, and reload the page.'));
/** For a file that should not be there yet */
const NONE = 'none';

/** The server of `server/server.mjs`, or null if the web is served without it. */
async function onServer(): Promise<Store | null> {
  const r = await fetch(API).catch(() => null);
  // With a broken server it is better to warn than to save elsewhere without saying so
  if (r && r.status >= 500) throw new Error(t('The server answered {0}', r.status));
  if (!r?.ok || !r.headers.get('content-type')?.includes('application/json')) return null;
  const request = async (id: string, options: RequestInit, action = '') => {
    return check(await fetch(`${API}/${encodeURIComponent(id)}${action}`, options), action);
  };
  /** With an `action`, what is missing is the file */
  const check = (res: Response, action = '') => {
    if (res.status === 423) throw new Locked();
    if (res.status === 410) throw changedOutside();
    if (res.status === 412 || res.status === 409) throw new Overtaken();
    if (res.status === 401) throw new NotAllowed(t('Your session has ended. Export the design if you do not want to lose it, reload the page and log in again.'));
    if (res.status === 404 && !action) throw new Gone(t('This home has been deleted, or you can no longer enter it. Export the design if you do not want to lose it.'));
    if (res.status === 403) throw new NotAllowed(t('You can no longer save changes in this house.'));
    if (!res.ok) throw new Error(t('The server answered {0}', res.status));
    return res;
  };
  const from = (known = NONE) => ({ 'if-match': `"${known}"`, 'x-outside': OUTSIDE });
  const put = (x: unknown, headers = {}): RequestInit => ({ method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(x) });
  /** What is saved no longer fits this home if its outside is another one since */
  const same = (res: Response) => {
    if ((res.headers.get('x-outside') ?? OUTSIDE) !== OUTSIDE) throw new Moved(changedOutside().message);
    return res;
  };
  return {
    lasting: true,
    read: async () => {
      const res = same(await fetch(API));
      if (!res.ok) throw new Error(t('The server answered {0}', res.status));
      return res.json();
    },
    news: async (tag) => {
      const res = await fetch(API, { headers: { 'if-none-match': tag } });
      same(res);
      if (res.status === 304) return null;
      if (res.status === 404) check(res);
      if (!res.ok) throw new Error(t('The server answered {0}', res.status));
      return { tag: res.headers.get('etag') ?? '', list: await res.json() };
    },
    save: async (v, known) => (await request(v.id, put(bare(v), from(known)))).json(),
    previews: {
      load: async (name) => {
        const res = await fetch(`api/previews/${name}`);
        return res.status === 200 && res.headers.get('content-type') === 'image/jpeg' ? res.blob() : null;
      },
      keep: async (name, jpeg) => {
        // Whoever only looks does not leave anything
        if (DATA.session?.permission !== 'view') await fetch(`api/previews/${name}`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: jpeg });
      },
    },
    keepImage: async (jpeg) => (await check(await fetch(IMAGES, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: jpeg })).json()).image,
    setPlan: async (id, to) => void (await request(id, put(to === 'main' ? {} : { draft: to === 'draft' }), to === 'main' ? '/main' : '/draft')),
    linksOf: async (id) => (await request(id, {}, '/links')).json(),
    lock: async (v, locked) => void (await request(v.id, put({ locked }), '/lock')),
    erase: async (id, known) => void (await request(id, { method: 'DELETE', headers: from(known) })),
  };
}

export async function openStore(): Promise<Store> {
  const claude = (window as { claude?: { use(n: string): Promise<unknown> } }).claude;
  const db = claude ? ((await claude.use('db').catch(() => null)) as Db | null) : null;
  if (!db) return (claude ? null : await onServer()) ?? inBrowser();
  // Clean copy: without undefined properties
  const save = async (v: Saved) => {
    await db.doc(`variants/${v.id}`).set(JSON.parse(JSON.stringify(bare(v))));
    return {};
  };
  return {
    lasting: true,
    read: async () => (await db.collection('variants').get()).docs.map((d) => d.data()),
    save,
    lock: async (v, locked) => void (await save(withLock(v, locked))),
    erase: async (id) => void (await db.doc(`variants/${id}`).delete()),
  };
}
