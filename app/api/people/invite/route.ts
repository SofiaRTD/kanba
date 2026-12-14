import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAdminSupabase } from '@/lib/supabase/server';
import { requireProducer, siteUrl } from '@/lib/supabase/require-producer';

// A Producer invites a person: Supabase emails them a one-time login link.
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
  const invite = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });

  if (invite.error) {
    // Already has a login (e.g. invited before): send a normal sign-in link instead.
    if (!/already|exists|registered/i.test(invite.error.message)) {
      return NextResponse.json({ error: invite.error.message }, { status: 400 });
    }
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
    });
    const otp = await anon.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } });
    if (otp.error) return NextResponse.json({ error: otp.error.message }, { status: 400 });
  } else if (invite.data.user && !person.auth_user_id) {
    await admin.from('people').update({ auth_user_id: invite.data.user.id }).eq('id', personId).is('auth_user_id', null);
  }

  await admin.from('people').update({ invited_at: new Date().toISOString() }).eq('id', personId);
  return NextResponse.json({ ok: true });
}
