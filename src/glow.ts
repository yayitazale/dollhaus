import * as THREE from 'three';
import { t } from './i18n';
import type { LightLook } from './types';

/** Usual whites, from the warmest to the coolest */
export const WHITES: { name: string; color: string }[] = [
  { name: t('Candle light'), color: '#ffb876' },
  { name: t('Warm white'), color: '#ffd5a3' },
  { name: t('Neutral white'), color: '#ffe6c9' },
  { name: t('Cool white'), color: '#e6f3ff' },
];
/** Between which brightnesses a light goes. 1 is how it comes. */
export const LEVELS: [number, number] = [0.05, 2];

/** The colour and the brightness of a light that make sense, or nothing if none does */
export function cleanLook(x: unknown): LightLook | undefined {
  const { color, level } = (x && typeof x === 'object' ? x : {}) as LightLook;
  const r: LightLook = {
    ...(typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) && { color: color.toLowerCase() }),
    ...(typeof level === 'number' && level >= LEVELS[0] && level <= LEVELS[1] && { level }),
  };
  return Object.keys(r).length ? r : undefined;
}

const tint = new THREE.Color();
/** Turns on or off what glows in a lamp, in the colour its light has been given */
export function shine(materials: THREE.MeshStandardMaterial[], on: boolean, { color, level = 1 }: LightLook) {
  for (const m of materials) {
    // As a number, so that a copy of the material keeps it
    m.userData.ownGlow ??= m.emissive.getHex();
    m.emissive.setHex(m.userData.ownGlow as number);
    if (color) m.emissive.multiply(tint.set(color));
    // The eye sees half the light as more than half
    m.emissiveIntensity = on ? ((m.userData.brightness as number | undefined) ?? 1.5) * level ** 0.6 : 0;
  }
}
