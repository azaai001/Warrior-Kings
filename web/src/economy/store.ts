import { create } from 'zustand';
import { emptyWallet, sanitizeWallet, type Wallet } from './wallet';
import type { Line } from './earn';

export const ECONOMY_KEY = 'warrior-kings:economy:v1';

export interface RewardFlash { key: number; cowries: number; manillas: number; why: string }

interface EconomyState {
  wallet: Wallet;
  /** The signed-in player's id, once their purse has loaded. A guest has none. */
  player: string | null;
  flash: RewardFlash | null;
  summary: Line[] | null;
  /** Said in place of rewards: still being checked, or why there are none. */
  note: string | null;
  set: (p: Partial<EconomyState>) => void;
}

/** A guest's purse. It stays in this browser, and an account never takes anything from it. */
export function readLocal(): Wallet {
  try { return sanitizeWallet(JSON.parse(localStorage.getItem(ECONOMY_KEY) ?? 'null')); } catch { return emptyWallet(); }
}

export const useEconomy = create<EconomyState>((set) => ({
  wallet: typeof window === 'undefined' ? emptyWallet() : readLocal(),
  player: null, flash: null, summary: null, note: null,
  set: (p) => set(p),
}));

export function persistWallet(wallet = useEconomy.getState().wallet) {
  if (useEconomy.getState().player) return;
  try { localStorage.setItem(ECONOMY_KEY, JSON.stringify(wallet)); } catch { /* storage blocked */ }
}

export function cosmeticKey() { const e = useEconomy.getState().wallet.equipped; return `${e.armor}|${e.ada}|${e.eben}|${e.paint}|${e.banner}|${e.allies}`; }

let flashKey = 0;
export function showFlash(cowries: number, manillas: number, why: string) {
  if (!cowries && !manillas) return;
  useEconomy.getState().set({ flash: { key: ++flashKey, cowries, manillas, why } });
}

export function applyLocal(wallet: Wallet) {
  useEconomy.getState().set({ wallet });
  persistWallet(wallet);
}
