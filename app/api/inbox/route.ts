import { demo, handle } from '../../../lib/http';
import { inbox, openEvent } from '../../../lib/inbox';
import { z } from 'zod';

export function GET() {
  return handle(() => inbox(demo()));
}
export function POST(req: Request) {
  return handle(async () => {
    if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Error();
    const { ndr_id } = z
      .object({ ndr_id: z.string().min(1).max(200) })
      .strict()
      .parse(await req.json());
    return { id: await openEvent(demo(), ndr_id) };
  });
}
