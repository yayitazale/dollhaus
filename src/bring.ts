/** What to do while something of a list is being dragged out of it */
export interface Bringing {
  /** Over the house, at a point of the screen; or out of it, with null */
  over(at: [number, number] | null): void;
  /** Let go at the last point */
  drop(): void;
  cancel(): void;
}

/** A finger that stays still this long takes the item; if it moves before, it scrolls the list */
const HOLD = 300;
/** What a mouse has to move for it not to be a click */
const LEAST = 6;

/**
 * Lets a button of a list be dragged onto the house. Outside it, its photo follows the cursor.
 * `isHouse` says whether a point of the screen is over the house, and `begin` is called when it starts to be dragged.
 */
export function bringable(b: HTMLElement, isHouse: (x: number, y: number) => boolean, begin: () => Bringing | null) {
  let a: { id: number; x: number; y: number; touch: boolean; wait?: ReturnType<typeof setTimeout>; held?: Bringing; photo?: HTMLElement } | null = null;
  let dragged = false;

  const start = () => {
    if (!a || a.held) return;
    const held = begin();
    if (!held) return end();
    a.held = held;
    dragged = true;
    a.photo = b.querySelector('.photo')!.cloneNode(true) as HTMLElement;
    a.photo.classList.add('brought');
    document.body.append(a.photo);
    addEventListener('keydown', escape, true);
    follow(a.x, a.y);
  };
  const follow = (x: number, y: number) => {
    const inside = isHouse(x, y);
    a!.photo!.hidden = inside;
    a!.photo!.style.translate = `${x}px ${y}px`;
    a!.held!.over(inside ? [x, y] : null);
  };
  const end = () => {
    clearTimeout(a?.wait);
    a?.photo?.remove();
    removeEventListener('keydown', escape, true);
    a = null;
  };
  const cancel = () => {
    const held = a?.held;
    end();
    held?.cancel();
  };
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    cancel();
  };

  b.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (a || e.button > 0) return;
    a = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
    if (a.touch) a.wait = setTimeout(start, HOLD);
  });
  b.addEventListener('pointermove', (e) => {
    if (!a || e.pointerId !== a.id) return;
    if (a.held) return follow(e.clientX, e.clientY);
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < LEAST) return;
    if (a.touch) return end();
    b.setPointerCapture(e.pointerId);
    [a.x, a.y] = [e.clientX, e.clientY];
    start();
  });
  b.addEventListener('pointerup', (e) => {
    if (!a || e.pointerId !== a.id) return;
    const held = a.held;
    end();
    held?.drop();
  });
  b.addEventListener('pointercancel', (e) => void (a && e.pointerId === a.id && cancel()));
  // Once taken, the finger moves the item and not the list
  b.addEventListener('touchmove', (e) => void (a?.held && e.cancelable && e.preventDefault()), { passive: false });
  b.addEventListener('contextmenu', (e) => void (a?.touch && e.preventDefault()));
  b.addEventListener('dragstart', (e) => e.preventDefault());
  // Letting go is not a click
  b.addEventListener('click', (e) => {
    if (!dragged) return;
    dragged = false;
    e.stopImmediatePropagation();
  }, true);
}
