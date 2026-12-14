/** Tiny Telegram Bot API client. Off until TELEGRAM_BOT_TOKEN is set. */
export const telegramConfigured = () => !!process.env.TELEGRAM_BOT_TOKEN;

export async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description || res.status}`);
  return json.result;
}

export const sendMessage = (chatId: string, html: string) =>
  tg('sendMessage', { chat_id: chatId, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true } });

/** Today's date (YYYY-MM-DD) in the production's time zone. */
export function todayIn(tz = process.env.TRACKER_TIMEZONE || 'UTC') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
