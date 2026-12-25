import { isStairs, stairsOf } from './stairs';
import type { Home, Layout, Point, Style, Zone } from './types';

const NS = 'http://www.w3.org/2000/svg';
export function svg(type: string, attributeList: Record<string, string | number>, ...children: Element[]) {
  const e = document.createElementNS(NS, type);
  for (const [k, v] of Object.entries(attributeList)) e.setAttribute(k, String(v));
  e.append(...children);
  return e;
}

/** A corner of the largest room, drawn with the colours of a style and the furniture of a layout */
export function thumbnail(v: Home, e: Style, d: Layout) {
  const color = (type: RegExp) => String(d.furniture.find((m) => type.test(m.type) && m.color)?.color ?? '#888888');
  const of = (id?: string) => (id && e.materials[id]?.color) || '#dddddd';
  const largest = [...v.rooms].sort((a, b) => b.surface - a.surface)[0];
  const room = e.rooms[largest?.id];
  const wall = of(room?.wall);
  const floor = of(room?.floor);
  const picture = (d.furniture.find((m) => m.type === 'picture' && Array.isArray(m.colors) && m.colors.length > 2)?.colors as string[] | undefined) ?? ['#b3261c', '#d4482b', '#4a1614'];
  const box = (x: number, y: number, width: number, height: number, fill: string, rx = 0) => svg('rect', { x, y, width, height, fill, rx });
  return svg('svg', { viewBox: '0 0 88 52', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
    box(0, 0, 88, 36, wall),
    svg('path', { d: 'M0 0H22V36H0z', fill: '#000', opacity: 0.07 }),
    box(4, 7, 13, 29, '#f6f5f1'), box(5.5, 9, 10, 25, '#a9c6d8'), svg('path', { d: 'M5.5 26q5-4 10-1v9h-10z', fill: '#8ba07c' }),
    box(0, 36, 88, 16, floor),
    svg('ellipse', { cx: 50, cy: 45, rx: 29, ry: 5, fill: '#000', opacity: 0.16 }),
    box(43, 5, 13, 16, picture[0]), box(44.5, 6.5, 10, 8, picture[1]), box(44.5, 16, 10, 3.5, picture[2]),
    box(28, 23, 46, 13, color(/sofa$/), 3), box(25, 28, 52, 13, color(/sofa$/), 3), svg('path', { d: 'M25 33.5H77M51 24v9.5', stroke: '#000', opacity: 0.18, 'stroke-width': 0.8 }),
    box(38, 40, 24, 3, color(/table$/), 1), box(40, 43, 2, 5, color(/table$/)), box(58, 43, 2, 5, color(/table$/)),
    svg('path', { d: 'M80 10v32', stroke: '#22252a', 'stroke-width': 1 }), box(77, 8, 6, 6, '#f3e3c4', 1),
  );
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
  let drawn = v;
  const [xs, zs] = [0, 1].map((k) => zones.flatMap((z) => z.polygon.map((p) => p[k])));
  const [x, z] = [Math.min(...xs) - 0.4, Math.min(...zs) - 0.4];
  const s = svg('svg', { viewBox: `${x} ${z} ${Math.max(...xs) + 0.4 - x} ${Math.max(...zs) + 0.4 - z}`, 'aria-hidden': 'true' },
    ...pieces.values(),
    ...v.walls.map(({ rect: [x0, z0, x1, z1] }) => svg('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0, class: 'wall' })),
    stairs,
    here);
  return {
    s,
    /** The home on show, which may have other stairs */
    show(now: Home) {
      if (now !== drawn) stairs.replaceChildren(...stairDrawings((drawn = now)));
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
