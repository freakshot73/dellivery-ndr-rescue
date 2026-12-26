import { expect, test } from 'vitest';
import { ranked, priority } from '../lib/priority';
import type { InboxRow } from '../lib/inbox';
const at = '2026-12-21T00:00:00Z',
  now = Date.parse(at) + 1800000;
const base: InboxRow = {
  awb: 'test',
  ndr_id: 'x',
  workflow: 'chat',
  chat_id: 'demo',
  opened_at: at,
  resolved_at: null,
  outcome: null,
  attempted_at: at,
  reason: 'CUSTOMER_NOT_REACHABLE',
};
test('pending wins over ownership, ties use time then event ID', () => {
  const rows: InboxRow[] = [
    { ...base, workflow: 'handoff' },
    ...['b', 'a', 'c'].map((id) => ({
      ...base,
      ndr_id: id,
      workflow: 'owned' as const,
      write_state: 'pending' as const,
      write_at: id === 'c' ? '2026-12-20T12:00Z' : at,
    })),
  ];
  for (const a of [rows, rows.slice().reverse()])
    expect(ranked(a, now).map((p) => p.row.ndr_id)).toEqual(['c', 'a', 'b', 'x']);
});
test('review thresholds and operator leases', () => {
  expect(priority(base, now - 1)).toBeUndefined();
  expect(priority(base, now)?.why).toMatch(/Reminder due/);
  expect(priority({ ...base, reminded: true }, now)?.why).toMatch(/after reminder/);
  expect(priority({ ...base, confirmation: true, answered: true }, now)?.why).toMatch(
    /Confirmation/,
  );
  expect(priority({ ...base, answered: true }, now)).toBeUndefined();
  const active = { ...base, workflow: 'owned' as const, lease: new Date(now + 1).toISOString() };
  expect(priority(active, now)).toBeUndefined();
  expect(priority(active, now + 1)?.why).toMatch(/expired/);
  expect(priority({ ...active, last_actor: 'customer' }, now)?.group).toBe('desk');
});
test('no actionable events or synthetic success for stopped, closed, verified or unsupported cases', () => {
  const rows: InboxRow[] = [
    { ...base, workflow: 'stopped', write_state: 'pending' },
    { ...base, workflow: 'closed' },
    { ...base, workflow: 'verified' },
    { ...base, workflow: 'owned', resolved_at: at },
    { ...base, reason: 'OTHER' },
    { ...base, workflow: 'new', present: false },
  ];
  expect(ranked(rows, now)).toEqual([]);
  expect(priority({ ...base, workflow: 'new', present: true }, now)?.group).toBe('unopened');
});
