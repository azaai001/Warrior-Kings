import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { HERALD } from '../src/game/sim/herald';
import { clip } from '../src/lib/voice';
import { spoken, street } from '../src/story/sim/script';
import { CHAPTERS } from '../src/story/sim/chapters';
import { VOICES } from '../src/story/sim/people';
import { CITY, clear, type Vec } from '../src/story/sim/place';
import { pilot } from '../src/story/sim/pilot';
import { ASSAULT, World, still } from '../src/story/sim/world';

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

describe('the assault rifle', () => {
  const invasion = CHAPTERS.find((c) => c.id === 'invasion')!;
  const field = () => {
    const w = new World({ ...invasion, cast: [], beats: [{ type: 'hold', seconds: 999, task: '', from: [[0, 200]], crowd: 0 }] });
    w.arms = ['ada', 'rifle', 'assault']; w.move(0, 0, 0); w.hero.weapon = 'ada';
    return w;
  };
  const shots = (w: World) => w.sfx.filter((s) => s.type === 'shot').length;
  const hold = (w: World, frames: number, extra: Partial<ReturnType<typeof still>> = {}) => {
    let n = 0; for (let k = 0; k < frames; k++) { w.sfx = []; w.step(1 / 60, { ...still(0), attack: true, aim: true, ...extra }); n += shots(w); } return n;
  };

  it('replaces the bow in every chapter loadout', () => {
    for (const c of CHAPTERS) expect(c.arms.includes('bow' as never), c.id).toBe(false);
    expect(CHAPTERS.find((c) => c.id === 'conqueror')!.arms).toEqual(['ada', 'assault']);
    expect(CHAPTERS.find((c) => c.id === 'invasion')!.arms).toEqual(['ada', 'rifle', 'assault']);
  });

  it('fires faster than the single-shot rifle and hits for less', () => {
    const rifle = field(); rifle.hero.weapon = 'rifle';
    const auto = field(); auto.hero.weapon = 'assault';
    const rifleShots = hold(rifle, 36), autoShots = hold(auto, 36);
    expect(rifleShots).toBe(1); expect(autoShots).toBeGreaterThan(3);
    const foe = auto.add('officer', 'officer', 0.55, -10, 'none'); foe.hp = foe.max = 400;
    auto.hero.weapon = 'assault'; auto.mag = ASSAULT.mag; auto.fireWait = 0; auto.reload = 0; auto.kick = 0;
    auto.sfx = []; auto.step(1 / 60, { ...still(0), attack: true, aim: true });
    const dealt = 400 - foe.hp; expect(dealt).toBeGreaterThan(0); expect(dealt).toBeLessThan(72);
  });

  it('fires 720 rounds a minute', () => { const w = field(); w.hero.weapon = 'assault'; expect(hold(w, 60)).toBe(12); });

  it('empties a magazine, then reloads from reserve', () => {
    const w = field(); w.hero.weapon = 'assault';
    hold(w, 60 * 4);
    expect(w.mag).toBe(0); expect(w.reload).toBeGreaterThan(0);
    for (let k = 0; k < 60 * 3 && w.reload > 0; k++) w.step(1 / 60, still());
    expect(w.reload).toBe(0); expect(w.mag).toBe(ASSAULT.mag); expect(w.reserve).toBe(ASSAULT.reserve - ASSAULT.mag);
  });

  it('switches with slots and the wheel, and keeps magazine state', () => {
    const w = field();
    w.step(1 / 60, { ...still(), press: ['slot3'] }); expect(w.hero.weapon).toBe('assault');
    w.step(1 / 60, { ...still(0), attack: true, aim: true }); expect(w.mag).toBe(ASSAULT.mag - 1);
    w.step(1 / 60, { ...still(), press: ['slot2'] }); expect(w.hero.weapon).toBe('rifle');
    w.step(1 / 60, { ...still(), press: ['cycle'] }); expect(w.hero.weapon).toBe('assault'); expect(w.mag).toBe(ASSAULT.mag - 1);
    w.step(1 / 60, { ...still(), press: ['slot1'] }); expect(w.hero.weapon).toBe('ada');
  });

  it('gives one allied warrior the assault rifle, and that warrior fires bursts', () => {
    const w = field(); w.allies(4, 0, 2);
    const gunner = w.actors.find((a) => a.kind === 'ally' && a.weapon === 'assault');
    expect(gunner).toBeTruthy(); expect(w.actors.some((a) => a.weapon === ('bow' as never))).toBe(false);
    const foe = w.add('officer', 'officer', gunner!.x, gunner!.z - 8, 'none'); foe.hp = foe.max = 400;
    let auto = 0; for (let k = 0; k < 180; k++) { w.sfx = []; w.step(1 / 60, still()); auto += w.sfx.filter((s) => s.type === 'shot' && s.auto).length; }
    expect(auto).toBeGreaterThan(1);
  });

  it('leaves mask damage bonuses on the ada', () => {
    const w = field(); w.gear.mask = 'warrior'; w.hero.weapon = 'assault';
    const foe = w.add('officer', 'officer', 0.55, -10, 'none'); foe.hp = foe.max = 400;
    w.step(1 / 60, { ...still(0), attack: true, aim: true });
    expect(400 - foe.hp).toBeLessThan(40);
    w.hero.weapon = 'ada'; w.hero.act = 'idle'; foe.hp = 400; foe.x = 0; foe.z = 1.5;
    for (let k = 0; k < 30; k++) w.step(1 / 60, { ...still(Math.PI), attack: k === 0 });
    expect(400 - foe.hp).toBeGreaterThan(70);
  });

  it('does not skip the single-shot reload by swapping weapons', () => {
    const w = field(); w.hero.weapon = 'rifle';
    expect(hold(w, 1)).toBe(1);
    for (const slot of ['slot1', 'slot2']) w.step(1 / 60, { ...still(0), press: [slot] });
    expect(w.hero.weapon).toBe('rifle'); expect(hold(w, 60)).toBe(0); expect(hold(w, 120)).toBe(1);
  });

  it('sends bullets where the kicked camera points', () => {
    const w = field(); w.hero.weapon = 'assault'; hold(w, 60);
    const climb = (kick: number) => { w.kick = kick; w.fireWait = 0; w.reload = 0; w.mag = 5; w.sfx = []; w.step(1 / 60, { ...still(0), attack: true, aim: true }); return w.sfx.find((s) => s.type === 'shot')!.to![1]; };
    expect(climb(0.12)).toBeGreaterThan(climb(0) + 0.5);
  });

  it('frees an allied gunner whose target dies mid-burst', () => {
    const w = field(); w.allies(4, 0, 2);
    const gunner = w.actors.find((a) => a.kind === 'ally' && a.weapon === 'assault')!;
    gunner.act = 'fire'; gunner.t = 0; gunner.burst = 2;
    for (let k = 0; k < 30; k++) w.step(1 / 60, still());
    expect(gunner.act).toBe('idle');
  });
});

describe('wounds', () => {
  const invasion = CHAPTERS.find((c) => c.id === 'invasion')!;
  const field = (weapon: 'ada' | 'rifle' | 'assault') => { const w = new World({ ...invasion, cast: [], beats: [{ type: 'hold', seconds: 999, task: '', from: [[0, 200]], crowd: 0 }] }); w.move(0, 0, 0); w.hero.weapon = weapon; return w; };
  const wounds = (w: World) => w.sfx.filter((s) => s.type === 'wound');

  for (const gun of ['rifle', 'assault'] as const) it(`the ${gun} marks the body it hits, at the point it hits`, () => {
    const w = field(gun), foe = w.add('officer', 'officer', 0.55, -10, 'none'); foe.hp = foe.max = 400;
    w.step(1 / 60, { ...still(0), attack: true, aim: true });
    const [hit] = wounds(w), shot = w.sfx.find((s) => s.type === 'shot')!;
    expect(shot.into).toBe('flesh'); expect(hit.wound!.id).toBe(foe.id); expect(hit.wound!.blade).toBe(false); expect(hit.wound!.killed).toBe(false);
    expect(Math.hypot(hit.at![0] - foe.x, hit.at![2] - foe.z)).toBeLessThan(0.9); expect(hit.wound!.dir[2]).toBeLessThan(-0.9);
  });

  it('a blade cuts everyone it reaches, and says when it kills', () => {
    const w = field('ada'); const a = w.add('rival', 'rival', -0.5, -1.4, 'none'), b = w.add('rival', 'rival', 0.5, -1.4, 'none'); a.hp = 5; a.cool = b.cool = 9;
    const got: ReturnType<typeof wounds> = []; for (let k = 0; k < 30; k++) { w.sfx = []; w.step(1 / 60, { ...still(0), attack: k === 0 }); got.push(...wounds(w)); }
    expect(got.map((s) => s.wound!.id).sort()).toEqual([a.id, b.id].sort()); expect(got.every((s) => s.wound!.blade)).toBe(true);
    expect(got.find((s) => s.wound!.id === a.id)!.wound!.killed).toBe(true);
  });

  it('a miss, or a cannon, does not bleed', () => {
    const w = field('rifle'); w.step(1 / 60, { ...still(0), attack: true, aim: true }); expect(wounds(w)).toHaveLength(0); expect(w.sfx.find((s) => s.type === 'shot')!.into).not.toBe('flesh');
    const gun = w.add('cannon', 'cannon', 0, -9, 'none'); w.sfx = []; w.damage(gun, 20, w.hero); expect(wounds(w)).toHaveLength(0);
  });
});

describe('finding the way', () => {
  it('leads from the start of every chapter to its goals without crossing a wall', () => {
    for (const c of CHAPTERS) {
      const w = new World(c), goals = c.beats.flatMap((b): Vec[] => (b.type === 'go' ? [b.to] : b.type === 'find' ? b.items.map((i) => i.at) : []));
      for (const g of goals) { const way = w.paths.route(c.start[0], c.start[1], g[0], g[1], 400), end = way[way.length - 1]; expect(Math.hypot(end[0] - g[0], end[1] - g[1]), `${c.id} ${g}`).toBeLessThan(1.6); for (let i = 1; i < way.length; i++) expect(clear(w.map, ...way[i - 1], ...way[i], 0), `${c.id} ${g} step ${i}`).toBe(1); }
    }
  });
  it('points at the nearest goal, then at the nearest enemy, and not during a scene', () => {
    const base = CHAPTERS[0], w = new World({ ...base, cast: [], start: [0, 0, 0], beats: [{ type: 'find', task: 'x', items: [{ id: 'a', at: [0, 30], look: 'stake', label: 'a' }, { id: 'b', at: [0, -10], look: 'stake', label: 'b' }] }] });
    expect(w.guide).toEqual({ at: [0, -10], foe: false });
    const f = new World({ ...base, cast: [], start: [0, 0, 0], beats: [{ type: 'fight', task: 'x', waves: [[{ kind: 'rival', at: [0, 20] }]] }] }); expect(f.guide?.foe).toBe(true);
    expect(new World(base).talking).toBe(true); expect(new World(base).guide).toBeNull();
  });
});

it('has a recording for every spoken line, and none left over', () => {
  const need = new Set([...CHAPTERS.flatMap((c) => [...spoken(c), ...street(c)]), ...HERALD].map(([who, text]) => clip(who, text))), have = new Set(readdirSync(new URL('../public/assets/story/voice', import.meta.url)).map((f) => f.replace('.mp3', '')));
  expect([...need].filter((f) => !have.has(f))).toEqual([]); expect([...have].filter((f) => !need.has(f))).toEqual([]);
});
