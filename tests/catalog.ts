import { LIBRARY } from '../scripts/folders.mjs';
import { readCatalog } from '../server/packs.mjs';

interface Piece { id: string; name: string; category: string; type: string; size: [number, number, number]; color?: string; design?: string; module?: string; seats?: number; finish?: string; [k: string]: unknown }
/** The catalogue that comes with the program, as its files say, in English */
export default (await readCatalog([LIBRARY], ({ file, what }: { file: string; what: string }) => { throw new Error(`${file}: ${what}`); })) as unknown as { furniture: Piece[]; pictures: Piece[] };
