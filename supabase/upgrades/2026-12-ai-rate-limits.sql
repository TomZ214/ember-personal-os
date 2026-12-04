-- Run in the SQL Editor before deploying the global AI rate limit.
-- Safe to run again. Fresh installs get this from schema.sql.
begin;

create table if not exists public.ai_rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  count integer not null,
  primary key (user_id, window_start)
);

alter table public.ai_rate_limits enable row level security;
revoke all on table public.ai_rate_limits from public, anon, authenticated;
create index if not exists ai_rate_limits_window_start_idx
  on public.ai_rate_limits (window_start);

create or replace function public.consume_ai_request(
  p_user uuid, p_limit integer, p_window_seconds integer
) returns table (allowed boolean, window_end timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_time timestamptz := statement_timestamp();
  window_size interval := make_interval(secs => p_window_seconds);
  bucket_start timestamptz;
  consumed integer;
begin
  if p_user is null or p_limit is null or p_limit < 1
    or p_window_seconds is null or p_window_seconds not between 1 and 86400 then
    raise exception 'Invalid AI rate limit parameters';
  end if;

  bucket_start := date_bin(window_size, request_time, timestamptz '1970-01-01 00:00:00+00');

  -- Sample cleanup so most requests only touch their current bucket.
  if random() < 0.01 then
    delete from public.ai_rate_limits where window_start < request_time - interval '24 hours';
  end if;

  insert into public.ai_rate_limits as limits (user_id, window_start, count)
  values (p_user, bucket_start, 1)
  on conflict (user_id, window_start) do update
    set count = limits.count + 1
    where limits.count < p_limit
  returning limits.count into consumed;

  return query select consumed is not null, bucket_start + window_size;
end;
$$;

revoke execute on function public.consume_ai_request(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_request(uuid, integer, integer) to service_role;

commit;
