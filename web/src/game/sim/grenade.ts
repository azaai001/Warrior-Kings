import { rayWorld } from './collision';
import { direction } from './player';

/** `reach`: metres from the middle at which the blast is spent. Damage is out of 200 health. */
export const GRENADE = { speed: 13, lift: 0.2, gravity: 13, fuse: 2.2, damage: 230, core: 1.4, reach: 6.2, own: 0.6, size: 0.06, carried: 2 };
export interface Bomb { id: number; owner: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number }

/** Leaves the hand the way the thrower looks, a little upwards. */
export function toss(id: number, owner: number, at: [number, number, number], yaw: number, pitch: number): Bomb {
  const d = direction(yaw, Math.min(1.4, pitch + GRENADE.lift)), v = GRENADE.speed;
  return { id, owner, x: at[0], y: at[1], z: at[2], vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, fuse: GRENADE.fuse };
}
/** Fly, bounce and roll. Each axis is swept on its own, so it never passes through a wall. True when it touched something hard. */
export function roll(b: Bomb, dt: number): boolean {
  const r = GRENADE.size; let knock = false; b.fuse -= dt; b.vy -= GRENADE.gravity * dt;
  const sweep = (v: number, dx: number, dy: number, dz: number) => { const s = Math.sign(v) || 1, way = Math.abs(v) * dt, free = rayWorld(b.x, b.y, b.z, dx * s, dy * s, dz * s, way + r) - r; if (free >= way) return [v * dt, v]; if (Math.abs(v) > 1.2) knock = true; return [Math.max(0, free) * s, Math.abs(v) < 0.9 ? 0 : -v * 0.42]; };
  let go: number[];
  go = sweep(b.vx, 1, 0, 0); b.x += go[0]; b.vx = go[1]; go = sweep(b.vz, 0, 0, 1); b.z += go[0]; b.vz = go[1];
  const fell = b.vy; go = sweep(b.vy, 0, 1, 0); b.y += go[0]; b.vy = go[1];
  if (fell < 0 && b.vy >= 0) { const k = Math.exp(-(b.vy === 0 ? 4 : 14) * dt); b.vx *= k; b.vz *= k; }
  return knock;
}
/** What the blast does to somebody standing at x, y, z with their eyes `eye` above: nothing when a wall is between. */
export function blastAt(b: { x: number; y: number; z: number }, x: number, y: number, z: number, eye: number): number {
  const oy = b.y + 0.25, near = Math.hypot(x - b.x, y + eye * 0.55 - oy, z - b.z); if (near >= GRENADE.reach) return 0;
  const open = [0.3, 0.6, 1].some((k) => { const dx = x - b.x, dy = y + eye * k - oy, dz = z - b.z, d = Math.hypot(dx, dy, dz) || 1e-6; return rayWorld(b.x, oy, b.z, dx / d, dy / d, dz / d, d) >= d - 0.05; });
  return open ? GRENADE.damage * Math.min(1, 1 - (near - GRENADE.core) / (GRENADE.reach - GRENADE.core)) : 0;
}
