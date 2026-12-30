import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ITEMS, SLOTS, starterEquipped, starterOwned } from '../src/economy/catalog';
import { ARENA, CACHES, CHALLENGES, CHAPTER_IDS, arenaPayout, sumLines } from '../src/economy/earn';
import { validateStoryClaim } from '../src/economy/validate';
import { credit, emptyWallet, mergeGuest, sanitizeWallet, type Wallet } from '../src/economy/wallet';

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
const give = async (cowries: number, manillas = 0) => { await db.exec(`reset role; update public.profiles set cowries = ${cowries}, manillas = ${manillas} where id = '${ME}'`); await as('authenticated', ME); };

describe('the purse in the database', () => {
  it('has the same stall, prices and first kit as the game', async () => {
    const { rows } = await db.query('select id, slot, currency, price from public.cosmetics order by id');
    expect(rows).toEqual(ITEMS.map(({ id, slot, currency, price }) => ({ id, slot, currency, price })).sort((a, b) => (a.id < b.id ? -1 : 1)));
    const p = (await db.query<{ owned: string[]; equipped: object }>(`select owned, equipped from public.profiles where id = '${ME}'`)).rows[0];
    expect(p.owned).toEqual(starterOwned()); expect(p.equipped).toEqual(starterEquipped());
  });

  it('pays every chapter what the game shows a guest, first time and again', async () => {
    await as('authenticated', ME); let guest = emptyWallet();
    for (const chapter of CHAPTER_IDS) for (let k = 0; k < 2; k++) {
      const claim = { chapter, finished: true, kills: 12, killCowries: 500, caches: CACHES.map((c) => c.id), challenges: CHALLENGES.map((c) => c.id) };
      const { wallet, lines } = await call<Claim>('claim_story', claim), mine = validateStoryClaim(guest, claim); if (!mine.ok) throw new Error(mine.error);
      expect(sumLines(lines), `${chapter} ${k}`).toEqual(sumLines(mine.lines));
      const add = sumLines(mine.lines); guest = { ...credit(guest, add.cowries, add.manillas), chapters: [...new Set([...guest.chapters, chapter])], caches: [...guest.caches, ...mine.caches], challenges: [...guest.challenges, ...mine.challenges] };
      expect([wallet.cowries, wallet.manillas]).toEqual([guest.cowries, guest.manillas]);
    }
    await expect(call('claim_story', { finished: true })).rejects.toThrow('Unknown chapter'); await expect(call('claim_story', { chapter: 'return' })).rejects.toThrow('not finished');
  });

  it('pays the arena by the same rules, and stops at the daily cap', async () => {
    await as('authenticated', ME);
    for (const run of [{ kills: 5, won: true, score: 300, seconds: 100, silent: 0 }, { kills: 40, won: true, score: 900, seconds: 300, silent: 0 }, { kills: 0, won: false, score: 0, seconds: 300, silent: 0 }, { kills: 9, won: true, score: 300, seconds: 10, silent: 0 }]) expect(sumLines((await call<Claim>('claim_arena_offline', run)).lines)).toEqual(sumLines(arenaPayout(run)));
    let w = emptyWallet(); for (let i = 0; i < 8; i++) w = (await call<Claim>('claim_arena_offline', { kills: 40, won: true, score: 900, seconds: 300, silent: 0 })).wallet;
    expect(w.cowries).toBe(ARENA.dailyCap);
    await as('service_role');
    expect(await call('record_arena_rewards', JSON.stringify([{ user_id: ME, cowries: 50, manillas: 1 }, { user_id: OTHER, cowries: 50, manillas: 0 }]))).toEqual([{ user_id: ME, cowries: 0, manillas: 1 }, { user_id: OTHER, cowries: 50, manillas: 0 }]);
  });

  it('sells once, for enough money, and dresses only in what is owned', async () => {
    await give(80); expect((await call('buy_cosmetic', 'armor-bronze')).cowries).toBe(0);
    await expect(call('buy_cosmetic', 'armor-bronze')).rejects.toThrow('Already owned'); await expect(call('buy_cosmetic', 'ada-brass')).rejects.toThrow('Not enough cowries'); await expect(call('buy_cosmetic', 'mask-idia')).rejects.toThrow('does not sell');
    expect((await call('equip_cosmetic', 'armor', 'armor-bronze')).equipped.armor).toBe('armor-bronze');
    await expect(call('equip_cosmetic', 'ada', 'armor-bronze')).rejects.toThrow('does not fit'); await expect(call('equip_cosmetic', 'ada', 'ada-brass')).rejects.toThrow('Buy it first');
  });

  it('joins a guest purse once, as the game does, and drops what it does not know', async () => {
    await give(10, 1);
    const guest = sanitizeWallet({ cowries: 5000, manillas: 40, owned: ['armor-bronze'], equipped: { armor: 'armor-bronze' }, chapters: ['return'], challenges: ['return-unfallen'], caches: ['cache-return-market'] }), mine = mergeGuest({ ...emptyWallet(), cowries: 10, manillas: 1 }, guest);
    const got = await call('merge_guest', { ...guest, owned: [...guest.owned, 'mask-idia'], chapters: ['return', 'atlantis'], caches: ['cache-return-market', 'x'.repeat(5000)] });
    for (const w of [got, mine]) for (const k of ['owned', 'chapters', 'challenges', 'caches'] as const) w[k].sort();
    expect(got).toEqual(mine); expect(Object.keys(got.equipped).sort()).toEqual([...SLOTS].sort());
    expect((await call('merge_guest', guest)).cowries).toBe(got.cowries);
  });

  it('lets nobody write a purse, pay themselves, or act without an account', async () => {
    await as('authenticated', ME);
    for (const q of ['update public.profiles set cowries = 9', 'update public.profiles set owned = owned', `insert into public.cosmetics values ('x', 'ada', 'cowries', 1)`, 'select * from public.manilla_payments', `select public.record_arena_rewards('[]')`, `select public.credit_manillas_from_payment('a', '${ME}', 5)`]) await expect(db.query(q), q).rejects.toThrow('permission denied');
    await db.query(`update public.profiles set name = 'Asoro' where id = '${ME}'`);
    await as('anon'); for (const q of [`select public.buy_cosmetic('ada-brass')`, `select public.claim_story('{}')`, `select public.merge_guest('{}')`]) await expect(db.query(q), q).rejects.toThrow('permission denied');
  });
});
