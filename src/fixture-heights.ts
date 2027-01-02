import { isRadiator } from './radiators';
import type { Fixture } from './types';

/** From which height to which each type of fixture reaches */
const HEIGHTS: Record<string, [number, number]> = {
  'base-units': [0, 0.88], 'wall-units': [1.4, 2.3], fridge: [0, 2.3], 'built-in-fridge': [0, 2.3], 'pantry-cupboard': [1.3, 2.4], pantry: [0, 2.3], wardrobe: [0, 2.5], 'modular-wardrobe': [0, 2.5],
  washbasin: [0.3, 0.88], toilet: [0, 0.8], bathtub: [0, 0.55], fireplace: [0, 1.3], shower: [0, 2], 'towel-rail': [0.8, 1.7], radiator: [0.15, 0.75], lattice: [0, 2.3],
  duct: [2.5, 2.85], 'light-tube': [2.75, 2.85], 'gate-motor': [2.45, 2.85], sensor: [2.79, 2.85], downpipe: [2.6, 2.85], stripes: [0, 0.004], 'charging-cable': [0.85, 1.4], 'car-charger': [1.2, 1.75], alarm: [1.85, 1.97],
  stairs: [0, 2.4], stairwell: [0, 1], steps: [0, 1],
  'door-wardrobe': [0, 2.4], 'oven-tower': [0, 2.35], 'folding-table': [0.72, 0.76], 'shelf-panel': [1.26, 1.41], washer: [0, 0.85], boiler: [1.35, 2.1], 'wall-hung-basin': [0.35, 0.86], 'wall-basin': [0.65, 0.86], 'vertical-radiator': [0.2, 2.1],
};
/** A pantry cupboard can come down to the worktop, and a radiator says how high it is */
export const fixedHeights = (q: Fixture): [number, number] => [(q.start as number | undefined) ?? HEIGHTS[q.type][0], (isRadiator(q) && (q.height as number | undefined)) || HEIGHTS[q.type][1]];
