'use client';
import { useState } from 'react';
import { useTracker } from './tracker-provider';
import { Dot, Flags, UrgencyKey } from './urgency-ui';
import { STAGE_ORDER, STAGE_STYLE, STATUSES, statusLabel } from '@/lib/tracker/constants';
import { fmtDate } from '@/lib/tracker/format';
import { isLate } from '@/lib/tracker/urgency';
import { field } from './ui';
import type { Task, TaskStatus } from '@/lib/tracker/types';

export const sortTasks = (a: Task[]) =>
  a.slice().sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999') || x.code.localeCompare(y.code));

export function StatusSelect({ task }: { task: Task }) {
  const t = useTracker();
  if (!t.can.touch(task)) return <span className="text-sm text-muted-foreground">{statusLabel(task.status)}</span>;
  return (
    <select
      aria-label="Status"
      className={`${field} h-9 w-full px-2 text-sm`}
      value={task.status}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => t.updateTask(task.id, { status: e.target.value as TaskStatus })}
    >
      {STATUSES.map((s) => (
        <option key={s.key} value={s.key}>
          {s.label}
        </option>
      ))}
    </select>
  );
}

// Phone: task name and date on top, status and flags underneath. Computer: one row of columns.
const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 px-3.5 py-2.5 md:grid-cols-[150px_64px_minmax(0,1fr)_140px_150px_100px_120px] md:gap-y-0.5 md:py-2';

export function ListView({ tasks, onOpen, stageFilter }: { tasks: Task[]; onOpen: (id: string) => void; stageFilter: string }) {
  const t = useTracker();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  return (
    <div>
      <UrgencyKey />
      {STAGE_ORDER.filter((s) => !stageFilter || s === stageFilter).map((s) => {
        const list = sortTasks(tasks.filter((x) => x.stage === s));
        const all = t.tasks.filter((x) => x.stage === s);
        const done = all.filter((x) => x.status === 'done').length;
        const c = collapsed[s];
        return (
          <section key={s} className="mb-5 overflow-hidden rounded-xl border">
            <button
              className="flex w-full items-center gap-2.5 bg-muted/60 px-3.5 py-3 text-left"
              aria-expanded={!c}
              onClick={() => setCollapsed((x) => ({ ...x, [s]: !c }))}
            >
              <span className="h-3 w-3 rounded-full" style={{ background: STAGE_STYLE[s].color }} />
              <h2 className="text-lg font-bold">{STAGE_STYLE[s].label}</h2>
              <span className="text-sm text-muted-foreground">
                {done} of {all.length} done
              </span>
              <span className="ml-auto text-sm text-muted-foreground">{c ? 'Show' : 'Hide'}</span>
            </button>
            {!c && (
              <>
                <div className={`${ROW} hidden border-t text-xs text-muted-foreground md:grid`}>
                  <span>Status</span>
                  <span>ID</span>
                  <span>Task</span>
                  <span>Category</span>
                  <span>Person in charge</span>
                  <span>Deadline</span>
                  <span>Flags</span>
                </div>
                {list.map((task) => (
                  <div key={task.id} className={`${ROW} cursor-pointer border-t hover:bg-muted/50`} onClick={() => onOpen(task.id)}>
                    <span className="order-3 max-w-[180px] md:order-none md:max-w-none">
                      <StatusSelect task={task} />
                    </span>
                    <span className="hidden text-xs tabular-nums text-muted-foreground md:block">{task.code}</span>
                    <span className={`order-1 flex items-center gap-2 font-medium md:order-none ${task.status === 'done' ? 'text-muted-foreground line-through' : ''}`}>
                      <Dot level={t.levelOf(task)} />
                      <span className="truncate">{task.title}</span>
                    </span>
                    <span className="hidden truncate justify-self-start rounded-full border bg-muted/60 px-2 text-xs md:block">{task.category}</span>
                    <span className="hidden truncate text-sm text-muted-foreground md:block">{t.personName(task.owner_id)}</span>
                    <span className={`order-2 truncate text-sm md:order-none ${isLate(task, t.today) ? 'font-semibold text-[#b42318]' : 'text-muted-foreground'}`}>
                      {fmtDate(task.due_date)}
                    </span>
                    <span className="order-4 justify-self-end md:order-none md:justify-self-auto">
                      <Flags reasons={t.reasonsOf(task)} />
                    </span>
                  </div>
                ))}
                {!list.length && <div className="border-t p-8 text-center text-muted-foreground">No tasks match.</div>}
                {t.can.create && (
                  <form
                    className="flex gap-2 border-t px-3.5 py-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const v = (drafts[s] || '').trim();
                      if (!v) return;
                      setDrafts((d) => ({ ...d, [s]: '' }));
                      await t.createTask(s, v);
                    }}
                  >
                    <input
                      className={`${field} flex-1 border-dashed`}
                      placeholder={`Add a task to ${STAGE_STYLE[s].label} and press Enter`}
                      aria-label={`New task in ${STAGE_STYLE[s].label}`}
                      value={drafts[s] || ''}
                      onChange={(e) => setDrafts((d) => ({ ...d, [s]: e.target.value }))}
                    />
                    <button className="h-10 rounded-lg border px-3 text-sm">Add</button>
                  </form>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
