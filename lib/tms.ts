import { reasons, type Action } from './dialogue';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { Deferred, reserve, pauseUntil } from './budget';
import type { Choice } from './policy';

const base = 'https://d2fx6o52qv8n2b.cloudfront.net';
const feed = z.object({
  data: z.array(
    z.object({
      ndr_id: z.string(),
      awb: z.string(),
      reason_code: z.string(),
      status: z.string(),
      customer: z
        .object({ preferred_language: z.string().nullish(), phone: z.string().optional() })
        .optional(),
    }),
  ),
  next_page: z.number().nullable(),
});
const shipment = z.object({
  awb: z.string(),
  status: z.string(),
  opted_out: z.boolean(),
  payment_mode: z.string().optional(),
  address: z
    .object({
      line1: z.string().optional(),
      landmark: z.string().optional(),
      city: z.string().optional(),
      pincode: z.coerce.string().optional(),
    })
    .optional(),
  next_attempt: z.unknown(),
  timeline: z.array(z.object({ at: z.string(), event: z.string(), detail: z.unknown() })),
});
export type Shipment = z.infer<typeof shipment>;
export type Payload = Choice & { note: string };
export class DroppedReceipt extends Error {}
export class SafeError extends Error {}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const scope = (key: string) => createHash('sha256').update(key).digest('hex');

const pageSchema = z.object({
  page: z.number().int().positive(),
  next_page: z.number().int().positive().nullable(),
  total: z.number().int().nonnegative(),
  data: z.array(
    z.object({
      ndr_id: z.string().min(1),
      awb: z.string().min(1),
      reason_code: z.string().min(1),
      attempted_at: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type SourceEvent = z.infer<typeof pageSchema>['data'][number];

export function tms(key: string) {
  const id = scope(key);
  async function request(path: string, payload?: object, token?: string) {
    await reserve(id, path.startsWith('/v1/ndr?status=open'));
    const response = await fetch(base + path, {
      method: payload ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        ...(token ? { 'Idempotency-Key': token } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    if (response.status === 429) {
      const value = response.headers.get('Retry-After');
      const wait =
        value && /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value || '') - Date.now();
      const until = Date.now() + (wait > 0 ? wait : 60000);
      await pauseUntil(id, until);
    }
    return response;
  }
  async function read(path: string) {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await request(path);
        if (r.ok) return await r.json();
        if (r.status < 500 && r.status !== 429)
          throw new SafeError('TMS read rejected (' + r.status + ').');
      } catch (e) {
        if (e instanceof Deferred || e instanceof SafeError) throw e;
      }
      if (i < 3) await sleep(350 * 2 ** i + Math.random() * 200);
    }
    throw new SafeError('TMS read unavailable. Check again.');
  }
  const path = (awb: string) => '/v1/shipments/' + encodeURIComponent(awb);
  return {
    async synthetic(reason: string, language: string) {
      const response = await request('/v1/sandbox/ndr', {
        reason_code: reason,
        language,
        customer_name: 'Demo Guest',
      });
      if (!response.ok)
        throw new SafeError(
          response.status >= 500
            ? 'The organizer’s sandbox could not confirm case creation. It may be temporarily unavailable. Check Ops before creating another case.'
            : 'The sandbox declined case creation. Open an existing case or check Ops.',
        );
      return z.object({ awb: z.string(), ndr_id: z.string() }).parse(await response.json());
    },
    async page(page: number) {
      const result = pageSchema.safeParse(
        await read('/v1/ndr?status=open&page=' + page + '&per_page=50'),
      );
      if (!result.success || result.data.page !== page)
        throw new SafeError('Unexpected TMS page. Last complete inbox retained.');
      return result.data;
    },
    async event(awb: string, expected?: string) {
      const result = feed.parse(await read('/v1/ndr?awb=' + encodeURIComponent(awb)));
      const matches = result.data.filter(
        (n) => n.awb === awb && n.status === 'open' && reasons.includes(n.reason_code),
      );
      if (matches.length === 0 && result.next_page === null) return undefined;
      if (matches.length !== 1 || result.next_page !== null)
        throw new SafeError('Expected a single supported open NDR.');
      if (expected && matches[0].ndr_id !== expected) return undefined;
      return matches[0];
    },
    async serviceable(pin: string) {
      if (!/^\d{6}$/.test(pin)) return false;
      const p = z
        .object({ valid: z.boolean(), serviceable: z.boolean(), pincode: z.coerce.string() })
        .parse(await read('/v1/pincodes/' + pin));
      if (p.pincode !== pin) throw new SafeError('Could not verify this pincode.');
      return p.valid && p.serviceable;
    },
    async get(awb: string) {
      const result = shipment.parse(await read(path(awb)));
      if (result.awb !== awb) throw new SafeError('Shipment mismatch.');
      return result;
    },
    async write(awb: string, payload: object, token: string, action: Action = 'reattempt') {
      // One send. Never allow a read retry loop to wrap this call.
      if (process.env.NDR_TEST_RUN === '1') {
        // Test observer records counts only. No credentials, identifiers or payloads.
        const { appendFileSync } = await import('node:fs');
        appendFileSync('.local/test-sends.txt', 'send\n');
      }
      const r = await request(path(awb) + '/' + action, payload, token);
      if (
        r.ok &&
        (process.env.NDR_TEST_DROP === awb ||
          (process.env.NDR_TEST_NEW_LOSS === '1' && action !== 'reattempt')) &&
        process.env.NDR_TEST_RUN === '1'
      ) {
        await r.body?.cancel();
        throw new DroppedReceipt();
      }
      await r.arrayBuffer();
      return r.status;
    },
  };
}
