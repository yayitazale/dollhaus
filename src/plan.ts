import { isSteps, levelEdges, stepsOf } from './levels';
import { t } from './i18n';
import { FOOT } from '../server/units.mjs';
import { IMPERIAL, long } from './units';
import { wallPath } from './curves';
import { addDimensions } from './dimensions';
import { stairDrawings, svg } from './drawings';
import { isStairs } from './stairs';
import { withFixed } from './fixture-changes';
import { outlines, axisOf, envelope } from './geometry';
import { flatShape, isPoint } from './fitting';
import { lowRooms, skylightsOf, USEFUL_HEIGHT } from './roofs';
import { openRooms } from './voids';
import type { Layout, Point, Home, Zone } from './types';
import { actionOf, EDGE } from './doors';
import { innerSide, isGlazed, panels } from './windows';

/** Colour of the dimensions, different from walls, furniture and windows */
const DIMENSIONS = '#9a3412';
/** Separates the texts from what is under them */
const HALO = { stroke: '#ffffff', 'stroke-width': 0.05, 'paint-order': 'stroke', 'stroke-linejoin': 'round' };
const text = (t: string, x: number, y: number, attributeList: Record<string, string | number> = {}) => {
  const e = svg('text', { x, y, 'text-anchor': 'middle', 'font-size': 0.2, fill: '#2a1a2e', ...attributeList });
  e.textContent = t;
  return e;
};

/** The home and its rooms with what a design changes of them */
export function asBuilt(home: Home, d: Layout, zones: Zone[]): { home: Home; zones: Zone[] } {
  const v = withFixed(home, d);
  // With other walls, a design has other rooms
  const other = v.rooms !== home.rooms && v.rooms.some((z) => !zones.some((q) => q.id === z.id && q.polygon === z.polygon));
  return { home: v, zones: other ? [...v.rooms, ...v.terraces] : zones };
}

/** Dimensioned plan of the house with the furniture of a layout, in metres. Always light, for printing. `onScreen`: only the drawing, to change the plan on it, of a home that already has what the layout changes. */
export function planWithDimensions(home: Home, d: Layout, zones: Zone[], center: (z: Zone) => Point, onScreen = false): SVGElement {
  const built = onScreen ? { home, zones } : asBuilt(home, d, zones);
  const v = built.home;
  zones = built.zones;
  const points = (p: Point[]) => p.map((q) => q.join()).join(' ');
  // Furniture, faint: here the dimensions rule
  const furniture = d.furniture.filter((m) => !(onScreen && isPoint(m)) && m.type !== 'blind' && m.type !== 'curtain' && (m.y ?? 0) < 1).flatMap((m) =>
    outlines(m).map((c) => ({ c, underneath: flatShape(m) || m.type === 'pergola', drawing: svg('polygon', { points: points(c), fill: flatShape(m) ? '#fbfaf7' : '#ffffff', stroke: '#d3d0c6', 'stroke-width': 0.012, ...(m.type === 'pergola' && { fill: 'none', 'stroke-dasharray': '0.12 0.08' }) }) })));
  furniture.sort((a, b) => Number(b.underneath) - Number(a.underneath));
  const fixtures = v.fixtures.filter((e) => !e.onCeiling && e.type !== 'stripes');
  const openings = v.walls.flatMap((m) => (m.openings ?? []).flatMap((h) => {
    const [x0, z0, x1, z1] = m.rect;
    const alongX = axisOf(m) === 'x';
    const [t0, t1] = alongX ? [z0, z1] : [x0, x1];
    const P = (u: number, t: number) => (alongX ? `${u} ${t}` : `${t} ${u}`);
    const depth = svg('path', { d: `M${P(h.from, t0)}L${P(h.to, t0)}L${P(h.to, t1)}L${P(h.from, t1)}Z`, fill: '#ffffff' });
    if (isGlazed(h) && panels(h).some((p) => p.slides)) {
      // Each leaf on its track
      const s = innerSide(v, m, h);
      const [middle, gap] = [(t0 + t1) / 2, (t1 - t0) * 0.14];
      return [depth, svg('path', { d: [t0, t1].map((t) => `M${P(h.from, t)}L${P(h.to, t)}`).join('') + panels(h).map((p) => { const t = middle + (p.slides ? s : -s) * gap; return `M${P(p.u0, t)}L${P(p.u1, t)}`; }).join(''), stroke: '#5c86a0', 'stroke-width': 0.025, fill: 'none' })];
    }
    if (isGlazed(h)) return [depth, svg('path', { d: [t0, (t0 + t1) / 2, t1].map((t) => `M${P(h.from, t)}L${P(h.to, t)}`).join(''), stroke: '#5c86a0', 'stroke-width': 0.025, fill: 'none' })];
    if (h.type === 'gate') return [depth, svg('path', { d: `M${P(h.from, (t0 + t1) / 2)}L${P(h.to, (t0 + t1) / 2)}`, stroke: '#6d756f', 'stroke-width': 0.03, 'stroke-dasharray': '0.18 0.1', fill: 'none' })];
    const stroke = { stroke: '#6d756f', 'stroke-width': 0.022, fill: 'none' };
    const action = h.type === 'entrance' ? 'swing' : actionOf(h);
    const opens = h.opens ?? 1;
    const t = opens === 1 ? t1 : t0;
    const long = h.to - h.from;
    if (action === 'none') return [depth, svg('path', { d: [t0, t1].map((q) => `M${P(h.from, q)}L${P(h.to, q)}`).join(''), ...stroke, 'stroke-dasharray': '0.08 0.06' })];
    if (action === 'pocket' || action === 'barn') {
      // The leaf hidden in the wall, or along its face, and, dashed, its travel
      const pocket = action === 'pocket';
      const [at, l] = [pocket ? (t0 + t1) / 2 : t + opens * 0.04, long - (pocket ? EDGE : 0)];
      const edge = pocket ? EDGE : 0;
      const [a, b, end] = h.hinge === 'to' ? [h.to + l, h.to - edge, h.from] : [h.from - l, h.from + edge, h.to];
      return [depth, svg('path', { d: `M${P(a, at)}L${P(b, at)}`, stroke: pocket ? '#ffffff' : '#6d756f', 'stroke-width': 0.035, fill: 'none' }), svg('path', { d: `M${P(b, at)}L${P(end, at)}`, ...stroke, 'stroke-dasharray': '0.08 0.06' })];
    }
    if (action === 'folding') {
      // Half open, to show how it folds
      const [u, s] = h.hinge === 'to' ? [h.to, -1] : [h.from, 1];
      return [depth, svg('path', { d: `M${P(u, t)}L${P(u + s * long * 0.15, t + opens * long * 0.47)}L${P(u + s * long * 0.3, t)}`, ...stroke }), svg('path', { d: `M${P(u + s * long * 0.3, t)}L${P(u + s * long, t)}`, ...stroke, 'stroke-dasharray': '0.08 0.06' })];
    }
    // Each open leaf with the arc it sweeps
    const leaves = action === 'double' ? (['from', 'to'] as const) : [h.hinge ?? ('from' as const)];
    const l = long / leaves.length;
    return [depth, ...leaves.map((end) => {
      const other = end === 'to' ? h.to - l : h.from + l;
      const turn = Number((end === 'to') !== (opens === 1) !== alongX);
      return svg('path', { d: `M${P(h[end], t)}L${P(h[end], t + opens * l)}A${l} ${l} 0 0 ${turn} ${P(other, t)}`, ...stroke });
    })];
  }));
  const busy = [...furniture.map(({ c }) => envelope(c)), ...fixtures.map((e) => e.rect)];
  const { strokePaths, labels, box } = addDimensions(v, zones, center, busy, !onScreen);
  const lines = strokePaths.map(({ a: [xa, za], b: [xb, zb], kind }) => svg('path', { d: `M${xa} ${za}L${xb} ${zb}`, stroke: kind === 'dimension' ? DIMENSIONS : '#c9b3a6', 'stroke-width': kind === 'dimension' ? 0.014 : 0.008, fill: 'none' }));
  // The mark at each end, diagonal
  const limits = new Set(strokePaths.flatMap((t) => (t.kind === 'dimension' ? [t.a, t.b] : [t.b])).map((p) => p.join(' ')));
  const marks = svg('path', { d: [...limits].map((p) => `M${p}m-0.05 0.05l0.1 -0.1`).join(''), stroke: DIMENSIONS, 'stroke-width': 0.028, fill: 'none' });
  const texts = labels.map((r) => text(r.text, r.x, r.y, {
    'font-size': r.dims, 'dominant-baseline': 'central', ...HALO,
    fill: r.kind === 'name' || r.kind === 'datum' ? '#2a1a2e' : DIMENSIONS,
    ...(r.kind === 'name' && { 'font-weight': 600 }),
    ...(onScreen && { 'data-kind': r.kind, ...(r.of && { 'data-of': JSON.stringify(r.of) }) }),
    ...(r.vertical && { transform: `rotate(-90 ${r.x} ${r.y})` }),
  }));
  // At the bottom, outside the drawing: the note, the north and the scale
  const [L, T, R, B] = [box[0], box[1], box[2], box[3] + (box[2] - box[0] < 13 ? 2 : 1.5) + (v.pitchedRoofs?.length ? 0.25 : 0)];
  const foot = box[3] + 0.75;
  // On a narrow plan, the note goes lower so as not to touch the scale
  const footNote = B - (v.pitchedRoofs?.length ? 0.9 : 0.65);
  // The scale, in two halves: 2 m, or 6 ft
  const half = IMPERIAL ? 3 * FOOT : 1;
  const toNorth = (-v.site.planUpAzimuth * Math.PI) / 180;
  const [nx, ny] = [R - 0.9, foot - 0.05];
  const north = svg('g', { transform: `translate(${nx} ${ny}) rotate(${-v.site.planUpAzimuth}) scale(0.7)` }, svg('path', { d: 'M0 -0.55L0.2 0.3L0 0.16L-0.2 0.3Z', fill: '#174d3c' }));
  const note = (t: string, y: number) => text(t, L + 0.4, y, { 'text-anchor': 'start', 'font-size': 0.15, fill: '#6c6070' });
  const stairs = stairDrawings(v);
  for (const g of stairs) {
    for (const [k, x] of Object.entries({ stroke: '#a9a499', 'stroke-width': 0.012, 'stroke-linejoin': 'round' })) g.setAttribute(k, String(x));
    g.querySelector('.outline')!.setAttribute('fill', '#f7f6f2');
    g.querySelector('.way')!.setAttribute('stroke', '#6d756f');
  }
  const plan = [
    ...zones.map((z) => svg('polygon', { points: points(z.polygon), fill: v.terraces.includes(z) ? '#f3f5f2' : '#ffffff', stroke: v.terraces.includes(z) ? '#a9b2ab' : 'none', 'stroke-width': 0.03 })),
    ...lowRooms(v, USEFUL_HEIGHT).map((p) => svg('polygon', { points: points(p), fill: '#ecebe6' })),
    // Where there is no floor, crossed out as in an architect's plan
    ...openRooms(v).flatMap((z) => {
      const [x0, z0, x1, z1] = envelope(z.polygon);
      return [svg('path', { d: `M${x0} ${z0}L${x1} ${z1}M${x1} ${z0}L${x0} ${z1}`, stroke: '#a9a499', 'stroke-width': 0.014, 'stroke-dasharray': '0.16 0.1', fill: 'none' }), text(t('Open to below'), (x0 + x1) / 2, (z0 + z1) / 2 - 0.15, { 'font-size': 0.17, fill: '#6c6070', ...HALO })];
    }),
    ...furniture.map((m) => m.drawing),
    ...fixtures.filter((e) => !isStairs(e) && !isSteps(e)).map(({ rect: [x0, z0, x1, z1] }) => svg('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0, fill: '#f7f6f2', stroke: '#d3d0c6', 'stroke-width': 0.012 })),
    ...stairs,
    // Split levels: where the floor ends in the air and the treads of the steps
    ...levelEdges(v).map(({ a, b }) => svg('path', { d: `M${a.join(' ')}L${b.join(' ')}`, stroke: '#6d756f', 'stroke-width': 0.022, fill: 'none' })),
    ...v.fixtures.filter(isSteps).flatMap((q) => {
      const { rect: [x0, z0, x1, z1], front, risers } = stepsOf(v, q);
      const alongX = front === 'E' || front === 'W';
      const lines = Array.from({ length: Math.max(0, risers - 2) }, (_, i) => (i + 1) / (risers - 1));
      return svg('path', { d: `M${x0} ${z0}H${x1}V${z1}H${x0}Z` + lines.map((k) => (alongX ? `M${x0 + (x1 - x0) * k} ${z0}V${z1}` : `M${x0} ${z0 + (z1 - z0) * k}H${x1}`)).join(''), stroke: '#6d756f', 'stroke-width': 0.012, fill: '#f7f6f2' });
    }),
    ...v.walls.map((m) => svg('path', { d: wallPath(m), fill: '#3d323f' })),
    ...openings,
    ...skylightsOf(v).map(({ rect: [x0, z0, x1, z1] }) => svg('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0, fill: '#dbe7ee', 'fill-opacity': 0.5, stroke: '#5c86a0', 'stroke-width': 0.025, 'stroke-dasharray': '0.1 0.06' })),
    ...lines, marks, ...texts,
  ];
  if (onScreen) return svg('g', {}, ...plan);
  return svg('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: `${L} ${T} ${R - L} ${B - T}`, 'font-family': 'Jost, system-ui, sans-serif', role: 'img', 'aria-label': t('Dimensioned plan') },
    svg('rect', { x: L, y: T, width: R - L, height: B - T, fill: '#ffffff' }),
    ...plan,
    note(IMPERIAL ? t('Dimensions in feet and inches, wall face to wall face. h: opening height · sill: sill height · doors: width × height.') : t('Dimensions in metres, wall face to wall face. h: opening height · sill: sill height · doors: width × height.'), footNote),
    note(t('Some sizes are estimates: check them with a tape measure before ordering anything made to measure.'), footNote + 0.25),
    ...(v.pitchedRoofs?.length ? [note(t('Grey: less than {0} high, under the roof. Dashed: roof windows.', long(USEFUL_HEIGHT)), footNote + 0.5)] : []),
    north, text('N', nx + Math.sin(toNorth) * 0.55, ny + 0.07 - Math.cos(toNorth) * 0.55, { 'font-weight': 600 }),
    svg('path', { d: `M${R - 4} ${foot}h${2 * half}M${R - 4} ${foot - 0.08}v0.16m${half} -0.16v0.16m${half} -0.16v0.16`, stroke: '#2a1a2e', 'stroke-width': 0.025 }),
    text(IMPERIAL ? '6 ft' : '2 m', R - 4 + half, foot + 0.3, { 'font-size': 0.17 }),
  );
}

/** The plan as an image, with `side` pixels on its long side */
export async function toPng(s: SVGElement, side = 3600): Promise<Blob | null> {
  const [, , w, h] = s.getAttribute('viewBox')!.split(' ').map(Number);
  const [width, height] = [w, h].map((n) => Math.round((side * n) / Math.max(w, h)));
  const copyOf = s.cloneNode(true) as SVGElement;
  copyOf.setAttribute('width', String(width));
  copyOf.setAttribute('height', String(height));
  const i = new Image();
  i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copyOf))}`;
  await i.decode();
  const c = document.createElement('canvas');
  [c.width, c.height] = [width, height];
  c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
  return new Promise((ready) => c.toBlob(ready, 'image/png'));
}
