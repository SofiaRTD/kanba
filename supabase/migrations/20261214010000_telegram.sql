-- Telegram bot: daily reminders to each person and a daily update to the team group.
-- Chat IDs and link codes live in their own table that only the server can read.

create table if not exists public.telegram_links (
  person_id uuid primary key references public.people (id) on delete cascade,
  token uuid not null default gen_random_uuid() unique,
  chat_id text,
  linked_at timestamptz
);
alter table public.telegram_links enable row level security; -- no policies: server only

-- The signed-in person's private "connect Telegram" code, and whether they are linked.
create or replace function public.my_telegram_link()
returns table (token uuid, linked boolean)
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_person_id();
begin
  if me is null then return; end if;
  insert into public.telegram_links (person_id) values (me) on conflict do nothing;
  return query select l.token, l.chat_id is not null from public.telegram_links l where l.person_id = me;
end $$;

-- Stop personal reminders.
create or replace function public.unlink_my_telegram()
returns void language sql security definer set search_path = public as $$
  update public.telegram_links set chat_id = null, linked_at = null, token = gen_random_uuid()
   where person_id = public.my_person_id();
$$;

grant execute on function public.my_telegram_link() to authenticated;
grant execute on function public.unlink_my_telegram() to authenticated;

-- Keeps a short record of each daily run so it never sends twice in one day.
create table if not exists public.digest_runs (
  run_date date primary key,
  sent_at timestamptz not null default now(),
  summary text
);
alter table public.digest_runs enable row level security; -- server only
