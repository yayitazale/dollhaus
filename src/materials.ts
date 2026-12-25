import * as THREE from 'three';
import type { MaterialDef, Style } from './types';

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tone = (color: string, d: number) => {
  const c = new THREE.Color(color);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h, THREE.SRGBColorSpace);
  return `#${c.setHSL(h.h, h.s, THREE.MathUtils.clamp(h.l + d, 0, 1), THREE.SRGBColorSpace).getHexString()}`;
};

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

interface Drawing {
  color: HTMLCanvasElement;
  relief: HTMLCanvasElement;
  /** Real size the texture covers, in metres */
  measurement: [number, number];
}

function stains(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number, r: () => number, strength: number) {
  for (let i = 0; i < n; i++) {
    const cx = x + r() * w;
    const cy = y + r() * h;
    const rad = (0.15 + r() * 0.5) * Math.min(w, h);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const t = r() > 0.5 ? '255,255,255' : '0,0,0';
    gr.addColorStop(0, `rgba(${t},${strength * r()})`);
    gr.addColorStop(1, `rgba(${t},0)`);
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  }
}

/** How many pieces fit in the pattern: with few the repeat shows, and with many it loses detail. Even numbers, so that staggered ones match. */
const howMany = (side: number, metres: number, max: number) => 2 * Math.round(Math.min(max, Math.max(4, metres / side)) / 2);

function pieces(d: MaterialDef, joint: number, staggered: boolean): Drawing {
  const [pw, ph] = d.piece ?? [0.6, 0.6];
  const [rows, cols] = d.type === 'brick' ? [16, 4] : [howMany(ph, 2, 16), howMany(pw, 2, 12)];
  const changes = d.variation ?? 0.03;
  const measurement: [number, number] = [pw * cols, ph * rows];
  const esc = 1024 / Math.max(...measurement);
  const [W, H] = measurement.map((m) => Math.round(m * esc));
  const a = canvas(W, H);
  const b = canvas(W, H);
  const r = random(7);
  a.g.fillStyle = d.joint ?? tone(d.color, -0.15);
  a.g.fillRect(0, 0, W, H);
  b.g.fillStyle = '#000';
  b.g.fillRect(0, 0, W, H);
  const j = Math.max(1, joint * esc);
  for (let f = 0; f < rows; f++)
    for (let c = -1; c < cols; c++) {
      const x = (c + (staggered && f % 2 ? 0.5 : 0)) * pw * esc + j / 2;
      const y = f * ph * esc + j / 2;
      const w = pw * esc - j;
      const h = ph * esc - j;
      // The piece that crosses the edge repeats the same on both sides
      const rp = random(f * 101 + ((c + cols) % cols));
      a.g.save();
      a.g.beginPath();
      a.g.rect(x, y, w, h);
      a.g.clip();
      a.g.fillStyle = tone(d.color, (rp() - 0.5) * changes);
      a.g.fillRect(x, y, w, h);
      if (d.type === 'tile') stains(a.g, x, y, w, h, 14, rp, 0.045);
      a.g.restore();
      b.g.fillStyle = `rgb(${[0, 0, 0].map(() => 215 + Math.floor(r() * 25)).join()})`;
      b.g.fillRect(x, y, w, h);
    }
  return { color: a.c, relief: b.c, measurement };
}

/** A plank or a board, with its grain along it */
function plank(a: CanvasRenderingContext2D, d: MaterialDef, [x, y, lw, lh]: number[], r: () => number, changes: number, grain: number, strength: number) {
  a.save();
  a.beginPath();
  a.rect(x, y, lw, lh);
  a.clip();
  a.fillStyle = tone(d.color, (r() - 0.5) * changes);
  a.fillRect(x, y, lw, lh);
  stains(a, x, y, lw, lh, 6, r, 0.06);
  for (let i = 0; i < grain; i++) {
    const y0 = y + r() * lh;
    const amp = r() * 5;
    const phase = r() * 6;
    a.strokeStyle = r() > 0.35 ? `rgba(58,36,18,${(0.04 + r() * 0.13) * strength})` : `rgba(255,230,195,${r() * 0.1 * strength})`;
    a.lineWidth = 0.6 + r() * 2;
    a.beginPath();
    for (let k = 0; k <= 16; k++) a.lineTo(x + (k / 16) * lw, y0 + Math.sin(phase + k * 0.45) * amp);
    a.stroke();
  }
  a.restore();
}

/** Floor of a room. Planks run as in the house unless the material says otherwise. */
export function floorOf(e: Style, id: string): MaterialDef {
  const { floor, turn } = e.rooms[id];
  const d = e.materials[floor];
  return turn && d.type === 'wood' && d.turn === undefined ? { ...d, turn } : d;
}

/** Pieces that can go in herringbone: twice as long as wide, or more */
export function elongated(d: MaterialDef) {
  const m = d.type === 'wood' ? (d.plank ?? [1.38, 0.19]) : d.type === 'tile' || d.type === 'brick' ? d.piece : undefined;
  return !!m && m[0] / m[1] > 1.99;
}

/**
 * Herringbone: each piece meets the side of the next at a right angle. It is drawn with straight pieces and `turnOf` puts it
 * at 45 degrees. The width is adjusted just enough to fit a whole number of times in the length, so the pattern matches.
 */
function herringbone(d: MaterialDef): Drawing {
  const isWood = d.type === 'wood';
  let [long, width] = (isWood ? d.plank : d.piece) ?? [1.38, 0.19];
  // Long planks are not laid in herringbone: short ones are used, as in real parquet. A tile is not cut.
  if (isWood && !d.joint) long = Math.min(long, Math.max(0.6, width * 3));
  const n = Math.round(long / width);
  width = long / n;
  const timesOver = Math.max(1, Math.round(1.2 / long));
  const side = 2 * long * timesOver;
  const L = 2048;
  const esc = L / side;
  const a = canvas(L, L);
  const b = canvas(L, L);
  const j = d.joint || !isWood ? Math.max(2, 0.004 * esc) : 1.6;
  a.g.fillStyle = d.joint ?? (isWood ? tone(d.color, -0.2) : tone(d.color, -0.15));
  a.g.fillRect(0, 0, L, L);
  b.g.fillStyle = '#000';
  b.g.fillRect(0, 0, L, L);
  const changes = d.variation ?? (isWood ? 0.08 : 0.03);
  const [w, h] = [long * esc, width * esc];
  const piece = (x: number, y: number, vertical: boolean, seed: number) => {
    const [pw, ph] = vertical ? [h, w] : [w, h];
    // The one crossing an edge repeats the same on the other side
    for (const dx of [-L, 0, L]) for (const dy of [-L, 0, L]) {
      const [px, py] = [(x % L) + dx, (y % L) + dy];
      if (px >= L || py >= L || px + pw <= 0 || py + ph <= 0) continue;
      const r = random(seed);
      const box = [j / 2, j / 2, w - j, h - j];
      for (const g of [a.g, b.g]) {
        g.save();
        g.translate(px, py);
        if (vertical) g.transform(0, 1, 1, 0, 0, 0);
      }
      if (isWood) plank(a.g, d, box, r, changes, 45, 1);
      else {
        a.g.beginPath();
        a.g.rect(box[0], box[1], box[2], box[3]);
        a.g.clip();
        a.g.fillStyle = tone(d.color, (r() - 0.5) * changes);
        a.g.fillRect(box[0], box[1], box[2], box[3]);
        stains(a.g, box[0], box[1], box[2], box[3], 14, r, 0.045);
      }
      b.g.fillStyle = '#ddd';
      b.g.fillRect(box[0], box[1], box[2], box[3]);
      a.g.restore();
      b.g.restore();
    }
  };
  for (let q = 0; q < timesOver; q++)
    for (let k = 0; k < 2 * n * timesOver; k++) {
      const [x, y] = [k * h + 2 * q * w, k * h];
      piece(x, y, false, k * 101 + q * 13 + 1);
      piece(x + w, y + h - w + L, true, k * 101 + q * 13 + 57);
    }
  return { color: a.c, relief: b.c, measurement: [side, side] };
}

/** Degrees the finished pattern is turned */
const turnOf = (d: MaterialDef) => (d.turn ?? 0) + (d.herringbone && elongated(d) ? 45 : 0);

function wood(d: MaterialDef): Drawing {
  const veneer = d.type === 'veneer';
  const [long, width] = veneer ? [2.6, 0.45] : (d.plank ?? [1.38, 0.19]);
  const rows = veneer ? 4 : 10;
  // A board has softer grain than a plank
  const strength = veneer ? 0.5 : 1;
  const changes = d.variation ?? (veneer ? 0.02 : 0.08);
  const measurement: [number, number] = [long * 2, width * rows];
  const W = 2048;
  const H = Math.round((W * measurement[1]) / measurement[0]);
  const a = canvas(W, H);
  const b = canvas(W, H);
  b.g.fillStyle = '#000';
  b.g.fillRect(0, 0, W, H);
  const lh = H / rows;
  const lw = W / 2;
  const offsets = [0, 0.37, 0.71, 0.18, 0.55, 0.88, 0.29, 0.63, 0.08, 0.46];
  for (let f = 0; f < rows; f++)
    for (let c = -1; c < 2; c++) {
      const x = (c + offsets[f]) * lw;
      const y = f * lh;
      const r = random(f * 31 + ((c + 2) % 2) * 7 + 3);
      plank(a.g, d, [x, y, lw, lh], r, changes, veneer ? 160 : 70, strength);
      if (veneer) {
        b.g.fillStyle = '#ddd';
        b.g.fillRect(x, y, lw, lh);
        continue;
      }
      a.g.strokeStyle = d.joint ?? 'rgba(40,25,14,.5)';
      a.g.lineWidth = d.joint ? 5 : 1.6;
      a.g.strokeRect(x, y, lw, lh);
      b.g.fillStyle = '#ddd';
      b.g.fillRect(x + 1, y + 1, lw - 2, lh - 2);
    }
  return { color: a.c, relief: b.c, measurement };
}

/** Exposed concrete: soft stains and, with `piece`, the marks of the formwork boards */
function concrete(d: MaterialDef): Drawing {
  const measurement: [number, number] = d.piece ? [d.piece[0] * 2, d.piece[1] * 4] : [4, 4];
  const [W, H] = [1024, Math.round((1024 * measurement[1]) / measurement[0])];
  const a = canvas(W, H);
  const b = canvas(W, H);
  const r = random(11);
  a.g.fillStyle = d.color;
  a.g.fillRect(0, 0, W, H);
  b.g.fillStyle = '#ccc';
  b.g.fillRect(0, 0, W, H);
  // Each stain repeats on the other side so that the texture matches
  for (let i = 0; i < 70; i++) {
    const [x, y, rad, k, light] = [r() * W, r() * H, (0.04 + r() * 0.16) * W, 0.03 + r() * 0.06, r() > 0.5];
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      const [cx, cy] = [x + dx, y + dy];
      if (cx + rad < 0 || cx - rad > W || cy + rad < 0 || cy - rad > H) continue;
      const t = a.g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      t.addColorStop(0, `rgba(${light ? '255,255,255' : '40,34,26'},${k})`);
      t.addColorStop(1, 'rgba(0,0,0,0)');
      a.g.fillStyle = t;
      // Only the square of the stain: filling the whole canvas for each one takes seconds
      a.g.fillRect(Math.floor(cx - rad), Math.floor(cy - rad), Math.ceil(2 * rad) + 2, Math.ceil(2 * rad) + 2);
    }
  }
  for (let i = 0; i < 2600; i++) {
    a.g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '30,28,24'},${0.05 + r() * 0.1})`;
    a.g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  if (d.piece) for (let f = 0; f < 4; f++) {
    for (const [g, c] of [[a.g, 'rgba(60,54,46,.35)'], [b.g, '#666']] as const) {
      g.fillStyle = c;
      g.fillRect(0, (f * H) / 4, W, 2.5);
      g.fillRect(((f % 2) * W) / 2 + W / 4, (f * H) / 4, 2, H / 4);
    }
  }
  return { color: a.c, relief: b.c, measurement };
}

/** Marble, granite and terrazzo: a continuous pattern and, if tiled, its joints on top */
function stones(d: MaterialDef): Drawing {
  const measurement: [number, number] = d.piece ? [d.piece[0] * 4, d.piece[1] * 4] : [2.4, 2.4];
  const [W, H] = [1024, Math.round((1024 * measurement[1]) / measurement[0])];
  const m = W / measurement[0];
  const a = canvas(W, H);
  const b = canvas(W, H);
  const r = random(17);
  const g = a.g;
  g.fillStyle = d.color;
  g.fillRect(0, 0, W, H);
  b.g.fillStyle = '#ddd';
  b.g.fillRect(0, 0, W, H);
  /** Repeats a stroke across the edges so that the pattern matches */
  const matchUp = (f: () => void) => {
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      g.save();
      g.translate(dx, dy);
      f();
      g.restore();
    }
  };
  const light = new THREE.Color(d.color).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l > 0.45;
  if (d.type === 'marble') {
    for (let i = 0; i < 26; i++) {
      const pts: [number, number][] = [[r() * W, r() * H]];
      const bearing = 0.5 + r() * 0.5;
      for (let k = 0; k < 14; k++) {
        const [x, y] = pts[k];
        pts.push([x + Math.cos(bearing) * (0.03 + r() * 0.07) * m, y + Math.sin(bearing) * (0.03 + r() * 0.07) * m + (r() - 0.5) * 0.05 * m]);
      }
      const [thick, strength] = i < 7 ? [0.012 * m, 0.13] : [0.002 * m + r(), 0.28];
      matchUp(() => {
        g.strokeStyle = light ? `rgba(110,108,106,${strength})` : `rgba(226,222,214,${strength})`;
        g.lineWidth = thick;
        g.lineJoin = 'round';
        g.filter = i < 7 ? 'blur(4px)' : 'none';
        g.beginPath();
        for (const p of pts) g.lineTo(...p);
        g.stroke();
      });
    }
  } else if (d.type === 'granite') {
    const tones = [tone(d.color, 0.12), tone(d.color, 0.22), tone(d.color, -0.1), tone(d.color, 0.05)];
    for (let i = 0; i < 26000; i++) {
      g.fillStyle = tones[Math.floor(r() * 4)];
      const l = (0.0015 + r() * 0.004) * m;
      g.fillRect(r() * W, r() * H, l, l);
    }
  } else {
    const tones = [tone(d.color, -0.35), tone(d.color, -0.2), '#a9754f', '#8c8f8a', tone(d.color, 0.1), '#c7a27c'];
    for (let i = 0; i < 1500; i++) {
      const [x, y, l, turn, color] = [r() * W, r() * H, (0.004 + r() * 0.011) * m, r() * 6.3, tones[Math.floor(r() * tones.length)]];
      const sides = Array.from({ length: 5 }, () => 0.6 + r() * 0.5);
      const nearby = x < 40 || y < 40 || x > W - 40 || y > H - 40;
      const chunk = () => {
        g.fillStyle = color;
        g.beginPath();
        sides.forEach((k, j) => g.lineTo(x + Math.cos(turn + j * 1.257) * l * k, y + Math.sin(turn + j * 1.257) * l * k));
        g.fill();
      };
      if (nearby) matchUp(chunk);
      else chunk();
    }
  }
  if (d.piece) {
    const j = Math.max(2, 0.003 * m);
    for (const [q, c] of [[a.g, d.joint ?? tone(d.color, -0.15)], [b.g, '#000']] as const) {
      q.fillStyle = c;
      for (let k = 0; k < 4; k++) {
        q.fillRect((k * W) / 4, 0, j, H);
        q.fillRect(0, (k * H) / 4, W, j);
      }
    }
  }
  return { color: a.c, relief: b.c, measurement };
}

/** Fabric and leather: a small pattern that repeats without a seam */
function textile(d: MaterialDef): Drawing {
  const leather = d.type === 'leather';
  const side = leather ? 0.6 : { linen: 0.2, wool: 0.26, boucle: 0.3, velvet: 0.5, corduroy: 0.2 }[d.weave ?? 'linen'];
  const S = 512;
  const [a, b] = [canvas(S, S), canvas(S, S)];
  const r = random(29);
  a.g.fillStyle = d.color;
  a.g.fillRect(0, 0, S, S);
  b.g.fillStyle = '#808080';
  b.g.fillRect(0, 0, S, S);
  /** Draws again on the other side what crosses an edge */
  const around = (g: CanvasRenderingContext2D, x: number, y: number, far: number, f: () => void) => {
    for (const dx of [0, x < far ? S : x > S - far ? -S : 0]) for (const dy of [0, y < far ? S : y > S - far ? -S : 0]) {
      if ((dx === 0 && x < -far) || (dy === 0 && y < -far)) continue;
      g.save();
      g.translate(x + dx, y + dy);
      f();
      g.restore();
    }
  };
  const [light, dark] = [tone(d.color, 0.07), tone(d.color, -0.09)];
  /** Soft patches: worn leather and the nap of velvet */
  const patches = (n: number, strength: number) => {
    for (let i = 0; i < n; i++) {
      const [x, y, rad, c] = [r() * S, r() * S, (0.08 + r() * 0.16) * S, r() < 0.5 ? '255,240,220' : '25,15,8'];
      const k = strength * (0.4 + r() * 0.6);
      around(a.g, x, y, rad, () => {
        const t = a.g.createRadialGradient(0, 0, 0, 0, 0, rad);
        t.addColorStop(0, `rgba(${c},${k})`);
        t.addColorStop(1, `rgba(${c},0)`);
        a.g.fillStyle = t;
        a.g.fillRect(-rad, -rad, 2 * rad, 2 * rad);
      });
    }
  };
  if (leather) {
    patches(40, 0.012 + (d.variation ?? 0) * 0.6);
    // Grain: small cells with a groove around them
    for (let i = 0; i < 5200; i++) {
      const [x, y, l, turn] = [r() * S, r() * S, 2.5 + r() * 3, r() * 3.1];
      for (const [g, c, k] of [[a.g, dark, 0.1], [b.g, '#3a3a3a', 0.55]] as const) around(g, x, y, 8, () => {
        g.globalAlpha = k;
        g.strokeStyle = c;
        g.lineWidth = 0.9;
        g.rotate(turn);
        g.beginPath();
        g.ellipse(0, 0, l, l * 0.7, 0, 0, 4.4);
        g.stroke();
      });
    }
  } else if (d.weave === 'boucle') {
    for (let i = 0; i < 4200; i++) {
      const [x, y, l, turn] = [r() * S, r() * S, 5 + r() * 6, r() * 6.3];
      const c = r() < 0.5 ? light : r() < 0.5 ? dark : d.color;
      for (const [g, k] of [[a.g, c], [b.g, c === dark ? '#4c4c4c' : '#dcdcdc']] as const) around(g, x, y, 14, () => {
        g.strokeStyle = k;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 0, l, turn, turn + 4.2);
        g.stroke();
      });
    }
  } else if (d.weave === 'corduroy') {
    const ribs = 24;
    for (const [g, top, low] of [[a.g, light, dark], [b.g, '#ffffff', '#000000']] as const)
      for (let i = 0; i < ribs; i++) {
        const w = S / ribs;
        const t = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
        t.addColorStop(0, low);
        t.addColorStop(0.5, top);
        t.addColorStop(1, low);
        g.fillStyle = t;
        g.fillRect(i * w, 0, w + 1, S);
      }
  } else if (d.weave === 'velvet') patches(40, 0.025);
  else {
    // Threads over and under; those of wool are thicker and less even
    const n = d.weave === 'wool' ? 48 : 96;
    const w = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const over = d.weave === 'wool' ? (i + j) % 4 < 2 : (i + j) % 2 === 0;
      a.g.globalAlpha = d.weave === 'wool' ? 0.08 + r() * 0.42 : 0.35 + r() * 0.5;
      // Wool mixes lighter and darker threads, so its twill shows only up close
      a.g.fillStyle = (d.weave === 'wool' && r() < 0.4 ? !over : over) ? light : dark;
      a.g.fillRect(i * w, j * w, w, w);
      b.g.fillStyle = over ? '#d0d0d0' : '#565656';
      b.g.fillRect(i * w + 0.5, j * w + 0.5, w - 1, w - 1);
    }
  }
  return { color: a.c, relief: b.c, measurement: [side, side] };
}

/** Side of the piece of carpet that repeats, in metres, and in pixels */
const [PILE_SIDE, PILE_PIXELS] = [1, 1024];
/** Height of the pile, from 0 to 1, and how much lighter or darker each tuft is, from -1 to 1. Both match across the edges. */
function pileOf(pile: NonNullable<MaterialDef['pile']>) {
  const S = PILE_PIXELS;
  const height = new Float32Array(S * S);
  const fleck = new Float32Array(S * S);
  const r = random(41);
  /** Leaves on show whatever stands highest */
  const raise = (x: number, y: number, h: number, f: number) => {
    const i = (y & (S - 1)) * S + (x & (S - 1));
    if (h <= height[i]) return;
    height[i] = h;
    fleck[i] = f;
  };
  if (pile === 'long') {
    // Loose strands lying every way, each one rising towards its tip
    for (let i = 0; i < 26000; i++) {
      const [x, y, long, top, f] = [r() * S, r() * S, 16 + r() * 20, 0.45 + r() * 0.55, r() * 2 - 1];
      let bearing = r() * 6.28;
      const bend = (r() - 0.5) * 0.09;
      let [px, py] = [x, y];
      for (let k = 0; k < long; k++) {
        px += Math.cos(bearing);
        py += Math.sin(bearing);
        bearing += bend;
        const h = top * (0.35 + (0.65 * k) / long);
        const [a, b] = [Math.floor(px), Math.floor(py)];
        raise(a, b, h, f);
        raise(a + 1, b, h * 0.85, f);
        raise(a, b + 1, h * 0.7, f);
      }
    }
    return { height, fleck };
  }
  // Tufts in rows: long ones for loops, and small and uneven when they are cut
  const [cols, rows, uneven] = { cut: [256, 256, 0.9], loop: [128, 170, 0.25], ribbed: [170, 102, 0.12] }[pile];
  const [w, h] = [S / cols, S / rows];
  const [rw, rh] = pile === 'cut' ? [w * 0.8, h * 0.8] : pile === 'loop' ? [w * 0.56, h * 0.56] : [w * 0.6, h * 0.5];
  for (let f = 0; f < rows; f++) for (let c = 0; c < cols; c++) {
    const x = (c + (pile !== 'cut' && f % 2 ? 0.5 : 0) + 0.5 + (r() - 0.5) * uneven) * w;
    const y = (f + 0.5 + (r() - 0.5) * (pile === 'ribbed' ? 0 : uneven)) * h;
    const top = pile === 'cut' ? 0.45 + r() * 0.55 : 0.85 + r() * 0.15;
    const tint = r() * 2 - 1;
    for (let b = Math.floor(y - rh); b <= y + rh; b++) for (let a = Math.floor(x - rw); a <= x + rw; a++) {
      const far = ((a + 0.5 - x) / rw) ** 2 + ((b + 0.5 - y) / rh) ** 2;
      if (far < 1) raise(a, b, top * Math.sqrt(1 - far), tint);
    }
  }
  return { height, fleck };
}
const piles = new Map<string, ReturnType<typeof pileOf>>();

/** Fitted carpet. With `piece` it comes in tiles, each a quarter turn from the next, as they are usually laid. */
function carpet(d: MaterialDef): Drawing {
  const pile = d.pile ?? 'cut';
  // Every colour of a carpet has the same pile
  if (!piles.has(pile)) piles.set(pile, pileOf(pile));
  const { height, fleck } = piles.get(pile)!;
  const measurement: [number, number] = d.piece ? [d.piece[0] * 2, d.piece[1] * 2] : [PILE_SIDE, PILE_SIDE];
  const esc = Math.min(PILE_PIXELS / PILE_SIDE, 2048 / Math.max(...measurement));
  const [W, H] = measurement.map((m) => Math.round(m * esc));
  const [a, b] = [canvas(W, H), canvas(W, H)];
  const [color, relief] = [a.g.createImageData(W, H), b.g.createImageData(W, H)];
  const base = Number.parseInt(d.color.slice(1), 16);
  const rgb = [(base >> 16) & 255, (base >> 8) & 255, base & 255];
  const average = height.reduce((s, h) => s + h, 0) / height.length;
  const depth = { cut: 0.3, loop: 0.42, ribbed: 0.5, long: 0.38 }[pile];
  const flecks = d.variation ?? { cut: 0.05, loop: 0.09, ribbed: 0.04, long: 0.04 }[pile];
  const toField = PILE_PIXELS / PILE_SIDE / esc;
  const wave = (x: number, y: number) => Math.sin(6.2832 * x + 1.7 * Math.sin(6.2832 * y)) * Math.sin(6.2832 * y + 1.3 * Math.sin(6.2832 * x) + 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const odd = !!d.piece && x < W / 2 !== y < H / 2;
    const [u, v] = [Math.floor(x * toField), Math.floor(y * toField)];
    const i = ((odd ? u : v) & (PILE_PIXELS - 1)) * PILE_PIXELS + ((odd ? v : u) & (PILE_PIXELS - 1));
    // The seam between tiles hardly shows; each way of laying them catches the light a little differently
    const seam = !!d.piece && Math.min(x % (W / 2), y % (H / 2)) < 0.002 * esc;
    const light = 1 + depth * (height[i] - average) + flecks * fleck[i] + (d.piece ? (odd ? -0.025 : 0.025) : 0.018 * wave(x / W, y / H)) - (seam ? 0.18 : 0);
    const k = (y * W + x) * 4;
    for (let q = 0; q < 3; q++) {
      color.data[k + q] = rgb[q] * light;
      relief.data[k + q] = seam ? 0 : height[i] * 255;
    }
    color.data[k + 3] = relief.data[k + 3] = 255;
  }
  a.g.putImageData(color, 0, 0);
  b.g.putImageData(relief, 0, 0);
  return { color: a.c, relief: b.c, measurement };
}

function draw(d: MaterialDef): Drawing {
  if (d.type === 'carpet') return carpet(d);
  if (d.type === 'fabric' || d.type === 'leather') return textile(d);
  if (d.herringbone && elongated(d)) return herringbone(d);
  if (d.type === 'wood' || d.type === 'veneer') return wood(d);
  if (d.type === 'concrete') return concrete(d);
  if (d.type === 'marble' || d.type === 'granite' || d.type === 'terrazzo') return stones(d);
  return d.type === 'brick' ? pieces(d, 0.012, true) : pieces(d, 0.004, !!d.staggered);
}

/** Swatch of a material to choose it: a piece `metres` wide, with its turn */
const swatches = new Map<string, string>();
/** Metres a swatch shows. The pile of a carpet is only seen up close; its tiles, from as far as the others. */
const metresOf = (d: MaterialDef) => (d.type === 'carpet' && !d.piece ? (d.pile === 'long' ? 0.35 : 0.2) : 1.6);
/** The swatch, if it has already been drawn */
export const drawnSwatch = ({ name: _, ...d }: MaterialDef, metres = metresOf(d)) => swatches.get(`${metres}${JSON.stringify(d)}`);
export function swatchOf({ name: _, ...d }: MaterialDef, metres = metresOf(d)): string {
  const k = `${metres}${JSON.stringify(d)}`;
  if (!swatches.has(k)) {
    const { c, g } = canvas(240, 150);
    g.fillStyle = d.color;
    g.fillRect(0, 0, c.width, c.height);
    if (d.type !== 'plain') {
      const { color, measurement } = draw(d);
      const p = g.createPattern(color, 'repeat')!;
      const esc = (c.width / metres) * (measurement[0] / color.width);
      p.setTransform(new DOMMatrix().rotate(-turnOf(d)).scale(esc));
      g.imageSmoothingQuality = 'high';
      g.fillStyle = p;
      g.fillRect(0, 0, c.width, c.height);
    } else if (d.metal || (d.roughness ?? 1) < 0.4) {
      const b = g.createLinearGradient(0, 0, c.width, c.height);
      [[0.2, 0], [0.45, 0.4], [0.6, 0]].forEach(([t, o]) => b.addColorStop(t, `rgba(255,255,255,${o})`));
      g.fillStyle = b;
      g.fillRect(0, 0, c.width, c.height);
    }
    swatches.set(k, c.toDataURL('image/jpeg', 0.85));
  }
  return swatches.get(k)!;
}

function texture(c: HTMLCanvasElement, measurement: [number, number], srgb: boolean, turn: number) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / measurement[0], 1 / measurement[1]);
  t.rotation = THREE.MathUtils.degToRad(turn);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const done = new Map<string, THREE.MeshStandardMaterial>();
/** Beyond this, the least recently used are released: trying colours makes many */
const MAX_DONE = 60;
/**
 * Creates the material of a style definition. The house's UVs are in metres; loose pieces take them from `projectOnto`.
 * What is clipped with the walls (`piece`) does not share material with the house.
 */
export function createMaterial({ name: _, ...d }: MaterialDef, use: 'house' | 'piece' = 'house'): THREE.MeshStandardMaterial {
  // Drawing a texture is slow: the same definition reuses the material
  const k = `${use}${JSON.stringify(d)}`;
  const m = done.get(k) ?? newMaterial(d);
  done.delete(k);
  done.set(k, m);
  if (done.size > MAX_DONE) {
    const [oldOne, q] = done.entries().next().value!;
    done.delete(oldOne);
    // If it is still seen somewhere, Three.js uploads it again by itself
    q.map?.dispose();
    q.bumpMap?.dispose();
    q.dispose();
  }
  return m;
}

const ROUGHNESS: Record<MaterialDef['type'], number> = { plain: 0.92, wood: 0.55, veneer: 0.55, tile: 0.5, brick: 0.9, concrete: 0.9, marble: 0.35, granite: 0.35, terrazzo: 0.45, fabric: 0.95, leather: 0.42, carpet: 1 };
function newMaterial(d: MaterialDef): THREE.MeshStandardMaterial {
  const finish = { roughness: d.roughness ?? ROUGHNESS[d.type], metalness: d.metal ?? 0 };
  if (d.type === 'plain') return new THREE.MeshStandardMaterial({ color: d.color, ...finish });
  const dib = draw(d);
  return new THREE.MeshStandardMaterial({
    map: texture(dib.color, dib.measurement, true, turnOf(d)),
    bumpMap: texture(dib.relief, dib.measurement, false, turnOf(d)),
    bumpScale: d.type === 'brick' ? 3 : d.type === 'carpet' ? 1.5 : 0.6,
    ...finish,
  });
}
