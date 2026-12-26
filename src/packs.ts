import { NOT_OF_A_PIECE } from '../server/pieces.mjs';
import type { Pack } from './data';
import { forFile } from './downloads';
import { inEnglish } from './i18n';
import type { CatalogPiece } from './types';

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

/** Writes it in the catalogue of the server */
export async function send(id: string, parcel: Parcel): Promise<void> {
  // From the page of a home, `houses/<id>/`: the server can be under a path
  const r = await fetch(`../../api/catalog/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parcel) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? String(r.status));
}
