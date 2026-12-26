// Downloads the packs of a link: a repository, one of its folders or a .zip. An administrator writes the link, but it is the
// server that asks for it, from inside the home network: it only goes to public addresses, over HTTPS, and follows no link elsewhere.
import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';

/** Said to whoever wrote the link */
export class BadLink extends Error {}
const MOST = 32 * 1024 * 1024;
const TIME = 30_000;
const JUMPS = 5;

const closed = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) closed.addSubnet(net, bits, 'ipv4');
// Those that carry an IPv4 address inside, and those of examples
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) closed.addSubnet(net, bits, 'ipv6');
const open6 = new BlockList();
open6.addSubnet('2000::', 3, 'ipv6');
/** Whether an address is of the internet, and not of this machine, the home network or Tailscale */
export const isPublic = (ip) => (isIP(ip) === 4 ? !closed.check(ip, 'ipv4') : isIP(ip) === 6 && open6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6'));

/** Looks a name up and leaves only public addresses. It is what the connection itself uses: checking it before would let it change in between. */
export function publicLookup(name, options, done, find = lookup) {
  find(name, { ...options, all: true }, (err, found) => {
    if (err) return done(err);
    if (!found.length || !found.every((x) => isPublic(x.address))) return done(new BadLink('That link goes to a private address'));
    return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
  });
}

function checked(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new BadLink('That is not a link');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new BadLink('The link has to start with https://, without a user or a port');
  // An address written as such is not looked up
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublic(host)) throw new BadLink('That link goes to a private address');
  return url;
}

const get = (url, signal) => new Promise((done, fail) => {
  request(url, { signal, lookup: publicLookup, headers: { 'user-agent': 'dollhaus', accept: 'application/zip, */*' } }, done).on('error', fail).end();
});

/** Where the .zip of a link is, the folder of it that is asked for, and what to call a pack that is not in a folder of its own */
export function archiveOf(text) {
  const url = checked(text.trim());
  let parts;
  try {
    parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
  } catch {
    throw new BadLink('That is not a link');
  }
  const isZip = /\.zip$/i.test(url.pathname);
  const path = (l) => l.map(encodeURIComponent).join('/');
  if (['github.com', 'www.github.com'].includes(url.hostname) && parts.length >= 2) {
    const [owner, repo, kind, ref, ...rest] = parts;
    const name = repo.replace(/\.git$/, '');
    if (!kind) return { url: `https://github.com/${path([owner, name])}/archive/HEAD.zip`, name, under: '', repository: true };
    if (kind === 'tree' && ref) return { url: `https://github.com/${path([owner, name])}/archive/${path([ref])}.zip`, name, under: rest.join('/'), repository: true };
    if (kind === 'archive' && isZip) return { url: url.href, name, under: '', repository: true };
    if (kind === 'blob' && isZip) return { url: `https://github.com/${path([owner, name, 'raw', ref, ...rest])}`, name: rest.at(-1).slice(0, -4), under: '' };
  } else if (url.hostname === 'gitlab.com' && parts.length >= 2) {
    const cut = parts.indexOf('-');
    const project = cut < 0 ? parts : parts.slice(0, cut);
    const [kind, ref, ...rest] = cut < 0 ? [] : parts.slice(cut + 1);
    const name = project.at(-1).replace(/\.git$/, '');
    const at = `https://gitlab.com/${path([...project.slice(0, -1), name])}/-`;
    if (!kind) return { url: `${at}/archive/HEAD/${path([name])}.zip`, name, under: '', repository: true };
    if (kind === 'tree' && ref) return { url: `${at}/archive/${path([ref])}/${path([name])}.zip`, name, under: rest.join('/'), repository: true };
    if (kind === 'archive' && isZip) return { url: url.href, name, under: '', repository: true };
    if (kind === 'blob' && isZip) return { url: `${at}/${path(['raw', ref, ...rest])}`, name: rest.at(-1).slice(0, -4), under: '' };
  }
  if (!isZip) throw new BadLink('The link has to be a repository of GitHub or GitLab, one of its folders, or a .zip');
  return { url: url.href, name: parts.at(-1).slice(0, -4), under: '' };
}

/** What is at a link, up to a size and a time */
export async function download(text, ask = get) {
  const signal = AbortSignal.timeout(TIME);
  try {
    let url = checked(text);
    for (let jump = 0; jump <= JUMPS; jump++) {
      const r = await ask(url, signal);
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.destroy();
        url = checked(new URL(r.headers.location, url).href);
        continue;
      }
      if (r.statusCode !== 200) {
        r.destroy();
        throw new BadLink([401, 403, 404].includes(r.statusCode) ? 'There is nothing at that link, or it is private' : `The link answered ${r.statusCode}`);
      }
      const chunks = [];
      let total = 0;
      for await (const c of r) {
        total += c.length;
        if (total > MOST) {
          r.destroy();
          throw new BadLink('What is at that link is too big');
        }
        chunks.push(c);
      }
      return Buffer.concat(chunks);
    }
    throw new BadLink('That link goes round and round');
  } catch (err) {
    if (err instanceof BadLink) throw err;
    console.error('Cannot download a pack:', err.message);
    throw new BadLink(signal.aborted ? 'The link takes too long to answer' : 'The link could not be opened');
  }
}
