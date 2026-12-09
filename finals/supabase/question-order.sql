begin;

alter table public.finals_progress
  add column if not exists question_order jsonb
  check (question_order is null or jsonb_typeof(question_order) = 'array');

grant update (question_order) on public.finals_progress to authenticated;

commit;
