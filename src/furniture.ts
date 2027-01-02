import * as THREE from 'three';
import { urlOf } from './own-images';
import { COOKERS, HOBS, REFRIGERATORS, canIntegrate, dishwasher, integrated, islandHood, ovenUnit, wallHood } from './appliances';
import { BEDS, NIGHTSTANDS, wallNightstand } from './bedroom';
import { BARS } from './kitchen-bar';
import { CHAIRS, TABLES, barStool, pedestal } from './dining';
import { COTS, changingUnit, playSet, toyChest, toyCupboard } from './children';
import { COMPUTERS, MONITORS, ceilingAntenna, ceilingCamera, keyboard, nas, networkRack, printer, tableAntenna, tableCamera, wallAntenna, wallCamera, wifiRouter } from './computing';
import { ELECTRICS } from './electrics';
import { curtain } from './curtains';
import { reface } from './finish';
import { M, Piece, type Dressed } from './fixtures';
import { projectOnto } from './project-uv';
import { CONSOLES, SPEAKERS, TELEVISIONS, projectionScreen, projector, turntable, wallSpeaker } from './media';
import { boxes, drawer, hollow, shelved } from './inside';
import { canvasBasket, clothesHorse, dryer, ironingBoard, laundryTower, robotVacuum, stickVacuum, topLoader, washingMachine } from './laundry';
import { airFryer, blender, espressoMachine, filterCoffee, juicer, kettle, microwave, microwaveUnit, miniOven, portableHob, slotToaster, standMixer } from './small-appliances';
import { airPurifier, ceilingFan, consoleAc, dehumidifier, electricRadiator, outdoorUnit, portableAc, split, standingFan, tableFan } from './climate';
import { MICROCARS } from './microcars';
import { GEOMETRIC, RUG_DESIGNS, type Motif } from './motifs';
import { bordersOf, FRAME, leanOf, MOUNT, THICK } from './pictures';
import { isFlush } from './fitting';
import { MOTORBIKES } from './motorbikes';
import { FITTED, stone, shellChair } from './fitted-furniture';
import { FLOOR_LAMPS, PENDANTS, TABLE_LAMPS } from './lamps';
import { MODELS } from './models';
import { DESKS, DRAWER_UNITS, WORK_CHAIRS } from './office';
import { LOUNGERS, OUTDOOR_CHAIRS, bistroTable, outdoorArmchair, outdoorLowTable, outdoorTable } from './outdoor';
import { gloss, cache, drawing, mat } from './paint';
import { SOFAS, sofaModule } from './sofas';
import { fittedWardrobe } from './fitted-wardrobes';
import { drawInside, drawUnder, insideOf, ledFor } from './leds';
import { KITCHEN_BASES, KITCHEN_TALLS, KITCHEN_WALLS, kitchenTrolley, boiler, foldingTable, insetSink, shelfPanel, splashback } from './kitchen-units';
import { BATHTUBS, BIDETS, TOILETS, canBeLikeWall, dressAsWall, type WallFinish } from './sanitary';
import { SHOWER_CURTAINS, SHOWER_FITTINGS, SHOWER_SCREENS, SHOWER_TRAYS, bathFiller } from './showers';
import { BATHROOM_CABINETS, BATHROOM_MIRRORS, VANITIES, WALL_VANITIES, laundryBasket, mirrorCabinet, overToilet, towelLadder, wallBasin, wallBathroomCabinet } from './bathroom';
import { BOOKCASES, COAT_RACKS, DRESSERS, GLASS_CABINETS, SIDEBOARDS, TV_UNITS, WARDROBES } from './cabinets';
import { WORKSHOP } from './workshop';
import { shaped } from './shaped';
import type { Layout, Furniture } from './types';
import { VEHICLES } from './vehicles';

/** Corduroy: fine ribs as relief */
let canale: THREE.Texture | null = null;
function corduroy(color: string) {
  const k = `${color}|corduroy`;
  if (!cache.has(k)) {
    canale ??= drawing(64, 8, (g) => {
      for (let x = 0; x < 64; x++) {
        const v = Math.round(120 + 110 * Math.sin((x / 64) * Math.PI * 8));
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, 0, 1, 8);
      }
    });
    canale.colorSpace = THREE.NoColorSpace;
    canale.wrapS = canale.wrapT = THREE.RepeatWrapping;
    canale.repeat.set(18, 1);
    cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.95, bumpMap: canale, bumpScale: 0.7 }));
  }
  return cache.get(k)!;
}

/** Signals that a print has finished loading and has to be repainted */
export const prints = { onLoad: () => {} };

/** Original drawings for the pictures, in proportion to the size of the canvas */
const MOTIFS: Record<string, Motif> = {
  ...GEOMETRIC,
  /** Nothing yet, for an empty frame */
  blank() {},
  fields(g, W, H, c) {
    g.filter = 'blur(7px)';
    g.fillStyle = c[1];
    g.fillRect(W * 0.1, H * 0.08, W * 0.8, H * 0.52);
    g.fillStyle = c[2];
    g.fillRect(W * 0.1, H * 0.68, W * 0.8, H * 0.22);
    g.filter = 'none';
  },
  moon(g, W, H, c) {
    disc(g, W / 2, H * 0.48, W * 0.29, c[1]);
  },
  hills(g, W, H, c) {
    disc(g, W * 0.68, H * 0.24, W * 0.13, c[1]);
    [0.42, 0.56, 0.72].forEach((base, i) => {
      g.fillStyle = c[2 + i];
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) g.lineTo(x, H * (base + 0.07 * Math.sin((x / W) * (3 + i) + i * 2.1)));
      g.lineTo(W, H);
      g.fill();
    });
  },
  mist(g, W, H, c) {
    // Hills that darken as they get closer
    [0.3, 0.45, 0.62].forEach((base, i) => {
      const summit = (x: number) => H * (base + 0.06 * Math.sin((x / W) * 5 + i * 2.4) + 0.025 * Math.sin((x / W) * 17 + i));
      const f = g.createLinearGradient(0, H * (base - 0.08), 0, H * (base + 0.35));
      f.addColorStop(0, c[1 + i]);
      f.addColorStop(1, c[Math.min(2 + i, 3)]);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) g.lineTo(x, summit(x));
      g.lineTo(W, H);
      g.fill();
    });
  },
  arches(g, W, H, c) {
    for (let i = 0; i < 4; i++) {
      const r = W * (0.4 - i * 0.09);
      g.fillStyle = c[1 + i];
      g.beginPath();
      g.arc(W / 2, H * 0.48, r, Math.PI, 0);
      g.lineTo(W / 2 + r, H * 0.86);
      g.lineTo(W / 2 - r, H * 0.86);
      g.fill();
    }
  },
  cutouts(g, W, H, c) {
    const stain = (x: number, y: number, r: number, color: string, f: number) => {
      g.fillStyle = color;
      g.beginPath();
      for (let a = 0; a < 6.3; a += 0.1) g.lineTo(x + Math.cos(a) * r * (1 + 0.22 * Math.sin(a * 3 + f)), y + Math.sin(a) * r * (1.15 + 0.2 * Math.cos(a * 2 + f)));
      g.fill();
    };
    stain(W * 0.38, H * 0.33, W * 0.24, c[1], 0);
    stain(W * 0.64, H * 0.6, W * 0.22, c[2], 2);
    stain(W * 0.3, H * 0.74, W * 0.14, c[3], 4);
    stain(W * 0.74, H * 0.22, W * 0.09, c[4], 1);
  },
  fern(g, W, H, c) {
    for (const [x, side] of [[0.42, 1], [0.6, -1]]) {
      for (let i = 0; i < 11; i++) {
        const y = H * (0.86 - i * 0.062);
        const cx = W * (x + side * 0.0035 * i * i * 0.4);
        const l = W * 0.24 * (1 - i / 13);
        for (const s of [-1, 1]) {
          g.fillStyle = c[1 + ((i + (s > 0 ? 1 : 0)) % 2)];
          g.beginPath();
          g.moveTo(cx, y);
          g.quadraticCurveTo(cx + s * l * 0.6, y - H * 0.075, cx + s * l, y - H * 0.06);
          g.quadraticCurveTo(cx + s * l * 0.55, y - H * 0.005, cx, y);
          g.fill();
        }
      }
    }
  },
  vase(g, W, H, c) {
    g.fillStyle = c[1];
    g.fillRect(0, H * 0.7, W, H * 0.3);
    g.strokeStyle = c[4];
    g.lineWidth = W * 0.014;
    [[0.3, 0.26], [0.45, 0.14], [0.6, 0.2], [0.72, 0.32], [0.5, 0.33]].forEach(([x, y], i) => {
      g.beginPath();
      g.moveTo(W * 0.5, H * 0.56);
      g.quadraticCurveTo(W * 0.5, H * 0.4, W * x, H * y);
      g.stroke();
      for (let k = 0; k < 6; k++) disc(g, W * x + Math.cos(k * 1.05) * W * 0.045, H * y + Math.sin(k * 1.05) * W * 0.045, W * 0.036, i % 2 ? c[1] : c[3]);
      disc(g, W * x, H * y, W * 0.026, c[2]);
    });
    g.fillStyle = c[2];
    g.beginPath();
    g.ellipse(W / 2, H * 0.68, W * 0.17, H * 0.12, 0, 0, 7);
    g.fill();
    g.fillRect(W * 0.43, H * 0.54, W * 0.14, H * 0.08);
  },
  horizon(g, W, H, c) {
    const f = g.createLinearGradient(0, 0, 0, H);
    [[0, c[0]], [0.5, c[1]], [0.52, c[2]], [1, c[3]]].forEach(([t, k]) => f.addColorStop(t as number, k as string));
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    g.fillStyle = c[0];
    g.globalAlpha = 0.35;
    for (let i = 0; i < 7; i++) g.fillRect(W * (0.52 - i * 0.012), H * (0.56 + i * 0.055), W * (0.06 + ((i * 5) % 4) * 0.02), H * 0.012);
    g.globalAlpha = 1;
  },
  grid(g, W, H, c) {
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 5; k++) {
        g.fillStyle = c[1 + ((f * 3 + k) % (c.length - 1))];
        g.fillRect(W * (0.12 + k * 0.155), H * (0.1 + f * 0.136), W * 0.13, H * 0.1);
      }
  },
};

/** Images of files already seen: a picture that is drawn again does not go blank while its image comes back */
const seen = new Map<string, HTMLImageElement>();
function textureOf(url: string, fit: (t: THREE.Texture) => void): THREE.Texture {
  const image = seen.get(url);
  if (!image) return new THREE.TextureLoader().load(url, (q) => {
    if (!url.startsWith('data:')) seen.set(url, q.image as HTMLImageElement);
    fit(q);
    prints.onLoad();
  });
  const t = new THREE.Texture(image);
  t.needsUpdate = true;
  fit(t);
  return t;
}
/** Material of what a picture shows: its image or the drawing of its motif */
function print(m: Furniture, w: number, h: number) {
  const k = 512 / Math.max(w, h);
  const t = m.image
    ? textureOf(urlOf(m.image as string), (q) => {
        // It fills its frame without being stretched: what is left over is cut on both sides
        const image = q.image as { width: number; height: number };
        const k = image.width / image.height / (w / h);
        q.repeat.set(Math.min(1, 1 / k), Math.min(1, k));
        q.offset.set((1 - q.repeat.x) / 2, (1 - q.repeat.y) / 2);
      })
    : drawing(Math.round(w * k), Math.round(h * k), (g) => {
        const { width: W, height: H } = g.canvas;
        const col = m.colors as string[];
        g.fillStyle = col[0];
        g.fillRect(0, 0, W, H);
        (MOTIFS[m.motif as string] ?? MOTIFS.grid)(g, W, H, col);
      });
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
}
function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

/** Outline of a rounded rectangle centred on the origin */
const rounded = (w: number, a: number, rad: number, C: typeof THREE.Shape | typeof THREE.Path) => {
  const s = new C();
  const [x, y] = [-w / 2, -a / 2];
  s.moveTo(x + rad, y);
  s.lineTo(x + w - rad, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rad);
  s.lineTo(x + w, y + a - rad);
  s.quadraticCurveTo(x + w, y + a, x + w - rad, y + a);
  s.lineTo(x + rad, y + a);
  s.quadraticCurveTo(x, y + a, x, y + a - rad);
  s.lineTo(x, y + rad);
  s.quadraticCurveTo(x, y, x + rad, y);
  return s;
};

const text = (m: Furniture, k: string, def: string) => (m[k] as string | undefined) ?? def;

export type Constructor = (p: Piece, m: Furniture, h: number) => void;

function screenColor(p: Piece, color: string, height: number) {
  p.box(mat(color, 0.95), 0.02, p.w - 0.02, height - 0.25, height + 0.4, 0, 0.03, 0.012);
}
function monitor(p: Piece, y: number) {
  const c = p.w / 2;
  p.box(M.black, c - 0.31, c + 0.31, y + 0.12, y + 0.49, 0.14, 0.165);
  p.box(mat('#23303d', 0.2), c - 0.3, c + 0.3, y + 0.13, y + 0.48, 0.165, 0.168);
  p.box(M.black, c - 0.02, c + 0.02, y, y + 0.2, 0.12, 0.14);
  p.box(M.black, c - 0.11, c + 0.11, y, y + 0.012, 0.06, 0.24);
}

/** Furniture by type: x from 0 to w (seen from the front), z from 0 (back) to d (front), and from its base. */
export const FURNITURE: Record<string, Constructor> = {
  'modular-sofa'(p, m, h) {
    const fabric = corduroy(m.color!);
    const arm = m.arm as number;
    const depth = m.depth as number;
    let x = arm;
    p.box(fabric, 0.005, arm - 0.005, 0.04, 0.66, 0, depth, 0.04);
    (m.modules as number[]).forEach((a, i, all) => {
      const d = i === 0 ? p.d : depth;
      const [x0, x1] = [x + 0.004, x + a - 0.004];
      p.box(fabric, x0, x1, 0.04, 0.27, 0, d, 0.025);
      p.box(fabric, x0, x1, 0.27, 0.46, 0.2, d, 0.05);
      p.box(fabric, x0, x1, 0.27, h, 0, 0.26, 0.07);
      if (i === 0) {
        // Past the arm, the chaise longue seat takes the whole width of the module
        p.box(fabric, 0.004, arm + 0.2, 0.04, 0.269, depth, d, 0.025);
        p.box(fabric, 0.004, arm + 0.2, 0.27, 0.459, depth, d, 0.05);
      }
      if (i < all.length - 1) p.box(fabric, x0 + 0.05, x1 - 0.05, h - 0.04, h + 0.17, 0.05, 0.2, 0.06);
      else {
        // Bolster that acts as an arm at the open end
        const r = p.add(new THREE.CapsuleGeometry(0.1, 0.4, 6, 16), fabric, x1 - 0.12, 0.56, 0.55);
        r.rotation.x = Math.PI / 2;
      }
      x += a;
    });
    for (const [px, pz] of [[0.1, 0.1], [p.w - 0.1, 0.1], [p.w - 0.1, depth - 0.1], [0.1, p.d - 0.1], [arm + (m.modules as number[])[0] - 0.1, p.d - 0.1]]) p.cyl(M.black, 0.025, 0.05, px, 0.025, pz);
  },
  sofa(p, m, h) {
    (SOFAS[m.design as string] ?? SOFAS.straight)(p, m, h);
  },
  'sofa-module': sofaModule,
  'block-rug'(p, _m, h) {
    const t = drawing(920, 640, (g) => {
      g.fillStyle = '#35191c';
      g.fillRect(0, 0, 920, 640);
      const colors = ['#e9e4dc', '#e9e4dc', '#e9e4dc', '#1d2233', '#35191c'];
      for (let c = 0; c < 23; c++)
        for (let f = 0; f < 8; f++) {
          const edgeLine = f === 0 || f === 7;
          const n = (c * 7 + f * 13 + ((c * f) % 5)) % colors.length;
          g.fillStyle = f === 3 && c % 6 < 3 ? '#d9b3b1' : edgeLine && c % 2 ? '#35191c' : colors[n];
          const height = edgeLine ? 40 : 78;
          g.fillRect(c * 40 + 4, f * 80 + (f % 2 ? 2 : (80 - height) / 2), 26, height - 6);
        }
    });
    const fabric = new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
    const edge = mat('#35191c', 1);
    const meshData: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]> = p.add(new THREE.BoxGeometry(p.w, h, p.d), edge, p.w / 2, h / 2, p.d / 2);
    meshData.material = [edge, edge, fabric, edge, edge, edge];
  },
  curtain,
  rug(p, m, h) {
    const design = RUG_DESIGNS[m.design as string];
    if (design) {
      const colors = [m.color!, ...(m.colors as string[])];
      const k = `rug|${m.design}|${colors}|${p.w}x${p.d}`;
      const scale = 1024 / Math.max(p.w, p.d);
      if (!cache.has(k))
        cache.set(k, new THREE.MeshStandardMaterial({ roughness: 1, map: drawing(Math.round(p.w * scale), Math.round(p.d * scale), (g) => {
          g.fillStyle = colors[0];
          g.fillRect(0, 0, g.canvas.width, g.canvas.height);
          design(g, g.canvas.width, g.canvas.height, colors);
        }) }));
      const edge = mat(m.color!, 1);
      const meshData: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]> = p.add(new THREE.BoxGeometry(p.w, h, p.d), edge, p.w / 2, h / 2, p.d / 2);
      meshData.material = [edge, edge, cache.get(k)!, edge, edge, edge];
      return;
    }
    p.box(mat(m.color!, 1), 0, p.w, 0, h, 0, p.d, h / 2.2);
  },
  'coffee-table'(p, m, h) {
    if (m.design === 'outdoor') return outdoorLowTable(p, m, h);
    // Open drawer of bent wood
    const g = 0.03;
    const r = 0.07;
    const s = rounded(p.w, h, r, THREE.Shape) as THREE.Shape;
    s.holes.push(rounded(p.w - 2 * g, h - 2 * g, r - g / 2, THREE.Path));
    p.add(new THREE.ExtrudeGeometry(s, { depth: p.d, bevelEnabled: false, curveSegments: 10 }), mat(m.color!, 0.5), p.w / 2, h / 2, 0);
  },
  'tv-unit'(p, m, h) {
    const design = TV_UNITS[m.design as string];
    if (design) return design(p, m, h);
    const c = mat(m.color!, 0.5);
    p.box(c, 0, p.w, 0.14, h - 0.02, 0, p.d);
    p.box(mat(text(m, 'tabletop', '#94785a'), 0.6), 0, p.w, h - 0.02, h, 0, p.d);
    for (let i = 1; i < 3; i++) p.box(M.steel, (i * p.w) / 3 - 0.002, (i * p.w) / 3 + 0.002, 0.15, h - 0.03, p.d, p.d + 0.002);
    for (const x of [0.1, p.w - 0.1]) for (const z of [0.06, p.d - 0.06]) p.cyl(M.black, 0.012, 0.14, x, 0.07, z);
  },
  television(p, m, h) {
    const design = TELEVISIONS[m.design as string];
    if (design) return design(p, m, h);
    // Hung, or on two feet if it stands on a unit
    const y = m.feet ? 0.06 : 0;
    const [z0, z1] = m.feet ? [p.d / 2 - 0.025, p.d / 2 + 0.025] : [0, p.d];
    p.box(M.black, 0, p.w, y, h, z0, z1);
    p.box(mat('#0b0c0f', 0.12), 0.01, p.w - 0.01, y + 0.015, h - 0.01, z1, z1 + 0.002);
    if (m.feet) for (const x of [p.w * 0.15, p.w * 0.85]) p.box(M.black, x - 0.012, x + 0.012, 0, y + 0.01, 0, p.d, 0.005);
  },
  'ellipse-lamp'(p, m, h) {
    p.add(new THREE.SphereGeometry(0.5, 32, 20).scale(p.w, h, p.d), gloss(m.color!, 0.7), p.w / 2, h / 2, p.d / 2);
  },
  split,
  'console-ac': consoleAc,
  /** `closed` is the length without opening it: if the table is longer, the rest is the extension that comes out from below */
  table(p, m, h) {
    const design = m.design === 'outdoor' ? outdoorTable : TABLES[m.design as string];
    if (design) return design(p, m, h);
    const t = m.stone && !m.finish ? stone(m.color!) : mat(m.color!, 0.55);
    const leg = mat(text(m, 'legs', '#1d1e20'), 0.5);
    p.box(t, 0, p.w, h - 0.03, h, 0, p.d);
    const a = Math.min(0.05, h * 0.1);
    for (const x of [0, p.w - a]) for (const z of [0, p.d - a]) p.box(leg, x, x + a, 0, h - 0.03, z, z + a);
    for (const z of [0, p.d - 0.03]) p.box(leg, a, p.w - a, h - 0.08, h - 0.03, z, z + 0.03);
    const joint = m.closed as number;
    if (joint < p.w) p.box(leg, joint - 0.0015, joint + 0.0015, h - 0.0295, h + 0.0005, 0, p.d);
  },
  chair(p, m, h) {
    const design = CHAIRS[m.design as string] ?? OUTDOOR_CHAIRS[m.design as string];
    if (design) return design(p, m, h);
    if (m.shell) return shellChair(p, m, h);
    const t = mat(m.color!, 0.9);
    const c = p.w / 2;
    p.box(t, 0.01, p.w - 0.01, 0.42, 0.48, 0.04, p.d, 0.028);
    const resp = p.box(t, 0.03, p.w - 0.03, 0.55, h, 0.01, 0.05, 0.02);
    resp.rotation.x = -0.12;
    for (const x of [c - 0.13, c + 0.13]) p.box(M.black, x - 0.01, x + 0.01, 0.4, 0.62, 0.035, 0.055);
    for (const x of [0.05, p.w - 0.05]) for (const z of [0.08, p.d - 0.06]) p.cyl(M.black, 0.011, 0.42, x, 0.21, z);
  },
  'linear-lamp'(p, m, h) {
    p.box(M.black, 0, p.w, 0.01, h, 0, p.d);
    p.box(gloss('#fff1d6', 0.9), 0.01, p.w - 0.01, 0, 0.01, 0.01, p.d - 0.01);
    const ceiling = 2.5 - (m.y ?? 0);
    const c = p.w / 2;
    for (const x of [c - 0.14, c + 0.14]) p.cyl(M.black, 0.002, ceiling - h, x, (ceiling + h) / 2, p.d / 2);
    p.box(M.black, c - 0.18, c + 0.18, ceiling - 0.04, ceiling, -0.01, p.d + 0.01);
  },
  'ceiling-light'(p, m, h) {
    p.cyl(mat(m.color!, 0.8), p.w / 2, h - 0.01, p.w / 2, h / 2 + 0.005, p.d / 2);
    p.cyl(gloss('#ffe9c4', 0.8), p.w / 2 - 0.012, 0.01, p.w / 2, 0.004, p.d / 2);
  },
  /**
   * `lozenge`: a square hung from one of its corners. Its image is stored upright, with that corner at the top left.
   * `frameWidth` and `mountWidth` go around what is seen, and without a frame it is a canvas. `leans`: it stands, with its top against the wall.
   */
  picture(p, m, h) {
    const { frame, mount } = bordersOf(m);
    const [w, height] = m.lozenge ? [p.w * Math.SQRT1_2, h * Math.SQRT1_2] : [p.w, h];
    const turn = leanOf(m);
    const thick = turn ? THICK : p.d * 0.7;
    // Each layer is centred in the picture, at `z` from its back
    const layer = (g: THREE.BufferGeometry, material: THREE.Material, z: number) => {
      const o = p.add(g, material, p.w / 2, (h / 2) * Math.cos(turn) + z * Math.sin(turn), turn ? p.d - thick - (h / 2) * Math.sin(turn) + z * Math.cos(turn) : z);
      o.rotation.x = -turn;
      if (m.lozenge) o.rotation.z = Math.PI / 4;
    };
    const plane = (edge: number) => new THREE.PlaneGeometry(w - 2 * edge, height - 2 * edge);
    layer(new THREE.BoxGeometry(w, height, thick), mat(frame ? text(m, 'frame', FRAME.color) : '#ece8df', frame ? 0.5 : 0.9), thick / 2);
    if (mount) layer(plane(frame), mat(text(m, 'mount', MOUNT.color), 0.9), thick + 0.001);
    const seen = frame + mount;
    layer(plane(seen), print(m, w - 2 * seen, height - 2 * seen), thick + (mount ? 0.002 : 0.001));
  },
  /** Frame with a mount leaning against the wall; `screen` is the width and height of what is seen */
  'leaning-frame'(p, m, h) {
    const thick = 0.02;
    const [w, height] = m.screen as [number, number];
    const turn = Math.asin((p.d - thick) / h);
    // Each layer is centred in the frame, at `z` from its back
    const layer = (g: THREE.BufferGeometry, material: THREE.Material, z: number) => {
      const o = p.add(g, material, p.w / 2, (h / 2) * Math.cos(turn) + z * Math.sin(turn), (h / 2) * Math.sin(turn) * -1 + (p.d - thick) + z * Math.cos(turn));
      o.rotation.x = -turn;
    };
    layer(new THREE.BoxGeometry(p.w, h, thick), mat(text(m, 'frame', '#1b1b1b'), 0.5), thick / 2);
    layer(new THREE.PlaneGeometry(p.w - 0.016, h - 0.016), mat('#efeeea', 0.9), thick + 0.001);
    layer(new THREE.PlaneGeometry(w, height), print(m, w, height), thick + 0.002);
  },
  'round-rug'(p, m, h) {
    p.cyl(mat(m.color!, 1), p.w / 2, h, p.w / 2, h / 2, p.d / 2);
  },
  easychair(p, m, h) {
    const t = mat(m.color!, 0.9);
    const r = p.w / 2;
    p.cyl(M.black, r * 0.72, 0.05, r, 0.025, r);
    p.add(new THREE.CylinderGeometry(r * 0.92, r * 0.86, 0.33, 40), t, r, 0.215, r);
    p.add(new THREE.SphereGeometry(r * 0.72, 32, 16).scale(1, 0.22, 1), t, r, 0.4, r + 0.04);
    // Wraparound back with vertical segments
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.96 + (1.08 * i) / (n - 1));
      const height = h - 0.12 - 0.1 * Math.abs(i / (n - 1) - 0.5) * 2;
      p.add(new THREE.CapsuleGeometry(0.072, height - 0.2, 5, 14), t, r + Math.cos(a) * (r - 0.075), 0.06 + height / 2, r + Math.sin(a) * (r - 0.075));
    }
  },
  armchair(p, m, h) {
    if (m.design === 'outdoor') return outdoorArmchair(p, m, h);
    const t = mat(m.color!, 0.95);
    const mad = mat(text(m, 'legs', '#8a6544'), 0.55);
    for (const x of [0.02, p.w - 0.055]) {
      p.box(mad, x, x + 0.035, 0, 0.58, p.d - 0.1, p.d - 0.06, 0.008);
      const backward = p.box(mad, x, x + 0.035, 0, 0.6, 0.12, 0.16, 0.008);
      backward.rotation.x = -0.12;
      p.box(mad, x - 0.012, x + 0.047, 0.57, 0.6, 0.08, p.d - 0.03, 0.012);
      p.box(mad, x, x + 0.035, 0.26, 0.31, 0.12, p.d - 0.07, 0.006);
    }
    const seat = p.box(t, 0.07, p.w - 0.07, 0.3, 0.44, 0.12, p.d - 0.03, 0.045);
    seat.rotation.x = -0.08;
    const resp = p.box(t, 0.07, p.w - 0.07, 0.4, h, 0.07, 0.2, 0.05);
    resp.rotation.x = -0.2;
  },
  pouf(p, m, h) {
    const t = corduroy(m.color!);
    p.box(t, 0, p.w, 0.02, h, 0, p.d, 0.09);
    p.box(M.black, 0.06, p.w - 0.06, 0, 0.03, 0.06, p.d - 0.06);
  },
  'bar-stool': barStool,
  bar: (p, m, h) => (BARS[m.design as string] ?? BARS.island)(p, m, h),
  'kitchen-base': (p, m, h) => (KITCHEN_BASES[m.design as string] ?? KITCHEN_BASES.doors)(p, m, h),
  'kitchen-wall': (p, m, h) => (KITCHEN_WALLS[m.design as string] ?? KITCHEN_WALLS.doors)(p, m, h),
  'kitchen-tall': (p, m, h) => (KITCHEN_TALLS[m.design as string] ?? KITCHEN_TALLS.larder)(p, m, h),
  'kitchen-trolley': kitchenTrolley,
  vanity: (p, m, h) => (VANITIES[m.design as string] ?? VANITIES.doors)(p, m, h),
  'wall-vanity': (p, m, h) => (WALL_VANITIES[m.design as string] ?? WALL_VANITIES.drawers)(p, m, h),
  'bathroom-mirror': (p, m, h) => (BATHROOM_MIRRORS[m.design as string] ?? BATHROOM_MIRRORS.round)(p, m, h),
  'mirror-cabinet': mirrorCabinet,
  'bathroom-cabinet': (p, m, h) => (BATHROOM_CABINETS[m.design as string] ?? BATHROOM_CABINETS.tall)(p, m, h),
  'wall-bathroom-cabinet': wallBathroomCabinet,
  'over-toilet-shelves': overToilet,
  toilet: (p, m, h) => (TOILETS[m.design as string] ?? TOILETS.classic)(p, m, h),
  bidet: (p, m, h) => (BIDETS[m.design as string] ?? BIDETS.floor)(p, m, h),
  bathtub: (p, m, h) => (BATHTUBS[m.design as string] ?? BATHTUBS.panel)(p, m, h),
  'shower-tray': (p, m, h) => (SHOWER_TRAYS[m.design as string] ?? SHOWER_TRAYS.smooth)(p, m, h),
  'shower-screen': (p, m, h) => (SHOWER_SCREENS[m.design as string] ?? SHOWER_SCREENS.fixed)(p, m, h),
  'shower-fitting': (p, m, h) => (SHOWER_FITTINGS[m.design as string] ?? SHOWER_FITTINGS.rail)(p, m, h),
  'bath-filler': bathFiller,
  'towel-ladder': towelLadder,
  'laundry-basket': laundryBasket,
  lounger(p, m, h) {
    (LOUNGERS[m.design as string] ?? LOUNGERS.wheels)(p, m, h);
  },
  cot(p, m, h) {
    (COTS[m.design as string] ?? COTS.bars)(p, m, h);
  },
  refrigerator(p, m, h) {
    (REFRIGERATORS[m.design as string] ?? REFRIGERATORS.combi)(p, m, h);
  },
  dishwasher,
  oven: ovenUnit,
  'washing-machine': washingMachine,
  dryer,
  'laundry-tower': laundryTower,
  'top-loader': topLoader,
  'robot-vacuum': robotVacuum,
  'stick-vacuum': stickVacuum,
  'ironing-board': ironingBoard,
  'clothes-horse': clothesHorse,
  microwave: (p, m, h) => (!m.integrated ? microwave : m.face ? KITCHEN_WALLS.microwave : microwaveUnit)(p, m, h),
  'mini-oven': miniOven,
  'air-fryer': airFryer,
  'portable-hob': portableHob,
  'espresso-machine': espressoMachine,
  'filter-coffee': filterCoffee,
  kettle,
  blender,
  'stand-mixer': standMixer,
  juicer,
  'standing-fan': standingFan,
  'table-fan': tableFan,
  'ceiling-fan': ceilingFan,
  'portable-ac': portableAc,
  'air-purifier': airPurifier,
  dehumidifier,
  'electric-radiator': electricRadiator,
  'canvas-laundry-basket': canvasBasket,
  hob(p, m, h) {
    (HOBS[m.design as string] ?? HOBS.glass)(p, m, h);
  },
  cooker(p, m, h) {
    (COOKERS[m.design as string] ?? COOKERS.single)(p, m, h);
  },
  'wall-hood': wallHood,
  'island-hood': islandHood,
  computer(p, m, h) {
    (COMPUTERS[m.design as string] ?? COMPUTERS.tower)(p, m, h);
  },
  monitor(p, m, h) {
    (MONITORS[m.design as string] ?? MONITORS.standard)(p, m, h);
  },
  keyboard,
  printer,
  'wifi-router': wifiRouter,
  'ceiling-antenna': ceilingAntenna,
  'wall-antenna': wallAntenna,
  'table-antenna': tableAntenna,
  nas,
  'network-rack': networkRack,
  'ceiling-camera': ceilingCamera,
  'wall-camera': wallCamera,
  'table-camera': tableCamera,
  speaker(p, m, h) {
    (SPEAKERS[m.design as string] ?? SPEAKERS.shelf)(p, m, h);
  },
  'wall-speaker': wallSpeaker,
  turntable,
  projector,
  'projection-screen': projectionScreen,
  console(p, m, h) {
    (CONSOLES[m.design as string] ?? CONSOLES.home)(p, m, h);
  },
  'toy-cupboard': toyCupboard,
  'changing-unit': changingUnit,
  'toy-chest': toyChest,
  'play-set': playSet,
  'round-table'(p, m, h) {
    if (m.design === 'pedestal') return pedestal(p, m, h);
    if (m.design === 'bistro') return bistroTable(p, m, h);
    const r = p.w / 2;
    const leg = mat(text(m, 'legs', '#2a2a2b'), 0.5);
    p.cyl(mat(m.color!, 0.5), r, 0.03, r, h - 0.015, r);
    if (m.fourLegs) {
      for (const a of [1, 3, 5, 7]) p.cyl(leg, 0.019, h - 0.03, r + Math.cos((a * Math.PI) / 4) * r * 0.72, (h - 0.03) / 2, r + Math.sin((a * Math.PI) / 4) * r * 0.72);
      return;
    }
    p.cyl(leg, Math.max(0.018, r * 0.07), h - 0.03, r, (h - 0.03) / 2, r);
    p.add(new THREE.CylinderGeometry(r * 0.5, r * 0.56, 0.02, 36), leg, r, 0.01, r);
  },
  bookcase(p, m, h) {
    const design = BOOKCASES[m.design as string];
    if (design) return design(p, m, h);
    const mad = mat(m.color!, 0.6);
    const lib = ['#7b2f2a', '#d9d2c3', '#2f4a5b', '#c08a3e', '#3f4a3a', '#e8e4db'];
    const g = 0.022;
    for (const x of [0, p.w - g]) p.box(mad, x, x + g, 0, h, 0, p.d);
    p.box(mad, g, p.w - g, 0.04, h, 0, 0.008);
    const n = Math.max(2, Math.round((h - 0.06) / 0.36));
    const height = (h - 0.05 - g) / n;
    for (let i = 0; i <= n; i++) {
      const y = 0.05 + i * height;
      p.box(mad, g, p.w - g, y, y + g, 0.008, p.d);
      if (i === n) break;
      let x = g + 0.02 + ((i * 7) % 3) * 0.05;
      const end = p.w - g - 0.05 - ((i * 5) % 4) * 0.12;
      for (let k = 0; x < end; k++) {
        const a = 0.022 + ((k * 7 + i) % 4) * 0.007;
        p.box(mat(lib[(k * 5 + i) % lib.length], 0.8), x, x + a, y + g, y + g + height * (0.6 + ((k * 5 + i) % 4) * 0.06), 0.03, 0.03 + Math.min(0.17, p.d - 0.06));
        x += a + 0.002;
      }
    }
  },
  dresser(p, m, h) {
    const design = DRESSERS[m.design as string];
    if (design) return design(p, m, h);
    const mad = mat(m.color!, 0.55);
    const cols = p.w > 1.2 ? 3 : 2;
    const rows = p.w > 1.2 ? 2 : 3;
    hollow(p, mad, 0, p.w, 0.14, h, 0, p.d - 0.018);
    const [a, b] = [p.w / cols, (h - 0.17) / rows];
    for (let i = 1; i < cols; i++) p.box(mad, i * a - 0.009, i * a + 0.009, 0.158, h - 0.018, 0.018, p.d - 0.018);
    for (let i = 0; i < cols; i++)
      for (let k = 0; k < rows; k++) drawer(p, mad, i * a + 0.006, (i + 1) * a - 0.006, 0.146 + k * b, 0.146 + (k + 1) * b - 0.01, p.d - 0.018, p.d, () => {
        p.box(mad, i * a + 0.006, (i + 1) * a - 0.006, 0.146 + k * b, 0.146 + (k + 1) * b - 0.01, p.d - 0.018, p.d, 0.004);
        p.cyl(M.steel, 0.011, 0.02, (i + 0.5) * a, 0.146 + (k + 0.62) * b, p.d + 0.008, true);
      }, p.d - 0.06, 'clothes');
    for (const x of [0.06, p.w - 0.06]) for (const z of [0.05, p.d - 0.07]) p.cyl(M.black, 0.013, 0.14, x, 0.07, z);
  },
  'shade-lamp'(p, m, h) {
    const c = p.w / 2;
    p.cyl(M.black, c * 0.7, 0.02, c, 0.01, c);
    p.cyl(M.black, 0.011, h - 0.1, c, h / 2 - 0.03, c);
    p.add(new THREE.CylinderGeometry(c * 0.72, c, 0.3, 36), gloss(m.color!, 0.55), c, h - 0.15, c);
  },
  'wall-shelving'(p, m, h) {
    const lib = ['#7b2f2a', '#d9d2c3', '#2f4a5b', '#c08a3e', '#3f4a3a', '#e8e4db'];
    for (const x of [0, p.w - 0.006]) for (const z of [0.005, p.d - 0.01]) p.box(M.black, x, x + 0.006, 0, h, z, z + 0.006);
    for (const y of [0.03, h / 2, h - 0.05]) {
      p.box(mat(m.color!, 0.6), 0, p.w, y, y + 0.018, 0, p.d);
      let x = 0.03;
      for (let i = 0; x < p.w - 0.16; i++) {
        const a = 0.022 + ((i * 7) % 4) * 0.007;
        p.box(mat(lib[(i + Math.round(y * 10)) % lib.length], 0.8), x, x + a, y + 0.018, y + 0.018 + Math.min(0.15 + ((i * 5) % 4) * 0.015, h), 0.02, 0.15);
        x += a + 0.002;
        if (y > h - 0.1 && i > 3) break;
      }
    }
  },
  plant(p, m, h) {
    const pot = mat(m.color!, 0.8);
    const c = p.w / 2;
    const ht = m.pot ? (m.pot as number) : m.leaf === 'wide' && h < 0.6 ? 0.16 : 0.32;
    if (m.square) p.box(pot, 0, p.w, 0, ht + 0.05, 0, p.d);
    else p.add(new THREE.CylinderGeometry(c, c * 0.78, ht, 28), pot, c, ht / 2, c);
    p.cyl(mat('#3a2c22', 1), c * 0.88, 0.01, c, ht + (m.square ? 0.05 : 0), c);
    const green = ((m.leaves as string[] | undefined) ?? ['#4b6340', '#5f7a4c', '#3c5236']).map((c) => mat(c, 0.75));
    for (const v of green) v.side = THREE.DoubleSide;
    const leaf = (long: number, width: number) => {
      const s = new THREE.Shape();
      s.quadraticCurveTo(width, long * 0.4, 0, long);
      s.quadraticCurveTo(-width, long * 0.4, 0, 0);
      return new THREE.ShapeGeometry(s, 8);
    };
    const set = (geo: THREE.BufferGeometry, i: number, x: number, y: number, z: number, turn: number, drop: number) => {
      const o = p.add(geo, green[i % 3], x, y, z);
      o.rotation.set(drop, turn, 0, 'YXZ');
    };
    if (m.leaf === 'spear') {
      const geo = leaf(h - ht, 0.035);
      for (let i = 0; i < 30; i++) set(geo, i, c, ht, c, i * 2.4, 0.12 + (i % 6) * 0.14);
    } else if (m.leaf === 'tree') {
      p.cyl(mat('#5d4a38', 1), 0.012, h * 0.75, c, ht + h * 0.3, c);
      const geo = leaf(0.13, 0.05);
      for (let i = 0; i < 60; i++) {
        const a = i * 2.4;
        const r = 0.05 + ((i * 13) % 17) / 100;
        set(geo, i, c + Math.cos(a) * r, ht + (h - ht) * (0.35 + ((i * 7) % 60) / 100), c + Math.sin(a) * r, -a, 0.6 + (i % 5) * 0.25);
      }
    } else {
      const long = Math.min(0.3, (h - ht) * 0.75);
      const geo = leaf(long, long * 0.42);
      const stem = h - ht - long * 0.7;
      p.cyl(mat('#5a6b45', 1), 0.01, Math.max(0.05, stem), c, ht + stem / 2, c);
      for (let i = 0; i < 18; i++) set(geo, i, c, ht + stem * (0.15 + (0.85 * i) / 18), c, i * 2.4, 1.25 - i * 0.045);
    }
  },
  'floor-lamp'(p, m, h) {
    const design = FLOOR_LAMPS[m.design as string];
    if (design) return design(p, m, h);
    const c = p.w / 2;
    p.cyl(M.black, c, 0.02, c, 0.01, c);
    p.box(M.black, c - 0.012, c + 0.012, 0, h, c - 0.012, c + 0.012);
    p.box(gloss('#ffdca0', 1), c - 0.008, c + 0.008, 0.06, h - 0.02, c - 0.018, c - 0.012);
  },
  blind(p, m, h) {
    if (m.rail) {
      // Aluminium rail on the ceiling, with the rolled fabric visible between two brackets
      const [r, z] = [Math.min(h - 0.022, p.d) / 2, p.d / 2];
      p.box(M.veneer, 0, p.w, h - 0.02, h, 0, p.d);
      for (const x of [0, p.w - 0.012]) p.box(M.veneer, x, x + 0.012, 0.004, h - 0.02, z - 0.02, z + 0.02, 0.005);
      p.cyl(mat(m.color!, 0.9), r, p.w - 0.036, p.w / 2, r, z).rotation.z = Math.PI / 2;
    } else p.box(mat(m.color!, 0.8), 0, p.w, 0, h, 0, p.d);
    // Fabric and counterweight: Viewer lowers them by scaling and moving them by name
    const trip = (m.y ?? 0) - (m.end as number);
    const color = new THREE.Color(m.color!);
    const fabric = p.add(
      new THREE.BoxGeometry(p.w - (m.rail ? 0.043 : 0.05), 1, 0.003).translate(0, -0.5, 0),
      new THREE.MeshStandardMaterial({ color, roughness: 1, transparent: !m.opaque, opacity: m.opaque ? 1 : 0.78 }),
      p.w / 2, 0, p.d / 2,
    );
    fabric.name = 'fabric';
    fabric.castShadow = true;
    fabric.scale.y = trip;
    const weight = p.box(mat(m.color!, 0.6), 0.02, p.w - 0.02, -0.025, 0, p.d / 2 - 0.01, p.d / 2 + 0.01);
    weight.name = 'counterweight';
    weight.position.y -= trip;
    // Invisible zone that takes the tap even when the blind is up
    const tap = p.add(new THREE.BoxGeometry(p.w, trip + h, p.d), new THREE.MeshBasicMaterial({ visible: false }), p.w / 2, (h - trip) / 2, p.d / 2);
    tap.name = 'tap';
    tap.castShadow = tap.receiveShadow = false;
  },
  bed(p, m, h) {
    const design = BEDS[m.design as string];
    if (design) return design(p, m, h);
    const mad = mat(m.color!, 0.55);
    const [cw, cd] = m.mattress as [number, number];
    const x0 = (p.w - cw) / 2;
    const z0 = p.d - cd - 0.03;
    // Headboard: curved frame with herringbone rods
    p.box(mad, 0, 0.045, 0, h - 0.05, 0, 0.045, 0.02);
    p.box(mad, p.w - 0.045, p.w, 0, h - 0.05, 0, 0.045, 0.02);
    p.box(mad, 0, p.w, h - 0.05, h, 0, 0.045, 0.02);
    p.box(mad, p.w / 2 - 0.02, p.w / 2 + 0.02, 0.35, h - 0.03, 0.002, 0.043, 0.01);
    p.box(mad, 0.03, p.w - 0.03, 0.42, 0.46, 0.005, 0.04, 0.01);
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const v = p.box(mad, -0.009, 0.009, -0.27, 0.27, 0.015, 0.033);
        v.position.x = p.w / 2 + side * (0.14 + i * 0.1);
        v.position.y = 0.73;
        v.rotation.z = side * 0.6;
        v.scale.y = 0.98;
      }
    p.box(mad, 0, 0.035, 0.24, 0.36, 0.04, p.d - 0.02);
    p.box(mad, p.w - 0.035, p.w, 0.24, 0.36, 0.04, p.d - 0.02);
    p.box(mad, 0, p.w, 0.24, 0.36, p.d - 0.035, p.d);
    for (const x of [0.03, p.w - 0.03]) p.add(new THREE.CylinderGeometry(0.028, 0.018, 0.36, 16), mad, x, 0.18, p.d - 0.03);
    p.box(mat(text(m, 'sheet', '#8f939b'), 0.95), x0, x0 + cw, 0.3, 0.55, z0, z0 + cd, 0.05);
    // Made bed: duvet and two pillows
    p.box(mat(text(m, 'cover', '#b59a88'), 0.95), x0 - 0.03, x0 + cw + 0.03, 0.4, 0.62, z0 + 0.62, z0 + cd + 0.01, 0.07);
    p.box(mat(text(m, 'cover', '#b59a88'), 0.95), x0 - 0.02, x0 + cw + 0.02, 0.58, 0.655, z0 + 0.55, z0 + 0.85, 0.035);
    for (const x of [x0 + 0.06, x0 + cw / 2 + 0.04]) {
      const a = p.box(mat('#6d7079', 0.95), x, x + cw / 2 - 0.1, 0.56, 0.7, z0 + 0.05, z0 + 0.48, 0.065);
      a.rotation.x = 0.18;
    }
  },
  'wall-nightstand': wallNightstand,
  nightstand(p, m, h) {
    const design = NIGHTSTANDS[m.design as string];
    if (design) return design(p, m, h);
    const c = mat(m.color!, 0.5);
    p.box(c, 0, p.w, h - 0.16, h, 0, p.d);
    p.box(c, 0, p.w, 0.12, 0.14, 0, p.d);
    for (const x of [0, p.w - 0.03]) for (const z of [0, p.d - 0.03]) p.box(c, x, x + 0.03, 0, h, z, z + 0.03);
    p.cyl(M.steel, 0.01, 0.02, p.w / 2, h - 0.08, p.d + 0.008, true);
  },
  sideboard: (p, m, h) => (SIDEBOARDS[m.design as string] ?? SIDEBOARDS.doors)(p, m, h),
  'glass-cabinet': (p, m, h) => (GLASS_CABINETS[m.design as string] ?? GLASS_CABINETS.tall)(p, m, h),
  'wall-glass-cabinet': GLASS_CABINETS.wall,
  'wall-tv-unit': TV_UNITS.wall,
  'coat-stand': COAT_RACKS.standing,
  'wall-coat-rack': COAT_RACKS.wall,
  /** Freestanding. `design`: its number of doors. */
  'fitted-wardrobe': fittedWardrobe,
  'inset-sink': insetSink,
  splashback,
  boiler,
  'folding-table': foldingTable,
  'shelf-panel': shelfPanel,
  'wall-basin': wallBasin,
  wardrobe: (p, m, h) => (WARDROBES[m.design as string] ?? WARDROBES.two)(p, m, h),
  /** Hangs from the ceiling and can be moved. `design`: which one it is. */
  ...ELECTRICS,
  pendant: (p, m, h) => (PENDANTS[m.design as string] ?? PENDANTS.dome)(p, m, h),
  /** Drawers that stand on their own */
  'drawer-unit': (p, m, h) => (DRAWER_UNITS[m.design as string] ?? DRAWER_UNITS.fixed)(p, m, h),
  'table-lamp'(p, m, h) {
    const design = TABLE_LAMPS[m.design as string];
    if (design) return design(p, m, h);
    const c = p.w / 2;
    const foot = m.legs ? mat(m.legs as string, 0.35, 0.5) : M.white;
    p.cyl(foot, 0.06, 0.015, c, 0.008, c);
    p.cyl(foot, m.legs ? 0.009 : 0.018, h * 0.7, c, h * 0.35, c);
    const screen = gloss(text(m, 'screen', '#fff0d8'), 0.55);
    if (m.legs) p.add(new THREE.CylinderGeometry(c * 0.68, c, h * 0.38, 28), screen, c, h * 0.81, c);
    else p.cyl(screen, c, h * 0.35, c, h * 0.82, c);
  },
  'floor-mirror'(p, _m, h) {
    p.box(M.black, 0, p.w, 0, h, 0, p.d * 0.5);
    p.box(M.mirror, 0.015, p.w - 0.015, 0.015, h - 0.015, p.d * 0.5, p.d * 0.5 + 0.002);
  },
  desk(p, m, h) {
    const design = DESKS[m.design as string];
    if (design) return design(p, m, h);
    const t = mat(m.color!, 0.4);
    const depth = p.d - 0.035;
    const lid = p.add(new THREE.ExtrudeGeometry(rounded(p.w, depth, m.radius as number, THREE.Shape) as THREE.Shape, { depth: 0.025, bevelEnabled: false }), t, p.w / 2, h - 0.025, 0.035 + depth / 2);
    lid.rotation.x = -Math.PI / 2;
    const col = m.legs === 'column';
    for (const x of [p.w * 0.17, p.w * 0.83]) {
      if (col) {
        p.cyl(M.white, 0.038, h * 0.6, x, h * 0.3, p.d / 2);
        p.cyl(M.white, 0.03, h * 0.4 - 0.025, x, h * 0.8 - 0.0125, p.d / 2);
      } else {
        p.box(M.white, x - 0.04, x + 0.04, 0.03, h * 0.6, p.d / 2 - 0.03, p.d / 2 + 0.03);
        p.box(M.white, x - 0.033, x + 0.033, h * 0.6, h - 0.025, p.d / 2 - 0.024, p.d / 2 + 0.024);
      }
      p.box(M.white, x - 0.035, x + 0.035, 0, 0.03, 0.05, p.d - 0.03, 0.012);
    }
    p.box(M.white, p.w * 0.17, p.w * 0.83, h - 0.07, h - 0.025, p.d / 2 - 0.03, p.d / 2 + 0.03);
    if (m.screenColor) screenColor(p, m.screenColor as string, h);
    if (m.monitor) monitor(p, h);
  },
  'office-chair'(p, m, h) {
    const design = WORK_CHAIRS[m.design as string];
    if (design) return design(p, m, h);
    const t = mat(m.color!, 0.85);
    const c = p.w / 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const b = p.box(M.black, -0.02, 0.02, 0.06, 0.09, 0, 0.27);
      b.position.set(c + Math.sin(a) * 0.135, 0.085, c + Math.cos(a) * 0.135);
      b.rotation.y = a;
      p.add(new THREE.SphereGeometry(0.028, 12, 10), M.black, c + Math.sin(a) * 0.265, 0.03, c + Math.cos(a) * 0.265);
    }
    p.cyl(M.black, 0.025, 0.34, c, 0.26, c);
    p.box(t, 0.06, p.w - 0.06, 0.43, 0.51, 0.08, p.d - 0.02, 0.035);
    const r = p.box(t, 0.08, p.w - 0.08, 0.56, h, 0.03, 0.08, 0.024);
    r.rotation.x = -0.1;
    p.box(M.black, c - 0.03, c + 0.03, 0.45, 0.66, 0.02, 0.05);
    if (h > 1 || m.arms)
      for (const x of [0.02, p.w - 0.06]) {
        p.box(M.black, x, x + 0.04, 0.66, 0.69, 0.14, 0.42, 0.012);
        p.box(M.black, x, x + 0.04, 0.45, 0.67, 0.26, 0.3);
      }
  },
  /** Wall cabinet: the glass section is on the left, seen from the front */
  'tall-cabinet'(p, m, h) {
    const n = 4;
    const a = p.w / n;
    const g = 0.016;
    const f = p.d - 0.02;
    for (const y of [0, h - g]) p.box(M.black, 0, p.w, y, y + g, 0, p.d);
    p.box(M.black, 0, p.w, g, h - g, 0, 0.008);
    for (let i = 1; i < n; i++) shelved(p, M.black, i * a, (i + 1) * a, 0, h, f, i, undefined, boxes);
    // Thin frame and glass on the front and the side
    for (const z of [0, p.d - g]) p.box(M.black, 0, g, g, h - g, z, z + g);
    p.box(M.black, a - g, a, g, h - g, p.d - g, p.d);
    p.box(M.glazing, g, a - g, g, h - g, p.d - 0.01, p.d - 0.006);
    p.box(M.glazing, 0.006, 0.01, g, h - g, g, p.d - g);
    for (let i = 1; i < n; i++) p.leaf('right', [i * a + 0.002, (i + 1) * a - 0.002, g + 0.002, h - g - 0.002], p.d - 0.002, () => {
      p.box(mat(m.color!, 0.6), i * a + 0.002, (i + 1) * a - 0.002, g + 0.002, h - g - 0.002, f, p.d - 0.002);
      p.box(M.oak, i * a + 0.03, i * a + 0.07, 0.05, 0.06, p.d - 0.002, p.d + 0.008);
    });
  },
  'pegboard'(p, _m, h) {
    const t = drawing(380, 280, (g) => {
      g.fillStyle = '#f1f1ee';
      g.fillRect(0, 0, 380, 280);
      g.fillStyle = '#b9bab8';
      for (let x = 10; x < 380; x += 20) for (let y = 10; y < 280; y += 20) g.fillRect(x + ((y / 20) % 2 | 0) * 10, y, 3, 8);
    });
    p.box(M.white, 0, p.w, 0, h, 0, p.d * 0.5, 0.006);
    p.add(new THREE.PlaneGeometry(p.w - 0.02, h - 0.02), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), p.w / 2, h / 2, p.d * 0.5 + 0.001);
  },
  spotlights(p, _m, h) {
    const c = p.w / 2;
    p.cyl(M.black, c, 0.03, c, h - 0.015, c);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const f = p.cyl(M.black, 0.035, 0.11, c + Math.cos(a) * 0.08, h - 0.11, c + Math.sin(a) * 0.08);
      f.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
      const mouth = p.cyl(gloss('#fff0d8', 1.4), 0.028, 0.112, f.position.x, f.position.y - 0.002, f.position.z);
      mouth.rotation.copy(f.rotation);
    }
  },
  'shoe-cabinet'(p, m, h) {
    const mad = mat(m.color!, 0.6);
    p.box(mad, 0, p.w, 0.14, h, 0, p.d - 0.015);
    const a = (h - 0.17) / 3;
    for (let i = 0; i < 3; i++) {
      const y = 0.155 + i * a;
      p.box(M.white, 0.018, p.w - 0.018, y, y + a - 0.012, p.d - 0.015, p.d);
      p.cyl(M.plinthOf, 0.014, 0.004, p.w / 2, y + a - 0.06, p.d, true);
    }
    for (const x of [0.04, p.w - 0.04]) for (const z of [0.03, p.d - 0.04]) p.cyl(mad, 0.014, 0.14, x, 0.07, z);
  },
  toaster(p, m, h) {
    if (m.design === 'slots') return slotToaster(p, m, h);
    p.box(mat(m.color!, 0.25), 0, p.w, 0.01, h, 0, p.d, 0.05);
    p.box(M.black, 0.05, p.w - 0.05, h - 0.002, h + 0.002, p.d / 2 - 0.04, p.d / 2 + 0.04);
  },
  'litter-box'(p, m, h) {
    const c = mat(m.color!, 0.45);
    p.box(c, 0.02, p.w - 0.02, 0, 0.16, 0, p.d, 0.07);
    // Oval dome with its mouth towards the front
    const body = p.add(new THREE.SphereGeometry(0.5, 40, 28), c, p.w / 2, h * 0.53, p.d * 0.47);
    body.scale.set(p.w, h * 0.94, p.d * 0.94);
    const mouth = (r: number, m2: THREE.Material, z: number) => {
      const o = p.add(new THREE.CylinderGeometry(r, r, 0.05, 36), m2, p.w / 2, h * 0.56, z);
      o.rotation.x = Math.PI / 2;
    };
    mouth(0.17, c, p.d - 0.075);
    mouth(0.145, mat('#4a4d52', 0.6), p.d - 0.07);
  },
  'scratching-post'(p, m, h) {
    const plush = mat(m.color!, 1);
    const rope = mat('#c3ab84', 1);
    const wood = mat('#b79a74', 0.7);
    p.box(wood, 0, p.w, 0, 0.03, 0, p.d, 0.01);
    p.cyl(rope, 0.045, h - 0.1, p.w * 0.62, (h - 0.1) / 2, p.d * 0.4);
    p.cyl(rope, 0.045, h * 0.55, p.w * 0.25, h * 0.275, p.d * 0.65);
    p.box(wood, 0.02, p.w * 0.85, h * 0.55, h * 0.55 + 0.02, p.d * 0.25, p.d * 0.95, 0.008);
    // Round basket on top
    const r = p.w * 0.36;
    p.cyl(plush, r, 0.03, p.w * 0.62, h - 0.085, p.d * 0.4);
    const ring = p.add(new THREE.TorusGeometry(r - 0.03, 0.035, 12, 36), plush, p.w * 0.62, h - 0.04, p.d * 0.4);
    ring.rotation.x = Math.PI / 2;
  },
  'pedal-bin'(p, m, h) {
    const c = mat(m.color!, 0.45);
    p.box(c, 0, p.w, 0.02, h * 0.55, 0, p.d, 0.03);
    p.box(c, 0, p.w, h * 0.555, h - 0.05, 0, p.d, 0.03);
    p.box(mat('#cfc9be', 0.35), 0, p.w, h - 0.045, h, 0, p.d, 0.02);
    p.box(M.steel, p.w * 0.35, p.w * 0.65, 0.02, 0.035, p.d, p.d + 0.04);
  },
  'coffee-maker'(p, m, h) {
    const c = mat(m.color!, 0.3);
    p.box(c, 0, p.w, 0, h, 0, p.d * 0.6, 0.02);
    p.box(c, 0.02, p.w - 0.02, h - 0.1, h, p.d * 0.5, p.d * 0.85, 0.02);
    p.box(M.steel, 0.02, p.w - 0.02, 0, 0.03, p.d * 0.6, p.d);
  },
  'shower-curtain'(p, m, h) {
    const made = SHOWER_CURTAINS[m.design as string];
    if (made) return made(p, m, h);
    const bar = p.cyl(M.white, 0.01, p.w, p.w / 2, h, p.d / 2);
    bar.rotation.z = Math.PI / 2;
    // Gathered at the right end
    for (let i = 0; i < 7; i++) p.cyl(mat('#f3f2ee', 0.9), 0.028, h, p.w - 0.05 - i * 0.045, h / 2, p.d / 2 + (i % 2 ? 0.018 : -0.018));
  },
  pergola(p, m, h) {
    const c = mat(m.color!, 0.5, 0.2);
    const g = 0.08;
    if (m.design === 'canopy') {
      // Flat slab held by the facade, on two posts in front
      p.box(c, 0, p.w, h - 0.18, h, 0, p.d);
      for (const x of [0.03, p.w - g - 0.03]) p.box(mat((m.legs as string) ?? '#26262a', 0.5), x, x + g, 0, h - 0.18, p.d - g - 0.03, p.d - 0.03);
      return;
    }
    for (const x of [0, p.w - g]) {
      for (const z of [0, p.d - g]) p.box(c, x, x + g, 0, h - 0.12, z, z + g);
      p.box(c, x, x + g, h - 0.12, h, 0, p.d);
    }
    for (const z of [0, p.d - g]) p.box(c, 0, p.w, h - 0.12, h, z, z + g);
    for (let i = 1; i < 5; i++) p.box(c, (i * p.w) / 5 - 0.025, (i * p.w) / 5 + 0.025, h - 0.08, h, 0, p.d);
    // Awning folded against the facade
    for (let i = 0; i < 4; i++) p.box(mat('#8b8e92', 0.95), 0.12, p.w - 0.12, h - 0.26 - (i % 2) * 0.03, h - 0.09, 0.1 + i * 0.07, 0.15 + i * 0.07, 0.02);
  },
  'rod-seat'(p, m, h) {
    const c = mat(m.color!, 0.5, 0.1);
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const o = p.add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), c);
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const [sy, f] = [0.4, p.d - 0.04];
    p.box(c, 0.04, p.w - 0.04, sy - 0.02, sy, 0.1, f, 0.008);
    // Wraparound back: top edge and rods down to the seat
    const edgeLine = [V(0, 0.6, f), V(0, h - 0.05, 0.1), V(0.12, h, 0), V(p.w - 0.12, h, 0), V(p.w, h - 0.05, 0.1), V(p.w, 0.6, f)];
    const base = [V(0.04, sy, f), V(0.04, sy, 0.16), V(0.12, sy, 0.1), V(p.w - 0.12, sy, 0.1), V(p.w - 0.04, sy, 0.16), V(p.w - 0.04, sy, f)];
    for (let i = 0; i < 5; i++) {
      bar(edgeLine[i], edgeLine[i + 1], 0.011);
      const n = Math.max(2, Math.round(edgeLine[i].distanceTo(edgeLine[i + 1]) / 0.055));
      for (let k = 0; k < n; k++) bar(edgeLine[i].clone().lerp(edgeLine[i + 1], k / n), base[i].clone().lerp(base[i + 1], k / n), 0.006);
    }
    for (const x of [0.06, p.w - 0.06]) for (const z of [0.12, f - 0.03]) bar(V(x, sy, z), V(x < 0.1 ? 0.02 : p.w - 0.02, 0, z < 0.2 ? 0.04 : f), 0.012);
  },
  booth(p, m, h) {
    const c = mat(m.color!, 0.85);
    p.box(c, 0, p.w, 0, h - 0.25, 0, p.d);
    const s = new THREE.Shape([new THREE.Vector2(-0.03, 0), new THREE.Vector2(p.w + 0.03, 0), new THREE.Vector2(p.w / 2, 0.25)]);
    p.add(new THREE.ExtrudeGeometry(s, { depth: p.d + 0.06, bevelEnabled: false }), mat('#6f716f', 0.8), 0, h - 0.25, -0.03);
    p.box(M.plinthOf, 0.2, p.w / 2 - 0.004, 0.05, h - 0.32, p.d, p.d + 0.02);
    p.box(M.plinthOf, p.w / 2 + 0.004, p.w - 0.2, 0.05, h - 0.32, p.d, p.d + 0.02);
    p.box(M.black, p.w / 2 - 0.05, p.w / 2 + 0.05, h * 0.45, h * 0.45 + 0.03, p.d + 0.02, p.d + 0.035);
  },
  'resin-cabinet'(p, m, h) {
    const c = mat(m.color!, 0.7);
    shelved(p, c, 0, p.w, 0, h, p.d - 0.02, 1, undefined, boxes);
    for (const [x0, x1, hinge, x] of [[0.02, p.w / 2 - 0.003, 'left', p.w / 2 - 0.05], [p.w / 2 + 0.003, p.w - 0.02, 'right', p.w / 2 + 0.03]] as const)
      p.leaf(hinge, [x0, x1, 0.05, h - 0.05], p.d, () => {
        p.box(c, x0, x1, 0.05, h - 0.05, p.d - 0.02, p.d, 0.008);
        p.box(M.black, x, x + 0.02, h * 0.5, h * 0.72, p.d, p.d + 0.015);
      });
  },
  'outdoor-unit': outdoorUnit,
  ...FITTED,
  ...WORKSHOP,
  ...VEHICLES,
  ...MOTORBIKES,
  ...MICROCARS,
};

/** How an item is drawn: by its own shape, if it has one, by its shop model, if known, or by its type */
export const builderOf = (m: Furniture): Constructor | undefined => (m.shape ? shaped : MODELS[m.model as string] ?? FURNITURE[m.type]);

/** Places each item by its centre and its turn in degrees (0 faces the south of the plan, 90 the east). */
export function furnish(d: Layout, base: (room: string) => number, wall?: (m: Furniture) => WallFinish | undefined, dress: (room: string) => Dressed = () => ({})): { furniture: THREE.Group; hanging: THREE.Group } {
  const furniture = new THREE.Group();
  // What is fixed to the ceiling is hidden with it so as not to cover the dollhouse view
  const hanging = new THREE.Group();
  for (const m of d.furniture) {
    const create = builderOf(m);
    if (!create) throw new Error(`Unknown type of furniture: ${m.type}`);
    const [w, f, h] = m.size;
    // Only what has no colour of its own takes that of its room
    const selected = dress(m.room);
    const p = new Piece(w, f, selected);
    (m.integrated && canIntegrate(m) && m.type !== 'microwave' ? integrated : create)(p, m, h);
    p.g.traverse((o) => o instanceof THREE.Mesh && o.material.map && Object.values(selected).includes(o.material) && projectOnto(o));
    reface(p.g, m);
    const led = m.led ? ledFor(m) : undefined;
    // Those with their own shape draw it as one more of their parts
    if (led && !m.shape) {
      if (led === 'under') drawUnder(p, 0);
      else drawInside(p, insideOf(m));
    }
    // A piece for the other side is the same one seen in a mirror
    const side = m.mirror ? -1 : 1;
    p.g.scale.x = side;
    p.g.position.set((-side * w) / 2, 0, -f / 2);
    const g = new THREE.Group();
    g.name = m.id;
    g.position.set(m.center[0], base(m.room) + (m.y ?? 0), m.center[1]);
    g.rotation.y = THREE.MathUtils.degToRad(m.turn);
    g.add(p.g);
    const finish = canBeLikeWall(m) && m.likeWall ? wall?.(m) : undefined;
    if (finish) dressAsWall(g, finish);
    (isFlush(m) ? hanging : furniture).add(g);
  }
  return { furniture, hanging };
}
