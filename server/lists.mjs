// The lists of the administration, and of some windows of the homes, and what they are made of. `lists.css` says what they look like. It has no dependencies because `account.html` uses it in the browser.

/** Creates an element. Texts always go in as text, never as HTML. */
export function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'role') e.setAttribute(k, v); else if (v !== undefined) e[k] = v;
  e.append(...children.flat().filter((h) => h !== null && h !== undefined && h !== false));
  return e;
}
export function svg(tag, attributeList, ...children) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributeList)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}
export const STROKES = {
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.200a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.600z',
  pencil: 'M5 19l.9-3.900L15.8 5.200a1.9 1.9 0 0 1 2.7 0l.3.3a1.9 1.9 0 0 1 0 2.700L8.9 18.100zM14 7l3 3',
  sofa: 'M6 11V7.5A2.5 2.5 0 0 1 8.5 5h7A2.5 2.5 0 0 1 18 7.5V11M3 12.5a2 2 0 0 1 4 0V14h10v-1.5a2 2 0 0 1 4 0V18H3zM6 18v2M18 18v2',
  works: 'M13.500 3.500l7 7-2.500 2.500-2-2L7 20l-3-3 9-9-2-2zM13 8l3 3',
  keyIcon: 'M8 11.500a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.400zM10.7 12.6 19 4.300M15.5 7.800l2.7 2.7',
  magnifier: 'M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5', below: 'M6 9l6 6 6-6',
  group: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-3.4 2.5-5.5 6-5.5s6 2.1 6 5.5M16 5.3a3 3 0 0 1 0 5.5M17.5 13.8c2.2.6 3.5 2.4 3.5 5.2',
  house: 'M4 11l8-6.5L20 11v8.500a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5zM10 20v-6h4v6', person: 'M12 4.500a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4zM5 20c0-3.6 3-6 7-6s7 2.4 7 6',
  chain: 'M10 14a4 4 0 0 0 5.700 0l3.100-3.100a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.100 3.100a4 4 0 0 0 5.700 5.700L12 17.700',
  box: 'M4 8l8-4 8 4v8.500l-8 4-8-4zM4 8l8 4 8-4M12 12v8.500',
  start: 'M5 4h7a8 8 0 0 1 0 16H5zM12 4v16M5 12h15', leave: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', globe: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c-5 5-5 11 0 16 5-5 5-11 0-16z',
  ruler: 'M3.5 16.500 16.500 3.500l4 4L7.500 20.500zM7 13l2 2M10 10l2.5 2.5M13 7l2 2',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
  contrast: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v16M12 8h6.900M12 12h8M12 16h6.900',
  book: 'M12 6.5C10 5 7 4.5 3.5 4.5V18C7 18 10 18.5 12 20c2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
  bin: 'M4.5 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.300 10.500v5.500M13.700 10.500v5.500',
  warning: 'M12 4 2.800 19.500h18.400zM12 10v4.500M12 17v.2',
  no: 'M7 12h10', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', backward: 'M14.5 5.5 8 12l6.5 6.5', ok: 'M5 12.500l4.5 4.500L19 7.5',
};
export const icon = (n) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' }, svg('path', { d: STROKES[n] }));
export const plainText = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Every word searched for has to be somewhere */
export const matchesQuery = (q, ...texts) => {
  const t = plainText(texts.join(' '));
  return plainText(q).split(/\s+/).every((p) => t.includes(p));
};

/** What comes up from below on a phone. The same as in the houses: `src/sheets.ts` */
export const LOW = matchMedia('(max-width: 820px)');
/** On a phone, a sheet is also put away by dragging its top down */
export function dragToClose(sheet, top, close) {
  top.addEventListener('pointerdown', (e) => {
    if (!LOW.matches || !e.isPrimary || e.target.closest('button')) return;
    let down = 0;
    const move = (q) => {
      down = Math.max(0, q.clientY - e.clientY);
      sheet.style.translate = `0 ${down}px`;
    };
    const end = (q) => {
      top.removeEventListener('pointermove', move);
      top.removeEventListener('pointerup', end);
      top.removeEventListener('pointercancel', end);
      sheet.style.translate = '';
      if (q.type === 'pointerup' && down > 110) close();
    };
    top.setPointerCapture(e.pointerId);
    top.addEventListener('pointermove', move);
    top.addEventListener('pointerup', end);
    top.addEventListener('pointercancel', end);
  });
  return sheet;
}

/** What each person likes, in this device: `now`, and `set` to change it */
export function remembered(key, defaults) {
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(key)) ?? {}; } catch { /* Without storage, or with something else there, as it comes */ }
  const now = { ...defaults, ...kept };
  return { now, set(x) {
    Object.assign(now, x);
    try { localStorage.setItem(key, JSON.stringify(now)); } catch { /* Without storage it is not remembered */ }
  } };
}

/** The controls with texts, in the language of whoever looks at them */
export function controls(t, lang) {
  /** The top of a sheet: what it is, and its button to close it. On wider screens it is only there if `always`. */
  const sheetTop = (title, close, always) => el('header', { className: `sheet-top ${always ? '' : 'low'}` }, el('h2', { textContent: title }), el('button', { type: 'button', className: 'round', 'aria-label': t('Close'), onclick: close }, icon('close')));
  const searchBox = (what, value, f, props = {}) => {
    const i = el('input', { type: 'search', placeholder: what, 'aria-label': what, value: value, autocomplete: 'off', ...props });
    i.addEventListener('input', () => f(i.value));
    return el('label', { className: 'search' }, icon('magnifier'), i);
  };
  const strip = (options, placed, f, name) => {
    const t = el('div', { className: 'strip', role: 'group', 'aria-label': name }, options.map(([id, textContent]) => el('button', { type: 'button', textContent, 'aria-pressed': String(id === placed), onclick: () => {
      for (const b of t.children) b.setAttribute('aria-pressed', 'false');
      [...t.children][options.findIndex(([q]) => q === id)].setAttribute('aria-pressed', 'true');
      f(id);
    } })));
    return t;
  };
  const selectOf = (name, options, now, f) => el('select', { 'aria-label': name, title: name, onchange: (e) => f(e.target.value) }, options.map(([value, textContent]) => el('option', { value, textContent, selected: value === (now ?? '') })));
  /** A dropdown to choose several, with its search box. `options`: [name, how many]. `chosen` is changed as they are ticked. */
  function chooser(name, none, several, options, chosen, f) {
    const said = el('span');
    const b = el('button', { type: 'button', className: 'chooser', 'aria-label': name }, said, icon('below'));
    const tell = () => {
      said.textContent = !chosen.size ? none : chosen.size === 1 ? [...chosen][0] : t(several, chosen.size);
      b.title = [...chosen].join(', ') || none;
      b.setAttribute('aria-label', `${name}: ${b.title}`);
      b.classList.toggle('some', chosen.size > 0);
      clear.disabled = !chosen.size;
    };
    const rows = options.map(([option, n]) => el('label', { className: 'row' }, el('input', { type: 'checkbox', value: option, checked: chosen.has(option), onchange: (e) => {
      if (e.target.checked) chosen.add(option); else chosen.delete(option);
      tell();
      f();
    } }), el('span', { className: 'text', textContent: option }), el('span', { className: 'note', textContent: n })));
    const nothing = el('p', { className: 'note', hidden: true, textContent: t('Nothing matches that search.') });
    const clear = el('button', { type: 'button', className: 'button', textContent: none, onclick: () => {
      chosen.clear();
      for (const r of rows) r.querySelector('input').checked = false;
      tell();
      f();
    } });
    const search = searchBox(t('Search in: {0}', name.toLowerCase()), '', (q) => {
      options.forEach(([option], i) => (rows[i].hidden = !matchesQuery(q, option)));
      nothing.hidden = rows.some((r) => !r.hidden);
    });
    const panel = el('div', { className: 'tile options', popover: 'auto', role: 'dialog', 'aria-label': name }, sheetTop(name, () => panel.hidePopover()), search, el('div', { className: 'list-of' }, rows, nothing), clear);
    dragToClose(panel, panel.firstChild, () => panel.hidePopover());
    panel.addEventListener('toggle', (e) => {
      if (e.newState !== 'open') return;
      // On a phone it comes up from below, and the keyboard would cover it. As tall as its list, also while looking for something in it.
      const [list] = panel.getElementsByClassName('list-of');
      list.style.minHeight = '';
      if (LOW.matches) return void (list.style.minHeight = `${list.offsetHeight}px`);
      const r = b.getBoundingClientRect();
      panel.style.left = `${Math.max(12, Math.min(innerWidth - panel.offsetWidth - 12, r.left))}px`;
      panel.style.top = `${Math.max(12, Math.min(innerHeight - panel.offsetHeight - 12, r.bottom + 6))}px`;
      search.querySelector('input').focus();
    });
    b.popoverTargetElement = panel;
    tell();
    return [b, panel];
  }

  /**
   * A list: its search box, its filters, its order, how it is seen, selecting several, and the card of the chosen one beside it,
   * which on a phone comes up from below. Each list only says what is its own:
   * - `all()`: what there is. `id(x)`, `name(x)`. `none`: what is said when there is nothing.
   * - `search`: what its search box says. `words(x)`: where it looks, or `find(q)`: a search of its own, which gives { found, closest }.
   * - `filters`: { id, name, options: [[value, text]], passes(x, value) }, of which one is chosen, the first one being all. With `every` and `several`
   *   many can be chosen: then `options` are [name, how many] and `passes` receives them all.
   * - `state`: kept between paints, but not remembered: what is looked for, the filters, those selected and the card that is open.
   * - `looks`: what each person likes, from `remembered`.
   * - `orders`: [value, text, compare, down]. Without `compare`, as they come. In a list with `columns` too, `down` says that the table puts them that way from high to low.
   * - `kinds`: { name, of(x), select(kind), folds, last }. They are seen by groups if `looks` says `grouped`. `of` can give several, and it is then in each one.
   *   With `folds` they are accordions, and `folds(n)` says whether they start open when there are `n` things.
   *   `last` is the one that goes after the others. `total(some)` is said beside the title of each one.
   *   With `by`, as [value, text], there are several ways to group them, and `looks.now.by` is the one chosen: then they always are.
   * - `picture(x)`, `note(x)`, `tags(x)`, `extra(x)` and `off(x)`: what is seen of each one, as a list or as a grid.
   * - `columns`: { id, title, cell(x), order(x), kind, always }: it is a table instead. `title` and `badge(x)` are of the first one, the name, and `note(x)` goes under it on a phone.
   *   With `picture` too, it can also be seen as a grid, which is put in order with `orders`.
   * - `batch(some)`: the buttons for those selected. Without it, nothing is selected.
   * - `link(x)`: where its name leads to. `searchId`: that of its search box, where `search` is taken. `found(some)`: hears what is on show, in its order.
   * - `card(x, close)`, `hint` while there is none, and `opened(id, x)` when another one is chosen. Or `open(x)`, to go to a page of its own. Without either, there is nothing to open.
   */
  function listOf(own) {
    const { state, looks } = own;
    const filters = (own.filters ?? []).filter(Boolean);
    const all = own.all();
    const byId = new Map(all.map((x) => [own.id(x), x]));
    state.marked = new Set([...(state.marked ?? [])].filter((id) => byId.has(id)));
    state.filters ??= {};
    for (const { id, several, options } of filters) if (several) state.filters[id] = new Set([...(state.filters[id] ?? [])].filter((x) => options.some(([o]) => o === x)));

    const [tools, bar, list, side] = ['shelf-tools', 'marks', 'pieces', 'side'].map((className) => el('div', { className }));
    const shelf = el('div', {}, tools, el('div', { className: 'halves' }, el('div', { className: 'half' }, own.batch && bar, list), own.card && side));
    /** What is drawn of each one. If it is in several groups, it is there several times. */
    const items = new Map();
    /** The boxes that select several, with those they select */
    let boxes = [];
    let shown = [];

    const asked = () => (state.q ?? '').trim();
    const chosen = ({ id, several }) => (several ? state.filters[id].size > 0 : !!state.filters[id]);
    const looking = () => !!asked() || filters.some(chosen);
    const find = () => {
      const { found, closest } = !asked() ? { found: all } : own.find ? own.find(asked()) : { found: all.filter((x) => matchesQuery(asked(), ...own.words(x))) };
      return { found: found.filter((x) => filters.every((f) => !chosen(f) || f.passes(x, state.filters[f.id]))), closest };
    };
    /** A list with columns and pictures is a table or a grid, as each person likes */
    const asTable = () => !!own.columns && !(own.picture && looks.now.grid);
    const inOrder = (l) => {
      if (!asTable()) {
        const compare = (own.orders?.find(([value]) => value === looks.now.order) ?? own.orders?.[0])?.[2];
        return compare ? [...l].sort(compare) : l;
      }
      const byName = [...l].sort((a, b) => own.name(a).localeCompare(own.name(b), lang, { numeric: true }));
      const { order } = own.columns.find((c) => c.id === looks.now.order) ?? {};
      if (order) byName.sort((a, b) => { const [p, q] = [order(a), order(b)]; return typeof p === 'number' ? (p === q ? 0 : p - q) : p.localeCompare(q, lang); });
      return looks.now.down ? byName.reverse() : byName;
    };

    // Selecting several
    const markAs = (l, yes) => {
      for (const x of l) {
        const id = own.id(x);
        if (yes) state.marked.add(id); else state.marked.delete(id);
        for (const e of items.get(id) ?? []) {
          e.classList.toggle('chosen', yes);
          e.querySelector('input').checked = yes;
        }
      }
      count();
    };
    const tick = (x) => el('input', { type: 'checkbox', checked: state.marked.has(own.id(x)), 'aria-label': t('Select {0}', own.name(x)), onchange: (e) => markAs([x], e.target.checked) });
    const tickAll = (l, props) => el('input', { type: 'checkbox', ...props, onchange: (e) => markAs(l, e.target.checked) });
    const count = () => {
      if (!own.batch) return;
      for (const [box, l] of boxes) {
        const n = l.filter((x) => state.marked.has(own.id(x))).length;
        box.checked = n > 0 && n === l.length;
        box.indeterminate = n > 0 && n < l.length;
      }
      const some = all.filter((x) => state.marked.has(own.id(x)));
      const every = shown.length > 0 && shown.every((x) => state.marked.has(own.id(x)));
      const again = document.activeElement?.id === 'mark-all';
      bar.replaceChildren(
        el('label', {}, tickAll(shown, { id: 'mark-all', checked: every, indeterminate: some.length > 0 && !every }), some.length ? t('{0} selected', some.length) : t('Select all ({0})', shown.length)),
        ...(some.length ? [el('div', { className: 'buttons' }, own.batch(some), el('button', { className: 'button', textContent: t('Clear the selection'), onclick: () => markAs(some, false) }))] : []));
      if (again) document.getElementById('mark-all')?.focus();
    };

    // The card of the one that is open
    /** It comes up only when it is another one, not when painting again */
    const show = () => {
      const x = byId.get(state.open);
      for (const [id, l] of items) for (const e of l) e.classList.toggle('open', !!x && id === state.open);
      shelf.classList.toggle('with-piece', !!x);
      side.classList.toggle('rising', !!x && state.shown !== state.open);
      state.shown = x && state.open;
      const close = () => {
        const id = state.open;
        choose(null);
        items.get(id)?.[0].querySelector('.see')?.focus({ preventScroll: true });
      };
      side.onclick = (e) => { if (x && e.target === side) close(); };
      side.replaceChildren(x ? own.card(x, close) : el('p', { className: 'note no-nothing', textContent: own.hint }));
    };
    const choose = (id) => {
      state.open = id;
      own.opened?.(id, byId.get(id));
      show();
    };

    // What is seen of each one
    const drawn = (x, e) => {
      const id = own.id(x);
      e.classList.toggle('chosen', state.marked.has(id));
      e.classList.toggle('open', !!own.card && id === state.open);
      items.set(id, [...(items.get(id) ?? []), e]);
      return e;
    };
    const tagsOf = (x) => {
      const l = (own.tags?.(x) ?? []).filter(Boolean);
      return l.length > 0 && el('span', { className: 'tags' }, l);
    };
    const item = (x) => drawn(x, el('div', { className: `item ${own.off?.(x) ? 'off' : ''}` }, own.batch && tick(x), own.picture(x),
      el('span', { className: 'text' }, own.link?.(x) ? el('strong', {}, el('a', { href: own.link(x), target: '_blank', rel: 'noopener', textContent: own.name(x) })) : el('strong', { textContent: own.name(x) }), el('span', { className: 'note', textContent: own.note(x) }), tagsOf(x)), own.extra?.(x),
      (own.card || own.open) && el('button', { className: 'button see', textContent: own.card ? t('See card') : t('See'), 'aria-label': own.card ? t('See the card of {0}', own.name(x)) : t('See {0}', own.name(x)), onclick: () => (own.card ? choose(own.id(x)) : own.open(x)) })));
    const itemsOf = (l) => el('div', { className: 'items' }, l.map(item));

    function table(l) {
      const now = own.columns.some((c) => c.id === looks.now.order) ? looks.now.order : 'name';
      const head = ({ id, title, order, kind = '', always }) => {
        const th = el('th', { className: `${kind} ${always ? '' : 'extra-col'}`, scope: 'col' }, order ? el('button', { id: `by-${id}`, onclick: () => {
          looks.set({ order: id, down: now === id && !looks.now.down });
          draw();
          document.getElementById(`by-${id}`)?.focus();
        } }, title, icon('below')) : title);
        if (now === id) th.setAttribute('aria-sort', looks.now.down ? 'descending' : 'ascending');
        return th;
      };
      return el('table', {}, el('thead', {}, el('tr', {}, el('td', { className: 'check-cell' }), [{ id: 'name', title: own.title, order: true, always: true }, ...own.columns].map(head))),
        el('tbody', {}, l.map((x) => drawn(x, el('tr', { onclick: () => own.open(x) }, el('td', { className: 'check-cell', onclick: (e) => e.stopPropagation() }, tick(x)),
          el('td', {}, el('div', { className: 'who' }, own.badge(x), el('span', {}, el('button', { textContent: own.name(x) }), el('span', { className: 'note only-mobile', textContent: own.note(x) })))),
          own.columns.map((c) => el('td', { className: `${c.kind ?? ''} ${c.always ? '' : 'extra-col'}` }, c.cell(x))))))));
    }

    // By groups, which can be accordions
    const { kinds } = own;
    /** While something is looked for, those with something are open, and closing one is not remembered */
    const isOpen = (kind) => (looking() ? !state.shut?.has(kind) : (looks.now.open?.[kind] ?? kinds.folds(all.length)));
    const fold = (some, open) => {
      if (looking()) {
        state.shut ??= new Set();
        for (const kind of some) if (open) state.shut.delete(kind); else state.shut.add(kind);
      } else looks.set({ open: { ...looks.now.open, ...Object.fromEntries(some.map((kind) => [kind, open])) } });
    };
    const groupsOf = (l) => {
      const r = new Map();
      for (const x of l) for (const kind of [kinds.of(x)].flat()) if (r.has(kind)) r.get(kind).push(x); else r.set(kind, [x]);
      // When something is looked for, the group of what is closest goes first
      return asked() ? [...r] : [...r].sort(([a], [b]) => (a === kinds.last) - (b === kinds.last) || a.localeCompare(b, lang));
    };
    const groupOf = ([kind, l], i) => {
      const box = tickAll(l, { 'aria-label': kinds.select?.(kind) ?? kind });
      boxes.push([box, l]);
      const title = [`${kind} (${l.length})`, kinds.total && el('span', { className: 'total', textContent: kinds.total(l) })];
      if (!kinds.folds) return el('section', {}, el('h3', {}, el('label', {}, own.batch && box, title)), itemsOf(l));
      // What is closed is not drawn until it is opened: that way its pictures are not asked for
      const inside = el('div', { id: `group-${i}` });
      const button = el('button', { type: 'button', className: 'fold', 'aria-controls': inside.id, onclick: () => { fold([kind], inside.hidden); put(); } }, title, icon('below'));
      const put = () => {
        const open = isOpen(kind);
        button.setAttribute('aria-expanded', String(open));
        inside.hidden = !open;
        if (open && !inside.firstChild) inside.append(itemsOf(l));
      };
      put();
      return el('section', {}, el('h3', {}, own.batch && box, button), inside);
    };

    function draw() {
      const { found, closest } = find();
      shown = inOrder(found);
      // The headings of a table put it in order. Without them, that is chosen here.
      if (ordering) {
        ordering.hidden = asTable();
        ordering.value = (own.orders.find(([value]) => value === looks.now.order) ?? own.orders[0])[0];
      }
      items.clear();
      boxes = [];
      shelf.className = `shelf ${asTable() ? 'table' : looks.now.grid ? 'grid' : 'list'} ${byId.has(state.open) ? 'with-piece' : ''} ${own.card ? '' : 'alone'}`;
      const groups = kinds && (kinds.by || looks.now.grouped) && shown.length ? groupsOf(shown) : null;
      const foldAll = (text, open) => el('button', { type: 'button', className: 'button', textContent: text, onclick: () => { fold(groups.map(([kind]) => kind), open); draw(); } });
      list.scrollTop = 0;
      list.replaceChildren(...[
        shown.length > 0 && closest && el('p', { className: 'note', textContent: t('Nothing has all of that. These are the closest:') }),
        groups && kinds.folds && el('div', { className: 'buttons folds' }, foldAll(t('Open all'), true), foldAll(t('Close all'), false)),
        ...(!shown.length ? [el('p', { className: 'note no-nothing', textContent: all.length ? t('Nothing matches that search.') : own.none })] : asTable() ? [table(shown)] : groups ? groups.map(groupOf) : [itemsOf(shown)]),
      ].filter(Boolean));
      count();
      own.found?.(shown);
    }
    /** Something else is looked for */
    const again = () => {
      state.shut?.clear();
      draw();
    };
    const like = (x) => {
      looks.set(x);
      draw();
    };
    const ordering = own.orders && selectOf(t('Order'), own.orders, looks.now.order, (order) => like(own.columns ? { order, down: !!own.orders.find(([value]) => value === order)[3] } : { order }));
    const grouping = kinds?.by ? strip(kinds.by, looks.now.by, (by) => like({ by }), kinds.name) : kinds && el('button', { type: 'button', className: 'on-switch grouping', role: 'switch', 'aria-checked': String(!!looks.now.grouped), onclick: () => { like({ grouped: !looks.now.grouped }); grouping.setAttribute('aria-checked', String(looks.now.grouped)); } }, el('i'), kinds.name);
    tools.append(...[
      searchBox(own.search, state.q ?? '', (v) => { state.q = v; again(); }, { id: own.searchId ?? 'search' }),
      ...filters.flatMap(({ id, name, every, several, options }) => (several ? chooser(name, every, several, options, state.filters[id], again) : selectOf(name, options, state.filters[id], (v) => { state.filters[id] = v; again(); }))),
      ordering,
      grouping,
      (!own.columns || own.picture) && strip([['', t('List')], ['grid', t('Grid')]], looks.now.grid ? 'grid' : '', (v) => like({ grid: !!v }), t('How to see them')),
    ].filter(Boolean));
    draw();
    if (own.card) show();
    return { shelf, draw };
  }

  return { searchBox, selectOf, strip, sheetTop, listOf };
}
