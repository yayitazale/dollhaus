const BOARD = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = BOARD[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** What a .zip may take up once open: one made on purpose could fill the memory */
const MOST = 64 * 1024 * 1024;
/** The files of a .zip, with their path. It throws if it is not one, or if it is too big. */
export async function unzip(file: Blob): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const b = new Uint8Array(await file.arrayBuffer());
  const v = new DataView(b.buffer);
  // Its index is at the end, before a comment nobody writes
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('It is not a .zip');
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let [at, room] = [v.getUint32(end + 16, true), MOST];
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('The .zip is broken');
    const [how, packed, name, extra, comment, place] = [v.getUint16(at + 10, true), v.getUint32(at + 20, true), v.getUint16(at + 28, true), v.getUint16(at + 30, true), v.getUint16(at + 32, true), v.getUint32(at + 42, true)];
    const path = new TextDecoder().decode(b.subarray(at + 46, at + 46 + name)).replaceAll('\\', '/');
    at += 46 + name + extra + comment;
    if (path.endsWith('/')) continue;
    if (how !== 0 && how !== 8) throw new Error('The .zip is compressed in a way that cannot be read');
    const from = place + 30 + v.getUint16(place + 26, true) + v.getUint16(place + 28, true);
    const data = new Blob([b.subarray(from, from + packed)]).stream();
    const reader = (how ? data.pipeThrough(new DecompressionStream('deflate-raw')) : data).getReader();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      room -= r.value.length;
      if (room < 0) {
        await reader.cancel();
        throw new Error('The .zip is too big');
      }
      parts.push(r.value as Uint8Array<ArrayBuffer>);
    }
    files.set(path, new Uint8Array(await new Blob(parts).arrayBuffer()));
  }
  return files;
}

/** An uncompressed .zip: the images already are */
export async function zip(filePaths: { name: string; data: Blob }[]): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let place = 0;
  const headerRow = (signature: number, fields: [2 | 4, number][]) => {
    const v = new DataView(new ArrayBuffer(4 + fields.reduce((t, [n]) => t + n, 0)));
    v.setUint32(0, signature, true);
    let i = 4;
    for (const [n, x] of fields) {
      if (n === 2) v.setUint16(i, x, true);
      else v.setUint32(i, x, true);
      i += n;
    }
    return new Uint8Array(v.buffer);
  };
  // 1 January 1980: the format asks for a date and it adds nothing here
  const DATE = 0x21;
  for (const { name, data } of filePaths) {
    const b = new Uint8Array(await data.arrayBuffer());
    const n = new TextEncoder().encode(name);
    // 0x800: the name is in UTF-8
    const shared: [2 | 4, number][] = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, DATE], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    const local = headerRow(0x04034b50, shared);
    parts.push(local, n, b);
    index.push(headerRow(0x02014b50, [[2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, place]]), n);
    place += local.length + n.length + b.length;
  }
  const long = index.reduce((t, x) => t + x.length, 0);
  const end = headerRow(0x06054b50, [[2, 0], [2, 0], [2, filePaths.length], [2, filePaths.length], [4, long], [4, place], [2, 0]]);
  return new Blob([...parts, ...index, end], { type: 'application/zip' });
}
