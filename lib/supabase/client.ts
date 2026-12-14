'use client';
import { createBrowserClient } from '@supabase/ssr';

let client: ReturnType<typeof createBrowserClient> | null = null;

/** The Supabase client used in the browser. One shared instance. */
export function getSupabase() {
  if (!client) {
    client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      // Implicit flow: the login link works even if the email is opened in a
      // different browser or app from the one that asked for it (common on phones).
      { auth: { flowType: 'implicit', detectSessionInUrl: true } },
    );
  }
  return client;
}
