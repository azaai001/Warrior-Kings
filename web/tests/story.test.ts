import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/story/sim/chapters';
import { VOICES } from '../src/story/sim/people';
import { CITY, clear, type Vec } from '../src/story/sim/place';
import { pilot } from '../src/story/sim/pilot';
import { World, still } from '../src/story/sim/world';

describe('the story', () => {
  for (const c of CHAPTERS) it(`${c.title} can be played from start to finish`, () => {
    const w = new World(c); let falls = 0, n = 0;
    for (; n < 60 * 60 * 14 && !w.finished; n++) { w.step(1 / 60, pilot(w, n)); if (w.fallen) { falls++; w.retry(); } }
    console.log(`${c.title}: ${(n / 3600).toFixed(1)} min, ${falls} falls, beat ${w.beat}/${c.beats.length}`);
    expect(w.finished, `stuck at beat ${w.beat} (${w.current?.type})`).toBe(true);
    expect(falls).toBeLessThan(4);
  });

  it('names every speaker and keeps every goal reachable', () => {
    for (const c of CHAPTERS) {
      const w = new World(c), reach = (at: Vec) => { const p = { x: c.start[0], z: c.start[1] }; for (let k = 0; k < 4000; k++) { const [x, z] = w.paths.steer(p.x, p.z, at[0], at[1]); p.x += x * 0.3; p.z += z * 0.3; if (Math.hypot(p.x - at[0], p.z - at[1]) < 2) return true; } return false; };
      for (const b of c.beats) {
        for (const l of b.type === 'say' || b.type === 'talk' ? b.lines : b.type === 'find' ? b.items.flatMap((i) => i.say ?? []) : b.type === 'choose' ? [b.prompt, ...b.options.flatMap((o) => o.reply)] : []) expect(VOICES[l[0]], l[0]).toBeTruthy();
        if (b.type === 'go') expect(reach(b.to), `${c.id} ${b.to}`).toBe(true);
        if (b.type === 'find') for (const i of b.items) expect(reach(i.at), `${c.id} ${i.id}`).toBe(true);
      }
    }
  });
});

describe('the masks', () => {
  const invasion = CHAPTERS.find((c) => c.id === 'invasion')!;
  const arena = () => { const w = new World({ ...invasion, cast: [], beats: [{ type: 'hold', seconds: 999, task: '', from: [[0, 200]], crowd: 0 }] }); return w; };
  it('raise blade damage only', () => {
    const w = arena(), hit = () => { const e = w.add('officer', 'officer', w.hero.x, w.hero.z + 1.5, 'none'); w.hero.act = 'idle'; for (let k = 0; k < 30; k++) w.step(1 / 60, { ...still(Math.PI), attack: k === 0 }); const d = e.max - e.hp; w.actors = [w.hero]; return d; };
    const plain = hit(); w.gear.mask = 'warrior'; const masked = hit();
    expect(plain).toBeGreaterThan(0); expect(masked).toBeGreaterThan(plain * 2);
  });
  it('vanishing makes gunfire miss, and only Idia stops the guns', () => {
    const w = arena(); w.gear.mask = 'warrior';
    w.step(1 / 60, { ...still(), press: ['pause'] }); expect(w.pause).toBe(0);
    w.step(1 / 60, { ...still(), press: ['vanish'] }); expect(w.vanish).toBeGreaterThan(2.9); w.damage(w.hero, 40, undefined, true); expect(w.hero.hp).toBe(100);
    w.gear.mask = 'idia'; w.add('redcoat', 'soldierA', w.hero.x, w.hero.z + 12, 'rifle'); w.step(1 / 60, { ...still(), press: ['pause'] }); expect(w.pause).toBeCloseTo(5, 1);
    let shots = 0; for (let k = 0; k < 290; k++) { w.sfx = []; w.step(1 / 60, still()); shots += w.sfx.filter((s) => s.type === 'shot').length; } expect(shots).toBe(0);
  });
});

it('houses stop bullets and the moat does not', () => { expect(clear(CITY, 0, 20, 40, 20)).toBeLessThan(1); expect(clear(CITY, 20, 46.8, 20, 70)).toBe(1); });
