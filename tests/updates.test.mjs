import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isNewer, NEWS, openUpdates, VERSION } from '../server/updates.mjs';

const HOUR = 3600_000;
const list = (...versions) => versions.map((v, i) => ({ version: `v${v}`, path: '/', latest: !i }));
/** With a clock that is moved by hand, and what there is to be answered each time */
function launch(answer, options) {
  const x = { time: 1, asked: [], answer };
  const updates = openUpdates({ version: '2026.12.0', now: () => x.time, chance: () => 0.5, ask: async (etag) => {
    x.asked.push(etag);
    if (x.answer instanceof Error) throw x.answer;
    return x.answer;
  }, ...options });
  return Object.assign(x, updates);
}

describe('which version is newer', () => {
  it('figure by figure, and any with a year than those of before', () => {
    for (const [a, b] of [['0.3.1', '0.3.0'], ['2026.12.0', '0.3.0'], ['2026.12.10', '2026.12.9'], ['2027.1.0', '2026.12.9'], ['2027.10.0', '2027.9.3']]) {
      expect(isNewer(a, b), `${a} > ${b}`).toBe(true);
      expect(isNewer(b, a), `${b} > ${a}`).toBe(false);
    }
    expect(isNewer('v2026.12.0', '2026.12.0')).toBe(false);
  });
  it('what is not a version is never newer', () => {
    for (const x of ['main', '', undefined, '2027.1', '2027.1.0-beta']) expect(isNewer(x, '0.3.0')).toBe(false);
  });
});

describe('looking for a newer version', () => {
  it('says which one, with its notes and its documentation, and where the pages of this one are', async () => {
    const u = launch({ list: list('2027.1.0', '2026.12.0') });
    const { docs, update } = await u.check();
    expect(docs).toMatch(/github\.io\/dollhaus\/v2026\.12\.0\/$/);
    expect(update).toEqual({ version: '2027.1.0', notes: expect.stringMatching(/tag\/v2027\.1\.0$/), docs: expect.stringMatching(/github\.io\/dollhaus\/$/) });
  });
  it('sends to its entry in the website, if it has one', async () => {
    const [last, ...rest] = list('2027.1.0', '2026.12.0');
    expect((await launch({ list: [{ ...last, news: true }, ...rest] }).check()).update.notes).toMatch(/github\.io\/dollhaus\/news\/2027-1-0$/);
    expect(launch({}, { news: { version: '2026.12.0', changes: [] } }).about().notes).toMatch(/news\/2026-12-0$/);
    expect(launch({}, { news: { version: '0.3.0', changes: [] } }).about().notes).toMatch(/tag\/v2026\.12\.0$/);
  });
  it('says nothing with the last one, or with one that is not published yet', async () => {
    expect(await launch({ list: list('2026.12.0', '0.3.0') }).check()).toEqual({ docs: expect.stringMatching(/github\.io\/dollhaus\/$/) });
    expect((await launch({ list: list('0.3.0') }).check()).update).toBeUndefined();
  });
  it('sends to the repository for the pages of a version that has left the website', async () => {
    expect((await launch({ list: list('2027.6.0', '2027.5.0') }).check()).docs).toMatch(/github\.com\/.*\/tree\/v2026\.12\.0\/docs$/);
  });
  it('asks at most every couple of hours, once for all who come at the same time', async () => {
    const u = launch({ list: list('2027.1.0'), etag: '"a"' });
    await Promise.all([u.check(), u.check()]);
    u.time += 2 * HOUR;
    await u.check();
    expect(u.asked).toHaveLength(1);
    u.time += HOUR / 6;
    u.answer = null;
    expect((await u.check()).update.version).toBe('2027.1.0');
    expect(u.asked).toEqual([undefined, '"a"']);
  });
  it('without a connection it says nothing, keeps what it knew and waits an hour', async () => {
    const u = launch(new Error('offline'));
    expect((await u.check()).update).toBeUndefined();
    await u.check();
    expect(u.asked).toHaveLength(1);
    u.time += HOUR;
    u.answer = { list: list('2027.1.0') };
    expect((await u.check()).update.version).toBe('2027.1.0');
    u.time += 3 * HOUR;
    u.answer = { list: { wrong: true } };
    expect((await u.check()).update.version).toBe('2027.1.0');
  });
  it('turned off, it never asks', async () => {
    const u = launch({ list: list('2027.1.0') }, { enabled: false });
    expect((await u.check()).update).toBeUndefined();
    expect(u.asked).toHaveLength(0);
  });
  it('the number is that of package.json, which the image has to bring', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')).toMatch(/^COPY LICENSE .*package\.json \.\/$/m);
  });
});

describe('what is new', () => {
  const news = { version: '2026.12.0', changes: ['One thing'] };
  const folder = new URL('../docs/news/', import.meta.url);

  it('is told to whoever was told of an earlier version, or of none, also when several have gone by', () => {
    const { newsFor } = launch({}, { version: '2027.2.0', news });
    for (const told of [undefined, '0.2.0', '2026.11.4']) expect(newsFor(told)).toEqual({ ...news, entry: expect.stringMatching(/news\/2026-12-0$/), before: expect.stringMatching(/news\/$/) });
    for (const told of ['2026.12.0', '2027.1.0']) expect(newsFor(told)).toBeUndefined();
  });
  it('has its entry in the website, as every one has what the list shows', () => {
    const entries = readdirSync(folder).filter((f) => f !== 'index.md');
    expect(entries).toContain(`${NEWS.version.replaceAll('.', '-')}.md`);
    for (const f of entries) {
      const head = readFileSync(new URL(f, folder), 'utf8').split('---')[1];
      expect(head, f).toMatch(/^title: .+$/m);
      expect(head, f).toMatch(/^description: .+$/m);
      expect(head, f).toMatch(/^date: \d{4}-\d\d-\d\d$/m);
      expect(/^version: (.+)$/m.exec(head)?.[1].replaceAll('.', '-'), f).toBe(f.slice(0, -3));
    }
  });
});
