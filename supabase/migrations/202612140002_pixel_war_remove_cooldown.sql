begin;

create index if not exists placements_user_version_index
  on public.pixel_war_placements (canvas_id, user_id, version desc);

create or replace function public.pixel_war_identity() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', m.username, 'retry_after', 0)
  from pixel_war_private.members m where m.id = auth.uid();
$$;

create or replace function public.pixel_war_canvas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'width', c.width, 'height', c.height,
    'cooldown_seconds', 0, 'can_rename', coalesce((
      select m.is_admin or m.can_rename from pixel_war_private.members m where m.id = auth.uid()), false))
  from public.pixel_war_canvases c where c.id = 1;
$$;

create or replace function public.pixel_war_place(p_x integer, p_y integer, p_color text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  board public.pixel_war_canvases;
  member pixel_war_private.members;
  placed_at timestamptz;
  event jsonb;
begin
  if auth.uid() is null then raise sqlstate 'PT401' using message = 'Sign in to place a pixel.'; end if;
  select * into board from public.pixel_war_canvases where id = 1 for update;
  select * into member from pixel_war_private.members where id = auth.uid() for update;
  if not found then raise sqlstate 'PT403' using message = 'Account profile is unavailable.'; end if;
  if p_x is null or p_y is null or p_x < 0 or p_y < 0 or p_x >= board.width or p_y >= board.height then
    raise sqlstate 'PT400' using message = 'Coordinates are outside this canvas.';
  end if;
  if p_color is null or p_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise sqlstate 'PT400' using message = 'Choose a six-digit hex color.';
  end if;
  p_color := upper(p_color);
  placed_at := clock_timestamp();
  insert into public.pixel_war_pixels (canvas_id, x, y, color) values (1, p_x, p_y, p_color)
    on conflict (canvas_id, x, y) do update set color = excluded.color;
  update public.pixel_war_canvases set version = version + 1 where id = 1 returning version into board.version;
  insert into public.pixel_war_placements (canvas_id, user_id, username, x, y, color, version, created_at)
    values (1, member.id, member.username, p_x, p_y, p_color, board.version, placed_at);
  event := jsonb_build_object('type', 'pixel', 'x', p_x, 'y', p_y, 'color', p_color,
    'version', board.version, 'username', member.username);
  return jsonb_build_object('event', event, 'retry_after', 0, 'realtime', true);
end;
$$;

commit;
