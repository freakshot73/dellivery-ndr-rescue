import type { InboxRow } from './inbox';
import { reasons } from './dialogue';

export const groups = {
  verify: 'Check TMS',
  desk: 'Desk attention',
  waiting: 'Waiting',
  unopened: 'Unopened',
};
export type Group = keyof typeof groups;
export function priority(row: InboxRow, now: number) {
  const { workflow: w } = row;
  if (
    ['closed', 'stopped', 'verified'].includes(w) ||
    row.resolved_at ||
    row.write_state === 'verified'
  )
    return;
  const item = (rank: number, group: Group, why: string, next: string, at?: string | null) => ({
    rank,
    group,
    why,
    next,
    since: Date.parse(at || row.attempted_at),
  });
  if (row.write_state === 'pending' || w === 'pending')
    return item(
      0,
      'verify',
      'Unverified TMS write',
      'Compare the timeline with the saved request. Do not resend.',
      row.write_at,
    );
  if (w === 'owned') {
    if (!(Date.parse(row.lease || '') > now))
      return item(
        1,
        'desk',
        'Operator lease expired',
        'Claim the chat and review the last message.',
        row.lease,
      );
    if (row.last_actor === 'customer')
      return item(
        2,
        'desk',
        'Customer awaiting operator',
        'Current owner should review and reply.',
        row.last_at,
      );
    return;
  }
  if (w === 'handoff')
    return item(
      2,
      'desk',
      'Handoff requested',
      'Take over and check the conversation.',
      row.handoff,
    );
  if (!reasons.includes(row.reason)) return;
  if (w === 'new' && row.present && Date.parse(row.attempted_at) <= now)
    return item(6, 'unopened', 'No chat yet', 'Check eligibility before opening.');
  if (w !== 'chat') return;
  if (row.last_actor === 'customer')
    return item(
      2,
      'desk',
      'Customer awaiting reply',
      'Review the unanswered message.',
      row.last_at,
    );
  const at = row.last_at || row.opened_at;
  if (!at || now - Date.parse(at) < 30 * 60000) return;
  if (row.confirmation)
    return item(
      3,
      'waiting',
      'Confirmation outstanding · 30 min+',
      'Check the proposal. Only the customer can confirm.',
      at,
    );
  if (row.answered) return;
  return row.reminded
    ? item(
        4,
        'waiting',
        'No reply after reminder · 30 min+',
        'Check desk handoff. Do not remind again.',
        at,
      )
    : item(
        5,
        'waiting',
        'Reminder due · 30 min+',
        'Check the reminder worker before intervening.',
        at,
      );
}
export function ranked(rows: InboxRow[], now: number) {
  return rows
    .flatMap((row) => {
      const p = priority(row, now);
      return p ? [{ row, ...p }] : [];
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.since - b.since ||
        (a.row.ndr_id < b.row.ndr_id ? -1 : a.row.ndr_id > b.row.ndr_id ? 1 : 0),
    );
}
