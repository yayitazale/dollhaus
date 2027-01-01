/** Line icons on a grid of 24 */
const T: Record<string, string> = {
  car: 'M2.5 16.5v-3.2q0-1.3 1.4-1.5L6.5 11l2.2-3.1q.6-.9 1.7-.9h3.4q1 0 1.7.7l3 3.4 1.8.4q1.2.3 1.2 1.6v3.300M9.500 16.500h5M2.500 16.500h2M19.500 16.500h2M12 7v4M6.500 11h12M4.700 16.500a2.300 2.300 0 1 0 4.600 0a2.300 2.300 0 1 0-4.600 0M14.700 16.500a2.300 2.300 0 1 0 4.600 0a2.300 2.300 0 1 0-4.600 0',
  /** The logo, in line: the home page */
  start: 'M5 4h7a8 8 0 0 1 0 16H5zM12 4v16M5 12h15',
  house: 'M4 11 12 4l8 7v9H4zM10 20v-6h4v6',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  bucket: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  plan: 'M4 4h16v16H4zM4 11h7V4M11 15v5M15 11h5',
  size: 'M4 12h16M4 8v8M20 8v8',
  sizes: 'M4 7h16M4 4v6M10 4v6M20 4v6M4 17h16M4 14v6M20 14v6',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  mark: 'M6.5 4h11v16L12 16l-5.5 4z',
  more: 'M5.5 12h.01M5.5 11.99v.02M12 12h.01M12 11.99v.02M18.5 12h.01M18.5 11.99v.02',
  sofa: 'M6 11V7.5A2.5 2.5 0 0 1 8.5 5h7A2.5 2.5 0 0 1 18 7.5V11M3 12.5a2 2 0 0 1 4 0V14h10v-1.5a2 2 0 0 1 4 0V18H3zM6 18v2M18 18v2',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  bulb: 'M9 17.5h6M10 20.5h4M12 3a6 6 0 0 0-3.6 10.8c.6.5.9 1.2.9 2v.2h5.4v-.2c0-.8.3-1.5.9-2A6 6 0 0 0 12 3z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  'to-left': 'M20 12H4M10 6l-6 6 6 6',
  'to-right': 'M4 12h16M14 6l6 6-6 6',
  'to-top': 'M12 20V4M6 10l6-6 6 6',
  'to-bottom': 'M12 4v16M6 14l6 6 6-6',
  recenter: 'M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM12 11v2M11 12h2M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21',
  compare: 'M12 3v18M9 6H4v12h5M15 6h5v12h-5',
  undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3',
  redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3',
  close: 'M6 6l12 12M18 6 6 18',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  left: 'M15 5l-7 7 7 7',
  back: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5',
  pointer: 'M6 4l12 8-5.5 1.2L9.5 19z',
  straight: 'M5 19 19 5M3 17l4 4M17 3l4 4',
  curve: 'M4 19C4 10 10 4 19 4M2 19h4M19 2v4',
  limit: 'M4 20l2.5-2.5M9 15l2.5-2.5M14 10l2.5-2.5M19 5l1-1',
  split: 'M2.5 12H9M15 12h6.5M9 7v10M15 7v10',
  branch: 'M4 19h16M12 19V5M8.5 8.5 12 5l3.5 3.5',
  both: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4',
  'both-down': 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4',
  wall: 'M3.5 6h17v12h-17zM3.5 12h17M9 6v6M15 12v6',
  door: 'M6 20V4h12v16M3.5 20h17M14.5 12h.01',
  complete: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z',
  low: 'M14 3H6v18h12V7zM14 3v4h4M12 10.5V17M9.5 14.5 12 17l2.5-2.5',
  up: 'M14 3H6v18h12V7zM14 3v4h4M12 17v-6.5M9.5 13 12 10.5l2.5 2.5',
  book: 'M12 6.5C10 5 7 4.5 3.5 4.5v13.5C7 18 10 18.5 12 20c2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
  keyboard: 'M3 6h18v12H3zM7 10h.01M10.5 10h.01M14 10h.01M17 10h.01M8 14h8',
  ticks: 'M3.5 7l2 2 3.5-4M12.5 7h8M3.5 16l2 2 3.5-4M12.5 16h8',
  layers: 'M12 4l8.5 4.5L12 13 3.5 8.5zM4 13l8 4.5 8-4.5',
  apart: 'M4 10h16M4 14h16M12 7V2.5M9.5 5 12 2.5 14.5 5M12 17v4.5M9.5 19l2.5 2.5 2.5-2.5',
  roof: 'M2.5 13 12 5l9.5 8M5.5 14.5V20h13v-5.5M9 7.5V5H6.5v4.6',
  picture: 'M4 4h16v16H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M14.5 8.5h.01',
  images: 'M8 4h12v12H8zM4 8v12h12M8 13l3.5-3.5 3 3 2-2L20 14',
  slider: 'M12 3v18M8.5 8.5 5 12l3.5 3.5M15.5 8.5 19 12l-3.5 3.5',
  two: 'M4 5h7v14H4zM13 5h7v14h-7z',
  steps: 'M8.5 4.5c1.7 0 2.4 2 2.1 4.2-.2 1.6-.9 2.8-2.2 2.8S6 10 6 8s.8-3.500 2.500-3.500zM6.500 13.500h3.600c.3 1.600-.3 2.700-1.700 2.700s-2.100-1.100-1.900-2.700zM15.600 8.500c1.700 0 2.500 1.600 2.500 3.500s-1.100 3.500-2.400 3.500-2-1.200-2.200-2.800c-.3-2.200.4-4.200 2.100-4.200zM14 17.500h3.600c.2 1.600-.5 2.700-1.900 2.700s-2-1.100-1.700-2.700z',
  person: 'M12 3a1.900 1.900 0 1 0 0 3.800A1.900 1.900 0 0 0 12 3zM5 9.200l7 .8 7-.8M12 10v4.500M12 14.500 9 21M12 14.500l3 6.500',
  key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12.200 19.500 3.700M16 7.200l3 3M13.500 9.700l2 2',
  'eye-off': 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM4.5 4.5l15 15',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
  unlock: 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 6.8-1.2M12 14.5v2',
  window: 'M5 4h14v16H5zM12 4v16M5 12h14',
  radiator: 'M5 6v12M9.7 6v12M14.3 6v12M19 6v12M5 8.5h14M5 15.5h14',
  unit: 'M5 4h14v16H5zM5 12h14M11 8h2M11 16h2',
  below: 'M7 10l5 5 5-5',
  works: 'M13.500 3.500l7 7-2.500 2.500-2-2L7 20l-3-3 9-9-2-2zM13 8l3 3',
  socket: 'M4.500 4.500h15v15h-15zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10.500 12h.01M13.500 12h.01',
  pencil: 'M4.5 19.5l1-4.2L16 4.8l3.2 3.2L8.7 18.5zM13.8 7l3.2 3.2',
};

export function icon(name: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('icon', `i-${name}`);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', T[name]);
  s.append(p);
  return s;
}
/** Replaces each <i data-i="name"> with its icon */
export function putIcons() {
  for (const e of document.querySelectorAll<HTMLElement>('i[data-i]')) e.replaceWith(icon(e.dataset.i!));
}
