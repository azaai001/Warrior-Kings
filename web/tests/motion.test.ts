import { describe, expect, it } from 'vitest';
import { MOTIONS, Motions, pose } from '../src/game/character/motion';
import { BONES } from '../src/game/character/skeleton';

/** A file as scripts/models/moves.mjs writes it: every bone turns about Y from nought to `turn` and the hips go a metre ahead, twenty frames at ten a second. */
function file(turn = 1, leave?: string) {
  const head: Record<string, object> = {}, body: number[] = []; let from = 0;
  for (const m of MOTIONS) { if (m === leave) continue; head[m] = { fps: 10, from, frames: 21 }; from += 21; for (let f = 0; f <= 20; f++) { const a = (turn * f) / 40; for (let b = 0; b < BONES.length; b++) body.push(0, Math.round(Math.sin(a) * 32767), 0, Math.round(Math.cos(a) * 32767)); body.push(0, Math.round((f / 20 / 4) * 32767)); } }
  let text = JSON.stringify(head); while (text.length % 2) text += ' '; const out = new Uint8Array(4 + text.length + body.length * 2); new DataView(out.buffer).setUint32(0, text.length, true); out.set(new TextEncoder().encode(text), 4); out.set(new Uint8Array(Int16Array.from(body).buffer), 4 + text.length); return out.buffer;
}
const angle = (p: ReturnType<typeof pose>, i = 0) => 2 * Math.atan2(p.turn[i].y, p.turn[i].w);

describe('acted motions', () => {
  it('reads a pose between two frames, and holds the first and the last', () => {
    const m = new Motions(file()), p = pose(); expect(m.length('fall')).toBe(2);
    m.at('fall', 0.55, p); expect(angle(p)).toBeCloseTo(0.275, 3); expect(p.way[1]).toBeCloseTo(0.275, 3); m.at('fall', -1, p); expect(angle(p)).toBeCloseTo(0, 3); m.at('fall', 9, p); expect(angle(p)).toBeCloseTo(1, 3);
  });
  it('goes round without a jump', () => {
    const m = new Motions(file()), p = pose(); let last = NaN; for (let t = 0; t < 8; t += 1 / 60) { m.at('stand', t, p, true); const a = angle(p); if (t) expect(Math.abs(a - last)).toBeLessThan(0.06); last = a; }
  });
  it('goes down smoothly either way, stays near where it fell, and comes to rest', () => {
    const m = new Motions(file()), p = pose(); for (const how of ['pitched', 'knees'] as const) { let last = NaN, way = NaN; for (let t = 0; t < 4; t += 1 / 60) { m.down(how, t, p); const a = angle(p); if (t) { expect(Math.abs(a - last)).toBeLessThan(0.08); expect(Math.abs(p.way[1] - way)).toBeLessThan(0.08); } last = a; way = p.way[1]; expect(Math.abs(way)).toBeLessThan(1); } m.down(how, 5, p); expect(angle(p)).toBeCloseTo(last, 4); }
  });
  it('refuses a file that lacks a motion or stops short', () => { expect(() => new Motions(file(1, 'chat'))).toThrow('chat'); expect(() => new Motions(file().slice(0, 4000))).toThrow(); });
});
