import * as THREE from 'three';
import { urlOf } from './own-images';
import { ON_CEILING, flatShape } from './fitting';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { reface } from './finish';
import { builderOf } from './furniture';
import { Piece } from './fixtures';
import type { Furniture } from './types';

const [WIDTH, HEIGHT] = [264, 200];
const doneOnes = new Map<string, string>();
let pendingOnes: { key: string; m: Furniture; img: HTMLImageElement; failures: number }[] = [];
interface Studio { render: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; floor: THREE.Mesh; wall: THREE.Mesh }
let studio: Studio | null = null;
let running = false;
/** Times a thumbnail is attempted */
const ATTEMPTS = 3;
/** Far from the house, so that its light and lamps do not affect it */
const FAR_AWAY = 100;

function mountStudio(canvas?: HTMLCanvasElement): Studio {
  const render = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !canvas });
  render.setSize(WIDTH, HEIGHT, false);
  // The browser drops the oldest 3D canvases if too many are open: the next portrait sets up another
  render.domElement.addEventListener('webglcontextlost', () => {
    if (studio?.render === render) studio = null;
  });
  render.shadowMap.enabled = true;
  render.shadowMap.type = THREE.PCFShadowMap;
  render.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#efe9e0');
  scene.environment = new THREE.PMREMGenerator(render).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  const light = new THREE.DirectionalLight('#fff4e2', 2.4);
  light.position.set(FAR_AWAY - 2.5, 4.5, 3.5);
  light.target.position.set(FAR_AWAY, 0, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.02;
  Object.assign(light.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.18 }));
  for (const o of [floor, wall]) {
    o.position.x = FAR_AWAY;
    o.receiveShadow = true;
  }
  scene.add(light, light.target, floor, wall);
  return { render, scene, camera: new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.1, 60), floor, wall };
}

/** Puts a piece in the studio, with the camera looking at it */
function pose({ scene, camera, floor, wall }: Studio, m: Furniture) {
  // Of a strip of light, only a piece: whole, it would be a hair
  if (m.type === 'wall-strip' || (m.type === 'ceiling-fitting' && m.design === 'strip')) m = { ...m, size: m.size.map((n) => Math.min(n, 0.25)) as Furniture['size'] };
  const [w, d, h] = m.size;
  const p = new Piece(w, d);
  builderOf(m)!(p, m, h);
  reface(p.g, m);
  const side = m.mirror ? -1 : 1;
  p.g.scale.x = side;
  p.g.position.set(FAR_AWAY - (side * w) / 2, 0, -d / 2);
  scene.add(p.g);
  const picture = m.type === 'picture' || m.type === 'blind' || m.type === 'wall-strip';
  // What is set into the ceiling is seen from below
  const above = m.type === 'ceiling-fitting';
  floor.visible = !picture && !above && m.type !== 'pendant' && m.type !== 'island-hood' && m.type !== 'ceiling-fan' && m.type !== 'projection-screen' && !ON_CEILING.has(m.type);
  wall.visible = picture;
  wall.position.z = -d / 2;
  const box = new THREE.Box3().setFromObject(p.g);
  const center = box.getCenter(new THREE.Vector3());
  const dir = above ? new THREE.Vector3(0.5, -0.8, 1) : picture ? new THREE.Vector3(0.25, 0.1, 1) : new THREE.Vector3(0.75, flatShape(m) ? 1.1 : 0.55, 1);
  const dims = box.getSize(new THREE.Vector3());
  const radius = dims.length() / 2;
  camera.position.copy(center).addScaledVector(dir.normalize(), (radius * 0.94) / Math.sin(THREE.MathUtils.degToRad(12)));
  camera.lookAt(center);
  const clear = () => {
    scene.remove(p.g);
    p.g.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  };
  return { center, dims, radius, clear, onFloor: floor.visible };
}

/** Image of a piece and what it really takes up (width, depth and height). `scale` enlarges the image. */
export function portray(m: Furniture, scale = 1): { url: string; box: number[] } {
  if (studio?.render.getContext().isContextLost()) studio = null;
  studio ??= mountStudio();
  const { render, scene, camera } = studio;
  render.setPixelRatio(scale);
  const { dims, clear } = pose(studio, m);
  render.render(scene, camera);
  clear();
  const url = render.domElement.toDataURL('image/jpeg', 0.85);
  // Without a canvas the image comes out black: not valid
  if (render.getContext().isContextLost()) throw new Error('The thumbnail canvas has been lost');
  return { url, box: [dims.x, dims.z, dims.y] };
}

/** A piece that can be turned by dragging, in `canvas`. What it gives back changes the piece. */
export function turntable(canvas: HTMLCanvasElement) {
  const stand = mountStudio(canvas);
  const { render, scene, camera } = stand;
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  let [clear, shown] = [() => {}, ''];
  const draw = () => render.render(scene, camera);
  const fit = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    render.setPixelRatio(Math.min(devicePixelRatio, 2));
    render.setSize(w, h, false);
    // In a tall and narrow space, the piece still has to fit across
    camera.zoom = Math.min(1, w / h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  orbit.addEventListener('change', draw);
  new ResizeObserver(fit).observe(canvas);
  // The image of a picture arrives later than the picture
  THREE.DefaultLoadingManager.onLoad = draw;
  canvas.addEventListener('keydown', (e) => {
    const [side, up] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if (!side && !up) return;
    e.preventDefault();
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
    s.theta += side * 0.2;
    s.phi = THREE.MathUtils.clamp(s.phi + up * 0.2, 0.05, orbit.maxPolarAngle - 0.01);
    camera.position.setFromSpherical(s).add(orbit.target);
    orbit.update();
  });
  return (m: Furniture) => {
    const key = JSON.stringify(m);
    // The same one, painted again: it stays as it had been turned
    if (key === shown) return fit();
    clear();
    [clear, shown] = [() => {}, ''];
    const { center, radius, onFloor, clear: remove } = pose(stand, m);
    clear = remove;
    shown = key;
    orbit.target.copy(center);
    orbit.maxPolarAngle = onFloor ? Math.PI / 2 : Math.PI;
    [orbit.minDistance, orbit.maxDistance] = [radius * 2, radius * 8];
    orbit.update();
    fit();
  };
}

/** How often to check whether a panel with pending images has been opened */
export const LOOK = 250;
/** Whether it is in an open panel, even if the image itself is still hidden */
export const isVisible = (img: HTMLImageElement) => !img.closest('[hidden]:not(img)');

function doWork() {
  // Lists are rebuilt often: what is no longer on the page is not drawn
  pendingOnes = pendingOnes.filter((x) => x.img.isConnected);
  running = !!pendingOnes.length;
  if (!running) return;
  // Only what is being seen: drawing them all on load would keep the page busy
  const i = pendingOnes.findIndex((x) => isVisible(x.img));
  if (i < 0) return void setTimeout(doWork, LOOK);
  const [t] = pendingOnes.splice(i, 1);
  let wait = 12;
  try {
    if (!doneOnes.has(t.key)) doneOnes.set(t.key, portray(t.m).url);
    t.img.src = doneOnes.get(t.key)!;
    t.img.hidden = false;
  } catch (err) {
    // One failing does not leave the others without an image
    console.error(err);
    if (++t.failures < ATTEMPTS) pendingOnes.push(t);
    wait = 400;
  }
  setTimeout(doWork, wait);
}

/** Small image of an item. Drawn when there is a free moment; until then it stays hidden. */
export function thumbnailOf(m: Furniture): HTMLImageElement {
  const img = document.createElement('img');
  img.alt = '';
  const { id: _i, name: _n, room: _e, center: _c, turn: _g, y: _y, image, ...rest } = m;
  const key = JSON.stringify(rest);
  const list = (image ? urlOf(image as string) : undefined) ?? doneOnes.get(key);
  if (image && m.lozenge) img.className = 'lozenge';
  if (list) img.src = list;
  else {
    img.hidden = true;
    pendingOnes.push({ key, m, img, failures: 0 });
    if (!running) {
      running = true;
      setTimeout(doWork, 60);
    }
  }
  return img;
}
