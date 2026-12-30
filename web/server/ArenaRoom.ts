import { Room, ServerError, type Client } from '@colyseus/core';
import { EVERYONE, Match, seats, type MatchEvent, type Player } from '../src/game/sim/match';
import { MODE_IDS, PHASE, type ModeId } from '../src/game/sim/modes';
import { levelFor } from '../src/game/sim/progression';
import { TICK } from '../src/game/sim/player';
import { personal, roster, shared } from '../src/game/sim/snapshot';
import { readCode } from '../src/game/sim/code';
import { sanitizeLoadout } from '../src/game/sim/weapons';
import { identify, saveArenaRewards, saveResults, type Identity, type Reward } from './profiles';
import { type OnlineReward, arenaPayout, levelManillas, sumLines } from '../src/economy/earn';

const SNAPSHOT_EVERY = 3; // 60 Hz simulation, 20 Hz snapshots
const MAX_STRIKES = 200;

interface Seat { player: Player; who: Identity; strikes: number }

/** One authoritative match. Clients send commands; everything they see comes back in snapshots. */
export class ArenaRoom extends Room {
  maxClients = EVERYONE;
  patchRate = null;
  maxMessagesPerSecond = 150;
  private match!: Match;
  protected mode!: ModeId;
  /** Whether a finished match is written down and paid for. */
  protected get counts() { return true; }
  private seats = new Map<string, Seat>();
  private pending: MatchEvent[] = [];
  private clockDebt = 0;
  private restart = 0;
  private saved = false;

  onCreate(options: { mode?: unknown }) {
    this.mode = MODE_IDS.includes(options?.mode as ModeId) ? (options.mode as ModeId) : 'tdm';
    this.maxClients = seats(this.mode);
    this.match = new Match(this.mode, Date.now() % 1e9);
    this.match.fillBots();

    this.onMessage('c', (client: Client, batch: unknown) => {
      const seat = this.seats.get(client.sessionId);
      if (!seat) return;
      const list = Array.isArray(batch) ? batch.slice(0, 12) : [];
      let bad = Array.isArray(batch) && batch.length <= 12 ? 0 : 1;
      for (const c of list) if (!this.match.pushCmd(seat.player, c)) bad++;
      // Duplicates after a lag spike are normal, so only sustained garbage gets a client removed.
      seat.strikes = Math.max(0, seat.strikes + (bad || -0.5));
      if (seat.strikes > MAX_STRIKES) client.leave(4001, 'Invalid input');
    });
    this.onMessage('loadout', (client: Client, raw: unknown) => {
      const seat = this.seats.get(client.sessionId);
      if (seat) seat.player.nextLoadout = sanitizeLoadout(raw, levelFor(seat.who.xp + seat.player.xp));
    });
    // Measured here because, with patches off, Colyseus also ticks room.clock on its own and its delta is ~1 ms.
    let last = performance.now();
    this.setTimestep(() => { const now = performance.now(); this.tick(now - last); last = now; }, 1000 * TICK);
  }

  async onAuth(_client: Client, options: { token?: unknown; name?: unknown; code?: unknown }): Promise<Identity> { return identify(options?.token, options?.name); }

  onJoin(client: Client, options: { loadout?: unknown }, who: Identity) {
    const player = this.match.join(who.name, sanitizeLoadout(options?.loadout, levelFor(who.xp)));
    this.seats.set(client.sessionId, { player, who, strikes: 0 });
    this.match.fillBots();
    client.send('welcome', { id: player.id, mode: this.mode, xp: who.xp, tick: this.match.tickNo });
  }

  onLeave(client: Client) {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    this.seats.delete(client.sessionId);
    this.match.leave(seat.player.id);
    this.match.fillBots();
  }

  private tick(dt: number) {
    this.clockDebt = Math.min(this.clockDebt + dt / 1000, TICK * 6);
    while (this.clockDebt >= TICK) {
      this.clockDebt -= TICK;
      this.match.step();
      if (this.match.events.length) { this.pending.push(...this.match.events); this.match.events = []; }
      if (this.match.tickNo % SNAPSHOT_EVERY === 0) this.sendSnapshots();
    }
    if (this.match.phase === PHASE.over) {
      if (!this.saved) { this.saved = true; if (this.counts) void this.save(); }
      if ((this.restart += dt) > 15_000) this.newMatch();
    }
  }

  private sendSnapshots() {
    const base = shared(this.match, this.pending);
    const table = this.match.tickNo % 30 === 0 || this.pending.some((e) => e.e === 'kill' || e.e === 'phase') ? roster(this.match) : undefined;
    this.pending = [];
    for (const c of this.clients) {
      const seat = this.seats.get(c.sessionId);
      if (seat) c.send('s', { ...base, me: personal(this.match, seat.player), roster: table });
    }
  }

  private async save() {
    const { winner } = this.match;
    const seated = [...this.seats.values()].filter((s) => s.who.userId);
    const rows = seated.map(({ who, player: p }) => ({
      user_id: who.userId!, mode: this.mode, won: p.team === winner, kills: p.kills, deaths: p.deaths, assists: p.assists, headshots: p.headshots, score: p.score, xp: p.xp,
    }));
    const run = (p: Player) => ({ kills: p.kills, won: p.team === winner, score: p.score, seconds: this.match.tickNo * TICK, silent: p.silent });
    const due = [...this.seats.entries()].map(([id, { who, player }]) => ({ id, userId: who.userId, run: run(player), manillas: levelManillas(who.xp, who.xp + player.xp) }));
    for (const s of this.seats.values()) s.who.xp += s.player.xp;
    let paid: Reward[] = [];
    try { await saveResults(rows); } catch (e) { console.error('Could not save match results:', e); }
    try { paid = await saveArenaRewards(due.filter((d) => d.userId).map((d) => ({ user_id: d.userId!, cowries: sumLines(arenaPayout(d.run)).cowries, manillas: d.manillas }))); } catch (e) { console.error('Could not save rewards:', e); }
    for (const d of due) {
      const got = paid.find((r) => r.user_id === d.userId), message: OnlineReward = { run: d.run, paid: got ? { cowries: got.cowries, manillas: got.manillas } : null };
      this.clients.find((c) => c.sessionId === d.id)?.send('reward', message);
    }
  }

  private newMatch() {
    const seats = [...this.seats.entries()];
    this.match = new Match(this.mode, Date.now() % 1e9);
    this.pending = []; this.restart = 0; this.saved = false;
    for (const [id, s] of seats) {
      const player = this.match.join(s.who.name, s.player.nextLoadout);
      this.seats.set(id, { ...s, player });
      this.clients.find((c) => c.sessionId === id)?.send('welcome', { id: player.id, mode: this.mode, xp: s.who.xp, tick: 0 });
    }
    this.match.fillBots();
  }
}

/**
 * A match among friends, found only by its code. It is a kind of room of its own, because the matchmaker reads a missing
 * code as "any room" and would otherwise send strangers in.
 */
export class FriendsRoom extends ArenaRoom {
  private code = '';
  onCreate(options: { mode?: unknown; code?: unknown }) { this.code = readCode(options?.code); if (!this.code) throw new ServerError(4400, 'A match among friends needs a code'); super.onCreate(options); }
  async onAuth(client: Client, options: { token?: unknown; name?: unknown; code?: unknown }) { if (readCode(options?.code) !== this.code) throw new ServerError(4403, 'Wrong code'); return super.onAuth(client, options); }
  /** Everyone against everyone does not count here: friends could take turns to fall and be paid for it. */
  protected get counts() { return this.mode !== 'ffa'; }
}
