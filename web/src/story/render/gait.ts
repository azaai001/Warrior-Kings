/**
 * How the story's people move: walk and run are played together on one stride clock and mixed by speed, so there is every
 * pace between them, no jump from one to the other, and a planted foot stays where it was put.
 */
/** Metres one full stride covers in each clip, measured from its planted foot. In both, the left foot lands at 0 and the right at a half. */
export const STRIDE = { walk: 1.27, run: 4.45 };
const smooth = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
/** How much of the run is in the mix: none at a stroll, half at a jog, all of it from a steady run up. */
export const runAt = (speed: number) => smooth(speed, 1.2, 3.8);
export const strideAt = (run: number) => STRIDE.walk + (STRIDE.run - STRIDE.walk) * run;
/** The slowest a last step is finished, in strides a second. */
const SETTLE = 0.95;

export class Gait {
  /** 0..1 through the stride; share of run against walk; share of movement against standing. */
  phase = 0; run = 0; move = 0;
  /** Radians the whole body leans: forward into a start and back against a stop, and into a turn (positive to the left). */
  pitch = 0; bank = 0;
  private speed = 0; private yaw?: number; private settling = false;
  /** `along` is 1 going forward, -1 going backward. `all` is the run alone, for a dodge. */
  update(dt: number, speed: number, along: 1 | -1, yaw: number, all = false) {
    if (dt <= 0) return;
    const going = speed > 0.3, gain = Math.max(-30, Math.min(30, (speed - this.speed) / dt)), turned = this.yaw === undefined ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / dt; this.yaw = yaw; this.speed = speed;
    if (going) { this.run = all ? 1 : ease(this.run, runAt(speed), 14, dt); this.move = ease(this.move, smooth(speed, 0.1, 0.8), 13, dt); this.phase = (((this.phase + (along * speed * dt) / strideAt(this.run)) % 1) + 1) % 1; this.settling = this.move > 0.3; }
    else if (this.settling) { // the foot in the air comes down where it was going, and only then is the body still
      const half = this.phase % 0.5, left = 0.5 - half, by = SETTLE * dt; this.run = ease(this.run, 0, 9, dt); this.move = ease(this.move, 0.35, 7, dt);
      if (by >= left || half < 0.04) { this.phase = half < 0.04 ? this.phase : (this.phase + left) % 1; this.settling = false; } else this.phase += by;
    } else { this.run = ease(this.run, 0, 9, dt); this.move = ease(this.move, 0, 11, dt); if (this.move < 0.004) this.move = 0; }
    this.pitch = ease(this.pitch, Math.max(-0.13, Math.min(0.16, along * gain * 0.011)) + (along > 0 ? 0.05 * smooth(speed, 4.5, 8.5) : 0), 8, dt);
    this.bank = ease(this.bank, Math.max(-0.2, Math.min(0.2, turned * speed * along * 0.011)), 7, dt);
  }
}
