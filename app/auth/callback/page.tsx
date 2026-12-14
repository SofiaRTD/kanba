'use client';
import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';

/** Where login and invite links land. Handles every link format Supabase sends. */
export default function AuthCallback() {
  const [error, setError] = useState('');

  useEffect(() => {
    const supabase = getSupabase();
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const fail = (m: string) => setError(m);
    const done = async () => {
      await supabase.rpc('link_my_account');
      window.location.replace('/');
    };

    (async () => {
      const errDesc = hash.get('error_description') || url.searchParams.get('error_description');
      if (errDesc) return fail(errDesc.replace(/\+/g, ' '));

      const code = url.searchParams.get('code');
      const tokenHash = url.searchParams.get('token_hash');
      const type = url.searchParams.get('type');
      const access = hash.get('access_token');
      const refresh = hash.get('refresh_token');

      if (access && refresh) {
        const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
        return error ? fail(error.message) : done();
      }
      if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as 'magiclink' | 'invite' | 'email' });
        return error ? fail(error.message) : done();
      }
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        return error ? fail(error.message) : done();
      }
      const { data } = await supabase.auth.getSession();
      return data.session ? done() : fail('This sign-in link is missing its code.');
    })();
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center p-6 text-center">
      {error ? (
        <div className="max-w-sm">
          <h1 className="mb-2 text-xl font-bold">That link didn’t work</h1>
          <p className="mb-4 text-muted-foreground">
            This can happen when the email is opened in a different browser or app. Sign in with the 6-digit code instead.
          </p>
          <a className="underline" href="/login">
            Get a sign-in code
          </a>
        </div>
      ) : (
        <p>Signing you in…</p>
      )}
    </main>
  );
}
