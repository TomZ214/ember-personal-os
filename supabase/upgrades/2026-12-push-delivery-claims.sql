-- Upgrade for an existing database (Dec 2026): adds per-device delivery claims
-- to push_log (the push cron calls claim_push_delivery). Run it in the SQL
-- Editor BEFORE deploying the version that needs it. Fresh installs get this
-- from schema.sql already.
--
-- Superseded by 2026-12-push-dedupe.sql. The first version of this file
-- installed claims that expired after two minutes, which let a reminder go
-- out twice; running it after the dedupe upgrade brought that bug back. It now
-- installs the same reserve-before-send function as 2026-12-push-dedupe.sql,
-- so the two files can run in either order and end in the same state.

begin;

alter table public.push_log alter column sent_at drop not null;
alter table public.push_log add column if not exists claim_id uuid;
alter table public.push_log add column if not exists claim_until timestamptz;

-- Reserve the delivery before the external request. A crash or a failed
-- finish write cannot tell us whether the push service accepted it. Keep the
-- reservation in that case and let only a confirmed failure release its claim.
-- Existing rows with an expiring claim also have an uncertain outcome.
create or replace function public.claim_push_delivery(
  p_user_id uuid, p_notification_key text, p_delivery_key text, p_claim_id uuid
) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  insert into public.push_log (user_id, key, sent_at, claim_id)
  select p_user_id, p_delivery_key, now(), p_claim_id
  where not exists (
    select 1 from public.push_log
    where user_id = p_user_id and key = p_notification_key
  )
  on conflict (user_id, key) do nothing;
  return found;
end;
$$;

revoke execute on function public.claim_push_delivery(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.claim_push_delivery(uuid, text, text, uuid) to service_role;

commit;
