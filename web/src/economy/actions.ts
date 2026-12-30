import { cloud } from '@/lib/cloud';
import { challengesMet, levelManillas, sumLines, type ArenaRun, type Line, type OnlineReward, type StoryRun } from './earn';
import { applyLocal, useEconomy } from './store';
import { credit, noteArena, todayKey, type Wallet } from './wallet';
import { validateArenaClaim, validateBuy, validateEquip, validateStoryClaim } from './validate';
import type { Slot } from './catalog';
import type { Tape } from '../story/sim/tape';

const local = (): Wallet => useEconomy.getState().wallet;
const online = () => !!useEconomy.getState().player;
const show = (summary: Line[] | null, note: string | null = null) => useEconomy.getState().set({ summary, note });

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

/** A finished chapter: what a guest's own page counted, and the recording that the server checks for an account. */
export type FinishedRun = Pick<StoryRun, 'chapter' | 'kills' | 'killCowries' | 'caches' | 'falls'> & { lastFind?: string; tape: Tape | null };
export async function settleStory({ tape, ...run }: FinishedRun) {
  const { player } = useEconomy.getState();
  if (tape || player) {
    if (!tape || tape.player !== player) { show(null, 'You signed in or out during this chapter, so it could not be paid. Play it again to earn its rewards.'); return; }
    if (tape.full) { show(null, 'This run was too long to check, so it could not be paid.'); return; }
    show(null, 'Checking your run. This can take a minute if the server was asleep.');
    const r = await cloud.sendRun(run.chapter, tape.run, tape.bytes());
    if (useEconomy.getState().player !== player) return;
    if (r.ok) { useEconomy.getState().set({ wallet: r.wallet }); show(r.lines); } else show(null, r.error);
    return;
  }
  // A guest's purse never leaves this browser, so this page may count it.
  const wallet = local(), caches = [...new Set(run.caches)], checked = validateStoryClaim(wallet, { ...run, caches, challenges: challengesMet({ ...run, caches: [...wallet.caches, ...caches] }), finished: true }); if (!checked.ok) return;
  const add = sumLines(checked.lines), next = credit(wallet, add.cowries, add.manillas);
  applyLocal({ ...next, chapters: checked.firstTime ? [...next.chapters, run.chapter] : next.chapters, caches: [...next.caches, ...checked.caches], challenges: [...next.challenges, ...checked.challenges] });
  show(checked.lines);
}

function payGuest(run: ArenaRun, manillas: number) {
  const wallet = local(), day = todayKey(), { lines } = validateArenaClaim(wallet, run, day), { cowries } = sumLines(lines);
  applyLocal(noteArena(credit(wallet, cowries, manillas), cowries, day));
  show(manillas ? [...lines, { cowries: 0, manillas, why: 'Level up' }] : lines);
}

/** A match against bots in this browser. Nobody else saw it, so it pays a guest's purse only, never an account. */
export function settleArena(run: ArenaRun, xpBefore: number, xpAfter: number) {
  if (online()) show(null, 'Matches against bots on this device do not pay an account. Play online to earn cowries.');
  else payGuest(run, levelManillas(xpBefore, xpAfter));
}

/** Shows what the match server paid for an online match, and pays a guest here by the same rules. */
export async function settleOnline({ run, paid }: OnlineReward) {
  if (!online()) { payGuest(run, 0); return; }
  if (!paid) { show(null, 'These rewards could not be saved to your account.'); return; }
  const lines: Line[] = [{ cowries: paid.cowries, manillas: 0, why: paid.cowries ? 'Match rewards' : 'No cowries this match' }];
  if (paid.manillas) lines.push({ cowries: 0, manillas: paid.manillas, why: 'Level up' });
  show(lines);
  await cloud.refreshWallet();
}
