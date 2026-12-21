import { z } from 'zod';
import { sameSite } from '../../../lib/ops';
import { demo, handle } from '../../../lib/http';
import { SafeError, tms } from '../../../lib/tms';
import { reasons } from '../../../lib/dialogue';
import { start } from '../../../lib/engine';
import { exclusive } from '../../../lib/db';

let last = 0;
export async function POST(req: Request) {
  if (!sameSite(req) || !req.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 403 });
  return handle(async () => {
    const { reason, language } = z
      .object({ reason: z.enum(reasons), language: z.enum(['en', 'ta', 'hi', 'hinglish']) })
      .strict()
      .parse(await req.json());
    const key = demo();
    return exclusive('sample', async () => {
      if (Date.now() - last < 10000) throw new SafeError('Please wait ten seconds between cases.');
      last = Date.now();
      const fixture = await tms(key).synthetic(reason, language);
      return { id: await start(fixture.awb, key, fixture.ndr_id) };
    });
  });
}
