import { test, expect, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { insert, load, save } from '../lib/db';
import { poll, inbox } from '../lib/inbox';
import { reminders, outreach } from '../lib/jobs';
import { blocked } from '../lib/safety';
test('five unavailable events do not block the next eligible chat, even after feed replay', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  const key = 'rotation';
  const rows = Array.from({ length: 7 }, (_, i) => ({
    awb: 'demo' + i,
    ndr_id: 'event' + i,
    status: 'open',
    reason_code: i === 0 ? 'UNKNOWN' : 'CUSTOMER_NOT_REACHABLE',
    attempted_at: new Date(Date.now() - (10 - i) * 60000).toISOString(),
  }));
  const reads: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method !== 'GET') throw new Error('Read only');
    if (url.includes('status=open'))
      return Response.json({ data: rows, next_page: null, total: 7, page: 1 });
    const awb = new URL(url).searchParams.get('awb');
    if (awb) {
      reads.push(awb);
      return Response.json({ data: awb === 'demo6' ? [rows[6]] : [], next_page: null });
    }
    return Response.json({
      awb: 'demo6',
      status: 'NDR',
      next_attempt: null,
      opted_out: false,
      timeline: [],
    });
  });
  try {
    await poll(key);
    await outreach(key);
    expect(reads).toEqual(['demo1', 'demo2', 'demo3', 'demo4', 'demo5']);
    expect(await poll(key)).toMatchObject({ added: 0 });
    await outreach(key);
    expect(reads[5]).toBe('demo6');
    const queue = (await inbox(key)).rows;
    expect(queue).toHaveLength(7);
    expect(queue.filter((r) => r.chat_id).map((r) => r.awb)).toEqual(['demo6']);
    expect(queue.every((r) => !r.outcome)).toBe(true);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
}, 20000);
test('overlap and suppression are durable and scoped', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  // Keep this simulated deadline independent of real-time outreach fixtures.
  const now = Date.parse('2026-01-01T00:00:00Z');
  const base = {
    tenant: 'demo',
    secret: 'test',
    contact: 'same-contact',
    messages: [{ who: 'agent' as const, text: 'Hello', at: new Date(now).toISOString() }],
  };
  const id = await insert({ ...base, id: randomUUID(), awb: 'one', ndr: 'first' });
  const calls = await Promise.all([reminders(now + 101, 100), reminders(now + 101, 100)]);
  expect(calls.reduce((n, c) => n + c.sent, 0)).toBe(1);
  await reminders(now + 210, 100);
  const data = await load(id);
  expect(data.chat.messages).toHaveLength(2);
  expect(data.chat.handoffAt).toBeTruthy();
  data.chat.stopped = true;
  await save(data);
  const other = await insert({ ...base, id: randomUUID(), awb: 'two', ndr: 'second' });
  expect(await blocked((await load(other)).chat)).toBe(true);
  expect((await reminders(now + 300, 100)).sent).toBe(0);
  vi.unstubAllEnvs();
}, 15000);
