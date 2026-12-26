import { t } from './i18n';
import type { HouseVariant, Variant } from './variant';
import type { Plan } from './works';

/** What is saved: a layout of a space or of the whole house, or a plan */
export type Saved = Variant | HouseVariant | Plan;

/** Where variants are kept: the database of the claude.ai page, our own server (Docker) or, if there is neither, this browser. */
export interface Store {
  /** false if they only last while the page is open */
  lasting: boolean;
  read(): Promise<unknown[]>;
  save(v: Saved): Promise<void>;
  erase(id: string): Promise<void>;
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
    list = [...list.filter((x) => x.id !== v.id), v];
    write();
  };
  return {
    lasting,
    read: async () => list,
    save,
    lock: (v, locked) => save(withLock(v, locked)),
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
const API = 'api/variants';

/** The server of `server/server.mjs`, or null if the web is served without it. */
async function onServer(): Promise<Store | null> {
  const r = await fetch(API).catch(() => null);
  // With a broken server it is better to warn than to save elsewhere without saying so
  if (r && r.status >= 500) throw new Error(t('The server answered {0}', r.status));
  if (!r?.ok || !r.headers.get('content-type')?.includes('application/json')) return null;
  const request = async (id: string, options: RequestInit, action = '') => {
    const res = await fetch(`${API}/${encodeURIComponent(id)}${action}`, options);
    if (res.status === 423) throw new Locked();
    if (res.status === 401) throw new NotAllowed(t('Your session has ended. Export the design if you do not want to lose it, reload the page and log in again.'));
    if (res.status === 403) throw new NotAllowed(t('You can no longer save changes in this house.'));
    if (!res.ok) throw new Error(t('The server answered {0}', res.status));
  };
  const put = (x: unknown): RequestInit => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) });
  return {
    lasting: true,
    read: async () => {
      const res = await fetch(API);
      if (!res.ok) throw new Error(t('The server answered {0}', res.status));
      return res.json();
    },
    save: (v) => request(v.id, put(v)),
    lock: (v, locked) => request(v.id, put({ locked }), '/lock'),
    erase: (id) => request(id, { method: 'DELETE' }),
  };
}

export async function openStore(): Promise<Store> {
  const claude = (window as { claude?: { use(n: string): Promise<unknown> } }).claude;
  const db = claude ? ((await claude.use('db').catch(() => null)) as Db | null) : null;
  if (!db) return (claude ? null : await onServer()) ?? inBrowser();
  // Clean copy: without undefined properties
  const save = async (v: Saved) => void (await db.doc(`variants/${v.id}`).set(JSON.parse(JSON.stringify(v))));
  return {
    lasting: true,
    read: async () => (await db.collection('variants').get()).docs.map((d) => d.data()),
    save,
    lock: (v, locked) => save(withLock(v, locked)),
    erase: async (id) => void (await db.doc(`variants/${id}`).delete()),
  };
}
