/** How far the thumb travels from the middle of the stick to its edge, in pixels. */
export const REACH = 55;
/** A resting thumb is never quite still, so the first part of the way counts as nothing. */
const DEAD = 0.12;
/** The base is pulled along once the thumb is this far out, so turning back never means crossing the screen first. */
const TRAIL = 1.35;

export interface Spot { x: number; y: number }
/** Where the base ends up, and the push: 1 is the edge, and it can go a little beyond. */
export function push(base: Spot, thumb: Spot): { base: Spot; x: number; y: number } {
  const dx = (thumb.x - base.x) / REACH, dy = (thumb.y - base.y) / REACH, far = Math.hypot(dx, dy);
  if (far <= DEAD) return { base, x: 0, y: 0 };
  const n = Math.min(far, TRAIL), ux = dx / far, uy = dy / far, k = (n - DEAD) / (1 - DEAD), slip = (far - n) * REACH;
  return { base: slip > 0 ? { x: base.x + ux * slip, y: base.y + uy * slip } : base, x: ux * k, y: uy * k };
}
