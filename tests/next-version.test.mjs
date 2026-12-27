import { describe, expect, it } from 'vitest';
import { nextVersion } from '../scripts/next-version.mjs';

const on = (last, day) => nextVersion(last, new Date(`${day}T12:00:00Z`));

describe('the number of the next release', () => {
  it('is the year, the month and a figure that starts again each month', () => {
    expect(on('0.3.0', '2026-12-27')).toBe('2026.12.0');
    expect(on('2026.12.0', '2026-12-31')).toBe('2026.12.1');
    expect(on('2026.12.9', '2026-12-31')).toBe('2026.12.10');
    expect(on('2026.12.1', '2027-01-01')).toBe('2027.1.0');
    expect(on('2027.9.3', '2027-10-01')).toBe('2027.10.0');
  });

  it('never goes back', () => {
    expect(on('2027.1.0', '2026-12-31')).toBe('2027.1.1');
    expect(on('2027.10.0', '2027-09-30')).toBe('2027.10.1');
  });

  it('does not make one up from something else', () => {
    expect(() => on('2027.1', '2027-01-01')).toThrow('Not a version');
  });
});
