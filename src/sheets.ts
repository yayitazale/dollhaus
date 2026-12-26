/** Up to this width what opens comes up from the bottom, as in `src/style.css` */
export const LOW = matchMedia('(max-width: 760px)');
/** How far down its top has to be dragged for a sheet to close */
const FAR = 110;

/** On a phone, what comes up from the bottom also closes by dragging its top down. `shut` closes it. */
export function dragToClose(sheet: HTMLElement, top: HTMLElement, shut: () => void) {
  top.addEventListener('pointerdown', (e) => {
    const button = (e.target as Element).closest('button');
    if (!LOW.matches || !e.isPrimary || (button && button !== top)) return;
    const from = e.clientY;
    let down = 0;
    const move = (q: PointerEvent) => {
      down = Math.max(0, q.clientY - from);
      sheet.style.translate = `0 ${down}px`;
    };
    const end = (q: PointerEvent) => {
      top.removeEventListener('pointermove', move);
      top.removeEventListener('pointerup', end);
      top.removeEventListener('pointercancel', end);
      sheet.style.translate = '';
      // Where the top is itself a button, letting go of it is not pressing it
      if (down > 6) top.addEventListener('click', (c) => c.stopImmediatePropagation(), { once: true, capture: true });
      setTimeout(() => q.type === 'pointerup' && down > FAR && shut());
    };
    top.setPointerCapture(e.pointerId);
    top.addEventListener('pointermove', move);
    top.addEventListener('pointerup', end);
    top.addEventListener('pointercancel', end);
  });
}
