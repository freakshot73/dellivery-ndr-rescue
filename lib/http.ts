import { z } from 'zod';
import { SafeError } from './tms';

export const awb = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const id = z.string().uuid();
export const text = z.string().trim().min(1).max(500);
export function demo() {
  if (!process.env.DEMO_TMS_KEY) throw new SafeError('Start with the local sandbox launcher.');
  return process.env.DEMO_TMS_KEY;
}
export async function handle(fn: () => Promise<unknown>, grader = false) {
  if (grader && process.env.EVAL_ENABLED !== 'true') return new Response(null, { status: 404 });
  try {
    return Response.json(await fn(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    // Never serialize upstream exceptions, request bodies, URLs or credentials.
    return Response.json(
      {
        error:
          e instanceof SafeError
            ? e.message
            : 'Unable to complete this request. Check input or refresh the case.',
      },
      { status: e instanceof z.ZodError || e instanceof SyntaxError ? 400 : 503 },
    );
  }
}
