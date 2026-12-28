-- Player profiles, match history and leaderboard.
-- Players may read public stats and change their own name and loadout. XP and match results can only be
-- written by the match server (service role) through record_match().

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default 'Nameless' check (char_length(name) between 1 and 16),
  xp integer not null default 0 check (xp >= 0),
  kills integer not null default 0,
  deaths integer not null default 0,
  wins integer not null default 0,
  matches integer not null default 0,
  headshots integer not null default 0,
  loadout jsonb,
  created_at timestamptz not null default now()
);

create table public.match_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  mode text not null check (mode in ('tdm', 'ffa', 'snd', 'dom')),
  won boolean not null,
  kills integer not null, deaths integer not null, assists integer not null, headshots integer not null,
  score integer not null, xp integer not null check (xp between 0 and 50000),
  played_at timestamptz not null default now()
);
create index on public.match_results (user_id, played_at desc);
create index on public.profiles (xp desc);

alter table public.profiles enable row level security;
alter table public.match_results enable row level security;

create policy "own profile is readable" on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile is editable" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "own results are readable" on public.match_results for select to authenticated using (user_id = auth.uid());

-- Row policies do not limit columns, so column grants do: a client can never write its own XP.
revoke insert, update, delete on public.profiles, public.match_results from anon, authenticated;
grant update (name, loadout) on public.profiles to authenticated;

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.record_match(results jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.match_results (user_id, mode, won, kills, deaths, assists, headshots, score, xp)
  select user_id, mode, won, kills, deaths, assists, headshots, score, xp
  from jsonb_to_recordset(results) as r(user_id uuid, mode text, won boolean, kills int, deaths int, assists int, headshots int, score int, xp int);

  update public.profiles p set
    xp = p.xp + r.xp, kills = p.kills + r.kills, deaths = p.deaths + r.deaths, headshots = p.headshots + r.headshots,
    wins = p.wins + r.won::int, matches = p.matches + 1
  from jsonb_to_recordset(results) as r(user_id uuid, won boolean, kills int, deaths int, headshots int, xp int)
  where p.id = r.user_id;
end $$;
revoke execute on function public.record_match(jsonb) from public, anon, authenticated;
grant execute on function public.record_match(jsonb) to service_role;

-- Public leaderboard: only the columns worth showing, no user ids.
create function public.leaderboard(top integer default 20)
returns table (name text, xp integer, kills integer, deaths integer, wins integer, matches integer)
language sql stable security definer set search_path = '' as $$
  select name, xp, kills, deaths, wins, matches from public.profiles where matches > 0 order by xp desc limit least(greatest(top, 1), 100);
$$;
grant execute on function public.leaderboard(integer) to anon, authenticated;
