import { describe, expect, it } from 'vitest';
import { actionOf, cleanDoor, designOf, DOOR_ACTIONS, DOOR_DESIGNS, letsLight, openLeaves, slideOf, sweepsOf } from '../src/doors';
import { problems } from '../src/fitting';
import { asWork, joinPlans, withFixed } from '../src/fixture-changes';
import { blocksLight } from '../src/lights';
import { changeOf, cleanPlan, partsOf, tryDoor } from '../src/parts';
import { SPACES } from '../src/spaces';
import type { Fixture, Furniture, Home, Opening, OpeningChange, Point, Wall } from '../src/types';
import { obstacles } from '../src/walk';
import { canOpen } from '../src/windows';

const base = SPACES.home.data;
const zone = (id: string, x: number, z: number, w: number, d: number) => ({ ...base.rooms[0], id, ceiling: 2.5, polygon: [[x, z], [x + w, z], [x + w, z + d], [x, z + d]] as Point[] });
const door = { id: 'd', name: 'Door', type: 'door', from: 2, to: 2.8, sill: 0, lintel: 2.05, hinge: 'from', opens: 1 } as Opening;
const wall = { id: 'm', type: 'partition', rect: [0, 3, 4, 3.1], openings: [door] } as Wall;
const next = { id: 'm2', type: 'partition', rect: [4, 3, 6, 3.1], openings: [{ ...door, id: 'e', from: 4.5, to: 5.3 }] } as Wall;
const v: Home = { ...base, clearHeight: 2.5, rooms: [zone('a', 0, 0, 6, 3), zone('b', 0, 3.1, 6, 3)], terraces: [], walls: [wall, next], fixtures: [], lights: [], bulkheads: [], railings: [], dividers: [], bounds: undefined, pitchedRoofs: undefined };
const part = (home = v) => partsOf(home).find((m) => m.id === 'd')!;
const why = (c: OpeningChange, home = v, all: Furniture[] = []) => tryDoor(part(home), c, all, home).problems;
const box = (center: Point, size: Furniture['size'] = [0.4, 0.4, 1]) => ({ id: 'x', name: 'x', type: 'dresser', room: center[1] > 3 ? 'b' : 'a', center, size, turn: 0 }) as Furniture;

describe('types of door', () => {
  it('those of before are the same with their new names', () => {
    expect([actionOf(door), actionOf({ ...door, sliding: true }), designOf(door), designOf({ ...door, stainedGlass: true })]).toEqual(['swing', 'pocket', 'flush', 'glazed']);
    expect(actionOf({ ...door, sliding: true, action: 'double' })).toBe('double');
  });
  it('each one is saved with a design', () => {
    for (const { id: action } of DOOR_ACTIONS) for (const { id: design } of DOOR_DESIGNS) {
      const plan = joinPlans(changeOf(part()), { openings: { d: { action, design, hinge: 'to', opens: -1 } } });
      expect(cleanPlan(JSON.parse(JSON.stringify(plan)), v)).toEqual({ openings: plan.openings });
      expect(withFixed(v, { fixtures: asWork(plan) }).walls[0].openings![0]).toMatchObject({ action, design, hinge: 'to', opens: -1 });
    }
    expect(cleanDoor({ action: 'nonsense', design: 3, hinge: 'up', opens: 2 } as unknown as OpeningChange, door)).toEqual({});
  });
  it('the front door changes its leaf and its hinges, not the way it opens', () => {
    expect(cleanDoor({ action: 'double', design: 'panels', hinge: 'to', opens: -1 }, { type: 'entrance' })).toEqual({ design: 'panels', hinge: 'to' });
  });
  it('two leaves sweep half as much each', () => {
    expect(sweepsOf(wall, door).map((s) => s.radius)).toEqual([expect.closeTo(0.8)]);
    expect(sweepsOf(wall, { ...door, action: 'double' }).map((s) => s.radius)).toEqual([expect.closeTo(0.4), expect.closeTo(0.4)]);
    expect(openLeaves(wall, { ...door, action: 'double' })).toHaveLength(2);
  });
  it('furniture in the way of one leaf is not in that of a sliding one', () => {
    const inWay = box([2.4, 3.8]);
    const with_ = (c: OpeningChange) => problems(inWay, [inWay], withFixed(v, { fixtures: { openings: { d: c } } }));
    expect(with_({})).toHaveLength(1);
    expect(with_({ action: 'folding' })).toHaveLength(0);
    expect(with_({ action: 'pocket' })).toHaveLength(0);
    expect(with_({ opens: -1 })).toHaveLength(0);
    // One against the wall is in that of the one that slides along it
    const against = box([1.5, 3.3]);
    const slides = (c: OpeningChange) => problems(against, [against], withFixed(v, { fixtures: { openings: { d: { action: 'barn', ...c } } } })).length;
    expect([slides({}), slides({ hinge: 'to' }), slides({ opens: -1 })]).toEqual([1, 0, 0]);
  });
  it('to slide it needs wall, which can go on in the next one, and no other door there', () => {
    expect(why({ action: 'pocket' })).toEqual([]);
    expect(slideOf(wall, { ...door, action: 'pocket', hinge: 'to' })).toEqual([2.8, 3, expect.closeTo(3.6), 3.1]);
    const near = (from: number) => ({ ...v, walls: [{ ...wall, openings: [{ ...door, from, to: from + 0.8 }] }, next] }) as Home;
    expect(why({ action: 'pocket' }, near(0.3)).length).toBe(1);
    expect(why({ action: 'pocket', hinge: 'to' }, near(2.85))).toEqual([]);
    expect(why({ action: 'pocket', hinge: 'to' }, near(3.1)).length).toBe(1);
  });
  it('it does not open into what is built in', () => {
    const home = { ...v, fixtures: [{ id: 'f', type: 'fridge', room: 'a', rect: [2.1, 2.4, 2.7, 2.9], front: 'N' } as Fixture] };
    expect(why({ opens: -1 }, home).length).toBe(1);
    expect(why({ design: 'glass' }, home)).toEqual([]);
  });
  it('without a door it is always open, and nothing is in the way', () => {
    const h = { ...door, action: 'none' } as Opening;
    expect(canOpen(h)).toBe(false);
    expect(obstacles({ ...v, walls: [{ ...wall, openings: [h] }] }, null)).toHaveLength(2);
  });
  it('light goes through those with glass when they are closed', () => {
    expect(DOOR_DESIGNS.filter((d) => letsLight({ ...door, design: d.id })).map((d) => d.id)).toEqual(['glazed', 'half-glazed', 'panes', 'steel', 'glass']);
    expect([blocksLight(door), blocksLight({ ...door, design: 'steel' })]).toEqual([true, false]);
  });
});
