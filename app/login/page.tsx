'use client';
import { useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';

/**
 * Sign in with an emailed link OR the 6-digit code in the same email.
 * The code works even when the link fails (opened in another browser or app,
 * or already "clicked" by a work email scanner).
 */
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'verifying'>('idle');
  const [message, setMessage] = useState('');

  const clean = email.trim().toLowerCase();

  const send = async () => {
    setState('sending');
    setMessage('');
    const { error } = await getSupabase().auth.signInWithOtp({
      email: clean,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error && /rate limit/i.test(error.message)) {
      setState('idle');
      setMessage('Too many emails were sent in a short time. Wait a few minutes and try again.');
      return;
    }
    // Uninvited emails get the same reply, so the page doesn't reveal who is on the crew.
    if (error && !/signups not allowed|not found|invalid login/i.test(error.message)) {
      setState('idle');
      setMessage(error.message);
      return;
    }
    setState('sent');
  };

  const verify = async () => {
    setState('verifying');
    setMessage('');
    const { error } = await getSupabase().auth.verifyOtp({ email: clean, token: code.replace(/\D/g, ''), type: 'email' });
    if (error) {
      setState('sent');
      setMessage(/expired|invalid/i.test(error.message) ? 'That code is wrong or has expired. Check the newest email, or send a new code.' : error.message);
      return;
    }
    await getSupabase().rpc('link_my_account');
    window.location.replace('/');
  };

  const input = 'h-12 rounded-lg border border-white/30 bg-white/10 px-3 text-base text-white placeholder:text-white/50';
  const primary = 'h-12 rounded-lg bg-white font-semibold text-[#1e2a33] disabled:opacity-60';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e2a33] p-5 text-[#f4f7f9]">
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-black leading-tight">Rexie and the Last Shabu Shabu</h1>
        <p className="mb-8 mt-2 opacity-85">Production tracker for invited crew.</p>

        {state === 'idle' || state === 'sending' ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              send();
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
                className={input}
                placeholder="you@example.com"
              />
            </label>
            <button disabled={state === 'sending'} className={primary}>
              {state === 'sending' ? 'Sending…' : 'Email me a sign-in code'}
            </button>
            {message && <p className="text-sm text-[#f5c542]">{message}</p>}
            <p className="text-xs opacity-70">No password needed. Only people a Producer has invited can sign in.</p>
          </form>
        ) : (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              verify();
            }}
          >
            <p className="text-sm opacity-90">
              If <b>{clean}</b> has been invited, an email is on its way. Type the code from it below, or press the link in the email.
            </p>
            <label className="grid gap-1 text-sm">
              Code from the email
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]*"
                maxLength={12}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={`${input} text-center text-2xl tracking-[0.4em]`}
                placeholder="123456"
              />
            </label>
            <button disabled={state === 'verifying' || code.replace(/\D/g, '').length < 6} className={primary}>
              {state === 'verifying' ? 'Checking…' : 'Sign in'}
            </button>
            {message && <p className="text-sm text-[#f5c542]">{message}</p>}
            <div className="flex justify-between text-sm">
              <button type="button" className="underline" onClick={() => { setState('idle'); setCode(''); }}>
                Use a different email
              </button>
              <button type="button" className="underline" onClick={send}>
                Send a new code
              </button>
            </div>
            <p className="text-xs opacity-70">The code works once and expires after an hour. Check your spam folder if it hasn’t arrived.</p>
          </form>
        )}
      </div>
    </main>
  );
}
