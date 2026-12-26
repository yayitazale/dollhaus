import { cardFaults, faults, ID, isObject, NOT_OF_A_PIECE, written } from '../server/pieces.mjs';
import type { Pack } from './data';
import { forFile } from './downloads';
import { inEnglish } from './i18n';
import type { CatalogPiece } from './types';
import { unzip } from './zip';

/** What is sent to the server to write in a pack: `writePack` of `server/packs.mjs` */
export interface Parcel {
  card?: Omit<Pack, 'id'> & { order?: string[] };
  /** By the name of their file, as they are written in it */
  pieces: Record<string, Partial<CatalogPiece>>;
  /** In base64, by the name of their file */
  pictures: Record<string, string>;
}

/** Name of a pack or of a piece from any text */
export const idFrom = (text: string) => forFile(text).slice(0, 40).replace(/-$/, '');
const keyOf = (id: string) => id.slice(id.indexOf('/') + 1);

/** An item of a design as a new piece, with the colours and the size it has now. `credit` is for an image that does not say whose it is. */
export function asPiece(m: CatalogPiece, id: string, name: string, credit: string): CatalogPiece {
  const { name: _n, from: _f, category, ...rest } = Object.fromEntries(Object.entries(m).filter(([k, v]) => !NOT_OF_A_PIECE.includes(k) && v !== undefined));
  // The category in English, so that whoever has another language reads it in theirs
  return { name, ...(m.type !== 'picture' && { category: inEnglish(String(category)) ?? category }), ...rest, ...(m.image && !m.credit ? { credit } : {}), id } as unknown as CatalogPiece;
}

/** Pieces as the files of a pack: their images go apart */
export function parcelOf(pieces: CatalogPiece[], card?: Parcel['card']): Parcel {
  const pictures: Parcel['pictures'] = {};
  const files = pieces.map(({ id, image, ...p }) => {
    const name = `${keyOf(id)}.jpg`;
    if (typeof image === 'string') pictures[name] = image.slice(image.indexOf(',') + 1);
    return [keyOf(id), { ...p, ...(typeof image === 'string' && { image: name }) }] as const;
  });
  return { ...(card && { card }), pieces: Object.fromEntries(files), pictures };
}
/** The way back: the pieces as the catalogue has them */
export const piecesIn = (id: string, { pieces, pictures }: Parcel): CatalogPiece[] =>
  Object.entries(pieces).map(([key, p]) => ({ ...p, ...(p.image !== undefined && { image: `data:image/jpeg;base64,${pictures[p.image as string]}` }), id: `${id}/${key}` }) as CatalogPiece);

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
/** The folder of a pack, to put it in a .zip */
export const filesOf = ({ id, ...card }: Pack, { pieces, pictures }: Parcel): { name: string; data: Blob }[] => [
  { name: `${id}/pack.json`, data: new Blob([written({ ...card, order: Object.keys(pieces) })]) },
  ...Object.entries(pieces).map(([key, p]) => ({ name: `${id}/pieces/${key}.json`, data: new Blob([written(p)]) })),
  ...Object.entries(pictures).map(([name, data]) => ({ name: `${id}/pictures/${name}`, data: new Blob([bytes(data)]) })),
];

const base64 = (b: Uint8Array) => {
  let r = '';
  for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(r);
};
/** Reads the .zip of a pack: its folder, or what is inside it. It throws, saying why, if it is not one or if any of its files is wrong. */
export async function readParcel(file: File): Promise<{ id: string; parcel: Parcel & Required<Pick<Parcel, 'card'>> }> {
  const files = await unzip(file);
  // What a Mac adds is not part of it
  const at = [...files.keys()].filter((n) => /(^|\/)pack\.json$/.test(n) && !n.startsWith('__MACOSX/')).sort((a, b) => a.length - b.length)[0];
  if (!at) throw new Error('“pack.json” missing');
  const root = at.slice(0, -'pack.json'.length);
  const id = root ? root.split('/').at(-2)! : idFrom(file.name.replace(/\.zip$/i, '').replace(/ ?\(\d+\)$/, ''));
  if (!ID.test(id)) throw new Error(`“${id}” cannot be the name of a pack`);
  const read = (name: string) => {
    try {
      return JSON.parse(new TextDecoder().decode(files.get(name)));
    } catch {
      throw new Error(`${name} is not valid JSON`);
    }
  };
  const card = read(at);
  const [bad] = cardFaults(card);
  if (bad) throw new Error(`pack.json: ${bad}`);
  const parcel = { card, pieces: {}, pictures: {} } as Parcel & Required<Pick<Parcel, 'card'>>;
  for (const name of files.keys()) {
    const key = name.startsWith(`${root}pieces/`) && /^([^/]+)\.json$/.exec(name.slice(root.length + 7))?.[1];
    if (!key) continue;
    const p = read(name);
    const [what] = ID.test(key) ? faults(p) : ['its name can only have lowercase letters, numbers and hyphens'];
    if (what) throw new Error(`${key}.json: ${what}`);
    parcel.pieces[key] = p;
    if (p.image === undefined) continue;
    const photo = files.get(`${root}pictures/${p.image}`);
    if (!photo) throw new Error(`${key}.json: there is no “${p.image}” in “pictures”`);
    parcel.pictures[p.image] = base64(photo);
  }
  if (!Object.keys(parcel.pieces).length || !isObject(card)) throw new Error('It has no pieces');
  return { id, parcel };
}

/** Writes it in the catalogue of the server */
export async function send(id: string, parcel: Parcel): Promise<void> {
  // From the page of a home, `houses/<id>/`: the server can be under a path
  const r = await fetch(`../../api/catalog/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parcel) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? String(r.status));
}
