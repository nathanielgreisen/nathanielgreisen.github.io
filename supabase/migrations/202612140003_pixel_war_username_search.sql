begin;

create function public.pixel_war_search_usernames(p_prefix text, p_after text default null)
returns table (username text)
language sql stable security definer set search_path = '' as $$
  with matching_names as (
    select member.username
    from pixel_war_private.members member
    join auth.users account on account.id = member.id
    where account.email_confirmed_at is not null
      and starts_with(lower(member.username), lower(p_prefix))
    union
    select placement.username
    from public.pixel_war_placements placement
    where placement.canvas_id = 1
      and starts_with(lower(placement.username), lower(p_prefix))
  )
  select matching_names.username
  from matching_names
  where char_length(p_prefix) between 1 and 150
    and (p_after is null or matching_names.username > p_after)
  order by matching_names.username
  limit 250;
$$;

revoke all on function public.pixel_war_search_usernames(text, text) from public, anon, authenticated;
grant execute on function public.pixel_war_search_usernames(text, text) to anon, authenticated;

commit;
