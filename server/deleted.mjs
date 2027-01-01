// The homes deleted in the administration. Each one waits whole in a folder of its own, `deleted/<key>`, from where it can be restored, until its time is over.
import { access as canUse, constants, cp, lstat, mkdir, readdir, readFile, readlink, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { Failure } from './access.mjs';

const DAY = 86_400_000;
/** How long a deleted home can be restored */
export const KEEP_DELETED = 30 * DAY;
const KEY = /^[0-9a-f]{12}$/;
/** What the folder of a deleted home has: what it was, its files and its designs with their images */
const [CARD, FILES, VARIANTS] = ['home.json', 'files', 'variants'];
/** What the system says when something cannot be written or taken from where it is */
const NOT_WRITABLE = ['EACCES', 'EPERM', 'EROFS', 'EBUSY', 'EEXIST', 'ENOTDIR', 'ENOSPC'];

const isThere = (path) => lstat(path).catch((err) => (err.code === 'ENOENT' ? null : Promise.reject(err)));

/** Whether a home can come back to where it was: there is nothing, or a link that was not taken, or the same one that was, put there again */
async function isFree(at, taken) {
  const now = await isThere(at);
  if (!now) return true;
  if (!now.isSymbolicLink()) return false;
  return !taken || ((await lstat(taken)).isSymbolicLink() && (await readlink(at)) === (await readlink(taken)));
}
/** To another folder, even if it is on another disk. If it cannot be whole, it stays where it was. */
async function move(from, to) {
  try {
    await rename(from, to);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    try {
      await cp(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
    } catch (wrong) {
      await rm(to, { recursive: true, force: true });
      throw wrong;
    }
    await rm(from, { recursive: true });
  }
}
/** Fails if something inside could not be deleted later. What a link points to is not touched, so it is not looked at. */
async function checkWritable(folder) {
  if (!(await lstat(folder)).isDirectory()) return;
  await canUse(folder, constants.W_OK | constants.X_OK);
  for (const d of await readdir(folder, { withFileTypes: true })) if (d.isDirectory()) await checkWritable(join(folder, d.name));
}

/**
 * The files of those that come with the program, and of those that are a link, belong elsewhere and could come back on their own. They stay there,
 * and `hidden`, { add(id), remove(id) }, says which are not shown.
 * `data`: the data folder. `access`: what `openAccess` gives. `names`: { take(id), put(id, x) }, what the administration calls each home.
 * Who calls these sees to it that nothing else is being saved in the meantime.
 */
export function openDeleted(data, { access, names, hidden }) {
  const root = join(data, 'deleted');
  const homeOf = (id) => join(data, 'houses', id);
  const variantsOf = (id) => join(data, 'variants', id);

  async function read(key) {
    try {
      return JSON.parse(await readFile(join(root, key, CARD), 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') console.error(`Cannot read the deleted home ${key}:`, err.message);
      return null;
    }
  }
  const found = async (key) => (KEY.test(key) && (await read(key))) || Promise.reject(new Failure(404, 'That deleted home is no longer there. Reload the page.'));
  const endOf = (x) => Date.parse(x.at) + KEEP_DELETED;
  async function all() {
    const keys = (await readdir(root).catch((err) => (err.code === 'ENOENT' ? [] : Promise.reject(err)))).filter((k) => KEY.test(k));
    return (await Promise.all(keys.map(async (key) => [key, await read(key)]))).filter(([, x]) => x);
  }
  const erase = async (key) => {
    // What says that it is there goes last: if something cannot be deleted, it can be tried again
    for (const n of [FILES, VARIANTS, '']) await rm(join(root, key, n), { recursive: true, force: true });
  };

  return {
    /** Those that can be restored, the last one first. Nothing of what they gave access to goes out. */
    list: async () => (await all()).map(([key, x]) => ({ id: key, house: x.id, name: x.name, at: x.at, by: x.by, end: endOf(x) })).sort((a, b) => b.end - a.end),

    /** Takes a home away with all it has, or leaves everything as it was. Returns the key to restore it. */
    async remove({ id, name, sample }, by) {
      const key = randomBytes(6).toString('hex');
      const folder = join(root, key);
      /** How to undo what has been done so far */
      const undo = [];
      const take = async (from, to) => {
        await move(from, to);
        undo.unshift(() => move(to, from));
      };
      try {
        const hasDesigns = await isThere(variantsOf(id));
        /** Its files are not ours to take */
        const elsewhere = sample || (await lstat(homeOf(id))).isSymbolicLink();
        if (!elsewhere) await checkWritable(homeOf(id));
        if (hasDesigns) await checkWritable(variantsOf(id));
        // With the secret part of its links, as in `access`: only the server reads it
        await mkdir(root, { recursive: true, mode: 0o700 });
        await mkdir(folder, { mode: 0o700 });
        undo.unshift(() => rm(folder, { recursive: true, force: true }));
        const [given, called] = [await access.givenIn(id), await names.take(id)];
        undo.unshift(() => names.put(id, called));
        await writeFile(join(folder, CARD), `${JSON.stringify({ id, name, elsewhere, at: new Date().toISOString(), by, called, access: given }, null, 2)}\n`, { mode: 0o600 });
        if (elsewhere) {
          undo.unshift(() => hidden.remove(id));
          await hidden.add(id);
        } else await take(homeOf(id), join(folder, FILES));
        if (hasDesigns) await take(variantsOf(id), join(folder, VARIANTS));
        undo.unshift(() => access.giveIn(id, given));
        await access.takeFrom(id);
      } catch (err) {
        for (const f of undo) await f();
        if (!NOT_WRITABLE.includes(err.code)) throw err;
        console.error(`Cannot delete “${id}”:`, err.message);
        throw new Failure(409, 'The server cannot write in the folder of this home, so nothing has been deleted. The logs say why.');
      }
      return key;
    },

    /** As it was, with the permissions of whoever is still there */
    async restore(key) {
      const x = await found(key);
      const folder = join(root, key);
      // Left empty, it is nobody's
      await rmdir(variantsOf(x.id)).catch(() => {});
      if (!(await isFree(homeOf(x.id), x.elsewhere ? null : join(folder, FILES))) || (await isThere(variantsOf(x.id)))) throw new Failure(409, 'There is now another home with the same address. Change the name of its folder to restore this one.');
      await mkdir(join(data, 'houses'), { recursive: true });
      await mkdir(join(data, 'variants'), { recursive: true });
      // The home goes last: until then nobody sees it half done, and it can be tried again
      if (await isThere(join(folder, VARIANTS))) await move(join(folder, VARIANTS), variantsOf(x.id));
      try {
        if (x.elsewhere) await hidden.remove(x.id);
        else if (!(await isThere(homeOf(x.id)))) await move(join(folder, FILES), homeOf(x.id));
      } catch (err) {
        if (await isThere(variantsOf(x.id))) await move(variantsOf(x.id), join(folder, VARIANTS));
        throw err;
      }
      await names.put(x.id, x.called);
      await access.giveIn(x.id, x.access);
      await erase(key);
    },

    /** One whose files are elsewhere goes on without being shown */
    async erase(key) {
      await found(key);
      await erase(key);
    },

    /** Deletes for good those whose time is over */
    async sweep() {
      for (const [key, x] of await all()) if (endOf(x) < Date.now()) await erase(key).catch((err) => console.error(`Cannot delete “${x.id}” for good:`, err.message));
    },
  };
}
