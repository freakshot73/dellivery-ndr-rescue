import { sql } from 'drizzle-orm';
import { db } from '../../../lib/db';

export const dynamic = 'force-dynamic';

// Keep the probe independent of courier availability, quotas and shipment data.
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    await (await db()).execute(sql`SELECT 1 FROM feed_runs LIMIT 1`);
    return new Response('ok', { headers });
  } catch {
    return new Response('unavailable', { status: 503, headers });
  }
}
