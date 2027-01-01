import * as THREE from 'three';
import { MATERIAL } from './material-catalog';
import { M } from './fixtures';
import { createMaterial } from './materials';
import { projectOnto } from './project-uv';
import type { Furniture } from './types';

/** Items whose main colour is of a hard material: wood, stone or lacquer */
export const FINISHABLE = new Set([
  'table', 'coffee-table', 'round-table', 'drawer-table', 'nightstand', 'wall-nightstand', 'desk', 'tv-unit', 'panelled-unit', 'dresser', 'bookcase', 'built-in-bookcase',
  'wall-shelving', 'wall-shelves', 'bed', 'bar-stool', 'bar', 'drawer-unit', 'tall-cabinet', 'shoe-cabinet',
  'sideboard', 'glass-cabinet', 'wall-glass-cabinet', 'wall-tv-unit', 'coat-stand', 'wall-coat-rack', 'wardrobe', 'fitted-wardrobe', 'cot', 'changing-unit', 'toy-chest', 'play-set', 'oven',
  'kitchen-base', 'kitchen-wall', 'kitchen-tall', 'kitchen-trolley', 'vanity', 'wall-vanity', 'mirror-cabinet', 'bathroom-cabinet', 'wall-bathroom-cabinet', 'over-toilet-shelves', 'towel-ladder', 'splashback', 'folding-table', 'shelf-panel',
]);

/** Items whose main colour is of fabric or leather */
export const UPHOLSTERED = new Set(['sofa', 'sofa-module', 'modular-sofa', 'straight-sofa', 'easychair', 'armchair', 'reclined-armchair', 'pouf', 'chair', 'lounger']);

/** Chairs of a single hard material */
const WOODEN_CHAIRS = new Set(['cafe', 'slatted', 'ladder', 'windsor', 'folding']);

/** Which materials of the catalogue an item can take. Null if none: metal, or a shell of plastic. */
export function finishOf(m: Pick<Furniture, 'type' | 'shape'> & { design?: unknown; integrated?: unknown; shell?: unknown; model?: unknown; takes?: unknown }): 'item' | 'upholstery' | null {
  // A piece with its own shape may say it; if not, it is what its type takes
  if (m.shape && m.takes) return m.takes === 'item' || m.takes === 'upholstery' ? m.takes : null;
  // Behind the fronts of a kitchen, it takes the same materials as them
  if (m.integrated) return 'item';
  if (m.type === 'bed' && m.design === 'upholstered') return 'upholstery';
  if (m.type === 'bed' && m.design === 'steel') return null;
  if (m.type === 'chair' && WOODEN_CHAIRS.has(m.design as string)) return 'item';
  // Plastic and steel only change colour
  if (m.design === 'stacking' || m.design === 'bistro') return null;
  if ((m.type === 'chair' && m.design === 'shell') || (m.type === 'table' && m.design === 'tube')) return null;
  if (m.type === 'drawer-unit' && m.design === 'filing') return null;
  if (m.type === 'office-chair' && m.design && !m.model) return 'upholstery';
  if (UPHOLSTERED.has(m.type)) return m.shell || m.model ? null : 'upholstery';
  return FINISHABLE.has(m.type) ? 'item' : null;
}
/** The chosen material, if it is one of those the item can take */
const chosenOf = (m: Furniture) => {
  const x = m.finish ? MATERIAL.get(m.finish) : undefined;
  const kind = finishOf(m);
  return x && kind && x.appliesTo.includes(kind) ? x : undefined;
};

const FIXTURES = new Set<THREE.Material>(Object.values(M));

/** Puts the chosen material (`finish`) on the parts of an item that carry its main colour */
export function reface(g: THREE.Object3D, m: Furniture) {
  const whichOne = chosenOf(m);
  if (!whichOne || !m.color) return;
  const newItem = createMaterial({ ...whichOne.def, color: m.color }, 'piece');
  const color = new THREE.Color(m.color).getHex();
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    const { material } = o;
    // Metal and fixed colours, such as a black handle, are not the colour of the item even if they match
    if (FIXTURES.has(material) || material.metalness || material.transparent || material.color.getHex() !== color) return;
    o.material = newItem;
    if (newItem.map) projectOnto(o);
  });
}
