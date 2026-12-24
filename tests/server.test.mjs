import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIBRARY, LOCALES, folderOf } from '../scripts/folders.mjs';
import { createApp } from '../server/server.mjs';

const CODE = 'abc123';
let dir, data, server, url, notices;
const launchServer = async () => {
  notices = [];
  server = await createApp({ web: dir, data, houses: join(dir, 'houses'), library: LIBRARY, locales: LOCALES, code: CODE, notify: (t) => notices.push(t) });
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
const list = async (cookie, house) => (await request(cookie, 'GET', `/houses/${house}/api/variants`)).json();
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
    expect((await dataOf(await request(eva, 'GET', '/houses/one/'))).session).toEqual({ house: 'Sample house', permission: 'save', id: 'one', me: { name: 'eva', admin: false }, houses: [{ id: 'one', name: 'Sample house', permission: 'save' }] });
    const [foreign, madeUp] = await Promise.all(['other', 'nothing'].map(async (c) => (await request(eva, 'GET', `/houses/${c}/`)).text()));
    expect(foreign.replace(/nonce="[^"]+"/, '')).toBe(madeUp.replace(/nonce="[^"]+"/, ''));
    expect(foreign).not.toContain('spaces');
    expect(foreign).not.toContain('"other"');
    // The small plan, only of theirs
    const { houses } = await dataOf(await request(eva, 'GET', '/account'));
    expect(houses.map((c) => [c.id, c.plan.walls.length > 0])).toEqual([['one', true]]);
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
    expect((await save(eva, 'one', 'a')).status).toBe(204);
    expect((await several(eva, [{ type: 'users', id: 'eva', house: 'other', permission: 'view' }])).status).toBe(403);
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

describe('variants', () => {
  let ana;
  beforeEach(async () => {
    ana = await setUp();
  });
  it('each house has its own, they are still there after a restart and can be deleted', async () => {
    const v = { id: 'a-1', name: 'Blue living room' };
    expect((await save(ana, 'one', 'a-1', { ...v, name: 'Before' })).status).toBe(204);
    expect((await save(ana, 'one', 'a-1', v)).status).toBe(204);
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
    expect((await save(ana, 'one', 'a', { id: 'a', x: 'x'.repeat(300_000) })).status).toBe(413);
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
    expect(await lock(eva, false)).toBe(403);
    expect(await list(eva, 'one')).toEqual([{ id: 'a', name: 'A', locked: true }]);
    // As another one, yes; and nobody locks by just saving
    expect((await save(eva, 'one', 'c', { id: 'c', locked: true })).status).toBe(204);
    expect(await lock(ana, false)).toBe(204);
    expect((await save(eva, 'one', 'a', { id: 'a', name: 'B' })).status).toBe(204);
    expect(await list(eva, 'one')).toEqual([{ id: 'a', name: 'B' }, { id: 'c' }]);
  });
  it('today’s can be saved over and the empty one cannot', async () => {
    expect([(await save(ana, 'one', 'current')).status, (await save(ana, 'one', 'empty')).status]).toEqual([204, 400]);
  });
  it('a broken variant does not hide the others', async () => {
    await save(ana, 'one', 'good');
    await writeFile(join(data, 'variants', 'one', 'wrong.json'), '{');
    expect(await list(ana, 'one')).toEqual([{ id: 'good' }]);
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
    expect(d.spaces.home.proposals.map((p) => p.id)).toEqual(['living-room-window', 'study-guests']);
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
    expect(d.catalog).toEqual(JSON.parse(await readFile(join(LIBRARY, 'catalog.json'), 'utf8')));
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
