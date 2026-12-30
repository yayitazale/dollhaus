import type { Mode } from './viewer';

/**
 * How another floor or another garage is entered: as the one left behind was, for the panel to go on in the same mode, tab and view.
 * `working`: with the panel open in building work, which is seen as a plan. `alike`: both are floors of the home.
 */
export function entryTo<L, K extends { left?: L }>(kept: K & { left?: L }, { view, working, alike }: { view: Mode; working: boolean; alike: boolean }) {
  const next: Mode = view !== 'whole' ? view : working ? 'plan' : 'dollhouse';
  // A garage has other things to show and to hide, and is not walked into from the home
  return alike ? { ...kept, view: next } : { left: kept.left, view: next === 'interior' ? 'dollhouse' as const : next };
}
