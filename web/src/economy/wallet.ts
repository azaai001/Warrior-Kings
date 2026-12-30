import { DEFAULTS, ITEM, SLOTS, isSlot, itemOf, starterEquipped, starterOwned, type Slot } from './catalog';

export interface Wallet {
  cowries: number;
  manillas: number;
  owned: string[];
  equipped: Record<Slot, string>;
  chapters: string[];
  challenges: string[];
  caches: string[];
  merged: boolean;
  arenaDay: string;
  arenaToday: number;
}

export const emptyWallet = (): Wallet => ({
  cowries: 0, manillas: 0, owned: starterOwned(), equipped: starterEquipped(),
  chapters: [], challenges: [], caches: [], merged: false, arenaDay: '', arenaToday: 0,
});

const clamp = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(n) || 0)));
const ids = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];

export function sanitizeWallet(raw: unknown): Wallet {
  const w = emptyWallet(), r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  w.cowries = clamp(r.cowries, 1_000_000); w.manillas = clamp(r.manillas, 10_000);
  w.owned = [...new Set([...starterOwned(), ...ids(r.owned).filter((id) => ITEM[id])])];
  const eq = r.equipped && typeof r.equipped === 'object' ? r.equipped as Record<string, unknown> : {};
  for (const slot of SLOTS) {
    const id = typeof eq[slot] === 'string' ? eq[slot] as string : DEFAULTS[slot];
    w.equipped[slot] = w.owned.includes(id) && ITEM[id]?.slot === slot ? id : DEFAULTS[slot];
  }
  w.chapters = ids(r.chapters); w.challenges = ids(r.challenges); w.caches = ids(r.caches);
  w.merged = r.merged === true; w.arenaDay = typeof r.arenaDay === 'string' ? r.arenaDay : '';
  w.arenaToday = clamp(r.arenaToday, 10_000);
  return w;
}

export function credit(w: Wallet, cowries: number, manillas: number): Wallet {
  return { ...w, cowries: clamp(w.cowries + cowries, 1_000_000), manillas: clamp(w.manillas + manillas, 10_000) };
}

export type BuyResult = { ok: true; wallet: Wallet } | { ok: false; error: string };

export function buy(w: Wallet, id: string): BuyResult {
  const item = itemOf(id); if (!item) return { ok: false, error: 'That stall does not sell this.' };
  if (item.price === 0) return { ok: false, error: 'This is already yours.' };
  if (w.owned.includes(id)) return { ok: false, error: 'Already owned.' };
  if (item.currency === 'cowries' && w.cowries < item.price) return { ok: false, error: 'Not enough cowries.' };
  if (item.currency === 'manillas' && w.manillas < item.price) return { ok: false, error: 'Not enough manillas.' };
  const next = credit(w, item.currency === 'cowries' ? -item.price : 0, item.currency === 'manillas' ? -item.price : 0);
  return { ok: true, wallet: { ...next, owned: [...next.owned, id] } };
}

export function equip(w: Wallet, slot: unknown, id: unknown): BuyResult {
  if (!isSlot(slot) || typeof id !== 'string') return { ok: false, error: 'Unknown slot.' };
  const item = itemOf(id); if (!item || item.slot !== slot) return { ok: false, error: 'That does not fit there.' };
  if (!w.owned.includes(id)) return { ok: false, error: 'Buy it first.' };
  return { ok: true, wallet: { ...w, equipped: { ...w.equipped, [slot]: id } } };
}

/** Guest progress joins a signed-in purse once. Caps keep a edited local save from flooding the account. */
export function mergeGuest(server: Wallet, guest: Wallet): Wallet {
  if (server.merged) return server;
  const owned = [...new Set([...server.owned, ...guest.owned.filter((id) => ITEM[id])])];
  const equipped = { ...server.equipped };
  for (const slot of SLOTS) if (owned.includes(guest.equipped[slot])) equipped[slot] = guest.equipped[slot];
  return sanitizeWallet({
    ...server, merged: true, owned, equipped,
    cowries: server.cowries + Math.min(guest.cowries, 800),
    manillas: server.manillas + Math.min(guest.manillas, 12),
    chapters: [...server.chapters, ...guest.chapters],
    challenges: [...server.challenges, ...guest.challenges],
    caches: [...server.caches, ...guest.caches],
  });
}

export function todayKey(d = new Date()) { return d.toISOString().slice(0, 10); }

export function noteArena(w: Wallet, cowries: number, day = todayKey()): Wallet {
  const today = w.arenaDay === day ? w.arenaToday : 0;
  return { ...w, arenaDay: day, arenaToday: today + cowries };
}
