import { FULL_HP, PHASE } from '../src/game/sim/modes';
import { Server, matchMaker } from '@colyseus/core';
import { Client } from '@colyseus/sdk';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ArenaRoom, FriendsRoom } from '../server/ArenaRoom';
import { makeCode, readCode } from '../src/game/sim/code';
import type { Input } from '../src/game/client/input';
import { NetSession } from '../src/game/client/session';
import type { OnlineReward } from '../src/economy/earn';
import type { Match } from '../src/game/sim/match';
import { Btn } from '../src/game/sim/player';
import type { Snapshot } from '../src/game/sim/snapshot';
import { defaultLoadout, gun } from '../src/game/sim/weapons';

const PORT = 25671, URL = `ws://localhost:${PORT}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let server: Server;
beforeAll(async () => { server = new Server({ transport: new WebSocketTransport(), greet: false, gracefullyShutdown: false }); server.define('arena', ArenaRoom).filterBy(['mode', 'code']).sortBy({ clients: -1 }); server.define('friends', FriendsRoom).filterBy(['code']); await server.listen(PORT); server.simulateLatency(60); });
afterAll(async () => { await server.gracefullyShutdown(false); });

const fakeInput = () => { const i = { yaw: 0, pitch: 0, mx: 0, mz: 0, b: 0, sample: () => ({ mx: i.mx, mz: i.mz, yaw: i.yaw, pitch: i.pitch, b: i.b }) }; return i; };
/** Drive a session like the render loop would. */
async function drive(s: NetSession, i: ReturnType<typeof fakeInput>, ms: number, each?: () => void) {
  let last = performance.now(); const end = last + ms;
  while (last < end) { await wait(12); const now = performance.now(); s.frame((now - last) / 1000, i as unknown as Input); each?.(); last = now; }
}

describe('match server', () => {
  it('matches two people into one room by mode, and separates modes', async () => {
    const o = { name: 'A', loadout: defaultLoadout() };
    const a = await new Client(URL).joinOrCreate('arena', { mode: 'ffa', ...o }), b = await new Client(URL).joinOrCreate('arena', { mode: 'ffa', ...o }), c = await new Client(URL).joinOrCreate('arena', { mode: 'dom', ...o });
    for (const r of [a, b, c]) r.onMessage('*', () => {});
    expect(a.roomId).toBe(b.roomId); expect(c.roomId).not.toBe(a.roomId);
    await Promise.all([a.leave(), b.leave(), c.leave()]);
  });

  it('brings friends together by a code, on one side, and keeps everyone else out', async () => {
    const o = { name: 'Friend', loadout: defaultLoadout() }, code = makeCode(); expect(readCode(` ${code.toLowerCase()} `)).toBe(code); for (const bad of ['', 'abc', 'ABCDEF', 'AB0DE', 7, null, { a: 1 }]) expect(readCode(bad)).toBe('');
    const a = await NetSession.meet(URL, code, 'dom', o), b = await NetSession.meet(URL, code, null, { ...o, name: 'Other' }); await wait(400);
    expect(b.mode).toBe('dom'); expect(a.me).not.toBe(b.me); const team = (s: NetSession, id: number) => s.snap!.players.find((p) => p.id === id)!.team; expect(team(a, b.me)).toBe(team(a, a.me)); expect(team(b, a.me)).toBe(team(b, b.me));
    // Strangers looking for a match never land here, with or without a trick, and a wrong code finds nothing.
    const s = await new Client(URL).joinOrCreate('arena', { mode: 'dom', ...o }); s.onMessage('*', () => {}); const rooms = await matchMaker.query({ name: 'friends' }); expect(rooms).toHaveLength(1); expect(s.roomId).not.toBe(rooms[0].roomId);
    await expect(new Client(URL).join('friends', o)).rejects.toThrow(); await expect(new Client(URL).joinById(rooms[0].roomId, o)).rejects.toThrow(); await expect(new Client(URL).create('friends', { mode: 'dom', ...o })).rejects.toThrow();
    const wrong = await NetSession.meet(URL, makeCode(), null, o).catch((e: Error) => e.name); expect(wrong).toBe('MatchMakeError');
    a.leave(); b.leave(); await s.leave();
  }, 10_000);

  it('prediction agrees with the server while moving under latency', async () => {
    const s = await NetSession.connect(URL, 'tdm', { name: 'Runner', loadout: defaultLoadout() }), i = fakeInput();
    await drive(s, i, 5200); // sit out the countdown
    const x0 = s.view.x, z0 = s.view.z, off: number[] = [];
    i.mz = 1; i.b = Btn.sprint;
    await drive(s, i, 1500, () => off.push(s.correction));
    expect(Math.hypot(s.view.x - x0, s.view.z - z0)).toBeGreaterThan(3);
    off.sort((p, q) => p - q);
    expect(off[Math.floor(off.length * 0.9)]).toBeLessThan(0.05);
    expect(s.others).toHaveLength(7);
    s.leave();
  }, 15_000);

  it('tells a guest what a finished match earned, without saying it was saved', async () => {
    const r = await new Client(URL).joinOrCreate('arena', { mode: 'tdm', code: 'pay', name: 'Guest', loadout: defaultLoadout() }), got = new Promise<OnlineReward>((ok) => r.onMessage('reward', ok)); r.onMessage('*', () => {});
    const m = (matchMaker.getLocalRoomById(r.roomId) as unknown as { match: Match }).match, p = m.players.find((q) => !q.bot)!;
    Object.assign(p, { kills: 4, score: 400 }); m.tickNo = 60 * 90; m.winner = p.team; m.phase = PHASE.over;
    const { run, paid } = await got; expect(paid).toBeNull(); expect(run).toMatchObject({ kills: 4, won: true, score: 400 }); expect(Math.round(run.seconds)).toBe(90);
    await r.leave();
  });

  it('ignores forged state, refuses locked kit, and does not leak private data', async () => {
    const r = await new Client(URL).joinOrCreate('arena', { mode: 'snd', name: '<b>Cheat</b>', loadout: { primary: gun('musket'), secondary: gun('bow') } });
    let snap: Snapshot | null = null, row: Snapshot['roster'];
    r.onMessage('*', () => {}); r.onMessage('s', (s: Snapshot) => { snap = s; row = s.roster ?? row; });
    await wait(900);
    const before = { ...snap!.me!.body };
    r.send('c', [{ seq: 1, mx: 0, mz: 0, yaw: 0, pitch: 0, b: 0, vt: 0, x: 0, hp: 999, damage: 999 }]);
    r.send('loadout', { primary: gun('musket'), secondary: gun('musket') });
    await wait(400);
    const me = snap!.me!;
    expect(me.loadout.primary.id).toBe('repeater'); expect(me.loadout.secondary.id).toBe('ada');
    expect(me.body.x).toBeCloseTo(before.x, 1); expect(me.hp).toBe(FULL_HP);
    expect(Object.keys(snap!.players[0])).not.toEqual(expect.arrayContaining(['hp'])); expect(snap!.players[0]).not.toHaveProperty('body');
    expect(row!.find((q) => q.id === me.id)!.name).toBe('bCheatb');
    await r.leave();
  }, 10_000);

  it('removes a client that floods garbage', async () => {
    const r = await new Client(URL).joinOrCreate('arena', { mode: 'dom', name: 'Spam' });
    r.onMessage('*', () => {}); r.reconnection.enabled = false;
    const gone = new Promise<number>((ok) => r.onLeave((code) => ok(code)));
    const t = setInterval(() => { try { r.send('c', Array(12).fill({ seq: 'x' })); } catch { clearInterval(t); } }, 15);
    const code = await Promise.race([gone, wait(6000).then(() => -1)]);
    clearInterval(t);
    expect(code).toBeGreaterThan(1000);
  }, 10_000);
});
