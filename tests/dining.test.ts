import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import palettes from '../library/palettes.json';
import { CHAIRS, TABLES } from '../src/dining';
import { extend, isExtendable } from '../src/extendable';
import { finishOf } from '../src/finish';
import { problems } from '../src/fitting';
import { measuresOf, resize } from '../src/resize';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';
import { apply, inWhite } from '../src/variant';

/** An empty room of 10 x 10 metres */
const room = { ...SPACES.home.data.rooms.find((r) => r.id === 'living-room')!, polygon: [[0, 0], [10, 0], [10, 10], [0, 10]] as Point[] };
const v = { ...SPACES.home.data, rooms: [room], terraces: [], fixtures: [], walls: [] } as Home;
const piece = (id: string, center: Point = [5, 5], turn = 0) => ({ ...catalog.furniture.find((p) => p.id === id)!, id, room: room.id, center, turn }) as unknown as Furniture;
const DINING = ['tapered-table', 'extending-table', 'pedestal-table', 'oval-table', 'trestle-table', 'tube-table'];

describe('dining tables and chairs', () => {
  it('every design is in the catalogue', () => {
    const designs = (type: string) => catalog.furniture.filter((p) => p.type === type && p.design && p.category !== 'Terrace').map((p) => p.design).sort();
    expect(designs('chair')).toEqual(Object.keys(CHAIRS).sort());
    expect(designs('table')).toEqual(Object.keys(TABLES).sort());
  });
  it('a chair goes in front of every table, a little under it, but not through its middle', () => {
    for (const id of DINING) {
      const table = piece(id);
      const front = table.center[1] + table.size[1] / 2;
      const chair = piece('cafe-chair', [5, front + 0.12], 180);
      expect(problems(chair, [table, chair], v), id).toEqual([]);
      expect(problems({ ...chair, center: [5, front - 0.2] }, [table, chair], v), id).not.toEqual([]);
    }
  });
  it('a high stool only goes under a high table', () => {
    const table = piece('trestle-table');
    const stool = piece('high-stool', [5, 5 + table.size[1] / 2 + 0.05], 180);
    expect(problems(stool, [table, stool], v)).not.toEqual([]);
    const high = { ...table, size: [1.6, 0.75, 1.05] } as Furniture;
    expect(problems(stool, [high, stool], v)).toEqual([]);
  });
  it('an extending table is opened, and only its other sizes are chosen', () => {
    const table = piece('extending-table');
    expect(measuresOf(table)!.limits[0]).toBeNull();
    const deeper = resize(table, [1.4, 1, 0.75], [table], v).movedOnes[0];
    if (!isExtendable(deeper)) throw new Error('it should extend');
    const open = extend(deeper, [deeper], v);
    expect(open.problems).toEqual([]);
    expect(open.movedOnes[0].size).toEqual([1.9, 1, 0.75]);
  });
  it('a palette dyes fabric and plastic, not wood', () => {
    const goes = { ...inWhite(), palette: palettes[0].id, added: ['windsor-chair', 'upholstered-chair'].map((from) => ({ id: `n-${from}`, from, room: room.id, center: [5, 5] as Point, turn: 0 })) };
    const { style, layout, derived } = SPACES.home;
    const [wood, fabric] = apply(style, derived, layout, goes).layout.furniture.slice(-2);
    expect(finishOf(wood)).toBe('item');
    expect(wood.color).toBe(piece('windsor-chair').color);
    expect(fabric.color).toBe(palettes[0].colors[3]);
  });
});
