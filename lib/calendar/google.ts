import { createSign } from 'crypto';

/**
 * Google Calendar, one-way from the tracker. Uses a Google service account:
 * each stage calendar is shared with the service account's email ("Make changes
 * to events"), and its Calendar ID is saved on the stage in Supabase.
 *
 * Switched off until GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY are set.
 */
export function calendarConfigured() {
  return !!(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY);
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let cached: { token: string; exp: number } | null = null;

async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const key = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const sig = b64url(createSign('RSA-SHA256').update(`${header}.${claim}`).sign(key));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${sig}` }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error('Google sign-in failed: ' + (json.error_description || json.error));
  cached = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return cached.token;
}

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404 || res.status === 410) return null; // already gone
  if (!res.ok) throw new Error(`Google Calendar ${method} failed: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

export interface CalendarEvent {
  summary: string;
  description: string;
  date: string; // YYYY-MM-DD, all-day
}

const nextDay = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

const body = (e: CalendarEvent) => ({
  summary: e.summary,
  description: e.description,
  start: { date: e.date },
  end: { date: nextDay(e.date) },
  transparency: 'transparent',
});

/** Stored on the task as "calendarId::eventId" so we know where the event lives. */
export const packRef = (calendarId: string, eventId: string) => `${calendarId}::${eventId}`;
export const unpackRef = (ref: string | null) => {
  if (!ref || !ref.includes('::')) return null;
  const [calendarId, eventId] = ref.split('::');
  return { calendarId, eventId };
};

export async function upsertEvent(calendarId: string, existing: string | null, e: CalendarEvent): Promise<string> {
  const ref = unpackRef(existing);
  if (ref && ref.calendarId === calendarId) {
    const updated = await api('PATCH', `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(ref.eventId)}`, body(e));
    if (updated) return existing!;
  } else if (ref) {
    await deleteEvent(existing); // task moved to another stage's calendar
  }
  const created = await api('POST', `/calendars/${encodeURIComponent(calendarId)}/events`, body(e));
  return packRef(calendarId, created.id);
}

export async function deleteEvent(existing: string | null) {
  const ref = unpackRef(existing);
  if (!ref) return;
  await api('DELETE', `/calendars/${encodeURIComponent(ref.calendarId)}/events/${encodeURIComponent(ref.eventId)}`);
}
