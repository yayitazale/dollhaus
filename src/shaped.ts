import * as THREE from 'three';
import { resolved, slideRoom, type Part } from '../server/shape.mjs';
import { M, type Piece } from './fixtures';
import { boxes, crockery, drawer, hollow } from './inside';
import { LED, LED_GLOW } from './leds';
import { gloss, mat } from './paint';
import { tube } from './shapes';
import type { Furniture } from './types';

/** Draws a piece that describes its own shape. What each part can say is checked in `server/shape.mjs`. */

const NAMED: Record<string, () => THREE.MeshStandardMaterial> = {
  steel: () => M.steel, black: () => M.black, white: () => M.white, glass: () => M.glazing, mirror: () => M.mirror,
  wood: () => M.wood, oak: () => M.oak, 'light-oak': () => M.lightOak, fabric: () => M.fabric, porcelain: () => M.porcelain, wicker: () => M.wicker,
  chrome: () => mat('#d8dadc', 0.14, 1),
};
/** Roughness and metalness. Metal does not take the material chosen for the piece. */
const SURFACE: Record<string, [number, number]> = { matt: [0.85, 0], satin: [0.5, 0], gloss: [0.15, 0], metal: [0.3, 0.75] };

function paintOf(q: Part, m: Furniture): THREE.MeshStandardMaterial {
  const paint = q.paint ?? 'color';
  const color = paint.startsWith('#') ? paint : ((m[paint] as string | undefined) ?? m.color ?? '#d8d5cf');
  if (q.light) return gloss(NAMED[paint] ? '#f6f1e6' : color, 1.1);
  return NAMED[paint]?.() ?? mat(color, ...SURFACE[q.surface ?? 'satin']);
}

/** Sizes and centre of the box of a part */
const boxOf = ({ x, y, z }: Part) => ({
  size: [x![1] - x![0], y![1] - y![0], z![1] - z![0]] as [number, number, number],
  centre: [(x![0] + x![1]) / 2, (y![0] + y![1]) / 2, (z![0] + z![1]) / 2] as [number, number, number],
});

/** A cylinder that fills a box along an axis: oval if the box is not square across, and narrower at the ends `taper` says */
function cylinder(q: Part) {
  const { size: [w, h, d] } = boxOf(q);
  const [start, end] = q.taper ?? [1, 1];
  const g = new THREE.CylinderGeometry(end / 2, start / 2, 1, 32);
  if (q.axis === 'x') g.rotateZ(-Math.PI / 2);
  else if (q.axis === 'z') g.rotateX(Math.PI / 2);
  return g.scale(w, h, d);
}

/** An outline seen from the front, from the top or from a side, with the thickness of its box the other way */
function panel(q: Part) {
  const { size: [w, h, d] } = boxOf(q);
  const [across, up, thick] = q.face === 'front' ? [w, h, d] : q.face === 'top' ? [w, d, h] : [d, h, w];
  const outline = new THREE.Shape(q.outline!.map(([u, v]) => new THREE.Vector2((u - 0.5) * across, (v - 0.5) * up)));
  const g = new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);
  // From the top, up in the outline is towards the front; from a side, across is from the back to the front
  if (q.face === 'top') {
    g.rotateX(Math.PI / 2);
  } else if (q.face === 'side') g.rotateY(-Math.PI / 2);
  return g;
}

/** Hollow body open at the front, with its shelves and what is kept on them */
function cabinet(p: Piece, q: Part, m: THREE.Material, seed: number) {
  const [[x0, x1], [y0, y1], [z0, z1]] = [q.x!, q.y!, q.z!];
  const t = q.thick ?? 0.018;
  hollow(p, m, x0, x1, y0, y1, z0, z1, t);
  const shelves = q.shelves ?? 0;
  const step = (y1 - y0 - t) / (shelves + 1);
  const fill = q.holds === 'crockery' ? crockery : q.holds === 'boxes' ? boxes : null;
  for (let i = 0; i <= shelves; i++) {
    const y = y0 + i * step;
    // Set back, so that a door does not touch them
    if (i) p.box(m, x0 + t, x1 - t, y, y + t, z0 + t, z1 - 0.012);
    if (fill && x1 - x0 > 0.2 && z1 - z0 > 0.15 && step - t > 0.08) fill(p, x0 + 0.04, x1 - 0.04, y + t, z0 + 0.03, z1 - 0.04, step - t, seed + i);
  }
}

export function shaped(p: Piece, m: Furniture) {
  const size = m.size;
  const draw = (q: Part, seed: number) => {
    // The light it can have as an option is only there when it has been added
    if (q.led) {
      if (!m.led) return;
      const own = p.g;
      const g = (p.g = new THREE.Group());
      solid({ ...q, led: undefined }, LED_GLOW(), seed);
      p.g = own;
      for (const o of [...g.children] as THREE.Mesh[]) {
        o.name = LED;
        o.castShadow = false;
        own.add(o);
      }
      return;
    }
    solid(q, paintOf(q, m), seed);
  };
  const solid = (q: Part, material: THREE.MeshStandardMaterial, seed: number) => {
    if (q.form === 'tube') return void tube(p, material, q.points!, q.radius!, q.bend ?? 0.03);
    const { size: [w, h, d], centre } = boxOf(q);
    const [[x0, x1], [y0, y1], [z0, z1]] = [q.x!, q.y!, q.z!];
    // Corners no rounder than half of the thinnest side
    const round = Math.min(q.round ?? 0, Math.min(w, h, d) * 0.49);
    if (q.form === 'box') p.box(material, x0, x1, y0, y1, z0, z1, round);
    else if (q.form === 'cylinder') p.add(cylinder(q), material, ...centre);
    else if (q.form === 'ball') p.add(new THREE.SphereGeometry(0.5, 32, 22).scale(w, h, d), material, ...centre);
    else if (q.form === 'panel') p.add(panel(q), material, ...centre);
    else if (q.form === 'cabinet') cabinet(p, q, material, seed);
    else {
      const front = () => {
        p.box(material, x0, x1, y0, y1, z0, z1, round);
        q.parts!.forEach((c, i) => draw(c, seed + i));
      };
      if (q.opens === 'out') drawer(p, material, x0, x1, y0, y1, z0, z1, front, z0 - 0.05, q.holds ?? 'nothing');
      else p.leaf(q.opens!, [x0, x1, y0, y1], z1, front, q.opens!.startsWith('slide') ? slideRoom(q, size) : undefined);
    }
  };
  resolved(m.shape!, size).forEach(draw);
}
