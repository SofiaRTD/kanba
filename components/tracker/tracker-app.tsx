'use client';

import { useEffect, useMemo, useState } from 'react';
import { LogOut } from 'lucide-react';
import { TrackerProvider, useTracker } from './tracker-provider';
import { ListView } from './list-view';
import { BoardView } from './board-view';
import { CalendarView } from './calendar-view';
import { ApprovalsView } from './approvals-view';
import { PeopleView } from './people-view';
import { TaskDrawer } from './task-drawer';
import { ShootDayControl } from './shoot-day';
import { TelegramButton } from './telegram-button';
import { URGENCY } from '@/lib/tracker/urgency';
import { STAGE_ORDER, STAGE_STYLE, ACCESS_LABEL } from '@/lib/tracker/constants';
import { fmtMoney } from '@/lib/tracker/format';
import { field } from './ui';
import type { Task } from '@/lib/tracker/types';

const VIEWS = [
  { key: 'list', label: 'List' },
  { key: 'board', label: 'Board' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'approvals', label: 'Image approvals' },
  { key: 'people', label: 'People' },
] as const;
type ViewKey = (typeof VIEWS)[number]['key'];

export function TrackerApp() {
  return (
    <TrackerProvider>
      <Shell />
    </TrackerProvider>
  );
}

function Shell() {
  const t = useTracker();
  const [view, setView] = useState<ViewKey>('list');
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [owner, setOwner] = useState('');
  const [flagged, setFlagged] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [mine, setMine] = useState(false);

  useEffect(() => {
    const route = () => {
      const h = window.location.hash.slice(1);
      setView((VIEWS.find((v) => v.key === h)?.key ?? 'list') as ViewKey);
    };
    route();
    // Links from Google Calendar and Telegram open a task directly: /?task=<id>
    const task = new URLSearchParams(window.location.search).get('task');
    if (task) {
      setOpen(task);
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return t.tasks.filter(
      (x: Task) =>
        (!stage || x.stage === stage) &&
        (!owner || x.owner_id === owner || x.contact_ids.includes(owner)) &&
        (!mine || (t.me && (x.owner_id === t.me.id || x.contact_ids.includes(t.me.id)))) &&
        (!flagged || ['red', 'yellow'].includes(t.levelOf(x))) &&
        (!hideDone || x.status !== 'done') &&
        (!qq ||
          [x.title, x.code, x.category, x.notes, x.deliverable, x.department, t.personName(x.owner_id)]
            .join(' ')
            .toLowerCase()
            .includes(qq)),
    );
  }, [t, q, stage, owner, mine, flagged, hideDone]);

  if (t.loading) return <Centered>Loading the tracker…</Centered>;
  if (!t.me || !t.me.active || t.me.access === 'none')
    return (
      <Centered>
        <h1 className="mb-2 text-2xl font-bold">Your access isn’t active</h1>
        <p className="mb-6 text-muted-foreground">
          This sign-in isn’t linked to an active crew member. Ask a Producer to invite you, or to switch your access back on.
        </p>
        <button className="rounded-lg border px-4 py-2" onClick={t.signOut}>
          Sign out
        </button>
      </Centered>
    );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header view={view} />
      <main className="mx-auto max-w-[1240px] px-4 pb-24 sm:px-5">
        {['list', 'board', 'calendar'].includes(view) && (
          <div className="flex flex-wrap items-center gap-2 py-4">
            <input
              type="search"
              className={`${field} min-w-[200px] flex-1`}
              placeholder="Search tasks, categories, people"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select className={field} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage">
              <option value="">All stages</option>
              {STAGE_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STAGE_STYLE[s].label}
                </option>
              ))}
            </select>
            <select className={field} value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Person">
              <option value="">Anyone</option>
              {t.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || p.job_title}
                </option>
              ))}
            </select>
            <Check label="My tasks" checked={mine} onChange={setMine} />
            <Check label="Needs attention" checked={flagged} onChange={setFlagged} />
            <Check label="Hide done" checked={hideDone} onChange={setHideDone} />
            {t.can.create && (
              <button
                className="h-10 rounded-lg bg-[#1e2a33] px-4 text-sm font-semibold text-white"
                onClick={async () => {
                  const id = await t.createTask((stage as Task['stage']) || 'pre', 'New task');
                  if (id) setOpen(id);
                }}
              >
                New task
              </button>
            )}
          </div>
        )}
        {view === 'list' && <ListView tasks={filtered} onOpen={setOpen} stageFilter={stage} />}
        {view === 'board' && <BoardView tasks={filtered} onOpen={setOpen} />}
        {view === 'calendar' && <CalendarView tasks={filtered} onOpen={setOpen} />}
        {view === 'approvals' && <ApprovalsView onOpen={setOpen} />}
        {view === 'people' && <PeopleView />}
      </main>
      <TaskDrawer id={open} onClose={() => setOpen(null)} onOpen={setOpen} />
    </div>
  );
}

function Header({ view }: { view: ViewKey }) {
  const t = useTracker();
  const open = t.tasks.filter((x) => x.status !== 'done');
  const red = open.filter((x) => t.levelOf(x) === 'red').length;
  const yellow = open.filter((x) => t.levelOf(x) === 'yellow').length;
  const green = open.filter((x) => t.levelOf(x) === 'green').length;
  const waiting = t.images.filter((i) => i.status === 'submitted').length;
  let budget = 0;
  let spent = 0;
  t.costs.forEach((c) => {
    budget += Number(c.budget) || 0;
    spent += Number(c.actual) || 0;
  });
  const current = STAGE_ORDER.find((s) => t.tasks.some((x) => x.stage === s && x.status !== 'done'));
  const showMoney = t.me?.access !== 'crew';

  const statCount = showMoney ? 7 : 6;
  const stat = (n: React.ReactNode, label: string, color?: string, last = false) => (
    <div className={`bg-[#1e2a33] px-3.5 py-2.5 ${last && statCount % 2 ? 'col-span-2 sm:col-span-1' : ''}`}>
      <b className="block text-[20px] font-bold leading-tight sm:text-[26px]" style={color ? { color } : undefined}>
        {n}
      </b>
      <span className="text-[13px] opacity-85">{label}</span>
    </div>
  );

  return (
    <header className="bg-[#1e2a33] text-[#f4f7f9]">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-4 pt-6">
          <div>
            <h1 className="text-[clamp(26px,4.5vw,42px)] font-black leading-tight">{t.settings?.title || 'Production tracker'}</h1>
            <p className="mt-1 opacity-85">Every task, owner, deadline and approval</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <ShootDayControl />
            <span className="opacity-80">
              {t.me?.name || t.me?.email} · {t.me ? ACCESS_LABEL[t.me.access] : ''}
            </span>
            <TelegramButton />
            <button onClick={t.signOut} className="flex items-center gap-1 rounded-lg border border-white/30 px-3 py-2" aria-label="Sign out">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-px sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))] overflow-hidden rounded-[10px] bg-white/20">
          {stat(open.length, `open of ${t.tasks.length} tasks`)}
          {stat(green, 'on track', '#6ee7a0')}
          {stat(yellow, 'need attention soon', yellow ? '#f5c542' : undefined)}
          {stat(red, 'urgent', red ? '#ff8a80' : undefined)}
          {stat(waiting, 'images awaiting approval', waiting ? '#f5c542' : undefined)}
          {showMoney &&
            stat(
              fmtMoney(spent) || '0',
              `spent of ${fmtMoney(budget) || 0} ${t.can.producer ? 'budget' : 'dept budget'}`,
              budget && spent > budget ? '#f5c542' : undefined,
            )}
          {stat(current ? STAGE_STYLE[current].label : 'Wrapped', 'current stage', undefined, true)}
        </div>
        <nav className="flex gap-1 overflow-x-auto">
          {VIEWS.map((v) => (
            <a
              key={v.key}
              href={`#${v.key}`}
              className={`whitespace-nowrap rounded-t-[10px] px-4 py-3 font-semibold ${
                view === v.key ? 'bg-background text-foreground' : 'text-[#f4f7f9] opacity-80'
              }`}
            >
              {v.label}
            </a>
          ))}
        </nav>
      </div>
      <span className="sr-only">Urgency colours: {URGENCY.green.label}, {URGENCY.yellow.label}, {URGENCY.red.label}</span>
    </header>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-1.5 whitespace-nowrap text-sm">
      <input type="checkbox" className="h-5 w-5" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">{children}</div>;
}
