import * as THREE from 'three';
import type { Piece } from './fixtures';
import type { Rect } from './types';

export type P3 = [number, number, number];

/** Bent rod that goes smoothly through several points */
export function rod(p: Piece, material: THREE.Material, points: P3[], r: number, closed = false) {
  const path = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), closed, 'centripetal');
  return p.add(new THREE.TubeGeometry(path, points.length * 8, r, 10, closed), material);
}

/** Straight stretches of tube with their corners rounded */
export function tube(p: Piece, material: THREE.Material, points: P3[], r: number, bend: number) {
  const v = points.map((q) => new THREE.Vector3(...q));
  const towards = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b.clone().sub(a).setLength(Math.min(bend, a.distanceTo(b) / 2)));
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = v[0];
  for (let i = 1; i < v.length; i++) {
    const last = i === v.length - 1;
    const to = last ? v[i] : towards(v[i], v[i - 1]);
    if (from.distanceTo(to) > 1e-4) path.add(new THREE.LineCurve3(from, to));
    if (last) break;
    from = towards(v[i], v[i + 1]);
    path.add(new THREE.QuadraticBezierCurve3(to, v[i], from));
  }
  p.add(new THREE.TubeGeometry(path, points.length * 20, r, 12), material);
}

/** Flat board with the outline of a rounded shape, seen from above. `n` is 2 for an ellipse and more for a squarer one. */
export function board(p: Piece, material: THREE.Material, [x0, z0, x1, z1]: Rect, y0: number, y1: number, n: number, edge = 0.006) {
  const s = new THREE.Shape();
  const [a, b] = [(x1 - x0) / 2, (z1 - z0) / 2];
  const at = (k: number, l: number) => Math.sign(k) * Math.abs(k) ** (2 / n) * l;
  for (let i = 0; i < 72; i++) s[i ? 'lineTo' : 'moveTo'](at(Math.cos((i / 36) * Math.PI), a), at(Math.sin((i / 36) * Math.PI), b));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 3 });
  g.rotateX(Math.PI / 2);
  return p.add(g, material, (x0 + x1) / 2, y1 - edge, (z0 + z1) / 2);
}

/** Bent board between two heights, from side to side, with its middle further back */
export function bentSlat(p: Piece, material: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number, curve: number, thick = 0.012) {
  const s = new THREE.Shape();
  const c = (x0 + x1) / 2;
  s.moveTo(x0, z);
  s.quadraticCurveTo(c, z - 2 * curve, x1, z);
  s.lineTo(x1, z + thick);
  s.quadraticCurveTo(c, z - 2 * curve + thick, x0, z + thick);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 14 });
  g.rotateX(Math.PI / 2);
  p.add(g, material, 0, y1, 0);
}

/** The same outline, as [radius, y], with its corners made into a curve */
export function curved(outline: [number, number][], n = 28): [number, number][] {
  const path = new THREE.CatmullRomCurve3(outline.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  return path.getSpacedPoints(n).map((q) => [Math.max(0, q.x), q.y]);
}

/** Round shape given by its outline from the axis, as [radius, y]. Going up, it is seen from outside; going down, from inside. */
export function turnedShape(p: Piece, material: THREE.Material, x: number, z: number, outline: [number, number][]) {
  return p.add(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 40), material, x, 0, z);
}
