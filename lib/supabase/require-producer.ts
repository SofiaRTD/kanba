import { NextResponse } from 'next/server';
import { getCurrentPerson } from './server';

/** Returns the signed-in Producer, or a ready-made error response. */
export async function requireProducer() {
  const me = await getCurrentPerson();
  if (!me) return { error: NextResponse.json({ error: 'Please sign in again.' }, { status: 401 }) };
  if (me.access !== 'producer') return { error: NextResponse.json({ error: 'Only Producers can do this.' }, { status: 403 }) };
  return { me };
}

export function siteUrl(req: Request) {
  return (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
}
