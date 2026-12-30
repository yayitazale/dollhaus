import { describe, expect, it } from 'vitest';
import { DATA } from '../src/data';
import { linkFloors, type Space } from '../src/spaces';
import { changeOf, partsOf } from '../src/parts';
import { isPoint } from '../src/fitting';
import { withFixed } from '../src/fixture-changes';
import { apply, inWhite, sameDesign, sanitize, type Variant } from '../src/variant';
import { layoutFile, needsAdjusting, nowPlan, overtakenWorks, readPlans, sameWorks, split, together, withWorks, type Plan, type Works } from '../src/works';
import type { Parts } from '../src/whole';

/** A home on its own, with one floor and no garage. The whole ones are in whole.test.ts */
const space: Space = linkFloors({ home: DATA.spaces.home }).home;
const all = [space];
const { data: v, layout: d, proposals } = space;
const windowPart = partsOf(v).find((m) => m.type === 'window')!;
const h = v.walls.flatMap((m) => m.openings ?? []).find((o) => o.id === windowPart.id)!;
const opening = (more = {}) => ({ from: h.from, to: h.to, sill: h.sill, lintel: h.lintel, ...more });
/** The window 10 cm shorter, which always fits */
const moved = { openings: { [h.id]: opening({ to: h.to - 0.1 }) } };
const variant = (id: string, more: Partial<Variant> = {}): Variant => ({ ...inWhite(), id, name: id.toUpperCase(), ...more });
const plan = (id: string, more: Partial<Plan> = {}): Plan => ({ kind: 'plan', id, name: id, ...more });
const parts = (x: Variant): Parts => new Map([['home', x]]);
const works = (p?: Plan['plan']): Works => (p ? { floors: { home: p } } : {});
const by = (r: ReturnType<typeof readPlans>, id: string) => r.layouts.map((x) => x.get('home')!).find((x) => x.id === id)!;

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
    expect(readPlans([], all)).toEqual({ plans: [{ id: nowPlan('home'), name: space.current, works: {}, filed: false }], layouts: [] });
  });
  it('what was saved before there were plans does not go in a draft with the same building work', () => {
    const r = readPlans([variant('a', { plan: moved }), plan('plan-x', { plan: moved, draft: true })], all);
    expect([by(r, 'a').of, r.plans.map((p) => [p.id, p.draft])]).toEqual(['plan-a', [['plan-current', undefined], ['plan-a', undefined], ['plan-x', true]]]);
  });
  it('what was saved before there were plans looks the same, in today’s plan or in one of its own', () => {
    const files = [variant('b', { plan: moved }), variant('a', { palette: undefined }), variant('c', { plan: moved, furniture: {} })];
    const r = readPlans(files, all);
    expect(r.plans.map((p) => [p.id, p.name, p.filed])).toEqual([['plan-current', space.current, false], ['plan-b', 'B', false]]);
    expect(['a', 'b', 'c'].map((id) => by(r, id).of)).toEqual(['plan-current', 'plan-b', 'plan-b']);
    for (const f of files) expect(sameDesign(by(r, f.id), sanitize(f, v, d, proposals)!)).toBe(true);
  });
  it('what had been changed in today’s design is today’s plan', () => {
    const r = readPlans([variant('current', { plan: moved }), variant('a'), variant('b', { plan: moved })], all);
    expect(sameWorks(r.plans[0].works, works(moved))).toBe(true);
    expect([by(r, 'current').of, by(r, 'b').of, by(r, 'a').of]).toEqual(['plan-current', 'plan-current', 'plan-a']);
  });
  it('a saved layout takes the building work from its plan, and back', () => {
    const full = variant('a', { of: 'plan-x', plan: { openings: { [h.id]: opening({ to: h.to - 0.1, bars: [2, 3] }) } } });
    const file = layoutFile(parts(full), all, full) as Variant;
    expect(file.plan).toEqual({ openings: { [h.id]: opening({ bars: [2, 3] }) } });
    const files = [plan('plan-x', { plan: moved }), file];
    expect(sameDesign(by(readPlans(files, all), 'a'), full)).toBe(true);
    // With the plan changed, the layout follows it and keeps its looks
    const other = by(readPlans([plan('plan-x'), file], all), 'a');
    expect(other.plan?.openings?.[h.id]).toEqual(opening({ bars: [2, 3] }));
  });
  it('a layout whose plan is not there goes in today’s', () => {
    expect(by(readPlans([variant('a', { of: 'plan-gone' })], all), 'a').of).toBe('plan-current');
  });
  it('plans are of one space, and what is not one is not taken as such', () => {
    const r = readPlans([plan('plan-g', { space: 'garage' }), { kind: 'plan' }, null, 3, plan('plan-h', { plan: { openings: { nothing: {} } } as Plan['plan'] })], all);
    expect(r.plans.map((p) => [p.id, p.works])).toEqual([['plan-current', {}], ['plan-h', {}]]);
  });
  it('a layout that no longer fits in its plan is noticed', () => {
    const a = variant('a');
    expect(needsAdjusting(parts(a), parts(withWorks(a, works(moved), space)), all)).toBe(false);
    const m = partsOf(v).find((x) => x.type === 'radiator')!;
    const sofa = d.furniture.find((x) => x.type.includes('sofa'))!;
    const onSofa = changeOf({ ...m, center: sofa.center, room: sofa.room });
    expect(needsAdjusting(parts(a), parts(withWorks(a, works({ fixtures: { [m.id]: onSofa.fixtures![m.id] } }), space)), all)).toBe(true);
  });
  it('a layout remembers what it started from, without counting it as a change', () => {
    const files = [{ ...plan('plan-x', { plan: moved }), version: 'p1' }, { ...layoutFile(parts(variant('a')), all, variant('a', { of: 'plan-x' })), version: 'a1' }, variant('b')];
    const r = readPlans(files, all);
    expect(by(r, 'a').base).toEqual({ own: 'a1', works: works(moved) });
    expect(by(r, 'b').base).toBeUndefined();
    expect(sameDesign(by(r, 'a'), { ...by(r, 'a'), base: undefined })).toBe(true);
  });
  it('if someone changes the plan meanwhile, it is only asked about when both have', () => {
    const [mine, other] = [works(moved), works({ openings: { [h.id]: opening({ to: h.to - 0.2 }) } })];
    expect(overtakenWorks(mine, undefined, undefined)).toBe('same');
    expect(overtakenWorks(undefined, undefined, mine)).toBe('take');
    expect(overtakenWorks(mine, undefined, mine)).toBe('same');
    expect(overtakenWorks(mine, undefined, other)).toBe('ask');
    expect(overtakenWorks(undefined, mine, other)).toBe('ask');
  });
});

describe('sockets, light points and names of rooms', () => {
  const socket = d.furniture.find((m) => m.type === 'socket')!;
  const spot = v.lights.find((l) => !l.fixture)!;
  const spotId = `${spot.id}#${spot.keys?.[0] ?? 0}`;
  const room = v.rooms[0];
  const further: [number, number] = [socket.center[0] + 0.2, socket.center[1]];
  const place = { room: socket.room, center: further, turn: socket.turn, y: socket.y };
  const drawn = (x: Variant) => apply(space.style, space.derived, d, x, proposals, v).layout.furniture;

  it('where they are and what a room is called belong to the plan', () => {
    const p = { points: { [socket.id]: place, extra: { from: 'double-socket', ...place } }, rooms: { [room.id]: { name: 'Den' } } };
    expect(split(p, v)).toEqual({ works: p });
    // The name it already had is no change
    expect(split({ rooms: { [room.id]: { name: room.name } } }, v)).toEqual({});
    const x = variant('a', { plan: p, furniture: { [socket.id]: { color: '#112233' } } });
    const file = layoutFile(parts(x), all, { id: 'a', name: 'A', of: 'plan-1' });
    expect(JSON.stringify(file)).not.toContain('points');
    const r = readPlans([plan('plan-1', { plan: p }), file], all);
    expect(sameDesign(by(r, 'a'), sanitize(x, v, d, proposals)!)).toBe(true);
  });
  it('what a layout saved before keeps of a socket or a lamp is drawn as it was', () => {
    const old = variant('old', { furniture: { [socket.id]: { center: further } }, added: [{ id: 'n-1', from: 'double-socket', name: 'Socket', room: socket.room, center: further, turn: 0 }] as Variant['added'] });
    const [read] = readPlans([old], all).layouts;
    const goes = read.get('home')!;
    expect(goes.of).toBe('plan-current');
    expect(goes.plan?.points).toBeUndefined();
    expect(drawn(goes).find((m) => m.id === socket.id)!.center).toEqual(further);
    expect(drawn(goes).some((m) => m.id === 'n-1')).toBe(true);
  });
  it('the place in the plan wins over the one of the layout, which keeps what it looks like', () => {
    const x = variant('a', { plan: { points: { [socket.id]: place } }, furniture: { [socket.id]: { center: [0, 0], color: '#112233' } } });
    const m = drawn(sanitize(x, v, d, proposals)!).find((q) => q.id === socket.id)!;
    expect([m.center, m.color]).toEqual([further, '#112233']);
    const gone = sanitize(variant('b', { plan: { points: { [socket.id]: { removed: true } } } }), v, d, proposals)!;
    expect(drawn(gone).some((q) => q.id === socket.id)).toBe(false);
  });
  it('another lamp in the place of a spotlight of the home is not building work', () => {
    const goes = sanitize(variant('a', { fittings: { [spotId]: 'round-downlight' } }), v, d, proposals)!;
    expect(goes.fittings).toEqual({ [spotId]: 'round-downlight' });
    expect(split(goes.plan, v)).toEqual({});
    const { layout } = apply(space.style, space.derived, d, goes, proposals, v);
    const lamp = layout.furniture.find((m) => m.id === spotId)!;
    expect(isPoint(lamp)).toBe(true);
    expect(lamp.center.map((n) => +n.toFixed(3))).toEqual(spot.points[0].map((n) => +n.toFixed(3)));
    expect(withFixed(v, layout).lights.find((l) => l.id === spot.id)?.points.length ?? 0).toBe(spot.points.length - 1);
    // Only lamps go there
    expect(sanitize(variant('b', { fittings: { [spotId]: 'curved-sofa-2' } }), v, d, proposals)!.fittings ?? {}).toEqual({});
  });
  it('a room takes its new name, and one that is not of the home is left out', () => {
    const goes = sanitize(variant('a', { plan: { rooms: { [room.id]: { name: 'Den' }, nowhere: { name: 'X' }, [v.rooms[1].id]: { name: '  ' } } } }), v, d, proposals)!;
    expect(goes.plan!.rooms).toEqual({ [room.id]: { name: 'Den' } });
    const { layout } = apply(space.style, space.derived, d, goes, proposals, v);
    const named = withFixed(v, layout);
    expect(named.rooms.map((z) => z.name)).toEqual(['Den', ...v.rooms.slice(1).map((z) => z.name)]);
    expect(v.rooms[0].name).toBe(room.name);
  });
});
