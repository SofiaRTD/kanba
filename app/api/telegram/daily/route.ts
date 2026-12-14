import { NextResponse } from 'next/server';
import { getAdminSupabase, getCurrentPerson } from '@/lib/supabase/server';
import { sendMessage, telegramConfigured, todayIn } from '@/lib/telegram/api';
import { personalReminder, teamDigest, type DigestInput } from '@/lib/telegram/digest';

export const dynamic = 'force-dynamic';

/**
 * Daily Telegram run (Vercel Cron, once a day):
 *  - a team update to TELEGRAM_CHAT_ID, only if there is something to report
 *  - a personal reminder to each linked person, only if they have something due
 * A Producer can open /api/telegram/daily?preview=1 to see today's messages without sending,
 * or ?force=1 to send again today.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const cronOk = !!process.env.CRON_SECRET && req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`;
  if (!cronOk) {
    const me = await getCurrentPerson();
    if (!me || me.access !== 'producer') return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  }
  const preview = url.searchParams.get('preview') === '1';
  if (!telegramConfigured() && !preview) return NextResponse.json({ enabled: false });

  const db = getAdminSupabase();
  const today = todayIn();
  if (!preview && url.searchParams.get('force') !== '1') {
    const { data: ran } = await db.from('digest_runs').select('run_date').eq('run_date', today).maybeSingle();
    if (ran) return NextResponse.json({ skipped: 'already sent today' });
  }

  const [tasks, images, boards, people, links] = await Promise.all([
    db.from('tasks').select('id,code,title,status,priority,due_date,waits_on,owner_id,created_at,updated_at'),
    db.from('board_images').select('id,board_id,status,created_at,decided_at'),
    db.from('boards').select('id,name,approver_id'),
    db.from('people').select('id,name,job_title,access,active'),
    db.from('telegram_links').select('person_id,chat_id').not('chat_id', 'is', null),
  ]);
  const input: DigestInput = {
    today,
    since: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    tasks: tasks.data ?? [],
    images: images.data ?? [],
    boards: boards.data ?? [],
    people: people.data ?? [],
    siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || url.origin).replace(/\/$/, ''),
  };

  const team = teamDigest(input);
  const personal = (links.data ?? [])
    .map((l) => {
      const p = (people.data ?? []).find((x) => x.id === l.person_id);
      if (!p || !p.active || p.access === 'none') return null;
      const text = personalReminder(input, p);
      return text ? { chatId: l.chat_id as string, name: p.name || p.job_title, text } : null;
    })
    .filter(Boolean) as { chatId: string; name: string; text: string }[];

  if (preview) return NextResponse.json({ today, team, personal: personal.map(({ name, text }) => ({ name, text })) });

  const errors: string[] = [];
  if (team && process.env.TELEGRAM_CHAT_ID) await sendMessage(process.env.TELEGRAM_CHAT_ID, team).catch((e) => errors.push(e.message));
  for (const p of personal) await sendMessage(p.chatId, p.text).catch((e) => errors.push(`${p.name}: ${e.message}`));

  await db.from('digest_runs').upsert({
    run_date: today,
    sent_at: new Date().toISOString(),
    summary: `team: ${team ? 'sent' : 'nothing to report'}; personal: ${personal.length}; errors: ${errors.length}`,
  });
  return NextResponse.json({ team: !!team, personal: personal.length, errors });
}
