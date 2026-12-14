begin;

alter table public.pixel_war_pixels
  drop constraint pixel_war_pixels_color_check,
  add constraint pixel_war_pixels_color_check check (color ~ '^#[0-9A-F]{6}$');

alter table public.pixel_war_placements
  add constraint pixel_war_placements_color_check check (color ~ '^#[0-9A-F]{6}$');

create or replace function public.pixel_war_place(p_x integer, p_y integer, p_color text) returns jsonb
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
  if p_color is null or p_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise sqlstate 'PT400' using message = 'Choose a six-digit hex color.';
  end if;
  p_color := upper(p_color);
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

commit;
