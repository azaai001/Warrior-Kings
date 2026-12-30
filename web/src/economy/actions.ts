import { cloud } from '@/lib/cloud';
import { challengesMet, levelManillas, sumLines, type ArenaRun, type Line, type OnlineReward, type StoryRun } from './earn';
import { applyLocal, useEconomy } from './store';
import { credit, noteArena, todayKey, type Wallet } from './wallet';
import { validateArenaClaim, validateBuy, validateEquip, validateStoryClaim } from './validate';
import type { Slot } from './catalog';

const local = (): Wallet => useEconomy.getState().wallet;
const online = () => useEconomy.getState().signedIn && cloud.enabled;
const show = (summary: Line[] | null, unsaved = false) => useEconomy.getState().set({ summary, unsaved });

export async function buyItem(id: string) {
  if (online()) {
    const r = await cloud.buy(id); if (!r.ok) return r;
    useEconomy.getState().set({ wallet: r.wallet }); return r;
  }
  const r = validateBuy(local(), id); if (!r.ok) return r;
  applyLocal(r.wallet); return r;
}

export async function equipItem(slot: Slot, id: string) {
  if (online()) {
    const r = await cloud.equip(slot, id); if (!r.ok) return r;
    useEconomy.getState().set({ wallet: r.wallet }); return r;
  }
  const r = validateEquip(local(), slot, id); if (!r.ok) return r;
  applyLocal(r.wallet); return r;
}

/** Pays for a finished chapter. A signed-in player is paid by the database or not at all, never by this page. */
export async function settleStory(run: Pick<StoryRun, 'chapter' | 'kills' | 'killCowries' | 'caches' | 'falls'> & { lastFind?: string }) {
  show(null);
  const wallet = local(), caches = [...new Set(run.caches)];
  // Caches found on an earlier visit still count towards the challenge of finding them all.
  const payload = { ...run, caches, challenges: challengesMet({ ...run, caches: [...wallet.caches, ...caches] }), finished: true };
  if (online()) {
    const r = await cloud.claimStory(payload);
    if (r.ok) { useEconomy.getState().set({ wallet: r.wallet }); show(r.lines); } else show(null, true);
    return;
  }
  const checked = validateStoryClaim(wallet, payload); if (!checked.ok) return;
  const add = sumLines(checked.lines), next = credit(wallet, add.cowries, add.manillas);
  applyLocal({ ...next, chapters: checked.firstTime ? [...next.chapters, run.chapter] : next.chapters, caches: [...next.caches, ...checked.caches], challenges: [...next.challenges, ...checked.challenges] });
  show(checked.lines);
}

function payGuest(run: ArenaRun, manillas: number) {
  const wallet = local(), day = todayKey(), { lines } = validateArenaClaim(wallet, run, day), { cowries } = sumLines(lines);
  applyLocal(noteArena(credit(wallet, cowries, manillas), cowries, day));
  show(manillas ? [...lines, { cowries: 0, manillas, why: 'Level up' }] : lines);
}

/** Pays for a match against bots in this browser. Only a guest's career grows from these, so only a guest can level up. */
export async function settleArena(run: ArenaRun, xpBefore: number, xpAfter: number) {
  show(null);
  if (!online()) { payGuest(run, levelManillas(xpBefore, xpAfter)); return; }
  const r = await cloud.claimArena(run);
  if (r.ok) { useEconomy.getState().set({ wallet: r.wallet }); show(r.lines); } else show(null, true);
}

/** Shows what the match server paid for an online match, and pays a guest here by the same rules. */
export async function settleOnline({ run, paid }: OnlineReward) {
  if (!online()) { payGuest(run, 0); return; }
  if (!paid) { show(null, true); return; }
  const lines: Line[] = [{ cowries: paid.cowries, manillas: 0, why: paid.cowries ? 'Match rewards' : 'No cowries this match' }];
  if (paid.manillas) lines.push({ cowries: 0, manillas: paid.manillas, why: 'Level up' });
  show(lines);
  await cloud.refreshWallet();
}
