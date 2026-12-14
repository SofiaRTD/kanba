/**
 * Builds the Telegram messages. Pure functions, no network, so they are easy to test.
 * A message is only produced when there is something to report; otherwise null.
 */
import { addDays, isLate, reasons, type UrgencyTask } from '../tracker/urgency.ts';

export interface DigestTask extends UrgencyTask {
  code: string;
  title: string;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}
export interface DigestImage {
  id: string;
  board_id: string;
  status: string;
  created_at: string;
  decided_at: string | null;
}
export interface DigestBoard {
  id: string;
  name: string;
  approver_id: string | null;
}
export interface DigestPerson {
  id: string;
  name: string;
  job_title: string;
  access: string;
}
export interface DigestInput {
  today: string; // YYYY-MM-DD in the production's time zone
  since: string; // ISO time: "since yesterday's update"
  tasks: DigestTask[];
  images: DigestImage[];
  boards: DigestBoard[];
  people: DigestPerson[];
  siteUrl: string;
}

const MAX = 10;
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const day = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

function section(title: string, lines: string[]) {
  if (!lines.length) return '';
  const shown = lines.slice(0, MAX);
  if (lines.length > MAX) shown.push(`…and ${lines.length - MAX} more`);
  return `<b>${title} (${lines.length})</b>\n${shown.join('\n')}`;
}

function helpers(input: DigestInput) {
  const byId = new Map(input.tasks.map((t) => [t.id, t]));
  const who = (id: string | null) => {
    const p = input.people.find((x) => x.id === id);
    return p ? p.name || p.job_title : 'nobody yet';
  };
  const ctx = { today: input.today, byId };
  const open = input.tasks.filter((t) => t.status !== 'done');
  const urgentWhy = (t: DigestTask) =>
    reasons(t, ctx)
      .filter((r) => r.level === 'red')
      .map((r) => (r.label === 'Late' && t.due_date ? `late ${daysBetween(t.due_date, input.today)}d` : r.label.toLowerCase()))
      .join(', ');
  const isUrgent = (t: DigestTask) => reasons(t, ctx).some((r) => r.level === 'red');
  const dueSoon = (t: DigestTask) => !!t.due_date && !isLate(t, input.today) && t.due_date <= addDays(input.today, 1);
  const line = (t: DigestTask, extra: string) => `• <b>${esc(t.code)}</b> ${esc(t.title)} · ${esc(extra)}`;
  return { who, open, urgentWhy, isUrgent, dueSoon, line };
}

/** The daily update for the team group chat. */
export function teamDigest(input: DigestInput): string | null {
  const { who, open, urgentWhy, isUrgent, dueSoon, line } = helpers(input);
  const urgent = open.filter(isUrgent).map((t) => line(t, `${who(t.owner_id)} · ${urgentWhy(t)}`));
  const soon = open
    .filter((t) => dueSoon(t) && !isUrgent(t))
    .map((t) => line(t, `${who(t.owner_id)} · ${t.due_date === input.today ? 'today' : 'tomorrow'}`));

  const waitingByBoard = new Map<string, number>();
  for (const i of input.images) if (i.status === 'submitted') waitingByBoard.set(i.board_id, (waitingByBoard.get(i.board_id) ?? 0) + 1);
  const waiting = Array.from(waitingByBoard).map(([b, n]) => {
    const board = input.boards.find((x) => x.id === b);
    return `• ${esc(board?.name ?? 'Board')}: ${n} image${n > 1 ? 's' : ''} · approver ${esc(board?.approver_id ? who(board.approver_id) : 'Producers')}`;
  });

  const finished = input.tasks.filter((t) => t.status === 'done' && t.updated_at >= input.since).map((t) => line(t, who(t.owner_id)));
  const added = input.tasks.filter((t) => t.created_at >= input.since).map((t) => line(t, who(t.owner_id)));
  const decided = input.images
    .filter((i) => i.decided_at && i.decided_at >= input.since && (i.status === 'approved' || i.status === 'changes'))
    .map((i) => `• ${esc(input.boards.find((b) => b.id === i.board_id)?.name ?? 'Board')}: ${i.status === 'approved' ? 'approved' : 'changes requested'}`);
  const uploads = input.images.filter((i) => i.created_at >= input.since).length;

  const parts = [
    section('🔴 Urgent', urgent),
    section('🟡 Due today or tomorrow', soon),
    section('🖼 Images waiting on approval', waiting),
    section('✅ Finished since yesterday', finished),
    section('➕ New tasks', added),
    section('🗳 Image decisions', decided),
    uploads ? `<b>📤 New uploads:</b> ${uploads}` : '',
  ].filter(Boolean);
  if (!parts.length) return null;
  return [`<b>🎬 Daily update · ${day(input.today)}</b>`, ...parts, `<a href="${esc(input.siteUrl)}">Open the tracker</a>`].join('\n\n');
}

/** A personal reminder: only this person's own urgent or due-soon tasks, and approvals waiting on them. */
export function personalReminder(input: DigestInput, person: DigestPerson): string | null {
  const { open, urgentWhy, isUrgent, dueSoon, line } = helpers(input);
  const mine = open.filter((t) => t.owner_id === person.id);
  const urgent = mine.filter(isUrgent).map((t) => line(t, urgentWhy(t)));
  const soon = mine.filter((t) => dueSoon(t) && !isUrgent(t)).map((t) => line(t, t.due_date === input.today ? 'due today' : 'due tomorrow'));
  const myBoards = input.boards.filter((b) => person.access === 'producer' || (person.access === 'hod' && b.approver_id === person.id));
  const toApprove = myBoards
    .map((b) => ({ b, n: input.images.filter((i) => i.board_id === b.id && i.status === 'submitted').length }))
    .filter((x) => x.n)
    .map((x) => `• ${esc(x.b.name)}: ${x.n} image${x.n > 1 ? 's' : ''}`);

  const parts = [section('🔴 Needs you now', urgent), section('🟡 Due soon', soon), section('🖼 Waiting for your approval', toApprove)].filter(Boolean);
  if (!parts.length) return null;
  const first = (person.name || person.job_title).split(' ')[0];
  return [`<b>Morning ${esc(first)} 👋 Your reminders for ${day(input.today)}</b>`, ...parts, `<a href="${esc(input.siteUrl)}/#list">Open your tasks</a>`].join('\n\n');
}
