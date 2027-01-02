import type { Spaces, Space } from './spaces';
import type { CatalogPiece, DerivedLayout, Fixture, FixturePlace, Furniture, Home, Layout, Point, Side } from './types';

/**
 * The kitchen, bathroom and wardrobes a home writes as built in (`fixtures`) are shown as pieces of the catalogue, so that their size and
 * their look are changed like those of any piece. It is done on reading the home: its files, and the designs saved with it, stay as they are.
 * What is building work, such as stairs, chimneys, radiators and garage installations, stays as it is. Without Three.js.
 */

/** Fronts and worktop of a room that has not chosen others */
const WHITE = '#f2f2ef';
const PORCELAIN = '#fbfbfa';
const COOL = '#e6f3ff';
const DARK = '#39332f';
const LIGHT_OAK = '#d3c2a6';
const LIGHT_WOOD = '#c9c3b8';
const WOODS: Record<string, string> = { oak: '#a08361', terracotta: '#7d5746' };
const STEEL = '#b4b8bb';
const GRAPHITE = '#3a3c3f';
const BLACK = '#17181a';

const TURN: Record<Side, number> = { S: 0, E: 90, N: 180, W: 270 };
const mm = (n: number) => Math.round(n * 1000) / 1000;

/** One piece in the coordinates of the fixed element: `x` from its left end seen from the front, `z` from the wall */
interface Part {
  /** Which piece of the catalogue of the program it is */
  piece: string;
  x: number;
  z?: number;
  size: Furniture['size'];
  y?: number;
  /** With its back against the left end of the element instead of its wall: `x` and `z` are then those of its back left corner */
  sideways?: true;
  more?: Partial<Furniture>;
}

const num = (x: unknown, or: number) => (typeof x === 'number' ? x : or);

function baseUnits(e: Fixture, w: number, d: number): Part[] {
  const modules = (e.modules as string[] | undefined) ?? [];
  const widths = (e.widths as number[] | undefined) ?? modules.map(() => w / modules.length);
  const usualTop = e.worktop === 'white' ? PORCELAIN : DARK;
  const usual = { usual: WHITE, usualTop };
  const PIECE: Record<string, string> = {
    drawers: 'base-unit-three-drawers', oven: 'built-in-oven', washer: 'base-unit-washing-machine', dishwasher: 'base-unit-dishwasher', robot: 'base-unit-robot-vacuum',
  };
  let end = 0;
  const parts = modules.map((module, i): Part => {
    const x = end;
    end += widths[i];
    // The doors of one and the next open to different sides
    return { piece: PIECE[module] ?? 'base-unit-doors', x, size: [widths[i], d, 0.89], more: { ...usual, ...(!PIECE[module] && i % 2 === 1 && { mirror: true }) } };
  });
  if (e.sink) {
    const x = e.sink === true ? w * 0.5 : (e.sink as number);
    parts.push({ piece: 'inset-sink', x: x - 0.25, size: [0.5, 0.5, 0.284], y: 0.89 });
  }
  if (e.plate) {
    const x = e.plate === true ? w * 0.36 : (e.plate as number);
    parts.push({ piece: 'glass-hob', x, z: 0.07, size: [0.58, 0.48, 0.007], y: 0.89 });
  }
  if (e.splashback) parts.push({ piece: 'splashback', x: 0, size: [w, 0.008, 0.56], y: 0.89, more: { usual: '#c9c9c6' } });
  return parts;
}

function wallUnits(e: Fixture, w: number, d: number): Part[] {
  const n = num(e.modules, 1);
  const a = w / n;
  const height = num(e.end, 2.2) - 1.45;
  // The microwave takes the lower part of the first units
  const over = e.microwave ? Math.min(n, Math.ceil(0.59 / a)) : 0;
  const more = { usual: WHITE, ...(e.led !== undefined && { led: e.led }) };
  const unit = (piece: string, x: number, wide: number, other?: Partial<Furniture>): Part => ({ piece, x, size: [wide, d, height], y: 1.45, more: { ...more, ...other } });
  return [
    ...(over ? [unit('wall-unit-microwave', 0, over * a)] : []),
    ...Array.from({ length: n - over }, (_, k) => unit('wall-unit-doors', (k + over) * a, a, (k + over) % 2 === 1 ? { mirror: true } : {})),
  ];
}

/** What each kind of fixed element is made of */
const MADE_OF: Record<string, (e: Fixture, w: number, d: number) => Part[]> = {
  'base-units': baseUnits,
  'wall-units': wallUnits,
  fridge(e, w, d) {
    const more: Partial<Furniture> = { ...(e.white ? { color: PORCELAIN } : { color: STEEL, steel: true }), ...(e.hinge === 'right' && { mirror: true }) };
    // Set in a column `item` deep, with its top cupboard up to where the units end
    const inColumn = typeof e.item === 'number';
    const [tall, top, deep, high] = inColumn ? [1.96, 1.98, e.item as number, num(e.end, 2.34) - 1.98] : [1.85, 1.86, d - 0.05, 0.34];
    return [
      { piece: 'combi-fridge', x: 0, size: [w, d, tall], more },
      { piece: 'wall-unit-lift', x: 0, size: [w, deep, high], y: top, more: { usual: WHITE } },
    ];
  },
  'built-in-fridge'(e, w, d) {
    const side = e.hinge === 'right' ? { mirror: true } : {};
    return [
      { piece: 'combi-fridge', x: 0, size: [w, d, 1.903], more: { usual: WHITE, integrated: true, ...side } },
      { piece: 'wall-unit-doors', x: 0, size: [w, d, 0.297], y: 1.903, more: { usual: WHITE, ...side } },
    ];
  },
  'oven-tower'(_, w, d) {
    const s = w / 3;
    return [
      { piece: 'larder-unit', x: 0, size: [s, d, 2.34], more: { usual: WHITE } },
      { piece: 'oven-column', x: s, size: [2 * s, d, 2.34], more: { usual: WHITE } },
    ];
  },
  pantry: (_, w, d) => [{ piece: 'larder-drawers', x: 0, size: [w, d, 2.39], more: { usual: LIGHT_OAK } }],
  'pantry-cupboard'(e, w, d) {
    const y = num(e.start, 1.35);
    const unit = (y0: number, y1: number): Part => ({ piece: 'wall-unit-doors', x: 0, size: [w, d, y1 - y0], y: y0, more: { usual: WHITE } });
    // Where it does not reach the worktop, it leaves a niche with its back
    return [unit(y, 1.952), unit(1.952, 2.39), ...(y > 0.99 ? [{ piece: 'splashback', x: 0, size: [w, 0.012, y - 0.89] as Furniture['size'], y: 0.89, more: { usual: WHITE, color: WHITE } }] : [])];
  },
  wardrobe: (_, w, d) => [{ piece: 'built-in-wardrobe-sliding', x: 0, size: [w, d, 2.5], more: { usual: WHITE, panel: 2.15 } }],
  'modular-wardrobe'(e, w, d) {
    const modules = (e.modules as string[] | undefined) ?? [];
    const widths = (e.widths as number[] | undefined) ?? modules.map(() => w / modules.length);
    let end = 0;
    return modules.map((module, i): Part => {
      const x = end;
      end += widths[i];
      const piece = module.endsWith('-door') ? 'wardrobe-column-door' : module === 'bar' ? 'wardrobe-column-rail' : 'wardrobe-column-shelves';
      return { piece, x, size: [widths[i], d, num(e.height, 2.38)], more: { usual: (e.color as string | undefined) ?? WHITE, ...(module === 'right-door' && { mirror: true }) } };
    });
  },
  'door-wardrobe': (e, w, d) => [{
    piece: e.plain ? 'built-in-wardrobe-hinged' : 'built-in-wardrobe-panelled', x: 0, size: [w, d, num(e.end, 2.39)],
    more: { usual: WHITE, doors: num(e.leaves, 2), ...(e.topCupboard !== undefined && { cut: e.topCupboard }), ...(e.led !== undefined && { led: e.led }) },
  }],
  washbasin(e, w, d) {
    const side = num(e.sideShelf, 0);
    const usual = WOODS[e.item as string] ?? WOODS.oak;
    return [
      { piece: 'flat-basin-vanity', x: side, size: [w - side, d, 0.545], y: 0.32, more: { usual, usualTop: e.basin === 'black' ? BLACK : PORCELAIN } },
      e.mirror === 'round' ? { piece: 'round-lit-mirror', x: w / 2 - 0.4, size: [0.8, 0.035, 0.8], y: 1.15 } : { piece: 'capsule-lit-mirror', x: w / 2 - 0.27, size: [0.54, 0.035, 1.04], y: 1.03 },
      ...(side ? [{ piece: 'wall-bathroom-cabinet', x: 0, size: [side - 0.003, d - 0.01, 0.54] as Furniture['size'], y: 0.32, more: { usual } }] : []),
    ];
  },
  'wall-basin': (_, w, d) => [
    { piece: 'wall-basin', x: 0, size: [w, d, 0.37], y: 0.48, more: { color: PORCELAIN } },
    { piece: 'plain-mirror', x: w / 2 - 0.23, size: [0.46, 0.015, 0.65], y: 1.15 },
  ],
  'wall-hung-basin': (_, w, d) => [
    { piece: 'wall-tap-vanity', x: 0, size: [w, d, 0.51], y: 0.35, more: { usual: '#4b423d' } },
    { piece: 'plain-mirror', x: 0.04, size: [w - 0.08, 0.015, 0.65], y: 1.2 },
  ],
  toilet: (_, w, d) => [{ piece: 'close-coupled-toilet', x: 0, size: [w, d, 0.8], more: { color: PORCELAIN } }],
  bathtub: (_, w, d) => [{ piece: 'panel-bath', x: 0, size: [w, d, 0.55], more: { color: PORCELAIN } }],
  shower(e, w, d) {
    const metal = e.glass ? STEEL : BLACK;
    return [
      { piece: 'shower-tray', x: 0, size: [w, d, 0.03], more: { color: e.glass ? GRAPHITE : PORCELAIN } },
      { piece: 'sliding-screen', x: 0, z: d - 0.04, size: [w, 0.04, 1.92], y: 0.03, more: { color: metal } },
      // Its pipe goes up the left end, as that of the shower that was built in
      { piece: 'shower-column', x: 0, z: Math.max(0, d * 0.45 - 0.16), size: [0.32, 0.48, 1.2], y: 0.95, sideways: true, more: { color: metal } },
    ];
  },
  washer: (_, w, d) => [{ piece: 'washing-machine', x: 0, size: [w, d, 0.85], more: { color: PORCELAIN } }],
  boiler: (_, w, d) => [{ piece: 'gas-boiler', x: 0, size: [w, d, 1.425], y: 0.905 }],
  'folding-table': (_, w, d) => [{ piece: 'drop-leaf-wall-table', x: 0, size: [w, d, 0.04], y: 0.72, more: { color: LIGHT_WOOD } }],
  'shelf-panel': (e, w, d) => [{
    piece: 'shelf-with-panel', x: 0, size: [w, d, 0.71], y: 0.7, more: { color: LIGHT_WOOD, panel: num(e.panel, w), baskets: num(e.baskets, 0) },
  }],
};

export const becomesPieces = (e: { type: string }) => e.type in MADE_OF;

/** A fixed element as the home has it, with the id of the light it had: the mirror that takes its place keeps it */
export type Converted = Fixture & { lamp?: string; cool?: boolean };

/** All that a home has built in, whether it is shown as pieces or not */
export const builtInOf = (v: Home): Fixture[] => [...v.fixtures, ...(v.converted ?? [])];

/** The pieces that take the place of a fixed element, where it is. All of them are held, as it was. */
export function piecesOf(e: Converted, catalog: CatalogPiece[]): Furniture[] {
  const [x0, z0, x1, z1] = e.rect;
  const sideways = e.front === 'E' || e.front === 'W';
  const [w, d] = sideways ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  // Its left end against the wall, seen from the front
  const [ox, oz] = { S: [x0, z0], N: [x1, z1], E: [x0, z1], W: [x1, z0] }[e.front];
  const turn = TURN[e.front];
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const parts = MADE_OF[e.type](e, mm(w), mm(d));
  const group = parts.length > 1 ? `g-${e.id.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 38)}` : undefined;
  let lamp = e.lamp;
  // A cold light stays cold: the mirror gives it as its own
  const cold = e.cool && { glow: { color: COOL } };
  return parts.flatMap((part, i): Furniture[] => {
    const found = catalog.find((p) => p.id === part.piece);
    if (!found) return [];
    const { id: _, category: _c, color, top: _t, y: _y, size: _s, ...piece } = found;
    const [along, out] = part.sideways ? [part.size[1], part.size[0]] : part.size;
    const [x, z] = [part.x + along / 2, (part.z ?? 0) + out / 2];
    const center: Point = [mm(ox + x * cos + z * sin), mm(oz - x * sin + z * cos)];
    let id = i ? `${e.id}.${i + 1}` : e.id;
    const lit = !!lamp && piece.type === 'bathroom-mirror';
    if (lit) [id, lamp] = [lamp!, undefined];
    // Without a colour of their own, it follows its room. The others keep that of the catalogue.
    const own = part.more?.usual === undefined && color !== undefined && { color };
    return [{
      ...piece, ...own, ...part.more, id, was: e.id, room: e.room, center, turn: part.sideways ? (turn + 90) % 360 : turn, size: part.size.map(mm) as Furniture['size'],
      ...(part.y !== undefined && { y: mm(part.y) }), ...(group && { group }), ...(lit && cold), locked: true,
    } as Furniture];
  });
}

/**
 * A layout with what its building work says of elements that are now pieces: where they are, that they are gone or waiting for a place,
 * and their lights. What it adds of those kinds is added as pieces.
 */
export function asMoved(d: Layout, catalog: CatalogPiece[] = d.catalog ?? []): Layout {
  const all = new Map((d.converted ?? []).map((e) => [e.id, e]));
  if (!d.fixtures) return d;
  const { changes = {}, added = [], leds = {} } = d.fixtures;
  const addedHere = added.filter(becomesPieces);
  const touched = [...Object.keys(changes), ...Object.keys(leds)].filter((id) => all.has(id));
  if (!touched.length && !addedHere.length) return d;
  const now = new Map(touched.map((id) => [id, piecesOf({ ...all.get(id)!, ...changes[id] } as Converted, catalog)]));
  const furniture = d.furniture.flatMap((m): Furniture[] => {
    const was = m.was;
    if (!was || !now.has(was)) return [m];
    const twin = now.get(was)!.find((q) => q.id === m.id);
    // A change that makes it another thing takes its place whole
    if (!twin) return [];
    const change = changes[was] as (Partial<Fixture> & FixturePlace) | undefined;
    const led = leds[was] ?? change?.led;
    return [{
      ...m,
      ...(change?.rect && { center: twin.center, turn: twin.turn, room: twin.room }),
      ...(change?.removed === true && { removed: true }), ...(change?.waiting === true && { waiting: true }),
      ...(typeof led === 'boolean' && (m.type === 'kitchen-wall' || m.type === 'fitted-wardrobe') && { led }),
    }];
  });
  const left = <T>(x: Record<string, T>) => Object.fromEntries(Object.entries(x).filter(([id]) => !all.has(id)));
  return {
    ...d,
    furniture: [...furniture, ...addedHere.flatMap((q) => piecesOf(q, catalog))],
    fixtures: { ...d.fixtures, changes: left(changes), leds: left(leds), added: added.filter((q) => !becomesPieces(q)) },
  };
}

/** A proposal with what it changes in elements that are now pieces said of the pieces */
function proposalAsPieces(p: DerivedLayout, all: Map<string, Converted>, catalog: CatalogPiece[]): DerivedLayout {
  const { changes = {}, added = [], leds = {}, ...fixtures } = p.fixtures ?? {};
  const touched = [...new Set([...Object.keys(changes), ...Object.keys(leds)])].filter((id) => all.has(id));
  if (!touched.length && !added.some(becomesPieces)) return p;
  const furniture = { ...p.furniture };
  const more = [...(p.added ?? []), ...added.filter(becomesPieces).flatMap((q) => piecesOf(q, catalog))];
  for (const id of touched) {
    const e = all.get(id)!;
    const before = piecesOf(e, catalog);
    const change = { ...changes[id], ...(leds[id] !== undefined && { led: leds[id] }) } as Partial<Fixture> & FixturePlace;
    const after = change.removed || change.waiting ? [] : piecesOf({ ...e, ...change } as Converted, catalog);
    for (const m of before) {
      const q = after.find((x) => x.id === m.id);
      // Nothing of what it was stays behind, such as the side its door opens to
      const gone = q && Object.fromEntries(Object.keys(m).filter((k) => !(k in q)).map((k) => [k, undefined]));
      furniture[m.id] = { ...furniture[m.id], ...(q ? { ...gone, ...q } : { removed: true }) };
    }
    more.push(...after.filter((q) => !before.some((m) => m.id === q.id)));
  }
  const left = <T>(x: Record<string, T>) => Object.fromEntries(Object.entries(x).filter(([id]) => !all.has(id)));
  return { ...p, furniture, ...(more.length && { added: more }), fixtures: { ...fixtures, changes: left(changes), leds: left(leds), added: added.filter((q) => !becomesPieces(q)) } };
}

/** A floor with its kitchen, bathroom and wardrobes as pieces of the catalogue */
export function asPieces(space: Space, catalog: CatalogPiece[]): Space {
  const { data, layout, proposals } = space;
  const converted = data.fixtures.filter(becomesPieces).map((e): Converted => {
    const light = data.lights.find((l) => l.fixture === e.id);
    return light ? { ...e, lamp: light.id, ...(light.cool && { cool: true }) } : e;
  });
  const all = new Map(converted.map((e) => [e.id, e]));
  const pieces = converted.flatMap((e) => piecesOf(e, catalog));
  const base = asMoved({ ...layout, furniture: [...layout.furniture, ...pieces], converted }, catalog);
  return {
    ...space,
    data: { ...data, converted, fixtures: data.fixtures.filter((e) => !all.has(e.id)), lights: data.lights.filter((l) => !(l.fixture && all.has(l.fixture))) },
    layout: { ...base, catalog },
    proposals: proposals.map((p) => proposalAsPieces(p, all, catalog)),
  };
}

export const allAsPieces = (spaces: Spaces, catalog: CatalogPiece[]): Spaces =>
  Object.fromEntries(Object.entries(spaces).map(([id, e]) => [id, asPieces(e, catalog)])) as Spaces;
