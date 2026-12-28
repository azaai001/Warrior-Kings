import type { SupabaseClient } from '@supabase/supabase-js';
import { useGame } from '@/game/client/store';
import { sanitizeLoadout } from '@/game/sim/weapons';
import { levelFor } from '@/game/sim/progression';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let client: Promise<SupabaseClient> | null = null;
/** supabase-js is only downloaded when a project is configured. */
const db = () => (url && key ? (client ??= import('@supabase/supabase-js').then((m) => m.createClient(url, key))) : null);

export interface LeaderRow { name: string; xp: number; kills: number; deaths: number; wins: number; matches: number }

export const cloud = {
  enabled: !!(url && key),
  async init() {
    const c = await db(); if (!c) return;
    c.auth.onAuthStateChange((_e, s) => { useGame.setState({ account: s?.user.email ?? null }); if (s) setTimeout(() => void cloud.refresh(), 0); });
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
  },
  async save() {
    const c = await db(), id = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !id) return;
    const { settings, loadout } = useGame.getState();
    await c.from('profiles').update({ loadout, ...(settings.name ? { name: settings.name } : {}) }).eq('id', id);
  },
  async leaderboard(): Promise<LeaderRow[]> { const c = await db(); if (!c) return []; const { data, error } = await c.rpc('leaderboard', { top: 20 }); if (error) throw error; return data ?? []; },
};
