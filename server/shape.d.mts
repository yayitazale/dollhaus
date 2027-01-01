import type { Furniture } from '../src/types';

/** A part of the shape of a piece, as it is written or, from `resolved`, with its measurements worked out. See `docs/catalogue.md`. */
export interface Part {
  form: 'box' | 'cylinder' | 'ball' | 'panel' | 'tube' | 'cabinet' | 'door';
  paint?: string;
  surface?: 'matt' | 'satin' | 'gloss' | 'metal';
  light?: boolean;
  down?: boolean;
  led?: 'under' | 'inside';
  x?: [number, number];
  y?: [number, number];
  z?: [number, number];
  points?: [number, number, number][];
  radius?: number;
  bend?: number;
  round?: number;
  axis?: 'x' | 'y' | 'z';
  taper?: [number, number];
  face?: 'front' | 'top' | 'side';
  outline?: [number, number][];
  shelves?: number;
  thick?: number;
  holds?: 'nothing' | 'crockery' | 'boxes' | 'clothes' | 'bathroom';
  opens?: 'left' | 'right' | 'up' | 'down' | 'out' | 'slide-left' | 'slide-right';
  parts?: Part[];
}
export type Shape = Part[];
export const FORMS: Part['form'][];
export const OPENS: NonNullable<Part['opens']>[];
export const MATERIALS: string[];
export const SURFACES: string[];
export const COLOR_FIELDS: string[];
export function measure(x: unknown, size: Furniture['size']): number;
export function resolved(shape: unknown, size: Furniture['size']): (Part & { where: string; parts?: Part[] })[];
export function slideRoom(q: Part, size: Furniture['size']): number;
export function shapeFaults(p: unknown): string[];
export function isLopsided(shape: unknown, size: Furniture['size']): boolean;
export function shapeLed(shape: unknown): Part['led'];
export function shines(shape: unknown): boolean;
