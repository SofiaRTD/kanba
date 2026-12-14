-- Step 3 of setup: make yourself the first Producer.
-- 1. Replace the name and email below with your own.
-- 2. Run this in the Supabase SQL editor.
-- 3. In Supabase go to Authentication > Users > "Add user" > "Send invitation"
--    (or "Create new user") with the same email.
-- After that you can sign in and invite everyone else from the People view.

update public.people
   set name = 'Rexie', email = 'YOUR-EMAIL@example.com', access = 'producer', active = true
 where job_title = 'Producer' and department = 'Producers';
