// Loopback by default. Only the Railway start command requests container networking.
if (process.env.DATABASE_URL) throw new Error('Use next start for PostgreSQL.');
import { spawn } from 'node:child_process';
import { isAbsolute } from 'node:path';
import { accessSync, constants, mkdirSync, statSync } from 'node:fs';

const env = process.env;
const railway = process.argv.includes('--railway');
const host = railway ? '0.0.0.0' : '127.0.0.1';
const port = env.PORT || (railway ? '' : '3000');
let url;
try {
  url = new URL(env.PUBLIC_ORIGIN || 'http://invalid');
} catch {
  console.error('Invalid public origin. See RELEASE.md.');
  process.exit(1);
}
const rehearsal = env.NDR_REHEARSAL === '1' && url.origin === 'http://127.0.0.1:3197';
if (
  ((!rehearsal || railway) && url.protocol !== 'https:') ||
  !/^[1-9]\d{0,4}$/.test(port) ||
  Number(port) > 65535 ||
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
if (railway) {
  // Never silently create a database on the ephemeral application filesystem.
  try {
    if (
      !env.RAILWAY_ENVIRONMENT_ID ||
      env.RAILWAY_VOLUME_MOUNT_PATH !== env.NDR_DATA_DIR ||
      !statSync(env.NDR_DATA_DIR).isDirectory()
    )
      throw new Error();
    accessSync(env.NDR_DATA_DIR, constants.R_OK | constants.W_OK | constants.X_OK);
  } catch {
    console.error('Railway volume missing, mismatched or inaccessible. See RELEASE.md.');
    process.exit(1);
  }
}
if (process.argv.includes('--check')) {
  console.log('Validated listener', host, port);
  process.exit(0);
}
if (!railway) mkdirSync(env.NDR_DATA_DIR, { recursive: true });
const child = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', host, '-p', port],
  {
    stdio: 'inherit',
    env: {
      ...env,
      NODE_ENV: 'production',
      VITEST: '',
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
// A private smoke test can fork this launcher and close its own IPC channel.
if (process.connected) process.once('disconnect', () => child.kill('SIGTERM'));
child.on('exit', (code) => {
  if (process.connected) process.disconnect();
  process.exitCode = code ?? 1;
});
