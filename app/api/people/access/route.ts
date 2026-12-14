import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/supabase/server';
import { requireProducer } from '@/lib/supabase/require-producer';

// A Producer switches someone's access off (Inactive) or back on.
// Inactive people are refused by the database rules straight away, and their
// login is also blocked so they cannot get a new session.
export async function POST(req: Request) {
  const auth = await requireProducer();
  if (auth.error) return auth.error;
  const { personId, active } = await req.json().catch(() => ({}));
  if (!personId || typeof active !== 'boolean') return NextResponse.json({ error: 'Missing details' }, { status: 400 });
  if (personId === auth.me.id && !active) return NextResponse.json({ error: 'You cannot switch off your own access.' }, { status: 400 });

  const admin = getAdminSupabase();
  const { data: person, error } = await admin.from('people').update({ active }).eq('id', personId).select().single();
  if (error || !person) return NextResponse.json({ error: error?.message || 'Person not found' }, { status: 400 });

  if (person.auth_user_id) {
    const ban = await admin.auth.admin.updateUserById(person.auth_user_id, { ban_duration: active ? 'none' : '876000h' });
    if (ban.error) return NextResponse.json({ error: 'Saved, but the login could not be blocked: ' + ban.error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
