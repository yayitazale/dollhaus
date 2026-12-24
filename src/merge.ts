import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Mirrored triangles look inwards: this turns them round */
function faceOut(g: THREE.BufferGeometry) {
  if (g.index) {
    const i = g.index.array;
    for (let k = 0; k < i.length; k += 3) [i[k], i[k + 2]] = [i[k + 2], i[k]];
    return;
  }
  for (const a of Object.values(g.attributes))
    for (let k = 0; k < a.count; k += 3)
      for (let c = 0; c < a.itemSize; c++) {
        const first = a.getComponent(k, c);
        a.setComponent(k, c, a.getComponent(k + 2, c));
        a.setComponent(k + 2, c, first);
      }
}

/**
 * Merges into one mesh the pieces of an item that share material, to send far fewer draws to the graphics card.
 * It leaves alone what has a name, which is what moves or is looked up, and what is transparent, which is sorted by distance.
 */
export function mergeMeshes(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const reversed = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  const lookTowards = (o: THREE.Object3D) => {
    if (!o.visible || (o !== root && o.name)) return;
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !o.children.length && !Array.isArray(o.material) && o.material.visible && !o.material.transparent) {
      const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, Object.keys(o.geometry.attributes).sort()].join();
      groups.set(k, [...(groups.get(k) ?? []), o]);
    }
    o.children.forEach(lookTowards);
  };
  lookTowards(root);
  for (const meshList of groups.values()) {
    if (meshList.length < 2) continue;
    const withIndexOf = meshList.every((m) => m.geometry.index);
    const joint = mergeGeometries(meshList.map((m) => {
      const g = withIndexOf || !m.geometry.index ? m.geometry.clone() : m.geometry.toNonIndexed();
      g.morphAttributes = {};
      const matrix = new THREE.Matrix4().multiplyMatrices(reversed, m.matrixWorld);
      g.applyMatrix4(matrix);
      if (matrix.determinant() < 0) faceOut(g);
      return g;
    }));
    if (!joint) continue;
    const m = new THREE.Mesh(joint, meshList[0].material);
    m.castShadow = meshList[0].castShadow;
    m.receiveShadow = meshList[0].receiveShadow;
    m.renderOrder = meshList[0].renderOrder;
    for (const q of meshList) q.removeFromParent();
    root.add(m);
  }
}
