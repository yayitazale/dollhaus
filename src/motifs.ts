/** Paints a picture on a canvas of W by H that already has its first colour as background */
export type Motif = (g: CanvasRenderingContext2D, W: number, H: number, c: string[]) => void;

const TAU = Math.PI * 2;
const disc = (g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, from = 0, to = TAU) => {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, r, from, to);
  g.fill();
};
const shape = (g: CanvasRenderingContext2D, color: string, points: [number, number][]) => {
  g.fillStyle = color;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.fill();
};

/** Geometric prints of our own, made only of circles, squares, triangles and lines */
export const GEOMETRIC: Record<string, Motif> = {
  /** Tiles with a quarter of a circle, each turned its own way */
  quarters(g, W, H, c) {
    const s = W / 5;
    const rows = Math.max(1, Math.round((H * 0.86) / s));
    const top = (H - rows * s) / 2;
    const turns = [0, 2, 1, 3, 3, 1, 0, 2, 1, 2, 3, 0, 2, 0];
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < 4; k++) {
        const n = i * 4 + k;
        const [x, y] = [s / 2 + k * s, top + i * s];
        const back = (n * 3 + i) % 5;
        if (back < 4) shape(g, c[1 + back], [[x, y], [x + s, y], [x + s, y + s], [x, y + s]]);
        const q = turns[n % turns.length];
        const front = c[1 + ((back + 1 + (n % 3)) % 4)];
        disc(g, back === 4 ? c[1 + (n % 4)] : front === c[1 + back] ? c[0] : front, x + (q === 1 || q === 2 ? s : 0), y + (q > 1 ? s : 0), s, (q * Math.PI) / 2, ((q + 1) * Math.PI) / 2);
      }
  },
  /** A disc at the top of a stair */
  steps(g, W, H, c) {
    const n = 6;
    const [x0, w] = [W * 0.12, (W * 0.76) / n];
    for (let i = 0; i < n; i++) {
      g.fillStyle = c[1 + (i % 2)];
      g.fillRect(x0 + i * w, H * (0.84 - 0.075 * (i + 1)), w + 0.5, H * 0.075 * (i + 1));
    }
    disc(g, c[3], W * 0.36, H * 0.3, W * 0.2);
    g.fillStyle = c[4];
    g.fillRect(x0, H * 0.84, W * 0.76, H * 0.02);
  },
  /** Rings cut in two halves that do not match */
  rings(g, W, H, c) {
    const slip = W * 0.07;
    for (const s of [0, 1])
      for (let i = 0; i < 5; i++) disc(g, i === 4 ? c[4] : c[(i + s) % 2 ? 1 : 2 + s], W / 2, H / 2 + (s ? slip : -slip), W * (0.4 - i * 0.075), Math.PI / 2 + s * Math.PI, (Math.PI * 3) / 2 + s * Math.PI);
    g.fillStyle = c[4];
    g.fillRect(W / 2 - W * 0.006, H * 0.08, W * 0.012, H * 0.84);
  },
  /** A triangle, a disc and a square in balance on a leaning line */
  balance(g, W, H, c) {
    const y = (x: number) => H * (0.66 - 0.12 * (x - 0.5));
    disc(g, c[1], W * 0.68, y(0.68) - W * 0.17, W * 0.165);
    shape(g, c[2], [[W * 0.16, y(0.16)], [W * 0.46, y(0.46)], [W * 0.31, y(0.31) - W * 0.34]]);
    shape(g, c[4], [[W * 0.08, y(0.08)], [W * 0.92, y(0.92)], [W * 0.92, y(0.92) + H * 0.014], [W * 0.08, y(0.08) + H * 0.014]]);
    shape(g, c[3], [[W * 0.42, H * 0.88], [W * 0.58, H * 0.88], [W * 0.5, y(0.5) + H * 0.02]]);
    const [x, top, a] = [W * 0.31, H * 0.16, W * 0.12];
    shape(g, c[3], [[x - a, top], [x + a, top], [x + a, top + 2 * a], [x - a, top + 2 * a]]);
    disc(g, c[0], x, top + a, a * 0.62);
  },
  /** Bars of several heights that end in half a circle, up or down */
  bars(g, W, H, c) {
    const n = 5;
    const w = (W * 0.8) / n;
    [[0.3, 0.86], [0.14, 0.6], [0.42, 0.9], [0.22, 0.74], [0.12, 0.5]].forEach(([a, b], i) => {
      const x = W * 0.1 + i * w;
      g.fillStyle = c[1 + (i % 4)];
      g.fillRect(x, H * a, w + 0.5, H * (b - a));
      disc(g, c[1 + (i % 4)], x + w / 2, H * (i % 2 ? b : a), w / 2 + 0.25, i % 2 ? 0 : Math.PI, i % 2 ? Math.PI : TAU);
      disc(g, c[1 + ((i + 2) % 4)], x + w / 2, H * (i % 2 ? b : a), w * 0.22);
    });
  },
  /** Sails that let each other show through, over a few fine lines */
  sails(g, W, H, c) {
    g.strokeStyle = c[4];
    g.lineWidth = Math.max(1, W * 0.005);
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.moveTo(W * 0.1, H * (0.8 + i * 0.014));
      g.lineTo(W * 0.9, H * (0.8 + i * 0.014));
      g.stroke();
    }
    g.globalAlpha = 0.86;
    shape(g, c[1], [[W * 0.46, H * 0.12], [W * 0.46, H * 0.76], [W * 0.12, H * 0.76]]);
    shape(g, c[2], [[W * 0.52, H * 0.24], [W * 0.88, H * 0.76], [W * 0.3, H * 0.76]]);
    shape(g, c[3], [[W * 0.62, H * 0.42], [W * 0.8, H * 0.76], [W * 0.2, H * 0.76]]);
    g.globalAlpha = 1;
    disc(g, c[2], W * 0.74, H * 0.18, W * 0.075);
  },
};

/** What is woven into the rugs with a `design`, on their main colour. W is their width. */
export const RUG_DESIGNS: Record<string, Motif> = {
  /** Blocks and stripes, like a sampler of weaves */
  blocks(g, W, H, c) {
    const at = (color: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = color;
      g.fillRect(W * x, H * y, W * w, H * h);
    };
    at(c[1], 0.06, 0.09, 0.3, 0.36);
    at(c[2], 0.36, 0.09, 0.17, 0.2);
    at(c[3], 0.53, 0.09, 0.41, 0.2);
    at(c[4], 0.36, 0.29, 0.17, 0.16);
    at(c[2], 0.06, 0.45, 0.13, 0.46);
    at(c[4], 0.19, 0.67, 0.34, 0.24);
    at(c[1], 0.74, 0.55, 0.2, 0.36);
    at(c[3], 0.53, 0.73, 0.21, 0.18);
    for (let i = 0; i < 6; i++) at(c[1], 0.57 + i * 0.027, 0.36, 0.012, 0.3);
    for (let i = 0; i < 5; i++) at(c[4], 0.22, 0.49 + i * 0.034, 0.28, 0.014);
  },
  /** Two frames */
  border(g, W, H, c) {
    const e = Math.min(W, H);
    const frame = (color: string, inset: number, thick: number) => {
      g.strokeStyle = color;
      g.lineWidth = e * thick;
      g.strokeRect(e * inset, e * inset, W - 2 * e * inset, H - 2 * e * inset);
    };
    frame(c[1], 0.09, 0.05);
    frame(c[2], 0.155, 0.014);
  },
  /** Half circles that meet back to back, in rows */
  arches(g, W, H, c) {
    const rows = Math.max(2, Math.round(H / (W / 5)));
    const [s, h] = [W / 5, H / rows];
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < 5; k++)
        for (let r = 0; r < 3; r++) {
          g.fillStyle = r === 1 ? c[0] : c[1 + ((i + Math.abs(k - 2) + r) % (c.length - 1))];
          g.beginPath();
          g.ellipse((k + 0.5) * s, (i + 1) * h, s * (0.46 - r * 0.14), h * (0.92 - r * 0.28), 0, Math.PI, TAU);
          g.fill();
        }
  },
};
