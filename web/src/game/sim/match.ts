import { GRENADE, blastAt, roll, toss, type Bomb } from './grenade';
import { ARMOUR, SUPPLIES, SUPPLY, type SupplyKind } from './supplies';
import level from '../world/level.json';
import { raySphere, rayCylinder, rayWorld } from './collision';
import { FULL_HP, MODES, PHASE, REGEN, type ModeId, type Phase, type Team } from './modes';
import { botThink, newBrain, type Brain } from './bots';
import { TICK, bodyHeight, direction, held, newBody, stepMove, stepWeapon, type Body, type Cmd, type Fire } from './player';
import { XP } from './progression';
import { BOW, CLEAVE, MELEE_ARC, WEAPONS, damageAt, defaultLoadout, gun, stats, type Loadout, type WeaponId, LEGS, type Cause } from './weapons';

export interface Player {
  id: number;
  name: string;
  bot: boolean;
  team: Team;
  /** Who they fight for: 0 Benin, 1 the British. The same as the team where there are teams. */
  side: 0 | 1;
  body: Body;
  loadout: Loadout;
  /** Applied on the next spawn, so a class change mid-life is not a free refill. */
  nextLoadout: Loadout;
  hp: number;
  /** What is left of the armour picked up this life. */
  armour: number;
  alive: boolean;
  respawn: number;
  shield: number;
  regenWait: number;
  kills: number; deaths: number; assists: number; headshots: number; score: number; xp: number;
  /** damage taken this life, by attacker id */
  hurtBy: Map<number, number>;
  /** 0..1 progress of a plant or defuse */
  use: number;
  queue: Cmd[];
  budget: number;
  silent: number;
  lastSeq: number;
  history: Float32Array;
  brain: Brain | null;
}

export interface Arrow { id: number; owner: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; power: number; life: number }
export interface Point { id: string; x: number; z: number; owner: Team; progress: number; by: Team }
export interface Keg { site: 'A' | 'B' | null; x: number; z: number; fuse: number }

export type MatchEvent =
  | { e: 'shot'; id: number; w: WeaponId; o: [number, number, number]; h: [number, number, number]; flesh: boolean; quiet: boolean; /** Where the other pellets of a load of shot landed. */ more?: { h: [number, number, number]; flesh: boolean }[] }
  | { e: 'swing'; id: number; cleave: boolean }
  | { e: 'loose'; id: number; o: [number, number, number] }
  | { e: 'stick'; h: [number, number, number]; flesh: boolean }
  | { e: 'toss'; id: number }
  | { e: 'knock'; at: [number, number, number] }
  | { e: 'blast'; at: [number, number, number] }
  | { e: 'hit'; by: number; to: number; w: Cause; dmg: number; head: boolean; /** Armour took a part of it. */ plate: boolean; /** Where it came from, on the ground. */ from: [number, number] }
  | { e: 'kill'; by: number; to: number; w: Cause; head: boolean }
  | { e: 'take'; id: number; kind: SupplyKind; at: [number, number, number] }
  | { e: 'spawn'; id: number }
  | { e: 'capture'; p: string; team: Team }
  | { e: 'plant'; site: string; id: number }
  | { e: 'defuse'; id: number }
  | { e: 'explode' }
  | { e: 'phase'; phase: Phase; winner: Team | null; reason: string };

const HISTORY = 24;            // ticks kept for rewind
const MAX_REWIND = 13;         // about 217 ms; beyond this the shooter leads their target
const MAX_BUDGET = 12;         // ticks of input a client may bank after a lag spike
export const EVERYONE = 8;
/** People share one side, so a room with teams holds only half as many of them. */
export const seats = (mode: ModeId) => (MODES[mode].teams ? EVERYONE / 2 : EVERYONE);
/** Soldiers met by one warrior alone, and one more for each who joins. */
const ALONE = 3;

/** The whole match. The server runs one per room; offline play runs one in the browser. */
export class Match {
  readonly mode: ModeId;
  players: Player[] = [];
  arrows: Arrow[] = [];
  bombs: Bomb[] = [];
  /** Seconds until each of SUPPLIES is full again; 0 when it is. */
  waits: number[] = SUPPLIES.map(() => 0);
  events: MatchEvent[] = [];
  tickNo = 0;
  phase: Phase = PHASE.countdown;
  timer: number;
  scores: [number, number] = [0, 0];
  round = 1;
  winner: Team | null = null;
  points: Point[];
  keg: Keg = { site: null, x: 0, z: 0, fuse: 0 };
  /** Kick callback: view recoil for the locally simulated player. */
  onFire?: (p: Player, f: Fire) => void;
  private nextId = 1;
  private seed: number;
  private dripT = 0;

  constructor(mode: ModeId, seed = 1) {
    this.mode = mode;
    this.seed = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    this.timer = MODES[mode].countdown;
    this.points = MODES[mode].kind === 'domination' ? Object.entries(level.points).map(([id, [x, z]]) => ({ id, x, z, owner: -1, progress: 0, by: -1 })) : [];
  }

  random = () => { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; };
  get teams() { return MODES[this.mode].teams; }
  /** Team holding the powder keg this round; sides swap every round. */
  get attackers(): Team { return this.round % 2 === 1 ? 1 : 0; }
  byId(id: number) { return this.players.find((p) => p.id === id); }
  /** Soldiers never fire on each other. Without teams, warriors compete with one another as well. */
  hostile(a: Player, b: Player) { return a !== b && (a.side !== b.side || (!this.teams && a.side === 0)); }

  // ---------------------------------------------------------------- roster

  /** People always fight for Benin. Bots are British unless told otherwise. */
  join(name: string, loadout: Loadout = defaultLoadout(), bot = false, side: 0 | 1 = bot ? 1 : 0): Player {
    const id = this.nextId++;
    const team: Team = this.teams ? side : id;
    const p: Player = {
      id, name, bot, team, side, body: newBody(loadout), loadout, nextLoadout: loadout, hp: FULL_HP, armour: 0, alive: false, respawn: 0, shield: 0, regenWait: 0,
      kills: 0, deaths: 0, assists: 0, headshots: 0, score: 0, xp: 0, hurtBy: new Map(), use: 0, queue: [], budget: 0, silent: 0, lastSeq: 0,
      history: new Float32Array(HISTORY * 5), brain: bot ? newBrain(this.random) : null,
    };
    this.players.push(p);
    // In Search and Destroy latecomers wait for the next round.
    if (MODES[this.mode].respawn > 0 || this.phase === PHASE.countdown) this.spawn(p);
    return p;
  }

  leave(id: number) { this.players = this.players.filter((p) => p.id !== id); this.arrows = this.arrows.filter((a) => a.owner !== id); }

  /** Keep the match full: comrades make way for people and come back when they leave, and as many soldiers stand against them. */
  fillBots() {
    const people = this.players.filter((p) => !p.bot).length, benin = this.teams ? Math.max(EVERYONE / 2, people) : people;
    this.muster(0, benin); this.muster(1, this.teams ? benin : Math.min(EVERYONE - 1, ALONE - 1 + Math.max(1, people)));
  }
  private muster(side: 0 | 1, size: number) {
    const force = () => this.players.filter((p) => p.side === side);
    for (let bot; force().length > size && (bot = force().find((p) => p.bot)); ) this.leave(bot.id);
    while (force().length < size) {
      const used = new Set(this.players.map((p) => p.name)), guns = BOT_GUNS[side], l = defaultLoadout();
      l.primary = gun(guns[Math.floor(this.random() * guns.length)]); if (side) l.secondary = gun('revolver');
      this.join(BOT_NAMES[side].find((n) => !used.has(n)) ?? (side ? 'Private Smith' : 'Osas'), l, true, side);
    }
  }

  // ---------------------------------------------------------------- input

  /**
   * Validates one command from the network. Position, damage, ammo and fire rate are never read from a
   * client, so all that is left to police is malformed numbers, replays and too many commands.
   */
  pushCmd(p: Player, raw: unknown): boolean {
    const c = raw as Cmd;
    if (!c || typeof c !== 'object') return false;
    for (const k of ['seq', 'mx', 'mz', 'yaw', 'pitch', 'b', 'vt'] as const) if (typeof c[k] !== 'number' || !Number.isFinite(c[k])) return false;
    if (!Number.isInteger(c.seq) || c.seq <= p.lastSeq || c.seq > p.lastSeq + 100_000 || Math.abs(c.yaw) > 1e5) return false;
    if (p.queue.length >= 40) return false;
    p.lastSeq = c.seq;
    const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    p.queue.push({ seq: c.seq, mx: clamp(c.mx, 1), mz: clamp(c.mz, 1), yaw: c.yaw, pitch: clamp(c.pitch, 1.5), b: c.b & 0x3ff, vt: c.vt });
    return true;
  }

  // ---------------------------------------------------------------- tick

  step() {
    this.tickNo++;
    const frozen = this.phase === PHASE.countdown || this.phase === PHASE.over;
    for (const p of this.players) {
      if (p.bot && p.alive && this.phase !== PHASE.over) { this.runCmd(p, botThink(this, p), frozen); continue; }
      if (p.bot) continue;
      // One tick of budget per tick of real time is the speed-hack limit.
      p.budget = Math.min(MAX_BUDGET, p.budget + 1);
      if (p.queue.length) p.silent = 0; else if (++p.silent > 20 && p.alive) {
        // Connection stalled: gravity still applies and the player stops running.
        this.runCmd(p, { seq: p.body.ack, mx: 0, mz: 0, yaw: p.body.yaw, pitch: p.body.pitch, b: 0, vt: this.tickNo }, frozen);
      }
      while (p.queue.length && p.budget >= 1) {
        p.budget--;
        const c = p.queue.shift()!;
        if (p.alive) this.runCmd(p, c, frozen); else p.body.ack = c.seq;
      }
    }
    this.stepArrows();
    this.stepBombs();
    this.stepSupplies();
    for (const p of this.players) {
      this.record(p);
      if (p.shield > 0) p.shield -= TICK;
      if (!p.alive) {
        if (this.phase === PHASE.live && MODES[this.mode].respawn > 0 && (p.respawn -= TICK) <= 0) this.spawn(p);
      } else if ((p.regenWait -= TICK) <= 0 && p.hp < FULL_HP) p.hp = Math.min(FULL_HP, p.hp + REGEN * TICK);
    }
    this.stepMode();
  }

  private runCmd(p: Player, c: Cmd, frozen: boolean) {
    stepMove(p.body, c, p.loadout, frozen);
    stepWeapon(p.body, c, p.loadout, (f) => this.fire(p, c, f), frozen);
    p.body.ack = c.seq;
    this.useObjective(p, (c.b & 64) !== 0 && !frozen);
  }

  spawn(p: Player) {
    const list = !this.teams ? level.spawns.any : this.sideOf(p.team) === 0 ? level.spawns.keep : level.spawns.gate;
    // Farthest from living enemies, with a nudge so team-mates do not stack.
    let best = list[0], score = -Infinity;
    for (const s of list) {
      let d = 60, crowd = 0;
      for (const o of this.players) {
        if (o === p || !o.alive) continue;
        const r = Math.hypot(o.body.x - s[0], o.body.z - s[1]);
        if (this.hostile(p, o)) d = Math.min(d, r); else if (r < 1.5) crowd = 100;
      }
      d += this.random() * 4 - crowd;
      if (d > score) { score = d; best = s; }
    }
    const ack = p.body.ack, prev = p.body.prev;
    p.loadout = p.nextLoadout;
    p.body = newBody(p.loadout);
    Object.assign(p.body, { x: best[0], z: best[1], yaw: Math.atan2(best[0], best[1]), ack, prev, bombs: p.bot ? 1 : GRENADE.carried });
    p.hp = FULL_HP; p.armour = 0; p.alive = true; p.shield = this.phase === PHASE.live ? 1.5 : 0; p.regenWait = 0; p.use = 0;
    p.hurtBy.clear();
    for (let i = 0; i < HISTORY; i++) this.record(p, i);
    this.events.push({ e: 'spawn', id: p.id });
  }
  /** Which end of the castle a team starts from: 0 the keep, 1 the gate. Benin comes in through the gate, except to defend. */
  private sideOf(t: Team) { return MODES[this.mode].kind === 'search' ? (t === this.attackers ? 1 : 0) : 1 - t; }

  // ---------------------------------------------------------------- hits

  private record(p: Player, at = this.tickNo % HISTORY) { p.history.set([p.body.x, p.body.y, p.body.z, p.body.eye, p.alive ? 1 : 0], at * 5); }

  /** Where a player was at a past tick, interpolated the same way the shooter's screen drew it. */
  private past(p: Player, vt: number): [number, number, number, number] {
    const t = Math.max(this.tickNo - MAX_REWIND, Math.min(this.tickNo - 1, vt)), a = Math.floor(t), k = t - a;
    const i = ((a + HISTORY * 1000) % HISTORY) * 5, j = ((Math.min(a + 1, this.tickNo - 1) + HISTORY * 1000) % HISTORY) * 5, h = p.history;
    return [h[i] + (h[j] - h[i]) * k, h[i + 1] + (h[j + 1] - h[i + 1]) * k, h[i + 2] + (h[j + 2] - h[i + 2]) * k, h[i + 3] + (h[j + 3] - h[i + 3]) * k];
  }

  private trace(by: Player, o: [number, number, number], d: [number, number, number], max: number, vt: number | null) {
    let t = rayWorld(o[0], o[1], o[2], d[0], d[1], d[2], max), hit: Player | null = null, head = false, legs = false;
    for (const p of this.players) {
      if (!p.alive || !this.hostile(by, p)) continue;
      const [x, y, z, eye] = vt === null ? [p.body.x, p.body.y, p.body.z, p.body.eye] : this.past(p, vt);
      const th = raySphere(...o, ...d, x, y + eye + 0.02, z, 0.16), tb = rayCylinder(...o, ...d, x, z, 0.33, y, y + eye - 0.12);
      if (th < t && th <= tb + 0.2) { t = th; hit = p; head = true; legs = false; } else if (tb < t) { t = tb; hit = p; head = false; legs = o[1] + d[1] * tb < y + eye * 0.45; }
    }
    return { t, hit, head, legs };
  }

  private fire(p: Player, c: Cmd, f: Fire) {
    this.onFire?.(p, f);
    p.shield = 0;
    const b = p.body, g = held(b, p.loadout), w = stats(g), o: [number, number, number] = [b.x, b.y + b.eye, b.z];
    const vt = p.bot ? null : c.vt;
    if (f.kind === 'swing') { this.events.push({ e: 'swing', id: p.id, cleave: f.cleave }); return; }
    if (f.kind === 'bomb') {
      const [fx, , fz] = direction(c.yaw, 0), clear = rayWorld(...o, fx, 0, fz, 0.35) >= 0.35 ? 0.25 : 0; this.bombs.push(toss(this.nextId++, p.id, [o[0] + fx * clear, o[1], o[2] + fz * clear], c.yaw, c.pitch)); this.events.push({ e: 'toss', id: p.id });
      return;
    }
    if (f.kind === 'arrow') {
      const d = direction(c.yaw, c.pitch + 0.012), s = BOW.minSpeed + (BOW.maxSpeed - BOW.minSpeed) * f.power;
      this.arrows.push({ id: this.nextId++, owner: p.id, x: o[0], y: o[1] - 0.05, z: o[2], vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, power: f.power, life: 4 });
      this.events.push({ e: 'loose', id: p.id, o });
      return;
    }
    if (f.kind === 'melee') {
      const reach = f.cleave ? CLEAVE.reach : w.falloff[0], [fx, , fz] = direction(c.yaw, 0);
      for (const e of this.players) {
        if (!e.alive || !this.hostile(p, e)) continue;
        const [x, y, z] = vt === null ? [e.body.x, e.body.y, e.body.z] : this.past(e, vt);
        const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1e-6;
        if (d > reach || Math.abs(y - b.y) > 1.6 || (dx * fx + dz * fz) / d < Math.cos(MELEE_ARC)) continue;
        if (rayWorld(b.x, b.y + 1, b.z, dx / d, 0, dz / d, d) < d - 0.1) continue;
        // A blade in the back finishes the job.
        const [ex, , ez] = direction(e.body.yaw, 0), back = (ex * dx + ez * dz) / d > 0.6;
        this.hurt(p, e, back ? 130 : f.cleave ? CLEAVE.damage : w.damage, 'ada', false);
        if (!f.cleave) break;
      }
      return;
    }
    // Each pellet flies alone, but whoever is struck takes one blow: everything that hit them together.
    const struck = new Map<Player, { damage: number; hits: number; heads: number }>();
    const [first, ...more] = [f.spread, ...(f.pellets ?? [])].map(([x, y]) => {
      const d = direction(c.yaw + x, Math.max(-1.55, Math.min(1.55, c.pitch + y))), r = this.trace(p, o, d, 120, vt);
      if (r.hit) { const s = struck.get(r.hit) ?? { damage: 0, hits: 0, heads: 0 }; s.damage += damageAt(w, r.t, r.head) * (r.legs ? LEGS : 1); s.hits++; if (r.head) s.heads++; struck.set(r.hit, s); }
      return { h: [o[0] + d[0] * r.t, o[1] + d[1] * r.t, o[2] + d[2] * r.t] as [number, number, number], flesh: !!r.hit };
    });
    this.events.push({ e: 'shot', id: p.id, w: g.id, o, ...first, quiet: w.quiet, ...(more.length && { more }) });
    for (const [e, s] of struck) this.hurt(p, e, s.damage, g.id, s.heads * 2 > s.hits);
  }

  private stepArrows() {
    for (const a of this.arrows) {
      const owner = this.byId(a.owner);
      a.vy -= BOW.gravity * TICK; a.life -= TICK;
      const v = Math.hypot(a.vx, a.vy, a.vz), len = v * TICK, d: [number, number, number] = [a.vx / v, a.vy / v, a.vz / v];
      const r = owner ? this.trace(owner, [a.x, a.y, a.z], d, len, null) : { t: rayWorld(a.x, a.y, a.z, ...d, len), hit: null, head: false };
      a.x += d[0] * r.t; a.y += d[1] * r.t; a.z += d[2] * r.t;
      if (r.t < len) {
        a.life = 0;
        this.events.push({ e: 'stick', h: [a.x, a.y, a.z], flesh: !!r.hit });
        if (r.hit && owner) this.hurt(owner, r.hit, WEAPONS.bow.damage * (BOW.minScale + (1 - BOW.minScale) * a.power) * (r.head ? WEAPONS.bow.headshot : 1), 'bow', r.head);
      }
    }
    this.arrows = this.arrows.filter((a) => a.life > 0);
  }

  /** Whether that crate holds anything this fighter could use. */
  wants(p: Player, kind: SupplyKind): boolean {
    // Bots leave the armour to people until they are badly hurt, even when they walk right past it.
    if (kind === 'armour') return p.bot ? p.armour <= 0 && p.hp < FULL_HP * ARMOUR.bots : p.armour < ARMOUR.full;
    return p.body.bombs < (p.bot ? 1 : GRENADE.carried) || p.body.reserve.some((n, i) => n < stats(i ? p.loadout.secondary : p.loadout.primary).reserve);
  }
  /** Whoever comes up to a full crate and needs it empties it. Nearest first, so the order of joining decides nothing. */
  private stepSupplies() {
    SUPPLIES.forEach((s, i) => {
      if (this.waits[i] > 0) { this.waits[i] = Math.max(0, this.waits[i] - TICK); return; }
      if (this.phase !== PHASE.live) return;
      let who: Player | null = null, near = SUPPLY.reach;
      for (const p of this.players) { const d = Math.hypot(p.body.x - s.x, p.body.z - s.z); if (p.alive && d < near && p.body.y < 1 && this.wants(p, s.kind)) { near = d; who = p; } }
      if (!who) return;
      if (s.kind === 'armour') who.armour = ARMOUR.full; else { who.body.reserve = [stats(who.loadout.primary).reserve, stats(who.loadout.secondary).reserve]; who.body.bombs = who.bot ? 1 : GRENADE.carried; }
      this.waits[i] = SUPPLY.wait[s.kind]; this.events.push({ e: 'take', id: who.id, kind: s.kind, at: [s.x, SUPPLY.high, s.z] });
    });
  }

  private stepBombs() {
    for (const b of this.bombs) {
      if (roll(b, TICK)) this.events.push({ e: 'knock', at: [b.x, b.y, b.z] });
      if (b.fuse > 0) continue;
      this.events.push({ e: 'blast', at: [b.x, b.y, b.z] }); const owner = this.byId(b.owner); if (!owner) continue;
      for (const p of [...this.players]) { if (!p.alive || (p !== owner && !this.hostile(owner, p))) continue; const n = blastAt(b, p.body.x, p.body.y, p.body.z, p.body.eye) * (p === owner ? GRENADE.own : 1); if (n >= 1) this.hurt(owner, p, n, 'grenade', false, [b.x, b.z]); }
    }
    this.bombs = this.bombs.filter((b) => b.fuse > 0);
  }

  hurt(by: Player, to: Player, dmg: number, w: Cause, head: boolean, from: [number, number] = [by.body.x, by.body.z]) {
    if (!to.alive || to.shield > 0 || this.phase === PHASE.over || this.phase === PHASE.countdown) return;
    const soaked = head ? 0 : Math.min(to.armour, dmg * ARMOUR.soak); to.armour -= soaked; dmg -= soaked;
    const dealt = Math.min(to.hp, dmg);
    to.hp -= dmg; to.regenWait = 5;
    if (by !== to) to.hurtBy.set(by.id, (to.hurtBy.get(by.id) ?? 0) + dealt);
    this.events.push({ e: 'hit', by: by.id, to: to.id, w, dmg: Math.round(dmg), head, plate: soaked > 0, from });
    if (to.hp <= 0.01) this.kill(by === to ? null : by, to, w, head); // nobody is paid for their own fall
  }

  private kill(by: Player | null, to: Player, w: Cause, head: boolean) {
    to.hp = 0; to.alive = false; to.deaths++; to.respawn = MODES[this.mode].respawn; to.use = 0;
    if (by) {
      by.kills++; this.award(by, XP.kill + (head ? XP.headshot : 0));
      if (head) by.headshots++;
      for (const [id, dealt] of to.hurtBy) {
        const a = this.byId(id);
        if (a && a !== by && dealt >= FULL_HP / 4) { a.assists++; this.award(a, XP.assist); }
      }
      if (MODES[this.mode].kind === 'slayer' && this.teams && this.phase === PHASE.live) this.scores[by.team as 0 | 1]++;
    }
    this.events.push({ e: 'kill', by: by?.id ?? 0, to: to.id, w, head });
  }

  private award(p: Player, xp: number) { p.score += xp; p.xp += xp; }

  // ---------------------------------------------------------------- modes

  private stepMode() {
    const m = MODES[this.mode];
    this.timer -= TICK;
    if (this.phase === PHASE.countdown) { if (this.timer <= 0) this.setPhase(PHASE.live, m.time); return; }
    if (this.phase === PHASE.roundEnd) { if (this.timer <= 0) this.nextRound(); return; }
    if (this.phase === PHASE.over) return;

    if (m.kind === 'slayer') {
      const top = this.teams ? Math.max(...this.scores) : Math.max(0, ...this.players.map((p) => p.kills));
      if (top >= m.limit || this.timer <= 0) this.finish(top >= m.limit ? 'Score limit reached' : 'Time is up');
    } else if (m.kind === 'domination') {
      this.stepPoints();
      if (Math.max(...this.scores) >= m.limit || this.timer <= 0) this.finish(this.timer <= 0 ? 'Time is up' : 'The yard is taken');
    } else this.stepSearch();
  }

  private stepPoints() {
    for (const pt of this.points) {
      const near = [0, 0];
      for (const p of this.players) if (p.alive && Math.hypot(p.body.x - pt.x, p.body.z - pt.z) < MODES.dom.radius) near[p.team]++;
      const lead: Team = near[0] && near[1] ? -1 : near[0] ? 0 : near[1] ? 1 : -1;
      if (near[0] && near[1]) continue; // contested
      if (lead < 0) { if (pt.owner < 0) pt.progress = Math.max(0, pt.progress - TICK / 8); continue; }
      const speed = (Math.min(3, near[lead]) * TICK) / 6;
      if (pt.owner === lead) { pt.progress = Math.min(1, pt.progress + speed); pt.by = lead; continue; }
      if (pt.by !== lead) { // burn down the other side's progress first
        pt.progress -= speed;
        if (pt.progress <= 0) { pt.progress = 0; pt.by = lead; pt.owner = -1; }
      } else if ((pt.progress += speed) >= 1) {
        pt.progress = 1; pt.owner = lead;
        for (const p of this.players) if (p.alive && p.team === lead && Math.hypot(p.body.x - pt.x, p.body.z - pt.z) < MODES.dom.radius) this.award(p, XP.capture);
        this.events.push({ e: 'capture', p: pt.id, team: lead });
      }
    }
    if ((this.dripT += TICK) >= 2) { this.dripT = 0; for (const pt of this.points) if (pt.owner >= 0) this.scores[pt.owner as 0 | 1]++; }
  }

  private stepSearch() {
    const atk = this.attackers as 0 | 1, def = (1 - atk) as 0 | 1;
    const alive = (t: Team) => this.players.some((p) => p.team === t && p.alive);
    if (this.keg.site) {
      this.keg.fuse -= TICK;
      this.timer = this.keg.fuse;
      if (this.keg.fuse <= 0) {
        this.events.push({ e: 'explode' });
        for (const p of this.players) if (p.alive && Math.hypot(p.body.x - this.keg.x, p.body.z - this.keg.z) < 7) this.kill(null, p, 'musket', false);
        this.endRound(atk, 'The keg went up');
      } else if (!alive(def)) this.endRound(atk, 'Defenders eliminated');
    } else if (!alive(atk)) this.endRound(def, 'Attackers eliminated');
    else if (!alive(def)) this.endRound(atk, 'Defenders eliminated');
    else if (this.timer <= 0) this.endRound(def, 'Time ran out');
  }

  /** Site the player could plant or defuse at right now. */
  objectiveFor(p: Player): 'plant' | 'defuse' | null {
    if (MODES[this.mode].kind !== 'search' || this.phase !== PHASE.live || !p.alive) return null;
    if (this.keg.site) return p.team !== this.attackers && Math.hypot(p.body.x - this.keg.x, p.body.z - this.keg.z) < 1.8 ? 'defuse' : null;
    if (p.team !== this.attackers) return null;
    return Object.values(level.sites).some(([x, z]) => Math.hypot(p.body.x - x, p.body.z - z) < 2.4) ? 'plant' : null;
  }

  private useObjective(p: Player, using: boolean) {
    const what = using && Math.hypot(p.body.vx, p.body.vz) < 1 ? this.objectiveFor(p) : null;
    if (!what) { p.use = 0; return; }
    p.use += TICK / (what === 'plant' ? MODES.snd.plantTime : MODES.snd.defuseTime);
    if (p.use < 1) return;
    p.use = 0;
    if (what === 'plant') {
      const site = (Object.entries(level.sites) as ['A' | 'B', number[]][]).find(([, [x, z]]) => Math.hypot(p.body.x - x, p.body.z - z) < 2.4)![0];
      const [fx, , fz] = direction(p.body.yaw, 0);
      this.keg = { site, x: p.body.x + fx * 0.5, z: p.body.z + fz * 0.5, fuse: MODES.snd.fuse };
      this.award(p, XP.plant);
      this.events.push({ e: 'plant', site, id: p.id });
    } else {
      this.award(p, XP.defuse);
      this.events.push({ e: 'defuse', id: p.id });
      this.endRound(p.team, 'Keg defused');
    }
  }

  private endRound(team: Team, reason: string) {
    this.scores[team as 0 | 1]++;
    if (this.scores[team as 0 | 1] >= MODES.snd.limit) this.finish(reason); else this.setPhase(PHASE.roundEnd, 5, team, reason);
  }

  private nextRound() {
    this.round++;
    this.keg = { site: null, x: 0, z: 0, fuse: 0 };
    this.arrows = []; this.bombs = []; this.waits.fill(0);
    this.phase = PHASE.countdown;
    for (const p of this.players) p.alive = false;
    for (const p of this.players) this.spawn(p);
    this.setPhase(PHASE.countdown, MODES[this.mode].countdown);
  }

  private setPhase(phase: Phase, time: number, winner: Team | null = null, reason = '') { this.phase = phase; this.timer = time; this.events.push({ e: 'phase', phase, winner, reason }); }

  private finish(reason: string) {
    if (this.teams) this.winner = this.scores[0] === this.scores[1] ? -1 : this.scores[0] > this.scores[1] ? 0 : 1;
    else { const s = [...this.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths); this.winner = s[0]?.team ?? -1; }
    for (const p of this.players) p.xp += XP.finish + (p.team === this.winner ? XP.win : 0);
    this.setPhase(PHASE.over, 15, this.winner, reason);
  }
}

const BOT_NAMES = [['Osaro', 'Efosa', 'Osagie', 'Eghosa', 'Iyare', 'Nosa', 'Osaze', 'Uyi'], ['Private Hughes', 'Private Webb', 'Corporal Marsh', 'Private Doyle', 'Sergeant Pike', 'Private Lamb', 'Private Shaw', 'Corporal Finch', 'Private Reed', 'Private Cole', 'Private Hart', 'Private Moss']] as const;
/** Guns each side's bots carry. Bows and the ada belong to Benin. */
const BOT_GUNS: WeaponId[][] = [['repeater', 'repeater', 'longrifle', 'repeater', 'musket', 'bow', 'sawnoff'], ['repeater', 'repeater', 'longrifle', 'repeater', 'musket', 'sawnoff']];
