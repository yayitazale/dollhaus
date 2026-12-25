import { describe, expect, it } from 'vitest';
import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { readData } from '../server/house.mjs';
import { checkHouse } from '../src/check';
import type { Data } from '../src/data';
import { withFixed } from '../src/fixture-changes';
import { FLOORS as NONE, floorsOf, linkFloors, type Space } from '../src/spaces';
import { holes } from '../src/stairs';
import type { DerivedLayout, Fixture } from '../src/types';
import { builtIn, layoutOf, sameDesign, type Variant } from '../src/variant';
import { agreeing, designIn, type Doing, follow, joinVariant, splitVariant, toggleWhole, wholeOnes } from '../src/whole';

const raw = (await readData({ house: folderOf('red-cube'), libraries: [LIBRARY] })) as Data;
const two = (await readData({ house: folderOf('two-floors'), libraries: [LIBRARY] })) as Data;
// The house comes with one, and here there are two, to see how they get along
const spiral = { id: 'house-spiral-stairs', name: 'Spiral stairs', reason: 'They take less space.', house: true as const };
raw.spaces.home.proposals.push({ ...spiral, base: raw.spaces.home.layout.id, fixtures: { changes: { stairs: { shape: 'spiral', rect: [0.4, 5.2, 2.5, 7.3], steps: 21, angle: 360 } } } });
raw.spaces['first-floor'].proposals.push({ ...spiral, base: raw.spaces['first-floor'].layout.id });
const floors = floorsOf(linkFloors(raw.spaces));
const [ground, first] = floors;
const [SPIRAL, TURNED] = [spiral.id, 'house-stairs-turned'];
const today = (e: Space) => structuredClone(builtIn(e)[0]);
const part = (e: Space, id: string) => e.proposals.find((p) => p.id === id)!;
const planOf = (e: Space, goes: Variant) => withFixed(e.data, layoutOf(e.layout, goes, e.proposals));
const clean = (goes: Variant): Doing => ({ goes, past: [], future: [] });
const put = (e: Space, goes: Variant, id: string) => {
  const v = structuredClone(goes);
  toggleWhole(v, part(e, id), e, floors);
  return v;
};
const followed = (now: Doing, lead: Variant, saved: Variant[] = []) => follow(first, now, lead, ground, saved, today(first))!;
/** What the checker says of the two-floor house with something else in its design */
const broken = (how: (p: DerivedLayout, d: Data) => void) => {
  const d = structuredClone(two);
  how(d.spaces.home.proposals.find((p) => p.house)!, d);
  return checkHouse(d, Object.fromEntries(Object.keys(d.spaces).map((id) => [id, { data: `${id}.json` }]))).map((p) => `${p.file}: ${p.what}`).join('\n');
};

describe('designs of the whole house', () => {
  it('have a part on every floor, and the hole above follows the stairs', () => {
    expect(NONE.length).toBeGreaterThan(0);
    for (const id of [SPIRAL, TURNED]) {
      const [below, above] = floors.map((e) => planOf(e, put(e, today(e), id)));
      expect(holes(above, 'stairwell')).toEqual(holes(below, 'stairs'));
      const [was, is] = [first.data, above].map((v) => v.fixtures.find((q) => q.type === 'stairwell') as Fixture);
      expect(is).not.toEqual(was);
      expect(is).toMatchObject({ id: was.id, rise: was.rise, gap: was.gap });
    }
  });
  it('those that cannot go together replace each other on every floor', () => {
    expect(agreeing(floors, [SPIRAL, TURNED])).toEqual([SPIRAL]);
    for (const e of floors) expect(wholeOnes(e, put(e, put(e, today(e), SPIRAL), TURNED))).toEqual([TURNED]);
  });
  it('the other floor follows, and undoing brings back exactly what it had', () => {
    const before = today(first);
    before.furniture['his-chair'] = { locked: false };
    const on = put(ground, today(ground), SPIRAL);
    const there = followed(clean(before), on);
    expect(wholeOnes(first, there.goes)).toEqual([SPIRAL]);
    expect(followed(there, on)).toBeNull();
    const back = followed(there, today(ground));
    expect(back.goes).toEqual(before);
    expect(back.past).toEqual([]);
    expect(followed(back, on).goes).toEqual(there.goes);
  });
  it('what is changed afterwards on the other floor is not lost by undoing on this one', () => {
    const on = put(ground, today(ground), SPIRAL);
    const there = followed(clean(today(first)), on);
    const changed = structuredClone(there.goes);
    changed.palette = 'x';
    const back = followed({ goes: changed, past: [...there.past, there.goes], future: [] }, today(ground));
    expect(back.goes).toMatchObject({ palette: 'x', proposals: [] });
    expect(back.past.at(-1)).toEqual(changed);
  });
  it('are saved together and opened on every floor, and leaving them goes back to what there was', () => {
    const designs = floors.map((e): [string, Variant] => [e.id, put(e, today(e), SPIRAL)]);
    designs[1][1].palette = raw.palettes[0].id;
    const file = JSON.parse(JSON.stringify(joinVariant('v1', 'With spiral stairs', designs)));
    expect(file).toMatchObject({ id: 'v1', space: 'whole' });
    const parts = splitVariant(file, floors)!;
    for (const [id, v] of designs) expect(sameDesign(parts.get(id)!, v), id).toBe(true);
    const there = followed(clean(today(first)), parts.get('home')!, [parts.get('first-floor')!]);
    expect(there.goes).toMatchObject({ id: 'v1', house: true, palette: raw.palettes[0].id });
    expect(followed(there, today(ground)).goes).toEqual(today(first));
  });
  it('a variant of one floor cannot bring one, and one that is no longer there leaves all of them', () => {
    expect(designIn({ ...today(first), proposals: [SPIRAL, 'his-room-office'] }, first, floors)!.proposals).toEqual(['his-room-office']);
    const file = joinVariant('v1', 'Old', floors.map((e, i) => [e.id, { ...today(e), proposals: i ? [SPIRAL] : ['gone'] }]));
    for (const v of splitVariant(file, floors)!.values()) expect(v.proposals).toEqual([]);
    expect(splitVariant(today(ground), floors)).toBeNull();
    expect(designIn(file, { ...ground, id: 'garage' }, floors)).toBeNull();
  });
});

// It walks the whole house, and takes its time
describe('the checker, with designs of the whole house', { timeout: 30_000 }, () => {
  it('looks at the stairs on both floors', () => {
    const inWall = broken((p) => Object.assign(p.fixtures!.changes!, { stairs: { ...p.fixtures!.changes!.stairs, rect: [4.6, 1.6, 7.2, 3.6] }, nothing: {} }));
    expect(inWall).toMatch(/house-corner-stairs.*they go through the wall “middle”\n/);
    expect(inWall).toMatch(/they go through the wall .* of “first-floor”/);
    expect(inWall).toMatch(/there is no fixture “nothing” in “home”/);
  });
  it('and at the furniture of the floor above', () => {
    const lost = broken((_, d) => (d.spaces['first-floor'].proposals.find((p) => p.house)!.added = [{ id: 'chest', name: 'Chest', type: 'dresser', room: 'landing', center: [6.7, 1.8], size: [0.8, 0.45, 0.8], turn: 0 }]));
    expect(lost).toMatch(/house-corner-stairs”, “first-floor”: “chest”/);
  });
  it('a proposal of one floor still cannot change them', () => {
    expect(broken((p) => delete p.house)).toMatch(/Use “floors” instead of “base”/);
  });
});
