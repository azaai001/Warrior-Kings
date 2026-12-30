import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync, readdirSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { StoryRow } from '../server/profiles';
import { guard } from '../server/honeypot';
import { storyDesk, type Books } from '../server/story';
import { CHAPTERS } from '../src/story/sim/chapters';
import { atan2, cos, exp, hypot, sin } from '../src/story/sim/exact';
import { pilot } from '../src/story/sim/pilot';
import { Tape, mayRetry, replay, seedOf, tidy } from '../src/story/sim/tape';
import { World, still } from '../src/story/sim/world';

/** Plays a chapter the way the page does, with the untidy looks and extra key presses of a person. */
function play(id: string, player: string, run: string) {
  const c = CHAPTERS.find((q) => q.id === id)!, w = new World(c, seedOf(player, run)), tape = new Tape(player, run);
  for (let n = 0; n < 60 * 60 * 14 && !w.finished; n++) {
    const p = pilot(w, n), i = tidy({ ...p, yaw: p.yaw + Math.sin(n * 0.37) * 0.004 + (n % 900 > 600 ? Math.PI * 4 : 0), pitch: p.pitch + Math.cos(n * 0.21) * 0.003, press: n % 240 === 7 ? [...p.press, 'horn', 'bogus'] : p.press });
    if (w.fallen && mayRetry(w)) tape.retry(w);
    if (n % 500 === 3) { const q = tidy({ ...i, press: ['cycle'], choice: undefined }); tape.step(w, q, true); }
    for (let k = 0; k < 1 + (n % 4 === 3 ? 2 : 0); k++) tape.step(w, k ? { ...i, press: [], choice: undefined } : i); if (n % 3 === 0) w.sfx = [];
  }
  return { w, bytes: tape.bytes() };
}
const watch = (id: string, seed: number, b: Uint8Array, longest?: number) => { const g = replay(CHAPTERS.find((c) => c.id === id)!, seed, b, false, longest); for (;;) { const r = g.next(); if (r.done) return r.value; } };
const RUN = '11111111-2222-4333-8444-555555555555', RUN2 = '21111111-2222-4333-8444-555555555555';

describe('maths that is the same everywhere', () => {
  it('agrees with Math to the last few digits', () => {
    let worst = 0; const off = (a: number, b: number) => { worst = Math.max(worst, Math.abs(a - b) / Math.max(1, Math.abs(b))); };
    for (let k = -4000; k <= 4000; k++) { const x = k * 0.01237; off(sin(x), Math.sin(x)); off(cos(x), Math.cos(x)); off(exp(x / 8), Math.exp(x / 8)); off(hypot(x, 3), Math.hypot(x, 3)); for (const y of [-7, -1, -0.3, 0, 0.3, 1, 7]) { off(atan2(x, y), Math.atan2(x, y)); off(atan2(y, x), Math.atan2(y, x)); } }
    expect(worst).toBeLessThan(1e-15 * 4); for (const [y, x] of [[0, 0], [-0, 0], [0, -0], [-0, -0], [0, -1], [-0, -1], [1, 0], [-1, 0]]) expect(atan2(y, x)).toBe(Math.atan2(y, x));
  });
  it('is the only maths of its kind in the simulation', () => {
    const dir = new URL('../src/story/sim/', import.meta.url);
    for (const f of [...readdirSync(dir).filter((q) => q.endsWith('.ts')).map((q) => new URL(q, dir)), new URL('../src/economy/earn.ts', import.meta.url)]) expect(readFileSync(f, 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*/g, ''), String(f)).not.toMatch(/Math\.(sin|cos|tan|a?sinh?|acos|atan2?|exp|log\w*|pow|hypot|cbrt|random)\b|\bDate\b|performance\./);
  });
});

describe('the recording of a chapter', () => {
  for (const c of CHAPTERS) it(`${c.title} plays again exactly`, () => {
    for (const run of ['a', 'b']) {
      const { w, bytes } = play(c.id, 'me', run); expect(w.finished, `stuck at beat ${w.beat}`).toBe(true); expect(bytes.length).toBeLessThan(400_000);
      const r = watch(c.id, seedOf('me', run), bytes);
      expect(r).toMatchObject({ finished: true, killCowries: w.killCowries, falls: w.falls, caches: w.found, lastFind: w.lastFind }); expect(r.seconds).toBeCloseTo(w.time, 0);
    }
  }, 60_000);
  it('holds every number the simulation is given', () => { const i = tidy({ ...still(0), strafe: -0.001, forward: NaN, yaw: -0.00001, pitch: 9 }); expect([i.strafe, i.forward, i.yaw, i.pitch]).toEqual([0, 0, 0, 1.5]); });
  it('is worthless to another player or for another run, even in a chapter without a fight', () => {
    for (const id of ['invasion', 'conference']) { const { bytes } = play(id, 'me', 'a'); for (const [p, r] of [['you', 'a'], ['me', 'b']]) expect(() => { if (!watch(id, seedOf(p, r), bytes).finished) throw new Error('unfinished'); }, `${id} ${p} ${r}`).toThrow(/unfinished|Not a recording/); }
  }, 60_000);
  it('is refused when it is cut short, garbled, endless or longer than allowed', () => {
    const { bytes } = play('return', 'me', 'a'), seed = seedOf('me', 'a'), w = new World(CHAPTERS[0]), idle = new Tape('me', 'a'); for (let k = 0; k < 10; k++) { const i = tidy(still(0)); idle.step(w, i); }
    expect(() => { if (!watch('return', seed, bytes.slice(0, bytes.length >> 1)).finished) throw new Error('unfinished'); }).toThrow(/unfinished|Not a recording/); expect(watch('return', seed, idle.bytes()).finished).toBe(false); expect(watch('return', seed, new Uint8Array()).finished).toBe(false);
    for (const b of [[129], [0, 0], [0, 255, 255, 255, 255, 255, 255, 255, 255, 1], [0, 254, 255, 255, 7], [64, 2, 31, 99], [16, 2, 254, 3, 0]]) expect(() => watch('return', seed, Uint8Array.from([...b, 0, 0, 0, 0])), String(b)).toThrow('Not a recording');
    expect(() => watch('return', seed, bytes, 5)).toThrow('Not a recording');
  }, 60_000);
});

describe('the desk that pays for chapters', () => {
  let http: Server, bare: Server, url = '', dry = '', paid: StoryRow[] = [], since = 0; const seen = new Map<string, unknown>();
  const books: Books = {
    player: async (t) => (t.startsWith('ok-') ? t.slice(3) : null), progress: async () => ({ chapters: [], caches: ['cache-return-market'], since: new Date(since).toISOString() }),
    pay: async (row) => { const k = row.player + row.run; if (!seen.has(k)) { paid.push(row); seen.set(k, { wallet: { cowries: 50 }, lines: [] }); } return seen.get(k) as never; },
  };
  beforeAll(async () => {
    const open = async (b: Books | null) => { const s = createServer((_q, r) => { r.end('colyseus'); }); storyDesk(s, b); guard(s, { report: () => {} }); await new Promise<void>((r) => s.listen(0, r)); return [s, `http://localhost:${(s.address() as AddressInfo).port}`] as const; };
    [http, url] = await open(books); [bare, dry] = await open(null);
  });
  afterAll(() => { http.close(); bare.close(); });
  beforeEach(() => { paid = []; seen.clear(); since = Date.now() - 3_600_000; });
  const send = (who: string | null, body: Uint8Array, chapter = 'return', run = RUN, at = url) => fetch(`${at}/story/${chapter}/${run}`, { method: 'POST', headers: who ? { authorization: `Bearer ok-${who}` } : {}, body: body as Uint8Array<ArrayBuffer> });

  it('pays what the replay shows, once', async () => {
    const { w, bytes } = play('return', 'ann', RUN), r = await send('ann', bytes);
    expect(r.status).toBe(200); expect(r.headers.get('access-control-allow-origin')).toBe('*'); expect(await r.json()).toMatchObject({ wallet: { cowries: 50 } });
    expect(paid).toMatchObject([{ player: 'ann', run: RUN, chapter: 'return', kill_cowries: w.killCowries, caches: w.found }]); expect(paid[0].seconds).toBeGreaterThan(20);
    expect((await send('ann', bytes)).status).toBe(200); expect(paid).toHaveLength(1);
  }, 60_000);
  it('refuses a recording that belongs to someone else, another run or another chapter, and makes its sender wait', async () => {
    const { bytes } = play('invasion', 'ann', RUN);
    expect((await send('bob', bytes, 'invasion')).status).toBe(422); expect((await send('bob', bytes, 'invasion')).status).toBe(429);
    expect((await send('cat', bytes, 'invasion', RUN2)).status).toBe(422); expect((await send('dan', bytes, 'return')).status).toBe(422);
    since = Date.now(); expect((await send('eve', play('invasion', 'eve', RUN).bytes.slice(0, 0), 'invasion')).status).toBe(422); expect(paid).toEqual([]);
  }, 60_000);
  it('answers preflights, and turns away strangers, guesses and floods', async () => {
    const p = await fetch(`${url}/story/return/${RUN}`, { method: 'OPTIONS' }); expect(p.status).toBe(204); expect(p.headers.get('access-control-allow-headers')).toContain('authorization');
    expect((await fetch(`${url}/story/return/${RUN}`)).status).toBe(405); expect((await send(null, new Uint8Array(3))).status).toBe(401); expect((await send('ann', new Uint8Array(3), 'atlantis')).status).toBe(404);
    expect((await send('ann', new Uint8Array(3), 'return', RUN, dry)).status).toBe(503); expect(await (await fetch(`${url}/story/return/not-a-run`)).text()).toBe('colyseus');
    expect(await send('fay', new Uint8Array(1_600_000)).then((r) => r.status, () => 413)).toBe(413); expect(paid).toEqual([]);
  });
});
