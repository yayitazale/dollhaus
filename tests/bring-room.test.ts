import { describe, expect, it } from 'vitest';
import { bringable, bringRooms, differingRooms } from '../src/bring-room';
import { isPoint } from '../src/fitting';
import { withFixed } from '../src/fixture-changes';
import { SPACES } from '../src/spaces';
import { removeFixture } from '../src/to-place';
import { apply, builtIn, sanitize, toggleProposal, type Variant } from '../src/variant';

const space = SPACES.home;
const v = space.data;
const [current, empty] = builtIn(space);
const design = (id: string, change: (g: Variant) => void = () => {}): Variant => {
  const g = { ...structuredClone(current), id, name: id };
  change(g);
  return g;
};
const proposal = (id: string) => design(id, (g) => void toggleProposal(g, id, v, space.layout, space.proposals));
const shown = (g: Variant) => apply(space.style, space.derived, space.layout, g, space.proposals, v);
/** What is in some rooms, or out of them */
const inRooms = (g: Variant, rooms: string[], yes = true) => {
  const { style, layout } = shown(g);
  const here = (room: string) => rooms.includes(room) === yes;
  return {
    // Sockets, switches and fixed lamps are the plan's
    furniture: layout.furniture.filter((m) => here(m.room) && !isPoint(m)).map(({ id, center, turn, size, color }) => ({ id, center, turn, size, color })).sort((a, b) => a.id.localeCompare(b.id)),
    // Radiators are building work: they are those of the plan, also in the empty design
    fixtures: withFixed(v, layout).fixtures.filter((q) => here(q.room) && !/radiator/.test(q.type)).map((q) => q.id).sort(),
    finishes: Object.fromEntries(Object.entries(style.rooms).filter(([id]) => here(id))),
  };
};
/** The result is as `from` in the rooms brought and as `to` in the others, also once saved and read again */
function check(to: Variant, from: Variant, rooms: string[]) {
  const { goes } = bringRooms(to, from, rooms, space);
  const read = sanitize(structuredClone(goes), v, space.layout, space.proposals)!;
  for (const g of [goes, read]) {
    expect(inRooms(g, rooms)).toEqual(inRooms(from, rooms));
    expect(inRooms(g, rooms, false)).toEqual(inRooms(to, rooms, false));
  }
  expect(goes.id).toBe(to.id);
  expect(goes.name).toBe(to.name);
  return goes;
}

const colored = design('mine', (g) => {
  g.furniture.sofa = { color: '#aa2211' };
  g.furniture['coffee-table'] = { removed: true };
  g.rooms['living-room'] = { wall: { color: '#223344' } };
  g.rooms.study = { wall: { color: '#556677' } };
});

describe('bring a room', () => {
  it('copies what is in it and leaves the rest', () => {
    check(design('a'), colored, ['living-room']);
    check(colored, design('a'), ['living-room']);
    check(colored, design('a'), ['study']);
  });
  it('works with the proposals of the home', () => {
    const [sofa, study] = [proposal('living-room-window'), proposal('study-bedroom')];
    const one = check(colored, sofa, ['living-room']);
    // And another one on top: they are combined
    const two = check(one, study, ['study']);
    expect(two.proposals.sort()).toEqual(['living-room-window', 'study-bedroom']);
    // Back to today's living room, the study stays
    expect(check(two, design('a'), ['living-room']).proposals).toEqual(['study-bedroom']);
  });
  it('brings an empty room, and fills one of an empty design', () => {
    check(design('a'), empty, ['kitchen']);
    check(design('a'), empty, ['living-room', 'study']);
    check(empty, design('a'), ['kitchen']);
    check(empty, colored, ['living-room']);
  });
  it('takes what is built in as the other one has it', () => {
    const unit = withFixed(v, shown(current).layout).fixtures.find((q) => q.room === 'kitchen')!;
    const without = design('b', (g) => removeFixture(g, unit.id));
    check(design('a'), without, ['kitchen']);
    check(without, design('a'), ['kitchen']);
    expect(check(without, design('a'), ['study']).plan).toEqual(without.plan);
  });
  it('leaves the sockets and switches, which are where the plan says', () => {
    const points = (g: Variant) => shown(g).layout.furniture.filter(isPoint).map((m) => m.id).sort();
    expect(points(design('a')).length).toBeGreaterThan(0);
    const goes = check(design('a'), empty, ['bedroom']);
    expect(points(goes)).toEqual(points(design('a')));
    const painted = design('b', (g) => void (g.furniture[points(design('a'))[0]] = { color: '#101010' }));
    const room = shown(painted).layout.furniture.find((m) => m.id === points(design('a'))[0])!.room;
    expect(bringRooms(design('a'), painted, [room], space).goes.furniture[points(design('a'))[0]]).toEqual({ color: '#101010' });
  });
  it('with all the rooms of the floor, the floor is as in the other', () => {
    const rooms = bringable(v);
    const goes = check(proposal('study-bedroom'), colored, rooms);
    expect(goes.furniture).toEqual(colored.furniture);
    expect(goes.proposals).toEqual([]);
  });
});

describe('the rooms where two layouts differ', () => {
  const ids = (a: Variant, b: Variant) => differingRooms(a, b, space).map((z) => z.id);

  it('has none between a layout and itself under another name', () => {
    expect(ids(current, design('copy'))).toEqual([]);
  });

  it('has only the room that a proposal for one room changes', () => {
    expect(ids(current, proposal('study-bedroom'))).toEqual(['study']);
  });

  it('has the room whose finishes change', () => {
    expect(ids(current, design('tiled', (g) => void (g.rooms.hall = { wall: { color: '#336699' } })))).toEqual(['hall']);
  });

  it('has more than one where more than one is not the same, as in the empty home', () => {
    expect(ids(current, empty).length).toBeGreaterThan(1);
  });
});
