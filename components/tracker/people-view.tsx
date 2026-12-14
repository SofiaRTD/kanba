'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { useTracker } from './tracker-provider';
import { ACCESS_LABEL } from '@/lib/tracker/constants';
import { Labeled, Modal, btn, btnPrimary, field } from './ui';
import type { Access, Person } from '@/lib/tracker/types';

const blank: Partial<Person> = { name: '', job_title: '', department: '', phone: '', email: '', access: 'none', active: true };

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong');
  return json;
}

export function PeopleView() {
  const t = useTracker();
  const [edit, setEdit] = useState<Partial<Person> | null>(null);
  const list = t.people
    .slice()
    .sort((a, b) => a.department.localeCompare(b.department) || (a.name || a.job_title).localeCompare(b.name || b.job_title));

  const signInState = (p: Person) =>
    p.access === 'none' ? 'Contact only' : !p.active ? 'Inactive' : p.auth_user_id ? 'Can sign in' : p.invited_at ? 'Invited' : 'Not invited yet';

  return (
    <div className="py-4">
      <div className="flex flex-wrap items-center gap-2 pb-4">
        {t.can.producer && (
          <button className={btnPrimary} onClick={() => setEdit({ ...blank })}>
            Add person
          </button>
        )}
        <span className="text-[13px] text-muted-foreground">
          Add each crew member once, then pick them as the person in charge or a contact on any task.
          {t.can.producer && ' Give them a sign-in role and press Invite to email them a login link.'}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="hidden sm:table-header-group">
            <tr className="text-left text-xs text-muted-foreground">
              {['Name', 'Role', 'Department', 'Phone', 'Email', 'Access', 'Open tasks'].map((h) => (
                <th key={h} className="border-b p-2.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr
                key={p.id}
                className={`grid border-b py-2 sm:table-row sm:py-0 ${t.can.producer ? 'cursor-pointer hover:bg-muted/50' : ''} ${!p.active ? 'opacity-60' : ''}`}
                onClick={() => t.can.producer && setEdit(p)}
              >
                <Td l="Name">
                  <b>{p.name || 'Name to add'}</b>
                </Td>
                <Td l="Role">{p.job_title}</Td>
                <Td l="Department">{p.department}</Td>
                <Td l="Phone">{p.phone && <a href={`tel:${p.phone}`} onClick={(e) => e.stopPropagation()}>{p.phone}</a>}</Td>
                <Td l="Email">{p.email && <a href={`mailto:${p.email}`} onClick={(e) => e.stopPropagation()}>{p.email}</a>}</Td>
                <Td l="Access">
                  {ACCESS_LABEL[p.access].replace(' (no sign-in)', '')}
                  <span className="block text-xs text-muted-foreground">{signInState(p)}</span>
                </Td>
                <Td l="Open tasks">{t.tasks.filter((x) => x.status !== 'done' && x.owner_id === p.id).length}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <PersonDialog person={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Td({ l, children }: { l: string; children: React.ReactNode }) {
  return (
    <td className="flex gap-2 px-0 py-0.5 sm:table-cell sm:border-b-0 sm:p-2.5">
      <span className="w-28 shrink-0 text-muted-foreground sm:hidden">{l}</span>
      <span>{children}</span>
    </td>
  );
}

function PersonDialog({ person, onClose }: { person: Partial<Person>; onClose: () => void }) {
  const t = useTracker();
  const [p, setP] = useState<Partial<Person>>(person);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Person) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setP((x) => ({ ...x, [k]: e.target.value }));
  const isNew = !person.id;

  const save = async () => {
    setBusy(true);
    const { id, name, job_title, department, phone, email, access } = p;
    const savedId = await t.savePerson({ id, name, job_title, department, phone, email: (email || '').trim().toLowerCase(), access });
    setBusy(false);
    return savedId;
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'Add person' : 'Edit person'}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labeled label="Name">
          <input className={field} value={p.name ?? ''} onChange={set('name')} />
        </Labeled>
        <Labeled label="Role on the film">
          <input className={field} value={p.job_title ?? ''} onChange={set('job_title')} />
        </Labeled>
        <Labeled label="Department">
          <input className={field} list="departments" value={p.department ?? ''} onChange={set('department')} />
          <datalist id="departments">
            {t.departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </Labeled>
        <Labeled label="Phone">
          <input className={field} type="tel" value={p.phone ?? ''} onChange={set('phone')} />
        </Labeled>
        <Labeled label="Email" className="sm:col-span-2">
          <input className={field} type="email" value={p.email ?? ''} onChange={set('email')} />
        </Labeled>
        <Labeled label="Sign-in access" className="sm:col-span-2">
          <select className={field} value={p.access} onChange={set('access')}>
            {(Object.keys(ACCESS_LABEL) as Access[]).map((a) => (
              <option key={a} value={a}>
                {ACCESS_LABEL[a]}
              </option>
            ))}
          </select>
        </Labeled>
      </div>
      <p className="text-xs text-muted-foreground">
        Producer: sees and changes everything, including all budgets. Head of Department: manages their department&apos;s tasks and approves the
        image boards they are named on. Crew: updates status, notes, actual cost and images on their own tasks.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {!isNew && (
          <>
            <button
              className={btn}
              disabled={busy}
              onClick={async () => {
                if (!confirmText(`Remove ${p.name || p.job_title} from the tracker? Their tasks stay, with nobody in charge.`)) return;
                await t.deletePerson(p.id!);
                onClose();
              }}
            >
              Remove
            </button>
            {p.access !== 'none' && (
              <button
                className={btn}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await post('/api/people/access', { personId: p.id, active: !p.active });
                    setP((x) => ({ ...x, active: !x.active }));
                    toast.success(p.active ? 'Access switched off' : 'Access switched back on');
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                  setBusy(false);
                }}
              >
                {p.active ? 'Set inactive' : 'Set active'}
              </button>
            )}
          </>
        )}
        <button className={btn} onClick={onClose}>
          Cancel
        </button>
        {p.access !== 'none' && p.active !== false && (
          <button
            className={btn}
            disabled={busy || !p.email}
            onClick={async () => {
              const id = await save();
              if (!id) return;
              setBusy(true);
              try {
                await post('/api/people/invite', { personId: id });
                toast.success(`Login link sent to ${p.email}`);
                onClose();
              } catch (e) {
                toast.error((e as Error).message);
              }
              setBusy(false);
            }}
          >
            Save and invite
          </button>
        )}
        <button
          className={btnPrimary}
          disabled={busy}
          onClick={async () => {
            if (await save()) onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}

// Native confirm keeps this simple; only Producers see the Remove button.
function confirmText(msg: string) {
  return typeof window !== 'undefined' ? window.confirm(msg) : false;
}
