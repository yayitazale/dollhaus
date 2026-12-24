import { DATA } from './data';
import type { Layout, DerivedLayout, Style, DerivedStyle, Home } from './types';

/** The spaces of the house on show */
export const SPACES: Spaces = DATA.spaces;

export type SpaceId = 'home' | 'garage';

/** Each space has its own model, finishes, furniture and variants */
export interface Space {
  id: SpaceId;
  name: string;
  /** What the web is called while in it */
  title: string;
  /** What today's state is called, unchanged */
  current: string;
  /** Day today's state is from, as 2026-12-24 */
  date?: string;
  /** It has no layout of its own yet: only the empty home can be opened */
  bare?: boolean;
  /** All of it, seen from outside */
  whole: string;
  data: Home;
  style: Style;
  layout: Layout;
  derived: DerivedStyle[];
  proposals: DerivedLayout[];
}

/** Every house has a home; the garage is optional */
export type Spaces = { home: Space; garage?: Space };
