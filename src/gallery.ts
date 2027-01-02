import { t } from './i18n';
import { notify } from './notices';
import { deliver, forFile } from './downloads';
import { assess, type Report } from './evaluate';
import { toPng, planWithDimensions, asBuilt } from './plan';
import { drawSizes, sizesOn, type Sizes } from './simple-plan';
import type { Layout, Style, Point, Home, Zone } from './types';
import type { View, Viewer } from './viewer';
import { withFixed } from './fixture-changes';
import { closestFree, obstacles, zoneAt } from './walk';
import { zip } from './zip';
import { WHOLE } from './variant';
import { area, short } from './units';

/** A design that can be put next to another */
export interface Design {
  name: string;
  /** What it is like on a floor: without saying which, the one on show */
  view(floor?: string): { style: Style; layout: Layout };
  use(): void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const opening = () => new Promise((f) => setTimeout(f, 30));
const create = <K extends keyof HTMLElementTagNameMap>(type: K, kind = '', text = '') => Object.assign(document.createElement(type), { className: kind, textContent: text });

/** Addresses of the images in a window, to release them when closing it */
function headings(window: HTMLElement) {
  let urls: string[] = [];
  window.addEventListener('close', () => {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
  });
  return (b: Blob) => {
    const u = URL.createObjectURL(b);
    urls.push(u);
    return u;
  };
}

/** A floor of the house, with its design as it is now */
export interface Level {
  id: string;
  name: string;
  home: Home;
  zones: Zone[];
  layout(): Layout;
}
type Take = { name: string; view: View };

/** Catalogue shots: two in the living room and the terraces, and one in the others */
function takes(zones: Zone[]) {
  const r: Take[] = [{ name: t('Overview'), view: 'dollhouse' }];
  for (const z of zones) {
    const { pos, lookAt } = z.view;
    r.push({ name: z.name, view: { pos, lookAt } });
    // The opposite one, from the other end of the room
    if (z.surface > 15 && !z.shared) r.push({ name: t('{0}, from the other side', z.name), view: { pos: [pos[0] + (lookAt[0] - pos[0]) * 0.8, pos[1] + (lookAt[1] - pos[1]) * 0.8] as Point, lookAt: pos } });
  }
  return r;
}

/** The plan with dimensions: the home from above with the size of each room, or drawn with lines and everything measured */
export type Detail = 'simple' | 'detailed';
/** Which one, as the person last chose it */
export interface PlanDetail {
  get(): Detail;
  set(detail: Detail): void;
}

export function setUpGallery(viewer: Viewer, home: Home, zones: Zone[], center: (z: Zone) => Point, current: () => { name: string; layout: Layout }, designs: () => Design[], levels: Level[], detail: PlanDetail) {
  for (const b of document.querySelectorAll<HTMLElement>('dialog [data-close]')) b.addEventListener('click', () => b.closest('dialog')!.close());

  // --- Catalogue images and plan ---
  const gallery = $<HTMLDialogElement>('gallery');
  const galleryUrl = headings(gallery);
  let filePaths: { name: string; data: Blob }[] = [];
  /** Which floor is asked for, or all of them. Without floors, there is nothing to choose. */
  const which = $<HTMLSelectElement>('gallery-floor');
  which.hidden = levels.length < 2;
  if (levels.length > 1) which.append(new Option(t('Whole house'), ''), ...levels.map((l) => new Option(l.name, l.id)));
  which.addEventListener('change', () => void fill());
  /** Each time something else is asked for, what was being done is left */
  let order = 0;
  let title = '';
  async function fill() {
    const mine = ++order;
    const over = () => mine !== order || !gallery.open;
    filePaths = [];
    const all = $<HTMLButtonElement>('gallery-all');
    all.disabled = true;
    const lattice = $('gallery-photos');
    lattice.replaceChildren();
    const set = (name: string, wide: boolean, level?: Level) => {
      const f = create('figure', wide ? 'wide' : '');
      const picture = create('div', 'frame');
      const foot = create('figcaption');
      const b = create('button', 'link', t('Save'));
      b.type = 'button';
      b.disabled = true;
      b.setAttribute('aria-label', t('Save: {0}', level ? `${level.name}, ${name}` : name));
      foot.append(create('span', '', name), b);
      f.append(picture, foot);
      lattice.append(f);
      let file: { name: string; data: Blob } | null = null;
      b.addEventListener('click', async () => file && (await deliver(`house-${file.name}`, file.data)) && notify(t('Image saved.')));
      /** Puts the picture in its frame, also in place of another one */
      return (data: Blob, what: Element, ext: string) => {
        // The other plan may be another kind of file
        if (file) Object.assign(file, { data, name: file.name.replace(/[^.]+$/, ext) });
        else filePaths.push((file = { name: `${String(filePaths.length + 1).padStart(2, '0')}-${forFile(level ? `${level.name} ${name}` : name)}.${ext}`, data }));
        picture.replaceChildren(what);
        b.disabled = false;
      };
    };
    /** Each plan, to draw it again when another detail is chosen */
    const plans: (() => Promise<void>)[] = [];
    /** Simple or detailed, next to each plan: all of them follow */
    const choice = () => {
      const box = create('div', 'segments two plan-detail');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', t('Detail of the plan'));
      for (const [value, name] of [['simple', t('Simple')], ['detailed', t('Detailed')]] as const) {
        const b = create('button', '', name);
        b.type = 'button';
        b.dataset.detail = value;
        b.setAttribute('aria-pressed', String(detail.get() === value));
        b.addEventListener('click', async () => {
          detail.set(value);
          for (const q of lattice.querySelectorAll<HTMLElement>('[data-detail]')) q.setAttribute('aria-pressed', String(q.dataset.detail === value));
          for (const paint of plans) await paint();
        });
        box.append(b);
      }
      return box;
    };
    const jobs: (() => Promise<void>)[] = [];
    const shoot = ({ name, view }: Take, wide: boolean, level?: Level) => {
      const put = set(name, wide, level);
      jobs.push(async () => {
        // Tall as it is, the whole house has to fit in the wide frame
        const [w, h] = view === 'whole' || view === 'apart' ? [1800, 900] : [1500, 1000];
        const b = await viewer.portray(view, w, h, undefined, level?.id);
        if (b && !over()) put(b, Object.assign(new Image(), { src: galleryUrl(b), alt: name }), 'jpg');
      });
    };
    const draw = (v: Home, layout: Layout, z: Zone[], level?: Level) => {
      const put = set(t('Dimensioned plan'), true, level);
      lattice.lastElementChild!.querySelector('figcaption button')!.before(choice());
      let latest = 0;
      /** The home from above, as it looks, with its sizes over it */
      const simple = async () => {
        const built = asBuilt(v, layout, z);
        let sizes: Sizes | null = null;
        const shot = await viewer.portray('plan', 2400, 1800, undefined, level?.id, (at, top) => (sizes = sizesOn(at, top, built.home, built.zones, center)));
        return shot && sizes ? drawSizes(shot, sizes) : null;
      };
      const paint = async () => {
        const turn = ++latest;
        const late = () => turn !== latest || over();
        if (detail.get() === 'simple') {
          const b = await simple();
          if (b && !late()) put(b, Object.assign(new Image(), { src: galleryUrl(b), alt: t('Dimensioned plan'), className: 'plan' }), 'jpg');
        } else {
          const plan = planWithDimensions(v, layout, z, center);
          const b = await toPng(plan);
          if (b && !late()) put(b, plan, 'png');
        }
      };
      plans.push(paint);
      jobs.push(paint);
    };
    if (levels.length > 1) {
      if (!which.value) {
        shoot({ name: t('The whole house'), view: 'whole' }, true);
        shoot({ name: t('With its floors apart'), view: 'apart' }, true);
      }
      for (const l of levels.filter((x) => !which.value || x.id === which.value)) {
        if (!which.value) lattice.append(create('h3', '', l.name));
        takes(l.zones).forEach((x, i) => shoot(x, i === 0, l));
        draw(l.home, l.layout(), l.zones, l);
      }
    } else {
      takes(zones).forEach((x, i) => shoot(x, i === 0));
      draw(home, current().layout, zones);
    }
    title = levels.length < 2 ? current().name : levels.find((l) => l.id === which.value)?.name ?? t('The whole house');
    $('gallery-title').textContent = title;
    for (const job of jobs) {
      await opening();
      if (over()) return;
      await job();
    }
    if (!over()) all.disabled = false;
  }
  function openGallery() {
    gallery.showModal();
    void fill();
  }
  $('gallery-all').addEventListener('click', async () => {
    if (await deliver(`house-${forFile(title)}-images.zip`, await zip(filePaths))) notify(t('Images saved.'));
  });

  // --- Two designs, one over the other with a slider or side by side ---
  const comparison = $<HTMLDialogElement>('comparison');
  const comparisonUrl = headings(comparison);
  const sides = (['a', 'b'] as const).map((l) => ({ list: $<HTMLSelectElement>(`compare-${l}`), photo: $(`photo-${l}`), use: $<HTMLButtonElement>(`use-${l}`) }));
  const pair = comparison.querySelector<HTMLElement>('.pair')!;
  const ways = [...comparison.querySelectorAll<HTMLButtonElement>('[data-how]')];
  const how = (which: string) => {
    pair.classList.toggle('over', which === 'slider');
    for (const b of ways) b.setAttribute('aria-pressed', String(b.dataset.how === which));
  };
  for (const b of ways) b.addEventListener('click', () => how(b.dataset.how!));
  how('slider');
  const at = $<HTMLInputElement>('compare-at');
  const divide = () => pair.style.setProperty('--at', `${at.value}%`);
  at.addEventListener('input', divide);
  divide();
  /** Both pictures of a room are taken from the same place, one that is free in the two designs: if not, they would not match under the slider */
  function sameSpot(z: Zone, layouts: Layout[], home: Home): View {
    const taken = layouts.flatMap((l) => obstacles(withFixed(home, l), l));
    return { ...z.view, pos: closestFree(z.view.pos, taken, (p) => zoneAt(p, home)?.id === z.id) ?? z.view.pos };
  }
  let thereIs: Design[] = [];
  let turnNo = 0;
  async function compare() {
    const myOwn = ++turnNo;
    const view = $<HTMLSelectElement>('compare-view').value;
    /** All the floors, or the one the plan or the room is of */
    const several = levels.length > 1;
    const [on, room] = several ? view.split('|') : ['', view];
    const level = levels.find((l) => l.id === on);
    const z = (level?.zones ?? zones).find((q) => q.id === room);
    const selected = sides.map((l) => thereIs[Number(l.list.value)]);
    const from = view === WHOLE ? 'whole' : z ? sameSpot(z, selected.map((d) => d.view(level?.id).layout), level?.home ?? home) : 'plan';
    const table = $('compare-data');
    table.replaceChildren();
    // The old ones go together, so that a new one is never next to an old one
    for (const l of sides) l.photo.replaceChildren();
    for (const [i, l] of sides.entries()) {
      await opening();
      if (myOwn !== turnNo || !comparison.open) return;
      const b = await viewer.portray(from, 1600, 1200, (floor) => selected[i].view(floor || undefined), level?.id);
      if (b && myOwn === turnNo) l.photo.replaceChildren(Object.assign(new Image(), { src: comparisonUrl(b), alt: selected[i].name }));
    }
    for (const l of view === WHOLE ? levels : [level]) await measured(l?.id, l?.home ?? home, l?.zones ?? zones);
    async function measured(id: string | undefined, home: Home, zones: Zone[]) {
    if (!home.measure) return;
    const reports: Report[] = [];
    for (const d of selected) {
      await opening();
      if (myOwn !== turnNo || !comparison.open) return;
      reports.push(assess(home, d.view(id).layout));
    }
    const row = (what: string, [a, b]: (number | null)[], unit: (x: number) => string, missing: (boolean | undefined)[] = []) => {
      const tr = create('tr');
      const cell = (x: number | null, other: number | null, i: number) => create('td', x !== null && !missing[1 - i] && (other === null || x > other) ? 'best' : '', missing[i] ? '–' : x === null ? t('No way through') : unit(x));
      tr.append(cell(a, b, 0), create('th', '', what), cell(b, a, 1));
      return tr;
    };
    const free = (i: number, id: string) => reports[i].free[id]?.m2 ?? null;
    table.append(
      ...home.measure.floor.map((id) => row(t('Free floor: {0}', zones.find((q) => q.id === id)!.name.toLowerCase()), [free(0, id), free(1, id)], (x) => area(x, {}))),
      ...reports[0].trips.map((r, i) => row(t('Narrowest gap: {0}', r.name.toLowerCase()), [r.width, reports[1].trips[i].width], (x) => short(x / 100), [r.missing, reports[1].trips[i].missing])),
    );
    }
  }
  const views = (zones: Zone[], id = '') => [new Option(t('Floor plan'), id), ...zones.map((z) => new Option(z.name, id + z.id))];
  /** The rooms, with the names they have now. What was on show stays. */
  function offerViews() {
    const box = $<HTMLSelectElement>('compare-view');
    const before = box.options.length ? box.value : levels.length > 1 ? `${levels.find((l) => l.home === home)!.id}|` : '';
    box.replaceChildren(...(levels.length > 1 ? [new Option(t('The whole house'), WHOLE), ...levels.map((l) => {
      const g = Object.assign(document.createElement('optgroup'), { label: l.name });
      g.append(...views(l.zones, `${l.id}|`));
      return g;
    })] : views(zones)));
    box.value = before;
  }
  function openComparison() {
    offerViews();
    thereIs = designs();
    for (const [i, l] of sides.entries()) {
      l.list.replaceChildren(...thereIs.map((d, k) => new Option(d.name, String(k))));
      l.list.value = String(Math.min(i, thereIs.length - 1));
    }
    comparison.showModal();
    void compare();
  }
  $('compare-view').addEventListener('change', () => void compare());
  for (const l of sides) {
    l.list.addEventListener('change', () => void compare());
    l.use.addEventListener('click', () => {
      comparison.close();
      thereIs[Number(l.list.value)].use();
    });
  }
  return { openGallery, openComparison };
}
