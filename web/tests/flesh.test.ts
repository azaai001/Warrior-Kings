import { describe, expect, it } from 'vitest';
import { KINDS, TAKES, partOf, take } from '../src/game/client/flesh';

const RATE = 44100, energy = (s: Float32Array, a = 0, b = s.length) => { let e = 0; for (let i = a; i < b; i++) e += s[i] * s[i]; return e; };
/** How bright it is: the share of the sound that changes from one sample to the next. */
const bright = (s: Float32Array) => { let e = 0; for (let i = 1; i < s.length; i++) e += (s[i] - s[i - 1]) ** 2; return e / energy(s); };
const mean = (k: (typeof KINDS)[number], f: (s: Float32Array) => number) => Array.from({ length: TAKES }, (_, n) => f(take(k, n, RATE))).reduce((a, b) => a + b) / TAKES;
describe('bullets landing in a body', () => {
  it('is loud at once, never clips and ends in silence', () => {
    for (const k of KINDS) for (let n = 0; n < TAKES; n++) { const s = take(k, n, RATE); expect(s.every((v) => Math.abs(v) <= 0.93)).toBe(true); expect(energy(s, 0, RATE * 0.12) / energy(s)).toBeGreaterThan(0.6); expect(Math.abs(s[s.length - 1])).toBeLessThan(0.001); expect(Math.abs(s[0])).toBeLessThan(0.2); }
  });
  it('sounds like the part it hit', () => { expect(mean('skull', bright)).toBeGreaterThan(mean('body', bright) * 1.3); expect(mean('gut', bright)).toBeLessThan(mean('body', bright)); expect(mean('self', bright)).toBeLessThan(mean('gut', bright)); });
  it('is a different recording each time, and the same ones on every machine', () => {
    for (const k of KINDS) for (let n = 1; n < TAKES; n++) { const a = take(k, n, RATE), b = take(k, n - 1, RATE); let dot = 0; for (let i = 0; i < a.length; i++) dot += a[i] * b[i]; expect(dot / Math.sqrt(energy(a) * energy(b))).toBeLessThan(0.97); }
    expect(take('gut', 3, RATE)).toEqual(take('gut', 3, RATE));
  });
  it('knows a belly from a chest', () => { expect(partOf(true, 1.6)).toBe('skull'); expect(partOf(false, 1.3)).toBe('body'); expect(partOf(false, 0.95)).toBe('gut'); expect(partOf(false, 0.4)).toBe('body'); });
});
