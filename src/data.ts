import type { Spaces } from './spaces';
import type { Material, Palette, CatalogPiece } from './types';

export interface Color { name: string; color: string }
/** Mesh stored as integers, in base64, with where each part starts */
export interface MeshData { credit?: string; data: string; unit: number; parts: Record<string, { pos: number; nor: number; idx: number; vertices: number; indices: number }> }

/** The house and the library, as `server/house.mjs` reads them from their files */
export interface Data {
  spaces: Spaces;
  finishes: { walls: Color[]; woods: Color[]; stones: Color[] };
  catalog: { furniture: CatalogPiece[]; pictures: CatalogPiece[] };
  materials: Material[];
  palettes: Palette[];
  /** By type of furniture. Only those the house uses. */
  models: Record<string, MeshData>;
  /** By language code, those in `locales/` */
  locales?: Record<string, { name: string; texts: Record<string, string> }>;
  /** Only when served by `server/server.mjs`: the name of the house, what the visitor may do in it, who it is and which houses they may enter */
  session?: { house: string; permission: 'view' | 'save'; id: string; me: { name: string; admin: boolean }; houses: { id: string; name: string; permission: 'view' | 'save' }[] };
}

export { DATA } from './i18n';
