import { atan2, cos, hypot, sin } from './exact';
export type Mask = 'none' | 'warrior' | 'idia';
export type Blade = 'ada' | 'rifle' | 'assault' | 'eben' | 'none';
export interface Body { x: number; z: number; yaw?: number; hp?: number }

const wrap = (a: number) => atan2(sin(a), cos(a));
const facing = (dx: number, dz: number) => atan2(-dx, -dz);

export type StrikeKind = 'slash' | 'cross' | 'cleave' | 'heavy' | 'counter';

export interface Strike {
  kind: StrikeKind;
  dur: number;
  hit: number;
  dmg: number;
  reach: number;
  arc: number;
  step: number;
  stagger: number;
  knock: number;
  hitstop: number;
  combo: number;
}

/** Opening diagonal, reverse cross, then a heavier cleave. First hit stays at the old 34 / 85 so mask tests hold. */
export const COMBO: Strike[] = [
  { kind: 'slash', dur: 0.4, hit: 0.13, dmg: 34, reach: 2.55, arc: 1.12, step: 2.15, stagger: 0.28, knock: 0.34, hitstop: 0.042, combo: 0 },
  { kind: 'cross', dur: 0.36, hit: 0.12, dmg: 36, reach: 2.62, arc: 1.22, step: 1.95, stagger: 0.34, knock: 0.42, hitstop: 0.05, combo: 1 },
  { kind: 'cleave', dur: 0.56, hit: 0.2, dmg: 48, reach: 2.95, arc: 1.42, step: 2.45, stagger: 0.62, knock: 0.88, hitstop: 0.09, combo: 2 },
];
export const HEAVY: Strike = { kind: 'heavy', dur: 0.7, hit: 0.32, dmg: 64, reach: 3.15, arc: 1.28, step: 2.85, stagger: 0.78, knock: 1.08, hitstop: 0.11, combo: -1 };
export const COUNTER: Strike = { kind: 'counter', dur: 0.34, hit: 0.09, dmg: 42, reach: 2.75, arc: 1.25, step: 2.35, stagger: 0.44, knock: 0.52, hitstop: 0.06, combo: -1 };

export const BUFFER = 0.2;
export const CHAIN = 0.24;
export const HOLD_HEAVY = 0.34;
export const DODGE_TIME = 0.28;
export const DODGE_IFRAME = 0.22;
export const DODGE_RECOVER = 0.18;
export const COUNTER_WINDOW = 0.3;
export const SWING = COMBO[0].dur;
export const SWING_HIT = COMBO[0].hit;

export const maskMul = (mask: Mask) => (mask === 'none' ? 1 : 85 / 34);
export const strikeDamage = (s: Strike, mask: Mask, weapon: Blade) => s.dmg * maskMul(mask) * (weapon === 'eben' ? 0.5 : 1);

export function strikeOf(kind: StrikeKind, combo = 0): Strike {
  if (kind === 'heavy') return HEAVY;
  if (kind === 'counter') return COUNTER;
  return COMBO[Math.max(0, Math.min(2, combo))]!;
}

export function nextCombo(combo: number) {
  return combo >= 2 ? 0 : combo + 1;
}

/** Soft lock: nearest hostile in front of the look direction. */
export function magnet<T extends Body>(hero: { x: number; z: number }, foes: T[], yaw: number, max = 4.4) {
  let best: T | null = null, score = 1.35;
  for (const a of foes) {
    const d = hypot(a.x - hero.x, a.z - hero.z);
    if (d > max || d < 0.05) continue;
    const y = facing(a.x - hero.x, a.z - hero.z), q = Math.abs(wrap(y - yaw)) + d * 0.09;
    if (q < score) { score = q; best = a; }
  }
  return best;
}

export function inFront(hero: { x: number; z: number; yaw: number }, a: { x: number; z: number }, arc = 1.2) {
  return Math.abs(wrap(facing(a.x - hero.x, a.z - hero.z) - hero.yaw)) <= arc;
}
