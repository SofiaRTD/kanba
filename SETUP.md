# Setting up the production tracker

This guide gets the tracker live on the web, step by step. No coding needed: it is
all clicking in Supabase, Vercel, Telegram and Google, plus pasting a few files.
Allow about 45 minutes the first time.

**What each service does**

| Service | Job | Cost |
| --- | --- | --- |
| **Supabase** | Stores the tasks, people and images, sends the login emails, and enforces who can see what | Free plan is enough to start |
| **Vercel** | Runs the website (the tracker itself) | Free (Hobby) plan is enough |
| **Telegram** (optional) | Morning reminders and a daily team update | Free |
| **Google Calendar** (optional) | One calendar per stage with every deadline on it | Free |

---

## 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com), sign in, and press **New project**.
2. Name it `shabu-tracker`, choose a strong database password (save it in your password manager),
   and pick the region closest to where the crew is.
3. Wait a minute or two for it to finish setting up.

## 2. Create the tables

In your Supabase project, open **SQL Editor** (left sidebar), then for each of these three files
in this repository, in this order: open the file on GitHub, copy all of it, paste it into a new
query, and press **Run**.

1. `supabase/migrations/20261214000000_production_tracker.sql` (tables and access rules)
2. `supabase/migrations/20261214010000_telegram.sql` (Telegram reminders)
3. `supabase/seed.sql` (the 4 stages, 24 crew roles, 8 image boards and 45 starter tasks)

Each should finish with "Success. No rows returned".

## 3. Turn on invite-only email sign-in

In Supabase, go to **Authentication**:

1. **Sign In / Providers**: make sure **Email** is on, and switch **Allow new users to sign up** *off*.
   This is what makes the tracker invite-only.
2. **URL Configuration**: you will come back here after step 5 to put in your website address.
3. **Emails > SMTP Settings**: Supabase's built-in email sender only sends a few emails an hour and is
   meant for testing. Before you invite the whole crew, connect a real email sender (for example
   [Resend](https://resend.com), which has a free plan). Supabase shows the fields to fill in.

## 4. Make yourself the first Producer

1. Open `supabase/make-me-producer.sql`, copy it into the SQL Editor, change `YOUR-EMAIL@example.com`
   to your email (and the name if you like), and press **Run**.
2. Go to **Authentication > Users > Add user > Send invitation**, and enter the same email.

You will get the invitation email once the website is live (step 5). If it arrives before then,
just use the login page later instead.

## 5. Put the website live on Vercel

1. Go to [vercel.com](https://vercel.com), sign in with GitHub, press **Add New > Project**, and import
   the `kanba` repository.
2. Before pressing Deploy, open **Environment Variables** and add these. You find the Supabase values in
   Supabase under **Project Settings > API** (newer projects call them "Data API" and "API Keys"):

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL, like `https://abcd.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the `anon` / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the `service_role` / secret key. **Keep this secret.** |
   | `NEXT_PUBLIC_SITE_URL` | leave for now, fill in after the first deploy |
   | `TRACKER_TIMEZONE` | your time zone, for example `Asia/Singapore` or `Europe/London` |
   | `CRON_SECRET` | any long random text (lets Vercel run the daily jobs) |

3. Press **Deploy**. When it finishes, Vercel shows your address, for example
   `https://shabu-tracker.vercel.app`.
4. Back in Vercel **Settings > Environment Variables**, set `NEXT_PUBLIC_SITE_URL` to that address, then
   **Deployments > ... > Redeploy**.
5. Back in Supabase **Authentication > URL Configuration**:
   - **Site URL**: your Vercel address
   - **Redirect URLs**: add `https://YOUR-ADDRESS/auth/callback`

Now open your address, enter your email, and press the link in the email. You are in as Producer.

## 6. Invite the crew

In the tracker, open **People**. The 24 crew roles are already there. For each person:
press their row, fill in name, email and phone, choose their **Sign-in access**
(Producer, Head of Department, Crew, or Contact only), and press **Save and invite**.
They get an email with a one-time login link. No passwords.

To remove someone's access, open them and press **Set inactive**. They are locked out immediately;
their tasks stay in the tracker.

## 7. Telegram reminders (optional)

The bot sends, each morning:

- **To each person who connects**: their own late, blocked, urgent or due-today/tomorrow tasks, and images
  waiting for their approval.
- **To your team group**: a daily update with urgent tasks, what is due, images waiting, and what changed
  since yesterday (tasks finished, new tasks, image decisions).

On days with nothing to report, it sends nothing.

1. **Create the bot.** In Telegram, open a chat with **@BotFather** (the official one, with the blue tick),
   send `/newbot`, give it a name like `Shabu Shabu Tracker`, then a username ending in `bot`, like
   `ShabuTrackerBot`. BotFather replies with a **token** that looks like `123456789:AAH...`.
   Treat it like a password.
2. **Add it to Vercel.** In Vercel **Settings > Environment Variables**, add:
   - `TELEGRAM_BOT_TOKEN`: the token from BotFather
   - `TELEGRAM_WEBHOOK_SECRET`: any long random text
   - `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`: the bot's username without the @, e.g. `ShabuTrackerBot`

   Then redeploy.
3. **Connect the bot to the site.** While signed in as Producer, open
   `https://YOUR-ADDRESS/api/telegram/setup` once. It should say `"ok": true`.
4. **Team group.** Create (or use) a Telegram group for the production, add the bot to it, and send
   `/chatid` in the group. The bot replies with a number (often starting with `-100`). Add it in Vercel as
   `TELEGRAM_CHAT_ID`, and redeploy.
5. **Personal reminders.** Each person presses **Connect Telegram** at the top of the tracker, which opens the
   bot; they press **Start**. Done.

To see what today's messages would say without sending them, open
`https://YOUR-ADDRESS/api/telegram/daily?preview=1` while signed in as Producer.

**When it sends:** once a day at 00:00 UTC (8 am in Singapore or Manila, 9 am in Tokyo, midnight in London).
To change it, edit the `schedule` for `/api/telegram/daily` in `vercel.json`
([cron format](https://crontab.guru)). On Vercel's free plan, the exact minute can drift within that hour.

## 8. Google Calendar for each stage (optional)

The tracker copies every deadline to the matching stage calendar as an all-day event. It is one-way: the tracker
is the source of truth, and edits made in Google Calendar are not copied back.

1. In Google Calendar, create 4 calendars: `Shabu Shabu · Pre-production`, `· Production`,
   `· Post-production`, `· Delivery`.
2. In [Google Cloud Console](https://console.cloud.google.com), create a project, enable the
   **Google Calendar API**, then create a **Service account** and add a **JSON key**. Download it.
3. In each of the 4 calendars' settings, under **Share with specific people**, add the service account's
   email (it ends in `iam.gserviceaccount.com`) with **Make changes to events**.
4. In Vercel, add `GOOGLE_SERVICE_ACCOUNT_EMAIL` (from the JSON key, `client_email`) and `GOOGLE_PRIVATE_KEY`
   (from the JSON key, `private_key`, the whole thing including the BEGIN and END lines). Redeploy.
5. In Supabase **Table Editor > stages**, paste each calendar's **Calendar ID** (calendar settings, "Integrate
   calendar" section) into `google_calendar_id` on the matching row.

From then on, every new or changed deadline is pushed within a few seconds, with a daily catch-up run.
Crew subscribe only to the stage calendars they work on.

## 9. Install on a phone

- **iPhone (Safari)**: open the tracker, press **Share**, then **Add to Home Screen**.
- **Android (Chrome)**: open the tracker, press the **⋮** menu, then **Install app** or **Add to Home screen**.

## Making changes later

The tracker is yours to keep changing. Every change goes through GitHub: when it is merged into the `main`
branch, Vercel puts the new version live within a couple of minutes, and the data in Supabase stays as it is.
Changes to the database (new fields, new rules) come as a new file in `supabase/migrations/`, which you run once
in the SQL Editor, like in step 2.
