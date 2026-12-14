import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teamDigest, personalReminder, type DigestInput, type DigestTask } from '../lib/telegram/digest.ts';

const base = (tasks: DigestTask[], extra: Partial<DigestInput> = {}): DigestInput => ({
  today: '2027-01-10',
  since: '2027-01-09T01:00:00Z',
  tasks,
  images: [],
  boards: [{ id: 'b1', name: 'Locations', approver_id: 'dir' }],
  people: [
    { id: 'p1', name: 'Ana Cruz', job_title: 'Location manager', access: 'crew' },
    { id: 'dir', name: 'Dee', job_title: 'Director', access: 'hod' },
  ],
  siteUrl: 'https://example.test',
  ...extra,
});
const task = (o: Partial<DigestTask>): DigestTask => ({
  id: 't', code: 'PP-01', title: 'Task', status: 'todo', priority: 'Normal', due_date: '2027-02-01', waits_on: [],
  owner_id: 'p1', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
});

test('nothing to report means no message', () => {
  assert.equal(teamDigest(base([task({})])), null);
  assert.equal(personalReminder(base([task({})]), base([]).people[0]), null);
});
test('late task shows as urgent with days late', () => {
  const m = teamDigest(base([task({ due_date: '2027-01-07' })]))!;
  assert.match(m, /Urgent \(1\)/);
  assert.match(m, /late 3d/);
});
test('due tomorrow is a reminder for the owner only', () => {
  const input = base([task({ due_date: '2027-01-11' })]);
  assert.match(personalReminder(input, input.people[0])!, /due tomorrow/);
  assert.equal(personalReminder(input, input.people[1]), null);
});
test('approver is reminded about waiting images', () => {
  const input = base([], { images: [{ id: 'i', board_id: 'b1', status: 'submitted', created_at: '2026-12-01T00:00:00Z', decided_at: null }] });
  assert.match(personalReminder(input, input.people[1])!, /Locations: 1 image/);
  assert.match(teamDigest(input)!, /approver Dee/);
});
test('finished yesterday is reported, and titles are escaped', () => {
  const m = teamDigest(base([task({ status: 'done', title: 'A <b> & c', updated_at: '2027-01-09T12:00:00Z' })]))!;
  assert.match(m, /Finished since yesterday/);
  assert.match(m, /A &lt;b&gt; &amp; c/);
});
