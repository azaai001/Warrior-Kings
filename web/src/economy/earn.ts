import { levelFor } from '../game/sim/progression';

export const STORY_KILL: Record<string, number> = { rival: 4, redcoat: 5, officer: 10, champion: 18, cannon: 12 };
export const STORY_KILL_CAP = 80;
export const STORY_FINISH = 50;
export const STORY_REPLAY_FINISH = 20;
export const CACHE_COWRIES = 15;
export const CHAPTER_MANILLAS = 2;
export const CHALLENGE_MANILLAS = 1;
export const LEVEL_MANILLAS = 1;

export const ARENA = { finish: 12, win: 18, kill: 2, killCap: 16, matchCap: 60, minSeconds: 40, afkCowries: 3, dailyCap: 360 } as const;

export const CHAPTER_IDS = ['return', 'conqueror', 'mother', 'conference', 'refusal', 'waterside', 'invasion', 'taken'] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

export interface Cache { id: string; chapter: ChapterId; at: [number, number] }
/** Hidden cowrie caches in Benin City. Optional; they are not story goals. */
export const CACHES: Cache[] = [
  { id: 'cache-return-market', chapter: 'return', at: [6.4, 11.2] },
  { id: 'cache-return-palace', chapter: 'return', at: [-12.5, -23.5] },
  { id: 'cache-conqueror-gate', chapter: 'conqueror', at: [8.2, 34.5] },
  { id: 'cache-mother-court', chapter: 'mother', at: [11.4, -38.5] },
  { id: 'cache-refusal-market', chapter: 'refusal', at: [-16.2, 9.4] },
  { id: 'cache-invasion-gate', chapter: 'invasion', at: [-8.6, 33.8] },
  { id: 'cache-taken-yard', chapter: 'taken', at: [9.2, -38.2] },
];
export const cacheById = (id: string) => CACHES.find((c) => c.id === id);

export interface Challenge { id: string; chapter: ChapterId; name: string }
export const CHALLENGES: Challenge[] = [
  { id: 'return-unfallen', chapter: 'return', name: 'Finish without falling' },
  { id: 'return-caches', chapter: 'return', name: 'Find both cowrie caches' },
  { id: 'conqueror-unfallen', chapter: 'conqueror', name: 'Finish without falling' },
  { id: 'mother-unfallen', chapter: 'mother', name: 'Finish without falling' },
  { id: 'conference-walk', chapter: 'conference', name: 'Leave the empty chair last' },
  { id: 'refusal-unfallen', chapter: 'refusal', name: 'Finish without falling' },
  { id: 'waterside-unfallen', chapter: 'waterside', name: 'Finish without falling' },
  { id: 'invasion-unfallen', chapter: 'invasion', name: 'Hold the road without falling' },
  { id: 'taken-unfallen', chapter: 'taken', name: 'Finish without falling' },
  { id: 'taken-caches', chapter: 'taken', name: 'Find the courtyard cache' },
];
export const challengeById = (id: string) => CHALLENGES.find((c) => c.id === id);

export interface Line { cowries: number; manillas: number; why: string }

/** `earned` is what this run's kills have paid so far: a chapter stops paying at the cap. */
export function killCowries(kind: string, replay: boolean, earned = 0) {
  const n = STORY_KILL[kind] ?? 0;
  return Math.min(replay ? Math.ceil(n / 2) : n, Math.max(0, STORY_KILL_CAP - earned));
}

export function capKillCowries(raw: number) { return Math.max(0, Math.min(STORY_KILL_CAP, Math.floor(raw))); }

export interface StoryRun {
  chapter: string; kills: number; killCowries: number; caches: string[]; challenges: string[];
  falls: number; finished: boolean; firstTime: boolean;
}

export function storyPayout(run: StoryRun): Line[] {
  const lines: Line[] = [];
  if (!run.finished || !CHAPTER_IDS.includes(run.chapter as ChapterId)) return lines;
  const kills = capKillCowries(run.killCowries);
  if (kills) lines.push({ cowries: kills, manillas: 0, why: 'Invaders defeated' });
  lines.push({ cowries: run.firstTime ? STORY_FINISH : STORY_REPLAY_FINISH, manillas: 0, why: run.firstTime ? 'Chapter finished' : 'Chapter played again' });
  const freshCaches = [...new Set(run.caches)].filter((id) => cacheById(id)?.chapter === run.chapter);
  if (freshCaches.length) lines.push({ cowries: freshCaches.length * CACHE_COWRIES, manillas: 0, why: freshCaches.length === 1 ? 'Cowrie cache' : `${freshCaches.length} cowrie caches` });
  if (run.firstTime) lines.push({ cowries: 0, manillas: CHAPTER_MANILLAS, why: 'First time finishing this chapter' });
  const won = [...new Set(run.challenges)].filter((id) => challengeById(id)?.chapter === run.chapter);
  if (won.length) lines.push({ cowries: 0, manillas: won.length * CHALLENGE_MANILLAS, why: won.length === 1 ? 'Chapter challenge' : `${won.length} chapter challenges` });
  return lines;
}

export function sumLines(lines: Line[]) {
  return lines.reduce((a, l) => ({ cowries: a.cowries + l.cowries, manillas: a.manillas + l.manillas }), { cowries: 0, manillas: 0 });
}

export interface ArenaRun { kills: number; won: boolean; score: number; seconds: number; silent: number; todayCowries?: number }

/** Server and guest client share this. Farming bots or standing still pays almost nothing. */
export function arenaPayout(run: ArenaRun): Line[] {
  if (run.seconds < ARENA.minSeconds) return [{ cowries: 0, manillas: 0, why: 'Match too short' }];
  const afk = run.kills <= 0 && (run.score < 80 || run.silent > 45 * 60);
  if (afk) return [{ cowries: ARENA.afkCowries, manillas: 0, why: 'Match finished, little fighting' }];
  const lines: Line[] = [{ cowries: ARENA.finish, manillas: 0, why: 'Match finished' }];
  if (run.won) lines.push({ cowries: ARENA.win, manillas: 0, why: 'Victory' });
  const kills = Math.min(ARENA.killCap, Math.max(0, run.kills));
  if (kills) lines.push({ cowries: kills * ARENA.kill, manillas: 0, why: kills === 1 ? 'One kill' : `${kills} kills` });
  let cowries = Math.min(ARENA.matchCap, sumLines(lines).cowries);
  const room = Math.max(0, ARENA.dailyCap - (run.todayCowries ?? 0));
  if (cowries > room) { cowries = room; return [{ cowries, manillas: 0, why: cowries ? 'Daily arena cap' : 'Daily arena cap reached' }]; }
  const scale = sumLines(lines).cowries ? cowries / sumLines(lines).cowries : 1;
  return scale === 1 ? lines : lines.map((l) => ({ ...l, cowries: Math.round(l.cowries * scale) }));
}

/** Sent by the match server when a match ends. `paid` is what reached the account; null for a guest, or if saving failed. */
export interface OnlineReward { run: ArenaRun; paid: { cowries: number; manillas: number } | null }

export function levelManillas(beforeXp: number, afterXp: number) {
  return Math.max(0, levelFor(afterXp) - levelFor(beforeXp)) * LEVEL_MANILLAS;
}

export function challengesMet(run: { chapter: string; falls: number; caches: string[]; lastFind?: string }): string[] {
  const out: string[] = [];
  if (run.chapter !== 'conference' && run.falls === 0) out.push(`${run.chapter}-unfallen`);
  if (run.chapter === 'return' && CACHES.filter((c) => c.chapter === 'return').every((c) => run.caches.includes(c.id))) out.push('return-caches');
  if (run.chapter === 'conference' && run.lastFind === 'chair') out.push('conference-walk');
  if (run.chapter === 'taken' && run.caches.includes('cache-taken-yard')) out.push('taken-caches');
  return out.filter((id) => challengeById(id));
}
