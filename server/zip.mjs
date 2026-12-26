// Reads and writes the .zip of a pack. It is done here, without dependencies, as everything in the server.
import { crc32, inflateRaw } from 'node:zlib';
import { promisify } from 'node:util';

const inflate = promisify(inflateRaw);
/** What the files taken from a .zip may take up once open: one made on purpose could fill the memory */
const MOST = 64 * 1024 * 1024;
export class BadZip extends Error {}

/** The files of a .zip whose path passes `wanted`, which are the only ones opened */
export async function unzip(b, wanted = () => true, most = MOST) {
  // Its index is at the end, before a comment
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || end + 22 > b.length) throw new BadZip('It is not a .zip');
  const files = new Map();
  try {
    let [at, room] = [b.readUInt32LE(end + 16), most];
    for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
      if (b.readUInt32LE(at) !== 0x02014b50) throw new BadZip('The .zip is broken');
      const [how, packed, name, extra, comment, place] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)];
      const path = b.toString('utf8', at + 46, at + 46 + name).replaceAll('\\', '/');
      at += 46 + name + extra + comment;
      if (path.endsWith('/') || !wanted(path)) continue;
      if (how !== 0 && how !== 8) throw new BadZip('The .zip is compressed in a way that cannot be read');
      const from = place + 30 + b.readUInt16LE(place + 26) + b.readUInt16LE(place + 28);
      const raw = b.subarray(from, from + packed);
      const data = how && room > 0 ? await inflate(raw, { maxOutputLength: room }) : raw;
      room -= data.length;
      if (room < 0) throw new BadZip('The .zip is too big');
      files.set(path, data);
    }
  } catch (err) {
    if (err instanceof BadZip) throw err;
    throw new BadZip(err.code === 'ERR_BUFFER_TOO_LARGE' ? 'The .zip is too big' : 'The .zip is broken');
  }
  return files;
}

/** An uncompressed .zip: a pack is small, and its images are already compressed */
export function zip(files) {
  const [parts, index] = [[], []];
  let place = 0;
  for (const [path, data] of files) {
    const name = Buffer.from(path);
    // What both headers share: version, name in UTF-8, uncompressed, 1 January 1980, checksum, sizes and length of the name
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(0x800, 2);
    shared.writeUInt16LE(0x21, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(data.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(place, 10);
    const local = [Buffer.from([0x50, 0x4b, 3, 4]), shared, name, data];
    parts.push(...local);
    index.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), shared, tail, name);
    place += local.reduce((t, x) => t + x.length, 0);
  }
  const listed = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(listed.length, 12);
  end.writeUInt32LE(place, 16);
  return Buffer.concat([...parts, listed, end]);
}
