begin;

create schema if not exists pixel_war_private;
revoke all on schema pixel_war_private from public, anon, authenticated;

create table public.pixel_war_canvases (
  id integer primary key check (id = 1),
  title text not null default 'Pixel War' check (length(btrim(title)) between 1 and 80),
  width integer not null default 100 check (width between 1 and 1000),
  height integer not null default 100 check (height between 1 and 1000),
  cooldown_seconds integer not null default 5 check (cooldown_seconds between 1 and 300),
  version bigint not null default 0
);
create table pixel_war_private.members (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (length(username) between 1 and 150),
  is_admin boolean not null default false,
  can_rename boolean not null default false,
  next_place_at timestamptz
);
create unique index members_username_unique on pixel_war_private.members (lower(username));
create table public.pixel_war_pixels (
  canvas_id integer not null references public.pixel_war_canvases(id),
  x integer not null check (x >= 0), y integer not null check (y >= 0),
  color text not null check (color in ('#FFFFFF','#000000','#FF4500','#FFA800','#FFD635','#00A368','#00CC78','#7EED56','#00756F','#009EAA','#2450A4','#3690EA','#51E9F4','#811E9F','#B44AC0','#FF99AA')),
  primary key (canvas_id, x, y)
);
create table public.pixel_war_placements (
  id bigint generated always as identity primary key,
  canvas_id integer not null references public.pixel_war_canvases(id),
  user_id uuid references auth.users(id) on delete set null,
  username text not null,
  x integer not null, y integer not null, color text not null,
  version bigint not null,
  created_at timestamptz not null default now(),
  unique (canvas_id, version)
);
create index placements_user_index on public.pixel_war_placements (canvas_id, username);
insert into public.pixel_war_canvases (id) values (1);

alter table public.pixel_war_canvases enable row level security;
alter table public.pixel_war_pixels enable row level security;
alter table public.pixel_war_placements enable row level security;
alter table pixel_war_private.members enable row level security;
revoke all on public.pixel_war_canvases, public.pixel_war_pixels, public.pixel_war_placements from public, anon, authenticated;
revoke all on all tables in schema pixel_war_private from public, anon, authenticated;
grant select on public.pixel_war_placements to anon, authenticated;
create policy "Public placement events" on public.pixel_war_placements for select to anon, authenticated using (true);

create function pixel_war_private.create_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare name text := btrim(new.raw_user_meta_data ->> 'username');
begin
  if name is null or length(name) not between 1 and 150 or name !~ '^[[:alnum:]_.@+\-]+$' then
    raise exception 'Choose a username using letters, numbers, or . @ + - _';
  end if;
  insert into pixel_war_private.members (id, username) values (new.id, name);
  return new;
end;
$$;
create trigger pixel_war_create_member after insert on auth.users
for each row execute function pixel_war_private.create_member();

create function public.pixel_war_identity() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', m.username, 'retry_after',
    case when m.is_admin then 0 else greatest(0, extract(epoch from (m.next_place_at - now()))) end)
  from pixel_war_private.members m where m.id = auth.uid();
$$;
create function public.pixel_war_canvas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'width', c.width, 'height', c.height,
    'cooldown_seconds', c.cooldown_seconds, 'can_rename', coalesce((
      select m.is_admin or m.can_rename from pixel_war_private.members m where m.id = auth.uid()), false))
  from public.pixel_war_canvases c where c.id = 1;
$$;
create function public.pixel_war_snapshot() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('width', c.width, 'height', c.height, 'version', c.version,
    'pixels', coalesce((select jsonb_agg(jsonb_build_object('x', p.x, 'y', p.y, 'color', p.color))
      from public.pixel_war_pixels p where p.canvas_id = c.id), '[]'::jsonb))
  from public.pixel_war_canvases c where c.id = 1;
$$;
create function public.pixel_war_history() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(recent) order by recent.version desc), '[]'::jsonb)
  from (select id, username, x, y, color, version, created_at
    from public.pixel_war_placements where canvas_id = 1 order by version desc limit 50) recent;
$$;
create function public.pixel_war_leaderboard() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(leaders) order by leaders.placements desc, leaders.username), '[]'::jsonb)
  from (select username, count(*) as placements from public.pixel_war_placements
    where canvas_id = 1 group by username order by placements desc, username limit 10) leaders;
$$;

create function public.pixel_war_place(p_x integer, p_y integer, p_color text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  board public.pixel_war_canvases;
  member pixel_war_private.members;
  placed_at timestamptz;
  event jsonb;
  wait_seconds integer;
begin
  if auth.uid() is null then raise sqlstate 'PT401' using message = 'Sign in to place a pixel.'; end if;
  select * into board from public.pixel_war_canvases where id = 1 for update;
  select * into member from pixel_war_private.members where id = auth.uid() for update;
  if not found then raise sqlstate 'PT403' using message = 'Account profile is unavailable.'; end if;
  if p_x is null or p_y is null or p_x < 0 or p_y < 0 or p_x >= board.width or p_y >= board.height then
    raise sqlstate 'PT400' using message = 'Coordinates are outside this canvas.';
  end if;
  if p_color is null or p_color not in ('#FFFFFF','#000000','#FF4500','#FFA800','#FFD635','#00A368','#00CC78','#7EED56','#00756F','#009EAA','#2450A4','#3690EA','#51E9F4','#811E9F','#B44AC0','#FF99AA') then
    raise sqlstate 'PT400' using message = 'Choose a palette color.';
  end if;
  placed_at := clock_timestamp();
  if not member.is_admin and member.next_place_at > placed_at then
    wait_seconds := ceil(extract(epoch from member.next_place_at - placed_at));
    raise sqlstate 'PT429' using message = 'Placement cooldown is active.', detail = wait_seconds::text;
  end if;
  insert into public.pixel_war_pixels (canvas_id, x, y, color) values (1, p_x, p_y, p_color)
    on conflict (canvas_id, x, y) do update set color = excluded.color;
  update public.pixel_war_canvases set version = version + 1 where id = 1 returning version into board.version;
  insert into public.pixel_war_placements (canvas_id, user_id, username, x, y, color, version, created_at)
    values (1, member.id, member.username, p_x, p_y, p_color, board.version, placed_at);
  update pixel_war_private.members set next_place_at = case when member.is_admin then null
    else placed_at + make_interval(secs => board.cooldown_seconds) end where id = member.id;
  event := jsonb_build_object('type', 'pixel', 'x', p_x, 'y', p_y, 'color', p_color,
    'version', board.version, 'username', member.username);
  return jsonb_build_object('event', event, 'retry_after', case when member.is_admin then 0 else board.cooldown_seconds end, 'realtime', true);
end;
$$;
create function public.pixel_war_rename(p_title text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise sqlstate 'PT401' using message = 'Sign in to rename the canvas.'; end if;
  if not exists (select 1 from pixel_war_private.members where id = auth.uid() and (is_admin or can_rename)) then
    raise sqlstate 'PT403' using message = 'Only administrators and moderators may rename this canvas.';
  end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 80 then
    raise sqlstate 'PT400' using message = 'Enter a title between 1 and 80 characters.';
  end if;
  update public.pixel_war_canvases set title = btrim(p_title) where id = 1;
  return public.pixel_war_canvas();
end;
$$;

revoke all on function pixel_war_private.create_member() from public, anon, authenticated;
revoke all on function public.pixel_war_identity(), public.pixel_war_canvas(), public.pixel_war_snapshot(),
 public.pixel_war_history(), public.pixel_war_leaderboard(), public.pixel_war_place(integer,integer,text),
 public.pixel_war_rename(text) from public, anon, authenticated;
grant execute on function public.pixel_war_canvas(), public.pixel_war_snapshot(), public.pixel_war_history(),
 public.pixel_war_leaderboard() to anon, authenticated;
grant execute on function public.pixel_war_identity(), public.pixel_war_place(integer,integer,text),
 public.pixel_war_rename(text) to authenticated;
alter publication supabase_realtime add table public.pixel_war_placements;

commit;
