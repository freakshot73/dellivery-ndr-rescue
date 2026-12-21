// Loopback origin behind a named HTTPS proxy. The secret environment belongs to the host.
import { spawn } from 'node:child_process';
import { isAbsolute } from 'node:path';
import { mkdirSync } from 'node:fs';

const env = process.env;
const url = new URL(env.PUBLIC_ORIGIN || 'http://invalid');
const rehearsal = env.NDR_REHEARSAL === '1' && url.origin === 'http://127.0.0.1:3197';
if (
  (!rehearsal && url.protocol !== 'https:') ||
  env.PUBLIC_ORIGIN !== url.origin ||
  !/^[0-9a-f]{64}$/i.test(env.APP_SECRET || '') ||
  !env.DEMO_TMS_KEY ||
  !env.DEMO_TENANT_ID ||
  !isAbsolute(env.NDR_DATA_DIR || '') ||
  (env.OPS_PASSCODE || '').length < 16
) {
  console.error('Missing or invalid server configuration. See RELEASE.md.');
  process.exit(1);
}
mkdirSync(env.NDR_DATA_DIR, { recursive: true });
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', env.PORT || '3000'],
  {
    stdio: 'inherit',
    env: {
      ...env,
      NEXT_TELEMETRY_DISABLED: '1',
      NDR_POLL_ENABLED: 'true',
      NDR_JOB_TEST: '0',
      NDR_TEST_RUN: '0',
      NDR_TEST_DROP: '',
      NDR_TEST_NEW_LOSS: '0',
    },
  },
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
