import type { StageKey, TaskStatus, Priority, Access } from './types';

/**
 * Stage colours. Deliberately no red: red is reserved for urgency only.
 * Change a stage colour here and it changes everywhere.
 */
export const STAGE_STYLE: Record<StageKey, { color: string; label: string; prefix: string }> = {
  pre: { color: '#2563eb', label: 'Pre-production', prefix: 'PP' },
  prod: { color: '#7c3aed', label: 'Production', prefix: 'PR' },
  post: { color: '#0e7490', label: 'Post-production', prefix: 'PO' },
  del: { color: '#475569', label: 'Delivery', prefix: 'DE' },
};
export const STAGE_ORDER: StageKey[] = ['pre', 'prod', 'post', 'del'];

export const STATUSES: { key: TaskStatus; label: string }[] = [
  { key: 'todo', label: 'Not started' },
  { key: 'doing', label: 'In progress' },
  { key: 'approval', label: 'Waiting on approval' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'done', label: 'Done' },
];
export const statusLabel = (k: TaskStatus) => STATUSES.find((s) => s.key === k)?.label ?? k;

export const PRIORITIES: Priority[] = ['Low', 'Normal', 'High', 'Urgent'];

export const ACCESS_LABEL: Record<Access, string> = {
  producer: 'Producer',
  hod: 'Head of Department',
  crew: 'Crew',
  none: 'Contact only (no sign-in)',
};
