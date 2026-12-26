import { demo, handle } from '../../../lib/http';
import { reasons } from '../../../lib/dialogue';
import { sameSite } from '../../../lib/ops';
import { demoOptions, inboxVersion, inbox, openEvent } from '../../../lib/inbox';
import { z } from 'zod';

export function GET(req: Request) {
  if (new URL(req.url).searchParams.get('demo') === '1') return handle(() => demoOptions(demo()));
  return handle(async () => {
    const key = demo(),
      version = await inboxVersion(key);
    if (version && req.headers.get('x-inbox-version') === version) return { unchanged: true };
    return { ...(await inbox(key)), version };
  });
}
export function POST(req: Request) {
  return handle(async () => {
    if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Error();
    const { ndr_id, reason } = z
      .object({ ndr_id: z.string().min(1).max(200), reason: z.enum(reasons).optional() })
      .strict()
      .parse(await req.json());
    if (reason && !sameSite(req)) throw new Error();
    return { id: await openEvent(demo(), ndr_id, reason) };
  });
}
