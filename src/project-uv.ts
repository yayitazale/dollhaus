import * as THREE from 'three';

/**
 * Gives a loose piece the UVs in metres that patterned materials expect. Each face takes the two
 * measurements that form it, and the grain goes along the longer one.
 */
export function projectOnto(o: THREE.Mesh) {
  const g = o.geometry as THREE.BufferGeometry;
  g.computeBoundingBox();
  const t = g.boundingBox!.getSize(new THREE.Vector3()).toArray();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  // Each board starts at another point of the pattern, so that they do not all look the same
  const [du, dv] = [o.position.x * 0.37 + o.position.y * 0.73 + o.position.z * 0.19, (o.position.x + o.position.y + o.position.z) * 1.7];
  for (let i = 0; i < p.count; i++) {
    const from = [p.getX(i), p.getY(i), p.getZ(i)];
    const towards = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
    const face = towards.indexOf(Math.max(...towards));
    const [a, b] = [0, 1, 2].filter((k) => k !== face).sort((x, y) => t[y] - t[x]);
    uv[2 * i] = from[a] + du;
    uv[2 * i + 1] = from[b] + dv;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
