import { describe, expect, it } from 'vitest';
import { CAMPS, CITY, GATE, HUTS, Paths, RIVER, RIVER_PALMS, RIVER_TREES, TREES, clear, slide, type Map2D, type Vec } from '../src/story/sim/place';
import { FENCE_HIGH, RIVERSIDE, ROAD_HALF, SOUTH, trace, type Lane } from '../src/story/sim/road';

const away = (list: readonly (readonly number[])[], x: number, z: number) => Math.min(...list.map((t) => Math.hypot(t[0] - x, t[1] - z)));
const roads: [string, Lane, Map2D, readonly (readonly number[])[]][] = [['the south road', SOUTH, CITY, TREES], ['the river road', RIVERSIDE, RIVER, [...RIVER_TREES, ...RIVER_PALMS]]];
for (const [name, road, map, trees] of roads) describe(name, () => {
  it('is one smooth line, marked at even steps', () => {
    const p = trace(road.points, 0.5);
    for (let i = 1; i < p.length; i++) { expect(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)).toBeCloseTo(0.5, 2); expect(p[i].tx * p[i - 1].tx + p[i].tz * p[i - 1].tz).toBeGreaterThan(0.995); }
    for (const [x, z] of road.points) expect(road.x(z)).toBeCloseTo(x, 1);
  });
  it('stays clear of trees', () => { for (const [x, z] of trees) expect(Math.abs(x - road.x(z))).toBeGreaterThan(ROAD_HALF + 0.55); });
  it('has fences that stand off the road and the trees', () => {
    expect(road.fences.length).toBeGreaterThan(10);
    for (const f of road.fences) { expect(Math.abs(f.x - road.x(f.z))).toBeGreaterThan(ROAD_HALF + 0.8); expect(away(trees, f.x, f.z)).toBeGreaterThan(0.75); }
  });
  it('has fences that stop feet but not bullets, and that people can walk round', () => {
    const paths = new Paths(map); expect(road.boxes.length).toBe(road.fences.length);
    for (const f of road.fences) {
      const p = { x: f.x + 0.1, z: f.z }; slide(map, p, 0.32); expect(Math.abs(p.x - f.x)).toBeGreaterThan(0.3);
      expect(clear(map, f.x - 1, f.z, f.x + 1, f.z, FENCE_HIGH + 0.2)).toBe(1); expect(clear(map, f.x - 1, f.z, f.x + 1, f.z, 0)).toBeLessThan(1);
      for (const d of [1.4, -1.4]) { const end = paths.route(f.x - d, f.z, f.x + d, f.z, 40).at(-1)!; expect(Math.hypot(end[0] - f.x - d, end[1] - f.z), `round the fence at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`).toBeLessThan(1); }
    }
  });
});
it('the south road runs through the gate, and its fences leave the camps alone', () => { for (let z = 38; z < 60; z++) expect(Math.abs(SOUTH.x(z))).toBeLessThan(GATE - 2); for (const f of SOUTH.fences) expect(away(CAMPS, f.x, f.z)).toBeGreaterThan(8); });
it('the river road ends at the jetty, and its fences leave the huts alone', () => { const end: Vec = RIVERSIDE.points.at(-1)!; expect(Math.abs(end[0])).toBeLessThan(0.5); for (const f of RIVERSIDE.fences) for (const h of HUTS) expect(Math.max(Math.abs(f.x - h.x) - h.w / 2, Math.abs(f.z - h.z) - h.d / 2)).toBeGreaterThan(1); });
