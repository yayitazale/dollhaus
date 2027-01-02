import { lifted } from './levels';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { withFixed } from './fixture-changes';
import { BELOW } from './fixtures';
import { arcBlocks, minus, trimmed } from './curves';
import { cellsOf, fromRect, inside, tilesOf } from './geometry';
import { buildHouse, CEILING_GLOW, outsideLevel, prism, type House } from './house';
import { covered, frontsOf, ownerOf, setLeaf } from './leaves';
import { shine } from './glow';
import { aperture, blendDay, dayAt, dayMap, lightsOf, silhouettes, withDoorsClosed, zoneNumber } from './lights';
import { createMaterial } from './materials';
import { isShown, onShow } from './fitting';
import { isStairs } from './stairs';
import { skylightsOf } from './roofs';
import { lightUp, newFloorLight, putSilhouettes, putSpotlights, setDay } from './shading';
import type { Space } from './spaces';
import type { Home, Layout, Outline, Point, Rect, Style } from './types';
import { obstacles, setAside, zoneAt } from './walk';

/** How a floor was left: which lamps are on, and how open its doors and blinds are */
export interface Kept {
  automatic: boolean;
  night: boolean;
  lit: string[];
  doors: Map<string, number>;
  /** Tilt-and-turn windows that are only tilted */
  tilted: Set<string>;
  blinds: Map<string, number>;
  /** Cupboards, drawers and appliances left open, and how far */
  fronts: Map<string, number>;
}
/** One of the floors of the house, for those who are on another one */
export interface Floor {
  space: Space;
  /** What it looks like now, with its unfinished changes */
  design(): { style: Style; layout: Layout };
  kept?: Kept;
}

/**
 * A floor seen from another one: through the stairs, from a terrace or in the view of the whole house.
 * It is there to be looked at. It has its own copy of the materials, because each floor has its own light.
 */
export class Storey {
  readonly home: Home;
  private house: House;
  private light = newFloorLight();
  private lights;
  private lit: Set<string>;
  /** Fronts of cupboards that were left open */
  private open: [string, THREE.Object3D][] = [];
  private automatic: boolean;
  private readonly layout: Layout;
  private readonly map;
  private readonly day: Float32Array<ArrayBuffer>;

  constructor(readonly floor: Floor, readonly index: number, private night: boolean) {
    const { style, layout } = floor.design();
    this.layout = layout;
    const { kept } = floor;
    const home = (this.home = withFixed(floor.space.data, layout));
    // The nearby buildings are already those of the floor one is on
    this.house = buildHouse({ ...home, neighbours: [] }, style, layout);
    const { root, doors, furniture } = this.house;

    const closed = new Set<string>();
    for (const m of home.walls) for (const h of m.openings ?? []) {
      const open = kept?.doors.get(h.id) ?? Number(h.type === 'door' || h.type === 'gate');
      const leaf = doors.get(h.id);
      leaf?.set(open, undefined, kept?.tilted.has(h.id));
      if (leaf?.blocks) leaf.group.visible = open < 0.5;
      if (!open) closed.add(h.id);
    }
    for (const { id } of skylightsOf(home)) doors.get(id)?.set(kept?.doors.get(id) ?? 0);
    const blinds = layout.furniture.filter((m) => m.type === 'blind').map((m) => ({ m, value: kept?.blinds.get(m.id) ?? 0 }));
    for (const { m, value } of blinds) {
      const g = furniture.getObjectByName(m.id)!;
      const long = Math.max(0.001, value * ((m.y ?? 0) - (m.end as number)));
      g.getObjectByName('fabric')!.scale.y = long;
      g.getObjectByName('counterweight')!.position.y = -long - 0.0125;
    }

    this.open = [...frontsOf(this.house)].filter(([k]) => kept?.fronts.has(k));
    for (const [k, o] of this.open) setLeaf(o, kept!.fronts.get(k)!);

    const own = new Map<THREE.Material, THREE.Material>();
    const copyOf = (m: THREE.Material) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;
      if (!own.has(m)) {
        const c = m.clone();
        delete c.userData.lighting;
        c.clippingPlanes = null;
        lightUp(c, this.light);
        own.set(m, c);
      }
      return own.get(m)!;
    };
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(copyOf) : copyOf(o.material);
    });
    for (const [id, list] of this.house.glosses) this.house.glosses.set(id, list.map((m) => copyOf(m) as THREE.MeshStandardMaterial));

    const map = (this.map = dayMap(withDoorsClosed(home, closed)));
    this.day = blendDay(map, map.windows.map((w) => aperture(w, blinds.map((b) => ({ ...b, m: lifted(this.home, b.m) })))));
    setDay(map, this.day, this.light);
    this.lights = lightsOf(home, layout);
    const spotlights = this.lights.flatMap((l) => l.spotlights);
    putSilhouettes(silhouettes(withDoorsClosed(home, closed), spotlights), spotlights.length, this.light);
    this.automatic = kept?.automatic ?? true;
    const all = () => new Set(night || home.underground ? this.lights.map((l) => l.id) : []);
    this.lit = kept && (kept.night === night || !kept.automatic || home.underground) ? new Set(kept.lit) : all();
    this.turnOn();
  }

  get root() {
    return this.house.root;
  }
  /** What is not solid enough to hide what is around */
  get loose() {
    return [this.house.furniture, this.house.fixtures, this.house.hanging];
  }

  /** Where a photographer would stand to take a picture from a point, and in which room that is */
  standing(p: Point, furniture: boolean, fixtures: boolean): { at: Point; room: string | null } {
    const at = setAside(p, obstacles(this.home, onShow(this.layout, furniture, fixtures), fixtures));
    return { at, room: zoneAt(at, this.home)?.id ?? null };
  }
  daylight(p: Point) {
    return dayAt(this.map, this.day, p);
  }
  isLit(room: string | null) {
    return this.lights.some((l) => l.room === room && l.led !== 'inside' && this.lit.has(l.id));
  }
  /** Turns on the lamps of a room, and returns how to leave them as they were */
  brighten(room: string | null): () => void {
    const before = this.lit;
    const zone = zoneNumber(this.home);
    this.lit = new Set([...before, ...this.lights.filter((l) => room && zone(l.room) === zone(room)).map((l) => l.id)]);
    this.turnOn();
    return () => {
      this.lit = before;
      this.turnOn();
    };
  }

  /** Height at which it is drawn, from the floor one is on */
  putAt(y: number) {
    this.root.position.y = y;
    this.light.storey.value = y;
  }

  /** `alone`: without the one below, whose stairs are seen through the hole */
  show(yes: boolean, ceilings: boolean, roof: boolean, furniture: boolean, fixtures: boolean, alone = false) {
    this.house.fixtures.traverse((o) => o.name === BELOW && (o.visible = alone));
    this.root.visible = yes;
    this.house.ceilings.visible = ceilings;
    this.house.roof.visible = roof;
    for (const m of this.layout.furniture) {
      const g = this.house.furniture.getObjectByName(m.id) ?? this.house.hanging.getObjectByName(m.id);
      if (g) g.visible = isShown(m, furniture, fixtures);
    }
    const stairs = new Set(this.home.fixtures.filter(isStairs).map((q) => q.id));
    for (const g of this.house.fixtures.children) g.visible = fixtures || stairs.has(g.name);
    // From outside there are no ceilings for them to hang from
    this.house.hanging.visible = ceilings;
    this.house.points.visible = ceilings;
  }

  /** `day`: from 0, at night, to 1 */
  atHour(night: boolean, day: number) {
    for (const o of this.house.ceilings.children) if (o instanceof THREE.Mesh && o.material.userData.ceiling) o.material.emissiveIntensity = CEILING_GLOW * day;
    if (night === this.night) return;
    this.night = night;
    if (!this.automatic || this.home.underground) return;
    this.lit = new Set(night ? this.lights.map((l) => l.id) : []);
    this.turnOn();
  }

  private turnOn() {
    const zone = zoneNumber(this.home);
    let row = 0;
    const list: Parameters<typeof putSpotlights>[0] = [];
    for (const l of this.lights) {
      const doors = l.led === 'inside' ? this.open.filter(([k]) => ownerOf(k) === l.id).map(([, o]) => covered(o)) : null;
      const yes = doors ? doors.length > 0 : this.lit.has(l.id);
      for (const spotlight of l.spotlights) {
        if (yes && (!spotlight.behind || doors!.some(([a, b]) => Math.min(b, spotlight.behind![1]) - Math.max(a, spotlight.behind![0]) > 0.05))) list.push({ spotlight, row, zone: zone(l.room) });
        row++;
      }
      shine(this.house.glosses.get(l.id) ?? [], yes, l.look);
    }
    putSpotlights(list, this.light);
  }

  release() {
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) m.dispose();
    });
    this.light.day.value?.dispose();
    this.light.silhouettes.value?.dispose();
  }
}

const boxes = (list: [THREE.Material, number, number, number, number, number, number][]) => {
  const g = new THREE.Group();
  for (const [mat, x0, y0, z0, x1, y1, z1] of list) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
};

/** Outer wall between the ceiling of a floor and the one above, which belongs to neither. Drawn from the upper one. */
export function band({ data, style }: Pick<Space, 'data' | 'style'>, gap: number) {
  const mat = createMaterial(style.materials[style.facade]);
  const out = 0.004;
  const outer = data.walls.filter((m) => m.type === 'facade' || m.type === 'party-wall');
  // Where a double height looks at it, it stays behind the face of the wall
  const inner = data.rooms.filter((z) => z.openBelow);
  const grow = (x: number, z: number) => (inner.some((q) => inside([x, z], q.polygon)) ? -out : out);
  const g = boxes(outer.filter((m) => !m.arc).map(({ rect: [x0, z0, x1, z1] }) => {
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    return [mat, x0 - grow(x0 - 0.02, cz), -gap, z0 - grow(cx, z0 - 0.02), x1 + grow(x1 + 0.02, cz), outsideLevel(data) + 0.001, z1 + grow(cx, z1 + 0.02)];
  }));
  const curves = outer.flatMap((m) => (m.arc ? arcBlocks({ ...m.arc, inner: m.arc.inner - out, outer: m.arc.outer + out }) : []));
  if (curves.length) g.add(prisms(mat, curves, -gap, outsideLevel(data) + 0.001));
  return g;
}
const prisms = (mat: THREE.Material, all: Outline[], y0: number, y1: number) => {
  const m = new THREE.Mesh(mergeGeometries(all.map((p) => prism(p, y0, y1))), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** Roof of what a floor has outside the one above, for the view of the whole house. Drawn from the lower one. */
export function exposedRoof(lower: Home, upper: Home) {
  const mat = new THREE.MeshStandardMaterial({ color: '#b9b6af', roughness: 1 });
  if ([...lower.walls, ...upper.walls].some((m) => m.arc)) {
    // The upper floor covers what it has inside its own curves
    const slabOf = (v: Home, list: Rect[]) => list.flatMap((r) => trimmed(r, v.walls, (p) => v.rooms.some((e) => inside(p, e.polygon))));
    const above = [...(lower.pitchedRoofs ?? []).map((r) => fromRect(r.rect)), ...slabOf(upper, upper.slab), ...upper.terraces.flatMap((t) => tilesOf(t.polygon, []))];
    const parts = minus(slabOf(lower, lower.roof), above);
    const g = new THREE.Group();
    if (parts.length) g.add(prisms(mat, parts, lower.clearHeight + 0.005, lower.clearHeight + 0.26));
    return g;
  }
  const above = [...(lower.pitchedRoofs ?? []).map((r) => r.rect), ...upper.slab, ...upper.terraces.flatMap((t) => cellsOf(t.polygon, []))];
  return boxes(lower.roof.flatMap(([x0, z0, x1, z1]) => cellsOf([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], above)).map(([x0, z0, x1, z1]) => [mat, x0, lower.clearHeight + 0.005, z0, x1, lower.clearHeight + 0.26, z1]));
}
