# Rexie and the Last Shabu Shabu: production tracker

A shared tracker for the producers and crew of *Rexie and the Last Shabu Shabu*:
every task, owner, deadline, cost and image approval in one place, on a computer or a phone.

![List view](docs/screenshots/list.png)

## What it does

- **4 stages**: Pre-production, Production, Post-production, Delivery. The 45 starter tasks are a template:
  add, edit, move, re-date and delete freely, like a ClickUp list.
- **Every task** has a person in charge, deadline, category, priority, deliverable, people to contact,
  "waits on" links to other tasks, budget and actual cost, an image board and notes.
- **Views**: List (grouped by stage), Board (drag between statuses), Calendar (month, tinted by stage),
  Image approvals, and People (the crew contact list).
- **One urgency colour scale**, everywhere:
  green = on track, yellow = needs attention soon, red = urgent. Red is used for nothing else.
  The rules live in one file, [`lib/tracker/urgency.ts`](lib/tracker/urgency.ts).
- **Image boards** (Locations, Characters, Props and art, Storyboards, Continuity, Grade look, VFX and titles,
  Key art): upload, the named approver approves or requests changes with a note, and every new upload is kept as a version.
- **Shoot Day 1**: moving it can shift every open deadline by the same number of days.
- **Invite-only sign-in** by email link, no passwords. Roles: Producer, Head of Department, Crew.
  Setting someone to Inactive locks them out straight away. The rules are enforced by the database itself.
- **Phone friendly** and installable on the home screen.
- **Google Calendar**: one calendar per stage, deadlines copied over automatically (one-way).
- **Telegram**: a morning reminder to each person and a daily team update, only on days with something to report.

## Setting it up

See **[SETUP.md](SETUP.md)** for the step-by-step guide (Supabase, Vercel, Telegram, Google Calendar).

## For developers

- Next.js 14 (App Router) + Tailwind, Supabase (Postgres, Auth, Storage, Realtime), deployed on Vercel.
- Database schema, access rules (RLS) and triggers: `supabase/migrations/`. Starter data: `supabase/seed.sql`.
- `npm run dev` to run locally (copy `.env.example` to `.env.local` first), `npm test` for the unit tests,
  `npm run typecheck`, `npm run lint`.

Built on [Kanba](https://github.com/Kanba-co/kanba) (MIT licence).
