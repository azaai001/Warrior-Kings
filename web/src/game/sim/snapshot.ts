import type { Arrow, Keg, Match, MatchEvent, Player, Point } from './match';
import type { Bomb } from './grenade';
import type { Phase, Team } from './modes';
import type { Body } from './player';
import type { Loadout, WeaponId } from './weapons';

/** What other people may know about a player. Ammo and exact health stay private to their owner. */
export interface PublicPlayer {
  id: number; team: Team; side: 0 | 1; alive: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number; eye: number;
  vx: number; vz: number; stance: number; grounded: boolean;
  weapon: WeaponId; /** Wears armour that still holds. */ plate: boolean; ads: number; charge: number; swing: number; cleave: boolean; reloading: boolean;
}
export interface RosterRow { id: number; name: string; bot: boolean; team: Team; kills: number; deaths: number; assists: number; score: number }
export interface Snapshot {
  t: number;
  phase: Phase; timer: number; scores: [number, number]; round: number; attackers: Team; winner: Team | null;
  players: PublicPlayer[];
  arrows: Arrow[]; bombs: Bomb[];
  /** Seconds until each crate is full again. */
  waits: number[];
  points: Point[];
  keg: Keg;
  events: MatchEvent[];
  me: { id: number; body: Body; hp: number; armour: number; respawn: number; shield: number; use: number; can: 'plant' | 'defuse' | null; loadout: Loadout; xp: number } | null;
  roster?: RosterRow[];
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function publicState(p: Player): PublicPlayer {
  const b = p.body, l = b.slot === 0 ? p.loadout.primary : p.loadout.secondary;
  return {
    id: p.id, team: p.team, side: p.side, alive: p.alive, x: r3(b.x), y: r3(b.y), z: r3(b.z), yaw: r3(b.yaw), pitch: r3(b.pitch), eye: r3(b.eye), vx: r3(b.vx), vz: r3(b.vz),
    stance: b.stance, grounded: b.grounded, weapon: l.id, plate: p.armour > 0, ads: r3(b.ads), charge: r3(b.charge), swing: r3(b.swing), cleave: b.cleave, reloading: b.reloadT > 0,
  };
}

export const roster = (m: Match): RosterRow[] => m.players.map(({ id, name, bot, team, kills, deaths, assists, score }) => ({ id, name, bot, team, kills, deaths, assists, score }));

/** Shared part of a snapshot; `personal` adds the recipient's private state. */
export const shared = (m: Match, events: MatchEvent[]) => ({
  t: m.tickNo, phase: m.phase, timer: r3(m.timer), scores: m.scores, round: m.round, attackers: m.attackers, winner: m.winner,
  players: m.players.map(publicState), arrows: m.arrows, bombs: m.bombs, waits: m.waits.map(Math.ceil), points: m.points, keg: m.keg, events,
});
export const personal = (m: Match, p: Player): Snapshot['me'] => ({ id: p.id, body: p.body, hp: p.hp, armour: p.armour, respawn: Math.max(0, p.respawn), shield: Math.max(0, p.shield), use: p.use, can: m.objectiveFor(p), loadout: p.loadout, xp: p.xp });
