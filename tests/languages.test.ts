import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOUSES, LIBRARY, LOCALES, houses } from '../scripts/folders.mjs';
import { pickLanguage, translateAnswer, translateData, translator } from '../server/i18n.mjs';

const root = new URL('../', import.meta.url);
const file = (f: string) => readFileSync(new URL(f, root), 'utf8');
const jsonIn = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json') && !f.startsWith('models')).map((f) => JSON.parse(readFileSync(`${folder}/${f}`, 'utf8')));

/** Every text the code asks for: t('…') */
function textsOfCode() {
  const r = new Set<string>();
  for (const f of [...readdirSync(new URL('src', root)).map((n) => `src/${n}`), 'server/account.html', 'server/choices.mjs', 'server/lists.mjs'])
    for (const [, , text] of file(f).matchAll(/\bt\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) r.add(text.replace(/\\(.)/g, '$1'));
  // The answers of the server, which the web translates when they arrive, and what is written in the HTML
  for (const f of ['access', 'server', 'remote', 'zip']) for (const [, text] of file(`server/${f}.mjs`).matchAll(/(?:new Failure\(\d+, |new Bad(?:Link|Zip)\(|notice: |refuse\(\d+, |text\(\w+(?:\.\w+)?, )'([^']+)'/g)) r.add(text);
  // What is told after an update
  for (const text of JSON.parse(file('server/news.json')).changes) r.add(text);
  const html = file('index.html').replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
  for (const [, text] of html.matchAll(/>([^<>]*[a-z][^<>]*)</gi)) r.add(text.trim());
  for (const [, text] of html.matchAll(/ (?:title|aria-label|placeholder)="([^"]+)"/g)) r.add(text);
  return r;
}
/** Every name the data files bring, collected by the very function that translates them */
function textsOfData() {
  const r = new Set<string>();
  const note = (x: string) => (r.add(x), x);
  for (const d of [...jsonIn(LIBRARY), ...HOUSES.slice(1).flatMap((f) => houses([f]).flatMap((h) => jsonIn(`${f}/${h}`)))]) translateData(structuredClone(d), note);
  return r;
}
/** Names that are the same in every language, and the letters of a corner of the web */
const AS_IS = new Set(['Dollhaus', 'Dollhaus Basics', 'Petal Row Studio', 'H', 'C']);
const missing = (wanted: Set<string>, texts: Record<string, string>) => [...wanted].filter((x) => !(x in texts) && !AS_IS.has(x));
const slots = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();

describe.each(readdirSync(LOCALES).filter((f) => f.endsWith('.json')))('%s', (f) => {
  const { name, texts } = JSON.parse(readFileSync(`${LOCALES}/${f}`, 'utf8')) as { name: string; texts: Record<string, string> };
  it('says its name and is named with a language code', () => {
    expect(name).toBeTruthy();
    expect(f).toMatch(/^[a-z]{2,3}(-[A-Za-z]+)?\.json$/);
  });
  it('has every text of the web', () => {
    expect(missing(textsOfCode(), texts)).toEqual([]);
  });
  it('has every name of the library and of the sample house', () => {
    expect(missing(textsOfData(), texts)).toEqual([]);
  });
  it('keeps the {0}, {1}… of each text, and leaves none empty', () => {
    for (const [en, other] of Object.entries(texts)) {
      expect(other, en).toBeTruthy();
      expect(slots(other), en).toBe(slots(en));
    }
  });
});

describe('choosing the language', () => {
  const locales = { es: { name: 'Español', texts: { 'Living room': 'Salón', '{0} is missing': 'Falta {0}', 'The file {0} is missing': 'Falta el fichero {0}' } } };
  it('the one chosen, then that of the browser, then English', () => {
    expect(pickLanguage(locales, 'en', ['es-ES'])).toBe('en');
    expect(pickLanguage(locales, null, ['eu', 'es-MX', 'en'])).toBe('es');
    expect(pickLanguage(locales, 'xx', ['de'])).toBe('en');
  });
  it('a text without translation stays in English', () => {
    const t = translator(locales.es.texts);
    expect([t('Living room'), t('Garden')]).toEqual(['Salón', 'Garden']);
  });
  it('what the server answers is translated too, with its values', () => {
    expect(translateAnswer(translator(locales.es.texts), locales.es.texts, 'The file home.json is missing')).toBe('Falta el fichero home.json');
  });
});
