import { describe, expect, it } from 'vitest';
import { BOLT, BREECH, RELOADS, SHELLS, between, contactOf, landing, letGo, stanceOf, step } from '../src/game/character/moves';

describe('fighters on the move', () => {
  it('keeps a planted foot still on the ground at every pace', () => {
    for (const speed of [0.8, 2, 4.1, 6.3]) { const s = stanceOf(speed), rate = (speed * s) / contactOf(speed); // strides a second
      for (let u = 0.02; u < s - 0.02; u += 0.02) { const foot = ((step(u + 0.01, s, 1).along - step(u, s, 1).along) * contactOf(speed)) / (0.01 / rate); expect(foot + speed).toBeCloseTo(0, 6); expect(step(u, s, 1).lift).toBe(0); } }
  });
  it('lands deep from standing and light into a run', () => {
    expect(landing(0, 1).depth).toBeGreaterThan(landing(6, 1).depth * 2); expect(landing(0, 1).time).toBeGreaterThan(landing(6, 1).time); expect(landing(0, 0.4).depth).toBeLessThan(landing(0, 1).depth); expect(landing(20, 1)).toEqual(landing(6, 1));
  });
  it('drops a gun to the ground, where it knocks once and lies still', () => {
    for (const h of [0, 0.3, 1.4]) { let last = letGo(h, 0); expect(last.y).toBeCloseTo(h, 6); for (let t = 0; t < 2; t += 1 / 60) { const s = letGo(h, t); expect(s.y).toBeGreaterThanOrEqual(0); expect(Math.abs(s.y - last.y)).toBeLessThan(0.1); expect(s.k).toBeGreaterThanOrEqual(last.k); last = s; } expect(last).toEqual({ y: 0, k: 1 }); }
  });
  it('steps without a jump, and leaves the ground with both feet only at a run', () => {
    for (const run of [0, 1]) for (const s of [stanceOf(1), stanceOf(6.3)]) for (const at of [s, 1]) { const a = step(at - 1e-6, s, run), b = step(at === 1 ? 0 : at + 1e-6, s, run); for (const k of ['along', 'lift', 'pitch'] as const) expect(a[k]).toBeCloseTo(b[k], 2); }
    expect(stanceOf(1.4)).toBeGreaterThan(0.5); expect(stanceOf(4.1)).toBeLessThan(0.5);
  });
  it('starts and ends every reload with both hands on the weapon and the weapon where it was', () => {
    const drills = [...Object.values(RELOADS), SHELLS, BOLT];
    for (const keys of [...drills.flatMap((d) => [d.left, d.right]), BREECH]) { expect([keys[0][1], keys.at(-1)![1]]).toEqual(['home', 'home']); expect([keys[0][0], keys.at(-1)![0]]).toEqual([0, 1]); for (let i = 1; i < keys.length; i++) expect(keys[i][0]).toBeGreaterThan(keys[i - 1][0]); }
    for (const { gun } of drills) for (const k of [gun[0], gun.at(-1)!]) expect(k.slice(1).every((v) => v === 0)).toBe(true);
    expect(between(BOLT.right, 2)[2]).toBe(1); expect(between(BOLT.right, -1)[2]).toBe(0);
  });
});
