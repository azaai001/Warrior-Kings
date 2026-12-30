import { describe, expect, it } from 'vitest';
import { Gait, STRIDE, runAt, strideAt } from '../src/story/render/gait';

const go = (g: Gait, seconds: number, speed: (t: number) => number, yaw: (t: number) => number = () => 0, each: () => void = () => {}) => { for (let t = 0; t < seconds; t += 1 / 60) { g.update(1 / 60, speed(t), 1, yaw(t)); each(); } };
describe('how the story’s people move', () => {
  it('covers the ground its feet do, at every pace', () => {
    for (const v of [0.9, 1.5, 2.4, 4.2, 8.15]) { const g = new Gait(); go(g, 2, () => v); let turned = 0, was = g.phase; go(g, 2, () => v, undefined, () => { turned += (g.phase - was + 1) % 1; was = g.phase; }); expect((turned * strideAt(g.run)) / (v * 2)).toBeCloseTo(1, 1); }
    expect(strideAt(0)).toBe(STRIDE.walk); expect(strideAt(1)).toBe(STRIDE.run);
  });
  it('goes from a walk to a run without a jump', () => {
    const g = new Gait(); let run = 0, move = 0, phase = g.phase; go(g, 3, (t) => t * 2, undefined, () => { expect(Math.abs(g.run - run)).toBeLessThan(0.06); expect(Math.abs(g.move - move)).toBeLessThan(0.2); expect((g.phase - phase + 1) % 1).toBeLessThan(0.05); run = g.run; move = g.move; phase = g.phase; });
    expect(g.run).toBeGreaterThan(0.98); expect(runAt(1)).toBe(0); expect(runAt(2.5)).toBeGreaterThan(0.3); expect(runAt(2.5)).toBeLessThan(0.7);
  });
  it('finishes the step it is in, and then stands', () => {
    for (const s of [1, 1.13, 1.27, 1.4]) { const g = new Gait(); go(g, s, () => 4); go(g, 1.5, () => 0); expect(Math.min(g.phase % 0.5, 0.5 - (g.phase % 0.5))).toBeLessThan(0.045); expect(g.move).toBe(0); }
  });
  it('leans into a start, back against a stop, and to the inside of a turn', () => {
    const g = new Gait(); go(g, 0.2, (t) => t * 20); expect(g.pitch).toBeGreaterThan(0.05); go(g, 1.5, () => 4); expect(Math.abs(g.pitch)).toBeLessThan(0.02); go(g, 0.2, (t) => 4 - t * 20); expect(g.pitch).toBeLessThan(-0.04);
    const l = new Gait(); go(l, 1, () => 6, (t) => t * 2); expect(l.bank).toBeGreaterThan(0.08); const r = new Gait(); go(r, 1, () => 6, (t) => -t * 2); expect(r.bank).toBeCloseTo(-l.bank, 5);
  });
});
