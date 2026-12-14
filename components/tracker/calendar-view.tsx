'use client';
import { useState } from 'react';
import { useTracker } from './tracker-provider';
import { Dot, UrgencyKey } from './urgency-ui';
import { STAGE_ORDER, STAGE_STYLE } from '@/lib/tracker/constants';
import { ymd } from '@/lib/tracker/format';
import { sortTasks } from './list-view';
import { btn } from './ui';
import type { Task } from '@/lib/tracker/types';

export function CalendarView({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const t = useTracker();
  const [month, setMonth] = useState<string>(() => {
    const next = tasks
      .filter((x) => x.status !== 'done' && x.due_date)
      .map((x) => x.due_date!)
      .sort()
      .find((d) => d >= t.today);
    return (next || t.today).slice(0, 7);
  });
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(y, m - 1, 1 - ((first.getDay() + 6) % 7));
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    if (i >= 35 && d.getMonth() !== m - 1) break;
    cells.push(d);
  }
  const shift = (n: number) => setMonth(ymd(new Date(y, m - 1 + n, 1)).slice(0, 7));

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-[22px] font-bold">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button className={btn} onClick={() => shift(-1)} aria-label="Previous month">
          Previous
        </button>
        <button className={btn} onClick={() => setMonth(t.today.slice(0, 7))}>
          This month
        </button>
        <button className={btn} onClick={() => shift(1)} aria-label="Next month">
          Next
        </button>
      </div>
      <UrgencyKey />
      <div className="mb-2.5 flex flex-wrap gap-3.5 text-[13px] text-muted-foreground">
        {STAGE_ORDER.map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full" style={{ background: STAGE_STYLE[s].color }} />
            {STAGE_STYLE[s].label} calendar
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-xl border">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="border-b border-r bg-muted/60 p-1.5 text-xs font-semibold [&:nth-child(7)]:border-r-0">
            {d}
          </div>
        ))}
        {cells.map((d, i) => {
          const k = ymd(d);
          const ev = sortTasks(tasks.filter((x) => x.due_date === k));
          const out = d.getMonth() !== m - 1;
          return (
            <div key={i} className={`min-h-[70px] border-b border-r p-1 text-xs sm:min-h-[110px] sm:p-1.5 ${(i + 1) % 7 === 0 ? 'border-r-0' : ''} ${out ? 'bg-muted/60 text-muted-foreground' : ''}`}>
              <span className={k === t.today ? 'rounded-full bg-foreground px-1.5 text-background' : ''}>{d.getDate()}</span>
              {ev.map((task) => (
                <button
                  key={task.id}
                  onClick={() => onOpen(task.id)}
                  title={`${task.code} ${task.title}`}
                  className={`mt-0.5 flex w-full items-center gap-1 truncate rounded-md px-1 py-0.5 text-left text-[10.5px] sm:px-1.5 sm:text-xs ${task.status === 'done' ? 'line-through opacity-50' : ''}`}
                  style={{ background: `color-mix(in srgb, ${STAGE_STYLE[task.stage].color} 16%, transparent)` }}
                >
                  <Dot level={t.levelOf(task)} className="h-2 w-2" />
                  <span className="truncate">
                    {task.code} {task.title}
                  </span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">
        Each tint is one stage&apos;s calendar; the dot shows urgency. Deadlines are copied to the matching Google Calendar once the calendar link is
        switched on.
      </p>
    </div>
  );
}
