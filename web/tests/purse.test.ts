import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ITEMS, starterEquipped, starterOwned } from '../src/economy/catalog';
import { ARENA, CACHES, CHALLENGES, CHAPTER_IDS, sumLines } from '../src/economy/earn';
import { validateStoryClaim } from '../src/economy/validate';
import { credit, emptyWallet, type Wallet } from '../src/economy/wallet';

/** The migrations on a real Postgres, with the few things Supabase adds that they rely on. */
const db = new PGlite(), ME = '00000000-0000-0000-0000-000000000001', OTHER = '00000000-0000-0000-0000-000000000002';
const dir = new URL('../supabase/migrations/', import.meta.url);
beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
}, 60_000);
beforeEach(async () => { await db.exec(`reset role; delete from auth.users; insert into auth.users values ('${ME}'), ('${OTHER}')`); });

const as = (role: string, uid = '') => db.exec(`reset role; select set_config('request.uid', '${uid}', false); set role ${role}`);
const call = async <T = Wallet>(fn: string, ...args: unknown[]) => (await db.query<{ r: T }>(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args)).rows[0].r;
type Claim = { wallet: Wallet; lines: { cowries: number; manillas: number; why: string }[] };
/** What the match server sends once it has replayed a run. The account is made old enough to have played it. */
const row = (n: number, chapter: string, more = {}) => ({ player: ME, run: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, chapter, seconds: 200, arrived: new Date(Date.now() - 86_400_000 + n * 600_000).toISOString(), kill_cowries: 500, caches: CACHES.map((c) => c.id), challenges: CHALLENGES.map((c) => c.id), ...more });
const old = () => db.exec(`reset role; update public.profiles set created_at = now() - interval '2 days'`);
const give = async (cowries: number, manillas = 0) => { await db.exec(`reset role; update public.profiles set cowries = ${cowries}, manillas = ${manillas} where id = '${ME}'`); await as('authenticated', ME); };

describe('the purse in the database', () => {
  it('has the same stall, prices and first kit as the game', async () => {
    const { rows } = await db.query('select id, slot, currency, price from public.cosmetics order by id');
    expect(rows).toEqual(ITEMS.map(({ id, slot, currency, price }) => ({ id, slot, currency, price })).sort((a, b) => (a.id < b.id ? -1 : 1)));
    const p = (await db.query<{ owned: string[]; equipped: object }>(`select owned, equipped from public.profiles where id = '${ME}'`)).rows[0];
    expect(p.owned).toEqual(starterOwned()); expect(p.equipped).toEqual(starterEquipped());
  });

  it('pays every chapter what the game shows a guest, first time and again', async () => {
    await old(); await as('service_role'); let guest = emptyWallet(), n = 0;
    for (const chapter of CHAPTER_IDS) for (let k = 0; k < 2; k++) {
      const r = row(++n, chapter), { wallet, lines } = await call<Claim>('record_story', r), mine = validateStoryClaim(guest, { chapter, finished: true, killCowries: 500, caches: r.caches, challenges: r.challenges }); if (!mine.ok) throw new Error(mine.error);
      const add = sumLines(mine.lines), capped = k ? Math.min(add.cowries, Math.max(0, ARENA.dailyCap - (n / 2 - 1) * 100)) : add.cowries;
      expect(sumLines(lines), `${chapter} ${k}`).toEqual({ ...add, cowries: capped });
      guest = { ...credit(guest, capped, add.manillas), chapters: [...new Set([...guest.chapters, chapter])], caches: [...guest.caches, ...mine.caches], challenges: [...guest.challenges, ...mine.challenges] };
      expect([wallet.cowries, wallet.manillas]).toEqual([guest.cowries, guest.manillas]);
    }
    await expect(call('record_story', row(99, 'atlantis'))).rejects.toThrow('Unknown chapter'); await expect(call('record_story', { ...row(99, 'return'), player: '00000000-0000-0000-0000-000000000009' })).rejects.toThrow('No such player');
  });

  it('pays a run once, however often it is sent', async () => {
    await old(); await as('service_role'); const first = await call<Claim>('record_story', row(1, 'return')), again = await call<Claim>('record_story', row(1, 'return'));
    expect(again).toEqual(first); expect(sumLines(first.lines).cowries).toBeGreaterThan(50);
  });

  it('refuses more play than there was time for', async () => {
    await as('service_role'); const now = () => new Date().toISOString();
    await expect(call('record_story', row(1, 'return', { arrived: now(), seconds: 300 }))).rejects.toThrow('longer than the time');
    await call('record_story', row(1, 'return', { arrived: now(), seconds: 100 })); await expect(call('record_story', row(2, 'mother', { arrived: now(), seconds: 130 }))).rejects.toThrow('longer than the time');
    await expect(call('record_story', row(3, 'mother', { arrived: new Date(Date.now() + 9e6).toISOString() }))).rejects.toThrow('no time'); await expect(call('record_story', row(4, 'mother', { seconds: null }))).rejects.toThrow('no time');
  });

  it('shares one daily limit between the arena and chapters played again', async () => {
    await old(); await as('service_role');
    const match = (cowries: number) => call<{ cowries: number }[]>('record_arena_rewards', JSON.stringify([{ user_id: ME, cowries, manillas: 0 }, { user_id: OTHER, cowries: 5, manillas: 1 }]));
    for (const n of [60, 60, 60, 60, 60, 50]) expect((await match(n))[0].cowries).toBe(n);
    expect(sumLines((await call<Claim>('record_story', row(1, 'mother', { caches: [], challenges: [] }))).lines).cowries).toBe(130);
    expect(sumLines((await call<Claim>('record_story', row(2, 'mother', { caches: [], challenges: [] }))).lines).cowries).toBe(10);
    expect((await call<Claim>('record_story', row(3, 'mother', { caches: [], challenges: [] }))).lines).toEqual([{ cowries: 0, manillas: 0, why: 'Daily limit reached' }]);
    expect(await match(50)).toEqual([{ user_id: ME, cowries: 0, manillas: 0 }, { user_id: OTHER, cowries: 5, manillas: 1 }]);
  });

  it('sells once, for enough money, and dresses only in what is owned', async () => {
    await give(80); expect((await call('buy_cosmetic', 'armor-bronze')).cowries).toBe(0);
    await expect(call('buy_cosmetic', 'armor-bronze')).rejects.toThrow('Already owned'); await expect(call('buy_cosmetic', 'ada-brass')).rejects.toThrow('Not enough cowries'); await expect(call('buy_cosmetic', 'mask-idia')).rejects.toThrow('does not sell');
    expect((await call('equip_cosmetic', 'armor', 'armor-bronze')).equipped.armor).toBe('armor-bronze');
    await expect(call('equip_cosmetic', 'ada', 'armor-bronze')).rejects.toThrow('does not fit'); await expect(call('equip_cosmetic', 'ada', 'ada-brass')).rejects.toThrow('Buy it first');
  });

  it('keeps nothing a browser could use to claim rewards', async () => {
    const { rows } = await db.query<{ f: string }>(`select p.proname as f from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype order by 1`);
    expect(rows.map((r) => r.f)).toEqual(['buy_cosmetic', 'equip_cosmetic', 'leaderboard']);
  });

  it('lets nobody write a purse, pay themselves, or act without an account', async () => {
    await as('authenticated', ME);
    for (const q of ['update public.profiles set cowries = 9', 'update public.profiles set owned = owned', `insert into public.cosmetics values ('x', 'ada', 'cowries', 1)`, 'select * from public.manilla_payments', `select public.record_arena_rewards('[]')`, `select public.record_story('{}')`, 'select * from public.story_runs', `insert into public.story_runs values ('${ME}', '${ME}', 'return', 1, now())`, `select public.credit_manillas_from_payment('a', '${ME}', 5)`]) await expect(db.query(q), q).rejects.toThrow('permission denied');
    await db.query(`update public.profiles set name = 'Asoro' where id = '${ME}'`);
    await as('anon'); for (const q of [`select public.buy_cosmetic('ada-brass')`, `select public.record_story('{}')`, 'select * from public.story_runs']) await expect(db.query(q), q).rejects.toThrow('permission denied');
  });
});
