import type { Furniture, Rect } from './types';

/** What showers, screens and baths take up in plan, for whatever size they have. Everything in the coordinates of the piece. */

/** Thickness of a screen, with its profiles */
export const SCREEN = 0.04;
/** Radius of the round corner of a shower that has one */
export const cornerRadius = (w: number, d: number) => Math.max(0.2, Math.min(0.55, Math.min(w, d) - 0.3));
/** The same for a corner bath, which is nearly a quarter of a circle */
export const bathRadius = (w: number, d: number) => Math.min(w, d) - 0.3;
/** Pieces a round corner is divided in */
const STEPS = 6;

/** What is under a round corner, at (w, d), as rectangles */
function rounded(w: number, d: number, r: number): Rect[] {
  const strips = Array.from({ length: STEPS }, (_, i): Rect => {
    const [a, b] = [i, i + 1].map((k) => d - r + (r * k) / STEPS);
    return [0, a, w - r + Math.sqrt(Math.max(0, r * r - (a - d + r) ** 2)), b];
  });
  return [[0, 0, w, d - r], ...strips];
}
/** A thin line that follows it, between two angles of its quarter, from the front to the right */
function arc(w: number, d: number, r: number, from = 0, to = 1): Rect[] {
  const at = (k: number): [number, number] => [w - r + r * Math.sin((k * Math.PI) / 2), d - r + r * Math.cos((k * Math.PI) / 2)];
  return Array.from({ length: STEPS }, (_, i): Rect => {
    const [[x0, z1], [x1, z0]] = [i, i + 1].map((k) => at(from + ((to - from) * k) / STEPS)) as [[number, number], [number, number]];
    return [Math.min(x0, x1 - SCREEN), Math.min(z0, z1 - SCREEN), x1, z1];
  });
}

/** The real plan of a piece of the bathroom. Nothing if it is the rectangle of its size. */
export function wetFootprint(m: Pick<Furniture, 'type' | 'size'> & { design?: unknown }): Rect[] | undefined {
  const [w, d] = m.size;
  switch (`${m.type}:${m.design}`) {
    case 'shower-tray:quadrant': return rounded(w, d, cornerRadius(w, d));
    case 'bathtub:corner': return rounded(w, d, bathRadius(w, d));
    case 'shower-screen:corner':
    case 'shower-curtain:corner': return [[0, d - SCREEN, w, d], [w - SCREEN, 0, w, d - SCREEN]];
    case 'shower-screen:sides': return [[0, d - SCREEN, w, d], [0, 0, SCREEN, d - SCREEN], [w - SCREEN, 0, w, d - SCREEN]];
    case 'shower-screen:quadrant': {
      const r = cornerRadius(w, d);
      return [[0, d - SCREEN, w - r, d], ...arc(w, d, r), [w - SCREEN, 0, w, d - r]];
    }
    // The head is up in the air: only the pipe takes room
    case 'shower-fitting:column':
    case 'shower-fitting:concealed': return [[0, 0, w, 0.1]];
    // Its spout goes over the bath
    case 'bath-filler:undefined': return [[0, 0, w, 0.12]];
    default: return undefined;
  }
}

/** The part of a shower one does not walk through: neither its doors nor a curtain */
export function wetBarrier(m: Pick<Furniture, 'type' | 'size'> & { design?: unknown }): Rect[] | undefined {
  const [w, d] = m.size;
  if (m.type === 'shower-curtain') return [];
  switch (`${m.type}:${m.design}`) {
    case 'shower-screen:hinged': return hingedPane(w) ? [[w - hingedPane(w), 0, w, d]] : [];
    case 'shower-screen:sliding': return [[0, 0, w / 2, d]];
    case 'shower-screen:corner': return [[0, d - SCREEN, w / 2, d], [w - SCREEN, 0, w, d / 2]];
    case 'shower-screen:sides': return [[0, d - SCREEN, w / 2, d], [0, 0, SCREEN, d - SCREEN], [w - SCREEN, 0, w, d - SCREEN]];
    case 'shower-screen:quadrant': {
      const r = cornerRadius(w, d);
      return [[0, d - SCREEN, w - r, d], ...arc(w, d, r, 0, 0.25), ...arc(w, d, r, 0.75, 1), [w - SCREEN, 0, w, d - r]];
    }
    default: return undefined;
  }
}
/** Fixed glass beside a hinged door, which is not made wider than 70 cm */
export const hingedPane = (w: number) => (w > 0.82 ? w - 0.7 : 0);
