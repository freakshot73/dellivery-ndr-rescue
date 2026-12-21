import { z } from 'zod';
import { awb, handle } from '../../../../lib/http';
import { start, opening } from '../../../../lib/engine';

export function POST(req: Request) {
  return handle(async () => {
    const body = z
      .object({ awb, tms_api_key: z.string().min(1).max(512) })
      .strict()
      .parse(await req.json());
    const conversation_id = await start(body.awb, body.tms_api_key);
    return { conversation_id, messages: await opening(conversation_id) };
  }, true);
}
