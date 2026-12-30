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

export interface StoryRow { player: string; run: string; chapter: string; seconds: number; arrived: string; kill_cowries: number; caches: string[]; challenges: string[] }
export interface StoryPay { wallet: unknown; lines: { cowries: number; manillas: number; why: string }[] }
export const books = db && {
  async player(token: string) { const { data, error } = await db.auth.getUser(token); return error ? null : (data.user?.id ?? null); },
  async progress(player: string) {
    const [me, last] = await Promise.all([db.from('profiles').select('chapters, caches, created_at').eq('id', player).maybeSingle(), db.from('story_runs').select('arrived').eq('user_id', player).order('arrived', { ascending: false }).limit(1)]);
    if (me.error || last.error) throw me.error ?? last.error; if (!me.data) return null;
    return { chapters: me.data.chapters as string[], caches: me.data.caches as string[], since: (last.data[0]?.arrived ?? me.data.created_at) as string };
  },
  async pay(row: StoryRow): Promise<StoryPay | null> {
    const { data, error } = await db.rpc('record_story', { result: row }); if (!error) return data as StoryPay;
    if (error.code === 'P0001') { console.warn('A story run was refused:', error.message); return null; } // the database's own rules
    throw error;
  },
};
