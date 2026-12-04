-- Upgrade for an existing database (Dec 2026): reminder pushes are claimed
-- per device and marked sent only after the push service accepted them, so a
-- failed delivery is retried instead of lost. Run it once in the SQL Editor
-- BEFORE deploying the version that needs it (the push cron calls
-- claim_push_delivery). Safe to run again. Fresh installs get this from
-- schema.sql already. Superseded by 2026-12-push-dedupe.sql; applying this
-- historical upgrade alone would restore expiring claims.

alter table public.push_log alter column sent_at drop not null;
alter table public.push_log add column if not exists claim_id uuid;
alter table public.push_log add column if not exists claim_until timestamptz;

-- Atomically reserve an unsent delivery. A lease outlives one cron invocation
-- and lets a later run recover if that invocation stopped before finishing.
create or replace function public.claim_push_delivery(
  p_user_id uuid, p_notification_key text, p_delivery_key text, p_claim_id uuid
) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  insert into public.push_log as log (user_id, key, sent_at, claim_id, claim_until)
  select p_user_id, p_delivery_key, null, p_claim_id, now() + interval '2 minutes'
  where not exists (
    select 1 from public.push_log
    where user_id = p_user_id and key = p_notification_key
  )
  on conflict (user_id, key) do update
    set claim_id = excluded.claim_id, claim_until = excluded.claim_until
    where log.sent_at is null and log.claim_until <= now();
  return found;
end;
$$;

revoke execute on function public.claim_push_delivery(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.claim_push_delivery(uuid, text, text, uuid) to service_role;
