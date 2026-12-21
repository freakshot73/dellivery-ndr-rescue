import { z } from 'zod';
import { id, handle, text } from '../../../../../../lib/http';
import { turn } from '../../../../../../lib/engine';

export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const body = z
      .object({ text })
      .strict()
      .parse(await req.json());
    return { messages: await turn(id.parse((await ctx.params).id), body.text) };
  }, true);
}
