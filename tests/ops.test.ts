import { expect, test, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { insert, load, save, seal, verifiedPostgresUrl } from '../lib/db';
import { turn } from '../lib/engine';
import { scope } from '../lib/tms';
import { deskAction } from '../lib/ops';
import { metrics } from '../lib/inbox';
test('owner, key and lease are checked by the server. STOP always wins', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  const key = 'isolated';
  const id = await insert({
    id: randomUUID(),
    tenant: scope(key),
    awb: 'sample',
    ndr: 'test',
    secret: 'test',
    messages: [],
  });
  await deskAction(id, key, 'first', 'take');
  await expect(deskAction(id, key, 'other', 'reply', 'Hi')).rejects.toThrow();
  await expect(deskAction(id, key, 'other', 'release')).rejects.toThrow();
  await expect(deskAction(id, 'wrong', 'first', 'reply', 'Hi')).rejects.toThrow();
  const data = await load(id);
  data.chat.lease = new Date(0).toISOString();
  await save(data);
  await expect(deskAction(id, key, 'first', 'reply', 'Hi')).rejects.toThrow();
  await deskAction(id, key, 'second', 'take');
  const stopped = await load(id);
  stopped.chat.stopped = true;
  await save(stopped);
  await expect(deskAction(id, key, 'second', 'reply', 'Hi')).rejects.toThrow();
  vi.unstubAllEnvs();
}, 20000);
test('a retry from takeover cannot become a booking request after release', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T11:17:13Z'));
  const key = 'sandbox-desk';
  try {
    const id = await insert({
      id: randomUUID(),
      tenant: scope(key),
      awb: 'demo',
      ndr: 'retry',
      secret: seal(key),
      messages: [],
    });
    const original = randomUUID();
    await deskAction(id, key, 'tester', 'take');
    await turn(id, 'kal shaam', key, original);
    await turn(id, 'kal shaam', key, randomUUID());
    await deskAction(id, key, 'tester', 'reply', 'Checking this.');
    await deskAction(id, key, 'tester', 'reply', 'Checking this.');
    await deskAction(id, key, 'tester', 'release');
    await turn(id, 'kal shaam', key, original);
    const paused = await load(id);
    expect(paused.chat.messages.map((m) => m.who)).toEqual(['customer', 'ops']);
    expect(paused.chat.proposal).toBeUndefined();
    await Promise.all([
      turn(id, 'kal shaam', key, randomUUID()),
      turn(id, 'kal shaam', key, randomUUID()),
    ]);
    const resumed = await load(id);
    expect(resumed.chat.messages.map((m) => m.who)).toEqual([
      'customer',
      'ops',
      'customer',
      'agent',
    ]);
    expect(resumed.chat.proposal).toEqual({ date: '2026-12-22', slot: 'evening' });
    expect(resumed.op).toBeUndefined();
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
});
test('metric denominator and median exclude pending and RTO from rescues', () => {
  const base = {
    ndr_id: 'test',
    awb: 'demo',
    reason: 'test',
    attempted_at: '',
    chat_id: 'id',
    workflow: 'verified' as const,
    outcome: 'address',
    opened_at: '2026-12-21T00:00Z',
    resolved_at: '2026-12-21T00:02Z',
  };
  expect(
    metrics([
      base,
      { ...base, outcome: 'rto', resolved_at: '2026-12-21T00:04Z' },
      { ...base, resolved_at: null },
      { ...base, resolved_at: null, chat_id: null },
    ]),
  ).toEqual({ contacted: 3, resolved: 2, rescued: 1, percent: 33.3, median: 180000 });
  expect(metrics([]).percent).toBeNull();
});

test('Vercel upgrades Neon TLS to verify-full and rejects insecure database URLs', () => {
  const base = 'postgresql://demo:sample@neon.example/db';
  for (const mode of ['require', 'verify-full']) {
    const url = new URL(
      verifiedPostgresUrl(base + '?sslmode=' + mode + '&channel_binding=require'),
    );
    expect(url.searchParams.get('sslmode')).toBe('verify-full');
    expect(url.searchParams.get('channel_binding')).toBe('require');
    expect(url.hostname).toBe('neon.example');
  }
  for (const mode of ['', 'disable', 'allow', 'prefer', 'verify-ca']) {
    expect(() => verifiedPostgresUrl(base + '?sslmode=' + mode)).toThrow();
  }
  expect(() => verifiedPostgresUrl('http://example.test/?sslmode=require')).toThrow();
});
