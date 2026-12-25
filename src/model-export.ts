import { t } from './i18n';
import * as THREE from 'three';
import type { House } from './house';
import { KEPT } from './leaves';

/** The house without ceilings as a .glb, which Blender, SketchUp or a phone viewer can open. One group per item. */
export async function toGlb(house: House, name: (id: string) => string): Promise<Blob> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const cleanedOnes = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const clean = (m: THREE.Material) => {
    if (!cleanedOnes.has(m)) {
      const n = (m as THREE.MeshStandardMaterial).clone();
      n.userData = {};
      n.bumpMap = null;
      n.clippingPlanes = null;
      cleanedOnes.set(m, n);
    }
    return cleanedOnes.get(m)!;
  };
  house.root.updateMatrixWorld(true);
  const duplicate = (from: THREE.Object3D, a: THREE.Object3D, exceptFor: THREE.Object3D[] = []) => {
    for (const o of from.children) {
      if (exceptFor.includes(o) || (o.name === KEPT && !o.visible)) continue;
      if (o instanceof THREE.Mesh) {
        const ms = [o.material].flat() as THREE.Material[];
        // Painted shadows, invisible walls and tap zones are left out
        if (!ms.every((m) => m instanceof THREE.MeshStandardMaterial)) continue;
        const q = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? ms.map(clean) : clean(ms[0]));
        o.matrixWorld.decompose(q.position, q.quaternion, q.scale);
        a.add(q);
      }
      duplicate(o, a, exceptFor);
    }
  };
  const root = new THREE.Group();
  root.name = t('House');
  const part = (n: string, from: THREE.Object3D, exceptFor: THREE.Object3D[] = []) => {
    const g = new THREE.Group();
    g.name = n;
    duplicate(from, g, exceptFor);
    root.add(g);
  };
  part(t('Structure'), house.root, [house.ceilings, house.fixtures, house.furniture, house.hanging, house.points, house.roof]);
  // Apart, to hide it and see inside
  if (house.roof.children.length) part(t('Roof'), house.roof);
  part(t('Kitchen, bathrooms and wardrobes'), house.fixtures);
  for (const g of [...house.furniture.children, ...house.hanging.children]) part(name(g.name), g);
  const r = (await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: false })) as ArrayBuffer;
  for (const m of cleanedOnes.values()) m.dispose();
  return new Blob([r], { type: 'model/gltf-binary' });
}
