-- Cowries and brass manillas. Clients may read their own purse. They cannot write balances,
-- owned items or equipped cosmetics except through the functions below.

alter table public.profiles
  add column if not exists cowries integer not null default 0 check (cowries >= 0),
  add column if not exists manillas integer not null default 0 check (manillas >= 0),
  add column if not exists owned text[] not null default array['armor-iron','ada-iron','eben-ivory','paint-none','banner-none','allies-plain'],
  add column if not exists equipped jsonb not null default '{"armor":"armor-iron","ada":"ada-iron","eben":"eben-ivory","paint":"paint-none","banner":"banner-none","allies":"allies-plain"}'::jsonb,
  add column if not exists chapters text[] not null default '{}',
  add column if not exists challenges text[] not null default '{}',
  add column if not exists caches text[] not null default '{}',
  add column if not exists guest_merged boolean not null default false,
  add column if not exists arena_day date,
  add column if not exists arena_today integer not null default 0 check (arena_today >= 0);

create table if not exists public.manilla_payments (
  payment_id text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  manillas integer not null check (manillas > 0 and manillas <= 100),
  created_at timestamptz not null default now()
);
alter table public.manilla_payments enable row level security;
revoke all on public.manilla_payments from anon, authenticated;

-- Catalog mirrored here so a client cannot invent an item or a price.
create table if not exists public.cosmetics (
  id text primary key,
  slot text not null check (slot in ('armor','ada','eben','paint','banner','allies')),
  currency text not null check (currency in ('cowries','manillas')),
  price integer not null check (price >= 0)
);
insert into public.cosmetics (id, slot, currency, price) values
  ('armor-iron','armor','cowries',0), ('armor-bronze','armor','cowries',80), ('armor-coral','armor','cowries',140),
  ('armor-night','armor','manillas',2), ('armor-ivory','armor','manillas',3),
  ('ada-iron','ada','cowries',0), ('ada-brass','ada','cowries',70), ('ada-coral','ada','cowries',110), ('ada-bronze','ada','manillas',2),
  ('eben-ivory','eben','cowries',0), ('eben-bronze','eben','cowries',75), ('eben-coral','eben','cowries',120), ('eben-gold','eben','manillas',2),
  ('paint-none','paint','cowries',0), ('paint-white','paint','cowries',40), ('paint-coral','paint','cowries',90), ('paint-night','paint','manillas',1),
  ('banner-none','banner','cowries',0), ('banner-benin','banner','cowries',60), ('banner-palace','banner','cowries',130), ('banner-river','banner','manillas',2),
  ('allies-plain','allies','cowries',0), ('allies-bronze','allies','cowries',100), ('allies-coral','allies','cowries',150), ('allies-night','allies','manillas',2)
on conflict (id) do nothing;
alter table public.cosmetics enable row level security;
create policy "cosmetics are readable" on public.cosmetics for select to anon, authenticated using (true);
revoke insert, update, delete on public.cosmetics from anon, authenticated;

create or replace function public.wallet_row(p public.profiles)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'cowries', p.cowries, 'manillas', p.manillas, 'owned', to_jsonb(p.owned), 'equipped', p.equipped,
    'chapters', to_jsonb(p.chapters), 'challenges', to_jsonb(p.challenges), 'caches', to_jsonb(p.caches),
    'merged', p.guest_merged, 'arenaDay', coalesce(p.arena_day::text, ''), 'arenaToday', p.arena_today
  );
$$;

create or replace function public.buy_cosmetic(item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.profiles; c public.cosmetics;
begin
  if auth.uid() is null then raise exception 'Sign in to buy.'; end if;
  select * into c from public.cosmetics where id = item;
  if not found or c.price <= 0 then raise exception 'That stall does not sell this.'; end if;
  select * into p from public.profiles where id = auth.uid() for update;
  if item = any(p.owned) then raise exception 'Already owned.'; end if;
  if c.currency = 'cowries' and p.cowries < c.price then raise exception 'Not enough cowries.'; end if;
  if c.currency = 'manillas' and p.manillas < c.price then raise exception 'Not enough manillas.'; end if;
  update public.profiles set
    cowries = cowries - case when c.currency = 'cowries' then c.price else 0 end,
    manillas = manillas - case when c.currency = 'manillas' then c.price else 0 end,
    owned = array_append(owned, item)
  where id = auth.uid() returning * into p;
  return public.wallet_row(p);
end $$;
grant execute on function public.buy_cosmetic(text) to authenticated;

create or replace function public.equip_cosmetic(slot text, item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.profiles; c public.cosmetics;
begin
  if auth.uid() is null then raise exception 'Sign in to equip.'; end if;
  select * into c from public.cosmetics where id = item;
  if not found or c.slot <> slot then raise exception 'That does not fit there.'; end if;
  select * into p from public.profiles where id = auth.uid() for update;
  if item <> all(p.owned) then raise exception 'Buy it first.'; end if;
  update public.profiles set equipped = jsonb_set(equipped, array[slot], to_jsonb(item), true) where id = auth.uid() returning * into p;
  return public.wallet_row(p);
end $$;
grant execute on function public.equip_cosmetic(text, text) to authenticated;

create or replace function public.claim_story(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles; chapter text; first boolean; kills int; kill_pay int; finish_pay int;
  cache_ids text[]; challenge_ids text[]; fresh_caches text[]; fresh_challenges text[];
  earned_c int := 0; earned_m int := 0; lines jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to claim.'; end if;
  chapter := payload->>'chapter';
  if chapter is null or chapter not in ('return','conqueror','mother','conference','refusal','waterside','invasion','taken') then raise exception 'Unknown chapter.'; end if;
  if coalesce((payload->>'finished')::boolean, false) is not true then raise exception 'The chapter is not finished.'; end if;
  select * into p from public.profiles where id = auth.uid() for update;
  first := chapter <> all(p.chapters);
  kills := least(40, greatest(0, coalesce((payload->>'kills')::int, 0)));
  kill_pay := least(80, greatest(0, coalesce((payload->>'killCowries')::int, 0)));
  finish_pay := case when first then 50 else 20 end;
  cache_ids := case chapter
    when 'return' then array['cache-return-market','cache-return-palace']
    when 'conqueror' then array['cache-conqueror-gate']
    when 'mother' then array['cache-mother-court']
    when 'refusal' then array['cache-refusal-market']
    when 'invasion' then array['cache-invasion-gate']
    when 'taken' then array['cache-taken-yard']
    else '{}' end;
  select coalesce(array_agg(x), '{}') into cache_ids from jsonb_array_elements_text(coalesce(payload->'caches', '[]'::jsonb)) as t(x)
    where x = any(cache_ids);
  select coalesce(array_agg(x), '{}') into challenge_ids from jsonb_array_elements_text(coalesce(payload->'challenges', '[]'::jsonb)) as t(x)
    where x in ('return-unfallen','return-caches','conqueror-unfallen','mother-unfallen','conference-walk','refusal-unfallen','waterside-unfallen','invasion-unfallen','taken-unfallen','taken-caches')
      and (x like chapter || '-%' or (chapter = 'conference' and x = 'conference-walk'));
  select coalesce(array_agg(x), '{}') into fresh_caches from unnest(cache_ids) as x where x <> all(p.caches);
  select coalesce(array_agg(x), '{}') into fresh_challenges from unnest(challenge_ids) as x where x <> all(p.challenges);
  if kill_pay > 0 then earned_c := earned_c + kill_pay; lines := lines || jsonb_build_array(jsonb_build_object('cowries', kill_pay, 'manillas', 0, 'why', 'Invaders defeated')); end if;
  earned_c := earned_c + finish_pay; lines := lines || jsonb_build_array(jsonb_build_object('cowries', finish_pay, 'manillas', 0, 'why', case when first then 'Chapter finished' else 'Chapter played again' end));
  if coalesce(array_length(fresh_caches, 1), 0) > 0 then
    earned_c := earned_c + array_length(fresh_caches, 1) * 15;
    lines := lines || jsonb_build_array(jsonb_build_object('cowries', array_length(fresh_caches, 1) * 15, 'manillas', 0, 'why', 'Cowrie cache'));
  end if;
  if first then earned_m := earned_m + 2; lines := lines || jsonb_build_array(jsonb_build_object('cowries', 0, 'manillas', 2, 'why', 'First time finishing this chapter')); end if;
  if coalesce(array_length(fresh_challenges, 1), 0) > 0 then
    earned_m := earned_m + array_length(fresh_challenges, 1);
    lines := lines || jsonb_build_array(jsonb_build_object('cowries', 0, 'manillas', array_length(fresh_challenges, 1), 'why', 'Chapter challenge'));
  end if;
  update public.profiles set
    cowries = p.cowries + earned_c, manillas = p.manillas + earned_m,
    chapters = case when first then array_append(p.chapters, chapter) else p.chapters end,
    caches = (select array(select distinct unnest(p.caches || fresh_caches))),
    challenges = (select array(select distinct unnest(p.challenges || fresh_challenges)))
  where id = auth.uid() returning * into p;
  return jsonb_build_object('wallet', public.wallet_row(p), 'lines', lines);
end $$;
grant execute on function public.claim_story(jsonb) to authenticated;

create or replace function public.claim_arena_offline(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles; kills int; won boolean; score int; seconds int; silent int;
  today int; earned_c int := 0; lines jsonb := '[]'::jsonb; day date := (now() at time zone 'utc')::date;
begin
  if auth.uid() is null then raise exception 'Sign in to claim.'; end if;
  select * into p from public.profiles where id = auth.uid() for update;
  kills := least(40, greatest(0, coalesce((payload->>'kills')::int, 0)));
  won := coalesce((payload->>'won')::boolean, false);
  score := least(5000, greatest(0, coalesce((payload->>'score')::int, 0)));
  seconds := least(900, greatest(0, coalesce((payload->>'seconds')::int, 0)));
  silent := greatest(0, coalesce((payload->>'silent')::int, 0));
  today := case when p.arena_day = day then p.arena_today else 0 end;
  if seconds < 40 then
    lines := jsonb_build_array(jsonb_build_object('cowries', 0, 'manillas', 0, 'why', 'Match too short'));
  elsif kills <= 0 and (score < 80 or silent > 2700) then
    earned_c := least(3, greatest(0, 360 - today));
    lines := jsonb_build_array(jsonb_build_object('cowries', earned_c, 'manillas', 0, 'why', 'Match finished, little fighting'));
  else
    earned_c := 12 + case when won then 18 else 0 end + least(16, kills) * 2;
    earned_c := least(60, earned_c, greatest(0, 360 - today));
    lines := jsonb_build_array(jsonb_build_object('cowries', earned_c, 'manillas', 0, 'why', 'Match rewards'));
  end if;
  update public.profiles set cowries = p.cowries + earned_c, arena_day = day, arena_today = today + earned_c where id = auth.uid() returning * into p;
  return jsonb_build_object('wallet', public.wallet_row(p), 'lines', lines);
end $$;
grant execute on function public.claim_arena_offline(jsonb) to authenticated;

create or replace function public.merge_guest(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.profiles; guest_c int; guest_m int;
begin
  if auth.uid() is null then raise exception 'Sign in to merge.'; end if;
  select * into p from public.profiles where id = auth.uid() for update;
  if p.guest_merged then return public.wallet_row(p); end if;
  guest_c := least(800, greatest(0, coalesce((payload->>'cowries')::int, 0)));
  guest_m := least(12, greatest(0, coalesce((payload->>'manillas')::int, 0)));
  -- The payload comes from the player's browser: money is capped, and only ids the game knows are kept.
  update public.profiles set
    cowries = p.cowries + guest_c, manillas = p.manillas + guest_m, guest_merged = true,
    owned = array(select unnest(p.owned) union select c.id from public.cosmetics c where coalesce(payload->'owned', '[]'::jsonb) ? c.id),
    chapters = array(select unnest(p.chapters) union select x from unnest(array['return','conqueror','mother','conference','refusal','waterside','invasion','taken']) x where coalesce(payload->'chapters', '[]'::jsonb) ? x),
    challenges = array(select unnest(p.challenges) union select x from unnest(array['return-unfallen','return-caches','conqueror-unfallen','mother-unfallen','conference-walk','refusal-unfallen','waterside-unfallen','invasion-unfallen','taken-unfallen','taken-caches']) x where coalesce(payload->'challenges', '[]'::jsonb) ? x),
    caches = array(select unnest(p.caches) union select x from unnest(array['cache-return-market','cache-return-palace','cache-conqueror-gate','cache-mother-court','cache-refusal-market','cache-invasion-gate','cache-taken-yard']) x where coalesce(payload->'caches', '[]'::jsonb) ? x)
  where id = auth.uid() returning * into p;
  -- Wear what the guest wore, slot by slot, and keep the account's own piece in any other slot.
  update public.profiles set equipped = p.equipped || (
    select coalesce(jsonb_object_agg(c.slot, c.id), '{}'::jsonb) from public.cosmetics c
    where c.id = payload->'equipped'->>c.slot and c.id = any(p.owned)
  ) where id = auth.uid() returning * into p;
  return public.wallet_row(p);
end $$;
grant execute on function public.merge_guest(jsonb) to authenticated;

-- Arena rewards for signed-in online matches. Called by the match server with the service role.
-- Returns what was really paid, after the daily cap, so the server can tell each player.
create or replace function public.record_arena_rewards(results jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; p public.profiles; day date := (now() at time zone 'utc')::date; today int; pay_c int; pay_m int; paid jsonb := '[]'::jsonb;
begin
  for r in select x.user_id, x.cowries as c, x.manillas as m from jsonb_to_recordset(results) as x(user_id uuid, cowries int, manillas int) order by x.user_id
  loop
    select * into p from public.profiles where id = r.user_id for update;
    if not found then continue; end if;
    today := case when p.arena_day = day then p.arena_today else 0 end;
    pay_c := least(60, greatest(0, coalesce(r.c, 0)), greatest(0, 360 - today));
    pay_m := least(5, greatest(0, coalesce(r.m, 0)));
    update public.profiles set cowries = p.cowries + pay_c, manillas = p.manillas + pay_m, arena_day = day, arena_today = today + pay_c where id = r.user_id;
    paid := paid || jsonb_build_object('user_id', r.user_id, 'cowries', pay_c, 'manillas', pay_m);
  end loop;
  return paid;
end $$;
revoke execute on function public.record_arena_rewards(jsonb) from public, anon, authenticated;
grant execute on function public.record_arena_rewards(jsonb) to service_role;

-- Disabled Stripe credit. Idempotent by payment id. Service role only.
create or replace function public.credit_manillas_from_payment(payment_id text, user_id uuid, manillas integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'Manilla purchases are not enabled.';
  -- When payments are turned on, replace the raise with:
  -- insert into public.manilla_payments values (payment_id, user_id, manillas) on conflict do nothing;
  -- if found / row inserted: update profiles set manillas = manillas + credit_manillas_from_payment.manillas where id = user_id;
end $$;
revoke execute on function public.credit_manillas_from_payment(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.credit_manillas_from_payment(text, uuid, integer) to service_role;

-- Clients still cannot write purse columns.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, loadout) on public.profiles to authenticated;

-- Postgres lets everyone run a new function. These are for signed-in players only.
revoke execute on function public.wallet_row(public.profiles) from public, anon, authenticated;
revoke execute on function public.buy_cosmetic(text), public.equip_cosmetic(text, text), public.claim_story(jsonb), public.claim_arena_offline(jsonb), public.merge_guest(jsonb) from public, anon;
