import { svg } from './drawings';

type Pixel = [number, number];
/** What an arrow does with the chosen item: to one side of the screen, away or nearer, up or down */
export type Way = 'right' | 'left' | 'away' | 'near' | 'raise' | 'lower';
export type Handle = 'rotate' | Way;
/** What is drawn around the chosen item, in canvas pixels */
export interface Handles {
  ring?: { stretches: Pixel[][]; knob: Pixel | null; turn?: number };
  /** Where each arrow is, and which way it points: degrees from upwards, to the right */
  arrows: { way: Way; at: Pixel; points: number }[];
  /** While its height is changed */
  height?: number;
  wrong: boolean;
}

const WAYS: Way[] = ['right', 'left', 'away', 'near', 'raise', 'lower'];
const ARROW = 'M0 6V-6M-5 -1L0 -6L5 -1';
const FULL_TURN = 'M5.700 -2.200A6 6 0 1 0 5.700 2.200M6.200 -6.200V-1.800H1.800';

/** Controls over the house: a ring with a knob to turn what stands on something, and arrows to move what is chosen little by little */
export class Controls {
  private root = svg('svg', { class: 'handles', 'aria-hidden': 'true' });
  private halo = svg('path', { class: 'halo', fill: 'none' });
  private ring = svg('path', { class: 'ring', fill: 'none' });
  private knob = this.button('rotate', FULL_TURN, 14, 24);
  private arrows = new Map(WAYS.map((way) => [way, this.button(way, ARROW, 12, 20)]));
  private digit = svg('text', { class: 'digit', 'text-anchor': 'middle' });

  constructor(canvas: HTMLElement, private onGrab: (e: PointerEvent, handle: Handle) => void) {
    this.root.append(this.halo, this.ring, ...this.arrows.values(), this.knob, this.digit);
    canvas.after(this.root);
    this.paint(null);
  }

  private button(handle: Handle, drawing: string, radius: number, reach: number) {
    const g = svg('g', { class: `handle handle-${handle}` });
    g.append(svg('circle', { class: 'tap', r: reach }), svg('circle', { class: 'bg', r: radius }), svg('path', { class: 'sign', d: drawing }));
    g.addEventListener('pointerdown', (e) => this.onGrab(e as PointerEvent, handle));
    // Held down on a touch screen, it does not open the menu of the browser
    g.addEventListener('contextmenu', (e) => e.preventDefault());
    return g;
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
    for (const [way, g] of this.arrows) {
      const arrow = a.arrows.find((q) => q.way === way);
      set(g, arrow?.at);
      if (arrow) g.lastElementChild!.setAttribute('transform', `rotate(${arrow.points.toFixed(1)})`);
    }
    const turn = a.ring?.turn;
    const beside = turn !== undefined ? a.ring!.knob : a.height !== undefined ? a.arrows.find((q) => q.way === 'raise')?.at : null;
    set(this.digit, beside && [beside[0], beside[1] - 24]);
    this.digit.textContent = turn !== undefined ? `${Math.round(turn)}°` : a.height !== undefined ? `${Math.round(a.height * 100)} cm` : '';
  }

  remove() {
    this.root.remove();
  }
}
