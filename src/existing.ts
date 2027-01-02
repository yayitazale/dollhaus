import { onGlass } from './curtains';
import { t } from './i18n';
import { PINNED, driving } from './fitting';
import { isEnclosure } from './wet-room';
import type { Space, Spaces } from './spaces';
import { VEHICLE } from './wall';
import type { Furniture, CatalogPiece } from './types';

/** What does not go against a wall */
const LOOSE = /^(blind|island-hood|projection-screen|ceiling-(antenna|camera)|ceiling-fan|standing-fan|air-purifier|ironing-board|clothes-horse|table|round-table|coffee-table|coat-stand|pouf|lounger|play-set|stool|bar-stool|pendant|curtain|ceiling-fitting|ladder|car|motorbike|laundry-basket|shower-screen|shower-curtain|bath-filler)$|(^|-)(chair|rug)$/;
/** Designs of tables and seats that are for outside */
const OUTSIDE = new Set<unknown>(['outdoor', 'bistro', 'folding', 'stacking']);
const CATEGORIES: [RegExp, string][] = [
  [/^lounger$/, t('Terrace')],
  [/^kitchen-(base|wall|tall|trolley)$|^(inset-sink|splashback)$/, t('Kitchen units')],
  [/^wall-basin$/, t('Bathroom')],
  [/^boiler$/, t('Appliances')],
  [/^(toilet|bidet)$/, t('Toilets and bidets')],
  [/^shower-/, t('Showers')],
  [/^(bathtub|bath-filler)$/, t('Baths')],
  [/vanity$|^(mirror-cabinet|(wall-)?bathroom-cabinet|bathroom-mirror|over-toilet-shelves|towel-ladder|laundry-basket)$/, t('Bathroom')],
  [/^(refrigerator|dishwasher|cooker|oven|hob)$|-hood$/, t('Appliances')],
  [/^(washing-machine|dryer|laundry-tower|top-loader|robot-vacuum|stick-vacuum|ironing-board|clothes-horse|canvas-laundry-basket)$/, t('Laundry and cleaning')],
  [/^(microwave|mini-oven|air-fryer|portable-hob|espresso-machine|filter-coffee|coffee-maker|toaster|kettle|blender|stand-mixer|juicer)$/, t('Small appliances')],
  [/^(standing-fan|table-fan|ceiling-fan|portable-ac|air-purifier|dehumidifier|electric-radiator|split|console-ac|outdoor-unit)$/, t('Climate')],
  [/^(computer|monitor|keyboard|printer|nas|router|wifi-router|network-rack)$|-(antenna|camera)$/, t('Computers and security')],
  [/^(television|soundbar|speaker|wall-speaker|turntable|projector|projection-screen|console)$/, t('Television, sound and games')],
  [/^(cot|changing-unit|play-set|toy-cupboard|toy-chest)$/, t('Children')],
  [/sofa$/, t('Sofas')],
  [/^sofa-module$/, t('Modular sofas')],
  [/^(easychair|pouf|(bar-)?stool)$|armchair$|(^|-)(chair|seat)$/, t('Seating')],
  [/bed$/, t('Beds')],
  [/^((wall-)?nightstand|drawer-table|dresser|sideboard|drawer-unit|coat-stand|wall-coat-rack|panelled-unit)$|tv-unit$|(bookcase|shelving|cabinet|wardrobe|shelf|shelves)$/, t('Storage')],
  [/(table|desk)$/, t('Tables')],
  [/(^|-)rug$/, t('Rugs')],
  [/^(curtain|blind)$/, t('Curtains and blinds')],
  [/(lamp|wall-light|wall-strip)$|^pendant$|^ceiling-fitting$/, t('Lamps')],
  [/^(socket|switch)$/, t('Sockets and switches')],
  [/^plant$|mirror$/, t('Plants and mirrors')],
];
function categoryOf(m: Furniture, space: Space) {
  if (VEHICLE.has(m.type)) return t('Vehicles');
  if (space.garage) return t('Garage');
  if (OUTSIDE.has(m.design)) return t('Terrace');
  // The same type makes nightstands and desks
  if (m.type === 'drawer-table' && m.size[0] >= 0.6) return t('Tables');
  return CATEGORIES.find(([r]) => r.test(m.type))?.[1] ?? t('Accessories');
}

/** What tells one piece from another at a glance: neither its name nor its place */
export function looksOf(p: Partial<Furniture> & { category?: string; againstWall?: boolean }) {
  const { id: _i, name: _n, room: _e, center: _c, turn: _g, y: _y, cluster: _j, like: _k, category: _t, againstWall: _p, description: _d, maker: _m, web: _w, price: _x, currency: _y2, ...rest } = p;
  // They are made to measure, so another size is not another piece
  if (onGlass(p as Furniture)) {
    delete rest.size;
    delete rest.end;
  }
  return JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** An item of a home as a piece of the catalogue, without where it is */
export function pieceOf(m: Furniture, e: Space): CatalogPiece {
  const { room: _r, center: _c, turn: _g, y, cluster: _j, like: _k, was, ...rest } = m;
  // What was built in is held and put together with its run, and a copy of one of its pieces is not
  if (was) (delete rest.locked, delete rest.group);
  const held = driving(m) !== 'floor' && m.type !== 'picture';
  return { ...rest, ...(m.type !== 'picture' && { category: categoryOf(m, e) }), ...(held && y && { y }), ...(!LOOSE.test(m.type) && !VEHICLE.has(m.type) && { againstWall: true }) };
}

/**
 * The furniture, plants and pictures in the house today, as catalogue pieces. They come from the current layout, except what is
 * built in or hangs from the ceiling, so an item changed there changes here. Repeats, or what `others` already draws, come up once.
 */
export function existing(spaces: Spaces, otherOnes: CatalogPiece[]): CatalogPiece[] {
  const views = new Set(otherOnes.map(looksOf));
  const r: { p: CatalogPiece; zone: string }[] = [];
  for (const e of Object.values(spaces) as Space[])
    for (const m of [...e.layout.furniture, ...(e.layout.retired ?? [])]) {
      const key = looksOf(m);
      if ((PINNED.has(m.type) && !isEnclosure(m)) || views.has(key)) continue;
      views.add(key);
      r.push({
        p: { ...pieceOf(m, e), id: `${e.id}-${m.id}` },
        zone: [...e.data.rooms, ...e.data.terraces].find((z) => z.id === m.room)!.name.toLowerCase(),
      });
    }
  // With the same name they could not be told apart: the room is added and, if needed, a number
  const timesOver = (n: string, list: string[]) => list.filter((x) => x === n).length;
  const names = [...otherOnes, ...r.map(({ p }) => p)].map((p) => p.name);
  const longOnes = r.map(({ p, zone }) => (timesOver(p.name, names) > 1 ? `${p.name} (${zone})` : p.name));
  return r.map(({ p }, i) => ({ ...p, name: timesOver(longOnes[i], longOnes) > 1 ? `${longOnes[i]} ${timesOver(longOnes[i], longOnes.slice(0, i + 1))}` : longOnes[i] }));
}
