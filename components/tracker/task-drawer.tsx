'use client';
import { useState } from 'react';
import { X } from 'lucide-react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useTracker } from './tracker-provider';
import { Flags } from './urgency-ui';
import { StatusPill, UploadDialog } from './approvals-view';
import { PRIORITIES, STAGE_ORDER, STAGE_STYLE, STATUSES, statusLabel } from '@/lib/tracker/constants';
import { Labeled, btn, field } from './ui';
import { sortTasks } from './list-view';
import type { Priority, StageKey, Task, TaskStatus } from '@/lib/tracker/types';

export function TaskDrawer({ id, onClose, onOpen }: { id: string | null; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useTracker();
  const task = id ? t.byId.get(id) : undefined;
  return (
    <Sheet open={!!task} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-[520px]">
        {task && <DrawerBody key={task.id} task={task} onClose={onClose} onOpen={onOpen} />}
      </SheetContent>
    </Sheet>
  );
}

function DrawerBody({ task, onClose, onOpen }: { task: Task; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useTracker();
  const [upload, setUpload] = useState(false);
  const manage = t.can.manage(task);
  const touch = t.can.touch(task);
  const cost = t.costs.get(task.id);
  const up = (patch: Partial<Task>) => t.updateTask(task.id, patch);
  const personLabel = (pid: string) => {
    const p = t.people.find((x) => x.id === pid);
    return p ? (p.name || p.job_title) + (p.name && p.job_title ? ' · ' + p.job_title : '') : '';
  };
  const blocks = t.tasks.filter((x) => x.waits_on.includes(task.id));
  const imgs = t.images.filter((i) => i.task_id === task.id);
  const board = t.boards.find((b) => b.id === task.board_id);

  // Text fields save when you leave them (or press Enter on one-line fields).
  const text = (k: 'title' | 'category' | 'deliverable', label: string, enabled: boolean, extra = '') => (
    <Labeled label={label} className={extra}>
      <input
        key={task[k]}
        className={field}
        defaultValue={task[k]}
        disabled={!enabled}
        list={k === 'category' ? 'categories' : undefined}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v !== task[k] && (k !== 'title' || v)) up({ [k]: v });
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </Labeled>
  );

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-4 py-3">
        <SheetTitle className="flex-1 text-sm font-normal text-muted-foreground">
          {task.code} · {STAGE_STYLE[task.stage].label}
        </SheetTitle>
        {manage && (
          <button
            className={btn}
            onClick={() => {
              onClose();
              t.deleteTask(task.id);
            }}
          >
            Delete
          </button>
        )}
        <button className={btn} onClick={onClose} aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid content-start gap-3.5 p-4 sm:grid-cols-2">
        <input
          key={task.title}
          aria-label="Task name"
          className="col-span-full rounded-lg border border-transparent bg-transparent py-1 text-[22px] font-bold leading-tight focus:border-input focus:px-2 focus:outline-none disabled:opacity-100"
          defaultValue={task.title}
          disabled={!manage}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v && v !== task.title) up({ title: v });
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <div className="col-span-full -mt-2">
          <Flags reasons={t.reasonsOf(task)} />
        </div>

        <Labeled label="Stage">
          <select
            className={field}
            disabled={!manage}
            value={task.stage}
            onChange={(e) => {
              const s = e.target.value as StageKey;
              if (s !== task.stage) up({ stage: s, code: t.nextCode(s) });
            }}
          >
            {STAGE_ORDER.map((s) => (
              <option key={s} value={s}>
                {STAGE_STYLE[s].label}
              </option>
            ))}
          </select>
        </Labeled>
        <Labeled label="Status">
          <select className={field} disabled={!touch} value={task.status} onChange={(e) => up({ status: e.target.value as TaskStatus })}>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </Labeled>
        <Labeled label="Person in charge">
          <select
            className={field}
            disabled={!manage}
            value={task.owner_id ?? ''}
            onChange={(e) => {
              const owner = e.target.value || null;
              const p = t.people.find((x) => x.id === owner);
              // Producers: the task follows its owner's department. HODs keep it in their own.
              up(t.can.producer && p?.department ? { owner_id: owner, department: p.department } : { owner_id: owner });
            }}
          >
            <option value="">Nobody yet</option>
            {t.people
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {personLabel(p.id)}
                </option>
              ))}
          </select>
        </Labeled>
        <Labeled label="Deadline">
          <input type="date" className={field} disabled={!manage} value={task.due_date ?? ''} onChange={(e) => up({ due_date: e.target.value || null })} />
        </Labeled>
        {text('category', 'Category', manage)}
        <datalist id="categories">
          {Array.from(new Set(t.tasks.map((x) => x.category).filter(Boolean)))
            .sort()
            .map((c) => (
              <option key={c} value={c} />
            ))}
        </datalist>
        <Labeled label="Priority">
          <select className={field} disabled={!manage} value={task.priority} onChange={(e) => up({ priority: e.target.value as Priority })}>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Labeled>
        <Labeled label="Department">
          <select className={field} disabled={!t.can.producer} value={task.department} onChange={(e) => up({ department: e.target.value })}>
            <option value="">None</option>
            {Array.from(new Set([...t.departments, task.department].filter(Boolean))).map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Labeled>
        <div />
        {cost ? (
          <>
            <Money label="Budget" value={cost.budget} enabled={manage} onSave={(v) => t.updateCost(task.id, { budget: v })} />
            <Money label="Actual cost" value={cost.actual} enabled={touch} onSave={(v) => t.updateCost(task.id, { actual: v })} />
          </>
        ) : (
          <p className="col-span-full text-xs text-muted-foreground">Costs for this task are visible to Producers and its department head.</p>
        )}
        {text('deliverable', 'Deliverable', manage, 'col-span-full')}
        <Labeled label="Image board" className="col-span-full">
          <select className={field} disabled={!manage} value={task.board_id ?? ''} onChange={(e) => up({ board_id: e.target.value || null })}>
            <option value="">None</option>
            {t.boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Labeled>

        <div className="col-span-full">
          <Labeled label="People to contact">
            {manage && (
              <select
                className={field}
                value=""
                onChange={(e) => e.target.value && up({ contact_ids: [...task.contact_ids, e.target.value] })}
              >
                <option value="">Add a person…</option>
                {t.people
                  .filter((p) => !task.contact_ids.includes(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {personLabel(p.id)}
                    </option>
                  ))}
              </select>
            )}
          </Labeled>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {task.contact_ids.map((cid) => {
              const c = t.people.find((x) => x.id === cid);
              if (!c) return null;
              return (
                <Tag key={cid} onRemove={manage ? () => up({ contact_ids: task.contact_ids.filter((x) => x !== cid) }) : undefined}>
                  {c.name || c.job_title}
                  {c.phone && (
                    <>
                      {' · '}
                      <a href={`tel:${c.phone}`}>{c.phone}</a>
                    </>
                  )}
                  {c.email && (
                    <>
                      {' · '}
                      <a href={`mailto:${c.email}`}>{c.email}</a>
                    </>
                  )}
                </Tag>
              );
            })}
            {!task.contact_ids.length && <span className="text-[13px] text-muted-foreground">No contacts added.</span>}
          </div>
        </div>

        <div className="col-span-full">
          <Labeled label="Waits on (must finish first)">
            {manage && (
              <select className={field} value="" onChange={(e) => e.target.value && up({ waits_on: [...task.waits_on, e.target.value] })}>
                <option value="">Add a task this waits on…</option>
                {STAGE_ORDER.map((s) => (
                  <optgroup key={s} label={STAGE_STYLE[s].label}>
                    {sortTasks(t.tasks.filter((x) => x.stage === s && x.id !== task.id && !task.waits_on.includes(x.id))).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.code} {x.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
          </Labeled>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {task.waits_on.map((wid) => {
              const w = t.byId.get(wid);
              if (!w) return null;
              return (
                <Tag key={wid} onRemove={manage ? () => up({ waits_on: task.waits_on.filter((x) => x !== wid) }) : undefined}>
                  <button className="underline" onClick={() => onOpen(wid)}>
                    {w.code}
                  </button>{' '}
                  {w.title} · {statusLabel(w.status)}
                </Tag>
              );
            })}
            {!task.waits_on.length && <span className="text-[13px] text-muted-foreground">Nothing. This task can start any time.</span>}
          </div>
          {!!blocks.length && (
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              Tasks waiting on this one:{' '}
              {blocks.map((x, i) => (
                <span key={x.id}>
                  {i > 0 && ', '}
                  <button className="underline" onClick={() => onOpen(x.id)}>
                    {x.code}
                  </button>
                </span>
              ))}
            </p>
          )}
        </div>

        <Labeled label="Notes" className="col-span-full">
          <textarea
            key={task.notes}
            rows={4}
            className={`${field} h-auto py-2`}
            defaultValue={task.notes}
            disabled={!touch}
            onBlur={(e) => e.target.value !== task.notes && up({ notes: e.target.value })}
          />
        </Labeled>

        <div className="col-span-full">
          <span className="text-[13px] font-medium text-muted-foreground">Images for approval{board ? ` · ${board.name} board` : ''}</span>
          <div className="my-1.5 grid grid-cols-[repeat(auto-fill,minmax(90px,1fr))] gap-2">
            {imgs.map((i) => (
              <figure key={i.id} className="m-0 text-[11.5px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t.imageUrl(i.file_path) && <img src={t.imageUrl(i.file_path)} alt={i.caption} className="aspect-square w-full rounded-lg object-cover" />}
                <figcaption className="mt-1">
                  <StatusPill status={i.status} />
                </figcaption>
              </figure>
            ))}
            {!imgs.length && <span className="text-[13px] text-muted-foreground">No images yet.</span>}
          </div>
          {t.can.upload(task) && (
            <button className={btn} onClick={() => setUpload(true)}>
              Upload images
            </button>
          )}
        </div>
      </div>
      {upload && (
        <UploadDialog
          initial={{ boardId: task.board_id || t.boards[0]?.id || '', taskId: task.id, replacesId: null }}
          onClose={() => setUpload(false)}
        />
      )}
    </div>
  );
}

function Money({ label, value, enabled, onSave }: { label: string; value: number | null; enabled: boolean; onSave: (v: number | null) => void }) {
  return (
    <Labeled label={label}>
      <input
        key={String(value)}
        type="number"
        min={0}
        step={1}
        inputMode="decimal"
        className={field}
        defaultValue={value ?? ''}
        disabled={!enabled}
        onBlur={(e) => {
          const v = e.target.value === '' ? null : Number(e.target.value);
          if (v !== (value === null ? null : Number(value))) onSave(v);
        }}
      />
    </Labeled>
  );
}

function Tag({ children, onRemove }: { children: React.ReactNode; onRemove?: () => void }) {
  return (
    <span className="flex items-center gap-1 rounded-full border bg-muted/60 py-0.5 pl-2.5 pr-1 text-[13px]">
      <span>{children}</span>
      {onRemove && (
        <button className="px-2 leading-none" aria-label="Remove" onClick={onRemove}>
          ×
        </button>
      )}
    </span>
  );
}
