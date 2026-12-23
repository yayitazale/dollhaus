import type { Layout, Fixture, Home } from './types';

/** The home with the building work a layout proposes: kitchen, bathrooms and wardrobes. Walls do not change. */
export function withFixed(v: Home, d: Layout | null): Home {
  if (!d?.fixtures) return v;
  const { changes = {}, added = [] } = d.fixtures;
  const fixtures = [...v.fixtures.map((q) => ({ ...q, ...changes[q.id] }) as Fixture), ...added].filter((q) => !q.removed);
  return { ...v, fixtures };
}
