import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { farFrom } from './draw';
import { Controls, type Handles } from './handles';
import { buildHouse, outsideLevel, putFurniture, CEILING_GLOW, type House } from './house';
import { withFixed } from './fixture-changes';
import { driving, underCeiling, fixtureName, flatShape, isShown, onShow, isOutlet, isPoint, problems, lids, wallMissing } from './fitting';
import { onGlass } from './curtains';
import { toGlb } from './model-export';
import { VIEW_ONLY } from './data';
import { prints } from './furniture';
import { isPart, isWork, openingAt, partsOf, sillMargin, tryPart, tryWall, wallParts, type Part, type WallTrial } from './parts';
import { hung as onItsNail, isPicture, leaned, leanOf, standing } from './pictures';
import { attracted, sofaOf } from './modules';
import { isEnclosure, seated } from './wet-room';
import { inRow, snapped, alongWall, nudged, withSnap, turned, turning, tryOut, type Trial } from './move';
import { findSpot, onPane, onNearbyWall, heightMargin, panePieces, pictureHeight, runsAt, wallFaces, direction } from './wall';
import { envelope, inside, inRect, planRects, openingRect, stretches } from './geometry';
import { covered, crossed, frontsOf, leafOf, ownerOf, setLeaf } from './leaves';
import { LED } from './leds';
import { freeOpening, obstaclesFor, sweptBy } from './room-to-open';
import { route } from './route';
import { BELOW } from './fixtures';
import { zoomOut, boxesOf, type Box, type Point3 } from './camera';
import { RADIUS, walk, setAside, obstacles, zoneAt } from './walk';
import { floorAt, levelOf, lifted, lowestLevel } from './levels';
import { Person } from './person';
import { shine } from './glow';
import { aperture, withDoorsClosed, blocksLight, covers, dayAt, lightsOf, dayMap, blendDay, zoneNumber, silhouettes, type Light } from './lights';
import { along, isStairs, landing, pathLength, stairsOf, type Stairs } from './stairs';
import { band, exposedRoof, Storey, type Floor, type Kept } from './storey';
import { Realism, type Quality } from './realism';
import { FEWER, lightUp, MAXIMUM, dayMinimum, setDay, putSpotlights, putSilhouettes, groundShade } from './shading';
import { towardsSun, moment, sunPosition, seasonDay, type Day } from './sun';
import { openLeaves } from './doors';
import { canOpen, canTilt, isGlazed, MIN_TURN, freeTurns, panels } from './windows';
import { ceilingAt, on, parapetOf, shellOf, skylightsOf, THICKNESS, topOf } from './roofs';
import { wallAt, wallSides } from './surfaces';
import type { Layout, Style, Opening, Furniture, Wall, Point, Rect, Home, Zone } from './types';
import { INCH } from '../server/units.mjs';
import { IMPERIAL } from './units';

/** `whole`: all the floors, on top of each other */
export type Mode = 'dollhouse' | 'plan' | 'interior' | 'whole';
const EYE_HEIGHT = 1.6;
const CUT = 1.2;
const EXPOSURE = 0.92;
/** Metres per second when walking */
const STEP = 1.3;
/** Milliseconds without changes before starting to refine the image */
const REST = 300;
/** Distance from the camera to the walker in third person, and the range it can take */
const BEHIND = 2.6;
const BEHIND_MIN = 1;
const BEHIND_MAX = 4;
/** Point of the body looked at from afar, so that all of it is seen */
const LOOK_HEIGHT = 1.15;
/** How far the camera moves aside when it has to get close to the walker */
const OVER_SHOULDER = 0.42;
/** Where you look on entering, in first and third person */
const BOB = -0.1;
const THIRD_BOB = -0.36;
/** A blind lowered beyond this blocks its balcony door */
const BLIND_COVERS = 0.25;
/** At this distance from a balcony door, the walker makes it open */
const CAN_OPEN = 1;
/** On the stairs, less than on the flat */
const CLIMB_STEP = 1.05;
/** Metres between floors when they are drawn apart */
const APART = 4.2;
const stretch = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b);
/** How much is seen of the decoration in building work */
const GHOST = 0.22;
const ghosts = new WeakMap<THREE.Material, THREE.Material>();
/** The half transparent look of a material */
function ghostOf(m: THREE.Material): THREE.Material {
  let g = ghosts.get(m);
  if (!g) {
    g = m.clone();
    delete g.userData.lighting;
    Object.assign(g, { transparent: true, opacity: m.opacity * GHOST });
    if ('color' in g && g.color instanceof THREE.Color) g.color.lerp(new THREE.Color(0.75, 0.75, 0.75), 0.55);
    ghosts.set(m, g);
  }
  return g;
}
/** Colour by the height of the sun: night, low sun and full day */
const bySun = (elevation: number, night: string, lowUnit: string, day: string) =>
  `#${new THREE.Color(night).lerp(new THREE.Color(lowUnit), stretch(elevation, -9, 0)).lerp(new THREE.Color(day), stretch(elevation, 1, 14)).getHexString()}`;

/** Sky with green hills in the background, for what is seen through the windows. */
function landscape(elevation: number) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 530);
  sky.addColorStop(0, bySun(elevation, '#0a1020', '#5b7396', '#7fa6c9'));
  sky.addColorStop(1, bySun(elevation, '#1b2438', '#f0c39c', '#e3ebee'));
  g.fillStyle = sky;
  g.fillRect(0, 0, 2048, 1024);
  const hill = (base: number, height: number, f: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 1024);
    for (let x = 0; x <= 2048; x += 8) {
      const a = (x / 2048) * Math.PI * 2;
      g.lineTo(x, base - height * (0.5 + 0.3 * Math.sin(a * f) + 0.2 * Math.sin(a * f * 2 + 1.3)));
    }
    g.lineTo(2048, 1024);
    g.fill();
  };
  hill(512, 52, 2, bySun(elevation, '#151c2a', '#a08f8c', '#a9bcc0'));
  hill(520, 38, 3, bySun(elevation, '#10161f', '#736f63', '#8c9a83'));
  hill(532, 26, 5, bySun(elevation, '#0c1118', '#585b4b', '#748068'));
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The 3D canvas and its ambient light, shared by all spaces.
 * They are kept when going from one to another, because preparing the shaders again freezes the page for several seconds.
 */
let shared: { render: THREE.WebGLRenderer; surroundings: THREE.Texture } | null = null;
function lend(canvas: HTMLCanvasElement) {
  if (shared && !shared.render.getContext().isContextLost()) {
    canvas.replaceWith(shared.render.domElement);
    return shared;
  }
  const render = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  render.shadowMap.enabled = true;
  render.shadowMap.type = THREE.PCFShadowMap;
  render.shadowMap.autoUpdate = false;
  render.localClippingEnabled = true;
  render.toneMapping = THREE.NeutralToneMapping;
  const surroundings = new THREE.PMREMGenerator(render).fromScene(new RoomEnvironment(), 0.04).texture;
  return (shared = { render, surroundings });
}

/** Stairs that can be climbed from this floor (`base` 0) or that come up to it (`base`, how far below they start) */
interface Climb {
  id: string;
  stairs: Stairs;
  long: number;
  base: number;
}
/** A door or a window, `value` how open it is and `meta` how open it is going to be */
interface Door {
  id: string;
  name: string;
  m: Wall;
  h: Opening;
  rect: Rect;
  value: number;
  meta: number;
  /** A tilt-and-turn window that is open only at the top */
  tilted?: boolean;
  /** It goes on to turn once it has closed from being tilted */
  thenTurns?: boolean;
}
/** Inside the house doors start open; those leading outside, closed */
const doorOf = (m: Wall, h: Opening): Door => {
  const open = Number(h.type === 'door' || h.type === 'gate');
  return { id: h.id, name: h.name ?? h.id, m, h, rect: openingRect(m, h), value: open, meta: open };
};
/** What goes with someone from one floor to another, halfway up or down the stairs */
export interface Passage {
  stairs: string;
  at: number;
  off: number;
  auto: 0 | 1 | -1;
  pose: Record<string, number | boolean | null>;
}

/** What a picture shows: a floor from outside, all of them together or with air between them, or a room from a point */
export type View = 'dollhouse' | 'plan' | 'whole' | 'apart' | { pos: Point; lookAt: Point };
/** Points that must be seen when looking at a floor from outside */
const aroundOf = (v: Home, top = 1.8) => v.framing.outline.flatMap(([x, z]) => [new THREE.Vector3(x, 0, z), new THREE.Vector3(x, top, z)]);

type Frame = THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
/** The box around what is chosen. What collides is also filled in red. */
function newFrame(): Frame {
  const over = { depthTest: false, transparent: true };
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry()), new THREE.LineBasicMaterial(over));
  const fill = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ ...over, color: '#ff2a1a', opacity: 0.22, depthWrite: false }));
  frame.renderOrder = fill.renderOrder = 10;
  return frame.add(fill);
}
function paintFrame(frame: Frame, wrong: boolean) {
  frame.material.color.set(wrong ? '#ff2a1a' : '#0f95a1');
  frame.children[0].visible = wrong;
}

/** Where to stand, looking which way and how much up or down */
interface Spot {
  zone: Zone;
  p: Point;
  turn: number;
  bob: number;
}

/** Radius of the ring, in pixels */
const RING = 40;
/** What the arrows of the card do with the chosen item: to one side of the screen, away or nearer, up or down */
export type Way = 'right' | 'left' | 'away' | 'near' | 'raise' | 'lower';

export class Viewer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  viewMode: Mode = 'dollhouse';
  cutaway = false;
  /** Whether the sloping roof is seen from outside: closed, as from the street, or open, to see what is under it */
  roofed = false;
  private center: THREE.Vector3;
  /** Corners that must be seen when framing from outside (terraces included) */
  private outline: THREE.Vector3[];
  private render: THREE.WebGLRenderer;
  private orbit: OrbitControls;
  private realism: Realism;
  private house!: House;
  private withFixtures = true;
  private withFurniture = true;
  private turn = 0;
  private bob = 0;
  /** Where the walker is. In first person, the camera is right there */
  private foot: Point = [0, 0];
  private inThird = false;
  private person: Person | null = null;
  /** Where the body faces, which when walking turns towards where it goes */
  private bearing = 0;
  /** Camera distance chosen, the one being taken while changing and the one that fits */
  private behind = BEHIND;
  private query = 0;
  private separates = 0;
  /** From 0, camera far and at mid height, to 1, camera close and at eye level */
  private stuck = 0;
  /** What `stuck` tends to, depending on the room behind */
  private squeeze = 0;
  /** How far the camera shifts towards a shoulder when it does not fit behind; negative, to the left one */
  private shoulder = 0;
  /** When walking by itself, how much the camera twists from the direction of travel to have room */
  private skewness = 0;
  /** Tilt it tends to when changing person */
  private bobTarget: number | null = null;
  private boxes: Box[] = [];
  private pending = true;
  private backgroundTone = new THREE.Color('#d8d2c6');
  private sky!: THREE.Texture;
  private sun = new THREE.DirectionalLight('#fff0d8', 3.2);
  private hemisphere = new THREE.HemisphereLight('#ffffff', '#efe6d8', 1.15);
  private floorShade = groundShade();
  private elevation = 90;
  /** Ambient light it tends to; when walking it gets there little by little */
  private ambience = { color: new THREE.Color('#ffffff'), hemisphere: 1.15, surroundings: 0.55 };
  canvas: HTMLCanvasElement;
  /** The canvas goes from one viewer to another: this removes this one's listeners */
  private last = new AbortController();
  private zone: Zone | null = null;
  /** How far each blind is down (0 up, 1 down) and where it is heading */
  private blinds = new Map<string, { m: Furniture; value: number; meta: number }>();
  /** The same for those that have been taken away, in case they come back */
  private knownBlinds: typeof this.blinds = new Map();
  onBlindsMove: () => void = () => {};
  /** How far each door is open (0 closed, 1 open) and where it is heading */
  readonly doors: ReadonlyMap<string, Door>;
  private listParts = () => (this.parts = new Map([...wallParts(this.home, this.original), ...partsOf(this.home)].map((m) => [m.id, m])));
  onDoorsMove: () => void = () => {};
  /** Someone tried to open a window that has no room, or one that does not open (`fixed`) */
  onOpenFail: (name: string, fixed: boolean) => void = () => {};
  /** Fronts of cupboards and appliances, by their key, and those that are not closed: `free` is how far each one can open */
  private fronts = new Map<string, THREE.Object3D>();
  private openFronts = new Map<string, { value: number; meta: number; free: number }>();
  /** A front has opened or closed, or there are others */
  onFrontsMove: () => void = () => {};
  /** Balcony doors nearby, and those that opened by themselves on approach */
  private beside = new Set<string>();
  private aloneOnes = new Set<string>();
  /** An image of another view is being made: nothing moves */
  private posing = false;
  /** Switches of the house and which ones are on */
  lights: Light[] = [];
  private litOnes = new Set<string>();
  /** If true, they all turn on at dusk and off at dawn */
  automatic = true;
  private atNight = false;
  /** The day and the minute of it that are on show */
  private hour!: [Day, number];
  onLightsChange: () => void = () => {};
  private map: ReturnType<typeof dayMap>;
  private day: Float32Array<ArrayBuffer>;
  private chosen: string | null = null;
  private frame = newFrame();
  private controlSet: Controls;
  /** Place, turn or height being tried, before release */
  private previousOne: Trial | null = null;
  /** A place, turn or height is being tried */
  onProbe: (m: Furniture) => void = () => {};
  /** With the redesign panel open, tapping a lamp chooses it instead of turning it on */
  get redesigning() {
    return this.changing;
  }
  set redesigning(yes: boolean) {
    if (yes === this.changing) return;
    const prior = this.showsRoof();
    this.changing = yes;
    this.frameIt();
    // The roof of a single floor would hide what is being changed
    if (prior !== this.showsRoof()) {
      this.raise();
      this.reframe();
    } else this.refresh();
  }
  private changing = false;
  /** Parts of the plan that can be moved, by id, and those that have been unlocked. The rest are locked. */
  private parts = new Map<string, Part>();
  readonly unlocked = new Set<string>();
  /** Whether what belongs to the building work can be moved, instead of the units of kitchens and bathrooms */
  building = false;
  /** While the building work is being changed, the decoration lets it be seen */
  private get ghosting() {
    return this.building && this.changing && !this.posing;
  }
  private ghosted = false;
  /** In building work, whether the plan view is a drawing with its dimensions instead of what is seen from above */
  drawing = false;
  get sketched() {
    return this.drawing && this.ghosting && this.viewMode === 'plan';
  }
  /** The room one is in */
  get roomId() {
    return this.zone?.id ?? null;
  }
  get chosenId() {
    return this.chosen;
  }
  /** What is being tried cannot stay there */
  get isWrong() {
    return !!this.previousOne?.problems.length || this.clashing.includes(this.chosen ?? '');
  }
  /** An item was tapped, or nothing */
  onPick: (m: Furniture | null) => void = () => {};
  /** While redesigning, a wall or its skirting board was tapped */
  onTapWall: (wall: { room: string; key: string; skirting: boolean }) => void = () => {};
  /** The plan was tapped. True if that was for something written on it, or to draw on it. */
  onTapPlan: (x: number, y: number) => boolean = () => false;
  /** In building work, a point of the floor of the plan was tapped, with nothing on it */
  onTapFloor: (at: Point) => void = () => {};
  private markedWall: { room: string; key: string } | null = null;
  /** Puts the frame around a wall, if no item has it */
  markWall(wall: { room: string; key: string } | null) {
    if (wall?.room === this.markedWall?.room && wall?.key === this.markedWall?.key) return;
    this.markedWall = wall;
    this.frameIt();
  }
  /** An item was released: those that move with their new place, or the reasons why it does not fit */
  onRelease: (movedOnes: Furniture[], problems: string[], withKeys?: boolean, walls?: WallTrial) => void = () => {};
  /** How the chosen item is being moved */
  private moving: 'drag' | 'keys' | null = null;
  get dragging() {
    return this.moving === 'drag';
  }
  /** Where to walk: forward, right and turn, from -1 to 1 */
  gait = { forward: 0, right: 0, turn: 0, hurry: false };
  /** Points still to pass when walking somewhere, and where to look on arrival */
  private path: { points: Point[]; lookAt?: Point; standing: number; stairs?: Climb } | null = null;
  private meta = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0f95a1', transparent: true, opacity: 0.85, depthWrite: false }));
  private obstacles: Rect[] = [];
  private light = EXPOSURE;
  onZoneChange: (z: Zone) => void = () => {};
  onPaint: () => void = () => {};
  /** Whether it can paint without freezing the page */
  list = false;
  onReady: () => void = () => {};
  /** Releases its own and stops painting, to make way for another viewer */
  readonly turnOff: () => void;

  /** The home with the building work of the layout on show */
  home: Home;

  /** The other floors, built the first time they are seen */
  private others: Storey[] | null = null;
  /** What joins each floor to the next, seen from outside */
  private joints: { group: THREE.Group; index: number; roof: boolean }[] = [];
  private readonly here: number;
  private ground: THREE.Mesh;
  /** How far apart the floors are drawn in the view of the whole house, from 0 to 1, and where it is heading */
  private apart = { value: 0, meta: 0 };
  private climbs: Climb[] = [];
  /** On the stairs: where, how far from the middle, whether they climb by themselves and how much is left to turn with them */
  private climb: { on: Climb; at: number; off: number; auto: 0 | 1 | -1; bend: number } | null = null;
  private leaving = false;
  /** While a picture of another floor is taken: that floor, and whether it is seen on its own from outside */
  private guest: { storey: Storey; alone: boolean } | null = null;
  /** Height of the feet over this floor */
  private rise = 0;
  /** Halfway up or down the stairs: 1 for the floor above, -1 for the one below */
  onFloor: (which: 1 | -1, passage: Passage) => void = () => {};
  /** In the view of the whole house, a floor was tapped */
  onPickFloor: (id: string) => void = () => {};

  constructor(canvas: HTMLCanvasElement, readonly original: Home, private style: Style, public layout: Layout, private readonly floors: Floor[] = []) {
    const { render, surroundings } = lend(canvas);
    this.render = render;
    canvas = this.canvas = render.domElement;
    const home = (this.home = withFixed(original, layout));
    this.here = floors.findIndex((f) => f.space.data === original);
    this.listParts();
    const { center } = home.framing;
    this.center = new THREE.Vector3(center[0], 0, center[1]);
    this.outline = aroundOf(home);
    prints.onLoad = () => this.repaint();
    const leaves = home.walls.flatMap((m) => (m.openings ?? []).map((h) => doorOf(m, h)));
    // Those of the roof belong to no wall
    for (const { id, name, rect, fixed } of skylightsOf(home)) if (!fixed) leaves.push({ id, name, rect, value: 0, meta: 0, m: { id, type: 'facade', rect }, h: { id, name, type: 'skylight', from: 0, to: 0, sill: 0, lintel: 0 } });
    this.doors = new Map(leaves.map((p) => [p.id, p]));
    this.roofed = floors.length > 1;
    this.map = dayMap(home);
    this.day = blendDay(this.map, this.map.windows.map(() => 1));
    this.listBlinds();
    this.render.toneMappingExposure = EXPOSURE;
    this.scene.environment = surroundings;
    this.scene.add(this.hemisphere, this.frame, this.meta);
    this.meta.visible = false;
    this.frame.visible = false;
    const sun = this.sun;
    sun.target.position.copy(this.center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2.5;
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
    this.scene.add(sun, sun.target);
    this.realism = new Realism(this.render, this.scene, sun);
    this.realism.onLower = () => {
      this.measure();
      if (this.house) this.giveLight();
      this.repaint();
    };
    // While the page is being used, even a menu, the image is not refined
    for (const t of ['pointerdown', 'keydown', 'wheel', 'input']) addEventListener(t, () => (this.still = performance.now()), { capture: true, passive: true, signal: this.last.signal });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), this.floorShade);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.32;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.ground = floor;

    this.controlSet = new Controls(canvas, this.dragFurniture());
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.12;
    this.orbit.minDistance = 3;
    this.orbit.maxDistance = 45;
    this.orbit.addEventListener('change', () => this.repaint());
    this.lookAround();

    this.raise();
    this.setHour(seasonDay(this.home.site, 'spring'), 720);
    // Underground only the lamps give light
    if (home.underground) this.turnOn(this.lights.map((l) => l.id), true);
    this.dollhouse();
    const size = new ResizeObserver(() => this.fit());
    size.observe(canvas.parentElement!);
    this.fit();
    let before = performance.now();
    let vivid = true;
    let inARow = 0;
    this.turnOff = () => {
      vivid = false;
      size.disconnect();
      this.orbit.dispose();
      this.sky.dispose();
      this.person?.release();
      this.controlSet.remove();
      this.realism.release();
      this.others?.forEach((o) => o.release());
      this.last.abort();
      this.house.root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      this.sun.dispose();
    };
    const loop = () => {
      if (!vivid) return;
      const now = performance.now();
      const ms = now - before;
      this.moveOn(Math.min(0.05, ms / 1000));
      before = now;
      requestAnimationFrame(loop);
      if (this.viewMode !== 'interior') this.orbit.update();
      this.animateBlinds();
      this.animateDoors();
      this.animateFronts();
      this.animateFloors();
      if (this.pending && !this.list) this.paint();
      else if (this.pending) {
        if (inARow++) this.realism.measure(ms);
        this.paint();
        this.still = now;
        this.refining = true;
      } else {
        inARow = 0;
        if (this.refining && now - this.still > REST) this.refining = this.realism.follow(this.camera);
      }
    };
    loop();
    void this.prepare();
  }

  /** Something that casts shadow has changed */
  private newShadows() {
    this.render.shadowMap.needsUpdate = true;
    this.realism.expire();
  }

  repaint() {
    this.pending = true;
  }

  /** When the last change was painted, and whether the still image needs more passes */
  private still = 0;
  refining = false;

  get quality() {
    return this.realism.quality;
  }
  set quality(c: Quality) {
    this.realism.quality = c;
    this.giveLight();
    this.measure();
    this.repaint();
  }
  /** Whether the browser draws without the graphics card */
  get withoutTile() {
    return this.realism.withoutTile;
  }

  paint() {
    this.pending = !this.list;
    if (!this.list) return this.onPaint();
    this.realism.cut = this.cut() < this.home.clearHeight ? this.cut() : null;
    this.realism.paint(this.camera);
    this.controlSet.paint(this.handles());
    this.onPaint();
  }

  private fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (!w || !h) return;
    this.measure();
    this.reframe();
    this.repaint();
  }

  /** Makes the house fit again after the space for it changes, unless the camera has been moved: then it stays where it was left */
  private reframe() {
    const { viewMode, framed } = this;
    if (viewMode === 'interior') return;
    const moved = framed && (framed.position.distanceTo(this.camera.position) > 0.001 || framed.target.distanceTo(this.orbit.target) > 0.001);
    if (!moved) this[viewMode]();
  }

  private measure() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    this.render.setPixelRatio(this.realism.density);
    this.render.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = w / h;
    this.widen();
    this.paint();
  }

  /** The canvas goes on under the redesign panel. The camera aims at the middle of what is in sight, and what is beyond is only more of the same view. */
  private widen() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    this.camera.setViewOffset(w, h, 0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
  }

  /** Whether there is a roof to show, and it can be shown in this view: that of the whole house or, with a single floor, that of the floor */
  get canRoof() {
    const all = this.floors.length > 1 ? this.floors.map((f) => f.space.data) : [this.home];
    return all.some((v) => v.pitchedRoofs?.length) && (this.floors.length > 1 ? this.viewMode === 'whole' && !this.apart.meta : this.viewMode === 'dollhouse' && !this.changing);
  }
  private showsRoof() {
    return this.viewMode === 'interior' || (this.roofed && this.canRoof && !this.guest);
  }
  putRoof(yes: boolean) {
    if (yes === this.roofed) return;
    this.roofed = yes;
    this.raise();
    // With the roof on, the house is taller
    if (this.viewMode === 'dollhouse' && this.canRoof) this.dollhouse();
  }

  private cut() {
    return this.cutaway && !(this.roofed && this.canRoof) && (this.viewMode === 'dollhouse' || this.viewMode === 'plan') ? CUT : this.home.clearHeight;
  }

  /** Changes finishes, furniture and fixtures. If only the furniture changes it does not rebuild the house. */
  dressUp(style: Style, layout: Layout) {
    const sameFixed = JSON.stringify(layout.fixtures) === JSON.stringify(this.layout.fixtures);
    // While the colour of a light is being chosen, only the light changes
    if (sameFixed && JSON.stringify(layout.glow) !== JSON.stringify(this.layout.glow) && JSON.stringify([style, layout.furniture]) === JSON.stringify([this.style, this.layout.furniture])) {
      this.layout = layout;
      this.lights = lightsOf(this.home, layout);
      return this.giveLight();
    }
    if (!sameFixed) {
      const stairs = JSON.stringify(this.home.fixtures.filter(isStairs));
      const walls = JSON.stringify(this.home.walls.map((m) => m.rect));
      this.home = withFixed(this.original, layout);
      this.listParts();
      // Light also comes down the stairs
      this.followOpenings(stairs !== JSON.stringify(this.home.fixtures.filter(isStairs)) || walls !== JSON.stringify(this.home.walls.map((m) => m.rect)));
      // The room one is in can be another one now
      if (this.zone) this.zone = zoneAt(this.foot, this.home) ?? this.zone;
    }
    const same = sameFixed && JSON.stringify(style) === JSON.stringify(this.style);
    this.style = style;
    this.layout = layout;
    this.previousOne = null;
    const before = [...this.blinds.keys()].join();
    this.listBlinds();
    if ([...this.blinds.keys()].join() !== before) this.onBlindsMove();
    if (same) {
      putFurniture(this.house, this.home, layout, this.cut(), style);
      this.listFronts();
      this.recomputePassage();
      this.measureTurns();
      this.wire();
      this.placeBlinds();
      this.refresh();
    } else this.raise();
    if (this.chosen && !this.item(this.chosen)) this.choose(null);
    this.frameIt();
  }

  /** Doors and windows that are now in another place, and the daylight that comes in through them */
  private followOpenings(moved = false) {
    const all = this.doors as Map<string, Door>;
    const there = new Set(this.home.walls.flatMap((m) => (m.openings ?? []).map((h) => h.id)));
    for (const p of [...all.values()]) if (p.h.type !== 'skylight' && !there.has(p.id)) {
      all.delete(p.id);
      this.aloneOnes.delete(p.id);
      moved = true;
    }
    for (const m of this.home.walls) for (const h of m.openings ?? []) {
      if (!all.has(h.id)) {
        all.set(h.id, doorOf(m, h));
        moved = true;
      }
      const p = all.get(h.id)!;
      const rect = openingRect(m, h);
      if ([h.sill, h.lintel, ...rect].some((n, i) => n !== [p.h.sill, p.h.lintel, ...p.rect][i])) moved = true;
      const same = JSON.stringify([p.h.hinges, p.h.leaves]) === JSON.stringify([h.hinges, h.leaves]);
      Object.assign(p, { m, h, rect });
      // A doorway with no door is always open
      if (!isGlazed(h) && !canOpen(h)) p.value = p.meta = 1;
      // Another type of window starts closed
      if (!same && isGlazed(h)) {
        Object.assign(p, { value: 0, meta: 0, tilted: false, thenTurns: false });
        this.aloneOnes.delete(p.id);
      }
    }
    this.onDoorsMove();
    if (moved) this.map = dayMap(withDoorsClosed(this.home, this.closedOnes()));
  }

  /** A piece of furniture */
  private own = (id: string) => this.layout.furniture.find((m) => m.id === id);
  /** A piece of furniture or a part of the plan */
  item = (id: string): Furniture | undefined => {
    const part = this.parts.get(id);
    return this.own(id) ?? (part && { ...part, locked: isWork(part) ? !this.building : this.building || !this.unlocked.has(id) });
  };
  /** What can be moved in the plan, in the order of the home, but for its walls */
  planParts = (): Part[] => [...this.parts].filter(([, m]) => m.part !== 'wall').map(([id]) => this.item(id) as Part);
  /** The straight walls. Those of the outside do not move, but something can be opened in them. */
  walls = (): Part[] => [...this.parts].filter(([, m]) => m.part === 'wall').map(([id]) => this.item(id) as Part);
  name = (id: string) => (this.own(id) ?? this.parts.get(id))?.name.toLowerCase() ?? fixtureName(this.home.fixtures, id);

  /** Locks or unlocks a part of the plan */
  unlock(id: string, yes: boolean) {
    if (yes) this.unlocked.add(id);
    else this.unlocked.delete(id);
    this.repaint();
  }

  /** Whether the modules of a sofa move together */
  private wholeSofa = false;
  moveWhole(yes: boolean) {
    this.wholeSofa = yes;
    this.frameIt();
  }

  /** Other pieces with a frame, besides the chosen one */
  private framedToo: string[] = [];
  /** What collides and has been left like that, in red */
  private clashing: string[] = [];
  showClashes(ids: string[]) {
    if (ids.join() === this.clashing.join()) return;
    this.clashing = ids;
    this.frameIt();
  }
  private readonly moreFrames: Frame[] = [];
  frameToo(ids: string[]) {
    if (ids.join() === this.framedToo.join()) return;
    this.framedToo = ids;
    this.frameIt();
  }
  /** Whether what is tapped is being put together with the chosen item, instead of choosing it */
  gathering = false;
  onGather: (id: string) => void = () => {};
  /** What a tap on an item does. `more`: with Shift, which puts it together with the chosen one. */
  private pick(id: string | null, more = false) {
    if (!this.gathering && !(more && this.redesigning && this.chosen && id)) return this.choose(id);
    if (id) this.onGather(id);
  }

  choose(id: string | null) {
    if (VIEW_ONLY) return;
    this.discard();
    this.chosen = id;
    this.frameIt();
    this.onPick(id ? this.item(id)! : null);
  }

  /** Between which heights a wall item can go */
  heights = (m: Furniture) => (isPart(m) ? sillMargin(m, this.home) : heightMargin(m, this.home));

  /** Free place in a room for a new piece: in front of the viewer, if they are in it */
  spotFor(m: Furniture, room: string): Furniture | null {
    const z = [...this.home.rooms, ...this.home.terraces].find((q) => q.id === room)!;
    const [x, zz] = this.foot;
    const inside = this.viewMode === 'interior' && this.zone?.id === room;
    const farOff = m.type === 'picture' ? 3 : 2;
    const nearby: Point = inside ? [x - Math.sin(this.turn) * farOff, zz - Math.cos(this.turn) * farOff] : [(z.view.pos[0] + z.view.lookAt[0]) / 2, (z.view.pos[1] + z.view.lookAt[1]) / 2];
    return findSpot(m, room, nearby, this.layout.furniture, this.home, inside ? [x, zz] : undefined);
  }

  /** Reasons why a piece cannot be like that */
  issuesOf = (m: Furniture) => [...problems(m, this.layout.furniture.map((q) => (q.id === m.id ? m : q)), this.home, this.name), ...(this.home.walls !== this.original.walls && !isPart(m) ? wallMissing(m, this.home) : [])];

  /** From above it is hard to tell how high something is: what goes on a wall is only moved along it, and its height is changed on its card or from inside */
  get levelOnly() {
    return this.viewMode !== 'interior';
  }

  /** What goes on the wall, at the point under the cursor. `grip`: where it was grabbed, from its centre and out from the wall. */
  private onWall(m: Furniture, ray: THREE.Ray, grip: THREE.Vector3): Furniture | null {
    if (this.viewMode === 'plan') {
      const p = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -grip.y - m.y!), new THREE.Vector3());
      return p && onNearbyWall(m, [p.x, p.z], this.home);
    }
    let best: { t: number; q: Furniture } | null = null;
    for (const c of isOutlet(m) ? wallFaces(this.home) : panePieces(this.home)) {
      const [o, d] = c.axis === 'x' ? [ray.origin.z, ray.direction.z] : [ray.origin.x, ray.direction.x];
      if (d * c.normal > -0.02) continue;
      const t = (c.pos + c.normal * grip.z - o) / d;
      if (t <= 0 || (best && t > best.t)) continue;
      const p = ray.at(t, new THREE.Vector3());
      const u = c.axis === 'x' ? p.x : p.z;
      if (u < c.u0 || u > c.u1 || p.y < c.y0 || p.y > Math.min(c.y1, this.cut())) continue;
      if (m.type === 'wall-strip' && m.size[0] > m.size[2]) {
        // It is longer than the wall between two windows, but it can go over them
        const y = this.levelOnly ? m.y! : Math.max(c.y0, Math.min(Math.round((p.y - grip.y) * 100) / 100, c.y1 - m.size[2]));
        const run = runsAt(this.home, y, y + m.size[2]).find((r) => r.axis === c.axis && r.normal === c.normal && r.finish === c.finish && Math.abs(r.pos - c.pos) < 0.001 && u >= r.u0 && u <= r.u1);
        const q = run && onPane(m, run, u - grip.x * direction(c), y);
        const [low, high] = q ? heightMargin(q, this.home) : [0, 0];
        if (q && y >= low && y <= high) best = { t, q };
        continue;
      }
      const [low, high] = heightMargin({ ...m, room: c.finish }, this.home);
      const [min, max] = [Math.max(low, c.y0), Math.min(high, c.y1 - m.size[2])];
      // An outlet does not change its height to go over or under a window
      if (min > max || (this.levelOnly && isOutlet(m) && (m.y! < min || m.y! > max))) continue;
      const q = onPane(m, c, u - grip.x * direction(c), THREE.MathUtils.clamp(this.levelOnly ? m.y! : Math.round((p.y - grip.y) * 100) / 100, min, max));
      if (q) best = { t, q };
    }
    return best?.q ?? null;
  }

  /** A picture on its way along the wall. From above it goes on as it was, and from inside it stands when it is left near what is under it. */
  private hangOrStand(m: Furniture, s: Furniture): Furniture {
    const all = this.layout.furniture;
    return this.levelOnly ? (m.leans ? leaned(s, all, this.home) : s) : standing(s, all, this.home);
  }

  /** The chosen picture, standing on what is under it or back on its nail */
  tryLeaning(yes: boolean): Trial {
    const m = this.item(this.chosen!)!;
    return this.tryOut(m, yes ? leaned(m, this.layout.furniture, this.home) : { ...onItsNail(m), y: pictureHeight(m, this.home, m.room) });
  }

  /** What goes on something, on the surface under the cursor or on the floor */
  private onSurface(m: Furniture, ray: THREE.Ray, grip: THREE.Vector3): Furniture | null {
    const atHeight = (y: number): Point | null => {
      const p = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.partLevel(m) - y - grip.y), new THREE.Vector3());
      return p && p.distanceTo(this.center) < 30 ? [Math.round((p.x - grip.x) * 100) / 100, Math.round((p.z - grip.z) * 100) / 100] : null;
    };
    if (ray.direction.y >= 0) return null;
    // The highest one is the first found looking down
    const highOnes = lids(this.layout.furniture.filter((q) => q.id !== m.id), this.home).sort((a, b) => b.height - a.height);
    for (const { height, outlines } of highOnes) {
      const p = atHeight(height);
      const room = p && outlines.some((c) => inside(p, c)) && zoneAt(p, this.home)?.id;
      if (room) return { ...m, center: p, y: Math.round(height * 1000) / 1000, room };
    }
    const p = atHeight(0);
    return p && { ...m, center: p, y: 0, room: zoneAt(p, this.home)?.id ?? m.room };
  }

  private group(id: string) {
    const part = this.own(id) ? undefined : this.parts.get(id);
    if (part?.part === 'opening') return this.house.doors.get(id)?.group;
    if (part) return this.house.fixtures.getObjectByName(id) ?? this.house.root.getObjectByName(id);
    return this.house.furniture.getObjectByName(id) ?? this.house.hanging.getObjectByName(id);
  }

  /** Doors and windows are measured from the base of the floor; what stands in a room, from its floor */
  private partLevel = (m: Furniture) => (isPart(m) && m.part === 'opening' ? 0 : this.level(m.room));
  private level = (room: string) => (this.home.terraces.some((t) => t.id === room) ? outsideLevel(this.home) : levelOf(this.home, room));

  private locateGroup(m: Furniture) {
    const g = this.group(m.id);
    if (!g) return;
    if (isPart(m)) return this.locatePart(m, g);
    g.position.set(m.center[0], this.level(m.room) + (m.y ?? 0), m.center[1]);
    g.rotation.y = THREE.MathUtils.degToRad(m.turn);
    // A screen takes the measure of its tray. It is made again when it is released.
    if (isPicture(m)) {
      // One that starts or stops leaning is made again when it is released
      const now = this.item(m.id) ?? this.own(m.id);
      const [a, depth] = [THREE.MathUtils.degToRad(m.turn), now && !!m.leans !== !!now.leans ? (m.size[1] - now.size[1]) / 2 : 0];
      g.rotation.order = 'YXZ';
      g.rotation.x = depth && now ? leanOf(now) - leanOf(m) : 0;
      g.position.x += Math.sin(a) * depth;
      g.position.z += Math.cos(a) * depth;
      return;
    }
    const now = isEnclosure(m) && this.item(m.id);
    if (now) g.scale.set((m.size[0] / now.size[0]) * (!!m.mirror === !!now.mirror ? 1 : -1), m.size[2] / now.size[2], m.size[1] / now.size[1]);
  }

  /** Shows a part of the plan where it is being tried. The wall is made again when it is released. */
  private locatePart(m: Part, g: THREE.Object3D) {
    if (m.part === 'light') return void g.position.set(m.center[0], g.position.y, m.center[1]);
    const a = THREE.MathUtils.degToRad(m.turn);
    if (m.part === 'fixture') {
      const [w, d] = [m.size[0] / 2, m.size[1] / 2];
      g.position.set(m.center[0] - w * Math.cos(a) - d * Math.sin(a), g.position.y, m.center[1] + w * Math.sin(a) - d * Math.cos(a));
      g.rotation.y = a;
      // One that grows is made again when it is released
      const now = this.parts.get(m.id)!;
      g.scale.set(m.size[0] / now.size[0], (m.y! + m.size[2]) / (now.y! + now.size[2]), 1);
      return;
    }
    const start = (g.userData.start ??= g.position.clone()) as THREE.Vector3;
    const now = this.parts.get(m.id)!;
    g.position.set(start.x + m.center[0] - now.center[0], start.y + m.y! - now.y!, start.z + m.center[1] - now.center[1]);
  }

  private frameIt() {
    const g = this.chosen && this.group(this.chosen);
    const shown = this.chosen ? this.shownNow(this.chosen) : undefined;
    const part = shown && isPart(shown) ? shown : null;
    const side = !this.chosen && this.changing && this.markedWall ? wallSides(this.home).find((q) => q.room === this.markedWall!.room && q.key === this.markedWall!.key) : undefined;
    this.frame.visible = !!part || (!!g && this.shows(shown!)) || !!side?.box;
    if (side?.box) {
      const { center, size: [w, d, h] } = side.box;
      const tall = Math.min(h, this.cut());
      this.frame.scale.set(w, tall, 2 * d + 0.01);
      this.frame.position.set(center[0], this.level(side.room) + tall / 2, center[1]);
      this.frame.rotation.y = side.look === 'E' || side.look === 'W' ? Math.PI / 2 : 0;
    } else if (part) {
      this.frame.scale.set(part.size[0] + 0.04, part.size[2] + 0.04, part.size[1] + 0.04);
      this.frame.position.set(part.center[0], this.partLevel(part) + part.y! + part.size[2] / 2, part.center[1]);
      this.frame.rotation.y = THREE.MathUtils.degToRad(part.turn);
    } else if (g) {
      // The box is measured unturned and turned afterwards, so that it follows the item
      const sofa = this.wholeSofa ? sofaOf(this.item(this.chosen!)!, this.layout.furniture).map((q) => this.group(q.id)!) : [g];
      const turn = sofa.length > 1 ? 0 : g.rotation.y;
      if (sofa.length === 1) g.rotation.y = 0;
      const box = new THREE.Box3();
      for (const q of sofa) box.expandByObject(q);
      box.expandByScalar(0.02);
      if (sofa.length === 1) g.rotation.y = turn;
      const axis = new THREE.Vector3(0, 1, 0);
      box.getSize(this.frame.scale);
      box.getCenter(this.frame.position).sub(g.position).applyAxisAngle(axis, turn).add(g.position);
      this.frame.rotation.y = turn;
    }
    // Of the rest of a group and of what collides, a frame each
    const axis = new THREE.Vector3(0, 1, 0);
    const others = [...new Set([...this.framedToo, ...this.clashing])].filter((id) => id !== this.chosen);
    others.forEach((id, i) => {
      const f = (this.moreFrames[i] ??= this.scene.add(newFrame()).children.at(-1) as Frame);
      paintFrame(f, this.clashing.includes(id));
      const q = this.group(id);
      f.visible = !!q && (!this.own(id) || this.shows(this.own(id)!));
      if (!q) return;
      const turn = q.rotation.y;
      q.rotation.y = 0;
      const box = new THREE.Box3().setFromObject(q).expandByScalar(0.02);
      q.rotation.y = turn;
      box.getSize(f.scale);
      box.getCenter(f.position).sub(q.position).applyAxisAngle(axis, turn).add(q.position);
      f.rotation.y = turn;
    });
    for (const f of this.moreFrames.slice(others.length)) f.visible = false;
    paintFrame(this.frame, this.previousOne ? this.previousOne.problems.length > 0 : !!this.chosen && this.clashing.includes(this.chosen));
    this.repaint();
  }

  /** An item where it is being tried or, if it is not, where it is */
  shownNow = (id: string) => this.previousOne?.movedOnes.find((q) => q.id === id) ?? this.item(id);

  /** Shows a change without settling it */
  private probe(r: Trial) {
    this.previousOne = r;
    for (const q of r.movedOnes) this.locateGroup(q);
    this.newShadows();
    this.frameIt();
    this.onProbe(r.movedOnes.find((q) => q.id === this.chosen)!);
  }
  private tryOut = (m: Furniture, a: Furniture): Trial => (isPart(m) ? m.part === 'wall' ? tryWall(m, a as Part, this.layout.furniture, this.home, this.original, this.layout.fixtures, this.name) : tryPart(m, a, this.layout.furniture, this.home, this.name) : tryOut(m, a, this.layout.furniture, this.home, this.name, this.wholeSofa));

  /** Tries an opening or a radiator with another width and height, or a wall with another length and thickness. An opening grows from its middle and its sill, and a wall at the `end` it is told. */
  probeSize(width: number, height: number, end = 1) {
    const m = this.item(this.chosen!)!;
    if (isPart(m) && m.part === 'wall') {
      // It is made longer from one end, and thicker from its middle
      const center: Point = [...m.center];
      center[m.turn ? 1 : 0] += ((width - m.size[0]) / 2) * end;
      return this.probe(this.tryOut(m, { ...m, center, size: [width, height, m.size[2]] }));
    }
    this.probe(this.tryOut(m, { ...m, size: [width, m.size[1], height] }));
  }

  probeTurn(turn: number) {
    const m = this.item(this.chosen!)!;
    if (isPart(m)) return this.probe(this.tryOut(m, { ...m, turn }));
    this.probe(turned(m, turn, this.layout.furniture, this.home, this.name, this.wholeSofa));
  }

  probeHeight(y: number) {
    const m = this.item(this.chosen!)!;
    const [min, max] = this.heights(m);
    this.probe(this.tryOut(m, { ...m, y: THREE.MathUtils.clamp(Math.round(y * 100) / 100, min, max) }));
  }

  /** Moves the chosen item some metres to the right and up, as seen on the screen: what hangs goes up, and the rest goes away. False if there is nothing to move. */
  nudge(right: number, up: number, again: boolean): boolean {
    const m = this.chosen && this.item(this.chosen);
    const like = m && driving(m);
    if (!m || !like || onGlass(m) || !this.shows(m)) return false;
    if (this.moving === 'drag') return true;
    if (like === 'wall' && this.levelOnly) up = 0;
    if (!right && !up) return true;
    const [side, away] = this.screenAxes();
    let to: Point = [side[0] * right + away[0] * up, side[1] * right + away[1] * up];
    if (like === 'wall') to = this.rightAlong(m).map((n) => n * right) as Point;
    this.step(m, to, like === 'wall' ? up : 0, again);
    return true;
  }

  /** Which way of the plan is the right of the screen, along whichever direction is nearest, and which one goes away from who looks */
  private screenAxes(): [Point, Point] {
    const { x, z } = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const [rx, rz] = Math.abs(x) >= Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
    return [[rx, rz], [rz, -rx]];
  }
  /** Which way along its wall is the right of the screen. Seen from behind, its right is the left. */
  private rightAlong(m: Furniture): Point {
    const { x, z } = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const [ax, az] = alongWall(m);
    return ax * x + az * z < -0.1 ? [-ax, -az] : [ax, az];
  }

  /**
   * Moves the chosen item some metres in the plan, or `up`. It stops just before what is in its way. Pushed again when it is already against it, it goes through, in red.
   * `again`: the key or the arrow is still down, so it does not go through.
   */
  private step(m: Furniture, to: Point, up: number, again: boolean) {
    const now = this.previousOne?.movedOnes.find((q) => q.id === m.id) ?? m;
    const like = driving(m);
    const show = (trial: Trial) => {
      this.moving = 'keys';
      this.probe(trial);
    };
    if (isPart(m)) {
      const [min, max] = this.heights(m);
      const y = like === 'wall' ? THREE.MathUtils.clamp(Math.round((now.y! + up) * 1000) / 1000, min, max) : now.y;
      const trial = this.tryOut(m, { ...now, center: [now.center[0] + to[0], now.center[1] + to[1]], y });
      if (!trial.problems.length) show(trial);
      else if (!this.previousOne && !again) this.onRelease([], trial.problems, true);
      return;
    }
    /** Without minding what is there. Up to three times as far, as the rules forgive a centimetre. */
    const through = (times: number): Trial | null => {
      const center = now.center.map((n, i) => Math.round((n + to[i] * times) * 1000) / 1000) as Point;
      const [min, max] = this.heights(now);
      const trial = this.tryOut(m, { ...now, center, room: like === 'wall' ? now.room : (zoneAt(center, this.home)?.id ?? now.room), ...(up && { y: THREE.MathUtils.clamp(Math.round((now.y! + up * times) * 1000) / 1000, min, max) }) });
      return this.canStay(trial) ? trial : null;
    };
    if (this.tryOut(m, now).problems.length) {
      const trial = through(1);
      if (trial) return show(trial);
    }
    const { trial, why } = nudged(m, now, to, up, this.layout.furniture, this.home, this.name, this.wholeSofa);
    if (trial) return show(trial);
    if (again) return;
    const red = [1, 2, 3].map(through).find((r) => r?.problems.length);
    if (red) show(red);
    else if (!this.previousOne) this.onRelease([], why, true);
  }

  /** Moves the chosen item 1 cm, or 1 inch, and, while it is held, on and on: 20 cm a second and, after one, 40, however long each picture takes. Returns how to stop. */
  push(way: Way): () => void {
    const m = this.chosen && this.item(this.chosen);
    const found = m && !this.moving && this.ways(m).find((q) => q.way === way);
    if (!m || !found) return () => {};
    const { to, up } = found;
    // In inches, as many as give about the same speed
    const go = (cm: number, again: boolean) => {
      const moved = IMPERIAL ? Math.max(1, Math.round(cm / 2.5)) * INCH : cm / 100;
      this.step(m, to.map((n) => n * moved) as Point, up * moved, again);
    };
    go(1, false);
    let [since, last] = [0, 0];
    const on = () => {
      if (this.chosen !== m.id || this.moving === 'drag' || this.last.signal.aborted) return;
      const now = performance.now();
      since ||= last ||= now - 50;
      go(THREE.MathUtils.clamp(Math.round((now - last) * (now - since > 1000 ? 0.04 : 0.02)), 1, 10), true);
      last = now;
      wait = setTimeout(on, 50);
    };
    let wait = setTimeout(on, 350);
    return () => {
      clearTimeout(wait);
      this.endNudge();
    };
  }

  /** Settles the item where the keys have taken it */
  endNudge() {
    if (this.moving === 'keys') this.release();
  }

  /** Leaves the furniture as it was before trying */
  private discard() {
    if (this.moving === 'keys') this.moving = null;
    if (!this.previousOne) return;
    const { movedOnes } = this.previousOne;
    this.previousOne = null;
    for (const q of movedOnes) this.locateGroup(this.item(q.id)!);
    this.newShadows();
    this.frameIt();
  }

  /** Whether something that collides can be left there, in red, to be put right later: furniture inside the house. A part of the plan has to fit in it, and a curtain in its window. */
  private canStay({ movedOnes, held }: Trial): boolean {
    const m = movedOnes.find((q) => q.id === this.chosen);
    return !!m && !held && !isPart(m) && !onGlass(m) && !!zoneAt(m.center, this.home);
  }

  /** Accepts what was being tried or, if it cannot be there, puts it back */
  release() {
    const withKeys = this.moving === 'keys';
    if (withKeys) this.moving = null;
    if (!this.previousOne) return;
    const { movedOnes, problems: wrong } = this.previousOne;
    const walls = 'edit' in this.previousOne ? (this.previousOne as WallTrial) : undefined;
    const stays = !wrong.length || this.canStay(this.previousOne);
    if (!stays) this.discard();
    this.previousOne = null;
    this.onRelease(stays ? movedOnes : [], wrong, withKeys, walls);
  }

  /** Whether a point of the screen is over the house, and not over a panel */
  isHere = (x: number, y: number) => {
    const { left, right, top, bottom } = this.canvas.getBoundingClientRect();
    return x > left && x < right && y > top && y < bottom && !document.elementFromPoint(x, y)?.closest('#panel, #card, .popover');
  };

  /** Angle given with `spin` to what is being dragged, and how to try it again where it is */
  private spun: { turn: number | null; again: () => void } | null = null;
  /** When something that can be turned begins and ends to be dragged */
  onSpinnable: (yes: boolean) => void = () => {};
  private spinnable(again: (() => void) | null) {
    if (!again === !this.spun) return;
    this.spun = again && { turn: null, again };
    this.onSpinnable(!!again);
  }
  /** Turns what is being dragged some degrees to the left. False if nothing that can be turned is. */
  spin(degrees: number): boolean {
    if (!this.spun || !this.chosen) return false;
    this.spun.turn = turning((this.spun.turn ?? this.shownNow(this.chosen)!.turn) + degrees);
    this.spun.again();
    return true;
  }

  /** The layout without what is being brought from the catalogue */
  private without: Layout | null = null;
  /** Shows a new piece under the cursor, before it is in the design. It moves like one that is already there. */
  bring(m: Furniture, x: number, y: number) {
    if (!this.without) {
      // Far from everything, so that it takes nothing with it
      m = { ...m, center: [-1000, -1000] };
      const without = this.layout;
      if (m.type === 'blind') this.knownBlinds.set(m.id, { m, value: 0.5, meta: 0.5 });
      this.dressUp(this.style, { ...without, furniture: [...without.furniture, m] });
      this.without = without;
      this.moving = 'drag';
      this.chosen = m.id;
    }
    const now = this.own(m.id)!;
    if (['floor', 'on', 'ceiling'].includes(driving(m)!)) {
      this.spinnable(() => {});
      this.spun!.again = () => this.bring(m, x, y);
    }
    const a = this.under(now, this.beam(x, y).ray, x, y);
    if (!a) return;
    this.probe(driving(m) === 'floor' || driving(m) === 'ceiling' ? this.nearest(now, a) : this.tryOut(now, a));
  }

  /** The nearest place where a new piece fits, as it is or turned a quarter, or the very same point with what prevents it */
  private nearest(m: Furniture, a: Furniture): Trial {
    const at = (center: Point, turn: number) => this.tryOut(m, { ...a, center, turn, room: zoneAt(center, this.home)?.id ?? a.room });
    const first = at(a.center, a.turn);
    if (!first.problems.length) return first;
    // Turned by hand, it stays as it was left
    const turns = this.spun?.turn != null ? [a.turn] : [a.turn, (a.turn + 90) % 360];
    if (turns[1] !== undefined) {
      const across = at(a.center, turns[1]);
      if (!across.problems.length) return across;
    }
    // As far as from its middle to its edge, so that pointing at a wall leaves it against it
    const reach = Math.min(Math.max(m.size[0], m.size[1]) / 2 + 0.2, 1.2);
    for (let d = 0.1; d <= reach; d += 0.1)
      for (let k = 0; k < 16; k++) {
        const center: Point = [Math.round((a.center[0] + d * Math.cos((k * Math.PI) / 8)) * 100) / 100, Math.round((a.center[1] + d * Math.sin((k * Math.PI) / 8)) * 100) / 100];
        const room = zoneAt(center, this.home);
        if (!room) continue;
        for (const turn of turns) {
          // With a corner in another room there is no need to look further
          const [w, l] = (turn % 180 ? [m.size[1], m.size[0]] : m.size).map((s) => s / 2 - 0.03);
          if (turn % 90 === 0 && [[-w, -l], [w, -l], [-w, l], [w, l]].some(([u, v]) => zoneAt([center[0] + u, center[1] + v], this.home) !== room)) continue;
          const r = at(center, turn);
          if (!r.problems.length) return r;
        }
      }
    return first;
  }

  /** Where it has been left and why it does not fit there, or null if it was nowhere. The house goes back to how it was. */
  leave(): { m: Furniture; problems: string[]; stays: boolean } | null {
    if (!this.without) return null;
    this.spinnable(null);
    const { previousOne, chosen, without } = this;
    const m = previousOne?.movedOnes.find((q) => q.id === chosen);
    const stays = !!previousOne && (!previousOne.problems.length || this.canStay(previousOne));
    this.moving = this.without = this.previousOne = this.chosen = null;
    this.dressUp(this.style, without);
    return m ? { m, problems: previousOne!.problems, stays } : null;
  }

  /** Place for a new piece at a point of the screen */
  private under(m: Furniture, ray: THREE.Ray, x: number, y: number): Furniture | null {
    const spun = this.spun?.turn ?? null;
    const last = { ...this.shownNow(m.id)!, ...(spun !== null && { turn: spun }) };
    const like = driving(m);
    const at = (height: number): Point | null => {
      const p = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
      return p && p.distanceTo(this.center) < 30 ? [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100] : null;
    };
    const to = (p: Point | null, q: Furniture = last): Furniture | null => p && { ...q, center: p, room: zoneAt(p, this.home)?.id ?? m.room };
    if (onGlass(m)) {
      const p = this.viewMode === 'plan' ? null : this.hit(x, y, (o) => !this.isOf(o, m.id))?.point;
      return to(p ? [p.x, p.z] : at(0));
    }
    if (like === 'wall') {
      const s = this.onWall({ ...m, y: m.y ?? 1.5 - m.size[2] / 2 }, ray, new THREE.Vector3(0, m.size[2] / 2, m.size[1]));
      const p = at(0);
      const q = s ?? (p && onNearbyWall({ ...m, y: last.y ?? 1.5 - m.size[2] / 2 }, p, this.home));
      return q && (isPicture(m) ? this.hangOrStand(m, q) : inRow(m, q, this.layout.furniture, this.home));
    }
    if (like === 'on') {
      const s = this.onSurface({ ...last, y: 0 }, ray, new THREE.Vector3());
      return s && snapped(m, s, this.layout.furniture, this.home);
    }
    // From inside, it does not go through the walls: it stops before the one that is pointed at
    const ahead = (): Point | null => {
      const h = this.hit(x, y, (o) => !this.isFurniture(o));
      const p = h && h.point.addScaledVector(ray.direction, -0.05);
      return p && [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100];
    };
    const inside = this.viewMode === 'interior';
    if (like === 'ceiling') return to(inside ? ahead() : at(underCeiling({ ...m, room: last.room }, this.home).y!) ?? at(0));
    const p = inside ? ahead() : at(0);
    if (!p) return null;
    // What goes against a wall turns its back to the one it is near
    const wall = m.againstWall && spun === null ? onNearbyWall(m, p, this.home, m.size[1] / 2 + 0.35) : null;
    if (wall) {
      // And against what is already there, such as the next unit of a kitchen
      const row = snapped(m, wall, this.layout.furniture, this.home);
      if (!this.tryOut(m, row).problems.length) return row;
    }
    // Away from it, it faces the front again
    const s = to(p, { ...last, turn: spun ?? m.turn })!;
    const joined = seated(m, s, this.layout.furniture, this.home) ?? attracted(s, this.layout.furniture, this.home);
    return joined === s || (spun !== null && joined.turn !== spun) ? snapped(m, s, this.layout.furniture, this.home) : joined;
  }
  private isFurniture = (o: THREE.Object3D | null): boolean => !!o && (!!this.own(o.name) || this.isFurniture(o.parent));
  private isOf = (o: THREE.Object3D | null, id: string): boolean => !!o && (o.name === id || this.isOf(o.parent, id));

  /** Canvas pixels where a point is seen, or null if it is behind */
  private onScreen(p: THREE.Vector3): [number, number] | null {
    // On the drawing nothing is higher than the rest
    const q = this.projectOnto(p.x, this.sketched ? 0 : p.y, p.z);
    return q && [q[0] * this.canvas.clientWidth, q[1] * this.canvas.clientHeight];
  }

  /** Where a point of the floor is on the screen */
  onGround = ([x, z]: Point) => this.onScreen(new THREE.Vector3(x, 0, z));

  /** Which ways the chosen item can be moved little by little: in the plan, or up */
  ways(m: Furniture): { way: Way; to: Point; up: number }[] {
    const like = driving(m);
    if (!like || onGlass(m)) return [];
    const back = ([x, z]: Point): Point => [-x || 0, -z || 0];
    const both = (a: Way, b: Way, to: Point) => [{ way: a, to, up: 0 }, { way: b, to: back(to), up: 0 }];
    if (like === 'wall' || like === 'along') {
      const heights = like === 'wall' && !m.leans ? [{ way: 'raise' as const, to: [0, 0] as Point, up: 1 }, { way: 'lower' as const, to: [0, 0] as Point, up: -1 }] : [];
      return [...both('right', 'left', this.rightAlong(m)), ...heights];
    }
    const [side, away] = this.screenAxes();
    // A wall only goes from one side to the other
    if (like === 'across') return side[m.turn ? 0 : 1] ? both('right', 'left', side) : both('away', 'near', away);
    return [...both('right', 'left', side), ...both('away', 'near', away)];
  }

  /** Where the ring of the chosen item is drawn. It is always as big on the screen. */
  private handles(): Handles | null {
    const m = this.chosen && this.shownNow(this.chosen);
    const like = m && driving(m);
    if (!m || !like || this.gathering || !this.shows(m)) return null;
    const wrong = !!this.previousOne?.problems.length;
    const y = this.partLevel(m) + (m.y ?? 0);
    const before = this.item(m.id)!;
    const hung = like === 'wall' || like === 'along' || like === 'across';
    const center = new THREE.Vector3(m.center[0], hung ? y + m.size[2] / 2 : y + 0.01, m.center[1]);
    const c = this.onScreen(center);
    const side = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).add(center);
    const l = this.onScreen(side);
    if (!c || !l) return null;
    const perMetre = Math.hypot(l[0] - c[0], l[1] - c[1]);
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    const { left, top } = this.canvas.getBoundingClientRect();
    const covered = ([x, z]: [number, number]) => {
      const e = document.elementFromPoint(left + x, top + z);
      return e !== this.canvas && !e?.closest('.handles');
    };
    const isVisible = (p: [number, number] | null) => p && p[0] > 24 && p[0] < w - 24 && p[1] > 24 && p[1] < h - 24 && !covered(p);

    // What hangs is not turned, nor what is the same on every side
    if (hung || (like === 'ceiling' && m.size[0] === m.size[1]) || (isPart(m) && m.part === 'light')) {
      const top = before.y !== m.y ? this.onScreen(new THREE.Vector3(m.center[0], y + m.size[2], m.center[1])) : null;
      return top && like === 'wall' ? { height: { at: top, value: m.y! }, wrong } : null;
    }

    const radius = RING / perMetre;
    const at = (degrees: number) => {
      const a = THREE.MathUtils.degToRad(degrees);
      return this.onScreen(new THREE.Vector3(center.x + Math.sin(a) * radius, center.y, center.z + Math.cos(a) * radius));
    };
    const stretches: [number, number][][] = [[]];
    for (let g = 0; g <= 360; g += 5) {
      const p = at(g);
      if (p) stretches[stretches.length - 1].push(p);
      else if (stretches[stretches.length - 1].length) stretches.push([]);
    }
    // The knob goes at the front of the item or in the nearest visible spot
    const knob = Array.from({ length: 25 }, (_, i) => [i * 7.5, -i * 7.5]).flat().map((g) => at(m.turn + g)).find(isVisible) ?? null;
    return { ring: { stretches: stretches.filter((t) => t.length > 1), knob, ...(before.turn !== m.turn && { turn: m.turn }) }, wrong };
  }

  /**
   * Prepares the shaders before painting for the first time. If it just painted, the whole page would wait for them.
   * A browser that does not say when they are ready (Firefox) does say when it has finished what it was sent.
   */
  private async prepare() {
    const { render } = this;
    const gl = render.getContext() as WebGL2RenderingContext;
    const turnNo = () => new Promise((r) => setTimeout(r, 15));
    this.realism.prepare();
    if (gl.getExtension('KHR_parallel_shader_compile')) await render.compileAsync(this.scene, this.camera);
    else {
      render.compile(this.scene, this.camera);
      const notice = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (notice) {
        while (gl.clientWaitSync(notice, 0, 0) === gl.TIMEOUT_EXPIRED) await turnNo();
        gl.deleteSync(notice);
      }
    }
    // Meanwhile someone may have moved to the other space
    if (this.last.signal.aborted) return;
    // What is asked of each one, before drawing anything: afterwards, each answer would wait for the drawing
    for (const p of render.info.programs!) {
      p.getUniforms();
      p.getAttributes();
    }
    this.list = true;
    this.repaint();
    this.onReady();
  }

  private raise() {
    if (this.house) {
      this.scene.remove(this.house.root);
      this.house.root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    }
    this.house = buildHouse(this.home, this.style, this.layout, this.cut());
    this.scene.add(this.house.root);
    this.listFronts();
    this.recomputePassage();
    this.measureTurns();
    this.wire();
    this.placeDoors();
    this.placeBlinds();
    this.refresh();
    this.frameIt();
  }

  /** Leaves half transparent what does not belong to the building work, or as it was */
  private fade() {
    this.ghosted = this.ghosting;
    const units = this.house.fixtures.children.filter((g) => {
      const part = this.parts.get(g.name);
      return part && !isWork(part);
    });
    const furniture = [...this.house.furniture.children, ...this.house.hanging.children].filter((g) => {
      const m = this.own(g.name);
      return !m || !isPoint(m);
    });
    for (const g of [...units, ...furniture]) g.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !!o.userData.solid === this.ghosted) return;
      if (this.ghosted) {
        o.userData.solid = { material: o.material, castShadow: o.castShadow };
        o.material = Array.isArray(o.material) ? o.material.map(ghostOf) : ghostOf(o.material);
        o.castShadow = false;
        // It does not take light from what is around it either
        o.layers.set(0);
      } else {
        Object.assign(o, o.userData.solid);
        delete o.userData.solid;
      }
    });
  }

  /** Connects the lights to a house just built or furniture just placed */
  private wire() {
    this.showPieces();
    this.fade();
    this.house.root.traverse((o) => o instanceof THREE.Mesh && [o.material].flat().forEach((m) => lightUp(m)));
    this.realism.markAs(this.house.root, [this.house.furniture, this.house.fixtures, this.house.hanging]);
    this.lights = lightsOf(this.home, this.layout);
    const spotlights = this.lights.flatMap((l) => l.spotlights);
    putSilhouettes(silhouettes(withDoorsClosed(this.home, this.closedOnes()), spotlights), spotlights.length);
    this.giveLight();
  }

  private giveLight() {
    const list: (Parameters<typeof putSpotlights>[0][number] & { id: string })[] = [];
    let row = 0;
    this.litFronts = this.frontsWithLight();
    const zone = zoneNumber(this.home);
    for (const l of this.lights) {
      // Hiding things in “What is shown” does not turn off their lights
      const yes = this.lit(l.id);
      for (const spotlight of l.spotlights) {
        if (yes && (!spotlight.behind || this.uncovered(l.id, spotlight.behind))) list.push({ spotlight, row, zone: zone(l.room), id: l.id });
        row++;
      }
      shine(this.house.glosses.get(l.id) ?? [], yes, l.look);
    }
    putSpotlights(list, undefined, this.realism.light ? FEWER : MAXIMUM);
    // The shadows of a strip are too soft to be seen
    this.realism.lamps(list.filter((l) => !l.spotlight.half).map(({ row, id }) => ({ row, owner: this.house.root.getObjectByName(id) })));
    this.illuminate();
  }

  /** That of a wardrobe is on while something of it is open */
  lit = (id: string) => (this.lights.some((l) => l.id === id && l.led === 'inside') ? [...this.openFronts.keys()].some((k) => ownerOf(k) === id) : this.litOnes.has(id));
  private uncovered = (id: string, [a, b]: [number, number]) => [...this.openFronts.keys()].some((k) => {
    if (ownerOf(k) !== id) return false;
    const [c, d] = covered(this.fronts.get(k)!);
    return Math.min(b, d) - Math.max(a, c) > 0.05;
  });
  /** Open fronts the light was last worked out with */
  private litFronts = '';
  private frontsWithLight() {
    const inside = new Set(this.lights.filter((l) => l.led === 'inside').map((l) => l.id));
    return [...this.openFronts.keys()].filter((k) => inside.has(ownerOf(k))).sort().join();
  }
  /** Turns on the light of the wardrobes that open, and off that of those that close */
  private followFronts() {
    if (this.frontsWithLight() !== this.litFronts) this.giveLight();
  }

  turnOn(ids: string[], yes: boolean) {
    for (const id of ids) if (yes) this.litOnes.add(id); else this.litOnes.delete(id);
    this.giveLight();
    this.onLightsChange();
  }

  /** When crossing dusk or dawn, in automatic, they all change */
  private byHour() {
    const night = this.elevation < 1;
    if (this.home.underground) return;
    if (this.automatic && night !== this.atNight) this.turnOn(this.lights.map((l) => l.id), night);
    this.atNight = night;
    this.lightOthers();
  }


  /** Whether it is on show, with what is hidden in “What is shown” */
  private shows = (m: Furniture) => isPart(m) || isShown(m, this.withFurniture, this.withFixtures);
  private get onShow() {
    return onShow(this.layout, this.withFurniture, this.withFixtures);
  }
  private showPieces() {
    for (const g of [...this.house.furniture.children, ...this.house.hanging.children]) {
      const m = this.own(g.name);
      if (m) g.visible = this.shows(m);
    }
    // Without the stairs there would be a hole
    const stairs = new Set(this.home.fixtures.filter(isStairs).map((q) => q.id));
    for (const g of this.house.fixtures.children) {
      g.visible = this.withFixtures || stairs.has(g.name);
    }
  }

  private refresh() {
    if (this.ghosted !== this.ghosting) this.wire();
    this.openBalconyDoors();
    this.house.ceilings.visible = this.viewMode === 'interior';
    this.house.roof.visible = this.showsRoof();
    this.showDoors();
    if (this.viewMode === 'interior') this.scene.background = (this.guest?.storey.home ?? this.home).underground ? new THREE.Color('#2b2b2a') : this.sky;
    this.illuminate();
    this.showPieces();
    // From outside there are no ceilings, and what is fixed to them is only shown to change it. Enlarged, or it could not be seen.
    const inside = this.viewMode === 'interior';
    const lamps = inside || (this.changing && !this.posing);
    this.house.hanging.visible = lamps;
    this.house.points.visible = lamps;
    for (const g of this.house.points.children) for (const p of g.children) p.scale.setScalar(inside ? 1 : 2.4);
    this.showFloors();
    this.newShadows();
    this.repaint();
  }

  background(color: string) {
    this.backgroundTone.set(color);
    this.illuminate();
  }

  cutOff(yes: boolean) {
    this.cutaway = yes;
    this.raise();
  }

  fixtures(yes: boolean) {
    this.withFixtures = yes;
    if (!yes) this.choose(null);
    this.recomputePassage();
    this.measureTurns();
    this.giveLight();
    this.refresh();
  }

  furniture(yes: boolean) {
    this.withFurniture = yes;
    if (!yes) this.choose(null);
    this.recomputePassage();
    this.measureTurns();
    this.giveLight();
    this.placeBlinds();
    this.refresh();
  }

  /** The blinds there are now, each as far down as it was */
  private listBlinds() {
    this.blinds.clear();
    for (const m of this.layout.furniture) {
      if (m.type !== 'blind') continue;
      const e = this.knownBlinds.get(m.id) ?? { m, value: 0, meta: 0 };
      e.m = m;
      this.knownBlinds.set(m.id, e);
      this.blinds.set(m.id, e);
    }
  }

  /** Blinds of a room, or all if none is given, and how far down they are */
  blindsAt(room?: string) {
    return [...this.blinds.values()].filter((e) => !room || e.m.room === room).map((e) => ({ id: e.m.id, name: e.m.name, lowered: e.meta }));
  }

  lowerBlinds(howMuch: number, ids: string[]) {
    for (const id of ids) Object.assign(this.blinds.get(id)!, { value: howMuch, meta: howMuch });
    this.closeCovered();
    this.placeBlinds();
  }

  private closedOnes = () => new Set([...this.doors.values()].filter((p) => p.meta === 0).map((p) => p.id));

  /** The blinds hanging in front of a window, or of one of its panes */
  private blindsOf = (rect: Rect, panePiece?: [number, number]) => (this.withFurniture ? [...this.blinds.values()].filter((e) => covers(rect, e.m, panePiece) > 0.02) : []);

  /** The leaves that could open right now: they have room and, if asked, no lowered blind in front */
  private openable = (id: string, withBlinds: boolean, tilting = false) => {
    const { h, rect } = this.doors.get(id)!;
    const { limits } = this.house.doors.get(id)!;
    if (!limits) return true;
    return panels(h).some((p, i) => (tilting ? p.tilts : limits[i] >= MIN_TURN) && !(withBlinds && this.blindsOf(rect, [p.u0, p.u1]).some((e) => e.meta > BLIND_COVERS)));
  };

  /** Opens or closes doors and windows. Opening a window raises its blind, unless it opens by itself on passing. */
  openDoors(ids: string[], yes: boolean, single = false, tilting = false) {
    const requested = ids.map((id) => this.doors.get(id)!);
    /** A window with no room to turn can still tilt */
    const tilts = (p: Door) => canTilt(p.h) && !single && (tilting || !this.openable(p.id, false));
    for (const p of requested) {
      p.thenTurns = false;
      if (!single) this.aloneOnes.delete(p.id);
    }
    const moving = requested.filter((p) => p.meta !== Number(yes) && canOpen(p.h) && (!yes || tilts(p) || this.openable(p.id, false)));
    const withoutSpot = yes ? requested.filter((p) => p.meta === 0 && !moving.includes(p)) : [];
    // The panel has already ticked its box: it has to go back to how it was
    if (withoutSpot.length) this.onDoorsMove();
    if (withoutSpot.length === 1) this.onOpenFail(withoutSpot[0].name, !canOpen(withoutSpot[0].h));
    if (!moving.length) return;
    for (const p of moving) {
      p.meta = Number(yes);
      // One halfway closed goes on as it was
      if (yes && !p.value) p.tilted = tilts(p);
    }
    const blinds = yes && !single ? moving.filter((p) => isGlazed(p.h)).flatMap((p) => this.blindsOf(p.rect)).filter((e) => e.meta > 0) : [];
    for (const e of blinds) e.meta = 0;
    // A door that opens lets light through from the start; one that closes stops it at the end
    if (yes && moving.some((p) => blocksLight(p.h))) this.spreadLight();
    this.recomputePassage();
    this.onDoorsMove();
    if (blinds.length) this.onBlindsMove();
  }

  /** What a tap does: opens or closes. A tilt-and-turn window first tilts, then turns if it has room, and then closes. */
  private touchDoor(id: string) {
    const p = this.doors.get(id)!;
    if (p.meta && p.tilted && this.openable(id, false)) {
      this.openDoors([id], false);
      p.thenTurns = true;
    } else this.openDoors([id], p.meta === 0, false, canTilt(p.h));
  }

  /** A blind coming down closes the window behind it */
  private closeCovered() {
    const coveredOnes = [...this.doors.values()].filter((p) => p.meta === 1 && isGlazed(p.h) && !this.openable(p.id, true, p.tilted));
    if (coveredOnes.length) this.openDoors(coveredOnes.map((p) => p.id), false);
  }

  /** Finds the fronts of a house or furniture just drawn and leaves them as they were */
  private listFronts() {
    this.fronts = frontsOf(this.house);
    for (const [k, p] of [...this.openFronts]) {
      const o = this.fronts.get(k);
      const free = o && p.meta ? this.roomToOpen(k) : p.free;
      // What it bumps into now closes it
      if (o && free) Object.assign(p, { free });
      else {
        this.openFronts.delete(k);
        if (o) setLeaf(o, 0);
      }
    }
    this.placeFronts();
    this.onFrontsMove();
  }

  /** How far a front can open with what there is now, other open fronts included */
  private roomToOpen(key: string) {
    const id = ownerOf(key);
    const others = [...this.openFronts].filter(([k, p]) => p.meta && ownerOf(k) !== id && this.fronts.has(k)).map(([k, p]) => sweptBy(this.fronts.get(k)!, p.free));
    return freeOpening(this.fronts.get(key)!, [...obstaclesFor(id, this.home, this.onShow, this.withFixtures), ...others]);
  }

  /** The fronts of an item or, without it, all of them */
  frontsIn = (id?: string) => [...this.fronts.keys()].filter((k) => id === undefined || ownerOf(k) === id);
  isFrontOpen = (key: string) => !!this.openFronts.get(key)?.meta;

  /** Opens or closes doors and drawers of cupboards and appliances. A sliding door shuts the ones it crosses, unless they are asked for at once. */
  moveFronts(keys: string[], yes: boolean) {
    let stuck = 0;
    const asked = new Set(keys);
    for (const k of keys) {
      const p = this.openFronts.get(k);
      if (!yes) {
        if (p) p.meta = 0;
        continue;
      }
      if (p?.meta) continue;
      const crosses = [...this.openFronts].filter(([q, { meta }]) => meta && ownerOf(q) === ownerOf(k) && crossed(this.fronts.get(k)!, this.fronts.get(q)!));
      if (crosses.some(([q]) => asked.has(q))) continue;
      for (const [, q] of crosses) q.meta = 0;
      const free = this.roomToOpen(k);
      if (free) this.openFronts.set(k, { value: p?.value ?? 0, meta: 1, free });
      else stuck++;
    }
    this.followFronts();
    if (stuck && stuck === keys.length) {
      const name = this.name(ownerOf(keys[0]));
      this.onOpenFail(name[0].toUpperCase() + name.slice(1), false);
    }
    this.onFrontsMove();
  }

  private animateFronts() {
    let changes = false;
    for (const [k, p] of [...this.openFronts]) {
      if (p.value === p.meta) continue;
      p.value = Math.abs(p.meta - p.value) < 0.05 ? p.meta : p.value + Math.sign(p.meta - p.value) * 0.05;
      changes = true;
      if (p.value) continue;
      setLeaf(this.fronts.get(k)!, 0);
      this.openFronts.delete(k);
    }
    if (!changes) return;
    this.placeFronts();
    this.followFronts();
    this.newShadows();
    this.repaint();
  }

  private placeFronts() {
    for (const [k, { value, free }] of this.openFronts) setLeaf(this.fronts.get(k)!, THREE.MathUtils.smoothstep(value, 0, 1) * free);
  }

  private animateDoors() {
    let [changes, closes] = [false, false];
    const turning: string[] = [];
    for (const p of this.doors.values()) {
      if (p.value === p.meta) continue;
      p.value = Math.abs(p.meta - p.value) < 0.05 ? p.meta : p.value + Math.sign(p.meta - p.value) * 0.05;
      changes = true;
      closes ||= p.value === 0 && blocksLight(p.h);
      if (!p.value && p.thenTurns) turning.push(p.id);
    }
    if (!changes) return;
    this.placeDoors();
    if (closes) this.spreadLight();
    if (turning.length) this.openDoors(turning, true);
  }

  private placeDoors() {
    for (const { id, h, rect, value, tilted } of this.doors.values()) {
      const p = this.house.doors.get(id)!;
      // If it opens by itself to let someone through, it opens fully even if it brushes something: otherwise they would go through the glass
      const more = (i: number) => (this.aloneOnes.has(id) && p.limits![i] ? 90 / p.limits![i] : 1);
      // The leaf waits for its blind to go up
      const step = p.limits && value ? panels(h).map(({ u0, u1 }, i) => more(i) * (1 - stretch(Math.max(0, ...this.blindsOf(rect, [u0, u1]).map((e) => e.value)), 0, BLIND_COVERS))) : undefined;
      p.set(THREE.MathUtils.smoothstep(value, 0, 1), step, tilted);
    }
    this.showDoors();
    this.newShadows();
    this.repaint();
  }

  private showDoors() {
    const inside = this.viewMode === 'interior';
    for (const [id, p] of this.house.doors) {
      const { value } = this.doors.get(id)!;
      if (p.blocks) p.group.visible = inside || value < 0.5;
      if (p.behind) p.behind.visible = inside && value > 0;
    }
  }

  /** How far each leaf turns with the furniture there is now */
  private measureTurns() {
    let changes = false;
    for (const { id, m, h } of this.doors.values()) {
      const { limits } = this.house.doors.get(id)!;
      if (!limits) continue;
      freeTurns(this.home, this.onShow, this.withFixtures, m, h).forEach((g, i) => {
        changes ||= limits[i] !== g;
        limits[i] = g;
      });
    }
    if (changes) this.placeDoors();
  }

  /** Closed doors change how far daylight and lamp light reach */
  private spreadLight() {
    this.map = dayMap(withDoorsClosed(this.home, this.closedOnes()));
    this.placeBlinds();
    this.wire();
  }

  private animateBlinds() {
    let changes = false;
    for (const e of this.blinds.values()) {
      if (e.value === e.meta) continue;
      const step = e.meta - e.value;
      e.value = Math.abs(step) < 0.03 ? e.meta : e.value + Math.sign(step) * 0.03;
      changes = true;
    }
    if (changes) this.placeBlinds();
  }

  private placeBlinds() {
    for (const { m, value } of this.blinds.values()) {
      const g = this.house.furniture.getObjectByName(m.id)!;
      const long = Math.max(0.001, value * ((m.y ?? 0) - (m.end as number)));
      g.getObjectByName('fabric')!.scale.y = long;
      g.getObjectByName('counterweight')!.position.y = -long - 0.0125;
    }
    blendDay(this.map, this.map.windows.map((w) => (this.withFurniture ? aperture(w, [...this.blinds.values()].map((b) => ({ ...b, m: lifted(this.home, b.m) }))) : 1)), this.day);
    setDay(this.map, this.day);
    this.illuminate();
    this.openBalconyDoors();
    if ([...this.doors.values()].some((p) => p.value && isGlazed(p.h))) this.placeDoors();
    this.newShadows();
    this.repaint();
  }

  /** Ambient light by time and place. What comes in through each window is spread by the shading. */
  private illuminate() {
    const inside = this.viewMode === 'interior';
    const day = stretch(this.elevation, -7, 9);
    dayMinimum(inside ? 0.07 : THREE.MathUtils.lerp(0.35, 0.5, day));
    // The eye adapts: in a dark place you see a little lighter
    const { storey } = this.guest ?? {};
    const here = inside ? Math.min(1, storey ? storey.daylight(this.foot) : dayAt(this.map, this.day, this.foot)) : 1;
    const lamp = storey ? storey.isLit(storey.standing(this.foot, false, false).room) : this.lights.some((l) => l.room === this.zone?.id && this.lit(l.id));
    this.light = EXPOSURE * (1 + (lamp ? 0.15 : 0.7) * (1 - here) * day);
    this.ambience.color.set('#8fa3d6').lerp(new THREE.Color('#ffffff'), day);
    this.ambience.hemisphere = THREE.MathUtils.lerp(0.3, inside ? 1.25 : 1.3, day);
    this.ambience.surroundings = THREE.MathUtils.lerp(0.06, inside ? 0.6 : 0.62, day);
    this.house?.ceilings.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material.userData.ceiling) o.material.emissiveIntensity = CEILING_GLOW * day;
    });
    if (!inside) {
      this.scene.background = this.backgroundTone.clone().lerp(new THREE.Color('#1c1c1d'), 0.85 * (1 - day));
      this.adapt(1);
    }
    this.repaint();
  }

  /** Brings ambient light closer to its target; with 1 it gets there at once */
  private adapt(k: number) {
    this.render.toneMappingExposure += (this.light - this.render.toneMappingExposure) * k;
    this.hemisphere.intensity += (this.ambience.hemisphere - this.hemisphere.intensity) * k;
    this.scene.environmentIntensity += (this.ambience.surroundings - this.scene.environmentIntensity) * k;
    this.hemisphere.color.lerp(this.ambience.color, k);
    this.repaint();
  }

  setHour(day: Day, min: number) {
    this.hour = [day, min];
    const e = this.home.site;
    const date = moment(day, min);
    this.elevation = this.home.underground ? 40 : sunPosition(date, e.latitude, e.longitude).elevation;
    const strength = this.home.underground ? 0 : stretch(this.elevation, -0.5, 14);
    this.sun.position.set(...towardsSun(date, e)).multiplyScalar(28).add(this.center);
    this.sun.intensity = 3.2 * strength;
    this.sun.color.set('#ff9d57').lerp(new THREE.Color('#fff0d8'), stretch(this.elevation, 0, 28));
    this.floorShade.opacity = 0.16 * strength;
    this.sky?.dispose();
    this.sky = landscape(this.elevation);
    this.byHour();
    this.refresh();
    this.adapt(1);
  }

  private recomputePassage() {
    this.obstacles = obstacles(this.home, this.onShow, this.withFixtures, true, this.closedOnes());
    // The leaf of the entrance door only takes up room when open; you do not go out to the landing
    for (const p of this.doors.values()) if (p.h.type === 'entrance' && p.meta) this.obstacles.push(...openLeaves(p.m, p.h));
    this.climbs = this.floors.length ? this.home.fixtures.filter((q) => isStairs(q) && q.rise !== undefined && this.floors[this.here + (q.type === 'stairs' ? 1 : -1)]).map((q) => {
      const stairs = stairsOf(q);
      const up = q.type === 'stairs';
      return { id: up ? q.id : String(q.stairs), stairs, long: pathLength(stairs.path), base: up ? 0 : -stairs.rise };
    }) : [];
    this.recomputeBoxes();
    if (this.viewMode !== 'interior' || !this.zone || this.climb) return;
    // If something new takes the walker's place, they are moved without leaving the room
    const p = setAside(this.foot, this.obstructions());
    const before = zoneAt(this.foot, this.home)?.id;
    this.locate(before && zoneAt(p, this.home)?.id !== before ? setAside(this.zone.view.pos, this.obstructions()) : p);
  }

  /** The fixed obstacles plus the blinds that block a way out right now */
  private obstructions(): Rect[] {
    if (!this.withFurniture) return this.obstacles;
    return [...this.obstacles, ...[...this.blinds.values()].filter((e) => e.value > BLIND_COVERS).flatMap((e) => planRects(e.m))];
  }

  /** What blocks the camera when it goes behind the walker */
  private recomputeBoxes() {
    const fixtureList: Box[] = [];
    for (const q of this.home.fixtures) {
      if (!this.withFixtures && !isStairs(q)) continue;
      if (isStairs(q)) {
        if (q.type === 'stairs' && !this.climb) for (const { outline, y } of stairsOf(q).treads) fixtureList.push({ rect: envelope(outline), y0: Math.max(0, y - 0.4), y1: y });
        continue;
      }
      const g = this.house.fixtures.getObjectByName(q.id) ?? this.house.ceilings.getObjectByName(q.id);
      if (!g) continue;
      const b = new THREE.Box3().setFromObject(g);
      fixtureList.push({ rect: [b.min.x, b.min.z, b.max.x, b.max.z], y0: b.min.y, y1: b.max.y });
    }
    this.boxes = boxesOf(this.home, this.onShow, fixtureList, this.closedOnes());
    if (!this.climb) return;
    // On the stairs, the walls of the floor they lead to are also in the way
    const d = this.climb.on.base ? -1 : 1;
    const { data } = this.floors[this.here + d].space;
    const up = d * this.climb.on.stairs.rise;
    for (const m of data.walls) for (const c of stretches(m, data.clearHeight)) this.boxes.push({ ...c, y0: c.y0 + up, y1: c.y1 + up });
  }

  /** How far the camera can go from someone at p, along a unit direction */
  private opening(p: Point, y: number, dir: Point3, farOff: number) {
    const blinds = this.withFurniture ? [...this.blinds.values()].filter((e) => e.value > BLIND_COVERS).flatMap((e) => planRects(e.m).map((rect) => ({ rect, y0: 0, y1: lifted(this.home, e.m).y ?? 0 }))) : [];
    const gaps = this.climb ? this.climb.on.stairs.parts : [];
    const ceiling = (x: number, z: number) => gaps.some((g) => inRect([x, z], g)) || (this.climb?.on.base ?? 0) < 0 ? Infinity : ceilingAt(this.home, zoneAt([x, z], this.home)?.id, [x, z]);
    return zoomOut([p[0], y + this.rise, p[1]], dir, farOff, [...this.boxes, ...blinds], ceiling, this.climb?.on.base);
  }

  /** The same, right behind someone facing `turn` */
  private behindOf = (p: Point, turn: number, bob: number, farOff: number, y = LOOK_HEIGHT) =>
    this.opening(p, y, [Math.sin(turn) * Math.cos(bob), -Math.sin(bob), Math.cos(turn) * Math.cos(bob)], farOff);

  get third() {
    return this.inThird;
  }

  /** Switches between seeing through the walker's eyes and from behind */
  seenFromOutside(yes: boolean) {
    if (yes === this.inThird) return;
    this.inThird = yes;
    this.bearing = this.turn;
    if (yes && !this.person) {
      this.person = new Person();
      this.scene.add(this.person.group);
    }
    this.person!.setDown();
    if (this.viewMode === 'interior') this.bobTarget = yes ? THIRD_BOB : BOB;
    this.placeCamera();
  }

  /** Inside the house, the balcony door you reach opens by itself if its blind allows it, and closes as you leave */
  private openBalconyDoors() {
    if (this.posing) return;
    const [x, z] = this.foot;
    const { x: cx, z: cz } = this.camera.position;
    for (const { id, h, rect } of this.doors.values()) {
      if (h.type !== 'balcony-door') continue;
      const farOff = ([px, pz]: Point) => Math.hypot(Math.max(rect[0] - px, 0, px - rect[2]), Math.max(rect[1] - pz, 0, pz - rect[3]));
      // With the camera behind, it stays open while it is between it and the walker
      const between = this.separates > 0 && [0.25, 0.5, 0.75, 1].some((t) => farOff([x + (cx - x) * t, z + (cz - z) * t]) < 0.2);
      const nearby = this.viewMode === 'interior' && (farOff([x, z]) < CAN_OPEN || between) && this.openable(id, true);
      if (nearby === this.beside.has(id)) continue;
      // Only on arriving or leaving: if it is closed by hand meanwhile, it stays closed
      if (nearby) {
        this.beside.add(id);
        const p = this.doors.get(id)!;
        if (p.meta && !p.tilted) continue;
        // Tilted, nobody goes through it
        if (p.meta) Object.assign(p, { value: 0, meta: 0 });
        this.aloneOnes.add(id);
        this.openDoors([id], true, true);
      } else {
        this.beside.delete(id);
        if (this.aloneOnes.delete(id)) this.openDoors([id], false, true);
      }
    }
  }

  private moveOn(dt: number) {
    if ((this.viewMode === 'dollhouse' || this.viewMode === 'whole') && this.gait.turn) {
      const { target } = this.orbit;
      this.camera.position.sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.gait.turn * dt * 1.2).add(target);
      this.repaint();
    }
    if (this.viewMode !== 'interior') return;
    const [x, z] = this.foot;
    this.moveSelf(dt);
    this.accompany(this.foot[0] - x, this.foot[1] - z, dt);
  }

  /** The body walks what has been covered and the camera goes behind */
  private accompany(dx: number, dz: number, dt: number) {
    if (this.bobTarget !== null) {
      const lacks = this.bobTarget - this.bob;
      this.bob += lacks * Math.min(1, dt * 8);
      if (Math.abs(lacks) < 0.003) this.bobTarget = null;
      this.orient();
    }
    const wants = this.inThird ? this.behind : 0;
    if (this.query !== wants) {
      this.query += (wants - this.query) * Math.min(1, dt * 8);
      if (Math.abs(wants - this.query) < 0.01) this.query = wants;
      this.placeCamera(dt);
    }
    if (!this.query) return;
    const advance = Math.hypot(dx, dz);
    if (advance > dt * 0.15) {
      const lacks = Math.atan2(-dx, -dz) - this.bearing;
      this.bearing += Math.atan2(Math.sin(lacks), Math.cos(lacks)) * Math.min(1, dt * 10);
    }
    if (this.person!.walk(advance, dt) || this.separates < this.fits || Math.abs(this.squeeze - this.stuck) > 0.003) this.placeCamera(dt);
  }

  /** How far the camera fits right now; it comes closer at once so as not to go through anything and moves away little by little */
  private fits = 0;
  private placeCamera(dt = 0) {
    if (this.viewMode !== 'interior') return;
    const g = this.turn;
    let pivot = this.foot;
    let y = EYE_HEIGHT;
    this.fits = 0;
    if (this.query) {
      const k = Math.min(1, dt * 7);
      this.squeeze = 1 - stretch(this.behindOf(this.foot, g, this.bob, this.query), 0.5, 1.5);
      this.stuck += (this.squeeze - this.stuck) * k;
      y = THREE.MathUtils.lerp(LOOK_HEIGHT, EYE_HEIGHT, this.stuck);
      // If it does not fit behind, it looks over the shoulder with more room
      const free = (side: number) => this.opening(this.foot, y, [Math.cos(g) * side, 0, -Math.sin(g) * side], OVER_SHOULDER);
      let side = this.shoulder < 0 ? -1 : 1;
      if (free(side) < 0.25 && free(-side) > free(side) + 0.1) side = -side;
      const spot = free(side);
      this.shoulder += ((this.inThird ? side * spot * this.stuck : 0) - this.shoulder) * k;
      this.shoulder = THREE.MathUtils.clamp(this.shoulder, -free(-1), free(1));
      pivot = [this.foot[0] + Math.cos(g) * this.shoulder, this.foot[1] - Math.sin(g) * this.shoulder];
      this.fits = this.behindOf(pivot, g, this.bob, this.query, y);
    }
    const d = this.fits;
    this.separates = d <= this.separates ? d : Math.min(d, this.separates + Math.max(0.004, (d - this.separates) * Math.min(1, dt * 6)));
    const c = Math.cos(this.bob) * this.separates;
    this.camera.position.set(pivot[0] + Math.sin(g) * c, this.rise + y - Math.sin(this.bob) * this.separates, pivot[1] + Math.cos(g) * c);
    if (this.person) {
      this.person.group.position.set(this.foot[0], this.rise, this.foot[1]);
      this.person.group.rotation.y = this.bearing;
      this.person.opacity(this.query ? stretch(Math.hypot(c, this.shoulder), 0.28, 0.42) : 0);
    }
    this.openBalconyDoors();
    this.repaint();
  }

  private moveSelf(dt: number) {
    const lacks = Math.abs(this.light - this.render.toneMappingExposure) + Math.abs(this.ambience.hemisphere - this.hemisphere.intensity);
    if (lacks > 0.003) this.adapt(Math.min(1, dt * 6));
    const { forward, right, turn, hurry } = this.gait;
    if (this.climb) return this.climbOn(dt);
    if (forward || right || turn) this.stop();
    if (this.path) return this.follow(dt);
    if (turn) {
      this.turn -= turn * dt * 1.7;
      this.orient();
    }
    const l = Math.hypot(forward, right);
    if (l < 0.05) return;
    const v = (STEP * (hurry ? 1.8 : 1) * dt) / Math.max(1, l);
    const [s, c] = [Math.sin(this.turn), Math.cos(this.turn)];
    const go: Point = [(-s * forward + c * right) * v, (-c * forward - s * right) * v];
    if (!this.stepOn(go)) this.locate(walk(this.foot, go[0], go[1], this.obstructions()));
  }

  /** Someone who walks into the stairs starts climbing them, or going down */
  private stepOn([dx, dz]: Point): boolean {
    for (const on of this.climbs) {
      const top = on.base < 0;
      const { at, dir } = along(on.stairs.path, top ? on.long : 0);
      const [ix, iz] = top ? [-dir[0], -dir[1]] : dir;
      const [x, z] = [this.foot[0] - at[0], this.foot[1] - at[1]];
      const before = -(x * ix + z * iz);
      const off = -x * dir[1] + z * dir[0];
      if (before < -0.1 || before > RADIUS + 0.06 || Math.abs(off) > on.stairs.width / 2 || (dx * ix + dz * iz) / Math.hypot(dx, dz) < 0.5) continue;
      this.startClimb(on, top ? on.long + before : -before, off, 0);
      return true;
    }
    return false;
  }

  private startClimb(on: Climb, at: number, off: number, auto: 0 | 1 | -1) {
    this.climb = { on, at, off, auto, bend: 0 };
    this.recomputeBoxes();
  }

  /**
   * On the stairs you follow their line, and what you see turns with them: holding one key is enough for any shape.
   * Halfway, the other floor takes over.
   */
  private climbOn(dt: number) {
    if (this.leaving) return;
    const c = this.climb!;
    const { path, rise } = c.on.stairs;
    const { forward, right, turn, hurry } = this.gait;
    const l = Math.hypot(forward, right);
    if (l > 0.05) c.auto = 0;
    const before = along(path, c.at);
    const heading = (d: Point) => Math.atan2(-d[0], -d[1]);
    const short = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const [s, k] = [Math.sin(this.turn), Math.cos(this.turn)];
    const speed = c.auto ? c.auto * 1.2 : (((-s * forward + k * right) * before.dir[0] + (-k * forward - s * right) * before.dir[1]) / Math.max(1, l)) * (hurry ? 1.8 : 1);
    const step = speed * CLIMB_STEP * dt;
    c.at += step;
    c.off *= Math.exp(-6 * dt);
    const now = along(path, c.at);
    if (c.auto) this.turn += short(heading(now.dir) + (c.auto < 0 ? Math.PI : 0) - this.turn) * Math.min(1, dt * 4);
    else {
      c.bend += short(heading(now.dir) - heading(before.dir));
      const part = c.bend * Math.min(1, dt * 7);
      c.bend -= part;
      this.turn += part - turn * dt * 1.7;
    }
    const top = c.on.base < 0;
    this.rise = c.on.base + now.y;
    const edge = RADIUS + 0.08;
    const next: Point = [now.at[0] - now.dir[1] * c.off, now.at[1] + now.dir[0] * c.off];
    if (top ? c.at > c.on.long + edge : c.at < -edge) {
      const free = setAside(next, this.obstructions());
      this.climb = null;
      this.rise = 0;
      this.recomputeBoxes();
      this.orient();
      return this.locate(free);
    }
    this.orient();
    this.locate(next);
    if (!top && step > 0 && now.y > rise * 0.55) this.changeFloor(1);
    else if (top && step < 0 && now.y < rise * 0.45) this.changeFloor(-1);
  }

  private changeFloor(which: 1 | -1) {
    if (this.leaving) return;
    this.leaving = true;
    const { on, at, off, auto } = this.climb!;
    const { turn, bob, bobTarget, bearing, inThird, behind, query, separates, stuck, shoulder } = this;
    const passage: Passage = { stairs: on.id, at, off, auto, pose: { turn, bob, bobTarget, bearing, behind, query, separates, stuck, shoulder, inThird, fov: this.camera.fov } };
    // Once this frame is finished, because the viewer changes
    setTimeout(() => this.onFloor(which, passage));
  }

  /** Takes over from another floor. `auto`: whether they go on by themselves, because the control they were using is gone. */
  arrive({ which, stairs, at, off, auto, pose: { fov, inThird, ...pose } }: Passage & { which: 1 | -1 }) {
    this.change('interior');
    this.lens(fov as number);
    this.seenFromOutside(inThird as boolean);
    Object.assign(this, pose);
    // In the middle of the house there may be two with the same name: those that come up and those that go on
    const on = this.climbs.find((c) => c.id === stairs && c.base < 0 === which > 0)!;
    this.startClimb(on, at, off, auto);
    const { at: p, y } = along(on.stairs.path, at);
    this.rise = on.base + y;
    this.zone = null;
    this.refresh();
    this.locate(p);
    this.orient();
    this.adapt(1);
  }

  /** Walks to some stairs and takes them. Returns false if they cannot be reached. */
  private takeStairs(on: Climb): boolean {
    const end = on.base < 0 ? 'top' : 'foot';
    if (!this.goToPoint(landing(on.stairs, end))) return false;
    this.path!.stairs = on;
    return true;
  }

  /** Walks to a point and opens the doors on the way. Returns false if it cannot be reached. */
  goToPoint(end: Point, lookAt?: Point): boolean {
    if (this.viewMode !== 'interior' || this.climb) return false;
    const [x, z] = this.foot;
    // Closed doors do not count, because they will open; lowered blinds do
    const blinds = this.withFurniture ? [...this.blinds.values()].filter((e) => e.value > BLIND_COVERS).flatMap((e) => planRects(e.m)) : [];
    const obs = [...obstacles(this.home, this.onShow, this.withFixtures), ...blinds];
    const points = route([x, z], end, obs, this.home);
    if (!points) return false;
    const stretches = [[x, z] as Point, ...points];
    const crosses = (r: Rect) => stretches.some((b, i) => {
      if (!i) return false;
      const a = stretches[i - 1];
      for (let k = 0; k <= 40; k++) if (Math.abs(a[0] + ((b[0] - a[0]) * k) / 40 - (r[0] + r[2]) / 2) < (r[2] - r[0]) / 2 + 0.05 && Math.abs(a[1] + ((b[1] - a[1]) * k) / 40 - (r[1] + r[3]) / 2) < (r[3] - r[1]) / 2 + 0.05) return true;
      return false;
    });
    this.openDoors(this.home.walls.flatMap((m) => (m.openings ?? []).filter((h) => (h.type === 'door' || h.type === 'gate') && crosses(openingRect(m, h))).map((h) => h.id)), true);
    this.path = { points, lookAt, standing: 0 };
    const last = points[points.length - 1];
    this.meta.position.set(last[0], 0.03, last[1]);
    this.meta.visible = true;
    this.repaint();
    return true;
  }

  private stop() {
    if (!this.path) return;
    this.path = null;
    this.meta.visible = false;
    this.repaint();
  }

  private follow(dt: number) {
    const r = this.path!;
    const [x, z] = this.foot;
    if (r.stairs && !r.points.length) {
      const { stairs } = r;
      this.stop();
      const top = stairs.base < 0;
      return this.startClimb(stairs, top ? stairs.long + RADIUS + 0.07 : -RADIUS - 0.07, 0, top ? -1 : 1);
    }
    const p = r.points[0] ?? r.lookAt;
    if (!p) return this.stop();
    const [dx, dz] = [p[0] - x, p[1] - z];
    const l = Math.hypot(dx, dz);
    const bearing = Math.atan2(-dx, -dz);
    if (this.inThird) this.skew(r.points.length && l > 0.15 ? bearing : null, dt);
    const wants = bearing + (this.inThird && r.points.length ? this.skewness : 0);
    const lacks = Math.atan2(Math.sin(wants - this.turn), Math.cos(wants - this.turn));
    if (l > 0.15 || !r.points.length) this.turn += lacks * Math.min(1, dt * 4);
    this.orient();
    if (!r.points.length) {
      this.bearing += Math.atan2(Math.sin(bearing - this.bearing), Math.cos(bearing - this.bearing)) * Math.min(1, dt * 5);
      if (Math.abs(lacks) < 0.02) this.stop();
      return;
    }
    if (l < 0.06) return void r.points.shift();
    // When turning a corner it slows down so as not to walk sideways
    const v = Math.min(l, STEP * 1.5 * dt * Math.max(0.15, Math.cos(this.inThird ? bearing - this.bearing : lacks)));
    this.locate(walk([x, z], (dx / l) * v, (dz / l) * v, this.obstructions()));
    const advance = Math.hypot(this.foot[0] - x, this.foot[1] - z);
    r.standing = advance < v * 0.2 ? r.standing + dt : 0;
    if (r.standing > 0.7) this.stop();
  }

  /** Twists the camera towards where there is more room behind someone walking by themselves */
  private skew(bearing: number | null, dt: number) {
    if (bearing === null) return;
    let [best, note] = [0, -Infinity];
    for (const w of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) {
      const n = this.behindOf(this.foot, bearing + w, this.bob, this.behind) - 0.9 * Math.abs(w) - 0.5 * Math.abs(w - this.skewness);
      if (n > note) [best, note] = [w, n];
    }
    this.skewness += (best - this.skewness) * Math.min(1, dt * 4);
  }

  private locate([x, z]: Point) {
    this.foot = [x, z];
    if (!this.climb && !this.guest) this.rise = floorAt(this.home, this.foot);
    this.placeCamera();
    const zone = zoneAt([x, z], this.home);
    if (!zone || zone.id === this.zone?.id) return;
    this.zone = zone;
    this.illuminate();
    this.onZoneChange(zone);
  }

  private beam(x: number, y: number) {
    const c = this.canvas.getBoundingClientRect();
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2(((x - c.left) / c.width) * 2 - 1, 1 - ((y - c.top) / c.height) * 2), this.camera);
    // On the drawing one points straight down, and not from the camera
    const p = this.sketched && r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (p) r.ray.set(p.setY(20), new THREE.Vector3(0, -1, 0));
    return r;
  }

  /** While rooms are being changed, on the plan only walls, doors and windows are chosen */
  onlyWalls = false;
  /** What is nearest on the drawing to a point of the screen. What goes on a wall is so thin that it is enough to be near. */
  private drawnAt(x: number, y: number): string | null {
    const at = this.groundAt(x, y);
    if (!at) return null;
    const p = { x: at[0], z: at[1] };
    const [o, metre] = [this.onPlan([0, 0]), this.onPlan([1, 0])];
    if (!o || !metre) return null;
    const reach = 14 / Math.hypot(metre[0] - o[0], metre[1] - o[1]);
    let best: { id: string; d: number } | null = null;
    for (const m of this.onlyWalls ? this.planParts().filter((q) => q.part === 'opening') : [...this.planParts().filter((q) => isWork(q) && q.moves !== 'still'), ...this.layout.furniture.filter(isPoint)]) {
      const a = THREE.MathUtils.degToRad(m.turn);
      const [dx, dz] = [p.x - m.center[0], p.z - m.center[1]];
      const [u, v] = [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)];
      const out = Math.hypot(Math.max(0, Math.abs(u) - m.size[0] / 2), Math.max(0, Math.abs(v) - m.size[1] / 2));
      if (out > reach) continue;
      // Among several, the one whose middle is nearest, and before a large one, a small one
      const d = out + Math.hypot(dx, dz) * 0.1;
      if (!best || d < best.d) best = { id: m.id, d };
    }
    if (best) return best.id;
    const bent = this.home.walls.find((m) => m.arc && this.parts.has(m.id) && farFrom(m, [p.x, p.z]) < reach * 0.4);
    if (bent) return bent.id;
    const wall = this.walls().filter((m) => !this.home.walls.find((q) => q.id === m.id)?.arc).map((m) => {
      const [u, v] = m.turn ? [p.z - m.center[1], p.x - m.center[0]] : [p.x - m.center[0], p.z - m.center[1]];
      return { m, out: Math.hypot(Math.max(0, Math.abs(u) - m.size[0] / 2), Math.max(0, Math.abs(v) - m.size[1] / 2)) };
    }).filter((x) => x.out < reach * 0.6).sort((a, b) => a.out - b.out)[0];
    return wall?.m.id ?? null;
  }

  /** The wall at a point of the plan, to be changed in building work */
  private wallThrough([x, z]: Point): string | null {
    if (!this.building) return null;
    return this.home.walls.find((m) => this.parts.has(m.id) && farFrom(m, [x, z]) < 0.02)?.id ?? null;
  }

  /** The first thing seen at a point of the screen */
  private lowUnit = (x: number, y: number): THREE.Object3D | null => this.hit(x, y)?.object ?? null;

  private hit(x: number, y: number, isValid0: (o: THREE.Object3D) => boolean = () => true) {
    // The roof hides what is under it
    const limit = this.viewMode === 'dollhouse' && this.showsRoof() ? Infinity : this.cut();
    const isVisible = (o: THREE.Object3D | null): boolean => !o || (o.visible && isVisible(o.parent));
    // In plan view, what hangs does not hide what is below, unless it is a lamp or a blind to be moved
    const loose = (m?: Furniture) => this.redesigning && !!m && (m.type === 'blind' || driving({ ...m, locked: false }) === 'ceiling');
    const hung = (o: THREE.Object3D | null): boolean => !!o && (((this.own(o.name)?.y ?? 0) > 1.3 && !loose(this.own(o.name))) || hung(o.parent));
    // What is half transparent does not get in the way of the building work
    const isValid = (o: THREE.Object3D) => !o.userData.solid && isValid0(o) && isVisible(o) && !(this.viewMode === 'plan' && hung(o));
    return this.beam(x, y).intersectObject(this.house.root, true).find((h) => isValid(h.object) && h.point.y <= limit + 0.3) ?? null;
  }

  /** From outside, the lights of the ceiling are so small that being near is enough */
  private lightNear(x: number, y: number, only?: string): string | null {
    if (this.viewMode === 'interior' || !this.changing) return null;
    const { left, top } = this.canvas.getBoundingClientRect();
    let best: { id: string; d: number } | null = null;
    for (const m of only ? [this.shownNow(only)!] : [...this.planParts().filter((q) => q.part === 'light'), ...this.onShow.furniture]) {
      const strip = m.type === 'ceiling-fitting' && m.design === 'strip';
      if (driving({ ...m, locked: false }) !== 'ceiling' || (m.size[0] > 0.2 && !strip)) continue;
      // A strip is long but so thin that it is hard to hit
      const a = THREE.MathUtils.degToRad(m.turn);
      const along = strip ? Array.from({ length: 21 }, (_, i) => (i / 20 - 0.5) * m.size[0]) : [0];
      const d = Math.min(...along.map((s) => {
        const p = this.onScreen(new THREE.Vector3(m.center[0] + Math.cos(a) * s, m.y!, m.center[1] - Math.sin(a) * s));
        return p ? Math.hypot(p[0] + left - x, p[1] + top - y) : Infinity;
      }));
      if (d < 16 && (!best || d < best.d)) best = { id: m.id, d };
    }
    return best?.id ?? null;
  }

  /** The part of the plan at a point of the screen, if there is no furniture in front */
  private partAt(x: number, y: number, hit: { object: THREE.Object3D; point: THREE.Vector3 } | null): string | null {
    const light = this.lightNear(x, y);
    if (light) return light;
    if (!hit) return null;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
      if (this.own(o.name)) return null;
      if (this.parts.has(o.name)) return o.name;
    }
    // The wall over a window, or the doorway itself. On foot, the floor under a door is for walking.
    return this.viewMode === 'interior' && hit.point.y < 0.06 ? null : openingAt(this.home, [hit.point.x, hit.point.z]) ?? this.wallThrough([hit.point.x, hit.point.z]);
  }

  /** Whether a point of the window is right on a wall of the plan, which goes before the number beside it */
  isOnWall(x: number, y: number): boolean {
    const p = this.groundAt(x, y);
    return !!p && this.onlyWalls && this.home.walls.some((m) => farFrom(m, p) === 0);
  }
  private get wallsOnPlan() {
    return this.onlyWalls && this.building && this.viewMode === 'plan';
  }
  private tapFloorPlan(x: number, y: number) {
    const p = this.building && this.viewMode === 'plan' && this.groundAt(x, y);
    if (p) this.onTapFloor(p);
  }
  /** The point of the plan that is at one of the window */
  groundAt(x: number, y: number): Point | null {
    const p = this.beam(x, y).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.planLevel), new THREE.Vector3());
    return p && [p.x, p.z];
  }
  /** How high the plan is drawn: on the top of the walls, as they are seen, or flat */
  private get planLevel() {
    return this.sketched ? 0 : Math.min(this.cut(), this.home.clearHeight);
  }
  /** Where a point of the plan is on the screen, by the same height as `groundAt` */
  onPlan = ([x, z]: Point) => this.onScreen(new THREE.Vector3(x, this.planLevel, z));

  /** The point of the floor where the plan was last tapped */
  tappedAt: Point | null = null;
  private tap(x: number, y: number, more = false) {
    this.tappedAt = this.viewMode === 'plan' ? this.groundAt(x, y) : null;
    if (this.viewMode === 'whole') return this.tapFloor(x, y);
    if (this.climb) return;
    if (this.viewMode === 'plan' && this.onTapPlan(x, y)) return;
    if (this.sketched || this.wallsOnPlan) {
      const id = this.drawnAt(x, y);
      if (!id) this.tapFloorPlan(x, y);
      return this.pick(id === this.chosen ? null : id, more);
    }
    const hit = this.hit(x, y);
    let o = hit?.object ?? null;
    let seen = hit;
    // With the blind up, below it you tap the window
    if (hit && o?.name === 'tap') {
      let g: THREE.Object3D | null = o;
      while (g && !this.blinds.has(g.name)) g = g.parent;
      const e = g && this.blinds.get(g.name);
      if (e && e.meta < BLIND_COVERS && hit.point.y < (e.m.y ?? 0) - 0.12) {
        seen = this.hit(x, y, (q) => q.name !== 'tap') ?? hit;
        o = seen!.object;
      }
    }
    // While redesigning, the house itself is chosen too
    const part = this.changing ? this.partAt(x, y, seen) : null;
    if (part) return this.pick(part === this.chosen ? null : part, more);
    const light = (q: THREE.Object3D | null): string | null => (q ? (this.lights.find((l) => (l.id === q.name && (!l.led || (l.led === 'under' && o?.name === LED))) || l.id === this.home.lights.find((f) => f.fixture === q.name)?.id)?.id ?? light(q.parent)) : null);
    // From inside, tapping a lamp turns it on or off. Where nothing can be chosen, also from outside.
    const l = VIEW_ONLY || (this.viewMode === 'interior' && !this.redesigning) ? light(o) : null;
    if (l) return this.turnOn([l], !this.litOnes.has(l));
    // And tapping a switch, the ceiling lights of its room or, if there are none, all of them
    let s = this.viewMode === 'interior' && !this.redesigning ? o : null;
    while (s && this.own(s.name)?.type !== 'switch') s = s.parent;
    if (s) {
      const ids = this.switchedBy(s.name);
      return this.turnOn(ids, !ids.some((id) => this.litOnes.has(id)));
    }
    const door = (q: THREE.Object3D | null): string | null => (q ? (this.doors.has(q.name) ? q.name : door(q.parent)) : null);
    const p = door(o);
    if (p) return this.touchDoor(p);
    // While redesigning, a tap chooses the whole item, and its card opens it
    let front = this.changing ? null : o;
    while (front && !leafOf(front)) front = front.parent;
    const key = front && [...this.fronts].find(([, q]) => q === front)?.[0];
    if (key) return this.moveFronts([key], !this.isFrontOpen(key));
    const flight = (q: THREE.Object3D | null): Climb | null => (q ? (this.climbs.find((c) => q.name === (c.base ? `well-${c.id}` : c.id)) ?? flight(q.parent)) : null);
    const stairs = this.viewMode === 'interior' && !this.redesigning ? flight(o) : null;
    if (stairs) return this.takeStairs(stairs) ? undefined : this.onUnreachable();
    while (o && !this.own(o.name)) o = o.parent;
    // Tapping the floor, or a rug, walks there
    if (this.viewMode === 'interior' && hit && hit.point.y < 0.06 && (!o || flatShape(this.own(o.name)!))) {
      if (this.chosen) return this.choose(null);
      if (!this.goToPoint([hit.point.x, hit.point.z])) this.onUnreachable();
      return;
    }
    // A bare piece of wall is chosen to change its material
    const wall = !o && hit && this.changing && !this.chosen && !this.gathering ? wallAt(this.home, hit.point.toArray(), this.style) : null;
    if (wall) return this.onTapWall(wall);
    if (!o) {
      this.tapFloorPlan(x, y);
      return this.pick(null);
    }
    // Blinds are tapped to move them, except while redesigning; the rest is chosen
    if (this.changing || !this.blinds.has(o.name)) return this.pick(o.name === this.chosen ? null : o.name, more);
    this.moveBlind(o.name);
  }

  /** What a switch turns on: the ceiling lights of its room or, if there are none, all of them */
  switchedBy(id: string): string[] {
    const room = this.lights.filter((q) => q.room === this.own(id)?.room && q.led !== 'inside');
    const above = room.filter((q) => (this.own(q.id) ? driving({ ...this.own(q.id)!, locked: false }) === 'ceiling' : q.spotlights.some((f) => f.at[1] > 2)));
    return (above.length ? above : room).map((q) => q.id);
  }

  /** What can be done with a door or a window as it is now, and its blinds. Nothing if it does not open and has none. */
  openingState(id: string) {
    const p = this.doors.get(id);
    return p && { opens: canOpen(p.h), tilts: canTilt(p.h), open: p.meta === 1, blinds: isGlazed(p.h) ? this.blindsOf(p.rect).map((e) => e.m.id) : [] };
  }

  isLowered = (id: string) => (this.blinds.get(id)?.meta ?? 0) > 0.5;
  /** Lowers a blind that is up, and the other way round */
  moveBlind(id: string) {
    this.blinds.get(id)!.meta = this.isLowered(id) ? 0 : 1;
    this.closeCovered();
    this.onBlindsMove();
  }

  /** There is no path to where you tapped */
  onUnreachable: () => void = () => {};

  private change(viewMode: Mode) {
    this.stop();
    const prior = this.cut();
    this.viewMode = viewMode;
    this.climb = null;
    this.rise = 0;
    this.orbit.enabled = viewMode !== 'interior';
    if (this.person) this.person.group.visible = viewMode === 'interior' && this.query > 0;
    if (prior !== this.cut()) this.raise();
    else this.refresh();
  }

  /** Part of the screen covered by the controls, to frame the house in what is left free */
  marginBox = { above: 0, below: 0 };
  /** Where the camera was left when the house was last framed, to know whether it has been moved since */
  private framed: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;

  /** Brings the view closer (k < 1) or further (k > 1) */
  approach(k: number) {
    if (this.viewMode === 'interior' && this.inThird) this.behind = THREE.MathUtils.clamp(this.behind * k, BEHIND_MIN, BEHIND_MAX);
    else if (this.viewMode === 'interior') this.lens(THREE.MathUtils.clamp(this.camera.fov * k, 35, 85));
    else {
      const { target, minDistance, maxDistance } = this.orbit;
      const d = this.camera.position.clone().sub(target);
      this.camera.position.copy(target).add(d.setLength(THREE.MathUtils.clamp(d.length() * k, minDistance, maxDistance)));
    }
    this.repaint();
  }

  model3D = () => toGlb(this.house, (id) => this.item(id)?.name ?? id);

  /** Whether a floor can be pictured from the one on show */
  knows(floor: string): boolean {
    return this.floors.some((f) => f.space.id === floor);
  }

  /** Image of any view, with other finishes and furniture if asked, without moving whoever is looking. `paper`: on white, and it is told where each point of the home falls in the picture, in pixels, and how high the walls are seen. `atNoon`: as it is kept for others, and `around` then gives a room to go closer to. */
  portray(view: View, width: number, height: number, withX?: (floor: string) => { style: Style; layout: Layout }, floor?: string, paper?: (at: (x: number, y: number, z: number) => Point, top: number) => void, atNoon = false, around?: Point[]): Promise<Blob | null> {
    const index = this.floors.findIndex((f) => f.space.id === floor);
    const other = index >= 0 && index !== this.here;
    if (withX) {
      this.leaveFloors();
      this.guise = withX;
    }
    if ((other || view === 'whole' || view === 'apart') && !this.others) this.buildFloors();
    const storey = other ? this.others!.find((o) => o.index === index)! : null;
    const apart = { ...this.apart };
    const { cutaway } = this;
    const limits = { maxPolarAngle: this.orbit.maxPolarAngle, maxDistance: this.orbit.maxDistance };
    let asBefore = () => {};
    const before = { viewMode: this.viewMode, zone: this.zone, turn: this.turn, bob: this.bob, marginBox: this.marginBox, framed: this.framed, style: this.style, layout: this.layout, chosen: this.chosen, litOnes: this.litOnes, foot: this.foot, query: this.query, separates: this.separates, stuck: this.stuck, shoulder: this.shoulder };
    const camera = { p: this.camera.position.clone(), q: this.camera.quaternion.clone(), fov: this.camera.fov, white: this.orbit.target.clone(), turns: this.orbit.enableRotate };
    const { onZoneChange, onPick, onPaint } = this;
    this.onZoneChange = this.onPaint = this.onPick = () => {};
    this.posing = true;
    // The picture of a single floor shows its rooms
    const { roofed } = this;
    const covered = this.floors.length <= 1 && this.showsRoof() && this.viewMode === 'dollhouse';
    if (this.floors.length <= 1) this.roofed = false;
    if (covered) this.raise();
    // Those kept for others show the home as it is, not as whoever makes them has left it
    const left = atNoon ? { furniture: this.withFurniture, fixtures: this.withFixtures, blinds: this.blinds, known: this.knownBlinds } : null;
    // Images are of the house: made with nobody inside
    this.query = this.separates = 0;
    this.choose(null);
    // Those to be compared at a glance are all with the same light, by day, whatever the time is
    const light = atNoon ? { hour: this.hour, automatic: this.automatic, night: this.atNight } : null;
    const fronts = new Map([...this.openFronts].map(([k, p]) => [k, { ...p }]));
    if (left) {
      this.withFurniture = this.withFixtures = true;
      this.blinds = new Map();
      this.knownBlinds = new Map();
      this.openFronts.clear();
    }
    if (light) {
      this.automatic = false;
      this.setHour(seasonDay(this.home.site, 'spring'), 720);
      if (!this.home.underground) this.litOnes = new Set();
      this.atNight = false;
    }
    if (withX) {
      const { style, layout } = withX(this.floors[this.here]?.space.id ?? '');
      this.dressUp(style, layout);
    }
    this.render.setPixelRatio(1);
    this.render.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.clearViewOffset();
    this.marginBox = { above: 0, below: 0 };
    // The other floors are not cut, so none is
    if (this.floors.length > 1 && cutaway) {
      this.cutaway = false;
      this.raise();
    }
    if (view === 'whole' || view === 'apart') {
      this.apart.value = this.apart.meta = Number(view === 'apart');
      this.whole();
      this.adapt(1);
    } else if (typeof view === 'string') {
      if (storey) this.guest = { storey, alone: true };
      this[view]();
      // Closer to one room, with its walls, and without going so close to a very small one that it is not known
      if (view === 'plan' && around) {
        const [x0, z0, x1, z1] = envelope(around);
        const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const [w, d] = [Math.max(x1 - x0 + 0.5, 2.5) / 2, Math.max(z1 - z0 + 0.5, 2.5) / 2];
        this.frameView(new THREE.Vector3(0, 1, 0.0001), [x - w, x + w].flatMap((px) => [z - d, z + d].map((pz) => new THREE.Vector3(px, 0, pz))));
      }
      this.adapt(1);
    } else if (storey) {
      this.guest = { storey, alone: false };
      this.change('interior');
      this.lens(56);
      const { at, room } = storey.standing(view.pos, this.withFurniture, this.withFixtures);
      this.foot = at;
      this.rise = this.levelOf(index, 0) + floorAt(storey.home, at);
      if (storey.daylight(at) < 0.45) asBefore = storey.brighten(room);
      this.illuminate();
      this.adapt(1);
      this.turn = Math.atan2(at[0] - view.lookAt[0], at[1] - view.lookAt[1]);
      this.bob = -0.09;
      this.orient();
      this.camera.position.y = this.rise + 1.45;
    } else {
      this.change('interior');
      this.lens(56);
      const [x, z] = setAside(view.pos, this.obstructions());
      this.foot = [x, z];
      this.zone = zoneAt([x, z], this.home);
      // In a dark room its lights are turned on, as a photographer would
      if (dayAt(this.map, this.day, [x, z]) < 0.45) this.litOnes = new Set([...this.litOnes, ...this.lights.filter((l) => zoneNumber(this.home)(l.room) === zoneNumber(this.home)(this.zone?.id ?? '')).map((l) => l.id)]);
      this.giveLight();
      this.adapt(1);
      this.turn = Math.atan2(x - view.lookAt[0], z - view.lookAt[1]);
      this.bob = -0.09;
      this.orient();
      this.rise = floorAt(this.home, this.foot);
      this.camera.position.y = this.rise + 1.45;
    }
    const { background } = this.scene;
    if (paper) this.scene.background = new THREE.Color('#ffffff');
    this.realism.finished(this.camera, 8);
    const r = new Promise<Blob | null>((ready) => this.canvas.toBlob(ready, 'image/jpeg', 0.9));
    if (paper) {
      this.camera.updateMatrixWorld();
      paper((x, y, z) => {
        const p = new THREE.Vector3(x, y, z).project(this.camera);
        return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height];
      }, this.cut());
      this.scene.background = background;
    }
    // Everything goes back to its place before it can be seen
    asBefore();
    this.guest = null;
    this.cutaway = cutaway;
    Object.assign(this.apart, apart);
    this.litOnes = before.litOnes;
    if (left) {
      this.withFurniture = left.furniture;
      this.withFixtures = left.fixtures;
      this.blinds = left.blinds;
      this.knownBlinds = left.known;
    }
    if (light) {
      this.atNight = light.night;
      this.setHour(...light.hour);
      this.automatic = light.automatic;
    }
    if (withX) {
      this.guise = null;
      this.leaveFloors();
      this.dressUp(before.style, before.layout);
      // What the other design does not have, or does not let open, has been closed
      if (fronts.size) {
        for (const [k, p] of fronts) this.openFronts.set(k, p);
        this.listFronts();
      }
    }
    this.change(before.viewMode);
    this.roofed = roofed;
    if (covered || (this.floors.length > 1 && cutaway)) this.raise();
    Object.assign(this, { zone: before.zone, turn: before.turn, bob: before.bob, marginBox: before.marginBox, framed: before.framed, foot: before.foot, query: before.query, separates: before.separates, stuck: before.stuck, shoulder: before.shoulder });
    this.camera.position.copy(camera.p);
    this.camera.quaternion.copy(camera.q);
    this.camera.fov = camera.fov;
    this.orbit.target.copy(camera.white);
    this.orbit.enableRotate = camera.turns;
    Object.assign(this.orbit, limits);
    if (this.viewMode === 'interior') this.placeCamera();
    this.giveLight();
    this.refresh();
    this.adapt(1);
    this.posing = false;
    if (this.ghosting) this.refresh();
    this.choose(before.chosen);
    Object.assign(this, { onZoneChange, onPick, onPaint });
    this.measure();
    return r;
  }

  /** PNG image of what is on show, without the frame of the chosen item */
  photo(): Promise<Blob | null> {
    const frames = [this.frame, ...this.moreFrames].filter((f) => f.visible);
    for (const f of frames) f.visible = false;
    // Only what is in sight, not what is under the panel
    const { clientWidth, clientHeight } = this.canvas.parentElement!;
    const [w, h] = [clientWidth, clientHeight].map((n) => n * this.render.getPixelRatio());
    this.camera.clearViewOffset();
    // At least 2400 pixels wide, even if the screen is small
    const k = Math.max(1, 2400 / Math.max(w, h));
    this.render.setPixelRatio(1);
    this.render.setSize(Math.round(w * k), Math.round(h * k), false);
    this.realism.finished(this.camera, 24);
    const r = new Promise<Blob | null>((ready) => this.canvas.toBlob(ready, 'image/png'));
    for (const f of frames) f.visible = true;
    this.measure();
    return r;
  }

  /** Where the walker is and where they look, or null from outside */
  spot() {
    const [x, z] = this.foot;
    return this.viewMode === 'interior' ? { x, z, turn: this.turn } : null;
  }

  /** Places the camera in a direction at the exact distance for the whole house to fit. */
  private frameView(heading: THREE.Vector3, outline = this.outline) {
    const dir = heading.normalize();
    const goal = this.center.clone();
    let d = 40;
    const height = this.canvas.parentElement!.clientHeight || 1;
    this.camera.clearViewOffset();
    const [lidAbove, lidBelow] = [this.marginBox.above / height, this.marginBox.below / height];
    for (let i = 0; i < 6; i++) {
      this.camera.position.copy(goal).addScaledVector(dir, d);
      this.camera.lookAt(goal);
      this.camera.updateMatrixWorld();
      const p = outline.map((c) => c.clone().project(this.camera));
      const [x0, x1] = [Math.min(...p.map((q) => q.x)), Math.max(...p.map((q) => q.x))];
      const [y0, y1] = [Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.y))];
      const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * d;
      const e = this.camera.matrixWorld.elements;
      goal.addScaledVector(new THREE.Vector3(e[0], e[1], e[2]), ((x0 + x1) / 2) * t * this.camera.aspect);
      goal.addScaledVector(new THREE.Vector3(e[4], e[5], e[6]), ((y0 + y1) / 2 - lidBelow + lidAbove) * t);
      d *= Math.max((x1 - x0) / 2, (y1 - y0) / 2 / (1 - lidAbove - lidBelow)) / 0.94;
    }
    // The centre of rotation stays at floor level, or in the middle of a house with several
    if (this.viewMode !== 'whole') {
      const down = goal.y / dir.y;
      goal.addScaledVector(dir, -down);
      // A house with its roof on is tall enough for that to leave the camera too close
      if (this.showsRoof()) d += down;
    }
    if (!this.posing) this.widen();
    this.orbit.maxDistance = Math.max(45, d * 1.5);
    this.orbit.target.copy(goal);
    this.camera.position.copy(goal).addScaledVector(dir, d);
    this.orbit.update();
    this.framed = { position: this.camera.position.clone(), target: goal };
    this.repaint();
  }

  private lens(fov: number) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  dollhouse() {
    this.change('dollhouse');
    this.lens(38);
    this.orbit.enableRotate = true;
    this.orbit.maxPolarAngle = Math.PI * 0.47;
    // With its roof on it is seen from lower down, so that its shape and the walls can be told
    this.frameView(this.showsRoof() ? new THREE.Vector3(-0.5, 0.62, 0.8) : new THREE.Vector3(-0.22, 0.98, 0.62), this.outlineSeen());
  }

  /** What has to fit: this floor or, in a picture of another one, that one */
  private outlineSeen() {
    if (this.guest) return aroundOf(this.guest.storey.home);
    if (!this.showsRoof()) return this.outline;
    // The roof, with its eaves, instead of the top of the walls
    const roofs = (this.home.pitchedRoofs ?? []).flatMap((r) => shellOf(this.home, r).flatMap(({ outline, slope }) => outline.map(([x, z]) => new THREE.Vector3(x, on(slope, [x, z]) + THICKNESS + parapetOf(r), z))));
    return [...this.outline, ...roofs];
  }

  /** All the floors, one on top of the other or with some air between them */
  whole() {
    this.choose(null);
    this.change('whole');
    this.lens(38);
    this.orbit.enableRotate = true;
    this.orbit.maxPolarAngle = Math.PI * 0.49;
    const outline = this.floors.flatMap((f, i) => f.space.data.framing.outline.flatMap(([x, z]) => [0, topOf(f.space.data)].map((h) => new THREE.Vector3(x, this.levelOf(i, this.apart.meta) + h, z))));
    this.frameView(new THREE.Vector3(-0.5, 0.5, 0.8), outline);
  }

  get separated() {
    return this.apart.meta === 1;
  }
  /** Draws the floors apart, to see inside all of them, or as they are */
  separate(yes: boolean) {
    this.apart.meta = Number(yes);
    if (this.viewMode === 'whole') this.whole();
  }

  /** Height of a floor over the one this viewer is for */
  private levelOf(i: number, apart: number) {
    const at = (f: Floor) => f.space.elevation ?? 0;
    return at(this.floors[i]) - at(this.floors[this.here]) + (i - this.here) * APART * apart;
  }

  private animateFloors() {
    const a = this.apart;
    if (a.value === a.meta) return;
    a.value = this.viewMode !== 'whole' || Math.abs(a.meta - a.value) < 0.04 ? a.meta : a.value + Math.sign(a.meta - a.value) * 0.04;
    this.showFloors();
    this.newShadows();
    this.repaint();
  }

  /** How the floors are drawn while a picture of another design is taken */
  private guise: ((floor: string) => { style: Style; layout: Layout }) | null = null;
  private designIn = (f: Floor) => this.guise?.(f.space.id) ?? f.design();

  private buildFloors() {
    const { floors, here } = this;
    this.others = floors.flatMap((f, i) => (i === here ? [] : [new Storey({ ...f, design: () => this.designIn(f) }, i, this.atNight)]));
    for (const o of this.others) {
      this.scene.add(o.root);
      this.realism.markAs(o.root, o.loose);
    }
    for (let i = 1; i < floors.length; i++) {
      const [lower, upper] = [floors[i - 1].space, floors[i].space];
      const gap = (upper.elevation ?? 0) - (lower.elevation ?? 0) - lower.data.clearHeight;
      this.joints.push({ group: band({ data: upper.data, style: this.designIn(floors[i]).style }, gap), index: i, roof: false }, { group: exposedRoof(lower.data, upper.data), index: i - 1, roof: true });
    }
    for (const { group } of this.joints) {
      this.scene.add(group);
      this.realism.markAs(group, []);
    }
    this.lightOthers();
  }

  /** Draws the other floors again when what changes them comes from this one, such as other stairs */
  refreshFloors() {
    if (!this.others) return;
    this.leaveFloors();
    this.showFloors();
    this.newShadows();
    this.repaint();
  }
  private leaveFloors() {
    for (const o of this.others ?? []) {
      this.scene.remove(o.root);
      o.release();
    }
    for (const { group } of this.joints) {
      this.scene.remove(group);
      group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    }
    this.others = null;
    this.joints = [];
  }

  /** The other floors are seen from inside, through the stairs or from a terrace, and in the view of the whole house */
  private showFloors() {
    if (this.floors.length < 2) return;
    const [inside, whole] = [this.viewMode === 'interior', this.viewMode === 'whole'];
    if ((inside || whole) && !this.others) this.buildFloors();
    this.house.fixtures.traverse((o) => o.name === BELOW && (o.visible = !inside && !whole));
    const alone = !inside && !whole && this.guest?.alone ? this.guest.storey : null;
    this.house.root.visible = !alone;
    const apart = whole ? THREE.MathUtils.smoothstep(this.apart.value, 0, 1) : 0;
    for (const o of this.others ?? []) {
      o.putAt(o === alone ? 0 : this.levelOf(o.index, apart));
      o.show(inside || whole || o === alone, inside, this.showsRoof(), this.withFurniture, this.withFixtures, o === alone);
    }
    for (const j of this.joints) {
      j.group.position.y = this.levelOf(j.index, apart);
      j.group.visible = j.roof ? whole && apart < 0.02 : inside || whole;
    }
    // The ground goes under the house, not under the floor one is on
    const home = this.floors.findIndex((f) => f.space.id === 'home');
    // Under the lowest floor, sunken rooms included
    const under = Math.min(0, ...this.floors.map((f) => lowestLevel(f.space.data)), lowestLevel(this.home));
    this.ground.position.y = -0.32 + under + (inside ? this.levelOf(home, 0) : whole ? this.levelOf(0, apart) : 0);
    const { camera } = this.sun.shadow;
    const reach = whole ? 14 + 3 * (this.floors.length - 1) * (1 + apart) : 14;
    if (camera.right === reach) return;
    Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    camera.updateProjectionMatrix();
  }

  private lightOthers() {
    for (const o of this.others ?? []) o.atHour(this.atNight, stretch(this.elevation, -7, 9));
  }

  private tapFloor(x: number, y: number) {
    const ray = this.beam(x, y);
    const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
    const hits = [{ id: this.floors[this.here].space.id, root: this.house.root }, ...(this.others ?? []).map((o) => ({ id: o.floor.space.id, root: o.root }))]
      .flatMap(({ id, root }) => ray.intersectObject(root, true).filter((h) => seen(h.object)).slice(0, 1).map((h) => ({ id, d: h.distance })));
    if (hits.length) this.onPickFloor(hits.sort((a, b) => a.d - b.d)[0].id);
  }

  /** How this floor is left, to find it the same later or to see it from another one */
  keep = (): Kept => ({
    automatic: this.automatic, night: this.atNight, lit: [...this.litOnes],
    doors: new Map([...this.doors.values()].map((p) => [p.id, p.meta])), tilted: new Set([...this.doors.values()].filter((p) => p.tilted).map((p) => p.id)), blinds: new Map([...this.blinds.values()].map((e) => [e.m.id, e.meta])),
    fronts: new Map([...this.openFronts].filter(([, p]) => p.meta).map(([k, p]) => [k, p.free])),
  });
  restore(k: Kept) {
    this.automatic = k.automatic;
    if (k.night === this.atNight || !k.automatic || this.home.underground) this.litOnes = new Set(k.lit);
    for (const p of this.doors.values()) {
      p.value = p.meta = k.doors.get(p.id) ?? p.meta;
      p.tilted = k.tilted.has(p.id);
    }
    for (const e of this.blinds.values()) e.value = e.meta = k.blinds.get(e.m.id) ?? e.meta;
    this.openFronts = new Map([...k.fronts].map(([key, free]) => [key, { value: 1, meta: 1, free }]));
    this.listFronts();
    this.recomputePassage();
    this.placeDoors();
    this.spreadLight();
    this.onDoorsMove();
    this.onLightsChange();
  }

  plan() {
    this.change('plan');
    this.lens(16);
    this.orbit.enableRotate = false;
    // The dimensions go around the house
    const r = envelope(this.outline.map((p): Point => [p.x, p.z]));
    this.frameView(new THREE.Vector3(0, 1, 0.0001), this.sketched ? [r[0] - 1.9, r[2] + 1.9].flatMap((x) => [r[1] - 1.9, r[3] + 1.9].map((z) => new THREE.Vector3(x, 0, z))) : undefined);
  }

  /** Goes into a room or, if it is said, to a place in it */
  enter(z: Zone, there?: Spot) {
    this.zone = z;
    this.change('interior');
    this.lens(68);
    const [x, zz] = z.view.pos;
    this.turn = this.bearing = Math.atan2(-(z.view.lookAt[0] - x), -(z.view.lookAt[1] - zz));
    if (there) this.turn = this.bearing = there.turn;
    this.bob = this.inThird ? THIRD_BOB : (there?.bob ?? BOB);
    this.bobTarget = null;
    this.query = this.inThird ? this.behind : 0;
    this.person?.setDown();
    const p = there?.p ?? this.spotAt(z);
    this.separates = this.inThird ? this.behindOf(p, this.turn, this.bob, this.query) : 0;
    this.stuck = 1 - stretch(this.separates, 0.5, 1.5);
    this.shoulder = this.skewness = 0;
    this.locate(p);
    this.illuminate();
    this.adapt(1);
    this.orient();
  }

  /** Where to stand to have the chosen item in front, all of it and as near as it lets. Null if there is nowhere in its room. */
  beforeChosen(): Spot | null {
    const m = this.chosen && this.item(this.chosen);
    if (!m) return null;
    const obs = this.obstructions();
    const [w, d, h] = m.size;
    const middle = (m.y ?? 0) + h / 2;
    const base = THREE.MathUtils.degToRad(m.turn);
    // What fits in the view, which is wider than tall
    const ideal = THREE.MathUtils.clamp(Math.max(w * 0.75, h * 1.1) + 0.5, 1.1, 3);
    let best: { spot: Spot; score: number } | null = null;
    // Its front first, and then going round it
    for (let g = 0; g <= 180; g += 15)
      for (const s of g % 180 ? [1, -1] : [1]) {
        const a = base + THREE.MathUtils.degToRad(g * s);
        const [x, z] = [Math.sin(a), Math.cos(a)];
        const edge = Math.min(d / 2 / Math.max(Math.abs(Math.cos(a - base)), 1e-6), w / 2 / Math.max(Math.abs(Math.sin(a - base)), 1e-6));
        // In third person, a little to one side, so as not to stand in front of it
        for (const aside of this.inThird ? [0.6, -0.6] : [0])
          for (const far of [1, 0.8, 0.6, 1.25]) {
            const r = edge + ideal * far;
            const p: Point = [m.center[0] + x * r + z * aside, m.center[1] + z * r - x * aside];
            const zone = zoneAt(p, this.home);
            if (!zone || (isPart(m) ? !m.rooms.includes(zone.id) : zone.id !== m.room)) continue;
            if (Math.hypot(...setAside(p, obs).map((q, i) => q - p[i])) > 0.002) continue;
            // Without a wall in between, in a room with corners
            if ([0.25, 0.5, 0.75].some((k) => zoneAt([m.center[0] + x * (edge + 0.05) + (p[0] - m.center[0] - x * (edge + 0.05)) * k, m.center[1] + z * (edge + 0.05) + (p[1] - m.center[1] - z * (edge + 0.05)) * k], this.home)?.id !== zone.id)) continue;
            const turn = Math.atan2(x, z);
            const room = this.inThird ? this.behindOf(p, turn, THIRD_BOB, this.behind) / this.behind : 1;
            const score = -g / 60 - Math.abs(far - 1) + room * 1.5;
            if (!best || score > best.score + 1e-6) best = { score, spot: { zone, p, turn, bob: THREE.MathUtils.clamp(Math.atan2(middle - EYE_HEIGHT, r), -0.7, 0.6) } };
          }
      }
    return best?.spot ?? null;
  }

  /** Where to stand in a room. In third person you move forward just enough for the camera to fit behind. */
  spotAt(z: Zone): Point {
    const { pos, lookAt } = z.view;
    const obs = this.obstructions();
    if (!this.inThird) return setAside(pos, obs);
    const turn = Math.atan2(pos[0] - lookAt[0], pos[1] - lookAt[1]);
    let best: { p: Point; d: number } | null = null;
    for (let t = 0; t <= 0.7; t += 0.05) {
      const p = setAside([pos[0] + (lookAt[0] - pos[0]) * t, pos[1] + (lookAt[1] - pos[1]) * t], obs);
      if (zoneAt(p, this.home)?.id !== z.id || Math.hypot(...setAside(p, obs).map((q, i) => q - p[i])) > 0.002) continue;
      const d = this.behindOf(p, turn, THIRD_BOB, this.behind);
      if (!best || d > best.d + 0.05) best = { p, d };
      if (d > this.behind * 0.85) break;
    }
    return best?.p ?? setAside(pos, obs);
  }

  private orient() {
    this.camera.rotation.set(this.bob, this.turn, 0, 'YXZ');
    this.placeCamera();
  }

  /** Moves the chosen item with finger or mouse. Registered before the orbit so that it can stop it. Returns what happens when a control is grabbed. */
  private dragFurniture(): (e: PointerEvent) => void {
    const el = this.canvas;
    let a: { id: number; x: number; y: number; m: Furniture; move: (e: PointerEvent) => void; onTap?: () => void; moved: boolean; last?: PointerEvent } | null = null;
    const beam = (e: PointerEvent) => this.beam(e.clientX, e.clientY).ray;
    const ownerPiece = (o: THREE.Object3D | null): string | null => (o ? (this.own(o.name) ? o.name : ownerPiece(o.parent)) : null);
    const grab = (e: PointerEvent, m: Furniture, move: (e: PointerEvent) => void, onTap?: () => void) => {
      this.moving = 'drag';
      a = { id: e.pointerId, x: e.clientX, y: e.clientY, m, move, onTap, moved: false };
      el.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
      e.preventDefault();
    };

    /** What the ring does with its angle, the keys do while it is dragged */
    const spins = (e: PointerEvent, m: Furniture) => {
      if (!a || isPart(m)) return;
      a.last = e;
      this.spinnable(() => {
        a!.moved = true;
        a!.move(a!.last!);
      });
    };
    const asSpun = <T extends Furniture>(q: T): T => (this.spun?.turn != null ? { ...q, turn: this.spun.turn } : q);
    /** Grabs the item itself, if it is what is under the cursor */
    const body = (e: PointerEvent): boolean => {
      this.endNudge();
      const m = this.chosen && this.item(this.chosen);
      const like = m && driving(m);
      if (!m || !like || a || !this.shows(m)) return false;
      const drawn = this.sketched || this.wallsOnPlan;
      if (drawn && this.drawnAt(e.clientX, e.clientY) !== m.id) return false;
      if (isPart(m) || like === 'ceiling') {
        const near = drawn || (like === 'ceiling' && this.lightNear(e.clientX, e.clientY, m.id) === m.id);
        const hit = this.hit(e.clientX, e.clientY);
        if (!near && (isPart(m) ? this.partAt(e.clientX, e.clientY, hit) : ownerPiece(hit?.object ?? null)) !== m.id) return false;
        const ray = beam(e);
        // On its wall, unless it is seen from above; everything else, at the height where it was grabbed
        const normal = m.turn ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
        const upright = isPart(m) && m.part === 'opening' && this.viewMode !== 'plan' && Math.abs(ray.direction.dot(normal)) > 0.35;
        const plane = upright ? new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(m.center[0], 0, m.center[1])) : new THREE.Plane(new THREE.Vector3(0, 1, 0), -(near ? m.y! : hit!.point.y));
        const start = ray.intersectPlane(plane, new THREE.Vector3());
        if (!start) return false;
        const cm = (n: number) => Math.round(n * 100) / 100;
        grab(e, m, (q) => {
          const p = beam(q).intersectPlane(plane, new THREE.Vector3());
          if (!p || p.distanceTo(this.center) > 30) return;
          const [min, max] = this.heights(m);
          const center: Point = [m.center[0] + cm(p.x - start.x), m.center[1] + cm(p.z - start.z)].map((n) => Math.round(n * 1000) / 1000) as Point;
          const s = { ...m, center, ...(upright && like === 'wall' && !this.levelOnly && { y: THREE.MathUtils.clamp(m.y! + cm(p.y - start.y), min, max) }), room: like === 'ceiling' && isPart(m) ? m.room : (zoneAt(center, this.home)?.id ?? m.room) };
          const others = { ...this.home, fixtures: this.home.fixtures.filter((o) => o.id !== m.id) };
          this.probe(this.tryOut(m, isPart(m) && like === 'floor' ? { ...snapped(m, s, this.layout.furniture, others) } : asSpun(s)));
        });
        spins(e, m);
        return true;
      }
      // One that collides can be covered by the other: it is grabbed through it
      if (!this.sketched && ownerPiece(this.lowUnit(e.clientX, e.clientY)) !== m.id && !this.clashing.includes(m.id)) return false;
      const tap = this.sketched ? beam(e).origin.clone().setY(this.group(m.id)!.position.y) : this.beam(e.clientX, e.clientY).intersectObject(this.group(m.id)!, true)[0]?.point;
      if (!tap) return false;
      const grip = tap.clone().sub(this.group(m.id)!.position);
      if (like === 'wall') {
        grip.applyAxisAngle(new THREE.Vector3(0, 1, 0), -THREE.MathUtils.degToRad(m.turn));
        grip.z += m.size[1] / 2;
        grab(e, m, (q) => {
          const s = this.onWall(m, beam(q), grip);
          if (s) this.probe(this.tryOut(m, isPicture(m) ? this.hangOrStand(m, s) : inRow(m, s, this.layout.furniture, this.home, this.levelOnly)));
        });
      } else if (like === 'on' && !m.group) {
        grab(e, m, (q) => {
          const s = this.onSurface(m, beam(q), grip);
          if (s) this.probe(this.tryOut(m, snapped(m, asSpun(s), this.layout.furniture, this.home)));
        });
        spins(e, m);
      } else {
        const plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), -tap.y);
        grab(e, m, (q) => {
          const p = beam(q).intersectPlane(plan, new THREE.Vector3());
          if (!p || p.distanceTo(this.center) > 30) return;
          const center = [p.x - tap.x, p.z - tap.z].map((n, i) => Math.round((m.center[i] + Math.round(n * 100) / 100) * 1000) / 1000) as Point;
          const s = asSpun({ ...m, center, room: zoneAt(center, this.home)?.id ?? m.room });
          // A module goes to its sofa rather than to the wall or to other furniture
          const joined = this.wholeSofa || m.group ? s : seated(m, s, this.layout.furniture, this.home) ?? attracted(s, this.layout.furniture, this.home);
          const spun = this.spun?.turn ?? null;
          const r = this.tryOut(m, joined === s || (spun !== null && joined.turn !== spun) ? snapped(m, s, this.layout.furniture, this.home, this.wholeSofa) : joined);
          // Turned against a wall it needs some room, as with the ring
          this.probe(spun !== null && r.problems.length ? this.nearest(m, s) : r);
        });
        spins(e, m);
      }
      return true;
    };

    const joystick = (e: PointerEvent) => {
      this.endNudge();
      const m = this.chosen && this.item(this.chosen);
      if (!m || a || e.button > 0) return;
      e.stopPropagation();
      const y = this.partLevel(m) + (m.y ?? 0);
      const plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
      const bearing = (q: PointerEvent) => {
        const p = beam(q).intersectPlane(plan, new THREE.Vector3());
        return p && THREE.MathUtils.radToDeg(Math.atan2(p.x - m.center[0], p.z - m.center[1]));
      };
      // Almost edge-on, the ring does not show the angle: it turns by moving sideways
      const onEdge = Math.abs(new THREE.Vector3(m.center[0], y, m.center[1]).sub(this.camera.position).normalize().y) < 0.25;
      const start = onEdge ? null : bearing(e);
      grab(e, m, (q) => {
        const g = start === null ? (q.clientX - e.clientX) * 0.7 : (bearing(q) ?? start) - start;
        this.probeTurn(withSnap(m.turn + g));
      });
    };

    el.addEventListener('pointerdown', (e) => void (e.button > 0 || body(e)), { capture: true, signal: this.last.signal });
    el.addEventListener('pointermove', (e) => {
      if (!a || e.pointerId !== a.id) return;
      e.stopImmediatePropagation();
      // A finger tap always shakes a little
      if (!a.moved && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 4) return;
      a.moved = true;
      a.last = e;
      if (this.chosen === a.m.id) a.move(e);
    }, { capture: true, signal: this.last.signal });
    const last = (e: PointerEvent) => {
      if (!a || e.pointerId !== a.id) return;
      e.stopImmediatePropagation();
      const { moved, onTap } = a;
      this.spinnable(null);
      a = this.moving = null;
      if (e.type === 'pointercancel') {
        this.discard();
        this.onRelease([], []);
      } else if (moved) this.release();
      else onTap?.();
    };
    el.addEventListener('pointerup', last, { capture: true, signal: this.last.signal });
    el.addEventListener('pointercancel', last, { capture: true, signal: this.last.signal });
    return joystick;
  }

  private lookAround() {
    const el = this.canvas;
    const { signal } = this.last;
    let finger: { id: number; x: number; y: number } | null = null;
    let trip = 0;
    el.addEventListener('pointerdown', (e) => {
      if (finger) return;
      trip = 0;
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (this.viewMode === 'interior') el.setPointerCapture(e.pointerId);
    }, { signal });
    el.addEventListener('pointermove', (e) => {
      if (!finger || finger.id !== e.pointerId) return;
      const k = THREE.MathUtils.degToRad(this.camera.fov) / el.clientHeight;
      trip += Math.abs(e.clientX - finger.x) + Math.abs(e.clientY - finger.y);
      this.rotate((e.clientX - finger.x) * k, (e.clientY - finger.y) * k);
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }, { signal });
    const release = () => (finger = null);
    el.addEventListener('pointerup', (e) => {
      if (finger?.id !== e.pointerId) return;
      if (finger && trip < 6) this.tap(e.clientX, e.clientY, e.shiftKey);
      release();
    }, { signal });
    el.addEventListener('pointercancel', release, { signal });
    el.addEventListener('wheel', (e) => {
      if (this.viewMode !== 'interior') return;
      e.preventDefault();
      if (this.inThird) return this.approach(Math.exp(e.deltaY * 0.001));
      this.lens(THREE.MathUtils.clamp(this.camera.fov + e.deltaY * 0.03, 35, 85));
      this.repaint();
    }, { passive: false, signal });
  }

  rotate(dx: number, dy: number) {
    if (this.viewMode !== 'interior') return;
    this.turn += dx;
    if (dy) this.bobTarget = null;
    this.bob = THREE.MathUtils.clamp(this.bob + dy, -1.3, this.inThird ? 0.5 : 1.3);
    this.orient();
  }

  /** Screen position (0..1) of a point of the house, or null if it is behind. */
  projectOnto(x: number, y: number, z: number): [number, number] | null {
    const p = new THREE.Vector3(x, y, z).project(this.camera);
    return p.z > 1 ? null : [(p.x + 1) / 2, (1 - p.y) / 2];
  }
}
