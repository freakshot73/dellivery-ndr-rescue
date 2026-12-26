import { createHmac } from 'node:crypto';
import { demo } from '../../../../lib/http';
import { external, lease } from '../../../../lib/db';
import { bounded } from '../../../../lib/budget';
export const maxDuration = 300;
import { session, sameSite } from '../../../../lib/ops';
import { poll } from '../../../../lib/inbox';
export async function POST(req: Request) {
  const host = req.headers.get('host') || '';
  const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  const browser = sameSite(req) && req.headers.get('x-sync') === 'inbox';
  const secret = process.env.APP_SECRET;
  const cli =
    secret &&
    req.headers.get('x-poll-token') === createHmac('sha256', secret).update('poll').digest('hex');
  if (!browser && !(local && cli)) return new Response(null, { status: 403 });
  try {
    if (external() && browser) {
      if (!(await session())) return new Response(null, { status: 403 });
      if (!(await lease('manual-sync', 120))) return new Response(null, { status: 429 });
    }
    if (!external() && browser && process.env.PUBLIC_ORIGIN) {
      void poll(demo()).catch(() => console.error('Background sync failed.'));
      return Response.json({ state: 'requested' }, { status: 202 });
    }
    const result = await bounded(Date.now() + 250000, () => poll(demo()));
    return Response.json(result, {
      status: result.state === 'done' ? 200 : result.state === 'busy' ? 409 : 503,
    });
  } catch {
    return Response.json({ state: 'failed' }, { status: 503 });
  }
}
