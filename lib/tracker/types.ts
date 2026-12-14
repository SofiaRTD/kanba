export type Access = 'producer' | 'hod' | 'crew' | 'none';
export type TaskStatus = 'todo' | 'doing' | 'approval' | 'blocked' | 'done';
export type Priority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type StageKey = 'pre' | 'prod' | 'post' | 'del';
export type ImageStatus = 'submitted' | 'approved' | 'changes' | 'record';

export interface Person {
  id: string;
  name: string;
  job_title: string;
  department: string;
  phone: string;
  email: string;
  access: Access;
  active: boolean;
  auth_user_id: string | null;
  invited_at: string | null;
}

export interface Stage {
  key: StageKey;
  name: string;
  code_prefix: string;
  sort: number;
  google_calendar_id: string | null;
}

export interface Board {
  id: string;
  name: string;
  stage: StageKey | null;
  approver_id: string | null;
  needs_approval: boolean;
  due_date: string | null;
  sort: number;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  stage: StageKey;
  status: TaskStatus;
  priority: Priority;
  owner_id: string | null;
  department: string;
  due_date: string | null;
  category: string;
  deliverable: string;
  notes: string;
  board_id: string | null;
  waits_on: string[];
  contact_ids: string[];
  created_at: string;
}

export interface TaskCost {
  task_id: string;
  budget: number | null;
  actual: number | null;
}

export interface BoardImage {
  id: string;
  board_id: string;
  task_id: string | null;
  file_path: string;
  caption: string;
  version: number;
  replaces_id: string | null;
  status: ImageStatus;
  uploaded_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string;
  created_at: string;
}

export interface Settings {
  id: number;
  title: string;
  shoot_day1: string | null;
}
