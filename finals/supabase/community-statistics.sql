begin;

create table if not exists public.finals_leaderboard_key (
  singleton boolean primary key default true check (singleton),
  salt uuid not null default gen_random_uuid()
);

insert into public.finals_leaderboard_key (singleton) values (true) on conflict do nothing;
alter table public.finals_leaderboard_key enable row level security;
revoke all on public.finals_leaderboard_key from public, anon, authenticated;

create or replace function public.get_finals_community_statistics(
  course_filter text default null,
  mode_filter text default null,
  question_filter text default null,
  version_filter integer default null,
  metric_filter text default null,
  page_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  result jsonb;
begin
  if viewer is null then raise insufficient_privilege; end if;
  if page_offset is null or page_offset < 0 then raise invalid_parameter_value; end if;

  with activity as materialized (
    select s.*
    from public.finals_statistics s
    where (course_filter is null or s.course = course_filter)
      and (mode_filter is null or s.mode = mode_filter)
      and (version_filter is null or s.bank_version = version_filter)
      and (question_filter is null or s.question_id = question_filter)
  ),
  user_activity as (
    select
      user_id,
      sum(elapsed_ms) as elapsed_ms,
      sum(elapsed_ms) filter (where question_id <> '') as question_ms,
      sum(answered) as answered,
      count(distinct (course, bank_version, question_id)) filter (where question_id <> '' and answered > 0) as unique_answered,
      sum(correct) as correct,
      sum(guessed) as guessed,
      sum(reviewed) as reviewed,
      sum(seen) as seen,
      sum(opens) as opens,
      sum(recalls) as recalls,
      sum(completed) as completed,
      sum(started) filter (where mode = 'mock') as mock_started,
      sum(completed) filter (where mode = 'mock') as mock_completed,
      max(100.0 * best / case when course = 'chst3700' then 50 else 30 end)
        filter (where mode = 'mock' and completed > 0) as best_mock,
      sum(resets) as resets
    from activity
    group by user_id
  ),
  latest_progress as (
    select distinct on (p.user_id, p.course, (p.bank_version >= 1000)) p.user_id, p.course, p.answers
    from public.finals_progress p
    where (course_filter is null or p.course = course_filter)
      and (mode_filter is null or mode_filter = 'practice')
      and (version_filter is null or p.bank_version = version_filter)
    order by p.user_id, p.course, (p.bank_version >= 1000), p.bank_version desc
  ),
  saved_practice as (
    select p.user_id, count(*) as saved_answers
    from latest_progress p
    cross join lateral jsonb_object_keys(p.answers) as saved(question_id)
    where question_filter is null or saved.question_id = question_filter
    group by p.user_id
  ),
  participants as (
    select coalesce(a.user_id, p.user_id) as user_id,
      a.elapsed_ms, a.question_ms, a.answered, a.unique_answered, a.correct, a.guessed,
      a.reviewed, a.seen, a.opens, a.recalls, a.completed, a.mock_started, a.mock_completed,
      a.best_mock, a.resets, p.saved_answers
    from user_activity a
    full join saved_practice p on p.user_id = a.user_id
  ),
  summary as (
    select count(*) as participant_count, jsonb_build_object(
      'elapsed_ms', coalesce(sum(elapsed_ms), 0),
      'average_question_ms', coalesce(sum(question_ms), 0) / nullif(sum(seen), 0),
      'answered', coalesce(sum(answered), 0),
      'unique_answered', (
        select count(distinct (course, bank_version, question_id)) from activity
        where question_id <> '' and answered > 0
      ),
      'correct', coalesce(sum(correct), 0),
      'incorrect', coalesce(sum(answered - correct), 0),
      'accuracy', 100.0 * sum(correct) / nullif(sum(answered), 0),
      'guessed', coalesce(sum(guessed), 0),
      'reviewed', coalesce(sum(reviewed), 0),
      'seen', coalesce(sum(seen), 0),
      'opens', coalesce(sum(opens), 0),
      'recalls', coalesce(sum(recalls), 0),
      'completed', coalesce(sum(completed), 0),
      'mock_completed', coalesce(sum(mock_completed), 0),
      'mock_unfinished', coalesce(sum(greatest(mock_started - coalesce(mock_completed, 0), 0)), 0),
      'best_mock', max(best_mock),
      'resets', coalesce(sum(resets), 0),
      'saved_answers', coalesce(sum(saved_answers), 0)
    ) as totals
    from participants
    where metric_filter is null
  ),
  metric_values as (
    select user_id, case metric_filter
      when 'elapsed_ms' then coalesce(elapsed_ms, 0)
      when 'average_question_ms' then coalesce(question_ms, 0) / nullif(seen, 0)
      when 'answered' then coalesce(answered, 0)
      when 'unique_answered' then coalesce(unique_answered, 0)
      when 'correct' then coalesce(correct, 0)
      when 'incorrect' then coalesce(answered - correct, 0)
      when 'accuracy' then 100.0 * correct / nullif(answered, 0)
      when 'guessed' then coalesce(guessed, 0)
      when 'reviewed' then coalesce(reviewed, 0)
      when 'seen' then coalesce(seen, 0)
      when 'opens' then coalesce(opens, 0)
      when 'recalls' then coalesce(recalls, 0)
      when 'completed' then coalesce(completed, 0)
      when 'mock_completed' then coalesce(mock_completed, 0)
      when 'mock_unfinished' then greatest(mock_started - coalesce(mock_completed, 0), 0)
      when 'best_mock' then best_mock
      when 'resets' then coalesce(resets, 0)
      when 'saved_answers' then coalesce(saved_answers, 0)
    end as value,
    case metric_filter when 'accuracy' then answered when 'average_question_ms' then seen end as sample_count
    from participants
    where metric_filter is not null
  ),
  ranked as (
    select user_id, value, sample_count,
      rank() over (order by value desc) as place,
      count(*) over () as total
    from metric_values
    where value is not null
  ),
  page as (
    select *,
      upper(substr(encode(sha256(convert_to(key.salt::text || ':' || user_id::text, 'UTF8')), 'hex'), 1, 8)) as label
    from ranked
    cross join public.finals_leaderboard_key key
    order by place, sample_count desc nulls last, label
    limit 25 offset page_offset
  )
  select case when metric_filter is null then
    (select jsonb_build_object('participants', participant_count, 'metrics', totals, 'updated_at', statement_timestamp()) from summary)
  else
    jsonb_build_object(
      'rows', coalesce(jsonb_agg(jsonb_build_object(
        'rank', place, 'label', label, 'is_self', user_id = viewer, 'value', value, 'sample_count', sample_count
      ) order by place, sample_count desc nulls last, label), '[]'::jsonb),
      'total', coalesce(max(total), (select count(*) from ranked))
    )
  end into result
  from page;

  return result;
end;
$$;

revoke all on function public.get_finals_community_statistics(text, text, text, integer, text, integer) from public, anon, authenticated;
grant execute on function public.get_finals_community_statistics(text, text, text, integer, text, integer) to authenticated;

commit;
