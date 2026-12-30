import level from '../world/level.json';
import { rayWorld } from './collision';
import type { Match, Player } from './match';
import { MODES } from './modes';
import { findPath } from './nav';
import { SUPPLIES } from './supplies';
import { Btn, held, type Cmd } from './player';
import { BOW, stats } from './weapons';

export interface Brain {
  path: [number, number][]; repath: number; look: number; target: number; seen: number;
  errX: number; errY: number; strafe: number; burst: number; skill: number; stuck: number; /** Only the head of the target shows. */ high: boolean; lx: number; lz: number; goal: [number, number];
}
export const newBrain = (random: () => number): Brain => ({ path: [], repath: 0, look: random() * 0.2, target: 0, seen: 0, errX: 0, errY: 0, strafe: 1, burst: 0, skill: 0.35 + random() * 0.45, stuck: 0, high: false, lx: 0, lz: 0, goal: [0, 0] });

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const canSee = (a: Player, b: Player) => shows(a, b, 0.78) || shows(a, b, 1);
/** Whether the part of `b` at `part` of eye height is in plain sight of `a`. */
function shows(a: Player, b: Player, part: number): boolean {
  const dx = b.body.x - a.body.x, dy = b.body.y + b.body.eye * part - (a.body.y + a.body.eye), dz = b.body.z - a.body.z, d = Math.hypot(dx, dy, dz) || 1e-6;
  return rayWorld(a.body.x, a.body.y + a.body.eye, a.body.z, dx / d, dy / d, dz / d, d) >= d - 0.4;
}

/** Bots play through the same Cmd interface as people, so they obey the same rules. */
export function botThink(m: Match, p: Player): Cmd {
  const b = p.brain!, me = p.body, dt = 1 / 60, w = stats(held(me, p.loadout));
  const cmd: Cmd = { seq: me.ack + 1, mx: 0, mz: 0, yaw: me.yaw, pitch: me.pitch, b: 0, vt: m.tickNo };
  b.look -= dt; b.repath -= dt; b.burst -= dt;

  if (b.look <= 0) {
    b.look = 0.12 + m.random() * 0.08;
    let best = 0, near = 45;
    for (const e of m.players) {
      if (!e.alive || !m.hostile(p, e)) continue;
      const dx = e.body.x - me.x, dz = e.body.z - me.z, d = Math.hypot(dx, dz);
      const angle = Math.abs(wrap(Math.atan2(-dx, -dz) - me.yaw));
      if (d < near && (angle < 1.2 || d < 5 || p.hurtBy.has(e.id)) && canSee(p, e)) { near = d; best = e.id; }
    }
    if (best !== b.target) b.seen = 0;
    b.target = best;
    { const e = best ? m.byId(best) : undefined; b.high = !!e && !shows(p, e, 0.78); }
    const slop = 0.075 * (1.15 - b.skill);
    b.errX = (m.random() - 0.5) * 2 * slop; b.errY = (m.random() - 0.5) * 1.4 * slop;
    if (m.random() < 0.12) b.strafe *= -1;
  }

  const kind = MODES[m.mode].kind;
  if (b.repath <= 0) {
    b.repath = 1 + m.random() * 0.8;
    b.goal = goal(m, p);
    b.path = findPath(me.x, me.z, b.goal[0], b.goal[1]);
  }

  const foe = b.target ? m.byId(b.target) : undefined;
  const melee = w.type === 'melee';
  let wx = 0, wz = 0, yaw = me.yaw, pitch = 0;
  while (b.path.length && Math.hypot(b.path[0][0] - me.x, b.path[0][1] - me.z) < 0.7) b.path.shift();
  if (b.path.length) { const [x, z] = b.path[0], l = Math.hypot(x - me.x, z - me.z) || 1; wx = (x - me.x) / l; wz = (z - me.z) / l; yaw = Math.atan2(-wx, -wz); }

  const busy = m.objectiveFor(p);
  if (foe?.alive) {
    b.seen += dt;
    const dx = foe.body.x - me.x, dz = foe.body.z - me.z, d = Math.hypot(dx, dz) || 1e-6;
    let dy = foe.body.y + foe.body.eye * (b.high ? 1 : 0.78) - (me.y + me.eye);
    if (w.type === 'bow') { const t = d / (BOW.maxSpeed * 0.95); dy += 0.5 * BOW.gravity * t * t - 0.012 * d; }
    yaw = Math.atan2(-dx, -dz) + b.errX; pitch = Math.atan2(dy, d) + b.errY;
    // Now and then a grenade, at somebody neither too near nor too far, and never onto a comrade.
    if (me.bombs > 0 && d > 8 && d < 15 && b.seen > 0.8 && m.phase === 1 && m.random() < 0.0035 && Math.abs(wrap(yaw - me.yaw)) < 0.2 && !m.players.some((q) => q !== p && q.alive && !m.hostile(p, q) && Math.hypot(q.body.x - foe.body.x, q.body.z - foe.body.z) < 6)) cmd.b |= Btn.bomb;
    const want = melee ? 1.2 : w.pellets ? 4 : w.type === 'auto' ? 9 : 15, side = b.strafe * 0.75;
    const push = d > want + 2 ? 0.8 : d < want - 3 ? -0.6 : 0;
    if (kind === 'slayer' || d < 6 || (w.pellets && d < 14)) { wx = (dx / d) * push - (dz / d) * side; wz = (dz / d) * push + (dx / d) * side; }
    const aligned = Math.abs(wrap(yaw - me.yaw)) < 0.09, reaction = 0.55 - b.skill * 0.35;
    if (melee) { if (d < 2.2) cmd.b |= Btn.fire; } else {
      if (d > 7) cmd.b |= Btn.aim;
      if (b.seen > reaction && aligned && m.phase === 1 && !(w.pellets && d > 11)) {
        if (w.type === 'auto') { if (b.burst < -0.35) b.burst = 0.35 + m.random() * 0.4; if (b.burst > 0) cmd.b |= Btn.fire; } else if (w.type === 'bow') { if (me.charge < 0.97) cmd.b |= Btn.fire; } else if (!(me.prev & Btn.fire)) cmd.b |= Btn.fire;
      } else if (w.type === 'bow' && me.charge > 0) cmd.b |= Btn.fire;
    }
    if (me.slot === 0 && me.mag[0] === 0 && d < 3.5) cmd.b |= Btn.slot2;
    if (me.slot === 1 && d > 5) cmd.b |= Btn.slot1;
  } else {
    if (busy && Math.hypot(b.goal[0] - me.x, b.goal[1] - me.z) < 1.6) { cmd.b |= Btn.use; wx = wz = 0; } else cmd.b |= Btn.sprint;
    if (me.slot === 1) cmd.b |= Btn.slot1; else if (me.mag[0] < w.magazine * 0.4) cmd.b |= Btn.reload;
  }

  // Blocked by something the grid does not know about: hop and re-plan.
  if (wx || wz) { if (Math.hypot(me.x - b.lx, me.z - b.lz) < 0.004) b.stuck += dt; else b.stuck = 0; }
  if (b.stuck > 0.4) { cmd.b |= Btn.jump; b.stuck = 0; b.repath = 0; b.strafe *= -1; }
  b.lx = me.x; b.lz = me.z;

  const turn = (foe ? 5 + b.skill * 6 : 5) * dt, dYaw = wrap(yaw - me.yaw);
  cmd.yaw = me.yaw + Math.max(-turn, Math.min(turn, dYaw));
  cmd.pitch = me.pitch + Math.max(-turn, Math.min(turn, pitch - me.pitch));
  const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw);
  cmd.mx = wx * c - wz * s; cmd.mz = -wx * s - wz * c;
  return cmd;
}

function goal(m: Match, p: Player): [number, number] {
  const jitter = () => (m.random() - 0.5) * 2;
  const kind = MODES[m.mode].kind;
  // A crate close by is worth a detour, when it holds something needed.
  if (!m.keg.site) for (let i = 0; i < SUPPLIES.length; i++) { const s = SUPPLIES[i], arms = s.kind === 'arms'; if (m.waits[i] <= 0 && Math.hypot(s.x - p.body.x, s.z - p.body.z) < (arms ? 14 : 7) && (arms ? p.body.reserve[0] < stats(p.loadout.primary).reserve * 0.4 : m.wants(p, s.kind))) return [s.x + s.face, s.z]; }
  if (kind === 'domination') {
    const open = m.points.filter((q) => q.owner !== p.team || q.progress < 1);
    const list = open.length ? open : m.points;
    const q = list.reduce((a, c) => { const cost = (n: typeof a) => Math.hypot(n.x - p.body.x, n.z - p.body.z) + ((p.id * 7 + n.id.charCodeAt(0) * 5) % 11); return cost(c) < cost(a) ? c : a; });
    return [q.x + jitter(), q.z + jitter()];
  }
  if (kind === 'search') {
    if (m.keg.site) return p.team === m.attackers ? [m.keg.x + jitter() * 4, m.keg.z + jitter() * 4] : [m.keg.x, m.keg.z];
    const site = (m.round * 3 + (p.team === m.attackers ? 0 : p.id)) % 2 ? level.sites.A : level.sites.B;
    return p.team === m.attackers ? [site[0], site[1]] : [site[0] + jitter() * 3, site[1] + jitter() * 3];
  }
  let best: Player | undefined, near = Infinity;
  for (const e of m.players) if (e.alive && m.hostile(p, e)) { const d = Math.hypot(e.body.x - p.body.x, e.body.z - p.body.z) + ((e.id * p.id) % 9); if (d < near) { near = d; best = e; } }
  return best ? [best.body.x + jitter(), best.body.z + jitter()] : [jitter() * 8, jitter() * 8];
}
