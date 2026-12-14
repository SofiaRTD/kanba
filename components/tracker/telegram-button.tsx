'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Send } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;

/** Opens the bot with this person's private code so they get their own morning reminders. */
export function TelegramButton() {
  const [state, setState] = useState<{ token: string; linked: boolean } | null>(null);
  useEffect(() => {
    if (!BOT) return;
    getSupabase()
      .rpc('my_telegram_link')
      .then(({ data }: { data: { token: string; linked: boolean }[] | null }) => data?.[0] && setState(data[0]));
  }, []);
  if (!BOT || !state) return null;

  if (state.linked)
    return (
      <button
        className="flex items-center gap-1 rounded-lg border border-white/30 px-3 py-2"
        title="You get Telegram reminders. Click to stop them."
        onClick={async () => {
          if (!window.confirm('Stop your Telegram reminders?')) return;
          await getSupabase().rpc('unlink_my_telegram');
          const { data } = await getSupabase().rpc('my_telegram_link');
          if (data?.[0]) setState(data[0]);
          toast.success('Telegram reminders stopped');
        }}
      >
        <Send className="h-4 w-4" /> Telegram on
      </button>
    );
  return (
    <a
      className="flex items-center gap-1 rounded-lg border border-white/30 px-3 py-2"
      href={`https://t.me/${BOT}?start=${state.token}`}
      target="_blank"
      rel="noreferrer"
    >
      <Send className="h-4 w-4" /> Connect Telegram
    </a>
  );
}
