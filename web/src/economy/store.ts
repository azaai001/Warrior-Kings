import { create } from 'zustand';
import { emptyWallet, sanitizeWallet, type Wallet } from './wallet';
import type { Line } from './earn';

export const ECONOMY_KEY = 'warrior-kings:economy:v1';

export interface RewardFlash { key: number; cowries: number; manillas: number; why: string }

interface EconomyState {
  wallet: Wallet;
  signedIn: boolean;
  flash: RewardFlash | null;
  summary: Line[] | null;
  /** The last rewards could not be saved to the account. */
  unsaved: boolean;
  set: (p: Partial<EconomyState>) => void;
}

function readLocal(): Wallet {
  try { return sanitizeWallet(JSON.parse(localStorage.getItem(ECONOMY_KEY) ?? 'null')); } catch { return emptyWallet(); }
}

export const useEconomy = create<EconomyState>((set) => ({
  wallet: typeof window === 'undefined' ? emptyWallet() : readLocal(),
  signedIn: false, flash: null, summary: null, unsaved: false,
  set: (p) => set(p),
}));

export function persistWallet(wallet = useEconomy.getState().wallet) {
  if (useEconomy.getState().signedIn) return;
  try { localStorage.setItem(ECONOMY_KEY, JSON.stringify(wallet)); } catch { /* storage blocked */ }
}

export function guestWallet() { return readLocal(); }
/** After the guest purse has joined an account, so that a second account in this browser cannot take it too. */
export function clearGuest() { try { localStorage.removeItem(ECONOMY_KEY); } catch { /* storage blocked */ } }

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
