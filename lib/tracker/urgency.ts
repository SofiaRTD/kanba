/**
 * THE one urgency colour scale for the whole tracker (ClickUp style).
 *
 *   green  = on track
 *   yellow = needs attention soon
 *   red    = urgent. Red is used for nothing else anywhere in the app.
 *
 * Every dot, flag, count and calendar marker reads from this file, so the
 * rules and colours only ever need changing here.
 */

export type Level = 'green' | 'yellow' | 'red' | 'done';

export const URGENCY: Record<Level, { label: string; meaning: string; color: string; text: string }> = {
  green: { label: 'On track', meaning: 'Open task with nothing flagged', color: '#16a34a', text: '#ffffff' },
  yellow: {
    label: 'Needs attention soon',
    meaning: 'Waits on a late or blocked task, due within 7 days, over budget, image awaiting approval, or High priority',
    color: '#f5b301',
    text: '#2b2100',
  },
  red: { label: 'Urgent', meaning: 'Past its deadline, Blocked, or Urgent priority', color: '#d92d20', text: '#ffffff' },
  done: { label: 'Done', meaning: 'Finished', color: '#cbd5e1', text: '#0f172a' },
};

/** How many days ahead counts as "due soon". */
export const DUE_SOON_DAYS = 7;

export interface UrgencyTask {
  id: string;
  status: string;
  priority: string;
  due_date: string | null;
  waits_on: string[];
}

export interface UrgencyContext {
  today: string; // YYYY-MM-DD
  byId: Map<string, UrgencyTask>;
  cost?: { budget: number | null; actual: number | null };
  imagesPending?: boolean;
}

export type Reason = { level: 'red' | 'yellow'; label: string };

export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function isLate(t: UrgencyTask, today: string) {
  return !!t.due_date && t.status !== 'done' && t.due_date < today;
}

export function reasons(t: UrgencyTask, ctx: UrgencyContext): Reason[] {
  if (t.status === 'done') return [];
  const r: Reason[] = [];
  const late = isLate(t, ctx.today);
  if (late) r.push({ level: 'red', label: 'Late' });
  if (t.status === 'blocked') r.push({ level: 'red', label: 'Blocked' });
  if (t.priority === 'Urgent') r.push({ level: 'red', label: 'Urgent' });

  const atRisk = t.waits_on.some((id) => {
    const w = ctx.byId.get(id);
    return !!w && w.status !== 'done' && (isLate(w, ctx.today) || w.status === 'blocked');
  });
  if (atRisk) r.push({ level: 'yellow', label: 'At risk' });
  if (!late && t.due_date && t.due_date <= addDays(ctx.today, DUE_SOON_DAYS)) r.push({ level: 'yellow', label: 'Due this week' });
  const c = ctx.cost;
  if (c && (c.budget ?? 0) > 0 && (c.actual ?? 0) > (c.budget ?? 0)) r.push({ level: 'yellow', label: 'Over budget' });
  if (ctx.imagesPending) r.push({ level: 'yellow', label: 'Awaiting approval' });
  if (t.priority === 'High') r.push({ level: 'yellow', label: 'High priority' });
  return r;
}

export function level(t: UrgencyTask, ctx: UrgencyContext): Level {
  if (t.status === 'done') return 'done';
  const r = reasons(t, ctx);
  if (r.some((x) => x.level === 'red')) return 'red';
  return r.length ? 'yellow' : 'green';
}

export function todayYmd(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
