// An unattended demo tab should not keep the database awake indefinitely.
export function whileActive(refresh: () => Promise<void>, interval: number) {
  let seen = Date.now(),
    busy = false;
  const tick = async () => {
    if (document.hidden || Date.now() - seen > 300000 || busy) return;
    busy = true;
    try {
      await refresh();
    } finally {
      busy = false;
    }
  };
  const wake = () => {
    const idle = Date.now() - seen > 300000;
    seen = Date.now();
    if (idle) void tick();
  };
  const events = ['pointerdown', 'keydown', 'visibilitychange', 'scroll'];
  for (const event of events) document.addEventListener(event, wake);
  const timer = setInterval(tick, interval);
  return () => {
    clearInterval(timer);
    for (const event of events) document.removeEventListener(event, wake);
  };
}
