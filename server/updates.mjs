// Which version this is, where its documentation is, what is new in it and whether there is a newer one.
import { readFileSync } from 'node:fs';

const here = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
export const VERSION = here('../package.json').version;
/** What everybody is told after an update: the last version with something to tell, which may be one before this. `docs/releases.md` says how to write it. */
export const NEWS = here('news.json');
const SOURCE = 'https://github.com/yayitazale/dollhaus';
/** The website of the documentation: the last release at its root, and the ones before it in /vX.Y.Z/ (docs/scripts/build-all.mjs) */
const WEBSITE = 'https://yayitazale.github.io/dollhaus/';
const HOUR = 3600_000;

const numbers = (v) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number);
/** Figure by figure: 2026.12.10 is newer than 2026.12.9, and any with a year than the 0.x of before. What is not a version is never newer. */
export function isNewer(one, than) {
  const [a, b] = [one, than].map(numbers);
  if (!a || !b) return false;
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i] > b[i];
}
/** The entry of a version in the website, told in plain words. They are all at its root, whichever version it is. */
const entryOf = (v) => `${WEBSITE}news/${v.replaceAll('.', '-')}`;
const notesOf = (v, hasEntry) => (hasEntry ? entryOf(v) : `${SOURCE}/releases/tag/v${v}`);

/** The published versions, the last one first. It is a public file, and nothing is said in asking for it. */
async function askPublished(etag) {
  const r = await fetch(`${WEBSITE}versions.json`, { headers: { accept: 'application/json', 'user-agent': 'dollhaus', ...(etag && { 'if-none-match': etag }) }, signal: AbortSignal.timeout(5000) });
  if (r.status === 304) return null;
  if (!r.ok) throw new Error(`versions.json: ${r.status}`);
  return { list: await r.json(), etag: r.headers.get('etag') ?? undefined };
}

/**
 * `ask` is only called when somebody opens the web, and at most every couple of hours. The wait has something of chance in it, so that
 * not all servers ask at the same moment. If it fails, what was known stays, and it is tried again an hour later.
 */
export function openUpdates({ version = VERSION, news = NEWS, enabled = true, ask = askPublished, now = Date.now, chance = Math.random } = {}) {
  let known = [];
  /** Those of them with an entry in the website */
  let withEntry = new Set();
  let etag;
  let next = 0;
  let asking = null;
  async function refresh() {
    try {
      const answer = await ask(etag);
      if (answer) {
        if (!Array.isArray(answer.list)) throw new Error('versions.json is not a list');
        // Only the numbers are kept: the addresses are made here
        const list = answer.list.filter((x) => numbers(x?.version)).sort((a, b) => !!b.latest - !!a.latest).map((x) => ({ ...x, version: x.version.replace(/^v/, '') }));
        known = list.map((x) => x.version);
        withEntry = new Set(list.filter((x) => x.news === true).map((x) => x.version));
        etag = answer.etag;
      }
      next = now() + 2 * HOUR + Math.round(chance() * HOUR / 3);
    } catch {
      next = now() + HOUR;
    }
  }
  /** Not all versions stay on the website, and without having asked it is not known which: the pages of each one are always in the repository */
  const docsOf = (v) => (known[0] === v ? WEBSITE : known.includes(v) ? `${WEBSITE}v${v}/` : `${SOURCE}/tree/v${v}/docs`);
  /** What is known without asking anybody */
  const about = () => ({ version, notes: notesOf(version, news.version === version), docs: docsOf(version), source: SOURCE });
  return {
    about,
    /** The version of the last news, which whoever creates their user now has no need to be told */
    newest: news.version,
    /** What to tell whoever was last told the news of the version `told`, or nothing. Whoever has none was here before there were news. */
    newsFor: (told = '0.0.0') => (isNewer(news.version, told) ? { version: news.version, changes: news.changes, entry: entryOf(news.version), before: `${WEBSITE}news/` } : undefined),
    async check() {
      if (enabled && now() >= next) await (asking ??= refresh().finally(() => (asking = null)));
      const last = known[0];
      return { docs: docsOf(version), ...(last && isNewer(last, version) && { update: { version: last, notes: notesOf(last, withEntry.has(last)), docs: docsOf(last) } }) };
    },
  };
}
