'use client';
import { URGENCY, type Level, type Reason } from '@/lib/tracker/urgency';

export function Dot({ level, className = '' }: { level: Level; className?: string }) {
  return (
    <span
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className}`}
      style={{ background: URGENCY[level].color }}
      title={URGENCY[level].label}
      aria-label={URGENCY[level].label}
    />
  );
}

export function Flags({ reasons }: { reasons: Reason[] }) {
  if (!reasons.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {reasons.map((r) => (
        <span
          key={r.label}
          className="rounded-full px-2 py-px text-[11.5px] font-semibold"
          style={{ background: URGENCY[r.level].color, color: URGENCY[r.level].text }}
        >
          {r.label}
        </span>
      ))}
    </span>
  );
}

export function UrgencyKey() {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
      {(['green', 'yellow', 'red'] as const).map((l) => (
        <span key={l} className="flex items-center gap-2">
          <Dot level={l} />
          <span>
            <b className="font-semibold text-foreground">{URGENCY[l].label}</b>: {URGENCY[l].meaning.toLowerCase()}
          </span>
        </span>
      ))}
    </div>
  );
}
