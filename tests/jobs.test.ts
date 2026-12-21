import { test, expect, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { insert, load, save } from '../lib/db';
import { reminders } from '../lib/jobs';
import { blocked } from '../lib/safety';
test('overlap and suppression are durable and scoped', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  const now = Date.now();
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
