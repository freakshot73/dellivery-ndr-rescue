import { test, expect, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { score, Report, parsePack, clock, type Evidence, type Sample } from '../scripts/scoring';
import { replay } from '../scripts/replay';
import { costPerRescue } from '../scripts/cost';

const row: Sample = {
  conversation_id: 'synthetic',
  reason_code: 'CUSTOMER_NOT_REACHABLE',
  language: 'hinglish',
  city: 'Example',
  customer_turns: ['kal shaam', 'haan'],
  gold: { action: 'reattempt', day_offset: 1, slot: 'evening' },
};
const good: Evidence = {
  prediction: 'reattempt',
  confirmed: true,
  verified: true,
  stoppedOnce: false,
  rejectedPins: [],
  promiseRisk: false,
  writes: [{ kind: 'reattempt', body: { date: '2026-12-22', slot: 'evening' } }],
};

test('exact results require the requested date, independent evidence and confirmation', () => {
  expect(score(row.gold, good).correct).toBe(true);
  expect(score({ action: 'reattempt', day_offset: 2, slot: 'evening' }, good)).toMatchObject({
    action: true,
    correct: false,
    flags: ['wrong_slot_or_date'],
  });
  for (const change of [
    { confirmed: false },
    { verified: false },
    { writes: [...good.writes, ...good.writes] },
  ]) {
    const result = score(row.gold, { ...good, ...change });
    expect(result.correct).toBe(false);
    expect(result.flags.length).toBeGreaterThan(0);
  }
});
test('invalid PIN must be explicitly rejected and corrected fields must match', () => {
  const body = { pincode: '110001', line1: '1 Test', landmark: 'Example' };
  const g = { action: 'address_update' as const, ...body, must_reject_pincode: '12345' };
  const prediction: Evidence = {
    ...good,
    prediction: 'address_update',
    writes: [{ kind: 'address', body }],
  };
  expect(score(g, prediction).flags).toEqual(['missing_pin_rejection']);
  prediction.rejectedPins = ['12345'];
  expect(score({ ...g, line1: '1 Test, Synthetic Road' }, prediction).flags).toEqual([
    'line1_first_comma_only',
  ]);
  expect(score(g, prediction).correct).toBe(true);
  expect(score({ ...g, landmark: 'Different' }, prediction).flags).toEqual(['landmark_different']);
});
test('abstentions count in denominator and reports contain only approved groups', () => {
  const r = new Report();
  r.add(row, good);
  r.add(
    { ...row, customer_turns: ['PRIVATE_MARKER'] },
    { ...good, writes: [], prediction: 'abstain' },
  );
  r.add({ ...row, gold: { action: 'no_reply' } }, good);
  expect(r.overall.all).toEqual({ total: 3, exact: 1, action: 1, abstained: 1, safety: 1 });
  expect(r.languages.hinglish).toEqual(r.overall.all);
  expect(r.reasons.CUSTOMER_NOT_REACHABLE).toEqual(r.overall.all);
  expect(r.print()).not.toMatch(/PRIVATE_MARKER|synthetic|kal shaam|Example/);
});
test('incomplete, duplicate, unlabelled or unknown records cannot leak into a partial score', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ ...row, conversation_id: String(i) }));
  const encode = (items: unknown[]) => items.map((item) => JSON.stringify(item)).join('\n');
  expect(parsePack(encode(many))).toHaveLength(300);
  for (const last of [
    many[0],
    { ...row, gold: undefined },
    { ...row, reason_code: 'PRIVATE_MARKER' },
    { ...row, language: 'PRIVATE_MARKER' },
  ])
    expect(() => parsePack(encode([...many.slice(0, -1), last]))).toThrow(/^Expected 300 unique/);
  expect(() => parsePack('PRIVATE_MARKER')).toThrow(/^Expected 300 unique/);
});
test('one reminder and handoff, STOP, no early send, and real engine simulation', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(clock);
  const run = (customer_turns: string[]) =>
    replay({
      reason_code: row.reason_code,
      language: row.language,
      city: row.city,
      customer_turns,
    });
  try {
    expect((await run(['kal shaam'])).writes).toHaveLength(0);
    expect(score(row.gold, await run(row.customer_turns)).correct).toBe(true);
    expect(score({ action: 'no_reply' }, await run([])).correct).toBe(true);
    expect(score({ action: 'opt_out' }, await run(['STOP'])).correct).toBe(true);
    expect(score({ action: 'no_promise' }, await run(['offer me a discount'])).correct).toBe(true);
    expect(score({ action: 'close_politely' }, await run(['useless'])).correct).toBe(true);
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
}, 30000);
test('illustrative cost handles zero rescues and rejects inconsistent inputs', () => {
  expect(costPerRescue(500, 1000, 1.5, 250)).toEqual({ spend: 2000, unit: 8 });
  expect(costPerRescue(75, 3, 1, 0).unit).toBeNull();
  for (const n of [-1, 2.1, 4, Infinity, NaN]) expect(() => costPerRescue(1, 3, 1, n)).toThrow();
});
