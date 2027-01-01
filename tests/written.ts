import { DATA } from '../src/data';
import { linkFloors } from '../src/spaces';

/** The sample home as its files write it, with its kitchen and bathroom still built in and not yet shown as pieces */
export const WRITTEN = linkFloors(structuredClone(DATA.spaces));
