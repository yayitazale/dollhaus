import * as THREE from 'three';
import { MATERIAL } from './material-catalog';
import { M } from './fixtures';
import { createMaterial } from './materials';
import { projectOnto } from './project-uv';
import type { Furniture } from './types';

/** Items whose main colour is of a hard material: wood, stone or lacquer */
export const FINISHABLE = new Set([
  'table', 'coffee-table', 'round-table', 'drawer-table', 'nightstand', 'desk', 'tv-unit', 'panelled-unit', 'dresser', 'bookcase', 'built-in-bookcase',
  'wall-shelving', 'wall-shelves', 'bed', 'tall-cabinet', 'shoe-cabinet',
]);

const FIXTURES = new Set<THREE.Material>(Object.values(M));

/** Puts the chosen material (`finish`) on the parts of an item that carry its main colour */
export function reface(g: THREE.Object3D, m: Furniture) {
  const whichOne = m.finish && FINISHABLE.has(m.type) ? MATERIAL.get(m.finish) : undefined;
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
