import { z } from 'zod';
import { deskAction, join, sameSite, session } from '../../../lib/ops';
import { demo, handle, id, text } from '../../../lib/http';
import { load } from '../../../lib/db';
import { authorize } from '../../../lib/engine';
import { SafeError } from '../../../lib/tms';
export async function GET(req: Request) {
  return handle(async () => {
    const user = await session();
    const { chat } = await load(id.parse(new URL(req.url).searchParams.get('id')));
    authorize(chat, demo());
    return {
      joined: !!user,
      requiresCode: !!process.env.OPS_PASSCODE,
      owned: !!chat.owner,
      mine: !!user && chat.owner === user,
      until: chat.lease,
      expired: !!chat.lease && Date.parse(chat.lease) <= Date.now(),
    };
  });
}
export async function POST(req: Request) {
  if (!sameSite(req) || !req.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 403 });
  return handle(async () => {
    const body = z
      .discriminatedUnion('action', [
        z.object({ action: z.literal('join'), code: z.string().max(200) }).strict(),
        z
          .object({ action: z.enum(['take', 'release', 'reply']), id, text: text.optional() })
          .strict(),
      ])
      .parse(await req.json());
    if (body.action === 'join') await join(body.code);
    else {
      const user = await session();
      if (!user) throw new SafeError('Join the desk first.');
      await deskAction(body.id, demo(), user, body.action, body.text);
    }
    return { ok: true };
  });
}
