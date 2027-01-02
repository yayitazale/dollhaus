import type { Shape } from '../server/shape.mjs';
import type { RadiatorLook } from './radiators';

export type Point = [number, number];
/** [x0, z0, x1, z1] in metres */
export type Rect = [number, number, number, number];
/** Convex polygon in plan */
export type Outline = Point[];
export type Side = 'N' | 'S' | 'E' | 'W';

export interface Site {
  latitude: number;
  longitude: number;
  /** Geographic bearing the top of the plan points to (−z), in degrees from north */
  planUpAzimuth: number;
  /** Such as `Europe/London`. Without it, the one that belongs to its longitude, with no summer time. */
  timeZone?: string;
}

/** Neighbouring volume: it only matters for its shadow and for what is seen from inside */
export interface Neighbour {
  rect: Rect;
  /** Height of its base, if it does not reach the ground */
  start?: number;
  height: number;
  color?: string;
}

/**
 * What a leaf of a window does. `from` and `to`: it turns inwards, on that side. `tilt-from` and `tilt-to`: it also tilts.
 * `slide-from` and `slide-to`: it slides that way, over the fixed pane beside it. `top` hangs from its top edge and opens outwards;
 * `bottom` stands on its bottom edge and tilts inwards. `sash`: its lower half goes up. `fixed`: it does not open.
 */
export type LeafWay = 'from' | 'to' | 'tilt-from' | 'tilt-to' | 'slide-from' | 'slide-to' | 'top' | 'bottom' | 'sash' | 'fixed';

/** How a door opens: it turns, in one leaf or two; it slides into the wall (`pocket`) or along its face (`barn`); it folds, or there is only its frame (`none`) */
export type DoorAction = 'swing' | 'double' | 'pocket' | 'barn' | 'folding' | 'none';
/** What the leaf of a door looks like. `glazed` is the one with `stainedGlass`. */
export type DoorDesign = 'flush' | 'panels' | 'grooved' | 'louvred' | 'glazed' | 'half-glazed' | 'panes' | 'steel' | 'glass';

/** What a railing looks like. `bars` are upright, `rails` horizontal; `cables`, thin steel ones; `glass` goes between posts and `frameless` has none; `parapet` is a low wall. */
export type RailingDesign = 'bars' | 'rails' | 'cables' | 'crossed' | 'glass' | 'frameless' | 'panel' | 'balusters' | 'parapet';
export interface RailingLook {
  design?: RailingDesign;
  color?: string;
}

export interface Opening {
  id: string;
  /** All those that open and close have one */
  name?: string;
  type: 'window' | 'balcony-door' | 'door' | 'entrance' | 'gate' | 'skylight';
  /** Start and end along the wall's long axis */
  from: number;
  to: number;
  sill: number;
  lintel: number;
  leaves?: number;
  /** How each leaf opens: the side on which it turns, or another way */
  hinges?: LeafWay[];
  /** Fixed panes with only a thin profile around them, as in a wall of glass, and no shutter box */
  slim?: boolean;
  /** Glazing bars of each leaf: how many panes across and up */
  bars?: [number, number];
  /** Leaf with the handle in a pair, if not the last one, or `all` if each has its own */
  doorHandle?: number | 'all';
  paneRatios?: number[];
  fixedBottom?: number;
  translucent?: boolean;
  /** Colour of the leaves and frame of a window, if different from the joinery of the house */
  color?: string;
  /** Colour of a window's inner trim */
  architrave?: string;
  /** How a door opens. Without it, it turns, or what `sliding` says. */
  action?: DoorAction;
  design?: DoorDesign;
  /** Door that hides in the wall, towards the side of `hinge`, leaving its edge and pull in sight */
  sliding?: boolean;
  hinge?: 'from' | 'to';
  /** Opening direction along the wall's short axis. On a window, only needed if it faces two rooms. */
  opens?: 1 | -1;
  stainedGlass?: boolean;
  /** Panes the glass of a stained-glass door is split into */
  panes?: number;
}

export interface Wall {
  id: string;
  type: 'facade' | 'partition' | 'pillar' | 'shaft' | 'party-wall';
  /** What it takes up. That of a curved one is worked out from its arc, and it only fills a part of it. */
  rect: Rect;
  arc?: Arc;
  openings?: Opening[];
}

/** Curve of a wall. Angles are in degrees, like the turn of an item: 0 is down the plan, 90 to the right, 180 up. */
export interface Arc {
  center: Point;
  /** From the centre to the face nearest to it, and to the other one */
  inner: number;
  outer: number;
  from: number;
  to: number;
  /** Straight pieces it is drawn with. `server/curves.mjs` works it out. */
  steps: number;
}

export interface Zone {
  id: string;
  name: string;
  surface: number;
  polygon: Point[];
  view: { pos: Point; lookAt: Point };
  /** Where its name goes, if not in the middle */
  label?: Point;
  /** In a room that some building work has made, the one of the home it was part of */
  from?: string;
  /** Shared area of the whole building: it can be walked but not furnished */
  shared?: boolean;
  /** On a terrace, what its railing looks like */
  railing?: RailingLook;
}
export interface Room extends Zone {
  ceiling: number;
  /** Id of the room it shares its light with, when there is no wall between them */
  lightsWith?: string;
  /** It has no floor: it is open to the floor below, which is as high as both. Its railing comes out where it meets another room with no wall. */
  openBelow?: boolean;
}

export interface Fixture {
  id: string;
  type: string;
  room: string;
  rect: Rect;
  /** Side the front faces */
  front: Side;
  /** It hangs from the ceiling: not in the way, and only seen from inside */
  onCeiling?: boolean;
  /** With a light of its own: under it, if it is a wall unit, or inside it, if it is a wardrobe */
  led?: boolean;
  /** What that light is like */
  glow?: LightLook;
  [option: string]: unknown;
}

/** Fixed lights: ceiling spotlights, strips and mirrors */
export interface FixedLight {
  id: string;
  name: string;
  room: string;
  points: Point[];
  elevation: number;
  strength: number;
  /** false if it shines in all directions */
  downward?: boolean;
  cool?: boolean;
  /** Light strip instead of round spotlights */
  strip?: boolean;
  /** Which one each point was, once some have been taken away */
  keys?: number[];
  /** Fixture that already draws the light */
  fixture?: string;
  glow?: LightLook;
}

/** What the light of a lamp is like. What is missing is as it comes. */
export interface LightLook {
  color?: string;
  /** Brightness: 1 is how it comes, 0.5 half */
  level?: number;
}

/** A space with its own model: the home or the garage */
/** One end of a trip. `side`: only that side of the item, seen from its foot. */
export type Spot = { entrance: string } | { balconyDoor: string } | { fixture: string } | { item: string; side?: 1 | -1 };

/** Chimney stack that comes out of a roof. Below it there is nothing: the flue inside the home is a wall of the type `shaft`. */
export interface Chimney {
  id: string;
  rect: Rect;
  /** Height of its top, pots apart */
  top: number;
  /** If it is not like the outer walls */
  color?: string;
  /** How many pots, in a line. 1 without it. */
  pots?: number;
}

/** Roof that is seen from outside, sloping or flat. Heights are those of its lower side, which is the ceiling where there is no other. */
export interface PitchedRoof {
  id: string;
  /** Outer faces of the walls it rests on, without the eaves that stick out */
  rect: Rect;
  shape: 'gable' | 'hip' | 'shed' | 'flat';
  /** Height over the outer face of the lowest walls. On a flat one, everywhere. */
  eaves: number;
  /** Height of the highest line. A flat one has none. */
  ridge?: number;
  /** How far the wall goes up around a flat roof. 0.3 without it. */
  parapet?: number;
  /** Way the ridge of a gable or hip roof runs. `x` if it is not given. */
  along?: 'x' | 'z';
  /** Where the ridge is, across it, if not in the middle */
  ridgeAt?: number;
  /** Highest side of a shed roof */
  high?: Side;
  /** How far it sticks out of the walls, the same all around or by side */
  overhang?: number | Partial<Record<Side, number>>;
  skylights?: Skylight[];
}
/** Window in a sloping roof. `rect` is what it takes up in plan. */
export interface Skylight {
  id: string;
  name: string;
  rect: Rect;
  /** It does not open */
  fixed?: boolean;
}

export interface Home {
  /** No daylight */
  underground?: boolean;
  /** Centre of rotation and corners that must be seen from outside */
  framing: { center: Point; outline: Point[] };
  /** Slab under the building */
  slab: Rect[];
  /** Room where the walk starts when coming from outside */
  entrance: string;
  clearHeight: number;
  /** With another floor above, what there is between this ceiling and that floor. `linkFloors` works it out. */
  gapAbove?: number;
  /** Where the floor above is open to this one, and how high its ceiling is there. `linkFloors` works it out. */
  openAbove?: { rect: Rect; ceiling: number }[];
  /** With rooms open to the floor below: how far down that floor is, its walls reach and the edge of this one goes. `linkFloors` works it out. */
  below?: { rise: number; walls: number; edge: number };
  /** Zone in which daylight is worked out: the house with some margin */
  map: Rect;
  /** Parts of that zone that belong to another home or to the stairwell: neither inside nor open air */
  excluded?: Rect[];
  /** What `assess` measures: trips, fronts that need room before them and rooms whose clear floor is compared */
  measure?: { routes: { name: string; from: Spot; to: Spot }[]; fronts: string[]; floor: string[] };
  site: Site;
  neighbours: Neighbour[];
  walls: Wall[];
  rooms: Room[];
  terraces: Zone[];
  bulkheads: { id: string; room: string; rect: Rect; elevation: number; color?: string }[];
  fixtures: Fixture[];
  /** Those the home writes that are shown as pieces: `src/as-pieces.ts` */
  converted?: Fixture[];
  lights: FixedLight[];
  /** Points of fixed lights that are now the light of the wall unit they were under. `server/strips.mjs` works it out. */
  strips?: { light: string; key: string; fixture: string }[];
  railings: Point[][];
  /** How far you can walk where there is no wall */
  bounds?: Point[][];
  dividers: Point[][];
  /** Flat roof, or what there is between this floor and the next */
  roof: Rect[];
  pitchedRoofs?: PitchedRoof[];
  chimneys?: Chimney[];
}

export interface MaterialDef {
  /** `veneer` is continuous wood, without planks: tabletops and doors */
  type: 'plain' | 'wood' | 'veneer' | 'tile' | 'brick' | 'concrete' | 'marble' | 'granite' | 'terrazzo' | 'fabric' | 'leather' | 'carpet';
  /** What a fabric looks like up close */
  weave?: 'linen' | 'wool' | 'boucle' | 'velvet' | 'corduroy';
  /** What a carpet looks like up close. `cut` if it does not say. */
  pile?: 'cut' | 'loop' | 'ribbed' | 'long';
  /** In the finishes of a house, what the web calls it. Without a name it is not offered for other surfaces. */
  name?: string;
  color: string;
  joint?: string;
  /** Tile, brick or carpet tile, in metres: long side first */
  piece?: [number, number];
  /** Plank, in metres: length and width */
  plank?: [number, number];
  /** Each row of tiles starts half a piece after the previous one */
  staggered?: boolean;
  /** How much the tone changes from one piece to another, from 0 to 1 */
  variation?: number;
  /** From 0 (mirror) to 1 (matte) */
  roughness?: number;
  metal?: number;
  /** Degrees the pattern is turned. With 0, the long side is horizontal seen in plan or from the front. */
  turn?: number;
  /** Planks or elongated tiles laid in herringbone. With turn 0, the tips point along the horizontal. */
  herringbone?: boolean;
}

/** What can change material in a room. Fronts are those of kitchens, wardrobes and washbasins. */
export type Surface = 'floor' | 'wall' | 'worktop' | 'fronts';

/** Catalogue material */
export interface Material {
  id: string;
  name: string;
  /** Group it comes under in the web */
  kind: string;
  /** `item` is wood, stone and lacquer; `upholstery`, the fabric or leather of seats and beds */
  appliesTo: (Surface | 'item' | 'upholstery')[];
  def: MaterialDef;
  /** For a shop product */
  mark?: string;
  reference?: string;
  link?: string;
}

/** What was chosen for a surface: catalogue material, colour and orientation. What is missing stays as it was. */
export interface Placed {
  material?: string;
  color?: string;
  turn?: number;
  herringbone?: boolean;
}

/** Skirting board of a room: what was chosen for it, whether there is one and how tall it is */
export interface SkirtingLook extends Placed {
  on?: boolean;
  height?: number;
}

export interface Style {
  id: string;
  name: string;
  materials: Record<string, MaterialDef>;
  joinery: { doors: string; windows: string; skirting: string };
  facade: string;
  /** Tiles of the sloping roofs. Without it, clay ones. */
  roof?: string;
  /** `turn`: which way the floor planks run, if it is wood. It also applies to any other wood put there. */
  rooms: Record<string, { floor: string; turn?: number; wall?: string; ceiling?: string; skirting?: boolean; worktop?: string; fronts?: string } & RoomExtras>;
  /** Material of a door or a window that is not like the others, by its id. It goes before the colour of `joinery`. */
  openings?: Record<string, string>;
}
/** What a room can have besides its usual finishes */
export interface RoomExtras {
  /** Material and height, if they are not those of all the skirting boards */
  skirtingMaterial?: string;
  skirtingHeight?: number;
  /** Material of a single wall. Each one is called after the id of the wall and the way it looks, as in `hall-study:E`. */
  walls?: Record<string, string>;
}

/** Style that starts from another and only says what changes */
export interface DerivedStyle {
  id: string;
  name: string;
  base: string;
  /** Colour by room; `painted` stands for all those without tiles */
  walls?: Record<string, string>;
  /** Floor id by room; `wood` stands for all those that are wood today */
  floors?: Record<string, string>;
  /** Material id by room; `all` stands for all those with a worktop or fronts */
  worktops?: Record<string, string>;
  fronts?: Record<string, string>;
  furniture?: Record<string, Partial<Furniture>>;
}

export interface Furniture {
  id: string;
  /** On a new item: id of the current item whose style colours it shares */
  like?: string;
  name: string;
  type: string;
  room: string;
  center: Point;
  /** Width, depth and height in metres */
  size: [number, number, number];
  /** Degrees: 0 faces the south of the plan, 90 the east, 180 the north, 270 the west */
  turn: number;
  /** Height of its base above the floor */
  y?: number;
  color?: string;
  /** Catalogue material it is made of; `color` is its tone */
  finish?: string;
  /** Without a `color` or a `top`, the one it has where its room has not chosen its fronts or its worktop */
  usual?: string;
  usualTop?: string;
  /** The built-in element of the home it takes the place of */
  was?: string;
  /** Held where it is by the person: it is neither moved nor given another size */
  locked?: boolean;
  /** Pieces that may overlap each other, such as a table and its chairs */
  cluster?: string;
  /** Pieces the person has put together, which move as one. Empty: taken out of the ones it came with. */
  group?: string;
  /** Real plan when it is not a rectangle, in local coordinates */
  footprint?: Rect[];
  /** The light it gives, if it is a lamp */
  glow?: LightLook;
  /** With a light of its own: under it, if it is a wall unit, or inside it, if it is a built-in wardrobe */
  led?: boolean;
  /** Its own shape, part by part: it is drawn with it instead of as its `type` */
  shape?: Shape;
  /** What the front of a built-in microwave is like. Black without it. */
  face?: MicrowaveFace;
  [option: string]: unknown;
}
export type MicrowaveFace = 'black' | 'steel' | 'white';

/** Proposal that starts from another layout and only says what changes */
export interface DerivedLayout {
  id: string;
  name: string;
  base: string;
  /** Id of the proposal it came from when it was split by rooms, to open designs saved with it */
  formerly?: string;
  /** What is gained and what is lost, in one or two sentences read on the web */
  reason: string;
  furniture?: Record<string, Partial<Furniture>>;
  added?: Furniture[];
  /** Kitchen, bathroom or wardrobe work that comes with the proposal */
  fixtures?: FixtureChanges;
  /** What a design of the whole house changes on this floor. All the floors have their part, with the same `id`, and it is put on or taken off all of them at once. */
  house?: true;
}

/** What can change in a window, a door or any other opening: its place along the wall, its height, its type and the way it opens */
export type OpeningChange = Partial<Pick<Opening, 'from' | 'to' | 'sill' | 'lintel' | 'leaves' | 'hinges' | 'paneRatios' | 'fixedBottom' | 'slim' | 'bars' | 'action' | 'design' | 'hinge' | 'opens'>>;
/** An opening as a plan has it. One that the home does not have says which wall it is in and what it is, and one that has been closed up is `removed`. */
export interface OpeningPlace extends OpeningChange {
  wall?: string;
  type?: 'door' | 'window' | 'balcony-door';
  name?: string;
  removed?: true;
}
/** An inner wall in another place, or taken away. One that the home does not have is new. */
export interface WallPlace {
  rect?: Rect;
  /** Instead of `rect`, if it is curved */
  arc?: Omit<Arc, 'steps'>;
  removed?: true;
}
/** Where one room ends and another starts with no wall, along the plan. `removed`: one that the home has there and is no more. */
export interface LimitPlace {
  line: Rect;
  removed?: true;
}
/** What a room is called and, once some wall is in another place, a point that tells which one it is. `from`: a new one, and the room of the home it was part of. */
export interface RoomPlace {
  name?: string;
  at?: Point;
  from?: string;
}
/** Parts of the plan changed in a design: walls, openings, fixtures, railings and the points of the fixed lights, by id. A point that is `null` has been taken away. */
export interface PlanChanges {
  /** Only those inside: the outside is the same in all the plans of a home */
  walls?: Record<string, WallPlace>;
  /** Where two rooms meet with no wall between them */
  limits?: Record<string, LimitPlace>;
  openings?: Record<string, OpeningPlace>;
  fixtures?: Record<string, FixturePlace>;
  lights?: Record<string, Record<string, Point | null>>;
  /** Whether each wall unit or wardrobe of the home has its light */
  leds?: Record<string, boolean>;
  /** What the railing of each terrace, and of the stairs, looks like */
  railings?: Record<string, RailingLook>;
  /** Sockets, switches and lights: where those of the home have been moved, or which ones have been added */
  points?: Record<string, PointPlace>;
  /** What the rooms and terraces are called, and which ones there are */
  rooms?: Record<string, RoomPlace>;
}
/** Where a fixture of the home is and, if it is a radiator, what it looks like. Neither one that is `waiting`, because it does not fit where it was, nor one that has been `removed` is drawn. They keep where they were. */
export type FixturePlace = Partial<Pick<Fixture, 'rect' | 'front' | 'room'>> & RadiatorLook & { waiting?: true; removed?: true };
/** Where a socket, a switch or a light is */
export interface PointPlace {
  /** Which piece of the catalogue it is, if it does not come with the home */
  from?: string;
  room?: string;
  center?: Point;
  turn?: number;
  y?: number;
  /** Of a strip, which is cut to measure */
  size?: [number, number, number];
  /** One of the home that has been taken away */
  removed?: true;
}

/** What a proposal or a design changes in the plan. The data of the home is not touched. */
export interface FixtureChanges {
  /** Takes away everything that is built in */
  none?: boolean;
  changes?: Record<string, Partial<Fixture>>;
  added?: Fixture[];
  walls?: PlanChanges['walls'];
  limits?: PlanChanges['limits'];
  openings?: PlanChanges['openings'];
  lights?: PlanChanges['lights'];
  leds?: PlanChanges['leds'];
  railings?: PlanChanges['railings'];
  rooms?: PlanChanges['rooms'];
}

/** Piece that can be added from the web */
export type CatalogPiece = Partial<Furniture> & Pick<Furniture, 'size'> & { id: string; name: string; type: string; category?: string; /** Placed with its back against the wall */ againstWall?: boolean };

export interface Palette {
  id: string;
  name: string;
  /** Wall, sofa, light textiles, chairs, accent and dark */
  colors: string[];
}

export interface Layout {
  id: string;
  name: string;
  furniture: Furniture[];
  /** What is no longer in the house but stays in the catalogue, so that saved designs that use it do not lose it */
  retired?: Furniture[];
  fixtures?: FixtureChanges;
  /** What of the home is shown as pieces, and the catalogue they are made from: `src/as-pieces.ts` */
  converted?: Fixture[];
  catalog?: CatalogPiece[];
  /** Colour and brightness given to the lights in a design, by id: a lamp or a fixed light of the home */
  glow?: Record<string, LightLook>;
}
