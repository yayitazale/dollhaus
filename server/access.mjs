// Users, groups and sessions. It is all in files in the `access` folder: users.json can be read and edited by hand, and is read on every request.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { chmod, chown, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { BadData } from './house.mjs';

export class Failure extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** What can be done in a house, from least to most. Administrators can do everything in all of them. */
export const PERMISSIONS = ['view', 'save'];
export const ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
const ID_NODE = 1000;
const DAYS = 90;
const INVITATION_DAYS = 7;
const PASSWORD_DAYS = 1;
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

const text = (x, what, max = 60) => {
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
/** Keeps only houses with a permission that exists */
const permissions = (x) => Object.fromEntries(Object.entries(x ?? {}).filter(([c, p]) => ID.test(c) && PERMISSIONS.includes(p)));

export async function openAccess(data, { code = randomBytes(5).toString('hex'), notify = console.log } = {}) {
  const folder = join(data, 'access');
  const file = join(folder, 'users.json');
  const sessionsFile = join(folder, 'sessions.json');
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
  const byId = (a, id) => (Object.hasOwn(a.users, id) ? a.users[id] : null);

  const { users } = await read().catch(() => ({ users: { x: 1 } }));
  if (!Object.keys(users).length) notify(`There are no users yet. Open the web and create the first one with this code: ${code}`);

  return {
    duration: DAYS * 86_400,
    /** The first person, who administers, has not been created yet */
    notSetUp: async () => !Object.keys((await read()).users).length,
    async setUp({ code: given, id, name, password }) {
      if (!(await tryOut('·setUp', () => sameOnes(String(given ?? '').trim(), code)))) throw new Failure(403, 'That is not the code shown in the container logs');
      validId(id);
      const u = { name: text(name, 'The name'), password: await hashPassword(newPassword(password)), admin: true, groups: [], houses: {} };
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
        if (u.admin) return 'save';
        const itsOnes = [u, ...groups].map((x) => (Object.hasOwn(x.houses ?? {}, house) ? PERMISSIONS.indexOf(x.houses[house]) : -1));
        return PERMISSIONS[Math.max(...itsOnes)] ?? null;
      };
      return { id: s.username, name: u.name, admin: u.admin === true, permission };
    },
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
    /** Everything but passwords and links */
    async listAll() {
      const a = await read();
      return { users: Object.entries(a.users).map(([id, { password: _, ...u }]) => ({ id, ...u })), groups: Object.entries(a.groups).map(([id, g]) => ({ id, ...g })), invitations: Object.entries(a.invitations).filter(([, i]) => !i.username).map(([id, { hash: _, ...i }]) => ({ id, ...i })) };
    },
    async saveUser(id, x) {
      await change((a) => {
        const before = byId(a, id);
        if (!before) throw new Failure(404, 'That person is no longer there. Reload the page.');
        a.users[id] = { name: text(x.name, 'The name'), password: before.password, admin: x.admin === true, groups: validGroups(a, x.groups), houses: permissions(x.houses) };
      });
    },
    /** Someone new, with the houses and groups they will have. Returns what goes in their link, which is not seen again. */
    async invite(from, x) {
      const { token, ...e } = link(INVITATION_DAYS);
      const id = randomBytes(6).toString('hex');
      await change((a) => { a.invitations[id] = { name: text(x.name, 'The name'), from, groups: validGroups(a, x.groups), houses: permissions(x.houses), ...e }; });
      return { id, token };
    },
    /** Another link for the same invitation. The previous one stops working. */
    async renewInvitation(id) {
      const { token, ...e } = link(INVITATION_DAYS);
      await change((a) => {
        if (!Object.hasOwn(a.invitations, id)) throw new Failure(404, 'That invitation is no longer there. Reload the page.');
        Object.assign(a.invitations[id], e);
      });
      return { id, token };
    },
    removeInvitation: (id) => change((a) => { if (Object.hasOwn(a.invitations, id)) delete a.invitations[id]; }),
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
          a.users[id] = { name: text(name, 'The name'), password: hashed, admin: false, groups: validGroups(a, i.groups), houses: permissions(i.houses) };
        }
        delete a.invitations[i.id];
      });
      return openSession(username ?? id, hashed);
    },
    /**
     * Many permissions and groups at once, all or none. Each change is { type, id, house, permission }, with an empty permission to
     * remove it, or { type, id, group, here }.
     */
    async changeMany(changes) {
      if (!Array.isArray(changes) || !changes.length || changes.length > 5000) throw new Failure(400, 'There are no valid changes');
      const here = (list, id) => (typeof id === 'string' && Object.hasOwn(list, id) ? list[id] : null);
      await change((a) => {
        for (const c of changes) {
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
    removeUser: (id) => change((a) => {
      if (byId(a, id)) delete a.users[id];
      dropLinks(a, id);
    }),
    async saveGroup(id, x) {
      if (!ID.test(id)) throw new Failure(400, 'The group is not valid');
      await change((a) => {
        if (x.isNew && Object.hasOwn(a.groups, id)) throw new Failure(409, 'There is already a group with that name');
        a.groups[id] = { name: text(x.name, 'The name'), houses: permissions(x.houses) };
      });
    },
    removeGroup: (id) => change((a) => {
      if (Object.hasOwn(a.groups, id)) delete a.groups[id];
      for (const u of [...Object.values(a.users), ...Object.values(a.invitations)]) u.groups = (u.groups ?? []).filter((g) => g !== id);
    }),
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
