import { Readable } from 'node:stream';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../scripts/folders.mjs';
import { packsIn } from '../server/packs.mjs';
import { archiveOf, download, isPublic, publicLookup } from '../server/remote.mjs';
import { unzip, zip } from '../server/zip.mjs';

const json = (x) => Buffer.from(JSON.stringify(x));
const card = { name: 'Theirs', author: 'Eva', license: 'CC0-1.0' };
const pouf = { name: 'Their pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4] };
const pack = (root, more = []) => [[`${root}pack.json`, json(card)], [`${root}pieces/pouf.json`, json(pouf)], ...more];
const read = (files, where = { name: 'My Shop' }) => packsIn(zip(files), [LIBRARY], where);

/** A .zip with one compressed file, written as any program would */
function compressed(name, raw) {
  const [n, packed] = [Buffer.from(name), deflateRawSync(raw)];
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(n.length, 26);
  const index = Buffer.alloc(46);
  index.writeUInt32LE(0x02014b50, 0);
  index.writeUInt16LE(8, 10);
  index.writeUInt32LE(packed.length, 20);
  index.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + n.length + packed.length, 16);
  return Buffer.concat([local, n, packed, index, n, end]);
}

describe('a .zip', () => {
  it('is read as it was written, and compressed', async () => {
    expect([...(await unzip(zip([['a/ñ.txt', Buffer.from('hello')], ['b', Buffer.alloc(0)]])))].map(([n, d]) => [n, d.toString()])).toEqual([['a/ñ.txt', 'hello'], ['b', '']]);
    expect((await unzip(compressed('a.txt', Buffer.from('hello '.repeat(50))))).get('a.txt').toString()).toBe('hello '.repeat(50));
  });
  it('one that is broken, or that grows too much, is said', async () => {
    const big = compressed('a.txt', Buffer.alloc(1_000_000));
    await expect(unzip(big, undefined, 1000)).rejects.toThrow('too big');
    await expect(unzip(Buffer.from('nothing at all, but long enough'))).rejects.toThrow('not a .zip');
    await expect(unzip(big.subarray(100))).rejects.toThrow('broken');
    // What is not wanted is not even opened
    expect((await unzip(big, () => false, 1000)).size).toBe(0);
  });
});

describe('the packs of a .zip', () => {
  const names = ({ packs }) => [...packs.keys()];
  it('are found wherever they are', async () => {
    expect(names(await read(pack('theirs/')))).toEqual(['theirs']);
    expect(names(await read(pack('')))).toEqual(['my-shop']);
    expect(names(await read([['__MACOSX/theirs/pack.json', Buffer.from('x')], ['README.md', Buffer.from('x')], ...pack('packs/a/'), ...pack('packs/b/')]))).toEqual(['a', 'b']);
  });
  it('in a repository, its folder and its branch do not count', async () => {
    const all = [...pack('shop-main/'), ...pack('shop-main/packs/a/')];
    expect(names(await read(all, { name: 'shop', repository: true }))).toEqual(['shop', 'a']);
    expect(names(await read(all, { name: 'shop', repository: true, under: 'packs/a' }))).toEqual(['a']);
    await expect(read(all, { name: 'shop', repository: true, under: 'packs/c' })).rejects.toThrow('no pack there');
  });
  it('one that is wrong does not stop the others', async () => {
    const bad = (root, name, x) => pack(root).map(([n, d]) => [n, n.endsWith(name) ? x : d]);
    const { packs, mistakes } = await read([...pack('good/'), ...bad('a/', 'pack.json', json({ name: 'x' })), ...bad('b/', 'pouf.json', Buffer.from('{')), ...pack('dollhaus/'), ...pack('c/', [['c/pieces/sheet.json', json({ ...pouf, type: 'picture', image: 'no.jpg', credit: 'x' })]]), ['d/pack.json', json(card)]]);
    expect([...packs.keys()]).toEqual(['good']);
    expect(mistakes.map((m) => m.slice(0, m.indexOf(':')))).toEqual(['a', 'b', 'c', 'd', 'dollhaus']);
    expect(mistakes[1]).toContain('pieces/pouf.json is not valid JSON');
  });
});

describe('a link', () => {
  it('to a repository or a folder of it goes to its .zip', () => {
    for (const [from, to, under] of [
      ['https://github.com/eva/shop', 'https://github.com/eva/shop/archive/HEAD.zip', ''],
      ['https://github.com/eva/shop.git', 'https://github.com/eva/shop/archive/HEAD.zip', ''],
      ['https://github.com/eva/shop/tree/main/packs/a', 'https://github.com/eva/shop/archive/main.zip', 'packs/a'],
      ['https://github.com/eva/shop/blob/main/out/a.zip', 'https://github.com/eva/shop/raw/main/out/a.zip', ''],
      ['https://gitlab.com/group/sub/shop', 'https://gitlab.com/group/sub/shop/-/archive/HEAD/shop.zip', ''],
      ['https://gitlab.com/eva/shop/-/tree/main/packs/a?ref_type=heads', 'https://gitlab.com/eva/shop/-/archive/main/shop.zip', 'packs/a'],
      ['https://example.com/a/b.zip?x=1', 'https://example.com/a/b.zip?x=1', ''],
    ]) expect(archiveOf(from), from).toMatchObject({ url: to, under });
    for (const bad of ['shop', 'http://github.com/eva/shop', 'https://eva:x@github.com/eva/shop', 'https://example.com:8443/a.zip', 'https://example.com/shop', 'https://example.com/%ff.zip', 'file:///etc/passwd']) expect(() => archiveOf(bad), bad).toThrow();
  });
  it('never goes inside the home network', async () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.100.100.100', '0.0.0.0', '224.0.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::1', 'x']) expect(isPublic(ip), ip).toBe(false);
    for (const ip of ['140.82.121.4', '2606:50c0:8000::153']) expect(isPublic(ip), ip).toBe(true);
    for (const url of ['https://127.0.0.1/a.zip', 'https://2130706433/a.zip', 'https://0x7f.1/a.zip', 'https://[::1]/a.zip', 'https://[::ffff:127.0.0.1]/a.zip']) await expect(download(url, () => expect.fail()), url).rejects.toThrow('private address');
    const found = (...l) => new Promise((done) => publicLookup('x', { all: true }, (err, x) => done(err?.message ?? x), (_, __, f) => f(null, l.map((address) => ({ address, family: 4 })))));
    expect(await found('140.82.121.4')).toHaveLength(1);
    expect(await found('140.82.121.4', '192.168.1.1')).toContain('private address');
  });
  it('is followed only where it can go, and up to a size', async () => {
    const answer = (statusCode, headers = {}, body = []) => Object.assign(Readable.from(body), { statusCode, headers });
    const web = (pages) => (url) => Promise.resolve(pages[url.href]());
    const ok = web({ 'https://a.com/x.zip': () => answer(302, { location: '/y.zip' }), 'https://a.com/y.zip': () => answer(200, {}, [Buffer.from('ab'), Buffer.from('c')]) });
    expect((await download('https://a.com/x.zip', ok)).toString()).toBe('abc');
    for (const [location, why] of [['http://a.com/', 'https'], ['https://192.168.1.1/', 'private address'], ['https://a.com/x.zip', 'round and round']]) await expect(download('https://a.com/x.zip', web({ 'https://a.com/x.zip': () => answer(302, { location }) })), location).rejects.toThrow(why);
    await expect(download('https://a.com/x.zip', web({ 'https://a.com/x.zip': () => answer(404) }))).rejects.toThrow('private');
    await expect(download('https://a.com/x.zip', web({ 'https://a.com/x.zip': () => answer(200, {}, Array(40).fill(Buffer.alloc(1024 * 1024))) }))).rejects.toThrow('too big');
  });
});
