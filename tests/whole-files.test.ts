import { describe, expect, it } from 'vitest';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { currentId, floorOf, nowPlan, WHOLE, wholeFiles, withPlan } from '../server/floors.mjs';
import { readData } from '../server/house.mjs';
import type { Data } from '../src/data';
import { changeOf, partsOf } from '../src/parts';
import { allOf, floorsOf, isApart, linkFloors, type Space } from '../src/spaces';
import { holes } from '../src/stairs';
import { builtIn, inWhite, sameDesign, type Variant } from '../src/variant';
import type { Parts } from '../src/whole';
import { layoutFile, needsAdjusting, planFile, readPlans, sameWorks, withWorks, worksOf } from '../src/works';

const SPACES = [{ id: 'home', name: 'Ground floor' }, { id: 'first-floor', name: 'First floor' }, { id: 'garage', name: 'Garage' }];
type File = { id: string; name?: string; of?: string; locked?: boolean; version?: string; designs?: string[]; pieces?: object; floors: Record<string, { palette?: string; plan?: object; proposals?: string[]; follows?: true }> };
const read = (files: unknown[], spaces = SPACES) => new Map((wholeFiles(files, spaces) as File[]).map((x) => [x.id, x]));
const works = (to: number) => ({ openings: { w: { from: 0, to } } });

describe('what was saved floor by floor, read as of the whole house', () => {
  it('has the other floors as today’s designs said, and keeps its id, its lock and its version', () => {
    const r = read([
      { id: 'current-first-floor', name: 'x', space: 'first-floor', palette: 'up' },
      { id: 'blue', name: 'Blue', palette: 'blue', locked: true, version: 'v1' },
    ]);
    expect([...r.keys()]).toEqual(['blue', currentId(WHOLE)]);
    expect(r.get('blue')).toEqual({ id: 'blue', name: 'Blue', space: WHOLE, locked: true, version: 'v1', floors: { 'first-floor': { palette: 'up' }, home: { palette: 'blue' } } });
    expect(r.get('current-whole')).toMatchObject({ of: 'plan-current-whole', floors: { 'first-floor': { palette: 'up' } } });
  });
  it('brings the plans too, with the building work of today’s on the other floors', () => {
    const r = read([
      { kind: 'plan', id: 'plan-current-garage', name: 'x', space: 'garage', plan: works(1) },
      { kind: 'plan', id: 'plan-x', name: 'Extension', plan: works(2) },
      { id: 'a', name: 'A', of: 'plan-x' }, { id: 'b', name: 'B', of: 'plan-current' },
    ]);
    expect(r.get('plan-x')!.floors).toEqual({ garage: works(1), home: works(2) });
    expect(r.get(nowPlan(WHOLE))!.floors).toEqual({ garage: works(1) });
    expect([r.get('a')!.of, r.get('b')!.of]).toEqual(['plan-x', 'plan-current-whole']);
  });
  it('two floors with a design of the same name say whose each one is', () => {
    const r = read([{ id: 'a', name: 'Blue' }, { id: 'b', name: 'Blue', space: 'first-floor' }, { id: 'c', name: 'Red' }]);
    expect(['a', 'b', 'c'].map((id) => r.get(id)!.name)).toEqual(['Blue (Ground floor)', 'Blue (First floor)', 'Red']);
  });
  it('those of all the floors get the garage they did not have, and what is saved now is not touched', () => {
    const before = { id: 'v', name: 'V', space: WHOLE, floors: { home: {}, 'first-floor': {} } };
    const garage = { id: 'current-garage', name: 'x', space: 'garage', palette: 'grey' };
    expect(read([before, garage]).get('v')!.floors.garage).toEqual({ palette: 'grey', follows: true });
    const now = { ...before, floors: { ...before.floors, garage: { palette: 'mine' } } };
    expect(read([now, garage]).get('v')).toEqual(now);
    const today = { id: 'current-whole', name: 'x', space: WHOLE, floors: { home: { palette: 'new' }, 'first-floor': {}, garage: {} } };
    expect(read([today, { id: 'current', name: 'x', palette: 'old' }]).get('current-whole')).toEqual(today);
  });
  it('a home with one floor is left as it is, and one that lost the others keeps its own', () => {
    const [home] = SPACES;
    const files = [{ id: 'current', name: 'x' }, { id: 'a', name: 'A', of: 'plan-x' }];
    expect(wholeFiles(files, [home])).toEqual(files);
    const r = read([{ id: 'v', name: 'V', space: WHOLE, of: 'plan-current-whole', floors: { home: { palette: 'p' }, garage: {} } }], [home]);
    expect(r.get('v')).toEqual({ id: 'v', name: 'V', of: 'plan-current', palette: 'p' });
  });
  it('what is not a design does no harm', () => {
    expect(wholeFiles([null, 3, 'x', [], { id: 'z', space: 'cellar' }], SPACES)).toEqual([]);
  });
  it('with its plan put in, each floor has its building work and the stairs of the plan', () => {
    const plan = { kind: 'plan', id: 'p', name: 'P', space: WHOLE, designs: ['stairs'], floors: { home: works(2) } };
    const v = withPlan({ id: 'a', name: 'A', space: WHOLE, of: 'p', floors: { home: { plan: { openings: { w: { slim: true } } } }, garage: { proposals: ['desk'] } } }, new Map([['p', plan]]));
    expect(floorOf(v, 'home')).toMatchObject({ id: 'a', proposals: ['stairs'], plan: { openings: { w: { from: 0, to: 2, slim: true } } } });
    expect(floorOf(v, 'garage')).toMatchObject({ space: 'garage', proposals: ['stairs', 'desk'] });
  });
});

const data = (await readData({ house: folderOf('two-floors'), libraries: [LIBRARY] })) as Data;
const sample = (await readData({ house: folderOf('sample'), libraries: [LIBRARY] })) as Data;
const all = allOf(linkFloors(data.spaces));
const STAIRS = data.spaces.home.proposals.find((p) => p.house)!.id;
const windowOf = (e: Space) => e.data.walls.flatMap((m) => m.openings ?? []).find((o) => o.id === partsOf(e.data).find((m) => m.type === 'window')!.id)!;
const shorter = (e: Space) => {
  const h = windowOf(e);
  return { openings: { [h.id]: { from: h.from, to: h.to - 0.1, sill: h.sill, lintel: h.lintel } } };
};
const parts = (more: (e: Space) => Partial<Variant>): Parts => new Map(all.map((e) => [e.id, { ...inWhite(), id: 'a', name: 'A', ...(e.id !== 'home' && { space: e.id }), ...more(e) }]));

describe('plans of the whole house', () => {
  const [ground, first] = all;
  const full = parts((e) => ({ of: 'plan-x', palette: data.palettes[0].id, plan: shorter(e), proposals: [STAIRS] }));
  const plan = planFile({ id: 'plan-x', name: 'X', works: worksOf(full, all) }, all);
  it('have the work of every floor and the stairs, and the layout only what it looks like', () => {
    expect(plan).toEqual({ kind: 'plan', id: 'plan-x', name: 'X', space: WHOLE, designs: [STAIRS], floors: { [ground.id]: shorter(ground), [first.id]: shorter(first) } });
    const file = layoutFile(full, all, full.get('home')!) as unknown as File;
    expect(file).toMatchObject({ id: 'a', space: WHOLE, of: 'plan-x' });
    for (const part of Object.values(file.floors)) expect([part.plan, part.proposals]).toEqual([undefined, []]);
    const back = readPlans(JSON.parse(JSON.stringify([plan, file])), all).layouts[0];
    for (const e of all) expect(sameDesign(back.get(e.id)!, full.get(e.id)!), e.id).toBe(true);
  });
  it('changing the work of one floor changes every layout of the plan', () => {
    const file = layoutFile(full, all, full.get('home')!);
    const { plans, layouts } = readPlans([planFile({ id: 'plan-x', name: 'X', works: { floors: { [first.id]: shorter(first) } } }, all), file], all);
    expect(sameWorks(worksOf(layouts[0], all), plans.find((p) => p.id === 'plan-x')!.works)).toBe(true);
    expect([layouts[0].get('home')!.plan, layouts[0].get('home')!.proposals]).toEqual([undefined, []]);
  });
  it('designs with their stairs inside, from before, go to a plan that has them', () => {
    const { plans, layouts } = readPlans([{ id: 'v', name: 'V', space: WHOLE, floors: { home: { proposals: [STAIRS] }, 'first-floor': { proposals: [STAIRS] } } }], all);
    expect(plans.map((p) => [p.id, p.works.designs])).toEqual([['plan-current-whole', undefined], ['plan-v', [STAIRS]]]);
    expect(layouts[0].get('home')!.of).toBe('plan-v');
  });
  it('a layout that no longer fits is noticed on any of the floors', () => {
    const { home, garage } = linkFloors(sample.spaces);
    const both = [garage!, home];
    const now: Parts = new Map(both.map((e) => [e.id, builtIn(e)[0]]));
    const bed = home.layout.furniture.find((x) => x.type.includes('bed'))!;
    const radiator = partsOf(home.data).find((m) => m.type === 'radiator')!;
    const onBed = { [radiator.id]: changeOf({ ...radiator, center: bed.center, room: bed.room }).fixtures![radiator.id] };
    expect(needsAdjusting(now, now, both)).toBe(false);
    expect(needsAdjusting(now, new Map(both.map((e) => [e.id, withWorks(now.get(e.id)!, { floors: { home: { fixtures: onBed } } }, e)])), both)).toBe(true);
  });
});

describe('garages', () => {
  it('one under the house is one more floor, joined by its stairs, and there can be another one', async () => {
    const d = (await readData({ house: folderOf('villa-garage'), libraries: [LIBRARY] })) as Data;
    const spaces = linkFloors(d.spaces);
    expect(floorsOf(spaces).map((e) => e.id)).toEqual(['basement-garage', 'home']);
    expect(allOf(spaces).map((e) => [e.id, !!e.garage, isApart(e)])).toEqual([['basement-garage', true, false], ['home', false, false], ['second-garage', true, true]]);
    expect(holes(spaces.home.data, 'stairwell')).toHaveLength(1);
    expect(holes(spaces.home.data, 'stairwell')).toEqual(holes(spaces['basement-garage'].data, 'stairs'));
    const { layouts } = readPlans([{ id: 'v', name: 'V', space: 'second-garage' }], allOf(spaces));
    expect([...layouts[0].keys()]).toEqual(['basement-garage', 'home', 'second-garage']);
  });
});
