import { atan2, cos, exp, sin } from './exact';
const wrap = (a: number) => atan2(sin(a), cos(a));

export const WALK = 4.2;
export const SPRINT = 8.15;
export const TACTICAL = 8.85;
export const AIM_SPEED = 1.9;
export const GHOST_SPEED = 2.45;
export const DODGE_SPEED = 11.4;
export const SWING_SPEED = 1.55;

/** Frame-rate independent approach. Higher rate is snappier. */
export const approach = (cur: number, target: number, dt: number, rate: number) => cur + (target - cur) * (1 - exp(-rate * dt));

export function turnToward(yaw: number, want: number, dt: number, rate: number) {
  return yaw + wrap(want - yaw) * (1 - exp(-rate * dt));
}

export function accelRate(opts: { dodge: boolean; sprint: boolean; moving: boolean; aim: boolean }) {
  if (opts.dodge) return 28;
  if (!opts.moving) return opts.aim ? 16 : 18;
  if (opts.sprint) return 11.5;
  return 15;
}

export function turnRate(opts: { combat: boolean; sprint: boolean; aiming: boolean; speed: number }) {
  if (opts.aiming) return 18;
  if (opts.combat) return 16;
  if (opts.sprint) return 9.5;
  if (opts.speed > 3.2) return 13;
  return 15;
}

export function moveSpeed(opts: { ghost: boolean; dodge: boolean; swing: boolean; aim: number; sprint: boolean; tactical: boolean }) {
  if (opts.ghost) return GHOST_SPEED;
  if (opts.dodge) return DODGE_SPEED;
  if (opts.swing) return SWING_SPEED;
  if (opts.aim > 0.5) return AIM_SPEED;
  if (opts.tactical) return TACTICAL;
  if (opts.sprint) return SPRINT;
  return WALK;
}
