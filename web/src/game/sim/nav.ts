import { resolve } from './collision';
import { level, perLevel } from './level';

/** Cells of one metre: how many to a side, and which can be stood in. */
let N = 0, HALF = 0, open = new Uint8Array(0);
perLevel(() => {
  N = level.half * 2; HALF = level.half; open = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = { x: i - HALF + 0.5, y: 0, z: j - HALF + 0.5 }, x = p.x, z = p.z;
    resolve(p, 0.42);
    open[j * N + i] = Math.hypot(p.x - x, p.z - z) < 0.02 ? 1 : 0;
  }
});
const cell = (x: number, z: number) => {
  const ci = Math.max(0, Math.min(N - 1, Math.floor(x + HALF))), cj = Math.max(0, Math.min(N - 1, Math.floor(z + HALF)));
  for (let r = 0; r < 5; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const a = ci + i, b = cj + j;
    if (a >= 0 && b >= 0 && a < N && b < N && open[b * N + a]) return b * N + a;
  }
  return cj * N + ci;
};
const STEPS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Breadth-first path over a 1 m grid (2 to 4 thousand cells), returned as waypoints from start to goal. */
export function findPath(x: number, z: number, gx: number, gz: number): [number, number][] {
  const start = cell(x, z), goal = cell(gx, gz), from = new Int32Array(N * N).fill(-1), queue = [goal];
  from[goal] = goal;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    if (c === start) break;
    const i = c % N, j = (c / N) | 0;
    for (const [a, b] of STEPS) {
      const u = i + a, v = j + b, n = v * N + u;
      if (u < 0 || v < 0 || u >= N || v >= N || !open[n] || from[n] >= 0) continue;
      if (a && b && (!open[j * N + u] || !open[v * N + i])) continue; // no corner cutting
      from[n] = c; queue.push(n);
    }
  }
  const path: [number, number][] = [];
  if (from[start] < 0) return path;
  for (let c = start; c !== goal;) { c = from[c]; path.push([(c % N) - HALF + 0.5, ((c / N) | 0) - HALF + 0.5]); }
  return path;
}
