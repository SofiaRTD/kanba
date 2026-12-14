-- Table permissions for the app's logins.
-- Some Supabase projects don't give new tables to the API roles automatically,
-- which shows up as "permission denied for table tasks". Safe to run more than once.
-- Who can see or change which rows is still decided by the row-level security rules.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.project_settings, public.stages, public.people, public.boards,
  public.tasks, public.task_costs, public.board_images, public.reviews
to authenticated;

-- Server-only tables: no access for signed-in people (RLS also has no policies for them).
revoke all on public.calendar_outbox, public.telegram_links, public.digest_runs from anon, authenticated;

-- The server (invites, calendar sync, Telegram) uses the service role.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant execute on function
  public.my_person(), public.my_person_id(), public.my_access(), public.my_department(),
  public.is_member(), public.is_producer(), public.can_manage_task(text), public.is_on_task(uuid),
  public.link_my_account(), public.review_image(uuid, text, text), public.set_shoot_day1(date, boolean),
  public.my_telegram_link(), public.unlink_my_telegram()
to authenticated;

-- Tables added by future migrations get the same treatment.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
