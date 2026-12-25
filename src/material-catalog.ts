import { LANG, t } from './i18n';
import { DATA } from './data';
import { M } from './fixtures';
import { SPACES, type Space } from './spaces';
import { elongated } from './materials';
import { suits } from './surfaces';
import type { MaterialDef, Fixture, Material, Surface } from './types';

/** Kind under which the materials already in the house come up */
export const FROM_HOUSE = t('The ones in the house');
const BUILT_IN = DATA.materials;

/** Floors, tiles and bricks in the house today, to put them in another room. Not paint: that is a colour. */
function ofHouse(): Material[] {
  const seenOnes = new Set(BUILT_IN.map((m) => m.id));
  const r: Material[] = [];
  for (const e of Object.values(SPACES) as Space[])
    for (const [id, { name, ...def }] of Object.entries(e.style.materials)) {
      if (!name || seenOnes.has(id)) continue;
      seenOnes.add(id);
      r.push({ id, name, kind: FROM_HOUSE, appliesTo: ['floor', 'wall'], def });
    }
  return r;
}
export const MATERIALS: Material[] = [...BUILT_IN, ...ofHouse()];
export const MATERIAL = new Map(MATERIALS.map((m) => [m.id, m]));

/** Everything whose material can be changed: the surfaces, the skirting boards, and the doors and windows */
export type Covering = Surface | Joinery;
type Joinery = 'skirting' | 'doors' | 'windows';
export const isJoinery = (s: Covering): s is Joinery => s === 'skirting' || s === 'doors' || s === 'windows';
export const COVERINGS: [Covering, string][] = [['floor', t('Floor')], ['wall', t('Walls')], ['skirting', t('Skirting')], ['doors', t('Doors')], ['windows', t('Windows')], ['worktop', t('Worktop')], ['fronts', t('Fronts')]];

/** Fixtures with a worktop or fronts that can be changed */
const WITH: Record<'worktop' | 'fronts', Set<string>> = {
  worktop: new Set(['base-units']),
  fronts: new Set(['base-units', 'wall-units', 'fridge', 'built-in-fridge', 'pantry-cupboard', 'pantry', 'wardrobe', 'modular-wardrobe', 'door-wardrobe', 'oven-tower', 'washbasin', 'wall-hung-basin']),
};
/** Rooms with a worktop or fronts */
export const withPiece = (s: 'worktop' | 'fronts', fixtures: Fixture[]) => [...new Set(fixtures.filter((e) => WITH[s].has(e.type)).map((e) => e.room))];

/** What the worktop or the fronts of a room are like today: those of its first piece */
export function currentPiece(s: 'worktop' | 'fronts', fixtures: Fixture[], room: string): MaterialDef {
  const e = fixtures.find((q) => q.room === room && WITH[s].has(q.type));
  const from = s === 'worktop' ? (e?.worktop === 'white' ? M.porcelain : M.worktop) : e?.type === 'washbasin' ? M[e.item as 'oak' | 'terracotta'] : e?.type === 'pantry' ? M.lightOak : e?.type === 'wall-hung-basin' ? M.wood : M.white;
  return { type: 'plain', color: e?.type === 'modular-wardrobe' ? (e.color as string) : `#${from.color.getHexString()}`, roughness: 0.5 };
}

/** Materials that can go on each */
export const materialsFor = (s: Covering) => MATERIALS.filter((m) => (isJoinery(s) ? suits(m, s) : m.appliesTo.includes(s)));

/** Colours on offer, depending on the material */
export const colorsOf = (d: MaterialDef, s: Covering | 'item') => (d.type === 'wood' || d.type === 'veneer' ? DATA.finishes.woods : d.type === 'carpet' ? (DATA.finishes.carpets ?? DATA.finishes.stones) : d.type === 'plain' && s !== 'item' && isJoinery(s) ? (DATA.finishes.joinery ?? DATA.finishes.walls) : s === 'wall' || s === 'fronts' ? DATA.finishes.walls : DATA.finishes.stones);

/** Turns that can be noticed. A square tile has only straight and diagonal; a plain one, none. */
export function turnList(d: MaterialDef, s: Covering): number[] {
  // Along each board
  if (isJoinery(s)) return [];
  if (d.type === 'veneer') return [0, 90];
  if (d.type === 'wood') return s === 'worktop' || s === 'fronts' ? [0, 90] : [0, 90, 45];
  if (d.type === 'carpet' && d.pile === 'ribbed' && !d.piece) return [0, 90, 45];
  if (!d.piece) return [];
  return d.piece[0] === d.piece[1] ? [0, 45] : [0, 90, 45];
}

/** Only on floors, and with elongated pieces */
export const withHerringbone = (d: MaterialDef, s: Covering) => s === 'floor' && elongated(d);

/** Size of the plank or tile, to be read */
export function sizeLabel(d: MaterialDef) {
  const m = d.plank ?? d.piece;
  return m ? `${m.map((n) => (n * 100).toLocaleString(LANG, { maximumFractionDigits: 1 })).join(' × ')} cm` : '';
}
