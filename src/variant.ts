import { canIntegrate, FACES, hasFace } from './appliances';
import { bareStyle } from '../server/bare.mjs';
import { faults, ID, isObject } from '../server/pieces.mjs';
import { translateData } from '../server/i18n.mjs';
import { LANG, ORIGINALS, t } from './i18n';
import { finishOf } from './finish';
import { builderOf } from './furniture';
import { isFile } from './own-images';
import { cleanLook } from './glow';
import { ledFor, ledForFixture } from './leds';
import { withPiece, MATERIAL, MATERIALS } from './material-catalog';
import { DATA } from './data';
import { withLoad, driving, isPoint, problems, underCeiling, wallMissing } from './fitting';
import { SPACES, type Space } from './spaces';
import { existing } from './existing';
import { builtInOf } from './as-pieces';
import { isBuiltIn } from './built-in';
import { isExtendable } from './extendable';
import { canBeLikeWall, canWash } from './sanitary';
import { isEnclosure } from './wet-room';
import { withFixed, withPlan } from './fixture-changes';
import { roomFor, withWalls } from './walls';
import { cleanPlan, isSource, spotlightAt } from './parts';
import { FRAME, isPicture, MOUNT } from './pictures';
import { floorOf } from './materials';
import { joineryOf, openingIds, SKIRTING_LIMITS, PAINTED, skirtingOf, suits, wallSides } from './surfaces';
import { turning } from './move';
import { combinable, unfold, incompatible } from './proposals';
import type { LightLook, MaterialDef, Layout, PlanChanges, DerivedLayout, SkirtingLook, Style, DerivedStyle, Furniture, Palette, CatalogPiece, Placed, Point, Surface, Home } from './types';
import type { Plan, Works } from './works';
import { currentId, spaceOf, WHOLE } from '../server/floors.mjs';

export { currentId, spaceOf, WHOLE };

export const FLOORS = MATERIALS.filter((m) => m.appliesTo.includes('floor'));

export const PALETTES: Palette[] = DATA.palettes;
/** Print with the person's own image: it is not in the catalogue */
export const SHEET: CatalogPiece = { id: 'print', name: t('Your own print'), type: 'picture', size: [0.5, 0.03, 0.7], frame: '#1b1b1b' };
/** Without those this version cannot draw: a pack can be made for a newer one */
const BUILT_IN = [...DATA.catalog.furniture, ...DATA.catalog.pictures].filter((p) => builderOf(p as Furniture));
/** First what is already in the house, then the rest */
const TODO = [...existing(SPACES, BUILT_IN), ...BUILT_IN];
/** Turned off in the administration: they are still drawn where they are, but nobody is offered them */
const OFF = new Set(DATA.catalog.off);
export const FURNITURE_CATALOG = TODO.filter((p) => p.type !== 'picture' && !OFF.has(p.id));
export const PICTURE_CATALOG = TODO.filter((p) => p.type === 'picture' && !OFF.has(p.id));
const PIECES = new Map([...TODO, SHEET].map((p) => [p.id, p]));
export const pieceById = (id: string) => PIECES.get(id);
export const allPieces = () => PIECES.values();
/** Pieces that came inside a design from another server, as their files say. They are drawn, but they are not offered. */
const CARRIED = new Map<string, CatalogPiece>();
/** The original of a piece of a pack, to share it */
export const originalOf = (id: string) => ORIGINALS.get(id) ?? CARRIED.get(id);
const localized = (p: CatalogPiece): CatalogPiece => translateData({ ...p }, t);
/** Takes the pieces a design brings and the catalogue does not have. What is not valid is as if it did not come. */
export function carry(pieces: unknown) {
  if (!isObject(pieces)) return;
  for (const [id, x] of Object.entries(pieces as Record<string, unknown>).slice(0, 60)) {
    if (PIECES.has(id) || !isObject(x)) continue;
    const [pack, key, more] = id.split('/');
    const { id: _, image, ...rest } = x as CatalogPiece;
    if (more !== undefined || !ID.test(pack) || !ID.test(key ?? '') || faults({ ...rest, ...(image !== undefined && { image: 'a.jpg' }) }).length || !builderOf(rest as Furniture)) continue;
    if (image !== undefined && !(typeof image === 'string' && image.length < 700_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image))) continue;
    const p = { ...rest, ...(image !== undefined && { image }), id } as CatalogPiece;
    CARRIED.set(id, p);
    PIECES.set(id, localized(p));
  }
}
/** The pieces of the catalogue that a design, or a plan, is made with */
const sourcesOf = (d: Pick<Partial<Variant>, 'added' | 'fittings' | 'plan'> & Pick<PlanChanges, 'points'>): string[] => [
  ...(d.added ?? []).map((n) => n.from), ...Object.values(d.fittings ?? {}),
  ...[d.points, d.plan?.points].flatMap((all) => Object.values(all ?? {}).flatMap((p) => p.from ?? [])),
];
/**
 * A design with the pieces of packs it uses inside, so that it can be opened where they are not. Without `all`, only those that are not in
 * this catalogue either: otherwise they would be lost on saving it.
 */
export function withPieces<T extends Variant | HouseVariant | Plan>(v: T, all = false): T {
  const designs = 'floors' in v ? Object.values((v as HouseVariant).floors) : [v as Variant];
  const pieces = [...designs, v as Partial<Variant>].flatMap(sourcesOf).flatMap((from) => {
    const p = all || !ORIGINALS.has(from) ? originalOf(from) : undefined;
    return p ? [[from, p] as const] : [];
  });
  return pieces.length ? { ...v, pieces: Object.fromEntries(pieces) } : v;
}
/** Puts in the catalogue pieces that have just been written in a pack of the server */
export function addToCatalog(pieces: CatalogPiece[]) {
  for (const original of pieces.filter((p) => builderOf(p as Furniture))) {
    ORIGINALS.set(original.id, original);
    const p = localized(original);
    PIECES.set(p.id, p);
    for (const list of [FURNITURE_CATALOG, PICTURE_CATALOG]) {
      const i = list.findIndex((q) => q.id === p.id);
      const goes = (list === PICTURE_CATALOG) === (p.type === 'picture');
      if (i >= 0) list.splice(i, 1, ...(goes ? [p] : []));
      else if (goes) list.push(p);
    }
  }
}
/** Colours that can be changed on each item */
export const COLORS: [string, string][] = [['color', t('Colour')], ['cover', t('Bedding')], ['legs', t('Legs')], ['frame', t('Frame')], ['mount', t('Mount')], ['ceiling', t('Ceiling')], ['top', t('Worktop')], ['blades', t('Blades')]];

/** Which palette colour each type of item takes */
const FROM_PALETTE: Record<string, [string, number][]> = {
  sofa: [['color', 1]], 'sofa-module': [['color', 1]], 'modular-sofa': [['color', 1]], 'straight-sofa': [['color', 1]], easychair: [['color', 4]], armchair: [['color', 4]], 'reclined-armchair': [['color', 4]], pouf: [['color', 4]], chair: [['color', 3]], lounger: [['color', 4]], cot: [['cover', 2]], 'changing-unit': [['cover', 2]],
  bed: [['cover', 2]], 'made-bed': [['cover', 2]], rug: [['color', 2]], 'round-rug': [['color', 2]], table: [['legs', 5]], 'round-table': [['legs', 5]], 'tv-unit': [['color', 5]],
};

/** Piece added from the web: which catalogue piece it comes from and where it is */
export interface New {
  id: string;
  from: string;
  room: string;
  center: Point;
  turn: number;
  y?: number;
  name?: string;
  size?: Furniture['size'];
  /** Height a blind comes down to */
  end?: number;
  /** Own print: the name of its file in the server, or embedded and shrunk */
  image?: string;
  /** Chair added when opening a table: it goes with its other chairs and is dressed like one of them */
  cluster?: string;
  like?: string;
}
/** A piece that is no longer in the catalogue. It is kept with what was changed on it, and goes back to its place when its pack is there again. */
export interface Lost extends New {
  changes?: Partial<Furniture>;
}
export const mount = (n: New): Furniture => {
  const { category: _, ...p } = PIECES.get(n.from)!;
  return { ...p, ...n } as unknown as Furniture;
};

/** What has changed from the current house. It never touches the measurements of the home. In a house with several floors, it is the part of one of them: they are opened and saved all at once. */
/** What was chosen for a room: its own style, each surface, its skirting board and any wall that is not like the rest */
export type RoomLook = { style?: string; skirting?: SkirtingLook; walls?: Record<string, Placed> } & Partial<Record<Surface, Placed>>;

export interface Variant {
  id: string;
  name: string;
  /** Starting style */
  style: string;
  /** Chosen layout proposals, which can go together. Empty: as it is now. */
  proposals: string[];
  /** Palette that changes painted walls and upholstery throughout the house */
  palette?: string;
  /** By room: its own style and what was chosen for each surface */
  rooms: Record<string, RoomLook>;
  /** By door or window: its material and its colour */
  openings?: Record<string, Placed>;
  /** By item: only the changed properties */
  furniture: Record<string, Partial<Furniture>>;
  added?: New[];
  /** Which piece of the catalogue goes in a light point, a socket or a switch, by its id, if not the one that came with it. A spotlight of the home is `light#point`. */
  fittings?: Record<string, string>;
  /** Added pieces that are not in the catalogue now: they are not drawn */
  lost?: Lost[];
  /** Windows, doors, radiators, fixtures, sockets and light points that have been moved, and names of rooms */
  plan?: PlanChanges;
  /** Colour and brightness of the lights, by id: a lamp or a fixed light of the home */
  lights?: Record<string, LightLook>;
  /** Starts from nothing: neither today's furniture nor what is built in */
  empty?: boolean;
  /** Saved and protected: it is opened and copied, but not changed or deleted */
  locked?: boolean;
  /** Its plan: the building work it goes on, in a file of its own. Designs saved before there were plans do not have it. */
  of?: string;
  /** Its plan was changed after it was made, and something collides */
  adjust?: true;
  /** Which space it belongs to. Variants of the home do not have it. */
  space?: string;
  /** What it started from, to know on saving whether someone has saved it since: the version of its file and the building work of its plan. It is not saved. */
  base?: { own?: string; works?: Works };
}
/** How a design of a house with several floors is saved: that of each one goes inside, in `floors` */
export interface HouseVariant extends Pick<Variant, 'id' | 'name' | 'locked' | 'of' | 'adjust'> {
  space: string;
  floors: Record<string, Partial<Variant>>;
}

export const inWhite = (style = 'current'): Variant => ({ id: '', name: '', style, proposals: [], rooms: {}, furniture: {} });

/** Style with everything in the colour of cement, whatever the finishes of the home are */
export const CEMENT = '~cement';
const cementOf = (base: Style) => {
  const ids = Object.keys(base.rooms);
  const inside = (id: string) => !!base.rooms[id].wall;
  return bareStyle(ids.filter(inside), ids.filter((id) => !inside(id)));
};
/** The finishes a design starts from, room by room, before what its style changes */
export function startOf(base: Style, goes: Variant): Style {
  // A room that the building work has made begins with the finishes of the one it was part of
  const made = Object.entries(goes.plan?.rooms ?? {}).filter(([id, p]) => !base.rooms[id] && (p.from ? base.rooms[p.from] : p.at));
  if (made.length) {
    // One drawn from nothing has nowhere to take them from: it starts in cement
    const drawn = bareStyle(made.filter(([, p]) => !p.from).map(([id]) => id), []);
    base = { ...base, materials: { ...drawn.materials, ...base.materials }, rooms: { ...base.rooms, ...drawn.rooms, ...Object.fromEntries(made.filter(([, p]) => p.from).map(([id, p]) => [id, base.rooms[p.from!]])) } };
  }
  const isCement = (id: string) => (goes.rooms[id]?.style ?? goes.style) === CEMENT;
  if (goes.style !== CEMENT && !Object.keys(base.rooms).some(isCement)) return base;
  const cement = cementOf(base);
  return {
    ...(goes.style === CEMENT ? { ...base, joinery: cement.joinery, facade: cement.facade, openings: undefined } : base),
    materials: { ...base.materials, ...cement.materials },
    rooms: Object.fromEntries(Object.keys(base.rooms).map((id) => [id, (isCement(id) ? cement : base).rooms[id]])),
  };
}

/** Whether what a room starts from is not today's: a style or a palette, which are no longer offered but some saved designs have, or cement. Without a room, any of them. */
export function oldLook(goes: Variant, derived: DerivedStyle[], room = ''): 'style' | 'cement' | undefined {
  const own = room ? goes.rooms[room]?.style : undefined;
  const styles = [own ?? goes.style, ...(room ? [] : Object.values(goes.rooms).map((r) => r.style))];
  if ((!own && PALETTES.some((p) => p.id === goes.palette)) || derived.some((x) => styles.includes(x.id))) return 'style';
  return styles.includes(CEMENT) ? 'cement' : undefined;
}
/** Back to today's finishes, in a room or in all of them. What was chosen one by one stays. */
export function asToday(goes: Variant, room = '') {
  if (room) {
    const { style: _, ...rest } = goes.rooms[room] ?? {};
    goes.rooms[room] = goes.style === 'current' && !goes.palette ? rest : { ...rest, style: 'current' };
    return;
  }
  goes.style = 'current';
  delete goes.palette;
  for (const r of Object.values(goes.rooms)) delete r.style;
}

/** What the designs of a floor are saved under: the whole house, if it has more */
export const savedUnder = (e: Pick<Space, 'id' | 'house'>) => (e.house ? WHOLE : e.id);
/** A floor with nothing changed: as the files of the home say or, if there is only its plan, empty */
export const untouched = (e: Pick<Space, 'bare'>): Variant => (e.bare ? { ...inWhite(CEMENT), empty: true } : inWhite());
/** Designs every space has without anyone saving them: today's, as the files of the home say, and the empty one, which never changes */
export function builtIn(space: Pick<Space, 'id' | 'current' | 'date' | 'bare' | 'house'>): Variant[] {
  const { current, date, bare } = space.house ?? space;
  const day = date ? new Date(`${date}T12:00`) : null;
  const name = day && !Number.isNaN(day.getTime()) ? t('Current, {0}', day.toLocaleDateString(LANG, { day: 'numeric', month: 'short', year: 'numeric' })) : current;
  const own = space.id !== 'home' && { space: space.id };
  return [
    ...(bare ? [] : [{ ...untouched(space), ...own, id: currentId(savedUnder(space)), name }]),
    { ...inWhite(CEMENT), ...own, id: 'empty', name: t('Empty, in cement'), empty: true },
  ];
}

/** The same, written always in the same order and without what is empty */
export const inOrder = (x: unknown): unknown => {
  if (Array.isArray(x)) return x.map(inOrder);
  if (!x || typeof x !== 'object') return x;
  const all = Object.entries(x).map(([k, v]) => [k, inOrder(v)] as const).filter(([, v]) => v !== undefined && !(v && typeof v === 'object' && !Object.keys(v).length));
  return Object.fromEntries(all.sort(([a], [b]) => (a < b ? -1 : 1)));
};
/** Whether two designs look the same, whatever they are called */
export function sameDesign(a: Variant, b: Variant) {
  const [x, y] = [a, b].map(({ id: _, name: _n, locked: _l, space: _s, of: _o, adjust: _a, base: _b, ...v }) => JSON.stringify(inOrder(v)));
  return x === y;
}

/** Inner rooms affected by "the whole house": painted ones for walls, wooden ones for floors */
export const painted = (base: Style) => Object.keys(base.rooms).filter((id) => base.materials[base.rooms[id].wall ?? '']?.type === 'plain');
export const wooden = (base: Style) => Object.keys(base.rooms).filter((id) => base.materials[base.rooms[id].floor].type === 'wood');
/** Rooms where "the whole house" changes a surface. Without wooden floors, as in the garage, all the inner ones. */
export function range(s: Surface, base: Style, v: Home): string[] {
  if (s === 'wall') return painted(base);
  if (s === 'floor') return wooden(base).length ? wooden(base) : v.rooms.map((e) => e.id);
  return withPiece(s, builtInOf(v));
}

/** What surrounds a picture and what it shows, which stay when it goes back to its place */
const PICTURE_KEYS = ['frameWidth', 'mountWidth', 'image'];
const LOOK_KEYS = [...COLORS.map(([k]) => k), 'finish'];
/** Leaves only the looks of what was changed on an item, whether it is locked and what it is grouped with */
const onlyColors = (m: Partial<Furniture>): Partial<Furniture> => ({ ...Object.fromEntries(LOOK_KEYS.filter((k) => m[k]).map((k) => [k, m[k]])), ...Object.fromEntries(PICTURE_KEYS.filter((k) => m[k] !== undefined).map((k) => [k, m[k]])), ...(m.led !== undefined && { led: m.led }), ...(m.locked !== undefined && { locked: m.locked }), ...(m.group !== undefined && { group: m.group }) });

/** What worktops and fronts are like when only their colour is changed */
const PLAINS: Partial<Record<Surface, MaterialDef>> = { worktop: { type: 'plain', color: '#39332f', roughness: 0.35 }, fronts: { type: 'plain', color: '#f2f2ef', roughness: 0.25 } };
/** Starting material of a surface, if the finishes of the house do not give it */
export const defOf = (e: Style, id: string, s: Surface): MaterialDef => (s === 'floor' && e.rooms[id] ? floorOf(e, id) : e.materials[e.rooms[id]?.[s] ?? '']) ?? PLAINS[s] ?? { type: 'plain', color: '#e9e7e1' };
/** A piece as the one that has been chosen to go in its place, if it is another one */
function fitted(m: Furniture, fittings: Record<string, string> | undefined, v?: Home): Furniture {
  const from = fittings?.[m.id];
  if (!from || !PIECES.has(from)) return m;
  const piece = mount({ id: m.id, from, room: m.room, center: m.center, turn: m.turn, ...(m.y !== undefined && { y: m.y }) });
  return v ? underCeiling(piece, v) : piece;
}
/** The sockets, switches and lights where the plan says, and what goes in each one */
function wired(d: Layout, { plan, fittings }: Variant, v?: Home): Layout {
  const points = plan?.points;
  if (!points && !fittings) return d;
  const now = v && withWalls(v, plan);
  const own = new Set(d.furniture.map((m) => m.id));
  const furniture = [
    ...d.furniture.filter((m) => !points?.[m.id]?.removed).map((m): Furniture => {
      const { from: _, removed: _r, ...place } = points?.[m.id] ?? {};
      return { ...m, ...place };
    }),
    ...Object.entries(points ?? {}).filter(([id, p]) => p.from && !p.removed && !own.has(id) && PIECES.has(p.from)).map(([id, p]) => mount({ id, ...p } as New)),
  ].map((m) => fitted(m, fittings, now));
  // A spotlight of the home leaves its place to the lamp that goes there
  const lights = { ...d.fixtures?.lights };
  for (const id of Object.keys(fittings ?? {})) {
    const at = v && spotlightAt(v, id);
    if (!at) continue;
    const moved = lights[at.light]?.[at.key];
    if (moved === null) continue;
    const m = { id, type: '', name: '', room: at.room, center: moved ?? at.center, turn: 0, size: [0, 0, 0] } as Furniture;
    const lamp = fitted(m, fittings, now);
    if (lamp === m) continue;
    lights[at.light] = { ...lights[at.light], [at.key]: null };
    furniture.push(lamp);
  }
  return { ...d, furniture, ...(Object.keys(lights).length && { fixtures: { ...d.fixtures, lights } }) };
}
/** What a design changes on an item. Where a point is, its plan says, if it says anything. */
function changesOf(goes: Variant, id: string): Partial<Furniture> | undefined {
  const c = goes.furniture[id];
  if (!c || !goes.plan?.points?.[id]) return c;
  const { center: _c, turn: _t, room: _r, y: _y, size: _s, removed: _g, ...rest } = c;
  return rest;
}

/** Each thing in the room where it is now, once the walls of the plan are others. A plan can change under a layout that was made before. */
const housed = <T extends Pick<Furniture, 'room' | 'center'>>(all: T[], goes: Variant, v?: Home): T[] => {
  const now = v && withWalls(v, goes.plan);
  if (!now || now.rooms === v.rooms) return all;
  return all.map((m) => {
    const room = roomFor(now, m.room, m.center);
    return room === m.room ? m : { ...m, room };
  });
};

/** The layout a design starts from, today's with its proposals or nothing at all, and what it moves in the plan */
export const layoutOf = (dist: Layout, goes: Variant, proposals: DerivedLayout[], v?: Home): Layout =>
  wired(withPlan(goes.empty ? { ...dist, furniture: [], fixtures: { none: true } } : unfold(dist, ...proposals.filter((x) => goes.proposals.includes(x.id))), goes.plan), goes, v);

/** Back to today's layout: no proposals but the `designs` of its plan, no moved furniture and only the building work of its plan. What was added stays if it fits. */
export function withoutProposals(goes: Variant, v: Home, dist: Layout, proposals: DerivedLayout[], works?: PlanChanges, designs: string[] = []): Setting {
  const before = collisions(goes, v, dist, proposals);
  delete goes.empty;
  goes.proposals = [...designs];
  delete goes.plan;
  if (works) goes.plan = structuredClone(works);
  const additions = new Set(goes.added?.map((n) => n.id));
  for (const [id, m] of Object.entries(goes.furniture)) if (!additions.has(id)) goes.furniture[id] = onlyColors(m);
  return { replaced: [], ...reposition(goes, before, v, dist, proposals) };
}

/** What had to be touched so that everything still fits */
export interface Setting {
  /** Proposals that left because they collided with the chosen one */
  replaced: string[];
  /** Furniture moved by hand that has gone back to its place */
  returned: number;
  /** Added pieces that no longer fit */
  outside: number;
}

/** Puts or removes a proposal. It respects colours and moved furniture that is not in the way. */
export function toggleProposal(goes: Variant, id: string, v: Home, dist: Layout, proposals: DerivedLayout[]): Setting {
  const before = collisions(goes, v, dist, proposals);
  delete goes.empty;
  const p = proposals.find((x) => x.id === id)!;
  const placed = goes.proposals.includes(id);
  const matching = placed ? [p] : proposals.filter((q) => goes.proposals.includes(q.id) && incompatible(v, dist, q, p));
  goes.proposals = goes.proposals.filter((x) => !matching.some((q) => q.id === x));
  if (!placed) goes.proposals.push(id);
  // What a proposal moves goes where it says
  for (const q of [p, ...matching])
    for (const m of [...Object.keys(q.furniture ?? {}), ...(q.added ?? []).map((n) => n.id)]) {
      const c = goes.furniture[m];
      if (c) goes.furniture[m] = { ...onlyColors(c), ...(c.removed === true && { removed: true }) };
    }
  return { replaced: placed ? [] : matching.map((q) => q.name), ...reposition(goes, before, v, dist, proposals) };
}

/** Chairs added when opening a table leave if the table goes back to its starting length */
function withoutDiners(goes: Variant, d: Layout) {
  const openOnes = new Set(d.furniture.filter((m) => isExtendable(m) && goes.furniture[m.id]?.size).map((m) => m.cluster));
  const leftOver = (goes.added ?? []).filter((n) => n.cluster && !openOnes.has(n.cluster));
  if (!leftOver.length) return;
  goes.added = goes.added!.filter((n) => !leftOver.includes(n));
  for (const n of leftOver) delete goes.furniture[n.id];
}
/** Furniture of a variant where it is, without styles */
export const placedOnes = (goes: Variant, d: Layout, v: Home) => everyOne(goes, d, v).filter((m) => !m.waiting);
/** The same, with what is waiting for another place */
export const everyOne = (goes: Variant, d: Layout, v: Home) => housed([...d.furniture, ...(goes.added ?? []).map(mount)].map((m): Furniture => ({ ...m, ...changesOf(goes, m.id) })).filter((m) => !m.removed), goes, v);
/** What collides, by item */
function collisions(goes: Variant, v: Home, dist: Layout, proposals: DerivedLayout[], otherWalls = false) {
  const d = layoutOf(dist, goes, proposals, v);
  const all = placedOnes(goes, d, v);
  const work = withFixed(v, d);
  return { all, problems: new Map(all.map((m) => [m.id, [...problems(m, all, work), ...(otherWalls ? wallMissing(m, work) : [])]])) };
}
/** What collides in a design and did not in any of these others, by item. What the files of the home already have, or what was saved before, is nobody's fault now. */
export function clashes(goes: Variant, known: Variant[], v: Home, dist: Layout, proposals: DerivedLayout[]): Map<string, string[]> {
  const otherWalls = Object.keys(goes.plan?.walls ?? {}).length + Object.keys(goes.plan?.limits ?? {}).length > 0;
  const wrong = [...collisions(goes, v, dist, proposals, otherWalls).problems].filter(([, p]) => p.length);
  if (!wrong.length) return new Map();
  const before = known.map((q) => collisions(q, v, dist, proposals, otherWalls).problems);
  return new Map(wrong.map(([id, p]): [string, string[]] => [id, p.filter((x) => !before.some((q) => q.get(id)?.includes(x)))]).filter(([, p]) => p.length));
}
/** Puts back what was moved by hand and now collides, with its cluster and what it carries, and removes added pieces that no longer fit */
function reposition(goes: Variant, before: ReturnType<typeof collisions>, v: Home, dist: Layout, proposals: DerivedLayout[]) {
  let [returned, outside] = [0, 0];
  for (;;) {
    withoutDiners(goes, dist);
    const { all, problems: now } = collisions(goes, v, dist, proposals);
    const newItem = (id: string) => !!goes.added?.some((n) => n.id === id);
    const moved = (id: string) => !newItem(id) && ['center', 'turn', 'room', 'size', 'y', 'leans'].some((k) => k in (goes.furniture[id] ?? {}));
    const badOnes = all.filter((m) => (newItem(m.id) || moved(m.id)) && now.get(m.id)!.some((p) => !before.problems.get(m.id)?.includes(p)));
    // First the house's own goes back; that way added pieces only leave if they really do not fit
    const comeBack = badOnes.filter((m) => !newItem(m.id)).flatMap((m) => [...withLoad(m, all), ...all.filter((q) => (q.cluster && q.cluster === m.cluster) || (q.group && q.group === m.group))]).filter((m) => moved(m.id));
    if (comeBack.length) {
      const ids = new Set(comeBack.map((m) => m.id));
      for (const id of ids) goes.furniture[id] = onlyColors(goes.furniture[id]);
      returned += ids.size;
    } else if (badOnes.length) {
      const m = badOnes[0].id;
      goes.added = goes.added!.filter((n) => n.id !== m);
      delete goes.furniture[m];
      outside++;
    } else return { returned, outside };
  }
}

/** A sofa end swapped to the other side is called as the catalogue calls that one */
function otherName(m: Furniture, c?: Partial<Furniture>): Partial<Furniture> {
  const side = c?.mirror ? { 'left-arm': 'right-arm', 'right-arm': 'left-arm' }[m.module as string] : undefined;
  const piece = side && [...PIECES.values()].find((p) => p.type === m.type && p.design === m.design && p.module === side);
  return piece ? { name: piece.name } : {};
}

export function apply(base: Style, derived: DerivedStyle[], dist: Layout, goes: Variant, proposals: DerivedLayout[] = [], v?: Home): { style: Style; layout: Layout } {
  base = startOf(base, goes);
  const style = structuredClone(base);
  /** Adds the material that comes out of what was chosen, over what there was, and gives its id. Nothing if it changes nothing. */
  const make = ({ material, color, turn, herringbone }: Placed, before: MaterialDef, called: string): string | undefined => {
    const whichOne = material ? MATERIAL.get(material) : undefined;
    const turned = turn !== undefined || herringbone !== undefined;
    if (!whichOne && color === undefined && !turned) return undefined;
    const { joint, ...def } = whichOne?.def ?? before;
    const key = whichOne && color === undefined && !turned ? whichOne.id : [whichOne?.id ?? called, color ?? '', turn ?? '', herringbone ?? ''].join('|');
    // The joint went with the previous colour
    style.materials[key] = { ...def, ...(color === undefined ? joint && { joint } : { color }), ...(turn !== undefined && { turn }), ...(herringbone !== undefined && { herringbone }) };
    return key;
  };
  /** Changes a surface over what it already has. A tiled wall whose colour alone changes is still tiled. */
  const set = (id: string, s: Surface, { material, color, turn, herringbone }: Placed) => {
    const e = style.rooms[id];
    // Terraces only have a floor
    if (!e || (s !== 'floor' && !e.wall)) return;
    const key = make({ material, color, turn, herringbone }, defOf(style, id, s), e[s] ?? s);
    if (key) e[s] = key;
  };
  const wall = (id: string, color: string) => set(id, 'wall', { color });
  const floor = (id: string, material: string) => set(id, 'floor', { material });
  const styleOf = (id?: string) => derived.find((x) => x.id === id);
  /** Finishes of a style in the rooms that meet a condition */
  const dressUp = (from: DerivedStyle | undefined, touches: (id: string) => boolean) => {
    const { painted: all, ...afew } = from?.walls ?? {};
    const { wood, ...others } = from?.floors ?? {};
    if (all) for (const id of painted(base).filter(touches)) wall(id, all);
    for (const [id, c] of Object.entries(afew)) if (touches(id)) wall(id, c);
    if (wood) for (const id of wooden(base).filter(touches)) floor(id, wood);
    for (const [id, s] of Object.entries(others)) if (touches(id)) floor(id, s);
    for (const [s, { all: material, ...theirHouses }] of [['worktop', from?.worktops ?? {}], ['fronts', from?.fronts ?? {}]] as ['worktop' | 'fronts', Record<string, string>][]) {
      if (material) for (const id of Object.keys(base.rooms).filter(touches)) set(id, s, { material });
      for (const [id, m] of Object.entries(theirHouses)) if (touches(id)) set(id, s, { material: m });
    }
  };
  const itsOwn = (id: string) => goes.rooms[id]?.style;
  const palette = PALETTES.find((p) => p.id === goes.palette);
  dressUp(styleOf(goes.style), (id) => !itsOwn(id));
  if (palette) for (const id of painted(base)) if (!itsOwn(id)) wall(id, palette.colors[0]);
  for (const id of Object.keys(style.rooms)) if (itsOwn(id)) dressUp(styleOf(itsOwn(id)), (q) => q === id);
  for (const [id, { style: _, walls, skirting, ...c }] of Object.entries(goes.rooms)) {
    for (const [s, p] of Object.entries(c)) set(id, s as Surface, p);
    const e = style.rooms[id];
    if (!e?.wall) continue;
    // A wall of its own starts from what the rest of the room has
    for (const [k, p] of Object.entries(walls ?? {})) {
      const key = make(p, defOf(style, id, 'wall'), e.wall);
      if (key) e.walls = { ...e.walls, [k]: key };
    }
    if (!skirting) continue;
    const { on, height, ...look } = skirting;
    const key = make(look, skirtingOf(style, id), 'skirting');
    if (key) e.skirtingMaterial = key;
    if (height !== undefined) e.skirtingHeight = height;
    if (on !== undefined) e.skirting = on;
  }
  for (const [id, p] of Object.entries(goes.openings ?? {})) {
    // A colour on its own is a coat of paint, the same for doors and windows
    const key = make(p, style.materials[style.openings?.[id] ?? ''] ?? PAINTED, 'joinery');
    if (key) style.openings = { ...style.openings, [id]: key };
  }
  dist = layoutOf(dist, goes, proposals, v);
  const furniture = housed([...dist.furniture, ...(goes.added ?? []).map(mount)].map((m) => {
    const own = changesOf(goes, m.id);
    const room = own?.room ?? m.room;
    const from = styleOf(itsOwn(room) ?? goes.style);
    const fromPalette = palette && !itsOwn(room) ? Object.fromEntries((FROM_PALETTE[m.type] ?? []).filter(([k]) => (!k.startsWith('legs') || /^#/.test(String(m[k]))) && !(k === 'color' && finishOf(m) === 'item')).map(([k, i]) => [k, palette.colors[i]])) : {};
    return { ...m, ...(from?.furniture?.[m.id] ?? from?.furniture?.[m.like ?? '']), ...fromPalette, ...own, ...otherName(m, own) } as Furniture;
  }).filter((m) => !m.removed && !m.waiting), goes, v);
  return { style, layout: { ...dist, furniture, ...(goes.lights && { glow: goes.lights }) } };
}

const isImage = (x: unknown): x is string => isFile(x) || typeof x === 'string' && x.length < 90_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x);

const isPlanId = (x: unknown): x is string => typeof x === 'string' && /^plan-[A-Za-z0-9-]{1,59}$/.test(x);

/** Drops from a saved variant, or from the part of a floor in one, what no longer exists in the house */
export function sanitize(x: unknown, v: Home, dist: Layout, proposals: DerivedLayout[] = []): Variant | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Partial<Variant>;
  carry((x as { pieces?: unknown }).pieces);
  if (typeof o.id !== 'string' || typeof o.name !== 'string') return null;
  const color = (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const r: Variant = { ...(spaceOf(o) !== 'home' && { space: spaceOf(o) }), ...inWhite(typeof o.style === 'string' ? o.style : 'current'), id: o.id, name: o.name.slice(0, 40), ...(o.empty === true && { empty: true }), ...(o.locked === true && { locked: true }), ...(isPlanId(o.of) && { of: o.of }), ...(o.adjust === true && { adjust: true as const }) };
  const placement = (s: Surface, x: unknown): Placed | undefined => {
    const { material, color: tone, turn, herringbone } = (x ?? {}) as Placed;
    const p: Placed = {
      ...(typeof material === 'string' && MATERIAL.get(material)?.appliesTo.includes(s) && { material }),
      ...(color(tone) && { color: tone }), ...([0, 45, 90].includes(turn!) && { turn }),
      ...(s === 'floor' && typeof herringbone === 'boolean' && { herringbone }),
    };
    return Object.keys(p).length ? p : undefined;
  };
  /** What goes on doors, windows and skirting boards: a material that suits them and its colour */
  const finish = (x: unknown, s: 'doors' | 'windows' | 'skirting'): Placed | undefined => {
    const { material, color: tone } = (x ?? {}) as Placed;
    const known = MATERIAL.get(String(material));
    const p: Placed = { ...(known && suits(known, s) && { material: known.id }), ...(color(tone) && { color: tone }) };
    return Object.keys(p).length ? p : undefined;
  };
  // First the building work: the rooms, the walls and the openings are those it leaves
  r.proposals = combinable(Array.isArray(o.proposals) ? o.proposals : [], v, dist, proposals);
  const plan = cleanPlan(o.plan, withFixed(v, unfold(dist, ...proposals.filter((x) => r.proposals.includes(x.id)))));
  if (plan) r.plan = plan;
  const now = withWalls(v, plan);
  for (const e of [...now.rooms, ...now.terraces]) {
    const c = o.rooms?.[e.id];
    if (!c || e.shared) continue;
    const openAir = now.terraces.includes(e);
    const q: Variant['rooms'][string] = { ...(!openAir && typeof c.style === 'string' && c.style.length < 40 && { style: c.style }) };
    for (const s of openAir ? (['floor'] as const) : (['floor', 'wall', 'worktop', 'fronts'] as const)) {
      const p = placement(s, c[s]);
      if (p) q[s] = p;
    }
    if (!openAir) {
      const { on, height } = (c.skirting ?? {}) as SkirtingLook;
      const skirting: SkirtingLook = {
        ...finish(c.skirting, 'skirting'), ...(typeof on === 'boolean' && { on }),
        ...(typeof height === 'number' && height >= SKIRTING_LIMITS[0] && height <= SKIRTING_LIMITS[1] && { height }),
      };
      if (Object.keys(skirting).length) q.skirting = skirting;
      const walls = wallSides(now).filter((w) => w.room === e.id).flatMap((w) => {
        const p = placement('wall', c.walls?.[w.key]);
        return p ? [[w.key, p] as const] : [];
      });
      if (walls.length) q.walls = Object.fromEntries(walls);
    }
    if (!openAir || q.floor) r.rooms[e.id] = q;
  }
  const kinds = new Map(now.walls.flatMap((m) => (m.openings ?? []).map((h) => [h.id, joineryOf(h)] as const)));
  const openings = openingIds(now).flatMap((id) => {
    const p = finish(o.openings?.[id], kinds.get(id) ?? 'windows');
    return p ? [[id, p] as const] : [];
  });
  if (openings.length) r.openings = Object.fromEntries(openings);
  const numb = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  if (PALETTES.some((p) => p.id === o.palette)) r.palette = o.palette;
  const zones = [...now.rooms, ...now.terraces].filter((z) => !z.shared);
  const size = (q: unknown): q is Furniture['size'] => Array.isArray(q) && q.length === 3 && q.every((n) => numb(n) && n > 0 && n < 5);
  const pointAt = (q: unknown): q is Point => Array.isArray(q) && q.length === 2 && q.every(numb);
  const elevation = (n: unknown) => numb(n) && (n as number) >= 0 && (n as number) < v.clearHeight;
  const listed = [o.added, o.lost].flatMap((l) => (Array.isArray(l) ? l.slice(0, 60) : []) as Lost[]).filter((n) => n && typeof n.id === 'string' && /^n-[a-z0-9-]{1,40}$/.test(n.id) && typeof n.from === 'string' && (PIECES.has(n.from) || isSource(n.from)) && pointAt(n.center) && (zones.some((z) => z.id === n.room) || (now !== v && [...v.rooms, ...v.terraces].some((z) => z.id === n.room && !z.shared))) && numb(n.turn) && (n.from !== 'print' || isImage(n.image)));
  const placed = listed.map((n) => ({
    id: n.id, from: n.from, room: zones.some((z) => z.id === n.room) ? n.room : roomFor(now, n.room, n.center), center: n.center, turn: turning(n.turn),
    ...(elevation(n.y) && { y: n.y }), ...(typeof n.name === 'string' && { name: n.name.slice(0, 40) }), ...(size(n.size) && { size: n.size }), ...(elevation(n.end) && { end: n.end }), ...(n.from === 'print' && { image: n.image }),
    ...(dist.furniture.some((m) => m.cluster && m.cluster === n.cluster && m.id === n.like) && { cluster: n.cluster, like: n.like }),
  }));
  // What goes in the points there are. One that is not in the catalogue now is kept, and the one that came with the point is drawn.
  const proposed = proposals.flatMap((p) => p.added ?? []);
  const points = [...dist.furniture, ...proposed].filter(isPoint).map((m) => m.id);
  const fittings = Object.entries(o.fittings ?? {}).filter(([id, from]) => (points.includes(id) || r.plan?.points?.[id]?.from || spotlightAt(v, id)) && isSource(from) && (!PIECES.has(from) || isPoint(PIECES.get(from)!)));
  if (fittings.length) r.fittings = Object.fromEntries(fittings);
  const added = placed.filter((n) => PIECES.has(n.from));
  if (added.length) r.added = added;
  /** What was changed on an added piece, which goes with it while it is lost */
  const changesOn = (id: string) => o.furniture?.[id] ?? listed.find((n) => n.id === id)?.changes;
  const lost = placed.filter((n) => !PIECES.has(n.from)).map((n): Lost => {
    const changes = changesOn(n.id);
    // They are cleaned when the piece is back, since what can be changed depends on what it is
    return { ...n, ...(changes && typeof changes === 'object' && Object.keys(changes).length && JSON.stringify({ ...changes, image: '' }).length < 2000 && { changes }) };
  });
  if (lost.length) r.lost = lost;
  const wiredOnes = layoutOf({ ...dist, furniture: [] }, { ...r, proposals: [] }, [], v).furniture;
  for (const m of [...[...dist.furniture, ...proposed].map((q) => fitted(q, r.fittings, now)), ...(r.added ?? []).map(mount), ...wiredOnes]) {
    const c = changesOn(m.id) as Partial<Furniture> | undefined;
    if (!c) continue;
    const q: Partial<Furniture> = {};
    for (const [k] of COLORS) if (color(c[k])) q[k] = c[k];
    if (c.integrated === true && canIntegrate(m)) q.integrated = true;
    if (typeof c.washes === 'boolean' && canWash(m)) q.washes = c.washes;
    // Of a microwave built in from its card, the front is also what says which of the two it is
    if (FACES.includes(c.face!) && (hasFace({ ...m, ...q }) || (m.type === 'microwave' && q.integrated))) q.face = c.face;
    if (typeof c.led === 'boolean' && ledFor({ ...m, ...q })) q.led = c.led;
    if (typeof c.likeWall === 'boolean' && canBeLikeWall(m)) q.likeWall = c.likeWall;
    if (isPicture(m)) {
      const width = (n: unknown, most: number) => numb(n) && (n as number) >= 0 && (n as number) <= most;
      if (width(c.frameWidth, FRAME.most)) q.frameWidth = c.frameWidth;
      if (width(c.mountWidth, MOUNT.most)) q.mountWidth = c.mountWidth;
      if (typeof c.leans === 'boolean') q.leans = c.leans;
      if (isImage(c.image)) q.image = c.image;
    }
    const kind = finishOf({ ...m, ...q });
    if (kind && MATERIAL.get(String(c.finish))?.appliesTo.includes(kind)) q.finish = c.finish;
    if (pointAt(c.center)) q.center = [c.center[0], c.center[1]];
    // The blind of a window that has been moved goes with it
    if ((['wall', 'on', 'ceiling'].includes(driving(m)!) || m.type === 'blind' || m.type === 'curtain' || isEnclosure(m)) && elevation(c.y)) q.y = c.y;
    if (m.type === 'blind' && elevation(c.end)) q.end = c.end;
    if (typeof c.locked === 'boolean') q.locked = c.locked;
    if (typeof c.group === 'string' && /^(g-[a-z0-9-]{1,40})?$/.test(c.group)) q.group = c.group;
    if (size(c.size)) q.size = [c.size[0], c.size[1], c.size[2]];
    if (isBuiltIn(m) && Number.isInteger(c.doors) && (c.doors as number) > 0 && (c.doors as number) < 20) q.doors = c.doors;
    if (numb(c.turn)) q.turn = turning(c.turn!);
    if (typeof c.room === 'string' && zones.some((z) => z.id === c.room)) q.room = c.room;
    if (typeof c.mirror === 'boolean') q.mirror = c.mirror;
    if (c.removed === true) q.removed = true;
    else if (c.waiting === true && !isPoint(m)) q.waiting = true;
    r.furniture[m.id] = q;
  }
  const withLight = new Set([...[...v.lights, ...v.fixtures.filter(ledForFixture), ...dist.furniture, ...proposed, ...(r.added ?? []), ...(r.lost ?? [])].map((x) => x.id), ...Object.keys(r.fittings ?? {}), ...Object.keys(r.plan?.points ?? {})]);
  // The light under some units was one of the home, with its own id
  const formerly = (v.strips ?? []).flatMap((s) => (o.lights?.[s.light] ? [[s.fixture, o.lights[s.light]] as const] : []));
  const given = { ...Object.fromEntries(formerly), ...o.lights };
  // The one light of what is now several pieces is that of each of them
  for (const m of dist.furniture) if (m.was && given[m.was] && ledFor(m)) given[m.id] ??= given[m.was];
  const lights = Object.entries(given).flatMap(([id, x]) => {
    const look = withLight.has(id) && cleanLook(x);
    return look ? [[id, look] as const] : [];
  });
  if (lights.length) r.lights = Object.fromEntries(lights);
  return r;
}
