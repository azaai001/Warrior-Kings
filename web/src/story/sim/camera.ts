import { CITY, clear, type Map2D } from './place';

export interface RigOpts {
  combat?: number;
  sprint?: number;
  lockX?: number;
  lockZ?: number;
  /** Near a wall only move closer or in behind, never round the fighter or to the left shoulder: in the arena the view must hold still to shoot. */
  steady?: boolean;
}

export interface Rig {
  x: number; y: number; z: number; back: number;
  lookX: number; lookY: number; lookZ: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far a camera ray stays clear of walls, lamps and trees. Samples lens height, not stall tops. */
export function cameraClear(map: Map2D, ax: number, az: number, bx: number, bz: number) {
  let k = 1;
  for (const y of [1.35, 1.75, 2.1]) k = Math.min(k, clear(map, ax, az, bx, bz, y));
  return k;
}

const PAD = 0.34;
/** True when a camera-sized probe sits inside a wall, house, lamp or tree. */
export function cameraInside(map: Map2D, x: number, z: number, y: number, pad = PAD) {
  for (const [x0, z0, x1, z1, h] of map.boxes) if (h >= y && x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad) return true;
  for (const [cx, cz, r, h] of map.circles) if (h >= y && Math.hypot(x - cx, z - cz) < r + pad) return true;
  return false;
}

function place(x: number, z: number, yaw: number, pitch: number, aim: number, map: Map2D, side: number, dist: number) {
  const s = Math.sin(yaw), c = Math.cos(yaw), back = dist * Math.cos(pitch);
  const up = 1.78 - 0.08 * aim - Math.sin(pitch) * dist;
  const px = x + c * side, pz = z - s * side;
  const raw = cameraClear(map, px, pz, px + s * back, pz + c * back);
  let k = raw < 1 ? Math.max(0.08, raw * 0.88) : 1;
  let cx = px + s * back * k, cz = pz + c * back * k, cy = Math.max(0.55, 1.78 + (up - 1.78) * k);
  for (let i = 0; i < 10 && cameraInside(map, cx, cz, cy); i++) { k *= 0.82; cx = px + s * back * k; cz = pz + c * back * k; cy = Math.max(0.55, 1.78 + (up - 1.78) * k); }
  return { x: cx, y: cy, z: cz, back: Math.hypot(cx - x, cz - z), k, raw: cameraInside(map, cx, cz, cy) ? 0 : raw };
}

/** When the wall is behind the hero, park the camera on a free spot around them instead of inside the body. */
function orbit(x: number, z: number, yaw: number, map: Map2D, preferX: number, preferZ: number) {
  let best: { x: number; z: number; y: number; back: number } | null = null, score = Infinity;
  for (const r of [1.7, 2.3, 2.9, 3.5]) for (let i = 0; i < 18; i++) {
    const a = yaw + (i - 9) * 0.32, cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r, y = 1.85;
    if (cameraInside(map, cx, cz, y)) continue;
    const behind = (cx - x) * Math.sin(yaw) + (cz - z) * Math.cos(yaw);
    const d = Math.hypot(cx - preferX, cz - preferZ) + Math.abs(i - 9) * 0.04 - behind * 1.4;
    if (d < score) { score = d; best = { x: cx, z: cz, y, back: r }; }
  }
  return best;
}

/**
 * Third-person camera: over the right shoulder, closer when aiming.
 * Shared so shots land where the crosshair points.
 */
export function rig(x: number, z: number, yaw: number, pitch: number, aim: number, map: Map2D = CITY, opts: RigOpts = {}): Rig {
  const combat = opts.combat ?? 0, sprint = opts.sprint ?? 0;
  const side = 0.5 + 0.22 * aim + 0.08 * combat;
  const dist = 3.6 - 1.75 * aim + 0.95 * combat + 0.22 * sprint;
  let best = place(x, z, yaw, pitch, aim, map, side, dist + 0.12 * combat);
  if (best.raw < 0.72 || best.back < 1.45) {
    for (const alt of opts.steady ? [side * 0.7, side * 0.4, 0.12] : [side * 0.35, -side * 0.55, 0.12, -0.2, side + 0.35]) {
      const q = place(x, z, yaw, pitch, aim, map, alt, dist);
      if (q.raw > best.raw + 0.05 || (q.raw >= best.raw && q.back > best.back + 0.15)) best = q;
    }
  }
  if (!opts.steady && (best.back < 1.35 || cameraInside(map, best.x, best.z, best.y))) {
    const spun = orbit(x, z, yaw, map, best.x, best.z);
    if (spun) best = { ...best, ...spun, raw: 1 };
    else {
      for (let i = 0; i < 12; i++) {
        const a = yaw + i * Math.PI / 6, cx = x + Math.sin(a) * 1.6, cz = z + Math.cos(a) * 1.6;
        if (!cameraInside(map, cx, cz, 2.2)) { best = { ...best, x: cx, y: 2.35, z: cz, back: 1.6, raw: 1 }; break; }
      }
    }
  }
  let lookX = x - Math.sin(yaw) * 4, lookY = 1.52 + Math.sin(pitch) * 2.2, lookZ = z - Math.cos(yaw) * 4;
  if (opts.lockX !== undefined && opts.lockZ !== undefined) {
    lookX += (opts.lockX - lookX) * 0.42;
    lookZ += (opts.lockZ - lookZ) * 0.42;
    lookY = 1.48;
  }
  return { x: best.x, y: best.y, z: best.z, back: best.back, lookX, lookY, lookZ };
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
