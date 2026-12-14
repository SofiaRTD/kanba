'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getSupabase } from '@/lib/supabase/client';
import type { Board, BoardImage, Person, Settings, Stage, StageKey, Task, TaskCost } from '@/lib/tracker/types';
import { STAGE_STYLE } from '@/lib/tracker/constants';
import { level as urgencyLevel, reasons as urgencyReasons, todayYmd, type Level, type Reason } from '@/lib/tracker/urgency';

type Me = Person;

interface TrackerState {
  me: Me | null;
  loading: boolean;
  settings: Settings | null;
  stages: Stage[];
  people: Person[];
  boards: Board[];
  tasks: Task[];
  costs: Map<string, TaskCost>;
  images: BoardImage[];
  today: string;
  byId: Map<string, Task>;
  personName: (id: string | null | undefined) => string;
  departments: string[];
  levelOf: (t: Task) => Level;
  reasonsOf: (t: Task) => Reason[];
  // permissions (the database enforces these too; here they only hide buttons)
  can: {
    manage: (t: Pick<Task, 'department'>) => boolean;
    touch: (t: Task) => boolean;
    create: boolean;
    approve: (b: Board | undefined) => boolean;
    upload: (t?: Task | null) => boolean;
    producer: boolean;
  };
  // actions
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  createTask: (stage: StageKey, title: string, extra?: Partial<Task>) => Promise<string | null>;
  deleteTask: (id: string) => Promise<void>;
  updateCost: (taskId: string, patch: Partial<TaskCost>) => Promise<void>;
  savePerson: (p: Partial<Person> & { id?: string }) => Promise<string | null>;
  deletePerson: (id: string) => Promise<void>;
  updateBoard: (id: string, patch: Partial<Board>) => Promise<void>;
  uploadImages: (files: File[], boardId: string, taskId: string | null, replacesId?: string | null) => Promise<void>;
  reviewImage: (imageId: string, decision: 'approved' | 'changes', note: string) => Promise<void>;
  setShootDay: (date: string, move: boolean) => Promise<void>;
  imageUrl: (path: string) => string | undefined;
  nextCode: (stage: StageKey) => string;
  signOut: () => Promise<void>;
}

const Ctx = createContext<TrackerState | null>(null);
export const useTracker = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTracker outside TrackerProvider');
  return v;
};

const errText = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : 'Please try again');

export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const supabase = getSupabase();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [costs, setCosts] = useState<Map<string, TaskCost>>(new Map());
  const [images, setImages] = useState<BoardImage[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [today, setToday] = useState(todayYmd());
  const syncTimer = useRef<ReturnType<typeof setTimeout>>();

  // ---------- load ----------
  const loadAll = useCallback(async () => {
    const [s, st, p, b, t, c, i] = await Promise.all([
      supabase.from('project_settings').select('*').maybeSingle(),
      supabase.from('stages').select('*').order('sort'),
      supabase.from('people').select('*').order('department').order('job_title'),
      supabase.from('boards').select('*').order('sort'),
      supabase.from('tasks').select('*'),
      supabase.from('task_costs').select('task_id,budget,actual'),
      supabase.from('board_images').select('*').order('created_at', { ascending: false }),
    ]);
    const firstError = [s, st, p, b, t, c, i].find((r) => r.error)?.error;
    if (firstError) toast.error('Could not load the tracker: ' + firstError.message);
    setSettings((s.data as Settings) ?? null);
    setStages((st.data as Stage[]) ?? []);
    setPeople((p.data as Person[]) ?? []);
    setBoards((b.data as Board[]) ?? []);
    setTasks((t.data as Task[]) ?? []);
    setCosts(new Map(((c.data as TaskCost[]) ?? []).map((x) => [x.task_id, x])));
    setImages((i.data as BoardImage[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    let alive = true;
    (async () => {
      // Make sure this login is linked to its row in People, then load.
      const { data } = await supabase.rpc('link_my_account');
      if (!alive) return;
      const person = data as Person | null;
      setMe(person && person.id ? person : null);
      if (person && person.id && person.active && person.access !== 'none') await loadAll();
      setLoading(false);
    })();
    const tick = setInterval(() => setToday(todayYmd()), 60_000);
    return () => {
      alive = false;
      clearInterval(tick);
    };
  }, [supabase, loadAll]);

  // ---------- live updates ----------
  useEffect(() => {
    if (!me?.active) return;
    type Row = { id: string };
    const merge =
      <T extends Row>(set: React.Dispatch<React.SetStateAction<T[]>>, key: 'id' = 'id') =>
      (payload: { eventType: string; new: T; old: Partial<T> }) => {
        set((list) => {
          if (payload.eventType === 'DELETE') return list.filter((x) => x[key] !== payload.old[key]);
          const idx = list.findIndex((x) => x[key] === payload.new[key]);
          if (idx === -1) return [...list, payload.new];
          const copy = list.slice();
          copy[idx] = payload.new;
          return copy;
        });
      };
    const ch = supabase
      .channel('tracker')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, merge<Task>(setTasks) as never)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'people' }, merge<Person>(setPeople) as never)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'boards' }, merge<Board>(setBoards) as never)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'board_images' }, merge<BoardImage>(setImages) as never)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_costs' }, ((payload: { eventType: string; new: TaskCost; old: Partial<TaskCost> }) => {
        setCosts((m) => {
          const copy = new Map(m);
          if (payload.eventType === 'DELETE') copy.delete(payload.old.task_id!);
          else copy.set(payload.new.task_id, payload.new);
          return copy;
        });
      }) as never)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_settings' }, ((payload: { new: Settings }) => setSettings(payload.new)) as never)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, me?.active]);

  // ---------- signed image links (private bucket) ----------
  useEffect(() => {
    const missing = images.map((i) => i.file_path).filter((p) => !urls[p]);
    if (!missing.length) return;
    supabase.storage
      .from('boards')
      .createSignedUrls(missing, 60 * 60 * 6)
      .then(({ data }: { data: { path: string | null; signedUrl: string }[] | null }) => {
        if (!data) return;
        setUrls((u) => {
          const copy = { ...u };
          for (const d of data) if (d.path && d.signedUrl) copy[d.path] = d.signedUrl;
          return copy;
        });
      });
  }, [images, urls, supabase]);

  // ---------- derived ----------
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const personName = useCallback(
    (id: string | null | undefined) => {
      if (!id) return '';
      const p = peopleById.get(id);
      return p ? p.name || p.job_title || 'Unnamed' : '';
    },
    [peopleById],
  );
  const departments = useMemo(
    () => Array.from(new Set(people.map((p) => p.department).filter(Boolean))).sort(),
    [people],
  );
  const pendingByTask = useMemo(() => {
    const s = new Set<string>();
    for (const i of images) if (i.status === 'submitted' && i.task_id) s.add(i.task_id);
    return s;
  }, [images]);
  const ctxFor = useCallback(
    (t: Task) => ({ today, byId, cost: costs.get(t.id), imagesPending: pendingByTask.has(t.id) }),
    [today, byId, costs, pendingByTask],
  );
  const levelOf = useCallback((t: Task) => urgencyLevel(t, ctxFor(t)), [ctxFor]);
  const reasonsOf = useCallback((t: Task) => urgencyReasons(t, ctxFor(t)), [ctxFor]);

  const can = useMemo(() => {
    const producer = me?.access === 'producer';
    const hod = me?.access === 'hod';
    const manage = (t: Pick<Task, 'department'>) => producer || (hod && t.department === me?.department);
    return {
      producer,
      create: producer || hod,
      manage,
      touch: (t: Task) => manage(t) || (!!me && (t.owner_id === me.id || t.contact_ids.includes(me.id))),
      approve: (b: Board | undefined) => !!b && b.needs_approval && (producer || (hod && b.approver_id === me?.id)),
      upload: (t?: Task | null) => producer || hod || (!!t && !!me && (t.owner_id === me.id || t.contact_ids.includes(me.id))),
    };
  }, [me]);

  // Ask the server to push changed deadlines to Google Calendar (no-op until it is set up).
  const queueCalendarSync = useCallback(() => {
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      fetch('/api/calendar/sync', { method: 'POST' }).catch(() => {});
    }, 4000);
  }, []);

  // ---------- actions ----------
  const nextCode = useCallback(
    (stage: StageKey) => {
      const prefix = STAGE_STYLE[stage].prefix;
      let max = 0;
      for (const t of tasks) if (t.code.startsWith(prefix + '-')) max = Math.max(max, parseInt(t.code.slice(3)) || 0);
      return `${prefix}-${String(max + 1).padStart(2, '0')}`;
    },
    [tasks],
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>) => {
      const before = byId.get(id);
      setTasks((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      const { error } = await supabase.from('tasks').update(patch).eq('id', id);
      if (error) {
        toast.error('Not saved: ' + error.message);
        if (before) setTasks((list) => list.map((t) => (t.id === id ? before : t)));
      } else queueCalendarSync();
    },
    [supabase, byId, queueCalendarSync],
  );

  const createTask = useCallback(
    async (stage: StageKey, title: string, extra: Partial<Task> = {}) => {
      if (!me) return null;
      const department = me.access === 'hod' ? me.department : extra.department ?? '';
      const row = {
        code: nextCode(stage),
        title: title || 'New task',
        stage,
        status: 'todo',
        priority: 'Normal',
        department,
        created_by: me.id,
        ...extra,
        ...(me.access === 'hod' ? { department: me.department } : {}),
      };
      const { data, error } = await supabase.from('tasks').insert(row).select().single();
      if (error) {
        toast.error('Could not add the task: ' + error.message);
        return null;
      }
      setTasks((list) => (list.some((t) => t.id === data.id) ? list : [...list, data as Task]));
      setCosts((m) => new Map(m).set(data.id, { task_id: data.id, budget: null, actual: null }));
      queueCalendarSync();
      return data.id as string;
    },
    [supabase, me, nextCode, queueCalendarSync],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const t = byId.get(id);
      if (!t) return;
      setTasks((list) => list.filter((x) => x.id !== id));
      const { error } = await supabase.from('tasks').delete().eq('id', id);
      if (error) {
        toast.error('Could not delete: ' + error.message);
        setTasks((list) => [...list, t]);
        return;
      }
      queueCalendarSync();
      toast(`Deleted ${t.code} ${t.title}`, {
        action: {
          label: 'Undo',
          onClick: async () => {
            const { created_at: _c, ...rest } = t;
            void _c;
            const { error: e2 } = await supabase.from('tasks').insert(rest);
            if (e2) toast.error('Could not restore: ' + e2.message);
            else setTasks((list) => [...list, t]);
          },
        },
      });
    },
    [supabase, byId, queueCalendarSync],
  );

  const updateCost = useCallback(
    async (taskId: string, patch: Partial<TaskCost>) => {
      setCosts((m) => new Map(m).set(taskId, { ...(m.get(taskId) ?? { task_id: taskId, budget: null, actual: null }), ...patch }));
      const { error } = await supabase.from('task_costs').upsert({ task_id: taskId, ...patch });
      if (error) toast.error('Cost not saved: ' + error.message);
    },
    [supabase],
  );

  const savePerson = useCallback(
    async (p: Partial<Person> & { id?: string }) => {
      const { id, ...rest } = p;
      const q = id ? supabase.from('people').update(rest).eq('id', id).select().single() : supabase.from('people').insert(rest).select().single();
      const { data, error } = await q;
      if (error) {
        toast.error('Not saved: ' + error.message);
        return null;
      }
      setPeople((list) => (list.some((x) => x.id === data.id) ? list.map((x) => (x.id === data.id ? (data as Person) : x)) : [...list, data as Person]));
      return data.id as string;
    },
    [supabase],
  );

  const deletePerson = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('people').delete().eq('id', id);
      if (error) toast.error('Could not remove: ' + error.message);
      else setPeople((list) => list.filter((x) => x.id !== id));
    },
    [supabase],
  );

  const updateBoard = useCallback(
    async (id: string, patch: Partial<Board>) => {
      setBoards((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
      const { error } = await supabase.from('boards').update(patch).eq('id', id);
      if (error) toast.error('Not saved: ' + error.message);
    },
    [supabase],
  );

  const uploadImages = useCallback(
    async (files: File[], boardId: string, taskId: string | null, replacesId: string | null = null) => {
      let n = 0;
      const id = toast.loading(`Uploading ${files.length} image${files.length > 1 ? 's' : ''}…`);
      for (const f of files) {
        n++;
        const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `${boardId}/${crypto.randomUUID()}.${ext}`;
        const up = await supabase.storage.from('boards').upload(path, f, { contentType: f.type || undefined });
        if (up.error) {
          toast.error(`Upload ${n} failed: ${up.error.message}`, { id });
          return;
        }
        const { data, error } = await supabase
          .from('board_images')
          .insert({ board_id: boardId, task_id: taskId, file_path: path, caption: f.name.replace(/\.[^.]+$/, ''), replaces_id: replacesId })
          .select()
          .single();
        if (error) {
          await supabase.storage.from('boards').remove([path]);
          toast.error('Upload not saved: ' + errText(error), { id });
          return;
        }
        setImages((list) => (list.some((x) => x.id === data.id) ? list : [data as BoardImage, ...list]));
      }
      toast.success(`Uploaded ${files.length} image${files.length > 1 ? 's' : ''}`, { id });
    },
    [supabase],
  );

  const reviewImage = useCallback(
    async (imageId: string, decision: 'approved' | 'changes', note: string) => {
      const { data, error } = await supabase.rpc('review_image', { p_image_id: imageId, p_decision: decision, p_note: note });
      if (error) {
        toast.error(error.message);
        return;
      }
      setImages((list) => list.map((x) => (x.id === imageId ? (data as BoardImage) : x)));
      queueCalendarSync();
    },
    [supabase, queueCalendarSync],
  );

  const setShootDay = useCallback(
    async (date: string, move: boolean) => {
      const { data, error } = await supabase.rpc('set_shoot_day1', { p_date: date, p_move_deadlines: move });
      if (error) {
        toast.error(error.message);
        return;
      }
      await loadAll();
      queueCalendarSync();
      toast.success(move ? `Shoot Day 1 moved and ${data} open deadlines shifted` : 'Shoot Day 1 updated');
    },
    [supabase, loadAll, queueCalendarSync],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    window.location.href = '/login';
  }, [supabase]);

  const value: TrackerState = {
    me,
    loading,
    settings,
    stages,
    people,
    boards,
    tasks,
    costs,
    images,
    today,
    byId,
    personName,
    departments,
    levelOf,
    reasonsOf,
    can,
    updateTask,
    createTask,
    deleteTask,
    updateCost,
    savePerson,
    deletePerson,
    updateBoard,
    uploadImages,
    reviewImage,
    setShootDay,
    imageUrl: (p) => urls[p],
    nextCode,
    signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
