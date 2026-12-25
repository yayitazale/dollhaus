import { t } from './i18n';
import type { Fixture } from './types';

/**
 * What a radiator looks like. `sections`: aluminium elements side by side. `panel`: ribbed steel with a grille on top. `flat`: a smooth plate.
 * `columns`: rows of tubes. `cast-iron`: the old ones, on feet. `slats`: upright bars with air between them. `horizontal`: the same, lying.
 * `convector`: a low box with a grille. A towel rail has narrow (`rungs`) or flat (`flat-rungs`) bars, or one bent tube (`bent`).
 */
export type RadiatorDesign = 'sections' | 'panel' | 'flat' | 'columns' | 'cast-iron' | 'slats' | 'horizontal' | 'convector' | 'rungs' | 'flat-rungs' | 'bent';
/** What can change in a radiator besides its place */
export type RadiatorLook = {
  design?: RadiatorDesign;
  color?: string;
  /** Height of its top above the floor */
  height?: number;
};

const FOR_HEAT: { id: RadiatorDesign; name: () => string }[] = [
  { id: 'sections', name: () => t('Aluminium sections') },
  { id: 'panel', name: () => t('Steel panel') },
  { id: 'flat', name: () => t('Smooth plate') },
  { id: 'columns', name: () => t('Tubular columns') },
  { id: 'cast-iron', name: () => t('Cast iron, on feet') },
  { id: 'slats', name: () => t('Upright bars') },
  { id: 'horizontal', name: () => t('Horizontal bars') },
  { id: 'convector', name: () => t('Convector with a grille') },
];
const FOR_TOWELS: typeof FOR_HEAT = [
  { id: 'rungs', name: () => t('Narrow bars') },
  { id: 'flat-rungs', name: () => t('Flat bars') },
  { id: 'bent', name: () => t('One bent tube') },
];

type Named = Pick<Fixture, 'type'>;
export const isRadiator = (q: Named) => q.type === 'radiator' || q.type === 'vertical-radiator' || q.type === 'towel-rail';
export const radiatorDesigns = (q: Named) => (q.type === 'towel-rail' ? FOR_TOWELS : isRadiator(q) ? FOR_HEAT : []);
/** The one it has or, if it says none, the first of its kind */
export const radiatorDesign = (q: Named & { design?: unknown }): RadiatorDesign => (radiatorDesigns(q).find((d) => d.id === q.design) ?? radiatorDesigns(q)[0]).id;
export const RADIATOR_WHITE = '#f2f2ef';

/** Between which measurements a radiator can change: its width and its height */
export const radiatorLimits = (q: Named): [[number, number], [number, number]] => (q.type === 'towel-rail' ? [[0.3, 0.9], [0.4, 1.6]] : [[0.3, 2.5], [0.15, 2.1]]);

/** What a saved design changes in a radiator, without what makes no sense */
export function cleanRadiator(q: Named, x: RadiatorLook): RadiatorLook {
  return {
    ...(radiatorDesigns(q).some((d) => d.id === x.design) && { design: x.design }),
    ...(typeof x.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) && { color: x.color }),
    ...(typeof x.height === 'number' && Number.isFinite(x.height) && { height: x.height }),
  };
}
