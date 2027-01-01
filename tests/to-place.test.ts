import { describe, expect, it } from 'vitest';
import { hasBack, problems } from '../src/fitting';
import { withFixed } from '../src/fixture-changes';
import { changeOf, cleanPlan, partsOf, tryWalls } from '../src/parts';
import { SPACES } from '../src/spaces';
import { bringBack, placeOf, removeFixture, setAside, sets, wait, waitFixture, waitingFixtures, waitingFurniture } from '../src/to-place';
import type { Home, Rect } from '../src/types';
import { apply, builtIn, inWhite, layoutOf, sanitize, type Variant } from '../src/variant';
import { newIn } from '../src/walls';
import { split } from '../src/works';

const space = SPACES.home;
const v = space.data;
const known = builtIn(space);
const shown = (goes: Variant) => apply(space.style, space.derived, space.layout, goes, space.proposals, v).layout;
/** A design with one more wall, and what is built in and is in its way */
const walled = (rect: Rect) => {
  const own = shown(inWhite());
  const home = withFixed(v, own);
  const r = tryWalls([...home.walls, { id: newIn('wall', home.walls.map((m) => m.id)), type: 'partition', rect }], own.furniture, home, v);
  return { ...r, goes: { ...inWhite(), plan: r.edit.plan } as Variant };
};

describe('what needs another place', () => {
  // Across the living room, over the sofa
  const sofa = shown(inWhite()).furniture.find((m) => /sofa/.test(m.type))!;
  const across = (): Rect => [sofa.center[0] - 0.05, 4.3, sofa.center[0] + 0.05, 8.5];
  it('is taken from where a wall goes, and nothing collides any more', () => {
    const { goes, problems: none } = walled(across());
    expect(none).toEqual([]);
    const gone = setAside(goes, known, space);
    expect(gone).toContain(sofa.id);
    expect(shown(goes).furniture.some((m) => m.id === sofa.id)).toBe(false);
    expect(waitingFurniture(goes, space).map((m) => m.id).sort()).toEqual([...gone].sort());
    const [home, all] = [withFixed(v, shown(goes)), shown(goes).furniture];
    const own = shown(inWhite()).furniture;
    for (const m of all) expect(problems(m, all, home).filter((p) => !problems(own.find((q) => q.id === m.id)!, own, withFixed(v, shown(inWhite()))).includes(p)), m.id).toEqual([]);
    expect(setAside(goes, known, space)).toEqual([]);
  });
  it('goes back if the wall does, and not before', () => {
    const { goes } = walled(across());
    const gone = setAside(goes, known, space);
    expect(bringBack(goes, known, space)).toEqual([]);
    delete goes.plan;
    expect(bringBack(goes, known, space).sort()).toEqual([...gone].sort());
    expect(goes.furniture).toEqual({});
  });
  it('is saved with what was chosen on it', () => {
    const { goes } = walled(across());
    goes.furniture[sofa.id] = { color: '#aabbcc' };
    setAside(goes, known, space);
    const back = sanitize(JSON.parse(JSON.stringify({ ...goes, id: 'x', name: 'x' })), v, space.layout, space.proposals)!;
    expect(back.furniture[sofa.id]).toEqual({ color: '#aabbcc', waiting: true });
  });
  it('a table waits with its chairs, as one thing', () => {
    const table = shown(inWhite()).furniture.find((m) => m.type === 'table' && m.cluster)!;
    const goes = inWhite();
    for (const m of shown(goes).furniture.filter((q) => q.cluster === table.cluster)) wait(goes, m.id, true);
    const all = sets(waitingFurniture(goes, space));
    expect(all.length).toBe(1);
    expect(all[0].m.id).toBe(table.id);
    expect(all[0].others.length).toBeGreaterThan(1);
  });
});

describe('what is built in', () => {
  const unit = v.fixtures.find((q) => q.type === 'base-units')!;
  // Beside the window over the sink
  const wall: Rect = [3, 0.3, 3.1, 3];
  it('does not stop a wall: it has to be given another place', () => {
    const r = walled(wall);
    expect(r.problems).toEqual([]);
    expect(r.aside).toContain(unit.id);
    for (const id of r.aside!) waitFixture(r.goes, id, true);
    expect(withFixed(v, shown(r.goes)).fixtures.some((q) => q.id === unit.id)).toBe(false);
    expect(waitingFixtures(r.goes, space).map((m) => m.id)).toContain(unit.id);
    expect(placeOf(r.goes, unit.id, space)).toBeNull();
  });
  it('belongs to the layout, and is saved with it', () => {
    const goes = inWhite();
    waitFixture(goes, unit.id, true);
    expect(split(goes.plan, v)).toEqual({ works: undefined, looks: { fixtures: { [unit.id]: { waiting: true } } } });
    const back = sanitize({ ...goes, id: 'x', name: 'x' }, v, space.layout, space.proposals)!;
    expect(back.plan).toEqual({ fixtures: { [unit.id]: { waiting: true } } });
    expect(bringBack(back, known, space)).toEqual([unit.id]);
    expect(layoutOf(space.layout, back, space.proposals, v).fixtures?.changes ?? {}).toEqual({});
  });
  it('is given a place against a wall, also in another room', () => {
    const goes = inWhite();
    const fridge = v.fixtures.find((q) => q.type === 'fridge')!;
    waitFixture(goes, fridge.id, true);
    expect(placeOf(goes, fridge.id, space)!.center).toEqual(placeOf(goes, fridge.id, space, fridge.room)!.center);
    for (const q of shown(goes).furniture.filter((m) => m.room === 'living-room')) goes.furniture[q.id] = { removed: true };
    const m = placeOf(goes, fridge.id, space, 'living-room')!;
    expect(m.room).toBe('living-room');
    const home = withFixed(v, { fixtures: { changes: changeOf(m).fixtures } });
    expect(hasBack(home, m)).toBe(true);
  });
});

describe('what is taken away', () => {
  const saved = (goes: Variant) => sanitize(JSON.parse(JSON.stringify({ ...goes, id: 'x', name: 'x' })), v, space.layout, space.proposals)!;
  const ids = (goes: Variant) => withFixed(v, shown(goes)).fixtures.map((q) => q.id);
  it('can be anything that is built in, and is saved', () => {
    for (const q of v.fixtures) {
      const goes = inWhite();
      removeFixture(goes, q.id);
      const back = saved(goes);
      expect(back.plan, q.id).toEqual({ fixtures: { [q.id]: { removed: true } } });
      expect(ids(back), q.id).not.toContain(q.id);
      expect(placeOf(back, q.id, space), q.id).not.toBeNull();
      waitFixture(back, q.id, false);
      expect(ids(back)).toContain(q.id);
    }
  });
  it('goes with the layout, but for the radiators, which are building work', () => {
    const goes = inWhite();
    for (const id of ['toilet', 'radiator-study']) removeFixture(goes, id);
    expect(split(goes.plan, v)).toEqual({ works: { fixtures: { 'radiator-study': { removed: true } } }, looks: { fixtures: { toilet: { removed: true } } } });
  });
  it('remembers where it had been moved to', () => {
    const goes = inWhite();
    const fridge = partsOf(v).find((m) => m.id === 'fridge')!;
    const rect: Rect = [3.82, 0.5, 4.46, 1.12];
    goes.plan = { fixtures: { fridge: { rect, front: 'S', room: 'kitchen' } } };
    removeFixture(goes, fridge.id);
    expect(saved(goes).plan?.fixtures?.fridge).toEqual({ rect, front: 'S', room: 'kitchen', removed: true });
  });
  it('a duct or a gate motor too, which do not move, and never the stairs', () => {
    const at = (type: string, more = {}) => ({ id: type, type, room: 'hall', rect: [5, 1, 5.3, 1.3], front: 'S', ...more }) as Home['fixtures'][number];
    const home: Home = { ...v, fixtures: [at('duct'), at('sensor', { onCeiling: true }), at('stairs', { rect: [4.6, 1, 5.5, 4] })] };
    const parts = partsOf(home).filter((m) => m.part === 'fixture');
    expect(parts.map((m) => [m.id, m.moves])).toEqual([['duct', 'still'], ['sensor', 'still']]);
    const plan = { fixtures: { duct: { removed: true as const }, stairs: { removed: true as const } } };
    expect(cleanPlan(plan, home)).toEqual({ fixtures: { duct: { removed: true } } });
  });
});
