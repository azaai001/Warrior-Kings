import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { groundAt, resolve } from '../src/game/sim/collision';
import { MAP_IDS, level, openMap } from '../src/game/sim/level';
import { Match } from '../src/game/sim/match';
import { MODE_IDS, PHASE } from '../src/game/sim/modes';
import { findPath } from '../src/game/sim/nav';
import { SUPPLIES } from '../src/game/sim/supplies';
import { ARENA } from '../src/game/sim/view';

const free = (x: number, z: number) => { const p = { x, y: 0, z }; resolve(p, 0.38); return Math.hypot(p.x - x, p.z - z) < 0.01 && groundAt(x, z, 0.3, 0.38) === 0; };

describe.each(MAP_IDS.filter((m) => m !== 'outpost'))('the map %s', (map) => {
  beforeAll(() => openMap(map)); afterAll(() => openMap('outpost'));
  it('replaces every list that was worked out from the outpost', () => { expect(level.half).toBe(30); expect(SUPPLIES).toBe(level.supplies); expect(ARENA.boxes).toBe(level.colliders.boxes); });
  it('starts nobody inside something, and every place can be walked to', () => {
    const all = [...Object.values(level.spawns).flat(), ...Object.values(level.points), ...Object.values(level.sites), ...SUPPLIES.map((s) => [s.x + s.face, s.z] as [number, number])];
    expect(all.filter(([x, z]) => !free(x, z))).toEqual([]);
    expect(all.filter(([x, z]) => { const end = findPath(0, -26.2, x, z).at(-1) ?? [0, -26.2]; return Math.hypot(end[0] - x, end[1] - z) > 1.5; })).toEqual([]);
  });
  it('keeps the two sides about as far from the middle point', () => {
    const way = (s: [number, number][]) => Math.min(...s.map(([x, z]) => findPath(x, z, ...level.points.B).length)); expect(Math.abs(way(level.spawns.keep) - way(level.spawns.gate))).toBeLessThan(9);
  });
  it('hides the two sides from each other at the start', () => {
    const { keep, gate } = level.spawns; let seen = 0; for (const a of keep) for (const b of gate) if (ARENA.boxes.every(([x0, z0, x1, z1, h]) => { if (h < 1.65) return true; let lo = 0, hi = 1; for (const [p, d, l, r] of [[a[0], b[0] - a[0], x0, x1], [a[1], b[1] - a[1], z0, z1]]) { if (Math.abs(d) < 1e-9) { if (p < l || p > r) return true; continue; } const q = [(l - p) / d, (r - p) / d].sort((m, n) => m - n); lo = Math.max(lo, q[0]); hi = Math.min(hi, q[1]); } return lo > hi; })) seen++;
    expect(seen / (keep.length * gate.length)).toBeLessThan(0.25);
  });
  it.each(MODE_IDS)('bots play %s there, fight, and stay inside', (mode) => {
    const m = new Match(mode, 7); m.join('you'); m.fillBots(); let kills = 0;
    for (let i = 0; i < 60 * 75 && m.phase !== PHASE.over; i++) { m.step(); kills += m.events.filter((e) => e.e === 'kill').length; m.events = []; }
    expect(kills).toBeGreaterThan(2); for (const p of m.players) { expect(Math.abs(p.body.x)).toBeLessThan(29.4); expect(Math.abs(p.body.z)).toBeLessThan(29.4); }
  });
});
