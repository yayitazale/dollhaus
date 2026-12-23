import * as THREE from 'three';

/** Plain materials already made, so as not to repeat them */
export const cache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, roughness = 0.7, metalness = 0) {
  const k = `${color}|${roughness}|${metalness}`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return cache.get(k)!;
}

/** Shade or strip that lights up: the intensity is applied when the lamp is turned on */
export function gloss(color: string, brightness: number) {
  const k = `${color}|light${brightness}`;
  if (!cache.has(k)) {
    const l = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0 });
    l.userData.brightness = brightness;
    cache.set(k, l);
  }
  return cache.get(k)!;
}
/** Texture drawn on a canvas */
export function drawing(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
