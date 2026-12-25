import type { CatalogPiece } from './types';

/** What each language brings to search with, in its file of `locales/` */
export interface SearchWords {
  /** Words that say nothing about what is wanted: “for”, “with”, “a” */
  skip: string[];
  /** What people say → what the names or categories of the catalogue say. Several, with commas; one of two words asks for both. */
  words: Record<string, string>;
}

export const ENGLISH: SearchWords = {
  skip: ['a', 'an', 'and', 'at', 'for', 'from', 'i', 'in', 'my', 'need', 'of', 'on', 'or', 'over', 'some', 'something', 'the', 'to', 'under', 'want', 'with'],
  words: {
    2: 'two, double', 3: 'three, triple', 4: 'four',
    ac: 'air conditioner', art: 'pictures', baby: 'cot, changing', basin: 'vanity', bathroom: 'bathroom, toilets, showers, baths', bathtub: 'bath', bedroom: 'beds, bedside, wardrobe, chest', bike: 'motorbike, scooter',
    bookshelf: 'bookcase, shelves, shelving', books: 'bookcase, shelves', carpet: 'rugs', cat5: 'network', cctv: 'security', chandelier: 'pendant', closet: 'wardrobe', car: 'car, saloon, off-roader, van', clothes: 'wardrobe, chest, coat, laundry, clothes', coffee: 'espresso, coffee, low table',
    computer: 'computer, laptop', cooking: 'cooker, hob, oven', couch: 'sofas, sofa', curtain: 'curtain, blind', cupboard: 'cupboard, cabinet, wardrobe, unit', dining: 'tables, chair', double: 'beds', dresser: 'chest', drapes: 'curtains', extractor: 'hood', faucet: 'tap, mixer', freezer: 'freezer', fridge: 'fridge',
    heater: 'radiator', heating: 'radiator', hoover: 'vacuum', kids: 'children', kitchen: 'kitchen, appliances', lamp: 'lamps', led: 'led, downlight, spotlight, light panel', lavatory: 'toilet', light: 'lamps', loo: 'toilet', mattress: 'beds', microwave: 'microwave', nightstand: 'bedside', office: 'desk',
    outdoor: 'terrace', painting: 'pictures', patio: 'terrace', pc: 'computer', pictures: 'pictures', plant: 'plant, tree', plug: 'socket', power: 'socket', print: 'pictures', recliner: 'lounger, armchair', refrigerator: 'fridge', shade: 'blind', shelf: 'shelves, shelving, bookcase', shelving: 'shelves, bookcase',
    sink: 'sink, vanity', sleep: 'beds, cot', spotlight: 'spotlight, downlight', storage: 'storage', stand: 'unit, stand', stove: 'cooker, hob', television: 'television', toddler: 'children', tub: 'bath', tv: 'television, tv', vacuum: 'vacuum', washbasin: 'vanity, basin',
    washer: 'washing machine, dishwasher', wc: 'toilet', wine: 'wine, bottle', work: 'desk, workbench',
  },
};

/** Lower case, without accents and cut into words */
export const wordsOf = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** What is left of a word without its plural or its gender: “luces” and “luz”, “redonda” and “redondos” */
export function stem(w: string) {
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  else if (w.length > 4 && /[ao]$/.test(w)) w = w.slice(0, -1);
  return w.replace(/z$/, 'c');
}

/** How many letters have to be changed, added, removed or swapped with the next one. More than `most` is all the same. */
export function slips(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let [before, row] = [[] as number[], Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}

/** How well a written word is found in another: 0 the same, 1 its beginning, 2 and 3 with one or two slips. Null if it is not. */
function likeness(asked: string, w: string): number | null {
  if (stem(asked) === stem(w)) return 0;
  if (w.startsWith(asked)) return 1;
  const most = asked.length < 4 || /\p{N}/u.test(asked) ? 0 : asked.length < 8 ? 1 : 2;
  if (!most) return null;
  // Against its beginning too, since it may be half written
  const n = Math.min(slips(asked, w, most), w.length > asked.length ? slips(asked, w.slice(0, asked.length), most) : Infinity);
  return n <= most ? 1 + n : null;
}

interface Hit { tier: number; score: number }
/** The closest one, and among equals the one that weighs more */
const better = (a: Hit | null, b: Hit | null) => (!a ? b : !b || a.tier < b.tier || (a.tier === b.tier && a.score >= b.score) ? a : b);

interface Entry { piece: CatalogPiece; name: string[]; /** What the piece is, and not what it has or is for */ head: Set<string>; category: string[]; /** Its category is several things, such as “Plants and mirrors” */ mixed: boolean; joined: string[]; credit: Set<string>; /** Words of its English name and its type */ other: Set<string>; /** Of its name alone */ named: Set<string>; stems: Set<string>; main: Set<string> }

/** `closest`: nothing has all that was asked for, and these have part of it */
export interface Found { pieces: CatalogPiece[]; closest: boolean }

/**
 * Searches the catalogue as people write: without accents, with slips, in plural, half a word or with another name for the same thing.
 * `inEnglish` gives the original text, for whoever searches in English with the web in another language.
 */
export function searcher(pieces: CatalogPiece[], { skip, words }: SearchWords, inEnglish: (name: string) => string | undefined = () => undefined) {
  const skipped = new Set(skip.flatMap(wordsOf));
  const useful = (text: string) => wordsOf(text).filter((w) => !skipped.has(w));
  const aliases = Object.entries(words).map(([said, means]) => ({ said: wordsOf(said).join(''), means: means.split(',').map((x) => useful(x).map(stem)).filter((x) => x.length) }));
  const entries = pieces.map((piece): Entry => {
    const all = wordsOf(piece.name);
    const name = all.filter((w) => !skipped.has(w));
    const until = all.findIndex((w, i) => i > 0 && skipped.has(w));
    const head = new Set([name[0], all[until < 0 ? all.length - 1 : until - 1]].filter(Boolean).map(stem));
    const category = useful(piece.category ?? '');
    return {
      piece, name, head, category,
      mixed: /,| and /.test(inEnglish(piece.category ?? '') ?? piece.category ?? ''),
      credit: new Set(wordsOf(String(piece.credit ?? '')).filter((w) => !skipped.has(w)).map(stem)),
      joined: all.slice(1).map((w, i) => all[i] + w),
      other: new Set([...wordsOf(inEnglish(piece.name) ?? ''), ...wordsOf(piece.type)].map(stem)),
      named: new Set(name.map(stem)),
      stems: new Set([...name, ...category].map(stem)),
      main: new Set([...head, ...category.map(stem)]),
    };
  });

  /** Where one of the words asked for is in each piece */
  function hitsOf(asked: string): (Hit | null)[] {
    const said = aliases.flatMap((a) => {
      const tier = likeness(asked, a.said);
      return tier === null || (tier === 1 && asked.length < 3) ? [] : [{ tier, means: a.means }];
    });
    return entries.map((e) => {
      let hit: Hit | null = null;
      const inCategory = e.category.map((w) => likeness(asked, w)).filter((x) => x !== null).sort()[0];
      for (const w of e.name) {
        const tier = likeness(asked, w);
        if (tier !== null) hit = better(hit, { tier, score: 3 + (e.head.has(stem(w)) ? 2 : 0) + (inCategory === tier ? 2 : 0) });
      }
      // In a mixed category, those that are called so go before the rest
      const apart = e.mixed ? 1 : 0;
      if (inCategory !== undefined) hit = better(hit, { tier: inCategory + apart, score: 2 });
      if (e.joined.includes(asked)) hit = better(hit, { tier: 0, score: 4 });
      for (const { tier, means } of said)
        for (const all of means) if (all.every((w) => e.stems.has(w))) hit = better(hit, { tier: tier + (all.length > 1 || e.named.has(all[0]) ? 0 : apart), score: all.some((w) => e.main.has(w)) ? 3 : 1.5 });
      if (e.credit.has(stem(asked))) hit = better(hit, { tier: 0, score: 2 });
      // Short ones are often another word in another language: a “bar” cot is no bar
      if (e.other.has(stem(asked))) hit = better(hit, { tier: asked.length > 3 ? 1 : 2, score: 1 });
      return hit;
    });
  }

  return function search(text: string): Found {
    const written = wordsOf(text);
    const some = written.filter((w) => !skipped.has(w));
    const asked = [...new Set(some.length ? some : written)];
    if (!asked.length) return { pieces: [], closest: false };
    const known = new Map<string, (Hit | null)[]>();
    const hits = (w: string) => known.get(w) ?? known.set(w, hitsOf(w)).get(w)!;
    const best: (Hit | null)[] = entries.map(() => null);
    // “micro ondas” is also tried as “microondas”
    for (const way of [asked, ...asked.slice(1).map((w, i) => [...asked.slice(0, i), asked[i] + w, ...asked.slice(i + 2)])])
      entries.forEach((_, i) => {
        const each = way.map((w) => hits(w)[i]);
        if (each.every((h) => h !== null)) best[i] = better(best[i], { tier: Math.max(...each.map((h) => h.tier)), score: each.reduce((n, h) => n + h.score, 0) });
      });
    const top = Math.min(...best.map((h) => h?.tier ?? Infinity));
    const sorted = (list: (Hit | null)[], fits: (h: Hit) => boolean) =>
      list.map((h, i) => ({ h, i })).filter((x): x is { h: Hit; i: number } => !!x.h && fits(x.h)).sort((a, b) => b.h.score - a.h.score || a.i - b.i).map(({ i }) => entries[i].piece);
    // Only the closest: with something called just like that, what merely resembles it is in the way
    if (top < Infinity) return { pieces: sorted(best, (h) => h.tier === top), closest: false };
    if (asked.length < 2) return { pieces: [], closest: false };
    // What only resembles a word counts when no word is there as it is written
    const clear = asked.some((w) => hits(w).some((h) => h && h.tier < 2));
    // How many of the words it has, and only then how well
    const part = entries.map((_, i): Hit | null => {
      const some = asked.map((w) => hits(w)[i]).filter((h) => h !== null && (h.tier < 2 || !clear)) as Hit[];
      return some.length ? { tier: some.length, score: some.reduce((n, h) => n + h.score / (1 + h.tier), 0) } : null;
    });
    const most = Math.max(0, ...part.map((h) => h?.tier ?? 0));
    return { pieces: sorted(part, (h) => h.tier === most), closest: most > 0 };
  };
}
