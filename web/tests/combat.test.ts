import { describe, expect, it } from 'vitest';
import { cameraClear, cameraInside, combatBlend, fieldOfView, lockTarget, rig, spring } from '../src/story/sim/camera';
import { COMBO, COUNTER, DODGE_IFRAME, DODGE_TIME, HEAVY, magnet, maskMul, strikeDamage } from '../src/story/sim/combat';
import { CHAPTERS } from '../src/story/sim/chapters';
import { CITY } from '../src/story/sim/place';
import { approach, moveSpeed, turnToward, WALK } from '../src/story/sim/move';
import { World, still } from '../src/story/sim/world';

const invasion = CHAPTERS.find((c) => c.id === 'invasion')!;
const field = () => {
  const w = new World({ ...invasion, cast: [], beats: [{ type: 'hold', seconds: 999, task: '', from: [[0, 200]], crowd: 0 }] });
  w.arms = ['ada', 'rifle', 'assault']; w.move(0, 0, Math.PI); w.hero.weapon = 'ada';
  return w;
};
const step = (w: World, n: number, input: Partial<ReturnType<typeof still>> = {}) => {
  for (let k = 0; k < n; k++) w.step(1 / 60, { ...still(Math.PI), ...input, press: k === 0 ? (input.press ?? []) : [] });
};
const foeAt = (w: World, z = 1.5) => { const e = w.add('officer', 'officer', 0, z, 'none'); e.hp = e.max = 400; e.cool = 99; return e; };

describe('ada combo', () => {
  it('chains three distinct strikes when attack is buffered in the combo window', () => {
    const w = field(), foe = foeAt(w);
    const kinds = new Set<string>();
    w.step(1 / 60, { ...still(Math.PI), attack: true });
    expect(w.hero.act).toBe('swing'); expect(w.hero.strike).toBe('slash');
    kinds.add(w.hero.strike);
    for (let k = 0; k < 110; k++) { w.step(1 / 60, { ...still(Math.PI), attack: k < 70 }); if (w.hero.strike) kinds.add(w.hero.strike); }
    expect(kinds.has('slash')).toBe(true); expect(kinds.has('cross')).toBe(true); expect(kinds.has('cleave')).toBe(true);
    expect(400 - foe.hp).toBeGreaterThan(COMBO[0].dmg + COMBO[1].dmg);
  });

  it('keeps a late attack press in the buffer and starts the next swing', () => {
    const w = field(); foeAt(w);
    w.step(1 / 60, { ...still(Math.PI), attack: true });
    step(w, 18);
    expect(w.hero.act).toBe('swing');
    w.step(1 / 60, { ...still(Math.PI), attack: true });
    expect(w.buffer).toBeGreaterThan(0);
    step(w, 20, { attack: true });
    expect(w.hero.strike === 'cross' || w.combo === 1 || w.hero.act === 'swing').toBe(true);
  });

  it('lands a heavier finisher and a dedicated heavy with more stagger than the opener', () => {
    expect(COMBO[2].dmg).toBeGreaterThan(COMBO[0].dmg);
    expect(COMBO[2].stagger).toBeGreaterThan(COMBO[0].stagger);
    expect(HEAVY.dmg).toBeGreaterThan(COMBO[2].dmg);
    const w = field(), foe = foeAt(w);
    w.step(1 / 60, { ...still(Math.PI), press: ['heavy'] });
    expect(w.hero.strike).toBe('heavy');
    step(w, 28);
    expect(400 - foe.hp).toBe(HEAVY.dmg);
    expect(foe.act).toBe('hit');
  });

  it('soft-locks the nearest foe in front so a swing steps toward them', () => {
    const w = field(); const foe = foeAt(w, 2.4); foe.x = 0.4;
    const mark = magnet(w.hero, [foe], Math.PI);
    expect(mark?.id).toBe(foe.id);
    const z = w.hero.z;
    w.step(1 / 60, { ...still(Math.PI), attack: true });
    step(w, 4);
    expect(w.hero.z).toBeGreaterThan(z);
  });
});

describe('dodge and counter', () => {
  it('gives dodge invulnerability, then a counter-slash out of recovery', () => {
    const w = field(), foe = foeAt(w);
    w.step(1 / 60, { ...still(Math.PI), press: ['dodge'] });
    expect(w.dodge).toBeGreaterThan(DODGE_TIME - 0.02);
    w.damage(w.hero, 40); expect(w.hero.hp).toBe(100);
    step(w, Math.ceil(DODGE_IFRAME * 60) + 2);
    w.damage(w.hero, 12); expect(w.hero.hp).toBeLessThan(100);
    w.hero.hp = 100; w.hero.act = 'idle'; w.move(0, 0, Math.PI); foe.x = 0; foe.z = 1.5; foe.hp = 400;
    w.dodge = 0; w.recover = 0.16; w.counter = 0.28;
    w.step(1 / 60, { ...still(Math.PI), attack: true });
    expect(w.hero.strike).toBe('counter');
    step(w, 12);
    expect(400 - foe.hp).toBe(COUNTER.dmg);
  });

  it('lets dodge recovery cancel into a sprint', () => {
    const w = field();
    w.step(1 / 60, { ...still(Math.PI), press: ['dodge'], forward: 1 });
    step(w, 20, { forward: 1, sprint: true });
    expect(w.dodge).toBe(0);
    const z = w.hero.z;
    step(w, 12, { forward: 1, sprint: true });
    expect(Math.abs(w.hero.z - z)).toBeGreaterThan(0.6);
  });
});

describe('masks still multiply only the ada', () => {
  it('scales combo, heavy and counter with the mask, and leaves guns alone', () => {
    expect(maskMul('warrior')).toBeCloseTo(85 / 34);
    expect(strikeDamage(COMBO[0], 'none', 'ada')).toBe(34);
    expect(strikeDamage(COMBO[0], 'warrior', 'ada')).toBe(85);
    expect(strikeDamage(HEAVY, 'idia', 'ada')).toBeCloseTo(HEAVY.dmg * 85 / 34);
    expect(strikeDamage(COMBO[0], 'warrior', 'eben')).toBeCloseTo(42.5);
    const w = field(); w.gear.mask = 'warrior'; w.hero.weapon = 'assault';
    const foe = w.add('officer', 'officer', 0.55, -10, 'none'); foe.hp = foe.max = 400;
    w.step(1 / 60, { ...still(0), attack: true, aim: true });
    expect(400 - foe.hp).toBeLessThan(40);
    w.hero.weapon = 'ada'; w.hero.act = 'idle'; w.move(0, 0, Math.PI); foe.hp = 400; foe.x = 0; foe.z = 1.5;
    for (let k = 0; k < 30; k++) w.step(1 / 60, { ...still(Math.PI), attack: k === 0 });
    expect(400 - foe.hp).toBeGreaterThan(70);
  });
});

describe('movement and camera', () => {
  it('accelerates toward walk speed and blends facing instead of snapping', () => {
    expect(moveSpeed({ ghost: false, dodge: false, swing: false, aim: 0, sprint: false, tactical: false })).toBe(WALK);
    expect(approach(0, WALK, 1 / 60, 15)).toBeGreaterThan(0.4);
    expect(approach(0, WALK, 1 / 60, 15)).toBeLessThan(WALK);
    const yaw = turnToward(0, Math.PI / 2, 1 / 60, 12);
    expect(yaw).toBeGreaterThan(0); expect(yaw).toBeLessThan(Math.PI / 2);
    const w = field();
    step(w, 20, { forward: 1 });
    expect(Math.hypot(w.hero.vx, w.hero.vz)).toBeGreaterThan(2.4);
    expect(Math.hypot(w.hero.vx, w.hero.vz)).toBeLessThan(WALK + 0.3);
  });

  it('widens the lens on a sprint, pulls back in a scrap, and keeps the camera out of walls', () => {
    expect(fieldOfView({ aim: 0, sprint: 1, tactical: 0, combat: 0, calm: false })).toBeGreaterThan(fieldOfView({ aim: 0, sprint: 0, tactical: 0, combat: 0, calm: false }));
    expect(fieldOfView({ aim: 0, sprint: 1, tactical: 1, combat: 0, calm: true })).toBe(62);
    expect(combatBlend(6, true)).toBeGreaterThan(combatBlend(1, false));
    const open = rig(0, 20, 0, -0.08, 0, CITY);
    const fight = rig(0, 20, 0, -0.08, 0, CITY, { combat: 1 });
    expect(fight.back).toBeGreaterThan(open.back);
    expect(cameraClear(CITY, 0, 20, 40, 20)).toBeLessThan(1);
    const walled = rig(10, 37.2, 0, 0, 0, CITY);
    expect(walled.back).toBeLessThan(3.6);
    expect(walled.back).toBeGreaterThan(1.2);
    const tree = rig(-4.5, 58, 0, -0.08, 0, CITY);
    expect(Math.hypot(tree.x - -4.5, tree.z - 58)).toBeGreaterThan(1.35);
    expect(cameraInside(CITY, walled.x, walled.z, walled.y)).toBe(false);
    const house = rig(32.4, 13.8, Math.PI / 2, 0, 0, CITY);
    expect(cameraInside(CITY, house.x, house.z, house.y)).toBe(false);
    const pinned = rig(29, 15.8, 0, -0.08, 0, CITY);
    expect(pinned.back).toBeGreaterThan(1.3);
    expect(cameraInside(CITY, pinned.x, pinned.z, pinned.y)).toBe(false);
    expect(spring(0, 10, 1 / 60, 12)).toBeGreaterThan(0);
    const locked = lockTarget({ x: 0, z: 0 }, [{ id: 3, x: 0, z: 4, hp: 10 }, { id: 4, x: 8, z: 1, hp: 10 }], Math.PI, 0);
    expect(locked?.id).toBe(3);
  });
});
