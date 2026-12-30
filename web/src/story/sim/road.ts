import type { Box, Vec } from './place';

/**
 * Roads as curves. The ground, wheel ruts, stones, verges, fences and the fences' collision all follow the one line,
 * so moving a point here moves everything. Only + - * / and Math.sqrt, because recorded runs are replayed on the server.
 */
export const ROAD_HALF = 3.1;

/** A place on a curve: position, unit direction, and metres from the start. */
export interface Spot { x: number; z: number; tx: number; tz: number; s: number }

/** Walk a smooth curve through `points` (Catmull-Rom), stopping every `step` metres. */
export function trace(points: Vec[], step: number): Spot[] {
  const fine: Vec[] = [], n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(n - 1, i + 2)];
    const mix = (k: 0 | 1, t: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    for (let q = 0; q < 40; q++) fine.push([mix(0, q / 40), mix(1, q / 40)]);
  }
  fine.push(points[n - 1]);
  const out: Spot[] = []; let s = 0, next = 0;
  for (let i = 0; i < fine.length - 1; i++) {
    const [ax, az] = fine[i], dx = fine[i + 1][0] - ax, dz = fine[i + 1][1] - az, l = Math.sqrt(dx * dx + dz * dz); if (!l) continue;
    for (; next <= s + l; next += step) { const t = (next - s) / l; out.push({ x: ax + dx * t, z: az + dz * t, tx: dx / l, tz: dz / l, s: next }); }
    s += l;
  }
  return out;
}

export const PANEL = 1.9, FENCE_HIGH = 0.95, FENCE_OUT = 4.5;
/** Side (-1 west, 1 east), from z, to z. */
type Run = [number, number, number];
export interface Lane { points: Vec[]; /** Where the middle is at this z. Roads always run south, so there is one answer. */ x(z: number): number; fences: Spot[]; /** Lower than a gun is held, so they stop feet and not bullets. */ boxes: Box[] }
/** A road through `points`, with waist-high wattle along `runs`. Leave gaps wherever a fight or a path crosses. */
function lane(points: Vec[], runs: Run[]): Lane {
  const line = trace(points, 0.5), x = (z: number) => {
    let lo = 0, hi = line.length - 1; if (z <= line[0].z) return line[0].x; if (z >= line[hi].z) return line[hi].x;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (line[m].z <= z) lo = m; else hi = m; }
    const a = line[lo], b = line[hi]; return a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z);
  };
  const fences = trace(points, PANEL).flatMap((p) => runs.filter(([, a, b]) => p.z >= a && p.z <= b).map(([side]) => ({ ...p, x: p.x + p.tz * side * FENCE_OUT, z: p.z - p.tx * side * FENCE_OUT })));
  return { points, x, fences, boxes: fences.map((f) => { const w = 0.12 + (Math.abs(f.tx) * PANEL) / 2, d = (f.tz * PANEL) / 2; return [f.x - w, f.z - d, f.x + w, f.z + d, FENCE_HIGH]; }) };
}

/** From the great gate through the forest. */
export const SOUTH = lane([[0, 30], [0, 46], [0, 58], [1.4, 70], [1.2, 82], [-1.2, 94], [-1.6, 105], [0, 115], [1.6, 128], [1, 146], [-2, 176]], [[-1, 64.5, 70.5], [1, 63.5, 71], [1, 77.5, 86], [-1, 92, 102], [1, 99, 103.5]]);
/** Through the forest to the jetty at Gelegele. */
export const RIVERSIDE = lane([[-1, -114], [1, -90], [-0.8, -70], [0, -56], [0.8, -44], [-0.6, -31], [0.7, -18], [0.4, -6], [0, 3], [0, 11]], [[-1, -51, -43], [1, -41, -34], [-1, -28, -19], [1, -24, -15], [-1, -9.5, -4]]);
