import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { faults, written } from '../server/pieces.mjs';
import { isLopsided, measure, shapeFaults } from '../server/shape.mjs';
import { checkPieces } from '../src/check';
import { finishOf } from '../src/finish';
import { Piece } from '../src/fixtures';
import { builderOf } from '../src/furniture';
import { LED, ledFor } from '../src/leds';
import { LEAF, leavesIn } from '../src/leaves';
import { isLamp, lightsOf } from '../src/lights';
import { measuresOf } from '../src/resize';
import { isSided } from '../src/sides';
import type { CatalogPiece, Furniture, Home, Layout } from '../src/types';

/** The example of the documentation, which has to stay right */
const doc = readFileSync(new URL('../docs/catalogue.md', import.meta.url), 'utf8');
const example = () => JSON.parse(doc.split('### A shape of its own')[1].split('```json')[1].split('```')[0]) as Record<string, unknown> & { shape: Record<string, unknown>[] };
const item = (p: object, more: object = {}) => ({ id: 'x', room: '', center: [0, 0], turn: 0, ...p, ...more }) as unknown as Furniture;
const box = (more: object = {}) => ({ form: 'box', x: [0, 'w'], y: [0, 'h'], z: [0, 'd'], ...more });
const piece = (shape: object[], more: object = {}) => ({ name: 'Thing', category: 'Storage', type: 'custom', size: [1, 0.4, 0.8], color: '#336699', shape, ...more });

function draw(m: Furniture) {
  const [w, d, h] = m.size;
  const p = new Piece(w, d);
  builderOf(m)!(p, m, h);
  return p.g;
}

describe('measurements', () => {
  it('adds and subtracts from the size, and runs nothing', () => {
    const size: Furniture['size'] = [2, 0.6, 1];
    expect(measure('w - 0.02', size)).toBeCloseTo(1.98);
    expect(measure('h/2 + d*0.5', size)).toBeCloseTo(0.8);
    expect(measure('0.75*w', size)).toBeCloseTo(1.5);
    expect(measure(0.3, size)).toBe(0.3);
    for (const x of ['', 'x', 'w -', '(w)', 'w**2', 'alert(1)', 'constructor', '1e9', null, [1]]) expect(measure(x, size)).toBeNaN();
  });
});

describe('a piece with its own shape', () => {
  it('that of the documentation is right and can be drawn', () => {
    const p = example();
    expect(faults(p)).toEqual([]);
    expect(checkPieces([{ ...p, id: 'mine/cabinet' } as unknown as CatalogPiece])).toEqual([]);
    const g = draw(item(p));
    expect(leavesIn(g)).toHaveLength(3);
    const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    expect([size.x, size.z, size.y].map((n) => Math.round(n * 100))).toEqual([120, 42, 85]);
  });

  it('follows the sizes it can be given', () => {
    const m = item(example(), { size: [1.8, 0.6, 1.1] });
    const size = new THREE.Box3().setFromObject(draw(m)).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1.8, 2);
    expect(measuresOf(m)!.limits).toEqual([[0.9, 1.8], [0.3, 0.6], [0.7, 1.1]]);
    expect(measuresOf(item(piece([box()])))).toBeNull();
  });

  it('has its light only when it is added', () => {
    const m = item(example());
    const lit = (g: THREE.Object3D) => g.getObjectsByProperty('name', LED).length;
    expect(ledFor(m)).toBe('under');
    expect(lit(draw(m))).toBe(0);
    expect(lit(draw({ ...m, led: true }))).toBe(1);
  });

  it('is a lamp if some part gives light', () => {
    const m = item(piece([box({ y: [0, 'h - 0.1'], paint: 'steel' }), { form: 'ball', light: true, x: [0, 'w'], y: ['h - 0.1', 'h'], z: [0, 'd'] }], { type: 'table-lamp' }), { y: 0.5, name: 'Lamp' });
    expect(isLamp(m)).toBe(true);
    expect(isLamp(item(piece([box()], { type: 'table-lamp' })))).toBe(false);
    const [light] = lightsOf({ lights: [], fixtures: [] } as unknown as Home, { furniture: [m] } as unknown as Layout);
    expect(light.spotlights).toHaveLength(1);
    expect(light.spotlights[0].at[1]).toBeCloseTo(1.25);
  });

  it('can be chosen for the other side only if it is not the same', () => {
    expect(isSided(item(piece([box()])))).toBe(false);
    const lopsided = piece([box({ y: [0, 0.1] }), box({ x: [0, 0.2] })]);
    expect(isSided(item(lopsided))).toBe(true);
    expect(isLopsided(piece([box({ x: [0, 0.2] }), box({ x: ['w - 0.2', 'w'] })]).shape, [1, 0.4, 0.8])).toBe(false);
  });

  it('takes the materials it says', () => {
    expect(finishOf(item(piece([box()], { takes: 'upholstery' })))).toBe('upholstery');
    expect(finishOf(item(piece([box()])))).toBeNull();
    expect(finishOf(item(piece([box()], { type: 'sideboard' })))).toBe('item');
    expect(finishOf(item(piece([box()], { type: 'sideboard', takes: 'none' })))).toBeNull();
  });

  it('is repeated, with what moves with its doors', () => {
    const p = piece([{ form: 'door', opens: 'down', x: [0, 'w'], y: [0, 'h/2'], z: [0, 'd'], repeat: 2, step: [0, 'h/2', 0], parts: [box({ y: [0, 0.1], paint: 'chrome' })] }]);
    expect(shapeFaults(p)).toEqual([]);
    const doors = draw(item(p)).children.filter((o) => o.name === LEAF);
    expect(doors).toHaveLength(2);
    expect(doors.map((o) => o.children.length)).toEqual([2, 2]);
  });

  it('is written with a part in each line', () => {
    const text = written(piece([box(), box()]));
    expect(text.split('\n').filter((l) => l.includes('"form"'))).toHaveLength(2);
    expect(JSON.parse(text)).toEqual(piece([box(), box()]));
  });
});

describe('what is wrong in a shape', () => {
  const wrong = (p: object) => faults(p).join('\n');
  it('says which part and why', () => {
    expect(wrong(piece([box({ x: [0, 'w + 0.1'] })]))).toContain('part 1 (box): “x” goes from 0 to 1.1, outside the width of the piece, which is 1');
    expect(wrong(piece([box({ x: [0, 'width'] })]))).toContain('a measurement is a number or a text');
    expect(wrong(piece([box({ x: [0, 0.5] })]))).toContain('they have to fill it');
    expect(wrong(piece([box({ colour: 'red' })]))).toContain('it has no “colour”');
    expect(wrong(piece([box({ paint: 'legs' })]))).toContain('which the piece does not have');
    expect(wrong(piece([{ form: 'cone' }]))).toContain('“form” has to be one of');
    expect(wrong(piece([{ form: 'door', opens: 'slide-left', x: [0, 'w'], y: [0, 'h'], z: [0, 'd'] }]))).toContain('no room to slide');
    expect(wrong(piece([{ form: 'door', opens: 'left', x: [0, 'w'], y: [0, 'h'], z: [0, 'd'], parts: [{ form: 'door' }] }]))).toContain('a door cannot go inside another');
  });

  it('looks also at the ends of what it can be resized to', () => {
    expect(wrong(piece([box(), box({ x: [0, 0.8] })], { resize: [[0.5, 1.2], null, null] }))).toContain('with a size of [0.5, 0.4, 0.8]');
    expect(wrong(piece([box()], { resize: [[1.2, 2], null, null] }))).toContain('“resize”');
  });

  it('has a limit, so that no file can stall whoever opens it', () => {
    expect(wrong(piece(Array.from({ length: 201 }, () => box())))).toContain('1 to 200 parts');
    expect(wrong(piece(Array.from({ length: 20 }, () => box({ repeat: 60, step: [0, 0, 0] }))))).toContain('the most are 500');
    expect(wrong(piece([box({ repeat: 1e9 })]))).toContain('“repeat”');
  });

  it('does not accept a type that does not exist', () => {
    const [m] = checkPieces([{ ...piece([box()], { type: 'sofaa' }), id: 'mine/x' } as unknown as CatalogPiece]);
    expect(m.what).toContain('there is no type “sofaa”');
  });
});
