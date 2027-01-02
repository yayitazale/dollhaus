import { entryTo } from './going';
import { languageChoice, setUpTheme, themeChoice, unitsChoice } from '../server/choices.mjs';
import { INCH } from '../server/units.mjs';
import { area, IMPERIAL, long, UNITS } from './units';
import { LANG, LOCALES, t } from './i18n';
import './style.css';
import { setUpAbout, tellNews } from './about';
import { designOf, namedZones, roomsOf, setUpChanges, unsavedElsewhere } from './editor';
import { DATA, DECORATES, DEMO, NO_SAVE, VIEW_ONLY } from './data';
import { miniPlan } from './drawings';
import { ALL, FLOORS, SPACES, type SpaceId } from './spaces';
import { dragToClose, LOW } from './sheets';
import { setUpGallery, type Detail } from './gallery';
import { DRAWS } from './drawing';
import { setUpShoppingList } from './shopping-list';
import { LOGO } from '../server/i18n.mjs';
import { icon, putIcons } from './icons';
import { notify } from './notices';
import { deliver } from './downloads';
import { usefulArea, USEFUL_HEIGHT } from './roofs';
import type { Opening, Zone } from './types';
import { seasonDay, inHouse, sunriseAndSunset, clock, type Season } from './sun';
import { savedQuality, rememberQuality, type Quality } from './realism';
import type { Kept } from './storey';
import { canOpen } from './windows';
import { Viewer, type Mode, type Passage } from './viewer';
import { setUpWorkPlan } from './work-plan';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function center(z: Zone): [number, number] {
  if (z.label) return z.label;
  const xs = z.polygon.map((p) => p[0]);
  const zs = z.polygon.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}

/** The page as just loaded: changing space goes back to it, and its listeners go with its elements */
const PARTS = ['view', 'panel', 'gallery', 'comparison', 'shopping', 'keep-piece'];
const clean = new Map(PARTS.map((id) => [id, $(id).outerHTML]));
/** The graphics card notice is given once, not on every change of space */
let warned = false;
/** What each person leaves open or closed, on this device only */
const remembered = (what: string) => {
  try { return localStorage.getItem(`dollhaus-${what}`); } catch { return null; }
};
const remember = (what: string, value: string) => {
  try { localStorage.setItem(`dollhaus-${what}`, value); } catch { /* Without storage it is not remembered */ }
};
/** Saves the units in the account of whoever has one */
async function keepUnits(units: string) {
  const r = await fetch('../../api/units', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ units }) });
  if (!r.ok) throw new Error(`The server answered ${r.status}`);
}
/** Which of the two plans with dimensions is shown to save: the simple one, unless the other was chosen */
let planDetail: Detail = remembered('plan-detail') === 'detailed' ? 'detailed' : 'simple';
const planChoice = {
  get: () => planDetail,
  set: (detail: Detail) => {
    planDetail = detail;
    remember('plan-detail', detail);
  },
};
/** The loading screen of index.html gives way to the home */
function loaded() {
  const screen = document.getElementById('loading');
  if (!screen) return;
  delete document.documentElement.dataset.early;
  screen.classList.add('done');
  setTimeout(() => {
    screen.remove();
    tellNews();
  }, 400);
}
/** Removes what is still listening outside those elements */
let leave = () => {};

/** How each space was left, and the time of day, which is the same for all */
const keptOnes = new Map<SpaceId, Kept>();
let daylight: { season: Season | 'now'; min: number } | null = null;
/** What is shown and what is not goes from one floor to another */
const SWITCHES = ['show-furniture', 'show-fixtures', 'show-names', 'show-cut'];

/** Whether the roof is shown, once it has been chosen */
let roofed: boolean | null = null;

/** Whether decorating was seen from somewhere else before going to the plan view of building work */
let back = false;

/** How a space is entered: looking at it in some way, or by its stairs */
interface Entry {
  view?: Mode;
  third?: boolean;
  /** Coming up or down the stairs, with the keys that are still pressed */
  passage?: Passage & { which: 1 | -1 };
  keys?: Set<string>;
  switches?: Map<string, boolean>;
  /** What was open on the page */
  left?: Left;
}
/** What was open when going to another floor, for everything to stay in its place */
interface Left {
  /** The tab of the panel, if it is open, and how far down it was */
  tab: string | null;
  scroll: number;
  popover: string | null;
  rooms: boolean;
  controls: boolean;
  /** Which category, type of material and surface were on show */
  selects: Map<string, string>;
  surface: number;
  /** Whether the keyboard was on the buttons of the floors */
  onFloors: boolean;
}

function show(whichOne: SpaceId, entry?: Entry) {
  leave();
  for (const id of PARTS) $(id).outerHTML = clean.get(id)!;
  document.body.classList.remove('inside', 'redesigning', 'no-controls', 'unsaved', 'drawing');
  start(whichOne, entry);
}

/** The name at the top opens the plans of the home, and the way out to the other homes for whoever has entered */
function setUpPlace() {
  const { session } = DATA;
  // The plan on show is written by the editor, except where there is nothing to choose
  if (session?.shared) $('subtitle').textContent = t('View only');
  if (DEMO) $('subtitle').textContent = t('Nothing is saved');
  $('manage-plans').hidden = NO_SAVE || DECORATES;
  if (DECORATES) for (const id of ['mode', 'of-plan-note']) $(id).hidden = true;
  // Images and the plan can be saved; the design and the model are for whoever works on the home
  if (VIEW_ONLY) for (const id of ['redesign', 'lamps-note', 'model', 'export', 'open-design', 'menu-reset']) $(id).hidden = true;
  // Whoever comes with a link sees the home, not what it costs
  if (session?.shared) $('menu-list').hidden = true;
  if (!session?.me || !session.houses) return;
  $('to-homes').hidden = false;
  setUpAbout();
  // The home page offers to go on with the last one
  if (session.id) remember('opened', JSON.stringify({ ...JSON.parse(remembered('opened') ?? '{}'), [session.id]: Date.now() }));
  $('to-admin').hidden = !session.me.admin && !session.houses.some((c) => c.permission === 'admin');
}

function start(whichOne: SpaceId, { view = 'dollhouse', third = false, passage, keys = new Set(), switches, left }: Entry = {}) {
  const space = SPACES[whichOne]!;
  const home = space.data;
  // Their names can be changed in building work
  const zones: Zone[] = [...home.rooms, ...home.terraces].map((z) => ({ ...z }));
  const end = new AbortController();
  const { signal } = end;
  leave = () => end.abort();
  putIcons();
document.querySelector('.logo')!.innerHTML = LOGO;
  document.body.dataset.space = whichOne;
  $('title').textContent = (!space.garage && DATA.session && t(DATA.session.house)) || space.title;
  setUpPlace();
  // The floors, from the lowest to the highest, all of them together, and the garages on their own. It only makes sense if there are two or more.
  const level = FLOORS.findIndex((e) => e.id === whichOne);
  const ground = FLOORS.findIndex((e) => e.id === 'home');
  const several = FLOORS.length > 1;
  const choices = [
    ...(several ? [{ id: 'whole', name: t('Whole house'), sign: icon('layers') }] : []),
    ...FLOORS.map((e, i) => ({ id: e.id, name: e.name, sign: several ? Object.assign(document.createElement('b'), { textContent: String(i - ground) }) : icon('house') })),
    ...ALL.filter((e) => !FLOORS.includes(e)).map((e) => ({ id: e.id, name: e.name, sign: icon('car') })),
  ];
  $('spaces').hidden = choices.length < 2;
  $('spaces').classList.toggle('several', several);
  $('spaces').replaceChildren(...choices.map(({ id, name, sign }) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: name });
    b.dataset.space = id;
    b.setAttribute('aria-label', name);
    b.append(sign, Object.assign(document.createElement('span'), { textContent: name }));
    return b;
  }));
  const spaceButtons = [...$('spaces').querySelectorAll<HTMLElement>('button')];
  $('credit-car').hidden = !DATA.models.car?.credit;
  $('credit-car').textContent = `${t('Garage car')}: ${DATA.models.car?.credit}`;
  try {
    const viewer = new Viewer($('canvas'), home, space.style, space.layout, several && level >= 0 && !home.drawing ? FLOORS.map((e) => ({ space: e, design: () => designOf(e), kept: keptOnes.get(e.id) })) : []);
    const changes = setUpChanges(viewer, space, (id, item) => (item && goBefore()) || enter(zones.find((z) => z.id === id)!));
    const narrow = matchMedia('(max-width: 760px)');
    let current: Zone | null = null;
    signal.addEventListener('abort', () => {
      changes.rememberPending();
      keptOnes.set(whichOne, viewer.keep());
      viewer.turnOff();
      sheet.remove();
      changes.tools.remove();
      document.body.classList.remove('planning');
    });
    const sheet = setUpWorkPlan(viewer, zones, center);
    viewer.onTapPlan = (x, y) => {
      if (changes.tools.tap(x, y)) return true;
      const at = changes.building && viewer.sketched && !viewer.isOnWall(x, y) ? sheet.measureAt(x, y) : null;
      if (at) changes.writeMeasure(at);
      return !!at;
    };
    if (space.garage) $('lights-title').textContent = t('Garage lights');
    if (space.garage && level < 0) {
      // Underground there is no daylight; the rest speaks of the garage
      for (const e of [...(home.underground ? ['open-light', 'row-auto'] : []), 'row-fixtures', 'row-names']) $(e).hidden = true;
      $<HTMLInputElement>('show-names').checked = false;
    }

    const tagsOf = () => [...zones].sort((a, b) => b.surface - a.surface).map((z) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.append(z.name, Object.assign(document.createElement('small'), { textContent: area(z.surface) }));
      b.addEventListener('click', () => enter(z));
      $('tags').append(b);
      return { z, b, c: center(z) };
    });
    let tags = tagsOf();
    let plan = miniPlan(viewer.home, zones);
    $('mini-plan').append(plan.s);
    const entrance = () => zones.find((z) => z.id === viewer.home.entrance) ?? zones[0];
    viewer.onReady = () => {
      $('preparing').hidden = true;
      loaded();
    };
    viewer.onPaint = () => {
      sheet.paint();
      changes.tools.paint();
      plan.show(viewer.home);
      plan.locate(viewer.spot(), viewer.viewMode === 'interior' ? (current?.id ?? null) : null);
      const view = !viewer.sketched && viewer.viewMode !== 'interior' && viewer.viewMode !== 'whole' && $<HTMLInputElement>('show-names').checked;
      $('tags').hidden = !view;
      if (!view) return;
      const { clientWidth: W, clientHeight: H } = $('canvas');
      const placedSet: number[][] = [];
      // From the largest room to the smallest; labels that do not fit are hidden rather than overlapped
      for (const { b, c } of tags) {
        const p = viewer.projectOnto(c[0], 0.1, c[1]);
        b.hidden = !p;
        if (!p) continue;
        const [x, y, w, h] = [p[0] * W, p[1] * H, b.offsetWidth / 2 + 2, b.offsetHeight / 2 + 2];
        b.hidden = placedSet.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < q[3] + h);
        if (b.hidden) continue;
        placedSet.push([x, y, w, h]);
        b.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`;
      }
    };

    const listOf = () => zones.map((z) => {
      const b = document.createElement('button');
      b.type = 'button';
      const n = document.createElement('span');
      n.textContent = z.name;
      const s = document.createElement('small');
      const useful = usefulArea(viewer.home, z.id);
      s.textContent = area(z.surface);
      if (useful !== null) {
        s.append(document.createElement('br'), t('{0} usable', area(Math.round(useful * 100) / 100)));
        s.title = t('Usable: where the ceiling is {0} high or more', long(USEFUL_HEIGHT));
      }
      b.append(n, s);
      b.addEventListener('click', () => enter(z));
      const goTo = document.createElement('button');
      goTo.type = 'button';
      goTo.className = 'ico';
      goTo.title = t('Walk there');
      goTo.setAttribute('aria-label', t('Walk there: {0}', z.name));
      goTo.append(icon('steps'));
      goTo.addEventListener('click', () => walkTo(z));
      const row = document.createElement('div');
      row.append(b, goTo);
      row.addEventListener('pointerenter', () => plan.point(z.id));
      row.addEventListener('pointerleave', () => plan.point(null));
      $('rooms').append(row);
      return { z, b };
    });
    let list = listOf();
    /** It has been said once where one is, and it can be said again */
    let marked = false;
    // With other walls there are other rooms, or they are of another size
    changes.onNames = (now) => {
      const before = new Map(zones.map((z) => [z.id, z]));
      zones.splice(0, zones.length, ...now.map((z) => Object.assign(before.get(z.id) ?? ({} as Zone), z)));
      $('tags').replaceChildren();
      tags = tagsOf();
      $('rooms').replaceChildren();
      list = listOf();
      const next = miniPlan(viewer.home, zones);
      plan.s.replaceWith(next.s);
      plan = next;
      if (current && !zones.includes(current)) current = zones.find((z) => z.id === viewer.roomId) ?? entrance();
      if (marked) markAs();
      if (viewer.viewMode === 'interior' && current) $('where-am-i').textContent = current.name;
    };

    // The list is open from the start where there is room for it, and then as each person leaves it
    const roomy = matchMedia('(min-width: 1021px) and (min-height: 760px) and (pointer: fine)').matches;
    const rooms = (yes: boolean) => {
      $('rooms').hidden = !yes;
      $('open-rooms').setAttribute('aria-expanded', String(yes));
    };
    rooms(roomy && remembered('rooms') !== 'closed');
    $('open-rooms').addEventListener('click', () => {
      const yes = $('open-rooms').getAttribute('aria-expanded') !== 'true';
      rooms(yes);
      if (roomy) remember('rooms', yes ? 'open' : 'closed');
    });
    /** Where the list covers the house, it goes away once a room is chosen */
    const chosen = () => {
      if (!roomy) rooms(false);
    };

    // --- Popovers: only one open at a time ---
    if (!VIEW_ONLY) {
      $('open-designs').removeAttribute('data-opens');
      $('open-designs').addEventListener('click', async () => {
        if (await changes.setBuilding(false)) redesign(true, 'layout');
      });
    }
    $('choose-plan').addEventListener('click', () => open(null));
    $('manage-plans').addEventListener('click', async () => {
      open(null);
      if (await changes.setBuilding(true)) redesign(true, 'plans');
    });
    const buttons = [...document.querySelectorAll<HTMLElement>('[data-opens]')];
    function open(id: string | null) {
      for (const b of buttons) {
        const yes = b.dataset.opens === id;
        b.setAttribute('aria-expanded', String(yes));
        $(b.dataset.opens!).hidden = !yes;
      }
      joinMenus();
    }
    /** On a computer, the menus of the bar are one box with their button */
    function joinMenus() {
      const group = $('open-designs').parentElement!;
      const menus = ['p-variants', 'p-more', 'p-quality'].map($);
      group.classList.remove('joined');
      for (const p of menus) p.style.top = p.style.right = '';
      const menu = menus.find((p) => !p.hidden);
      if (menu && !narrow.matches) {
        const [at, own] = [group.getBoundingClientRect(), $('view').getBoundingClientRect()];
        group.classList.add('joined');
        menu.style.top = `${at.bottom - own.top - 1.5}px`;
        menu.style.right = `${own.right - at.right}px`;
      }
      joinPlans();
    }
    /** The plans go on from their button, both as wide as the one that needs more */
    function joinPlans() {
      const [b, p] = [$('open-plans'), $('p-plans')];
      for (const e of [b, p]) e.style.removeProperty('--wide');
      p.style.top = '';
      if (p.hidden || narrow.matches) return;
      b.setAttribute('aria-expanded', 'false');
      const [at, own] = [b.getBoundingClientRect(), $('view').getBoundingClientRect()];
      b.setAttribute('aria-expanded', 'true');
      const wide = Math.max(at.width, p.getBoundingClientRect().width);
      b.style.setProperty('--own', `${at.width}px`);
      for (const e of [b, p]) e.style.setProperty('--wide', `${wide}px`);
      p.style.top = `${at.bottom - own.top - 1.5}px`;
    }
    narrow.addEventListener('change', () => open(null), { signal });
    const openButton = () => buttons.find((b) => b.getAttribute('aria-expanded') === 'true');
    open(null);
    for (const b of buttons) b.addEventListener('click', () => open(openButton() === b ? null : b.dataset.opens!));
    document.addEventListener('pointerdown', (e) => {
      const t = e.target as Element;
      if (openButton() && !t.closest('.popover, [data-opens], #spaces, dialog')) open(null);
      if (LOW.matches && !$('rooms').hidden && !t.closest('#map')) rooms(false);
    }, { signal });
    for (const p of document.querySelectorAll<HTMLElement>('.popover')) {
      p.querySelector('[data-shut]')!.addEventListener('click', () => open(null));
      dragToClose(p, p.querySelector('header')!, () => open(null));
    }
    dragToClose($('map'), $('open-rooms'), () => rooms(false));
    dragToClose($('card'), $('card').querySelector('header')!, () => viewer.choose(null));

    // --- Redesign panel ---
    const ALL_TABS = ['rooms', 'furniture', 'works', 'add', 'materials', 'layout', 'plans'];
    /** Those of building work or those of decorating */
    let TABS: string[] = [];
    function tab(whichOne: string) {
      for (const p of ALL_TABS) {
        $(`t-${p}`).setAttribute('aria-selected', String(p === whichOne));
        $(`t-${p}`).tabIndex = p === whichOne ? 0 : -1;
        $(`s-${p}`).hidden = p !== whichOne;
        $(`t-${p}`).hidden = !TABS.includes(p);
      }
      document.querySelector('.body')!.scrollTop = 0;
      // The card of an item covers the tab, and goes back to it
      $('card-back').querySelector('span')!.textContent = $(`t-${whichOne}`).textContent!.trim();
      $('row-where').hidden = ['layout', 'rooms', 'plans'].includes(whichOne);
      if (whichOne === 'add') changes.chooseRoom();
      changes.onTab();
      // The wall being changed is framed only while its materials are on show
      changes.paint();
    }
    function redesign(yes: boolean, whichOne?: string) {
      // A home that is being drawn is not left until it is saved
      if (VIEW_ONLY || (home.drawing && !yes)) return;
      // The whole house is only for looking at: changes are made floor by floor
      if (yes && viewer.viewMode === 'whole') fromAfar('dollhouse');
      // With the panel open the card of the chosen item is inside it; if not, it floats over the home
      if (yes) $('panel').insertBefore($('card'), document.querySelector('#panel > footer'));
      else {
        viewer.choose(null);
        $('view').append($('card'));
      }
      if (yes && $('card').classList.contains('gathering')) whichOne = 'furniture';
      $('panel').hidden = !yes;
      document.body.classList.toggle('redesigning', yes);
      viewer.redesigning = yes;
      $('redesign').setAttribute('aria-expanded', String(yes));
      if (whichOne) tab(whichOne);
      open(null);
      margins();
      if (yes && changes.building) fromAfar('plan');
      else markAs();
    }
    for (const p of ALL_TABS) {
      $(`t-${p}`).addEventListener('click', () => tab(p));
      $(`t-${p}`).addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        const q = TABS[(TABS.indexOf(p) + d + TABS.length) % TABS.length];
        tab(q);
        $(`t-${q}`).focus();
      });
    }
    const showMode = () => {
      const { building } = changes;
      TABS = building ? ['rooms', 'works', 'add', 'plans'] : ['furniture', 'add', 'materials', 'layout'];
      $('mode-decorate').setAttribute('aria-pressed', String(!building));
      $('mode-works').setAttribute('aria-pressed', String(building));
      $('panel').classList.toggle('works', building);
      const now = ALL_TABS.find((p) => $(`t-${p}`).getAttribute('aria-selected') === 'true');
      tab(now && TABS.includes(now) ? now : TABS[0]);
    };
    showMode();
    changes.onPlan = () => fromAfar('plan');
    changes.onMode = () => {
      showMode();
      tab(TABS[0]);
      // Building work is seen from above, as a plan
      if (changes.building) {
        back = viewer.viewMode !== 'plan';
        if (back) fromAfar('plan');
      } else if (back && viewer.viewMode === 'plan') fromAfar('dollhouse');
    };
    /** The plan of building work, as a drawing with its dimensions or as it is seen from above */
    const planLook = (drawing: boolean) => {
      viewer.drawing = drawing;
      $('plan-drawn').setAttribute('aria-pressed', String(drawing));
      $('plan-seen').setAttribute('aria-pressed', String(!drawing));
    };
    planLook(remembered('plan-look') === 'drawn');
    for (const [id, drawing] of [['plan-drawn', true], ['plan-seen', false]] as const) $(id).addEventListener('click', () => {
      planLook(drawing);
      remember('plan-look', drawing ? 'drawn' : 'seen');
      fromAfar('plan');
    });
    for (const [id, yes] of [['mode-decorate', false], ['mode-works', true]] as const) $(id).addEventListener('click', () => void changes.setBuilding(yes));
    for (const what of ['furniture', 'pictures'] as const) $(`more-${what}`).addEventListener('click', () => {
      changes.offer(what);
      tab('add');
    });
    $('redesign').addEventListener('click', () => redesign(true));
    $('panel-close').addEventListener('click', () => redesign(false));
    dragToClose($('panel'), $('panel').querySelector('header')!, () => redesign(false));
    /** On the variant on show or, if that one cannot be changed, with a name */
    function save(asNew = false) {
      if (!asNew && changes.saveNow()) return;
      void changes.saveAs();
    }
    $('panel-save').addEventListener('click', () => save());
    $('draft-save').addEventListener('click', () => save());
    $('draft-as').addEventListener('click', () => save(true));
    // The browser asks before closing the page with something unsaved
    addEventListener('beforeunload', (e) => {
      if (changes.toLose() || unsavedElsewhere(whichOne)) e.preventDefault();
    }, { signal });
    /** The house is framed in the space the bars leave */
    function margins() {
      viewer.marginBox = { above: narrow.matches ? 120 : 84, below: narrow.matches ? (document.body.classList.contains('redesigning') ? 10 : 120) : 40 };
    }
    margins();
    narrow.addEventListener('change', margins, { signal });

    // --- Blinds ---
    function rule() {
      const e = viewer.blindsAt(viewer.viewMode === 'interior' ? current?.id : undefined);
      // Inside a room, each one; from outside, all together
      const groups = viewer.viewMode === 'interior' ? e.map((x) => ({ ids: [x.id], name: x.name, lowered: x.lowered })) : [{ ids: e.map((x) => x.id), name: t('All the blinds'), lowered: e.reduce((t, x) => t + x.lowered, 0) / e.length }].filter((g) => g.ids.length);
      const active = $<HTMLInputElement>('show-furniture').checked;
      $('blinds').replaceChildren(...groups.map((g) => {
        const l = document.createElement('label');
        const i = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '100', disabled: !active });
        i.value = String(Math.round(g.lowered * 100));
        i.addEventListener('input', () => viewer.lowerBlinds(Number(i.value) / 100, g.ids));
        l.className = 'rule';
        l.append(Object.assign(document.createElement('span'), { textContent: t('Lower: {0}', g.name.toLowerCase()) }), i);
        return l;
      }));
      return e.length > 0 && active;
    }
    viewer.onBlindsMove = () => {
      rule();
      changes.paintUse();
    };
    viewer.onZoneChange = ({ id }) => {
      const z = zones.find((q) => q.id === id) ?? null;
      if (current === z) return;
      current = z;
      markAs();
    };

    // --- Lights ---
    /** Those one turns on and off: that of a wardrobe goes with its doors */
    const switched = () => viewer.lights.filter((l) => l.led !== 'inside');
    function lamps() {
      const theirHouses = (id: string) => switched().filter((l) => l.room === id);
      // First, those of the current room
      const order = [...zones].filter((z) => theirHouses(z.id).length).sort((a, b) => Number(b === current && viewer.viewMode === 'interior') - Number(a === current && viewer.viewMode === 'interior'));
      const spotlight = (document.activeElement as HTMLElement | null)?.dataset.light;
      $('lamps').replaceChildren(...order.flatMap((z) => [
        Object.assign(document.createElement('h3'), { textContent: z.name }),
        ...theirHouses(z.id).map((l) => {
          const e = document.createElement('label');
          const i = Object.assign(document.createElement('input'), { type: 'checkbox', checked: viewer.lit(l.id) });
          i.dataset.light = l.id;
          i.addEventListener('change', () => viewer.turnOn([l.id], i.checked));
          e.append(i, l.name);
          return e;
        }),
      ]));
      if (spotlight) document.querySelector<HTMLElement>(`[data-light="${spotlight}"]`)?.focus();
      $('open-lamps').setAttribute('aria-pressed', String(switched().some((l) => viewer.lit(l.id))));
      changes.paint();
    }
    viewer.onLightsChange = () => {
      lamps();
      changes.paintUse();
    };
    const all = (yes: boolean) => viewer.turnOn(viewer.lights.map((l) => l.id), yes);
    $('all-on').addEventListener('click', () => all(true));
    $('all-off').addEventListener('click', () => all(false));
    $('auto-lights').addEventListener('change', (e) => (viewer.automatic = (e.target as HTMLInputElement).checked));

    /** The switches that are leaving something out. Walls are only cut from outside. */
    const hiddenNow = () => [
      ...['show-furniture', 'show-fixtures'].map((id) => $<HTMLInputElement>(id)).filter((i) => !i.checked),
      ...[$<HTMLInputElement>('show-cut')].filter((i) => i.checked && !i.disabled),
    ];
    /** Their number goes on the button, so that nobody misses what was hidden before */
    function countHidden() {
      const n = hiddenNow().length;
      $('hidden-count').hidden = !n;
      $('hidden-count').textContent = String(n);
      const says = n ? t('What is shown (hidden: {0})', n) : t('What is shown');
      $('open-view').title = says;
      $('open-view').setAttribute('aria-label', says);
    }

    function markAs() {
      marked = true;
      const inside = viewer.viewMode === 'interior';
      const view = inside && viewer.third ? 'third' : viewer.viewMode;
      for (const m of ['interior', 'third', 'dollhouse', 'plan'] as const) $(`view-${m}`).setAttribute('aria-pressed', String(view === m));
      for (const { z, b } of list) b.setAttribute('aria-pressed', String(inside && current === z));
      const whole = viewer.viewMode === 'whole';
      $('where-am-i').textContent = inside && current ? current.name : whole ? t('The whole house') : space.whole;
      const surfaces = (v: { rooms: Zone[] }) => v.rooms.reduce((n, z) => n + (z.shared ? 0 : z.surface), 0);
      $('surface').textContent = area(inside && current ? current.surface : whole ? FLOORS.reduce((n, e) => n + surfaces(e === space ? viewer.home : roomsOf(e)), 0) : surfaces(viewer.home));
      for (const b of spaceButtons) b.setAttribute('aria-pressed', String(b.dataset.space === (whole ? 'whole' : whichOne)));
      $('separate').hidden = !whole;
      $('show-roof').hidden = !viewer.canRoof;
      $('show-roof').setAttribute('aria-pressed', String(viewer.roofed));
      $('separate').setAttribute('aria-pressed', String(viewer.separated));
      $<HTMLInputElement>('show-cut').disabled = inside || whole;
      $<HTMLInputElement>('show-names').disabled = inside || whole;
      countHidden();
      rule();
      changes.inZone(inside ? (current?.id ?? null) : null);
      document.body.classList.toggle('inside', inside);
      const planning = changes.building && viewer.redesigning && viewer.viewMode === 'plan';
      $('plan-look').hidden = !planning;
      // The small plan would say the same as the large one
      if (planning !== document.body.classList.contains('planning')) rooms(!planning && roomy && remembered('rooms') !== 'closed');
      document.body.classList.toggle('planning', planning);
      stop();
      lamps();
      const touch = matchMedia('(pointer: coarse)').matches;
      $('help').textContent = inside ? (touch ? t('Walk with the stick') : t('W A S D to walk, drag to look around')) : viewer.viewMode === 'plan' ? t('Drag to pan') : whole ? t('Drag to turn, tap a floor to go to it') : t('Drag to turn');
    }
    /** In front of what is chosen. False if there is nothing, or no room to stand there. */
    function goBefore() {
      const spot = viewer.beforeChosen();
      if (spot) enter(zones.find((z) => z.id === spot.zone.id)!, spot);
      return !!spot;
    }
    function enter(z: Zone, spot?: ReturnType<typeof viewer.beforeChosen>) {
      current = z;
      viewer.enter(z, spot ?? undefined);
      open(null);
      chosen();
      markAs();
    }
    // --- Floors ---
    const surfaces = () => [...$('surfaces').querySelectorAll('button')];
    const asLeft = (): Left => ({
      tab: $('panel').hidden ? null : (TABS.find((p) => $(`t-${p}`).getAttribute('aria-selected') === 'true') ?? null),
      scroll: document.querySelector('.body')!.scrollTop,
      popover: openButton()?.dataset.opens ?? null,
      rooms: !$('rooms').hidden,
      controls: !document.body.classList.contains('no-controls'),
      selects: new Map(['category', 'kind'].map((id) => [id, $<HTMLSelectElement>(id).value])),
      surface: surfaces().findIndex((b) => b.getAttribute('aria-pressed') === 'true'),
      onFloors: $('spaces').contains(document.activeElement),
    });
    function putBack({ tab: which, scroll, popover, rooms: list, controls, selects, surface, onFloors }: Left) {
      const button = surfaces()[surface];
      if (button && !button.hidden) button.click();
      for (const [id, value] of selects) {
        const s = $<HTMLSelectElement>(id);
        if (s.value === value || ![...s.options].some((o) => o.value === value)) continue;
        s.value = value;
        s.dispatchEvent(new Event('change'));
      }
      $('preparing').hidden = true;
      if (which) redesign(true, TABS.includes(which) ? which : TABS[0]);
      document.querySelector('.body')!.scrollTop = scroll;
      if (popover) open(popover);
      rooms(list);
      document.body.classList.toggle('no-controls', !controls);
      if (onFloors) spaceButtons.find((b) => b.dataset.space === whichOne)?.focus();
    }
    const others = (): Entry => ({ left: asLeft(), switches: new Map(SWITCHES.map((id) => [id, $<HTMLInputElement>(id).checked])), third: viewer.third });
    function goToFloor(id: SpaceId) {
      const working = changes.building && viewer.redesigning;
      if (id === 'whole') {
        // From the garage or a basement, with no daylight, the house is seen from its main floor
        if (level < 0 || home.underground) show('home', { ...(level < 0 ? { left: asLeft() } : others()), view: 'whole' });
        else fromAfar('whole');
      } else if (id === whichOne) {
        if (viewer.viewMode === 'whole') fromAfar(working ? 'plan' : 'dollhouse');
      } else show(id, entryTo(others(), { view: viewer.viewMode, working, alike: level >= 0 && FLOORS.some((e) => e.id === id) }));
    }
    for (const b of spaceButtons) b.addEventListener('click', () => goToFloor(b.dataset.space!));
    viewer.onPickFloor = goToFloor;
    viewer.onFloor = (which, p) => show(FLOORS[level + which].id, { ...others(), passage: { ...p, which }, keys: new Set(keys) });
    $('separate').addEventListener('click', () => {
      viewer.separate(!viewer.separated);
      markAs();
    });
    viewer.putRoof(roofed ?? viewer.roofed);
    $('show-roof').addEventListener('click', () => {
      viewer.putRoof((roofed = !viewer.roofed));
      markAs();
    });
    viewer.onUnreachable = () => notify(t('You cannot walk there.'));
    function walkTo(z: Zone) {
      if (viewer.viewMode !== 'interior') enter(entrance());
      open(null);
      chosen();
      if (!viewer.goToPoint(viewer.spotAt(z), z.view.lookAt)) notify(t('There is no way there. A lowered blind may be closing it.'));
    }
    function fromAfar(m: Exclude<Mode, 'interior'>) {
      viewer[m]();
      markAs();
    }
    /** Walks in first or third person: in front of what is chosen, from where you are or, if looking from outside, from the entrance */
    function walkIn(third: boolean) {
      if (home.drawing || !zones.length) return;
      viewer.seenFromOutside(third);
      if (goBefore()) return;
      if (viewer.viewMode === 'interior') markAs();
      else enter(entrance());
    }
    $('view-interior').addEventListener('click', () => walkIn(false));
    $('view-third').addEventListener('click', () => walkIn(true));
    $('mini-plan').addEventListener('click', () => fromAfar('plan'));
    $('zoom-in').addEventListener('click', () => viewer.approach(0.85));
    $('zoom-out').addEventListener('click', () => viewer.approach(1 / 0.85));
    $('recenter').addEventListener('click', () => (viewer.viewMode === 'interior' ? enter(current!) : fromAfar(viewer.viewMode)));
    $('view-dollhouse').addEventListener('click', () => fromAfar('dollhouse'));
    $('view-plan').addEventListener('click', () => fromAfar('plan'));
    $('show-cut').addEventListener('change', (e) => {
      viewer.cutOff((e.target as HTMLInputElement).checked);
      countHidden();
    });
    $('show-fixtures').addEventListener('change', (e) => {
      viewer.fixtures((e.target as HTMLInputElement).checked);
      countHidden();
    });
    $('show-all').addEventListener('click', () => hiddenNow().forEach((i) => i.click()));
    $('show-furniture').addEventListener('change', (e) => {
      viewer.furniture((e.target as HTMLInputElement).checked);
      markAs();
    });
    $('show-names').addEventListener('change', () => viewer.repaint());
    // Light: on arrival, that of this moment at the house; then also a typical day of each season
    let now = inHouse(home.site, new Date());
    const putNow = () => {
      now = inHouse(home.site, new Date());
      $<HTMLInputElement>('hour').value = String(now.min);
    };
    putNow();
    let season: Season | 'now' = daylight?.season ?? 'now';
    if (daylight) $<HTMLInputElement>('hour').value = String(daylight.min);
    const seasons = (Object.entries({ now: t('Now'), winter: t('Winter'), spring: t('Spring'), summer: t('Summer'), autumn: t('Autumn') }) as [Season | 'now', string][]).map(([id, textContent]) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent });
      b.dataset.season = id;
      b.addEventListener('click', () => {
        season = id;
        if (id === 'now') putNow();
        light();
      });
      $('seasons').append(b);
      return { id, b };
    });
    function light() {
      const e = season === 'now' ? now.day : seasonDay(home.site, season);
      for (const { id, b } of seasons) b.setAttribute('aria-pressed', String(id === season));
      const min = Number($<HTMLInputElement>('hour').value);
      daylight = { season, min };
      viewer.setHour(e, min);
      $('clock').textContent = clock(min);
      $('hour').setAttribute('aria-valuetext', clock(min));
      const [sunrise, sunset] = sunriseAndSunset(e, home.site);
      $('day').textContent = t('Sunrise at {0} and sunset at {1}', clock(sunrise), clock(sunset));
    }
    $('hour').addEventListener('input', light);
    light();
    const kept = keptOnes.get(whichOne);
    if (kept) {
      viewer.restore(kept);
      $<HTMLInputElement>('auto-lights').checked = kept.automatic;
    }

    // --- Doors ---
    const isWindow = (p: { h: Opening }) => p.h.type === 'window' || p.h.type === 'balcony-door' || p.h.type === 'skylight';
    // A design can change a window for one that does not open, so it is asked every time
    const groups = () => [['doors', [...viewer.doors.values()].filter((p) => !isWindow(p) && canOpen(p.h))], ['windows', [...viewer.doors.values()].filter((p) => isWindow(p) && canOpen(p.h))]] as const;
    function leaves() {
      const spotlight = (document.activeElement as HTMLElement | null)?.dataset.door;
      for (const [box, list] of groups()) $(box).replaceChildren(...list.map((p) => {
        const e = document.createElement('label');
        const i = Object.assign(document.createElement('input'), { type: 'checkbox', checked: p.meta === 1 });
        i.dataset.door = p.id;
        i.addEventListener('change', () => viewer.openDoors([p.id], i.checked));
        e.append(i, p.name.replace(/^(Puerta|Ventana) (del|de la) /, '').replace(/^./, (c) => c.toUpperCase()));
        return e;
      }));
      $('with-windows').hidden = !groups()[1][1].length;
      if (spotlight) document.querySelector<HTMLElement>(`[data-door="${spotlight}"]`)?.focus();
    }
    viewer.onDoorsMove = () => {
      leaves();
      changes.paintUse();
    };
    leaves();
    viewer.onOpenFail = (name, fixed) => notify(fixed ? t('{0}: it does not open.', name) : t('{0}: there is no room to open it. Move the furniture in front of it.', name));
    for (const i of [0, 1]) {
      const [box] = groups()[i];
      const ids = () => groups()[i][1].map((p) => p.id);
      $(`${box}-yes`).addEventListener('click', () => viewer.openDoors(ids(), true));
      $(`${box}-no`).addEventListener('click', () => viewer.openDoors(ids(), false));
    }

    const fronts = () => void ($('with-fronts').hidden = !viewer.frontsIn().length);
    viewer.onFrontsMove = fronts;
    fronts();
    $('fronts-yes').addEventListener('click', () => viewer.moveFronts(viewer.frontsIn(), true));
    $('fronts-no').addEventListener('click', () => viewer.moveFronts(viewer.frontsIn(), false));

    // --- Menu ---
    setUpTheme(signal);
    $('appearance').replaceWith(themeChoice(t));
    $('language').replaceWith(languageChoice(t, LOCALES, LANG) ?? '');
    $('units').replaceWith(unitsChoice(t, UNITS, DATA.session?.me && keepUnits));
    const QUALITIES: Record<Quality, string> = {
      light: t('No contact shadows or reflections. The one that uses the least power.'),
      auto: t('When you stop, the image sharpens on its own. If the device struggles, it is simplified while moving.'),
      high: t('All the shadows while moving too, and more passes when you stop.'),
    };
    const NO_TILE = t('This browser is not using the graphics card, so the image is set to light. Turn on hardware acceleration in its settings.');
    function quality(c: Quality) {
      viewer.quality = c;
      for (const b of document.querySelectorAll<HTMLElement>('[data-quality]')) b.setAttribute('aria-pressed', String(b.dataset.quality === c));
      $('quality-note').textContent = c === 'auto' && viewer.withoutTile ? NO_TILE : QUALITIES[c];
    }
    for (const b of document.querySelectorAll<HTMLElement>('[data-quality]')) b.addEventListener('click', () => {
      const c = b.dataset.quality as Quality;
      quality(c);
      rememberQuality(c);
    });
    quality(savedQuality());
    if (viewer.withoutTile && !warned) notify(NO_TILE);
    warned = true;
    const menu = (id: string, f: () => void) => $(id).addEventListener('click', () => {
      open(null);
      f();
    });
    function hide(yes = !document.body.classList.contains('no-controls')) {
      if (home.drawing) return;
      document.body.classList.toggle('no-controls', yes);
      if (yes) {
        redesign(false);
        viewer.choose(null);
      }
    }
    async function photo() {
      const b = await viewer.photo();
      if (b && (await deliver(`${space.garage ? 'garage' : 'house'}-${viewer.viewMode === 'interior' ? current!.id : viewer.viewMode}.png`, b))) notify(t('Image saved.'));
    }
    const gallery = setUpGallery(viewer, home, zones, center, changes.current, changes.designs, level < 0 ? [] : FLOORS.map((e) => ({
      id: e.id, name: e.name, home: e.data,
      get zones() {
        return e === space ? zones : namedZones(e);
      },
      layout: () => (e === space ? changes.current() : designOf(e)).layout,
    })), planChoice);
    menu('menu-gallery', gallery.openGallery);
    menu('menu-two', gallery.openComparison);
    menu('menu-list', setUpShoppingList(() => {
      const { name, layout } = changes.current();
      return { name, floors: ALL.map((e) => ({ space: e, layout: e === space ? layout : designOf(e).layout, zones: e === space ? zones : namedZones(e) })) };
    }));
    menu('model', async () => {
      notify(t('Preparing the model…'));
      // Lets the notice paint before getting to work
      await new Promise((f) => setTimeout(f, 60));
      if (await deliver(space.garage ? 'garage.glb' : 'home.glb', await viewer.model3D())) notify(t('3D model saved.'));
    });
    menu('hide', () => hide(true));
    $('show').addEventListener('click', () => hide(false));
    $('complete').hidden = !document.fullscreenEnabled;
    menu('complete', () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => notify(t('Full screen is not available here.'))));
    menu('photo', photo);
    menu('export', () => void changes.exportAll());
    menu('open-design', () => $('file').click());
    $('file').addEventListener('change', async (e) => {
      const i = e.target as HTMLInputElement;
      if (i.files?.[0]) await changes.open(i.files[0]);
      i.value = '';
    });
    menu('menu-reset', () => changes.reset());

    const keyboard = matchMedia('(any-hover: hover)').matches;
    /** What it does, with which key and how it is done by touch */
    const EDITING: typeof CONTROLS = [
      [t('Change or move an item'), '', t('tap it and drag')],
      [IMPERIAL ? t('Move the chosen item 1 in, or 4 in with Shift') : t('Move the chosen item 1 cm, or 10 cm with Shift'), '← ↑ ↓ →', ''],
      [t('Turn an item'), '', t('tap it and drag the button of its ring')],
      [t('Move an item little by little'), '', t('tap it and hold an arrow of its card')],
      [t('Remove the chosen item'), t('Del'), ''],
      [t('Move a picture up or down'), '', t('tap it and use the − and + of its card')],
      [t('Redesign'), 'R', ''],
      [t('Group with the chosen item'), t('Shift'), t('and a tap')],
      [t('Turn what you are dragging'), 'Q E R', t('another finger')],
      [t('Undo and redo'), t('Ctrl Z'), t('Ctrl Shift Z')],
      ...(NO_SAVE ? [] : [[t('Save the design'), t('Ctrl S'), ''] as [string, string, string]]),
    ];
    const CONTROLS: [string, string, string][] = [
      [t('Walk'), 'W A S D', keyboard ? t('or tap the floor') : t('stick or tap the floor')],
      [t('Walk to a room'), '', t('footprints in the list')],
      [t('Look around or turn'), 'Q E', t('drag')],
      [t('Go faster'), t('Shift'), ''],
      [t('Zoom in or out'), '', keyboard ? t('wheel or pinch') : LOW.matches ? t('pinch') : t('pinch or + and −')],
      [t('Go into a room'), '', t('the list of rooms or its name')],
      [t('Open a door, a window, a cupboard or an appliance, turn on a lamp'), '', t('tap')],
      [t('First or third person'), 'V', keyboard ? '' : t('buttons at the top')],
      [t('Floor plan'), 'P', ''],
      [t('Dollhouse'), 'T', ''],
      ...(VIEW_ONLY ? [] : EDITING),
      [t('Save an image'), 'C', ''],
      [t('Hide the controls'), 'H', ''],
      [t('Go back'), t('Esc'), ''],
    ];
    $('controls').replaceChildren(...CONTROLS.filter(([, , tap]) => keyboard || (!!tap && !tap.startsWith(t('Ctrl')))).flatMap(([what, key, tap]) => {
      const dd = document.createElement('dd');
      if (key && keyboard) dd.append(Object.assign(document.createElement('kbd'), { textContent: key }));
      if (tap) dd.append(tap);
      return [Object.assign(document.createElement('dt'), { textContent: what }), dd];
    }));
    const SHORTCUTS: Record<string, () => void> = {
      v: () => walkIn(viewer.viewMode === 'interior' ? !viewer.third : viewer.third),
      p: () => fromAfar('plan'),
      t: () => fromAfar('dollhouse'),
      r: () => redesign(!!$('panel').hidden),
      c: () => void photo(),
      h: () => hide(),
    };

    // Keyboard: the physical key is checked so that W A S D works on any layout
    const MOVE: Record<string, [keyof typeof viewer.gait, number]> = {
      KeyW: ['forward', 1], KeyS: ['forward', -1], ArrowUp: ['forward', 1], ArrowDown: ['forward', -1],
      KeyD: ['right', 1], KeyA: ['right', -1], ArrowRight: ['turn', 1], ArrowLeft: ['turn', -1], KeyE: ['turn', 1], KeyQ: ['turn', -1],
    };
    /** Right and up, as seen on the screen */
    const NUDGE: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    function applyKeys() {
      const m = { forward: 0, right: 0, turn: 0 };
      for (const t of keys) if (MOVE[t]) m[MOVE[t][0] as keyof typeof m] += MOVE[t][1];
      Object.assign(viewer.gait, m, { hurry: keys.has('ShiftLeft') || keys.has('ShiftRight') });
    }
    function stop() {
      keys.clear();
      applyKeys();
    }
    /** Turn of what is being dragged, in degrees to the left */
    const SPIN: Record<string, number> = { KeyQ: 15, KeyE: -15, KeyR: 90 };
    viewer.onSpinnable = (yes) => {
      $('spin').hidden = !yes;
      $('spin').textContent = matchMedia('(pointer: coarse)').matches ? t('Tap with another finger to turn it') : t('Q and E turn it, R a quarter turn');
      if (yes) stop();
    };
    // On a touch screen, a tap with a second finger
    addEventListener('pointerdown', (e) => {
      if (e.isPrimary || e.pointerType !== 'touch' || !viewer.spin(90)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
    }, { capture: true, signal });
    addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.code in SPIN && !e.ctrlKey && !e.metaKey && !e.altKey && viewer.spin(SPIN[e.code])) return e.preventDefault();
      if (e.key === 'Escape' && openButton()) return open(null);
      if (e.key === 'Escape' && !$('card').hidden) return viewer.choose(null);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        return save();
      }
      const typing = e.target instanceof HTMLSelectElement || (e.target instanceof HTMLInputElement && ['text', 'search', 'number'].includes(e.target.type));
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        return e.shiftKey ? changes.redo() : changes.undo();
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (document.body.classList.contains('no-controls')) return hide(false);
        if (!$('panel').hidden) return redesign(false);
        return viewer.viewMode === 'interior' ? fromAfar('dollhouse') : undefined;
      }
      const shortcut = SHORTCUTS[e.key.toLowerCase()];
      if (shortcut) return e.repeat ? undefined : shortcut();
      // It does the same as the button of its card. On a Mac, the key to delete is the one of going back.
      if ((e.key === 'Delete' || e.key === 'Backspace') && !$('card').hidden) {
        e.preventDefault();
        if (e.repeat || viewer.dragging || $('card-remove').hidden || $('card').classList.contains('gathering')) return;
        viewer.endNudge();
        return $('card-remove').click();
      }
      // With an item chosen, the arrows move it. The letters still walk.
      const nudge = NUDGE[e.code];
      if (nudge && !$('card').hidden && !(e.target instanceof HTMLInputElement) && !(e.target instanceof Element && e.target.closest('[role="tab"]'))) {
        const step = IMPERIAL ? (e.shiftKey ? 4 : 1) * INCH : e.shiftKey ? 0.1 : 0.01;
        if (viewer.nudge(nudge[0] * step, nudge[1] * step, e.repeat)) return e.preventDefault();
      }
      const rotating = e.code === 'KeyQ' || e.code === 'KeyE';
      if (viewer.viewMode === 'plan' || ((viewer.viewMode === 'dollhouse' || viewer.viewMode === 'whole') && !rotating)) return;
      const inOrder = e.target instanceof HTMLInputElement && e.target.type === 'range' && e.code.startsWith('Arrow');
      if (inOrder || !(e.code in MOVE || e.code.startsWith('Shift'))) return;
      keys.add(e.code);
      applyKeys();
      if (e.code in MOVE) e.preventDefault();
    }, { signal });
    addEventListener('keyup', (e) => {
      if (e.code in NUDGE) viewer.endNudge();
      if (keys.delete(e.code)) applyKeys();
    }, { signal });
    addEventListener('blur', () => {
      viewer.endNudge();
      stop();
    }, { signal });

    // Touch joystick
    const joystick = $('joystick');
    const ball = joystick.firstElementChild as HTMLElement;
    let finger: number | null = null;
    const carry = (e: PointerEvent) => {
      const c = joystick.getBoundingClientRect();
      const r = c.width / 2;
      let [x, y] = [(e.clientX - c.left - r) / (r * 0.7), (e.clientY - c.top - r) / (r * 0.7)];
      const l = Math.max(1, Math.hypot(x, y));
      [x, y] = [x / l, y / l];
      ball.style.translate = `${x * r * 0.6}px ${y * r * 0.6}px`;
      Object.assign(viewer.gait, { forward: -y, right: x });
    };
    joystick.addEventListener('pointerdown', (e) => {
      if (finger !== null) return;
      finger = e.pointerId;
      joystick.setPointerCapture(e.pointerId);
      carry(e);
    });
    joystick.addEventListener('pointermove', (e) => e.pointerId === finger && carry(e));
    for (const t of ['pointerup', 'pointercancel'] as const)
      joystick.addEventListener(t, (e) => {
        if (e.pointerId !== finger) return;
        finger = null;
        ball.style.translate = '';
        stop();
      });

    const paintBackdrop = () => viewer.background(getComputedStyle(document.body).backgroundColor);
    paintBackdrop();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintBackdrop, { signal });
    const theme = new MutationObserver(paintBackdrop);
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    signal.addEventListener('abort', () => theme.disconnect());
    for (const [id, yes] of switches ?? []) {
      const i = $<HTMLInputElement>(id);
      if (i.checked === yes) continue;
      i.checked = yes;
      i.dispatchEvent(new Event('change'));
    }
    // A home that is being drawn opens on its plan with dimensions, with the tools of the walls
    if (home.drawing) {
      document.body.classList.add('drawing');
      planLook(true);
      redesign(true, 'rooms');
    }
    const pressed = [...keys];
    if (left) putBack(left);
    if (passage) {
      $('preparing').hidden = true;
      const held = pressed.some((k) => k in MOVE);
      viewer.arrive(held || passage.auto ? passage : { ...passage, auto: passage.which });
      markAs(); // lets go of every key
      for (const k of pressed) keys.add(k);
      applyKeys();
    } else if (view === 'interior') {
      viewer.seenFromOutside(third);
      enter(entrance());
    } else if (!home.drawing) fromAfar(view);
    if (import.meta.env.DEV) Object.assign(window, { viewer, enter: (id: string) => enter(zones.find((z) => z.id === id)!) });
  } catch (e) {
    console.error(e);
    loaded();
    $('help').textContent = t('3D could not start. Check that WebGL is turned on in the browser.');
  }
}

const asked = new URLSearchParams(location.search).get('space') ?? '';
// A home with nothing in it is drawn on entering, by whoever manages it. One that has its rooms, when asked for.
const drawAsked = new URLSearchParams(location.search).get('draw') ?? '';
const toDraw = !DRAWS ? undefined : drawAsked in SPACES ? (drawAsked as SpaceId) : FLOORS.length === 1 && !SPACES.home!.data.rooms.length ? 'home' : undefined;
if (toDraw) {
  SPACES[toDraw]!.data.drawing = true;
  start(toDraw);
} else if (asked === 'whole' && FLOORS.length > 1) start('home', { view: 'whole' });
else start(asked in SPACES ? asked : 'home');
