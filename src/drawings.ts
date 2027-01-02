import { wallPath } from './curves';
import { isStairs, stairsOf } from './stairs';
import type { Home, Point, Zone } from './types';

const NS = 'http://www.w3.org/2000/svg';
export function svg(type: string, attributeList: Record<string, string | number>, ...children: Element[]) {
  const e = document.createElementNS(NS, type);
  for (const [k, v] of Object.entries(attributeList)) e.setAttribute(k, String(v));
  e.append(...children);
  return e;
}

/** The stairs of a plan: their steps and an arrow, up from the floor they start on and down from the one they reach */
export function stairDrawings(v: Home) {
  const line = (p: Point[]) => `M${p.map((q) => q.join(' ')).join('L')}`;
  return v.fixtures.filter(isStairs).map((q) => {
    const { outline, treads, path } = stairsOf(q);
    const way = path.map((p) => p.at);
    if (q.type === 'stairwell') way.reverse();
    const [[x0, z0], [x, z]] = [way[way.length - 2], way[way.length - 1]];
    const l = Math.hypot(x - x0, z - z0);
    const [dx, dz] = [((x - x0) / l) * 0.18, ((z - z0) / l) * 0.18];
    const wing = (s: number): Point => [x - dx - s * dz * 0.6, z - dz + s * dx * 0.6];
    return svg('g', { class: 'stairs', fill: 'none' },
      svg('path', { d: `${line(outline)}Z`, class: 'outline' }),
      svg('path', { d: treads.map((t) => `${line(t.outline)}Z`).join('') }),
      svg('path', { d: line(way) + line([wing(1), [x, z], wing(-1)]), class: 'way' }));
  });
}

/** Small plan with the position and direction of the walker */
export function miniPlan(v: Home, zones: Zone[]) {
  const pts = (p: Point[]) => p.map((q) => q.join()).join(' ');
  const pieces = new Map(zones.map((z) => [z.id, svg('polygon', { points: pts(z.polygon), class: v.terraces.includes(z) ? 'open-air' : 'piece' })]));
  const here = svg('g', { class: 'here' }, svg('path', { d: 'M0 0L-1.5 -2.7A3.1 3.1 0 0 1 1.5 -2.7Z' }), svg('circle', { r: 0.36 }));
  const stairs = svg('g', {}, ...stairDrawings(v));
  const wallsOf = (now: Home) => now.walls.map((m) => svg('path', { d: wallPath(m), class: 'wall' }));
  const walls = svg('g', {}, ...wallsOf(v));
  let drawn = v;
  // A home with nothing drawn yet has no rooms to frame
  const points = zones.length ? zones.flatMap((z) => z.polygon) : ([[v.map[0], v.map[1]], [v.map[2], v.map[3]]] as Point[]);
  const [xs, zs] = [0, 1].map((k) => points.map((p) => p[k]));
  const [x, z] = [Math.min(...xs) - 0.4, Math.min(...zs) - 0.4];
  const s = svg('svg', { viewBox: `${x} ${z} ${Math.max(...xs) + 0.4 - x} ${Math.max(...zs) + 0.4 - z}`, 'aria-hidden': 'true' },
    ...pieces.values(),
    walls,
    stairs,
    here);
  return {
    s,
    /** The home on show, which may have other stairs and walls */
    show(now: Home) {
      if (now === drawn) return;
      drawn = now;
      stairs.replaceChildren(...stairDrawings(now));
      walls.replaceChildren(...wallsOf(now));
    },
    /** Marks the room that is being pointed at in the list */
    point(zone: string | null) {
      for (const [id, e] of pieces) e.classList.toggle('pointed', id === zone);
    },
    /** turn in radians; null when looking from outside */
    locate(p: { x: number; z: number; turn: number } | null, zone: string | null) {
      here.setAttribute('visibility', p ? 'visible' : 'hidden');
      if (p) here.setAttribute('transform', `translate(${p.x} ${p.z}) rotate(${(-p.turn * 180) / Math.PI})`);
      for (const [id, e] of pieces) e.classList.toggle('current', id === zone);
    },
  };
}
