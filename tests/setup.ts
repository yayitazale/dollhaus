import { LIBRARY, folderOf } from '../scripts/folders.mjs';
import { readData } from '../server/house.mjs';

// What comes inside the page in the web. The tests always use the sample house, whatever is in `my-houses`.
Object.assign(globalThis, { houseData: await readData({ house: folderOf('sample'), libraries: [LIBRARY] }) });
