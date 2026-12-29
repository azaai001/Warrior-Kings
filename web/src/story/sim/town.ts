import { HOUSES, slide, type Vec } from './place';
import { facing, type Actor, type Line, type World } from './world';

/** Everyday work in the city. Guards use the warrior look; everyone else wears a civilian costume. */
export type Role = 'trader' | 'shopper' | 'caster' | 'carrier' | 'elder' | 'drummer' | 'guard';
export type Mood = 'bustle' | 'tense' | 'alarm' | 'home';
export type Phase = 'work' | 'walk' | 'pause' | 'talk' | 'greet' | 'yield' | 'flee' | 'shelter' | 'rally' | 'respect';

export interface Folk {
  id: number; role: Role; look: string; name: string; home: Vec; dest: Vec; route: Vec[]; leg: number;
  phase: Phase; phaseT: number; dwell: number; pace: number; partner: number; quiet: number; gesture: number;
  support: boolean; shelter: Vec; said: number;
}

const FOLK = (tag?: string) => !!tag?.startsWith('folk-');
export const isFolk = (a: Actor) => FOLK(a.tag);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/** Doorways face the street, so a citizen can stand just outside without entering the house. */
const DOORS: Vec[] = HOUSES.map((h) => {
  const s = Math.sign(h.x) || 1;
  return [h.x - s * (h.w / 2 + 1.15), h.z] as Vec;
});

interface Seat { role: Role; look: string; name: string; at: Vec; yaw: number; route?: Vec[]; partner?: number; weapon?: 'ada' | 'none' }

/** Fixed posts and walking routes. Partners are indices into this list. */
const SEATS: Seat[] = [
  { role: 'trader', look: 'marketer', name: 'A market trader', at: [11.2, 6.7], yaw: Math.PI, partner: 2 },
  { role: 'trader', look: 'buyer', name: 'A cloth trader', at: [-12.1, 6.8], yaw: Math.PI, partner: 3 },
  { role: 'shopper', look: 'buyer', name: 'A shopper', at: [16.6, 9.6], yaw: -1.2, route: [[16.6, 9.6], [19.6, 7.6], [16.4, 13.6], [9.4, 9.2]] },
  { role: 'shopper', look: 'folk', name: 'A shopper', at: [-15.4, 8.4], yaw: 0.8, route: [[-15.4, 8.4], [-18.6, 7.2], [-15.2, 13.2], [-9.4, 8.8]] },
  { role: 'caster', look: 'smithy', name: 'A bronze caster', at: [-20.2, -13.1], yaw: 1.4, partner: 5 },
  { role: 'caster', look: 'smithy', name: 'A guild apprentice', at: [-20.6, -14.6], yaw: -1.6, partner: 4 },
  { role: 'carrier', look: 'porter', name: 'A water carrier', at: [2.3, 32], yaw: 0, route: [[2.3, 34], [2.4, 18], [2.2, 4], [2.1, -12], [2.0, -24], [2.2, -8], [2.4, 10], [2.3, 26]] },
  { role: 'carrier', look: 'porter', name: 'A goods carrier', at: [-2.4, -18], yaw: Math.PI, route: [[-2.4, -22], [-2.3, -6], [-2.2, 8], [-2.4, 22], [-2.3, 33], [-2.2, 16], [-2.3, 0]] },
  { role: 'carrier', look: 'porter', name: 'A market porter', at: [8.1, 2.4], yaw: 0.4, route: [[8.1, 2.2], [8.4, 14.2], [21.2, 14.4], [21.0, 2.6], [14.5, 1.6]] },
  { role: 'elder', look: 'elderfolk', name: 'An elder', at: [-3.4, -37.6], yaw: 0.6, partner: 10 },
  { role: 'elder', look: 'elderfolk', name: 'An elder', at: [-1.5, -36.8], yaw: -2.4, partner: 9 },
  { role: 'drummer', look: 'drummer', name: 'A drummer', at: [6.4, 0.6], yaw: -0.4 },
  { role: 'guard', look: 'warrior', name: 'A gate guard', at: [-2.5, 34.2], yaw: 0, route: [[-2.5, 33.2], [-2.4, 37.4], [2.4, 37.2], [2.5, 33.4]], weapon: 'ada' },
  { role: 'guard', look: 'warrior', name: 'A palace guard', at: [5.6, -36.2], yaw: Math.PI, route: [[5.8, -35.4], [6.2, -43.5], [-6.0, -43.2], [-5.6, -35.6]], weapon: 'ada' },
  { role: 'elder', look: 'elderfolk', name: 'A citizen', at: [4.6, 9.4], yaw: 2.2, partner: 15 },
  { role: 'shopper', look: 'folk', name: 'A citizen', at: [6.2, 10.2], yaw: -1.1, partner: 14 },
];

export const FOLK_ROLES: Role[] = ['trader', 'shopper', 'caster', 'carrier', 'elder', 'drummer', 'guard'];
const VOICE: Record<Role, string> = { trader: 'trader', shopper: 'shopper', caster: 'caster', carrier: 'carrier', elder: 'elder', drummer: 'drummer', guard: 'guard' };

function heroVoice(w: World) {
  if (w.hero.name === 'Oba Ewuare') return 'ewuare';
  return ({ return: 'ogun', conqueror: 'ozolua', mother: 'esigie', refusal: 'asoro', invasion: 'asoro', taken: 'ologbosere', title: 'asoro' } as Record<string, string>)[w.chapter.id] ?? 'asoro';
}

export function moodOf(w: World): Mood {
  if (w.flags.home) return 'home';
  if (w.chapter.id === 'refusal') return 'tense';
  if (w.chapter.id === 'invasion' || (w.chapter.id === 'taken' && !w.flags.home) || w.sky === 'fire' || w.sky === 'storm') return 'alarm';
  return 'bustle';
}

function nearestDoor(x: number, z: number): Vec {
  let best = DOORS[0], score = Infinity;
  for (const d of DOORS) { const s = dist(x, z, d[0], d[1]); if (s < score) { score = s; best = d; } }
  return best;
}

/** Lines stay short. The conversations are imagined; the places, guilds and stakes follow the kingdom's history. */
export function linesFor(w: World, f: Pick<Folk, 'role' | 'support'>, mood: Mood): Line[] {
  const who = VOICE[f.role], hero = heroVoice(w), id = w.chapter.id;
  const say = (text: string, reply?: string): Line[] => reply ? [[who, text], [hero, reply]] : [[who, text]];
  if (mood === 'home') return say(f.role === 'elder' ? 'Some of the heads are home. Not all. Stand quiet a moment: the altar knows the difference.' : 'They carried the bronzes out in crates. Today one of them is carried back.');
  if (mood === 'alarm') {
    if (f.role === 'guard') return say('Keep off the open road. The soldiers have guns, and the cannon reaches further than any rifle.', 'Then we hold them where the road narrows.');
    if (f.support || f.role === 'carrier') return say('I can take water and cartridges to the wall. Tell me where you want them.', 'Stay behind the defenders. Do not stand in the street.');
    if (id === 'taken') return say('They are packing the palace heads into crates. If you can carry any out, carry them.');
    return say('The children are inside. We are taking the jars in too. If you have the horn, the warriors will hear it.');
  }
  if (mood === 'tense') {
    if (f.role === 'elder') return say('A white officer came with paper. Paper is not a toll, and it is not a friend.', 'The Oba has heard him. Benin will answer for itself.');
    if (f.role === 'trader') return say('Palm oil sits in the jars. Until the Oba speaks, none of it leaves for the coast.');
    if (f.role === 'guard') return say('His soldiers stay at the gate. That was the word from the palace.');
    if (f.role === 'drummer') return say('We keep the bell quiet today. People are listening for what the Oba decides.');
    return say('The neighbours signed. We have heard what signing cost them. Benin has traded for three hundred years without giving up the road.');
  }
  if (id === 'return') {
    if (f.role === 'trader') return say('Pepper, cloth and palm oil. Trade is thin while the palace quarrels, but the market is still ours.');
    if (f.role === 'elder') return say('These walls were higher in Oguola’s time. Earth slips when no one orders the work.');
    if (f.role === 'caster') return say('The guild keeps the old ways. A head in bronze is a memory that does not rot.');
    if (f.role === 'carrier') return say('The jars go to the houses before dark. The gate closes when the lamps are lit.');
    if (f.role === 'guard') return say('The gate is watched. Say your business, and pass.');
    if (f.role === 'drummer') return say('The bell keeps the time. The drums answer when there is something worth answering.');
    return say('A stranger should not linger by the lamps. There are men on the roads who ask too many questions.');
  }
  if (id === 'conqueror') {
    if (f.role === 'trader') return say('The southern road has been shut for a month. If the Oba opens it, the pepper will follow him home.');
    if (f.role === 'caster') return say('Brass is coming up the river. The guild will cast it on Benin’s terms, not a stranger’s.');
    if (f.role === 'guard') return say('The Ezomo rides with the Oba. The gate stays open for them.');
    return say('Three camps on the south road, they say. The city waits to hear whose name opened it.');
  }
  if (id === 'mother') {
    if (f.role === 'trader') return say('Every stall is talking about the Igala. Queen Idia has sent for the healers.');
    if (f.role === 'carrier') return say('If the horn sounds, we go inside. The causeway is no place for water jars.');
    if (f.role === 'caster') return say('We are casting for the altar. The queen mother asked for coral, not for blades.');
    if (f.role === 'guard') return say('The palace guard is doubled. When the Oba comes to the gate, we will be there.');
    return say('Idia’s word carries. If she says the city stands, the city stands.');
  }
  return say('The street is straight from the gate to the palace. A stranger can see that this city was planned.');
}

function promptFor(f: Folk, mood: Mood) {
  if (mood === 'alarm') return f.support || f.role === 'guard' ? 'Ask for help' : 'Warn them';
  if (f.role === 'trader') return 'Greet the trader';
  if (f.role === 'shopper') return 'Greet the shopper';
  if (f.role === 'caster') return 'Watch the casting';
  if (f.role === 'carrier') return 'Help with the jar';
  if (f.role === 'elder') return mood === 'tense' ? 'Listen' : 'Speak with the elder';
  if (f.role === 'drummer') return 'Keep the beat';
  return 'Speak with the guard';
}

export class Town {
  folk: Folk[] = [];
  mood: Mood = 'bustle';
  private seed = 1440;
  private hornSeen = -99;
  private swingSeen = -99;
  constructor(private w: World) { this.spawn(); }
  private rnd = () => ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);

  private spawn() {
    this.folk = [];
    const home = this.w.flags.home;
    const seats = home ? SEATS.filter((s) => s.role === 'elder' || s.role === 'guard' || s.role === 'drummer').slice(0, 6) : SEATS;
    seats.forEach((s, i) => {
      const at = home ? ([-4.5 + (i % 3) * 3.2, -44.2 - Math.floor(i / 3) * 1.6] as Vec) : s.at;
      const a = this.w.add('npc', home && s.role === 'guard' ? 'elderfolk' : s.look, at[0], at[1], home ? 'none' : (s.weapon ?? 'none'));
      a.tag = `folk-${i}`; a.name = s.name; a.yaw = home ? 0 : s.yaw; a.gesture = 0; slide(this.w.map, a, 0.32);
      const route = (home ? [at] : (s.route ?? [s.at])).map((p) => [...p] as Vec);
      this.folk.push({
        id: a.id, role: s.role, look: a.look, name: s.name, home: [...at] as Vec, dest: [...route[0]] as Vec, route, leg: 0,
        phase: s.route && !home ? 'walk' : 'work', phaseT: 0, dwell: 1.2 + this.rnd() * 2.4, pace: 0.82 + this.rnd() * 0.38,
        partner: home ? -1 : (s.partner ?? -1), quiet: 0, gesture: 0, support: false, shelter: [0, 0], said: 0,
      });
    });
    this.assignShelters();
  }

  /** Spread people across doorways so a whole street does not queue on one door. */
  private assignShelters() {
    const used = new Map<string, number>();
    for (const f of this.folk) {
      let best = DOORS[0], score = Infinity, key = '';
      for (const d of DOORS) {
        const k = `${d[0].toFixed(1)},${d[1].toFixed(1)}`, crowd = used.get(k) ?? 0, s = dist(f.home[0], f.home[1], d[0], d[1]) + crowd * 8;
        if (s < score) { score = s; best = d; key = k; }
      }
      const n = used.get(key) ?? 0; used.set(key, n + 1);
      const ang = n * 2.2 + f.id;
      f.shelter = [best[0] + Math.cos(ang) * (0.55 + n * 0.45), best[1] + Math.sin(ang) * (0.4 + n * 0.35)];
    }
  }

  private actor(f: Folk | undefined) { return f ? this.w.actors.find((a) => a.id === f.id) : undefined; }

  update(dt: number, press: string[]) {
    if (this.w.chapter.room || this.w.chapter.ghost) return;
    if (!this.folk.length || this.folk.some((f) => !this.actor(f))) { this.w.actors = this.w.actors.filter((a) => !isFolk(a)); this.spawn(); }
    this.mood = moodOf(this.w);
    if (this.w.sfx.some((s) => s.type === 'horn')) this.hornSeen = this.w.time;
    if (this.w.hero.act === 'swing') this.swingSeen = this.w.time;
    const h = this.w.hero, speed = Math.hypot(h.vx, h.vz);
    for (const f of this.folk) {
      const a = this.actor(f); if (!a) continue;
      a.t += dt; f.phaseT += dt; f.quiet = Math.max(0, f.quiet - dt); f.gesture = Math.max(0, f.gesture - dt * 0.7);
      const nearFoe = this.w.foes().some((e) => dist(e.x, e.z, a.x, a.z) < 26);
      const alarmed = this.mood === 'alarm' || nearFoe;
      if (alarmed) this.alarm(f, a, dt);
      else this.live(f, a, dt);
      this.notice(f, a, dt, speed);
      a.gesture = f.gesture;
      a.x += a.vx * dt; a.z += a.vz * dt; slide(this.w.map, a, 0.32);
    }
    this.separate();
    this.clearMarks();
    this.offer(press);
  }

  /** Daily work: varied pace, pauses, and short turns between tasks. */
  private live(f: Folk, a: Actor, dt: number) {
    const tense = this.mood === 'tense', home = this.mood === 'home';
    const rushing = Math.hypot(this.w.hero.vx, this.w.hero.vz) > 5.2 && dist(a.x, a.z, this.w.hero.x, this.w.hero.z) < 3.8;
    if (!rushing && (f.phase === 'yield' || f.phase === 'greet' || f.phase === 'respect')) {
      if (f.phaseT > (f.phase === 'yield' ? 0.85 : 1.6 + (f.id % 5) * 0.18)) this.resume(f);
      else { this.brake(a, dt); if (f.phase !== 'yield') this.look(a, this.w.hero.x, this.w.hero.z, dt, 5); return; }
    }
    if (f.phase === 'talk' || f.phase === 'pause' || f.phase === 'work') {
      this.brake(a, dt);
      const mate = f.partner >= 0 ? this.actor(this.folk[f.partner]) : null;
      if (mate && (f.phase === 'talk' || f.role === 'elder' || f.role === 'caster' || f.route.length < 2 || tense)) this.look(a, mate.x, mate.z, dt, 2.4);
      else if (f.role === 'trader') this.look(a, f.home[0], f.home[1] - 1.4, dt, 1.6);
      else if (f.role === 'drummer') { a.yaw += Math.sin(this.w.time * (0.7 + (f.id % 3) * 0.15) + f.id) * dt * 0.35; f.gesture = 0.55 + 0.35 * Math.sin(this.w.time * 3.1 + f.id); }
      else if (f.role === 'caster') f.gesture = 0.4 + 0.3 * Math.sin(this.w.time * 2.2 + f.id * 0.7);
      if (f.phaseT > f.dwell) this.nextTask(f, tense || home);
      return;
    }
    const [tx, tz] = f.dest, d = dist(a.x, a.z, tx, tz);
    if (d < 0.45) { a.vx = a.vz = 0; f.phase = f.role === 'shopper' || f.role === 'carrier' || f.role === 'guard' ? 'pause' : 'work'; f.phaseT = 0; f.dwell = (tense ? 3.4 : 1.1) + this.rnd() * (tense ? 3.2 : 2.6); return; }
    const pace = (f.role === 'carrier' ? 1.15 : f.role === 'guard' ? 1.35 : 1.45) * f.pace * (tense ? 0.72 : 1) * (0.88 + 0.12 * Math.sin(this.w.time * 0.63 + f.id));
    this.walk(a, tx, tz, pace, dt);
  }

  private nextTask(f: Folk, still: boolean) {
    f.phaseT = 0;
    if (still || f.route.length < 2 || f.role === 'elder' || f.role === 'trader' || f.role === 'caster' || f.role === 'drummer') {
      // Stay at the post, but shift stance and who they face so the group does not freeze.
      const side = (this.rnd() - 0.5) * (f.role === 'trader' ? 0.7 : 0.45);
      f.dest = [f.home[0] + side, f.home[1] + (this.rnd() - 0.5) * 0.4];
      f.phase = dist(this.actor(f)!.x, this.actor(f)!.z, f.dest[0], f.dest[1]) > 0.35 ? 'walk' : (f.partner >= 0 && this.rnd() > 0.35 ? 'talk' : 'work');
      f.dwell = 2.2 + this.rnd() * 3.4;
      if (f.phase !== 'walk') f.gesture = 0.35 + this.rnd() * 0.4;
      return;
    }
    f.leg = (f.leg + 1) % f.route.length;
    // Now and then a carrier or shopper stops short of the next post, as people do.
    if (this.rnd() < 0.22) { f.phase = 'pause'; f.dwell = 0.8 + this.rnd() * 1.8; f.dest = [this.actor(f)!.x, this.actor(f)!.z]; return; }
    f.dest = [...f.route[f.leg]] as Vec; f.phase = 'walk';
  }

  private resume(f: Folk) { f.phase = f.route.length > 1 && f.role !== 'elder' && f.role !== 'trader' ? 'walk' : 'work'; f.phaseT = 0; f.dwell = 1 + this.rnd() * 1.6; }

  private alarm(f: Folk, a: Actor, dt: number) {
    const h = this.w.hero, foe = this.w.foes().sort((p, q) => dist(p.x, p.z, a.x, a.z) - dist(q.x, q.z, a.x, a.z))[0];
    const helper = f.role === 'guard' || f.support;
    if (helper && foe) {
      // Stay behind the defender, off the firing line, and never walk into the fight.
      const bx = h.x + (a.x >= h.x ? 5.4 : -5.4), bz = h.z + (foe.z > h.z ? -8 : 8);
      f.phase = 'rally'; f.dest = [bx, bz];
      if (dist(a.x, a.z, bx, bz) > 1.2 && dist(a.x, a.z, foe.x, foe.z) > 7) this.walk(a, bx, bz, 2.6 * f.pace, dt);
      else { this.brake(a, dt); this.look(a, foe.x, foe.z, dt, 4); }
      return;
    }
    const door = f.shelter, threat = foe ? dist(a.x, a.z, foe.x, foe.z) : 99;
    if (dist(a.x, a.z, door[0], door[1]) > 1.1 || threat < 8) {
      f.phase = 'flee';
      const away = threat < 8 && foe ? [a.x + (a.x - foe.x), a.z + (a.z - foe.z)] as Vec : door;
      this.walk(a, away[0], away[1], 3.5 + f.pace, dt);
    } else { f.phase = 'shelter'; this.brake(a, dt); if (foe) this.look(a, foe.x, foe.z, dt, 2); }
  }

  private notice(f: Folk, a: Actor, dt: number, speed: number) {
    const h = this.w.hero, d = dist(a.x, a.z, h.x, h.z);
    if (this.w.time - this.hornSeen < 2.4 && d < 32) {
      this.look(a, h.x, h.z, dt, 4); f.gesture = Math.max(f.gesture, 0.55);
      if (this.mood === 'alarm' && f.role === 'carrier' && this.folk.filter((q) => q.support).length < 2) f.support = true;
    }
    if (f.phase === 'flee' || f.phase === 'shelter' || f.phase === 'rally') return;
    const closing = d < 3.8 && speed > 5.2 && ((a.x - h.x) * h.vx + (a.z - h.z) * h.vz) > 0;
    if (closing) {
      if (f.phase !== 'yield') {
        const side = Math.sign((a.x - h.x) * h.vz - (a.z - h.z) * h.vx) || (a.id % 2 ? 1 : -1), len = speed || 1;
        f.dest = [a.x + (-h.vz / len) * side * 1.9, a.z + (h.vx / len) * side * 1.9];
        f.phase = 'yield'; f.phaseT = 0;
      }
      this.walk(a, f.dest[0], f.dest[1], 3.6, dt); return;
    }
    if (f.phase === 'yield') { this.walk(a, f.dest[0], f.dest[1], 2.8, dt); return; }
    const honour = this.w.gear.mask !== 'none' || h.weapon === 'eben';
    if (honour && d < 6.2 && f.phase !== 'respect' && f.quiet <= 0) { f.phase = 'respect'; f.phaseT = 0; f.gesture = 0.8; if (d < 2.4) { f.dest = [a.x + (a.x - h.x) * 0.4, a.z + (a.z - h.z) * 0.4]; } return; }
    if (this.w.time - this.swingSeen < 0.7 && d < 6.5 && f.role !== 'guard') {
      const away = d > 0.05 ? 1 / d : 0;
      f.phase = 'yield'; f.phaseT = 0; f.dest = [a.x + (away ? (a.x - h.x) * away : 1) * 1.4, a.z + (away ? (a.z - h.z) * away : 0) * 1.4]; return;
    }
    if (d < 4.1 && speed < 4.6 && f.phase !== 'greet' && f.quiet <= 0 && this.mood !== 'alarm') {
      f.phase = 'greet'; f.phaseT = 0; f.gesture = 0.65; this.look(a, h.x, h.z, dt, 6);
    }
  }

  private offer(press: string[]) {
    const w = this.w, h = w.hero;
    if (w.prompt || w.talking || w.fallen || w.foes().some((e) => dist(e.x, e.z, h.x, h.z) < 14)) return;
    if (Math.hypot(h.vx, h.vz) > 5.4) return;
    let best: Folk | null = null, near = 2.35;
    for (const f of this.folk) {
      const a = this.actor(f); if (!a || f.quiet > 0 || f.phase === 'flee') continue;
      const d = dist(a.x, a.z, h.x, h.z); if (d < near) { near = d; best = f; }
    }
    if (!best) return;
    const a = this.actor(best)!;
    w.prompt = { id: a.tag!, label: promptFor(best, this.mood) };
    if (!press.includes('use')) return;
    a.yaw = facing(h.x - a.x, h.z - a.z); best.quiet = 14; best.said++; best.phase = 'greet'; best.phaseT = 0;
    if (this.mood === 'alarm' && (best.role === 'carrier' || best.role === 'guard')) best.support = true;
    const lines = linesFor(w, best, this.mood);
    if (best.role === 'carrier' && this.mood === 'bustle') w.toast = 'The carrier steadies the jar and nods.';
    else if (best.role === 'drummer' && this.mood !== 'alarm') w.toast = 'You clap the bell pattern. The drummer answers.';
    else if (best.role === 'caster') w.toast = 'The wax is gone. The brass holds the shape.';
    else if (this.mood === 'alarm' && best.support) w.toast = 'Citizens carry water and cartridges toward the defenders.';
    w.speakFolk(a, lines);
  }

  private walk(a: Actor, x: number, z: number, v: number, dt: number) {
    const [ux, uz] = this.w.paths.steer(a.x, a.z, x, z), k = Math.min(1, dt * 6);
    a.vx += (ux * v - a.vx) * k; a.vz += (uz * v - a.vz) * k; this.look(a, a.x + a.vx, a.z + a.vz, dt, 7);
  }
  private brake(a: Actor, dt: number) { const k = Math.min(1, dt * 8); a.vx -= a.vx * k; a.vz -= a.vz * k; }
  private look(a: Actor, x: number, z: number, dt: number, rate: number) { a.yaw += wrap(facing(x - a.x, z - a.z) - a.yaw) * Math.min(1, dt * rate); }

  /** Citizens give way to the player and to the story cast, and never lean on a wall. */
  private separate() {
    const folk = this.folk.map((f) => this.actor(f)).filter((a): a is Actor => !!a);
    const others = this.w.actors.filter((a) => a.hp > 0 && !isFolk(a));
    for (let i = 0; i < folk.length; i++) {
      const a = folk[i];
      for (let j = i + 1; j < folk.length; j++) this.apart(a, folk[j], 0.78, 1, 1);
      for (const b of others) this.apart(a, b, b.kind === 'hero' ? 0.95 : 0.8, 1, 0);
      slide(this.w.map, a, 0.32);
    }
  }
  private apart(a: Actor, b: Actor, min: number, moveA: number, moveB: number) {
    let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d >= min) return;
    if (d < 0.04) { dx = Math.cos(a.id * 1.7); dz = Math.sin(a.id * 1.7); d = 1; }
    const k = (min - Math.min(d, min - 0.01)) / d; a.x -= dx * k * moveA; a.z -= dz * k * moveA; b.x += dx * k * moveB; b.z += dz * k * moveB;
  }
  private clearMarks() {
    const spots = [...this.w.marks.map((m) => m.at), ...this.w.items.map((i) => i.at)];
    for (const f of this.folk) {
      const a = this.actor(f); if (!a || f.phase === 'flee' || f.phase === 'shelter') continue;
      for (const [x, z] of spots) {
        const d = dist(a.x, a.z, x, z); if (d > 1.7 || d < 0.02) continue;
        a.x += ((a.x - x) / d) * 0.08; a.z += ((a.z - z) / d) * 0.08; slide(this.w.map, a, 0.32);
      }
    }
  }
}
