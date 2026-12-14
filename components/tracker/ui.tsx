'use client';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

/** Shared input/select style. 16px text on phones stops iOS zooming in. */
export const field =
  'h-10 rounded-lg border border-input bg-background px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60';
export const btn = 'inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-input bg-background px-3 text-sm font-medium hover:bg-muted disabled:opacity-50';
export const btnPrimary = 'inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-[#1e2a33] px-4 text-sm font-semibold text-white hover:bg-[#2a3a46] disabled:opacity-50';

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-[560px] overflow-y-auto">
        <DialogTitle className="text-xl font-bold">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function Labeled({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`grid min-w-0 gap-1 text-[13px] font-medium text-muted-foreground [&>input]:w-full [&>select]:w-full [&>select]:min-w-0 ${className}`}>
      {label}
      {children}
    </label>
  );
}
