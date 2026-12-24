// An empty home, as the builders leave it: everything in the colour of cement. The server uses it for a home that still has no finishes,
// and the web for the design with nothing in it. It has no dependencies because both read it.

/**
 * @param {string[]} inside ids of the rooms
 * @param {string[]} outside ids of the terraces, which only have a floor
 * @returns {import('../src/types').Style}
 */
export const bareStyle = (inside, outside) => ({
  id: 'current',
  name: '',
  materials: {
    '~cement': { type: 'plain', color: '#a3a099', roughness: 0.95 },
    '~cement-floor': { type: 'concrete', color: '#b0ada6', roughness: 0.95 },
  },
  joinery: { doors: '#96938c', windows: '#85827c', skirting: '#a3a099' },
  facade: '~cement',
  rooms: Object.fromEntries([
    ...inside.map((id) => [id, { floor: '~cement-floor', wall: '~cement', ceiling: '~cement', worktop: '~cement', fronts: '~cement' }]),
    ...outside.map((id) => [id, { floor: '~cement-floor' }]),
  ]),
});
