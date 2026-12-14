import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAdminSupabase } from '@/lib/supabase/server';
import { requireProducer, siteUrl } from '@/lib/supabase/require-producer';

// A Producer invites a person: they get a login, and an email with a sign-in link and a 6-digit code.
export async function POST(req: Request) {
  const auth = await requireProducer();
  if (auth.error) return auth.error;
  const { personId } = await req.json().catch(() => ({}));
  if (!personId) return NextResponse.json({ error: 'Missing person' }, { status: 400 });

  const admin = getAdminSupabase();
  const { data: person, error } = await admin.from('people').select('*').eq('id', personId).single();
  if (error || !person) return NextResponse.json({ error: 'Person not found' }, { status: 404 });
  if (!person.email) return NextResponse.json({ error: 'Add an email address first.' }, { status: 400 });
  if (person.access === 'none') return NextResponse.json({ error: 'Choose a sign-in role first.' }, { status: 400 });
  if (!person.active) return NextResponse.json({ error: 'This person is inactive. Set them active first.' }, { status: 400 });

  const redirectTo = `${siteUrl(req)}/auth/callback`;
  const email = String(person.email).trim().toLowerCase();

  // 1. Make sure they have a login (already confirmed, so no separate "confirm your email" step).
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error && !/already|exists|registered/i.test(created.error.message)) {
    return NextResponse.json({ error: created.error.message }, { status: 400 });
  }
  if (created.data?.user && !person.auth_user_id) {
    await admin.from('people').update({ auth_user_id: created.data.user.id }).eq('id', personId).is('auth_user_id', null);
  }

  // 2. Send the normal sign-in email: a link plus a 6-digit code (Supabase "Magic Link" template).
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
  });
  const otp = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } });
  if (otp.error) {
    const msg = /rate limit/i.test(otp.error.message)
      ? 'Supabase is limiting how many emails it sends. Set up your own email sender (SETUP.md step 3) or try again later.'
      : otp.error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  await admin.from('people').update({ invited_at: new Date().toISOString() }).eq('id', personId);
  return NextResponse.json({ ok: true });
}
