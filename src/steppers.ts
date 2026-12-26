/**
 * Boxes to write a number, with − and + beside it. They speak like a slider: `input` while the value changes and `change` when it settles,
 * so what is half written is not heard.
 */
const ready = new WeakSet<HTMLElement>();
const shown = (n: number) => String(Math.round(n * 10) / 10);

export function setUpSteppers() {
  for (const box of document.querySelectorAll<HTMLInputElement>('.stepper input[type="number"]')) {
    if (ready.has(box)) continue;
    ready.add(box);
    const say = (type: 'input' | 'change') => box.dispatchEvent(new Event(type, { bubbles: true }));
    const within = (n: number) => Math.min(Math.max(n, box.min === '' ? -Infinity : Number(box.min)), box.max === '' ? Infinity : Number(box.max));
    let before = '';
    box.addEventListener('focus', () => {
      before = box.value;
      box.select();
    });
    box.addEventListener('input', (e) => e.isTrusted && e.stopImmediatePropagation());
    box.addEventListener('change', (e) => {
      if (!e.isTrusted) return;
      const n = box.valueAsNumber;
      box.value = Number.isNaN(n) ? before : shown(within(n));
      if (box.value !== before) say('input');
      before = box.value;
    });
    for (const b of box.parentElement!.querySelectorAll<HTMLButtonElement>('button[data-step]')) {
      const step = () => {
        const size = Number(box.step) || 1;
        const way = Number(b.dataset.step);
        // From 1.8 it goes to 2, and then on in whole steps
        const n = box.valueAsNumber / size;
        const next = within((way > 0 ? Math.floor(n + 1e-6) + 1 : Math.ceil(n - 1e-6) - 1) * size);
        if (Number.isNaN(next) || next === box.valueAsNumber) return;
        box.value = shown(next);
        say('input');
      };
      let wait: ReturnType<typeof setTimeout> | null = null;
      const on = () => {
        // Its row may have gone while it was held
        if (!b.offsetParent) return end();
        step();
        wait = setTimeout(on, 80);
      };
      const end = () => {
        if (wait === null) return;
        clearTimeout(wait);
        wait = null;
        say('change');
      };
      b.addEventListener('pointerdown', (e) => {
        if (e.button || wait !== null) return;
        b.setPointerCapture(e.pointerId);
        step();
        wait = setTimeout(on, 400);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(type, end);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      // From the keyboard, or with a screen reader
      b.addEventListener('click', (e) => {
        if (e.detail) return;
        step();
        say('change');
      });
    }
  }
}
