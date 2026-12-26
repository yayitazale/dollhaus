import * as THREE from 'three';
import { noteShadows, ATLAS_ROWS, ATLAS_COLUMNS, LAMP_FAR, LAMP_SPREAD, LAMP_NEAR, withShadow, effects, spotlightOf } from './shading';

export type Quality = 'auto' | 'light' | 'high';
const KEY = 'dollhaus:quality';
/** Quality is remembered in this browser; without storage, it lasts as long as the page */
export function savedQuality(): Quality {
  try {
    const c = localStorage.getItem(KEY);
    if (c === 'light' || c === 'high') return c;
  } catch { /* Automatic suits everyone */ }
  return 'auto';
}
export function rememberQuality(c: Quality) {
  try {
    localStorage.setItem(KEY, c);
  } catch { /* Same as when reading */ }
}

/** Scene layers: what casts contact shadow and what casts shadow from the lamps */
const SOLID_LAYER = 1;
const LID_LAYER = 2;
/** Apparent radius of the sun, slightly larger than the real one so that the penumbra shows */
const SUN_DISC = THREE.MathUtils.degToRad(0.45);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Milliseconds per frame beyond which the view stutters, and how many in a row are checked */
const SLOW = 25;
const STREAK = 12;
/** Milliseconds a pass may take with a still image without being noticed when moving again */
const SLOW_PASS = 90;

/**
 * What this device can take, for automatic quality: 3 everything, 2 no contact shadows when moving, 1 light and 0 light with fewer pixels.
 * It belongs to the device and not to the space on show, so it is kept when going from the home to the garage.
 */
let hold = matchMedia('(pointer: coarse)').matches ? 2 : 3;
let withoutTile: boolean | null = null;
/** Name of the graphics card, or of what stands in for it */
function tileName(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  let name = String(gl.getParameter(gl.RENDERER));
  // Chrome does not say it there; Firefox does, and warns if asked the other way
  if (/^webkit/i.test(name)) {
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    if (e) name = String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL));
  }
  return name;
}

const FULL = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const DEPTH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D depth;
uniform mat4 inverse;
uniform vec2 texel;
vec3 pointAt(vec2 uv) {
  vec4 p = inverse * vec4(vec3(uv, textureLod(depth, uv, 0.0).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`;

/** Ground-truth ambient occlusion (GTAO): how much sky the surroundings hide from each point */
const OCCLUSION = /* glsl */ `
${DEPTH}
uniform float noise;
uniform float perMetre;
uniform float radius;
void main() {
  if (textureLod(depth, vUv, 0.0).r >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 p = pointAt(vUv);
  // Of each pair of neighbours, the one on the same surface counts
  vec3 d1 = pointAt(vUv + vec2(texel.x, 0.0)) - p, i1 = p - pointAt(vUv - vec2(texel.x, 0.0));
  vec3 d2 = pointAt(vUv + vec2(0.0, texel.y)) - p, i2 = p - pointAt(vUv - vec2(0.0, texel.y));
  vec3 n = normalize(cross(abs(d1.z) < abs(i1.z) ? d1 : i1, abs(d2.z) < abs(i2.z) ? d2 : i2));
  vec3 v = normalize(-p);
  p += n * 0.004 * -p.z * 0.25;
  float pix = clamp(radius * perMetre / -p.z, 6.0, 220.0);
  float az = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + noise);
  float az2 = fract(az * 7.13 + noise * 3.7);
  float plus = 0.0;
  for (int c = 0; c < CUTS; c++) {
    float phi = (float(c) + az) * 3.14159265 / float(CUTS);
    vec2 w = vec2(cos(phi), sin(phi));
    vec3 dir = vec3(w, 0.0);
    vec3 horizonDir = dir - dot(dir, v) * v;
    vec3 axis = normalize(cross(dir, v));
    vec3 np = n - axis * dot(n, axis);
    float len = length(np);
    float g = sign(dot(horizonDir, np)) * acos(clamp(dot(np, v) / max(len, 1e-4), -1.0, 1.0));
    vec2 h = vec2(-1.0);
    for (int s = 0; s < STEPS; s++) {
      float t = (float(s) + az2) / float(STEPS);
      vec2 o = w * texel * (1.0 + t * t * pix);
      for (int k = 0; k < 2; k++) {
        vec3 q = pointAt(vUv + (k == 0 ? -o : o)) - p;
        float l = length(q);
        float weight = clamp(1.6 - 1.6 * l / radius, 0.0, 1.0);
        float ch = mix(-1.0, dot(q / max(l, 1e-4), v), weight);
        if (k == 0) h.x = max(h.x, ch); else h.y = max(h.y, ch);
      }
    }
    float h0 = g + max(-acos(h.x) - g, -1.5707963);
    float h1 = g + min(acos(h.y) - g, 1.5707963);
    plus += len * 0.25 * ((-cos(2.0 * h0 - g) + cos(g) + 2.0 * h0 * sin(g)) + (-cos(2.0 * h1 - g) + cos(g) + 2.0 * h1 * sin(g)));
  }
  gl_FragColor = vec4(clamp(plus / float(CUTS), 0.0, 1.0));
}
`;

const SMOOTHING = /* glsl */ `
${DEPTH}
uniform sampler2D occlusion;
void main() {
  float z = pointAt(vUv).z;
  float plus = 0.0, total = 0.0;
  for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) {
    vec2 q = vUv + (vec2(i, j) + 0.5) * texel;
    float w = max(1e-3, 1.0 - abs(pointAt(q).z - z) / (0.02 * -z + 0.01));
    plus += textureLod(occlusion, q, 0.0).r * w;
    total += w;
  }
  gl_FragColor = vec4(plus / total);
}
`;

/** Averaged in light and not in pixel value, so that penumbras come out like real ones */
const SUM = /* glsl */ `
varying vec2 vUv;
uniform sampler2D image;
void main() { gl_FragColor = vec4(pow(texture2D(image, vUv).rgb, vec3(2.2)), 1.0); }
`;
const HALF = /* glsl */ `
varying vec2 vUv;
uniform sampler2D image;
uniform sampler2D first;
uniform float part;
void main() {
  vec4 s = texture2D(image, vUv);
  vec3 c = mix(pow(texture2D(first, vUv).rgb, vec3(2.2)), s.rgb / s.a, part);
  float r = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)) + (r - 0.5) / 255.0, 1.0);
}
`;

const passX = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });

/** What contact shadows need, at a scale of the image */
const plans = (scale: number) => ({
  scale,
  depth: new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }),
  rawMesh: new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false }),
  plain: new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false }),
});

/**
 * Contact shadows, lamp shadows and an image that is refined when still.
 * When moving it paints once per frame; when still, passes are averaged with the sun, the framing and the noise slightly shifted.
 */
export class Realism {
  /** How much of the house is seen: with the walls cut, up to that height */
  cut: number | null = null;
  private canvas = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flatShape = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  /** For the still image, and at half size for the moving one */
  private fine = plans(1);
  private coarse = plans(0.5);
  private plus = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private atlas: THREE.WebGLRenderTarget | null = null;
  private copyOf = new THREE.FramebufferTexture(1, 1);
  private first = new THREE.FramebufferTexture(1, 1);
  private u = {
    depth: { value: null as THREE.Texture | null },
    inverse: { value: new THREE.Matrix4() },
    texel: { value: new THREE.Vector2() },
    noise: { value: 0 },
    perMetre: { value: 1 },
    radius: { value: 1 },
    occlusion: { value: null as THREE.Texture | null },
  };
  private occlusionPass = passX(OCCLUSION, this.u, { defines: { CUTS: 3, STEPS: 6 } });
  private coarseOcclusionPass = passX(OCCLUSION, this.u, { defines: { CUTS: 2, STEPS: 4 } });
  private smoothPass = passX(SMOOTHING, this.u);
  private sumPass = passX(SUM, { image: { value: this.copyOf } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private meanPass = passX(HALF, { image: { value: this.plus.texture }, first: { value: this.first }, part: { value: 0 } });
  /** Lit lamps whose shadow has to be redone, by row */
  private toDo = new Map<number, THREE.Object3D | undefined>();
  private litOnes = new Map<number, THREE.Object3D | undefined>();
  private sample = 0;
  private viewMode: Quality = 'auto';
  /** On a phone or tablet it refines less */
  private readonly touch = matchMedia('(pointer: coarse)').matches;
  private times: number[] = [];
  /** Pass the graphics card has not finished yet, and since when */
  private ongoing: { notice: WebGLSync; start: number } | null = null;
  private slowOnes = 0;
  /** Quality has been lowered to keep it smooth */
  onLower: () => void = () => {};

  constructor(private render: THREE.WebGLRenderer, private scene: THREE.Scene, private sun: THREE.DirectionalLight) {
    this.canvas.frustumCulled = false;
    if (withoutTile === null) {
      const name = tileName(render.getContext());
      withoutTile = /llvmpipe|softpipe|swiftshader|software|basic render/i.test(name);
      // An integrated card struggles when moving, but when still it can handle everything
      if (withoutTile) hold = 0;
      else if (/intel/i.test(name) && !/arc/i.test(name)) hold = Math.min(hold, 2);
    }
  }

  get quality() {
    return this.viewMode;
  }
  set quality(c: Quality) {
    this.viewMode = c;
    this.times = [];
    this.slowOnes = 0;
    this.expire();
  }
  get withoutTile() {
    return !!withoutTile;
  }
  get light() {
    return this.viewMode === 'light' || (this.viewMode === 'auto' && hold < 2);
  }
  /** Whether there are contact shadows when moving too */
  private get nimble() {
    return this.viewMode === 'high' || (this.viewMode === 'auto' && hold > 2);
  }
  /** Image pixels per screen point */
  get density() {
    if (this.viewMode === 'auto' && !hold) return withoutTile ? 0.75 : Math.min(devicePixelRatio, 1);
    return Math.min(devicePixelRatio, this.light ? 1.5 : 2);
  }
  /** Passes averaged with a still image */
  get passes() {
    return this.light ? 0 : this.viewMode === 'high' ? 48 : this.touch ? 16 : 32;
  }
  private lower(a: number) {
    if (this.viewMode !== 'auto' || hold <= a) return;
    hold = a;
    this.times = [];
    this.expire();
    this.onLower();
  }

  /** Has the shaders of the passes compiled, so that nobody waits for them when used */
  prepare() {
    const from = (destination: THREE.WebGLRenderTarget | null, ...materials: THREE.Material[]) => {
      this.render.setRenderTarget(destination);
      for (const m of materials) {
        this.canvas.material = m;
        this.render.compile(this.canvas, this.flatShape);
      }
    };
    from(this.fine.rawMesh, this.occlusionPass, this.coarseOcclusionPass, this.smoothPass, this.sumPass);
    from(null, this.meanPass);
  }

  /** Separates in layers what is solid and, of that, what blocks lamp light. Called when the house or its furniture change. */
  markAs(root: THREE.Object3D, hideOnes: THREE.Object3D[]) {
    const set = (layer: number) => (o: THREE.Object3D) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = [o.material].flat()[0] as THREE.Material;
      if (!m.transparent && m.visible && m.colorWrite) o.layers.enable(layer);
    };
    root.traverse(set(SOLID_LAYER));
    for (const g of hideOnes) g.traverse(set(LID_LAYER));
  }

  /** Which lamps are on. The lamp itself does not block its light. */
  lamps(list: { row: number; owner?: THREE.Object3D }[]) {
    this.litOnes = new Map(list.filter((l) => l.row < ATLAS_ROWS * ATLAS_COLUMNS).map((l) => [l.row, l.owner]));
    this.expire();
  }

  /** Something has moved: lamp shadows are redone little by little */
  expire() {
    this.toDo = this.light ? new Map() : new Map(this.litOnes);
    if (this.light) withShadow.clear();
  }

  /** Paints the view as it is. This is what happens when moving. */
  paint(camera: THREE.PerspectiveCamera) {
    if (this.sample) this.render.shadowMap.needsUpdate = true;
    this.sample = 0;
    this.lampShadows(this.nimble ? 2 : 1);
    this.pass(camera, !this.light && this.nimble, 0);
  }

  /** The time each frame takes when moving decides what the device can do */
  measure(ms: number) {
    this.times.push(ms);
    if (this.times.length < STREAK) return;
    // The median, so that a single one does not count
    const middle = this.times.sort((a, b) => a - b)[STREAK / 2];
    this.times = [];
    if (middle > SLOW) this.lower(hold - 1);
  }

  /** Whether the graphics card has finished the last pass. No other is sent before: it would queue, and the whole page would wait for it. */
  free() {
    if (!this.ongoing) return true;
    const gl = this.render.getContext() as WebGL2RenderingContext;
    const { notice, start } = this.ongoing;
    if (gl.clientWaitSync(notice, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(notice);
    this.ongoing = null;
    this.slowOnes = performance.now() - start > SLOW_PASS ? this.slowOnes + 1 : 0;
    if (this.slowOnes > 2) this.lower(1);
    return true;
  }
  private notifyWhenDone(start: number) {
    const gl = this.render.getContext() as WebGL2RenderingContext;
    const notice = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (notice) this.ongoing = { notice, start };
  }

  /** One more pass if the previous one has finished. Returns whether any are left. */
  follow(camera: THREE.PerspectiveCamera): boolean {
    if (!this.free()) return true;
    const start = performance.now();
    const missing = this.refine(camera);
    if (missing) this.notifyWhenDone(start);
    return missing;
  }

  /** Adds a pass to the still image. Returns whether any are left. */
  refine(camera: THREE.PerspectiveCamera, total = this.passes): boolean {
    if (this.sample >= total) return false;
    if (this.toDo.size) {
      this.lampShadows(4);
      this.pass(camera, !this.light && this.nimble, 0);
      return true;
    }
    const { render, sun } = this;
    const dims = render.getDrawingBufferSize(new THREE.Vector2());
    if (!this.sample) this.begin(dims);
    const i = this.sample++;
    // Points spread evenly over the sun's disc and the pixel
    const [r, a] = [Math.sqrt((i + 0.5) / total), i * GOLDEN];
    const before = sun.position.clone();
    const towards = before.clone().sub(sun.target.position);
    const side = new THREE.Vector3(0, 1, 0).cross(towards).normalize();
    const height = towards.clone().cross(side).normalize();
    const k = towards.length() * SUN_DISC * r;
    sun.position.addScaledVector(side, Math.cos(a) * k).addScaledVector(height, Math.sin(a) * k);
    if (sun.intensity > 0) render.shadowMap.needsUpdate = true;
    // The part of the view that is painted, if it is not all of it, moved by less than a pixel
    const part = camera.view?.enabled ? { ...camera.view } : null;
    const { fullWidth, fullHeight, offsetX, offsetY, width, height: tall } = part ?? { fullWidth: dims.x, fullHeight: dims.y, offsetX: 0, offsetY: 0, width: dims.x, height: dims.y };
    const [px, py] = [width / dims.x, tall / dims.y];
    camera.setViewOffset(fullWidth, fullHeight, offsetX + (((i * 0.7548776662) % 1) - 0.5) * px, offsetY + (((i * 0.5698402909) % 1) - 0.5) * py, width, tall);
    this.pass(camera, true, i, true);
    if (part) camera.setViewOffset(fullWidth, fullHeight, offsetX, offsetY, width, tall);
    else camera.clearViewOffset();
    sun.position.copy(before);
    render.copyFramebufferToTexture(this.copyOf);
    render.autoClear = false;
    this.cover(this.sumPass, this.plus);
    render.autoClear = true;
    // The first passes are still grainy: they are blended with the starting image
    this.meanPass.uniforms.part.value = THREE.MathUtils.smoothstep(this.sample, 0, Math.min(10, total));
    this.cover(this.meanPass, null);
    return this.sample < total;
  }

  /** In one go, a finished image: for photos and gallery */
  finished(camera: THREE.PerspectiveCamera, passes: number) {
    this.paint(camera);
    if (this.light) return;
    while (this.refine(camera, passes));
    this.render.shadowMap.needsUpdate = true;
    this.sample = 0;
  }

  /** The materials of the passes are not released: this way the next space finds their shaders ready */
  release() {
    for (const { depth, rawMesh, plain } of [this.fine, this.coarse]) for (const r of [depth, rawMesh, plain]) r.dispose();
    this.plus.dispose();
    this.atlas?.dispose();
    for (const t of [this.copyOf, this.first, this.canvas.geometry]) t.dispose();
    withShadow.clear();
    effects.shadows.value = null;
  }

  private begin(dims: THREE.Vector2) {
    if (this.copyOf.image.width !== dims.x || this.copyOf.image.height !== dims.y) {
      for (const t of [this.copyOf, this.first]) {
        t.dispose();
        t.image.width = dims.x;
        t.image.height = dims.y;
        t.needsUpdate = true;
      }
      this.plus.setSize(dims.x, dims.y);
    }
    this.firstImage();
    const { render } = this;
    const color = render.getClearColor(new THREE.Color());
    const alpha = render.getClearAlpha();
    render.setRenderTarget(this.plus);
    render.setClearColor(0, 0);
    render.clear();
    render.setRenderTarget(null);
    render.setClearColor(color, alpha);
  }

  /** The browser does not keep what was painted from one frame to the next: it is painted again as a starting point */
  private firstImage() {
    this.pass(this.last!, !this.light && this.nimble, 0);
    this.render.copyFramebufferToTexture(this.first);
  }
  private last: THREE.PerspectiveCamera | null = null;

  private cover(m: THREE.Material, destination: THREE.WebGLRenderTarget | null) {
    this.canvas.material = m;
    this.render.setRenderTarget(destination);
    this.render.render(this.canvas, this.flatShape);
    this.render.setRenderTarget(null);
  }

  private pass(camera: THREE.PerspectiveCamera, contact: boolean, passX: number, reflections = false) {
    this.last = camera;
    // Without reflections it is the moving image, and half size is enough
    const p = reflections ? this.fine : this.coarse;
    if (contact) this.occlude(camera, (passX * 0.618033989) % 1, p);
    effects.contact.value = contact ? 1 : 0;
    effects.occlusion.value = contact ? p.plain.texture : null;
    effects.depth.value = contact ? p.depth.depthTexture : null;
    effects.previous.value = reflections ? this.first : null;
    effects.reflections.value = reflections ? 1 : 0;
    effects.projection.value.copy(camera.projectionMatrix);
    effects.passX.value = passX;
    noteShadows();
    this.render.render(this.scene, camera);
    // Catalogue thumbnails share materials and are painted separately
    effects.contact.value = effects.reflections.value = 0;
    effects.occlusion.value = effects.depth.value = effects.previous.value = null;
  }

  /** Only what is solid and only its depth */
  private onlyDepth(camera: THREE.PerspectiveCamera, layer: number, destination: THREE.WebGLRenderTarget) {
    const { scene, render } = this;
    const { background } = scene;
    const { mask } = camera.layers;
    scene.background = null;
    scene.overrideMaterial = this.solid;
    camera.layers.set(layer);
    render.setRenderTarget(destination);
    render.render(scene, camera);
    render.setRenderTarget(null);
    camera.layers.mask = mask;
    scene.overrideMaterial = null;
    scene.background = background;
  }

  private occlude(camera: THREE.PerspectiveCamera, noise: number, p: ReturnType<typeof plans>) {
    const screen = this.render.getDrawingBufferSize(new THREE.Vector2());
    const dims = screen.clone().multiplyScalar(p.scale).ceil();
    if (p.depth.width !== dims.x || p.depth.height !== dims.y) for (const r of [p.depth, p.rawMesh, p.plain]) r.setSize(dims.x, dims.y);
    this.solid.clippingPlanes = this.cut === null ? null : [new THREE.Plane(new THREE.Vector3(0, -1, 0), this.cut)];
    this.onlyDepth(camera, SOLID_LAYER, p.depth);
    this.u.depth.value = p.depth.depthTexture;
    this.u.occlusion.value = p.rawMesh.texture;
    this.u.inverse.value.copy(camera.projectionMatrixInverse);
    this.u.texel.value.set(1 / dims.x, 1 / dims.y);
    this.u.noise.value = noise;
    this.u.perMetre.value = (camera.projectionMatrix.elements[5] * dims.y) / 2;
    this.cover(p === this.fine ? this.occlusionPass : this.coarseOcclusionPass, p.rawMesh);
    this.cover(this.smoothPass, p.plain);
    effects.screen.value.copy(screen);
  }

  private eye = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(LAMP_SPREAD)), 1, LAMP_NEAR, LAMP_FAR);
  /** What each lamp sees when looking at the floor is what it lights; the rest is in shadow */
  private lampShadows(howMany: number) {
    if (!this.toDo.size) return;
    if (!this.atlas) {
      const t = this.touch ? 320 : 512;
      this.atlas = new THREE.WebGLRenderTarget(ATLAS_COLUMNS * t, ATLAS_ROWS * t, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
      this.atlas.scissorTest = true;
      effects.shadows.value = this.atlas.depthTexture;
    }
    const t = this.atlas.width / ATLAS_COLUMNS;
    this.solid.clippingPlanes = null;
    for (const [row, owner] of [...this.toDo].slice(0, howMany)) {
      this.toDo.delete(row);
      const at = spotlightOf(row);
      if (!at) continue;
      this.eye.position.copy(at);
      this.eye.up.set(0, 0, -1);
      this.eye.lookAt(at.x, at.y - 1, at.z);
      const [x, y] = [(row % ATLAS_COLUMNS) * t, Math.floor(row / ATLAS_COLUMNS) * t];
      this.atlas.viewport.set(x, y, t, t);
      this.atlas.scissor.set(x, y, t, t);
      const visible = owner?.visible;
      if (owner) owner.visible = false;
      this.onlyDepth(this.eye, LID_LAYER, this.atlas);
      if (owner) owner.visible = visible!;
      withShadow.add(row);
    }
  }
}
