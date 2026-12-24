import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import { problems } from '../src/fitting';
import { attracted, firstPlace, joinedTo, sofaOf } from '../src/modules';
import { tryOut, turned } from '../src/move';
import { SPACES } from '../src/spaces';
import type { Furniture, Home, Point } from '../src/types';

/** An empty room of 10 x 10 metres */
const room = { ...SPACES.home.data.rooms.find((r) => r.id === 'living-room')!, polygon: [[0, 0], [10, 0], [10, 10], [0, 10]] as Point[] };
const v = { ...SPACES.home.data, rooms: [room], terraces: [], fixtures: [], walls: [] } as Home;
const piece = (id: string, center: Point = [5, 5], turn = 0) => ({ ...catalog.furniture.find((p) => p.id === id)!, id: `${id}-${center}`, room: room.id, center, turn }) as unknown as Furniture;

describe('modular sofas', () => {
  it('a module left nearby joins the other one with its back in line', () => {
    const a = piece('plush-left-arm');
    const b = attracted(piece('plush-seat', [6.05, 5.1]), [a], v);
    expect(b.center[0]).toBeCloseTo(5 + (1.04 + 0.8) / 2);
    expect(b.center[1]).toBeCloseTo(5);
    const far = piece('plush-seat', [7, 5]);
    expect(attracted(far, [a], v)).toBe(far);
  });
  it('nothing joins on the side of an arm, nor two different families', () => {
    const a = piece('plush-left-arm');
    for (const m of [piece('plush-seat', [4, 5]), piece('raised-seat', [6, 5])]) expect(attracted(m, [a], v)).toBe(m);
  });
  it('a corner turns the sofa, on either side and with any turn', () => {
    for (const turn of [0, 90, 180, 270, 30]) {
      const seat = piece('raised-seat', [5, 5], turn);
      for (const arm of ['raised-left-arm', 'raised-right-arm']) {
        const corner = joinedTo(piece('raised-corner'), { ...seat, module: arm.slice(7) }, [seat], v)!;
        const all = [seat, corner];
        const last = joinedTo(piece(arm === 'raised-left-arm' ? 'raised-right-arm' : 'raised-left-arm', [1, 1]), corner, all, v)!;
        expect(problems(last, all, v)).toEqual([]);
        expect(sofaOf(seat, [...all, last])).toHaveLength(3);
        expect(Math.abs(last.turn - seat.turn) % 180, `${arm} ${turn}`).toBeCloseTo(90);
      }
    }
  });
  it('a pouf goes flush in front of the seat', () => {
    const a = piece('plush-seat');
    const b = attracted(piece('plush-pouf', [5.1, 6]), [a], v);
    expect(b.center[0]).toBeCloseTo(5);
    expect(b.center[1]).toBeCloseTo(5 + (0.98 + 0.8) / 2);
  });
  it('the whole sofa moves and turns together, and a module can leave on its own', () => {
    const a = piece('plush-left-arm');
    const b = joinedTo(piece('plush-seat'), a, [a], v)!;
    const c = joinedTo(piece('plush-right-arm'), b, [a, b], v)!;
    const all = [a, b, c];
    expect(sofaOf(b, all)).toHaveLength(3);
    const moved = tryOut(b, { ...b, center: [3, 3] }, all, v, undefined, true);
    expect(moved.problems).toEqual([]);
    expect(moved.movedOnes).toHaveLength(3);
    const after = turned(b, 90, all, v, undefined, true);
    expect(after.problems).toEqual([]);
    expect(sofaOf(after.movedOnes[0], after.movedOnes)).toHaveLength(3);
    expect(tryOut(c, { ...c, center: [8, 8] }, all, v).movedOnes).toHaveLength(1);
  });
});

describe('the first module', () => {
  it('leaves room for the next one at its open side', () => {
    const chaise = piece('plush-chaise');
    const wide = (m: Furniture) => ({ ...m, center: [5, 5] as Point, turn: 0 });
    const s = firstPlace(chaise, wide)!;
    expect(s.center).toEqual([4.1, 5]);
    expect(s.size).toEqual(chaise.size);
    expect(firstPlace({ ...chaise, mirror: true }, wide)!.center).toEqual([5.9, 5]);
  });
});
