import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readCatalog } from '../server/packs.mjs';
import { LIBRARY, LOCALES, folderOf } from '../scripts/folders.mjs';
import { openDeleted } from '../server/deleted.mjs';
import { BadLink } from '../server/remote.mjs';
import { createApp } from '../server/server.mjs';
import { unzip, zip } from '../server/zip.mjs';

const CODE = 'abc123';
let dir, data, server, url, notices;
/** The published versions, and how many times they have been asked for */
let published = [];
let asked = 0;
/** What the program says is new */
let news = { version: '0.3.0', changes: ['Something told after the update'] };
/** What there is on the internet, by its link */
let link = {};
const fetchLink = async (x) => link[x] ?? Promise.reject(new BadLink('There is nothing at that link, or it is private'));
const launchServer = async () => {
  notices = [];
  server = await createApp({ web: dir, data, houses: join(dir, 'houses'), library: LIBRARY, locales: LOCALES, code: CODE, fetchLink, updates: { version: '0.3.0', news, ask: async () => (asked++, { list: published }) }, notify: (t) => notices.push(t) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
};
const stop = () => new Promise((r) => { server.close(r); server.closeAllConnections(); });

/** A request from whoever has that cookie */
const request = (cookie, method, path, x, type = 'application/json') => fetch(`${url}${path}`, { method: method, redirect: 'manual', headers: { ...(cookie && { cookie }), ...(method !== 'GET' && { 'content-type': type }) }, ...(x !== undefined && { body: typeof x === 'string' ? x : JSON.stringify(x) }) });
const state = async (...a) => (await request(...a)).status;
const cookieOf = (r) => r.headers.get('set-cookie')?.split(';')[0];
const enter = async (id, password = `password-of-${id}`) => cookieOf(await request(null, 'POST', '/api/enter', { id, password }));
const dataOf = async (r) => JSON.parse((await r.text()).match(/id="data">([^<]*)</)[1]);
const save = (cookie, house, id, v = { id }, type) => request(cookie, 'PUT', `/houses/${house}/api/variants/${id}`, v, type);
/** With what the server says of each one: its version, and who saved it */
const listAll = async (cookie, house) => (await request(cookie, 'GET', `/houses/${house}/api/variants`)).json();
const list = async (...a) => (await listAll(...a)).map(({ version: _, saved: _s, ...v }) => v);
const setUp = async () => cookieOf(await request(null, 'POST', '/api/set-up', { code: CODE, id: 'ana', name: 'Ana', password: 'password-of-ana' }));
const invite = async (admin, x) => (await request(admin, 'POST', '/api/admin/invitations', { name: 'Someone', ...x })).json();
const use = (token, x) => request(null, 'POST', '/api/link/use', { token, ...x });
/** Someone new, with their invitation, who sets their password; `admin` is given afterwards */
const signUp = async (who, id, { admin, ...x }) => {
  expect((await use((await invite(who, x)).token, { id, name: id, password: `password-of-${id}` })).status).toBe(204);
  if (admin) expect(await state(who, 'PUT', `/api/admin/users/${id}`, { name: id, admin, ...x })).toBe(200);
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'house-'));
  data = join(dir, 'data');
  await writeFile(join(dir, 'index.html'), '<title>Dollhaus</title><script type="application/json" id="data"></script>');
  await cp(folderOf('sample'), join(dir, 'houses', 'one'), { recursive: true });
  await cp(folderOf('sample'), join(dir, 'houses', 'other'), { recursive: true });
  await launchServer();
});
afterEach(async () => {
  await stop();
  await rm(dir, { recursive: true });
});

describe('the first user', () => {
  it('needs the code of the logs, and it works only once', async () => {
    expect(notices.join()).toContain(CODE);
    const x = { id: 'ana', name: 'Ana', password: 'password-of-ana' };
    expect(await state(null, 'POST', '/api/set-up', { ...x, code: 'other' })).toBe(403);
    expect(await state(null, 'POST', '/api/set-up', { ...x, code: CODE, password: 'short' })).toBe(400);
    const ana = await setUp();
    expect((await dataOf(await request(ana, 'GET', '/admin'))).users.map((u) => u.id)).toEqual(['ana']);
    expect(await state(null, 'POST', '/api/set-up', { ...x, id: 'eva', code: CODE })).toBe(409);
    await stop();
    await launchServer();
    expect(notices).toEqual([]);
  });
  it('a broken users file does not let anyone create another administrator', async () => {
    await setUp();
    await writeFile(join(data, 'access', 'users.json'), '{');
    expect(await state(null, 'POST', '/api/set-up', { id: 'eva', name: 'Eva', password: 'password-of-eva', code: CODE })).toBe(500);
    expect(await state(null, 'GET', '/')).toBe(500);
  });
});

describe('sessions', () => {
  it('without logging in nothing is seen or touched', async () => {
    await setUp();
    for (const r of ['/', '/account', '/admin', '/houses/one/', '/houses/does-not-exist/']) {
      const p = await request(null, 'GET', r);
      expect(p.status, r).toBe(401);
      expect(Object.keys(await dataOf(p)), r).toEqual(['view', 'locales']);
    }
    expect(await state(null, 'GET', '/houses/one/api/variants')).toBe(401);
    expect(await state(null, 'PUT', '/houses/one/api/variants/a', { id: 'a' })).toBe(401);
    expect(await state(null, 'PUT', '/api/admin/users/eva', {})).toBe(401);
    expect(await state('dollhaus_session=' + '0'.repeat(64), 'GET', '/houses/one/')).toBe(401);
    expect(await state(null, 'GET', '/package.json')).toBe(404);
    expect(await state(null, 'GET', '/health')).toBe(200);
  });
  it('you log in with the password, stay in after a restart and log out', async () => {
    await setUp();
    expect(await state(null, 'POST', '/api/enter', { id: 'ana', password: 'wrong' })).toBe(403);
    expect(await state(null, 'POST', '/api/enter', { id: 'constructor', password: 'wrong' })).toBe(403);
    const ana = await enter('ana');
    await stop();
    await launchServer();
    expect(await state(ana, 'GET', '/account')).toBe(200);
    expect(await state(ana, 'POST', '/api/leave', {})).toBe(204);
    expect(await state(ana, 'GET', '/account')).toBe(401);
  });
  it('scripts cannot read the cookie, and with HTTPS it only travels encrypted', async () => {
    await setUp();
    const r = (proto) => fetch(`${url}/api/enter`, { method: 'POST', headers: { 'content-type': 'application/json', ...(proto && { 'x-forwarded-proto': proto }) }, body: '{"id":"ana","password":"password-of-ana"}' });
    expect((await r()).headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+$/);
    expect((await r('https')).headers.get('set-cookie')).toMatch(/; Secure$/);
  });
  it('after several failures in a row you have to wait, even with the right one', async () => {
    await setUp();
    const r = await Promise.all(Array.from({ length: 7 }, () => state(null, 'POST', '/api/enter', { id: 'ana', password: 'wrong' })));
    expect(r).toContain(429);
    expect(await state(null, 'POST', '/api/enter', { id: 'ana', password: 'password-of-ana' })).toBe(429);
  });
  it('changing the password closes the other sessions', async () => {
    const old = await setUp();
    const other = await enter('ana');
    expect(await state(other, 'POST', '/api/password', { current: 'wrong', fresh: 'fresh-one-of-ana' })).toBe(403);
    const r = await request(other, 'POST', '/api/password', { current: 'password-of-ana', fresh: 'fresh-one-of-ana' });
    expect(await state(old, 'GET', '/account')).toBe(401);
    expect(await state(cookieOf(r), 'GET', '/account')).toBe(200);
    expect(await enter('ana', 'fresh-one-of-ana')).toBeTruthy();
  });
});

it('lets run every script of the account page, and no other', async () => {
  const r = await request(null, 'GET', '/');
  const [, nonce] = r.headers.get('content-security-policy').match(/script-src 'nonce-([^']+)'/);
  const scripts = [...(await r.text()).matchAll(/<script([^>]*)>/g)].map(([, x]) => x).filter((x) => !x.includes('application/json'));
  expect(scripts).toEqual([` nonce="${nonce}"`, ` nonce="${nonce}" type="module"`]);
});

describe('links', () => {
  const tally = async (ana) => (await dataOf(await request(ana, 'GET', '/admin'))).invitations.length;
  const view = (token) => state(null, 'POST', '/api/link', { token });
  it('with the invitation each person chooses their username and password, only once', async () => {
    const ana = await setUp();
    const { token, invitations } = await invite(ana, { name: 'Eva', houses: { one: 'view' } });
    expect(invitations.map(({ name, houses, from }) => [name, houses, from])).toEqual([['Eva', { one: 'view' }, 'ana']]);
    // The link is not written anywhere
    expect(JSON.stringify(invitations)).not.toMatch(/[0-9a-f]{64}/);
    expect(await readFile(join(data, 'access', 'users.json'), 'utf8')).not.toContain(token);
    expect(await state(null, 'GET', '/invitation')).toBe(200);
    expect(await (await request(null, 'POST', '/api/link', { token })).json()).toEqual({ name: 'Eva', from: 'Ana', houses: ['Sample house'] });
    // A failure does not use it up
    expect((await use(token, { id: 'ana', name: 'Eva', password: 'password-of-eva' })).status).toBe(409);
    expect((await use(token, { name: 'Eva', password: 'password-of-eva' })).status).toBe(400);
    expect((await use(token, { id: 'eva', name: 'Eva', password: 'short' })).status).toBe(400);
    const two = await Promise.all(['eva', 'leo'].map((id) => use(token, { id, name: id, password: 'password-of-eva', admin: true, houses: { other: 'save' } })));
    expect(two.map((r) => r.status).sort()).toEqual([204, 410]);
    const eva = cookieOf(two.find((r) => r.status === 204));
    const d = await dataOf(await request(eva, 'GET', '/account'));
    expect([d.me.admin, d.houses.map((c) => [c.id, c.permission])]).toEqual([false, [['one', 'view']]]);
    expect(await tally(ana)).toBe(0);
  });
  it('expires, and stops working when it is cancelled or another link is created', async () => {
    const ana = await setUp();
    const { id, token } = await invite(ana, {});
    const other = (await (await request(ana, 'POST', `/api/admin/invitations/${id}`, {})).json()).token;
    expect([await view(token), await view(other), await view(''), await view(undefined)]).toEqual([410, 200, 410, 410]);
    const file = join(data, 'access', 'users.json');
    const a = JSON.parse(await readFile(file, 'utf8'));
    a.invitations[id].end = Date.now() - 1;
    await writeFile(file, JSON.stringify(a));
    expect(await view(other)).toBe(410);
    expect((await use(other, { id: 'eva', name: 'Eva', password: 'password-of-eva' })).status).toBe(410);
    const third = await invite(ana, {});
    expect(await state(ana, 'DELETE', `/api/admin/invitations/${third.id}`)).toBe(200);
    expect(await view(third.token)).toBe(410);
  });
  it('only administrators invite, and the houses and groups of an invitation can be changed', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', {});
    const eva = await enter('eva');
    for (const r of ['invitations', 'users/ana/link']) expect(await state(eva, 'POST', `/api/admin/${r}`, { name: 'Leo' })).toBe(403);
    await request(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { other: 'save' } });
    const { id, token } = await invite(ana, {});
    expect(await state(ana, 'POST', '/api/admin/changes', { changes: [{ type: 'invitations', id, house: 'one', permission: 'view' }, { type: 'invitations', id, group: 'family', here: true }] })).toBe(200);
    const leo = cookieOf(await use(token, { id: 'leo', name: 'Leo', password: 'password-of-leo' }));
    expect((await dataOf(await request(leo, 'GET', '/account'))).houses.map((c) => [c.id, c.permission])).toEqual([['one', 'view'], ['other', 'save']]);
  });
  it('whoever forgets their password sets another with a link, and the old one works until then', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', {});
    const requestIt = async () => (await (await request(ana, 'POST', '/api/admin/users/eva/link', {})).json()).token;
    const [old, token] = [await requestIt(), await requestIt()];
    expect([await view(old), await tally(ana)]).toEqual([410, 0]);
    const eva = await enter('eva');
    expect(await state(eva, 'GET', '/account')).toBe(200);
    expect((await use(token, { password: 'another-of-eva', id: 'ana' })).status).toBe(204);
    expect(await state(eva, 'GET', '/account')).toBe(401);
    expect(await enter('eva', 'another-of-eva')).toBeTruthy();
    expect(await view(token)).toBe(410);
    const last = await requestIt();
    await request(ana, 'DELETE', '/api/admin/users/eva');
    expect(await view(last)).toBe(410);
  });
});

describe('permissions', () => {
  let ana;
  beforeEach(async () => {
    ana = await setUp();
  });
  it('each person sees only their houses, and does not learn whether there are others', async () => {
    await signUp(ana, 'eva', { houses: { one: 'save' } });
    const eva = await enter('eva');
    const r = await request(eva, 'GET', '/?style=dusk');
    expect([r.status, r.headers.get('location')]).toEqual([302, '/houses/one/?style=dusk']);
    expect((await dataOf(await request(eva, 'GET', '/houses/one/'))).session).toEqual({ about: expect.objectContaining({ version: '0.3.0' }), house: 'Sample house', permission: 'save', id: 'one', me: { name: 'eva', admin: false }, houses: [{ id: 'one', name: 'Sample house', permission: 'save' }] });
    const [foreign, madeUp] = await Promise.all(['other', 'nothing'].map(async (c) => (await request(eva, 'GET', `/houses/${c}/`)).text()));
    expect(foreign.replace(/nonce="[^"]+"/g, '')).toBe(madeUp.replace(/nonce="[^"]+"/g, ''));
    expect(foreign).not.toContain('spaces');
    expect(foreign).not.toContain('"other"');
    // The small plan, only of theirs
    const { houses } = await dataOf(await request(eva, 'GET', '/account'));
    expect(houses.map((c) => [c.id, c.plan.walls.length > 0])).toEqual([['one', true]]);
    // And how big it is, without the garage
    const { rooms } = JSON.parse(await readFile(join(folderOf('sample'), 'home.json'), 'utf8'));
    expect([houses[0].plan.floors, houses[0].plan.rooms, houses[0].plan.surface]).toEqual([1, rooms.length, rooms.reduce((n, z) => n + z.surface, 0)]);
    expect(await state(eva, 'GET', '/houses/other/api/variants')).toBe(404);
    expect((await save(eva, 'other', 'a')).status).toBe(404);
    expect(await state(eva, 'DELETE', '/houses/other/api/variants/a')).toBe(404);
  });
  it('whoever can only view opens the designs but does not change them', async () => {
    await save(ana, 'one', 'a');
    await signUp(ana, 'eva', { houses: { one: 'view' } });
    const eva = await enter('eva');
    expect(await list(eva, 'one')).toEqual([{ id: 'a' }]);
    expect((await save(eva, 'one', 'b')).status).toBe(403);
    expect(await state(eva, 'DELETE', '/houses/one/api/variants/a')).toBe(403);
  });
  it('a group gives access to its houses and the greater permission wins', async () => {
    expect(await state(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { one: 'save', other: 'view', third: 'all' } })).toBe(200);
    await signUp(ana, 'eva', { groups: ['family', 'not-there'], houses: { one: 'view' } });
    const eva = await enter('eva');
    expect((await dataOf(await request(eva, 'GET', '/'))).houses.map((c) => [c.id, c.permission])).toEqual([['one', 'save'], ['other', 'view']]);
    // Removing the group is noticed in the next request
    expect(await state(ana, 'DELETE', '/api/admin/groups/family')).toBe(200);
    expect((await save(eva, 'one', 'a')).status).toBe(403);
    expect(await state(eva, 'GET', '/houses/other/')).toBe(404);
  });
  it('many changes at once: all or none', async () => {
    await signUp(ana, 'eva', {});
    await signUp(ana, 'leo', { houses: { other: 'view' } });
    await request(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { one: 'view' } });
    const several = (who, changes) => request(who, 'POST', '/api/admin/changes', { changes });
    const r = await (await several(ana, [{ type: 'users', id: 'eva', house: 'one', permission: 'save' }, { type: 'groups', id: 'family', house: 'other', permission: 'view' }, { type: 'users', id: 'leo', house: 'other', permission: '' }, { type: 'users', id: 'leo', group: 'family', here: true }])).json();
    expect(r.users.map(({ id, houses, groups }) => [id, houses, groups])).toEqual([['ana', {}, []], ['eva', { one: 'save' }, []], ['leo', {}, ['family']]]);
    expect(r.groups[0].houses).toEqual({ one: 'view', other: 'view' });
    for (const bad of [{ type: 'users', id: 'nobody', house: 'one', permission: 'view' }, { type: 'users', id: 'eva', group: 'constructor', here: true }, { type: 'users', id: 'eva', house: 'one', permission: 'all' }, null])
      expect((await several(ana, [{ type: 'users', id: 'eva', house: 'one', permission: '' }, bad])).status).toBeGreaterThanOrEqual(400);
    const eva = await enter('eva');
    expect((await save(eva, 'one', 'a')).status).toBe(200);
    expect((await several(eva, [{ type: 'users', id: 'eva', house: 'other', permission: 'view' }])).status).toBe(403);
  });
  it('several people, invitations and groups are deleted at once: all or none', async () => {
    await request(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { one: 'save' } });
    await request(ana, 'PUT', '/api/admin/groups/friends', { name: 'Friends', houses: { other: 'view' } });
    await signUp(ana, 'eva', { groups: ['family', 'friends'] });
    await signUp(ana, 'leo', {});
    const { id, token } = await invite(ana, { name: 'Zoe', groups: ['family'] });
    const eva = await enter('eva');
    const leo = await enter('leo');
    const remove = (who, ...list) => request(who, 'POST', '/api/admin/remove', { list: list.map(([type, x]) => ({ type, id: x })) });
    expect((await remove(eva, ['users', 'leo'])).status).toBe(403);
    // With one that is not there, or without any administrator left, none is deleted
    for (const bad of [['users', 'nobody'], ['groups', 'constructor'], ['links', 'x'], ['users', 'ana']]) expect((await remove(ana, ['users', 'leo'], bad)).status, bad.join()).toBe(409);
    expect((await remove(ana)).status).toBe(400);
    expect(await state(leo, 'GET', '/')).toBe(200);
    const r = await (await remove(ana, ['groups', 'family'], ['groups', 'friends'])).json();
    expect([r.groups, r.users.map((u) => u.groups), r.invitations.map((i) => i.groups)]).toEqual([[], [[], [], []], [[]]]);
    expect(await state(eva, 'GET', '/houses/one/')).toBe(404);
    const left = await (await remove(ana, ['users', 'eva'], ['users', 'leo'], ['invitations', id])).json();
    expect([left.users.map((u) => u.id), left.invitations]).toEqual([['ana'], []]);
    expect([await state(eva, 'GET', '/'), await state(leo, 'GET', '/'), await state(null, 'POST', '/api/link', { token })]).toEqual([401, 401, 410]);
  });
  it('only administrators administer, and there is always one left', async () => {
    await signUp(ana, 'eva', { houses: { one: 'save' } });
    const eva = await enter('eva');
    expect(await state(eva, 'GET', '/admin')).toBe(403);
    expect(await state(eva, 'PUT', '/api/admin/users/eva', { name: 'Eva', admin: true })).toBe(403);
    expect(await state(eva, 'DELETE', '/api/admin/users/ana')).toBe(403);
    expect(await state(ana, 'PUT', '/api/admin/users/ana', { name: 'Ana', admin: false })).toBe(409);
    expect(await state(ana, 'DELETE', '/api/admin/users/ana')).toBe(409);
    expect(await state(ana, 'PUT', '/api/admin/users/nobody', { name: 'Other' })).toBe(404);
    expect(await state(ana, 'DELETE', '/api/admin/users/eva')).toBe(200);
    expect(await state(eva, 'GET', '/')).toBe(401);
  });
  it('passwords do not leave the server, and only it can read the file', async () => {
    const r = await (await request(ana, 'PUT', '/api/admin/groups/g', { name: 'G' })).text();
    expect(r + (await (await request(ana, 'GET', '/admin')).text())).not.toMatch(/scrypt|password-of/);
    const file = join(data, 'access', 'users.json');
    expect(await readFile(file, 'utf8')).not.toContain('password-of-ana');
    expect((await stat(file)).mode & 0o777).toBe(0o600);
  });
});

describe('whoever administers a house', () => {
  let ana, eva;
  const changes = (who, ...l) => state(who, 'POST', '/api/admin/changes', { changes: l });
  beforeEach(async () => {
    ana = await setUp();
    await request(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { one: 'view', other: 'save' } });
    await signUp(ana, 'eva', { houses: { one: 'admin', other: 'view' } });
    await signUp(ana, 'leo', { houses: { one: 'view', other: 'save' }, groups: ['family'] });
    await signUp(ana, 'max', { houses: { other: 'view' } });
    eva = await enter('eva');
  });
  it('sees who enters it, and nothing about the other houses', async () => {
    const r = await request(eva, 'GET', '/admin');
    expect(r.status).toBe(200);
    const d = await dataOf(r);
    expect(d.houses.map((c) => c.id)).toEqual(['one']);
    expect(d.users).toEqual([{ id: 'eva', name: 'eva', groups: [], houses: { one: 'admin' } }, { id: 'leo', name: 'leo', groups: ['family'], houses: { one: 'view' } }]);
    expect(d.groups).toEqual([{ id: 'family', name: 'Family', houses: { one: 'view' } }]);
    expect(JSON.stringify(d)).not.toMatch(/"(other|max|ana)"/);
    expect((await save(eva, 'one', 'a')).status).toBe(200);
    expect((await save(eva, 'other', 'a')).status).toBe(403);
  });
  it('changes what others do in it, and only in it', async () => {
    const leo = { type: 'users', id: 'leo', house: 'one' };
    expect(await changes(eva, { ...leo, permission: 'save' })).toBe(200);
    expect((await save(await enter('leo'), 'one', 'b')).status).toBe(200);
    expect(await changes(eva, { ...leo, house: 'other', permission: '' })).toBe(403);
    expect(await changes(eva, { type: 'users', id: 'max', house: 'one', permission: 'view' })).toBe(409);
    expect(await changes(eva, { type: 'users', id: 'ana', house: 'one', permission: '' })).toBe(409);
    expect(await changes(eva, { type: 'users', id: 'eva', house: 'one', permission: '' })).toBe(403);
    expect(await changes(eva, { type: 'groups', id: 'family', house: 'one', permission: 'admin' })).toBe(403);
    expect(await changes(eva, { type: 'users', id: 'leo', house: 'one', group: 'family', here: false })).toBe(403);
    for (const [method, path] of [['PUT', 'users/leo'], ['DELETE', 'users/leo'], ['POST', 'users/leo/link'], ['PUT', 'groups/family'], ['DELETE', 'groups/family']]) expect(await state(eva, method, `/api/admin/${path}`, method === 'DELETE' ? undefined : { name: 'x', admin: true }), path).toBe(403);
    expect(await state(eva, 'GET', '/api/admin/designs/other')).toBe(404);
    // Whoever only saves designs administers nothing
    const max = await enter('leo');
    expect([await state(max, 'GET', '/admin'), await changes(max, { ...leo, permission: 'admin' })]).toEqual([403, 403]);
  });
  it('changes its name and description, and nobody overwrites what they have not seen', async () => {
    const seen = async (cookie, page = '/admin') => (await dataOf(await request(cookie, 'GET', page))).houses;
    const put = (cookie, id, x) => request(cookie, 'PUT', `/api/admin/houses/${id}`, x);
    const leo = await enter('leo');
    const [{ version }] = await seen(eva);
    const r = await put(eva, 'one', { name: ' Beach house ', description: 'By the sea.\r\nTwo rooms. ', version });
    expect(r.status).toBe(200);
    const answer = await r.json();
    expect(answer.houses).toEqual(await seen(eva));
    expect(answer.houses).toMatchObject([{ id: 'one', name: 'Beach house', description: 'By the sea.\nTwo rooms.', permission: 'admin' }]);
    expect(answer).not.toHaveProperty('catalogs');
    // Everywhere, with the same address
    expect((await seen(leo, '/account')).map((c) => [c.id, c.name])).toEqual([['one', 'Beach house'], ['other', 'Sample house']]);
    expect((await dataOf(await request(ana, 'GET', '/houses/one/'))).session).toMatchObject({ id: 'one', house: 'Beach house', houses: [{ id: 'one', name: 'Beach house' }, { id: 'other', name: 'Sample house' }] });
    const { token } = await invite(ana, { name: 'Max', houses: { one: 'view' } });
    expect((await (await request(null, 'POST', '/api/link', { token })).json()).houses).toEqual(['Beach house']);

    // With what they were seeing before, or without saying it
    expect([(await put(ana, 'one', { name: 'Mine', version })).status, (await put(ana, 'one', { name: 'Mine' })).status]).toEqual([412, 412]);
    // Two at once: only one of them
    const [now] = await seen(ana);
    const both = await Promise.all(['A', 'B'].map((name) => put(ana, 'one', { name, version: now.version })));
    expect(both.map((x) => x.status).sort()).toEqual([200, 412]);

    // Only whoever administers it, and only what is valid
    const other = (await seen(ana)).find((c) => c.id === 'other');
    expect([(await put(eva, 'other', { name: 'x', version: other.version })).status, (await put(leo, 'one', { name: 'x' })).status, (await put(ana, 'none', { name: 'x' })).status]).toEqual([404, 403, 404]);
    for (const x of [{ name: ' ' }, { name: 'x'.repeat(61) }, { description: 5 }, { description: 'x'.repeat(601) }]) expect((await put(ana, 'other', { ...x, version: other.version })).status, JSON.stringify(x).slice(0, 40)).toBe(400);

    // Its files are not touched. What is again as in them is no longer kept, and a damaged file only leaves the names of the files.
    const files = JSON.parse(await readFile(join(dir, 'houses', 'one', 'house.json'), 'utf8'));
    expect(files.name).toBe('Sample house');
    const last = (await seen(ana)).find((c) => c.id === 'one');
    expect((await put(ana, 'one', { name: 'Sample house', description: '', version: last.version })).status).toBe(200);
    expect(JSON.parse(await readFile(join(data, 'homes.json'), 'utf8'))).toEqual({});
    await writeFile(join(data, 'homes.json'), '{');
    expect((await seen(ana)).map((c) => c.name)).toEqual(['Sample house', 'Sample house']);
    expect((await put(ana, 'other', { name: 'x', version: other.version })).status).toBe(500);
    expect(await readFile(join(data, 'homes.json'), 'utf8')).toBe('{');
  });
  it('invites only to it, and does not get hold of an invitation to other houses', async () => {
    const { token, invitations } = await invite(eva, { name: 'Zoe', houses: { one: 'save', other: 'save' }, groups: ['family'] });
    expect(invitations.map((i) => [i.houses, i.whole])).toEqual([[{ one: 'save' }, true]]);
    expect(await state(eva, 'POST', '/api/admin/invitations', { name: 'Zoe', houses: { other: 'view' } })).toBe(400);
    const zoe = cookieOf(await use(token, { id: 'zoe', name: 'Zoe', password: 'password-of-zoe' }));
    expect((await dataOf(await request(zoe, 'GET', '/account'))).houses.map((c) => [c.id, c.permission])).toEqual([['one', 'save']]);
    for (const x of [{ houses: { one: 'view', other: 'save' } }, { houses: { one: 'view' }, groups: ['family'] }]) {
      const { id } = await invite(ana, x);
      expect((await dataOf(await request(eva, 'GET', '/admin'))).invitations.find((i) => i.id === id).whole).toBe(false);
      expect(await state(eva, 'POST', `/api/admin/invitations/${id}`, {})).toBe(404);
      expect(await state(eva, 'DELETE', `/api/admin/invitations/${id}`)).toBe(404);
    }
  });
});

describe('links that show a house without a user', () => {
  let ana;
  const HOME = [{ space: 'home', id: 'a' }];
  const create = async (who, x) => (await request(who, 'POST', '/api/admin/links', { house: 'one', name: 'Client', days: 7, designs: HOME, ...x })).json();
  const open = (token) => request(null, 'POST', '/view/open', { token });
  beforeEach(async () => {
    ana = await setUp();
    await save(ana, 'one', 'a', { id: 'a', name: 'Blue' });
    await save(ana, 'one', 'b', { id: 'b', name: 'Secret draft' });
  });
  it('shows only the chosen designs of that house, and gives nothing else', async () => {
    const { token, links } = await create(ana);
    expect(links).toMatchObject([{ house: 'one', name: 'Client', from: 'ana', designs: HOME, days: 7 }]);
    expect(JSON.stringify(links)).not.toMatch(/[0-9a-f]{64}/);
    // It can be copied again, and only the server can read its file
    const file = join(data, 'access', 'links.json');
    expect([(await stat(file)).mode & 0o777, await (await request(ana, 'GET', `/api/admin/links/${links[0].id}`)).json()]).toEqual([0o600, { token }]);
    expect(await state(null, 'GET', '/view')).toBe(200);
    // What it imports is within its path too, and is there without logging in
    const linkPage = await (await request(null, 'GET', '/view')).text();
    const imported = [...linkPage.matchAll(/^import .* from '([^']+)';$/gm)].map(([, path]) => path);
    expect(imported).toEqual(['/view/choices.mjs', '/view/i18n.mjs', '/view/lists.mjs', '/view/units.mjs']);
    for (const path of [...imported, '/choices.mjs', '/i18n.mjs', '/lists.mjs', '/units.mjs']) expect(await state(null, 'GET', path), path).toBe(200);
    const r = await open(token);
    const { path } = await r.json();
    expect(r.headers.get('set-cookie')).toContain(`Path=${path}; HttpOnly; SameSite=Lax`);
    const guest = cookieOf(r);
    const page = await request(guest, 'GET', path);
    expect(page.headers.get('x-robots-tag')).toContain('noindex');
    const text = await page.clone().text();
    expect(text).not.toMatch(/Secret draft|"ana"|"other"|"Ana"/);
    const d = await dataOf(page);
    expect(d.session).toEqual({ house: 'Sample house', permission: 'view', shared: [{ ...HOME[0], variant: { id: 'a', name: 'Blue' } }] });
    expect(Object.keys(d.spaces)).toEqual(['home']);
    // Neither that cookie nor the secret part work as a session, anywhere
    for (const c of [guest, `dollhaus_session=${token}`]) for (const p of ['/houses/one/', '/account', '/admin', '/houses/one/api/variants']) expect(await state(c, 'GET', p), p).toBe(401);
    expect((await save(guest, 'one', 'a')).status).toBe(401);
    for (const m of ['PUT', 'DELETE', 'POST']) expect(await state(guest, m, `${path}api/variants/a`, m === 'DELETE' ? undefined : { id: 'a' })).toBe(405);
    expect(await state(guest, 'GET', `${path}api/variants`)).toBe(404);
  });
  it('a deleted design is not replaced by one that was not chosen', async () => {
    const { token, id } = await create(ana, { designs: [...HOME, { space: 'home', id: 'b' }, { space: 'garage', id: 'current-garage' }] });
    const guest = cookieOf(await open(token));
    await request(ana, 'DELETE', '/houses/one/api/variants/a');
    const d = await dataOf(await request(guest, 'GET', `/view/${id}/`));
    expect([d.session.shared.map((x) => x.id), Object.keys(d.spaces)]).toEqual([['b', 'current-garage'], ['home', 'garage']]);
    await request(ana, 'DELETE', '/houses/one/api/variants/b');
    expect(await state(guest, 'GET', `/view/${id}/`)).toBe(410);
  });
  it('with several floors, only those it shows some design of are sent', async () => {
    await rm(join(dir, 'houses', 'one'), { recursive: true });
    await cp(folderOf('two-floors'), join(dir, 'houses', 'one'), { recursive: true });
    await save(ana, 'one', 'up', { id: 'up', name: 'Upstairs', space: 'first-floor' });
    const all = await (await request(ana, 'GET', '/api/admin/designs/one')).json();
    expect(all.map((x) => [x.space, x.id])).toEqual([['whole', 'current-whole'], ['whole', 'empty'], ['whole', 'a'], ['whole', 'b'], ['whole', 'up']]);
    const seen = async (designs) => {
      const { token } = await create(ana, { designs });
      const r = await open(token);
      return dataOf(await request(cookieOf(r), 'GET', (await r.json()).path));
    };
    expect(Object.keys((await seen(HOME)).spaces)).toEqual(['home']);
    const d = await seen([...HOME, { space: 'first-floor', id: 'up' }]);
    expect(Object.keys(d.spaces)).toEqual(['home', 'first-floor']);
    expect(d.session.shared.map((x) => x.id)).toEqual(['a', 'up']);
    expect(await state(ana, 'POST', '/api/admin/links', { house: 'one', name: 'x', days: 7, designs: [...HOME, { space: '../home', id: 'up' }] })).toBe(400);
    // Offered from now on, it is of the whole house
    const { spaces, session } = await seen([{ space: 'whole', id: 'up' }]);
    expect([Object.keys(spaces), Object.keys(session.shared[0].variant.floors)]).toEqual([['home', 'first-floor'], ['first-floor']]);
    // A link made before, of one floor, goes on showing only that one when the design is saved with all of them
    await save(ana, 'one', 'up', { id: 'up', name: 'Upstairs', space: 'whole', floors: { home: { palette: 'secret' }, 'first-floor': { palette: 'x' } } });
    const old = await seen([...HOME, { space: 'first-floor', id: 'up' }]);
    expect([old.session.shared.map((x) => x.space), old.session.shared[1].variant.palette, JSON.stringify(old.session).includes('secret')]).toEqual([['home', 'first-floor'], 'x', false]);
  });
  it('a layout brings the building work of its plan, and plans are not offered on their own', async () => {
    await save(ana, 'one', 'plan-x', { kind: 'plan', id: 'plan-x', name: 'New kitchen', plan: { openings: { w: { from: 1, to: 2 } } } });
    await save(ana, 'one', 'p', { id: 'p', name: 'Blue', of: 'plan-x', plan: { openings: { w: { from: 0, slim: true } }, railings: { t: { color: 'x' } } } });
    // A new plan is a draft, and its layouts are not offered until it is shared
    expect(JSON.stringify(await (await request(ana, 'GET', '/api/admin/designs/one')).json())).not.toMatch(/plan-x|New kitchen|"p"/);
    await request(ana, 'PUT', '/houses/one/api/variants/plan-x/draft', { draft: false });
    const all = await (await request(ana, 'GET', '/api/admin/designs/one')).json();
    expect(all.find((x) => x.id === 'p').name).toBe('New kitchen › Blue');
    expect(all.some((x) => x.id === 'plan-x')).toBe(false);
    const { token } = await create(ana, { designs: [{ space: 'home', id: 'p' }] });
    const r = await open(token);
    const { session } = await dataOf(await request(cookieOf(r), 'GET', (await r.json()).path));
    expect(session.shared[0].variant.plan).toEqual({ openings: { w: { from: 1, slim: true, to: 2 } }, railings: { t: { color: 'x' } } });
  });
  it('a variant of the whole house brings all its floors', async () => {
    await rm(join(dir, 'houses', 'one'), { recursive: true });
    await cp(folderOf('two-floors'), join(dir, 'houses', 'one'), { recursive: true });
    await save(ana, 'one', 'both', { id: 'both', name: 'Other stairs', space: 'whole', floors: { home: {}, 'first-floor': {} } });
    expect((await (await request(ana, 'GET', '/api/admin/designs/one')).json()).find((x) => x.id === 'both')).toEqual({ space: 'whole', id: 'both', name: 'Other stairs' });
    const { token } = await create(ana, { designs: [{ space: 'whole', id: 'both' }] });
    const r = await open(token);
    const d = await dataOf(await request(cookieOf(r), 'GET', (await r.json()).path));
    expect(Object.keys(d.spaces)).toEqual(['home', 'first-floor']);
    expect(d.session.shared[0].variant.name).toBe('Other stairs');
  });
  it("shows today's design as it is saved, or as the files of the house say", async () => {
    const { token, id } = await create(ana, { designs: [{ space: 'home', id: 'current' }, { space: 'home', id: 'empty' }] });
    const guest = cookieOf(await open(token));
    const shared = async () => (await dataOf(await request(guest, 'GET', `/view/${id}/`))).session.shared;
    expect(await shared()).toEqual([{ space: 'home', id: 'current' }, { space: 'home', id: 'empty' }]);
    await save(ana, 'one', 'current', { id: 'current', name: 'Now', palette: 'x' });
    expect(await shared()).toMatchObject([{ space: 'home', id: 'current', variant: { id: 'current', palette: 'x' } }, { space: 'home', id: 'empty' }]);
    // And as it is when it is saved again, with the garage
    await save(ana, 'one', 'current-whole', { id: 'current-whole', name: 'Now', space: 'whole', floors: { home: { palette: 'y' }, garage: { palette: 'z' } } });
    expect(await shared()).toMatchObject([{ space: 'home', id: 'current', variant: { palette: 'y' } }, { space: 'home', id: 'empty' }]);
  });
  it('without its secret part, or with that of another link, it does not open', async () => {
    const [one, two] = [await create(ana), await create(ana, { house: 'other' })];
    const guest = cookieOf(await open(one.token));
    expect(await state(null, 'GET', `/view/${one.id}/`)).toBe(401);
    expect(await state(guest, 'GET', `/view/${two.id}/`)).toBe(410);
    expect((await open('0'.repeat(64))).status).toBe(410);
    expect((await open(undefined)).status).toBe(410);
  });
  it('stops working at once when it is cancelled, replaced or expires', async () => {
    const { id, token } = await create(ana);
    const path = `/view/${id}/`;
    const guest = cookieOf(await open(token));
    expect(await state(guest, 'GET', path)).toBe(200);
    const other = (await (await request(ana, 'POST', `/api/admin/links/${id}`, {})).json()).token;
    expect([await state(guest, 'GET', path), (await open(token)).status]).toEqual([410, 410]);
    const fresh = cookieOf(await open(other));
    expect(await state(fresh, 'GET', path)).toBe(200);
    const file = join(data, 'access', 'links.json');
    const a = JSON.parse(await readFile(file, 'utf8'));
    a[id].end = Date.now() - 1;
    await writeFile(file, JSON.stringify(a));
    expect([await state(fresh, 'GET', path), (await open(other)).status]).toEqual([410, 410]);
    const forever = await create(ana, { days: null });
    const last = cookieOf(await open(forever.token));
    expect(await state(last, 'GET', `/view/${forever.id}/`)).toBe(200);
    expect(await state(ana, 'DELETE', `/api/admin/links/${forever.id}`)).toBe(200);
    expect(await state(last, 'GET', `/view/${forever.id}/`)).toBe(410);
  });
  it('only whoever administers the house creates, sees and cancels its links', async () => {
    await signUp(ana, 'eva', { houses: { one: 'admin', other: 'save' } });
    await signUp(ana, 'leo', { houses: { one: 'save' } });
    const [eva, leo] = [await enter('eva'), await enter('leo')];
    const foreign = await create(ana, { house: 'other' });
    const x = { house: 'one', name: 'Client', days: 7, designs: HOME };
    expect(await state(leo, 'POST', '/api/admin/links', x)).toBe(403);
    expect(await state(eva, 'POST', '/api/admin/links', { ...x, house: 'other' })).toBe(400);
    expect((await create(eva)).links.map((l) => l.house)).toEqual(['one']);
    expect(await state(eva, 'POST', `/api/admin/links/${foreign.id}`, {})).toBe(404);
    expect(await state(eva, 'DELETE', `/api/admin/links/${foreign.id}`)).toBe(404);
    expect([await state(eva, 'GET', `/api/admin/links/${foreign.id}`), await state(leo, 'GET', `/api/admin/links/${foreign.id}`), await state(null, 'GET', `/api/admin/links/${foreign.id}`)]).toEqual([404, 403, 401]);
    for (const wrong of [{ days: 0 }, { days: undefined }, { days: 9999 }, { designs: [] }, { designs: [{ space: 'garage', id: 'a' }] }, { designs: [{ space: 'home', id: '../a' }] }, { name: '' }]) expect(await state(ana, 'POST', '/api/admin/links', { ...x, ...wrong }), JSON.stringify(wrong)).toBe(400);
    // Today's design is there only once, also after someone changes it
    await save(ana, 'one', 'current', { id: 'current', name: 'x' });
    expect((await (await request(eva, 'GET', '/api/admin/designs/one')).json()).map((d) => [d.space, d.id])).toEqual([['whole', 'current-whole'], ['whole', 'empty'], ['whole', 'a'], ['whole', 'b']]);
  });
  it('all it needs is under /view, to give access to that path alone', async () => {
    const { token } = await create(ana);
    const r = await open(token);
    for (const [cookie, path] of [[null, '/view'], [cookieOf(r), (await r.json()).path]]) {
      const page = await (await request(cookie, 'GET', path)).text();
      for (const [, p] of page.matchAll(/(?:href|src)="(\/[^"]*)"/g)) expect(p).toMatch(/^\/view\//);
      expect(page).not.toContain("'/i18n.mjs'");
    }
    expect(await state(null, 'GET', '/view/i18n.mjs')).toBe(200);
    expect(await state(null, 'GET', '/view/icons/favicon.svg')).toBe(200);
  });
});

describe('variants', () => {
  let ana;
  beforeEach(async () => {
    ana = await setUp();
  });
  it('each house has its own, they are still there after a restart and can be deleted', async () => {
    const v = { id: 'a-1', name: 'Blue living room' };
    expect((await save(ana, 'one', 'a-1', { ...v, name: 'Before' })).status).toBe(200);
    expect((await save(ana, 'one', 'a-1', v)).status).toBe(200);
    await stop();
    await launchServer();
    expect(await list(ana, 'one')).toEqual([v]);
    expect(await list(ana, 'other')).toEqual([]);
    expect(await state(ana, 'DELETE', '/houses/one/api/variants/a-1')).toBe(204);
    expect(await list(ana, 'one')).toEqual([]);
  });
  it('rejects what is not a variant', async () => {
    expect((await save(ana, 'one', '..%2Foutside', { id: '../outside' })).status).toBe(400);
    expect((await save(ana, 'one', 'a', { id: 'b' })).status).toBe(400);
    expect((await save(ana, 'one', 'a', '{')).status).toBe(400);
    expect((await save(ana, 'one', 'a', { id: 'a' }, 'text/plain')).status).toBe(415);
    expect((await save(ana, 'one', 'a', { id: 'a', x: 'x'.repeat(1_100_000) })).status).toBe(413);
    expect(await list(ana, 'one')).toEqual([]);
  });
  it('a locked one is not changed or deleted until it is unlocked, and only whoever administers does that', async () => {
    const lock = (who, locked, id = 'a') => state(who, 'PUT', `/houses/one/api/variants/${id}/lock`, { locked });
    await save(ana, 'one', 'a', { id: 'a', name: 'A' });
    await signUp(ana, 'eva', { houses: { one: 'save' } });
    const eva = await enter('eva');
    expect(await lock(eva, true)).toBe(403);
    expect([await lock(ana, 'yes'), await lock(ana, true, 'b'), await lock(ana, true)]).toEqual([400, 404, 204]);
    for (const who of [ana, eva]) {
      expect((await save(who, 'one', 'a', { id: 'a', name: 'B' })).status).toBe(423);
      expect(await state(who, 'DELETE', '/houses/one/api/variants/a')).toBe(423);
    }
    await signUp(ana, 'leo', { houses: { one: 'view' } });
    expect(await lock(await enter('leo'), false)).toBe(403);
    expect(await lock(eva, false)).toBe(403);
    expect(await list(eva, 'one')).toEqual([{ id: 'a', name: 'A', locked: true }]);
    // As another one, yes; and nobody locks by just saving
    expect((await save(eva, 'one', 'c', { id: 'c', locked: true })).status).toBe(200);
    expect(await lock(ana, false)).toBe(204);
    expect((await save(eva, 'one', 'a', { id: 'a', name: 'B' })).status).toBe(200);
    expect(await list(eva, 'one')).toEqual([{ id: 'a', name: 'B' }, { id: 'c' }]);
  });
  it('a plan with layouts is not deleted, and with a locked one its building work does not change', async () => {
    const plan = { kind: 'plan', id: 'plan-x', name: 'New kitchen', plan: { openings: { w: { from: 1 } } } };
    const put = async (id, v) => (await save(ana, 'one', id, v)).status;
    expect(await put('a', { id: 'a', name: 'A', of: 'plan-x' })).toBe(409);
    expect([await put('plan-x', plan), await put('a', { id: 'a', name: 'A', of: 'plan-x' }), await put('b', { id: 'b', of: 'plan-current' })]).toEqual([200, 200, 200]);
    expect([await put('plan-x', { id: 'plan-x', name: 'A' }), await put('a', { ...plan, id: 'a' })]).toEqual([409, 409]);
    expect(await state(ana, 'DELETE', '/houses/one/api/variants/plan-x')).toBe(409);
    expect(await state(ana, 'PUT', '/houses/one/api/variants/a/lock', { locked: true })).toBe(204);
    expect(await put('plan-x', { ...plan, name: 'Another name' })).toBe(200);
    expect(await put('plan-x', { ...plan, plan: {} })).toBe(423);
    await state(ana, 'PUT', '/houses/one/api/variants/a/lock', { locked: false });
    expect(await put('plan-x', { ...plan, plan: {} })).toBe(200);
    expect(await state(ana, 'DELETE', '/houses/one/api/variants/a')).toBe(204);
    expect(await state(ana, 'DELETE', '/houses/one/api/variants/plan-x')).toBe(204);
  });
  it('nobody saves over or deletes what they have not seen', async () => {
    await signUp(ana, 'eva', { houses: { one: 'save' } });
    const eva = await enter('eva');
    const from = (known) => (who, method, v) => fetch(`${url}/houses/one/api/variants/a`, { method, headers: { cookie: who, 'content-type': 'application/json', 'if-match': `"${known}"` }, ...(v && { body: JSON.stringify({ id: 'a', ...v }) }) });
    // One saved before this, or changed by hand, has a version too
    await mkdir(join(data, 'variants', 'one'), { recursive: true });
    await writeFile(join(data, 'variants', 'one', 'a.json'), '{ "id": "a", "name": "A" }');
    const [{ version, saved }] = await listAll(ana, 'one');
    expect([typeof version, saved]).toEqual(['string', undefined]);
    // Locking and unlocking is not another version
    for (const locked of [true, false]) await request(ana, 'PUT', '/houses/one/api/variants/a/lock', { locked });
    const r = await from(version)(ana, 'PUT', { name: 'Of Ana', saved: { by: 'Nobody' }, version: 'x' });
    expect(r.status).toBe(200);
    const stamp = await r.json();
    expect(stamp.saved.by).toBe('Ana');
    expect(Date.now() - Date.parse(stamp.saved.at)).toBeLessThan(10_000);
    for (const known of [version, 'none']) expect((await from(known)(eva, 'PUT', { name: 'Of Eva' })).status).toBe(412);
    expect((await from(version)(eva, 'DELETE')).status).toBe(412);
    expect(await listAll(eva, 'one')).toEqual([{ id: 'a', name: 'Of Ana', ...stamp }]);
    // The answer was lost and it is sent again
    expect((await from(version)(ana, 'PUT', { name: 'Of Ana' })).status).toBe(200);
    expect((await from(stamp.version)(eva, 'PUT', { name: 'Of Eva' })).status).toBe(200);
    const [{ version: last }] = await listAll(ana, 'one');
    expect((await from(last)(eva, 'DELETE')).status).toBe(204);
    expect((await from(last)(ana, 'PUT', { name: 'Of Ana' })).status).toBe(412);
    expect((await from('none')(ana, 'PUT', { name: 'Of Ana' })).status).toBe(200);
  });
  it('says whether something has changed, without sending it all again', async () => {
    const ask = (tag) => fetch(`${url}/houses/one/api/variants`, { headers: { cookie: ana, ...(tag && { 'if-none-match': tag }) } });
    await save(ana, 'one', 'a');
    const tag = (await ask()).headers.get('etag');
    expect([(await ask(tag)).status, (await ask(`W/${tag}`)).status]).toEqual([304, 304]);
    await save(ana, 'one', 'b');
    expect((await ask(tag)).status).toBe(200);
  });
  it('today’s can be saved over and the empty one cannot', async () => {
    expect([(await save(ana, 'one', 'current')).status, (await save(ana, 'one', 'empty')).status]).toEqual([200, 400]);
  });
  it('a broken variant does not hide the others', async () => {
    await save(ana, 'one', 'good');
    await writeFile(join(data, 'variants', 'one', 'wrong.json'), '{');
    expect(await list(ana, 'one')).toEqual([{ id: 'good' }]);
  });
});

describe('decorating, and plans that are drafts', () => {
  const window = (from) => ({ openings: { w: { from, to: 3, sill: 1, lintel: 2 } } });
  const plan = (id, more) => ({ kind: 'plan', id, name: `Name of ${id}`, plan: window(1), ...more });
  /** As the web writes them in a house with a garage */
  const whole = (from) => ({ space: 'whole', plan: undefined, floors: { home: window(from) } });
  const at = (id) => `/houses/one/api/variants/${id}`;
  const put = async (who, v) => (await save(who, 'one', v.id, v)).status;
  const erase = (who, id) => state(who, 'DELETE', at(id));
  const to = (who, id, what, x = {}) => state(who, 'PUT', `${at(id)}/${what}`, x);
  const ids = async (who) => (await listAll(who, 'one')).map((x) => x.id);
  const mains = async () => (await listAll(ana, 'one')).filter((x) => x.main).map((x) => x.id);
  let ana, vera, dora, olga;
  beforeEach(async () => {
    ana = await setUp();
    for (const [id, one] of [['vera', 'view'], ['dora', 'decorate'], ['olga', 'save']]) await signUp(ana, id, { houses: { one } });
    [vera, dora, olga] = [await enter('vera'), await enter('dora'), await enter('olga')];
    expect([await put(ana, plan('plan-x')), await put(ana, { id: 'x', name: 'Of x', of: 'plan-x' }), await put(ana, { id: 'today', name: 'Today', of: 'plan-current' })]).toEqual([200, 200, 200]);
  });
  it('whoever decorates saves layouts, and the server refuses everything about the plans', async () => {
    expect(await to(ana, 'plan-x', 'draft', { draft: false })).toBe(204);
    expect((await dataOf(await request(dora, 'GET', '/houses/one/'))).session.permission).toBe('decorate');
    expect([await put(dora, { id: 'y', name: 'Mine', of: 'plan-x' }), await put(dora, { id: 'y', name: 'Again', of: 'plan-x' }), await put(dora, { id: 'z', of: 'plan-current' })]).toEqual([200, 200, 200]);
    expect([await put(dora, plan('plan-x', { name: 'Other' })), await put(dora, plan('plan-new')), await put(dora, plan('plan-current')), await put(dora, { id: 'plan-x', name: 'No longer a plan', of: 'plan-current' })]).toEqual([403, 403, 403, 403]);
    // Nor with a layout that brings its own building work, or that does not say on which plan it goes
    expect([await put(dora, { id: 'q', name: 'Q', plan: window(1) }), await put(dora, { id: 'q', of: 'plan-x', plan: { points: { a: { removed: true } } } }), await put(dora, { id: 'q', of: 'plan-x', floors: { home: { plan: { rooms: { a: { name: 'B' } } } } } })]).toEqual([403, 403, 403]);
    // Nor its walls, nor doors that are new or closed up
    for (const works of [{ walls: { a: { removed: true } } }, { openings: { a: { removed: true } } }, { openings: { a: { wall: 'w', type: 'door', from: 1, to: 2 } } }]) expect(await put(dora, { id: 'q', of: 'plan-x', plan: works })).toBe(403);
    expect([await to(dora, 'plan-x', 'draft', { draft: true }), await to(dora, 'plan-x', 'main'), await to(olga, 'plan-x', 'main'), await to(olga, 'plan-x', 'draft', { draft: true }), await state(dora, 'GET', `${at('plan-x')}/links`)]).toEqual([403, 403, 403, 403, 403]);
    // The last layout of a plan takes the plan with it
    expect([await erase(dora, 'plan-x'), await erase(dora, 'y'), await erase(dora, 'x'), await erase(dora, 'today')]).toEqual([403, 204, 403, 204]);
    expect(await ids(dora)).toEqual(['plan-x', 'x', 'z']);
  });
  it('editors of before go on doing building work', async () => {
    expect([await put(olga, plan('plan-o')), await put(olga, { id: 'o', of: 'plan-o' }), await put(olga, plan('plan-x', { plan: window(2) })), await erase(olga, 'x'), await erase(olga, 'plan-x')]).toEqual([200, 200, 200, 204, 204]);
    expect(await ids(olga)).toEqual(['o', 'plan-o', 'today']);
  });
  it('a draft does not reach whoever cannot see it, nor its layouts, nor that there is one', async () => {
    expect((await listAll(olga, 'one')).find((x) => x.id === 'plan-x').draft).toBe(true);
    const tag = async (who) => (await request(who, 'GET', '/houses/one/api/variants')).headers.get('etag');
    const before = await tag(dora);
    await put(ana, { id: 'x2', name: 'Another', of: 'plan-x' });
    expect(await tag(dora)).toBe(before);
    for (const who of [vera, dora]) {
      expect(await ids(who)).toEqual(['today']);
      expect(await (await request(who, 'GET', '/houses/one/')).text()).not.toMatch(/plan-x/);
    }
    // The same as with a plan that does not exist
    expect([await put(dora, { id: 'n', of: 'plan-x' }), await put(dora, { id: 'n', of: 'plan-none' })]).toEqual([409, 409]);
    expect([await put(dora, { id: 'x', of: 'plan-current' }), await erase(dora, 'x'), await erase(dora, 'plan-x'), await erase(dora, 'none')]).toEqual([409, 204, 204, 204]);
    expect(await ids(ana)).toEqual(['plan-x', 'today', 'x', 'x2']);
    // If its file is damaged, its layouts do not come out either
    await writeFile(join(data, 'variants', 'one', 'plan-x.json'), '{');
    expect(await ids(dora)).toEqual(['today']);
  });
  it('an image that is only in a draft is not given', async () => {
    const image = async (x) => (await (await fetch(`${url}/houses/one/api/pictures`, { method: 'POST', headers: { cookie: ana, 'content-type': 'image/jpeg' }, body: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(x)]) })).json()).image;
    const [hidden, both] = [await image('a'), await image('b')];
    await put(ana, { id: 'x', of: 'plan-x', furniture: { a: { image: hidden }, b: { image: both } } });
    await put(ana, { id: 'today', of: 'plan-current', furniture: { b: { image: both } } });
    const get = (who, n) => state(who, 'GET', `/houses/one/api/pictures/${n}`);
    expect([await get(dora, hidden), await get(vera, hidden), await get(olga, hidden), await get(dora, both)]).toEqual([404, 404, 200, 200]);
  });
  it('there is always one main plan, which is shared and is not deleted', async () => {
    expect([await to(ana, 'plan-x', 'main'), await to(ana, 'plan-current', 'draft', { draft: true }), await to(ana, 'plan-none', 'draft', { draft: true }), await to(ana, 'today', 'main'), await to(ana, 'plan-x', 'draft', {})]).toEqual([409, 409, 404, 404, 400]);
    expect([await to(ana, 'plan-x', 'draft', { draft: false }), await to(ana, 'plan-x', 'main')]).toEqual([204, 204]);
    expect(await mains()).toEqual(['plan-x']);
    expect([await to(ana, 'plan-x', 'draft', { draft: true }), await erase(ana, 'plan-x'), await erase(ana, 'x')]).toEqual([409, 409, 409]);
    // Saving it changes neither, and nobody chooses them by saving
    expect(await put(olga, plan('plan-x', { name: 'New name', draft: true, main: false }))).toBe(200);
    expect(await put(olga, plan('plan-y', { draft: false, main: true, shared: true }))).toBe(200);
    expect(await mains()).toEqual(['plan-x']);
    expect((await listAll(vera, 'one')).find((x) => x.id === 'plan-x')).toMatchObject({ name: 'New name', main: true });
    expect(await ids(vera)).not.toContain('plan-y');
    await to(ana, 'plan-y', 'draft', { draft: false });
    expect([await to(ana, 'plan-y', 'main'), await mains()]).toEqual([204, ['plan-y']]);
    expect([await to(ana, 'plan-current', 'main'), await mains(), await to(ana, 'plan-x', 'draft', { draft: true })]).toEqual([204, [], 204]);
  });
  it('a locked plan keeps its building work and is not deleted, and its layouts go on changing', async () => {
    await to(ana, 'plan-x', 'draft', { draft: false });
    expect([await to(olga, 'plan-x', 'lock', { locked: true }), await to(dora, 'plan-x', 'lock', { locked: true }), await to(ana, 'plan-x', 'lock', { locked: true })]).toEqual([403, 403, 204]);
    expect([await put(ana, plan('plan-x', { plan: window(2) })), await put(olga, plan('plan-x', { name: 'Other' })), await erase(ana, 'plan-x')]).toEqual([423, 423, 423]);
    // Its last layout would take it along, and one with sockets of its own would change it
    expect([await erase(olga, 'x'), await put(olga, { id: 'y', of: 'plan-x', plan: { points: { a: { removed: true } } } })]).toEqual([423, 423]);
    expect([await put(dora, { id: 'x', name: 'Of x', of: 'plan-x' }), await put(dora, { id: 'y', of: 'plan-x' }), await erase(dora, 'x')]).toEqual([200, 200, 204]);
    // Who sees it is another matter, and does not unlock it
    expect([await to(ana, 'plan-x', 'main'), await to(ana, 'plan-current', 'main'), await to(ana, 'plan-x', 'draft', { draft: true })]).toEqual([204, 204, 204]);
    expect((await listAll(ana, 'one')).find((x) => x.id === 'plan-x')).toMatchObject({ locked: true, draft: true, plan: window(1) });
    expect([await to(ana, 'plan-x', 'lock', { locked: false }), await put(olga, plan('plan-x', { plan: window(2) }))]).toEqual([204, 200]);
  });
  it('a link stops showing a plan that becomes a draft, and says so before', async () => {
    await to(ana, 'plan-x', 'draft', { draft: false });
    const make = async (name, list) => (await request(ana, 'POST', '/api/admin/links', { house: 'one', name, days: 7, designs: list.map((id) => ({ space: 'home', id })) })).json();
    const { token, id } = await make('Client', ['x', 'today']);
    await make('Friend', ['today']);
    const guest = cookieOf(await request(null, 'POST', '/view/open', { token }));
    const seen = async () => (await dataOf(await request(guest, 'GET', `/view/${id}/`))).session.shared.map((x) => x.id);
    expect(await seen()).toEqual(['x', 'today']);
    expect(await (await request(ana, 'GET', `${at('plan-x')}/links`)).json()).toEqual(['Client']);
    await to(ana, 'plan-x', 'draft', { draft: true });
    expect(await seen()).toEqual(['today']);
    expect((await (await request(ana, 'GET', '/api/admin/designs/one')).json()).map((x) => x.id)).not.toContain('x');
  });
  it('what was saved before there were plans stays shared, and whoever decorates can go on with it', async () => {
    await mkdir(join(data, 'variants', 'one'), { recursive: true });
    const old = (id, v) => writeFile(join(data, 'variants', 'one', `${id}.json`), JSON.stringify({ id, name: id, ...v }));
    await old('old', { plan: window(1) });
    await old('looks', { palette: 'x' });
    expect(await ids(dora)).toEqual(['looks', 'old', 'today']);
    // Deleting it would take its building work away
    expect([await erase(dora, 'old'), await erase(dora, 'looks')]).toEqual([403, 204]);
    // Its plan is written down when it is saved, as it is and not otherwise
    expect([await put(dora, plan('plan-old', whole(2))), await put(dora, plan('plan-old', whole(1))), await put(dora, { id: 'old', name: 'old', of: 'plan-old' }), await put(dora, plan('plan-old', whole(1)))]).toEqual([403, 200, 200, 403]);
    expect(await ids(vera)).toEqual(['old', 'plan-old', 'today']);
  });
  it('the work of today’s plan that goes to another one stays shared', async () => {
    await put(ana, plan('plan-current-whole', whole(1)));
    expect([await put(olga, plan('plan-copy', { ...whole(1), shared: true })), await put(olga, plan('plan-other', { ...whole(2), shared: true })), await put(olga, plan('plan-same', whole(1)))]).toEqual([200, 200, 200]);
    const all = await listAll(ana, 'one');
    expect(all.filter((x) => x.kind === 'plan' && !x.draft).map((x) => x.id)).toEqual(['plan-copy', 'plan-current-whole']);
    expect(all.some((x) => 'shared' in x)).toBe(false);
  });
});

describe('deleting a house', () => {
  let ana;
  beforeEach(async () => {
    ana = await setUp();
    for (const house of ['mine', 'cabin']) await cp(folderOf('sample'), join(data, 'houses', house), { recursive: true });
  });
  const admin = async () => dataOf(await request(ana, 'GET', '/admin'));
  const ids = async (who = ana) => (await dataOf(await request(who, 'GET', '/account'))).houses.map((c) => c.id).sort();
  const remove = async (id, who = ana) => request(who, 'DELETE', `/api/admin/houses/${id}`);
  const isThere = (...path) => stat(join(data, ...path)).then(() => true, () => false);
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const sendImage = (who, house) => fetch(`${url}/houses/${house}/api/pictures`, { method: 'POST', headers: { cookie: who, 'content-type': 'image/jpeg' }, body: image });
  const openLink = (token) => request(null, 'POST', '/view/open', { token });
  /** With everything a house can have */
  const fill = async () => {
    await request(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { mine: 'view', cabin: 'view' } });
    await signUp(ana, 'eva', { houses: { mine: 'admin' } });
    await signUp(ana, 'leo', { houses: {}, groups: ['family'] });
    await invite(ana, { name: 'Zoe', houses: { mine: 'save' } });
    const { version } = (await admin()).houses.find((c) => c.id === 'mine');
    await request(ana, 'PUT', '/api/admin/houses/mine', { name: 'Beach house', version });
    await save(ana, 'mine', 'a', { id: 'a', name: 'A' });
    await sendImage(ana, 'mine');
    return (await (await request(ana, 'POST', '/api/admin/links', { house: 'mine', name: 'Max', days: 30, designs: [{ space: 'whole', id: 'current' }] })).json()).token;
  };

  it('takes all it has with it, and restoring it leaves everything as it was', async () => {
    const token = await fill();
    expect(await (await request(ana, 'GET', '/api/admin/houses/mine')).json()).toEqual({ plans: 0, designs: 1, images: 1 });
    const before = await admin();
    const saved = await listAll(ana, 'mine');
    expect((await openLink(token)).status).toBe(200);
    const r = await remove('mine');
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.houses.map((c) => c.id)).toEqual(['cabin']);
    expect(d.deleted).toMatchObject([{ id: d.key, house: 'mine', name: 'Beach house', by: 'Ana' }]);
    expect(Math.round((d.deleted[0].end - Date.now()) / 86_400_000)).toBe(30);
    expect([d.links, d.users.find((u) => u.id === 'eva').houses, d.groups[0].houses, d.invitations[0].houses]).toEqual([[], {}, { cabin: 'view' }, {}]);
    expect(JSON.stringify(d)).not.toContain(token);

    // For nobody, neither with a link
    const [eva, leo] = [await enter('eva'), await enter('leo')];
    expect([await ids(), await ids(eva), await ids(leo)]).toEqual([['cabin'], [], ['cabin']]);
    expect([await state(ana, 'GET', '/houses/mine/'), (await openLink(token)).status]).toEqual([404, 410]);
    for (const x of [['houses', 'mine'], ['variants', 'mine']]) expect(await isThere(...x)).toBe(false);
    expect((await stat(join(data, 'deleted', d.key, 'home.json'))).mode & 0o777).toBe(0o600);

    // Also after a restart
    await stop();
    await launchServer();
    expect((await request(ana, 'POST', `/api/admin/deleted/${d.key}`, {})).status).toBe(200);
    const { news: _, ...after } = await admin();
    const { news: _n, ...was } = before;
    expect(after).toEqual(was);
    expect(await listAll(ana, 'mine')).toEqual(saved);
    expect((await openLink(token)).status).toBe(200);
    expect((await readdir(join(data, 'variants', 'mine', 'pictures'))).length).toBe(1);
    expect(await readdir(join(data, 'deleted'))).toEqual([]);
  });
  it('whoever had it open does not make it again by saving', async () => {
    await save(ana, 'mine', 'a');
    // Some arrive while it is being deleted
    await Promise.all([remove('mine'), ...['b', 'c'].map((id) => save(ana, 'mine', id)), sendImage(ana, 'mine')]);
    expect([(await save(ana, 'mine', 'd')).status, (await sendImage(ana, 'mine')).status, await state(ana, 'GET', '/houses/mine/api/variants')]).toEqual([404, 404, 404]);
    expect([await isThere('variants', 'mine'), await isThere('houses', 'mine')]).toEqual([false, false]);
  });
  it('a new one with the same address gets nothing of it, nor does a page from before give it', async () => {
    const token = await fill();
    const { key } = await (await remove('mine')).json();
    const give = { type: 'users', id: 'leo', house: 'mine', permission: 'view' };
    expect(await state(ana, 'POST', '/api/admin/changes', { changes: [give] })).toBe(409);
    expect(await state(ana, 'POST', '/api/admin/links', { house: 'mine', name: 'x', days: 30, designs: [{ space: 'whole', id: 'current' }] })).toBe(409);
    expect(await state(ana, 'POST', '/api/admin/invitations', { name: 'x', houses: { mine: 'view' } })).toBe(409);
    await request(ana, 'PUT', '/api/admin/users/eva', { name: 'Eva', houses: { mine: 'admin' } });
    await request(ana, 'PUT', '/api/admin/groups/family', { name: 'Family', houses: { mine: 'view', cabin: 'view' } });
    await cp(folderOf('sample'), join(data, 'houses', 'mine'), { recursive: true });
    expect([await ids(await enter('eva')), await ids(await enter('leo')), await listAll(ana, 'mine'), (await openLink(token)).status]).toEqual([[], ['cabin'], [], 410]);
    expect((await admin()).houses.find((c) => c.id === 'mine').name).toBe('Sample house');
    // And the one deleted does not replace it
    expect(await state(ana, 'POST', `/api/admin/deleted/${key}`, {})).toBe(409);
    expect((await admin()).deleted.length).toBe(1);
  });
  it('only administrators delete, see and restore', async () => {
    await fill();
    const eva = await enter('eva');
    expect([(await remove('mine', eva)).status, await state(eva, 'GET', '/api/admin/houses/mine'), (await remove('none')).status, (await remove('..%2Fcabin')).status]).toEqual([403, 403, 404, 404]);
    const { key } = await (await remove('cabin')).json();
    expect(await dataOf(await request(eva, 'GET', '/admin'))).not.toHaveProperty('deleted');
    expect([await state(eva, 'POST', `/api/admin/deleted/${key}`, {}), await state(eva, 'DELETE', `/api/admin/deleted/${key}`), await state(ana, 'DELETE', '/api/admin/deleted/none')]).toEqual([403, 403, 404]);
  });
  it('the samples are deleted too, without touching the program, and are not shown again', async () => {
    for (const id of ['mine', 'cabin']) await remove(id);
    expect(await ids()).toEqual(['one', 'other']);
    await save(ana, 'one', 'a', { id: 'a', name: 'A' });
    const { key } = await (await remove('one')).json();
    expect([await ids(), (await save(ana, 'one', 'b')).status, await isThere('variants', 'one')]).toEqual([['other'], 404, false]);
    expect((await stat(join(dir, 'houses', 'one', 'house.json'))).isFile()).toBe(true);
    expect(await state(ana, 'POST', `/api/admin/deleted/${key}`, {})).toBe(200);
    expect([await ids(), await list(ana, 'one')]).toEqual([['one', 'other'], [{ id: 'a', name: 'A' }]]);
    // For good, also after a restart, and with none left
    const again = await (await remove('one')).json();
    await request(ana, 'DELETE', `/api/admin/deleted/${again.key}`);
    await remove('other');
    await stop();
    await launchServer();
    expect([await ids(), await state(ana, 'GET', '/admin'), await state(ana, 'GET', '/')]).toEqual([[], 200, 200]);
    // One's own are still shown, even with the same name
    await cp(folderOf('sample'), join(data, 'houses', 'one'), { recursive: true });
    expect(await ids()).toEqual(['one']);
  });
  it('one that is a link stays deleted even if the link is put again, and its files are not touched', async () => {
    await symlink(join(dir, 'houses', 'one'), join(data, 'houses', 'linked'));
    await save(ana, 'linked', 'a', { id: 'a', name: 'A' });
    const { key } = await (await remove('linked')).json();
    await rm(join(data, 'houses', 'linked'), { force: true });
    await symlink(join(dir, 'houses', 'one'), join(data, 'houses', 'linked'));
    expect([await ids(), await state(ana, 'GET', '/houses/linked/')]).toEqual([['cabin', 'mine'], 404]);
    expect(await state(ana, 'POST', `/api/admin/deleted/${key}`, {})).toBe(200);
    expect([await ids(), await list(ana, 'linked')]).toEqual([['cabin', 'linked', 'mine'], [{ id: 'a', name: 'A' }]]);
    const again = await (await remove('linked')).json();
    await request(ana, 'DELETE', `/api/admin/deleted/${again.key}`);
    expect([await ids(), (await stat(join(dir, 'houses', 'one', 'house.json'))).isFile()]).toEqual([['cabin', 'mine'], true]);
    // Another home with that name, in a folder of its own
    await rm(join(data, 'houses', 'linked'));
    await cp(folderOf('sample'), join(data, 'houses', 'linked'), { recursive: true });
    expect(await ids()).toEqual(['cabin', 'linked', 'mine']);
  });
  it('is deleted for good when asked, or after 30 days', async () => {
    const [a, b] = [(await (await remove('mine')).json()).key, (await (await remove('cabin')).json()).key];
    expect(await (await request(ana, 'DELETE', `/api/admin/deleted/${a}`)).json()).toMatchObject({ deleted: [{ id: b }] });
    const card = join(data, 'deleted', b, 'home.json');
    const at = async (days) => {
      await writeFile(card, JSON.stringify({ ...JSON.parse(await readFile(card, 'utf8')), at: new Date(Date.now() - days * 86_400_000).toISOString() }));
      await stop();
      await launchServer();
      return readdir(join(data, 'deleted'));
    };
    expect([await at(29), await at(31)]).toEqual([[b], []]);
  });
  it('if it cannot be taken away, nothing changes', async () => {
    const token = await fill();
    const before = await admin();
    // A file where the folder of the deleted ones should go
    await writeFile(join(data, 'deleted'), '');
    expect((await remove('mine')).status).toBe(409);
    await rm(join(data, 'deleted'));
    expect(await admin()).toEqual(before);
    expect([(await openLink(token)).status, (await list(ana, 'mine')).length]).toEqual([200, 1]);
    // Nor if it fails at the very end
    const given = { users: { eva: 'admin' } };
    const back = [];
    const broken = openDeleted(data, { access: { givenIn: async () => given, takeFrom: () => Promise.reject(Object.assign(new Error('full'), { code: 'ENOSPC' })), giveIn: async (...x) => back.push(x) }, names: { take: async () => 'name', put: async (...x) => back.push(x) } });
    await expect(broken.remove({ id: 'mine', name: 'Beach house' }, 'Ana')).rejects.toMatchObject({ code: 409 });
    expect(back).toEqual([['mine', given], ['mine', 'name']]);
    expect(await admin()).toEqual(before);
    expect([await list(ana, 'mine'), await readdir(join(data, 'deleted'))]).toEqual([[{ id: 'a', name: 'A' }], []]);
  });
});

describe('the house is read from its files', () => {
  let ana;
  beforeEach(async () => {
    ana = await setUp();
  });
  const open = async (house) => {
    const r = await request(ana, 'GET', `/houses/${house}/`);
    const html = await r.clone().text();
    return { state: r.status, html, data: await dataOf(r) };
  };
  /** Puts a house in the data folder, as whoever edits it would */
  const set = (house) => cp(folderOf('sample'), join(data, 'houses', house), { recursive: true });

  it('as soon as there is a house in the data folder, those are the ones, and the samples of the image are not shown', async () => {
    expect((await dataOf(await request(ana, 'GET', '/'))).houses.map((c) => c.id).sort()).toEqual(['one', 'other']);
    await set('mine');
    await set('cabin');
    expect((await dataOf(await request(ana, 'GET', '/'))).houses.map((c) => c.id).sort()).toEqual(['cabin', 'mine']);
    expect((await open('one')).state).toBe(404);
    const { data: d } = await open('mine');
    expect(Object.keys(d.spaces)).toEqual(['home', 'garage']);
    expect(d.spaces.home.proposals.map((p) => p.id)).toEqual(['kitchen-bar', 'kitchen-island', 'living-room-window', 'study-bedroom', 'study-guests']);
    expect(d.locales.es.name).toBe('Español');
  });
  it('a language in the data folder is added, or replaces the one of the image, without a restart', async () => {
    await mkdir(join(data, 'locales'), { recursive: true });
    await writeFile(join(data, 'locales', 'eu.json'), '{"name":"Euskara","texts":{"Living room":"Egongela"}}');
    const { data: d } = await open('one');
    expect(Object.keys(d.locales).sort()).toEqual(['es', 'eu']);
  });
  it('only the library files that are there are replaced', async () => {
    await mkdir(join(data, 'library'));
    await writeFile(join(data, 'library', 'palettes.json'), '[{"id":"mine","name":"</script><b>","colors":[]}]');
    const { data: d, html } = await open('one');
    expect(d.palettes.map((p) => p.name)).toEqual(['</script><b>']);
    expect(html).not.toContain('<b>');
    expect(d.catalog).toEqual(await readCatalog([LIBRARY], () => {}));
    // The photos of the pictures travel inside the web
    expect(d.catalog.pictures.find((p) => p.id === 'great-wave').image).toMatch(/^data:image\/jpeg;base64,/);
  });
  it('an administrator writes in a pack, and nobody else', async () => {
    await signUp(ana, 'eva', { houses: { one: 'admin' } });
    const pouf = { name: 'My pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4], color: '#112233' };
    const sheet = { name: 'Sheet', type: 'picture', size: [0.5, 0.03, 0.7], frame: '#1b1b1b', image: 'sheet.jpg', credit: 'Ana (CC0)' };
    const card = { name: 'Mine', author: 'Ana', license: 'CC0-1.0', order: ['sheet', 'gone'] };
    const pictures = { 'sheet.jpg': Buffer.from([0xff, 0xd8, 1]).toString('base64'), 'other.jpg': '' };
    const put = (cookie, id, x) => request(cookie, 'PUT', `/api/catalog/${id}`, x);
    expect((await put(null, 'mine', { card, pieces: { pouf } })).status).toBe(401);
    expect((await put(await enter('eva'), 'mine', { card, pieces: { pouf } })).status).toBe(403);
    expect((await put(ana, 'mine', { card, pieces: { sheet }, pictures })).status).toBe(204);
    // Once it is there, its card is not needed
    expect((await put(ana, 'mine', { pieces: { pouf } })).status).toBe(204);
    const { catalog } = await dataOf(await request(ana, 'GET', '/houses/one/'));
    expect(catalog.packs).toEqual([{ id: 'mine', name: 'Mine', author: 'Ana', license: 'CC0-1.0' }]);
    expect([...catalog.furniture, ...catalog.pictures].filter((p) => p.id.startsWith('mine/'))).toEqual([{ ...pouf, id: 'mine/pouf' }, { ...sheet, id: 'mine/sheet', image: 'data:image/jpeg;base64,/9gB' }]);
    // A piece with its card leaves the rest behind it, in the order they had
    expect((await put(ana, 'mine', { card: { ...card, order: ['pouf'] }, pieces: { pouf } })).status).toBe(204);
    expect(JSON.parse(await readFile(join(data, 'library', 'packs', 'mine', 'pack.json'), 'utf8')).order).toEqual(['pouf', 'sheet']);
    const files = async () => (await readdir(join(data, 'library'), { recursive: true })).sort();
    const before = await files();
    expect(before.filter((f) => /tmp|other/.test(f))).toEqual([]);
    for (const [id, x] of [
      ['dollhaus', { card, pieces: { pouf } }], ['..%2Fx', { card, pieces: { pouf } }], ['mine', { pieces: {} }], ['mine', { pieces: { '../../x': pouf } }], ['mine', { pieces: { pouf, bad: { ...pouf, size: [9, 9, 9] } } }],
      ['new', { pieces: { pouf } }], ['new', { card: { name: 'x' }, pieces: { pouf } }], ['mine', { pieces: { sheet } }], ['mine', { pieces: { sheet }, pictures: { 'sheet.jpg': 'AAAA' } }], ['mine', { pieces: { x: { ...sheet, image: '../x.jpg' } }, pictures }],
    ]) expect((await put(ana, id, x)).status, JSON.stringify([id, x])).toBe(400);
    expect(await files()).toEqual(before);
    expect((await request(ana, 'GET', '/api/catalog/mine')).status).toBe(405);
  });
  it('the catalogues are managed from the administration', async () => {
    await signUp(ana, 'eva', { houses: { one: 'admin' } });
    const eva = await enter('eva');
    const card = { name: 'Mine', author: 'Ana', license: 'CC0-1.0' };
    const pouf = { name: 'My pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4], color: '#112233' };
    const sheet = { name: 'Sheet', type: 'picture', size: [0.5, 0.03, 0.7], frame: '#1b1b1b', image: 'sheet.jpg', credit: 'Ana (CC0)' };
    const packed = (root, x = card) => zip([[`${root}pack.json`, Buffer.from(JSON.stringify(x))], [`${root}pieces/pouf.json`, Buffer.from(JSON.stringify(pouf))], [`${root}pieces/sheet.json`, Buffer.from(JSON.stringify(sheet))], [`${root}pictures/sheet.jpg`, Buffer.from([0xff, 0xd8, 1])]]);
    const post = (who, path, x) => request(who, 'POST', `/api/admin/catalogs${path}`, x);
    const file = { name: 'mine.zip', file: packed('mine/').toString('base64') };
    const mine = async () => (await dataOf(await request(ana, 'GET', '/admin'))).catalogs.find((p) => p.id === 'mine');

    // Whoever administers only a house neither sees them nor touches them
    expect(await dataOf(await request(eva, 'GET', '/admin'))).not.toHaveProperty('catalogs');
    for (const [method, path] of [['POST', ''], ['POST', '/x'], ['PUT', '/mine'], ['DELETE', '/mine'], ['POST', '/mine/remove'], ['POST', '/dollhaus/export']]) expect(await state(eva, method, `/api/admin/catalogs${path}`, method === 'DELETE' ? undefined : {}), path).toBe(403);

    // Looking writes nothing, and what one brings is not for another
    const { brought } = await (await post(ana, '', file)).json();
    expect(brought).toMatchObject({ mistakes: [], packs: [{ id: 'mine', ...card, pieces: 2 }] });
    expect(await mine()).toBeUndefined();
    expect((await post(ana, '/other', { packs: ['mine'] })).status).toBe(410);
    expect((await post(ana, `/${brought.token}`, { packs: [] })).status).toBe(400);
    expect((await post(ana, `/${brought.token}`, { packs: ['mine'] })).status).toBe(200);
    expect((await post(ana, `/${brought.token}`, { packs: ['mine'] })).status).toBe(410);
    await save(ana, 'one', 'a', { id: 'a', name: 'With mine', added: [{ id: 'n-1', from: 'mine/pouf' }, { id: 'n-2', from: 'pouf' }] });
    expect(await mine()).toMatchObject({ own: true, mistakes: [], pieces: [{ id: 'mine/pouf', name: 'My pouf' }, { id: 'mine/sheet' }], uses: [{ design: 'With mine', pieces: { 'mine/pouf': 1 } }] });
    expect((await (await post(ana, '', file)).json()).brought.packs[0].before).toEqual({ author: 'Ana', again: 2, had: 2 });

    // What is exported is what is imported
    const out = await post(ana, '/mine/export', { pieces: ['mine/sheet'] });
    expect(out.headers.get('content-disposition')).toContain('mine-sheet.zip');
    const files = await unzip(Buffer.from(await out.arrayBuffer()));
    expect([...files.keys()]).toEqual(['mine/pack.json', 'mine/pieces/sheet.json', 'mine/pictures/sheet.jpg']);
    expect(JSON.parse(files.get('mine/pieces/sheet.json'))).toEqual(sheet);
    // The one of the program goes out, and is not touched
    expect([...(await unzip(Buffer.from(await (await post(ana, '/dollhaus/export', { pieces: ['pouf'] })).arrayBuffer()))).keys()]).toEqual(['dollhaus-copy/pack.json', 'dollhaus-copy/pieces/pouf.json']);
    for (const id of ['dollhaus', '..%2Faccess', 'none']) expect([await state(ana, 'DELETE', `/api/admin/catalogs/${id}`), await state(ana, 'PUT', `/api/admin/catalogs/${id}`, card)], id).toEqual([400, 400]);

    expect(await state(ana, 'PUT', '/api/admin/catalogs/mine', { ...card, name: '' })).toBe(400);
    expect(await state(ana, 'PUT', '/api/admin/catalogs/mine', { ...card, name: 'Ours', version: '2' })).toBe(200);
    // Saying no pieces removes none
    expect((await post(ana, '/mine/remove', {})).status).toBe(200);
    expect(await mine()).toMatchObject({ name: 'Ours', version: '2', pieces: [{}, {}] });
    expect((await post(ana, '/mine/remove', { pieces: ['mine/sheet', 'mine/../pack'] })).status).toBe(200);
    expect((await mine()).pieces.map((p) => p.id)).toEqual(['mine/pouf']);
    expect(await readdir(join(data, 'library', 'packs', 'mine', 'pictures'))).toEqual([]);
    expect(await state(ana, 'DELETE', '/api/admin/catalogs/mine')).toBe(200);
    expect(await mine()).toBeUndefined();
    // The design keeps what it had
    expect((await list(ana, 'one'))[0].added).toHaveLength(2);

    // From a link, it remembers which one
    link = { 'https://github.com/eva/shop/archive/HEAD.zip': packed('shop-HEAD/packs/mine/') };
    const from = (await (await post(ana, '', { url: 'https://github.com/eva/shop' })).json()).brought;
    expect((await post(ana, `/${from.token}`, { packs: ['mine'] })).status).toBe(200);
    expect((await mine()).source).toBe('https://github.com/eva/shop');
    for (const x of [{}, { url: 'http://github.com/eva/shop' }, { url: 'https://localhost/a.zip' }, { name: 'a.zip', file: 'AAAA' }]) expect((await post(ana, '', x)).status, JSON.stringify(x)).toBe(400);
  });
  it('pieces and packs are turned off without being removed, and say what they are', async () => {
    const put = (path, x) => request(ana, 'PUT', `/api/admin/catalogs${path}`, x);
    const catalog = async (id) => (await dataOf(await request(ana, 'GET', '/admin'))).catalogs.find((p) => p.id === id);
    const offered = async () => (await dataOf(await request(ana, 'GET', '/houses/one/'))).catalog;
    const pouf = { name: 'My pouf', category: 'Seating', type: 'pouf', size: [0.5, 0.5, 0.4] };
    expect((await request(ana, 'PUT', '/api/catalog/mine', { card: { name: 'Mine', author: 'Ana', license: 'CC0-1.0' }, pieces: { pouf, seat: pouf } })).status).toBe(204);
    expect((await offered()).off).toBeUndefined();

    expect((await put('', { off: true, pieces: ['mine/pouf', 'pouf', 'none'] })).status).toBe(200);
    const { off, furniture } = await offered();
    // The page still brings them: the designs that have them need them
    expect([off, furniture.filter((p) => off.includes(p.id)).length]).toEqual([['pouf', 'mine/pouf'], 2]);
    await put('', { off: true, packs: ['dollhaus', 'mine'] });
    expect((await offered()).off).toHaveLength(furniture.length + (await offered()).pictures.length);
    // One of a pack that is off comes back alone, and the whole pack brings back everything
    await put('', { off: false, pieces: ['mine/pouf'] });
    expect([(await catalog('mine')).off, (await catalog('mine')).pieces.map((p) => p.off)]).toEqual([false, [false, true]]);
    await put('', { off: false, packs: ['dollhaus', 'mine'] });
    expect((await offered()).off).toBeUndefined();
    expect((await put('', { pieces: ['pouf'] })).status).toBe(400);

    // What a piece says: in its file, or apart if it comes with the program
    expect((await put('/mine/piece', { piece: 'mine/pouf', description: ' Of the corner ', maker: 'Eva' })).status).toBe(200);
    expect(JSON.parse(await readFile(join(data, 'library', 'packs', 'mine', 'pieces', 'pouf.json'), 'utf8'))).toEqual({ ...pouf, description: 'Of the corner', maker: 'Eva' });
    // The price, with its currency, or none of the two
    expect((await put('/mine/piece', { piece: 'mine/pouf', price: 49.9 })).status).toBe(400);
    expect((await put('/mine/piece', { piece: 'mine/pouf', price: -1, currency: 'EUR' })).status).toBe(400);
    await put('/mine/piece', { piece: 'mine/pouf', price: 49.9, currency: 'EUR' });
    expect((await catalog('mine')).pieces[0]).toMatchObject({ price: 49.9, currency: 'EUR', maker: 'Eva' });
    await put('/mine/piece', { piece: 'mine/pouf', price: null });
    expect((await catalog('mine')).pieces[0]).not.toHaveProperty('currency');
    await put('/dollhaus/piece', { piece: 'pouf', price: 0, currency: 'SEK' });
    expect((await catalog('dollhaus')).pieces.find((p) => p.id === 'pouf')).toMatchObject({ price: 0, currency: 'SEK' });
    await put('/dollhaus/piece', { piece: 'pouf', price: null });
    expect((await catalog('dollhaus')).pieces.find((p) => p.id === 'pouf')).not.toHaveProperty('price');
    await put('/mine/piece', { piece: 'mine/pouf', maker: '' });
    expect((await catalog('mine')).pieces[0]).not.toHaveProperty('maker');
    expect((await put('/dollhaus/piece', { piece: 'pouf', name: 'Our pouf', web: 'https://example.com/pouf', type: 'car' })).status).toBe(200);
    expect((await offered()).furniture.find((p) => p.id === 'pouf')).toMatchObject({ name: 'Our pouf', web: 'https://example.com/pouf', type: 'pouf' });
    expect(await readdir(join(data, 'library', 'packs'))).toEqual(['mine']);
    for (const [id, x] of [['mine', { piece: 'mine/none', name: 'x' }], ['mine', { piece: 'pouf', name: 'x' }], ['mine', { piece: 'mine/pouf', name: ' ' }], ['dollhaus', { piece: 'pouf', web: 'javascript:alert(1)' }], ['dollhaus', { piece: 'pouf', description: 'x'.repeat(601) }]]) expect((await put(`/${id}/piece`, x)).status, JSON.stringify(x).slice(0, 80)).toBe(400);

    // Gone and brought back, it is on
    await put('', { off: true, packs: ['mine'] });
    await request(ana, 'DELETE', '/api/admin/catalogs/mine');
    expect(JSON.parse(await readFile(join(data, 'library', 'shelf.json'), 'utf8')).off).toEqual({ packs: [], pieces: [] });

    const image = await request(ana, 'GET', (await catalog('dollhaus')).pieces.find((p) => p.image).image);
    expect([image.status, image.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
    // The page that draws them has no house in it, and is only for administrators
    const studio = await dataOf(await request(ana, 'GET', '/admin/studio'));
    expect([studio.studio, studio.spaces.home.data.rooms, studio.session]).toEqual([true, [], undefined]);
    // The web reads it like any house: without all its lists it stops before drawing anything
    const { allAsPieces } = await import('../src/as-pieces');
    expect(() => allAsPieces(studio.spaces, [])).not.toThrow();
    // It is what searches the catalogue there, so it needs the words of each language
    expect(studio.locales.es.search.words.wc).toBeTruthy();
    await signUp(ana, 'eva', { houses: { one: 'admin' } });
    const eva = await enter('eva');
    expect((await dataOf(await request(eva, 'GET', '/admin/studio'))).studio).toBeUndefined();
    for (const [method, path] of [['PUT', ''], ['PUT', '/mine/piece'], ['GET', '/dollhaus/great-wave.jpg']]) expect(await state(eva, method, `/api/admin/catalogs${path}`, method === 'GET' ? undefined : {}), path).toBe(403);
  });
  it('a pack in the data folder adds to the catalogue, and a broken piece of it closes no home', async () => {
    const pack = join(data, 'library', 'packs', 'mine');
    await mkdir(join(pack, 'pieces'), { recursive: true });
    await writeFile(join(pack, 'pack.json'), '{"name":"Mine","author":"Me","license":"CC0-1.0"}');
    await writeFile(join(pack, 'pieces', 'pouf.json'), '{"name":"My pouf","category":"Seating","type":"pouf","size":[0.5,0.5,0.4],"color":"#112233"}');
    await writeFile(join(pack, 'pieces', 'broken.json'), '{');
    const { state, data: d } = await open('one');
    expect(state).toBe(200);
    const own = await readCatalog([LIBRARY], () => {});
    expect(d.catalog.furniture.map((p) => p.id)).toEqual([...own.furniture.map((p) => p.id), 'mine/pouf']);
  });
  it.each([
    ['home.json', '{ "walls": [', 'JSON'],
    ['home.json', '{}', 'rooms'],
    ['styles/current.json', null, 'does not exist'],
    ['house.json', '{"spaces":[]}', 'home'],
    ['house.json', '{', 'JSON'],
  ])('says which file is wrong, and the other houses carry on: %s with %s', async (name, text, why) => {
    await set('one');
    await set('other');
    const file = join(data, 'houses', 'one', name);
    await (text === null ? rm(file) : writeFile(file, text));
    const { state: e, data: d } = await open('one');
    expect(e).toBe(500);
    expect(d.detail).toContain(name);
    expect(d.detail).toContain(why);
    expect((await open('other')).state).toBe(200);
  });
  it('a home that is only a plan opens, empty and in cement', async () => {
    await set('one');
    const file = join(data, 'houses', 'one', 'house.json');
    const card = JSON.parse(await readFile(file, 'utf8'));
    await writeFile(file, JSON.stringify({ ...card, spaces: card.spaces.slice(0, 1).map(({ style, layout, ...s }) => s) }));
    await rm(join(data, 'houses', 'one', 'layouts'), { recursive: true });
    await rm(join(data, 'houses', 'one', 'styles'), { recursive: true });
    const { home } = (await open('one')).data.spaces;
    expect([home.bare, home.layout.furniture, home.proposals]).toEqual([true, [], []]);
    expect(Object.keys(home.style.rooms).sort()).toEqual([...home.data.rooms, ...home.data.terraces].map((z) => z.id).sort());
  });
  it('house.json cannot point outside its folder', async () => {
    await set('one');
    const file = join(data, 'houses', 'one', 'house.json');
    await writeFile(file, (await readFile(file, 'utf8')).replace('"home.json"', '"../../home.json"'));
    expect((await open('one')).data.detail).toContain('inside the folder');
  });
});

describe('the logo and the app', () => {
  it('its files are given without a session, and each page points to them', async () => {
    const manifest = await (await fetch(`${url}/manifest.webmanifest`)).json();
    expect(manifest.icons.length).toBeGreaterThan(1);
    const page = await (await fetch(url)).text();
    for (const path of [...manifest.icons.map((i) => i.src), ...[...page.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)" href="([^"]+)"/g)].map((m) => m[1])]) {
      const r = await fetch(url + path);
      expect(r.status, path).toBe(200);
      expect(r.headers.get('content-type'), path).toMatch(/^image\/|manifest/);
    }
  });
  it('nothing else can be reached through the icons', async () => {
    expect((await fetch(`${url}/icons/..%2Fserver.mjs`)).status).toBe(404);
  });
});

describe('the version', () => {
  const update = async (who) => (await request(who, 'GET', '/api/update')).json();

  it('goes in the pages of whoever has entered, and nobody else is told', async () => {
    expect(await (await request(null, 'GET', '/')).text()).not.toContain('0.3.0');
    const ana = await setUp();
    expect((await dataOf(await request(ana, 'GET', '/account'))).about.version).toBe('0.3.0');
    expect((await dataOf(await request(ana, 'GET', '/houses/one/'))).session.about.notes).toMatch(/news\/0-3-0$/);
    expect(await state(null, 'GET', '/api/update')).toBe(401);
  });

  it('a newer one is only told to administrators', async () => {
    published = [{ version: 'v2026.12.0', latest: true }, { version: 'v0.3.0' }];
    asked = 0;
    const ana = await setUp();
    await signUp(ana, 'leo', { houses: { one: 'admin' } });
    expect(asked).toBe(0);
    expect((await update(ana)).update.version).toBe('2026.12.0');
    const leo = await update(await enter('leo'));
    expect(leo.update).toBeUndefined();
    expect(leo.docs).toMatch(/\/v0\.3\.0\/$/);
    expect(asked).toBe(1);
  });
});

describe('what is new', () => {
  const told = async (who, path = '/account') => {
    const d = await dataOf(await request(who, 'GET', path));
    return (d.session ?? d).news?.version;
  };
  const again = async (version) => {
    await stop();
    news = { version, changes: ['Something told after the update'] };
    await launchServer();
  };
  afterEach(() => { news = { version: '0.3.0', changes: ['Something told after the update'] }; });

  it('is told once to each person after an update, and not to whoever has just arrived', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', { houses: { one: 'view' } });
    const eva = await enter('eva');
    expect([await told(ana), await told(eva)]).toEqual([undefined, undefined]);
    await again('2027.1.0');
    expect([await told(ana), await told(eva, '/houses/one/')]).toEqual(['2027.1.0', '2027.1.0']);
    await signUp(ana, 'leo', { houses: { one: 'view' } });
    expect(await told(await enter('leo'))).toBeUndefined();
    // A page left open since before the update has not shown the last ones
    expect(await state(eva, 'PUT', '/api/news', { version: '0.3.0' })).toBe(204);
    expect(await told(eva)).toBe('2027.1.0');
    expect(await state(eva, 'PUT', '/api/news', { version: '2027.1.0' })).toBe(204);
    // On another device too, and the others have not seen them
    expect([await told(eva), await told(await enter('eva')), await told(ana)]).toEqual([undefined, undefined, '2027.1.0']);
    // Changing what they can do does not forget it, and nobody else is told
    expect(await state(ana, 'PUT', '/api/admin/users/eva', { name: 'Eva', houses: { one: 'save' } })).toBe(200);
    expect(await told(eva)).toBeUndefined();
    expect((await dataOf(await request(ana, 'GET', '/admin'))).users.some((u) => 'news' in u)).toBe(false);
  });

  it('is told to whoever was here before there were news, and not without a user', async () => {
    const ana = await setUp();
    const file = join(data, 'access', 'users.json');
    const all = JSON.parse(await readFile(file, 'utf8'));
    delete all.users.ana.news;
    await writeFile(file, JSON.stringify(all));
    expect(await told(ana)).toBe('0.3.0');
    expect(await (await request(null, 'GET', '/')).text()).not.toContain('Something told after the update');
    expect(await state(null, 'PUT', '/api/news', { version: '0.3.0' })).toBe(401);
  });
});

describe('the units', () => {
  const told = async (who, path = '/account') => {
    const d = await dataOf(await request(who, 'GET', path));
    return (d.session ?? d).me.units;
  };

  it('are those of each person, on any device and in any house', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', { houses: { one: 'view' } });
    const eva = await enter('eva');
    expect(await told(eva)).toBeUndefined();
    expect(await state(eva, 'PUT', '/api/units', { units: 'imperial' })).toBe(204);
    expect([await told(eva), await told(eva, '/houses/one/'), await told(await enter('eva')), await told(ana)]).toEqual(['imperial', 'imperial', 'imperial', undefined]);
    // Changing what they can do does not forget them, and the administration does not say them
    expect(await state(ana, 'PUT', '/api/admin/users/eva', { name: 'Eva', houses: { one: 'save' } })).toBe(200);
    expect(await told(eva)).toBe('imperial');
    expect((await dataOf(await request(ana, 'GET', '/admin'))).users.some((u) => 'units' in u)).toBe(false);
    // Anything else is metres
    expect(await state(eva, 'PUT', '/api/units', { units: 'cubits' })).toBe(204);
    expect(await told(eva)).toBe('metric');
    expect(await state(null, 'PUT', '/api/units', { units: 'imperial' })).toBe(401);
  });
});

describe('pictures of the layouts', () => {
  const jpeg = (x) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(x)]);
  const NAME = `${'a1'.repeat(13)}.jpg`;
  const at = (name, house = 'one') => `/houses/${house}/api/previews/${name}`;
  const send = (cookie, x, { name = NAME, type = 'image/jpeg' } = {}) => fetch(url + at(name), { method: 'PUT', headers: { cookie, 'content-type': type }, body: x });
  const get = (cookie, path = at(NAME)) => fetch(url + path, { headers: { cookie } });

  it('whoever can change designs leaves them, and whoever enters the house gets them', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', { houses: { one: 'view' } });
    await signUp(ana, 'leo', { houses: { other: 'save' } });
    const [eva, leo] = [await enter('eva'), await enter('leo')];
    expect((await get(ana)).status).toBe(204);
    expect((await send(eva, jpeg('no'))).status).toBe(403);
    expect((await send(ana, jpeg('a'))).status).toBe(204);
    const seen = await get(eva);
    expect([seen.status, seen.headers.get('content-type'), Buffer.from(await seen.arrayBuffer())]).toEqual([200, 'image/jpeg', jpeg('a')]);
    expect([(await get(leo)).status, (await send(leo, jpeg('b'))).status]).toEqual([404, 404]);
  });

  it('only takes small JPEG images with a name of their kind', async () => {
    const ana = await setUp();
    expect((await send(ana, Buffer.from('<svg/>'))).status).toBe(400);
    expect((await send(ana, jpeg('a'), { type: 'text/html' })).status).toBe(415);
    expect((await send(ana, jpeg('x'.repeat(300 * 1024)))).status).toBe(413);
    expect((await send(ana, jpeg('a'), { name: '..%2Fusers.json' })).status).toBe(404);
  });
});

describe('images of their own', () => {
  const jpeg = (x) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(x)]);
  const send = (cookie, x, { house = 'one', type = 'image/jpeg' } = {}) => fetch(`${url}/houses/${house}/api/pictures`, { method: 'POST', headers: { cookie, 'content-type': type }, body: x });
  const put = async (...a) => (await (await send(...a)).json()).image;
  const at = (image, house = 'one') => `/houses/${house}/api/pictures/${image}`;
  const withImage = (id, image) => ({ id, name: id, style: 'current', proposals: [], rooms: {}, furniture: { a: { image } } });
  const folder = () => join(data, 'variants', 'one', 'pictures');

  it('each one is a file, kept once, and only for whoever enters the house', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', { houses: { one: 'view' } });
    await signUp(ana, 'leo', { houses: { other: 'save' } });
    const [eva, leo] = [await enter('eva'), await enter('leo')];
    const image = await put(ana, jpeg('a'));
    expect(image).toMatch(/^[0-9a-f]{64}\.jpg$/);
    expect(await put(ana, jpeg('a'))).toBe(image);
    expect(await readdir(folder())).toEqual([image]);
    const r = await request(eva, 'GET', at(image));
    expect([r.status, r.headers.get('content-type'), Buffer.from(await r.arrayBuffer())]).toEqual([200, 'image/jpeg', jpeg('a')]);
    expect([await state(leo, 'GET', at(image)), await state(leo, 'GET', at(image, 'other')), await state(null, 'GET', at(image))]).toEqual([404, 404, 401]);
    expect([(await send(eva, jpeg('b'))).status, (await send(leo, jpeg('b'))).status]).toEqual([403, 404]);
    // The designs are read as before, without the folder of the images
    expect((await save(ana, 'one', 'a', withImage('a', image))).status).toBe(200);
    expect(await list(ana, 'one')).toEqual([withImage('a', image)]);
  });
  it('takes nothing else, nor anything too big', async () => {
    const ana = await setUp();
    expect((await send(ana, '<svg/>')).status).toBe(400);
    expect((await send(ana, jpeg('a'), { type: 'text/plain' })).status).toBe(415);
    expect((await send(ana, jpeg('a'.repeat(2 * 1024 * 1024)))).status).toBe(413);
    for (const wrong of ['a.jpg', '..%2Fa.json', `${'0'.repeat(64)}.png`]) expect(await state(ana, 'GET', at(wrong)), wrong).toBe(404);
    expect(await state(ana, 'DELETE', at(`${'0'.repeat(64)}.jpg`))).toBe(405);
  });
  it('a link only gives those of the designs it shows', async () => {
    const ana = await setUp();
    const [shown, hidden] = [await put(ana, jpeg('a')), await put(ana, jpeg('b'))];
    await save(ana, 'one', 'a', withImage('a', shown));
    await save(ana, 'one', 'b', withImage('b', hidden));
    const { token, links } = await (await request(ana, 'POST', '/api/admin/links', { house: 'one', name: 'Client', days: 7, designs: [{ space: 'home', id: 'a' }] })).json();
    const guest = cookieOf(await request(null, 'POST', '/view/open', { token }));
    const path = (image) => `/view/${links[0].id}/api/pictures/${image}`;
    expect([await state(guest, 'GET', path(shown)), await state(guest, 'GET', path(hidden)), await state(null, 'GET', path(shown)), await state(guest, 'GET', at(shown))]).toEqual([200, 404, 401, 401]);
    await request(ana, 'DELETE', `/api/admin/links/${links[0].id}`);
    expect(await state(guest, 'GET', path(shown))).toBe(410);
  });
  it('those on every floor of a design of the whole house are shown and kept, and a link of one floor does not give the others', async () => {
    const ana = await setUp();
    const [below, garage] = [await put(ana, jpeg('a')), await put(ana, jpeg('b'))];
    const part = (image) => ({ added: [{ id: 'n1', from: 'x', image }] });
    await save(ana, 'one', 'a', { id: 'a', name: 'A', space: 'whole', floors: { home: part(below), garage: part(garage) } });
    const seen = async (space) => {
      const { token, id } = await (await request(ana, 'POST', '/api/admin/links', { house: 'one', name: 'Client', days: 7, designs: [{ space, id: 'a' }] })).json();
      const guest = cookieOf(await request(null, 'POST', '/view/open', { token }));
      return Promise.all([below, garage].map((image) => state(guest, 'GET', `/view/${id}/api/pictures/${image}`)));
    };
    expect([await seen('whole'), await seen('home')]).toEqual([[200, 200], [200, 404]]);
    const before = new Date(Date.now() - 8 * 86_400_000);
    for (const n of [below, garage]) await utimes(join(folder(), n), before, before);
    await stop();
    await launchServer();
    expect((await readdir(folder())).sort()).toEqual([below, garage].sort());
  });
  it('they are deleted some days after nothing uses them, and never because a design is damaged', async () => {
    const ana = await setUp();
    const [used, unused, recent, damaged] = [await put(ana, jpeg('a')), await put(ana, jpeg('b')), await put(ana, jpeg('c')), await put(ana, jpeg('d'))];
    await save(ana, 'one', 'a', withImage('a', used));
    await writeFile(join(data, 'variants', 'one', 'b.json'), `{"image":"${damaged}"`);
    const before = new Date(Date.now() - 8 * 86_400_000);
    for (const n of [used, unused, damaged]) await utimes(join(folder(), n), before, before);
    await stop();
    await launchServer();
    expect((await readdir(folder())).sort()).toEqual([used, recent, damaged].sort());
    // Whoever has just stopped using one has time to undo
    expect(await state(ana, 'DELETE', '/houses/one/api/variants/a')).toBe(204);
    await stop();
    await launchServer();
    expect(await readdir(folder())).toContain(used);
  });
});

describe('a measure of the outside that was wrong', () => {
  const right = (cookie, x, house = 'one') => request(cookie, 'POST', `/houses/${house}/api/outside`, { space: 'home', wall: 'facade-east', out: 0.1, known: 0, ...x });
  const eastOf = async (cookie, house = 'one') => (await dataOf(await request(cookie, 'GET', `/houses/${house}/`))).spaces.home.data.walls.find((m) => m.id === 'facade-east').rect;
  const plan = { kind: 'plan', id: 'plan-x', name: 'X', plan: { walls: { 'wall-1': { rect: [8, 6, 10.9, 6.1] } } } };
  const mine = { id: 'mine', name: 'Mine', of: 'plan-x', style: 'current', proposals: [], rooms: {}, furniture: { desk: { center: [10.5, 1.5] } } };
  const stored = async (id) => JSON.parse(await readFile(join(data, 'variants', 'one', `${id}.json`), 'utf8'));

  it('is put right in the home and in all that is saved, without touching the files of the home', async () => {
    const ana = await setUp();
    for (const v of [plan, mine]) expect((await save(ana, 'one', v.id, v)).status).toBe(200);
    expect(await state(ana, 'PUT', '/houses/one/api/variants/mine/lock', { locked: true })).toBe(204);
    const before = await readFile(join(dir, 'houses', 'one', 'home.json'), 'utf8');
    expect((await right(ana, { adjust: ['mine', 'plan-x', 'other'] })).status).toBe(204);
    expect(await eastOf(ana)).toEqual([11, 0.3, 11.3, 8.5]);
    expect(await eastOf(ana, 'other')).toEqual([10.9, 0.3, 11.2, 8.5]);
    expect(await readFile(join(dir, 'houses', 'one', 'home.json'), 'utf8')).toBe(before);
    expect(await stored('plan-x')).toMatchObject({ outside: 1, plan: { walls: { 'wall-1': { rect: [8, 6, 11, 6.1] } } } });
    expect((await stored('plan-x')).adjust).toBeUndefined();
    expect(await stored('mine')).toMatchObject({ outside: 1, adjust: true, locked: true, furniture: { desk: { center: [10.6, 1.5] } } });
    // And again, on top of it
    expect((await right(ana, { known: 1, out: -0.1 })).status).toBe(204);
    expect(await eastOf(ana)).toEqual([10.9, 0.3, 11.2, 8.5]);
    expect(await stored('mine')).toMatchObject({ outside: 2, furniture: { desk: { center: [10.5, 1.5] } } });
  });
  it('is not saved over by whoever had the page open from before', async () => {
    const ana = await setUp();
    await save(ana, 'one', plan.id, plan);
    await right(ana);
    expect((await save(ana, 'one', plan.id, plan)).status).toBe(410);
    const r = await request(ana, 'GET', '/houses/one/api/variants');
    expect(r.headers.get('x-outside')).toBe('1');
    const put = await fetch(`${url}/houses/one/api/variants/new`, { method: 'PUT', headers: { cookie: ana, 'content-type': 'application/json', 'x-outside': '1' }, body: JSON.stringify({ id: 'new', name: 'New' }) });
    expect(put.status).toBe(200);
    expect((await stored('new')).outside).toBe(1);
    expect((await right(ana, { known: 0 })).status).toBe(412);
  });
  it('is only for whoever manages the home', async () => {
    const ana = await setUp();
    await signUp(ana, 'eva', { houses: { one: 'save' } });
    await signUp(ana, 'leo', { houses: { one: 'admin' } });
    expect((await right(await enter('eva'))).status).toBe(403);
    expect((await right(null)).status).toBe(401);
    expect((await right(ana, { wall: 'kitchen-hall' })).status).toBe(400);
    expect((await right(ana, { out: 3 })).status).toBe(400);
    expect((await right(await enter('leo'))).status).toBe(204);
  });
  it('is finished on starting if the server stopped halfway, and stays when the home is renamed, deleted and restored', async () => {
    const ana = await setUp();
    for (const v of [plan, mine]) await save(ana, 'one', v.id, v);
    await right(ana);
    // As it was before its turn came
    await writeFile(join(data, 'variants', 'one', 'mine.json'), JSON.stringify(mine));
    await stop();
    await launchServer();
    expect(await stored('mine')).toMatchObject({ outside: 1, furniture: { desk: { center: [10.6, 1.5] } } });
    const { version, name } = (await dataOf(await request(ana, 'GET', '/admin'))).houses.find((c) => c.id === 'one');
    expect(await state(ana, 'PUT', '/api/admin/houses/one', { name: `${name} 2`, version })).toBe(200);
    expect(await eastOf(ana)).toEqual([11, 0.3, 11.3, 8.5]);
    const { key } = await (await request(ana, 'DELETE', '/api/admin/houses/one')).json();
    expect(await state(ana, 'POST', `/api/admin/deleted/${key}`, {})).toBe(200);
    expect(await eastOf(ana)).toEqual([11, 0.3, 11.3, 8.5]);
    expect(await stored('mine')).toMatchObject({ outside: 1, furniture: { desk: { center: [10.6, 1.5] } } });
  });
});

describe('drawing a home in the web', () => {
  let ana;
  beforeEach(async () => {
    ana = await setUp();
  });
  const create = (cookie, name) => request(cookie, 'POST', '/api/admin/houses', { name, texts: { floor: 'Planta', current: 'La casa', whole: 'Toda' } });
  /** A square room with its four walls, as the web sends it */
  const drawing = {
    walls: [
      { id: 'wall-1', type: 'facade', rect: [0, 0, 4, 0.3] }, { id: 'wall-2', type: 'facade', rect: [3.7, 0.3, 4, 4] },
      { id: 'wall-3', type: 'facade', rect: [0, 3.7, 3.7, 4] }, { id: 'wall-4', type: 'facade', rect: [0, 0.3, 0.3, 3.7] },
    ],
    rooms: [{ id: 'room-1', name: 'Salón', ceiling: 2.6, polygon: [[0.3, 0.3], [3.7, 0.3], [3.7, 3.7], [0.3, 3.7]], surface: 11.56, view: { pos: [2, 2], lookAt: [3, 2] } }],
    slab: [[0, 0, 4, 4]], roof: [[0, 0, 4, 4]], framing: { center: [2, 2], outline: [[0, 0], [4, 0], [4, 4], [0, 4]] }, map: [-0.5, -0.5, 4.5, 4.5], entrance: 'room-1', clearHeight: 2.6,
  };
  const draw = (cookie, house, x) => request(cookie, 'POST', `/houses/${house}/api/drawing`, { space: 'home', plan: drawing, known: 0, ...x });
  const opened = async (cookie, house) => dataOf(await request(cookie, 'GET', `/houses/${house}/`));

  it('a new one is empty, and only whoever administers everything makes it', async () => {
    await signUp(ana, 'eva', { houses: { one: 'admin' } });
    expect((await create(await enter('eva'), 'Nueva')).status).toBe(403);
    expect((await create(ana, '  ')).status).toBe(400);
    const r = await create(ana, 'Casa de Ñoño');
    expect([r.status, (await r.json()).made]).toEqual([200, 'casa-de-nono']);
    expect((await (await create(ana, 'Casa de ñoño')).json()).made).toBe('casa-de-nono-2');
    const { spaces, session } = await opened(ana, 'casa-de-nono');
    expect([session.house, spaces.home.name, spaces.home.data.walls, spaces.home.data.rooms]).toEqual(['Casa de Ñoño', 'Planta', [], []]);
    // The one with its name is not taken over, deleted as it may be
    expect(await state(ana, 'DELETE', '/api/admin/houses/casa-de-nono-2')).toBe(200);
    expect((await (await create(ana, 'Casa de ñoño')).json()).made).toBe('casa-de-nono-3');
  });
  it('what is drawn takes the place of what its files say, which stay as they were', async () => {
    const { made } = await (await create(ana, 'Nueva')).json();
    const file = join(data, 'houses', made, 'home.json');
    const before = await readFile(file, 'utf8');
    expect((await draw(ana, made)).status).toBe(204);
    const { spaces, session } = await opened(ana, made);
    expect([spaces.home.data.walls.length, spaces.home.data.rooms[0].name, spaces.home.data.clearHeight]).toEqual([4, 'Salón', 2.6]);
    expect(spaces.home.style.rooms['room-1']).toMatchObject({ floor: '~cement-floor' });
    expect(session.outside).toEqual([{ floor: 'draw' }]);
    expect(await readFile(file, 'utf8')).toBe(before);
    const { houses } = await dataOf(await request(ana, 'GET', '/account'));
    expect(houses.find((c) => c.id === made).plan).toMatchObject({ rooms: 1 });
    // Saved once more, on top of what there is
    expect((await draw(ana, made)).status).toBe(412);
    expect((await draw(ana, made, { known: 1 })).status).toBe(204);
  });
  it('only whoever manages the home draws it, and only what can be a home', async () => {
    await signUp(ana, 'eva', { houses: { one: 'save' } });
    expect((await draw(await enter('eva'), 'one')).status).toBe(403);
    expect((await draw(ana, 'one', { plan: { ...drawing, rooms: [] } })).status).toBe(400);
    expect((await draw(ana, 'one', { plan: { ...drawing, clearHeight: 20 } })).status).toBe(400);
    expect((await draw(ana, 'one', { space: 'attic' })).status).toBe(400);
  });
  it('is not drawn again once there are other plans, and today’s walls stop applying on top', async () => {
    const now = { id: 'plan-current', kind: 'plan', name: 'Current', plan: { walls: { 'wall-1': { removed: true } }, fixtures: {} } };
    expect((await save(ana, 'one', now.id, now)).status).toBe(200);
    expect((await draw(ana, 'one')).status).toBe(204);
    const saved = JSON.parse(await readFile(join(data, 'variants', 'one', 'plan-current.json'), 'utf8'));
    expect([saved.plan, saved.outside]).toEqual([{ fixtures: {} }, 1]);
    expect((await save(ana, 'other', 'attic', { id: 'attic', kind: 'plan', name: 'Attic', plan: {} })).status).toBe(200);
    expect((await draw(ana, 'other')).status).toBe(409);
  });
});
