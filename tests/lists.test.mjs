import { Window } from 'happy-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The page of a browser, only for this file: as the environment of the test, `setup.ts` would not find its files
const { document, localStorage, Event, matchMedia } = new Window();
Object.assign(globalThis, { document, localStorage, Event, matchMedia });
const { controls, remembered } = await import('../server/lists.mjs');

const { listOf } = controls((text, ...args) => text.replace(/\{(\d)\}/g, (_, i) => args[i]), 'en');
const FRUIT = [['pear', 'green', 3], ['apple', 'red', 1], ['plum', 'red', 2], ['lime', 'green', 1]].map(([id, colour, size]) => ({ id, colour, size }));
const byName = (a, b) => a.id.localeCompare(b.id);
let state;
/** A list of fruit, with what each test changes of it */
const put = (own = {}, liked = {}) => {
  const { shelf } = listOf({
    all: () => FRUIT, id: (x) => x.id, name: (x) => x.id, words: (x) => [x.id, x.colour], none: 'No fruit', search: 'Search', state, looks: remembered('fruit', { order: 'name', ...liked }),
    filters: [
      { id: 'size', name: 'Size', options: [['', 'Any'], ['1', 'Small']], passes: (x, v) => x.size === Number(v) },
      { id: 'colour', name: 'Colour', every: 'Every colour', several: '{0} colours', options: [['green', 2], ['red', 2]], passes: (x, some) => some.has(x.colour) },
    ],
    orders: [['name', 'By name', byName], ['size', 'By size', (a, b) => a.size - b.size || byName(a, b)]],
    picture: () => document.createElement('i'), note: (x) => x.colour, batch: () => [],
    card: (x) => Object.assign(document.createElement('section'), { className: 'piece', textContent: `card of ${x.id}` }), hint: 'Open one',
    ...own,
  });
  document.body.replaceChildren(shelf);
};
const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
const names = () => $$('.item strong, tbody .who button').map((e) => e.textContent);
const write = (text) => { $('#search').value = text; $('#search').dispatchEvent(new Event('input')); };
const pick = (name, value) => { const s = $(`select[aria-label="${name}"]`); s.value = value; s.dispatchEvent(new Event('change')); };
const tick = (name) => $(`input[aria-label="Select ${name}"]`).click();
const press = (text) => $$('button').find((b) => b.textContent === text).click();
const kept = () => JSON.parse(localStorage.getItem('fruit'));

beforeEach(() => {
  localStorage.clear();
  state = {};
});

describe('finding', () => {
  it('by what is written, the filters and the order, all together', () => {
    put();
    expect(names()).toEqual(['apple', 'lime', 'pear', 'plum']);
    pick('Order', 'size');
    expect(names()).toEqual(['apple', 'lime', 'plum', 'pear']);
    pick('Size', '1');
    expect(names()).toEqual(['apple', 'lime']);
    write('GREEN');
    expect(names()).toEqual(['lime']);
    write('nothing like it');
    expect($('.no-nothing').textContent).toBe('Nothing matches that search.');
  });
  it('several can be chosen in a filter, and what no longer exists is forgotten', () => {
    state.filters = { colour: new Set(['red', 'blue']) };
    put();
    expect(names()).toEqual(['apple', 'plum']);
    $('.options input[value=green]').click();
    expect(names()).toHaveLength(4);
  });
  it('a search of its own says when it is only the closest', () => {
    put({ find: () => ({ found: [FRUIT[2]], closest: true }) });
    write('prune');
    expect(names()).toEqual(['plum']);
    expect($('.pieces .note').textContent).toMatch(/closest/);
  });
  it('what is looked for is still there when painting again', () => {
    put();
    write('red');
    put();
    expect([$('#search').value, names()]).toEqual(['red', ['apple', 'plum']]);
  });
  it('with nothing, it says so', () => {
    put({ all: () => [] });
    expect($('.no-nothing').textContent).toBe('No fruit');
  });
});

describe('what each person likes', () => {
  it('is remembered, with what they had chosen before', () => {
    localStorage.setItem('fruit', '{"grid":true,"order":"size","currency":"USD"}');
    put();
    expect($('.shelf').classList.contains('grid')).toBe(true);
    expect(names()[3]).toBe('pear');
    press('List');
    expect($('.shelf').classList.contains('list')).toBe(true);
    expect(kept()).toEqual({ grid: false, order: 'size', currency: 'USD' });
  });
  it('an order that no longer exists, or something broken, does not leave it without a list', () => {
    localStorage.setItem('fruit', '{"order":"gone"}');
    put();
    expect(names()).toHaveLength(4);
    localStorage.setItem('fruit', '{broken');
    put();
    expect(names()).toHaveLength(4);
  });
});

describe('selecting several', () => {
  it('one by one or all those found, and it says how many', () => {
    const batch = vi.fn(() => []);
    put({ batch });
    tick('plum');
    expect([$('.marks label').textContent, $('#mark-all').indeterminate]).toEqual(['1 selected', true]);
    write('green');
    $('#mark-all').click();
    expect(batch.mock.lastCall[0].map((x) => x.id)).toEqual(['pear', 'plum', 'lime']);
    press('Clear the selection');
    expect($('.marks label').textContent).toBe('Select all (2)');
    expect($$('.item input:checked')).toEqual([]);
  });
  it('lasts when painting again, without those that are gone', () => {
    state.marked = new Set(['plum', 'gone']);
    put();
    expect($('.marks label').textContent).toBe('1 selected');
    expect($('input[aria-label="Select plum"]').checked).toBe(true);
  });
});

describe('the card', () => {
  it('opens beside the list, and only comes up when it is another one', () => {
    const opened = vi.fn();
    put({ opened });
    expect($('.side').textContent).toBe('Open one');
    $('[aria-label="See the card of plum"]').click();
    expect([$('.piece').textContent, $('.item.open strong').textContent, $('.side').classList.contains('rising')]).toEqual(['card of plum', 'plum', true]);
    expect(opened).toHaveBeenCalledWith('plum', FRUIT[2]);
    put({ opened });
    expect([$('.piece').textContent, $('.side').classList.contains('rising')]).toEqual(['card of plum', false]);
  });
  it('is not lost while looking for something else, and closing it goes back to its button', () => {
    let close;
    put({ card: (x, f) => { close = f; return Object.assign(document.createElement('form'), { className: 'piece' }); } });
    $('[aria-label="See the card of plum"]').click();
    const card = $('.piece');
    write('p');
    expect($('.piece')).toBe(card);
    close();
    expect([$('.piece'), $('.with-piece'), document.activeElement.getAttribute('aria-label')]).toEqual([null, null, 'See the card of plum']);
  });
});

describe('by groups', () => {
  const kinds = { name: 'Group', of: (x) => x.colour, select: (k) => `Select ${k}` };
  const titles = () => $$('.pieces h3').map((e) => e.textContent);
  it('with how many there are, and all of one are selected at once', () => {
    put({ kinds }, { grouped: true });
    expect(titles()).toEqual(['green (2)', 'red (2)']);
    tick('red');
    expect($('.marks label').textContent).toBe('2 selected');
    tick('plum');
    expect($('input[aria-label="Select red"]').indeterminate).toBe(true);
    $('.grouping').click();
    expect([titles(), kept().grouped]).toEqual([[], false]);
  });
  it('the last one goes after the others, whatever its name', () => {
    put({ kinds: { ...kinds, last: 'green' } }, { grouped: true });
    expect(titles()).toEqual(['red (2)', 'green (2)']);
  });
  it('one can be in several, and is selected in all of them', () => {
    put({ kinds: { ...kinds, of: (x) => (x.id === 'plum' ? ['red', 'purple'] : x.colour) } }, { grouped: true });
    expect(titles()).toEqual(['green (2)', 'purple (1)', 'red (2)']);
    tick('plum');
    expect($$('input[aria-label="Select plum"]').map((e) => e.checked)).toEqual([true, true]);
    expect($('.marks label').textContent).toBe('1 selected');
  });
  it('in one way or another, with what each one adds up to', () => {
    const looks = remembered('fruit', { order: 'name', by: 'colour' });
    const found = vi.fn();
    put({ looks, found, batch: undefined, card: undefined, kinds: { name: 'Group', by: [['colour', 'By colour'], ['size', 'By size']], of: (x) => String(x[looks.now.by]), total: (l) => ` = ${l.reduce((n, x) => n + x.size, 0)}` } });
    expect(titles()).toEqual(['green (2) = 4', 'red (2) = 3']);
    press('By size');
    expect([titles(), kept().by]).toEqual([['1 (2) = 2', '2 (1) = 2', '3 (1) = 3'], 'size']);
    write('red');
    expect(found.mock.lastCall[0].map((x) => x.id)).toEqual(['apple', 'plum']);
    // Without anything to do with those selected, nor a card, there is nothing to tick or to open
    expect($$('.shelf .pieces input, .marks, .side, .see')).toEqual([]);
  });
  describe('as accordions', () => {
    const folds = { kinds: { ...kinds, folds: (n) => n < 3 } };
    const open = () => $$('.fold[aria-expanded=true]').map((e) => e.textContent);
    it('what is closed is not drawn, and what is left open is remembered', () => {
      put(folds, { grouped: true });
      expect([open(), names()]).toEqual([[], []]);
      $$('.fold')[1].click();
      expect([open(), names()]).toEqual([['red (2)'], ['apple', 'plum']]);
      put(folds, { grouped: true });
      expect(open()).toEqual(['red (2)']);
      press('Open all');
      expect(names()).toHaveLength(4);
      press('Close all');
      expect(open()).toEqual([]);
    });
    it('a closed one can be selected, and shows it when it opens', () => {
      put(folds, { grouped: true });
      tick('red');
      expect($('.marks label').textContent).toBe('2 selected');
      $$('.fold')[1].click();
      expect($$('.item input:checked')).toHaveLength(2);
    });
    it('those with something of what is looked for are open, and closing them then is not remembered', () => {
      put(folds, { grouped: true });
      write('red');
      expect(open()).toEqual(['red (2)']);
      $('.fold').click();
      expect(open()).toEqual([]);
      write('re');
      expect(open()).toHaveLength(2);
      write('');
      expect(open()).toEqual([]);
    });
  });
});

describe('as a table', () => {
  const table = (own) => ({ title: 'Fruit', badge: () => document.createElement('i'), columns: [{ id: 'size', title: 'Size', cell: (x) => x.size, order: (x) => x.size }], card: undefined, orders: undefined, ...own });
  it('its headings put it in order, one way and the other, and it is remembered', () => {
    put(table());
    expect(names()).toEqual(['apple', 'lime', 'pear', 'plum']);
    $('#by-size').click();
    expect([names(), $('th[aria-sort]').getAttribute('aria-sort')]).toEqual([['apple', 'lime', 'plum', 'pear'], 'ascending']);
    $('#by-size').click();
    expect([names()[0], $('th[aria-sort]').getAttribute('aria-sort'), document.activeElement.id]).toEqual(['pear', 'descending', 'by-size']);
    put(table());
    expect(names()[0]).toBe('pear');
  });
  it('with pictures, it can also be seen as a grid, which has its own order', () => {
    const sizes = { ...table({ open: vi.fn() }), orders: [['name', 'By name', byName], ['size', 'Biggest first', (a, b) => b.size - a.size || byName(a, b), true]] };
    put(sizes);
    const order = () => $('select[aria-label="Order"]');
    expect([$('table') !== null, order().hidden]).toEqual([true, true]);
    press('Grid');
    expect([$('table'), order().hidden, $$('.item').length, kept().grid]).toEqual([null, false, 4, true]);
    pick('Order', 'size');
    expect(names()).toEqual(['pear', 'plum', 'apple', 'lime']);
    // The table goes on in the same order
    press('List');
    expect([order().hidden, $('th[aria-sort]').getAttribute('aria-sort'), names()[0]]).toEqual([true, 'descending', 'pear']);
    // What only the table can be ordered by is by name in the grid
    $('#by-name').click();
    press('Grid');
    expect([order().value, names()]).toEqual(['name', ['apple', 'lime', 'pear', 'plum']]);
  });
  it('a card of its grid opens the page too', () => {
    const open = vi.fn();
    put(table({ open }), { grid: true });
    // What it opens is not a card, and it does not say it is
    expect([$('.item .see').textContent, $('.item .see').getAttribute('aria-label')]).toEqual(['See', 'See pear']);
    $('.item .see').click();
    expect(open).toHaveBeenCalledExactlyOnceWith(FRUIT[0]);
  });
  it('without pictures, it is only a table', () => {
    put(table({ picture: undefined }), { grid: true });
    expect([$('table') !== null, $('.strip')]).toEqual([true, null]);
  });
  it('a row opens its page, and its box only selects it', () => {
    const open = vi.fn();
    put(table({ open }));
    tick('plum');
    expect([open.mock.calls.length, $('tr.chosen .who button').textContent]).toEqual([0, 'plum']);
    $('tr.chosen .who button').click();
    expect(open).toHaveBeenCalledExactlyOnceWith(FRUIT[2]);
  });
});

it('of a thousand, only what is open is drawn', () => {
  const many = Array.from({ length: 1000 }, (_, i) => ({ id: `fruit ${i}`, colour: `colour ${i % 40}`, size: i }));
  put({ all: () => many, filters: [], kinds: { name: 'Group', of: (x) => x.colour, select: (k) => k, folds: () => false } }, { grouped: true });
  // Closed, only its forty headings are there
  expect([$$('.fold').length, names().length]).toEqual([40, 0]);
});
