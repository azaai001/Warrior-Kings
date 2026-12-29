/**
 * How far shots have pushed the view off the player's aim. It is always pulled back to zero, also while the trigger is
 * held, so a long burst shakes around the target instead of climbing away from it.
 */
export class Recoil {
  up = 0; side = 0;
  kick(up: number, side: number) { this.up += up; this.side += side; }
  /** Pulling the mouse down against the kick counts as recovery, so the view does not dip afterwards. */
  pull(down: number) { this.up = Math.max(0, this.up - down); }
  /** How much to take back off the view this frame: pitch, yaw. */
  settle(dt: number): [number, number] {
    const k = 1 - Math.exp(-11 * dt), up = this.up * k, side = this.side * k;
    this.up -= up; this.side -= side;
    return [up, side];
  }
  clear() { this.up = this.side = 0; }
}
