import { DATA } from './i18n';
import type { Correction } from './outside';
import type { SpaceId, Spaces } from './spaces';
import type { SearchWords } from './search';
import type { Material, Palette, CatalogPiece } from './types';

/** Each one can do what the previous ones do. `save` also does building work, and `admin` decides who enters the house and which plans they see. */
export type Permission = 'view' | 'decorate' | 'save' | 'admin';
export interface Color { name: string; color: string }
/** Mesh stored as integers, in base64, with where each part starts */
export interface MeshData { credit?: string; data: string; unit: number; parts: Record<string, { pos: number; nor: number; idx: number; vertices: number; indices: number }> }

/** Whose the pieces with its name in front are */
export interface Pack { id: string; name: string; author: string; license: string; version?: string; off?: boolean }

/** The house and the library, as `server/house.mjs` reads them from their files */
export interface Data {
  spaces: Spaces;
  finishes: { walls: Color[]; woods: Color[]; stones: Color[]; /** A library from before there were carpets does not have them */ carpets?: Color[]; /** Nor those of doors, windows and skirting boards */ joinery?: Color[] };
  catalog: { furniture: CatalogPiece[]; pictures: CatalogPiece[]; /** The packs besides that of the program */ packs?: Pack[]; /** Pieces an administrator has turned off: they are drawn where they already are, and not offered */ off?: string[] };
  materials: Material[];
  palettes: Palette[];
  /** By type of furniture. Only those the house uses. */
  models: Record<string, MeshData>;
  /** The administration asks for it, to draw the pieces and search them: `src/studio.ts` */
  studio?: boolean;
  /** Only in the public demo: everything can be changed to try it, and nothing is kept, not even in the browser */
  demo?: boolean;
  /** By language code, those in `locales/` */
  locales?: Record<string, { name: string; texts: Record<string, string>; search?: Partial<SearchWords> }>;
  /**
   * Only when served by `server/server.mjs`: the name of the house and what the visitor may do in it. Whoever comes with a link has no
   * user: `shared` says which designs they see, the first one on opening it, and brings those that are saved.
   */
  session?: { house: string; permission: Permission; id?: string; outside?: Correction[]; about?: { version: string; notes: string; docs: string; source: string }; news?: { version: string; changes: string[]; entry: string; before: string }; me?: { name: string; admin: boolean; units?: string }; houses?: { id: string; name: string; permission: Permission }[]; shared?: { space: SpaceId; id: string; variant?: unknown }[] };
}

export { DATA };

/** Whoever can only view the home, with a link or with their user, looks and does not touch: nothing is chosen, moved or changed, not even to try it */
export const VIEW_ONLY = DATA.session?.permission === 'view';
/** Whoever only decorates changes the layouts, and sees nothing of the building work mode */
export const DECORATES = DATA.session?.permission === 'decorate';
/** Whoever sees the plans that are drafts. Without a server there are none. */
export const SEES_DRAFTS = DATA.session?.permission === 'save' || DATA.session?.permission === 'admin';
export const DEMO = !!DATA.demo;
/** Designs cannot be saved, and nothing offers to */
export const NO_SAVE = VIEW_ONLY || DEMO;
