'use client';
import { useMemo, useRef, useState } from 'react';
import { useTracker } from './tracker-provider';
import { URGENCY } from '@/lib/tracker/urgency';
import { Labeled, Modal, btn, btnPrimary, field } from './ui';
import type { BoardImage } from '@/lib/tracker/types';

const PILL: Record<BoardImage['status'], { label: string; level: keyof typeof URGENCY }> = {
  submitted: { label: 'Waiting on approval', level: 'yellow' },
  changes: { label: 'Changes requested', level: 'yellow' },
  approved: { label: 'Approved', level: 'green' },
  record: { label: 'Reference', level: 'done' },
};

export function StatusPill({ status }: { status: BoardImage['status'] }) {
  const p = PILL[status];
  return (
    <span className="self-start rounded-full px-2 py-px text-xs font-semibold" style={{ background: URGENCY[p.level].color, color: URGENCY[p.level].text }}>
      {p.label}
    </span>
  );
}

const rootOf = (i: BoardImage) => i.replaces_id ?? i.id;

export function ApprovalsView({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useTracker();
  const [boardId, setBoardId] = useState('');
  const [upload, setUpload] = useState<{ boardId: string; taskId: string; replacesId: string | null } | null>(null);
  const [decide, setDecide] = useState<{ image: BoardImage; decision: 'approved' | 'changes' } | null>(null);
  const [zoom, setZoom] = useState<BoardImage | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const board = t.boards.find((b) => b.id === boardId);

  // Show only the newest version of each image; older versions sit behind "earlier versions".
  const latest = useMemo(() => {
    const byRoot = new Map<string, BoardImage[]>();
    for (const i of t.images) {
      const list = byRoot.get(rootOf(i)) ?? [];
      list.push(i);
      byRoot.set(rootOf(i), list);
    }
    const out: { img: BoardImage; versions: BoardImage[] }[] = [];
    byRoot.forEach((versions) => {
      versions.sort((a, b) => b.version - a.version || b.created_at.localeCompare(a.created_at));
      out.push({ img: versions[0], versions });
    });
    return out
      .filter((x) => !boardId || x.img.board_id === boardId)
      .sort((a, b) => b.img.created_at.localeCompare(a.img.created_at));
  }, [t.images, boardId]);

  const waiting = (id: string) => t.images.filter((i) => i.board_id === id && i.status === 'submitted').length;
  const approvers = t.people.filter((p) => p.access === 'producer' || p.access === 'hod');

  return (
    <div className="py-4">
      <div className="mb-3.5 flex flex-wrap gap-1.5">
        <Chip on={!boardId} onClick={() => setBoardId('')}>
          All boards
        </Chip>
        {t.boards.map((b) => (
          <Chip key={b.id} on={boardId === b.id} onClick={() => setBoardId(b.id)}>
            {b.name}
            {waiting(b.id) ? ` · ${waiting(b.id)} waiting` : ''}
          </Chip>
        ))}
      </div>

      {board && (
        <div className="mb-3 flex flex-wrap items-end gap-3 rounded-xl border bg-muted/40 p-3 text-sm">
          <Labeled label="Approver">
            <select
              className={field}
              disabled={!t.can.producer || !board.needs_approval}
              value={board.approver_id ?? ''}
              onChange={(e) => t.updateBoard(board.id, { approver_id: e.target.value || null })}
            >
              <option value="">{board.needs_approval ? 'Producers only' : 'No approval (record only)'}</option>
              {approvers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || p.job_title}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Approval deadline">
            <input
              type="date"
              className={field}
              disabled={!t.can.producer}
              value={board.due_date ?? ''}
              onChange={(e) => t.updateBoard(board.id, { due_date: e.target.value || null })}
            />
          </Labeled>
          <span className="text-muted-foreground">
            Linked tasks:{' '}
            {t.tasks
              .filter((x) => x.board_id === board.id)
              .map((x) => (
                <button key={x.id} className="mr-1 underline" onClick={() => onOpen(x.id)}>
                  {x.code}
                </button>
              ))}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pb-4">
        {t.can.upload() || t.tasks.some((x) => t.can.upload(x)) ? (
          <button className={btnPrimary} onClick={() => setUpload({ boardId: boardId || t.boards[0]?.id || '', taskId: '', replacesId: null })}>
            Upload to {board?.name ?? 'a board'}
          </button>
        ) : null}
        <span className="text-[13px] text-muted-foreground">
          Upload references, then the approver approves them or asks for changes with a note. Every upload is kept as a version.
        </span>
      </div>

      {latest.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5">
          {latest.map(({ img, versions }) => {
            const b = t.boards.find((x) => x.id === img.board_id);
            const task = img.task_id ? t.byId.get(img.task_id) : undefined;
            const url = t.imageUrl(img.file_path);
            return (
              <div key={img.id} className="flex flex-col overflow-hidden rounded-xl border">
                <button onClick={() => setZoom(img)} className="block aspect-[4/3] w-full cursor-zoom-in bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {url && <img src={url} alt={img.caption} loading="lazy" className="h-full w-full object-cover" />}
                </button>
                <div className="flex flex-1 flex-col gap-1.5 px-3 py-2.5">
                  <StatusPill status={img.status} />
                  <b>{img.caption || 'Untitled'}</b>
                  <span className="text-[13px] text-muted-foreground">
                    {b?.name}
                    {task && (
                      <>
                        {' · '}
                        <button className="underline" onClick={() => onOpen(task.id)}>
                          {task.code} {task.title}
                        </button>
                      </>
                    )}
                  </span>
                  <span className="text-[13px] text-muted-foreground">
                    Version {img.version}
                    {versions.length > 1 && (
                      <>
                        {' · '}
                        <button className="underline" onClick={() => setHistory(history === img.id ? null : img.id)}>
                          {versions.length - 1} earlier
                        </button>
                      </>
                    )}
                    {img.uploaded_by && ` · by ${t.personName(img.uploaded_by)}`}
                  </span>
                  {img.decision_note && <span className="text-[13px]">Note: {img.decision_note}</span>}
                  {img.decided_by && <span className="text-[13px] text-muted-foreground">Decided by {t.personName(img.decided_by)}</span>}
                  {history === img.id && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {versions.slice(1).map((v) => (
                        <button key={v.id} onClick={() => setZoom(v)} className="text-left text-[11px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {t.imageUrl(v.file_path) && <img src={t.imageUrl(v.file_path)} alt="" className="aspect-square w-full rounded object-cover" />}
                          v{v.version} · {PILL[v.status].label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                    {img.status === 'submitted' && t.can.approve(b) && (
                      <>
                        <button className={`${btn} h-9 flex-1`} onClick={() => setDecide({ image: img, decision: 'approved' })}>
                          Approve
                        </button>
                        <button className={`${btn} h-9 flex-1`} onClick={() => setDecide({ image: img, decision: 'changes' })}>
                          Request changes
                        </button>
                      </>
                    )}
                    {t.can.upload(task) && (
                      <button
                        className={`${btn} h-9 flex-1`}
                        onClick={() => setUpload({ boardId: img.board_id, taskId: img.task_id ?? '', replacesId: rootOf(img) })}
                      >
                        New version
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-10 text-center text-muted-foreground">No images on this board yet.</div>
      )}

      {upload && <UploadDialog initial={upload} onClose={() => setUpload(null)} />}
      {decide && <DecideDialog {...decide} onClose={() => setDecide(null)} />}
      <Modal open={!!zoom} onClose={() => setZoom(null)} title={zoom?.caption || 'Image'}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {zoom && t.imageUrl(zoom.file_path) && <img src={t.imageUrl(zoom.file_path)} alt={zoom.caption} className="max-w-full rounded-lg" />}
        {zoom?.decision_note && <p className="text-sm text-muted-foreground">Note: {zoom.decision_note}</p>}
      </Modal>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`min-h-9 rounded-full border px-3.5 py-1.5 text-sm ${on ? 'border-foreground bg-foreground text-background' : ''}`}>
      {children}
    </button>
  );
}

export function UploadDialog({ initial, onClose }: { initial: { boardId: string; taskId: string; replacesId: string | null }; onClose: () => void }) {
  const t = useTracker();
  const [boardId, setBoardId] = useState(initial.boardId);
  const [taskId, setTaskId] = useState(initial.taskId);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const taskOptions = t.tasks.filter((x) => t.can.upload(x)).sort((a, b) => a.code.localeCompare(b.code));
  const needsTask = !(t.me?.access === 'producer' || t.me?.access === 'hod');

  return (
    <Modal open onClose={onClose} title={initial.replacesId ? 'Upload a new version' : 'Upload images'}>
      <Labeled label="Board">
        <select className={field} value={boardId} disabled={!!initial.replacesId} onChange={(e) => setBoardId(e.target.value)}>
          {t.boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Labeled>
      <Labeled label={needsTask ? 'Task (required)' : 'Task (optional)'}>
        <select className={field} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">{needsTask ? 'Choose one of your tasks' : 'No task'}</option>
          {taskOptions.map((x) => (
            <option key={x.id} value={x.id}>
              {x.code} {x.title}
            </option>
          ))}
        </select>
      </Labeled>
      <input ref={file} type="file" accept="image/*" multiple={!initial.replacesId} className="text-sm" />
      <div className="flex justify-end gap-2">
        <button className={btn} onClick={onClose}>
          Cancel
        </button>
        <button
          className={btnPrimary}
          disabled={busy || !boardId || (needsTask && !taskId)}
          onClick={async () => {
            const files = Array.from(file.current?.files ?? []);
            if (!files.length) return;
            setBusy(true);
            await t.uploadImages(files, boardId, taskId || null, initial.replacesId);
            setBusy(false);
            onClose();
          }}
        >
          {busy ? 'Uploading…' : 'Upload'}
        </button>
      </div>
    </Modal>
  );
}

function DecideDialog({ image, decision, onClose }: { image: BoardImage; decision: 'approved' | 'changes'; onClose: () => void }) {
  const t = useTracker();
  const [note, setNote] = useState('');
  const ask = decision === 'changes';
  const url = t.imageUrl(image.file_path);
  return (
    <Modal open onClose={onClose} title={ask ? 'Request changes' : 'Approve image'}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="max-w-full rounded-lg" />}
      <Labeled label={ask ? 'What needs to change' : 'Note (optional)'}>
        <textarea className={`${field} h-auto py-2`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Labeled>
      <div className="flex justify-end gap-2">
        <button className={btn} onClick={onClose}>
          Cancel
        </button>
        <button
          className={btnPrimary}
          disabled={ask && !note.trim()}
          onClick={async () => {
            await t.reviewImage(image.id, decision, note.trim());
            onClose();
          }}
        >
          {ask ? 'Send back' : 'Approve'}
        </button>
      </div>
    </Modal>
  );
}
