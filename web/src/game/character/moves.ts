import type { WeaponId } from '../sim/weapons';

/**
 * What hands do at a weapon, as keys over 0..1. A key is a time, the space its point is in, and the point:
 * `home` is the hand's own hold, `gun` is weapon space (muzzle at -Z, right at +X), `hips` and `chest` are offsets from
 * that joint in the body's space (forward at +Z, left at +X).
 */
export type Space = 'home' | 'gun' | 'hips' | 'chest';
export type HandKey = readonly [t: number, space: Space, x?: number, y?: number, z?: number];
/** Time, then how far the weapon shifts (left, up, forward) and turns (muzzle down, left, and its underside to the left). */
export type GunKey = readonly [t: number, x: number, y: number, z: number, pitch: number, yaw: number, roll: number];
export interface Drill { gun: readonly GunKey[]; left: readonly HandKey[]; right: readonly HandKey[] }

const HOME: readonly HandKey[] = [[0, 'home'], [1, 'home']], STILL: readonly GunKey[] = [[0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]];
/** Where the left hand takes hold of the repeater's magazine, and when it leaves the gun, is swapped at the belt, and goes home. */
export const MAGAZINE = { at: [0, -0.09, -0.16] as const, out: 0.17, gone: 0.4, fresh: 0.48, in: 0.73 };

/** The same for the M4, in the time of its own recording. */
export const STANAG = { at: [0, -0.085, -0.146] as const, out: 0.28, gone: 0.4, fresh: 0.45, in: 0.72 };

/** The marksman rifle is loaded like the M4, its magazine a little further along. */
const FURTHER = -0.022, along = (k: HandKey): HandKey => (k[1] === 'gun' ? [k[0], 'gun', k[2]!, k[3]!, k[4]! + FURTHER] : k);
export const BOX = { ...STANAG, at: [STANAG.at[0], STANAG.at[1], STANAG.at[2] + FURTHER] as const };

export const RELOADS: Partial<Record<WeaponId, Drill>> = {
  repeater: { // old magazine out, a fresh one from the belt, then the cocking handle
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, 0.02, -0.02, 0, -0.32, -0.12, 0.5], [0.7, 0.02, -0.02, 0, -0.32, -0.12, 0.5], [0.735, 0.02, 0.01, 0, -0.38, -0.12, 0.46], [0.8, 0, -0.01, 0, -0.12, 0, -0.18], [0.9, 0, -0.01, -0.02, -0.1, 0, -0.18], [1, 0, 0, 0, 0, 0, 0]],
    left: [[0, 'home'], [0.12, 'gun', ...MAGAZINE.at], [0.17, 'gun', ...MAGAZINE.at], [0.25, 'gun', 0, -0.27, -0.12], [0.4, 'hips', 0.21, 0.03, 0.17], [0.48, 'hips', 0.21, 0.03, 0.17], [0.62, 'gun', 0, -0.25, -0.14], [0.71, 'gun', ...MAGAZINE.at], [0.76, 'gun', ...MAGAZINE.at], [0.86, 'home'], [1, 'home']],
    right: [[0, 'home'], [0.76, 'home'], [0.82, 'gun', 0.045, 0.06, -0.1], [0.87, 'gun', 0.055, 0.06, 0.02], [0.9, 'gun', 0.05, 0.06, -0.04], [0.97, 'home'], [1, 'home']],
  },
  carbine: { // recorded with the M4 (scripts/models/m4.py): tipped over, magazine out and a fresh one in, a slap from below, and back up
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.06, 0, -0.006, 0.013, 0.02, 0.006, -0.08], [0.11, 0, 0.021, 0.021, -0.11, 0.033, 0.17], [0.17, 0, 0.03, 0.001, -0.217, 0.11, 0.425], [0.28, 0, 0.006, -0.007, -0.167, 0.09, 0.413], [0.34, 0.002, -0.012, -0.007, -0.061, 0.06, 0.377], [0.39, 0.003, -0.009, -0.007, -0.066, 0.06, 0.302], [0.45, 0.001, 0.015, -0.006, -0.209, 0.098, 0.348], [0.5, 0, 0.025, -0.006, -0.256, 0.139, 0.486], [0.6, 0, 0.011, -0.007, -0.176, 0.091, 0.456], [0.66, 0.001, 0.003, -0.006, -0.21, 0.102, 0.456], [0.72, 0.001, 0.013, -0.006, -0.169, 0.073, 0.422], [0.77, 0, 0.009, -0.006, -0.167, 0.067, 0.395], [0.83, 0, -0.02, 0.003, 0.006, 0.019, 0.277], [0.88, 0, -0.017, 0.018, 0.065, 0.017, 0.04], [0.94, 0, 0.004, 0.006, -0.016, -0.009, -0.022], [1, 0, 0, 0, 0, 0, 0]],
    left: [[0, 'home'], [0.06, 'home'], [0.2, 'gun', ...STANAG.at], [0.28, 'gun', ...STANAG.at], [0.34, 'gun', -0.014, -0.29, -0.122], [0.4, 'hips', 0.21, 0.03, 0.17], [0.45, 'hips', 0.21, 0.03, 0.17], [0.5, 'gun', -0.044, -0.22, -0.062], [0.55, 'gun', -0.025, -0.181, -0.154], [0.6, 'gun', 0, -0.153, -0.157], [0.66, 'gun', 0, -0.115, -0.148], [0.72, 'gun', ...STANAG.at], [0.77, 'gun', -0.032, -0.184, -0.168], [0.81, 'gun', 0, -0.125, -0.146], [0.89, 'home'], [1, 'home']],
    right: HOME,
  },
  longrifle: { // bolt back, a clip from the belt pressed in from above, bolt home
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.1, 0.02, -0.05, 0, -0.28, 0.1, -0.3], [0.58, 0.02, -0.05, 0, -0.28, 0.1, -0.22], [0.66, 0.02, -0.075, 0, -0.24, 0.1, -0.22], [0.84, 0.02, -0.05, 0, -0.28, 0.1, -0.3], [1, 0, 0, 0, 0, 0, 0]],
    left: HOME,
    right: [[0, 'home'], [0.08, 'gun', 0.045, 0.05, 0.01], [0.12, 'gun', 0.04, 0.09, 0.01], [0.18, 'gun', 0.045, 0.09, 0.11], [0.34, 'hips', -0.21, 0.03, 0.17], [0.42, 'hips', -0.21, 0.03, 0.17], [0.56, 'gun', 0, 0.17, -0.03], [0.65, 'gun', 0, 0.09, -0.03], [0.73, 'gun', 0.045, 0.09, 0.11], [0.8, 'gun', 0.04, 0.09, 0.01], [0.84, 'gun', 0.045, 0.05, 0.01], [0.92, 'home'], [1, 'home']],
  },
  musket: { // butt to the ground, powder and ball down the barrel, two strokes of the rod, cock
    gun: [[0, 0, 0, 0, 0, 0, 0], [0.15, 0, -0.52, -0.03, -1.74, 0, 0], [0.76, 0, -0.52, -0.03, -1.74, 0, 0], [0.9, 0, -0.04, 0, -0.2, 0, -0.15], [1, 0, 0, 0, 0, 0, 0]],
    left: HOME,
    right: [[0, 'home'], [0.08, 'home'], [0.2, 'hips', -0.21, 0.03, 0.15], [0.26, 'hips', -0.21, 0.03, 0.15], [0.37, 'gun', 0, 0.066, -0.98], [0.44, 'gun', 0, 0.09, -0.96], [0.5, 'gun', 0, 0.066, -1.12], [0.55, 'gun', 0, 0.066, -0.95], [0.6, 'gun', 0, 0.066, -1.12], [0.66, 'gun', 0, 0.066, -0.95], [0.8, 'home'], [0.87, 'gun', 0.035, 0.09, 0.0], [0.92, 'gun', 0.035, 0.08, 0.05], [0.97, 'home'], [1, 'home']],
  },
  bow: { gun: STILL, left: HOME, right: [[0, 'home'], [0.35, 'hips', -0.27, 0.02, 0.04], [0.5, 'hips', -0.27, 0.08, 0.06], [1, 'home']] },
};
RELOADS.marksman = { ...RELOADS.carbine!, left: RELOADS.carbine!.left.map(along) };
/** The pump shotgun: two shells pushed in from below, then the fore-end back and forward. */
export const SHELLS: Drill = {
  gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, 0.02, 0.02, 0, -0.16, 0.15, -0.55], [0.74, 0.02, 0.02, 0, -0.16, 0.15, -0.55], [0.83, 0, 0, 0, -0.05, 0, 0], [0.88, 0, 0, -0.025, -0.02, 0, 0], [0.94, 0, 0, 0.01, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
  left: [[0, 'home'], [0.82, 'home'], [0.88, 'gun', 0, -0.02, -0.235], [0.94, 'gun', 0, -0.02, -0.325], [0.98, 'home'], [1, 'home']],
  right: [[0, 'home'], [0.06, 'home'], [0.18, 'hips', -0.21, 0.03, 0.17], [0.25, 'hips', -0.21, 0.03, 0.17], [0.36, 'gun', 0.02, -0.07, -0.11], [0.42, 'gun', 0.01, -0.035, -0.15], [0.52, 'hips', -0.21, 0.03, 0.17], [0.57, 'hips', -0.21, 0.03, 0.17], [0.67, 'gun', 0.02, -0.07, -0.11], [0.73, 'gun', 0.01, -0.035, -0.15], [0.81, 'home'], [1, 'home']],
};
/** The revolver: the cylinder swings out to the left, two loads of rounds go in, and it is pushed home. */
export const CYLINDER: Drill = {
  gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, 0.03, -0.05, -0.04, -0.5, -0.15, 0.35], [0.28, 0.03, -0.05, -0.04, -0.75, -0.15, 0.3], [0.38, 0.03, -0.05, -0.04, 0.3, -0.15, 0.35], [0.84, 0.03, -0.05, -0.04, 0.3, -0.15, 0.35], [0.9, 0.01, -0.03, -0.02, 0, 0, -0.2], [1, 0, 0, 0, 0, 0, 0]],
  left: [[0, 'home'], [0.08, 'gun', -0.03, 0.05, -0.08], [0.16, 'gun', -0.075, 0.05, -0.08], [0.24, 'gun', -0.07, 0.05, -0.12], [0.36, 'hips', 0.21, 0.03, 0.17], [0.42, 'hips', 0.21, 0.03, 0.17], [0.52, 'gun', -0.05, 0.06, -0.03], [0.57, 'gun', -0.05, 0.055, -0.05], [0.65, 'hips', 0.21, 0.03, 0.17], [0.75, 'gun', -0.05, 0.06, -0.03], [0.8, 'gun', -0.05, 0.055, -0.05], [0.84, 'gun', -0.08, 0.05, -0.08], [0.9, 'gun', -0.035, 0.05, -0.08], [0.97, 'home'], [1, 'home']],
  right: HOME,
};
/** The sawn-off: broken open at the hinge, two shells pushed into the breech, snapped shut. */
export const BROKEN: Drill = {
  gun: [[0, 0, 0, 0, 0, 0, 0], [0.12, 0.02, -0.04, -0.03, 0.1, -0.1, 0.2], [0.8, 0.02, -0.04, -0.03, 0.1, -0.1, 0.2], [0.86, 0.01, 0.01, 0, -0.16, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
  left: [[0, 'home'], [0.1, 'home'], [0.2, 'gun', 0, -0.09, -0.27], [0.34, 'hips', 0.21, 0.03, 0.17], [0.42, 'hips', 0.21, 0.03, 0.17], [0.56, 'gun', 0, 0.13, -0.09], [0.66, 'gun', 0, 0.115, -0.13], [0.76, 'gun', 0, -0.09, -0.27], [0.86, 'home'], [1, 'home']],
  right: HOME,
};
const open = (t: number, a: number, b: number, c: number, d: number) => (t <= a || t >= d ? 0 : t < b ? ease((t - a) / (b - a)) : t > c ? ease((d - t) / (d - c)) : 1);
/** How far the cylinder has swung out, in metres, and the barrels have dropped, in radians. */
export const swung = (t: number) => 0.045 * open(t, 0.08, 0.16, 0.84, 0.9);
export const dropped = (t: number) => 0.62 * open(t, 0.1, 0.2, 0.78, 0.85);
/** The pin the barrels turn on: height, and distance along the gun. */
export const HINGE = [0.007, -0.23] as const;
/** How far back the fore-end is drawn. */
export const pumped = (t: number) => (t > 0.82 && t < 0.94 ? Math.sin(((t - 0.82) / 0.12) * Math.PI) * 0.09 : 0);
/** The story's rifle hangs from the right hand, so there the left hand does the work. */
export const BREECH: readonly HandKey[] = [[0, 'home'], [0.1, 'gun', -0.035, 0.07, 0], [0.2, 'gun', -0.035, 0.09, 0.08], [0.36, 'hips', 0.2, 0.03, 0.17], [0.46, 'hips', 0.2, 0.03, 0.17], [0.64, 'gun', -0.01, 0.15, -0.03], [0.73, 'gun', -0.01, 0.085, -0.03], [0.82, 'gun', -0.035, 0.08, 0.02], [0.93, 'home'], [1, 'home']];
/** Working the longrifle's bolt between shots, over BOLT_TIME seconds. */
export const BOLT_TIME = 0.95;
export const BOLT: Drill = { gun: [[0, 0, 0, 0, 0, 0, 0], [0.3, 0, 0, 0, 0, 0, 0], [0.5, 0, -0.012, -0.01, -0.03, 0, -0.1], [0.8, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]], left: HOME, right: [[0, 'home'], [0.24, 'home'], [0.38, 'gun', 0.045, 0.05, 0.01], [0.44, 'gun', 0.04, 0.09, 0.01], [0.55, 'gun', 0.045, 0.09, 0.11], [0.67, 'gun', 0.04, 0.09, 0.01], [0.73, 'gun', 0.045, 0.05, 0.01], [0.88, 'home'], [1, 'home']] };

const ease = (k: number) => k * k * (3 - 2 * k);
/** The keys either side of `t`, and how far it is between them. */
export function between<K extends readonly [number, ...unknown[]]>(keys: readonly K[], t: number): [K, K, number] {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1]; return [a, b, ease(Math.min(1, Math.max(0, (t - a[0]) / Math.max(1e-6, b[0] - a[0]))))];
}

/** One foot through a stride. `u` runs 0..1 from landing; `run` is 0 at a walk, 1 at a run. */
export interface Step { /** Along the way of travel, in lengths of ground contact. */ along: number; lift: number; /** Toes down. */ pitch: number; planted: boolean }
export const stanceOf = (speed: number) => 0.64 - 0.3 * ease(Math.min(1, speed / 4.4)) - 0.04 * Math.min(1, Math.max(0, speed - 4.4) / 1.9);
/** Metres the body travels over one planted foot. */
export const contactOf = (speed: number) => Math.min(0.98, 0.42 + 0.135 * speed);
export function step(u: number, stance: number, run: number): Step {
  const strike = -0.32 + 0.22 * run, push = 0.62 + 0.28 * run;
  if (u < stance) { const q = u / stance; return { along: 0.5 - q - 0.07 * run, lift: 0, planted: true, pitch: q < 0.22 ? strike * (1 - q / 0.22) : q > 0.5 ? push * ((q - 0.5) / 0.5) ** 2 : 0 }; }
  const s = (u - stance) / (1 - stance), e = ease(s);
  return { along: e - 0.5 - 0.07 * run, lift: Math.sin(Math.PI * s ** (1 - 0.3 * run)) * (0.07 + 0.2 * run), planted: false, pitch: push + (strike - push) * e };
}

/** How far the knees give on landing (m) and for how long (s): deep and slow from standing, light and quick into a run. `air` is 0..1, how fully the jump was taken. */
export function landing(speed: number, air: number) { const run = Math.min(1, Math.max(0, speed / 6)); return { depth: (0.2 - 0.12 * run) * Math.min(1, 0.4 + air * 0.6), time: 0.42 - 0.16 * run }; }

/** A gun let go `h` metres up, `t` seconds ago: how high it is now, and how far it has got, 0..1, towards lying flat. It knocks once against the ground. */
export function letGo(h: number, t: number) {
  const long = Math.sqrt((2 * Math.max(0.02, h)) / 9.8), hop = 0.2, u = (t - long) / hop;
  return { y: t < long ? Math.max(0, h - 4.9 * t * t) : u < 1 ? 0.16 * Math.min(h, 0.4) * u * (1 - u) : 0, k: Math.min(1, t / long) };
}
