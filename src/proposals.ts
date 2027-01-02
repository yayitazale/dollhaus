import { t } from './i18n';
import { fixtureName, wardrobeLeaves, heights, problems, stepsOnLeaf, flatShape } from './fitting';
import { fixedHeights } from './fixture-heights';
import { withFixed } from './fixture-changes';
import { planRects, doOverlap } from './geometry';
import type { FixtureChanges, Layout, DerivedLayout, Fixture, Furniture, Home } from './types';

/** Full layout with one or several proposals at once */
export function unfold(dist: Layout, ...from: DerivedLayout[]): Layout {
  if (!from.length) return dist;
  // What two proposals both add is put once
  const added = new Map(from.flatMap((p) => p.added ?? []).map((m) => [m.id, m]));
  const furniture = [...dist.furniture.map((m) => Object.assign({}, m, ...from.map((p) => p.furniture?.[m.id])) as Furniture), ...added.values()].filter((m) => !m.removed);
  const works = from.flatMap((p) => p.fixtures ?? []);
  const fixtures: FixtureChanges = {
    changes: Object.assign({}, ...works.map((f) => f.changes)),
    added: [...new Map(works.flatMap((f) => f.added ?? []).map((q) => [q.id, q])).values()],
    ...(works.some((f) => f.openings) && { openings: Object.assign({}, ...works.map((f) => f.openings)) }),
    ...(works.some((f) => f.lights) && { lights: Object.assign({}, ...works.map((f) => f.lights)) }),
    ...(works.some((f) => f.leds) && { leds: Object.assign({}, ...works.map((f) => f.leds)) }),
    ...(works.some((f) => f.railings) && { railings: Object.assign({}, ...works.map((f) => f.railings)) }),
  };
  return { id: from.map((p) => p.id).join('+'), name: from.map((p) => p.name).join(' + '), furniture, ...(works.length && { fixtures }), ...(dist.converted && { converted: dist.converted, catalog: dist.catalog }) };
}

/** Rooms a proposal changes, in the order of the home */
export function zonesOf(p: DerivedLayout, dist: Layout, v: Home): string[] {
  const are = new Set<string | undefined>([...(p.added ?? []), ...(p.fixtures?.added ?? []), ...Object.values(p.furniture ?? {}), ...Object.values(p.fixtures?.changes ?? {})].map((x) => x.room));
  for (const m of dist.furniture) if (p.furniture?.[m.id]) are.add(m.room);
  for (const q of v.fixtures) if (p.fixtures?.changes?.[q.id]) are.add(q.room);
  return [...v.rooms, ...v.terraces].map((z) => z.id).filter((id) => are.has(id));
}

/** Everything a proposal changes, by id */
const changesOf = (p: DerivedLayout): Map<string, unknown> =>
  new Map([...Object.entries({ ...p.furniture, ...p.fixtures?.changes }), ...[...(p.added ?? []), ...(p.fixtures?.added ?? [])].map((x) => [x.id, x] as const)]);

/** What collides in an assembled layout, with its building work */
function layoutProblems(home: Home, d: Layout): string[] {
  const v = withFixed(home, d);
  const furniture = new Map(d.furniture.map((m) => [m.id, m.name.toLowerCase()]));
  const name = (id: string) => furniture.get(id) ?? fixtureName(v.fixtures, id);
  const r = d.furniture.flatMap((m) => problems(m, d.furniture, v, name).map((p) => `${name(m.id)} ${p}`));
  const doTouch = (a: Fixture, b: Fixture) => doOverlap(a.rect, b.rect) && Math.min(fixedHeights(a)[1], fixedHeights(b)[1]) - Math.max(fixedHeights(a)[0], fixedHeights(b)[0]) > 0.005;
  v.fixtures.forEach((q, i) => {
    for (const o of v.fixtures.slice(i + 1)) if (doTouch(q, o)) r.push(t('{0} bumps into {1}', name(q.id), name(o.id)));
    for (const h of wardrobeLeaves(q)) {
      const limits = [...v.fixtures.filter((o) => o !== q && stepsOnLeaf(h, o.rect)), ...d.furniture.filter((m) => !flatShape(m) && heights(m)[0] < 2.3 && planRects(m).some((p) => stepsOnLeaf(h, p)))];
      for (const o of limits) r.push(t('{0} does not open because of {1}', name(q.id), name(o.id)));
    }
  });
  return r;
}

/** Why two proposals cannot go together, or null if they can be combined */
export function incompatible(v: Home, dist: Layout, a: DerivedLayout, b: DerivedLayout): string | null {
  const [ca, cb] = [changesOf(a), changesOf(b)];
  const names = new Map([...dist.furniture, ...(a.added ?? []), ...(b.added ?? [])].map((m) => [m.id, m.name.toLowerCase()]));
  // If both leave something the same, there is no conflict
  const sameItems = [...ca].filter(([id, x]) => cb.has(id) && JSON.stringify(cb.get(id)) !== JSON.stringify(x)).map(([id]) => names.get(id) ?? fixtureName([...v.fixtures, ...(a.fixtures?.added ?? []), ...(b.fixtures?.added ?? [])], id));
  if (sameItems.length) return t('both change the same thing ({0})', [...new Set(sameItems)].slice(0, 3).join(', '));
  const atOnce = new Set([a, b].flatMap((p) => layoutProblems(v, unfold(dist, p))));
  return layoutProblems(v, unfold(dist, a, b)).find((p) => !atOnce.has(p)) ?? null;
}

/** The proposals with those ids that can go together: if two collide, the first stays. It understands the ids of proposals that were split. */
export function combinable(ids: unknown[], v: Home, dist: Layout, proposals: DerivedLayout[]): string[] {
  const r: DerivedLayout[] = [];
  for (const id of ids)
    for (const p of proposals.filter((x) => x.id === id || (x.formerly && x.formerly === id)))
      if (!r.includes(p) && !r.some((q) => incompatible(v, dist, q, p))) r.push(p);
  return r.map((p) => p.id);
}
