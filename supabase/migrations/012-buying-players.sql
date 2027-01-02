-- Migration 012 — buying players: regens and buying back former players.
-- Run AFTER 011. Supabase → SQL Editor → New query → paste everything → Run.
-- Only ADDS things: no existing row is changed or deleted. Safe to run more than once.

-- 1. A new kind of transfer: "bought" (a regen, or buying back one of our former players)
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'player_moves'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%loan_return%'
  loop
    execute format('alter table player_moves drop constraint %I', c.conname);
  end loop;
  alter table player_moves add constraint player_moves_type_check
    check (type in ('sold', 'loan', 'loan_return', 'released', 'bought'));
end $$;

-- 2. Where a player came from: the academy (every existing player) or a regen
alter table players add column if not exists origin text not null default 'academy';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'players_origin_check') then
    alter table players add constraint players_origin_check check (origin in ('academy', 'regen'));
  end if;
end $$;

-- Make the API (PostgREST) pick up the changes straight away
notify pgrst, 'reload schema';

-- Quick check: both rows should say "ok"
select 'player_moves: bought' as item,
       case when exists (select 1 from pg_constraint where conname = 'player_moves_type_check' and pg_get_constraintdef(oid) ilike '%bought%') then 'ok' else 'MISSING' end as status
union all
select 'players.origin',
       case when exists (select 1 from information_schema.columns where table_name = 'players' and column_name = 'origin') then 'ok' else 'MISSING' end;
