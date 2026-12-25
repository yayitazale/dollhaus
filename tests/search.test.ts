import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIBRARY, LOCALES } from '../scripts/folders.mjs';
import { translateData, translator } from '../server/i18n.mjs';
import { ENGLISH, searcher, slips, stem, type SearchWords } from '../src/search';
import type { CatalogPiece } from '../src/types';

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const catalog = json(`${LIBRARY}/catalog.json`);
const pieces: CatalogPiece[] = [...catalog.furniture, ...catalog.pictures.map((p: CatalogPiece) => ({ ...p, category: 'Pictures' }))];
const es = json(`${LOCALES}/es.json`) as { texts: Record<string, string>; search: SearchWords };
const originals = new Map(Object.entries(es.texts).map(([en, other]) => [other, en]));
const inSpanish = searcher(translateData(structuredClone(pieces), translator(es.texts)), es.search, (x) => originals.get(x));
const inEnglish = searcher(pieces, ENGLISH);
const ids = (r: ReturnType<typeof inEnglish>) => r.pieces.map((p) => p.id);

describe('searching the catalogue', () => {
  it.each([
    ['without accents, in capitals', 'SOFA NORDICO', 'nordic-sofa-2'],
    ['in plural', 'lavadoras', 'washing-machine'],
    ['half written', 'frigor', 'combi-fridge'],
    ['with a slip', 'labadora', 'washing-machine'],
    ['with a slip and half written', 'frigorof', 'combi-fridge'],
    ['cut in two', 'micro ondas', 'microwave'],
    ['with another name', 'nevera', 'combi-fridge'],
    ['with another name for the kind', 'mesita de noche', 'cube-nightstand'],
    ['with a figure', 'sofá 3 plazas', 'three-seat-sofa'],
    ['by what it is for', 'algo para secar la ropa', 'dryer'],
    ['in English, with the web in Spanish', 'dishwasher', 'dishwasher'],
    ['with another name and a slip', 'bater', 'close-coupled-toilet'],
    ['by the author of a picture', 'hokusai', 'great-wave'],
  ])('%s', (_, text, id) => {
    const r = inSpanish(text);
    expect(r.closest).toBe(false);
    expect(ids(r)[0]).toBe(id);
  });
  it('in English too', () => {
    expect(ids(inEnglish('couch'))[0]).toBe('two-seat-sofa');
    expect(ids(inEnglish('dishwaser'))).toEqual(['dishwasher']);
    expect(ids(inEnglish('airfryer'))).toEqual(['air-fryer']);
    expect(ids(inEnglish('tv stand')).sort()).toEqual(['legged-tv-unit', 'shelf-tv-unit', 'wall-tv-unit']);
  });
  it('what is called so comes alone, without what only begins like it', () => {
    expect(inSpanish('cama').pieces.map((p) => p.name).filter((n) => /cámara|cambiador/i.test(n))).toEqual([]);
    expect(ids(inSpanish('mesa')).indexOf('low-table')).toBeLessThan(ids(inSpanish('mesa')).indexOf('fabric-table-lamp'));
  });
  it('if nothing has it all, what has most of it, and says so', () => {
    const r = inSpanish('alfombra roja');
    expect(r.closest).toBe(true);
    expect(new Set(r.pieces.map((p) => p.category))).toEqual(new Set(['Alfombras']));
  });
  it('nothing for what is not there, nor for nothing', () => {
    for (const text of ['xyzzy', '', ' ¿? ']) expect(inSpanish(text)).toEqual({ pieces: [], closest: false });
  });
  it('a language without words of its own finds what the names say', () => {
    const bare = searcher(pieces, { skip: [], words: {} });
    expect(ids(bare('washing machines'))[0]).toBe('washing-machine');
    expect(ids(bare('couch'))).toEqual([]);
  });
  it.each([['English', pieces, ENGLISH], ['Spanish', translateData(structuredClone(pieces), translator(es.texts)), es.search]] as const)('every other name leads somewhere, in %s', (_, all, { skip, words }) => {
    const bare = searcher(all as CatalogPiece[], { skip, words: {} });
    const lost = Object.entries(words).filter(([, means]) => !means.split(',').some((x) => bare(x).pieces.length && !bare(x).closest));
    expect(lost).toEqual([]);
  });
  it('every piece is found by its whole name', () => {
    for (const p of pieces) expect(ids(inEnglish(p.name)), p.name).toContain(p.id);
  });
});

it('compares words', () => {
  expect(stem('luces')).toBe(stem('luz'));
  expect(stem('redondas')).toBe(stem('redondo'));
  expect([slips('mesa', 'mesa', 2), slips('mesa', 'msea', 2), slips('mesa', 'mesilla', 2)]).toEqual([0, 1, 3]);
});
