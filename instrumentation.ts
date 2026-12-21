// Next starts this Node server hook once. No browser session is required.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NDR_POLL_ENABLED !== 'true') return;
  const runtime = globalThis as typeof globalThis & { feedTimer?: NodeJS.Timeout };
  if (runtime.feedTimer) return;
  const { poll } = await import('./lib/inbox');
  const tick = async () => {
    try {
      await poll(process.env.DEMO_TMS_KEY!);
    } catch {
      console.error('Feed sync unavailable. Check local storage.');
    } finally {
      runtime.feedTimer = setTimeout(tick, 5 * 60 * 1000);
      runtime.feedTimer.unref();
    }
  };
  runtime.feedTimer = setTimeout(tick, 500);
}
