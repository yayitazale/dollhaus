import { lids } from './fitting';
import { inside } from './geometry';
import type { Furniture, Home, Point } from './types';
import { wallFaces } from './wall';

const mm = (n: number) => Math.round(n * 1000) / 1000;

/** How thick a picture is, and what it takes up on its wall */
export const THICK = 0.021;
const HUNG = 0.03;
/** Its frame and its mount, if nothing else is said, and the most they can be */
export const FRAME = { usual: 0.018, most: 0.1, color: '#1b1b1b' };
export const MOUNT = { usual: 0.05, most: 0.25, color: '#f4f1ea' };
/** What is always left to be seen of the picture */
const LEAST_SEEN = 0.04;
export const PICTURE_LIMITS: [number, number] = [0.1, 2.5];

export const isPicture = (m: Pick<Furniture, 'type'>) => m.type === 'picture';
/** Whether it stands on something, or on the floor, with its top against the wall */
export const isLeaning = (m: Furniture) => isPicture(m) && !!m.leans;

/** Width of its frame and of its mount, with what they leave to be seen */
export function bordersOf(m: Furniture): { frame: number; mount: number } {
  const free = Math.max(0, (Math.min(m.size[0], m.size[2]) * (m.lozenge ? Math.SQRT1_2 : 1) - LEAST_SEEN) / 2);
  const frame = Math.min((m.frameWidth as number | undefined) ?? FRAME.usual, free);
  return { frame, mount: Math.min((m.mountWidth as number | undefined) ?? 0, free - frame) };
}

/** How far from the wall the foot of a leaning one is: some eight degrees, and less if it is tall */
const depthOf = (height: number) => mm(THICK + Math.min(height * Math.sin((8 * Math.PI) / 180), 0.18));
/** How much it leans, in radians */
export const leanOf = (m: Furniture) => (isLeaning(m) ? Math.asin(Math.min(1, (m.size[1] - THICK) / m.size[2])) : 0);

/** With the depth that suits it, and its back where it was */
export function fitDepth(m: Furniture): Furniture {
  const depth = m.leans ? depthOf(m.size[2]) : HUNG;
  if (depth === m.size[1]) return m;
  const [a, k] = [(m.turn * Math.PI) / 180, (depth - m.size[1]) / 2];
  return { ...m, size: [m.size[0], depth, m.size[2]], center: [mm(m.center[0] + Math.sin(a) * k), mm(m.center[1] + Math.cos(a) * k)] as Point };
}

/** The highest thing under it on which it could stand, or the floor */
export function supportOf(m: Furniture, all: Furniture[], v: Home): number {
  return Math.max(0, ...lids(all.filter((q) => q.id !== m.id), v).filter((l) => l.height < 1.5 && l.outlines.some((c) => inside(m.center, c))).map((l) => mm(l.height)));
}
/** Standing on what is under it, and leaning against its wall */
export function leaned(m: Furniture, all: Furniture[], v: Home): Furniture {
  const a = fitDepth({ ...m, leans: true });
  return { ...a, y: supportOf(a, all, v) };
}
export const hung = (m: Furniture): Furniture => fitDepth({ ...m, leans: false });

/** How near what is under it a picture has to be left to stand there instead of hanging */
const PULL = 0.12;
/** On its way along the wall: near the edge of the wall with some furniture or with the floor it stands there, and higher it hangs */
export function standing(m: Furniture, all: Furniture[], v: Home): Furniture {
  if (!isPicture(m)) return m;
  const a = leaned(m, all, v);
  return m.y! < a.y! + PULL ? a : hung(m);
}

/** Whether there is wall behind it for its top to lean against */
export function hasWallBehind(m: Furniture, v: Home): boolean {
  const a = (m.turn * Math.PI) / 180;
  const back: Point = [m.center[0] - (Math.sin(a) * m.size[1]) / 2, m.center[1] - (Math.cos(a) * m.size[1]) / 2];
  const top = (m.y ?? 0) + m.size[2] * Math.cos(leanOf(m)) - 0.01;
  return wallFaces(v).some((c) => {
    const [u, s] = c.axis === 'x' ? back : [back[1], back[0]];
    return Math.abs(s - c.pos) < 0.05 && c.normal * (c.axis === 'x' ? Math.cos(a) : Math.sin(a)) > 0.99 && u >= c.u0 && u <= c.u1 && c.y0 <= top && c.y1 >= top;
  });
}
/** Whether what it stands on is still there */
export const hasSupport = (m: Furniture, all: Furniture[], v: Home) =>
  !m.y || lids(all.filter((q) => q.id !== m.id), v).some((l) => Math.abs(l.height - m.y!) < 0.03 && l.outlines.some((c) => inside(m.center, c)));
