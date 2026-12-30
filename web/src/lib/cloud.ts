import type { SupabaseClient } from '@supabase/supabase-js';
import { useGame } from '@/game/client/store';
import { sanitizeLoadout } from '@/game/sim/weapons';
import { levelFor } from '@/game/sim/progression';
import { clearGuest, guestWallet, useEconomy } from '@/economy/store';
import { sanitizeWallet, type Wallet } from '@/economy/wallet';
import type { Line } from '@/economy/earn';
import type { Slot } from '@/economy/catalog';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let client: Promise<SupabaseClient> | null = null;
/** supabase-js is only downloaded when a project is configured. */
const db = () => (url && key ? (client ??= import('@supabase/supabase-js').then((m) => m.createClient(url, key))) : null);

/** The database's own refusals are written for players; anything else is a fault. */
const refusal = (e: { code?: string; message: string }) => (e.code === 'P0001' ? e.message : 'The market could not be reached. Try again in a moment.');

export interface LeaderRow { name: string; xp: number; kills: number; deaths: number; wins: number; matches: number }

export const cloud = {
  enabled: !!(url && key),
  async init() {
    const c = await db(); if (!c) return;
    c.auth.onAuthStateChange((_e, s) => { useGame.setState({ account: s?.user.email ?? null }); if (!s) useEconomy.setState({ signedIn: false }); if (s) setTimeout(() => void cloud.refresh(), 0); });
  },
  async token() { const c = await db(); return (await c?.auth.getSession())?.data.session?.access_token; },
  async signIn(email: string) { const c = await db(); const r = await c!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } }); if (r.error) throw r.error; },
  async signOut() { const c = await db(); await c?.auth.signOut(); location.reload(); },
  /** Career and unlocks come from the server; only the name and loadout go the other way. */
  async refresh() {
    const c = await db(), id = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !id) return;
    const { data } = await c.from('profiles').select('name, xp, kills, deaths, wins, matches, headshots, loadout').eq('id', id).single(); if (!data) return;
    const { name, loadout, ...career } = data, s = useGame.getState();
    s.set({ career, settings: { ...s.settings, name: name === 'Nameless' ? s.settings.name : name }, loadout: sanitizeLoadout(loadout ?? s.loadout, levelFor(career.xp)) });
    await cloud.refreshWallet();
  },
  /** Until the account's purse has loaded, the guest purse stays in use; it joins the account once it has. */
  async refreshWallet() {
    const c = await db(), id = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !id) return;
    const { data } = await c.from('profiles').select('cowries, manillas, owned, equipped, chapters, challenges, caches, guest_merged, arena_day, arena_today').eq('id', id).single(); if (!data) return;
    const wallet = sanitizeWallet({ ...data, merged: data.guest_merged, arenaDay: data.arena_day ?? '', arenaToday: data.arena_today });
    if (wallet.merged) useEconomy.setState({ signedIn: true, wallet }); else await cloud.mergeGuest();
  },
  async mergeGuest() {
    const c = await db(); if (!c) return;
    const { data, error } = await c.rpc('merge_guest', { payload: guestWallet() }); if (error || !data) { console.warn('Could not join the guest purse to the account:', error?.message); return; }
    clearGuest(); useEconomy.setState({ signedIn: true, wallet: sanitizeWallet(data) });
  },
  async buy(id: string): Promise<{ ok: true; wallet: Wallet } | { ok: false; error: string }> {
    const c = await db(); if (!c) return { ok: false, error: 'Accounts are not connected.' };
    const { data, error } = await c.rpc('buy_cosmetic', { item: id }); if (error) return { ok: false, error: refusal(error) };
    return { ok: true, wallet: sanitizeWallet(data) };
  },
  async equip(slot: Slot, id: string): Promise<{ ok: true; wallet: Wallet } | { ok: false; error: string }> {
    const c = await db(); if (!c) return { ok: false, error: 'Accounts are not connected.' };
    const { data, error } = await c.rpc('equip_cosmetic', { slot, item: id }); if (error) return { ok: false, error: refusal(error) };
    return { ok: true, wallet: sanitizeWallet(data) };
  },
  async claimStory(payload: unknown): Promise<{ ok: true; wallet: Wallet; lines: Line[] } | { ok: false; error: string }> {
    const c = await db(); if (!c) return { ok: false, error: 'Accounts are not connected.' };
    const { data, error } = await c.rpc('claim_story', { payload }); if (error) return { ok: false, error: refusal(error) };
    return { ok: true, wallet: sanitizeWallet(data?.wallet), lines: Array.isArray(data?.lines) ? data.lines : [] };
  },
  async claimArena(payload: unknown): Promise<{ ok: true; wallet: Wallet; lines: Line[] } | { ok: false; error: string }> {
    const c = await db(); if (!c) return { ok: false, error: 'Accounts are not connected.' };
    const { data, error } = await c.rpc('claim_arena_offline', { payload }); if (error) return { ok: false, error: refusal(error) };
    return { ok: true, wallet: sanitizeWallet(data?.wallet), lines: Array.isArray(data?.lines) ? data.lines : [] };
  },
  async save() {
    const c = await db(), id = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !id) return;
    const { settings, loadout } = useGame.getState();
    await c.from('profiles').update({ loadout, ...(settings.name ? { name: settings.name } : {}) }).eq('id', id);
  },
  async leaderboard(): Promise<LeaderRow[]> { const c = await db(); if (!c) return []; const { data, error } = await c.rpc('leaderboard', { top: 20 }); if (error) throw error; return data ?? []; },
};
