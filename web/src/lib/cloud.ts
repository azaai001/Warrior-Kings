import type { SupabaseClient } from '@supabase/supabase-js';
import { useGame } from '@/game/client/store';
import { sanitizeLoadout } from '@/game/sim/weapons';
import { levelFor } from '@/game/sim/progression';
import { readLocal, useEconomy } from '@/economy/store';
import { sanitizeWallet, type Wallet } from '@/economy/wallet';
import type { Line } from '@/economy/earn';
import type { Slot } from '@/economy/catalog';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
/** The match server also checks story runs, at the same address. */
const desk = (process.env.NEXT_PUBLIC_MATCH_SERVER ?? '').replace(/^ws/, 'http').replace(/\/$/, '');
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
    c.auth.onAuthStateChange((_e, s) => { useGame.setState({ account: s?.user.email ?? null }); if (!s && useEconomy.getState().player) useEconomy.setState({ player: null, wallet: readLocal() }); if (s) setTimeout(() => void cloud.refresh(), 0); });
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
  /** An account has its own purse. What a guest earned was counted by their own browser, so it never moves over. */
  async refreshWallet() {
    const c = await db(), id = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !id) return;
    const { data } = await c.from('profiles').select('cowries, manillas, owned, equipped, chapters, challenges, caches, arena_day, arena_today').eq('id', id).single(); if (!data) return;
    useEconomy.setState({ player: id, wallet: sanitizeWallet({ ...data, arenaDay: data.arena_day ?? '', arenaToday: data.arena_today }) });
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
  /** Sends the recording of a chapter to the match server, which replays it and pays. Safe to send again: a run is paid once. */
  async sendRun(chapter: string, run: string, tape: Uint8Array): Promise<{ ok: true; wallet: Wallet; lines: Line[] } | { ok: false; error: string }> {
    const lost = { ok: false as const, error: 'The server could not be reached, so these rewards were not saved.' }; if (!desk) return lost;
    for (let go = 0; go < 5; go++) {
      if (go) await new Promise((r) => setTimeout(r, 5000 * go));
      try {
        const r = await fetch(`${desk}/story/${chapter}/${run}`, { method: 'POST', headers: { authorization: `Bearer ${await cloud.token()}`, 'content-type': 'application/octet-stream' }, body: tape as Uint8Array<ArrayBuffer>, signal: AbortSignal.timeout(120_000) });
        if (r.ok) { const d = await r.json(); return { ok: true, wallet: sanitizeWallet(d?.wallet), lines: Array.isArray(d?.lines) ? d.lines : [] }; }
        if ([401, 409, 413, 422].includes(r.status)) return { ok: false, error: r.status === 401 ? 'Your sign-in has run out, so these rewards were not saved. Sign in again.' : 'The server could not confirm this run, so it was not paid.' };
      } catch { /* asleep or out of reach: try again */ }
    }
    return lost;
  },
  async save() {
    const c = await db(), id = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !id) return;
    const { settings, loadout } = useGame.getState();
    await c.from('profiles').update({ loadout, ...(settings.name ? { name: settings.name } : {}) }).eq('id', id);
  },
  async leaderboard(): Promise<LeaderRow[]> { const c = await db(); if (!c) return []; const { data, error } = await c.rpc('leaderboard', { top: 20 }); if (error) throw error; return data ?? []; },
};
