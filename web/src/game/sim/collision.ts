import { level, perLevel } from './level';
import { supplyBoxes } from './supplies';

let boxes: [number, number, number, number, number][] = [], circles: [number, number, number, number][] = [];
perLevel(() => { boxes = [...level.colliders.boxes, ...supplyBoxes]; circles = level.colliders.circles; });
export const STEP = 0.36;

/** Highest standable surface under a body at (x,z) whose feet are at y. */
export function groundAt(x: number, z: number, y: number, r: number): number {
  let g = 0;
  const inner = r * 0.6;
  for (const [x0, z0, x1, z1, h] of boxes) if (h > g && h <= y + STEP && x > x0 - inner && x < x1 + inner && z > z0 - inner && z < z1 + inner) g = h;
  for (const [cx, cz, cr, h] of circles) if (h > g && h <= y + STEP && (x - cx) ** 2 + (z - cz) ** 2 < (cr + inner) ** 2) g = h;
  return g;
}

/** Push a standing body out of every obstacle taller than a step. */
export function resolve(p: { x: number; y: number; z: number }, r: number) {
  for (let pass = 0; pass < 2; pass++) {
    for (const [x0, z0, x1, z1, h] of boxes) {
      if (h <= p.y + STEP) continue;
      const cx = Math.max(x0, Math.min(p.x, x1)), cz = Math.max(z0, Math.min(p.z, z1));
      const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; } else {
        const out = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z], m = Math.min(...out);
        if (m === out[0]) p.x = x0 - r; else if (m === out[1]) p.x = x1 + r; else if (m === out[2]) p.z = z0 - r; else p.z = z1 + r;
      }
    }
    for (const [x, z, cr, h] of circles) {
      if (h <= p.y + STEP) continue;
      const dx = p.x - x, dz = p.z - z, min = r + cr, d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      p.x = x + (dx / d) * min; p.z = z + (dz / d) * min;
    }
  }
}

/**
 * Height of the crate or low wall right in front of a body, or 0: tall enough to hide somebody crouched, low enough to
 * shoot over standing up. `y` is where the feet are.
 */
export function coverAhead(x: number, z: number, y: number, yaw: number): number {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  for (const d of [0.45, 0.75, 1.05]) {
    const px = x + dx * d, pz = z + dz * d; let top = 0;
    for (const [x0, z0, x1, z1, h] of boxes) if (h > top && px > x0 && px < x1 && pz > z0 && pz < z1) top = h;
    for (const [cx, cz, r, h] of circles) if (h > top && (px - cx) ** 2 + (pz - cz) ** 2 < r * r) top = h;
    if (top - y > 1.45) return 0;
    if (top - y > 1) return top - y;
  }
  return 0;
}

/** Entry distance of a ray into a vertical cylinder, or Infinity. Starting inside counts as 0. */
export function rayCylinder(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cz: number, r: number, y0: number, y1: number): number {
  const fx = ox - cx, fz = oz - cz, a = dx * dx + dz * dz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r;
  let t0 = -Infinity, t1 = Infinity;
  if (a < 1e-12) { if (c > 0) return Infinity; } else {
    const q = b * b - a * c;
    if (q < 0) return Infinity;
    const s = Math.sqrt(q); t0 = (-b - s) / a; t1 = (-b + s) / a;
  }
  if (Math.abs(dy) < 1e-12) { if (oy < y0 || oy > y1) return Infinity; } else {
    const u = (y0 - oy) / dy, v = (y1 - oy) / dy;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 && t1 >= 0 ? Math.max(0, t0) : Infinity;
}

export function raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number): number {
  const fx = ox - cx, fy = oy - cy, fz = oz - cz, b = fx * dx + fy * dy + fz * dz, q = b * b - (fx * fx + fy * fy + fz * fz - r * r);
  if (q < 0) return Infinity;
  const t = -b - Math.sqrt(q);
  return t >= 0 ? t : -b + Math.sqrt(q) >= 0 ? 0 : Infinity;
}

/** Distance along a normalised ray to the level, capped at `max`. */
export function rayWorld(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  let best = max;
  if (dy < 0) best = Math.min(best, Math.max(0, -oy / dy));
  const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  for (const [x0, z0, x1, z1, h] of boxes) {
    const a = (x0 - ox) * ix, b = (x1 - ox) * ix, c = (z0 - oz) * iz, d = (z1 - oz) * iz, e = -oy * iy, f = (h - oy) * iy;
    const near = Math.max(Math.min(a, b), Math.min(c, d), Math.min(e, f)), far = Math.min(Math.max(a, b), Math.max(c, d), Math.max(e, f));
    if (near <= far && far >= 0 && near < best) best = Math.max(0, near);
  }
  for (const [x, z, r, h] of circles) { const t = rayCylinder(ox, oy, oz, dx, dy, dz, x, z, r, 0, h); if (t < best) best = t; }
  return best;
}
