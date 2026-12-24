import { isStairs } from './stairs';
import type { Layout, Fixture, Home } from './types';

/** The home with the building work a layout proposes: kitchen, bathrooms and wardrobes. Walls and stairs do not change. */
export function withFixed(v: Home, d: Layout | null): Home {
  if (!d?.fixtures) return v;
  const { changes = {}, added = [], none } = d.fixtures;
  const fixtures = [...(none ? v.fixtures.filter(isStairs) : v.fixtures).map((q) => ({ ...q, ...changes[q.id] }) as Fixture), ...added].filter((q) => !q.removed);
  // The light of a mirror or a wall unit goes with it, and strips are under something
  return { ...v, fixtures, lights: v.lights.filter((l) => !(none && l.strip) && (!l.fixture || fixtures.some((q) => q.id === l.fixture))) };
}
