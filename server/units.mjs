// Metric or imperial. The files of a home and of the library are always in metres: this is only how measurements are shown and written.
// It has no dependencies because the web and the account page both use it in the browser.

export const INCH = 0.0254;
export const FOOT = 12 * INCH;

export const pickUnits = (x) => (x === 'imperial' ? 'imperial' : 'metric');
/** Where this browser remembers them, for whoever has no account */
export const UNITS_KEY = 'dollhaus:units';
export const savedUnits = () => {
  try { return typeof document === 'undefined' ? null : localStorage.getItem(UNITS_KEY); } catch { return null; }
};

const FRACTIONS = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' };

/** 12′ 7½″, or 7½″ under a foot. `step`: to what part of an inch, ½ or ¼. */
export function feetInches(metres, step = 0.5) {
  const all = Math.round(Math.abs(metres) / INCH / step) * step;
  const feet = Math.floor(all / 12);
  const rest = all - feet * 12;
  const whole = Math.floor(rest);
  const part = FRACTIONS[rest - whole];
  return `${metres < 0 && all ? '−' : ''}${feet ? `${feet}′ ` : ''}${whole || !part ? whole : ''}${part}″`;
}

const NUMBER = String.raw`(\d+ \d+\/\d+|\d+\/\d+|\d*\.\d+|\d+\.?)`;
const FEET = new RegExp(`^${NUMBER} ?' ?-? ?(?:${NUMBER} ?"?)?$`);
const INCHES = new RegExp(`^${NUMBER} ?"?$`);
const TWO = new RegExp(`^(\\d+) ${NUMBER} ?"?$`);
const amount = (x = '0') => x.split(' ').reduce((sum, part) => {
  const [a, b] = part.split('/');
  return sum + (b === undefined ? Number(a) : Number(a) / Number(b));
}, 0);

/**
 * What someone writes in feet and inches, in metres, or null if it is not a length: 12' 7", 12′ 7½″, 12 ft 7 in, 12 7,
 * and a number on its own, which is in inches.
 */
export function readFeetInches(text) {
  const s = String(text).toLowerCase()
    // A phone writes other quotes
    .replace(/[′’‘´`]/g, "'").replace(/[″”“]|''/g, '"')
    .replace(/feet|foot|ft\.?/g, "'").replace(/inch(es)?|in\.?/g, '"')
    .replace(/[¼½¾]/g, (x) => ({ '¼': ' 1/4', '½': ' 1/2', '¾': ' 3/4' })[x])
    .replace(/,/g, '.').replace(/\s+/g, ' ').trim();
  // Before a number on its own, so that "7 1/2" is seven and a half inches and not seven feet
  const parts = FEET.exec(s) ?? (INCHES.test(s) ? ['', '0', INCHES.exec(s)[1]] : TWO.exec(s));
  if (!parts) return null;
  const metres = amount(parts[1]) * FOOT + amount(parts[2]) * INCH;
  return Number.isFinite(metres) ? metres : null;
}

/** The measurements of a home in the units of someone. `lang`: how numbers are written. */
export function formats(units, lang) {
  const imperial = units === 'imperial';
  const number = (x, options) => x.toLocaleString(lang, options);
  const centimetres = (m) => number(m * 100, { maximumFractionDigits: 1 });
  return {
    imperial,
    /** In a column or on a plan, where the unit is said once: "3.84" or "12′ 7″" */
    bare: (m) => (imperial ? feetInches(m) : number(m, { minimumFractionDigits: 2, maximumFractionDigits: 2 })),
    /** "3.84 m" */
    long: (m, /** @type {Intl.NumberFormatOptions} */ options = { maximumFractionDigits: 2 }) => (imperial ? feetInches(m) : `${number(m, options)} m`),
    /** "80 cm" */
    short: (m) => (imperial ? feetInches(m) : `${centimetres(m)} cm`),
    /** "200 × 90 × 75 cm" */
    sizes: (all) => (imperial ? all.map((m) => feetInches(m)).join(' × ') : `${all.map(centimetres).join(' × ')} cm`),
    /** From square metres: "12.50 m²" or "135 sq ft" */
    area: (m2, /** @type {Intl.NumberFormatOptions} */ options = { minimumFractionDigits: 2 }) => (imperial ? `${number(Math.round(m2 / (FOOT * FOOT)))} sq ft` : `${number(m2, options)} m²`),
  };
}
