begin;

create table public.finals_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 32000),
  updated_at timestamptz not null default now(),
  revision integer not null default 0 check (revision >= 0)
);

create index finals_notes_owner_updated_idx
  on public.finals_notes (user_id, updated_at desc, id);

alter table public.finals_notes enable row level security;
revoke all on public.finals_notes from public, anon, authenticated;
grant select on public.finals_notes to authenticated;
grant insert (id, title, body), update (title, body) on public.finals_notes to authenticated;

create policy "Read own finals notes"
  on public.finals_notes for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Create own finals notes"
  on public.finals_notes for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own finals notes"
  on public.finals_notes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.update_finals_note_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  new.revision := old.revision + 1;
  return new;
end;
$$;

revoke all on function public.update_finals_note_stamp() from public, anon, authenticated;

create trigger finals_note_stamp
  before update on public.finals_notes
  for each row execute function public.update_finals_note_stamp();

commit;
