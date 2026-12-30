/**
 * Bullets landing in a body, worked out sample by sample: a slap on the skin, the thud under it, then what is wet.
 * Four kinds: the body, the belly (lower and wetter), the skull (it cracks), and your own body heard from inside.
 */
export const KINDS = ['body', 'gut', 'skull', 'self'] as const; export type Kind = (typeof KINDS)[number];
/** Recordings of each kind; each is also played a little faster or slower every time. */
export const TAKES = 8;
const SHAPE = {
  body: { length: 0.36, thud: [142, 50, 0.045, 0.8], slap: [2100, 0.011, 0.75], wet: [5, 420, 1250, 0.42], drops: 3, snap: 0, dull: 0 },
  gut: { length: 0.46, thud: [98, 38, 0.075, 0.95], slap: [1150, 0.017, 0.55], wet: [9, 240, 820, 0.6], drops: 6, snap: 0, dull: 0 },
  skull: { length: 0.32, thud: [175, 62, 0.03, 0.55], slap: [2700, 0.008, 0.6], wet: [4, 600, 1700, 0.34], drops: 3, snap: 0.95, dull: 0 },
  self: { length: 0.5, thud: [82, 31, 0.11, 1.05], slap: [950, 0.02, 0.5], wet: [6, 200, 620, 0.5], drops: 0, snap: 0, dull: 620 },
} as const;

export function take(kind: Kind, n: number, rate: number): Float32Array<ArrayBuffer> {
  let seed = (KINDS.indexOf(kind) * 97 + n * 13 + 1) * 2654435761; const R = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, about = (v: number, by = 0.18) => v * (1 - by + R() * by * 2);
  const s = SHAPE[kind], out = new Float32Array(Math.ceil(s.length * rate));
  /** Noise through a ringing filter that slides from one pitch to another, swelling for `up` seconds and dying over `down`. */
  const hiss = (at: number, f0: number, f1: number, ring: number, up: number, down: number, gain: number) => {
    let low = 0, band = 0; const first = Math.floor(at * rate), many = Math.floor((up + down * 5) * rate);
    for (let i = 0; i < many && first + i < out.length; i++) { const t = i / rate, f = 2 * Math.sin((Math.PI * Math.min(rate / 7, f0 + (f1 - f0) * (i / many))) / rate); low += f * band; band += f * (R() * 2 - 1 - low - band * ring); out[first + i] += band * gain * (t < up ? t / up : Math.exp(-(t - up) / down)); }
  };
  const note = (at: number, f0: number, f1: number, down: number, gain: number) => { let p = 0; const first = Math.floor(at * rate), many = Math.floor(down * 6 * rate); for (let i = 0; i < many && first + i < out.length; i++) { const t = i / rate; p += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / (down * 0.6)))) / rate; out[first + i] += Math.sin(p) * gain * Math.min(1, t / 0.0012) * Math.exp(-t / down); } };
  note(0, about(s.thud[0]), about(s.thud[1], 0.1), about(s.thud[2]), s.thud[3]);
  hiss(0, about(s.slap[0]), s.slap[0] * 0.3, 0.9, 0.0006, about(s.slap[1]), s.slap[2]);
  if (s.snap) { for (let i = 0, at = 0; i < 3; i++, at += 0.003 + R() * 0.007) hiss(at, about(4600), 3000, 0.7, 0.0003, 0.0022, s.snap * (1 - i * 0.25)); note(0, about(1750), 1500, 0.009, 0.4); note(0.001, about(2900), 2600, 0.006, 0.26); }
  // Torn and wet: short sucking sounds, each sliding up or down, thinning out as they go.
  for (let i = 0, at = 0.012; i < s.wet[0]; i++, at += about(0.021, 0.6) * (1 + i * 0.12)) { const a = s.wet[1] + R() * (s.wet[2] - s.wet[1]), up = R() < 0.6; hiss(at, up ? a * 0.6 : a * 1.5, up ? a * 1.5 : a * 0.6, 0.16 + R() * 0.12, 0.004 + R() * 0.009, 0.006 + R() * 0.012, (s.wet[3] * (0.7 + R() * 0.6)) / (1 + i * 0.22)); }
  for (let i = 0; i < s.drops; i++) { const f = 420 + R() * 700; note(0.09 + R() * (s.length - 0.16), f, f * 1.7, 0.005 + R() * 0.005, 0.05 + R() * 0.06); }
  if (s.dull) { const k = 1 - Math.exp((-2 * Math.PI * s.dull) / rate); let a = 0, b = 0; for (let i = 0; i < out.length; i++) { a += (out[i] - a) * k; b += (a - b) * k; out[i] = b; } }
  let top = 0; for (let i = 0; i < out.length; i++) { out[i] = Math.tanh(out[i] * 1.3); top = Math.max(top, Math.abs(out[i])); }
  const tail = Math.floor(0.03 * rate); for (let i = 0; i < out.length; i++) out[i] *= (0.92 / top) * Math.min(1, (out.length - 1 - i) / tail);
  return out;
}
/** Where a bullet landed: `up` is its height above the feet of somebody standing. */
export const partOf = (head: boolean, up: number): Kind => (head ? 'skull' : up > 0.72 && up < 1.12 ? 'gut' : 'body');
