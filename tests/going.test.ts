import { describe, expect, it } from 'vitest';
import { entryTo } from '../src/going';

const kept = { left: { tab: 'works' }, switches: new Map([['show-names', false]]), third: true };

describe('going to another floor or to the garage', () => {
  it('keeps the panel, its tab and the plan view', () => {
    for (const alike of [true, false]) expect(entryTo(kept, { view: 'plan', working: true, alike })).toMatchObject({ left: kept.left, view: 'plan' });
    for (const alike of [true, false]) expect(entryTo(kept, { view: 'dollhouse', working: false, alike })).toMatchObject({ left: kept.left, view: 'dollhouse' });
  });
  it('goes back from the whole house to the plan in building work, and to the dollhouse otherwise', () => {
    expect(entryTo(kept, { view: 'whole', working: true, alike: true }).view).toBe('plan');
    expect(entryTo(kept, { view: 'whole', working: false, alike: true }).view).toBe('dollhouse');
  });
  it('takes what is shown and walking only from floor to floor', () => {
    expect(entryTo(kept, { view: 'interior', working: false, alike: true })).toEqual({ ...kept, view: 'interior' });
    expect(entryTo(kept, { view: 'interior', working: false, alike: false })).toEqual({ left: kept.left, view: 'dollhouse' });
  });
});
