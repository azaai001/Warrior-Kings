import { MODE_IDS, TEAM_NAMES, type ModeId } from './modes';

/** What the arena's herald calls out, and what comrades shout. Every line here has a recording (npm run assets:voice). */
export const POINT_NAMES: Record<string, string> = { A: 'the Workshop', B: 'the Campfire', C: 'the Storehouse' };
export const REASONS = ['The keg went up', 'Defenders eliminated', 'Attackers eliminated', 'Time ran out', 'Keg defused'] as const;
export const say = {
  brief: (mode: ModeId, attacking: boolean) => ({
    tdm: 'Warriors of Benin, take this outpost. The first side to forty kills wins.', ffa: 'Free for all. Win your own glory. The first to twenty kills wins.', dom: 'Domination. Hold the workshop, the campfire and the storehouse.',
    snd: attacking ? 'You carry the powder keg. Plant it at A or B.' : 'Defend A and B. Do not let them plant the keg.',
  })[mode],
  live: 'To arms!',
  minute: 'One minute remains.',
  capture: (team: number, point: string) => `The ${TEAM_NAMES[team as 0 | 1]} hold ${POINT_NAMES[point]}.`,
  plant: (site: string) => `The keg is planted at ${site}. The fuse is burning.`,
  round: (won: boolean, reason: string) => `${reason}. ${won ? 'The round is ours.' : 'The round is lost.'}`,
  end: (result: 'won' | 'lost' | 'tie') => ({ won: 'Victory!', lost: 'Defeat.', tie: 'A stalemate.' })[result],
};
export const MATES = ['mate-1', 'mate-2', 'mate-3'] as const;
export const SHOUTS = { kill: ['One down!', 'That one is finished!'], reload: ['Reloading! Cover me!'] } as const;

export const HERALD: [string, string][] = [
  ...[...MODE_IDS.flatMap((m) => (m === 'snd' ? [say.brief(m, true), say.brief(m, false)] : [say.brief(m, true)])), say.live, say.minute,
    ...[0, 1].flatMap((t) => Object.keys(POINT_NAMES).map((p) => say.capture(t, p))), say.plant('A'), say.plant('B'), ...REASONS.flatMap((r) => [say.round(true, r), say.round(false, r)]), say.end('won'), say.end('lost'), say.end('tie')].map((t): [string, string] => ['herald', t]),
  ...MATES.flatMap((w) => [...SHOUTS.kill, ...SHOUTS.reload].map((t): [string, string] => [w, t])),
];
