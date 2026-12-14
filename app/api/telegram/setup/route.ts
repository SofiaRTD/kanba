import { NextResponse } from 'next/server';
import { requireProducer, siteUrl } from '@/lib/supabase/require-producer';
import { telegramConfigured, tg } from '@/lib/telegram/api';

/** One-off: a Producer opens /api/telegram/setup once to point the bot at this site. */
export async function GET(req: Request) {
  const auth = await requireProducer();
  if (auth.error) return auth.error;
  if (!telegramConfigured() || !process.env.TELEGRAM_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in Vercel first, then redeploy.' }, { status: 400 });
  }
  const url = `${siteUrl(req)}/api/telegram/webhook`;
  await tg('setWebhook', { url, secret_token: process.env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'] });
  const me = await tg('getMe', {});
  return NextResponse.json({ ok: true, bot: `@${me.username}`, webhook: url, next: 'Set NEXT_PUBLIC_TELEGRAM_BOT_USERNAME to the bot name above (without @) and redeploy.' });
}
