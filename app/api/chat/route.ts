import { z } from 'zod';
import { demo, awb, handle, id, text } from '../../../lib/http';
import { start, turn, view } from '../../../lib/engine';

export function POST(req: Request) {
  return handle(async () => {
    if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Error();
    const key = demo();
    const body = z
      .union([
        z.object({ awb }).strict(),
        z.object({ id, text, requestId: id.optional() }).strict(),
      ])
      .parse(await req.json());
    if ('awb' in body) return view(await start(body.awb, key), key);
    await turn(body.id, body.text, key, body.requestId);
    return view(body.id, key);
  });
}
export function GET(req: Request) {
  return handle(async () => {
    const params = new URL(req.url).searchParams;
    return view(id.parse(params.get('id')), demo(), params.get('ops') === '1');
  });
}
