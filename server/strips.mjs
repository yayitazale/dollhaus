/**
 * Before the wall units of a kitchen had their own light, homes said it as a fixed one: a `strip` with its points under them. When the plan
 * is read, those points become the light of the unit they are under. `strips` keeps which ones they were, for the designs saved with them.
 */
const NEAR = 0.3;
const LOW = 1.2;
const HIGH = 1.6;

export function unitLights(v) {
  const units = v.fixtures.filter((q) => q.type === 'wall-units');
  const strips = [];
  const lights = (v.lights ?? []).flatMap((l) => {
    if (!l.strip || l.fixture || !Array.isArray(l.points) || !(l.elevation > LOW && l.elevation < HIGH)) return [l];
    const left = l.points.map((p, key) => ({ p, key })).filter(({ p: [x, z], key }) => {
      const away = ({ rect: [x0, z0, x1, z1] }) => Math.max(x0 - x, x - x1, z0 - z, z - z1);
      const q = units.filter((u) => u.room === l.room && away(u) < NEAR).sort((a, b) => away(a) - away(b))[0];
      if (q) strips.push({ light: l.id, key: String(key), fixture: q.id });
      return !q;
    });
    if (left.length === l.points.length) return [l];
    return left.length ? [{ ...l, points: left.map((x) => x.p), keys: left.map((x) => x.key) }] : [];
  });
  if (!strips.length) return v;
  const fixtures = v.fixtures.map((q) => {
    const own = strips.find((s) => s.fixture === q.id);
    const { glow } = (own && v.lights.find((l) => l.id === own.light)) ?? {};
    return own ? { led: true, ...(glow && { glow }), ...q } : q;
  });
  return { ...v, fixtures, lights, strips };
}
