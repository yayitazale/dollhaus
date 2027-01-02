import { exterior, metres } from './dimensions';
import { envelope, inside } from './geometry';
import { t } from './i18n';
import { area, IMPERIAL } from './units';
import type { Home, Point, Rect, Zone } from './types';

/** Where each point of the home falls in a picture of it, in pixels */
export type Projection = (x: number, y: number, z: number) => Point;

/** Below this part of the rectangle around it, the width and length of a room would say it is much bigger than it is */
const FILLS = 0.75;

/** A room, as the simple plan says it: its width and length are those of the whole of it. A very bent one, such as a hall in an L, only has its area. */
export interface RoomSize {
  name: string;
  size: string | null;
  area: string;
}
export const roomSize = (z: Zone): RoomSize => {
  const [x0, z0, x1, z1] = envelope(z.polygon);
  const bent = z.surface < FILLS * (x1 - x0) * (z1 - z0);
  return { name: z.name, size: z.shared || bent ? null : `${metres(x1 - x0)} × ${metres(z1 - z0)}`, area: area(z.surface, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) };
};

/** From a point of a room to the nearest of its sides */
const clear = ([x, z]: Point, p: Point[]) => Math.min(...p.map(([ax, az], i) => {
  const [bx, bz] = p[(i + 1) % p.length];
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
}));

/** Where the label of a room goes: where its name goes, unless that falls outside it or against a side, as in a room in an L */
export const labelSpot = (z: Zone, wanted: Point): Point => {
  if (inside(wanted, z.polygon) && clear(wanted, z.polygon) >= 0.5) return wanted;
  const [x0, z0, x1, z1] = envelope(z.polygon);
  let [found, most] = [wanted, -Infinity];
  for (let x = x0 + 0.1; x < x1; x += 0.1)
    for (let y = z0 + 0.1; y < z1; y += 0.1) {
      if (!inside([x, y], z.polygon)) continue;
      // As clear of the sides as can be, and then as near as can be to where it was wanted
      const score = Math.min(clear([x, y], z.polygon), 0.8) - Math.hypot(x - wanted[0], y - wanted[1]) * 0.02;
      if (score > most) [found, most] = [[x, y], score];
    }
  return found;
};

/** What is written over the picture, in its pixels */
export interface Sizes {
  /** What is drawn of the picture: the home, without what surrounds it */
  home: Rect;
  rooms: (RoomSize & { at: Point; room: Point })[];
  /** The outside of the home: its width above and its length on the left */
  width: { from: Point; to: Point; text: string };
  length: { from: Point; to: Point; text: string };
}

export function sizesOn(at: Projection, top: number, v: Home, zones: Zone[], center: (z: Zone) => Point): Sizes {
  const around = [...v.framing.outline, ...zones.flatMap((z) => z.polygon)];
  const [x0, z0, x1, z1] = exterior(v);
  return {
    home: envelope(around.flatMap(([x, z]) => [at(x, 0, z), at(x, top, z)])),
    rooms: zones.map((z) => {
      const [a, b, c, d] = envelope(z.polygon);
      const [x, y] = labelSpot(z, center(z));
      return { ...roomSize(z), at: at(x, 0, y), room: [at(c, 0, y)[0] - at(a, 0, y)[0], at(x, 0, d)[1] - at(x, 0, b)[1]] };
    }),
    width: { from: at(x0, top, z0), to: at(x1, top, z0), text: metres(x1 - x0) },
    length: { from: at(x0, top, z1), to: at(x0, top, z0), text: metres(z1 - z0) },
  };
}

const INK = '#2a1a2e';
const FONT = 'Jost, system-ui, sans-serif';

/** The picture of the home from above on a white sheet, with its sizes */
export async function drawSizes(picture: Blob, s: Sizes): Promise<Blob | null> {
  await document.fonts.ready;
  const image = await createImageBitmap(picture);
  const [x0, y0, x1, y1] = [Math.max(0, Math.floor(s.home[0])), Math.max(0, Math.floor(s.home[1])), Math.min(image.width, Math.ceil(s.home[2])), Math.min(image.height, Math.ceil(s.home[3]))];
  /** Everything is sized by the home, so that it reads the same whatever its shape */
  const u = Math.max(x1 - x0, y1 - y0) / 100;
  const [left, above, right, below] = [7 * u, 7 * u, 2 * u, 5 * u];
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round(x1 - x0 + left + right), Math.round(y1 - y0 + above + below)];
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(image, x0, y0, x1 - x0, y1 - y0, left, above, x1 - x0, y1 - y0);
  image.close();
  const moved = ([x, y]: Point): Point => [x - x0 + left, y - y0 + above];
  const line = (a: Point, b: Point, colour: string, thick: number) => {
    g.strokeStyle = colour;
    g.lineWidth = thick;
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    g.stroke();
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // The outside, above and on the left of everything that is drawn
  for (const [d, upright] of [[s.width, false], [s.length, true]] as const) {
    const [a, b] = [moved(d.from), moved(d.to)];
    const out = 3 * u;
    const [p, q]: Point[] = upright ? [[out, a[1]], [out, b[1]]] : [[a[0], out], [b[0], out]];
    line(a, p, '#cfcbd2', u * 0.12);
    line(b, q, '#cfcbd2', u * 0.12);
    line(p, q, INK, u * 0.18);
    for (const [x, y] of [p, q]) line([x - u * 0.7, y + u * 0.7], [x + u * 0.7, y - u * 0.7], INK, u * 0.25);
    g.save();
    g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    if (upright) g.rotate(-Math.PI / 2);
    g.font = `500 ${1.8 * u}px ${FONT}`;
    g.fillStyle = INK;
    g.fillText(d.text, 0, -1.4 * u);
    g.restore();
  }

  // Each room, on a label that reads over any floor and in any light
  for (const r of s.rooms) {
    const lines = [{ text: r.name, size: 1.7, weight: 600 }, ...(r.size ? [{ text: r.size, size: 1.5, weight: 400 }] : []), { text: r.area, size: 1.3, weight: 400 }];
    const wide = Math.max(...lines.map((l) => {
      g.font = `${l.weight} ${l.size * u}px ${FONT}`;
      return g.measureText(l.text).width;
    })) + 1.6 * u;
    const tall = lines.reduce((n, l) => n + l.size * 1.25 * u, 0) + u;
    // Smaller in a small room, but never too small to be read
    const k = Math.max(0.6, Math.min(1, (r.room[0] * 0.92) / wide, (r.room[1] * 0.92) / tall));
    const [x, y] = moved(r.at);
    g.fillStyle = 'rgba(255, 255, 255, 0.9)';
    g.beginPath();
    g.roundRect(x - (wide * k) / 2, y - (tall * k) / 2, wide * k, tall * k, 0.8 * u * k);
    g.fill();
    g.fillStyle = INK;
    let height = y - (tall * k) / 2 + 0.5 * u * k;
    for (const l of lines) {
      const step = l.size * 1.25 * u * k;
      g.font = `${l.weight} ${l.size * u * k}px ${FONT}`;
      g.fillText(l.text, x, height + step / 2);
      height += step;
    }
  }

  g.textAlign = 'left';
  g.font = `400 ${1.3 * u}px ${FONT}`;
  g.fillStyle = '#6c6070';
  g.fillText(IMPERIAL ? t('Approximate sizes, in feet and inches.') : t('Approximate sizes, in metres.'), left, c.height - 2.2 * u);
  return new Promise((ready) => c.toBlob(ready, 'image/jpeg', 0.92));
}
