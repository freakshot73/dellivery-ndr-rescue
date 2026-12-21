import { test, expect, vi, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { start, turn, view } from '../lib/engine';
import { load } from '../lib/db';
import { options } from '../lib/policy';
import { POST as openRoute } from '../app/api/eval/conversations/route';
import { POST as sendRoute } from '../app/api/eval/conversations/[id]/messages/route';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('disabled grader routes are unavailable, even with malformed requests', async () => {
  vi.stubEnv('EVAL_ENABLED', 'false');
  const req = new Request('http://localhost', { method: 'POST' });
  expect((await openRoute(req)).status).toBe(404);
  expect((await sendRoute(req, { params: Promise.resolve({ id: 'invalid' }) })).status).toBe(404);
});

test('uncertain 500 stays pending across duplicate turns until a matching read, without replay', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  const key = 'local-test-only',
    awb = 'SYNTHETIC1';
  let id = '',
    sends = 0,
    visible = false,
    persisted = false;
  let request: { date: string; slot: string; note: string };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/v1/ndr?'))
      return Response.json({
        data: [{ awb, ndr_id: 'test', status: 'open', reason_code: 'CUSTOMER_NOT_REACHABLE' }],
        next_page: null,
      });
    if (init.method === 'POST') {
      sends++;
      request = JSON.parse(String(init.body));
      const saved = await load(id);
      persisted =
        saved.op?.state === 'pending' &&
        saved.op.key === new Headers(init.headers).get('Idempotency-Key') &&
        saved.op.payload!.note === request.note &&
        saved.op.payload!.date === request.date &&
        saved.op.payload!.slot === request.slot;
      return new Response(null, { status: 500 });
    }
    const timeline = [{ event: 'DELIVERY_FAILED', at: 'before', detail: '' }];
    if (visible)
      timeline.push({
        event: 'REATTEMPT_SCHEDULED',
        at: 'after',
        detail: request.date + ' ' + request.slot + ': ' + request.note,
      });
    return Response.json({
      awb,
      status: visible ? 'REATTEMPT_SCHEDULED' : 'NDR',
      opted_out: false,
      next_attempt: visible ? request : null,
      timeline,
    });
  });
  id = await start(awb, key);
  await turn(id, options()[0] + ' evening');
  expect(sends).toBe(0);
  const replies = await turn(id, 'haan');
  expect(persisted).toBe(true);
  expect(replies[0].text).toContain('pushti abhi baaki');
  const token = (await load(id)).op!.key;
  await turn(id, 'haan');
  expect((await view(id, key, true)).operation?.state).toBe('pending');
  expect(sends).toBe(1);
  visible = true;
  expect((await view(id, key, true)).operation?.state).toBe('verified');
  expect((await load(id)).op!.key).toBe(token);
  expect(sends).toBe(1);
}, 20000);
