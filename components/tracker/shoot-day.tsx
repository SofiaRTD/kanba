'use client';
import { useState } from 'react';
import { useTracker } from './tracker-provider';
import { Modal, btn, btnPrimary } from './ui';
import { fmtDate, parseYmd } from '@/lib/tracker/format';

/** Shoot Day 1. Moving it can shift every open deadline by the same number of days. */
export function ShootDayControl() {
  const t = useTracker();
  const current = t.settings?.shoot_day1 ?? '';
  const [pending, setPending] = useState<string | null>(null);
  const days = pending && current ? Math.round((parseYmd(pending).getTime() - parseYmd(current).getTime()) / 864e5) : 0;

  return (
    <label className="flex items-center gap-2">
      Shoot Day 1
      <input
        type="date"
        value={current}
        disabled={!t.can.producer}
        onChange={(e) => {
          const v = e.target.value;
          if (!v || v === current) return;
          if (!current) t.setShootDay(v, false);
          else setPending(v);
        }}
        className="h-10 rounded-lg border border-white/40 bg-transparent px-2 text-[#f4f7f9] [color-scheme:dark] disabled:opacity-80"
      />
      <Modal open={!!pending} onClose={() => setPending(null)} title={`Move every deadline ${Math.abs(days)} days ${days > 0 ? 'later' : 'earlier'}?`}>
        <p className="text-sm">
          Shoot Day 1 moves from {fmtDate(current)} to {fmtDate(pending)}. Deadlines of finished tasks stay as they are.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={btn} onClick={() => setPending(null)}>
            Cancel
          </button>
          <button className={btn} onClick={() => { t.setShootDay(pending!, false); setPending(null); }}>
            Only change the date
          </button>
          <button className={btnPrimary} onClick={() => { t.setShootDay(pending!, true); setPending(null); }}>
            Move deadlines
          </button>
        </div>
      </Modal>
    </label>
  );
}
