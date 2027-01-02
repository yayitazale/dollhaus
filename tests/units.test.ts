import { describe, expect, it } from 'vitest';
import { feetInches, formats, INCH, pickUnits, readFeetInches } from '../server/units.mjs';

describe('feet and inches', () => {
  it('are written to half an inch, or to the part that is asked for', () => {
    expect([3.84, 3.048, 0.8, 0.015, 0, -0.3048].map((m) => feetInches(m))).toEqual(['12′ 7″', '10′ 0″', '2′ 7½″', '½″', '0″', '−1′ 0″']);
    expect([0.15875, 0.019].map((m) => feetInches(m, 0.25))).toEqual(['6¼″', '¾″']);
  });
  it('are read as people write them', () => {
    const inches = (x: string) => {
      const m = readFeetInches(x);
      return m === null ? null : Math.round((m / INCH) * 1000) / 1000;
    };
    for (const x of [`12' 7"`, '12′ 7″', '12’7”', `12'-7`, '12 ft 7 in', '12 feet 7 inches', '12 7', '151', '151"', `151''`]) expect(inches(x), x).toBe(151);
    expect(['2′ 7½″', `2' 7 1/2`, '31.5', '31,5 in', '31 1/2'].map(inches)).toEqual([31.5, 31.5, 31.5, 31.5, 31.5]);
    expect([`10'`, '10 ft', '7 1/2', '3/4"', `1.5'`].map(inches)).toEqual([120, 120, 7.5, 0.75, 18]);
    for (const x of ['', 'wide', `'`, '12 cm', '1 2 3 4', '-3', '5/0']) expect(inches(x), x).toBeNull();
  });
  it('what is written is read back as it was', () => {
    for (let n = 0; n < 400; n++) expect(feetInches(readFeetInches(feetInches(n * INCH / 4, 0.25))!, 0.25)).toBe(feetInches((n * INCH) / 4, 0.25));
  });
  it('a measure rounded to a centimetre shows the half inch it was written with', () => {
    for (let half = 1; half < 600; half++) expect(feetInches(Math.round((half * INCH * 100) / 2) / 100)).toBe(feetInches((half * INCH) / 2));
  });
});

describe('the units of someone', () => {
  it('are metres unless they say otherwise', () => {
    expect(['imperial', 'metric', undefined, 'feet'].map(pickUnits)).toEqual(['imperial', 'metric', 'metric', 'metric']);
  });
  it('say lengths, sizes and areas', () => {
    const [metric, imperial] = [formats('metric', 'en'), formats('imperial', 'en')];
    const all = (f: typeof metric) => [f.bare(3.8), f.long(3.8), f.short(0.805), f.sizes([2, 0.9, 0.75]), f.area(12.5)];
    expect(all(metric)).toEqual(['3.80', '3.8 m', '80.5 cm', '200 × 90 × 75 cm', '12.50 m²']);
    expect(all(imperial)).toEqual(['12′ 5½″', '12′ 5½″', '2′ 7½″', '6′ 6½″ × 2′ 11½″ × 2′ 5½″', '135 sq ft']);
  });
});
