import { createHmac } from 'node:crypto';
import { demo } from '../../../../lib/http';
import { sameSite } from '../../../../lib/ops';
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
    if (browser && process.env.PUBLIC_ORIGIN) {
      void poll(demo()).catch(() => console.error('Background sync failed.'));
      return Response.json({ state: 'requested' }, { status: 202 });
    }
    const result = await poll(demo());
    return Response.json(result, {
      status: result.state === 'done' ? 200 : result.state === 'busy' ? 409 : 503,
    });
  } catch {
    return Response.json({ state: 'failed' }, { status: 503 });
  }
}
