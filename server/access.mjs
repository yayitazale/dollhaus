// Users, groups, sessions and the links that show a house without a user. It is all in files in the `access` folder: users.json can be read and edited by hand, and is read on every request.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { chmod, chown, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { WHOLE } from './floors.mjs';
import { BadData, isFor, isSpace } from './house.mjs';
import { pickUnits } from './units.mjs';

export class Failure extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * What can be done in a house, from least to most: look at it, change its layouts, change its plans too, and decide who enters it and
 * which plans they see. Administrators can do everything in all of them. `save` is from before there was `decorate`, and is still building work.
 */
export const PERMISSIONS = ['view', 'decorate', 'save', 'admin'];
/** Whether someone with that permission changes the plans and sees those that are drafts */
export const doesWorks = (permission) => PERMISSIONS.indexOf(permission) >= PERMISSIONS.indexOf('save');
export const ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const VARIANT_ID = /^[A-Za-z0-9-]{1,64}$/;
const ID_NODE = 1000;
/** What can be given houses, in users.json */
const GIVEN = ['users', 'groups', 'invitations'];
const DAYS = 90;
const INVITATION_DAYS = 7;
const PASSWORD_DAYS = 1;
const MAX_LINK_DAYS = 365;
const MAX_DESIGNS = 50;
const MIN_PASSWORD = 8;
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const deriveKey = promisify(scrypt);
export const hash = (t) => createHash('sha256').update(t).digest('hex');
const sameOnes = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await deriveKey(password, salt, 32, COST)).toString('base64')}`;
}
async function isPassword(password, hashed) {
  const [type, salt, hash] = String(hashed).split('$');
  if (type !== 'scrypt' || !salt || !hash) return false;
  const ok = Buffer.from(hash, 'base64');
  const here = await deriveKey(password, Buffer.from(salt, 'base64'), 32, COST);
  return ok.length === here.length && timingSafeEqual(ok, here);
}

/** Written separately and renamed: a power cut leaves nothing half done. Only the server reads it, even if root writes it from outside. */
async function write(file, x) {
  const temporary = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(temporary, `${JSON.stringify(x, null, 2)}\n`, { mode: 0o600 });
  await chmod(temporary, 0o600);
  if (process.getuid?.() === 0) await chown(temporary, ID_NODE, ID_NODE);
  await rename(temporary, file);
}

export const text = (x, what, max = 60) => {
  if (typeof x !== 'string' || !x.trim() || x.length > max) throw new Failure(400, `${what} is not valid`);
  return x.trim();
};
const newPassword = (x) => {
  if (typeof x !== 'string' || x.length < MIN_PASSWORD || x.length > 200) throw new Failure(400, `The password needs ${MIN_PASSWORD} characters or more`);
  return x;
};
const validId = (id) => {
  if (typeof id !== 'string' || !ID.test(id)) throw new Failure(400, 'The username can only have lowercase letters without accents, numbers and hyphens');
  return id;
};
/** Keeps only houses with a permission that exists. With `scope`, only those houses. */
const permissions = (x, scope) => Object.fromEntries(Object.entries(x ?? {}).filter(([c, p]) => ID.test(c) && PERMISSIONS.includes(p) && (!scope || scope.includes(c))));
/** The designs a link shows, in order. The first one is what is seen on opening it. */
const validDesigns = (x) => {
  const l = (Array.isArray(x) ? x : []).map((d) => ({ space: d?.space, id: d?.id }));
  if (l.length > MAX_DESIGNS || !l.every((d) => (isSpace(d.space) || d.space === WHOLE) && typeof d.id === 'string' && VARIANT_ID.test(d.id))) throw new Failure(400, 'Those designs are not valid');
  if (!l.some((d) => isFor(d, 'home'))) throw new Failure(400, 'Choose at least one design of the home');
  return l;
};

export async function openAccess(data, { code = randomBytes(5).toString('hex'), notify = console.log, newest } = {}) {
  const folder = join(data, 'access');
  const file = join(folder, 'users.json');
  const sessionsFile = join(folder, 'sessions.json');
  const linksFile = join(folder, 'links.json');
  await mkdir(folder, { recursive: true, mode: 0o700 });

  /** Without a file there is nobody yet. If it is damaged it is not taken as empty: anyone could become administrator. */
  async function read() {
    let raw;
    try {
      raw = await readFile(file, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return { users: {}, groups: {}, invitations: {} };
      throw new BadData(`${file}: cannot be read (${err.code})`);
    }
    try {
      const { users, groups = {}, invitations = {} } = JSON.parse(raw);
      if (!users || !Object.keys(users).length) throw new Error('“users” is missing');
      return { users, groups, invitations };
    } catch (err) {
      throw new BadData(`${file}: ${err.message}`);
    }
  }
  const sessions = new Map(await readFile(sessionsFile, 'utf8').then((t) => Object.entries(JSON.parse(t)), () => []));

  // Changes go one at a time: two at once do not overwrite each other
  let queue = Promise.resolve();
  const inTurn = (f) => {
    const r = queue.then(f);
    queue = r.catch(() => {});
    return r;
  };
  const saveSessions = () => inTurn(() => {
    const now = Date.now();
    for (const [k, s] of sessions) if (s.end < now) sessions.delete(k);
    return write(sessionsFile, Object.fromEntries(sessions));
  });
  const change = (f) => inTurn(async () => {
    const a = await read();
    await f(a);
    if (!Object.values(a.users).some((u) => u.admin)) throw new Failure(409, 'There has to be at least one administrator left');
    await write(file, a);
  });

  /**
   * The links that show a house, by id. Their secret part is kept as it is, so that the link can be copied again: it only lets see
   * what is in this same data folder, it can be cancelled, and it is given only to whoever administers that house.
   */
  const readLinks = () => readFile(linksFile, 'utf8').then(JSON.parse).catch((err) => {
    if (err.code === 'ENOENT') return {};
    throw new BadData(`${linksFile}: ${err.message}`);
  });
  const changeLinks = (f) => inTurn(async () => {
    const links = await readLinks();
    f(links);
    await write(linksFile, links);
  });

  // Against password guessing: after five failures in a row you have to wait, longer each time, up to a minute
  const attempts = new Map();
  let busy = 0;
  async function tryOut(who, f) {
    const now = Date.now();
    if (attempts.size > 1000) for (const [k, i] of attempts) if (i.end < now - 600_000) attempts.delete(k);
    const i = attempts.get(who) ?? { timesOver: 0, end: 0 };
    if (i.end > now || busy >= 8) throw new Failure(429, 'Too many attempts. Wait a minute and try again.');
    // Counted before checking, so that many at once do not slip through
    i.timesOver++;
    i.end = i.timesOver < 5 ? 0 : now + Math.min(60_000, 2 ** (i.timesOver - 5) * 2000);
    attempts.set(who, i);
    busy++;
    try {
      const ok = await f();
      if (ok) attempts.delete(who);
      return ok;
    } finally {
      busy--;
    }
  }
  const nobody = await hashPassword(randomBytes(16).toString('hex'));

  /** The session carries a hash of the password: changing it invalidates those there were */
  async function openSession(id, password) {
    const token = randomBytes(32).toString('hex');
    sessions.set(hash(token), { username: id, stamp: hash(password), end: Date.now() + DAYS * 86_400_000 });
    await saveSessions();
    return token;
  }
  /**
   * A single-use link. Only its hash stays here: whoever reads the file cannot use it.
   * With `username` it lets that person set another password; without it, it lets someone new create their user.
   */
  const link = (days) => {
    const token = randomBytes(32).toString('hex');
    return { token, hash: hash(token), end: Date.now() + days * 86_400_000 };
  };
  const NOT_VALID = 'This link has already been used or has expired. Ask for another one from the person who sent it.';
  function fromLink(a, token) {
    const h = hash(String(token ?? ''));
    const [id, i] = Object.entries(a.invitations).find(([, x]) => x.hash === h && x.end > Date.now()) ?? [];
    if (!i || (i.username && !Object.hasOwn(a.users, i.username))) throw new Failure(410, NOT_VALID);
    return { id, ...i };
  }
  const dropLinks = (a, username) => { for (const [k, i] of Object.entries(a.invitations)) if (i.username === username) delete a.invitations[k]; };
  const validGroups = (a, x) => (Array.isArray(x) ? x : []).filter((g) => Object.hasOwn(a.groups, g));
  /** A link that shows a house, if it is still valid. Its secret part is checked on every request: cancelling it is noticed at once. */
  const opened = (id, l) => {
    if (!l || (l.end && l.end < Date.now())) throw new Failure(410, 'This link no longer works. Ask for another one from the person who sent it.');
    return { id, house: l.house, designs: l.designs, end: l.end };
  };
  const linkEnd = (days) => (days ? { days, end: Date.now() + days * 86_400_000 } : {});
  /** Whether everything an invitation gives is in those houses. If not, whoever administers only those cannot send it again. */
  const isWithin = (i, scope) => !scope || (!i.groups?.length && Object.keys(i.houses ?? {}).length > 0 && Object.keys(i.houses).every((c) => scope.includes(c)));
  const invitationIn = (a, id, scope) => {
    const i = Object.hasOwn(a.invitations, id) ? a.invitations[id] : null;
    if (!i || i.username || !isWithin(i, scope)) throw new Failure(404, 'That invitation is no longer there. Reload the page.');
    return i;
  };
  const linkIn = (links, id, scope) => {
    const l = Object.hasOwn(links, id) ? links[id] : null;
    if (!l || (scope && !scope.includes(l.house))) throw new Failure(404, 'That link is no longer there. Reload the page.');
    return l;
  };
  /** What is seen by whoever administers only some houses: those who enter them, and nothing about the other houses */
  function within(a, scope) {
    const groups = Object.fromEntries(Object.entries(a.groups).map(([id, g]) => [id, { name: g.name, houses: permissions(g.houses, scope) }]).filter(([, g]) => Object.keys(g.houses).length));
    const theirs = (list) => Object.fromEntries(Object.entries(list).filter(([, x]) => !x.admin && !x.username).map(([id, x]) => [id, { name: x.name, groups: (x.groups ?? []).filter((g) => Object.hasOwn(groups, g)), houses: permissions(x.houses, scope), ...(x.end && { end: x.end, whole: isWithin(x, scope) }) }]).filter(([, x]) => x.groups.length || Object.keys(x.houses).length));
    return { users: theirs(a.users), groups, invitations: theirs(a.invitations) };
  }
  const byId = (a, id) => (Object.hasOwn(a.users, id) ? a.users[id] : null);
  /** What goes with each thing that is deleted */
  const REMOVE = {
    users(a, id) {
      if (byId(a, id)) delete a.users[id];
      dropLinks(a, id);
    },
    invitations(a, id) {
      if (Object.hasOwn(a.invitations, id)) delete a.invitations[id];
    },
    groups(a, id) {
      if (Object.hasOwn(a.groups, id)) delete a.groups[id];
      for (const u of [...Object.values(a.users), ...Object.values(a.invitations)]) u.groups = (u.groups ?? []).filter((g) => g !== id);
    },
  };

  const { users } = await read().catch(() => ({ users: { x: 1 } }));
  if (!Object.keys(users).length) notify(`There are no users yet. Open the web and create the first one with this code: ${code}`);

  return {
    duration: DAYS * 86_400,
    /** The first person, who administers, has not been created yet */
    notSetUp: async () => !Object.keys((await read()).users).length,
    async setUp({ code: given, id, name, password }) {
      if (!(await tryOut('·setUp', () => sameOnes(String(given ?? '').trim(), code)))) throw new Failure(403, 'That is not the code shown in the container logs');
      validId(id);
      const u = { name: text(name, 'The name'), password: await hashPassword(newPassword(password)), admin: true, groups: [], houses: {}, news: newest };
      await change((a) => {
        if (Object.keys(a.users).length) throw new Failure(409, 'There are already users');
        a.users[id] = u;
      });
      return openSession(id, u.password);
    },
    async enter({ id, password }) {
      if (typeof id !== 'string' || typeof password !== 'string' || id.length > 60 || password.length > 200) throw new Failure(400, 'Some data is missing');
      const u = byId(await read(), id);
      // A user that does not exist takes the same time
      if (!(await tryOut(id, () => isPassword(password, u?.password ?? nobody)))) throw new Failure(403, 'The username or the password is not right');
      return openSession(id, u.password);
    },
    async leave(token) {
      if (token && sessions.delete(hash(token))) await saveSessions();
    },
    /** Who it is, or null if the session is not valid */
    async who(token) {
      const s = token && sessions.get(hash(token));
      if (!s || s.end < Date.now()) return null;
      const a = await read();
      const u = byId(a, s.username);
      if (!u || hash(u.password) !== s.stamp) return null;
      const groups = (u.groups ?? []).filter((g) => Object.hasOwn(a.groups, g)).map((g) => a.groups[g]);
      /** The most they may do in a house, by themselves or through their groups; null if nothing */
      const permission = (house) => {
        if (u.admin) return 'admin';
        const itsOnes = [u, ...groups].map((x) => (Object.hasOwn(x.houses ?? {}, house) ? PERMISSIONS.indexOf(x.houses[house]) : -1));
        return PERMISSIONS[Math.max(...itsOnes)] ?? null;
      };
      return { id: s.username, name: u.name, admin: u.admin === true, permission, news: u.news, units: u.units };
    },
    /** They have seen the news of that version, so they are not shown again, on any device */
    hasSeen: (id, version) => change((a) => {
      if (byId(a, id)) a.users[id].news = version;
    }),
    /** Metres or feet and inches: what they see, on any device */
    setUnits: (id, units) => change((a) => {
      if (byId(a, id)) a.users[id].units = pickUnits(units);
    }),
    async changePassword(id, { current, fresh }) {
      newPassword(fresh);
      const u = byId(await read(), id);
      if (!(await tryOut(id, () => isPassword(String(current ?? '').slice(0, 200), u.password)))) throw new Failure(403, 'The current password is not right');
      const password = await hashPassword(fresh);
      await change((a) => {
        a.users[id].password = password;
        dropLinks(a, id);
      });
      return openSession(id, password);
    },
    /** Everything but passwords and the secret part of the links. With `scope`, only what has to do with those houses. */
    async listAll(scope) {
      const everything = await read();
      const a = scope ? within(everything, scope) : everything;
      const links = Object.entries(await readLinks()).filter(([, l]) => !scope || scope.includes(l.house));
      return { users: Object.entries(a.users).map(([id, { password: _, news: _n, units: _u, ...u }]) => ({ id, ...u })), groups: Object.entries(a.groups).map(([id, g]) => ({ id, ...g })), invitations: Object.entries(a.invitations).filter(([, i]) => !i.username).map(([id, { hash: _, ...i }]) => ({ id, ...i })), links: links.map(([id, { token: _, ...l }]) => ({ id, ...l })) };
    },
    /** `known` are the homes there are: a page from before one was deleted cannot give it again. Those they already had stay. */
    async saveUser(id, x, known) {
      await change((a) => {
        const before = byId(a, id);
        if (!before) throw new Failure(404, 'That person is no longer there. Reload the page.');
        a.users[id] = { name: text(x.name, 'The name'), password: before.password, admin: x.admin === true, groups: validGroups(a, x.groups), houses: permissions(x.houses, known && [...known, ...Object.keys(before.houses ?? {})]), news: before.news, units: before.units };
      });
    },
    /** Someone new, with the houses and groups they will have. Returns what goes in their link, which is not seen again. */
    async invite(from, x, scope) {
      const { token, ...e } = link(INVITATION_DAYS);
      const id = randomBytes(6).toString('hex');
      const houses = permissions(x.houses, scope);
      if (scope && !Object.keys(houses).length) throw new Failure(400, 'Choose one of your houses');
      await change((a) => { a.invitations[id] = { name: text(x.name, 'The name'), from, groups: scope ? [] : validGroups(a, x.groups), houses, ...e }; });
      return { id, token };
    },
    /** Another link for the same invitation. The previous one stops working. */
    async renewInvitation(id, scope) {
      const { token, ...e } = link(INVITATION_DAYS);
      await change((a) => {
        Object.assign(invitationIn(a, id, scope), e);
      });
      return { id, token };
    },
    removeInvitation: (id, scope) => change((a) => {
      if (scope) invitationIn(a, id, scope);
      REMOVE.invitations(a, id);
    }),
    /** A link that shows some designs of a house to whoever has it, without a user. `days` until it expires; without them, it does not. */
    async createLink(from, x, scope) {
      if (typeof x.house !== 'string' || !ID.test(x.house) || (scope && !scope.includes(x.house))) throw new Failure(400, 'Choose one of your houses');
      if (x.days !== null && !(Number.isInteger(x.days) && x.days > 0 && x.days <= MAX_LINK_DAYS)) throw new Failure(400, 'That expiry is not valid');
      const token = randomBytes(32).toString('hex');
      const id = randomBytes(6).toString('hex');
      const l = { house: x.house, name: text(x.name, 'The name'), from, designs: validDesigns(x.designs), token, ...linkEnd(x.days) };
      await changeLinks((links) => { links[id] = l; });
      return { id, token };
    },
    /** Another secret for the same link, with its whole time again. The previous one stops working. */
    async renewLink(id, scope) {
      const token = randomBytes(32).toString('hex');
      await changeLinks((links) => {
        const l = linkIn(links, id, scope);
        Object.assign(l, { token, ...linkEnd(l.days) });
      });
      return { id, token };
    },
    /** To copy it again */
    secretOf: async (id, scope) => ({ token: linkIn(await readLinks(), id, scope).token }),
    removeLink: (id, scope) => changeLinks((links) => {
      linkIn(links, id, scope);
      delete links[id];
    }),
    /** What a link shows, from its secret part and, if it is known, its id */
    async openLink(token, id) {
      const h = hash(String(token ?? ''));
      const [found, l] = Object.entries(await readLinks()).find(([k, x]) => hash(x.token) === h && (!id || k === id)) ?? [];
      return opened(found, l);
    },
    /** For those who forget their password. The old one works until they set another. */
    async passwordLink(id) {
      const { token, ...e } = link(PASSWORD_DAYS);
      await change((a) => {
        if (!byId(a, id)) throw new Failure(404, 'That person is no longer there. Reload the page.');
        dropLinks(a, id);
        a.invitations[randomBytes(6).toString('hex')] = { username: id, ...e };
      });
      return { token };
    },
    /** What whoever opens the link sees, without using it up */
    async viewLink(token) {
      const a = await read();
      const i = fromLink(a, token);
      if (i.username) return { username: i.username, name: a.users[i.username].name };
      const houses = [i, ...validGroups(a, i.groups).map((g) => a.groups[g])].flatMap((x) => Object.keys(x.houses ?? {}));
      return { name: i.name, from: byId(a, i.from)?.name, houses: [...new Set(houses)] };
    },
    /** Uses up the link: creates the user or sets the password, and logs in */
    async redeemLink({ token, id, name, password }) {
      const { username } = fromLink(await read(), token);
      newPassword(password);
      if (!username) validId(id);
      const hashed = await hashPassword(password);
      await change((a) => {
        const i = fromLink(a, token);
        if (i.username) a.users[i.username].password = hashed;
        else {
          if (Object.hasOwn(a.users, id)) throw new Failure(409, 'That username is already taken. Try another one.');
          a.users[id] = { name: text(name, 'The name'), password: hashed, admin: false, groups: validGroups(a, i.groups), houses: permissions(i.houses), news: newest };
        }
        delete a.invitations[i.id];
      });
      return openSession(username ?? id, hashed);
    },
    /**
     * Many permissions and groups at once, all or none. Each change is { type, id, house, permission }, with an empty permission to
     * remove it, or { type, id, group, here }. With `scope`, whoever asks administers only those houses: `me` cannot change their own
     * access, nor touch groups or people who are not in them.
     */
    async changeMany(changes, me, scope) {
      if (!Array.isArray(changes) || !changes.length || changes.length > 5000) throw new Failure(400, 'There are no valid changes');
      const here = (list, id) => (typeof id === 'string' && Object.hasOwn(list, id) ? list[id] : null);
      await change((a) => {
        const known = scope && within(a, scope);
        for (const c of changes) {
          if (scope && (!['users', 'invitations'].includes(c?.type) || c.group || !scope.includes(c.house))) throw new Failure(403, 'Only for administrators');
          if (scope && c.type === 'users' && c.id === me) throw new Failure(403, 'Someone else has to change your own access');
          if (scope && !here(known[c.type], c.id)) throw new Failure(409, 'That person or group is no longer there. Reload the page.');
          const x = ['users', 'groups', 'invitations'].includes(c?.type) ? here(a[c.type], c.id) : null;
          if (!x || x.username || (c.group && !here(a.groups, c.group))) throw new Failure(409, 'That person or group is no longer there. Reload the page.');
          if (c.group) {
            if (c.type === 'groups') throw new Failure(400, 'A group cannot be in another one');
            x.groups = (x.groups ?? []).filter((g) => g !== c.group);
            if (c.here) x.groups.push(c.group);
            continue;
          }
          if (!ID.test(c.house) || (c.permission && !PERMISSIONS.includes(c.permission))) throw new Failure(400, 'That permission is not valid');
          x.houses ??= {};
          if (c.permission) x.houses[c.house] = c.permission;
          else delete x.houses[c.house];
        }
      });
    },
    removeUser: (id) => change((a) => REMOVE.users(a, id)),
    async saveGroup(id, x, known) {
      if (!ID.test(id)) throw new Failure(400, 'The group is not valid');
      await change((a) => {
        if (x.isNew && Object.hasOwn(a.groups, id)) throw new Failure(409, 'There is already a group with that name');
        a.groups[id] = { name: text(x.name, 'The name'), houses: permissions(x.houses, known && [...known, ...Object.keys((Object.hasOwn(a.groups, id) && a.groups[id].houses) || {})]) };
      });
    },
    removeGroup: (id) => change((a) => REMOVE.groups(a, id)),
    /** Several people, invitations and groups at once, as { type, id }: all are deleted or none */
    removeMany: (list) => change((a) => {
      if (!Array.isArray(list) || !list.length) throw new Failure(400, 'There is nothing to delete');
      for (const x of list) {
        const there = GIVEN.includes(x?.type) && typeof x.id === 'string' && Object.hasOwn(a[x.type], x.id) && a[x.type][x.id];
        // An invitation that has just been used is now a person: whoever deletes has to know it
        if (!there || there.username) throw new Failure(409, 'That person or group is no longer there. Reload the page.');
        REMOVE[x.type](a, x.id);
      }
    }),
    /** Who may enter a house, and its links with their secret part, to give it all back with `giveIn` */
    async givenIn(house) {
      const a = await read();
      const inIt = (list) => Object.fromEntries(Object.entries(list).filter(([, x]) => Object.hasOwn(x.houses ?? {}, house)).map(([id, x]) => [id, x.houses[house]]));
      return { users: inIt(a.users), groups: inIt(a.groups), invitations: inIt(a.invitations), links: Object.fromEntries(Object.entries(await readLinks()).filter(([, l]) => l.house === house)) };
    },
    /** Nobody may enter that house any more, nor with a link */
    async takeFrom(house) {
      await changeLinks((links) => { for (const [id, l] of Object.entries(links)) if (l.house === house) delete links[id]; });
      await change((a) => { for (const k of GIVEN) for (const x of Object.values(a[k])) if (x.houses) delete x.houses[house]; });
    },
    /** Only to whoever is still there, and without taking away what they have been given since */
    async giveIn(house, given) {
      await changeLinks((links) => { for (const [id, l] of Object.entries(given.links)) links[id] ??= l; });
      await change((a) => { for (const k of GIVEN) for (const [id, permission] of Object.entries(given[k])) if (Object.hasOwn(a[k], id)) (a[k][id].houses ??= {})[house] ??= permission; });
    },
    /** From outside the web, for those who forget theirs: server/password.mjs */
    async setPassword(id, password) {
      const hashed = await hashPassword(newPassword(password));
      await change((a) => {
        if (!byId(a, id)) throw new Failure(404, `There is no user “${id}”. There are: ${Object.keys(a.users).join(', ')}`);
        a.users[id].password = hashed;
        dropLinks(a, id);
      });
    },
  };
}
