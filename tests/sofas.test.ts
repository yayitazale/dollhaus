import { describe, expect, it } from 'vitest';
import catalog from '../library/catalog.json';
import materials from '../library/materials.json';
import { finishOf } from '../src/finish';
import { SOFAS } from '../src/sofas';

const sofas = (catalog.furniture as { id: string; type: string; design?: string; seats?: number; finish?: string; size: number[] }[]).filter((m) => m.type === 'sofa');

describe('sofas', () => {
  it('come with 2, 3 and 4 seats and a matching armchair in every design', () => {
    for (const d of Object.keys(SOFAS)) expect(sofas.filter((s) => s.design === d).map((s) => s.seats).sort(), d).toEqual([1, 2, 3, 4]);
  });
  it('start with a fabric or leather of the catalogue', () => {
    const own = new Set(materials.filter((m) => m.appliesTo.includes('upholstery')).map((m) => m.id));
    for (const s of sofas) expect(own.has(s.finish!), s.id).toBe(true);
  });
  it('give fabrics to what is upholstered and woods to the rest', () => {
    expect(finishOf({ type: 'sofa' })).toBe('upholstery');
    expect(finishOf({ type: 'bed', design: 'upholstered' })).toBe('upholstery');
    expect(finishOf({ type: 'bed', design: 'platform' })).toBe('item');
    expect(finishOf({ type: 'bed', design: 'steel' })).toBeNull();
    expect(finishOf({ type: 'chair', shell: true })).toBeNull();
  });
});
