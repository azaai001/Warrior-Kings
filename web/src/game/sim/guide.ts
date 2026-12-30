import level from '../world/level.json';
import { POINT_NAMES } from './herald';
import { MODES, PHASE, type ModeId, type Phase, type Team } from './modes';
import { findPath } from './nav';

export interface Goal { at: [number, number]; label: string; /** The marker it belongs to, if it has one. */ id: string | null; foe: boolean }
interface State { phase: Phase; attackers: Team; points: { id: string; x: number; z: number; owner: Team; progress: number; by: Team }[]; keg: { site: string | null; x: number; z: number } }

/**
 * Where to send a player. It uses only what they could know: objectives, and gunfire they can hear (`heard`). Silent enemies are
 * never pointed at, so it is no help in finding somebody who is hiding.
 */
export function goalFor(mode: ModeId, s: State, me: { x: number; z: number; team: Team }, heard: [number, number] | null): Goal | null {
  if (s.phase === PHASE.over || s.phase === PHASE.roundEnd) return null;
  const far = (x: number, z: number) => Math.hypot(x - me.x, z - me.z), kind = MODES[mode].kind;
  if (kind === 'domination') {
    const open = s.points.filter((p) => p.owner !== me.team || (p.by >= 0 && p.by !== me.team)), list = open.length ? open : s.points; if (!list.length) return null;
    const p = list.reduce((a, b) => (far(b.x, b.z) < far(a.x, a.z) ? b : a)), name = POINT_NAMES[p.id];
    return { at: [p.x, p.z], label: `${p.owner === me.team ? 'Defend' : 'Take'} ${name}`, id: p.id, foe: false };
  }
  if (kind === 'search') {
    const attack = me.team === s.attackers;
    if (s.keg.site) return { at: [s.keg.x, s.keg.z], label: attack ? 'Guard the keg' : 'Defuse the keg', id: 'keg', foe: false };
    const [id, [x, z]] = (Object.entries(level.sites) as [string, number[]][]).reduce((a, b) => (far(b[1][0], b[1][1]) < far(a[1][0], a[1][1]) ? b : a));
    return { at: [x, z], label: `${attack ? 'Plant at' : 'Defend'} ${id}`, id, foe: false };
  }
  return heard ? { at: heard, label: 'Gunfire', id: null, foe: true } : far(0, 0) > 8 ? { at: [0, 0], label: 'Outpost yard', id: null, foe: false } : null;
}

/** The walk there, with the corners of the grid rounded off. Starts at the player. */
export function walk(x: number, z: number, to: [number, number]): [number, number][] {
  const p: [number, number][] = [[x, z], ...findPath(x, z, ...to)];
  return p.map((q, i) => { if (!i || i === p.length - 1) return q; const a = p[i - 1], b = p[i + 1]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
}
