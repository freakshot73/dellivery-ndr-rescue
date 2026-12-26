export async function register() {
  if (process.env.VERCEL || process.env.DATABASE_URL) return;
  if (process.env.NEXT_RUNTIME !== 'nodejs' || !process.env.DEMO_TMS_KEY) return;
  const shared = globalThis as typeof globalThis & { ndrWorkers?: boolean };
  if (shared.ndrWorkers) return;
  shared.ndrWorkers = true;
  const { poll } = await import('./lib/inbox');
  const { reminders, outreach } = await import('./lib/jobs');
  const key = process.env.DEMO_TMS_KEY;
  function repeat(fn: () => Promise<unknown>, interval: number) {
    const run = async () => {
      try {
        await fn();
      } catch {
        console.error('Background task failed. Check the ops inbox.');
      } finally {
        setTimeout(run, interval).unref();
      }
    };
    setTimeout(run, 500).unref();
  }
  const test = process.env.NDR_JOB_TEST === '1' && process.env.NDR_TEST_RUN === '1';
  repeat(() => reminders(Date.now(), test ? 4000 : 1800000), test ? 500 : 30000);
  if (process.env.NDR_POLL_ENABLED === 'true') {
    repeat(() => poll(key), 300000);
    repeat(() => outreach(key), 60000);
  }
}
