import { svg } from './drawings';
import { short } from './units';

type Pixel = [number, number];
/** What is drawn around the chosen item, in canvas pixels */
export interface Handles {
  ring?: { stretches: Pixel[][]; knob: Pixel | null; turn?: number };
  /** While its height is changed: where it is written, in metres */
  height?: { at: Pixel; value: number };
  wrong: boolean;
}

const FULL_TURN = 'M5.700 -2.200A6 6 0 1 0 5.700 2.200M6.200 -6.200V-1.800H1.800';

/** Controls over the house: a ring with a knob to turn the chosen item */
export class Controls {
  private root = svg('svg', { class: 'handles', 'aria-hidden': 'true' });
  private halo = svg('path', { class: 'halo', fill: 'none' });
  private ring = svg('path', { class: 'ring', fill: 'none' });
  private knob = svg('g', { class: 'handle handle-rotate' });
  private digit = svg('text', { class: 'digit', 'text-anchor': 'middle' });

  constructor(canvas: HTMLElement, onGrab: (e: PointerEvent) => void) {
    this.knob.append(svg('circle', { class: 'tap', r: 24 }), svg('circle', { class: 'bg', r: 14 }), svg('path', { class: 'sign', d: FULL_TURN }));
    this.knob.addEventListener('pointerdown', (e) => onGrab(e as PointerEvent));
    // Held down on a touch screen, it does not open the menu of the browser
    this.knob.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.append(this.halo, this.ring, this.knob, this.digit);
    canvas.after(this.root);
    this.paint(null);
  }

  paint(a: Handles | null) {
    this.root.toggleAttribute('hidden', !a);
    if (!a) return;
    this.root.classList.toggle('error', a.wrong);
    const set = (e: Element, p?: Pixel | null) => {
      e.toggleAttribute('hidden', !p);
      if (p) e.setAttribute('transform', `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`);
    };
    const d = (a.ring?.stretches ?? []).map((t) => `M${t.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`).join('');
    for (const e of [this.halo, this.ring]) e.setAttribute('d', d);
    set(this.knob, a.ring?.knob);
    const turn = a.ring?.turn;
    const beside = turn !== undefined ? a.ring!.knob : a.height?.at;
    set(this.digit, beside && [beside[0], beside[1] - (turn !== undefined ? 24 : 12)]);
    this.digit.textContent = turn !== undefined ? `${Math.round(turn)}°` : a.height ? short(Math.round(a.height.value * 100) / 100) : '';
  }

  remove() {
    this.root.remove();
  }
}
