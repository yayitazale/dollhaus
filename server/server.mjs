// Gives each person their houses and keeps the variants, one per file, so that everyone who enters a house sees the same ones.
import { createServer } from 'node:http';
import { access as canUse, constants, lchown, lstat, mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { doesWorks, openAccess, Failure, text, VARIANT_ID } from './access.mjs';
import { openDeleted } from './deleted.mjs';
import { NAME } from './i18n.mjs';
import { BadPack, editPack, editPiece, exportPack, imageOf, listPacks, packsIn, removePack, turnOff, writePack } from './packs.mjs';
import { BASE } from './pieces.mjs';
import { archiveOf, BadLink, download } from './remote.mjs';
import { openUpdates } from './updates.mjs';
import { bringsWorks, changesPlan, currentId, floorOf, isDraft, isKnownWork, isNowPlan, isPlan, nowPlan, sharedOnly, spaceOf, wholeFiles, withPlan, WHOLE } from './floors.mjs';
import { withData, BadData, designNames, spacesOf, readData, readLocales, readStudio, listHouses, planOf } from './house.mjs';
import { correctionOf, savedWith, spacesWith, wrongWith } from './outside.mjs';
import { drawingFrom, emptyHome, folderFor, isDrawing, withoutWalls } from './drawn.mjs';

/** Of a layout, with all its floors */
const MAX_BYTES = 1024 * 1024;
/** Of a pack of the catalogue, with its images */
const MAX_PACK = 32 * 1024 * 1024;
/** Of an image of one's own, which the web sends already shrunk: `src/own-images.ts` */
const MAX_IMAGE = 2 * 1024 * 1024;
/** What it is called in the designs and in its folder: what it has inside, so that the same one is kept once */
const IMAGE = /^[0-9a-f]{64}\.jpg$/;
const IMAGES = 'pictures';
/** The pictures of the layouts, which the web draws and leaves here so that nobody has to draw them again. Their name is worked out from all that they show. */
const PREVIEW = /^[0-9a-f]{26}\.jpg$/;
const PREVIEWS = 'previews';
const MAX_PREVIEW = 200 * 1024;
const DAY = 86_400_000;
const MAX_DESCRIPTION = 600;
/** How long an image stays after nothing uses it: someone may undo, or save a design they had open */
const KEEP_IMAGE = 7 * DAY;
/** How long the picture of a layout stays after nobody asks for it. It can always be drawn again. */
const KEEP_PREVIEW = 30 * DAY;
/** How long what was brought waits for whoever brought it to say yes */
const WAIT = 15 * 60_000;
/** The empty home, which is always the same and has no file: `builtIn` in `src/variant.ts` */
const EMPTY = 'empty';
/** It may be left empty, and have several lines */
const aboutHouse = (x) => {
  const plain = typeof x === 'string' ? x.replaceAll('\r\n', '\n').trim() : null;
  if (plain === null || plain.length > MAX_DESCRIPTION) throw new Failure(400, 'The description is not valid');
  return plain;
};

async function readVariants(data) {
  const names = (await readdir(data).catch((err) => (err.code === 'ENOENT' ? [] : Promise.reject(err)))).filter((n) => n.endsWith('.json')).sort();
  const readOnes = await Promise.all(names.map(async (n) => {
    try {
      return JSON.parse(await readFile(join(data, n), 'utf8'));
    } catch (err) {
      // A damaged or just deleted variant must not hide the others
      if (err.code !== 'ENOENT') console.error(`Cannot read ${n}:`, err.message);
      return null;
    }
  }));
  return readOnes.filter((v) => v !== null);
}

const shortHash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 20);
/**
 * Tells what a variant says from what it said before, so that nobody saves over what they have not seen. It comes out of the file itself:
 * those saved before this have it too, and so do those changed by hand. Neither which measures of the outside it already has, nor the lock, nor who saved it, nor whether a plan is a draft or the main one count.
 */
const versionOf = (v) => (v ? shortHash({ ...v, outside: undefined, locked: undefined, saved: undefined, ...(isPlan(v) && stateOf({})) }) : 'none');
/** What comes in `If-Match` and `If-None-Match`, without the quotes. A proxy that compresses adds the W/. */
const tagIn = (header) => header?.replace(/^W\//, '').replaceAll('"', '');

/** Who sees a plan, and whether it is the one that opens on entering. It is not changed by saving it. */
const stateOf = ({ draft, main }) => ({ draft: draft || undefined, main: main || undefined });
/** The building work in the file of a plan, to know whether it changes */
const worksIn = (p) => JSON.stringify([p?.plan ?? {}, p?.floors ?? {}, p?.designs ?? []]);

/** Deletes the images of a house that no design has used for a while. The time of each file says when it was last known to be in use. */
async function sweepImages(folder) {
  const names = (await readdir(join(folder, IMAGES)).catch((err) => (err.code === 'ENOENT' ? [] : Promise.reject(err)))).filter((n) => IMAGE.test(n));
  if (!names.length) return;
  const used = new Set();
  // As text, so that a damaged design keeps its images. If one cannot be read at all, nothing is deleted.
  for (const n of await readdir(folder)) if (n.endsWith('.json')) for (const [name] of (await readFile(join(folder, n), 'utf8')).matchAll(/[0-9a-f]{64}\.jpg/g)) used.add(name);
  const now = new Date();
  for (const n of names) {
    const file = join(folder, IMAGES, n);
    const age = now - (await stat(file)).mtime;
    if (used.has(n)) {
      if (age > DAY) await utimes(file, now, now);
    } else if (age > KEEP_IMAGE) await rm(file, { force: true });
  }
}

async function sweepPreviews(folder) {
  const names = (await readdir(join(folder, PREVIEWS)).catch((err) => (err.code === 'ENOENT' ? [] : Promise.reject(err)))).filter((n) => PREVIEW.test(n));
  for (const n of names) {
    const file = join(folder, PREVIEWS, n);
    if (new Date() - (await stat(file)).mtime > KEEP_PREVIEW) await rm(file, { force: true });
  }
}

async function bytes(req, most, tooBig) {
  const chunks = [];
  let total = 0;
  for await (const t of req) {
    total += t.length;
    if (total > most) throw new Failure(413, tooBig);
    chunks.push(t);
  }
  return Buffer.concat(chunks);
}
async function body(req, most = MAX_BYTES, tooBig = 'The layout is too big') {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Failure(415, 'JSON was expected');
  const read = await bytes(req, most, tooBig);
  try {
    return JSON.parse(read.toString('utf8'));
  } catch {
    throw new Failure(400, 'The JSON is not valid');
  }
}

const PAGE = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' };
/** The files of the logo, for the tab and to install the web as an app. `npm run icons` makes them. */
const ICONS = { 'favicon.svg': 'image/svg+xml', 'icon-180.png': 'image/png', 'icon-192.png': 'image/png', 'icon-512.png': 'image/png', 'icon-maskable-512.png': 'image/png' };
const HEAD = '<link rel="icon" href="/icons/favicon.svg"><link rel="apple-touch-icon" href="/icons/icon-180.png"><link rel="manifest" href="/manifest.webmanifest">';
const MANIFEST = JSON.stringify({
  name: NAME, short_name: NAME, id: '/', start_url: '/', display: 'standalone', background_color: '#f7f5f0', theme_color: '#f7f5f0',
  icons: [
    ...[192, 512].map((n) => ({ src: `/icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })),
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
});
const COOKIE = 'dollhaus_session';
/** That of whoever opens a link to a house. It only goes to the path of that link, so it neither replaces a session nor mixes with other links. */
const LINK_COOKIE = 'dollhaus_link';
const LINK_COOKIE_DAYS = 90;
const secretIn = (req, name) => new RegExp(`(?:^|;\\s*)${name}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.cookie ?? '')?.[1];
const cardOf = (req) => secretIn(req, COOKIE);
/** What a page of a link needs is also under /view: that way it is enough to give access to that path */
const FOR_LINKS = [["'/choices.mjs'", "'/view/choices.mjs'"], ["'/i18n.mjs'", "'/view/i18n.mjs'"], ["'/lists.mjs'", "'/view/lists.mjs'"], ["'/units.mjs'", "'/view/units.mjs'"], ['"/icons/', '"/view/icons/'], ['<link rel="manifest" href="/manifest.webmanifest">', '']];
const forLinks = (page) => FOR_LINKS.reduce((p, [a, b]) => p.replaceAll(a, b), page);

/**
 * `web`: folder with index.html. `houses` and `library` and `locales`: what the image brings.
 * `data`: folder where users (`access`) and the variants of each house (`variants/<house>`, with the images of their own in `pictures`) are kept. The `houses` of each
 * person go there too, each in its folder: as soon as there is one, the samples of the image are no longer shown. It can also
 * have `library` and `locales` files, which replace those of the image one by one. The packs of `library/packs` add to its catalogue.
 * The homes deleted in the administration wait in `deleted`.
 * `updates`: what `openUpdates` takes, to say which version this is and whether there is a newer one.
 */
export async function createApp({ web, data, houses, library, locales, fetchLink = download, updates: updateOptions, ...options }) {
  const withHead = (page) => page.replace(/<link rel="icon"[^>]*>\n?/, '').replace('</head>', `${HEAD}\n</head>`);
  const html = withHead(await readFile(join(web, 'index.html'), 'utf8'));
  const lists = await readFile(new URL('lists.css', import.meta.url), 'utf8');
  const account = withHead(await readFile(new URL('account.html', import.meta.url), 'utf8')).replace('/* server/lists.css */', () => lists);
  const [linkHtml, linkPage] = [html, account].map(forLinks);
  const icons = new Map(await Promise.all(Object.keys(ICONS).map(async (n) => [n, await readFile(new URL(`icons/${n}`, import.meta.url))])));
  /** What the account page imports */
  const modules = new Map(await Promise.all(['/choices.mjs', '/i18n.mjs', '/lists.mjs', '/units.mjs'].map(async (n) => [n, await readFile(new URL(`.${n}`, import.meta.url), 'utf8')])));
  await mkdir(data, { recursive: true });
  const updates = openUpdates(updateOptions);
  const access = await openAccess(data, { ...options, newest: updates.newest });

  /** Changes to the variants go one after another: that way a lock is not lost under someone saving at the same time */
  let turn = Promise.resolve();
  const inTurn = (f) => (turn = turn.then(f, f));
  /** Written separately and renamed: a power cut does not leave a file half done */
  const writeWhole = async (file, content) => {
    const temporary = `${file.replace(/\.\w+$/, '')}.${randomUUID()}.tmp`;
    await writeFile(temporary, content);
    await rename(temporary, file);
  };
  const save = async (file, v) => {
    await writeWhole(file, JSON.stringify(v));
  };
  const saved = (file) => readFile(file, 'utf8').then(JSON.parse).catch((err) => (err.code === 'ENOENT' || err instanceof SyntaxError ? null : Promise.reject(err)));

  // Houses and the library are read every time they are opened: to see a changed file, reloading is enough
  /** The ids of the deleted houses whose files are not in the data folder: samples, which are in the image, and links */
  const hiddenFile = join(data, 'hidden-homes.json');
  const readHidden = async () => {
    const x = await saved(hiddenFile);
    return Array.isArray(x) ? x : [];
  };
  const hidden = {
    add: async (id) => save(hiddenFile, [...new Set([...(await readHidden()), id])]),
    remove: async (id) => save(hiddenFile, (await readHidden()).filter((x) => x !== id)),
  };
  const filesOfHouses = async () => {
    const ids = await readHidden();
    const own = await listHouses([join(data, 'houses')]);
    // A folder put there afterwards with the name of a hidden one is another house
    const isLink = await Promise.all(own.map(async (c) => ids.includes(c.id) && (await lstat(c.folder)).isSymbolicLink()));
    const shown = own.filter((_, i) => !isLink[i]);
    return shown.length ? shown : (await listHouses([houses])).filter((c) => !ids.includes(c.id)).map((c) => ({ ...c, sample: true }));
  };
  /** The names and descriptions written in the administration, by id. They go apart from the files of each house, which may be prepared again. */
  const namesFile = join(data, 'homes.json');
  const readNames = () => readFile(namesFile, 'utf8').then((x) => JSON.parse(x) ?? {}).catch((err) => {
    if (err.code === 'ENOENT') return {};
    throw new BadData(`${namesFile}: ${err.message}`);
  });
  const all = async () => {
    const [list, names] = await Promise.all([filesOfHouses(), readNames().catch((err) => {
      // Badly written, the houses are called as their files say
      console.error(err.message);
      return {};
    })]);
    const own = (c, k) => (Object.hasOwn(names, c.id) && typeof names[c.id]?.[k] === 'string' ? names[c.id][k] : c[k]);
    return list.map((c) => ({ ...c, name: own(c, 'name') || c.name, description: own(c, 'description') })).sort((a, b) => a.name.localeCompare(b.name));
  };
  /** Of what can be changed of a house: whoever saves says which one they were seeing */
  const versionOfHouse = ({ name, description }) => shortHash({ name, description });
  /** What the account page says of some houses */
  const describe = (list, me) => Promise.all(list.map(async ({ folder, ...c }) => ({ ...c, version: versionOfHouse(c), permission: me.permission(c.id), plan: await planOf(folder, await outsideOf(c.id).catch(() => [])) })));
  /** The measures of the outside of a house that have been put right, in order. Badly written, the house does not open: what is saved on it would not fit. */
  const outsideOf = async (id) => {
    const names = await readNames();
    const list = Object.hasOwn(names, id) ? names[id]?.outside ?? [] : [];
    if (!Array.isArray(list) || !list.every((c) => (isDrawing(c) ? c.plan && typeof c.space === 'string' : c?.floors && Number.isFinite(c.by)))) throw new BadData(`${namesFile}: “outside” of “${id}” is not valid`);
    return list;
  };
  /** Only what comes is changed. What is again as in its files stops being kept apart. */
  const nameHouse = (id, { name, description, version }) => inTurn(async () => {
    const now = (await all()).find((c) => c.id === id);
    if (!now) throw new Failure(404, 'It does not exist');
    if (version !== versionOfHouse(now)) throw new Failure(412, 'Someone has changed it in the meantime. Reload the page to see how it is now.');
    const x = { name: name === undefined ? now.name : text(name, 'The name'), description: description === undefined ? now.description : aboutHouse(description) };
    const file = (await filesOfHouses()).find((c) => c.id === id);
    const names = await readNames();
    const changed = Object.entries(x).filter(([k, v]) => v !== file[k]);
    if (names[id]?.outside) changed.push(['outside', names[id].outside]);
    if (changed.length) names[id] = Object.fromEntries(changed);
    else delete names[id];
    await writeWhole(namesFile, `${JSON.stringify(names, null, 2)}\n`);
  });
  /** What a deleted house was called here, taken away or given back */
  const names = {
    async take(id) {
      const { [id]: its, ...others } = await readNames();
      if (its) await writeWhole(namesFile, `${JSON.stringify(others, null, 2)}\n`);
      return its;
    },
    async put(id, its) {
      if (its) await writeWhole(namesFile, `${JSON.stringify({ ...(await readNames()), [id]: its }, null, 2)}\n`);
    },
  };
  const deleted = openDeleted(data, { access, names, hidden });
  /** What is given in a house that is no longer there would be for another one that came with the same id */
  const mustBeThere = async (ids) => {
    const known = (await all()).map((c) => c.id);
    if (!ids.every((id) => known.includes(id))) throw new Failure(409, 'That home is no longer there. Reload the page.');
  };
  /** Whoever was inside when it was deleted does not make it again by saving */
  const stillThere = async (home) => {
    if (!(await filesOfHouses()).some((c) => c.folder === home)) throw new Failure(404, 'It does not exist');
  };
  const libraries = [join(data, 'library'), library];
  const openHouse = async ({ id, folder }, outside) => readData({ house: folder, libraries, outside: outside ?? (await outsideOf(id)), leaveOut: ({ file, what }) => console.error(`Wrong in the catalogue. ${file}: ${what}`) });
  /** A badly written language is said in the logs and leaves the web in English, without closing it to anyone */
  const languages = () => readLocales([join(data, 'locales'), locales]).catch((err) => {
    console.error(err.message);
    return {};
  });
  /**
   * Puts right what is saved of a house. Each file says how many measures it already has: if the server stops halfway, the rest is done on starting.
   * `adjust`: the layouts where something no longer fits.
   */
  async function settle(c, adjust = []) {
    const list = await outsideOf(c.id);
    const folder = join(data, 'variants', c.id);
    const late = list.length ? (await readVariants(folder)).filter((v) => VARIANT_ID.test(v?.id ?? '') && (v.outside ?? 0) < list.length) : [];
    if (!late.length) return;
    const { spaces, catalog } = await openHouse(c, []);
    const sizes = new Map([...catalog.furniture, ...catalog.pictures].map((p) => [p.id, p.size]));
    const stages = list.reduce((all, x) => [...all, spacesWith(all.at(-1), x)], [spaces]);
    for (const v of late) {
      const size = (id) => sizes.get(id) ?? v.pieces?.[id]?.size;
      const next = list.slice(v.outside ?? 0).reduce((x, one, i) => savedWith(x, one, stages[(v.outside ?? 0) + i], size), v);
      await save(join(folder, `${v.id}.json`), { ...next, outside: list.length, ...(adjust.includes(v.id) && !isPlan(v) && { adjust: true }) });
    }
  }
  const WRONG = { openings: 'A door or a window would be left out of its wall', rooms: 'A room would be left with no space', walls: 'A wall would be on top of another one', curve: 'There is a curved wall there' };
  /** Puts right a measure of the outside of a house: in the home and in all that is saved of it */
  async function attendOutside(req, res, c, me) {
    if (req.method !== 'POST') throw new Failure(405, 'Method not allowed');
    if (me.permission(c.id) !== 'admin') throw new Failure(403, 'Only whoever manages the home can put right a measure of the outside');
    const { space, wall, out, known, adjust } = (await body(req)) ?? {};
    await inTurn(async () => {
      await stillThere(c.folder);
      const list = await outsideOf(c.id);
      if (known !== list.length) throw new Failure(412, 'Someone has changed it in the meantime. Reload the page to see how it is now.');
      await settle(c);
      const { spaces } = await openHouse(c, list);
      const x = correctionOf(spaces, space, wall, out);
      if (!x) throw new Failure(400, 'It is not a measure of the outside that can be put right');
      const wrong = wrongWith(spaces, x);
      if (wrong) throw new Failure(409, WRONG[wrong.why]);
      const names = await readNames();
      names[c.id] = { ...names[c.id], outside: [...list, { ...x, at: new Date().toISOString(), who: me.name }] };
      await writeWhole(namesFile, `${JSON.stringify(names, null, 2)}\n`);
      await settle(c, Array.isArray(adjust) ? adjust : []);
    });
    return res.writeHead(204).end();
  }
  /** Keeps the outside of a home as it has been drawn in the web. Only while there is no other plan than today's: all of them are on this one. */
  async function attendDrawing(req, res, c, me) {
    if (req.method !== 'POST') throw new Failure(405, 'Method not allowed');
    if (me.permission(c.id) !== 'admin') throw new Failure(403, 'Only whoever manages the home can draw it');
    const x = (await body(req)) ?? {};
    const drawing = drawingFrom(x);
    if (!drawing) throw new Failure(400, 'It is not a home that can be kept');
    await inTurn(async () => {
      await stillThere(c.folder);
      const list = await outsideOf(c.id);
      if (x.known !== list.length) throw new Failure(412, 'Someone has changed it in the meantime. Reload the page to see how it is now.');
      await settle(c);
      const { spaces } = await openHouse(c, list);
      if (!Object.hasOwn(spaces, drawing.space)) throw new Failure(400, 'It is not a floor of this home');
      const folder = join(data, 'variants', c.id);
      const files = (await readVariants(folder)).filter((v) => VARIANT_ID.test(v?.id ?? ''));
      if (files.some((v) => isPlan(v) && !isNowPlan(v.id))) throw new Failure(409, 'This home has other plans, which are on the outside it has now');
      if (files.some((v) => isPlan(v) && v.locked)) throw new Failure(423, 'Its plan is locked');
      const names = await readNames();
      names[c.id] = { ...names[c.id], outside: [...list, { ...drawing, at: new Date().toISOString(), who: me.name }] };
      // The walls of today's plan are in the drawing. Should the server stop here, applying them again changes nothing.
      for (const v of files) {
        const without = withoutWalls(v, drawing.space);
        if (without !== v) await save(join(folder, `${v.id}.json`), without);
      }
      await writeWhole(namesFile, `${JSON.stringify(names, null, 2)}\n`);
      await settle(c);
    });
    return res.writeHead(204).end();
  }
  /** A home with nothing drawn yet, which is done in the web. Its id is the name of its folder in the data. */
  async function newHome({ name, texts }) {
    const called = text(name, 'The name').trim();
    const own = join(data, 'houses');
    const taken = new Set([
      ...(await listHouses([own, houses])).map((c) => c.id), ...(await readHidden()), ...Object.keys(await readNames()),
      // A deleted one comes back to the same address
      ...(await deleted.list()).map((x) => x.house),
      ...(await readdir(join(data, 'variants')).catch(() => [])), ...(await readdir(own).catch(() => [])),
    ]);
    const id = folderFor(called, (x) => taken.has(x));
    const said = Object.fromEntries(Object.entries(texts ?? {}).filter(([k, v]) => ['floor', 'current', 'whole'].includes(k) && typeof v === 'string' && v.length > 0 && v.length <= 80));
    try {
      await mkdir(join(own, id), { recursive: true });
      for (const [file, content] of Object.entries(emptyHome(called, said))) await writeWhole(join(own, id, file), `${JSON.stringify(content, null, 2)}\n`);
    } catch (err) {
      if (['EACCES', 'EPERM', 'EROFS'].includes(err.code)) throw new Failure(409, 'The folder of the homes cannot be written');
      throw err;
    }
    return id;
  }
  for (const c of await all()) await settle(c).catch((err) => console.error(`Cannot put right what is saved of “${c.id}”. ${err.message}`));
  // A badly written file shows in the logs at start-up, without waiting for someone to enter
  for (const c of await all()) await openHouse(c).catch((err) => console.error(`Cannot open “${c.id}”. ${err.message}`));

  const sendAccountPage = async (res, code, x, page = account) => {
    const nonce = randomBytes(16).toString('base64');
    res.writeHead(code, { ...PAGE, 'content-security-policy': `default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; connect-src 'self'; frame-src 'self'; img-src 'self' data:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` });
    // Its own scripts, before the data goes in: nothing that comes in the data can get the nonce
    res.end(withData(page.replace(/<script(?=>| type="module">)/g, `<script nonce="${nonce}"`), { ...x, locales: await languages() }));
  };
  const goTo = (res, a) => res.writeHead(302, { location: a, 'cache-control': 'no-store' }).end();
  const json = (res, code, d) => res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(d));
  /** The cookie only travels over HTTPS if you logged in over HTTPS, as with Tailscale; the local network may not have it */
  const withSession = (req, res, token) => {
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? access.duration : 0}${secure}`);
    res.writeHead(204).end();
  };

  async function attendVariants(req, res, { id: house, folder: home }, rest, me) {
    const permission = me.permission(house);
    const folder = join(data, 'variants', house);
    if (rest === '') {
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Failure(405, 'Method not allowed');
      // Not while a measure of the outside is being put right
      await turn.catch(() => {});
      res.setHeader('x-outside', String((await outsideOf(house)).length));
      // Whoever does not see the drafts is not told that there are any
      const all = (await filesFor(permission, folder)).map((v) => ({ ...v, version: versionOf(v) }));
      // The web asks again every few seconds, to show what others save
      const tag = shortHash(all);
      res.setHeader('etag', `"${tag}"`);
      return tagIn(req.headers['if-none-match']) === tag ? res.writeHead(304).end() : json(res, 200, all);
    }
    const [, id, action] = /^\/([^/]*)(?:\/(lock|draft|main|links))?$/.exec(rest) ?? [];
    if (!VARIANT_ID.test(id ?? '') || id === EMPTY) throw new Failure(400, 'The identifier is not valid');
    if (action === 'links' ? req.method !== 'GET' : req.method !== 'PUT' && (action || req.method !== 'DELETE')) throw new Failure(405, 'Method not allowed');
    if (permission === 'view') throw new Failure(403, 'In this house you can see the designs, but not change them');
    const file = join(folder, `${id}.json`);
    if (action && action !== 'lock') {
      if (permission !== 'admin') throw new Failure(403, 'Only whoever manages the home chooses who sees each plan');
      return attendPlan(req, res, { house, folder, id, action });
    }
    if (action) {
      if (!me.admin && permission !== 'admin') throw new Failure(403, 'Only an administrator can lock or unlock a layout or a plan');
      const { locked } = (await body(req)) ?? {};
      if (typeof locked !== 'boolean') throw new Failure(400, 'It has to say whether it is locked');
      await inTurn(async () => {
        const v = await saved(file);
        if (!v) throw new Failure(404, 'It does not exist');
        await save(file, { ...v, locked: locked || undefined });
      });
      return res.writeHead(204).end();
    }
    // What counts is the file, not what the browser says
    const unlocked = async () => {
      if ((await saved(file))?.locked) throw new Failure(423, 'It is locked');
    };
    /** Whoever says which version they started from does not save over another one. Sending the same twice, after a cut, is not that. */
    const expected = tagIn(req.headers['if-match']);
    const notOvertaken = (before, v) => {
      if (expected !== undefined && ![expected, v && versionOf(v)].includes(versionOf(before))) throw new Failure(412, 'Someone has saved it in the meantime');
    };
    const isOfToday = async (v) => {
      const spaces = await spacesOf(home);
      return isKnownWork(v, nowPlan(spaces.length > 1 ? WHOLE : spaces[0]?.id), await readVariants(folder), spaces);
    };
    const planOf = async (of) => (VARIANT_ID.test(of) ? saved(join(folder, `${of}.json`)) : null);
    const layoutsOn = async (plan) => wholeFiles(await readVariants(folder), await spacesOf(home)).filter((v) => v.of === plan);
    /** What today's plan was, if all there is of it is from before plans were of the whole house: writing that down is not changing it */
    const fromBefore = async () => isNowPlan(id) && wholeFiles(await readVariants(folder), await spacesOf(home)).some((v) => v.id === id);
    const works = doesWorks(permission);
    const [NOT_ALLOWED, GONE] = ['In this house you can change the layouts, but not the plans', 'Its plan is no longer there'];
    /** Whoever only decorates cannot touch what they do not see, nor learn that it is there */
    const isHidden = async () => !works && !!(await saved(file)) && !(await filesFor(permission, folder)).some((x) => x.id === id);
    if (req.method === 'PUT') {
      const { locked: _, saved: _s, version: _v, outside: _o, ...v } = (await body(req)) ?? {};
      if (v.id !== id) throw new Failure(400, 'The identifier does not match');
      const { shared } = v;
      if (isPlan(v)) for (const k of ['draft', 'main', 'shared']) delete v[k];
      const stamp = await inTurn(async () => {
        await stillThere(home);
        const outside = (await outsideOf(house)).length;
        if (Number(req.headers['x-outside'] ?? 0) !== outside) throw new Failure(410, 'A measure of the outside of the home has been put right in the meantime. Reload the page.');
        await mkdir(folder, { recursive: true });
        if (await isHidden()) throw new Failure(409, 'The identifier is taken');
        await unlocked();
        const before = await saved(file);
        /** Whether it only writes down the plan of designs that were already there. The web does it when one of them is saved. */
        const known = isPlan(v) && !before && isKnownWork(v, id, await readVariants(folder), await spacesOf(home));
        if (!works && (isPlan(v) ? !known : isPlan(before) || typeof v.of !== 'string' || bringsWorks(v))) throw new Failure(403, NOT_ALLOWED);
        if (isPlan(before) !== isPlan(v) && before) throw new Failure(409, 'The identifier is taken');
        notOvertaken(before, v);
        // A locked layout does not change because its plan does
        if (isPlan(v) && worksIn(before) !== worksIn(v) && (await layoutsOn(id)).some((x) => x.locked) && (before || !(await fromBefore()))) throw new Failure(423, 'This plan has locked layouts');
        if (typeof v.of === 'string' && !isNowPlan(v.of)) {
          const plan = await planOf(v.of);
          if (!isPlan(plan) || (!works && isDraft(plan))) throw new Failure(409, GONE);
        }
        // The web keeps building work out of the layouts. With the plan locked, it does not get in that way either.
        if (typeof v.of === 'string' && bringsWorks(v) && (await planOf(v.of))?.locked) throw new Failure(423, 'Its plan is locked');
        // A new plan is a draft. One that takes over what others already see in today's is not.
        const state = !isPlan(v) ? {} : before ? stateOf(before) : stateOf({ draft: !isNowPlan(id) && !known && !(shared === true && (await isOfToday(v))) });
        const by = { by: me.name, at: new Date().toISOString() };
        await save(file, { ...v, ...state, ...(outside && { outside }), saved: by });
        return { version: versionOf(v), saved: by, ...state };
      });
      return json(res, 200, stamp);
    }
    await inTurn(async () => {
      if (await isHidden()) return;
      await unlocked();
      const before = await saved(file);
      if (before) notOvertaken(before);
      if (isPlan(before)) {
        if (!works) throw new Failure(403, NOT_ALLOWED);
        if (before.main) throw new Failure(409, 'This is the main plan. Choose another one first.');
        if ((await layoutsOn(id)).length) throw new Failure(409, 'This plan has layouts');
      } else if (before) {
        const { of } = before;
        // Without its last layout there is nothing to see of a plan. What is from before there were plans has its building work inside.
        const last = typeof of === 'string' && !isNowPlan(of) && (await layoutsOn(of)).length < 2;
        if (!works && (last || (typeof of !== 'string' && changesPlan(before)))) throw new Failure(403, NOT_ALLOWED);
        const plan = last ? await planOf(of) : null;
        if (plan?.main) throw new Failure(409, 'This is the main plan. Choose another one first.');
        if (plan?.locked) throw new Failure(423, 'Its plan is locked');
      }
      await rm(file, { force: true });
    });
    return res.writeHead(204).end();
  }

  /** What a permission lets see of what is saved in a house */
  const filesFor = async (permission, folder) => (doesWorks(permission) ? readVariants(folder) : sharedOnly(await readVariants(folder)));
  /** Who sees a plan and which one opens on entering, for whoever manages the home */
  async function attendPlan(req, res, { house, folder, id, action }) {
    const file = join(folder, `${id}.json`);
    if (action === 'links') {
      const its = new Set((await readVariants(folder)).filter((x) => x.of === id).map((x) => x.id));
      const { links } = await access.listAll([house]);
      return json(res, 200, links.filter((l) => !(l.end < Date.now()) && l.designs.some((d) => its.has(d.id))).map((l) => l.name));
    }
    const { draft } = (await body(req)) ?? {};
    if (action === 'draft' && typeof draft !== 'boolean') throw new Failure(400, 'It has to say whether it is a draft');
    await inTurn(async () => {
      const now = isNowPlan(id);
      if (action === 'draft' && now) throw new Failure(409, 'The plan of the home as it is today is always shared');
      const p = await saved(file);
      if (!now && !isPlan(p)) throw new Failure(404, 'It does not exist');
      if (action === 'draft') {
        if (draft && p.main) throw new Failure(409, 'This is the main plan. Choose another one first.');
        return save(file, { ...p, draft: draft || undefined });
      }
      if (!now && isDraft(p)) throw new Failure(409, 'A draft cannot be the main plan. Share it first.');
      // With none marked, the main one is today's
      if (!now) await save(file, { ...p, main: true });
      for (const x of await readVariants(folder)) if (isPlan(x) && x.main && x.id !== id && VARIANT_ID.test(x.id)) await save(join(folder, `${x.id}.json`), { ...x, main: undefined });
    });
    return res.writeHead(204).end();
  }

  const imagesOf = (house) => join(data, 'variants', house, IMAGES);
  async function sendImage(res, house, name) {
    const image = IMAGE.test(name) && (await readFile(join(imagesOf(house), name)).catch((err) => (err.code === 'ENOENT' ? null : Promise.reject(err))));
    if (!image) throw new Failure(404, 'It does not exist');
    // With another content it would have another name
    return res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' }).end(image);
  }
  /** The images of their own that people put in the pictures of a house. The designs only have their name. */
  async function attendImages(req, res, { id: house, folder: home }, name, me) {
    if (name && (req.method === 'GET' || req.method === 'HEAD')) {
      const folder = join(data, 'variants', house);
      if (!doesWorks(me.permission(house))) {
        const all = await readVariants(folder);
        const seen = sharedOnly(all);
        const [here, hidden] = [seen, all.filter((x) => !seen.includes(x))].map((l) => JSON.stringify(l).includes(`"${name}"`));
        if (hidden && !here) throw new Failure(404, 'It does not exist');
      }
      return sendImage(res, house, name);
    }
    if (name || req.method !== 'POST') throw new Failure(405, 'Method not allowed');
    if (me.permission(house) === 'view') throw new Failure(403, 'In this house you can see the designs, but not change them');
    if (!/^image\/jpeg\b/.test(req.headers['content-type'] ?? '')) throw new Failure(415, 'A JPEG image was expected');
    const image = await bytes(req, MAX_IMAGE, 'The image is too big');
    if (image.length < 4 || image.readUIntBE(0, 3) !== 0xffd8ff) throw new Failure(400, 'It is not a JPEG image');
    const called = `${createHash('sha256').update(image).digest('hex')}.jpg`;
    await inTurn(async () => {
      await stillThere(home);
      await mkdir(imagesOf(house), { recursive: true });
      await writeWhole(join(imagesOf(house), called), image);
    });
    return json(res, 200, { image: called });
  }
  /** The pictures of the layouts. Whoever asks for one has worked out its name from the design, so there is nothing here they could not see. */
  async function attendPreviews(req, res, { id: house, folder: home }, name, me) {
    if (!PREVIEW.test(name)) throw new Failure(404, 'It does not exist');
    const folder = join(data, 'variants', house, PREVIEWS);
    const file = join(folder, name);
    if (req.method === 'GET' || req.method === 'HEAD') {
      const image = await readFile(file).catch((err) => (err.code === 'ENOENT' ? null : Promise.reject(err)));
      // Not having it is not an error: it is drawn and left here
      if (!image) return res.writeHead(204, { 'cache-control': 'no-store' }).end();
      const now = new Date();
      await utimes(file, now, now).catch(() => {});
      return res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' }).end(image);
    }
    if (req.method !== 'PUT') throw new Failure(405, 'Method not allowed');
    if (me.permission(house) === 'view') throw new Failure(403, 'In this house you can see the designs, but not change them');
    if (!/^image\/jpeg\b/.test(req.headers['content-type'] ?? '')) throw new Failure(415, 'A JPEG image was expected');
    const image = await bytes(req, MAX_PREVIEW, 'The image is too big');
    if (image.length < 4 || image.readUIntBE(0, 3) !== 0xffd8ff) throw new Failure(400, 'It is not a JPEG image');
    await inTurn(async () => {
      await stillThere(home);
      await mkdir(folder, { recursive: true });
      await writeWhole(file, image);
    });
    return res.writeHead(204).end();
  }
  /** Once a day, and on starting */
  const sweep = () => inTurn(async () => {
    await deleted.sweep();
    const folders = await readdir(join(data, 'variants')).catch(() => []);
    for (const c of folders) {
      await sweepImages(join(data, 'variants', c)).catch((err) => console.error(`Cannot tidy the images of “${c}”:`, err.message));
      await sweepPreviews(join(data, 'variants', c)).catch((err) => console.error(`Cannot tidy the pictures of the layouts of “${c}”:`, err.message));
    }
  });
  await sweep();
  const daily = setInterval(sweep, DAY).unref();

  /** What would go with a house if it were deleted, besides who enters it and its links */
  async function insideOf(id) {
    if (!(await all()).some((c) => c.id === id)) throw new Failure(404, 'It does not exist');
    const files = await readVariants(join(data, 'variants', id));
    const images = (await readdir(imagesOf(id)).catch(() => [])).filter((n) => IMAGE.test(n));
    return { plans: files.filter(isPlan).length, designs: files.filter((v) => !isPlan(v)).length, images: images.length };
  }
  /** After one goes or comes back */
  const housesNow = async (me) => ({ houses: await describe(await all(), me), deleted: await deleted.list(), catalogs: await catalogs() });

  /** The designs of a house that a link can show: those that are always there, and the saved ones */
  async function designsOf(id) {
    const c = (await all()).find((x) => x.id === id);
    if (!c) throw new Failure(404, 'It does not exist');
    const always = await designNames(c.folder);
    // Today's design has a file once it is changed, and it is already there
    const files = wholeFiles(sharedOnly(await readVariants(join(data, 'variants', id))), await spacesOf(c.folder));
    const plans = new Map(files.filter((v) => isPlan(v) && !isNowPlan(v.id) && typeof v.name === 'string').map((v) => [v.id, v.name]));
    const named = files.filter((v) => !isPlan(v) && spaceOf(v) === always[0]?.space && typeof v.id === 'string' && typeof v.name === 'string' && !always.some((x) => x.id === v.id));
    return [...always, ...named.map((v) => ({ space: spaceOf(v), id: v.id, name: [plans.get(v.of), v.name].filter(Boolean).map((x) => x.slice(0, 40)).join(' › ') }))];
  }

  /**
   * What a link shows of each of its designs, with the floors it is for: `{ design, floors }`, or null if it is no longer there. A link made
   * when designs were of one floor goes on showing that floor, even if its design is now of the whole house.
   */
  function shownBy(raw, spaces) {
    const ids = spaces.map((e) => e.id);
    const was = new Map(raw.map((v) => [v.id, v]));
    const files = new Map(wholeFiles(raw, spaces).map((v) => [v.id, v]));
    const several = ids.length > 1;
    return ({ space, id }) => {
      if (space !== WHOLE && !ids.includes(space)) return null;
      const before = was.get(id);
      if (before && space !== WHOLE && ![space, WHOLE].includes(spaceOf(before))) return null;
      const now = id === currentId(space);
      const file = files.get(several && now ? currentId(WHOLE) : id);
      const floors = space === WHOLE ? ids : [space];
      const design = { space, id };
      if (!file || isPlan(file)) return id === EMPTY || now ? { design, floors } : null;
      const v = { ...withPlan(file, files), saved: undefined, version: undefined };
      if (spaceOf(file) !== WHOLE) return { design: { space: spaceOf(file), id, variant: { ...v, id } }, floors: [spaceOf(file)] };
      if (space !== WHOLE) return v.floors[space] || now ? { design: { ...design, ...(v.floors[space] && { variant: { ...floorOf(v, space), id } }) }, floors } : null;
      // Those of the whole house left the garage out before, and so did their links
      const its = spaceOf(before) === WHOLE && before?.floors ? ids.filter((k) => k in before.floors) : ids;
      return { design: { ...design, variant: { ...v, floors: Object.fromEntries(Object.entries(v.floors).filter(([k]) => its.includes(k))) } }, floors: its };
    };
  }

  /** The designs that use pieces of each pack, and how many times each one */
  async function usesOf() {
    const uses = new Map();
    for (const { id: house, name } of await all()) for (const v of await readVariants(join(data, 'variants', house))) {
      const packs = new Map();
      for (const [, piece] of JSON.stringify(v).matchAll(/"from":"([\w./-]+)"/g)) {
        const pack = piece.includes('/') ? piece.split('/')[0] : BASE;
        const times = packs.get(pack) ?? packs.set(pack, {}).get(pack);
        times[piece] = (times[piece] ?? 0) + 1;
      }
      for (const [pack, pieces] of packs) uses.set(pack, [...(uses.get(pack) ?? []), { house: name, design: String(v.name ?? v.id), pieces }]);
    }
    return uses;
  }
  const catalogs = async () => {
    const uses = await usesOf();
    return (await listPacks(libraries)).map((p) => ({ ...p, uses: uses.get(p.id) ?? [] }));
  };
  /** What each administrator has brought and not yet said yes to: { token, packs, source, end } */
  const brought = new Map();
  async function bring(me, { url, name, file }) {
    const from = typeof url === 'string' ? archiveOf(url) : null;
    if (!from && typeof file !== 'string') throw new Failure(400, 'Choose a file or write a link');
    const zipped = from ? await fetchLink(from.url) : Buffer.from(file, 'base64');
    const { packs, mistakes } = await packsIn(zipped, libraries, from ?? { name: String(name ?? '').replace(/\.zip$/i, '').replace(/ ?\(\d+\)$/, '') });
    const token = randomUUID();
    for (const [k, x] of brought) if (x.end < Date.now()) brought.delete(k);
    brought.set(me.id, { token, packs, source: from ? url.trim() : undefined, end: Date.now() + WAIT });
    const there = new Map((await listPacks(libraries)).map((p) => [p.id, p]));
    return { brought: { token, mistakes, packs: [...packs].map(([id, { card, pieces }]) => {
      const before = there.get(id);
      const had = new Set(before?.pieces.map((p) => p.id));
      const keys = Object.keys(pieces);
      const { name: called, author, license, version } = card;
      return { id, name: called, author, license, version, pieces: keys.length, ...(before && { before: { author: before.author, again: keys.filter((k) => had.has(`${id}/${k}`)).length, had: had.size } }) };
    }) } };
  }
  async function accept(me, token, { packs: chosen }) {
    const x = brought.get(me.id);
    if (!x || x.token !== token || x.end < Date.now()) throw new Failure(410, 'It has been waiting for too long. Import it again.');
    const some = [...x.packs].filter(([id]) => Array.isArray(chosen) && chosen.includes(id));
    if (!some.length) throw new Failure(400, 'Choose at least one catalogue');
    brought.delete(me.id);
    await inTurn(async () => {
      for (const [id, parcel] of some) await writePack(libraries, id, parcel, x.source);
    });
    return { catalogs: await catalogs() };
  }

  /** What administrators of a house do in it. `scope` says which are theirs; whoever administers everything has none. */
  const HOUSE_ADMIN = {
    'POST invitations': async (_, x, me, scope) => {
      if (!scope) await mustBeThere(Object.keys(x.houses ?? {}));
      return access.invite(me.id, x, scope);
    },
    'POST invitations :id': (id, _, __, scope) => access.renewInvitation(id, scope),
    'DELETE invitations :id': async (id, _, __, scope) => void (await access.removeInvitation(id, scope)),
    'POST links': async (_, x, me, scope) => {
      if (!scope) await mustBeThere([x.house]);
      return access.createLink(me.id, x, scope);
    },
    'POST links :id': (id, _, __, scope) => access.renewLink(id, scope),
    'DELETE links :id': async (id, _, __, scope) => void (await access.removeLink(id, scope)),
    'PUT houses :id': async (id, x, me, scope) => {
      if (scope && !scope.includes(id)) throw new Failure(404, 'It does not exist');
      await nameHouse(id, x);
      const list = await all();
      // The catalogues say in which houses they are used
      return { houses: await describe(scope ? list.filter((c) => scope.includes(c.id)) : list, me), ...(me.admin && { catalogs: await catalogs() }) };
    },
    'POST changes': async (_, x, me, scope) => {
      if (!scope && Array.isArray(x.changes)) await mustBeThere(x.changes.filter((c) => c?.permission).map((c) => c.house));
      await access.changeMany(x.changes, me.id, scope);
    },
  };
  /** What only administrators do. What it returns goes to the web along with the updated list. */
  const ADMIN = {
    'POST houses': async (_, x, me) => {
      const made = await inTurn(() => newHome(x));
      return { made, ...(await housesNow(me)) };
    },
    'PUT users :id': async (id, x) => void (await access.saveUser(id, x, (await all()).map((c) => c.id))),
    'DELETE users :id': async (id) => void (await access.removeUser(id)),
    'POST users :id link': (id) => access.passwordLink(id),
    'PUT groups :id': async (id, x) => void (await access.saveGroup(id, x, (await all()).map((c) => c.id))),
    'DELETE groups :id': async (id) => void (await access.removeGroup(id)),
    'POST remove': async (_, x) => void (await access.removeMany(x.list)),
    // Deleting a house leaves it where it can be restored from for some days. `deleted` is what there is there.
    'DELETE houses :id': async (id, _, me) => {
      const key = await inTurn(async () => {
        const c = (await all()).find((x) => x.id === id);
        if (!c) throw new Failure(404, 'It does not exist');
        return deleted.remove(c, me.name);
      });
      return { key, ...(await housesNow(me)) };
    },
    'POST deleted :id': async (key, _, me) => {
      await inTurn(() => deleted.restore(key));
      return housesNow(me);
    },
    'DELETE deleted :id': async (key) => {
      await inTurn(() => deleted.erase(key));
      return { deleted: await deleted.list() };
    },
    // The catalogues: importing is asking what a file or a link has, and then saying yes
    'POST catalogs': (_, x, me) => bring(me, x),
    'POST catalogs :id': (token, x, me) => accept(me, token, x),
    'PUT catalogs': async (_, x) => {
      await inTurn(() => turnOff(libraries, x));
      return { catalogs: await catalogs() };
    },
    'PUT catalogs :id piece': async (id, x) => {
      await inTurn(() => editPiece(libraries, id, x));
      return { catalogs: await catalogs() };
    },
    'PUT catalogs :id': async (id, x) => {
      await inTurn(() => editPack(libraries, id, x));
      return { catalogs: await catalogs() };
    },
    'DELETE catalogs :id': async (id) => {
      await inTurn(() => removePack(libraries, id));
      return { catalogs: await catalogs() };
    },
    'POST catalogs :id remove': async (id, x) => {
      await inTurn(() => removePack(libraries, id, x.pieces ?? []));
      return { catalogs: await catalogs() };
    },
  };

  /** The houses someone administers without administering everything, or undefined if they do administer everything */
  const scopeOf = async (me) => (me.admin ? undefined : (await all()).filter((c) => me.permission(c.id) === 'admin').map((c) => c.id));

  /**
   * A house for whoever has its link: only the designs it says, and nothing is saved. The secret part goes after the hash sign, as in
   * invitations, and from there to a cookie of its own path: it is not left in the address or in the logs.
   */
  async function attendLink(req, res, path) {
    res.setHeader('x-robots-tag', 'noindex, nofollow');
    if (path === '/view/open' && req.method === 'POST') {
      const token = (await body(req))?.token;
      const l = await access.openLink(token);
      const seconds = Math.min(LINK_COOKIE_DAYS * 86_400, l.end ? Math.ceil((l.end - Date.now()) / 1000) : Infinity);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      res.setHeader('set-cookie', `${LINK_COOKIE}=${token}; Path=/view/${l.id}/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`);
      return json(res, 200, { path: `/view/${l.id}/` });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Failure(405, 'Method not allowed');
    if (path === '/view') return sendAccountPage(res, 200, { view: 'openLink' }, linkPage);
    const [, id, image] = /^\/view\/([0-9a-f]{12})\/(?:api\/pictures\/([^/]+))?$/.exec(path) ?? [];
    if (!id) throw new Failure(404, 'It does not exist');
    const refuse = (code, notice) => image ? Promise.reject(new Failure(code, notice)) : sendAccountPage(res, code, { view: 'openLink', notice }, linkPage);
    const secret = secretIn(req, LINK_COOKIE);
    if (!secret) return refuse(401, 'Open again the link you were sent.');
    const l = await access.openLink(secret, id).catch((err) => (err.code === 410 ? err : Promise.reject(err)));
    if (l instanceof Failure) return refuse(410, l.message);
    const c = (await all()).find((x) => x.id === l.house);
    if (!c) return refuse(410, 'This link no longer works. Ask for another one from the person who sent it.');
    try {
      // The designs go inside the page: there is nothing else to ask for with a link. Who saved them stays out.
      const shown = l.designs.map(shownBy(sharedOnly(await readVariants(join(data, 'variants', c.id))), await spacesOf(c.folder))).filter((x) => x !== null);
      const shared = shown.map((x) => x.design);
      if (image) {
        // Only those of the designs it shows
        if (!JSON.stringify(shared).includes(`"${image}"`)) throw new Failure(404, 'It does not exist');
        return await sendImage(res, c.id, image);
      }
      const houseData = await openHouse(c);
      // Without any of its designs, what was not chosen would be seen instead
      if (!shown.some((x) => x.floors.includes('home'))) return refuse(410, 'The designs of this link are no longer there. Ask for another one from the person who sent it.');
      // The other floors and the garages are only sent if the link shows some design of them
      for (const id of Object.keys(houseData.spaces)) if (!shown.some((x) => x.floors.includes(id))) delete houseData.spaces[id];
      const text = withData(linkHtml, { ...houseData, locales: await languages(), session: { house: c.name, permission: 'view', shared } });
      return res.writeHead(200, { ...PAGE, 'content-security-policy': "frame-ancestors 'self'" }).end(text);
    } catch (err) {
      if (!(err instanceof BadData)) throw err;
      console.error(`Cannot open “${c.id}”. ${err.message}`);
      return refuse(500, 'The house cannot be opened right now. Tell the person who sent you the link.');
    }
  }

  /** What is asked for without being in any house: log in, log out, the password and administration */
  async function attendApi(req, res, path) {
    if (req.method === 'POST' && path === '/api/set-up') return withSession(req, res, await access.setUp(await body(req)));
    if (req.method === 'POST' && path === '/api/enter') return withSession(req, res, await access.enter(await body(req)));
    // The secret part of the link goes after the hash sign: the browser does not send it when opening the page, and a chat preview does not use it up
    if (req.method === 'POST' && path === '/api/link') {
      const { houses: theirHouses, ...x } = await access.viewLink((await body(req))?.token);
      return json(res, 200, { ...x, ...(theirHouses && { houses: (await all()).filter((c) => theirHouses.includes(c.id)).map((c) => c.name) }) });
    }
    if (req.method === 'POST' && path === '/api/link/use') return withSession(req, res, await access.redeemLink((await body(req)) ?? {}));
    const me = await access.who(cardOf(req));
    if (!me) throw new Failure(401, 'Your session has ended. Log in again.');
    if (req.method === 'POST' && path === '/api/leave') {
      await body(req);
      await access.leave(cardOf(req));
      return withSession(req, res, '');
    }
    if (req.method === 'POST' && path === '/api/password') return withSession(req, res, await access.changePassword(me.id, await body(req)));
    if (path === '/api/units') {
      if (req.method !== 'PUT') throw new Failure(405, 'Method not allowed');
      await access.setUnits(me.id, ((await body(req)) ?? {}).units);
      return res.writeHead(204).end();
    }
    if (path === '/api/news') {
      if (req.method !== 'PUT') throw new Failure(405, 'Method not allowed');
      // The page may have been open since before an update: only what it showed has been seen
      const { version } = (await body(req)) ?? {};
      if (version === updates.newest) await access.hasSeen(me.id, version);
      return res.writeHead(204).end();
    }
    if (path === '/api/update') {
      if (req.method !== 'GET') throw new Failure(405, 'Method not allowed');
      const { docs, update } = await updates.check();
      // Only whoever can update is told that there is something to update
      return json(res, 200, { docs, ...(me.admin && { update }) });
    }
    const [, pack] = /^\/api\/catalog\/([^/]+)$/.exec(path) ?? [];
    if (pack) {
      if (req.method !== 'PUT') throw new Failure(405, 'Method not allowed');
      // Every home sees every pack
      if (!me.admin) throw new Failure(403, 'Only for administrators');
      const x = await body(req, MAX_PACK, 'The pack is too big');
      await inTurn(() => writePack(libraries, pack, x ?? {}));
      return res.writeHead(204).end();
    }
    if (!path.startsWith('/api/admin/')) throw new Failure(404, 'It does not exist');
    const scope = await scopeOf(me);
    if (scope && !scope.length) throw new Failure(403, 'Only for administrators');
    const [what, id = '', more = ''] = path.slice('/api/admin/'.length).split('/');
    if (req.method === 'GET' && what === 'designs' && !more) {
      if (scope && !scope.includes(id)) throw new Failure(404, 'It does not exist');
      return json(res, 200, await designsOf(id));
    }
    if (req.method === 'GET' && what === 'houses' && id && !more) {
      if (!me.admin) throw new Failure(403, 'Only for administrators');
      return json(res, 200, await insideOf(id));
    }
    if (req.method === 'GET' && what === 'links' && !more) return json(res, 200, await access.secretOf(id, scope));
    if (req.method === 'GET' && what === 'catalogs' && more.endsWith('.jpg')) {
      if (!me.admin) throw new Failure(403, 'Only for administrators');
      const image = await imageOf(libraries, id, more.slice(0, -4));
      if (!image) throw new Failure(404, 'It does not exist');
      return res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(image);
    }
    if (req.method === 'POST' && what === 'catalogs' && more === 'export') {
      if (!me.admin) throw new Failure(403, 'Only for administrators');
      const { pieces } = (await body(req)) ?? {};
      const out = await exportPack(libraries, id, Array.isArray(pieces) ? pieces : undefined);
      return res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${out.name}"`, 'cache-control': 'no-store' }).end(out.data);
    }
    const key = [req.method, what, id && ':id', more].filter(Boolean).join(' ');
    const perform = HOUSE_ADMIN[key] ?? ADMIN[key];
    if (perform && scope && !HOUSE_ADMIN[key]) throw new Failure(403, 'Only for administrators');
    if (!perform) throw new Failure(404, 'It does not exist');
    const x = req.method === 'DELETE' ? null : ((await (key === 'POST catalogs' ? body(req, MAX_PACK, 'The file is too big') : body(req))) ?? {});
    return json(res, 200, { ...(await perform(id, x, me, scope)), ...(await access.listAll(scope)) });
  }

  async function attend(req, res) {
    let { pathname: path, search } = new URL(req.url, 'http://localhost');
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (path === '/health') return res.writeHead(200).end('ok');
    if (path === '/view' || (path.startsWith('/view/') && !/^\/view\/((choices|i18n|lists|units)\.mjs$|icons\/)/.test(path))) return attendLink(req, res, path);
    path = path.replace(/^\/view(?=\/)/, '');
    if (path.startsWith('/api/')) return attendApi(req, res, path);

    if (modules.has(path) && read) return res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(modules.get(path));
    const still = path === '/manifest.webmanifest' ? [MANIFEST, 'application/manifest+json'] : path.startsWith('/icons/') && icons.has(path.slice(7)) ? [icons.get(path.slice(7)), ICONS[path.slice(7)]] : null;
    if (still && read) return res.writeHead(200, { 'content-type': still[1], 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' }).end(still[0]);
    if (path === '/invitation' && read) return sendAccountPage(res, 200, { view: 'link' });

    const [, house, inside] = /^\/houses\/([a-z0-9-]+)(\/.*)?$/.exec(path) ?? [];
    const isPage = ['/', '/account', '/admin', '/admin/studio'].includes(path) || (house && (!inside || inside === '/'));
    const [, rest] = /^\/api\/variants(\/.*)?$/.exec(inside ?? '') ? ['', inside.slice('/api/variants'.length)] : [];
    const [isImage, image] = /^\/api\/pictures(?:\/([^/]+))?$/.exec(inside ?? '') ?? [];
    const isOutside = inside === '/api/outside';
    const isDrawn = inside === '/api/drawing';
    const [isPreview, preview] = /^\/api\/previews\/([^/]+)$/.exec(inside ?? '') ?? [];
    if (!isPage && !isImage && !isPreview && !isOutside && !isDrawn && rest === undefined) throw new Failure(404, 'It does not exist');
    if (isPage && !read) throw new Failure(405, 'Method not allowed');

    const me = await access.who(cardOf(req));
    if (!me) {
      if (!isPage) throw new Failure(401, 'Your session has ended. Log in again.');
      return (await access.notSetUp()) ? sendAccountPage(res, 200, { view: 'setUp' }) : sendAccountPage(res, 401, { view: 'enter' });
    }
    const myHouses = (await all()).filter((c) => me.permission(c.id));
    const withAccount = async (x) => ({ ...x, about: updates.about(), news: updates.newsFor(me.news), me: { id: me.id, name: me.name, admin: me.admin, units: me.units }, houses: await describe(myHouses, me) });
    if (house) {
      // The same if it does not exist as if it is not theirs: that way nobody learns which houses there are
      const c = myHouses.find((x) => x.id === house);
      if (!c && !isPage) throw new Failure(404, 'It does not exist');
      if (!c) return sendAccountPage(res, 404, await withAccount({ view: 'houses', notice: 'That house does not exist or you do not have access to it.' }));
      if (isImage) return attendImages(req, res, c, image, me);
      if (isPreview) return attendPreviews(req, res, c, preview, me);
      if (isOutside) return attendOutside(req, res, c, me);
      if (isDrawn) return attendDrawing(req, res, c, me);
      if (!isPage) return attendVariants(req, res, c, rest, me);
      if (!inside) return goTo(res, `/houses/${house}/${search}`);
      try {
        await turn.catch(() => {});
        const outside = await outsideOf(house);
        const houseData = await openHouse(c, outside);
        // Of what has been drawn the web only needs to count it: it comes in the home
        const done = outside.map((x) => (isDrawing(x) ? { floor: x.floor } : x));
        const text = withData(html, { ...houseData, locales: await languages(), session: { house: c.name, permission: me.permission(house), id: house, ...(done.length && { outside: done }), about: updates.about(), news: updates.newsFor(me.news), me: { name: me.name, admin: me.admin, units: me.units }, houses: myHouses.map(({ id, name }) => ({ id, name, permission: me.permission(id) })) } });
        return res.writeHead(200, { ...PAGE, 'content-security-policy': "frame-ancestors 'self'" }).end(text);
      } catch (err) {
        if (!(err instanceof BadData)) throw err;
        console.error(`Cannot open “${house}”. ${err.message}`);
        return sendAccountPage(res, 500, await withAccount({ view: 'houses', notice: `“${c.name}” cannot be opened because a file is missing or badly written.`, broken: true, ...(me.admin && { detail: err.message }) }));
      }
    }
    if (path === '/' && myHouses.length === 1) return goTo(res, `/houses/${myHouses[0].id}/${search}`);
    if (path === '/admin/studio' && me.admin) {
      const pieces = (await listPacks(libraries)).flatMap((p) => p.pieces);
      return res.writeHead(200, { ...PAGE, 'content-security-policy': "frame-ancestors 'self'" }).end(withData(html, await readStudio(libraries, pieces, await languages())));
    }
    if (path !== '/admin') return sendAccountPage(res, 200, await withAccount({ view: 'houses' }));
    const scope = await scopeOf(me);
    if (scope && !scope.length) return sendAccountPage(res, 403, await withAccount({ view: 'houses', notice: 'Only for administrators' }));
    const { houses, ...x } = await withAccount({ view: 'admin', ...(await access.listAll(scope)), ...(me.admin && { catalogs: await catalogs(), deleted: await deleted.list() }) });
    return sendAccountPage(res, 200, { ...x, houses: scope ? houses.filter((c) => scope.includes(c.id)) : houses });
  }

  const server = createServer((req, res) => {
    attend(req, res).catch((err) => {
      if (err instanceof BadPack || err instanceof BadLink) err = new Failure(400, err.message);
      const ours = err instanceof Failure || err instanceof BadData;
      if (!(err instanceof Failure)) console.error(err);
      if (res.headersSent) return res.destroy();
      res.writeHead(err instanceof Failure ? err.code : 500, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
      res.end(JSON.stringify({ error: ours ? err.message : 'Server error' }));
    });
  });
  return server.on('close', () => clearInterval(daily));
}

/**
 * The folders of the homes that belong to root, which only root could delete. Those of anyone else stay theirs, and so do all the files:
 * people change them by hand. If they are mounted to be only read there is nothing to do, and deleting one says so.
 */
async function foldersOfRoot(folder) {
  try {
    await canUse(folder, constants.W_OK);
    const inside = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => join(d.parentPath, d.name));
    const all = await Promise.all([folder, ...inside].map(async (path) => ({ path, uid: (await lstat(path)).uid })));
    return all.filter((x) => x.uid === 0).map((x) => x.path);
  } catch {
    return [];
  }
}

/**
 * The container starts as root so that Unraid can put Tailscale in it ("Use Tailscale") and so that the data folder
 * works whoever owns it. Here the folder is given to the `node` user, and it carries on as that user before serving anyone.
 */
async function dropRoot(data) {
  if (process.getuid?.() !== 0) return;
  const ID_NODE = 1000;
  await mkdir(data, { recursive: true });
  // Only what is written here: the state of Tailscale, which is next to it, still belongs to root
  const inside = async (c) => (await readdir(join(data, c), { recursive: true }).catch(() => [])).map((n) => join(data, c, n));
  const written = (await readdir(data)).filter((n) => /\.(json|tmp)$/.test(n) || ['access', 'variants', 'library', 'deleted'].includes(n)).map((n) => join(data, n));
  written.push(...(await inside('access')), ...(await inside('variants')), ...(await inside('library')), ...(await inside('deleted')), ...(await foldersOfRoot(join(data, 'houses'))));
  for (const r of [data, ...written]) await lchown(r, ID_NODE, ID_NODE);
  process.setgroups([ID_NODE]);
  process.setgid(ID_NODE);
  process.setuid(ID_NODE);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const portNo = Number(process.env.PORT ?? 8080);
  const data = process.env.DATA ?? 'data';
  if (process.env.DROP_ROOT) await dropRoot(data);
  const server = await createApp({ web: process.env.WEB ?? 'dist', data, houses: process.env.HOUSES ?? 'houses', library: process.env.LIBRARY ?? 'library', locales: process.env.LOCALES ?? 'locales', updates: { enabled: process.env.UPDATE_CHECK_DISABLED !== 'true' } });
  server.listen(portNo, () => console.log(`Dollhaus on port ${portNo}`));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); });
}
