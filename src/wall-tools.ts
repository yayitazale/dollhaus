import { arcPoint, arcSteps, middleOf } from './curves';
import { curved, depthAt, drawnWith, firstDepth, type Guide, type Hold, lengthened, NEW_WALL, roomBeside, straight, type Stretch, tipAt, type Tip, wallNear } from './draw';
import { svg } from './drawings';
import { metres } from './dimensions';
import { t } from './i18n';
import type { Home, Point, Wall, Zone } from './types';
import type { Viewer } from './viewer';
import { fixedWall, newIn } from './walls';

/** What the plan does when it is tapped: chooses what is there, or draws something new */
export type Tool = 'pick' | 'straight' | 'curve' | 'door' | 'window';
/** How near something has to be to hold what is drawn, in pixels */
const MAGNET = 9;
const FINGER = 18;

interface Doing {
  /** The home as its files have it */
  original: Home;
  /** Puts those walls in the plan. False if it cannot be, which has already been said. */
  give: (walls: Wall[]) => Promise<boolean>;
  /** Why the walls cannot be those, or nothing */
  faultsOf: (walls: Wall[]) => string[];
  /** Opens a door or a window in a wall, as near as it can be to a point */
  open: (type: 'door' | 'window', wall: string, at: Point) => void;
  /** The room that is being looked at in the panel */
  room: () => Zone | undefined;
  onTool: (tool: Tool) => void;
}

/** The outline of a wall, to draw it */
export function shapeOf(m: Wall): Point[] {
  if (!m.arc) return [[m.rect[0], m.rect[1]], [m.rect[2], m.rect[1]], [m.rect[2], m.rect[3]], [m.rect[0], m.rect[3]]];
  const steps = arcSteps(m.arc);
  return [...steps.map((g) => arcPoint(m.arc!, m.arc!.outer, g)), ...steps.reverse().map((g) => arcPoint(m.arc!, m.arc!.inner, g))];
}
/** Where the middle of a wall is */
export const heartOfWall = (m: Wall): Point => (m.arc ? arcPoint(m.arc, middleOf(m.arc), (m.arc.from + m.arc.to) / 2) : [(m.rect[0] + m.rect[2]) / 2, (m.rect[1] + m.rect[3]) / 2]);

/** Draws and changes walls on the plan: the tools, what is being drawn, the grips of the chosen wall and the buttons beside it */
export function setUpWallTools(viewer: Viewer, { original, give, faultsOf, open, room, onTool }: Doing) {
  const $ = (id: string) => document.getElementById(id)!;
  const box = $('draw-length');
  const input = $('draw-cm') as HTMLInputElement;
  const hint = $('draw-hint');
  const bar = $('wall-bar');
  const narrow = matchMedia('(max-width: 760px)');
  const last = new AbortController();
  const { signal } = last;

  const under = svg('g', {});
  const over = svg('g', {});
  const root = svg('svg', { class: 'handles drafting', 'aria-hidden': 'true' }, under, over);
  document.querySelector('.handles')!.after(root);

  let tool: Tool = 'pick';
  let busy = false;
  /** Where what is being drawn starts, and where the pointer is */
  let start: Tip | null = null;
  let at: Point | null = null;
  let loose = false;
  let touching = false;
  /** Whether a wall is being drawn by pulling it with a finger */
  let pulling = false;
  /** A grip of the chosen wall that is being dragged, with the wall as it would be */
  let held: { wall: Wall; guides: Guide[]; wrong: boolean } | null = null;

  const inPlan = () => viewer.building && viewer.redesigning && viewer.viewMode === 'plan';
  const drawing = () => tool === 'straight' || tool === 'curve';
  const perMetre = () => {
    const [o, x] = [viewer.onPlan([0, 0]), viewer.onPlan([1, 0])];
    return o && x ? Math.hypot(x[0] - o[0], x[1] - o[1]) : 50;
  };
  const hold = (thickness = NEW_WALL): Hold => ({ thickness, slack: Math.min(0.5, (touching ? FINGER : MAGNET) / perMetre()), loose });
  const written = () => (input.value && box.classList.contains('typed') ? Number(input.value) / 100 : undefined);
  const wallChosen = (): Wall | undefined => viewer.home.walls.find((m) => m.id === viewer.chosenId);
  const fresh = (): Wall => ({ id: newIn('wall', [...original.walls, ...viewer.home.walls].map((m) => m.id)), type: 'partition', rect: [0, 0, 0, 0] });

  function forget() {
    box.classList.remove('typed');
    input.value = '';
    if (document.activeElement === input) input.blur();
  }
  function pick(next: Tool) {
    if (next !== tool) {
      tool = next;
      start = null;
      forget();
      onTool(tool);
    }
    document.body.classList.toggle('drafting', tool !== 'pick');
    viewer.repaint();
  }

  // --- What is being drawn ---
  const line = (): Stretch | null => (tool === 'straight' && start && at ? straight(viewer.home, start.p, at, hold(), written()) : null);
  /** The curve between two points, as deep as it can be of what is usual */
  function bend(from: Tip, to: Tip): Wall | null {
    const d = firstDepth(from.p, to.p);
    const own = fresh();
    for (const depth of [d, -d, d / 2, -d / 2, d / 4, -d / 4]) {
      const m = curved(viewer.home, own, [from, to], depth, NEW_WALL);
      if (m?.arc && !faultsOf([...viewer.home.walls, m]).length) return m;
    }
    return curved(viewer.home, own, [from, to], d, NEW_WALL);
  }
  async function add(m: Wall): Promise<boolean> {
    busy = true;
    const done = await give([...viewer.home.walls, m]);
    busy = false;
    return done;
  }
  /** Ends the stretch where the pointer is, or with the length that is written. The next one starts there, unless it got to a wall. */
  async function finish() {
    const s = line();
    if (!s || busy) return;
    forget();
    if (await add({ ...fresh(), rect: s.rect })) start = s.met ? null : { p: s.next, guides: [] };
    viewer.repaint();
  }

  /** A tap on the plan. True if it was for the tool. */
  function tap(x: number, y: number): boolean {
    if (!inPlan() || tool === 'pick') return false;
    const p = viewer.groundAt(x, y);
    if (!p || busy) return true;
    at = p;
    if (tool === 'door' || tool === 'window') {
      const wall = wallNear(viewer.home, p, FINGER / perMetre());
      const type = tool;
      if (!wall) return true;
      pick('pick');
      open(type, wall.id, p);
      return true;
    }
    if (!start) {
      start = tipAt(viewer.home, p, hold());
      viewer.repaint();
      return true;
    }
    end();
    return true;
  }
  /** Ends what is being drawn at the point where the pointer is */
  function end() {
    if (tool === 'straight') return void finish();
    const m = start && at && bend(start, tipAt(viewer.home, at, hold()));
    if (!m) return;
    void add(m).then((done) => {
      if (!done) return;
      pick('pick');
      viewer.choose(m.id);
    });
  }

  // --- The grips of the chosen wall ---
  type Grip = 'a' | 'b' | 'middle';
  function gripsOf(m: Wall): { grip: Grip; p: Point }[] {
    if (m.arc) {
      const { a, b } = drawnWith(viewer.home, m);
      return [{ grip: 'a', p: a }, { grip: 'b', p: b }, { grip: 'middle', p: heartOfWall(m) }];
    }
    const { a, b } = drawnWith(viewer.home, m);
    return [{ grip: 'a', p: a }, { grip: 'b', p: b }];
  }
  /** The chosen wall with one of its grips at a point */
  function dragged(m: Wall, grip: Grip, p: Point): { wall: Wall; guides: Guide[] } | null {
    const { a, b, depth, thickness } = drawnWith(viewer.home, m);
    const how = hold(thickness);
    if (!m.arc) {
      const r = lengthened(viewer.home, m, grip === 'b' ? 1 : 0, p, how);
      return { wall: { ...m, rect: r.rect }, guides: r.guides };
    }
    const ends: [Tip, Tip] = [{ p: a, guides: [] }, { p: b, guides: [] }];
    let deep = depth;
    if (grip === 'middle') deep = Math.round(depthAt(a, b, p) * 100) / 100;
    else ends[grip === 'a' ? 0 : 1] = tipAt({ ...viewer.home, walls: viewer.home.walls.filter((q) => q.id !== m.id) }, p, how);
    const wall = curved(viewer.home, m, ends, deep, thickness);
    return wall && { wall, guides: ends.flatMap((e) => e.guides) };
  }
  const withIt = (m: Wall) => viewer.home.walls.map((q) => (q.id === m.id ? m : q));
  function grab(e: PointerEvent, m: Wall, grip: Grip, knob: Element) {
    if (e.button > 0 || busy) return;
    e.preventDefault();
    e.stopPropagation();
    touching = e.pointerType !== 'mouse';
    const mine = new AbortController();
    const move = (q: PointerEvent) => {
      if (q.pointerId !== e.pointerId) return;
      loose = q.shiftKey;
      const p = viewer.groundAt(q.clientX, q.clientY);
      const r = p && dragged(m, grip, p);
      if (r) held = { ...r, wrong: faultsOf(withIt(r.wall)).length > 0 };
      viewer.repaint();
    };
    const release = (q: PointerEvent) => {
      if (q.pointerId !== e.pointerId) return;
      mine.abort();
      const now = held;
      held = null;
      if (now && q.type === 'pointerup') void give(withIt(now.wall));
      viewer.repaint();
    };
    knob.toggleAttribute('data-held', true);
    addEventListener('pointermove', move, { signal: mine.signal });
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, release, { signal: mine.signal });
  }

  /** The chosen wall with another depth, if it is curved or to curve it */
  function bendTo(m: Wall, depth: number): Wall | null {
    const { a, b, thickness } = drawnWith(viewer.home, m);
    return curved(viewer.home, m, [{ p: a, guides: [] }, { p: b, guides: [] }], depth, thickness);
  }

  // --- On the screen ---
  const px = (p: Point) => viewer.onPlan(p) ?? [-99, -99];
  const pathOf = (all: Point[], close = true) => `M${all.map((p) => px(p).map((n) => n.toFixed(1)).join(' ')).join('L')}${close ? 'Z' : ''}`;
  const draft = (m: Wall, wrong = false) => svg('path', { d: pathOf(shapeOf(m)), class: wrong ? 'drawn wrong' : 'drawn' });
  const guides = (all: Guide[]) => all.map((g) => svg('path', { d: pathOf(g, false), class: 'guide' }));
  /** A measure between two points, with its number in the middle */
  function measure(a: Point, b: Point, length: number, kind = 'beside') {
    const [p, q] = [px(a), px(b)];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 24) return [];
    const upright = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]);
    const [x, y] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const label = svg('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: kind, ...(upright && { transform: `rotate(-90 ${x} ${y})` }) });
    label.textContent = metres(length);
    const tick = (r: number[]) => `M${r[0] - 4} ${r[1] + 4}l8 -8`;
    return [svg('path', { d: `M${p.join(' ')}L${q.join(' ')}${tick(p)}${tick(q)}`, class: `${kind} line` }), label];
  }
  const besideOf = (m: Wall) => roomBeside({ ...viewer.home, walls: withIt(m) }, m).flatMap((x) => measure(x.a, x.b, x.length));
  let gripsFor = '';
  const knobs = new Map<Grip, SVGElement>();

  function paint() {
    const on = inPlan();
    root.toggleAttribute('hidden', !on);
    const drawn: Element[] = [];
    const s = on && drawing() && (!touching || pulling) ? line() : null;
    const own = on && tool === 'pick' ? wallChosen() : undefined;
    const z = on && !own ? room() : undefined;
    if (z) drawn.push(svg('path', { d: pathOf(z.polygon), class: 'room' }));
    if (on && drawing()) {
      const tip = at && (!touching || start) ? tipAt(viewer.home, at, hold()) : null;
      if (s) {
        const m: Wall = { ...fresh(), rect: s.rect };
        drawn.push(...guides(s.guides), draft(m), ...roomBeside(viewer.home, m).flatMap((x) => measure(x.a, x.b, x.length)));
      } else if (start && tip && tool === 'curve') drawn.push(svg('path', { d: pathOf([start.p, tip.p], false), class: 'guide' }));
      if (tip && !s) drawn.push(...guides(tip.guides), svg('circle', { cx: px(tip.p)[0], cy: px(tip.p)[1], r: 5, class: tip.wall ? 'tip on' : 'tip' }));
      if (start) drawn.push(svg('circle', { cx: px(start.p)[0], cy: px(start.p)[1], r: 5, class: 'tip on' }));
    }
    if (held) drawn.push(...guides(held.guides), draft(held.wall, held.wrong), ...besideOf(held.wall));
    else if (own && viewer.sketched) drawn.push(...besideOf(own));
    under.replaceChildren(...drawn);

    // The length goes with the end of the wall, out of its way
    const showLength = (!!s && (!touching || pulling)) || !!held?.wall;
    box.classList.toggle('only-read', touching);
    const now = held?.wall ?? null;
    box.hidden = !showLength;
    if (showLength) {
      const rect = now ? now.rect : s!.rect;
      const alongX = rect[2] - rect[0] >= rect[3] - rect[1];
      const [x, y] = now ? px(heartOfWall(now)) : px([(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2]);
      const length = now?.arc ? Math.abs(drawnWith(viewer.home, now).depth) : now ? Math.max(rect[2] - rect[0], rect[3] - rect[1]) : s!.length;
      if (!box.classList.contains('typed')) input.value = String(Math.round(length * 1000) / 10);
      box.style.transform = `translate(${Math.round(x + (alongX ? -46 : 18))}px, ${Math.round(y + (alongX ? 16 : -18))}px)`;
    }

    // Grips: the same ones while it is chosen, so that they are not lost while they are held
    const grips = own && !held && !fixedWall(original, own.id) ? gripsOf(own) : held ? gripsOf(held.wall) : [];
    const key = grips.map((g) => g.grip).join() + (own?.id ?? '');
    if (key !== gripsFor && !held) {
      gripsFor = key;
      knobs.clear();
      over.replaceChildren(...grips.map(({ grip }) => {
        const g = svg('g', { class: `handle grip ${grip}` }, svg('circle', { class: 'tap', r: 20 }), svg('circle', { class: 'bg', r: grip === 'middle' ? 9 : 7 }));
        g.addEventListener('pointerdown', (e) => { const m = wallChosen(); if (m) grab(e as PointerEvent, m, grip, g); });
        g.addEventListener('contextmenu', (e) => e.preventDefault());
        knobs.set(grip, g);
        return g;
      }));
    }
    // In a short wall they leave its middle free, which is where it is dragged from
    const [first, second] = grips.map((g) => px(g.p));
    const reach = second && !held ? Math.max(9, Math.min(20, Math.hypot(second[0] - first[0], second[1] - first[1]) / 4)) : 20;
    for (const { grip, p } of grips) {
      const knob = knobs.get(grip);
      knob?.setAttribute('transform', `translate(${px(p).map((n) => n.toFixed(1)).join(' ')})`);
      knob?.firstElementChild!.setAttribute('r', reach.toFixed(1));
    }

    // The buttons of the chosen wall, beside it. On a phone, and where there is no plan, they are in its card.
    const floats = !!own && !held && !narrow.matches;
    const home = floats ? $('view') : $('card-tools');
    if (bar.parentElement !== home) home.prepend(bar);
    bar.classList.toggle('tile', floats);
    bar.hidden = !!held || (on && tool !== 'pick');
    if (floats) {
      const { clientWidth: w } = viewer.canvas;
      const all = shapeOf(own).map(px);
      const [x, top, low] = [px(heartOfWall(own))[0], Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
      const right = Math.max(...all.map((p) => p[0]));
      const upright = low - top > 90 && low - top > right - Math.min(...all.map((p) => p[0]));
      const { offsetWidth: wide, offsetHeight: tall } = bar;
      const left = upright ? (right + 34 + wide < w - 300 ? right + 34 : Math.min(...all.map((p) => p[0])) - wide - 34) : x - wide / 2;
      const y = upright ? (top + low - tall) / 2 : top - tall - 22 > 90 ? top - tall - 22 : low + 22;
      bar.style.transform = `translate(${Math.round(Math.max(10, left))}px, ${Math.round(Math.max(90, y))}px)`;
    } else bar.style.transform = '';

    hint.hidden = !on || tool === 'pick';
    hint.textContent = tool === 'door' || tool === 'window' ? t('Tap the wall where it goes.')
      : !start ? t('Tap where the wall starts.')
        : tool === 'curve' ? t('Tap where it ends. Then you pull its middle.')
          : touching ? t('Tap where it ends, or pull it with your finger.') : t('Click to end it, or write its length and press Enter. Esc to stop.');
  }

  // --- Pointer and keys ---
  viewer.canvas.addEventListener('pointermove', (e) => {
    if (!drawing() || !inPlan() || e.pointerType !== 'mouse') return;
    touching = false;
    loose = e.shiftKey;
    at = viewer.groundAt(e.clientX, e.clientY);
    viewer.repaint();
  }, { signal, passive: true });
  viewer.canvas.addEventListener('pointerdown', (e) => {
    touching = e.pointerType !== 'mouse';
    if (touching && e.isPrimary && drawing() && inPlan() && !busy) pull(e);
  }, { signal, passive: true, capture: true });
  /** With a finger, which cannot hover, the wall is drawn by pulling it. A second finger is for the zoom. */
  function pull(e: PointerEvent) {
    const was = start;
    const mine = new AbortController();
    const from = viewer.groundAt(e.clientX, e.clientY);
    const move = (q: PointerEvent) => {
      if (q.pointerId !== e.pointerId || !from) return;
      if (!pulling && Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < FINGER) return;
      pulling = true;
      start ??= tipAt(viewer.home, from, hold());
      at = viewer.groundAt(q.clientX, q.clientY);
      viewer.repaint();
    };
    const release = (q: PointerEvent) => {
      const own = q.pointerId === e.pointerId;
      if (q.type === 'pointerdown' ? own : !own) return;
      mine.abort();
      if (!pulling) return;
      pulling = false;
      if (q.type === 'pointerup') end();
      else start = was;
      viewer.repaint();
    };
    addEventListener('pointermove', move, { signal: mine.signal });
    for (const type of ['pointerdown', 'pointerup', 'pointercancel'] as const) addEventListener(type, release, { signal: mine.signal, capture: true });
  }
  input.addEventListener('input', () => box.classList.toggle('typed', !!input.value), { signal });
  input.addEventListener('input', () => viewer.repaint(), { signal });
  box.addEventListener('submit', (e) => {
    e.preventDefault();
    void finish();
  }, { signal });
  addEventListener('keydown', (e) => {
    if (!inPlan() || tool === 'pick' || document.querySelector('dialog[open]')) return;
    const typing = (e.target as Element).matches?.('input, textarea, select') && e.target !== input;
    if (typing) return;
    if (e.key === 'Escape') {
      // First what is being drawn, and then the tool
      if (start) start = null;
      else pick('pick');
      forget();
    } else if (/^[\d.,]$/.test(e.key) && start && tool === 'straight' && e.target !== input) {
      box.classList.add('typed');
      input.value = e.key;
      input.focus();
      e.preventDefault();
    } else if (e.key === 'Shift') loose = true;
    else return;
    e.stopImmediatePropagation();
    viewer.repaint();
  }, { signal, capture: true });
  addEventListener('keyup', (e) => {
    if (e.key !== 'Shift' || !loose) return;
    loose = false;
    viewer.repaint();
  }, { signal });
  narrow.addEventListener('change', () => viewer.repaint(), { signal });

  return {
    get tool() {
      return tool;
    },
    pick,
    tap,
    paint,
    bendTo,
    /** Starts a straight wall from a point of one that is already there */
    from(p: Point) {
      pick('straight');
      start = { p: tipAt(viewer.home, p, hold()).p, guides: [] };
      viewer.repaint();
    },
    remove() {
      last.abort();
      $('card-tools').prepend(bar);
      bar.style.transform = '';
      for (const e of [box, hint]) e.hidden = true;
      document.body.classList.remove('drafting');
      root.remove();
    },
  };
}
