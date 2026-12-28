import { CITY, clear, type Map2D } from './place';

export interface RigOpts {
  combat?: number;
  sprint?: number;
  lockX?: number;
  lockZ?: number;
}

export interface Rig {
  x: number; y: number; z: number; back: number;
  lookX: number; lookY: number; lookZ: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far a camera ray stays clear of walls, lamps and trees. Samples a few heights so the lens never sits in a wall. */
export function cameraClear(map: Map2D, ax: number, az: number, bx: number, bz: number) {
  let k = 1;
  for (const y of [0.55, 1.2, 1.7, 2.15]) k = Math.min(k, clear(map, ax, az, bx, bz, y));
  return k;
}

/**
 * Third-person camera: over the right shoulder, closer when aiming.
 * Shared so shots land where the crosshair points.
 */
export function rig(x: number, z: number, yaw: number, pitch: number, aim: number, map: Map2D = CITY, opts: RigOpts = {}): Rig {
  const combat = opts.combat ?? 0, sprint = opts.sprint ?? 0;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const side = 0.5 + 0.22 * aim + 0.08 * combat;
  const dist = 3.6 - 1.75 * aim + 0.95 * combat + 0.22 * sprint;
  const back = dist * Math.cos(pitch);
  const up = 1.78 - 0.08 * aim - Math.sin(pitch) * dist + 0.12 * combat;
  const px = x + c * side, pz = z - s * side;
  const raw = cameraClear(map, px, pz, px + s * back, pz + c * back);
  const k = Math.max(0.12, raw * (raw < 1 ? 0.86 : 1));
  let lookX = x - Math.sin(yaw) * 4, lookY = 1.52 + Math.sin(pitch) * 2.2, lookZ = z - Math.cos(yaw) * 4;
  if (opts.lockX !== undefined && opts.lockZ !== undefined) {
    lookX += (opts.lockX - lookX) * 0.42;
    lookZ += (opts.lockZ - lookZ) * 0.42;
    lookY = 1.48;
  }
  return { x: px + s * back * k, y: Math.max(0.35, 1.78 + (up - 1.78) * k), z: pz + c * back * k, back: back * k, lookX, lookY, lookZ };
}

export function spring(cur: number, target: number, dt: number, rate: number) {
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}

export function followRate(cut: boolean, combat: number) {
  if (cut) return 40;
  return 11 + combat * 3;
}

export function fieldOfView(opts: { aim: number; sprint: number; tactical: number; combat: number; calm: boolean }) {
  const motion = opts.calm ? 0 : 1;
  return 62 - opts.aim * 17 + (5.4 * opts.sprint + 3.2 * opts.tactical + 2.1 * opts.combat) * motion;
}

export function combatBlend(foes: number, swinging: boolean) {
  if (foes <= 0 && !swinging) return 0;
  return Math.min(1, 0.28 + foes * 0.12 + (swinging ? 0.18 : 0));
}

export function lockTarget(hero: { x: number; z: number }, foes: { id: number; x: number; z: number; hp: number }[], yaw: number, locked: number) {
  const live = foes.filter((a) => a.hp > 0);
  if (locked) {
    const keep = live.find((a) => a.id === locked);
    if (keep && Math.hypot(keep.x - hero.x, keep.z - hero.z) < 16) return keep;
  }
  let best: (typeof live)[0] | null = null, score = Infinity;
  for (const a of live) {
    const d = Math.hypot(a.x - hero.x, a.z - hero.z);
    if (d > 14) continue;
    const y = Math.atan2(-(a.x - hero.x), -(a.z - hero.z));
    const q = d + Math.abs(wrap(y - yaw)) * 4.2;
    if (q < score) { score = q; best = a; }
  }
  return best;
}
