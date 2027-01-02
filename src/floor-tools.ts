// The floors of the home, in the Rooms tab of building work: they are renamed, added and taken away, and stairs are put between two of them.
// It changes the home, and so all its plans. Only whoever manages it can, and only with a server, which changes it for everyone at once.
import { goneFloors, HEIGHTS, restorable, storeys } from '../server/storeys.mjs';
import { DATA } from './data';
import { svg } from './drawings';
import { icon } from './icons';
import { t } from './i18n';
import { CORRECTS } from './outside';
import { ALL, isApart, SPACES, type Space } from './spaces';
import { stairsOf } from './stairs';
import { lostWith, planOfNewFloor, stairsAt, type StairsShape, wrongStairs } from './storeys';
import { lengthIn, showLength } from './units';
import type { Fixture, Point, Side } from './types';
import type { Viewer } from './viewer';
import type { Parts } from './whole';
import type { KnownPlan } from './works';

interface Doing {
  /** Every plan and layout of the home, up to date */
  saved: () => Promise<{ plans: KnownPlan[]; layouts: Parts[] } | null>;
  /** There is something here that has not been saved */
  unsaved: () => boolean;
  say: (message: string) => void;
  askSure: (title: string, what: string, yes: string) => Promise<boolean>;
  askName: (title: string, first: string, options: { taken?: string[] }) => Promise<{ name: string } | null>;
}

/** What to open again after reloading with the change made */
export const AFTER = 'dollhaus-floors';
const SIDES: Side[] = ['S', 'W', 'N', 'E'];
const changes = () => DATA.session?.outside ?? [];

/** Makes a change and opens the home again, on the floor it has been made to */
async function apply(change: object, space: string) {
  const r = await fetch('api/floors', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ known: changes().length, change }) });
  if (!r.ok) throw new Error(r.status === 412 ? t('Someone has changed the home in the meantime. Reload the page.') : t('The server answered {0}', r.status));
  const { floor } = (await r.json()) as { floor?: string };
  try {
    sessionStorage.setItem(AFTER, '1');
  } catch { /* It opens as always */ }
  const url = new URL(location.href);
  url.searchParams.set('space', space || floor || 'home');
  location.replace(url);
}

export function setUpFloorTools(viewer: Viewer, space: Space, { saved, unsaved, say, askSure, askName }: Doing) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const last = new AbortController();
  const { signal } = last;
  const floors = storeys(SPACES) as Space[];
  const apart = ALL.filter(isApart);
  const text = (tag: string, content: string) => Object.assign(document.createElement(tag), { textContent: content });
  const plural = (n: number, one: string, several: string) => (n === 1 ? one : several.replace('#', String(n)));
  const list = new Intl.ListFormat(document.documentElement.lang || 'en');
  let busy = false;

  async function run(change: object, on: string) {
    if (busy) return;
    busy = true;
    try {
      await apply(change, on);
    } catch (err) {
      busy = false;
      console.error(err);
      say(err instanceof Error && !(err instanceof TypeError) ? err.message : t('It could not be done. Try again.'));
    }
  }
  /** What is saved, if the home can be changed now */
  async function ready() {
    if (unsaved()) return void say(t('Save or undo your changes first: this changes the home in all the plans.'));
    const r = await saved();
    if (!r) say(t('Saving is still getting ready. Try again in a few seconds.'));
    return r;
  }

  async function rename(e: Space) {
    const asked = await askName(t('Rename the floor'), e.name, { taken: ALL.filter((q) => q !== e).map((q) => q.name) });
    if (asked && asked.name !== e.name && (await ready())) await run({ floor: 'rename', id: e.id, name: asked.name.slice(0, 30) }, space.id);
  }

  async function remove(e: Space) {
    const now = await ready();
    if (!now) return;
    const below = floors[floors.indexOf(e) - 1];
    const lost = lostWith(e, isApart(e) ? undefined : below, now.plans, now.layouts);
    const gone = [
      lost.rooms && plural(lost.rooms, t('1 room'), t('# rooms')),
      lost.furniture && plural(lost.furniture, t('1 item of furniture'), t('# items of furniture')),
      lost.fittings && plural(lost.fittings, t('1 fitting'), t('# fittings')),
      lost.stairs && plural(lost.stairs, t('1 staircase'), t('# staircases')),
    ].filter((x): x is string => !!x);
    const affected = lost.plans.map((p) => (p.layouts ? `${p.name} (${plural(p.layouts, t('1 layout'), t('# layouts'))})` : p.name));
    const what = [
      t('It changes the home, and so all its plans ({0}) and layouts ({1}).', now.plans.length, now.layouts.length),
      gone.length ? t('With it go: {0}.', list.format(gone)) : '',
      affected.length ? t('Plans with something of their own on that floor: {0}.', list.format(affected)) : '',
      t('It can be put back, as long as nothing else changes the outside of the home.'),
    ].filter(Boolean).join('\n\n');
    if (await askSure(t('Remove “{0}”?', e.name), what, t('Remove the floor'))) await run({ floor: 'remove', id: e.id }, e === space ? 'home' : space.id);
  }

  async function add() {
    const now = await ready();
    if (!now) return;
    const d = $<HTMLDialogElement>('floor-new');
    const name = $<HTMLInputElement>('floor-name');
    const where = $<HTMLSelectElement>('floor-where');
    const clear = $<HTMLInputElement>('floor-clear');
    const slab = $<HTMLInputElement>('floor-slab');
    const garage = $<HTMLInputElement>('floor-garage');
    const beside = () => (where.value === 'above' ? floors.at(-1)! : floors[0]);
    const used = new Set(ALL.map((e) => e.name.toLowerCase()));
    const called = (first: string) => {
      let n = first;
      for (let i = 2; used.has(n.toLowerCase()); i++) n = `${first} ${i}`;
      return n;
    };
    let suggested = '';
    const explain = () => {
      const under = where.value === 'below';
      $('floor-new-note').textContent = [
        t('It is added to all the plans ({0}), empty inside, with the outer walls of “{1}”.', now.plans.length, beside().name),
        under ? t('Being under the ground, it has no daylight.') : t('The roof goes over it.'),
        t('Afterwards you can put the stairs that get to it.'),
      ].join(' ');
      if (name.value === suggested) name.value = suggested = called(under ? t('Basement') : t('New floor'));
    };
    name.value = suggested = '';
    where.value = 'above';
    garage.checked = false;
    showLength(clear, floors.at(-1)!.data.clearHeight, 1);
    showLength(slab, 0.3, 1);
    explain();
    where.onchange = () => {
      showLength(clear, beside().data.clearHeight, 1);
      explain();
    };
    const check = () => {
      name.setCustomValidity(!name.value.trim() ? t('Write a name') : used.has(name.value.trim().toLowerCase()) ? t('That name is already used') : '');
      const within = (box: HTMLInputElement, [least, most]: number[]) => box.setCustomValidity(lengthIn(box) >= least - 0.001 && lengthIn(box) <= most + 0.001 ? '' : t('It has to be between {0} and {1}.', lengthOf(least), lengthOf(most)));
      within(clear, HEIGHTS.clear);
      within(slab, HEIGHTS.slab);
    };
    d.oninput = check;
    check();
    d.returnValue = '';
    d.showModal();
    name.select();
    await new Promise((done) => d.addEventListener('close', done, { once: true }));
    if (d.returnValue !== 'yes') return;
    const side = where.value as 'above' | 'below';
    const called_ = name.value.trim();
    const round = (n: number) => Math.round(n * 1000) / 1000;
    await run({ floor: 'add', where: side, name: called_, clearHeight: round(lengthIn(clear)), slab: round(lengthIn(slab)), garage: garage.checked, data: planOfNewFloor(beside().data, side, called_) }, '');
  }
  const lengthOf = (metres: number) => {
    const box = document.createElement('input');
    showLength(box, metres);
    return `${box.value}${box.value.includes('′') || box.value.includes('″') ? '' : ' cm'}`;
  };

  // --- Stairs ---
  const above = floors[floors.indexOf(space) + 1] as Space | undefined;
  const rise = above ? (above.elevation ?? 0) - (space.elevation ?? 0) : 0;
  const root = svg('svg', { class: 'handles drafting', 'aria-hidden': 'true' });
  document.querySelector('.handles')!.after(root);
  const bar = $('stairs-tool');
  /** The stairs that are being placed: where their middle is, once it has been said */
  let placing: { shape: StairsShape; front: Side; left: boolean; at: Point | null; fixed: boolean } | null = null;

  function asked(): Fixture | null {
    if (!placing?.at || !above) return null;
    const { shape, front, left, at } = placing;
    return { id: 'stairs', type: 'stairs', room: '', rect: stairsAt(space, at, shape, front, rise), front, rise, ...(shape !== 'straight' && { shape }), ...(left && { toward: 'left' }) } as Fixture;
  }
  function paint() {
    if (placing && viewer.viewMode !== 'plan') stop();
    const q = asked();
    const on = (p: Point) => viewer.onPlan(p);
    const path = (points: Point[], closed = true) => {
      const all = points.map(on);
      return all.some((p) => !p) ? '' : `M${all.map((p) => p!.join(' ')).join('L')}${closed ? 'Z' : ''}`;
    };
    const wrong = q && wrongStairs(space, above!, q);
    if (!q) root.replaceChildren();
    else {
      const s = stairsOf(q);
      const kind = `ghost${wrong ? ' wrong' : ''}`;
      root.replaceChildren(
        svg('path', { d: path(s.outline), class: kind }),
        ...s.treads.map((x) => svg('path', { d: path(x.outline), class: `${kind} leaf` })),
        svg('path', { d: path(s.path.map((r) => r.at), false), class: `${kind} leaf way` }),
      );
    }
    if (!placing) return;
    $('stairs-hint').textContent = !q ? t('Tap where the stairs go. The arrow goes up.')
      : wrong === 'walls' ? t('The stairs have to be inside a room, clear of the walls.')
        : wrong === 'top' ? t('At the top there is nowhere to step into on “{0}”.', above!.name)
          : t('Tap elsewhere to move them.');
    $<HTMLButtonElement>('stairs-yes').disabled = !q || !!wrong;
  }
  function stop() {
    placing = null;
    bar.hidden = true;
    root.replaceChildren();
    document.body.classList.remove('stairing');
  }
  async function start() {
    if (!above || !(await ready())) return;
    placing = { shape: 'straight', front: 'S', left: false, at: null, fixed: false };
    $<HTMLSelectElement>('stairs-shape').value = 'straight';
    bar.hidden = false;
    document.body.classList.add('stairing');
    viewer.choose(null);
    viewer.repaint();
  }
  /** A tap on the plan. True if it was to place the stairs. */
  function tap(x: number, y: number): boolean {
    if (!placing) return false;
    const p = viewer.groundAt(x, y);
    if (p) Object.assign(placing, { at: p, fixed: true });
    viewer.repaint();
    return true;
  }
  viewer.canvas.addEventListener('pointermove', (e) => {
    if (!placing || placing.fixed || e.pointerType !== 'mouse') return;
    placing.at = viewer.groundAt(e.clientX, e.clientY);
    viewer.repaint();
  }, { signal, passive: true });
  $('stairs-shape').addEventListener('change', (e) => {
    if (placing) placing.shape = (e.target as HTMLSelectElement).value as StairsShape;
    viewer.repaint();
  }, { signal });
  $('stairs-turn').addEventListener('click', () => {
    if (placing) placing.front = SIDES[(SIDES.indexOf(placing.front) + 1) % 4];
    viewer.repaint();
  }, { signal });
  $('stairs-side').addEventListener('click', () => {
    if (placing) placing.left = !placing.left;
    viewer.repaint();
  }, { signal });
  $('stairs-no').addEventListener('click', () => {
    stop();
    viewer.repaint();
  }, { signal });
  $('stairs-yes').addEventListener('click', () => {
    const q = asked();
    if (!q || wrongStairs(space, above!, q)) return;
    const { rect, front, shape, toward } = q;
    stop();
    void run({ floor: 'stairs', id: space.id, stairs: { rect, front, shape, toward } }, space.id);
  }, { signal });
  addEventListener('keydown', (e) => {
    if (!placing || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    e.stopImmediatePropagation();
    stop();
    viewer.repaint();
  }, { signal, capture: true });

  // --- The list ---
  $('floors').hidden = !CORRECTS;
  if (CORRECTS) {
    const ground = floors.findIndex((e) => e.id === 'home');
    const row = (e: Space, sign: Node) => {
      const li = document.createElement('li');
      const up = floors[floors.indexOf(e) + 1] as Space | undefined;
      const cut = !isApart(e) && !!up && !e.data.fixtures.some((q) => q.type === 'stairs' && q.rise !== undefined);
      const name = text('span', e.name);
      if (cut) name.append(text('small', t('No way up to “{0}”', up!.name)));
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'choose';
      go.setAttribute('aria-pressed', String(e === space));
      go.append(sign, name);
      // The buttons of the floors are the ones that know how to go there
      go.addEventListener('click', () => document.querySelector<HTMLElement>(`#spaces [data-space="${e.id}"]`)?.click());
      const act = (title: string, sign: string, what: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ico';
        b.title = title;
        b.setAttribute('aria-label', `${title}: ${e.name}`);
        b.append(icon(sign));
        b.addEventListener('click', what);
        return b;
      };
      li.append(go, act(t('Rename'), 'pencil', () => void rename(e)));
      if (e.id !== 'home') li.append(act(t('Remove'), 'bin', () => void remove(e)));
      return li;
    };
    const number = (e: Space) => text('b', String(floors.indexOf(e) - ground));
    // From the top down, as they are
    $('floor-list').replaceChildren(...[...floors].reverse().map((e) => row(e, number(e))), ...apart.map((e) => row(e, icon('car'))));
    const cut = !!above && !isApart(space) && !space.data.fixtures.some((q) => q.type === 'stairs' && q.rise !== undefined);
    $('add-stairs').hidden = !cut;
    if (cut) $('add-stairs').querySelector('span')!.textContent = t('Add stairs up to “{0}”', above!.name);
    $('add-stairs').addEventListener('click', () => void start(), { signal });
    $('new-floor').addEventListener('click', () => void add(), { signal });
    const back = restorable(changes());
    $('floor-back').hidden = back < 0;
    if (back >= 0) {
      const { id, name } = changes()[back] as unknown as { id: string; name?: string };
      $('floor-back').textContent = t('Put back “{0}”', name ?? id);
      $('floor-back').addEventListener('click', async () => {
        if (goneFloors(changes()).includes(id) && (await ready())) await run({ floor: 'restore' }, space.id);
      }, { signal });
    }
  }

  return {
    paint,
    tap,
    get placing() {
      return !!placing;
    },
    stop,
    remove() {
      stop();
      last.abort();
      root.remove();
    },
  };
}
