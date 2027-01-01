import { outlines } from './geometry';
import { isPoint } from './fitting';
import { isPart, isWork } from './parts';
import { planWithDimensions } from './plan';
import { svg } from './drawings';
import { metres, readable, type Detail, type Label, type Measured } from './dimensions';
import type { Furniture, Home, Point, Zone } from './types';
import type { Viewer } from './viewer';
import { shapeOf } from './wall-tools';

const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': 0.025, 'stroke-linecap': 'round' };
/** Sockets, switches and lights as an electrician draws them, with their back at the wall */
function symbolOf(m: Furniture): SVGElement {
  const g = svg('g', { transform: `translate(${m.center.join(' ')}) rotate(${-m.turn})`, class: 'point' });
  const back = -m.size[1] / 2;
  if (m.type === 'socket') g.append(svg('path', { d: `M-0.09 ${back + 0.13}A0.09 0.09 0 0 1 0.09 ${back + 0.13}M-0.09 ${back + 0.04}h0.18M0 ${back}v0.04`, ...line }));
  else if (m.type === 'switch') g.append(svg('circle', { cx: 0, cy: back + 0.07, r: 0.045, fill: 'currentColor' }), svg('path', { d: `M0 ${back + 0.07}L0.11 ${back + 0.2}l0.05 -0.04`, ...line }));
  else if (m.size[0] > 0.5) g.append(svg('rect', { x: -m.size[0] / 2, y: -Math.max(0.03, m.size[1] / 2), width: m.size[0], height: Math.max(0.06, m.size[1]), ...line, 'stroke-dasharray': '0.08 0.05' }));
  else g.append(svg('circle', { r: 0.1, ...line, fill: '#ffffff' }), svg('path', { d: 'M-0.07 -0.07L0.07 0.07M-0.07 0.07L0.07 -0.07', ...line }));
  return g;
}

/** Pixels under which a text cannot be read */
const READABLE = 10.5;
/** Texts are never smaller than can be read. From afar those that would cover others are left out, and they come back on getting closer. */
function fitTexts(drawing: SVGElement, perMetre: number) {
  const texts = [...drawing.querySelectorAll<SVGTextElement>('text[data-kind]')];
  const labels = texts.map((e): Label => ({
    text: e.textContent!,
    kind: e.dataset.kind as Label['kind'],
    x: Number(e.getAttribute('x')),
    y: Number(e.getAttribute('y')),
    dims: Number((e.dataset.size ??= e.getAttribute('font-size')!)),
    vertical: e.hasAttribute('transform'),
  }));
  readable(labels, READABLE / perMetre).forEach((label, i) => {
    texts[i].setAttribute('visibility', label ? 'visible' : 'hidden');
    if (label) texts[i].setAttribute('font-size', String(label.dims));
  });
}

/** The plan drawn with lines and dimensions, over the plan view and to its scale. Everything is still grabbed on the view that is under it. */
export function setUpWorkPlan(viewer: Viewer, zones: Zone[], center: (z: Zone) => Point, detail: () => Detail) {
  const drawing = svg('g', {});
  const marks = svg('g', { class: 'marks' });
  const paper = svg('g', {}, drawing, marks);
  const sheet = svg('svg', { id: 'sheet', 'aria-hidden': 'true' }, paper);
  document.querySelector('.handles')!.before(sheet);
  let scale = 0;
  let of: { home: Home; layout: unknown; names: string; detail: Detail } | null = null;

  /** What is chosen where it is now, with how wide it is */
  function chosen(): Element[] {
    const m = viewer.shownNow(viewer.chosenId ?? '');
    if (!m) return [];
    const wrong = viewer.isWrong;
    const bent = viewer.home.walls.find((q) => q.id === m.id && q.arc);
    if (bent) return [svg('polygon', { points: shapeOf(bent).map((p) => p.join()).join(' '), class: 'mark' })];
    const all = outlines(m).map((c) => svg('polygon', { points: c.map((p) => p.join()).join(' '), class: wrong ? 'mark wrong' : 'mark' }));
    if (!isPart(m) || m.part !== 'opening') return all;
    // Out from the wall, so as not to cover the dimension it already has
    const alongX = m.turn === 0;
    const label = svg('text', { x: m.center[0], y: m.center[1], 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': Math.max(0.17, READABLE / scale), class: 'size', ...(!alongX && { transform: `rotate(-90 ${m.center.join(' ')})` }) });
    label.textContent = metres(m.size[0]);
    return [...all, label];
  }

  return {
    /** The dimension written at a point of the screen, if it can be read, and where its text is */
    measureAt(x: number, y: number): { of: Measured; box: DOMRect } | null {
      const near = [...drawing.querySelectorAll<SVGTextElement>('text[data-of]')].filter((e) => e.getAttribute('visibility') !== 'hidden').map((e) => {
        const box = e.getBoundingClientRect();
        return { e, box, far: Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom)) };
      }).sort((a, b) => a.far - b.far)[0];
      return near && near.far <= 5 ? { of: JSON.parse(near.e.dataset.of!), box: near.box } : null;
    },
    paint() {
      const yes = viewer.sketched;
      document.body.classList.toggle('sketched', yes);
      if (!yes) return;
      const names = zones.map((z) => z.name).join('|');
      const level = detail();
      if (of?.home !== viewer.home || of.layout !== viewer.layout || of.names !== names || of.detail !== level) {
        of = { home: viewer.home, layout: viewer.layout, names, detail: level };
        const all = [...viewer.planParts().filter((m) => isWork(m) && m.part === 'light'), ...viewer.layout.furniture.filter(isPoint)];
        drawing.replaceChildren(planWithDimensions(viewer.home, viewer.layout, zones, center, true, level), ...all.map(symbolOf));
        scale = 0;
      }
      // The floor as it is seen on the screen, by where one metre each way falls
      const [o, x, z] = [viewer.onGround([0, 0]), viewer.onGround([1, 0]), viewer.onGround([0, 1])];
      if (!o || !x || !z) return;
      const perMetre = Math.hypot(x[0] - o[0], x[1] - o[1]);
      if (Math.abs(perMetre / (scale || 1) - 1) > 0.02) fitTexts(drawing, (scale = perMetre));
      paper.setAttribute('transform', `matrix(${[x[0] - o[0], x[1] - o[1], z[0] - o[0], z[1] - o[1], o[0], o[1]].map((n) => n.toFixed(4)).join(' ')})`);
      marks.replaceChildren(...chosen());
    },
    remove() {
      sheet.remove();
      document.body.classList.remove('sketched');
    },
  };
}
