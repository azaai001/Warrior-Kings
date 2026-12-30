import { cloud } from '@/lib/cloud';
import { challengesMet, killCowries, levelManillas, storyPayout, sumLines, arenaPayout, type Line, type StoryRun } from './earn';
import { applyLocal, guestWallet, showFlash, useEconomy } from './store';
import { credit, noteArena, todayKey, type Wallet } from './wallet';
import { validateArenaClaim, validateBuy, validateEquip, validateStoryClaim } from './validate';
import type { Slot } from './catalog';

function local(): Wallet { return useEconomy.getState().wallet; }

export async function buyItem(id: string) {
  if (useEconomy.getState().signedIn && cloud.enabled) {
    const r = await cloud.buy(id); if (!r.ok) return r;
    useEconomy.getState().set({ wallet: r.wallet }); return r;
  }
  const r = validateBuy(local(), id); if (!r.ok) return r;
  applyLocal(r.wallet); return r;
}

export async function equipItem(slot: Slot, id: string) {
  if (useEconomy.getState().signedIn && cloud.enabled) {
    const r = await cloud.equip(slot, id); if (!r.ok) return r;
    useEconomy.getState().set({ wallet: r.wallet }); return r;
  }
  const r = validateEquip(local(), slot, id); if (!r.ok) return r;
  applyLocal(r.wallet); return r;
}

export function previewKill(kind: string, replay: boolean) {
  const n = killCowries(kind, replay);
  if (n) showFlash(n, 0, 'Invader defeated');
  return n;
}

export async function settleStory(run: Omit<StoryRun, 'firstTime'> & { lastFind?: string }) {
  const wallet = local();
  const challenges = [...new Set([...run.challenges, ...challengesMet({ chapter: run.chapter, falls: run.falls, caches: run.caches, lastFind: run.lastFind })])];
  const payload = { ...run, challenges, finished: true };
  if (useEconomy.getState().signedIn && cloud.enabled) {
    const r = await cloud.claimStory(payload);
    if (r.ok) { useEconomy.getState().set({ wallet: r.wallet, summary: r.lines }); return r.lines; }
  }
  const checked = validateStoryClaim(wallet, payload);
  if (!checked.ok) return [];
  const add = sumLines(checked.lines);
  let next = credit(wallet, add.cowries, add.manillas);
  next = { ...next, chapters: checked.firstTime ? [...next.chapters, run.chapter] : next.chapters, caches: [...new Set([...next.caches, ...checked.caches])], challenges: [...new Set([...next.challenges, ...checked.challenges])] };
  applyLocal(next);
  useEconomy.getState().set({ summary: checked.lines });
  return checked.lines;
}

export async function settleArena(stats: { kills: number; won: boolean; score: number; seconds: number; silent: number; online: boolean; xpBefore: number; xpAfter: number }) {
  const wallet = local();
  const day = todayKey();
  const manillas = levelManillas(stats.xpBefore, stats.xpAfter);
  if (stats.online && useEconomy.getState().signedIn && cloud.enabled) {
    await cloud.refreshWallet();
    const lines: Line[] = [];
    const gained = useEconomy.getState().wallet;
    const cowries = Math.max(0, gained.cowries - wallet.cowries), mans = Math.max(0, gained.manillas - wallet.manillas);
    if (cowries) lines.push({ cowries, manillas: 0, why: 'Match rewards' });
    if (mans) lines.push({ cowries: 0, manillas: mans, why: 'Level or match honours' });
    useEconomy.getState().set({ summary: lines });
    return lines;
  }
  if (useEconomy.getState().signedIn && cloud.enabled) {
    const r = await cloud.claimArena(stats);
    if (r.ok) {
      const lines = [...r.lines];
      if (manillas) lines.push({ cowries: 0, manillas, why: 'Level up' });
      useEconomy.getState().set({ wallet: r.wallet, summary: lines });
      return lines;
    }
  }
  const checked = validateArenaClaim(wallet, stats, day);
  const add = sumLines(checked.lines);
  let next = credit(wallet, add.cowries, manillas);
  next = noteArena(next, add.cowries, day);
  applyLocal(next);
  const lines = [...checked.lines];
  if (manillas) lines.push({ cowries: 0, manillas, why: 'Level up' });
  useEconomy.getState().set({ summary: lines });
  return lines;
}

export function guestSnapshot() { return guestWallet(); }

export { arenaPayout, storyPayout };
