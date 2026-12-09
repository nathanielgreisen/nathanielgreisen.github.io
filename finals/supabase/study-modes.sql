begin;

alter table public.finals_progress
  add column if not exists study jsonb not null default '{}'::jsonb
  check (jsonb_typeof(study) = 'object');

grant update (study) on public.finals_progress to authenticated;

commit;
