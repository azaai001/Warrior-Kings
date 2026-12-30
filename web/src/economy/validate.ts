import { CHAPTER_IDS, CACHES, CHALLENGES, STORY_KILL_CAP, arenaPayout, cacheById, capKillCowries, storyPayout, type ArenaRun, type StoryRun } from './earn';
import { ITEM, isSlot } from './catalog';
import { buy, emptyWallet, equip, mergeGuest, sanitizeWallet, type Wallet } from './wallet';

export function validateBuy(wallet: Wallet, id: unknown) {
  if (typeof id !== 'string' || !ITEM[id]) return { ok: false as const, error: 'Unknown item.' };
  if (ITEM[id].slot && ['mask', 'damage', 'health', 'ammo'].some((k) => id.includes(k))) return { ok: false as const, error: 'Power is not sold.' };
  return buy(wallet, id);
}

export function validateEquip(wallet: Wallet, slot: unknown, id: unknown) {
  if (!isSlot(slot)) return { ok: false as const, error: 'Unknown slot.' };
  return equip(wallet, slot, id);
}

export function validateStoryClaim(wallet: Wallet, raw: unknown) {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const chapter = typeof r.chapter === 'string' ? r.chapter : '';
  if (!CHAPTER_IDS.includes(chapter as typeof CHAPTER_IDS[number])) return { ok: false as const, error: 'Unknown chapter.' };
  if (r.finished !== true) return { ok: false as const, error: 'The chapter is not finished.' };
  const caches = Array.isArray(r.caches) ? r.caches.filter((id): id is string => typeof id === 'string' && cacheById(id)?.chapter === chapter) : [];
  const challenges = Array.isArray(r.challenges) ? r.challenges.filter((id): id is string => typeof id === 'string' && CHALLENGES.some((c) => c.id === id && c.chapter === chapter)) : [];
  const firstTime = !wallet.chapters.includes(chapter);
  const freshCaches = caches.filter((id) => !wallet.caches.includes(id));
  const freshChallenges = challenges.filter((id) => !wallet.challenges.includes(id));
  const run: StoryRun = {
    chapter, kills: Math.max(0, Math.min(40, Math.floor(Number(r.kills) || 0))),
    killCowries: capKillCowries(Number(r.killCowries) || 0), caches: freshCaches, challenges: freshChallenges,
    falls: Math.max(0, Math.floor(Number(r.falls) || 0)), finished: true, firstTime,
  };
  if (run.killCowries > STORY_KILL_CAP) run.killCowries = STORY_KILL_CAP;
  const lines = storyPayout(run);
  return { ok: true as const, run, lines, caches: freshCaches, challenges: freshChallenges, firstTime };
}

export function validateArenaClaim(wallet: Wallet, raw: unknown, day: string) {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const run: ArenaRun = {
    kills: Math.max(0, Math.min(40, Math.floor(Number(r.kills) || 0))),
    won: r.won === true, score: Math.max(0, Math.min(5000, Math.floor(Number(r.score) || 0))),
    seconds: Math.max(0, Math.min(900, Math.floor(Number(r.seconds) || 0))),
    silent: Math.max(0, Math.floor(Number(r.silent) || 0)),
    todayCowries: wallet.arenaDay === day ? wallet.arenaToday : 0,
  };
  return { ok: true as const, run, lines: arenaPayout(run) };
}

export function validateMerge(server: unknown, guest: unknown) {
  return mergeGuest(sanitizeWallet(server), sanitizeWallet(guest ?? emptyWallet()));
}

export function catalogSafe() {
  return Object.values(ITEM).every((i) => i.price >= 0 && !/mask|damage|health|ammo|idia/i.test(`${i.id} ${i.name} ${i.blurb}`));
}

export { CACHES };
