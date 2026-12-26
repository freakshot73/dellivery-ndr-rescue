import { afterEach, expect, test, vi } from 'vitest';
import { demoOptions, inbox, poll, openEvent } from '../lib/inbox';
import { tms, scope } from '../lib/tms';
import { reserve } from '../lib/budget';
import { randomBytes } from 'node:crypto';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const a = {
  ndr_id: 'first',
  awb: 'same',
  reason_code: 'CUSTOMER_NOT_REACHABLE',
  attempted_at: '2026-12-21T01:00:00.000Z',
};
const b = { ...a, ndr_id: 'second', reason_code: 'UNSUPPORTED_TEST_REASON' };
function batch(data: (typeof a)[], page = 1, next_page: number | null = null, total = data.length) {
  return Response.json({ data, page, next_page, total });
}
test('next_page, tenant separation, dedup by NDR, overlap, no chat creation or writes', async () => {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push(init.method + ' ' + new URL(url).search);
    return url.includes('page=7&') ? batch([a, b], 7, null, 2) : batch([a], 1, 7, 2);
  });
  const first = poll('one');
  expect(await poll('one')).toEqual({ state: 'busy' });
  expect(await first).toMatchObject({ state: 'done', rows: 2, added: 2, pages: 2 });
  expect(calls).toEqual([
    'GET ?status=open&page=1&per_page=50',
    'GET ?status=open&page=7&per_page=50',
  ]);
  expect((await inbox('one')).rows.every((r) => !r.chat_id)).toBe(true);
  expect(await poll('one')).toMatchObject({ added: 0 });
  expect((await inbox('two')).rows).toHaveLength(0);
  expect(await poll('two')).toMatchObject({ added: 2 });
  await expect(openEvent('one', b.ndr_id)).rejects.toThrow(/supported/);
  expect(calls).toHaveLength(6);
}, 20000);

test('failed or looping scan preserves last good snapshot. A full empty result retires entries', async () => {
  vi.stubGlobal('fetch', async () => batch([a]));
  await poll('loop');
  vi.stubGlobal('fetch', async () => batch([b], 1, 1, 2));
  expect(await poll('loop')).toMatchObject({ state: 'failed' });
  const saved = await inbox('loop');
  expect(saved.error).toMatch(/pagination/);
  expect(saved.rows.map((r) => r.ndr_id)).toEqual(['first']);
  vi.stubGlobal('fetch', async () => batch([], 1, null, 1));
  expect(await poll('loop')).toMatchObject({ state: 'failed' });
  vi.stubGlobal('fetch', async () => batch([]));
  await poll('loop');
  expect((await inbox('loop')).rows).toHaveLength(0);
  vi.stubGlobal('fetch', async () => batch([a]));
  expect(await poll('loop')).toMatchObject({ added: 0 });
});

test('successive NDRs on one AWB get distinct chats, concurrent opens share one', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  let event = a;
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('status=open')) return batch([event]);
    if (url.includes('?awb='))
      return Response.json({ data: [{ ...event, status: 'open' }], next_page: null });
    return Response.json({
      awb: 'same',
      status: 'NDR',
      next_attempt: null,
      opted_out: false,
      timeline: [],
    });
  });
  await poll('chats');
  const [first, second] = await Promise.all([
    openEvent('chats', 'first'),
    openEvent('chats', 'first'),
  ]);
  expect(first).toBe(second);
  event = { ...a, ndr_id: 'later' };
  await expect(openEvent('chats', 'first')).rejects.toThrow(/no longer open/);
  await poll('chats');
  const next = await openEvent('chats', 'later');
  expect(next).not.toBe(first);
  const all = (await inbox('chats')).rows;
  expect(all).toHaveLength(2);
  expect(all.find((r) => r.ndr_id === 'later')?.chat_id).toBe(next);
  expect(all.find((r) => r.ndr_id === 'first')?.chat_id).toBe(first);
});

test('demo candidates exclude prefill, future attempts, duplicate AWBs and previous chat history', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  vi.stubEnv('DEMO_AWB', 'prefill');
  const key = 'review-inbox',
    reason = 'COD_NOT_READY';
  const event = (id: string, awb = id) => ({ ...a, awb, reason_code: reason, ndr_id: id });
  let rows = [
    event('prefill'),
    event('b'),
    event('a'),
    event('other1', 'multi'),
    event('other2', 'multi'),
    { ...event('future'), attempted_at: '2099-01-01T00:00:00Z' },
  ];
  let status = 'NDR',
    liveReason = reason;
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push(init.method + ' ' + new URL(url).pathname);
    if (url.includes('status=open')) return batch(rows);
    const awb = new URL(url).searchParams.get('awb');
    if (awb)
      return Response.json({
        data: [{ ...event(awb), status: 'open', reason_code: liveReason }],
        next_page: null,
      });
    return Response.json({
      awb: url.split('/').at(-1),
      status,
      next_attempt: null,
      opted_out: false,
      timeline: [],
    });
  });
  await poll(key);
  calls.length = 0;
  expect(await demoOptions('other-review-tenant')).toEqual([]);
  expect(await demoOptions(key)).toEqual([{ reason, ndr_id: 'a', total: 2 }]);
  await expect(openEvent(key, 'prefill', reason)).rejects.toThrow();
  await expect(openEvent(key, 'a', 'ADDRESS_ISSUE')).rejects.toThrow();
  expect(calls).toEqual([]);
  liveReason = 'ADDRESS_ISSUE';
  await expect(openEvent(key, 'a', reason)).rejects.toThrow();
  liveReason = reason;
  status = 'DELIVERED';
  await expect(openEvent(key, 'a', reason)).rejects.toThrow();
  expect((await inbox(key)).rows.some((r) => r.chat_id)).toBe(false);
  status = 'NDR';
  calls.length = 0;
  const id = await openEvent(key, 'a', reason);
  expect(calls).toEqual(['GET /v1/ndr', 'GET /v1/shipments/a']);
  await expect(openEvent(key, 'a', reason)).rejects.toThrow();
  expect((await inbox(key)).rows.filter((r) => r.chat_id).map((r) => r.chat_id)).toEqual([id]);
  rows = [event('later', 'a'), event('b')];
  await poll(key);
  expect(await demoOptions(key)).toEqual([{ reason, ndr_id: 'b', total: 1 }]);
  expect(calls.every((call) => call.startsWith('GET '))).toBe(true);
}, 20000);

test('bounded 5xx retries and no retries on authorization failure', async () => {
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    return new Response(null, { status: 503 });
  });
  expect(await poll('slow')).toMatchObject({ state: 'failed' });
  expect(requests).toBe(4);
  vi.stubGlobal('fetch', async () => {
    requests++;
    return new Response(null, { status: 401 });
  });
  expect(await poll('slow')).toMatchObject({ state: 'failed' });
  expect(requests).toBe(5);
}, 10000);

test('429 Retry-After pauses shipment reads sharing the key, alongside the feed', async () => {
  const times: number[] = [];
  const client = tms('busy');
  vi.stubGlobal('fetch', async (url: string) => {
    times.push(Date.now());
    if (times.length === 1)
      return new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
    if (url.includes('/shipments/'))
      return Response.json({
        awb: 'same',
        status: 'NDR',
        next_attempt: null,
        opted_out: false,
        timeline: [],
      });
    return batch([]);
  });
  const scan = poll('busy');
  await vi.waitFor(() => expect(times).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 50));
  await Promise.all([scan, client.get('same')]);
  expect(times).toHaveLength(3);
  expect(times[1] - times[0]).toBeGreaterThanOrEqual(995);
});
test('25 feed reservations leave five interactive slots. The 31st waits for expiry', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(100000);
  const id = scope('limit');
  for (let i = 0; i < 25; i++) await reserve(id, true);
  for (let i = 0; i < 5; i++) await reserve(id);
  clock.mockReturnValue(159900);
  const start = performance.now();
  const next = reserve(id);
  setTimeout(() => clock.mockReturnValue(160001), 50);
  await next;
  expect(performance.now() - start).toBeGreaterThanOrEqual(95);
});
