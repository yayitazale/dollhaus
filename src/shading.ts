import * as THREE from 'three';
import { ANGLES, CELL, lightBeyond, REACHES, type Spotlight, type DayMap } from './lights';

/** Spotlights the shading allows at once */
export const MAXIMUM = 40;
/** And with the light quality, since each one is reckoned at every point of the image */
export const FEWER = 24;
const DAY_LIMIT = 1.1;
/** Each spotlight has a tile, in a common map, with what it sees when looking at the floor */
export const ATLAS_COLUMNS = 8;
export const ATLAS_ROWS = 6;
/** Tangent of half the angle it covers */
export const LAMP_SPREAD = 2.4;
export const LAMP_NEAR = 0.04;
export const LAMP_FAR = 6;
/** Radius of the lamp, which is what softens its shadows */
const LAMP_RADIUS = 0.09;

/** The light of one floor: what comes in through its windows and its lamps */
const lightOfFloor = () => ({
  spotlightAt: { value: Array.from({ length: MAXIMUM }, () => new THREE.Vector4()) },
  spotlightColor: { value: Array.from({ length: MAXIMUM }, () => new THREE.Vector4()) },
  /** Half of a strip, from its middle, and how far each one reaches, squared */
  spotlightHalf: { value: Array.from({ length: MAXIMUM }, () => new THREE.Vector4()) },
  spotlights: { value: 0 },
  silhouettes: { value: null as THREE.DataTexture | null },
  rows: { value: 1 },
  day: { value: null as THREE.DataTexture | null },
  dayBox: { value: new THREE.Vector4() },
  /** Maps one on top of another: the whole floor and, where there is daylight, one for each room */
  dayLayers: { value: 1 },
  spotlightZone: { value: new Array<number>(MAXIMUM).fill(0) },
  /** Height of the floor in the scene */
  storey: { value: 0 },
  /** How far under it is still indoors */
  foot: { value: 0 },
});
export type FloorLight = ReturnType<typeof lightOfFloor>;

const u = {
  ...lightOfFloor(),
  /** Minimum daylight left inside the house */
  minDay: { value: 0.1 },
  /** Contact shadows of the view being painted */
  occlusion: { value: null as THREE.Texture | null },
  screen: { value: new THREE.Vector2(1, 1) },
  contact: { value: 0 },
  depth: { value: null as THREE.Texture | null },
  /** The image reflections come from, and whether there are any */
  previous: { value: null as THREE.Texture | null },
  reflections: { value: 0 },
  projection: { value: new THREE.Matrix4() },
  shadows: { value: null as THREE.Texture | null },
  /** Pass number, so that randomness changes from one to the next */
  passX: { value: 0 },
};
/** What `Realism` sets on each pass */
export const effects = u;
/** Rows whose shadow is already drawn */
export const withShadow = new Set<number>();
let litRows: number[] = [];
/** Where the lit spotlight of that row is */
export function spotlightOf(row: number): THREE.Vector3 | null {
  const v = u.spotlightAt.value[litRows.indexOf(row)];
  return v ? new THREE.Vector3(v.x, v.y, v.z) : null;
}
/** Called before each pass: the decimal part of the zone says whether the spotlight has a shadow */
export function noteShadows() {
  litRows.forEach((f, i) => (u.spotlightZone.value[i] = Math.floor(u.spotlightZone.value[i]) + (withShadow.has(f) ? 0.25 : 0)));
}

// Textures are read with `textureLod`: inside a loop, working out the level of detail makes the Windows compiler unroll it, which takes very long
const SHARED = /* glsl */ `
varying vec3 vHouse;
uniform vec4 spotlightAt[${MAXIMUM}];
uniform vec4 spotlightColor[${MAXIMUM}];
uniform vec4 spotlightHalf[${MAXIMUM}];
uniform float spotlightZone[${MAXIMUM}];
uniform int spotlights;
uniform sampler2D silhouettes;
uniform float rows;
uniform sampler2D day;
uniform vec4 dayBox;
uniform float foot;
uniform float dayLayers;
#ifdef OWN_LIGHT
varying float vRoom;
#endif
uniform float minDay;
uniform sampler2D occlusion;
uniform vec2 screen;
uniform float contact;
uniform highp sampler2D shadows;
uniform float passX;
uniform sampler2D depth;
uniform sampler2D previous;
uniform float reflections;
uniform mat4 projection;

/** Daylight at a point of the map, in one of its layers */
float dayIn(vec2 uv, float layer) {
  float edge = 0.5 * dayLayers / float(textureSize(day, 0).y);
  return textureLod(day, vec2(uv.x, dayLayers > 1.5 ? (layer + clamp(uv.y, edge, 1.0 - edge)) / dayLayers : uv.y), 0.0).r;
}
/** Two random numbers per pixel, spread evenly over the passes */
vec2 random() {
  vec3 p = fract(vec3(gl_FragCoord.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.xx + p.yz) * p.zy + passX * vec2(0.7548776662, 0.5698402909));
}
float depthAt(vec2 uv) {
  float d = textureLod(depth, uv, 0.0).r * 2.0 - 1.0;
  return -projection[3][2] / (d + projection[2][2]);
}
/** What is reflected, looked up in the image of the previous pass. Alpha is how far to trust it. */
vec4 reflection(vec3 p, vec3 n, vec3 v, float coarseness) {
  // Where it bounces, deflected at random by how rough it is; averaging passes smooths it
  vec2 z = random();
  float a = 6.2831853 * z.x, b = z.y;
  float g = coarseness * coarseness;
  // Without the tail of the distribution, which would only add grain
  float t2 = 0.6 * g * g * b / (1.0 - 0.8 * b);
  vec3 side = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 h = normalize(n + (side * cos(a) + cross(n, side) * sin(a)) * sqrt(t2));
  vec3 r = reflect(-v, h);
  if (dot(r, n) < 0.02 || r.z > 0.6) return vec4(0.0);
  float texel = 0.05 + 0.05 * b;
  float l = 0.03 + 0.04 * b;
  vec3 q0 = p + n * 0.01;
  for (int i = 0; i < 28; i++) {
    vec3 q = q0 + r * l;
    if (q.z > -0.1) break;
    vec4 c = projection * vec4(q, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    vec2 e = min(uv, 1.0 - uv);
    if (min(e.x, e.y) < 0.0) break;
    float inFront = depthAt(uv) - q.z;
    if (inFront > 0.0 && inFront < texel * 1.6 + 0.04) {
      // The hit is refined between the last two steps
      float l0 = l - texel, l1 = l;
      for (int k = 0; k < 4; k++) {
        float m = 0.5 * (l0 + l1);
        vec3 w = q0 + r * m;
        vec4 d = projection * vec4(w, 1.0);
        if (depthAt(d.xy / d.w * 0.5 + 0.5) > w.z) l1 = m; else l0 = m;
      }
      c = projection * vec4(q0 + r * l1, 1.0);
      uv = c.xy / c.w * 0.5 + 0.5;
      e = min(uv, 1.0 - uv);
      vec3 color = pow(textureLod(previous, uv, 0.0).rgb, vec3(2.2)) / max(toneMappingExposure, 0.1);
      return vec4(color, smoothstep(0.0, 0.08, min(e.x, e.y)) * (1.0 - smoothstep(0.2, 0.6, r.z)));
    }
    l += texel;
    texel *= 1.13;
  }
  return vec4(0.0);
}

float blockerHeight(vec2 t, float row) {
  vec2 picture = vec2(mod(row, ${ATLAS_COLUMNS}.0), floor(row / ${ATLAS_COLUMNS}.0));
  float z = textureLod(shadows, (picture + clamp(vec2(0.5 + 0.5 * t.x, 0.5 - 0.5 * t.y), 0.002, 0.998)) / vec2(${ATLAS_COLUMNS}.0, ${ATLAS_ROWS}.0), 0.0).r;
  return ${(LAMP_NEAR * LAMP_FAR).toFixed(4)} / (${LAMP_FAR.toFixed(1)} - z * ${(LAMP_FAR - LAMP_NEAR).toFixed(4)});
}
/** Part of the lamp seen from a point. \`r\`: from the lamp to the point. The farther away what blocks it is, the softer the shadow. */
float lampVisible(vec3 r, float row) {
  float h = -r.y;
  if (h < 0.08) return 1.0;
  vec2 t = r.xz / (h * ${LAMP_SPREAD.toFixed(2)});
  float rim = max(abs(t.x), abs(t.y));
  if (rim > 0.99) return 1.0;
  float turn = 6.2831853 * random().x;
  const float R = ${(LAMP_RADIUS / LAMP_SPREAD).toFixed(4)};
  float marginBox = 0.015 + 0.01 * h;
  float query = R * (1.0 / max(0.25, h * 0.35) - 1.0 / h);
  float plus = 0.0, n = 0.0;
  for (int k = 0; k < 5; k++) {
    float a = turn + float(k) * 2.3999632;
    float q = blockerHeight(t + vec2(cos(a), sin(a)) * sqrt((float(k) + 0.5) / 5.0) * query, row);
    if (q < h - marginBox) { plus += q; n++; }
  }
  if (n < 0.5) return 1.0;
  float width = clamp(R * (n / plus - 1.0 / h), 0.002, 0.2);
  float passes = 0.0;
  for (int k = 0; k < 8; k++) {
    float a = turn + float(k) * 2.3999632;
    passes += step(h - marginBox, blockerHeight(t + vec2(cos(a), sin(a)) * sqrt((float(k) + 0.5) / 8.0) * width, row));
  }
  return mix(passes / 8.0, 1.0, smoothstep(0.85, 0.99, rim));
}
`;

/** Skylight is spread according to what comes in through the windows, and lamps do not go through walls. */
const LIGHT = /* glsl */ `
vec3 houseNormal = inverseTransformDirection(geometryNormal, viewMatrix);
vec2 here = vHouse.xz + houseNormal.xz * 0.12;
vec2 dayUv = (here - dayBox.xy) * dayBox.zw;
bool onMap = all(greaterThan(dayUv, vec2(0.0))) && all(lessThan(dayUv, vec2(1.0)));
ivec2 cell = ivec2(clamp(dayUv, 0.0, 0.999) * vec2(textureSize(day, 0)) / vec2(1.0, dayLayers));
float zoneHere = onMap ? floor(texelFetch(day, cell, 0).g + 0.5) : 0.0;
float layer = 0.0;
#ifdef OWN_LIGHT
// A wall knows which room it is seen from. -1: from outside.
if (abs(vRoom) > 0.5) zoneHere = layer = max(0.0, floor(vRoom + 0.5));
if (vRoom < -0.5) onMap = false;
#endif
float dayShare = onMap && vHouse.y > -foot - 0.04 ? max(minDay, dayIn(dayUv, layer)) : 1.0;
// Indoors, light comes from where there is more: faces towards the window are brighter than the others
if (zoneHere > 0.5 && vHouse.y > -foot - 0.04) {
  vec2 center = dayUv + houseNormal.xz * 0.2 * dayBox.zw;
  vec2 farOff = 0.35 * dayBox.zw;
  vec4 sides = vec4(dayIn(center + vec2(farOff.x, 0.0), layer), dayIn(center - vec2(farOff.x, 0.0), layer), dayIn(center + vec2(0.0, farOff.y), layer), dayIn(center - vec2(0.0, farOff.y), layer));
#ifdef OWN_LIGHT
  // Where the room is at its minimum there is no such side: a wall would only be darker around its own doors
  sides = max(sides, vec4(minDay));
#endif
  vec2 slope = vec2(sides.x - sides.y, sides.z - sides.w) / (dot(sides, vec4(0.25)) + 0.05);
  dayShare *= 1.0 + clamp(dot(houseNormal.xz, slope) * 0.9, -0.4, 0.45);
}
irradiance *= dayShare;
radiance *= dayShare;
for (int i = 0; i < ${MAXIMUM}; i++) {
  if (i >= spotlights) break;
  vec3 towards = spotlightAt[i].xyz - vHouse;
  float reach2 = spotlightHalf[i].w;
  float weight = 0.0;
  float half2 = dot(spotlightHalf[i].xyz, spotlightHalf[i].xyz);
  if (half2 > 0.0) {
    // A strip: from its nearest point, and with what comes from all along it
    float l = sqrt(half2);
    vec3 axis = spotlightHalf[i].xyz / l;
    float s = -dot(towards, axis);
    float d = sqrt(max(0.0, dot(towards, towards) - s * s) + 0.25);
    weight = (atan((l - s) / d) + atan((l + s) / d)) / (2.0 * l * d);
    towards += axis * clamp(s, -l, l);
  }
  float d2 = dot(towards, towards);
  if (d2 > reach2) continue;
  if (half2 <= 0.0) weight = 1.0 / (d2 + 0.25);
  vec2 p = vHouse.xz + houseNormal.xz * 0.05 - spotlightAt[i].xz;
  float wall = 1.0 / textureLod(silhouettes, vec2(atan(p.y, p.x) / 6.2831853 + 0.5, (spotlightColor[i].w + 0.5) / rows), 0.0).r;
  float arrives = 1.0 - smoothstep(0.0, 0.05, length(p) - wall);
  if (arrives <= 0.0) continue;
  vec3 dir = towards / sqrt(max(d2, 1e-6));
  float edgeLine = 1.0 - d2 / reach2;
  float cone = mix(1.0, smoothstep(0.0, 0.7, dir.y), spotlightAt[i].w);
  vec3 color = spotlightColor[i].rgb * arrives * edgeLine * edgeLine;
  IncidentLight spotlight;
  if (fract(spotlightZone[i]) > 0.1) cone *= lampVisible(vHouse + houseNormal * 0.025 - spotlightAt[i].xyz, spotlightColor[i].w);
  spotlight.color = color * 1.22 * cone * weight;
  spotlight.direction = normalize((viewMatrix * vec4(dir, 0.0)).xyz);
  spotlight.visible = true;
  RE_Direct(spotlight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  // The bounce stays in the room of the lamp; very little reaches the others
  float theirs = abs(zoneHere - floor(spotlightZone[i])) < 0.5 || zoneHere < 0.5 ? 1.0 : 0.12;
  irradiance += color * 0.23 * theirs / (1.0 + d2 * 0.12);
}
`;

/** What the surroundings hide takes away ambient light, never direct light. On a light surface part of it comes back as bounce. */
const CONTACT = /* glsl */ `
if (contact > 0.5) {
  float free = pow(textureLod(occlusion, gl_FragCoord.xy / screen, 0.0).r, 1.35);
  vec3 c = material.diffuseColor;
  vec3 lid = max(vec3(free), ((free * (2.0404 * c - 0.3324) + (-4.7951 * c + 0.6417)) * free + (2.7552 * c + 0.6903)) * free);
  irradiance *= lid;
  radiance *= free;
  if (reflections > 0.5 && material.roughness < 0.65) {
    vec4 r = reflection(geometryPosition, geometryNormal, geometryViewDir, material.roughness);
    radiance = mix(radiance, min(r.rgb, vec3(1.5)), r.a * (1.0 - smoothstep(0.35, 0.65, material.roughness)));
  }
}
`;

/** Light for a floor that is seen from another one */
export const newFloorLight = lightOfFloor;
/** Prepares a material for the light of the house, or for that of another floor. It can be called several times. */
export function lightUp(m: THREE.Material, floor: FloorLight = u) {
  if (!(m instanceof THREE.MeshStandardMaterial) || m.userData.lighting) return;
  m.userData.lighting = true;
  const ceiling = !!m.userData.ceiling;
  // On glass, contact shadows would be those of what is behind
  const contact = !m.transparent;
  // A roof is over the rooms, but the light inside them does not reach it
  const outdoors = !!m.userData.outdoors;
  // Its geometry says which room each face belongs to
  const ownLight = !!m.userData.ownLight;
  m.customProgramCacheKey = () => `house${ceiling}${contact}${outdoors}${ownLight}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, floor);
    const own = ownLight ? '#define OWN_LIGHT\n' : '';
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `${own}#include <common>\nvarying vec3 vHouse;\nuniform float storey;${ownLight ? '\nattribute float room;\nvarying float vRoom;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvHouse = (modelMatrix * vec4(transformed, 1.0)).xyz - vec3(0.0, storey, 0.0);${ownLight ? '\nvRoom = room;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `${own}#include <common>\n${SHARED}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${outdoors ? '' : LIGHT}${contact ? CONTACT : ''}${ceiling ? 'totalEmissiveRadiance *= dayShare;' : ''}`);
  };
  m.needsUpdate = true;
}

export function putSilhouettes(data: Float32Array, rows: number, floor: FloorLight = u) {
  floor.silhouettes.value?.dispose();
  const t = new THREE.DataTexture(Uint16Array.from(data, (x) => THREE.DataUtils.toHalfFloat(x)), ANGLES, Math.max(1, rows), THREE.RedFormat, THREE.HalfFloatType);
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  floor.silhouettes.value = t;
  floor.rows.value = Math.max(1, rows);
}

/** A lit spotlight, with the row of its silhouette and the number of its zone */
export interface Lit {
  spotlight: Spotlight;
  row: number;
  zone: number;
}
/** What is written in the shading for it */
type Ray = Lit & { rgb: THREE.Color };
/**
 * No more than `most` lights. Instead of leaving some out, which would darken a room, the nearest two of a room become one,
 * with the light of both, where the stronger one was.
 */
export function gathered(list: Lit[], most: number): Ray[] {
  const r: Ray[] = list.map((l) => ({ ...l, rgb: new THREE.Color(l.spotlight.color).multiplyScalar(l.spotlight.strength) }));
  const sum = ({ rgb }: Ray) => rgb.r + rgb.g + rgb.b;
  while (r.length > most) {
    let best: { i: number; j: number; d: number } | null = null;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const [a, b] = [r[i].spotlight, r[j].spotlight];
      if (r[i].zone !== r[j].zone || a.below !== b.below || a.half || b.half) continue;
      const d = Math.hypot(...a.at.map((n, k) => n - b.at[k]));
      if (!best || d < best.d) best = { i, j, d };
    }
    if (!best) break;
    const [a, b] = [r[best.i], r[best.j]];
    const [strong, weak] = sum(a) >= sum(b) ? [a, b] : [b, a];
    const reach = Math.max(strong.spotlight.reach ?? REACHES, weak.spotlight.reach ?? REACHES);
    r[best.i] = { ...strong, spotlight: { ...strong.spotlight, reach }, rgb: strong.rgb.clone().add(weak.rgb) };
    r.splice(best.j, 1);
  }
  // Nothing else to put together: the weakest are left out
  return r.length > most ? r.sort((a, b) => sum(b) - sum(a)).slice(0, most) : r;
}

export function putSpotlights(list: Lit[], floor: FloorLight = u, most = MAXIMUM) {
  const lit = gathered(list, Math.min(most, MAXIMUM));
  floor.spotlights.value = lit.length;
  if (floor === u) litRows = lit.map((l) => l.row);
  lit.forEach(({ spotlight, row, zone, rgb }, i) => {
    floor.spotlightAt.value[i].set(...spotlight.at, spotlight.below);
    floor.spotlightHalf.value[i].set(...(spotlight.half ?? [0, 0, 0]), (spotlight.reach ?? REACHES) ** 2);
    floor.spotlightZone.value[i] = zone;
    floor.spotlightColor.value[i].set(rgb.r, rgb.g, rgb.b, row);
  });
}

export function setDay(map: DayMap, values: Float32Array, floor: FloorLight = u) {
  // Each space has its map, and they can differ in size
  // One layer for each zone number, though some may have no cells
  const layers = 1 + Math.max(0, ...(map.beyond ?? []).map((b) => b.zone));
  if (floor.day.value?.image.width !== map.width || floor.day.value.image.height !== map.height * layers) {
    floor.day.value?.dispose();
    const t = new THREE.DataTexture(new Uint16Array(values.length * 2 * layers), map.width, map.height * layers, THREE.RGFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    floor.day.value = t;
  }
  floor.dayBox.value.set(map.x0, map.z0, 1 / (map.width * CELL), 1 / (map.height * CELL));
  floor.dayLayers.value = layers;
  floor.foot.value = map.foot ?? 0;
  const pixels = floor.day.value.image.data as Uint16Array;
  for (let i = 0; i < values.length; i++) {
    pixels[2 * i] = THREE.DataUtils.toHalfFloat(Math.min(DAY_LIMIT, values[i]));
    pixels[2 * i + 1] = THREE.DataUtils.toHalfFloat(map.zones[i]);
  }
  for (const b of map.beyond ?? []) lightBeyond(b, values).forEach((x, i) => (pixels[2 * (b.zone * values.length + i)] = THREE.DataUtils.toHalfFloat(Math.min(DAY_LIMIT, x))));
  floor.day.value.needsUpdate = true;
}
export function dayMinimum(x: number) {
  u.minDay.value = x;
}

/** Shadow on the ground that fades away from the house, so as not to draw that of buildings that are not seen */
export function groundShade() {
  const m = new THREE.ShadowMaterial({ opacity: 0.16 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTierra;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvTierra = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTierra;').replace(/}\s*$/, `
      vec2 outside = max(max(vec2(-3.0, -2.0) - vTierra, vTierra - vec2(12.6, 9.0)), 0.0);
      gl_FragColor.a *= 1.0 - smoothstep(0.0, 3.5, length(outside));
    }`);
  };
  return m;
}
