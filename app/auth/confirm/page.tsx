'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getSupabase } from '@/lib/supabase/client';

type OtpType = 'email' | 'magiclink' | 'invite' | 'signup' | 'recovery' | 'email_change';

/**
 * Where the button in the sign-in email lands: /auth/confirm?token_hash=...&type=email
 * It works in any browser or app on any device, because it doesn't depend on
 * anything saved by the browser that asked for the email.
 * The person presses "Sign in" here, so email scanners that open links in
 * advance can't use up the one-time link.
 */
function Confirm() {
  const params = useSearchParams();
  const tokenHash = params.get('token_hash');
  const type = (params.get('type') || 'email') as OtpType;
  const [state, setState] = useState<'ready' | 'working' | 'error'>(tokenHash ? 'ready' : 'error');
  const [error, setError] = useState(tokenHash ? '' : 'This link is missing its code');

  const signIn = async () => {
    setState('working');
    const supabase = getSupabase();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash!, type });
    if (error) {
      setState('error');
      setError(/expired|invalid/i.test(error.message) ? 'This link has expired or was already used' : error.message);
      return;
    }
    await supabase.rpc('link_my_account');
    window.location.replace('/');
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e2a33] p-6 text-center text-[#f4f7f9]">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-3xl font-black leading-tight">Rexie and the Last Shabu Shabu</h1>
        {state === 'error' ? (
          <>
            <p className="mb-2 text-lg font-semibold">That link didn’t work</p>
            <p className="mb-6 opacity-85">{error}. Sign-in links work once and expire after an hour.</p>
            <a className="inline-block rounded-lg bg-white px-5 py-3 font-semibold text-[#1e2a33]" href="/login">
              Get a new code
            </a>
          </>
        ) : (
          <button
            onClick={signIn}
            disabled={state === 'working'}
            className="h-12 w-full rounded-lg bg-white font-semibold text-[#1e2a33] disabled:opacity-60"
          >
            {state === 'working' ? 'Signing you in…' : 'Sign in to the tracker'}
          </button>
        )}
      </div>
    </main>
  );
}

export default function ConfirmPage() {
  return (
    <Suspense>
      <Confirm />
    </Suspense>
  );
}
