import * as THREE from 'three';

/** How the front of a cupboard or an appliance moves: hinged on a side (as seen from the front), on its lower or upper edge, or pulled out */
export type Motion = 'left' | 'right' | 'down' | 'up' | 'out';
/** What a front that opens keeps in `userData.leaf`. Its group is at its hinge, on the front plane. */
export interface Leaf {
  move: Motion;
  /** Width and height of the front, in metres */
  w: number;
  h: number;
  /** Lower edge, from the origin of its item */
  y0: number;
  /** All the way open: a quarter of a turn or, if pulled out, metres */
  full: number;
  /** Where it is when closed */
  rest: number;
}

export const QUARTER = Math.PI / 2;
/** Name of the fronts that open: `mergeMeshes` leaves alone what has a name */
export const LEAF = 'leaf';
/** Name of what is kept inside, which is only drawn while something is open */
export const KEPT = 'kept';
export const leafOf = (o: THREE.Object3D) => o.userData.leaf as Leaf | undefined;

/** The fronts of an item, always in the same order */
export function leavesIn(item: THREE.Object3D): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  item.traverse((o) => void (leafOf(o) && all.push(o)));
  return all;
}

/** All the fronts of a house by their key: their item and which one of its fronts they are */
export function frontsOf(house: { fixtures: THREE.Object3D; furniture: THREE.Object3D }): Map<string, THREE.Object3D> {
  return new Map([...house.fixtures.children, ...house.furniture.children].flatMap((g) => leavesIn(g).map((o, i) => [`${g.name}/${i}`, o] as const)));
}
/** The item a front belongs to */
export const ownerOf = (key: string) => key.slice(0, key.lastIndexOf('/'));

/** Puts a front at a given opening, in radians or metres */
export function setLeaf(o: THREE.Object3D, by: number) {
  const { move, rest } = leafOf(o)!;
  if (move === 'out') o.position.z = rest + by;
  else if (move === 'left') o.rotation.y = -by;
  else if (move === 'right') o.rotation.y = by;
  else o.rotation.x = move === 'down' ? by : -by;
  o.userData.open = by > 0;
  showKept(o, by > 0);
  const item = o.parent!;
  showKept(item, item.children.some((q) => q.userData.open));
}
const showKept = (o: THREE.Object3D, yes: boolean) => {
  for (const q of o.children) if (q.name === KEPT) q.visible = yes;
};

export const leafDefinition = (move: Motion, w: number, h: number, y0: number, z: number, reach: number): Leaf => ({ move, w, h, y0, full: move === 'out' ? reach : QUARTER, rest: z });
