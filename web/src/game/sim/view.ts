import { cameraInside, rig, spring } from '../../story/sim/camera';
import type { Box, Circle, Map2D } from '../../story/sim/place';
import { level, perLevel } from './level';
import { rayCylinder, rayWorld } from './collision';
import { EYE, direction } from './player';

/** The arena as the story's camera sees it. Its circles have no height there, so barrels and wells are left out. */
export const ARENA: Map2D = { boxes: [], circles: [], bounds: { x0: 0, z0: 0, x1: 0, z1: 0 } };
perLevel(() => {
  const h = level.half; ARENA.boxes = level.colliders.boxes as Box[]; ARENA.circles = (level.colliders.circles as Circle[]).filter((c) => c[3] > 1.5);
  ARENA.bounds = { x0: -h, z0: -h, x1: h, z1: h + 2 };
});
type V3 = [number, number, number];
interface Stand { x: number; y: number; z: number; eye: number }

/** Follows a fighter with the story's camera: over the right shoulder, closer when aiming, pulled in by walls. */
export class Shoulder {
  private at: { side: number; up: number; back: number } | null = null;
  /** The next frame starts in place instead of gliding there. */
  cut() { this.at = null; }
  follow(b: Stand, yaw: number, pitch: number, o: { aim: number; sprint: number; combat: number }, dt: number): V3 {
    const r = rig(b.x, b.z, yaw, pitch, o.aim, ARENA, { sprint: o.sprint, combat: o.combat, steady: true }), s = Math.sin(yaw), c = Math.cos(yaw), dx = r.x - b.x, dz = r.z - b.z;
    // Crouching lowers the view less than the body, so somebody in cover can still watch over it.
    const to = { side: dx * c - dz * s, up: Math.max(0.5, r.y + (b.eye - EYE.stand) * 0.4), back: dx * s + dz * c }, a = (this.at ??= { ...to });
    a.side = spring(a.side, to.side, dt, 11); a.up = spring(a.up, to.up, dt, 11); a.back = spring(a.back, to.back, dt, to.back < a.back ? 26 : 8);
    const place = (p: typeof to): V3 => [b.x + c * p.side + s * p.back, b.y + p.up, b.z - s * p.side + c * p.back];
    const now = place(a); if (!cameraInside(ARENA, now[0], now[2], now[1], 0.12)) return now;
    this.at = to; return place(to);
  }
}

/** How solid to draw the player's own fighter, 0.2 to 1: they fade when the camera is close or right behind them, where they would hide the crosshair. */
export function solidity(cam: V3, b: Stand, yaw: number): number {
  const dx = cam[0] - b.x, dy = cam[1] - b.y - b.eye, dz = cam[2] - b.z, ease = (v: number, a: number, z: number) => { const k = Math.max(0, Math.min(1, (v - a) / (z - a))); return k * k * (3 - 2 * k); };
  return 0.2 + 0.8 * Math.min(ease(Math.hypot(dx, dy, dz), 0.8, 1.6), ease(dx * Math.cos(yaw) - dz * Math.sin(yaw), 0.1, 0.42));
}

export interface Sight { yaw: number; pitch: number; /** Enemy under the crosshair, or 0. */ foe: number; /** Something stands between the gun and what the crosshair is on. */ blocked: boolean }
/**
 * Shots leave from a fighter's eyes, but the crosshair belongs to a camera beside them. This finds what the crosshair is on
 * and which way the fighter must face to hit it.
 */
export function sight(cam: V3, yaw: number, pitch: number, b: Stand, foes: readonly (Stand & { id: number })[]): Sight {
  const d = direction(yaw, pitch), e: V3 = [b.x, b.y + b.eye, b.z];
  // Start level with the fighter: nothing behind them can be aimed at.
  const skip = Math.max(0, (e[0] - cam[0]) * d[0] + (e[1] - cam[1]) * d[1] + (e[2] - cam[2]) * d[2]) + 0.35, o: V3 = [cam[0] + d[0] * skip, cam[1] + d[1] * skip, cam[2] + d[2] * skip];
  let t = rayWorld(...o, ...d, 90), foe = 0;
  for (const f of foes) { const q = rayCylinder(...o, ...d, f.x, f.z, 0.34, f.y, f.y + f.eye + 0.18); if (q < t) { t = q; foe = f.id; } }
  t = Math.max(t, 1.5);
  const x = o[0] + d[0] * t - e[0], y = o[1] + d[1] * t - e[1], z = o[2] + d[2] * t - e[2], n = Math.hypot(x, y, z) || 1;
  const blocked = rayWorld(...e, x / n, y / n, z / n, n) < n - 0.7;
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), foe: blocked ? 0 : foe, blocked };
}
/** The same steps over the ground, told by somebody facing `by` radians further left. */
export function turned(mx: number, mz: number, by: number): [number, number] {
  const n = Math.max(1, Math.hypot(mx, mz)), s = Math.sin(by), c = Math.cos(by);
  return [(mx * c + mz * s) / n, (mz * c - mx * s) / n];
}
