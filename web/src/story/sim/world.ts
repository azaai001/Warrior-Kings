import { atan2, cos, hypot, sin } from './exact';
import { rig as cameraRig, combatBlend, lockTarget, type RigOpts } from './camera';
import { BUFFER, CHAIN, COMBO, COUNTER, COUNTER_WINDOW, DODGE_IFRAME, DODGE_RECOVER, DODGE_TIME, HEAVY, HOLD_HEAVY, magnet, nextCombo, strikeDamage, type Strike, type StrikeKind } from './combat';
import { accelRate, approach, moveSpeed, turnRate, turnToward } from './move';
import { CITY, Paths, RIVER, ROOM, clear, slide, type Map2D, type Vec } from './place';
import { Town, isFolk } from './town';
import { CACHES, CACHE_COWRIES, killCowries, type Cache } from '../../economy/earn';

export type Weapon = 'ada' | 'rifle' | 'assault' | 'eben' | 'none';
export type Kind = 'hero' | 'rival' | 'champion' | 'redcoat' | 'officer' | 'cannon' | 'ally' | 'npc';
export type Line = [speaker: string, text: string];
export type SkyName = 'dusk' | 'day' | 'gold' | 'storm' | 'fire' | 'dawn' | 'lamplight';

export interface Actor {
  id: number; kind: Kind; look: string; tag?: string; name?: string;
  x: number; z: number; yaw: number; vx: number; vz: number;
  /** Where the camera's director turns this person during a scene. Drawing only: the simulation never reads it. */
  face?: number;
  hp: number; max: number; weapon: Weapon;
  /** What the body is doing, and for how long. */
  act: 'idle' | 'swing' | 'aim' | 'fire' | 'hit' | 'dead' | 'wind' | 'dodge'; t: number;
  cool: number; struck: boolean; aimAt: number; burst: number;
  /** Ambient gesture, 0 to 1. Combat does not use it. */
  gesture: number;
  combo: number; strike: StrikeKind | ''; tell: number;
}
export interface Shell { x: number; z: number; t: number; total: number; from: Vec }
export interface Item { id: string; at: Vec; look: string; label: string; say?: Line[]; done?: (w: World) => void }
export interface Spawn { kind: 'rival' | 'champion' | 'redcoat' | 'officer' | 'cannon'; at: Vec; n?: number; name?: string }
export interface Choice { text: string; reply: Line[] }
export type Shot = { from: [number, number, number]; to: [number, number, number]; drift?: [number, number, number] };

export type Beat =
  | { type: 'tell'; text: string[]; shot: Shot; sky?: SkyName; before?: (w: World) => void }
  | { type: 'say'; lines: Line[]; before?: (w: World) => void }
  | { type: 'choose'; prompt: Line; options: Choice[] }
  | { type: 'go'; to: Vec; r?: number; task: string; before?: (w: World) => void }
  | { type: 'talk'; who: string; task: string; lines: Line[] }
  | { type: 'find'; items: Item[]; task: string; before?: (w: World) => void }
  | { type: 'horn'; task: string }
  | { type: 'fight'; waves: Spawn[][]; task: string; before?: (w: World) => void }
  | { type: 'hold'; seconds: number; task: string; from: Vec[]; crowd: number; before?: (w: World) => void }
  | { type: 'do'; run: (w: World) => void };

export interface Cast { tag: string; look: string; name: string; at: Vec; yaw: number; weapon?: Weapon }
export interface Chapter {
  id: string; title: string; years: string; summary: string; hero: { name: string; look: string };
  sky: SkyName; start: [number, number, number]; arms: Weapon[]; room?: boolean; /** Played at Gelegele instead of in the city. */ river?: boolean; ghost?: boolean;
  gear?: Partial<Gear>; flags?: Record<string, number>; cast: Cast[]; beats: Beat[]; notes: string[];
}
export interface Gear { horn: boolean; mask: 'none' | 'warrior' | 'idia' }

export interface Input { strafe: number; forward: number; yaw: number; pitch: number; sprint: boolean; attack: boolean; aim: boolean; press: string[]; choice?: number }
export const still = (yaw = 0): Input => ({ strafe: 0, forward: 0, yaw, pitch: 0, sprint: false, attack: false, aim: false, press: [] });

/** What a shot ended in, so it looks and sounds right. */
export type Into = 'flesh' | 'metal' | 'wall' | 'air';
/** A blow that landed on a person: where, which way it was going, and how hard. */
export interface Wound { id: number; dir: [number, number, number]; blade: boolean; head: boolean; power: number; killed: boolean }
export type Sfx = { /** Cowries this earned. */ pay?: number;  type: 'swing' | 'hit' | 'wound' | 'shot' | 'hurt' | 'fall' | 'boom' | 'cannon' | 'horn' | 'vanish' | 'pause' | 'pickup' | 'clang' | 'done' | 'dodge' | 'reload' | 'slash' | 'cleave' | 'spark' | 'dust' | 'windup'; at?: [number, number, number]; to?: [number, number, number]; big?: boolean; auto?: boolean; into?: Into; left?: number; near?: boolean; wound?: Wound; kind?: StrikeKind };

const HP: Record<Kind, number> = { hero: 100, rival: 62, champion: 340, redcoat: 55, officer: 120, cannon: 170, ally: 130, npc: 1 };
export const VANISH = 3, PAUSE = 5;
export { SWING, SWING_HIT, COMBO, HEAVY, COUNTER, DODGE_TIME, DODGE_IFRAME } from './combat';
export { cameraClear, combatBlend, fieldOfView, followRate, lockTarget, spring } from './camera';
/** Old assault rifle: faster and lighter than the single-shot rifle, with a box magazine. 0.08 s is 5 ticks, 720 rounds a minute. */
export const ASSAULT = { mag: 30, reserve: 120, interval: 0.08, reload: 1.85, damage: 18, head: 36, range: 78 };
const REST = { vanish: 10, pause: 20, horn: 12 };
const wrap = (a: number) => atan2(sin(a), cos(a));
/** Yaw 0 looks along -Z (north), like the camera. */
export const facing = (dx: number, dz: number) => atan2(-dx, -dz);

/** Third-person camera: over the right shoulder, closer when aiming. Shared so shots land where the crosshair points. */
export function rig(x: number, z: number, yaw: number, pitch: number, aim: number, map: Map2D = CITY, opts?: RigOpts) {
  return cameraRig(x, z, yaw, pitch, aim, map, opts);
}

export class World {
  time = 0; map: Map2D; paths: Paths;
  hero: Actor; actors: Actor[] = []; shells: Shell[] = [];
  beat = -1; started = 0;
  lines: Line[] | null = null; line = 0; choice: Choice[] | null = null; tell: { text: string[]; shot: Shot } | null = null;
  items: Item[] = []; private after: (() => void) | null = null;
  gear: Gear; flags: Record<string, number>; sky: SkyName; arms: Weapon[];
  vanish = 0; vanishRest = 0; pause = 0; pauseRest = 0; hornRest = 0; dodge = 0; dodgeRest = 0; recover = 0; private dx = 0; private dz = 0;
  aim = 0; ammo = 1; mag = ASSAULT.mag; reserve = ASSAULT.reserve; reload = 0; fireWait = 0; kick = 0; safe = 0;
  combo = 0; chain = 0; buffer = 0; heavyBuf = 0; atkHold = 0; heldAttack = false; hitstop = 0; lock = 0; combat = 0; sprinting = 0; tactical = 0; counter = 0;
  strike: Strike = COMBO[0];
  wave = 0; hold = 0; private spawnT = 0; finished = false; fallen = false; prompt: { label: string; id: string } | null = null; boss: Actor | null = null;
  /** Sounds and marks for the page, which empties the list whenever it draws. The simulation must not read it. */
  sfx: Sfx[] = []; toast = ''; /** When the horn last sounded. */ blown = -99;
  town: Town | null = null;
  /** Hidden cowrie caches still in this chapter, and the ones already taken this run. */
  caches: Cache[] = []; found: string[] = []; kills = 0; killCowries = 0; falls = 0; lastFind = ''; replay = false;
  /** The citizen in the current street exchange, for the camera. */
  speaker: Actor | null = null;
  private ids = 1; private back: { x: number; z: number; yaw: number } = { x: 0, z: 0, yaw: 0 }; private yaw = 0; private pitch = 0;
  private rnd = () => ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);

  /** Where the run of chance has got to. */
  get chance() { return this.seed; }
  /** `seed` settles every chance in the chapter: the same seed and the same inputs always give the same run. */
  constructor(readonly chapter: Chapter, private seed = 7) {
    this.map = chapter.room ? ROOM : chapter.river ? RIVER : CITY; this.paths = new Paths(this.map);
    this.gear = { horn: false, mask: 'none', ...chapter.gear }; this.flags = { ...chapter.flags }; this.sky = chapter.sky; this.arms = [...chapter.arms];
    this.hero = this.add('hero', chapter.hero.look, chapter.start[0], chapter.start[1], this.arms[0]); this.hero.yaw = this.yaw = chapter.start[2]; this.hero.name = chapter.hero.name;
    for (const c of chapter.cast) { const a = this.add('npc', c.look, c.at[0], c.at[1], c.weapon ?? 'none'); a.tag = c.tag; a.name = c.name; a.yaw = c.yaw; }
    if (!chapter.room && !chapter.river && !chapter.ghost) this.town = new Town(this);
    this.caches = CACHES.filter((c) => c.chapter === chapter.id);
    this.next();
  }

  add(kind: Kind, look: string, x: number, z: number, weapon: Weapon): Actor {
    const a: Actor = { id: this.ids++, kind, look, x, z, yaw: 0, vx: 0, vz: 0, hp: HP[kind], max: HP[kind], weapon, act: 'idle', t: 0, cool: 0.6 + this.rnd() * 1.4, struck: false, aimAt: 0, burst: 0, gesture: 0, combo: 0, strike: '', tell: 0 };
    if (kind !== 'cannon' && kind !== 'npc') slide(this.map, a, 0.4);
    this.actors.push(a); return a;
  }
  npc(tag: string) { return this.actors.find((a) => a.tag === tag); }
  place(tag: string, x: number, z: number, yaw: number) { const a = this.npc(tag); if (a) { a.x = x; a.z = z; a.yaw = yaw; } }
  remove(tag: string) { this.actors = this.actors.filter((a) => a.tag !== tag); }
  move(x: number, z: number, yaw: number) { Object.assign(this.hero, { x, z, yaw, vx: 0, vz: 0 }); this.yaw = yaw; this.turn = yaw; }
  /** Set when the story turns the player round; the controls follow it once. */
  turn: number | null = null;
  allies(n: number, x: number, z: number) { for (let i = 0; i < n; i++) this.add('ally', 'warrior', x + (i % 2 ? 1 : -1) * (1.6 + (i >> 1) * 1.7), z + 1.5 + (i >> 1) * 1.3, i % 4 === 3 ? 'assault' : 'ada').yaw = this.hero.yaw; }
  foes() { return this.actors.filter((a) => a.hp > 0 && this.hostile(a)); }
  hostile(a: Actor) { return a.kind === 'rival' || a.kind === 'champion' || a.kind === 'redcoat' || a.kind === 'officer' || a.kind === 'cannon'; }
  get current(): Beat | undefined { return this.chapter.beats[this.beat]; }
  /** Dialogue and narration stop the clock. */
  get talking() { return !!(this.lines || this.tell || this.choice); }
  get task() { const b = this.current; return b && 'task' in b && !this.talking ? b.task : ''; }
  /** Where the objective marker points. */
  get marks(): { at: Vec; label: string }[] {
    const b = this.current; if (!b || this.talking) return [];
    if (b.type === 'go') return [{ at: b.to, label: '' }];
    if (b.type === 'talk') { const n = this.npc(b.who); return n ? [{ at: [n.x, n.z], label: n.name ?? '' }] : []; }
    if (b.type === 'find') return this.items.map((i) => ({ at: i.at, label: i.label }));
    return [];
  }

  /** Where to send the player now: the nearest goal, or in a fight the nearest enemy. */
  get guide(): { at: Vec; foe: boolean } | null {
    const h = this.hero, near = (l: Vec[]) => l.reduce<Vec | null>((a, b) => (a && hypot(a[0] - h.x, a[1] - h.z) <= hypot(b[0] - h.x, b[1] - h.z) ? a : b), null);
    if (this.talking || this.fallen || this.finished) return null;
    const goal = near(this.marks.map((m) => m.at)); if (goal) return { at: goal, foe: false };
    const foe = near(this.foes().map((a): Vec => [a.x, a.z])); return foe && { at: foe, foe: true };
  }

  private next() {
    this.beat++; this.items = []; this.wave = 0; this.started = this.time;
    this.back = { x: this.hero.x, z: this.hero.z, yaw: this.hero.yaw };
    const b = this.current;
    if (!b) { this.finished = true; this.sfx.push({ type: 'done' }); return; }
    if ('before' in b) b.before?.(this);
    if (b.type === 'do') { b.run(this); this.next(); }
    else if (b.type === 'tell') { this.tell = { text: b.text, shot: b.shot }; this.line = 0; if (b.sky) this.sky = b.sky; }
    else if (b.type === 'say') this.speak(b.lines, () => this.next());
    else if (b.type === 'choose') { this.lines = [b.prompt]; this.line = 0; this.choice = b.options; }
    else if (b.type === 'find') this.items = [...b.items];
    else if (b.type === 'fight') this.spawn(b.waves[0]);
    else if (b.type === 'hold') { this.hold = b.seconds; this.spawnT = 0; }
  }
  private speak(lines: Line[], then: () => void) { this.speaker = null; this.lines = lines; this.line = 0; this.after = then; }
  /** A street exchange. It does not advance the chapter. */
  speakFolk(who: Actor, lines: Line[]) { this.speak(lines, () => {}); this.speaker = who; }
  private spawn(list: Spawn[]) {
    for (const s of list) for (let i = 0; i < (s.n ?? 1); i++) {
      const k = s.n ?? 1, a = this.add(s.kind, s.kind === 'redcoat' ? `soldier${this.ids % 2 ? 'A' : 'B'}` : s.kind === 'officer' ? 'officer' : s.kind === 'cannon' ? 'cannon' : s.kind, s.at[0] + (i - (k - 1) / 2) * 1.7, s.at[1] + (i % 2) * 1.6, s.kind === 'redcoat' || s.kind === 'officer' ? 'rifle' : s.kind === 'cannon' ? 'none' : 'ada');
      a.yaw = facing(this.hero.x - a.x, this.hero.z - a.z); a.name = s.name; if (s.kind === 'champion' || s.kind === 'officer') this.boss = s.name ? a : this.boss;
    }
  }

  private advance() {
    if (this.tell) { if (++this.line >= this.tell.text.length) { this.tell = null; this.next(); } return; }
    if (this.choice || !this.lines) return;
    if (++this.line >= this.lines.length) { const f = this.after; this.lines = this.after = null; f?.(); }
  }
  /** Start the current scene again after a defeat. */
  retry() {
    this.fallen = false; this.boss = null; this.shells = []; this.mag = ASSAULT.mag; this.reserve = ASSAULT.reserve; this.ammo = 1; this.reload = 0; this.fireWait = 0; this.kick = 0;
    this.actors = this.actors.filter((a) => !this.hostile(a));
    for (const a of this.actors) if (a.kind === 'ally') { a.hp = a.max; a.act = 'idle'; a.x = this.back.x + (a.id % 5) - 2; a.z = this.back.z - 1.5; }
    Object.assign(this.hero, { hp: 100, act: 'idle', t: 0, combo: 0, strike: '', tell: 0, ...this.back }); this.turn = this.yaw = this.back.yaw; this.vanish = this.pause = this.vanishRest = this.pauseRest = this.dodge = this.recover = this.combo = this.chain = this.buffer = this.heavyBuf = this.atkHold = this.hitstop = this.lock = this.counter = 0; this.heldAttack = false;
    const b = this.current; this.wave = 0;
    if (b?.type === 'fight') this.spawn(b.waves[0]); else if (b?.type === 'hold') { this.hold = b.seconds; this.spawnT = 0; } else if (b?.type === 'find') this.items = [...b.items];
  }

  step(dt: number, i: Input) {
    this.time += dt; this.toast = '';
    if (this.finished) return;
    if (this.choice && i.choice !== undefined && this.choice[i.choice]) { const c = this.choice[i.choice]; this.choice = null; this.speak(c.reply, () => this.next()); return; }
    if (i.press.includes('next')) { if (this.talking) { this.advance(); return; } }
    if (this.talking) {
      for (const a of this.actors) { if (this.tell && isFolk(a)) continue; a.vx = a.vz = 0; if (a.act !== 'dead') a.act = 'idle'; a.t += dt; }
      if (this.tell) this.town?.update(dt, []);
      return;
    }
    if (this.fallen) { this.hero.t += dt; return; }
    this.yaw = i.yaw; this.pitch = i.pitch;
    const freeze = this.hitstop > 0 ? 0.12 : 1;
    this.hitstop = Math.max(0, this.hitstop - dt);
    this.timers(dt); this.player(dt * freeze, i);
    for (const a of this.actors) if (a !== this.hero && a.kind !== 'npc') this.think(a, dt * freeze); else if (a.kind === 'npc' && !isFolk(a)) { a.t += dt; const d = hypot(this.hero.x - a.x, this.hero.z - a.z); if (d < 5 && !this.chapter.ghost && a.look !== 'delegate') a.yaw += wrap(facing(this.hero.x - a.x, this.hero.z - a.z) - a.yaw) * Math.min(1, dt * 4); }
    this.crowd(); this.missiles(dt); this.progress(dt, i); this.town?.update(dt, i.press);
    this.actors = this.actors.filter((a) => a.act !== 'dead' || a === this.hero || a.t < 9);
    const foes = this.foes(); this.combat += (combatBlend(foes.length, this.hero.act === 'swing') - this.combat) * Math.min(1, dt * 4);
    if (this.lock && !foes.some((a) => a.id === this.lock)) this.lock = 0;
  }

  private timers(dt: number) {
    const reloading = this.reload;
    for (const k of ['vanish', 'vanishRest', 'pause', 'pauseRest', 'hornRest', 'dodge', 'dodgeRest', 'recover', 'reload', 'fireWait', 'chain', 'heavyBuf', 'counter'] as const) this[k] = Math.max(0, this[k] - dt);
    if (!this.dodge) this.buffer = Math.max(0, this.buffer - dt);
    this.kick *= Math.max(0, 1 - dt * 8);
    if (this.reload === 0) {
      if (this.hero.weapon === 'rifle') this.ammo = 1;
      if (reloading > 0 && this.hero.weapon === 'assault' && this.mag < ASSAULT.mag && this.reserve > 0) { const n = Math.min(ASSAULT.mag - this.mag, this.reserve); this.mag += n; this.reserve -= n; }
    }
    this.safe += dt; if (this.safe > 5 && this.hero.hp < 100) this.hero.hp = Math.min(100, this.hero.hp + 9 * dt);
  }

  private player(dt: number, i: Input) {
    const h = this.hero, s = sin(i.yaw), c = cos(i.yaw);
    let mx = c * i.strafe - s * i.forward, mz = -s * i.strafe - c * i.forward; const l = hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const pressed = i.attack && !this.heldAttack; this.heldAttack = i.attack;
    if (i.attack) this.atkHold += dt; else this.atkHold = 0;
    for (const p of i.press) {
      if (p === 'dodge' && !this.dodgeRest && !this.chapter.ghost) { this.dodge = DODGE_TIME; this.recover = 0; this.dodgeRest = 0.72; const d = hypot(mx, mz); this.dx = d > 0.1 ? mx / d : s; this.dz = d > 0.1 ? mz / d : c; h.act = 'dodge'; h.t = 0; this.sfx.push({ type: 'dodge' }); this.sfx.push({ type: 'dust', at: [h.x, 0.15, h.z] }); }
      if (p === 'heavy') this.heavyBuf = BUFFER;
      if (p === 'lock') { const t = lockTarget(h, this.foes(), i.yaw, this.lock); this.lock = t && this.lock !== t.id ? t.id : 0; }
      if (p.startsWith('slot')) this.equip(this.arms[+p.slice(4) - 1]);
      if (p === 'cycle' || p === 'cycleBack') this.equip(this.arms[(this.arms.indexOf(h.weapon) + (p === 'cycle' ? 1 : this.arms.length - 1)) % this.arms.length]);
      if (p === 'vanish' && this.gear.mask !== 'none' && !this.vanishRest) { this.vanish = VANISH; this.vanishRest = REST.vanish; this.sfx.push({ type: 'vanish' }); }
      if (p === 'pause' && this.gear.mask === 'idia' && !this.pauseRest) { this.pause = PAUSE; this.pauseRest = REST.pause; for (const a of this.foes()) if (a.act === 'aim' || a.act === 'wind') { a.act = 'idle'; a.cool = 0.4; a.tell = 0; } this.shells = []; this.sfx.push({ type: 'pause' }); }
      if (p === 'horn' && this.gear.horn && !this.hornRest) this.blow();
    }
    const armed = h.weapon === 'ada' || h.weapon === 'eben', ranged = h.weapon === 'rifle' || h.weapon === 'assault', busy = h.act === 'swing';
    if (pressed && armed) this.buffer = BUFFER;
    this.aim += ((ranged && i.aim ? 1 : 0) - this.aim) * Math.min(1, dt * 10);
    this.sprinting += ((i.sprint ? 1 : 0) - this.sprinting) * Math.min(1, dt * 8);
    this.tactical += ((i.sprint && this.sprinting > 0.7 && hypot(h.vx, h.vz) > 6.2 ? 1 : 0) - this.tactical) * Math.min(1, dt * 5);
    const speed = moveSpeed({ ghost: !!this.chapter.ghost, dodge: this.dodge > 0, swing: busy, aim: this.aim, sprint: i.sprint, tactical: this.tactical > 0.55 });
    if (this.dodge) { mx = this.dx; mz = this.dz; }
    const moving = hypot(mx, mz) > 0.08, rate = accelRate({ dodge: this.dodge > 0, sprint: i.sprint, moving, aim: this.aim > 0.5 });
    h.vx = approach(h.vx, mx * speed, dt, rate); h.vz = approach(h.vz, mz * speed, dt, rate);
    h.x += h.vx * dt; h.z += h.vz * dt; slide(this.map, h, 0.38);
    h.t += dt;
    const pace = hypot(h.vx, h.vz), locked = this.lock ? this.foes().find((a) => a.id === this.lock) : null;
    if (ranged && (this.aim > 0.3 || h.act === 'fire')) h.yaw = turnToward(h.yaw, i.yaw, dt, turnRate({ combat: false, sprint: i.sprint, aiming: true, speed: pace }));
    else if (locked && this.combat > 0.2) h.yaw = turnToward(h.yaw, facing(locked.x - h.x, locked.z - h.z), dt, 10);
    else if (!busy && pace > 0.4) h.yaw = turnToward(h.yaw, facing(h.vx, h.vz), dt, turnRate({ combat: this.combat > 0.25, sprint: i.sprint, aiming: false, speed: pace }));

    if (this.dodge === 0 && h.act === 'dodge') { h.act = 'idle'; this.recover = DODGE_RECOVER; this.counter = COUNTER_WINDOW; }
    if (busy) this.tickStrike(h);
    else if (h.act === 'hit' ? h.t > 0.25 : h.act === 'fire' ? h.t > (h.weapon === 'assault' ? 0.12 : 0.5) : false) h.act = 'idle';
    if (armed && !this.dodge) this.melee(h, i, pressed);
    if (h.weapon === 'rifle' && i.attack && this.ammo && !this.reload && !this.dodge) { this.ammo = 0; this.reload = 2.3; h.act = 'fire'; h.t = 0; h.yaw = i.yaw; this.shoot(false); }
    if (h.weapon === 'assault') {
      if (this.mag === 0 && this.reload === 0 && this.reserve > 0) { this.reload = ASSAULT.reload; this.sfx.push({ type: 'reload', auto: true }); }
      if (i.attack && this.mag && !this.reload && !this.dodge && this.fireWait === 0) {
        this.mag--; this.fireWait = ASSAULT.interval; h.act = 'fire'; h.t = 0; h.yaw = i.yaw; this.shoot(true); this.kick = Math.min(0.12, this.kick + 0.0145);
        if (this.mag === 0 && this.reserve > 0) { this.reload = ASSAULT.reload; this.sfx.push({ type: 'reload', auto: true }); }
      }
    }
  }
  private melee(h: Actor, i: Input, pressed: boolean) {
    const canHeavy = this.heavyBuf > 0 || (i.attack && this.atkHold >= HOLD_HEAVY && h.act !== 'swing' && this.chain === 0);
    if (h.act === 'swing') {
      if (pressed || this.buffer > 0) this.buffer = BUFFER;
      return;
    }
    if ((this.counter > 0 || this.recover > 0) && (pressed || this.buffer > 0 || i.attack)) { this.beginStrike(h, i, COUNTER); return; }
    if (canHeavy) { this.beginStrike(h, i, HEAVY); return; }
    if (this.chain > 0 && (pressed || this.buffer > 0 || i.attack)) { this.beginStrike(h, i, COMBO[nextCombo(this.combo)]!); return; }
    if (pressed || this.buffer > 0 || i.attack) this.beginStrike(h, i, COMBO[0]!);
  }
  private beginStrike(h: Actor, i: Input, strike: Strike) {
    const mark = magnet(h, this.foes(), i.yaw);
    const yaw = mark ? facing(mark.x - h.x, mark.z - h.z) : i.yaw;
    h.yaw = yaw; h.act = 'swing'; h.t = 0; h.struck = false; h.strike = strike.kind; h.combo = Math.max(0, strike.combo);
    this.strike = strike; this.combo = h.combo; this.buffer = 0; this.heavyBuf = 0; this.chain = 0; this.counter = 0; this.recover = 0;
    const step = strike.step * (mark ? 1 : 0.55);
    h.vx -= sin(yaw) * step; h.vz -= cos(yaw) * step;
    if (mark) { const d = hypot(mark.x - h.x, mark.z - h.z); if (d > 1.15 && d < strike.reach + 1.1) { h.x += ((mark.x - h.x) / d) * 0.18; h.z += ((mark.z - h.z) / d) * 0.18; } }
    this.sfx.push({ type: strike.kind === 'cleave' || strike.kind === 'heavy' ? 'cleave' : 'slash', at: [h.x, 1.2, h.z], kind: strike.kind, big: strike.kind === 'heavy' || strike.kind === 'cleave' });
  }
  private tickStrike(h: Actor) {
    const s = this.strike;
    if (!h.struck && h.t >= s.hit) {
      h.struck = true;
      const hits = this.cleave(h, strikeDamage(s, this.gear.mask, h.weapon), s.reach, s.arc, true, s);
      if (hits) this.hitstop = Math.max(this.hitstop, s.hitstop);
    }
    if (h.t >= s.dur) {
      h.act = 'idle'; h.strike = '';
      this.chain = s.combo >= 0 && s.combo < 2 ? CHAIN : s.kind === 'counter' ? CHAIN * 0.7 : 0;
      if (this.chain && (this.buffer > 0 || this.heldAttack)) this.beginStrike(h, { yaw: this.yaw } as Input, s.kind === 'counter' ? COMBO[0]! : COMBO[nextCombo(s.combo)]!);
    }
  }
  private equip(w?: Weapon) { if (w && w !== this.hero.weapon && this.arms.includes(w) && this.hero.act !== 'swing') { this.hero.weapon = w; this.fireWait = 0; this.combo = this.chain = this.buffer = this.heavyBuf = 0; this.sfx.push({ type: 'clang' }); /* a reload does not finish itself in the bag */ this.reload = w === 'rifle' && !this.ammo ? 2.3 : 0; if (this.reload) this.sfx.push({ type: 'reload' }); } }

  /** Where the crosshair points: ray from the camera, starting level with the player. */
  private ray(spread = 0) {
    const h = this.hero, pitch = this.pitch + this.kick, locked = this.lock ? this.foes().find((a) => a.id === this.lock) : null, c = rig(h.x, h.z, this.yaw, pitch, this.aim, this.map, { combat: this.combat, sprint: this.sprinting, lockX: locked?.x, lockZ: locked?.z }), cp = cos(pitch);
    let dx = -sin(this.yaw) * cp, dy = sin(pitch), dz = -cos(this.yaw) * cp;
    if (spread) { dx += (this.rnd() - 0.5) * spread; dy += (this.rnd() - 0.5) * spread * 0.6; dz += (this.rnd() - 0.5) * spread; const n = hypot(dx, dy, dz) || 1; dx /= n; dy /= n; dz /= n; }
    return { x: c.x + dx * c.back, y: c.y + dy * c.back, z: c.z + dz * c.back, dx, dy, dz };
  }
  private cast(r: { x: number; y: number; z: number; dx: number; dy: number; dz: number }, max: number): { t: number; a: Actor | null; head: boolean; into: Into } {
    let t = max, hit: Actor | null = null, head = false;
    const wall = clear(this.map, r.x, r.z, r.x + r.dx * max, r.z + r.dz * max, 1.4 + Math.max(0, r.dy) * 8); if (wall < 1) t = wall * max;
    if (r.dy < 0) t = Math.min(t, -r.y / r.dy);
    for (const a of this.foes()) {
      const R = a.kind === 'cannon' ? 0.95 : 0.42, H = a.kind === 'cannon' ? 1.2 : 1.86, along = (a.x - r.x) * r.dx + (a.z - r.z) * r.dz, flat = r.dx * r.dx + r.dz * r.dz, q = along / flat; if (q < 0 || q > t) continue;
      const off = hypot(r.x + r.dx * q - a.x, r.z + r.dz * q - a.z), y = r.y + r.dy * q; if (off < R && y > 0 && y < H) { t = q; hit = a; head = a.kind !== 'cannon' && y > 1.55; }
    }
    return { t, a: hit, head, into: hit ? (hit.kind === 'cannon' ? 'metal' : 'flesh') : t < max ? 'wall' : 'air' };
  }
  private shoot(auto: boolean) {
    const r = this.ray(auto ? (this.aim > 0.45 ? 0.012 : 0.038) : 0), c = this.cast(r, auto ? ASSAULT.range : 90), h = this.hero;
    const to: [number, number, number] = [r.x + r.dx * c.t, r.y + r.dy * c.t, r.z + r.dz * c.t];
    this.sfx.push({ type: 'shot', at: [h.x, 1.45, h.z], to, big: !auto, auto, into: c.into, left: auto ? this.mag : undefined });
    if (!auto) this.sfx.push({ type: 'reload' });
    if (c.a) this.damage(c.a, auto ? (c.head ? ASSAULT.head : ASSAULT.damage) : c.head ? 150 : 72, h, false, { at: to, dir: [r.dx, r.dy, r.dz], head: c.head });
  }

  private blow() {
    this.hornRest = REST.horn; this.blown = this.time; this.sfx.push({ type: 'horn' });
    const live = this.actors.filter((a) => a.kind === 'ally' && a.hp > 0), h = this.hero;
    for (const a of live) a.hp = a.max;
    const s = sin(h.yaw), c = cos(h.yaw);
    for (let i = live.length; i < 4; i++) { const a = this.add('ally', 'warrior', h.x + s * 5 + c * (i - 1.5) * 1.7, h.z + c * 5 - s * (i - 1.5) * 1.7, i === 3 ? 'assault' : 'ada'); a.yaw = h.yaw; }
    this.toast = live.length ? 'Your warriors rally' : 'Benin warriors answer the horn';
    if (this.current?.type === 'horn') this.next();
  }

  private cleave(from: Actor, dmg: number, reach: number, arc: number, hero: boolean, strike?: Strike) {
    let hits = 0; const mine = hero || from.kind === 'ally';
    for (const a of this.actors) {
      if (a === from || a.hp <= 0 || a.kind === 'npc' || mine !== this.hostile(a)) continue;
      const d = hypot(a.x - from.x, a.z - from.z), R = a.kind === 'cannon' ? 1 : 0;
      if (d > reach + R || (d > 0.7 && Math.abs(wrap(facing(a.x - from.x, a.z - from.z) - from.yaw)) > arc)) continue;
      this.damage(a, dmg, from, false, undefined, strike); if (++hits >= (hero ? 4 : 1)) break;
    }
    if (hits) { this.sfx.push({ type: 'hit', at: [from.x, 1.2, from.z], big: !!strike && (strike.kind === 'cleave' || strike.kind === 'heavy'), kind: strike?.kind }); this.sfx.push({ type: 'spark', at: [from.x - sin(from.yaw) * 1.1, 1.15, from.z - cos(from.yaw) * 1.1], big: !!strike && strike.kind !== 'slash' }); }
    return hits;
  }

  damage(a: Actor, n: number, from?: Actor, ball = false, shot?: { at: [number, number, number]; dir: [number, number, number]; head: boolean }, strike?: Strike) {
    if (a.hp <= 0) return;
    if (a === this.hero) { if (this.dodge > DODGE_TIME - DODGE_IFRAME || this.chapter.ghost || (ball && this.vanish)) return; this.safe = 0; this.sfx.push({ type: 'hurt' }); if (a.act !== 'swing') { a.act = 'hit'; a.t = 0; } }
    else if (a.kind !== 'cannon') {
      const knock = strike ? strike.knock : 0.4, stagger = strike ? strike.stagger : a.kind === 'champion' ? 0.3 : 0.45;
      if (from) { const d = hypot(a.x - from.x, a.z - from.z) || 1; const k = (a.kind === 'champion' ? 0.35 : 1) * knock; a.x += ((a.x - from.x) / d) * k; a.z += ((a.z - from.z) / d) * k; a.vx += ((a.x - from.x) / d) * knock * 2.2; a.vz += ((a.z - from.z) / d) * knock * 2.2; }
      if (a.kind !== 'champion' || n > 40 || (strike && (strike.kind === 'cleave' || strike.kind === 'heavy'))) { a.act = 'hit'; a.t = 0; a.cool = Math.max(a.cool, stagger); }
    } else this.sfx.push({ type: 'clang', at: [a.x, 0.8, a.z] });
    a.hp -= n;
    if (from && a.kind !== 'cannon') {
      const dx = a.x - from.x, dz = a.z - from.z, l = hypot(dx, dz) || 1;
      this.sfx.push({ type: 'wound', at: shot?.at ?? [a.x, 1.28, a.z], wound: { id: a.id, dir: shot?.dir ?? [dx / l, 0, dz / l], blade: !ball && !shot, head: !!shot?.head, power: n, killed: a.hp <= 0 } });
    }
    if (a.hp > 0) return;
    a.hp = 0; a.act = 'dead'; a.t = 0; a.vx = a.vz = 0; if (this.boss === a) this.boss = null;
    const pay = this.hostile(a) ? killCowries(a.kind, this.replay, this.killCowries) : 0;
    this.sfx.push({ type: a.kind === 'cannon' ? 'boom' : 'fall', at: [a.x, 0.8, a.z], pay });
    if (a === this.hero) { this.fallen = true; this.falls++; } else if (this.hostile(a)) { this.kills++; this.killCowries += pay; }
  }

  private target(a: Actor): Actor | null {
    let best: Actor | null = null, score = Infinity;
    for (const b of this.actors) {
      if (b.hp <= 0 || b.kind === 'npc' || b === a) continue;
      if (a.kind === 'ally' ? !this.hostile(b) : this.hostile(b)) continue;
      const d = hypot(b.x - a.x, b.z - a.z); if (b === this.hero && this.vanish && d > 2) continue;
      const s = d * (b === this.hero ? 0.8 : 1) * (b.kind === 'cannon' ? 1.6 : 1) + (b.id % 3) * 0.6; if (s < score) { score = s; best = b; }
    }
    return best;
  }

  private think(a: Actor, dt: number) {
    a.t += dt; a.cool = Math.max(0, a.cool - dt);
    if (a.act === 'dead') return;
    if (this.pause && this.hostile(a) && (a.act === 'wind' || a.act === 'aim' || a.act === 'fire')) { a.act = 'idle'; a.tell = 0; a.burst = 0; }
    const foe = this.target(a), gun = a.weapon === 'rifle' || a.weapon === 'assault', stop = () => { const k = Math.min(1, dt * 9); a.vx -= a.vx * k; a.vz -= a.vz * k; };
    const walk = (x: number, z: number, v: number) => { const [ux, uz] = this.paths.steer(a.x, a.z, x, z), k = Math.min(1, dt * 7); a.vx += (ux * v - a.vx) * k; a.vz += (uz * v - a.vz) * k; a.x += a.vx * dt; a.z += a.vz * dt; slide(this.map, a, 0.38); };
    const look = (x: number, z: number, k = 9) => { a.yaw += wrap(facing(x - a.x, z - a.z) - a.yaw) * Math.min(1, dt * k); };
    if (a.kind === 'cannon') {
      if (!foe) return; look(foe.x, foe.z, 0.8);
      if (a.cool === 0 && !this.pause) { a.cool = 6 + this.rnd() * 2; const e = this.rnd() * 1.6, q = this.rnd() * 6.3, T = 1.9; this.shells.push({ x: foe.x + foe.vx * 0.7 + cos(q) * e, z: foe.z + foe.vz * 0.7 + sin(q) * e, t: T, total: T, from: [a.x, a.z] }); a.act = 'fire'; a.t = 0; this.sfx.push({ type: 'cannon', at: [a.x, 1, a.z] }); }
      return;
    }
    if (a.act === 'hit') { stop(); if (a.t > (a.kind === 'champion' ? 0.34 : 0.48)) a.act = 'idle'; return; }
    if (a.act === 'wind') {
      stop(); a.tell = Math.min(1, a.t / (a.kind === 'champion' ? 0.72 : a.kind === 'ally' ? 0.22 : 0.46));
      if (foe) look(foe.x, foe.z, 11);
      if (a.t >= (a.kind === 'champion' ? 0.72 : a.kind === 'ally' ? 0.22 : 0.46)) { a.act = 'swing'; a.t = 0; a.struck = false; a.tell = 1; }
      return;
    }
    if (a.act === 'swing') {
      stop(); const hitAt = a.kind === 'champion' ? 0.38 : a.kind === 'ally' ? 0.26 : 0.32; if (foe && a.t < hitAt * 0.8) look(foe.x, foe.z);
      if (!a.struck && a.t >= hitAt) { a.struck = true; this.sfx.push({ type: 'swing', at: [a.x, 1.2, a.z] }); this.cleave(a, a.kind === 'champion' ? 22 : a.kind === 'ally' ? 22 : 11, a.kind === 'champion' ? 2.7 : 2.2, 0.9, false); }
      if (a.t > hitAt + 0.42) { a.act = 'idle'; a.tell = 0; a.cool = a.kind === 'champion' ? 0.7 + this.rnd() * 0.7 : a.kind === 'ally' ? 0.7 + this.rnd() * 0.8 : 1.05 + this.rnd() * 1.2; }
      return;
    }
    if (a.act === 'fire') {
      stop(); if (!foe) a.burst = 0;
      if (a.weapon === 'assault' && a.burst > 0 && foe && a.t >= ASSAULT.interval) { a.t = 0; a.burst--; this.allyShot(a, foe); }
      if (a.t > (a.weapon === 'assault' ? 0.12 : 0.55) && a.burst <= 0) a.act = 'idle';
      return;
    }
    if (!foe) { if (a.kind === 'ally') { const h = this.hero, d = hypot(h.x - a.x, h.z - a.z); if (d > 3.5 + (a.id % 4)) walk(h.x, h.z, d > 8 ? 5.4 : 3.2); else stop(); } else stop(); return; }
    const d = hypot(foe.x - a.x, foe.z - a.z);
    if (a.act === 'aim') {
      stop(); look(foe.x, foe.z, 12);
      if (this.pause && this.hostile(a)) { a.act = 'idle'; return; }
      if (a.t < (a.kind === 'ally' ? (a.weapon === 'assault' ? 0.45 : 0.8) : a.kind === 'officer' ? 0.85 : 1.15)) return;
      a.act = 'fire'; a.t = 0; a.cool = a.weapon === 'assault' ? 1.15 + this.rnd() * 0.7 : a.kind === 'officer' ? 1.5 : 2.4 + this.rnd() * 1.6;
      a.burst = a.weapon === 'assault' ? 2 : 0;
      this.allyShot(a, foe);
      return;
    }
    if (gun && d > 2.4) {
      const range = a.kind === 'ally' ? 20 : 15 + (a.id % 4) * 1.5, seen = d < 30 && clear(this.map, a.x, a.z, foe.x, foe.z) >= 1;
      if (d > range || !seen) { walk(foe.x, foe.z, 2.5); look(a.x + a.vx, a.z + a.vz); return; }
      look(foe.x, foe.z); stop();
      const aiming = this.actors.filter((b) => b.act === 'aim' && this.hostile(b) === this.hostile(a)).length;
      if (a.cool === 0 && aiming < 4 && !(this.pause && this.hostile(a))) { a.act = 'aim'; a.t = 0; }
      return;
    }
    const reach = a.kind === 'champion' ? 2.1 : 1.65;
    if (d > reach) {
      // Only two press the player at once; the rest circle.
      const press = foe !== this.hero || this.actors.filter((b) => b !== a && this.hostile(b) && b.hp > 0 && b.weapon === 'ada' && hypot(b.x - foe.x, b.z - foe.z) < d).length < 2;
      if (press || d > 5) walk(foe.x, foe.z, a.kind === 'ally' ? 5.1 : d > 9 ? 4.6 : a.kind === 'champion' ? 2.8 : 3.2); else { const q = a.id % 2 ? 1 : -1, ux = (foe.x - a.x) / d, uz = (foe.z - a.z) / d; a.vx += (-uz * q * 1.35 - a.vx) * Math.min(1, dt * 6); a.vz += (ux * q * 1.35 - a.vz) * Math.min(1, dt * 6); a.x += a.vx * dt; a.z += a.vz * dt; slide(this.map, a, 0.38); }
      look(foe.x, foe.z); return;
    }
    stop(); look(foe.x, foe.z);
    if (a.cool === 0) { a.act = 'wind'; a.t = 0; a.struck = false; a.tell = 0; this.sfx.push({ type: 'windup', at: [a.x, 1.3, a.z] }); }
  }

  private allyShot(a: Actor, foe: Actor) {
    const d = hypot(foe.x - a.x, foe.z - a.z), open = clear(this.map, a.x, a.z, foe.x, foe.z) >= 1, run = hypot(foe.vx, foe.vz);
    const p = open ? Math.max(0.12, (a.weapon === 'assault' ? 0.7 : 0.78) - run * 0.1 - d * 0.012) : 0, hit = this.rnd() < p, miss = hit ? 0 : 0.7 + this.rnd();
    this.sfx.push({ type: 'shot', at: [a.x - sin(a.yaw) * 0.9, 1.42, a.z - cos(a.yaw) * 0.9], to: [foe.x + cos(a.yaw) * miss, 1.25, foe.z - sin(a.yaw) * miss], auto: a.weapon === 'assault', into: hit ? 'flesh' : 'air', near: !hit && foe === this.hero });
    if (hit) this.damage(foe, a.kind === 'ally' ? (a.weapon === 'assault' ? 11 : 26) : 13, a, true);
  }

  /** Keep bodies apart. */
  private crowd() {
    const l = this.actors.filter((a) => a.hp > 0 && a.kind !== 'npc');
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j], dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 0.01, min = a.kind === 'cannon' || b.kind === 'cannon' ? 1.4 : 0.85; if (d >= min || (this.dodge && (a === this.hero || b === this.hero))) continue;
      const k = (min - d) / d / 2, A = a.kind === 'cannon' ? 0 : a === this.hero ? 0.3 : 1, B = b.kind === 'cannon' ? 0 : b === this.hero ? 0.3 : 1; a.x -= dx * k * A; a.z -= dz * k * A; b.x += dx * k * B; b.z += dz * k * B;
    }
  }

  private missiles(dt: number) {
    for (const s of this.shells) if ((s.t -= dt) <= 0) {
      this.sfx.push({ type: 'boom', at: [s.x, 0.4, s.z], big: true });
      for (const a of [...this.actors]) { if (a.hp <= 0 || this.hostile(a) || a.kind === 'npc') continue; const d = hypot(a.x - s.x, a.z - s.z); if (d < 3.1) this.damage(a, 38 * (1 - d / 4.5), undefined, true); }
    }
    this.shells = this.shells.filter((s) => s.t > 0);
  }

  private progress(dt: number, i: Input) {
    const b = this.current, h = this.hero; this.prompt = null;
    if (!b || this.fallen) return;
    const use = i.press.includes('use');
    const cache = this.caches.filter((c) => hypot(c.at[0] - h.x, c.at[1] - h.z) < 2.2).sort((p, q) => hypot(p.at[0] - h.x, p.at[1] - h.z) - hypot(q.at[0] - h.x, q.at[1] - h.z))[0];
    if (b.type === 'go' && hypot(h.x - b.to[0], h.z - b.to[1]) < (b.r ?? 3)) { this.sfx.push({ type: 'pickup' }); this.next(); }
    else if (b.type === 'talk') { const n = this.npc(b.who); if (n && hypot(n.x - h.x, n.z - h.z) < 2.6) { this.prompt = { id: n.tag!, label: `Speak with ${n.name}` }; if (use) { n.yaw = facing(h.x - n.x, h.z - n.z); this.speak(b.lines, () => this.next()); } } }
    else if (b.type === 'find') {
      const it = this.items.filter((q) => hypot(q.at[0] - h.x, q.at[1] - h.z) < 2.4).sort((p, q) => hypot(p.at[0] - h.x, p.at[1] - h.z) - hypot(q.at[0] - h.x, q.at[1] - h.z))[0];
      if (it) { this.prompt = { id: it.id, label: it.label }; if (use) { this.items = this.items.filter((q) => q !== it); this.lastFind = it.id; it.done?.(this); this.sfx.push({ type: 'pickup' }); const end = () => { if (!this.items.length) this.next(); }; if (it.say) this.speak(it.say, end); else end(); } }
    }
    if (!this.prompt && cache) { this.prompt = { id: cache.id, label: 'Take the cowrie cache' }; if (use) { this.caches = this.caches.filter((c) => c !== cache); this.found.push(cache.id); this.sfx.push({ type: 'pickup', pay: CACHE_COWRIES }); } }
    if (b.type === 'fight') {
      const left = this.foes().length;
      if (this.wave < b.waves.length - 1 && left <= 1) { this.wave++; this.spawn(b.waves[this.wave]); } else if (left === 0 && this.wave >= b.waves.length - 1) { this.shells = []; this.sfx.push({ type: 'done' }); this.next(); }
    } else if (b.type === 'hold') {
      this.hold -= dt; this.spawnT -= dt;
      if (this.hold <= 0) { this.actors = this.actors.filter((a) => !this.hostile(a)); this.shells = []; this.next(); return; }
      if (this.spawnT <= 0 && this.foes().length < b.crowd) { this.spawnT = 2.2; this.spawn([{ kind: 'redcoat', at: b.from[Math.floor(this.rnd() * b.from.length)], n: 2 }]); }
    }
  }
}
