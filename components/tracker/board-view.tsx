'use client';
import { useState } from 'react';
import { useTracker } from './tracker-provider';
import { Dot, Flags, UrgencyKey } from './urgency-ui';
import { STAGE_STYLE, STATUSES } from '@/lib/tracker/constants';
import { fmtDate } from '@/lib/tracker/format';
import { isLate } from '@/lib/tracker/urgency';
import { sortTasks, StatusSelect } from './list-view';
import type { Task, TaskStatus } from '@/lib/tracker/types';

/** Kanban board by status. Drag cards on a computer; use the status menu on a phone. */
export function BoardView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const t = useTracker();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const sorted = sortTasks(tasks);

  return (
    <div>
      <UrgencyKey />
      <div className="grid snap-x grid-cols-[repeat(5,minmax(240px,1fr))] gap-3 overflow-x-auto pb-5">
        {STATUSES.map((s) => {
          const list = sorted.filter((x) => x.status === s.key);
          return (
            <div
              key={s.key}
              className={`min-h-[300px] snap-start rounded-xl bg-muted/60 p-2.5 ${over === s.key ? 'outline-dashed outline-2 outline-blue-600' : ''}`}
              onDragOver={(e) => {
                if (!drag) return;
                e.preventDefault();
                setOver(s.key);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                const task = drag ? t.byId.get(drag) : null;
                if (task && task.status !== s.key) t.updateTask(task.id, { status: s.key as TaskStatus });
                setDrag(null);
                setOver(null);
              }}
            >
              <h3 className="flex justify-between px-1 pb-2.5 pt-1 text-[15px] font-bold">
                <span>{s.label}</span>
                <span className="text-sm font-normal text-muted-foreground">{list.length}</span>
              </h3>
              {list.map((task) => (
                <div
                  key={task.id}
                  draggable={t.can.touch(task)}
                  onDragStart={() => setDrag(task.id)}
                  onDragEnd={() => {
                    setDrag(null);
                    setOver(null);
                  }}
                  onClick={() => onOpen(task.id)}
                  className="mb-2 cursor-pointer rounded-[10px] border bg-background px-3 py-2.5"
                >
                  <div className="text-xs font-semibold" style={{ color: STAGE_STYLE[task.stage].color }}>
                    {task.code} · {STAGE_STYLE[task.stage].label}
                  </div>
                  <div className="flex items-start gap-2 font-medium">
                    <Dot level={t.levelOf(task)} className="mt-1.5" />
                    {task.title}
                  </div>
                  <div className="mt-1.5 flex justify-between gap-2 text-[13px] text-muted-foreground">
                    <span className="truncate">{t.personName(task.owner_id)}</span>
                    <span className={isLate(task, t.today) ? 'font-semibold text-[#b42318]' : ''}>{fmtDate(task.due_date)}</span>
                  </div>
                  <div className="mt-1.5">
                    <Flags reasons={t.reasonsOf(task)} />
                  </div>
                  <div className="mt-2 md:hidden">
                    <StatusSelect task={task} />
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
