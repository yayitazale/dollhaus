// Double heights: a room with `openBelow` has no floor, and the room under it is as high as both
import { cellsOf } from './geometry';
import type { Home, Rect, Room } from './types';

/** The rooms of a floor that are open to the one below. None if there is no floor below. */
export const openRooms = (v: Home): Room[] => (v.below ? v.rooms.filter((z) => z.openBelow) : []);
/** A hole to cut in a slab, a hair wider than the gap: its sides would show through the walls around it */
export const wider = ([x0, z0, x1, z1]: Rect): Rect => [x0 - 0.005, z0 - 0.005, x1 + 0.005, z1 + 0.005];
/** Where a floor has no floor, because of them */
export const voidRects = (v: Home): Rect[] => openRooms(v).flatMap((z) => cellsOf(z.polygon, []));
