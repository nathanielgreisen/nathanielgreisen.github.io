begin;

create table if not exists public.finals_statistics (
  user_id uuid not null references auth.users(id) on delete cascade,
  course text not null check (course in ('site', 'engr2250', 'engr2270', 'chst3700')),
  bank_version integer not null check (bank_version >= 0),
  mode text not null check (mode in ('courses', 'statistics', 'practice', 'retry', 'due', 'mock')),
  question_id text not null check (length(question_id) <= 80),
  opens bigint not null default 0,
  seen bigint not null default 0,
  elapsed_ms bigint not null default 0,
  answered bigint not null default 0,
  correct bigint not null default 0,
  guessed bigint not null default 0,
  reviewed bigint not null default 0,
  started bigint not null default 0,
  completed bigint not null default 0,
  best bigint not null default 0,
  recalls bigint not null default 0,
  resets bigint not null default 0,
  primary key (user_id, course, bank_version, mode, question_id)
);

create table if not exists public.finals_statistics_batches (
  user_id uuid not null references auth.users(id) on delete cascade,
  batch_id uuid not null,
  primary key (user_id, batch_id)
);

alter table public.finals_statistics enable row level security;
alter table public.finals_statistics_batches enable row level security;
revoke all on public.finals_statistics, public.finals_statistics_batches from public, anon, authenticated;
grant select on public.finals_statistics to authenticated;

drop policy if exists "Read own finals statistics" on public.finals_statistics;
create policy "Read own finals statistics"
  on public.finals_statistics for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.record_finals_statistics(batch uuid, metrics jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then raise insufficient_privilege; end if;
  if metrics is null or jsonb_typeof(metrics) <> 'array' then raise data_exception; end if;
  if jsonb_array_length(metrics) not between 1 and 64 then raise data_exception; end if;

  insert into public.finals_statistics_batches (user_id, batch_id)
  values (owner_id, batch)
  on conflict do nothing;
  if not found then return; end if;

  insert into public.finals_statistics as saved (
    user_id, course, bank_version, mode, question_id, opens, seen, elapsed_ms, answered,
    correct, guessed, reviewed, started, completed, best, recalls, resets
  )
  select owner_id, course, bank_version, mode, question_id,
    greatest(0, least(coalesce(opens, 0), 10000)), greatest(0, least(coalesce(seen, 0), 10000)),
    greatest(0, least(coalesce(elapsed_ms, 0), 86400000)), greatest(0, least(coalesce(answered, 0), 10000)),
    greatest(0, least(coalesce(correct, 0), coalesce(answered, 0), 10000)), greatest(0, least(coalesce(guessed, 0), coalesce(answered, 0), 10000)),
    greatest(0, least(coalesce(reviewed, 0), 10000)), greatest(0, least(coalesce(started, 0), 10000)),
    greatest(0, least(coalesce(completed, 0), 10000)), greatest(0, least(coalesce(best, 0), 128)),
    greatest(0, least(coalesce(recalls, 0), 10000)), greatest(0, least(coalesce(resets, 0), 10000))
  from jsonb_to_recordset(metrics) as incoming (
    course text, bank_version integer, mode text, question_id text, opens bigint, seen bigint,
    elapsed_ms bigint, answered bigint, correct bigint, guessed bigint, reviewed bigint,
    started bigint, completed bigint, best bigint, recalls bigint, resets bigint
  )
  order by course, bank_version, mode, question_id
  on conflict (user_id, course, bank_version, mode, question_id) do update set
    opens = saved.opens + excluded.opens, seen = saved.seen + excluded.seen,
    elapsed_ms = saved.elapsed_ms + excluded.elapsed_ms, answered = saved.answered + excluded.answered,
    correct = saved.correct + excluded.correct, guessed = saved.guessed + excluded.guessed,
    reviewed = saved.reviewed + excluded.reviewed, started = saved.started + excluded.started,
    completed = saved.completed + excluded.completed, best = greatest(saved.best, excluded.best),
    recalls = saved.recalls + excluded.recalls, resets = saved.resets + excluded.resets;
end;
$$;

revoke all on function public.record_finals_statistics(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_finals_statistics(uuid, jsonb) to authenticated;

commit;
