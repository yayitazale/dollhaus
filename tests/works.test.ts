import { describe, expect, it } from 'vitest';
import { SPACES } from '../src/spaces';
import { changeOf, partsOf } from '../src/parts';
import { inWhite, sameDesign, sanitize, type Variant } from '../src/variant';
import { layoutFile, needsAdjusting, nowPlan, overtakenWorks, readPlans, sameWorks, split, together, withWorks, type Plan } from '../src/works';

const space = SPACES.home;
const { data: v, layout: d, proposals } = space;
const windowPart = partsOf(v).find((m) => m.type === 'window')!;
const h = v.walls.flatMap((m) => m.openings ?? []).find((o) => o.id === windowPart.id)!;
const opening = (more = {}) => ({ from: h.from, to: h.to, sill: h.sill, lintel: h.lintel, ...more });
/** The window 10 cm shorter, which always fits */
const moved = { openings: { [h.id]: opening({ to: h.to - 0.1 }) } };
const variant = (id: string, more: Partial<Variant> = {}): Variant => ({ ...inWhite(), id, name: id.toUpperCase(), ...more });
const plan = (id: string, more: Partial<Plan> = {}): Plan => ({ kind: 'plan', id, name: id, ...more });
const by = (r: ReturnType<typeof readPlans>, id: string) => r.layouts.find((x) => x.id === id)!;

describe('plans and their layouts', () => {
  it('where an opening is belongs to the plan, and what it looks like, to the layout', () => {
    expect(split(moved, v)).toEqual({ works: moved });
    expect(split({ openings: { [h.id]: opening() } }, v)).toEqual({});
    const both = split({ openings: { [h.id]: opening({ to: h.to - 0.1, bars: [2, 3] }) } }, v);
    expect(both).toEqual({ works: moved, looks: { openings: { [h.id]: opening({ bars: [2, 3] }) } } });
    expect(together(both.looks, both.works)).toEqual({ openings: { [h.id]: opening({ to: h.to - 0.1, bars: [2, 3] }) }, fixtures: undefined, lights: undefined, railings: undefined });
  });
  it('a radiator that moves is building work, and its colour is not', () => {
    const m = partsOf(v).find((x) => x.type === 'radiator')!;
    expect(split(changeOf(m), v)).toEqual({});
    const blue = split(changeOf({ ...m, color: '#112233' }), v);
    expect([blue.works, blue.looks?.fixtures?.[m.id].color]).toEqual([undefined, '#112233']);
    const far = split(changeOf({ ...m, center: [m.center[0] + 0.1, m.center[1] + 0.1] }), v);
    expect(Object.keys(far.works!.fixtures!)).toEqual([m.id]);
    expect(far.looks).toBeUndefined();
  });
  it('kitchen and bathroom units stay in the layout', () => {
    const m = partsOf(v).find((x) => x.part === 'fixture' && x.type !== 'radiator')!;
    const c = changeOf({ ...m, center: [m.center[0] + 0.1, m.center[1]] });
    expect(split(c, v)).toEqual({ looks: { fixtures: c.fixtures } });
  });
  it('a light point that moves or goes away is building work', () => {
    const l = v.lights.find((x) => !x.fixture)!;
    expect(split({ lights: { [l.id]: { [String(l.keys?.[0] ?? 0)]: l.points[0] } } }, v)).toEqual({});
    const gone = { lights: { [l.id]: { [String(l.keys?.[0] ?? 0)]: null } } };
    expect(split(gone, v)).toEqual({ works: gone });
  });
  it('a home with nothing saved has only today’s plan', () => {
    expect(readPlans([], space)).toEqual({ plans: [{ kind: 'plan', id: nowPlan('home'), name: space.current, filed: false }], layouts: [] });
  });
  it('what was saved before there were plans looks the same, in today’s plan or in one of its own', () => {
    const files = [variant('b', { plan: moved }), variant('a', { palette: undefined }), variant('c', { plan: moved, furniture: {} })];
    const r = readPlans(files, space);
    expect(r.plans.map((p) => [p.id, p.name, p.filed])).toEqual([['plan-current', space.current, false], ['plan-b', 'B', false]]);
    expect(['a', 'b', 'c'].map((id) => by(r, id).of)).toEqual(['plan-current', 'plan-b', 'plan-b']);
    for (const f of files) expect(sameDesign(by(r, f.id), sanitize(f, v, d, proposals)!)).toBe(true);
  });
  it('what had been changed in today’s design is today’s plan', () => {
    const r = readPlans([variant('current', { plan: moved }), variant('a'), variant('b', { plan: moved })], space);
    expect(sameWorks(r.plans[0].plan, moved)).toBe(true);
    expect([by(r, 'current').of, by(r, 'b').of, by(r, 'a').of]).toEqual(['plan-current', 'plan-current', 'plan-a']);
  });
  it('a saved layout takes the building work from its plan, and back', () => {
    const full = variant('a', { of: 'plan-x', plan: { openings: { [h.id]: opening({ to: h.to - 0.1, bars: [2, 3] }) } } });
    const file = layoutFile(full, v);
    expect(file.plan).toEqual({ openings: { [h.id]: opening({ bars: [2, 3] }) } });
    const files = [plan('plan-x', { plan: moved }), file];
    expect(sameDesign(by(readPlans(files, space), 'a'), full)).toBe(true);
    // With the plan changed, the layout follows it and keeps its looks
    const other = by(readPlans([plan('plan-x'), file], space), 'a');
    expect(other.plan?.openings?.[h.id]).toEqual(opening({ bars: [2, 3] }));
  });
  it('a layout whose plan is not there goes in today’s', () => {
    expect(by(readPlans([variant('a', { of: 'plan-gone' })], space), 'a').of).toBe('plan-current');
  });
  it('plans are of one space, and what is not one is not taken as such', () => {
    const r = readPlans([plan('plan-g', { space: 'garage' }), { kind: 'plan' }, null, 3, plan('plan-h', { plan: { openings: { nothing: {} } } as Plan['plan'] })], space);
    expect(r.plans.map((p) => [p.id, p.plan])).toEqual([['plan-current', undefined], ['plan-h', undefined]]);
  });
  it('a layout that no longer fits in its plan is noticed', () => {
    const a = variant('a');
    expect(needsAdjusting(a, withWorks(a, moved, v), space)).toBe(false);
    const m = partsOf(v).find((x) => x.type === 'radiator')!;
    const sofa = d.furniture.find((x) => x.type.includes('sofa'))!;
    const works = changeOf({ ...m, center: sofa.center, room: sofa.room });
    expect(needsAdjusting(a, withWorks(a, { fixtures: { [m.id]: works.fixtures![m.id] } }, v), space)).toBe(true);
  });
  it('a layout remembers what it started from, without counting it as a change', () => {
    const files = [{ ...plan('plan-x', { plan: moved }), version: 'p1' }, { ...layoutFile(variant('a', { of: 'plan-x' }), v), version: 'a1' }, variant('b')];
    const r = readPlans(files, space);
    expect(by(r, 'a').base).toEqual({ own: 'a1', works: moved });
    expect(by(r, 'b').base).toBeUndefined();
    expect(sameDesign(by(r, 'a'), { ...by(r, 'a'), base: undefined })).toBe(true);
  });
  it('if someone changes the plan meanwhile, it is only asked about when both have', () => {
    const other = { openings: { [h.id]: opening({ to: h.to - 0.2 }) } };
    expect(overtakenWorks(moved, undefined, undefined)).toBe('same');
    expect(overtakenWorks(undefined, undefined, moved)).toBe('take');
    expect(overtakenWorks(moved, undefined, moved)).toBe('same');
    expect(overtakenWorks(moved, undefined, other)).toBe('ask');
    expect(overtakenWorks(undefined, moved, other)).toBe('ask');
  });
});
