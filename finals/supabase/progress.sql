begin;

create table public.finals_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course text not null check (course in ('engr2250', 'engr2270', 'chst3700')),
  bank_version integer not null check (bank_version > 0),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  revision integer not null default 0 check (revision >= 0),
  primary key (user_id, course, bank_version)
);

alter table public.finals_progress enable row level security;
revoke all on public.finals_progress from public, anon, authenticated;
grant select, insert on public.finals_progress to authenticated;
grant update (answers, revision) on public.finals_progress to authenticated;

create policy "Read own finals progress"
  on public.finals_progress for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Create own finals progress"
  on public.finals_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own finals progress"
  on public.finals_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
