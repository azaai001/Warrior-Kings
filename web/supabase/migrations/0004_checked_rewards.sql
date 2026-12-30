-- Money may only come from play that the match server saw or replayed. Everything here used to believe the browser:
-- it could claim any chapter, any match against bots, and any guest purse with everything on the stall already owned.
drop function if exists public.claim_story(jsonb);
drop function if exists public.claim_arena_offline(jsonb);
drop function if exists public.merge_guest(jsonb);

create or replace function public.wallet_row(p public.profiles)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cowries', p.cowries, 'manillas', p.manillas, 'owned', to_jsonb(p.owned), 'equipped', p.equipped,
    'chapters', to_jsonb(p.chapters), 'challenges', to_jsonb(p.challenges), 'caches', to_jsonb(p.caches),
    'arenaDay', coalesce(p.arena_day::text, ''), 'arenaToday', p.arena_today
  );
$$;
revoke execute on function public.wallet_row(public.profiles) from public, anon, authenticated;
alter table public.profiles drop column if exists guest_merged;

-- Every run that was paid and what for, so that none is paid twice and a repeated request gets the same answer.
create table public.story_runs (
  user_id uuid not null references public.profiles on delete cascade,
  run uuid not null,
  chapter text not null,
  seconds integer not null check (seconds between 1 and 4000),
  arrived timestamptz not null,
  lines jsonb not null default '[]',
  primary key (user_id, run)
);
create index on public.story_runs (user_id, arrived desc);
alter table public.story_runs enable row level security; -- and no policy: players have no business here
revoke all on public.story_runs from public, anon, authenticated;
grant select on public.story_runs to service_role;

-- Called by the match server with what it saw when it replayed the run.
create function public.record_story(result jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r record; p public.profiles; first boolean; since timestamptz; day date := (now() at time zone 'utc')::date; today int;
  pay_kills int; pay_finish int; fresh_caches text[]; fresh_challenges text[]; n_caches int; n_challenges int; lines jsonb := '[]'::jsonb;
begin
  select * into r from jsonb_to_record(result) as x(player uuid, run uuid, chapter text, seconds int, arrived timestamptz, kill_cowries int, caches text[], challenges text[]);
  select * into p from public.profiles where id = r.player for update;
  if not found then raise exception 'No such player.'; end if;
  if r.chapter is null or r.chapter not in ('return','conqueror','mother','conference','refusal','waterside','invasion','taken') then raise exception 'Unknown chapter.'; end if;
  select s.lines into lines from public.story_runs s where s.user_id = r.player and s.run = r.run;
  if found then return jsonb_build_object('wallet', public.wallet_row(p), 'lines', lines); end if;
  lines := '[]'::jsonb;
  -- Nobody can play longer than the time that has passed. Two minutes of grace, for a server that had to wake up.
  select coalesce(max(s.arrived), p.created_at) into since from public.story_runs s where s.user_id = r.player;
  if r.seconds is null or r.arrived is null or r.arrived > now() + interval '1 minute' then raise exception 'This run has no time.'; end if;
  if r.seconds > extract(epoch from r.arrived - since) + 120 then raise exception 'This run is longer than the time since the last one.'; end if;

  first := r.chapter <> all(p.chapters);
  today := case when p.arena_day = day then p.arena_today else 0 end;
  pay_kills := least(80, greatest(0, coalesce(r.kill_cowries, 0))); pay_finish := case when first then 50 else 20 end;
  -- Playing again counts towards the same daily limit as the arena. A first finish never does.
  if not first then pay_finish := least(pay_finish, greatest(0, 360 - today)); pay_kills := least(pay_kills, greatest(0, 360 - today - pay_finish)); today := today + pay_finish + pay_kills; end if;
  fresh_caches := array(select distinct x from unnest(r.caches) x where x like 'cache-' || r.chapter || '-%' and x <> all(p.caches));
  fresh_challenges := array(select distinct x from unnest(r.challenges) x where x like r.chapter || '-%' and x <> all(p.challenges));
  n_caches := cardinality(fresh_caches); n_challenges := cardinality(fresh_challenges);

  if pay_kills > 0 then lines := lines || jsonb_build_object('cowries', pay_kills, 'manillas', 0, 'why', 'Invaders defeated'); end if;
  lines := lines || jsonb_build_object('cowries', pay_finish, 'manillas', 0, 'why', case when first then 'Chapter finished' when pay_finish = 0 then 'Daily limit reached' else 'Chapter played again' end);
  if n_caches > 0 then lines := lines || jsonb_build_object('cowries', n_caches * 15, 'manillas', 0, 'why', case when n_caches = 1 then 'Cowrie cache' else n_caches || ' cowrie caches' end); end if;
  if first then lines := lines || jsonb_build_object('cowries', 0, 'manillas', 2, 'why', 'First time finishing this chapter'); end if;
  if n_challenges > 0 then lines := lines || jsonb_build_object('cowries', 0, 'manillas', n_challenges, 'why', case when n_challenges = 1 then 'Chapter challenge' else n_challenges || ' chapter challenges' end); end if;

  insert into public.story_runs (user_id, run, chapter, seconds, arrived, lines) values (r.player, r.run, r.chapter, r.seconds, r.arrived, lines);
  update public.profiles set
    cowries = p.cowries + pay_kills + pay_finish + n_caches * 15, manillas = p.manillas + case when first then 2 else 0 end + n_challenges,
    chapters = case when first then array_append(p.chapters, r.chapter) else p.chapters end,
    caches = p.caches || fresh_caches, challenges = p.challenges || fresh_challenges, arena_day = day, arena_today = today
  where id = r.player returning * into p;
  return jsonb_build_object('wallet', public.wallet_row(p), 'lines', lines);
end $$;
revoke execute on function public.record_story(jsonb) from public, anon, authenticated;
grant execute on function public.record_story(jsonb) to service_role;
