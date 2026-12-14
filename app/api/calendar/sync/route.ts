import { NextResponse } from 'next/server';
import { getAdminSupabase, getCurrentPerson } from '@/lib/supabase/server';
import { calendarConfigured, deleteEvent, upsertEvent } from '@/lib/calendar/google';
import { statusLabel } from '@/lib/tracker/constants';
import type { TaskStatus } from '@/lib/tracker/types';

export const dynamic = 'force-dynamic';

/**
 * Pushes queued deadline changes to each stage's Google Calendar.
 * Called by the app after edits, and once a day by Vercel Cron as a safety net.
 * Does nothing until Google Calendar is set up (see SETUP.md, step 6).
 */
async function run(req: Request) {
  const cronOk = !!process.env.CRON_SECRET && req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`;
  if (!cronOk && !(await getCurrentPerson())) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  if (!calendarConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ enabled: false });

  const db = getAdminSupabase();
  const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
  const { data: queue } = await db.from('calendar_outbox').select('*').is('processed_at', null).order('id').limit(200);
  if (!queue?.length) return NextResponse.json({ enabled: true, processed: 0 });

  const { data: stages } = await db.from('stages').select('key,google_calendar_id');
  const calFor = new Map((stages ?? []).map((s) => [s.key, s.google_calendar_id as string | null]));
  const { data: people } = await db.from('people').select('id,name,job_title');
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.name || p.job_title]));

  // Several edits to one task collapse into one calendar update.
  const latest = new Map<string, (typeof queue)[number]>();
  for (const row of queue) latest.set(row.task_id, row);

  let processed = 0;
  const errors: string[] = [];
  for (const [taskId, row] of Array.from(latest)) {
    try {
      const { data: task } = await db.from('tasks').select('*').eq('id', taskId).maybeSingle();
      if (!task || row.action === 'delete') {
        await deleteEvent(task?.calendar_event_id ?? row.calendar_event_id);
      } else {
        const calendarId = calFor.get(task.stage);
        if (!task.due_date || !calendarId) {
          await deleteEvent(task.calendar_event_id);
          if (task.calendar_event_id) await db.from('tasks').update({ calendar_event_id: null }).eq('id', taskId);
        } else {
          const ref = await upsertEvent(calendarId, task.calendar_event_id, {
            summary: `${task.status === 'done' ? '✓ ' : ''}${task.code} ${task.title}`,
            description: [
              `Person in charge: ${nameOf.get(task.owner_id) || 'nobody yet'}`,
              `Status: ${statusLabel(task.status as TaskStatus)}`,
              `Open in the tracker: ${site}/?task=${task.id}`,
            ].join('\n'),
            date: task.due_date,
          });
          if (ref !== task.calendar_event_id) await db.from('tasks').update({ calendar_event_id: ref }).eq('id', taskId);
        }
      }
      const ids = queue.filter((q) => q.task_id === taskId).map((q) => q.id);
      await db.from('calendar_outbox').update({ processed_at: new Date().toISOString(), error: null }).in('id', ids);
      processed++;
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(msg);
      await db.from('calendar_outbox').update({ error: msg }).eq('id', row.id);
    }
  }
  return NextResponse.json({ enabled: true, processed, errors });
}

export const POST = run;
export const GET = run;
