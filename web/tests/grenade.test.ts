import { describe, expect, it } from 'vitest';
import { GRENADE, blastAt, roll, toss } from '../src/game/sim/grenade';
import { Match, type MatchEvent, type Player } from '../src/game/sim/match';
import { FULL_HP, PHASE } from '../src/game/sim/modes';
import { Btn, EYE } from '../src/game/sim/player';
import { LEGS, WEAPONS } from '../src/game/sim/weapons';

/** One warrior and one soldier who does nothing, in the open yard. */
function duel() {
  const m = new Match('tdm', 5), a = m.join('A'), b = m.join('B', undefined, false, 1); m.phase = PHASE.live; m.timer = 400; const heard: MatchEvent[] = [];
  const stand = (p: Player, x: number, z: number, yaw = 0) => { Object.assign(p.body, { x, y: 0, z, vx: 0, vz: 0, yaw }); p.shield = 0; p.hp = FULL_HP; };
  const go = (ticks: number, hold: (i: number) => { b?: number; yaw?: number; pitch?: number } = () => ({})) => { for (let i = 0; i < ticks; i++) { const c = { b: 0, yaw: a.body.yaw, pitch: 0, ...hold(i) }; m.pushCmd(a, { seq: a.lastSeq + 1, mx: 0, mz: 0, vt: m.tickNo, ...c }); m.pushCmd(b, { seq: b.lastSeq + 1, mx: 0, mz: 0, yaw: b.body.yaw, pitch: 0, b: 0, vt: m.tickNo }); m.step(); heard.push(...m.events); m.events = []; } };
  return { m, a, b, go, stand, heard, hits: () => heard.filter((e) => e.e === 'hit') };
}
describe('grenades', () => {
  it('bounces, comes to rest and never goes through a wall or the ground', () => {
    for (let yaw = 0; yaw < 6.28; yaw += 0.3) for (const pitch of [-1.2, 0, 0.6]) { const b = toss(1, 1, [0, 1.66, 4], yaw, pitch); for (let i = 0; i < 400; i++) { roll(b, 1 / 60); expect(b.y).toBeGreaterThan(0); expect(Math.max(Math.abs(b.x), Math.abs(b.z))).toBeLessThan(23); } expect(Math.hypot(b.vx, b.vy, b.vz)).toBeLessThan(0.5); }
  });
  it('is carried two at a time, one throw for each press', () => {
    const { a, go, heard, stand } = duel(); stand(a, 0, 18); expect(a.body.bombs).toBe(GRENADE.carried);
    go(70, () => ({ b: Btn.bomb })); expect(a.body.bombs).toBe(1); go(2); go(70, () => ({ b: Btn.bomb })); go(2); go(70, () => ({ b: Btn.bomb })); expect(a.body.bombs).toBe(0); expect(heard.filter((e) => e.e === 'toss')).toHaveLength(2); go(200); expect(heard.filter((e) => e.e === 'blast')).toHaveLength(2);
  });
  it('kills up close, hurts less further out, spares comrades and pays nobody for their own fall', () => {
    const at = { x: 0, y: 0.06, z: 18 }; expect(blastAt(at, 0.5, 0, 18, EYE.stand)).toBeGreaterThan(FULL_HP); const mid = blastAt(at, 4, 0, 18, EYE.stand); expect(mid).toBeGreaterThan(40); expect(mid).toBeLessThan(150); expect(blastAt(at, 7, 0, 18, EYE.stand)).toBe(0);
    const { m, a, b, go, stand, heard, hits } = duel(), mate = m.join('C'); stand(a, -8, 19); stand(b, 0.4, 19); stand(mate, -0.6, 19);
    m.bombs.push({ id: 99, owner: a.id, x: 0, y: 0.06, z: 19, vx: 0, vy: 0, vz: 0, fuse: 0.05 }); go(6);
    expect(b.alive).toBe(false); expect(a.kills).toBe(1); expect(mate.hp).toBe(FULL_HP); expect(hits()).toMatchObject([{ w: 'grenade', to: b.id, from: [0, 19] }]);
    m.bombs.push({ id: 100, owner: a.id, x: a.body.x, y: 0.06, z: a.body.z, vx: 0, vy: 0, vz: 0, fuse: 0.05 }); a.hp = 50; go(6); expect(a.alive).toBe(false); expect(a.kills).toBe(1); expect(heard.filter((e) => e.e === 'kill').at(-1)).toMatchObject({ by: 0, w: 'grenade' });
  });
  it('is stopped by a wall', () => { // the sandbags at x -9..-5, z 3.6..4.4 are 1.2 m high
    expect(blastAt({ x: -7, y: 0.06, z: 5 }, -7, 0, 2.8, EYE.crouch)).toBe(0); expect(blastAt({ x: -7, y: 0.06, z: 5 }, -7, 0, 7.2, EYE.crouch)).toBeGreaterThan(60);
  });
});
it('does less to the legs than to the body, and most to the head', () => {
  const dealt = (up: number) => { const { a, b, go, stand, hits } = duel(); stand(a, 0, 20); stand(b, 0, 14); a.body.ads = 1; const pitch = Math.atan2(up - EYE.stand, 6); go(16, (i) => ({ b: Btn.aim | (i === 15 ? Btn.fire : 0), pitch })); const h = hits()[0] as { dmg: number }; return h?.dmg; };
  expect(dealt(1.2)).toBe(WEAPONS.repeater.damage); expect(dealt(0.4)).toBe(Math.round(WEAPONS.repeater.damage * LEGS)); expect(dealt(EYE.stand)).toBeGreaterThan(WEAPONS.repeater.damage);
});
it('soldiers throw grenades too, but not all the time', () => {
  const m = new Match('tdm', 11); m.join('A'); m.fillBots(); let thrown = 0; for (let i = 0; i < 60 * 100; i++) { m.step(); thrown += m.events.filter((e) => e.e === 'toss').length; m.events = []; } expect(thrown).toBeGreaterThan(1); expect(thrown).toBeLessThan(60);
});
