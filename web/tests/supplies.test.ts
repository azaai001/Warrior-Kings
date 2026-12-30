import { describe, expect, it } from 'vitest';
import { groundAt, resolve } from '../src/game/sim/collision';
import { Match, type MatchEvent, type Player } from '../src/game/sim/match';
import { FULL_HP, PHASE } from '../src/game/sim/modes';
import { findPath } from '../src/game/sim/nav';
import { ARMOUR, SUPPLIES, SUPPLY } from '../src/game/sim/supplies';
import { stats } from '../src/game/sim/weapons';

const arms = SUPPLIES.findIndex((s) => s.kind === 'arms'), armour = SUPPLIES.findIndex((s) => s.kind === 'armour');
function yard() {
  const m = new Match('tdm', 5), a = m.join('A'), b = m.join('B', undefined, false, 1), heard: MatchEvent[] = []; m.phase = PHASE.live; m.timer = 400;
  const stand = (p: Player, i: number, off = 1) => { Object.assign(p.body, { x: SUPPLIES[i].x + SUPPLIES[i].face * off, y: 0, z: SUPPLIES[i].z, vx: 0, vz: 0 }); p.shield = 0; };
  const go = (n: number) => { for (let i = 0; i < n; i++) { m.step(); heard.push(...m.events); m.events = []; } };
  stand(a, arms, 6); stand(b, arms, 9); return { m, a, b, heard, stand, go, takes: () => heard.filter((e) => e.e === 'take') };
}
describe('crates', () => {
  it('stand clear of everything, solid, with room to walk up from any spawn', () => {
    for (const s of SUPPLIES) {
      const p = { x: s.x + s.face, y: 0, z: s.z }; resolve(p, 0.42); expect(p).toEqual({ x: s.x + s.face, y: 0, z: s.z }); expect(groundAt(s.x, s.z, 2, 0.3)).toBe(SUPPLY.high);
      for (const [x, z] of [[0, 20.5], [0, -12.4]]) { const end = findPath(x, z, s.x + s.face, s.z).at(-1)!; expect(Math.hypot(end[0] - s.x, end[1] - s.z)).toBeLessThan(SUPPLY.reach - 0.7); }
    }
  });
  it('fill the pouches of whoever needs it, once, and are full again later', () => {
    const { m, a, b, stand, go, takes } = yard(), full = stats(a.loadout.primary).reserve; stand(a, arms); go(5); expect(takes()).toHaveLength(0); // nothing missing, so nothing taken
    a.body.reserve[0] = 3; a.body.bombs = 0; go(1); expect(a.body.reserve[0]).toBe(full); expect(a.body.bombs).toBe(2); expect(takes()).toMatchObject([{ id: a.id, kind: 'arms' }]);
    stand(a, arms, 6); stand(b, arms); b.body.bombs = 0; go(SUPPLY.wait.arms * 60 - 30); expect(b.body.bombs).toBe(0); go(60); expect(b.body.bombs).toBe(2); expect(m.waits[armour]).toBe(0);
  });
  it('armour takes its share of a blow to the body until it is worn out, and none of one to the head', () => {
    const { m, a, b, stand, go, heard } = yard(); stand(b, armour); go(1); expect(b.armour).toBe(ARMOUR.full); m.hurt(a, b, 50, 'repeater', false); expect(b.hp).toBeCloseTo(FULL_HP - 20); expect(b.armour).toBeCloseTo(45);
    m.hurt(a, b, 50, 'repeater', true); expect(b.hp).toBeCloseTo(FULL_HP - 70); expect(b.armour).toBeCloseTo(45); m.hurt(a, b, 100, 'musket', false); expect(b.armour).toBe(0); expect(b.hp).toBeCloseTo(FULL_HP - 125); go(1);
    expect(heard.filter((e) => e.e === 'hit').map((e) => e.plate)).toEqual([true, false, true]); m.spawn(b); expect(b.armour).toBe(0);
  });
  it('of armour are left alone by bots until they are badly hurt', () => {
    const m = new Match('tdm', 5); m.join('A'); m.fillBots(); m.phase = PHASE.live; const bot = m.players.find((p) => p.bot)!, person = m.players.find((p) => !p.bot)!;
    expect(m.wants(person, 'armour')).toBe(true); expect(m.wants(bot, 'armour')).toBe(false); bot.hp = FULL_HP * 0.3; expect(m.wants(bot, 'armour')).toBe(true); bot.armour = 10; expect(m.wants(bot, 'armour')).toBe(false);
  });
  it('are found by soldiers as well', () => { const m = new Match('tdm', 11); m.join('A'); m.fillBots(); const got = new Set<string>(); for (let i = 0; i < 60 * 240; i++) { m.step(); for (const e of m.events) if (e.e === 'take') got.add(e.kind); m.events = []; } expect(got.has('armour')).toBe(true); });
});
