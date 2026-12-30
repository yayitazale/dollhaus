import * as THREE from 'three';

/**
 * How the front of a cupboard or an appliance moves: hinged on a side (as seen from the front), on its lower or upper edge, pulled out, or sliding
 * along its rail. Of a shower, also along a curved rail, around its middle, or gathered at one end, as a curtain.
 */
export type Motion = 'left' | 'right' | 'down' | 'up' | 'out' | 'slide-left' | 'slide-right' | 'round-left' | 'round-right' | 'gather-left' | 'gather-right';
/** What a front that opens keeps in `userData.leaf`. Its group is at its hinge, on the front plane. */
export interface Leaf {
  move: Motion;
  /** Width and height of the front, in metres */
  w: number;
  h: number;
  /** Lower edge, from the origin of its item */
  y0: number;
  /** All the way open: a quarter of a turn or, if it is pulled out or slides, metres. Along a curve, its angle; of a curtain, how much of it is gathered, up to 1. */
  full: number;
  /** Where it is when closed: its front plane or, if it slides, its left edge */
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

export const slides = (move: Motion) => move === 'slide-left' || move === 'slide-right';
/** Whether it opens without leaving its place, so that nothing gets in its way */
export const staysIn = (move: Motion) => slides(move) || /^(round|gather)/.test(move);
/** What a front covers when it is closed, from the left end of its item */
export function covered(o: THREE.Object3D): [number, number] {
  const { move, rest, w } = leafOf(o)!;
  const x = slides(move) ? rest : move === 'right' ? o.position.x - w : o.position.x;
  return [x, x + w];
}
/** Whether two sliding doors of an item cannot be open at once: they would swap places or end up in the same one */
export function crossed(a: THREE.Object3D, b: THREE.Object3D) {
  const [p, q] = [leafOf(a)!, leafOf(b)!];
  if (a === b || a.parent !== b.parent || !slides(p.move) || !slides(q.move)) return false;
  // The stretch of rail that each one uses, from closed to open. Closed they already overlap a little.
  const [[a0, a1], [b0, b1]] = [p, q].map((l) => [l.rest - (l.move === 'slide-left' ? l.full : 0), l.rest + l.w + (l.move === 'slide-right' ? l.full : 0)]);
  return Math.min(a1, b1) - Math.max(a0, b0) > Math.min(p.w, q.w) * 0.4 && p.y0 < q.y0 + q.h && q.y0 < p.y0 + p.h;
}

/** Puts a front at a given opening, in radians or metres */
export function setLeaf(o: THREE.Object3D, by: number) {
  const { move, rest } = leafOf(o)!;
  if (slides(move)) o.position.x = rest + (move === 'slide-left' ? -by : by);
  else if (move === 'out') o.position.z = rest + by;
  else if (move === 'gather-left' || move === 'gather-right') o.scale.x = 1 - by;
  else if (move === 'left' || move === 'round-left') o.rotation.y = -by;
  else if (move === 'right' || move === 'round-right') o.rotation.y = by;
  else o.rotation.x = move === 'down' ? by : -by;
  o.userData.open = by > 0;
  showKept(o, by > 0);
  const item = o.parent!;
  showKept(item, item.children.some((q) => q.userData.open));
}
const showKept = (o: THREE.Object3D, yes: boolean) => {
  for (const q of o.children) if (q.name === KEPT) q.visible = yes;
};

export const leafDefinition = (move: Motion, w: number, h: number, y0: number, x: number, z: number, reach: number): Leaf => ({
  move, w, h, y0, full: move === 'out' || staysIn(move) ? reach : QUARTER, rest: slides(move) ? x : z,
});
