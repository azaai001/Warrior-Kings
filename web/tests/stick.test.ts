import { expect, test } from 'vitest';
import { push, REACH } from '../src/lib/stick';

const o = { x: 100, y: 100 };
test('a resting thumb does not walk', () => { expect(push(o, { x: 104, y: 97 })).toEqual({ base: o, x: 0, y: 0 }); });
test('the edge of the stick is a full push, and the base stays', () => {
  const p = push(o, { x: 100, y: 100 - REACH }); expect(p.y).toBeCloseTo(-1); expect(p.x).toBeCloseTo(0); expect(p.base).toEqual(o);
});
test('the base follows a thumb that strays, so turning back answers quickly', () => {
  const p = push(o, { x: 400, y: 100 }); expect(400 - p.base.x).toBeLessThan(REACH * 1.5); expect(p.x).toBeGreaterThan(1.15); // far enough for the story's run
  expect(push(p.base, { x: 400 - REACH * 2, y: 100 }).x).toBeLessThan(0);
});
