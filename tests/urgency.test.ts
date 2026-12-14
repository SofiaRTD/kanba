import { test } from 'node:test';
import assert from 'node:assert/strict';
import { level, reasons, addDays, type UrgencyTask } from '../lib/tracker/urgency.ts';

const today = '2027-01-10';
const t = (o: Partial<UrgencyTask>): UrgencyTask => ({ id: 'x', status: 'todo', priority: 'Normal', due_date: null, waits_on: [], ...o });
const ctx = (tasks: UrgencyTask[] = [], extra = {}) => ({ today, byId: new Map(tasks.map((x) => [x.id, x])), ...extra });

test('green when nothing is flagged', () => {
  assert.equal(level(t({ due_date: '2027-02-01' }), ctx()), 'green');
});
test('done is never coloured', () => {
  assert.equal(level(t({ status: 'done', due_date: '2026-01-01', priority: 'Urgent' }), ctx()), 'done');
});
test('red: late, blocked or urgent', () => {
  assert.equal(level(t({ due_date: '2027-01-09' }), ctx()), 'red');
  assert.equal(level(t({ status: 'blocked' }), ctx()), 'red');
  assert.equal(level(t({ priority: 'Urgent' }), ctx()), 'red');
});
test('yellow: due within 7 days, high priority, over budget, awaiting approval', () => {
  assert.equal(level(t({ due_date: '2027-01-17' }), ctx()), 'yellow');
  assert.equal(level(t({ due_date: '2027-01-18' }), ctx()), 'green');
  assert.equal(level(t({ priority: 'High' }), ctx()), 'yellow');
  assert.equal(level(t({}), ctx([], { cost: { budget: 100, actual: 150 } })), 'yellow');
  assert.equal(level(t({}), ctx([], { imagesPending: true })), 'yellow');
});
test('yellow: waits on a late task (at risk), not red', () => {
  const late = t({ id: 'a', due_date: '2027-01-01' });
  const r = reasons(t({ id: 'b', waits_on: ['a'] }), ctx([late]));
  assert.deepEqual(r.map((x) => x.label), ['At risk']);
});
test('late task is not also "due this week"', () => {
  assert.deepEqual(reasons(t({ due_date: '2027-01-05' }), ctx()).map((x) => x.label), ['Late']);
});
test('addDays crosses months', () => {
  assert.equal(addDays('2027-01-28', 7), '2027-02-04');
});
