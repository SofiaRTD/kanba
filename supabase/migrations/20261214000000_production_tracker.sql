-- Rexie And The Last Shabu Shabu: production tracker schema
-- Run this once in the Supabase SQL editor (or `supabase db push`).
-- It creates the tables, the access rules (row-level security), the image
-- storage bucket and the hooks used by the Google Calendar sync.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.project_settings (
  id int primary key default 1 check (id = 1),
  title text not null default 'Rexie and the Last Shabu Shabu',
  shoot_day1 date,
  updated_at timestamptz not null default now()
);

create table if not exists public.stages (
  key text primary key check (key in ('pre', 'prod', 'post', 'del')),
  name text not null,
  code_prefix text not null,
  sort int not null,
  google_calendar_id text
);

-- Everyone on the production. `access` decides whether they can sign in:
--   producer = everything, hod = head of department, crew = own tasks,
--   none = contact only (in the address book, cannot sign in).
create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  job_title text not null default '',
  department text not null default '',
  phone text not null default '',
  email text not null default '',
  access text not null default 'none' check (access in ('producer', 'hod', 'crew', 'none')),
  active boolean not null default true,
  auth_user_id uuid unique references auth.users (id) on delete set null,
  invited_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists people_email_unique on public.people (lower(email)) where email <> '';

create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  stage text references public.stages (key),
  approver_id uuid references public.people (id) on delete set null,
  needs_approval boolean not null default true,
  due_date date,
  sort int not null default 0
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  code text not null default '',
  title text not null,
  stage text not null references public.stages (key),
  status text not null default 'todo' check (status in ('todo', 'doing', 'approval', 'blocked', 'done')),
  priority text not null default 'Normal' check (priority in ('Low', 'Normal', 'High', 'Urgent')),
  owner_id uuid references public.people (id) on delete set null,
  department text not null default '',
  due_date date,
  category text not null default '',
  deliverable text not null default '',
  notes text not null default '',
  board_id uuid references public.boards (id) on delete set null,
  waits_on uuid[] not null default '{}',
  contact_ids uuid[] not null default '{}',
  calendar_event_id text,
  created_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_stage_idx on public.tasks (stage);
create index if not exists tasks_due_idx on public.tasks (due_date);

-- Money lives in its own table so it can be hidden from people who should
-- not see it (only Producers see every budget).
create table if not exists public.task_costs (
  task_id uuid primary key references public.tasks (id) on delete cascade,
  budget numeric(12, 2),
  actual numeric(12, 2),
  updated_at timestamptz not null default now()
);

create table if not exists public.board_images (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  file_path text not null,
  caption text not null default '',
  version int not null default 1,
  replaces_id uuid references public.board_images (id) on delete set null,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'changes', 'record')),
  uploaded_by uuid references public.people (id) on delete set null,
  decided_by uuid references public.people (id) on delete set null,
  decided_at timestamptz,
  decision_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists board_images_board_idx on public.board_images (board_id);
create index if not exists board_images_task_idx on public.board_images (task_id);

-- Every approve / request-changes decision, kept as history.
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  image_id uuid not null references public.board_images (id) on delete cascade,
  reviewer_id uuid references public.people (id) on delete set null,
  decision text not null check (decision in ('approved', 'changes')),
  note text not null default '',
  created_at timestamptz not null default now()
);

-- Queue of calendar changes, read by /api/calendar/sync with the service key.
create table if not exists public.calendar_outbox (
  id bigserial primary key,
  task_id uuid not null,
  action text not null check (action in ('upsert', 'delete')),
  stage text,
  calendar_event_id text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

-- ---------------------------------------------------------------------------
-- Who is signed in? (security definer so the access rules can call them)
-- ---------------------------------------------------------------------------

create or replace function public.my_person()
returns public.people language sql stable security definer set search_path = public as $$
  select p.* from public.people p
  where p.auth_user_id = auth.uid() and p.active and p.access <> 'none'
  limit 1
$$;

create or replace function public.my_person_id()
returns uuid language sql stable security definer set search_path = public as $$
  select (public.my_person()).id
$$;

create or replace function public.my_access()
returns text language sql stable security definer set search_path = public as $$
  select (public.my_person()).access
$$;

create or replace function public.my_department()
returns text language sql stable security definer set search_path = public as $$
  select (public.my_person()).department
$$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_person_id() is not null
$$;

create or replace function public.is_producer()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_access() = 'producer', false)
$$;

-- Can the signed-in person fully edit this task? (Producer, or HOD of its department)
create or replace function public.can_manage_task(t_department text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_producer()
      or (public.my_access() = 'hod' and t_department = public.my_department())
$$;

-- Is the signed-in person the owner of, or a contact on, this task?
create or replace function public.is_on_task(t_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tasks t
    where t.id = t_id
      and (t.owner_id = public.my_person_id() or public.my_person_id() = any (t.contact_ids))
  )
$$;

-- Link a login to its people row by email. Runs automatically when Supabase
-- creates the login, and again from the app after each sign-in.
create or replace function public.link_my_account()
returns public.people language plpgsql security definer set search_path = public as $$
declare
  em text := lower(coalesce(auth.jwt() ->> 'email', ''));
  result public.people;
begin
  if auth.uid() is null or em = '' then return null; end if;
  update public.people set auth_user_id = auth.uid()
   where lower(email) = em and auth_user_id is null;
  select * into result from public.people where auth_user_id = auth.uid();
  return result;
end $$;

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.people set auth_user_id = new.id
   where lower(email) = lower(new.email) and auth_user_id is null;
  return new;
end $$;

drop trigger if exists on_auth_user_created_link_person on auth.users;
create trigger on_auth_user_created_link_person
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Guards: what each role may change inside a row
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.tasks_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;          -- server / SQL editor
  if public.can_manage_task(old.department) and public.can_manage_task(new.department) then
    return new;
  end if;
  -- Crew (and HODs on other departments' tasks they are on) may only move
  -- the status and write notes.
  if (new.code, new.title, new.stage, new.priority, new.owner_id, new.department,
      new.due_date, new.category, new.deliverable, new.board_id, new.waits_on, new.contact_ids)
     is distinct from
     (old.code, old.title, old.stage, old.priority, old.owner_id, old.department,
      old.due_date, old.category, old.deliverable, old.board_id, old.waits_on, old.contact_ids) then
    raise exception 'You can only change the status and notes on this task.';
  end if;
  return new;
end $$;

drop trigger if exists tasks_guard on public.tasks;
create trigger tasks_guard before update on public.tasks
  for each row execute function public.tasks_guard();
drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();

create or replace function public.tasks_create_costs()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.task_costs (task_id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists tasks_create_costs on public.tasks;
create trigger tasks_create_costs after insert on public.tasks
  for each row execute function public.tasks_create_costs();

create or replace function public.task_costs_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare dept text;
begin
  if auth.uid() is null then return new; end if;
  select department into dept from public.tasks where id = new.task_id;
  if not public.can_manage_task(dept) and new.budget is distinct from old.budget then
    raise exception 'Only a Producer or the department head can change the budget.';
  end if;
  return new;
end $$;

drop trigger if exists task_costs_guard on public.task_costs;
create trigger task_costs_guard before update on public.task_costs
  for each row execute function public.task_costs_guard();
drop trigger if exists task_costs_touch on public.task_costs;
create trigger task_costs_touch before update on public.task_costs
  for each row execute function public.touch_updated_at();

-- Uploading an image for approval moves its task to "Waiting on approval".
create or replace function public.board_images_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare needs boolean;
begin
  select needs_approval into needs from public.boards where id = new.board_id;
  if needs and new.task_id is not null then
    update public.tasks set status = 'approval'
     where id = new.task_id and status not in ('done', 'approval');
  end if;
  return new;
end $$;

drop trigger if exists board_images_after_insert on public.board_images;
create trigger board_images_after_insert after insert on public.board_images
  for each row execute function public.board_images_after_insert();

create or replace function public.board_images_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare needs boolean;
begin
  select needs_approval into needs from public.boards where id = new.board_id;
  new.status := case when needs then 'submitted' else 'record' end;
  if auth.uid() is not null then new.uploaded_by := public.my_person_id(); end if;
  new.decided_by := null; new.decided_at := null; new.decision_note := '';
  if new.replaces_id is not null then
    select coalesce(max(version), 1) + 1 into new.version
      from public.board_images where id = new.replaces_id or replaces_id = new.replaces_id;
  end if;
  return new;
end $$;

drop trigger if exists board_images_before_insert on public.board_images;
create trigger board_images_before_insert before insert on public.board_images
  for each row execute function public.board_images_before_insert();

-- Approve or request changes. Producers can decide any board; a Head of
-- Department can decide boards where they are the named approver.
create or replace function public.review_image(p_image_id uuid, p_decision text, p_note text default '')
returns public.board_images language plpgsql security definer set search_path = public as $$
declare
  img public.board_images;
  b public.boards;
  me uuid := public.my_person_id();
begin
  if p_decision not in ('approved', 'changes') then raise exception 'Unknown decision'; end if;
  select * into img from public.board_images where id = p_image_id;
  if not found then raise exception 'Image not found'; end if;
  select * into b from public.boards where id = img.board_id;
  if not (public.is_producer() or (public.my_access() = 'hod' and b.approver_id = me)) then
    raise exception 'Only a Producer or this board''s approver can decide.';
  end if;
  update public.board_images
     set status = p_decision, decided_by = me, decided_at = now(), decision_note = coalesce(p_note, '')
   where id = p_image_id returning * into img;
  insert into public.reviews (image_id, reviewer_id, decision, note)
  values (p_image_id, me, p_decision, coalesce(p_note, ''));

  if img.task_id is not null then
    if p_decision = 'changes' then
      update public.tasks set status = 'doing' where id = img.task_id and status = 'approval';
    elsif not exists (select 1 from public.board_images where task_id = img.task_id and status = 'submitted') then
      update public.tasks set status = 'done' where id = img.task_id and status = 'approval';
    end if;
  end if;
  return img;
end $$;

-- Move Shoot Day 1 and, optionally, every open deadline with it.
create or replace function public.set_shoot_day1(p_date date, p_move_deadlines boolean)
returns int language plpgsql security definer set search_path = public as $$
declare
  old_date date;
  days int := 0;
  moved int := 0;
begin
  if not public.is_producer() then raise exception 'Only a Producer can move the shoot date.'; end if;
  select shoot_day1 into old_date from public.project_settings where id = 1;
  insert into public.project_settings (id, shoot_day1) values (1, p_date)
    on conflict (id) do update set shoot_day1 = excluded.shoot_day1, updated_at = now();
  if p_move_deadlines and old_date is not null then
    days := p_date - old_date;
    update public.tasks set due_date = due_date + days
     where due_date is not null and status <> 'done' and days <> 0;
    get diagnostics moved = row_count;
    update public.boards set due_date = due_date + days where due_date is not null and days <> 0;
  end if;
  return moved;
end $$;

-- ---------------------------------------------------------------------------
-- Google Calendar hook: every deadline change is queued here
-- ---------------------------------------------------------------------------

create or replace function public.tasks_calendar_queue()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.calendar_outbox (task_id, action, stage, calendar_event_id)
    values (old.id, 'delete', old.stage, old.calendar_event_id);
    return old;
  end if;
  if tg_op = 'UPDATE'
     and (new.title, new.code, new.due_date, new.stage, new.status, new.owner_id)
         is not distinct from (old.title, old.code, old.due_date, old.stage, old.status, old.owner_id) then
    return new;
  end if;
  insert into public.calendar_outbox (task_id, action, stage, calendar_event_id)
  values (new.id, 'upsert', new.stage, new.calendar_event_id);
  return new;
end $$;

drop trigger if exists tasks_calendar_queue on public.tasks;
create trigger tasks_calendar_queue after insert or update or delete on public.tasks
  for each row execute function public.tasks_calendar_queue();

-- ---------------------------------------------------------------------------
-- Access rules (row-level security)
-- ---------------------------------------------------------------------------

alter table public.project_settings enable row level security;
alter table public.stages enable row level security;
alter table public.people enable row level security;
alter table public.boards enable row level security;
alter table public.tasks enable row level security;
alter table public.task_costs enable row level security;
alter table public.board_images enable row level security;
alter table public.reviews enable row level security;
alter table public.calendar_outbox enable row level security; -- no policies: server only

-- settings and stages: everyone reads, Producers change
drop policy if exists settings_read on public.project_settings;
create policy settings_read on public.project_settings for select using (public.is_member());
drop policy if exists settings_write on public.project_settings;
create policy settings_write on public.project_settings for all using (public.is_producer()) with check (public.is_producer());

drop policy if exists stages_read on public.stages;
create policy stages_read on public.stages for select using (public.is_member());
drop policy if exists stages_write on public.stages;
create policy stages_write on public.stages for update using (public.is_producer()) with check (public.is_producer());

-- people: everyone reads the contact list, Producers manage it.
-- Each person can also read their own row (needed to show "access removed").
drop policy if exists people_read on public.people;
create policy people_read on public.people for select
  using (public.is_member() or auth_user_id = auth.uid());
drop policy if exists people_write on public.people;
create policy people_write on public.people for all
  using (public.is_producer()) with check (public.is_producer());

-- boards: everyone reads, Producers manage
drop policy if exists boards_read on public.boards;
create policy boards_read on public.boards for select using (public.is_member());
drop policy if exists boards_write on public.boards;
create policy boards_write on public.boards for all using (public.is_producer()) with check (public.is_producer());

-- tasks: everyone signed in sees every task and deadline (no money here).
drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select using (public.is_member());
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert
  with check (public.can_manage_task(department));
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update
  using (public.can_manage_task(department)
         or owner_id = public.my_person_id()
         or public.my_person_id() = any (contact_ids))
  with check (public.is_member());   -- column limits are enforced by tasks_guard
drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks for delete using (public.can_manage_task(department));

-- task_costs: Producers see all; HODs their department; crew the tasks they are on
drop policy if exists costs_read on public.task_costs;
create policy costs_read on public.task_costs for select using (
  public.is_producer()
  or exists (select 1 from public.tasks t where t.id = task_id and public.can_manage_task(t.department))
  or public.is_on_task(task_id));
drop policy if exists costs_insert on public.task_costs;
create policy costs_insert on public.task_costs for insert with check (
  exists (select 1 from public.tasks t where t.id = task_id and public.can_manage_task(t.department)));
drop policy if exists costs_update on public.task_costs;
create policy costs_update on public.task_costs for update using (
  public.is_producer()
  or exists (select 1 from public.tasks t where t.id = task_id and public.can_manage_task(t.department))
  or public.is_on_task(task_id))
  with check (public.is_member());

-- board_images: everyone reads; Producers and HODs upload anywhere; crew
-- upload to tasks they own or are a contact on. Decisions go through review_image().
drop policy if exists images_read on public.board_images;
create policy images_read on public.board_images for select using (public.is_member());
drop policy if exists images_insert on public.board_images;
create policy images_insert on public.board_images for insert with check (
  public.my_access() in ('producer', 'hod')
  or (task_id is not null and public.is_on_task(task_id)));
drop policy if exists images_update on public.board_images;
create policy images_update on public.board_images for update
  using (public.is_producer()) with check (public.is_producer());
drop policy if exists images_delete on public.board_images;
create policy images_delete on public.board_images for delete
  using (public.is_producer() or (uploaded_by = public.my_person_id() and status = 'submitted'));

drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select using (public.is_member());

-- ---------------------------------------------------------------------------
-- Image storage: a private bucket called "boards"
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('boards', 'boards', false)
on conflict (id) do nothing;

drop policy if exists "boards read" on storage.objects;
create policy "boards read" on storage.objects for select
  using (bucket_id = 'boards' and public.is_member());
drop policy if exists "boards upload" on storage.objects;
create policy "boards upload" on storage.objects for insert
  with check (bucket_id = 'boards' and public.is_member());
drop policy if exists "boards delete" on storage.objects;
create policy "boards delete" on storage.objects for delete
  using (bucket_id = 'boards' and (public.is_producer() or owner = auth.uid()));

-- ---------------------------------------------------------------------------
-- Live updates: everyone sees changes as they happen
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['tasks', 'task_costs', 'people', 'boards', 'board_images', 'project_settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

grant execute on function public.review_image(uuid, text, text) to authenticated;
grant execute on function public.set_shoot_day1(date, boolean) to authenticated;
grant execute on function public.link_my_account() to authenticated;
