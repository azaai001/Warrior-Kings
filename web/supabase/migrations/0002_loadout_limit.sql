-- Players write their own loadout, so cap its size. A real one is under 300 characters.
alter table public.profiles add constraint loadout_size check (loadout is null or octet_length(loadout::text) <= 1000);
