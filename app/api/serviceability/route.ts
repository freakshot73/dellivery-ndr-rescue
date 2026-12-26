import { z } from 'zod';
import { demo, handle } from '../../../lib/http';
import { sameSite } from '../../../lib/ops';
import { tms } from '../../../lib/tms';

// Never put a customer-entered PIN in the browser URL or access logs.
export async function POST(req: Request) {
  if (!sameSite(req) || !req.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 403 });
  return handle(async () => {
    const { pincode } = z
      .object({ pincode: z.string().regex(/^\d{6}$/) })
      .strict()
      .parse(await req.json());
    return { serviceable: await tms(demo()).serviceable(pincode) };
  });
}
