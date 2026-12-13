begin;

create or replace function public.inbox_add_task(
  share_token     uuid,
  task_title      text,
  task_notes      text default null,
  sender_name     text default null,
  task_priority   text default 'medium',
  task_due        date default null,
  task_recurrence text default 'none',
  task_repeat     jsonb default null,
  task_time       text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  new_id uuid := gen_random_uuid();
  clean_sender text;
begin
  select user_id into uid from public.share_links where token = share_token;
  if uid is null then
    raise exception 'invalid token';
  end if;
  if task_title is null or length(trim(task_title)) = 0 or length(task_title) > 300 then
    raise exception 'invalid title';
  end if;
  if task_priority is null or task_priority not in ('low', 'medium', 'high', 'urgent') then
    task_priority := 'medium';
  end if;
  if task_recurrence is null or task_recurrence not in ('none', 'daily', 'weekly', 'monthly') then
    task_recurrence := 'none';
  end if;
  if task_repeat is not null and (
    jsonb_typeof(task_repeat) <> 'object'
    or octet_length(task_repeat::text) > 2048
    or coalesce(task_repeat ->> 'freq', '') not in
      ('none', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'weekdays', 'weekends')
  ) then
    task_repeat := null;
    task_recurrence := 'none';
  end if;
  -- a time only makes sense with a date, and must look like HH:mm
  if task_due is null or task_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    task_time := null;
  end if;
  if (select count(*) from public.task_inbox where user_id = uid) >= 200 then
    raise exception 'inbox full';
  end if;
  clean_sender := nullif(left(trim(coalesce(sender_name, '')), 80), '');
  insert into public.task_inbox (id, user_id, token, title, notes, sender, priority, due, recurrence, repeat, time)
  values (
    new_id, uid, share_token,
    trim(task_title),
    nullif(left(trim(coalesce(task_notes, '')), 2000), ''),
    clean_sender,
    task_priority,
    task_due,
    task_recurrence,
    task_repeat,
    task_time
  );
  -- mirror into shared_tasks so the sender can track it (same id links them)
  insert into public.shared_tasks (id, token, user_id, sender, title, status)
  values (new_id, share_token, uid, clean_sender, trim(task_title), 'open');
end;
$$;

commit;
