export type ModeId = 'tdm' | 'ffa' | 'snd' | 'dom';
/** 0 = Benin, 1 = the British, -1 = nobody. In Free-for-All every fighter is their own team. */
export type Team = number;
export const PHASE = { countdown: 0, live: 1, roundEnd: 2, over: 3 } as const;
export type Phase = (typeof PHASE)[keyof typeof PHASE];

const base = { countdown: 4, radius: 3.2, plantTime: 3.5, defuseTime: 5, fuse: 35 };
export const MODES = {
  tdm: { ...base, name: 'Team Deathmatch', blurb: 'Benin against the garrison. First side to 40 kills.', kind: 'slayer', teams: true, limit: 40, time: 480, respawn: 3 },
  ffa: { ...base, name: 'Free-for-All', blurb: 'Every warrior for their own glory. First to 20 kills.', kind: 'slayer', teams: false, limit: 20, time: 480, respawn: 2.5 },
  snd: { ...base, name: 'Search and Destroy', blurb: 'Plant the powder keg or stop it. One life a round, first to 4.', kind: 'search', teams: true, limit: 4, time: 100, respawn: 0 },
  dom: { ...base, name: 'Domination', blurb: 'Hold the workshop, the campfire and the storehouse. First to 120.', kind: 'domination', teams: true, limit: 120, time: 480, respawn: 3 },
} as const;
export const MODE_IDS = Object.keys(MODES) as ModeId[];
/** Every fighter's health, people and bots alike, and how much of it comes back each second once they are left alone. */
export const FULL_HP = 200, REGEN = 44;
export const TEAM_NAMES = ['Benin Warriors', 'British Soldiers'] as const;
