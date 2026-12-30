import type { Room } from '@colyseus/sdk';
import { Match, type MatchEvent } from '../sim/match';
import { PHASE, type ModeId } from '../sim/modes';
import { TICK, copyBody, newBody, stepMove, stepWeapon, type Body, type Cmd, type Fire } from '../sim/player';
import { personal, roster, shared, type PublicPlayer, type RosterRow, type Snapshot } from '../sim/snapshot';
import type { Loadout } from '../sim/weapons';
import type { Input } from './input';
import type { OnlineReward } from '../../economy/earn';

/** What the renderer needs, whether the match runs in this tab or on a server. */
export interface Session {
  readonly mode: ModeId;
  readonly online: boolean;
  me: number;
  snap: Snapshot | null;
  /** Locally simulated body at this frame, already smoothed. */
  view: Body;
  /** Everyone else, interpolated to this frame. */
  others: PublicPlayer[];
  roster: RosterRow[];
  ping: number;
  onFire: (f: Fire) => void;
  onEvent: (e: MatchEvent) => void;
  onClose: (reason: string) => void;
  /** The match server settled the last match. Never called offline. */
  onReward: (r: OnlineReward) => void;
  frame(dt: number, input: Input): void;
  setLoadout(l: Loadout): void;
  leave(): void;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpAngle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function blend(a: PublicPlayer | undefined, b: PublicPlayer, k: number): PublicPlayer {
  // Snap rather than slide across the map on a respawn.
  if (!a || a.alive !== b.alive || Math.hypot(a.x - b.x, a.z - b.z) > 3) return b;
  return { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), eye: lerp(a.eye, b.eye, k), yaw: lerpAngle(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), charge: lerp(a.charge, b.charge, k), swing: b.swing >= 0 && a.swing >= 0 && b.swing > a.swing ? lerp(a.swing, b.swing, k) : b.swing };
}
function smoothBody(out: Body, a: Body, b: Body, k: number) {
  Object.assign(out, b);
  if (Math.hypot(a.x - b.x, a.z - b.z) < 2) { out.x = lerp(a.x, b.x, k); out.y = lerp(a.y, b.y, k); out.z = lerp(a.z, b.z, k); out.eye = lerp(a.eye, b.eye, k); out.ads = lerp(a.ads, b.ads, k); }
}

/** Offline: the same authoritative Match, run in the browser against bots. */
export class LocalSession implements Session {
  readonly online = false;
  me: number; snap: Snapshot | null = null; view: Body = newBody(); others: PublicPlayer[] = []; roster: RosterRow[] = []; ping = 0;
  onFire: Session['onFire'] = () => {}; onEvent: Session['onEvent'] = () => {}; onClose: Session['onClose'] = () => {}; onReward: Session['onReward'] = () => {};
  readonly match: Match;
  private debt = 0;
  private prev = new Map<number, PublicPlayer>();
  private last: Body = newBody();
  private seq = 0;
  private faced = false;

  constructor(readonly mode: ModeId, name: string, private loadout: Loadout) {
    this.match = new Match(mode, Date.now() % 1e9);
    const p = this.match.join(name || 'You', loadout);
    this.me = p.id;
    this.match.fillBots();
    this.match.onFire = (who, f) => { if (who.id === this.me) this.onFire(f); };
  }

  frame(dt: number, input: Input) {
    this.debt = Math.min(this.debt + dt, TICK * 8);
    const m = this.match, p = m.byId(this.me)!;
    if (!this.faced) { this.faced = true; input.yaw = p.body.yaw; input.pitch = 0; }
    while (this.debt >= TICK) {
      this.debt -= TICK;
      this.last = copyBody(p.body);
      this.prev = new Map(this.snap?.players.map((q) => [q.id, q]));
      m.pushCmd(p, { ...input.sample(), seq: ++this.seq, vt: m.tickNo });
      m.step();
      const events = m.events;
      m.events = [];
      this.snap = { ...shared(m, events), me: personal(m, p) };
      if (events.some((e) => e.e === 'kill' || e.e === 'phase') || m.tickNo % 30 === 1) this.roster = roster(m);
      for (const e of events) { if (e.e === 'spawn' && e.id === this.me) input.yaw = p.body.yaw; this.onEvent(e); }
    }
    const k = this.debt / TICK;
    smoothBody(this.view, this.last, p.body, k);
    this.others = this.snap?.players.filter((q) => q.id !== this.me).map((q) => blend(this.prev.get(q.id), q, k)) ?? [];
  }
  setLoadout(l: Loadout) { const p = this.match.byId(this.me)!; p.nextLoadout = this.loadout = l; }
  leave() {}
}

const INTERP = 6;   // ticks (100 ms) that other players are drawn in the past
const SEND_EVERY = 2;

/** Online: predict our own body, reconcile with the server, and draw everyone else slightly in the past. */
export class NetSession implements Session {
  readonly online = true;
  me = 0; snap: Snapshot | null = null; view: Body = newBody(); others: PublicPlayer[] = []; roster: RosterRow[] = []; ping = 0;
  onFire: Session['onFire'] = () => {}; onEvent: Session['onEvent'] = () => {}; onClose: Session['onClose'] = () => {}; onReward: Session['onReward'] = () => {};
  /** Kept for tests and the debug overlay: size of the last correction in metres. */
  correction = 0;
  private body: Body = newBody(); private last: Body = newBody();
  private pending: Cmd[] = []; private outbox: Cmd[] = [];
  private buffer: Snapshot[] = [];
  private debt = 0; private seq = 0; private clock = 0; private turnTo: number | null = null;
  private err = { x: 0, y: 0, z: 0 };
  private wasAlive = false; private left = false;
  private pinger: ReturnType<typeof setInterval>;

  private constructor(readonly mode: ModeId, private room: Room) {
    room.onMessage('welcome', (w: { id: number }) => { this.me = w.id; this.buffer = []; this.clock = 0; this.snap = null; });
    room.onMessage('s', (s: Snapshot) => this.receive(s));
    room.onMessage('reward', (r: OnlineReward) => this.onReward(r));
    room.onLeave(() => { if (!this.left) this.onClose('Connection to the match server was lost.'); });
    this.pinger = setInterval(() => room.ping((ms) => { this.ping = Math.round(ms); }), 2000);
  }

  static async connect(url: string, mode: ModeId, options: { name: string; loadout: Loadout; token?: string }) {
    const { Client } = await import('@colyseus/sdk');
    return new NetSession(mode, await new Client(url).joinOrCreate('arena', { mode, ...options }));
  }

  /** A match among friends. Whoever makes it picks the mode; whoever joins finds out here. */
  static async meet(url: string, code: string, make: ModeId | null, options: { name: string; loadout: Loadout; token?: string }) {
    const { Client } = await import('@colyseus/sdk'), c = new Client(url), room = make ? await c.create('friends', { mode: make, code, ...options }) : await c.join('friends', { code, ...options });
    const w = await new Promise<{ id: number; mode: ModeId }>((ok, no) => { room.onMessage('welcome', ok); room.onLeave(() => no(new Error('The match closed'))); });
    const s = new NetSession(w.mode, room); s.me = w.id; return s;
  }

  private receive(s: Snapshot) {
    this.snap = s;
    if (s.roster) this.roster = s.roster;
    this.buffer.push(s);
    if (this.buffer.length > 20) this.buffer.shift();
    if (!this.clock || Math.abs(s.t - this.clock) > 30) this.clock = s.t; else this.clock += (s.t - this.clock) * 0.1;

    const me = s.me;
    if (me) {
      if (me.body.ack > this.seq) this.seq = me.body.ack;
      this.pending = this.pending.filter((c) => c.seq > me.body.ack);
      const next = copyBody(me.body), live = s.players.find((p) => p.id === this.me)?.alive ?? false;
      const frozen = s.phase === PHASE.countdown || s.phase === PHASE.over;
      if (live) for (const c of this.pending) { stepMove(next, c, me.loadout, frozen); stepWeapon(next, c, me.loadout, () => {}, frozen); }
      const dx = this.body.x - next.x, dy = this.body.y - next.y, dz = this.body.z - next.z, off = Math.hypot(dx, dy, dz);
      this.correction = off;
      if (live && !this.wasAlive) this.turnTo = me.body.yaw;
      // Hide small corrections by bleeding them off over a few frames; big ones are teleports.
      if (off < 2 && this.wasAlive) { this.err.x += dx; this.err.y += dy; this.err.z += dz; this.last.x -= dx; this.last.y -= dy; this.last.z -= dz; } else { this.err = { x: 0, y: 0, z: 0 }; this.last = copyBody(next); }
      this.body = next;
      this.wasAlive = live;
    }
    for (const e of s.events) this.onEvent(e);
  }

  frame(dt: number, input: Input) {
    if (this.turnTo !== null) { input.yaw = this.turnTo; input.pitch = 0; this.turnTo = null; }
    this.debt = Math.min(this.debt + dt, TICK * 8);
    this.clock += dt / TICK;
    const at = this.clock - INTERP, s = this.snap, me = s?.me;
    while (this.debt >= TICK) {
      this.debt -= TICK;
      const c: Cmd = { ...input.sample(), seq: ++this.seq, vt: Math.round(at * 100) / 100 };
      this.outbox.push(c);
      if (me && this.wasAlive) {
        const frozen = s!.phase === PHASE.countdown || s!.phase === PHASE.over;
        this.last = copyBody(this.body);
        stepMove(this.body, c, me.loadout, frozen);
        stepWeapon(this.body, c, me.loadout, this.onFire, frozen);
        this.pending.push(c);
        if (this.pending.length > 120) this.pending.shift();
      }
      if (this.outbox.length >= SEND_EVERY) { this.room.send('c', this.outbox); this.outbox = []; }
    }
    const fade = Math.exp(-14 * dt);
    this.err.x *= fade; this.err.y *= fade; this.err.z *= fade;
    smoothBody(this.view, this.last, this.body, this.debt / TICK);
    this.view.x += this.err.x; this.view.y += this.err.y; this.view.z += this.err.z;

    let a = this.buffer[0], b = this.buffer[this.buffer.length - 1];
    for (let i = 0; i < this.buffer.length - 1; i++) if (this.buffer[i].t <= at && this.buffer[i + 1].t >= at) { a = this.buffer[i]; b = this.buffer[i + 1]; break; }
    if (b) {
      const k = b.t > a.t ? Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t))) : 1, from = new Map(a.players.map((p) => [p.id, p]));
      this.others = b.players.filter((p) => p.id !== this.me).map((p) => blend(from.get(p.id), p, k));
    }
  }
  setLoadout(l: Loadout) { this.room.send('loadout', l); }
  leave() { this.left = true; clearInterval(this.pinger); void this.room.leave(); }
}
