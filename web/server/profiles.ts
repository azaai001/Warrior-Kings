import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Identity { userId: string | null; name: string; xp: number }
export interface MatchRow { user_id: string; mode: string; won: boolean; kills: number; deaths: number; assists: number; headshots: number; score: number; xp: number }

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
/** Service-role client: this key bypasses row security and must only ever live on the match server. */
const db: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
if (!db) console.log('Supabase is not configured: everyone plays as a guest and nothing is saved.');

export const cleanName = (raw: unknown) => (typeof raw === 'string' ? raw.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16) : '') || 'Nameless';

/** Guests may play, but XP and unlocks only ever come from the database. */
export async function identify(token: unknown, name: unknown): Promise<Identity> {
  const guest: Identity = { userId: null, name: cleanName(name), xp: 0 };
  if (!db || typeof token !== 'string' || !token) return guest;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return guest;
  const { data: profile } = await db.from('profiles').select('name, xp').eq('id', data.user.id).maybeSingle();
  return { userId: data.user.id, name: cleanName(profile?.name ?? name), xp: profile?.xp ?? 0 };
}

export async function saveResults(rows: MatchRow[]) {
  if (!db || !rows.length) return;
  const { error } = await db.rpc('record_match', { results: rows });
  if (error) throw error;
}

export interface Reward { user_id: string; cowries: number; manillas: number }
/** Returns what was really paid, after the daily cap. */
export async function saveArenaRewards(rows: Reward[]): Promise<Reward[]> {
  if (!db || !rows.length) return [];
  const { data, error } = await db.rpc('record_arena_rewards', { results: rows });
  if (error) throw error;
  return data ?? [];
}
