import { expect, test } from 'vitest';
import { dayInIndia, decide, validDate, options } from '../lib/policy';
import { matches } from '../lib/engine';
import type { Operation } from '../lib/db';
import type { Shipment } from '../lib/tms';

const friday = new Date('2026-12-25T08:00:00Z');
const choice = { date: '2026-12-26', slot: 'evening' } as const;
test('IST midnight changes the day at 18:30 UTC', () => {
  expect(dayInIndia(0, new Date('2026-12-31T18:29:59.999Z'))).toBe('2026-12-31');
  expect(dayInIndia(0, new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01');
});
test('today through +3 inclusive except Sunday, even when today is Sunday', () => {
  expect(options(friday)).toEqual(['2026-12-25', '2026-12-26', '2026-12-28']);
  expect(validDate('2026-12-29', friday)).toBe(false);
  expect(validDate('2026-12-24', friday)).toBe(false);
  expect(options(new Date('2026-12-27T00:00Z'))).toEqual([
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
  ]);
  expect(decide('parso shaam', undefined, friday).kind).toBe('ask');
});
test('haan in a slot request is a proposal, even with an older selection', () => {
  expect(
    decide('Haan, kal shaam aa jaana', { date: '2026-12-25', slot: 'morning' }, friday),
  ).toMatchObject({ kind: 'propose', choice });
});
test('only a separate confirmation for a current proposal can commit', () => {
  for (const msg of ['haan', 'Haan, confirm kar do', 'Haan sahi hai', 'confirm']) {
    expect(decide(msg, undefined, friday).kind).toBe('ask');
    expect(decide(msg, choice, friday).kind).toBe('confirm');
  }
  for (const msg of [
    'maybe',
    'haan?',
    'ji',
    'not confirmed',
    'haan nahi',
    'nahi',
    'STOP',
    'discount de do',
    'kal subah ya shaam',
  ]) {
    expect(decide(msg, choice, friday).kind).not.toBe('confirm');
  }
  expect(decide('haan', choice, new Date('2026-12-28T00:00Z')).kind).toBe('ask');
});
test('ambiguous dates and out-of-window dates never create proposals', () => {
  for (const msg of [
    'kal ya parso subah',
    '2026-12-29 morning',
    '2026-12-27 shaam',
    'subah',
    'kal',
  ]) {
    expect(decide(msg, undefined, friday).kind).toBe('ask');
  }
});
const op: Operation = {
  key: 'stable',
  started: 'now',
  state: 'pending',
  receipt: 'missing',
  before: ['old/DELIVERY_FAILED'],
  payload: { ...choice, note: 'test-ref' },
};
const event = { at: 'new', event: 'REATTEMPT_SCHEDULED', detail: '2026-12-26 evening: test-ref' };
const shipment: Shipment = {
  awb: 'synthetic',
  status: 'REATTEMPT_SCHEDULED',
  opted_out: false,
  next_attempt: choice,
  timeline: [{ at: 'old', event: 'DELIVERY_FAILED', detail: '' }, event],
};
test('only a matching new timeline entry and exact next attempt verify a write', () => {
  expect(matches(shipment, op)).toBe(true);
  expect(matches({ ...shipment, next_attempt: null }, op)).toBe(false);
  expect(matches({ ...shipment, next_attempt: { ...choice, slot: 'morning' } }, op)).toBe(false);
  expect(matches({ ...shipment, timeline: [{ ...event, detail: 'another operation' }] }, op)).toBe(
    false,
  );
  expect(matches({ ...shipment, timeline: [event, event] }, op)).toBe(false);
  expect(
    matches(shipment, { ...op, before: ['old/DELIVERY_FAILED', 'new/REATTEMPT_SCHEDULED'] }),
  ).toBe(false);
});
