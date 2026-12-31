import { describe, expect, it } from 'vitest';
import { Recoil } from '../src/game/client/recoil';
import { canSee } from '../src/game/sim/bots';
import { coverAhead, groundAt, rayWorld } from '../src/game/sim/collision';
import { Match, type Player } from '../src/game/sim/match';
import { FULL_HP, REGEN, MODE_IDS, MODES, PHASE, type ModeId } from '../src/game/sim/modes';
import { goalFor, walk } from '../src/game/sim/guide';
import { findPath } from '../src/game/sim/nav';
import { Btn, EYE, MOVE, copyBody, newBody, stepMove, stepWeapon, type Cmd } from '../src/game/sim/player';
import { levelFor, xpForLevel } from '../src/game/sim/progression';
import { WEAPONS, defaultLoadout, gun, sanitizeLoadout, stats, type WeaponId } from '../src/game/sim/weapons';
import level from '../src/game/world/level.json';

const cmd = (p: Player, o: Partial<Cmd> = {}): Cmd => ({ seq: p.lastSeq + 1, mx: 0, mz: 0, yaw: 0, pitch: 0, b: 0, vt: 1e9, ...o });
/** Two people on open ground, 8 m apart along -Z, match live. */
function duel(weapon: WeaponId = 'longrifle', mode: ModeId = 'tdm') {
  const m = new Match(mode, 5);
  const l = { primary: gun(weapon), secondary: gun(weapon === 'ada' ? 'repeater' : 'ada') };
  const a = m.join('a', l), b = m.join('b', undefined, false, 1);
  m.phase = PHASE.live; m.timer = 1000;
  Object.assign(a.body, { x: 9.5, z: 17.5, y: 0 }); Object.assign(b.body, { x: 9.5, z: 12.5, y: 0 });
  a.shield = b.shield = 0;
  for (let i = 0; i < 24; i++) { m.pushCmd(a, cmd(a)); m.pushCmd(b, cmd(b)); m.step(); }
  return { m, a, b };
}
const down = -Math.atan2(0.45, 5); // aim at the chest from eye height

describe('weapons', () => {
  it('a longrifle shot to the body hurts, two to the head kill', () => {
    const x = duel(); x.m.pushCmd(x.a, cmd(x.a, { pitch: down, b: Btn.fire | Btn.aim })); x.a.body.ads = 1; x.m.step();
    expect(x.b.hp).toBeCloseTo(FULL_HP - 72, 5);
    const y = duel(); y.a.body.ads = 1; y.m.pushCmd(y.a, cmd(y.a, { pitch: 0.003, b: Btn.fire | Btn.aim })); y.m.step();
    expect(y.b.hp).toBeCloseTo(FULL_HP - 144, 5); y.a.body.fireT = y.a.body.heat = y.a.body.prev = 0; y.m.pushCmd(y.a, cmd(y.a, { pitch: 0.003, b: Btn.fire | Btn.aim })); y.m.step();
    expect(y.b.alive).toBe(false);
    expect(y.a.headshots).toBe(1);
    expect(y.m.scores[y.a.team as 0 | 1]).toBe(1);
  });
  it('wounds heal at the set rate after five quiet seconds', () => {
    const { m, a, b } = duel(); m.hurt(a, b, 150, 'longrifle', false); const wait = (s: number) => { for (let i = 0; i < s * 60; i++) m.step(); };
    wait(4.9); expect(b.hp).toBe(FULL_HP - 150); wait(2.1); expect(b.hp).toBeGreaterThan(FULL_HP - 150 + REGEN * 1.9); expect(b.hp).toBeLessThan(FULL_HP); wait(2); expect(b.hp).toBe(FULL_HP);
  });
  it('enforces fire rate and magazine size on the server', () => {
    const { m, a } = duel('repeater');
    a.body.yaw = Math.PI;
    for (let i = 0; i < 60; i++) { m.pushCmd(a, cmd(a, { yaw: Math.PI, b: Btn.fire })); m.step(); }
    const shots = m.events.filter((e) => e.e === 'shot').length;
    expect(shots).toBe(12); // 720 a minute
    for (let i = 0; i < 180; i++) { m.pushCmd(a, cmd(a, { yaw: Math.PI, b: Btn.fire })); m.step(); }
    expect(m.events.filter((e) => e.e === 'shot').length).toBe(30);
    expect(a.body.reloadT).toBeGreaterThan(0);
  });
  it('reload moves rounds from reserve to magazine', () => {
    const { m, a } = duel('repeater');
    a.body.mag[0] = 4;
    m.pushCmd(a, cmd(a, { b: Btn.reload })); m.step();
    for (let i = 0; i < 140; i++) { m.pushCmd(a, cmd(a)); m.step(); }
    expect(a.body.mag[0]).toBe(30); expect(a.body.reserve[0]).toBe(stats(a.loadout.primary).reserve - 26);
  });
  it('a drawn bow looses an arrow that flies and hits', () => {
    const { m, a, b } = duel('bow');
    for (let i = 0; i < 50; i++) { m.pushCmd(a, cmd(a, { pitch: -0.06, b: Btn.fire })); m.step(); }
    expect(b.hp).toBe(FULL_HP);
    for (let i = 0; i < 30; i++) { m.pushCmd(a, cmd(a, { pitch: -0.06 })); m.step(); }
    expect(b.alive && b.hp === FULL_HP).toBe(false);
  });
  it('the ada needs to be close and facing', () => {
    const { m, a, b } = duel('ada');
    const swing = () => { for (let i = 0; i < 40; i++) { m.pushCmd(a, cmd(a, { b: i < 2 ? Btn.fire : 0 })); m.step(); } };
    swing(); expect(b.hp).toBe(FULL_HP);
    Object.assign(a.body, { x: 2, z: 14 }); Object.assign(b.body, { x: 2, z: 12.4, yaw: Math.PI }); // clear ground, face to face
    for (let i = 0; i < 40; i++) { m.pushCmd(a, cmd(a, { b: i < 2 ? Btn.fire : 0 })); m.pushCmd(b, cmd(b, { yaw: Math.PI })); m.step(); }
    expect(b.hp).toBe(FULL_HP - 55);
  });
  it('the sawn-off strikes as one blow, ruinous up close and feeble far off', () => {
    const blast = (apart: number) => { const { m, a, b } = duel('sawnoff'); Object.assign(a.body, { x: 2, z: 14, ads: 1 }); Object.assign(b.body, { x: 2, z: 14 - apart }); for (let i = 0; i < 12; i++) { m.pushCmd(a, cmd(a)); m.pushCmd(b, cmd(b)); m.step(); } a.body.ads = 1; m.events = []; m.pushCmd(a, cmd(a, { pitch: -Math.atan2(0.45, apart), b: Btn.fire | Btn.aim })); m.step(); return { m, a, b }; };
    const { m, a, b } = blast(2), shots = m.events.filter((e) => e.e === 'shot'), w = stats(gun('sawnoff'));
    expect(shots).toHaveLength(1); expect(shots[0].e === 'shot' && shots[0].more).toHaveLength(w.pellets! - 1); expect(m.events.filter((e) => e.e === 'hit')).toHaveLength(1);
    expect(b.hp).toBeCloseTo(FULL_HP - w.damage * w.pellets!, 0); expect(a.body.mag[0]).toBe(1);
    expect(FULL_HP - blast(9).b.hp).toBeLessThan(w.damage * w.pellets! * 0.6);
  });
  it('the revolver fires once a press, six times, and needs four to the body', () => {
    const { m, a, b } = duel('revolver'); b.hp = 1e6; let shots = 0;
    for (let i = 0; i < 30; i++) { m.pushCmd(a, cmd(a, { pitch: down, b: Btn.fire })); m.step(); } expect(a.body.mag[0]).toBe(5);
    for (let i = 0; i < 110; i++) { m.events = []; m.pushCmd(a, cmd(a, { pitch: down, b: i % 2 ? Btn.fire : 0 })); m.step(); shots += m.events.filter((e) => e.e === 'shot').length; } expect(shots).toBe(5);
    expect(Math.ceil(FULL_HP / stats(gun('revolver')).damage)).toBe(4);
  });
  it('keeps the new guns for those who have earned them', () => {
    const at = (level: number) => { const l = sanitizeLoadout({ primary: gun('sawnoff'), secondary: gun('revolver') }, level); return [l.primary.id, l.secondary.id]; };
    expect(at(1)).toEqual(['repeater', 'ada']); expect(at(2)).toEqual(['repeater', 'revolver']); expect(at(4)).toEqual(['sawnoff', 'revolver']);
  });
  it('walls stop bullets', () => {
    expect(rayWorld(0, 1.6, -12, 0, 0, -1, 100)).toBeLessThan(5);
    expect(rayWorld(-7, 0.6, 8, 0, 0, -1, 100)).toBeLessThan(4);  // low wall blocks a crouched shot
    expect(rayWorld(-7, 1.6, 8, 0, 0, -1, 100)).toBeGreaterThan(8); // and not a standing one
  });
  it('strips locked, unknown and mismatched kit', () => {
    const l = sanitizeLoadout({ primary: { id: 'musket', optic: 'longGlass' }, secondary: { id: '__proto__' } }, 1);
    expect(l.primary.id).toBe('repeater'); expect(l.secondary.id).toBe('ada');
    const ok = sanitizeLoadout({ primary: { id: 'repeater', optic: 'longGlass', magazine: 'drumMagazine', barrel: 'muffler' }, secondary: { id: 'bow' } }, 30);
    expect(ok.primary).toEqual({ id: 'repeater', optic: 'none', barrel: 'muffler', magazine: 'drumMagazine' });
    expect(stats(ok.primary).magazine).toBe(45);
  });
});

describe('movement', () => {
  const run = (n: number, f: (i: number) => Partial<Cmd>, b = Object.assign(newBody(), { x: 0, z: 18 })) => {
    const l = defaultLoadout(); let top = 0;
    for (let i = 0; i < n; i++) { const c: Cmd = { seq: i + 1, mx: 0, mz: 0, yaw: Math.PI / 2, pitch: 0, b: 0, vt: 0, ...f(i) }; stepMove(b, c, l); stepWeapon(b, c, l, () => {}); top = Math.max(top, b.y); }
    return { b, top, speed: Math.hypot(b.vx, b.vz) };
  };
  it('walks, sprints and slides at different speeds', () => {
    const walk = run(50, () => ({ mz: 1 })).speed, sprint = run(50, () => ({ mz: 1, b: Btn.sprint })).speed;
    const slide = run(55, (i) => ({ mz: 1, b: Btn.sprint | (i >= 50 ? Btn.crouch : 0) }));
    expect(sprint).toBeGreaterThan(walk * 1.4);
    expect(slide.b.stance).toBe(2); expect(slide.speed).toBeGreaterThan(sprint);
  });
  it('jumps about 0.9 m and lands', () => {
    const { b, top } = run(70, (i) => ({ b: i === 0 ? Btn.jump : 0 }));
    expect(top).toBeGreaterThan(0.75); expect(top).toBeLessThan(1.05); expect(b.y).toBe(0); expect(b.grounded).toBe(true);
  });
  it('never leaves the castle', () => {
    for (let a = 0; a < 6.28; a += 0.45) { const { b } = run(600, (i) => ({ mz: 1, yaw: a, b: Btn.sprint | (i % 40 === 0 ? Btn.jump : 0) }), Object.assign(newBody(), { x: 5, z: 7.5 })); expect(Math.abs(b.x)).toBeLessThan(22.8); expect(Math.abs(b.z)).toBeLessThan(Math.abs(b.x) < 3.3 ? 24.5 : 22.8); /* gate alcove */ }
  });
  it('climbs the keep steps', () => { expect(groundAt(0, -15.1, 0.51, 0.36)).toBeCloseTo(0.68); });
  it('prediction replayed from a server state gives the same result', () => {
    const l = defaultLoadout(), start = Object.assign(newBody(), { x: 3, z: 6 });
    const cmds: Cmd[] = Array.from({ length: 90 }, (_, i) => ({ seq: i + 1, mx: Math.sin(i / 9), mz: 1, yaw: i / 30, pitch: 0, b: (i % 30 < 2 ? Btn.jump : 0) | Btn.sprint, vt: 0 }));
    const go = (b: ReturnType<typeof newBody>, c: Cmd[]) => { for (const x of c) { stepMove(b, x, l); stepWeapon(b, x, l, () => {}); } return b; };
    const whole = go(copyBody(start), cmds), mid = go(copyBody(start), cmds.slice(0, 40));
    expect(go(JSON.parse(JSON.stringify(mid)), cmds.slice(40))).toEqual(whole);
  });
});

describe('recoil', () => {
  it('the M4 is softer than the AK-47 up close and harder far away, takes a scope but not the drum, and stays locked until level 3', () => {
    const { m, a, b } = duel('carbine'); b.hp = 1e6; for (let i = 0; i < 30; i++) { m.pushCmd(a, cmd(a, { b: Btn.fire })); m.step(); } expect(a.body.mag[0]).toBeLessThan(28);
    const at = (id: 'repeater' | 'carbine', d: number) => { const w = WEAPONS[id], k = Math.min(1, Math.max(0, (d - w.falloff[0]) / (w.falloff[1] - w.falloff[0]))); return w.damage + (w.minDamage - w.damage) * k; };
    expect(at('carbine', 8)).toBeLessThan(at('repeater', 8)); expect(at('carbine', 34)).toBeGreaterThan(at('repeater', 34));
    const fit = (level: number) => sanitizeLoadout({ primary: { id: 'carbine', optic: 'longGlass', magazine: 'drumMagazine' }, secondary: gun('ada') }, level).primary;
    expect(fit(2).id).toBe('repeater'); expect(fit(3)).toEqual(gun('carbine')); expect(fit(6)).toEqual({ ...gun('carbine'), optic: 'longGlass' });
  });
  it('the Marksman Rifle fires once for each pull, reaches further than the M4, has its own sight, and stays locked until level 6', () => {
    const { m, a, b } = duel('marksman'); b.hp = 1e6; for (let i = 0; i < 60; i++) { m.pushCmd(a, cmd(a, { b: Btn.fire })); m.step(); } expect(a.body.mag[0]).toBe(WEAPONS.marksman.magazine - 1);
    expect(WEAPONS.marksman.falloff[0]).toBeGreaterThan(WEAPONS.carbine.falloff[0]); const fit = (level: number) => sanitizeLoadout({ primary: { id: 'marksman', optic: 'longGlass', barrel: 'rifledBarrel' }, secondary: gun('ada') }, level).primary;
    expect(fit(5).id).toBe('repeater'); expect(fit(6)).toEqual({ ...gun('marksman'), barrel: 'rifledBarrel' });
  });
  it.each(['repeater', 'carbine', 'marksman', 'longrifle', 'musket', 'revolver', 'sawnoff'] as const)('holding the trigger on a %s never walks the aim away', (id) => {
    const l = { primary: gun(id), secondary: gun('ada') }, b = newBody(l), r = new Recoil(); b.reserve[0] = 999;
    let pitch = 0, yaw = 0, top = 0, wide = 0, shots = 0;
    for (let i = 0; i < 60 * 8; i++) {
      stepWeapon(b, { seq: i + 1, mx: 0, mz: 0, yaw: 0, pitch: 0, b: WEAPONS[id].type === 'auto' || i % 2 ? Btn.fire : 0, vt: 0 }, l, (f) => { if (f.kind === 'bullet') { shots++; pitch += f.kick[0]; yaw += f.kick[1]; r.kick(...f.kick); } });
      top = Math.max(top, pitch); wide = Math.max(wide, Math.abs(yaw));
      const [u, s] = r.settle(1 / 60); pitch -= u; yaw -= s;
    }
    expect(shots).toBeGreaterThan(1); const deg = 180 / Math.PI;
    expect(top * deg).toBeLessThan(WEAPONS[id].type === 'auto' ? 1.2 : 3.5); expect(wide * deg).toBeLessThan(1);
    for (let i = 0; i < 60; i++) { const [u, s] = r.settle(1 / 60); pitch -= u; yaw -= s; }
    expect(Math.abs(pitch) * deg).toBeLessThan(0.01); expect(Math.abs(yaw) * deg).toBeLessThan(0.01);
  });
});

describe('cover', () => {
  /** `a` right behind the low wall at x -9..-5, z 3.6..4.4, facing it; `b` 9 m beyond. */
  const wall = () => {
    const { m, a, b } = duel('repeater');
    const hold = (n: number, bits: number, enemy: Partial<Cmd> = {}) => { for (let i = 0; i < n; i++) { Object.assign(a.body, { x: -7, z: 4.85 }); Object.assign(b.body, { x: -7, z: -5 }); m.pushCmd(a, cmd(a, { b: bits })); m.pushCmd(b, cmd(b, { yaw: Math.PI, ...enemy })); m.step(); } };
    hold(30, Btn.crouch);
    return { m, a, b, hold };
  };
  it('a crouched player is hidden behind every low wall and crate that counts as cover', () => {
    const { a, b } = wall();
    expect(coverAhead(-7, 4.85, 0, 0)).toBeCloseTo(1.2); expect(coverAhead(-7, 4.85, 0, Math.PI)).toBe(0);
    expect(a.body.eye).toBeCloseTo(EYE.crouch, 2); expect(canSee(b, a)).toBe(false);
    const low = [...level.colliders.boxes.map((c) => c[4]), ...level.colliders.circles.map((c) => c[3])].filter((h) => h > 1 && h < 1.45);
    expect(low.length).toBeGreaterThan(10); for (const h of low) expect(EYE.crouch + 0.18).toBeLessThanOrEqual(h + 1e-9);
  });
  it('stops every bullet while hidden, and not one standing up', () => {
    const shots = (bits: number) => { const { a, hold } = wall(); hold(30, bits); const aim = Math.atan2(a.body.eye - EYE.stand, 9.85); hold(60, bits, { pitch: aim, b: Btn.fire | Btn.aim }); return FULL_HP - a.hp; };
    expect(shots(Btn.crouch)).toBe(0); expect(shots(0)).toBeGreaterThan(0);
  });
  it('aiming raises the eyes over the edge to shoot, and letting go hides again', () => {
    const { m, a, b, hold } = wall();
    hold(30, Btn.crouch | Btn.aim); expect(a.body.stance).toBe(1); expect(a.body.eye).toBeCloseTo(1.2 + EYE.peek, 1); expect(canSee(b, a)).toBe(true);
    m.pushCmd(a, cmd(a, { pitch: Math.atan2(1.2 - a.body.eye, 9.85), b: Btn.crouch | Btn.aim | Btn.fire })); m.step(); expect(b.hp).toBeLessThan(FULL_HP);
    hold(30, Btn.crouch); expect(a.body.eye).toBeCloseTo(EYE.crouch, 2); expect(canSee(b, a)).toBe(false);
  });
});

describe('anti-cheat', () => {
  it('rejects malformed, replayed and out-of-range commands', () => {
    const { m, a } = duel();
    for (const bad of [null, 5, {}, cmd(a, { mx: NaN }), cmd(a, { yaw: Infinity }), cmd(a, { seq: 1 }), { ...cmd(a), seq: '9' }]) expect(m.pushCmd(a, bad)).toBe(false);
    expect(m.pushCmd(a, cmd(a, { mx: 50, pitch: 9 }))).toBe(true);
    expect(a.queue.at(-1)).toMatchObject({ mx: 1, pitch: 1.5 });
  });
  it('sending commands faster than real time does not make you faster', () => {
    const go = (per: number) => {
      const m = new Match('tdm', 3), a = m.join('a'); m.phase = PHASE.live; m.timer = 1000;
      Object.assign(a.body, { x: 18, z: 18 });
      for (let t = 0; t < 120; t++) { for (let i = 0; i < per; i++) m.pushCmd(a, cmd(a, { mz: 1, yaw: Math.PI / 2, b: Btn.sprint })); m.step(); }
      return 18 - a.body.x;
    };
    expect(go(5)).toBeLessThanOrEqual(go(1) + (MOVE.sprint * 13) / 60);
  });
  it('rewinds targets to what the shooter saw, within a cap', () => {
    const shoot = (ago: number) => {
      const { m, a, b } = duel();
      const seen = m.tickNo; a.body.ads = 1;
      for (let i = 0; i < ago; i++) { b.body.x += 0.2; m.step(); }
      m.pushCmd(a, cmd(a, { pitch: down, b: Btn.fire | Btn.aim, vt: seen })); a.body.ads = 1; m.step();
      return b.hp;
    };
    expect(shoot(8)).toBeLessThan(FULL_HP);
    expect(shoot(20)).toBe(FULL_HP);
  });
});

describe('modes', () => {
  it.each(MODE_IDS)('%s plays to a finish with bots', (mode) => {
    const m = new Match(mode, 11);
    m.fillBots();
    if (mode === 'ffa') m.join('Osaro', undefined, true, 0); // soldiers alone have nobody to fight
    let guard = 60 * 60 * 14;
    while (m.phase !== PHASE.over && guard-- > 0) { m.step(); m.events = m.events.filter((e) => e.e === 'phase'); }
    expect(m.phase).toBe(PHASE.over);
    expect(m.players.reduce((s, p) => s + p.kills, 0)).toBeGreaterThan(5);
    if (mode === 'dom') expect(Math.max(...m.scores)).toBeGreaterThan(20);
    if (mode === 'snd') expect(Math.max(...m.scores)).toBe(MODES.snd.limit);
    for (const p of m.players) { expect(Number.isFinite(p.body.x)).toBe(true); expect(p.xp).toBeGreaterThan(0); }
  }, 30_000);
  it('plants and explodes in Search and Destroy', () => {
    const m = new Match('snd', 2), a = m.join('a'), b = m.join('b', undefined, false, 1);
    m.phase = PHASE.live; m.timer = 100;
    const atk = a.team === m.attackers ? a : b;
    Object.assign(atk.body, { x: level.sites.A[0], z: level.sites.A[1] });
    for (let i = 0; i < 60 * 4; i++) { m.pushCmd(atk, cmd(atk, { b: Btn.use })); m.step(); }
    expect(m.keg.site).toBe('A');
    for (let i = 0; i < 60 * 36 && m.phase === PHASE.live; i++) m.step();
    expect(m.phase).toBe(PHASE.roundEnd); expect(m.scores[atk.team as 0 | 1]).toBe(1);
  });
  it('never spawns two people inside each other', () => {
    for (let seed = 1; seed < 60; seed++) for (const mode of MODE_IDS) {
      const m = new Match(mode, seed); m.join('p'); m.fillBots();
      for (const a of m.players) for (const b of m.players) if (a !== b) expect(Math.hypot(a.body.x - b.body.x, a.body.z - b.body.z)).toBeGreaterThan(1.5);
    }
  });
  it('replaces a bot when a person joins and keeps teams even', () => {
    const m = new Match('tdm', 4); m.fillBots(); m.join('p'); m.fillBots();
    expect(m.players).toHaveLength(8);
    expect(m.players.filter((p) => p.team === 0)).toHaveLength(4);
  });
  it.each(MODE_IDS)('%s sets people as Benin warriors against British soldiers', (mode) => {
    const teams = mode !== 'ffa', m = new Match(mode, 4), people = ['p', 'q'].map((n) => m.join(n)); m.fillBots();
    expect(people.every((p) => p.side === 0)).toBe(true);
    const soldiers = m.players.filter((p) => p.side === 1); expect(soldiers.every((p) => p.bot && p.loadout.primary.id !== 'bow')).toBe(true);
    expect(soldiers).toHaveLength(4); expect(m.players.filter((p) => p.side === 0)).toHaveLength(teams ? 4 : 2);
    m.leave(people[1].id); m.fillBots(); expect(m.players.filter((p) => p.side === 1)).toHaveLength(teams ? 4 : 3);
  });
  it('lets soldiers spare each other in Free for All, but not warriors', () => {
    const go = (side: 0 | 1) => { const m = new Match('ffa', 5), a = m.join('a', { primary: gun('longrifle'), secondary: gun('ada') }, false, side), b = m.join('b', undefined, false, side); m.phase = PHASE.live; m.timer = 1000; Object.assign(a.body, { x: 9.5, z: 17.5, y: 0 }); Object.assign(b.body, { x: 9.5, z: 12.5, y: 0 }); a.shield = b.shield = 0;
      for (let i = 0; i < 24; i++) { m.pushCmd(a, cmd(a)); m.pushCmd(b, cmd(b)); m.step(); } a.body.ads = 1; m.pushCmd(a, cmd(a, { pitch: down, b: Btn.fire | Btn.aim })); m.step(); return b.hp; };
    expect(go(1)).toBe(FULL_HP); expect(go(0)).toBeLessThan(FULL_HP);
  });
});

describe('arena', () => {
  it('every spawn and objective is reachable', () => {
    const goals = [...Object.values(level.points), ...Object.values(level.sites)];
    for (const s of Object.values(level.spawns).flat()) for (const g of goals) {
      const path = findPath(s[0], s[1], g[0], g[1]);
      expect(path.length, `${s} -> ${g}`).toBeGreaterThan(0);
      expect(Math.hypot(path.at(-1)![0] - g[0], path.at(-1)![1] - g[1])).toBeLessThan(1.5);
    }
  });
  it('levels are monotonic', () => { for (let l = 1; l < 30; l++) { expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l)); expect(levelFor(xpForLevel(l))).toBe(l); } });
});

describe('finding the way', () => {
  const state = (m: Match) => ({ phase: m.phase, attackers: m.attackers, points: m.points, keg: m.keg });
  it('sends each side to what it must do', () => {
    const m = new Match('snd', 3); m.phase = PHASE.live; const near = { x: -10, z: -4 };
    expect(goalFor('snd', state(m), { ...near, team: m.attackers }, null)).toMatchObject({ id: 'A', label: 'Plant at A' });
    expect(goalFor('snd', state(m), { ...near, team: 1 - m.attackers }, null)).toMatchObject({ id: 'A', label: 'Defend A' });
    m.keg = { site: 'B', x: 11, z: -4, fuse: 20 }; expect(goalFor('snd', state(m), { ...near, team: 1 - m.attackers }, null)).toMatchObject({ id: 'keg', label: 'Defuse the keg', at: [11, -4] });
    const d = new Match('dom', 3); d.phase = PHASE.live; d.points[0].owner = 0; expect(goalFor('dom', state(d), { ...near, team: 0 }, null)!.id).not.toBe('A'); expect(goalFor('dom', state(d), { ...near, team: 1 }, null)).toMatchObject({ id: 'A', label: 'Take the Workshop' });
  });
  it('knows only the gunfire a player could hear, and stops when the match is over', () => {
    const m = new Match('tdm', 3); m.phase = PHASE.live; expect(goalFor('tdm', state(m), { x: 0, z: 2, team: 0 }, null)).toBeNull(); expect(goalFor('tdm', state(m), { x: 0, z: 2, team: 0 }, [9, 9])).toMatchObject({ foe: true, at: [9, 9] });
    m.phase = PHASE.over; expect(goalFor('tdm', state(m), { x: 0, z: 2, team: 0 }, [9, 9])).toBeNull();
  });
  it('walks to every point and site from every corner without touching a wall', () => {
    for (const [x, z] of [[9.5, 17.5], [-14.5, -4], [14.5, 9], [0.8, 5]]) for (const [gx, gz] of [...Object.values(level.points), ...Object.values(level.sites)]) {
      const w = walk(x, z, [gx, gz]), end = w[w.length - 1]; expect(Math.hypot(end[0] - gx, end[1] - gz)).toBeLessThan(1.5);
      for (let i = 1; i < w.length; i++) { const dx = w[i][0] - w[i - 1][0], dz = w[i][1] - w[i - 1][1], l = Math.hypot(dx, dz) || 1; expect(rayWorld(w[i - 1][0], 0.6, w[i - 1][1], dx / l, 0, dz / l, l), `${x},${z} to ${gx},${gz}`).toBeCloseTo(l, 3); }
    }
  });
});
