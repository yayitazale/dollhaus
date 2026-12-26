const BOARD = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = BOARD[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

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
