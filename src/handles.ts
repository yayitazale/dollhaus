import { svg } from './drawings';

type Pixel = [number, number];
/** What is drawn around the chosen item, in canvas pixels */
export type Handles =
  | { type: 'ring'; stretches: Pixel[][]; knob: Pixel | null; turn?: number; wrong: boolean }
  | { type: 'elevation'; up: Pixel; low: Pixel; height?: number; wrong: boolean };
export type Handle = 'rotate' | 'raise' | 'lower';

const ARROW = 'M0 6V-6M-5 -1L0 -6L5 -1';
const FULL_TURN = 'M5.700 -2.200A6 6 0 1 0 5.700 2.200M6.200 -6.200V-1.800H1.800';

/** Controls over the house: a ring to turn what stands on something, and two arrows to raise and lower what hangs */
export class Controls {
  private root = svg('svg', { class: 'handles', 'aria-hidden': 'true' });
  private tap = svg('path', { class: 'tap', fill: 'none' });
  private halo = svg('path', { class: 'halo', fill: 'none' });
  private ring = svg('path', { class: 'ring', fill: 'none' });
  private knob = this.button('rotate', FULL_TURN);
  private up = this.button('raise', ARROW);
  private low = this.button('lower', ARROW, 180);
  private digit = svg('text', { class: 'digit', 'text-anchor': 'middle' });

  constructor(canvas: HTMLElement, private onGrab: (e: PointerEvent, handle: Handle) => void) {
    this.tap.addEventListener('pointerdown', (e) => this.onGrab(e as PointerEvent, 'rotate'));
    this.root.append(this.tap, this.halo, this.ring, this.knob, this.up, this.low, this.digit);
    canvas.after(this.root);
    this.paint(null);
  }

  private button(handle: Handle, drawing: string, turn = 0) {
    const g = svg('g', { class: `handle handle-${handle}` });
    g.append(svg('circle', { class: 'tap', r: 24 }), svg('circle', { class: 'bg', r: 14 }), svg('path', { class: 'sign', d: drawing, transform: `rotate(${turn})` }));
    g.addEventListener('pointerdown', (e) => this.onGrab(e as PointerEvent, handle));
    return g;
  }

  paint(a: Handles | null) {
    this.root.toggleAttribute('hidden', !a);
    if (!a) return;
    this.root.classList.toggle('error', a.wrong);
    const set = (e: Element, p: Pixel | null) => {
      e.toggleAttribute('hidden', !p);
      if (p) e.setAttribute('transform', `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`);
    };
    const d = a.type === 'ring' ? a.stretches.map((t) => `M${t.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`).join('') : '';
    for (const e of [this.tap, this.halo, this.ring]) e.setAttribute('d', d);
    set(this.knob, a.type === 'ring' ? a.knob : null);
    set(this.up, a.type === 'elevation' ? a.up : null);
    set(this.low, a.type === 'elevation' ? a.low : null);
    const beside = a.type === 'ring' ? a.knob : a.up;
    const n = a.type === 'ring' ? a.turn : a.height;
    set(this.digit, n === undefined || !beside ? null : [beside[0], beside[1] - 24]);
    this.digit.textContent = n === undefined ? '' : a.type === 'ring' ? `${Math.round(n)}°` : `${Math.round(n * 100)} cm`;
  }

  remove() {
    this.root.remove();
  }
}
