'use client';
import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e2a33] p-5 text-[#f4f7f9]">
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-black leading-tight">Rexie and the Last Shabu Shabu</h1>
        <p className="mb-8 mt-2 opacity-85">Production tracker for invited crew.</p>
        {state === 'sent' ? (
          <div className="rounded-xl bg-white/10 p-4">
            <p className="font-semibold">Check your email.</p>
            <p className="mt-1 text-sm opacity-85">
              If {email} has been invited, a sign-in link is on its way. Open it on this device. The link works once and expires after an hour.
            </p>
            <button className="mt-4 text-sm underline" onClick={() => setState('idle')}>
              Use a different email
            </button>
          </div>
        ) : (
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setState('sending');
              const { error } = await getSupabase().auth.signInWithOtp({
                email: email.trim().toLowerCase(),
                options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback` },
              });
              // Uninvited emails get the same reply, so the page doesn't reveal who is on the crew.
              if (error && !/signups not allowed|not found|invalid login/i.test(error.message)) {
                setState('error');
                setMessage(error.message);
              } else setState('sent');
            }}
          >
            <label className="grid gap-1 text-sm">
              Your email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-lg border border-white/30 bg-white/10 px-3 text-base text-white placeholder:text-white/50"
                placeholder="you@example.com"
              />
            </label>
            <button disabled={state === 'sending'} className="h-12 rounded-lg bg-white font-semibold text-[#1e2a33] disabled:opacity-60">
              {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
            {state === 'error' && <p className="text-sm text-[#f5c542]">{message}</p>}
            <p className="text-xs opacity-70">No password needed. Only people a Producer has invited can sign in.</p>
          </form>
        )}
      </div>
    </main>
  );
}
