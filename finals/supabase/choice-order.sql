begin;

alter table public.finals_progress
  add column if not exists choice_order jsonb
  check (choice_order is null or jsonb_typeof(choice_order) = 'object');

grant update (choice_order) on public.finals_progress to authenticated;

commit;
