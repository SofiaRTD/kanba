import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/supabase/server';
import { sendMessage } from '@/lib/telegram/api';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Telegram calls this when someone messages the bot.
 * "Connect Telegram" in the tracker opens the bot with /start <private code>,
 * which links that person's chat so they get their own reminders.
 * In a group, "/chatid" replies with the group's ID (for TELEGRAM_CHAT_ID).
 */
export async function POST(req: Request) {
  if (!process.env.TELEGRAM_WEBHOOK_SECRET || req.headers.get('x-telegram-bot-api-secret-token') !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const update = await req.json().catch(() => null);
  const msg = update?.message;
  const text: string = msg?.text ?? '';
  const chatId = msg?.chat?.id != null ? String(msg.chat.id) : null;
  if (!chatId) return NextResponse.json({ ok: true });

  if (/^\/chatid/.test(text)) {
    await sendMessage(chatId, `This chat's ID is <code>${chatId}</code>`).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  const m = text.match(/^\/start\s+(\S+)/);
  if (m && msg.chat.type === 'private') {
    const code = m[1];
    if (!UUID.test(code)) {
      await sendMessage(chatId, 'That link has expired. Press “Connect Telegram” in the tracker again.').catch(() => {});
      return NextResponse.json({ ok: true });
    }
    const db = getAdminSupabase();
    const { data } = await db
      .from('telegram_links')
      .update({ chat_id: chatId, linked_at: new Date().toISOString() })
      .eq('token', code)
      .select('person_id')
      .maybeSingle();
    await sendMessage(
      chatId,
      data
        ? 'Connected ✅ You will get a short reminder each morning, only on days when something of yours is due, urgent or waiting for your approval.'
        : 'That link has expired. Press “Connect Telegram” in the tracker again.',
    ).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  if (/^\/start/.test(text)) {
    await sendMessage(chatId, 'Hi! To get reminders, open the production tracker and press “Connect Telegram”.').catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
